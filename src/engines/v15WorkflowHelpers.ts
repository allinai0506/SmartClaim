import {
  FraudRiskSignal,
  PlatformState,
  Reimbursement,
} from '../types/domain';
import {
  analyzeReimbursementFraudSignals,
  getReimbursableAmount,
  hasBlockingOrHighFraudRisk,
  round2,
} from './fraudDetectionEngine';

export interface ManagerBatchEligibilityResult {
  eligible: boolean;
  reason?: string;
  fraudSignals: FraudRiskSignal[];
  reimbursableAmount: number;
  employeeCoPayAmount: number;
}

/**
 * 管理者批量审批状态层安全门禁（纯函数，UI 与 PlatformContext 单一事实来源）
 * 严格限定：仅允许 pending_manager + low risk + 零高危/阻断风控信号 + 无重复票 + 无超预算 + 无缺材料 + 无例外审批 的单据通过
 */
export function evaluateManagerBatchEligibility(
  rbm: Reimbursement,
  state: PlatformState
): ManagerBatchEligibilityResult {
  const items = state.expenseItems.filter((i) => rbm.expenseItemIds.includes(i.id));
  const invoices = items
    .map((i) => state.invoices.find((inv) => inv.id === i.invoiceId))
    .filter((inv): inv is NonNullable<typeof inv> => Boolean(inv));

  const computedSignals = analyzeReimbursementFraudSignals({
    reimbursement: rbm,
    items,
    invoices,
    allInvoices: state.invoices,
    allItems: state.expenseItems,
    allEvents: state.businessEvents,
    allEmployees: state.employees,
    allTransactions: state.transactions,
  });

  const fraudSignals: FraudRiskSignal[] = [...computedSignals];
  if (rbm.fraudSignals) {
    for (const stored of rbm.fraudSignals) {
      if (
        !fraudSignals.some(
          (s) => s.code === stored.code && s.evidenceField === stored.evidenceField
        )
      ) {
        fraudSignals.push(stored);
      }
    }
  }

  const employeeCoPayAmount = round2(
    Math.max(0, Math.min(rbm.totalAmount, rbm.employeeCoPayAmount || 0))
  );
  const reimbursableAmount = getReimbursableAmount(rbm);

  if (rbm.status !== 'pending_manager') {
    return {
      eligible: false,
      reason: `状态为「${rbm.status}」，非待主管审批单据`,
      fraudSignals,
      reimbursableAmount,
      employeeCoPayAmount,
    };
  }
  if (hasBlockingOrHighFraudRisk(fraudSignals)) {
    const topSig =
      fraudSignals.find((s) => s.severity === 'block') ||
      fraudSignals.find((s) => s.severity === 'high');
    return {
      eligible: false,
      reason: `命中反欺诈高危预警（${topSig?.code || 'FRAUD'}），严禁批量审批`,
      fraudSignals,
      reimbursableAmount,
      employeeCoPayAmount,
    };
  }
  if (rbm.hasDuplicateInvoice) {
    return {
      eligible: false,
      reason: '存在重复发票风险，禁止批量审批',
      fraudSignals,
      reimbursableAmount,
      employeeCoPayAmount,
    };
  }
  if (rbm.isOverBudget) {
    return {
      eligible: false,
      reason: '超出部门可用预算，需逐笔核验',
      fraudSignals,
      reimbursableAmount,
      employeeCoPayAmount,
    };
  }
  if (rbm.hasMissingMaterial) {
    return {
      eligible: false,
      reason: '缺少必要凭证或合规材料，禁止批量审批',
      fraudSignals,
      reimbursableAmount,
      employeeCoPayAmount,
    };
  }
  if (rbm.exceptionRequested || rbm.isOverStandard) {
    return {
      eligible: false,
      reason: '属于超标例外特批单，需管理者逐笔审批',
      fraudSignals,
      reimbursableAmount,
      employeeCoPayAmount,
    };
  }
  if (rbm.riskLevel !== 'low') {
    return {
      eligible: false,
      reason: `风险等级为「${rbm.riskLevel}」，仅低风险合规单允许批量通过`,
      fraudSignals,
      reimbursableAmount,
      employeeCoPayAmount,
    };
  }

  return {
    eligible: true,
    fraudSignals,
    reimbursableAmount,
    employeeCoPayAmount,
  };
}
