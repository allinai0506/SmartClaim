import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FileText,
  Loader2,
  Receipt,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { getGovernanceProfile } from '../../data/governanceModes';
import {
  POLICY_QA_SUGGESTIONS,
  PolicyQaReply,
  mapReimbursementToConsumerProgress,
} from '../../engines/employeeClaimEngine';
import { askPolicyQuestionWithFallback } from '../../services/aiClient';
import { usePlatform } from '../../store/PlatformContext';

// ==================== 员工导航 3：我的费用 ====================
export const EmployeeMyExpensesPage: React.FC = () => {
  const {
    state,
    startGuidedClaim,
    attachMatchedSimulatedInvoice,
    attachInvoiceToCardTransaction,
  } = usePlatform();

  const [tab, setTab] = useState<'reimbursements' | 'spend' | 'vouchers'>('reimbursements');

  const currentEmployee = useMemo(
    () =>
      state.employees.find((e) => e.id === state.currentUserId) ||
      state.employees.find((e) => e.role === 'employee') ||
      state.employees[0],
    [state.employees, state.currentUserId]
  );

  const myReimbursements = useMemo(
    () =>
      state.reimbursements
        .filter((r) => r.applicantId === currentEmployee.id)
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
    [state.reimbursements, currentEmployee.id]
  );

  const myTransactions = useMemo(
    () =>
      state.transactions
        .filter((t) => t.employeeId === currentEmployee.id)
        .sort((a, b) => b.transactedAt.localeCompare(a.transactedAt)),
    [state.transactions, currentEmployee.id]
  );

  const myInvoices = useMemo(
    () => state.invoices.filter((iv) => iv.ownerId === currentEmployee.id),
    [state.invoices, currentEmployee.id]
  );

  return (
    <div className="mx-auto max-w-[1120px] space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">我的费用</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            查看您提交的报销单、消费记录和已上传的电子发票
          </p>
        </div>
        <button
          type="button"
          onClick={() => startGuidedClaim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-teal-800"
        >
          我要报销
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* 极简三标签切换 */}
      <div className="flex items-center gap-1 border-b border-slate-200/80">
        {[
          { id: 'reimbursements' as const, label: `报销记录 (${myReimbursements.length})` },
          { id: 'spend' as const, label: `消费记录 (${myTransactions.length})` },
          { id: 'vouchers' as const, label: `电子发票 (${myInvoices.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              tab === t.id
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'reimbursements' && (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-xs">
          {myReimbursements.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              您还没有报销记录，点击右上角“我要报销”即可开始。
            </div>
          ) : (
            myReimbursements.map((r) => {
              const info = mapReimbursementToConsumerProgress(r.status, state, r.id);
              const toneColor =
                info.tone === 'emerald'
                  ? 'text-emerald-700'
                  : info.tone === 'blue'
                  ? 'text-blue-700'
                  : info.tone === 'amber'
                  ? 'text-amber-700'
                  : info.tone === 'rose'
                  ? 'text-rose-700'
                  : 'text-slate-600';
              return (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-medium text-slate-900">{r.title}</span>
                      <span className={`text-xs font-medium ${toneColor}`}>{info.stage}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      单号 {r.code} · 当前处理人：{info.handlerName} · {info.stayReason}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-semibold text-slate-900 tabular-nums">
                      ¥{r.totalAmount.toLocaleString()}
                    </div>
                    {r.advanceOffsetAmount > 0 && (
                      <div className="text-[11px] text-blue-700 tabular-nums">
                        冲借款 ¥{r.advanceOffsetAmount.toLocaleString()} · 实付 ¥{r.netPayableAmount.toLocaleString()}
                      </div>
                    )}
                    <div className="text-xs text-slate-400 tabular-nums">
                      {r.submittedAt.slice(0, 10)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'spend' && (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-xs">
          {myTransactions.map((t) => {
            const isCorpCard =
              t.spendMode === 'corporate_card' ||
              t.source === 'corporate_card' ||
              t.source === 'virtual_card' ||
              t.source === 'corporate_account';
            const linkedItem = state.expenseItems.find((i) => i.transactionId === t.id);
            const canReimbursePersonal = !isCorpCard && t.matchStatus === 'unmatched';
            const needsCardReceipt =
              isCorpCard &&
              !t.isVoided &&
              (t.requiresInvoiceUpload || (t.cardSettlementStatus === 'pending_supplement' && !t.invoiceId));
            const needsItemInvoice =
              !isCorpCard && linkedItem && !linkedItem.invoiceId && !linkedItem.reimbursementId;

            return (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    {isCorpCard ? (
                      <CreditCard className="h-4 w-4" />
                    ) : (
                      <Receipt className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-900">{t.merchant}</span>
                      <span className="text-xs text-slate-500">
                        {isCorpCard ? '公司卡支付（无需个人报销）' : '个人垫付'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {t.transactedAt.slice(0, 10)} · {t.city}
                      {t.isVoided
                        ? ' · 已撤销'
                        : t.transactionKind === 'refund' || t.transactionKind === 'partial_refund'
                        ? ' · 商户退款记录'
                        : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-slate-900 tabular-nums">
                    ¥{t.amount.toLocaleString()}
                  </span>
                  {canReimbursePersonal && (
                    <button
                      type="button"
                      onClick={() => startGuidedClaim({ transactionId: t.id })}
                      className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                    >
                      发起报销
                    </button>
                  )}
                  {needsCardReceipt && (
                    <button
                      type="button"
                      onClick={() => attachInvoiceToCardTransaction(t.id)}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                    >
                      补传发票
                    </button>
                  )}
                  {needsItemInvoice && linkedItem && (
                    <button
                      type="button"
                      onClick={() => attachMatchedSimulatedInvoice(linkedItem.id)}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                    >
                      补传发票
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'vouchers' && (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-xs">
          {myInvoices.map((iv) => (
            <div
              key={iv.id}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900">{iv.sellerName}</div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {iv.typeLabel} · 票号 {iv.invoiceNumber} · 开票日期 {iv.issueDate}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-semibold text-slate-900 tabular-nums">
                  ¥{iv.totalAmount.toLocaleString()}
                </div>
                <div className="text-xs text-emerald-700">
                  {iv.verificationStatus === 'verified'
                    ? '已核验有效'
                    : iv.verificationStatus === 'duplicate'
                    ? '重复发票'
                    : '待核验'}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ==================== 员工导航 4：我的消息 ====================
export const EmployeeMessagesPage: React.FC = () => {
  const { state, markNotificationRead, setActivePage } = usePlatform();

  const currentEmployee = useMemo(
    () =>
      state.employees.find((e) => e.id === state.currentUserId) ||
      state.employees.find((e) => e.role === 'employee') ||
      state.employees[0],
    [state.employees, state.currentUserId]
  );

  const employeeMessages = useMemo(
    () =>
      state.notifications.filter(
        (n) => !n.targetRole || n.targetRole === 'employee'
      ),
    [state.notifications]
  );

  const myEscalations = useMemo(
    () => (state.ruleEscalations || []).filter((t) => t.employeeId === currentEmployee.id),
    [state.ruleEscalations, currentEmployee.id]
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-10">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">我的消息</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          审批进展、打款通知、补传材料提醒与财务规则答复都会汇总在这里
        </p>
      </div>

      {myEscalations.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-slate-800">财务规则确认进展</h2>
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
            {myEscalations.map((t) => (
              <div key={t.id} className="px-5 py-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-900">
                    {t.title}（¥{t.amount.toLocaleString()}）
                  </span>
                  <span className="text-xs font-medium text-indigo-700">
                    {t.status === 'pending_rule_owner'
                      ? `等待 ${t.ruleOwnerName} 确认`
                      : t.status === 'resolved_allow'
                      ? '已确认可报销'
                      : '已确认不可报销'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  单号 {t.code} · 提交于 {t.createdAt}
                </p>
                {t.ownerReply && (
                  <p className="mt-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                    {t.ruleOwnerName}答复：{t.ownerReply}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-slate-800">全部通知</h2>
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {employeeMessages.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">暂无新消息</div>
          ) : (
            employeeMessages.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-4 px-5 py-4 ${
                  !n.read ? 'bg-blue-50/30' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    {n.read ? (
                      <CheckCircle2 className="h-4 w-4 text-slate-400" />
                    ) : (
                      <Bell className="h-4 w-4 text-blue-600" />
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-medium text-slate-900">{n.title}</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{n.description}</p>
                    <div className="mt-1 text-[11px] text-slate-400">{n.createdAt}</div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => markNotificationRead(n.id)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
                    >
                      标为已读
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      markNotificationRead(n.id);
                      setActivePage('emp-home');
                    }}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50"
                  >
                    查看
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};

// ==================== 辅助入口：AI 公司制度问答（基于真实生效制度，绝不编造规则） ====================
export const EmployeePolicyHelpPage: React.FC = () => {
  const { state, startGuidedClaim, escalateUncoveredExpenseToRuleOwner } = usePlatform();

  const currentEmployee = useMemo(
    () =>
      state.employees.find((e) => e.id === state.currentUserId) ||
      state.employees.find((e) => e.role === 'employee') ||
      state.employees[0],
    [state.employees, state.currentUserId]
  );

  const currentLegalEntity = useMemo(
    () => state.organizations.find((o) => o.id === currentEmployee.legalEntityId),
    [state.organizations, currentEmployee.legalEntityId]
  );

  const [questionInput, setQuestionInput] = useState('');
  const [qaHistory, setQaHistory] = useState<PolicyQaReply[]>([]);
  const [isAskingQa, setIsAskingQa] = useState(false);
  const [escalatedReplyIds, setEscalatedReplyIds] = useState<Record<string, string>>({});
  const [showAllPolicies, setShowAllPolicies] = useState(false);

  const activePolicies = useMemo(() => {
    const q = questionInput.trim().toLowerCase();
    return state.policies
      .filter(
        (p) =>
          p.status === 'active' &&
          ![
            'corporate_card_rule',
            'card_single_limit',
            'card_period_limit',
            'supplier_payment_rule',
            'contract_payment_rule',
            'saas_renewal_rule',
          ].includes(p.policyType)
      )
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q)
      );
  }, [state.policies, questionInput]);

  const handleAsk = async (customQuestion?: string) => {
    const text = (customQuestion !== undefined ? customQuestion : questionInput).trim();
    if (!text || isAskingQa) return;
    setIsAskingQa(true);
    try {
      const reply = await askPolicyQuestionWithFallback(text, state, currentEmployee);
      setQaHistory((prev) => [reply, ...prev]);
      setQuestionInput('');
    } finally {
      setIsAskingQa(false);
    }
  };

  const handleEscalateFromQa = (reply: PolicyQaReply) => {
    if (!reply.escalationDraft || !reply.escalationExplanation) return;
    const ticket = escalateUncoveredExpenseToRuleOwner(
      reply.escalationDraft,
      reply.escalationExplanation
    );
    setEscalatedReplyIds((prev) => ({ ...prev, [reply.id]: ticket.code }));
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">AI 制度问答</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            直接用日常语言提问，系统按您的职级（{currentEmployee.jobLevel}）、所属主体（
            {currentLegalEntity?.name || state.enterpriseName}）及当前企业模式（
            {getGovernanceProfile(state.enterpriseGovernanceMode).shortLabel}）实时查真实生效制度作答。
          </p>
        </div>
        <button
          type="button"
          onClick={() => startGuidedClaim()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:border-teal-300 hover:bg-teal-50/60 hover:text-teal-800 whitespace-nowrap"
        >
          直接去报销
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* AI 制度问答输入区 */}
      <div className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-3.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="flex items-center gap-2.5"
        >
          <div className="relative flex-1">
            <Sparkles className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-600" />
            <input
              type="text"
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              placeholder="直接问我，例如：我去北京出差住酒店850元能报吗？或：请客户吃饭标准是多少？"
              className="w-full rounded-lg border border-slate-200/90 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/12"
            />
          </div>
          <button
            type="submit"
            disabled={!questionInput.trim() || isAskingQa}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isAskingQa ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {isAskingQa ? '检索中…' : '提问'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">大家常问：</span>
          {POLICY_QA_SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={isAskingQa}
              onClick={() => void handleAsk(s)}
              className="rounded-lg border border-slate-200/90 bg-slate-50/80 px-2.5 py-1 text-left text-xs text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50/70 hover:text-teal-800 disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* AI 问答对话结果区 */}
      {qaHistory.length > 0 && (
        <div className="space-y-4">
          {qaHistory.map((item) => {
            const toneText =
              item.tone === 'emerald'
                ? 'text-emerald-700'
                : item.tone === 'amber'
                ? 'text-amber-700'
                : item.tone === 'rose'
                ? 'text-rose-700'
                : item.tone === 'indigo'
                ? 'text-indigo-700'
                : 'text-blue-700';

            const escalatedCode = escalatedReplyIds[item.id];

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                {/* 员工问题 */}
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="text-sm font-medium text-slate-900">“{item.question}”</div>
                  <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                    {item.createdAt}
                  </span>
                </div>

                {/* AI 结论与解释 */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-semibold">
                      <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                      <span className={toneText}>{item.badgeLabel}</span>
                    </div>
                    {item.aiSource && (
                      <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.aiSource === 'live_llm' ? 'bg-teal-600' : 'bg-slate-400'
                          }`}
                        />
                        <span>
                          {item.aiSource === 'live_llm' ? '实时模型模式' : '本地规则兜底模式'}
                        </span>
                        {item.aiNotice && (
                          <span className="hidden sm:inline text-slate-400">· {item.aiNotice}</span>
                        )}
                      </div>
                    )}
                  </div>
                  <h2 className="text-base font-semibold text-slate-900">{item.headline}</h2>
                  {item.answerParagraphs.map((para, idx) => (
                    <p key={idx} className="text-sm leading-relaxed text-slate-600">
                      {para}
                    </p>
                  ))}
                </div>

                {/* 关键标准速览 */}
                {item.keyStandards.length > 0 && (
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2">
                    {item.keyStandards.map((kv) => (
                      <div key={kv.label}>
                        <div className="text-[11px] text-slate-500">{kv.label}</div>
                        <div className="mt-0.5 text-xs font-semibold text-slate-900 tabular-nums">
                          {kv.value}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* 依据的真实制度条款与版本 */}
                {item.citations.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-500">
                      依据的公司生效制度来源与版本（非编造）
                    </div>
                    <div className="space-y-1.5">
                      {item.citations.map((c) => (
                        <div
                          key={`${c.policyId}-${c.policyCode}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-slate-800">《{c.policyName}》</span>
                          <span className="text-slate-500">
                            版本 {c.version} · {c.policyCode} · 生效日 {c.effectiveDate}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 情境直达行动按钮 */}
                {(item.canJumpToClaim || item.needsRuleOwnerEscalation) && (
                  <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3">
                    {item.canJumpToClaim && (
                      <button
                        type="button"
                        onClick={() => startGuidedClaim({ text: item.suggestedClaimText })}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-teal-800"
                      >
                        按此情况直接发起报销
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {item.needsRuleOwnerEscalation &&
                      (escalatedCode ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          已转交 {item.ruleOwnerName} 确认（单号 {escalatedCode}），答复后会通知您
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleEscalateFromQa(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                        >
                          <Send className="h-3.5 w-3.5" />
                          转交财务规则负责人（{item.ruleOwnerName}）确认
                        </button>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 可折叠的原始生效制度条款清单（作为透明度背书） */}
      <div className="rounded-2xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setShowAllPolicies((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-slate-800 hover:bg-slate-50 rounded-2xl"
        >
          <span className="inline-flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-slate-500" />
            查看全部生效制度原文（{activePolicies.length} 条）
          </span>
          {showAllPolicies ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {showAllPolicies && (
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {activePolicies.map((p) => (
              <div key={p.id} className="px-5 py-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{p.name}</span>
                  <span className="text-xs text-slate-500">
                    版本 {p.version} · {p.code} · 生效日 {p.effectiveDate}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{p.description}</p>
                {p.limitAmount !== undefined && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    公司标准上限：¥{p.limitAmount.toLocaleString()}/{p.limitUnit || '单'}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

