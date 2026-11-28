import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  CreditCard,
  FileCheck2,
  FileText,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { PageHeader, SectionCard, StatusBadge, formatMoney } from '../../components/ui/CommonUI';
import { usePlatform } from '../../store/PlatformContext';
import { SaasSubscription } from '../../types/domain';

type FilterId = 'all' | 'renewal_due' | 'auto_renew' | 'optimization';

const STATUS_META: Record<
  SaasSubscription['status'],
  { label: string; tone: 'emerald' | 'amber' | 'blue' | 'indigo' | 'slate' | 'rose' }
> = {
  pending_approval: { label: '立项审批中', tone: 'slate' },
  active: { label: '生效使用中', tone: 'emerald' },
  renewal_due: { label: '即将到期·待续费评估', tone: 'amber' },
  renewing: { label: '续费审批中', tone: 'blue' },
  renewed: { label: '已续费生效', tone: 'indigo' },
  terminated: { label: '已提前终止', tone: 'rose' },
  cancelled: { label: '已取消停用', tone: 'rose' },
};

export const SaasSubscriptionPage: React.FC = () => {
  const {
    state,
    openTraceModal,
    createSaasSubscription,
    createInitialSaasPayment,
    submitSaasRenewal,
    adjustSaasSeats,
    cancelSaasSubscription,
    terminateSaasEarly,
    recordSaasRefundAdjustment,
    toggleSaasAutoRenew,
    postSaasAmortizationVoucher,
  } = usePlatform();

  const [filter, setFilter] = useState<FilterId>('all');
  const [renewSub, setRenewSub] = useState<SaasSubscription | null>(null);
  const [renewSeats, setRenewSeats] = useState('25');
  const [renewAmount, setRenewAmount] = useState('30000');
  const [renewEndDate, setRenewEndDate] = useState('2027-12-31');
  const [renewReason, setRenewReason] = useState('');

  // 年中席位调整弹窗
  const [seatSub, setSeatSub] = useState<SaasSubscription | null>(null);
  const [seatNewCount, setSeatNewCount] = useState('30');
  const [seatDeltaAmt, setSeatDeltaAmt] = useState('4800');
  const [seatReason, setSeatReason] = useState('项目团队扩编，年中增购授权席位并同步重算剩余各期摊销');

  // SaaS 退费及待摊冲回弹窗
  const [refundSub, setRefundSub] = useState<SaasSubscription | null>(null);
  const [refundAmtInput, setRefundAmtInput] = useState('6000');
  const [refundReasonInput, setRefundReasonInput] = useState('提前终止/缩减席位，供应商按剩余服务期退回待摊订阅费');

  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newForm, setNewForm] = useState({
    softwareName: 'Notion Enterprise 知识库',
    supplierId: state.suppliers[0]?.id || '',
    categoryTag: '团队文档协同',
    departmentId:
      state.organizations.find((o) => o.type === 'department')?.id || 'dept-rd',
    legalEntityId:
      state.organizations.find((o) => o.type === 'legal_entity')?.id || 'le-sh',
    businessEventId: '',
    billingCycle: 'annual' as SaasSubscription['billingCycle'],
    seatCount: '30',
    annualAmount: '21600',
    startDate: '2026-12-01',
    endDate: '2027-11-30',
    autoRenew: true,
    paymentMode: 'corporate_card' as 'corporate_card' | 'supplier_ap',
    paymentInstrumentId: state.paymentInstruments[1]?.id || state.paymentInstruments[0]?.id || '',
  });

  const selectableBusinessEvents = useMemo(
    () => state.businessEvents.filter((e) => e.status !== 'cancelled'),
    [state.businessEvents]
  );

  const canFinance = state.currentRole === 'finance' || state.currentRole === 'admin';

  const getUtilizationHint = (s: SaasSubscription) => {
    if (s.overlapReason) return s.overlapReason;
    if (s.usageRatePct < 50) {
      return `模拟活跃监测：近 30 天仅 ${s.activeSeatCount}/${s.seatCount} 席活跃（${s.usageRatePct}%），平均未活跃 ${s.inactiveDaysAvg} 天，建议评估缩减席位或取消续费。`;
    }
    return undefined;
  };

  const metrics = useMemo(() => {
    // P1-F: 在用年度总支出排除已取消与已提前终止订阅，并扣减已退费金额
    const activeSubs = state.saasSubscriptions.filter(
      (s) => s.status !== 'cancelled' && s.status !== 'terminated'
    );
    const totalAnnual = activeSubs.reduce(
      (sum, s) => sum + Math.max(0, s.amount - (s.refundedAmount || 0)),
      0
    );
    const totalSeats = activeSubs.reduce((sum, s) => sum + s.seatCount, 0);
    const activeSeats = activeSubs.reduce((sum, s) => sum + s.activeSeatCount, 0);
    const expiringCount = activeSubs.filter(
      (s) => s.status === 'renewal_due' || s.status === 'renewing'
    ).length;
    const autoRenewCount = activeSubs.filter((s) => s.autoRenew).length;
    const optimizationSubs = activeSubs.filter(
      (s) => s.overlapWithSubscriptionId || (s.seatCount > 0 && s.activeSeatCount / s.seatCount < 0.5)
    );
    const avgSeatCost = totalSeats > 0 ? Math.round(totalAnnual / totalSeats) : 0;

    // 按部门统计（在用净承诺）
    const byDept = new Map<string, number>();
    for (const s of activeSubs) {
      const net = Math.max(0, s.amount - (s.refundedAmount || 0));
      byDept.set(s.departmentId, (byDept.get(s.departmentId) || 0) + net);
    }

    return {
      totalAnnual,
      totalSeats,
      activeSeats,
      expiringCount,
      autoRenewCount,
      optimizationSubs,
      avgSeatCost,
      byDept: Array.from(byDept.entries()).map(([deptId, amount]) => ({
        deptName: state.organizations.find((o) => o.id === deptId)?.name || deptId,
        amount,
      })),
    };
  }, [state.saasSubscriptions, state.organizations]);

  const filteredSubs = useMemo(() => {
    return state.saasSubscriptions.filter((s) => {
      if (filter === 'renewal_due') return s.status === 'renewal_due' || s.status === 'renewing';
      if (filter === 'auto_renew') return s.autoRenew && s.status !== 'cancelled';
      if (filter === 'optimization')
        return (
          s.status !== 'cancelled' &&
          (Boolean(s.overlapWithSubscriptionId) ||
            (s.seatCount > 0 && s.activeSeatCount / s.seatCount < 0.5))
        );
      return true;
    });
  }, [state.saasSubscriptions, filter]);

  const openRenewalModal = (sub: SaasSubscription) => {
    setRenewSub(sub);
    const recSeats = Math.max(5, sub.activeSeatCount + 2);
    const unitPrice = sub.seatCount > 0 ? sub.amount / sub.seatCount : sub.amount;
    const recAmount = Math.round(recSeats * unitPrice);
    setRenewSeats(String(recSeats));
    setRenewAmount(String(recAmount));
    setRenewEndDate('2027-12-31');
    setRenewReason(
      `结合近 30 天活跃席位（${sub.activeSeatCount}/${sub.seatCount}），拟按 ${recSeats} 席位续约，优化订阅成本。`
    );
  };

  const handleCreateSub = (e: React.FormEvent) => {
    e.preventDefault();
    const seats = Number(newForm.seatCount);
    const amt = Number(newForm.annualAmount);
    if (!newForm.softwareName.trim() || seats <= 0 || amt <= 0) return;
    createSaasSubscription({
      softwareName: newForm.softwareName,
      supplierId: newForm.supplierId,
      categoryTag: newForm.categoryTag,
      departmentId: newForm.departmentId,
      legalEntityId: newForm.legalEntityId,
      businessEventId: newForm.businessEventId || undefined,
      billingCycle: newForm.billingCycle,
      seatCount: seats,
      annualAmount: amt,
      startDate: newForm.startDate,
      endDate: newForm.endDate,
      autoRenew: newForm.autoRenew,
      paymentMode: newForm.paymentMode,
      paymentInstrumentId:
        newForm.paymentMode === 'corporate_card' ? newForm.paymentInstrumentId : undefined,
    });
    setNewModalOpen(false);
  };

  return (
    <div>
      <PageHeader
        title="SaaS 订阅与持续性费用治理"
        subtitle="全生命周期管理企业软件订阅、席位利用率、到期续费评估、重复工具治理及周期性待摊费用凭证计提。"
        actions={
          <button
            onClick={() => setNewModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            新增 SaaS 订阅
          </button>
        }
      />

      {/* 订阅 KPI 带 */}
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">在用 SaaS 年度订阅总支出</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-900">
            {formatMoney(metrics.totalAnnual)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            人均年成本 <span className="font-mono font-semibold">{formatMoney(metrics.avgSeatCost)}/席</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">即将到期 / 续费审批中</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-amber-700">
            {metrics.expiringCount} 项
          </p>
          <p className="mt-1 text-xs text-slate-500">
            其中开启自动续费提醒 {metrics.autoRenewCount} 项
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">整体席位活跃利用率</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-indigo-700">
            {metrics.totalSeats > 0
              ? `${Math.round((metrics.activeSeats / metrics.totalSeats) * 100)}%`
              : '0%'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            活跃 {metrics.activeSeats} / 已购 {metrics.totalSeats} 席（模拟 SSO 活跃日志）
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">疑似重叠 / 低利用率优化线索</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-rose-700">
            {metrics.optimizationSubs.length} 项
          </p>
          <p className="mt-1 text-xs text-slate-500">
            AI 仅提供依据与建议，由部门与财务共同决策续费或取消
          </p>
        </div>
      </div>

      {/* 部门 SaaS 分布 + AI 治理线索双栏 */}
      <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            各部门年度 SaaS 费用分布
          </h3>
          <div className="mt-3 space-y-2.5">
            {metrics.byDept.map((d) => {
              const pct =
                metrics.totalAnnual > 0
                  ? Math.round((d.amount / metrics.totalAnnual) * 100)
                  : 0;
              return (
                <div key={d.deptName}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{d.deptName}</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {formatMoney(d.amount)}（{pct}%）
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              AI 订阅重复与低利用率治理建议（基于模拟活跃数据，不自动取消）
            </h3>
          </div>
          <div className="mt-3 space-y-2">
            {metrics.optimizationSubs.length === 0 ? (
              <p className="text-xs text-emerald-700">
                当前所有在用 SaaS 订阅利用率良好，未检出明显重复订阅或闲置席位。
              </p>
            ) : (
              metrics.optimizationSubs.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{s.softwareName}</span>
                    <span className="ml-2 font-mono text-slate-600">
                      ({s.activeSeatCount}/{s.seatCount} 席活跃 · {formatMoney(s.amount)}/年)
                    </span>
                    <p className="mt-0.5 text-[11px] text-amber-900">{getUtilizationHint(s)}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openRenewalModal(s)}
                      className="rounded-md bg-white px-2.5 py-1 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50"
                    >
                      缩减席位续费
                    </button>
                    <button
                      onClick={() =>
                        cancelSaasSubscription(s.id, '根据利用率与功能重叠治理建议停用')
                      }
                      className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-700"
                    >
                      取消订阅
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* SaaS 订阅台账 */}
      <SectionCard
        title="企业 SaaS 订阅全生命周期台账"
        subtitle="续费评估联动统一预算池与规则引擎，审批通过后自动更新订阅周期并支持财务按月计提摊销凭证"
        extra={
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', '全部订阅'],
                ['renewal_due', '即将到期/续费中'],
                ['auto_renew', '自动续费'],
                ['optimization', '存在优化建议'],
              ] as [FilterId, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setFilter(id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  filter === id
                    ? 'bg-teal-50 text-teal-800 border border-teal-300 font-semibold'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">软件名称 / 分类 / 供应商</th>
                <th className="px-4 py-3">归属部门 / 支付方式</th>
                <th className="px-4 py-3">席位与利用率</th>
                <th className="px-4 py-3 text-right">年度费用 / 摊销进度</th>
                <th className="px-4 py-3">周期 / 续费状态</th>
                <th className="px-4 py-3 text-right">生命周期操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSubs.map((sub) => {
                const dept = state.organizations.find((o) => o.id === sub.departmentId);
                const utilPct =
                  sub.seatCount > 0 ? Math.round((sub.activeSeatCount / sub.seatCount) * 100) : 0;
                const meta = STATUS_META[sub.status];
                return (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                        <Layers className="h-3.5 w-3.5 text-indigo-600" />
                        <span>{sub.softwareName}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {sub.code} · {sub.categoryLabel} · {sub.vendorName}
                      </div>
                      {getUtilizationHint(sub) && (
                        <div className="mt-1 text-[11px] text-amber-700">
                          <AlertTriangle className="mr-1 inline h-3 w-3" />
                          {getUtilizationHint(sub)}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="font-medium text-slate-800">{dept?.name || '-'}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {sub.paymentMode === 'corporate_card'
                          ? '企业虚拟卡直扣'
                          : '供应商对公应付付款'}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="font-mono font-semibold tabular-nums text-slate-800">
                        {sub.activeSeatCount} / {sub.seatCount} 席（{utilPct}%）
                      </div>
                      <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full ${
                            utilPct < 50 ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(100, utilPct)}%` }}
                        />
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right align-top font-mono tabular-nums">
                      <div className="text-sm font-bold text-slate-900">
                        {formatMoney(sub.amount)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-emerald-700">
                        已付待摊 {formatMoney(sub.prepaidBookedAmount || 0)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        已摊销 {sub.amortizedPeriodsCount}/{sub.amortizationPeriods} 期（
                        {formatMoney(
                          Math.min(sub.amount, sub.amortizedPeriodsCount * sub.monthlyAmortizationAmount)
                        )}
                        ）
                      </div>
                      {(sub.refundedAmount || 0) > 0 && (
                        <div className="mt-0.5 text-[11px] text-amber-700">
                          已退费冲回 {formatMoney(sub.refundedAmount || 0)}
                        </div>
                      )}
                      {sub.renewalHistory && sub.renewalHistory.length > 0 && (
                        <div className="mt-0.5 text-[10px] text-indigo-600">
                          历史续期 {sub.renewalHistory.length} 轮
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <StatusBadge label={meta.label} tone={meta.tone} />
                      <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                        <CalendarClock className="h-3 w-3" />
                        {sub.startDate} ~ {sub.endDate}（剩{' '}
                        {Math.max(0, sub.amortizationPeriods - sub.amortizedPeriodsCount)} 期）
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        自动续费：{sub.autoRenew ? '已开启' : '已关闭'}
                      </div>
                      {sub.terminationReason && (
                        <div className="mt-0.5 text-[11px] text-rose-600">
                          终止原因：{sub.terminationReason}
                        </div>
                      )}
                      {sub.pendingRenewal && (
                        <div className="mt-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] text-blue-800">
                          拟续费：{sub.pendingRenewal.proposedSeats} 席 /{' '}
                          {formatMoney(sub.pendingRenewal.proposedAmount)}（待管理者审批）
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right align-top">
                      {(() => {
                        const isClosed = sub.status === 'cancelled' || sub.status === 'terminated';
                        const isLive = !isClosed && sub.status !== 'pending_approval';
                        const amortizedAmt = Math.min(
                          sub.amount,
                          sub.amortizedPeriodsCount * sub.monthlyAmortizationAmount
                        );
                        // P0-B: 扣除已生成的未结清对公 AP，防止重复点击重复立账
                        const existingOpenApAmt = state.accountsPayable
                          .filter(
                            (a) =>
                              (sub.accountsPayableIds.includes(a.id) ||
                                a.saasSubscriptionId === sub.id ||
                                (sub.contractId && a.contractId === sub.contractId)) &&
                              a.status !== 'archived'
                          )
                          .reduce((s, a) => s + a.unpaidAmount, 0);
                        const unpaidPrepaidGap = Math.max(
                          0,
                          Number((sub.amount - (sub.prepaidBookedAmount || 0) - existingOpenApAmt).toFixed(2))
                        );
                        const refundablePrepaid = Math.max(
                          0,
                          (sub.prepaidBookedAmount || 0) - amortizedAmt - (sub.refundedAmount || 0)
                        );
                        return (
                          <div className="flex flex-col items-end gap-1.5">
                            {isLive && existingOpenApAmt > 0.01 && (
                              <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700">
                                在途对公应付 {formatMoney(existingOpenApAmt)}（请赴应付模块支付）
                              </span>
                            )}
                            {isLive && unpaidPrepaidGap > 0.01 && canFinance && (
                              <button
                                onClick={() => createInitialSaasPayment(sub.id)}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                              >
                                <CreditCard className="h-3 w-3" />
                                办理首期付款入待摊 ({formatMoney(unpaidPrepaidGap)})
                              </button>
                            )}
                            {isLive && sub.status !== 'renewing' && (
                              <div className="flex flex-wrap justify-end gap-1.5">
                                <button
                                  onClick={() => openRenewalModal(sub)}
                                  className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-700"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  发起续费评估
                                </button>
                                <button
                                  onClick={() => {
                                    setSeatSub(sub);
                                    setSeatNewCount(String(sub.seatCount + 5));
                                    const unit = sub.seatCount > 0 ? Math.round(sub.amount / sub.seatCount) : 500;
                                    setSeatDeltaAmt(String(unit * 5));
                                    setSeatReason('项目扩编年中增购 5 席授权，自动重算剩余各期摊销');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <SlidersHorizontal className="h-3 w-3" />
                                  调整席位
                                </button>
                              </div>
                            )}
                            {isLive && sub.amortizedPeriodsCount < sub.amortizationPeriods && (
                              <button
                                onClick={() => postSaasAmortizationVoucher(sub.id)}
                                disabled={!canFinance}
                                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium ${
                                  canFinance
                                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                    : 'cursor-not-allowed bg-slate-100 text-slate-400'
                                }`}
                              >
                                <FileCheck2 className="h-3 w-3" />
                                计提本期摊销凭证
                              </button>
                            )}
                            {refundablePrepaid > 0.01 && canFinance && (
                              <button
                                onClick={() => {
                                  setRefundSub(sub);
                                  setRefundAmtInput(String(Number(refundablePrepaid.toFixed(2))));
                                  setRefundReasonInput('提前终止/缩减席位，按未摊销待摊余额办理供应商退费冲回');
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                              >
                                <RotateCcw className="h-3 w-3" />
                                退费及待摊冲回
                              </button>
                            )}
                            {!isClosed && (
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <button
                                  onClick={() => toggleSaasAutoRenew(sub.id)}
                                  className="text-[11px] font-medium text-slate-600 hover:text-indigo-700"
                                >
                                  {sub.autoRenew ? '关自动续费' : '开自动续费'}
                                </button>
                                {canFinance && isLive && (
                                  <button
                                    onClick={() =>
                                      terminateSaasEarly(sub.id, '业务整合提前终止 SaaS 服务并停止后续摊销')
                                    }
                                    className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-700 hover:underline"
                                  >
                                    <Ban className="h-3 w-3" />
                                    提前终止
                                  </button>
                                )}
                                <button
                                  onClick={() =>
                                    cancelSaasSubscription(sub.id, '业务负责人主动申请下周期不再续约')
                                  }
                                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-rose-600 hover:underline"
                                >
                                  <XCircle className="h-3 w-3" />
                                  取消订阅
                                </button>
                              </div>
                            )}
                            <button
                              onClick={() => openTraceModal(sub.businessEventId)}
                              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-700"
                            >
                              <FileText className="h-3 w-3" />
                              全链路追溯
                            </button>
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* 续费评估弹窗 */}
      {renewSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                SaaS 续费评估与审批发起：{renewSub.softwareName}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                原订阅 {renewSub.seatCount} 席（近 30 天活跃 {renewSub.activeSeatCount} 席）· 原年费{' '}
                {formatMoney(renewSub.amount)}
              </p>
            </div>
            <div className="space-y-3.5 px-5 py-4 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">续费席位数</label>
                  <input
                    type="number"
                    min="1"
                    value={renewSeats}
                    onChange={(e) => {
                      setRenewSeats(e.target.value);
                      const seats = Number(e.target.value) || 1;
                      const unitPrice = renewSub.seatCount > 0 ? renewSub.amount / renewSub.seatCount : renewSub.amount;
                      setRenewAmount(String(Math.round(seats * unitPrice)));
                    }}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">续费年费 (元)</label>
                  <input
                    type="number"
                    min="100"
                    value={renewAmount}
                    onChange={(e) => setRenewAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">新到期日</label>
                  <input
                    type="date"
                    value={renewEndDate}
                    onChange={(e) => setRenewEndDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              {/* 实时差异对比 */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">席位变动：</span>
                  <span className="font-semibold text-slate-800">
                    {renewSub.seatCount} → {Number(renewSeats) || 0} 席（
                    {(Number(renewSeats) || 0) - renewSub.seatCount >= 0 ? '+' : ''}
                    {(Number(renewSeats) || 0) - renewSub.seatCount}）
                  </span>
                </div>
                <div className="mt-1 flex justify-between">
                  <span className="text-slate-500">费用变化：</span>
                  <span
                    className={`font-semibold ${
                      (Number(renewAmount) || 0) <= renewSub.amount
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {formatMoney(renewSub.amount)} → {formatMoney(Number(renewAmount) || 0)}（
                    {(Number(renewAmount) || 0) - renewSub.amount >= 0 ? '+' : '-'}
                    {formatMoney(Math.abs((Number(renewAmount) || 0) - renewSub.amount))}）
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-slate-700">续费业务评估说明</label>
                <textarea
                  rows={2}
                  value={renewReason}
                  onChange={(e) => setRenewReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  onClick={() => setRenewSub(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    submitSaasRenewal(renewSub.id, {
                      proposedSeats: Number(renewSeats) || renewSub.seatCount,
                      proposedAmount: Number(renewAmount) || renewSub.amount,
                      newEndDate: renewEndDate,
                      reason: renewReason,
                    });
                    setRenewSub(null);
                  }}
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  执行规则与预算检查并提交审批
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 新增 SaaS 订阅弹窗 */}
      {newModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">新增企业 SaaS 订阅（联动预算占用）</h3>
            </div>
            <form onSubmit={handleCreateSub} className="space-y-3 px-5 py-4 text-xs">
              <div>
                <label className="mb-1 block font-medium text-indigo-700">
                  关联既有业务事件（可选 · 支持单事件混合员工报销 / 企业卡 / 供应商应付 / SaaS）
                </label>
                <select
                  value={newForm.businessEventId}
                  onChange={(e) => {
                    const evt = selectableBusinessEvents.find((ev) => ev.id === e.target.value);
                    setNewForm((prev) => ({
                      ...prev,
                      businessEventId: e.target.value,
                      departmentId: evt ? evt.departmentId : prev.departmentId,
                      legalEntityId: evt ? evt.legalEntityId : prev.legalEntityId,
                    }));
                  }}
                  className="w-full rounded-lg border border-indigo-200 bg-indigo-50/30 px-3 py-2 text-xs"
                >
                  <option value="">自动新建独立 SaaS 业务事件</option>
                  {selectableBusinessEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.code} · {ev.title}（{ev.startDate}）
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">软件名称</label>
                  <input
                    value={newForm.softwareName}
                    onChange={(e) => setNewForm({ ...newForm, softwareName: e.target.value })}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">软件分类标签</label>
                  <input
                    value={newForm.categoryTag}
                    onChange={(e) => setNewForm({ ...newForm, categoryTag: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">签约供应商</label>
                  <select
                    value={newForm.supplierId}
                    onChange={(e) => setNewForm({ ...newForm, supplierId: e.target.value })}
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
                  <label className="mb-1 block font-medium text-slate-700">归属法人主体</label>
                  <select
                    value={newForm.legalEntityId}
                    onChange={(e) => setNewForm({ ...newForm, legalEntityId: e.target.value })}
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
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">归属部门</label>
                  <select
                    value={newForm.departmentId}
                    onChange={(e) => setNewForm({ ...newForm, departmentId: e.target.value })}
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
                <div>
                  <label className="mb-1 block font-medium text-slate-700">结算支付模式</label>
                  <select
                    value={newForm.paymentMode}
                    onChange={(e) =>
                      setNewForm({
                        ...newForm,
                        paymentMode: e.target.value as 'corporate_card' | 'supplier_ap',
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="corporate_card">企业虚拟卡直扣</option>
                    <option value="supplier_ap">供应商对公应付付款</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">服务起始日期</label>
                  <input
                    type="date"
                    value={newForm.startDate}
                    onChange={(e) => setNewForm({ ...newForm, startDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">服务到期日期</label>
                  <input
                    type="date"
                    value={newForm.endDate}
                    onChange={(e) => setNewForm({ ...newForm, endDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">采购席位</label>
                  <input
                    type="number"
                    min="1"
                    value={newForm.seatCount}
                    onChange={(e) => setNewForm({ ...newForm, seatCount: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">周期总额 (元)</label>
                  <input
                    type="number"
                    min="100"
                    value={newForm.annualAmount}
                    onChange={(e) => setNewForm({ ...newForm, annualAmount: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">计费周期</label>
                  <select
                    value={newForm.billingCycle}
                    onChange={(e) =>
                      setNewForm({
                        ...newForm,
                        billingCycle: e.target.value as SaasSubscription['billingCycle'],
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="annual">按年计费 (12期摊销)</option>
                    <option value="quarterly">按季计费 (3期摊销)</option>
                    <option value="monthly">按月计费</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={newForm.autoRenew}
                  onChange={(e) => setNewForm({ ...newForm, autoRenew: e.target.checked })}
                  className="rounded border-slate-300"
                />
                开启到期前 30 天自动续费提醒（超过阈值自动触发管理层审批）
              </label>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  创建订阅并占用预算
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 年中授权席位调整弹窗 */}
      {seatSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                年中授权席位调整：{seatSub.softwareName}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                当前 {seatSub.seatCount} 席 · 周期总额 {formatMoney(seatSub.amount)} · 已摊销{' '}
                {seatSub.amortizedPeriodsCount}/{seatSub.amortizationPeriods} 期
              </p>
            </div>
            <div className="space-y-3 px-5 py-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">调整后总席位数</label>
                  <input
                    type="number"
                    min="1"
                    value={seatNewCount}
                    onChange={(e) => setSeatNewCount(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">费用变更差额 (+增/-减)</label>
                  <input
                    type="number"
                    step="100"
                    value={seatDeltaAmt}
                    onChange={(e) => setSeatDeltaAmt(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">变更说明</label>
                <textarea
                  rows={2}
                  value={seatReason}
                  onChange={(e) => setSeatReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  onClick={() => setSeatSub(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    adjustSaasSeats(seatSub.id, {
                      newSeatCount: Math.max(1, Number(seatNewCount) || seatSub.seatCount),
                      deltaAmount: Number(seatDeltaAmt) || 0,
                      reason: seatReason,
                    });
                    setSeatSub(null);
                  }}
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  确认调席并重算摊销
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SaaS 退费及待摊冲回弹窗 */}
      {refundSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                SaaS 退费及待摊费用冲回：{refundSub.softwareName}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                已付待摊 {formatMoney(refundSub.prepaidBookedAmount || 0)} · 已摊销{' '}
                {formatMoney(
                  Math.min(
                    refundSub.amount,
                    refundSub.amortizedPeriodsCount * refundSub.monthlyAmortizationAmount
                  )
                )}{' '}
                · 已退 {formatMoney(refundSub.refundedAmount || 0)}
              </p>
            </div>
            <div className="space-y-3 px-5 py-4 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-700">退费冲回金额 (CNY)</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={refundAmtInput}
                  onChange={(e) => setRefundAmtInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">退费调整原因</label>
                <textarea
                  rows={2}
                  value={refundReasonInput}
                  onChange={(e) => setRefundReasonInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  onClick={() => setRefundSub(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    const amt = Number(refundAmtInput);
                    if (!amt || amt <= 0) return;
                    const entry = recordSaasRefundAdjustment(refundSub.id, amt, refundReasonInput);
                    if (entry) setRefundSub(null);
                  }}
                  className="rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                >
                  过账退费调整凭证
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
