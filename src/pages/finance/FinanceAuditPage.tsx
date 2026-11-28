import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  FileCheck2,
  GitBranch,
  GitCompareArrows,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { MetricStrip, PageHeader, StatusLabel, formatCNY } from '../../components/ui/CommonUI';
import { generateStructuredAIAnalysis } from '../../engines/aiEngine';
import {
  analyzeReimbursementFraudSignals,
  getReimbursableAmount,
  hasBlockingOrHighFraudRisk,
} from '../../engines/fraudDetectionEngine';
import { checkReimbursementCompliance } from '../../engines/ruleEngine';
import {
  getReimbursementStatusMeta,
  getRiskPriorityWeight,
} from '../../engines/workflowEngine';
import { usePlatform } from '../../store/PlatformContext';

export const FinanceAuditPage: React.FC = () => {
  const {
    state,
    decideFinanceAudit,
    batchApproveLowRisk,
    batchDecideFinanceAudit,
    adjustItemCategoryInAudit,
    openTraceModal,
    setActivePage,
  } = usePlatform();

  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<
    | 'pending'
    | 'normal'
    | 'over_standard'
    | 'over_budget'
    | 'voucher_issue'
    | 'duplicate'
    | 'evidence_missing'
    | 'ai_risk'
    | 'all'
  >('pending');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string>('rbm-05'); // 默认先聚焦高危重复发票单据
  const [decisionReason, setDecisionReason] = useState('');
  const [editingCatItemId, setEditingCatItemId] = useState<string | null>(null);
  const [newCatId, setNewCatId] = useState<string>('');
  const [compareLatestPolicy, setCompareLatestPolicy] = useState(false);
  const [inspectInvoiceId, setInspectInvoiceId] = useState<string | null>(null);

  const AUDIT_COMMENT_TEMPLATES = [
    '已核验原始业务事件、数电发票及审批路径，符合费用制度，核准入账。',
    '检测到发票代码与号码已在历史单据报销，按防重制度予以驳回。',
    '缺少客户招待人员名单或合规专票，请补充完整业务证据后重提。',
    '住宿/招待超出既定标准，请先经部门总监完成例外特批会签。',
    '已调整费用归属科目与进项税抵扣属性，核算凭证将按新科目生成。',
  ];

  // 计算单据 5 维反欺诈风控信号
  const getFraudSignalsForRbm = (r: (typeof state.reimbursements)[number]) => {
    const items = state.expenseItems.filter((i) => r.expenseItemIds.includes(i.id));
    const invoices = state.invoices.filter((inv) => items.some((i) => i.invoiceId === inv.id));
    return analyzeReimbursementFraudSignals({
      reimbursement: r,
      items,
      invoices,
      allInvoices: state.invoices,
      allItems: state.expenseItems,
      allEvents: state.businessEvents,
      allEmployees: state.employees,
      allTransactions: state.transactions,
    });
  };

  // 为每笔单据计算 7 类异常分类标签（确定性规则异常 vs AI 风险提示清晰隔离）
  const classifyReimbursementAnomalies = (r: (typeof state.reimbursements)[number]) => {
    const items = state.expenseItems.filter((i) => r.expenseItemIds.includes(i.id));
    const fraudSignals = getFraudSignalsForRbm(r);
    const hasCriticalFraud = hasBlockingOrHighFraudRisk(fraudSignals);
    const hasMissingInvoice = items.some((i) => {
      const cat = state.categories.find((c) => c.id === i.categoryId);
      return cat?.requiresInvoice && !i.invoiceId;
    });
    const hasEvidenceMissing =
      r.hasMissingMaterial ||
      items.some((i) => {
        const cat = state.categories.find((c) => c.id === i.categoryId);
        return (cat?.requiresGuestList && !i.guestNames) || !i.businessNote;
      });
    const hasVoucherIssue =
      hasMissingInvoice ||
      fraudSignals.some((s) => s.code === 'FRAUD-AI-TAMPER') ||
      items.some((i) => {
        if (!i.invoiceId) return false;
        const inv = state.invoices.find((x) => x.id === i.invoiceId);
        return inv && inv.verificationStatus === 'mismatch';
      });
    const hasAiRiskHint =
      hasCriticalFraud ||
      fraudSignals.length > 0 ||
      (!r.hasDuplicateInvoice &&
        !r.isOverBudget &&
        (r.riskLevel === 'medium' || r.riskLevel === 'high' || r.totalAmount >= 3000 || r.isOverStandard));
    const isNormal =
      !r.hasDuplicateInvoice &&
      !r.isOverBudget &&
      !r.isOverStandard &&
      !hasVoucherIssue &&
      !hasEvidenceMissing &&
      !hasCriticalFraud &&
      r.riskLevel === 'low';

    return {
      isNormal,
      isOverStandard: r.isOverStandard,
      isOverBudget: r.isOverBudget,
      hasVoucherIssue,
      hasDuplicate: r.hasDuplicateInvoice,
      hasEvidenceMissing,
      hasAiRiskHint,
      hasCriticalFraud,
      fraudSignals,
    };
  };

  // 统计指标（场景四要求的6项核心KPI）
  const pendingList = state.reimbursements.filter(
    (r) => r.status === 'pending_finance' || r.status === 'pending_exception' || r.status === 'need_info'
  );
  const pendingCount = state.reimbursements.filter(
    (r) => r.status === 'pending_finance' || r.status === 'pending_exception'
  ).length;
  const autoPassCount = state.reimbursements.filter(
    (r) =>
      r.status === 'pending_finance' &&
      r.isAutoPassedCandidate &&
      !r.hasDuplicateInvoice &&
      !r.isOverStandard &&
      !r.isOverBudget &&
      !r.hasMissingMaterial &&
      !hasBlockingOrHighFraudRisk(getFraudSignalsForRbm(r))
  ).length;
  const riskCount = state.reimbursements.filter(
    (r) =>
      (r.status === 'pending_finance' || r.status === 'pending_exception') &&
      (r.riskLevel === 'high' ||
        r.hasDuplicateInvoice ||
        r.isOverStandard ||
        hasBlockingOrHighFraudRisk(getFraudSignalsForRbm(r)))
  ).length;
  const overBudgetCount = state.reimbursements.filter((r) => r.isOverBudget).length;
  const needInfoCount = state.reimbursements.filter(
    (r) => r.status === 'need_info' || r.hasMissingMaterial
  ).length;

  // 同类异常聚合统计（覆盖 7 大分类）
  const anomalyBuckets = useMemo(() => {
    const counts = {
      normal: 0,
      over_standard: 0,
      over_budget: 0,
      voucher_issue: 0,
      duplicate: 0,
      evidence_missing: 0,
      ai_risk: 0,
    };
    pendingList.forEach((r) => {
      const c = classifyReimbursementAnomalies(r);
      if (c.isNormal) counts.normal += 1;
      if (c.isOverStandard) counts.over_standard += 1;
      if (c.isOverBudget) counts.over_budget += 1;
      if (c.hasVoucherIssue) counts.voucher_issue += 1;
      if (c.hasDuplicate) counts.duplicate += 1;
      if (c.hasEvidenceMissing) counts.evidence_missing += 1;
      if (c.hasAiRiskHint) counts.ai_risk += 1;
    });
    return counts;
  }, [state.reimbursements, state.expenseItems, state.invoices, state.categories]);

  // 按风险程度排序的审核列表
  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.reimbursements]
      .filter((r) => {
        const isPending =
          r.status === 'pending_finance' || r.status === 'pending_exception' || r.status === 'need_info';
        const c = classifyReimbursementAnomalies(r);
        if (filterTab === 'pending') {
          if (!isPending) return false;
        } else if (filterTab === 'normal') {
          if (!(isPending && c.isNormal)) return false;
        } else if (filterTab === 'over_standard') {
          if (!c.isOverStandard) return false;
        } else if (filterTab === 'over_budget') {
          if (!c.isOverBudget) return false;
        } else if (filterTab === 'voucher_issue') {
          if (!c.hasVoucherIssue) return false;
        } else if (filterTab === 'duplicate') {
          if (!c.hasDuplicate) return false;
        } else if (filterTab === 'evidence_missing') {
          if (!c.hasEvidenceMissing) return false;
        } else if (filterTab === 'ai_risk') {
          if (!(isPending && c.hasAiRiskHint)) return false;
        }
        if (q) {
          const emp = state.employees.find((e) => e.id === r.applicantId);
          return (
            r.code.toLowerCase().includes(q) ||
            r.title.toLowerCase().includes(q) ||
            (emp?.name || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => getRiskPriorityWeight(b) - getRiskPriorityWeight(a));
  }, [state.reimbursements, state.employees, state.expenseItems, state.invoices, state.categories, filterTab, search]);

  const activeRbm = filteredList.find((r) => r.id === activeId) || filteredList[0];

  const detail = useMemo(() => {
    if (!activeRbm) return null;
    const applicant =
      state.employees.find((e) => e.id === activeRbm.applicantId) || state.employees[0];
    const dept = state.organizations.find((o) => o.id === activeRbm.departmentId);
    const businessEvent = state.businessEvents.find((e) => e.id === activeRbm.businessEventId);
    const request = state.expenseRequests.find((r) => r.id === activeRbm.expenseRequestId);
    const items = state.expenseItems.filter((i) => activeRbm.expenseItemIds.includes(i.id));
    const invoices = state.invoices.filter((inv) => items.some((i) => i.invoiceId === inv.id));
    const budget = state.budgets.find((b) => b.id === activeRbm.budgetId);
    const historicalRbms = state.reimbursements.filter(
      (r) => r.applicantId === applicant.id && r.id !== activeRbm.id
    );
    const approvals = state.approvals.filter(
      (a) => a.targetId === activeRbm.id || a.targetId === request?.id
    );

    const reservation = request
      ? state.budgetReservations.find((br) => br.id === request.budgetReservationId)
      : undefined;
    const remainingReserved =
      reservation && (reservation.status === 'active' || reservation.status === 'partially_settled')
        ? Math.max(
            0,
            reservation.reservedAmount - reservation.settledAmount - reservation.releasedAmount
          )
        : 0;

    const checkReport = checkReimbursementCompliance({
      items,
      employee: applicant,
      budget,
      requestReservedAmount: remainingReserved,
      policies: state.policies,
      categories: state.categories,
      invoices: state.invoices,
      reimbursement: activeRbm,
      forceLatestPolicies: compareLatestPolicy,
      allItems: state.expenseItems,
      allEvents: state.businessEvents,
      allEmployees: state.employees,
      allTransactions: state.transactions,
    });

    const aiInsight = generateStructuredAIAnalysis({
      reimbursement: activeRbm,
      businessEvent,
      request,
      items,
      invoices: state.invoices,
      employee: applicant,
      categories: state.categories,
      checkReport,
      historicalCount: historicalRbms.length,
      historicalTotal: historicalRbms.reduce((s, r) => s + r.totalAmount, 0),
    });

    return {
      applicant,
      dept,
      businessEvent,
      request,
      items,
      invoices,
      budget,
      historicalRbms,
      approvals,
      checkReport,
      aiInsight,
    };
  }, [activeRbm, state, compareLatestPolicy]);

  const lowRiskCandidates = filteredList.filter(
    (r) =>
      r.status === 'pending_finance' &&
      r.riskLevel === 'low' &&
      !r.hasDuplicateInvoice &&
      !r.isOverStandard &&
      !r.isOverBudget &&
      !r.hasMissingMaterial &&
      !hasBlockingOrHighFraudRisk(getFraudSignalsForRbm(r))
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBatchApprove = () => {
    const targets =
      selectedIds.length > 0 ? selectedIds : lowRiskCandidates.map((r) => r.id);
    const count = batchApproveLowRisk(
      targets,
      '规则引擎全部校验通过，发票已验真且在预算内，财务批量复核通过'
    );
    if (count > 0) setSelectedIds([]);
  };

  const handleBatchDecide = (decision: 'reject' | 'need_info') => {
    if (selectedIds.length === 0) return;
    const reason =
      decision === 'reject'
        ? '财务同类异常批量退回：单据存在规则违规或凭证异常，请核实后处理'
        : '财务同类异常批量要求补充材料：请补传电子发票或完整业务真实性证据';
    const count = batchDecideFinanceAudit(selectedIds, decision, reason);
    if (count > 0) setSelectedIds([]);
  };

  const handleDecision = (decision: 'approve' | 'reject' | 'need_info' | 'request_exception') => {
    if (!activeRbm) return;
    const fallbackReasons = {
      approve: '已复核原始业务事件、凭证及审批依据，同意按实核算付款',
      reject: '存在重复发票或不符合企业费用制度，予以驳回核实',
      need_info: '请补充完整电子发票及业务说明材料后重新提交',
      request_exception: '单据超标/超预算，转交管理层进行例外特批会签',
    };
    decideFinanceAudit(activeRbm.id, decision, decisionReason.trim() || fallbackReasons[decision]);
    setDecisionReason('');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="财务智能审核工作台"
        subtitle="异常优先 7 类聚合队列：确定性规则问题与 AI 风险提示清晰隔离；低风险单据受门槛保护批量放行，高风险单据可批量退回/补材料。"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              disabled={lowRiskCandidates.length === 0 && selectedIds.length === 0}
              onClick={handleBatchApprove}
              className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>
                批量通过低风险 ({selectedIds.length > 0 ? selectedIds.length : lowRiskCandidates.length})
              </span>
            </button>
            {selectedIds.length > 0 && (
              <>
                <button
                  onClick={() => handleBatchDecide('need_info')}
                  className="px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-md whitespace-nowrap"
                >
                  批量补材料 ({selectedIds.length})
                </button>
                <button
                  onClick={() => handleBatchDecide('reject')}
                  className="px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-300 hover:bg-rose-100 rounded-md whitespace-nowrap"
                >
                  批量退回 ({selectedIds.length})
                </button>
              </>
            )}
            <button
              onClick={() => setActivePage('fin-accounting')}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>前往财务核算</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        }
      />

      {/* 场景四 6项核心 KPI */}
      <MetricStrip
        items={[
          { label: '待审核数量', value: `${pendingCount} 笔`, subtext: '按风险度降序排队' },
          {
            label: '自动通过候选',
            value: `${autoPassCount} 笔`,
            subtext: '规则全绿低风险单',
            tone: 'success',
          },
          {
            label: '风险待处理',
            value: `${riskCount} 笔`,
            subtext: '重复票 / 超标 / 大额',
            tone: riskCount > 0 ? 'danger' : 'default',
          },
          {
            label: '超预算单据',
            value: `${overBudgetCount} 笔`,
            subtext: '触发预算控制规则',
            tone: overBudgetCount > 0 ? 'warning' : 'default',
          },
          {
            label: '待补充材料',
            value: `${needInfoCount} 笔`,
            subtext: '缺专票或招待名单',
            tone: needInfoCount > 0 ? 'warning' : 'default',
          },
          { label: '平均审核耗时', value: '4.2 min', subtext: '较传统人工审单提效 76%' },
        ]}
      />

      {/* 7 类异常优先聚合筛选条 */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'pending', label: `全部待审 (${pendingList.length})` },
                { id: 'duplicate', label: `重复报销 (${anomalyBuckets.duplicate})` },
                { id: 'over_budget', label: `预算异常 (${anomalyBuckets.over_budget})` },
                { id: 'over_standard', label: `规则超标 (${anomalyBuckets.over_standard})` },
                { id: 'voucher_issue', label: `凭证异常 (${anomalyBuckets.voucher_issue})` },
                { id: 'evidence_missing', label: `业务证据不足 (${anomalyBuckets.evidence_missing})` },
                { id: 'ai_risk', label: `AI 风险提示 (${anomalyBuckets.ai_risk})` },
                { id: 'normal', label: `正常低风险 (${anomalyBuckets.normal})` },
                { id: 'all', label: '全部单据' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                  filterTab === tab.id
                    ? 'bg-teal-50 text-teal-800 border border-teal-300 font-semibold'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索单号、标题或报销人..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>
        <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <span>
            批量通过红线门槛：仅放行「正常低风险」单据，系统强制拦截重复发票、超标准、超预算及缺材料单据（绝不绕过人工强制审核）。
          </span>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-blue-700 hover:underline font-medium"
            >
              清空已勾选 ({selectedIds.length})
            </button>
          )}
        </div>
      </div>

      {/* 主从分栏：左侧风险排序列表 + 右侧10维全景审核面板 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {filteredList.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">当前筛选条件下暂无待审单据</div>
          ) : (
            filteredList.map((r) => {
              const emp = state.employees.find((e) => e.id === r.applicantId);
              const meta = getReimbursementStatusMeta(r.status);
              const isSel = activeRbm?.id === r.id;
              const isSelectable =
                r.status === 'pending_finance' || r.status === 'pending_exception' || r.status === 'need_info';

              const fraudSignals = getFraudSignalsForRbm(r);
              const hasCriticalFraud = hasBlockingOrHighFraudRisk(fraudSignals);
              const coPayAmt = r.employeeCoPayAmount || 0;
              const enterpriseAmt = getReimbursableAmount(r);
              const effectiveRiskLevel = hasCriticalFraud ? 'high' : r.riskLevel;

              const riskFlags: string[] = [];
              if (hasCriticalFraud) riskFlags.push(`反欺诈高危(${fraudSignals.length})`);
              if (r.hasDuplicateInvoice) riskFlags.push('重复发票');
              if (r.isOverBudget) riskFlags.push('预算异常');
              if (r.isOverStandard) riskFlags.push('规则超标');
              if (r.hasMissingMaterial) riskFlags.push('证据不足');
              if (coPayAmt > 0) riskFlags.push(`含个人自付 ${formatCNY(coPayAmt)}`);
              if (riskFlags.length === 0) riskFlags.push('正常低风险');

              return (
                <div
                  key={r.id}
                  onClick={() => {
                    setActiveId(r.id);
                    setCompareLatestPolicy(false);
                  }}
                  className={`p-4 cursor-pointer transition-colors ${
                    isSel ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {isSelectable && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(r.id)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelect(r.id)}
                        className="mt-1 rounded border-slate-300"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-slate-500">{r.code}</span>
                        <StatusLabel
                          label={
                            effectiveRiskLevel === 'high'
                              ? '高风险'
                              : effectiveRiskLevel === 'medium'
                              ? '中风险'
                              : '低风险'
                          }
                          tone={
                            effectiveRiskLevel === 'high'
                              ? 'danger'
                              : effectiveRiskLevel === 'medium'
                              ? 'warning'
                              : 'success'
                          }
                        />
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-1 truncate">
                        {r.title}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 flex items-center justify-between gap-2">
                        <span>
                          {emp?.name} · {meta.label}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {formatCNY(enterpriseAmt)}
                        </span>
                      </div>
                      <div
                        className={`text-xs mt-1 ${
                          effectiveRiskLevel === 'high'
                            ? 'text-rose-700 font-medium'
                            : effectiveRiskLevel === 'medium'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        检查摘要：{riskFlags.join(' · ')}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 右侧：10 项全量业务与风控依据 + 财务操作台 */}
        <div className="lg:col-span-8 space-y-4">
          {activeRbm && detail ? (
            <>
              {/* 顶部摘要 + 系统建议 */}
              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
                <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono">{activeRbm.code}</span>
                      <span>·</span>
                      <StatusLabel
                        label={getReimbursementStatusMeta(activeRbm.status).label}
                        tone={getReimbursementStatusMeta(activeRbm.status).tone}
                      />
                      <span>·</span>
                      <span>
                        申请人：{detail.applicant.name}（{detail.applicant.jobLevelLabel} ·{' '}
                        {detail.dept?.name}）
                      </span>
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 mt-1">
                      {activeRbm.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">
                        {(activeRbm.employeeCoPayAmount || 0) > 0 ? '企业实报金额' : '报销总额'}
                      </div>
                      <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                        {formatCNY(getReimbursableAmount(activeRbm))}
                      </div>
                      {(activeRbm.employeeCoPayAmount || 0) > 0 && (
                        <div className="text-xs text-amber-800 tabular-nums">
                          票面 {formatCNY(activeRbm.totalAmount)} · 自付{' '}
                          {formatCNY(activeRbm.employeeCoPayAmount || 0)}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => openTraceModal(activeRbm.businessEventId)}
                      className="px-3 py-1.5 text-xs font-medium text-teal-700 border border-teal-200 rounded-md hover:bg-teal-50 inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      <span>全链路追溯</span>
                    </button>
                  </div>
                </div>

                {/* 10. 系统建议 */}
                <div
                  className={`px-5 py-3.5 flex items-start gap-3 text-xs ${
                    detail.aiInsight.systemRecommendation.tone === 'danger'
                      ? 'bg-rose-50/60'
                      : detail.aiInsight.systemRecommendation.tone === 'warning'
                      ? 'bg-amber-50/60'
                      : 'bg-emerald-50/60'
                  }`}
                >
                  {detail.aiInsight.systemRecommendation.tone === 'danger' ? (
                    <ShieldAlert className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                  ) : detail.aiInsight.systemRecommendation.tone === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  )}
                  <div>
                    <div className="font-semibold text-slate-900">
                      系统综合建议：{detail.aiInsight.systemRecommendation.actionLabel}
                    </div>
                    <div className="text-slate-700 mt-0.5">
                      {detail.aiInsight.systemRecommendation.rationale}
                    </div>
                  </div>
                </div>

                {/* V1.5 反欺诈风控体检面板（5 维可解释特征层） */}
                <div className="p-5 text-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900 inline-flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          hasBlockingOrHighFraudRisk(detail.checkReport.fraudSignals || [])
                            ? 'bg-rose-600'
                            : (detail.checkReport.fraudSignals || []).length > 0
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                        }`}
                      />
                      <span>反欺诈风控体检面板（5 维可解释特征层）</span>
                    </div>
                    {hasBlockingOrHighFraudRisk(detail.checkReport.fraudSignals || []) ? (
                      <span className="font-semibold text-rose-700">
                        已锁定自动通过与批量审批 · 强制人工复核
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-medium">
                        {(detail.checkReport.fraudSignals || []).length === 0
                          ? '5 维体检全绿通过'
                          : `命中 ${(detail.checkReport.fraudSignals || []).length} 项轻度预警`}
                      </span>
                    )}
                  </div>

                  {(detail.checkReport.fraudSignals || []).length === 0 ? (
                    <div className="text-slate-600">
                      未检出高档烟酒/私人礼品敏感明细、跨城时空冲突、同销方连号拆单、PDF/XML 篡改特征或非工作时段异常。
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                      {(detail.checkReport.fraudSignals || []).map((sig) => (
                        <div
                          key={sig.id}
                          className={`p-3.5 space-y-1 ${
                            sig.severity === 'block' || sig.severity === 'high'
                              ? 'bg-rose-50/40'
                              : 'bg-amber-50/40'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                              <span
                                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                  sig.severity === 'block'
                                    ? 'bg-rose-600'
                                    : sig.severity === 'high'
                                    ? 'bg-rose-500'
                                    : 'bg-amber-500'
                                }`}
                              />
                              <span>
                                [{sig.code}] {sig.title}
                              </span>
                            </span>
                            <div className="flex items-center gap-3">
                              {sig.suggestedExclusionAmount && sig.suggestedExclusionAmount > 0 && (
                                <span className="font-semibold text-rose-700 tabular-nums">
                                  建议剔除金额：{formatCNY(sig.suggestedExclusionAmount)}
                                </span>
                              )}
                              <span className="text-slate-500">证据字段：{sig.evidenceField}</span>
                            </div>
                          </div>
                          <div className="text-slate-700 leading-relaxed">{sig.detail}</div>
                          <div className="text-slate-500">处置建议：{sig.suggestedAction}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* V1.5 超标个人补差价四列核定对照（企业预算与总账仅按企业实报金额入账） */}
                {((activeRbm.employeeCoPayAmount || 0) > 0 || activeRbm.coPayAccepted) && (
                  <div className="px-5 py-4 bg-teal-50/30 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-teal-950">
                        超标个人补差价核算拆分（预算占用与总账凭证仅按企业实报金额入账）
                      </span>
                      {activeRbm.coPayNote && (
                        <span className="text-slate-600">{activeRbm.coPayNote}</span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 tabular-nums">
                      <div>
                        <div className="text-slate-500">票面原额</div>
                        <div className="text-sm font-semibold text-slate-900 mt-0.5">
                          {formatCNY(activeRbm.totalAmount)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">政策限额合计</div>
                        <div className="text-sm font-semibold text-slate-900 mt-0.5">
                          {formatCNY(
                            detail.items.reduce(
                              (s, i) => s + (i.standardLimitAmount ?? i.reimbursableAmount ?? i.amount),
                              0
                            )
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">员工自付差额</div>
                        <div className="text-sm font-semibold text-amber-800 mt-0.5">
                          {formatCNY(activeRbm.employeeCoPayAmount || 0)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">企业实报金额</div>
                        <div className="text-sm font-semibold text-teal-800 mt-0.5">
                          {formatCNY(getReimbursableAmount(activeRbm))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 8. 确定性规则引擎检查结果 & 9. AI 四层风险分析 */}
                <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                  <div className="space-y-2.5">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
                      <span>系统规则检查结果（确定性规则引擎）</span>
                    </div>

                    {/* 制度版本快照锁定条：证明规则发布不影响在途审批与历史单据 */}
                    {activeRbm.policySnapshot && (
                      <div
                        className={`p-2.5 rounded border text-[11px] flex flex-col gap-1.5 ${
                          compareLatestPolicy
                            ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-800 inline-flex items-center gap-1">
                            {compareLatestPolicy ? (
                              <RefreshCw className="w-3 h-3 text-amber-700" />
                            ) : (
                              <Lock className="w-3 h-3 text-slate-500" />
                            )}
                            {compareLatestPolicy
                              ? '试算对比：当前按规则中心最新已发布制度重算（不改动原单）'
                              : `已锁定提交时制度快照 ${activeRbm.policySnapshot.snapshotId}`}
                          </span>
                          <button
                            onClick={() => setCompareLatestPolicy((v) => !v)}
                            className="text-blue-700 hover:underline font-medium shrink-0"
                          >
                            {compareLatestPolicy ? '恢复锁定快照' : '与最新制度对比'}
                          </button>
                        </div>
                        {!compareLatestPolicy && (
                          <div className="text-slate-500 font-mono">
                            评估日 {activeRbm.policySnapshot.evaluationDate} · 冻结{' '}
                            {activeRbm.policySnapshot.pinnedPolicySummaries.length} 条正式制度 ·
                            后续规则修改与发布不影响本单结果
                          </div>
                        )}
                      </div>
                    )}

                    {detail.checkReport.conflicts.length > 0 && (
                      <div className="p-2.5 rounded border border-blue-200 bg-blue-50/60 text-[11px] text-blue-900 space-y-1">
                        <div className="font-semibold flex items-center gap-1">
                          <GitCompareArrows className="w-3.5 h-3.5 text-blue-700" />
                          <span>规则冲突裁决记录</span>
                        </div>
                        {detail.checkReport.conflicts.map((cnf) => (
                          <div key={cnf.id}>{cnf.explanation}</div>
                        ))}
                      </div>
                    )}

                    {detail.checkReport.issues.length === 0 ? (
                      <div className="p-2.5 rounded border border-emerald-200 bg-emerald-50/50 text-emerald-800 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>确定性规则引擎校验全部通过：无超标准、无超预算、无重复发票且凭证齐备。</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {detail.checkReport.issues.map((iss) => (
                          <div
                            key={iss.id}
                            className={`p-2.5 rounded border ${
                              iss.severity === 'block'
                                ? 'border-rose-200 bg-rose-50/50'
                                : 'border-amber-200 bg-amber-50/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 font-medium">
                              <span
                                className={
                                  iss.severity === 'block' ? 'text-rose-700' : 'text-amber-900'
                                }
                              >
                                [{iss.severity === 'block' ? '系统确证违规·硬阻断' : '系统确证超标·需例外'}] {iss.policyName}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500 shrink-0">
                                {iss.policyCode}
                                {iss.policyVersion ? ` · ${iss.policyVersion}` : ''}
                              </span>
                            </div>
                            <div className="text-slate-800 mt-1">{iss.message}</div>
                            <div className="text-[11px] text-slate-500 mt-1">
                              {iss.itemCode ? `关联明细 ${iss.itemCode}（${iss.categoryName}）· ` : ''}
                              处置建议：{iss.fixGuidance}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                      <span>AI 推测风险与辅助分析（非违规判定 · 仅供参考）</span>
                    </div>
                    <div className="p-2.5 rounded border border-slate-200 bg-slate-50/60 text-[11px] text-slate-600">
                      边界声明：左侧为企业制度规则引擎的<span className="font-semibold text-slate-800">确定性合规结论</span>；下方为 AI 基于历史价格、预算速率及行为特征生成的<span className="font-semibold text-amber-800">推测性风险提示</span>，不直接作为驳回依据。
                    </div>
                    <div className="space-y-2 text-slate-600">
                      <div>
                        <span className="font-semibold text-slate-800">【已确认业务事实】</span>
                        {detail.aiInsight.confirmedFacts[0]}；{detail.aiInsight.confirmedFacts[2]}
                      </div>
                      <div className="p-2.5 rounded border border-amber-200/80 bg-amber-50/40 text-slate-700">
                        <span className="font-semibold text-amber-900">【AI 推测风险信号】</span>
                        {detail.aiInsight.aiInferences.join(' ')}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-900">【待财务人工确认】</span>
                        {detail.aiInsight.humanConfirmations.join('；')}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 1. 原始业务事件 & 2. 事前费用申请 & 5. 预算使用情况 */}
                <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs bg-slate-50/40">
                  <div>
                    <div className="font-semibold text-slate-900 mb-1.5">1. 原始业务事件</div>
                    {detail.businessEvent ? (
                      <div className="space-y-1 text-slate-600">
                        <div className="font-mono text-slate-500">{detail.businessEvent.code}</div>
                        <div className="font-medium text-slate-900">{detail.businessEvent.title}</div>
                        <div>
                          {detail.businessEvent.destinationCity || '本地'} ·{' '}
                          {detail.businessEvent.startDate} ~ {detail.businessEvent.endDate}
                        </div>
                        <div>客户：{detail.businessEvent.customerName || '内部业务'}</div>
                      </div>
                    ) : (
                      <div className="text-slate-400">无关联业务事件</div>
                    )}
                  </div>

                  <div>
                    <div className="font-semibold text-slate-900 mb-1.5">2. 事前费用申请</div>
                    {detail.request ? (
                      <div className="space-y-1 text-slate-600">
                        <div className="font-mono text-slate-500">{detail.request.code}</div>
                        <div>
                          事前申请额：
                          <span className="font-mono font-semibold text-slate-900">
                            {formatCNY(detail.request.totalEstimatedAmount)}
                          </span>
                        </div>
                        <div>
                          实际差异：
                          <span
                            className={`font-mono font-semibold ${
                              activeRbm.totalAmount > detail.request.totalEstimatedAmount
                                ? 'text-rose-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {activeRbm.totalAmount >= detail.request.totalEstimatedAmount ? '+' : ''}
                            {formatCNY(activeRbm.totalAmount - detail.request.totalEstimatedAmount)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-slate-500">事后直接报销（无事前申请单）</div>
                    )}
                  </div>

                  <div>
                    <div className="font-semibold text-slate-900 mb-1.5">5. 预算使用情况</div>
                    {detail.budget ? (
                      <div className="space-y-1 text-slate-600 font-mono tabular-nums">
                        <div className="font-sans font-medium text-slate-900">{detail.budget.name}</div>
                        <div>总额：{formatCNY(detail.budget.totalAmount)}</div>
                        <div>
                          已用 {formatCNY(detail.budget.usedAmount)} · 已占{' '}
                          {formatCNY(detail.budget.reservedAmount)}
                        </div>
                        <div
                          className={
                            detail.checkReport.budgetImpact.isOverBudget
                              ? 'text-rose-700 font-semibold'
                              : 'text-emerald-700 font-semibold'
                          }
                        >
                          当前可用：{formatCNY(detail.checkReport.budgetImpact.availableBefore)}
                          {detail.checkReport.budgetImpact.isOverBudget
                            ? `（超支 ${formatCNY(detail.checkReport.budgetImpact.overBudgetAmount)}）`
                            : ''}
                        </div>
                      </div>
                    ) : (
                      <div className="text-slate-400">未关联预算</div>
                    )}
                  </div>
                </div>

                {/* 3. 费用明细（支持财务现场调整费用分类） */}
                <div className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="text-xs font-semibold text-slate-900">
                      3. 费用明细（财务可直接调整科目分类，自动同步后续会计核算科目与进项税抵扣）
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 font-medium">日期 / 商户</th>
                          <th className="py-2 font-medium">费用分类与核算科目</th>
                          <th className="py-2 font-medium">业务说明与名单</th>
                          <th className="py-2 font-medium text-right">金额</th>
                          <th className="py-2 font-medium text-right">财务调类</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.items.map((item) => {
                          const cat = state.categories.find((c) => c.id === item.categoryId);
                          const isEditing = editingCatItemId === item.id;
                          return (
                            <tr key={item.id}>
                              <td className="py-2.5 pr-2">
                                <div className="font-medium text-slate-900">{item.merchant}</div>
                                <div className="font-mono text-slate-400">
                                  {item.incurredDate} · {item.city} · {item.quantity}
                                  {item.unitLabel}
                                </div>
                              </td>
                              <td className="py-2.5 pr-2">
                                {isEditing ? (
                                  <div className="flex items-center gap-1.5">
                                    <select
                                      value={newCatId}
                                      onChange={(e) => setNewCatId(e.target.value)}
                                      className="px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                                    >
                                      {state.categories.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.name} ({c.accountCode})
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      onClick={() => {
                                        adjustItemCategoryInAudit(
                                          item.id,
                                          newCatId,
                                          '财务审核依据票面内容与核算准则重分类'
                                        );
                                        setEditingCatItemId(null);
                                      }}
                                      className="px-2 py-1 bg-blue-700 text-white rounded text-[11px]"
                                    >
                                      确定同步
                                    </button>
                                  </div>
                                ) : (
                                  <div>
                                    <div className="font-medium text-slate-800">{cat?.name}</div>
                                    <div className="font-mono text-[11px] text-slate-500">
                                      {cat?.accountCode} {cat?.accountName}
                                    </div>
                                    <div className="text-[11px] text-slate-400">
                                      {cat?.taxDeductible
                                        ? `进项税可抵扣 ${formatCNY(item.taxAmount, true)}`
                                        : '不可抵扣进项税'}
                                    </div>
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 pr-2 text-slate-600 max-w-xs">
                                <div>{item.businessNote}</div>
                                {item.guestNames && (
                                  <div className="text-[11px] text-slate-500 mt-0.5">
                                    招待名单：{item.guestNames}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                                {formatCNY(item.amount)}
                              </td>
                              <td className="py-2.5 text-right">
                                <button
                                  onClick={() => {
                                    setEditingCatItemId(isEditing ? null : item.id);
                                    setNewCatId(item.categoryId);
                                  }}
                                  className="text-blue-700 hover:underline whitespace-nowrap"
                                >
                                  {isEditing ? '取消' : '调整分类'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 4. 发票及凭证 + 6. 历史费用记录 + 7. 审批过程 */}
                <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 mb-2">
                      4. 原始发票及凭证 ({detail.invoices.length}) · 点击查验票面
                    </div>
                    {detail.invoices.length === 0 ? (
                      <div className="text-amber-700">无关联电子发票</div>
                    ) : (
                      <div className="space-y-2">
                        {detail.invoices.map((inv) => (
                          <button
                            type="button"
                            key={inv.id}
                            onClick={() => setInspectInvoiceId(inv.id)}
                            className={`w-full text-left p-2.5 rounded border transition-colors ${
                              inv.verificationStatus === 'duplicate'
                                ? 'border-rose-300 bg-rose-50/60 hover:bg-rose-50'
                                : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/70'
                            }`}
                          >
                            <div className="flex items-center justify-between font-mono">
                              <span className="font-semibold text-slate-900 flex items-center gap-1">
                                <FileCheck2 className="w-3.5 h-3.5 text-slate-400" />
                                {inv.invoiceNumber}
                              </span>
                              <span>{formatCNY(inv.totalAmount)}</span>
                            </div>
                            <div className="text-slate-600 mt-0.5 truncate">{inv.sellerName}</div>
                            <div className="mt-1 flex items-center justify-between gap-2">
                              <span
                                className={`font-medium ${
                                  inv.verificationStatus === 'duplicate'
                                    ? 'text-rose-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {inv.verificationStatus === 'duplicate'
                                  ? '高危：与已审单据发票号重复'
                                  : `验真通过 · 税额 ${formatCNY(inv.taxAmount, true)}`}
                              </span>
                              <span className="text-blue-700 text-[11px] shrink-0">查验票面</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="font-semibold text-slate-900 mb-2">
                      6. 申请人历史费用记录 ({detail.historicalRbms.length})
                    </div>
                    {detail.historicalRbms.length === 0 ? (
                      <div className="text-slate-500">近90天首次提交报销，无异常记录</div>
                    ) : (
                      <div className="space-y-2">
                        {detail.historicalRbms.map((hr) => (
                          <div key={hr.id} className="p-2.5 rounded border border-slate-200">
                            <div className="flex justify-between font-mono text-slate-500">
                              <span>{hr.code}</span>
                              <span className="font-semibold text-slate-900">
                                {formatCNY(hr.totalAmount)}
                              </span>
                            </div>
                            <div className="text-slate-700 mt-0.5 truncate">{hr.title}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="font-semibold text-slate-900 mb-2">
                      7. 可追溯审批与财务审核意见 ({activeRbm.auditLogs.length + detail.approvals.length})
                    </div>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {detail.approvals.map((apr) => {
                        const approver = state.employees.find((e) => e.id === apr.approverId);
                        return (
                          <div key={apr.id} className="p-2.5 rounded border border-slate-200 bg-slate-50/40">
                            <div className="font-medium text-slate-900">
                              [管理审批] {approver?.name || '审批人'} · {apr.stepName}（{apr.status}）
                            </div>
                            <div className="text-slate-600 mt-0.5">
                              {apr.comment || '待审批或系统自动路由'}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                              {apr.decidedAt || apr.createdAt}
                            </div>
                          </div>
                        );
                      })}
                      {activeRbm.auditLogs.map((log) => (
                        <div key={log.id} className="p-2.5 rounded border border-slate-200">
                          <div className="font-medium text-slate-900">
                            {log.operatorName}（{log.operatorRole}）· {log.action}
                          </div>
                          <div className="text-slate-600 mt-0.5">{log.reason}</div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                            {log.timestamp}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 财务审核决策栏（强留痕） */}
                {(activeRbm.status === 'pending_finance' ||
                  activeRbm.status === 'pending_exception' ||
                  activeRbm.status === 'need_info') && (
                  <div className="p-5 bg-slate-50 space-y-3">
                    <div className="text-xs font-semibold text-slate-900">
                      财务审核决策（每项决定将自动记录操作人与审核依据）
                    </div>
                    <input
                      value={decisionReason}
                      onChange={(e) => setDecisionReason(e.target.value)}
                      placeholder="填写审核意见、核减说明或驳回原因（如留空将填入标准合规意见）..."
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-400">审核意见模板：</span>
                      {AUDIT_COMMENT_TEMPLATES.map((tpl, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setDecisionReason(tpl)}
                          className="px-2 py-1 text-[11px] rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          模板 {idx + 1}：{tpl.slice(0, 12)}…
                        </button>
                      ))}
                    </div>
                    {activeRbm.status === 'pending_exception' && (
                      <div className="px-3 py-2 rounded border border-amber-200 bg-amber-50/70 text-[11px] text-amber-900">
                        该单据正处于「等待管理层例外特批」阶段：须先由管理者在审批管理中批准例外后，财务方可核准通过（财务当前仍可直接驳回或退回补充材料）。
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        disabled={activeRbm.status === 'pending_exception'}
                        onClick={() => handleDecision('approve')}
                        className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-md inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {activeRbm.status === 'pending_exception'
                            ? '等待管理层特批（暂不可核准）'
                            : '审核通过（推入财务核算）'}
                        </span>
                      </button>
                      <button
                        onClick={() => handleDecision('reject')}
                        className="px-4 py-2 text-xs font-medium bg-rose-700 hover:bg-rose-800 text-white rounded-md inline-flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>驳回单据</span>
                      </button>
                      <button
                        onClick={() => handleDecision('need_info')}
                        className="px-3.5 py-2 text-xs font-medium text-amber-800 bg-white border border-amber-300 hover:bg-amber-50 rounded-md"
                      >
                        要求补充材料
                      </button>
                      <button
                        onClick={() => handleDecision('request_exception')}
                        className="px-3.5 py-2 text-xs font-medium text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-md"
                      >
                        发起管理层例外审批
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-xs text-slate-400">
              请在左侧选择一笔报销单查看完整审核依据
            </div>
          )}
        </div>
      </div>

      {/* 原始电子发票票面查验弹窗 */}
      {inspectInvoiceId && (() => {
        const inv = state.invoices.find((i) => i.id === inspectInvoiceId);
        if (!inv) return null;
        const linkedItems = state.expenseItems.filter((it) => it.invoiceId === inv.id);
        const dupOrigin = inv.duplicateOfInvoiceId
          ? state.invoices.find((i) => i.id === inv.duplicateOfInvoiceId)
          : state.invoices.find(
              (other) =>
                other.id !== inv.id &&
                other.invoiceCode === inv.invoiceCode &&
                other.invoiceNumber === inv.invoiceNumber
            );
        const dupOriginRbm = dupOrigin
          ? state.reimbursements.find((r) =>
              state.expenseItems.some(
                (it) => r.expenseItemIds.includes(it.id) && it.invoiceId === dupOrigin.id
              )
            )
          : undefined;

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
            onClick={() => setInspectInvoiceId(null)}
          >
            <div
              className="bg-white border border-slate-200 rounded-lg max-w-xl w-full shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-blue-700">原始电子发票票面查验</div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5">
                    {inv.typeLabel} · <span className="font-mono">{inv.invoiceNumber}</span>
                  </div>
                </div>
                <button
                  onClick={() => setInspectInvoiceId(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100"
                  aria-label="关闭发票查验"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                {inv.verificationStatus === 'duplicate' && (
                  <div className="p-3 rounded border border-rose-200 bg-rose-50/70 text-rose-900 space-y-1">
                    <div className="font-semibold">
                      重复发票强控预警：发票代码 {inv.invoiceCode} / 号码 {inv.invoiceNumber} 已在系统存在报销记录
                    </div>
                    {dupOriginRbm && (
                      <div>
                        原已报销单据：<span className="font-mono font-semibold">{dupOriginRbm.code}</span>（{dupOriginRbm.title} · {formatCNY(dupOriginRbm.totalAmount)}）
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 p-3.5 rounded border border-slate-200 bg-slate-50/50">
                  <div>
                    <div className="text-slate-400">发票代码 / 号码</div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5">
                      {inv.invoiceCode} / {inv.invoiceNumber}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">开票日期 / 查验状态</div>
                    <div className="font-mono text-slate-900 mt-0.5">
                      {inv.issueDate} · {inv.verificationStatus === 'duplicate' ? '重复拦截' : '税务总局验真通过'}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-slate-400">销方名称与纳税人识别号</div>
                    <div className="font-medium text-slate-900 mt-0.5">{inv.sellerName}</div>
                    <div className="font-mono text-slate-500">{inv.sellerTaxId}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-slate-400">购方抬头</div>
                    <div className="font-medium text-slate-900 mt-0.5">{inv.buyerName}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">不含税金额 / 进项税额</div>
                    <div className="font-mono tabular-nums text-slate-900 mt-0.5">
                      {formatCNY(inv.amount, true)} / {formatCNY(inv.taxAmount, true)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">价税合计 / OCR 置信度</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                      {formatCNY(inv.totalAmount, true)}（OCR {Math.round(inv.ocrConfidence * 100)}%）
                    </div>
                  </div>
                </div>

                <div>
                  <div className="font-semibold text-slate-900 mb-1.5">
                    关联费用明细 ({linkedItems.length}) · 原始文件：{inv.fileName}
                  </div>
                  <div className="space-y-1.5">
                    {linkedItems.map((it) => {
                      const cat = state.categories.find((c) => c.id === it.categoryId);
                      return (
                        <div
                          key={it.id}
                          className="px-3 py-2 rounded border border-slate-200 flex items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-mono text-slate-500 mr-1.5">{it.code}</span>
                            <span className="font-medium text-slate-900">{it.merchant}</span>
                            <span className="text-slate-500 ml-1.5">({cat?.name})</span>
                          </div>
                          <span className="font-mono tabular-nums font-semibold text-slate-900">
                            {formatCNY(it.amount, true)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                {activeRbm ? (
                  <button
                    onClick={() => {
                      setInspectInvoiceId(null);
                      openTraceModal(activeRbm.businessEventId);
                    }}
                    className="text-blue-700 hover:underline inline-flex items-center gap-1"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>打开 10 步端到端业务事件追溯</span>
                  </button>
                ) : (
                  <span />
                )}
                <button
                  onClick={() => setInspectInvoiceId(null)}
                  className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg shadow-xs font-medium transition-colors"
                >
                  关闭查验
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export const FinanceWorkbenchPage: React.FC = () => {
  const { state, setActivePage } = usePlatform();

  const pendingAudit = state.reimbursements.filter((r) => r.status === 'pending_finance');
  const pendingAccounting = state.reimbursements.filter(
    (r) => r.status === 'approved_for_accounting'
  );
  const pendingPayments = state.payments.filter(
    (p) => p.status === 'pending' || p.status === 'processing'
  );
  const activePolicies = state.policies.filter((p) => p.status === 'active');

  return (
    <div className="space-y-6">
      <PageHeader
        title="财务工作台"
        subtitle="财务负责规则治理与异常专业判断，确定性校验、数据关联、制证与付款归档由三大引擎自动化执行。"
        actions={
          <>
            <button
              onClick={() => setActivePage('fin-rules')}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
            >
              配置费用规则中心
            </button>
            <button
              onClick={() => setActivePage('fin-audit')}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-xs transition-colors whitespace-nowrap"
            >
              进入费用审核 ({pendingAudit.length})
            </button>
          </>
        }
      />

      <MetricStrip
        items={[
          { label: '待财务审核', value: `${pendingAudit.length} 笔`, subtext: '高风险优先排序' },
          {
            label: '待会计核算制证',
            value: `${pendingAccounting.length} 笔`,
            subtext: '支持借款冲销与分摊',
          },
          {
            label: '待执行银企付款',
            value: `${pendingPayments.length} 笔`,
            subtext: formatCNY(pendingPayments.reduce((s, p) => s + p.amount, 0)),
          },
          {
            label: '生效费用制度',
            value: `${activePolicies.length} 条`,
            subtext: '规则引擎实时生效',
          },
          {
            label: '已归档电子档案',
            value: `${state.archiveRecords.length} 卷`,
            subtext: '30年合规防篡改',
            tone: 'success',
          },
          {
            label: '重复发票拦截',
            value: `${state.invoices.filter((i) => i.verificationStatus === 'duplicate').length} 张`,
            subtext: '避免资金直接损失',
            tone: 'danger',
          },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {[
          {
            title: '1. 异常处理与风险审核',
            desc: `当前有 ${pendingAudit.filter((r) => r.riskLevel === 'high').length} 笔高风险单据（含重复发票、北京住宿超标、峰会超预算）以及 ${pendingAudit.filter((r) => r.riskLevel === 'low').length} 笔可批量通过的低风险单据。`,
            cta: '打开费用审核工作台',
            page: 'fin-audit' as const,
          },
          {
            title: '2. 费用制度与预算治理',
            desc: '可视化配置差旅、住宿、招待、预算控制规则，并通过规则测试沙箱实时模拟单据验证执行依据。',
            cta: '打开费用规则中心',
            page: 'fin-rules' as const,
          },
          {
            title: '3. 核算制证、付款与电子档案',
            desc: `已有 ${pendingAccounting.length} 笔审核通过单据等待制证，${pendingPayments.length} 笔付款单待银企直联打款并自动归档。`,
            cta: '进入财务核算与付款',
            page: 'fin-accounting' as const,
          },
        ].map((card) => (
          <div
            key={card.title}
            className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{card.title}</h3>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">{card.desc}</p>
            </div>
            <button
              onClick={() => setActivePage(card.page)}
              className="text-xs font-medium text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 self-start"
            >
              <span>{card.cta}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export const RiskManagementPage: React.FC = () => {
  const { state, setActivePage } = usePlatform();

  const riskEvents = [
    ...state.reimbursements
      .filter((r) => r.hasDuplicateInvoice)
      .map((r) => ({
        id: `rk-dup-${r.id}`,
        level: '高危' as const,
        type: '重复发票报销拦截',
        code: r.code,
        title: r.title,
        amount: r.totalAmount,
        rule: 'SYS-DUP-01 数电票唯一性防重规则',
        targetPage: 'fin-audit' as const,
      })),
    ...state.reimbursements
      .filter((r) => r.isOverBudget)
      .map((r) => ({
        id: `rk-bdg-${r.id}`,
        level: '高危' as const,
        type: '超部门/项目预算预警',
        code: r.code,
        title: r.title,
        amount: r.totalAmount,
        rule: 'RULE-BDG-CTRL 预算控制规则',
        targetPage: 'fin-budgets' as const,
      })),
    ...state.reimbursements
      .filter((r) => r.isOverStandard)
      .map((r) => ({
        id: `rk-std-${r.id}`,
        level: '中危' as const,
        type: '差旅住宿/招待超标准',
        code: r.code,
        title: r.title,
        amount: r.totalAmount,
        rule: 'RULE-HTL-BJ-M1 / RULE-HOSP-PERCAP',
        targetPage: 'fin-audit' as const,
      })),
    ...state.approvals
      .filter((a) => a.isTimeout && a.status === 'pending')
      .map((a) => ({
        id: `rk-to-${a.id}`,
        level: '中危' as const,
        type: '审批超时 SLA 预警',
        code: a.targetCode,
        title: a.targetTitle,
        amount: 0,
        rule: '工作流引擎 24h SLA 监控',
        targetPage: 'mgr-approvals' as const,
      })),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="风险管理中心"
        subtitle="实时汇总全集团重复发票、超标准费用、超预算异常与审批超时事件，支持直达处置。"
      />

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <th className="px-4 py-3 font-medium">风险等级</th>
              <th className="px-4 py-3 font-medium">风险类型</th>
              <th className="px-4 py-3 font-medium">关联单据</th>
              <th className="px-4 py-3 font-medium">触发规则依据</th>
              <th className="px-4 py-3 font-medium text-right">涉及金额</th>
              <th className="px-4 py-3 font-medium text-right">处置</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {riskEvents.map((ev) => (
              <tr key={ev.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <StatusLabel
                    label={ev.level}
                    tone={ev.level === '高危' ? 'danger' : 'warning'}
                  />
                </td>
                <td className="px-4 py-3 font-medium text-slate-900">{ev.type}</td>
                <td className="px-4 py-3">
                  <div className="font-mono text-slate-500">{ev.code}</div>
                  <div className="text-slate-800">{ev.title}</div>
                </td>
                <td className="px-4 py-3 text-slate-600">{ev.rule}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                  {ev.amount > 0 ? formatCNY(ev.amount) : '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => setActivePage(ev.targetPage)}
                    className="text-blue-700 hover:underline font-medium"
                  >
                    立即处理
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
