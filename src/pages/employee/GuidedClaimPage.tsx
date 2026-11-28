import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FileCheck2,
  HelpCircle,
  Loader2,
  Mic,
  Paperclip,
  Receipt,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { getGovernanceProfile } from '../../data/governanceModes';
import {
  GUIDED_DEMO_SCENARIOS,
  GuidedExpenseDraft,
  SAMPLE_VOUCHER_TEMPLATES,
  UploadedVoucherDraft,
  buildMinimalQuestions,
  createVoucherFromUploadedFile,
  evaluateGuidedEmployeeClaim,
  parseEmployeeExpenseInput,
} from '../../engines/employeeClaimEngine';
import { AiExecutionSource, parseVoucherFileWithFallback } from '../../services/aiClient';
import { usePlatform } from '../../store/PlatformContext';
import { Reimbursement, RuleEscalationTicket } from '../../types/domain';

type StepId = 1 | 2 | 3;

const SPLIT_SECOND_CATEGORIES: { id: string; label: string }[] = [
  { id: 'cat-meal', label: '工作餐饮（含酒店早餐/附带餐费）' },
  { id: 'cat-local-trans', label: '市内交通' },
  { id: 'cat-office', label: '办公采购/杂项' },
  { id: 'cat-conference', label: '会议与培训服务' },
];

export const GuidedClaimPage: React.FC = () => {
  const {
    state,
    pendingQuickClaim,
    clearPendingQuickClaim,
    submitGuidedEmployeeClaim,
    escalateUncoveredExpenseToRuleOwner,
    setActivePage,
  } = usePlatform();

  const currentEmployee = useMemo(
    () =>
      state.employees.find((e) => e.id === state.currentUserId) ||
      state.employees.find((e) => e.role === 'employee') ||
      state.employees[0],
    [state.employees, state.currentUserId]
  );

  const [step, setStep] = useState<StepId>(1);
  const [rawInput, setRawInput] = useState('');
  const [vouchers, setVouchers] = useState<UploadedVoucherDraft[]>([]);
  const [selectedTxnId, setSelectedTxnId] = useState<string>('');
  const [draft, setDraft] = useState<GuidedExpenseDraft | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsingVoucher, setIsParsingVoucher] = useState(false);
  const [voucherAiStatus, setVoucherAiStatus] = useState<{
    source: AiExecutionSource;
    notice?: string;
  } | null>(null);
  const [showSpendImport, setShowSpendImport] = useState(false);
  const [showMoreSettings, setShowMoreSettings] = useState(false);

  const govProfile = useMemo(
    () => getGovernanceProfile(state.enterpriseGovernanceMode),
    [state.enterpriseGovernanceMode]
  );

  const approvedRequests = useMemo(
    () =>
      state.expenseRequests.filter(
        (r) => r.applicantId === currentEmployee.id && r.status === 'approved'
      ),
    [state.expenseRequests, currentEmployee.id]
  );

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

  // 提交成功态或 Path E 转交成功态
  const [submittedResult, setSubmittedResult] = useState<{
    reimbursement: Reimbursement;
    nextHandlerName: string;
    nextStepLabel: string;
  } | null>(null);
  const [escalatedTicket, setEscalatedTicket] = useState<RuleEscalationTicket | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const step2FileInputRef = useRef<HTMLInputElement | null>(null);

  // 员工待确认消费记录（展示个人未匹配记录 + 1 条公司卡记录以演示防误报销拦截）
  const importableTransactions = useMemo(() => {
    const personal = state.transactions.filter(
      (t) =>
        t.employeeId === currentEmployee.id &&
        t.spendMode !== 'corporate_card' &&
        t.source !== 'corporate_card' &&
        t.source !== 'virtual_card' &&
        t.source !== 'corporate_account' &&
        t.matchStatus === 'unmatched'
    );
    const corpCard = state.transactions
      .filter(
        (t) =>
          t.employeeId === currentEmployee.id &&
          t.spendMode === 'corporate_card' &&
          !t.isVoided &&
          t.transactionKind !== 'refund' &&
          t.transactionKind !== 'partial_refund'
      )
      .slice(0, 1);
    return [...personal, ...corpCard];
  }, [state.transactions, currentEmployee.id]);

  const shouldAutoExpandSettings = (parsed: GuidedExpenseDraft) =>
    govProfile.autoExpandMoreSettings ||
    Boolean(parsed.autoExpandedReasons && parsed.autoExpandedReasons.length > 0) ||
    Boolean(parsed.expenseRequestId) ||
    Boolean(parsed.enableInvoiceSplit) ||
    Boolean(parsed.enableProjectAllocation) ||
    Boolean(parsed.enableAdvanceOffset);

  // 切换企业治理模式至国企强控/外企合规时，自动展开进阶设置面板
  useEffect(() => {
    if (govProfile.autoExpandMoreSettings && draft) {
      setShowMoreSettings(true);
    }
  }, [govProfile.autoExpandMoreSettings, draft]);

  // 接收首页快捷入口带入的文字、文件、消费记录、演示场景、事前申请或借款冲销意图
  useEffect(() => {
    if (!pendingQuickClaim) return;

    if (pendingQuickClaim.presetId) {
      const preset = GUIDED_DEMO_SCENARIOS.find((p) => p.id === pendingQuickClaim.presetId);
      if (preset) {
        const initVouchers = preset.attachSampleVoucher ? [preset.attachSampleVoucher] : [];
        setRawInput(preset.promptText);
        setVouchers(initVouchers);
        const parsed = parseEmployeeExpenseInput({
          rawInput: preset.promptText,
          inputMethod: 'text',
          uploadedVouchers: initVouchers,
          employee: currentEmployee,
          businessEvents: state.businessEvents,
          expenseRequests: state.expenseRequests,
          projects: state.projects,
          governanceMode: state.enterpriseGovernanceMode,
        });
        setDraft(parsed);
        setShowMoreSettings(shouldAutoExpandSettings(parsed));
        setStep(1);
        setSubmittedResult(null);
        setEscalatedTicket(null);
      }
      clearPendingQuickClaim();
      return;
    }

    if (pendingQuickClaim.transactionId) {
      const txn = state.transactions.find((t) => t.id === pendingQuickClaim.transactionId);
      if (txn) {
        setSelectedTxnId(txn.id);
        const parsed = parseEmployeeExpenseInput({
          rawInput: '',
          inputMethod: 'spend_record',
          selectedTransaction: txn,
          employee: currentEmployee,
          businessEvents: state.businessEvents,
          expenseRequests: state.expenseRequests,
          projects: state.projects,
          governanceMode: state.enterpriseGovernanceMode,
        });
        setRawInput(parsed.rawInput);
        setDraft(parsed);
        setShowMoreSettings(shouldAutoExpandSettings(parsed));
        setStep(1);
      }
      clearPendingQuickClaim();
      return;
    }

    if (
      pendingQuickClaim.text ||
      pendingQuickClaim.fileName ||
      pendingQuickClaim.expenseRequestId ||
      pendingQuickClaim.enableAdvanceOffset
    ) {
      const initVouchers = pendingQuickClaim.fileName
        ? [createVoucherFromUploadedFile(pendingQuickClaim.fileName)]
        : [];
      const linkedReq = pendingQuickClaim.expenseRequestId
        ? state.expenseRequests.find((r) => r.id === pendingQuickClaim.expenseRequestId)
        : undefined;
      const fallbackText =
        pendingQuickClaim.text ||
        (linkedReq
          ? `${linkedReq.destinationCity || ''}${linkedReq.title}，本次报销`
          : pendingQuickClaim.enableAdvanceOffset
          ? '本次报销需同步冲销未核销个人借款'
          : '');
      setRawInput(fallbackText);
      setVouchers(initVouchers);
      const parsed = parseEmployeeExpenseInput({
        rawInput: fallbackText,
        inputMethod: pendingQuickClaim.fileName ? 'upload' : 'text',
        uploadedVouchers: initVouchers,
        employee: currentEmployee,
        businessEvents: state.businessEvents,
        expenseRequests: state.expenseRequests,
        projects: state.projects,
        governanceMode: state.enterpriseGovernanceMode,
        presetExpenseRequestId: pendingQuickClaim.expenseRequestId,
        presetEnableAdvanceOffset: pendingQuickClaim.enableAdvanceOffset,
      });
      if (pendingQuickClaim.enableAdvanceOffset && openAdvanceTotal > 0) {
        parsed.enableAdvanceOffset = true;
        parsed.advanceOffsetAmount =
          parsed.amount > 0 ? Math.min(parsed.amount, openAdvanceTotal) : 0;
      }
      setDraft(parsed);
      setShowMoreSettings(true);
      setStep(1);
      setSubmittedResult(null);
      setEscalatedTicket(null);
      clearPendingQuickClaim();
    }
  }, [
    pendingQuickClaim,
    currentEmployee,
    state.businessEvents,
    state.expenseRequests,
    state.projects,
    state.transactions,
    state.enterpriseGovernanceMode,
    openAdvanceTotal,
    clearPendingQuickClaim,
  ]);

  // 确定性规则评估（实时绑定真实 state.policies 与 ruleEngine.ts）
  const explanation = useMemo(() => {
    if (!draft) return null;
    return evaluateGuidedEmployeeClaim(draft, state, currentEmployee);
  }, [draft, state, currentEmployee]);

  const updateDraft = (patch: Partial<GuidedExpenseDraft>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const merged = { ...prev, ...patch };
      // 若金额变动，保持借款冲销与分摊金额自动同步不越界
      if (patch.amount !== undefined) {
        if (merged.enableAdvanceOffset && merged.advanceOffsetAmount !== undefined) {
          const cap = Math.min(merged.amount, openAdvanceTotal);
          if (merged.advanceOffsetAmount > cap) {
            merged.advanceOffsetAmount = cap;
          }
        }
        if (merged.enableProjectAllocation && merged.projectAllocations) {
          merged.projectAllocations = merged.projectAllocations.map((a) => ({
            ...a,
            amount: Number(((merged.amount * a.ratio) / 100).toFixed(2)),
          }));
        }
      }
      return {
        ...merged,
        minimalQuestions: buildMinimalQuestions(merged),
      };
    });
    setSubmitError(null);
  };

  const runParse = (
    textOverride?: string,
    vouchersOverride?: UploadedVoucherDraft[],
    method: GuidedExpenseDraft['inputMethod'] = 'text'
  ) => {
    const textToUse = textOverride !== undefined ? textOverride : rawInput;
    const vouchersToUse = vouchersOverride !== undefined ? vouchersOverride : vouchers;
    if (!textToUse.trim() && vouchersToUse.length === 0) return;

    const parsed = parseEmployeeExpenseInput({
      rawInput: textToUse,
      inputMethod: method,
      uploadedVouchers: vouchersToUse,
      employee: currentEmployee,
      businessEvents: state.businessEvents,
      expenseRequests: state.expenseRequests,
      projects: state.projects,
      governanceMode: state.enterpriseGovernanceMode,
    });
    if (parsed.enableAdvanceOffset && openAdvanceTotal > 0) {
      parsed.advanceOffsetAmount = Math.min(parsed.amount, openAdvanceTotal);
    }
    setDraft(parsed);
    setVouchers(parsed.vouchers);
    setShowMoreSettings(shouldAutoExpandSettings(parsed));
    setEscalatedTicket(null);
    setSubmittedResult(null);
    setSubmitError(null);
  };

  const handleApplyPreset = (presetId: 'A' | 'B' | 'C' | 'D' | 'E') => {
    const preset = GUIDED_DEMO_SCENARIOS.find((p) => p.id === presetId);
    if (!preset) return;
    const presetVouchers = preset.attachSampleVoucher ? [preset.attachSampleVoucher] : [];
    setRawInput(preset.promptText);
    setVouchers(presetVouchers);
    setSelectedTxnId('');
    const parsed = parseEmployeeExpenseInput({
      rawInput: preset.promptText,
      inputMethod: 'text',
      uploadedVouchers: presetVouchers,
      employee: currentEmployee,
      businessEvents: state.businessEvents,
      expenseRequests: state.expenseRequests,
      projects: state.projects,
      governanceMode: state.enterpriseGovernanceMode,
    });
    setDraft(parsed);
    setShowMoreSettings(shouldAutoExpandSettings(parsed));
    setStep(1);
    setSubmittedResult(null);
    setEscalatedTicket(null);
    setSubmitError(null);
  };

  const handleFilesAdded = async (files: FileList | null, targetStep: 1 | 2) => {
    if (!files || files.length === 0 || isParsingVoucher) return;
    setIsParsingVoucher(true);
    try {
      const results = await Promise.all(
        Array.from(files).map((f) => parseVoucherFileWithFallback(f, draft?.amount))
      );
      const added = results.map((r) => r.voucher);
      const primaryStatus = results.find((r) => r.source === 'live_llm') || results[0];
      if (primaryStatus) {
        setVoucherAiStatus({ source: primaryStatus.source, notice: primaryStatus.notice });
      }
      const nextVouchers = [...vouchers, ...added];
      setVouchers(nextVouchers);
      if (targetStep === 2 && draft) {
        updateDraft({
          vouchers: nextVouchers,
          hasInvoice: true,
        });
      } else if (draft) {
        const firstParsed = added[0];
        updateDraft({
          vouchers: nextVouchers,
          hasInvoice: true,
          amount: draft.amount > 0 ? draft.amount : firstParsed?.amount || 0,
          merchant:
            draft.merchant && draft.merchant !== '待识别商户'
              ? draft.merchant
              : firstParsed?.sellerName || draft.merchant,
          city: draft.city || firstParsed?.city || '上海',
        });
      } else {
        const autoText = rawInput.trim() || `上传了 ${added.map((a) => a.fileName).join('、')}`;
        setRawInput(autoText);
        runParse(autoText, nextVouchers, 'upload');
      }
    } finally {
      setIsParsingVoucher(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (step2FileInputRef.current) step2FileInputRef.current.value = '';
    }
  };

  const handleStep2QuickAttachSample = () => {
    if (!draft) return;
    const sample =
      draft.categoryId === 'cat-office'
        ? {
            ...SAMPLE_VOUCHER_TEMPLATES[2],
            id: `sv-supp-${Date.now()}`,
            invoiceNumber: `26${Date.now().toString().slice(-6)}`,
            amount: draft.amount || 420,
          }
        : createVoucherFromUploadedFile(
            `${draft.merchant || draft.categoryPlainName}_电子发票_${draft.amount}元.pdf`,
            draft.amount
          );
    const nextVouchers = [...draft.vouchers, sample];
    setVouchers(nextVouchers);
    updateDraft({
      vouchers: nextVouchers,
      hasInvoice: true,
    });
  };

  const handleVoiceSimulate = () => {
    setIsListening(true);
    window.setTimeout(() => {
      const spoken = '上周我去北京拜访客户，自己垫付了180元打车费，已经取得发票，现在想报销。';
      setRawInput(spoken);
      setIsListening(false);
      runParse(spoken, [SAMPLE_VOUCHER_TEMPLATES[0]], 'voice');
    }, 650);
  };

  const handleImportTransaction = (txnId: string) => {
    const txn = state.transactions.find((t) => t.id === txnId);
    if (!txn) return;
    setSelectedTxnId(txnId);
    const parsed = parseEmployeeExpenseInput({
      rawInput: '',
      inputMethod: 'spend_record',
      selectedTransaction: txn,
      employee: currentEmployee,
      businessEvents: state.businessEvents,
      expenseRequests: state.expenseRequests,
      projects: state.projects,
      governanceMode: state.enterpriseGovernanceMode,
    });
    setRawInput(parsed.rawInput);
    setVouchers(parsed.vouchers);
    setDraft(parsed);
    setShowMoreSettings(shouldAutoExpandSettings(parsed));
    setShowSpendImport(false);
  };

  const handleGoStep2 = () => {
    if (!draft) {
      if (!rawInput.trim() && vouchers.length === 0) return;
      const parsed = parseEmployeeExpenseInput({
        rawInput,
        inputMethod: vouchers.length > 0 && !rawInput.trim() ? 'upload' : 'text',
        uploadedVouchers: vouchers,
        employee: currentEmployee,
        businessEvents: state.businessEvents,
        expenseRequests: state.expenseRequests,
        projects: state.projects,
        governanceMode: state.enterpriseGovernanceMode,
      });
      setDraft(parsed);
      setVouchers(parsed.vouchers);
      setShowMoreSettings(shouldAutoExpandSettings(parsed));
      if (parsed.minimalQuestions.length === 0) {
        setStep(2);
      }
      return;
    }
    if (draft.minimalQuestions.length > 0) return;
    setStep(2);
  };

  const handleConfirmSubmit = () => {
    if (!draft) return;
    const res = submitGuidedEmployeeClaim(draft);
    if (!res.ok || !res.reimbursement) {
      setSubmitError(res.error || '提交未成功，请核对信息后重试');
      return;
    }
    setSubmittedResult({
      reimbursement: res.reimbursement,
      nextHandlerName: res.nextHandlerName || '林静',
      nextStepLabel: res.nextStepLabel || '已进入财务审核',
    });
  };

  const handleEscalateToRuleOwner = () => {
    if (!draft || !explanation) return;
    const ticket = escalateUncoveredExpenseToRuleOwner(draft, explanation);
    setEscalatedTicket(ticket);
  };

  const handleResetNew = () => {
    setStep(1);
    setRawInput('');
    setVouchers([]);
    setSelectedTxnId('');
    setDraft(null);
    setSubmittedResult(null);
    setEscalatedTicket(null);
    setSubmitError(null);
  };

  // ================= 提交完成态 =================
  if (submittedResult) {
    const isException = submittedResult.reimbursement.status === 'pending_exception';
    return (
      <div className="mx-auto max-w-2xl py-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold text-slate-900">报销已提交成功</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            您已经完成了本次报销，后续审核与打款进展会自动通知您，无需催办。
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/80 p-5 sm:grid-cols-2">
            <div>
              <div className="text-xs text-slate-500">报销金额</div>
              <div className="mt-0.5 text-2xl font-semibold text-slate-900 tabular-nums">
                ¥{submittedResult.reimbursement.totalAmount.toLocaleString()}
              </div>
              {submittedResult.reimbursement.advanceOffsetAmount > 0 && (
                <div className="mt-0.5 text-xs text-blue-700 tabular-nums">
                  冲销借款 ¥{submittedResult.reimbursement.advanceOffsetAmount.toLocaleString()} · 预计实付 ¥{submittedResult.reimbursement.netPayableAmount.toLocaleString()}
                </div>
              )}
            </div>
            <div>
              <div className="text-xs text-slate-500">报销单号</div>
              <div className="mt-1 text-sm font-medium text-slate-800 tabular-nums">
                {submittedResult.reimbursement.code}
              </div>
            </div>
            <div className="sm:col-span-2 border-t border-slate-200/80 pt-3">
              <div className="text-xs text-slate-500">当前状态与处理人</div>
              <div className="mt-1 text-sm font-medium text-slate-900">
                {isException ? '审批中' : '财务处理中'} · {submittedResult.nextHandlerName}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">{submittedResult.nextStepLabel}</p>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setActivePage('emp-home')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-teal-800"
            >
              返回首页查看进度
            </button>
            <button
              type="button"
              onClick={handleResetNew}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              再报一笔
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      {/* 顶部标题与 3 步进度指示 */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">我要报销</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            只需 3 步，告诉系统发生了什么，其余交给我们处理
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActivePage('emp-home')}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-teal-700 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回首页
        </button>
      </div>

      {/* 极简 3 步导航条 */}
      <ol className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200/85 bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        {[
          { num: 1 as StepId, label: '告诉系统发生了什么' },
          { num: 2 as StepId, label: '制度检查与建议' },
          { num: 3 as StepId, label: '确认并提交' },
        ].map((s) => {
          const isCurrent = step === s.num;
          const isDone = step > s.num;
          return (
            <li
              key={s.num}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition ${
                isCurrent
                  ? 'bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200/70'
                  : isDone
                  ? 'text-emerald-700'
                  : 'text-slate-400'
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                    isCurrent ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {s.num}
                </span>
              )}
              <span className="truncate">{s.label}</span>
            </li>
          );
        })}
      </ol>

      {/* ==================== 第一步：告诉系统发生了什么 ==================== */}
      {step === 1 && (
        <div className="space-y-5">
          {/* 统一自然输入 + 多票上传 + 语音 + 导入消费 */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFilesAdded(e.dataTransfer.files, 1);
            }}
            className={`rounded-2xl border bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition ${
              isDragging ? 'border-teal-500 bg-teal-50/40' : 'border-slate-200/85'
            }`}
          >
            <label htmlFor="guided-expense-input" className="block text-sm font-medium text-slate-900">
              用一句话说明这笔费用，或者直接拖入电子发票
            </label>
            <p className="mt-0.5 text-xs text-slate-500">
              说明因为什么工作、花了多少钱、大概什么时间、有没有发票即可，不需要选择费用科目或报销单类型。
            </p>

            <textarea
              id="guided-expense-input"
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              rows={3}
              placeholder="例如：上周我去北京拜访客户，自己垫付了180元打车费，已经取得发票，现在想报销。"
              className="mt-3 w-full rounded-xl border border-slate-200/90 bg-slate-50/60 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/12"
            />

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.xml,.ofd"
                  className="hidden"
                  onChange={(e) => void handleFilesAdded(e.target.files, 1)}
                />
                <button
                  type="button"
                  disabled={isParsingVoucher}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
                >
                  {isParsingVoucher ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700" />
                  ) : (
                    <Upload className="h-3.5 w-3.5 text-slate-500" />
                  )}
                  {isParsingVoucher ? '多模态识别中…' : '上传发票/PDF/图片'}
                </button>
                <button
                  type="button"
                  onClick={handleVoiceSimulate}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    isListening
                      ? 'border-teal-300 bg-teal-50 text-teal-800'
                      : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" />
                  {isListening ? '正在语音识别…' : '语音描述'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSpendImport((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                >
                  <Receipt className="h-3.5 w-3.5 text-slate-500" />
                  导入消费记录 ({importableTransactions.length})
                </button>
              </div>

              <button
                type="button"
                onClick={() => runParse()}
                disabled={!rawInput.trim() && vouchers.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                识别信息
              </button>
            </div>

            {/* 多模态识别进行中提示 */}
            {isParsingVoucher && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-teal-200/80 bg-teal-50/40 px-3.5 py-2.5 text-xs text-teal-800">
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                <span>正在识别电子票据的票面字段、商品明细与合规风险线索…</span>
              </div>
            )}

            {/* 已上传的发票/凭证列表 */}
            {vouchers.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-600">已关联的电子凭证</span>
                  {voucherAiStatus && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          voucherAiStatus.source === 'live_llm' ? 'bg-teal-600' : 'bg-slate-400'
                        }`}
                      />
                      <span>
                        {voucherAiStatus.source === 'live_llm' ? '实时模型模式' : '本地规则兜底模式'}
                      </span>
                      {voucherAiStatus.notice && (
                        <span className="hidden sm:inline text-slate-400">· {voucherAiStatus.notice}</span>
                      )}
                    </span>
                  )}
                </div>
                {vouchers.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileCheck2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-medium text-slate-800">{v.fileName}</span>
                            {v.ocrSource && (
                              <span
                                className={`text-[11px] font-medium ${
                                  v.ocrSource === 'live_llm' ? 'text-teal-700' : 'text-slate-500'
                                }`}
                              >
                                {v.ocrSource === 'live_llm' ? '实时多模态识别' : '本地规则解析'}
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500">{v.ocrSummary}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = vouchers.filter((x) => x.id !== v.id);
                          setVouchers(next);
                          if (draft) updateDraft({ vouchers: next, hasInvoice: next.length > 0 });
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                        aria-label="移除凭证"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {v.lineItems && v.lineItems.length > 0 && (
                      <div className="border-t border-slate-200/70 pt-2 space-y-1">
                        <div className="text-[11px] text-slate-500">
                          识别商品明细（{v.lineItems.length} 项）：
                        </div>
                        <div className="space-y-1">
                          {v.lineItems.slice(0, 4).map((li, idx) => (
                            <div
                              key={`${v.id}-li-${idx}`}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="text-slate-700">
                                {li.name}
                                {li.specification ? `（${li.specification}）` : ''}
                                {li.quantity ? ` ×${li.quantity}` : ''}
                              </span>
                              <span className="font-medium text-slate-800 tabular-nums shrink-0">
                                ¥{li.amount.toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {v.riskSignals && v.riskSignals.length > 0 && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 space-y-1">
                        {v.riskSignals.map((sig, idx) => (
                          <div
                            key={`${v.id}-sig-${idx}`}
                            className={`flex items-start gap-1.5 text-[11px] ${
                              sig.level === 'high' ? 'text-rose-700' : 'text-amber-800'
                            }`}
                          >
                            <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                            <span>
                              <strong className="font-medium">[{sig.category}]</strong> {sig.message}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 展开：导入已有消费记录 */}
            {showSpendImport && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs font-medium text-slate-700">选择一笔消费记录直接带入</div>
                <div className="mt-2 space-y-2">
                  {importableTransactions.length === 0 ? (
                    <div className="text-xs text-slate-500">暂无待确认的消费记录</div>
                  ) : (
                    importableTransactions.map((t) => {
                      const isCorp = t.spendMode === 'corporate_card';
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleImportTransaction(t.id)}
                          className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                            selectedTxnId === t.id
                              ? 'border-blue-500 bg-blue-50'
                              : 'border-slate-200 bg-white hover:border-blue-300'
                          }`}
                        >
                          <div>
                            <div className="font-medium text-slate-900">
                              {t.merchant}
                              {isCorp && (
                                <span className="ml-2 text-[11px] font-normal text-amber-700">
                                  （公司卡支付）
                                </span>
                              )}
                            </div>
                            <div className="text-slate-500">
                              {t.transactedAt.slice(0, 10)} · {t.city}
                            </div>
                          </div>
                          <span className="font-semibold text-slate-900 tabular-nums">
                            ¥{t.amount.toLocaleString()}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 5 种可重复测试的制度判断场景快捷条 */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-600">
              想快速验证不同情况？点一下即可填入并体验完整引导：
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-5">
              {GUIDED_DEMO_SCENARIOS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyPreset(preset.id)}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-left transition hover:border-blue-300 hover:bg-blue-50/60"
                >
                  <div className="text-[11px] font-semibold text-blue-700">{preset.tag}</div>
                  <div className="mt-1 line-clamp-2 text-xs text-slate-700">{preset.title}</div>
                </button>
              ))}
            </div>
          </div>

          {/* 系统自动提取后的极简核对卡（只在识别后显示，允许修改，仅追问真正缺失的字段） */}
          {draft && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">系统为您整理好的费用事实</h2>
                  <p className="mt-0.5 text-xs text-slate-500">{draft.confidenceNote}</p>
                </div>
                <span className="text-xs font-medium text-emerald-700">可随时修改</span>
              </div>

              {/* 最小化追问区：仅当必要信息缺失时才出现 */}
              {draft.minimalQuestions.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                  <div className="text-xs font-medium text-amber-900">
                    还差 {draft.minimalQuestions.length} 个小问题就能为您检查公司标准：
                  </div>
                  {draft.minimalQuestions.map((q) => (
                    <div key={q.id}>
                      <label className="block text-xs font-medium text-slate-800">
                        {q.question}
                      </label>
                      <input
                        type={q.inputType}
                        value={q.id === 'amount' ? (draft.amount || '') : draft.plainPurpose}
                        onChange={(e) => {
                          if (q.id === 'amount') {
                            updateDraft({ amount: Math.max(0, Number(e.target.value) || 0) });
                          } else {
                            updateDraft({ plainPurpose: e.target.value });
                          }
                        }}
                        placeholder={q.placeholder}
                        className="mt-1.5 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* 极简事实字段（用日常语言，隐藏内部编码/会计科目） */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-slate-500">花了多少钱（元）</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={draft.amount || ''}
                    onChange={(e) => updateDraft({ amount: Math.max(0, Number(e.target.value) || 0) })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500">发生日期</label>
                  <input
                    type="date"
                    value={draft.incurredDate}
                    onChange={(e) => updateDraft({ incurredDate: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-500">因为什么工作产生这笔费用</label>
                  <input
                    type="text"
                    value={draft.plainPurpose}
                    onChange={(e) => updateDraft({ plainPurpose: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500">发生城市与商户</label>
                  <div className="mt-1 flex gap-2">
                    <input
                      type="text"
                      value={draft.city}
                      onChange={(e) => updateDraft({ city: e.target.value })}
                      className="w-24 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={draft.merchant}
                      onChange={(e) => updateDraft({ merchant: e.target.value })}
                      className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-500">系统自动判断的费用性质</label>
                  <div className="mt-1 flex h-[38px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-800">
                    <span>{draft.categoryPlainName}</span>
                    {draft.categoryId === 'cat-hotel' && (
                      <span className="text-xs text-slate-500 tabular-nums">
                        {draft.quantity} 晚
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {draft.matchedEventLabel && (
                <div className="flex items-center justify-between rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-2.5 text-xs text-blue-900">
                  <span>已自动关联您的近期工作行程：{draft.matchedEventLabel}</span>
                </div>
              )}

              {/* V1.4 渐进披露「更多设置」：默认折叠，复杂场景或国企/外企模式按需展开 */}
              <div className="border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowMoreSettings((v) => !v)}
                  className="flex w-full items-center justify-between py-1.5 text-left text-xs font-medium text-slate-700 hover:text-slate-900"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">
                      更多设置（事前申请 · 项目分摊 · 一票拆多笔 · 借款冲销）
                    </span>
                    {(() => {
                      const activeTags: string[] = [];
                      if (draft.expenseRequestId) activeTags.push('已关联事前申请');
                      else if (draft.soePostHocException) activeTags.push('事后补单例外');
                      if (draft.enableProjectAllocation) activeTags.push('多项目分摊');
                      else if (draft.projectId) activeTags.push('已选项目');
                      if (draft.enableInvoiceSplit) activeTags.push('一票拆多笔');
                      if (draft.enableAdvanceOffset && (draft.advanceOffsetAmount || 0) > 0) {
                        activeTags.push(`冲借款 ¥${draft.advanceOffsetAmount}`);
                      }
                      if (draft.mncComplianceConfirmed) activeTags.push('已签署外企声明');
                      return activeTags.length > 0 ? (
                        <span className="text-[11px] font-normal text-blue-700 truncate">
                          · {activeTags.join(' / ')}
                        </span>
                      ) : (
                        <span className="text-[11px] font-normal text-slate-400">
                          · 普通报销无需展开
                        </span>
                      );
                    })()}
                  </span>
                  {showMoreSettings ? (
                    <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {showMoreSettings && (
                  <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50 text-xs">
                    {/* 1. 事前申请关联（国企强控重点） */}
                    <div className="p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="font-medium text-slate-800">
                          关联事前费用申请
                          {govProfile.requirePreSpendRequestForTravel && (
                            <span className="ml-1.5 text-amber-700">（{govProfile.shortLabel}必选）</span>
                          )}
                        </label>
                        {govProfile.requirePreSpendRequestForTravel && !draft.expenseRequestId && (
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(draft.soePostHocException)}
                              onChange={(e) =>
                                updateDraft({
                                  soePostHocException: e.target.checked,
                                  expenseRequestId: e.target.checked ? undefined : draft.expenseRequestId,
                                })
                              }
                              className="rounded border-slate-300"
                            />
                            无事前申请，走事后补单例外审批
                          </label>
                        )}
                      </div>
                      <select
                        value={draft.expenseRequestId || ''}
                        onChange={(e) => {
                          const reqId = e.target.value || undefined;
                          const matchedReq = approvedRequests.find((r) => r.id === reqId);
                          updateDraft({
                            expenseRequestId: reqId,
                            soePostHocException: reqId ? false : draft.soePostHocException,
                            projectId: matchedReq?.projectId || draft.projectId,
                          });
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                      >
                        <option value="">不关联事前申请（直接报销）</option>
                        {approvedRequests.map((req) => (
                          <option key={req.id} value={req.id}>
                            {req.code} · {req.title}（已批 ¥{req.totalEstimatedAmount.toLocaleString()}）
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 2. 归属项目与多项目比例分摊 */}
                    <div className="p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="font-medium text-slate-800">
                          归属核算项目 / WBS
                          {govProfile.requireProjectOrCostCenter && (
                            <span className="ml-1.5 text-amber-700">（{govProfile.shortLabel}必选）</span>
                          )}
                        </label>
                        {state.projects.length >= 2 && (
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(draft.enableProjectAllocation)}
                              onChange={(e) => {
                                const enabled = e.target.checked;
                                if (enabled) {
                                  const p1 = draft.projectId || state.projects[0].id;
                                  const p2 =
                                    state.projects.find((p) => p.id !== p1)?.id ||
                                    state.projects[1].id;
                                  updateDraft({
                                    enableProjectAllocation: true,
                                    projectId: p1,
                                    projectAllocations: [
                                      {
                                        projectId: p1,
                                        ratio: 60,
                                        amount: Number(((draft.amount * 60) / 100).toFixed(2)),
                                      },
                                      {
                                        projectId: p2,
                                        ratio: 40,
                                        amount: Number(((draft.amount * 40) / 100).toFixed(2)),
                                      },
                                    ],
                                  });
                                } else {
                                  updateDraft({
                                    enableProjectAllocation: false,
                                    projectAllocations: undefined,
                                  });
                                }
                              }}
                              className="rounded border-slate-300"
                            />
                            启用多项目比例分摊
                          </label>
                        )}
                      </div>

                      {!draft.enableProjectAllocation ? (
                        <select
                          value={draft.projectId || ''}
                          onChange={(e) => updateDraft({ projectId: e.target.value || undefined })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                        >
                          <option value="">不指定具体项目（归属部门公共费用）</option>
                          {state.projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.code} · {p.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="space-y-2">
                          {(draft.projectAllocations || []).map((alloc, idx) => (
                            <div key={idx} className="flex flex-wrap items-center gap-2">
                              <select
                                value={alloc.projectId}
                                onChange={(e) => {
                                  const next = [...(draft.projectAllocations || [])];
                                  next[idx] = { ...next[idx], projectId: e.target.value };
                                  updateDraft({
                                    projectAllocations: next,
                                    projectId: next[0]?.projectId,
                                  });
                                }}
                                className="flex-1 min-w-[180px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                              >
                                {state.projects.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.code} · {p.name}
                                  </option>
                                ))}
                              </select>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={1}
                                  max={99}
                                  value={alloc.ratio}
                                  onChange={(e) => {
                                    const rawVal = Math.max(1, Math.min(99, Number(e.target.value) || 0));
                                    const next = [...(draft.projectAllocations || [])];
                                    if (next.length === 2) {
                                      const otherIdx = idx === 0 ? 1 : 0;
                                      const otherRatio = 100 - rawVal;
                                      next[idx] = {
                                        ...next[idx],
                                        ratio: rawVal,
                                        amount: Number(((draft.amount * rawVal) / 100).toFixed(2)),
                                      };
                                      next[otherIdx] = {
                                        ...next[otherIdx],
                                        ratio: otherRatio,
                                        amount: Number(
                                          (draft.amount - next[idx].amount).toFixed(2)
                                        ),
                                      };
                                    } else {
                                      next[idx] = {
                                        ...next[idx],
                                        ratio: rawVal,
                                        amount: Number(((draft.amount * rawVal) / 100).toFixed(2)),
                                      };
                                    }
                                    updateDraft({ projectAllocations: next });
                                  }}
                                  className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-right font-mono tabular-nums text-xs"
                                />
                                <span className="text-slate-500">%</span>
                              </div>
                              <span className="w-24 text-right font-mono tabular-nums text-slate-700">
                                ¥{alloc.amount.toLocaleString()}
                              </span>
                            </div>
                          ))}
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            分摊合计：
                            {(draft.projectAllocations || []).reduce((s, a) => s + a.ratio, 0)}% · ¥
                            {draft.amount.toLocaleString()}（财务制证时自动按比例拆分借方科目）
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 3. 一票拆多笔明细（如酒店含早/住宿拆餐饮） */}
                    <div className="p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={draft.amount <= 10}
                            checked={Boolean(draft.enableInvoiceSplit)}
                            onChange={(e) => {
                              const enabled = e.target.checked;
                              if (enabled) {
                                const suggested = Math.min(
                                  Math.max(10, Math.round(draft.amount * 0.25)),
                                  Math.max(10, draft.amount - 10)
                                );
                                updateDraft({
                                  enableInvoiceSplit: true,
                                  splitSecondAmount: draft.splitSecondAmount || suggested,
                                  splitSecondCategoryId: draft.splitSecondCategoryId || 'cat-meal',
                                  splitSecondNote:
                                    draft.splitSecondNote || '同票拆分：酒店含早/附带餐饮',
                                });
                              } else {
                                updateDraft({
                                  enableInvoiceSplit: false,
                                  splitSecondAmount: undefined,
                                });
                              }
                            }}
                            className="rounded border-slate-300"
                          />
                          一票拆多笔明细（如一张酒店票中拆出早餐/餐饮，单票严格防重守恒）
                        </label>
                      </div>

                      {draft.enableInvoiceSplit && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                          <div>
                            <label className="block text-[11px] text-slate-500">拆出金额（元）</label>
                            <input
                              type="number"
                              min={1}
                              max={Math.max(1, draft.amount - 1)}
                              step="0.01"
                              value={draft.splitSecondAmount || ''}
                              onChange={(e) =>
                                updateDraft({
                                  splitSecondAmount: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono tabular-nums text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500">第二笔费用性质</label>
                            <select
                              value={draft.splitSecondCategoryId || 'cat-meal'}
                              onChange={(e) =>
                                updateDraft({ splitSecondCategoryId: e.target.value })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                            >
                              {SPLIT_SECOND_CATEGORIES.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500">拆分用途说明</label>
                            <input
                              type="text"
                              value={draft.splitSecondNote || ''}
                              onChange={(e) => updateDraft({ splitSecondNote: e.target.value })}
                              placeholder="如：酒店早餐费"
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div className="sm:col-span-3 text-[11px] font-mono tabular-nums text-slate-600">
                            {(() => {
                              const s2 = Number(draft.splitSecondAmount || 0);
                              const s1 = Number((draft.amount - s2).toFixed(2));
                              return s1 > 0 && s2 > 0
                                ? `票面守恒：主明细（${draft.categoryPlainName}）¥${s1.toLocaleString()} + 拆出明细 ¥${s2.toLocaleString()} = 总计 ¥${draft.amount.toLocaleString()}（下一步将按 ¥${s1.toLocaleString()} 核验主类标准）`
                                : '请输入大于 0 且小于票面总额的拆出金额';
                            })()}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 4. 冲销个人未核销借款（存在借款余额时出现） */}
                    {openAdvanceTotal > 0 && (
                      <div className="p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(draft.enableAdvanceOffset)}
                              onChange={(e) => {
                                const enabled = e.target.checked;
                                updateDraft({
                                  enableAdvanceOffset: enabled,
                                  advanceOffsetAmount: enabled
                                    ? Math.min(draft.amount, openAdvanceTotal)
                                    : 0,
                                });
                              }}
                              className="rounded border-slate-300"
                            />
                            冲销个人未核销借款（当前待还 ¥{openAdvanceTotal.toLocaleString()}）
                          </label>
                          {draft.enableAdvanceOffset && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft({
                                  advanceOffsetAmount: Math.min(draft.amount, openAdvanceTotal),
                                })
                              }
                              className="text-[11px] font-medium text-blue-600 hover:underline"
                            >
                              按上限全额冲销
                            </button>
                          )}
                        </div>
                        {draft.enableAdvanceOffset && (
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-500">本次冲销</span>
                              <input
                                type="number"
                                min={0}
                                max={Math.min(draft.amount, openAdvanceTotal)}
                                step="0.01"
                                value={draft.advanceOffsetAmount || 0}
                                onChange={(e) =>
                                  updateDraft({
                                    advanceOffsetAmount: Math.max(
                                      0,
                                      Math.min(
                                        Number(e.target.value) || 0,
                                        Math.min(draft.amount, openAdvanceTotal)
                                      )
                                    ),
                                  })
                                }
                                className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-right font-mono tabular-nums text-xs"
                              />
                              <span className="text-slate-500">元</span>
                            </div>
                            <span className="font-mono tabular-nums text-blue-700">
                              预计实际打款净额：¥
                              {Math.max(
                                0,
                                Number((draft.amount - (draft.advanceOffsetAmount || 0)).toFixed(2))
                              ).toLocaleString()}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* 5. 外企反腐与外部招待合规声明（外企合规模式或涉及商务招待时出现） */}
                    {(govProfile.requireMncComplianceDeclaration ||
                      draft.categoryId === 'cat-hospitality') && (
                      <div className="p-3.5 space-y-2">
                        <div className="font-medium text-slate-800">
                          反商业贿赂与外部人员合规声明
                          {govProfile.requireMncComplianceDeclaration &&
                            draft.categoryId === 'cat-hospitality' && (
                              <span className="ml-1.5 text-amber-700">（外企合规必填）</span>
                            )}
                        </div>
                        <input
                          type="text"
                          value={draft.mncExternalOrgTitle || ''}
                          onChange={(e) =>
                            updateDraft({ mncExternalOrgTitle: e.target.value })
                          }
                          placeholder="外部来宾单位与职务（如：某商业银行信息科技部 总经理）"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800"
                        />
                        <label className="inline-flex items-start gap-2 text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.mncComplianceConfirmed)}
                            onChange={(e) =>
                              updateDraft({ mncComplianceConfirmed: e.target.checked })
                            }
                            className="mt-0.5 rounded border-slate-300"
                          />
                          <span>
                            我声明本次招待/外部业务支出未涉及政府官员不当利益输送，符合公司反商业贿赂及 FCPA 合规准则。
                          </span>
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <div className="text-xs text-slate-500">
                  发票凭证：{draft.hasInvoice ? `已准备 ${draft.vouchers.length} 份` : '暂未上传（下一步会告诉您是否必须）'}
                </div>
                <button
                  type="button"
                  onClick={handleGoStep2}
                  disabled={draft.minimalQuestions.length > 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  下一步：帮我检查能不能报销
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== 第二步：系统主动解释规则，告诉员工应该怎么办 ==================== */}
      {step === 2 && draft && explanation && (
        <div className="space-y-5">
          {/* 核心判断卡片：清晰回答 5 个员工最关心的问题 */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                  explanation.outcome === 'A_PASS'
                    ? 'bg-emerald-50 text-emerald-600'
                    : explanation.outcome === 'D_NOT_ALLOWED'
                    ? 'bg-rose-50 text-rose-600'
                    : explanation.outcome === 'E_UNCOVERED_OR_CONFLICT'
                    ? 'bg-indigo-50 text-indigo-600'
                    : explanation.outcome === 'CORP_CARD_NOT_REIMBURSEMENT'
                    ? 'bg-slate-100 text-slate-700'
                    : 'bg-amber-50 text-amber-600'
                }`}
              >
                {explanation.outcome === 'A_PASS' && <ShieldCheck className="h-6 w-6" />}
                {explanation.outcome === 'B_MISSING_MATERIAL' && <Paperclip className="h-6 w-6" />}
                {explanation.outcome === 'C_OVER_STANDARD' && <AlertTriangle className="h-6 w-6" />}
                {explanation.outcome === 'D_NOT_ALLOWED' && <Ban className="h-6 w-6" />}
                {explanation.outcome === 'E_UNCOVERED_OR_CONFLICT' && <HelpCircle className="h-6 w-6" />}
                {explanation.outcome === 'CORP_CARD_NOT_REIMBURSEMENT' && <CreditCard className="h-6 w-6" />}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500">
                  制度检查结论 · {explanation.canReimburseLabel}
                </div>
                <h2 className="mt-0.5 text-lg font-semibold text-slate-900">
                  {explanation.headline}
                </h2>
                <p className="mt-1 text-sm text-slate-600">{explanation.subheadline}</p>
              </div>
            </div>

            {/* 标准 vs 实际对比区 */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
              <div>
                <div className="text-xs text-slate-500">公司允许的标准</div>
                <div className="mt-1 text-sm font-semibold text-slate-900">
                  {explanation.companyStandardSummary}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">您本次的实际情况</div>
                <div className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                  {explanation.actualSummary}
                </div>
              </div>
              <div className="sm:col-span-2 border-t border-slate-200/80 pt-3">
                <div className="text-xs text-slate-500">为什么会得到这个判断</div>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">
                  {explanation.whyExplanation}
                </p>
                {explanation.governanceNotice && (
                  <p className="mt-2 text-xs text-slate-600">
                    <span className="font-medium text-slate-800">
                      当前企业治理模式（{govProfile.shortLabel}）：
                    </span>
                    {explanation.governanceNotice}
                    {explanation.availableBudgetAmount !== undefined && (
                      <span className="ml-1.5 font-mono tabular-nums font-medium text-slate-800">
                        · 部门可用预算余量 ¥{explanation.availableBudgetAmount.toLocaleString()}
                      </span>
                    )}
                  </p>
                )}
              </div>
            </div>

            {/* 多模态票面风险线索提示（仅辅助核验，最终结论仍由上方确定性规则引擎裁决） */}
            {draft.vouchers.some((v) => v.riskSignals && v.riskSignals.length > 0) && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                  <span>多模态票面风险线索提示（供您与财务复核）</span>
                </div>
                <div className="space-y-1.5">
                  {draft.vouchers.flatMap((v) =>
                    (v.riskSignals || []).map((sig, idx) => (
                      <div
                        key={`${v.id}-s2-sig-${idx}`}
                        className={`rounded-lg border bg-white px-3 py-2 ${
                          sig.level === 'high'
                            ? 'border-rose-200 text-rose-800'
                            : 'border-amber-200 text-amber-900'
                        }`}
                      >
                        <div className="font-medium">
                          {v.fileName} · [{sig.category}] {sig.message}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* 确定性反欺诈与明细风控预检提示 */}
            {explanation.fraudSignals && explanation.fraudSignals.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-sm font-semibold text-rose-900">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-rose-600 shrink-0" />
                    <span>风控体检命中 {explanation.fraudSignals.length} 项异常特征（将转入人工复核）</span>
                  </span>
                </div>
                <div className="divide-y divide-rose-200/70">
                  {explanation.fraudSignals.map((sig) => (
                    <div key={sig.id} className="py-2 first:pt-0 last:pb-0 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-rose-900 inline-flex items-center gap-1.5">
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                              sig.severity === 'block' || sig.severity === 'high'
                                ? 'bg-rose-600'
                                : 'bg-amber-500'
                            }`}
                          />
                          <span>
                            [{sig.code}] {sig.title}
                          </span>
                        </span>
                        {sig.suggestedExclusionAmount && sig.suggestedExclusionAmount > 0 && (
                          <span className="font-semibold text-rose-700 tabular-nums">
                            建议剔除 ¥{sig.suggestedExclusionAmount.toLocaleString()}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-700 leading-relaxed">{sig.detail}</p>
                      <div className="text-slate-500">
                        依据字段：{sig.evidenceField} · 建议：{sig.suggestedAction}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 路径 B：缺少材料/必选治理项 -> 现场一键补齐，补齐后立刻重算进入正常流程 */}
            {explanation.outcome === 'B_MISSING_MATERIAL' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
                <div className="text-sm font-semibold text-amber-950">还缺少以下材料或必要信息</div>
                {explanation.missingMaterials.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-amber-200/80 bg-white p-3.5 text-xs space-y-2.5"
                  >
                    <div className="font-medium text-slate-900">{m.label}</div>
                    <p className="text-slate-600">{m.whyRequired}</p>
                    {m.actionType === 'upload_invoice' ? (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          ref={step2FileInputRef}
                          type="file"
                          multiple
                          accept=".pdf,.png,.jpg,.jpeg,.webp,.xml,.ofd"
                          className="hidden"
                          onChange={(e) => void handleFilesAdded(e.target.files, 2)}
                        />
                        <button
                          type="button"
                          disabled={isParsingVoucher}
                          onClick={() => step2FileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
                        >
                          {isParsingVoucher ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          {isParsingVoucher ? '正在识别发票…' : '立即上传电子发票'}
                        </button>
                        <button
                          type="button"
                          onClick={handleStep2QuickAttachSample}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                          一键模拟补传已开好的电子发票
                        </button>
                      </div>
                    ) : m.actionType === 'select_request' ? (
                      <div className="space-y-2 pt-1">
                        <select
                          value={draft.expenseRequestId || ''}
                          onChange={(e) => {
                            const reqId = e.target.value || undefined;
                            const matchedReq = approvedRequests.find((r) => r.id === reqId);
                            updateDraft({
                              expenseRequestId: reqId,
                              soePostHocException: false,
                              projectId: matchedReq?.projectId || draft.projectId,
                            });
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                        >
                          <option value="">请选择一条已审批通过的事前费用申请...</option>
                          {approvedRequests.map((req) => (
                            <option key={req.id} value={req.id}>
                              {req.code} · {req.title}（已批 ¥{req.totalEstimatedAmount.toLocaleString()}）
                            </option>
                          ))}
                        </select>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span>若属紧急公务未能提前立项，可转入主管事后补单例外审批：</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft({
                                soePostHocException: true,
                                exceptionReason:
                                  draft.exceptionReason ||
                                  '因客户现场临时紧急安排未能提前立项，现补交事后例外审批说明',
                              })
                            }
                            className="font-medium text-blue-700 hover:underline whitespace-nowrap"
                          >
                            无事前申请，改走事后补单例外审批 →
                          </button>
                        </div>
                      </div>
                    ) : m.actionType === 'select_project' ? (
                      <select
                        value={draft.projectId || ''}
                        onChange={(e) => updateDraft({ projectId: e.target.value || undefined })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                      >
                        <option value="">请选择归属的成本中心 / 项目 WBS 编码...</option>
                        {state.projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} · {p.name}
                          </option>
                        ))}
                      </select>
                    ) : m.actionType === 'confirm_mnc_compliance' ? (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          value={draft.mncExternalOrgTitle || ''}
                          onChange={(e) => updateDraft({ mncExternalOrgTitle: e.target.value })}
                          placeholder="外部来宾单位与职务（如：中汇数科银行 信息技术部总经理）"
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                        />
                        <label className="inline-flex items-start gap-2 text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.mncComplianceConfirmed)}
                            onChange={(e) =>
                              updateDraft({ mncComplianceConfirmed: e.target.checked })
                            }
                            className="mt-0.5 rounded border-slate-300"
                          />
                          <span>
                            我声明本次外部招待符合公司反商业贿赂及 FCPA 合规要求，无不当利益输送。
                          </span>
                        </label>
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={draft.guestList}
                        onChange={(e) => updateDraft({ guestList: e.target.value })}
                        placeholder="请输入客户单位与被招待人姓名（例如：中汇数科银行 张总、李经理）"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 超标个人补差价（Flexible Co-pay）二选一通道：民企突出极速自付，国企/外企列示四列对照 */}
            {explanation.coPayEligible && (explanation.suggestedCoPayAmount || 0) > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      本笔消费超出公司政策标准，请选择处理方式
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {explanation.governanceCoPayMode === 'agile_highlight'
                        ? '民企敏捷模式：选择个人承担超标差额即可跳过例外特批，按限额极速入账。'
                        : '按当前治理模式要求，个人补差价将完整记录票面原额、政策限额、个人承担差额与企业实报金额供审计留痕。'}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-amber-800 tabular-nums">
                    超标差额 ¥{(explanation.suggestedCoPayAmount || 0).toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft({
                        acceptOverStandardCoPay: true,
                        employeeCoPayAmount: explanation.suggestedCoPayAmount || 0,
                      })
                    }
                    className={`text-left rounded-xl border p-4 transition-colors ${
                      draft.acceptOverStandardCoPay
                        ? 'border-teal-600 bg-teal-50/50'
                        : explanation.governanceCoPayMode === 'agile_highlight'
                        ? 'border-teal-300 bg-teal-50/20 hover:bg-teal-50/40'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            draft.acceptOverStandardCoPay ? 'bg-teal-600' : 'bg-slate-300'
                          }`}
                        />
                        <span>个人自付超标差额</span>
                      </span>
                      <span className="text-xs font-semibold text-teal-700">
                        {explanation.governanceCoPayMode === 'agile_highlight'
                          ? '推荐极速通道'
                          : '免超标例外'}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                      个人承担超标部分{' '}
                      <strong className="text-slate-900 tabular-nums">
                        ¥{(explanation.suggestedCoPayAmount || 0).toLocaleString()}
                      </strong>
                      ，企业按标准实报{' '}
                      <strong className="text-teal-800 tabular-nums">
                        ¥
                        {Math.max(
                          0,
                          Number(
                            (draft.amount - (explanation.suggestedCoPayAmount || 0)).toFixed(2)
                          )
                        ).toLocaleString()}
                      </strong>
                      ，直接按合规单据流转。
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateDraft({
                        acceptOverStandardCoPay: false,
                        employeeCoPayAmount: 0,
                      })
                    }
                    className={`text-left rounded-xl border p-4 transition-colors ${
                      !draft.acceptOverStandardCoPay
                        ? 'border-amber-500 bg-amber-50/50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            !draft.acceptOverStandardCoPay ? 'bg-amber-600' : 'bg-slate-300'
                          }`}
                        />
                        <span>按原金额申请例外特批</span>
                      </span>
                      <span className="text-xs font-medium text-amber-800">需主管裁量</span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                      按消费总额{' '}
                      <strong className="text-slate-900 tabular-nums">
                        ¥{draft.amount.toLocaleString()}
                      </strong>{' '}
                      提交超标例外说明，由直属主管及财务依据业务原因审慎审批。
                    </p>
                  </button>
                </div>

                {/* 国企强控 / 外企合规（以及所有已勾选自付场景）展示四列核定对照与费用结算明细 */}
                {(explanation.coPayApplied ||
                  explanation.governanceCoPayMode === 'strict_four_column') && (
                  <div className="border-t border-slate-200 pt-4 space-y-3">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                      <div className="border-r border-slate-100 pr-2 last:border-r-0">
                        <div className="text-slate-500">票面原额</div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                          ¥{draft.amount.toLocaleString()}
                        </div>
                      </div>
                      <div className="border-r border-slate-100 pr-2 last:border-r-0">
                        <div className="text-slate-500">政策限额</div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                          ¥{(explanation.standardLimitTotal || 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="border-r border-slate-100 pr-2 last:border-r-0">
                        <div className="text-slate-500">个人承担差额</div>
                        <div className="mt-1 text-sm font-semibold text-amber-800 tabular-nums">
                          ¥
                          {(explanation.coPayApplied
                            ? explanation.employeeCoPayAmount || 0
                            : explanation.suggestedCoPayAmount || 0
                          ).toLocaleString()}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">企业实报金额</div>
                        <div className="mt-1 text-sm font-semibold text-teal-800 tabular-nums">
                          ¥
                          {(explanation.coPayApplied
                            ? explanation.reimbursableAmount ?? draft.amount
                            : Math.max(
                                0,
                                Number(
                                  (
                                    draft.amount - (explanation.suggestedCoPayAmount || 0)
                                  ).toFixed(2)
                                )
                              )
                          ).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    {explanation.coPayApplied && (
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/50 text-xs">
                        {(() => {
                          const coPay = explanation.employeeCoPayAmount || 0;
                          const enterpriseAmt =
                            explanation.reimbursableAmount ??
                            Math.max(0, Number((draft.amount - coPay).toFixed(2)));
                          const rawOffset = draft.enableAdvanceOffset
                            ? draft.advanceOffsetAmount || 0
                            : 0;
                          const clampedOffset = Math.min(rawOffset, enterpriseAmt);
                          const netPayable = Math.max(
                            0,
                            Number((enterpriseAmt - clampedOffset).toFixed(2))
                          );
                          return (
                            <>
                              <div className="flex items-center justify-between px-3.5 py-2">
                                <span className="text-slate-600">消费总额</span>
                                <span className="font-medium text-slate-900 tabular-nums">
                                  ¥{draft.amount.toLocaleString()}
                                </span>
                              </div>
                              <div className="flex items-center justify-between px-3.5 py-2">
                                <span className="text-slate-600">员工自付差额（不计入企业预算与总账）</span>
                                <span className="font-medium text-amber-800 tabular-nums">
                                  - ¥{coPay.toLocaleString()}
                                </span>
                              </div>
                              <div className="flex items-center justify-between px-3.5 py-2">
                                <span className="text-slate-600">冲销个人借款</span>
                                <span className="font-medium text-slate-800 tabular-nums">
                                  {clampedOffset > 0 ? `- ¥${clampedOffset.toLocaleString()}` : '¥0'}
                                </span>
                              </div>
                              <div className="flex items-center justify-between px-3.5 py-2.5 bg-white rounded-b-lg">
                                <span className="font-semibold text-slate-900">
                                  预计实付到账（企业实报净额）
                                </span>
                                <span className="text-sm font-bold text-teal-800 tabular-nums">
                                  ¥{netPayable.toLocaleString()}
                                </span>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 路径 C：超出公司标准 / 事后补单例外 -> 清晰展示超标金额 + 现场填写例外说明 */}
            {explanation.outcome === 'C_OVER_STANDARD' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-amber-950">
                    {draft.soePostHocException
                      ? '填写事后补单原因，即可提交主管例外审批'
                      : '填写超标原因，即可申请例外审批'}
                  </div>
                  {explanation.overageAmount !== undefined && explanation.overageAmount > 0 && (
                    <span className="text-xs font-semibold text-amber-800 tabular-nums">
                      超出标准 ¥{explanation.overageAmount.toLocaleString()}
                      {explanation.overageUnit && explanation.overageUnit !== '单'
                        ? `/${explanation.overageUnit}`
                        : ''}
                    </span>
                  )}
                </div>
                <textarea
                  value={draft.exceptionReason}
                  onChange={(e) => updateDraft({ exceptionReason: e.target.value })}
                  rows={2}
                  placeholder={
                    draft.soePostHocException
                      ? '请简短说明未能提前提交事前申请的客观原因'
                      : '请简短说明为什么超过公司标准（例如：客户现场附近协议酒店满房，临时入住周边商务酒店）'
                  }
                  className="w-full rounded-lg border border-amber-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-500">常用说明参考：</span>
                  {(draft.soePostHocException
                    ? [
                        '因客户临时召集紧急交付评审，未能提前走完事前审批流程',
                        '突发运维故障需立即赶赴现场处置，现补充事后例外审批说明',
                      ]
                    : [
                        '北京展会高峰期间协议酒店满房，已选择距客户最近的商务酒店',
                        '客户临时调整会议地点，为保障按时参会就近入住',
                      ]
                  ).map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => updateDraft({ exceptionReason: tpl })}
                      className="rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-slate-700 hover:bg-amber-50 transition-colors"
                    >
                      {tpl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 路径 D：不允许报销 -> 合规说明与可行替代建议 */}
            {explanation.outcome === 'D_NOT_ALLOWED' && explanation.alternativeAdvice && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 text-xs leading-relaxed text-rose-900">
                <div className="font-semibold">处理建议</div>
                <p className="mt-1">{explanation.alternativeAdvice}</p>
              </div>
            )}

            {/* 路径 E：公司制度未覆盖或规则冲突 -> 转交财务规则负责人，不猜测 */}
            {explanation.outcome === 'E_UNCOVERED_OR_CONFLICT' && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 space-y-3">
                {escalatedTicket ? (
                  <div className="space-y-2 text-sm text-indigo-950">
                    <div className="flex items-center gap-2 font-semibold text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      已成功转交给财务规则负责人（{escalatedTicket.ruleOwnerName}）
                    </div>
                    <p className="text-xs text-slate-700">
                      确认单号：<span className="font-medium tabular-nums">{escalatedTicket.code}</span>。
                      财务确认口径后，会在首页“我的报销进度”与“我的消息”第一时间通知您。
                    </p>
                    <div className="pt-1 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setActivePage('emp-home')}
                        className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                      >
                        返回首页查看进展
                      </button>
                      <button
                        type="button"
                        onClick={handleResetNew}
                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        发起另一笔报销
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-indigo-950">
                      <div className="font-semibold">下一步：转交财务规则负责人确认</div>
                      <p className="mt-0.5 text-indigo-800">
                        将自动附带您的费用描述与金额发送给 {explanation.ruleOwnerName}，由财务给出正式答复。
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleEscalateToRuleOwner}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-medium text-white shadow-sm hover:bg-indigo-700"
                    >
                      <Send className="h-3.5 w-3.5" />
                      转交 {explanation.ruleOwnerName} 确认
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 企业卡防护引导 */}
            {explanation.outcome === 'CORP_CARD_NOT_REIMBURSEMENT' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-600">{explanation.alternativeAdvice}</p>
                <button
                  type="button"
                  onClick={() => setActivePage('emp-expenses')}
                  className="rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-teal-800"
                >
                  去“我的费用”查看公司卡记录
                </button>
              </div>
            )}

            {/* 制度来源与适用版本（真实回溯 state.policies，禁止编造） */}
            {explanation.matchedCitations.length > 0 && (
              <div className="space-y-2 border-t border-slate-100 pt-4">
                <div className="text-xs font-medium text-slate-500">
                  本次判断依据的公司制度来源与版本
                </div>
                <div className="space-y-2">
                  {explanation.matchedCitations.map((c) => (
                    <div
                      key={`${c.policyId}-${c.policyCode}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-medium text-slate-900">《{c.policyName}》</span>
                        <span className="ml-2 text-slate-500">
                          版本 {c.version} · 编号 {c.policyCode} · 生效日 {c.effectiveDate}
                        </span>
                      </div>
                      <span className="text-slate-600">{c.standardText}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 下一步行动提示 */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                返回修改信息
              </button>

              {explanation.canSubmit && (
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  disabled={
                    explanation.requiresExceptionReason && !draft.exceptionReason.trim()
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {explanation.requiresExceptionReason
                    ? '下一步：核对并提交例外审批'
                    : '下一步：确认并提交'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 第三步：确认并提交（仅 5 项清晰确认） ==================== */}
      {step === 3 && draft && explanation && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">请确认您的报销信息</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              系统已为您生成报销单，核对以下 5 项内容无误后即可提交。
            </p>
          </div>

          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
            <div className="flex items-center justify-between px-5 py-3.5 text-sm">
              <dt className="text-slate-500">1. 费用金额</dt>
              <dd className="font-semibold text-slate-900 tabular-nums">
                ¥{draft.amount.toLocaleString()}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
              <dt className="shrink-0 text-slate-500">2. 费用用途</dt>
              <dd className="text-right font-medium text-slate-900">
                {draft.categoryPlainName}（{draft.merchant}）
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
              <dt className="shrink-0 text-slate-500">3. 业务背景</dt>
              <dd className="text-right text-slate-800">
                {draft.plainPurpose}
                {draft.matchedEventLabel ? ` · 关联「${draft.matchedEventLabel}」` : ''}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
              <dt className="shrink-0 text-slate-500">4. 关联凭证</dt>
              <dd className="text-right text-slate-800">
                {draft.vouchers.length > 0
                  ? draft.vouchers.map((v) => v.fileName).join('、')
                  : '已核验'}
              </dd>
            </div>
            {draft.expenseRequestId && (
              <div className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                <dt className="shrink-0 text-slate-500">关联事前申请</dt>
                <dd className="text-right text-slate-800">
                  {(() => {
                    const req = state.expenseRequests.find((r) => r.id === draft.expenseRequestId);
                    return req ? `${req.code} · ${req.title}` : draft.expenseRequestId;
                  })()}
                </dd>
              </div>
            )}
            {(draft.enableProjectAllocation && draft.projectAllocations && draft.projectAllocations.length >= 2) ? (
              <div className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                <dt className="shrink-0 text-slate-500">多项目分摊</dt>
                <dd className="text-right text-slate-800 font-mono tabular-nums text-xs">
                  {draft.projectAllocations
                    .map((a) => {
                      const p = state.projects.find((x) => x.id === a.projectId);
                      return `${p?.code || a.projectId} ${a.ratio}% (¥${a.amount.toLocaleString()})`;
                    })
                    .join(' / ')}
                </dd>
              </div>
            ) : draft.projectId ? (
              <div className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                <dt className="shrink-0 text-slate-500">归属核算项目</dt>
                <dd className="text-right text-slate-800">
                  {(() => {
                    const p = state.projects.find((x) => x.id === draft.projectId);
                    return p ? `${p.code} · ${p.name}` : draft.projectId;
                  })()}
                </dd>
              </div>
            ) : null}
            {draft.enableInvoiceSplit && draft.splitSecondAmount && draft.splitSecondAmount > 0 && (
              <div className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                <dt className="shrink-0 text-slate-500">一票拆多笔</dt>
                <dd className="text-right text-slate-800 font-mono tabular-nums text-xs">
                  {draft.categoryPlainName} ¥
                  {Number((draft.amount - draft.splitSecondAmount).toFixed(2)).toLocaleString()} +{' '}
                  {SPLIT_SECOND_CATEGORIES.find((c) => c.id === draft.splitSecondCategoryId)
                    ?.label || '拆出明细'}{' '}
                  ¥{draft.splitSecondAmount.toLocaleString()}
                </dd>
              </div>
            )}
            {explanation.requiresExceptionReason && (
              <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm bg-amber-50/50">
                <dt className="shrink-0 text-amber-800">
                  {draft.soePostHocException ? '事后补单说明' : '超标说明'}
                </dt>
                <dd className="text-right text-amber-950">{draft.exceptionReason}</dd>
              </div>
            )}
            {(() => {
              const coPay = explanation.coPayApplied ? explanation.employeeCoPayAmount || 0 : 0;
              const enterpriseAmt = Math.max(0, Number((draft.amount - coPay).toFixed(2)));
              const rawOffset = draft.enableAdvanceOffset ? draft.advanceOffsetAmount || 0 : 0;
              const clampedOffset = Math.min(rawOffset, enterpriseAmt);
              const netPayable = Math.max(0, Number((enterpriseAmt - clampedOffset).toFixed(2)));
              return (
                <>
                  {coPay > 0 && (
                    <div className="flex items-center justify-between gap-4 px-5 py-3 text-sm bg-teal-50/40">
                      <dt className="shrink-0 text-teal-900">超标个人自付差额（已确认）</dt>
                      <dd className="text-right font-semibold text-amber-800 tabular-nums">
                        - ¥{coPay.toLocaleString()}
                        {explanation.standardLimitTotal !== undefined && (
                          <span className="ml-2 text-xs font-normal text-slate-500">
                            （政策限额 ¥{explanation.standardLimitTotal.toLocaleString()}）
                          </span>
                        )}
                      </dd>
                    </div>
                  )}
                  <div className="px-5 py-4 bg-white rounded-b-xl space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>消费总额</span>
                      <span className="tabular-nums text-slate-800">
                        ¥{draft.amount.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>员工自付差额</span>
                      <span className="tabular-nums text-amber-800">
                        {coPay > 0 ? `- ¥${coPay.toLocaleString()}` : '¥0'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>冲销个人借款</span>
                      <span className="tabular-nums text-slate-800">
                        {clampedOffset > 0 ? `- ¥${clampedOffset.toLocaleString()}` : '¥0'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-base">
                      <div>
                        <dt className="font-semibold text-slate-900">
                          5. 预计实付到账（企业实报净额）
                        </dt>
                        {coPay > 0 && (
                          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            企业承担与预算占用基数：¥{enterpriseAmt.toLocaleString()}
                          </div>
                        )}
                      </div>
                      <dd className="text-xl font-bold text-teal-800 tabular-nums">
                        ¥{netPayable.toLocaleString()}
                      </dd>
                    </div>
                  </div>
                </>
              );
            })()}
          </dl>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 flex items-center justify-between">
            <span>
              提交后下一步：由 <strong className="text-slate-900">{explanation.estimatedApproverName}</strong>（{explanation.estimatedApproverRole}）处理
            </span>
            <span className="text-slate-500">{explanation.budgetSummary}</span>
          </div>

          {submitError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              返回上一步
            </button>
            <button
              type="button"
              onClick={handleConfirmSubmit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-6 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-teal-800"
            >
              <CheckCircle2 className="h-4 w-4" />
              确认提交报销
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
