import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  FileCheck2,
  GitBranch,
  Link2,
  Loader2,
  Play,
  Plus,
  Receipt,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react';
import { PageHeader, StatusLabel, formatCNY } from '../../components/ui/CommonUI';
import {
  ParsedAIExpensePlan,
  SIMULATED_OCR_TEMPLATES,
  SimulatedOCRTemplate,
  parseNaturalLanguageRequest,
} from '../../engines/aiEngine';
import { getNextStepHintForRequest, getRequestStatusMeta } from '../../engines/workflowEngine';
import { AiExecutionSource, parseExpenseIntentWithFallback } from '../../services/aiClient';
import { usePlatform } from '../../store/PlatformContext';

export const ExpenseRequestsPage: React.FC = () => {
  const {
    state,
    submitExpenseRequestFromPlan,
    submitHospitalityRequest,
    submitSoftwareSubscription,
    submitQuickDailyExpense,
    submitProcurementRequest,
    simulateTripExpenses,
    cancelExpenseRequest,
    createReimbursementDraftFromEvent,
    setActivePage,
    switchRole,
    openTraceModal,
  } = usePlatform();

  const requests =
    state.currentRole === 'employee'
      ? state.expenseRequests.filter((r) => r.applicantId === state.currentUserId)
      : state.expenseRequests;

  const [selectedId, setSelectedId] = useState<string>(requests[0]?.id || '');
  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<'travel' | 'hospitality' | 'software' | 'daily' | 'procurement'>('travel');
  const [smartPrompt, setSmartPrompt] = useState(
    '我下周去北京出差三天，拜访两个客户，需要预订机票和酒店。'
  );
  const [inlinePlan, setInlinePlan] = useState<ParsedAIExpensePlan | null>(null);
  const [isSmartFilling, setIsSmartFilling] = useState(false);
  const [inlineAiStatus, setInlineAiStatus] = useState<{
    source: AiExecutionSource;
    notice?: string;
  } | null>(null);

  // 业务招待表单状态
  const [hospCustomer, setHospCustomer] = useState('华东智算中心（张总一行）');
  const [hospAttendees, setHospAttendees] = useState('客户方：张伟(CTO)、李琳(采购总监)；我方：张明、陈志远');
  const [hospCount, setHospCount] = useState(4);
  const [hospPurpose, setHospPurpose] = useState('年度核心项目合同签约前商务沟通与方案答疑');
  const [hospVenue, setHospVenue] = useState('上海陆家嘴新荣记商务包间');
  const [hospCity, setHospCity] = useState('上海');
  const [hospDate, setHospDate] = useState('2026-11-28');
  const [hospAmount, setHospAmount] = useState(1120);
  const [hospEvidence, setHospEvidence] = useState('已附客户日程邀约记录及拜访签报编号 CRM-2026-881');

  // 软件采购及订阅表单状态
  const [swName, setSwName] = useState('Figma Enterprise 设计协同席位');
  const [swVendor, setSwVendor] = useState('Figma Inc. / 中国区授权代理商');
  const [swReason, setSwReason] = useState('研发与产品团队协同评审及高保真原型交付必需工具');
  const [swSeats, setSwSeats] = useState(10);
  const [swCycle, setSwCycle] = useState<'monthly' | 'quarterly' | 'annual'>('annual');
  const [swAmount, setSwAmount] = useState(4800);
  const [swRenewalDate, setSwRenewalDate] = useState('2027-11-25');
  const [swPayMode, setSwPayMode] = useState<'personal_advance' | 'corporate_pay'>('corporate_pay');

  // 日常办公极速报销状态
  const [dailyCatId, setDailyCatId] = useState('cat-office');
  const [dailyMerchant, setDailyMerchant] = useState('京东企业购（办公文具与白板耗材）');
  const [dailyAmount, setDailyAmount] = useState(218);
  const [dailyDate, setDailyDate] = useState('2026-11-25');
  const [dailyNote, setDailyNote] = useState('华东销售团队月度客户演示白板笔、打印纸及文件夹采买');
  const [dailyHasInvoice, setDailyHasInvoice] = useState(true);
  const [selectedProjId, setSelectedProjId] = useState<string>(state.projects[0]?.id || '');

  // 采购事前申请表单状态（V1.2 P1-7）
  const [prTitle, setPrTitle] = useState('华东研发集群安全渗透与等保测评采购');
  const [prSupplierId, setPrSupplierId] = useState(state.suppliers[0]?.id || '');
  const [prAmount, setPrAmount] = useState(28000);
  const [prPurpose, setPrPurpose] = useState('年度核心系统安全合规测评，审批通过后转为正式采购合同（复用同一预算占用）');
  const [prStart, setPrStart] = useState('2026-11-26');
  const [prEnd, setPrEnd] = useState('2027-02-26');

  const activeReq = requests.find((r) => r.id === selectedId) || requests[0];

  const currentUser =
    state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];

  const handleOpenCreateModal = (mode: 'travel' | 'hospitality' | 'software' | 'daily' | 'procurement' = 'travel') => {
    setCreateMode(mode);
    if (mode === 'procurement' && !prSupplierId && state.suppliers[0]) {
      setPrSupplierId(state.suppliers[0].id);
    }
    const parsed = parseNaturalLanguageRequest({
      prompt: smartPrompt,
      employee: currentUser,
      employees: state.employees,
      organizations: state.organizations,
      projects: state.projects,
      budgets: state.budgets,
      policies: state.policies,
    });
    setInlinePlan(parsed);
    setInlineAiStatus({ source: 'fallback_local', notice: '已按本地规则预填，点击“智能填表”可调用实时模型解析' });
    setCreateOpen(true);
  };

  const handleInlineSmartFill = async () => {
    if (!smartPrompt.trim() || isSmartFilling) return;
    setIsSmartFilling(true);
    try {
      const { plan: parsed, source, notice } = await parseExpenseIntentWithFallback({
        prompt: smartPrompt,
        employee: currentUser,
        employees: state.employees,
        organizations: state.organizations,
        projects: state.projects,
        budgets: state.budgets,
        policies: state.policies,
        categories: state.categories,
        pocApprovalConfig: state.pocApprovalConfig,
      });
      setInlinePlan(parsed);
      setInlineAiStatus({ source, notice });
    } finally {
      setIsSmartFilling(false);
    }
  };

  const handleSubmitInlineRequest = () => {
    if (createMode === 'travel') {
      if (!inlinePlan) return;
      const { request } = submitExpenseRequestFromPlan(inlinePlan);
      setSelectedId(request.id);
      setCreateOpen(false);
    } else if (createMode === 'hospitality') {
      const { request } = submitHospitalityRequest({
        customerCompany: hospCustomer,
        attendees: hospAttendees,
        attendeeCount: Math.max(1, hospCount),
        purpose: hospPurpose,
        venue: hospVenue,
        city: hospCity,
        eventDate: hospDate,
        estimatedAmount: Math.max(1, hospAmount),
        projectId: selectedProjId || undefined,
        evidenceNote: hospEvidence,
      });
      setSelectedId(request.id);
      setCreateOpen(false);
    } else if (createMode === 'software') {
      const { request } = submitSoftwareSubscription({
        softwareName: swName,
        vendorName: swVendor,
        reason: swReason,
        seatCount: Math.max(1, swSeats),
        billingCycle: swCycle,
        amount: Math.max(1, swAmount),
        renewalDate: swRenewalDate,
        paymentMode: swPayMode,
        projectId: selectedProjId || undefined,
      });
      setSelectedId(request.id);
      setCreateOpen(false);
    } else if (createMode === 'procurement') {
      const created = submitProcurementRequest({
        title: prTitle,
        supplierId: prSupplierId || state.suppliers[0]?.id || '',
        departmentId: currentUser.departmentId,
        legalEntityId: currentUser.legalEntityId,
        projectId: selectedProjId || undefined,
        estimatedAmount: Math.max(1, prAmount),
        purpose: prPurpose,
        startDate: prStart,
        endDate: prEnd,
      });
      if (created) {
        setSelectedId(created.id);
        setCreateOpen(false);
      }
    } else {
      submitQuickDailyExpense({
        categoryId: dailyCatId,
        merchant: dailyMerchant,
        amount: Math.max(1, dailyAmount),
        incurredDate: dailyDate,
        note: dailyNote,
        projectId: selectedProjId || undefined,
        hasInvoice: dailyHasInvoice,
      });
      setCreateOpen(false);
      setActivePage('emp-reimbursements');
    }
  };

  const applicant = activeReq
    ? state.employees.find((e) => e.id === activeReq.applicantId)
    : undefined;
  const dept = activeReq
    ? state.organizations.find((o) => o.id === activeReq.departmentId)
    : undefined;
  const event = activeReq
    ? state.businessEvents.find((e) => e.id === activeReq.businessEventId)
    : undefined;
  const project = activeReq
    ? state.projects.find((p) => p.id === activeReq.projectId)
    : undefined;
  const budget = activeReq
    ? state.budgets.find((b) => b.id === activeReq.budgetId)
    : undefined;
  const reservation = activeReq
    ? state.budgetReservations.find((br) => br.id === activeReq.budgetReservationId)
    : undefined;
  const approvals = activeReq
    ? state.approvals.filter((a) => a.targetId === activeReq.id)
    : [];
  const appliedPolicies = activeReq
    ? (activeReq.policySnapshot?.policies || state.policies).filter((p) =>
        activeReq.appliedPolicyIds.includes(p.id)
      )
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="费用申请与通用业务发起"
        subtitle="统一业务对象支撑 4 大高频费用场景：差旅申请、业务招待、软件采购及订阅、日常办公极速报销，实时校验规则并占用预算。"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleOpenCreateModal('hospitality')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
            >
              + 业务招待
            </button>
            <button
              onClick={() => handleOpenCreateModal('software')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
            >
              + 软件采购/订阅
            </button>
            <button
              onClick={() => handleOpenCreateModal('procurement')}
              className="px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-md whitespace-nowrap"
            >
              + 采购事前申请
            </button>
            <button
              onClick={() => handleOpenCreateModal('daily')}
              className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md whitespace-nowrap"
            >
              + 日常小额极速报销
            </button>
            <button
              onClick={() => handleOpenCreateModal('travel')}
              className="px-4 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新建差旅申请</span>
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 左侧申请列表 */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {requests.map((req) => {
            const st = getRequestStatusMeta(req.status);
            const emp = state.employees.find((e) => e.id === req.applicantId);
            const isSel = activeReq?.id === req.id;
            return (
              <button
                key={req.id}
                onClick={() => setSelectedId(req.id)}
                className={`w-full text-left p-4 transition-colors ${
                  isSel ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-slate-500">{req.code}</span>
                  <StatusLabel label={st.label} tone={st.tone} />
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1">{req.title}</div>
                <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {emp?.name} · {req.destinationCity} · {req.days}天
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {formatCNY(req.totalEstimatedAmount)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* 右侧申请详情（满足场景一全部字段展示要求） */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {activeReq ? (
            <>
              <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono">{activeReq.code}</span>
                    <span>·</span>
                    <StatusLabel
                      label={getRequestStatusMeta(activeReq.status).label}
                      tone={getRequestStatusMeta(activeReq.status).tone}
                    />
                    {activeReq.createdByAI && (
                      <>
                        <span>·</span>
                        <span className="text-blue-700 font-medium">AI 助手生成</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 mt-1">{activeReq.title}</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {getNextStepHintForRequest(activeReq)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => openTraceModal(activeReq.businessEventId)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 inline-flex items-center gap-1"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>全链路追溯</span>
                  </button>
                  {(activeReq.status === 'pending_approval' || activeReq.status === 'approved') &&
                    !event?.hasGeneratedExpenses && (
                      <button
                        onClick={() => cancelExpenseRequest(activeReq.id, '行程取消，主动释放预算')}
                        className="px-3 py-1.5 text-xs font-medium text-rose-700 border border-rose-200 hover:bg-rose-50 rounded-md inline-flex items-center gap-1"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>取消并释放预算</span>
                      </button>
                    )}
                </div>
              </div>

              {/* 快捷业务流转条 */}
              <div className="px-5 py-3.5 bg-slate-50/70 flex flex-wrap items-center gap-3">
                {activeReq.status === 'pending_approval' && (
                  <button
                    onClick={() => {
                      switchRole('manager', true);
                      setActivePage('mgr-approvals');
                    }}
                    className="px-3.5 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md inline-flex items-center gap-1.5"
                  >
                    <span>切换管理者视角审批此申请</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}

                {activeReq.status === 'approved' && !event?.hasGeneratedExpenses && (
                  <button
                    onClick={() => simulateTripExpenses(activeReq.id)}
                    className="px-3.5 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>模拟完成出差并自动生成消费与发票（机票/酒店/交通/餐饮/招待）</span>
                  </button>
                )}

                {event?.hasGeneratedExpenses && (
                  <button
                    onClick={() => {
                      createReimbursementDraftFromEvent(event.id);
                      setActivePage('emp-reimbursements');
                    }}
                    className="px-3.5 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md inline-flex items-center gap-1.5"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>前往汇总并提交报销</span>
                  </button>
                )}
              </div>

              {/* 申请核心属性网格 */}
              <div className="p-5 grid grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="text-slate-400">申请人</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {applicant?.name}（{applicant?.jobLevelLabel} · {dept?.name}）
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">出差地点</div>
                  <div className="font-medium text-slate-900 mt-0.5">{activeReq.destinationCity}</div>
                </div>
                <div>
                  <div className="text-slate-400">出差时间</div>
                  <div className="font-mono text-slate-900 mt-0.5">
                    {activeReq.startDate} ~ {activeReq.endDate}（{activeReq.days}天）
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">关联客户</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {event?.customerName || '内部业务'}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-slate-400">关联项目</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {project ? `${project.code} · ${project.name}` : '归口部门日常预算'}
                  </div>
                </div>
                <div className="col-span-2 md:col-span-3">
                  <div className="text-slate-400">申请事由 / 业务目的</div>
                  <div className="text-slate-800 mt-0.5 leading-relaxed">{activeReq.purpose}</div>
                </div>
                {activeReq.hospitalityMeta && (
                  <div className="col-span-2 md:col-span-3 p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
                    <div className="font-semibold text-slate-900">业务招待专项要素与合规证据</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                      <div>客户单位：{activeReq.hospitalityMeta.customerCompany}</div>
                      <div>招待地点：{activeReq.hospitalityMeta.venue}</div>
                      <div>
                        招待人数：{activeReq.hospitalityMeta.attendeeCount} 人 · 人均{' '}
                        <span className="font-mono font-semibold tabular-nums">
                          {formatCNY(
                            activeReq.totalEstimatedAmount /
                              Math.max(1, activeReq.hospitalityMeta.attendeeCount)
                          )}
                          /人
                        </span>
                      </div>
                      <div>标准对照：人均上限 {formatCNY(300)}/人</div>
                    </div>
                    <div className="text-slate-600">参与名单：{activeReq.hospitalityMeta.attendees}</div>
                    {activeReq.hospitalityMeta.evidenceNote && (
                      <div className="text-slate-600">真实性业务证据：{activeReq.hospitalityMeta.evidenceNote}</div>
                    )}
                  </div>
                )}
                {activeReq.subscriptionMeta && (
                  <div className="col-span-2 md:col-span-3 p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">软件采购及持续订阅专项信息</span>
                      {activeReq.subscriptionMeta.isDuplicateRenewal && (
                        <StatusLabel label="检测到疑似重复续费预警" tone="danger" />
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                      <div>软件与供应商：{activeReq.subscriptionMeta.softwareName}（{activeReq.subscriptionMeta.vendorName}）</div>
                      <div>
                        授权与周期：{activeReq.subscriptionMeta.seatCount} 席位 ·{' '}
                        {activeReq.subscriptionMeta.billingCycle === 'annual'
                          ? '按年订阅'
                          : activeReq.subscriptionMeta.billingCycle === 'quarterly'
                          ? '按季订阅'
                          : '按月订阅'}
                      </div>
                      <div>
                        支付方式：
                        {activeReq.subscriptionMeta.paymentMode === 'corporate_pay'
                          ? '企业对公支付'
                          : '员工个人垫付'}
                      </div>
                      <div className="font-mono">下次续费提醒日：{activeReq.subscriptionMeta.renewalDate}</div>
                    </div>
                  </div>
                )}
              </div>

              {/* 预计费用明细 */}
              <div className="p-5">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-semibold text-slate-900">预计交通、住宿及其他费用明细</h3>
                  <span className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                    合计 {formatCNY(activeReq.totalEstimatedAmount)}
                  </span>
                </div>
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 font-medium">预计费用项</th>
                      <th className="py-2 font-medium">费用标准依据</th>
                      <th className="py-2 font-medium text-right">预计金额</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeReq.estimatedBreakdown.map((b, idx) => (
                      <tr key={idx}>
                        <td className="py-2 font-medium text-slate-900">{b.label}</td>
                        <td className="py-2 text-slate-500">{b.standardHint}</td>
                        <td className="py-2 text-right font-mono tabular-nums font-medium text-slate-900">
                          {formatCNY(b.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 适用制度 + 预算占用 + 审批记录 */}
              <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div className="space-y-3">
                  <div className="font-semibold text-slate-900">适用费用制度</div>
                  <ul className="space-y-1.5 text-slate-600">
                    {appliedPolicies.map((p) => (
                      <li key={p.id}>
                        <span className="font-mono text-slate-500">{p.code}</span> · {p.name}
                        {p.limitAmount ? `（上限 ¥${p.limitAmount}/${p.limitUnit}）` : ''}
                      </li>
                    ))}
                  </ul>

                  <div className="pt-2 border-t border-slate-100">
                    <div className="font-semibold text-slate-900 mb-1.5">预算占用情况</div>
                    {budget && (
                      <div className="space-y-1 text-slate-600">
                        <div>预算池：{budget.name}</div>
                        <div className="font-mono tabular-nums">
                          本次占用：{formatCNY(reservation?.reservedAmount || 0)} · 已核销：
                          {formatCNY(reservation?.settledAmount || 0)} · 已释放：
                          {formatCNY(reservation?.releasedAmount || 0)}
                        </div>
                        <div className="font-mono tabular-nums text-slate-500">
                          预算当前可用余额：
                          {formatCNY(budget.totalAmount - budget.reservedAmount - budget.usedAmount)}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="font-semibold text-slate-900">审批记录 ({approvals.length})</div>
                  {approvals.map((a) => {
                    const approver = state.employees.find((e) => e.id === a.approverId);
                    return (
                      <div key={a.id} className="p-3 bg-slate-50 border border-slate-200/80 rounded-md">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-900">
                            {a.stepName} · {approver?.name}
                          </span>
                          <span
                            className={`font-medium ${
                              a.status === 'approved'
                                ? 'text-emerald-700'
                                : a.status === 'rejected'
                                ? 'text-rose-700'
                                : 'text-blue-700'
                            }`}
                          >
                            {a.status === 'approved'
                              ? '已通过'
                              : a.status === 'rejected'
                              ? '已驳回'
                              : '待审批'}
                          </span>
                        </div>
                        {a.comment && <div className="text-slate-600 mt-1">意见：{a.comment}</div>}
                        <div className="text-[11px] text-slate-400 font-mono mt-1">
                          {a.decidedAt || `发起于 ${a.createdAt}`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-xs text-slate-400">暂无申请单</div>
          )}
        </div>
      </div>

      {/* 统一多场景费用发起弹窗（差旅 / 业务招待 / 软件采购订阅 / 日常小额办公） */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="bg-white rounded-lg border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl divide-y divide-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">统一业务费用发起中心</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  全部 4 类业务费用共享同一套 BusinessEvent / ExpenseItem / Budget / Reimbursement 模型。
                </p>
              </div>
              <button
                onClick={() => setCreateOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-700"
              >
                关闭
              </button>
            </div>

            <div className="px-5 py-2.5 bg-slate-50 flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'travel', label: '1. 差旅申请（AI一句话）' },
                  { id: 'hospitality', label: '2. 业务招待申请' },
                  { id: 'software', label: '3. 软件采购及订阅' },
                  { id: 'procurement', label: '4. 供应商采购申请' },
                  { id: 'daily', label: '5. 日常小额办公直通' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCreateMode(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    createMode === tab.id
                      ? 'bg-teal-50 text-teal-800 border border-teal-300 font-semibold'
                      : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {createMode === 'travel' && inlinePlan && (
              <>
                <div className="p-5 bg-slate-50/70 space-y-2">
                  <div className="text-xs font-medium text-teal-800 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>一句话智能识别填充（可修改后点击识别）</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={smartPrompt}
                      onChange={(e) => setSmartPrompt(e.target.value)}
                      className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isSmartFilling || !smartPrompt.trim()}
                      onClick={handleInlineSmartFill}
                      className="px-3.5 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg shadow-xs transition-colors whitespace-nowrap inline-flex items-center gap-1.5"
                    >
                      {isSmartFilling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{isSmartFilling ? '识别中…' : '智能填表'}</span>
                    </button>
                  </div>
                  {inlineAiStatus && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 pt-0.5">
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                          inlineAiStatus.source === 'live_llm' ? 'bg-teal-600' : 'bg-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={
                          inlineAiStatus.source === 'live_llm'
                            ? 'text-teal-700 font-medium'
                            : 'text-slate-600'
                        }
                      >
                        {inlineAiStatus.source === 'live_llm' ? '实时模型模式' : '本地规则兜底模式'}
                      </span>
                      {inlineAiStatus.notice && (
                        <span className="text-slate-400 truncate">· {inlineAiStatus.notice}</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="p-5 space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <label className="block text-slate-500 mb-1">申请标题</label>
                      <input
                        value={inlinePlan.title}
                        onChange={(e) => setInlinePlan({ ...inlinePlan, title: e.target.value })}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">目的地与天数</label>
                      <div className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded font-medium text-slate-900">
                        {inlinePlan.destinationCity}（{inlinePlan.cityTier}）· {inlinePlan.days}天 ·{' '}
                        {inlinePlan.startDate} ~ {inlinePlan.endDate}
                      </div>
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">归属预算与可用余额</label>
                      <div className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded font-mono tabular-nums text-slate-900">
                        可用 {formatCNY(inlinePlan.budgetAvailable)} → 预占{' '}
                        <span className="text-blue-700 font-semibold">
                          {formatCNY(inlinePlan.totalEstimatedAmount)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="font-semibold text-slate-900 mb-2">
                      规则引擎自动匹配的预计费用项
                    </div>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                      {inlinePlan.breakdown.map((b, idx) => (
                        <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-medium text-slate-900">{b.label}</div>
                            <div className="text-[11px] text-slate-500">{b.standardHint}</div>
                          </div>
                          <span className="font-mono tabular-nums font-semibold text-slate-900">
                            {formatCNY(b.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="text-slate-600">
                    <span className="font-semibold text-slate-900">自动推荐审批路径：</span>
                    {inlinePlan.approvalPath
                      .map((s) => `${s.stepName}(${s.approverName})`)
                      .join(' → ')}
                  </div>
                </div>
              </>
            )}

            {createMode === 'hospitality' && (
              <div className="p-5 space-y-3.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">招待客户单位 *</label>
                    <input
                      value={hospCustomer}
                      onChange={(e) => setHospCustomer(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">招待城市与地点 *</label>
                    <div className="flex gap-2">
                      <input
                        value={hospCity}
                        onChange={(e) => setHospCity(e.target.value)}
                        className="w-20 px-2.5 py-1.5 border border-slate-300 rounded"
                      />
                      <input
                        value={hospVenue}
                        onChange={(e) => setHospVenue(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">招待日期</label>
                    <input
                      type="date"
                      value={hospDate}
                      onChange={(e) => setHospDate(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-600 mb-1">参与总人数 *</label>
                      <input
                        type="number"
                        min={1}
                        value={hospCount}
                        onChange={(e) => setHospCount(Math.max(1, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">预计费用 (元) *</label>
                      <input
                        type="number"
                        min={1}
                        value={hospAmount}
                        onChange={(e) => setHospAmount(Math.max(1, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                      />
                    </div>
                  </div>
                </div>
                <div className="px-3 py-2 rounded border border-slate-200 bg-slate-50 flex items-center justify-between font-mono tabular-nums">
                  <span className="font-sans text-slate-600">实时人均标准校验（制度上限 ¥300/人）：</span>
                  <span
                    className={
                      hospAmount / Math.max(1, hospCount) > 300
                        ? 'text-amber-700 font-semibold'
                        : 'text-emerald-700 font-semibold'
                    }
                  >
                    ¥{(hospAmount / Math.max(1, hospCount)).toFixed(0)}/人（
                    {hospAmount / Math.max(1, hospCount) > 300 ? '超标将自动路由例外审批' : '符合制度标准'}）
                  </span>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">招待人员名单（客户方及我方陪同人员，缺名单无法通过财务审核）*</label>
                  <input
                    value={hospAttendees}
                    onChange={(e) => setHospAttendees(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">招待目的与关联项目</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={hospPurpose}
                      onChange={(e) => setHospPurpose(e.target.value)}
                      className="px-3 py-1.5 border border-slate-300 rounded"
                    />
                    <select
                      value={selectedProjId}
                      onChange={(e) => setSelectedProjId(e.target.value)}
                      className="px-3 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="">不关联特定项目</option>
                      {state.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">业务真实性证据说明（CRM 拜访号 / 会议纪要 / 签约背景）</label>
                  <input
                    value={hospEvidence}
                    onChange={(e) => setHospEvidence(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded"
                  />
                </div>
              </div>
            )}

            {createMode === 'software' && (
              <div className="p-5 space-y-3.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">软件/SaaS 名称 *</label>
                    <input
                      value={swName}
                      onChange={(e) => setSwName(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">供应商名称 *</label>
                    <input
                      value={swVendor}
                      onChange={(e) => setSwVendor(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-600 mb-1">授权席位数</label>
                      <input
                        type="number"
                        min={1}
                        value={swSeats}
                        onChange={(e) => setSwSeats(Math.max(1, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">订阅周期</label>
                      <select
                        value={swCycle}
                        onChange={(e) => setSwCycle(e.target.value as 'monthly' | 'quarterly' | 'annual')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        <option value="monthly">按月订阅</option>
                        <option value="quarterly">按季订阅</option>
                        <option value="annual">年度订阅</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-600 mb-1">费用金额 (元) *</label>
                      <input
                        type="number"
                        min={1}
                        value={swAmount}
                        onChange={(e) => setSwAmount(Math.max(1, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">下次续费提醒日</label>
                      <input
                        type="date"
                        value={swRenewalDate}
                        onChange={(e) => setSwRenewalDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">支付与垫付方式</label>
                    <select
                      value={swPayMode}
                      onChange={(e) => setSwPayMode(e.target.value as 'personal_advance' | 'corporate_pay')}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="corporate_pay">企业对公付款（直接联动财务付款）</option>
                      <option value="personal_advance">员工个人垫付（后续归集报销）</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">归属项目</label>
                    <select
                      value={selectedProjId}
                      onChange={(e) => setSelectedProjId(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="">归属部门公摊</option>
                      {state.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">采购原因与重复续费说明（系统自动检测同部门同名软件重复续费）</label>
                  <input
                    value={swReason}
                    onChange={(e) => setSwReason(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded"
                  />
                </div>
              </div>
            )}

            {createMode === 'daily' && (
              <div className="p-5 space-y-3.5 text-xs">
                <div className="px-3.5 py-2.5 rounded border border-blue-200 bg-blue-50/60 text-blue-900">
                  <strong>小额日常费用极速通道：</strong>
                  办公用品、市内交通、通讯与工作餐费用<strong>免事前申请</strong>，一键生成业务事件、电子发票与报销单；单笔 ≤ ¥300 且凭证齐备自动标记为低风险快速通道，财务可一键批量放行。
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">费用类型</label>
                    <select
                      value={dailyCatId}
                      onChange={(e) => setDailyCatId(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      {state.categories
                        .filter((c) => ['cat-office', 'cat-local-trans', 'cat-telecom', 'cat-meal'].includes(c.id))
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.accountCode})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">商户/供应商名称 *</label>
                    <input
                      value={dailyMerchant}
                      onChange={(e) => setDailyMerchant(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">费用金额 (元) *</label>
                    <input
                      type="number"
                      min={1}
                      value={dailyAmount}
                      onChange={(e) => setDailyAmount(Math.max(1, Number(e.target.value)))}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">消费日期</label>
                    <input
                      type="date"
                      value={dailyDate}
                      onChange={(e) => setDailyDate(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">业务说明</label>
                  <input
                    value={dailyNote}
                    onChange={(e) => setDailyNote(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded"
                  />
                </div>
                <label className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={dailyHasInvoice}
                    onChange={(e) => setDailyHasInvoice(e.target.checked)}
                    className="accent-blue-700"
                  />
                  <span>同步自动关联模拟增值税电子发票（勾选后且 ≤ ¥300 触发低风险极速直通）</span>
                </label>
              </div>
            )}

            {createMode === 'procurement' && (
              <div className="p-5 space-y-3.5 text-xs">
                <div className="px-3.5 py-2.5 rounded border border-indigo-200 bg-indigo-50/70 text-indigo-900">
                  <strong>采购申请 → 采购合同无缝复用预算占用：</strong>
                  审批通过后可在“供应商与应付”模块登记正式合同时选择本采购申请，系统自动复用同一业务事件与预算占用，绝不重复扣减部门预算。
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 mb-1">采购申请标题 *</label>
                    <input
                      value={prTitle}
                      onChange={(e) => setPrTitle(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">拟合作供应商 *</label>
                    <select
                      value={prSupplierId}
                      onChange={(e) => setPrSupplierId(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      {state.suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} · {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">采购预估金额 (元) *</label>
                    <input
                      type="number"
                      min={1}
                      value={prAmount}
                      onChange={(e) => setPrAmount(Math.max(1, Number(e.target.value)))}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">预计开始日期</label>
                    <input
                      type="date"
                      value={prStart}
                      onChange={(e) => setPrStart(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">预计验收截止</label>
                    <input
                      type="date"
                      value={prEnd}
                      onChange={(e) => setPrEnd(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 mb-1">关联项目</label>
                    <select
                      value={selectedProjId}
                      onChange={(e) => setSelectedProjId(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="">归属部门日常预算</option>
                      {state.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 mb-1">采购事由与交付说明 *</label>
                    <input
                      value={prPurpose}
                      onChange={(e) => setPrPurpose(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="px-5 py-3.5 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                {createMode === 'travel' && inlinePlan
                  ? `合计预计占用 ¥${inlinePlan.totalEstimatedAmount.toLocaleString()}`
                  : createMode === 'hospitality'
                  ? `招待预计占用 ¥${hospAmount.toLocaleString()}（人均 ¥${(hospAmount / Math.max(1, hospCount)).toFixed(0)}）`
                  : createMode === 'software'
                  ? `软件订阅预计占用 ¥${swAmount.toLocaleString()}`
                  : createMode === 'procurement'
                  ? `采购事前申请预计占用 ¥${prAmount.toLocaleString()}（合同将复用本占用）`
                  : `日常费用实报 ¥${dailyAmount.toLocaleString()}（${dailyAmount <= 300 && dailyHasInvoice ? '满足小额快审条件' : '常规财务复核'}）`}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setCreateOpen(false)}
                  className="px-3.5 py-2 text-xs text-slate-600 bg-white border border-slate-300 rounded-md"
                >
                  取消
                </button>
                <button
                  onClick={handleSubmitInlineRequest}
                  className="px-4 py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {createMode === 'daily'
                      ? '立即生成并提交极速报销'
                      : '确认提交审批并占用预算'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const MyTransactionsPage: React.FC = () => {
  const {
    state,
    uploadSimulatedInvoice,
    linkUnmatchedTransaction,
    setActivePage,
  } = usePlatform();

  const [ocrModalOpen, setOcrModalOpen] = useState(false);
  const [selectedTpl, setSelectedTpl] = useState<SimulatedOCRTemplate>(SIMULATED_OCR_TEMPLATES[0]);
  const [targetEventId, setTargetEventId] = useState<string>(
    state.businessEvents.find((e) => e.ownerId === state.currentUserId && e.status !== 'settled')?.id || ''
  );
  const [targetItemId, setTargetItemId] = useState<string>('item-09');

  // 未关联消费补充弹窗状态
  const [linkingTxnId, setLinkingTxnId] = useState<string | null>(null);
  const [linkEventId, setLinkEventId] = useState<string>(
    state.businessEvents.find((e) => e.ownerId === state.currentUserId)?.id || 'evt-02'
  );
  const [linkCategoryId, setLinkCategoryId] = useState<string>('cat-local-trans');
  const [linkNote, setLinkNote] = useState<string>('深圳出差返程虹桥机场至公司打车');

  const myTxns =
    state.currentRole === 'employee'
      ? state.transactions.filter((t) => t.employeeId === state.currentUserId)
      : state.transactions;

  const missingInvoiceItems = state.expenseItems.filter(
    (i) => i.employeeId === state.currentUserId && !i.invoiceId && i.categoryId !== 'cat-meal'
  );

  const handleConfirmOCR = () => {
    uploadSimulatedInvoice(
      selectedTpl,
      targetItemId || undefined,
      targetItemId ? undefined : targetEventId || undefined
    );
    setOcrModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="我的消费"
        subtitle="自动归集企业商旅、企业商务卡、滴滴企业版及个人垫付交易，支持模拟 OCR 传票、自动分类与查重。"
        actions={
          <>
            <button
              onClick={() => setOcrModalOpen(true)}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>模拟 OCR 上传 / 导入电子发票</span>
            </button>
            <button
              onClick={() => setActivePage('emp-reimbursements')}
              className="px-3.5 py-2 text-xs font-medium text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-md whitespace-nowrap"
            >
              前往汇总报销
            </button>
          </>
        }
      />

      {/* 消费列表 */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="px-4 py-3 font-medium">交易流水 / 来源</th>
                <th className="px-4 py-3 font-medium">商户与消费城市</th>
                <th className="px-4 py-3 font-medium">自动分类</th>
                <th className="px-4 py-3 font-medium">关联业务事件</th>
                <th className="px-4 py-3 font-medium">凭证状态</th>
                <th className="px-4 py-3 font-medium text-right">金额</th>
                <th className="px-4 py-3 font-medium text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {myTxns.map((t) => {
                const cat = state.categories.find((c) => c.id === t.suggestedCategoryId);
                const evt = state.businessEvents.find((e) => e.id === t.businessEventId);
                const inv = state.invoices.find((i) => i.id === t.invoiceId);
                return (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-mono text-slate-900">{t.code}</div>
                      <div className="text-slate-500 mt-0.5">
                        {t.sourceLabel} · {t.transactedAt}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{t.merchant}</div>
                      <div className="text-slate-500">{t.city}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{cat?.name}</td>
                    <td className="px-4 py-3">
                      {evt ? (
                        <div>
                          <div className="font-medium text-slate-800">{evt.title}</div>
                          <div className="font-mono text-slate-400">{evt.code}</div>
                        </div>
                      ) : (
                        <span className="text-amber-700 font-medium">未关联业务事件（需补充）</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {inv ? (
                        <StatusLabel
                          label={inv.verificationStatus === 'duplicate' ? '重复发票告警' : `已验真 ${inv.invoiceNumber}`}
                          tone={inv.verificationStatus === 'duplicate' ? 'danger' : 'success'}
                        />
                      ) : (
                        <StatusLabel label="缺少电子发票" tone="warning" />
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCNY(t.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {t.spendMode === 'corporate_card' ||
                      Boolean(t.paymentInstrumentId) ||
                      t.source === 'corporate_card' ||
                      t.source === 'virtual_card' ||
                      t.source === 'corporate_account' ? (
                        <div className="inline-flex flex-col items-end gap-1">
                          <span className="text-[11px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
                            企业卡直付 · 不走员工报销
                          </span>
                          <button
                            onClick={() => setActivePage('fin-card-spend')}
                            className="text-[11px] text-slate-500 hover:text-indigo-700 underline"
                          >
                            前往企业消费中心处理
                          </button>
                        </div>
                      ) : t.matchStatus === 'unmatched' ? (
                        <button
                          onClick={() => setLinkingTxnId(t.id)}
                          className="px-2.5 py-1 text-xs font-medium text-blue-700 border border-blue-200 rounded hover:bg-blue-50 inline-flex items-center gap-1"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>补充关联</span>
                        </button>
                      ) : t.matchStatus === 'pending_invoice' ? (
                        <button
                          onClick={() => {
                            if (t.expenseItemId) setTargetItemId(t.expenseItemId);
                            setSelectedTpl(SIMULATED_OCR_TEMPLATES[0]);
                            setOcrModalOpen(true);
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-amber-800 border border-amber-300 bg-amber-50/50 rounded hover:bg-amber-50"
                        >
                          补传发票
                        </button>
                      ) : (
                        <span className="text-slate-400">已归集</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 模拟 OCR 导入电子发票弹窗 */}
      {ocrModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setOcrModalOpen(false)}
        >
          <div
            className="bg-white rounded-lg border border-slate-200 max-w-2xl w-full shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  模拟上传凭证与智能 OCR 识别（含查重与自动关联）
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  选择模拟数电发票样本，系统将执行 OCR 字段提取、税务查重及费用明细自动归集。
                </p>
              </div>
              <button
                onClick={() => setOcrModalOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-700"
              >
                关闭
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">1. 选择待上传电子凭证样本</div>
                {SIMULATED_OCR_TEMPLATES.map((tpl) => {
                  const active = selectedTpl.id === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      onClick={() => setSelectedTpl(tpl)}
                      className={`w-full text-left p-3 rounded-md border transition-colors ${
                        active
                          ? 'border-blue-600 bg-blue-50/40'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-900">{tpl.label}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{tpl.description}</div>
                    </button>
                  );
                })}
              </div>

              {/* OCR 提取预览 */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs space-y-1.5">
                <div className="font-semibold text-slate-900">
                  OCR 结构化识别结果（置信度 {(selectedTpl.invoice.ocrConfidence * 100).toFixed(0)}%）
                </div>
                <div className="grid grid-cols-2 gap-2 text-slate-600">
                  <div>销方名称：{selectedTpl.invoice.sellerName}</div>
                  <div className="font-mono">发票号码：{selectedTpl.invoice.invoiceNumber}</div>
                  <div>开票日期：{selectedTpl.invoice.issueDate}</div>
                  <div className="font-mono font-semibold text-slate-900">
                    价税合计：{formatCNY(selectedTpl.invoice.totalAmount)}（税额 {formatCNY(selectedTpl.invoice.taxAmount)}）
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    关联至待补票明细（可选）
                  </label>
                  <select
                    value={targetItemId}
                    onChange={(e) => setTargetItemId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="">不匹配已有明细（直接新建费用明细）</option>
                    {missingInvoiceItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.code} · {item.merchant} ({formatCNY(item.amount)})
                      </option>
                    ))}
                  </select>
                </div>

                {!targetItemId && (
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      归集至业务事件
                    </label>
                    <select
                      value={targetEventId}
                      onChange={(e) => setTargetEventId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                    >
                      <option value="">暂不关联（待补充说明）</option>
                      {state.businessEvents
                        .filter((e) => e.ownerId === state.currentUserId)
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.code} · {e.title}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2.5">
              <button
                onClick={() => setOcrModalOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-md"
              >
                取消
              </button>
              <button
                onClick={handleConfirmOCR}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md"
              >
                执行 OCR 入库与查重关联
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 补充未关联消费弹窗 */}
      {linkingTxnId && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setLinkingTxnId(null)}
        >
          <div
            className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold text-slate-900">补充未关联消费的业务归属</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">归属业务事件</label>
                <select
                  value={linkEventId}
                  onChange={(e) => setLinkEventId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                >
                  {state.businessEvents
                    .filter((e) => e.ownerId === state.currentUserId)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.code} · {e.title}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">费用分类</label>
                <select
                  value={linkCategoryId}
                  onChange={(e) => setLinkCategoryId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                >
                  {state.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">业务说明</label>
                <input
                  value={linkNote}
                  onChange={(e) => setLinkNote(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setLinkingTxnId(null)}
                className="px-3 py-1.5 text-xs text-slate-600 border border-slate-300 rounded-md"
              >
                取消
              </button>
              <button
                onClick={() => {
                  linkUnmatchedTransaction(linkingTxnId, linkEventId, linkCategoryId, linkNote);
                  setLinkingTxnId(null);
                }}
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md"
              >
                确认关联
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const InvoicesVaultPage: React.FC<{ scope: 'employee' | 'finance' }> = ({ scope }) => {
  const { state, uploadSimulatedInvoice } = usePlatform();
  const [filterStatus, setFilterStatus] = useState<'all' | 'verified' | 'duplicate'>('all');

  const invoices = state.invoices.filter((inv) => {
    const scopeOk = scope === 'employee' ? inv.ownerId === state.currentUserId : true;
    const stOk = filterStatus === 'all' ? true : inv.verificationStatus === filterStatus;
    return scopeOk && stOk;
  });

  const duplicateCount = state.invoices.filter((i) => i.verificationStatus === 'duplicate').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={scope === 'finance' ? '电子凭证管理（全集团票夹）' : '我的电子凭证'}
        subtitle="集中管理数电发票、航空行程单及铁路客票，支持自动税务验真、进项税额归集与全集团防重检索。"
        actions={
          <button
            onClick={() => uploadSimulatedInvoice(SIMULATED_OCR_TEMPLATES[2])}
            className="px-3.5 py-2 text-xs font-medium text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>模拟上传一张重复发票（测试拦截）</span>
          </button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          {[
            { id: 'all', label: `全部凭证 (${invoices.length})` },
            { id: 'verified', label: '已验真唯一' },
            { id: 'duplicate', label: `重复发票告警 (${duplicateCount})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setFilterStatus(t.id as typeof filterStatus)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                filterStatus === t.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-500 font-mono tabular-nums">
          合计含税金额：{formatCNY(invoices.reduce((s, i) => s + i.totalAmount, 0))} · 可抵扣税额：
          {formatCNY(invoices.reduce((s, i) => s + i.taxAmount, 0), true)}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="px-4 py-3 font-medium">发票号码 / 类型</th>
                <th className="px-4 py-3 font-medium">销方名称与税号</th>
                <th className="px-4 py-3 font-medium">持票人</th>
                <th className="px-4 py-3 font-medium">开票日期</th>
                <th className="px-4 py-3 font-medium">查重与验真状态</th>
                <th className="px-4 py-3 font-medium text-right">税额</th>
                <th className="px-4 py-3 font-medium text-right">价税合计</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => {
                const owner = state.employees.find((e) => e.id === inv.ownerId);
                return (
                  <tr
                    key={inv.id}
                    className={
                      inv.verificationStatus === 'duplicate'
                        ? 'bg-rose-50/40'
                        : 'hover:bg-slate-50/70'
                    }
                  >
                    <td className="px-4 py-3">
                      <div className="font-mono font-medium text-slate-900 flex items-center gap-1.5">
                        <FileCheck2 className="w-3.5 h-3.5 text-slate-400" />
                        <span>{inv.invoiceNumber}</span>
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {inv.typeLabel} · OCR {(inv.ocrConfidence * 100).toFixed(0)}%
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{inv.sellerName}</div>
                      <div className="font-mono text-slate-400">{inv.sellerTaxId}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{owner?.name}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{inv.issueDate}</td>
                    <td className="px-4 py-3">
                      {inv.verificationStatus === 'duplicate' ? (
                        <StatusLabel label="高危：与历史发票重复" tone="danger" />
                      ) : (
                        <StatusLabel label="已税务验真 · 唯一" tone="success" />
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                      {formatCNY(inv.taxAmount, true)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCNY(inv.totalAmount)}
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
