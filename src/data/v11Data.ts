import {
  EmployeeAdvance,
  ExpensePolicy,
  IntegrationConnector,
} from '../types/domain';

// 初始员工备用金与借款台账（与 INITIAL_EMPLOYEES.advanceBalance 严格联动）
export const INITIAL_EMPLOYEE_ADVANCES: EmployeeAdvance[] = [
  {
    id: 'adv-01',
    code: 'ADV-202611-001',
    employeeId: 'emp-01',
    departmentId: 'dept-sales',
    legalEntityId: 'le-sh',
    type: 'travel_advance',
    typeLabel: '差旅备用金借款',
    purpose: 'Q4 华北大客户连续出差与客户接待周转备用金',
    amount: 3000,
    offsetAmount: 1500,
    remainingAmount: 1500,
    requestedAt: '2026-11-02',
    dueDate: '2026-12-05',
    status: 'partially_offset',
    offsetHistory: [
      {
        reimbursementId: 'rbm-01',
        reimbursementCode: 'RBM-202611-001',
        amount: 1500,
        timestamp: '2026-11-12 16:40',
      },
    ],
  },
  {
    id: 'adv-02',
    code: 'ADV-202610-008',
    employeeId: 'emp-10',
    departmentId: 'dept-sol',
    legalEntityId: 'le-bj',
    type: 'petty_cash',
    typeLabel: '驻场交付备用金',
    purpose: '北方能源产业集团现场实施团队驻场小额采买周转',
    amount: 2000,
    offsetAmount: 0,
    remainingAmount: 2000,
    requestedAt: '2026-10-10',
    dueDate: '2026-11-15',
    status: 'overdue',
    offsetHistory: [],
  },
  {
    id: 'adv-03',
    code: 'ADV-202611-012',
    employeeId: 'emp-14',
    departmentId: 'dept-mkt',
    legalEntityId: 'le-sz',
    type: 'corporate_prepay',
    typeLabel: '企业对公预付款',
    purpose: '2026 华南数字生态峰会搭建商首期预付款项',
    amount: 12000,
    offsetAmount: 12000,
    remainingAmount: 0,
    requestedAt: '2026-11-01',
    dueDate: '2026-11-30',
    status: 'settled',
    offsetHistory: [
      {
        reimbursementId: 'rbm-04',
        reimbursementCode: 'RBM-202611-004',
        amount: 12000,
        timestamp: '2026-11-19 14:15',
      },
    ],
  },
];

// 7大企业系统集成连接器（明确标注模拟沙箱状态，绝不冒充已实网连接外部系统）
export const INITIAL_INTEGRATIONS: IntegrationConnector[] = [
  {
    id: 'int-hr',
    domain: 'hr_org',
    domainLabel: 'HR 及组织系统',
    name: '北森 / 飞书人事组织主数据同步（模拟）',
    mode: 'simulated',
    status: 'warning_sim',
    syncDirection: 'inbound',
    syncDirectionLabel: '单向拉取（HR → 费控主数据）',
    idempotencyKey: 'hr_emp_no + dept_code + effective_date',
    conflictPolicy: '检测到在途单据职级不一致时挂起人工确认',
    endpoint: 'sim://hr-sync.internal/v2/org-employee',
    protocol: 'REST Webhook + 增量拉取（本地模拟）',
    syncFrequency: '每日 02:00 + 异动事件推送',
    lastSyncAt: '2026-11-25 08:30',
    lastBatchHash: 'BATCH-HR-20261125-0830',
    fieldMappings: [
      { sourceField: 'hr_dept_code', targetField: 'Organization.code', transform: '成本中心主键映射' },
      { sourceField: 'job_grade', targetField: 'Employee.jobLevel', transform: 'P5~VP 职级枚举标准化' },
      { sourceField: 'report_to_id', targetField: 'Employee.managerId', transform: '审批汇报线实时更新' },
    ],
    pendingConflicts: [
      {
        id: 'conf-hr-1',
        recordCode: 'EMP-1001（陈思远）',
        field: 'Employee.jobLevel',
        localValue: 'M1（当前在途差旅按 M1 控标）',
        remoteValue: 'M2（HR 2026-11-25 职级晋升变更）',
        detectedAt: '2026-11-25 08:30',
        status: 'open',
      },
    ],
    recentLogs: [
      { id: 'log-hr-1', timestamp: '2026-11-25 08:30', status: 'success', recordsCount: 20, idempotencyBatchId: 'BATCH-HR-20261125-0830', message: '模拟同步 3 法人主体、5 部门与 20 名员工汇报线；发现 1 条职级异动冲突待人工裁决' },
      { id: 'log-hr-2', timestamp: '2026-11-24 02:00', status: 'success', recordsCount: 20, idempotencyBatchId: 'BATCH-HR-20261124-0200', message: '定时增量同步完成，无离职挂起冲突' },
    ],
  },
  {
    id: 'int-oa',
    domain: 'oa_approval',
    domainLabel: 'OA 审批系统',
    name: '企业微信 / 钉钉移动审批协同（模拟）',
    mode: 'simulated',
    status: 'connected_sim',
    syncDirection: 'bidirectional',
    syncDirectionLabel: '双向同步（推送审批卡片 ↔ 回写审批意见）',
    idempotencyKey: 'approval_id + step_order',
    conflictPolicy: '以费控审批流终态为准，自动忽略重复回调',
    endpoint: 'sim://oa-gateway.internal/v1/approval-cards',
    protocol: '审批卡片双向回调（本地模拟）',
    syncFrequency: '实时推送（SLA 超时 24h 提醒）',
    lastSyncAt: '2026-11-25 10:12',
    lastBatchHash: 'BATCH-OA-20261125-1012',
    fieldMappings: [
      { sourceField: 'approval_card_id', targetField: 'Approval.id', transform: '幂等审批实例绑定' },
      { sourceField: 'decision_code', targetField: 'Approval.status', transform: 'approved/rejected/delegated 回调' },
      { sourceField: 'approver_comment', targetField: 'Approval.comment', transform: '强制写回审核留痕日志' },
    ],
    pendingConflicts: [],
    recentLogs: [
      { id: 'log-oa-1', timestamp: '2026-11-25 10:12', status: 'success', recordsCount: 4, idempotencyBatchId: 'BATCH-OA-20261125-1012', message: '模拟推送 4 条待审批消息卡片至管理者工作台' },
    ],
  },
  {
    id: 'int-erp',
    domain: 'erp_gl',
    domainLabel: 'ERP 财务总账',
    name: '用友 YonBIP / 金蝶云星瀚总账凭证接口（模拟）',
    mode: 'simulated',
    status: 'connected_sim',
    syncDirection: 'outbound',
    syncDirectionLabel: '单向推送（费控会计凭证 → ERP 总账）',
    idempotencyKey: 'voucherNo + legalEntityId + fiscalPeriod',
    conflictPolicy: '同凭证号幂等跳重，科目映射缺失挂起人工处理',
    endpoint: 'sim://erp-gl.internal/v3/vouchers/batch-post',
    protocol: 'JSON-RPC 借贷平衡预检（本地模拟）',
    syncFrequency: '核算制证后实时回写',
    lastSyncAt: '2026-11-25 09:45',
    lastBatchHash: 'BATCH-ERP-20261125-0945',
    fieldMappings: [
      { sourceField: 'AccountingEntry.voucherNo', targetField: 'erp_voucher_no', transform: '按法人账套自动编号' },
      { sourceField: 'ExpenseCategory.accountCode', targetField: 'gl_subject_code', transform: '费用分类实时映射会计科目' },
      { sourceField: 'ProjectAllocation[]', targetField: 'aux_project_splits', transform: '辅助核算多项目拆分分录' },
    ],
    pendingConflicts: [],
    recentLogs: [
      { id: 'log-erp-1', timestamp: '2026-11-25 09:45', status: 'success', recordsCount: 2, idempotencyBatchId: 'BATCH-ERP-20261125-0945', message: '模拟回写 2 张记账凭证，借贷试算平衡校验通过' },
    ],
  },
  {
    id: 'int-bank',
    domain: 'bank_pay',
    domainLabel: '银行支付通道',
    name: '招商银行 CBS / 工商银行银企直联（模拟）',
    mode: 'simulated',
    status: 'warning_sim',
    syncDirection: 'bidirectional',
    syncDirectionLabel: '双向同步（发起代发指令 ↔ 回执/退票回调）',
    idempotencyKey: 'paymentNo + retryCount',
    conflictPolicy: '银企回执终态优先，严禁对已成功支付单重复下发',
    endpoint: 'sim://cbs-bank.internal/v2/payroll-reimburse',
    protocol: '国密签名报文 + 异步回执（本地模拟）',
    syncFrequency: '每 15 分钟轮询回单状态',
    lastSyncAt: '2026-11-25 09:50',
    lastBatchHash: 'BATCH-CBS-20261125-0950',
    lastError: '模拟预警：存在 1 笔待核实收款行联行号（可在付款管理或此处演练退票与重试）',
    fieldMappings: [
      { sourceField: 'Payment.paymentNo', targetField: 'cbs_req_seq', transform: '防重复付款幂等流水号' },
      { sourceField: 'Employee.bankAccount', targetField: 'payee_acct_no', transform: '脱敏校验与户名比对' },
      { sourceField: 'bank_receipt_no', targetField: 'Payment.bankSerialNo', transform: '回单写回并触发预算核销' },
    ],
    pendingConflicts: [],
    recentLogs: [
      { id: 'log-bank-1', timestamp: '2026-11-25 09:50', status: 'failed', recordsCount: 1, idempotencyBatchId: 'BATCH-CBS-20261125-0950', message: '模拟回执告警：测试批次中 1 笔支行联行号校验超时，等待重试' },
      { id: 'log-bank-2', timestamp: '2026-11-24 17:30', status: 'success', recordsCount: 3, idempotencyBatchId: 'BATCH-CBS-20261124-1730', message: '模拟付款回执同步完成，已回写电子回单号' },
    ],
  },
  {
    id: 'int-travel',
    domain: 'travel_platform',
    domainLabel: '商旅与出行平台',
    name: '携程商旅 / 滴滴企业版行程账单直连（模拟）',
    mode: 'simulated',
    status: 'connected_sim',
    syncDirection: 'inbound',
    syncDirectionLabel: '单向拉取（商旅消费流水 → 费用明细）',
    idempotencyKey: 'order_no + order_item_seq',
    conflictPolicy: '以商旅结算实付金额为准，退改签生成负向冲销记录',
    endpoint: 'sim://travel-feed.internal/v1/orders-transactions',
    protocol: '行程单拉取 + 事前申请单号匹配（本地模拟）',
    syncFrequency: '每小时增量同步',
    lastSyncAt: '2026-11-25 10:15',
    lastBatchHash: 'BATCH-TRV-20261125-1015',
    fieldMappings: [
      { sourceField: 'order_no', targetField: 'Transaction.code', transform: '商旅消费流水唯一编码' },
      { sourceField: 'apply_ref_no', targetField: 'Transaction.businessEventId', transform: '自动归集至源头业务事件' },
      { sourceField: 'itinerary_tax', targetField: 'Invoice.taxAmount', transform: '国内机票/铁路进项税自动拆算' },
    ],
    pendingConflicts: [],
    recentLogs: [
      { id: 'log-trv-1', timestamp: '2026-11-25 10:15', status: 'success', recordsCount: 8, idempotencyBatchId: 'BATCH-TRV-20261125-1015', message: '模拟同步 8 笔商旅及滴滴消费流水，自动关联率 87.5%' },
    ],
  },
  {
    id: 'int-tax',
    domain: 'einvoice_platform',
    domainLabel: '电子发票与查验平台',
    name: '数电票 XML/OFD 解析与模拟查验网关（本地模拟）',
    mode: 'simulated',
    status: 'connected_sim',
    syncDirection: 'inbound',
    syncDirectionLabel: '单向拉取与查验（数电票 XML/OFD → 凭证池）',
    idempotencyKey: 'invoiceCode + invoiceNumber',
    conflictPolicy: '同代码+号码严禁重复入库，红冲/作废状态同步强制覆写',
    endpoint: 'sim://einvoice-local.internal/v2/ocr-verify',
    protocol: '本地规则模拟查验（非税务总局实网连接）',
    syncFrequency: '上传即触发 OCR 与全库查重',
    lastSyncAt: '2026-11-25 10:20',
    lastBatchHash: 'BATCH-TAX-20261125-1020',
    fieldMappings: [
      { sourceField: 'xml.InvoiceNumber', targetField: 'Invoice.invoiceNumber', transform: '全集团 20 位发票号防重索引' },
      { sourceField: 'xml.TotalTax', targetField: 'Invoice.taxAmount', transform: '按科目属性计算可抵扣进项税' },
      { sourceField: 'ocr.SellerTaxID', targetField: 'Invoice.sellerTaxId', transform: '销方主体合规核验（模拟）' },
    ],
    pendingConflicts: [],
    recentLogs: [
      { id: 'log-tax-1', timestamp: '2026-11-25 10:20', status: 'success', recordsCount: 9, idempotencyBatchId: 'BATCH-TAX-20261125-1020', message: '本地模拟引擎完成 9 张电子凭证结构化解析与防重索引' },
    ],
  },
  {
    id: 'int-archive',
    domain: 'electronic_archive',
    domainLabel: '电子会计档案系统',
    name: '符合财会〔2020〕6号文规范的电子档案库（模拟）',
    mode: 'simulated',
    status: 'connected_sim',
    syncDirection: 'outbound',
    syncDirectionLabel: '单向封存（五证合一包 → 电子档案库）',
    idempotencyKey: 'archiveNo + integrityHash',
    conflictPolicy: 'WORM 只写不可覆盖，冲突时仅允许追加关联冲正卷宗',
    endpoint: 'sim://e-archive.internal/v1/packages',
    protocol: '四性检测（真实/完整/可用/安全）+ 哈希封存（模拟）',
    syncFrequency: '银企付款成功后自动封装归档',
    lastSyncAt: '2026-11-25 09:52',
    lastBatchHash: 'BATCH-ARC-20261125-0952',
    fieldMappings: [
      { sourceField: 'ArchiveRecord.integrityHash', targetField: 'archive_sha256', transform: '单据+发票XML+凭证+回单联合摘要' },
      { sourceField: 'ArchiveRecord.retentionYears', targetField: 'retention_period', transform: '法定 30 年电子保管期限' },
    ],
    pendingConflicts: [],
    recentLogs: [
      { id: 'log-arc-1', timestamp: '2026-11-25 09:52', status: 'success', recordsCount: 1, idempotencyBatchId: 'BATCH-ARC-20261125-0952', message: '模拟完成 1 份全链路电子会计档案封装（四性检测通过）' },
    ],
  },
];

// 5套企业费用制度模板（供规则中心复制、修改、测试与发布）
export interface PolicyTemplate {
  id: string;
  name: string;
  categoryLabel: string;
  summary: string;
  policy: Omit<ExpensePolicy, 'id' | 'history' | 'draftRevision'>;
}

export const POLICY_TEMPLATES: PolicyTemplate[] = [
  {
    id: 'tpl-travel',
    name: '差旅管理制度 · 一线/新一线酒店分级控标',
    categoryLabel: '差旅管理制度',
    summary: '按城市等级与员工职级自动匹配协议酒店上限，超标进入部门总监例外审批。',
    policy: {
      code: 'TPL-TRV-HTL',
      name: '新一线城市出差住宿标准（模板）',
      policyType: 'accommodation_standard',
      scopeLevel: 'region',
      conflictStrategy: 'override_by_priority',
      description: '适用于杭州、成都、南京、苏州等新一线城市住宿标准，每晚不超过 480 元。',
      logicOperator: 'AND',
      conditions: [
        { id: 'tc-1', field: 'cityTier', operator: 'equals', value: '新一线城市' },
        { id: 'tc-2', field: 'categoryId', operator: 'equals', value: 'cat-hotel' },
      ],
      limitAmount: 480,
      limitUnit: '晚',
      action: 'require_exception',
      actionDescription: '超过 480 元/晚，进入部门总监例外审批',
      priority: 4,
      effectiveDate: '2026-12-01',
      version: 'v1.0',
      status: 'draft',
    },
  },
  {
    id: 'tpl-hospitality',
    name: '业务招待管理制度 · 客户宴请人均与证据双控',
    categoryLabel: '业务招待管理制度',
    summary: '要求强制填写客户单位、参与人名单与业务事由，人均超过 ¥300 触发例外审批。',
    policy: {
      code: 'TPL-HOSP-STD',
      name: '大客户商务招待人均标准（模板）',
      policyType: 'hospitality_standard',
      scopeLevel: 'group',
      conflictStrategy: 'stack_all',
      description: '客户商务招待人均不超过 300 元，须附招待对象名单及业务事由证据。',
      logicOperator: 'AND',
      conditions: [
        { id: 'tc-3', field: 'categoryId', operator: 'equals', value: 'cat-hospitality' },
      ],
      limitAmount: 300,
      limitUnit: '人',
      action: 'require_exception',
      actionDescription: '人均超 300 元须走例外审批；未填名单直接阻断',
      priority: 5,
      effectiveDate: '2026-12-01',
      version: 'v1.0',
      status: 'draft',
    },
  },
  {
    id: 'tpl-software',
    name: '采购费用管理制度 · 软件订阅与年度续费管控',
    categoryLabel: '采购费用管理制度',
    summary: '单笔软件采购/年度 SaaS 订阅超过 ¥5,000 须走专项审批，并同步识别重复订阅。',
    policy: {
      code: 'TPL-PROC-SAAS',
      name: '软件采购及年度订阅控标规则（模板）',
      policyType: 'category_rule',
      scopeLevel: 'department',
      conflictStrategy: 'strictest_wins',
      description: '单笔软件采购或 SaaS 订阅超过 5,000 元，须提交 IT 与部门总监联合例外审批。',
      logicOperator: 'AND',
      conditions: [
        { id: 'tc-4', field: 'categoryId', operator: 'equals', value: 'cat-software' },
      ],
      limitAmount: 5000,
      limitUnit: '单',
      action: 'require_exception',
      actionDescription: '超过 5,000 元/单进入例外审批，并自动检查同部门重复续费',
      priority: 4,
      effectiveDate: '2026-12-01',
      version: 'v1.0',
      status: 'draft',
    },
  },
  {
    id: 'tpl-daily',
    name: '日常办公费用制度 · 小额费用极速直通规则',
    categoryLabel: '日常办公费用制度',
    summary: '办公耗材、市内交通与通讯类费用单笔 ≤ ¥300 且凭证齐备，标记低风险快速直通。',
    policy: {
      code: 'TPL-DAILY-FAST',
      name: '日常小额办公费用快速通道（模板）',
      policyType: 'category_rule',
      scopeLevel: 'group',
      conflictStrategy: 'override_by_priority',
      description: '单笔金额不超过 300 元的办公采购、市内交通或通讯费，发票齐全可自动进入低风险批量通道。',
      logicOperator: 'AND',
      conditions: [
        { id: 'tc-5', field: 'categoryId', operator: 'in', value: 'cat-office,cat-local-trans,cat-telecom' },
      ],
      limitAmount: 300,
      limitUnit: '单',
      action: 'warn',
      actionDescription: '≤300 元低风险直通；超 300 元按常规财务复核',
      priority: 8,
      effectiveDate: '2026-12-01',
      version: 'v1.0',
      status: 'draft',
    },
  },
  {
    id: 'tpl-advance',
    name: '员工借款及备用金制度 · 逾期预警与限额控制',
    categoryLabel: '员工借款及备用金制度',
    summary: '单笔备用金借款不得超过 ¥10,000，超期未核销自动冻结新借款并触发报销强制冲销。',
    policy: {
      code: 'TPL-ADV-CTRL',
      name: '员工备用金与借款额度控制（模板）',
      policyType: 'over_limit_approval',
      scopeLevel: 'group',
      conflictStrategy: 'strictest_wins',
      description: '单笔借款或大额垫付超过 10,000 元，须由财务经理与总监复核并在 30 日内完成费用冲销。',
      logicOperator: 'AND',
      conditions: [
        { id: 'tc-6', field: 'totalAmount', operator: 'gt', value: '10000' },
      ],
      limitAmount: 10000,
      limitUnit: '单',
      action: 'require_exception',
      actionDescription: '超过 10,000 元触发升级审批，报销核算时优先冲销个人借款余额',
      priority: 3,
      effectiveDate: '2026-12-01',
      version: 'v1.0',
      status: 'draft',
    },
  },
];

// 规则导入与模拟 AI 文档解析
export interface ParsedPolicyImportCandidate {
  tempId: string;
  sourceClause: string;
  scopeSummary: string;
  categoryName: string;
  amountSummary: string;
  approvalCondition: string;
  exceptionHandling: string;
  effectiveDate: string;
  requiredDocs: string;
  ambiguityFlags: string[];
  conflictWarnings: string[];
  confidenceLevel: 'high' | 'medium' | 'needs_review';
  parserEngineLabel: string;
  policyDraft: ExpensePolicy;
}

export const SAMPLE_POLICY_IMPORT_DOCS: { id: string; title: string; content: string }[] = [
  {
    id: 'doc-1',
    title: '《2027年度企业差旅、业务招待与软件采购费用管理办法（修订征求意见稿）》',
    content: `第一条（一线城市住宿标准）：自2026-12-01起，全体 M1 经理级员工赴北京、上海、深圳出差，酒店住宿标准由原600元/晚调整为不超过 680 元/晚，超出标准须由部门总监例外审批并附酒店比价说明，必须提供增值税电子发票。
第二条（业务招待控标与证据）：各部门开展客户商务招待，人均费用不得超过 350 元/人；超过标准须发起例外审批，且必须完整填写客户单位、参与人员名单及关联电子发票，缺名单一律阻断提交。
第三条（软件采购及 SaaS 订阅）：研发及业务部门采购外部软件或年度订阅服务，单笔金额超过 6000 元/单须进入例外审批并关联项目归属，严禁重复续费，必须提供数电发票及采购合同或订单截图。
第四条（驻场外勤杂项补贴）：驻场或应急抢修期间产生的零星杂费，原则上按实际情况酌情报销、合理控制开支（未明确金额上限与生效日期）。`,
  },
  {
    id: 'doc-2',
    title: '《华北及北京分公司专项差旅与日常小额费用快速报销细则》',
    content: `第一条（新一线城市住宿上限）：自2026-12-15起，全体员工赴杭州、成都、南京等新一线城市出差，酒店住宿上限为 520 元/晚，超标走部门总监例外审批，须附数电发票。
第二条（日常办公用品采购红线）：单笔办公与耗材采购不得超过 1500 元/单，超限硬阻断拦截，须转集中采购流程，必须附增值税电子发票。`,
  },
];

/**
 * 本地规则型 NLP 条款抽取引擎（非外部 LLM API 调用）
 * - 支持多金额提及条款识别（如「由原600元调整为不超过680元」精准取新上限 680）
 * - 支持模糊条款识别（如「酌情/合理/原则上/视情况」或缺失具体金额/生效日）
 * - 支持与现行生效制度（existingPolicies）及文档内部重复条款的冲突预警
 * - 强制输出 status = 'draft'，严禁未经财务人工复核直接上线生效
 */
export function parsePolicyDocumentToDrafts(
  rawText: string,
  existingPolicies: ExpensePolicy[] = []
): ParsedPolicyImportCandidate[] {
  const lines = rawText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 8);

  const candidates: ParsedPolicyImportCandidate[] = [];
  const dateMatchGlobal = rawText.match(/20\d{2}-\d{2}-\d{2}/);
  const defaultDate = dateMatchGlobal ? dateMatchGlobal[0] : '2026-12-01';

  const extractLimitAndUnit = (line: string) => {
    // 优先匹配「调整为/不超过/不得超过/上限为/超过」后的最新金额，避免误抓「由原600元」
    const targeted = line.match(
      /(?:调整为(?:不超过)?|不得超过|不超过|上限为?|超过)\s*(\d{2,6})\s*元\s*(?:\/\s*(晚|天|人|次|单))?/
    );
    if (targeted) {
      return {
        hasExplicitAmount: true,
        limitAmount: Number(targeted[1]),
        rawUnit: targeted[2] as ExpensePolicy['limitUnit'] | undefined,
      };
    }
    const allMatches = Array.from(line.matchAll(/(\d{2,6})\s*元\s*(?:\/\s*(晚|天|人|次|单))?/g));
    if (allMatches.length > 0) {
      const last = allMatches[allMatches.length - 1];
      return {
        hasExplicitAmount: true,
        limitAmount: Number(last[1]),
        rawUnit: last[2] as ExpensePolicy['limitUnit'] | undefined,
      };
    }
    return { hasExplicitAmount: false, limitAmount: undefined, rawUnit: undefined };
  };

  const detectAmbiguities = (line: string, hasExplicitAmount: boolean, hasExplicitDate: boolean) => {
    const flags: string[] = [];
    const vagueWords = line.match(/(酌情|合理|原则上|视情况|适度|适当|从严控制|未明确)/g);
    if (vagueWords && vagueWords.length > 0) {
      flags.push(
        `含模糊裁量措辞「${Array.from(new Set(vagueWords)).join('、')}」，规则引擎无法量化执行，需财务人工明确硬边界`
      );
    }
    if (!hasExplicitAmount) {
      flags.push('未识别到明确数字限额，已保留为「仅预警」草稿，须财务补录金额上限');
    }
    if (!hasExplicitDate) {
      flags.push(`未标注条款生效日期，暂沿用默认日期 ${defaultDate}，发布前请核对`);
    }
    return flags;
  };

  const detectActiveConflicts = (
    categoryId: string,
    limitAmount: number | undefined,
    isM1: boolean,
    isNewTier1: boolean
  ) => {
    const warnings: string[] = [];
    if (!limitAmount) return warnings;
    const activeMatches = existingPolicies.filter(
      (p) =>
        p.status === 'active' &&
        p.conditions.some((c) => c.field === 'categoryId' && c.value === categoryId)
    );
    for (const activePol of activeMatches) {
      const scopeOverlaps =
        categoryId !== 'cat-hotel' ||
        (isNewTier1
          ? activePol.conditions.some((c) => c.value.includes('新一线'))
          : activePol.conditions.some(
              (c) =>
                c.value.includes('北京') ||
                c.value.includes('上海') ||
                c.value.includes('一线城市')
            ));
      const levelOverlaps =
        !isM1 ||
        !activePol.conditions.some((c) => c.field === 'jobLevel') ||
        activePol.conditions.some((c) => c.field === 'jobLevel' && c.value.includes('M1'));
      if (scopeOverlaps && levelOverlaps && activePol.limitAmount && activePol.limitAmount !== limitAmount) {
        warnings.push(
          `与现行生效规则《${activePol.name}》(${activePol.code} ${activePol.version}，现行 ¥${activePol.limitAmount}) 存在限额冲突（新草案 ¥${limitAmount}），发布前须确认覆盖优先级或生效日期衔接`
        );
      }
    }
    return warnings;
  };

  lines.forEach((line, idx) => {
    const { hasExplicitAmount, limitAmount, rawUnit } = extractLimitAndUnit(line);
    const dateMatch = line.match(/20\d{2}-\d{2}-\d{2}/);
    const hasExplicitDate = Boolean(dateMatch);
    const lineDate = dateMatch?.[0] || defaultDate;
    const isBlock = /阻断|禁止|严禁|不得报销|硬拦截/.test(line);
    const action: ExpensePolicy['action'] = !hasExplicitAmount
      ? 'warn'
      : isBlock
      ? 'block'
      : 'require_exception';
    const ambiguityFlags = detectAmbiguities(line, hasExplicitAmount, hasExplicitDate);

    if (/住宿|酒店/.test(line)) {
      const isNewTier1 = /新一线|杭州|成都|南京/.test(line);
      const isM1 = /M1|经理/.test(line);
      const conditions: ExpensePolicy['conditions'] = [
        {
          id: `imp-c-${idx}-1`,
          field: isNewTier1 ? 'cityTier' : 'city',
          operator: isNewTier1 ? 'equals' : 'in',
          value: isNewTier1 ? '新一线城市' : '北京,上海,深圳',
        },
        { id: `imp-c-${idx}-2`, field: 'categoryId', operator: 'equals', value: 'cat-hotel' },
      ];
      if (isM1) {
        conditions.push({ id: `imp-c-${idx}-3`, field: 'jobLevel', operator: 'equals', value: 'M1' });
      }
      const conflictWarnings = detectActiveConflicts('cat-hotel', limitAmount, isM1, isNewTier1);
      candidates.push({
        tempId: `imp-${Date.now()}-${idx}`,
        sourceClause: line,
        scopeSummary: `${isNewTier1 ? '新一线城市' : '北上深一线城市'}${isM1 ? ' · M1 经理级' : ' · 全员'}`,
        categoryName: '酒店住宿',
        amountSummary: hasExplicitAmount ? `≤ ¥${limitAmount}/${rawUnit || '晚'}` : '未明确额度（模糊条款）',
        approvalCondition: isBlock ? '超标硬阻断拦截' : '超标路由部门总监例外审批',
        exceptionHandling: isBlock ? '不允许例外审批' : '需附超标业务或比价说明',
        effectiveDate: lineDate,
        requiredDocs: '增值税电子发票 / 酒店水单',
        ambiguityFlags,
        conflictWarnings,
        confidenceLevel:
          ambiguityFlags.length > 0 ? 'needs_review' : conflictWarnings.length > 0 ? 'medium' : 'high',
        parserEngineLabel: '本地规则 NLP 结构化抽取（非外部 LLM API）',
        policyDraft: {
          id: `pol-imp-${Date.now()}-${idx}`,
          code: `RULE-IMP-HTL-${idx + 1}`,
          name: isNewTier1 ? '导入规则：新一线城市住宿标准' : '导入规则：一线城市M1住宿标准',
          policyType: 'accommodation_standard',
          scopeLevel: isNewTier1 ? 'region' : 'job_level',
          conflictStrategy: 'override_by_priority',
          description: line,
          logicOperator: 'AND',
          conditions,
          limitAmount,
          limitUnit: rawUnit || '晚',
          action,
          actionDescription: !hasExplicitAmount
            ? '未提取到明确上限，需财务人工补录限额'
            : isBlock
            ? `超过 ${limitAmount} 元/晚硬阻断`
            : `超过 ${limitAmount} 元/晚进入例外审批`,
          priority: 2,
          effectiveDate: lineDate,
          version: 'v1.0',
          status: 'draft',
          history: [],
        },
      });
    } else if (/招待|宴请/.test(line)) {
      const conflictWarnings = detectActiveConflicts('cat-hospitality', limitAmount, false, false);
      candidates.push({
        tempId: `imp-${Date.now()}-${idx}`,
        sourceClause: line,
        scopeSummary: '全集团业务部门 · 客户接待',
        categoryName: '客户招待',
        amountSummary: hasExplicitAmount ? `≤ ¥${limitAmount}/${rawUnit || '人'}` : '未明确额度（模糊条款）',
        approvalCondition: '人均超标触发例外审批；缺失名单直接阻断',
        exceptionHandling: '允许大客户特批，但必须具备完整招待名单与客户单位',
        effectiveDate: lineDate,
        requiredDocs: '电子发票 + 客户招待名单与人数',
        ambiguityFlags,
        conflictWarnings,
        confidenceLevel:
          ambiguityFlags.length > 0 ? 'needs_review' : conflictWarnings.length > 0 ? 'medium' : 'high',
        parserEngineLabel: '本地规则 NLP 结构化抽取（非外部 LLM API）',
        policyDraft: {
          id: `pol-imp-${Date.now()}-${idx}`,
          code: `RULE-IMP-HOSP-${idx + 1}`,
          name: '导入规则：客户商务招待人均标准',
          policyType: 'hospitality_standard',
          scopeLevel: 'group',
          conflictStrategy: 'stack_all',
          description: line,
          logicOperator: 'AND',
          conditions: [
            { id: `imp-c-${idx}-1`, field: 'categoryId', operator: 'equals', value: 'cat-hospitality' },
          ],
          limitAmount,
          limitUnit: rawUnit || '人',
          action: hasExplicitAmount ? 'require_exception' : 'warn',
          actionDescription: hasExplicitAmount
            ? `人均超 ${limitAmount} 元走例外审批；缺招待名单阻断`
            : '模糊条款：需财务补全人均限额',
          priority: 4,
          effectiveDate: lineDate,
          version: 'v1.0',
          status: 'draft',
          history: [],
        },
      });
    } else if (/软件|订阅|SaaS|云服务/.test(line)) {
      const conflictWarnings = detectActiveConflicts('cat-software', limitAmount, false, false);
      candidates.push({
        tempId: `imp-${Date.now()}-${idx}`,
        sourceClause: line,
        scopeSummary: '研发及业务部门 · 软件采购/订阅',
        categoryName: '软件采购及订阅',
        amountSummary: hasExplicitAmount ? `≤ ¥${limitAmount}/${rawUnit || '单'}` : '未明确额度（模糊条款）',
        approvalCondition: hasExplicitAmount
          ? `单笔超 ¥${limitAmount} 触发部门总监与财务复核`
          : '需财务明确金额触发线',
        exceptionHandling: '同步校验重复订阅续费并要求关联所属项目',
        effectiveDate: lineDate,
        requiredDocs: '数电发票 + 订阅订单/合同截图',
        ambiguityFlags,
        conflictWarnings,
        confidenceLevel:
          ambiguityFlags.length > 0 ? 'needs_review' : conflictWarnings.length > 0 ? 'medium' : 'high',
        parserEngineLabel: '本地规则 NLP 结构化抽取（非外部 LLM API）',
        policyDraft: {
          id: `pol-imp-${Date.now()}-${idx}`,
          code: `RULE-IMP-SAAS-${idx + 1}`,
          name: '导入规则：软件采购及年度订阅限额标准',
          policyType: 'category_rule',
          scopeLevel: 'department',
          conflictStrategy: 'strictest_wins',
          description: line,
          logicOperator: 'AND',
          conditions: [
            { id: `imp-c-${idx}-1`, field: 'categoryId', operator: 'equals', value: 'cat-software' },
          ],
          limitAmount,
          limitUnit: rawUnit || '单',
          action: hasExplicitAmount ? 'require_exception' : 'warn',
          actionDescription: hasExplicitAmount
            ? `超过 ${limitAmount} 元/单触发例外审批，并启用重复续费拦截`
            : '模糊条款：需财务补全金额阈值',
          priority: 4,
          effectiveDate: lineDate,
          version: 'v1.0',
          status: 'draft',
          history: [],
        },
      });
    } else if (/办公|耗材|采购/.test(line)) {
      const conflictWarnings = detectActiveConflicts('cat-office', limitAmount, false, false);
      candidates.push({
        tempId: `imp-${Date.now()}-${idx}`,
        sourceClause: line,
        scopeSummary: '全员日常办公采购',
        categoryName: '办公与耗材采购',
        amountSummary: hasExplicitAmount ? `≤ ¥${limitAmount}/${rawUnit || '单'}` : '未明确额度（模糊条款）',
        approvalCondition: isBlock ? '超限直接硬阻断，转集中采购' : '超限走部门审批',
        exceptionHandling: isBlock ? '硬阻断（不支持例外审批）' : '可填写采购说明申请例外',
        effectiveDate: lineDate,
        requiredDocs: '增值税电子发票',
        ambiguityFlags,
        conflictWarnings,
        confidenceLevel:
          ambiguityFlags.length > 0 ? 'needs_review' : conflictWarnings.length > 0 ? 'medium' : 'high',
        parserEngineLabel: '本地规则 NLP 结构化抽取（非外部 LLM API）',
        policyDraft: {
          id: `pol-imp-${Date.now()}-${idx}`,
          code: `RULE-IMP-OFF-${idx + 1}`,
          name: '导入规则：日常办公耗材单笔限额控制',
          policyType: 'category_rule',
          scopeLevel: 'group',
          conflictStrategy: 'strictest_wins',
          description: line,
          logicOperator: 'AND',
          conditions: [
            { id: `imp-c-${idx}-1`, field: 'categoryId', operator: 'equals', value: 'cat-office' },
          ],
          limitAmount,
          limitUnit: rawUnit || '单',
          action,
          actionDescription: !hasExplicitAmount
            ? '模糊条款：需财务补全单笔限额'
            : isBlock
            ? `超过 ${limitAmount} 元/单硬阻断拦截`
            : `超过 ${limitAmount} 元/单进入例外审批`,
          priority: 5,
          effectiveDate: lineDate,
          version: 'v1.0',
          status: 'draft',
          history: [],
        },
      });
    } else {
      // 其他无法精确归类或表述模糊的条款也保留为「待人工复核草案」，避免悄悄丢弃制度条文
      const extraFlags = [
        ...ambiguityFlags,
        '条款未命中预置费用大类关键词，已归类为「通用杂项/待人工归类」，请财务人工指定费用科目与限额',
      ];
      candidates.push({
        tempId: `imp-${Date.now()}-${idx}`,
        sourceClause: line,
        scopeSummary: '全集团适用（待财务人工细化范围）',
        categoryName: '通用杂项（待人工复核）',
        amountSummary: hasExplicitAmount ? `≤ ¥${limitAmount}/${rawUnit || '单'}` : '未明确额度（模糊条款）',
        approvalCondition: '人工复核后配置审批触发条件',
        exceptionHandling: '需财务人工明确硬控制/例外策略',
        effectiveDate: lineDate,
        requiredDocs: '原始合规凭证（待补全）',
        ambiguityFlags: extraFlags,
        conflictWarnings: [],
        confidenceLevel: 'needs_review',
        parserEngineLabel: '本地规则 NLP 结构化抽取（非外部 LLM API）',
        policyDraft: {
          id: `pol-imp-${Date.now()}-${idx}`,
          code: `RULE-IMP-MISC-${idx + 1}`,
          name: `导入规则（待复核）：通用条款 #${idx + 1}`,
          policyType: 'category_rule',
          scopeLevel: 'group',
          conflictStrategy: 'strictest_wins',
          description: line,
          logicOperator: 'AND',
          conditions: [{ id: `imp-c-${idx}-1`, field: 'categoryId', operator: 'equals', value: 'cat-office' }],
          limitAmount,
          limitUnit: rawUnit || '单',
          action: 'warn',
          actionDescription: '模糊/未归类条款：需财务在发布前人工核定科目与限额',
          priority: 8,
          effectiveDate: lineDate,
          version: 'v1.0',
          status: 'draft',
          history: [],
        },
      });
    }
  });

  // 同文档内部同类别+同适用范围但限额不一致的冲突识别
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i];
      const b = candidates[j];
      if (
        a.categoryName === b.categoryName &&
        a.scopeSummary === b.scopeSummary &&
        a.policyDraft.limitAmount &&
        b.policyDraft.limitAmount &&
        a.policyDraft.limitAmount !== b.policyDraft.limitAmount
      ) {
        const msg = `文档内部冲突：同属「${a.categoryName} · ${a.scopeSummary}」，第 ${i + 1} 条标准 ¥${a.policyDraft.limitAmount} 与第 ${j + 1} 条标准 ¥${b.policyDraft.limitAmount} 相互矛盾，发布前须人工合并裁决`;
        a.conflictWarnings.push(msg);
        b.conflictWarnings.push(msg);
        a.confidenceLevel = 'needs_review';
        b.confidenceLevel = 'needs_review';
      }
    }
  }

  return candidates;
}
