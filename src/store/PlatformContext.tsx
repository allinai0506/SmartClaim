import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  INITIAL_BUDGETS,
  INITIAL_CATEGORIES,
  INITIAL_EMPLOYEES,
  INITIAL_ORGANIZATIONS,
  INITIAL_POLICIES,
  INITIAL_PROJECTS,
} from '../data/masterData';
import {
  INITIAL_ACCOUNTING_ENTRIES,
  INITIAL_APPROVALS,
  INITIAL_ARCHIVE_RECORDS,
  INITIAL_AUDIT_LOGS,
  INITIAL_BUDGET_RESERVATIONS,
  INITIAL_BUSINESS_EVENTS,
  INITIAL_EXPENSE_ITEMS,
  INITIAL_EXPENSE_REQUESTS,
  INITIAL_INVOICES,
  INITIAL_NOTIFICATIONS,
  INITIAL_PAYMENTS,
  INITIAL_REIMBURSEMENTS,
  INITIAL_TRANSACTIONS,
} from '../data/transactionalData';
import {
  DEMO_SCENARIOS,
  buildDemoScenarioState,
  deepCloneState,
} from '../data/demoScenarios';
import { buildStateFromPocConfig } from '../data/pocTemplates';
import { INITIAL_EMPLOYEE_ADVANCES, INITIAL_INTEGRATIONS } from '../data/v11Data';
import {
  INITIAL_ACCOUNTS_PAYABLE,
  INITIAL_PAYMENT_INSTRUMENTS,
  INITIAL_PURCHASE_CONTRACTS,
  INITIAL_SAAS_SUBSCRIPTIONS,
  INITIAL_SUPPLIERS,
  INITIAL_V12_ACCOUNTING_ENTRIES,
  INITIAL_V12_CARD_ITEMS,
  INITIAL_V12_CARD_TRANSACTIONS,
  INITIAL_V12_EVENTS,
  INITIAL_V12_INVOICES,
  INITIAL_V12_PAYMENTS,
  INITIAL_V12_POLICIES,
  INITIAL_V12_RESERVATIONS,
  evaluateTransactionAutoMatch,
} from '../data/v12Data';
import { ParsedAIExpensePlan, SimulatedOCRTemplate } from '../engines/aiEngine';
import {
  checkReimbursementCompliance,
  createPolicySnapshot,
  evaluateCorporateCardRules,
  evaluateUnifiedSpendRules,
  getApplicableTravelStandard,
} from '../engines/ruleEngine';
import { computeRequestApprovalPath } from '../engines/workflowEngine';
import {
  GuidedExpenseDraft,
  GuidedRuleExplanation,
  evaluateGuidedEmployeeClaim,
} from '../engines/employeeClaimEngine';
import {
  analyzeReimbursementFraudSignals,
  getItemReimbursableAmount,
  getReimbursableAmount,
  hasBlockingOrHighFraudRisk,
  round2,
} from '../engines/fraudDetectionEngine';
import { evaluateManagerBatchEligibility } from '../engines/v15WorkflowHelpers';
import { getGovernanceProfile } from '../data/governanceModes';
import {
  AccountingEntry,
  AccountsPayable,
  Approval,
  ArchiveRecord,
  AuditLog,
  Budget,
  BudgetReservation,
  BusinessEvent,
  DemoScenarioId,
  EmployeeAdvance,
  EmployeeUiMode,
  EnterpriseGovernanceMode,
  ExpenseCategory,
  ExpenseItem,
  ExpensePolicy,
  ExpenseRequest,
  Invoice,
  PageId,
  Payment,
  PaymentInstrument,
  PlatformState,
  PocConfig,
  ProjectAllocation,
  PurchaseContract,
  Reimbursement,
  RuleEscalationTicket,
  SaasSubscription,
  Supplier,
  SupplierCreditMemo,
  Transaction,
  UserRole,
} from '../types/domain';

export const ROLE_DEFAULT_USER: Record<UserRole, string> = {
  employee: 'emp-01', // 张明（华东销售经理）
  finance: 'emp-03', // 林静（费用审核与税务经理）
  manager: 'emp-02', // 陈志远（华东销售总监）
  admin: 'emp-04', // 周维（财务数字化架构师）
};

export const ROLE_DEFAULT_PAGE: Record<UserRole, PageId> = {
  employee: 'emp-home',
  finance: 'fin-workbench',
  manager: 'mgr-overview',
  admin: 'sys-demo-center',
};

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'warning' | 'danger';
}

function nowStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function createInitialState(): PlatformState {
  const cleanPolicies = deepCloneState([...INITIAL_POLICIES, ...INITIAL_V12_POLICIES]);
  const initialRequests: ExpenseRequest[] = deepCloneState(INITIAL_EXPENSE_REQUESTS).map((req, idx) => {
    const baseSnap = createPolicySnapshot(
      cleanPolicies,
      req.startDate || req.createdAt.slice(0, 10) || '2026-11-18',
      req.createdAt
    );
    return {
      ...req,
      policySnapshot: {
        ...baseSnap,
        snapshotId: `SNAP-REQ-${String(idx + 1).padStart(2, '0')}`,
      },
    };
  });

  const initialReimbursements: Reimbursement[] = deepCloneState(INITIAL_REIMBURSEMENTS).map((rbm, idx) => {
    if (rbm.status === 'draft') return rbm;
    const evalDate = rbm.submittedAt.slice(0, 10) || '2026-11-20';
    const baseSnap = createPolicySnapshot(cleanPolicies, evalDate, rbm.submittedAt);
    return {
      ...rbm,
      policySnapshot: {
        ...baseSnap,
        snapshotId: `SNAP-${evalDate.replace(/-/g, '')}-${String(idx + 1).padStart(2, '0')}`,
      },
    };
  });

  return deepCloneState({
    enterpriseName: '上海云枢科技集团',
    enterpriseGovernanceMode: 'agile_private',
    employeeUiMode: 'minimal',
    activeDemoScenarioId: null,
    activePocProfileId: null,
    currentRole: 'employee',
    currentUserId: ROLE_DEFAULT_USER.employee,
    activePage: ROLE_DEFAULT_PAGE.employee,
    organizations: INITIAL_ORGANIZATIONS,
    employees: INITIAL_EMPLOYEES,
    projects: INITIAL_PROJECTS,
    categories: INITIAL_CATEGORIES,
    businessEvents: [...INITIAL_BUSINESS_EVENTS, ...INITIAL_V12_EVENTS],
    expenseRequests: initialRequests,
    expenseItems: [...INITIAL_EXPENSE_ITEMS, ...INITIAL_V12_CARD_ITEMS],
    budgets: INITIAL_BUDGETS,
    budgetReservations: [...INITIAL_BUDGET_RESERVATIONS, ...INITIAL_V12_RESERVATIONS],
    transactions: [...INITIAL_TRANSACTIONS, ...INITIAL_V12_CARD_TRANSACTIONS],
    invoices: [...INITIAL_INVOICES, ...INITIAL_V12_INVOICES],
    reimbursements: initialReimbursements,
    approvals: INITIAL_APPROVALS,
    policies: cleanPolicies,
    accountingEntries: [...INITIAL_ACCOUNTING_ENTRIES, ...INITIAL_V12_ACCOUNTING_ENTRIES],
    payments: [...INITIAL_PAYMENTS, ...INITIAL_V12_PAYMENTS],
    archiveRecords: INITIAL_ARCHIVE_RECORDS,
    employeeAdvances: INITIAL_EMPLOYEE_ADVANCES,
    integrations: INITIAL_INTEGRATIONS,
    paymentInstruments: INITIAL_PAYMENT_INSTRUMENTS,
    suppliers: INITIAL_SUPPLIERS,
    purchaseContracts: INITIAL_PURCHASE_CONTRACTS,
    accountsPayable: INITIAL_ACCOUNTS_PAYABLE,
    saasSubscriptions: INITIAL_SAAS_SUBSCRIPTIONS,
    ruleEscalations: [],
    auditLogs: INITIAL_AUDIT_LOGS,
    notifications: INITIAL_NOTIFICATIONS,
  });
}

interface PlatformContextValue {
  state: PlatformState;
  sessionRevision: number;
  isAuthenticated: boolean;
  login: (account: string, password: string) => { ok: boolean; error?: string };
  loginAsRole: (role: UserRole) => void;
  logout: () => void;
  toasts: ToastMessage[];
  traceBusinessEventId: string | null;
  openTraceModal: (businessEventId: string) => void;
  closeTraceModal: () => void;
  focusedPolicyId: string | null;
  openRuleEditor: (policyId: string) => void;
  clearFocusedPolicyId: () => void;
  pushToast: (title: string, description?: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  switchRole: (role: UserRole, keepPage?: boolean) => void;
  setActivePage: (page: PageId) => void;
  setEmployeeUiMode: (mode: EmployeeUiMode) => void;
  setEnterpriseGovernanceMode: (mode: EnterpriseGovernanceMode) => void;
  markNotificationRead: (id: string) => void;
  resetDemoData: () => void;

  // Scenario 1: 提交AI解析或手动创建的出差/费用申请
  submitExpenseRequestFromPlan: (
    plan: ParsedAIExpensePlan,
    overrides?: {
      title?: string;
      purpose?: string;
      startDate?: string;
      endDate?: string;
      destinationCity?: string;
      projectId?: string;
      customerName?: string;
      breakdown?: ParsedAIExpensePlan['breakdown'];
    }
  ) => { request: ExpenseRequest; event: BusinessEvent };

  // 取消申请（触发预算释放）
  cancelExpenseRequest: (requestId: string, reason: string) => void;

  // Scenario 2: 模拟完成出差并自动生成行程消费交易 + 费用明细 + 发票
  simulateTripExpenses: (requestId: string) => void;

  // 模拟 OCR 上传发票并自动关联或待匹配
  uploadSimulatedInvoice: (
    template: SimulatedOCRTemplate,
    targetExpenseItemId?: string,
    targetBusinessEventId?: string
  ) => Invoice;

  // 为指定缺票明细一键模拟 OCR 补传唯一匹配发票（避免多次演示误撞同一预设号码）
  attachMatchedSimulatedInvoice: (expenseItemId: string) => Invoice | null;

  // 将未匹配的交易关联到业务事件并转为费用明细
  linkUnmatchedTransaction: (
    transactionId: string,
    businessEventId: string,
    categoryId: string,
    businessNote: string
  ) => void;

  // Scenario 3: 从业务事件生成报销草稿
  createReimbursementDraftFromEvent: (businessEventId: string) => Reimbursement | null;

  // 更新单条费用明细（分类、备注、项目、多项目分摊、招待名单、发票、例外申请）
  updateExpenseItem: (itemId: string, patch: Partial<ExpenseItem>) => void;

  // 一票关联多明细：将单张已关联发票的费用明细按金额拆分并自动按比例分摊税额
  splitExpenseItemByInvoice: (
    itemId: string,
    splitAmount: number,
    secondCategoryId: string,
    secondNote: string
  ) => void;

  // 提交报销单（进入审批/财务审核；支持勾选部分明细形成分批报销）
  submitReimbursement: (
    reimbursementId: string,
    options?: { exceptionRequested?: boolean; exceptionReason?: string; isPartial?: boolean; selectedItemIds?: string[] }
  ) => void;

  // 撤销报销单（付款前撤回，释放明细回可报销池并恢复/保留事前预算占用）
  withdrawReimbursement: (reimbursementId: string, reason: string) => void;

  // Scenario 4: 财务审核决策（通过、驳回、要求补充材料、发起例外审批）
  decideFinanceAudit: (
    reimbursementId: string,
    decision: 'approve' | 'reject' | 'need_info' | 'request_exception',
    reason: string
  ) => void;

  // 财务批量审核低风险单据
  batchApproveLowRisk: (reimbursementIds: string[], reason: string) => number;

  // 财务审核时调整费用明细分类
  adjustItemCategoryInAudit: (itemId: string, newCategoryId: string, reason: string) => void;

  // Scenario 5: 规则中心 CRUD + 启用/停用 + 删除
  savePolicy: (policy: ExpensePolicy, isNew: boolean, changeSummary: string) => void;
  togglePolicyStatus: (policyId: string) => void;
  deletePolicy: (policyId: string) => void;

  // Scenario 6: 预算编制、下达、调整与释放占用
  createBudget: (budget: Omit<Budget, 'id' | 'ledger'>) => void;
  adjustBudget: (budgetId: string, deltaAmount: number, note: string) => void;
  releaseBudgetStatus: (budgetId: string, status: Budget['status']) => void;
  releaseRemainingReservation: (reservationId: string, reason: string) => void;

  // Scenario 7: 管理者审批（通过、拒绝、转交、要求补充材料）
  decideApproval: (
    approvalId: string,
    decision: 'approved' | 'rejected' | 'delegated' | 'need_info',
    comment: string,
    delegateToId?: string
  ) => void;

  // V1.5 管理者工作台低风险合规单批量审批（状态层严格拦截高危/例外/假票）
  batchApproveManagerReimbursements: (
    reimbursementIds: string[],
    comment?: string
  ) => {
    approvedIds: string[];
    skipped: { id: string; code: string; reason: string }[];
  };

  // Scenario 8: 财务核算制证（含借款冲销与项目分摊）
  createAccountingVoucher: (
    reimbursementId: string,
    advanceOffsetAmount: number,
    allocations: ProjectAllocation[]
  ) => AccountingEntry | null;

  // 发起/执行付款 & 状态推进（付款完成后自动核销预算、释放差额并生成电子档案）
  initiateOrAdvancePayment: (paymentId: string) => void;
  simulatePaymentFailure: (paymentId: string, reason: string) => void;
  retryFailedPayment: (paymentId: string) => void;
  batchPayPending: () => number;

  // 费用类型管理更新
  toggleCategoryStatus: (categoryId: string) => void;

  // V1.1 客户演示中心 & POC 配置
  activePocConfig: PocConfig | null;
  loadDemoScenario: (scenarioId: DemoScenarioId) => void;
  resetActiveScenario: () => void;
  applyPocConfig: (config: PocConfig) => void;

  // V1.1 通用业务费用：业务招待、软件订阅、日常小额快速通道、备用金借款
  submitHospitalityRequest: (input: {
    customerCompany: string;
    attendees: string;
    attendeeCount: number;
    purpose: string;
    venue: string;
    city: string;
    eventDate: string;
    estimatedAmount: number;
    projectId?: string;
    evidenceNote?: string;
  }) => { request: ExpenseRequest; event: BusinessEvent; isOverStandard: boolean };

  submitSoftwareSubscription: (input: {
    softwareName: string;
    vendorName: string;
    reason: string;
    seatCount: number;
    billingCycle: 'monthly' | 'quarterly' | 'annual';
    amount: number;
    renewalDate: string;
    paymentMode: 'personal_advance' | 'corporate_pay';
    projectId?: string;
    businessEventId?: string;
  }) => { request: ExpenseRequest; event: BusinessEvent; isDuplicateRenewal: boolean };

  submitQuickDailyExpense: (input: {
    categoryId: string;
    merchant: string;
    amount: number;
    incurredDate: string;
    note: string;
    projectId?: string;
    hasInvoice: boolean;
  }) => { reimbursement: Reimbursement; event: BusinessEvent; isFastTrack: boolean };

  createEmployeeAdvance: (input: {
    type: EmployeeAdvance['type'];
    purpose: string;
    amount: number;
    dueDate: string;
  }) => EmployeeAdvance;
  refundEmployeeAdvance: (
    advanceId: string,
    amount: number,
    channel: string,
    note: string
  ) => boolean;

  // V1.1 财务批量退回/补充材料、制度批量导入草稿、电子凭证批导与异常处理、模拟集成同步
  batchDecideFinanceAudit: (
    reimbursementIds: string[],
    decision: 'reject' | 'need_info',
    reason: string
  ) => number;
  importPolicyDrafts: (drafts: ExpensePolicy[], docTitle: string) => number;
  batchImportSimulatedInvoices: () => number;
  resolveInvoiceAnomaly: (
    invoiceId: string,
    resolution: 'mark_verified_manual' | 'quarantine_duplicate',
    note: string
  ) => void;
  setInvoiceTaxStatus: (
    invoiceId: string,
    status: 'red_flushed' | 'voided',
    reason: string
  ) => void;
  triggerIntegrationSync: (
    connectorId: string,
    simulateFailure?: boolean,
    simulateIdempotentReplay?: boolean
  ) => void;
  resolveIntegrationConflict: (
    connectorId: string,
    conflictId: string,
    resolution: 'resolved_local' | 'resolved_remote'
  ) => void;
  toggleIntegrationPause: (connectorId: string) => void;

  // V1.2 模块一：企业信用卡 / 虚拟卡 / 企业支付账户直付管理
  togglePaymentInstrumentStatus: (instrumentId: string) => void;
  simulateCorporateCardSpend: (input: {
    paymentInstrumentId: string;
    merchant: string;
    merchantCategory: string;
    categoryId: string;
    city: string;
    amount: number;
    businessEventId?: string;
    hasInvoice?: boolean;
    invoiceNumber?: string;
    externalTxnId?: string;
  }) => Transaction | null;
  confirmOrMatchCardTransaction: (
    txnId: string,
    businessEventId: string,
    businessNote: string,
    categoryId?: string
  ) => void;
  attachInvoiceToCardTransaction: (txnId: string, customInvoiceNumber?: string) => Invoice | null;
  submitCardExceptionApproval: (txnId: string, reason: string) => void;
  postCorporateCardAccounting: (txnId: string) => AccountingEntry | null;
  refundCorporateCardTransaction: (
    txnId: string,
    refundAmount: number,
    reason: string
  ) => Transaction | null;
  voidCorporateCardTransaction: (txnId: string, reason: string) => void;

  // V1.2 模块二：供应商、采购申请/合同、应付账款 (AP)、冲减/退款与对公付款
  createSupplier: (input: {
    name: string;
    category: string;
    creditCode: string;
    bankName: string;
    bankAccountMasked: string;
    contactName: string;
    contactPhone: string;
    paymentTerms: string;
    defaultLegalEntityId: string;
  }) => Supplier | null;
  submitProcurementRequest: (input: {
    title: string;
    supplierId: string;
    departmentId: string;
    legalEntityId: string;
    projectId?: string;
    estimatedAmount: number;
    purpose: string;
    startDate: string;
    endDate: string;
  }) => ExpenseRequest | null;
  createPurchaseContract: (input: {
    title: string;
    supplierId: string;
    departmentId: string;
    legalEntityId: string;
    projectId?: string;
    businessEventId?: string;
    procurementRequestId?: string;
    contractType: PurchaseContract['contractType'];
    totalAmount: number;
    startDate: string;
    endDate: string;
    milestones: { label: string; dueDate: string; amount: number }[];
  }) => PurchaseContract | null;
  terminatePurchaseContract: (contractId: string, reason: string) => void;
  registerApFromContract: (
    contractId: string,
    milestoneId: string,
    invoiceInfo: { invoiceNumber: string; categoryId: string; dueDate: string }
  ) => AccountsPayable | null;
  confirmApAndBookAccrual: (apId: string) => AccountingEntry | null;
  initiateSupplierPayment: (
    apId: string,
    payAmount: number,
    installmentLabel: string
  ) => Payment | null;
  advanceSupplierPayment: (paymentId: string) => void;
  simulateSupplierPaymentFailure: (paymentId: string, reason: string) => void;
  retrySupplierPayment: (paymentId: string) => void;
  recordSupplierCreditOrRefund: (
    apId: string,
    kind: 'credit_memo' | 'supplier_refund',
    amount: number,
    reason: string
  ) => AccountingEntry | null;

  // V1.2 模块三：SaaS 订阅与持续性费用生命周期管理
  createSaasSubscription: (input: {
    softwareName: string;
    supplierId: string;
    categoryTag: string;
    departmentId: string;
    legalEntityId: string;
    projectId?: string;
    businessEventId?: string;
    billingCycle: SaasSubscription['billingCycle'];
    seatCount: number;
    annualAmount: number;
    startDate: string;
    endDate: string;
    autoRenew: boolean;
    paymentMode: SaasSubscription['paymentMode'];
    paymentInstrumentId?: string;
  }) => SaasSubscription | null;
  createInitialSaasPayment: (
    subId: string,
    mode?: 'supplier_ap' | 'corporate_card',
    customInvoiceNumber?: string
  ) => AccountsPayable | Transaction | null;
  submitSaasRenewal: (
    subId: string,
    input: { proposedSeats: number; proposedAmount: number; newEndDate: string; reason: string }
  ) => void;
  adjustSaasSeats: (
    subId: string,
    input: { newSeatCount: number; deltaAmount: number; reason: string }
  ) => void;
  cancelSaasSubscription: (subId: string, reason: string) => void;
  terminateSaasEarly: (subId: string, reason: string) => void;
  recordSaasRefundAdjustment: (
    subId: string,
    refundAmount: number,
    reason: string
  ) => AccountingEntry | null;
  toggleSaasAutoRenew: (subId: string) => void;
  postSaasAmortizationVoucher: (subId: string) => AccountingEntry | null;

  // V1.3 员工端极简报销体验能力（复用 V1.2 真实对象与规则引擎）
  pendingQuickClaim: {
    text?: string;
    transactionId?: string;
    presetId?: 'A' | 'B' | 'C' | 'D' | 'E';
    fileName?: string;
    expenseRequestId?: string;
    enableAdvanceOffset?: boolean;
  } | null;
  startGuidedClaim: (payload?: {
    text?: string;
    transactionId?: string;
    presetId?: 'A' | 'B' | 'C' | 'D' | 'E';
    fileName?: string;
    expenseRequestId?: string;
    enableAdvanceOffset?: boolean;
  }) => void;
  clearPendingQuickClaim: () => void;
  submitGuidedEmployeeClaim: (draft: GuidedExpenseDraft) => {
    ok: boolean;
    reimbursement?: Reimbursement;
    event?: BusinessEvent;
    nextHandlerName?: string;
    nextStepLabel?: string;
    error?: string;
    explanation?: GuidedRuleExplanation;
  };
  escalateUncoveredExpenseToRuleOwner: (
    draft: GuidedExpenseDraft,
    explanation: GuidedRuleExplanation
  ) => RuleEscalationTicket;
  resolveRuleEscalation: (
    ticketId: string,
    decision: 'resolved_allow' | 'resolved_reject',
    reply: string
  ) => void;
}

const STORAGE_STATE_KEY = 'eemp_v12_platform_state_v1';
const STORAGE_POC_KEY = 'eemp_v12_poc_config_v1';
const STORAGE_AUTH_KEY = 'eemp_v12_auth_session_v1';

function loadPersistedAuth(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(STORAGE_AUTH_KEY) === '1';
  } catch {
    return false;
  }
}

function loadPersistedState(): PlatformState {
  if (typeof window === 'undefined' || !window.localStorage) return createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_STATE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as PlatformState;
    if (
      parsed &&
      Array.isArray(parsed.budgets) &&
      Array.isArray(parsed.policies) &&
      Array.isArray(parsed.employees) &&
      Array.isArray(parsed.integrations) &&
      Array.isArray(parsed.paymentInstruments) &&
      Array.isArray(parsed.suppliers) &&
      Array.isArray(parsed.purchaseContracts) &&
      Array.isArray(parsed.accountsPayable) &&
      Array.isArray(parsed.saasSubscriptions)
    ) {
      const personalBan = INITIAL_POLICIES.find((p) => p.id === 'pol-13');
      const localTransPolicy = INITIAL_POLICIES.find((p) => p.id === 'pol-04');
      let hydratedPolicies = parsed.policies;
      if (personalBan && !hydratedPolicies.some((p) => p.id === 'pol-13' || p.code === 'RULE-PERSONAL-BAN')) {
        hydratedPolicies = [...hydratedPolicies, deepCloneState(personalBan)];
      }
      if (localTransPolicy) {
        hydratedPolicies = hydratedPolicies.map((p) =>
          p.id === 'pol-04' && p.version === 'v1.1' && p.limitAmount === 150
            ? deepCloneState(localTransPolicy)
            : p
        );
      }
      const validGovModes: EnterpriseGovernanceMode[] = ['agile_private', 'strict_soe', 'global_mnc'];
      const hydratedGovMode: EnterpriseGovernanceMode = validGovModes.includes(
        parsed.enterpriseGovernanceMode
      )
        ? parsed.enterpriseGovernanceMode
        : 'agile_private';
      const hydratedUiMode: EmployeeUiMode =
        parsed.employeeUiMode === 'pro' ? 'pro' : 'minimal';
      const hydratedReimbursements = Array.isArray(parsed.reimbursements)
        ? parsed.reimbursements.map((r) => {
            const coPay =
              typeof r.employeeCoPayAmount === 'number'
                ? round2(Math.max(0, Math.min(r.totalAmount, r.employeeCoPayAmount)))
                : 0;
            const reimbAmt =
              typeof r.reimbursableAmount === 'number'
                ? round2(Math.max(0, Math.min(r.totalAmount, r.reimbursableAmount)))
                : round2(r.totalAmount - coPay);
            return {
              ...r,
              employeeCoPayAmount: coPay,
              reimbursableAmount: reimbAmt,
            };
          })
        : createInitialState().reimbursements;
      return {
        ...parsed,
        reimbursements: hydratedReimbursements,
        enterpriseGovernanceMode: hydratedGovMode,
        employeeUiMode: hydratedUiMode,
        policies: hydratedPolicies,
        ruleEscalations: Array.isArray(parsed.ruleEscalations) ? parsed.ruleEscalations : [],
      };
    }
  } catch {
    // 损坏或版本不兼容时自动回退干净初始态
  }
  return createInitialState();
}

function loadPersistedPocConfig(): PocConfig | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_POC_KEY);
    return raw ? (JSON.parse(raw) as PocConfig) : null;
  } catch {
    return null;
  }
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export const PlatformProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PlatformState>(() => loadPersistedState());
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => loadPersistedAuth());
  const [sessionRevision, setSessionRevision] = useState<number>(1);
  const [activePocConfig, setActivePocConfig] = useState<PocConfig | null>(() =>
    loadPersistedPocConfig()
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [traceBusinessEventId, setTraceBusinessEventId] = useState<string | null>(null);
  const [focusedPolicyId, setFocusedPolicyId] = useState<string | null>(null);
  const [pendingQuickClaim, setPendingQuickClaim] = useState<
    PlatformContextValue['pendingQuickClaim']
  >(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(state));
    } catch {
      // 忽略浏览器存储配额异常
    }
  }, [state]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      if (isAuthenticated) {
        window.localStorage.setItem(STORAGE_AUTH_KEY, '1');
      } else {
        window.localStorage.removeItem(STORAGE_AUTH_KEY);
      }
    } catch {
      // ignore
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      if (activePocConfig) {
        window.localStorage.setItem(STORAGE_POC_KEY, JSON.stringify(activePocConfig));
      } else {
        window.localStorage.removeItem(STORAGE_POC_KEY);
      }
    } catch {
      // ignore
    }
  }, [activePocConfig]);

  const requireRole = (allowed: UserRole[], actionLabel: string): boolean => {
    if (allowed.includes(state.currentRole)) return true;
    pushToast(
      `权限拦截：当前角色无权执行「${actionLabel}」`,
      `该操作仅允许 ${allowed.join(' / ')} 角色执行，请切换对应身份后再试`,
      'danger'
    );
    return false;
  };

  // P0-C: 跨四种支出模式（员工报销 / 企业卡 / 供应商 AP / SaaS）的全局发票号查重
  const findGlobalDuplicateInvoice = (
    invoices: Invoice[],
    invoiceNumber: string,
    excludeInvoiceId?: string
  ): Invoice | undefined => {
    const normalized = invoiceNumber.trim().toLowerCase();
    if (!normalized) return undefined;
    return invoices.find(
      (inv) =>
        inv.id !== excludeInvoiceId &&
        inv.invoiceNumber.trim().toLowerCase() === normalized &&
        !['voided', 'red_flushed', 'quarantined'].includes(inv.verificationStatus)
    );
  };

  // P1-B: 判断混合业务事件下全部关联支出是否均已结清/归档，防止单一模式入账提前关闭混合事件
  const shouldMarkEventSettled = (
    prev: PlatformState,
    eventId: string,
    overrides?: { settledTxnId?: string; settledApId?: string; settledReimbId?: string }
  ): boolean => {
    const hasOpenReimb = prev.reimbursements.some(
      (r) =>
        r.businessEventId === eventId &&
        r.id !== overrides?.settledReimbId &&
        !['paid', 'archived', 'rejected', 'withdrawn'].includes(r.status)
    );
    const hasOpenCard = prev.transactions.some(
      (t) =>
        t.businessEventId === eventId &&
        t.spendMode === 'corporate_card' &&
        t.id !== overrides?.settledTxnId &&
        t.transactionKind !== 'refund' &&
        t.transactionKind !== 'partial_refund' &&
        !t.isVoided &&
        !['accounted', 'archived', 'refunded', 'voided'].includes(t.cardSettlementStatus || '')
    );
    const hasOpenAp = prev.accountsPayable.some(
      (a) =>
        a.businessEventId === eventId &&
        a.id !== overrides?.settledApId &&
        a.status !== 'paid' &&
        a.status !== 'archived'
    );
    const hasOpenContract = prev.purchaseContracts.some(
      (c) =>
        c.businessEventId === eventId &&
        c.status === 'pending_approval'
    );
    const hasOpenSaas = prev.saasSubscriptions.some(
      (s) =>
        s.businessEventId === eventId &&
        s.status === 'pending_approval'
    );
    return !hasOpenReimb && !hasOpenCard && !hasOpenAp && !hasOpenContract && !hasOpenSaas;
  };

  // P1-B: 判断共享事件下是否仍有其他有效支出，防止单一合同/SaaS 审批拒绝误作废共享事件
  const hasOtherActiveSpendOnEvent = (
    prev: PlatformState,
    eventId: string,
    exclude?: { contractId?: string; saasId?: string }
  ): boolean => {
    const hasReq = prev.expenseRequests.some(
      (r) => r.businessEventId === eventId && !['rejected', 'cancelled'].includes(r.status)
    );
    const hasReimb = prev.reimbursements.some(
      (r) => r.businessEventId === eventId && !['rejected', 'withdrawn'].includes(r.status)
    );
    const hasCard = prev.transactions.some(
      (t) =>
        t.businessEventId === eventId &&
        t.spendMode === 'corporate_card' &&
        !t.isVoided &&
        t.cardSettlementStatus !== 'voided'
    );
    const hasAp = prev.accountsPayable.some((a) => a.businessEventId === eventId);
    const hasCtr = prev.purchaseContracts.some(
      (c) =>
        c.businessEventId === eventId &&
        c.id !== exclude?.contractId &&
        !['cancelled', 'terminated'].includes(c.status)
    );
    const hasSaas = prev.saasSubscriptions.some(
      (s) =>
        s.businessEventId === eventId &&
        s.id !== exclude?.saasId &&
        !['cancelled', 'terminated'].includes(s.status)
    );
    return hasReq || hasReimb || hasCard || hasAp || hasCtr || hasSaas;
  };

  const pushToast = (
    title: string,
    description?: string,
    tone: ToastMessage['tone'] = 'info'
  ) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const appendAudit = (
    prev: PlatformState,
    module: string,
    action: string,
    targetCode: string,
    detail: string
  ): AuditLog[] => {
    const actor = prev.employees.find((e) => e.id === prev.currentUserId);
    const entry: AuditLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp: nowStamp(),
      actorId: prev.currentUserId,
      actorName: actor?.name || '系统用户',
      actorRole: prev.currentRole,
      module,
      action,
      targetCode,
      detail,
    };
    return [entry, ...prev.auditLogs];
  };

  const switchRole = (role: UserRole, keepPage = false) => {
    const matched =
      state.employees.find((e) => e.id === ROLE_DEFAULT_USER[role]) ||
      state.employees.find((e) => e.role === role) ||
      state.employees[0];
    setState((prev) => {
      const matchedUser =
        prev.employees.find((e) => e.id === ROLE_DEFAULT_USER[role]) ||
        prev.employees.find((e) => e.role === role) ||
        prev.employees[0];
      return {
        ...prev,
        currentRole: role,
        currentUserId: matchedUser?.id || ROLE_DEFAULT_USER[role],
        activePage: keepPage ? prev.activePage : ROLE_DEFAULT_PAGE[role],
      };
    });
    pushToast(
      '已切换工作台角色',
      matched ? `${matched.name} · ${matched.title}（${state.enterpriseName}）` : role,
      'info'
    );
  };

  const login: PlatformContextValue['login'] = (account, password) => {
    const cleanAccount = account.trim().toLowerCase();
    const cleanPassword = password.trim();
    if (!cleanAccount) {
      return { ok: false, error: '请输入企业邮箱、工号或员工姓名' };
    }
    if (!cleanPassword) {
      return { ok: false, error: '请输入登录密码' };
    }
    const matched = state.employees.find(
      (e) =>
        e.email.toLowerCase() === cleanAccount ||
        e.empNo.toLowerCase() === cleanAccount ||
        e.name.toLowerCase() === cleanAccount
    );
    if (!matched) {
      return {
        ok: false,
        error: '未找到匹配的员工账号，请检查邮箱/工号，或使用下方快捷体验角色登录',
      };
    }

    setState((prev) => {
      const nextState: PlatformState = {
        ...prev,
        currentRole: matched.role,
        currentUserId: matched.id,
        activePage: ROLE_DEFAULT_PAGE[matched.role],
      };
      return {
        ...nextState,
        auditLogs: appendAudit(
          nextState,
          '身份认证',
          '用户登录系统',
          matched.empNo,
          `${matched.name}（${matched.email}）登录进入工作台`
        ),
      };
    });
    setIsAuthenticated(true);
    pushToast('登录成功', `欢迎回来，${matched.name}（${matched.title}）`, 'success');
    return { ok: true };
  };

  const loginAsRole: PlatformContextValue['loginAsRole'] = (role) => {
    const matched =
      state.employees.find((e) => e.id === ROLE_DEFAULT_USER[role]) ||
      state.employees.find((e) => e.role === role) ||
      state.employees[0];
    setState((prev) => {
      const matchedUser =
        prev.employees.find((e) => e.id === ROLE_DEFAULT_USER[role]) ||
        prev.employees.find((e) => e.role === role) ||
        prev.employees[0];
      const nextState: PlatformState = {
        ...prev,
        currentRole: role,
        currentUserId: matchedUser?.id || ROLE_DEFAULT_USER[role],
        activePage: ROLE_DEFAULT_PAGE[role],
      };
      return {
        ...nextState,
        auditLogs: appendAudit(
          nextState,
          '身份认证',
          '快捷角色登录',
          matchedUser?.empNo || role,
          `${matchedUser?.name || role} 通过快捷入口登录工作台`
        ),
      };
    });
    setIsAuthenticated(true);
    pushToast(
      '登录成功',
      matched ? `欢迎回来，${matched.name}（${matched.title}）` : `已进入 ${role} 工作台`,
      'success'
    );
  };

  const logout: PlatformContextValue['logout'] = () => {
    const currentUser = state.employees.find((e) => e.id === state.currentUserId);
    setTraceBusinessEventId(null);
    setFocusedPolicyId(null);
    setState((prev) => ({
      ...prev,
      auditLogs: appendAudit(
        prev,
        '身份认证',
        '用户退出登录',
        currentUser?.empNo || prev.currentUserId,
        `${currentUser?.name || '当前用户'} 安全退出登录`
      ),
    }));
    setIsAuthenticated(false);
    pushToast('已退出登录', '业务数据已保留，您可随时重新登录', 'info');
  };

  const setActivePage = (page: PageId) => {
    setState((prev) => ({ ...prev, activePage: page }));
  };

  const setEmployeeUiMode: PlatformContextValue['setEmployeeUiMode'] = (mode) => {
    const proOnlyPages: PageId[] = [
      'emp-events',
      'emp-requests',
      'emp-transactions',
      'emp-reimbursements',
      'emp-advances',
      'emp-todos',
      'emp-invoices',
      'emp-ai',
    ];
    setState((prev) => ({
      ...prev,
      employeeUiMode: mode,
      activePage:
        mode === 'minimal' &&
        prev.currentRole === 'employee' &&
        proOnlyPages.includes(prev.activePage)
          ? 'emp-home'
          : prev.activePage,
    }));
    pushToast(
      mode === 'pro' ? '已切换至员工专业工作台' : '已切换至员工极简模式',
      mode === 'pro'
        ? '已解锁业务事件、事前申请、垫付与备用金、电子凭证中心等完整能力，数据与极简模式实时互通'
        : '已回到极简任务首页，复杂功能可在「我要报销 → 更多设置」中随时按需展开',
      'info'
    );
  };

  const setEnterpriseGovernanceMode: PlatformContextValue['setEnterpriseGovernanceMode'] = (mode) => {
    const profile = getGovernanceProfile(mode);
    setState((prev) => ({
      ...prev,
      enterpriseGovernanceMode: mode,
      auditLogs: appendAudit(
        prev,
        '企业治理模式',
        '切换企业治理模式',
        mode,
        `已切换企业治理模式为「${profile.name}」：${profile.tagline}`
      ),
    }));
    pushToast(
      `已切换至「${profile.name}」`,
      profile.tagline,
      'info'
    );
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const resetDemoData = () => {
    setActivePocConfig(null);
    setTraceBusinessEventId(null);
    setFocusedPolicyId(null);
    setState(createInitialState());
    setSessionRevision((r) => r + 1);
    pushToast(
      '已重置默认演示平台数据',
      '预算台账、审批记录、发票、报销、凭证、付款与电子档案均已完全恢复初始快照',
      'info'
    );
  };

  const loadDemoScenario = (scenarioId: DemoScenarioId) => {
    setActivePocConfig(null);
    setTraceBusinessEventId(null);
    setFocusedPolicyId(null);
    const next = buildDemoScenarioState(scenarioId, createInitialState);
    setState(next);
    setSessionRevision((r) => r + 1);
    const def = DEMO_SCENARIOS.find((d) => d.id === scenarioId);
    pushToast(
      `已加载隔离演示场景：${def?.code} ${def?.title || ''}`,
      '已从独立深拷贝快照初始化全部业务对象，与其它场景完全隔离',
      'success'
    );
  };

  const resetActiveScenario = () => {
    if (state.activeDemoScenarioId) {
      loadDemoScenario(state.activeDemoScenarioId);
    } else if (activePocConfig) {
      setTraceBusinessEventId(null);
      setFocusedPolicyId(null);
      setState(deepCloneState(buildStateFromPocConfig(deepCloneState(activePocConfig))));
      setSessionRevision((r) => r + 1);
      pushToast(`已重置 POC 企业「${activePocConfig.enterpriseName}」数据`, undefined, 'info');
    } else {
      resetDemoData();
    }
  };

  const applyPocConfig = (config: PocConfig) => {
    const cleanConfig = deepCloneState(config);
    setActivePocConfig(cleanConfig);
    setTraceBusinessEventId(null);
    setFocusedPolicyId(null);
    const next = deepCloneState(buildStateFromPocConfig(cleanConfig));
    setState(next);
    setSessionRevision((r) => r + 1);
    const govProfile = getGovernanceProfile(next.enterpriseGovernanceMode);
    pushToast(
      `已激活 POC 定制企业：${cleanConfig.enterpriseName}`,
      `已同步启用「${govProfile.shortLabel}」，组织、预算、费用标准与审批流已全部切换至该企业隔离环境`,
      'success'
    );
  };

  // Scenario 1: 提交费用申请
  const submitExpenseRequestFromPlan: PlatformContextValue['submitExpenseRequestFromPlan'] = (
    plan,
    overrides
  ) => {
    const ts = nowStamp();
    const seq = String(state.expenseRequests.length + 1).padStart(3, '0');
    const eventId = `evt-${Date.now()}`;
    const reqId = `req-${Date.now()}`;
    const resId = `res-${Date.now()}`;
    const eventCode = `EVT-202611-${seq}`;
    const reqCode = `REQ-202611-${seq}`;

    const breakdown = overrides?.breakdown ?? plan.breakdown;
    const totalEstimatedAmount = breakdown.reduce((s, b) => s + b.amount, 0);
    const startDate = overrides?.startDate ?? plan.startDate;
    const endDate = overrides?.endDate ?? plan.endDate;
    const days = Math.max(
      1,
      Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1
    );

    const finalCity = overrides?.destinationCity ?? plan.destinationCity;
    const liveBudget = state.budgets.find((b) => b.id === plan.budget.id) || plan.budget;
    const liveBudgetAvailable =
      liveBudget.totalAmount - liveBudget.reservedAmount - liveBudget.usedAmount;
    const liveIsOverBudget = totalEstimatedAmount > liveBudgetAvailable;

    // 按最终修改后的城市、出发日期与预算重算适用规则及多级审批路径
    const liveStd = getApplicableTravelStandard(
      state.policies,
      finalCity,
      plan.applicant.jobLevel,
      plan.applicant.legalEntityId,
      startDate
    );
    const liveApprovalPath = computeRequestApprovalPath({
      applicant: plan.applicant,
      employees: state.employees,
      totalAmount: totalEstimatedAmount,
      isOverBudget: liveIsOverBudget,
      pocApprovalConfig: state.pocApprovalConfig,
    });

    const newEvent: BusinessEvent = {
      id: eventId,
      code: eventCode,
      title: overrides?.title ?? plan.title,
      type: plan.eventType,
      purpose: overrides?.purpose ?? plan.purpose,
      ownerId: plan.applicant.id,
      departmentId: plan.applicant.departmentId,
      legalEntityId: plan.applicant.legalEntityId,
      projectId: overrides?.projectId ?? plan.suggestedProjectId,
      customerName: overrides?.customerName ?? plan.suggestedCustomer,
      destinationCity: finalCity,
      startDate,
      endDate,
      days,
      status: 'pending_approval',
      createdAt: ts,
      hasGeneratedExpenses: false,
    };

    const newReq: ExpenseRequest = {
      id: reqId,
      code: reqCode,
      businessEventId: eventId,
      applicantId: plan.applicant.id,
      departmentId: plan.applicant.departmentId,
      legalEntityId: plan.applicant.legalEntityId,
      projectId: overrides?.projectId ?? plan.suggestedProjectId,
      title: overrides?.title ?? plan.title,
      purpose: overrides?.purpose ?? plan.purpose,
      destinationCity: finalCity,
      startDate,
      endDate,
      days,
      estimatedBreakdown: breakdown,
      totalEstimatedAmount,
      appliedPolicyIds: liveStd.matchedPolicyIds,
      policySnapshot: createPolicySnapshot(state.policies, startDate || ts.slice(0, 10), ts),
      plannedApprovalPath: liveApprovalPath,
      budgetId: liveBudget.id,
      budgetReservationId: resId,
      status: 'pending_approval',
      createdByAI: true,
      aiRawPrompt: plan.rawPrompt,
      createdAt: ts,
      updatedAt: ts,
    };

    const newReservation: BudgetReservation = {
      id: resId,
      budgetId: liveBudget.id,
      expenseRequestId: reqId,
      businessEventId: eventId,
      reservedAmount: totalEstimatedAmount,
      settledAmount: 0,
      releasedAmount: 0,
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
    };

    const firstStep = liveApprovalPath[0];
    const totalStepCount = liveApprovalPath.length;
    const newApproval: Approval = {
      id: `apr-${Date.now()}`,
      targetType: 'expense_request',
      targetId: reqId,
      targetCode: reqCode,
      targetTitle: newReq.title,
      applicantId: plan.applicant.id,
      approverId: firstStep?.approverId || 'emp-02',
      stepName:
        totalStepCount > 1
          ? `${firstStep?.stepName || '部门总监审批'} (1/${totalStepCount})`
          : firstStep?.stepName || '部门总监审批',
      stepOrder: 1,
      status: 'pending',
      dueAt: '2026-11-26 18:00',
      createdAt: ts,
    };

    setState((prev) => ({
      ...prev,
      businessEvents: [newEvent, ...prev.businessEvents],
      expenseRequests: [newReq, ...prev.expenseRequests],
      budgetReservations: [newReservation, ...prev.budgetReservations],
      budgets: prev.budgets.map((b) =>
        b.id === liveBudget.id
          ? {
              ...b,
              reservedAmount: b.reservedAmount + totalEstimatedAmount,
              ledger: [
                {
                  id: `bl-${Date.now()}`,
                  timestamp: ts,
                  action: 'reserve',
                  amount: totalEstimatedAmount,
                  refCode: reqCode,
                  note: `${plan.applicant.name} 提交事前申请《${newReq.title}》，实时占用预算`,
                  operatorName: plan.applicant.name,
                },
                ...b.ledger,
              ],
            }
          : b
      ),
      approvals: [newApproval, ...prev.approvals],
      notifications: [
        {
          id: `ntf-${Date.now()}`,
          title: `新待办审批：${newReq.title}`,
          description: `${plan.applicant.name} 提交了 ¥${totalEstimatedAmount.toLocaleString()} 的事前申请（共 ${totalStepCount} 级审批），预算已预占用。`,
          targetPage: 'mgr-approvals',
          targetRole: 'manager',
          createdAt: '刚刚',
          read: false,
          severity: liveIsOverBudget ? 'urgent' : 'info',
        },
        ...prev.notifications,
      ],
      auditLogs: appendAudit(
        prev,
        '费用申请',
        '发起事前出差申请并占用预算',
        reqCode,
        `生成业务事件 ${eventCode}，预占预算 ¥${totalEstimatedAmount.toLocaleString()}，共 ${totalStepCount} 级审批，首节点路由至 ${firstStep?.approverName || '陈志远'}`
      ),
    }));

    pushToast(
      `申请 ${reqCode} 已提交审批`,
      `已自动生成业务事件 ${eventCode} 并预占预算 ¥${totalEstimatedAmount.toLocaleString()}（共 ${totalStepCount} 级审批），可切换至“管理者”审批`,
      'success'
    );
    return { request: newReq, event: newEvent };
  };

  // 取消申请 -> 释放预算占用
  const cancelExpenseRequest = (requestId: string, reason: string) => {
    const req = state.expenseRequests.find((r) => r.id === requestId);
    if (!req || req.status === 'cancelled') return;
    const ts = nowStamp();

    setState((prev) => {
      const res = prev.budgetReservations.find((r) => r.id === req.budgetReservationId);
      const releaseAmt =
        res && (res.status === 'active' || res.status === 'partially_settled')
          ? Math.max(0, res.reservedAmount - res.settledAmount - res.releasedAmount)
          : 0;

      return {
        ...prev,
        expenseRequests: prev.expenseRequests.map((r) =>
          r.id === requestId ? { ...r, status: 'cancelled', updatedAt: ts } : r
        ),
        businessEvents: prev.businessEvents.map((e) =>
          e.id === req.businessEventId ? { ...e, status: 'cancelled' } : e
        ),
        budgetReservations: prev.budgetReservations.map((r) =>
          r.id === req.budgetReservationId
            ? {
                ...r,
                status: 'cancelled',
                releasedAmount: r.releasedAmount + releaseAmt,
                updatedAt: ts,
              }
            : r
        ),
        budgets:
          releaseAmt > 0
            ? prev.budgets.map((b) =>
                b.id === req.budgetId
                  ? {
                      ...b,
                      reservedAmount: Math.max(0, b.reservedAmount - releaseAmt),
                      ledger: [
                        {
                          id: `bl-${Date.now()}`,
                          timestamp: ts,
                          action: 'release_cancel',
                          amount: -releaseAmt,
                          refCode: req.code,
                          note: `申请取消（${reason}），全额释放预算占用 ¥${releaseAmt.toLocaleString()}`,
                          operatorName: prev.employees.find((e) => e.id === prev.currentUserId)?.name || '申请人',
                        },
                        ...b.ledger,
                      ],
                    }
                  : b
              )
            : prev.budgets,
        approvals: prev.approvals.map((a) =>
          a.targetId === requestId && a.status === 'pending'
            ? { ...a, status: 'rejected', comment: `申请人主动撤回取消：${reason}`, decidedAt: ts }
            : a
        ),
        auditLogs: appendAudit(
          prev,
          '预算与申请',
          '取消费用申请并释放预算',
          req.code,
          `释放预占预算 ¥${releaseAmt.toLocaleString()}，原因：${reason}`
        ),
      };
    });

    pushToast(`已取消申请 ${req.code}`, '预占用的部门预算已实时释放返还可用余额', 'info');
  };

  // Scenario 2: 模拟员工完成出差，自动生成5笔消费交易+发票+费用明细
  const simulateTripExpenses = (requestId: string) => {
    const req = state.expenseRequests.find((r) => r.id === requestId);
    if (!req) return;
    const evt = state.businessEvents.find((e) => e.id === req.businessEventId);
    if (!evt) return;
    if (evt.hasGeneratedExpenses) {
      pushToast('该业务事件已同步行程消费', '请直接前往“我的消费”或“我的报销”查看明细', 'warning');
      return;
    }

    const ts = nowStamp();
    const uid = `${Date.now()}${Math.floor(10 + Math.random() * 89)}`;
    const city = req.destinationCity || '北京';
    const nights = Math.max(1, req.days - 1);
    const isStandardDemoA = req.id === 'req-demo-a';
    const hotelPricePerNight = isStandardDemoA ? 580 : city === '北京' ? 680 : 640; // 场景A严格合规(¥580≤¥600)；常规演示略超标展示例外审批
    const hotelTotal = hotelPricePerNight * nights;
    const flightAmount = isStandardDemoA ? 1650 : 2980;
    const localAmount = isStandardDemoA ? 300 : req.days * 135;
    const mealAmount = isStandardDemoA ? 390 : req.days * 125;
    const hospAmount = 1480;

    const invFlight: Invoice = {
      id: `inv-sim-f-${uid}`,
      invoiceCode: `261120${String(uid).slice(-6)}`,
      invoiceNumber: `81${String(uid).slice(-6)}`,
      type: 'flight_itinerary',
      typeLabel: '航空运输电子客票行程单',
      sellerName: '中国国际航空股份有限公司',
      sellerTaxId: '911100007109329642',
      buyerName: '上海云枢科技集团有限公司',
      issueDate: req.startDate,
      amount: Number((flightAmount / 1.09).toFixed(2)),
      taxAmount: Number((flightAmount - flightAmount / 1.09).toFixed(2)),
      totalAmount: flightAmount,
      ownerId: req.applicantId,
      linkedExpenseItemId: `item-sim-f-${uid}`,
      linkedTransactionId: `txn-sim-f-${uid}`,
      ocrConfidence: 0.99,
      verificationStatus: 'verified',
      fileName: `CA1502_${city}往返行程单.pdf`,
      uploadedAt: ts,
    };

    const invHotel: Invoice = {
      id: `inv-sim-h-${uid}`,
      invoiceCode: `261121${String(uid).slice(-6)}`,
      invoiceNumber: `72${String(uid).slice(-6)}`,
      type: 'vat_electronic',
      typeLabel: '增值税电子专用发票',
      sellerName: `${city}国贸中心商务酒店有限公司`,
      sellerTaxId: '91110105789102938M',
      buyerName: '上海云枢科技集团有限公司',
      issueDate: req.endDate,
      amount: Number((hotelTotal / 1.06).toFixed(2)),
      taxAmount: Number((hotelTotal - hotelTotal / 1.06).toFixed(2)),
      totalAmount: hotelTotal,
      ownerId: req.applicantId,
      linkedExpenseItemId: `item-sim-h-${uid}`,
      linkedTransactionId: `txn-sim-h-${uid}`,
      ocrConfidence: 0.98,
      verificationStatus: 'verified',
      fileName: `${city}国贸酒店_${nights}晚住宿专票.pdf`,
      uploadedAt: ts,
    };

    const invLocal: Invoice = {
      id: `inv-sim-l-${uid}`,
      invoiceCode: `261122${String(uid).slice(-6)}`,
      invoiceNumber: `63${String(uid).slice(-6)}`,
      type: 'vat_electronic',
      typeLabel: '数电普通发票',
      sellerName: '滴滴出行科技有限公司',
      sellerTaxId: '91110108306694127P',
      buyerName: '上海云枢科技集团有限公司',
      issueDate: req.endDate,
      amount: Number((localAmount / 1.03).toFixed(2)),
      taxAmount: Number((localAmount - localAmount / 1.03).toFixed(2)),
      totalAmount: localAmount,
      ownerId: req.applicantId,
      linkedExpenseItemId: `item-sim-l-${uid}`,
      linkedTransactionId: `txn-sim-l-${uid}`,
      ocrConfidence: 0.99,
      verificationStatus: 'verified',
      fileName: `${city}出差滴滴企业版发票.pdf`,
      uploadedAt: ts,
    };

    const newTransactions: Transaction[] = [
      {
        id: `txn-sim-f-${uid}`,
        code: `TXN-${String(uid).slice(-4)}-1`,
        employeeId: req.applicantId,
        source: 'travel_platform',
        sourceLabel: '企业商旅直连',
        merchant: `中国国航 上海-${city} 往返机票`,
        city,
        amount: flightAmount,
        currency: 'CNY',
        transactedAt: `${req.startDate} 08:30`,
        suggestedCategoryId: 'cat-flight',
        businessEventId: evt.id,
        invoiceId: invFlight.id,
        expenseItemId: `item-sim-f-${uid}`,
        matchStatus: 'matched',
      },
      {
        id: `txn-sim-h-${uid}`,
        code: `TXN-${String(uid).slice(-4)}-2`,
        employeeId: req.applicantId,
        source: 'travel_platform',
        sourceLabel: '企业商旅直连',
        merchant: `${city}国贸中心商务酒店（${nights}晚）`,
        city,
        amount: hotelTotal,
        currency: 'CNY',
        transactedAt: `${req.endDate} 11:20`,
        suggestedCategoryId: 'cat-hotel',
        businessEventId: evt.id,
        invoiceId: invHotel.id,
        expenseItemId: `item-sim-h-${uid}`,
        matchStatus: 'matched',
      },
      {
        id: `txn-sim-l-${uid}`,
        code: `TXN-${String(uid).slice(-4)}-3`,
        employeeId: req.applicantId,
        source: 'didi_enterprise',
        sourceLabel: '滴滴企业版',
        merchant: `${city}机场及拜访客户市内行程`,
        city,
        amount: localAmount,
        currency: 'CNY',
        transactedAt: `${req.endDate} 17:40`,
        suggestedCategoryId: 'cat-local-trans',
        businessEventId: evt.id,
        invoiceId: invLocal.id,
        expenseItemId: `item-sim-l-${uid}`,
        matchStatus: 'matched',
      },
      {
        id: `txn-sim-m-${uid}`,
        code: `TXN-${String(uid).slice(-4)}-4`,
        employeeId: req.applicantId,
        source: 'personal_pay',
        sourceLabel: '个人垫付',
        merchant: `${city}出差个人工作餐（${req.days}天）`,
        city,
        amount: mealAmount,
        currency: 'CNY',
        transactedAt: `${req.endDate} 12:15`,
        suggestedCategoryId: 'cat-meal',
        businessEventId: evt.id,
        expenseItemId: `item-sim-m-${uid}`,
        matchStatus: 'matched',
      },
      {
        id: `txn-sim-c-${uid}`,
        code: `TXN-${String(uid).slice(-4)}-5`,
        employeeId: req.applicantId,
        source: 'corporate_card',
        sourceLabel: '企业商务卡',
        merchant: `${city}四季民福商务宴请（客户招待）`,
        city,
        amount: hospAmount,
        currency: 'CNY',
        transactedAt: `${req.startDate} 20:30`,
        suggestedCategoryId: 'cat-hospitality',
        businessEventId: evt.id,
        expenseItemId: `item-sim-c-${uid}`,
        matchStatus: 'pending_invoice',
      },
    ];

    const newItems: ExpenseItem[] = [
      {
        id: `item-sim-f-${uid}`,
        code: `EXP-${String(uid).slice(-4)}-1`,
        businessEventId: evt.id,
        expenseRequestId: req.id,
        transactionId: newTransactions[0].id,
        invoiceId: invFlight.id,
        employeeId: req.applicantId,
        departmentId: req.departmentId,
        projectId: req.projectId,
        categoryId: 'cat-flight',
        merchant: newTransactions[0].merchant,
        city,
        incurredDate: req.startDate,
        amount: flightAmount,
        taxAmount: invFlight.taxAmount,
        quantity: 2,
        unitLabel: '次',
        businessNote: `${evt.title} 往返经济舱机票`,
        budgetId: req.budgetId,
        status: 'ready',
      },
      {
        id: `item-sim-h-${uid}`,
        code: `EXP-${String(uid).slice(-4)}-2`,
        businessEventId: evt.id,
        expenseRequestId: req.id,
        transactionId: newTransactions[1].id,
        invoiceId: invHotel.id,
        employeeId: req.applicantId,
        departmentId: req.departmentId,
        projectId: req.projectId,
        categoryId: 'cat-hotel',
        merchant: newTransactions[1].merchant,
        city,
        incurredDate: req.endDate,
        amount: hotelTotal,
        taxAmount: invHotel.taxAmount,
        quantity: nights,
        unitLabel: '晚',
        businessNote: `${city}出差协议酒店满房，改订邻近客户商务酒店（¥${hotelPricePerNight}/晚）`,
        budgetId: req.budgetId,
        status: 'ready',
      },
      {
        id: `item-sim-l-${uid}`,
        code: `EXP-${String(uid).slice(-4)}-3`,
        businessEventId: evt.id,
        expenseRequestId: req.id,
        transactionId: newTransactions[2].id,
        invoiceId: invLocal.id,
        employeeId: req.applicantId,
        departmentId: req.departmentId,
        projectId: req.projectId,
        categoryId: 'cat-local-trans',
        merchant: newTransactions[2].merchant,
        city,
        incurredDate: req.endDate,
        amount: localAmount,
        taxAmount: invLocal.taxAmount,
        quantity: req.days,
        unitLabel: '天',
        businessNote: `机场接驳及客户拜访往返市内交通`,
        budgetId: req.budgetId,
        status: 'ready',
      },
      {
        id: `item-sim-m-${uid}`,
        code: `EXP-${String(uid).slice(-4)}-4`,
        businessEventId: evt.id,
        expenseRequestId: req.id,
        transactionId: newTransactions[3].id,
        employeeId: req.applicantId,
        departmentId: req.departmentId,
        projectId: req.projectId,
        categoryId: 'cat-meal',
        merchant: newTransactions[3].merchant,
        city,
        incurredDate: req.endDate,
        amount: mealAmount,
        taxAmount: 0,
        quantity: req.days,
        unitLabel: '天',
        businessNote: `${city}出差个人餐饮补贴（¥125/天）`,
        budgetId: req.budgetId,
        status: 'ready',
      },
      {
        id: `item-sim-c-${uid}`,
        code: `EXP-${String(uid).slice(-4)}-5`,
        businessEventId: evt.id,
        expenseRequestId: req.id,
        transactionId: newTransactions[4].id,
        employeeId: req.applicantId,
        departmentId: req.departmentId,
        projectId: req.projectId,
        categoryId: 'cat-hospitality',
        merchant: newTransactions[4].merchant,
        city,
        incurredDate: req.startDate,
        amount: hospAmount,
        taxAmount: 0,
        quantity: 5,
        unitLabel: '人',
        businessNote: `拜访客户商务晚餐（待补充电子发票与客户招待名单）`,
        guestNames: '',
        guestCount: 5,
        budgetId: req.budgetId,
        needsSupplement: true,
        supplementReason: '待上传餐饮数电票及填写客户招待名单',
        status: 'ready',
      },
    ];

    const finalTransactions = isStandardDemoA ? newTransactions.slice(0, 4) : newTransactions;
    const finalItems = isStandardDemoA ? newItems.slice(0, 4) : newItems;
    const totalGenerated = finalItems.reduce((s, it) => s + it.amount, 0);

    setState((prev) => {
      // 双重幂等保护：防止快速重复点击造成同一业务事件生成重复发票/重复明细
      const currentEvt = prev.businessEvents.find((e) => e.id === evt.id);
      if (!currentEvt || currentEvt.hasGeneratedExpenses) return prev;
      return {
        ...prev,
        businessEvents: prev.businessEvents.map((e) =>
          e.id === evt.id ? { ...e, status: 'completed', hasGeneratedExpenses: true } : e
        ),
        invoices: [invFlight, invHotel, invLocal, ...prev.invoices],
        transactions: [...finalTransactions, ...prev.transactions],
        expenseItems: [...finalItems, ...prev.expenseItems],
        auditLogs: appendAudit(
          prev,
          '消费同步',
          '完成出差并同步行程消费与发票',
          evt.code,
          `自动生成 ${finalItems.length} 笔消费（合计 ¥${totalGenerated.toLocaleString()}），3张电子凭证已自动关联`
        ),
      };
    });

    pushToast(
      `已同步 ${finalItems.length} 笔出差消费与 3 张电子凭证`,
      isStandardDemoA
        ? `场景 A 全部明细均在标准内（合计 ¥${totalGenerated.toLocaleString()}），可一键汇总低风险报销`
        : `其中“${city}住宿(¥${hotelPricePerNight}/晚)”与“客户招待(缺发票与名单)”将在报销前自动提示检查`,
      'success'
    );
  };

  // Scenario 2: 模拟上传/OCR提取发票
  const uploadSimulatedInvoice: PlatformContextValue['uploadSimulatedInvoice'] = (
    template,
    targetExpenseItemId,
    targetBusinessEventId
  ) => {
    const ts = nowStamp();
    const invId = `inv-up-${Date.now()}`;

    // P0-C 跨支出模式全局重复发票查重（覆盖员工报销 / 企业卡 / 供应商应付 / SaaS 全部有效发票）
    const existingDup = findGlobalDuplicateInvoice(
      state.invoices,
      template.invoice.invoiceNumber
    );

    const newInvoice: Invoice = {
      ...template.invoice,
      id: invId,
      ownerId: state.currentUserId,
      linkedExpenseItemId: targetExpenseItemId,
      verificationStatus: existingDup ? 'duplicate' : 'verified',
      duplicateOfInvoiceId: existingDup?.id,
      uploadedAt: ts,
    };

    setState((prev) => {
      let nextItems = prev.expenseItems;
      let nextTransactions = prev.transactions;

      if (targetExpenseItemId) {
        nextItems = prev.expenseItems.map((item) =>
          item.id === targetExpenseItemId
            ? {
                ...item,
                invoiceId: invId,
                taxAmount: newInvoice.taxAmount,
                needsSupplement: item.categoryId === 'cat-hospitality' ? !item.guestNames : false,
              }
            : item
        );
        const targetItem = prev.expenseItems.find((i) => i.id === targetExpenseItemId);
        if (targetItem?.transactionId) {
          nextTransactions = prev.transactions.map((t) =>
            t.id === targetItem.transactionId
              ? { ...t, invoiceId: invId, matchStatus: 'matched' }
              : t
          );
        }
      } else {
        // 如果未指定已有明细，自动创建一条新费用明细
        const emp = prev.employees.find((e) => e.id === prev.currentUserId) || prev.employees[0];
        const evt = targetBusinessEventId
          ? prev.businessEvents.find((e) => e.id === targetBusinessEventId)
          : undefined;
        const deptBudget = prev.budgets.find(
          (b) => b.dimension === 'department' && b.departmentId === emp.departmentId
        );
        const newItemId = `item-inv-${Date.now()}`;
        newInvoice.linkedExpenseItemId = newItemId;
        const createdItem: ExpenseItem = {
          id: newItemId,
          code: `EXP-OCR-${String(Date.now()).slice(-4)}`,
          businessEventId: evt?.id,
          expenseRequestId: evt
            ? prev.expenseRequests.find((r) => r.businessEventId === evt.id)?.id
            : undefined,
          invoiceId: invId,
          employeeId: emp.id,
          departmentId: emp.departmentId,
          projectId: evt?.projectId,
          categoryId: template.suggestedCategoryId,
          merchant: newInvoice.sellerName,
          city: template.city,
          incurredDate: newInvoice.issueDate,
          amount: newInvoice.totalAmount,
          taxAmount: newInvoice.taxAmount,
          quantity: template.quantity,
          unitLabel: template.unitLabel,
          businessNote: evt
            ? `由电子发票 OCR 自动识别并关联至《${evt.title}》`
            : '由电子发票 OCR 识别生成（待补充业务事件与说明）',
          budgetId: deptBudget?.id,
          needsSupplement: !evt,
          supplementReason: !evt ? '未关联业务事件，请补充关联或业务事由' : undefined,
          status: evt ? 'ready' : 'unmatched',
        };
        nextItems = [createdItem, ...prev.expenseItems];
      }

      return {
        ...prev,
        invoices: [newInvoice, ...prev.invoices],
        expenseItems: nextItems,
        transactions: nextTransactions,
        auditLogs: appendAudit(
          prev,
          '电子凭证',
          existingDup ? 'OCR识别并拦截重复发票' : 'OCR识别并导入电子发票',
          newInvoice.invoiceNumber,
          `${newInvoice.sellerName} ¥${newInvoice.totalAmount.toLocaleString()}，查重状态：${existingDup ? `与历史发票 ${existingDup.invoiceNumber} 重复` : '已验真唯一'}`
        ),
      };
    });

    if (existingDup) {
      pushToast(
        '检出重复发票告警',
        `发票号 ${newInvoice.invoiceNumber} 与历史发票重复，系统已自动标记高风险拦截`,
        'danger'
      );
    } else {
      pushToast(
        'OCR 识别与自动分类完成',
        `已识别 ${newInvoice.sellerName}（¥${newInvoice.totalAmount.toLocaleString()}）并完成发票验真与关联`,
        'success'
      );
    }

    return newInvoice;
  };

  const attachMatchedSimulatedInvoice = (expenseItemId: string): Invoice | null => {
    const item = state.expenseItems.find((i) => i.id === expenseItemId);
    if (!item) return null;
    const uid = Date.now();
    const cat = state.categories.find((c) => c.id === item.categoryId);
    const rate = cat?.taxDeductible ? cat.defaultTaxRate : 0;
    const taxAmt = rate > 0 ? Number((item.amount - item.amount / (1 + rate)).toFixed(2)) : 0;
    const netAmt = Number((item.amount - taxAmt).toFixed(2));
    const template: SimulatedOCRTemplate = {
      id: `tpl-auto-${uid}`,
      label: `${item.merchant} 数电发票`,
      description: '自动匹配当前费用明细金额与商户的电子发票',
      invoice: {
        invoiceCode: `263100${String(uid).slice(-6)}`,
        invoiceNumber: `95${String(uid).slice(-6)}`,
        type: 'vat_electronic',
        typeLabel: rate > 0 ? '增值税电子专用发票' : '数电普通发票',
        sellerName: `${item.merchant}餐饮/服务有限公司`,
        sellerTaxId: '91310115MA1K99812D',
        buyerName: '上海云枢科技集团有限公司',
        issueDate: item.incurredDate,
        amount: netAmt,
        taxAmount: taxAmt,
        totalAmount: item.amount,
        ocrConfidence: 0.99,
        verificationStatus: 'verified',
        fileName: `${item.code}_电子发票.pdf`,
      },
      suggestedCategoryId: item.categoryId,
      city: item.city,
      quantity: item.quantity,
      unitLabel: item.unitLabel,
    };
    return uploadSimulatedInvoice(template, expenseItemId);
  };

  const linkUnmatchedTransaction = (
    transactionId: string,
    businessEventId: string,
    categoryId: string,
    businessNote: string
  ) => {
    const txn = state.transactions.find((t) => t.id === transactionId);
    const evt = state.businessEvents.find((e) => e.id === businessEventId);
    if (!txn || !evt) return;

    // P0-1 防重硬隔离：企业信用卡/虚拟卡/企业支付账户交易严禁经员工侧入口转成可报销的个人明细！
    const isCorpCardTxn =
      txn.spendMode === 'corporate_card' ||
      Boolean(txn.paymentInstrumentId) ||
      txn.source === 'corporate_card' ||
      txn.source === 'virtual_card' ||
      txn.source === 'corporate_account';

    if (isCorpCardTxn) {
      confirmOrMatchCardTransaction(transactionId, businessEventId, businessNote, categoryId);
      return;
    }

    const req = state.expenseRequests.find((r) => r.businessEventId === businessEventId);
    const newItemId = `item-link-${Date.now()}`;
    const inv = state.invoices.find((i) => i.id === txn.invoiceId);

    const newItem: ExpenseItem = {
      id: newItemId,
      code: `EXP-LN-${String(Date.now()).slice(-4)}`,
      businessEventId: evt.id,
      expenseRequestId: req?.id,
      transactionId: txn.id,
      invoiceId: txn.invoiceId,
      employeeId: txn.employeeId,
      departmentId: evt.departmentId,
      projectId: evt.projectId,
      categoryId,
      merchant: txn.merchant,
      city: txn.city,
      incurredDate: txn.transactedAt.slice(0, 10),
      amount: txn.amount,
      taxAmount: inv?.taxAmount || 0,
      quantity: 1,
      unitLabel: '次',
      businessNote,
      budgetId: req?.budgetId || 'bdg-dept-sales',
      spendMode: 'personal_reimbursement',
      status: 'ready',
    };

    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        t.id === transactionId
          ? {
              ...t,
              businessEventId,
              suggestedCategoryId: categoryId,
              expenseItemId: newItemId,
              matchStatus: 'matched',
            }
          : t
      ),
      expenseItems: [newItem, ...prev.expenseItems],
      invoices: prev.invoices.map((i) =>
        i.id === txn.invoiceId ? { ...i, linkedExpenseItemId: newItemId } : i
      ),
      auditLogs: appendAudit(
        prev,
        '消费关联',
        '补全未关联消费信息',
        txn.code,
        `已关联至业务事件《${evt.title}》并生成可报销明细 ${newItem.code}`
      ),
    }));

    pushToast('已完成消费补充与业务关联', `交易 ${txn.code} 已归集至《${evt.title}》`, 'success');
  };

  // Scenario 3: 从业务事件生成报销草稿
  const createReimbursementDraftFromEvent = (businessEventId: string): Reimbursement | null => {
    const evt = state.businessEvents.find((e) => e.id === businessEventId);
    if (!evt) return null;

    const existingDraft = state.reimbursements.find(
      (r) => r.businessEventId === businessEventId && (r.status === 'draft' || r.status === 'need_info')
    );
    if (existingDraft) {
      pushToast('已打开现有报销草稿', `报销单 ${existingDraft.code}`, 'info');
      return existingDraft;
    }

    // V1.2 核心防重约束：企业卡直付（corporate_card）与供应商应付（supplier_ap）明细严禁进入员工报销打款流程
    const readyItems = state.expenseItems.filter(
      (i) =>
        i.businessEventId === businessEventId &&
        !i.reimbursementId &&
        i.spendMode !== 'corporate_card' &&
        i.spendMode !== 'supplier_ap' &&
        i.status !== 'card_pending' &&
        i.status !== 'card_accounted' &&
        i.status !== 'ap_booked'
    );
    if (readyItems.length === 0) {
      pushToast(
        '暂无可发起员工报销的个人垫付明细',
        '企业信用卡直付或供应商对公应付费用将由财务直接核算入账，不会向员工重复报销打款',
        'warning'
      );
      return null;
    }

    const req = state.expenseRequests.find((r) => r.businessEventId === businessEventId);
    const res = req
      ? state.budgetReservations.find((br) => br.id === req.budgetReservationId)
      : undefined;
    const remainingReserved =
      res && (res.status === 'active' || res.status === 'partially_settled')
        ? Math.max(0, res.reservedAmount - res.settledAmount - res.releasedAmount)
        : 0;
    const emp = state.employees.find((e) => e.id === evt.ownerId) || state.employees[0];
    const budget =
      state.budgets.find((b) => b.id === (req?.budgetId || 'bdg-dept-sales')) || state.budgets[0];

    const report = checkReimbursementCompliance({
      items: readyItems,
      employee: emp,
      budget,
      requestReservedAmount: remainingReserved,
      policies: state.policies,
      categories: state.categories,
      invoices: state.invoices,
    });

    const rbmId = `rbm-${Date.now()}`;
    const seq = String(state.reimbursements.length + 1).padStart(3, '0');
    const totalAmount = readyItems.reduce((s, i) => s + i.amount, 0);

    const draft: Reimbursement = {
      id: rbmId,
      code: `RBM-202611-${seq}`,
      title: `${evt.title} 报销单`,
      businessEventId: evt.id,
      expenseRequestId: req?.id,
      applicantId: evt.ownerId,
      departmentId: evt.departmentId,
      legalEntityId: evt.legalEntityId,
      projectId: evt.projectId,
      budgetId: budget.id,
      expenseItemIds: readyItems.map((i) => i.id),
      totalAmount,
      approvedAmount: totalAmount,
      advanceOffsetAmount: 0,
      netPayableAmount: totalAmount,
      riskLevel: report.riskLevel,
      isAutoPassedCandidate: report.isAutoPassCandidate,
      isOverBudget: report.budgetImpact.isOverBudget,
      isOverStandard: report.issues.some((i) => i.type === 'over_standard'),
      hasDuplicateInvoice: report.issues.some((i) => i.type === 'duplicate_invoice'),
      hasMissingMaterial: report.issues.some((i) => i.type === 'missing_material'),
      status: 'draft',
      submittedAt: nowStamp(),
      expectedPayDate: '2026-12-03',
      auditLogs: [],
    };

    setState((prev) => ({
      ...prev,
      reimbursements: [draft, ...prev.reimbursements],
      expenseItems: prev.expenseItems.map((i) =>
        readyItems.some((ri) => ri.id === i.id)
          ? { ...i, reimbursementId: rbmId, status: 'in_reimbursement' }
          : i
      ),
      auditLogs: appendAudit(
        prev,
        '报销管理',
        '自动汇总生成报销草稿',
        draft.code,
        `归集 ${readyItems.length} 笔费用明细，合计 ¥${totalAmount.toLocaleString()}`
      ),
    }));

    pushToast(
      `已自动生成报销草稿 ${draft.code}`,
      `已汇总 ${readyItems.length} 笔费用（¥${totalAmount.toLocaleString()}），提交前请执行智能合规检查`,
      'success'
    );
    return draft;
  };

  const updateExpenseItem = (itemId: string, patch: Partial<ExpenseItem>) => {
    setState((prev) => {
      const nextItems = prev.expenseItems.map((item) =>
        item.id === itemId ? { ...item, ...patch } : item
      );
      const updated = nextItems.find((i) => i.id === itemId);
      // 同步刷新所属草稿报销单总额
      const nextReimbursements = updated?.reimbursementId
        ? prev.reimbursements.map((r) => {
            if (r.id !== updated.reimbursementId) return r;
            const rItems = nextItems.filter((i) => r.expenseItemIds.includes(i.id));
            const total = rItems.reduce((s, i) => s + i.amount, 0);
            return {
              ...r,
              totalAmount: total,
              approvedAmount: total,
              netPayableAmount: Math.max(0, total - r.advanceOffsetAmount),
            };
          })
        : prev.reimbursements;

      return {
        ...prev,
        expenseItems: nextItems,
        reimbursements: nextReimbursements,
      };
    });
  };

  // 一票关联多明细：将单张发票拆分关联至两条不同费用明细（保证价税合计严格守恒）
  const splitExpenseItemByInvoice: PlatformContextValue['splitExpenseItemByInvoice'] = (
    itemId,
    splitAmount,
    secondCategoryId,
    secondNote
  ) => {
    const orig = state.expenseItems.find((i) => i.id === itemId);
    if (!orig || !orig.invoiceId) {
      pushToast('无法拆分发票', '仅支持对已关联电子发票的费用明细进行一票多明细拆分', 'warning');
      return;
    }
    const cleanSplit = Number(splitAmount.toFixed(2));
    if (cleanSplit <= 0 || cleanSplit >= orig.amount) {
      pushToast('拆分金额无效', `拆分金额须大于 0 且小于原明细金额 ¥${orig.amount}`, 'warning');
      return;
    }

    const inv = state.invoices.find((i) => i.id === orig.invoiceId);
    const firstAmt = Number((orig.amount - cleanSplit).toFixed(2));
    const ratio = cleanSplit / orig.amount;
    const secondTax = Number((orig.taxAmount * ratio).toFixed(2));
    const firstTax = Number((orig.taxAmount - secondTax).toFixed(2));
    const newItemId = `item-split-${Date.now()}`;
    const secondCat = state.categories.find((c) => c.id === secondCategoryId);

    const splitItem: ExpenseItem = {
      ...orig,
      id: newItemId,
      code: `${orig.code}-S2`,
      categoryId: secondCategoryId,
      amount: cleanSplit,
      taxAmount: secondTax,
      quantity: 1,
      unitLabel: secondCategoryId === 'cat-meal' ? '天' : '项',
      businessNote: secondNote || `同票拆分（${secondCat?.name || '费用项'}）`,
      projectAllocations: undefined,
    };

    setState((prev) => {
      const nextItems: ExpenseItem[] = [];
      for (const it of prev.expenseItems) {
        if (it.id === itemId) {
          nextItems.push({
            ...it,
            amount: firstAmt,
            taxAmount: firstTax,
            businessNote: it.businessNote.includes('同票拆分')
              ? it.businessNote
              : `${it.businessNote}（主项分摊）`,
          });
          nextItems.push(splitItem);
        } else {
          nextItems.push(it);
        }
      }

      // 更新发票的 1:N 分摊台账
      const invLinkedItems = nextItems.filter((i) => i.invoiceId === orig.invoiceId);
      const nextInvoices = prev.invoices.map((invoice) =>
        invoice.id === orig.invoiceId
          ? {
              ...invoice,
              allocations: invLinkedItems.map((li) => ({
                expenseItemId: li.id,
                allocatedAmount: li.amount,
                allocatedTaxAmount: li.taxAmount,
                note: li.businessNote,
              })),
            }
          : invoice
      );

      // 若原明细已在草稿报销单内，将拆分明细自动纳入同一草稿
      const nextReimbursements = orig.reimbursementId
        ? prev.reimbursements.map((r) =>
            r.id === orig.reimbursementId
              ? {
                  ...r,
                  expenseItemIds: [...r.expenseItemIds, newItemId],
                }
              : r
          )
        : prev.reimbursements;

      return {
        ...prev,
        expenseItems: nextItems,
        invoices: nextInvoices,
        reimbursements: nextReimbursements,
        auditLogs: appendAudit(
          prev,
          '发票分摊',
          '一票拆多笔费用明细',
          inv?.invoiceNumber || orig.code,
          `发票 ${inv?.invoiceNumber || ''} 拆分至 ${orig.code}(¥${firstAmt}) 与 ${splitItem.code}(¥${cleanSplit}·${secondCat?.name || ''})，票面总额守恒`
        ),
      };
    });

    pushToast(
      `已完成一票多明细拆分`,
      `发票 ${inv?.invoiceNumber || ''} 已按 ¥${firstAmt} / ¥${cleanSplit} 分摊至两笔费用明细，税额同步按比例拆分`,
      'success'
    );
  };

  // Scenario 3: 提交报销单（支持勾选部分明细，未勾选明细自动退回事件池供下批次报销）
  const submitReimbursement: PlatformContextValue['submitReimbursement'] = (
    reimbursementId,
    options
  ) => {
    const rbm = state.reimbursements.find((r) => r.id === reimbursementId);
    if (!rbm) return;
    const emp = state.employees.find((e) => e.id === rbm.applicantId) || state.employees[0];
    const req = state.expenseRequests.find((r) => r.id === rbm.expenseRequestId);
    const res = req
      ? state.budgetReservations.find((br) => br.id === req.budgetReservationId)
      : undefined;
    const remainingReserved =
      res && (res.status === 'active' || res.status === 'partially_settled')
        ? Math.max(0, res.reservedAmount - res.settledAmount - res.releasedAmount)
        : 0;
    const budget = state.budgets.find((b) => b.id === rbm.budgetId);

    const activeItemIds = options?.selectedItemIds?.length
      ? options.selectedItemIds
      : rbm.expenseItemIds;
    const excludedIds = rbm.expenseItemIds.filter((id) => !activeItemIds.includes(id));
    const items = state.expenseItems.filter((i) => activeItemIds.includes(i.id));
    const totalAmount = items.reduce((s, i) => s + i.amount, 0);

    // 判断该业务事件是否仍有未纳入本次报销的其他明细（从而确定是否为分批/部分报销）
    const hasOtherUnreimbursedItems =
      excludedIds.length > 0 ||
      state.expenseItems.some(
        (i) =>
          i.businessEventId === rbm.businessEventId &&
          !activeItemIds.includes(i.id) &&
          i.status !== 'reimbursed'
      );
    const isPartialBatch = Boolean(options?.isPartial || hasOtherUnreimbursedItems);

    const report = checkReimbursementCompliance({
      items,
      employee: emp,
      budget,
      requestReservedAmount: remainingReserved,
      policies: state.policies,
      categories: state.categories,
      invoices: state.invoices,
      reimbursement: rbm,
      forceLatestPolicies: true,
    });

    if (report.isBlocked) {
      pushToast(
        '提交前校验未通过（存在拦截项）',
        '请先解决重复发票、票面超额分摊或缺失发票/招待名单等拦截问题后再提交',
        'danger'
      );
      return;
    }

    if (report.requiresExceptionApproval && !options?.exceptionRequested) {
      pushToast(
        '检测到超标或超预算项',
        '请勾选“申请例外审批”并填写业务说明后再提交',
        'warning'
      );
      return;
    }

    const ts = nowStamp();
    const evalDate = items[0]?.incurredDate || ts.slice(0, 10);
    const frozenSnapshot = createPolicySnapshot(state.policies, evalDate, ts);
    // 严格串行互斥：涉及超标/超预算例外的单据必须先走管理层例外特批（pending_exception），通过后才进入财务审核（pending_finance）
    const nextStatus: Reimbursement['status'] = report.requiresExceptionApproval
      ? 'pending_exception'
      : 'pending_finance';

    const newApprovals: Approval[] = [];
    if (report.requiresExceptionApproval) {
      newApprovals.push({
        id: `apr-exc-${Date.now()}`,
        targetType: 'exception_approval',
        targetId: rbm.id,
        targetCode: rbm.code,
        targetTitle: `【例外审批】${rbm.title}`,
        applicantId: rbm.applicantId,
        approverId: emp.managerId || 'emp-02',
        stepName: '超标/超预算例外审批',
        stepOrder: 1,
        status: 'pending',
        dueAt: '2026-11-27 18:00',
        createdAt: ts,
      });
    }

    setState((prev) => ({
      ...prev,
      // 关键修复：部分报销时将未勾选明细释放回业务事件待报销池，支持同一业务事件发起多笔报销！
      expenseItems: prev.expenseItems.map((item) =>
        excludedIds.includes(item.id)
          ? { ...item, reimbursementId: undefined, status: 'ready' }
          : activeItemIds.includes(item.id)
          ? { ...item, reimbursementId: rbm.id, status: 'in_reimbursement' }
          : item
      ),
      reimbursements: prev.reimbursements.map((r) =>
        r.id === reimbursementId
          ? {
              ...r,
              expenseItemIds: activeItemIds,
              totalAmount,
              approvedAmount: totalAmount,
              netPayableAmount: Math.max(0, totalAmount - r.advanceOffsetAmount),
              riskLevel: report.riskLevel,
              isAutoPassedCandidate: report.isAutoPassCandidate,
              isOverBudget: report.budgetImpact.isOverBudget,
              isOverStandard: report.issues.some((i) => i.type === 'over_standard'),
              hasDuplicateInvoice: report.issues.some((i) => i.type === 'duplicate_invoice'),
              hasMissingMaterial: report.issues.some((i) => i.type === 'missing_material'),
              isPartialReimbursement: isPartialBatch,
              exceptionRequested: options?.exceptionRequested,
              exceptionReason: options?.exceptionReason,
              policySnapshot: frozenSnapshot,
              status: nextStatus,
              submittedAt: ts,
              auditLogs: [
                ...r.auditLogs,
                {
                  id: `al-${Date.now()}`,
                  operatorId: emp.id,
                  operatorName: emp.name,
                  operatorRole: emp.title,
                  action: options?.exceptionRequested
                    ? '附例外说明提交报销'
                    : isPartialBatch
                    ? '提交分批（部分）报销单'
                    : '提交报销单',
                  reason:
                    (options?.exceptionReason ||
                      (isPartialBatch
                        ? `本次提交 ${activeItemIds.length} 笔明细，未勾选的 ${excludedIds.length} 笔明细已保留在事件池供后续分批报销`
                        : report.isAutoPassCandidate
                        ? '规则引擎前置检查全绿，进入低风险快捷审核通道'
                        : '已核对明细与凭证后提交财务审核')) +
                    `（已锁定制度快照 ${frozenSnapshot.snapshotId}，后续制度发布不影响本单）`,
                  timestamp: ts,
                },
              ],
            }
          : r
      ),
      businessEvents: prev.businessEvents.map((e) =>
        e.id === rbm.businessEventId ? { ...e, status: 'reimbursing' } : e
      ),
      approvals: [...newApprovals, ...prev.approvals],
      notifications: [
        {
          id: `ntf-${Date.now()}`,
          title:
            nextStatus === 'pending_exception'
              ? `新例外特批待办：${rbm.code}`
              : `新待审核报销单：${rbm.code}`,
          description:
            nextStatus === 'pending_exception'
              ? `${emp.name} 提交 ¥${totalAmount.toLocaleString()} 超标/超预算例外报销，请管理层审批后再转财务审核`
              : `${emp.name} 提交 ¥${totalAmount.toLocaleString()}，风险等级：${report.riskLevel === 'high' ? '高风险' : report.riskLevel === 'medium' ? '中风险' : '低风险可批量通过'}`,
          targetPage: nextStatus === 'pending_exception' ? 'mgr-approvals' : 'fin-audit',
          targetRole: nextStatus === 'pending_exception' ? 'manager' : 'finance',
          createdAt: '刚刚',
          read: false,
          severity: report.riskLevel === 'high' || nextStatus === 'pending_exception' ? 'urgent' : 'info',
        },
        ...prev.notifications,
      ],
      auditLogs: appendAudit(
        prev,
        '报销提交',
        isPartialBatch ? '员工提交分批（部分）报销单' : '员工提交报销单',
        rbm.code,
        `报销总额 ¥${totalAmount.toLocaleString()}，包含 ${activeItemIds.length} 笔明细${excludedIds.length > 0 ? `（另有 ${excludedIds.length} 笔保留在事件池等待后续报销）` : ''}，风险评级：${report.riskLevel}，路由状态：${nextStatus === 'pending_exception' ? '待管理层例外特批' : '待财务审核'}`
      ),
    }));

    pushToast(
      `报销单 ${rbm.code} 已提交成功`,
      nextStatus === 'pending_exception'
        ? '本单触发超标/超预算例外，已严格串行路由至“管理者审批”，待管理层批准后再流转至财务审核'
        : excludedIds.length > 0
        ? `未勾选的 ${excludedIds.length} 笔明细已退回该业务事件，可随时再发起第 2 批报销；当前单据已进入财务审核`
        : '已进入财务审核工作台，您可切换至“财务视角”体验审核、核算与付款闭环',
      'success'
    );
  };

  // 撤销报销单（付款完成前均可撤销：释放费用明细回事件池 + 完整恢复/保留事前预算占用）
  const withdrawReimbursement: PlatformContextValue['withdrawReimbursement'] = (
    reimbursementId,
    reason
  ) => {
    const rbm = state.reimbursements.find((r) => r.id === reimbursementId);
    if (!rbm) return;
    if (rbm.status === 'paid' || rbm.status === 'archived' || rbm.status === 'withdrawn') {
      pushToast('当前状态不可撤销', '已完成银行打款归档或已撤销的报销单不可重复撤回', 'warning');
      return;
    }

    const ts = nowStamp();
    const operator = state.employees.find((e) => e.id === state.currentUserId);

    setState((prev) => {
      const targetRbm = prev.reimbursements.find((r) => r.id === reimbursementId);
      if (!targetRbm) return prev;

      const req = prev.expenseRequests.find((r) => r.id === targetRbm.expenseRequestId);
      const res = req
        ? prev.budgetReservations.find((br) => br.id === req.budgetReservationId)
        : undefined;

      // 如在付款前曾经冲销过备用金借款（已制证待付款态撤回），同步回滚员工借款余额并作废未付付款单
      const offsetToRestore =
        targetRbm.status === 'accounted' || targetRbm.status === 'paying'
          ? targetRbm.advanceOffsetAmount
          : 0;
      const settledToRestore = targetRbm.budgetSettledAmount || 0;

      // 若此前因关联操作已核销过预算占用，精确恢复回 reserved；若尚未到付款核销阶段，确认保留原事前占用并写台账
      let nextReservations = prev.budgetReservations;
      let nextBudgets = prev.budgets;

      if (res) {
        const currentRemaining = Math.max(
          0,
          res.reservedAmount - res.settledAmount - res.releasedAmount
        );
        const restoredToRes = Math.min(settledToRestore, res.settledAmount);
        const restoredRemaining = currentRemaining + restoredToRes;
        const restoredStatus: BudgetReservation['status'] =
          Math.max(0, res.settledAmount - restoredToRes) > 0
            ? 'partially_settled'
            : 'active';

        nextReservations = prev.budgetReservations.map((r) =>
          r.id === res.id
            ? {
                ...r,
                settledAmount: round2(Math.max(0, r.settledAmount - restoredToRes)),
                status: restoredStatus,
                updatedAt: ts,
              }
            : r
        );

        nextBudgets = prev.budgets.map((b) =>
          b.id === targetRbm.budgetId
            ? {
                ...b,
                reservedAmount: round2(b.reservedAmount + restoredToRes),
                usedAmount: round2(Math.max(0, b.usedAmount - settledToRestore)),
                ledger: [
                  {
                    id: `bl-rst-${Date.now()}`,
                    timestamp: ts,
                    action: 'restore_reservation',
                    amount: settledToRestore > 0 ? settledToRestore : 0,
                    refCode: targetRbm.code,
                    note:
                      settledToRestore > 0
                        ? `报销单撤销（${reason}），已将企业承担额 ¥${settledToRestore.toLocaleString()} 从实际核销精确回滚并恢复为事前预算占用`
                        : `报销单撤销（${reason}），关联申请 ${req?.code || ''} 的事前预算占用 ¥${restoredRemaining.toLocaleString()} 保持锁定有效，供重新报销使用`,
                    operatorName: operator?.name || '申请人',
                  },
                  ...b.ledger,
                ],
              }
            : b
        );
      } else if (settledToRestore > 0) {
        // 无事前申请单但已发生预算核销（如全额冲销备用金后撤回）：精确回退部门已使用预算
        nextBudgets = prev.budgets.map((b) =>
          b.id === targetRbm.budgetId
            ? {
                ...b,
                usedAmount: round2(Math.max(0, b.usedAmount - settledToRestore)),
                ledger: [
                  {
                    id: `bl-rst-direct-${Date.now()}`,
                    timestamp: ts,
                    action: 'restore_reservation',
                    amount: settledToRestore,
                    refCode: targetRbm.code,
                    note: `报销单撤销（${reason}），已精确回滚企业实报核销预算 ¥${settledToRestore.toLocaleString()}`,
                    operatorName: operator?.name || '申请人',
                  },
                  ...b.ledger,
                ],
              }
            : b
        );
      }

      const otherActiveReimbursements = prev.reimbursements.some(
        (r) =>
          r.businessEventId === targetRbm.businessEventId &&
          r.id !== targetRbm.id &&
          !['rejected', 'withdrawn'].includes(r.status)
      );

      // 同步回滚员工借款台账（employeeAdvances）中被本单冲销的明细，确保借款余额 100% 守恒
      const nextEmployeeAdvances =
        offsetToRestore > 0
          ? prev.employeeAdvances.map((adv) => {
              const matchedLogs = adv.offsetHistory.filter(
                (oh) => oh.reimbursementId === reimbursementId
              );
              if (matchedLogs.length === 0) return adv;
              const sumReversed = round2(matchedLogs.reduce((s, oh) => s + oh.amount, 0));
              const nextOffsetAmt = round2(Math.max(0, adv.offsetAmount - sumReversed));
              const nextRemAmt = round2(Math.min(adv.amount, adv.remainingAmount + sumReversed));
              return {
                ...adv,
                offsetAmount: nextOffsetAmt,
                remainingAmount: nextRemAmt,
                status: nextOffsetAmt <= 0 ? ('active' as const) : ('partially_offset' as const),
                offsetHistory: adv.offsetHistory.filter(
                  (oh) => oh.reimbursementId !== reimbursementId
                ),
              };
            })
          : prev.employeeAdvances;

      return {
        ...prev,
        reimbursements: prev.reimbursements.map((r) =>
          r.id === reimbursementId
            ? {
                ...r,
                status: 'withdrawn',
                withdrawnAt: ts,
                budgetSettledAmount: 0,
                accountingEntryId:
                  r.status === 'accounted' || r.status === 'paying'
                    ? undefined
                    : r.accountingEntryId,
                paymentId:
                  r.status === 'accounted' || r.status === 'paying'
                    ? undefined
                    : r.paymentId,
                auditLogs: [
                  ...r.auditLogs,
                  {
                    id: `al-wd-${Date.now()}`,
                    operatorId: prev.currentUserId,
                    operatorName: operator?.name || '申请人',
                    operatorRole: operator?.title || '员工',
                    action: '撤销报销并恢复预算占用',
                    reason,
                    timestamp: ts,
                  },
                ],
              }
            : r
        ),
        // 将报销明细全部释放回可报销状态
        expenseItems: prev.expenseItems.map((i) =>
          targetRbm.expenseItemIds.includes(i.id)
            ? { ...i, reimbursementId: undefined, status: 'ready' }
            : i
        ),
        // 关闭该报销单上的待办审批
        approvals: prev.approvals.map((a) =>
          a.targetId === reimbursementId && a.status === 'pending'
            ? { ...a, status: 'rejected', comment: `报销单已撤销：${reason}`, decidedAt: ts }
            : a
        ),
        // 若存在未支付的付款单/凭证，自动作废并恢复借款余额
        payments: prev.payments.filter(
          (p) => !(p.reimbursementId === reimbursementId && p.status !== 'paid')
        ),
        accountingEntries: prev.accountingEntries.filter(
          (acc) =>
            !(
              acc.reimbursementId === reimbursementId &&
              (targetRbm.status === 'accounted' || targetRbm.status === 'paying')
            )
        ),
        employees:
          offsetToRestore > 0
            ? prev.employees.map((e) =>
                e.id === targetRbm.applicantId
                  ? { ...e, advanceBalance: round2(e.advanceBalance + offsetToRestore) }
                  : e
              )
            : prev.employees,
        employeeAdvances: nextEmployeeAdvances,
        businessEvents: prev.businessEvents.map((e) =>
          e.id === targetRbm.businessEventId
            ? { ...e, status: otherActiveReimbursements ? 'reimbursing' : 'completed' }
            : e
        ),
        budgetReservations: nextReservations,
        budgets: nextBudgets,
        auditLogs: appendAudit(
          prev,
          '报销管理',
          '撤销报销单并恢复预算占用',
          targetRbm.code,
          `释放 ${targetRbm.expenseItemIds.length} 笔费用明细回事件池，关联事前预算占用保持/恢复生效；原因：${reason}`
        ),
      };
    });

    pushToast(
      `已撤销报销单 ${rbm.code}`,
      `原有 ${rbm.expenseItemIds.length} 笔费用明细已退回待报销池，关联事前预算占用已恢复有效并写入预算台账`,
      'info'
    );
  };

  // Scenario 4: 财务审核决策（增加 Store 级 RBAC 校验与终态防篡改保护）
  const decideFinanceAudit: PlatformContextValue['decideFinanceAudit'] = (
    reimbursementId,
    decision,
    reason
  ) => {
    if (!requireRole(['finance', 'admin'], '财务审核决策')) return;
    const rbm = state.reimbursements.find((r) => r.id === reimbursementId);
    if (!rbm) return;
    const allowedAuditStatuses: Reimbursement['status'][] = [
      'pending_finance',
      'pending_exception',
      'need_info',
    ];
    if (!allowedAuditStatuses.includes(rbm.status)) {
      pushToast(
        '不可篡改已完结/已进入核算单据',
        `${rbm.code} 当前处于「${rbm.status}」状态，已离开财务初审环节，严禁重复覆盖审核状态`,
        'danger'
      );
      return;
    }
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    // 状态机互斥防越权：等待管理层例外特批中的单据，财务不可直接越权核准通过
    if (rbm.status === 'pending_exception' && decision === 'approve') {
      pushToast(
        '不可越权审核通过',
        `${rbm.code} 正在等待管理层例外审批，请先由管理者批准例外后再执行财务核准`,
        'warning'
      );
      return;
    }

    const ts = nowStamp();

    const actionLabelMap = {
      approve: '财务审核通过',
      reject: '财务审核驳回',
      need_info: '要求补充材料',
      request_exception: '发起管理层例外特批',
    };
    const nextStatusMap: Record<typeof decision, Reimbursement['status']> = {
      approve: 'approved_for_accounting',
      reject: 'rejected',
      need_info: 'need_info',
      request_exception: 'pending_exception',
    };

    setState((prev) => {
      // 若财务直接驳回或退回补充材料，自动同步关闭该报销单未决的例外审批待办，避免遗留孤立待办
      const syncedApprovals =
        decision === 'reject' || decision === 'need_info'
          ? prev.approvals.map((a) =>
              a.targetId === rbm.id && a.status === 'pending'
                ? {
                    ...a,
                    status: decision === 'reject' ? ('rejected' as const) : ('need_info' as const),
                    decidedAt: ts,
                    comment: `财务审核已${decision === 'reject' ? '驳回' : '退回补充'}（${reason}），该例外待办自动同步关闭`,
                  }
                : a
            )
          : prev.approvals;

      const extraApprovals: Approval[] =
        decision === 'request_exception'
          ? [
              {
                id: `apr-fin-exc-${Date.now()}`,
                targetType: 'exception_approval',
                targetId: rbm.id,
                targetCode: rbm.code,
                targetTitle: `【财务发起例外特批】${rbm.title}`,
                applicantId: rbm.applicantId,
                approverId: 'emp-02',
                stepName: '管理层例外特批',
                stepOrder: 2,
                status: 'pending',
                dueAt: '2026-11-28 18:00',
                createdAt: ts,
              },
            ]
          : [];

      // 财务驳回时：释放费用明细回可报销池，并记录事前预算占用继续保留有效
      const nextItems =
        decision === 'reject'
          ? prev.expenseItems.map((i) =>
              rbm.expenseItemIds.includes(i.id)
                ? { ...i, reimbursementId: undefined, status: 'ready' as const }
                : i
            )
          : prev.expenseItems;

      const req = prev.expenseRequests.find((r) => r.id === rbm.expenseRequestId);
      const res = req
        ? prev.budgetReservations.find((br) => br.id === req.budgetReservationId)
        : undefined;
      const nextBudgets =
        decision === 'reject' && res
          ? prev.budgets.map((b) =>
              b.id === rbm.budgetId
                ? {
                    ...b,
                    ledger: [
                      {
                        id: `bl-rej-rbm-${Date.now()}`,
                        timestamp: ts,
                        action: 'restore_reservation' as const,
                        amount: 0,
                        refCode: rbm.code,
                        note: `财务驳回报销单（${reason}），关联申请 ${req?.code || ''} 事前预算占用继续保留有效，员工修正明细后可重提`,
                        operatorName: operator?.name || '林静',
                      },
                      ...b.ledger,
                    ],
                  }
                : b
            )
          : prev.budgets;

      return {
        ...prev,
        expenseItems: nextItems,
        budgets: nextBudgets,
        reimbursements: prev.reimbursements.map((r) =>
          r.id === reimbursementId
            ? {
                ...r,
                status: nextStatusMap[decision],
                auditLogs: [
                  ...r.auditLogs,
                  {
                    id: `al-${Date.now()}`,
                    operatorId: prev.currentUserId,
                    operatorName: operator?.name || '林静',
                    operatorRole: operator?.title || '财务审核经理',
                    action: actionLabelMap[decision],
                    reason,
                    timestamp: ts,
                  },
                ],
              }
            : r
        ),
        approvals: [...extraApprovals, ...syncedApprovals],
        auditLogs: appendAudit(
          prev,
          '财务审核',
          actionLabelMap[decision],
          rbm.code,
          `审核理由：${reason}`
        ),
      };
    });

    pushToast(
      `${actionLabelMap[decision]}：${rbm.code}`,
      decision === 'approve'
        ? '单据已进入“财务核算”队列，可生成会计凭证并安排付款'
        : decision === 'reject'
        ? '已驳回并将费用明细释放回员工事件池，原事前预算占用保持有效'
        : `已记录审核理由并通知相关人员`,
      decision === 'approve' ? 'success' : decision === 'reject' ? 'danger' : 'warning'
    );
  };

  const batchApproveLowRisk = (reimbursementIds: string[], reason: string): number => {
    if (!requireRole(['finance', 'admin'], '低风险批量审核通过')) return 0;
    const validIds = reimbursementIds.filter((id) => {
      const r = state.reimbursements.find((x) => x.id === id);
      if (!r) return false;
      const items = state.expenseItems.filter((i) => r.expenseItemIds.includes(i.id));
      const invoices = items
        .map((i) => state.invoices.find((inv) => inv.id === i.invoiceId))
        .filter((inv): inv is NonNullable<typeof inv> => Boolean(inv));
      const fraudSigs = analyzeReimbursementFraudSignals({
        reimbursement: r,
        items,
        invoices,
        allInvoices: state.invoices,
        allItems: state.expenseItems,
        allEvents: state.businessEvents,
        allEmployees: state.employees,
        allTransactions: state.transactions,
      });
      if (hasBlockingOrHighFraudRisk(fraudSigs) || hasBlockingOrHighFraudRisk(r.fraudSignals)) {
        return false;
      }
      return (
        r.status === 'pending_finance' &&
        r.riskLevel === 'low' &&
        !r.hasDuplicateInvoice &&
        !r.isOverBudget &&
        !r.isOverStandard &&
        !r.hasMissingMaterial
      );
    });
    if (validIds.length === 0) {
      pushToast(
        '无可批量通过的纯粹低风险单据',
        '凡存在超标、超预算、缺凭证、重复发票或高危假票风控预警的单据均严禁批量直通',
        'warning'
      );
      return 0;
    }

    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const ts = nowStamp();

    setState((prev) => ({
      ...prev,
      reimbursements: prev.reimbursements.map((r) =>
        validIds.includes(r.id)
          ? {
              ...r,
              status: 'approved_for_accounting',
              auditLogs: [
                ...r.auditLogs,
                {
                  id: `al-b-${Date.now()}-${r.id}`,
                  operatorId: prev.currentUserId,
                  operatorName: operator?.name || '林静',
                  operatorRole: operator?.title || '财务审核经理',
                  action: '低风险批量审核通过',
                  reason,
                  timestamp: ts,
                },
              ],
            }
          : r
      ),
      auditLogs: appendAudit(
        prev,
        '财务审核',
        `批量审核通过 ${validIds.length} 笔低风险单据`,
        validIds.join(','),
        reason
      ),
    }));

    pushToast(
      `已批量通过 ${validIds.length} 笔低风险报销单`,
      '已自动推入财务核算待制证列表',
      'success'
    );
    return validIds.length;
  };

  // V1.5 管理者工作台低风险合规单批量审批（状态层安全门禁 + RBAC + 不可篡改审计日志）
  const batchApproveManagerReimbursements: PlatformContextValue['batchApproveManagerReimbursements'] = (
    reimbursementIds,
    comment
  ) => {
    if (!requireRole(['manager', 'admin'], '管理者批量审批')) {
      return { approvedIds: [], skipped: [] };
    }
    const approvedIds: string[] = [];
    const skipped: { id: string; code: string; reason: string }[] = [];

    for (const id of reimbursementIds) {
      const rbm = state.reimbursements.find((r) => r.id === id);
      if (!rbm) {
        skipped.push({ id, code: id, reason: '未找到对应报销单' });
        continue;
      }
      const guard = evaluateManagerBatchEligibility(rbm, state);
      if (!guard.eligible) {
        skipped.push({
          id: rbm.id,
          code: rbm.code,
          reason: guard.reason || '不符合批量审批安全门禁条件',
        });
        continue;
      }
      approvedIds.push(rbm.id);
    }

    if (approvedIds.length === 0) {
      pushToast(
        '无符合条件的低风险合规单可批量通过',
        skipped.length > 0
          ? `已拦截 ${skipped.length} 笔单据：${skipped.map((s) => `${s.code}(${s.reason})`).join('；')}`
          : '请至少勾选 1 笔低风险待审批报销单',
        'warning'
      );
      return { approvedIds, skipped };
    }

    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const ts = nowStamp();
    const approveComment =
      comment?.trim() || '低风险合规单据，预算充足且零反欺诈异常，管理者批量审批通过';
    const approvedIdSet = new Set(approvedIds);
    const approvedCodes = state.reimbursements
      .filter((r) => approvedIdSet.has(r.id))
      .map((r) => r.code);

    setState((prev) => ({
      ...prev,
      reimbursements: prev.reimbursements.map((r) =>
        approvedIdSet.has(r.id)
          ? {
              ...r,
              status: 'pending_finance',
              auditLogs: [
                ...r.auditLogs,
                {
                  id: `al-mgr-batch-${Date.now()}-${r.id}`,
                  operatorId: prev.currentUserId,
                  operatorName: operator?.name || '部门总监',
                  operatorRole: operator?.title || '管理者',
                  action: '管理者批量审批通过',
                  reason: approveComment,
                  timestamp: ts,
                },
              ],
            }
          : r
      ),
      approvals: prev.approvals.map((a) =>
        approvedIdSet.has(a.targetId) && a.status === 'pending'
          ? {
              ...a,
              status: 'approved',
              decidedAt: ts,
              comment: approveComment,
            }
          : a
      ),
      auditLogs: appendAudit(
        prev,
        '审批管理',
        '管理者批量审批',
        approvedCodes.join(','),
        `批量通过 ${approvedIds.length} 笔低风险合规单（已流转至财务审核）；跳过 ${skipped.length} 笔${
          skipped.length > 0 ? `：${skipped.map((s) => `${s.code}-${s.reason}`).join('；')}` : ''
        }；审批意见：${approveComment}`
      ),
    }));

    pushToast(
      `已批量通过 ${approvedIds.length} 笔低风险报销单`,
      skipped.length > 0
        ? `已流转至财务审核；系统自动拦截并跳过 ${skipped.length} 笔高风险/例外单`
        : '已全部流转至财务审核队列',
      'success'
    );
    return { approvedIds, skipped };
  };

  const adjustItemCategoryInAudit = (itemId: string, newCategoryId: string, reason: string) => {
    const item = state.expenseItems.find((i) => i.id === itemId);
    const oldCat = item ? state.categories.find((c) => c.id === item.categoryId) : undefined;
    const newCat = state.categories.find((c) => c.id === newCategoryId);
    if (!item || !newCat || item.categoryId === newCategoryId) return;
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const inv = item.invoiceId ? state.invoices.find((i) => i.id === item.invoiceId) : undefined;
    const ts = nowStamp();

    // 按新费用类型的进项税抵扣属性同步更新核算进项税额
    const syncedTaxAmount = newCat.taxDeductible
      ? inv && inv.taxAmount > 0
        ? inv.taxAmount
        : newCat.defaultTaxRate > 0
        ? Number((item.amount - item.amount / (1 + newCat.defaultTaxRate)).toFixed(2))
        : 0
      : 0;

    const changeDetail = `明细 ${item.code}（${item.merchant}）由「${oldCat?.name || '原分类'} ${oldCat?.accountCode || ''}」调整为「${newCat.name} ${newCat.accountCode}」，进项税抵扣同步为${newCat.taxDeductible ? `可抵扣 ¥${syncedTaxAmount.toFixed(2)}` : '不可抵扣(¥0)'}；原因：${reason}`;

    setState((prev) => {
      const nextItems = prev.expenseItems.map((i) =>
        i.id === itemId ? { ...i, categoryId: newCategoryId, taxAmount: syncedTaxAmount } : i
      );

      return {
        ...prev,
        expenseItems: nextItems,
        reimbursements: prev.reimbursements.map((r) => {
          if (r.id !== item.reimbursementId) return r;
          // 关键同步：财务修改费用分类后，立即重算该报销单的合规结论、风控等级与“可批量自动通过”资格
          const rItems = nextItems.filter((ni) => r.expenseItemIds.includes(ni.id));
          const rEmp = prev.employees.find((e) => e.id === r.applicantId) || prev.employees[0];
          const rBudget = prev.budgets.find((b) => b.id === r.budgetId);
          const rReq = prev.expenseRequests.find((rq) => rq.id === r.expenseRequestId);
          const rRes = rReq
            ? prev.budgetReservations.find((br) => br.id === rReq.budgetReservationId)
            : undefined;
          const rRemainReserved =
            rRes && (rRes.status === 'active' || rRes.status === 'partially_settled')
              ? Math.max(0, rRes.reservedAmount - rRes.settledAmount - rRes.releasedAmount)
              : 0;

          const recomputed = checkReimbursementCompliance({
            items: rItems,
            employee: rEmp,
            budget: rBudget,
            requestReservedAmount: rRemainReserved,
            policies: prev.policies,
            categories: prev.categories,
            invoices: prev.invoices,
            reimbursement: r,
          });

          return {
            ...r,
            riskLevel: recomputed.riskLevel,
            isAutoPassedCandidate: recomputed.isAutoPassCandidate,
            isOverBudget: recomputed.budgetImpact.isOverBudget,
            isOverStandard: recomputed.issues.some((iss) => iss.type === 'over_standard'),
            hasDuplicateInvoice: recomputed.issues.some((iss) => iss.type === 'duplicate_invoice'),
            hasMissingMaterial: recomputed.issues.some((iss) => iss.type === 'missing_material'),
            auditLogs: [
              ...r.auditLogs,
              {
                id: `al-cat-${Date.now()}`,
                operatorId: prev.currentUserId,
                operatorName: operator?.name || '林静',
                operatorRole: operator?.title || '财务审核经理',
                action: `财务重分类：${oldCat?.name || ''} → ${newCat.name}`,
                reason: `${changeDetail}（已同步重算风控等级：${recomputed.riskLevel}）`,
                timestamp: ts,
              },
            ],
          };
        }),
        auditLogs: appendAudit(
          prev,
          '财务审核',
          '调整费用分类并同步核算科目与风控等级',
          item.code,
          changeDetail
        ),
      };
    });

    pushToast(
      `已重分类为“${newCat.name}”并同步核算与风控`,
      `后续核算科目 ${newCat.accountCode} ${newCat.accountName} 与报销单风控等级均已实时刷新`,
      'success'
    );
  };

  // Scenario 5: 规则中心保存 & 启停（严格区分草稿修订与正式发布，保证线上生效版与在途/历史单据零污染）
  const savePolicy = (policy: ExpensePolicy, isNew: boolean, changeSummary: string) => {
    if (!requireRole(['finance', 'admin'], '维护与发布费用制度规则')) return;
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const ts = nowStamp();
    const existing = !isNew ? state.policies.find((p) => p.id === policy.id) : undefined;

    // 关键隔离：对已发布的 active 规则“存为草稿”时，绝不将线上生效规则改为 draft，而是存入 draftRevision（仅沙箱可用）
    if (existing && existing.status === 'active' && policy.status === 'draft') {
      const { draftRevision: _ignoreDraft, history: _ignoreHist, ...cleanDraft } = policy;
      setState((prev) => ({
        ...prev,
        policies: prev.policies.map((p) =>
          p.id === existing.id
            ? {
                ...p,
                draftRevision: { ...cleanDraft, status: 'draft' },
              }
            : p
        ),
        auditLogs: appendAudit(
          prev,
          '费用规则中心',
          '暂存规则草稿修订（仅沙箱）',
          existing.code,
          `《${existing.name}》已暂存沙箱草稿修订（${changeSummary || '待沙箱测试后发布'}），线上生效版 ${existing.version} 保持不变`
        ),
      }));
      pushToast(
        `已暂存草稿修订（仅沙箱生效）`,
        `线上生效版《${existing.name}》(${existing.version}) 保持运行不受影响；可在右侧沙箱试算验证后再正式发布`,
        'info'
      );
      return;
    }

    const versionRecord = {
      version: policy.version,
      updatedAt: ts,
      updatedBy: operator?.name || '林静',
      summary:
        changeSummary ||
        (policy.status === 'draft'
          ? '新建规则草稿（仅沙箱试算）'
          : isNew
          ? '新建费用规则并正式发布'
          : '更新规则条件与执行动作并发布新版本'),
      snapshot: {
        limitAmount: policy.limitAmount,
        limitUnit: policy.limitUnit,
        action: policy.action,
        priority: policy.priority,
        effectiveDate: policy.effectiveDate,
        expiryDate: policy.expiryDate,
        scopeLevel: policy.scopeLevel,
        conflictStrategy: policy.conflictStrategy,
        logicOperator: policy.logicOperator,
        conditions: policy.conditions.map((c) => ({ ...c })),
      },
    };

    const { draftRevision: _clearDraft, ...restPolicy } = policy;
    const finalPolicy: ExpensePolicy = {
      ...restPolicy,
      draftRevision: undefined,
      history: [versionRecord, ...policy.history],
    };

    setState((prev) => ({
      ...prev,
      policies: isNew
        ? [finalPolicy, ...prev.policies]
        : prev.policies.map((p) => (p.id === policy.id ? finalPolicy : p)),
      auditLogs: appendAudit(
        prev,
        '费用规则中心',
        policy.status === 'draft'
          ? '保存草稿规则（仅沙箱）'
          : isNew
          ? '新增并发布费用制度规则'
          : '发布费用规则新版本',
        finalPolicy.code,
        `《${finalPolicy.name}》(${finalPolicy.version} · 生效日 ${finalPolicy.effectiveDate})：${versionRecord.summary}`
      ),
    }));

    if (policy.status === 'draft') {
      pushToast(
        `已保存草稿规则《${finalPolicy.name}》`,
        '草稿仅在规则中心测试沙箱生效，绝不参与生产报销校验与审批',
        'info'
      );
    } else {
      const inFlightCount = state.reimbursements.filter((r) =>
        [
          'pending_manager',
          'pending_finance',
          'pending_exception',
          'approved_for_accounting',
          'accounted',
          'paying',
        ].includes(r.status)
      ).length;
      const historicalCount = state.reimbursements.filter((r) =>
        ['paid', 'archived'].includes(r.status)
      ).length;
      pushToast(
        `已正式发布《${finalPolicy.name}》(${finalPolicy.version})`,
        `生效日 ${finalPolicy.effectiveDate}：仅作用于此后新提交单据；当前 ${inFlightCount} 笔在途审批单与 ${historicalCount} 笔历史单据保持原提交快照不变`,
        'success'
      );
    }
  };

  const togglePolicyStatus = (policyId: string) => {
    if (!requireRole(['finance', 'admin'], '启停费用规则')) return;
    const pol = state.policies.find((p) => p.id === policyId);
    if (!pol) return;
    if (pol.status === 'draft') {
      pushToast(
        '草稿规则不可直接启用',
        '为确保版本历史与生效日期合规，请通过“正式发布新版本”按钮发布草稿规则',
        'warning'
      );
      return;
    }
    const nextStatus = pol.status === 'active' ? 'inactive' : 'active';
    setState((prev) => ({
      ...prev,
      policies: prev.policies.map((p) => (p.id === policyId ? { ...p, status: nextStatus } : p)),
      auditLogs: appendAudit(
        prev,
        '费用规则中心',
        nextStatus === 'active' ? '启用费用规则' : '停用费用规则',
        pol.code,
        `规则《${pol.name}》状态变更为 ${nextStatus === 'active' ? '生效中' : '已停用'}`
      ),
    }));
    pushToast(
      nextStatus === 'active' ? `已启用规则《${pol.name}》` : `已停用规则《${pol.name}》`,
      '规则引擎执行范围已实时更新',
      'info'
    );
  };

  const deletePolicy = (policyId: string) => {
    if (!requireRole(['finance', 'admin'], '删除费用规则')) return;
    const pol = state.policies.find((p) => p.id === policyId);
    if (!pol) return;
    setState((prev) => ({
      ...prev,
      policies: prev.policies.filter((p) => p.id !== policyId),
      auditLogs: appendAudit(
        prev,
        '费用规则中心',
        '删除费用规则',
        pol.code,
        `已删除规则《${pol.name}》`
      ),
    }));
    pushToast(`已删除规则《${pol.name}》`, '规则引擎已同步移除该条目', 'warning');
  };

  // Scenario 6: 预算编制、调整、下达
  const createBudget: PlatformContextValue['createBudget'] = (budgetInput) => {
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const ts = nowStamp();
    const newBudget: Budget = {
      ...budgetInput,
      id: `bdg-${Date.now()}`,
      ledger: [
        {
          id: `bl-${Date.now()}`,
          timestamp: ts,
          action: 'allocate',
          amount: budgetInput.totalAmount,
          refCode: budgetInput.code,
          note: `新建预算编制（状态：${budgetInput.status === 'released' ? '已下达' : '编制草稿'}）`,
          operatorName: operator?.name || '林静',
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      budgets: [newBudget, ...prev.budgets],
      auditLogs: appendAudit(
        prev,
        '预算管理',
        '新建多维预算',
        newBudget.code,
        `${newBudget.name}，总额 ¥${newBudget.totalAmount.toLocaleString()}`
      ),
    }));
    pushToast(`已创建预算 ${newBudget.code}`, `${newBudget.name}（¥${newBudget.totalAmount.toLocaleString()}）`, 'success');
  };

  const adjustBudget = (budgetId: string, deltaAmount: number, note: string) => {
    if (!requireRole(['finance', 'admin'], '预算额度调整')) return;
    const bdg = state.budgets.find((b) => b.id === budgetId);
    if (!bdg || deltaAmount === 0) return;
    const floorAmount = bdg.usedAmount + bdg.reservedAmount;
    const nextTotal = Math.max(floorAmount, bdg.totalAmount + deltaAmount);
    const actualDelta = nextTotal - bdg.totalAmount;
    if (actualDelta === 0) {
      pushToast(
        `预算 ${bdg.code} 无法继续调减`,
        `当前总额不得低于已使用与已占用之和（¥${floorAmount.toLocaleString()}）`,
        'warning'
      );
      return;
    }

    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const ts = nowStamp();
    const clampedHint =
      actualDelta !== deltaAmount
        ? `（原申请调减 ¥${Math.abs(deltaAmount).toLocaleString()}，受已用+已占下限约束实际调减 ¥${Math.abs(actualDelta).toLocaleString()}）`
        : '';

    setState((prev) => ({
      ...prev,
      budgets: prev.budgets.map((b) =>
        b.id === budgetId
          ? {
              ...b,
              totalAmount: nextTotal,
              ledger: [
                {
                  id: `bl-adj-${Date.now()}`,
                  timestamp: ts,
                  action: 'adjust',
                  amount: actualDelta,
                  refCode: b.code,
                  note: `${note}${clampedHint}`,
                  operatorName: operator?.name || '林静',
                },
                ...b.ledger,
              ],
            }
          : b
      ),
      auditLogs: appendAudit(
        prev,
        '预算管理',
        actualDelta > 0 ? '追加预算额度' : '调减预算额度',
        bdg.code,
        `${actualDelta > 0 ? '+' : ''}¥${actualDelta.toLocaleString()}，说明：${note}${clampedHint}`
      ),
    }));
    pushToast(
      `预算 ${bdg.code} 调整成功`,
      `${actualDelta > 0 ? '追加' : '调减'} ¥${Math.abs(actualDelta).toLocaleString()}${clampedHint}，可用余额已实时刷新`,
      'success'
    );
  };

  const releaseBudgetStatus = (budgetId: string, status: Budget['status']) => {
    const bdg = state.budgets.find((b) => b.id === budgetId);
    if (!bdg) return;
    setState((prev) => ({
      ...prev,
      budgets: prev.budgets.map((b) => (b.id === budgetId ? { ...b, status } : b)),
      auditLogs: appendAudit(prev, '预算管理', '变更预算状态', bdg.code, `状态变更为 ${status}`),
    }));
    pushToast('预算状态已更新', `${bdg.name} → ${status === 'released' ? '已下达生效' : status === 'frozen' ? '已冻结' : '草稿'}`, 'info');
  };

  // 部分报销后手动结清并释放剩余预算占用（确认后续不再发生追加报销）
  const releaseRemainingReservation = (reservationId: string, reason: string) => {
    const res = state.budgetReservations.find((r) => r.id === reservationId);
    if (!res) return;
    const remaining = Math.max(0, res.reservedAmount - res.settledAmount - res.releasedAmount);
    if (remaining <= 0) {
      pushToast('无剩余占用可释放', '该预算占用单已全部核销或释放完毕', 'info');
      return;
    }

    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const req = state.expenseRequests.find((r) => r.id === res.expenseRequestId);
    const ts = nowStamp();

    setState((prev) => ({
      ...prev,
      budgetReservations: prev.budgetReservations.map((r) =>
        r.id === reservationId
          ? {
              ...r,
              releasedAmount: r.releasedAmount + remaining,
              status: r.settledAmount > 0 ? 'settled' : 'released',
              updatedAt: ts,
            }
          : r
      ),
      budgets: prev.budgets.map((b) =>
        b.id === res.budgetId
          ? {
              ...b,
              reservedAmount: Math.max(0, b.reservedAmount - remaining),
              ledger: [
                {
                  id: `bl-res-rel-${Date.now()}`,
                  timestamp: ts,
                  action: 'release_residual',
                  amount: -remaining,
                  refCode: req?.code || res.id,
                  note: `部分报销后结清释放剩余占用 ¥${remaining.toLocaleString()}（${reason}）`,
                  operatorName: operator?.name || '林静',
                },
                ...b.ledger,
              ],
            }
          : b
      ),
      businessEvents: prev.businessEvents.map((e) =>
        e.id === res.businessEventId && res.settledAmount > 0
          ? { ...e, status: 'settled' }
          : e
      ),
      auditLogs: appendAudit(
        prev,
        '预算管理',
        '结清释放剩余预算占用',
        req?.code || res.id,
        `已释放剩余占用 ¥${remaining.toLocaleString()} 返还可用余额，原因：${reason}`
      ),
    }));

    pushToast(
      `已释放剩余占用 ¥${remaining.toLocaleString()}`,
      `关联申请 ${req?.code || ''} 预算占用单已结清关闭，余额实时返还部门预算池`,
      'success'
    );
  };

  // Scenario 7: 管理者审批决策（支持多级审批链逐级推进 + 终态防篡改保护）
  const decideApproval: PlatformContextValue['decideApproval'] = (
    approvalId,
    decision,
    comment,
    delegateToId
  ) => {
    if (!requireRole(['manager', 'finance', 'admin'], '审批决策')) return;
    const apr = state.approvals.find((a) => a.id === approvalId);
    if (!apr || apr.status !== 'pending') return;

    // 终态防护：报销单已进入核算/付款/归档或已驳回撤回时，严禁审批待办反向篡改状态
    if (apr.targetType === 'exception_approval' || apr.targetType === 'reimbursement') {
      const currentRbm = state.reimbursements.find((r) => r.id === apr.targetId);
      if (
        currentRbm &&
        [
          'approved_for_accounting',
          'accounted',
          'paying',
          'paid',
          'archived',
          'rejected',
          'withdrawn',
        ].includes(currentRbm.status)
      ) {
        pushToast(
          '无法操作该审批待办',
          `关联报销单 ${currentRbm.code} 已处于终态（${currentRbm.status}），系统已阻止状态回写`,
          'warning'
        );
        return;
      }
    }

    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const ts = nowStamp();

    // 预检是否存在多级事前申请下一审批节点，用于精准 Toast 反馈
    const targetReq =
      apr.targetType === 'expense_request'
        ? state.expenseRequests.find((r) => r.id === apr.targetId)
        : undefined;
    const nextPlannedStep =
      decision === 'approved' && targetReq?.plannedApprovalPath
        ? targetReq.plannedApprovalPath.find((s) => s.stepOrder === apr.stepOrder + 1)
        : undefined;

    setState((prev) => {
      let nextRequests = prev.expenseRequests;
      let nextEvents = prev.businessEvents;
      let nextBudgets = prev.budgets;
      let nextReservations = prev.budgetReservations;
      let nextReimbursements = prev.reimbursements;
      let nextApprovals = prev.approvals.map((a) =>
        a.id === approvalId
          ? {
              ...a,
              status: decision,
              comment,
              decidedAt: ts,
              delegatedToId: delegateToId,
              isTimeout: false,
            }
          : a
      );

      // 如果转交，生成给新审批人的待办节点
      if (decision === 'delegated' && delegateToId) {
        nextApprovals = [
          {
            ...apr,
            id: `apr-del-${Date.now()}`,
            approverId: delegateToId,
            stepName: `${apr.stepName}（转交承接）`,
            status: 'pending',
            isTimeout: false,
            comment: undefined,
            decidedAt: undefined,
            createdAt: ts,
          },
          ...nextApprovals,
        ];
      }

      // 联动事前费用申请状态与预算占用（多级审批流逐级推进）
      if (apr.targetType === 'expense_request') {
        const req = prev.expenseRequests.find((r) => r.id === apr.targetId);
        if (req) {
          if (decision === 'approved') {
            const nextStep = req.plannedApprovalPath?.find(
              (s) => s.stepOrder === apr.stepOrder + 1
            );
            if (nextStep) {
              // 尚有下一级审批（如财务复核 / CFO 特批），创建下一级待办，申请单维持 pending_approval
              const totalSteps = req.plannedApprovalPath?.length || nextStep.stepOrder;
              nextApprovals = [
                {
                  id: `apr-step-${nextStep.stepOrder}-${Date.now()}`,
                  targetType: 'expense_request',
                  targetId: req.id,
                  targetCode: req.code,
                  targetTitle: req.title,
                  applicantId: req.applicantId,
                  approverId: nextStep.approverId,
                  stepName: `${nextStep.stepName} (${nextStep.stepOrder}/${totalSteps})`,
                  stepOrder: nextStep.stepOrder,
                  status: 'pending',
                  dueAt: '2026-11-27 18:00',
                  createdAt: ts,
                },
                ...nextApprovals,
              ];
            } else {
              // 终审节点批准 -> 申请正式生效
              nextRequests = prev.expenseRequests.map((r) =>
                r.id === req.id ? { ...r, status: 'approved', updatedAt: ts } : r
              );
              nextEvents = prev.businessEvents.map((e) =>
                e.id === req.businessEventId ? { ...e, status: 'approved' } : e
              );
            }
          } else if (decision === 'rejected') {
            nextRequests = prev.expenseRequests.map((r) =>
              r.id === req.id ? { ...r, status: 'rejected', updatedAt: ts } : r
            );
            nextEvents = prev.businessEvents.map((e) =>
              e.id === req.businessEventId ? { ...e, status: 'cancelled' } : e
            );
            // 审批驳回 -> 自动释放预算占用
            const res = prev.budgetReservations.find((r) => r.id === req.budgetReservationId);
            if (res && res.status === 'active') {
              nextReservations = prev.budgetReservations.map((r) =>
                r.id === res.id
                  ? { ...r, status: 'released', releasedAmount: r.reservedAmount, updatedAt: ts }
                  : r
              );
              nextBudgets = prev.budgets.map((b) =>
                b.id === req.budgetId
                  ? {
                      ...b,
                      reservedAmount: Math.max(0, b.reservedAmount - res.reservedAmount),
                      ledger: [
                        {
                          id: `bl-rej-${Date.now()}`,
                          timestamp: ts,
                          action: 'release_reject',
                          amount: -res.reservedAmount,
                          refCode: req.code,
                          note: `申请被审批驳回，自动释放预算占用 ¥${res.reservedAmount.toLocaleString()}`,
                          operatorName: operator?.name || '审批人',
                        },
                        ...b.ledger,
                      ],
                    }
                  : b
              );
            }
          } else if (decision === 'need_info') {
            nextRequests = prev.expenseRequests.map((r) =>
              r.id === req.id ? { ...r, status: 'need_info', updatedAt: ts } : r
            );
          }
        }
      }

      let nextItems = prev.expenseItems;

      // 联动报销单 / 例外审批状态（含二次终态校验）
      if (apr.targetType === 'exception_approval' || apr.targetType === 'reimbursement') {
        const targetRbm = prev.reimbursements.find((r) => r.id === apr.targetId);
        const isTerminal =
          targetRbm &&
          [
            'approved_for_accounting',
            'accounted',
            'paying',
            'paid',
            'archived',
            'rejected',
            'withdrawn',
          ].includes(targetRbm.status);

        if (targetRbm && !isTerminal) {
          if (decision === 'rejected') {
            nextItems = prev.expenseItems.map((i) =>
              targetRbm.expenseItemIds.includes(i.id)
                ? { ...i, reimbursementId: undefined, status: 'ready' as const }
                : i
            );
            const linkedReq = prev.expenseRequests.find((r) => r.id === targetRbm.expenseRequestId);
            if (linkedReq) {
              nextBudgets = nextBudgets.map((b) =>
                b.id === targetRbm.budgetId
                  ? {
                      ...b,
                      ledger: [
                        {
                          id: `bl-mgr-rej-${Date.now()}`,
                          timestamp: ts,
                          action: 'restore_reservation' as const,
                          amount: 0,
                          refCode: targetRbm.code,
                          note: `管理层拒绝例外/报销审批（${comment}），明细退回事件池，关联申请 ${linkedReq.code} 的事前预算占用继续保留有效`,
                          operatorName: operator?.name || '陈志远',
                        },
                        ...b.ledger,
                      ],
                    }
                  : b
              );
            }
          }

          nextReimbursements = prev.reimbursements.map((r) => {
            if (r.id !== apr.targetId) return r;
            const nextRbmStatus =
              decision === 'approved'
                ? 'pending_finance'
                : decision === 'rejected'
                ? 'rejected'
                : decision === 'need_info'
                ? 'need_info'
                : r.status;
            return {
              ...r,
              status: nextRbmStatus,
              auditLogs: [
                ...r.auditLogs,
                {
                  id: `al-mgr-${Date.now()}`,
                  operatorId: prev.currentUserId,
                  operatorName: operator?.name || '陈志远',
                  operatorRole: operator?.title || '部门总监',
                  action:
                    decision === 'approved'
                      ? '管理层例外审批通过（转财务审核）'
                      : decision === 'rejected'
                      ? '管理层审批拒绝'
                      : decision === 'delegated'
                      ? '审批转交'
                      : '要求补充材料',
                  reason: comment,
                  timestamp: ts,
                },
              ],
            };
          });
        }
      }

      let nextContracts = prev.purchaseContracts;
      let nextSaas = prev.saasSubscriptions;
      let nextTransactions = prev.transactions;
      let nextAccountsPayable = prev.accountsPayable;

      // V1.2 联动采购合同审批（P1-D 终态校验 + P1-B 混合事件防误作废）
      if (apr.targetType === 'purchase_contract') {
        const ctr = prev.purchaseContracts.find((c) => c.id === apr.targetId);
        if (ctr && ctr.status === 'pending_approval') {
          if (decision === 'approved') {
            nextContracts = prev.purchaseContracts.map((c) =>
              c.id === ctr.id ? { ...c, status: 'active' as const } : c
            );
            nextEvents = nextEvents.map((e) =>
              e.id === ctr.businessEventId && e.status === 'pending_approval'
                ? { ...e, status: 'approved' as const }
                : e
            );
          } else if (decision === 'rejected') {
            nextContracts = prev.purchaseContracts.map((c) =>
              c.id === ctr.id ? { ...c, status: 'cancelled' as const } : c
            );
            if (!hasOtherActiveSpendOnEvent(prev, ctr.businessEventId, { contractId: ctr.id })) {
              nextEvents = nextEvents.map((e) =>
                e.id === ctr.businessEventId ? { ...e, status: 'cancelled' as const } : e
              );
            }
            const res = prev.budgetReservations.find((r) => r.id === ctr.budgetReservationId);
            if (res && res.status === 'active') {
              nextReservations = nextReservations.map((r) =>
                r.id === res.id
                  ? { ...r, status: 'released' as const, releasedAmount: r.reservedAmount, updatedAt: ts }
                  : r
              );
              nextBudgets = nextBudgets.map((b) =>
                b.id === ctr.budgetId
                  ? {
                      ...b,
                      reservedAmount: Math.max(0, b.reservedAmount - res.reservedAmount),
                      ledger: [
                        {
                          id: `bl-ctr-rej-${Date.now()}`,
                          timestamp: ts,
                          action: 'release_reject' as const,
                          amount: -res.reservedAmount,
                          refCode: ctr.code,
                          note: `采购合同 ${ctr.code} 审批拒绝，自动释放预算占用 ¥${res.reservedAmount.toLocaleString()}`,
                          operatorName: operator?.name || '审批人',
                        },
                        ...b.ledger,
                      ],
                    }
                  : b
              );
            }
          }
        }
      }

      let nextPaymentInstruments = prev.paymentInstruments;

      // V1.2 联动新购 SaaS 订阅审批 (P0-5 + P1-D 终态校验 + P1-B 混合事件防误作废)
      if (apr.targetType === 'saas_new') {
        const sub = prev.saasSubscriptions.find((s) => s.id === apr.targetId);
        if (sub && sub.status === 'pending_approval') {
          if (decision === 'approved') {
            nextSaas = prev.saasSubscriptions.map((s) =>
              s.id === sub.id ? { ...s, status: 'active' as const } : s
            );
            nextContracts = nextContracts.map((c) =>
              c.id === sub.contractId ? { ...c, status: 'active' as const } : c
            );
            nextEvents = nextEvents.map((e) =>
              e.id === sub.businessEventId && e.status === 'pending_approval'
                ? { ...e, status: 'approved' as const }
                : e
            );
          } else if (decision === 'rejected') {
            nextSaas = prev.saasSubscriptions.map((s) =>
              s.id === sub.id ? { ...s, status: 'cancelled' as const, autoRenew: false } : s
            );
            nextContracts = nextContracts.map((c) =>
              c.id === sub.contractId ? { ...c, status: 'cancelled' as const } : c
            );
            if (
              !hasOtherActiveSpendOnEvent(prev, sub.businessEventId, {
                saasId: sub.id,
                contractId: sub.contractId,
              })
            ) {
              nextEvents = nextEvents.map((e) =>
                e.id === sub.businessEventId ? { ...e, status: 'cancelled' as const } : e
              );
            }
            const res = prev.budgetReservations.find((r) => r.id === sub.budgetReservationId);
            if (res && (res.status === 'active' || res.status === 'partially_settled')) {
              const rel = Math.max(0, res.reservedAmount - res.settledAmount - res.releasedAmount);
              nextReservations = nextReservations.map((r) =>
                r.id === res.id
                  ? {
                      ...r,
                      status: 'released' as const,
                      releasedAmount: Number((r.releasedAmount + rel).toFixed(2)),
                      updatedAt: ts,
                    }
                  : r
              );
              nextBudgets = nextBudgets.map((b) =>
                b.id === sub.budgetId
                  ? {
                      ...b,
                      reservedAmount: Number(Math.max(0, b.reservedAmount - rel).toFixed(2)),
                      ledger: [
                        {
                          id: `bl-saas-new-rej-${Date.now()}`,
                          timestamp: ts,
                          action: 'release_reject' as const,
                          amount: -rel,
                          refCode: sub.code,
                          note: `新购 SaaS 订阅 ${sub.code} 审批拒绝，自动释放预算占用 ¥${rel.toLocaleString()}`,
                          operatorName: operator?.name || '审批人',
                        },
                        ...b.ledger,
                      ],
                    }
                  : b
              );
            }
          }
        }
      }

      // V1.2 联动 SaaS 订阅续费审批（P1-6：保留上一周期历史并创建新周期合同与待付 AP）
      if (apr.targetType === 'saas_renewal') {
        const sub = prev.saasSubscriptions.find((s) => s.id === apr.targetId);
        if (sub && sub.pendingRenewal) {
          const prop = sub.pendingRenewal;
          if (decision === 'approved') {
            const uidRnw = Date.now();
            const resId = `res-saas-rnw-${uidRnw}`;
            const newCtrId = `ctr-saas-rnw-${uidRnw}`;
            const newCtrCode = `CTR-RNW-${String(uidRnw).slice(-4)}`;
            const newRes: BudgetReservation = {
              id: resId,
              budgetId: sub.budgetId,
              expenseRequestId: '',
              businessEventId: sub.businessEventId,
              sourceType: 'saas_subscription',
              sourceRefCode: sub.code,
              contractId: newCtrId,
              saasSubscriptionId: sub.id,
              reservedAmount: prop.proposedAmount,
              settledAmount: 0,
              releasedAmount: 0,
              status: 'active',
              createdAt: ts,
              updatedAt: ts,
            };
            nextReservations = [newRes, ...nextReservations];
            nextBudgets = nextBudgets.map((b) =>
              b.id === sub.budgetId
                ? {
                    ...b,
                    reservedAmount: Number((b.reservedAmount + prop.proposedAmount).toFixed(2)),
                    ledger: [
                      {
                        id: `bl-saas-rnw-${uidRnw}`,
                        timestamp: ts,
                        action: 'reserve' as const,
                        amount: prop.proposedAmount,
                        refCode: sub.code,
                        note: `SaaS 订阅《${sub.softwareName}》续费审批通过，占用续费预算 ¥${prop.proposedAmount.toLocaleString()}（${prop.proposedSeats} 席位）`,
                        operatorName: operator?.name || '审批人',
                      },
                      ...b.ledger,
                    ],
                  }
                : b
            );

            const renewContract: PurchaseContract = {
              id: newCtrId,
              code: newCtrCode,
              title: `${sub.softwareName} 续费协议（${prop.newStartDate} ~ ${prop.newEndDate}）`,
              contractType: 'saas_subscription',
              supplierId: sub.supplierId,
              businessEventId: sub.businessEventId,
              legalEntityId: sub.legalEntityId,
              departmentId: sub.departmentId,
              projectId: sub.projectId,
              ownerId: sub.ownerId,
              budgetId: sub.budgetId,
              budgetReservationId: resId,
              paymentScheduleType: 'recurring',
              paymentScheduleLabel: sub.billingCycleLabel,
              totalAmount: prop.proposedAmount,
              paidAmount: 0,
              startDate: prop.newStartDate,
              endDate: prop.newEndDate,
              status: 'active',
              milestones: [
                {
                  id: `ms-rnw-${uidRnw}`,
                  stageName: '续费周期订阅结算款',
                  dueDate: prop.newStartDate,
                  amount: prop.proposedAmount,
                  ratio: 100,
                  status: sub.paymentMode !== 'corporate_card' ? 'ap_created' : 'scheduled',
                },
              ],
              createdAt: ts.slice(0, 10),
            };
            nextContracts = [renewContract, ...nextContracts];

            let createdRenewApId: string | undefined;
            if (sub.paymentMode !== 'corporate_card') {
              const apId = `ap-saas-rnw-${uidRnw}`;
              createdRenewApId = apId;
              const apCode = `AP-SAAS-${String(uidRnw).slice(-4)}`;
              const renewAp: AccountsPayable = {
                id: apId,
                code: apCode,
                title: `${sub.softwareName} 新周期续费对公应付（${prop.proposedSeats} 席位，延至 ${prop.newEndDate}）`,
                supplierId: sub.supplierId,
                contractId: newCtrId,
                milestoneId: `ms-rnw-${uidRnw}`,
                saasSubscriptionId: sub.id,
                businessEventId: sub.businessEventId,
                legalEntityId: sub.legalEntityId,
                departmentId: sub.departmentId,
                projectId: sub.projectId,
                budgetId: sub.budgetId,
                budgetReservationId: resId,
                categoryId: 'cat-software',
                invoiceIds: [],
                totalAmount: prop.proposedAmount,
                taxAmount: Number((prop.proposedAmount - prop.proposedAmount / 1.06).toFixed(2)),
                paidAmount: 0,
                unpaidAmount: prop.proposedAmount,
                offsetAmount: 0,
                creditMemos: [],
                dueDate: prop.newStartDate,
                paymentPlanNote: `SaaS 续费审批通过自动生成，待对公付款或预付入账后开启新周期摊销`,
                status: 'pending_confirm',
                paymentIds: [],
                createdAt: ts,
                updatedAt: ts,
              };
              nextAccountsPayable = [renewAp, ...nextAccountsPayable];
            }

            const archivedPrevCycle = {
              cycleIndex: (sub.renewalHistory?.length || 0) + 1,
              startDate: sub.startDate,
              endDate: sub.endDate,
              amount: sub.amount,
              seatCount: sub.seatCount,
              amortizedPeriodsCount: sub.amortizedPeriodsCount,
              amortizationPeriods: sub.amortizationPeriods,
              contractId: sub.contractId,
              closedAt: ts,
            };

            nextSaas = prev.saasSubscriptions.map((s) =>
              s.id === sub.id
                ? {
                    ...s,
                    contractId: newCtrId,
                    contractCode: newCtrCode,
                    startDate: prop.newStartDate,
                    endDate: prop.newEndDate,
                    seatCount: prop.proposedSeats,
                    amount: prop.proposedAmount,
                    monthlyAmortizationAmount: Number(
                      (prop.proposedAmount / Math.max(1, s.amortizationPeriods)).toFixed(2)
                    ),
                    usageRatePct: Math.min(
                      100,
                      Math.round((s.activeSeatCount / Math.max(1, prop.proposedSeats)) * 100)
                    ),
                    status: 'renewed' as const,
                    budgetReservationId: resId,
                    pendingRenewal: undefined,
                    amortizedPeriodsCount: 0,
                    prepaidBookedAmount: 0,
                    renewalHistory: [archivedPrevCycle, ...(s.renewalHistory || [])],
                    accountsPayableIds: createdRenewApId
                      ? [...s.accountsPayableIds, createdRenewApId]
                      : s.accountsPayableIds,
                  }
                : s
            );
          } else if (decision === 'rejected') {
            nextSaas = prev.saasSubscriptions.map((s) =>
              s.id === sub.id
                ? {
                    ...s,
                    status: 'renewal_due' as const,
                    pendingRenewal: undefined,
                  }
                : s
            );
          }
        }
      }

      // V1.2 联动企业卡异常交易例外审批（P1-3：驳回恢复卡片额度；批准保留事件顺畅流转）
      if (apr.targetType === 'card_exception') {
        const txn = prev.transactions.find((t) => t.id === apr.targetId);
        if (txn) {
          if (decision === 'rejected' && !txn.cardLimitReleased && txn.paymentInstrumentId) {
            nextPaymentInstruments = prev.paymentInstruments.map((p) =>
              p.id === txn.paymentInstrumentId
                ? {
                    ...p,
                    usedLimit: Number(Math.max(0, p.usedLimit - txn.amount).toFixed(2)),
                    availableLimit: Number(
                      Math.min(p.creditLimit, p.availableLimit + txn.amount).toFixed(2)
                    ),
                  }
                : p
            );
          }
          nextTransactions = prev.transactions.map((t) =>
            t.id === txn.id
              ? decision === 'approved'
                ? {
                    ...t,
                    cardSettlementStatus:
                      !t.businessEventId || (t.requiresInvoiceUpload && !t.invoiceId)
                        ? 'pending_supplement'
                        : 'pending_review',
                    v12MatchState: t.businessEventId ? 'auto_matched' : 'unmatched',
                    conflictDetail: `${t.conflictDetail || ''}（管理层已于 ${ts} 批准例外放行：${comment}）`,
                  }
                : {
                    ...t,
                    cardSettlementStatus: 'voided',
                    isVoided: true,
                    voidedAt: ts,
                    voidReason: `例外审批驳回并释放卡片额度：${comment}`,
                    cardLimitReleased: true,
                    conflictDetail: `${t.conflictDetail || ''}（例外申请已被驳回并恢复卡片额度：${comment}）`,
                  }
              : t
          );
        }
      }

      return {
        ...prev,
        approvals: nextApprovals,
        expenseRequests: nextRequests,
        expenseItems: nextItems,
        businessEvents: nextEvents,
        budgets: nextBudgets,
        budgetReservations: nextReservations,
        reimbursements: nextReimbursements,
        purchaseContracts: nextContracts,
        saasSubscriptions: nextSaas,
        transactions: nextTransactions,
        accountsPayable: nextAccountsPayable,
        paymentInstruments: nextPaymentInstruments,
        auditLogs: appendAudit(
          prev,
          '审批管理',
          `审批决策：${decision}`,
          apr.targetCode,
          `意见：${comment}`
        ),
      };
    });

    const msgMap = {
      approved: nextPlannedStep
        ? `已通过本节点，流转至下一级：${nextPlannedStep.stepName}`
        : `已批准 ${apr.targetCode}`,
      rejected: `已拒绝 ${apr.targetCode}`,
      delegated: `已转交 ${apr.targetCode}`,
      need_info: `已退回补充材料 ${apr.targetCode}`,
    };
    pushToast(
      msgMap[decision],
      nextPlannedStep
        ? `下一级审批人：${nextPlannedStep.approverName}（${nextPlannedStep.approverTitle}）· ${nextPlannedStep.reason}`
        : apr.targetType === 'expense_request' && decision === 'approved'
        ? '多级审批已全部终审通过，员工现可在“我的业务事件 / 费用申请”中模拟完成出差并同步消费'
        : apr.targetType === 'expense_request' && decision === 'rejected'
        ? '预算占用已自动释放返还部门预算池'
        : apr.targetType === 'exception_approval' && decision === 'approved'
        ? '管理层例外审批已通过，单据现已解锁并流转至财务审核队列'
        : '审批过程与意见已写入追溯链',
      decision === 'approved' ? 'success' : decision === 'rejected' ? 'danger' : 'info'
    );
  };

  // 内部统一预算核销与电子档案封装函数（用于银企付款成功或全额冲销借款无需打款时严格守恒预算）
  const applyBudgetSettlementAndArchive = (
    prev: PlatformState,
    rbm: Reimbursement,
    payId: string,
    accountingEntryId: string,
    ts: string,
    extraNotePrefix?: string
  ) => {
    const req = prev.expenseRequests.find((r) => r.id === rbm.expenseRequestId);
    const res = req
      ? prev.budgetReservations.find((r) => r.id === req.budgetReservationId)
      : undefined;
    const remainingReserved =
      res && (res.status === 'active' || res.status === 'partially_settled')
        ? Math.max(0, res.reservedAmount - res.settledAmount - res.releasedAmount)
        : 0;

    const hasPendingEventItems = prev.expenseItems.some(
      (i) =>
        i.businessEventId === rbm.businessEventId &&
        !rbm.expenseItemIds.includes(i.id) &&
        i.status !== 'reimbursed'
    );
    const hasOtherOpenReimbursements = prev.reimbursements.some(
      (r) =>
        r.businessEventId === rbm.businessEventId &&
        r.id !== rbm.id &&
        !['paid', 'archived', 'rejected', 'withdrawn'].includes(r.status)
    );
    const isPartialSettlement =
      Boolean(rbm.isPartialReimbursement) ||
      hasPendingEventItems ||
      hasOtherOpenReimbursements;

    // 财务守恒铁律：企业预算核销严格以企业实报金额（reimbursableAmount）为准，绝不计入员工自付超标差额
    const coPayAmount = round2(
      Math.max(0, Math.min(rbm.totalAmount, rbm.employeeCoPayAmount || 0))
    );
    const enterpriseAmount = getReimbursableAmount(rbm);

    // 严格守恒：总额 - 已使用 - 已占用 = 可用预算
    const reservedToClear = isPartialSettlement
      ? round2(Math.min(enterpriseAmount, remainingReserved))
      : remainingReserved;
    const leftoverToRelease = isPartialSettlement
      ? 0
      : round2(Math.max(0, remainingReserved - enterpriseAmount));
    const overrunAmount = round2(Math.max(0, enterpriseAmount - remainingReserved));

    const nextReservations = res
      ? prev.budgetReservations.map((r) =>
          r.id === res.id
            ? {
                ...r,
                settledAmount: round2(r.settledAmount + enterpriseAmount),
                releasedAmount: round2(r.releasedAmount + leftoverToRelease),
                status: isPartialSettlement ? ('partially_settled' as const) : ('settled' as const),
                updatedAt: ts,
              }
            : r
        )
      : prev.budgetReservations;

    const coPaySuffix =
      coPayAmount > 0 ? `（含员工自付超标差额 ¥${coPayAmount.toLocaleString()}，不计入企业预算）` : '';

    const nextBudgets = prev.budgets.map((b) => {
      if (b.id !== rbm.budgetId) return b;
      const ledgerAction =
        remainingReserved === 0
          ? ('settle_exact' as const)
          : isPartialSettlement
          ? ('partial_settle' as const)
          : leftoverToRelease > 0
          ? ('settle_under_release' as const)
          : overrunAmount > 0
          ? ('settle_over_deduct' as const)
          : ('settle_exact' as const);

      const remainAfterPartial = round2(Math.max(0, remainingReserved - reservedToClear));
      const baseNote =
        remainingReserved === 0
          ? `无事前占用直接报销核销企业实报额 ¥${enterpriseAmount.toLocaleString()}${coPaySuffix}`
          : isPartialSettlement
          ? `部分报销核销企业实报额 ¥${enterpriseAmount.toLocaleString()}${coPaySuffix}，冲减事前占用 ¥${reservedToClear.toLocaleString()}，保留剩余占用 ¥${remainAfterPartial.toLocaleString()} 供同事件后续报销`
          : leftoverToRelease > 0
          ? `终结报销企业实报 ¥${enterpriseAmount.toLocaleString()}${coPaySuffix} 低于剩余占用 ¥${remainingReserved.toLocaleString()}，自动释放结余差额 ¥${leftoverToRelease.toLocaleString()}`
          : overrunAmount > 0
          ? `企业实报 ¥${enterpriseAmount.toLocaleString()}${coPaySuffix} 高于剩余占用 ¥${remainingReserved.toLocaleString()}，追扣可用余额 ¥${overrunAmount.toLocaleString()}`
          : `企业实报与事前占用 ¥${enterpriseAmount.toLocaleString()}${coPaySuffix} 完全一致，完成核销`;

      return {
        ...b,
        reservedAmount: round2(Math.max(0, b.reservedAmount - reservedToClear)),
        usedAmount: round2(b.usedAmount + enterpriseAmount),
        ledger: [
          {
            id: `bl-set-${Date.now()}`,
            timestamp: ts,
            action: ledgerAction,
            amount: enterpriseAmount,
            refCode: rbm.code,
            note: extraNotePrefix ? `${extraNotePrefix}：${baseNote}` : baseNote,
            operatorName: '系统预算引擎',
          },
          ...b.ledger,
        ],
      };
    });

    const nextEvents = prev.businessEvents.map((e) =>
      e.id === rbm.businessEventId
        ? { ...e, status: isPartialSettlement ? ('reimbursing' as const) : ('settled' as const) }
        : e
    );
    const nextItems = prev.expenseItems.map((i) =>
      rbm.expenseItemIds.includes(i.id) ? { ...i, status: 'reimbursed' as const } : i
    );

    const existingArchive = prev.archiveRecords.find((a) => a.reimbursementId === rbm.id);
    if (existingArchive) {
      return {
        nextBudgets,
        nextReservations,
        nextEvents,
        nextItems,
        nextArchives: prev.archiveRecords,
        createdArchiveId: existingArchive.id,
        settledAmountRecorded: enterpriseAmount,
      };
    }

    const arcId = `arc-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
    const linkedInvoiceIds = Array.from(
      new Set(
        prev.expenseItems
          .filter((i) => rbm.expenseItemIds.includes(i.id) && i.invoiceId)
          .map((i) => i.invoiceId as string)
      )
    );

    const archiveRec: ArchiveRecord = {
      id: arcId,
      archiveNo: `ARC-202611-${String(prev.archiveRecords.length + 1).padStart(4, '0')}`,
      businessEventId: rbm.businessEventId,
      expenseRequestId: rbm.expenseRequestId,
      reimbursementId: rbm.id,
      accountingEntryId,
      paymentId: payId,
      invoiceIds: linkedInvoiceIds,
      legalEntityId: rbm.legalEntityId,
      totalAmount: enterpriseAmount,
      archivedAt: ts,
      archivedBy: '电子会计档案引擎',
      integrityHash: `SHA256:${Math.random().toString(16).slice(2, 14)}...${Math.random().toString(16).slice(2, 10)}`,
      retentionYears: 30,
      status: 'archived',
    };

    return {
      nextBudgets,
      nextReservations,
      nextEvents,
      nextItems,
      nextArchives: [archiveRec, ...prev.archiveRecords],
      createdArchiveId: arcId,
      settledAmountRecorded: enterpriseAmount,
    };
  };

  // Scenario 8: 财务核算 -> 借款冲销（含超额硬阻断） + 项目分摊 + 生成会计凭证 + 创建待付款单
  const createAccountingVoucher: PlatformContextValue['createAccountingVoucher'] = (
    reimbursementId,
    advanceOffsetAmount,
    allocations
  ) => {
    if (!requireRole(['finance', 'admin'], '财务核算制证')) return null;
    const rbm = state.reimbursements.find((r) => r.id === reimbursementId);
    if (!rbm) return null;
    if (rbm.status !== 'approved_for_accounting') {
      pushToast(
        '不可对当前状态单据制证',
        `${rbm.code} 当前状态为「${rbm.status}」，仅「审核通过·待核算」单据允许生成凭证`,
        'danger'
      );
      return null;
    }
    const existingVoucher = state.accountingEntries.find(
      (a) => a.id === rbm.accountingEntryId || a.reimbursementId === rbm.id
    );
    if (existingVoucher) {
      pushToast('该报销单已生成会计凭证', `凭证号 ${existingVoucher.voucherNo}，无需重复制证`, 'warning');
      return existingVoucher;
    }
    const emp = state.employees.find((e) => e.id === rbm.applicantId);
    const dept = state.organizations.find((o) => o.id === rbm.departmentId);
    const items = state.expenseItems.filter((i) => rbm.expenseItemIds.includes(i.id));
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const ts = nowStamp();

    // 财务守恒铁律：总账凭证借贷合计、多项目分摊基数、借款冲销上限及银企打款金额一律以企业实报金额（reimbursableAmount）为准
    const coPayAmount = round2(
      Math.max(0, Math.min(rbm.totalAmount, rbm.employeeCoPayAmount || 0))
    );
    const enterpriseTotal = getReimbursableAmount(rbm);
    const coPayNoteTag =
      coPayAmount > 0 ? `（含员工自付超标差额 ¥${coPayAmount.toLocaleString()}）` : '';

    // 严格核对可冲销借款余额，超额冲销直接硬阻断而非静默截断
    const empAdvances = state.employeeAdvances.filter(
      (a) => a.employeeId === rbm.applicantId && a.status !== 'settled' && a.remainingAmount > 0
    );
    const availableAdvanceBalance =
      empAdvances.length > 0
        ? round2(empAdvances.reduce((s, a) => s + a.remainingAmount, 0))
        : emp?.advanceBalance ?? 0;
    const maxAllowedOffset = round2(Math.min(enterpriseTotal, availableAdvanceBalance));
    if (advanceOffsetAmount < 0 || advanceOffsetAmount > maxAllowedOffset + 0.01) {
      pushToast(
        '超额借款冲销已被硬阻断',
        `本次申请冲销 ¥${advanceOffsetAmount.toLocaleString()}，超过允许上限 ¥${maxAllowedOffset.toLocaleString()}（企业实报金额 ¥${enterpriseTotal.toLocaleString()} / 员工未核销借款 ¥${availableAdvanceBalance.toLocaleString()}）`,
        'danger'
      );
      return null;
    }

    const safeOffset = round2(Math.max(0, Math.min(advanceOffsetAmount, maxAllowedOffset)));
    const netPayable = round2(enterpriseTotal - safeOffset);
    const accId = `acc-${Date.now()}`;
    const voucherNo = `PZ-202611-${String(state.accountingEntries.length + 183).padStart(4, '0')}`;
    const payId = `pay-${Date.now()}`;
    const paymentNo = `PAY-202611-${String(state.payments.length + 1).padStart(3, '0')}`;

    const lines: AccountingEntry['lines'] = [];
    let lineNo = 1;
    let totalTax = 0;

    for (const item of items) {
      const cat = state.categories.find((c) => c.id === item.categoryId);
      const itemEnterpriseAmt =
        item.employeeCoPayAmount && item.employeeCoPayAmount > 0
          ? getItemReimbursableAmount(item)
          : coPayAmount > 0 && items.length === 1
          ? enterpriseTotal
          : item.amount;
      const enterpriseRatio = item.amount > 0 ? itemEnterpriseAmt / item.amount : 1;
      const deductibleTax = cat?.taxDeductible ? round2(item.taxAmount * enterpriseRatio) : 0;
      totalTax = round2(totalTax + deductibleTax);
      const netCost = round2(Math.max(0, itemEnterpriseAmt - deductibleTax));

      // 优先使用明细级多项目分摊（1笔费用分摊到多个项目），其次使用整单分摊比例
      const activeAllocs =
        item.projectAllocations && item.projectAllocations.length > 0
          ? item.projectAllocations
          : allocations.length > 0
          ? allocations
          : [{ projectId: item.projectId || rbm.projectId || 'proj-01', ratio: 100, amount: itemEnterpriseAmt }];

      for (const alloc of activeAllocs) {
        const proj = state.projects.find((p) => p.id === alloc.projectId);
        const splitAmt = round2((netCost * alloc.ratio) / 100);
        if (splitAmt <= 0) continue;
        lines.push({
          lineNo: lineNo++,
          direction: 'debit',
          accountCode: cat?.accountCode || '6601.99',
          accountName: cat?.accountName || '营业费用-其他',
          projectCode: proj?.code,
          departmentName: dept?.name || '所属部门',
          summary: `${emp?.name || ''} ${item.merchant}（${proj?.code || '项目'}分摊 ${alloc.ratio}%）${coPayNoteTag}`,
          amount: splitAmt,
        });
      }
    }

    if (totalTax > 0) {
      lines.push({
        lineNo: lineNo++,
        direction: 'debit',
        accountCode: '2221.01.01',
        accountName: '应交税费-应交增值税(进项税额)',
        departmentName: dept?.name || '所属部门',
        summary: `${rbm.code} 符合抵扣条件进项税额${coPayNoteTag}`,
        amount: round2(totalTax),
      });
    }

    // 微调首行确保借贷严格平衡至分（总借方 === 总贷方 === 企业实报金额）
    const sumDebit = round2(lines.reduce((s, l) => s + l.amount, 0));
    const diff = round2(enterpriseTotal - sumDebit);
    if (Math.abs(diff) > 0 && lines.length > 0) {
      lines[0].amount = round2(lines[0].amount + diff);
    }

    if (safeOffset > 0) {
      lines.push({
        lineNo: lineNo++,
        direction: 'credit',
        accountCode: '1221.01',
        accountName: '其他应收款-员工备用金借款',
        departmentName: dept?.name || '所属部门',
        summary: `冲销 ${emp?.name || ''} 历史备用金借款`,
        amount: safeOffset,
      });
    }

    if (netPayable > 0) {
      lines.push({
        lineNo: lineNo++,
        direction: 'credit',
        accountCode: '2241.02',
        accountName: '其他应付款-应付员工报销款',
        departmentName: dept?.name || '所属部门',
        summary: `应付 ${emp?.name || ''} 报销净额${coPayNoteTag}`,
        amount: netPayable,
      });
    }

    const newEntry: AccountingEntry = {
      id: accId,
      voucherNo,
      reimbursementId: rbm.id,
      reimbursementCode: rbm.code,
      legalEntityId: rbm.legalEntityId,
      postingDate: ts.slice(0, 10),
      totalDebit: enterpriseTotal,
      totalCredit: enterpriseTotal,
      advanceOffsetAmount: safeOffset,
      allocations,
      lines,
      status: 'posted',
      createdBy: operator?.name || '赵慧敏',
      createdAt: ts,
    };

    const newPayment: Payment = {
      id: payId,
      paymentNo,
      reimbursementId: rbm.id,
      reimbursementCode: rbm.code,
      accountingEntryId: accId,
      payeeEmployeeId: rbm.applicantId,
      payeeName: emp?.name || '员工',
      bankName: emp?.bankName || '招商银行上海分行',
      bankAccount: emp?.bankAccount || '6225 **** 0000',
      legalEntityId: rbm.legalEntityId,
      amount: netPayable,
      status: netPayable === 0 ? 'paid' : 'pending',
      channel: rbm.legalEntityId === 'le-sh' ? '银企直联-招行CBS' : '银企直联-工行财智',
      scheduledDate: ts.slice(0, 10),
      paidAt: netPayable === 0 ? ts : undefined,
      bankSerialNo: netPayable === 0 ? `OFFSET-${Date.now()}` : undefined,
    };

    setState((prev) => {
      // 全额冲销备用金借款（净应付为 0）时，直接完成预算核销与电子归档；存在实付现金时，预算继续保持占用直到银企付款成功！
      const fullOffsetSettlement =
        netPayable === 0
          ? applyBudgetSettlementAndArchive(
              prev,
              rbm,
              payId,
              accId,
              ts,
              '全额冲销员工备用金（无需银行打款）'
            )
          : null;

      return {
        ...prev,
        accountingEntries: [newEntry, ...prev.accountingEntries],
        payments: [newPayment, ...prev.payments],
        budgets: fullOffsetSettlement ? fullOffsetSettlement.nextBudgets : prev.budgets,
        budgetReservations: fullOffsetSettlement
          ? fullOffsetSettlement.nextReservations
          : prev.budgetReservations,
        businessEvents: fullOffsetSettlement
          ? fullOffsetSettlement.nextEvents
          : prev.businessEvents,
        expenseItems: fullOffsetSettlement ? fullOffsetSettlement.nextItems : prev.expenseItems,
        archiveRecords: fullOffsetSettlement
          ? fullOffsetSettlement.nextArchives
          : prev.archiveRecords,
        employees: prev.employees.map((e) =>
          e.id === rbm.applicantId
            ? { ...e, advanceBalance: Math.max(0, e.advanceBalance - safeOffset) }
            : e
        ),
        employeeAdvances:
          safeOffset > 0
            ? (() => {
                let leftToOffset = safeOffset;
                return prev.employeeAdvances.map((adv) => {
                  if (adv.employeeId !== rbm.applicantId || adv.remainingAmount <= 0 || leftToOffset <= 0) {
                    return adv;
                  }
                  const take = Math.min(adv.remainingAmount, leftToOffset);
                  leftToOffset = Number((leftToOffset - take).toFixed(2));
                  const nextRem = Number((adv.remainingAmount - take).toFixed(2));
                  return {
                    ...adv,
                    offsetAmount: Number((adv.offsetAmount + take).toFixed(2)),
                    remainingAmount: nextRem,
                    status: nextRem <= 0 ? ('settled' as const) : ('partially_offset' as const),
                    offsetHistory: [
                      ...adv.offsetHistory,
                      {
                        reimbursementId: rbm.id,
                        reimbursementCode: rbm.code,
                        amount: take,
                        timestamp: ts,
                      },
                    ],
                  };
                });
              })()
            : prev.employeeAdvances,
        reimbursements: prev.reimbursements.map((r) =>
          r.id === rbm.id
            ? {
                ...r,
                advanceOffsetAmount: safeOffset,
                netPayableAmount: netPayable,
                accountingEntryId: accId,
                paymentId: payId,
                status: netPayable === 0 ? 'archived' : 'accounted',
                budgetSettledAmount: fullOffsetSettlement
                  ? fullOffsetSettlement.settledAmountRecorded
                  : r.budgetSettledAmount,
                archiveRecordId: fullOffsetSettlement
                  ? fullOffsetSettlement.createdArchiveId
                  : r.archiveRecordId,
                auditLogs: [
                  ...r.auditLogs,
                  {
                    id: `al-acc-${Date.now()}`,
                    operatorId: prev.currentUserId,
                    operatorName: operator?.name || '林静',
                    operatorRole: operator?.title || '财务核算',
                    action: `生成会计凭证 ${voucherNo}`,
                    reason:
                      netPayable === 0
                        ? `共 ${lines.length} 条借贷分录，全额冲销借款 ¥${safeOffset.toLocaleString()}，无需现金支付，已直接核销预算并归档`
                        : `共 ${lines.length} 条借贷分录（含进项税 ¥${totalTax.toFixed(2)}，冲销借款 ¥${safeOffset.toLocaleString()}，净应付 ¥${netPayable.toLocaleString()}；付款单 ${paymentNo} 待出纳发起，预算维持占用至打款成功）`,
                    timestamp: ts,
                  },
                ],
              }
            : r
        ),
        auditLogs: appendAudit(
          prev,
          '财务核算',
          netPayable === 0 ? '全额冲销制证并核销归档' : '生成会计凭证并推送待付款单',
          voucherNo,
          `关联报销单 ${rbm.code}，冲销借款 ¥${safeOffset.toLocaleString()}，净应付 ¥${netPayable.toLocaleString()}`
        ),
      };
    });

    pushToast(
      `会计凭证 ${voucherNo} 已生成过账`,
      netPayable === 0
        ? '本单已全额冲销备用金，预算核销与电子归档已同步闭环'
        : `已生成独立付款单 ${paymentNo}（净付 ¥${netPayable.toLocaleString()}），当前报销已入账但尚未付款，请前往“付款管理”执行打款`,
      'success'
    );
    return newEntry;
  };

  // Scenario 8: 付款执行 + 状态推进 + 预算核销差额释放 + 电子档案归档
  const initiateOrAdvancePayment = (paymentId: string) => {
    if (!requireRole(['finance', 'admin'], '执行银企付款')) return;
    const pay = state.payments.find((p) => p.id === paymentId);
    if (!pay || pay.status === 'paid' || pay.status === 'failed') return;
    const ts = nowStamp();
    const nextPayStatus: Payment['status'] = pay.status === 'pending' ? 'processing' : 'paid';

    setState((prev) => {
      const rbm = prev.reimbursements.find((r) => r.id === pay.reimbursementId);
      const settlement =
        nextPayStatus === 'paid' && rbm
          ? applyBudgetSettlementAndArchive(prev, rbm, pay.id, pay.accountingEntryId, ts)
          : null;

      return {
        ...prev,
        payments: prev.payments.map((p) =>
          p.id === paymentId
            ? {
                ...p,
                status: nextPayStatus,
                paidAt: nextPayStatus === 'paid' ? ts : undefined,
                bankSerialNo:
                  nextPayStatus === 'paid'
                    ? `CBS${Date.now().toString().slice(-12)}`
                    : undefined,
                failReason: undefined,
                failedAt: undefined,
              }
            : p
        ),
        reimbursements: prev.reimbursements.map((r) =>
          r.id === pay.reimbursementId
            ? {
                ...r,
                status: nextPayStatus === 'paid' ? 'archived' : 'paying',
                budgetSettledAmount: settlement
                  ? settlement.settledAmountRecorded
                  : r.budgetSettledAmount,
                archiveRecordId: settlement ? settlement.createdArchiveId : r.archiveRecordId,
                auditLogs: [
                  ...r.auditLogs,
                  {
                    id: `al-pay-${Date.now()}`,
                    operatorId: prev.currentUserId,
                    operatorName:
                      prev.employees.find((e) => e.id === prev.currentUserId)?.name || '资金出纳',
                    operatorRole: '资金出纳',
                    action:
                      nextPayStatus === 'paid'
                        ? `银企打款成功（${pay.paymentNo}）并完成预算核销归档`
                        : `已提交银企直联付款（${pay.paymentNo}）`,
                    reason:
                      nextPayStatus === 'paid'
                        ? `银行回执确认到账 ¥${pay.amount.toLocaleString()}，预算由占用转为已使用并封装电子档案`
                        : `已发送至 ${pay.channel}，付款处理中尚未到账，预算继续锁定占用`,
                    timestamp: ts,
                  },
                ],
              }
            : r
        ),
        budgets: settlement ? settlement.nextBudgets : prev.budgets,
        budgetReservations: settlement ? settlement.nextReservations : prev.budgetReservations,
        businessEvents: settlement ? settlement.nextEvents : prev.businessEvents,
        expenseItems: settlement ? settlement.nextItems : prev.expenseItems,
        archiveRecords: settlement ? settlement.nextArchives : prev.archiveRecords,
        auditLogs: appendAudit(
          prev,
          '付款与归档',
          nextPayStatus === 'paid' ? '付款成功并自动归档' : '已推送银企直联付款',
          pay.paymentNo,
          nextPayStatus === 'paid'
            ? `向 ${pay.payeeName} 付款 ¥${pay.amount.toLocaleString()} 成功，已完成预算核销与电子会计归档`
            : `已发送至 ${pay.channel}，等待银行回执`
        ),
      };
    });

    if (nextPayStatus === 'processing') {
      pushToast(
        `付款单 ${pay.paymentNo} 已提交银企直联`,
        '资金处于处理中（未到账），预算仍保持占用状态；确认回执后核销，若银行退票将保持占用不核销',
        'info'
      );
    } else {
      pushToast(
        `付款完成并自动归档：${pay.paymentNo}`,
        `已向 ${pay.payeeName} 支付 ¥${pay.amount.toLocaleString()}，预算已完成核销且电子档案已闭环`,
        'success'
      );
    }
  };

  // 模拟银企付款失败/退票：报销单保持“已制证入账（未付款）”，预算严禁转已使用且维持原事前占用锁定待重发
  const simulatePaymentFailure = (paymentId: string, reason: string) => {
    if (!requireRole(['finance', 'admin'], '模拟付款退票')) return;
    const pay = state.payments.find((p) => p.id === paymentId);
    if (!pay || pay.status === 'paid' || pay.status === 'failed') return;
    const ts = nowStamp();
    const failReason = reason.trim() || '收款人银行卡号异常/户名不符，银行系统自动退票';

    setState((prev) => {
      const rbm = prev.reimbursements.find((r) => r.id === pay.reimbursementId);
      const payee = prev.employees.find((e) => e.id === pay.payeeEmployeeId);
      const targetBudgetId =
        rbm?.budgetId ||
        prev.budgets.find(
          (b) => b.dimension === 'department' && b.departmentId === payee?.departmentId
        )?.id;

      return {
        ...prev,
        payments: prev.payments.map((p) =>
          p.id === paymentId
            ? {
                ...p,
                status: 'failed',
                failReason,
                failedAt: ts,
              }
            : p
        ),
        // 报销单已审核入账，付款失败不撤销报销单，而是回退至 accounted（已制证·未付款），严格区分报销状态与付款状态
        reimbursements: prev.reimbursements.map((r) =>
          r.id === pay.reimbursementId
            ? {
                ...r,
                status: 'accounted',
                auditLogs: [
                  ...r.auditLogs,
                  {
                    id: `al-pfail-${Date.now()}`,
                    operatorId: prev.currentUserId,
                    operatorName: '银企直联通道',
                    operatorRole: '资金系统回执',
                    action: `付款失败退票（${pay.paymentNo}）`,
                    reason: `${failReason}。报销单维持“已制证入账（未付款）”，预算不核销为已使用，原占用继续锁定待重发付款。`,
                    timestamp: ts,
                  },
                ],
              }
            : r
        ),
        // 预算严格守恒：资金未实际出账，usedAmount 不变，reservedAmount 继续锁定不释放，台账显式记录
        budgets: targetBudgetId
          ? prev.budgets.map((b) =>
              b.id === targetBudgetId
                ? {
                    ...b,
                    ledger: [
                      {
                        id: `bl-pfail-${Date.now()}`,
                        timestamp: ts,
                        action: 'payment_failed_hold',
                        amount: 0,
                        refCode: pay.paymentNo,
                        note: `付款单 ${pay.paymentNo}（¥${pay.amount.toLocaleString()}）银企退票失败（${failReason}）：资金未出账故不转“已使用”，继续维持事前占用锁定待重付（可用预算保持守恒，防止额度被重复支用）`,
                        operatorName: '银企资金引擎',
                      },
                      ...b.ledger,
                    ],
                  }
                : b
            )
          : prev.budgets,
        auditLogs: appendAudit(
          prev,
          '付款与资金',
          '银企付款失败退票（预算维持占用锁定）',
          pay.paymentNo,
          `原因：${failReason}；报销单 ${pay.reimbursementCode} 保持已制证未付款状态，预算未核销且维持占用`
        ),
      };
    });

    pushToast(
      `付款失败退票：${pay.paymentNo}`,
      '报销单仍为“已制证入账（未付款）”，预算未核销为已使用，原占用继续锁定；修正账号后可重新发起付款',
      'danger'
    );
  };

  // 付款失败后修正账号并重新发起银企付款
  const retryFailedPayment = (paymentId: string) => {
    if (!requireRole(['finance', 'admin'], '重新发起失败付款')) return;
    const pay = state.payments.find((p) => p.id === paymentId);
    if (!pay || pay.status !== 'failed') return;
    const ts = nowStamp();
    const nextRetry = (pay.retryCount || 0) + 1;

    setState((prev) => {
      const rbm = prev.reimbursements.find((r) => r.id === pay.reimbursementId);
      const payee = prev.employees.find((e) => e.id === pay.payeeEmployeeId);
      const targetBudgetId =
        rbm?.budgetId ||
        prev.budgets.find(
          (b) => b.dimension === 'department' && b.departmentId === payee?.departmentId
        )?.id;

      return {
        ...prev,
        payments: prev.payments.map((p) =>
          p.id === paymentId
            ? {
                ...p,
                status: 'processing',
                failReason: undefined,
                failedAt: undefined,
                retryCount: nextRetry,
                scheduledDate: ts.slice(0, 10),
              }
            : p
        ),
        reimbursements: prev.reimbursements.map((r) =>
          r.id === pay.reimbursementId
            ? {
                ...r,
                status: 'paying',
                auditLogs: [
                  ...r.auditLogs,
                  {
                    id: `al-pretry-${Date.now()}`,
                    operatorId: prev.currentUserId,
                    operatorName:
                      prev.employees.find((e) => e.id === prev.currentUserId)?.name || '资金出纳',
                    operatorRole: '资金出纳',
                    action: `第 ${nextRetry} 次重发银企付款（${pay.paymentNo}）`,
                    reason: '已核验修正收款账号信息并重新推送至银企直联通道，等待银行回执后核销预算',
                    timestamp: ts,
                  },
                ],
              }
            : r
        ),
        budgets: targetBudgetId
          ? prev.budgets.map((b) =>
              b.id === targetBudgetId
                ? {
                    ...b,
                    ledger: [
                      {
                        id: `bl-pretry-${Date.now()}`,
                        timestamp: ts,
                        action: 'payment_retry',
                        amount: 0,
                        refCode: pay.paymentNo,
                        note: `付款单 ${pay.paymentNo} 第 ${nextRetry} 次重新发起银企打款，预算保持锁定等待成功回执核销`,
                        operatorName:
                          prev.employees.find((e) => e.id === prev.currentUserId)?.name || '资金出纳',
                      },
                      ...b.ledger,
                    ],
                  }
                : b
            )
          : prev.budgets,
        auditLogs: appendAudit(
          prev,
          '付款与资金',
          `重发失败付款指令（第 ${nextRetry} 次）`,
          pay.paymentNo,
          `已重新发送至 ${pay.channel}，等待回执`
        ),
      };
    });

    pushToast(
      `已重新发起付款：${pay.paymentNo}`,
      '付款单已恢复至“银企处理中”，点击“确认银行回执并归档”即可完成打款与预算核销',
      'info'
    );
  };

  const batchPayPending = (): number => {
    const targets = state.payments.filter((p) => p.status === 'pending');
    if (targets.length === 0) return 0;
    const targetIds = new Set(targets.map((p) => p.id));
    const targetRbmIds = new Set(targets.map((p) => p.reimbursementId));

    setState((prev) => ({
      ...prev,
      payments: prev.payments.map((p) =>
        targetIds.has(p.id) ? { ...p, status: 'processing' } : p
      ),
      reimbursements: prev.reimbursements.map((r) =>
        targetRbmIds.has(r.id) ? { ...r, status: 'paying' } : r
      ),
      auditLogs: appendAudit(
        prev,
        '付款与归档',
        `批量发起 ${targets.length} 笔银企付款`,
        targets.map((t) => t.paymentNo).join(','),
        `合计 ${targets.reduce((s, t) => s + t.amount, 0)} 元已推送至银企直联通道`
      ),
    }));

    pushToast(`已批量发起 ${targets.length} 笔付款指令`, '请在付款列表中确认银企回执并自动归档', 'success');
    return targets.length;
  };

  const toggleCategoryStatus = (categoryId: string) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === categoryId
          ? { ...c, status: c.status === 'active' ? 'inactive' : 'active' }
          : c
      ),
    }));
    pushToast('已更新费用类型状态', undefined, 'info');
  };

  // V1.1 通用业务 1：业务招待申请（含客户名单、人数、人均标准核验与业务证据）
  const submitHospitalityRequest: PlatformContextValue['submitHospitalityRequest'] = (input) => {
    const ts = nowStamp();
    const emp = state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
    const budget =
      state.budgets.find((b) => b.dimension === 'department' && b.departmentId === emp.departmentId) ||
      state.budgets[0];
    const hospPolicy = state.policies.find(
      (p) => p.policyType === 'hospitality_standard' && p.status === 'active'
    );
    const perCapitaLimit = hospPolicy?.limitAmount ?? 300;
    const perCapitaActual = Math.round(input.estimatedAmount / Math.max(1, input.attendeeCount));
    const isOverStandard = perCapitaActual > perCapitaLimit;

    const seq = String(state.expenseRequests.length + 1).padStart(3, '0');
    const eventId = `evt-hosp-${Date.now()}`;
    const reqId = `req-hosp-${Date.now()}`;
    const resvId = `resv-hosp-${Date.now()}`;
    const itemId = `item-hosp-${Date.now()}`;
    const invId = `inv-hosp-${Date.now()}`;
    const rbmId = `rbm-hosp-${Date.now()}`;
    const aprId = `apr-hosp-${Date.now()}`;

    const event: BusinessEvent = {
      id: eventId,
      code: `EV-HOSP-${seq}`,
      title: `客户商务招待：${input.customerCompany}`,
      type: 'client_hospitality',
      purpose: `${input.purpose}（地点：${input.venue} · 共 ${input.attendeeCount} 人 · 名单：${input.attendees}）`,
      ownerId: emp.id,
      departmentId: emp.departmentId,
      legalEntityId: emp.legalEntityId,
      projectId: input.projectId || state.projects[0]?.id,
      customerName: input.customerCompany,
      destinationCity: input.city,
      startDate: input.eventDate,
      endDate: input.eventDate,
      days: 1,
      status: 'pending_approval',
      createdAt: ts,
      hasGeneratedExpenses: true,
    };

    const snap = createPolicySnapshot(state.policies, input.eventDate, ts);
    const request: ExpenseRequest = {
      id: reqId,
      code: `REQ-HOSP-${seq}`,
      businessEventId: eventId,
      applicantId: emp.id,
      departmentId: emp.departmentId,
      legalEntityId: emp.legalEntityId,
      projectId: event.projectId,
      title: `业务招待申请：${input.customerCompany}（${input.attendeeCount}人）`,
      purpose: input.purpose,
      destinationCity: input.city,
      startDate: input.eventDate,
      endDate: input.eventDate,
      days: 1,
      estimatedBreakdown: [
        {
          categoryId: 'cat-hospitality',
          label: `客户商务招待 (${input.attendeeCount}人)`,
          amount: input.estimatedAmount,
          standardHint: `人均 ¥${perCapitaActual}（标准 ≤ ¥${perCapitaLimit}/人${isOverStandard ? ' · 超标需例外审批' : ''}）`,
        },
      ],
      totalEstimatedAmount: input.estimatedAmount,
      appliedPolicyIds: hospPolicy ? [hospPolicy.id] : [],
      budgetId: budget.id,
      budgetReservationId: resvId,
      status: 'pending_approval',
      policySnapshot: snap,
      hospitalityMeta: {
        customerCompany: input.customerCompany,
        attendees: input.attendees,
        attendeeCount: input.attendeeCount,
        venue: input.venue,
        eventDate: input.eventDate,
        evidenceNote: input.evidenceNote,
      },
      createdAt: ts,
      updatedAt: ts,
    };

    const resv: BudgetReservation = {
      id: resvId,
      budgetId: budget.id,
      expenseRequestId: reqId,
      businessEventId: eventId,
      reservedAmount: input.estimatedAmount,
      settledAmount: 0,
      releasedAmount: 0,
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
    };

    const invNo = String(51000000 + Math.floor(Math.random() * 8999999));
    const invoice: Invoice = {
      id: invId,
      invoiceCode: '031002600811',
      invoiceNumber: invNo,
      type: 'vat_electronic',
      typeLabel: '增值税电子普通发票（餐饮招待）',
      sellerName: input.venue,
      sellerTaxId: '91310115MA1K77201C',
      buyerName: state.enterpriseName,
      issueDate: input.eventDate,
      amount: input.estimatedAmount,
      taxAmount: 0,
      totalAmount: input.estimatedAmount,
      ownerId: emp.id,
      linkedExpenseItemId: itemId,
      ocrConfidence: 0.98,
      verificationStatus: 'verified',
      verificationSource: 'simulated_local_engine',
      attachmentFormat: 'XML+OFD',
      fileName: `招待数电票_${invNo}.xml`,
      uploadedAt: ts,
    };

    const item: ExpenseItem = {
      id: itemId,
      code: `ITEM-HOSP-${seq}`,
      businessEventId: eventId,
      expenseRequestId: reqId,
      reimbursementId: rbmId,
      invoiceId: invId,
      employeeId: emp.id,
      departmentId: emp.departmentId,
      projectId: event.projectId,
      categoryId: 'cat-hospitality',
      merchant: input.venue,
      city: input.city,
      incurredDate: input.eventDate,
      amount: input.estimatedAmount,
      taxAmount: 0,
      quantity: Math.max(1, input.attendeeCount),
      unitLabel: '人',
      businessNote: input.purpose,
      guestNames: `${input.customerCompany}：${input.attendees}`,
      guestCount: input.attendeeCount,
      businessEvidence: input.evidenceNote || '已登记客户单位、接待对象名单及餐饮发票',
      budgetId: budget.id,
      exceptionRequested: isOverStandard,
      exceptionReason: isOverStandard
        ? `人均 ¥${perCapitaActual} 超出标准 ¥${perCapitaLimit}/人，申请商务招待例外审批`
        : undefined,
      status: 'in_reimbursement',
    };

    const reimbursement: Reimbursement = {
      id: rbmId,
      code: `RBM-HOSP-${seq}`,
      title: `客户招待报销：${input.customerCompany}`,
      businessEventId: eventId,
      expenseRequestId: reqId,
      applicantId: emp.id,
      departmentId: emp.departmentId,
      legalEntityId: emp.legalEntityId,
      projectId: event.projectId,
      budgetId: budget.id,
      expenseItemIds: [itemId],
      totalAmount: input.estimatedAmount,
      approvedAmount: input.estimatedAmount,
      advanceOffsetAmount: 0,
      netPayableAmount: input.estimatedAmount,
      riskLevel: isOverStandard ? 'medium' : 'low',
      isAutoPassedCandidate: !isOverStandard,
      isOverBudget: budget.totalAmount - budget.usedAmount - budget.reservedAmount < input.estimatedAmount,
      isOverStandard,
      hasDuplicateInvoice: false,
      hasMissingMaterial: !input.attendees.trim(),
      exceptionRequested: isOverStandard,
      exceptionReason: isOverStandard ? `客户招待人均 ¥${perCapitaActual} 超标申请特批` : undefined,
      status: isOverStandard ? 'pending_exception' : 'pending_finance',
      submittedAt: ts,
      policySnapshot: snap,
      expectedPayDate: '2026-12-02',
      auditLogs: [],
    };

    const managerId =
      emp.managerId ||
      state.employees.find((e) => e.role === 'manager')?.id ||
      'emp-02';

    const approval: Approval = {
      id: aprId,
      targetType: isOverStandard ? 'exception_approval' : 'expense_request',
      targetId: isOverStandard ? rbmId : reqId,
      targetCode: isOverStandard ? reimbursement.code : request.code,
      targetTitle: isOverStandard
        ? `【超标招待例外】${input.customerCompany}（人均 ¥${perCapitaActual}）`
        : request.title,
      applicantId: emp.id,
      approverId: managerId,
      stepName: isOverStandard ? '超标业务招待例外审批' : '业务招待事前审批',
      stepOrder: 1,
      status: 'pending',
      dueAt: '2026-11-27 18:00',
      createdAt: ts,
    };

    setState((prev) => ({
      ...prev,
      businessEvents: [event, ...prev.businessEvents],
      expenseRequests: [request, ...prev.expenseRequests],
      budgetReservations: [resv, ...prev.budgetReservations],
      budgets: prev.budgets.map((b) =>
        b.id === budget.id
          ? {
              ...b,
              reservedAmount: b.reservedAmount + input.estimatedAmount,
              ledger: [
                {
                  id: `led-hosp-${Date.now()}`,
                  timestamp: ts,
                  action: 'reserve',
                  amount: input.estimatedAmount,
                  refCode: request.code,
                  note: `业务招待事前预占：${input.customerCompany}（${input.attendeeCount}人）`,
                  operatorName: emp.name,
                },
                ...b.ledger,
              ],
            }
          : b
      ),
      invoices: [invoice, ...prev.invoices],
      expenseItems: [item, ...prev.expenseItems],
      reimbursements: [reimbursement, ...prev.reimbursements],
      approvals: [approval, ...prev.approvals],
      auditLogs: appendAudit(
        prev,
        '业务招待管理',
        isOverStandard ? '提交超标招待并触发例外审批' : '提交合规业务招待申请',
        request.code,
        `招待客户 ${input.customerCompany}（${input.attendeeCount}人，人均 ¥${perCapitaActual}，标准 ≤ ¥${perCapitaLimit}）`
      ),
    }));

    pushToast(
      isOverStandard
        ? `已提交业务招待（系统识别超标：人均 ¥${perCapitaActual} > ¥${perCapitaLimit}）`
        : `已提交合规业务招待：${input.customerCompany}`,
      isOverStandard
        ? '已自动创建超标例外审批单并同步至管理者与财务审核队列'
        : '预算已预占，单据已进入常规审核链路',
      isOverStandard ? 'warning' : 'success'
    );
    return { request, event, isOverStandard };
  };

  // V1.1 通用业务 2：软件采购与订阅（含年度续费提醒、重复续费自动识别与个人垫付/对公支付区分）
  const submitSoftwareSubscription: PlatformContextValue['submitSoftwareSubscription'] = (input) => {
    const ts = nowStamp();
    const emp = state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
    const budget =
      state.budgets.find((b) => b.dimension === 'department' && b.departmentId === emp.departmentId) ||
      state.budgets[0];
    const normalizedName = input.softwareName.trim().toLowerCase();
    const isDuplicateRenewal =
      state.expenseItems.some(
        (i) =>
          i.subscriptionMeta &&
          i.subscriptionMeta.softwareName.trim().toLowerCase() === normalizedName &&
          i.departmentId === emp.departmentId
      ) ||
      state.expenseRequests.some(
        (r) =>
          r.subscriptionMeta &&
          r.subscriptionMeta.softwareName.trim().toLowerCase() === normalizedName &&
          r.departmentId === emp.departmentId
      );

    const seq = String(state.expenseRequests.length + 1).padStart(3, '0');
    const existingEvent = input.businessEventId
      ? state.businessEvents.find((e) => e.id === input.businessEventId)
      : undefined;
    const eventId = existingEvent?.id || `evt-saas-${Date.now()}`;
    const reqId = `req-saas-${Date.now()}`;
    const resvId = `resv-saas-${Date.now()}`;
    const itemId = `item-saas-${Date.now()}`;
    const invId = `inv-saas-${Date.now()}`;
    const rbmId = `rbm-saas-${Date.now()}`;
    const aprId = `apr-saas-${Date.now()}`;
    const cycleLabel =
      input.billingCycle === 'annual' ? '年度订阅' : input.billingCycle === 'quarterly' ? '季度订阅' : '月度订阅';
    const payModeLabel = input.paymentMode === 'corporate_pay' ? '企业对公支付' : '员工个人垫付';

    const event: BusinessEvent = existingEvent || {
      id: eventId,
      code: `EV-SAAS-${seq}`,
      title: `软件订阅：${input.softwareName}（${input.seatCount}席 · ${cycleLabel}）`,
      type: 'software_subscription',
      purpose: `${input.reason}（供应商：${input.vendorName} · ${payModeLabel} · 下次续费 ${input.renewalDate}）`,
      ownerId: emp.id,
      departmentId: emp.departmentId,
      legalEntityId: emp.legalEntityId,
      projectId: input.projectId || state.projects[0]?.id,
      customerName: input.vendorName,
      destinationCity: '线上订阅',
      startDate: ts.slice(0, 10),
      endDate: input.renewalDate,
      days: input.billingCycle === 'annual' ? 365 : input.billingCycle === 'quarterly' ? 90 : 30,
      status: 'reimbursing',
      createdAt: ts,
      hasGeneratedExpenses: true,
    };

    const snap = createPolicySnapshot(state.policies, ts.slice(0, 10), ts);
    const subMeta = {
      softwareName: input.softwareName,
      vendorName: input.vendorName,
      seatCount: input.seatCount,
      billingCycle: input.billingCycle,
      renewalDate: input.renewalDate,
      paymentMode: input.paymentMode,
      isDuplicateRenewal,
    };

    const request: ExpenseRequest = {
      id: reqId,
      code: `REQ-SAAS-${seq}`,
      businessEventId: eventId,
      applicantId: emp.id,
      departmentId: emp.departmentId,
      legalEntityId: emp.legalEntityId,
      projectId: event.projectId,
      title: `软件订阅采购：${input.softwareName}（${cycleLabel}）`,
      purpose: input.reason,
      destinationCity: '线上订阅',
      startDate: ts.slice(0, 10),
      endDate: input.renewalDate,
      days: event.days,
      estimatedBreakdown: [
        {
          categoryId: 'cat-software',
          label: `${input.softwareName} (${input.seatCount}席位 · ${cycleLabel})`,
          amount: input.amount,
          standardHint: isDuplicateRenewal
            ? '检测到同部门重复订阅风险 · 需例外确认'
            : `${payModeLabel} · 续费提醒 ${input.renewalDate}`,
        },
      ],
      totalEstimatedAmount: input.amount,
      appliedPolicyIds: [],
      budgetId: budget.id,
      budgetReservationId: resvId,
      status: 'pending_approval',
      policySnapshot: snap,
      subscriptionMeta: subMeta,
      createdAt: ts,
      updatedAt: ts,
    };

    const resv: BudgetReservation = {
      id: resvId,
      budgetId: budget.id,
      expenseRequestId: reqId,
      businessEventId: eventId,
      reservedAmount: input.amount,
      settledAmount: 0,
      releasedAmount: 0,
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
    };

    const invNo = String(62000000 + Math.floor(Math.random() * 8999999));
    const taxAmt = Number((input.amount - input.amount / 1.06).toFixed(2));
    const invoice: Invoice = {
      id: invId,
      invoiceCode: '031002600922',
      invoiceNumber: invNo,
      type: 'vat_electronic',
      typeLabel: '增值税电子专用发票（软件技术服务）',
      sellerName: input.vendorName,
      sellerTaxId: '91310115MA1K99881X',
      buyerName: state.enterpriseName,
      issueDate: ts.slice(0, 10),
      amount: Number((input.amount - taxAmt).toFixed(2)),
      taxAmount: taxAmt,
      totalAmount: input.amount,
      ownerId: emp.id,
      linkedExpenseItemId: itemId,
      ocrConfidence: 0.99,
      verificationStatus: 'verified',
      verificationSource: 'simulated_local_engine',
      attachmentFormat: 'XML+OFD',
      fileName: `软件订阅专票_${invNo}.xml`,
      uploadedAt: ts,
    };

    const item: ExpenseItem = {
      id: itemId,
      code: `ITEM-SAAS-${seq}`,
      businessEventId: eventId,
      expenseRequestId: reqId,
      reimbursementId: rbmId,
      invoiceId: invId,
      employeeId: emp.id,
      departmentId: emp.departmentId,
      projectId: event.projectId,
      categoryId: 'cat-software',
      merchant: `${input.softwareName} (${input.vendorName})`,
      city: '线上订阅',
      incurredDate: ts.slice(0, 10),
      amount: input.amount,
      taxAmount: taxAmt,
      quantity: input.seatCount,
      unitLabel: '单',
      businessNote: `${cycleLabel} · ${payModeLabel} · 续费日 ${input.renewalDate} · ${input.reason}`,
      businessEvidence: `软件采购订阅单 ${request.code} · 席位 ${input.seatCount} · 续费提醒 ${input.renewalDate}`,
      subscriptionMeta: subMeta,
      budgetId: budget.id,
      status: 'in_reimbursement',
    };

    const reimbursement: Reimbursement = {
      id: rbmId,
      code: `RBM-SAAS-${seq}`,
      title: `软件订阅${input.paymentMode === 'corporate_pay' ? '对公付款' : '个人垫付报销'}：${input.softwareName}`,
      businessEventId: eventId,
      expenseRequestId: reqId,
      applicantId: emp.id,
      departmentId: emp.departmentId,
      legalEntityId: emp.legalEntityId,
      projectId: event.projectId,
      budgetId: budget.id,
      expenseItemIds: [itemId],
      totalAmount: input.amount,
      approvedAmount: input.amount,
      advanceOffsetAmount: 0,
      netPayableAmount: input.amount,
      riskLevel: isDuplicateRenewal ? 'high' : input.amount > 5000 ? 'medium' : 'low',
      isAutoPassedCandidate: !isDuplicateRenewal && input.amount <= 5000,
      isOverBudget: budget.totalAmount - budget.usedAmount - budget.reservedAmount < input.amount,
      isOverStandard: isDuplicateRenewal || input.amount > 5000,
      hasDuplicateInvoice: false,
      hasMissingMaterial: false,
      exceptionRequested: isDuplicateRenewal,
      exceptionReason: isDuplicateRenewal ? `系统检测到 ${input.softwareName} 重复订阅预警，申请核实确认` : undefined,
      status: isDuplicateRenewal ? 'pending_exception' : 'pending_finance',
      submittedAt: ts,
      policySnapshot: snap,
      expectedPayDate: '2026-12-03',
      auditLogs: [],
    };

    // P1-4 打通：当员工选择「企业对公支付」软件订阅时，直接纳入 V1.2 SaaS 订阅台账与采购合同，绝不误生成员工个人报销单！
    if (input.paymentMode === 'corporate_pay') {
      const matchedSup =
        state.suppliers.find((s) => s.name.includes(input.vendorName) || input.vendorName.includes(s.name)) ||
        state.suppliers[0];
      const periods = input.billingCycle === 'annual' ? 12 : input.billingCycle === 'quarterly' ? 3 : 1;
      const uidSw = Date.now();
      const subId = `saas-emp-${uidSw}`;
      const subCode = `SUB-EMP-${String(uidSw).slice(-4)}`;
      const ctrId = `ctr-saas-emp-${uidSw}`;
      const ctrCode = `CTR-SAAS-${String(uidSw).slice(-4)}`;

      const saasContract: PurchaseContract = {
        id: ctrId,
        code: ctrCode,
        title: `${input.softwareName} 企业对公订阅合同（员工发起）`,
        contractType: 'saas_subscription',
        supplierId: matchedSup?.id || 'sup-03',
        businessEventId: eventId,
        expenseRequestId: reqId,
        legalEntityId: emp.legalEntityId,
        departmentId: emp.departmentId,
        projectId: event.projectId,
        ownerId: emp.id,
        budgetId: budget.id,
        budgetReservationId: resvId,
        paymentScheduleType: 'recurring',
        paymentScheduleLabel: cycleLabel,
        totalAmount: input.amount,
        paidAmount: 0,
        startDate: ts.slice(0, 10),
        endDate: input.renewalDate,
        status: 'pending_approval',
        milestones: [
          {
            id: `ms-emp-saas-${uidSw}`,
            stageName: '首周期企业对公订阅款',
            dueDate: ts.slice(0, 10),
            amount: input.amount,
            ratio: 100,
            status: 'scheduled',
          },
        ],
        createdAt: ts.slice(0, 10),
      };

      const newSaasSub: SaasSubscription = {
        id: subId,
        code: subCode,
        softwareName: input.softwareName.trim(),
        categoryLabel: '研发与业务软件订阅',
        supplierId: matchedSup?.id || 'sup-03',
        vendorName: input.vendorName.trim() || matchedSup?.name || '软件供应商',
        contractId: ctrId,
        contractCode: ctrCode,
        businessEventId: eventId,
        billingCycle: input.billingCycle,
        billingCycleLabel: cycleLabel,
        startDate: ts.slice(0, 10),
        endDate: input.renewalDate,
        autoRenew: true,
        seatCount: input.seatCount,
        activeSeatCount: input.seatCount,
        usageRatePct: 100,
        inactiveDaysAvg: 0,
        amount: input.amount,
        monthlyAmortizationAmount: Number((input.amount / periods).toFixed(2)),
        amortizationPeriods: periods,
        amortizedPeriodsCount: 0,
        prepaidBookedAmount: 0,
        refundedAmount: 0,
        departmentId: emp.departmentId,
        legalEntityId: emp.legalEntityId,
        projectId: event.projectId,
        budgetId: budget.id,
        budgetReservationId: resvId,
        paymentMode: 'supplier_ap',
        ownerId: emp.id,
        status: 'pending_approval',
        overlapReason: isDuplicateRenewal
          ? `检测到同部门已有 ${input.softwareName} 在途/有效订阅，疑似重复订阅`
          : undefined,
        renewalHistory: [],
        seatAdjustments: [],
        amortizationVoucherIds: [],
        accountsPayableIds: [],
        createdAt: ts,
      };

      const managerIdSw =
        emp.managerId || state.employees.find((e) => e.role === 'manager')?.id || 'emp-02';
      const saasApproval: Approval = {
        id: aprId,
        targetType: 'saas_new',
        targetId: subId,
        targetCode: subCode,
        targetTitle: isDuplicateRenewal
          ? `【重复订阅预警】${input.softwareName}（企业对公 · ¥${input.amount.toLocaleString()}）`
          : `新购 SaaS 企业对公订阅审批：${input.softwareName}（${input.seatCount} 席 · ¥${input.amount.toLocaleString()}）`,
        applicantId: emp.id,
        approverId: managerIdSw,
        stepName: isDuplicateRenewal ? '重复 SaaS 订阅例外审批' : '新购 SaaS 订阅审批',
        stepOrder: 1,
        status: 'pending',
        dueAt: '2026-11-28 18:00',
        createdAt: ts,
      };

      setState((prev) => ({
        ...prev,
        businessEvents: existingEvent
          ? prev.businessEvents
          : [{ ...event, status: 'pending_approval' }, ...prev.businessEvents],
        expenseRequests: [request, ...prev.expenseRequests],
        purchaseContracts: [saasContract, ...prev.purchaseContracts],
        saasSubscriptions: [newSaasSub, ...prev.saasSubscriptions],
        budgetReservations: [
          { ...resv, sourceType: 'saas_subscription', sourceRefCode: subCode, saasSubscriptionId: subId, contractId: ctrId },
          ...prev.budgetReservations,
        ],
        budgets: prev.budgets.map((b) =>
          b.id === budget.id
            ? {
                ...b,
                reservedAmount: Number((b.reservedAmount + input.amount).toFixed(2)),
                ledger: [
                  {
                    id: `led-saas-${uidSw}`,
                    timestamp: ts,
                    action: 'reserve',
                    amount: input.amount,
                    refCode: subCode,
                    note: `员工发起企业对公 SaaS 订阅《${input.softwareName}》占用预算（已归入 SaaS 订阅台账，不生成个人报销单）`,
                    operatorName: emp.name,
                  },
                  ...b.ledger,
                ],
              }
            : b
        ),
        approvals: [saasApproval, ...prev.approvals],
        auditLogs: appendAudit(
          prev,
          'SaaS 订阅管理',
          '员工发起企业对公 SaaS 订阅并同步至 V1.2 台账',
          subCode,
          `${input.softwareName}（${input.seatCount}席 · ¥${input.amount.toLocaleString()} · 合同 ${ctrCode}，未生成个人报销单）`
        ),
      }));

      pushToast(
        `已提交企业对公 SaaS 订阅 ${subCode}`,
        '已同步写入 V1.2 SaaS 订阅台账与采购合同并路由管理层审批（绝不走员工报销打款）',
        isDuplicateRenewal ? 'warning' : 'success'
      );
      return { request, event, isDuplicateRenewal };
    }

    const managerId =
      emp.managerId || state.employees.find((e) => e.role === 'manager')?.id || 'emp-02';
    const approval: Approval = {
      id: aprId,
      targetType: isDuplicateRenewal ? 'exception_approval' : 'expense_request',
      targetId: isDuplicateRenewal ? rbmId : reqId,
      targetCode: isDuplicateRenewal ? reimbursement.code : request.code,
      targetTitle: isDuplicateRenewal
        ? `【重复续费预警】${input.softwareName}（${input.vendorName}）`
        : request.title,
      applicantId: emp.id,
      approverId: managerId,
      stepName: isDuplicateRenewal ? '重复软件订阅例外审批' : '软件采购部门审批',
      stepOrder: 1,
      status: 'pending',
      dueAt: '2026-11-27 18:00',
      createdAt: ts,
    };

    setState((prev) => ({
      ...prev,
      businessEvents: existingEvent ? prev.businessEvents : [event, ...prev.businessEvents],
      expenseRequests: [request, ...prev.expenseRequests],
      budgetReservations: [resv, ...prev.budgetReservations],
      budgets: prev.budgets.map((b) =>
        b.id === budget.id
          ? {
              ...b,
              reservedAmount: b.reservedAmount + input.amount,
              ledger: [
                {
                  id: `led-saas-${Date.now()}`,
                  timestamp: ts,
                  action: 'reserve',
                  amount: input.amount,
                  refCode: request.code,
                  note: `软件订阅预算占用：${input.softwareName}（${cycleLabel} · ${payModeLabel}）`,
                  operatorName: emp.name,
                },
                ...b.ledger,
              ],
            }
          : b
      ),
      invoices: [invoice, ...prev.invoices],
      expenseItems: [item, ...prev.expenseItems],
      reimbursements: [reimbursement, ...prev.reimbursements],
      approvals: [approval, ...prev.approvals],
      auditLogs: appendAudit(
        prev,
        '软件采购订阅',
        isDuplicateRenewal ? '识别重复续费预警并提交' : '提交软件采购订阅申请',
        request.code,
        `${input.softwareName}（${input.vendorName} · ${input.seatCount}席 · ¥${input.amount.toLocaleString()} · 续费日 ${input.renewalDate}）`
      ),
    }));

    pushToast(
      isDuplicateRenewal
        ? `系统识别重复续费风险：${input.softwareName}`
        : `已提交软件订阅：${input.softwareName}`,
      isDuplicateRenewal
        ? '检测到同部门已有相同软件有效订阅，已自动标红并转例外审核'
        : `已纳入持续性续费提醒（${input.renewalDate}），预算已实时占用`,
      isDuplicateRenewal ? 'warning' : 'success'
    );
    return { request, event, isDuplicateRenewal };
  };

  // V1.1 通用业务 3：日常办公费用极速报销（小额 ≤ ¥300 自动标记低风险直通）
  const submitQuickDailyExpense: PlatformContextValue['submitQuickDailyExpense'] = (input) => {
    const ts = nowStamp();
    const emp = state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
    const budget =
      state.budgets.find((b) => b.dimension === 'department' && b.departmentId === emp.departmentId) ||
      state.budgets[0];
    const cat = state.categories.find((c) => c.id === input.categoryId) || state.categories[0];
    const isFastTrack = input.amount <= 300 && (input.hasInvoice || !cat.requiresInvoice);
    const seq = String(state.reimbursements.length + 1).padStart(3, '0');
    const eventId = `evt-daily-${Date.now()}`;
    const itemId = `item-daily-${Date.now()}`;
    const invId = input.hasInvoice ? `inv-daily-${Date.now()}` : undefined;
    const rbmId = `rbm-daily-${Date.now()}`;

    const event: BusinessEvent = {
      id: eventId,
      code: `EV-DAY-${seq}`,
      title: `日常费用：${cat.name}（${input.merchant}）`,
      type: 'daily_operation',
      purpose: input.note || `日常${cat.name}快捷报销`,
      ownerId: emp.id,
      departmentId: emp.departmentId,
      legalEntityId: emp.legalEntityId,
      projectId: input.projectId,
      destinationCity: '本地办公',
      startDate: input.incurredDate,
      endDate: input.incurredDate,
      days: 1,
      status: 'reimbursing',
      createdAt: ts,
      hasGeneratedExpenses: true,
    };

    const taxRate = cat.taxDeductible ? cat.defaultTaxRate : 0;
    const taxAmt = taxRate > 0 ? Number((input.amount - input.amount / (1 + taxRate)).toFixed(2)) : 0;
    const invNo = String(73000000 + Math.floor(Math.random() * 8999999));
    const invoice: Invoice | null = invId
      ? {
          id: invId,
          invoiceCode: '031002600310',
          invoiceNumber: invNo,
          type: 'vat_electronic',
          typeLabel: '增值税电子普通发票',
          sellerName: input.merchant,
          sellerTaxId: '91310115MA1K44210D',
          buyerName: state.enterpriseName,
          issueDate: input.incurredDate,
          amount: Number((input.amount - taxAmt).toFixed(2)),
          taxAmount: taxAmt,
          totalAmount: input.amount,
          ownerId: emp.id,
          linkedExpenseItemId: itemId,
          ocrConfidence: 0.99,
          verificationStatus: 'verified',
          verificationSource: 'simulated_local_engine',
          attachmentFormat: 'PDF',
          fileName: `日常凭证_${invNo}.pdf`,
          uploadedAt: ts,
        }
      : null;

    const item: ExpenseItem = {
      id: itemId,
      code: `ITEM-DAY-${seq}`,
      businessEventId: eventId,
      reimbursementId: rbmId,
      invoiceId: invId,
      employeeId: emp.id,
      departmentId: emp.departmentId,
      projectId: input.projectId,
      categoryId: cat.id,
      merchant: input.merchant,
      city: '本地办公',
      incurredDate: input.incurredDate,
      amount: input.amount,
      taxAmount: taxAmt,
      quantity: 1,
      unitLabel: '单',
      businessNote: input.note || `日常${cat.name}`,
      budgetId: budget.id,
      needsSupplement: cat.requiresInvoice && !input.hasInvoice,
      status: 'in_reimbursement',
    };

    const snap = createPolicySnapshot(state.policies, input.incurredDate, ts);
    const reimbursement: Reimbursement = {
      id: rbmId,
      code: `RBM-DAY-${seq}`,
      title: `${isFastTrack ? '【小额极速】' : ''}${cat.name} - ${input.merchant}`,
      businessEventId: eventId,
      applicantId: emp.id,
      departmentId: emp.departmentId,
      legalEntityId: emp.legalEntityId,
      projectId: input.projectId,
      budgetId: budget.id,
      expenseItemIds: [itemId],
      totalAmount: input.amount,
      approvedAmount: input.amount,
      advanceOffsetAmount: 0,
      netPayableAmount: input.amount,
      riskLevel: isFastTrack ? 'low' : !input.hasInvoice && cat.requiresInvoice ? 'high' : 'low',
      isAutoPassedCandidate: isFastTrack,
      isOverBudget: budget.totalAmount - budget.usedAmount - budget.reservedAmount < input.amount,
      isOverStandard: false,
      hasDuplicateInvoice: false,
      hasMissingMaterial: cat.requiresInvoice && !input.hasInvoice,
      status: 'pending_finance',
      submittedAt: ts,
      policySnapshot: snap,
      expectedPayDate: '2026-11-28',
      auditLogs: [],
    };

    setState((prev) => ({
      ...prev,
      businessEvents: [event, ...prev.businessEvents],
      invoices: invoice ? [invoice, ...prev.invoices] : prev.invoices,
      expenseItems: [item, ...prev.expenseItems],
      reimbursements: [reimbursement, ...prev.reimbursements],
      auditLogs: appendAudit(
        prev,
        '日常办公极速报销',
        isFastTrack ? '小额快速通道提交' : '日常费用提交',
        reimbursement.code,
        `${cat.name} ¥${input.amount.toLocaleString()}（${input.merchant}）`
      ),
    }));

    pushToast(
      isFastTrack
        ? `小额快速通道提交成功：${reimbursement.code}`
        : `日常费用已提交：${reimbursement.code}`,
      isFastTrack ? '≤¥300 且凭证齐备，已进入财务低风险批量直通队列' : '已同步推送财务审核工作台',
      'success'
    );
    return { reimbursement, event, isFastTrack };
  };

  // V1.1 通用业务 4：员工备用金与借款申请
  const createEmployeeAdvance: PlatformContextValue['createEmployeeAdvance'] = (input) => {
    const ts = nowStamp();
    const emp = state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
    const typeLabels: Record<EmployeeAdvance['type'], string> = {
      petty_cash: '日常备用金',
      travel_advance: '差旅备用金借款',
      corporate_prepay: '企业对公预付款',
    };
    const adv: EmployeeAdvance = {
      id: `adv-${Date.now()}`,
      code: `ADV-202611-${String(state.employeeAdvances.length + 1).padStart(3, '0')}`,
      employeeId: emp.id,
      departmentId: emp.departmentId,
      legalEntityId: emp.legalEntityId,
      type: input.type,
      typeLabel: typeLabels[input.type],
      purpose: input.purpose,
      amount: input.amount,
      offsetAmount: 0,
      remainingAmount: input.amount,
      requestedAt: ts.slice(0, 10),
      dueDate: input.dueDate,
      status: 'active',
      offsetHistory: [],
    };

    setState((prev) => ({
      ...prev,
      employeeAdvances: [adv, ...prev.employeeAdvances],
      employees: prev.employees.map((e) =>
        e.id === emp.id ? { ...e, advanceBalance: e.advanceBalance + input.amount } : e
      ),
      auditLogs: appendAudit(
        prev,
        '备用金与借款',
        '发放员工备用金借款',
        adv.code,
        `${emp.name} 申请 ${adv.typeLabel} ¥${input.amount.toLocaleString()}，约定归还/核销日 ${input.dueDate}`
      ),
    }));

    pushToast(
      `备用金 ${adv.code} 已入账（¥${input.amount.toLocaleString()}）`,
      '个人未核销借款余额已实时同步，后续报销核算时可直接冲销',
      'success'
    );
    return adv;
  };

  // V1.1 员工借款/备用金余额退回（归还未使用现金/银行转账，不触发费用预算核销）
  const refundEmployeeAdvance: PlatformContextValue['refundEmployeeAdvance'] = (
    advanceId,
    amount,
    channel,
    note
  ) => {
    const adv = state.employeeAdvances.find((a) => a.id === advanceId);
    if (!adv) return false;
    if (adv.status === 'settled' || adv.remainingAmount <= 0) {
      pushToast('该借款已结清', `${adv.code} 剩余未核销金额为 ¥0，无需退回`, 'warning');
      return false;
    }
    if (amount <= 0 || amount > adv.remainingAmount + 0.01) {
      pushToast(
        '退回金额超限已被阻断',
        `输入退回金额 ¥${amount.toLocaleString()} 超过当前剩余未核销借款 ¥${adv.remainingAmount.toLocaleString()}`,
        'danger'
      );
      return false;
    }

    const ts = nowStamp();
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const safeRefund = Number(Math.min(amount, adv.remainingAmount).toFixed(2));
    const nextRemaining = Number(Math.max(0, adv.remainingAmount - safeRefund).toFixed(2));

    setState((prev) => ({
      ...prev,
      employeeAdvances: prev.employeeAdvances.map((a) =>
        a.id === advanceId
          ? {
              ...a,
              refundedAmount: Number(((a.refundedAmount || 0) + safeRefund).toFixed(2)),
              remainingAmount: nextRemaining,
              status: nextRemaining === 0 ? 'settled' : 'partially_offset',
              refundHistory: [
                ...(a.refundHistory || []),
                {
                  id: `ref-${Date.now()}`,
                  amount: safeRefund,
                  channel: channel || '对公收款银行转账退回',
                  timestamp: ts,
                  note: note || '员工退回未使用备用金余款',
                  operatorName: operator?.name || '员工',
                },
              ],
            }
          : a
      ),
      employees: prev.employees.map((e) =>
        e.id === adv.employeeId
          ? { ...e, advanceBalance: Number(Math.max(0, e.advanceBalance - safeRefund).toFixed(2)) }
          : e
      ),
      auditLogs: appendAudit(
        prev,
        '备用金与借款',
        '员工退回多余借款余额',
        adv.code,
        `通过「${channel || '银行转账'}」退回余款 ¥${safeRefund.toLocaleString()}，剩余未核销 ¥${nextRemaining.toLocaleString()}（仅冲减往来借款余额，不重复核销费用预算）`
      ),
    }));

    pushToast(
      `已登记借款退回 ${adv.code}（¥${safeRefund.toLocaleString()}）`,
      nextRemaining === 0
        ? '该笔借款余额已清零并标记为已结清'
        : `剩余未核销借款余额：¥${nextRemaining.toLocaleString()}`,
      'success'
    );
    return true;
  };

  // V1.1 财务批量退回 / 批量要求补充材料（原子单次 setState + RBAC 权限拦截）
  const batchDecideFinanceAudit: PlatformContextValue['batchDecideFinanceAudit'] = (
    reimbursementIds,
    decision,
    reason
  ) => {
    if (!requireRole(['finance', 'admin'], '财务批量退回/补件')) return 0;
    const targets = state.reimbursements.filter(
      (r) =>
        reimbursementIds.includes(r.id) &&
        (r.status === 'pending_finance' || r.status === 'pending_exception' || r.status === 'need_info')
    );
    if (targets.length === 0) {
      pushToast('未选中可批量处理的待审单据', undefined, 'warning');
      return 0;
    }

    const targetIdSet = new Set(targets.map((t) => t.id));
    const releasedItemIds = new Set(
      decision === 'reject' ? targets.flatMap((t) => t.expenseItemIds) : []
    );
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const ts = nowStamp();
    const actionLabel = decision === 'reject' ? '财务批量驳回' : '财务批量要求补充材料';
    const nextStatus: Reimbursement['status'] = decision === 'reject' ? 'rejected' : 'need_info';

    setState((prev) => ({
      ...prev,
      expenseItems:
        decision === 'reject'
          ? prev.expenseItems.map((i) =>
              releasedItemIds.has(i.id)
                ? { ...i, reimbursementId: undefined, status: 'ready' as const }
                : i
            )
          : prev.expenseItems,
      approvals: prev.approvals.map((a) =>
        targetIdSet.has(a.targetId) && a.status === 'pending'
          ? {
              ...a,
              status: decision === 'reject' ? ('rejected' as const) : ('need_info' as const),
              decidedAt: ts,
              comment: `${actionLabel}（${reason}），未决例外待办同步关闭`,
            }
          : a
      ),
      reimbursements: prev.reimbursements.map((r) =>
        targetIdSet.has(r.id)
          ? {
              ...r,
              status: nextStatus,
              auditLogs: [
                ...r.auditLogs,
                {
                  id: `al-bdec-${Date.now()}-${r.id}`,
                  operatorId: prev.currentUserId,
                  operatorName: operator?.name || '林静',
                  operatorRole: operator?.title || '财务审核经理',
                  action: actionLabel,
                  reason,
                  timestamp: ts,
                },
              ],
            }
          : r
      ),
      auditLogs: appendAudit(
        prev,
        '财务审核',
        `${actionLabel} ${targets.length} 笔单据`,
        targets.map((t) => t.code).join(','),
        reason
      ),
    }));

    pushToast(
      `已批量${decision === 'reject' ? '驳回退回' : '要求补充材料'} ${targets.length} 笔单据`,
      reason,
      'info'
    );
    return targets.length;
  };

  // V1.1 制度导入：严格落库为草稿（pending confirmation），绝不绕过财务直接生效
  const importPolicyDrafts: PlatformContextValue['importPolicyDrafts'] = (drafts, docTitle) => {
    if (!requireRole(['finance', 'admin'], '导入费用制度草稿')) return 0;
    if (drafts.length === 0) return 0;
    const normalizedDrafts: ExpensePolicy[] = drafts.map((d) => ({
      ...d,
      status: 'draft',
      history: [
        {
          version: d.version,
          updatedAt: nowStamp(),
          updatedBy: 'AI 制度导入助手（待财务确认）',
          summary: `从《${docTitle}》提取入库为草稿，需财务复核测试后发布`,
        },
      ],
    }));

    setState((prev) => ({
      ...prev,
      policies: [...normalizedDrafts, ...prev.policies],
      auditLogs: appendAudit(
        prev,
        '费用规则中心',
        '导入制度草案（待确认）',
        `${normalizedDrafts.length}条草稿`,
        `从《${docTitle}》提取 ${normalizedDrafts.length} 条规则草稿，仅在沙箱生效，未发布至生产`
      ),
    }));

    pushToast(
      `已导入 ${normalizedDrafts.length} 条待确认规则草稿`,
      '所有导入规则均处于草稿隔离态，可在右侧沙箱试算确认后再正式发布',
      'success'
    );
    return normalizedDrafts.length;
  };

  // V1.1 电子凭证中心：模拟批量导入 3 张电子发票（含 XML 预览与防重校验）
  const batchImportSimulatedInvoices = () => {
    const ts = nowStamp();
    const emp = state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
    const rand = Math.floor(1000 + Math.random() * 8999);
    const batch: Invoice[] = [
      {
        id: `inv-batch-1-${Date.now()}`,
        invoiceCode: '031002600811',
        invoiceNumber: `9018${rand}`,
        type: 'vat_electronic',
        typeLabel: '数电增值税专用发票',
        sellerName: '北京华贸丽思卡尔顿酒店有限公司',
        sellerTaxId: '91110105MA0021903A',
        buyerName: state.enterpriseName,
        issueDate: ts.slice(0, 10),
        amount: 1132.08,
        taxAmount: 67.92,
        totalAmount: 1200,
        ownerId: emp.id,
        ocrConfidence: 0.99,
        verificationStatus: 'verified',
        verificationSource: 'simulated_local_engine',
        attachmentFormat: 'XML+OFD',
        fileName: `酒店数电票_9018${rand}.xml`,
        uploadedAt: ts,
      },
      {
        id: `inv-batch-2-${Date.now()}`,
        invoiceCode: '031002600812',
        invoiceNumber: `9027${rand}`,
        type: 'flight_itinerary',
        typeLabel: '航空运输电子客票行程单',
        sellerName: '中国东方航空股份有限公司',
        sellerTaxId: '913100007416029816',
        buyerName: state.enterpriseName,
        issueDate: ts.slice(0, 10),
        amount: 1330.28,
        taxAmount: 119.72,
        totalAmount: 1450,
        ownerId: emp.id,
        ocrConfidence: 0.97,
        verificationStatus: 'verified',
        verificationSource: 'simulated_local_engine',
        attachmentFormat: 'PDF',
        fileName: `东航行程单_9027${rand}.pdf`,
        uploadedAt: ts,
      },
      {
        id: `inv-batch-3-${Date.now()}`,
        invoiceCode: '031002600813',
        invoiceNumber: '40192837',
        type: 'vat_electronic',
        typeLabel: '数电增值税普通发票（重复样本）',
        sellerName: '上海智汇办公设备有限公司',
        sellerTaxId: '91310115MA1K90882E',
        buyerName: state.enterpriseName,
        issueDate: ts.slice(0, 10),
        amount: 2123.89,
        taxAmount: 276.11,
        totalAmount: 2400,
        ownerId: emp.id,
        ocrConfidence: 0.98,
        verificationStatus: 'duplicate',
        verificationSource: 'simulated_local_engine',
        attachmentFormat: 'XML+OFD',
        duplicateOfInvoiceId: state.invoices.find((i) => i.invoiceNumber === '40192837')?.id,
        fileName: `重复样本_40192837.xml`,
        uploadedAt: ts,
      },
    ];

    setState((prev) => ({
      ...prev,
      invoices: [...batch, ...prev.invoices],
      auditLogs: appendAudit(
        prev,
        '电子凭证中心',
        '批量模拟导入电子发票',
        `${batch.length}张`,
        '模拟导入 3 张电子凭证（2 张本地模拟验真唯一，1 张命中全集团防重拦截 40192837）'
      ),
    }));

    pushToast(
      '已批量模拟导入 3 张电子凭证',
      '其中 2 张本地模拟查验唯一，1 张自动识别为重复发票（40192837）并标记高危',
      'warning'
    );
    return batch.length;
  };

  const resolveInvoiceAnomaly: PlatformContextValue['resolveInvoiceAnomaly'] = (
    invoiceId,
    resolution,
    note
  ) => {
    if (!requireRole(['finance', 'admin'], '处置电子凭证异常')) return;
    const target = state.invoices.find((i) => i.id === invoiceId);
    if (!target) return;
    const ts = nowStamp();
    setState((prev) => ({
      ...prev,
      // 严禁物理删除原始凭证文件：重复隔离仅标记为 quarantined 封存保留原始 XML/PDF 审计证据，并从草稿费用解绑
      invoices: prev.invoices.map((i) =>
        i.id === invoiceId
          ? resolution === 'quarantine_duplicate'
            ? {
                ...i,
                verificationStatus: 'quarantined' as const,
                invalidReason: note || '财务隔离封存重复发票（保留原始凭证备查）',
                invalidAt: ts,
              }
            : { ...i, verificationStatus: 'verified' as const, invalidReason: undefined }
          : i
      ),
      expenseItems:
        resolution === 'quarantine_duplicate'
          ? prev.expenseItems.map((item) =>
              item.invoiceId === invoiceId && !item.reimbursementId
                ? { ...item, invoiceId: undefined }
                : item
            )
          : prev.expenseItems,
      auditLogs: appendAudit(
        prev,
        '电子凭证中心',
        resolution === 'quarantine_duplicate' ? '隔离封存重复发票（保留原件）' : '人工复核放行异常发票',
        target.invoiceNumber,
        note || '财务凭证专员完成异常核处'
      ),
    }));
    pushToast(
      resolution === 'quarantine_duplicate'
        ? `已隔离封存重复发票 ${target.invoiceNumber}（原件保留备查）`
        : `已人工标记核实 ${target.invoiceNumber}`,
      note,
      'info'
    );
  };

  const setInvoiceTaxStatus: PlatformContextValue['setInvoiceTaxStatus'] = (
    invoiceId,
    status,
    reason
  ) => {
    if (!requireRole(['finance', 'admin'], '标记发票红冲/作废')) return;
    const target = state.invoices.find((i) => i.id === invoiceId);
    if (!target) return;
    const ts = nowStamp();
    const label = status === 'red_flushed' ? '红冲' : '作废';
    setState((prev) => ({
      ...prev,
      invoices: prev.invoices.map((i) =>
        i.id === invoiceId
          ? {
              ...i,
              verificationStatus: status,
              invalidReason: reason || `财务核验标记为已${label}`,
              invalidAt: ts,
            }
          : i
      ),
      auditLogs: appendAudit(
        prev,
        '电子凭证中心',
        `标记发票${label}`,
        target.invoiceNumber,
        `${reason || `该数电票已${label}`}；原始凭证文件继续归档保留，规则引擎将强控阻断该票继续用于报销`
      ),
    }));
    pushToast(
      `发票 ${target.invoiceNumber} 已标记为「${label}」`,
      '原始凭证已保留备查；规则引擎已自动开启该票报销强阻断保护',
      'warning'
    );
  };

  // V1.1 企业集成中心：模拟同步 / 模拟故障 / 幂等重放演练 / 冲突解决 / 暂停
  const triggerIntegrationSync: PlatformContextValue['triggerIntegrationSync'] = (
    connectorId,
    simulateFailure = false,
    simulateIdempotentReplay = false
  ) => {
    const ts = nowStamp();
    const target = state.integrations.find((c) => c.id === connectorId);
    if (!target) return;

    if (simulateIdempotentReplay) {
      const replayBatchId = target.lastBatchHash || `BATCH-${target.domain.toUpperCase()}-REPLAY`;
      const logEntry = {
        id: `sync-idem-${Date.now()}`,
        timestamp: ts,
        status: 'success' as const,
        recordsCount: 0,
        idempotencyBatchId: replayBatchId,
        message: `幂等防重演练命中：批次 ${replayBatchId}（主键 ${target.idempotencyKey}）已处理过，系统安全跳过重复写入（0 条重复记录）`,
      };
      setState((prev) => ({
        ...prev,
        integrations: prev.integrations.map((c) =>
          c.id === connectorId
            ? {
                ...c,
                lastSyncAt: ts,
                recentLogs: [logEntry, ...c.recentLogs.slice(0, 7)],
              }
            : c
        ),
        auditLogs: appendAudit(
          prev,
          '企业集成中心',
          '幂等重放防重演练',
          target.domainLabel,
          logEntry.message
        ),
      }));
      pushToast(`幂等防重校验通过：${target.domainLabel}`, logEntry.message, 'info');
      return;
    }

    const newBatchHash = `BATCH-${target.domain.toUpperCase()}-${Date.now().toString().slice(-6)}`;
    const hasOpenConflicts = (target.pendingConflicts || []).some((cf) => cf.status === 'open');
    const logEntry = {
      id: `sync-${Date.now()}`,
      timestamp: ts,
      status: simulateFailure ? ('failed' as const) : ('success' as const),
      recordsCount: simulateFailure ? 0 : Math.max(1, Math.floor(Math.random() * 12) + 1),
      idempotencyBatchId: newBatchHash,
      message: simulateFailure
        ? `模拟故障演练：${target.name} 接口超时（HTTP 504），请点击“重试同步”验证恢复`
        : `本地模拟通道同步成功（方向：${target.syncDirectionLabel} · 批次 ${newBatchHash}），字段映射校验 100% 通过`,
    };

    setState((prev) => ({
      ...prev,
      integrations: prev.integrations.map((c) =>
        c.id === connectorId
          ? {
              ...c,
              status: simulateFailure
                ? 'failed_sim'
                : hasOpenConflicts
                ? 'warning_sim'
                : 'connected_sim',
              lastSyncAt: ts,
              lastBatchHash: simulateFailure ? c.lastBatchHash : newBatchHash,
              lastError: simulateFailure ? logEntry.message : undefined,
              recentLogs: [logEntry, ...c.recentLogs.slice(0, 7)],
            }
          : c
      ),
      auditLogs: appendAudit(
        prev,
        '企业集成中心',
        simulateFailure ? '模拟接口同步失败' : '执行模拟接口同步',
        target.domainLabel,
        logEntry.message
      ),
    }));

    pushToast(
      simulateFailure ? `已触发模拟失败：${target.domainLabel}` : `模拟同步完成：${target.domainLabel}`,
      logEntry.message,
      simulateFailure ? 'danger' : 'success'
    );
  };

  const resolveIntegrationConflict: PlatformContextValue['resolveIntegrationConflict'] = (
    connectorId,
    conflictId,
    resolution
  ) => {
    const target = state.integrations.find((c) => c.id === connectorId);
    const conflict = target?.pendingConflicts?.find((cf) => cf.id === conflictId);
    if (!target || !conflict) return;
    const ts = nowStamp();
    const label = resolution === 'resolved_remote' ? '采纳外部系统新值' : '保留费控本地在途值';

    setState((prev) => ({
      ...prev,
      integrations: prev.integrations.map((c) => {
        if (c.id !== connectorId) return c;
        const nextConflicts = (c.pendingConflicts || []).map((cf) =>
          cf.id === conflictId ? { ...cf, status: resolution } : cf
        );
        const stillOpen = nextConflicts.some((cf) => cf.status === 'open');
        return {
          ...c,
          status: c.status === 'warning_sim' && !stillOpen ? 'connected_sim' : c.status,
          pendingConflicts: nextConflicts,
          recentLogs: [
            {
              id: `sync-conf-${Date.now()}`,
              timestamp: ts,
              status: 'success',
              recordsCount: 1,
              message: `冲突已人工裁决：${conflict.recordCode} [${conflict.field}] → ${label}`,
            },
            ...c.recentLogs.slice(0, 7),
          ],
        };
      }),
      auditLogs: appendAudit(
        prev,
        '企业集成中心',
        '数据同步冲突裁决',
        `${target.domainLabel}/${conflict.recordCode}`,
        `字段 ${conflict.field} 冲突裁决为「${label}」`
      ),
    }));

    pushToast(`已裁决同步冲突：${conflict.recordCode}`, `${conflict.field} → ${label}`, 'success');
  };

  const toggleIntegrationPause = (connectorId: string) => {
    setState((prev) => ({
      ...prev,
      integrations: prev.integrations.map((c) =>
        c.id === connectorId
          ? { ...c, status: c.status === 'paused' ? 'connected_sim' : 'paused' }
          : c
      ),
    }));
  };

  // ============================================================================
  // V1.2 模块一：企业信用卡 / 虚拟卡 / 企业支付账户直付管理
  // ============================================================================
  const togglePaymentInstrumentStatus: PlatformContextValue['togglePaymentInstrumentStatus'] = (
    instrumentId
  ) => {
    if (!requireRole(['finance', 'admin'], '冻结/启停企业支付工具')) return;
    const inst = state.paymentInstruments.find((p) => p.id === instrumentId);
    if (!inst) return;
    const nextStatus = inst.status === 'active' ? 'frozen' : 'active';
    setState((prev) => ({
      ...prev,
      paymentInstruments: prev.paymentInstruments.map((p) =>
        p.id === instrumentId ? { ...p, status: nextStatus } : p
      ),
      auditLogs: appendAudit(
        prev,
        '企业支付工具',
        nextStatus === 'frozen' ? '冻结企业支付工具' : '恢复启用企业支付工具',
        inst.code,
        `${inst.name}（${inst.maskedCardNo}）状态切换为 ${nextStatus}`
      ),
    }));
    pushToast(
      nextStatus === 'frozen' ? `已冻结支付工具 ${inst.code}` : `已恢复启用 ${inst.code}`,
      `${inst.name}（${inst.maskedCardNo}）`,
      nextStatus === 'frozen' ? 'warning' : 'success'
    );
  };

  const simulateCorporateCardSpend: PlatformContextValue['simulateCorporateCardSpend'] = (input) => {
    const inst = state.paymentInstruments.find((p) => p.id === input.paymentInstrumentId);
    if (!inst) return null;
    if (inst.status !== 'active') {
      pushToast('刷卡受阻：支付工具已冻结/注销', `${inst.name} 当前不可发生交易`, 'danger');
      return null;
    }
    if (input.amount <= 0) {
      pushToast('金额无效', '交易金额必须大于 0', 'warning');
      return null;
    }

    const ts = nowStamp();
    // P0-2：企业卡交易重复导入防重校验（按外部流水号 externalTxnId 或 卡+商户+金额+同分钟指纹检测）
    const extId = input.externalTxnId?.trim();
    const dupTxn = state.transactions.find(
      (t) =>
        t.spendMode === 'corporate_card' &&
        !t.isVoided &&
        t.transactionKind !== 'refund' &&
        t.transactionKind !== 'partial_refund' &&
        ((extId && t.externalTxnId === extId) ||
          (t.paymentInstrumentId === inst.id &&
            t.merchant.trim() === input.merchant.trim() &&
            Math.abs(t.amount - input.amount) < 0.01 &&
            t.transactedAt.slice(0, 16) === ts.slice(0, 16)))
    );
    if (dupTxn) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(
          prev,
          '企业消费直付',
          '拦截重复导入企业卡交易',
          dupTxn.code,
          `检测到与历史交易 ${dupTxn.code}（外部流水 ${dupTxn.externalTxnId || '同指纹'}，¥${dupTxn.amount.toLocaleString()}）重复，已阻断重复记账与重复扣减卡额`
        ),
      }));
      pushToast(
        '重复交易导入拦截（防重保护）',
        `外部流水/指纹与已有交易 ${dupTxn.code}（${dupTxn.merchant} ¥${dupTxn.amount.toLocaleString()}）重复，未重复扣减卡片额度`,
        'danger'
      );
      return null;
    }

    if (input.amount > inst.availableLimit) {
      pushToast(
        '企业支付工具可用授信不足',
        `本笔 ¥${input.amount.toLocaleString()} 超出当前可用额度 ¥${inst.availableLimit.toLocaleString()}`,
        'danger'
      );
      return null;
    }

    const uid = Date.now();
    const holder =
      state.employees.find((e) => e.id === (inst.holderEmployeeId || state.currentUserId)) ||
      state.employees[0];
    const budget =
      state.budgets.find((b) => b.id === inst.linkedBudgetId) ||
      state.budgets.find((b) => b.dimension === 'department' && b.departmentId === inst.departmentId);
    const availableBudget = budget
      ? budget.totalAmount - budget.usedAmount - budget.reservedAmount
      : 999999;

    const ruleRes = evaluateCorporateCardRules({
      policies: state.policies,
      legalEntityId: inst.legalEntityId,
      departmentId: inst.departmentId,
      jobLevel: holder.jobLevel,
      categoryId: input.categoryId,
      city: input.city,
      amount: input.amount,
      instrumentType: inst.type,
      merchantCategory: input.merchantCategory,
      merchant: input.merchant,
      hasInvoice: Boolean(input.hasInvoice),
      overBudget: input.amount > availableBudget,
      evaluationDate: ts.slice(0, 10),
      instrument: inst,
    });

    const matchEval = evaluateTransactionAutoMatch({
      txn: {
        employeeId: holder.id,
        merchant: input.merchant,
        merchantCategory: input.merchantCategory,
        city: input.city,
        amount: input.amount,
        transactedAt: ts,
        paymentInstrumentId: inst.id,
        invoiceId: input.hasInvoice ? `inv-card-${uid}` : undefined,
      },
      businessEvents: state.businessEvents,
      instrument: inst,
    });

    const forcedEvent = input.businessEventId
      ? state.businessEvents.find((e) => e.id === input.businessEventId)
      : undefined;
    const isRuleBlocked =
      ruleRes.highestAction === 'block' ||
      ruleRes.highestAction === 'require_exception' ||
      matchEval.v12MatchState === 'conflict';

    const finalMatchState = isRuleBlocked
      ? 'conflict'
      : forcedEvent
      ? 'auto_matched'
      : matchEval.v12MatchState;

    const matchedEvtId = forcedEvent?.id || matchEval.matchedEventId;
    const txnId = `txn-card-${uid}`;
    const txnCode = `TXN-CC-${String(uid).slice(-5)}`;
    const itemId = matchedEvtId ? `item-card-${uid}` : undefined;
    let createdInvoice: Invoice | undefined;
    const cat = state.categories.find((c) => c.id === input.categoryId);

    if (input.hasInvoice) {
      const invNo = input.invoiceNumber?.trim() || `86${String(uid).slice(-6)}`;
      const dupInv = findGlobalDuplicateInvoice(state.invoices, invNo);
      if (dupInv) {
        setState((prev) => ({
          ...prev,
          auditLogs: appendAudit(
            prev,
            '企业消费直付',
            '跨支出模式重复发票拦截',
            invNo,
            `企业卡消费尝试关联发票号 ${invNo}，与系统已有有效发票（${dupInv.sellerName} · ¥${dupInv.totalAmount.toLocaleString()}）冲突，已拦截`
          ),
        }));
        pushToast(
          `跨模式重复发票拦截：${invNo}`,
          `发票号 ${invNo} 已被其他支出单据（${dupInv.sellerName} · ¥${dupInv.totalAmount.toLocaleString()}）占用，禁止重复入账`,
          'danger'
        );
        return null;
      }
      const rate = cat?.taxDeductible ? cat.defaultTaxRate : 0;
      const taxAmt = rate > 0 ? Number((input.amount - input.amount / (1 + rate)).toFixed(2)) : 0;
      createdInvoice = {
        id: `inv-card-${uid}`,
        invoiceCode: `263100${String(uid).slice(-6)}`,
        invoiceNumber: invNo,
        type: 'vat_electronic',
        typeLabel: rate > 0 ? '数电增值税专用发票（企业卡商户直传）' : '数电普通发票',
        sellerName: input.merchant,
        sellerTaxId: '91310115MA1K99810E',
        buyerName: state.enterpriseName,
        issueDate: ts.slice(0, 10),
        amount: Number((input.amount - taxAmt).toFixed(2)),
        taxAmount: taxAmt,
        totalAmount: input.amount,
        ownerId: holder.id,
        linkedExpenseItemId: itemId,
        ocrConfidence: 0.99,
        verificationStatus: 'verified',
        verificationSource: 'simulated_local_engine',
        attachmentFormat: 'XML+OFD',
        fileName: `${txnCode}_商户直传电子票.xml`,
        uploadedAt: ts,
      };
    }

    const reqForEvent = matchedEvtId
      ? state.expenseRequests.find((r) => r.businessEventId === matchedEvtId)
      : undefined;
    const conflictSummary = isRuleBlocked
      ? ruleRes.results
          .filter((r) => r.triggered && (r.action === 'block' || r.action === 'require_exception'))
          .map((r) => r.reason)
          .join('；') || matchEval.conflictDetail
      : undefined;

    const txnSource: Transaction['source'] =
      inst.type === 'virtual_card'
        ? 'virtual_card'
        : inst.type === 'corporate_pay_account' || inst.type === 'corporate_prepay_account'
        ? 'corporate_account'
        : 'corporate_card';

    const newTxn: Transaction = {
      id: txnId,
      code: txnCode,
      externalTxnId: extId || `EXT-${inst.code}-${String(uid).slice(-6)}`,
      transactionKind: 'charge',
      refundedAmount: 0,
      source: txnSource,
      sourceLabel: `${inst.name}（${inst.maskedCardNo}）`,
      spendMode: 'corporate_card',
      paymentInstrumentId: inst.id,
      merchant: input.merchant,
      merchantCategory: input.merchantCategory,
      city: input.city,
      transactedAt: ts,
      amount: input.amount,
      currency: 'CNY',
      employeeId: holder.id,
      // P1-3：即使命中规则冲突，仍保留已指定的业务事件关联，防止例外批准后成为无事件孤儿单
      businessEventId: matchedEvtId,
      expenseRequestId: reqForEvent?.id,
      suggestedCategoryId: input.categoryId,
      invoiceId: createdInvoice?.id,
      expenseItemId: itemId,
      matchStatus: matchedEvtId ? 'matched' : 'unmatched',
      v12MatchState: finalMatchState,
      suggestedEventId:
        finalMatchState === 'suggested_match' ? matchEval.suggestedEventId : undefined,
      suggestedEventTitle:
        finalMatchState === 'suggested_match' ? matchEval.suggestedEventTitle : undefined,
      matchConfidence: forcedEvent ? 1 : matchEval.matchConfidence,
      matchEvidence: forcedEvent
        ? [`已指定归属业务事件《${forcedEvent.title}》（确定性关联）`]
        : matchEval.matchEvidence,
      conflictDetail: conflictSummary,
      cardSettlementStatus: isRuleBlocked
        ? 'pending_exception'
        : finalMatchState === 'auto_matched'
        ? input.hasInvoice || input.amount <= 200
          ? 'pending_review'
          : 'pending_supplement'
        : 'pending_supplement',
      requiresInvoiceUpload: !input.hasInvoice && input.amount > 200,
      budgetSettled: false,
    };

    const newItem: ExpenseItem | undefined =
      itemId && matchedEvtId
        ? {
            id: itemId,
            code: `EXP-CC-${String(uid).slice(-4)}`,
            businessEventId: matchedEvtId,
            expenseRequestId: reqForEvent?.id,
            transactionId: txnId,
            invoiceId: createdInvoice?.id,
            employeeId: holder.id,
            departmentId: inst.departmentId,
            categoryId: input.categoryId,
            merchant: input.merchant,
            city: input.city,
            incurredDate: ts.slice(0, 10),
            amount: input.amount,
            taxAmount: createdInvoice?.taxAmount || 0,
            quantity: 1,
            unitLabel: '笔',
            businessNote: `企业卡直付（${inst.code} · 模拟卡组织入账，不走员工报销打款）`,
            budgetId: budget?.id,
            spendMode: 'corporate_card',
            paymentInstrumentId: inst.id,
            status: 'card_pending',
          }
        : undefined;

    setState((prev) => ({
      ...prev,
      paymentInstruments: prev.paymentInstruments.map((p) =>
        p.id === inst.id
          ? {
              ...p,
              usedLimit: Number((p.usedLimit + input.amount).toFixed(2)),
              availableLimit: Number((p.availableLimit - input.amount).toFixed(2)),
            }
          : p
      ),
      transactions: [newTxn, ...prev.transactions],
      invoices: createdInvoice ? [createdInvoice, ...prev.invoices] : prev.invoices,
      expenseItems: newItem ? [newItem, ...prev.expenseItems] : prev.expenseItems,
      auditLogs: appendAudit(
        prev,
        '企业消费直付',
        isRuleBlocked ? '模拟企业卡刷卡触发风控冲突' : '模拟企业卡刷卡消费',
        txnCode,
        `${inst.name} 于 ${input.merchant} 消费 ¥${input.amount.toLocaleString()}（外部流水 ${newTxn.externalTxnId}），匹配态：${finalMatchState}`
      ),
    }));

    pushToast(
      isRuleBlocked
        ? `企业卡交易 ${txnCode} 触发规则拦截/冲突`
        : `已模拟回传企业卡交易 ${txnCode}`,
      isRuleBlocked
        ? conflictSummary || '命中禁止类商户、超单笔/周期限额或非授权类目，已进入异常处理队列'
        : `匹配状态：${finalMatchState === 'auto_matched' ? '自动匹配成功' : finalMatchState === 'suggested_match' ? 'AI 建议待确认' : '无法匹配，已进入待处理队列'}`,
      isRuleBlocked ? 'danger' : finalMatchState === 'auto_matched' ? 'success' : 'warning'
    );
    return newTxn;
  };

  const confirmOrMatchCardTransaction: PlatformContextValue['confirmOrMatchCardTransaction'] = (
    txnId,
    businessEventId,
    businessNote,
    categoryId
  ) => {
    const txn = state.transactions.find((t) => t.id === txnId);
    const evt = state.businessEvents.find((e) => e.id === businessEventId);
    if (!txn || !evt) return;
    if (txn.accountingEntryId) {
      pushToast('该企业卡交易已完成核算归档', '无需重复匹配', 'info');
      return;
    }

    const ts = nowStamp();
    const uid = Date.now();
    const inst = state.paymentInstruments.find((p) => p.id === txn.paymentInstrumentId);
    const req = state.expenseRequests.find((r) => r.businessEventId === evt.id);
    const inv = txn.invoiceId ? state.invoices.find((i) => i.id === txn.invoiceId) : undefined;
    const finalCatId = categoryId || txn.suggestedCategoryId || 'cat-office';
    const itemId = txn.expenseItemId || `item-cc-m-${uid}`;

    const createdOrUpdatedItem: ExpenseItem = {
      id: itemId,
      code: `EXP-CC-${String(uid).slice(-4)}`,
      businessEventId: evt.id,
      expenseRequestId: req?.id,
      transactionId: txn.id,
      invoiceId: txn.invoiceId,
      employeeId: txn.employeeId,
      departmentId: evt.departmentId,
      projectId: evt.projectId,
      categoryId: finalCatId,
      merchant: txn.merchant,
      city: txn.city,
      incurredDate: txn.transactedAt.slice(0, 10),
      amount: txn.amount,
      taxAmount: inv?.taxAmount || 0,
      quantity: 1,
      unitLabel: '笔',
      businessNote: businessNote.trim() || `企业卡消费人工/确认匹配至《${evt.title}》`,
      budgetId:
        req?.budgetId ||
        inst?.linkedBudgetId ||
        state.budgets.find((b) => b.dimension === 'department' && b.departmentId === evt.departmentId)?.id,
      spendMode: 'corporate_card',
      paymentInstrumentId: txn.paymentInstrumentId,
      status: 'card_pending',
    };

    const nextSettlement: Transaction['cardSettlementStatus'] =
      txn.cardSettlementStatus === 'pending_exception'
        ? 'pending_exception'
        : txn.requiresInvoiceUpload && !txn.invoiceId
        ? 'pending_supplement'
        : 'pending_review';

    setState((prev) => {
      const hasExistingItem = prev.expenseItems.some((i) => i.id === itemId);
      return {
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === txnId
            ? {
                ...t,
                businessEventId: evt.id,
                expenseRequestId: req?.id,
                expenseItemId: itemId,
                suggestedCategoryId: finalCatId,
                matchStatus: 'matched',
                v12MatchState: 'auto_matched',
                matchEvidence: [
                  `已于 ${ts} 确认为归属业务事件《${evt.title}》（${businessNote || '业务核对通过'}）`,
                ],
                cardSettlementStatus: nextSettlement,
              }
            : t
        ),
        expenseItems: hasExistingItem
          ? prev.expenseItems.map((i) => (i.id === itemId ? createdOrUpdatedItem : i))
          : [createdOrUpdatedItem, ...prev.expenseItems],
        invoices: inv
          ? prev.invoices.map((i) => (i.id === inv.id ? { ...i, linkedExpenseItemId: itemId } : i))
          : prev.invoices,
        auditLogs: appendAudit(
          prev,
          '企业消费直付',
          '确认/人工匹配企业卡交易',
          txn.code,
          `交易 ${txn.code}（¥${txn.amount.toLocaleString()}）已关联至《${evt.title}》，后续状态：${nextSettlement}`
        ),
      };
    });

    pushToast(
      `企业卡交易 ${txn.code} 匹配确认完成`,
      nextSettlement === 'pending_supplement'
        ? '该笔交易尚缺电子发票，请补传发票后由财务直接制证入账'
        : '已进入财务核验队列，财务可直接生成企业卡核算凭证（无需员工报销打款）',
      'success'
    );
  };

  const attachInvoiceToCardTransaction: PlatformContextValue['attachInvoiceToCardTransaction'] = (
    txnId,
    customInvoiceNumber
  ) => {
    const txn = state.transactions.find((t) => t.id === txnId);
    if (!txn) return null;
    const ts = nowStamp();
    const uid = Date.now();
    const invNo = customInvoiceNumber?.trim() || `87${String(uid).slice(-6)}`;
    const dupInv = findGlobalDuplicateInvoice(state.invoices, invNo);
    if (dupInv) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(
          prev,
          '企业消费直付',
          '跨支出模式重复发票拦截',
          invNo,
          `企业卡交易 ${txn.code} 补传发票号 ${invNo} 与已有有效发票（${dupInv.sellerName} · ¥${dupInv.totalAmount.toLocaleString()}）重复，已阻断`
        ),
      }));
      pushToast(
        `跨模式重复发票拦截：${invNo}`,
        `该发票号已被系统其他支出单据（${dupInv.sellerName} · ¥${dupInv.totalAmount.toLocaleString()}）占用，严禁跨模式复用`,
        'danger'
      );
      return null;
    }
    const cat = state.categories.find((c) => c.id === txn.suggestedCategoryId);
    const rate = cat?.taxDeductible ? cat.defaultTaxRate : 0;
    const taxAmt = rate > 0 ? Number((txn.amount - txn.amount / (1 + rate)).toFixed(2)) : 0;
    const inv: Invoice = {
      id: `inv-cc-up-${uid}`,
      invoiceCode: `263100${String(uid).slice(-6)}`,
      invoiceNumber: invNo,
      type: 'vat_electronic',
      typeLabel: rate > 0 ? '数电增值税专用发票' : '数电普通发票',
      sellerName: txn.merchant,
      sellerTaxId: '91310115MA1K99812D',
      buyerName: state.enterpriseName,
      issueDate: txn.transactedAt.slice(0, 10),
      amount: Number((txn.amount - taxAmt).toFixed(2)),
      taxAmount: taxAmt,
      totalAmount: txn.amount,
      ownerId: txn.employeeId,
      linkedExpenseItemId: txn.expenseItemId,
      ocrConfidence: 0.99,
      verificationStatus: 'verified',
      verificationSource: 'simulated_local_engine',
      attachmentFormat: 'XML+OFD',
      fileName: `${txn.code}_补传电子发票.xml`,
      uploadedAt: ts,
    };

    setState((prev) => ({
      ...prev,
      invoices: [inv, ...prev.invoices],
      transactions: prev.transactions.map((t) =>
        t.id === txnId
          ? {
              ...t,
              invoiceId: inv.id,
              requiresInvoiceUpload: false,
              cardSettlementStatus:
                t.cardSettlementStatus === 'pending_supplement'
                  ? 'pending_review'
                  : t.cardSettlementStatus,
            }
          : t
      ),
      expenseItems: prev.expenseItems.map((i) =>
        i.id === txn.expenseItemId ? { ...i, invoiceId: inv.id, taxAmount: taxAmt } : i
      ),
      auditLogs: appendAudit(
        prev,
        '企业消费直付',
        '补传企业卡交易电子发票',
        inv.invoiceNumber,
        `已为企业卡交易 ${txn.code}（¥${txn.amount.toLocaleString()}）关联模拟验真数电票`
      ),
    }));

    pushToast(
      `已补传电子发票 ${inv.invoiceNumber}`,
      `企业卡交易 ${txn.code} 凭证已齐全，现可由财务直接核验入账`,
      'success'
    );
    return inv;
  };

  const submitCardExceptionApproval: PlatformContextValue['submitCardExceptionApproval'] = (
    txnId,
    reason
  ) => {
    const txn = state.transactions.find((t) => t.id === txnId);
    if (!txn) return;
    const ts = nowStamp();
    const mgr = state.employees.find((e) => e.role === 'manager') || state.employees[0];
    const newApr: Approval = {
      id: `apr-card-exc-${Date.now()}`,
      targetType: 'card_exception',
      targetId: txn.id,
      targetCode: txn.code,
      targetTitle: `企业卡异常消费例外审批：${txn.merchant}（¥${txn.amount.toLocaleString()}）`,
      applicantId: txn.employeeId,
      approverId: mgr.id,
      stepName: '管理层企业卡异常例外审批',
      stepOrder: 1,
      status: 'pending',
      dueAt: '2026-11-28 18:00',
      createdAt: ts,
      comment: reason,
    };
    setState((prev) => ({
      ...prev,
      approvals: [newApr, ...prev.approvals],
      transactions: prev.transactions.map((t) =>
        t.id === txnId
          ? { ...t, conflictDetail: `${t.conflictDetail || ''} | 例外说明：${reason}` }
          : t
      ),
      auditLogs: appendAudit(
        prev,
        '企业消费直付',
        '提交企业卡异常例外审批',
        txn.code,
        `提交管理层例外审批，说明：${reason}`
      ),
    }));
    pushToast(
      `已提交企业卡例外审批：${txn.code}`,
      `已路由至管理者 ${mgr.name}，批准后财务方可核验入账`,
      'info'
    );
  };

  // 企业卡直付财务直接核算入账：严格核销预算一次、生成独立借贷平衡凭证与电子档案，绝不生成员工报销打款单！
  const postCorporateCardAccounting: PlatformContextValue['postCorporateCardAccounting'] = (txnId) => {
    if (!requireRole(['finance', 'admin'], '企业卡消费财务入账制证')) return null;
    const txn = state.transactions.find((t) => t.id === txnId);
    if (!txn) return null;
    if (txn.isVoided || txn.cardSettlementStatus === 'voided') {
      pushToast('该企业卡交易已撤销', '已撤销交易不可财务入账', 'warning');
      return null;
    }
    if (txn.transactionKind === 'refund' || txn.transactionKind === 'partial_refund') {
      pushToast('退款冲回记录无需重复正向入账', '退款记录已随退款流程自动处理额度与凭证', 'info');
      return null;
    }
    if (txn.accountingEntryId || txn.budgetSettled) {
      pushToast('该企业卡交易已完成过账', `关联凭证已存在，系统已拦截重复入账与重复扣减预算`, 'warning');
      return null;
    }
    if (txn.cardSettlementStatus === 'pending_exception' || txn.v12MatchState === 'conflict') {
      pushToast('无法入账：交易存在未解决风控冲突', '请先通过管理层例外审批或人工核查冲突原因', 'danger');
      return null;
    }
    if (!txn.businessEventId || !txn.expenseItemId) {
      pushToast('无法入账：交易尚未匹配业务事件', '请先在匹配队列完成业务事件关联', 'warning');
      return null;
    }
    if (txn.requiresInvoiceUpload && !txn.invoiceId) {
      pushToast('无法入账：缺少电子发票凭证', '请先补传电子发票后再执行财务核算', 'warning');
      return null;
    }
    const effectiveAmount = Number(Math.max(0, txn.amount - (txn.refundedAmount || 0)).toFixed(2));
    if (effectiveAmount <= 0.01) {
      pushToast('该交易已全额退款', '净结算金额为 ¥0，无需再执行正向财务入账', 'info');
      return null;
    }

    const ts = nowStamp();
    const uid = Date.now();
    const evt = state.businessEvents.find((e) => e.id === txn.businessEventId)!;
    const item = state.expenseItems.find((i) => i.id === txn.expenseItemId);
    const inst = state.paymentInstruments.find((p) => p.id === txn.paymentInstrumentId);
    const cat = state.categories.find((c) => c.id === (item?.categoryId || txn.suggestedCategoryId));
    const inv = txn.invoiceId ? state.invoices.find((i) => i.id === txn.invoiceId) : undefined;
    const dept = state.organizations.find((o) => o.id === evt.departmentId);
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const targetBudgetId =
      item?.budgetId ||
      inst?.linkedBudgetId ||
      state.budgets.find((b) => b.dimension === 'department' && b.departmentId === evt.departmentId)?.id;

    const ratio = txn.amount > 0 ? effectiveAmount / txn.amount : 1;
    const rawTax = inv?.taxAmount || item?.taxAmount || 0;
    const taxAmt = Number((rawTax * ratio).toFixed(2));
    const netAmt = Number((effectiveAmount - taxAmt).toFixed(2));
    const accId = `acc-cc-${uid}`;
    const voucherNo = `记-CC-${ts.slice(0, 7).replace('-', '')}-${String(uid).slice(-4)}`;
    const arcId = `arc-cc-${uid}`;
    const arcCode = `ARC-CC-${String(uid).slice(-5)}`;
    const projectId = item?.projectId || evt.projectId;

    const lines: AccountingEntry['lines'] = [
      {
        lineNo: 1,
        direction: 'debit',
        accountCode: cat?.accountCode || '6602.01',
        accountName: cat?.accountName || '管理费用-差旅及企业直付',
        departmentName: dept?.name || '总部',
        amount: netAmt,
        summary: `企业卡直付入账 ${txn.merchant}（${txn.code}，不走员工报销打款）`,
      },
    ];
    if (taxAmt > 0) {
      lines.push({
        lineNo: lines.length + 1,
        direction: 'debit',
        accountCode: '2221.01.01',
        accountName: '应交税费-应交增值税(进项税额)',
        departmentName: dept?.name || '总部',
        amount: taxAmt,
        summary: `进项税抵扣（票号 ${inv?.invoiceNumber || '数电票'}）`,
      });
    }
    lines.push({
      lineNo: lines.length + 1,
      direction: 'credit',
      accountCode: '2241.05',
      accountName: `其他应付款-${inst?.typeLabel || '企业信用卡'}待清分款`,
      departmentName: dept?.name || '总部',
      amount: effectiveAmount,
      summary: `企业支付工具 ${inst?.code || ''} 统一清分结算（非员工个人报销）`,
    });

    const entry: AccountingEntry = {
      id: accId,
      voucherNo,
      reimbursementId: '',
      reimbursementCode: txn.code,
      sourceType: 'corporate_card',
      sourceLabel: '企业卡直付核算',
      businessEventId: evt.id,
      transactionId: txn.id,
      legalEntityId: evt.legalEntityId,
      postingDate: ts.slice(0, 10),
      totalDebit: effectiveAmount,
      totalCredit: effectiveAmount,
      advanceOffsetAmount: 0,
      allocations: projectId
        ? [{ projectId, ratio: 100, amount: effectiveAmount }]
        : [],
      status: 'posted',
      createdBy: operator?.name || '林静',
      createdAt: ts,
      lines,
    };

    const archive: ArchiveRecord = {
      id: arcId,
      archiveNo: arcCode,
      spendMode: 'corporate_card',
      businessEventId: evt.id,
      reimbursementId: '',
      transactionId: txn.id,
      accountingEntryId: accId,
      paymentId: '',
      invoiceIds: inv ? [inv.id] : [],
      legalEntityId: evt.legalEntityId,
      totalAmount: effectiveAmount,
      archivedAt: ts,
      archivedBy: operator?.name || '林静',
      retentionYears: 30,
      integrityHash: `SHA256-CC-${String(uid).slice(-8)}`,
      status: 'archived',
    };

    setState((prev) => {
      // 若关联事前申请存在活跃预算占用，优先核销该占用；否则直接计入预算已使用（确保 total - used - reserved 严格守恒）
      const req = prev.expenseRequests.find((r) => r.id === txn.expenseRequestId);
      const activeRes = req
        ? prev.budgetReservations.find(
            (r) =>
              r.id === req.budgetReservationId &&
              (r.status === 'active' || r.status === 'partially_settled')
          )
        : undefined;
      const resRemain = activeRes
        ? Math.max(0, activeRes.reservedAmount - activeRes.settledAmount - activeRes.releasedAmount)
        : 0;
      const consumeFromRes = Math.min(resRemain, effectiveAmount);

      const nextReservations = activeRes
        ? prev.budgetReservations.map((r) => {
            if (r.id !== activeRes.id) return r;
            const nextSettled = Number((r.settledAmount + consumeFromRes).toFixed(2));
            const left = Math.max(0, r.reservedAmount - nextSettled - r.releasedAmount);
            return {
              ...r,
              settledAmount: nextSettled,
              status: left <= 0.01 ? ('settled' as const) : ('partially_settled' as const),
              updatedAt: ts,
            };
          })
        : prev.budgetReservations;

      const nextBudgets = prev.budgets.map((b) => {
        if (b.id !== targetBudgetId) return b;
        return {
          ...b,
          reservedAmount: Number(Math.max(0, b.reservedAmount - consumeFromRes).toFixed(2)),
          usedAmount: Number((b.usedAmount + effectiveAmount).toFixed(2)),
          ledger: [
            {
              id: `bl-cc-settle-${uid}`,
              timestamp: ts,
              action: 'settle_exact' as const,
              amount: effectiveAmount,
              refCode: txn.code,
              note: `企业卡直付入账核销预算 ¥${effectiveAmount.toLocaleString()}（冲减事前占用 ¥${consumeFromRes.toLocaleString()}，凭证 ${voucherNo}）`,
              operatorName: operator?.name || '林静',
            },
            ...b.ledger,
          ],
        };
      });

      return {
        ...prev,
        accountingEntries: [entry, ...prev.accountingEntries],
        archiveRecords: [archive, ...prev.archiveRecords],
        budgets: nextBudgets,
        budgetReservations: nextReservations,
        transactions: prev.transactions.map((t) =>
          t.id === txnId
            ? {
                ...t,
                accountingEntryId: accId,
                archiveRecordId: arcId,
                cardSettlementStatus: 'archived',
                budgetSettled: true,
              }
            : t
        ),
        expenseItems: prev.expenseItems.map((i) =>
          i.id === txn.expenseItemId
            ? { ...i, status: 'card_accounted', accountingEntryId: accId }
            : i
        ),
        businessEvents: shouldMarkEventSettled(prev, evt.id, { settledTxnId: txnId })
          ? prev.businessEvents.map((e) => (e.id === evt.id ? { ...e, status: 'settled' } : e))
          : prev.businessEvents,
        auditLogs: appendAudit(
          prev,
          '企业消费直付',
          '企业卡直接制证入账并归档',
          voucherNo,
          `交易 ${txn.code}（净额 ¥${effectiveAmount.toLocaleString()}）直接入账并核销预算、封装电子档案 ${arcCode}，不生成员工报销打款`
        ),
      };
    });

    pushToast(
      `企业卡凭证 ${voucherNo} 已过账并归档`,
      `已核销统一预算 ¥${effectiveAmount.toLocaleString()} 并封装电子档案 ${arcCode}（全程不向员工个人重复打款）`,
      'success'
    );
    return entry;
  };

  // 企业卡全额 / 部分退款（严格保留原始交易与原始档案不可篡改，拦截 SaaS 首付双向重复退款，追加独立退款记录、冲回凭证、补充档案与预算占核联动）
  const refundCorporateCardTransaction: PlatformContextValue['refundCorporateCardTransaction'] = (
    txnId,
    refundAmount,
    reason
  ) => {
    if (!requireRole(['finance', 'admin'], '登记企业卡消费退款')) return null;
    const orig = state.transactions.find((t) => t.id === txnId);
    if (!orig) return null;
    // P0-D 防跨模块双向重复退款：若该笔企业卡交易属于 SaaS 订阅待摊首付，唯一退款入口锁定在 SaaS 订阅管理模块
    const linkedSaas = orig.saasSubscriptionId
      ? state.saasSubscriptions.find((s) => s.id === orig.saasSubscriptionId)
      : orig.id.startsWith('txn-saas-cc-')
      ? state.saasSubscriptions.find(
          (s) => s.businessEventId === orig.businessEventId && s.paymentMode === 'corporate_card'
        )
      : undefined;
    if (linkedSaas) {
      pushToast(
        '禁止在企业卡模块直接退回 SaaS 待摊首付',
        `该笔扣款已关联 SaaS 订阅《${linkedSaas.softwareName}》，请前往「SaaS 订阅管理」办理“退费及待摊冲回”，系统将统一校验未摊销余额并联动恢复卡额度与预算（防重复冲回）`,
        'danger'
      );
      return null;
    }
    if (orig.isVoided || orig.cardSettlementStatus === 'voided') {
      pushToast('该交易已撤销，无法再办理退款', '已撤销交易未发生实际清算', 'warning');
      return null;
    }
    if (orig.transactionKind === 'refund' || orig.transactionKind === 'partial_refund') {
      pushToast('不能对退款记录再次退款', '请选择原始正向企业卡消费记录', 'warning');
      return null;
    }
    const alreadyRefunded = orig.refundedAmount || 0;
    const refundable = Number(Math.max(0, orig.amount - alreadyRefunded).toFixed(2));
    const cleanRefund = Number(refundAmount.toFixed(2));
    if (cleanRefund <= 0 || cleanRefund > refundable + 0.01) {
      pushToast(
        '退款金额无效或超限',
        `原始交易 ¥${orig.amount.toLocaleString()}，累计已退 ¥${alreadyRefunded.toLocaleString()}，最大可退 ¥${refundable.toLocaleString()}`,
        'danger'
      );
      return null;
    }

    const ts = nowStamp();
    const uid = Date.now();
    const isFullRefund = Number((alreadyRefunded + cleanRefund).toFixed(2)) >= orig.amount - 0.01;
    const refundTxnId = `txn-cc-ref-${uid}`;
    const refundTxnCode = `TXN-REF-${String(uid).slice(-5)}`;
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const inst = state.paymentInstruments.find((p) => p.id === orig.paymentInstrumentId);
    const evt = orig.businessEventId
      ? state.businessEvents.find((e) => e.id === orig.businessEventId)
      : undefined;
    const item = orig.expenseItemId
      ? state.expenseItems.find((i) => i.id === orig.expenseItemId)
      : undefined;
    const cat = state.categories.find((c) => c.id === (item?.categoryId || orig.suggestedCategoryId));
    const dept = evt ? state.organizations.find((o) => o.id === evt.departmentId) : undefined;

    let refundEntry: AccountingEntry | undefined;
    let refundArchive: ArchiveRecord | undefined;
    if (orig.budgetSettled && orig.accountingEntryId) {
      const inv = orig.invoiceId ? state.invoices.find((i) => i.id === orig.invoiceId) : undefined;
      const ratio = orig.amount > 0 ? cleanRefund / orig.amount : 1;
      const taxReversal = Number(((inv?.taxAmount || item?.taxAmount || 0) * ratio).toFixed(2));
      const netReversal = Number((cleanRefund - taxReversal).toFixed(2));
      const refAccId = `acc-cc-ref-${uid}`;
      const refVoucherNo = `冲-CC-${ts.slice(0, 7).replace('-', '')}-${String(uid).slice(-4)}`;

      const lines: AccountingEntry['lines'] = [
        {
          lineNo: 1,
          direction: 'debit',
          accountCode: '2241.05',
          accountName: `其他应付款-${inst?.typeLabel || '企业信用卡'}待清分款`,
          departmentName: dept?.name || '总部',
          amount: cleanRefund,
          summary: `企业卡消费退款冲回（原交易 ${orig.code}，原因：${reason}）`,
        },
        {
          lineNo: 2,
          direction: 'credit',
          accountCode: cat?.accountCode || '6602.01',
          accountName: cat?.accountName || '管理费用-差旅及企业直付',
          departmentName: dept?.name || '总部',
          amount: netReversal,
          summary: `冲回已入账企业卡直付费用（退款流水 ${refundTxnCode}）`,
        },
      ];
      if (taxReversal > 0) {
        lines.push({
          lineNo: 3,
          direction: 'credit',
          accountCode: '2221.01.01',
          accountName: '应交税费-应交增值税(进项税额转出)',
          departmentName: dept?.name || '总部',
          amount: taxReversal,
          summary: `按退款比例转出进项税`,
        });
      }

      // P2-A: 继承多项目分摊比例
      const refundAllocations: ProjectAllocation[] =
        item?.projectAllocations && item.projectAllocations.length > 0
          ? item.projectAllocations.map((pa) => ({
              projectId: pa.projectId,
              ratio: pa.ratio,
              amount: Number(((cleanRefund * pa.ratio) / 100).toFixed(2)),
            }))
          : item?.projectId || evt?.projectId
          ? [{ projectId: (item?.projectId || evt?.projectId)!, ratio: 100, amount: cleanRefund }]
          : [];

      refundEntry = {
        id: refAccId,
        voucherNo: refVoucherNo,
        reimbursementId: '',
        reimbursementCode: refundTxnCode,
        sourceType: 'corporate_card_refund',
        sourceLabel: '企业卡消费退款冲回',
        businessEventId: orig.businessEventId,
        transactionId: refundTxnId,
        legalEntityId: evt?.legalEntityId || inst?.legalEntityId || 'le-sh',
        postingDate: ts.slice(0, 10),
        totalDebit: cleanRefund,
        totalCredit: cleanRefund,
        advanceOffsetAmount: 0,
        allocations: refundAllocations,
        status: 'posted',
        createdBy: operator?.name || '林静',
        createdAt: ts,
        lines,
      };

      // P2-A: 若原交易已归档，追加独立冲回补充档案，绝不覆盖历史原件
      if (orig.archiveRecordId && orig.businessEventId) {
        refundArchive = {
          id: `arc-cc-ref-${uid}`,
          archiveNo: `ARC-CCREF-${String(uid).slice(-5)}`,
          spendMode: 'corporate_card',
          businessEventId: orig.businessEventId,
          reimbursementId: '',
          transactionId: refundTxnId,
          accountingEntryId: refAccId,
          paymentId: '',
          invoiceIds: inv ? [inv.id] : [],
          legalEntityId: evt?.legalEntityId || inst?.legalEntityId || 'le-sh',
          totalAmount: -cleanRefund,
          archivedAt: ts,
          archivedBy: operator?.name || '林静',
          retentionYears: 30,
          integrityHash: `SHA256-CCREF-${String(uid).slice(-8)}`,
          status: 'archived',
        };
      }
    }

    const refundTxn: Transaction = {
      id: refundTxnId,
      code: refundTxnCode,
      externalTxnId: `EXT-REF-${uid}`,
      source: orig.source,
      sourceLabel: `${orig.sourceLabel} · 退款冲回`,
      employeeId: orig.employeeId,
      merchant: `${orig.merchant}（退款）`,
      merchantCategory: orig.merchantCategory,
      city: orig.city,
      amount: -cleanRefund,
      currency: orig.currency,
      transactedAt: ts,
      matchStatus: orig.matchStatus,
      businessEventId: orig.businessEventId,
      expenseRequestId: orig.expenseRequestId,
      expenseItemId: orig.expenseItemId,
      suggestedCategoryId: orig.suggestedCategoryId,
      spendMode: 'corporate_card',
      paymentInstrumentId: orig.paymentInstrumentId,
      v12MatchState: 'auto_matched',
      cardSettlementStatus: 'refunded',
      accountingEntryId: refundEntry?.id,
      archiveRecordId: refundArchive?.id,
      budgetSettled: Boolean(refundEntry),
      transactionKind: isFullRefund && alreadyRefunded === 0 ? 'refund' : 'partial_refund',
      originalTransactionId: orig.id,
      refundedAmount: cleanRefund,
      conflictDetail: `关联原交易 ${orig.code}（原额 ¥${orig.amount.toLocaleString()}），退款说明：${reason}`,
    };

    const targetBudgetId =
      item?.budgetId ||
      inst?.linkedBudgetId ||
      (evt
        ? state.budgets.find((b) => b.dimension === 'department' && b.departmentId === evt.departmentId)?.id
        : undefined);

    setState((prev) => {
      // P1-C: 同步回滚关联 BudgetReservation.settledAmount → releasedAmount，维持预占守恒
      const linkedReq = orig.expenseRequestId
        ? prev.expenseRequests.find((r) => r.id === orig.expenseRequestId)
        : undefined;
      const nextReservations =
        refundEntry && linkedReq?.budgetReservationId
          ? prev.budgetReservations.map((r) => {
              if (r.id !== linkedReq.budgetReservationId) return r;
              const rollAmt = Math.min(r.settledAmount, cleanRefund);
              if (rollAmt <= 0) return r;
              const nextSettled = Number((r.settledAmount - rollAmt).toFixed(2));
              const nextReleased = Number((r.releasedAmount + rollAmt).toFixed(2));
              return {
                ...r,
                settledAmount: nextSettled,
                releasedAmount: nextReleased,
                status: nextSettled <= 0.01 ? ('released' as const) : r.status,
                updatedAt: ts,
              };
            })
          : prev.budgetReservations;

      return {
        ...prev,
        transactions: [
          refundTxn,
          ...prev.transactions.map((t) =>
            t.id === orig.id
              ? {
                  ...t,
                  refundedAmount: Number(((t.refundedAmount || 0) + cleanRefund).toFixed(2)),
                  cardSettlementStatus: isFullRefund ? ('refunded' as const) : t.cardSettlementStatus,
                }
              : t
          ),
        ],
        paymentInstruments: prev.paymentInstruments.map((p) => {
          if (p.id !== orig.paymentInstrumentId) return p;
          const nextUsed = Number(Math.max(0, p.usedLimit - cleanRefund).toFixed(2));
          return {
            ...p,
            usedLimit: nextUsed,
            availableLimit: Number(Math.max(0, p.creditLimit - nextUsed).toFixed(2)),
          };
        }),
        accountingEntries: refundEntry
          ? [refundEntry, ...prev.accountingEntries]
          : prev.accountingEntries,
        archiveRecords: refundArchive
          ? [refundArchive, ...prev.archiveRecords]
          : prev.archiveRecords,
        budgetReservations: nextReservations,
        budgets:
          refundEntry && targetBudgetId
            ? prev.budgets.map((b) =>
                b.id === targetBudgetId
                  ? {
                      ...b,
                      usedAmount: Number(Math.max(0, b.usedAmount - cleanRefund).toFixed(2)),
                      ledger: [
                        {
                          id: `bl-cc-ref-${uid}`,
                          timestamp: ts,
                          action: 'refund_reversal' as const,
                          amount: -cleanRefund,
                          refCode: refundTxnCode,
                          note: `企业卡交易 ${orig.code} 退款 ¥${cleanRefund.toLocaleString()}（${reason}），冲回已用预算（凭证 ${refundEntry.voucherNo}）`,
                          operatorName: operator?.name || '林静',
                        },
                        ...b.ledger,
                      ],
                    }
                  : b
              )
            : prev.budgets,
        auditLogs: appendAudit(
          prev,
          '企业消费直付',
          isFullRefund ? '企业卡消费全额退款' : '企业卡消费部分退款',
          refundTxnCode,
          `原交易 ${orig.code}（¥${orig.amount.toLocaleString()}）及原电子档案保留不变，新增独立退款记录 -¥${cleanRefund.toLocaleString()}（${reason}）${refundEntry ? `，已生成冲回凭证 ${refundEntry.voucherNo}` : '，已按比例恢复卡额度'}`
        ),
      };
    });

    pushToast(
      `已登记企业卡${isFullRefund ? '全额' : '部分'}退款 ${refundTxnCode}`,
      `原交易 ${orig.code} 保持不可篡改，已恢复卡额度 ¥${cleanRefund.toLocaleString()}${refundEntry ? ` 并生成冲回凭证 ${refundEntry.voucherNo}` : ''}`,
      'success'
    );
    return refundTxn;
  };

  // 企业卡消费交易撤销（仅限尚未过账入账的消费，恢复卡额度并标记撤销）
  const voidCorporateCardTransaction: PlatformContextValue['voidCorporateCardTransaction'] = (
    txnId,
    reason
  ) => {
    if (!requireRole(['finance', 'admin'], '撤销未入账企业卡消费')) return;
    const orig = state.transactions.find((t) => t.id === txnId);
    if (!orig) return;
    if (orig.isVoided || orig.cardSettlementStatus === 'voided') {
      pushToast('该交易已处于撤销状态', '无需重复撤销', 'info');
      return;
    }
    if (orig.transactionKind === 'refund' || orig.transactionKind === 'partial_refund') {
      pushToast('退款记录不可执行撤销', '退款冲回记录作为不可篡改审计凭证保留', 'warning');
      return;
    }
    if (orig.accountingEntryId || orig.budgetSettled) {
      pushToast('该交易已完成财务入账，不可直接撤销', '请使用“企业卡消费退款”功能生成红字冲回凭证', 'danger');
      return;
    }

    const ts = nowStamp();
    const releaseAmt = orig.cardLimitReleased
      ? 0
      : Number(Math.max(0, orig.amount - (orig.refundedAmount || 0)).toFixed(2));

    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        t.id === txnId
          ? {
              ...t,
              isVoided: true,
              voidReason: reason.trim() || '银行预授权/消费撤销',
              voidedAt: ts,
              cardSettlementStatus: 'voided',
              cardLimitReleased: true,
            }
          : t
      ),
      paymentInstruments:
        releaseAmt > 0
          ? prev.paymentInstruments.map((p) => {
              if (p.id !== orig.paymentInstrumentId) return p;
              const nextUsed = Number(Math.max(0, p.usedLimit - releaseAmt).toFixed(2));
              return {
                ...p,
                usedLimit: nextUsed,
                availableLimit: Number(Math.max(0, p.creditLimit - nextUsed).toFixed(2)),
              };
            })
          : prev.paymentInstruments,
      expenseItems: orig.expenseItemId
        ? prev.expenseItems.map((i) =>
            i.id === orig.expenseItemId
              ? { ...i, status: 'unmatched' as const, businessNote: `[已撤销] ${i.businessNote}` }
              : i
          )
        : prev.expenseItems,
      approvals: prev.approvals.map((a) =>
        a.targetType === 'card_exception' && a.targetId === txnId && a.status === 'pending'
          ? { ...a, status: 'rejected', decidedAt: ts, comment: `交易已撤销：${reason}` }
          : a
      ),
      auditLogs: appendAudit(
        prev,
        '企业消费直付',
        '撤销企业卡交易',
        orig.code,
        `已撤销未入账企业卡消费 ${orig.code}（${orig.merchant}，¥${orig.amount.toLocaleString()}），释放卡额度 ¥${releaseAmt.toLocaleString()}，原因：${reason}`
      ),
    }));

    pushToast(
      `已撤销企业卡交易 ${orig.code}`,
      `已恢复支付工具额度 ¥${releaseAmt.toLocaleString()}，该笔交易不再进入财务核算队列`,
      'warning'
    );
  };

  // ============================================================================
  // V1.2 模块二：供应商、采购合同、应付账款 (AP) 与对公付款
  // ============================================================================
  const createSupplier: PlatformContextValue['createSupplier'] = (input) => {
    if (!requireRole(['finance', 'admin'], '新增供应商档案')) return null;
    const uid = Date.now();
    const parsedDays = parseInt(input.paymentTerms.replace(/[^\d]/g, ''), 10);
    const sup: Supplier = {
      id: `sup-${uid}`,
      code: `SUP-${String(state.suppliers.length + 1).padStart(3, '0')}`,
      name: input.name.trim(),
      category: input.category,
      unifiedSocialCreditCode: input.creditCode.trim(),
      legalEntityId: input.defaultLegalEntityId,
      bankName: input.bankName.trim(),
      maskedBankAccount: input.bankAccountMasked.trim(),
      contactName: input.contactName.trim(),
      contactPhone: input.contactPhone.trim(),
      cooperationStatus: 'active',
      paymentTermsDays: Number.isFinite(parsedDays) && parsedDays > 0 ? parsedDays : 30,
      createdAt: nowStamp().slice(0, 10),
    };
    setState((prev) => ({
      ...prev,
      suppliers: [sup, ...prev.suppliers],
      auditLogs: appendAudit(
        prev,
        '供应商管理',
        '新建供应商档案',
        sup.code,
        `新增供应商 ${sup.name}（收款账户 ${sup.maskedBankAccount}）`
      ),
    }));
    pushToast(`已新增供应商 ${sup.code}`, sup.name, 'success');
    return sup;
  };

  // 采购事前申请：生成 BusinessEvent + ExpenseRequest + 唯一 BudgetReservation + 审批，后续采购合同可直接关联复用预算占用
  const submitProcurementRequest: PlatformContextValue['submitProcurementRequest'] = (input) => {
    const sup = state.suppliers.find((s) => s.id === input.supplierId);
    if (!sup) return null;
    const budget =
      state.budgets.find(
        (b) => b.dimension === 'department' && b.departmentId === input.departmentId
      ) || state.budgets[0];
    const available = budget.totalAmount - budget.usedAmount - budget.reservedAmount;
    if (budget.controlMode === 'hard_block' && input.estimatedAmount > available) {
      pushToast(
        '硬性预算阻断：部门可用预算不足',
        `采购申请预算 ¥${input.estimatedAmount.toLocaleString()} 超出当前可用预算 ¥${available.toLocaleString()}`,
        'danger'
      );
      return null;
    }

    const ts = nowStamp();
    const uid = Date.now();
    const evtId = `evt-pr-${uid}`;
    const reqId = `req-pr-${uid}`;
    const reqCode = `PR-2026-${String(uid).slice(-4)}`;
    const resId = `res-pr-${uid}`;
    const owner = state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
    const mgr = state.employees.find((e) => e.role === 'manager') || state.employees[0];

    const evt: BusinessEvent = {
      id: evtId,
      code: `EV-PR-${String(uid).slice(-4)}`,
      title: input.title.trim(),
      type: 'procurement',
      purpose: `${input.purpose.trim()}（拟合作供应商：${sup.name}）`,
      ownerId: owner.id,
      departmentId: input.departmentId,
      legalEntityId: input.legalEntityId,
      projectId: input.projectId,
      customerName: sup.name,
      destinationCity: '上海',
      startDate: input.startDate,
      endDate: input.endDate,
      days: 30,
      status: 'pending_approval',
      createdAt: ts,
    };

    const req: ExpenseRequest = {
      id: reqId,
      code: reqCode,
      businessEventId: evtId,
      applicantId: owner.id,
      departmentId: input.departmentId,
      legalEntityId: input.legalEntityId,
      projectId: input.projectId,
      title: input.title.trim(),
      purpose: `${input.purpose.trim()}（拟合作供应商：${sup.name}）`,
      destinationCity: '上海',
      startDate: input.startDate,
      endDate: input.endDate,
      days: 30,
      estimatedBreakdown: [
        {
          categoryId: 'cat-procure',
          label: `${sup.name} 采购预算`,
          amount: input.estimatedAmount,
          standardHint: '采购合同立项事前申请',
        },
      ],
      totalEstimatedAmount: input.estimatedAmount,
      appliedPolicyIds: ['pol-ctr-01'],
      budgetId: budget.id,
      budgetReservationId: resId,
      status: 'pending_approval',
      createdAt: ts,
      updatedAt: ts,
    };

    const reservation: BudgetReservation = {
      id: resId,
      budgetId: budget.id,
      expenseRequestId: reqId,
      businessEventId: evtId,
      sourceType: 'expense_request',
      sourceRefCode: reqCode,
      reservedAmount: input.estimatedAmount,
      settledAmount: 0,
      releasedAmount: 0,
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
    };

    const approval: Approval = {
      id: `apr-pr-${uid}`,
      targetType: 'expense_request',
      targetId: reqId,
      targetCode: reqCode,
      targetTitle: `采购申请：${input.title.trim()}（${sup.name} · ¥${input.estimatedAmount.toLocaleString()}）`,
      applicantId: owner.id,
      approverId: mgr.id,
      stepName: '管理层采购立项审批',
      stepOrder: 1,
      status: 'pending',
      dueAt: '2026-11-29 18:00',
      createdAt: ts,
    };

    setState((prev) => ({
      ...prev,
      businessEvents: [evt, ...prev.businessEvents],
      expenseRequests: [req, ...prev.expenseRequests],
      budgetReservations: [reservation, ...prev.budgetReservations],
      approvals: [approval, ...prev.approvals],
      budgets: prev.budgets.map((b) =>
        b.id === budget.id
          ? {
              ...b,
              reservedAmount: Number((b.reservedAmount + input.estimatedAmount).toFixed(2)),
              ledger: [
                {
                  id: `bl-pr-res-${uid}`,
                  timestamp: ts,
                  action: 'reserve',
                  amount: input.estimatedAmount,
                  refCode: reqCode,
                  note: `提交采购申请《${input.title.trim()}》预占部门预算 ¥${input.estimatedAmount.toLocaleString()}（后续登记合同时复用，不重复占用）`,
                  operatorName: owner.name,
                },
                ...b.ledger,
              ],
            }
          : b
      ),
      auditLogs: appendAudit(
        prev,
        '采购与合同',
        '提交采购事前申请',
        reqCode,
        `申请向 ${sup.name} 采购《${input.title.trim()}》，预估 ¥${input.estimatedAmount.toLocaleString()}，已占预算并提交审批`
      ),
    }));

    pushToast(
      `采购申请 ${reqCode} 已提交审批`,
      `已占用统一预算 ¥${input.estimatedAmount.toLocaleString()}；审批通过后可在“供应商与应付”中关联登记合同`,
      'success'
    );
    return req;
  };

  const createPurchaseContract: PlatformContextValue['createPurchaseContract'] = (input) => {
    const sup = state.suppliers.find((s) => s.id === input.supplierId);
    if (!sup) return null;
    const linkedReq = input.procurementRequestId
      ? state.expenseRequests.find((r) => r.id === input.procurementRequestId)
      : undefined;
    const linkedRes = linkedReq?.budgetReservationId
      ? state.budgetReservations.find((r) => r.id === linkedReq.budgetReservationId)
      : undefined;
    // P0-A: 支持直接绑定既有 BusinessEvent（实现单事件混合员工报销 / 企业卡 / 供应商应付 / SaaS）
    const linkedEvt = linkedReq
      ? state.businessEvents.find((e) => e.id === linkedReq.businessEventId)
      : input.businessEventId
      ? state.businessEvents.find((e) => e.id === input.businessEventId)
      : undefined;

    const budget =
      (linkedReq ? state.budgets.find((b) => b.id === linkedReq.budgetId) : undefined) ||
      state.budgets.find(
        (b) => b.dimension === 'department' && b.departmentId === input.departmentId
      ) ||
      state.budgets[0];

    const available = budget.totalAmount - budget.usedAmount - budget.reservedAmount;
    const existingReserved = linkedRes
      ? Math.max(0, linkedRes.reservedAmount - linkedRes.settledAmount - linkedRes.releasedAmount)
      : 0;
    const reserveDelta = Number((input.totalAmount - existingReserved).toFixed(2));

    if (budget.controlMode === 'hard_block' && reserveDelta > available + 0.01) {
      pushToast(
        '硬性预算阻断：部门可用预算不足',
        `合同需新增占用 ¥${reserveDelta.toLocaleString()}，超出当前可用预算 ¥${available.toLocaleString()}`,
        'danger'
      );
      return null;
    }

    const ts = nowStamp();
    const uid = Date.now();
    const evtId = linkedEvt?.id || `evt-ctr-${uid}`;
    const ctrId = `ctr-${uid}`;
    const ctrCode = `CTR-2026-${String(uid).slice(-4)}`;
    const resId = linkedRes?.id || `res-ctr-${uid}`;
    const mgr = state.employees.find((e) => e.role === 'manager') || state.employees[0];
    const owner = state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
    const finalProjectId = input.projectId || linkedEvt?.projectId;

    const evt: BusinessEvent | null = linkedEvt
      ? null
      : {
          id: evtId,
          code: `EV-CTR-${String(uid).slice(-4)}`,
          title: input.title.trim(),
          type: 'procurement',
          purpose: `供应商采购合同（${sup.name}，总额 ¥${input.totalAmount.toLocaleString()}）`,
          ownerId: owner.id,
          departmentId: input.departmentId,
          legalEntityId: input.legalEntityId,
          projectId: finalProjectId,
          customerName: sup.name,
          destinationCity: '上海',
          startDate: input.startDate,
          endDate: input.endDate,
          days: 30,
          status: 'pending_approval',
          createdAt: ts,
        };

    const contract: PurchaseContract = {
      id: ctrId,
      code: ctrCode,
      title: input.title.trim(),
      supplierId: sup.id,
      businessEventId: evtId,
      procurementRequestId: linkedReq?.id,
      legalEntityId: input.legalEntityId,
      departmentId: input.departmentId,
      projectId: finalProjectId,
      budgetId: budget.id,
      budgetReservationId: resId,
      contractType: input.contractType,
      paymentScheduleType: input.milestones.length > 1 ? 'installment' : 'one_time',
      paymentScheduleLabel:
        input.milestones.length > 1 ? `分 ${input.milestones.length} 期里程碑对公付款` : '一次性对公结算',
      totalAmount: input.totalAmount,
      paidAmount: 0,
      startDate: input.startDate,
      endDate: input.endDate,
      ownerId: owner.id,
      status: 'pending_approval',
      milestones: input.milestones.map((m, idx) => ({
        id: `ms-${uid}-${idx + 1}`,
        stageName: m.label,
        dueDate: m.dueDate,
        amount: m.amount,
        ratio: Math.round((m.amount / Math.max(1, input.totalAmount)) * 100),
        status: 'scheduled',
      })),
      createdAt: ts.slice(0, 10),
    };

    const newReservation: BudgetReservation | null = linkedRes
      ? null
      : {
          id: resId,
          budgetId: budget.id,
          expenseRequestId: '',
          businessEventId: evtId,
          sourceType: 'purchase_contract',
          sourceRefCode: ctrCode,
          contractId: ctrId,
          reservedAmount: input.totalAmount,
          settledAmount: 0,
          releasedAmount: 0,
          status: 'active',
          createdAt: ts,
          updatedAt: ts,
        };

    const approval: Approval = {
      id: `apr-ctr-${uid}`,
      targetType: 'purchase_contract',
      targetId: ctrId,
      targetCode: ctrCode,
      targetTitle: `${input.title}（${sup.name} · ¥${input.totalAmount.toLocaleString()}）`,
      applicantId: owner.id,
      approverId: mgr.id,
      stepName: '管理层采购合同审批',
      stepOrder: 1,
      status: 'pending',
      dueAt: '2026-11-29 18:00',
      createdAt: ts,
    };

    setState((prev) => ({
      ...prev,
      businessEvents: evt ? [evt, ...prev.businessEvents] : prev.businessEvents,
      purchaseContracts: [contract, ...prev.purchaseContracts],
      budgetReservations: newReservation
        ? [newReservation, ...prev.budgetReservations]
        : prev.budgetReservations.map((r) =>
            r.id === resId
              ? {
                  ...r,
                  contractId: ctrId,
                  sourceType: 'purchase_contract',
                  sourceRefCode: ctrCode,
                  reservedAmount: Number((r.settledAmount + r.releasedAmount + input.totalAmount).toFixed(2)),
                  updatedAt: ts,
                }
              : r
          ),
      approvals: [approval, ...prev.approvals],
      budgets:
        Math.abs(reserveDelta) > 0.01
          ? prev.budgets.map((b) =>
              b.id === budget.id
                ? {
                    ...b,
                    reservedAmount: Number(Math.max(0, b.reservedAmount + reserveDelta).toFixed(2)),
                    ledger: [
                      {
                        id: `bl-ctr-res-${uid}`,
                        timestamp: ts,
                        action: reserveDelta > 0 ? 'reserve' : 'release_residual',
                        amount: reserveDelta,
                        refCode: ctrCode,
                        note: linkedReq
                          ? `合同 ${ctrCode} 复用采购申请 ${linkedReq.code} 预算占用（差额调整 ${reserveDelta >= 0 ? '+' : ''}¥${reserveDelta.toLocaleString()}，无重复占用）`
                          : `新建采购合同《${input.title}》自动占用统一预算 ¥${input.totalAmount.toLocaleString()}`,
                        operatorName: owner.name,
                      },
                      ...b.ledger,
                    ],
                  }
                : b
            )
          : prev.budgets,
      auditLogs: appendAudit(
        prev,
        '采购与合同',
        '新建采购合同并占预算',
        ctrCode,
        `供应商 ${sup.name}，总额 ¥${input.totalAmount.toLocaleString()}${linkedReq ? `（关联采购申请 ${linkedReq.code}，复用原预算占用）` : ''}，已提交管理层审批`
      ),
    }));

    pushToast(
      `采购合同 ${ctrCode} 已提交审批`,
      linkedReq
        ? `已复用采购申请 ${linkedReq.code} 预算占用（差额 ${reserveDelta >= 0 ? '+' : ''}¥${reserveDelta.toLocaleString()}），杜绝重复占预算`
        : `预算池已锁定 ¥${input.totalAmount.toLocaleString()}，审批通过后即可登记发票并生成应付`,
      'success'
    );
    return contract;
  };

  // 合同提前终止：取消未登记里程碑并按剩余未核销占用释放统一预算
  const terminatePurchaseContract: PlatformContextValue['terminatePurchaseContract'] = (
    contractId,
    reason
  ) => {
    if (!requireRole(['finance', 'admin'], '终止采购合同并释放剩余预算')) return;
    const ctr = state.purchaseContracts.find((c) => c.id === contractId);
    if (!ctr || ctr.status === 'terminated' || ctr.status === 'completed') return;
    const ts = nowStamp();
    const uid = Date.now();
    const operator = state.employees.find((e) => e.id === state.currentUserId);

    setState((prev) => {
      const res = ctr.budgetReservationId
        ? prev.budgetReservations.find((r) => r.id === ctr.budgetReservationId)
        : undefined;
      const openApUnpaid = prev.accountsPayable
        .filter((a) => a.contractId === ctr.id && a.status !== 'archived')
        .reduce((s, a) => s + a.unpaidAmount, 0);
      const resRemain =
        res && (res.status === 'active' || res.status === 'partially_settled')
          ? Math.max(0, res.reservedAmount - res.settledAmount - res.releasedAmount)
          : 0;
      // 仅释放尚未形成待付 AP 的剩余占用，确保已确认应付仍有预算覆盖
      const releasable = Number(Math.max(0, resRemain - openApUnpaid).toFixed(2));

      return {
        ...prev,
        purchaseContracts: prev.purchaseContracts.map((c) =>
          c.id === contractId
            ? {
                ...c,
                status: 'terminated',
                terminatedAt: ts,
                terminationReason: reason.trim() || '双方协商提前终止合同',
                milestones: c.milestones.map((m) =>
                  m.status === 'scheduled' ? { ...m, status: 'cancelled' as const } : m
                ),
              }
            : c
        ),
        budgetReservations:
          res && releasable > 0
            ? prev.budgetReservations.map((r) => {
                if (r.id !== res.id) return r;
                const nextRel = Number((r.releasedAmount + releasable).toFixed(2));
                const left = Math.max(0, r.reservedAmount - r.settledAmount - nextRel);
                return {
                  ...r,
                  releasedAmount: nextRel,
                  status: left <= 0.01 ? ('released' as const) : ('partially_settled' as const),
                  updatedAt: ts,
                };
              })
            : prev.budgetReservations,
        budgets:
          releasable > 0
            ? prev.budgets.map((b) =>
                b.id === ctr.budgetId
                  ? {
                      ...b,
                      reservedAmount: Number(Math.max(0, b.reservedAmount - releasable).toFixed(2)),
                      ledger: [
                        {
                          id: `bl-ctr-term-${uid}`,
                          timestamp: ts,
                          action: 'release_termination' as const,
                          amount: -releasable,
                          refCode: ctr.code,
                          note: `采购合同 ${ctr.code} 终止（${reason}），释放剩余未执行预算占用 ¥${releasable.toLocaleString()}`,
                          operatorName: operator?.name || '林静',
                        },
                        ...b.ledger,
                      ],
                    }
                  : b
              )
            : prev.budgets,
        // P1-D: 同步关闭待审批合同审批单，防止终止后仍可被管理层误批复为生效态
        approvals: prev.approvals.map((a) =>
          a.targetType === 'purchase_contract' && a.targetId === contractId && a.status === 'pending'
            ? {
                ...a,
                status: 'rejected' as const,
                decidedAt: ts,
                comment: `合同已提前终止，审批任务自动关闭（${reason}）`,
              }
            : a
        ),
        auditLogs: appendAudit(
          prev,
          '采购与合同',
          '提前终止采购合同',
          ctr.code,
          `已终止合同《${ctr.title}》，取消剩余未登记里程碑并释放预算占用 ¥${releasable.toLocaleString()}，原因：${reason}`
        ),
      };
    });

    pushToast(
      `采购合同 ${ctr.code} 已终止`,
      '未执行里程碑已取消，剩余未占用预算已自动释放回部门预算池',
      'warning'
    );
  };

  const registerApFromContract: PlatformContextValue['registerApFromContract'] = (
    contractId,
    milestoneId,
    invoiceInfo
  ) => {
    if (!requireRole(['finance', 'admin'], '登记供应商发票并生成应付')) return null;
    const ctr = state.purchaseContracts.find((c) => c.id === contractId);
    const ms = ctr?.milestones.find((m) => m.id === milestoneId);
    const sup = ctr ? state.suppliers.find((s) => s.id === ctr.supplierId) : undefined;
    if (!ctr || !ms || !sup) return null;
    if (ctr.status !== 'active') {
      pushToast('合同当前状态不允许登记发票应付', '仅“履约中”合同可登记供应商发票（待审批或已终止合同不可操作）', 'warning');
      return null;
    }
    if (ms.status === 'cancelled') {
      pushToast('该里程碑已随合同终止取消', '无法再生成应付账款', 'warning');
      return null;
    }
    if (ms.accountsPayableId) {
      pushToast('该里程碑已生成应付账款', '系统已防止重复登记同一里程碑应付', 'warning');
      return null;
    }

    const ts = nowStamp();
    const uid = Date.now();
    const rawInvNo = invoiceInfo.invoiceNumber.trim() || `91${String(uid).slice(-6)}`;
    // P0-C: 跨支出模式全局发票号查重（拦截员工报销 / 企业卡 / 其他 AP / SaaS 已占用的有效发票号）
    const dupInv = findGlobalDuplicateInvoice(state.invoices, rawInvNo);
    if (dupInv) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(
          prev,
          '应付账款管理',
          '跨支出模式重复发票拦截',
          rawInvNo,
          `合同 ${ctr.code}（${ms.stageName}）尝试登记重复发票号 ${rawInvNo}，与系统已有有效发票（${dupInv.sellerName} · ¥${dupInv.totalAmount.toLocaleString()}）冲突，已拦截`
        ),
      }));
      pushToast(
        `跨模式重复发票拦截：${rawInvNo}`,
        `发票号 ${rawInvNo} 已被系统其他支出单据（${dupInv.sellerName} · ¥${dupInv.totalAmount.toLocaleString()}）占用，严禁在不同支出模式中重复立账`,
        'danger'
      );
      return null;
    }

    const linkedSaas =
      ctr.contractType === 'saas_subscription'
        ? state.saasSubscriptions.find((s) => s.contractId === ctr.id)
        : undefined;
    const cat = state.categories.find((c) => c.id === invoiceInfo.categoryId);
    const rate = cat?.taxDeductible ? cat.defaultTaxRate : 0.06;
    const taxAmt = Number((ms.amount - ms.amount / (1 + rate)).toFixed(2));
    const invId = `inv-ap-${uid}`;
    const apId = `ap-${uid}`;
    const apCode = `AP-2026-${String(uid).slice(-4)}`;

    const inv: Invoice = {
      id: invId,
      invoiceCode: `263100${String(uid).slice(-6)}`,
      invoiceNumber: rawInvNo,
      type: 'vat_electronic',
      typeLabel: '数电增值税专用发票（供应商对公开具）',
      sellerName: sup.name,
      sellerTaxId: sup.unifiedSocialCreditCode,
      buyerName: state.enterpriseName,
      issueDate: ts.slice(0, 10),
      amount: Number((ms.amount - taxAmt).toFixed(2)),
      taxAmount: taxAmt,
      totalAmount: ms.amount,
      ownerId: state.currentUserId,
      ocrConfidence: 0.99,
      verificationStatus: 'verified',
      verificationSource: 'simulated_local_engine',
      attachmentFormat: 'XML+OFD',
      fileName: `${apCode}_供应商专票.xml`,
      uploadedAt: ts,
    };

    const ap: AccountsPayable = {
      id: apId,
      code: apCode,
      title: `${ctr.title} · ${ms.stageName}`,
      supplierId: sup.id,
      contractId: ctr.id,
      milestoneId: ms.id,
      saasSubscriptionId: linkedSaas?.id,
      businessEventId: ctr.businessEventId,
      legalEntityId: ctr.legalEntityId,
      departmentId: ctr.departmentId,
      projectId: ctr.projectId,
      budgetId: ctr.budgetId,
      budgetReservationId: ctr.budgetReservationId,
      categoryId: invoiceInfo.categoryId,
      invoiceIds: [invId],
      totalAmount: ms.amount,
      taxAmount: taxAmt,
      paidAmount: 0,
      unpaidAmount: ms.amount,
      offsetAmount: 0,
      creditMemos: [],
      dueDate: invoiceInfo.dueDate || ms.dueDate,
      paymentPlanNote: `合同 ${ctr.code}（${ms.stageName}），到期日 ${invoiceInfo.dueDate || ms.dueDate} 前对公结算`,
      status: 'pending_confirm',
      paymentIds: [],
      createdAt: ts,
      updatedAt: ts,
    };

    setState((prev) => ({
      ...prev,
      invoices: [inv, ...prev.invoices],
      accountsPayable: [ap, ...prev.accountsPayable],
      purchaseContracts: prev.purchaseContracts.map((c) =>
        c.id === ctr.id
          ? {
              ...c,
              milestones: c.milestones.map((m) =>
                m.id === ms.id ? { ...m, status: 'ap_created', accountsPayableId: apId } : m
              ),
            }
          : c
      ),
      saasSubscriptions: linkedSaas
        ? prev.saasSubscriptions.map((s) =>
            s.id === linkedSaas.id
              ? { ...s, accountsPayableIds: Array.from(new Set([...s.accountsPayableIds, apId])) }
              : s
          )
        : prev.saasSubscriptions,
      auditLogs: appendAudit(
        prev,
        '应付账款管理',
        '登记供应商发票并生成应付',
        apCode,
        `合同 ${ctr.code}（${ms.stageName}）登记专票 ${inv.invoiceNumber}，生成应付 ¥${ms.amount.toLocaleString()}`
      ),
    }));

    pushToast(
      `已生成应付账款 ${apCode}`,
      `已关联专票 ${inv.invoiceNumber}，请点击“确认应付并入账制证”生成唯一费用计提凭证`,
      'success'
    );
    return ap;
  };

  // 确认应付并生成唯一一次费用/进项税计提凭证（后续分期付款只做 2202 冲销，绝不重复记费用！）
  const confirmApAndBookAccrual: PlatformContextValue['confirmApAndBookAccrual'] = (apId) => {
    if (!requireRole(['finance', 'admin'], '确认应付并计提会计凭证')) return null;
    const ap = state.accountsPayable.find((a) => a.id === apId);
    if (!ap) return null;
    if (ap.accountingEntryId) {
      pushToast('该应付账款已完成费用入账制证', '系统已拦截重复计提费用分录', 'warning');
      return null;
    }

    const ts = nowStamp();
    const uid = Date.now();
    const sup = state.suppliers.find((s) => s.id === ap.supplierId);
    const cat = state.categories.find((c) => c.id === ap.categoryId);
    const dept = state.organizations.find((o) => o.id === ap.departmentId);
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const netAmt = Number((ap.totalAmount - ap.taxAmount).toFixed(2));
    const accId = `acc-ap-accrual-${uid}`;
    const voucherNo = `记-AP-${ts.slice(0, 7).replace('-', '')}-${String(uid).slice(-4)}`;

    const isSaasAp = Boolean(ap.saasSubscriptionId);
    const lines: AccountingEntry['lines'] = [
      {
        lineNo: 1,
        direction: 'debit',
        accountCode: isSaasAp ? '1123.02' : cat?.accountCode || '6602.07.01',
        accountName: isSaasAp
          ? '预付账款-待摊SaaS软件订阅费'
          : cat?.accountName || '管理费用-采购与专业服务费',
        departmentName: dept?.name || '总部',
        amount: netAmt,
        summary: isSaasAp
          ? `SaaS 订阅待摊入账（不含税）：${ap.title}（${ap.code}）`
          : `应付计提：${ap.title}（${ap.code}）`,
      },
    ];
    if (ap.taxAmount > 0) {
      lines.push({
        lineNo: lines.length + 1,
        direction: 'debit',
        accountCode: '2221.01.01',
        accountName: '应交税费-应交增值税(进项税额)',
        departmentName: dept?.name || '总部',
        amount: ap.taxAmount,
        summary: `供应商专票进项税（${sup?.name || ''}）`,
      });
    }
    lines.push({
      lineNo: lines.length + 1,
      direction: 'credit',
      accountCode: '2202.01',
      accountName: `应付账款-${sup?.name || '供应商'}`,
      departmentName: dept?.name || '总部',
      amount: ap.totalAmount,
      summary: `确认对公应付账款 ${ap.code}（后续分期付款仅冲销应付科目，不重复计费）`,
    });

    const entry: AccountingEntry = {
      id: accId,
      voucherNo,
      reimbursementId: ap.id,
      reimbursementCode: ap.code,
      sourceType: 'supplier_ap_accrual',
      sourceLabel: isSaasAp ? 'SaaS 订阅对公应付待摊入账' : '供应商应付确认入账',
      businessEventId: ap.businessEventId,
      accountsPayableId: ap.id,
      saasSubscriptionId: ap.saasSubscriptionId,
      legalEntityId: ap.legalEntityId,
      postingDate: ts.slice(0, 10),
      totalDebit: ap.totalAmount,
      totalCredit: ap.totalAmount,
      advanceOffsetAmount: 0,
      allocations: ap.projectId
        ? [{ projectId: ap.projectId, ratio: 100, amount: ap.totalAmount }]
        : [],
      status: 'posted',
      createdBy: operator?.name || '林静',
      createdAt: ts,
      lines,
    };

    // 同步写入一条 ap_booked 状态的统一 ExpenseItem，确保业务事件/费用口径与 AP 联动但不进入员工报销
    const apItemId = `item-ap-${uid}`;
    const apItem: ExpenseItem = {
      id: apItemId,
      code: `EXP-AP-${String(uid).slice(-4)}`,
      businessEventId: ap.businessEventId,
      invoiceId: ap.invoiceIds[0],
      employeeId: operator?.id || state.currentUserId,
      departmentId: ap.departmentId,
      projectId: ap.projectId,
      categoryId: ap.categoryId,
      merchant: sup?.name || '供应商',
      city: '上海',
      incurredDate: ts.slice(0, 10),
      amount: ap.totalAmount,
      taxAmount: ap.taxAmount,
      quantity: 1,
      unitLabel: '项',
      businessNote: `供应商对公应付计提（${ap.code} · 凭证 ${voucherNo}）`,
      budgetId: ap.budgetId,
      spendMode: 'supplier_ap',
      supplierId: ap.supplierId,
      contractId: ap.contractId,
      accountsPayableId: ap.id,
      accountingEntryId: accId,
      status: 'ap_booked',
    };

    setState((prev) => ({
      ...prev,
      accountingEntries: [entry, ...prev.accountingEntries],
      expenseItems: [apItem, ...prev.expenseItems],
      accountsPayable: prev.accountsPayable.map((a) =>
        a.id === apId
          ? {
              ...a,
              status: a.paidAmount > 0 ? 'partially_paid' : 'confirmed',
              accountingEntryId: accId,
              updatedAt: ts,
            }
          : a
      ),
      auditLogs: appendAudit(
        prev,
        '应付账款管理',
        '确认应付并生成费用计提凭证',
        voucherNo,
        `应付单 ${ap.code}（¥${ap.totalAmount.toLocaleString()}）计提入账完成，可发起全额或分期对公付款`
      ),
    }));

    pushToast(
      `应付计提凭证 ${voucherNo} 已过账`,
      `应付单 ${ap.code} 已确认（未付余额 ¥${ap.unpaidAmount.toLocaleString()}），可发起分期或全额对公付款`,
      'success'
    );
    return entry;
  };

  // 发起供应商对公付款（严格扣除在途 pending/processing 金额，杜绝并发超付/重复付款）
  const initiateSupplierPayment: PlatformContextValue['initiateSupplierPayment'] = (
    apId,
    payAmount,
    installmentLabel
  ) => {
    if (!requireRole(['finance', 'admin'], '发起供应商对公付款')) return null;
    const ap = state.accountsPayable.find((a) => a.id === apId);
    if (!ap) return null;
    if (ap.status !== 'confirmed' && ap.status !== 'partially_paid') {
      pushToast('应付状态不允许发起付款', '请先确认应付账款并生成计提凭证后再发起对公打款', 'warning');
      return null;
    }
    const cleanAmt = Number(payAmount.toFixed(2));
    const inFlightAmount = state.payments
      .filter(
        (p) =>
          p.paymentType === 'supplier_ap' &&
          p.accountsPayableId === ap.id &&
          (p.status === 'pending' || p.status === 'processing')
      )
      .reduce((s, p) => s + p.amount, 0);
    const availableToInitiate = Number(Math.max(0, ap.unpaidAmount - inFlightAmount).toFixed(2));

    if (cleanAmt <= 0) {
      pushToast('请输入有效的付款金额', '付款金额必须大于 ¥0', 'danger');
      return null;
    }
    if (cleanAmt > availableToInitiate + 0.01) {
      pushToast(
        '幂等防超付拦截：付款金额超出可发起余额',
        `未付余额 ¥${ap.unpaidAmount.toLocaleString()}，其中在途付款 ¥${inFlightAmount.toLocaleString()}，当前最多可再发起 ¥${availableToInitiate.toLocaleString()}`,
        'danger'
      );
      return null;
    }

    const sup = state.suppliers.find((s) => s.id === ap.supplierId);
    const ts = nowStamp();
    const uid = Date.now();
    const payId = `pay-ap-${uid}`;
    const payNo = `PAY-AP-${String(uid).slice(-5)}`;

    const payment: Payment = {
      id: payId,
      paymentNo: payNo,
      paymentType: 'supplier_ap',
      reimbursementId: '',
      reimbursementCode: ap.code,
      accountsPayableId: ap.id,
      accountsPayableCode: ap.code,
      supplierId: ap.supplierId,
      contractId: ap.contractId,
      accountingEntryId: ap.accountingEntryId || '',
      payeeEmployeeId: '',
      payeeName: sup?.name || '供应商',
      bankName: sup?.bankName || '招商银行上海分行',
      bankAccount: sup?.maskedBankAccount || '对公银行账户',
      legalEntityId: ap.legalEntityId,
      amount: cleanAmt,
      installmentLabel: installmentLabel.trim() || `第 ${ap.paymentIds.length + 1} 期对公付款`,
      channel: '银企直联-对公模拟通道',
      status: 'processing',
      scheduledDate: ts.slice(0, 10),
    };

    setState((prev) => ({
      ...prev,
      payments: [payment, ...prev.payments],
      accountsPayable: prev.accountsPayable.map((a) =>
        a.id === apId ? { ...a, paymentIds: [...a.paymentIds, payId], updatedAt: ts } : a
      ),
      auditLogs: appendAudit(
        prev,
        '对公资金付款',
        '发起供应商对公付款指令',
        payNo,
        `向 ${payment.payeeName} 发起 ${payment.installmentLabel} ¥${cleanAmt.toLocaleString()}（对应应付 ${ap.code}，在途校验通过）`
      ),
    }));

    pushToast(
      `已发起供应商对公付款 ${payNo}`,
      `${payment.installmentLabel} ¥${cleanAmt.toLocaleString()} 已推送至银企对公模拟通道，到账后自动扣减未付余额并核销预算`,
      'info'
    );
    return payment;
  };

  // 推进供应商对公付款：仅在回执 paid 时原子更新 AP paid/unpaid、生成 2202/1002 清账凭证（不重复记费用）、按实付核销统一预算，联动更新 SaaS 已入预付，全额结清后归档
  const advanceSupplierPayment: PlatformContextValue['advanceSupplierPayment'] = (paymentId) => {
    if (!requireRole(['finance', 'admin'], '确认供应商对公付款回执')) return;
    const pay = state.payments.find((p) => p.id === paymentId && p.paymentType === 'supplier_ap');
    if (!pay || pay.status === 'paid' || pay.status === 'failed') return;

    const ts = nowStamp();
    const uid = Date.now();
    const nextStatus: Payment['status'] = pay.status === 'pending' ? 'processing' : 'paid';
    if (nextStatus === 'processing') {
      setState((prev) => ({
        ...prev,
        payments: prev.payments.map((p) =>
          p.id === paymentId ? { ...p, status: 'processing' } : p
        ),
      }));
      pushToast(`对公付款单 ${pay.paymentNo} 已推送银行`, '等待对公银行回执确认', 'info');
      return;
    }

    const ap = state.accountsPayable.find((a) => a.id === pay.accountsPayableId);
    if (!ap) return;
    const offsetAmt = ap.offsetAmount || 0;
    const nextPaid = Number((ap.paidAmount + pay.amount).toFixed(2));
    if (nextPaid + offsetAmt > ap.totalAmount + 0.01) {
      pushToast(
        '防超付拦截：该笔付款将导致实付+冲减超出应付总额',
        `应付总额 ¥${ap.totalAmount.toLocaleString()}，已付 ¥${ap.paidAmount.toLocaleString()}，已冲减 ¥${offsetAmt.toLocaleString()}，本次 ¥${pay.amount.toLocaleString()} 超限`,
        'danger'
      );
      return;
    }

    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const dept = state.organizations.find((o) => o.id === ap.departmentId);

    const nextUnpaid = Number(Math.max(0, ap.totalAmount - nextPaid - offsetAmt).toFixed(2));
    const isFullyPaid = nextUnpaid <= 0.01;

    // 独立清账凭证：只借记 2202.01 应付账款、贷记 1002.01 银行存款 —— 严禁重复记入费用科目！
    const clearAccId = `acc-ap-pay-${uid}`;
    const clearVoucherNo = `付-AP-${ts.slice(0, 7).replace('-', '')}-${String(uid).slice(-4)}`;
    const clearEntry: AccountingEntry = {
      id: clearAccId,
      voucherNo: clearVoucherNo,
      reimbursementId: ap.id,
      reimbursementCode: ap.code,
      sourceType: 'supplier_ap_payment',
      sourceLabel: '供应商对公付款清账',
      businessEventId: ap.businessEventId,
      accountsPayableId: ap.id,
      paymentId: pay.id,
      legalEntityId: ap.legalEntityId,
      postingDate: ts.slice(0, 10),
      totalDebit: pay.amount,
      totalCredit: pay.amount,
      advanceOffsetAmount: 0,
      allocations: [],
      status: 'posted',
      createdBy: operator?.name || '资金出纳',
      createdAt: ts,
      lines: [
        {
          lineNo: 1,
          direction: 'debit',
          accountCode: '2202.01',
          accountName: `应付账款-${pay.payeeName}`,
          departmentName: dept?.name || '总部',
          amount: pay.amount,
          summary: `冲销应付账款 ${ap.code}（${pay.installmentLabel || '对公付款'}）`,
        },
        {
          lineNo: 2,
          direction: 'credit',
          accountCode: '1002.01',
          accountName: '银行存款-对公基本户(模拟)',
          departmentName: dept?.name || '总部',
          amount: pay.amount,
          summary: `银企对公打款 ${pay.paymentNo} 至 ${pay.bankAccount}`,
        },
      ],
    };

    const createdArchive: ArchiveRecord | undefined = isFullyPaid
      ? {
          id: `arc-ap-${uid}`,
          archiveNo: `ARC-AP-${String(uid).slice(-5)}`,
          spendMode: 'supplier_ap',
          businessEventId: ap.businessEventId,
          reimbursementId: '',
          accountsPayableId: ap.id,
          contractId: ap.contractId,
          accountingEntryId: ap.accountingEntryId || clearAccId,
          paymentId: pay.id,
          invoiceIds: ap.invoiceIds,
          legalEntityId: ap.legalEntityId,
          totalAmount: ap.totalAmount,
          archivedAt: ts,
          archivedBy: operator?.name || '资金出纳',
          retentionYears: 30,
          integrityHash: `SHA256-AP-${String(uid).slice(-8)}`,
          status: 'archived',
        }
      : undefined;

    setState((prev) => {
      // 按本次实际出账金额核销统一预算（优先扣减该合同/AP的活跃预算占用）
      const activeRes = ap.budgetReservationId
        ? prev.budgetReservations.find(
            (r) =>
              r.id === ap.budgetReservationId &&
              (r.status === 'active' || r.status === 'partially_settled')
          )
        : undefined;
      const resRemain = activeRes
        ? Math.max(0, activeRes.reservedAmount - activeRes.settledAmount - activeRes.releasedAmount)
        : 0;
      const consumeRes = Math.min(resRemain, pay.amount);

      const nextReservations = activeRes
        ? prev.budgetReservations.map((r) => {
            if (r.id !== activeRes.id) return r;
            const nextResSettled = Number((r.settledAmount + consumeRes).toFixed(2));
            const left = Math.max(0, r.reservedAmount - nextResSettled - r.releasedAmount);
            return {
              ...r,
              settledAmount: nextResSettled,
              status: left <= 0.01 ? ('settled' as const) : ('partially_settled' as const),
              updatedAt: ts,
            };
          })
        : prev.budgetReservations;

      const nextBudgets = prev.budgets.map((b) =>
        b.id === ap.budgetId
          ? {
              ...b,
              reservedAmount: Number(Math.max(0, b.reservedAmount - consumeRes).toFixed(2)),
              usedAmount: Number((b.usedAmount + pay.amount).toFixed(2)),
              ledger: [
                {
                  id: `bl-ap-pay-${uid}`,
                  timestamp: ts,
                  action: 'settle_exact' as const,
                  amount: pay.amount,
                  refCode: pay.paymentNo,
                  note: `供应商对公付款 ${pay.paymentNo}（${pay.installmentLabel || ''}）实付核销预算 ¥${pay.amount.toLocaleString()}（冲减合同占用 ¥${consumeRes.toLocaleString()}）`,
                  operatorName: operator?.name || '资金出纳',
                },
                ...b.ledger,
              ],
            }
          : b
      );

      const nextContracts = prev.purchaseContracts.map((c) => {
        if (c.id !== ap.contractId) return c;
        const cPaid = Number(((c.paidAmount || 0) + pay.amount).toFixed(2));
        return {
          ...c,
          paidAmount: cPaid,
          status:
            c.status === 'terminated'
              ? c.status
              : cPaid >= c.totalAmount - 0.01
              ? ('completed' as const)
              : c.status,
          milestones: c.milestones.map((m) =>
            m.id === ap.milestoneId && isFullyPaid ? { ...m, status: 'paid' as const } : m
          ),
        };
      });

      // 若该应付关联了 SaaS 订阅，同步增加该订阅已实付入账预付余额（prepaidBookedAmount）
      const nextSaas = prev.saasSubscriptions.map((s) =>
        s.contractId === ap.contractId || s.accountsPayableIds.includes(ap.id)
          ? {
              ...s,
              prepaidBookedAmount: Number(
                Math.min(s.amount, (s.prepaidBookedAmount || 0) + pay.amount).toFixed(2)
              ),
            }
          : s
      );

      return {
        ...prev,
        payments: prev.payments.map((p) =>
          p.id === paymentId
            ? {
                ...p,
                status: 'paid',
                paidAt: ts,
                bankSerialNo: `CBS-B2B-${String(uid).slice(-10)}`,
                clearingAccountingEntryId: clearAccId,
                failReason: undefined,
                failedAt: undefined,
              }
            : p
        ),
        accountingEntries: [clearEntry, ...prev.accountingEntries],
        archiveRecords: createdArchive
          ? [createdArchive, ...prev.archiveRecords]
          : prev.archiveRecords,
        accountsPayable: prev.accountsPayable.map((a) =>
          a.id === ap.id
            ? {
                ...a,
                paidAmount: nextPaid,
                unpaidAmount: nextUnpaid,
                status: isFullyPaid ? 'archived' : 'partially_paid',
                archiveRecordId: createdArchive?.id || a.archiveRecordId,
                updatedAt: ts,
              }
            : a
        ),
        purchaseContracts: nextContracts,
        saasSubscriptions: nextSaas,
        budgets: nextBudgets,
        budgetReservations: nextReservations,
        businessEvents:
          isFullyPaid && shouldMarkEventSettled(prev, ap.businessEventId, { settledApId: ap.id })
            ? prev.businessEvents.map((e) =>
                e.id === ap.businessEventId ? { ...e, status: 'settled' } : e
              )
            : prev.businessEvents,
        auditLogs: appendAudit(
          prev,
          '对公资金付款',
          isFullyPaid ? '供应商对公付款结清并归档' : '供应商分期对公付款成功',
          pay.paymentNo,
          `向 ${pay.payeeName} 支付 ¥${pay.amount.toLocaleString()}，生成清账凭证 ${clearVoucherNo}，应付已付 ¥${nextPaid.toLocaleString()} / 未付 ¥${nextUnpaid.toLocaleString()}`
        ),
      };
    });

    pushToast(
      isFullyPaid
        ? `对公付款 ${pay.paymentNo} 已结清并自动归档`
        : `分期付款 ${pay.paymentNo} 到账成功`,
      `清账凭证 ${clearVoucherNo} 已过账（未重复记费），应付 ${ap.code} 剩余未付 ¥${nextUnpaid.toLocaleString()}`,
      'success'
    );
  };

  // 供应商对公付款退票失败：严禁扣减应付未付余额，严禁扣减预算，可修正重发
  const simulateSupplierPaymentFailure: PlatformContextValue['simulateSupplierPaymentFailure'] = (
    paymentId,
    reason
  ) => {
    if (!requireRole(['finance', 'admin'], '模拟供应商对公付款退票')) return;
    const pay = state.payments.find((p) => p.id === paymentId && p.paymentType === 'supplier_ap');
    if (!pay || pay.status === 'paid' || pay.status === 'failed') return;
    const ap = state.accountsPayable.find((a) => a.id === pay.accountsPayableId);
    const ts = nowStamp();
    const failReason = reason.trim() || '收款供应商开户行联行号校验失败，银行退票';

    setState((prev) => ({
      ...prev,
      payments: prev.payments.map((p) =>
        p.id === paymentId ? { ...p, status: 'failed', failReason, failedAt: ts } : p
      ),
      budgets: ap
        ? prev.budgets.map((b) =>
            b.id === ap.budgetId
              ? {
                  ...b,
                  ledger: [
                    {
                      id: `bl-ap-fail-${Date.now()}`,
                      timestamp: ts,
                      action: 'payment_failed_hold',
                      amount: 0,
                      refCode: pay.paymentNo,
                      note: `对公付款 ${pay.paymentNo}（¥${pay.amount.toLocaleString()}）退票失败（${failReason}）：未付余额 ¥${ap.unpaidAmount.toLocaleString()} 保持不变，预算不核销待重发`,
                      operatorName: '银企对公通道',
                    },
                    ...b.ledger,
                  ],
                }
              : b
          )
        : prev.budgets,
      auditLogs: appendAudit(
        prev,
        '对公资金付款',
        '供应商对公付款退票失败',
        pay.paymentNo,
        `${failReason}；应付单 ${ap?.code || ''} 未付余额与预算均保持不变`
      ),
    }));

    pushToast(
      `供应商对公付款退票：${pay.paymentNo}`,
      '应付未付余额与预算均未扣减，修正联行号/账号后可一键重新发起付款',
      'danger'
    );
  };

  const retrySupplierPayment: PlatformContextValue['retrySupplierPayment'] = (paymentId) => {
    if (!requireRole(['finance', 'admin'], '重发失败的供应商对公付款')) return;
    const pay = state.payments.find((p) => p.id === paymentId && p.paymentType === 'supplier_ap');
    if (!pay || pay.status !== 'failed') return;
    const ts = nowStamp();
    const nextRetry = (pay.retryCount || 0) + 1;

    setState((prev) => ({
      ...prev,
      payments: prev.payments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: 'processing',
              failReason: undefined,
              failedAt: undefined,
              retryCount: nextRetry,
              scheduledDate: ts.slice(0, 10),
            }
          : p
      ),
      auditLogs: appendAudit(
        prev,
        '对公资金付款',
        `重发供应商对公付款（第 ${nextRetry} 次）`,
        pay.paymentNo,
        `修正收款联行号后重新推送至银企对公模拟通道`
      ),
    }));

    pushToast(
      `已重发对公付款 ${pay.paymentNo}`,
      '付款单已恢复至“银行处理中”，确认回执后自动核销未付余额与预算',
      'info'
    );
  };

  // 供应商贷项冲减单（Credit Memo）与已付供应商退款（Supplier Refund），严格守恒：totalAmount = paidAmount + unpaidAmount + offsetAmount
  const recordSupplierCreditOrRefund: PlatformContextValue['recordSupplierCreditOrRefund'] = (
    apId,
    kind,
    amount,
    reason
  ) => {
    if (!requireRole(['finance', 'admin'], '登记供应商冲减单或退款')) return null;
    const ap = state.accountsPayable.find((a) => a.id === apId);
    if (!ap) return null;
    // P0-D 防跨模块双向重复退款：关联 SaaS 待摊订阅的已付 AP 退款必须走 SaaS 模块统一入口（校验未摊销余额、联动冲减 AP 与预算，严禁双边重复退费）
    const linkedSaas = ap.saasSubscriptionId
      ? state.saasSubscriptions.find((s) => s.id === ap.saasSubscriptionId)
      : state.saasSubscriptions.find(
          (s) =>
            s.accountsPayableIds.includes(ap.id) ||
            (ap.contractId && s.contractId === ap.contractId)
        );
    if (linkedSaas && kind === 'supplier_refund') {
      pushToast(
        '禁止在应付模块直接退回 SaaS 待摊已付款',
        `该笔应付关联 SaaS 订阅《${linkedSaas.softwareName}》，请前往「SaaS 订阅管理」执行“退费及待摊冲回”，系统将统一校验 1123.02 未摊销余额并联动更新本应付单与预算（防重复退款）`,
        'danger'
      );
      return null;
    }

    const cleanAmt = Number(amount.toFixed(2));
    if (cleanAmt <= 0) {
      pushToast('请输入有效金额', '冲减或退款金额必须大于 ¥0', 'danger');
      return null;
    }
    const inFlight = state.payments
      .filter(
        (p) =>
          p.paymentType === 'supplier_ap' &&
          p.accountsPayableId === ap.id &&
          (p.status === 'pending' || p.status === 'processing')
      )
      .reduce((s, p) => s + p.amount, 0);

    if (kind === 'credit_memo') {
      const maxCredit = Number(Math.max(0, ap.unpaidAmount - inFlight).toFixed(2));
      if (cleanAmt > maxCredit + 0.01) {
        pushToast(
          '冲减金额超出可冲减未付余额',
          `当前未付 ¥${ap.unpaidAmount.toLocaleString()}（在途 ¥${inFlight.toLocaleString()}），最大可冲减 ¥${maxCredit.toLocaleString()}`,
          'danger'
        );
        return null;
      }
    } else {
      if (cleanAmt > ap.paidAmount + 0.01) {
        pushToast(
          '供应商退款金额超出已付金额',
          `该应付累计实付 ¥${ap.paidAmount.toLocaleString()}，退款金额不可超过已付总额`,
          'danger'
        );
        return null;
      }
    }

    const ts = nowStamp();
    const uid = Date.now();
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const sup = state.suppliers.find((s) => s.id === ap.supplierId);
    const cat = state.categories.find((c) => c.id === ap.categoryId);
    const dept = state.organizations.find((o) => o.id === ap.departmentId);
    const ratio = ap.totalAmount > 0 ? cleanAmt / ap.totalAmount : 1;
    const taxPart = Number((ap.taxAmount * ratio).toFixed(2));
    const netPart = Number((cleanAmt - taxPart).toFixed(2));
    const accId = `acc-ap-off-${uid}`;
    const voucherNo = `冲-AP-${ts.slice(0, 7).replace('-', '')}-${String(uid).slice(-4)}`;

    const creditAccountCode = linkedSaas ? '1123.02' : cat?.accountCode || '6602.07.01';
    const creditAccountName = linkedSaas
      ? '预付账款-待摊SaaS软件订阅费'
      : cat?.accountName || '管理费用-采购与专业服务费';

    const lines: AccountingEntry['lines'] = [
      {
        lineNo: 1,
        direction: 'debit',
        accountCode: kind === 'credit_memo' ? '2202.01' : '1002.01',
        accountName:
          kind === 'credit_memo'
            ? `应付账款-${sup?.name || '供应商'}`
            : '银行存款-对公基本户(模拟收到供应商退款)',
        departmentName: dept?.name || '总部',
        amount: cleanAmt,
        summary:
          kind === 'credit_memo'
            ? `应付贷项冲减 ${ap.code}（${reason}）`
            : `收到供应商退款 ${ap.code}（${reason}）`,
      },
      {
        lineNo: 2,
        direction: 'credit',
        accountCode: creditAccountCode,
        accountName: creditAccountName,
        departmentName: dept?.name || '总部',
        amount: netPart,
        summary: linkedSaas
          ? `冲回未付 SaaS 待摊应付（${ap.code}）`
          : `冲回采购费用（${ap.code}）`,
      },
    ];
    if (taxPart > 0) {
      lines.push({
        lineNo: 3,
        direction: 'credit',
        accountCode: '2221.01.01',
        accountName: '应交税费-应交增值税(进项税额转出)',
        departmentName: dept?.name || '总部',
        amount: taxPart,
        summary: `按冲减/退款比例转出进项税`,
      });
    }

    const entry: AccountingEntry = {
      id: accId,
      voucherNo,
      reimbursementId: ap.id,
      reimbursementCode: ap.code,
      sourceType: 'supplier_ap_offset',
      sourceLabel: kind === 'credit_memo' ? '供应商贷项冲减' : '供应商对公退款冲回',
      businessEventId: ap.businessEventId,
      accountsPayableId: ap.id,
      saasSubscriptionId: linkedSaas?.id,
      legalEntityId: ap.legalEntityId,
      postingDate: ts.slice(0, 10),
      totalDebit: cleanAmt,
      totalCredit: cleanAmt,
      advanceOffsetAmount: 0,
      allocations: ap.projectId ? [{ projectId: ap.projectId, ratio: 100, amount: cleanAmt }] : [],
      status: 'posted',
      createdBy: operator?.name || '林静',
      createdAt: ts,
      lines,
    };

    // 若原 AP 已归档，追加独立冲回补充档案，绝不覆盖原始归档记录
    const suppArchive: ArchiveRecord | undefined = ap.archiveRecordId
      ? {
          id: `arc-ap-off-${uid}`,
          archiveNo: `ARC-APREF-${String(uid).slice(-5)}`,
          spendMode: 'supplier_ap',
          businessEventId: ap.businessEventId,
          reimbursementId: ap.id,
          accountsPayableId: ap.id,
          contractId: ap.contractId,
          accountingEntryId: accId,
          paymentId: '',
          invoiceIds: ap.invoiceIds,
          legalEntityId: ap.legalEntityId,
          totalAmount: -cleanAmt,
          archivedAt: ts,
          archivedBy: operator?.name || '林静',
          retentionYears: 30,
          integrityHash: `SHA256-APREF-${String(uid).slice(-8)}`,
          status: 'archived',
        }
      : undefined;

    const nextOffset = Number(((ap.offsetAmount || 0) + cleanAmt).toFixed(2));
    const nextPaid =
      kind === 'supplier_refund' ? Number(Math.max(0, ap.paidAmount - cleanAmt).toFixed(2)) : ap.paidAmount;
    const nextUnpaid = Number(Math.max(0, ap.totalAmount - nextPaid - nextOffset).toFixed(2));
    const memo: SupplierCreditMemo = {
      id: `cm-${uid}`,
      code: `${kind === 'credit_memo' ? 'CM' : 'SR'}-${String(uid).slice(-5)}`,
      kind,
      amount: cleanAmt,
      reason: reason.trim() || (kind === 'credit_memo' ? '服务折让/质保扣款冲减' : '供应商多付退回'),
      accountingEntryId: accId,
      voucherNo,
      createdAt: ts,
      operatorName: operator?.name || '林静',
    };

    setState((prev) => {
      const activeRes = ap.budgetReservationId
        ? prev.budgetReservations.find((r) => r.id === ap.budgetReservationId)
        : undefined;
      const resRemain =
        activeRes && (activeRes.status === 'active' || activeRes.status === 'partially_settled')
          ? Math.max(0, activeRes.reservedAmount - activeRes.settledAmount - activeRes.releasedAmount)
          : 0;
      const releaseResAmt = kind === 'credit_memo' ? Math.min(resRemain, cleanAmt) : 0;

      const nextReservations = activeRes
        ? prev.budgetReservations.map((r) => {
            if (r.id !== activeRes.id) return r;
            if (kind === 'credit_memo' && releaseResAmt > 0) {
              const nextRel = Number((r.releasedAmount + releaseResAmt).toFixed(2));
              const left = Math.max(0, r.reservedAmount - r.settledAmount - nextRel);
              return {
                ...r,
                releasedAmount: nextRel,
                status: left <= 0.01 ? ('released' as const) : ('partially_settled' as const),
                updatedAt: ts,
              };
            }
            if (kind === 'supplier_refund') {
              const rollAmt = Math.min(r.settledAmount, cleanAmt);
              if (rollAmt <= 0) return r;
              const nextSet = Number((r.settledAmount - rollAmt).toFixed(2));
              const nextRel = Number((r.releasedAmount + rollAmt).toFixed(2));
              return {
                ...r,
                settledAmount: nextSet,
                releasedAmount: nextRel,
                status: nextSet <= 0.01 ? ('released' as const) : r.status,
                updatedAt: ts,
              };
            }
            return r;
          })
        : prev.budgetReservations;

      const nextBudgets = prev.budgets.map((b) => {
        if (b.id !== ap.budgetId) return b;
        if (kind === 'credit_memo') {
          return {
            ...b,
            reservedAmount: Number(Math.max(0, b.reservedAmount - releaseResAmt).toFixed(2)),
            ledger: [
              {
                id: `bl-ap-cm-${uid}`,
                timestamp: ts,
                action: 'release_termination' as const,
                amount: -releaseResAmt,
                refCode: memo.code,
                note: `应付 ${ap.code} 贷项冲减 ¥${cleanAmt.toLocaleString()}（释放占用 ¥${releaseResAmt.toLocaleString()}，凭证 ${voucherNo}）`,
                operatorName: operator?.name || '林静',
              },
              ...b.ledger,
            ],
          };
        }
        return {
          ...b,
          usedAmount: Number(Math.max(0, b.usedAmount - cleanAmt).toFixed(2)),
          ledger: [
            {
              id: `bl-ap-sr-${uid}`,
              timestamp: ts,
              action: 'refund_reversal' as const,
              amount: -cleanAmt,
              refCode: memo.code,
              note: `供应商退款 ${memo.code} 冲回应付 ${ap.code} 已用预算 ¥${cleanAmt.toLocaleString()}（凭证 ${voucherNo}）`,
              operatorName: operator?.name || '林静',
            },
            ...b.ledger,
          ],
        };
      });

      const nextContracts =
        kind === 'supplier_refund'
          ? prev.purchaseContracts.map((c) =>
              c.id === ap.contractId
                ? { ...c, paidAmount: Number(Math.max(0, (c.paidAmount || 0) - cleanAmt).toFixed(2)) }
                : c
            )
          : prev.purchaseContracts;

      const nextSaas =
        linkedSaas && kind === 'credit_memo'
          ? prev.saasSubscriptions.map((s) => {
              if (s.id !== linkedSaas.id) return s;
              const nextAmt = Number(Math.max(0, s.amount - cleanAmt).toFixed(2));
              return {
                ...s,
                amount: nextAmt,
                monthlyAmortizationAmount: Number((nextAmt / Math.max(1, s.amortizationPeriods)).toFixed(2)),
              };
            })
          : prev.saasSubscriptions;

      return {
        ...prev,
        accountingEntries: [entry, ...prev.accountingEntries],
        archiveRecords: suppArchive ? [suppArchive, ...prev.archiveRecords] : prev.archiveRecords,
        accountsPayable: prev.accountsPayable.map((a) =>
          a.id === ap.id
            ? {
                ...a,
                paidAmount: nextPaid,
                unpaidAmount: nextUnpaid,
                offsetAmount: nextOffset,
                creditMemos: [memo, ...(a.creditMemos || [])],
                status: nextUnpaid <= 0.01 ? 'archived' : nextPaid > 0 ? 'partially_paid' : 'confirmed',
                updatedAt: ts,
              }
            : a
        ),
        purchaseContracts: nextContracts,
        saasSubscriptions: nextSaas,
        budgets: nextBudgets,
        budgetReservations: nextReservations,
        auditLogs: appendAudit(
          prev,
          '应付账款管理',
          kind === 'credit_memo' ? '登记供应商贷项冲减' : '登记供应商对公退款',
          memo.code,
          `应付 ${ap.code} 冲减/退款 ¥${cleanAmt.toLocaleString()}（凭证 ${voucherNo}，原档案保留不变）；当前守恒：总额 ¥${ap.totalAmount.toLocaleString()} = 已付 ¥${nextPaid.toLocaleString()} + 未付 ¥${nextUnpaid.toLocaleString()} + 冲减 ¥${nextOffset.toLocaleString()}`
        ),
      };
    });

    pushToast(
      `已过账${kind === 'credit_memo' ? '供应商贷项冲减' : '供应商退款'} ${voucherNo}`,
      `应付守恒校验：总额 ¥${ap.totalAmount.toLocaleString()} = 已付 ¥${nextPaid.toLocaleString()} + 未付 ¥${nextUnpaid.toLocaleString()} + 冲减 ¥${nextOffset.toLocaleString()}`,
      'success'
    );
    return entry;
  };

  // ============================================================================
  // V1.2 模块三：SaaS 订阅与持续性费用生命周期管理
  // ============================================================================
  const createSaasSubscription: PlatformContextValue['createSaasSubscription'] = (input) => {
    const sup = state.suppliers.find((s) => s.id === input.supplierId) || state.suppliers[0];
    const budget =
      state.budgets.find(
        (b) => b.dimension === 'department' && b.departmentId === input.departmentId
      ) || state.budgets[0];
    const available = budget.totalAmount - budget.usedAmount - budget.reservedAmount;
    if (budget.controlMode === 'hard_block' && input.annualAmount > available + 0.01) {
      pushToast(
        '硬性预算拦截：部门可用预算不足',
        `新订阅总额 ¥${input.annualAmount.toLocaleString()} 超出当前可用预算 ¥${available.toLocaleString()}`,
        'danger'
      );
      return null;
    }

    const owner = state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
    const mgr = state.employees.find((e) => e.role === 'manager') || state.employees[0];
    const ruleRes = evaluateUnifiedSpendRules({
      policies: state.policies,
      spendMode: 'saas_subscription',
      legalEntityId: input.legalEntityId,
      departmentId: input.departmentId,
      jobLevel: owner.jobLevel,
      categoryId: 'cat-software',
      amount: input.annualAmount,
      overBudget: input.annualAmount > available,
      hasInvoice: true,
      saasUsageRatePct: 100,
      saasMinUsageRatePct: activePocConfig?.v12Config?.saasMinUsageRatePct ?? 60,
    });
    const reviewThreshold = activePocConfig?.v12Config?.saasRenewalReviewThreshold ?? 20000;
    const needsApproval =
      input.annualAmount > reviewThreshold ||
      ruleRes.highestAction === 'require_exception' ||
      ruleRes.highestAction === 'block';

    const ts = nowStamp();
    const uid = Date.now();
    // P0-A: 支持直接绑定既有 BusinessEvent（实现单事件混合员工报销 / 企业卡 / 供应商应付 / SaaS）
    const linkedEvt = input.businessEventId
      ? state.businessEvents.find((e) => e.id === input.businessEventId)
      : undefined;
    const evtId = linkedEvt?.id || `evt-saas-${uid}`;
    const finalProjectId = input.projectId || linkedEvt?.projectId;
    const ctrId = `ctr-saas-${uid}`;
    const subId = `saas-${uid}`;
    const subCode = `SAAS-2026-${String(uid).slice(-4)}`;
    const resId = `res-saas-${uid}`;
    const periods = input.billingCycle === 'annual' ? 12 : input.billingCycle === 'quarterly' ? 3 : 1;
    const cycleLabel =
      input.billingCycle === 'annual'
        ? '按年订阅（12 期摊销）'
        : input.billingCycle === 'quarterly'
        ? '按季订阅（3 期摊销）'
        : '按月订阅（1 期）';

    const evt: BusinessEvent | null = linkedEvt
      ? null
      : {
          id: evtId,
          code: `EV-SAAS-${String(uid).slice(-4)}`,
          title: `${input.softwareName} SaaS 订阅立项`,
          type: 'software_subscription',
          purpose: `${input.softwareName}（${input.seatCount} 席位 · ¥${input.annualAmount.toLocaleString()}/周期）`,
          ownerId: owner.id,
          departmentId: input.departmentId,
          legalEntityId: input.legalEntityId,
          projectId: finalProjectId,
          customerName: sup.name,
          destinationCity: '上海',
          startDate: input.startDate,
          endDate: input.endDate,
          days: 365,
          status: needsApproval ? 'pending_approval' : 'approved',
          createdAt: ts,
        };

    const ctr: PurchaseContract = {
      id: ctrId,
      code: `CTR-SAAS-${String(uid).slice(-4)}`,
      title: `${input.softwareName} 企业订阅协议`,
      supplierId: sup.id,
      businessEventId: evtId,
      legalEntityId: input.legalEntityId,
      departmentId: input.departmentId,
      projectId: finalProjectId,
      budgetId: budget.id,
      budgetReservationId: resId,
      contractType: 'saas_subscription',
      paymentScheduleType: 'recurring',
      paymentScheduleLabel: cycleLabel,
      totalAmount: input.annualAmount,
      paidAmount: 0,
      startDate: input.startDate,
      endDate: input.endDate,
      ownerId: owner.id,
      status: needsApproval ? 'pending_approval' : 'active',
      milestones: [
        {
          id: `ms-saas-${uid}`,
          stageName: '首周期订阅费用',
          dueDate: input.startDate,
          amount: input.annualAmount,
          ratio: 100,
          status: 'scheduled',
        },
      ],
      createdAt: ts.slice(0, 10),
    };

    const sub: SaasSubscription = {
      id: subId,
      code: subCode,
      softwareName: input.softwareName.trim(),
      categoryLabel: input.categoryTag,
      vendorName: sup.name,
      supplierId: sup.id,
      contractId: ctrId,
      contractCode: ctr.code,
      businessEventId: evtId,
      ownerId: owner.id,
      departmentId: input.departmentId,
      legalEntityId: input.legalEntityId,
      projectId: finalProjectId,
      budgetId: budget.id,
      budgetReservationId: resId,
      billingCycle: input.billingCycle,
      billingCycleLabel: cycleLabel,
      seatCount: input.seatCount,
      activeSeatCount: input.seatCount,
      usageRatePct: 100,
      inactiveDaysAvg: 0,
      amount: input.annualAmount,
      prepaidBookedAmount: 0,
      refundedAmount: 0,
      monthlyAmortizationAmount: Number((input.annualAmount / periods).toFixed(2)),
      startDate: input.startDate,
      endDate: input.endDate,
      autoRenew: input.autoRenew,
      status: needsApproval ? 'pending_approval' : 'active',
      paymentMode: input.paymentMode,
      paymentInstrumentId: input.paymentInstrumentId,
      amortizationPeriods: periods,
      amortizedPeriodsCount: 0,
      amortizationVoucherIds: [],
      accountsPayableIds: [],
      renewalHistory: [],
      seatAdjustments: [],
      createdAt: ts,
    };

    const reservation: BudgetReservation = {
      id: resId,
      budgetId: budget.id,
      expenseRequestId: '',
      businessEventId: evtId,
      sourceType: 'saas_subscription',
      sourceRefCode: subCode,
      saasSubscriptionId: subId,
      reservedAmount: input.annualAmount,
      settledAmount: 0,
      releasedAmount: 0,
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
    };

    const approval: Approval | null = needsApproval
      ? {
          id: `apr-saas-new-${uid}`,
          targetType: 'saas_new',
          targetId: subId,
          targetCode: subCode,
          targetTitle: `新 SaaS 订阅立项审批：${sub.softwareName}（${sub.seatCount} 席 · ¥${sub.amount.toLocaleString()}）`,
          applicantId: owner.id,
          approverId: mgr.id,
          stepName: '管理层 SaaS 新购订阅审批',
          stepOrder: 1,
          status: 'pending',
          dueAt: '2026-11-30 18:00',
          createdAt: ts,
          comment: `超过新购评审阈值 ¥${reviewThreshold.toLocaleString()} 或触发企业订阅规则`,
        }
      : null;

    setState((prev) => ({
      ...prev,
      businessEvents: evt ? [evt, ...prev.businessEvents] : prev.businessEvents,
      purchaseContracts: [ctr, ...prev.purchaseContracts],
      saasSubscriptions: [sub, ...prev.saasSubscriptions],
      budgetReservations: [reservation, ...prev.budgetReservations],
      approvals: approval ? [approval, ...prev.approvals] : prev.approvals,
      budgets: prev.budgets.map((b) =>
        b.id === budget.id
          ? {
              ...b,
              reservedAmount: Number((b.reservedAmount + input.annualAmount).toFixed(2)),
              ledger: [
                {
                  id: `bl-saas-new-${uid}`,
                  timestamp: ts,
                  action: 'reserve',
                  amount: input.annualAmount,
                  refCode: subCode,
                  note: `新增 SaaS 订阅《${sub.softwareName}》占用部门预算 ¥${input.annualAmount.toLocaleString()}`,
                  operatorName: owner.name,
                },
                ...b.ledger,
              ],
            }
          : b
      ),
      auditLogs: appendAudit(
        prev,
        'SaaS 订阅管理',
        needsApproval ? '提交新 SaaS 订阅立项审批' : '新建 SaaS 订阅台账',
        subCode,
        `${sub.softwareName}（${sub.seatCount} 席位，周期费用 ¥${sub.amount.toLocaleString()}）${needsApproval ? '，已提交管理层审批' : ''}`
      ),
    }));

    pushToast(
      needsApproval
        ? `新 SaaS 订阅 ${subCode} 已提交管理层审批`
        : `已新增 SaaS 订阅 ${subCode}`,
      needsApproval
        ? `已锁定预算 ¥${sub.amount.toLocaleString()}，审批通过后即可发起首期付款与待摊入账`
        : `${sub.softwareName} 已生效并占用预算，请点击“首期付款/入账预付”后再按期摊销`,
      'success'
    );
    return sub;
  };

  // SaaS 首期 / 续期付款入账：支持对公应付（生成 AP + 1123.02 预付计提，严格防重并回写合同里程碑）或企业卡直付（直接记入 1123.02 预付并核销预算）
  const createInitialSaasPayment: PlatformContextValue['createInitialSaasPayment'] = (
    subId,
    mode,
    customInvoiceNumber
  ) => {
    if (!requireRole(['finance', 'admin'], '办理 SaaS 订阅首期付款与预付入账')) return null;
    const sub = state.saasSubscriptions.find((s) => s.id === subId);
    if (!sub) return null;
    if (sub.status === 'pending_approval' || sub.status === 'cancelled' || sub.status === 'terminated') {
      pushToast('当前订阅状态不可发起首期付款', '请先等待新购审批通过，或确认订阅未取消/终止', 'warning');
      return null;
    }
    // P0-B 幂等防重：扣除本订阅已生成且尚未支付结清的对公应付余额，严禁重复点击生成多张重复 AP 与重复记账凭证
    const existingOpenApAmt = state.accountsPayable
      .filter(
        (a) =>
          (sub.accountsPayableIds.includes(a.id) ||
            a.saasSubscriptionId === sub.id ||
            (sub.contractId && a.contractId === sub.contractId)) &&
          a.status !== 'archived'
      )
      .reduce((s, a) => s + a.unpaidAmount, 0);
    const remainingToPay = Number(
      Math.max(0, sub.amount - (sub.prepaidBookedAmount || 0) - existingOpenApAmt).toFixed(2)
    );
    if (remainingToPay <= 0.01) {
      if (existingOpenApAmt > 0.01) {
        pushToast(
          '已存在待付对公应付单，系统已拦截重复立账',
          `本订阅已有待付应付 ¥${existingOpenApAmt.toLocaleString()}，请前往「供应商与应付」完成对公付款回执`,
          'warning'
        );
      } else {
        pushToast(
          '本周期订阅费用已完成实付入账',
          `已入账待摊预付 ¥${(sub.prepaidBookedAmount || 0).toLocaleString()}`,
          'info'
        );
      }
      return null;
    }
    const chosenMode = mode || (sub.paymentMode === 'corporate_card' ? 'corporate_card' : 'supplier_ap');
    const ts = nowStamp();
    const uid = Date.now();
    const sup = state.suppliers.find((s) => s.id === sub.supplierId) || state.suppliers[0];
    const dept = state.organizations.find((o) => o.id === sub.departmentId);
    const operator = state.employees.find((e) => e.id === state.currentUserId);

    if (chosenMode === 'corporate_card') {
      const inst =
        state.paymentInstruments.find((p) => p.id === sub.paymentInstrumentId && p.status === 'active') ||
        state.paymentInstruments.find((p) => p.status === 'active');
      if (!inst) {
        pushToast('未找到可用企业支付工具', '请切换为对公应付方式付款', 'danger');
        return null;
      }
      const txnId = `txn-saas-cc-${uid}`;
      const txnCode = `TXN-SAAS-${String(uid).slice(-5)}`;
      const accId = `acc-saas-pre-${uid}`;
      const voucherNo = `预-SAAS-${ts.slice(0, 7).replace('-', '')}-${String(uid).slice(-4)}`;
      const arcId = `arc-saas-cc-${uid}`;

      const txn: Transaction = {
        id: txnId,
        code: txnCode,
        externalTxnId: `EXT-SAAS-${uid}`,
        source: inst.type === 'virtual_card' ? 'virtual_card' : 'corporate_card',
        sourceLabel: `${inst.typeLabel} · SaaS 订阅扣款`,
        employeeId: sub.ownerId,
        merchant: sub.vendorName,
        merchantCategory: 'SaaS 软件订阅',
        city: '线上',
        amount: remainingToPay,
        currency: 'CNY',
        transactedAt: ts,
        matchStatus: 'matched',
        businessEventId: sub.businessEventId,
        saasSubscriptionId: sub.id,
        suggestedCategoryId: 'cat-software',
        spendMode: 'corporate_card',
        paymentInstrumentId: inst.id,
        v12MatchState: 'auto_matched',
        cardSettlementStatus: 'archived',
        accountingEntryId: accId,
        archiveRecordId: arcId,
        budgetSettled: true,
        transactionKind: 'charge',
        refundedAmount: 0,
      };

      const entry: AccountingEntry = {
        id: accId,
        voucherNo,
        reimbursementId: sub.id,
        reimbursementCode: sub.code,
        sourceType: 'corporate_card',
        sourceLabel: 'SaaS 企业卡首付待摊入账',
        businessEventId: sub.businessEventId,
        transactionId: txnId,
        saasSubscriptionId: sub.id,
        legalEntityId: sub.legalEntityId,
        postingDate: ts.slice(0, 10),
        totalDebit: remainingToPay,
        totalCredit: remainingToPay,
        advanceOffsetAmount: 0,
        allocations: sub.projectId
          ? [{ projectId: sub.projectId, ratio: 100, amount: remainingToPay }]
          : [],
        status: 'posted',
        createdBy: operator?.name || '林静',
        createdAt: ts,
        lines: [
          {
            lineNo: 1,
            direction: 'debit',
            accountCode: '1123.02',
            accountName: '预付账款-待摊SaaS软件订阅费',
            departmentName: dept?.name || '研发中心',
            amount: remainingToPay,
            summary: `${sub.softwareName} 首期企业卡直付入待摊（${sub.code}）`,
          },
          {
            lineNo: 2,
            direction: 'credit',
            accountCode: '2241.05',
            accountName: `其他应付款-${inst.typeLabel}待清分款`,
            departmentName: dept?.name || '研发中心',
            amount: remainingToPay,
            summary: `企业卡直付 SaaS 订阅 ${txnCode}`,
          },
        ],
      };

      const archive: ArchiveRecord = {
        id: arcId,
        archiveNo: `ARC-SAAS-${String(uid).slice(-5)}`,
        spendMode: 'saas_subscription',
        businessEventId: sub.businessEventId,
        reimbursementId: sub.id,
        transactionId: txnId,
        contractId: sub.contractId,
        saasSubscriptionId: sub.id,
        accountingEntryId: accId,
        paymentId: '',
        invoiceIds: [],
        legalEntityId: sub.legalEntityId,
        totalAmount: remainingToPay,
        archivedAt: ts,
        archivedBy: operator?.name || '林静',
        retentionYears: 30,
        integrityHash: `SHA256-SAAS-${String(uid).slice(-8)}`,
        status: 'archived',
      };

      setState((prev) => {
        const activeRes = sub.budgetReservationId
          ? prev.budgetReservations.find(
              (r) =>
                r.id === sub.budgetReservationId &&
                (r.status === 'active' || r.status === 'partially_settled')
            )
          : undefined;
        const resRemain = activeRes
          ? Math.max(0, activeRes.reservedAmount - activeRes.settledAmount - activeRes.releasedAmount)
          : 0;
        const consume = Math.min(resRemain, remainingToPay);

        return {
          ...prev,
          transactions: [txn, ...prev.transactions],
          accountingEntries: [entry, ...prev.accountingEntries],
          archiveRecords: [archive, ...prev.archiveRecords],
          paymentInstruments: prev.paymentInstruments.map((p) => {
            if (p.id !== inst.id) return p;
            const nextUsed = Number((p.usedLimit + remainingToPay).toFixed(2));
            return {
              ...p,
              usedLimit: nextUsed,
              availableLimit: Number(Math.max(0, p.creditLimit - nextUsed).toFixed(2)),
            };
          }),
          saasSubscriptions: prev.saasSubscriptions.map((s) =>
            s.id === sub.id
              ? {
                  ...s,
                  prepaidBookedAmount: Number(((s.prepaidBookedAmount || 0) + remainingToPay).toFixed(2)),
                }
              : s
          ),
          purchaseContracts: prev.purchaseContracts.map((c) =>
            c.id === sub.contractId
              ? {
                  ...c,
                  paidAmount: Number(((c.paidAmount || 0) + remainingToPay).toFixed(2)),
                  milestones: c.milestones.map((m) => ({ ...m, status: 'paid' as const })),
                }
              : c
          ),
          budgetReservations: activeRes
            ? prev.budgetReservations.map((r) => {
                if (r.id !== activeRes.id) return r;
                const nextSet = Number((r.settledAmount + consume).toFixed(2));
                const left = Math.max(0, r.reservedAmount - nextSet - r.releasedAmount);
                return {
                  ...r,
                  settledAmount: nextSet,
                  status: left <= 0.01 ? ('settled' as const) : ('partially_settled' as const),
                  updatedAt: ts,
                };
              })
            : prev.budgetReservations,
          budgets: prev.budgets.map((b) =>
            b.id === sub.budgetId
              ? {
                  ...b,
                  reservedAmount: Number(Math.max(0, b.reservedAmount - consume).toFixed(2)),
                  usedAmount: Number((b.usedAmount + remainingToPay).toFixed(2)),
                  ledger: [
                    {
                      id: `bl-saas-cc-${uid}`,
                      timestamp: ts,
                      action: 'settle_exact' as const,
                      amount: remainingToPay,
                      refCode: txnCode,
                      note: `SaaS 订阅 ${sub.softwareName} 企业卡首付入待摊 ¥${remainingToPay.toLocaleString()}（冲减占用 ¥${consume.toLocaleString()}）`,
                      operatorName: operator?.name || '林静',
                    },
                    ...b.ledger,
                  ],
                }
              : b
          ),
          auditLogs: appendAudit(
            prev,
            'SaaS 订阅管理',
            'SaaS 订阅企业卡首付入待摊',
            voucherNo,
            `${sub.softwareName} 通过 ${inst.code} 支付 ¥${remainingToPay.toLocaleString()} 并记入 1123.02 待摊预付`
          ),
        };
      });

      pushToast(
        `已完成 ${sub.softwareName} 企业卡首付入待摊`,
        `凭证 ${voucherNo} 已过账（1123.02 待摊预付 ¥${remainingToPay.toLocaleString()}），现可按月计提分期摊销`,
        'success'
      );
      return txn;
    }

    // 对公应付模式：全局查重发票 + 创建已确认 AP（记入 1123.02 待摊预付不含税净额 + 2221.01.01 进项税 / 2202.01 应付账款）并同步回写合同里程碑
    const invNo = customInvoiceNumber?.trim() || `95${String(uid).slice(-6)}`;
    const dupInv = findGlobalDuplicateInvoice(state.invoices, invNo);
    if (dupInv) {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(
          prev,
          'SaaS 订阅管理',
          '跨支出模式重复发票拦截',
          invNo,
          `SaaS 订阅 ${sub.code} 尝试关联重复发票号 ${invNo}，与系统已有有效发票（${dupInv.sellerName} · ¥${dupInv.totalAmount.toLocaleString()}）冲突，已阻断`
        ),
      }));
      pushToast(
        `跨模式重复发票拦截：${invNo}`,
        `发票号 ${invNo} 已被其他支出单据（${dupInv.sellerName} · ¥${dupInv.totalAmount.toLocaleString()}）占用，禁止重复立账`,
        'danger'
      );
      return null;
    }

    const linkedCtr = state.purchaseContracts.find((c) => c.id === sub.contractId);
    const targetMs = linkedCtr?.milestones.find((m) => m.status === 'scheduled' && !m.accountsPayableId);

    const taxAmt = Number((remainingToPay - remainingToPay / 1.06).toFixed(2));
    const netAmt = Number((remainingToPay - taxAmt).toFixed(2));
    const invId = `inv-saas-ap-${uid}`;
    const apId = `ap-saas-${uid}`;
    const apCode = `AP-SAAS-${String(uid).slice(-4)}`;
    const accId = `acc-saas-ap-${uid}`;
    const voucherNo = `记-SAAS-${ts.slice(0, 7).replace('-', '')}-${String(uid).slice(-4)}`;

    const inv: Invoice = {
      id: invId,
      invoiceCode: `263100${String(uid).slice(-6)}`,
      invoiceNumber: invNo,
      type: 'vat_electronic',
      typeLabel: '数电增值税专用发票（SaaS 订阅对公）',
      sellerName: sup.name,
      sellerTaxId: sup.unifiedSocialCreditCode,
      buyerName: state.enterpriseName,
      issueDate: ts.slice(0, 10),
      amount: netAmt,
      taxAmount: taxAmt,
      totalAmount: remainingToPay,
      ownerId: state.currentUserId,
      ocrConfidence: 0.99,
      verificationStatus: 'verified',
      verificationSource: 'simulated_local_engine',
      attachmentFormat: 'XML+OFD',
      fileName: `${apCode}_SaaS专票.xml`,
      uploadedAt: ts,
    };

    const ap: AccountsPayable = {
      id: apId,
      code: apCode,
      title: `${sub.softwareName} 订阅周期费用（${sub.startDate} ~ ${sub.endDate}）`,
      supplierId: sup.id,
      contractId: sub.contractId,
      milestoneId: targetMs?.id,
      saasSubscriptionId: sub.id,
      businessEventId: sub.businessEventId,
      legalEntityId: sub.legalEntityId,
      departmentId: sub.departmentId,
      projectId: sub.projectId,
      budgetId: sub.budgetId,
      budgetReservationId: sub.budgetReservationId,
      categoryId: 'cat-software',
      invoiceIds: [invId],
      totalAmount: remainingToPay,
      taxAmount: taxAmt,
      paidAmount: 0,
      unpaidAmount: remainingToPay,
      offsetAmount: 0,
      creditMemos: [],
      dueDate: sub.startDate,
      paymentPlanNote: `SaaS 订阅 ${sub.code} 周期对公结算（实付到账后自动充入待摊预付余额）`,
      status: 'confirmed',
      accountingEntryId: accId,
      paymentIds: [],
      createdAt: ts,
      updatedAt: ts,
    };

    const entry: AccountingEntry = {
      id: accId,
      voucherNo,
      reimbursementId: apId,
      reimbursementCode: apCode,
      sourceType: 'supplier_ap_accrual',
      sourceLabel: 'SaaS 订阅对公应付待摊入账',
      businessEventId: sub.businessEventId,
      accountsPayableId: apId,
      saasSubscriptionId: sub.id,
      legalEntityId: sub.legalEntityId,
      postingDate: ts.slice(0, 10),
      totalDebit: remainingToPay,
      totalCredit: remainingToPay,
      advanceOffsetAmount: 0,
      allocations: sub.projectId
        ? [{ projectId: sub.projectId, ratio: 100, amount: remainingToPay }]
        : [],
      status: 'posted',
      createdBy: operator?.name || '林静',
      createdAt: ts,
      lines: [
        {
          lineNo: 1,
          direction: 'debit',
          accountCode: '1123.02',
          accountName: '预付账款-待摊SaaS软件订阅费',
          departmentName: dept?.name || '研发中心',
          amount: netAmt,
          summary: `${sub.softwareName} 订阅待摊入账（不含税净额，${apCode}）`,
        },
        {
          lineNo: 2,
          direction: 'debit',
          accountCode: '2221.01.01',
          accountName: '应交税费-应交增值税(进项税额)',
          departmentName: dept?.name || '研发中心',
          amount: taxAmt,
          summary: `SaaS 订阅专票进项税`,
        },
        {
          lineNo: 3,
          direction: 'credit',
          accountCode: '2202.01',
          accountName: `应付账款-${sup.name}`,
          departmentName: dept?.name || '研发中心',
          amount: remainingToPay,
          summary: `确认 SaaS 订阅对公应付 ${apCode}`,
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      invoices: [inv, ...prev.invoices],
      accountsPayable: [ap, ...prev.accountsPayable],
      accountingEntries: [entry, ...prev.accountingEntries],
      // P0-B: 同步回写关联合同里程碑为 ap_created，防止合同台账再次重复登记 AP
      purchaseContracts: prev.purchaseContracts.map((c) =>
        c.id === sub.contractId && targetMs
          ? {
              ...c,
              milestones: c.milestones.map((m) =>
                m.id === targetMs.id
                  ? { ...m, status: 'ap_created' as const, accountsPayableId: apId }
                  : m
              ),
            }
          : c
      ),
      saasSubscriptions: prev.saasSubscriptions.map((s) =>
        s.id === sub.id
          ? { ...s, accountsPayableIds: Array.from(new Set([...s.accountsPayableIds, apId])) }
          : s
      ),
      auditLogs: appendAudit(
        prev,
        'SaaS 订阅管理',
        '生成 SaaS 首期对公应付并入待摊',
        apCode,
        `为 ${sub.softwareName} 生成应付 ${apCode}（¥${remainingToPay.toLocaleString()}，不含税待摊 ¥${netAmt.toLocaleString()} + 进项税 ¥${taxAmt.toLocaleString()}）及凭证 ${voucherNo}，已同步回写合同里程碑`
      ),
    }));

    pushToast(
      `已生成 SaaS 首期对公应付 ${apCode}`,
      `已入账凭证 ${voucherNo} 并锁定关联合同里程碑，请前往“供应商与应付”完成对公付款回执`,
      'success'
    );
    return ap;
  };

  const submitSaasRenewal: PlatformContextValue['submitSaasRenewal'] = (subId, input) => {
    const sub = state.saasSubscriptions.find((s) => s.id === subId);
    if (!sub) return;
    if (sub.status === 'cancelled' || sub.status === 'terminated' || sub.status === 'pending_approval') {
      pushToast('当前订阅状态不允许发起续费', '已取消、已终止或待立项审批的订阅不可续费', 'warning');
      return;
    }
    const budget = state.budgets.find((b) => b.id === sub.budgetId);
    const available = budget ? budget.totalAmount - budget.usedAmount - budget.reservedAmount : 999999;
    const owner = state.employees.find((e) => e.id === sub.ownerId) || state.employees[0];
    const mgr = state.employees.find((e) => e.role === 'manager') || state.employees[0];

    const ruleRes = evaluateUnifiedSpendRules({
      policies: state.policies,
      spendMode: 'saas_subscription',
      legalEntityId: sub.legalEntityId,
      departmentId: sub.departmentId,
      jobLevel: owner.jobLevel,
      categoryId: 'cat-software',
      amount: input.proposedAmount,
      overBudget: input.proposedAmount > available,
      hasInvoice: true,
      saasUsageRatePct: sub.usageRatePct,
      saasMinUsageRatePct: activePocConfig?.v12Config?.saasMinUsageRatePct ?? 60,
    });

    if (budget?.controlMode === 'hard_block' && input.proposedAmount > available) {
      pushToast(
        '硬性预算拦截：续费金额超出可用预算',
        `续费方案 ¥${input.proposedAmount.toLocaleString()} 超出当前可用预算 ¥${available.toLocaleString()}，请调整席位或申请预算增补`,
        'danger'
      );
      return;
    }

    const ts = nowStamp();
    const uid = Date.now();
    const aprId = `apr-saas-rnw-${uid}`;
    const diffAmount = Number((input.proposedAmount - sub.amount).toFixed(2));
    const diffSeats = input.proposedSeats - sub.seatCount;
    const ruleWarnings = ruleRes.results.filter((r) => r.triggered).map((r) => r.reason);

    const approval: Approval = {
      id: aprId,
      targetType: 'saas_renewal',
      targetId: sub.id,
      targetCode: sub.code,
      targetTitle: `SaaS 续费审批：${sub.softwareName}（${input.proposedSeats} 席 · ¥${input.proposedAmount.toLocaleString()}/周期）`,
      applicantId: state.currentUserId,
      approverId: mgr.id,
      stepName: '管理层 SaaS 续费审批',
      stepOrder: 1,
      status: 'pending',
      dueAt: '2026-11-30 18:00',
      createdAt: ts,
      comment: `席位变化 ${diffSeats >= 0 ? `+${diffSeats}` : diffSeats}，费用变化 ${diffAmount >= 0 ? `+¥${diffAmount.toLocaleString()}` : `-¥${Math.abs(diffAmount).toLocaleString()}`}。${ruleWarnings.length > 0 ? `规则预警：${ruleWarnings.join('；')}。` : ''}${input.reason}`,
    };

    setState((prev) => ({
      ...prev,
      approvals: [approval, ...prev.approvals],
      saasSubscriptions: prev.saasSubscriptions.map((s) =>
        s.id === subId
          ? {
              ...s,
              status: 'renewing',
              pendingRenewal: {
                id: `rnw-${uid}`,
                requestedAt: ts,
                applicantId: state.currentUserId,
                previousAmount: sub.amount,
                proposedAmount: input.proposedAmount,
                previousSeats: sub.seatCount,
                proposedSeats: input.proposedSeats,
                newStartDate: sub.endDate,
                newEndDate: input.newEndDate,
                reason: input.reason,
                budgetCheckPassed: input.proposedAmount <= available,
                ruleWarnings,
                status: 'pending_approval',
                approvalId: aprId,
              },
            }
          : s
      ),
      auditLogs: appendAudit(
        prev,
        'SaaS 订阅管理',
        '提交 SaaS 续费审批',
        sub.code,
        `${sub.softwareName} 拟续费 ${input.proposedSeats} 席位 / ¥${input.proposedAmount.toLocaleString()}（差异 ${diffAmount >= 0 ? '+' : ''}¥${diffAmount.toLocaleString()}，活跃率 ${sub.usageRatePct}%）`
      ),
    }));

    pushToast(
      `已提交 SaaS 续费评估：${sub.softwareName}`,
      `已路由至管理者 ${mgr.name} 审批${ruleWarnings.length > 0 ? '（已附带低使用率/超额规则预警）' : ''}`,
      'success'
    );
  };

  // 年中授权席位增减调整（同步重算剩余各期摊销额、联动调整预算占用/释放并留存审计轨迹）
  const adjustSaasSeats: PlatformContextValue['adjustSaasSeats'] = (subId, input) => {
    const sub = state.saasSubscriptions.find((s) => s.id === subId);
    if (!sub || sub.status === 'cancelled' || sub.status === 'terminated') return;
    if (input.newSeatCount <= 0) {
      pushToast('授权席位数必须大于 0', '如需彻底停用请执行取消或提前终止', 'danger');
      return;
    }
    const delta = Number(input.deltaAmount.toFixed(2));
    const nextAmount = Number((sub.amount + delta).toFixed(2));
    const alreadyAmortized = Number(
      (sub.amortizedPeriodsCount * sub.monthlyAmortizationAmount).toFixed(2)
    );
    if (nextAmount < alreadyAmortized - 0.01) {
      pushToast(
        '调整后周期总额不能低于已摊销累计额',
        `当前已摊销 ¥${alreadyAmortized.toLocaleString()}，请调整变更金额或通过退费冲回流程处理`,
        'danger'
      );
      return;
    }

    const budget = state.budgets.find((b) => b.id === sub.budgetId);
    const available = budget ? budget.totalAmount - budget.usedAmount - budget.reservedAmount : 999999;
    if (delta > 0 && budget?.controlMode === 'hard_block' && delta > available + 0.01) {
      pushToast(
        '硬性预算阻断：增购席位差额超出可用预算',
        `需追加预算 ¥${delta.toLocaleString()}，当前部门可用预算仅 ¥${available.toLocaleString()}`,
        'danger'
      );
      return;
    }

    const ts = nowStamp();
    const uid = Date.now();
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const remainPeriods = Math.max(1, sub.amortizationPeriods - sub.amortizedPeriodsCount);
    const nextMonthlyAmort = Number(((nextAmount - alreadyAmortized) / remainPeriods).toFixed(2));
    const nextActiveSeats = Math.min(sub.activeSeatCount, input.newSeatCount);
    const nextUsagePct = Math.round((nextActiveSeats / input.newSeatCount) * 100);

    setState((prev) => ({
      ...prev,
      saasSubscriptions: prev.saasSubscriptions.map((s) =>
        s.id === subId
          ? {
              ...s,
              seatCount: input.newSeatCount,
              activeSeatCount: nextActiveSeats,
              usageRatePct: nextUsagePct,
              amount: nextAmount,
              monthlyAmortizationAmount: nextMonthlyAmort,
              seatAdjustments: [
                {
                  id: `seat-adj-${uid}`,
                  adjustedAt: ts,
                  previousSeats: s.seatCount,
                  newSeats: input.newSeatCount,
                  deltaAmount: delta,
                  reason: input.reason.trim() || '年中席位增减调整',
                  operatorName: operator?.name || '林静',
                },
                ...(s.seatAdjustments || []),
              ],
            }
          : s
      ),
      purchaseContracts: prev.purchaseContracts.map((c) =>
        c.id === sub.contractId ? { ...c, totalAmount: nextAmount } : c
      ),
      budgets:
        Math.abs(delta) > 0.01
          ? prev.budgets.map((b) =>
              b.id === sub.budgetId
                ? {
                    ...b,
                    reservedAmount: Number(Math.max(0, b.reservedAmount + delta).toFixed(2)),
                    ledger: [
                      {
                        id: `bl-saas-seat-${uid}`,
                        timestamp: ts,
                        action: delta > 0 ? 'reserve' : 'release_residual',
                        amount: delta,
                        refCode: sub.code,
                        note: `SaaS ${sub.softwareName} 席位调整（${sub.seatCount} → ${input.newSeatCount} 席），预算差额 ${delta >= 0 ? '+' : ''}¥${delta.toLocaleString()}`,
                        operatorName: operator?.name || '林静',
                      },
                      ...b.ledger,
                    ],
                  }
                : b
            )
          : prev.budgets,
      auditLogs: appendAudit(
        prev,
        'SaaS 订阅管理',
        '调整 SaaS 授权席位数量',
        sub.code,
        `${sub.softwareName} 席位 ${sub.seatCount} → ${input.newSeatCount}，金额变更 ${delta >= 0 ? '+' : ''}¥${delta.toLocaleString()}，剩余每期摊销更新为 ¥${nextMonthlyAmort.toLocaleString()}`
      ),
    }));

    pushToast(
      `已更新 ${sub.softwareName} 授权席位为 ${input.newSeatCount} 席`,
      `合同总额 ¥${nextAmount.toLocaleString()}，剩余 ${remainPeriods} 期每期摊销 ¥${nextMonthlyAmort.toLocaleString()}`,
      'success'
    );
  };

  const cancelSaasSubscription: PlatformContextValue['cancelSaasSubscription'] = (subId, reason) => {
    const sub = state.saasSubscriptions.find((s) => s.id === subId);
    if (!sub || sub.status === 'cancelled' || sub.status === 'terminated') return;
    const ts = nowStamp();
    const operator = state.employees.find((e) => e.id === state.currentUserId);

    setState((prev) => {
      const res = sub.budgetReservationId
        ? prev.budgetReservations.find((r) => r.id === sub.budgetReservationId)
        : undefined;
      const releasable =
        res && (res.status === 'active' || res.status === 'partially_settled')
          ? Math.max(0, res.reservedAmount - res.settledAmount - res.releasedAmount)
          : 0;

      return {
        ...prev,
        saasSubscriptions: prev.saasSubscriptions.map((s) =>
          s.id === subId
            ? { ...s, status: 'cancelled', autoRenew: false, pendingRenewal: undefined }
            : s
        ),
        budgetReservations:
          res && releasable > 0
            ? prev.budgetReservations.map((r) =>
                r.id === res.id
                  ? {
                      ...r,
                      status: 'released',
                      releasedAmount: Number((r.releasedAmount + releasable).toFixed(2)),
                      updatedAt: ts,
                    }
                  : r
              )
            : prev.budgetReservations,
        budgets:
          releasable > 0
            ? prev.budgets.map((b) =>
                b.id === sub.budgetId
                  ? {
                      ...b,
                      reservedAmount: Number(Math.max(0, b.reservedAmount - releasable).toFixed(2)),
                      ledger: [
                        {
                          id: `bl-saas-can-${Date.now()}`,
                          timestamp: ts,
                          action: 'release_cancel',
                          amount: -releasable,
                          refCode: sub.code,
                          note: `取消 SaaS 订阅《${sub.softwareName}》（${reason}），释放未核销预算占用 ¥${releasable.toLocaleString()}`,
                          operatorName: operator?.name || '管理员',
                        },
                        ...b.ledger,
                      ],
                    }
                  : b
              )
            : prev.budgets,
        // P1-D: 同步关闭待审批的 SaaS 新购/续费审批任务
        approvals: prev.approvals.map((a) =>
          (a.targetType === 'saas_new' || a.targetType === 'saas_renewal') &&
          a.targetId === subId &&
          a.status === 'pending'
            ? {
                ...a,
                status: 'rejected' as const,
                decidedAt: ts,
                comment: `SaaS 订阅已取消，审批单自动关闭（${reason}）`,
              }
            : a
        ),
        auditLogs: appendAudit(
          prev,
          'SaaS 订阅管理',
          '取消 SaaS 订阅并停用自动续费',
          sub.code,
          `已取消《${sub.softwareName}》，原因：${reason}`
        ),
      };
    });

    pushToast(
      `已取消 SaaS 订阅：${sub.softwareName}`,
      '自动续费已关闭，避免下周期无效扣费',
      'warning'
    );
  };

  // SaaS 提前终止：停止后续摊销、同步终止关联合同并释放未核销预算占用
  const terminateSaasEarly: PlatformContextValue['terminateSaasEarly'] = (subId, reason) => {
    if (!requireRole(['finance', 'admin'], '提前终止 SaaS 订阅')) return;
    const sub = state.saasSubscriptions.find((s) => s.id === subId);
    if (!sub || sub.status === 'terminated' || sub.status === 'cancelled') return;
    const ts = nowStamp();
    const uid = Date.now();
    const operator = state.employees.find((e) => e.id === state.currentUserId);

    setState((prev) => {
      const res = sub.budgetReservationId
        ? prev.budgetReservations.find((r) => r.id === sub.budgetReservationId)
        : undefined;
      const releasable =
        res && (res.status === 'active' || res.status === 'partially_settled')
          ? Math.max(0, res.reservedAmount - res.settledAmount - res.releasedAmount)
          : 0;

      return {
        ...prev,
        saasSubscriptions: prev.saasSubscriptions.map((s) =>
          s.id === subId
            ? {
                ...s,
                status: 'terminated',
                autoRenew: false,
                terminatedAt: ts,
                terminationReason: reason.trim() || '业务调整提前终止服务',
                pendingRenewal: undefined,
              }
            : s
        ),
        purchaseContracts: prev.purchaseContracts.map((c) =>
          c.id === sub.contractId
            ? {
                ...c,
                status: 'terminated',
                terminatedAt: ts,
                terminationReason: reason.trim() || 'SaaS 订阅提前终止',
              }
            : c
        ),
        budgetReservations:
          res && releasable > 0
            ? prev.budgetReservations.map((r) =>
                r.id === res.id
                  ? {
                      ...r,
                      status: 'released',
                      releasedAmount: Number((r.releasedAmount + releasable).toFixed(2)),
                      updatedAt: ts,
                    }
                  : r
              )
            : prev.budgetReservations,
        budgets:
          releasable > 0
            ? prev.budgets.map((b) =>
                b.id === sub.budgetId
                  ? {
                      ...b,
                      reservedAmount: Number(Math.max(0, b.reservedAmount - releasable).toFixed(2)),
                      ledger: [
                        {
                          id: `bl-saas-term-${uid}`,
                          timestamp: ts,
                          action: 'release_termination' as const,
                          amount: -releasable,
                          refCode: sub.code,
                          note: `提前终止 SaaS 订阅《${sub.softwareName}》（${reason}），释放剩余未核销占用 ¥${releasable.toLocaleString()}`,
                          operatorName: operator?.name || '林静',
                        },
                        ...b.ledger,
                      ],
                    }
                  : b
              )
            : prev.budgets,
        // P1-D: 同步关闭待审批的新购/续费审批单，防止终止后仍可审批回活
        approvals: prev.approvals.map((a) =>
          (a.targetType === 'saas_new' || a.targetType === 'saas_renewal') &&
          a.targetId === subId &&
          a.status === 'pending'
            ? {
                ...a,
                status: 'rejected' as const,
                decidedAt: ts,
                comment: `SaaS 订阅已提前终止，审批单自动关闭（${reason}）`,
              }
            : a
        ),
        auditLogs: appendAudit(
          prev,
          'SaaS 订阅管理',
          '提前终止 SaaS 订阅',
          sub.code,
          `已提前终止《${sub.softwareName}》，后续摊销已锁定停止（如涉及已付待摊退费，请登记 SaaS 退费调整凭证）`
        ),
      };
    });

    pushToast(
      `已提前终止 SaaS 订阅：${sub.softwareName}`,
      '后续分期摊销已停止；如有未摊销预付余额需退回，请点击“登记退费及待摊冲回”',
      'warning'
    );
  };

  // SaaS 退费及待摊费用冲回调整（P0-D 唯一权威退费入口 + P0-F 1123.02 税价严格守恒 + 联动企业卡额度/应付账款/补充归档/预算回冲）
  const recordSaasRefundAdjustment: PlatformContextValue['recordSaasRefundAdjustment'] = (
    subId,
    refundAmount,
    reason
  ) => {
    if (!requireRole(['finance', 'admin'], '登记 SaaS 退费及待摊费用冲回')) return null;
    const sub = state.saasSubscriptions.find((s) => s.id === subId);
    if (!sub) return null;
    const cleanAmt = Number(refundAmount.toFixed(2));
    const amortizedTotal = Number(
      Math.min(sub.amount, sub.amortizedPeriodsCount * sub.monthlyAmortizationAmount).toFixed(2)
    );
    const prepaidAvail = Number(
      Math.max(0, (sub.prepaidBookedAmount || 0) - amortizedTotal - (sub.refundedAmount || 0)).toFixed(2)
    );

    if (cleanAmt <= 0 || cleanAmt > prepaidAvail + 0.01) {
      pushToast(
        '退费金额超出未摊销待摊预付余额',
        `已入预付 ¥${(sub.prepaidBookedAmount || 0).toLocaleString()} - 已摊销 ¥${amortizedTotal.toLocaleString()} - 已退 ¥${(sub.refundedAmount || 0).toLocaleString()} = 最大可退 ¥${prepaidAvail.toLocaleString()}`,
        'danger'
      );
      return null;
    }

    const ts = nowStamp();
    const uid = Date.now();
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const dept = state.organizations.find((o) => o.id === sub.departmentId);
    const accId = `acc-saas-ref-${uid}`;
    const voucherNo = `退-SAAS-${ts.slice(0, 7).replace('-', '')}-${String(uid).slice(-4)}`;

    // 定位该 SaaS 的实际支付载体（企业卡交易 OR 供应商应付单），确保跨模块联动同步且绝不双边重复退费
    const saasCardTxn = state.transactions.find(
      (t) =>
        (t.saasSubscriptionId === sub.id ||
          (t.id.startsWith('txn-saas-cc-') && t.businessEventId === sub.businessEventId)) &&
        t.transactionKind !== 'refund' &&
        t.transactionKind !== 'partial_refund' &&
        !t.isVoided
    );
    const saasCardInst = saasCardTxn
      ? state.paymentInstruments.find((p) => p.id === saasCardTxn.paymentInstrumentId)
      : undefined;
    const linkedSaasAps = state.accountsPayable.filter(
      (a) =>
        a.saasSubscriptionId === sub.id ||
        sub.accountsPayableIds.includes(a.id) ||
        (sub.contractId && a.contractId === sub.contractId)
    );
    const primaryPaidAp = linkedSaasAps.find((a) => a.paidAmount > 0.01) || linkedSaasAps[0];

    // P0-F: 检查 1123.02 实际入账税额口径（对公 AP 专票分拆进项税 2221.01.01 时，退费同步冲回 1123.02 不含税额并做进项税额转出，确保 1123.02 借贷 0 残差守恒）
    const totalApGross = linkedSaasAps.reduce((s, a) => s + a.totalAmount, 0);
    const totalApTax = linkedSaasAps.reduce((s, a) => s + a.taxAmount, 0);
    const hasVatSplit = !saasCardTxn && totalApGross > 0 && totalApTax > 0;
    const glDr1123 = state.accountingEntries
      .filter((e) => e.saasSubscriptionId === sub.id)
      .reduce(
        (s, e) =>
          s +
          e.lines
            .filter((l) => l.direction === 'debit' && l.accountCode === '1123.02')
            .reduce((ls, l) => ls + l.amount, 0),
        0
      );
    const glCr1123 = state.accountingEntries
      .filter((e) => e.saasSubscriptionId === sub.id)
      .reduce(
        (s, e) =>
          s +
          e.lines
            .filter((l) => l.direction === 'credit' && l.accountCode === '1123.02')
            .reduce((ls, l) => ls + l.amount, 0),
        0
      );
    const glRemaining1123 = Number(Math.max(0, glDr1123 - glCr1123).toFixed(2));
    const isFullRemainingRefund = Math.abs(cleanAmt - prepaidAvail) <= 0.01;

    let prepaidCreditAmt = cleanAmt;
    let vatReversalAmt = 0;
    if (hasVatSplit) {
      if (isFullRemainingRefund && glDr1123 > 0) {
        prepaidCreditAmt = Number(Math.min(cleanAmt, glRemaining1123).toFixed(2));
        vatReversalAmt = Number(Math.max(0, cleanAmt - prepaidCreditAmt).toFixed(2));
      } else {
        vatReversalAmt = Number((cleanAmt * (totalApTax / totalApGross)).toFixed(2));
        prepaidCreditAmt = Number((cleanAmt - vatReversalAmt).toFixed(2));
      }
    }

    const lines: AccountingEntry['lines'] = [
      {
        lineNo: 1,
        direction: 'debit',
        accountCode: saasCardTxn ? '2241.05' : '1002.01',
        accountName: saasCardTxn
          ? `其他应付款-${saasCardInst?.typeLabel || '企业信用卡'}待清分款`
          : '银行存款-对公基本户(模拟收到 SaaS 供应商退费)',
        departmentName: dept?.name || '研发中心',
        amount: cleanAmt,
        summary: `${sub.softwareName} 提前终止/减席退费入账（${reason}）`,
      },
      {
        lineNo: 2,
        direction: 'credit',
        accountCode: '1123.02',
        accountName: '预付账款-待摊SaaS软件订阅费',
        departmentName: dept?.name || '研发中心',
        amount: prepaidCreditAmt,
        summary: `冲回未摊销 SaaS 预付余额（${sub.code}${hasVatSplit ? ' · 不含税净额' : ''}）`,
      },
    ];
    if (vatReversalAmt > 0) {
      lines.push({
        lineNo: 3,
        direction: 'credit',
        accountCode: '2221.01.01',
        accountName: '应交税费-应交增值税(进项税额转出)',
        departmentName: dept?.name || '研发中心',
        amount: vatReversalAmt,
        summary: `SaaS 对公退费按比例转出进项税`,
      });
    }

    const entry: AccountingEntry = {
      id: accId,
      voucherNo,
      reimbursementId: sub.id,
      reimbursementCode: sub.code,
      sourceType: 'saas_refund_adjustment',
      sourceLabel: 'SaaS 订阅退费及待摊冲回',
      businessEventId: sub.businessEventId,
      transactionId: saasCardTxn ? `txn-saas-ref-${uid}` : undefined,
      accountsPayableId: primaryPaidAp?.id,
      saasSubscriptionId: sub.id,
      legalEntityId: sub.legalEntityId,
      postingDate: ts.slice(0, 10),
      totalDebit: cleanAmt,
      totalCredit: cleanAmt,
      advanceOffsetAmount: 0,
      allocations: sub.projectId ? [{ projectId: sub.projectId, ratio: 100, amount: cleanAmt }] : [],
      status: 'posted',
      createdBy: operator?.name || '林静',
      createdAt: ts,
      lines,
    };

    // 追加独立退费补充电子档案，绝不覆盖原始归档记录
    const refundArchive: ArchiveRecord = {
      id: `arc-saas-ref-${uid}`,
      archiveNo: `ARC-SAASREF-${String(uid).slice(-5)}`,
      spendMode: 'saas_subscription',
      businessEventId: sub.businessEventId,
      reimbursementId: sub.id,
      transactionId: saasCardTxn ? `txn-saas-ref-${uid}` : undefined,
      accountsPayableId: primaryPaidAp?.id,
      contractId: sub.contractId,
      saasSubscriptionId: sub.id,
      accountingEntryId: accId,
      paymentId: '',
      invoiceIds: primaryPaidAp?.invoiceIds || [],
      legalEntityId: sub.legalEntityId,
      totalAmount: -cleanAmt,
      archivedAt: ts,
      archivedBy: operator?.name || '林静',
      retentionYears: 30,
      integrityHash: `SHA256-SAASREF-${String(uid).slice(-8)}`,
      status: 'archived',
    };

    // 若为企业卡首付 SaaS，联动生成不可变企业卡退款冲回流水（不重复扣预算）
    const cardRefundTxn: Transaction | undefined = saasCardTxn
      ? {
          id: `txn-saas-ref-${uid}`,
          code: `TXN-SREF-${String(uid).slice(-5)}`,
          externalTxnId: `EXT-SAAS-REF-${uid}`,
          source: saasCardTxn.source,
          sourceLabel: `${saasCardTxn.sourceLabel} · SaaS 退费冲回`,
          employeeId: saasCardTxn.employeeId,
          merchant: `${saasCardTxn.merchant}（SaaS退费）`,
          merchantCategory: saasCardTxn.merchantCategory,
          city: saasCardTxn.city,
          amount: -cleanAmt,
          currency: saasCardTxn.currency,
          transactedAt: ts,
          matchStatus: 'matched',
          businessEventId: sub.businessEventId,
          saasSubscriptionId: sub.id,
          suggestedCategoryId: 'cat-software',
          spendMode: 'corporate_card',
          paymentInstrumentId: saasCardTxn.paymentInstrumentId,
          v12MatchState: 'auto_matched',
          cardSettlementStatus: 'refunded',
          accountingEntryId: accId,
          archiveRecordId: refundArchive.id,
          budgetSettled: true,
          transactionKind:
            Number(((saasCardTxn.refundedAmount || 0) + cleanAmt).toFixed(2)) >= saasCardTxn.amount - 0.01 &&
            (saasCardTxn.refundedAmount || 0) === 0
              ? 'refund'
              : 'partial_refund',
          originalTransactionId: saasCardTxn.id,
          refundedAmount: cleanAmt,
          conflictDetail: `联动 SaaS 退费凭证 ${voucherNo}，原流水 ${saasCardTxn.code} 保持不可篡改`,
        }
      : undefined;

    const apMemo: SupplierCreditMemo | undefined = primaryPaidAp
      ? {
          id: `cm-saas-${uid}`,
          code: `SR-SAAS-${String(uid).slice(-5)}`,
          kind: 'supplier_refund',
          amount: cleanAmt,
          reason: `联动 SaaS 退费（${sub.code}）：${reason}`,
          accountingEntryId: accId,
          voucherNo,
          createdAt: ts,
          operatorName: operator?.name || '林静',
        }
      : undefined;

    setState((prev) => {
      // 同步回滚 BudgetReservation.settledAmount → releasedAmount
      const nextReservations = sub.budgetReservationId
        ? prev.budgetReservations.map((r) => {
            if (r.id !== sub.budgetReservationId) return r;
            const rollAmt = Math.min(r.settledAmount, cleanAmt);
            if (rollAmt <= 0) return r;
            const nextSet = Number((r.settledAmount - rollAmt).toFixed(2));
            const nextRel = Number((r.releasedAmount + rollAmt).toFixed(2));
            return {
              ...r,
              settledAmount: nextSet,
              releasedAmount: nextRel,
              status: nextSet <= 0.01 ? ('released' as const) : r.status,
              updatedAt: ts,
            };
          })
        : prev.budgetReservations;

      return {
        ...prev,
        accountingEntries: [entry, ...prev.accountingEntries],
        archiveRecords: [refundArchive, ...prev.archiveRecords],
        transactions: cardRefundTxn
          ? [
              cardRefundTxn,
              ...prev.transactions.map((t) =>
                t.id === saasCardTxn!.id
                  ? {
                      ...t,
                      refundedAmount: Number(((t.refundedAmount || 0) + cleanAmt).toFixed(2)),
                      cardSettlementStatus:
                        Number(((t.refundedAmount || 0) + cleanAmt).toFixed(2)) >= t.amount - 0.01
                          ? ('refunded' as const)
                          : t.cardSettlementStatus,
                    }
                  : t
              ),
            ]
          : prev.transactions,
        paymentInstruments: saasCardTxn
          ? prev.paymentInstruments.map((p) => {
              if (p.id !== saasCardTxn.paymentInstrumentId) return p;
              const nextUsed = Number(Math.max(0, p.usedLimit - cleanAmt).toFixed(2));
              return {
                ...p,
                usedLimit: nextUsed,
                availableLimit: Number(Math.max(0, p.creditLimit - nextUsed).toFixed(2)),
              };
            })
          : prev.paymentInstruments,
        accountsPayable: primaryPaidAp && apMemo
          ? prev.accountsPayable.map((a) => {
              if (a.id !== primaryPaidAp.id) return a;
              const nextPaid = Number(Math.max(0, a.paidAmount - cleanAmt).toFixed(2));
              const nextOffset = Number(((a.offsetAmount || 0) + cleanAmt).toFixed(2));
              const nextUnpaid = Number(Math.max(0, a.totalAmount - nextPaid - nextOffset).toFixed(2));
              return {
                ...a,
                paidAmount: nextPaid,
                unpaidAmount: nextUnpaid,
                offsetAmount: nextOffset,
                creditMemos: [apMemo, ...(a.creditMemos || [])],
                updatedAt: ts,
              };
            })
          : prev.accountsPayable,
        purchaseContracts: prev.purchaseContracts.map((c) =>
          c.id === sub.contractId
            ? { ...c, paidAmount: Number(Math.max(0, (c.paidAmount || 0) - cleanAmt).toFixed(2)) }
            : c
        ),
        saasSubscriptions: prev.saasSubscriptions.map((s) =>
          s.id === subId
            ? {
                ...s,
                refundedAmount: Number(((s.refundedAmount || 0) + cleanAmt).toFixed(2)),
                amortizationVoucherIds: [...s.amortizationVoucherIds, accId],
              }
            : s
        ),
        budgetReservations: nextReservations,
        budgets: prev.budgets.map((b) =>
          b.id === sub.budgetId
            ? {
                ...b,
                usedAmount: Number(Math.max(0, b.usedAmount - cleanAmt).toFixed(2)),
                ledger: [
                  {
                    id: `bl-saas-ref-${uid}`,
                    timestamp: ts,
                    action: 'refund_reversal' as const,
                    amount: -cleanAmt,
                    refCode: sub.code,
                    note: `SaaS 订阅 ${sub.softwareName} 退费 ¥${cleanAmt.toLocaleString()}（${reason}），唯一冲回待摊余额与已用预算（凭证 ${voucherNo}）`,
                    operatorName: operator?.name || '林静',
                  },
                  ...b.ledger,
                ],
              }
            : b
        ),
        auditLogs: appendAudit(
          prev,
          'SaaS 订阅管理',
          '登记 SaaS 退费及待摊冲回',
          voucherNo,
          `${sub.softwareName} 退费 ¥${cleanAmt.toLocaleString()}（冲回 1123.02 ¥${prepaidCreditAmt.toLocaleString()}${vatReversalAmt > 0 ? ` + 进项税转出 ¥${vatReversalAmt.toLocaleString()}` : ''}），已联动同步${saasCardTxn ? '企业卡额度与退款流水' : primaryPaidAp ? `应付单 ${primaryPaidAp.code} 冲减` : '待摊台账'}并唯一恢复已用预算`
        ),
      };
    });

    pushToast(
      `已过账 SaaS 退费调整凭证 ${voucherNo}`,
      `已冲回 1123.02 待摊 ¥${prepaidCreditAmt.toLocaleString()}${vatReversalAmt > 0 ? ` + 进项税转出 ¥${vatReversalAmt.toLocaleString()}` : ''}，并唯一联动冲减已用预算 ¥${cleanAmt.toLocaleString()}`,
      'success'
    );
    return entry;
  };

  const toggleSaasAutoRenew: PlatformContextValue['toggleSaasAutoRenew'] = (subId) => {
    const sub = state.saasSubscriptions.find((s) => s.id === subId);
    if (!sub || sub.status === 'cancelled' || sub.status === 'terminated') return;
    const nextVal = !sub.autoRenew;
    setState((prev) => ({
      ...prev,
      saasSubscriptions: prev.saasSubscriptions.map((s) =>
        s.id === subId ? { ...s, autoRenew: nextVal } : s
      ),
      auditLogs: appendAudit(
        prev,
        'SaaS 订阅管理',
        nextVal ? '开启自动续费提醒' : '关闭自动续费',
        sub.code,
        `${sub.softwareName} autoRenew → ${nextVal}`
      ),
    }));
    pushToast(
      nextVal ? `已开启 ${sub.softwareName} 自动续费` : `已关闭 ${sub.softwareName} 自动续费`,
      '到期前系统将继续按提前预警规则推送续费评估任务',
      'info'
    );
  };

  // SaaS 分期摊销制证：严格校验订阅生效状态、总期数上限与已实付待摊预付余额（P0-F 匹配 1123.02 税价口径确保期末 0 残差守恒）
  const postSaasAmortizationVoucher: PlatformContextValue['postSaasAmortizationVoucher'] = (
    subId
  ) => {
    if (!requireRole(['finance', 'admin'], '计提 SaaS 订阅分期摊销凭证')) return null;
    const sub = state.saasSubscriptions.find((s) => s.id === subId);
    if (!sub) return null;
    if (sub.status === 'pending_approval' || sub.status === 'cancelled' || sub.status === 'terminated') {
      pushToast(
        '当前订阅状态不可继续计提摊销',
        '待审批、已取消或已提前终止的订阅禁止继续摊销费用',
        'warning'
      );
      return null;
    }
    if (sub.amortizedPeriodsCount >= sub.amortizationPeriods) {
      pushToast('本周期摊销已全部计提完毕', `${sub.softwareName} 共 ${sub.amortizationPeriods} 期均已摊销`, 'info');
      return null;
    }

    const periodNo = sub.amortizedPeriodsCount + 1;
    const netContractAmt = Number(Math.max(0, sub.amount - (sub.refundedAmount || 0)).toFixed(2));
    const alreadyAmortized = Number(
      (sub.amortizedPeriodsCount * sub.monthlyAmortizationAmount).toFixed(2)
    );
    const perAmount =
      periodNo === sub.amortizationPeriods
        ? Number(Math.max(0, netContractAmt - alreadyAmortized).toFixed(2))
        : sub.monthlyAmortizationAmount;
    const effectivePrepaid = Number(
      Math.max(0, (sub.prepaidBookedAmount || 0) - (sub.refundedAmount || 0)).toFixed(2)
    );

    if (alreadyAmortized + perAmount > effectivePrepaid + 0.01) {
      pushToast(
        '待摊预付余额不足，禁止空转摊销',
        `本周期已实付入待摊 ¥${effectivePrepaid.toLocaleString()}，累计摊销后将达 ¥${(alreadyAmortized + perAmount).toLocaleString()}；请先完成首期/续期付款入账`,
        'danger'
      );
      return null;
    }

    // P0-F: 若对公应付模式入账 1123.02 已剥离进项税 2221.01.01，则按不含税净额摊销 6602.06.01 / 1123.02，末期自动吸收分位尾差确保 1123.02 严格归零
    const linkedSaasAps = state.accountsPayable.filter(
      (a) => a.saasSubscriptionId === sub.id || sub.accountsPayableIds.includes(a.id)
    );
    const totalApGross = linkedSaasAps.reduce((s, a) => s + a.totalAmount, 0);
    const totalApTax = linkedSaasAps.reduce((s, a) => s + a.taxAmount, 0);
    const hasVatSplit = totalApGross > 0 && totalApTax > 0;
    const glDr1123 = state.accountingEntries
      .filter((e) => e.saasSubscriptionId === sub.id)
      .reduce(
        (s, e) =>
          s +
          e.lines
            .filter((l) => l.direction === 'debit' && l.accountCode === '1123.02')
            .reduce((ls, l) => ls + l.amount, 0),
        0
      );
    const glCr1123 = state.accountingEntries
      .filter((e) => e.saasSubscriptionId === sub.id)
      .reduce(
        (s, e) =>
          s +
          e.lines
            .filter((l) => l.direction === 'credit' && l.accountCode === '1123.02')
            .reduce((ls, l) => ls + l.amount, 0),
        0
      );
    const glRemaining1123 = Number(Math.max(0, glDr1123 - glCr1123).toFixed(2));
    const glPerAmount = hasVatSplit
      ? periodNo === sub.amortizationPeriods && glDr1123 > 0
        ? glRemaining1123
        : Number((perAmount * ((totalApGross - totalApTax) / totalApGross)).toFixed(2))
      : perAmount;

    const ts = nowStamp();
    const uid = Date.now();
    const operator = state.employees.find((e) => e.id === state.currentUserId);
    const dept = state.organizations.find((o) => o.id === sub.departmentId);
    const accId = `acc-saas-am-${uid}`;
    const voucherNo = `摊-SAAS-${ts.slice(0, 7).replace('-', '')}-${String(uid).slice(-4)}`;

    const entry: AccountingEntry = {
      id: accId,
      voucherNo,
      reimbursementId: sub.id,
      reimbursementCode: sub.code,
      sourceType: 'saas_amortization',
      sourceLabel: 'SaaS 订阅分期摊销',
      businessEventId: sub.businessEventId,
      saasSubscriptionId: sub.id,
      legalEntityId: sub.legalEntityId,
      postingDate: ts.slice(0, 10),
      totalDebit: glPerAmount,
      totalCredit: glPerAmount,
      advanceOffsetAmount: 0,
      allocations: sub.projectId ? [{ projectId: sub.projectId, ratio: 100, amount: glPerAmount }] : [],
      status: 'posted',
      createdBy: operator?.name || '林静',
      createdAt: ts,
      lines: [
        {
          lineNo: 1,
          direction: 'debit',
          accountCode: '6602.06.01',
          accountName: '管理费用-软件订阅与云服务费',
          departmentName: dept?.name || '研发中心',
          amount: glPerAmount,
          summary: `${sub.softwareName} 第 ${periodNo}/${sub.amortizationPeriods} 期费用摊销${hasVatSplit ? '（不含税净额）' : ''}`,
        },
        {
          lineNo: 2,
          direction: 'credit',
          accountCode: '1123.02',
          accountName: '预付账款-待摊SaaS软件订阅费',
          departmentName: dept?.name || '研发中心',
          amount: glPerAmount,
          summary: `冲减待摊 SaaS 预付余额（${sub.code}）`,
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      accountingEntries: [entry, ...prev.accountingEntries],
      saasSubscriptions: prev.saasSubscriptions.map((s) =>
        s.id === subId
          ? {
              ...s,
              amortizedPeriodsCount: periodNo,
              amortizationVoucherIds: [...s.amortizationVoucherIds, accId],
            }
          : s
      ),
      auditLogs: appendAudit(
        prev,
        '财务核算',
        '计提 SaaS 订阅分期摊销凭证',
        voucherNo,
        `${sub.softwareName} 第 ${periodNo}/${sub.amortizationPeriods} 期摊销总账入账 ¥${glPerAmount.toLocaleString()}（合同含税口径 ¥${perAmount.toLocaleString()}，累计含税已摊 ¥${(alreadyAmortized + perAmount).toLocaleString()} / 已付待摊 ¥${effectivePrepaid.toLocaleString()}）`
      ),
    }));

    pushToast(
      `已计提 SaaS 摊销凭证 ${voucherNo}`,
      `${sub.softwareName} 第 ${periodNo}/${sub.amortizationPeriods} 期摊销 ¥${glPerAmount.toLocaleString()} 已过账`,
      'success'
    );
    return entry;
  };

  // ================= V1.3 员工端极简报销体验动作（完整衔接 V1.2 真实对象与规则引擎） =================
  const startGuidedClaim: PlatformContextValue['startGuidedClaim'] = (payload) => {
    setPendingQuickClaim(payload || null);
    setState((prev) => ({
      ...prev,
      activePage: 'emp-claim',
    }));
  };

  const clearPendingQuickClaim = () => setPendingQuickClaim(null);

  const submitGuidedEmployeeClaim: PlatformContextValue['submitGuidedEmployeeClaim'] = (draft) => {
    const emp =
      state.employees.find((e) => e.id === state.currentUserId) ||
      state.employees.find((e) => e.role === 'employee') ||
      state.employees[0];

    // 1. 服务端同口径确定性规则再校验（杜绝前端绕过或企业卡误报销）
    const explanation = evaluateGuidedEmployeeClaim(draft, state, emp);
    if (explanation.outcome === 'CORP_CARD_NOT_REIMBURSEMENT') {
      pushToast('企业卡消费无需个人报销', explanation.headline, 'warning');
      return { ok: false, error: explanation.headline, explanation };
    }
    if (explanation.outcome === 'D_NOT_ALLOWED') {
      pushToast('该费用不符合公司报销制度', explanation.headline, 'danger');
      return { ok: false, error: explanation.headline, explanation };
    }
    if (explanation.outcome === 'B_MISSING_MATERIAL') {
      pushToast('尚缺少必要报销材料', explanation.headline, 'warning');
      return { ok: false, error: explanation.headline, explanation };
    }
    if (explanation.outcome === 'E_UNCOVERED_OR_CONFLICT') {
      pushToast('该费用制度暂未覆盖', '请先转交财务规则负责人确认后再处理', 'info');
      return { ok: false, error: explanation.headline, explanation };
    }
    if (explanation.outcome === 'C_OVER_STANDARD' && !draft.exceptionReason.trim()) {
      pushToast('请填写超标原因说明', '超出公司标准的费用需补充客观业务原因，以便主管审批', 'warning');
      return { ok: false, error: '请补充超标原因说明', explanation };
    }

    // 2. 全局跨支出模式发票查重（P0-C 守恒不变量）
    for (const v of draft.vouchers) {
      const dup = findGlobalDuplicateInvoice(state.invoices, v.invoiceNumber);
      if (dup) {
        pushToast(
          '发票号码重复拦截',
          `发票 ${v.invoiceNumber} 已在历史记录中使用，禁止重复提交报销`,
          'danger'
        );
        return {
          ok: false,
          error: `发票 ${v.invoiceNumber} 已在系统中存在，禁止重复报销`,
          explanation,
        };
      }
    }

    // 2.5 V1.4 渐进披露财务守恒校验（一票拆多笔 / 多项目分摊 / 借款冲销）
    const isSplitActive =
      Boolean(draft.enableInvoiceSplit) &&
      typeof draft.splitSecondAmount === 'number' &&
      draft.splitSecondAmount > 0;
    if (draft.enableInvoiceSplit) {
      const splitAmt = Number(draft.splitSecondAmount || 0);
      if (splitAmt <= 0 || splitAmt >= draft.amount) {
        const errMsg = `一票拆多笔金额不合法：拆出金额需大于 0 且小于总金额 ¥${draft.amount.toLocaleString()}`;
        pushToast('拆票金额校验未通过', errMsg, 'warning');
        return { ok: false, error: errMsg, explanation };
      }
    }

    let normalizedAllocRatios: { projectId: string; ratio: number }[] | undefined;
    if (draft.enableProjectAllocation && draft.projectAllocations && draft.projectAllocations.length > 0) {
      const validRows = draft.projectAllocations.filter((a) => a.projectId && a.ratio > 0);
      const ratioSum = Math.round(validRows.reduce((s, a) => s + Number(a.ratio || 0), 0) * 100) / 100;
      if (validRows.length < 2 || Math.abs(ratioSum - 100) > 0.01) {
        const errMsg = `多项目分摊比例合计必须等于 100%（当前为 ${ratioSum}%）`;
        pushToast('项目分摊比例校验未通过', errMsg, 'warning');
        return { ok: false, error: errMsg, explanation };
      }
      normalizedAllocRatios = validRows.map((a) => ({
        projectId: a.projectId,
        ratio: Number(a.ratio),
      }));
    }

    // V1.5 超标个人补差价财务守恒：一律基于确定性规则引擎结果计算企业实报金额
    const coPayApplied = Boolean(
      explanation.coPayApplied && (explanation.employeeCoPayAmount || 0) > 0
    );
    const employeeCoPayAmount = coPayApplied
      ? round2(Math.max(0, Math.min(draft.amount, explanation.employeeCoPayAmount || 0)))
      : 0;
    const reimbursableAmount = round2(draft.amount - employeeCoPayAmount);

    const availableAdvanceBalance = state.employeeAdvances
      .filter((a) => a.employeeId === emp.id && a.remainingAmount > 0 && a.status !== 'settled')
      .reduce((s, a) => s + a.remainingAmount, 0);
    // 严格守恒：0 <= advanceOffsetAmount <= reimbursableAmount
    const maxOffsetAllowed = round2(Math.min(reimbursableAmount, availableAdvanceBalance));
    let safeAdvanceOffset = 0;
    if (draft.enableAdvanceOffset && Number(draft.advanceOffsetAmount || 0) > 0) {
      const requested = Number(draft.advanceOffsetAmount || 0);
      if (requested > maxOffsetAllowed + 0.01) {
        const errMsg = `借款冲销金额 ¥${requested.toLocaleString()} 不可超过企业实报与可冲销上限 ¥${maxOffsetAllowed.toLocaleString()}`;
        pushToast('借款冲销校验未通过', errMsg, 'warning');
        return { ok: false, error: errMsg, explanation };
      }
      safeAdvanceOffset = round2(Math.min(requested, maxOffsetAllowed));
    }

    const ts = nowStamp();
    const nowNum = Date.now();
    const seq = String(state.reimbursements.length + 1).padStart(3, '0');

    // 3. 关联事前费用申请与既有 BusinessEvent（优先承接关联申请的业务事件、项目与预算池）
    const linkedRequest = draft.expenseRequestId
      ? state.expenseRequests.find((r) => r.id === draft.expenseRequestId)
      : undefined;

    const budget =
      (linkedRequest?.budgetId
        ? state.budgets.find((b) => b.id === linkedRequest.budgetId)
        : undefined) ||
      state.budgets.find((b) => b.dimension === 'department' && b.departmentId === emp.departmentId) ||
      state.budgets.find((b) => b.dimension === 'legal_entity' && b.legalEntityId === emp.legalEntityId) ||
      state.budgets[0];

    const resolvedProjectId =
      normalizedAllocRatios?.[0]?.projectId ||
      draft.projectId ||
      linkedRequest?.projectId ||
      undefined;

    const existingEventId = linkedRequest?.businessEventId || draft.matchedEventId;
    const existingEvent = existingEventId
      ? state.businessEvents.find((e) => e.id === existingEventId)
      : undefined;
    const newEvent: BusinessEvent | null = existingEvent
      ? null
      : {
          id: `evt-g-${nowNum}`,
          code: `EVT-202611-${String(state.businessEvents.length + 1).padStart(3, '0')}`,
          title: draft.plainPurpose.slice(0, 32) || draft.plainTitle,
          type:
            draft.categoryId === 'cat-hospitality'
              ? 'client_hospitality'
              : draft.categoryId === 'cat-office'
              ? 'procurement'
              : draft.categoryId === 'cat-conference'
              ? 'conference_training'
              : draft.city && draft.city !== '上海'
              ? 'business_travel'
              : 'daily_operation',
          purpose: draft.plainPurpose || draft.rawInput,
          ownerId: emp.id,
          departmentId: emp.departmentId,
          legalEntityId: emp.legalEntityId,
          projectId: resolvedProjectId,
          destinationCity: draft.city || '上海',
          startDate: draft.incurredDate,
          endDate: draft.incurredDate,
          days: Math.max(1, draft.quantity),
          status: 'reimbursing',
          createdAt: ts,
          hasGeneratedExpenses: true,
        };

    const targetEvent = existingEvent || newEvent!;
    const finalProjectId = resolvedProjectId || targetEvent.projectId;
    const itemId1 = `item-g-${nowNum}-1`;
    const itemId2 = `item-g-${nowNum}-2`;
    const reimbId = `rbm-g-${nowNum}`;
    const reimbCode = `RBM-202611-${seq}`;

    // 计算单笔金额的多项目分摊数组（以企业实际承担金额为基数，末位分差吸收在第一项，总额精确守恒）
    const buildItemAllocations = (itemEnterpriseAmt: number): ProjectAllocation[] | undefined => {
      if (!normalizedAllocRatios || normalizedAllocRatios.length < 2) return undefined;
      const computed = normalizedAllocRatios.map((a) => ({
        projectId: a.projectId,
        ratio: a.ratio,
        amount: round2((itemEnterpriseAmt * a.ratio) / 100),
      }));
      const sumAmt = round2(computed.reduce((s, x) => s + x.amount, 0));
      const diff = round2(itemEnterpriseAmt - sumAmt);
      if (Math.abs(diff) > 0) {
        computed[0].amount = round2(computed[0].amount + diff);
      }
      return computed;
    };

    const splitAmt2 = isSplitActive ? round2(draft.splitSecondAmount || 0) : 0;
    const splitAmt1 = isSplitActive ? round2(draft.amount - splitAmt2) : draft.amount;
    const primaryItemEnterpriseAmt = round2(Math.max(0, splitAmt1 - employeeCoPayAmount));

    // 4. 生成真实 Invoice 记录（一票拆多笔时，单张发票按精确分差守恒分配至 2 条明细）
    const createdInvoices: Invoice[] = draft.vouchers.map((v, idx) => {
      const invId = `inv-g-${nowNum}-${idx}`;
      let allocations: Invoice['allocations'] = undefined;
      if (idx === 0 && isSplitActive) {
        const ratio2 = draft.amount > 0 ? splitAmt2 / draft.amount : 0;
        const tax2 = round2(v.taxAmount * ratio2);
        const tax1 = round2(v.taxAmount - tax2);
        allocations = [
          { expenseItemId: itemId1, allocatedAmount: splitAmt1, allocatedTaxAmount: tax1 },
          { expenseItemId: itemId2, allocatedAmount: splitAmt2, allocatedTaxAmount: tax2 },
        ];
      }
      return {
        id: invId,
        invoiceCode: v.invoiceCode || '011002600888',
        invoiceNumber: v.invoiceNumber,
        type: v.fileType,
        typeLabel: v.fileTypeLabel,
        sellerName: v.sellerName || draft.merchant,
        sellerTaxId: v.sellerTaxId || '91110105MA0088991X',
        buyerName: v.buyerName || state.enterpriseName,
        issueDate: v.issueDate || draft.incurredDate,
        amount: round2(v.amount - v.taxAmount),
        taxAmount: v.taxAmount,
        totalAmount: v.amount,
        ownerId: emp.id,
        linkedExpenseItemId: itemId1,
        linkedTransactionId: draft.sourceTransactionId,
        allocations,
        ocrConfidence: v.ocrConfidence ?? 0.99,
        verificationStatus: 'verified',
        verificationSource: v.ocrSource === 'live_llm' ? 'live_llm_ocr' : 'simulated_local_engine',
        attachmentFormat: v.fileName.toLowerCase().endsWith('.pdf') ? 'PDF' : 'JPG',
        lineItems: v.lineItems,
        riskSignals: v.riskSignals,
        tamperSignals: v.tamperSignals,
        fileName: v.fileName,
        uploadedAt: ts,
      };
    });

    const primaryInvoice = createdInvoices[0];
    const tax1 =
      isSplitActive && primaryInvoice?.allocations
        ? primaryInvoice.allocations[0].allocatedTaxAmount
        : primaryInvoice?.taxAmount || 0;
    const tax2 =
      isSplitActive && primaryInvoice?.allocations
        ? primaryInvoice.allocations[1].allocatedTaxAmount
        : 0;

    // 5. 生成真实 ExpenseItem 记录（支持一票拆多笔、多项目分摊、超标个人补差价、外企反腐声明）
    const baseItemSeq = state.expenseItems.length + 1;
    const primaryItem: ExpenseItem = {
      id: itemId1,
      code: `EXP-202611-${String(baseItemSeq).padStart(3, '0')}`,
      businessEventId: targetEvent.id,
      transactionId: draft.sourceTransactionId,
      reimbursementId: reimbId,
      employeeId: emp.id,
      departmentId: emp.departmentId,
      projectId: finalProjectId,
      projectAllocations: buildItemAllocations(primaryItemEnterpriseAmt),
      categoryId: draft.categoryId,
      budgetId: budget.id,
      spendMode: 'personal_reimbursement',
      incurredDate: draft.incurredDate,
      city: draft.city || '上海',
      merchant: draft.merchant,
      amount: splitAmt1,
      standardLimitAmount: explanation.standardLimitTotal,
      employeeCoPayAmount,
      reimbursableAmount: primaryItemEnterpriseAmt,
      taxAmount: tax1,
      quantity: Math.max(1, draft.quantity),
      unitLabel: draft.unitLabel,
      invoiceId: primaryInvoice?.id,
      businessNote: draft.plainPurpose || draft.plainTitle,
      guestNames: draft.guestList || undefined,
      businessEvidence: draft.mncExternalOrgTitle?.trim() || undefined,
      foreignComplianceDeclaration: Boolean(draft.mncComplianceConfirmed) || undefined,
      exceptionRequested: explanation.outcome === 'C_OVER_STANDARD',
      exceptionReason: draft.exceptionReason.trim() || undefined,
      status: 'in_reimbursement',
    };

    const createdItems: ExpenseItem[] = [primaryItem];
    if (isSplitActive) {
      const secondCatId = draft.splitSecondCategoryId || 'cat-meal';
      createdItems.push({
        id: itemId2,
        code: `EXP-202611-${String(baseItemSeq + 1).padStart(3, '0')}`,
        businessEventId: targetEvent.id,
        transactionId: draft.sourceTransactionId,
        reimbursementId: reimbId,
        employeeId: emp.id,
        departmentId: emp.departmentId,
        projectId: finalProjectId,
        projectAllocations: buildItemAllocations(splitAmt2),
        categoryId: secondCatId,
        budgetId: budget.id,
        spendMode: 'personal_reimbursement',
        incurredDate: draft.incurredDate,
        city: draft.city || '上海',
        merchant: draft.merchant,
        amount: splitAmt2,
        employeeCoPayAmount: 0,
        reimbursableAmount: splitAmt2,
        taxAmount: tax2,
        quantity: 1,
        unitLabel: '笔',
        invoiceId: primaryInvoice?.id,
        businessNote: draft.splitSecondNote?.trim() || '同票拆分明细（如酒店含早/附带餐饮）',
        foreignComplianceDeclaration: Boolean(draft.mncComplianceConfirmed) || undefined,
        status: 'in_reimbursement',
      });
    }

    // 5.5 V1.5 反欺诈风控特征层交叉扫描（高危/阻断风控信号强制锁定高风险，禁用自动/批量审批）
    const fraudSignals = analyzeReimbursementFraudSignals({
      reimbursement: {
        id: reimbId,
        code: reimbCode,
        applicantId: emp.id,
        businessEventId: targetEvent.id,
        expenseItemIds: createdItems.map((it) => it.id),
        totalAmount: draft.amount,
      },
      items: createdItems,
      invoices: createdInvoices,
      allInvoices: [...createdInvoices, ...state.invoices],
      allItems: [...createdItems, ...state.expenseItems],
      allEvents: newEvent ? [newEvent, ...state.businessEvents] : state.businessEvents,
      allEmployees: state.employees,
      allTransactions: state.transactions,
    });
    const hasCriticalFraud = hasBlockingOrHighFraudRisk(fraudSignals);

    // 6. 冻结 PolicySnapshot 并确定路由状态
    const frozenSnapshot = createPolicySnapshot(state.policies, draft.incurredDate, ts);
    const needsException = explanation.outcome === 'C_OVER_STANDARD' || !explanation.budgetOk;
    const nextStatus: Reimbursement['status'] = needsException
      ? 'pending_exception'
      : 'pending_finance';
    const netPayableAmount = round2(reimbursableAmount - safeAdvanceOffset);
    const govProfile = getGovernanceProfile(state.enterpriseGovernanceMode);

    const extraAuditNotes: string[] = [];
    if (coPayApplied) {
      extraAuditNotes.push(
        explanation.coPayBreakdownNote ||
          `个人自付超标差额 ¥${employeeCoPayAmount.toLocaleString()}，企业实报 ¥${reimbursableAmount.toLocaleString()}`
      );
    }
    if (linkedRequest) extraAuditNotes.push(`关联事前申请 ${linkedRequest.code}`);
    if (isSplitActive) extraAuditNotes.push(`同票拆为 2 笔明细（¥${splitAmt1} + ¥${splitAmt2}）`);
    if (normalizedAllocRatios) {
      extraAuditNotes.push(
        `多项目分摊（${normalizedAllocRatios.map((a) => `${a.ratio}%`).join('/')}）`
      );
    }
    if (safeAdvanceOffset > 0) {
      extraAuditNotes.push(
        `申报冲销借款 ¥${safeAdvanceOffset.toLocaleString()}，预计打款净额 ¥${netPayableAmount.toLocaleString()}`
      );
    }
    if (draft.mncComplianceConfirmed) extraAuditNotes.push('已签署外企反商业贿赂合规声明');
    if (hasCriticalFraud) {
      extraAuditNotes.push(`反欺诈引擎命中 ${fraudSignals.length} 项预警，已锁定财务人工复核`);
    }

    const computedRiskLevel: Reimbursement['riskLevel'] = hasCriticalFraud
      ? 'high'
      : needsException
      ? 'medium'
      : 'low';

    const newReimb: Reimbursement = {
      id: reimbId,
      code: reimbCode,
      title: draft.plainPurpose.slice(0, 28) || draft.plainTitle,
      businessEventId: targetEvent.id,
      expenseRequestId: linkedRequest?.id,
      applicantId: emp.id,
      departmentId: emp.departmentId,
      legalEntityId: emp.legalEntityId,
      projectId: finalProjectId,
      budgetId: budget.id,
      expenseItemIds: createdItems.map((it) => it.id),
      totalAmount: draft.amount,
      approvedAmount: reimbursableAmount,
      employeeCoPayAmount,
      reimbursableAmount,
      coPayAccepted: coPayApplied,
      coPayNote: coPayApplied ? explanation.coPayBreakdownNote : undefined,
      advanceOffsetAmount: safeAdvanceOffset,
      netPayableAmount,
      riskLevel: computedRiskLevel,
      isAutoPassedCandidate: !needsException && !hasCriticalFraud && reimbursableAmount <= 15000,
      isOverBudget: !explanation.budgetOk,
      isOverStandard: !coPayApplied && explanation.outcome === 'C_OVER_STANDARD',
      isPartialReimbursement: coPayApplied || undefined,
      hasDuplicateInvoice: false,
      hasMissingMaterial: false,
      exceptionRequested: needsException,
      exceptionReason: draft.exceptionReason.trim() || undefined,
      fraudSignals,
      status: nextStatus,
      submittedAt: ts,
      policySnapshot: frozenSnapshot,
      expectedPayDate: '预计 2 个工作日内',
      auditLogs: [
        {
          id: `al-g-${nowNum}`,
          operatorId: emp.id,
          operatorName: emp.name,
          operatorRole: emp.title,
          action: coPayApplied
            ? '提交个人补差价极速报销'
            : needsException
            ? '提交超标准/事后例外报销'
            : '极简引导提交报销',
          reason: [
            `模式：${govProfile.shortLabel}`,
            needsException
              ? `例外说明：${draft.exceptionReason.trim()}（锁定制度快照 ${frozenSnapshot.snapshotId}）`
              : coPayApplied
              ? `已确认个人承担超标差额并豁免例外审批（锁定制度快照 ${frozenSnapshot.snapshotId}）`
              : `规则预检全部通过，${explanation.matchedCitations[0] ? `符合《${explanation.matchedCitations[0].policyName}》(${explanation.matchedCitations[0].version})` : '凭证齐全'}`,
            ...extraAuditNotes,
          ].join('；'),
          timestamp: ts,
        },
      ],
    };

    const newApprovals: Approval[] = [];
    if (needsException) {
      newApprovals.push({
        id: `apr-g-exc-${nowNum}`,
        targetType: 'exception_approval',
        targetId: reimbId,
        targetCode: reimbCode,
        targetTitle: draft.soePostHocException
          ? `【事后补单例外审批】${newReimb.title}`
          : `【超标例外审批】${newReimb.title}`,
        applicantId: emp.id,
        approverId: emp.managerId || 'emp-02',
        stepName: draft.soePostHocException ? '主管事后补单例外审批' : '主管超标例外审批',
        stepOrder: 1,
        status: 'pending',
        dueAt: '2026-11-27 18:00',
        createdAt: ts,
      });
    }

    const nextHandlerName = needsException
      ? explanation.estimatedApproverName
      : explanation.ruleOwnerName;
    const nextStepLabel = needsException
      ? `正在等待 ${nextHandlerName}（${explanation.estimatedApproverRole}）审批您的例外说明`
      : `已进入财务快捷审核，由 ${nextHandlerName} 核验后安排打款${
          safeAdvanceOffset > 0
            ? `（冲销借款 ¥${safeAdvanceOffset.toLocaleString()}，实付 ¥${netPayableAmount.toLocaleString()}）`
            : ''
        }`;

    setState((prev) => ({
      ...prev,
      businessEvents: newEvent
        ? [newEvent, ...prev.businessEvents]
        : prev.businessEvents.map((e) =>
            e.id === targetEvent.id ? { ...e, status: 'reimbursing', hasGeneratedExpenses: true } : e
          ),
      invoices: [...createdInvoices, ...prev.invoices],
      expenseItems: [...createdItems, ...prev.expenseItems],
      transactions: draft.sourceTransactionId
        ? prev.transactions.map((t) =>
            t.id === draft.sourceTransactionId
              ? {
                  ...t,
                  businessEventId: targetEvent.id,
                  expenseItemId: itemId1,
                  invoiceId: primaryInvoice?.id || t.invoiceId,
                  matchStatus: 'matched',
                }
              : t
          )
        : prev.transactions,
      reimbursements: [newReimb, ...prev.reimbursements],
      approvals: [...newApprovals, ...prev.approvals],
      notifications: [
        {
          id: `ntf-g-emp-${nowNum}`,
          title: `报销已提交：${newReimb.title}`,
          description: `金额 ¥${draft.amount.toLocaleString()}，${nextStepLabel}。`,
          targetPage: 'emp-home',
          targetRole: 'employee',
          createdAt: '刚刚',
          read: false,
          severity: 'info',
        },
        {
          id: `ntf-g-next-${nowNum}`,
          title: needsException ? `新例外审批：${reimbCode}` : `新员工报销待审核：${reimbCode}`,
          description: needsException
            ? `${emp.name} 提交 ¥${draft.amount.toLocaleString()} 例外报销（说明：${draft.exceptionReason.trim()}），请审批`
            : `${emp.name} 通过引导报销提交 ¥${draft.amount.toLocaleString()}${
                extraAuditNotes.length > 0 ? `（${extraAuditNotes.join('，')}）` : '（低风险直通候选）'
              }`,
          targetPage: needsException ? 'mgr-approvals' : 'fin-audit',
          targetRole: needsException ? 'manager' : 'finance',
          createdAt: '刚刚',
          read: false,
          severity: needsException ? 'urgent' : 'info',
        },
        ...prev.notifications,
      ],
      auditLogs: appendAudit(
        prev,
        '员工引导报销',
        needsException ? '提交超标准/事后例外报销' : '极简引导提交正常报销',
        reimbCode,
        `${emp.name} 提交「${newReimb.title}」¥${draft.amount.toLocaleString()}，关联事件 ${targetEvent.code}，已冻结制度快照 ${frozenSnapshot.snapshotId}${
          extraAuditNotes.length > 0 ? `（${extraAuditNotes.join('；')}）` : ''
        }`
      ),
    }));

    setPendingQuickClaim(null);
    pushToast('报销已提交', nextStepLabel, 'success');

    return {
      ok: true,
      reimbursement: newReimb,
      event: targetEvent,
      nextHandlerName,
      nextStepLabel,
      explanation,
    };
  };

  // Path E：制度未覆盖/冲突 -> 转交财务规则负责人确认（不猜测、不编造规则）
  const escalateUncoveredExpenseToRuleOwner: PlatformContextValue['escalateUncoveredExpenseToRuleOwner'] =
    (draft, explanation) => {
      const emp =
        state.employees.find((e) => e.id === state.currentUserId) ||
        state.employees.find((e) => e.role === 'employee') ||
        state.employees[0];
      const ts = nowStamp();
      const nowNum = Date.now();
      const ticketCode = `RULE-ESC-${String((state.ruleEscalations?.length || 0) + 1).padStart(3, '0')}`;
      const ticket: RuleEscalationTicket = {
        id: `esc-${nowNum}`,
        code: ticketCode,
        employeeId: emp.id,
        employeeName: emp.name,
        ruleOwnerId: explanation.ruleOwnerId,
        ruleOwnerName: explanation.ruleOwnerName,
        reasonType: draft.hasSimulatedRuleConflict ? 'rule_conflict' : 'uncovered_policy',
        title: draft.uncoveredTopicLabel || draft.plainTitle || '特殊费用规则确认',
        userDescription: draft.rawInput,
        amount: draft.amount,
        incurredDate: draft.incurredDate,
        city: draft.city,
        merchant: draft.merchant,
        conflictSummary: explanation.whyExplanation,
        status: 'pending_rule_owner',
        createdAt: ts,
      };

      const ruleApproval: Approval = {
        id: `apr-rule-${nowNum}`,
        targetType: 'rule_clarification',
        targetId: ticket.id,
        targetCode: ticket.code,
        targetTitle: `【制度未覆盖/规则确认】${ticket.title}（¥${ticket.amount.toLocaleString()}）`,
        applicantId: emp.id,
        approverId: explanation.ruleOwnerId,
        stepName: '财务规则负责人裁定',
        stepOrder: 1,
        status: 'pending',
        dueAt: '2026-11-27 18:00',
        createdAt: ts,
      };

      setState((prev) => ({
        ...prev,
        ruleEscalations: [ticket, ...(prev.ruleEscalations || [])],
        approvals: [ruleApproval, ...prev.approvals],
        notifications: [
          {
            id: `ntf-esc-emp-${nowNum}`,
            title: `已转交财务规则负责人：${ticket.title}`,
            description: `已发送给 ${explanation.ruleOwnerName} 确认（单号 ${ticketCode}），确认结果将第一时间通知您。`,
            targetPage: 'emp-messages',
            targetRole: 'employee',
            createdAt: '刚刚',
            read: false,
            severity: 'info',
          },
          {
            id: `ntf-esc-fin-${nowNum}`,
            title: `员工咨询未覆盖制度费用：${ticketCode}`,
            description: `${emp.name} 提交「${ticket.title}」（¥${ticket.amount.toLocaleString()}），现行制度未覆盖，请财务规则负责人明确口径。`,
            targetPage: 'fin-rules',
            targetRole: 'finance',
            createdAt: '刚刚',
            read: false,
            severity: 'urgent',
          },
          ...prev.notifications,
        ],
        auditLogs: appendAudit(
          prev,
          '规则裁定升级',
          '制度未覆盖费用转交财务规则负责人',
          ticketCode,
          `${emp.name} 发起「${ticket.title}」¥${ticket.amount.toLocaleString()} 规则确认，系统未自行猜测，已派单给 ${explanation.ruleOwnerName}`
        ),
      }));

      setPendingQuickClaim(null);
      pushToast(
        `已转交 ${explanation.ruleOwnerName} 确认`,
        `单号 ${ticketCode}，确认后会在“我的消息”与首页进度中第一时间提醒您`,
        'info'
      );
      return ticket;
    };

  const resolveRuleEscalation: PlatformContextValue['resolveRuleEscalation'] = (
    ticketId,
    decision,
    reply
  ) => {
    const ticket = (state.ruleEscalations || []).find((t) => t.id === ticketId);
    if (!ticket) return;
    const ts = nowStamp();
    setState((prev) => ({
      ...prev,
      ruleEscalations: (prev.ruleEscalations || []).map((t) =>
        t.id === ticketId
          ? { ...t, status: decision, ownerReply: reply, resolvedAt: ts }
          : t
      ),
      approvals: prev.approvals.map((a) =>
        a.targetId === ticketId
          ? {
              ...a,
              status: decision === 'resolved_allow' ? 'approved' : 'rejected',
              decidedAt: ts,
              comment: reply,
            }
          : a
      ),
      notifications: [
        {
          id: `ntf-esc-res-${Date.now()}`,
          title: `财务规则确认有新答复：${ticket.title}`,
          description: `${ticket.ruleOwnerName}已答复：${reply}`,
          targetPage: 'emp-messages',
          targetRole: 'employee',
          createdAt: '刚刚',
          read: false,
          severity: 'info',
        },
        ...prev.notifications,
      ],
      auditLogs: appendAudit(
        prev,
        '规则裁定升级',
        decision === 'resolved_allow' ? '财务规则负责人裁定允许报销' : '财务规则负责人裁定不可报销',
        ticket.code,
        reply
      ),
    }));
    pushToast('规则确认已答复', `已通知员工 ${ticket.employeeName}`, 'success');
  };

  return (
    <PlatformContext.Provider
      value={{
        state,
        sessionRevision,
        activePocConfig,
        toasts,
        traceBusinessEventId,
        openTraceModal: (id) => setTraceBusinessEventId(id),
        closeTraceModal: () => setTraceBusinessEventId(null),
        focusedPolicyId,
        openRuleEditor: (policyId) => {
          setFocusedPolicyId(policyId);
          setActivePage('fin-rules');
        },
        clearFocusedPolicyId: () => setFocusedPolicyId(null),
        pushToast,
        dismissToast,
        isAuthenticated,
        login,
        loginAsRole,
        logout,
        switchRole,
        setActivePage,
        setEmployeeUiMode,
        setEnterpriseGovernanceMode,
        markNotificationRead,
        resetDemoData,
        loadDemoScenario,
        resetActiveScenario,
        applyPocConfig,
        submitExpenseRequestFromPlan,
        cancelExpenseRequest,
        simulateTripExpenses,
        uploadSimulatedInvoice,
        attachMatchedSimulatedInvoice,
        linkUnmatchedTransaction,
        createReimbursementDraftFromEvent,
        updateExpenseItem,
        splitExpenseItemByInvoice,
        submitReimbursement,
        withdrawReimbursement,
        decideFinanceAudit,
        batchApproveLowRisk,
        batchDecideFinanceAudit,
        adjustItemCategoryInAudit,
        savePolicy,
        togglePolicyStatus,
        deletePolicy,
        importPolicyDrafts,
        createBudget,
        adjustBudget,
        releaseBudgetStatus,
        releaseRemainingReservation,
        decideApproval,
        batchApproveManagerReimbursements,
        createAccountingVoucher,
        initiateOrAdvancePayment,
        simulatePaymentFailure,
        retryFailedPayment,
        batchPayPending,
        toggleCategoryStatus,
        submitHospitalityRequest,
        submitSoftwareSubscription,
        submitQuickDailyExpense,
        createEmployeeAdvance,
        refundEmployeeAdvance,
        batchImportSimulatedInvoices,
        resolveInvoiceAnomaly,
        setInvoiceTaxStatus,
        triggerIntegrationSync,
        resolveIntegrationConflict,
        toggleIntegrationPause,
        togglePaymentInstrumentStatus,
        simulateCorporateCardSpend,
        confirmOrMatchCardTransaction,
        attachInvoiceToCardTransaction,
        submitCardExceptionApproval,
        postCorporateCardAccounting,
        refundCorporateCardTransaction,
        voidCorporateCardTransaction,
        createSupplier,
        submitProcurementRequest,
        createPurchaseContract,
        terminatePurchaseContract,
        registerApFromContract,
        confirmApAndBookAccrual,
        initiateSupplierPayment,
        advanceSupplierPayment,
        simulateSupplierPaymentFailure,
        retrySupplierPayment,
        recordSupplierCreditOrRefund,
        createSaasSubscription,
        createInitialSaasPayment,
        submitSaasRenewal,
        adjustSaasSeats,
        cancelSaasSubscription,
        terminateSaasEarly,
        recordSaasRefundAdjustment,
        toggleSaasAutoRenew,
        postSaasAmortizationVoucher,
        pendingQuickClaim,
        startGuidedClaim,
        clearPendingQuickClaim,
        submitGuidedEmployeeClaim,
        escalateUncoveredExpenseToRuleOwner,
        resolveRuleEscalation,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
};

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
