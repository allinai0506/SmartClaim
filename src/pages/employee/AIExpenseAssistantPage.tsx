import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Loader2,
  MapPin,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { PageHeader, formatCNY } from '../../components/ui/CommonUI';
import { ParsedAIExpensePlan } from '../../engines/aiEngine';
import { getApplicableTravelStandard } from '../../engines/ruleEngine';
import { computeRequestApprovalPath } from '../../engines/workflowEngine';
import { AiExecutionSource, parseExpenseIntentWithFallback } from '../../services/aiClient';
import { usePlatform } from '../../store/PlatformContext';
import { EstimatedBreakdown } from '../../types/domain';

const QUICK_PROMPTS = [
  '我下周去北京出差三天，拜访两个客户，需要预订机票和酒店。',
  '下周去深圳出差两天参加客户架构评审，需要机票、酒店和客户商务招待。',
  '下周需要采购一批测试终端外设用于智算平台压力测试。',
];

export const AIExpenseAssistantPage: React.FC = () => {
  const { state, submitExpenseRequestFromPlan, setActivePage, switchRole } = usePlatform();
  const currentUser =
    state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];

  const [prompt, setPrompt] = useState(QUICK_PROMPTS[0]);
  const [plan, setPlan] = useState<ParsedAIExpensePlan | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiStatus, setAiStatus] = useState<{ source: AiExecutionSource; notice?: string } | null>(null);
  const [submittedInfo, setSubmittedInfo] = useState<{
    reqCode: string;
    eventCode: string;
    reqId: string;
  } | null>(null);

  // 可编辑字段
  const [editTitle, setEditTitle] = useState('');
  const [editPurpose, setEditPurpose] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editProjectId, setEditProjectId] = useState('');
  const [editCustomer, setEditCustomer] = useState('');
  const [editBreakdown, setEditBreakdown] = useState<EstimatedBreakdown[]>([]);

  const handleAnalyze = async (customPrompt?: string) => {
    const input = (customPrompt ?? prompt).trim();
    if (!input || isAnalyzing) return;
    if (customPrompt) setPrompt(customPrompt);
    setIsAnalyzing(true);
    try {
      const { plan: parsed, source, notice } = await parseExpenseIntentWithFallback({
        prompt: input,
        employee: currentUser,
        employees: state.employees,
        organizations: state.organizations,
        projects: state.projects,
        budgets: state.budgets,
        policies: state.policies,
        categories: state.categories,
        pocApprovalConfig: state.pocApprovalConfig,
      });
      setPlan(parsed);
      setAiStatus({ source, notice });
      setEditTitle(parsed.title);
      setEditPurpose(parsed.purpose);
      setEditCity(parsed.destinationCity);
      setEditStartDate(parsed.startDate);
      setEditEndDate(parsed.endDate);
      setEditProjectId(parsed.suggestedProjectId || '');
      setEditCustomer(parsed.suggestedCustomer);
      setEditBreakdown(parsed.breakdown);
      setSubmittedInfo(null);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const totalEdited = editBreakdown.reduce((s, b) => s + Number(b.amount || 0), 0);

  // 实时重算当前修改后的预算余额、适用标准与多级审批路径（杜绝修改金额/城市后仍沿用旧路由）
  const liveBudget = plan
    ? state.budgets.find((b) => b.id === plan.budget.id) || plan.budget
    : undefined;
  const liveBudgetAvailable = liveBudget
    ? liveBudget.totalAmount - liveBudget.reservedAmount - liveBudget.usedAmount
    : 0;
  const liveIsOverBudget = plan ? totalEdited > liveBudgetAvailable : false;

  const liveStd = useMemo(() => {
    if (!plan) return null;
    return getApplicableTravelStandard(
      state.policies,
      editCity || plan.destinationCity,
      currentUser.jobLevel,
      currentUser.legalEntityId,
      editStartDate || plan.startDate
    );
  }, [plan, state.policies, editCity, editStartDate, currentUser]);

  const liveApprovalPath = useMemo(() => {
    if (!plan) return [];
    return computeRequestApprovalPath({
      applicant: currentUser,
      employees: state.employees,
      totalAmount: totalEdited,
      isOverBudget: liveIsOverBudget,
      pocApprovalConfig: state.pocApprovalConfig,
    });
  }, [plan, currentUser, state.employees, totalEdited, liveIsOverBudget, state.pocApprovalConfig]);

  const handleUpdateLineAmount = (idx: number, val: number) => {
    setEditBreakdown((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, amount: Math.max(0, val) } : item))
    );
  };

  const handleRemoveLine = (idx: number) => {
    setEditBreakdown((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddLine = () => {
    setEditBreakdown((prev) => [
      ...prev,
      {
        categoryId: 'cat-office',
        label: '其他业务辅助费用',
        amount: 300,
        standardHint: '须凭合规电子发票实报实销',
      },
    ]);
  };

  const handleSubmit = () => {
    if (!plan) return;
    const { request, event } = submitExpenseRequestFromPlan(plan, {
      title: editTitle,
      purpose: editPurpose,
      destinationCity: editCity,
      startDate: editStartDate,
      endDate: editEndDate,
      projectId: editProjectId || undefined,
      customerName: editCustomer,
      breakdown: editBreakdown,
    });
    setSubmittedInfo({ reqCode: request.code, eventCode: event.code, reqId: request.id });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI 费用助手"
        subtitle="用自然语言描述业务事实，系统自动调用规则引擎与预算中心生成合规申请，不让员工成为财务录入员。"
      />

      {/* 自然语言输入区 */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Sparkles className="w-4 h-4 text-blue-700" />
            <span>描述您的出差、客户招待或业务采购需求</span>
          </div>
          <span className="text-xs text-slate-500">
            当前身份：{currentUser.name} · {currentUser.jobLevelLabel}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="例如：我下周去北京出差三天，拜访两个客户，需要预订机票和酒店。"
            className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 resize-none"
          />
          <button
            onClick={() => handleAnalyze()}
            disabled={isAnalyzing || !prompt.trim()}
            className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-medium rounded-lg shadow-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 self-stretch sm:self-auto"
          >
            {isAnalyzing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{isAnalyzing ? '正在解析业务意图…' : '智能识别并生成申请'}</span>
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400">快捷场景示例：</span>
            {QUICK_PROMPTS.map((q, idx) => (
              <button
                key={idx}
                disabled={isAnalyzing}
                onClick={() => handleAnalyze(q)}
                className="text-left text-teal-700 hover:text-teal-900 hover:underline transition-colors disabled:opacity-50"
              >
                “{q}”
              </button>
            ))}
          </div>
          {aiStatus && (
            <div className="flex items-center gap-1.5 text-[13px] text-slate-500">
              <span
                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                  aiStatus.source === 'live_llm' ? 'bg-teal-600' : 'bg-slate-400'
                }`}
                aria-hidden="true"
              />
              <span className={aiStatus.source === 'live_llm' ? 'text-teal-700 font-medium' : 'text-slate-600'}>
                {aiStatus.source === 'live_llm' ? '实时模型模式' : '本地规则兜底模式'}
              </span>
              {aiStatus.notice && <span className="text-slate-400">· {aiStatus.notice}</span>}
            </div>
          )}
        </div>
      </div>

      {/* 提交成功后的业务闭环引导 */}
      {submittedInfo && (
        <div className="bg-white border border-emerald-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                出差申请 {submittedInfo.reqCode} 已提交审批，并实时完成预算占用
              </div>
              <p className="text-xs text-slate-600 mt-1">
                同步生成业务事件 <span className="font-mono">{submittedInfo.eventCode}</span>
                。您现在可以查看申请详情，或直接切换至“管理者视角”批准此申请并模拟完成出差。
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => setActivePage('emp-requests')}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
            >
              查看我的费用申请
            </button>
            <button
              onClick={() => {
                switchRole('manager', true);
                setActivePage('mgr-approvals');
              }}
              className="px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>前往管理者审批此单</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* AI 解析结果 + 可编辑结构化表单 + 四层信息边界 */}
      {plan && !submittedInfo && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* 左侧 8 列：自动生成的结构化申请单 */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="p-5 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-blue-700">
                  已由 AI 识别意图 + 规则引擎匹配制度自动填充
                </div>
                <h2 className="text-base font-semibold text-slate-900 mt-0.5">
                  结构化事前费用申请单草稿
                </h2>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">预计占用预算</div>
                <div className="text-xl font-semibold font-mono tabular-nums text-slate-900">
                  {formatCNY(totalEdited)}
                </div>
              </div>
            </div>

            {/* 基本信息 */}
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-500 mb-1">申请标题</label>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">出差/业务地点</label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">关联项目</label>
                <select
                  value={editProjectId}
                  onChange={(e) => setEditProjectId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="">不关联特定项目（归口部门费用）</option>
                  {state.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">开始日期</label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="date"
                    value={editStartDate}
                    onChange={(e) => setEditStartDate(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">结束日期</label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="date"
                    value={editEndDate}
                    onChange={(e) => setEditEndDate(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">拜访客户 / 对象</label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    value={editCustomer}
                    onChange={(e) => setEditCustomer(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">申请人与归属部门</label>
                <div className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-700 flex items-center gap-2">
                  <User className="w-4 h-4 text-slate-400" />
                  <span>
                    {plan.applicant.name} · {plan.applicant.jobLevelLabel} · {plan.departmentName}
                  </span>
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-500 mb-1">业务事由说明</label>
                <textarea
                  rows={2}
                  value={editPurpose}
                  onChange={(e) => setEditPurpose(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>

            {/* 预计费用明细与制度标准对照 */}
            <div className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  预计费用明细（已按职级与城市自动匹配标准）
                </h3>
                <button
                  onClick={handleAddLine}
                  className="text-xs font-medium text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>添加费用项</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 font-medium">费用明细</th>
                      <th className="py-2 font-medium">适用费用标准</th>
                      <th className="py-2 font-medium text-right w-36">预计金额 (CNY)</th>
                      <th className="py-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {editBreakdown.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 pr-3 font-medium text-slate-900">{item.label}</td>
                        <td className="py-2.5 pr-3 text-xs text-slate-500">{item.standardHint}</td>
                        <td className="py-2.5 text-right">
                          <input
                            type="number"
                            value={item.amount}
                            onChange={(e) => handleUpdateLineAmount(idx, Number(e.target.value))}
                            className="w-28 text-right px-2 py-1 text-sm font-mono tabular-nums border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            onClick={() => handleRemoveLine(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600"
                            aria-label="删除费用项"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 预算占用预演 & 审批路径 */}
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50/60">
              <div>
                <div className="text-xs font-semibold text-slate-900 mb-2">事前预算占用检查</div>
                <div className="text-xs text-slate-600 space-y-1.5">
                  <div className="flex justify-between">
                    <span>归口预算池</span>
                    <span className="font-medium text-slate-900">{plan.budget.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>当前可用余额</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {formatCNY(liveBudgetAvailable)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>本次预计占用</span>
                    <span className="font-mono tabular-nums font-semibold text-blue-700">
                      - {formatCNY(totalEdited)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-slate-200">
                    <span>占用后预计余额</span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        liveBudgetAvailable - totalEdited < 0
                          ? 'text-rose-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatCNY(liveBudgetAvailable - totalEdited)}
                      {liveIsOverBudget ? '（将触发超预算升级审批）' : ''}
                    </span>
                  </div>
                  {liveStd && (
                    <div className="pt-1 text-[11px] text-slate-500">
                      实时匹配住宿标准：{liveStd.matchedHotelPolicyName}（≤ ¥{liveStd.hotelLimit}/晚）
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-900 mb-2">
                  工作流引擎推荐审批路径（实时联动共 {liveApprovalPath.length} 级）
                </div>
                <div className="space-y-2">
                  {liveApprovalPath.map((step) => (
                    <div key={step.stepOrder} className="flex items-start gap-2.5 text-xs">
                      <span className="font-mono font-semibold text-blue-700 mt-0.5">
                        0{step.stepOrder}
                      </span>
                      <div>
                        <div className="font-medium text-slate-900">
                          {step.stepName} · {step.approverName}（{step.approverTitle}）
                        </div>
                        <div className="text-slate-500">
                          {step.reason} · SLA {step.slaHours}h
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 底部提交栏 */}
            <div className="p-5 flex items-center justify-between gap-4">
              <div className="text-xs text-slate-500">
                提交后将自动创建业务事件、占用部门预算，并推送审批待办至管理者工作台。
              </div>
              <button
                onClick={handleSubmit}
                className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-md inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>确认提交审批并占用预算</span>
              </button>
            </div>
          </div>

          {/* 右侧 4 列：三大引擎协作与 AI 信息边界透明说明 */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="p-4 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900">系统推理依据与 AI 边界</h3>
            </div>

            <div className="p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-900">1. 已确认事实（系统主数据）</div>
              <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                {plan.confirmedFacts.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 space-y-2">
              <div className="text-xs font-semibold text-blue-800">2. 确定性规则引擎判断</div>
              <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                {plan.ruleJudgments.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 space-y-2">
              <div className="text-xs font-semibold text-amber-800">3. AI 语义推测建议</div>
              <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                {plan.aiInferences.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 space-y-2 bg-slate-50/70">
              <div className="text-xs font-semibold text-slate-900">4. 待人工确认项</div>
              <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                {plan.humanConfirmations.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {!plan && !submittedInfo && (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
          <div className="text-sm font-medium text-slate-900">
            点击上方“智能识别并生成申请”，体验自然语言驱动的事前费用管控
          </div>
          <p className="text-xs text-slate-500 mt-1.5 max-w-xl mx-auto">
            系统将按“识别业务事实 → 查询职级与城市规则 → 校验可用预算 → 规划审批流”四个确定性步骤生成申请草稿。
          </p>
        </div>
      )}
    </div>
  );
};
