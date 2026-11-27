import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FilePlus2,
  GitBranch,
  RotateCcw,
  Scissors,
  Send,
  ShieldAlert,
  ShieldCheck,
  Split,
  Upload,
  XCircle,
} from 'lucide-react';
import { PageHeader, StatusLabel, formatCNY } from '../../components/ui/CommonUI';
import { checkReimbursementCompliance } from '../../engines/ruleEngine';
import { getPaymentStatusMeta, getReimbursementStatusMeta } from '../../engines/workflowEngine';
import { usePlatform } from '../../store/PlatformContext';

export const MyReimbursementsPage: React.FC = () => {
  const {
    state,
    createReimbursementDraftFromEvent,
    updateExpenseItem,
    splitExpenseItemByInvoice,
    attachMatchedSimulatedInvoice,
    submitReimbursement,
    withdrawReimbursement,
    switchRole,
    setActivePage,
    openTraceModal,
  } = usePlatform();

  const myReimbursements =
    state.currentRole === 'employee'
      ? state.reimbursements.filter((r) => r.applicantId === state.currentUserId)
      : state.reimbursements;

  const readyEvents = state.businessEvents.filter((evt) => {
    const ownerOk = state.currentRole === 'employee' ? evt.ownerId === state.currentUserId : true;
    const hasUnsubmitted = state.expenseItems.some(
      (i) =>
        i.businessEventId === evt.id &&
        !i.reimbursementId &&
        i.spendMode !== 'corporate_card' &&
        i.spendMode !== 'supplier_ap' &&
        !['card_pending', 'card_accounted', 'ap_booked'].includes(i.status)
    );
    return ownerOk && hasUnsubmitted;
  });

  const [selectedId, setSelectedId] = useState<string>(myReimbursements[0]?.id || '');
  const [hasChecked, setHasChecked] = useState<boolean>(true);
  const [exceptionChecked, setExceptionChecked] = useState<boolean>(false);
  const [exceptionReason, setExceptionReason] = useState<string>(
    '出差期间客户园区周边展会满房，就近入住商务酒店并完成关键客户接待，申请例外审批。'
  );
  const [excludedItemIds, setExcludedItemIds] = useState<string[]>([]);
  const [splitTargetItemId, setSplitTargetItemId] = useState<string | null>(null);
  const [splitAmountInput, setSplitAmountInput] = useState<number>(180);
  const [splitSecondCatId, setSplitSecondCatId] = useState<string>('cat-meal');
  const [splitSecondNote, setSplitSecondNote] = useState<string>('同票拆分：酒店含早/工作餐分摊');

  const activeRbm = myReimbursements.find((r) => r.id === selectedId) || myReimbursements[0];

  const allRbmItems = useMemo(
    () =>
      activeRbm
        ? state.expenseItems.filter((i) => activeRbm.expenseItemIds.includes(i.id))
        : [],
    [activeRbm, state.expenseItems]
  );

  const selectedItems = allRbmItems.filter((i) => !excludedItemIds.includes(i.id));
  const applicant = activeRbm
    ? state.employees.find((e) => e.id === activeRbm.applicantId) || state.employees[0]
    : state.employees[0];
  const budget = activeRbm
    ? state.budgets.find((b) => b.id === activeRbm.budgetId)
    : undefined;
  const req = activeRbm
    ? state.expenseRequests.find((r) => r.id === activeRbm.expenseRequestId)
    : undefined;
  const event = activeRbm
    ? state.businessEvents.find((e) => e.id === activeRbm.businessEventId)
    : undefined;
  const activePayment = activeRbm
    ? state.payments.find((p) => p.reimbursementId === activeRbm.id)
    : undefined;

  const reservation = req
    ? state.budgetReservations.find((br) => br.id === req.budgetReservationId)
    : undefined;
  const remainingReserved =
    reservation && (reservation.status === 'active' || reservation.status === 'partially_settled')
      ? Math.max(0, reservation.reservedAmount - reservation.settledAmount - reservation.releasedAmount)
      : 0;

  const checkReport = useMemo(() => {
    if (!activeRbm) return null;
    return checkReimbursementCompliance({
      items: selectedItems,
      employee: applicant,
      budget,
      requestReservedAmount: remainingReserved,
      policies: state.policies,
      categories: state.categories,
      invoices: state.invoices,
      reimbursement: activeRbm,
    });
  }, [
    activeRbm,
    selectedItems,
    applicant,
    budget,
    remainingReserved,
    state.policies,
    state.categories,
    state.invoices,
  ]);

  const isEditable = activeRbm && (activeRbm.status === 'draft' || activeRbm.status === 'need_info');
  const canWithdraw =
    activeRbm &&
    !['paid', 'archived', 'withdrawn', 'rejected'].includes(activeRbm.status);

  const handleGenerateDraft = (eventId: string) => {
    const draft = createReimbursementDraftFromEvent(eventId);
    if (draft) {
      setSelectedId(draft.id);
      setExcludedItemIds([]);
      setHasChecked(true);
    }
  };

  const togglePartialExclude = (itemId: string) => {
    setExcludedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const handleQuickAttachInvoice = (itemId: string) => {
    attachMatchedSimulatedInvoice(itemId);
    setHasChecked(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="我的报销"
        subtitle="自动汇总业务事件产生的费用生成报销草稿；提交前执行规则引擎合规检查，提前发现超标、缺票与重复发票问题。"
      />

      {/* 可一键生成报销草稿的已完成出差事件 */}
      {readyEvents.length > 0 && (
        <div className="bg-white border border-blue-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-blue-800">
              系统发现 {readyEvents.length} 项已完成且有待报销费用的业务事件
            </div>
            <div className="text-xs text-slate-600 mt-0.5">
              点击右侧按钮即可自动汇总机票、酒店、打车、餐饮和招待费用并生成报销草稿，无需手工录入。
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {readyEvents.map((evt) => {
              const cnt = state.expenseItems.filter(
                (i) =>
                  i.businessEventId === evt.id &&
                  !i.reimbursementId &&
                  i.spendMode !== 'corporate_card' &&
                  i.spendMode !== 'supplier_ap' &&
                  !['card_pending', 'card_accounted', 'ap_booked'].includes(i.status)
              ).length;
              const existingBatchCount = state.reimbursements.filter(
                (r) => r.businessEventId === evt.id && r.status !== 'withdrawn' && r.status !== 'rejected'
              ).length;
              return (
                <button
                  key={evt.id}
                  onClick={() => handleGenerateDraft(evt.id)}
                  className="px-3.5 py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>
                    {existingBatchCount > 0 ? `第 ${existingBatchCount + 1} 批报销：` : '汇总'}《
                    {evt.title.slice(0, 12)}...》({cnt}笔)
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 左侧报销单列表 */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {myReimbursements.map((rbm) => {
            const meta = getReimbursementStatusMeta(rbm.status);
            const pay = state.payments.find((p) => p.reimbursementId === rbm.id);
            const payMeta = getPaymentStatusMeta(pay);
            const isSel = activeRbm?.id === rbm.id;
            return (
              <button
                key={rbm.id}
                onClick={() => {
                  setSelectedId(rbm.id);
                  setExcludedItemIds([]);
                  setHasChecked(true);
                }}
                className={`w-full text-left p-4 transition-colors ${
                  isSel ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-slate-500">{rbm.code}</span>
                  <StatusLabel label={meta.label} tone={meta.tone} />
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1">{rbm.title}</div>
                <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-slate-400">付款：</span>
                    <StatusLabel label={payMeta.label} tone={payMeta.tone} />
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {formatCNY(rbm.totalAmount)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* 右侧报销详情与事前合规检查 */}
        <div className="lg:col-span-8 space-y-5">
          {activeRbm && checkReport ? (
            <>
              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
                <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono">{activeRbm.code}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <span className="text-slate-400">报销状态：</span>
                        <StatusLabel
                          label={getReimbursementStatusMeta(activeRbm.status).label}
                          tone={getReimbursementStatusMeta(activeRbm.status).tone}
                        />
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <span className="text-slate-400">付款状态：</span>
                        <StatusLabel
                          label={getPaymentStatusMeta(activePayment).label}
                          tone={getPaymentStatusMeta(activePayment).tone}
                        />
                      </span>
                      <span>·</span>
                      <span>预计付款：{activeRbm.expectedPayDate}</span>
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 mt-1">{activeRbm.title}</h2>
                    <div className="text-xs text-slate-500 mt-1">
                      源业务事件：{event?.code} {event?.title} · 预算池：{budget?.name}（可用余额{' '}
                      <span className="font-mono tabular-nums font-medium text-slate-800">
                        {formatCNY(checkReport.budgetImpact.availableBefore)}
                      </span>
                      ）
                    </div>
                    {activePayment?.status === 'failed' && (
                      <div className="mt-2.5 p-2.5 rounded border border-rose-200 bg-rose-50/70 text-xs text-rose-800">
                        报销单已审核入账，但银企付款失败（{activePayment.failReason}）。原预算占用已保持锁定，请通知资金出纳核验银行卡信息并重新发起付款。
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={() => openTraceModal(activeRbm.businessEventId)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 inline-flex items-center gap-1"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      <span>全链路追溯</span>
                    </button>
                    {canWithdraw && (
                      <button
                        onClick={() =>
                          withdrawReimbursement(
                            activeRbm.id,
                            '员工主动撤销重编，保留并恢复关联事前预算占用'
                          )
                        }
                        className="px-3 py-1.5 text-xs font-medium text-rose-700 border border-rose-200 bg-white hover:bg-rose-50 rounded-md inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>撤销报销（恢复占用）</span>
                      </button>
                    )}
                    {activeRbm.status === 'pending_finance' && (
                      <button
                        onClick={() => {
                          switchRole('finance', true);
                          setActivePage('fin-audit');
                        }}
                        className="px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md inline-flex items-center gap-1"
                      >
                        <span>切财务视角审核</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 报销进度条 */}
                <div className="px-5 py-3.5 bg-slate-50/70">
                  <div className="grid grid-cols-6 gap-2 text-center text-[11px]">
                    {['草稿预检', '业务审批', '财务审核', '会计核算', '银企付款', '归档闭环'].map(
                      (stepLabel, idx) => {
                        const curIdx = getReimbursementStatusMeta(activeRbm.status).stepIndex;
                        const done = curIdx > idx;
                        const current = curIdx === idx;
                        return (
                          <div key={stepLabel} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full ${
                                done
                                  ? 'bg-emerald-600'
                                  : current
                                  ? 'bg-blue-700'
                                  : 'bg-slate-200'
                              }`}
                            />
                            <div
                              className={
                                done
                                  ? 'text-emerald-700 font-medium'
                                  : current
                                  ? 'text-blue-700 font-semibold'
                                  : 'text-slate-400'
                              }
                            >
                              {stepLabel}
                            </div>
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>

                {/* 费用明细编辑与标准对照表 */}
                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-900">
                      费用明细清单（{selectedItems.length}/{allRbmItems.length} 笔纳入本次报销）
                    </h3>
                    <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                      本次报销总额：{formatCNY(selectedItems.reduce((s, i) => s + i.amount, 0))}
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {allRbmItems.map((item) => {
                      const inv = state.invoices.find((i) => i.id === item.invoiceId);
                      const isExcluded = excludedItemIds.includes(item.id);
                      const itemIssues = checkReport.issues.filter((iss) => iss.itemId === item.id);

                      return (
                        <div
                          key={item.id}
                          className={`p-4 space-y-3 ${isExcluded ? 'bg-slate-50 opacity-60' : 'bg-white'}`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              {isEditable && (
                                <input
                                  type="checkbox"
                                  checked={!isExcluded}
                                  onChange={() => togglePartialExclude(item.id)}
                                  title="取消勾选可实现部分报销"
                                  className="mt-1 rounded border-slate-300"
                                />
                              )}
                              <div>
                                <div className="flex items-center gap-2 text-xs text-slate-500">
                                  <span className="font-mono">{item.code}</span>
                                  <span>·</span>
                                  <span>{item.city}</span>
                                  <span>·</span>
                                  <span className="font-mono">{item.incurredDate}</span>
                                  <span>·</span>
                                  <span>
                                    {item.quantity} {item.unitLabel}（均价{' '}
                                    {formatCNY(Math.round(item.amount / Math.max(1, item.quantity)))}/{item.unitLabel}）
                                  </span>
                                </div>
                                <div className="text-sm font-semibold text-slate-900 mt-0.5">
                                  {item.merchant}
                                </div>
                              </div>
                            </div>

                            <div className="text-right">
                              <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                                {formatCNY(item.amount)}
                              </div>
                              {inv ? (
                                <div
                                  className={`text-[11px] font-mono ${
                                    inv.verificationStatus === 'duplicate'
                                      ? 'text-rose-700 font-semibold'
                                      : 'text-emerald-700'
                                  }`}
                                >
                                  {inv.verificationStatus === 'duplicate'
                                    ? `重复发票 ${inv.invoiceNumber}`
                                    : `发票 ${inv.invoiceNumber}`}
                                </div>
                              ) : (
                                isEditable && item.categoryId !== 'cat-meal' && (
                                  <button
                                    onClick={() => handleQuickAttachInvoice(item.id)}
                                    className="mt-1 text-[11px] font-medium text-blue-700 hover:underline inline-flex items-center gap-1"
                                  >
                                    <Upload className="w-3 h-3" />
                                    <span>模拟补传数电发票</span>
                                  </button>
                                )
                              )}
                            </div>
                          </div>

                          {/* 可编辑字段（草稿/待补材料状态） */}
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                            <div>
                              <label className="block text-slate-400 mb-1">费用分类</label>
                              {isEditable ? (
                                <select
                                  value={item.categoryId}
                                  onChange={(e) =>
                                    updateExpenseItem(item.id, { categoryId: e.target.value })
                                  }
                                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                                >
                                  {state.categories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.name}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <div className="text-slate-800 font-medium">
                                  {state.categories.find((c) => c.id === item.categoryId)?.name}
                                </div>
                              )}
                            </div>

                            <div>
                              <label className="block text-slate-400 mb-1">关联项目</label>
                              {isEditable ? (
                                <select
                                  value={item.projectId || ''}
                                  onChange={(e) =>
                                    updateExpenseItem(item.id, {
                                      projectId: e.target.value || undefined,
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                                >
                                  <option value="">部门归口（无项目）</option>
                                  {state.projects.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.code} {p.name}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <div className="text-slate-800">
                                  {state.projects.find((p) => p.id === item.projectId)?.name || '部门归口'}
                                </div>
                              )}
                            </div>

                            <div>
                              <label className="block text-slate-400 mb-1">业务说明</label>
                              {isEditable ? (
                                <input
                                  value={item.businessNote}
                                  onChange={(e) =>
                                    updateExpenseItem(item.id, { businessNote: e.target.value })
                                  }
                                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                                />
                              ) : (
                                <div className="text-slate-700">{item.businessNote}</div>
                              )}
                            </div>

                            {item.categoryId === 'cat-hospitality' && (
                              <div className="md:col-span-3">
                                <label className="block text-slate-400 mb-1">
                                  客户招待对象与陪同人员名单（税务合规必填）
                                </label>
                                {isEditable ? (
                                  <div className="flex gap-2">
                                    <input
                                      value={item.guestNames || ''}
                                      onChange={(e) =>
                                        updateExpenseItem(item.id, { guestNames: e.target.value })
                                      }
                                      placeholder="例如：鹏城金融科技架构总监李总、技术经理王工等3位客户 + 张明、沈逸飞"
                                      className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded"
                                    />
                                    {!item.guestNames && (
                                      <button
                                        onClick={() =>
                                          updateExpenseItem(item.id, {
                                            guestNames:
                                              '李总(鹏城金融)、王架构师(鹏城金融)、周经理(鹏城金融)、张明、沈逸飞',
                                            guestCount: 5,
                                            quantity: 5,
                                          })
                                        }
                                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded whitespace-nowrap"
                                      >
                                        一键填充客户名单
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-slate-800">{item.guestNames || '未填写'}</div>
                                )}
                              </div>
                            )}

                            {/* 明细级高级分摊：一票拆多笔明细 + 单笔费用多项目分摊 */}
                            <div className="md:col-span-3 pt-2 border-t border-slate-100 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                                  {inv && (
                                    <span>
                                      凭证归属：发票 <span className="font-mono text-slate-700">{inv.invoiceNumber}</span>
                                      {state.expenseItems.filter((x) => x.invoiceId === inv.id).length > 1
                                        ? `（一票多明细：共 ${state.expenseItems.filter((x) => x.invoiceId === inv.id).length} 笔分摊，票面总额 ${formatCNY(inv.totalAmount)}）`
                                        : `（票面 ${formatCNY(inv.totalAmount)}）`}
                                    </span>
                                  )}
                                  {item.projectAllocations && item.projectAllocations.length > 1 && (
                                    <span className="text-blue-700 font-medium">
                                      多项目分摊：
                                      {item.projectAllocations
                                        .map((pa) => {
                                          const p = state.projects.find((pr) => pr.id === pa.projectId);
                                          return `${p?.code || pa.projectId} ${pa.ratio}% (${formatCNY(pa.amount)})`;
                                        })
                                        .join(' + ')}
                                    </span>
                                  )}
                                </div>

                                {isEditable && (
                                  <div className="flex flex-wrap items-center gap-2">
                                    {inv && item.amount > 50 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (splitTargetItemId === item.id) {
                                            setSplitTargetItemId(null);
                                          } else {
                                            setSplitTargetItemId(item.id);
                                            setSplitAmountInput(Math.min(180, Math.round(item.amount * 0.25)));
                                            setSplitSecondCatId(item.categoryId === 'cat-hotel' ? 'cat-meal' : 'cat-local-trans');
                                            setSplitSecondNote(`同票拆分（${inv.invoiceNumber} 附带项）`);
                                          }
                                        }}
                                        className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded inline-flex items-center gap-1"
                                      >
                                        <Scissors className="w-3 h-3" />
                                        <span>一票拆多笔明细</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (item.projectAllocations && item.projectAllocations.length > 1) {
                                          updateExpenseItem(item.id, { projectAllocations: undefined });
                                        } else {
                                          const primaryId = item.projectId || state.projects[0]?.id || 'proj-01';
                                          const secondaryId =
                                            state.projects.find((p) => p.id !== primaryId)?.id || 'proj-03';
                                          const amt1 = Number((item.amount * 0.6).toFixed(2));
                                          const amt2 = Number((item.amount - amt1).toFixed(2));
                                          updateExpenseItem(item.id, {
                                            projectAllocations: [
                                              { projectId: primaryId, ratio: 60, amount: amt1 },
                                              { projectId: secondaryId, ratio: 40, amount: amt2 },
                                            ],
                                          });
                                        }
                                      }}
                                      className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded inline-flex items-center gap-1"
                                    >
                                      <Split className="w-3 h-3" />
                                      <span>
                                        {item.projectAllocations && item.projectAllocations.length > 1
                                          ? '取消多项目分摊'
                                          : '启用多项目分摊 (60%/40%)'}
                                      </span>
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* 展开：一票拆多笔明细内联面板 */}
                              {isEditable && splitTargetItemId === item.id && inv && (
                                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                                  <div className="text-[11px] font-semibold text-slate-800">
                                    将发票 {inv.invoiceNumber}（当前明细 {formatCNY(item.amount)}）拆分为 2 笔独立费用明细（税额自动按比例分摊）：
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <div>
                                      <label className="block text-[11px] text-slate-500 mb-0.5">拆出金额 (CNY)</label>
                                      <input
                                        type="number"
                                        min={1}
                                        max={Math.max(1, item.amount - 1)}
                                        value={splitAmountInput}
                                        onChange={(e) => setSplitAmountInput(Number(e.target.value))}
                                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white font-mono text-xs"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[11px] text-slate-500 mb-0.5">第二笔费用类别</label>
                                      <select
                                        value={splitSecondCatId}
                                        onChange={(e) => setSplitSecondCatId(e.target.value)}
                                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                                      >
                                        {state.categories.map((c) => (
                                          <option key={c.id} value={c.id}>
                                            {c.name}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <div>
                                      <label className="block text-[11px] text-slate-500 mb-0.5">拆分说明</label>
                                      <input
                                        value={splitSecondNote}
                                        onChange={(e) => setSplitSecondNote(e.target.value)}
                                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                                      />
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between pt-1">
                                    <span className="text-[11px] text-slate-500 font-mono">
                                      拆分后：主明细 {formatCNY(Math.max(0, item.amount - splitAmountInput))} + 新明细 {formatCNY(splitAmountInput)} = {formatCNY(item.amount)}
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setSplitTargetItemId(null)}
                                        className="px-2.5 py-1 text-[11px] text-slate-600 hover:text-slate-900"
                                      >
                                        取消
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          splitExpenseItemByInvoice(
                                            item.id,
                                            splitAmountInput,
                                            splitSecondCatId,
                                            splitSecondNote
                                          );
                                          setSplitTargetItemId(null);
                                        }}
                                        className="px-3 py-1 text-[11px] font-medium bg-blue-700 hover:bg-blue-800 text-white rounded"
                                      >
                                        确认拆分同票明细
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* 展开：多项目分摊比例编辑 */}
                              {isEditable && item.projectAllocations && item.projectAllocations.length === 2 && (
                                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                                  <div>
                                    <label className="block text-[11px] text-slate-500 mb-0.5">主项目 ({item.projectAllocations[0].ratio}%)</label>
                                    <select
                                      value={item.projectAllocations[0].projectId}
                                      onChange={(e) => {
                                        const r1 = item.projectAllocations![0].ratio;
                                        const r2 = 100 - r1;
                                        const a1 = Number(((item.amount * r1) / 100).toFixed(2));
                                        updateExpenseItem(item.id, {
                                          projectAllocations: [
                                            { projectId: e.target.value, ratio: r1, amount: a1 },
                                            { projectId: item.projectAllocations![1].projectId, ratio: r2, amount: Number((item.amount - a1).toFixed(2)) },
                                          ],
                                        });
                                      }}
                                      className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                                    >
                                      {state.projects.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.code} {p.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-500 mb-0.5">副项目 ({item.projectAllocations[1].ratio}%)</label>
                                    <select
                                      value={item.projectAllocations[1].projectId}
                                      onChange={(e) => {
                                        const r1 = item.projectAllocations![0].ratio;
                                        const r2 = 100 - r1;
                                        const a1 = Number(((item.amount * r1) / 100).toFixed(2));
                                        updateExpenseItem(item.id, {
                                          projectAllocations: [
                                            { projectId: item.projectAllocations![0].projectId, ratio: r1, amount: a1 },
                                            { projectId: e.target.value, ratio: r2, amount: Number((item.amount - a1).toFixed(2)) },
                                          ],
                                        });
                                      }}
                                      className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                                    >
                                      {state.projects.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.code} {p.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-500 mb-0.5">主项目分摊比例 (%)</label>
                                    <input
                                      type="number"
                                      min={10}
                                      max={90}
                                      step={5}
                                      value={item.projectAllocations[0].ratio}
                                      onChange={(e) => {
                                        const r1 = Math.min(90, Math.max(10, Number(e.target.value) || 50));
                                        const r2 = 100 - r1;
                                        const a1 = Number(((item.amount * r1) / 100).toFixed(2));
                                        updateExpenseItem(item.id, {
                                          projectAllocations: [
                                            { projectId: item.projectAllocations![0].projectId, ratio: r1, amount: a1 },
                                            { projectId: item.projectAllocations![1].projectId, ratio: r2, amount: Number((item.amount - a1).toFixed(2)) },
                                          ],
                                        });
                                      }}
                                      className="w-full px-2 py-1 border border-slate-300 rounded bg-white font-mono text-xs"
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* 明细级规则检查提示 */}
                          {itemIssues.length > 0 && (
                            <div className="pt-2 border-t border-slate-100 space-y-1.5">
                              {itemIssues.map((iss) => (
                                <div
                                  key={iss.id}
                                  className={`text-xs flex items-start gap-2 ${
                                    iss.severity === 'block'
                                      ? 'text-rose-700'
                                      : iss.severity === 'exception_required'
                                      ? 'text-amber-800'
                                      : 'text-slate-600'
                                  }`}
                                >
                                  {iss.severity === 'block' ? (
                                    <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                  ) : (
                                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                  )}
                                  <div>
                                    <span className="font-semibold">[{iss.policyName}]</span> {iss.message}
                                    <span className="text-slate-500"> —— 建议：{iss.fixGuidance}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 提交前确定性规则自动检查报告 */}
              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
                <div className="p-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    {checkReport.isBlocked ? (
                      <ShieldAlert className="w-4 h-4 text-rose-600" />
                    ) : checkReport.requiresExceptionApproval ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    )}
                    <h3 className="text-sm font-semibold text-slate-900">
                      提交前规则引擎自动合规检查结果
                    </h3>
                  </div>
                  <button
                    onClick={() => setHasChecked(true)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                  >
                    重新执行合规检查
                  </button>
                </div>

                {hasChecked && (
                  <div className="p-5 space-y-4">
                    {checkReport.issues.length === 0 ? (
                      <div className="flex items-start gap-2.5 text-xs text-emerald-800 bg-emerald-50/70 border border-emerald-200 rounded-md p-3.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold">全部制度、发票查重与预算校验通过</div>
                          <div className="mt-0.5 text-emerald-700">
                            本单符合低风险快捷审核条件，提交后财务可一键批量通过并加速付款。
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {checkReport.issues.map((iss) => (
                          <div
                            key={iss.id}
                            className={`p-3.5 rounded-md border text-xs ${
                              iss.severity === 'block'
                                ? 'bg-rose-50/50 border-rose-200'
                                : 'bg-amber-50/50 border-amber-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`font-semibold ${
                                  iss.severity === 'block' ? 'text-rose-800' : 'text-amber-900'
                                }`}
                              >
                                {iss.severity === 'block' ? '【阻断提交】' : '【允许例外审批】'}
                                {iss.categoryName} · {iss.policyName}
                              </span>
                              <span className="font-mono text-slate-500">{iss.policyCode}</span>
                            </div>
                            <div className="text-slate-800 mt-1">{iss.message}</div>
                            <div className="text-slate-600 mt-1">修正指引：{iss.fixGuidance}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* 例外审批申请区 */}
                    {isEditable && checkReport.requiresExceptionApproval && !checkReport.isBlocked && (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2.5 text-xs">
                        <label className="flex items-center gap-2 font-semibold text-slate-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={exceptionChecked}
                            onChange={(e) => setExceptionChecked(e.target.checked)}
                            className="rounded border-slate-300"
                          />
                          <span>我已知晓上述超标准/超预算风险，申请发起管理层例外审批</span>
                        </label>
                        {exceptionChecked && (
                          <textarea
                            rows={2}
                            value={exceptionReason}
                            onChange={(e) => setExceptionReason(e.target.value)}
                            placeholder="请填写客观业务原因，供部门总监与财务审核参考..."
                            className="w-full px-3 py-2 border border-slate-300 rounded bg-white text-xs"
                          />
                        )}
                      </div>
                    )}

                    {/* 提交操作栏 */}
                    {isEditable && (
                      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs text-slate-500">
                          {checkReport.isBlocked
                            ? '存在缺少发票/名单或重复发票阻断项，请先在上方补全后再提交。'
                            : checkReport.requiresExceptionApproval && !exceptionChecked
                            ? '请勾选“申请发起管理层例外审批”并填写理由后提交。'
                            : excludedItemIds.length > 0
                            ? `当前已取消勾选 ${excludedItemIds.length} 笔明细，将按“部分报销”提交。`
                            : '校验就绪，提交后将实时流转至财务审核工作台。'}
                        </div>
                        <button
                          disabled={
                            checkReport.isBlocked ||
                            (checkReport.requiresExceptionApproval && !exceptionChecked) ||
                            selectedItems.length === 0
                          }
                          onClick={() =>
                            submitReimbursement(activeRbm.id, {
                              exceptionRequested: checkReport.requiresExceptionApproval && exceptionChecked,
                              exceptionReason: exceptionChecked ? exceptionReason : undefined,
                              isPartial: excludedItemIds.length > 0,
                              selectedItemIds: selectedItems.map((i) => i.id),
                            })
                          }
                          className="px-5 py-2.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            {checkReport.requiresExceptionApproval
                              ? '附例外审批提交报销'
                              : '确认提交报销单'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-400">
              请从左侧选择一笔报销单，或点击上方按钮从已完成出差事件一键汇总生成报销草稿。
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
