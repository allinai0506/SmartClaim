import { getGovernanceProfile } from '../data/governanceModes';
import {
  ParsedPolicyImportCandidate,
  parsePolicyDocumentToDrafts,
} from '../data/v11Data';
import {
  ExtractedExpenseIntentPayload,
  ParsedAIExpensePlan,
  SimulatedOCRTemplate,
  buildParsedExpensePlanFromIntent,
  parseNaturalLanguageRequest,
} from '../engines/aiEngine';
import {
  PolicyQaReply,
  UploadedVoucherDraft,
  VoucherLineItem,
  VoucherRiskSignal,
  answerEmployeePolicyQuestion,
  createVoucherFromUploadedFile,
  evaluateGuidedEmployeeClaim,
  parseEmployeeExpenseInput,
} from '../engines/employeeClaimEngine';
import {
  Budget,
  Employee,
  ExpenseCategory,
  ExpensePolicy,
  Organization,
  PlatformState,
  PocConfig,
  Project,
} from '../types/domain';

export type AiExecutionSource = 'live_llm' | 'fallback_local';

export interface AiEnvelope<T> {
  source: AiExecutionSource;
  latencyMs: number;
  model?: string;
  data: T | null;
  warnings?: string[];
  fallbackReason?: string;
}

export interface AiHealthStatus {
  ok: boolean;
  aiConfigured: boolean;
  model: string;
  mode?: string;
}

const KNOWN_CITIES = [
  '北京',
  '上海',
  '深圳',
  '广州',
  '杭州',
  '成都',
  '南京',
  '苏州',
  '武汉',
  '西安',
  '重庆',
  '天津',
];

const SUPPORTED_MULTIMODAL_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

async function postAiEndpoint<T>(
  path: string,
  payload: Record<string, unknown>,
  timeoutMs = 18_000
): Promise<AiEnvelope<T>> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const json = (await res.json()) as AiEnvelope<T>;
    if (!json || (json.source !== 'live_llm' && json.source !== 'fallback_local')) {
      return {
        source: 'fallback_local',
        latencyMs: Date.now() - startedAt,
        data: null,
        warnings: ['服务端返回格式异常，已切换至本地确定性规则引擎。'],
      };
    }
    return json;
  } catch {
    return {
      source: 'fallback_local',
      latencyMs: Date.now() - startedAt,
      data: null,
      warnings: ['AI 服务连接不可用或超时，已自动回退至本地确定性规则引擎。'],
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchAiHealth(): Promise<AiHealthStatus> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error('health check failed');
    return (await res.json()) as AiHealthStatus;
  } catch {
    return { ok: false, aiConfigured: false, model: 'local-deterministic' };
  }
}

// ==================== 1. Expense Intent Parsing ====================
export async function parseExpenseIntentWithFallback(params: {
  prompt: string;
  employee: Employee;
  employees: Employee[];
  organizations: Organization[];
  projects: Project[];
  budgets: Budget[];
  policies: ExpensePolicy[];
  categories?: ExpenseCategory[];
  pocApprovalConfig?: PocConfig['approvalRules'];
}): Promise<{ plan: ParsedAIExpensePlan; source: AiExecutionSource; notice?: string }> {
  const envelope = await postAiEndpoint<ExtractedExpenseIntentPayload>(
    '/api/ai/parse-expense-intent',
    {
      prompt: params.prompt,
      currentDate: new Date().toISOString().slice(0, 10),
      knownCities: KNOWN_CITIES,
      knownProjects: params.projects.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        customerName: p.customerName,
      })),
      knownCategories: (params.categories || []).map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
      })),
    }
  );

  if (envelope.source === 'live_llm' && envelope.data) {
    const plan = buildParsedExpensePlanFromIntent({
      rawPrompt: params.prompt,
      intent: envelope.data,
      employee: params.employee,
      employees: params.employees,
      organizations: params.organizations,
      projects: params.projects,
      budgets: params.budgets,
      policies: params.policies,
      pocApprovalConfig: params.pocApprovalConfig,
      aiModel: envelope.model,
      aiLatencyMs: envelope.latencyMs,
    });
    return {
      plan,
      source: 'live_llm',
      notice: `实时模型（${envelope.model || 'Gemini'} · ${envelope.latencyMs}ms）抽取意图，差标与预算由确定性规则引擎计算`,
    };
  }

  const fallbackPlan = parseNaturalLanguageRequest({
    prompt: params.prompt,
    employee: params.employee,
    employees: params.employees,
    organizations: params.organizations,
    projects: params.projects,
    budgets: params.budgets,
    policies: params.policies,
    pocApprovalConfig: params.pocApprovalConfig,
  });
  const notice = envelope.warnings?.[0] || '当前使用本地确定性规则引擎解析';
  return {
    plan: {
      ...fallbackPlan,
      aiSource: 'fallback_local',
      aiLatencyMs: envelope.latencyMs,
      aiNotice: notice,
    },
    source: 'fallback_local',
    notice,
  };
}

// ==================== 2. Multimodal Voucher OCR ====================
interface LlmVoucherData {
  voucherType: UploadedVoucherDraft['fileType'];
  voucherTypeLabel: string;
  invoiceNumber: string;
  invoiceCode: string;
  sellerName: string;
  sellerTaxId: string;
  buyerName: string;
  issueDate: string;
  amountExcludingTax: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  suggestedCategoryId: string;
  city: string;
  ocrConfidence: number;
  ocrSummary: string;
  lineItems: VoucherLineItem[];
  riskSignals: VoucherRiskSignal[];
  tamperSignals?: string[];
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
}

function inferMimeType(file: File): string {
  if (file.type) return file.type.toLowerCase();
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return 'application/octet-stream';
}

export async function parseVoucherFileWithFallback(
  file: File,
  hintAmount?: number
): Promise<{
  voucher: UploadedVoucherDraft;
  templateForLedger: SimulatedOCRTemplate;
  source: AiExecutionSource;
  notice?: string;
}> {
  const mimeType = inferMimeType(file);
  const canCallMultimodal =
    SUPPORTED_MULTIMODAL_MIMES.has(mimeType) && file.size > 0 && file.size <= 10 * 1024 * 1024;

  if (canCallMultimodal) {
    try {
      const base64Data = await readFileAsBase64(file);
      const envelope = await postAiEndpoint<LlmVoucherData>('/api/ai/parse-voucher', {
        fileName: file.name,
        mimeType,
        base64Data,
      });

      if (envelope.source === 'live_llm' && envelope.data) {
        const d = envelope.data;
        const totalAmount = d.totalAmount > 0 ? d.totalAmount : hintAmount || 0;
        const taxAmount = d.taxAmount >= 0 ? d.taxAmount : 0;
        const amountExcl =
          d.amountExcludingTax > 0
            ? d.amountExcludingTax
            : Math.max(0, Number((totalAmount - taxAmount).toFixed(2)));
        const invNum =
          d.invoiceNumber || `26${Date.now().toString().slice(-6)}`;
        const invCode = d.invoiceCode || '011002600999';

        const voucher: UploadedVoucherDraft = {
          id: `uv-llm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          fileName: file.name,
          fileType: d.voucherType,
          fileTypeLabel: d.voucherTypeLabel || '电子发票',
          invoiceNumber: invNum,
          invoiceCode: invCode,
          sellerName: d.sellerName || '电子票据开票商户',
          sellerTaxId: d.sellerTaxId || '',
          buyerName: d.buyerName || '上海云枢科技集团有限公司',
          issueDate: d.issueDate || new Date().toISOString().slice(0, 10),
          amount: totalAmount,
          taxAmount,
          currency: d.currency || 'CNY',
          suggestedCategoryId: d.suggestedCategoryId || 'cat-office',
          city: d.city || '上海',
          ocrConfidence: d.ocrConfidence,
          ocrSummary: d.ocrSummary,
          ocrSource: 'live_llm',
          ocrModel: envelope.model,
          lineItems: d.lineItems || [],
          riskSignals: d.riskSignals || [],
          tamperSignals: Array.isArray(d.tamperSignals) ? d.tamperSignals : [],
        };

        const templateForLedger: SimulatedOCRTemplate = {
          id: `tpl-llm-${Date.now()}`,
          label: `${voucher.sellerName}（¥${totalAmount.toLocaleString()}）`,
          description: voucher.ocrSummary,
          invoice: {
            invoiceCode: invCode,
            invoiceNumber: invNum,
            type: voucher.fileType,
            typeLabel: voucher.fileTypeLabel,
            sellerName: voucher.sellerName,
            sellerTaxId: voucher.sellerTaxId || '待核验税号',
            buyerName: voucher.buyerName || '上海云枢科技集团有限公司',
            issueDate: voucher.issueDate,
            amount: amountExcl,
            taxAmount,
            totalAmount,
            ocrConfidence: d.ocrConfidence || 0.92,
            verificationStatus: 'verified',
            verificationSource: 'live_llm_ocr',
            attachmentFormat: mimeType === 'application/pdf' ? 'PDF' : 'JPG',
            lineItems: voucher.lineItems,
            riskSignals: voucher.riskSignals,
            tamperSignals: voucher.tamperSignals,
            fileName: file.name,
          },
          suggestedCategoryId: voucher.suggestedCategoryId || 'cat-office',
          city: voucher.city || '上海',
          quantity: 1,
          unitLabel: voucher.suggestedCategoryId === 'cat-hotel' ? '晚' : '单',
        };

        return {
          voucher,
          templateForLedger,
          source: 'live_llm',
          notice: `实时多模态模型（${envelope.model || 'Gemini'} · ${envelope.latencyMs}ms）完成票面与商品明细抽取`,
        };
      }

      const localFallback = createVoucherFromUploadedFile(file.name, hintAmount);
      const notice = envelope.warnings?.[0] || '已使用本地规则引擎解析票据';
      return buildLocalVoucherReturn(localFallback, mimeType, notice);
    } catch {
      const localFallback = createVoucherFromUploadedFile(file.name, hintAmount);
      return buildLocalVoucherReturn(
        localFallback,
        mimeType,
        '文件读取或模型调用失败，已回退本地规则解析'
      );
    }
  }

  const localFallback = createVoucherFromUploadedFile(file.name, hintAmount);
  const notice = !SUPPORTED_MULTIMODAL_MIMES.has(mimeType)
    ? `当前格式（${file.name.split('.').pop()?.toUpperCase() || '未知'}）使用本地规则解析（实时多模态支持 JPG/PNG/WEBP/PDF）`
    : '文件超过 10MB 上限，已切换本地规则解析';
  return buildLocalVoucherReturn(localFallback, mimeType, notice);
}

function buildLocalVoucherReturn(
  local: UploadedVoucherDraft,
  mimeType: string,
  notice: string
): {
  voucher: UploadedVoucherDraft;
  templateForLedger: SimulatedOCRTemplate;
  source: AiExecutionSource;
  notice: string;
} {
  const voucher: UploadedVoucherDraft = {
    ...local,
    ocrSource: 'fallback_local',
  };
  const amountExcl = Math.max(0, Number((local.amount - local.taxAmount).toFixed(2)));
  const templateForLedger: SimulatedOCRTemplate = {
    id: `tpl-local-${Date.now()}`,
    label: `${local.sellerName}（¥${local.amount.toLocaleString()}）`,
    description: local.ocrSummary,
    invoice: {
      invoiceCode: local.invoiceCode,
      invoiceNumber: local.invoiceNumber,
      type: local.fileType,
      typeLabel: local.fileTypeLabel,
      sellerName: local.sellerName,
      sellerTaxId: '91310000MA1LOCAL00',
      buyerName: '上海云枢科技集团有限公司',
      issueDate: local.issueDate,
      amount: amountExcl,
      taxAmount: local.taxAmount,
      totalAmount: local.amount,
      ocrConfidence: 0.9,
      verificationStatus: 'verified',
      verificationSource: 'simulated_local_engine',
      attachmentFormat: mimeType === 'application/pdf' ? 'PDF' : 'JPG',
      fileName: local.fileName,
    },
    suggestedCategoryId: local.fileType === 'hotel_folio' ? 'cat-hotel' : 'cat-local-trans',
    city: '上海',
    quantity: 1,
    unitLabel: local.fileType === 'hotel_folio' ? '晚' : '单',
  };
  return { voucher, templateForLedger, source: 'fallback_local', notice };
}

// ==================== 3. Policy Document Parsing (Always Draft) ====================
interface LlmPolicyCandidateRaw {
  sourceClause: string;
  policyCode: string;
  policyName: string;
  policyType: ExpensePolicy['policyType'];
  scopeLevel: ExpensePolicy['scopeLevel'];
  scopeSummary: string;
  categoryId: string;
  categoryName: string;
  conditions: ExpensePolicy['conditions'];
  hasExplicitAmount: boolean;
  limitAmount?: number;
  limitUnit: ExpensePolicy['limitUnit'];
  action: ExpensePolicy['action'];
  effectiveDate: string;
  requiredDocs: string;
  approvalCondition: string;
  exceptionHandling: string;
  ambiguityFlags: string[];
  conflictWarnings: string[];
  confidenceLevel: 'high' | 'medium' | 'needs_review';
  status: 'draft';
}

export async function parsePolicyDocWithFallback(
  rawText: string,
  existingPolicies: ExpensePolicy[]
): Promise<{
  candidates: ParsedPolicyImportCandidate[];
  source: AiExecutionSource;
  notice?: string;
}> {
  const existingPoliciesSummary = existingPolicies
    .filter((p) => p.status === 'active')
    .map((p) => ({
      code: p.code,
      name: p.name,
      version: p.version,
      policyType: p.policyType,
      limitAmount: p.limitAmount,
      limitUnit: p.limitUnit,
      action: p.action,
      conditions: p.conditions.map((c) => `${c.field} ${c.operator} ${c.value}`),
    }));

  const envelope = await postAiEndpoint<{ candidates: LlmPolicyCandidateRaw[] }>(
    '/api/ai/parse-policy-doc',
    { rawText, existingPoliciesSummary }
  );

  if (envelope.source === 'live_llm' && envelope.data && envelope.data.candidates.length > 0) {
    const ts = Date.now();
    const mapped: ParsedPolicyImportCandidate[] = envelope.data.candidates.map((c, idx) => {
      const limitAmount = c.hasExplicitAmount && c.limitAmount ? c.limitAmount : undefined;
      const limitUnit = c.limitUnit || '单';
      const action: ExpensePolicy['action'] = !limitAmount ? 'warn' : c.action || 'require_exception';
      return {
        tempId: `llm-imp-${ts}-${idx}`,
        sourceClause: c.sourceClause,
        scopeSummary: c.scopeSummary,
        categoryName: c.categoryName,
        amountSummary: limitAmount
          ? `≤ ¥${limitAmount}/${limitUnit}`
          : '未明确额度（模糊条款）',
        approvalCondition: c.approvalCondition,
        exceptionHandling: c.exceptionHandling,
        effectiveDate: c.effectiveDate,
        requiredDocs: c.requiredDocs,
        ambiguityFlags: c.ambiguityFlags || [],
        conflictWarnings: c.conflictWarnings || [],
        confidenceLevel: c.confidenceLevel || 'medium',
        parserEngineLabel: `实时大模型结构化抽取（${envelope.model || 'Gemini'} · 强制草稿隔离）`,
        policyDraft: {
          id: `pol-llm-imp-${ts}-${idx}`,
          code: c.policyCode || `RULE-AI-${idx + 1}`,
          name: c.policyName || `AI 导入规则草稿 ${idx + 1}`,
          policyType: c.policyType || 'accommodation_standard',
          scopeLevel: c.scopeLevel || 'group',
          conflictStrategy:
            c.policyType === 'accommodation_standard' || c.policyType === 'level_standard'
              ? 'override_by_priority'
              : 'strictest_wins',
          description: c.sourceClause,
          logicOperator: 'AND',
          conditions:
            c.conditions && c.conditions.length > 0
              ? c.conditions
              : [
                  {
                    id: `llm-c-fb-${idx}`,
                    field: 'categoryId',
                    operator: 'equals',
                    value: c.categoryId || 'cat-office',
                  },
                ],
          limitAmount,
          limitUnit,
          action,
          actionDescription: !limitAmount
            ? '未提取到明确上限，需财务人工补录限额'
            : action === 'block'
            ? `超过 ${limitAmount} 元/${limitUnit} 硬阻断`
            : `超过 ${limitAmount} 元/${limitUnit} 进入例外审批`,
          priority: 2,
          effectiveDate: c.effectiveDate || '2026-12-01',
          version: 'v1.0',
          status: 'draft', // 客户端再次强制锁定 draft
          history: [],
        },
      };
    });

    return {
      candidates: mapped,
      source: 'live_llm',
      notice: `实时模型（${envelope.model || 'Gemini'} · ${envelope.latencyMs}ms）抽取 ${mapped.length} 条规则草稿，严格隔离待财务复核`,
    };
  }

  const fallbackCandidates = parsePolicyDocumentToDrafts(rawText, existingPolicies);
  const notice = envelope.warnings?.[0] || '当前使用本地规则型 NLP 抽取制度草稿';
  return {
    candidates: fallbackCandidates,
    source: 'fallback_local',
    notice,
  };
}

// ==================== 4. Policy Semantic Q&A (Grounded Only in activePolicies) ====================
interface LlmPolicyQaPayload {
  covered: boolean;
  hasConflict: boolean;
  badgeLabel: string;
  tone: 'emerald' | 'amber' | 'rose' | 'indigo' | 'blue';
  headline: string;
  answerParagraphs: string[];
  keyStandards: { label: string; value: string }[];
  matchedPolicyCodes: string[];
  canJumpToClaim: boolean;
  uncoveredTopic: string;
  needsRuleOwnerEscalation: boolean;
}

export async function askPolicyQuestionWithFallback(
  question: string,
  state: PlatformState,
  employee: Employee
): Promise<PolicyQaReply> {
  const activePolicies = state.policies.filter((p) => p.status === 'active');
  const govProfile = getGovernanceProfile(state.enterpriseGovernanceMode);
  const financeOwner =
    state.employees.find((e) => e.role === 'finance') ||
    state.employees.find((e) => e.id === 'emp-03') ||
    employee;

  const envelope = await postAiEndpoint<LlmPolicyQaPayload>('/api/ai/qa-policy', {
    question,
    employeeContext: {
      jobLevel: employee.jobLevel,
      jobLevelLabel: employee.jobLevelLabel,
      legalEntityId: employee.legalEntityId,
      departmentId: employee.departmentId,
      governanceMode: state.enterpriseGovernanceMode,
      governanceModeLabel: govProfile.shortLabel,
      governanceHint: govProfile.employeePolicyHint,
    },
    activePolicies: activePolicies.map((p) => ({
      code: p.code,
      name: p.name,
      version: p.version,
      effectiveDate: p.effectiveDate,
      policyType: p.policyType,
      scopeLevel: p.scopeLevel,
      limitAmount: p.limitAmount,
      limitUnit: p.limitUnit,
      action: p.action,
      description: p.description,
      conditions: p.conditions.map((c) => `${c.field} ${c.operator} ${c.value}`),
    })),
  });

  if (envelope.source === 'live_llm' && envelope.data) {
    const d = envelope.data;
    const nowStr = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    const matchedCitations = activePolicies
      .filter((p) => d.matchedPolicyCodes.includes(p.code))
      .map((p) => ({
        policyId: p.id,
        policyCode: p.code,
        policyName: p.name,
        version: p.version,
        effectiveDate: p.effectiveDate,
      }));

    // 若触发未覆盖或冲突（Path E），构造真实转交草稿与解释，保证转交财务规则负责人闭环可用
    let escalationDraft;
    let escalationExplanation;
    const needsEscalation = d.needsRuleOwnerEscalation || !d.covered || d.hasConflict;
    if (needsEscalation) {
      const draft = parseEmployeeExpenseInput({
        rawInput: question,
        inputMethod: 'text',
        employee,
        businessEvents: state.businessEvents,
        expenseRequests: state.expenseRequests,
        projects: state.projects,
        governanceMode: state.enterpriseGovernanceMode,
      });
      draft.isUncoveredExpense = !d.hasConflict;
      draft.hasSimulatedRuleConflict = d.hasConflict;
      draft.uncoveredTopicLabel = d.uncoveredTopic || question.slice(0, 24);
      escalationDraft = draft;
      escalationExplanation = evaluateGuidedEmployeeClaim(draft, state, employee);
    }

    const keyStandards = [...(d.keyStandards || [])];
    if (!keyStandards.some((kv) => kv.label.includes('治理模式'))) {
      keyStandards.push({
        label: '当前企业治理模式',
        value: `${govProfile.shortLabel}（${govProfile.tagline}）`,
      });
    }

    return {
      id: `qa-llm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      question: question.trim(),
      badgeLabel: d.badgeLabel,
      tone: needsEscalation ? 'indigo' : d.tone,
      headline: d.headline,
      answerParagraphs:
        d.answerParagraphs.length > 0
          ? d.answerParagraphs
          : ['已根据公司现行生效制度检索并整理结论。'],
      keyStandards,
      citations: matchedCitations,
      canJumpToClaim: d.canJumpToClaim && !needsEscalation,
      suggestedClaimText: d.canJumpToClaim && !needsEscalation ? question.trim() : undefined,
      needsRuleOwnerEscalation: needsEscalation,
      escalationDraft,
      escalationExplanation,
      ruleOwnerName: financeOwner.name,
      createdAt: nowStr,
      aiSource: 'live_llm',
      aiModel: envelope.model,
      aiLatencyMs: envelope.latencyMs,
      aiNotice: `实时模型（${envelope.model || 'Gemini'} · ${envelope.latencyMs}ms）严格基于 ${activePolicies.length} 条生效制度作答`,
    };
  }

  const localReply = answerEmployeePolicyQuestion(question, state, employee);
  return {
    ...localReply,
    aiSource: 'fallback_local',
    aiLatencyMs: envelope.latencyMs,
    aiNotice: envelope.warnings?.[0] || '本地确定性制度问答引擎实时检索作答',
  };
}
