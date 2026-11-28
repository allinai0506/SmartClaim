import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Copy,
  CreditCard,
  FileCheck2,
  FileText,
  Link2,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Unlock,
  Upload,
} from 'lucide-react';
import { PageHeader, SectionCard, StatusBadge, formatMoney } from '../../components/ui/CommonUI';
import { usePlatform } from '../../store/PlatformContext';
import { Transaction } from '../../types/domain';

type TabId = 'transactions' | 'instruments';
type MatchFilter = 'all' | 'auto_matched' | 'suggested_match' | 'unmatched' | 'conflict';

const MATCH_STATE_META: Record<
  Exclude<MatchFilter, 'all'>,
  { label: string; tone: 'emerald' | 'blue' | 'amber' | 'rose' }
> = {
  auto_matched: { label: '自动匹配', tone: 'emerald' },
  suggested_match: { label: 'AI 建议待确认', tone: 'blue' },
  unmatched: { label: '无法匹配待处理', tone: 'amber' },
  conflict: { label: '风控冲突拦截', tone: 'rose' },
};

const SETTLEMENT_META: Record<string, { label: string; tone: 'slate' | 'amber' | 'blue' | 'rose' | 'emerald' }> = {
  captured: { label: '已采集待匹配', tone: 'amber' },
  pending_supplement: { label: '待匹配事件/补传发票', tone: 'amber' },
  pending_review: { label: '待财务核验入账', tone: 'blue' },
  pending_exception: { label: '异常待例外审批', tone: 'rose' },
  accounted: { label: '已制证入账', tone: 'emerald' },
  archived: { label: '已入账归档（无员工报销打款）', tone: 'emerald' },
  voided: { label: '已撤销（额度已恢复）', tone: 'slate' },
  refunded: { label: '已退款冲回', tone: 'amber' },
};

export const CorporateSpendPage: React.FC = () => {
  const {
    state,
    openTraceModal,
    togglePaymentInstrumentStatus,
    simulateCorporateCardSpend,
    confirmOrMatchCardTransaction,
    attachInvoiceToCardTransaction,
    submitCardExceptionApproval,
    postCorporateCardAccounting,
    refundCorporateCardTransaction,
    voidCorporateCardTransaction,
  } = usePlatform();

  const [tab, setTab] = useState<TabId>('transactions');
  const [matchFilter, setMatchFilter] = useState<MatchFilter>('all');
  const [searchText, setSearchText] = useState('');

  // 模拟刷卡消费弹窗状态
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [simInstrumentId, setSimInstrumentId] = useState(
    state.paymentInstruments[0]?.id || ''
  );
  const [simMerchant, setSimMerchant] = useState('上海静安香格里拉大酒店');
  const [simMerchantCategory, setSimMerchantCategory] = useState('差旅住宿');
  const [simCategoryId, setSimCategoryId] = useState('cat-hotel');
  const [simCity, setSimCity] = useState('上海');
  const [simAmount, setSimAmount] = useState('1280');
  const [simEventId, setSimEventId] = useState('');
  const [simHasInvoice, setSimHasInvoice] = useState(true);

  // 人工匹配弹窗状态
  const [matchingTxn, setMatchingTxn] = useState<Transaction | null>(null);
  const [matchEventId, setMatchEventId] = useState('');
  const [matchCategoryId, setMatchCategoryId] = useState('cat-office');
  const [matchNote, setMatchNote] = useState('');

  // 例外审批弹窗状态
  const [exceptionTxn, setExceptionTxn] = useState<Transaction | null>(null);
  const [exceptionReason, setExceptionReason] = useState('');

  // 退款弹窗状态（全额 / 部分退款）
  const [refundTxn, setRefundTxn] = useState<Transaction | null>(null);
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundReasonInput, setRefundReasonInput] = useState('行程调整商户退差/退订，按原支付工具通道原路退回');

  const corpTransactions = useMemo(
    () =>
      state.transactions.filter(
        (t) =>
          t.spendMode === 'corporate_card' ||
          t.source === 'corporate_card' ||
          t.source === 'virtual_card' ||
          t.source === 'corporate_account'
      ),
    [state.transactions]
  );

  const filteredTxns = useMemo(() => {
    return corpTransactions.filter((t) => {
      const mState = t.v12MatchState || (t.matchStatus === 'matched' ? 'auto_matched' : 'unmatched');
      if (matchFilter !== 'all' && mState !== matchFilter) return false;
      if (searchText.trim()) {
        const q = searchText.trim().toLowerCase();
        const inst = state.paymentInstruments.find((p) => p.id === t.paymentInstrumentId);
        const evidenceStr = (t.matchEvidence || []).join(' ').toLowerCase();
        return (
          t.code.toLowerCase().includes(q) ||
          t.merchant.toLowerCase().includes(q) ||
          (inst?.name || t.sourceLabel || '').toLowerCase().includes(q) ||
          evidenceStr.includes(q)
        );
      }
      return true;
    });
  }, [corpTransactions, matchFilter, searchText, state.paymentInstruments]);

  const kpis = useMemo(() => {
    const totalCredit = state.paymentInstruments.reduce((s, p) => s + p.creditLimit, 0);
    const totalUsed = state.paymentInstruments.reduce((s, p) => s + p.usedLimit, 0);
    const pendingReviewCount = corpTransactions.filter(
      (t) => t.cardSettlementStatus === 'pending_review'
    ).length;
    const unmatchedOrSuggestCount = corpTransactions.filter(
      (t) =>
        t.v12MatchState === 'unmatched' ||
        t.v12MatchState === 'suggested_match' ||
        t.v12MatchState === 'conflict'
    ).length;
    const archivedSum = corpTransactions
      .filter((t) => t.cardSettlementStatus === 'archived' || t.cardSettlementStatus === 'accounted')
      .reduce((s, t) => s + t.amount, 0);
    return { totalCredit, totalUsed, pendingReviewCount, unmatchedOrSuggestCount, archivedSum };
  }, [state.paymentInstruments, corpTransactions]);

  const canFinanceOperate = state.currentRole === 'finance' || state.currentRole === 'admin';

  const handleOpenMatchModal = (txn: Transaction) => {
    setMatchingTxn(txn);
    setMatchEventId(txn.suggestedEventId || state.businessEvents[0]?.id || '');
    setMatchCategoryId(txn.suggestedCategoryId || 'cat-office');
    setMatchNote(
      txn.suggestedEventId
        ? '经核对消费时间与金额，确认采纳 AI 建议匹配至该业务事件'
        : '人工补充企业卡消费业务归属'
    );
  };

  const handleSubmitSimSpend = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(simAmount);
    if (!simInstrumentId || !amt || amt <= 0) return;
    simulateCorporateCardSpend({
      paymentInstrumentId: simInstrumentId,
      merchant: simMerchant,
      merchantCategory: simMerchantCategory,
      categoryId: simCategoryId,
      city: simCity,
      amount: amt,
      businessEventId: simEventId || undefined,
      hasInvoice: simHasInvoice,
    });
    setSimModalOpen(false);
    setTab('transactions');
  };

  return (
    <div>
      <PageHeader
        title="企业消费与支付工具管理"
        subtitle="统一管理企业信用卡、虚拟卡、公务卡与企业支付账户直付流水；消费匹配业务事件与发票后由财务直接制证入账并核销预算，全程不走员工报销打款。"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                const sample = corpTransactions.find(
                  (t) => t.transactionKind !== 'refund' && t.transactionKind !== 'partial_refund' && t.paymentInstrumentId
                );
                if (!sample || !sample.paymentInstrumentId) return;
                simulateCorporateCardSpend({
                  paymentInstrumentId: sample.paymentInstrumentId,
                  merchant: sample.merchant,
                  merchantCategory: sample.merchantCategory || '差旅住宿',
                  categoryId: sample.suggestedCategoryId,
                  city: sample.city,
                  amount: sample.amount,
                  externalTxnId: sample.externalTxnId || sample.code,
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              <Copy className="h-3.5 w-3.5" />
              模拟重复流水导入（防重测试）
            </button>
            <button
              onClick={() => {
                setSimInstrumentId(
                  state.paymentInstruments.find((p) => p.status === 'active')?.id ||
                    state.paymentInstruments[0]?.id ||
                    ''
                );
                setSimModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              模拟企业卡刷卡消费
            </button>
          </div>
        }
      />

      {/* 顶部真实运行指标带 */}
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">企业支付工具总授信 / 已用</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-900">
            {formatMoney(kpis.totalUsed)}
            <span className="ml-1.5 text-xs font-normal text-slate-400">
              / {formatMoney(kpis.totalCredit)}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            启用中 {state.paymentInstruments.filter((p) => p.status === 'active').length} /{' '}
            {state.paymentInstruments.length} 个支付工具（模拟卡组织通道）
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">待财务核验直付入账</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-indigo-700">
            {kpis.pendingReviewCount} 笔
          </p>
          <p className="mt-1 text-xs text-slate-500">
            已匹配事件与凭证，直接制证核销预算，不向员工打款
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">待确认 / 未匹配 / 风控冲突</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-amber-700">
            {kpis.unmatchedOrSuggestCount} 笔
          </p>
          <p className="mt-1 text-xs text-slate-500">
            含 AI 建议待人工确认、无法匹配待处理及冲突拦截
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">企业卡已入账归档总额</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-emerald-700">
            {formatMoney(kpis.archivedSum)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            贷记 2241.05 待清分款，严格隔离员工个人报销
          </p>
        </div>
      </div>

      {/* 主视图切换 */}
      <div className="mb-4 flex items-center justify-between border-b border-slate-200">
        <div className="flex gap-6">
          <button
            onClick={() => setTab('transactions')}
            className={`border-b-2 pb-2.5 text-sm font-semibold transition ${
              tab === 'transactions'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            企业消费交易中心与自动匹配 ({corpTransactions.length})
          </button>
          <button
            onClick={() => setTab('instruments')}
            className={`border-b-2 pb-2.5 text-sm font-semibold transition ${
              tab === 'instruments'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            企业支付工具与额度管控 ({state.paymentInstruments.length})
          </button>
        </div>
        <span className="pb-2 text-[11px] text-slate-400">
          仿真声明：卡组织发卡、刷卡流水回传与 AI 推荐匹配均为本地确定性仿真引擎
        </span>
      </div>

      {tab === 'transactions' ? (
        <SectionCard
          title="企业支付流水与四态匹配队列"
          subtitle="系统自动区分：确定性自动匹配 / AI 建议匹配（须人工确认）/ 无法匹配待处理队列 / 风控规则冲突拦截"
          extra={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="搜索交易号 / 商户 / 卡号"
                  className="rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-indigo-400 focus:bg-white focus:outline-none"
                />
              </div>
              {(['all', 'auto_matched', 'suggested_match', 'unmatched', 'conflict'] as MatchFilter[]).map(
                (f) => {
                  const count =
                    f === 'all'
                      ? corpTransactions.length
                      : corpTransactions.filter(
                          (t) =>
                            (t.v12MatchState || (t.matchStatus === 'matched' ? 'auto_matched' : 'unmatched')) ===
                            f
                        ).length;
                  const label = f === 'all' ? '全部' : MATCH_STATE_META[f].label;
                  return (
                    <button
                      key={f}
                      onClick={() => setMatchFilter(f)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        matchFilter === f
                          ? 'bg-teal-50 text-teal-800 border border-teal-300 font-semibold'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {label} ({count})
                    </button>
                  );
                }
              )}
            </div>
          }
          noPadding
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">交易单号 / 商户</th>
                  <th className="px-4 py-3">支付工具 / 持卡人</th>
                  <th className="px-4 py-3 text-right">金额</th>
                  <th className="px-4 py-3">匹配状态与证据</th>
                  <th className="px-4 py-3">凭证 / 核算状态</th>
                  <th className="px-4 py-3 text-right">业务与财务动作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTxns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      当前筛选条件下暂无企业卡交易流水
                    </td>
                  </tr>
                ) : (
                  filteredTxns.map((txn) => {
                    const emp = state.employees.find((e) => e.id === txn.employeeId);
                    const inst = state.paymentInstruments.find(
                      (p) => p.id === txn.paymentInstrumentId
                    );
                    const evt = state.businessEvents.find((e) => e.id === txn.businessEventId);
                    const aiEvt = state.businessEvents.find(
                      (e) => e.id === txn.suggestedEventId
                    );
                    const inv = state.invoices.find((i) => i.id === txn.invoiceId);
                    const acc = state.accountingEntries.find((a) => a.id === txn.accountingEntryId);
                    const mState: Exclude<MatchFilter, 'all'> =
                      txn.v12MatchState || (txn.matchStatus === 'matched' ? 'auto_matched' : 'unmatched');
                    const mMeta = MATCH_STATE_META[mState];
                    const sMeta = SETTLEMENT_META[txn.cardSettlementStatus || 'pending_supplement'] || {
                      label: txn.cardSettlementStatus || '处理中',
                      tone: 'slate' as const,
                    };

                    const isRefundRow =
                      txn.transactionKind === 'refund' || txn.transactionKind === 'partial_refund';
                    const isVoidedRow = Boolean(txn.isVoided || txn.cardSettlementStatus === 'voided');
                    const refundableAmt = Number(
                      Math.max(0, txn.amount - (txn.refundedAmount || 0)).toFixed(2)
                    );

                    return (
                      <tr
                        key={txn.id}
                        className={
                          isVoidedRow
                            ? 'bg-slate-50/70 opacity-75'
                            : isRefundRow
                            ? 'bg-amber-50/40'
                            : 'hover:bg-slate-50/70'
                        }
                      >
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5 font-mono font-semibold text-slate-900">
                            <span>{txn.code}</span>
                            {isRefundRow && (
                              <StatusBadge
                                label={txn.transactionKind === 'refund' ? '全额退款单' : '部分退款单'}
                                tone="amber"
                              />
                            )}
                            {isVoidedRow && <StatusBadge label="已撤销" tone="slate" />}
                          </div>
                          <div className="mt-0.5 font-medium text-slate-800">{txn.merchant}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {txn.city} · {txn.merchantCategory || '企业直付'} · {txn.transactedAt}
                          </div>
                          {txn.externalTxnId && (
                            <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                              卡组织流水号：{txn.externalTxnId}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <div className="font-medium text-slate-800">
                            {inst?.name || txn.sourceLabel}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            经办/持卡人：{emp?.name || '-'}（{emp?.title || ''}）
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-right align-top">
                          <div
                            className={`font-mono text-sm font-bold tabular-nums ${
                              isRefundRow
                                ? 'text-amber-700'
                                : isVoidedRow
                                ? 'text-slate-400 line-through'
                                : 'text-slate-900'
                            }`}
                          >
                            {formatMoney(txn.amount)}
                          </div>
                          {!isRefundRow && (txn.refundedAmount || 0) > 0 && (
                            <div className="mt-0.5 font-mono text-[10px] text-amber-700">
                              累计已退 {formatMoney(txn.refundedAmount || 0)} · 净额 {formatMoney(refundableAmt)}
                            </div>
                          )}
                          <div className="mt-0.5 text-[10px] text-indigo-600">
                            企业直付 · 0 员工报销打款
                          </div>
                        </td>

                        <td className="max-w-xs px-4 py-3.5 align-top">
                          <div className="flex items-center gap-1.5">
                            <StatusBadge label={mMeta.label} tone={mMeta.tone} />
                            {txn.matchConfidence !== undefined && txn.matchConfidence > 0 && (
                              <span className="font-mono text-[10px] text-slate-400">
                                置信度 {Math.round(txn.matchConfidence * 100)}%
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                            {txn.matchEvidence && txn.matchEvidence.length > 0
                              ? txn.matchEvidence.join('；')
                              : '等待匹配业务事件'}
                          </p>
                          {evt && (
                            <button
                              onClick={() => openTraceModal(evt.id)}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline"
                            >
                              <Link2 className="h-3 w-3" />
                              业务事件：{evt.code} · {evt.title}
                            </button>
                          )}
                          {mState === 'suggested_match' && aiEvt && (
                            <div className="mt-1 rounded border border-blue-200 bg-blue-50/70 px-2 py-1 text-[11px] text-blue-800">
                              <Sparkles className="mr-1 inline h-3 w-3" />
                              AI 建议关联：{aiEvt.code} · {aiEvt.title}（未确认不自动入账）
                            </div>
                          )}
                          {txn.conflictDetail && (
                            <div className="mt-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] text-rose-700">
                              <ShieldAlert className="mr-1 inline h-3 w-3" />
                              {txn.conflictDetail}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <StatusBadge label={sMeta.label} tone={sMeta.tone} />
                          <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-600">
                            <div>
                              电子发票：
                              {inv ? (
                                <span className="font-mono text-emerald-700">
                                  已关联 {inv.invoiceNumber}
                                </span>
                              ) : (
                                <span className="text-amber-700">待补传发票</span>
                              )}
                            </div>
                            {acc && (
                              <div className="font-mono text-emerald-700">
                                凭证：{acc.voucherNo}
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-right align-top">
                          <div className="flex flex-col items-end gap-1.5">
                            {!isRefundRow && !isVoidedRow && mState === 'suggested_match' && aiEvt && (
                              <button
                                onClick={() =>
                                  confirmOrMatchCardTransaction(
                                    txn.id,
                                    aiEvt.id,
                                    '人工确认采纳 AI 匹配建议',
                                    txn.suggestedCategoryId
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                确认 AI 建议匹配
                              </button>
                            )}

                            {!isRefundRow &&
                              !isVoidedRow &&
                              (mState === 'unmatched' ||
                                mState === 'suggested_match' ||
                                (mState === 'conflict' && !txn.businessEventId)) && (
                                <button
                                  onClick={() => handleOpenMatchModal(txn)}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Link2 className="h-3 w-3" />
                                  人工指定业务事件
                                </button>
                              )}

                            {!isRefundRow &&
                              !isVoidedRow &&
                              !inv &&
                              txn.cardSettlementStatus !== 'archived' &&
                              txn.cardSettlementStatus !== 'refunded' && (
                                <button
                                  onClick={() => attachInvoiceToCardTransaction(txn.id)}
                                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                                >
                                  <Upload className="h-3 w-3" />
                                  模拟补传电子发票
                                </button>
                              )}

                            {!isRefundRow && !isVoidedRow && txn.cardSettlementStatus === 'pending_exception' && (
                              <button
                                onClick={() => {
                                  setExceptionTxn(txn);
                                  setExceptionReason(
                                    '确系紧急商务招待/采购需要，附高管确认邮件申请例外放行'
                                  );
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                提交管理层例外审批
                              </button>
                            )}

                            {!isRefundRow && !isVoidedRow && txn.cardSettlementStatus === 'pending_review' && refundableAmt > 0.01 && (
                              <button
                                onClick={() => postCorporateCardAccounting(txn.id)}
                                disabled={!canFinanceOperate}
                                title={
                                  canFinanceOperate
                                    ? '直接生成企业卡核算凭证、核销预算并归档（不走员工报销付款）'
                                    : '需切换至财务或管理员角色执行入账制证'
                                }
                                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium ${
                                  canFinanceOperate
                                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                    : 'cursor-not-allowed bg-slate-100 text-slate-400'
                                }`}
                              >
                                <FileCheck2 className="h-3 w-3" />
                                财务直接入账归档
                              </button>
                            )}

                            {!isRefundRow && !isVoidedRow && canFinanceOperate && refundableAmt > 0.01 && (
                              Boolean(txn.saasSubscriptionId) || txn.id.startsWith('txn-saas-cc-') ? (
                                <span className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                                  SaaS 待摊扣款 · 请至 SaaS 订阅页办理退费
                                </span>
                              ) : (
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  <button
                                    onClick={() => {
                                      setRefundTxn(txn);
                                      setRefundAmountInput(String(refundableAmt));
                                      setRefundReasonInput('行程变更商户退订/退差，保留原交易并追加独立退款冲回记录');
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-50"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    全额/部分退款
                                  </button>
                                  {!txn.accountingEntryId && !txn.budgetSettled && (
                                    <button
                                      onClick={() =>
                                        voidCorporateCardTransaction(
                                          txn.id,
                                          '未入账消费预授权撤销，释放卡额度'
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                                    >
                                      <Ban className="h-3 w-3" />
                                      撤销交易
                                    </button>
                                  )}
                                </div>
                              )
                            )}

                            {evt && (
                              <button
                                onClick={() => openTraceModal(evt.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-700"
                              >
                                <FileText className="h-3 w-3" />
                                穿透全链路追溯
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {state.paymentInstruments.map((inst) => {
            const le = state.organizations.find((o) => o.id === inst.legalEntityId);
            const dept = state.organizations.find((o) => o.id === inst.departmentId);
            const holder = state.employees.find((e) => e.id === inst.holderEmployeeId);
            const bdg = state.budgets.find((b) => b.id === inst.linkedBudgetId);
            const usagePct =
              inst.creditLimit > 0
                ? Math.min(100, Math.round((inst.usedLimit / inst.creditLimit) * 100))
                : 0;
            const txnCount = corpTransactions.filter(
              (t) => t.paymentInstrumentId === inst.id
            ).length;

            return (
              <div
                key={inst.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700 border border-teal-200/80">
                        <CreditCard className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{inst.name}</h3>
                          <StatusBadge
                            label={
                              inst.status === 'active'
                                ? '正常启用'
                                : inst.status === 'frozen'
                                ? '已冻结'
                                : '已注销'
                            }
                            tone={inst.status === 'active' ? 'emerald' : 'rose'}
                          />
                        </div>
                        <p className="mt-0.5 font-mono text-xs text-slate-500">
                          {inst.code} · {inst.maskedCardNo} · {inst.typeLabel}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => togglePaymentInstrumentStatus(inst.id)}
                      disabled={!canFinanceOperate}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        !canFinanceOperate
                          ? 'cursor-not-allowed border-slate-200 text-slate-400'
                          : inst.status === 'active'
                          ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      {inst.status === 'active' ? (
                        <>
                          <Lock className="h-3 w-3" /> 冻结卡片
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3 w-3" /> 恢复启用
                        </>
                      )}
                    </button>
                  </div>

                  {/* 额度守恒进度条 */}
                  <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">授信额度使用情况（有效期 {inst.validThru}）</span>
                      <span className="font-mono font-semibold text-slate-800">{usagePct}%</span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full ${
                          usagePct > 85 ? 'bg-rose-500' : 'bg-indigo-600'
                        }`}
                        style={{ width: `${usagePct}%` }}
                      />
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                      <div>
                        <span className="block text-[10px] text-slate-400">总授信</span>
                        <span className="font-semibold text-slate-800">
                          {formatMoney(inst.creditLimit)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400">已使用</span>
                        <span className="font-semibold text-indigo-700">
                          {formatMoney(inst.usedLimit)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400">可用额度</span>
                        <span className="font-semibold text-emerald-700">
                          {formatMoney(inst.availableLimit)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-600">
                    <div>
                      <span className="text-slate-400">所属法人：</span>
                      {le?.name || '-'}
                    </div>
                    <div>
                      <span className="text-slate-400">部门/持卡人：</span>
                      {dept?.name || '-'} {holder ? `· ${holder.name}` : '（部门公用）'}
                    </div>
                    <div>
                      <span className="text-slate-400">单笔上限：</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {formatMoney(inst.singleTxnLimit)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">周期上限：</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {formatMoney(inst.periodLimit)}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-400">关联预算池：</span>
                      {bdg?.name || '-'}
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-400">禁用商户关键词：</span>
                      <span className="text-rose-700">
                        {(inst.blockedMerchants || []).join(' / ') || '无限制'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-500">
                    通道：{inst.networkLabel} · 累计产生 <strong className="text-slate-800">{txnCount}</strong> 笔交易
                  </span>
                  <button
                    disabled={inst.status !== 'active'}
                    onClick={() => {
                      setSimInstrumentId(inst.id);
                      setSimModalOpen(true);
                    }}
                    className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                      inst.status === 'active'
                        ? 'bg-teal-700 text-white shadow-xs hover:bg-teal-800'
                        : 'cursor-not-allowed bg-slate-100 text-slate-400'
                    }`}
                  >
                    模拟刷卡消费
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 模拟企业卡刷卡消费弹窗 */}
      {simModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">模拟企业支付工具消费回传</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                自动触发统一规则引擎风控校验（商户类目拦截/单笔限额）及四态交易自动匹配引擎
              </p>
            </div>
            <form onSubmit={handleSubmitSimSpend} className="space-y-3.5 px-5 py-4 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-700">选择企业支付工具</label>
                <select
                  value={simInstrumentId}
                  onChange={(e) => setSimInstrumentId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  {state.paymentInstruments.map((p) => (
                    <option key={p.id} value={p.id} disabled={p.status !== 'active'}>
                      {p.code} · {p.name}（可用 {formatMoney(p.availableLimit)}，单笔限 {formatMoney(p.singleTxnLimit)}）
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">消费商户名称</label>
                  <input
                    value={simMerchant}
                    onChange={(e) => setSimMerchant(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">商户 MCC 类目</label>
                  <select
                    value={simMerchantCategory}
                    onChange={(e) => setSimMerchantCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="差旅住宿">差旅住宿</option>
                    <option value="航空铁路">航空铁路</option>
                    <option value="云服务与SaaS">云服务与SaaS</option>
                    <option value="商务餐饮">商务餐饮</option>
                    <option value="办公用品">办公用品</option>
                    <option value="高风险娱乐/夜总会">高风险娱乐/夜总会（触发禁用拦截）</option>
                    <option value="珠宝奢侈品">珠宝奢侈品（触发禁用拦截）</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">消费金额 (元)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={simAmount}
                    onChange={(e) => setSimAmount(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">费用分类</label>
                  <select
                    value={simCategoryId}
                    onChange={(e) => setSimCategoryId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    {state.categories
                      .filter((c) => c.status === 'active')
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">消费城市</label>
                  <input
                    value={simCity}
                    onChange={(e) => setSimCity(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  关联业务事件（留空则由匹配引擎自动评估四态匹配）
                </label>
                <select
                  value={simEventId}
                  onChange={(e) => setSimEventId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="">自动匹配（体验自动匹配 / AI 建议 / 无法匹配队列）</option>
                  {state.businessEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.code} · {ev.title}（{ev.destinationCity}）
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={simHasInvoice}
                  onChange={(e) => setSimHasInvoice(e.target.checked)}
                  className="rounded border-slate-300"
                />
                商户同步直传数电发票（取消勾选可演示“待补传电子发票”闭环）
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setSimModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  确认模拟刷卡
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 人工指定业务事件弹窗 */}
      {matchingTxn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                关联企业卡交易至业务事件：{matchingTxn.code}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {matchingTxn.merchant} · {formatMoney(matchingTxn.amount)}
              </p>
            </div>
            <div className="space-y-3.5 px-5 py-4 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-700">归属业务事件</label>
                <select
                  value={matchEventId}
                  onChange={(e) => setMatchEventId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  {state.businessEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.code} · {ev.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">费用分类</label>
                <select
                  value={matchCategoryId}
                  onChange={(e) => setMatchCategoryId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  {state.categories
                    .filter((c) => c.status === 'active')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">业务消费说明</label>
                <textarea
                  rows={2}
                  value={matchNote}
                  onChange={(e) => setMatchNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  onClick={() => setMatchingTxn(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    if (!matchEventId) return;
                    confirmOrMatchCardTransaction(
                      matchingTxn.id,
                      matchEventId,
                      matchNote,
                      matchCategoryId
                    );
                    setMatchingTxn(null);
                  }}
                  className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  确认关联
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 企业卡例外审批弹窗 */}
      {exceptionTxn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                提交企业卡风控例外审批：{exceptionTxn.code}
              </h3>
              <p className="mt-0.5 text-xs text-rose-600">{exceptionTxn.conflictDetail}</p>
            </div>
            <div className="space-y-3 px-5 py-4 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-700">例外业务说明</label>
                <textarea
                  rows={3}
                  value={exceptionReason}
                  onChange={(e) => setExceptionReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  onClick={() => setExceptionTxn(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    submitCardExceptionApproval(exceptionTxn.id, exceptionReason);
                    setExceptionTxn(null);
                  }}
                  className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                >
                  路由至管理者审批
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* 企业卡全额 / 部分退款弹窗 */}
      {refundTxn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                企业卡消费全额 / 部分退款：{refundTxn.code}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                原交易 {refundTxn.merchant}（原额 {formatMoney(refundTxn.amount)}，可退{' '}
                {formatMoney(Math.max(0, refundTxn.amount - (refundTxn.refundedAmount || 0)))}）；原交易不可篡改，系统追加独立负数退款流水。
              </p>
            </div>
            <div className="space-y-3 px-5 py-4 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-700">本次退款金额 (CNY)</label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={refundAmountInput}
                    onChange={(e) => setRefundAmountInput(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setRefundAmountInput(
                        String(
                          Number(
                            (
                              Math.max(0, refundTxn.amount - (refundTxn.refundedAmount || 0)) * 0.5
                            ).toFixed(2)
                          )
                        )
                      )
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    退 50%
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">退款原因说明</label>
                <textarea
                  rows={2}
                  value={refundReasonInput}
                  onChange={(e) => setRefundReasonInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  onClick={() => setRefundTxn(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    const amt = Number(refundAmountInput);
                    if (!amt || amt <= 0) return;
                    const created = refundCorporateCardTransaction(refundTxn.id, amt, refundReasonInput);
                    if (created) setRefundTxn(null);
                  }}
                  className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                >
                  确认登记退款并冲回
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
