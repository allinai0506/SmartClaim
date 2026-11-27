import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  Ban,
  Building2,
  CheckCircle2,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Landmark,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
} from 'lucide-react';
import { PageHeader, SectionCard, StatusBadge, formatMoney } from '../../components/ui/CommonUI';
import { usePlatform } from '../../store/PlatformContext';
import { AccountsPayable, PurchaseContract } from '../../types/domain';

type TabId = 'ap' | 'contracts' | 'suppliers';

const AP_STATUS_META: Record<
  AccountsPayable['status'],
  { label: string; tone: 'amber' | 'blue' | 'indigo' | 'emerald' | 'slate' }
> = {
  pending_invoice: { label: '待收发票', tone: 'slate' },
  pending_confirm: { label: '待确认入账', tone: 'amber' },
  confirmed: { label: '已入账·待付款', tone: 'blue' },
  partially_paid: { label: '分期部分付款', tone: 'indigo' },
  paid: { label: '已全额结清', tone: 'emerald' },
  archived: { label: '已结清归档', tone: 'emerald' },
};

const CTR_STATUS_META: Record<
  PurchaseContract['status'],
  { label: string; tone: 'slate' | 'amber' | 'emerald' | 'blue' | 'rose' }
> = {
  draft: { label: '草稿', tone: 'slate' },
  pending_approval: { label: '审批中', tone: 'amber' },
  active: { label: '执行中', tone: 'emerald' },
  completed: { label: '已履约完结', tone: 'blue' },
  terminated: { label: '已提前终止', tone: 'rose' },
  cancelled: { label: '已作废', tone: 'rose' },
};

export const SupplierAndApPage: React.FC = () => {
  const {
    state,
    openTraceModal,
    createSupplier,
    createPurchaseContract,
    terminatePurchaseContract,
    registerApFromContract,
    confirmApAndBookAccrual,
    initiateSupplierPayment,
    advanceSupplierPayment,
    simulateSupplierPaymentFailure,
    retrySupplierPayment,
    recordSupplierCreditOrRefund,
  } = usePlatform();

  const [tab, setTab] = useState<TabId>('ap');
  const canFinance = state.currentRole === 'finance' || state.currentRole === 'admin';

  // 分期对公付款弹窗
  const [payingAp, setPayingAp] = useState<AccountsPayable | null>(null);
  const [payAmountInput, setPayAmountInput] = useState('');
  const [payLabelInput, setPayLabelInput] = useState('');

  // 供应商贷项冲减 / 供应商退款弹窗
  const [offsetAp, setOffsetAp] = useState<AccountsPayable | null>(null);
  const [offsetKind, setOffsetKind] = useState<'credit_memo' | 'supplier_refund'>('credit_memo');
  const [offsetAmountInput, setOffsetAmountInput] = useState('');
  const [offsetReasonInput, setOffsetReasonInput] = useState('服务验收扣减/商务折让冲减应付余额');

  // 新建供应商弹窗
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [supForm, setSupForm] = useState({
    name: '',
    category: '云服务与软件订阅',
    creditCode: '91310115MA1K99002X',
    bankName: '招商银行上海陆家嘴支行',
    bankAccountMasked: '1219 0882 **** 5560',
    contactName: '张经理',
    contactPhone: '138-0013-8000',
    paymentTerms: '票到 30 天对公转账',
    defaultLegalEntityId:
      state.organizations.find((o) => o.type === 'legal_entity')?.id || 'le-sh',
  });

  // 新建采购合同弹窗
  const [ctrModalOpen, setCtrModalOpen] = useState(false);
  const [ctrForm, setCtrForm] = useState({
    title: '2026Q4 企微数据中台实施采购合同',
    supplierId: state.suppliers[0]?.id || '',
    departmentId:
      state.organizations.find((o) => o.type === 'department')?.id || 'dept-rd',
    legalEntityId:
      state.organizations.find((o) => o.type === 'legal_entity')?.id || 'le-sh',
    projectId: '',
    businessEventId: '',
    procurementRequestId: '',
    contractType: 'procurement' as PurchaseContract['contractType'],
    totalAmount: '30000',
    firstRatio: '60',
    startDate: '2026-11-25',
    endDate: '2027-03-31',
  });

  const selectableBusinessEvents = useMemo(
    () => state.businessEvents.filter((e) => e.status !== 'cancelled'),
    [state.businessEvents]
  );

  const approvedProcurementRequests = useMemo(
    () =>
      state.expenseRequests.filter(
        (r) =>
          r.status === 'approved' &&
          r.code.startsWith('PR-') &&
          !state.purchaseContracts.some((c) => c.procurementRequestId === r.id)
      ),
    [state.expenseRequests, state.purchaseContracts]
  );

  const kpis = useMemo(() => {
    const totalAp = state.accountsPayable.reduce((s, a) => s + a.totalAmount, 0);
    const totalPaid = state.accountsPayable.reduce((s, a) => s + a.paidAmount, 0);
    const totalUnpaid = state.accountsPayable.reduce((s, a) => s + a.unpaidAmount, 0);
    const totalOffset = state.accountsPayable.reduce((s, a) => s + (a.offsetAmount || 0), 0);
    const activeContracts = state.purchaseContracts.filter((c) => c.status === 'active').length;
    const failedPayCount = state.payments.filter(
      (p) => p.paymentType === 'supplier_ap' && p.status === 'failed'
    ).length;
    return { totalAp, totalPaid, totalUnpaid, totalOffset, activeContracts, failedPayCount };
  }, [state.accountsPayable, state.purchaseContracts, state.payments]);

  const getInFlightForAp = (apId: string) =>
    state.payments
      .filter(
        (p) =>
          p.paymentType === 'supplier_ap' &&
          p.accountsPayableId === apId &&
          (p.status === 'pending' || p.status === 'processing')
      )
      .reduce((s, p) => s + p.amount, 0);

  const handleOpenPayModal = (ap: AccountsPayable) => {
    setPayingAp(ap);
    const inFlight = getInFlightForAp(ap.id);
    const avail = Number(Math.max(0, ap.unpaidAmount - inFlight).toFixed(2));
    const suggested =
      ap.paidAmount === 0 && avail >= 10000 ? Math.round(avail * 0.5) : avail;
    setPayAmountInput(String(suggested));
    setPayLabelInput(
      ap.paidAmount === 0 && suggested < avail
        ? '第 1 期分期对公付款'
        : ap.paidAmount > 0
        ? `尾款结清（第 ${ap.paymentIds.length + 1} 期）`
        : '全额对公付款'
    );
  };

  const handleCreateSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supForm.name.trim()) return;
    createSupplier(supForm);
    setSupModalOpen(false);
    setSupForm((prev) => ({ ...prev, name: '' }));
  };

  const handleCreateContract = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(ctrForm.totalAmount);
    if (!ctrForm.title.trim() || !ctrForm.supplierId || total <= 0) return;
    const r1 = Math.min(100, Math.max(10, Number(ctrForm.firstRatio) || 60)) / 100;
    const m1 = Math.round(total * r1);
    const m2 = Number((total - m1).toFixed(2));
    const milestones =
      ctrForm.contractType === 'service' || m2 <= 0
        ? [{ label: '一次性结算款', dueDate: ctrForm.startDate, amount: total }]
        : [
            { label: `首付款 (${Math.round(r1 * 100)}%)`, dueDate: ctrForm.startDate, amount: m1 },
            { label: `验收尾款 (${Math.round((1 - r1) * 100)}%)`, dueDate: ctrForm.endDate, amount: m2 },
          ];
    createPurchaseContract({
      title: ctrForm.title,
      supplierId: ctrForm.supplierId,
      departmentId: ctrForm.departmentId,
      legalEntityId: ctrForm.legalEntityId,
      projectId: ctrForm.projectId || undefined,
      businessEventId: ctrForm.businessEventId || undefined,
      procurementRequestId: ctrForm.procurementRequestId || undefined,
      contractType: ctrForm.contractType,
      totalAmount: total,
      startDate: ctrForm.startDate,
      endDate: ctrForm.endDate,
      milestones,
    });
    setCtrModalOpen(false);
  };

  return (
    <div>
      <PageHeader
        title="供应商、采购合同与应付账款 (AP)"
        subtitle="打通 采购合同占预算 → 发票登记 → 确认应付计提费用（仅计提一次）→ 多次分期对公付款（只冲应付科目不重复记费）→ 退票重试与电子归档。"
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCtrModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              新建采购合同
            </button>
            <button
              onClick={() => setSupModalOpen(true)}
              disabled={!canFinance}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium ${
                canFinance
                  ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                  : 'cursor-not-allowed bg-slate-100 text-slate-400'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              新增供应商
            </button>
          </div>
        }
      />

      {/* 应付账款守恒 KPI 带 */}
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">应付账款总额（已付 + 未付 + 冲减守恒）</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-900">
            {formatMoney(kpis.totalAp)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            累计 {state.accountsPayable.length} 笔应付 · 已确认冲减 {formatMoney(kpis.totalOffset)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">累计对公已付金额</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-emerald-700">
            {formatMoney(kpis.totalPaid)}
          </p>
          <p className="mt-1 text-xs text-slate-500">每笔回执生成 2202 冲销凭证并核销统一预算</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">当前应付未付余额</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-indigo-700">
            {formatMoney(kpis.totalUnpaid)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            支持任意多期部分对公打款（严禁超未付余额）
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">合作供应商 / 退票待重发</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-900">
            {state.suppliers.length} 家
            {kpis.failedPayCount > 0 && (
              <span className="ml-2 text-sm text-rose-600">· {kpis.failedPayCount} 笔退票</span>
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">对公退票不扣减未付余额、不重复核销预算</p>
        </div>
      </div>

      {/* 标签页切换 */}
      <div className="mb-4 flex items-center justify-between border-b border-slate-200">
        <div className="flex gap-6">
          <button
            onClick={() => setTab('ap')}
            className={`border-b-2 pb-2.5 text-sm font-semibold transition ${
              tab === 'ap'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            应付账款 (AP) 与分期对公付款 ({state.accountsPayable.length})
          </button>
          <button
            onClick={() => setTab('contracts')}
            className={`border-b-2 pb-2.5 text-sm font-semibold transition ${
              tab === 'contracts'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            采购与订阅合同台账 ({state.purchaseContracts.length})
          </button>
          <button
            onClick={() => setTab('suppliers')}
            className={`border-b-2 pb-2.5 text-sm font-semibold transition ${
              tab === 'suppliers'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            供应商档案 ({state.suppliers.length})
          </button>
        </div>
        <span className="pb-2 text-[11px] text-slate-400">
          仿真声明：银企对公打款与银行退票回执为本地模拟通道
        </span>
      </div>

      {/* TAB 1: 应付账款与分期对公付款 */}
      {tab === 'ap' && (
        <div className="space-y-4">
          {state.accountsPayable.length === 0 ? (
            <SectionCard title="暂无应付账款">
              <p className="text-xs text-slate-500">
                可前往“采购与订阅合同台账”为执行中的合同里程碑登记供应商发票并生成应付账款。
              </p>
            </SectionCard>
          ) : (
            state.accountsPayable.map((ap) => {
              const sup = state.suppliers.find((s) => s.id === ap.supplierId);
              const ctr = state.purchaseContracts.find((c) => c.id === ap.contractId);
              const inv = state.invoices.find((i) => ap.invoiceIds.includes(i.id));
              const accrualAcc = state.accountingEntries.find(
                (a) => a.id === ap.accountingEntryId
              );
              const apPayments = state.payments.filter((p) => p.accountsPayableId === ap.id);
              const inFlight = getInFlightForAp(ap.id);
              const availToPay = Number(Math.max(0, ap.unpaidAmount - inFlight).toFixed(2));
              const offsetAmt = ap.offsetAmount || 0;
              const conservationOk =
                Math.abs(ap.totalAmount - (ap.paidAmount + ap.unpaidAmount + offsetAmt)) <= 0.02;
              const meta = AP_STATUS_META[ap.status];
              const paidPct =
                ap.totalAmount > 0
                  ? Math.min(100, Math.round(((ap.paidAmount + offsetAmt) / ap.totalAmount) * 100))
                  : 0;

              return (
                <div
                  key={ap.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-slate-300"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900">{ap.code}</span>
                        <StatusBadge label={meta.label} tone={meta.tone} />
                        <span className="text-xs text-slate-500">到期日：{ap.dueDate}</span>
                        {inFlight > 0 && (
                          <StatusBadge
                            label={`在途付款 ${formatMoney(inFlight)}`}
                            tone="amber"
                          />
                        )}
                      </div>
                      <h3 className="mt-1 text-sm font-semibold text-slate-900">{ap.title}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span>供应商：{sup?.name || '-'}</span>
                        {ctr && <span>合同：{ctr.code}</span>}
                        <span>
                          发票：{inv ? `${inv.invoiceNumber}（税额 ${formatMoney(ap.taxAmount)}）` : '待补录专票'}
                        </span>
                        {accrualAcc && (
                          <span className="font-mono text-emerald-700">
                            费用计提凭证：{accrualAcc.voucherNo}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {ap.status === 'pending_confirm' && (
                        <button
                          onClick={() => confirmApAndBookAccrual(ap.id)}
                          disabled={!canFinance}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                            canFinance
                              ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                              : 'cursor-not-allowed bg-slate-100 text-slate-400'
                          }`}
                        >
                          <FileCheck2 className="h-3.5 w-3.5" />
                          确认应付并入账制证
                        </button>
                      )}
                      {(ap.status === 'confirmed' || ap.status === 'partially_paid') &&
                        availToPay > 0.01 && (
                          <button
                            onClick={() => handleOpenPayModal(ap)}
                            disabled={!canFinance}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                              canFinance
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                : 'cursor-not-allowed bg-slate-100 text-slate-400'
                            }`}
                          >
                            <Send className="h-3.5 w-3.5" />
                            发起分期/全额对公付款
                          </button>
                        )}
                      {(() => {
                        const isSaasLinkedAp =
                          Boolean(ap.saasSubscriptionId) ||
                          state.saasSubscriptions.some(
                            (s) =>
                              s.accountsPayableIds.includes(ap.id) ||
                              (ap.contractId && s.contractId === ap.contractId)
                          );
                        if (canFinance && isSaasLinkedAp && availToPay <= 0.01 && ap.paidAmount > 0.01) {
                          return (
                            <span className="inline-flex items-center rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-medium text-indigo-700">
                              SaaS 待摊款 · 退费请至 SaaS 订阅页办理
                            </span>
                          );
                        }
                        if (
                          canFinance &&
                          (availToPay > 0.01 || (ap.paidAmount > 0.01 && !isSaasLinkedAp)) &&
                          ap.status !== 'pending_confirm'
                        ) {
                          return (
                            <button
                              onClick={() => {
                                const defaultKind: 'credit_memo' | 'supplier_refund' =
                                  availToPay > 0.01 || isSaasLinkedAp ? 'credit_memo' : 'supplier_refund';
                                setOffsetAp(ap);
                                setOffsetKind(defaultKind);
                                setOffsetAmountInput(
                                  String(
                                    Math.min(
                                      2000,
                                      defaultKind === 'credit_memo' ? availToPay : ap.paidAmount
                                    )
                                  )
                                );
                                setOffsetReasonInput(
                                  defaultKind === 'credit_memo'
                                    ? '验收质保/商务折让冲减应付未付余额'
                                    : '供应商服务退差，原路退回对公基本户'
                                );
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              {isSaasLinkedAp ? '未付贷项冲减' : '冲减单 / 供应商退款'}
                            </button>
                          );
                        }
                        return null;
                      })()}
                      <button
                        onClick={() => openTraceModal(ap.businessEventId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        全链路追溯
                      </button>
                    </div>
                  </div>

                  {/* 应付守恒对账条：应付总额 = 已付款 + 未付款 + 已确认冲减金额 */}
                  <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                        <span>
                          应付总额：<strong className="text-slate-900">{formatMoney(ap.totalAmount)}</strong>
                        </span>
                        <span className="text-slate-400">=</span>
                        <span>
                          已付：<strong className="text-emerald-700">{formatMoney(ap.paidAmount)}</strong>
                        </span>
                        <span className="text-slate-400">+</span>
                        <span>
                          未付：<strong className="text-indigo-700">{formatMoney(ap.unpaidAmount)}</strong>
                        </span>
                        <span className="text-slate-400">+</span>
                        <span>
                          已确认冲减：<strong className="text-amber-700">{formatMoney(offsetAmt)}</strong>
                        </span>
                        {inFlight > 0 && (
                          <span className="text-[11px] text-amber-700">
                            （在途 {formatMoney(inFlight)} · 可再发起 {formatMoney(availToPay)}）
                          </span>
                        )}
                      </div>
                      <span
                        className={`font-mono text-xs font-semibold ${
                          conservationOk ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {conservationOk ? `✓ 守恒校验通过 · 结清 ${paidPct}%` : '⚠ 守恒异常'}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${paidPct}%` }}
                      />
                    </div>
                    {ap.creditMemos && ap.creditMemos.length > 0 && (
                      <div className="mt-2 space-y-1 border-t border-slate-200/70 pt-2 text-[11px] text-amber-900">
                        {ap.creditMemos.map((cm) => (
                          <div key={cm.id} className="flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <strong className="font-mono">{cm.code}</strong>（
                              {cm.kind === 'credit_memo' ? '贷项冲减' : '供应商退款'}）：{cm.reason}
                            </span>
                            <span className="font-mono font-semibold">-{formatMoney(cm.amount)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 关联对公付款流水（支持多次部分付款 + 退票模拟 + 重试） */}
                  {apPayments.length > 0 && (
                    <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
                      <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px] font-semibold text-slate-600">
                        对公付款执行明细（共 {apPayments.length} 笔 · 每笔仅生成 2202 应付冲销凭证，绝不重复记费用）
                      </div>
                      <div className="divide-y divide-slate-100">
                        {apPayments.map((pay) => {
                          const clearAcc = state.accountingEntries.find(
                            (a) => a.id === pay.clearingAccountingEntryId
                          );
                          return (
                            <div
                              key={pay.id}
                              className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-semibold text-slate-900">
                                    {pay.paymentNo}
                                  </span>
                                  <span className="text-slate-700">
                                    {pay.installmentLabel || '对公付款'}
                                  </span>
                                  <StatusBadge
                                    label={
                                      pay.status === 'paid'
                                        ? '已到账核销'
                                        : pay.status === 'processing'
                                        ? '银行处理中'
                                        : pay.status === 'failed'
                                        ? '退票失败'
                                        : '待发起'
                                    }
                                    tone={
                                      pay.status === 'paid'
                                        ? 'emerald'
                                        : pay.status === 'failed'
                                        ? 'rose'
                                        : 'blue'
                                    }
                                  />
                                  {pay.retryCount ? (
                                    <span className="text-[11px] text-amber-700">
                                      重发第 {pay.retryCount} 次
                                    </span>
                                  ) : null}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  收款户：{pay.payeeName}（{pay.bankAccount}）
                                  {pay.bankSerialNo ? ` · 银行回单 ${pay.bankSerialNo}` : ''}
                                  {clearAcc ? ` · 清账凭证 ${clearAcc.voucherNo}` : ''}
                                </div>
                                {pay.failReason && (
                                  <div className="text-[11px] text-rose-600">
                                    退票原因：{pay.failReason}（未付余额与预算均未扣减）
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <span className="font-mono text-sm font-bold tabular-nums text-slate-900">
                                  {formatMoney(pay.amount)}
                                </span>
                                {pay.status === 'processing' && canFinance && (
                                  <>
                                    <button
                                      onClick={() => advanceSupplierPayment(pay.id)}
                                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                                    >
                                      <CheckCircle2 className="h-3 w-3" />
                                      确认对公到账
                                    </button>
                                    <button
                                      onClick={() =>
                                        simulateSupplierPaymentFailure(
                                          pay.id,
                                          '模拟银企对公通道退票：联行号校验异常'
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                                    >
                                      <AlertOctagon className="h-3 w-3" />
                                      模拟退票失败
                                    </button>
                                  </>
                                )}
                                {pay.status === 'failed' && canFinance && (
                                  <button
                                    onClick={() => retrySupplierPayment(pay.id)}
                                    className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-700"
                                  >
                                    <RefreshCw className="h-3 w-3" />
                                    修正重发付款
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: 采购合同台账 */}
      {tab === 'contracts' && (
        <div className="space-y-4">
          {state.purchaseContracts.map((ctr) => {
            const sup = state.suppliers.find((s) => s.id === ctr.supplierId);
            const dept = state.organizations.find((o) => o.id === ctr.departmentId);
            const res = state.budgetReservations.find((r) => r.id === ctr.budgetReservationId);
            const meta = CTR_STATUS_META[ctr.status];
            return (
              <div key={ctr.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">{ctr.code}</span>
                      <StatusBadge label={meta.label} tone={meta.tone} />
                      <span className="text-xs text-slate-500">
                        {ctr.contractType === 'procurement'
                          ? '采购框架合同'
                          : ctr.contractType === 'saas_subscription'
                          ? '持续性 SaaS 订阅合同'
                          : '专业服务合同'}
                        {' · '}
                        {ctr.paymentScheduleLabel}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900">{ctr.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      供应商：{sup?.name || '-'} · 部门：{dept?.name || '-'} · 周期：{ctr.startDate} ~{' '}
                      {ctr.endDate}
                      {res ? ` · 预算占用：${formatMoney(res.reservedAmount)}（${res.status}）` : ''}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 text-right">
                    <div className="font-mono text-base font-bold tabular-nums text-slate-900">
                      {formatMoney(ctr.totalAmount)}
                    </div>
                    <div className="text-xs text-emerald-700">
                      已履约付款{' '}
                      {formatMoney(
                        ctr.paidAmount ??
                          state.accountsPayable
                            .filter((a) => a.contractId === ctr.id)
                            .reduce((s, a) => s + a.paidAmount, 0)
                      )}
                    </div>
                    {ctr.status === 'active' && canFinance && (
                      <button
                        onClick={() =>
                          terminatePurchaseContract(ctr.id, '业务范围调整，协商提前终止合同并释放剩余预算')
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                      >
                        <Ban className="h-3 w-3" />
                        提前终止合同（释放剩余预算）
                      </button>
                    )}
                    {ctr.terminationReason && (
                      <div className="text-[11px] text-rose-600">终止说明：{ctr.terminationReason}</div>
                    )}
                  </div>
                </div>

                {/* 里程碑与一键转应付 */}
                <div className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50">
                  {ctr.milestones.map((ms) => (
                    <div
                      key={ms.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-medium text-slate-800">{ms.stageName}</span>
                        <span className="text-slate-500">计划节点：{ms.dueDate}</span>
                        <StatusBadge
                          label={
                            ms.status === 'paid'
                              ? '已结清'
                              : ms.status === 'ap_created'
                              ? '已登记应付'
                              : ms.status === 'cancelled'
                              ? '已终止取消'
                              : '待开票登记'
                          }
                          tone={
                            ms.status === 'paid'
                              ? 'emerald'
                              : ms.status === 'ap_created'
                              ? 'blue'
                              : ms.status === 'cancelled'
                              ? 'rose'
                              : 'slate'
                          }
                        />
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {formatMoney(ms.amount)}
                        </span>
                        {ms.status === 'scheduled' && ctr.status === 'active' && canFinance && (
                          <button
                            onClick={() => {
                              registerApFromContract(ctr.id, ms.id, {
                                invoiceNumber: `92${String(Date.now()).slice(-6)}`,
                                categoryId:
                                  ctr.contractType === 'saas_subscription'
                                    ? 'cat-software'
                                    : 'cat-conference',
                                dueDate: ms.dueDate,
                              });
                              setTab('ap');
                            }}
                            className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-700"
                          >
                            登记发票并生成应付
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: 供应商档案 */}
      {tab === 'suppliers' && (
        <SectionCard title="企业合格供应商主数据" noPadding>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">供应商编码 / 名称</th>
                  <th className="px-4 py-3">分类与税号</th>
                  <th className="px-4 py-3">对公收款银行账户（脱敏）</th>
                  <th className="px-4 py-3">账期与联系人</th>
                  <th className="px-4 py-3 text-right">合同数 / 当前未付应付</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.suppliers.map((sup) => {
                  const ctrCount = state.purchaseContracts.filter(
                    (c) => c.supplierId === sup.id
                  ).length;
                  const unpaidSum = state.accountsPayable
                    .filter((a) => a.supplierId === sup.id)
                    .reduce((s, a) => s + a.unpaidAmount, 0);
                  return (
                    <tr key={sup.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-slate-400" />
                          <div>
                            <div className="font-semibold text-slate-900">{sup.name}</div>
                            <div className="font-mono text-[11px] text-slate-500">{sup.code}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-slate-800">{sup.category}</div>
                        <div className="font-mono text-[11px] text-slate-400">{sup.unifiedSocialCreditCode}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5 text-slate-800">
                          <Landmark className="h-3.5 w-3.5 text-slate-400" />
                          {sup.bankName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {sup.maskedBankAccount}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-slate-700">账期 {sup.paymentTermsDays} 天（对公结算）</div>
                        <div className="text-[11px] text-slate-500">
                          {sup.contactName} · {sup.contactPhone}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                        <div className="text-slate-700">{ctrCount} 份合同</div>
                        <div className="font-semibold text-indigo-700">
                          未付 {formatMoney(unpaidSum)}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {/* 发起分期/全额对公付款弹窗 */}
      {payingAp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                发起供应商对公付款：{payingAp.code}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                应付总额 {formatMoney(payingAp.totalAmount)} · 已付 {formatMoney(payingAp.paidAmount)} ·{' '}
                <strong className="text-indigo-700">
                  剩余未付 {formatMoney(payingAp.unpaidAmount)}
                </strong>
              </p>
            </div>
            <div className="space-y-3.5 px-5 py-4 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-700">本次付款期次说明</label>
                <input
                  value={payLabelInput}
                  onChange={(e) => setPayLabelInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  本次付款金额 (元，严禁超出未付余额 {formatMoney(payingAp.unpaidAmount)})
                </label>
                <input
                  type="number"
                  min="1"
                  max={payingAp.unpaidAmount}
                  step="0.01"
                  value={payAmountInput}
                  onChange={(e) => setPayAmountInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                />
                <div className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPayAmountInput(String(Number((payingAp.unpaidAmount * 0.5).toFixed(2))));
                      setPayLabelInput(`第 ${payingAp.paymentIds.length + 1} 期（50% 部分对公付款）`);
                    }}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100"
                  >
                    支付 50%
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPayAmountInput(String(payingAp.unpaidAmount));
                      setPayLabelInput(
                        payingAp.paidAmount > 0 ? '尾款一次性结清' : '全额一次性对公付款'
                      );
                    }}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100"
                  >
                    支付全部剩余余额
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  onClick={() => setPayingAp(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    const amt = Number(payAmountInput);
                    if (!amt || amt <= 0) return;
                    initiateSupplierPayment(payingAp.id, amt, payLabelInput);
                    setPayingAp(null);
                  }}
                  className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  推送银企对公通道
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 新建采购合同弹窗 */}
      {ctrModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">新建供应商采购合同（自动占统一预算）</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                提交后立即锁定部门预算占用并路由至管理者审批，驳回时自动释放预算
              </p>
            </div>
            <form onSubmit={handleCreateContract} className="space-y-3 px-5 py-4 text-xs">
              {approvedProcurementRequests.length > 0 && (
                <div>
                  <label className="mb-1 block font-medium text-indigo-700">
                    关联已批准采购申请（可选 · 自动复用原预算占用，绝不重复扣减）
                  </label>
                  <select
                    value={ctrForm.procurementRequestId}
                    onChange={(e) => {
                      const req = approvedProcurementRequests.find((r) => r.id === e.target.value);
                      setCtrForm((prev) => ({
                        ...prev,
                        procurementRequestId: e.target.value,
                        businessEventId: req ? req.businessEventId : prev.businessEventId,
                        title: req ? `${req.title}（正式合同）` : prev.title,
                        departmentId: req ? req.departmentId : prev.departmentId,
                        legalEntityId: req ? req.legalEntityId : prev.legalEntityId,
                        projectId: req?.projectId || prev.projectId,
                        totalAmount: req ? String(req.totalEstimatedAmount) : prev.totalAmount,
                        startDate: req ? req.startDate : prev.startDate,
                        endDate: req ? req.endDate : prev.endDate,
                      }));
                    }}
                    className="w-full rounded-lg border border-indigo-200 bg-indigo-50/40 px-3 py-2 text-xs"
                  >
                    <option value="">不关联事前采购申请（独立占预算）</option>
                    {approvedProcurementRequests.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} · {r.title}（已占预算 {formatMoney(r.totalEstimatedAmount)}）
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block font-medium text-indigo-700">
                  关联既有业务事件（可选 · 支持同一事件混合员工报销 / 企业卡 / 供应商应付 / SaaS）
                </label>
                <select
                  value={ctrForm.businessEventId}
                  disabled={Boolean(ctrForm.procurementRequestId)}
                  onChange={(e) => {
                    const evt = selectableBusinessEvents.find((ev) => ev.id === e.target.value);
                    setCtrForm((prev) => ({
                      ...prev,
                      businessEventId: e.target.value,
                      departmentId: evt ? evt.departmentId : prev.departmentId,
                      legalEntityId: evt ? evt.legalEntityId : prev.legalEntityId,
                      projectId: evt?.projectId || prev.projectId,
                    }));
                  }}
                  className="w-full rounded-lg border border-indigo-200 bg-indigo-50/30 px-3 py-2 text-xs disabled:opacity-60"
                >
                  <option value="">自动新建独立业务事件</option>
                  {selectableBusinessEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.code} · {ev.title}（{ev.startDate}）
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">合同标题</label>
                <input
                  value={ctrForm.title}
                  onChange={(e) => setCtrForm({ ...ctrForm, title: e.target.value })}
                  required
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">供应商</label>
                  <select
                    value={ctrForm.supplierId}
                    onChange={(e) => setCtrForm({ ...ctrForm, supplierId: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    {state.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">归属部门（扣减对应预算池）</label>
                  <select
                    value={ctrForm.departmentId}
                    onChange={(e) => setCtrForm({ ...ctrForm, departmentId: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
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
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">签约法人主体</label>
                  <select
                    value={ctrForm.legalEntityId}
                    onChange={(e) => setCtrForm({ ...ctrForm, legalEntityId: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    {state.organizations
                      .filter((o) => o.type === 'legal_entity')
                      .map((le) => (
                        <option key={le.id} value={le.id}>
                          {le.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">归属项目（可选）</label>
                  <select
                    value={ctrForm.projectId}
                    onChange={(e) => setCtrForm({ ...ctrForm, projectId: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="">部门公共预算（不指定项目）</option>
                    {state.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">合同开始日期</label>
                  <input
                    type="date"
                    value={ctrForm.startDate}
                    onChange={(e) => setCtrForm({ ...ctrForm, startDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">合同到期/验收日</label>
                  <input
                    type="date"
                    value={ctrForm.endDate}
                    onChange={(e) => setCtrForm({ ...ctrForm, endDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">付款模式</label>
                  <select
                    value={ctrForm.contractType}
                    onChange={(e) =>
                      setCtrForm({
                        ...ctrForm,
                        contractType: e.target.value as PurchaseContract['contractType'],
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="procurement">分期里程碑采购</option>
                    <option value="service">一次性专业服务</option>
                    <option value="saas_subscription">周期性 SaaS 订阅</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">合同总额 (元)</label>
                  <input
                    type="number"
                    min="100"
                    value={ctrForm.totalAmount}
                    onChange={(e) => setCtrForm({ ...ctrForm, totalAmount: e.target.value })}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">首付比例 (%)</label>
                  <input
                    type="number"
                    min="10"
                    max="100"
                    value={ctrForm.firstRatio}
                    onChange={(e) => setCtrForm({ ...ctrForm, firstRatio: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setCtrModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  占预算并提交审批
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 供应商贷项冲减 / 供应商退款弹窗 */}
      {offsetAp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                供应商贷项冲减 / 对公退款：{offsetAp.code}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                应付总额 {formatMoney(offsetAp.totalAmount)} · 已付 {formatMoney(offsetAp.paidAmount)} · 未付{' '}
                {formatMoney(offsetAp.unpaidAmount)} · 已冲减 {formatMoney(offsetAp.offsetAmount || 0)}
              </p>
            </div>
            <div className="space-y-3 px-5 py-4 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-700">处理类型</label>
                <select
                  value={offsetKind}
                  onChange={(e) => {
                    const k = e.target.value as 'credit_memo' | 'supplier_refund';
                    setOffsetKind(k);
                    setOffsetReasonInput(
                      k === 'credit_memo'
                        ? '验收质保/商务折让冲减应付未付余额'
                        : '供应商服务退差，原路退回对公基本户'
                    );
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="credit_memo">
                    贷项冲减单（冲减未付余额 · 释放剩余预算占用）
                  </option>
                  <option
                    value="supplier_refund"
                    disabled={
                      offsetAp.paidAmount <= 0 ||
                      Boolean(offsetAp.saasSubscriptionId) ||
                      state.saasSubscriptions.some(
                        (s) =>
                          s.accountsPayableIds.includes(offsetAp.id) ||
                          (offsetAp.contractId && s.contractId === offsetAp.contractId)
                      )
                    }
                  >
                    {Boolean(offsetAp.saasSubscriptionId) ||
                    state.saasSubscriptions.some(
                      (s) =>
                        s.accountsPayableIds.includes(offsetAp.id) ||
                        (offsetAp.contractId && s.contractId === offsetAp.contractId)
                    )
                      ? '供应商对公退款（SaaS 订阅请至「SaaS 订阅管理」统一办理防重）'
                      : '供应商对公退款（冲回已付金额 · 恢复已用预算）'}
                  </option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">金额 (CNY)</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={offsetAmountInput}
                  onChange={(e) => setOffsetAmountInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">冲减/退款原因</label>
                <textarea
                  rows={2}
                  value={offsetReasonInput}
                  onChange={(e) => setOffsetReasonInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  onClick={() => setOffsetAp(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    const amt = Number(offsetAmountInput);
                    if (!amt || amt <= 0) return;
                    const entry = recordSupplierCreditOrRefund(
                      offsetAp.id,
                      offsetKind,
                      amt,
                      offsetReasonInput
                    );
                    if (entry) setOffsetAp(null);
                  }}
                  className="rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                >
                  确认入账并更新应付守恒
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 新增供应商弹窗 */}
      {supModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">新增合格供应商档案</h3>
            </div>
            <form onSubmit={handleCreateSupplier} className="space-y-3 px-5 py-4 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-700">供应商全称</label>
                <input
                  value={supForm.name}
                  onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                  required
                  placeholder="例如：腾讯云计算（北京）有限责任公司"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">供应类别</label>
                  <input
                    value={supForm.category}
                    onChange={(e) => setSupForm({ ...supForm, category: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">统一社会信用代码</label>
                  <input
                    value={supForm.creditCode}
                    onChange={(e) => setSupForm({ ...supForm, creditCode: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">开户行</label>
                  <input
                    value={supForm.bankName}
                    onChange={(e) => setSupForm({ ...supForm, bankName: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">脱敏对公账号</label>
                  <input
                    value={supForm.bankAccountMasked}
                    onChange={(e) => setSupForm({ ...supForm, bankAccountMasked: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setSupModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  保存供应商
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
