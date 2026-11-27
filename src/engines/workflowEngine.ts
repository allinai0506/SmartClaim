import {
  Employee,
  ExpenseRequest,
  Payment,
  PocConfig,
  Reimbursement,
  ReimbursementStatus,
  RequestStatus,
} from '../types/domain';

export interface ApprovalPathStep {
  stepOrder: number;
  stepName: string;
  approverId: string;
  approverName: string;
  approverTitle: string;
  slaHours: number;
  reason: string;
}

export function computeRequestApprovalPath(params: {
  applicant: Employee;
  employees: Employee[];
  totalAmount: number;
  isOverBudget: boolean;
  pocApprovalConfig?: PocConfig['approvalRules'];
}): ApprovalPathStep[] {
  const { applicant, employees, totalAmount, isOverBudget, pocApprovalConfig } = params;
  const steps: ApprovalPathStep[] = [];

  const directManagerLimit = pocApprovalConfig?.directManagerLimit ?? 10000;
  const cfoThreshold = pocApprovalConfig?.cfoThreshold ?? 15000;
  const financeReviewRequired = pocApprovalConfig?.financeReviewRequired ?? false;

  const directManager =
    employees.find((e) => e.id === applicant.managerId) ||
    employees.find((e) => e.role === 'manager' && e.departmentId === applicant.departmentId) ||
    employees.find((e) => e.role === 'manager');
  const financeManager =
    employees.find((e) => e.id === 'emp-03') ||
    employees.find((e) => e.role === 'finance' && (e.jobLevel === 'M2' || e.jobLevel === 'M3')) ||
    employees.find((e) => e.role === 'finance');
  const cfo =
    employees.find((e) => e.id === 'emp-20') ||
    employees.find((e) => e.jobLevel === 'VP' && e.id !== directManager?.id) ||
    employees.find((e) => e.role === 'admin' && e.id !== directManager?.id) ||
    financeManager;

  if (directManager) {
    steps.push({
      stepOrder: 1,
      stepName: '直属部门总监审批',
      approverId: directManager.id,
      approverName: directManager.name,
      approverTitle: directManager.title,
      slaHours: 24,
      reason: `业务事件合理性与部门预算占用确认（直属主管权限上限 ¥${directManagerLimit.toLocaleString()}）`,
    });
  }

  if (financeReviewRequired || totalAmount > directManagerLimit || isOverBudget) {
    if (financeManager) {
      const reasons: string[] = [];
      if (isOverBudget) reasons.push('超出部门可用预算触发财务复核');
      if (totalAmount > directManagerLimit) {
        reasons.push(`申请总额超过直属经理上限 ¥${directManagerLimit.toLocaleString()}`);
      }
      if (financeReviewRequired && reasons.length === 0) {
        reasons.push('企业配置要求强制财务前置复核');
      }
      steps.push({
        stepOrder: steps.length + 1,
        stepName: '财务预算合规复核',
        approverId: financeManager.id,
        approverName: financeManager.name,
        approverTitle: financeManager.title,
        slaHours: 24,
        reason: reasons.join(' + '),
      });
    }
  }

  if (totalAmount > cfoThreshold || isOverBudget) {
    if (cfo) {
      steps.push({
        stepOrder: steps.length + 1,
        stepName: '分管副总裁 (CFO) 例外特批',
        approverId: cfo.id,
        approverName: cfo.name,
        approverTitle: cfo.title,
        slaHours: 48,
        reason:
          totalAmount > cfoThreshold
            ? `申请总额超过 CFO/高管加签阈值 ¥${cfoThreshold.toLocaleString()}`
            : '命中超预算升级审批规则',
      });
    }
  }

  return steps;
}

export function getRequestStatusMeta(status: RequestStatus): {
  label: string;
  tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
} {
  switch (status) {
    case 'draft':
      return { label: '草稿', tone: 'neutral' };
    case 'pending_approval':
      return { label: '审批中', tone: 'info' };
    case 'approved':
      return { label: '已批准（预算已占用）', tone: 'success' };
    case 'rejected':
      return { label: '已驳回（预算已释放）', tone: 'danger' };
    case 'cancelled':
      return { label: '已取消（预算已释放）', tone: 'neutral' };
    case 'need_info':
      return { label: '待补充说明', tone: 'warning' };
  }
}

export function getReimbursementStatusMeta(status: ReimbursementStatus): {
  label: string;
  tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
  stepIndex: number;
} {
  switch (status) {
    case 'draft':
      return { label: '报销草稿', tone: 'neutral', stepIndex: 0 };
    case 'pending_manager':
      return { label: '待业务审批', tone: 'info', stepIndex: 1 };
    case 'pending_exception':
      return { label: '待例外特批', tone: 'warning', stepIndex: 1 };
    case 'pending_finance':
      return { label: '待财务审核', tone: 'info', stepIndex: 2 };
    case 'need_info':
      return { label: '待补充材料', tone: 'warning', stepIndex: 2 };
    case 'rejected':
      return { label: '已驳回', tone: 'danger', stepIndex: 2 };
    case 'withdrawn':
      return { label: '已撤销（占用已恢复）', tone: 'neutral', stepIndex: 0 };
    case 'approved_for_accounting':
      return { label: '审核通过·待核算（未付款）', tone: 'info', stepIndex: 3 };
    case 'accounted':
      return { label: '已制证入账（未付款）', tone: 'info', stepIndex: 4 };
    case 'paying':
      return { label: '付款处理中（未到账）', tone: 'warning', stepIndex: 4 };
    case 'paid':
      return { label: '已付款待归档', tone: 'success', stepIndex: 5 };
    case 'archived':
      return { label: '已付款并归档', tone: 'success', stepIndex: 6 };
  }
}

export function getPaymentStatusMeta(payment?: Payment): {
  label: string;
  tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
} {
  if (!payment) {
    return { label: '未生成付款单', tone: 'neutral' };
  }
  switch (payment.status) {
    case 'pending':
      return { label: '待出纳发起付款', tone: 'info' };
    case 'processing':
      return { label: '银企处理中（未到账）', tone: 'warning' };
    case 'failed':
      return { label: '付款失败·待修正重发', tone: 'danger' };
    case 'paid':
      return { label: '已打款到账', tone: 'success' };
  }
}

export function getRiskPriorityWeight(rbm: Reimbursement): number {
  let weight = rbm.riskLevel === 'high' ? 300 : rbm.riskLevel === 'medium' ? 200 : 100;
  if (rbm.hasDuplicateInvoice) weight += 90;
  if (rbm.isOverBudget) weight += 60;
  if (rbm.isOverStandard) weight += 40;
  if (rbm.hasMissingMaterial) weight += 30;
  return weight;
}

export function getNextStepHintForRequest(req: ExpenseRequest): string {
  if (req.status === 'pending_approval') return '等待部门管理者审批通过后即可执行行程并自动同步消费';
  if (req.status === 'approved') return '已批准并占用预算，出差完成后可同步交易与发票并一键生成报销单';
  if (req.status === 'need_info') return '请根据审批意见补充说明后重新提交';
  if (req.status === 'rejected') return '申请已驳回，预算占用已自动释放';
  if (req.status === 'cancelled') return '申请已取消，预算占用已自动释放';
  return '可编辑后提交审批';
}
