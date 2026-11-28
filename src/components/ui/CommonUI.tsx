import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  GitBranch,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import { usePlatform } from '../../store/PlatformContext';

export function formatCNY(amount: number, showDecimals = false): string {
  return `¥${amount.toLocaleString('zh-CN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 2,
  })}`;
}

export const formatMoney = (amount: number): string => formatCNY(amount, false);

export const StatusBadge: React.FC<{
  label: string;
  tone: 'slate' | 'blue' | 'indigo' | 'emerald' | 'amber' | 'rose';
}> = ({ label, tone }) => {
  const toneStyles: Record<typeof tone, string> = {
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    rose: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${toneStyles[tone]}`}
    >
      {label}
    </span>
  );
};

export const SectionCard: React.FC<{
  title: string;
  subtitle?: string;
  extra?: React.ReactNode;
  noPadding?: boolean;
  children: React.ReactNode;
}> = ({ title, subtitle, extra, noPadding, children }) => (
  <div className="bg-white border border-slate-200/85 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
    <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {extra && <div>{extra}</div>}
    </div>
    <div className={noPadding ? '' : 'p-5'}>{children}</div>
  </div>
);

export const StatusLabel: React.FC<{
  label: string;
  tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
}> = ({ label, tone }) => {
  const styles = {
    neutral: 'text-slate-600',
    info: 'text-teal-700',
    success: 'text-emerald-700',
    warning: 'text-amber-700',
    danger: 'text-rose-700',
  };
  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'danger'
      ? XCircle
      : tone === 'warning'
      ? AlertTriangle
      : tone === 'info'
      ? Clock
      : Info;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${styles[tone]}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
};

export const PageHeader: React.FC<{
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200/80">
    <div className="min-w-0">
      <h1 className="text-[22px] font-semibold tracking-tight text-slate-900">{title}</h1>
      <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
    </div>
    {actions && <div className="flex items-center gap-2.5 shrink-0">{actions}</div>}
  </div>
);

export const MetricStrip: React.FC<{
  items: {
    label: string;
    value: string;
    subtext?: string;
    tone?: 'default' | 'danger' | 'warning' | 'success';
  }[];
}> = ({ items }) => (
  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-px bg-slate-200/80 border border-slate-200/85 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.02)] overflow-hidden">
    {items.map((item, idx) => (
      <div key={idx} className="bg-white px-4 py-4">
        <div className="text-xs text-slate-500 truncate">{item.label}</div>
        <div
          className={`mt-1.5 text-xl font-semibold font-mono tabular-nums ${
            item.tone === 'danger'
              ? 'text-rose-700'
              : item.tone === 'warning'
              ? 'text-amber-700'
              : item.tone === 'success'
              ? 'text-emerald-700'
              : 'text-slate-900'
          }`}
        >
          {item.value}
        </div>
        {item.subtext && <div className="mt-1 text-xs text-slate-400 truncate">{item.subtext}</div>}
      </div>
    ))}
  </div>
);

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = usePlatform();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-md w-full pointer-events-none">
      {toasts.map((t) => {
        const borderTone =
          t.tone === 'success'
            ? 'border-emerald-200 bg-white'
            : t.tone === 'danger'
            ? 'border-rose-200 bg-white'
            : t.tone === 'warning'
            ? 'border-amber-200 bg-white'
            : 'border-slate-200 bg-white';
        const iconTone =
          t.tone === 'success'
            ? 'text-emerald-600'
            : t.tone === 'danger'
            ? 'text-rose-600'
            : t.tone === 'warning'
            ? 'text-amber-600'
            : 'text-teal-700';

        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'danger'
            ? XCircle
            : t.tone === 'warning'
            ? AlertTriangle
            : Info;

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-lg border shadow-lg ${borderTone}`}
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconTone}`} />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-slate-900">{t.title}</div>
              {t.description && <div className="text-xs text-slate-500 mt-0.5">{t.description}</div>}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="text-slate-400 hover:text-slate-600 p-0.5"
              aria-label="关闭通知"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

// 全链路业务对象追溯抽屉（证明15个业务对象真实关联）
export const ObjectTraceDrawer: React.FC = () => {
  const { state, traceBusinessEventId, closeTraceModal } = usePlatform();
  if (!traceBusinessEventId) return null;

  const evt = state.businessEvents.find((e) => e.id === traceBusinessEventId);
  if (!evt) return null;

  const owner = state.employees.find((e) => e.id === evt.ownerId);
  const dept = state.organizations.find((o) => o.id === evt.departmentId);
  const proj = state.projects.find((p) => p.id === evt.projectId);
  const req = state.expenseRequests.find((r) => r.businessEventId === evt.id);
  const contracts = state.purchaseContracts.filter((c) => c.businessEventId === evt.id);
  const aps = state.accountsPayable.filter((a) => a.businessEventId === evt.id);
  const saasSubs = state.saasSubscriptions.filter((s) => s.businessEventId === evt.id);
  const reservationMap = new Map<string, (typeof state.budgetReservations)[number]>();
  state.budgetReservations.forEach((br) => {
    if (
      br.businessEventId === evt.id ||
      (req && br.expenseRequestId === req.id) ||
      contracts.some((c) => c.budgetReservationId === br.id)
    ) {
      reservationMap.set(br.id, br);
    }
  });
  const reservations = Array.from(reservationMap.values());
  const reservation = reservations[0];
  const budget = reservation
    ? state.budgets.find((b) => b.id === reservation.budgetId)
    : state.budgets.find((b) => b.departmentId === evt.departmentId);
  const txns = state.transactions.filter((t) => t.businessEventId === evt.id);
  const items = state.expenseItems.filter((i) => i.businessEventId === evt.id);
  const invoices = state.invoices.filter(
    (inv) =>
      items.some((i) => i.invoiceId === inv.id) ||
      txns.some((t) => t.invoiceId === inv.id) ||
      aps.some((a) => a.invoiceIds.includes(inv.id))
  );
  const reimbursements = state.reimbursements.filter((r) => r.businessEventId === evt.id);
  const approvals = state.approvals.filter(
    (a) =>
      a.targetId === req?.id ||
      reimbursements.some((r) => r.id === a.targetId) ||
      contracts.some((c) => c.id === a.targetId) ||
      saasSubs.some((s) => s.id === a.targetId) ||
      txns.some((t) => t.id === a.targetId)
  );
  const vouchers = state.accountingEntries.filter(
    (acc) =>
      acc.businessEventId === evt.id ||
      reimbursements.some((r) => r.id === acc.reimbursementId) ||
      txns.some((t) => t.id === acc.transactionId) ||
      aps.some((a) => a.id === acc.accountsPayableId) ||
      saasSubs.some((s) => s.id === acc.saasSubscriptionId)
  );
  const payments = state.payments.filter(
    (p) =>
      reimbursements.some((r) => r.id === p.reimbursementId) ||
      aps.some((a) => a.id === p.accountsPayableId)
  );
  const archives = state.archiveRecords.filter((a) => a.businessEventId === evt.id);
  const usedInstruments = state.paymentInstruments.filter((pi) =>
    txns.some((t) => t.paymentInstrumentId === pi.id) ||
    saasSubs.some((s) => s.paymentInstrumentId === pi.id)
  );
  const linkedSuppliers = state.suppliers.filter(
    (sup) =>
      contracts.some((c) => c.supplierId === sup.id) ||
      aps.some((a) => a.supplierId === sup.id) ||
      saasSubs.some((s) => s.supplierId === sup.id)
  );

  const totalReservedAmount = Number(
    reservations.reduce((s, r) => s + r.reservedAmount, 0).toFixed(2)
  );
  const totalSettledAmount = Number(
    reservations.reduce((s, r) => s + r.settledAmount, 0).toFixed(2)
  );
  const totalReleasedAmount = Number(
    reservations.reduce((s, r) => s + r.releasedAmount, 0).toFixed(2)
  );
  const remainingReserved = Number(
    reservations
      .reduce(
        (s, r) => s + Math.max(0, r.reservedAmount - r.settledAmount - r.releasedAmount),
        0
      )
      .toFixed(2)
  );

  const multiItemInvoices = invoices.filter(
    (inv) => items.filter((i) => i.invoiceId === inv.id).length > 1
  );
  const multiProjectItems = items.filter(
    (i) => i.projectAllocations && i.projectAllocations.length > 1
  );

  // V1.2 9问统一对账校验结论
  const cardTxns = txns.filter(
    (t) =>
      t.spendMode === 'corporate_card' ||
      t.source === 'corporate_card' ||
      t.source === 'virtual_card' ||
      t.source === 'corporate_account'
  );
  const hasCardSpend = cardTxns.length > 0;
  const hasApSpend = aps.length > 0;
  const hasSaasSpend = saasSubs.length > 0;
  const hasReimbSpend = reimbursements.some(
    (r) => r.status !== 'withdrawn' && r.status !== 'rejected'
  );
  const hasDuplicatePayoutRisk =
    (hasCardSpend &&
      reimbursements.some((r) =>
        r.expenseItemIds.some((id) => items.find((i) => i.id === id)?.spendMode === 'corporate_card')
      )) ||
    aps.some((a) => a.paidAmount + (a.offsetAmount || 0) > a.totalAmount + 0.01);
  const auditNineQuestions = [
    { q: '1. 为什么发生', a: `${evt.title}（${evt.purpose.slice(0, 32)}）` },
    {
      q: '2. 谁批准的',
      a:
        approvals.length > 0
          ? approvals
              .map(
                (a) =>
                  `${state.employees.find((e) => e.id === a.approverId)?.name || '审批人'}(${a.status})`
              )
              .join('、')
          : '规则直通/待审批',
    },
    {
      q: '3. 谁消费 / 收款',
      a:
        linkedSuppliers.length > 0
          ? `供应商收款：${linkedSuppliers.map((s) => s.name).join('、')}`
          : `${owner?.name || '-'}（${dept?.name || ''}）`,
    },
    {
      q: '4. 什么支付工具',
      a:
        usedInstruments.length > 0
          ? usedInstruments.map((pi) => `${pi.typeLabel} ${pi.maskedCardNo}`).join('、')
          : hasApSpend
          ? '企业对公银行账户转账'
          : hasReimbSpend
          ? '员工个人垫付 + 报销打款'
          : '待发生支付',
    },
    {
      q: '5. 哪张发票',
      a:
        invoices.length > 0
          ? invoices.map((i) => `${i.invoiceNumber}(${formatCNY(i.totalAmount)})`).join('、')
          : '暂无电子发票',
    },
    {
      q: '6. 是否已核算',
      a:
        vouchers.length > 0
          ? `已过账 ${vouchers.length} 张凭证（${vouchers.map((v) => v.voucherNo).join('、')}）`
          : '尚未生成会计凭证',
    },
    {
      q: '7. 是否已付款',
      a:
        hasCardSpend &&
        !hasApSpend &&
        !hasReimbSpend &&
        cardTxns.every((t) =>
          ['archived', 'accounted', 'voided', 'refunded'].includes(t.cardSettlementStatus || '')
        )
          ? '企业卡已直付清分/冲销（0 员工报销打款）'
          : payments.length > 0
          ? `实付 ${formatCNY(payments.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0))}（${payments.filter((p) => p.status === 'paid').length}/${payments.length} 笔到账）`
          : '尚未完成资金付款',
    },
    {
      q: '8. 预算是否核销',
      a:
        reservations.length > 0
          ? `共 ${reservations.length} 笔占用：已核销 ${formatCNY(totalSettledAmount)} / 已释放 ${formatCNY(totalReleasedAmount)} / 剩余锁定 ${formatCNY(remainingReserved)}`
          : txns.some((t) => t.budgetSettled) || aps.some((a) => a.paidAmount > 0)
          ? '已按实际出账核销统一预算池'
          : '待付款或入账后核销',
    },
    {
      q: '9. 是否存在重复付款',
      a: hasDuplicatePayoutRisk ? '警告：检测到潜在重复打款' : '无重复付款（四类支出严格防重隔离）',
    },
  ];

  const chainSteps = [
    {
      index: '01',
      objectType: 'BusinessEvent · 业务事件（源头锚点）',
      active: true,
      title: `${evt.code} · ${evt.title}`,
      meta: `${owner?.name || ''} · ${dept?.name || ''} · ${evt.destinationCity || '本地'} · ${evt.startDate} 至 ${evt.endDate}`,
      detail: evt.purpose + (proj ? `（主关联项目：${proj.code} ${proj.name}）` : ''),
    },
    {
      index: '02',
      objectType: 'ExpenseRequest · 事前费用申请',
      active: Boolean(req),
      title: req ? `${req.code} · 申请预估 ${formatCNY(req.totalEstimatedAmount)}` : '事后直接发生费用（无事前申请单）',
      meta: req
        ? `状态：${req.status} · 命中 ${req.appliedPolicyIds.length} 条费用规则`
        : '直接进入事后费用归集',
      detail: req
        ? req.estimatedBreakdown.map((b) => `${b.label} ${formatCNY(b.amount)}`).join(' · ')
        : '无事前申请明细',
    },
    {
      index: '03',
      objectType: 'BudgetReservation · 预算占用与分批/撤销台账',
      active: reservations.length > 0,
      title:
        reservations.length > 0
          ? `共 ${reservations.length} 笔占用单（${reservations.map((r) => `${r.id}:${r.status}`).join(' / ')} · 当前锁定 ${formatCNY(remainingReserved)}）`
          : budget
          ? `直接核销预算池：${budget.code} ${budget.name}`
          : '未关联预算池',
      meta:
        reservations.length > 0
          ? `累计原预占 ${formatCNY(totalReservedAmount)} · 累计核销 ${formatCNY(totalSettledAmount)} · 累计释放 ${formatCNY(totalReleasedAmount)} · 剩余占用 ${formatCNY(remainingReserved)}`
          : budget
          ? `可用余额 ${formatCNY(budget.totalAmount - budget.reservedAmount - budget.usedAmount)}`
          : '—',
      detail:
        reservations.length > 1
          ? '同一业务事件可包含多笔预算占用（如事前申请预占、合同追加预占、SaaS 续费占用等），系统按笔追踪核销与释放并汇总守恒。'
          : reservation?.status === 'partially_settled'
          ? '部分报销/分期付款仅冲减实际核销金额，剩余占用保持锁定供同事件后续业务使用，结清或终止后释放。'
          : '撤销/驳回/合同终止时，事前占用自动保留或释放，避免重复扣减与额度丢失。',
    },
    {
      index: '04',
      objectType: 'Transaction · 消费交易流水',
      active: txns.length > 0,
      title: `已同步 ${txns.length} 笔消费交易`,
      meta: `消费总额 ${formatCNY(txns.reduce((s, t) => s + t.amount, 0))}`,
      detail: txns.length > 0 ? txns.map((t) => `${t.merchant}(${formatCNY(t.amount)})`).join('；') : '尚未产生消费记录',
    },
    {
      index: '05',
      objectType: 'Invoice · 电子发票（支持 1 票关联 N 笔明细）',
      active: invoices.length > 0,
      title: `关联 ${invoices.length} 张电子凭证${multiItemInvoices.length > 0 ? `（含 ${multiItemInvoices.length} 张一票多明细拆分）` : ''}`,
      meta: `票面价税合计 ${formatCNY(invoices.reduce((s, inv) => s + inv.totalAmount, 0))} · 进项税 ${formatCNY(invoices.reduce((s, inv) => s + inv.taxAmount, 0), true)}`,
      detail:
        invoices.length > 0
          ? invoices
              .map((inv) => {
                const linkedCount = items.filter((i) => i.invoiceId === inv.id).length;
                return `${inv.typeLabel} ${inv.invoiceNumber}(${formatCNY(inv.totalAmount)}${linkedCount > 1 ? ` → 分摊至 ${linkedCount} 笔明细` : ''})`;
              })
              .join('；')
          : '待补充关联电子发票',
    },
    {
      index: '06',
      objectType: 'ExpenseItem · 费用明细（支持单笔多项目分摊）',
      active: items.length > 0,
      title: `共 ${items.length} 笔费用明细${multiProjectItems.length > 0 ? `（含 ${multiProjectItems.length} 笔多项目分摊）` : ''}`,
      meta: `明细合计 ${formatCNY(items.reduce((s, i) => s + i.amount, 0))} · 未报销 ${items.filter((i) => !i.reimbursementId).length} 笔`,
      detail:
        items.length > 0
          ? items
              .map((i) => {
                const projText =
                  i.projectAllocations && i.projectAllocations.length > 1
                    ? `[多项目:${i.projectAllocations.map((pa) => `${state.projects.find((p) => p.id === pa.projectId)?.code || pa.projectId} ${pa.ratio}%`).join('+')}]`
                    : '';
                return `${i.code} ${i.merchant}(${formatCNY(i.amount)})${projText}`;
              })
              .join('；')
          : '暂无费用明细',
    },
    {
      index: '07',
      objectType: 'Reimbursement · 报销单（支持 1 事件 → N 笔分批报销）',
      active: reimbursements.length > 0,
      title:
        reimbursements.length > 0
          ? `共关联 ${reimbursements.length} 笔报销单：` +
            reimbursements
              .map((r) => `${r.code}(${formatCNY(r.totalAmount)} · ${r.status}${r.isPartialReimbursement ? '·分批' : ''})`)
              .join(' / ')
          : '尚未生成报销单',
      meta: `有效报销总额 ${formatCNY(reimbursements.filter((r) => r.status !== 'withdrawn' && r.status !== 'rejected').reduce((s, r) => s + r.totalAmount, 0))}`,
      detail:
        reimbursements.length > 1
          ? '同一业务事件已按分批/撤销重提产生多笔独立报销单，各单独立审核、制证、付款与归档。'
          : reimbursements.length === 1
          ? `包含 ${reimbursements[0].expenseItemIds.length} 笔明细，预计付款日 ${reimbursements[0].expectedPayDate}`
          : '可在“我的报销”中一键归集待报销明细',
    },
    {
      index: '08',
      objectType: 'Approval & Audit · 审批与财务审核意见全留痕',
      active:
        approvals.length > 0 || reimbursements.some((r) => r.auditLogs && r.auditLogs.length > 0),
      title: `共 ${approvals.length} 条管理审批 · ${reimbursements.reduce((s, r) => s + r.auditLogs.length, 0)} 条财务审核/调类意见`,
      meta:
        reimbursements.flatMap((r) => r.auditLogs).length > 0
          ? `最新财务留痕：${reimbursements.flatMap((r) => r.auditLogs).slice(-1)[0].operatorName} · ${reimbursements.flatMap((r) => r.auditLogs).slice(-1)[0].action}`
          : approvals.length > 0
          ? `最新审批节点：${approvals[0].stepName} (${approvals[0].status})`
          : '等待审批与审核触发',
      detail: [
        ...approvals.map(
          (a) => `[审批] ${a.targetCode} ${a.stepName}:${a.status}${a.comment ? `（${a.comment}）` : ''}`
        ),
        ...reimbursements.flatMap((r) =>
          r.auditLogs.map(
            (l) => `[审核·${r.code}] ${l.timestamp} ${l.operatorName}(${l.operatorRole}) ${l.action}：${l.reason}`
          )
        ),
      ].join(' ｜ ') || '尚未产生审批或审核留痕',
    },
    {
      index: '09',
      objectType: 'AccountingEntry · 会计核算凭证',
      active: vouchers.length > 0,
      title:
        vouchers.length > 0
          ? vouchers.map((v) => `${v.voucherNo} · 借贷平衡 ${formatCNY(v.totalDebit)}`).join(' / ')
          : '待财务审核通过后生成凭证',
      meta:
        vouchers.length > 0
          ? `共 ${vouchers.length} 张凭证 · 累计借款冲销 ${formatCNY(vouchers.reduce((s, v) => s + v.advanceOffsetAmount, 0))}`
          : '未制证',
      detail:
        vouchers.length > 0
          ? vouchers
              .map((v) => `${v.voucherNo}(${v.postingDate}，${v.lines.length}条分录)`)
              .join('；')
          : '尚未完成总账核算',
    },
    {
      index: '10',
      objectType: 'Payment & ArchiveRecord · 银企付款（独立于报销状态）与电子会计档案',
      active: payments.length > 0 || archives.length > 0,
      title:
        payments.length > 0
          ? payments
              .map((p) => {
                const pLabel =
                  p.status === 'paid'
                    ? '已打款到账'
                    : p.status === 'failed'
                    ? `付款失败退票（${p.failReason || '银行退票'}）`
                    : p.status === 'processing'
                    ? '银企处理中（未到账）'
                    : '待出纳发起（未付款）';
                return `${p.paymentNo} · ${formatCNY(p.amount)} [${pLabel}]`;
              })
              .join(' / ')
          : '未生成付款单（报销审核通过不代表已付款）',
      meta:
        archives.length > 0
          ? archives.map((a) => `${a.archiveNo}(${a.retentionYears}年 · ${a.integrityHash})`).join(' / ')
          : '仅银企付款成功（或全额借款冲销）后核销预算并自动封装电子档案',
      detail:
        payments.some((p) => p.bankSerialNo)
          ? payments
              .filter((p) => p.bankSerialNo)
              .map((p) => `${p.paymentNo} 银行回单 ${p.bankSerialNo}`)
              .join('；')
          : payments.some((p) => p.status === 'failed')
          ? '付款退票失败时，预算不转已使用且维持原事前占用锁定，等待资金出纳修正账号重发。'
          : hasCardSpend
          ? '企业卡消费由财务直接制证归档，贷记 2241.05 应付企业卡待清分款，不生成员工报销打款。'
          : '待资金出纳执行银企直联付款',
    },
    ...(contracts.length > 0 || aps.length > 0 || saasSubs.length > 0 || usedInstruments.length > 0
      ? [
          {
            index: '11',
            objectType: 'V1.2 Enterprise Spend · 企业支付工具 / 供应商合同 / 应付 AP / SaaS 订阅',
            active: true,
            title: [
              usedInstruments.length > 0 ? `支付工具 ${usedInstruments.map((i) => i.code).join(',')}` : '',
              contracts.length > 0 ? `合同 ${contracts.map((c) => `${c.code}(${c.status})`).join(',')}` : '',
              aps.length > 0
                ? `应付 ${aps.map((a) => `${a.code}(已付${formatCNY(a.paidAmount)}/未付${formatCNY(a.unpaidAmount)}/冲减${formatCNY(a.offsetAmount || 0)})`).join(',')}`
                : '',
              saasSubs.length > 0 ? `SaaS ${saasSubs.map((s) => `${s.softwareName}(${s.status})`).join(',')}` : '',
            ]
              .filter(Boolean)
              .join(' · '),
            meta:
              linkedSuppliers.length > 0
                ? `供应商：${linkedSuppliers.map((s) => `${s.name} (${s.maskedBankAccount})`).join('；')}`
                : '企业直付通道',
            detail:
              aps.length > 0
                ? '应付账款严格满足 总额 = 已付 + 未付 + 已确认冲减；费用仅于应付确认时计提一次，后续分期对公付款仅冲销 2202 应付科目，绝不重复记费。'
                : '同一业务事件可混合承载员工报销、企业卡直付、供应商应付及 SaaS 订阅，共享同一套统一预算、规则与核算底座。',
          },
        ]
      : []),
  ];

  const activeReimbursements = reimbursements.filter(
    (r) => r.status !== 'withdrawn' && r.status !== 'rejected'
  );
  const preReservedAmount =
    reservations.length > 0
      ? totalReservedAmount
      : req?.totalEstimatedAmount ?? contracts.reduce((s, c) => s + c.totalAmount, 0);
  const approvedReimbTotal = activeReimbursements.reduce((s, r) => s + r.totalAmount, 0);
  const advanceOffsetTotal = vouchers.reduce((s, v) => s + (v.advanceOffsetAmount || 0), 0);
  const paidAmount = payments
    .filter((p) => p.status === 'paid')
    .reduce((s, p) => s + p.amount, 0);
  const pendingPayAmount = payments
    .filter((p) => p.status === 'pending' || p.status === 'processing')
    .reduce((s, p) => s + p.amount, 0);
  const failedPayAmount = payments
    .filter((p) => p.status === 'failed')
    .reduce((s, p) => s + p.amount, 0);
  const expectedNetPayable = Math.max(0, Number((approvedReimbTotal - advanceOffsetTotal).toFixed(2)));
  const unvoucheredPayable = Math.max(
    0,
    Number((expectedNetPayable - paidAmount - pendingPayAmount - failedPayAmount).toFixed(2))
  );

  // V1.2 模式感知金额核算（防止非报销模式错误显示 ¥0 报销对账）
  const cardChargeGross = Number(
    cardTxns
      .filter((t) => t.transactionKind !== 'refund' && t.transactionKind !== 'partial_refund')
      .reduce((s, t) => s + t.amount, 0)
      .toFixed(2)
  );
  const cardRefundAndVoid = Number(
    cardTxns
      .filter((t) => t.transactionKind !== 'refund' && t.transactionKind !== 'partial_refund')
      .reduce((s, t) => s + (t.isVoided ? t.amount : t.refundedAmount || 0), 0)
      .toFixed(2)
  );
  const cardNetSpend = Math.max(0, Number((cardChargeGross - cardRefundAndVoid).toFixed(2)));
  const cardAccountedNet = Number(
    cardTxns
      .filter(
        (t) =>
          t.transactionKind !== 'refund' &&
          t.transactionKind !== 'partial_refund' &&
          !t.isVoided &&
          (t.cardSettlementStatus === 'accounted' || t.cardSettlementStatus === 'archived')
      )
      .reduce((s, t) => s + Math.max(0, t.amount - (t.refundedAmount || 0)), 0)
      .toFixed(2)
  );

  const apTotal = Number(aps.reduce((s, a) => s + a.totalAmount, 0).toFixed(2));
  const apPaid = Number(aps.reduce((s, a) => s + a.paidAmount, 0).toFixed(2));
  const apUnpaid = Number(aps.reduce((s, a) => s + a.unpaidAmount, 0).toFixed(2));
  const apOffset = Number(aps.reduce((s, a) => s + (a.offsetAmount || 0), 0).toFixed(2));
  const apNetTotal = Number(
    aps.reduce((s, a) => s + Math.max(0, a.totalAmount - (a.offsetAmount || 0)), 0).toFixed(2)
  );

  const saasCommitment = Number(saasSubs.reduce((s, x) => s + x.amount, 0).toFixed(2));
  const saasPrepaid = Number(
    saasSubs.reduce((s, x) => s + (x.prepaidBookedAmount || 0), 0).toFixed(2)
  );
  const saasAmortized = Number(
    saasSubs
      .reduce(
        (s, x) => s + Number((x.monthlyAmortizationAmount * x.amortizedPeriodsCount).toFixed(2)),
        0
      )
      .toFixed(2)
  );
  const saasRefunded = Number(
    saasSubs.reduce((s, x) => s + (x.refundedAmount || 0), 0).toFixed(2)
  );
  const saasRemainingPrepaid = Math.max(
    0,
    Number((saasPrepaid - saasAmortized - saasRefunded).toFixed(2))
  );
  const getSaasNet = (x: (typeof saasSubs)[number]) => {
    if (x.status === 'cancelled') return 0;
    if (x.status === 'terminated') {
      return Number(Math.max(0, (x.prepaidBookedAmount || 0) - (x.refundedAmount || 0)).toFixed(2));
    }
    return Number(Math.max(0, x.amount - (x.refundedAmount || 0)).toFixed(2));
  };
  const saasNetTotal = Number(saasSubs.reduce((s, x) => s + getSaasNet(x), 0).toFixed(2));
  // P1-A: 仅剔除实际归属于该 SaaS 的 AP / 企业卡扣款，绝不因同事件存在无关场地供应商 AP 而丢失独立 SaaS 金额
  const saasIncrementalTotal = Number(
    saasSubs
      .reduce((sum, x) => {
        const net = getSaasNet(x);
        if (net <= 0) return sum;
        const inApNet = aps
          .filter(
            (a) =>
              x.accountsPayableIds.includes(a.id) ||
              a.saasSubscriptionId === x.id ||
              (x.contractId && a.contractId === x.contractId)
          )
          .reduce((acc, a) => acc + Math.max(0, a.totalAmount - (a.offsetAmount || 0)), 0);
        const inCardNet = Math.max(
          0,
          cardTxns
            .filter(
              (t) =>
                !t.isVoided &&
                t.cardSettlementStatus !== 'voided' &&
                (t.saasSubscriptionId === x.id ||
                  (t.originalTransactionId &&
                    cardTxns.some(
                      (o) =>
                        o.id === t.originalTransactionId &&
                        (o.saasSubscriptionId === x.id || o.id.startsWith('txn-saas-cc-'))
                    )) ||
                  t.id.startsWith('txn-saas-cc-'))
            )
            .reduce((acc, t) => acc + t.amount, 0)
        );
        return sum + Math.max(0, net - inApNet - inCardNet);
      }, 0)
      .toFixed(2)
  );

  const activeModeCount =
    (hasReimbSpend ? 1 : 0) +
    (hasCardSpend ? 1 : 0) +
    (hasApSpend ? 1 : 0) +
    (hasSaasSpend ? 1 : 0);

  const traceDisplayMode: 'mixed' | 'corporate_card' | 'supplier_ap' | 'saas' | 'personal_reimbursement' =
    activeModeCount > 1
      ? 'mixed'
      : hasApSpend
      ? 'supplier_ap'
      : hasCardSpend
      ? 'corporate_card'
      : hasSaasSpend
      ? 'saas'
      : 'personal_reimbursement';

  const modeBadgeLabel: Record<typeof traceDisplayMode, string> = {
    personal_reimbursement: '员工垫付报销口径',
    corporate_card: '企业卡直付清分口径',
    supplier_ap: '供应商应付对公口径',
    saas: 'SaaS 订阅待摊口径',
    mixed: '多支出模式混合事件口径',
  };

  const overReservedAmount =
    reservations.length > 0 && approvedReimbTotal > totalReservedAmount && traceDisplayMode === 'personal_reimbursement'
      ? Number((approvedReimbTotal - totalReservedAmount).toFixed(2))
      : 0;

  const isReimbConserved =
    Math.abs(approvedReimbTotal - (advanceOffsetTotal + expectedNetPayable)) < 0.01;
  const isCardConserved =
    Math.abs(cardChargeGross - (cardRefundAndVoid + cardNetSpend)) < 0.01;
  const isApConserved = aps.every(
    (a) => Math.abs(a.totalAmount - (a.paidAmount + a.unpaidAmount + (a.offsetAmount || 0))) < 0.01
  );
  const isSaasConserved = saasSubs.every(
    (s) =>
      (s.prepaidBookedAmount || 0) + 0.01 >=
      Number((s.monthlyAmortizationAmount * s.amortizedPeriodsCount).toFixed(2)) +
        (s.refundedAmount || 0)
  );
  const isMoneyConserved =
    isReimbConserved && isCardConserved && isApConserved && isSaasConserved && !hasDuplicatePayoutRisk;
  const isBudgetConserved = reservations.every(
    (r) =>
      Math.abs(
        r.reservedAmount -
          (r.settledAmount +
            r.releasedAmount +
            Math.max(0, r.reservedAmount - r.settledAmount - r.releasedAmount))
      ) < 0.01
  );

  const mixedUnifiedTotal = Number(
    (approvedReimbTotal + cardNetSpend + apNetTotal + saasIncrementalTotal).toFixed(2)
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35">
      <div className="w-full max-w-2xl bg-white h-full border-l border-slate-200 flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-teal-700 font-medium">
              <GitBranch className="w-3.5 h-3.5" />
              <span>端到端业务对象全链路追溯</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900 mt-1">{evt.title}</h2>
          </div>
          <button
            onClick={closeTraceModal}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
            aria-label="关闭追溯抽屉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {/* 顶部金额与预算守恒对账条（按支出模式动态切换，覆盖全部关联预算占用） */}
          <div className="border border-slate-200/90 rounded-xl bg-slate-50/70 divide-y divide-slate-200 overflow-hidden">
            <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900">金额与预算守恒对账条</span>
                <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200/80 text-[10px] font-medium">
                  {modeBadgeLabel[traceDisplayMode]}
                </span>
              </div>
              <span
                className={`font-medium ${
                  isMoneyConserved && isBudgetConserved ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {isMoneyConserved && isBudgetConserved ? '账实与预算守恒校验通过' : '存在待核对差额'}
              </span>
            </div>

            {traceDisplayMode === 'corporate_card' && (
              <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-white">
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">原刷卡消费额</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatCNY(cardChargeGross)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{cardTxns.length} 笔企业卡流水</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">退款/撤销冲减</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-amber-700 mt-0.5">
                    {formatCNY(cardRefundAndVoid)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">保留原流水留痕</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">企业卡净消费</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-blue-700 mt-0.5">
                    {formatCNY(cardNetSpend)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">0 员工报销打款</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">已入账待清分</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {formatCNY(cardAccountedNet)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">科目 2241.05</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">预算占用结余</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {reservations.length > 0 ? formatCNY(remainingReserved) : '—'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    {reservations.length > 0
                      ? `已核销 ${formatCNY(totalSettledAmount)}`
                      : '入账直核统一预算'}
                  </div>
                </div>
              </div>
            )}

            {traceDisplayMode === 'supplier_ap' && (
              <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-white">
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">合同/采购预占</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatCNY(preReservedAmount)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {reservations.length} 笔预算占用单
                  </div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">应付确认总额</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatCNY(apTotal)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{aps.length} 笔应付账款</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">对公已实付</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {formatCNY(apPaid)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {failedPayAmount > 0 ? `退票 ${formatCNY(failedPayAmount)}` : `在途 ${formatCNY(pendingPayAmount)}`}
                  </div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">已确认冲减/退款</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-amber-700 mt-0.5">
                    {formatCNY(apOffset)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">冲减单/退款回冲</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">应付未付余额</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-blue-700 mt-0.5">
                    {formatCNY(apUnpaid)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    预算剩余锁 {formatCNY(remainingReserved)}
                  </div>
                </div>
              </div>
            )}

            {traceDisplayMode === 'saas' && (
              <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-white">
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">订阅合同承诺</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatCNY(saasCommitment)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{saasSubs.length} 项 SaaS 订阅</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">已入待摊 (1123.02)</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-blue-700 mt-0.5">
                    {formatCNY(saasPrepaid)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">首期实付计入待摊</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">累计已摊销</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {formatCNY(saasAmortized)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">按月确认损益</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">退费冲回待摊</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-amber-700 mt-0.5">
                    {formatCNY(saasRefunded)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">提前终止/退费调整</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">剩余待摊余额</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatCNY(saasRemainingPrepaid)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    预算锁 {formatCNY(remainingReserved)}
                  </div>
                </div>
              </div>
            )}

            {traceDisplayMode === 'mixed' && (
              <div className="grid grid-cols-2 sm:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-white">
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">多模式净支出合计</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatCNY(mixedUnifiedTotal)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">四模式防重净额</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">员工垫付报销</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatCNY(approvedReimbTotal)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{activeReimbursements.length} 笔报销</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">企业卡净消费</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-blue-700 mt-0.5">
                    {formatCNY(cardNetSpend)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">退款 {formatCNY(cardRefundAndVoid)}</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">供应商应付净额</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {formatCNY(apNetTotal)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">实付 {formatCNY(apPaid)} / 冲 {formatCNY(apOffset)}</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">SaaS 订阅净额</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-indigo-700 mt-0.5">
                    {formatCNY(saasNetTotal)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">摊 {formatCNY(saasAmortized)} / 退 {formatCNY(saasRefunded)}</div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">预算占用结余</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {reservations.length > 0 ? formatCNY(remainingReserved) : '—'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    {reservations.length} 笔占用 · 核 {formatCNY(totalSettledAmount)}
                  </div>
                </div>
              </div>
            )}

            {traceDisplayMode === 'personal_reimbursement' && (
              <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-white">
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">事前申请预占</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatCNY(preReservedAmount)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {req ? req.code : '无事前申请'}
                  </div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">有效报销总额</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatCNY(approvedReimbTotal)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {activeReimbursements.length} 笔有效单据
                  </div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">冲销个人借款</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatCNY(advanceOffsetTotal)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {vouchers.length > 0 ? `${vouchers.length} 张凭证核算` : '待核算制证'}
                  </div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">银企净额实付</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {formatCNY(paidAmount)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    {failedPayAmount > 0
                      ? `退票 ${formatCNY(failedPayAmount)}`
                      : pendingPayAmount > 0
                      ? `待付 ${formatCNY(pendingPayAmount)}`
                      : unvoucheredPayable > 0
                      ? `待出单 ${formatCNY(unvoucheredPayable)}`
                      : approvedReimbTotal > 0
                      ? '已结清'
                      : '—'}
                  </div>
                </div>
                <div className="px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">预算占用结余</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {reservations.length > 0 ? formatCNY(remainingReserved) : '—'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    {reservations.length > 0
                      ? overReservedAmount > 0
                        ? `超预占追扣 ${formatCNY(overReservedAmount)}`
                        : totalReleasedAmount > 0
                        ? `已释放 ${formatCNY(totalReleasedAmount)}`
                        : `已核销 ${formatCNY(totalSettledAmount)}`
                      : '直接核销预算池'}
                  </div>
                </div>
              </div>
            )}

            <div className="px-4 py-2 text-[11px] text-slate-600 space-y-1 font-mono tabular-nums">
              {traceDisplayMode === 'personal_reimbursement' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-sans font-medium text-slate-700">资金平衡：</span>
                    有效报销 {formatCNY(approvedReimbTotal)} = 借款冲销 {formatCNY(advanceOffsetTotal)} + 净应付{' '}
                    {formatCNY(expectedNetPayable)}
                  </span>
                  <span className="font-sans text-slate-500">
                    已付 {formatCNY(paidAmount)} · 未付/处理中 {formatCNY(pendingPayAmount + unvoucheredPayable)}
                    {failedPayAmount > 0 ? ` · 退票待重发 ${formatCNY(failedPayAmount)}` : ''}
                  </span>
                </div>
              )}
              {traceDisplayMode === 'corporate_card' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-sans font-medium text-slate-700">卡清分平衡：</span>
                    原刷卡 {formatCNY(cardChargeGross)} - 退款/撤销 {formatCNY(cardRefundAndVoid)} = 净消费{' '}
                    {formatCNY(cardNetSpend)}
                  </span>
                  <span className="font-sans text-slate-500">
                    已过账 {formatCNY(cardAccountedNet)} · 0 员工报销打款
                  </span>
                </div>
              )}
              {traceDisplayMode === 'supplier_ap' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-sans font-medium text-slate-700">应付守恒：</span>
                    应付总额 {formatCNY(apTotal)} = 已付 {formatCNY(apPaid)} + 未付 {formatCNY(apUnpaid)} + 已确认冲减{' '}
                    {formatCNY(apOffset)}
                  </span>
                  <span className="font-sans text-slate-500">
                    {isApConserved ? 'AP 余额守恒通过' : '存在 AP 差额'}
                  </span>
                </div>
              )}
              {traceDisplayMode === 'saas' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-sans font-medium text-slate-700">待摊守恒：</span>
                    已入待摊 {formatCNY(saasPrepaid)} = 累计摊销 {formatCNY(saasAmortized)} + 退费冲回{' '}
                    {formatCNY(saasRefunded)} + 待摊结余 {formatCNY(saasRemainingPrepaid)}
                  </span>
                  <span className="font-sans text-slate-500">
                    {saasPrepaid > 0 ? '1123.02 待摊台账受控' : '尚未首期付款入待摊'}
                  </span>
                </div>
              )}
              {traceDisplayMode === 'mixed' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-sans font-medium text-slate-700">混合口径平衡：</span>
                    报销 {formatCNY(approvedReimbTotal)} + 企业卡净额 {formatCNY(cardNetSpend)} + 对公应付{' '}
                    {formatCNY(apTotal)}
                    {hasSaasSpend && !hasApSpend ? ` + SaaS ${formatCNY(saasCommitment)}` : ''} ={' '}
                    {formatCNY(mixedUnifiedTotal)}
                  </span>
                  <span className="font-sans text-slate-500">四类支出防重隔离</span>
                </div>
              )}
              {reservations.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-sans font-medium text-slate-700">
                      预算守恒（{reservations.length} 笔占用汇总）：
                    </span>
                    原预占 {formatCNY(totalReservedAmount)} = 已核销 {formatCNY(totalSettledAmount)} + 已释放{' '}
                    {formatCNY(totalReleasedAmount)} + 剩余锁定 {formatCNY(remainingReserved)}
                  </span>
                  <span className="font-sans text-slate-500">
                    {overReservedAmount > 0
                      ? `超出原预占 ${formatCNY(overReservedAmount)} 将从可用预算补充扣减`
                      : reservations.every((r) => r.status === 'settled' || r.status === 'released')
                      ? '本事件关联占用已全部结清/释放'
                      : '在途占用持续受控'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* V1.2 统一资金与预算对账九问速览 */}
          <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">统一资金与预算对账九问（审计穿透视图）</span>
              <span className={`font-medium ${hasDuplicatePayoutRisk ? 'text-rose-700' : 'text-emerald-700'}`}>
                {hasDuplicatePayoutRisk ? '存在重复付款风险' : '防重与账实一致校验通过'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 text-[11px]">
              {auditNineQuestions.map((item) => (
                <div key={item.q} className="p-2.5 border-b border-slate-100">
                  <div className="font-medium text-slate-400">{item.q}</div>
                  <div className="mt-0.5 text-slate-800 font-medium leading-snug">{item.a}</div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-slate-500">
            系统严格区分业务事件、事前申请、预算占用、消费交易、支付工具、电子发票、供应商合同、应付账款、SaaS订阅、报销单、会计凭证、付款与电子档案等独立业务对象，以下为当前事件实时关联链条：
          </p>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white">
            {chainSteps.map((step) => (
              <div key={step.index} className="p-4 flex gap-4">
                <div
                  className={`font-mono text-xs font-semibold pt-0.5 shrink-0 ${
                    step.active ? 'text-blue-700' : 'text-slate-300'
                  }`}
                >
                  {step.index}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-500">{step.objectType}</div>
                  <div className={`text-sm font-semibold mt-0.5 ${step.active ? 'text-slate-900' : 'text-slate-400'}`}>
                    {step.title}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">{step.meta}</div>
                  <div className="text-xs text-slate-600 mt-1.5 leading-relaxed">{step.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            对象主键：{evt.id}
          </span>
          <button
            onClick={closeTraceModal}
            className="px-4 py-1.5 bg-teal-700 text-white font-medium rounded-lg shadow-xs hover:bg-teal-800 transition-colors"
          >
            关闭视图
          </button>
        </div>
      </div>
    </div>
  );
};
