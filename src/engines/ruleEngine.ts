import { CITY_TIER_MAP } from '../data/masterData';
import {
  Budget,
  BusinessEvent,
  Employee,
  ExpenseCategory,
  ExpenseItem,
  ExpensePolicy,
  FraudRiskSignal,
  Invoice,
  JobLevel,
  PaymentInstrumentType,
  PolicyCondition,
  PolicyConflictStrategy,
  PolicyScopeLevel,
  PolicySnapshot,
  Reimbursement,
  RiskLevel,
  RuleEvaluationItem,
  SpendMode,
  Transaction,
} from '../types/domain';
import {
  analyzeReimbursementFraudSignals,
  getItemReimbursableAmount,
  getReimbursableAmount,
  hasBlockingOrHighFraudRisk,
  round2,
} from './fraudDetectionEngine';

export interface RuleEvaluationContext {
  legalEntityId?: string;
  city: string;
  jobLevel: JobLevel;
  categoryId: string;
  departmentId: string;
  totalAmount: number;
  quantity: number;
  unitLabel: string;
  overBudget: boolean;
  hasInvoice: boolean;
  hasGuestList: boolean;
  isDuplicateInvoice?: boolean;
  duplicateOfInvoiceNo?: string;
  invalidInvoiceStatus?: 'red_flushed' | 'voided' | 'quarantined';
  invalidInvoiceNo?: string;
  evaluationDate?: string; // YYYY-MM-DD，用于校验规则生效期与失效期
  spendMode?: SpendMode;
  paymentInstrumentType?: PaymentInstrumentType;
  merchantCategory?: string;
  isPersonalExpense?: boolean;
}

export interface PolicyConflictResolution {
  id: string;
  domainLabel: string;
  winnerPolicyId: string;
  winnerPolicyName: string;
  winnerPolicyVersion: string;
  overriddenPolicyId: string;
  overriddenPolicyName: string;
  overriddenPolicyVersion: string;
  strategy: PolicyConflictStrategy;
  explanation: string;
}

export interface PolicySimulationResult {
  passed: boolean;
  highestAction: ExpensePolicy['action'];
  results: RuleEvaluationItem[];
  conflicts: PolicyConflictResolution[];
  skippedByEffectiveDate: { policyCode: string; policyName: string; effectiveDate: string }[];
  evaluationDate: string;
  summaryText: string;
}

export interface ReimbursementIssue {
  id: string;
  itemId?: string;
  itemCode?: string;
  categoryName: string;
  type:
    | 'over_standard'
    | 'over_budget'
    | 'duplicate_invoice'
    | 'missing_material'
    | 'high_amount'
    | 'fraud_risk';
  severity: 'warning' | 'exception_required' | 'block';
  policyCode: string;
  policyName: string;
  policyVersion?: string;
  message: string;
  fixGuidance: string;
  canApplyException: boolean;
}

export interface ReimbursementCheckReport {
  reimbursementId?: string;
  canDirectSubmit: boolean;
  requiresExceptionApproval: boolean;
  isBlocked: boolean;
  riskLevel: RiskLevel;
  isAutoPassCandidate: boolean;
  issues: ReimbursementIssue[];
  evaluations: RuleEvaluationItem[];
  conflicts: PolicyConflictResolution[];
  fraudSignals?: FraudRiskSignal[];
  reimbursableAmount?: number;
  employeeCoPayAmount?: number;
  usedSnapshot?: PolicySnapshot;
  isUsingLockedSnapshot: boolean;
  budgetImpact: {
    budgetName: string;
    totalBudget: number;
    availableBefore: number;
    requestReserved: number;
    reimbursementAmount: number;
    overBudgetAmount: number;
    isOverBudget: boolean;
  };
}

export const SCOPE_LEVEL_WEIGHT: Record<PolicyScopeLevel, number> = {
  special_auth: 600,
  project: 500,
  department: 400,
  legal_entity: 300,
  region: 250,
  job_level: 200,
  group: 100,
};

export const SCOPE_LEVEL_LABELS: Record<PolicyScopeLevel, string> = {
  special_auth: '特殊授权级',
  project: '项目专项级',
  department: '部门专属级',
  legal_entity: '法人主体级',
  region: '地域标准级',
  job_level: '职级标准级',
  group: '集团通用级',
};

export const CONFLICT_STRATEGY_LABELS: Record<PolicyConflictStrategy, string> = {
  override_by_priority: '高优覆盖（同维度标准以最高优规则为准）',
  strictest_wins: '从严裁决（冲突时取最严控制动作）',
  stack_all: '叠加生效（与集团/职级规则同时校验）',
};

export function derivePolicyScopeLevel(policy: ExpensePolicy): PolicyScopeLevel {
  if (policy.scopeLevel) return policy.scopeLevel;
  const fields = new Set(policy.conditions.map((c) => c.field));
  if (fields.has('departmentId')) return 'department';
  if (fields.has('legalEntityId')) return 'legal_entity';
  if (fields.has('jobLevel')) return 'job_level';
  return 'group';
}

export function deriveConflictStrategy(policy: ExpensePolicy): PolicyConflictStrategy {
  if (policy.conflictStrategy) return policy.conflictStrategy;
  if (
    policy.policyType === 'accommodation_standard' ||
    policy.policyType === 'level_standard' ||
    policy.policyType === 'transport_standard' ||
    policy.policyType === 'travel_standard' ||
    policy.policyType === 'meal_standard'
  ) {
    return 'override_by_priority';
  }
  if (policy.policyType === 'dept_permission' || policy.policyType === 'hospitality_standard') {
    return 'stack_all';
  }
  return 'strictest_wins';
}

/**
 * 确定性排序：
 * 1. 先按显式优先级 priority 升序（数字越小优先级越高）
 * 2. 同优先级下，按适用范围粒度降序（部门级 > 法人级 > 职级标准 > 集团通用）
 * 3. 再按条件精细度降序（条件越具体越优先）
 */
export function sortPoliciesByEffectivePriority(policies: ExpensePolicy[]): ExpensePolicy[] {
  return [...policies].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    const scopeDiff =
      SCOPE_LEVEL_WEIGHT[derivePolicyScopeLevel(b)] - SCOPE_LEVEL_WEIGHT[derivePolicyScopeLevel(a)];
    if (scopeDiff !== 0) return scopeDiff;
    return b.conditions.length - a.conditions.length;
  });
}

function getStandardConflictBucket(policy: ExpensePolicy): string | null {
  if (policy.policyType === 'accommodation_standard' || policy.policyType === 'level_standard') {
    return '住宿费标准';
  }
  if (policy.policyType === 'transport_standard') return '城际交通标准';
  if (policy.policyType === 'travel_standard') return '市内交通标准';
  if (policy.policyType === 'meal_standard') return '差旅餐饮标准';
  return null;
}

export function isPolicyEffectiveOnDate(policy: ExpensePolicy, evaluationDate: string): boolean {
  if (policy.effectiveDate && evaluationDate < policy.effectiveDate) return false;
  if (policy.expiryDate && evaluationDate > policy.expiryDate) return false;
  return true;
}

/**
 * 生成不可变制度快照：仅冻结当前 status === 'active' 且在评估日已生效的正式发布版本（自动剥离草稿修订）
 */
export function createPolicySnapshot(
  policies: ExpensePolicy[],
  evaluationDate: string,
  capturedAt: string
): PolicySnapshot {
  const activePublished = sortPoliciesByEffectivePriority(
    policies.filter((p) => p.status === 'active' && isPolicyEffectiveOnDate(p, evaluationDate))
  ).map((p) => {
    const { draftRevision: _ignoreDraft, ...publishedOnly } = p;
    return JSON.parse(JSON.stringify(publishedOnly)) as ExpensePolicy;
  });

  return {
    snapshotId: `SNAP-${evaluationDate.replace(/-/g, '')}-${String(Date.now()).slice(-4)}`,
    capturedAt,
    evaluationDate,
    pinnedPolicySummaries: activePublished.map((p) => ({
      policyId: p.id,
      code: p.code,
      name: p.name,
      version: p.version,
      limitAmount: p.limitAmount,
      action: p.action,
      effectiveDate: p.effectiveDate,
    })),
    policies: activePublished,
  };
}

function evaluateCondition(cond: PolicyCondition, ctx: RuleEvaluationContext): boolean {
  const unitAmount = ctx.quantity > 0 ? ctx.totalAmount / ctx.quantity : ctx.totalAmount;
  const cityTier = CITY_TIER_MAP[ctx.city] || '二线及以下';

  switch (cond.field) {
    case 'legalEntityId':
      if (!ctx.legalEntityId) return false;
      if (cond.operator === 'equals') return ctx.legalEntityId === cond.value;
      if (cond.operator === 'in')
        return cond.value
          .split(',')
          .map((s) => s.trim())
          .includes(ctx.legalEntityId);
      return false;
    case 'city':
      if (cond.operator === 'equals') return ctx.city === cond.value;
      if (cond.operator === 'in')
        return cond.value
          .split(',')
          .map((s) => s.trim())
          .includes(ctx.city);
      return false;
    case 'cityTier':
      if (cond.operator === 'equals') return cityTier === cond.value;
      if (cond.operator === 'in')
        return cond.value
          .split(',')
          .map((s) => s.trim())
          .includes(cityTier);
      return false;
    case 'jobLevel':
      if (cond.operator === 'equals') return ctx.jobLevel === cond.value;
      if (cond.operator === 'in')
        return cond.value
          .split(',')
          .map((s) => s.trim())
          .includes(ctx.jobLevel);
      return false;
    case 'categoryId':
      if (cond.operator === 'equals') return ctx.categoryId === cond.value;
      if (cond.operator === 'in')
        return cond.value
          .split(',')
          .map((s) => s.trim())
          .includes(ctx.categoryId);
      return false;
    case 'departmentId':
      if (cond.operator === 'equals') return ctx.departmentId === cond.value;
      if (cond.operator === 'in')
        return cond.value
          .split(',')
          .map((s) => s.trim())
          .includes(ctx.departmentId);
      return false;
    case 'unitAmount': {
      const target = Number(cond.value);
      if (cond.operator === 'gt') return unitAmount > target;
      if (cond.operator === 'gte') return unitAmount >= target;
      if (cond.operator === 'lte') return unitAmount <= target;
      return unitAmount === target;
    }
    case 'totalAmount': {
      const target = Number(cond.value);
      if (cond.operator === 'gt') return ctx.totalAmount > target;
      if (cond.operator === 'gte') return ctx.totalAmount >= target;
      if (cond.operator === 'lte') return ctx.totalAmount <= target;
      return ctx.totalAmount === target;
    }
    case 'overBudget':
      return String(ctx.overBudget) === cond.value;
    case 'spendMode':
      if (!ctx.spendMode) return false;
      if (cond.operator === 'equals') return ctx.spendMode === cond.value;
      if (cond.operator === 'in')
        return cond.value
          .split(',')
          .map((s) => s.trim())
          .includes(ctx.spendMode);
      return false;
    case 'paymentInstrumentType':
      if (!ctx.paymentInstrumentType) return false;
      if (cond.operator === 'equals') return ctx.paymentInstrumentType === cond.value;
      if (cond.operator === 'in')
        return cond.value
          .split(',')
          .map((s) => s.trim())
          .includes(ctx.paymentInstrumentType);
      return false;
    case 'merchantCategory':
      if (!ctx.merchantCategory) return false;
      if (cond.operator === 'equals') return ctx.merchantCategory === cond.value;
      if (cond.operator === 'in')
        return cond.value
          .split(',')
          .map((s) => s.trim())
          .includes(ctx.merchantCategory);
      return false;
    case 'isPersonalExpense':
      return String(Boolean(ctx.isPersonalExpense)) === cond.value;
    default:
      return false;
  }
}

export function evaluatePoliciesForContext(
  policies: ExpensePolicy[],
  ctx: RuleEvaluationContext
): PolicySimulationResult {
  const evaluationDate = ctx.evaluationDate || '2026-11-25';
  const sortedActive = sortPoliciesByEffectivePriority(
    policies.filter((p) => p.status === 'active')
  );

  const skippedByEffectiveDate: { policyCode: string; policyName: string; effectiveDate: string }[] =
    [];
  const unitAmount = ctx.quantity > 0 ? ctx.totalAmount / ctx.quantity : ctx.totalAmount;
  const results: RuleEvaluationItem[] = [];
  const conflicts: PolicyConflictResolution[] = [];

  // 先筛选出所有在评估日生效且条件命中的规则，再按同标准桶执行真实冲突裁决（override_by_priority / strictest_wins）
  const matchedPolicies: {
    policy: ExpensePolicy;
    scopeLevel: PolicyScopeLevel;
    conflictStrategy: PolicyConflictStrategy;
    bucket: string | null;
  }[] = [];

  for (const policy of sortedActive) {
    if (policy.conditions.length === 0) continue;

    // 校验生效期与失效期
    if (!isPolicyEffectiveOnDate(policy, evaluationDate)) {
      skippedByEffectiveDate.push({
        policyCode: policy.code,
        policyName: policy.name,
        effectiveDate: policy.effectiveDate,
      });
      continue;
    }

    const conditionMatches = policy.conditions.map((c) => evaluateCondition(c, ctx));
    const scopeMatched =
      policy.logicOperator === 'AND'
        ? conditionMatches.every(Boolean)
        : conditionMatches.some(Boolean);

    if (!scopeMatched) continue;

    matchedPolicies.push({
      policy,
      scopeLevel: derivePolicyScopeLevel(policy),
      conflictStrategy: deriveConflictStrategy(policy),
      bucket: getStandardConflictBucket(policy),
    });
  }

  // 对同一标准桶（如住宿标准/餐饮标准等）中命中多条规则的场景执行确定性冲突裁决
  const bucketGroups = new Map<string, typeof matchedPolicies>();
  for (const entry of matchedPolicies) {
    if (!entry.bucket) continue;
    const arr = bucketGroups.get(entry.bucket) || [];
    arr.push(entry);
    bucketGroups.set(entry.bucket, arr);
  }

  const overriddenMap = new Map<
    string,
    {
      winner: (typeof matchedPolicies)[number];
      strategy: PolicyConflictStrategy;
      explanation: string;
    }
  >();

  const actionRank: Record<ExpensePolicy['action'], number> = {
    block: 5,
    require_attachment: 4,
    require_exception: 3,
    warn: 2,
    auto_pass: 1,
  };

  for (const [bucket, group] of bucketGroups.entries()) {
    if (group.length < 2) continue;
    const highest = group[0];

    // 场景 A：存在采用 strictest_wins 的规则且最高优规则非 override_by_priority -> 按“最严格限额/最严厉动作”裁决胜出
    const hasStrictest = group.some((g) => g.conflictStrategy === 'strictest_wins');
    if (highest.conflictStrategy === 'override_by_priority') {
      for (const loser of group.slice(1)) {
        const explanation = `同属「${bucket}」维度，由更高优规则《${highest.policy.name}》(P${highest.policy.priority} · ${SCOPE_LEVEL_LABELS[highest.scopeLevel]} · ${highest.policy.version}) 按高优先级覆盖本规则(P${loser.policy.priority} · ${SCOPE_LEVEL_LABELS[loser.scopeLevel]} · ${loser.policy.version})`;
        overriddenMap.set(loser.policy.id, {
          winner: highest,
          strategy: 'override_by_priority',
          explanation,
        });
      }
    } else if (hasStrictest) {
      const sortedByStrictness = [...group].sort((a, b) => {
        const limA = a.policy.limitAmount ?? Number.POSITIVE_INFINITY;
        const limB = b.policy.limitAmount ?? Number.POSITIVE_INFINITY;
        if (limA !== limB) return limA - limB; // 限额越低越严格
        const actDiff = actionRank[b.policy.action] - actionRank[a.policy.action];
        if (actDiff !== 0) return actDiff; // 动作越严厉越优先
        return a.policy.priority - b.policy.priority;
      });
      const strictestWinner = sortedByStrictness[0];
      for (const loser of sortedByStrictness.slice(1)) {
        const winLimitTxt =
          strictestWinner.policy.limitAmount !== undefined
            ? `≤ ¥${strictestWinner.policy.limitAmount.toLocaleString()}/${strictestWinner.policy.limitUnit || '单'}`
            : strictestWinner.policy.action;
        const loseLimitTxt =
          loser.policy.limitAmount !== undefined
            ? `≤ ¥${loser.policy.limitAmount.toLocaleString()}/${loser.policy.limitUnit || '单'}`
            : loser.policy.action;
        const explanation = `同属「${bucket}」维度且启用“从严裁决”，更严格规则《${strictestWinner.policy.name}》(${winLimitTxt} · ${strictestWinner.policy.version}) 胜出，替代较宽松规则《${loser.policy.name}》(${loseLimitTxt} · ${loser.policy.version})`;
        overriddenMap.set(loser.policy.id, {
          winner: strictestWinner,
          strategy: 'strictest_wins',
          explanation,
        });
      }
    }
  }

  for (const entry of matchedPolicies) {
    const { policy, scopeLevel, conflictStrategy, bucket } = entry;
    const overrideInfo = overriddenMap.get(policy.id);

    if (bucket && overrideInfo) {
      const { winner, strategy, explanation } = overrideInfo;
      conflicts.push({
        id: `cnf-${winner.policy.id}-${policy.id}`,
        domainLabel: bucket,
        winnerPolicyId: winner.policy.id,
        winnerPolicyName: winner.policy.name,
        winnerPolicyVersion: winner.policy.version,
        overriddenPolicyId: policy.id,
        overriddenPolicyName: policy.name,
        overriddenPolicyVersion: policy.version,
        strategy,
        explanation,
      });

      results.push({
        policyId: policy.id,
        policyCode: policy.code,
        policyName: policy.name,
        policyVersion: policy.version,
        scopeLevel,
        priority: policy.priority,
        conflictStrategy,
        effectiveDate: policy.effectiveDate,
        severity: 'pass',
        triggered: false,
        action: 'auto_pass',
        thresholdText: policy.limitAmount
          ? `原上限 ≤ ¥${policy.limitAmount.toLocaleString()}/${policy.limitUnit || '单'}`
          : '已裁决替代',
        actualText: strategy === 'strictest_wins' ? '已被更严规则替代' : '已被高优规则覆盖',
        reason: explanation,
        overriddenBy: {
          policyId: winner.policy.id,
          policyName: winner.policy.name,
          policyVersion: winner.policy.version,
          reason: explanation,
        },
      });
      continue;
    }

    // 规则范围命中，检查阈值或必传材料
    let violated = false;
    let thresholdText = policy.limitAmount
      ? `≤ ¥${policy.limitAmount.toLocaleString()}/${policy.limitUnit || '单'}`
      : '合规校验';
    let actualText = `¥${ctx.totalAmount.toLocaleString()}`;
    let reason = `符合制度《${policy.name}》(${policy.version} · ${SCOPE_LEVEL_LABELS[scopeLevel]})`;

    if (policy.action === 'require_attachment') {
      if (!ctx.hasInvoice) {
        violated = true;
        thresholdText = '须关联有效电子发票/行程单';
        actualText = '未关联发票';
        reason = `触发《${policy.name}》(${policy.version})：金额 ¥${ctx.totalAmount.toLocaleString()} 超过 ¥${policy.limitAmount ?? 200}，必须关联电子发票或凭证`;
      } else {
        reason = `已关联有效凭证，满足《${policy.name}》(${policy.version})`;
      }
    } else if (policy.policyType === 'personal_expense_ban') {
      violated = true;
      thresholdText = '仅限因公产生且与岗位职责相关的费用';
      actualText = '识别为非因公个人消费';
      reason = `触发《${policy.name}》(${policy.version})：该笔支出属于非因公个人消费，按公司费用管理红线不允许报销`;
    } else if (policy.policyType === 'merchant_restriction') {
      violated = true;
      thresholdText = '禁止类商户受控拦截';
      actualText = `命中商户类目：${ctx.merchantCategory || '高风险商户'}`;
      reason = `触发《${policy.name}》(${policy.version})：企业支付工具严禁在「${ctx.merchantCategory || '受限类目'}」消费，已触发管控拦截`;
    } else if (policy.policyType === 'budget_control') {
      if (ctx.overBudget) {
        violated = true;
        thresholdText = '可用预算余额充足';
        actualText = '超出可用预算';
        reason = `触发《${policy.name}》(${policy.version})：费用超出当前可用预算余额，禁止自动审过`;
      }
    } else if (policy.limitAmount !== undefined) {
      const compareVal = policy.limitUnit === '单' || policy.limitUnit === '笔' || policy.limitUnit === '年' ? ctx.totalAmount : unitAmount;
      actualText =
        policy.limitUnit === '单' || policy.limitUnit === '笔' || policy.limitUnit === '年'
          ? `¥${ctx.totalAmount.toLocaleString()}`
          : `¥${Math.round(compareVal).toLocaleString()}/${policy.limitUnit || ctx.unitLabel}`;

      if (compareVal > policy.limitAmount) {
        violated = true;
        const diff = Math.round((compareVal - policy.limitAmount) * 100) / 100;
        reason = `触发《${policy.name}》(${policy.version} · ${SCOPE_LEVEL_LABELS[scopeLevel]})：实际 ${actualText}，超出标准 ${thresholdText}（超标 ¥${diff.toLocaleString()}）`;
      } else {
        reason = `符合《${policy.name}》(${policy.version} · ${SCOPE_LEVEL_LABELS[scopeLevel]})：实际 ${actualText}，未超出上限 ${thresholdText}`;
      }
    }

    // 客户招待专项补充检查名单
    if (policy.policyType === 'hospitality_standard' && !ctx.hasGuestList) {
      results.push({
        policyId: policy.id,
        policyCode: policy.code,
        policyName: policy.name,
        policyVersion: policy.version,
        scopeLevel,
        priority: policy.priority,
        conflictStrategy,
        effectiveDate: policy.effectiveDate,
        severity: 'block',
        triggered: true,
        action: 'require_attachment',
        thresholdText: '必填招待对象与人数',
        actualText: '未填写招待名单',
        reason: `触发《${policy.name}》(${policy.version})：客户招待必须填写客户单位与被招待人名单`,
      });
    }

    const severity: RuleEvaluationItem['severity'] = !violated
      ? 'pass'
      : policy.action === 'block' || policy.action === 'require_attachment'
      ? 'block'
      : policy.action === 'require_exception'
      ? 'exception_required'
      : 'warning';

    results.push({
      policyId: policy.id,
      policyCode: policy.code,
      policyName: policy.name,
      policyVersion: policy.version,
      scopeLevel,
      priority: policy.priority,
      conflictStrategy,
      effectiveDate: policy.effectiveDate,
      severity,
      triggered: violated,
      action: violated ? policy.action : 'auto_pass',
      thresholdText,
      actualText,
      reason,
    });
  }

  // 重复发票确定性校验
  if (ctx.isDuplicateInvoice) {
    results.unshift({
      policyId: 'sys-dup-inv',
      policyCode: 'SYS-DUP-01',
      policyName: '数电票唯一性防重规则',
      policyVersion: 'v3.0',
      scopeLevel: 'group',
      priority: 0,
      conflictStrategy: 'strictest_wins',
      effectiveDate: '2026-01-01',
      severity: 'block',
      triggered: true,
      action: 'block',
      thresholdText: '发票代码+号码全集团唯一',
      actualText: `与 ${ctx.duplicateOfInvoiceNo || '历史发票'} 重复`,
      reason: `命中强控防重规则：发票号码已存在于系统已报销记录中，存在重复报销高风险`,
    });
  }

  // 红冲 / 作废 / 已隔离封存发票确定性拦截
  if (ctx.invalidInvoiceStatus) {
    const labelMap = {
      red_flushed: '已红冲',
      voided: '已作废',
      quarantined: '已隔离封存（重复/异常票）',
    };
    results.unshift({
      policyId: 'sys-invalid-inv',
      policyCode: 'SYS-TAX-02',
      policyName: '发票税务有效性（红冲/作废/封存）强控规则',
      policyVersion: 'v3.0',
      scopeLevel: 'group',
      priority: 0,
      conflictStrategy: 'strictest_wins',
      effectiveDate: '2026-01-01',
      severity: 'block',
      triggered: true,
      action: 'block',
      thresholdText: '有效可抵扣/可入账状态',
      actualText: `${ctx.invalidInvoiceNo || '当前发票'} 状态为「${labelMap[ctx.invalidInvoiceStatus]}」`,
      reason: `命中强控税务合规规则：该发票处于「${labelMap[ctx.invalidInvoiceStatus]}」状态，严禁作为报销入账凭证，请更换有效数电票`,
    });
  }

  // 多条叠加规则触发时，执行「从严动作裁决」：block > require_attachment > require_exception > warn > auto_pass
  const triggeredItems = results.filter((r) => r.triggered);
  let highestAction: ExpensePolicy['action'] = 'auto_pass';
  if (triggeredItems.some((r) => r.action === 'block')) {
    highestAction = 'block';
  } else if (triggeredItems.some((r) => r.action === 'require_attachment')) {
    highestAction = 'require_attachment';
  } else if (triggeredItems.some((r) => r.action === 'require_exception')) {
    highestAction = 'require_exception';
  } else if (triggeredItems.some((r) => r.action === 'warn')) {
    highestAction = 'warn';
  }

  const effectiveMatchedCount = results.filter((r) => !r.overriddenBy).length;
  const conflictNote =
    conflicts.length > 0 ? `（完成 ${conflicts.length} 项高优规则覆盖裁决）` : '';

  const summaryText =
    triggeredItems.length === 0
      ? `按评估日 ${evaluationDate} 匹配 ${effectiveMatchedCount} 条有效叠加规则${conflictNote}，全部校验通过。`
      : `按评估日 ${evaluationDate} 共触发 ${triggeredItems.length} 条告警${conflictNote}（从严裁决结果：${highestAction}）：${triggeredItems.map((t) => `${t.policyName}(${t.policyVersion})`).join('、')}。`;

  return {
    passed: triggeredItems.length === 0,
    highestAction,
    results,
    conflicts,
    skippedByEffectiveDate,
    evaluationDate,
    summaryText,
  };
}

export function getApplicableTravelStandard(
  policies: ExpensePolicy[],
  city: string,
  jobLevel: JobLevel,
  legalEntityId?: string,
  evaluationDate = '2026-11-25'
) {
  const cityTier = CITY_TIER_MAP[city] || '二线及以下';
  const active = sortPoliciesByEffectivePriority(
    policies.filter((p) => p.status === 'active' && isPolicyEffectiveOnDate(p, evaluationDate))
  );

  const matchHotel = (p: ExpensePolicy) => {
    if (p.policyType !== 'accommodation_standard' && p.policyType !== 'level_standard') return false;
    return p.conditions.every((c) => {
      if (c.field === 'categoryId') return c.value === 'cat-hotel';
      if (c.field === 'legalEntityId') {
        if (!legalEntityId) return false;
        return c.operator === 'in'
          ? c.value.split(',').map((s) => s.trim()).includes(legalEntityId)
          : c.value === legalEntityId;
      }
      if (c.field === 'city') return c.value === city;
      if (c.field === 'cityTier') return c.value === cityTier;
      if (c.field === 'jobLevel') {
        return c.operator === 'in'
          ? c.value.split(',').map((s) => s.trim()).includes(jobLevel)
          : c.value === jobLevel;
      }
      return true;
    });
  };

  const matchedHotelPolicy = active.find(matchHotel);

  let hotelLimit = 450;
  if (matchedHotelPolicy?.limitAmount) {
    hotelLimit = matchedHotelPolicy.limitAmount;
  } else if (cityTier === '一线城市') {
    hotelLimit = jobLevel === 'M3' || jobLevel === 'VP' ? 900 : jobLevel === 'M2' ? 750 : jobLevel === 'M1' ? 600 : 500;
  } else if (cityTier === '新一线城市') {
    hotelLimit = jobLevel === 'M3' || jobLevel === 'VP' ? 700 : jobLevel === 'M1' || jobLevel === 'M2' ? 480 : 420;
  } else {
    hotelLimit = jobLevel === 'M3' || jobLevel === 'VP' ? 550 : 380;
  }

  const flightPol = active.find((p) => p.policyType === 'transport_standard');
  const localPol = active.find((p) => p.policyType === 'travel_standard');
  const mealPol = active.find((p) => p.policyType === 'meal_standard');
  const hospPol = active.find((p) => p.policyType === 'hospitality_standard');

  return {
    cityTier,
    hotelLimit,
    flightLimit: flightPol?.limitAmount ?? 1800,
    localTransLimit: localPol?.limitAmount ?? 200,
    mealLimit: mealPol?.limitAmount ?? 150,
    hospitalityPerCapita: hospPol?.limitAmount ?? 300,
    matchedPolicyIds: [
      matchedHotelPolicy?.id,
      flightPol?.id,
      localPol?.id,
      mealPol?.id,
      hospPol?.id,
    ].filter(Boolean) as string[],
    matchedHotelPolicyName: matchedHotelPolicy?.name || `${cityTier}${jobLevel}住宿标准`,
  };
}

export function checkReimbursementCompliance(params: {
  items: ExpenseItem[];
  employee: Employee;
  budget?: Budget;
  requestReservedAmount?: number;
  policies: ExpensePolicy[];
  categories: ExpenseCategory[];
  invoices: Invoice[];
  reimbursement?: Reimbursement;
  forceLatestPolicies?: boolean; // 供财务“按最新制度试算对比”使用，默认严格遵守单据提交时锁定的历史快照
  allItems?: ExpenseItem[];
  allEvents?: BusinessEvent[];
  allEmployees?: Employee[];
  allTransactions?: Transaction[];
  managerApprovalThreshold?: number;
}): ReimbursementCheckReport {
  const {
    items,
    employee,
    budget,
    requestReservedAmount = 0,
    policies,
    categories,
    invoices,
    reimbursement,
    forceLatestPolicies = false,
    allItems,
    allEvents,
    allEmployees,
    allTransactions,
    managerApprovalThreshold,
  } = params;

  const isLockedNonDraft =
    Boolean(reimbursement?.policySnapshot) &&
    reimbursement?.status !== 'draft' &&
    !forceLatestPolicies;

  const effectivePolicies = isLockedNonDraft
    ? reimbursement!.policySnapshot!.policies
    : policies.filter((p) => p.status === 'active');

  const baseEvalDate = isLockedNonDraft
    ? reimbursement!.policySnapshot!.evaluationDate
    : items[0]?.incurredDate || reimbursement?.policySnapshot?.evaluationDate || '2026-11-25';

  const totalAmount = round2(items.reduce((sum, i) => sum + i.amount, 0));
  const employeeCoPayAmount =
    reimbursement && typeof reimbursement.employeeCoPayAmount === 'number'
      ? round2(Math.max(0, Math.min(totalAmount, reimbursement.employeeCoPayAmount)))
      : round2(items.reduce((sum, i) => sum + (i.employeeCoPayAmount || 0), 0));
  const reimbursableAmount = reimbursement
    ? getReimbursableAmount({
        totalAmount,
        employeeCoPayAmount,
        reimbursableAmount: reimbursement.reimbursableAmount,
      })
    : round2(totalAmount - employeeCoPayAmount);

  const availableBefore = budget
    ? budget.totalAmount - budget.reservedAmount - budget.usedAmount
    : 999999;
  const effectiveAvailable = availableBefore + requestReservedAmount;
  // 财务守恒：企业预算校验一律以企业实际承担金额（reimbursableAmount）为基准，严禁将员工自付差额计入企业预算占用
  const overBudgetAmount = round2(Math.max(0, reimbursableAmount - effectiveAvailable));
  const isOverBudget = budget ? reimbursableAmount > effectiveAvailable + 0.001 : false;

  const issues: ReimbursementIssue[] = [];
  const allEvaluations: RuleEvaluationItem[] = [];
  const allConflicts: PolicyConflictResolution[] = [];

  for (const item of items) {
    const cat = categories.find((c) => c.id === item.categoryId);
    const inv = invoices.find((i) => i.id === item.invoiceId);
    const itemEnterpriseAmt =
      item.employeeCoPayAmount && item.employeeCoPayAmount > 0
        ? getItemReimbursableAmount(item)
        : reimbursement?.coPayAccepted && employeeCoPayAmount > 0 && items.length === 1
        ? reimbursableAmount
        : item.amount;

    const duplicateInv = inv
      ? invoices.find(
          (other) =>
            other.id !== inv.id &&
            other.invoiceCode === inv.invoiceCode &&
            other.invoiceNumber === inv.invoiceNumber
        ) || (inv.verificationStatus === 'duplicate' ? inv : undefined)
      : undefined;

    const invalidStatus =
      inv &&
      (inv.verificationStatus === 'red_flushed' ||
        inv.verificationStatus === 'voided' ||
        inv.verificationStatus === 'quarantined')
        ? inv.verificationStatus
        : undefined;

    const sim = evaluatePoliciesForContext(effectivePolicies, {
      legalEntityId: employee.legalEntityId,
      city: item.city,
      jobLevel: employee.jobLevel,
      categoryId: item.categoryId,
      departmentId: item.departmentId,
      totalAmount: itemEnterpriseAmt,
      quantity: item.quantity,
      unitLabel: item.unitLabel,
      overBudget: false,
      hasInvoice: Boolean(inv),
      hasGuestList:
        item.categoryId !== 'cat-hospitality' ||
        Boolean(item.guestNames && item.guestNames.trim().length > 0),
      isDuplicateInvoice: Boolean(duplicateInv),
      duplicateOfInvoiceNo: duplicateInv?.invoiceNumber,
      invalidInvoiceStatus: invalidStatus,
      invalidInvoiceNo: inv?.invoiceNumber,
      evaluationDate: baseEvalDate,
    });

    allEvaluations.push(...sim.results);
    for (const c of sim.conflicts) {
      if (!allConflicts.some((existing) => existing.id === c.id)) {
        allConflicts.push(c);
      }
    }

    for (const ev of sim.results) {
      if (!ev.triggered) continue;

      if (ev.policyId === 'sys-invalid-inv') {
        issues.push({
          id: `iss-invalid-${item.id}`,
          itemId: item.id,
          itemCode: item.code,
          categoryName: cat?.name || '费用项',
          type: 'duplicate_invoice',
          severity: 'block',
          policyCode: ev.policyCode || 'SYS-TAX-02',
          policyName: ev.policyName,
          policyVersion: ev.policyVersion,
          message: ev.reason,
          fixGuidance: '该发票已红冲、作废或被财务封存，请前往电子凭证中心解绑并更换有效发票。',
          canApplyException: false,
        });
      } else if (ev.policyId === 'sys-dup-inv') {
        issues.push({
          id: `iss-dup-${item.id}`,
          itemId: item.id,
          itemCode: item.code,
          categoryName: cat?.name || '费用项',
          type: 'duplicate_invoice',
          severity: 'block',
          policyCode: 'SYS-DUP-01',
          policyName: ev.policyName,
          policyVersion: ev.policyVersion,
          message: `${item.merchant} 所附发票号 ${inv?.invoiceNumber} 存在重复使用记录`,
          fixGuidance: '请核实该笔采购是否已由本人或同事报销，移除重复发票或替换为正确凭证后再提交。',
          canApplyException: false,
        });
      } else if (ev.action === 'require_attachment') {
        issues.push({
          id: `iss-att-${item.id}-${ev.policyId}`,
          itemId: item.id,
          itemCode: item.code,
          categoryName: cat?.name || '费用项',
          type: 'missing_material',
          severity: 'block',
          policyCode: ev.policyCode || ev.policyId,
          policyName: ev.policyName,
          policyVersion: ev.policyVersion,
          message: ev.reason,
          fixGuidance:
            ev.actualText === '未填写招待名单'
              ? '请在该笔招待明细中补充填写客户单位、招待对象及陪同人数。'
              : '请为该笔明细上传或关联有效的数电发票 / 电子行程单。',
          canApplyException: false,
        });
      } else if (ev.action === 'block') {
        issues.push({
          id: `iss-blk-${item.id}-${ev.policyId}`,
          itemId: item.id,
          itemCode: item.code,
          categoryName: cat?.name || '费用项',
          type: 'over_standard',
          severity: 'block',
          policyCode: ev.policyCode || ev.policyId,
          policyName: ev.policyName,
          policyVersion: ev.policyVersion,
          message: ev.reason,
          fixGuidance: '命中硬阻断制度条款，不允许申请例外，请核减超标金额后提交。',
          canApplyException: false,
        });
      } else if (ev.action === 'require_exception' || ev.action === 'warn') {
        issues.push({
          id: `iss-std-${item.id}-${ev.policyId}`,
          itemId: item.id,
          itemCode: item.code,
          categoryName: cat?.name || '费用项',
          type: 'over_standard',
          severity: ev.action === 'require_exception' ? 'exception_required' : 'warning',
          policyCode: ev.policyCode || ev.policyId,
          policyName: ev.policyName,
          policyVersion: ev.policyVersion,
          message: ev.reason,
          fixGuidance:
            '如属紧急商务场景或房源紧张导致超标，请勾选“申请例外审批”并填写超标业务说明，由部门总监与财务审核。',
          canApplyException: true,
        });
      }
    }

    if (
      cat?.requiresInvoice &&
      !inv &&
      !issues.some((i) => i.itemId === item.id && i.type === 'missing_material')
    ) {
      issues.push({
        id: `iss-cat-inv-${item.id}`,
        itemId: item.id,
        itemCode: item.code,
        categoryName: cat.name,
        type: 'missing_material',
        severity: 'block',
        policyCode: cat.code,
        policyName: `${cat.name}凭证规范`,
        message: `${item.merchant}（¥${item.amount.toLocaleString()}）未关联电子发票`,
        fixGuidance: '请点击“补传/关联发票”补充有效电子凭证后重新检查。',
        canApplyException: false,
      });
    }

    // 软件订阅重复续费确定性检查
    if (item.subscriptionMeta?.isDuplicateRenewal) {
      issues.push({
        id: `iss-sub-dup-${item.id}`,
        itemId: item.id,
        itemCode: item.code,
        categoryName: cat?.name || '软件采购及订阅',
        type: 'over_standard',
        severity: 'exception_required',
        policyCode: 'RULE-SAAS-DUP',
        policyName: '软件订阅重复续费拦截规则',
        message: `软件「${item.subscriptionMeta.softwareName}」（供应商：${item.subscriptionMeta.vendorName}，${item.subscriptionMeta.seatCount} 席位）与部门现行有效订阅周期重叠，疑似重复续费`,
        fixGuidance: '请核实是否与集团采购席位重复；如确属新增独立团队扩容，请申请例外审批并附 IT 部门确认说明。',
        canApplyException: true,
      });
    }
  }

  // 一票关联多明细：票面金额守恒校验
  const invoiceUsageMap = new Map<string, { sum: number; itemIds: string[] }>();
  for (const item of items) {
    if (!item.invoiceId) continue;
    const prev = invoiceUsageMap.get(item.invoiceId) || { sum: 0, itemIds: [] };
    prev.sum = Number((prev.sum + item.amount).toFixed(2));
    prev.itemIds.push(item.id);
    invoiceUsageMap.set(item.invoiceId, prev);
  }
  for (const [invId, usage] of invoiceUsageMap.entries()) {
    const inv = invoices.find((i) => i.id === invId);
    if (inv && usage.sum > inv.totalAmount + 0.01) {
      issues.push({
        id: `iss-inv-over-${invId}`,
        itemId: usage.itemIds[0],
        categoryName: '发票分摊校验',
        type: 'duplicate_invoice',
        severity: 'block',
        policyCode: 'SYS-INV-SPLIT',
        policyName: '一票多明细票面金额守恒校验',
        message: `发票 ${inv.invoiceNumber} 分摊至 ${usage.itemIds.length} 笔明细的合计金额 ¥${usage.sum.toLocaleString()} 超出票面总额 ¥${inv.totalAmount.toLocaleString()}`,
        fixGuidance: '请调整拆分明细金额，确保同一发票分摊金额总和不超过发票价税合计。',
        canApplyException: false,
      });
    }
  }

  // 整单级检查：预算超支 & 大额规则（严格区分 hard_block 刚性拦截 vs soft_warn_exception 软控制例外审批）
  if (isOverBudget) {
    const bdgPolicy = effectivePolicies.find(
      (p) => p.policyType === 'budget_control' && p.status === 'active'
    );
    const isHardBlock = budget?.controlMode === 'hard_block' || bdgPolicy?.action === 'block';
    issues.push({
      id: 'iss-budget-over',
      categoryName: '整单预算校验',
      type: 'over_budget',
      severity: isHardBlock ? 'block' : 'exception_required',
      policyCode: bdgPolicy?.code || 'RULE-BDG-CTRL',
      policyName: isHardBlock
        ? `${bdgPolicy?.name || '预算控制规则'}（刚性拦截）`
        : bdgPolicy?.name || '预算超支控制规则',
      policyVersion: bdgPolicy?.version,
      message: `本单总额 ¥${totalAmount.toLocaleString()} 超出部门当前可用预算（含剩余有效占用）¥${effectiveAvailable.toLocaleString()}，超支 ¥${overBudgetAmount.toLocaleString()}`,
      fixGuidance: isHardBlock
        ? '该预算池已启用刚性控制（Hard Block），禁止超预算提交，请先联系财务调增部门预算或核减费用明细。'
        : '请联系财务追加部门预算，或勾选“申请例外审批”路由至管理层特批。',
      canApplyException: !isHardBlock,
    });
  }

  const highAmtPolicy = effectivePolicies.find(
    (p) => p.policyType === 'over_limit_approval' && p.status === 'active'
  );
  if (highAmtPolicy?.limitAmount && reimbursableAmount > highAmtPolicy.limitAmount) {
    issues.push({
      id: 'iss-high-amt',
      categoryName: '大额单据升级',
      type: 'high_amount',
      severity: 'exception_required',
      policyCode: highAmtPolicy.code,
      policyName: highAmtPolicy.name,
      policyVersion: highAmtPolicy.version,
      message: `企业承担报销额 ¥${reimbursableAmount.toLocaleString()} 超过大额升级门槛 ¥${highAmtPolicy.limitAmount.toLocaleString()}`,
      fixGuidance: '大额单据将自动触发总监及 CFO 双重审批，请确保附齐合同、会议纪要等佐证材料。',
      canApplyException: true,
    });
  }

  // V1.5 AI 假票与明细级风控特征层交叉扫描（高风险/阻断信号强制锁死自动与批量审批）
  const linkedInvoices = items
    .map((it) => invoices.find((inv) => inv.id === it.invoiceId))
    .filter((inv): inv is Invoice => Boolean(inv));
  const computedFraudSignals = analyzeReimbursementFraudSignals({
    reimbursement,
    items,
    invoices: linkedInvoices,
    allInvoices: invoices,
    allItems: allItems || items,
    allEvents: allEvents || [],
    allEmployees: allEmployees || [employee],
    allTransactions: allTransactions || [],
    managerApprovalThreshold,
  });
  const mergedFraudSignals: FraudRiskSignal[] = [...computedFraudSignals];
  if (reimbursement?.fraudSignals) {
    for (const storedSig of reimbursement.fraudSignals) {
      if (!mergedFraudSignals.some((s) => s.code === storedSig.code && s.evidenceField === storedSig.evidenceField)) {
        mergedFraudSignals.push(storedSig);
      }
    }
  }

  for (const sig of mergedFraudSignals) {
    if (sig.severity === 'info') continue;
    issues.push({
      id: `iss-fraud-${sig.id}`,
      categoryName: '反欺诈风控引擎',
      type: 'fraud_risk',
      severity:
        sig.severity === 'block'
          ? 'block'
          : sig.severity === 'high'
          ? 'exception_required'
          : 'warning',
      policyCode: sig.code,
      policyName: sig.title,
      message: sig.detail,
      fixGuidance: sig.suggestedAction,
      canApplyException: false,
    });
  }

  const hasCriticalFraud = hasBlockingOrHighFraudRisk(mergedFraudSignals);
  const isBlocked = issues.some((i) => i.severity === 'block');
  const requiresExceptionApproval = issues.some((i) => i.severity === 'exception_required');
  const hasDuplicate = issues.some((i) => i.type === 'duplicate_invoice');

  let riskLevel: RiskLevel = 'low';
  if (
    hasCriticalFraud ||
    hasDuplicate ||
    isOverBudget ||
    issues.filter((i) => i.severity !== 'warning').length >= 2
  ) {
    riskLevel = 'high';
  } else if (issues.length > 0) {
    riskLevel = 'medium';
  }

  const isAutoPassCandidate =
    !hasCriticalFraud &&
    !isBlocked &&
    !requiresExceptionApproval &&
    issues.length === 0 &&
    reimbursableAmount <= 15000;

  return {
    reimbursementId: reimbursement?.id,
    canDirectSubmit: !isBlocked && !requiresExceptionApproval && !hasCriticalFraud,
    requiresExceptionApproval,
    isBlocked,
    riskLevel,
    isAutoPassCandidate,
    issues,
    evaluations: allEvaluations,
    conflicts: allConflicts,
    fraudSignals: mergedFraudSignals,
    reimbursableAmount,
    employeeCoPayAmount,
    usedSnapshot: isLockedNonDraft ? reimbursement?.policySnapshot : undefined,
    isUsingLockedSnapshot: isLockedNonDraft,
    budgetImpact: {
      budgetName: budget?.name || '默认部门预算池',
      totalBudget: budget?.totalAmount || 0,
      availableBefore,
      requestReserved: requestReservedAmount,
      reimbursementAmount: reimbursableAmount,
      overBudgetAmount,
      isOverBudget,
    },
  };
}

/**
 * V1.2 企业卡/企业支付工具实时交易规则校验（复用同一套统一规则引擎，并收口禁刷商户、周期限额、允许类目与缺票校验）
 */
export function evaluateCorporateCardRules(params: {
  policies: ExpensePolicy[];
  legalEntityId: string;
  departmentId: string;
  jobLevel: JobLevel;
  categoryId: string;
  city: string;
  amount: number;
  instrumentType: PaymentInstrumentType;
  merchantCategory: string;
  merchant?: string;
  hasInvoice: boolean;
  overBudget: boolean;
  evaluationDate?: string;
  instrument?: {
    code?: string;
    singleTxnLimit?: number;
    periodLimit?: number;
    usedLimit?: number;
    allowedCategories?: string[];
    blockedMerchants?: string[];
  };
}): PolicySimulationResult {
  const evalDate = params.evaluationDate || '2026-11-25';
  const base = evaluatePoliciesForContext(params.policies, {
    legalEntityId: params.legalEntityId,
    city: params.city,
    jobLevel: params.jobLevel,
    categoryId: params.categoryId,
    departmentId: params.departmentId,
    totalAmount: params.amount,
    quantity: 1,
    unitLabel: '笔',
    overBudget: params.overBudget,
    hasInvoice: params.hasInvoice,
    hasGuestList: true,
    spendMode: 'corporate_card',
    paymentInstrumentType: params.instrumentType,
    merchantCategory: params.merchantCategory,
    evaluationDate: evalDate,
  });

  const extraResults = [...base.results];
  const inst = params.instrument;

  // 1. 支付工具级受限/禁刷商户关键词校验（收口至统一规则引擎）
  if (inst?.blockedMerchants && inst.blockedMerchants.length > 0) {
    const hitKw = inst.blockedMerchants.find(
      (kw) =>
        (params.merchant || '').includes(kw) ||
        (params.merchantCategory || '').includes(kw)
    );
    const alreadyHasMcc = extraResults.some((r) => r.policyCode === 'RULE-CARD-MCC-01');
    if (hitKw && !alreadyHasMcc) {
      extraResults.unshift({
        policyId: 'pol-14',
        policyCode: 'RULE-CARD-MCC-01',
        policyName: '企业卡禁止商户与高风险消费类别拦截',
        policyVersion: 'v1.0',
        scopeLevel: 'group',
        priority: 1,
        conflictStrategy: 'strictest_wins',
        effectiveDate: '2026-01-01',
        severity: 'block',
        triggered: true,
        action: 'block',
        thresholdText: `禁止商户关键词：${inst.blockedMerchants.join('/')}`,
        actualText: params.merchant || params.merchantCategory,
        reason: `触发《企业卡禁止商户与高风险消费类别拦截》：商户命中禁刷关键词「${hitKw}」，强制阻断入账`,
      });
    }
  }

  // 2. 支付工具周期限额校验（periodLimit）
  if (inst?.periodLimit && inst.periodLimit > 0) {
    const projectedUsed = Number(((inst.usedLimit || 0) + params.amount).toFixed(2));
    if (projectedUsed > inst.periodLimit) {
      extraResults.push({
        policyId: 'pol-15',
        policyCode: 'RULE-CARD-PERIOD-01',
        policyName: '企业信用卡月度周期消费额度管控',
        policyVersion: 'v1.0',
        scopeLevel: 'department',
        priority: 2,
        conflictStrategy: 'strictest_wins',
        effectiveDate: '2026-01-01',
        severity: 'block',
        triggered: true,
        action: 'block',
        thresholdText: `周期累计 ≤ ¥${inst.periodLimit.toLocaleString()}`,
        actualText: `累计 ¥${projectedUsed.toLocaleString()}`,
        reason: `触发《企业信用卡月度周期消费额度管控》：本次消费后周期累计 ¥${projectedUsed.toLocaleString()} 超出支付工具周期上限 ¥${inst.periodLimit.toLocaleString()}`,
      });
    }
  }

  // 3. 支付工具允许消费类目校验（allowedCategories）
  if (
    inst?.allowedCategories &&
    inst.allowedCategories.length > 0 &&
    params.categoryId &&
    !inst.allowedCategories.includes(params.categoryId)
  ) {
    extraResults.push({
      policyId: 'pol-card-cat-guard',
      policyCode: 'RULE-CARD-CAT-01',
      policyName: '支付工具授权消费类目校验',
      policyVersion: 'v1.0',
      scopeLevel: 'department',
      priority: 3,
      conflictStrategy: 'strictest_wins',
      effectiveDate: '2026-01-01',
      severity: 'exception_required',
      triggered: true,
      action: 'require_exception',
      thresholdText: `授权类目 (${inst.allowedCategories.length}类)`,
      actualText: params.categoryId,
      reason: `触发《支付工具授权消费类目校验》：消费类目不在 ${inst.code || '该支付工具'} 授权类目清单内，须提交例外审批`,
    });
  }

  // 4. 企业卡消费超 ¥200 缺票提示/拦截校验
  if (!params.hasInvoice && params.amount > 200) {
    extraResults.push({
      policyId: 'pol-card-inv-guard',
      policyCode: 'RULE-CARD-INV-01',
      policyName: '企业卡消费超额电子凭证补传规范',
      policyVersion: 'v1.0',
      scopeLevel: 'group',
      priority: 4,
      conflictStrategy: 'stack_all',
      effectiveDate: '2026-01-01',
      severity: 'warning',
      triggered: true,
      action: 'require_attachment',
      thresholdText: '单笔 > ¥200 须关联电子发票',
      actualText: `¥${params.amount.toLocaleString()}（暂未关联发票）`,
      reason: `触发《企业卡消费超额电子凭证补传规范》：单笔 ¥${params.amount.toLocaleString()} 超 ¥200 未附电子发票，财务入账前须补传`,
    });
  }

  const actionRank: Record<ExpensePolicy['action'], number> = {
    auto_pass: 0,
    warn: 1,
    require_attachment: 2,
    require_exception: 3,
    block: 4,
  };
  let highestAction: ExpensePolicy['action'] = base.highestAction;
  for (const r of extraResults) {
    if (actionRank[r.action] > actionRank[highestAction]) {
      highestAction = r.action;
    }
  }

  const passed =
    extraResults.filter((r) => r.action === 'block' || r.action === 'require_exception').length ===
    0;

  return {
    ...base,
    passed,
    highestAction,
    results: extraResults,
    summaryText:
      extraResults.length === 0
        ? base.summaryText
        : `按评估日 ${evalDate} 共触发 ${extraResults.length} 条企业卡规则（从严裁决：${highestAction}）：${extraResults
            .map((r) => r.policyName)
            .join('、')}。`,
  };
}

/**
 * V1.2 SaaS 订阅续费 / 供应商对公付款规则校验（复用同一套统一规则引擎，含 SaaS 低利用率复审）
 */
export function evaluateUnifiedSpendRules(params: {
  policies: ExpensePolicy[];
  spendMode: SpendMode;
  legalEntityId: string;
  departmentId: string;
  jobLevel: JobLevel;
  categoryId: string;
  amount: number;
  overBudget: boolean;
  hasInvoice: boolean;
  saasUsageRatePct?: number;
  saasMinUsageRatePct?: number;
  evaluationDate?: string;
}): PolicySimulationResult {
  const evalDate = params.evaluationDate || '2026-11-25';
  const base = evaluatePoliciesForContext(params.policies, {
    legalEntityId: params.legalEntityId,
    city: '上海',
    jobLevel: params.jobLevel,
    categoryId: params.categoryId,
    departmentId: params.departmentId,
    totalAmount: params.amount,
    quantity: 1,
    unitLabel: params.spendMode === 'saas_subscription' ? '年' : '单',
    overBudget: params.overBudget,
    hasInvoice: params.hasInvoice,
    hasGuestList: true,
    spendMode: params.spendMode,
    evaluationDate: evalDate,
  });

  const extraResults = [...base.results];
  const minUsage = params.saasMinUsageRatePct ?? 50;
  if (
    params.spendMode === 'saas_subscription' &&
    typeof params.saasUsageRatePct === 'number' &&
    params.saasUsageRatePct < minUsage
  ) {
    extraResults.push({
      policyId: 'pol-18',
      policyCode: 'RULE-SAAS-RENEW-01',
      policyName: 'SaaS 低利用率续费复审拦截规则',
      policyVersion: 'v1.0',
      scopeLevel: 'group',
      priority: 2,
      conflictStrategy: 'stack_all',
      effectiveDate: '2026-01-01',
      severity: 'exception_required',
      triggered: true,
      action: 'require_exception',
      thresholdText: `席位活跃率 ≥ ${minUsage}%`,
      actualText: `${params.saasUsageRatePct}%`,
      reason: `触发《SaaS 持续订阅续费与低利用率复审规则》：当前席位活跃率 ${params.saasUsageRatePct}% 低于门槛 ${minUsage}%，禁止静默自动续费，须缩减席位或管理层特批`,
    });
  }

  const actionRank: Record<ExpensePolicy['action'], number> = {
    auto_pass: 0,
    warn: 1,
    require_attachment: 2,
    require_exception: 3,
    block: 4,
  };
  let highestAction: ExpensePolicy['action'] = base.highestAction;
  for (const r of extraResults) {
    if (actionRank[r.action] > actionRank[highestAction]) {
      highestAction = r.action;
    }
  }

  return {
    ...base,
    passed: extraResults.length === 0,
    highestAction,
    results: extraResults,
    summaryText:
      extraResults.length === 0
        ? base.summaryText
        : `按评估日 ${evalDate} 共触发 ${extraResults.length} 条统一支出规则（从严裁决：${highestAction}）：${extraResults
            .map((r) => r.policyName)
            .join('、')}。`,
  };
}


