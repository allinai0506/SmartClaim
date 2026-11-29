export type UserRole = 'employee' | 'finance' | 'manager' | 'admin';

export type NavSection = 'employee' | 'finance' | 'manager' | 'admin';

export type EnterpriseGovernanceMode = 'agile_private' | 'strict_soe' | 'global_mnc';

export type EmployeeUiMode = 'minimal' | 'pro';

export type PageId =
  // A. 员工工作台
  | 'emp-home'
  | 'emp-claim'
  | 'emp-expenses'
  | 'emp-messages'
  | 'emp-policy-help'
  | 'emp-events'
  | 'emp-requests'
  | 'emp-transactions'
  | 'emp-reimbursements'
  | 'emp-todos'
  | 'emp-invoices'
  | 'emp-advances'
  | 'emp-ai'
  // B. 财务管理中心
  | 'fin-workbench'
  | 'fin-audit'
  | 'fin-risk'
  | 'fin-card-spend'
  | 'fin-suppliers-ap'
  | 'fin-saas-subs'
  | 'fin-rules'
  | 'fin-budgets'
  | 'fin-standards'
  | 'fin-categories'
  | 'fin-accounting'
  | 'fin-payments'
  | 'fin-invoices'
  | 'fin-archives'
  | 'fin-analytics'
  // C. 管理者工作台
  | 'mgr-overview'
  | 'mgr-dept-budget'
  | 'mgr-projects'
  | 'mgr-approvals'
  | 'mgr-trends'
  | 'mgr-risk'
  // D. 系统管理
  | 'sys-demo-center'
  | 'sys-poc-config'
  | 'sys-orgs'
  | 'sys-employees'
  | 'sys-roles'
  | 'sys-workflows'
  | 'sys-integrations'
  | 'sys-audit-logs'
  | 'promo-video';

export type SpendMode =
  | 'personal_reimbursement'
  | 'corporate_card'
  | 'supplier_ap'
  | 'saas_subscription'
  | 'advance_prepay';

export type JobLevel = 'P5' | 'P6' | 'M1' | 'M2' | 'M3' | 'VP';

export type CityTier = '一线城市' | '新一线城市' | '二线及以下';

export interface Organization {
  id: string;
  name: string;
  code: string;
  type: 'legal_entity' | 'department';
  parentId?: string;
  legalEntityId: string;
  taxId?: string;
  headEmployeeId?: string;
  costCenterCode: string;
  status: 'active' | 'inactive';
}

export interface Employee {
  id: string;
  empNo: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
  jobLevel: JobLevel;
  jobLevelLabel: string;
  departmentId: string;
  legalEntityId: string;
  managerId?: string;
  bankAccount: string;
  bankName: string;
  advanceBalance: number; // 未冲销借款余额
}

export interface Project {
  id: string;
  code: string;
  name: string;
  customerName: string;
  departmentId: string;
  ownerId: string;
  budgetId: string;
  status: 'active' | 'closing' | 'completed';
  startDate: string;
  endDate: string;
}

export interface ExpenseCategory {
  id: string;
  code: string;
  name: string;
  accountCode: string; // 会计科目编码
  accountName: string; // 会计科目名称
  requiresInvoice: boolean;
  requiresGuestList?: boolean;
  requiresItinerary?: boolean;
  taxDeductible: boolean;
  defaultTaxRate: number;
  description: string;
  status: 'active' | 'inactive';
}

export type BusinessEventType =
  | 'business_travel'
  | 'client_hospitality'
  | 'procurement'
  | 'software_subscription'
  | 'conference_training'
  | 'daily_operation'
  | 'advance_loan';

export type BusinessEventStatus =
  | 'planned'
  | 'pending_approval'
  | 'approved'
  | 'in_progress'
  | 'completed'
  | 'reimbursing'
  | 'settled'
  | 'cancelled';

export interface BusinessEvent {
  id: string;
  code: string;
  title: string;
  type: BusinessEventType;
  purpose: string;
  ownerId: string;
  departmentId: string;
  legalEntityId: string;
  projectId?: string;
  customerName?: string;
  destinationCity?: string;
  startDate: string;
  endDate: string;
  days: number;
  status: BusinessEventStatus;
  createdAt: string;
  hasGeneratedExpenses?: boolean;
}

export interface EstimatedBreakdown {
  categoryId: string;
  label: string;
  amount: number;
  standardHint: string;
}

export type RequestStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'need_info';

export interface ExpenseRequest {
  id: string;
  code: string;
  businessEventId: string;
  applicantId: string;
  departmentId: string;
  legalEntityId: string;
  projectId?: string;
  title: string;
  purpose: string;
  destinationCity: string;
  startDate: string;
  endDate: string;
  days: number;
  estimatedBreakdown: EstimatedBreakdown[];
  totalEstimatedAmount: number;
  appliedPolicyIds: string[];
  budgetId: string;
  budgetReservationId?: string;
  status: RequestStatus;
  createdByAI?: boolean;
  aiRawPrompt?: string;
  policySnapshot?: PolicySnapshot; // 提交时锁定的生效制度快照
  plannedApprovalPath?: {
    stepOrder: number;
    stepName: string;
    approverId: string;
    approverName: string;
    approverTitle: string;
    slaHours: number;
    reason: string;
  }[];
  hospitalityMeta?: {
    customerCompany: string;
    attendees: string;
    attendeeCount: number;
    venue: string;
    eventDate: string;
    evidenceNote?: string;
  };
  subscriptionMeta?: {
    softwareName: string;
    vendorName: string;
    seatCount: number;
    billingCycle: 'monthly' | 'quarterly' | 'annual';
    renewalDate: string;
    paymentMode: 'personal_advance' | 'corporate_pay';
    isDuplicateRenewal?: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export type RuleSeverity = 'pass' | 'warning' | 'exception_required' | 'block';

export type PolicyScopeLevel =
  | 'group'
  | 'legal_entity'
  | 'department'
  | 'job_level'
  | 'project'
  | 'region'
  | 'special_auth';

export type PolicyConflictStrategy = 'override_by_priority' | 'strictest_wins' | 'stack_all';

export interface RuleEvaluationItem {
  policyId: string;
  policyCode?: string;
  policyName: string;
  policyVersion: string;
  scopeLevel?: PolicyScopeLevel;
  priority?: number;
  conflictStrategy?: PolicyConflictStrategy;
  effectiveDate?: string;
  severity: RuleSeverity;
  triggered: boolean;
  action: 'auto_pass' | 'warn' | 'require_exception' | 'block' | 'require_attachment';
  thresholdText: string;
  actualText: string;
  reason: string;
  overriddenBy?: {
    policyId: string;
    policyName: string;
    policyVersion: string;
    reason: string;
  };
}

export interface ExpenseItem {
  id: string;
  code: string;
  businessEventId?: string;
  expenseRequestId?: string;
  reimbursementId?: string;
  transactionId?: string;
  invoiceId?: string;
  employeeId: string;
  departmentId: string;
  projectId?: string;
  projectAllocations?: ProjectAllocation[]; // 单笔费用多项目分摊（占比之和=100%）
  categoryId: string;
  merchant: string;
  city: string;
  incurredDate: string;
  amount: number;
  standardLimitAmount?: number; // V1.5 适用费用标准限额（票面超标补差价对照基准）
  employeeCoPayAmount?: number; // V1.5 员工自付超标差额（不计入企业费用/预算/总账）
  reimbursableAmount?: number; // V1.5 企业承担实报金额 = round2(amount - employeeCoPayAmount)
  taxAmount: number;
  quantity: number; // 天数、晚数或人次
  unitLabel: string; // '晚' | '次' | '人' | '天' | '件'
  businessNote: string;
  guestNames?: string; // 招待人员
  guestCount?: number;
  businessEvidence?: string; // 业务真实性证据（会议纪要、签到表、合同号等）
  foreignComplianceDeclaration?: boolean; // 外企合规模式反商业贿赂/FCPA声明确认
  subscriptionMeta?: {
    softwareName: string;
    vendorName: string;
    seatCount: number;
    billingCycle: 'monthly' | 'quarterly' | 'annual';
    renewalDate: string;
    paymentMode: 'personal_advance' | 'corporate_pay';
    isDuplicateRenewal?: boolean;
  };
  budgetId?: string;
  spendMode?: SpendMode; // 统一区分个人垫付报销、企业卡直付、供应商采购、SaaS订阅
  paymentInstrumentId?: string;
  supplierId?: string;
  contractId?: string;
  accountsPayableId?: string;
  accountingEntryId?: string; // 企业卡直付独立入账凭证 ID（不走员工报销付款）
  isCrossPeriod?: boolean;
  needsSupplement?: boolean;
  supplementReason?: string;
  exceptionRequested?: boolean;
  exceptionReason?: string;
  status: 'unmatched' | 'ready' | 'in_reimbursement' | 'reimbursed' | 'card_pending' | 'card_accounted' | 'ap_booked';
}

export type BudgetDimension = 'legal_entity' | 'department' | 'employee' | 'project' | 'category';

export interface BudgetLedgerEntry {
  id: string;
  timestamp: string;
  action:
    | 'allocate'
    | 'reserve'
    | 'release_cancel'
    | 'release_reject'
    | 'release_residual'
    | 'restore_reservation'
    | 'settle_exact'
    | 'settle_under_release'
    | 'settle_over_deduct'
    | 'partial_settle'
    | 'payment_failed_hold'
    | 'payment_retry'
    | 'refund_reversal'
    | 'release_termination'
    | 'adjust';
  amount: number; // positive or negative impact on available/used
  refCode: string;
  note: string;
  operatorName: string;
}

export interface Budget {
  id: string;
  code: string;
  name: string;
  dimension: BudgetDimension;
  legalEntityId: string;
  departmentId?: string;
  employeeId?: string;
  projectId?: string;
  categoryId?: string;
  period: string; // e.g. '2026-Q4' or '2026年度'
  totalAmount: number;
  reservedAmount: number;
  usedAmount: number;
  status: 'draft' | 'released' | 'frozen';
  controlMode: 'hard_block' | 'soft_warn_exception';
  ledger: BudgetLedgerEntry[];
}

export interface BudgetReservation {
  id: string;
  budgetId: string;
  expenseRequestId: string;
  businessEventId: string;
  sourceType?: 'expense_request' | 'purchase_contract' | 'saas_subscription' | 'card_authorization';
  sourceRefCode?: string;
  contractId?: string;
  saasSubscriptionId?: string;
  reservedAmount: number;
  settledAmount: number;
  releasedAmount: number;
  status: 'active' | 'partially_settled' | 'settled' | 'released' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

export type PaymentInstrumentType =
  | 'corporate_credit_card'
  | 'virtual_card'
  | 'corporate_pay_account'
  | 'employee_business_card'
  | 'corporate_prepay_account';

export interface PaymentInstrument {
  id: string;
  code: string;
  name: string;
  type: PaymentInstrumentType;
  typeLabel: string;
  networkLabel: string; // e.g. 模拟银联商务卡 / 模拟Visa虚拟卡 / 模拟企业支付宝对公账户
  legalEntityId: string;
  holderEmployeeId?: string;
  departmentId: string;
  maskedCardNo: string;
  creditLimit: number;
  usedLimit: number;
  availableLimit: number;
  singleTxnLimit: number;
  periodLimit: number;
  allowedCategories: string[];
  blockedMerchants?: string[];
  status: 'active' | 'frozen' | 'expired';
  linkedBudgetId: string;
  linkedPolicyIds: string[];
  validThru: string;
  simulationTag: 'simulated_card_network';
}

export type TransactionMatchState =
  | 'auto_matched'
  | 'suggested_match'
  | 'unmatched'
  | 'conflict';

export type CardSettlementStatus =
  | 'captured'
  | 'pending_supplement'
  | 'pending_review'
  | 'pending_exception'
  | 'accounted'
  | 'archived'
  | 'voided'
  | 'refunded';

export interface Transaction {
  id: string;
  code: string;
  employeeId: string;
  source:
    | 'corporate_card'
    | 'virtual_card'
    | 'corporate_account'
    | 'travel_platform'
    | 'personal_pay'
    | 'didi_enterprise'
    | 'supplier_payment';
  sourceLabel: string;
  spendMode?: SpendMode;
  paymentInstrumentId?: string;
  supplierId?: string;
  accountsPayableId?: string;
  saasSubscriptionId?: string;
  merchant: string;
  merchantCategory?: string;
  city: string;
  amount: number;
  currency: 'CNY';
  transactedAt: string;
  suggestedCategoryId: string;
  businessEventId?: string;
  expenseRequestId?: string;
  budgetId?: string;
  invoiceId?: string;
  expenseItemId?: string;
  accountingEntryId?: string;
  archiveRecordId?: string;
  matchStatus: 'matched' | 'unmatched' | 'pending_invoice';
  v12MatchState?: TransactionMatchState; // 自动匹配 / AI建议待确认 / 无法匹配 / 存在冲突
  matchConfidence?: number; // 0-1
  matchEvidence?: string[]; // 明确展示匹配依据，AI 建议绝不直接当事实
  suggestedEventId?: string;
  suggestedEventTitle?: string;
  conflictDetail?: string;
  cardSettlementStatus?: CardSettlementStatus; // 企业卡消费专属后处理生命周期（不走员工报销付款）
  requiresNoteSupplement?: boolean;
  requiresInvoiceUpload?: boolean;
  requiresFinanceReview?: boolean;
  requiresExceptionApproval?: boolean;
  isWithinRequestAuth?: boolean;
  businessNote?: string;
  budgetSettled?: boolean; // 幂等标记：防止企业卡交易重复核销预算
  externalTxnId?: string; // 外部卡组织/银行流水号，用于交易重复导入拦截
  transactionKind?: 'charge' | 'refund' | 'partial_refund'; // 区分原消费与不可变退款记录
  originalTransactionId?: string; // 退款记录指向原始交易 ID（不覆盖原交易）
  refundedAmount?: number; // 原交易已累计退款金额
  isVoided?: boolean; // 是否已撤销（Void）
  voidReason?: string;
  voidedAt?: string;
  cardLimitReleased?: boolean; // 幂等标记：避免重复释放卡片额度
}

export interface InvoiceAllocation {
  expenseItemId: string;
  allocatedAmount: number;
  allocatedTaxAmount: number;
  note?: string;
}

export interface Invoice {
  id: string;
  invoiceCode: string;
  invoiceNumber: string;
  type: 'vat_electronic' | 'flight_itinerary' | 'train_ticket' | 'hotel_folio' | 'quota_receipt';
  typeLabel: string;
  sellerName: string;
  sellerTaxId: string;
  buyerName: string;
  issueDate: string;
  amount: number;
  taxAmount: number;
  totalAmount: number;
  ownerId: string;
  linkedExpenseItemId?: string;
  allocations?: InvoiceAllocation[]; // 支持一票关联多笔费用明细的分摊记录
  linkedTransactionId?: string;
  ocrConfidence: number;
  verificationStatus:
    | 'verified'
    | 'duplicate'
    | 'mismatch'
    | 'pending'
    | 'red_flushed'
    | 'voided'
    | 'quarantined';
  verificationSource?: 'simulated_local_engine' | 'live_llm_ocr';
  attachmentFormat?: 'XML+OFD' | 'PDF' | 'JPG';
  xmlPreview?: string;
  duplicateOfInvoiceId?: string;
  invalidReason?: string;
  invalidAt?: string;
  lineItems?: {
    name: string;
    specification?: string;
    quantity: number;
    unitPrice: number;
    amount: number;
    taxRate?: string;
  }[];
  riskSignals?: {
    level: 'info' | 'warning' | 'high';
    category: string;
    message: string;
  }[];
  tamperSignals?: string[]; // V1.5 AI 票面防伪/篡改特征位（字体异常、翻拍、PS痕迹、监制章缺失等）
  pdfGeneratorMeta?: string; // V1.5 PDF/OFD 元数据生成器标识（如 Adobe Photoshop / 税务数电平台）
  xmlSignatureValid?: boolean; // V1.5 数电票 XML 税务数字签名校验状态
  fileName: string;
  uploadedAt: string;
}

export interface FraudRiskSignal {
  id: string;
  code: string;
  severity: 'info' | 'warning' | 'high' | 'block';
  title: string;
  detail: string;
  evidenceField: string;
  suggestedAction: string;
  suggestedExclusionAmount?: number;
}

export type RiskLevel = 'low' | 'medium' | 'high';

export type ReimbursementStatus =
  | 'draft'
  | 'pending_manager'
  | 'pending_finance'
  | 'pending_exception'
  | 'need_info'
  | 'rejected'
  | 'withdrawn'
  | 'approved_for_accounting'
  | 'accounted'
  | 'paying'
  | 'paid'
  | 'archived';

export interface AuditDecisionLog {
  id: string;
  operatorId: string;
  operatorName: string;
  operatorRole: string;
  action: string;
  reason: string;
  timestamp: string;
}

export interface Reimbursement {
  id: string;
  code: string;
  title: string;
  businessEventId: string;
  expenseRequestId?: string;
  applicantId: string;
  departmentId: string;
  legalEntityId: string;
  projectId?: string;
  budgetId: string;
  expenseItemIds: string[];
  totalAmount: number;
  approvedAmount: number;
  employeeCoPayAmount?: number; // V1.5 员工自付超标差额（默认 0，严格不进入企业费用/预算/总账/打款）
  reimbursableAmount?: number; // V1.5 企业承担实报金额 = round2(totalAmount - employeeCoPayAmount)
  coPayAccepted?: boolean; // V1.5 员工是否已确认自付超标差额走极速通道
  coPayNote?: string; // V1.5 超标自付说明（含四列核对明细）
  advanceOffsetAmount: number; // 借款冲销金额（严格 <= reimbursableAmount）
  netPayableAmount: number; // 实际应付款金额 = round2(reimbursableAmount - advanceOffsetAmount)
  riskLevel: RiskLevel;
  isAutoPassedCandidate: boolean;
  isOverBudget: boolean;
  isOverStandard: boolean;
  hasDuplicateInvoice: boolean;
  hasMissingMaterial: boolean;
  isCrossPeriod?: boolean;
  isPartialReimbursement?: boolean;
  exceptionRequested?: boolean;
  exceptionReason?: string;
  fraudSignals?: FraudRiskSignal[]; // V1.5 AI 假票与明细级风控特征信号
  status: ReimbursementStatus;
  submittedAt: string;
  withdrawnAt?: string;
  budgetSettledAmount?: number; // 记录实际冲减预算占用的金额（以企业实报金额为准），用于撤销回滚核对
  policySnapshot?: PolicySnapshot; // 提交时冻结的制度版本快照（防止后续规则发布篡改在途/历史单据）
  expectedPayDate: string;
  auditLogs: AuditDecisionLog[];
  accountingEntryId?: string;
  paymentId?: string;
  archiveRecordId?: string;
}

export type ApprovalTargetType =
  | 'expense_request'
  | 'reimbursement'
  | 'exception_approval'
  | 'purchase_contract'
  | 'supplier_payment'
  | 'saas_new'
  | 'saas_renewal'
  | 'card_exception'
  | 'rule_clarification';

export interface Approval {
  id: string;
  targetType: ApprovalTargetType;
  targetId: string;
  targetCode: string;
  targetTitle: string;
  applicantId: string;
  approverId: string;
  stepName: string;
  stepOrder: number;
  status: 'pending' | 'approved' | 'rejected' | 'delegated' | 'need_info';
  isTimeout?: boolean;
  dueAt: string;
  decidedAt?: string;
  comment?: string;
  delegatedToId?: string;
  createdAt: string;
}

export type PolicyCategoryType =
  | 'category_rule'
  | 'travel_standard'
  | 'accommodation_standard'
  | 'transport_standard'
  | 'hospitality_standard'
  | 'meal_standard'
  | 'dept_permission'
  | 'level_standard'
  | 'budget_control'
  | 'over_limit_approval'
  | 'corporate_card_rule'
  | 'merchant_restriction'
  | 'card_single_limit'
  | 'card_period_limit'
  | 'supplier_payment_rule'
  | 'contract_payment_rule'
  | 'saas_renewal_rule'
  | 'personal_expense_ban';

export type ConditionField =
  | 'legalEntityId'
  | 'city'
  | 'cityTier'
  | 'jobLevel'
  | 'categoryId'
  | 'departmentId'
  | 'unitAmount'
  | 'totalAmount'
  | 'overBudget'
  | 'spendMode'
  | 'paymentInstrumentType'
  | 'merchantCategory'
  | 'isPersonalExpense';

export type ConditionOperator = 'equals' | 'in' | 'gt' | 'gte' | 'lte';

export interface PolicyCondition {
  id: string;
  field: ConditionField;
  operator: ConditionOperator;
  value: string;
}

export interface PolicyVersionRecord {
  version: string;
  updatedAt: string;
  updatedBy: string;
  summary: string;
  snapshot?: {
    limitAmount?: number;
    limitUnit?: ExpensePolicy['limitUnit'];
    action: ExpensePolicy['action'];
    priority: number;
    effectiveDate: string;
    expiryDate?: string;
    scopeLevel?: PolicyScopeLevel;
    conflictStrategy?: PolicyConflictStrategy;
    logicOperator: 'AND' | 'OR';
    conditions: PolicyCondition[];
  };
}

export interface ExpensePolicy {
  id: string;
  code: string;
  name: string;
  policyType: PolicyCategoryType;
  scopeLevel?: PolicyScopeLevel; // 集团通用 / 法人主体 / 部门专属 / 职级标准
  conflictStrategy?: PolicyConflictStrategy; // 冲突裁决：高优先级覆盖 / 从严叠加 / 全部叠加
  description: string;
  logicOperator: 'AND' | 'OR';
  conditions: PolicyCondition[];
  limitAmount?: number;
  limitUnit?: '晚' | '天' | '人' | '次' | '单' | '笔' | '年';
  action: 'auto_pass' | 'warn' | 'require_exception' | 'block' | 'require_attachment';
  actionDescription: string;
  priority: number; // smaller = higher priority
  effectiveDate: string;
  expiryDate?: string;
  version: string;
  status: 'active' | 'inactive' | 'draft';
  draftRevision?: Omit<ExpensePolicy, 'draftRevision' | 'history'>; // 已发布规则的草稿修订版（仅沙箱可见，不影响线上生效版）
  history: PolicyVersionRecord[];
}

export interface PolicySnapshot {
  snapshotId: string;
  capturedAt: string;
  evaluationDate: string;
  pinnedPolicySummaries: {
    policyId: string;
    code: string;
    name: string;
    version: string;
    limitAmount?: number;
    action: ExpensePolicy['action'];
    effectiveDate: string;
  }[];
  policies: ExpensePolicy[];
}

export interface AccountingJournalLine {
  lineNo: number;
  direction: 'debit' | 'credit';
  accountCode: string;
  accountName: string;
  projectCode?: string;
  departmentName: string;
  summary: string;
  amount: number;
}

export interface ProjectAllocation {
  projectId: string;
  ratio: number; // 0-100
  amount: number;
}

export interface AccountingEntry {
  id: string;
  voucherNo: string;
  reimbursementId: string;
  reimbursementCode: string;
  sourceType?:
    | 'reimbursement'
    | 'corporate_card'
    | 'corporate_card_refund'
    | 'supplier_ap_accrual'
    | 'supplier_ap_payment'
    | 'supplier_ap_offset'
    | 'saas_amortization'
    | 'saas_refund_adjustment'
    | 'advance_offset';
  sourceLabel?: string;
  businessEventId?: string;
  transactionId?: string;
  accountsPayableId?: string;
  paymentId?: string;
  saasSubscriptionId?: string;
  legalEntityId: string;
  postingDate: string;
  totalDebit: number;
  totalCredit: number;
  advanceOffsetAmount: number;
  allocations: ProjectAllocation[];
  lines: AccountingJournalLine[];
  status: 'draft' | 'posted';
  createdBy: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  paymentNo: string;
  paymentType?: 'employee_reimbursement' | 'supplier_ap' | 'saas_subscription';
  reimbursementId: string;
  reimbursementCode: string;
  accountsPayableId?: string;
  accountsPayableCode?: string;
  supplierId?: string;
  contractId?: string;
  saasSubscriptionId?: string;
  accountingEntryId: string;
  clearingAccountingEntryId?: string; // 供应商付款核销应付账款的清账凭证（不重复计费用）
  payeeEmployeeId: string;
  payeeName: string;
  bankName: string;
  bankAccount: string;
  legalEntityId: string;
  amount: number;
  status: 'pending' | 'processing' | 'paid' | 'failed';
  channel: '银企直联-招行CBS' | '银企直联-工行财智' | '银企直联-对公模拟通道';
  scheduledDate: string;
  paidAt?: string;
  bankSerialNo?: string;
  failReason?: string;
  failedAt?: string;
  retryCount?: number;
  installmentLabel?: string;
}

export interface ArchiveRecord {
  id: string;
  archiveNo: string;
  spendMode?: SpendMode;
  businessEventId: string;
  expenseRequestId?: string;
  reimbursementId: string;
  transactionId?: string;
  accountsPayableId?: string;
  contractId?: string;
  saasSubscriptionId?: string;
  accountingEntryId: string;
  paymentId: string;
  invoiceIds: string[];
  legalEntityId: string;
  totalAmount: number;
  archivedAt: string;
  archivedBy: string;
  integrityHash: string;
  retentionYears: number;
  status: 'archived';
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  unifiedSocialCreditCode: string;
  legalEntityId: string;
  category: string;
  contactName: string;
  contactPhone: string;
  bankName: string;
  maskedBankAccount: string;
  cooperationStatus: 'active' | 'on_hold' | 'terminated';
  paymentTermsDays: number;
  createdAt: string;
}

export interface ContractPaymentMilestone {
  id: string;
  stageName: string;
  dueDate: string;
  amount: number;
  ratio: number;
  status: 'scheduled' | 'ap_created' | 'paid' | 'cancelled';
  accountsPayableId?: string;
}

export interface PurchaseContract {
  id: string;
  code: string;
  title: string;
  contractType: 'procurement' | 'saas_subscription' | 'service';
  supplierId: string;
  businessEventId: string;
  expenseRequestId?: string;
  procurementRequestId?: string; // 关联已审批采购申请单 ID
  legalEntityId: string;
  departmentId: string;
  projectId?: string;
  ownerId: string;
  budgetId: string;
  budgetReservationId?: string;
  paymentScheduleType: 'one_time' | 'installment' | 'recurring';
  paymentScheduleLabel: string;
  totalAmount: number;
  paidAmount?: number;
  startDate: string;
  endDate: string;
  status: 'draft' | 'pending_approval' | 'active' | 'completed' | 'terminated' | 'cancelled';
  terminatedAt?: string;
  terminationReason?: string;
  milestones: ContractPaymentMilestone[];
  createdAt: string;
}

export interface SupplierCreditMemo {
  id: string;
  code: string;
  kind: 'credit_memo' | 'supplier_refund';
  amount: number;
  reason: string;
  accountingEntryId?: string;
  voucherNo?: string;
  createdAt: string;
  operatorName: string;
}

export interface AccountsPayable {
  id: string;
  code: string;
  title: string;
  supplierId: string;
  contractId?: string;
  milestoneId?: string;
  saasSubscriptionId?: string;
  businessEventId: string;
  legalEntityId: string;
  departmentId: string;
  projectId?: string;
  budgetId: string;
  budgetReservationId?: string;
  categoryId: string;
  invoiceIds: string[];
  totalAmount: number;
  taxAmount: number;
  paidAmount: number;
  unpaidAmount: number; // 严格守恒：totalAmount = paidAmount + unpaidAmount + offsetAmount
  offsetAmount?: number; // 已确认冲减/供应商退款冲减金额
  creditMemos?: SupplierCreditMemo[];
  dueDate: string;
  paymentPlanNote: string;
  accountingEntryId?: string; // 应付确认（费用入账）凭证，仅记一次费用
  paymentIds: string[];
  archiveRecordId?: string;
  status: 'pending_invoice' | 'pending_confirm' | 'confirmed' | 'partially_paid' | 'paid' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface SaasRenewalProposal {
  id: string;
  requestedAt: string;
  applicantId: string;
  previousAmount: number;
  proposedAmount: number;
  previousSeats: number;
  proposedSeats: number;
  newStartDate: string;
  newEndDate: string;
  reason: string;
  budgetCheckPassed: boolean;
  ruleWarnings: string[];
  status: 'pending_approval' | 'approved' | 'rejected';
  approvalId?: string;
}

export interface SaasSubscription {
  id: string;
  code: string;
  softwareName: string;
  categoryLabel: string;
  supplierId: string;
  vendorName: string;
  contractId: string;
  contractCode: string;
  businessEventId: string;
  billingCycle: 'monthly' | 'quarterly' | 'annual';
  billingCycleLabel: string;
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  seatCount: number;
  activeSeatCount: number; // 模拟真实登录活跃席位
  usageRatePct: number; // activeSeatCount / seatCount * 100
  inactiveDaysAvg: number; // 模拟平均未活跃天数
  amount: number;
  monthlyAmortizationAmount: number;
  amortizationPeriods: number;
  amortizedPeriodsCount: number;
  prepaidBookedAmount?: number; // 已入账/已支付待摊预付款金额（1123.02 守恒基准）
  refundedAmount?: number; // 提前终止或调席退回金额
  departmentId: string;
  legalEntityId: string;
  projectId?: string;
  budgetId: string;
  budgetReservationId?: string;
  paymentMode?: 'corporate_card' | 'supplier_ap';
  paymentInstrumentId?: string;
  ownerId: string;
  status: 'pending_approval' | 'active' | 'renewal_due' | 'renewing' | 'renewed' | 'terminated' | 'cancelled';
  terminatedAt?: string;
  terminationReason?: string;
  overlapWithSubscriptionId?: string; // 潜在功能重叠订阅 ID（AI 仅做数据依据提示）
  overlapReason?: string;
  pendingRenewal?: SaasRenewalProposal;
  renewalHistory?: {
    cycleIndex: number;
    startDate: string;
    endDate: string;
    amount: number;
    seatCount: number;
    amortizedPeriodsCount: number;
    amortizationPeriods: number;
    contractId?: string;
    closedAt: string;
  }[];
  seatAdjustments?: {
    id: string;
    adjustedAt: string;
    previousSeats: number;
    newSeats: number;
    deltaAmount: number;
    reason: string;
    operatorName: string;
  }[];
  amortizationVoucherIds: string[];
  accountsPayableIds: string[];
  createdAt: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  module: string;
  action: string;
  targetCode: string;
  detail: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  targetPage: PageId;
  targetRole?: UserRole;
  createdAt: string;
  read: boolean;
  severity: 'info' | 'warning' | 'urgent';
}

export type DemoScenarioId =
  | 'A_travel'
  | 'B_over_standard'
  | 'C_over_budget'
  | 'D_complex_invoice'
  | 'E_payment_failure'
  | 'F_policy_change'
  | 'G_corporate_card'
  | 'H_supplier_ap'
  | 'I_saas_renewal';

export interface EmployeeAdvance {
  id: string;
  code: string;
  employeeId: string;
  departmentId: string;
  legalEntityId: string;
  type: 'petty_cash' | 'travel_advance' | 'corporate_prepay';
  typeLabel: string;
  purpose: string;
  amount: number;
  offsetAmount: number;
  refundedAmount?: number;
  remainingAmount: number;
  requestedAt: string;
  dueDate: string;
  status: 'pending_approval' | 'active' | 'partially_offset' | 'settled' | 'overdue';
  offsetHistory: {
    reimbursementId: string;
    reimbursementCode: string;
    amount: number;
    timestamp: string;
  }[];
  refundHistory?: {
    id: string;
    amount: number;
    channel: string;
    timestamp: string;
    note: string;
    operatorName: string;
  }[];
}

export interface IntegrationFieldMapping {
  sourceField: string;
  targetField: string;
  transform: string;
}

export interface IntegrationSyncLog {
  id: string;
  timestamp: string;
  status: 'success' | 'failed';
  recordsCount: number;
  message: string;
  idempotencyBatchId?: string;
}

export interface IntegrationConflictRecord {
  id: string;
  recordCode: string;
  field: string;
  localValue: string;
  remoteValue: string;
  detectedAt: string;
  status: 'open' | 'resolved_local' | 'resolved_remote';
}

export interface IntegrationConnector {
  id: string;
  domain:
    | 'hr_org'
    | 'oa_approval'
    | 'erp_gl'
    | 'bank_pay'
    | 'travel_platform'
    | 'einvoice_platform'
    | 'electronic_archive';
  domainLabel: string;
  name: string;
  mode: 'simulated';
  status: 'connected_sim' | 'warning_sim' | 'failed_sim' | 'paused';
  syncDirection: 'inbound' | 'outbound' | 'bidirectional';
  syncDirectionLabel: string;
  idempotencyKey: string;
  conflictPolicy: string;
  endpoint: string;
  protocol: string;
  syncFrequency: string;
  lastSyncAt: string;
  lastError?: string;
  lastBatchHash?: string;
  fieldMappings: IntegrationFieldMapping[];
  recentLogs: IntegrationSyncLog[];
  pendingConflicts?: IntegrationConflictRecord[];
}

export interface PocConfig {
  id: string;
  templateType: 'sme_tech' | 'multi_entity_group' | 'project_service' | 'custom';
  governanceMode?: EnterpriseGovernanceMode;
  enterpriseName: string;
  industry: string;
  description: string;
  legalEntities: {
    id: string;
    name: string;
    code: string;
    taxId: string;
    costCenterCode: string;
  }[];
  departments: {
    id: string;
    name: string;
    code: string;
    legalEntityId: string;
    budgetAmount: number;
    controlMode: 'hard_block' | 'soft_warn_exception';
  }[];
  employees: {
    id: string;
    empNo: string;
    name: string;
    role: UserRole;
    title: string;
    jobLevel: JobLevel;
    departmentId: string;
    legalEntityId: string;
  }[];
  projects: {
    id: string;
    code: string;
    name: string;
    customerName: string;
    departmentId: string;
    budgetAmount: number;
  }[];
  standards: {
    tier1HotelLimit: number;
    tier2HotelLimit: number;
    flightLimit: number;
    mealDailyLimit: number;
    hospitalityPerCapitaLimit: number;
    smallFastTrackLimit: number;
    highAmountApprovalThreshold: number;
    specialEntityHotelOverride?: {
      legalEntityId: string;
      limitAmount: number;
    };
  };
  approvalRules: {
    directManagerLimit: number;
    financeReviewRequired: boolean;
    cfoThreshold: number;
  };
  v12Config?: {
    cardCreditLimit: number;
    cardSingleTxnLimit: number;
    cardPeriodLimit: number;
    supplierPaymentTermsDays: number;
    contractApprovalThreshold: number;
    saasRenewalReviewThreshold: number;
    saasMinUsageRatePct: number;
  };
  enabledCategoryIds: string[];
}

export interface RuleEscalationTicket {
  id: string;
  code: string;
  employeeId: string;
  employeeName: string;
  ruleOwnerId: string;
  ruleOwnerName: string;
  reasonType: 'uncovered_policy' | 'rule_conflict';
  title: string;
  userDescription: string;
  amount: number;
  incurredDate: string;
  city?: string;
  merchant?: string;
  conflictSummary: string;
  status: 'pending_rule_owner' | 'resolved_allow' | 'resolved_reject';
  ownerReply?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface PlatformState {
  enterpriseName: string;
  enterpriseGovernanceMode: EnterpriseGovernanceMode;
  employeeUiMode: EmployeeUiMode;
  activeDemoScenarioId: DemoScenarioId | null;
  activePocProfileId: string | null;
  pocApprovalConfig?: PocConfig['approvalRules'];
  currentRole: UserRole;
  currentUserId: string;
  activePage: PageId;
  organizations: Organization[];
  employees: Employee[];
  projects: Project[];
  categories: ExpenseCategory[];
  businessEvents: BusinessEvent[];
  expenseRequests: ExpenseRequest[];
  expenseItems: ExpenseItem[];
  budgets: Budget[];
  budgetReservations: BudgetReservation[];
  transactions: Transaction[];
  invoices: Invoice[];
  reimbursements: Reimbursement[];
  approvals: Approval[];
  policies: ExpensePolicy[];
  accountingEntries: AccountingEntry[];
  payments: Payment[];
  archiveRecords: ArchiveRecord[];
  employeeAdvances: EmployeeAdvance[];
  integrations: IntegrationConnector[];
  // V1.2 统一企业支出管理核心对象
  paymentInstruments: PaymentInstrument[];
  suppliers: Supplier[];
  purchaseContracts: PurchaseContract[];
  accountsPayable: AccountsPayable[];
  saasSubscriptions: SaasSubscription[];
  // V1.3 员工端规则未覆盖/冲突转交财务规则负责人记录
  ruleEscalations: RuleEscalationTicket[];
  auditLogs: AuditLog[];
  notifications: NotificationItem[];
}
