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
    setEmployeeUiMode,
    attachMatchedSimulatedInvoice,
    attachInvoiceToCardTransaction,
  } = usePlatform();

  const [quickText, setQuickText] = useState('');
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedReimbId, setSelectedReimbId] = useState<string | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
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

  return (
    <div className="mx-auto max-w-4xl space-y-8 pb-10">
      {/* 顶部极简问候（无 KPI 条、无 ERP 指标墙） */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            你好，{currentEmployee.name}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            不用背制度，也不用填复杂表单——告诉系统花了什么钱，我们来判断怎么报销。
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <button
            type="button"
            onClick={() => setActivePage('emp-policy-help')}
            className="font-medium text-slate-600 underline-offset-4 hover:text-teal-700 hover:underline transition-colors"
          >
            AI 制度问答
          </button>
          <span className="text-slate-300">·</span>
          <button
            type="button"
            onClick={() => setEmployeeUiMode('pro')}
            className="font-medium text-teal-700 underline-offset-4 hover:text-teal-800 hover:underline transition-colors"
          >
            需要复杂台账？切换专业工作台
          </button>
        </div>
      </div>

      {/* 区域一：我要报销（主入口焦点区） */}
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
        className={`rounded-2xl border bg-white p-6 sm:p-7 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors ${
          isDragging ? 'border-teal-500 bg-teal-50/40' : 'border-slate-200/85'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">我要报销</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              拖入发票、说一句话，或直接描述发生了什么费用
            </p>
          </div>
          <button
            type="button"
            onClick={() => startGuidedClaim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:border-teal-300 hover:bg-teal-50/60 hover:text-teal-800 whitespace-nowrap"
          >
            打开空白报销向导
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-slate-200/90 bg-slate-50/60 p-4 focus-within:border-teal-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-600/12 transition">
          <textarea
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            rows={2}
            placeholder="例如：上周我去北京拜访客户，自己垫付了180元打车费，已经取得发票，现在想报销。"
            className="w-full resize-none bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none leading-relaxed"
          />

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/80 pt-3.5">
            <div className="flex flex-wrap items-center gap-2">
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5 text-slate-500" />
                上传发票 / 电子凭证
              </button>
              <button
                type="button"
                onClick={handleSimulatedVoice}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  isVoiceListening
                    ? 'border-teal-300 bg-teal-50 text-teal-800'
                    : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
                {isVoiceListening ? '正在听您说话…' : '语音描述'}
              </button>
              <button
                type="button"
                onClick={() => startGuidedClaim({ text: '' })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
              >
                <Receipt className="h-3.5 w-3.5 text-slate-500" />
                从消费记录导入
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

        {/* 首次报销引导示例（轻量化、零术语） */}
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1 font-medium text-slate-600">
            <Sparkles className="h-3.5 w-3.5 text-teal-600" />
            第一次报销？可以直接试试：
          </span>
          {GUIDED_DEMO_SCENARIOS.slice(0, 3).map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => startGuidedClaim({ presetId: preset.id })}
              className="rounded-lg border border-slate-200/90 bg-slate-50/80 px-2.5 py-1 text-left text-xs text-slate-700 transition hover:border-teal-300 hover:bg-teal-50/70 hover:text-teal-800"
            >
              {preset.id === 'A'
                ? '打车 180 元（正常报销）'
                : preset.id === 'B'
                ? '买耗材 420 元（暂时没发票）'
                : '北京住酒店 850 元（超标准）'}
            </button>
          ))}
        </div>
      </section>

      {/* V1.4 按需浮现的个人轻提示条（无重型 KPI 墙；仅在存在真实待核销借款/已批申请/国企强控预算时出现） */}
      {hasContextStrip && (
        <section
          aria-label="与本次报销相关的个人提醒"
          className="rounded-xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.02)] divide-y sm:divide-y-0 sm:divide-x divide-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-center"
        >
          {openAdvanceTotal > 0 && (
            <div className="flex flex-1 items-center justify-between gap-3 px-4 py-3.5 text-xs">
              <div className="min-w-0">
                <div className="text-slate-500">未核销个人借款</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900 font-mono tabular-nums">
                  ¥{openAdvanceTotal.toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => startGuidedClaim({ enableAdvanceOffset: true })}
                className="shrink-0 font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                报销时一键冲销 →
              </button>
            </div>
          )}

          {approvedPendingRequests.length > 0 && (
            <div className="flex flex-1 items-center justify-between gap-3 px-4 py-3.5 text-xs">
              <div className="min-w-0">
                <div className="text-slate-500">
                  已批准的事前申请（{approvedPendingRequests.length} 笔可用）
                </div>
                <div className="mt-0.5 truncate text-sm font-medium text-slate-900">
                  {approvedPendingRequests[0].title}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  startGuidedClaim({ expenseRequestId: approvedPendingRequests[0].id })
                }
                className="shrink-0 font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                按此申请报销 →
              </button>
            </div>
          )}

          {govProfile.showAvailableBudgetToEmployee && deptAvailableBudget !== null && (
            <div className="flex flex-1 items-center justify-between gap-3 px-4 py-3.5 text-xs">
              <div className="min-w-0">
                <div className="text-slate-500">
                  部门可用预算余量（{govProfile.shortLabel}）
                </div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900 font-mono tabular-nums">
                  ¥{deptAvailableBudget.toLocaleString()}
                </div>
              </div>
              <span className="shrink-0 text-[11px] text-slate-400">事前立项控额</span>
            </div>
          )}
        </section>
      )}

      {/* 区域二：我需要处理（仅展示真正需要员工本人行动的事项） */}
      <section aria-label="我需要处理" className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">我需要处理</h2>
            <p className="text-xs text-slate-500">
              只显示需要您补充材料或确认的事项；已进入审批的报销不需要您重复操作
            </p>
          </div>
          {employeeActionItems.length > 0 && (
            <span className="text-xs font-medium text-amber-700 tabular-nums">
              {employeeActionItems.length} 项待您处理
            </span>
          )}
        </div>

        {employeeActionItems.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>目前没有需要您补充材料或确认的事项，一切顺利。</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-xs">
            {employeeActionItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition hover:bg-slate-50/70"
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
                    <div className="text-sm font-medium text-slate-900">{item.title}</div>
                    <p className="mt-0.5 text-xs text-slate-500">{item.subtitle}</p>
                    <p className="mt-1 text-xs text-slate-400 tabular-nums">
                      发生日期 {item.date} · ¥{item.amount.toLocaleString()}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleActionClick(item)}
                  className="shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition hover:border-teal-300 hover:bg-teal-50/70 hover:text-teal-800"
                >
                  {item.buttonLabel}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 区域三：我的报销进度（极简状态，点击查看当前处理人、停留原因和下一步） */}
      <section aria-label="我的报销进度" className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">我的报销进度</h2>
            <p className="text-xs text-slate-500">
              点击任意一条记录，查看当前处理人、停留原因和下一步
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('emp-expenses')}
            className="text-xs font-medium text-teal-700 hover:text-teal-800"
          >
            查看全部记录
          </button>
        </div>

        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-xs">
          {/* Path E 规则确认工单优先置顶显示 */}
          {myEscalations.map((ticket) => (
            <button
              key={ticket.id}
              type="button"
              onClick={() => {
                setSelectedReimbId(null);
                setSelectedTicketId(ticket.id);
              }}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-slate-50/80"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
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
                <p className="mt-1 text-xs text-slate-500">
                  当前处理人：{ticket.ruleOwnerName}（财务规则负责人） · 提交于 {ticket.createdAt}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="text-sm font-semibold text-slate-900 tabular-nums">
                  ¥{ticket.amount.toLocaleString()}
                </span>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
            </button>
          ))}

          {myReimbursements.length === 0 && myEscalations.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm text-slate-500">
              您还没有提交过报销记录，可以在上方随时开始第一笔报销。
            </div>
          ) : (
            myReimbursements.slice(0, 6).map((r) => {
              const info = mapReimbursementToConsumerProgress(r.status, state, r.id);
              const toneClass =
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
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setSelectedTicketId(null);
                    setSelectedReimbId(r.id);
                  }}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-slate-50/80"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="truncate text-sm font-medium text-slate-900">
                        {r.title}
                      </span>
                      <span className={`shrink-0 text-xs font-medium ${toneClass}`}>
                        {info.stage}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      当前处理人：{info.handlerName} · {info.stayReason}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <div className="text-sm font-semibold text-slate-900 tabular-nums">
                        ¥{r.totalAmount.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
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
