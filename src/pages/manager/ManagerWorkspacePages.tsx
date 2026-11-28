import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Clock,
  Forward,
  GitBranch,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MetricStrip, PageHeader, StatusLabel, formatCNY } from '../../components/ui/CommonUI';
import { BudgetProgressBar } from '../../components/ui/BudgetProgressBar';
import { DepartmentBudgetUtilization } from '../../components/charts/DepartmentBudgetUtilization';
import {
  analyzeReimbursementFraudSignals,
  getFraudSummary,
  getReimbursableAmount,
} from '../../engines/fraudDetectionEngine';
import { evaluateManagerBatchEligibility } from '../../engines/v15WorkflowHelpers';
import { usePlatform } from '../../store/PlatformContext';

export const ManagerApprovalsPage: React.FC = () => {
  const { state, decideApproval, batchApproveManagerReimbursements, openTraceModal } = usePlatform();

  const [tab, setTab] = useState<'pending' | 'low_risk' | 'done'>('pending');
  const [scopeFilter, setScopeFilter] = useState<'mine' | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string>(
    state.approvals.find((a) => a.status === 'pending')?.id || state.approvals[0]?.id || ''
  );
  const [comment, setComment] = useState('');
  const [delegateId, setDelegateId] = useState('emp-09');
  const [selectedBatchRbmIds, setSelectedBatchRbmIds] = useState<string[]>([]);
  const [batchComment, setBatchComment] = useState('');
  const [batchBanner, setBatchBanner] = useState<{
    approvedCount: number;
    skipped: Array<{ id: string; code: string; reason: string }>;
  } | null>(null);

  const scopedApprovals =
    scopeFilter === 'mine'
      ? state.approvals.filter((a) => a.approverId === state.currentUserId)
      : state.approvals;

  // 为每条待审批单据计算批量审批资格、可用预算与反欺诈摘要
  const approvalMetaMap = useMemo(() => {
    const map = new Map<
      string,
      {
        rbm?: (typeof state.reimbursements)[number];
        budgetName?: string;
        projectLabel?: string;
        budgetAvail?: number;
        isOverBudget: boolean;
        coPayAmount: number;
        enterpriseAmount: number;
        fraudSignals: ReturnType<typeof analyzeReimbursementFraudSignals>;
        fraudSummary: ReturnType<typeof getFraudSummary>;
        batchEligibility: { eligible: boolean; reason?: string };
      }
    >();

    scopedApprovals.forEach((apr) => {
      const rbm =
        apr.targetType === 'reimbursement' || apr.targetType === 'exception_approval'
          ? state.reimbursements.find((r) => r.id === apr.targetId)
          : undefined;
      const req =
        apr.targetType === 'expense_request'
          ? state.expenseRequests.find((r) => r.id === apr.targetId)
          : undefined;
      const contract =
        apr.targetType === 'purchase_contract'
          ? state.purchaseContracts.find((c) => c.id === apr.targetId)
          : undefined;
      const saas =
        apr.targetType === 'saas_renewal' || apr.targetType === 'saas_new'
          ? state.saasSubscriptions.find((s) => s.id === apr.targetId)
          : undefined;

      const budgetId = rbm?.budgetId || req?.budgetId || contract?.budgetId || saas?.budgetId;
      const budget = state.budgets.find((b) => b.id === budgetId);
      const projectId = rbm?.projectId || req?.projectId || contract?.projectId || saas?.projectId;
      const project = state.projects.find((p) => p.id === projectId);
      const budgetAvail = budget
        ? budget.totalAmount - budget.reservedAmount - budget.usedAmount
        : undefined;

      const rbmItems = rbm
        ? state.expenseItems.filter((i) => rbm.expenseItemIds.includes(i.id))
        : [];
      const rbmInvoices = rbm
        ? state.invoices.filter((inv) => rbmItems.some((i) => i.invoiceId === inv.id))
        : [];
      const fraudSignals = rbm
        ? analyzeReimbursementFraudSignals({
            reimbursement: rbm,
            items: rbmItems,
            invoices: rbmInvoices,
            allInvoices: state.invoices,
            allItems: state.expenseItems,
            allEvents: state.businessEvents,
            allEmployees: state.employees,
            allTransactions: state.transactions,
          })
        : [];
      const fraudSummary = getFraudSummary(fraudSignals);
      const batchEligibility =
        apr.status === 'pending' && rbm
          ? evaluateManagerBatchEligibility(rbm, state)
          : { eligible: false, reason: rbm ? '单据已处理' : '非个人报销审批单，请单笔确认' };

      const coPayAmount = rbm?.employeeCoPayAmount || 0;
      const enterpriseAmount = rbm
        ? getReimbursableAmount(rbm)
        : req?.totalEstimatedAmount ?? contract?.totalAmount ?? saas?.amount ?? 0;

      map.set(apr.id, {
        rbm,
        budgetName: budget?.name,
        projectLabel: project ? `${project.code} ${project.name}` : undefined,
        budgetAvail,
        isOverBudget: Boolean(rbm?.isOverBudget || (budgetAvail !== undefined && budgetAvail < 0)),
        coPayAmount,
        enterpriseAmount,
        fraudSignals,
        fraudSummary,
        batchEligibility,
      });
    });

    return map;
  }, [scopedApprovals, state]);

  const lowRiskPendingApprovals = useMemo(
    () =>
      scopedApprovals.filter(
        (a) => a.status === 'pending' && approvalMetaMap.get(a.id)?.batchEligibility.eligible
      ),
    [scopedApprovals, approvalMetaMap]
  );

  const list = scopedApprovals.filter((a) => {
    if (tab === 'pending') return a.status === 'pending';
    if (tab === 'low_risk') {
      return a.status === 'pending' && Boolean(approvalMetaMap.get(a.id)?.batchEligibility.eligible);
    }
    return a.status !== 'pending';
  });
  const activeApr = list.find((a) => a.id === selectedId) || list[0];

  const eligibleRbmIds = useMemo(
    () =>
      lowRiskPendingApprovals
        .map((a) => approvalMetaMap.get(a.id)?.rbm?.id)
        .filter((id): id is string => Boolean(id)),
    [lowRiskPendingApprovals, approvalMetaMap]
  );

  const toggleBatchSelect = (rbmId: string) => {
    setSelectedBatchRbmIds((prev) =>
      prev.includes(rbmId) ? prev.filter((id) => id !== rbmId) : [...prev, rbmId]
    );
  };

  const handleToggleSelectAllLowRisk = () => {
    if (
      eligibleRbmIds.length > 0 &&
      eligibleRbmIds.every((id) => selectedBatchRbmIds.includes(id))
    ) {
      setSelectedBatchRbmIds([]);
    } else {
      setSelectedBatchRbmIds(eligibleRbmIds);
    }
  };

  const handleBatchApprove = () => {
    const targets = selectedBatchRbmIds.length > 0 ? selectedBatchRbmIds : eligibleRbmIds;
    if (targets.length === 0) return;
    const res = batchApproveManagerReimbursements(targets, batchComment.trim() || undefined);
    setBatchBanner({ approvedCount: res.approvedIds.length, skipped: res.skipped });
    setSelectedBatchRbmIds([]);
    setBatchComment('');
  };

  const context = useMemo(() => {
    if (!activeApr) return null;
    const applicant = state.employees.find((e) => e.id === activeApr.applicantId);
    const assignedApprover = state.employees.find((e) => e.id === activeApr.approverId);
    const req =
      activeApr.targetType === 'expense_request'
        ? state.expenseRequests.find((r) => r.id === activeApr.targetId)
        : undefined;
    const rbm =
      activeApr.targetType === 'reimbursement' || activeApr.targetType === 'exception_approval'
        ? state.reimbursements.find((r) => r.id === activeApr.targetId)
        : undefined;
    const contract =
      activeApr.targetType === 'purchase_contract'
        ? state.purchaseContracts.find((c) => c.id === activeApr.targetId)
        : undefined;
    const saas =
      activeApr.targetType === 'saas_renewal' || activeApr.targetType === 'saas_new'
        ? state.saasSubscriptions.find((s) => s.id === activeApr.targetId)
        : undefined;
    const cardTxn =
      activeApr.targetType === 'card_exception'
        ? state.transactions.find((t) => t.id === activeApr.targetId)
        : undefined;

    const eventId =
      req?.businessEventId ||
      rbm?.businessEventId ||
      contract?.businessEventId ||
      saas?.businessEventId ||
      cardTxn?.businessEventId;
    const event = state.businessEvents.find((e) => e.id === eventId);
    const budgetId =
      req?.budgetId || rbm?.budgetId || contract?.budgetId || saas?.budgetId || cardTxn?.budgetId;
    const budget = state.budgets.find((b) => b.id === budgetId);
    const projectId =
      req?.projectId || rbm?.projectId || contract?.projectId || saas?.projectId;
    const project = state.projects.find((p) => p.id === projectId);
    const saasContract = saas?.contractId
      ? state.purchaseContracts.find((c) => c.id === saas.contractId)
      : undefined;
    const reqReservation =
      req?.budgetReservationId || contract?.budgetReservationId || saasContract?.budgetReservationId
        ? state.budgetReservations.find(
            (br) =>
              br.id ===
              (req?.budgetReservationId || contract?.budgetReservationId || saasContract?.budgetReservationId)
          )
        : saas
        ? state.budgetReservations.find((br) => br.businessEventId === saas.businessEventId)
        : undefined;
    const isAlreadyReserved = Boolean(
      (req || contract || saas) && reqReservation && reqReservation.status === 'active'
    );
    const amount =
      req?.totalEstimatedAmount ??
      rbm?.totalAmount ??
      contract?.totalAmount ??
      (activeApr.targetType === 'saas_renewal' ? saas?.pendingRenewal?.proposedAmount : undefined) ??
      saas?.amount ??
      cardTxn?.amount ??
      0;
    const avail = budget ? budget.totalAmount - budget.reservedAmount - budget.usedAmount : 0;
    const isBudgetOverrun = isAlreadyReserved
      ? avail < 0
      : rbm
      ? rbm.isOverBudget
      : activeApr.targetType === 'saas_renewal' && saas?.pendingRenewal
      ? !saas.pendingRenewal.budgetCheckPassed
      : avail < amount;

    const purposeText =
      req?.purpose ||
      rbm?.exceptionReason ||
      (contract ? `${contract.title}（${contract.paymentScheduleLabel}）` : '') ||
      (activeApr.targetType === 'saas_new' && saas
        ? `新购 SaaS 软件订阅申请：${saas.softwareName}（${saas.categoryLabel} · ${saas.seatCount} 席 · ${saas.billingCycle === 'annual' ? '年付' : saas.billingCycle === 'quarterly' ? '季付' : '月付'} · 周期 ${saas.startDate} 至 ${saas.endDate}）`
        : '') ||
      (saas?.pendingRenewal
        ? `SaaS 续费申请：${saas.softwareName}（席位 ${saas.pendingRenewal.previousSeats} → ${saas.pendingRenewal.proposedSeats}，金额 ${formatCNY(saas.pendingRenewal.previousAmount)} → ${formatCNY(saas.pendingRenewal.proposedAmount)}），原因：${saas.pendingRenewal.reason}`
        : '') ||
      (cardTxn
        ? `企业卡异常例外申请：${cardTxn.merchant}（${cardTxn.sourceLabel}），说明：${cardTxn.businessNote || cardTxn.conflictDetail || '需管理层审批'}`
        : '') ||
      event?.purpose;

    const standardText = req
      ? req.estimatedBreakdown.map((b) => `${b.label}(${b.standardHint})`).join('；')
      : contract
      ? `供应商采购合同总额 ${formatCNY(contract.totalAmount)}，分期计划：${contract.paymentScheduleLabel}`
      : activeApr.targetType === 'saas_new' && saas
      ? `新购软件订阅金额 ${formatCNY(saas.amount)}（已实时预占预算），生效周期 ${saas.startDate} 至 ${saas.endDate}，审批通过后将激活订阅并可办理首期付款入待摊`
      : saas?.pendingRenewal
      ? saas.pendingRenewal.ruleWarnings.length > 0
        ? saas.pendingRenewal.ruleWarnings.join('；')
        : `当前活跃席位率 ${saas.usageRatePct}%（${saas.activeSeatCount}/${saas.seatCount}），续费周期 ${saas.pendingRenewal.newStartDate} 至 ${saas.pendingRenewal.newEndDate}`
      : cardTxn
      ? cardTxn.conflictDetail || '企业卡单笔或商户规则命中例外审查'
      : rbm?.isOverStandard
      ? '存在超出标准费用项，需管理层依据业务产出做例外裁量'
      : '各项明细均在职级与城市费用标准内';

    const rbmItems = rbm
      ? state.expenseItems.filter((i) => rbm.expenseItemIds.includes(i.id))
      : [];
    const rbmInvoices = rbm
      ? state.invoices.filter((inv) => rbmItems.some((i) => i.invoiceId === inv.id))
      : [];
    const fraudSignals = rbm
      ? analyzeReimbursementFraudSignals({
          reimbursement: rbm,
          items: rbmItems,
          invoices: rbmInvoices,
          allInvoices: state.invoices,
          allItems: state.expenseItems,
          allEvents: state.businessEvents,
          allEmployees: state.employees,
          allTransactions: state.transactions,
        })
      : [];
    const coPayAmount = rbm?.employeeCoPayAmount || 0;
    const enterpriseAmount = rbm ? getReimbursableAmount(rbm) : amount;
    const standardLimitTotal = rbmItems.reduce(
      (s, i) => s + (i.standardLimitAmount ?? i.reimbursableAmount ?? i.amount),
      0
    );

    const riskWarnings = [
      rbm?.isOverBudget || isBudgetOverrun ? '超出部门可用预算' : '',
      rbm?.isOverStandard ? '命中差旅/招待超标例外规则' : '',
      ...fraudSignals.map((f) => `[${f.code}] ${f.title}：${f.detail}`),
      cardTxn?.conflictDetail ? `企业卡风控冲突：${cardTxn.conflictDetail}` : '',
      saas?.pendingRenewal && saas.usageRatePct < 60
        ? `低利用率订阅预警（活跃率仅 ${saas.usageRatePct}%，低于 60% 阈值）`
        : '',
      activeApr.isTimeout ? '审批已超过24小时SLA' : '',
    ].filter(Boolean);

    return {
      applicant,
      assignedApprover,
      req,
      rbm,
      contract,
      saas,
      cardTxn,
      event,
      budget,
      project,
      amount,
      coPayAmount,
      enterpriseAmount,
      standardLimitTotal,
      fraudSignals,
      avail,
      isAlreadyReserved,
      isBudgetOverrun,
      purposeText,
      standardText,
      riskWarnings,
    };
  }, [activeApr, state]);

  const handleDecision = (decision: 'approved' | 'rejected' | 'delegated' | 'need_info') => {
    if (!activeApr) return;
    const defaultComments = {
      approved: '业务背景清晰、客户推进目标明确，符合部门预算安排，同意通过',
      rejected: '业务必要性不足或超出当前预算控制线，予以拒绝',
      delegated: '因跨区域业务归属，转交相关总监协同审批',
      need_info: '请补充具体拜访议程与客户预期收益说明',
    };
    decideApproval(
      activeApr.id,
      decision,
      comment.trim() || defaultComments[decision],
      decision === 'delegated' ? delegateId : undefined
    );
    setComment('');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="审批管理"
        subtitle="管理者审批不仅看金额，更同步呈现业务背景、费用用途、预算影响、费用标准、风险提示与系统建议。"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
          <button
            onClick={() => setTab('pending')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
              tab === 'pending' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            待审批 ({scopedApprovals.filter((a) => a.status === 'pending').length})
          </button>
          <button
            onClick={() => setTab('low_risk')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors inline-flex items-center gap-1.5 ${
              tab === 'low_risk' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-teal-600" />
            <span>低风险合规单 ({lowRiskPendingApprovals.length} 笔)</span>
          </button>
          <button
            onClick={() => setTab('done')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
              tab === 'done' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            已处理记录 ({scopedApprovals.filter((a) => a.status !== 'pending').length})
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md text-xs">
          <button
            onClick={() => setScopeFilter('mine')}
            className={`px-2.5 py-1 rounded transition-colors ${
              scopeFilter === 'mine' ? 'bg-white text-slate-900 font-medium shadow-xs' : 'text-slate-600'
            }`}
          >
            仅看指派给我的 ({state.approvals.filter((a) => a.approverId === state.currentUserId && a.status === 'pending').length})
          </button>
          <button
            onClick={() => setScopeFilter('all')}
            className={`px-2.5 py-1 rounded transition-colors ${
              scopeFilter === 'all' ? 'bg-white text-slate-900 font-medium shadow-xs' : 'text-slate-600'
            }`}
          >
            全部审批节点（含多级财务/CFO）
          </button>
        </div>
      </div>

      {/* 管理者低风险批量审批工具条（高危/假票/超标例外单强制禁用勾选） */}
      {tab !== 'done' && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={
                  eligibleRbmIds.length > 0 &&
                  eligibleRbmIds.every((id) => selectedBatchRbmIds.includes(id))
                }
                disabled={eligibleRbmIds.length === 0}
                onChange={handleToggleSelectAllLowRisk}
                className="rounded border-slate-300"
              />
              <span>全选低风险合规单 ({eligibleRbmIds.length} 笔可批)</span>
            </label>
            <span className="text-slate-500">
              安全红线：高风险、假票篡改、重票、超预算或超标例外单强制人工逐笔审核，禁止批量放行。
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              type="text"
              value={batchComment}
              onChange={(e) => setBatchComment(e.target.value)}
              placeholder="批量审批意见（选填）..."
              className="w-48 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
            />
            <button
              type="button"
              disabled={eligibleRbmIds.length === 0}
              onClick={handleBatchApprove}
              className="px-3.5 py-1.5 font-medium bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>
                一键批量通过 (
                {selectedBatchRbmIds.length > 0
                  ? selectedBatchRbmIds.length
                  : eligibleRbmIds.length}
                )
              </span>
            </button>
          </div>
        </div>
      )}

      {batchBanner && (
        <div className="bg-teal-50/60 border border-teal-200 rounded-lg px-4 py-3 text-xs flex items-start justify-between gap-3">
          <div className="space-y-1 text-teal-950">
            <div className="font-semibold">
              批量审批已执行：成功通过 {batchBanner.approvedCount} 笔低风险合规报销单（已流转至财务审核）
              {batchBanner.skipped.length > 0 ? `，拦截跳过 ${batchBanner.skipped.length} 笔` : ''}。
            </div>
            {batchBanner.skipped.length > 0 && (
              <div className="text-amber-900">
                跳过明细：{batchBanner.skipped.map((s) => `${s.code}（${s.reason}）`).join('；')}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setBatchBanner(null)}
            className="text-slate-500 hover:text-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 审批列表：单行直接透出预算可用额、自付差额与 AI 风控标签 */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {list.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">当前无待处理审批事项</div>
          ) : (
            list.map((apr) => {
              const emp = state.employees.find((e) => e.id === apr.applicantId);
              const isSel = activeApr?.id === apr.id;
              const meta = approvalMetaMap.get(apr.id);
              const rbm = meta?.rbm;
              const canBatch = Boolean(meta?.batchEligibility.eligible && rbm);
              const isChecked = Boolean(rbm && selectedBatchRbmIds.includes(rbm.id));
              const hasCriticalFraud = Boolean(meta?.fraudSummary.hasCritical);

              return (
                <div
                  key={apr.id}
                  onClick={() => setSelectedId(apr.id)}
                  className={`w-full text-left p-4 cursor-pointer transition-colors ${
                    isSel ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {apr.status === 'pending' && rbm && (
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={!canBatch}
                        title={
                          canBatch
                            ? '可勾选批量通过'
                            : `不可批量审批：${meta?.batchEligibility.reason || '需人工逐笔复核'}`
                        }
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleBatchSelect(rbm.id)}
                        className="mt-1 rounded border-slate-300 disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-slate-500">{apr.targetCode}</span>
                        {apr.isTimeout && apr.status === 'pending' ? (
                          <StatusLabel label="审批已超时" tone="danger" />
                        ) : apr.status === 'pending' ? (
                          <StatusLabel label="待审批" tone="info" />
                        ) : (
                          <StatusLabel
                            label={
                              apr.status === 'approved'
                                ? '已通过'
                                : apr.status === 'rejected'
                                ? '已拒绝'
                                : '已转交/退回'
                            }
                            tone={
                              apr.status === 'approved'
                                ? 'success'
                                : apr.status === 'rejected'
                                ? 'danger'
                                : 'warning'
                            }
                          />
                        )}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-1 truncate">
                        {apr.targetTitle}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 flex items-center justify-between gap-2">
                        <span className="truncate">
                          {emp?.name} · {apr.stepName}
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                          {formatCNY(meta?.enterpriseAmount || 0)}
                        </span>
                      </div>

                      {/* 上下文直接透出：1) 项目/预算可用额 2) 自付差额 3) AI 风控标签 */}
                      <div className="mt-2 pt-2 border-t border-slate-100 space-y-1 text-xs">
                        {(meta?.projectLabel || meta?.budgetName) && (
                          <div className="flex items-center justify-between gap-2 text-slate-600">
                            <span className="truncate">
                              {meta.projectLabel || meta.budgetName}
                            </span>
                            {meta.budgetAvail !== undefined && (
                              <span
                                className={`tabular-nums shrink-0 font-medium ${
                                  meta.isOverBudget ? 'text-rose-700' : 'text-emerald-700'
                                }`}
                              >
                                预算可用 {formatCNY(meta.budgetAvail)}
                              </span>
                            )}
                          </div>
                        )}
                        {meta && meta.coPayAmount > 0 && (
                          <div className="text-teal-800 tabular-nums font-medium">
                            已选个人自付差额 {formatCNY(meta.coPayAmount)} · 企业实报{' '}
                            {formatCNY(meta.enterpriseAmount)}
                          </div>
                        )}
                        {rbm && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <span
                                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                  hasCriticalFraud || rbm.riskLevel === 'high'
                                    ? 'bg-rose-600'
                                    : rbm.isOverStandard ||
                                      rbm.isOverBudget ||
                                      (meta?.fraudSignals.length || 0) > 0
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-600'
                                }`}
                              />
                              <span
                                className={
                                  hasCriticalFraud || rbm.riskLevel === 'high'
                                    ? 'text-rose-700'
                                    : rbm.isOverStandard ||
                                      rbm.isOverBudget ||
                                      (meta?.fraudSignals.length || 0) > 0
                                    ? 'text-amber-800'
                                    : 'text-emerald-700'
                                }
                              >
                                {hasCriticalFraud
                                  ? `反欺诈高危 (${meta?.fraudSignals.length} 项异常 · 禁止批审)`
                                  : canBatch
                                  ? '低风险合规 · 可批量通过'
                                  : `需单笔复核 (${meta?.batchEligibility.reason || '例外事项'})`}
                              </span>
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 右侧 6 维管理审批决策视图 */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {activeApr && context ? (
            <>
              <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono">{activeApr.targetCode}</span>
                    <span>·</span>
                    <span>{activeApr.stepName}</span>
                    {activeApr.isTimeout && (
                      <>
                        <span>·</span>
                        <span className="text-rose-700 font-medium inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> 超出 24h SLA
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 mt-1">
                    {activeApr.targetTitle}
                  </h2>
                  <div className="text-xs text-slate-500 mt-1">
                    申请人：{context.applicant?.name}（{context.applicant?.title} ·{' '}
                    {context.applicant?.jobLevelLabel}）
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-[11px] text-slate-400">
                      {context.coPayAmount > 0 ? '企业实报金额' : '涉及金额'}
                    </div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                      {formatCNY(context.enterpriseAmount)}
                    </div>
                    {context.coPayAmount > 0 && (
                      <div className="text-xs text-amber-800 tabular-nums">
                        票面 {formatCNY(context.amount)} · 自付差额 {formatCNY(context.coPayAmount)}
                      </div>
                    )}
                  </div>
                  {context.event && (
                    <button
                      onClick={() => context.event && openTraceModal(context.event.id)}
                      className="px-3 py-1.5 text-xs font-medium text-teal-700 border border-teal-200 rounded-md hover:bg-teal-50 inline-flex items-center gap-1 transition-colors"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      <span>全链路</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 场景七 6大决策维度 */}
              <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-900">1. 业务背景与目标客户</div>
                  <p className="text-slate-600 leading-relaxed">
                    {context.event
                      ? `${context.event.title}（${context.event.destinationCity || '本地'} · ${context.event.startDate} 至 ${context.event.endDate}），关联客户：${context.event.customerName || '内部专项'}`
                      : '常规部门业务费用'}
                  </p>
                  {context.project && (
                    <div className="text-slate-500">
                      关联项目：{context.project.code} {context.project.name}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-900">2. 费用用途与业务说明</div>
                  <p className="text-slate-600 leading-relaxed">{context.purposeText}</p>
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-900">3. 预算影响评估</div>
                  {context.budget ? (
                    <div className="text-slate-600 space-y-1 font-mono tabular-nums">
                      <div className="font-sans font-medium text-slate-800">{context.budget.name}</div>
                      <div>
                        预算总额 {formatCNY(context.budget.totalAmount)} · 当前剩余可用{' '}
                        <span
                          className={
                            context.isBudgetOverrun
                              ? 'text-rose-700 font-semibold'
                              : 'text-emerald-700 font-semibold'
                          }
                        >
                          {formatCNY(context.avail)}
                        </span>
                      </div>
                      <div className="font-sans text-xs text-slate-500">
                        {context.isAlreadyReserved
                          ? `本笔支出 ${formatCNY(context.enterpriseAmount)} 已实时预占预算（上方可用额已扣除本次占用，${context.isBudgetOverrun ? '已超预算' : '未超预算'}）`
                          : context.isBudgetOverrun
                          ? '本笔单据已超出部门可用预算，须管理层特批或财务调增预算'
                          : context.coPayAmount > 0
                          ? `预算仅按企业实报金额 ${formatCNY(context.enterpriseAmount)} 占用（员工自付差额不占部门预算）`
                          : '处于部门可用预算额度内'}
                      </div>
                    </div>
                  ) : (
                    <div className="text-slate-400">未关联预算池</div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-900">4. 费用标准与规则核对</div>
                  <div className="text-slate-600">{context.standardText}</div>
                  {context.coPayAmount > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 tabular-nums text-xs">
                      <div>
                        <span className="text-slate-500">票面原额：</span>
                        <span className="font-medium text-slate-900">{formatCNY(context.amount)}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">政策限额：</span>
                        <span className="font-medium text-slate-900">
                          {formatCNY(context.standardLimitTotal)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">个人自付：</span>
                        <span className="font-medium text-amber-800">
                          {formatCNY(context.coPayAmount)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">企业实报：</span>
                        <span className="font-semibold text-teal-800">
                          {formatCNY(context.enterpriseAmount)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-900">5. 风险提示与反欺诈体检</div>
                  <div className="text-slate-600 space-y-1.5">
                    {context.riskWarnings.length > 0 ? (
                      context.riskWarnings.map((warn, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                          <span className="text-slate-800">{warn}</span>
                        </div>
                      ))
                    ) : (
                      <div className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>无超预算、无重复发票、无假票篡改/连号拆单或禁刷商户风险</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-900">6. 系统决策建议</div>
                  <div className="text-teal-900">
                    {context.fraudSignals.some((s) => s.severity === 'block' || s.severity === 'high')
                      ? '检测到高危假票篡改、敏感烟酒或连号拆单风险，已禁止批量审批，建议驳回或要求财务人工深核原始凭证。'
                      : context.isBudgetOverrun
                      ? '建议审批前确认是否由财务同步调剂追加部门预算，避免后续核销受阻。'
                      : context.cardTxn?.conflictDetail
                      ? '该笔企业卡消费命中风控限制，建议核实业务必要性与凭证后再决定是否特批。'
                      : context.saas?.pendingRenewal && context.saas.usageRatePct < 60
                      ? '该订阅席位利用率低于 60% 预警线，建议评估缩减席位或终止续费以优化 SaaS 成本。'
                      : context.coPayAmount > 0
                      ? '员工已选择个人承担超标差额，企业仅按政策标准实报，建议批准通过。'
                      : '各项费用标准与预算占用校验正常，建议批准通过以保障业务推进节奏。'}
                  </div>
                </div>
              </div>

              {/* 审批操作区 */}
              {activeApr.status === 'pending' ? (
                <div className="p-5 bg-slate-50 space-y-3 text-xs">
                  <input
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="填写审批意见（选填，留空将写入标准审批记录）..."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleDecision('approved')}
                        className="px-4 py-2 font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>批准通过</span>
                      </button>
                      <button
                        onClick={() => handleDecision('rejected')}
                        className="px-4 py-2 font-medium bg-rose-700 hover:bg-rose-800 text-white rounded-md inline-flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>拒绝</span>
                      </button>
                      <button
                        onClick={() => handleDecision('need_info')}
                        className="px-3.5 py-2 font-medium text-amber-800 bg-white border border-amber-300 hover:bg-amber-50 rounded-md"
                      >
                        要求补充材料
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <select
                        value={delegateId}
                        onChange={(e) => setDelegateId(e.target.value)}
                        className="px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                      >
                        {state.employees
                          .filter((e) => e.role === 'manager' && e.id !== state.currentUserId)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              转交 {m.name} ({m.title})
                            </option>
                          ))}
                      </select>
                      <button
                        onClick={() => handleDecision('delegated')}
                        className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded inline-flex items-center gap-1"
                      >
                        <Forward className="w-3.5 h-3.5" />
                        <span>转交</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-5 bg-slate-50 text-xs text-slate-600">
                  处理结果：<span className="font-semibold text-slate-900">{activeApr.status}</span> ·
                  处理意见：{activeApr.comment} · 时间：
                  <span className="font-mono">{activeApr.decidedAt}</span>
                </div>
              )}
            </>
          ) : (
            <div className="p-10 text-center text-xs text-slate-400">暂无选中审批单</div>
          )}
        </div>
      </div>
    </div>
  );
};

export const ExecutiveAnalyticsPage: React.FC<{
  mode: 'overview' | 'projects' | 'trends' | 'risk' | 'finance_analytics';
}> = ({ mode }) => {
  const { state, setActivePage } = usePlatform();

  const defaultPerspective: 'enterprise' | 'finance' | 'dept_project' =
    mode === 'finance_analytics'
      ? 'finance'
      : mode === 'projects'
      ? 'dept_project'
      : 'enterprise';
  const [perspective, setPerspective] = useState<'enterprise' | 'finance' | 'dept_project'>(
    defaultPerspective
  );

  useEffect(() => {
    setPerspective(defaultPerspective);
  }, [defaultPerspective]);

  const deptBudgets = state.budgets.filter((b) => b.dimension === 'department');
  const totalBudget = deptBudgets.reduce((s, b) => s + b.totalAmount, 0);
  const totalUsed = deptBudgets.reduce((s, b) => s + b.usedAmount, 0);
  const totalReserved = deptBudgets.reduce((s, b) => s + b.reservedAmount, 0);
  const totalAvailable = Math.max(0, totalBudget - totalUsed - totalReserved);
  const overallUtilPct = ((totalUsed + totalReserved) / Math.max(1, totalBudget)) * 100;

  // 全部费用与进项税实时聚合（100% 来源于 PlatformState，严格剔除重复/红冲/作废/封存无效票）
  const isValidTaxInvoice = (status: string) =>
    !['duplicate', 'red_flushed', 'voided', 'quarantined'].includes(status);

  const totalExpenseItemsAmount = state.expenseItems.reduce((s, i) => s + i.amount, 0);
  const totalTaxDeductible = state.invoices
    .filter((inv) => isValidTaxInvoice(inv.verificationStatus))
    .reduce((s, inv) => s + inv.taxAmount, 0);
  const totalInvoiceAmount = state.invoices
    .filter((inv) => isValidTaxInvoice(inv.verificationStatus))
    .reduce((s, inv) => s + inv.totalAmount, 0);

  const paidTotal = state.payments
    .filter((p) => p.status === 'paid')
    .reduce((s, p) => s + p.amount, 0);
  const pendingPayTotal = state.payments
    .filter((p) => p.status === 'pending' || p.status === 'processing')
    .reduce((s, p) => s + p.amount, 0);
  const failedPayCount = state.payments.filter((p) => p.status === 'failed').length;
  const openAdvanceTotal = state.employeeAdvances.reduce((s, a) => s + a.remainingAmount, 0);
  const duplicateBlockedAmount = state.invoices
    .filter((i) => i.verificationStatus === 'duplicate' || i.verificationStatus === 'quarantined')
    .reduce((s, i) => s + i.totalAmount, 0);

  const overStdCount = state.reimbursements.filter((r) => r.isOverStandard).length;
  const overBudgetCount = state.reimbursements.filter((r) => r.isOverBudget).length;
  const lowRiskCount = state.reimbursements.filter(
    (r) => r.riskLevel === 'low' && !r.hasDuplicateInvoice && !r.isOverStandard && !r.isOverBudget
  ).length;
  const autoPassRate =
    state.reimbursements.length > 0
      ? ((lowRiskCount / state.reimbursements.length) * 100).toFixed(0)
      : '0';

  // V1.2 四类企业支出模式统一净额口径（P0-E: 严格去重 SaaS-AP 与 SaaS-企业卡，严格扣减退款/冲减/撤销/提前终止）
  const personalReimbTotal = Number(
    state.reimbursements
      .filter((r) => !['rejected', 'withdrawn'].includes(r.status))
      .reduce((s, r) => s + r.totalAmount, 0)
      .toFixed(2)
  );
  const validCorpCardTxns = state.transactions.filter(
    (t) =>
      t.spendMode === 'corporate_card' &&
      !t.isVoided &&
      t.cardSettlementStatus !== 'voided'
  );
  const corpCardTotal = Number(
    Math.max(0, validCorpCardTxns.reduce((s, t) => s + t.amount, 0)).toFixed(2)
  );
  const corpCardPendingCnt = validCorpCardTxns.filter(
    (t) =>
      t.transactionKind !== 'refund' &&
      t.transactionKind !== 'partial_refund' &&
      t.cardSettlementStatus !== 'archived' &&
      t.cardSettlementStatus !== 'accounted' &&
      t.cardSettlementStatus !== 'refunded'
  ).length;
  const supplierApTotal = Number(
    state.accountsPayable
      .reduce((s, a) => s + Math.max(0, a.totalAmount - (a.offsetAmount || 0)), 0)
      .toFixed(2)
  );
  const supplierApPaid = Number(
    state.accountsPayable.reduce((s, a) => s + a.paidAmount, 0).toFixed(2)
  );
  const supplierApUnpaid = Number(
    state.accountsPayable.reduce((s, a) => s + a.unpaidAmount, 0).toFixed(2)
  );

  const getSaasNetSpend = (s: (typeof state.saasSubscriptions)[number]) => {
    if (s.status === 'cancelled') return 0;
    if (s.status === 'terminated') {
      return Number(
        Math.max(0, (s.prepaidBookedAmount || 0) - (s.refundedAmount || 0)).toFixed(2)
      );
    }
    return Number(Math.max(0, s.amount - (s.refundedAmount || 0)).toFixed(2));
  };

  const activeSaasList = state.saasSubscriptions.filter(
    (s) => s.status !== 'cancelled' && s.status !== 'terminated'
  );
  const nonCancelledSaasList = state.saasSubscriptions.filter((s) => s.status !== 'cancelled');
  const saasAnnualCommitment = Number(
    nonCancelledSaasList.reduce((s, sub) => s + getSaasNetSpend(sub), 0).toFixed(2)
  );
  const saasLowUsageCnt = activeSaasList.filter((s) => s.usageRatePct < 50).length;
  const saasDueSoonCnt = activeSaasList.filter((s) => s.status === 'renewal_due').length;

  // 逐订阅去重：分别剔除已立账在供应商 AP 中与已通过企业卡扣款入账的净额，确保单事件 4 模式零重复、退款/终止精确反映
  const saasIncrementalNet = Number(
    nonCancelledSaasList
      .reduce((sum, sub) => {
        const netSaas = getSaasNetSpend(sub);
        if (netSaas <= 0) return sum;
        const inApNet = state.accountsPayable
          .filter(
            (a) =>
              sub.accountsPayableIds.includes(a.id) ||
              a.saasSubscriptionId === sub.id ||
              (sub.contractId && a.contractId === sub.contractId)
          )
          .reduce((s, a) => s + Math.max(0, a.totalAmount - (a.offsetAmount || 0)), 0);
        const inCardNet = Math.max(
          0,
          validCorpCardTxns
            .filter(
              (t) =>
                t.saasSubscriptionId === sub.id ||
                (t.originalTransactionId &&
                  validCorpCardTxns.some(
                    (o) =>
                      o.id === t.originalTransactionId &&
                      (o.saasSubscriptionId === sub.id ||
                        (o.id.startsWith('txn-saas-cc-') && o.businessEventId === sub.businessEventId))
                  )) ||
                (t.id.startsWith('txn-saas-cc-') && t.businessEventId === sub.businessEventId)
            )
            .reduce((s, t) => s + t.amount, 0)
        );
        return sum + Math.max(0, netSaas - inApNet - inCardNet);
      }, 0)
      .toFixed(2)
  );
  const unifiedEnterpriseSpendTotal = Number(
    (personalReimbTotal + corpCardTotal + supplierApTotal + saasIncrementalNet).toFixed(2)
  );

  const spendModeChartData = [
    { name: '员工个人报销', 金额: Number(personalReimbTotal.toFixed(2)) },
    { name: '企业卡直付(净)', 金额: Number(corpCardTotal.toFixed(2)) },
    { name: '供应商对公应付(净)', 金额: Number(supplierApTotal.toFixed(2)) },
    { name: 'SaaS订阅(净)', 金额: Number(saasAnnualCommitment.toFixed(2)) },
    { name: '在途借款余额', 金额: Number(openAdvanceTotal.toFixed(2)) },
  ];

  const upcomingSchedule = useMemo(() => {
    const items: {
      id: string;
      kind: '供应商应付' | 'SaaS续费';
      code: string;
      title: string;
      dueDate: string;
      amount: number;
      targetPage: 'fin-suppliers-ap' | 'fin-saas-subs';
    }[] = [];
    state.accountsPayable
      .filter((a) => a.unpaidAmount > 0)
      .forEach((a) =>
        items.push({
          id: a.id,
          kind: '供应商应付',
          code: a.code,
          title: a.title,
          dueDate: a.dueDate,
          amount: a.unpaidAmount,
          targetPage: 'fin-suppliers-ap',
        })
      );
    state.saasSubscriptions
      .filter((s) => s.status === 'renewal_due' || s.status === 'renewing')
      .forEach((s) =>
        items.push({
          id: s.id,
          kind: 'SaaS续费',
          code: s.code,
          title: `${s.softwareName} (${s.seatCount}席 · 活跃率${s.usageRatePct}%)`,
          dueDate: s.endDate,
          amount: s.pendingRenewal?.proposedAmount ?? s.amount,
          targetPage: 'fin-saas-subs',
        })
      );
    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [state.accountsPayable, state.saasSubscriptions]);

  const deptChartData = deptBudgets.map((b) => {
    const dept = state.organizations.find((o) => o.id === b.departmentId);
    return {
      name: (dept?.name || b.name).replace('中心', '').replace('部', ''),
      已使用: b.usedAmount,
      已占用: b.reservedAmount,
      可用余额: Math.max(0, b.totalAmount - b.usedAmount - b.reservedAmount),
    };
  });

  // P1-E: 类别分布聚合覆盖四类支出净额，按 accountsPayableId 精确去重并扣减退款/撤销/冲减
  const categorySpendData = useMemo(() => {
    const map = new Map<string, number>();
    state.categories.forEach((c) => map.set(c.id, 0));

    const itemCoveredApIds = new Set<string>();
    state.expenseItems.forEach((i) => {
      if (i.accountsPayableId) {
        itemCoveredApIds.add(i.accountsPayableId);
        const ap = state.accountsPayable.find((a) => a.id === i.accountsPayableId);
        const net = ap ? Math.max(0, ap.totalAmount - (ap.offsetAmount || 0)) : i.amount;
        if (net > 0) map.set(i.categoryId, (map.get(i.categoryId) || 0) + net);
        return;
      }
      if (i.spendMode === 'corporate_card' && i.transactionId) {
        const txn = state.transactions.find((t) => t.id === i.transactionId);
        if (txn) {
          if (txn.isVoided || txn.cardSettlementStatus === 'voided') return;
          const net = Math.max(0, txn.amount - (txn.refundedAmount || 0));
          if (net > 0) map.set(i.categoryId, (map.get(i.categoryId) || 0) + net);
          return;
        }
      }
      map.set(i.categoryId, (map.get(i.categoryId) || 0) + i.amount);
    });

    state.accountsPayable.forEach((ap) => {
      if (itemCoveredApIds.has(ap.id)) return;
      const netAp = Math.max(0, ap.totalAmount - (ap.offsetAmount || 0));
      if (netAp <= 0) return;
      const targetCat = ap.categoryId || 'cat-software';
      map.set(targetCat, (map.get(targetCat) || 0) + netAp);
    });

    // SaaS 净支出中尚未计入 AP 或企业卡 ExpenseItem 的部分归入软件订阅类别
    nonCancelledSaasList.forEach((sub) => {
      const netSaas = getSaasNetSpend(sub);
      if (netSaas <= 0) return;
      const inApNet = state.accountsPayable
        .filter(
          (a) =>
            sub.accountsPayableIds.includes(a.id) ||
            a.saasSubscriptionId === sub.id ||
            (sub.contractId && a.contractId === sub.contractId)
        )
        .reduce((s, a) => s + Math.max(0, a.totalAmount - (a.offsetAmount || 0)), 0);
      const inItemCardNet = state.expenseItems
        .filter((i) => i.spendMode === 'corporate_card' && i.businessEventId === sub.businessEventId && i.categoryId === 'cat-software')
        .reduce((s, i) => s + i.amount, 0);
      const rem = Math.max(0, netSaas - inApNet - inItemCardNet);
      if (rem > 0) {
        map.set('cat-software', (map.get('cat-software') || 0) + rem);
      }
    });

    return state.categories
      .map((cat) => ({
        name: cat.name.slice(0, 6),
        金额: Number((map.get(cat.id) || 0).toFixed(2)),
      }))
      .filter((c) => c.金额 > 0 || state.categories.length <= 9);
  }, [state.categories, state.expenseItems, state.transactions, state.accountsPayable, state.saasSubscriptions]);

  // 按实时费用明细发生日期（YYYY-MM-DD / 按周聚合）动态构建趋势序列，绝不使用脱节硬编码数据
  const dateTrendData = useMemo(() => {
    const buckets = new Map<
      string,
      { period: string; 差旅交通住宿: number; 业务招待: number; 软件办公及其他: number }
    >();
    state.expenseItems.forEach((item) => {
      const dateStr = item.incurredDate || '2026-11-20';
      const day = Number(dateStr.slice(8, 10)) || 15;
      const weekLabel = `${dateStr.slice(0, 7)} W${Math.min(4, Math.ceil(day / 7))}`;
      const existing = buckets.get(weekLabel) || {
        period: weekLabel,
        差旅交通住宿: 0,
        业务招待: 0,
        软件办公及其他: 0,
      };
      if (['cat-flight', 'cat-hotel', 'cat-local-trans', 'cat-meal'].includes(item.categoryId)) {
        existing.差旅交通住宿 += item.amount;
      } else if (item.categoryId === 'cat-hospitality') {
        existing.业务招待 += item.amount;
      } else {
        existing.软件办公及其他 += item.amount;
      }
      buckets.set(weekLabel, existing);
    });
    return Array.from(buckets.values()).sort((a, b) => a.period.localeCompare(b.period));
  }, [state.expenseItems]);

  // 准确计算项目成本（含单笔明细多项目按比例分摊 + 项目直挂供应商应付/SaaS 净额，严格去重）
  const projectRows = useMemo(() => {
    return state.projects.map((p) => {
      const owner = state.employees.find((e) => e.id === p.ownerId);
      const dept = state.organizations.find((o) => o.id === p.departmentId);
      const evtCnt = state.businessEvents.filter((e) => e.projectId === p.id).length;
      const itemCoveredApIds = new Set(
        state.expenseItems.map((i) => i.accountsPayableId).filter(Boolean) as string[]
      );
      const itemAllocated = state.expenseItems.reduce((sum, item) => {
        let effectiveAmt = item.amount;
        if (item.accountsPayableId) {
          const ap = state.accountsPayable.find((a) => a.id === item.accountsPayableId);
          effectiveAmt = ap ? Math.max(0, ap.totalAmount - (ap.offsetAmount || 0)) : item.amount;
        } else if (item.spendMode === 'corporate_card' && item.transactionId) {
          const txn = state.transactions.find((t) => t.id === item.transactionId);
          if (txn) {
            if (txn.isVoided || txn.cardSettlementStatus === 'voided') return sum;
            effectiveAmt = Math.max(0, txn.amount - (txn.refundedAmount || 0));
          }
        }
        if (item.projectAllocations && item.projectAllocations.length > 0) {
          const hit = item.projectAllocations.find((pa) => pa.projectId === p.id);
          if (!hit) return sum;
          const ratio = item.amount > 0 ? effectiveAmt / item.amount : 1;
          return sum + Number((hit.amount * ratio).toFixed(2));
        }
        return item.projectId === p.id ? sum + effectiveAmt : sum;
      }, 0);
      const apAllocated = state.accountsPayable
        .filter((ap) => ap.projectId === p.id && !itemCoveredApIds.has(ap.id))
        .reduce((sum, ap) => sum + Math.max(0, ap.totalAmount - (ap.offsetAmount || 0)), 0);
      const saasAllocated = nonCancelledSaasList
        .filter((s) => s.projectId === p.id)
        .reduce((sum, s) => {
          const netSaas = getSaasNetSpend(s);
          const inApNet = state.accountsPayable
            .filter(
              (a) =>
                s.accountsPayableIds.includes(a.id) ||
                a.saasSubscriptionId === s.id ||
                (s.contractId && a.contractId === s.contractId)
            )
            .reduce((acc, a) => acc + Math.max(0, a.totalAmount - (a.offsetAmount || 0)), 0);
          return sum + Math.max(0, netSaas - inApNet);
        }, 0);
      const allocatedSpend = itemAllocated + apAllocated + saasAllocated;
      const projBudget = state.budgets.find((b) => b.dimension === 'project' && b.projectId === p.id);
      return {
        project: p,
        owner,
        dept,
        evtCnt,
        allocatedSpend: Number(allocatedSpend.toFixed(2)),
        projBudget,
      };
    });
  }, [
    state.projects,
    state.employees,
    state.organizations,
    state.businessEvents,
    state.expenseItems,
    state.accountsPayable,
    state.saasSubscriptions,
    state.budgets,
  ]);

  // 高消耗员工与预警部门（动态计算）
  const topEmployees = useMemo(() => {
    return state.employees
      .map((emp) => {
        const spent = state.expenseItems
          .filter((i) => i.employeeId === emp.id)
          .reduce((s, i) => s + i.amount, 0);
        const overCount = state.reimbursements.filter(
          (r) => r.applicantId === emp.id && (r.isOverStandard || r.isOverBudget)
        ).length;
        return { emp, spent, overCount };
      })
      .filter((x) => x.spent > 0)
      .sort((a, b) => b.spent - a.spent)
      .slice(0, 6);
  }, [state.employees, state.expenseItems, state.reimbursements]);

  const warningBudgets = deptBudgets.filter(
    (b) => (b.usedAmount + b.reservedAmount) / Math.max(1, b.totalAmount) >= 0.75
  );

  const titleMap = {
    overview: '经营分析中心（企业 / 财务 / 部门项目三视角）',
    projects: '经营分析中心 · 项目费用归集与投入分析',
    trends: '经营分析中心 · 企业费用趋势与结构洞察',
    risk: '经营分析中心 · 合规风控与预算预警',
    finance_analytics: '经营分析中心 · 财务多维分析与税筹洞察',
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={titleMap[mode]}
        subtitle={`当前企业「${state.enterpriseName}」100% 实时业务数据联动汇总：任意一笔申请、报销、拆分、分摊、核算与付款均实时反映在以下指标与图表中。`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md text-xs">
              {(
                [
                  { id: 'enterprise', label: '企业经营视角' },
                  { id: 'finance', label: '财务风控与税筹视角' },
                  { id: 'dept_project', label: '部门与项目成本视角' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPerspective(tab.id)}
                  className={`px-3 py-1.5 rounded font-medium whitespace-nowrap transition-colors ${
                    perspective === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => setActivePage('mgr-approvals')}
              className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-xs transition-colors whitespace-nowrap"
            >
              待审批 ({state.approvals.filter((a) => a.status === 'pending').length})
            </button>
          </div>
        }
      />

      {/* 按当前视角动态切换 6 项核心 KPI */}
      {perspective === 'enterprise' && (
        <MetricStrip
          items={[
            {
              label: '部门预算总额',
              value: formatCNY(totalBudget),
              subtext: `${state.organizations.filter((o) => o.type === 'legal_entity').length} 法人 · ${deptBudgets.length} 部门`,
            },
            {
              label: '已核销实际支出',
              value: formatCNY(totalUsed),
              subtext: `占总预算 ${((totalUsed / Math.max(1, totalBudget)) * 100).toFixed(1)}%`,
            },
            {
              label: '在途事前占用',
              value: formatCNY(totalReserved),
              subtext: `综合执行率 ${overallUtilPct.toFixed(1)}%`,
              tone: overallUtilPct >= 75 ? 'warning' : 'default',
            },
            {
              label: '可用预算结余',
              value: formatCNY(totalAvailable),
              tone: totalAvailable < totalBudget * 0.2 ? 'danger' : 'success',
              subtext: '总额 - 已用 - 已占',
            },
            {
              label: '实时费用明细归集',
              value: formatCNY(totalExpenseItemsAmount),
              subtext: `共 ${state.expenseItems.length} 笔明细 / ${state.businessEvents.length} 事件`,
            },
            {
              label: '超标/超预算异常',
              value: `${overStdCount + overBudgetCount} 笔`,
              subtext: `超标 ${overStdCount} · 超预算 ${overBudgetCount}`,
              tone: overStdCount + overBudgetCount > 0 ? 'warning' : 'success',
            },
          ]}
        />
      )}

      {perspective === 'finance' && (
        <MetricStrip
          items={[
            {
              label: '合规进项税抵扣额',
              value: formatCNY(totalTaxDeductible, true),
              tone: 'success',
              subtext: `有效票面 ${formatCNY(totalInvoiceAmount)}`,
            },
            {
              label: '低风险直通占比',
              value: `${autoPassRate}%`,
              tone: 'success',
              subtext: `${lowRiskCount} / ${state.reimbursements.length} 笔规则全绿`,
            },
            {
              label: '防重拦截避免损失',
              value: formatCNY(duplicateBlockedAmount),
              tone: duplicateBlockedAmount > 0 ? 'danger' : 'success',
              subtext: `${state.invoices.filter((i) => i.verificationStatus === 'duplicate').length} 张重复发票`,
            },
            {
              label: '已打款实付总额',
              value: formatCNY(paidTotal),
              subtext: `待付款 ${formatCNY(pendingPayTotal)}`,
            },
            {
              label: '在途未核销借款',
              value: formatCNY(openAdvanceTotal),
              tone: openAdvanceTotal > 0 ? 'warning' : 'success',
              subtext: `${state.employeeAdvances.filter((a) => a.status === 'overdue').length} 笔逾期预警`,
            },
            {
              label: '退票待重发/电子归档',
              value: `${failedPayCount} / ${state.archiveRecords.length}`,
              tone: failedPayCount > 0 ? 'danger' : 'default',
              subtext: '退票笔数 / 已归档卷数',
            },
          ]}
        />
      )}

      {perspective === 'dept_project' && (
        <MetricStrip
          items={[
            {
              label: '核算部门预算池',
              value: `${deptBudgets.length} 个`,
              subtext: `预警部门 ${warningBudgets.length} 个 (≥75%)`,
              tone: warningBudgets.length > 0 ? 'warning' : 'success',
            },
            {
              label: '在研与交付项目',
              value: `${state.projects.length} 个`,
              subtext: '含多项目按比例分摊精确归集',
            },
            {
              label: '项目费用累计归集',
              value: formatCNY(projectRows.reduce((s, r) => s + r.allocatedSpend, 0)),
              subtext: '支持跨项目精准分摊核算',
            },
            {
              label: '平均单笔报销额',
              value: formatCNY(
                state.reimbursements.length > 0
                  ? state.reimbursements.reduce((s, r) => s + r.totalAmount, 0) /
                      state.reimbursements.length
                  : 0
              ),
              subtext: `共 ${state.reimbursements.length} 笔报销单`,
            },
            {
              label: '多项目分摊明细',
              value: `${state.expenseItems.filter((i) => (i.projectAllocations?.length || 0) > 1).length} 笔`,
              subtext: '避免整笔成本错挂单一项目',
            },
            {
              label: '一票多明细拆分',
              value: `${state.invoices.filter((inv) => state.expenseItems.filter((i) => i.invoiceId === inv.id).length > 1).length} 张`,
              subtext: '税额按金额比例守恒分摊',
            },
          ]}
        />
      )}

      {/* V1.2 四类企业支出模式统一经营看板（严格去重汇总 + 未来到期付款计划） */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              企业全支出结构看板（员工报销 / 企业卡直付 / 供应商应付 / SaaS 订阅）
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              100% 实时聚合四类支出对象并严格剔除 SaaS 与应付账款重复计入部分（去重口径总支出{' '}
              <span className="font-mono font-semibold text-slate-900">
                {formatCNY(unifiedEnterpriseSpendTotal)}
              </span>
              ）
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setActivePage('fin-card-spend')}
              className="px-2.5 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              企业卡待处理 ({corpCardPendingCnt})
            </button>
            <button
              type="button"
              onClick={() => setActivePage('fin-suppliers-ap')}
              className="px-2.5 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              应付未付 {formatCNY(supplierApUnpaid)}
            </button>
            <button
              type="button"
              onClick={() => setActivePage('fin-saas-subs')}
              className="px-2.5 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              SaaS 待续费/低活 ({saasDueSoonCnt}/{saasLowUsageCnt})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/50 text-xs">
          <div className="p-4">
            <div className="text-slate-500">① 员工垫付报销</div>
            <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {formatCNY(personalReimbTotal)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {state.reimbursements.filter((r) => !['rejected', 'withdrawn'].includes(r.status)).length} 笔有效报销单
            </div>
          </div>
          <div className="p-4">
            <div className="text-slate-500">② 企业卡直付消费</div>
            <div className="text-base font-semibold font-mono tabular-nums text-blue-700 mt-1">
              {formatCNY(corpCardTotal)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {validCorpCardTxns.filter((t) => t.transactionKind !== 'refund' && t.transactionKind !== 'partial_refund').length} 笔有效刷卡 · 不走个人报销付款
            </div>
          </div>
          <div className="p-4">
            <div className="text-slate-500">③ 供应商对公应付</div>
            <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {formatCNY(supplierApTotal)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
              已付 {formatCNY(supplierApPaid)} · 未付{' '}
              <span className="text-amber-700 font-semibold">{formatCNY(supplierApUnpaid)}</span>
            </div>
          </div>
          <div className="p-4">
            <div className="text-slate-500">④ SaaS 年度订阅承诺</div>
            <div className="text-base font-semibold font-mono tabular-nums text-indigo-700 mt-1">
              {formatCNY(saasAnnualCommitment)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {activeSaasList.length} 项在用 · 低利用率 {saasLowUsageCnt} 项
            </div>
          </div>
          <div className="p-4">
            <div className="text-slate-500">⑤ 员工借款未核销</div>
            <div className="text-base font-semibold font-mono tabular-nums text-amber-700 mt-1">
              {formatCNY(openAdvanceTotal)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              冲销报销或现金退回守恒
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="lg:col-span-7 p-5">
            <div className="text-xs font-semibold text-slate-900 mb-3">
              四类企业支出模式与在途借款金额对比 (CNY)
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={spendModeChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="金额" fill="#1e3a8a" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="lg:col-span-5 p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-900">
                未来到期资金计划（应付未付 + SaaS 续费）
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                共 {upcomingSchedule.length} 项
              </span>
            </div>
            {upcomingSchedule.length === 0 ? (
              <div className="text-xs text-slate-400 py-8 text-center">
                当前无待到期对公应付或待续费订阅
              </div>
            ) : (
              <div className="divide-y divide-slate-100 text-xs max-h-52 overflow-y-auto">
                {upcomingSchedule.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActivePage(item.targetPage)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 px-1 rounded"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 text-[10px] rounded ${
                            item.kind === '供应商应付'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-indigo-50 text-indigo-700'
                          }`}
                        >
                          {item.kind}
                        </span>
                        <span className="font-mono text-slate-500">{item.code}</span>
                      </div>
                      <div className="text-slate-800 font-medium truncate mt-0.5">{item.title}</div>
                      <div className="text-[11px] text-slate-400 font-mono">到期日 {item.dueDate}</div>
                    </div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                      {formatCNY(item.amount)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 部门预算执行摘要卡片 */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">各部门预算执行状态摘要</h2>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs text-slate-500">
              共 {deptBudgets.length} 个业务部门 · 按综合执行率降序排列
            </span>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            公式：总额 - 已用 - 已占 = 可用 · 预警 75% · 红线 90%
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[...deptBudgets]
            .sort(
              (a, b) =>
                (b.usedAmount + b.reservedAmount) / Math.max(1, b.totalAmount) -
                (a.usedAmount + a.reservedAmount) / Math.max(1, a.totalAmount)
            )
            .map((b) => {
              const dept = state.organizations.find((o) => o.id === b.departmentId);
              const head = state.employees.find((e) => e.id === dept?.headEmployeeId);
              const avail = b.totalAmount - b.usedAmount - b.reservedAmount;

              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setActivePage('mgr-dept-budget')}
                  className="bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-4 text-left transition-colors flex flex-col justify-between gap-3.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
                      <span>{b.code}</span>
                      <span>{b.period}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-1 truncate">
                      {dept?.name || b.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      负责人：{head?.name || '部门负责人'} ·{' '}
                      {b.controlMode === 'hard_block' ? '刚性拦截' : '柔性预警'}
                    </div>
                  </div>

                  <BudgetProgressBar
                    usedAmount={b.usedAmount}
                    reservedAmount={b.reservedAmount}
                    totalAmount={b.totalAmount}
                    showHeader
                    showStatus
                    showBreakdown
                  />

                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                    <div>
                      <span className="font-sans text-slate-400 text-[11px] block">预算总额</span>
                      <span className="font-semibold text-slate-900">{formatCNY(b.totalAmount)}</span>
                    </div>
                    <div className="text-right">
                      <span className="font-sans text-slate-400 text-[11px] block">可用余额</span>
                      <span
                        className={`font-semibold ${
                          avail <= 5000 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatCNY(avail)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
        </div>
      </section>

      {/* 各部门预算执行进度与剩余阈值可视化 */}
      <DepartmentBudgetUtilization
        budgets={deptBudgets}
        organizations={state.organizations}
        actionLabel="进入部门预算台账"
        onActionClick={() => setActivePage('mgr-dept-budget')}
        onSelectBudget={() => setActivePage('mgr-dept-budget')}
      />

      {/* 双图联动区（全部来自实时业务明细与预算池） */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-sm font-semibold text-slate-900 mb-1">
            {mode === 'trends' || perspective === 'enterprise'
              ? '按发生周期费用结构分布 (实时明细聚合 · CNY)'
              : '各部门预算使用、占用与可用余额对比 (CNY)'}
          </div>
          <div className="text-xs text-slate-500 mb-4">
            {mode === 'trends' || perspective === 'enterprise'
              ? '由当前全部 ExpenseItem 实时按发生周汇总，反映差旅、招待及软件办公支出变化'
              : '实时联动费用申请占用、付款核销与部门可用余额'}
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {mode === 'trends' || perspective === 'enterprise' ? (
                <BarChart data={dateTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="差旅交通住宿" stackId="a" fill="#0f172a" />
                  <Bar dataKey="业务招待" stackId="a" fill="#1d4ed8" />
                  <Bar dataKey="软件办公及其他" stackId="a" fill="#94a3b8" />
                </BarChart>
              ) : (
                <BarChart data={deptChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="已使用" stackId="a" fill="#0f172a" />
                  <Bar dataKey="已占用" stackId="a" fill="#2563eb" />
                  <Bar dataKey="可用余额" stackId="a" fill="#e2e8f0" />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-sm font-semibold text-slate-900 mb-1">
            当前周期各费用类别实际支出分布 (CNY)
          </div>
          <div className="text-xs text-slate-500 mb-4">
            已统一纳入员工报销、企业卡直付、供应商应付净额及未入应付 SaaS 订阅（严格去重口径）
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categorySpendData} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis dataKey="name" type="category" width={76} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip />
                <Bar dataKey="金额" fill="#1e40af" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 项目费用归集表（支持多项目分摊精确归集） + 重点员工支出排行 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">业务项目费用归集明细（含多项目分摊精确核算）</h3>
            <span className="text-xs text-slate-500">共 {projectRows.length} 个项目</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="px-4 py-3 font-medium">项目编号与名称</th>
                  <th className="px-4 py-3 font-medium">客户 / 归属部门</th>
                  <th className="px-4 py-3 font-medium">关联事件</th>
                  <th className="px-4 py-3 font-medium text-right">精确归集费用</th>
                  <th className="px-4 py-3 font-medium text-right">状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projectRows.map(({ project: p, owner, dept, evtCnt, allocatedSpend }) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="font-mono text-slate-400">
                        {p.code} · {owner?.name || '项目经理'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div>{p.customerName}</div>
                      <div className="text-[11px] text-slate-400">{dept?.name || '—'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">{evtCnt} 项</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCNY(allocatedSpend)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <StatusLabel
                        label={p.status === 'active' ? '进行中' : '收尾验收'}
                        tone={p.status === 'active' ? 'success' : 'info'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">员工费用发生与异常排行</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {topEmployees.map(({ emp, spent, overCount }) => (
              <div key={emp.id} className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">
                    {emp.name} <span className="text-slate-400 font-mono">({emp.jobLevel})</span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{emp.title}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCNY(spent)}
                  </div>
                  <div className={`text-[11px] ${overCount > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {overCount > 0 ? `${overCount} 笔超标/超预算` : '全部合规'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 实时动态风控与经营洞察摘要 */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 text-xs">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <ShieldAlert className="w-4 h-4 text-blue-700" />
          <span>实时经营、合规与资金洞察（随业务操作自动刷新）</span>
        </div>
        <ul className="space-y-2 text-slate-600 list-disc pl-5">
          <li>
            <strong>防重拦截效益：</strong>
            当前系统共拦截 {state.invoices.filter((i) => i.verificationStatus === 'duplicate').length} 张重复发票，直接避免资金重复流出{' '}
            <span className="font-mono font-semibold text-rose-700">{formatCNY(duplicateBlockedAmount)}</span>。
          </li>
          <li>
            <strong>预算健康预警：</strong>
            {warningBudgets.length > 0
              ? `共有 ${warningBudgets.length} 个部门综合执行率达到或超过 75% 预警线（${warningBudgets
                  .map((b) => `${b.name} 剩余 ${formatCNY(b.totalAmount - b.usedAmount - b.reservedAmount)}`)
                  .join('；')}），建议及时评估预算调剂。`
              : '全企业各部门预算执行率均处于 75% 安全水位以内，无超预算红线风险。'}
          </li>
          <li>
            <strong>资金支付与借款核销节奏：</strong>
            累计银企已实付 <span className="font-mono font-semibold text-slate-900">{formatCNY(paidTotal)}</span>，
            待支付 <span className="font-mono font-semibold text-slate-900">{formatCNY(pendingPayTotal)}</span>，
            在途未核销备用金借款 <span className="font-mono font-semibold text-slate-900">{formatCNY(openAdvanceTotal)}</span>
            {failedPayCount > 0 ? `（另有 ${failedPayCount} 笔退票付款单锁定预算待出纳重发）` : ''}。
          </li>
        </ul>
      </div>
    </div>
  );
};
