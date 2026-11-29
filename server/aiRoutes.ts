import express, { type Request, type Response, type Router } from 'express';
import { Type, type Schema } from '@google/genai';
import {
  AiFallbackError,
  generateSpeechWav,
  generateStructuredJson,
  getConfiguredModel,
  isAiConfigured,
} from './geminiClient.ts';

export interface AiRouteEnvelope<T> {
  source: 'live_llm' | 'fallback_local';
  latencyMs: number;
  model?: string;
  data: T | null;
  warnings?: string[];
  fallbackReason?: string;
}

const ALLOWED_VOUCHER_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MAX_VOUCHER_BYTES = 10 * 1024 * 1024; // 10MB decoded limit
const MAX_PROMPT_CHARS = 4_000;
const MAX_POLICY_DOC_CHARS = 30_000;
const MAX_QUESTION_CHARS = 1_500;

function sendFallback<T>(
  res: Response,
  startedAt: number,
  reason: string,
  warning: string,
  httpStatus = 200
) {
  const payload: AiRouteEnvelope<T> = {
    source: 'fallback_local',
    latencyMs: Date.now() - startedAt,
    model: getConfiguredModel(),
    data: null,
    warnings: [warning],
    fallbackReason: reason,
  };
  return res.status(httpStatus).json(payload);
}

function handleRouteError<T>(res: Response, startedAt: number, err: unknown) {
  if (err instanceof AiFallbackError) {
    return sendFallback<T>(res, startedAt, err.code, err.userMessage, 200);
  }
  return sendFallback<T>(
    res,
    startedAt,
    'UPSTREAM_ERROR',
    '实时模型调用异常，已自动回退本地确定性引擎。',
    200
  );
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function isIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

// ==================== 1. Parse Expense Intent ====================
const EXPENSE_INTENT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    eventType: {
      type: Type.STRING,
      description: 'Must be one of: business_travel, client_hospitality, conference_training, procurement',
    },
    destinationCity: { type: Type.STRING, description: 'Chinese city name, e.g. 北京, 上海, 深圳' },
    startDate: { type: Type.STRING, description: 'ISO date YYYY-MM-DD' },
    endDate: { type: Type.STRING, description: 'ISO date YYYY-MM-DD' },
    days: { type: Type.INTEGER, description: 'Trip or event duration in days (1-30)' },
    nights: { type: Type.INTEGER, description: 'Hotel nights (0-29)' },
    clientCount: { type: Type.INTEGER, description: 'Number of clients/guests mentioned (0-100)' },
    suggestedCustomer: { type: Type.STRING, description: 'Target customer or organization name' },
    matchedProjectId: {
      type: Type.STRING,
      description: 'Matched project id from knownProjects, or empty string if none matches',
    },
    title: { type: Type.STRING, description: 'Concise Chinese request title' },
    purpose: { type: Type.STRING, description: 'Concise Chinese business purpose summary' },
    estimatedItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          categoryId: { type: Type.STRING },
          label: { type: Type.STRING },
          amount: { type: Type.NUMBER, description: 'User-explicitly-stated amount or 0 if not stated' },
          quantity: { type: Type.NUMBER },
          unitLabel: { type: Type.STRING },
        },
        required: ['categoryId', 'label', 'amount', 'quantity', 'unitLabel'],
      },
    },
    aiInferences: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of assumptions or semantic inferences made by the model',
    },
    humanConfirmations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of missing details that require human confirmation',
    },
  },
  required: [
    'eventType',
    'destinationCity',
    'startDate',
    'endDate',
    'days',
    'nights',
    'clientCount',
    'suggestedCustomer',
    'matchedProjectId',
    'title',
    'purpose',
    'estimatedItems',
    'aiInferences',
    'humanConfirmations',
  ],
};

// ==================== 2. Parse Voucher (Multimodal) ====================
const VOUCHER_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    voucherType: {
      type: Type.STRING,
      description: 'One of: vat_electronic, flight_itinerary, train_ticket, hotel_folio, quota_receipt',
    },
    voucherTypeLabel: { type: Type.STRING },
    invoiceNumber: { type: Type.STRING },
    invoiceCode: { type: Type.STRING },
    sellerName: { type: Type.STRING },
    sellerTaxId: { type: Type.STRING },
    buyerName: { type: Type.STRING },
    issueDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
    amountExcludingTax: { type: Type.NUMBER },
    taxAmount: { type: Type.NUMBER },
    totalAmount: { type: Type.NUMBER },
    currency: { type: Type.STRING, description: 'e.g. CNY' },
    suggestedCategoryId: {
      type: Type.STRING,
      description:
        'One of: cat-local-trans, cat-hotel, cat-flight, cat-meal, cat-hospitality, cat-office, cat-conference, cat-telecom, cat-software',
    },
    city: { type: Type.STRING },
    ocrConfidence: { type: Type.NUMBER, description: '0 to 1 confidence score' },
    ocrSummary: { type: Type.STRING, description: 'Concise Chinese summary of extracted voucher' },
    lineItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          specification: { type: Type.STRING },
          quantity: { type: Type.NUMBER },
          unitPrice: { type: Type.NUMBER },
          amount: { type: Type.NUMBER },
          taxRate: { type: Type.STRING },
        },
        required: ['name', 'quantity', 'unitPrice', 'amount'],
      },
    },
    riskSignals: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          level: { type: Type.STRING, description: 'info, warning, or high' },
          category: { type: Type.STRING, description: 'e.g. 敏感商品项, 票面质量, 疑似篡改, 个人消费线索' },
          message: { type: Type.STRING },
        },
        required: ['level', 'category', 'message'],
      },
    },
    tamperSignals: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '伪造或篡改特征线索（字体不一致、排版错位、翻拍/PS痕迹、税务监制章缺失、大小写金额不符等）',
    },
  },
  required: [
    'voucherType',
    'voucherTypeLabel',
    'invoiceNumber',
    'invoiceCode',
    'sellerName',
    'sellerTaxId',
    'buyerName',
    'issueDate',
    'amountExcludingTax',
    'taxAmount',
    'totalAmount',
    'currency',
    'suggestedCategoryId',
    'city',
    'ocrConfidence',
    'ocrSummary',
    'lineItems',
    'riskSignals',
  ],
};

// ==================== 3. Parse Policy Document ====================
const POLICY_DOC_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    candidates: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sourceClause: { type: Type.STRING },
          policyCode: { type: Type.STRING },
          policyName: { type: Type.STRING },
          policyType: {
            type: Type.STRING,
            description:
              'One of: accommodation_standard, transport_standard, travel_standard, meal_standard, hospitality_standard, level_standard, attachment_rule, over_limit_approval, dept_permission, personal_expense_ban, budget_control, saas_renewal_rule',
          },
          scopeLevel: {
            type: Type.STRING,
            description: 'One of: special_auth, project, department, legal_entity, region, job_level, group',
          },
          scopeSummary: { type: Type.STRING },
          categoryId: { type: Type.STRING },
          categoryName: { type: Type.STRING },
          conditions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                field: {
                  type: Type.STRING,
                  description:
                    'One of: city, cityTier, jobLevel, categoryId, departmentId, legalEntityId, unitAmount, totalAmount',
                },
                operator: { type: Type.STRING, description: 'One of: equals, in, gt, gte, lte' },
                value: { type: Type.STRING },
              },
              required: ['field', 'operator', 'value'],
            },
          },
          hasExplicitAmount: { type: Type.BOOLEAN },
          limitAmount: { type: Type.NUMBER, description: 'Numeric limit amount, or 0 if unspecified' },
          limitUnit: { type: Type.STRING, description: 'One of: 晚, 天, 人, 次, 单, 笔, 年' },
          action: {
            type: Type.STRING,
            description: 'One of: auto_pass, warn, require_exception, block, require_attachment',
          },
          effectiveDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
          requiredDocs: { type: Type.STRING },
          approvalCondition: { type: Type.STRING },
          exceptionHandling: { type: Type.STRING },
          ambiguityFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
          conflictWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
          confidenceLevel: { type: Type.STRING, description: 'high, medium, or needs_review' },
        },
        required: [
          'sourceClause',
          'policyCode',
          'policyName',
          'policyType',
          'scopeLevel',
          'scopeSummary',
          'categoryId',
          'categoryName',
          'conditions',
          'hasExplicitAmount',
          'limitAmount',
          'limitUnit',
          'action',
          'effectiveDate',
          'requiredDocs',
          'approvalCondition',
          'exceptionHandling',
          'ambiguityFlags',
          'conflictWarnings',
          'confidenceLevel',
        ],
      },
    },
  },
  required: ['candidates'],
};

// ==================== 4. Policy Q&A ====================
const POLICY_QA_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    covered: {
      type: Type.BOOLEAN,
      description: 'True ONLY if activePolicies explicitly cover the question; false if uncovered or ambiguous',
    },
    hasConflict: {
      type: Type.BOOLEAN,
      description: 'True if activePolicies contain conflicting clauses that need human resolution',
    },
    badgeLabel: { type: Type.STRING },
    tone: { type: Type.STRING, description: 'emerald, amber, rose, indigo, or blue' },
    headline: { type: Type.STRING },
    answerParagraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
    keyStandards: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          value: { type: Type.STRING },
        },
        required: ['label', 'value'],
      },
    },
    matchedPolicyCodes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Exact policyCode values from activePolicies used to answer',
    },
    canJumpToClaim: { type: Type.BOOLEAN },
    uncoveredTopic: { type: Type.STRING },
    needsRuleOwnerEscalation: { type: Type.BOOLEAN },
  },
  required: [
    'covered',
    'hasConflict',
    'badgeLabel',
    'tone',
    'headline',
    'answerParagraphs',
    'keyStandards',
    'matchedPolicyCodes',
    'canJumpToClaim',
    'uncoveredTopic',
    'needsRuleOwnerEscalation',
  ],
};

export function createAiRouter(): Router {
  const router = express.Router();

  // 1. POST /api/ai/parse-expense-intent
  router.post('/parse-expense-intent', async (req: Request, res: Response) => {
    const startedAt = Date.now();
    try {
      const body = req.body ?? {};
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt || prompt.length > MAX_PROMPT_CHARS) {
        return sendFallback(
          res,
          startedAt,
          'INVALID_INPUT',
          `报销/申请描述为空或超过 ${MAX_PROMPT_CHARS} 字上限。`,
          400
        );
      }

      if (!isAiConfigured()) {
        return sendFallback(
          res,
          startedAt,
          'API_KEY_NOT_CONFIGURED',
          '服务端未配置 GEMINI_API_KEY，已使用本地确定性规则引擎解析。',
          200
        );
      }

      const currentDate = isIsoDate(body.currentDate) ? body.currentDate : '2026-11-25';
      const knownCities = Array.isArray(body.knownCities) ? body.knownCities.slice(0, 50) : [];
      const knownProjects = Array.isArray(body.knownProjects) ? body.knownProjects.slice(0, 40) : [];
      const knownCategories = Array.isArray(body.knownCategories)
        ? body.knownCategories.slice(0, 40)
        : [];

      const systemInstruction = [
        '你是企业智能费用管理平台（云枢智费）的结构化意图抽取助手。',
        '严格边界：你只负责从员工自然语言中抽取结构化业务事实、意图和需人工确认项。',
        '严禁自行编造公司差旅限额或替代规则引擎判定是否超标/能否报销；费用标准、预算占用和审批路由将由下游确定性规则引擎计算。',
        '如果用户未明确提及某项金额，estimatedItems 中的 amount 请填 0，由下游规则引擎按职级与城市标准填充。',
        '如果用户提到相对时间（如“下周”、“明天”、“三天”），请结合 currentDate 推算合理的 YYYY-MM-DD 日期，并在 humanConfirmations 中提醒用户确认具体起止日期。',
      ].join('\n');

      const userPayload = JSON.stringify({
        prompt,
        currentDate,
        knownCities,
        knownProjects,
        knownCategories,
      });

      const result = await generateStructuredJson<Record<string, unknown>>({
        systemInstruction,
        contents: `请从以下员工需求描述中提取结构化费用意图 JSON：\n${userPayload}`,
        responseSchema: EXPENSE_INTENT_SCHEMA,
      });

      const raw = result.data;
      const validEventTypes = new Set([
        'business_travel',
        'client_hospitality',
        'conference_training',
        'procurement',
      ]);
      const eventType = validEventTypes.has(String(raw.eventType))
        ? String(raw.eventType)
        : 'business_travel';

      const days = clampNumber(raw.days, 1, 30, 3);
      const nights = clampNumber(raw.nights, 0, Math.max(0, days), Math.max(0, days - 1));
      const clientCount = clampNumber(raw.clientCount, 0, 100, 1);
      const startDate = isIsoDate(raw.startDate) ? raw.startDate : currentDate;
      const endDate = isIsoDate(raw.endDate) ? raw.endDate : startDate;

      const knownProjectIds = new Set(
        knownProjects
          .map((p: unknown) => (p && typeof p === 'object' ? String((p as { id?: unknown }).id || '') : ''))
          .filter(Boolean)
      );
      const rawProjId = typeof raw.matchedProjectId === 'string' ? raw.matchedProjectId.trim() : '';
      const matchedProjectId = knownProjectIds.has(rawProjId) ? rawProjId : '';

      const sanitized = {
        eventType,
        destinationCity:
          typeof raw.destinationCity === 'string' && raw.destinationCity.trim()
            ? raw.destinationCity.trim().slice(0, 24)
            : '北京',
        startDate,
        endDate,
        days,
        nights,
        clientCount,
        suggestedCustomer:
          typeof raw.suggestedCustomer === 'string' ? raw.suggestedCustomer.trim().slice(0, 80) : '',
        matchedProjectId,
        title: typeof raw.title === 'string' ? raw.title.trim().slice(0, 80) : '',
        purpose: typeof raw.purpose === 'string' ? raw.purpose.trim().slice(0, 240) : prompt.slice(0, 120),
        estimatedItems: Array.isArray(raw.estimatedItems)
          ? raw.estimatedItems.slice(0, 12).map((item: unknown) => {
              const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
              return {
                categoryId: typeof obj.categoryId === 'string' ? obj.categoryId.trim() : 'cat-office',
                label: typeof obj.label === 'string' ? obj.label.trim().slice(0, 60) : '费用项',
                amount: clampNumber(obj.amount, 0, 10_000_000, 0),
                quantity: clampNumber(obj.quantity, 1, 365, 1),
                unitLabel: typeof obj.unitLabel === 'string' ? obj.unitLabel.trim().slice(0, 8) : '单',
              };
            })
          : [],
        aiInferences: Array.isArray(raw.aiInferences)
          ? raw.aiInferences.map((s) => String(s).trim()).filter(Boolean).slice(0, 8)
          : [],
        humanConfirmations: Array.isArray(raw.humanConfirmations)
          ? raw.humanConfirmations.map((s) => String(s).trim()).filter(Boolean).slice(0, 8)
          : [],
      };

      const envelope: AiRouteEnvelope<typeof sanitized> = {
        source: 'live_llm',
        latencyMs: result.latencyMs,
        model: result.model,
        data: sanitized,
      };
      return res.json(envelope);
    } catch (err) {
      return handleRouteError(res, startedAt, err);
    }
  });

  // 2. POST /api/ai/parse-voucher (Multimodal JPG/PNG/WEBP/PDF)
  router.post('/parse-voucher', async (req: Request, res: Response) => {
    const startedAt = Date.now();
    try {
      const body = req.body ?? {};
      const fileName = typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 160) : '';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      const rawBase64 = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';

      if (!fileName || !rawBase64) {
        return sendFallback(res, startedAt, 'INVALID_INPUT', '缺少票据文件名或文件内容。', 400);
      }

      if (!ALLOWED_VOUCHER_MIMES.has(mimeType)) {
        return sendFallback(
          res,
          startedAt,
          'INVALID_INPUT',
          `不支持的票据格式（${mimeType || '未知'}），仅支持 JPG、PNG、WEBP 或 PDF。`,
          400
        );
      }

      const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleanBase64)) {
        return sendFallback(res, startedAt, 'INVALID_INPUT', '票据文件内容不是有效的 Base64 编码。', 400);
      }

      const estimatedBytes = Math.floor((cleanBase64.length * 3) / 4);
      if (estimatedBytes === 0 || estimatedBytes > MAX_VOUCHER_BYTES) {
        return sendFallback(
          res,
          startedAt,
          'INVALID_INPUT',
          '票据文件为空或超过 10MB 单文件大小限制。',
          400
        );
      }

      if (!isAiConfigured()) {
        return sendFallback(
          res,
          startedAt,
          'API_KEY_NOT_CONFIGURED',
          '服务端未配置 GEMINI_API_KEY，已切换为本地规则票据解析兜底。',
          200
        );
      }

      const systemInstruction = [
        '你是企业财务数电票与消费凭证多模态 OCR 识别专家。',
        '请准确识别图片或 PDF 中的发票/小票/水单/行程单字段，包括逐行商品或服务明细（lineItems）。',
        '必须重点检查以下风险线索并写入 riskSignals（如无风险可返回空数组）：',
        '1) 敏感或受限商品明细：如酒水、烟草/香烟、酒店洗衣费、SPA/美容、高档食材（燕窝/海参/茅台等）、购物卡/预付卡、个人日用品；',
        '2) 票面质量与真伪风险：如图片模糊翻拍、信息截断、金额/日期字迹不一致或疑似 PS 篡改；',
        '3) 严格基于画面真实内容抽取，未看清的字段留空或填 0，严禁凭空编造发票号或金额。',
        '注意：你只做票据事实提取与风险线索提示，最终查重、差标和能否报销由下游确定性规则引擎裁决。',
      ].join('\n');

      const result = await generateStructuredJson<Record<string, unknown>>({
        systemInstruction,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: `请识别这张票据（文件名：${fileName}），严格按 JSON Schema 提取票面信息、逐行商品明细（lineItems）与敏感项风险线索（riskSignals）。`,
            },
          ],
        },
        responseSchema: VOUCHER_SCHEMA,
      });

      const raw = result.data;
      const validTypes = new Set([
        'vat_electronic',
        'flight_itinerary',
        'train_ticket',
        'hotel_folio',
        'quota_receipt',
      ]);
      const voucherType = validTypes.has(String(raw.voucherType))
        ? (String(raw.voucherType) as
            | 'vat_electronic'
            | 'flight_itinerary'
            | 'train_ticket'
            | 'hotel_folio'
            | 'quota_receipt')
        : 'vat_electronic';

      const totalAmount = clampNumber(raw.totalAmount, 0, 100_000_000, 0);
      const taxAmount = clampNumber(raw.taxAmount, 0, totalAmount || 100_000_000, 0);
      const amountExcludingTax = clampNumber(
        raw.amountExcludingTax,
        0,
        totalAmount || 100_000_000,
        Math.max(0, Number((totalAmount - taxAmount).toFixed(2)))
      );

      const lineItems = Array.isArray(raw.lineItems)
        ? raw.lineItems.slice(0, 50).map((li: unknown) => {
            const obj = (li && typeof li === 'object' ? li : {}) as Record<string, unknown>;
            return {
              name: typeof obj.name === 'string' ? obj.name.trim().slice(0, 120) : '明细项',
              specification:
                typeof obj.specification === 'string' ? obj.specification.trim().slice(0, 60) : '',
              quantity: clampNumber(obj.quantity, 0, 100_000, 1),
              unitPrice: clampNumber(obj.unitPrice, 0, 100_000_000, 0),
              amount: clampNumber(obj.amount, 0, 100_000_000, 0),
              taxRate: typeof obj.taxRate === 'string' ? obj.taxRate.trim().slice(0, 16) : '',
            };
          })
        : [];

      const validRiskLevels = new Set(['info', 'warning', 'high']);
      const riskSignals = Array.isArray(raw.riskSignals)
        ? raw.riskSignals.slice(0, 20).map((rs: unknown) => {
            const obj = (rs && typeof rs === 'object' ? rs : {}) as Record<string, unknown>;
            return {
              level: (validRiskLevels.has(String(obj.level)) ? String(obj.level) : 'warning') as
                | 'info'
                | 'warning'
                | 'high',
              category: typeof obj.category === 'string' ? obj.category.trim().slice(0, 40) : '风险线索',
              message: typeof obj.message === 'string' ? obj.message.trim().slice(0, 200) : '',
            };
          }).filter((r) => Boolean(r.message))
        : [];

      const tamperSignals = Array.isArray(raw.tamperSignals)
        ? raw.tamperSignals
            .slice(0, 15)
            .map((t: unknown) => (typeof t === 'string' ? t.trim().slice(0, 160) : ''))
            .filter(Boolean)
        : [];

      const sanitized = {
        voucherType,
        voucherTypeLabel:
          typeof raw.voucherTypeLabel === 'string' && raw.voucherTypeLabel.trim()
            ? raw.voucherTypeLabel.trim().slice(0, 40)
            : '电子发票',
        tamperSignals,
        invoiceNumber:
          typeof raw.invoiceNumber === 'string' ? raw.invoiceNumber.trim().slice(0, 40) : '',
        invoiceCode: typeof raw.invoiceCode === 'string' ? raw.invoiceCode.trim().slice(0, 40) : '',
        sellerName:
          typeof raw.sellerName === 'string' && raw.sellerName.trim()
            ? raw.sellerName.trim().slice(0, 120)
            : '未识别销方商户',
        sellerTaxId: typeof raw.sellerTaxId === 'string' ? raw.sellerTaxId.trim().slice(0, 40) : '',
        buyerName: typeof raw.buyerName === 'string' ? raw.buyerName.trim().slice(0, 120) : '',
        issueDate: isIsoDate(raw.issueDate) ? raw.issueDate : new Date().toISOString().slice(0, 10),
        amountExcludingTax,
        taxAmount,
        totalAmount,
        currency: typeof raw.currency === 'string' && raw.currency.trim() ? raw.currency.trim().slice(0, 8) : 'CNY',
        suggestedCategoryId:
          typeof raw.suggestedCategoryId === 'string' && raw.suggestedCategoryId.trim()
            ? raw.suggestedCategoryId.trim()
            : 'cat-office',
        city: typeof raw.city === 'string' && raw.city.trim() ? raw.city.trim().slice(0, 24) : '上海',
        ocrConfidence: clampNumber(raw.ocrConfidence, 0, 1, 0.9),
        ocrSummary:
          typeof raw.ocrSummary === 'string' && raw.ocrSummary.trim()
            ? raw.ocrSummary.trim().slice(0, 240)
            : `多模态识别：${String(raw.sellerName || fileName)} · ¥${totalAmount.toLocaleString()}`,
        lineItems,
        riskSignals,
      };

      const envelope: AiRouteEnvelope<typeof sanitized> = {
        source: 'live_llm',
        latencyMs: result.latencyMs,
        model: result.model,
        data: sanitized,
      };
      return res.json(envelope);
    } catch (err) {
      return handleRouteError(res, startedAt, err);
    }
  });

  // 3. POST /api/ai/parse-policy-doc
  router.post('/parse-policy-doc', async (req: Request, res: Response) => {
    const startedAt = Date.now();
    try {
      const body = req.body ?? {};
      const rawText = typeof body.rawText === 'string' ? body.rawText.trim() : '';
      if (!rawText || rawText.length > MAX_POLICY_DOC_CHARS) {
        return sendFallback(
          res,
          startedAt,
          'INVALID_INPUT',
          `制度文本为空或超过 ${MAX_POLICY_DOC_CHARS} 字限制。`,
          400
        );
      }

      if (!isAiConfigured()) {
        return sendFallback(
          res,
          startedAt,
          'API_KEY_NOT_CONFIGURED',
          '服务端未配置 GEMINI_API_KEY，已使用本地规则型 NLP 抽取草稿。',
          200
        );
      }

      const existingPoliciesSummary = Array.isArray(body.existingPoliciesSummary)
        ? body.existingPoliciesSummary.slice(0, 60)
        : [];

      const systemInstruction = [
        '你是企业费控规则治理专家，负责把企业费用管理制度文本拆解为结构化规则草稿。',
        '核心红线：',
        '1) 所有解析出的规则均仅作为待财务人工确认的草稿（draft），绝不能假设自动生效。',
        '2) 若原文出现多金额对比（如“由原600元调整为不超过680元”），精准抽取新标准 680，切勿误抓旧金额。',
        '3) 若条款含“酌情、合理、原则上、视情况”等模糊表述或缺失明确数字限额/生效日，必须在 ambiguityFlags 中显式标出，并将 hasExplicitAmount 设为 false、confidenceLevel 设为 needs_review、action 设为 warn。',
        '4) 结合传入的 existingPoliciesSummary，若新条款与现行生效规则存在金额上限或适用口径冲突，必须在 conflictWarnings 中列出冲突的现行规则编号、名称与差异金额。',
        '5) categoryId 必须使用标准编码：cat-hotel / cat-flight / cat-local-trans / cat-meal / cat-hospitality / cat-office / cat-conference / cat-telecom / cat-software。',
      ].join('\n');

      const result = await generateStructuredJson<{ candidates: Record<string, unknown>[] }>({
        systemInstruction,
        contents: JSON.stringify({ rawText, existingPoliciesSummary }),
        responseSchema: POLICY_DOC_SCHEMA,
      });

      const validPolicyTypes = new Set([
        'accommodation_standard',
        'transport_standard',
        'travel_standard',
        'meal_standard',
        'hospitality_standard',
        'level_standard',
        'attachment_rule',
        'over_limit_approval',
        'dept_permission',
        'personal_expense_ban',
        'budget_control',
        'saas_renewal_rule',
      ]);
      const validScopeLevels = new Set([
        'special_auth',
        'project',
        'department',
        'legal_entity',
        'region',
        'job_level',
        'group',
      ]);
      const validActions = new Set([
        'auto_pass',
        'warn',
        'require_exception',
        'block',
        'require_attachment',
      ]);
      const validUnits = new Set(['晚', '天', '人', '次', '单', '笔', '年']);
      const validFields = new Set([
        'city',
        'cityTier',
        'jobLevel',
        'categoryId',
        'departmentId',
        'legalEntityId',
        'unitAmount',
        'totalAmount',
      ]);
      const validOps = new Set(['equals', 'in', 'gt', 'gte', 'lte']);

      const rawCandidates = Array.isArray(result.data.candidates) ? result.data.candidates : [];
      if (rawCandidates.length === 0) {
        return sendFallback(
          res,
          startedAt,
          'INVALID_MODEL_RESPONSE',
          '实时模型未抽取出有效条款，已自动回退本地规则解析。',
          200
        );
      }

      const candidates = rawCandidates.slice(0, 20).map((c, idx) => {
        const hasExplicitAmount = Boolean(c.hasExplicitAmount) && Number(c.limitAmount) > 0;
        const limitAmount = hasExplicitAmount ? clampNumber(c.limitAmount, 1, 100_000_000, 0) : undefined;
        const rawUnit = String(c.limitUnit || '单');
        const limitUnit = validUnits.has(rawUnit) ? rawUnit : '单';
        const rawAction = String(c.action || 'require_exception');
        const action = !hasExplicitAmount
          ? 'warn'
          : validActions.has(rawAction)
          ? rawAction
          : 'require_exception';
        const policyType = validPolicyTypes.has(String(c.policyType))
          ? String(c.policyType)
          : 'accommodation_standard';
        const scopeLevel = validScopeLevels.has(String(c.scopeLevel))
          ? String(c.scopeLevel)
          : 'group';
        const rawConds = Array.isArray(c.conditions) ? c.conditions : [];
        const conditions = rawConds
          .slice(0, 8)
          .map((cond: unknown, cIdx: number) => {
            const obj = (cond && typeof cond === 'object' ? cond : {}) as Record<string, unknown>;
            const field = String(obj.field || '');
            const operator = String(obj.operator || 'equals');
            const value = String(obj.value || '').trim();
            if (!validFields.has(field) || !validOps.has(operator) || !value) return null;
            return {
              id: `llm-c-${idx}-${cIdx}`,
              field,
              operator,
              value,
            };
          })
          .filter(Boolean);

        const ambiguityFlags = Array.isArray(c.ambiguityFlags)
          ? c.ambiguityFlags.map((s) => String(s).trim()).filter(Boolean).slice(0, 6)
          : [];
        const conflictWarnings = Array.isArray(c.conflictWarnings)
          ? c.conflictWarnings.map((s) => String(s).trim()).filter(Boolean).slice(0, 6)
          : [];

        return {
          sourceClause: String(c.sourceClause || '').trim().slice(0, 500),
          policyCode: String(c.policyCode || `RULE-AI-${idx + 1}`).trim().slice(0, 40),
          policyName: String(c.policyName || `导入规则草稿 ${idx + 1}`).trim().slice(0, 80),
          policyType,
          scopeLevel,
          scopeSummary: String(c.scopeSummary || '集团适用').trim().slice(0, 80),
          categoryId: String(c.categoryId || 'cat-office').trim(),
          categoryName: String(c.categoryName || '通用费用').trim().slice(0, 40),
          conditions,
          hasExplicitAmount,
          limitAmount,
          limitUnit,
          action,
          effectiveDate: isIsoDate(c.effectiveDate) ? c.effectiveDate : '2026-12-01',
          requiredDocs: String(c.requiredDocs || '增值税电子发票').trim().slice(0, 100),
          approvalCondition: String(c.approvalCondition || '待财务确认审批条件').trim().slice(0, 100),
          exceptionHandling: String(c.exceptionHandling || '需附超标说明').trim().slice(0, 100),
          ambiguityFlags,
          conflictWarnings,
          confidenceLevel:
            ambiguityFlags.length > 0
              ? 'needs_review'
              : conflictWarnings.length > 0
              ? 'medium'
              : c.confidenceLevel === 'high' || c.confidenceLevel === 'medium'
              ? c.confidenceLevel
              : 'high',
          status: 'draft' as const, // 服务端强制锁定 draft
        };
      });

      const envelope: AiRouteEnvelope<{ candidates: typeof candidates }> = {
        source: 'live_llm',
        latencyMs: result.latencyMs,
        model: result.model,
        data: { candidates },
      };
      return res.json(envelope);
    } catch (err) {
      return handleRouteError(res, startedAt, err);
    }
  });

  // 4. POST /api/ai/qa-policy
  router.post('/qa-policy', async (req: Request, res: Response) => {
    const startedAt = Date.now();
    try {
      const body = req.body ?? {};
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      const employeeContext =
        body.employeeContext && typeof body.employeeContext === 'object' ? body.employeeContext : {};
      const activePolicies = Array.isArray(body.activePolicies)
        ? body.activePolicies.slice(0, 80)
        : [];

      if (!question || question.length > MAX_QUESTION_CHARS) {
        return sendFallback(
          res,
          startedAt,
          'INVALID_INPUT',
          `问题为空或超过 ${MAX_QUESTION_CHARS} 字限制。`,
          400
        );
      }

      if (!isAiConfigured()) {
        return sendFallback(
          res,
          startedAt,
          'API_KEY_NOT_CONFIGURED',
          '服务端未配置 GEMINI_API_KEY，已由本地确定性制度问答引擎实时检索作答。',
          200
        );
      }

      const systemInstruction = [
        '你是企业费用制度智能问答助手（云枢智费）。',
        '最高红线（绝对禁止违反）：',
        '1) 你只能严格依据本次请求传入的 activePolicies（真实生效企业制度）与 employeeContext（职级、法人主体、企业治理模式）作答。',
        '2) 严禁编造任何未出现在 activePolicies 中的报销金额上限、补贴标准或报销结论！',
        '3) 必须返回实际命中的真实 policyCode（必须是 activePolicies 中原样存在的 code 字段）。',
        '4) 如果用户提问的主题（例如宠物寄养、居家办公家具、心理咨询、海外众筹等）在 activePolicies 中没有明确覆盖条款，或存在未解冲突，你必须诚实返回 covered=false、needsRuleOwnerEscalation=true、matchedPolicyCodes=[]、tone="indigo"，绝不允许猜测“可报”或“不可报”。',
        '5) 如果属于明确的个人生活/家庭聚餐/健身等非因公消费，且 activePolicies 包含非因公个人消费禁止制度（如 RULE-PERSONAL-BAN），请返回 covered=true、tone="rose"、canJumpToClaim=false 并引用该制度编号。',
        '6) 回答用通俗清晰的中文分段表述，避免生硬 ERP 术语，并在 keyStandards 中提炼 2-4 条关键标准速览。',
      ].join('\n');

      const result = await generateStructuredJson<Record<string, unknown>>({
        systemInstruction,
        contents: JSON.stringify({
          question,
          employeeContext,
          activePolicies,
        }),
        responseSchema: POLICY_QA_SCHEMA,
      });

      const raw = result.data;
      const validCodes = new Set(
        activePolicies
          .map((p: unknown) => (p && typeof p === 'object' ? String((p as { code?: unknown }).code || '') : ''))
          .filter(Boolean)
      );
      const matchedPolicyCodes = Array.isArray(raw.matchedPolicyCodes)
        ? Array.from(
            new Set(
              raw.matchedPolicyCodes
                .map((c) => String(c).trim())
                .filter((c) => validCodes.has(c))
            )
          )
        : [];

      // 若模型声称 covered=true 但未命中任何有效制度编号，强制按未覆盖处理以杜绝幻觉
      const hasConflict = Boolean(raw.hasConflict);
      const covered = Boolean(raw.covered) && matchedPolicyCodes.length > 0 && !hasConflict;
      const needsRuleOwnerEscalation = !covered || hasConflict || Boolean(raw.needsRuleOwnerEscalation);

      const validTones = new Set(['emerald', 'amber', 'rose', 'indigo', 'blue']);
      const tone = (
        needsRuleOwnerEscalation
          ? 'indigo'
          : validTones.has(String(raw.tone))
          ? String(raw.tone)
          : 'emerald'
      ) as 'emerald' | 'amber' | 'rose' | 'indigo' | 'blue';

      const sanitized = {
        covered,
        hasConflict,
        badgeLabel:
          typeof raw.badgeLabel === 'string' && raw.badgeLabel.trim()
            ? raw.badgeLabel.trim().slice(0, 32)
            : needsRuleOwnerEscalation
            ? '制度未覆盖 · 需财务确认'
            : '实时 AI 基于生效制度解答',
        tone,
        headline:
          typeof raw.headline === 'string' && raw.headline.trim()
            ? raw.headline.trim().slice(0, 140)
            : needsRuleOwnerEscalation
            ? '公司现行生效制度暂未覆盖该问题，系统不会替您猜测'
            : '已基于公司现行生效制度为您解答',
        answerParagraphs: Array.isArray(raw.answerParagraphs)
          ? raw.answerParagraphs.map((s) => String(s).trim()).filter(Boolean).slice(0, 6)
          : [],
        keyStandards: Array.isArray(raw.keyStandards)
          ? raw.keyStandards
              .slice(0, 6)
              .map((kv: unknown) => {
                const obj = (kv && typeof kv === 'object' ? kv : {}) as Record<string, unknown>;
                return {
                  label: String(obj.label || '').trim().slice(0, 40),
                  value: String(obj.value || '').trim().slice(0, 100),
                };
              })
              .filter((kv) => kv.label && kv.value)
          : [],
        matchedPolicyCodes,
        canJumpToClaim: Boolean(raw.canJumpToClaim) && covered && tone !== 'rose',
        uncoveredTopic:
          typeof raw.uncoveredTopic === 'string' ? raw.uncoveredTopic.trim().slice(0, 60) : '',
        needsRuleOwnerEscalation,
      };

      const envelope: AiRouteEnvelope<typeof sanitized> = {
        source: 'live_llm',
        latencyMs: result.latencyMs,
        model: result.model,
        data: sanitized,
      };
      return res.json(envelope);
    } catch (err) {
      return handleRouteError(res, startedAt, err);
    }
  });

  // 5. POST /api/ai/tts (Chinese Voiceover WAV Synthesis via Gemini TTS)
  const ALLOWED_VOICES = new Set(['Kore', 'Charon', 'Zephyr', 'Puck', 'Fenrir']);
  const MAX_TTS_CHARS = 600;

  router.post('/tts', async (req: Request, res: Response) => {
    const startedAt = Date.now();
    try {
      const body = req.body ?? {};
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!text || text.length > MAX_TTS_CHARS) {
        return sendFallback(
          res,
          startedAt,
          'INVALID_INPUT',
          `语音文本为空或超过 ${MAX_TTS_CHARS} 字限制。`,
          400
        );
      }

      if (!isAiConfigured()) {
        return sendFallback(
          res,
          startedAt,
          'API_KEY_NOT_CONFIGURED',
          '服务端未配置 GEMINI_API_KEY，已自动切换浏览器本地中文朗读。',
          200
        );
      }

      const rawVoice = typeof body.voiceName === 'string' ? body.voiceName.trim() : 'Kore';
      const voiceName = (ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'Kore') as
        | 'Kore'
        | 'Charon'
        | 'Zephyr'
        | 'Puck'
        | 'Fenrir';
      const style =
        typeof body.style === 'string' && body.style.trim()
          ? body.style.trim().slice(0, 160)
          : undefined;

      const result = await generateSpeechWav({
        text,
        voiceName,
        style,
      });

      const envelope: AiRouteEnvelope<{
        audioBase64: string;
        mimeType: 'audio/wav';
        voiceName: string;
        cached: boolean;
      }> = {
        source: 'live_llm',
        latencyMs: result.latencyMs,
        model: result.model,
        data: {
          audioBase64: result.audioBase64,
          mimeType: result.mimeType,
          voiceName: result.voiceName,
          cached: result.cached,
        },
      };
      return res.json(envelope);
    } catch (err) {
      return handleRouteError(res, startedAt, err);
    }
  });

  return router;
}
