import { createPolicySnapshot } from '../engines/ruleEngine';
import {
  DemoScenarioId,
  PageId,
  PlatformState,
  UserRole,
} from '../types/domain';

export function deepCloneState<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export interface DemoSnapshotInventory {
  budgetLedgerEntries: number;
  budgetReservations: number;
  approvals: number;
  invoices: number;
  expenseItems: number;
  reimbursements: number;
  accountingEntries: number;
  payments: number;
  archiveRecords: number;
  businessEvents: number;
  expenseRequests: number;
  transactions: number;
  policies: number;
  auditLogs: number;
  paymentInstruments: number;
  purchaseContracts: number;
  accountsPayable: number;
  saasSubscriptions: number;
}

export function getDemoSnapshotInventory(state: PlatformState): DemoSnapshotInventory {
  return {
    budgetLedgerEntries: state.budgets.reduce((sum, b) => sum + b.ledger.length, 0),
    budgetReservations: state.budgetReservations.length,
    approvals: state.approvals.length,
    invoices: state.invoices.length,
    expenseItems: state.expenseItems.length,
    reimbursements: state.reimbursements.length,
    accountingEntries: state.accountingEntries.length,
    payments: state.payments.length,
    archiveRecords: state.archiveRecords.length,
    businessEvents: state.businessEvents.length,
    expenseRequests: state.expenseRequests.length,
    transactions: state.transactions.length,
    policies: state.policies.length,
    auditLogs: state.auditLogs.length,
    paymentInstruments: state.paymentInstruments.length,
    purchaseContracts: state.purchaseContracts.length,
    accountsPayable: state.accountsPayable.length,
    saasSubscriptions: state.saasSubscriptions.length,
  };
}

export interface DemoStepSpec {
  stepNo: number;
  title: string;
  role: UserRole;
  roleLabel: string;
  targetPage: PageId;
  instruction: string;
  isDone: (state: PlatformState) => boolean;
}

export interface DemoScenarioDef {
  id: DemoScenarioId;
  code: string;
  title: string;
  tagline: string;
  businessValue: string;
  startRole: UserRole;
  startPage: PageId;
  focusEventId: string;
  focusSummary: (state: PlatformState) => string;
  steps: DemoStepSpec[];
}

export const DEMO_SCENARIOS: DemoScenarioDef[] = [
  {
    id: 'A_travel',
    code: '场景 A',
    title: '标准差旅报销全闭环',
    tagline: '申请 → 预算占用 → 审批 → 消费 → 发票 → 报销 → 财务审核 → 核算 → 付款 → 归档',
    businessValue: '向客户证明员工无需背诵制度，一笔差旅从源头事件到电子档案全自动打通。',
    startRole: 'employee',
    startPage: 'emp-requests',
    focusEventId: 'evt-demo-a',
    focusSummary: (s) => {
      const req = s.expenseRequests.find((r) => r.businessEventId === 'evt-demo-a');
      const rbm = s.reimbursements.find((r) => r.businessEventId === 'evt-demo-a');
      const pay = rbm ? s.payments.find((p) => p.reimbursementId === rbm.id) : undefined;
      const arc = s.archiveRecords.find((a) => a.businessEventId === 'evt-demo-a');
      if (arc) return `已完成归档（档案号 ${arc.archiveNo}），预算已自动核销并释放差额`;
      if (pay) return `付款单 ${pay.paymentNo} 状态：${pay.status === 'paid' ? '已打款到账' : '待出纳确认付款'}`;
      if (rbm) return `报销单 ${rbm.code} 状态：${rbm.status}（¥${rbm.totalAmount.toLocaleString()}）`;
      if (req) return `事前申请 ${req.code} 状态：${req.status}（预占预算 ¥${req.totalEstimatedAmount.toLocaleString()}）`;
      return '待员工发起北京 3 天客户拜访差旅申请';
    },
    steps: [
      {
        stepNo: 1,
        title: '员工提交事前出差申请并实时预占预算',
        role: 'employee',
        roleLabel: '员工 · 张明',
        targetPage: 'emp-requests',
        instruction: '查看已预置的「北京 3 天客户拜访」申请或点击「新建申请」提交，确认自动锁定部门预算。',
        isDone: (s) => s.expenseRequests.some((r) => r.businessEventId === 'evt-demo-a'),
      },
      {
        stepNo: 2,
        title: '管理者审批事前申请（看业务背景与预算影响）',
        role: 'manager',
        roleLabel: '管理者 · 陈志远',
        targetPage: 'mgr-approvals',
        instruction: '在审批管理中批准 REQ-DEMO-A，申请状态变为已批准并允许生成消费。',
        isDone: (s) =>
          s.expenseRequests.some((r) => r.businessEventId === 'evt-demo-a' && r.status === 'approved'),
      },
      {
        stepNo: 3,
        title: '模拟行程消费与发票入库并一键提交报销',
        role: 'employee',
        roleLabel: '员工 · 张明',
        targetPage: 'emp-requests',
        instruction: '在申请详情点击「模拟完成出差并生成消费与发票」，随后进入「我的报销」核对无误后提交。',
        isDone: (s) =>
          s.reimbursements.some(
            (r) => r.businessEventId === 'evt-demo-a' && r.status !== 'draft'
          ),
      },
      {
        stepNo: 4,
        title: '财务智能审核通过（低风险一键放行）',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-audit',
        instruction: '验证规则全绿无风险，点击通过或批量放行进入待核算状态。',
        isDone: (s) =>
          s.reimbursements.some(
            (r) =>
              r.businessEventId === 'evt-demo-a' &&
              ['approved_for_accounting', 'accounted', 'paying', 'paid', 'archived'].includes(r.status)
          ),
      },
      {
        stepNo: 5,
        title: '财务核算制证、银企付款与自动电子归档',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-accounting',
        instruction: '在「财务核算」生成记账凭证（可同步冲销借款），再去「付款管理」确认银企回执完成归档。',
        isDone: (s) => s.archiveRecords.some((a) => a.businessEventId === 'evt-demo-a'),
      },
    ],
  },
  {
    id: 'B_over_standard',
    code: '场景 B',
    title: '超标准费用例外审批闭环',
    tagline: '北京住宿 ¥850/晚（超 ¥600/晚标准）→ 规则引擎识别 → 例外申请 → 总监签批 → 财务复核',
    businessValue: '演示确定性规则如何精准拦下超标，同时允许合理商务场景走合规例外流程。',
    startRole: 'employee',
    startPage: 'emp-reimbursements',
    focusEventId: 'evt-demo-b',
    focusSummary: (s) => {
      const rbm = s.reimbursements.find((r) => r.businessEventId === 'evt-demo-b');
      if (!rbm) return '待定位超标报销单';
      return `报销单 ${rbm.code}（¥${rbm.totalAmount.toLocaleString()} · 住宿 ¥850/晚超标）当前状态：${rbm.status}`;
    },
    steps: [
      {
        stepNo: 1,
        title: '员工提交超标住宿报销并申请例外审批',
        role: 'employee',
        roleLabel: '员工 · 张明',
        targetPage: 'emp-reimbursements',
        instruction: '打开 RBM-DEMO-B（北京国贸酒店 2 晚 ¥1,700，单价 ¥850 超 ¥600 标准），填写超标说明并勾选例外审批提交。',
        isDone: (s) =>
          s.reimbursements.some((r) => r.id === 'rbm-demo-b' && r.status !== 'draft'),
      },
      {
        stepNo: 2,
        title: '管理者审批超标例外申请',
        role: 'manager',
        roleLabel: '管理者 · 陈志远',
        targetPage: 'mgr-approvals',
        instruction: '查看超标说明与规则命中依据，决定批准该例外申请，路由至财务精审。',
        isDone: (s) =>
          s.approvals.some((a) => a.targetId === 'rbm-demo-b' && a.status === 'approved'),
      },
      {
        stepNo: 3,
        title: '财务人工精审并记录留痕意见',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-audit',
        instruction: '核对规则超标详情与总监签批记录，填写人工审核意见并放行进入核算。',
        isDone: (s) =>
          s.reimbursements.some(
            (r) =>
              r.id === 'rbm-demo-b' &&
              ['approved_for_accounting', 'accounted', 'paying', 'paid', 'archived'].includes(r.status)
          ),
      },
    ],
  },
  {
    id: 'C_over_budget',
    code: '场景 C',
    title: '刚性超预算阻断与预算调剂',
    tagline: '市场部可用预算仅余 ¥2,500（刚性控制）→ ¥18,000 报销被硬阻断 → 财务追加调剂预算 → 恢复提交',
    businessValue: '证明「预算总额 - 已使用 - 已占用 = 可用余额」强控制，刚性预算绝不允许绕过。',
    startRole: 'finance',
    startPage: 'fin-budgets',
    focusEventId: 'evt-demo-c',
    focusSummary: (s) => {
      const bdg = s.budgets.find((b) => b.id === 'bdg-dept-mkt');
      const avail = bdg ? bdg.totalAmount - bdg.usedAmount - bdg.reservedAmount : 0;
      return `市场部预算池（刚性拦截）当前可用余额 ${avail >= 0 ? `¥${avail.toLocaleString()}` : `-¥${Math.abs(avail).toLocaleString()}`}`;
    },
    steps: [
      {
        stepNo: 1,
        title: '核验刚性预算不足导致报销被规则引擎硬阻断',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-audit',
        instruction: '在费用审核中查看 RBM-DEMO-C（¥18,000 市场峰会展台费），确认因市场部仅余 ¥2,500 触发刚性拦截。',
        isDone: (s) => {
          const bdg = s.budgets.find((b) => b.id === 'bdg-dept-mkt');
          return Boolean(bdg && bdg.totalAmount > 120000);
        },
      },
      {
        stepNo: 2,
        title: '财务在预算管理中为市场部追加调剂 ¥25,000 预算',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-budgets',
        instruction: '选中「市场与品牌增长部 Q4 峰会与推广预算」，点击预算调剂增加 ¥25,000，观察预算进度条与台账实时变化。',
        isDone: (s) => {
          const bdg = s.budgets.find((b) => b.id === 'bdg-dept-mkt');
          return Boolean(bdg && bdg.totalAmount - bdg.usedAmount - bdg.reservedAmount >= 18000);
        },
      },
      {
        stepNo: 3,
        title: '返回费用审核确认超预算阻断解除并放行',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-audit',
        instruction: '重新检视 RBM-DEMO-C，确认预算校验通过并执行审核放行。',
        isDone: (s) =>
          s.reimbursements.some(
            (r) =>
              r.id === 'rbm-demo-c' &&
              ['approved_for_accounting', 'accounted', 'paying', 'paid', 'archived'].includes(r.status)
          ),
      },
    ],
  },
  {
    id: 'D_complex_invoice',
    code: '场景 D',
    title: '一票多明细拆分、多项目分摊与重复票拦截',
    tagline: '单张 ¥1,500 酒店餐饮联票拆分 2 笔明细 + 60%/40% 多项目成本分摊 + 重复发票号 40192837 硬阻断',
    businessValue: '直击企业真实财务痛点，展示系统对复杂票据、多项目核算与防重风控的严谨建模。',
    startRole: 'employee',
    startPage: 'emp-reimbursements',
    focusEventId: 'evt-demo-d',
    focusSummary: (s) => {
      const splitCount = s.expenseItems.filter((i) => i.invoiceId === 'inv-demo-d-split').length;
      const dupCnt = s.invoices.filter((i) => i.verificationStatus === 'duplicate').length;
      return `演示发票已关联 ${splitCount} 笔费用明细 · 当前全库拦截重复发票 ${dupCnt} 张`;
    },
    steps: [
      {
        stepNo: 1,
        title: '在报销单中对单张 ¥1,500 发票执行「一票拆分多明细」',
        role: 'employee',
        roleLabel: '员工 · 张明',
        targetPage: 'emp-reimbursements',
        instruction: '选中 RBM-DEMO-D，点击明细的「一票拆多明细」将 ¥1,500 拆分为住宿 ¥1,200 + 餐饮 ¥300（税额按比例自动分摊）。',
        isDone: (s) => s.expenseItems.filter((i) => i.invoiceId === 'inv-demo-d-split').length > 1,
      },
      {
        stepNo: 2,
        title: '配置单笔费用的多项目按比例分摊（如 60% / 40%）',
        role: 'employee',
        roleLabel: '员工 · 张明',
        targetPage: 'emp-reimbursements',
        instruction: '点击明细「多项目分摊」，确认两个项目占比之和为 100% 并保存。',
        isDone: (s) =>
          s.expenseItems.some(
            (i) => i.businessEventId === 'evt-demo-d' && (i.projectAllocations?.length || 0) > 1
          ),
      },
      {
        stepNo: 3,
        title: '切换财务视角验证重复发票 40192837 被硬拦截',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-invoices',
        instruction: '进入「电子凭证管理」或「费用审核」，查看重复发票 40192837 的高危阻断提示与原始凭证。',
        isDone: (s) => s.invoices.some((i) => i.verificationStatus === 'duplicate'),
      },
    ],
  },
  {
    id: 'E_payment_failure',
    code: '场景 E',
    title: '银企付款退票、预算锁定与重发归档',
    tagline: '核算制证完成 → 模拟银行退票失败 → 验证预算保持锁定不误核销 → 修正重试付款 → 自动归档',
    businessValue: '证明「报销通过 ≠ 已经付款」，资金退票时预算账实严格守恒、绝不提前核销。',
    startRole: 'finance',
    startPage: 'fin-payments',
    focusEventId: 'evt-demo-e',
    focusSummary: (s) => {
      const pay = s.payments.find((p) => p.id === 'pay-demo-e');
      if (!pay) return '待查看演示付款单';
      const labels = {
        pending: '待出纳发起（未付款）',
        processing: '银企处理中（可点击模拟银行退票）',
        failed: `退票失败（${pay.failReason || '收款账号有误'} · 预算锁定中）`,
        paid: `已打款到账（回单 ${pay.bankSerialNo || '已回写'}）`,
      };
      return `付款单 ${pay.paymentNo}（¥${pay.amount.toLocaleString()}）：${labels[pay.status]}`;
    },
    steps: [
      {
        stepNo: 1,
        title: '对处理中的付款单执行「模拟银行退票失败」',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-payments',
        instruction: '在付款管理中找到 PAY-DEMO-E，点击「模拟银行退票」，观察状态变为付款失败且预算维持锁定。',
        isDone: (s) =>
          s.payments.some((p) => p.id === 'pay-demo-e' && (p.status === 'failed' || (p.retryCount || 0) > 0)),
      },
      {
        stepNo: 2,
        title: '核对预算台账中的「付款失败保持锁定」留痕',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-budgets',
        instruction: '在预算管理中确认该笔金额未错误转入「已使用」，保留原事前占用锁定状态。',
        isDone: (s) =>
          s.budgets.some((b) => b.ledger.some((l) => l.action === 'payment_failed_hold')),
      },
      {
        stepNo: 3,
        title: '修正账号并重新发起付款直至到账与电子归档',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-payments',
        instruction: '点击「修正并重发付款」，再推进确认银企到账，验证预算自动核销并生成电子档案。',
        isDone: (s) => s.payments.some((p) => p.id === 'pay-demo-e' && p.status === 'paid'),
      },
    ],
  },
  {
    id: 'F_policy_change',
    code: '场景 F',
    title: '企业制度变更、沙箱回测与历史快照隔离',
    tagline: '财务调整北京住宿标准并发布新版本 → 验证新申请立即生效 → 验证历史在途单据锁定旧版快照不受影响',
    businessValue: '展示规则中心真正的版本治理能力：制度迭代可回测、可对照、不破坏在途历史单据。',
    startRole: 'finance',
    startPage: 'fin-rules',
    focusEventId: 'evt-01',
    focusSummary: (s) => {
      const pol = s.policies.find((p) => p.id === 'pol-01');
      return `规则《${pol?.name || '北京出差住宿标准'}》当前版本 ${pol?.version || 'v2.1'} · 上限 ¥${pol?.limitAmount ?? 600}/晚`;
    },
    steps: [
      {
        stepNo: 1,
        title: '在规则中心调整「北京出差住宿标准」上限并查看批量回测',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-rules',
        instruction: '选中 RULE-HTL-BJ-M1（¥600/晚），修改为 ¥750/晚，在右侧切换「真实单据回测」预览影响并发布新版本 v2.2。',
        isDone: (s) => {
          const p = s.policies.find((x) => x.id === 'pol-01');
          return Boolean(p && p.version !== 'v2.1');
        },
      },
      {
        stepNo: 2,
        title: '验证历史在途报销单仍严格锁定原版本快照 v2.1',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-audit',
        instruction: '进入费用审核打开历史已提交单据，确认锁定原快照；点击「与最新制度对比」可实时查看差异。',
        isDone: (s) => {
          const p = s.policies.find((x) => x.id === 'pol-01');
          return Boolean(p && p.version !== 'v2.1' && s.reimbursements.some((r) => r.policySnapshot));
        },
      },
      {
        stepNo: 3,
        title: '切换员工视角发起新北京出差申请验证新标准自动生效',
        role: 'employee',
        roleLabel: '员工 · 张明',
        targetPage: 'emp-requests',
        instruction: '点击「新建申请」输入北京出差 3 天，确认 AI 与规则引擎已按最新 ¥750/晚自动估算与控标。',
        isDone: (s) =>
          s.expenseRequests.some(
            (r) => r.destinationCity === '北京' && r.createdAt > '2026-11-25 10:00'
          ),
      },
    ],
  },
  {
    id: 'G_corporate_card',
    code: '场景 G',
    title: '企业信用卡消费、AI匹配与直付入账闭环',
    tagline: '企业卡刷卡交易 → 自动/AI建议/未匹配/冲突分诊 → 补录发票 → 财务直付入账与归档（绝不生成员工报销付款）',
    businessValue: '证明企业信用卡与虚拟卡消费独立闭环管理，与员工个人垫付报销彻底隔离、零重复打款。',
    startRole: 'finance',
    startPage: 'fin-card-spend',
    focusEventId: 'evt-v12-card-1',
    focusSummary: (s) => {
      const txn1 = s.transactions.find((t) => t.id === 'txn-v12-01');
      const txn2 = s.transactions.find((t) => t.id === 'txn-v12-02');
      const archivedCnt = s.transactions.filter(
        (t) => t.spendMode === 'corporate_card' && t.cardSettlementStatus === 'archived'
      ).length;
      return `企业卡已直付归档 ${archivedCnt} 笔 · 阿里云直付状态：${txn1?.cardSettlementStatus || '待核验'} · AI建议交易：${txn2?.v12MatchState || '待确认'}`;
    },
    steps: [
      {
        stepNo: 1,
        title: '确认 AI 匹配建议或处理待匹配队列中的企业卡交易',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-card-spend',
        instruction: '在「企业消费与支付」中查看 txn-v12-02（AI建议匹配）或 txn-v12-03（无法匹配队列），审阅匹配依据后点击确认归属。',
        isDone: (s) =>
          s.transactions.some(
            (t) =>
              (t.id === 'txn-v12-02' || t.id === 'txn-v12-03') &&
              t.v12MatchState === 'auto_matched'
          ),
      },
      {
        stepNo: 2,
        title: '为缺票企业卡消费（张江会议茶歇）补传电子发票',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-card-spend',
        instruction: '选中 CTX-261123-05（¥1,520），点击「补传/关联电子发票」，验证状态自动转为待财务核验入账。',
        isDone: (s) => s.transactions.some((t) => t.id === 'txn-v12-05' && Boolean(t.invoiceId)),
      },
      {
        stepNo: 3,
        title: '对已核验企业卡交易直接制证入账并归档（零员工报销付款）',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-card-spend',
        instruction: '选中 CTX-261122-01（¥2,680 阿里云算力），点击「直接财务核算入账并归档」，验证生成企业卡凭证与电子档案且未生成员工报销单。',
        isDone: (s) =>
          s.transactions.some(
            (t) => t.id === 'txn-v12-01' && t.cardSettlementStatus === 'archived'
          ),
      },
    ],
  },
  {
    id: 'H_supplier_ap',
    code: '场景 H',
    title: '供应商采购合同、分期应付付款与退票重试',
    tagline: '华为维保合同 ¥48,000 → 首期应付 ¥28,800 → 两期分批对公付款 + 模拟退票校验守恒 → 重试到账归档',
    businessValue: '演示对公采购与应付账款严谨账实守恒：应付总额 = 已付 + 未付，退票不扣未付、付款不重复计费用。',
    startRole: 'finance',
    startPage: 'fin-suppliers-ap',
    focusEventId: 'evt-v12-ap-1',
    focusSummary: (s) => {
      const ap = s.accountsPayable.find((a) => a.id === 'ap-01');
      if (!ap) return '待查看供应商应付 AP-202611-001';
      return `应付 ${ap.code}（总额 ¥${ap.totalAmount.toLocaleString()}）：已付 ¥${ap.paidAmount.toLocaleString()} / 未付 ¥${ap.unpaidAmount.toLocaleString()} · 状态 ${ap.status}`;
    },
    steps: [
      {
        stepNo: 1,
        title: '对华为维保首期应付（¥28,800）发起第一笔部分对公付款并确认到账',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-suppliers-ap',
        instruction: '在「供应商与应付管理」选中 AP-202611-001，输入首笔金额（如 ¥18,800）发起对公付款，并点击确认对公到账，观察状态变为部分付款。',
        isDone: (s) => {
          const ap = s.accountsPayable.find((a) => a.id === 'ap-01');
          return Boolean(ap && ap.paidAmount > 0);
        },
      },
      {
        stepNo: 2,
        title: '发起尾款对公付款并模拟银行退票（验证未付余额不误减）',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-suppliers-ap',
        instruction: '发起剩余金额的对公付款，推进至处理中后点击「模拟退票失败」，核对 AP 未付余额与预算保持不变，再点击「修正并重发付款」。',
        isDone: (s) =>
          s.payments.some(
            (p) =>
              p.accountsPayableId === 'ap-01' &&
              (p.status === 'failed' || (p.retryCount || 0) > 0)
          ),
      },
      {
        stepNo: 3,
        title: '确认尾款重发到账，核验清账凭证（仅借应付贷银行）与自动归档',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-suppliers-ap',
        instruction: '确认尾款到账后，核验 AP-202611-001 未付余额归零、自动电子归档，并在凭证中心确认清账分录绝未重复计费用。',
        isDone: (s) => {
          const ap = s.accountsPayable.find((a) => a.id === 'ap-01');
          return Boolean(ap && ap.unpaidAmount === 0 && (ap.status === 'paid' || ap.status === 'archived'));
        },
      },
    ],
  },
  {
    id: 'I_saas_renewal',
    code: '场景 I',
    title: 'SaaS 订阅续费审批、低利用率治理与周期摊销',
    tagline: 'Figma 到期续费评估 → 席位/金额变动规则与预算校验 → 管理者签批 → 低活重叠工具取消 → 月度待摊计提',
    businessValue: '把企业隐形持续性 SaaS 成本管起来，做到续费有审批、闲置有数据依据、摊销有标准凭证。',
    startRole: 'finance',
    startPage: 'fin-saas-subs',
    focusEventId: 'evt-v12-saas-1',
    focusSummary: (s) => {
      const figma = s.saasSubscriptions.find((x) => x.id === 'saas-01');
      const cancelledCnt = s.saasSubscriptions.filter((x) => x.status === 'cancelled').length;
      const amortCnt = s.accountingEntries.filter((a) => a.sourceType === 'saas_amortization').length;
      return `Figma 状态：${figma?.status || '待续费'} · 已取消低效订阅 ${cancelledCnt} 项 · 已计提摊销凭证 ${amortCnt} 张`;
    },
    steps: [
      {
        stepNo: 1,
        title: '对即将到期的 Figma Enterprise 发起续费评估并提交审批',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-saas-subs',
        instruction: '在「SaaS 与持续性支出」选中 SUB-2025-001（Figma），点击「发起续费评估审批」，观察自动对比席位/金额差异及预算校验。',
        isDone: (s) => {
          const sub = s.saasSubscriptions.find((x) => x.id === 'saas-01');
          return Boolean(sub && (sub.status === 'renewing' || sub.status === 'renewed'));
        },
      },
      {
        stepNo: 2,
        title: '切换管理者审批通过该 SaaS 续费申请',
        role: 'manager',
        roleLabel: '管理者 · 陈志远',
        targetPage: 'mgr-approvals',
        instruction: '在管理者审批中查看 Figma 续费席位利用率与预算影响，批准通过后订阅状态更新为已续费。',
        isDone: (s) => {
          const sub = s.saasSubscriptions.find((x) => x.id === 'saas-01');
          return Boolean(sub && sub.status === 'renewed');
        },
      },
      {
        stepNo: 3,
        title: '治理低利用率/功能重叠订阅（取消）并计提本月 SaaS 摊销凭证',
        role: 'finance',
        roleLabel: '财务 · 林静',
        targetPage: 'fin-saas-subs',
        instruction: '对活跃率偏低的蓝湖(33%)或智数BI(20%)执行「取消订阅」，并对 Figma 执行一次「计提本月摊销凭证」。',
        isDone: (s) =>
          s.saasSubscriptions.some((x) => x.status === 'cancelled') &&
          s.accountingEntries.some((a) => a.sourceType === 'saas_amortization'),
      },
    ],
  },
];

export function buildDemoScenarioState(
  scenarioId: DemoScenarioId,
  createCleanBase: () => PlatformState
): PlatformState {
  // 每次加载/重置均基于完全深拷贝的纯净基线构建，确保 6 套场景之间零引用共享、零跨场景污染
  const base = deepCloneState(createCleanBase());
  const def = DEMO_SCENARIOS.find((d) => d.id === scenarioId)!;

  const withRole = (s: PlatformState): PlatformState => {
    const roleUserMap: Record<UserRole, string> = {
      employee: 'emp-01',
      manager: 'emp-02',
      finance: 'emp-03',
      admin: 'emp-04',
    };
    return deepCloneState({
      ...s,
      activeDemoScenarioId: scenarioId,
      activePocProfileId: null,
      currentRole: def.startRole,
      currentUserId: roleUserMap[def.startRole],
      activePage: def.startPage,
    });
  };

  if (scenarioId === 'A_travel') {
    const evt = {
      id: 'evt-demo-a',
      code: 'EV-DEMO-A',
      title: '【演示A】北京3天金融云大客户拜访',
      type: 'business_travel' as const,
      purpose: '拜访华北金控客户推进年度签约，标准差旅全链路演示',
      ownerId: 'emp-01',
      departmentId: 'dept-sales',
      legalEntityId: 'le-sh',
      projectId: 'proj-01',
      customerName: '华北金融控股集团',
      destinationCity: '北京',
      startDate: '2026-12-02',
      endDate: '2026-12-04',
      days: 3,
      status: 'pending_approval' as const,
      createdAt: '2026-11-25 10:00',
      hasGeneratedExpenses: false,
    };
    const req = {
      id: 'req-demo-a',
      code: 'REQ-DEMO-A',
      businessEventId: 'evt-demo-a',
      applicantId: 'emp-01',
      departmentId: 'dept-sales',
      legalEntityId: 'le-sh',
      projectId: 'proj-01',
      title: '北京3天大客户拜访事前差旅申请',
      purpose: '推进华北金控金融云项目年度合同签署',
      destinationCity: '北京',
      startDate: '2026-12-02',
      endDate: '2026-12-04',
      days: 3,
      estimatedBreakdown: [
        { categoryId: 'cat-flight', label: '往返机票', amount: 1650, standardHint: '经济舱 ≤ ¥1,800/次' },
        { categoryId: 'cat-hotel', label: '酒店住宿 (2晚)', amount: 1160, standardHint: '北京 M1 ≤ ¥600/晚' },
        { categoryId: 'cat-local-trans', label: '市内交通 (3天)', amount: 300, standardHint: '≤ ¥150/天' },
        { categoryId: 'cat-meal', label: '差旅餐饮 (3天)', amount: 390, standardHint: '≤ ¥150/天' },
      ],
      totalEstimatedAmount: 3500,
      appliedPolicyIds: ['pol-01', 'pol-03', 'pol-05'],
      policySnapshot: {
        ...createPolicySnapshot(base.policies, '2026-12-02', '2026-11-25 10:00'),
        snapshotId: 'SNAP-DEMO-A-REQ',
      },
      budgetId: 'bdg-dept-sales',
      budgetReservationId: 'resv-demo-a',
      status: 'pending_approval' as const,
      createdAt: '2026-11-25 10:00',
      updatedAt: '2026-11-25 10:00',
    };
    const resv = {
      id: 'resv-demo-a',
      budgetId: 'bdg-dept-sales',
      expenseRequestId: 'req-demo-a',
      businessEventId: 'evt-demo-a',
      reservedAmount: 3500,
      settledAmount: 0,
      releasedAmount: 0,
      status: 'active' as const,
      createdAt: '2026-11-25 10:00',
      updatedAt: '2026-11-25 10:00',
    };
    const apr = {
      id: 'apr-demo-a',
      targetType: 'expense_request' as const,
      targetId: 'req-demo-a',
      targetCode: 'REQ-DEMO-A',
      targetTitle: req.title,
      applicantId: 'emp-01',
      approverId: 'emp-02',
      stepName: '部门总监事前审批',
      stepOrder: 1,
      status: 'pending' as const,
      dueAt: '2026-11-26 10:00',
      createdAt: '2026-11-25 10:00',
    };
    return withRole({
      ...base,
      businessEvents: [evt, ...base.businessEvents],
      expenseRequests: [req, ...base.expenseRequests],
      budgetReservations: [resv, ...base.budgetReservations],
      budgets: base.budgets.map((b) =>
        b.id === 'bdg-dept-sales'
          ? {
              ...b,
              reservedAmount: b.reservedAmount + 3500,
              ledger: [
                {
                  id: 'bl-demo-a-reserve',
                  timestamp: '2026-11-25 10:00',
                  action: 'reserve' as const,
                  amount: 3500,
                  refCode: 'REQ-DEMO-A',
                  note: '【演示A】张明北京3天客户拜访事前申请预占预算 ¥3,500',
                  operatorName: '张明',
                },
                ...b.ledger,
              ],
            }
          : b
      ),
      approvals: [apr, ...base.approvals],
    });
  }

  if (scenarioId === 'B_over_standard') {
    const evt = {
      id: 'evt-demo-b',
      code: 'EV-DEMO-B',
      title: '【演示B】北京峰会期间超标酒店住宿',
      type: 'business_travel' as const,
      purpose: '峰会期间周边房源紧张导致住宿单价达 ¥850/晚，需走例外审批',
      ownerId: 'emp-01',
      departmentId: 'dept-sales',
      legalEntityId: 'le-sh',
      projectId: 'proj-01',
      customerName: '华北金融控股集团',
      destinationCity: '北京',
      startDate: '2026-11-20',
      endDate: '2026-11-22',
      days: 3,
      status: 'reimbursing' as const,
      createdAt: '2026-11-20 09:00',
      hasGeneratedExpenses: true,
    };
    const inv = {
      id: 'inv-demo-b',
      invoiceCode: '011002600991',
      invoiceNumber: '88291045',
      type: 'vat_electronic' as const,
      typeLabel: '增值税电子普通发票',
      sellerName: '北京国贸大酒店管理有限公司',
      sellerTaxId: '91110105MA0088121A',
      buyerName: '上海云枢科技集团有限公司',
      issueDate: '2026-11-22',
      amount: 1603.77,
      taxAmount: 96.23,
      totalAmount: 1700,
      ownerId: 'emp-01',
      linkedExpenseItemId: 'item-demo-b',
      ocrConfidence: 0.99,
      verificationStatus: 'verified' as const,
      verificationSource: 'simulated_local_engine' as const,
      attachmentFormat: 'XML+OFD' as const,
      fileName: '国贸酒店数电票_88291045.xml',
      uploadedAt: '2026-11-22 14:20',
    };
    const item = {
      id: 'item-demo-b',
      code: 'ITEM-DEMO-B',
      businessEventId: 'evt-demo-b',
      reimbursementId: 'rbm-demo-b',
      invoiceId: 'inv-demo-b',
      employeeId: 'emp-01',
      departmentId: 'dept-sales',
      projectId: 'proj-01',
      categoryId: 'cat-hotel',
      merchant: '北京国贸大酒店',
      city: '北京',
      incurredDate: '2026-11-22',
      amount: 1700,
      taxAmount: 96.23,
      quantity: 2,
      unitLabel: '晚',
      businessNote: '北京金融峰会期间周边协议酒店售罄，就近入住国贸酒店（¥850/晚，超 ¥600/晚标准）',
      status: 'in_reimbursement' as const,
    };
    const rbm = {
      id: 'rbm-demo-b',
      code: 'RBM-DEMO-B',
      title: '【演示B】北京峰会超标住宿报销（¥850/晚）',
      businessEventId: 'evt-demo-b',
      applicantId: 'emp-01',
      departmentId: 'dept-sales',
      legalEntityId: 'le-sh',
      projectId: 'proj-01',
      budgetId: 'bdg-dept-sales',
      expenseItemIds: ['item-demo-b'],
      totalAmount: 1700,
      approvedAmount: 1700,
      advanceOffsetAmount: 0,
      netPayableAmount: 1700,
      riskLevel: 'medium' as const,
      isAutoPassedCandidate: false,
      isOverBudget: false,
      isOverStandard: true,
      hasDuplicateInvoice: false,
      hasMissingMaterial: false,
      status: 'draft' as const,
      submittedAt: '2026-11-25 10:15',
      expectedPayDate: '2026-11-29',
      auditLogs: [],
    };
    return withRole({
      ...base,
      businessEvents: [evt, ...base.businessEvents],
      invoices: [inv, ...base.invoices],
      expenseItems: [item, ...base.expenseItems],
      reimbursements: [rbm, ...base.reimbursements],
    });
  }

  if (scenarioId === 'C_over_budget') {
    const evt = {
      id: 'evt-demo-c',
      code: 'EV-DEMO-C',
      title: '【演示C】华南生态峰会展台临增（触发刚性超预算）',
      type: 'conference_training' as const,
      purpose: '峰会现场新增核心客户洽谈区搭建，金额 ¥18,000 超出市场部剩余 ¥2,500 刚性预算',
      ownerId: 'emp-14',
      departmentId: 'dept-mkt',
      legalEntityId: 'le-sz',
      projectId: 'proj-04',
      customerName: '行业生态合作伙伴',
      destinationCity: '深圳',
      startDate: '2026-11-21',
      endDate: '2026-11-23',
      days: 3,
      status: 'reimbursing' as const,
      createdAt: '2026-11-21 10:00',
      hasGeneratedExpenses: true,
    };
    const inv = {
      id: 'inv-demo-c',
      invoiceCode: '044032600512',
      invoiceNumber: '77401928',
      type: 'vat_electronic' as const,
      typeLabel: '增值税电子专用发票',
      sellerName: '深圳会展国际搭建工程有限公司',
      sellerTaxId: '91440300MA5D77112P',
      buyerName: '云枢数据服务（深圳）有限公司',
      issueDate: '2026-11-23',
      amount: 16981.13,
      taxAmount: 1018.87,
      totalAmount: 18000,
      ownerId: 'emp-14',
      linkedExpenseItemId: 'item-demo-c',
      ocrConfidence: 0.98,
      verificationStatus: 'verified' as const,
      verificationSource: 'simulated_local_engine' as const,
      attachmentFormat: 'XML+OFD' as const,
      fileName: '展台搭建专票_77401928.xml',
      uploadedAt: '2026-11-23 16:00',
    };
    const item = {
      id: 'item-demo-c',
      code: 'ITEM-DEMO-C',
      businessEventId: 'evt-demo-c',
      reimbursementId: 'rbm-demo-c',
      invoiceId: 'inv-demo-c',
      employeeId: 'emp-14',
      departmentId: 'dept-mkt',
      projectId: 'proj-04',
      categoryId: 'cat-conference',
      merchant: '深圳会展国际搭建工程有限公司',
      city: '深圳',
      incurredDate: '2026-11-23',
      amount: 18000,
      taxAmount: 1018.87,
      quantity: 1,
      unitLabel: '单',
      businessNote: '华南生态峰会新增 VIP 展台搭建费用（超出当前刚性预算池）',
      status: 'in_reimbursement' as const,
    };
    const rbm = {
      id: 'rbm-demo-c',
      code: 'RBM-DEMO-C',
      title: '【演示C】市场部峰会临增展台超预算单（¥18,000）',
      businessEventId: 'evt-demo-c',
      applicantId: 'emp-14',
      departmentId: 'dept-mkt',
      legalEntityId: 'le-sz',
      projectId: 'proj-04',
      budgetId: 'bdg-dept-mkt',
      expenseItemIds: ['item-demo-c'],
      totalAmount: 18000,
      approvedAmount: 18000,
      advanceOffsetAmount: 0,
      netPayableAmount: 18000,
      riskLevel: 'high' as const,
      isAutoPassedCandidate: false,
      isOverBudget: true,
      isOverStandard: false,
      hasDuplicateInvoice: false,
      hasMissingMaterial: false,
      status: 'pending_finance' as const,
      submittedAt: '2026-11-24 14:00',
      expectedPayDate: '2026-11-30',
      policySnapshot: {
        ...createPolicySnapshot(base.policies, '2026-11-23', '2026-11-24 14:00'),
        snapshotId: 'SNAP-DEMO-C-RBM',
      },
      auditLogs: [],
    };
    return withRole({
      ...base,
      budgets: base.budgets.map((b) =>
        b.id === 'bdg-dept-mkt'
          ? {
              ...b,
              controlMode: 'hard_block' as const,
              totalAmount: 120000,
              usedAmount: 105500,
              reservedAmount: 12000,
              ledger: [
                {
                  id: 'bl-demo-c-baseline',
                  timestamp: '2026-11-24 13:55',
                  action: 'allocate' as const,
                  amount: 120000,
                  refCode: 'BDG-MKT-2026Q4',
                  note: '【演示C】市场部 Q4 刚性预算基线（已用 ¥105,500 + 占用 ¥12,000，仅余可用 ¥2,500）',
                  operatorName: '系统预算引擎',
                },
                ...b.ledger,
              ],
            }
          : b
      ),
      businessEvents: [evt, ...base.businessEvents],
      invoices: [inv, ...base.invoices],
      expenseItems: [item, ...base.expenseItems],
      reimbursements: [rbm, ...base.reimbursements],
    });
  }

  if (scenarioId === 'D_complex_invoice') {
    const evt = {
      id: 'evt-demo-d',
      code: 'EV-DEMO-D',
      title: '【演示D】长三角多项目联合交付（一票拆多明细 + 成本分摊）',
      type: 'business_travel' as const,
      purpose: '同一酒店开具含住宿与餐费合计 ¥1,500 发票，需拆分为 2 笔费用并分摊至两个客户项目',
      ownerId: 'emp-01',
      departmentId: 'dept-sales',
      legalEntityId: 'le-sh',
      projectId: 'proj-01',
      customerName: '华北金控 & 申工精密',
      destinationCity: '上海',
      startDate: '2026-11-22',
      endDate: '2026-11-24',
      days: 3,
      status: 'reimbursing' as const,
      createdAt: '2026-11-22 09:30',
      hasGeneratedExpenses: true,
    };
    const inv = {
      id: 'inv-demo-d-split',
      invoiceCode: '031002600778',
      invoiceNumber: '66201944',
      type: 'vat_electronic' as const,
      typeLabel: '增值税电子专用发票（住宿+餐饮联票）',
      sellerName: '上海浦东嘉里大酒店有限公司',
      sellerTaxId: '91310115MA1K99210B',
      buyerName: '上海云枢科技集团有限公司',
      issueDate: '2026-11-24',
      amount: 1415.09,
      taxAmount: 84.91,
      totalAmount: 1500,
      ownerId: 'emp-01',
      linkedExpenseItemId: 'item-demo-d',
      ocrConfidence: 0.99,
      verificationStatus: 'verified' as const,
      verificationSource: 'simulated_local_engine' as const,
      attachmentFormat: 'XML+OFD' as const,
      fileName: '嘉里酒店联票_66201944.xml',
      uploadedAt: '2026-11-24 18:10',
    };
    const item = {
      id: 'item-demo-d',
      code: 'ITEM-DEMO-D',
      businessEventId: 'evt-demo-d',
      reimbursementId: 'rbm-demo-d',
      invoiceId: 'inv-demo-d-split',
      employeeId: 'emp-01',
      departmentId: 'dept-sales',
      projectId: 'proj-01',
      categoryId: 'cat-hotel',
      merchant: '上海浦东嘉里大酒店（住宿+餐饮联票）',
      city: '上海',
      incurredDate: '2026-11-24',
      amount: 1500,
      taxAmount: 84.91,
      quantity: 2,
      unitLabel: '晚',
      businessNote: '待执行「一票拆多明细」及「多项目 60%/40% 分摊」演示',
      status: 'in_reimbursement' as const,
    };
    const rbm = {
      id: 'rbm-demo-d',
      code: 'RBM-DEMO-D',
      title: '【演示D】一票拆多明细与多项目分摊报销单',
      businessEventId: 'evt-demo-d',
      applicantId: 'emp-01',
      departmentId: 'dept-sales',
      legalEntityId: 'le-sh',
      projectId: 'proj-01',
      budgetId: 'bdg-dept-sales',
      expenseItemIds: ['item-demo-d'],
      totalAmount: 1500,
      approvedAmount: 1500,
      advanceOffsetAmount: 0,
      netPayableAmount: 1500,
      riskLevel: 'low' as const,
      isAutoPassedCandidate: false,
      isOverBudget: false,
      isOverStandard: false,
      hasDuplicateInvoice: false,
      hasMissingMaterial: false,
      status: 'draft' as const,
      submittedAt: '2026-11-25 10:20',
      expectedPayDate: '2026-11-29',
      auditLogs: [],
    };
    return withRole({
      ...base,
      businessEvents: [evt, ...base.businessEvents],
      invoices: [inv, ...base.invoices],
      expenseItems: [item, ...base.expenseItems],
      reimbursements: [rbm, ...base.reimbursements],
    });
  }

  if (scenarioId === 'E_payment_failure') {
    const evt = {
      id: 'evt-demo-e',
      code: 'EV-DEMO-E',
      title: '【演示E】北京客户签约差旅（银企退票与预算锁定演练）',
      type: 'business_travel' as const,
      purpose: '演练付款失败退票后预算锁定不核销、修正账号重发及成功归档',
      ownerId: 'emp-01',
      departmentId: 'dept-sales',
      legalEntityId: 'le-sh',
      projectId: 'proj-01',
      customerName: '华北金融控股集团',
      destinationCity: '北京',
      startDate: '2026-11-18',
      endDate: '2026-11-20',
      days: 3,
      status: 'reimbursing' as const,
      createdAt: '2026-11-18 09:00',
      hasGeneratedExpenses: true,
    };
    const req = {
      id: 'req-demo-e',
      code: 'REQ-DEMO-E',
      businessEventId: 'evt-demo-e',
      applicantId: 'emp-01',
      departmentId: 'dept-sales',
      legalEntityId: 'le-sh',
      projectId: 'proj-01',
      title: '北京客户签约差旅事前申请（退票演练）',
      purpose: '客户年度签约与技术交付对齐',
      destinationCity: '北京',
      startDate: '2026-11-18',
      endDate: '2026-11-20',
      days: 3,
      estimatedBreakdown: [
        { categoryId: 'cat-hotel', label: '酒店住宿', amount: 1200, standardHint: '≤ ¥600/晚' },
        { categoryId: 'cat-flight', label: '往返机票', amount: 1600, standardHint: '≤ ¥1,800/次' },
      ],
      totalEstimatedAmount: 2800,
      appliedPolicyIds: ['pol-01', 'pol-03'],
      policySnapshot: {
        ...createPolicySnapshot(base.policies, '2026-11-18', '2026-11-18 09:00'),
        snapshotId: 'SNAP-DEMO-E-REQ',
      },
      budgetId: 'bdg-dept-sales',
      budgetReservationId: 'resv-demo-e',
      status: 'approved' as const,
      createdAt: '2026-11-18 09:00',
      updatedAt: '2026-11-18 11:00',
    };
    const resv = {
      id: 'resv-demo-e',
      budgetId: 'bdg-dept-sales',
      expenseRequestId: 'req-demo-e',
      businessEventId: 'evt-demo-e',
      reservedAmount: 2800,
      settledAmount: 0,
      releasedAmount: 0,
      status: 'active' as const,
      createdAt: '2026-11-18 09:00',
      updatedAt: '2026-11-18 11:00',
    };
    const invHotelE = {
      id: 'inv-demo-e-hotel',
      invoiceCode: '011002600882',
      invoiceNumber: '71920411',
      type: 'vat_electronic' as const,
      typeLabel: '增值税电子专用发票',
      sellerName: '北京金融街威斯汀大酒店有限公司',
      sellerTaxId: '91110102780912340K',
      buyerName: '上海云枢科技集团有限公司',
      issueDate: '2026-11-20',
      amount: 1084.91,
      taxAmount: 65.09,
      totalAmount: 1150,
      ownerId: 'emp-01',
      linkedExpenseItemId: 'item-demo-e-1',
      ocrConfidence: 0.99,
      verificationStatus: 'verified' as const,
      verificationSource: 'simulated_local_engine' as const,
      attachmentFormat: 'XML+OFD' as const,
      fileName: '北京威斯汀酒店_71920411.xml',
      uploadedAt: '2026-11-21 10:15',
    };
    const invFlightE = {
      id: 'inv-demo-e-flight',
      invoiceCode: '011002600883',
      invoiceNumber: '71920412',
      type: 'flight_itinerary' as const,
      typeLabel: '航空运输电子客票行程单',
      sellerName: '中国国际航空股份有限公司',
      sellerTaxId: '911100007109329642',
      buyerName: '上海云枢科技集团有限公司',
      issueDate: '2026-11-18',
      amount: 1376.15,
      taxAmount: 123.85,
      totalAmount: 1500,
      ownerId: 'emp-01',
      linkedExpenseItemId: 'item-demo-e-2',
      ocrConfidence: 0.99,
      verificationStatus: 'verified' as const,
      verificationSource: 'simulated_local_engine' as const,
      attachmentFormat: 'PDF' as const,
      fileName: 'CA1519_北京签约往返行程单.pdf',
      uploadedAt: '2026-11-21 10:16',
    };
    const itemsE = [
      {
        id: 'item-demo-e-1',
        code: 'ITEM-DEMO-E-1',
        businessEventId: 'evt-demo-e',
        expenseRequestId: 'req-demo-e',
        reimbursementId: 'rbm-demo-e',
        invoiceId: 'inv-demo-e-hotel',
        employeeId: 'emp-01',
        departmentId: 'dept-sales',
        projectId: 'proj-01',
        categoryId: 'cat-hotel',
        merchant: '北京金融街威斯汀大酒店（2晚）',
        city: '北京',
        incurredDate: '2026-11-20',
        amount: 1150,
        taxAmount: 65.09,
        quantity: 2,
        unitLabel: '晚',
        businessNote: '北京客户年度签约差旅住宿（¥575/晚合规）',
        budgetId: 'bdg-dept-sales',
        status: 'in_reimbursement' as const,
      },
      {
        id: 'item-demo-e-2',
        code: 'ITEM-DEMO-E-2',
        businessEventId: 'evt-demo-e',
        expenseRequestId: 'req-demo-e',
        reimbursementId: 'rbm-demo-e',
        invoiceId: 'inv-demo-e-flight',
        employeeId: 'emp-01',
        departmentId: 'dept-sales',
        projectId: 'proj-01',
        categoryId: 'cat-flight',
        merchant: '中国国航 上海-北京 往返经济舱',
        city: '北京',
        incurredDate: '2026-11-18',
        amount: 1500,
        taxAmount: 123.85,
        quantity: 2,
        unitLabel: '次',
        businessNote: '北京客户年度签约往返经济舱机票',
        budgetId: 'bdg-dept-sales',
        status: 'in_reimbursement' as const,
      },
    ];
    const rbm = {
      id: 'rbm-demo-e',
      code: 'RBM-DEMO-E',
      title: '【演示E】北京签约差旅报销（待银企付款）',
      businessEventId: 'evt-demo-e',
      expenseRequestId: 'req-demo-e',
      applicantId: 'emp-01',
      departmentId: 'dept-sales',
      legalEntityId: 'le-sh',
      projectId: 'proj-01',
      budgetId: 'bdg-dept-sales',
      expenseItemIds: ['item-demo-e-1', 'item-demo-e-2'],
      totalAmount: 2650,
      approvedAmount: 2650,
      advanceOffsetAmount: 0,
      netPayableAmount: 2650,
      riskLevel: 'low' as const,
      isAutoPassedCandidate: true,
      isOverBudget: false,
      isOverStandard: false,
      hasDuplicateInvoice: false,
      hasMissingMaterial: false,
      status: 'paying' as const,
      submittedAt: '2026-11-22 10:00',
      expectedPayDate: '2026-11-25',
      policySnapshot: {
        ...createPolicySnapshot(base.policies, '2026-11-20', '2026-11-22 10:00'),
        snapshotId: 'SNAP-DEMO-E-RBM',
      },
      auditLogs: [],
      accountingEntryId: 'acc-demo-e',
      paymentId: 'pay-demo-e',
    };
    const acc = {
      id: 'acc-demo-e',
      voucherNo: 'JZ-202611-DEMO-E',
      reimbursementId: 'rbm-demo-e',
      reimbursementCode: 'RBM-DEMO-E',
      legalEntityId: 'le-sh',
      postingDate: '2026-11-24',
      totalDebit: 2650,
      totalCredit: 2650,
      advanceOffsetAmount: 0,
      allocations: [{ projectId: 'proj-01', ratio: 100, amount: 2650 }],
      lines: [
        {
          lineNo: 1,
          direction: 'debit' as const,
          accountCode: '6601.01.02',
          accountName: '销售费用-差旅费',
          projectCode: 'PRJ-2026-001',
          departmentName: '华东企业销售部',
          summary: '张明北京签约差旅报销',
          amount: 2650,
        },
        {
          lineNo: 2,
          direction: 'credit' as const,
          accountCode: '1002.01',
          accountName: '银行存款-招行基本户',
          departmentName: '华东企业销售部',
          summary: '应付员工报销款（待银企打款）',
          amount: 2650,
        },
      ],
      status: 'posted' as const,
      createdBy: '林静',
      createdAt: '2026-11-24 15:00',
    };
    const pay = {
      id: 'pay-demo-e',
      paymentNo: 'PAY-DEMO-E',
      reimbursementId: 'rbm-demo-e',
      reimbursementCode: 'RBM-DEMO-E',
      accountingEntryId: 'acc-demo-e',
      payeeEmployeeId: 'emp-01',
      payeeName: '张明',
      bankName: '招商银行上海张江支行',
      bankAccount: '6225 8801 **** 3419',
      legalEntityId: 'le-sh',
      amount: 2650,
      status: 'processing' as const,
      channel: '银企直联-招行CBS' as const,
      scheduledDate: '2026-11-25',
    };
    return withRole({
      ...base,
      businessEvents: [evt, ...base.businessEvents],
      expenseRequests: [req, ...base.expenseRequests],
      budgetReservations: [resv, ...base.budgetReservations],
      invoices: [invHotelE, invFlightE, ...base.invoices],
      expenseItems: [...itemsE, ...base.expenseItems],
      budgets: base.budgets.map((b) =>
        b.id === 'bdg-dept-sales'
          ? {
              ...b,
              reservedAmount: b.reservedAmount + 2800,
              ledger: [
                {
                  id: 'bl-demo-e-reserve',
                  timestamp: '2026-11-18 09:00',
                  action: 'reserve' as const,
                  amount: 2800,
                  refCode: 'REQ-DEMO-E',
                  note: '【演示E】北京客户签约差旅事前申请锁定预算 ¥2,800（待付款回执后核销）',
                  operatorName: '张明',
                },
                ...b.ledger,
              ],
            }
          : b
      ),
      reimbursements: [rbm, ...base.reimbursements],
      accountingEntries: [acc, ...base.accountingEntries],
      payments: [pay, ...base.payments],
    });
  }

  if (scenarioId === 'G_corporate_card') {
    const demoNote = {
      id: 'ntf-demo-g',
      title: '【演示G】企业信用卡消费直连、退款撤销与防重隔离模式已就绪',
      description:
        '已从独立深拷贝快照加载企业消费场景，支持验证自动匹配、缺票补传、重复导入拦截、撤销/部分退款及直付入账。',
      targetPage: 'fin-card-spend' as const,
      targetRole: 'finance' as const,
      createdAt: '刚刚',
      read: false,
      severity: 'info' as const,
    };
    return withRole({
      ...base,
      notifications: [demoNote, ...base.notifications],
    });
  }

  if (scenarioId === 'H_supplier_ap') {
    const demoNote = {
      id: 'ntf-demo-h',
      title: '【演示H】供应商采购合同、分期应付、幂等防超付与退票保护模式已就绪',
      description:
        '已从独立深拷贝快照加载华为维保分期合同 CTR-2026-001（已同步锁定 ¥48,000 预算占用），支持部分付款、退票重发、冲减单及合同终止测试。',
      targetPage: 'fin-suppliers-ap' as const,
      targetRole: 'finance' as const,
      createdAt: '刚刚',
      read: false,
      severity: 'info' as const,
    };
    return withRole({
      ...base,
      notifications: [demoNote, ...base.notifications],
    });
  }

  if (scenarioId === 'I_saas_renewal') {
    const demoNote = {
      id: 'ntf-demo-i',
      title: '【演示I】SaaS 订阅续费审批、受控摊销与提前终止退费模式已就绪',
      description:
        '已从独立深拷贝快照加载 Figma/蓝湖/智数BI 订阅矩阵，支持续费留痕、年中调席、首期预付联动及摊销守恒校验。',
      targetPage: 'fin-saas-subs' as const,
      targetRole: 'finance' as const,
      createdAt: '刚刚',
      read: false,
      severity: 'info' as const,
    };
    return withRole({
      ...base,
      notifications: [demoNote, ...base.notifications],
    });
  }

  // F_policy_change 直接基于完全深拷贝的纯净基线
  return withRole(base);
}

