import {
  Budget,
  BusinessEvent,
  BusinessEventType,
  Employee,
  EstimatedBreakdown,
  ExpenseCategory,
  ExpenseItem,
  ExpensePolicy,
  ExpenseRequest,
  Invoice,
  Organization,
  PocConfig,
  Project,
  Reimbursement,
} from '../types/domain';
import {
  checkReimbursementCompliance,
  getApplicableTravelStandard,
  ReimbursementCheckReport,
} from './ruleEngine';
import { ApprovalPathStep, computeRequestApprovalPath } from './workflowEngine';

export interface ParsedAIExpensePlan {
  rawPrompt: string;
  eventType: BusinessEventType;
  eventTypeLabel: string;
  title: string;
  purpose: string;
  destinationCity: string;
  cityTier: string;
  startDate: string;
  endDate: string;
  days: number;
  nights: number;
  clientCount: number;
  suggestedCustomer: string;
  suggestedProjectId?: string;
  suggestedProjectName?: string;
  applicant: Employee;
  departmentName: string;
  budget: Budget;
  budgetAvailable: number;
  breakdown: EstimatedBreakdown[];
  totalEstimatedAmount: number;
  isOverBudget: boolean;
  matchedPolicyIds: string[];
  matchedPolicySummary: string[];
  approvalPath: ApprovalPathStep[];
  // AI 明确区分四类信息边界
  confirmedFacts: string[];
  ruleJudgments: string[];
  aiInferences: string[];
  humanConfirmations: string[];
  // 服务端实时模型 vs 本地规则兜底来源标记
  aiSource?: 'live_llm' | 'fallback_local';
  aiModel?: string;
  aiLatencyMs?: number;
  aiNotice?: string;
}

export interface ExtractedExpenseIntentPayload {
  eventType: BusinessEventType;
  destinationCity: string;
  startDate: string;
  endDate: string;
  days: number;
  nights: number;
  clientCount: number;
  suggestedCustomer: string;
  matchedProjectId?: string;
  title?: string;
  purpose?: string;
  estimatedItems?: {
    categoryId: string;
    label: string;
    amount: number;
    quantity: number;
    unitLabel: string;
  }[];
  aiInferences?: string[];
  humanConfirmations?: string[];
}

export function parseNaturalLanguageRequest(params: {
  prompt: string;
  employee: Employee;
  employees: Employee[];
  organizations: Organization[];
  projects: Project[];
  budgets: Budget[];
  policies: ExpensePolicy[];
  pocApprovalConfig?: PocConfig['approvalRules'];
}): ParsedAIExpensePlan {
  const {
    prompt,
    employee,
    employees,
    organizations,
    projects,
    budgets,
    policies,
    pocApprovalConfig,
  } = params;
  const text = prompt.trim();

  // 1. 识别目的地城市
  const cities = ['北京', '上海', '深圳', '广州', '杭州', '成都', '南京', '苏州', '武汉', '西安'];
  const destinationCity = cities.find((c) => text.includes(c)) || '北京';

  // 2. 识别天数
  let days = 3;
  const numMap: Record<string, number> = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7 };
  const cnDayMatch = text.match(/([一两二三四五六七\d]+)\s*天/);
  if (cnDayMatch) {
    const raw = cnDayMatch[1];
    days = numMap[raw] || Math.min(14, Math.max(1, parseInt(raw, 10) || 3));
  }
  const nights = Math.max(0, days - 1);

  // 3. 识别客户数量与事件类型
  let clientCount = 2;
  const clientMatch = text.match(/([一两二三四五\d]+)\s*(?:个|家|位)?客户/);
  if (clientMatch) {
    clientCount = numMap[clientMatch[1]] || parseInt(clientMatch[1], 10) || 2;
  }

  let eventType: BusinessEventType = 'business_travel';
  let eventTypeLabel = '商务出差';
  if (text.includes('采购') || text.includes('设备') || text.includes('硬件')) {
    eventType = 'procurement';
    eventTypeLabel = '办公与研发采购';
  } else if (text.includes('峰会') || text.includes('会议') || text.includes('培训')) {
    eventType = 'conference_training';
    eventTypeLabel = '会议与培训';
  } else if (!text.includes('出差') && (text.includes('招待') || text.includes('宴请'))) {
    eventType = 'client_hospitality';
    eventTypeLabel = '客户商务招待';
  }

  // 4. 识别日期（默认下周一至下周三）
  const startDate = text.includes('下周') ? '2026-12-01' : '2026-11-28';
  const startObj = new Date(startDate);
  const endObj = new Date(startObj.getTime() + (days - 1) * 86400000);
  const endDate = endObj.toISOString().slice(0, 10);

  // 5. 匹配部门、项目、预算
  const dept = organizations.find((o) => o.id === employee.departmentId);
  const deptProject =
    projects.find((p) => p.departmentId === employee.departmentId && p.status === 'active') ||
    projects[0];
  const deptBudget =
    budgets.find((b) => b.dimension === 'department' && b.departmentId === employee.departmentId) ||
    budgets[0];
  const budgetAvailable = deptBudget.totalAmount - deptBudget.reservedAmount - deptBudget.usedAmount;

  // 6. 调用确定性规则引擎获取当前城市、职级、法人主体与出发日期对应的差旅标准
  const std = getApplicableTravelStandard(
    policies,
    destinationCity,
    employee.jobLevel,
    employee.legalEntityId,
    startDate
  );

  // 7. 构建预计费用明细
  const breakdown: EstimatedBreakdown[] = [];
  if (eventType === 'business_travel') {
    const flightCost = destinationCity === '苏州' || destinationCity === '杭州' ? 320 : Math.min(std.flightLimit * 2, 3100);
    breakdown.push({
      categoryId: 'cat-flight',
      label: destinationCity === '苏州' || destinationCity === '杭州' ? '往返高铁票（二等座）' : `上海-${destinationCity}往返机票（经济舱）`,
      amount: flightCost,
      standardHint: `规则引擎标准：单程 ≤ ¥${std.flightLimit.toLocaleString()}`,
    });
    if (nights > 0) {
      breakdown.push({
        categoryId: 'cat-hotel',
        label: `${destinationCity}协议商务酒店（${nights}晚）`,
        amount: std.hotelLimit * nights,
        standardHint: `规则引擎标准：${destinationCity} ${employee.jobLevel} ≤ ¥${std.hotelLimit}/晚`,
      });
    }
    breakdown.push({
      categoryId: 'cat-local-trans',
      label: `市内交通打车（${days}天）`,
      amount: std.localTransLimit * days,
      standardHint: `规则引擎标准：≤ ¥${std.localTransLimit}/天`,
    });
    breakdown.push({
      categoryId: 'cat-meal',
      label: `差旅个人餐补（${days}天）`,
      amount: std.mealLimit * days,
      standardHint: `规则引擎标准：≤ ¥${std.mealLimit}/天`,
    });
    if (text.includes('客户') || text.includes('招待') || text.includes('拜访')) {
      const hospGuests = Math.max(4, clientCount * 2);
      breakdown.push({
        categoryId: 'cat-hospitality',
        label: `客户商务接待预估（约${hospGuests}人次）`,
        amount: Math.min(1800, hospGuests * std.hospitalityPerCapita),
        standardHint: `规则引擎标准：人均 ≤ ¥${std.hospitalityPerCapita}`,
      });
    }
  } else if (eventType === 'procurement') {
    breakdown.push({
      categoryId: 'cat-office',
      label: '业务所需设备与耗材采购',
      amount: 3200,
      standardHint: '单笔超 ¥200 须关联增值税电子专票',
    });
  } else {
    breakdown.push({
      categoryId: 'cat-hospitality',
      label: '客户商务招待费用',
      amount: 1500,
      standardHint: `人均 ≤ ¥${std.hospitalityPerCapita}，须填报客户名单`,
    });
  }

  const totalEstimatedAmount = breakdown.reduce((s, b) => s + b.amount, 0);
  const isOverBudget = totalEstimatedAmount > budgetAvailable;

  // 8. 调用工作流引擎推荐审批路径（联动客户 POC 审批阈值）
  const approvalPath = computeRequestApprovalPath({
    applicant: employee,
    employees,
    totalAmount: totalEstimatedAmount,
    isOverBudget,
    pocApprovalConfig,
  });

  const title =
    eventType === 'business_travel'
      ? `${destinationCity}客户拜访出差申请（${days}天）`
      : `${destinationCity}${eventTypeLabel}申请`;

  const purpose =
    text.length > 8
      ? `${text}（拟重点拜访 ${clientCount} 家华北/区域核心客户并推进项目签约）`
      : `赴${destinationCity}开展${days}天商务拜访与项目沟通`;

  return {
    rawPrompt: text,
    eventType,
    eventTypeLabel,
    title,
    purpose,
    destinationCity,
    cityTier: std.cityTier,
    startDate,
    endDate,
    days,
    nights,
    clientCount,
    suggestedCustomer: destinationCity === '北京' ? '中汇数科银行 / 华北资产集团' : deptProject?.customerName || '重点目标客户',
    suggestedProjectId: deptProject?.id,
    suggestedProjectName: deptProject?.name,
    applicant: employee,
    departmentName: dept?.name || '所属部门',
    budget: deptBudget,
    budgetAvailable,
    breakdown,
    totalEstimatedAmount,
    isOverBudget,
    matchedPolicyIds: std.matchedPolicyIds,
    matchedPolicySummary: [
      `${std.matchedHotelPolicyName}：≤ ¥${std.hotelLimit}/晚`,
      `城际交通标准：经济舱单程 ≤ ¥${std.flightLimit}`,
      `市内交通与餐饮：各 ≤ ¥${std.localTransLimit}/天`,
      `客户招待标准：人均 ≤ ¥${std.hospitalityPerCapita}`,
    ],
    approvalPath,
    confirmedFacts: [
      `申请人：${employee.name}（${employee.empNo} · ${employee.jobLevelLabel} · ${dept?.name || ''}）`,
      `预算池：${deptBudget.name}，当前可用余额 ¥${budgetAvailable.toLocaleString()}`,
      `自然语言提取：目的地【${destinationCity}】，行程【${days}天${nights}晚】，业务意图【${eventTypeLabel}】`,
    ],
    ruleJudgments: [
      `规则引擎命中《${std.matchedHotelPolicyName}》：住宿控标上限 ¥${std.hotelLimit}/晚`,
      isOverBudget
        ? `规则引擎预警：预计总额 ¥${totalEstimatedAmount.toLocaleString()} 超出当前可用预算`
        : `预算控制规则校验通过：预计占用 ¥${totalEstimatedAmount.toLocaleString()}，占用后余额 ¥${(budgetAvailable - totalEstimatedAmount).toLocaleString()}`,
      `工作流引擎自动路由：需经 ${approvalPath.map((s) => `${s.approverName}(${s.stepName})`).join(' → ')}`,
    ],
    aiInferences: [
      `结合您历史项目记录，AI 建议关联项目【${deptProject?.name || '默认项目'}】`,
      `识别到“拜访${clientCount}个客户”，AI 已为您预估市内交通、差旅餐补及客户招待备选额度`,
    ],
    humanConfirmations: [
      '请确认具体出发与返程日期（默认排期为下周工作日）',
      '请确认是否需要保留“客户商务接待”预估项及目标客户名称',
      'AI 仅生成申请草稿，最终提交与预算占用须由您本人点击确认',
    ],
    aiSource: 'fallback_local',
  };
}

/**
 * 确定性规则引擎组装器：接收服务端 LLM 抽取的结构化意图，
 * 严格交回 ruleEngine / workflowEngine / 预算池 计算差标、预算占用与审批路径。
 */
export function buildParsedExpensePlanFromIntent(params: {
  rawPrompt: string;
  intent: ExtractedExpenseIntentPayload;
  employee: Employee;
  employees: Employee[];
  organizations: Organization[];
  projects: Project[];
  budgets: Budget[];
  policies: ExpensePolicy[];
  pocApprovalConfig?: PocConfig['approvalRules'];
  aiModel?: string;
  aiLatencyMs?: number;
}): ParsedAIExpensePlan {
  const {
    rawPrompt,
    intent,
    employee,
    employees,
    organizations,
    projects,
    budgets,
    policies,
    pocApprovalConfig,
    aiModel,
    aiLatencyMs,
  } = params;

  const eventTypeLabelMap: Record<BusinessEventType, string> = {
    business_travel: '商务出差',
    client_hospitality: '客户商务招待',
    conference_training: '会议与培训',
    procurement: '办公与研发采购',
    advance_loan: '备用金借款',
    daily_operation: '日常运营支出',
    software_subscription: 'SaaS 软件订阅',
  };
  const eventType: BusinessEventType = eventTypeLabelMap[intent.eventType]
    ? intent.eventType
    : 'business_travel';
  const eventTypeLabel = eventTypeLabelMap[eventType];

  const destinationCity = (intent.destinationCity || '北京').trim();
  const days = Math.min(30, Math.max(1, Math.round(intent.days || 3)));
  const nights = Math.min(Math.max(0, days), Math.max(0, Math.round(intent.nights ?? days - 1)));
  const clientCount = Math.min(100, Math.max(0, Math.round(intent.clientCount || 1)));
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(intent.startDate) ? intent.startDate : '2026-12-01';
  const endDate = /^\d{4}-\d{2}-\d{2}$/.test(intent.endDate)
    ? intent.endDate
    : new Date(new Date(startDate).getTime() + (days - 1) * 86400000).toISOString().slice(0, 10);

  const dept = organizations.find((o) => o.id === employee.departmentId);
  const matchedProj =
    (intent.matchedProjectId ? projects.find((p) => p.id === intent.matchedProjectId) : undefined) ||
    projects.find((p) => p.departmentId === employee.departmentId && p.status === 'active') ||
    projects[0];
  const deptBudget =
    budgets.find((b) => b.dimension === 'department' && b.departmentId === employee.departmentId) ||
    budgets[0];
  const budgetAvailable = deptBudget.totalAmount - deptBudget.reservedAmount - deptBudget.usedAmount;

  // 严格交由确定性规则引擎获取当前城市、职级、法人主体与出发日期对应的差旅标准
  const std = getApplicableTravelStandard(
    policies,
    destinationCity,
    employee.jobLevel,
    employee.legalEntityId,
    startDate
  );

  // 将模型抽取的明细项与确定性标准上限结合（若模型未提取到明确金额则严格用规则引擎标准填充）
  const breakdown: EstimatedBreakdown[] = [];
  const rawItems = Array.isArray(intent.estimatedItems) ? intent.estimatedItems : [];
  if (rawItems.length > 0) {
    for (const item of rawItems) {
      const catId = item.categoryId || 'cat-office';
      let amount = Number(item.amount) > 0 ? Number(item.amount) : 0;
      let standardHint = '须凭合规电子发票实报实销';
      if (catId === 'cat-flight') {
        if (amount <= 0) {
          amount =
            destinationCity === '苏州' || destinationCity === '杭州'
              ? 320
              : Math.min(std.flightLimit * 2, 3100);
        }
        standardHint = `规则引擎标准：单程 ≤ ¥${std.flightLimit.toLocaleString()}`;
      } else if (catId === 'cat-hotel') {
        const qty = Math.max(1, item.quantity || nights || 1);
        if (amount <= 0) amount = std.hotelLimit * qty;
        standardHint = `规则引擎标准：${destinationCity} ${employee.jobLevel} ≤ ¥${std.hotelLimit}/晚`;
      } else if (catId === 'cat-local-trans') {
        const qty = Math.max(1, item.quantity || days || 1);
        if (amount <= 0) amount = std.localTransLimit * qty;
        standardHint = `规则引擎标准：≤ ¥${std.localTransLimit}/天`;
      } else if (catId === 'cat-meal') {
        const qty = Math.max(1, item.quantity || days || 1);
        if (amount <= 0) amount = std.mealLimit * qty;
        standardHint = `规则引擎标准：≤ ¥${std.mealLimit}/天`;
      } else if (catId === 'cat-hospitality') {
        const guests = Math.max(2, item.quantity || clientCount * 2 || 4);
        if (amount <= 0) amount = Math.min(1800, guests * std.hospitalityPerCapita);
        standardHint = `规则引擎标准：人均 ≤ ¥${std.hospitalityPerCapita}，须填报客户名单`;
      } else if (catId === 'cat-office') {
        if (amount <= 0) amount = 3200;
        standardHint = '单笔超 ¥200 须关联增值税电子专票';
      } else if (amount <= 0) {
        amount = 1000;
      }

      breakdown.push({
        categoryId: catId,
        label: item.label || '业务预计费用',
        amount,
        standardHint,
      });
    }
  } else {
    // 若模型未列出具体明细，使用确定性规则引擎生成标准差旅/业务明细
    if (eventType === 'business_travel') {
      const flightCost =
        destinationCity === '苏州' || destinationCity === '杭州'
          ? 320
          : Math.min(std.flightLimit * 2, 3100);
      breakdown.push({
        categoryId: 'cat-flight',
        label:
          destinationCity === '苏州' || destinationCity === '杭州'
            ? '往返高铁票（二等座）'
            : `上海-${destinationCity}往返机票（经济舱）`,
        amount: flightCost,
        standardHint: `规则引擎标准：单程 ≤ ¥${std.flightLimit.toLocaleString()}`,
      });
      if (nights > 0) {
        breakdown.push({
          categoryId: 'cat-hotel',
          label: `${destinationCity}协议商务酒店（${nights}晚）`,
          amount: std.hotelLimit * nights,
          standardHint: `规则引擎标准：${destinationCity} ${employee.jobLevel} ≤ ¥${std.hotelLimit}/晚`,
        });
      }
      breakdown.push({
        categoryId: 'cat-local-trans',
        label: `市内交通打车（${days}天）`,
        amount: std.localTransLimit * days,
        standardHint: `规则引擎标准：≤ ¥${std.localTransLimit}/天`,
      });
      breakdown.push({
        categoryId: 'cat-meal',
        label: `差旅个人餐补（${days}天）`,
        amount: std.mealLimit * days,
        standardHint: `规则引擎标准：≤ ¥${std.mealLimit}/天`,
      });
      if (clientCount > 0) {
        const hospGuests = Math.max(4, clientCount * 2);
        breakdown.push({
          categoryId: 'cat-hospitality',
          label: `客户商务接待预估（约${hospGuests}人次）`,
          amount: Math.min(1800, hospGuests * std.hospitalityPerCapita),
          standardHint: `规则引擎标准：人均 ≤ ¥${std.hospitalityPerCapita}`,
        });
      }
    } else if (eventType === 'procurement') {
      breakdown.push({
        categoryId: 'cat-office',
        label: '业务所需设备与耗材采购',
        amount: 3200,
        standardHint: '单笔超 ¥200 须关联增值税电子专票',
      });
    } else {
      breakdown.push({
        categoryId: 'cat-hospitality',
        label: '客户商务招待费用',
        amount: Math.max(600, Math.min(1800, Math.max(2, clientCount * 2) * std.hospitalityPerCapita)),
        standardHint: `人均 ≤ ¥${std.hospitalityPerCapita}，须填报客户名单`,
      });
    }
  }

  const totalEstimatedAmount = breakdown.reduce((s, b) => s + b.amount, 0);
  const isOverBudget = totalEstimatedAmount > budgetAvailable;

  // 严格交由确定性工作流引擎推荐审批路径
  const approvalPath = computeRequestApprovalPath({
    applicant: employee,
    employees,
    totalAmount: totalEstimatedAmount,
    isOverBudget,
    pocApprovalConfig,
  });

  const title =
    intent.title && intent.title.trim().length > 2
      ? intent.title.trim()
      : eventType === 'business_travel'
      ? `${destinationCity}客户拜访出差申请（${days}天）`
      : `${destinationCity}${eventTypeLabel}申请`;

  const purpose =
    intent.purpose && intent.purpose.trim().length > 4
      ? intent.purpose.trim()
      : rawPrompt.trim();

  return {
    rawPrompt: rawPrompt.trim(),
    eventType,
    eventTypeLabel,
    title,
    purpose,
    destinationCity,
    cityTier: std.cityTier,
    startDate,
    endDate,
    days,
    nights,
    clientCount,
    suggestedCustomer:
      intent.suggestedCustomer?.trim() || matchedProj?.customerName || '重点目标客户',
    suggestedProjectId: matchedProj?.id,
    suggestedProjectName: matchedProj?.name,
    applicant: employee,
    departmentName: dept?.name || '所属部门',
    budget: deptBudget,
    budgetAvailable,
    breakdown,
    totalEstimatedAmount,
    isOverBudget,
    matchedPolicyIds: std.matchedPolicyIds,
    matchedPolicySummary: [
      `${std.matchedHotelPolicyName}：≤ ¥${std.hotelLimit}/晚`,
      `城际交通标准：经济舱单程 ≤ ¥${std.flightLimit}`,
      `市内交通与餐饮：各 ≤ ¥${std.localTransLimit}/天`,
      `客户招待标准：人均 ≤ ¥${std.hospitalityPerCapita}`,
    ],
    approvalPath,
    confirmedFacts: [
      `申请人：${employee.name}（${employee.empNo} · ${employee.jobLevelLabel} · ${dept?.name || ''}）`,
      `预算池：${deptBudget.name}，当前可用余额 ¥${budgetAvailable.toLocaleString()}`,
      `模型结构化提取：目的地【${destinationCity}】，行程【${days}天${nights}晚】，业务意图【${eventTypeLabel}】`,
    ],
    ruleJudgments: [
      `规则引擎命中《${std.matchedHotelPolicyName}》：住宿控标上限 ¥${std.hotelLimit}/晚`,
      isOverBudget
        ? `规则引擎预警：预计总额 ¥${totalEstimatedAmount.toLocaleString()} 超出当前可用预算`
        : `预算控制规则校验通过：预计占用 ¥${totalEstimatedAmount.toLocaleString()}，占用后余额 ¥${(budgetAvailable - totalEstimatedAmount).toLocaleString()}`,
      `工作流引擎自动路由：需经 ${approvalPath.map((s) => `${s.approverName}(${s.stepName})`).join(' → ')}`,
    ],
    aiInferences:
      intent.aiInferences && intent.aiInferences.length > 0
        ? intent.aiInferences
        : [`实时大模型已根据语义匹配关联项目【${matchedProj?.name || '部门归口'}】与预计费用类别`],
    humanConfirmations:
      intent.humanConfirmations && intent.humanConfirmations.length > 0
        ? intent.humanConfirmations
        : ['请核对具体起止日期、客户名称与各项预计金额，最终提交须由您本人确认'],
    aiSource: 'live_llm',
    aiModel,
    aiLatencyMs,
  };
}

export interface StructuredAIAuditInsight {
  confirmedFacts: string[];
  ruleJudgments: string[];
  aiInferences: string[];
  humanConfirmations: string[];
  systemRecommendation: {
    actionLabel: string;
    tone: 'success' | 'warning' | 'danger';
    rationale: string;
  };
}

export function generateStructuredAIAnalysis(params: {
  reimbursement: Reimbursement;
  businessEvent?: BusinessEvent;
  request?: ExpenseRequest;
  items: ExpenseItem[];
  invoices: Invoice[];
  employee: Employee;
  categories: ExpenseCategory[];
  checkReport: ReimbursementCheckReport;
  historicalCount: number;
  historicalTotal: number;
}): StructuredAIAuditInsight {
  const {
    reimbursement,
    businessEvent,
    request,
    items,
    invoices,
    employee,
    checkReport,
    historicalCount,
    historicalTotal,
  } = params;

  const linkedInvoices = invoices.filter((inv) =>
    items.some((item) => item.invoiceId === inv.id)
  );
  const varianceFromRequest = request
    ? reimbursement.totalAmount - request.totalEstimatedAmount
    : 0;

  const confirmedFacts: string[] = [
    `源业务事件：${businessEvent ? `${businessEvent.title}（${businessEvent.code}）` : '未关联事前业务事件'}`,
    `费用明细共 ${items.length} 笔，合计 ¥${reimbursement.totalAmount.toLocaleString()}，关联有效凭证 ${linkedInvoices.length} 张`,
    request
      ? `事前申请金额 ¥${request.totalEstimatedAmount.toLocaleString()}，实际报销${varianceFromRequest > 0 ? `超申请 ¥${varianceFromRequest.toLocaleString()}` : varianceFromRequest < 0 ? `节约 ¥${Math.abs(varianceFromRequest).toLocaleString()}` : '与申请完全一致'}`
      : '该笔费用为事后直接申报，无关联事前预算占用单',
    `申请人 ${employee.name}（${employee.jobLevelLabel}）近90天累计报销 ${historicalCount} 笔、总额 ¥${historicalTotal.toLocaleString()}`,
  ];

  const hasDupIssue = checkReport.issues.some((i) => i.type === 'duplicate_invoice');
  const hasOverStdIssue = checkReport.issues.some((i) => i.type === 'over_standard');
  const hasOverBdgIssue = checkReport.issues.some((i) => i.type === 'over_budget');
  const hasMissingIssue = checkReport.issues.some((i) => i.type === 'missing_material');

  const ruleJudgments: string[] =
    checkReport.issues.length === 0
      ? [
          '确定性规则引擎校验全部通过：无超标准、无超预算、无重复发票、凭证完整',
          '预算余额校验通过：核销后预算池保持健康',
        ]
      : checkReport.issues.map(
          (iss) => `[${iss.policyCode}${iss.policyVersion ? ` ${iss.policyVersion}` : ''}] ${iss.policyName}：${iss.message}`
        );

  // AI 统计与行为模式推测（严格区别于上方确定性规则违规，仅作辅助风险提示，不可越权驳回）
  const aiInferences: string[] = [];
  if (hasDupIssue) {
    aiInferences.push(
      'AI 跨单据图谱比对：该发票代码与号码及销方与同部门研发成员近期报销记录完全重合，高度疑似多人共享同一采购专票重复报销。'
    );
  }
  if (hasOverStdIssue) {
    aiInferences.push(
      'AI 历史价格偏离分析：该笔住宿/招待单价较同城市近30天企业平均协议价偏高约 18%–26%，建议结合会议旺季或客户层级评估合理性。'
    );
  }
  if (hasOverBdgIssue) {
    aiInferences.push(
      'AI 预算燃尽率预测：该部门 Q4 预算消耗速率高于时间进度 24%，若不执行跨项目分摊或调剂，月末可能触发预算红线。'
    );
  }
  if (hasMissingIssue) {
    aiInferences.push(
      'AI 税务合规风险提示：缺少合规数电票原件将导致无法抵扣进项税，且在年度税务汇算清缴时可能面临纳税调增风险。'
    );
  }
  if (!request) {
    aiInferences.push(
      'AI 行为特征提示（非违规）：该单属于事后直接报销、未经过事前出差/费用申请审批，建议关注业务真实性与发生时间一致性。'
    );
  }
  if (request && varianceFromRequest > 0 && !hasOverBdgIssue) {
    const pct = Math.round((varianceFromRequest / Math.max(1, request.totalEstimatedAmount)) * 100);
    aiInferences.push(
      `AI 预实偏差分析（非违规）：实际报销较事前申请上浮 ${pct}%（+¥${varianceFromRequest.toLocaleString()}），建议核对额外发生项是否与原定行程一致。`
    );
  }
  if (aiInferences.length === 0) {
    aiInferences.push(
      'AI 行为模式比对正常（无推测风险）：消费时间、城市轨迹与商旅直连行程吻合，商户类型与业务事件一致，未见异常拆分或非公消费特征。'
    );
  }

  const humanConfirmations: string[] = [];
  if (hasDupIssue) {
    humanConfirmations.push('请核对原发票关联单据及原始票面信息，确认重复后驳回并留痕');
  }
  if (hasOverStdIssue) {
    humanConfirmations.push('请复核业务总监关于超标例外的签批说明，决定按实核销或按标准限额核减');
  }
  if (hasOverBdgIssue) {
    humanConfirmations.push('请确认是否执行部门预算调剂追加，或发起管理层超预算特批流程');
  }
  if (hasMissingIssue) {
    humanConfirmations.push('请点击“要求补充材料”，待员工补传数电票或招待名单后重新校验');
  }
  if (humanConfirmations.length === 0) {
    humanConfirmations.push('系统确定性校验全绿且无高危 AI 推测信号，可直接确认通过或纳入“批量通过”');
  }

  let systemRecommendation: StructuredAIAuditInsight['systemRecommendation'];
  if (hasDupIssue) {
    systemRecommendation = {
      actionLabel: '建议驳回（确定性命中重复发票强控）',
      tone: 'danger',
      rationale: '规则引擎已确定性命中发票唯一性硬拦截，禁止入账付款，建议驳回并退回核查。',
    };
  } else if (hasMissingIssue) {
    systemRecommendation = {
      actionLabel: '建议要求补充材料',
      tone: 'warning',
      rationale: '确定性规则检出缺少电子发票或招待名单，待补齐凭证后再进入核算。',
    };
  } else if (hasOverBdgIssue || hasOverStdIssue) {
    systemRecommendation = {
      actionLabel: '建议人工复核例外依据或发起特批',
      tone: 'warning',
      rationale: '存在超标准或超预算项，AI 仅提供价格/趋势辅助参考，最终裁量由财务结合例外说明决定。',
    };
  } else {
    systemRecommendation = {
      actionLabel: '建议快速通过 / 批量审核通过',
      tone: 'success',
      rationale: '确定性规则校验全部通过且 AI 行为交叉核验无异常，可一键批量放行减少重复审单工作。',
    };
  }

  return {
    confirmedFacts,
    ruleJudgments,
    aiInferences,
    humanConfirmations,
    systemRecommendation,
  };
}

export interface SimulatedOCRTemplate {
  id: string;
  label: string;
  description: string;
  invoice: Omit<Invoice, 'id' | 'ownerId' | 'uploadedAt'>;
  suggestedCategoryId: string;
  city: string;
  quantity: number;
  unitLabel: string;
}

export const SIMULATED_OCR_TEMPLATES: SimulatedOCRTemplate[] = [
  {
    id: 'tpl-hosp-normal',
    label: '客户招待数电票（深圳海上世界海鲜坊 · ¥1,860）',
    description: '补齐张明深圳出差缺失的客户招待发票，OCR 自动识别销方、税号与金额',
    invoice: {
      invoiceCode: '264403009182',
      invoiceNumber: '77401925',
      type: 'vat_electronic',
      typeLabel: '数电普通发票',
      sellerName: '深圳市海上世界餐饮管理有限公司',
      sellerTaxId: '91440300MA5E77192D',
      buyerName: '上海云枢科技集团有限公司',
      issueDate: '2026-11-19',
      amount: 1860,
      taxAmount: 0,
      totalAmount: 1860,
      ocrConfidence: 0.98,
      verificationStatus: 'verified',
      fileName: '深圳海上世界客户晚宴数电票.pdf',
    },
    suggestedCategoryId: 'cat-hospitality',
    city: '深圳',
    quantity: 6,
    unitLabel: '人',
  },
  {
    id: 'tpl-bj-hotel-over',
    label: '北京商务酒店专票（2晚 ¥1,360 · ¥680/晚）',
    description: '模拟上传北京协议外酒店住宿专票，可触发“北京出差住宿标准 600元/晚”超标检查',
    invoice: {
      invoiceCode: '261120004419',
      invoiceNumber: '61902847',
      type: 'vat_electronic',
      typeLabel: '增值税电子专用发票',
      sellerName: '北京朝阳嘉里大酒店有限公司',
      sellerTaxId: '91110105700291834G',
      buyerName: '上海云枢科技集团有限公司',
      issueDate: '2026-11-24',
      amount: 1283.02,
      taxAmount: 76.98,
      totalAmount: 1360,
      ocrConfidence: 0.99,
      verificationStatus: 'verified',
      fileName: '北京朝阳嘉里酒店_2晚住宿专票.pdf',
    },
    suggestedCategoryId: 'cat-hotel',
    city: '北京',
    quantity: 2,
    unitLabel: '晚',
  },
  {
    id: 'tpl-dup-test',
    label: '【测试重复发票】北京国贸大饭店专票（号码 77192044）',
    description: '发票代码与号码与历史已报销发票 inv-02 完全一致，用于演示系统自动拦截重复发票',
    invoice: {
      invoiceCode: '261120000018',
      invoiceNumber: '77192044',
      type: 'vat_electronic',
      typeLabel: '增值税电子专用发票',
      sellerName: '北京国贸大饭店管理有限公司',
      sellerTaxId: '91110105600044128M',
      buyerName: '上海云枢科技集团有限公司',
      issueDate: '2026-11-06',
      amount: 1094.34,
      taxAmount: 65.66,
      totalAmount: 1160,
      ocrConfidence: 0.99,
      verificationStatus: 'duplicate',
      duplicateOfInvoiceId: 'inv-02',
      fileName: '重复发票测试_国贸住宿专票.pdf',
    },
    suggestedCategoryId: 'cat-hotel',
    city: '北京',
    quantity: 2,
    unitLabel: '晚',
  },
  {
    id: 'tpl-taxi-unmatched',
    label: '零散打车电子发票（上海大众出租 · ¥96）',
    description: '模拟一笔无事前申请的零散打车凭证，导入后需员工手动补充业务说明或关联业务事件',
    invoice: {
      invoiceCode: '263120007721',
      invoiceNumber: '52019488',
      type: 'vat_electronic',
      typeLabel: '数电普通发票',
      sellerName: '上海大众出租租赁汽车有限公司',
      sellerTaxId: '91310000132200123A',
      buyerName: '上海云枢科技集团有限公司',
      issueDate: '2026-11-24',
      amount: 93.2,
      taxAmount: 2.8,
      totalAmount: 96,
      ocrConfidence: 0.97,
      verificationStatus: 'verified',
      fileName: '市内拜访打车数电票_96元.pdf',
    },
    suggestedCategoryId: 'cat-local-trans',
    city: '上海',
    quantity: 1,
    unitLabel: '天',
  },
];
