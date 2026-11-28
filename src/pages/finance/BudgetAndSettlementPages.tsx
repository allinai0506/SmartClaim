import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CreditCard,
  GitBranch,
  Lock,
  Plus,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Unlock,
} from 'lucide-react';
import { MetricStrip, PageHeader, StatusLabel, formatCNY } from '../../components/ui/CommonUI';
import { BudgetProgressBar } from '../../components/ui/BudgetProgressBar';
import { DepartmentBudgetUtilization } from '../../components/charts/DepartmentBudgetUtilization';
import { getPaymentStatusMeta, getReimbursementStatusMeta } from '../../engines/workflowEngine';
import { usePlatform } from '../../store/PlatformContext';
import { Budget, BudgetDimension, ProjectAllocation } from '../../types/domain';

const DIM_LABELS: Record<BudgetDimension, string> = {
  legal_entity: '法人主体',
  department: '部门维度',
  project: '项目维度',
  employee: '员工维度',
  category: '费用类别',
};

const LEDGER_ACTION_LABELS: Record<string, string> = {
  allocate: '预算编制下达',
  reserve: '事前申请占用',
  release_cancel: '申请取消释放',
  release_reject: '审批驳回释放',
  release_residual: '结清释放剩余占用',
  restore_reservation: '报销撤销/驳回·占用保留恢复',
  settle_exact: '核销结清',
  settle_under_release: '低于申请·释放差额',
  settle_over_deduct: '超申请·追扣余额',
  partial_settle: '部分报销核销',
  payment_failed_hold: '付款失败·维持占用锁定',
  payment_retry: '重发付款·待回执核销',
  adjust: '预算追加/调整',
};

export const BudgetManagementPage: React.FC<{ managerScope?: boolean }> = ({ managerScope }) => {
  const { state, createBudget, adjustBudget, releaseBudgetStatus, releaseRemainingReservation } = usePlatform();

  const [dimFilter, setDimFilter] = useState<'all' | BudgetDimension>(
    managerScope ? 'department' : 'all'
  );
  const [selectedId, setSelectedId] = useState<string>('bdg-dept-sales');
  const [adjustDelta, setAdjustDelta] = useState<number>(20000);
  const [adjustNote, setAdjustNote] = useState<string>('应对Q4重点大客户签约与峰会推广需求追加预算');
  const [createOpen, setCreateOpen] = useState(false);

  // 新建预算表单
  const [newName, setNewName] = useState('华东大客户年终冲刺专项预算');
  const [newDim, setNewDim] = useState<BudgetDimension>('project');
  const [newEntity, setNewEntity] = useState('le-sh');
  const [newDept, setNewDept] = useState('dept-sales');
  const [newPeriod, setNewPeriod] = useState('2026-Q4');
  const [newTotal, setNewTotal] = useState(50000);

  const budgets = useMemo(
    () =>
      state.budgets.filter((b) => (dimFilter === 'all' ? true : b.dimension === dimFilter)),
    [state.budgets, dimFilter]
  );

  const activeBudget = budgets.find((b) => b.id === selectedId) || budgets[0];
  const deptBudgets = state.budgets.filter((b) => b.dimension === 'department');
  const totalDeptBudget = deptBudgets.reduce((s, b) => s + b.totalAmount, 0);
  const totalDeptReserved = deptBudgets.reduce((s, b) => s + b.reservedAmount, 0);
  const totalDeptUsed = deptBudgets.reduce((s, b) => s + b.usedAmount, 0);
  const totalDeptAvail = totalDeptBudget - totalDeptReserved - totalDeptUsed;

  const activeReservations = activeBudget
    ? state.budgetReservations.filter((r) => r.budgetId === activeBudget.id)
    : [];

  const handleCreateSubmit = () => {
    createBudget({
      code: `BDG-NEW-${String(state.budgets.length + 1).padStart(3, '0')}`,
      name: newName,
      dimension: newDim,
      legalEntityId: newEntity,
      departmentId: newDept,
      period: newPeriod,
      totalAmount: newTotal,
      reservedAmount: 0,
      usedAmount: 0,
      status: 'released',
      controlMode: 'soft_warn_exception',
    });
    setCreateOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={managerScope ? '部门预算执行监控' : '多维预算管理中心'}
        subtitle="支持法人、部门、员工、项目、费用类别与周期六维管控，完整记录编制、下达、事前占用、实际核销与差额释放台账。"
        actions={
          !managerScope && (
            <button
              onClick={() => setCreateOpen(true)}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新建预算编制</span>
            </button>
          )
        }
      />

      <MetricStrip
        items={[
          { label: '部门Q4预算总额', value: formatCNY(totalDeptBudget), subtext: '4个业务部门汇总' },
          {
            label: '事前申请已占用',
            value: formatCNY(totalDeptReserved),
            subtext: '在途差旅与审批锁定',
            tone: 'warning',
          },
          { label: '实际已核销使用', value: formatCNY(totalDeptUsed), subtext: '已入账与付款核销' },
          {
            label: '当前可用余额',
            value: formatCNY(totalDeptAvail),
            subtext: `执行率 ${(((totalDeptReserved + totalDeptUsed) / Math.max(1, totalDeptBudget)) * 100).toFixed(1)}%`,
            tone: totalDeptAvail < 30000 ? 'danger' : 'success',
          },
          {
            label: '预算池数量',
            value: `${state.budgets.length} 个`,
            subtext: '覆盖5大管控维度',
          },
          {
            label: '活跃预算占用单',
            value: `${state.budgetReservations.filter((r) => r.status === 'active').length} 笔`,
            subtext: '取消/驳回自动释放',
          },
        ]}
      />

      {/* 预算守恒公式实时校验与异常场景状态联动规则 */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900">预算守恒实时校验：</span>
            <span className="font-mono tabular-nums text-slate-700">
              总额 {formatCNY(totalDeptBudget)} − 已使用 {formatCNY(totalDeptUsed)} − 已占用{' '}
              {formatCNY(totalDeptReserved)} ={' '}
              <span
                className={`font-semibold ${
                  totalDeptAvail < 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                可用预算 {formatCNY(totalDeptAvail)}
              </span>
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>公式严格守恒（报销通过未付款时不提前核销已使用）</span>
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-t border-slate-200 bg-slate-50/60 text-[11px] text-slate-600">
          <div className="px-4 py-2.5">
            <div className="font-semibold text-slate-800">申请取消 / 审批驳回</div>
            <div className="mt-0.5">自动冲减「已占用」，全额返还「可用预算」并写入释放流水。</div>
          </div>
          <div className="px-4 py-2.5">
            <div className="font-semibold text-slate-800">部分报销核销</div>
            <div className="mt-0.5">仅冲减本次实报额转「已使用」，保留余占供后续批次或结清释放。</div>
          </div>
          <div className="px-4 py-2.5">
            <div className="font-semibold text-slate-800">审核通过 / 已制证（未付款）</div>
            <div className="mt-0.5">资金尚未出账，预算维持「已占用」，仅在到账或全额冲销时转「已使用」。</div>
          </div>
          <div className="px-4 py-2.5">
            <div className="font-semibold text-slate-800">银企付款失败退票</div>
            <div className="mt-0.5">严禁转「已使用」，原占用继续锁定待重付，防止额度被重复支用。</div>
          </div>
        </div>
      </div>

      {/* 部门预算执行率与剩余阈值可视化进度条 */}
      <DepartmentBudgetUtilization
        budgets={deptBudgets}
        organizations={state.organizations}
        selectedBudgetId={activeBudget?.id}
        onSelectBudget={(budgetId) => {
          setDimFilter('department');
          setSelectedId(budgetId);
        }}
      />

      {/* 维度切换 */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
        {[
          { id: 'all', label: '全部维度' },
          { id: 'legal_entity', label: '法人' },
          { id: 'department', label: '部门' },
          { id: 'project', label: '项目' },
          { id: 'employee', label: '员工' },
          { id: 'category', label: '费用类别' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setDimFilter(t.id as typeof dimFilter)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
              dimFilter === t.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 预算列表 + 右侧台账与调整 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {budgets.map((b) => {
            const avail = b.totalAmount - b.reservedAmount - b.usedAmount;
            const isSel = activeBudget?.id === b.id;
            return (
              <button
                key={b.id}
                onClick={() => setSelectedId(b.id)}
                className={`w-full text-left p-4 transition-colors ${
                  isSel ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">
                    {DIM_LABELS[b.dimension]} · <span className="font-mono">{b.code}</span> · {b.period}
                  </span>
                  <StatusLabel
                    label={b.status === 'released' ? '已下达生效' : b.status === 'frozen' ? '已冻结' : '草稿'}
                    tone={b.status === 'released' ? 'success' : b.status === 'frozen' ? 'danger' : 'neutral'}
                  />
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1">{b.name}</div>
                <BudgetProgressBar
                  usedAmount={b.usedAmount}
                  reservedAmount={b.reservedAmount}
                  totalAmount={b.totalAmount}
                  compact
                  showHeader
                  showStatus
                  className="mt-2.5"
                />
                <div className="mt-2 grid grid-cols-4 gap-2 text-[11px] font-mono tabular-nums">
                  <div>
                    <div className="text-slate-400 font-sans">总额</div>
                    <div className="font-semibold text-slate-900">{formatCNY(b.totalAmount)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">已占用</div>
                    <div className="text-blue-700 font-semibold">{formatCNY(b.reservedAmount)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">已使用</div>
                    <div className="text-slate-800 font-semibold">{formatCNY(b.usedAmount)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">可用余额</div>
                    <div className={`font-semibold ${avail < 5000 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {formatCNY(avail)}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* 右侧：预算详情、调剂与全生命周期台账 */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {activeBudget ? (
            <>
              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">
                      {DIM_LABELS[activeBudget.dimension]} · <span className="font-mono">{activeBudget.code}</span> · {activeBudget.period}
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 mt-0.5">{activeBudget.name}</h2>
                    <div className="text-xs text-slate-500 mt-1">
                      控制策略：{activeBudget.controlMode === 'hard_block' ? '刚性硬拦截' : '柔性预警 + 例外审批'}
                    </div>
                  </div>
                  {!managerScope && (
                    <button
                      onClick={() =>
                        releaseBudgetStatus(
                          activeBudget.id,
                          activeBudget.status === 'frozen' ? 'released' : 'frozen'
                        )
                      }
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      {activeBudget.status === 'frozen' ? (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>解冻下达</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>冻结预算</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <BudgetProgressBar
                  usedAmount={activeBudget.usedAmount}
                  reservedAmount={activeBudget.reservedAmount}
                  totalAmount={activeBudget.totalAmount}
                  showHeader
                  showStatus
                  showBreakdown
                  label="当前预算执行进度"
                />
              </div>

              {/* 预算追加 / 调减操作 */}
              {!managerScope && (
                <div className="p-4 bg-slate-50/70 space-y-2.5 text-xs">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-blue-700" />
                    <span>预算追加 / 调剂调整</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="number"
                      value={adjustDelta}
                      onChange={(e) => setAdjustDelta(Number(e.target.value))}
                      className="px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
                      placeholder="正数追加/负数调减"
                    />
                    <input
                      value={adjustNote}
                      onChange={(e) => setAdjustNote(e.target.value)}
                      className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                      placeholder="填写调整原因..."
                    />
                  </div>
                  <button
                    onClick={() => adjustBudget(activeBudget.id, adjustDelta, adjustNote)}
                    className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white font-medium rounded-md"
                  >
                    确认调整（{adjustDelta >= 0 ? `+${formatCNY(adjustDelta)}` : formatCNY(adjustDelta)}）
                  </button>
                </div>
              )}

              {/* 关联预算占用单 */}
              <div className="p-5">
                <div className="text-xs font-semibold text-slate-900 mb-2">
                  预算占用与核销记录 ({activeReservations.length})
                </div>
                {activeReservations.length === 0 ? (
                  <div className="text-xs text-slate-400">暂无关联事前申请占用单</div>
                ) : (
                  <div className="space-y-2 text-xs">
                    {activeReservations.map((res) => {
                      const req = state.expenseRequests.find((r) => r.id === res.expenseRequestId);
                      const contract = res.contractId
                        ? state.purchaseContracts.find((c) => c.id === res.contractId)
                        : undefined;
                      const saas = res.saasSubscriptionId
                        ? state.saasSubscriptions.find((s) => s.id === res.saasSubscriptionId)
                        : undefined;
                      const sourceBadge =
                        res.sourceType === 'purchase_contract'
                          ? '采购合同占用'
                          : res.sourceType === 'saas_subscription'
                          ? 'SaaS订阅占用'
                          : res.sourceType === 'card_authorization'
                          ? '企业卡授权占用'
                          : '事前申请占用';
                      const refCode =
                        res.sourceRefCode || req?.code || contract?.code || saas?.code || res.id;
                      const refTitle =
                        req?.title || contract?.title || saas?.softwareName || '统一支出预算占用';
                      const remaining = Math.max(
                        0,
                        res.reservedAmount - res.settledAmount - res.releasedAmount
                      );
                      return (
                        <div
                          key={res.id}
                          className="p-2.5 border border-slate-200 rounded flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-medium text-slate-900 flex flex-wrap items-center gap-1.5">
                              <span className="px-1.5 py-0.5 text-[10px] rounded bg-slate-100 text-slate-700 font-normal">
                                {sourceBadge}
                              </span>
                              <span className="font-mono text-slate-600">{refCode}</span>
                              <span>·</span>
                              <span>{refTitle}</span>
                            </div>
                            <div className="text-slate-500 font-mono tabular-nums mt-0.5">
                              原预占 {formatCNY(res.reservedAmount)} · 已核销 {formatCNY(res.settledAmount)} · 已释放{' '}
                              {formatCNY(res.releasedAmount)} · 剩余锁定 {formatCNY(remaining)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-medium text-slate-600">{res.status}</span>
                            {!managerScope &&
                              res.status === 'partially_settled' &&
                              remaining > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    releaseRemainingReservation(
                                      res.id,
                                      '财务确认后续不再报销，手动结清释放剩余占用'
                                    )
                                  }
                                  className="px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded"
                                >
                                  释放剩余 {formatCNY(remaining)}
                                </button>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 完整预算变动台账 */}
              <div className="p-5">
                <div className="text-xs font-semibold text-slate-900 mb-2.5">
                  预算生命周期流水台账 ({activeBudget.ledger.length})
                </div>
                <div className="divide-y divide-slate-100 text-xs max-h-72 overflow-y-auto">
                  {activeBudget.ledger.map((l) => (
                    <div key={l.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div>
                        <div className="font-medium text-slate-900">
                          {LEDGER_ACTION_LABELS[l.action] || l.action}{' '}
                          <span className="font-mono text-slate-400 font-normal">· {l.refCode}</span>
                        </div>
                        <div className="text-slate-600 mt-0.5">{l.note}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
                          {l.timestamp} · {l.operatorName}
                        </div>
                      </div>
                      <div className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                        {l.amount > 0 ? `+${formatCNY(l.amount)}` : formatCNY(l.amount)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* 新建预算弹窗 */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold text-slate-900">新建多维预算并下达</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 mb-1">预算名称</label>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-600 mb-1">管控维度</label>
                  <select
                    value={newDim}
                    onChange={(e) => setNewDim(e.target.value as BudgetDimension)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    {(Object.keys(DIM_LABELS) as BudgetDimension[]).map((k) => (
                      <option key={k} value={k}>
                        {DIM_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">预算周期</label>
                  <input
                    value={newPeriod}
                    onChange={(e) => setNewPeriod(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-600 mb-1">法人主体</label>
                  <select
                    value={newEntity}
                    onChange={(e) => setNewEntity(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    {state.organizations
                      .filter((o) => o.type === 'legal_entity')
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">归属部门</label>
                  <select
                    value={newDept}
                    onChange={(e) => setNewDept(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    {state.organizations
                      .filter((o) => o.type === 'department')
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">预算总额 (CNY)</label>
                <input
                  type="number"
                  value={newTotal}
                  onChange={(e) => setNewTotal(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono tabular-nums"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setCreateOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-600 border border-slate-300 rounded-md"
              >
                取消
              </button>
              <button
                onClick={handleCreateSubmit}
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md"
              >
                确认编制并下达
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const AccountingPage: React.FC = () => {
  const { state, createAccountingVoucher, setActivePage, openTraceModal } = usePlatform();

  const readyToAccount = state.reimbursements.filter(
    (r) => r.status === 'approved_for_accounting'
  );
  const [selectedRbmId, setSelectedRbmId] = useState<string>(readyToAccount[0]?.id || '');
  const activeRbm = readyToAccount.find((r) => r.id === selectedRbmId) || readyToAccount[0];
  const applicant = activeRbm
    ? state.employees.find((e) => e.id === activeRbm.applicantId)
    : undefined;
  const activeItems = activeRbm
    ? state.expenseItems.filter((i) => activeRbm.expenseItemIds.includes(i.id))
    : [];
  const hasReclassLog = activeRbm
    ? activeRbm.auditLogs.some((l) => l.action.includes('重分类') || l.action.includes('调整明细费用分类'))
    : false;
  const previewTotalTax = activeItems.reduce((sum, item) => {
    const cat = state.categories.find((c) => c.id === item.categoryId);
    return sum + (cat?.taxDeductible ? item.taxAmount : 0);
  }, 0);

  const maxOffset = activeRbm
    ? Math.min(applicant?.advanceBalance || 0, activeRbm.totalAmount)
    : 0;
  const itemLevelAllocatedItems = activeItems.filter(
    (i) => i.projectAllocations && i.projectAllocations.length > 1
  );

  const [offsetAmount, setOffsetAmount] = useState<number>(maxOffset);
  const [splitSecondProjectId, setSplitSecondProjectId] = useState<string>('');
  const [primaryRatio, setPrimaryRatio] = useState<number>(100);

  // 切换或首次载入待制证单据时，优先承接员工报销时勾选的冲销借款额，否则默认 min(员工借款余额, 报销总额)
  useEffect(() => {
    const preferredOffset =
      activeRbm && activeRbm.advanceOffsetAmount > 0
        ? Math.min(activeRbm.advanceOffsetAmount, maxOffset)
        : maxOffset;
    setOffsetAmount(preferredOffset);
  }, [activeRbm?.id, activeRbm?.advanceOffsetAmount, maxOffset]);

  const isOverOffset = offsetAmount < 0 || offsetAmount > maxOffset + 0.01;
  const clampedOffset = Math.min(Math.max(0, offsetAmount), maxOffset);

  const handleGenerateVoucher = () => {
    if (!activeRbm) return;
    const primaryProj = activeRbm.projectId || state.projects[0].id;
    const allocations: ProjectAllocation[] =
      splitSecondProjectId && primaryRatio < 100
        ? [
            {
              projectId: primaryProj,
              ratio: primaryRatio,
              amount: Number(((activeRbm.totalAmount * primaryRatio) / 100).toFixed(2)),
            },
            {
              projectId: splitSecondProjectId,
              ratio: 100 - primaryRatio,
              amount: Number(((activeRbm.totalAmount * (100 - primaryRatio)) / 100).toFixed(2)),
            },
          ]
        : [{ projectId: primaryProj, ratio: 100, amount: activeRbm.totalAmount }];

    const created = createAccountingVoucher(activeRbm.id, offsetAmount, allocations);
    if (!created) return;
    setOffsetAmount(0);
    setPrimaryRatio(100);
    setSplitSecondProjectId('');
  };

  const pendingCardAccountCnt = state.transactions.filter(
    (t) => t.spendMode === 'corporate_card' && t.cardSettlementStatus === 'pending_review'
  ).length;
  const pendingApAccrualCnt = state.accountsPayable.filter(
    (a) => a.status === 'pending_confirm'
  ).length;
  const pendingSaasAmortCnt = state.saasSubscriptions.filter(
    (s) =>
      s.status !== 'cancelled' &&
      s.amortizedPeriodsCount < s.amortizationPeriods
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="财务核算与凭证管理（四类支出统一总账）"
        subtitle="统一承接员工报销制证、企业卡直付入账、供应商应付计提/清账及 SaaS 周期摊销，确保全口径借贷平衡且绝不重复计费用。"
        actions={
          <button
            onClick={() => setActivePage('fin-payments')}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5"
          >
            <span>前往付款管理</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        }
      />

      {/* 四类企业支出待核算联动导览条 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex items-center justify-between">
          <div>
            <div className="text-slate-500">① 员工报销待制证</div>
            <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
              {readyToAccount.length} 笔
            </div>
          </div>
          <span className="text-[11px] text-slate-400">下方直接制证</span>
        </div>
        <button
          type="button"
          onClick={() => setActivePage('fin-card-spend')}
          className="bg-white border border-slate-200 hover:border-blue-300 rounded-lg p-3.5 flex items-center justify-between text-left transition-colors"
        >
          <div>
            <div className="text-slate-500">② 企业卡待直付入账</div>
            <div className="text-base font-semibold font-mono tabular-nums text-blue-700 mt-0.5">
              {pendingCardAccountCnt} 笔
            </div>
          </div>
          <span className="text-[11px] text-blue-700 font-medium">去企业消费 →</span>
        </button>
        <button
          type="button"
          onClick={() => setActivePage('fin-suppliers-ap')}
          className="bg-white border border-slate-200 hover:border-blue-300 rounded-lg p-3.5 flex items-center justify-between text-left transition-colors"
        >
          <div>
            <div className="text-slate-500">③ 供应商应付待计提</div>
            <div className="text-base font-semibold font-mono tabular-nums text-amber-700 mt-0.5">
              {pendingApAccrualCnt} 笔
            </div>
          </div>
          <span className="text-[11px] text-blue-700 font-medium">去应付管理 →</span>
        </button>
        <button
          type="button"
          onClick={() => setActivePage('fin-saas-subs')}
          className="bg-white border border-slate-200 hover:border-blue-300 rounded-lg p-3.5 flex items-center justify-between text-left transition-colors"
        >
          <div>
            <div className="text-slate-500">④ SaaS 待计提月度摊销</div>
            <div className="text-base font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
              {pendingSaasAmortCnt} 项
            </div>
          </div>
          <span className="text-[11px] text-blue-700 font-medium">去订阅摊销 →</span>
        </button>
      </div>

      {/* 待制证队列 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
            待核算制证单据 ({readyToAccount.length})
          </div>
          {readyToAccount.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              当前所有已审核通过单据均已生成会计凭证。可前往“费用审核”继续审批单据。
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {readyToAccount.map((r) => {
                const emp = state.employees.find((e) => e.id === r.applicantId);
                const isSel = activeRbm?.id === r.id;
                return (
                  <button
                    key={r.id}
                    onClick={() => {
                      setSelectedRbmId(r.id);
                      setOffsetAmount(Math.min(emp?.advanceBalance || 0, r.totalAmount));
                    }}
                    className={`w-full text-left p-4 transition-colors ${
                      isSel ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex justify-between text-xs font-mono text-slate-500">
                      <span>{r.code}</span>
                      <span className="font-semibold text-slate-900">
                        {formatCNY(r.totalAmount)}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-1">{r.title}</div>
                    <div className="text-xs text-slate-500 mt-1">
                      报销人：{emp?.name} · 个人未冲销借款 {formatCNY(emp?.advanceBalance || 0)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 右侧制证配置面板 */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="px-5 py-3.5 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <BookOpen className="w-4 h-4 text-blue-700" />
            <span>核算处理：借款冲销与项目费用分摊</span>
          </div>

          {activeRbm ? (
            <div className="p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-mono text-slate-500">{activeRbm.code}</div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5">
                    {activeRbm.title}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-slate-400">审核核准总额</div>
                  <div className="text-lg font-semibold text-slate-900">
                    {formatCNY(activeRbm.totalAmount)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    1. 员工备用金借款冲销（当前未核销借款：{formatCNY(applicant?.advanceBalance || 0)}）
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={offsetAmount}
                    onChange={(e) => setOffsetAmount(Number(e.target.value) || 0)}
                    className={`w-full px-3 py-2 border rounded font-mono tabular-nums ${
                      isOverOffset ? 'border-rose-500 bg-rose-50/40 text-rose-800' : 'border-slate-300'
                    }`}
                  />
                  {isOverOffset ? (
                    <div className="text-rose-700 font-medium mt-1">
                      超额冲销阻断：输入冲销额 {formatCNY(offsetAmount)} 超过允许上限 {formatCNY(maxOffset)}（取报销总额与员工未核销借款较小值）
                    </div>
                  ) : (
                    <div className="text-slate-500 mt-1">
                      冲销后实际应付员工净额：
                      <span className="font-mono font-semibold text-slate-900">
                        {formatCNY(Math.max(0, activeRbm.totalAmount - clampedOffset))}
                      </span>
                      {clampedOffset === activeRbm.totalAmount && activeRbm.totalAmount > 0 && (
                        <span className="ml-1.5 text-emerald-700 font-medium">
                          （全额冲销，制证后自动核销预算并归档）
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    2. 项目成本中心分摊（主项目占比 %）
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={10}
                      max={100}
                      value={primaryRatio}
                      onChange={(e) => setPrimaryRatio(Math.min(100, Math.max(10, Number(e.target.value))))}
                      className="w-24 px-2.5 py-2 border border-slate-300 rounded font-mono"
                    />
                    <select
                      value={splitSecondProjectId}
                      onChange={(e) => {
                        setSplitSecondProjectId(e.target.value);
                        if (e.target.value && primaryRatio === 100) setPrimaryRatio(70);
                      }}
                      className="flex-1 px-2.5 py-2 border border-slate-300 rounded bg-white"
                    >
                      <option value="">不拆分（100% 归属主项目）</option>
                      {state.projects
                        .filter((p) => p.id !== activeRbm.projectId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            分摊余下 {100 - primaryRatio}% 至 {p.code}
                          </option>
                        ))}
                    </select>
                  </div>
                  {itemLevelAllocatedItems.length > 0 && (
                    <div className="mt-1.5 text-[11px] text-amber-800 bg-amber-50/70 border border-amber-200 rounded px-2 py-1">
                      提示：本单有 {itemLevelAllocatedItems.length} 笔明细已配置明细级多项目分摊，制证时将优先按明细级比例拆分，不受上方整单比例覆盖。
                    </div>
                  )}
                </div>
              </div>

              {/* 实时同步的待过账科目预览（与财务审核重分类实时联动） */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900">
                    同步会计科目与进项税预览（按审核后最新费用分类自动生成）
                  </div>
                  <button
                    onClick={() => openTraceModal(activeRbm.businessEventId)}
                    className="text-blue-700 hover:underline inline-flex items-center gap-1"
                  >
                    <GitBranch className="w-3 h-3" />
                    <span>追溯原始单据与审核意见</span>
                  </button>
                </div>
                {hasReclassLog && (
                  <div className="px-2.5 py-1.5 rounded border border-blue-200 bg-blue-50/60 text-[11px] text-blue-900">
                    已自动同步财务审核阶段的费用重分类结果：以下借方核算科目与可抵扣进项税额均按最新分类计算。
                  </div>
                )}
                <div className="border border-slate-200 rounded overflow-hidden">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <th className="px-3 py-1.5 font-medium">费用明细</th>
                        <th className="px-3 py-1.5 font-medium">最新映射科目</th>
                        <th className="px-3 py-1.5 font-medium text-right">计入成本</th>
                        <th className="px-3 py-1.5 font-medium text-right">可抵扣进项税</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeItems.map((it) => {
                        const cat = state.categories.find((c) => c.id === it.categoryId);
                        const tax = cat?.taxDeductible ? it.taxAmount : 0;
                        const net = Number((it.amount - tax).toFixed(2));
                        return (
                          <tr key={it.id}>
                            <td className="px-3 py-1.5 text-slate-800">{it.merchant}</td>
                            <td className="px-3 py-1.5">
                              <span className="font-mono text-slate-500 mr-1.5">{cat?.accountCode}</span>
                              <span className="text-slate-900">{cat?.accountName}</span>
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-900">
                              {formatCNY(net, true)}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-700">
                              {cat?.taxDeductible ? formatCNY(tax, true) : '不可抵扣'}
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-slate-50/80 font-semibold">
                        <td colSpan={2} className="px-3 py-1.5 text-slate-700">
                          合计（借方成本 + 进项税 = 核准总额）
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-900">
                          {formatCNY(activeRbm.totalAmount - previewTotalTax, true)}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums text-blue-700">
                          {formatCNY(previewTotalTax, true)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {activeRbm.auditLogs.length > 0 && (
                  <div className="p-2.5 rounded border border-slate-200 bg-slate-50/70 space-y-1">
                    <div className="font-medium text-slate-800 text-[11px]">
                      可追溯审核与重分类记录 ({activeRbm.auditLogs.length})
                    </div>
                    {activeRbm.auditLogs.slice(-3).map((l) => (
                      <div key={l.id} className="text-[11px] text-slate-600">
                        <span className="font-mono text-slate-400">{l.timestamp}</span> ·{' '}
                        <span className="font-medium text-slate-800">
                          {l.operatorName}({l.action})
                        </span>
                        ：{l.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={handleGenerateVoucher}
                  className="px-4 py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>生成会计凭证并推入付款队列</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-slate-400">
              请选择左侧待制证单据进行借款冲销与分摊制证
            </div>
          )}
        </div>
      </div>

      {/* 已生成会计凭证总账分录表 */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">
          已过账会计凭证 ({state.accountingEntries.length})
        </h3>
        {state.accountingEntries.map((acc) => {
          const le = state.organizations.find((o) => o.id === acc.legalEntityId);
          const srcRbm = state.reimbursements.find((r) => r.id === acc.reimbursementId);
          const traceEventId = acc.businessEventId || srcRbm?.businessEventId;
          const sourceBadgeLabel =
            acc.sourceLabel ||
            (acc.sourceType === 'corporate_card'
              ? '企业卡直付入账'
              : acc.sourceType === 'supplier_ap_accrual'
              ? '供应商应付确认（费用入账）'
              : acc.sourceType === 'supplier_ap_payment'
              ? '供应商付款清账（仅冲应付）'
              : acc.sourceType === 'saas_amortization'
              ? 'SaaS 周期摊销'
              : '员工报销核算');
          const sourceTone =
            acc.sourceType === 'supplier_ap_payment'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : acc.sourceType === 'corporate_card'
              ? 'bg-blue-50 text-blue-700 border-blue-200'
              : acc.sourceType === 'supplier_ap_accrual'
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : acc.sourceType === 'saas_amortization'
              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
              : 'bg-slate-100 text-slate-700 border-slate-200';
          return (
            <div key={acc.id} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-slate-900">{acc.voucherNo}</span>
                  <span className={`px-2 py-0.5 text-[11px] rounded border font-medium ${sourceTone}`}>
                    {sourceBadgeLabel}
                  </span>
                  <span>·</span>
                  <span>{le?.name}</span>
                  <span>·</span>
                  <span className="font-mono text-slate-600">源单据 {acc.reimbursementCode}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono tabular-nums text-slate-600">
                    过账日期 {acc.postingDate} · 借贷平衡 {formatCNY(acc.totalDebit, true)}
                  </span>
                  {traceEventId && (
                    <button
                      onClick={() => openTraceModal(traceEventId)}
                      className="text-blue-700 hover:underline inline-flex items-center gap-1"
                    >
                      <GitBranch className="w-3 h-3" />
                      <span>追溯全链路</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="px-4 py-2 font-medium w-12">行</th>
                      <th className="px-4 py-2 font-medium">会计科目</th>
                      <th className="px-4 py-2 font-medium">摘要与项目辅助核算</th>
                      <th className="px-4 py-2 font-medium text-right">借方 (CNY)</th>
                      <th className="px-4 py-2 font-medium text-right">贷方 (CNY)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {acc.lines.map((l, idx) => (
                      <tr key={`${acc.id}-${l.lineNo ?? idx}`}>
                        <td className="px-4 py-2 font-mono text-slate-400">{l.lineNo ?? idx + 1}</td>
                        <td className="px-4 py-2">
                          <span className="font-mono text-slate-600 mr-2">{l.accountCode}</span>
                          <span className="font-medium text-slate-900">{l.accountName}</span>
                        </td>
                        <td className="px-4 py-2 text-slate-600">
                          {l.summary}
                          {l.projectCode && (
                            <span className="ml-2 font-mono text-slate-400">[{l.projectCode}]</span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-900">
                          {l.direction === 'debit' ? formatCNY(l.amount, true) : ''}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-900">
                          {l.direction === 'credit' ? formatCNY(l.amount, true) : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const PaymentsPage: React.FC = () => {
  const {
    state,
    initiateOrAdvancePayment,
    simulatePaymentFailure,
    retryFailedPayment,
    advanceSupplierPayment,
    simulateSupplierPaymentFailure,
    retrySupplierPayment,
    batchPayPending,
    openTraceModal,
  } = usePlatform();

  const [payFilter, setPayFilter] = useState<'all' | 'employee' | 'supplier'>('all');

  const filteredPayments = state.payments.filter((p) => {
    const isSup = p.paymentType === 'supplier_ap' || p.paymentType === 'saas_subscription';
    if (payFilter === 'supplier') return isSup;
    if (payFilter === 'employee') return !isSup;
    return true;
  });

  const pendingEmpCnt = state.payments.filter(
    (p) => p.status === 'pending' && p.paymentType !== 'supplier_ap'
  ).length;
  const pendingCnt = state.payments.filter((p) => p.status === 'pending').length;
  const processingCnt = state.payments.filter((p) => p.status === 'processing').length;
  const failedCnt = state.payments.filter((p) => p.status === 'failed').length;
  const paidTotal = state.payments
    .filter((p) => p.status === 'paid')
    .reduce((s, p) => s + p.amount, 0);
  const supplierPayCnt = state.payments.filter(
    (p) => p.paymentType === 'supplier_ap' || p.paymentType === 'saas_subscription'
  ).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="资金付款管理（员工报销 + 供应商对公统一出纳台）"
        subtitle="报销审批通过与应付确认均不等于资金已付款；仅银行回执确认到账后才核销预算与应付余额并自动归档，退票失败时严禁扣减应付未付余额或核销预算。"
        actions={
          <button
            disabled={pendingEmpCnt === 0}
            onClick={batchPayPending}
            className="px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>批量发起员工待付款 ({pendingEmpCnt})</span>
          </button>
        }
      />

      <MetricStrip
        items={[
          { label: '待出纳发起', value: `${pendingCnt} 笔`, subtext: '已制证/已立账，尚未打款' },
          { label: '银企处理中', value: `${processingCnt} 笔`, subtext: '银行处理中，未到账', tone: 'warning' },
          {
            label: '付款失败退票',
            value: `${failedCnt} 笔`,
            subtext: '预算锁定/应付未付不变',
            tone: failedCnt > 0 ? 'danger' : 'default',
          },
          { label: '已打款到账累计', value: formatCNY(paidTotal), subtext: '含员工报销与对公付款', tone: 'success' },
          { label: '供应商对公付款', value: `${supplierPayCnt} 笔`, subtext: '支持分期清账与退票重发' },
          { label: '资金预算联动', value: '实时守恒', subtext: '到账核销 / 失败锁定' },
        ]}
      />

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md w-fit text-xs">
        {[
          { id: 'all', label: `全部付款 (${state.payments.length})` },
          { id: 'employee', label: `员工报销付款 (${state.payments.length - supplierPayCnt})` },
          { id: 'supplier', label: `供应商对公付款 (${supplierPayCnt})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setPayFilter(tab.id as typeof payFilter)}
            className={`px-3 py-1.5 rounded font-medium transition-colors ${
              payFilter === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="px-4 py-3 font-medium">付款单号 / 源业务单据</th>
                <th className="px-4 py-3 font-medium">收款方与开户行</th>
                <th className="px-4 py-3 font-medium">支付通道与流水</th>
                <th className="px-4 py-3 font-medium">源单据状态（报销/应付维度）</th>
                <th className="px-4 py-3 font-medium">付款状态（资金出纳维度）</th>
                <th className="px-4 py-3 font-medium text-right">实付金额</th>
                <th className="px-4 py-3 font-medium text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPayments.map((pay) => {
                const isSupplierPay =
                  pay.paymentType === 'supplier_ap' || pay.paymentType === 'saas_subscription';
                const rbm = !isSupplierPay
                  ? state.reimbursements.find((r) => r.id === pay.reimbursementId)
                  : undefined;
                const ap = isSupplierPay
                  ? state.accountsPayable.find((a) => a.id === pay.accountsPayableId)
                  : undefined;
                const traceEventId = ap?.businessEventId || rbm?.businessEventId;
                const srcMeta = isSupplierPay
                  ? ap
                    ? {
                        label:
                          ap.status === 'archived' || ap.status === 'paid'
                            ? '应付已结清'
                            : ap.status === 'partially_paid'
                            ? `部分付款(未付 ${formatCNY(ap.unpaidAmount)})`
                            : `应付待付(${formatCNY(ap.unpaidAmount)})`,
                        tone:
                          ap.status === 'archived' || ap.status === 'paid'
                            ? ('success' as const)
                            : ('warning' as const),
                      }
                    : { label: '供应商对公应付', tone: 'info' as const }
                  : rbm
                  ? getReimbursementStatusMeta(rbm.status)
                  : pay.status === 'paid'
                  ? { label: '历史已归档', tone: 'success' as const }
                  : { label: '已制证入账（未付款）', tone: 'info' as const };
                const payMeta = getPaymentStatusMeta(pay);

                return (
                  <tr key={pay.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-slate-900 flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                        {pay.paymentNo}
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-sans rounded ${
                            isSupplierPay
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isSupplierPay ? '对公付款' : '员工报销'}
                        </span>
                      </div>
                      <div className="font-mono text-slate-500 mt-0.5">
                        {pay.accountsPayableCode || pay.reimbursementCode}
                        {pay.installmentLabel ? ` · ${pay.installmentLabel}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{pay.payeeName}</div>
                      <div className="text-slate-500 font-mono">
                        {pay.bankName} · {pay.bankAccount}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{pay.channel}</div>
                      <div className="font-mono text-slate-400 mt-0.5">
                        {pay.bankSerialNo || `计划付款日 ${pay.scheduledDate}`}
                        {pay.retryCount ? ` · 重发第 ${pay.retryCount} 次` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusLabel label={srcMeta.label} tone={srcMeta.tone} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusLabel
                        label={
                          pay.status === 'paid' && pay.paidAt
                            ? `${payMeta.label} (${pay.paidAt})`
                            : payMeta.label
                        }
                        tone={payMeta.tone}
                      />
                      {pay.status === 'failed' && pay.failReason && (
                        <div className="mt-1 text-[11px] text-rose-700 max-w-xs leading-snug">
                          退票原因：{pay.failReason}（{isSupplierPay ? '应付未付余额与预算均未扣减' : '预算未转已使用，继续锁定占用'}）
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCNY(pay.amount)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        {pay.status === 'pending' && (
                          <button
                            onClick={() =>
                              isSupplierPay
                                ? advanceSupplierPayment(pay.id)
                                : initiateOrAdvancePayment(pay.id)
                            }
                            className="px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded"
                          >
                            发起银企付款
                          </button>
                        )}
                        {pay.status === 'processing' && (
                          <>
                            <button
                              onClick={() =>
                                isSupplierPay
                                  ? advanceSupplierPayment(pay.id)
                                  : initiateOrAdvancePayment(pay.id)
                              }
                              className="px-3 py-1.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded"
                            >
                              {isSupplierPay ? '确认对公到账并清账' : '确认回执并核销归档'}
                            </button>
                            <button
                              onClick={() =>
                                isSupplierPay
                                  ? simulateSupplierPaymentFailure(
                                      pay.id,
                                      '供应商对公收款账号开户行联行号校验异常，银企退票'
                                    )
                                  : simulatePaymentFailure(
                                      pay.id,
                                      '收款人银行卡开户行联行号异常，银企通道退票'
                                    )
                              }
                              className="px-2.5 py-1.5 text-xs font-medium text-rose-700 border border-rose-200 bg-white hover:bg-rose-50 rounded inline-flex items-center gap-1"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              <span>模拟退票失败</span>
                            </button>
                          </>
                        )}
                        {pay.status === 'failed' && (
                          <button
                            onClick={() =>
                              isSupplierPay
                                ? retrySupplierPayment(pay.id)
                                : retryFailedPayment(pay.id)
                            }
                            className="px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>修正账号并重发付款</span>
                          </button>
                        )}
                        {traceEventId && (
                          <button
                            onClick={() => openTraceModal(traceEventId)}
                            className="text-blue-700 hover:underline inline-flex items-center gap-1"
                          >
                            <GitBranch className="w-3 h-3" />
                            <span>追溯</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const ArchivesPage: React.FC = () => {
  const { state, openTraceModal } = usePlatform();

  const spendModeLabel = (mode?: string) => {
    if (mode === 'corporate_card') return '企业卡直付';
    if (mode === 'supplier_ap') return '供应商对公应付';
    if (mode === 'saas_subscription') return 'SaaS 订阅';
    return '员工个人报销';
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="电子会计档案（全支出模式统一归档）"
        subtitle="依据国家电子会计档案规范，自动将员工报销、企业卡直付及供应商对公采购的业务事件、电子发票、合同、凭证与回单封装为不可篡改数字档案。"
      />

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="px-4 py-3 font-medium">档案编号 / 支出模式</th>
                <th className="px-4 py-3 font-medium">源业务事件与法人</th>
                <th className="px-4 py-3 font-medium">封装关联对象</th>
                <th className="px-4 py-3 font-medium">防篡改哈希与保存期限</th>
                <th className="px-4 py-3 font-medium text-right">归档金额</th>
                <th className="px-4 py-3 font-medium text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.archiveRecords.map((arc) => {
                const evt = state.businessEvents.find((e) => e.id === arc.businessEventId);
                const le = state.organizations.find((o) => o.id === arc.legalEntityId);
                const rbm = state.reimbursements.find((r) => r.id === arc.reimbursementId);
                const txn = arc.transactionId
                  ? state.transactions.find((t) => t.id === arc.transactionId)
                  : undefined;
                const ap = arc.accountsPayableId
                  ? state.accountsPayable.find((a) => a.id === arc.accountsPayableId)
                  : undefined;
                const acc = state.accountingEntries.find((a) => a.id === arc.accountingEntryId);
                const pay = state.payments.find((p) => p.id === arc.paymentId);

                return (
                  <tr key={arc.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-slate-900 flex items-center gap-1.5">
                        <Archive className="w-3.5 h-3.5 text-slate-400" />
                        {arc.archiveNo}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 text-[10px] rounded bg-slate-100 text-slate-700">
                          {spendModeLabel(arc.spendMode)}
                        </span>
                        <span className="font-mono text-slate-400">{arc.archivedAt}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{evt?.title || '统一支出归档事件'}</div>
                      <div className="text-slate-500 mt-0.5">{le?.name}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      <div>
                        {rbm
                          ? `报销 ${rbm.code}`
                          : ap
                          ? `应付 ${ap.code}`
                          : txn
                          ? `企业卡 ${txn.code}`
                          : '业务源单'}{' '}
                        · 凭证 {acc?.voucherNo || '已过账'}
                      </div>
                      <div>
                        {pay ? `付款 ${pay.paymentNo}` : '企业卡账单直结（无个人报销付款）'} · 发票{' '}
                        {arc.invoiceIds.length} 张
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-slate-600">{arc.integrityHash}</div>
                      <div className="text-emerald-700 mt-0.5">
                        已封存 · 法定保存 {arc.retentionYears} 年
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCNY(arc.totalAmount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openTraceModal(arc.businessEventId)}
                        className="px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 rounded hover:bg-blue-50 inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                        <span>查阅全链路档案</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
