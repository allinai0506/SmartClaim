import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookTemplate,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileUp,
  FlaskConical,
  GitCompareArrows,
  History,
  Loader2,
  Lock,
  Plus,
  Power,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { PageHeader, StatusLabel, formatCNY } from '../../components/ui/CommonUI';
import {
  POLICY_TEMPLATES,
  ParsedPolicyImportCandidate,
  SAMPLE_POLICY_IMPORT_DOCS,
  parsePolicyDocumentToDrafts,
} from '../../data/v11Data';
import {
  CONFLICT_STRATEGY_LABELS,
  SCOPE_LEVEL_LABELS,
  checkReimbursementCompliance,
  deriveConflictStrategy,
  derivePolicyScopeLevel,
  evaluatePoliciesForContext,
  sortPoliciesByEffectivePriority,
} from '../../engines/ruleEngine';
import { AiExecutionSource, parsePolicyDocWithFallback } from '../../services/aiClient';
import { usePlatform } from '../../store/PlatformContext';
import {
  ConditionField,
  ConditionOperator,
  ExpensePolicy,
  JobLevel,
  PlatformState,
  PolicyCategoryType,
  PolicyConflictStrategy,
  PolicyScopeLevel,
} from '../../types/domain';

const POLICY_TYPE_LABELS: Record<PolicyCategoryType, string> = {
  accommodation_standard: '住宿标准',
  transport_standard: '交通标准',
  travel_standard: '差旅标准',
  hospitality_standard: '招待费用标准',
  meal_standard: '餐饮标准',
  dept_permission: '部门费用权限',
  level_standard: '职级费用标准',
  category_rule: '费用类别规则',
  budget_control: '预算控制规则',
  over_limit_approval: '超标审批规则',
  corporate_card_rule: '企业卡消费规则',
  merchant_restriction: '商户类目禁用规则',
  card_single_limit: '企业卡单笔限额',
  card_period_limit: '企业卡周期限额',
  supplier_payment_rule: '供应商付款审核规则',
  contract_payment_rule: '采购合同付款条件',
  saas_renewal_rule: 'SaaS 订阅续费规则',
  personal_expense_ban: '非因公个人消费红线',
};

const FIELD_LABELS: Record<ConditionField, string> = {
  legalEntityId: '法人主体',
  city: '出差城市',
  cityTier: '城市等级',
  jobLevel: '人员职级',
  categoryId: '费用类型',
  departmentId: '所属部门',
  unitAmount: '单位金额',
  totalAmount: '整单金额',
  overBudget: '是否超预算',
  spendMode: '支出模式',
  paymentInstrumentType: '支付工具类型',
  merchantCategory: '商户类目(MCC)',
  isPersonalExpense: '是否非因公个人消费',
};

const OP_LABELS: Record<ConditionOperator, string> = {
  equals: '等于',
  in: '属于任一项',
  gt: '大于',
  gte: '大于等于',
  lte: '小于等于',
};

const FIELD_ALLOWED_OPS: Record<ConditionField, ConditionOperator[]> = {
  legalEntityId: ['equals', 'in'],
  departmentId: ['equals', 'in'],
  categoryId: ['equals', 'in'],
  jobLevel: ['equals', 'in'],
  city: ['equals', 'in'],
  cityTier: ['equals', 'in'],
  overBudget: ['equals'],
  unitAmount: ['gt', 'gte', 'lte', 'equals'],
  totalAmount: ['gt', 'gte', 'lte', 'equals'],
  spendMode: ['equals', 'in'],
  paymentInstrumentType: ['equals', 'in'],
  merchantCategory: ['equals', 'in'],
  isPersonalExpense: ['equals'],
};

const ACTION_LABELS: Record<ExpensePolicy['action'], string> = {
  require_exception: '进入例外审批',
  warn: '仅风险提示',
  block: '硬阻断拦截',
  require_attachment: '要求补传凭证',
  auto_pass: '允许自动通过',
};

const JOB_LEVEL_OPTIONS: { value: JobLevel; label: string }[] = [
  { value: 'P5', label: 'P5 专员' },
  { value: 'P6', label: 'P6 高级专员' },
  { value: 'M1', label: 'M1 经理' },
  { value: 'M2', label: 'M2 高级经理' },
  { value: 'M3', label: 'M3 总监' },
  { value: 'VP', label: 'VP 副总裁' },
];

const CITY_PRESETS = ['北京', '上海', '广州', '深圳', '杭州', '成都', '南京', '苏州', '合肥'];
const CITY_TIER_OPTIONS = ['一线城市', '新一线城市', '二线及以下'];

function getFieldValueOptions(
  field: ConditionField,
  state: PlatformState,
  currentValue?: string
): { value: string; label: string }[] | null {
  if (field === 'legalEntityId') {
    return state.organizations
      .filter((o) => o.type === 'legal_entity')
      .map((o) => ({ value: o.id, label: o.name }));
  }
  if (field === 'departmentId') {
    return state.organizations
      .filter((o) => o.type === 'department')
      .map((o) => ({ value: o.id, label: o.name }));
  }
  if (field === 'categoryId') {
    return state.categories.map((c) => ({ value: c.id, label: c.name }));
  }
  if (field === 'jobLevel') {
    return JOB_LEVEL_OPTIONS;
  }
  if (field === 'cityTier') {
    return CITY_TIER_OPTIONS.map((t) => ({ value: t, label: t }));
  }
  if (field === 'city') {
    const extras = (currentValue || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && !CITY_PRESETS.includes(s));
    return [...CITY_PRESETS, ...extras].map((c) => ({ value: c, label: c }));
  }
  if (field === 'overBudget') {
    return [
      { value: 'true', label: '是（超出可用预算）' },
      { value: 'false', label: '否（预算内）' },
    ];
  }
  if (field === 'spendMode') {
    return [
      { value: 'personal_reimbursement', label: '员工垫付报销' },
      { value: 'corporate_card', label: '企业卡/账户直付' },
      { value: 'supplier_ap', label: '供应商对公应付' },
      { value: 'saas_subscription', label: 'SaaS 持续订阅' },
      { value: 'advance_prepay', label: '借款/备用金' },
    ];
  }
  if (field === 'paymentInstrumentType') {
    return [
      { value: 'corporate_credit_card', label: '企业信用卡' },
      { value: 'virtual_card', label: '企业虚拟卡' },
      { value: 'corporate_pay_account', label: '企业支付账户' },
      { value: 'business_card', label: '员工公务卡' },
      { value: 'prepaid_account', label: '企业预付款账户' },
    ];
  }
  if (field === 'merchantCategory') {
    return [
      { value: '高风险娱乐/夜总会', label: '高风险娱乐/夜总会' },
      { value: '珠宝奢侈品', label: '珠宝奢侈品' },
      { value: '个人提现/赌博', label: '个人提现/赌博' },
      { value: '差旅住宿', label: '差旅住宿' },
      { value: '云服务与SaaS', label: '云服务与SaaS' },
    ];
  }
  return null;
}

function getDefaultValueForField(field: ConditionField, state: PlatformState): string {
  const opts = getFieldValueOptions(field, state);
  if (opts && opts.length > 0) return opts[0].value;
  return '500';
}

function formatConditionChinese(
  cond: ExpensePolicy['conditions'][number],
  state: PlatformState
): string {
  const fieldLabel = FIELD_LABELS[cond.field];
  if (cond.field === 'overBudget') {
    return cond.value === 'true' ? '超出当前可用预算' : '未超出可用预算';
  }
  if (cond.field === 'unitAmount' || cond.field === 'totalAmount') {
    const num = Number(cond.value);
    const valTxt = Number.isFinite(num) ? `¥${num.toLocaleString()}` : cond.value;
    return `${fieldLabel}${OP_LABELS[cond.operator]} ${valTxt}`;
  }
  const opts = getFieldValueOptions(cond.field, state, cond.value) || [];
  const labelMap = new Map(opts.map((o) => [o.value, o.label]));
  if (cond.operator === 'in') {
    const parts = cond.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((v) => labelMap.get(v) || v);
    return `${fieldLabel}属于「${parts.join(' / ') || '未选择'}」`;
  }
  return `${fieldLabel}为「${labelMap.get(cond.value) || cond.value || '未选择'}」`;
}

function formatPolicyPlainChinese(policy: ExpensePolicy, state: PlatformState): string {
  const joiner = policy.logicOperator === 'AND' ? '、且' : '，或';
  const condText =
    policy.conditions.length > 0
      ? policy.conditions.map((c) => formatConditionChinese(c, state)).join(joiner)
      : '适用于所有符合分类的费用单据';
  const thresholdText =
    policy.limitAmount !== undefined
      ? `控制上限为 ≤ ¥${policy.limitAmount.toLocaleString()}/${policy.limitUnit || '单'}`
      : '执行必检合规校验';
  const actionText = ACTION_LABELS[policy.action];
  const dateText = policy.expiryDate
    ? `有效期 ${policy.effectiveDate} 至 ${policy.expiryDate}`
    : `自 ${policy.effectiveDate} 起长期生效`;
  const conflictText = CONFLICT_STRATEGY_LABELS[deriveConflictStrategy(policy)];
  return `当${policy.logicOperator === 'AND' ? '同时满足' : '满足任一条件'}：${condText} 时，${thresholdText}；超标或违规时「${actionText}」。${dateText}（${SCOPE_LEVEL_LABELS[derivePolicyScopeLevel(policy)]} · 优先级 P${policy.priority} · ${conflictText}）。`;
}

type ComplianceVerdict = 'auto_pass' | 'exception' | 'blocked';

const VERDICT_META: Record<
  ComplianceVerdict,
  { label: string; tone: 'success' | 'warning' | 'danger'; rank: number }
> = {
  auto_pass: { label: '校验通过', tone: 'success', rank: 0 },
  exception: { label: '需例外审批', tone: 'warning', rank: 1 },
  blocked: { label: '硬阻断拦截', tone: 'danger', rank: 2 },
};

function classifyVerdict(report: { isBlocked: boolean; requiresExceptionApproval: boolean }): ComplianceVerdict {
  if (report.isBlocked) return 'blocked';
  if (report.requiresExceptionApproval) return 'exception';
  return 'auto_pass';
}

function bumpVersion(ver: string): string {
  const m = ver.match(/^v(\d+)\.(\d+)$/);
  if (!m) return 'v1.1';
  return `v${m[1]}.${Number(m[2]) + 1}`;
}

export const RulesCenterPage: React.FC = () => {
  const {
    state,
    savePolicy,
    togglePolicyStatus,
    deletePolicy,
    importPolicyDrafts,
    focusedPolicyId,
    clearFocusedPolicyId,
    resolveRuleEscalation,
  } = usePlatform();

  const [filterType, setFilterType] = useState<string>('all');
  const [selectedPolicyId, setSelectedPolicyId] = useState<string>(state.policies[0]?.id || '');
  const [isCreating, setIsCreating] = useState(false);
  const [editingDraftRevision, setEditingDraftRevision] = useState(false);
  const [draft, setDraft] = useState<ExpensePolicy>(() => ({ ...state.policies[0] }));
  const [changeSummary, setChangeSummary] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [sandboxTab, setSandboxTab] = useState<'single' | 'batch'>('single');
  const [sandboxMode, setSandboxMode] = useState<'published' | 'draft_preview'>('draft_preview');
  const [showPublishDiffModal, setShowPublishDiffModal] = useState(false);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importDocTitle, setImportDocTitle] = useState(SAMPLE_POLICY_IMPORT_DOCS[0].title);
  const [importRawText, setImportRawText] = useState(SAMPLE_POLICY_IMPORT_DOCS[0].content);
  const [parsedCandidates, setParsedCandidates] = useState<ParsedPolicyImportCandidate[]>(() =>
    parsePolicyDocumentToDrafts(SAMPLE_POLICY_IMPORT_DOCS[0].content, state.policies)
  );
  const [isParsingPolicy, setIsParsingPolicy] = useState(false);
  const [policyAiStatus, setPolicyAiStatus] = useState<{
    source: AiExecutionSource;
    notice?: string;
  } | null>(null);

  const handleParsePolicyText = async (rawText: string) => {
    if (!rawText.trim() || isParsingPolicy) return;
    setIsParsingPolicy(true);
    try {
      const res = await parsePolicyDocWithFallback(rawText, state.policies);
      setParsedCandidates(res.candidates);
      setPolicyAiStatus({ source: res.source, notice: res.notice });
    } finally {
      setIsParsingPolicy(false);
    }
  };

  // 规则测试沙箱状态（默认预填“北京 + M1 经理 + 住宿 + 2晚 ¥1,360”，一键验证法人/集团优先级覆盖与草稿隔离）
  const [simLegalEntityId, setSimLegalEntityId] = useState('le-sh');
  const [simEvalDate, setSimEvalDate] = useState('2026-11-25');
  const [simCity, setSimCity] = useState('北京');
  const [simLevel, setSimLevel] = useState<JobLevel>('M1');
  const [simCategoryId, setSimCategoryId] = useState('cat-hotel');
  const [simDeptId, setSimDeptId] = useState('dept-sales');
  const [simAmount, setSimAmount] = useState<number>(1360);
  const [simQty, setSimQty] = useState<number>(2);
  const [simOverBudget, setSimOverBudget] = useState(false);
  const [simHasInvoice, setSimHasInvoice] = useState(true);
  const [simHasGuestList, setSimHasGuestList] = useState(true);
  const [simDuplicate, setSimDuplicate] = useState(false);

  const selectedLivePolicy = useMemo(
    () => state.policies.find((p) => p.id === selectedPolicyId),
    [state.policies, selectedPolicyId]
  );

  // 支持从「费用标准管理」矩阵单元格点击直达指定规则
  useEffect(() => {
    if (!focusedPolicyId) return;
    const target = state.policies.find((p) => p.id === focusedPolicyId);
    if (target) {
      setFilterType('all');
      setIsCreating(false);
      setSelectedPolicyId(target.id);
      if (target.draftRevision) {
        setEditingDraftRevision(true);
        setDraft({
          ...JSON.parse(JSON.stringify(target.draftRevision)),
          history: target.history,
        });
      } else {
        setEditingDraftRevision(false);
        setDraft(JSON.parse(JSON.stringify(target)));
      }
      setChangeSummary('');
    }
    clearFocusedPolicyId();
  }, [focusedPolicyId, state.policies, clearFocusedPolicyId]);

  const filteredPolicies = useMemo(
    () =>
      sortPoliciesByEffectivePriority(
        state.policies.filter((p) => (filterType === 'all' ? true : p.policyType === filterType))
      ),
    [state.policies, filterType]
  );

  const handleSelectPolicy = (p: ExpensePolicy) => {
    setIsCreating(false);
    setSelectedPolicyId(p.id);
    if (p.draftRevision) {
      setEditingDraftRevision(true);
      setDraft({
        ...JSON.parse(JSON.stringify(p.draftRevision)),
        history: p.history,
      });
    } else {
      setEditingDraftRevision(false);
      setDraft(JSON.parse(JSON.stringify(p)));
    }
    setChangeSummary('');
  };

  const handleSwitchDraftView = (mode: 'draft_revision' | 'published') => {
    if (!selectedLivePolicy) return;
    if (mode === 'draft_revision' && selectedLivePolicy.draftRevision) {
      setEditingDraftRevision(true);
      setDraft({
        ...JSON.parse(JSON.stringify(selectedLivePolicy.draftRevision)),
        history: selectedLivePolicy.history,
      });
    } else {
      setEditingDraftRevision(false);
      setDraft(JSON.parse(JSON.stringify(selectedLivePolicy)));
    }
  };

  const handleCreateNew = () => {
    setIsCreating(true);
    setEditingDraftRevision(false);
    setSelectedPolicyId('');
    const newPol: ExpensePolicy = {
      id: `pol-${Date.now()}`,
      code: `RULE-CUSTOM-${String(state.policies.length + 1).padStart(2, '0')}`,
      name: '新一线城市出差住宿标准',
      policyType: 'accommodation_standard',
      scopeLevel: 'group',
      conflictStrategy: 'override_by_priority',
      description: '适用于杭州、成都、南京等新一线城市出差住宿控制标准',
      logicOperator: 'AND',
      conditions: [
        { id: `c-${Date.now()}-1`, field: 'cityTier', operator: 'equals', value: '新一线城市' },
        { id: `c-${Date.now()}-2`, field: 'categoryId', operator: 'equals', value: 'cat-hotel' },
      ],
      limitAmount: 480,
      limitUnit: '晚',
      action: 'require_exception',
      actionDescription: '超过 480 元/晚，进入例外审批',
      priority: state.policies.length + 1,
      effectiveDate: '2026-12-01',
      version: 'v1.0',
      status: 'draft',
      history: [],
    };
    setDraft(newPol);
    setChangeSummary('新建新一线城市住宿控标规则（默认草稿，可先在沙箱试算）');
  };

  const handleAddCondition = () => {
    setDraft((prev) => ({
      ...prev,
      conditions: [
        ...prev.conditions,
        { id: `c-${Date.now()}`, field: 'city', operator: 'equals', value: '上海' },
      ],
    }));
  };

  const handleUpdateCondition = (
    idx: number,
    patch: Partial<ExpensePolicy['conditions'][number]>
  ) => {
    setDraft((prev) => ({
      ...prev,
      conditions: prev.conditions.map((c, i) => (i === idx ? { ...c, ...patch } : c)),
    }));
  };

  const handleRemoveCondition = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      conditions: prev.conditions.filter((_, i) => i !== idx),
    }));
  };

  const handleChangeConditionField = (idx: number, nextField: ConditionField) => {
    const allowedOps = FIELD_ALLOWED_OPS[nextField];
    setDraft((prev) => ({
      ...prev,
      conditions: prev.conditions.map((c, i) => {
        if (i !== idx) return c;
        const nextOp = allowedOps.includes(c.operator) ? c.operator : allowedOps[0];
        return {
          ...c,
          field: nextField,
          operator: nextOp,
          value: getDefaultValueForField(nextField, state),
        };
      }),
    }));
  };

  const handleChangeConditionOperator = (idx: number, nextOp: ConditionOperator) => {
    setDraft((prev) => ({
      ...prev,
      conditions: prev.conditions.map((c, i) => {
        if (i !== idx) return c;
        let nextVal = c.value;
        if (nextOp === 'equals' && c.value.includes(',')) {
          nextVal = c.value.split(',')[0].trim();
        }
        return { ...c, operator: nextOp, value: nextVal };
      }),
    }));
  };

  const handleToggleMultiSelectValue = (idx: number, optionValue: string) => {
    setDraft((prev) => ({
      ...prev,
      conditions: prev.conditions.map((c, i) => {
        if (i !== idx) return c;
        const current = c.value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const exists = current.includes(optionValue);
        const updated = exists
          ? current.length > 1
            ? current.filter((v) => v !== optionValue)
            : current
          : [...current, optionValue];
        return { ...c, value: updated.join(',') };
      }),
    }));
  };

  const handleSave = (publishStatus: 'active' | 'draft' = 'active') => {
    const isDraftOfLive =
      !isCreating && selectedLivePolicy?.status === 'active' && publishStatus === 'draft';
    const isFirstPublishFromDraft =
      !isCreating && selectedLivePolicy?.status === 'draft' && publishStatus === 'active';
    const nextPolicy: ExpensePolicy = {
      ...draft,
      status: publishStatus,
      version:
        isCreating || isDraftOfLive
          ? draft.version
          : publishStatus === 'active'
          ? isFirstPublishFromDraft
            ? 'v1.0'
            : bumpVersion(selectedLivePolicy?.version || draft.version)
          : draft.version,
    };
    savePolicy(
      nextPolicy,
      isCreating,
      changeSummary ||
        (publishStatus === 'draft'
          ? '暂存规则草稿（仅在沙箱试算，不影响线上）'
          : '修订规则阈值与适用条件并发布新版本')
    );
    setDraft(nextPolicy);
    setSelectedPolicyId(nextPolicy.id);
    setIsCreating(false);
    setEditingDraftRevision(isDraftOfLive);
    setChangeSummary('');
    setShowPublishDiffModal(false);
  };

  // 实时沙箱计算：published 模式严格仅评估线上生效规则（完全隔离草稿与 draftRevision）；draft_preview 模式才纳入当前编辑中草稿
  const candidatePolicies = useMemo(() => {
    const draftAsActive: ExpensePolicy = { ...draft, status: 'active' };
    if (isCreating) return [draftAsActive, ...state.policies];
    return state.policies.map((p) => (p.id === draft.id ? draftAsActive : p));
  }, [state.policies, draft, isCreating]);

  const effectivePoliciesForSim = useMemo(() => {
    if (sandboxMode === 'published') return state.policies;
    return candidatePolicies;
  }, [sandboxMode, state.policies, candidatePolicies]);

  const simResult = useMemo(() => {
    const unitMap: Record<string, string> = {
      'cat-hotel': '晚',
      'cat-flight': '次',
      'cat-local-trans': '天',
      'cat-meal': '天',
      'cat-hospitality': '人',
    };
    return evaluatePoliciesForContext(effectivePoliciesForSim, {
      legalEntityId: simLegalEntityId,
      evaluationDate: simEvalDate,
      city: simCity,
      jobLevel: simLevel,
      categoryId: simCategoryId,
      departmentId: simDeptId,
      totalAmount: simAmount,
      quantity: Math.max(1, simQty),
      unitLabel: unitMap[simCategoryId] || '单',
      overBudget: simOverBudget,
      hasInvoice: simHasInvoice,
      hasGuestList: simHasGuestList,
      isDuplicateInvoice: simDuplicate,
      duplicateOfInvoiceNo: simDuplicate ? '40192837' : undefined,
    });
  }, [
    effectivePoliciesForSim,
    simLegalEntityId,
    simEvalDate,
    simCity,
    simLevel,
    simCategoryId,
    simDeptId,
    simAmount,
    simQty,
    simOverBudget,
    simHasInvoice,
    simHasGuestList,
    simDuplicate,
  ]);

  // 真实单据批量回测（Impact Preview）：以线上规则为基线，对照引入当前编辑草稿后的全量历史/在途报销单判定变动
  const batchImpact = useMemo(() => {
    const sampleReimbs = state.reimbursements.filter((r) => r.status !== 'withdrawn');
    let snapshotLockedCount = 0;
    let stricterCount = 0;
    let relaxedCount = 0;

    const impactedRows: {
      reimbursementId: string;
      code: string;
      title: string;
      employeeName: string;
      totalAmount: number;
      status: string;
      isSnapshotProtected: boolean;
      beforeVerdict: ComplianceVerdict;
      afterVerdict: ComplianceVerdict;
      direction: 'stricter' | 'relaxed' | 'detail_changed';
      addedIssues: string[];
      resolvedIssues: string[];
    }[] = [];

    for (const r of sampleReimbs) {
      const emp = state.employees.find((e) => e.id === r.applicantId);
      if (!emp) continue;
      const items = state.expenseItems.filter((i) => r.expenseItemIds.includes(i.id));
      const budget = state.budgets.find((b) => b.departmentId === r.departmentId);
      const req = state.expenseRequests.find((q) => q.businessEventId === r.businessEventId);
      const resv = req
        ? state.budgetReservations.find((br) => br.expenseRequestId === req.id)
        : undefined;
      const remainingResv = resv
        ? Math.max(0, resv.reservedAmount - resv.settledAmount - resv.releasedAmount)
        : 0;

      const isSnapshotProtected = Boolean(r.policySnapshot && r.status !== 'draft');
      if (isSnapshotProtected) snapshotLockedCount += 1;

      const baseline = checkReimbursementCompliance({
        items,
        employee: emp,
        budget,
        requestReservedAmount: remainingResv,
        policies: state.policies,
        categories: state.categories,
        invoices: state.invoices,
        reimbursement: r,
        forceLatestPolicies: true,
      });

      const candidate = checkReimbursementCompliance({
        items,
        employee: emp,
        budget,
        requestReservedAmount: remainingResv,
        policies: candidatePolicies,
        categories: state.categories,
        invoices: state.invoices,
        reimbursement: r,
        forceLatestPolicies: true,
      });

      const beforeVerdict = classifyVerdict(baseline);
      const afterVerdict = classifyVerdict(candidate);

      const baseKeys = new Set(baseline.issues.map((i) => `${i.policyCode}:${i.message}`));
      const candKeys = new Set(candidate.issues.map((i) => `${i.policyCode}:${i.message}`));
      const addedIssues = candidate.issues
        .filter((i) => !baseKeys.has(`${i.policyCode}:${i.message}`))
        .map((i) => i.message);
      const resolvedIssues = baseline.issues
        .filter((i) => !candKeys.has(`${i.policyCode}:${i.message}`))
        .map((i) => i.message);

      if (
        beforeVerdict !== afterVerdict ||
        addedIssues.length > 0 ||
        resolvedIssues.length > 0
      ) {
        const beforeRank = VERDICT_META[beforeVerdict].rank;
        const afterRank = VERDICT_META[afterVerdict].rank;
        const direction: 'stricter' | 'relaxed' | 'detail_changed' =
          afterRank > beforeRank || (afterRank === beforeRank && addedIssues.length > resolvedIssues.length)
            ? 'stricter'
            : afterRank < beforeRank || (afterRank === beforeRank && resolvedIssues.length > addedIssues.length)
            ? 'relaxed'
            : 'detail_changed';
        if (direction === 'stricter') stricterCount += 1;
        if (direction === 'relaxed') relaxedCount += 1;
        impactedRows.push({
          reimbursementId: r.id,
          code: r.code,
          title: r.title,
          employeeName: emp.name,
          totalAmount: r.totalAmount,
          status: r.status,
          isSnapshotProtected,
          beforeVerdict,
          afterVerdict,
          direction,
          addedIssues,
          resolvedIssues,
        });
      }
    }

    return {
      totalScanned: sampleReimbs.length,
      snapshotLockedCount,
      stricterCount,
      relaxedCount,
      impactedRows,
    };
  }, [state, candidatePolicies]);

  // 发布前 Diff 对照行（对比线上正式版本 vs 待发布草稿）
  const publishDiffRows = useMemo(() => {
    const base = isCreating ? undefined : selectedLivePolicy;
    const rows: { field: string; before: string; after: string }[] = [];

    const fmtLimit = (p?: ExpensePolicy) =>
      p?.limitAmount !== undefined ? `≤ ¥${p.limitAmount.toLocaleString()}/${p.limitUnit || '单'}` : '无金额限额';
    const fmtConds = (p?: ExpensePolicy) =>
      p
        ? (p.logicOperator === 'AND' ? '且：' : '或：') +
          p.conditions.map((c) => formatConditionChinese(c, state)).join('；')
        : '—';

    if (!base) {
      rows.push(
        { field: '规则名称', before: '（新建规则）', after: draft.name },
        { field: '适用范围与优先级', before: '—', after: `${SCOPE_LEVEL_LABELS[derivePolicyScopeLevel(draft)]} · P${draft.priority}` },
        { field: '生效周期', before: '—', after: draft.expiryDate ? `${draft.effectiveDate} ~ ${draft.expiryDate}` : `${draft.effectiveDate} 起长期` },
        { field: '控制标准与动作', before: '—', after: `${fmtLimit(draft)} · ${ACTION_LABELS[draft.action]}` },
        { field: '适用条件', before: '—', after: fmtConds(draft) }
      );
      return rows;
    }

    if (base.name !== draft.name) {
      rows.push({ field: '规则名称', before: base.name, after: draft.name });
    }
    if (base.policyType !== draft.policyType) {
      rows.push({
        field: '制度分类',
        before: POLICY_TYPE_LABELS[base.policyType],
        after: POLICY_TYPE_LABELS[draft.policyType],
      });
    }
    if (derivePolicyScopeLevel(base) !== derivePolicyScopeLevel(draft)) {
      rows.push({
        field: '适用范围层级',
        before: SCOPE_LEVEL_LABELS[derivePolicyScopeLevel(base)],
        after: SCOPE_LEVEL_LABELS[derivePolicyScopeLevel(draft)],
      });
    }
    if (deriveConflictStrategy(base) !== deriveConflictStrategy(draft)) {
      rows.push({
        field: '冲突裁决策略',
        before: CONFLICT_STRATEGY_LABELS[deriveConflictStrategy(base)],
        after: CONFLICT_STRATEGY_LABELS[deriveConflictStrategy(draft)],
      });
    }
    if (base.priority !== draft.priority) {
      rows.push({ field: '优先级', before: `P${base.priority}`, after: `P${draft.priority}` });
    }
    if (base.effectiveDate !== draft.effectiveDate || (base.expiryDate || '') !== (draft.expiryDate || '')) {
      rows.push({
        field: '生效周期',
        before: base.expiryDate ? `${base.effectiveDate} ~ ${base.expiryDate}` : `${base.effectiveDate} 起`,
        after: draft.expiryDate ? `${draft.effectiveDate} ~ ${draft.expiryDate}` : `${draft.effectiveDate} 起`,
      });
    }
    if (base.limitAmount !== draft.limitAmount || base.limitUnit !== draft.limitUnit) {
      rows.push({ field: '控制限额', before: fmtLimit(base), after: fmtLimit(draft) });
    }
    if (base.action !== draft.action) {
      rows.push({
        field: '超标执行动作',
        before: ACTION_LABELS[base.action],
        after: ACTION_LABELS[draft.action],
      });
    }
    const baseCondStr = fmtConds(base);
    const draftCondStr = fmtConds(draft);
    if (baseCondStr !== draftCondStr) {
      rows.push({ field: '适用条件（IF）', before: baseCondStr, after: draftCondStr });
    }
    if (base.status === 'draft') {
      rows.push({ field: '发布状态', before: '草稿（仅沙箱）', after: '正式生效（生产启用）' });
    }
    return rows;
  }, [isCreating, selectedLivePolicy, draft, state]);

  const plainClausePreview = useMemo(() => formatPolicyPlainChinese(draft, state), [draft, state]);
  const nextPublishVersion = isCreating
    ? draft.version
    : selectedLivePolicy?.status === 'draft'
    ? 'v1.0'
    : bumpVersion(selectedLivePolicy?.version || draft.version);

  const legalEntities = state.organizations.filter((o) => o.type === 'legal_entity');

  return (
    <div className="space-y-5">
      <PageHeader
        title="费用规则中心"
        subtitle="企业级版本化费用制度引擎：支持 5 大制度模板、AI 制度文档提取（严格进草稿待确认）、7 级范围优先级裁决与发布前影响分析。"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowTemplatesModal(true)}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <BookTemplate className="w-3.5 h-3.5 text-blue-600" />
              <span>制度模板库 ({POLICY_TEMPLATES.length})</span>
            </button>
            <button
              onClick={() => {
                setShowImportModal(true);
                void handleParsePolicyText(importRawText);
              }}
              className="px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>AI 导入制度文档</span>
            </button>
            <button
              onClick={handleCreateNew}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新建费用规则</span>
            </button>
          </div>
        }
      />

      {/* 规则治理核心机制一览 */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-lg p-3.5 text-xs">
        <div>
          <div className="font-semibold text-slate-900">1. 7 级范围与优先级排序</div>
          <div className="text-slate-500 mt-0.5">
            P值升序优先；同P值按 特殊授权 &gt; 项目 &gt; 部门 &gt; 法人 &gt; 地域 &gt; 职级 &gt; 集团 裁决
          </div>
        </div>
        <div>
          <div className="font-semibold text-slate-900">2. 多规则冲突裁决</div>
          <div className="text-slate-500 mt-0.5">
            同维度标准高优覆盖低优；跨维度规则叠加生效并从严执行动作，支持沙箱查看裁决链
          </div>
        </div>
        <div>
          <div className="font-semibold text-slate-900">3. 草稿与 AI 提取强隔离</div>
          <div className="text-slate-500 mt-0.5">
            草稿修订与 AI 导入条款均只进待确认草稿池，仅在沙箱试算，未经财务发布绝不生效
          </div>
        </div>
        <div>
          <div className="font-semibold text-slate-900">4. 快照锁定不回溯</div>
          <div className="text-slate-500 mt-0.5">
            发布新版本仅作用于生效日后新提交单据，在途审批与历史单据严格保留原规则快照
          </div>
        </div>
      </div>

      {/* Path E：来自员工端的制度未覆盖/规则冲突待裁定队列 */}
      {(state.ruleEscalations || []).some((t) => t.status === 'pending_rule_owner') && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-indigo-950">
              待财务规则负责人裁定（员工端转交的制度未覆盖/冲突事项）
            </div>
            <span className="text-xs font-medium text-indigo-700 tabular-nums">
              {(state.ruleEscalations || []).filter((t) => t.status === 'pending_rule_owner').length} 项待答复
            </span>
          </div>
          <div className="space-y-2">
            {(state.ruleEscalations || [])
              .filter((t) => t.status === 'pending_rule_owner')
              .map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-indigo-200/80 bg-white px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900">
                      {t.code} · {t.employeeName} · {t.title}（¥{t.amount.toLocaleString()}）
                    </div>
                    <div className="mt-0.5 text-slate-500">{t.userDescription}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        resolveRuleEscalation(
                          t.id,
                          'resolved_allow',
                          '经财务规则委员会评估，允许按驻场特殊关怀补贴特批报销，请在“我要报销”附凭证重新提交并备注本确认单号。'
                        )
                      }
                      className="rounded-md bg-emerald-600 px-2.5 py-1.5 font-medium text-white hover:bg-emerald-700"
                    >
                      裁定特批可报
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        resolveRuleEscalation(
                          t.id,
                          'resolved_reject',
                          '经财务规则负责人确认，该类个人衍生支出暂不纳入公司差旅报销范围，建议走员工福利/驻场津贴通道。'
                        )
                      }
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                    >
                      答复暂不纳入
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* 规则分类过滤 */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => setFilterType('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
            filterType === 'all'
              ? 'bg-teal-50 text-teal-800 border border-teal-300 font-semibold'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          全部制度 ({state.policies.length})
        </button>
        {(Object.keys(POLICY_TYPE_LABELS) as PolicyCategoryType[]).map((pt) => (
          <button
            key={pt}
            onClick={() => setFilterType(pt)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              filterType === pt
                ? 'bg-teal-50 text-teal-800 border border-teal-300 font-semibold'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {POLICY_TYPE_LABELS[pt]}
          </button>
        ))}
      </div>

      {/* 三栏布局：左侧规则列表 | 中间可视化编辑器 | 右侧实时规则测试沙箱 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* 左 3 列：规则列表 */}
        <div className="xl:col-span-3 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-[760px] overflow-y-auto">
          {filteredPolicies.map((p) => {
            const active = !isCreating && selectedPolicyId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => handleSelectPolicy(p)}
                className={`w-full text-left p-3.5 transition-colors ${
                  active ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-slate-400">
                    P{p.priority} · {p.version}
                  </span>
                  <StatusLabel
                    label={
                      p.status === 'active'
                        ? '生效中'
                        : p.status === 'draft'
                        ? '草稿(仅沙箱)'
                        : '已停用'
                    }
                    tone={
                      p.status === 'active'
                        ? 'success'
                        : p.status === 'draft'
                        ? 'warning'
                        : 'neutral'
                    }
                  />
                </div>
                <div className="text-xs font-semibold text-slate-900 mt-1">{p.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {SCOPE_LEVEL_LABELS[derivePolicyScopeLevel(p)]} · {POLICY_TYPE_LABELS[p.policyType]}
                  {p.limitAmount ? ` · ≤¥${p.limitAmount}/${p.limitUnit}` : ''}
                </div>
                <div className="text-[11px] font-mono text-slate-400 mt-0.5 flex items-center justify-between gap-2">
                  <span>生效 {p.effectiveDate}</span>
                  {p.draftRevision && (
                    <span className="font-sans text-amber-700 font-medium">含未发布草稿</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* 中 5 列：可视化规则编辑器 */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="p-4 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs text-blue-700 font-medium">
                {isCreating ? '新建制度规则' : `可视化规则编辑器 · ${draft.code}`}
              </div>
              <h2 className="text-sm font-semibold text-slate-900 mt-0.5">{draft.name}</h2>
            </div>
            <div className="flex items-center gap-2">
              {!isCreating && (
                <>
                  <button
                    onClick={() => setShowHistory((v) => !v)}
                    className="px-2.5 py-1.5 text-xs text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 inline-flex items-center gap-1"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>版本 ({draft.history.length})</span>
                  </button>
                  <button
                    disabled={draft.status === 'draft'}
                    title={
                      draft.status === 'draft'
                        ? '草稿规则须通过下方“正式发布新版本”生效，不可绕过发布流程'
                        : undefined
                    }
                    onClick={() => {
                      if (draft.status === 'draft') return;
                      togglePolicyStatus(draft.id);
                      setDraft((prev) => ({
                        ...prev,
                        status: prev.status === 'active' ? 'inactive' : 'active',
                      }));
                    }}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md border inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed ${
                      draft.status === 'active'
                        ? 'text-amber-700 border-amber-200 hover:bg-amber-50'
                        : 'text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>
                      {draft.status === 'draft'
                        ? '草稿待发布'
                        : draft.status === 'active'
                        ? '停用'
                        : '启用'}
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>

          {selectedLivePolicy?.draftRevision && !isCreating && (
            <div className="px-4 py-2.5 bg-amber-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-amber-900">
                {editingDraftRevision
                  ? `当前正编辑沙箱草稿修订（线上生效版 ${selectedLivePolicy.version} 仍保持运行不受影响）`
                  : `当前查看线上生效版 ${selectedLivePolicy.version}（另有已暂存的沙箱草稿修订）`}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleSwitchDraftView('draft_revision')}
                  className={`hover:underline ${
                    editingDraftRevision ? 'font-semibold text-amber-900' : 'text-amber-700'
                  }`}
                >
                  编辑草稿修订
                </button>
                <span className="text-amber-300">|</span>
                <button
                  onClick={() => handleSwitchDraftView('published')}
                  className={`hover:underline ${
                    !editingDraftRevision ? 'font-semibold text-amber-900' : 'text-amber-700'
                  }`}
                >
                  查看线上版
                </button>
              </div>
            </div>
          )}

          {/* 实时中文制度条款释义预览 */}
          <div className="px-4 py-3 bg-slate-50/80 text-xs">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="font-semibold text-slate-900">实时中文制度条款预览</span>
              <span className="text-[11px] font-mono text-slate-500">
                {draft.version} · {draft.status === 'active' ? '线上生效' : draft.status === 'draft' ? '草稿态' : '已停用'}
              </span>
            </div>
            <p className="text-slate-700 leading-relaxed">{plainClausePreview}</p>
          </div>

          <div className="p-4 space-y-4 text-xs">
            {/* 基础属性 */}
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block font-medium text-slate-600 mb-1">规则名称</label>
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-md text-xs"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">制度分类</label>
                <select
                  value={draft.policyType}
                  onChange={(e) =>
                    setDraft({ ...draft, policyType: e.target.value as PolicyCategoryType })
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                >
                  {(Object.keys(POLICY_TYPE_LABELS) as PolicyCategoryType[]).map((k) => (
                    <option key={k} value={k}>
                      {POLICY_TYPE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">适用范围层级</label>
                <select
                  value={derivePolicyScopeLevel(draft)}
                  onChange={(e) =>
                    setDraft({ ...draft, scopeLevel: e.target.value as PolicyScopeLevel })
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                >
                  {(Object.keys(SCOPE_LEVEL_LABELS) as PolicyScopeLevel[]).map((lv) => (
                    <option key={lv} value={lv}>
                      {SCOPE_LEVEL_LABELS[lv]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2">
                <label className="block font-medium text-slate-600 mb-1">多规则冲突裁决策略</label>
                <select
                  value={deriveConflictStrategy(draft)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      conflictStrategy: e.target.value as PolicyConflictStrategy,
                    })
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                >
                  {(Object.keys(CONFLICT_STRATEGY_LABELS) as PolicyConflictStrategy[]).map((st) => (
                    <option key={st} value={st}>
                      {CONFLICT_STRATEGY_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2 grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">优先级 (小优先)</label>
                  <input
                    type="number"
                    min={1}
                    value={draft.priority}
                    onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">生效时间</label>
                  <input
                    type="date"
                    value={draft.effectiveDate}
                    onChange={(e) => setDraft({ ...draft, effectiveDate: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">失效时间(可选)</label>
                  <input
                    type="date"
                    value={draft.expiryDate || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, expiryDate: e.target.value || undefined })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
                  />
                </div>
              </div>
            </div>

            {/* 条件配置 + 逻辑组合 */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-slate-900">适用条件（IF）</div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center p-0.5 bg-slate-100 rounded">
                    {(['AND', 'OR'] as const).map((op) => (
                      <button
                        key={op}
                        onClick={() => setDraft({ ...draft, logicOperator: op })}
                        className={`px-2 py-0.5 text-[11px] font-medium rounded ${
                          draft.logicOperator === op
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500'
                        }`}
                      >
                        {op === 'AND' ? '且 (AND)' : '或 (OR)'}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={handleAddCondition}
                    className="text-blue-700 hover:underline inline-flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" />
                    <span>加条件</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {draft.conditions.map((cond, idx) => {
                  const allowedOps = FIELD_ALLOWED_OPS[cond.field];
                  const options = getFieldValueOptions(cond.field, state, cond.value);
                  const selectedMultiValues = cond.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);

                  return (
                    <div
                      key={cond.id}
                      className="p-2.5 rounded-md border border-slate-200 bg-slate-50/40 space-y-2"
                    >
                      <div className="grid grid-cols-12 gap-1.5 items-center">
                        <select
                          value={cond.field}
                          onChange={(e) =>
                            handleChangeConditionField(idx, e.target.value as ConditionField)
                          }
                          className="col-span-4 px-2 py-1.5 border border-slate-300 rounded bg-white"
                        >
                          {(Object.keys(FIELD_LABELS) as ConditionField[]).map((f) => (
                            <option key={f} value={f}>
                              {FIELD_LABELS[f]}
                            </option>
                          ))}
                        </select>
                        <select
                          value={allowedOps.includes(cond.operator) ? cond.operator : allowedOps[0]}
                          onChange={(e) =>
                            handleChangeConditionOperator(idx, e.target.value as ConditionOperator)
                          }
                          className="col-span-3 px-2 py-1.5 border border-slate-300 rounded bg-white"
                        >
                          {allowedOps.map((op) => (
                            <option key={op} value={op}>
                              {OP_LABELS[op]}
                            </option>
                          ))}
                        </select>

                        {options && cond.operator === 'equals' ? (
                          <select
                            value={cond.value}
                            onChange={(e) => handleUpdateCondition(idx, { value: e.target.value })}
                            className="col-span-4 px-2 py-1.5 border border-slate-300 rounded bg-white"
                          >
                            {options.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : options && cond.operator === 'in' ? (
                          <div className="col-span-4 px-2 py-1.5 text-[11px] text-slate-600 truncate">
                            已选 {selectedMultiValues.length} 项（下方勾选）
                          </div>
                        ) : (
                          <div className="col-span-4 relative">
                            <input
                              type="number"
                              value={cond.value}
                              onChange={(e) => handleUpdateCondition(idx, { value: e.target.value })}
                              className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
                              placeholder="输入金额"
                            />
                          </div>
                        )}

                        <button
                          onClick={() => handleRemoveCondition(idx)}
                          className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center"
                          aria-label="删除条件"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* 多选条件全中文交互选择区（彻底屏蔽内部系统 ID） */}
                      {options && cond.operator === 'in' && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {options.map((opt) => {
                            const checked = selectedMultiValues.includes(opt.value);
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => handleToggleMultiSelectValue(idx, opt.value)}
                                className={`px-2 py-1 text-[11px] rounded border transition-colors whitespace-nowrap ${
                                  checked
                                    ? 'bg-teal-50 text-teal-800 border-teal-300 font-semibold'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 控制标准与执行动作 */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="font-semibold text-slate-900">控制阈值与执行动作（THEN）</div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-500 mb-1">限额金额 (CNY)</label>
                  <input
                    type="number"
                    value={draft.limitAmount ?? ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        limitAmount: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                    placeholder="如 600"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">计量单位</label>
                  <select
                    value={draft.limitUnit || '单'}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        limitUnit: e.target.value as ExpensePolicy['limitUnit'],
                      })
                    }
                    className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    {['晚', '天', '人', '次', '单'].map((u) => (
                      <option key={u} value={u}>
                        每{u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">超标执行动作</label>
                  <select
                    value={draft.action}
                    onChange={(e) =>
                      setDraft({ ...draft, action: e.target.value as ExpensePolicy['action'] })
                    }
                    className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    <option value="require_exception">进入例外审批</option>
                    <option value="warn">仅风险提示</option>
                    <option value="block">硬阻断拦截</option>
                    <option value="require_attachment">要求补传凭证</option>
                    <option value="auto_pass">允许自动通过</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-500 mb-1">规则说明与本次修订摘要</label>
                <input
                  value={changeSummary}
                  onChange={(e) => setChangeSummary(e.target.value)}
                  placeholder="例如：将北京M1住宿标准由600元/晚调整为700元/晚"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded"
                />
              </div>
            </div>

            {showHistory && draft.history.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="font-semibold text-slate-900">版本变更历史（支持参数回看与回滚）</div>
                {draft.history.map((h, i) => (
                  <div
                    key={i}
                    className="text-[11px] text-slate-600 p-2 rounded border border-slate-100 bg-slate-50/70 space-y-1"
                  >
                    <div className="flex justify-between gap-2">
                      <span>
                        <span className="font-mono font-semibold text-slate-900">{h.version}</span> ·{' '}
                        {h.summary}
                      </span>
                      <span className="text-slate-400 shrink-0 font-mono">
                        {h.updatedBy} {h.updatedAt}
                      </span>
                    </div>
                    {h.snapshot && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                        <span className="font-mono">
                          限额 {h.snapshot.limitAmount !== undefined ? `¥${h.snapshot.limitAmount}/${h.snapshot.limitUnit || '单'}` : '无'} · 优先级 P{h.snapshot.priority} · 生效日 {h.snapshot.effectiveDate}
                        </span>
                        <button
                          onClick={() => {
                            const snap = h.snapshot!;
                            setDraft((prev) => ({
                              ...prev,
                              limitAmount: snap.limitAmount,
                              limitUnit: snap.limitUnit,
                              action: snap.action,
                              priority: snap.priority,
                              effectiveDate: snap.effectiveDate,
                              expiryDate: snap.expiryDate,
                              scopeLevel: snap.scopeLevel,
                              conflictStrategy: snap.conflictStrategy,
                              logicOperator: snap.logicOperator,
                              conditions: snap.conditions.map((c) => ({ ...c })),
                            }));
                            setChangeSummary(`回滚恢复至历史版本 ${h.version} 的参数配置`);
                          }}
                          className="text-blue-700 hover:underline font-medium"
                        >
                          回滚加载此版本参数
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-500">
                版本 <span className="font-mono font-semibold">{draft.version}</span>
              </span>
              {!isCreating && draft.id !== 'pol-01' && state.policies.length > 1 && (
                <button
                  onClick={() => {
                    deletePolicy(draft.id);
                    const next = state.policies.find((p) => p.id !== draft.id);
                    if (next) handleSelectPolicy(next);
                  }}
                  className="text-[11px] text-rose-600 hover:underline"
                >
                  删除此规则
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleSave('draft')}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md whitespace-nowrap"
              >
                存为草稿（仅沙箱）
              </button>
              <button
                onClick={() => setShowPublishDiffModal(true)}
                className="px-4 py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isCreating ? '核对并正式发布' : '核对变更并发布'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 右 4 列：实时规则测试沙箱 + 历史真实单据批量回测 */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-blue-700" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">沙箱试算与批量回测</h3>
                  <div className="text-[11px] text-slate-500">
                    支持单笔参数模拟与全量真实单据影响评估
                  </div>
                </div>
              </div>
            </div>

            {/* 顶层功能切换：单笔参数试算 vs 真实单据批量回测 */}
            <div className="flex items-center p-0.5 bg-slate-100 rounded-md text-[11px]">
              <button
                onClick={() => setSandboxTab('single')}
                className={`flex-1 py-1.5 font-medium rounded transition-colors whitespace-nowrap ${
                  sandboxTab === 'single'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                单笔参数试算
              </button>
              <button
                onClick={() => setSandboxTab('batch')}
                className={`flex-1 py-1.5 font-medium rounded transition-colors whitespace-nowrap ${
                  sandboxTab === 'batch'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                真实单据回测 ({batchImpact.impactedRows.length}/{batchImpact.totalScanned})
              </button>
            </div>

            {sandboxTab === 'single' && (
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                <span className="text-slate-500">试算规则集：</span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setSandboxMode('draft_preview')}
                    className={
                      sandboxMode === 'draft_preview'
                        ? 'font-semibold text-blue-700'
                        : 'text-slate-500 hover:text-slate-800'
                    }
                  >
                    含当前编辑草稿
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    onClick={() => setSandboxMode('published')}
                    className={
                      sandboxMode === 'published'
                        ? 'font-semibold text-blue-700'
                        : 'text-slate-500 hover:text-slate-800'
                    }
                  >
                    仅线上已发布
                  </button>
                </div>
              </div>
            )}
          </div>

          {sandboxTab === 'batch' ? (
            <div className="p-4 space-y-3.5 text-xs">
              {/* 批量回测摘要条 */}
              <div className="grid grid-cols-3 divide-x divide-slate-200 border border-slate-200 rounded-md bg-slate-50/70">
                <div className="p-2.5">
                  <div className="text-[11px] text-slate-500">扫描真实单据</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {batchImpact.totalScanned} 笔
                  </div>
                </div>
                <div className="p-2.5">
                  <div className="text-[11px] text-slate-500">判定发生变动</div>
                  <div
                    className={`text-sm font-semibold font-mono tabular-nums mt-0.5 ${
                      batchImpact.impactedRows.length > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {batchImpact.impactedRows.length} 笔
                  </div>
                </div>
                <div className="p-2.5">
                  <div className="text-[11px] text-slate-500">快照锁定保护</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-blue-700 mt-0.5">
                    {batchImpact.snapshotLockedCount} 笔
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-slate-600 leading-relaxed flex items-start gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  对比基线为<strong className="text-slate-800">线上已发布规则</strong>，候选集为引入当前编辑草稿后的规则。
                  {batchImpact.stricterCount > 0 || batchImpact.relaxedCount > 0
                    ? `其中收紧 ${batchImpact.stricterCount} 笔 · 放宽 ${batchImpact.relaxedCount} 笔；`
                    : ''}
                  已提交的 {batchImpact.snapshotLockedCount} 笔在途与归档单据已通过快照锁定原版制度，发布后绝不回溯改判。
                </span>
              </div>

              {/* 变动单据逐笔明细 */}
              {batchImpact.impactedRows.length === 0 ? (
                <div className="p-4 border border-slate-200 rounded-md bg-slate-50/60 text-center space-y-1">
                  <FileCheck2 className="w-5 h-5 text-emerald-600 mx-auto" />
                  <div className="font-medium text-slate-800">零判定偏移</div>
                  <div className="text-[11px] text-slate-500">
                    当前编辑参数相对线上正式版不会改变现有 {batchImpact.totalScanned} 笔真实样本单据的合规结论。
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white max-h-[430px] overflow-y-auto">
                  {batchImpact.impactedRows.map((row) => (
                    <div key={row.reimbursementId} className="p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-slate-900 truncate">
                          <span className="font-mono text-slate-500 font-normal mr-1.5">{row.code}</span>
                          {row.employeeName}
                        </div>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                          {formatCNY(row.totalAmount)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{row.title}</div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                        <div className="inline-flex items-center gap-1.5 text-[11px]">
                          <StatusLabel
                            label={VERDICT_META[row.beforeVerdict].label}
                            tone={VERDICT_META[row.beforeVerdict].tone}
                          />
                          <ArrowRight className="w-3 h-3 text-slate-400" />
                          <StatusLabel
                            label={VERDICT_META[row.afterVerdict].label}
                            tone={VERDICT_META[row.afterVerdict].tone}
                          />
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {row.isSnapshotProtected ? '在途/历史快照保护' : '草稿受新规约束'}
                        </span>
                      </div>
                      {row.addedIssues.length > 0 && (
                        <div className="text-[11px] text-rose-700 leading-relaxed">
                          新增触发：{row.addedIssues[0]}
                        </div>
                      )}
                      {row.resolvedIssues.length > 0 && (
                        <div className="text-[11px] text-emerald-700 leading-relaxed">
                          解除触发：{row.resolvedIssues[0]}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>

          <div className="p-4 grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">所属法人主体</label>
              <select
                value={simLegalEntityId}
                onChange={(e) => setSimLegalEntityId(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
              >
                {legalEntities.map((le) => (
                  <option key={le.id} value={le.id}>
                    {le.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">模拟评估日期</label>
              <input
                type="date"
                value={simEvalDate}
                onChange={(e) => setSimEvalDate(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">出差城市</label>
              <select
                value={simCity}
                onChange={(e) => setSimCity(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
              >
                {['北京', '上海', '深圳', '杭州', '成都', '苏州', '合肥'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">员工职级</label>
              <select
                value={simLevel}
                onChange={(e) => setSimLevel(e.target.value as JobLevel)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
              >
                {(['P5', 'P6', 'M1', 'M2', 'M3', 'VP'] as JobLevel[]).map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">费用类型</label>
              <select
                value={simCategoryId}
                onChange={(e) => setSimCategoryId(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
              >
                {state.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">所属部门</label>
              <select
                value={simDeptId}
                onChange={(e) => setSimDeptId(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
              >
                {state.organizations
                  .filter((o) => o.type === 'department')
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">消费总额 (CNY)</label>
              <input
                type="number"
                value={simAmount}
                onChange={(e) => setSimAmount(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">数量 (晚/天/人/次)</label>
              <input
                type="number"
                min={1}
                value={simQty}
                onChange={(e) => setSimQty(Math.max(1, Number(e.target.value)))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono tabular-nums"
              />
            </div>

            <div className="col-span-2 grid grid-cols-2 gap-2 pt-1">
              <label className="flex items-center gap-1.5 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simHasInvoice}
                  onChange={(e) => setSimHasInvoice(e.target.checked)}
                />
                <span>已关联有效发票</span>
              </label>
              <label className="flex items-center gap-1.5 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simOverBudget}
                  onChange={(e) => setSimOverBudget(e.target.checked)}
                />
                <span>模拟超出部门预算</span>
              </label>
              <label className="flex items-center gap-1.5 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simHasGuestList}
                  onChange={(e) => setSimHasGuestList(e.target.checked)}
                />
                <span>已填招待名单</span>
              </label>
              <label className="flex items-center gap-1.5 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simDuplicate}
                  onChange={(e) => setSimDuplicate(e.target.checked)}
                />
                <span>模拟重复发票号</span>
              </label>
            </div>
          </div>

          {/* 规则执行结果输出 */}
          <div className="p-4 space-y-3 bg-slate-50/70">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">
                执行结果（单价 {formatCNY(Math.round(simAmount / Math.max(1, simQty)))}）
              </span>
              {simResult.passed ? (
                <StatusLabel label="校验通过 · 自动放行" tone="success" />
              ) : simResult.highestAction === 'block' || simResult.highestAction === 'require_attachment' ? (
                <StatusLabel label="拦截阻断" tone="danger" />
              ) : (
                <StatusLabel label="触发例外审批" tone="warning" />
              )}
            </div>

            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-slate-400 shrink-0" />
              <span>
                {sandboxMode === 'draft_preview'
                  ? '沙箱草稿试算模式：已临时载入当前编辑中草稿，生产环境不受影响'
                  : '线上生产模拟模式：严格仅执行已发布生效规则，所有草稿规则已自动隔离'}
              </span>
            </div>

            <p className="text-xs text-slate-600">{simResult.summaryText}</p>

            {/* 冲突裁决结果展示 */}
            {simResult.conflicts.length > 0 && (
              <div className="p-2.5 rounded border border-blue-200 bg-blue-50/60 space-y-1.5 text-xs">
                <div className="font-semibold text-blue-900 flex items-center gap-1.5">
                  <GitCompareArrows className="w-3.5 h-3.5 text-blue-700" />
                  <span>多规则冲突裁决 ({simResult.conflicts.length})</span>
                </div>
                {simResult.conflicts.map((cnf) => (
                  <div key={cnf.id} className="text-blue-900/90 leading-relaxed">
                    {cnf.explanation}
                  </div>
                ))}
              </div>
            )}

            {/* 未到生效期规则提示 */}
            {simResult.skippedByEffectiveDate.length > 0 && (
              <div className="p-2.5 rounded border border-slate-200 bg-white text-[11px] text-slate-600">
                <span className="font-semibold text-slate-800">
                  按评估日 {simResult.evaluationDate} 未生效而跳过：
                </span>
                {simResult.skippedByEffectiveDate
                  .map((s) => `${s.policyName}（生效日 ${s.effectiveDate}）`)
                  .join('、')}
              </div>
            )}

            <div className="space-y-2">
              {simResult.results.length === 0 ? (
                <div className="text-xs text-slate-400">当前条件未命中特定限制规则</div>
              ) : (
                simResult.results.map((r, idx) => (
                  <div
                    key={`${r.policyId}-${idx}`}
                    className={`p-2.5 rounded border text-xs ${
                      r.overriddenBy
                        ? 'bg-slate-50 border-slate-200 text-slate-500'
                        : r.triggered
                        ? r.severity === 'block'
                          ? 'bg-rose-50/70 border-rose-200'
                          : 'bg-amber-50/70 border-amber-200'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-semibold flex items-center gap-1 ${
                          r.overriddenBy ? 'text-slate-500 line-through' : 'text-slate-900'
                        }`}
                      >
                        {r.overriddenBy ? (
                          <GitCompareArrows className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        ) : r.triggered ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                        {r.policyName}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0">
                        {r.priority !== undefined ? `P${r.priority} · ` : ''}
                        {r.scopeLevel ? `${SCOPE_LEVEL_LABELS[r.scopeLevel]} · ` : ''}
                        {r.policyVersion}
                      </span>
                    </div>
                    <div className="text-slate-600 mt-1">{r.reason}</div>
                  </div>
                ))
              )}
            </div>
          </div>
            </>
          )}
        </div>
      </div>

      {/* 发布前变更对照与影响确认弹窗 */}
      {showPublishDiffModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-blue-700">
                  发布前变更对照确认 · {draft.code}
                </div>
                <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                  {isCreating
                    ? `正式发布新规则《${draft.name}》(${nextPublishVersion})`
                    : `发布《${draft.name}》新版本：${selectedLivePolicy?.version || draft.version} → ${nextPublishVersion}`}
                </h3>
              </div>
              <button
                onClick={() => setShowPublishDiffModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
                aria-label="关闭确认弹窗"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* 新版本中文制度条款确认 */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                <div className="font-semibold text-slate-900">发布后生效条款</div>
                <div className="text-slate-700 leading-relaxed">{plainClausePreview}</div>
              </div>

              {/* 字段级 Diff 对照表 */}
              <div className="space-y-1.5">
                <div className="font-semibold text-slate-900">
                  参数变更对照（共 {publishDiffRows.length} 项变动）
                </div>
                {publishDiffRows.length === 0 ? (
                  <div className="p-3 border border-slate-200 rounded-md text-slate-500">
                    当前编辑内容与线上版本一致，如确认发布将生成一次版本留痕（{nextPublishVersion}）。
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-md overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                          <th className="px-3 py-2 font-medium w-28">变更项</th>
                          <th className="px-3 py-2 font-medium">线上现行版本</th>
                          <th className="px-3 py-2 font-medium">本次待发布</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {publishDiffRows.map((row) => (
                          <tr key={row.field}>
                            <td className="px-3 py-2 font-medium text-slate-700 align-top">
                              {row.field}
                            </td>
                            <td className="px-3 py-2 text-slate-500 align-top line-through">
                              {row.before}
                            </td>
                            <td className="px-3 py-2 text-slate-900 font-medium align-top">
                              {row.after}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* 5 维发布前影响分析（员工 / 未完成申请 / 标准变动 / 审批路径 / 预算调整建议） */}
              {(() => {
                const levelCond = draft.conditions.find((c) => c.field === 'jobLevel');
                const leCond = draft.conditions.find((c) => c.field === 'legalEntityId');
                const deptCond = draft.conditions.find((c) => c.field === 'departmentId');
                const impactedEmps = state.employees.filter((emp) => {
                  if (levelCond) {
                    const vals = levelCond.value.split(',').map((s) => s.trim());
                    if (!vals.includes(emp.jobLevel)) return false;
                  }
                  if (leCond) {
                    const vals = leCond.value.split(',').map((s) => s.trim());
                    if (!vals.includes(emp.legalEntityId)) return false;
                  }
                  if (deptCond) {
                    const vals = deptCond.value.split(',').map((s) => s.trim());
                    if (!vals.includes(emp.departmentId)) return false;
                  }
                  return true;
                });
                const openRequests = state.expenseRequests.filter(
                  (r) => r.status === 'pending_approval' || r.status === 'approved'
                );
                const limitDelta =
                  selectedLivePolicy?.limitAmount !== undefined && draft.limitAmount !== undefined
                    ? draft.limitAmount - selectedLivePolicy.limitAmount
                    : 0;
                const impactedBudgets = state.budgets.filter((b) =>
                  deptCond ? deptCond.value.split(',').includes(b.departmentId || '') : b.dimension === 'department'
                );

                return (
                  <div className="border border-slate-200 rounded-md bg-white divide-y divide-slate-200">
                    <div className="px-3.5 py-2.5 bg-slate-50 flex items-center justify-between">
                      <span className="font-semibold text-slate-900">发布前 5 维影响分析报告</span>
                      {batchImpact.impactedRows.length > 0 && (
                        <button
                          onClick={() => {
                            setShowPublishDiffModal(false);
                            setSandboxTab('batch');
                          }}
                          className="text-blue-700 hover:underline font-medium whitespace-nowrap"
                        >
                          查看逐笔回测清单 ({batchImpact.impactedRows.length})
                        </button>
                      )}
                    </div>
                    <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <div className="text-slate-500">1. 受影响员工范围</div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          覆盖 {impactedEmps.length} / {state.employees.length} 名员工
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                          示例：{impactedEmps.slice(0, 4).map((e) => `${e.name}(${e.jobLevel})`).join('、') || '无'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">2. 未完成申请与在途单据</div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          在途申请 {openRequests.length} 笔 · 快照保护 {batchImpact.snapshotLockedCount} 笔
                        </div>
                        <div className="text-[11px] text-emerald-700 mt-0.5">
                          已提交单据保留旧快照；{draft.effectiveDate} 后新申请启用新标准
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">3. 费用标准与审批路径变化</div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {limitDelta !== 0
                            ? `标准额 ${limitDelta > 0 ? '上调' : '下调'} ${formatCNY(Math.abs(limitDelta))}/${draft.limitUnit || '单'}`
                            : `回测判定变动 ${batchImpact.impactedRows.length} 笔`}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          超标动作：{ACTION_LABELS[draft.action]}（{draft.action === 'require_exception' ? '将触发部门总监例外加签' : draft.action === 'block' ? '超限将直接硬阻断提交' : '不新增审批节点'}）
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">4. 预算影响与调剂建议</div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          关联 {impactedBudgets.length} 个部门预算池
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {limitDelta > 0
                            ? '标准放宽预计增加差旅消耗，建议关注高使用率部门（>75%）是否需追加额度'
                            : limitDelta < 0
                            ? '标准收紧预计降低超标支出，无需追加部门预算'
                            : '当前变更对预算总额无直接扩增影响'}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 修订说明确认 */}
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  本次版本发布留痕说明
                </label>
                <input
                  value={changeSummary}
                  onChange={(e) => setChangeSummary(e.target.value)}
                  placeholder="例如：根据 Q4 商旅调价通知，上调北京 M1 住宿标准并自下月起生效"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                onClick={() => setShowPublishDiffModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md"
              >
                取消返回编辑
              </button>
              <button
                onClick={() => handleSave('active')}
                className="px-4 py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>确认发布 {nextPublishVersion}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 制度模板库弹窗（5 大企业费用制度模板：可一键复制进编辑器修改、测试并发布） */}
      {showTemplatesModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setShowTemplatesModal(false)}
        >
          <div
            className="w-full max-w-3xl bg-white border border-slate-200 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-blue-700">标准企业费用制度模板库</div>
                <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                  一键复用行业最佳实践模板（载入为草稿后可任意修改、沙箱试算再发布）
                </h3>
              </div>
              <button
                onClick={() => setShowTemplatesModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {POLICY_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  className="border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-300"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-blue-700">{tpl.categoryLabel}</span>
                      <span className="font-mono text-slate-400">{tpl.policy.code}</span>
                      <span className="text-slate-500">
                        · {SCOPE_LEVEL_LABELS[tpl.policy.scopeLevel || 'group']} · P{tpl.policy.priority}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{tpl.name}</div>
                    <p className="text-xs text-slate-600">{tpl.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const cloned: ExpensePolicy = {
                        ...JSON.parse(JSON.stringify(tpl.policy)),
                        id: `pol-tpl-${Date.now()}`,
                        code: `${tpl.policy.code}-${String(state.policies.length + 1).padStart(2, '0')}`,
                        status: 'draft',
                        history: [],
                      };
                      setIsCreating(true);
                      setEditingDraftRevision(false);
                      setSelectedPolicyId('');
                      setDraft(cloned);
                      setChangeSummary(`从制度模板「${tpl.categoryLabel}」复制新建（草稿态，请测试后发布）`);
                      setShowTemplatesModal(false);
                    }}
                    className="px-3.5 py-2 text-xs font-medium bg-teal-700 text-white hover:bg-teal-800 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0"
                  >
                    复制模板到编辑器
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* AI 制度文档导入与结构化提取弹窗（提取结果严格进入待确认草稿池，绝不自动发布） */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setShowImportModal(false)}
        >
          <div
            className="w-full max-w-4xl bg-white border border-slate-200 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-teal-800">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    制度文档结构化导入（
                    {policyAiStatus?.source === 'live_llm'
                      ? '实时模型模式'
                      : '本地规则兜底模式'}
                    · 严格进待确认草稿池）
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                  导入企业制度条款文本 → 提取标准/模糊条款/与现行制度冲突 → 财务人工复核后方可发布
                </h3>
              </div>
              <button
                onClick={() => setShowImportModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {policyAiStatus?.notice && (
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  <span
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      policyAiStatus.source === 'live_llm' ? 'bg-teal-600' : 'bg-slate-400'
                    }`}
                  />
                  <span>{policyAiStatus.notice}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-500">预置制度文档样例：</span>
                  {SAMPLE_POLICY_IMPORT_DOCS.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      disabled={isParsingPolicy}
                      onClick={() => {
                        setImportDocTitle(doc.title);
                        setImportRawText(doc.content);
                        void handleParsePolicyText(doc.content);
                      }}
                      className={`px-2.5 py-1 rounded border text-xs disabled:opacity-50 ${
                        importDocTitle === doc.title
                          ? 'border-teal-600 bg-teal-50 text-teal-800 font-medium'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {doc.title.slice(0, 22)}…
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={isParsingPolicy || !importRawText.trim()}
                  onClick={() => void handleParsePolicyText(importRawText)}
                  className="px-3 py-1.5 bg-teal-700 text-white font-medium rounded-lg shadow-xs hover:bg-teal-800 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isParsingPolicy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{isParsingPolicy ? '智能提取与冲突检测中…' : '重新提取与冲突检测'}</span>
                </button>
              </div>

              <textarea
                rows={4}
                value={importRawText}
                onChange={(e) => setImportRawText(e.target.value)}
                className="w-full p-3 border border-slate-300 rounded-md leading-relaxed"
                placeholder="粘贴企业费用管理办法条文（支持住宿标准、业务招待、软件采购/订阅、办公采购等条款，并自动识别模糊条款与现行制度冲突）..."
              />

              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">
                    提取结果预览（共 {parsedCandidates.length} 条 · 模糊条款{' '}
                    {parsedCandidates.filter((c) => c.ambiguityFlags.length > 0).length} 条 · 冲突预警{' '}
                    {parsedCandidates.filter((c) => c.conflictWarnings.length > 0).length} 条 · 全部强制 draft）
                  </span>
                  <span className="text-amber-700 font-medium">
                    合规红线：抽取结果严禁跳过财务审核直接上线生效
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-white border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-medium">费用类别、范围与原文对照</th>
                        <th className="px-3 py-2 font-medium">金额标准与生效日</th>
                        <th className="px-3 py-2 font-medium">审批与例外条件</th>
                        <th className="px-3 py-2 font-medium">模糊条款与制度冲突识别</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedCandidates.map((cand) => (
                        <tr
                          key={cand.tempId}
                          className={
                            cand.ambiguityFlags.length > 0 || cand.conflictWarnings.length > 0
                              ? 'bg-amber-50/30'
                              : ''
                          }
                        >
                          <td className="px-3 py-2.5 max-w-xs">
                            <div className="font-semibold text-slate-900">
                              {cand.categoryName} · {cand.policyDraft.code}
                            </div>
                            <div className="text-[11px] text-slate-500">{cand.scopeSummary}</div>
                            <div className="text-[11px] text-slate-500 mt-1 border-l-2 border-slate-300 pl-2">
                              原文：{cand.sourceClause}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <div className="font-mono font-semibold text-blue-700">
                              {cand.amountSummary}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                              生效：{cand.effectiveDate}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{cand.requiredDocs}</div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="text-slate-800">{cand.approvalCondition}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{cand.exceptionHandling}</div>
                          </td>
                          <td className="px-3 py-2.5 space-y-1 max-w-xs">
                            {cand.ambiguityFlags.map((flag, i) => (
                              <div
                                key={`amb-${i}`}
                                className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1"
                              >
                                模糊条款：{flag}
                              </div>
                            ))}
                            {cand.conflictWarnings.map((cw, i) => (
                              <div
                                key={`cw-${i}`}
                                className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded px-2 py-1"
                              >
                                冲突预警：{cw}
                              </div>
                            ))}
                            {cand.ambiguityFlags.length === 0 && cand.conflictWarnings.length === 0 && (
                              <span className="text-[11px] text-emerald-700 font-medium">
                                条款清晰，未检出与现行制度冲突（待确认草稿）
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                导入后将进入左侧规则列表（状态：草稿），财务需在沙箱试算确认后再手动发布。
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={parsedCandidates.length === 0}
                  onClick={() => {
                    const drafts = parsedCandidates.map((c) => c.policyDraft);
                    importPolicyDrafts(drafts, importDocTitle);
                    if (drafts[0]) {
                      setSelectedPolicyId(drafts[0].id);
                      setIsCreating(false);
                      setDraft(JSON.parse(JSON.stringify(drafts[0])));
                    }
                    setShowImportModal(false);
                  }}
                  className="px-4 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white rounded-md"
                >
                  导入 {parsedCandidates.length} 条至待确认草稿池
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const ExpenseStandardsPage: React.FC = () => {
  const { state, setActivePage, openRuleEditor } = usePlatform();
  const bjM1Policy = state.policies.find((p) => p.id === 'pol-01');
  const bjEntityM1Policy = state.policies.find((p) => p.id === 'pol-09');
  const staffT1Policy = state.policies.find((p) => p.id === 'pol-02');
  const flightPolicy = state.policies.find((p) => p.id === 'pol-03');
  const mealPolicy = state.policies.find((p) => p.id === 'pol-05');
  const hospPolicy = state.policies.find((p) => p.id === 'pol-06');

  const renderPolicyLinkCell = (text: string, policy?: ExpensePolicy, subtext?: string) => {
    if (!policy) return <span className="text-slate-700">{text}</span>;
    return (
      <div>
        <button
          onClick={() => openRuleEditor(policy.id)}
          className="text-blue-700 hover:underline font-semibold inline-flex items-center gap-1 text-left"
          title={`点击直接打开规则《${policy.name}》编辑`}
        >
          <span>{text}</span>
          <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
        </button>
        {subtext && <div className="text-[11px] font-sans text-slate-400 mt-0.5">{subtext}</div>}
      </div>
    );
  };

  const matrix = [
    {
      level: 'P5 / P6 专员及高级专员',
      tier1Hotel: renderPolicyLinkCell(
        `${formatCNY(staffT1Policy?.limitAmount ?? 500)}/晚`,
        staffT1Policy,
        staffT1Policy ? `${staffT1Policy.version} · 集团标准` : undefined
      ),
      tier2Hotel: <span className="text-slate-700">¥420/晚</span>,
      flight: renderPolicyLinkCell(
        `经济舱 ≤ ${formatCNY(flightPolicy?.limitAmount ?? 1800)}`,
        flightPolicy,
        flightPolicy ? `${flightPolicy.version}` : undefined
      ),
      meal: renderPolicyLinkCell(
        `${formatCNY(mealPolicy?.limitAmount ?? 150)}/天`,
        mealPolicy,
        mealPolicy ? `${mealPolicy.version}` : undefined
      ),
      hosp: renderPolicyLinkCell(
        `人均 ≤ ${formatCNY(hospPolicy?.limitAmount ?? 300)}`,
        hospPolicy,
        hospPolicy ? `${hospPolicy.version}` : undefined
      ),
    },
    {
      level: 'M1 经理（集团基准 · 上海/研发等）',
      tier1Hotel: renderPolicyLinkCell(
        `${formatCNY(bjM1Policy?.limitAmount ?? 600)}/晚`,
        bjM1Policy,
        bjM1Policy ? `${bjM1Policy.version} · 北京基准规则` : undefined
      ),
      tier2Hotel: <span className="text-slate-700">¥480/晚</span>,
      flight: renderPolicyLinkCell(
        `经济舱 ≤ ${formatCNY(flightPolicy?.limitAmount ?? 1800)}`,
        flightPolicy
      ),
      meal: renderPolicyLinkCell(`${formatCNY(mealPolicy?.limitAmount ?? 150)}/天`, mealPolicy),
      hosp: renderPolicyLinkCell(`人均 ≤ ${formatCNY(hospPolicy?.limitAmount ?? 300)}`, hospPolicy),
    },
    {
      level: 'M1 经理（北京星辰分公司特批）',
      tier1Hotel: renderPolicyLinkCell(
        `${formatCNY(bjEntityM1Policy?.limitAmount ?? 720)}/晚`,
        bjEntityM1Policy,
        bjEntityM1Policy
          ? `${bjEntityM1Policy.version} · 法人级覆盖 P${bjEntityM1Policy.priority}`
          : undefined
      ),
      tier2Hotel: <span className="text-slate-700">¥480/晚</span>,
      flight: renderPolicyLinkCell(
        `经济舱 ≤ ${formatCNY(flightPolicy?.limitAmount ?? 1800)}`,
        flightPolicy
      ),
      meal: renderPolicyLinkCell(`${formatCNY(mealPolicy?.limitAmount ?? 150)}/天`, mealPolicy),
      hosp: renderPolicyLinkCell(`人均 ≤ ${formatCNY(hospPolicy?.limitAmount ?? 300)}`, hospPolicy),
    },
    {
      level: 'M2 高级经理',
      tier1Hotel: <span className="text-slate-700">¥750/晚</span>,
      tier2Hotel: <span className="text-slate-700">¥580/晚</span>,
      flight: <span className="font-sans text-slate-700">经济舱实报 / 高铁一等座</span>,
      meal: <span className="text-slate-700">¥180/天</span>,
      hosp: <span className="text-slate-700">人均 ≤ ¥350</span>,
    },
    {
      level: 'M3 总监 / VP 副总裁',
      tier1Hotel: <span className="text-slate-700">¥900/晚</span>,
      tier2Hotel: <span className="text-slate-700">¥700/晚</span>,
      flight: <span className="font-sans text-slate-700">商务舱(4小时以上) / 经济舱</span>,
      meal: <span className="text-slate-700">¥220/天</span>,
      hosp: <span className="text-slate-700">人均 ≤ ¥500</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="费用标准管理"
        subtitle="按法人主体、职级、城市等级与费用类别汇总展示现行执行标准；点击任意蓝色标准项可直接跳转并定位至对应规则进行修订。"
        actions={
          <button
            onClick={() => setActivePage('fin-rules')}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-xs transition-colors whitespace-nowrap"
          >
            前往规则中心管理全部制度
          </button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <th className="px-4 py-3 font-medium">员工职级与法人适用范围</th>
              <th className="px-4 py-3 font-medium">一线城市住宿（北上广深）</th>
              <th className="px-4 py-3 font-medium">新一线城市住宿</th>
              <th className="px-4 py-3 font-medium">城际交通标准</th>
              <th className="px-4 py-3 font-medium">差旅餐饮</th>
              <th className="px-4 py-3 font-medium">客户招待</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
            {matrix.map((row) => (
              <tr key={row.level} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-sans font-semibold text-slate-900">{row.level}</td>
                <td className="px-4 py-3 text-slate-800">{row.tier1Hotel}</td>
                <td className="px-4 py-3 text-slate-700">{row.tier2Hotel}</td>
                <td className="px-4 py-3 text-slate-700">{row.flight}</td>
                <td className="px-4 py-3 text-slate-700">{row.meal}</td>
                <td className="px-4 py-3 text-slate-700">{row.hosp}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const ExpenseCategoriesPage: React.FC = () => {
  const { state, toggleCategoryStatus } = usePlatform();

  return (
    <div className="space-y-5">
      <PageHeader
        title="费用类型管理"
        subtitle="维护企业 8 大核心费用类别、映射会计核算科目、进项税抵扣属性与必备凭证要求。"
      />

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <th className="px-4 py-3 font-medium">编码 / 费用类别</th>
              <th className="px-4 py-3 font-medium">映射会计科目</th>
              <th className="px-4 py-3 font-medium">进项税抵扣</th>
              <th className="px-4 py-3 font-medium">合规凭证要求</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {state.categories.map((cat) => (
              <tr key={cat.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">
                    {cat.name} <span className="font-mono text-slate-400 font-normal">({cat.code})</span>
                  </div>
                  <div className="text-slate-500 mt-0.5">{cat.description}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-mono text-slate-900">{cat.accountCode}</div>
                  <div className="text-slate-500">{cat.accountName}</div>
                </td>
                <td className="px-4 py-3 font-mono">
                  {cat.taxDeductible ? `可抵扣 (${(cat.defaultTaxRate * 100).toFixed(0)}%)` : '不可抵扣'}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {[
                    cat.requiresInvoice ? '必传电子发票' : '定额免票',
                    cat.requiresGuestList ? '必填招待名单' : '',
                    cat.requiresItinerary ? '必附行程单' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </td>
                <td className="px-4 py-3">
                  <StatusLabel
                    label={cat.status === 'active' ? '启用' : '停用'}
                    tone={cat.status === 'active' ? 'success' : 'neutral'}
                  />
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => toggleCategoryStatus(cat.id)}
                    className="text-blue-700 hover:underline"
                  >
                    {cat.status === 'active' ? '停用' : '启用'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
