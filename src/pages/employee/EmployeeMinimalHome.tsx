import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Mic,
  Paperclip,
  Receipt,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { getGovernanceProfile } from '../../data/governanceModes';
import {
  GUIDED_DEMO_SCENARIOS,
  mapReimbursementToConsumerProgress,
} from '../../engines/employeeClaimEngine';
import { usePlatform } from '../../store/PlatformContext';
import { Reimbursement, RuleEscalationTicket } from '../../types/domain';

const PROGRESS_STEPS = ['已提交', '审批中', '财务处理中', '待付款', '已完成'];

export const EmployeeMinimalHome: React.FC = () => {
  const {
    state,
    startGuidedClaim,
    setActivePage,
    attachMatchedSimulatedInvoice,
    attachInvoiceToCardTransaction,
  } = usePlatform();

  const [quickText, setQuickText] = useState('');
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedReimbId, setSelectedReimbId] = useState<string | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [showAllActions, setShowAllActions] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currentEmployee = useMemo(
    () =>
      state.employees.find((e) => e.id === state.currentUserId) ||
      state.employees.find((e) => e.role === 'employee') ||
      state.employees[0],
    [state.employees, state.currentUserId]
  );

  // 区域二：我需要处理（仅展示真正需要员工本人采取行动的事项；已在审批/财务流程中的单据不出现在这里）
  const employeeActionItems = useMemo(() => {
    const actions: {
      id: string;
      kind: 'missing_invoice' | 'need_info' | 'unmatched_personal' | 'card_receipt';
      title: string;
      subtitle: string;
      amount: number;
      date: string;
      buttonLabel: string;
      refId: string;
    }[] = [];

    // 1. 被财务/审批人退回需要员工补充材料的报销单
    state.reimbursements
      .filter(
        (r) =>
          r.applicantId === currentEmployee.id &&
          (r.status === 'need_info' || r.status === 'draft')
      )
      .forEach((r) => {
        actions.push({
          id: `act-rbm-${r.id}`,
          kind: 'need_info',
          title: r.title,
          subtitle:
            r.status === 'need_info'
              ? '财务需要您补充材料或说明后继续审核'
              : '有一笔尚未提交的报销草稿，确认后即可发出',
          amount: r.totalAmount,
          date: r.submittedAt.slice(0, 10),
          buttonLabel: r.status === 'need_info' ? '去补充材料' : '继续完成',
          refId: r.id,
        });
      });

    // 2. 尚未提交的个人待报销明细中缺少发票的记录
    state.expenseItems
      .filter(
        (item) =>
          item.employeeId === currentEmployee.id &&
          item.spendMode !== 'corporate_card' &&
          !item.reimbursementId &&
          item.status !== 'reimbursed' &&
          !item.invoiceId
      )
      .slice(0, 3)
      .forEach((item) => {
        actions.push({
          id: `act-item-${item.id}`,
          kind: 'missing_invoice',
          title: `${item.merchant}（缺少电子发票）`,
          subtitle: '补传电子发票后即可提交报销',
          amount: item.amount,
          date: item.incurredDate,
          buttonLabel: '补传发票',
          refId: item.id,
        });
      });

    // 3. 待确认的个人垫付未匹配消费记录（排除公司卡，避免误导员工走个人报销）
    state.transactions
      .filter(
        (t) =>
          t.employeeId === currentEmployee.id &&
          t.spendMode !== 'corporate_card' &&
          t.source !== 'corporate_card' &&
          t.source !== 'virtual_card' &&
          t.source !== 'corporate_account' &&
          t.matchStatus === 'unmatched'
      )
      .slice(0, 3)
      .forEach((t) => {
        actions.push({
          id: `act-txn-${t.id}`,
          kind: 'unmatched_personal',
          title: `待确认消费：${t.merchant}`,
          subtitle: '确认是否为因公垫付费用，确认后一键发起报销',
          amount: t.amount,
          date: t.transactedAt.slice(0, 10),
          buttonLabel: '去确认报销',
          refId: t.id,
        });
      });

    // 4. 公司卡已支付但缺票据的记录（明确标注无需个人报销，只需补发票）
    state.transactions
      .filter(
        (t) =>
          t.employeeId === currentEmployee.id &&
          (t.spendMode === 'corporate_card' || t.source === 'corporate_card' || t.source === 'virtual_card') &&
          !t.isVoided &&
          t.transactionKind !== 'refund' &&
          t.transactionKind !== 'partial_refund' &&
          (t.requiresInvoiceUpload || (t.cardSettlementStatus === 'pending_supplement' && !t.invoiceId))
      )
      .slice(0, 2)
      .forEach((t) => {
        actions.push({
          id: `act-card-${t.id}`,
          kind: 'card_receipt',
          title: `公司卡消费缺发票：${t.merchant}`,
          subtitle: '公司卡已直接付款，无需个人报销，只需补传发票归档',
          amount: t.amount,
          date: t.transactedAt.slice(0, 10),
          buttonLabel: '补传发票',
          refId: t.id,
        });
      });

    return actions;
  }, [state.reimbursements, state.expenseItems, state.transactions, currentEmployee.id]);

  // 区域三：我的报销进度（已提交/审批中/财务处理中/待付款/已完成 + Path E 规则确认中）
  const myReimbursements = useMemo(
    () =>
      state.reimbursements
        .filter((r) => r.applicantId === currentEmployee.id && r.status !== 'draft')
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
    [state.reimbursements, currentEmployee.id]
  );

  const myEscalations = useMemo(
    () =>
      (state.ruleEscalations || []).filter((t) => t.employeeId === currentEmployee.id),
    [state.ruleEscalations, currentEmployee.id]
  );

  const selectedReimb: Reimbursement | undefined = useMemo(
    () => myReimbursements.find((r) => r.id === selectedReimbId),
    [myReimbursements, selectedReimbId]
  );

  const selectedTicket: RuleEscalationTicket | undefined = useMemo(
    () => myEscalations.find((t) => t.id === selectedTicketId),
    [myEscalations, selectedTicketId]
  );

  // V1.4 按需浮现的个人轻提示（仅当存在未核销借款 / 已批待报销事前申请 / 国企强控预算余量时显示）
  const govProfile = getGovernanceProfile(state.enterpriseGovernanceMode);
  const openAdvanceTotal = useMemo(
    () =>
      state.employeeAdvances
        .filter(
          (a) =>
            a.employeeId === currentEmployee.id &&
            a.remainingAmount > 0 &&
            a.status !== 'settled'
        )
        .reduce((sum, a) => sum + a.remainingAmount, 0),
    [state.employeeAdvances, currentEmployee.id]
  );

  const approvedPendingRequests = useMemo(
    () =>
      state.expenseRequests.filter(
        (r) => r.applicantId === currentEmployee.id && r.status === 'approved'
      ),
    [state.expenseRequests, currentEmployee.id]
  );

  const deptBudget = useMemo(
    () =>
      state.budgets.find(
        (b) => b.dimension === 'department' && b.departmentId === currentEmployee.departmentId
      ) ||
      state.budgets.find(
        (b) => b.dimension === 'legal_entity' && b.legalEntityId === currentEmployee.legalEntityId
      ),
    [state.budgets, currentEmployee.departmentId, currentEmployee.legalEntityId]
  );
  const deptAvailableBudget = deptBudget
    ? Math.max(0, deptBudget.totalAmount - deptBudget.reservedAmount - deptBudget.usedAmount)
    : null;

  const hasContextStrip =
    openAdvanceTotal > 0 ||
    approvedPendingRequests.length > 0 ||
    (govProfile.showAvailableBudgetToEmployee && deptAvailableBudget !== null);

  const handleStartWithText = () => {
    startGuidedClaim({ text: quickText.trim() || undefined });
  };

  const handleSimulatedVoice = () => {
    setIsVoiceListening(true);
    window.setTimeout(() => {
      const sample = '上周我去北京拜访客户，自己垫付了180元打车费，已经取得发票，现在想报销。';
      setQuickText(sample);
      setIsVoiceListening(false);
    }, 650);
  };

  const handleFileChosen = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const first = files[0];
    startGuidedClaim({
      text: quickText.trim() || `已上传凭证「${first.name}」，请帮我识别并检查是否可以报销`,
      fileName: first.name,
    });
  };

  const handleActionClick = (item: (typeof employeeActionItems)[number]) => {
    if (item.kind === 'missing_invoice') {
      attachMatchedSimulatedInvoice(item.refId);
    } else if (item.kind === 'card_receipt') {
      attachInvoiceToCardTransaction(item.refId);
    } else if (item.kind === 'unmatched_personal') {
      startGuidedClaim({ transactionId: item.refId });
    } else {
      setActivePage('emp-expenses');
    }
  };

  const visibleActionItems = showAllActions
    ? employeeActionItems
    : employeeActionItems.slice(0, 3);

  return (
    <div className="mx-auto max-w-[1060px] pt-2 pb-12">
      {/* 上半部：纯白画布上的极简报销主入口（去外盒、去重复菜单、单焦点） */}
      <section
        aria-label="我要报销"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFileChosen(e.dataTransfer.files);
        }}
        className={`transition-colors ${isDragging ? 'rounded-2xl bg-teal-50/40 p-2 -m-2' : ''}`}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <h1 className="text-[22px] font-semibold tracking-tight text-slate-900">
              你好，{currentEmployee.name}
            </h1>
            <span className="text-sm text-slate-400">发起报销</span>
          </div>
          <button
            type="button"
            onClick={() => startGuidedClaim()}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition hover:text-teal-700 whitespace-nowrap"
          >
            打开空白向导
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 唯一的柔和底色输入主焦区（在纯白页面上自然突出，无外盒套内盒） */}
        <div className="mt-4 rounded-2xl bg-[#F6F8F8] p-4 ring-1 ring-inset ring-slate-200/85 focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-600/75 transition">
          <textarea
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            rows={2}
            placeholder="拖入发票、说一句话，或描述发生了什么费用（例：北京拜访客户打车 180 元，已有发票）"
            className="w-full resize-none bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none leading-relaxed"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
            <div className="flex flex-wrap items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.xml,.ofd"
                className="hidden"
                onChange={(e) => handleFileChosen(e.target.files)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-200/60 hover:text-slate-900"
              >
                <Upload className="h-3.5 w-3.5 text-slate-500" />
                上传发票
              </button>
              <button
                type="button"
                onClick={handleSimulatedVoice}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  isVoiceListening
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                }`}
              >
                <Mic className="h-3.5 w-3.5 text-slate-500" />
                {isVoiceListening ? '正在聆听…' : '语音描述'}
              </button>
              <button
                type="button"
                onClick={() => startGuidedClaim({ text: '' })}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-200/60 hover:text-slate-900"
              >
                <Receipt className="h-3.5 w-3.5 text-slate-500" />
                导入消费
              </button>
            </div>

            <button
              type="button"
              onClick={handleStartWithText}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-teal-800 whitespace-nowrap"
            >
              帮我检查并报销
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 轻量示例快捷项（无框） */}
        <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-1 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1 text-slate-500 mr-1">
            <Sparkles className="h-3.5 w-3.5 text-teal-600" />
            试试：
          </span>
          {GUIDED_DEMO_SCENARIOS.slice(0, 3).map((preset, idx) => (
            <React.Fragment key={preset.id}>
              {idx > 0 && <span className="text-slate-300 select-none">·</span>}
              <button
                type="button"
                onClick={() => startGuidedClaim({ presetId: preset.id })}
                className="rounded-md px-1.5 py-0.5 text-xs text-slate-600 transition hover:bg-teal-50 hover:text-teal-800"
              >
                {preset.id === 'A'
                  ? '打车 180 元（正常）'
                  : preset.id === 'B'
                  ? '耗材 420 元（暂无票）'
                  : '北京酒店 850 元（超标）'}
              </button>
            </React.Fragment>
          ))}
        </div>

        {/* 个人快捷前置行（纯白画布细线排布，无独立外框与灰底缝隙） */}
        {hasContextStrip && (
          <div
            aria-label="与本次报销相关的个人提醒"
            className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-2.5 border-t border-slate-100 pt-4 text-xs"
          >
            {openAdvanceTotal > 0 && (
              <div className="flex items-center gap-3">
                <span className="text-slate-500">未核销借款</span>
                <span className="text-sm font-semibold text-slate-900 font-mono tabular-nums">
                  ¥{openAdvanceTotal.toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() => startGuidedClaim({ enableAdvanceOffset: true })}
                  className="font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
                >
                  一键冲销 →
                </button>
              </div>
            )}

            {openAdvanceTotal > 0 && approvedPendingRequests.length > 0 && (
              <span className="hidden sm:block h-3.5 w-px bg-slate-200" aria-hidden="true" />
            )}

            {approvedPendingRequests.length > 0 && (
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-slate-500 shrink-0">
                  已批申请 ({approvedPendingRequests.length})
                </span>
                <span className="truncate font-medium text-slate-800 max-w-[280px]">
                  {approvedPendingRequests[0].title}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    startGuidedClaim({ expenseRequestId: approvedPendingRequests[0].id })
                  }
                  className="shrink-0 font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
                >
                  按此报销 →
                </button>
              </div>
            )}

            {govProfile.showAvailableBudgetToEmployee && deptAvailableBudget !== null && (
              <>
                <span className="hidden sm:block h-3.5 w-px bg-slate-200" aria-hidden="true" />
                <div className="flex items-center gap-2.5">
                  <span className="text-slate-500">
                    部门预算余量 ({govProfile.shortLabel})
                  </span>
                  <span className="text-sm font-semibold text-slate-900 font-mono tabular-nums">
                    ¥{deptAvailableBudget.toLocaleString()}
                  </span>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* 纯白画布通栏细线分隔（无灰沟、无圆角盒子碰撞） */}
      <hr className="my-8 border-slate-200/80" />

      {/* 下半部：纯白画布左右对称双栏（无卡片外框，极简线条排布） */}
      <section aria-label="我的报销进度与待处理事项">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-0 lg:divide-x lg:divide-slate-200/75">
          {/* 左栏：我的报销进度 */}
          <div className="lg:pr-8 min-w-0">
            <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-[15px] font-semibold text-slate-900">我的报销进度</h2>
                <span className="text-xs text-slate-400 tabular-nums">
                  {myReimbursements.length + myEscalations.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePage('emp-expenses')}
                className="shrink-0 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                查看全部
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {/* Path E 规则确认工单优先置顶显示 */}
              {myEscalations.map((ticket) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => {
                    setSelectedReimbId(null);
                    setSelectedTicketId(ticket.id);
                  }}
                  className="flex w-[calc(100%+1.5rem)] items-center justify-between gap-3 py-4 -mx-3 px-3 rounded-xl text-left transition hover:bg-[#F7F9F9]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-slate-900">
                        {ticket.title}
                      </span>
                      <span className="shrink-0 text-xs font-medium text-indigo-700">
                        {ticket.status === 'pending_rule_owner'
                          ? '规则确认中'
                          : ticket.status === 'resolved_allow'
                          ? '财务已确认可报'
                          : '财务已确认不可报'}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {ticket.ruleOwnerName} · {ticket.createdAt}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 font-mono tabular-nums">
                      ¥{ticket.amount.toLocaleString()}
                    </span>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </div>
                </button>
              ))}

              {myReimbursements.length === 0 && myEscalations.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  暂无进行中的报销记录
                </div>
              ) : (
                myReimbursements.slice(0, 4).map((r) => {
                  const info = mapReimbursementToConsumerProgress(r.status, state, r.id);
                  const toneClass =
                    info.tone === 'emerald'
                      ? 'text-emerald-700'
                      : info.tone === 'blue'
                      ? 'text-teal-700'
                      : info.tone === 'amber'
                      ? 'text-amber-700'
                      : info.tone === 'rose'
                      ? 'text-rose-700'
                      : 'text-slate-600';

                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setSelectedTicketId(null);
                        setSelectedReimbId(r.id);
                      }}
                      className="flex w-[calc(100%+1.5rem)] items-center justify-between gap-3 py-4 -mx-3 px-3 rounded-xl text-left transition hover:bg-[#F7F9F9]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-slate-900">
                            {r.title}
                          </span>
                          <span className={`shrink-0 text-xs font-medium ${toneClass}`}>
                            {info.stage}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500">
                          {info.handlerName} · {info.stayReason}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <div className="text-right">
                          <div className="text-sm font-semibold text-slate-900 font-mono tabular-nums">
                            ¥{r.totalAmount.toLocaleString()}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                            {r.submittedAt.slice(0, 10)}
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* 右栏：我需要处理（默认展示前 3 项，超出可原地展开） */}
          <div className="lg:pl-8 min-w-0">
            <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
              <h2 className="text-[15px] font-semibold text-slate-900">我需要处理</h2>
              {employeeActionItems.length > 0 ? (
                <span className="shrink-0 text-xs font-medium text-amber-700 tabular-nums whitespace-nowrap">
                  {employeeActionItems.length} 项待处理
                </span>
              ) : (
                <span className="shrink-0 text-xs text-emerald-700">已清零</span>
              )}
            </div>

            {employeeActionItems.length === 0 ? (
              <div className="flex items-center justify-center gap-2.5 py-10 text-sm text-slate-500">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>目前没有需要您处理的事项</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleActionItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-4 -mx-3 px-3 rounded-xl transition hover:bg-[#F7F9F9]"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                        {item.kind === 'missing_invoice' || item.kind === 'card_receipt' ? (
                          <Paperclip className="h-4 w-4" />
                        ) : (
                          <AlertCircle className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900">
                          {item.title}
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500">
                          <span className="font-mono tabular-nums text-slate-700 font-medium">
                            ¥{item.amount.toLocaleString()}
                          </span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="font-mono tabular-nums text-slate-400">{item.date}</span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span>{item.subtitle}</span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleActionClick(item)}
                      className="shrink-0 rounded-lg bg-slate-100/90 px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-teal-50 hover:text-teal-800 whitespace-nowrap"
                    >
                      {item.buttonLabel}
                    </button>
                  </div>
                ))}

                {employeeActionItems.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setShowAllActions((v) => !v)}
                    className="w-full pt-3 pb-1 text-center text-xs font-medium text-slate-500 hover:text-teal-700 transition-colors"
                  >
                    {showAllActions
                      ? '收起部分待办'
                      : `展开其余 ${employeeActionItems.length - 3} 项待处理`}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 进度详情抽屉：展示当前处理人、停留原因、下一步（无专业财务术语） */}
      {selectedReimb && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">报销进度详情</h3>
                <p className="text-xs text-slate-500">{selectedReimb.code}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReimbId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="关闭"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(() => {
              const info = mapReimbursementToConsumerProgress(
                selectedReimb.status,
                state,
                selectedReimb.id
              );
              const items = state.expenseItems.filter((i) =>
                selectedReimb.expenseItemIds.includes(i.id)
              );
              return (
                <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
                  <div>
                    <div className="text-xs text-slate-500">报销总额</div>
                    <div className="mt-1 text-3xl font-semibold text-slate-900 tabular-nums">
                      ¥{selectedReimb.totalAmount.toLocaleString()}
                    </div>
                    <div className="mt-1 text-sm text-slate-700">{selectedReimb.title}</div>
                  </div>

                  {/* 极简 5 节点进度条 */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>当前状态：{info.stage}</span>
                      <span className="text-slate-500">
                        {selectedReimb.expectedPayDate}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-5 gap-1.5">
                      {PROGRESS_STEPS.map((label, idx) => {
                        const active = idx <= info.stepIndex && info.tone !== 'rose';
                        return (
                          <div key={label} className="space-y-1.5">
                            <div
                              className={`h-1.5 rounded-full ${
                                active ? 'bg-teal-600' : 'bg-slate-200'
                              }`}
                            />
                            <div
                              className={`text-[11px] ${
                                active ? 'font-medium text-slate-800' : 'text-slate-400'
                              }`}
                            >
                              {label}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 当前处理人、停留原因、下一步 */}
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm">
                    <div className="flex items-start gap-2.5">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                      <div>
                        <div className="text-xs text-slate-500">当前处理人</div>
                        <div className="font-medium text-slate-900">
                          {info.handlerName}（{info.handlerRole}）
                        </div>
                      </div>
                    </div>
                    <div className="border-t border-slate-100 pt-3">
                      <div className="text-xs text-slate-500">停留原因</div>
                      <p className="mt-0.5 text-slate-700">{info.stayReason}</p>
                    </div>
                    <div className="border-t border-slate-100 pt-3">
                      <div className="text-xs text-slate-500">下一步</div>
                      <p className="mt-0.5 text-slate-700">{info.nextStep}</p>
                    </div>
                  </div>

                  {/* 关联费用与发票摘要 */}
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-slate-500">包含的费用明细</div>
                    {items.map((item) => {
                      const inv = state.invoices.find((iv) => iv.id === item.invoiceId);
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-slate-200 p-3.5 text-xs"
                        >
                          <div className="flex items-center justify-between font-medium text-slate-900">
                            <span>{item.businessNote || item.merchant}</span>
                            <span className="tabular-nums">¥{item.amount.toLocaleString()}</span>
                          </div>
                          <div className="mt-1 text-slate-500">
                            {item.incurredDate} · {item.city} · {item.merchant}
                          </div>
                          <div className="mt-1.5 flex items-center gap-1.5 text-slate-500">
                            <FileText className="h-3.5 w-3.5 text-slate-400" />
                            <span>
                              {inv ? `已关联凭证：${inv.fileName}` : '未关联电子发票'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {selectedReimb.policySnapshot && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                      <div className="flex items-center gap-1.5 font-medium text-slate-700">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        适用制度版本已自动留痕
                      </div>
                      <p className="mt-1 text-slate-500">
                        提交时已按 {selectedReimb.policySnapshot.evaluationDate} 生效的公司标准核验，后续制度调整不影响本次报销。
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Path E 规则确认工单详情抽屉 */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">规则确认进度</h3>
                <p className="text-xs text-slate-500">{selectedTicket.code}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicketId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="关闭"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm">
              <div>
                <div className="text-xs text-slate-500">咨询费用</div>
                <div className="mt-1 text-lg font-semibold text-slate-900">
                  {selectedTicket.title}
                </div>
                <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
                  ¥{selectedTicket.amount.toLocaleString()}
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <div className="text-xs text-slate-500">当前处理人</div>
                  <div className="font-medium text-slate-900">
                    {selectedTicket.ruleOwnerName}（财务规则负责人）
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">为什么需要人工确认</div>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    {selectedTicket.conflictSummary}
                  </p>
                </div>
                <div>
                  <div className="text-xs text-slate-500">当前进展</div>
                  <p className="mt-0.5 text-xs text-slate-700">
                    {selectedTicket.status === 'pending_rule_owner'
                      ? '已派单给财务规则负责人，确认口径后会通过“我的消息”第一时间通知您。'
                      : selectedTicket.ownerReply || '财务规则负责人已给出明确答复。'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 text-xs text-slate-600">
                <div className="font-medium text-slate-800">您的原始描述</div>
                <p className="mt-1 leading-relaxed">{selectedTicket.userDescription}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
