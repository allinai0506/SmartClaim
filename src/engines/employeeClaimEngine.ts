import { getGovernanceProfile } from '../data/governanceModes';
import {
  Budget,
  BusinessEvent,
  Employee,
  EnterpriseGovernanceMode,
  ExpenseCategory,
  ExpensePolicy,
  ExpenseRequest,
  FraudRiskSignal,
  Invoice,
  PlatformState,
  Project,
  ProjectAllocation,
  RuleEvaluationItem,
  Transaction,
} from '../types/domain';
import {
  analyzeInvoiceFraudSignals,
  hasBlockingOrHighFraudRisk,
  round2,
} from './fraudDetectionEngine';
import {
  PolicySimulationResult,
  SCOPE_LEVEL_LABELS,
  evaluatePoliciesForContext,
  getApplicableTravelStandard,
} from './ruleEngine';

export type GuidedRuleOutcome =
  | 'A_PASS'
  | 'B_MISSING_MATERIAL'
  | 'C_OVER_STANDARD'
  | 'D_NOT_ALLOWED'
  | 'E_UNCOVERED_OR_CONFLICT'
  | 'CORP_CARD_NOT_REIMBURSEMENT';

export interface VoucherLineItem {
  name: string;
  specification?: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  taxRate?: string;
}

export interface VoucherRiskSignal {
  level: 'info' | 'warning' | 'high';
  category: string;
  message: string;
}

export interface UploadedVoucherDraft {
  id: string;
  fileName: string;
  fileType: 'vat_electronic' | 'flight_itinerary' | 'train_ticket' | 'hotel_folio' | 'quota_receipt';
  fileTypeLabel: string;
  invoiceNumber: string;
  invoiceCode: string;
  sellerName: string;
  sellerTaxId?: string;
  buyerName?: string;
  issueDate: string;
  amount: number;
  taxAmount: number;
  currency?: string;
  suggestedCategoryId?: string;
  city?: string;
  ocrConfidence?: number;
  ocrSummary: string;
  ocrSource?: 'live_llm' | 'fallback_local';
  ocrModel?: string;
  lineItems?: VoucherLineItem[];
  riskSignals?: VoucherRiskSignal[];
  tamperSignals?: string[];
}

export interface MinimalFollowUpQuestion {
  id: 'amount' | 'purpose' | 'incurredDate' | 'guestList' | 'nights';
  question: string;
  placeholder: string;
  inputType: 'number' | 'text' | 'date';
  required: boolean;
}

export interface GuidedExpenseDraft {
  rawInput: string;
  inputMethod: 'text' | 'voice' | 'upload' | 'spend_record';
  plainTitle: string;
  plainPurpose: string;
  amount: number;
  incurredDate: string;
  city: string;
  merchant: string;
  categoryId: string;
  categoryPlainName: string;
  quantity: number;
  unitLabel: '晚' | '天' | '人' | '次' | '单';
  hasInvoice: boolean;
  vouchers: UploadedVoucherDraft[];
  guestList: string;
  matchedEventId?: string;
  matchedEventLabel?: string;
  sourceTransactionId?: string;
  isCorporateCardSpend: boolean;
  isPersonalExpense: boolean;
  personalExpenseReason?: string;
  isUncoveredExpense: boolean;
  uncoveredTopicLabel?: string;
  hasSimulatedRuleConflict?: boolean;
  conflictDetail?: string;
  exceptionReason: string;
  confidenceNote: string;
  minimalQuestions: MinimalFollowUpQuestion[];
  // V1.4 渐进披露专业能力字段（默认折叠关闭，按需或由治理模式/自然语言自动展开）
  expenseRequestId?: string;
  soePostHocException?: boolean; // 国企模式下无事前申请时，选择事后补单例外路径
  projectId?: string;
  enableInvoiceSplit?: boolean;
  splitSecondAmount?: number;
  splitSecondCategoryId?: string;
  splitSecondNote?: string;
  enableProjectAllocation?: boolean;
  projectAllocations?: ProjectAllocation[];
  enableAdvanceOffset?: boolean;
  advanceOffsetAmount?: number;
  mncComplianceConfirmed?: boolean;
  mncExternalOrgTitle?: string;
  autoExpandedReasons?: string[];
  // V1.5 超标个人补差价（Flexible Co-pay）
  acceptOverStandardCoPay?: boolean;
  employeeCoPayAmount?: number;
}

export interface MatchedPolicyCitation {
  policyId: string;
  policyCode: string;
  policyName: string;
  version: string;
  effectiveDate: string;
  scopeLabel: string;
  standardText: string;
  actualText: string;
  status: 'pass' | 'warning' | 'exception_required' | 'block';
  reason: string;
}

export interface GuidedRuleExplanation {
  outcome: GuidedRuleOutcome;
  canSubmit: boolean;
  requiresExceptionReason: boolean;
  needsRuleOwnerEscalation: boolean;
  headline: string;
  subheadline: string;
  canReimburseLabel: string;
  companyStandardSummary: string;
  actualSummary: string;
  overageAmount?: number;
  overageUnit?: string;
  whyExplanation: string;
  missingMaterials: {
    id: string;
    label: string;
    whyRequired: string;
    actionType:
      | 'upload_invoice'
      | 'fill_guest_list'
      | 'select_request'
      | 'select_project'
      | 'confirm_mnc_compliance';
  }[];
  nextStepText: string;
  alternativeAdvice?: string;
  governanceNotice?: string;
  availableBudgetAmount?: number;
  // V1.5 超标个人补差价 & 风控透出字段
  coPayEligible?: boolean;
  coPayApplied?: boolean;
  standardLimitTotal?: number;
  suggestedCoPayAmount?: number;
  employeeCoPayAmount?: number;
  reimbursableAmount?: number;
  governanceCoPayMode?: 'agile_highlight' | 'strict_four_column';
  coPayBreakdownNote?: string;
  fraudSignals?: FraudRiskSignal[];
  matchedCitations: MatchedPolicyCitation[];
  ruleOwnerName: string;
  ruleOwnerId: string;
  estimatedApproverName: string;
  estimatedApproverRole: string;
  budgetOk: boolean;
  budgetSummary: string;
  rawSimulation: PolicySimulationResult | null;
}

export interface GuidedDemoPreset {
  id: 'A' | 'B' | 'C' | 'D' | 'E';
  tag: string;
  title: string;
  shortDesc: string;
  promptText: string;
  attachSampleVoucher?: UploadedVoucherDraft;
}

export const SAMPLE_VOUCHER_TEMPLATES: UploadedVoucherDraft[] = [
  {
    id: 'sv-taxi-bj',
    fileName: '滴滴出行电子发票_北京客户拜访_180元.pdf',
    fileType: 'vat_electronic',
    fileTypeLabel: '网约车电子发票',
    invoiceNumber: '26118801',
    invoiceCode: '011002600111',
    sellerName: '北京滴滴出行科技有限公司',
    issueDate: '2026-11-19',
    amount: 180,
    taxAmount: 5.24,
    ocrSummary: '已识别：北京滴滴出行 · 180.00 元 · 2026-11-19 · 旅客运输电子普通发票',
  },
  {
    id: 'sv-hotel-bj-850',
    fileName: '北京国贸大酒店住宿电子发票_850元.pdf',
    fileType: 'hotel_folio',
    fileTypeLabel: '酒店住宿电子发票',
    invoiceNumber: '26118802',
    invoiceCode: '011002600222',
    sellerName: '北京国贸商务酒店有限公司',
    issueDate: '2026-11-23',
    amount: 850,
    taxAmount: 48.11,
    ocrSummary: '已识别：北京国贸商务酒店 · 850.00 元（1晚） · 2026-11-23 · 住宿服务发票',
  },
  {
    id: 'sv-office-420',
    fileName: '京东企业购办公耗材数电票_420元.pdf',
    fileType: 'vat_electronic',
    fileTypeLabel: '增值税电子发票',
    invoiceNumber: '26118803',
    invoiceCode: '031002600333',
    sellerName: '北京京东世纪信息技术有限公司',
    issueDate: '2026-11-24',
    amount: 420,
    taxAmount: 48.32,
    ocrSummary: '已识别：京东自营办公耗材 · 420.00 元 · 2026-11-24 · 办公用品数电票',
  },
];

export const GUIDED_DEMO_SCENARIOS: GuidedDemoPreset[] = [
  {
    id: 'A',
    tag: '场景 A · 正常报销',
    title: '新员工首次报销：北京拜访打车 180 元',
    shortDesc: '符合公司标准、发票齐全，3 步直接提交',
    promptText: '上周我去北京拜访客户，自己垫付了180元打车费，已经取得发票，现在想报销。',
    attachSampleVoucher: SAMPLE_VOUCHER_TEMPLATES[0],
  },
  {
    id: 'B',
    tag: '场景 B · 缺少材料',
    title: '买办公耗材 420 元，暂时还没有发票',
    shortDesc: '系统说明缺什么、为什么需要，并支持现场补传',
    promptText: '昨天在京东买了一批项目汇报用的办公耗材花了420元，还没来得及开发票，先问下能不能报销。',
  },
  {
    id: 'C',
    tag: '场景 C · 超出标准',
    title: '北京出差住宿 850 元/晚（公司标准 600 元）',
    shortDesc: '清晰展示标准与超标金额，现场填写说明申请例外',
    promptText: '这周去北京拜访中汇数科银行住了1晚酒店，实际花了850元，已经开了电子发票。',
    attachSampleVoucher: SAMPLE_VOUCHER_TEMPLATES[1],
  },
  {
    id: 'D',
    tag: '场景 D · 不可报销',
    title: '周末家庭聚餐与个人健身卡 680 元',
    shortDesc: '说明违反的公司红线与制度出处，阻断提交并给出建议',
    promptText: '周末和家人聚餐加上自己办了张健身房月卡，一共花了680元，有发票，想一起报销。',
  },
  {
    id: 'E',
    tag: '场景 E · 制度未覆盖',
    title: '驻场出差期间自费宠物寄养 480 元',
    shortDesc: '系统不猜测规则，自动转交财务规则负责人确认',
    promptText: '这次去北京连续驻场一周，家里没人照顾宠物，自己垫付了480元宠物寄养费，不知道公司能不能报销。',
  },
];

const PLAIN_CATEGORY_NAMES: Record<string, string> = {
  'cat-local-trans': '打车与市内交通',
  'cat-hotel': '出差住宿',
  'cat-flight': '机票与高铁出行',
  'cat-meal': '出差工作餐',
  'cat-hospitality': '客户商务招待',
  'cat-office': '办公用品与耗材',
  'cat-conference': '会议与培训费用',
  'cat-telecom': '工作通讯与网络',
  'cat-software': '工作软件服务',
};

const KNOWN_CITIES = ['北京', '上海', '深圳', '广州', '杭州', '成都', '苏州', '南京', '武汉', '西安', '重庆', '天津'];

const PERSONAL_KEYWORDS = [
  '健身',
  '健身房',
  '家人',
  '家庭聚餐',
  '老婆',
  '老公',
  '孩子',
  '私人',
  '个人购物',
  '买衣服',
  '旅游门票',
  '景点门票',
  '违章罚款',
  '交通罚款',
  '游戏充值',
  '美发',
  '美容',
  '看电影',
  '私人消费',
  '非因公',
];

const UNCOVERED_KEYWORDS: { pattern: RegExp; topic: string }[] = [
  { pattern: /宠物|寄养|猫|狗/, topic: '出差期间宠物寄养补贴' },
  { pattern: /人体工学椅|升降桌|居家办公家具|家里办公/, topic: '居家办公个人家具补贴' },
  { pattern: /众筹|加密货币|海外私人算力|个人会员分摊/, topic: '非标准第三方/众筹类支出' },
  { pattern: /心理咨询|体检升级|家政保洁/, topic: '员工特殊个人关怀类费用' },
];

const CORPORATE_CARD_KEYWORDS = ['公司卡', '企业卡', '公务卡', '企业信用卡', '企业支付账户', '公司虚拟卡'];

function inferDateFromText(text: string): string {
  const isoMatch = text.match(/(202\d)[-/年](\d{1,2})[-/月](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const mdMatch = text.match(/(\d{1,2})月(\d{1,2})[日号]/);
  if (mdMatch) {
    const [, m, d] = mdMatch;
    return `2026-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  if (/今天|今日/.test(text)) return '2026-11-25';
  if (/昨天|昨日/.test(text)) return '2026-11-24';
  if (/前天/.test(text)) return '2026-11-23';
  if (/这周|本周/.test(text)) return '2026-11-23';
  if (/上周|上星期/.test(text)) return '2026-11-19';
  return '2026-11-24';
}

function inferAmountFromText(text: string): number {
  const patterns = [
    /(?:花了|垫付了?|金额|一共|合计|共|支付了?|报销|费用|大概)?\s*[¥￥]?\s*(\d+(?:\.\d{1,2})?)\s*(?:元|块|RMB|rmb)/,
    /[¥￥]\s*(\d+(?:\.\d{1,2})?)/,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) {
      const val = Number(m[1]);
      if (!Number.isNaN(val) && val > 0) return val;
    }
  }
  return 0;
}

function inferCityFromText(text: string): string {
  for (const c of KNOWN_CITIES) {
    if (text.includes(c)) return c;
  }
  return '上海';
}

function inferQuantity(text: string, categoryId: string): { quantity: number; unitLabel: GuidedExpenseDraft['unitLabel'] } {
  if (categoryId === 'cat-hotel') {
    const m = text.match(/(\d+)\s*[晚夜]/);
    return { quantity: m ? Math.max(1, Number(m[1])) : 1, unitLabel: '晚' };
  }
  if (categoryId === 'cat-hospitality') {
    const m = text.match(/(\d+)\s*(?:位|名|个?人)/);
    return { quantity: m ? Math.max(1, Number(m[1])) : 4, unitLabel: '人' };
  }
  if (categoryId === 'cat-local-trans' || categoryId === 'cat-meal') {
    const m = text.match(/(\d+)\s*天/);
    return { quantity: m ? Math.max(1, Number(m[1])) : 1, unitLabel: '天' };
  }
  if (categoryId === 'cat-flight') {
    return { quantity: 1, unitLabel: '次' };
  }
  return { quantity: 1, unitLabel: '单' };
}

function inferCategoryId(text: string): string {
  if (/打车|滴滴|出租车|网约车|地铁|公交|市内交通|专车|快车|高德打车/.test(text)) return 'cat-local-trans';
  if (/酒店|住宿|宾馆|民宿|房费|入住|大酒店|全季|亚朵|汉庭/.test(text)) return 'cat-hotel';
  if (/机票|航班|高铁|动车|火车票|铁路|飞往/.test(text)) return 'cat-flight';
  if (/招待|请.{0,14}客户.{0,6}(?:吃饭|用餐|午餐|晚餐|聚餐|喝茶|咖啡)|商务宴请|客户晚宴|客户午宴|宴请|茶歇接待/.test(text)) return 'cat-hospitality';
  if (/工作餐|餐补|盒饭|快餐|午餐|晚餐|早餐|吃饭/.test(text)) return 'cat-meal';
  if (/办公|耗材|打印|文具|京东|翻页笔|资料装订|快递/.test(text)) return 'cat-office';
  if (/会议|培训|峰会|论坛|会场|报名费|参会/.test(text)) return 'cat-conference';
  if (/话费|流量|宽带|通讯|漫游/.test(text)) return 'cat-telecom';
  if (/软件|订阅|云服务|域名|工具/.test(text)) return 'cat-software';
  return 'cat-local-trans';
}

function inferMerchant(text: string, categoryId: string, city: string): string {
  if (/滴滴/.test(text)) return `${city}滴滴出行`;
  if (/高德/.test(text)) return '高德打车平台';
  if (/京东/.test(text)) return '京东企业购自营';
  if (/携程/.test(text)) return '携程商旅';
  if (/全季/.test(text)) return `${city}全季酒店`;
  if (/亚朵/.test(text)) return `${city}亚朵酒店`;
  if (/国贸/.test(text)) return '北京国贸商务酒店';
  if (/健身/.test(text)) return '乐刻健身中心';
  if (/宠物|寄养/.test(text)) return '安宠宠物寄养服务中心';
  const fallback: Record<string, string> = {
    'cat-local-trans': `${city}滴滴出行`,
    'cat-hotel': `${city}商务合作酒店`,
    'cat-flight': '中国东方航空 / 12306',
    'cat-meal': `${city}商旅餐饮商户`,
    'cat-hospitality': `${city}商务接待餐厅`,
    'cat-office': '京东办公用品自营',
    'cat-conference': '行业会议主办方',
    'cat-telecom': '中国移动/电信',
    'cat-software': '云端软件服务商',
  };
  return fallback[categoryId] || `${city}合作商户`;
}

function inferPlainPurpose(text: string, city: string, categoryId: string): string {
  const cleaned = text.trim();
  if (/拜访客户|中汇数科|客户/.test(cleaned)) {
    const customerMatch = cleaned.match(/(中汇数科银行|鹏城金融科技|北方能源|申工精密|浙能智造)/);
    const customer = customerMatch ? customerMatch[1] : '客户';
    if (categoryId === 'cat-local-trans') return `赴${city}拜访${customer}期间的市内打车`;
    if (categoryId === 'cat-hotel') return `赴${city}拜访${customer}期间的差旅住宿`;
    if (categoryId === 'cat-hospitality') return `赴${city}拜访${customer}的商务招待`;
    return `赴${city}拜访${customer}相关工作支出`;
  }
  if (/项目汇报|办公耗材|办公/.test(cleaned)) {
    return '项目汇报与日常工作所需办公耗材采购';
  }
  if (/驻场|出差/.test(cleaned)) {
    return `赴${city}出差/客户现场工作相关费用`;
  }
  if (cleaned.length >= 6) {
    return cleaned.slice(0, 48);
  }
  return '';
}

export function createVoucherFromUploadedFile(fileName: string, hintAmount?: number): UploadedVoucherDraft {
  const lower = fileName.toLowerCase();
  const numMatch = fileName.match(/(\d+(?:\.\d{1,2})?)\s*元/);
  const extractedAmount = numMatch ? Number(numMatch[1]) : hintAmount || 0;
  let fileType: UploadedVoucherDraft['fileType'] = 'vat_electronic';
  let fileTypeLabel = '电子发票';
  let sellerName = '电子票据开票商户';

  if (/酒店|hotel|住宿/.test(lower)) {
    fileType = 'hotel_folio';
    fileTypeLabel = '酒店住宿发票';
    sellerName = '北京国贸商务酒店有限公司';
  } else if (/滴滴|打车|出行|taxi/.test(lower)) {
    fileType = 'vat_electronic';
    fileTypeLabel = '网约车电子发票';
    sellerName = '北京滴滴出行科技有限公司';
  } else if (/机票|航空|flight/.test(lower)) {
    fileType = 'flight_itinerary';
    fileTypeLabel = '航空电子客票行程单';
    sellerName = '中国东方航空股份有限公司';
  } else if (/高铁|火车|12306/.test(lower)) {
    fileType = 'train_ticket';
    fileTypeLabel = '铁路电子客票';
    sellerName = '中国国家铁路集团有限公司';
  } else if (/京东|办公|耗材/.test(lower)) {
    fileType = 'vat_electronic';
    fileTypeLabel = '增值税电子发票';
    sellerName = '北京京东世纪信息技术有限公司';
  }

  const uniqueSuffix = `${Date.now().toString().slice(-5)}${Math.floor(Math.random() * 90 + 10)}`;
  const amt = extractedAmount > 0 ? extractedAmount : 180;
  const taxRate = fileType === 'vat_electronic' ? 0.03 : 0.06;
  const taxAmount = Math.round((amt - amt / (1 + taxRate)) * 100) / 100;

  return {
    id: `uv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    fileName,
    fileType,
    fileTypeLabel,
    invoiceNumber: `26${uniqueSuffix}`,
    invoiceCode: '011002600888',
    sellerName,
    issueDate: '2026-11-24',
    amount: amt,
    taxAmount,
    ocrSummary: `已自动识别「${fileName}」：${sellerName} · ¥${amt.toLocaleString()}`,
  };
}

export function matchExistingBusinessEvent(
  events: BusinessEvent[],
  employeeId: string,
  city: string,
  text: string
): BusinessEvent | undefined {
  const employeeEvents = events.filter(
    (e) => e.ownerId === employeeId && e.status !== 'cancelled'
  );
  if (employeeEvents.length === 0) return undefined;

  // 优先按客户名称精确匹配
  const byCustomer = employeeEvents.find(
    (e) => e.customerName && text.includes(e.customerName)
  );
  if (byCustomer) return byCustomer;

  // 其次按城市匹配非终态或最近同类行程
  const byCityActive = employeeEvents.find(
    (e) => e.destinationCity === city && e.status !== 'settled'
  );
  if (byCityActive) return byCityActive;

  const byCityAny = employeeEvents.find((e) => e.destinationCity === city);
  if (byCityAny && /拜访|出差|客户/.test(text)) return byCityAny;

  return undefined;
}

export function buildMinimalQuestions(draft: Omit<GuidedExpenseDraft, 'minimalQuestions'>): MinimalFollowUpQuestion[] {
  const questions: MinimalFollowUpQuestion[] = [];
  if (draft.isCorporateCardSpend || draft.isPersonalExpense || draft.isUncoveredExpense) {
    // 明确不可报销 / 公司卡 / 未覆盖场景不给员工塞无意义表单
    if (!draft.amount || draft.amount <= 0) {
      questions.push({
        id: 'amount',
        question: '这笔费用一共花了多少钱？',
        placeholder: '例如 180',
        inputType: 'number',
        required: true,
      });
    }
    return questions;
  }

  if (!draft.amount || draft.amount <= 0) {
    questions.push({
      id: 'amount',
      question: '这笔费用实际花了多少钱？',
      placeholder: '输入实际支付金额（元）',
      inputType: 'number',
      required: true,
    });
  }
  if (!draft.plainPurpose || draft.plainPurpose.trim().length < 4) {
    questions.push({
      id: 'purpose',
      question: '这笔费用是因为什么工作产生的？',
      placeholder: '例如：去北京拜访客户打车',
      inputType: 'text',
      required: true,
    });
  }
  return questions;
}

export function parseEmployeeExpenseInput(params: {
  rawInput: string;
  inputMethod: GuidedExpenseDraft['inputMethod'];
  uploadedVouchers?: UploadedVoucherDraft[];
  selectedTransaction?: Transaction;
  employee: Employee;
  businessEvents: BusinessEvent[];
  expenseRequests?: ExpenseRequest[];
  projects?: Project[];
  governanceMode?: EnterpriseGovernanceMode;
  presetExpenseRequestId?: string;
  presetEnableAdvanceOffset?: boolean;
}): GuidedExpenseDraft {
  const {
    rawInput,
    inputMethod,
    uploadedVouchers = [],
    selectedTransaction,
    employee,
    businessEvents,
    expenseRequests = [],
    projects = [],
    presetExpenseRequestId,
    presetEnableAdvanceOffset,
  } = params;
  const text = rawInput.trim();

  const findApprovedRequestForEvent = (eventId?: string) => {
    if (presetExpenseRequestId) {
      const presetReq = expenseRequests.find((r) => r.id === presetExpenseRequestId);
      if (presetReq) return presetReq;
    }
    if (!eventId) return undefined;
    return expenseRequests.find(
      (r) => r.businessEventId === eventId && r.status === 'approved'
    );
  };

  // 若员工选择了一条已有消费记录导入
  if (selectedTransaction) {
    const isCorpCard =
      selectedTransaction.spendMode === 'corporate_card' ||
      selectedTransaction.source === 'corporate_card' ||
      selectedTransaction.source === 'virtual_card' ||
      selectedTransaction.source === 'corporate_account';
    const city = selectedTransaction.city || '上海';
    const categoryId = selectedTransaction.suggestedCategoryId || inferCategoryId(selectedTransaction.merchant);
    const matchedEvt =
      businessEvents.find((e) => e.id === selectedTransaction.businessEventId) ||
      matchExistingBusinessEvent(businessEvents, employee.id, city, selectedTransaction.merchant);
    const matchedReq = findApprovedRequestForEvent(matchedEvt?.id);
    const hasInvoice = Boolean(selectedTransaction.invoiceId || uploadedVouchers.length > 0);
    const base: Omit<GuidedExpenseDraft, 'minimalQuestions'> = {
      rawInput: text || `导入消费记录：${selectedTransaction.merchant} ¥${selectedTransaction.amount}`,
      inputMethod: 'spend_record',
      plainTitle: `${selectedTransaction.merchant}（${PLAIN_CATEGORY_NAMES[categoryId] || '工作费用'}）`,
      plainPurpose: matchedEvt ? `${matchedEvt.title}相关消费` : `${city}工作期间在${selectedTransaction.merchant}的消费`,
      amount: selectedTransaction.amount,
      incurredDate: selectedTransaction.transactedAt.slice(0, 10),
      city,
      merchant: selectedTransaction.merchant,
      categoryId,
      categoryPlainName: PLAIN_CATEGORY_NAMES[categoryId] || '工作费用',
      quantity: 1,
      unitLabel: categoryId === 'cat-hotel' ? '晚' : '天',
      hasInvoice,
      vouchers: uploadedVouchers,
      guestList: '',
      matchedEventId: matchedEvt?.id,
      matchedEventLabel: matchedEvt ? `${matchedEvt.title}（${matchedEvt.startDate}）` : undefined,
      sourceTransactionId: selectedTransaction.id,
      isCorporateCardSpend: isCorpCard,
      isPersonalExpense: false,
      isUncoveredExpense: false,
      exceptionReason: '',
      confidenceNote: isCorpCard
        ? '已识别为公司卡/企业账户直接支付的消费'
        : '已从您的消费记录中自动带入金额、时间与商户',
      expenseRequestId: matchedReq?.id,
      projectId: matchedReq?.projectId || matchedEvt?.projectId,
      enableAdvanceOffset: Boolean(presetEnableAdvanceOffset),
      advanceOffsetAmount: presetEnableAdvanceOffset
        ? Math.min(selectedTransaction.amount, employee.advanceBalance || 0)
        : 0,
    };
    return { ...base, minimalQuestions: buildMinimalQuestions(base) };
  }

  // 检查是否误把公司卡消费当成个人报销
  const isCorporateCardSpend = CORPORATE_CARD_KEYWORDS.some((kw) => text.includes(kw));

  // 检查非因公个人消费（Path D）
  const matchedPersonalKw = PERSONAL_KEYWORDS.find((kw) => text.includes(kw));
  const isPersonalExpense = Boolean(matchedPersonalKw);

  // 检查公司制度未覆盖场景（Path E）
  const matchedUncovered = !isPersonalExpense
    ? UNCOVERED_KEYWORDS.find((u) => u.pattern.test(text))
    : undefined;
  const isUncoveredExpense = Boolean(matchedUncovered);
  const hasSimulatedRuleConflict = /规则冲突|标准冲突|两个标准|制度冲突/.test(text);

  const city = inferCityFromText(text);
  const categoryId = inferCategoryId(text);
  const categoryPlainName = isPersonalExpense
    ? '非因公个人消费'
    : isUncoveredExpense
    ? matchedUncovered?.topic || '制度未覆盖的特殊费用'
    : PLAIN_CATEGORY_NAMES[categoryId] || '工作费用';

  const voucherTotal = uploadedVouchers.reduce((sum, v) => sum + v.amount, 0);
  const parsedAmount = inferAmountFromText(text) || voucherTotal;
  const incurredDate = uploadedVouchers[0]?.issueDate || inferDateFromText(text);
  const { quantity, unitLabel } = inferQuantity(text, categoryId);
  const merchant = uploadedVouchers[0]?.sellerName || inferMerchant(text, categoryId, city);
  const plainPurpose = inferPlainPurpose(text, city, categoryId);

  const presetReq = presetExpenseRequestId
    ? expenseRequests.find((r) => r.id === presetExpenseRequestId)
    : undefined;
  const matchedEvt =
    presetReq
      ? businessEvents.find((e) => e.id === presetReq.businessEventId)
      : !isPersonalExpense && !isUncoveredExpense
      ? matchExistingBusinessEvent(businessEvents, employee.id, city, text)
      : undefined;
  const matchedReq = presetReq || findApprovedRequestForEvent(matchedEvt?.id);

  // V1.4 自然语言渐进披露意图解析（一票拆多笔 / 多项目分摊 / 冲销借款 / 项目匹配）
  const autoExpandedReasons: string[] = [];

  // 1) 一票拆多笔识别
  const splitExplicitMatch =
    text.match(/拆出\s*(\d+(?:\.\d{1,2})?)\s*元/) ||
    text.match(/其中\s*(\d+(?:\.\d{1,2})?)\s*元(?:是|为)?(?:早餐|餐饮|会议|交通|停车|办公)/);
  const wantsSplit = Boolean(splitExplicitMatch) || /一票拆|拆票|拆成两笔|拆分明细|含早/.test(text);
  const enableInvoiceSplit = wantsSplit && parsedAmount > 50 && !isPersonalExpense && !isUncoveredExpense;
  let splitSecondAmount: number | undefined;
  let splitSecondCategoryId: string | undefined;
  let splitSecondNote: string | undefined;
  if (enableInvoiceSplit) {
    const rawSplit = splitExplicitMatch ? Number(splitExplicitMatch[1]) : Math.min(180, Math.round(parsedAmount * 0.25));
    splitSecondAmount = rawSplit > 0 && rawSplit < parsedAmount ? rawSplit : Math.round(parsedAmount * 0.25);
    splitSecondCategoryId = /早餐|餐饮|工作餐|午饭|晚饭/.test(text)
      ? 'cat-meal'
      : /会议|会场/.test(text)
      ? 'cat-conference'
      : /打车|交通|停车/.test(text)
      ? 'cat-local-trans'
      : categoryId === 'cat-hotel'
      ? 'cat-meal'
      : 'cat-local-trans';
    splitSecondNote = /早餐|含早/.test(text) ? '同票拆分：住宿含早/工作餐明细' : '同票拆分附带费用明细';
    autoExpandedReasons.push('识别到同票拆分意图，已自动展开「一票拆多笔」');
  }

  // 2) 项目识别与多项目分摊识别
  const matchedProjByText = projects.find(
    (p) => text.includes(p.code) || text.includes(p.name) || (p.customerName && text.includes(p.customerName))
  );
  const resolvedProjectId = matchedProjByText?.id || matchedReq?.projectId || matchedEvt?.projectId;

  const allocRatioMatch = text.match(/(\d{1,2})\s*[%％]?\s*(?:\/|／|和|与|、|:|：)\s*(\d{1,2})\s*[%％]?/);
  const wantsMultiAlloc =
    !isPersonalExpense &&
    !isUncoveredExpense &&
    (/分摊|两个项目|多项目|各承担/.test(text) || Boolean(allocRatioMatch));
  let enableProjectAllocation = false;
  let projectAllocations: ProjectAllocation[] | undefined;
  if (wantsMultiAlloc && projects.length >= 2) {
    enableProjectAllocation = true;
    let r1 = 60;
    if (allocRatioMatch) {
      const a = Number(allocRatioMatch[1]);
      const b = Number(allocRatioMatch[2]);
      if (a > 0 && b > 0 && a + b === 100) r1 = a;
    }
    const r2 = 100 - r1;
    const p1 = resolvedProjectId || projects[0].id;
    const p2 = projects.find((p) => p.id !== p1)?.id || projects[1].id;
    const a1 = Number(((parsedAmount * r1) / 100).toFixed(2));
    const a2 = Number((parsedAmount - a1).toFixed(2));
    projectAllocations = [
      { projectId: p1, ratio: r1, amount: a1 },
      { projectId: p2, ratio: r2, amount: a2 },
    ];
    autoExpandedReasons.push(`识别到多项目分摊意图（${r1}% / ${r2}%），已自动展开分摊比例`);
  }

  // 3) 借款冲销识别
  const wantsAdvanceOffset =
    Boolean(presetEnableAdvanceOffset) || /冲销|抵扣借款|冲借款|冲备用金|扣借款/.test(text);
  const enableAdvanceOffset = wantsAdvanceOffset && (employee.advanceBalance || 0) > 0;
  const advanceOffsetAmount = enableAdvanceOffset
    ? Number(Math.min(parsedAmount, employee.advanceBalance || 0).toFixed(2))
    : 0;
  if (enableAdvanceOffset) {
    autoExpandedReasons.push('已自动开启个人借款冲销');
  }

  // 判断是否有发票/凭证
  const explicitlyNoInvoice = /没(?:有|来得及|拿|开)?(?:电子)?发票|未(?:取得|开具)发票|无发票|忘(?:了|记)开发票|暂缺发票/.test(
    text
  );
  const explicitlyHasInvoice = /已(?:经)?(?:取得|开具|开了|拿到|有)(?:电子)?发票|有(?:餐饮和健身)?发票|附发票/.test(
    text
  );

  let effectiveVouchers = [...uploadedVouchers];
  const hasInvoice = !explicitlyNoInvoice && (effectiveVouchers.length > 0 || explicitlyHasInvoice);
  if (hasInvoice && effectiveVouchers.length === 0 && parsedAmount > 0 && !isPersonalExpense) {
    effectiveVouchers = [
      createVoucherFromUploadedFile(
        `${city}${categoryPlainName}电子发票_${parsedAmount}元.pdf`,
        parsedAmount
      ),
    ];
  }

  const plainTitle = isPersonalExpense
    ? `个人消费核验（${matchedPersonalKw}）`
    : isUncoveredExpense
    ? `${matchedUncovered?.topic || '特殊工作费用'}`
    : `${city}${categoryPlainName}`;

  const confidenceNote = matchedEvt
    ? `已自动识别金额、日期与用途，并帮您匹配到近期行程「${matchedEvt.title}」`
    : '已自动提取关键信息，您可以直接核对或修改任意字段';

  const base: Omit<GuidedExpenseDraft, 'minimalQuestions'> = {
    rawInput: text,
    inputMethod,
    plainTitle,
    plainPurpose: plainPurpose || (presetReq ? `${presetReq.title}相关报销` : ''),
    amount: parsedAmount,
    incurredDate,
    city: presetReq?.destinationCity || city,
    merchant,
    categoryId,
    categoryPlainName,
    quantity,
    unitLabel,
    hasInvoice,
    vouchers: effectiveVouchers,
    guestList: '',
    matchedEventId: matchedEvt?.id,
    matchedEventLabel: matchedEvt ? `${matchedEvt.title}（${matchedEvt.startDate}）` : undefined,
    isCorporateCardSpend,
    isPersonalExpense,
    personalExpenseReason: matchedPersonalKw
      ? `识别到「${matchedPersonalKw}」属于与岗位经营无关的个人/家庭生活消费`
      : undefined,
    isUncoveredExpense,
    uncoveredTopicLabel: matchedUncovered?.topic,
    hasSimulatedRuleConflict,
    conflictDetail: hasSimulatedRuleConflict
      ? '该笔费用同时涉及跨主体出差与特殊补贴口径，当前生效规则间存在无法自动判定的适用冲突'
      : undefined,
    exceptionReason: '',
    confidenceNote,
    expenseRequestId: matchedReq?.id,
    projectId: resolvedProjectId,
    enableInvoiceSplit,
    splitSecondAmount,
    splitSecondCategoryId,
    splitSecondNote,
    enableProjectAllocation,
    projectAllocations,
    enableAdvanceOffset,
    advanceOffsetAmount,
    autoExpandedReasons: autoExpandedReasons.length > 0 ? autoExpandedReasons : undefined,
  };

  return {
    ...base,
    minimalQuestions: buildMinimalQuestions(base),
  };
}

function findBudgetForEmployee(budgets: Budget[], employee: Employee): Budget | undefined {
  return (
    budgets.find((b) => b.dimension === 'department' && b.departmentId === employee.departmentId) ||
    budgets.find((b) => b.dimension === 'legal_entity' && b.legalEntityId === employee.legalEntityId) ||
    budgets[0]
  );
}

function findDuplicateInvoiceNumber(invoices: Invoice[], vouchers: UploadedVoucherDraft[]): Invoice | undefined {
  for (const v of vouchers) {
    const norm = v.invoiceNumber.trim().toLowerCase();
    if (!norm) continue;
    const hit = invoices.find(
      (inv) =>
        inv.invoiceNumber.trim().toLowerCase() === norm &&
        !['voided', 'red_flushed', 'quarantined'].includes(inv.verificationStatus)
    );
    if (hit) return hit;
  }
  return undefined;
}

function mapRuleItemToCitation(item: RuleEvaluationItem): MatchedPolicyCitation {
  return {
    policyId: item.policyId,
    policyCode: item.policyCode || item.policyId,
    policyName: item.policyName,
    version: item.policyVersion || 'v1.0',
    effectiveDate: item.effectiveDate || '2026-01-01',
    scopeLabel: item.scopeLevel ? SCOPE_LEVEL_LABELS[item.scopeLevel] || '集团通用' : '集团通用',
    standardText: item.thresholdText,
    actualText: item.actualText,
    status: item.severity,
    reason: item.reason,
  };
}

/**
 * 确定性规则评估与白话解释引擎（严禁编造制度，全部判断回溯真实 state.policies 与 ruleEngine.ts）
 */
export function evaluateGuidedEmployeeClaim(
  draft: GuidedExpenseDraft,
  state: PlatformState,
  employee: Employee
): GuidedRuleExplanation {
  const financeRuleOwner =
    state.employees.find((e) => e.role === 'finance') ||
    state.employees.find((e) => e.id === 'emp-03') ||
    employee;
  const directManager =
    state.employees.find((e) => e.id === employee.managerId) ||
    state.employees.find((e) => e.role === 'manager') ||
    financeRuleOwner;

  const govProfile = getGovernanceProfile(state.enterpriseGovernanceMode);
  const linkedReq = draft.expenseRequestId
    ? state.expenseRequests.find((r) => r.id === draft.expenseRequestId)
    : undefined;
  const budget =
    (linkedReq ? state.budgets.find((b) => b.id === linkedReq.budgetId) : undefined) ||
    findBudgetForEmployee(state.budgets, employee);
  const availableBudget = budget
    ? Math.max(0, budget.totalAmount - budget.reservedAmount - budget.usedAmount)
    : 999999;
  const isOverBudget = draft.amount > availableBudget;
  const budgetSummary = govProfile.showAvailableBudgetToEmployee
    ? isOverBudget
      ? `部门可用预算余量 ¥${availableBudget.toLocaleString()}，不足以覆盖本次 ¥${draft.amount.toLocaleString()}`
      : `部门可用预算余量 ¥${availableBudget.toLocaleString()}（预算充足）`
    : isOverBudget
    ? '所属部门当前可用额度不足，提交后需要额外审批确认'
    : '所属部门当前费用额度充足';

  // 0. 企业卡消费误走个人报销保护
  if (draft.isCorporateCardSpend) {
    return {
      outcome: 'CORP_CARD_NOT_REIMBURSEMENT',
      canSubmit: false,
      requiresExceptionReason: false,
      needsRuleOwnerEscalation: false,
      headline: '这笔费用是公司卡直接支付的，不需要您个人报销',
      subheadline: '公司账户已直接向商户付款，避免重复打款到个人银行卡',
      canReimburseLabel: '无需个人报销（走公司卡确认）',
      companyStandardSummary: '企业卡消费由公司统一与发卡行结算，不会生成员工个人报销打款',
      actualSummary: `¥${draft.amount.toLocaleString()}（企业卡支付）`,
      whyExplanation:
        '系统识别到这笔消费使用了公司信用卡/虚拟卡/企业支付账户，资金已由公司承担。您只需在“我的费用”中确认消费用途或补传电子发票即可，不需要发起个人垫付报销。',
      missingMaterials: [],
      nextStepText: '返回“我的费用”确认消费或补传发票，无需提交个人报销',
      alternativeAdvice: '如果这笔费用其实是用您个人微信/支付宝/银行卡垫付的，请去掉“公司卡”字样后重新检查。',
      matchedCitations: state.policies
        .filter((p) => p.status === 'active' && (p.policyType === 'corporate_card_rule' || p.policyType === 'card_single_limit'))
        .slice(0, 1)
        .map((p) => ({
          policyId: p.id,
          policyCode: p.code,
          policyName: p.name,
          version: p.version,
          effectiveDate: p.effectiveDate,
          scopeLabel: SCOPE_LEVEL_LABELS[p.scopeLevel || 'group'],
          standardText: '公司卡消费不重复生成员工个人付款',
          actualText: '企业卡/企业账户支付',
          status: 'warning',
          reason: p.description,
        })),
      ruleOwnerName: financeRuleOwner.name,
      ruleOwnerId: financeRuleOwner.id,
      estimatedApproverName: financeRuleOwner.name,
      estimatedApproverRole: financeRuleOwner.title,
      budgetOk: !isOverBudget,
      budgetSummary,
      rawSimulation: null,
    };
  }

  // 1. Path E：公司制度未覆盖或存在未解规则冲突 -> 严禁猜测，自动转交财务规则负责人
  if (draft.isUncoveredExpense || draft.hasSimulatedRuleConflict) {
    const gapReason = draft.hasSimulatedRuleConflict
      ? draft.conflictDetail || '该笔费用命中多条口径不一致的制度条款，系统无法自动替您裁决。'
      : `公司现行生效的 ${state.policies.filter((p) => p.status === 'active').length} 条费用制度中，暂未明确规定「${draft.uncoveredTopicLabel || draft.plainTitle}」是否可以报销及具体标准。`;

    return {
      outcome: 'E_UNCOVERED_OR_CONFLICT',
      canSubmit: false,
      requiresExceptionReason: false,
      needsRuleOwnerEscalation: true,
      headline: '公司现行制度暂未覆盖这类费用，系统不会替您猜测',
      subheadline: '已为您准备好一键转交财务规则负责人确认，无需自己翻制度或到处打听',
      canReimburseLabel: '待财务规则负责人确认',
      companyStandardSummary: '当前生效制度中暂无对应标准条款',
      actualSummary: `¥${draft.amount.toLocaleString()} · ${draft.uncoveredTopicLabel || draft.plainTitle}`,
      whyExplanation: `${gapReason} 为避免您盲目提交被退回或产生合规风险，系统已禁止自动猜测“可报”或“不可报”，将直接为您转交财务规则负责人（${financeRuleOwner.name}）给出明确答复。`,
      missingMaterials: [],
      nextStepText: `点击下方按钮转交 ${financeRuleOwner.name}（${financeRuleOwner.title}）确认，有结果后会在“我的消息”第一时间通知您`,
      matchedCitations: [],
      ruleOwnerName: financeRuleOwner.name,
      ruleOwnerId: financeRuleOwner.id,
      estimatedApproverName: financeRuleOwner.name,
      estimatedApproverRole: financeRuleOwner.title,
      budgetOk: !isOverBudget,
      budgetSummary,
      rawSimulation: null,
    };
  }

  // 2. 调用真实确定性规则引擎 ruleEngine.ts（若启用一票拆多笔，主费用标准按拆后主明细金额核验）
  const dupInvoice = findDuplicateInvoiceNumber(state.invoices, draft.vouchers);
  const category = state.categories.find((c) => c.id === draft.categoryId);
  const hasValidSplit = Boolean(
    draft.enableInvoiceSplit &&
      draft.splitSecondAmount &&
      draft.splitSecondAmount > 0 &&
      draft.splitSecondAmount < draft.amount
  );
  const primaryEvalAmount = hasValidSplit
    ? Number((draft.amount - (draft.splitSecondAmount || 0)).toFixed(2))
    : draft.amount;

  const sim = evaluatePoliciesForContext(state.policies, {
    legalEntityId: employee.legalEntityId,
    city: draft.city || '上海',
    jobLevel: employee.jobLevel,
    categoryId: draft.categoryId,
    departmentId: employee.departmentId,
    totalAmount: primaryEvalAmount,
    quantity: Math.max(1, draft.quantity),
    unitLabel: draft.unitLabel,
    overBudget: isOverBudget,
    hasInvoice: draft.hasInvoice,
    hasGuestList: draft.categoryId !== 'cat-hospitality' || draft.guestList.trim().length > 0,
    isDuplicateInvoice: Boolean(dupInvoice),
    duplicateOfInvoiceNo: dupInvoice?.invoiceNumber,
    evaluationDate: draft.incurredDate || '2026-11-25',
    spendMode: 'personal_reimbursement',
    isPersonalExpense: draft.isPersonalExpense,
  });

  const effectiveResults = sim.results.filter((r) => !r.overriddenBy);
  const citations = effectiveResults.map(mapRuleItemToCitation);

  // 3. Path D：不允许报销（命中非因公个人消费红线 RULE-PERSONAL-BAN 或 重复/作废发票硬阻断）
  const hardBlockItem = effectiveResults.find(
    (r) =>
      r.triggered &&
      (r.action === 'block' || r.policyCode === 'RULE-PERSONAL-BAN' || r.policyCode === 'SYS-DUP-01')
  );
  if (hardBlockItem || draft.isPersonalExpense) {
    const personalPolicy =
      state.policies.find((p) => p.code === 'RULE-PERSONAL-BAN' && p.status === 'active') ||
      state.policies.find((p) => p.policyType === 'personal_expense_ban');
    const finalCitations: MatchedPolicyCitation[] =
      citations.length > 0
        ? citations
        : personalPolicy
        ? [
            {
              policyId: personalPolicy.id,
              policyCode: personalPolicy.code,
              policyName: personalPolicy.name,
              version: personalPolicy.version,
              effectiveDate: personalPolicy.effectiveDate,
              scopeLabel: SCOPE_LEVEL_LABELS[personalPolicy.scopeLevel || 'group'],
              standardText: '仅限因公产生且与岗位职责相关的费用',
              actualText: '识别为非因公个人消费',
              status: 'block',
              reason: personalPolicy.description,
            },
          ]
        : [];

    const isDup = hardBlockItem?.policyCode === 'SYS-DUP-01';
    return {
      outcome: 'D_NOT_ALLOWED',
      canSubmit: false,
      requiresExceptionReason: false,
      needsRuleOwnerEscalation: false,
      headline: isDup ? '这张发票之前已经报销过，不能重复提交' : '这笔费用不符合公司报销规定，不能提交报销',
      subheadline: isDup
        ? `发票号码 ${dupInvoice?.invoiceNumber || ''} 已在历史报销记录中入账`
        : '公司制度明确规定与工作无关的个人或家庭消费不予报销',
      canReimburseLabel: '不允许报销',
      companyStandardSummary: isDup
        ? '同一张发票仅允许报销一次'
        : '仅限因公产生且与工作职责直接相关的费用',
      actualSummary: `¥${draft.amount.toLocaleString()} · ${draft.personalExpenseReason || hardBlockItem?.actualText || '非因公消费'}`,
      whyExplanation: isDup
        ? `系统核验到该发票号码（${dupInvoice?.invoiceNumber || ''}）已在系统中报销使用过。按税务与财务防重合规要求，同一张票据禁止再次提交。`
        : `根据公司现行《${finalCitations[0]?.policyName || '非因公个人消费禁止报销制度'}》（${finalCitations[0]?.version || 'v2.1'}），${draft.personalExpenseReason || '个人生活、家庭聚餐、健身及私人购物等支出不属于因公费用'}，因此无法提交报销。`,
      missingMaterials: [],
      nextStepText: isDup
        ? '请核对是否误传了历史发票，如需报销其他费用请更换未使用的有效发票'
        : '无需提交此笔报销；如果其中确有因公客户招待部分，请单独开票并说明客户信息后再发起',
      alternativeAdvice: isDup
        ? '如果您认为该笔发票属于误判，可在“我的费用”查看原报销单据明细。'
        : '提示：如果本次消费中只有一部分是因公产生（例如单独请客户吃饭），请仅针对因公部分提供对应发票并填写客户单位后重新发起。',
      matchedCitations: finalCitations,
      ruleOwnerName: financeRuleOwner.name,
      ruleOwnerId: financeRuleOwner.id,
      estimatedApproverName: financeRuleOwner.name,
      estimatedApproverRole: financeRuleOwner.title,
      budgetOk: !isOverBudget,
      budgetSummary,
      rawSimulation: sim,
    };
  }

  // 4. Path B：缺少必要材料（发票 / 凭证 或 客户招待名单）
  const missingMaterials: GuidedRuleExplanation['missingMaterials'] = [];
  const attachmentRule = effectiveResults.find(
    (r) => r.triggered && r.action === 'require_attachment'
  );

  // 规则引擎命中缺发票，或者该费用类别本身要求凭证且员工未提供发票
  const requiresInvoiceByCategory = Boolean(category?.requiresInvoice);
  if (!draft.hasInvoice && (attachmentRule || requiresInvoiceByCategory || draft.amount > 0)) {
    const invPolicy =
      state.policies.find((p) => p.code === 'RULE-CAT-INV' && p.status === 'active') ||
      state.policies.find((p) => p.action === 'require_attachment');
    missingMaterials.push({
      id: 'mat-invoice',
      label: '有效电子发票或行程凭证（PDF / 图片 / XML）',
      whyRequired: invPolicy
        ? `依据《${invPolicy.name}》（${invPolicy.version}），报销需要合规票据作为入账与税务依据`
        : '公司财务入账与税务抵扣需要对应的电子发票或消费凭证',
      actionType: 'upload_invoice',
    });
  }
  if (draft.categoryId === 'cat-hospitality' && draft.guestList.trim().length === 0) {
    const hospPolicy = state.policies.find((p) => p.code === 'RULE-HOSP-PERCAP' && p.status === 'active');
    missingMaterials.push({
      id: 'mat-guest',
      label: '客户单位与被招待人名单',
      whyRequired: hospPolicy
        ? `依据《${hospPolicy.name}》（${hospPolicy.version}），商务招待必须登记客户单位、接待对象及陪同人`
        : '税务合规要求商务招待须留存接待对象记录',
      actionType: 'fill_guest_list',
    });
  }

  // V1.4 企业治理模式前置必控项（严格区分流程前置管控与真实金额制度，绝不编造金额标准）
  const needsSoePreRequest =
    govProfile.requirePreSpendRequestForTravel &&
    (['cat-hotel', 'cat-flight', 'cat-hospitality'].includes(draft.categoryId) || draft.amount >= 500) &&
    !draft.expenseRequestId &&
    !draft.soePostHocException;
  if (needsSoePreRequest) {
    missingMaterials.push({
      id: 'mat-soe-request',
      label: '关联已审批的事前费用申请（国企强控要求）',
      whyRequired:
        '当前企业处于「国企强控模式」，差旅、招待及 500 元以上支出实行先批后花；请关联已批准的事前申请，若确系紧急未提前申请，也可勾选「无事前申请，走事后补单例外审批」。',
      actionType: 'select_request',
    });
  }

  const hasValidProjectAllocation = Boolean(
    draft.enableProjectAllocation &&
      draft.projectAllocations &&
      draft.projectAllocations.length >= 2 &&
      Math.round(draft.projectAllocations.reduce((s, p) => s + p.ratio, 0)) === 100
  );
  if (govProfile.requireProjectOrCostCenter && !draft.projectId && !hasValidProjectAllocation) {
    missingMaterials.push({
      id: 'mat-mnc-project',
      label: '归属核算项目 / WBS（外企合规要求）',
      whyRequired:
        '当前企业处于「外企全球合规模式」，每笔费用必须明确归属核算项目/WBS 或启用多项目比例分摊，以便进入成本中心核算。',
      actionType: 'select_project',
    });
  }

  if (
    govProfile.requireMncComplianceDeclaration &&
    draft.categoryId === 'cat-hospitality' &&
    !draft.mncComplianceConfirmed
  ) {
    missingMaterials.push({
      id: 'mat-mnc-fcpa',
      label: '反商业贿赂（FCPA）外部招待合规声明确认',
      whyRequired:
        '当前企业处于「外企全球合规模式」，涉及外部客户商务招待须确认无政府公职人员不当利益输送并登记外部机构职务。',
      actionType: 'confirm_mnc_compliance',
    });
  }

  if (missingMaterials.length > 0) {
    const invPolicy = state.policies.find((p) => p.code === 'RULE-CAT-INV' && p.status === 'active');
    const enrichedCitations = [...citations];
    if (
      !draft.hasInvoice &&
      invPolicy &&
      !enrichedCitations.some((c) => c.policyId === invPolicy.id)
    ) {
      enrichedCitations.unshift({
        policyId: invPolicy.id,
        policyCode: invPolicy.code,
        policyName: invPolicy.name,
        version: invPolicy.version,
        effectiveDate: invPolicy.effectiveDate,
        scopeLabel: SCOPE_LEVEL_LABELS[invPolicy.scopeLevel || 'group'],
        standardText: '须附有效电子发票或消费凭证',
        actualText: '暂未上传发票',
        status: 'block',
        reason: invPolicy.description,
      });
    }

    return {
      outcome: 'B_MISSING_MATERIAL',
      canSubmit: false,
      requiresExceptionReason: false,
      needsRuleOwnerEscalation: false,
      headline:
        missingMaterials.length === 1 && missingMaterials[0].actionType !== 'upload_invoice'
          ? `按当前「${govProfile.shortLabel}」管控要求，还差 1 项必填确认`
          : '这笔费用可以报销，但还差必要材料或合规项',
      subheadline: '在下方直接补齐即可立刻放行，不需要返回重填整张单据',
      canReimburseLabel: '补充材料后可报销',
      companyStandardSummary:
        enrichedCitations[0]?.standardText || '费用性质合规，须满足票据与企业治理前置要求',
      actualSummary: `¥${draft.amount.toLocaleString()} · 待补 ${missingMaterials.map((m) => m.label.split('（')[0]).join('、')}`,
      whyExplanation: `您提交的「${draft.categoryPlainName}」（¥${draft.amount.toLocaleString()}）属于允许申报的工作费用，但尚缺少必需材料或「${govProfile.shortLabel}」管控要求的关联项，补齐后即可立即进入下一步。`,
      missingMaterials,
      nextStepText: '直接在下方完成补传或勾选，系统会实时重新检查并放行',
      governanceNotice: govProfile.id !== 'agile_private' ? govProfile.employeePolicyHint : undefined,
      availableBudgetAmount: availableBudget,
      matchedCitations: enrichedCitations,
      ruleOwnerName: financeRuleOwner.name,
      ruleOwnerId: financeRuleOwner.id,
      estimatedApproverName: financeRuleOwner.name,
      estimatedApproverRole: financeRuleOwner.title,
      budgetOk: !isOverBudget,
      budgetSummary,
      rawSimulation: sim,
    };
  }

  // 4.5 预扫描已上传票据的假票/敏感明细特征（若有高危假票或敏感酒水，禁止个人补差价极速直通）
  const draftFraudSignals: FraudRiskSignal[] = [];
  for (const v of draft.vouchers) {
    const previewInv: Invoice = {
      id: v.id,
      invoiceCode: v.invoiceCode || '011002600888',
      invoiceNumber: v.invoiceNumber,
      type: v.fileType,
      typeLabel: v.fileTypeLabel,
      sellerName: v.sellerName || draft.merchant,
      sellerTaxId: v.sellerTaxId || '',
      buyerName: v.buyerName || state.enterpriseName,
      issueDate: v.issueDate || draft.incurredDate,
      amount: round2(v.amount - v.taxAmount),
      taxAmount: v.taxAmount,
      totalAmount: v.amount,
      ownerId: employee.id,
      ocrConfidence: v.ocrConfidence ?? 0.96,
      verificationStatus: 'verified',
      lineItems: v.lineItems,
      riskSignals: v.riskSignals,
      tamperSignals: v.tamperSignals,
      fileName: v.fileName,
      uploadedAt: draft.incurredDate,
    };
    const sigs = analyzeInvoiceFraudSignals({
      invoice: previewInv,
      allInvoices: [...state.invoices, previewInv],
      allItems: state.expenseItems,
      allEmployees: state.employees,
    });
    draftFraudSignals.push(...sigs);
  }
  const hasDraftFraudCritical = hasBlockingOrHighFraudRisk(draftFraudSignals);

  // 5. Path C：超出公司标准（或超预算 / 国企无事前申请事后补单例外）
  // 支持 V1.5 超标个人补差价（Flexible Co-pay）：仅对可自付的超标提供极速通道，红线/假票/刚性超预算不开放补差价
  const exceptionItem = effectiveResults.find(
    (r) => r.triggered && (r.action === 'require_exception' || r.action === 'warn')
  );
  const isSoePostHocOnly =
    !exceptionItem && Boolean(govProfile.requirePreSpendRequestForTravel && draft.soePostHocException && !draft.expenseRequestId);

  if (exceptionItem || isSoePostHocOnly) {
    const matchedPol = exceptionItem ? state.policies.find((p) => p.id === exceptionItem.policyId) : undefined;
    const unitAmt = draft.quantity > 0 ? primaryEvalAmount / draft.quantity : primaryEvalAmount;
    const isPerUnit =
      matchedPol?.limitUnit && !['单', '笔', '年'].includes(matchedPol.limitUnit);
    const limitVal = matchedPol?.limitAmount;
    const overage =
      limitVal !== undefined
        ? Math.max(0, round2((isPerUnit ? unitAmt : primaryEvalAmount) - limitVal))
        : undefined;
    const overageUnit = isPerUnit ? matchedPol?.limitUnit : '单';

    const standardLimitTotal =
      limitVal !== undefined
        ? round2(isPerUnit ? limitVal * Math.max(1, draft.quantity) : limitVal)
        : undefined;
    const suggestedCoPayAmount =
      standardLimitTotal !== undefined
        ? round2(Math.max(0, primaryEvalAmount - standardLimitTotal))
        : 0;
    const projectedReimbursable = round2(Math.max(0, draft.amount - suggestedCoPayAmount));
    const isCoPayBudgetSafe = projectedReimbursable <= availableBudget + 0.001;
    const isBudgetHardBlock = budget?.controlMode === 'hard_block' && !isCoPayBudgetSafe;

    const isStandardOveragePolicy = Boolean(
      matchedPol &&
        [
          'accommodation_standard',
          'travel_standard',
          'meal_standard',
          'hospitality_standard',
          'transport_standard',
          'level_standard',
          'category_rule',
        ].includes(matchedPol.policyType)
    );

    const coPayEligible = Boolean(
      !isSoePostHocOnly &&
        isStandardOveragePolicy &&
        suggestedCoPayAmount > 0 &&
        suggestedCoPayAmount < draft.amount &&
        !isBudgetHardBlock &&
        isCoPayBudgetSafe &&
        !hasDraftFraudCritical
    );

    const governanceCoPayMode: 'agile_highlight' | 'strict_four_column' =
      govProfile.id === 'agile_private' ? 'agile_highlight' : 'strict_four_column';

    const stdSummary = isSoePostHocOnly
      ? '国企强控模式：先批后花（无事前申请须走事后例外审批）'
      : limitVal !== undefined
      ? `¥${limitVal.toLocaleString()}/${matchedPol?.limitUnit || '单'}`
      : exceptionItem?.thresholdText || '需满足公司费用标准';
    const actSummary = isSoePostHocOnly
      ? `¥${draft.amount.toLocaleString()}（未关联事前申请，事后补单）`
      : isPerUnit && matchedPol?.limitUnit
      ? `¥${Math.round(unitAmt).toLocaleString()}/${matchedPol.limitUnit}（${hasValidSplit ? `同票拆后主明细 ¥${primaryEvalAmount.toLocaleString()}` : `共 ¥${draft.amount.toLocaleString()}`}）`
      : `¥${primaryEvalAmount.toLocaleString()}`;

    const fourColumnNote =
      standardLimitTotal !== undefined
        ? `票面原额 ¥${draft.amount.toLocaleString()} · 政策限额 ¥${standardLimitTotal.toLocaleString()} · 个人承担差额 ¥${suggestedCoPayAmount.toLocaleString()} · 企业实报金额 ¥${projectedReimbursable.toLocaleString()}`
        : `个人承担超标差额 ¥${suggestedCoPayAmount.toLocaleString()} · 企业实报金额 ¥${projectedReimbursable.toLocaleString()}`;

    // V1.5 若员工确认「个人自付超标差额」且满足守恒与非红线前提 -> 自动降级为 Path A 极速通道！
    if (coPayEligible && draft.acceptOverStandardCoPay) {
      const updatedBudgetSummary = govProfile.showAvailableBudgetToEmployee
        ? `部门可用预算余量 ¥${availableBudget.toLocaleString()}（按企业实报 ¥${projectedReimbursable.toLocaleString()} 核验，预算充足）`
        : '所属部门当前费用额度充足';

      return {
        outcome: 'A_PASS',
        canSubmit: true,
        requiresExceptionReason: false,
        needsRuleOwnerEscalation: false,
        headline:
          govProfile.id === 'agile_private'
            ? `已启用「个人自付超标差额 ¥${suggestedCoPayAmount.toLocaleString()}」极速通道，无需例外特批`
            : `已确认个人承担超标差额 ¥${suggestedCoPayAmount.toLocaleString()}，企业按标准实报 ¥${projectedReimbursable.toLocaleString()}`,
        subheadline:
          govProfile.id === 'agile_private'
            ? `企业仅承担政策标准内 ¥${projectedReimbursable.toLocaleString()}，跳过主管/CFO 例外特批，直接进入财务快捷审核`
            : `${govProfile.shortLabel}已完整留痕四列对照账单并写入不可篡改审计日志，无需触发例外特批`,
        canReimburseLabel: '个人补差价 · 极速报销',
        companyStandardSummary: stdSummary,
        actualSummary: `票面 ¥${draft.amount.toLocaleString()} · 个人自付 ¥${suggestedCoPayAmount.toLocaleString()} · 企业实报 ¥${projectedReimbursable.toLocaleString()}`,
        overageAmount: overage,
        overageUnit,
        whyExplanation:
          govProfile.id === 'agile_private'
            ? `本次「${draft.categoryPlainName}」票面金额 ¥${draft.amount.toLocaleString()} 超出公司标准（${stdSummary}）¥${suggestedCoPayAmount.toLocaleString()}。您已选择个人承担超标差额 ¥${suggestedCoPayAmount.toLocaleString()}，企业仅按标准实报 ¥${projectedReimbursable.toLocaleString()} 并只占用 ¥${projectedReimbursable.toLocaleString()} 部门预算，自动豁免主管/CFO 例外审批。`
            : `按当前「${govProfile.shortLabel}」合规要求，系统已登记完整四列对照明细（${fourColumnNote}）。企业预算、会计总账凭证与银行打款均严格按企业实报金额 ¥${projectedReimbursable.toLocaleString()} 执行，不将个人差额计入企业成本。`,
        missingMaterials: [],
        nextStepText: `确认四行账单后即可提交，由 ${financeRuleOwner.name}（财务快捷审核）直接核验打款`,
        governanceNotice: govProfile.id !== 'agile_private' ? govProfile.employeePolicyHint : undefined,
        availableBudgetAmount: availableBudget,
        coPayEligible: true,
        coPayApplied: true,
        standardLimitTotal,
        suggestedCoPayAmount,
        employeeCoPayAmount: suggestedCoPayAmount,
        reimbursableAmount: projectedReimbursable,
        governanceCoPayMode,
        coPayBreakdownNote: fourColumnNote,
        fraudSignals: draftFraudSignals,
        matchedCitations: citations,
        ruleOwnerName: financeRuleOwner.name,
        ruleOwnerId: financeRuleOwner.id,
        estimatedApproverName: financeRuleOwner.name,
        estimatedApproverRole: '财务快捷审核（个人补差价直通）',
        budgetOk: true,
        budgetSummary: updatedBudgetSummary,
        rawSimulation: sim,
      };
    }

    return {
      outcome: 'C_OVER_STANDARD',
      canSubmit: true,
      requiresExceptionReason: true,
      needsRuleOwnerEscalation: false,
      headline: isSoePostHocOnly
        ? '您选择了国企事后补单路径，需要填写未提前申请原因后由主管审批'
        : overage !== undefined && overage > 0
        ? `这笔费用超出公司标准 ¥${overage.toLocaleString()}${overageUnit && overageUnit !== '单' ? `/${overageUnit}` : ''}${
            coPayEligible ? '，可选择个人自付差额极速报销或申请例外特批' : '，需要说明原因后由主管审批'
          }`
        : '这笔费用触发了公司特殊审核标准，需要补充说明原因',
      subheadline: isSoePostHocOnly
        ? '说明紧急出差或未能提前走事前审批的客观原因，即可发起例外审批'
        : coPayEligible
        ? `适用标准 ${stdSummary}：个人自付 ¥${suggestedCoPayAmount.toLocaleString()} 可直接走极速通道，或填写原因按原额申请例外审批`
        : `公司对您的适用标准为 ${stdSummary}，填写实际超标原因即可继续发起例外审批`,
      canReimburseLabel: isSoePostHocOnly
        ? '事后补单，需例外审批'
        : coPayEligible
        ? '超标准 · 可自付差额或例外特批'
        : '超标准，可申请例外报销',
      companyStandardSummary: stdSummary,
      actualSummary: actSummary,
      overageAmount: overage,
      overageUnit,
      whyExplanation: isSoePostHocOnly
        ? `当前企业运行在「国企强控模式」，要求大额及差旅费用先批后花。您选择了无事前申请的事后补单路径，填写客观原因后将由 ${directManager.name}（${directManager.title}）例外审批后进入财务复核。`
        : `根据《${exceptionItem!.policyName}》（${exceptionItem!.policyVersion} · 生效日 ${exceptionItem!.effectiveDate}），您所在职级（${employee.jobLevel}）在${draft.city}的${draft.categoryPlainName}标准为 ${stdSummary}。本次实际发生 ${actSummary}${overage ? `，超出标准 ¥${overage.toLocaleString()}` : ''}。${
            coPayEligible
              ? `您可以直接选择「个人承担超标差额 ¥${suggestedCoPayAmount.toLocaleString()}」（企业按 ¥${projectedReimbursable.toLocaleString()} 实报并跳过例外审批），或填写客观原因由 ${directManager.name}（${directManager.title}）例外特批。`
              : `按公司规则，这类情况不会直接拒绝，只需说明客观原因，由 ${directManager.name}（${directManager.title}）审批通过后即可报销。`
          }`,
      missingMaterials: [],
      nextStepText: coPayEligible
        ? `勾选「个人自付超标差额 ¥${suggestedCoPayAmount.toLocaleString()}」可立即极速提交，或填写例外说明发送给 ${directManager.name} 审批`
        : `在下方填写例外原因后进入下一步，提交后将自动发送给 ${directManager.name} 审批`,
      governanceNotice: govProfile.id !== 'agile_private' ? govProfile.employeePolicyHint : undefined,
      availableBudgetAmount: availableBudget,
      coPayEligible,
      coPayApplied: false,
      standardLimitTotal,
      suggestedCoPayAmount: coPayEligible ? suggestedCoPayAmount : 0,
      employeeCoPayAmount: 0,
      reimbursableAmount: draft.amount,
      governanceCoPayMode,
      coPayBreakdownNote: coPayEligible ? fourColumnNote : undefined,
      fraudSignals: draftFraudSignals,
      matchedCitations: citations,
      ruleOwnerName: financeRuleOwner.name,
      ruleOwnerId: financeRuleOwner.id,
      estimatedApproverName: directManager.name,
      estimatedApproverRole: directManager.title,
      budgetOk: !isOverBudget,
      budgetSummary,
      rawSimulation: sim,
    };
  }

  // 6. 全部通过：Path A
  const primaryPassCitation = citations[0];
  const standardText = primaryPassCitation
    ? primaryPassCitation.standardText
    : `${draft.categoryPlainName}按实凭合规发票报销`;
  const splitNoteText = hasValidSplit
    ? `（已按同票拆分为主明细 ¥${primaryEvalAmount.toLocaleString()} + 附带明细 ¥${(draft.splitSecondAmount || 0).toLocaleString()}，主明细符合标准）`
    : '';

  return {
    outcome: 'A_PASS',
    canSubmit: true,
    requiresExceptionReason: false,
    needsRuleOwnerEscalation: false,
    headline: hasDraftFraudCritical
      ? '票面检出高风险风控特征，提交后将强制转入财务人工复核'
      : '这笔费用完全符合公司标准，可以直接报销',
    subheadline: hasDraftFraudCritical
      ? '金额未超标，但反欺诈引擎识别到敏感商品明细或防伪线索，已自动锁定快速通道'
      : '金额未超标、凭证与合规项齐全、预算充足，确认后即可提交审核并打款',
    canReimburseLabel: hasDraftFraudCritical ? '需财务人工风控复核' : '可以正常报销',
    companyStandardSummary: standardText,
    actualSummary: `¥${draft.amount.toLocaleString()}（发票已齐全${hasValidSplit ? ' · 一票拆2笔' : ''}）`,
    whyExplanation: primaryPassCitation
      ? `您提交的「${draft.categoryPlainName}」实际花费 ¥${draft.amount.toLocaleString()}${splitNoteText}，符合公司现行《${primaryPassCitation.policyName}》（${primaryPassCitation.version}，标准：${primaryPassCitation.standardText}），且已满足当前「${govProfile.shortLabel}」管控要求${hasDraftFraudCritical ? '，但因票据命中风控特征需财务人工复核' : '，预计将进入低风险快捷审核通道'}。`
      : `该笔「${draft.categoryPlainName}」花费 ¥${draft.amount.toLocaleString()}${splitNoteText}，凭有效电子发票且满足「${govProfile.shortLabel}」要求，可直接进入财务审核。`,
    missingMaterials: [],
    nextStepText: `点击“确认报销信息”核对关键内容即可提交，预计由 ${financeRuleOwner.name}（${hasDraftFraudCritical ? '财务人工风控复核' : '财务审核'}）处理`,
    governanceNotice: govProfile.id !== 'agile_private' ? govProfile.employeePolicyHint : undefined,
    availableBudgetAmount: availableBudget,
    coPayEligible: false,
    coPayApplied: false,
    employeeCoPayAmount: 0,
    reimbursableAmount: draft.amount,
    fraudSignals: draftFraudSignals,
    matchedCitations: citations,
    ruleOwnerName: financeRuleOwner.name,
    ruleOwnerId: financeRuleOwner.id,
    estimatedApproverName: financeRuleOwner.name,
    estimatedApproverRole: hasDraftFraudCritical ? '财务人工风控复核' : '财务快捷审核',
    budgetOk: !isOverBudget,
    budgetSummary,
    rawSimulation: sim,
  };
}

/**
 * 员工端白话进度映射（隐藏内部财务状态机术语）
 */
export type ConsumerProgressStage =
  | '已提交'
  | '审批中'
  | '财务处理中'
  | '待付款'
  | '已完成'
  | '需您补充'
  | '未通过'
  | '规则确认中';

export function mapReimbursementToConsumerProgress(
  status: string,
  state: PlatformState,
  reimbursementId: string
): {
  stage: ConsumerProgressStage;
  stepIndex: number; // 0..4
  handlerName: string;
  handlerRole: string;
  stayReason: string;
  nextStep: string;
  tone: 'emerald' | 'blue' | 'amber' | 'rose' | 'slate';
} {
  const financeUser = state.employees.find((e) => e.role === 'finance');
  const pendingApproval = state.approvals.find(
    (a) => a.targetId === reimbursementId && a.status === 'pending'
  );
  const approver = pendingApproval
    ? state.employees.find((e) => e.id === pendingApproval.approverId)
    : undefined;

  switch (status) {
    case 'draft':
      return {
        stage: '需您补充',
        stepIndex: 0,
        handlerName: '您本人',
        handlerRole: '待确认提交',
        stayReason: '报销草稿尚未正式提交',
        nextStep: '核对金额和发票后点击提交即可进入审核',
        tone: 'amber',
      };
    case 'need_info':
      return {
        stage: '需您补充',
        stepIndex: 0,
        handlerName: '您本人',
        handlerRole: '等待补充材料',
        stayReason: '财务或审批人需要您补充发票或业务说明',
        nextStep: '补齐材料后重新提交，无需重填整张单据',
        tone: 'amber',
      };
    case 'pending_manager':
    case 'pending_exception':
      return {
        stage: '审批中',
        stepIndex: 1,
        handlerName: approver?.name || '部门主管',
        handlerRole: approver?.title || '业务审批人',
        stayReason:
          status === 'pending_exception'
            ? '因费用超出公司标准，正在等待主管审批您的例外说明'
            : '正在等待部门主管确认业务事由',
        nextStep: '主管审批通过后，将自动流转至财务复核并安排打款',
        tone: 'blue',
      };
    case 'pending_finance':
      return {
        stage: '财务处理中',
        stepIndex: 2,
        handlerName: financeUser?.name || '林静',
        handlerRole: financeUser?.title || '财务审核',
        stayReason: '正在核验电子发票与报销明细',
        nextStep: '审核通过后将自动安排银行打款到您的工资卡',
        tone: 'blue',
      };
    case 'approved_for_accounting':
    case 'accounted':
    case 'paying':
      return {
        stage: '待付款',
        stepIndex: 3,
        handlerName: financeUser?.name || '财务资金专员',
        handlerRole: '财务打款',
        stayReason: status === 'paying' ? '银行打款指令已发出，正在等待银行回执' : '财务审核已通过，正在排期打款',
        nextStep: '打款完成后将通过消息通知您查收到账',
        tone: 'blue',
      };
    case 'paid':
    case 'archived':
      return {
        stage: '已完成',
        stepIndex: 4,
        handlerName: '系统已完成',
        handlerRole: '已打款到账',
        stayReason: '报销款项已支付至您的收款账户，票据已自动归档',
        nextStep: '无需任何后续操作',
        tone: 'emerald',
      };
    case 'rejected':
    case 'withdrawn':
      return {
        stage: '未通过',
        stepIndex: 0,
        handlerName: '流程已结束',
        handlerRole: status === 'withdrawn' ? '已撤回' : '审批未通过',
        stayReason: status === 'withdrawn' ? '您已主动撤回这笔报销' : '该笔报销未通过审核，可查看审批意见',
        nextStep: '如有需要可修改后重新发起报销',
        tone: 'rose',
      };
    default:
      return {
        stage: '已提交',
        stepIndex: 0,
        handlerName: financeUser?.name || '林静',
        handlerRole: '财务处理',
        stayReason: '系统已收到您的报销申请',
        nextStep: '正在进入下一审核环节',
        tone: 'slate',
      };
  }
}

// ==================== V1.3 AI 制度问答引擎（严格基于真实生效制度，严禁编造规则） ====================
export interface PolicyQaReply {
  id: string;
  question: string;
  badgeLabel: string;
  tone: 'emerald' | 'amber' | 'rose' | 'indigo' | 'blue';
  headline: string;
  answerParagraphs: string[];
  keyStandards: { label: string; value: string }[];
  citations: {
    policyId: string;
    policyCode: string;
    policyName: string;
    version: string;
    effectiveDate: string;
  }[];
  canJumpToClaim: boolean;
  suggestedClaimText?: string;
  needsRuleOwnerEscalation: boolean;
  escalationDraft?: GuidedExpenseDraft;
  escalationExplanation?: GuidedRuleExplanation;
  ruleOwnerName: string;
  createdAt: string;
  aiSource?: 'live_llm' | 'fallback_local';
  aiModel?: string;
  aiLatencyMs?: number;
  aiNotice?: string;
}

export const POLICY_QA_SUGGESTIONS: string[] = [
  '我去北京出差住酒店标准是多少？如果住了850元能报吗？',
  '市内打车每天限额多少？需要电子发票吗？',
  '请客户吃饭人均标准是多少？必须准备哪些材料？',
  '周末家庭聚餐或个人健身卡能报销吗？',
  '用公司卡支付的费用，还需要我自己发起报销吗？',
  '出差驻场期间自费宠物寄养480元能不能报销？',
];

export function answerEmployeePolicyQuestion(
  question: string,
  state: PlatformState,
  employee: Employee
): PolicyQaReply {
  const q = question.trim();
  const govProfile = getGovernanceProfile(state.enterpriseGovernanceMode);
  const financeOwner =
    state.employees.find((e) => e.role === 'finance') ||
    state.employees.find((e) => e.id === 'emp-03') ||
    employee;
  const activePolicies = state.policies.filter((p) => p.status === 'active');
  const nowStr = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  const replyId = `qa-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

  const govKeyStandard = {
    label: '当前企业治理模式',
    value: `${govProfile.shortLabel}（${govProfile.tagline}）`,
  };

  const toCitation = (p: ExpensePolicy) => ({
    policyId: p.id,
    policyCode: p.code,
    policyName: p.name,
    version: p.version,
    effectiveDate: p.effectiveDate,
  });

  // 1. 公司卡是否需要个人报销类问题
  if (CORPORATE_CARD_KEYWORDS.some((kw) => q.includes(kw))) {
    const cardPols = activePolicies.filter(
      (p) =>
        p.policyType === 'corporate_card_rule' ||
        p.policyType === 'card_single_limit' ||
        p.policyType === 'card_period_limit'
    );
    return {
      id: replyId,
      question: q,
      badgeLabel: '无需个人报销',
      tone: 'blue',
      headline: '公司卡/企业账户直接支付的费用，不需要您个人发起报销',
      answerParagraphs: [
        '公司信用卡、虚拟卡或企业支付账户的消费已由公司直接与发卡行结算，不会也不允许再次打款到您的个人银行卡。',
        '如果系统提示该笔消费缺少发票或事由，您只需在“首页 → 我需要处理”或“我的费用 → 消费记录”中补传电子发票或确认用途即可。',
        govProfile.employeePolicyHint,
      ],
      keyStandards: [
        { label: '结算方式', value: '公司统一还款，不重复给个人打款' },
        { label: '员工需要做什么', value: '确认业务用途 / 按提示补传电子发票' },
        govKeyStandard,
      ],
      citations: cardPols.slice(0, 2).map(toCitation),
      canJumpToClaim: false,
      needsRuleOwnerEscalation: false,
      ruleOwnerName: financeOwner.name,
      createdAt: nowStr,
    };
  }

  // 2. 包含具体金额 OR 命中个人消费红线 OR 命中制度未覆盖场景 -> 直接走真实规则引擎试算，保证与「我要报销」100% 同口径
  const detectedAmount = inferAmountFromText(q);
  const hasPersonalKw = PERSONAL_KEYWORDS.some((kw) => q.includes(kw));
  const hasUncoveredKw = UNCOVERED_KEYWORDS.some((u) => u.pattern.test(q));
  const hasConflictKw = /规则冲突|标准冲突|制度冲突/.test(q);

  if (detectedAmount > 0 || hasPersonalKw || hasUncoveredKw || hasConflictKw) {
    // 问句里如果未说“没发票”且带金额试算，默认按“已取得发票”试算公司标准是否超标（若问句明确提到没发票则按缺材料提示）
    const mentionsNoInv = /没(?:有|开|拿)?发票|无发票|暂缺发票/.test(q);
    const mentionsNoPreReq = /没(?:有|提|走)?(?:事前)?申请|先花后报|事后补单/.test(q);
    const draft = parseEmployeeExpenseInput({
      rawInput: q,
      inputMethod: 'text',
      employee,
      businessEvents: state.businessEvents,
      expenseRequests: state.expenseRequests,
      projects: state.projects,
      governanceMode: state.enterpriseGovernanceMode,
    });
    if (!mentionsNoInv && detectedAmount > 0 && !hasPersonalKw && !hasUncoveredKw) {
      draft.hasInvoice = true;
    }
    if (detectedAmount === 0 && !hasPersonalKw && !hasUncoveredKw) {
      draft.amount = 100;
    }
    // 纯标准试算问句中，避免因未填表选事前申请/项目/外企声明而把金额超标结论掩盖为缺材料
    if (!mentionsNoPreReq && govProfile.requirePreSpendRequestForTravel && !draft.expenseRequestId) {
      const anyApprovedReq = state.expenseRequests.find((r) => r.status === 'approved');
      draft.expenseRequestId = anyApprovedReq?.id || 'qa-simulated-pre-req';
    }
    if (govProfile.requireProjectOrCostCenter && !draft.projectId && state.projects[0]) {
      draft.projectId = state.projects[0].id;
    }
    if (govProfile.requireMncComplianceDeclaration) {
      draft.mncComplianceConfirmed = true;
    }

    const exp = evaluateGuidedEmployeeClaim(draft, state, employee);

    const toneMap: Record<GuidedRuleOutcome, PolicyQaReply['tone']> = {
      A_PASS: 'emerald',
      B_MISSING_MATERIAL: 'amber',
      C_OVER_STANDARD: 'amber',
      D_NOT_ALLOWED: 'rose',
      E_UNCOVERED_OR_CONFLICT: 'indigo',
      CORP_CARD_NOT_REIMBURSEMENT: 'blue',
    };

    return {
      id: replyId,
      question: q,
      badgeLabel: exp.canReimburseLabel,
      tone: toneMap[exp.outcome],
      headline: exp.headline,
      answerParagraphs: [
        exp.whyExplanation,
        exp.alternativeAdvice ? exp.alternativeAdvice : `下一步建议：${exp.nextStepText}`,
        govProfile.employeePolicyHint,
      ],
      keyStandards: [
        { label: `您当前的适用标准（${employee.jobLevel}）`, value: exp.companyStandardSummary },
        ...(detectedAmount > 0 ? [{ label: '试算金额', value: `¥${detectedAmount.toLocaleString()}` }] : []),
        ...(exp.overageAmount && exp.overageAmount > 0
          ? [{ label: '超出标准部分', value: `¥${exp.overageAmount.toLocaleString()}` }]
          : []),
        { label: '预计审批/审核人', value: `${exp.estimatedApproverName}（${exp.estimatedApproverRole}）` },
        govKeyStandard,
      ],
      citations: exp.matchedCitations.map((c) => ({
        policyId: c.policyId,
        policyCode: c.policyCode,
        policyName: c.policyName,
        version: c.version,
        effectiveDate: c.effectiveDate,
      })),
      canJumpToClaim:
        exp.outcome === 'A_PASS' ||
        exp.outcome === 'B_MISSING_MATERIAL' ||
        exp.outcome === 'C_OVER_STANDARD',
      suggestedClaimText: q,
      needsRuleOwnerEscalation: exp.outcome === 'E_UNCOVERED_OR_CONFLICT',
      escalationDraft: exp.outcome === 'E_UNCOVERED_OR_CONFLICT' ? draft : undefined,
      escalationExplanation: exp.outcome === 'E_UNCOVERED_OR_CONFLICT' ? exp : undefined,
      ruleOwnerName: financeOwner.name,
      createdAt: nowStr,
    };
  }

  // 3. 通用费用标准问答（住宿 / 打车交通 / 机票高铁 / 餐饮 / 客户招待 / 发票材料 / 大额审批 / 预算）
  const city = KNOWN_CITIES.find((c) => q.includes(c)) || '北京';
  const std = getApplicableTravelStandard(
    activePolicies,
    city,
    employee.jobLevel,
    employee.legalEntityId
  );

  const matchedPols: ExpensePolicy[] = [];
  const keyStandards: { label: string; value: string }[] = [];
  const paragraphs: string[] = [];
  let headline = '';
  let canJump = true;

  if (/住宿|酒店|宾馆|房费/.test(q)) {
    const hotelPols = activePolicies.filter((p) =>
      std.matchedPolicyIds.includes(p.id) &&
      (p.policyType === 'accommodation_standard' || p.policyType === 'level_standard')
    );
    const fallbackHotelPol = activePolicies.find(
      (p) => p.policyType === 'accommodation_standard' || p.policyType === 'level_standard'
    );
    if (hotelPols.length > 0) matchedPols.push(...hotelPols);
    else if (fallbackHotelPol) matchedPols.push(fallbackHotelPol);

    headline = `按您的职级（${employee.jobLevel}），在${city}出差住宿标准为 ¥${std.hotelLimit.toLocaleString()}/晚`;
    paragraphs.push(
      `根据当前生效的公司制度，您在${city}（${std.cityTier}）的住宿上限为每晚 ¥${std.hotelLimit.toLocaleString()}，并需提供合规酒店电子发票。`,
      '如果因旺季满房或靠近客户现场导致实际房费超出标准，系统不会直接拒绝，您可以在报销时填写客观原因，由直属主管审批通过后即可报销。'
    );
    keyStandards.push(
      { label: `${city}住宿上限（${employee.jobLevel}）`, value: `¥${std.hotelLimit.toLocaleString()}/晚` },
      { label: '超标处理方式', value: '填写客观说明，走主管例外审批' }
    );
  } else if (/打车|交通|滴滴|出租|地铁|公交/.test(q)) {
    const localPol = activePolicies.find((p) => p.code === 'RULE-LOCAL-TRANS' || p.policyType === 'travel_standard');
    const invPol = activePolicies.find((p) => p.code === 'RULE-CAT-INV');
    if (localPol) matchedPols.push(localPol);
    if (invPol) matchedPols.push(invPol);

    headline = `出差或客户拜访市内打车标准为每日不超过 ¥${std.localTransLimit.toLocaleString()}/天`;
    paragraphs.push(
      `因公拜访客户或出差期间的市内打车、网约车及公交费用，每日累计 ¥${std.localTransLimit.toLocaleString()} 以内凭合规电子发票或行程单可直接走低风险快捷报销。`,
      '如果当天因跨区拜访多位客户导致超出日限额，系统会提示您补充简短路线说明供财务复核，不会直接拦截。'
    );
    keyStandards.push(
      { label: '市内交通日限额', value: `¥${std.localTransLimit.toLocaleString()}/天` },
      { label: '所需材料', value: '网约车电子发票或行程单' }
    );
  } else if (/机票|高铁|火车|航班|出行/.test(q)) {
    const flightPol = activePolicies.find((p) => p.policyType === 'transport_standard');
    if (flightPol) matchedPols.push(flightPol);

    headline = `城际出行须选经济舱或高铁二等座，单程机票标准 ≤ ¥${std.flightLimit.toLocaleString()}`;
    paragraphs.push(
      `按您当前职级（${employee.jobLevel}），国内差旅城际交通标准为机票经济舱或高铁二等座，单程机票不超过 ¥${std.flightLimit.toLocaleString()}。`,
      '如遇旺季票价上涨或临时改签超出上限，报销时补充原因说明即可触发主管例外审批。'
    );
    keyStandards.push(
      { label: '单程机票标准', value: `≤ ¥${std.flightLimit.toLocaleString()}/次` },
      { label: '舱位 / 席别', value: '经济舱 / 高铁二等座' }
    );
  } else if (/招待|请客户|吃饭|宴请|餐/.test(q)) {
    const isHosp = /招待|客户|宴请/.test(q);
    const hospPol = activePolicies.find((p) => p.policyType === 'hospitality_standard');
    const mealPol = activePolicies.find((p) => p.policyType === 'meal_standard');
    const deptPol = activePolicies.find(
      (p) =>
        p.policyType === 'dept_permission' &&
        p.conditions.some((c) => c.field === 'departmentId' && c.value === employee.departmentId)
    );
    if (isHosp) {
      if (hospPol) matchedPols.push(hospPol);
      if (deptPol) matchedPols.push(deptPol);
      headline = `客户商务招待人均标准 ≤ ¥${std.hospitalityPerCapita.toLocaleString()}/人，必须登记客户名单`;
      paragraphs.push(
        `客户商务招待按实际参加人数核算，人均不得超过 ¥${std.hospitalityPerCapita.toLocaleString()}，并且必须填写客户单位、被招待人姓名及我方陪同人员名单。`,
        deptPol
          ? `另外，您所在部门还有专项权限规则：${deptPol.description}`
          : '若人均超出标准，需在报销时说明业务背景并由主管例外审批。'
      );
      keyStandards.push(
        { label: '商务招待人均上限', value: `¥${std.hospitalityPerCapita.toLocaleString()}/人` },
        { label: '必填材料', value: '电子发票 + 客户单位与招待对象名单' }
      );
    } else {
      if (mealPol) matchedPols.push(mealPol);
      headline = `出差个人工作餐标准为 ¥${std.mealLimit.toLocaleString()}/天`;
      paragraphs.push(
        `国内出差期间个人餐饮实报或补贴上限为 ¥${std.mealLimit.toLocaleString()}/天；如涉及请客户吃饭请按“客户商务招待”标准（人均 ≤ ¥${std.hospitalityPerCapita}/人）申报。`
      );
      keyStandards.push(
        { label: '个人差旅餐饮上限', value: `¥${std.mealLimit.toLocaleString()}/天` },
        { label: '客户招待人均上限', value: `¥${std.hospitalityPerCapita.toLocaleString()}/人` }
      );
    }
  } else if (/发票|凭证|材料|办公|耗材|会议|培训/.test(q)) {
    const invPol = activePolicies.find((p) => p.code === 'RULE-CAT-INV' || p.action === 'require_attachment');
    if (invPol) matchedPols.push(invPol);
    headline = `单笔超过 ¥${invPol?.limitAmount ?? 200} 的机票、住宿、办公耗材与会议费用必须附合规电子发票`;
    paragraphs.push(
      invPol?.description || '单笔超过 200 元的办公采购、会议培训、住宿及机票类费用必须关联有效电子发票或行程单。',
      '如果您暂时还没拿到发票，也可以先把费用信息录进“我要报销”，系统会明确提醒缺少哪张票，等发票开好后一键补传即可提交。'
    );
    keyStandards.push(
      { label: '必传发票门槛', value: `单笔 > ¥${invPol?.limitAmount ?? 200}（且同一票号全公司防重）` },
      { label: '支持格式', value: '数电票 PDF / XML / OFD / 电子行程单图片' }
    );
  } else if (/大额|审批|总监|cfo|副总裁|多久|流程|事前|国企|民企|外企|模式/.test(q)) {
    const escPol = activePolicies.find((p) => p.policyType === 'over_limit_approval');
    if (escPol) matchedPols.push(escPol);
    headline = `常规合规报销直通财务审核，单笔超过 ¥${(escPol?.limitAmount ?? 15000).toLocaleString()} 或超标时才需要升级审批`;
    paragraphs.push(
      '在公司标准内、发票齐全且预算充足的普通报销，系统会直接路由至财务快捷审核通道，无需层层找领导签字。',
      escPol?.description || '单笔报销总额超过 15,000 元或触发超标/超预算时，会自动升级至部门主管/总监或 CFO 审批。'
    );
    keyStandards.push(
      { label: '高额升级审批线', value: `单笔 > ¥${(escPol?.limitAmount ?? 15000).toLocaleString()}` },
      { label: '常规合规单据', value: '低风险直通财务审核与打款' }
    );
    canJump = false;
  } else {
    // 尝试按关键词匹配公司现有生效制度
    const hitPolicies = activePolicies.filter(
      (p) =>
        p.name.includes(q) ||
        p.description.includes(q) ||
        q.split(/[\s，。？?,、]+/).some((tok) => tok.length >= 2 && (p.name.includes(tok) || p.description.includes(tok)))
    );
    if (hitPolicies.length > 0) {
      matchedPols.push(...hitPolicies.slice(0, 3));
      headline = `为您找到 ${hitPolicies.length} 条相关生效制度`;
      paragraphs.push(
        ...hitPolicies.slice(0, 2).map((p) => `《${p.name}》（${p.version}）：${p.description}`)
      );
      keyStandards.push(
        ...hitPolicies
          .filter((p) => p.limitAmount !== undefined)
          .slice(0, 2)
          .map((p) => ({ label: p.name, value: `≤ ¥${p.limitAmount!.toLocaleString()}/${p.limitUnit || '单'}` }))
      );
    } else {
      // 诚实兜底：制度未覆盖时绝不猜测编造，引导转交财务规则负责人
      const fallbackDraft = parseEmployeeExpenseInput({
        rawInput: q,
        inputMethod: 'text',
        employee,
        businessEvents: state.businessEvents,
        expenseRequests: state.expenseRequests,
        projects: state.projects,
        governanceMode: state.enterpriseGovernanceMode,
      });
      fallbackDraft.isUncoveredExpense = true;
      fallbackDraft.uncoveredTopicLabel = q.slice(0, 24);
      const fallbackExp = evaluateGuidedEmployeeClaim(fallbackDraft, state, employee);
      return {
        id: replyId,
        question: q,
        badgeLabel: '制度未覆盖 · 需财务确认',
        tone: 'indigo',
        headline: '公司现行生效制度中暂未找到针对这个问题的明确规定，我不会替您猜测',
        answerParagraphs: [
          `我已检索了公司当前全部 ${activePolicies.length} 条生效费用制度，没有找到直接覆盖您提到的“${q.slice(0, 24)}”的具体条款。`,
          `为避免误导您，您可以一键转交给财务规则负责人（${financeOwner.name}）给出正式口径答复；也可以直接在问题里写明金额与费用用途让我按常见标准试算。`,
        ],
        keyStandards: [
          { label: '检索范围', value: `当前生效的 ${activePolicies.length} 条公司制度` },
          { label: '规则负责人', value: `${financeOwner.name}（${financeOwner.title}）` },
          govKeyStandard,
        ],
        citations: [],
        canJumpToClaim: false,
        needsRuleOwnerEscalation: true,
        escalationDraft: fallbackDraft,
        escalationExplanation: fallbackExp,
        ruleOwnerName: financeOwner.name,
        createdAt: nowStr,
      };
    }
  }

  paragraphs.push(govProfile.employeePolicyHint);
  keyStandards.push(govKeyStandard);

  return {
    id: replyId,
    question: q,
    badgeLabel: '基于生效制度解答',
    tone: 'emerald',
    headline,
    answerParagraphs: paragraphs,
    keyStandards,
    citations: matchedPols.map(toCitation),
    canJumpToClaim: canJump,
    suggestedClaimText: canJump ? q : undefined,
    needsRuleOwnerEscalation: false,
    ruleOwnerName: financeOwner.name,
    createdAt: nowStr,
  };
}

