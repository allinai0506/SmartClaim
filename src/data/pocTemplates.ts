import { INITIAL_CATEGORIES } from './masterData';
import { INITIAL_INTEGRATIONS } from './v11Data';
import { INITIAL_V12_POLICIES } from './v12Data';
import { createPolicySnapshot } from '../engines/ruleEngine';
import {
  AccountsPayable,
  Budget,
  BusinessEvent,
  Employee,
  ExpensePolicy,
  Organization,
  PaymentInstrument,
  PlatformState,
  PocConfig,
  Project,
  PurchaseContract,
  SaasSubscription,
  Supplier,
} from '../types/domain';

export const POC_PRESET_TEMPLATES: PocConfig[] = [
  {
    id: 'poc-sme-tech',
    templateType: 'sme_tech',
    governanceMode: 'agile_private',
    enterpriseName: '星火云智科技有限公司',
    industry: 'AI 与云计算软件（约 120 人）',
    description: '扁平组织架构、单一法人主体，高频发生研发软件订阅、客户拜访差旅与小额办公费用，强调敏捷直通与成本透明。',
    legalEntities: [
      {
        id: 'poc-le-1',
        name: '星火云智科技有限公司',
        code: 'XH-HQ01',
        taxId: '91330108MA2K88019C',
        costCenterCode: 'CC-XH-HQ',
      },
    ],
    departments: [
      {
        id: 'poc-dept-rd',
        name: 'AI 产品研发部',
        code: 'XH-RD',
        legalEntityId: 'poc-le-1',
        budgetAmount: 180000,
        controlMode: 'soft_warn_exception',
      },
      {
        id: 'poc-dept-sales',
        name: '商业化拓展部',
        code: 'XH-SL',
        legalEntityId: 'poc-le-1',
        budgetAmount: 150000,
        controlMode: 'hard_block',
      },
      {
        id: 'poc-dept-ops',
        name: '综合财务运营部',
        code: 'XH-OP',
        legalEntityId: 'poc-le-1',
        budgetAmount: 80000,
        controlMode: 'hard_block',
      },
    ],
    employees: [
      { id: 'emp-01', empNo: 'XH-101', name: '林子轩', role: 'employee', title: '解决方案经理', jobLevel: 'M1', departmentId: 'poc-dept-sales', legalEntityId: 'poc-le-1' },
      { id: 'emp-02', empNo: 'XH-102', name: '沈清河', role: 'manager', title: '商业化 VP', jobLevel: 'VP', departmentId: 'poc-dept-sales', legalEntityId: 'poc-le-1' },
      { id: 'emp-03', empNo: 'XH-103', name: '徐曼妮', role: 'finance', title: '财务主管', jobLevel: 'M2', departmentId: 'poc-dept-ops', legalEntityId: 'poc-le-1' },
      { id: 'emp-04', empNo: 'XH-104', name: '赵凯文', role: 'admin', title: 'IT 与系统管理员', jobLevel: 'M1', departmentId: 'poc-dept-rd', legalEntityId: 'poc-le-1' },
      { id: 'emp-05', empNo: 'XH-105', name: '唐一鸣', role: 'employee', title: '高级算法工程师', jobLevel: 'P6', departmentId: 'poc-dept-rd', legalEntityId: 'poc-le-1' },
    ],
    projects: [
      { id: 'poc-proj-1', code: 'XH-PRJ-01', name: '大模型推理引擎商业化一期', customerName: '华东智算中心', departmentId: 'poc-dept-sales', budgetAmount: 90000 },
      { id: 'poc-proj-2', code: 'XH-PRJ-02', name: 'Cloud IDE 订阅工具链研发', customerName: '内部核心研发', departmentId: 'poc-dept-rd', budgetAmount: 120000 },
    ],
    standards: {
      tier1HotelLimit: 550,
      tier2HotelLimit: 420,
      flightLimit: 1600,
      mealDailyLimit: 120,
      hospitalityPerCapitaLimit: 260,
      smallFastTrackLimit: 300,
      highAmountApprovalThreshold: 10000,
    },
    approvalRules: {
      directManagerLimit: 5000,
      financeReviewRequired: true,
      cfoThreshold: 10000,
    },
    v12Config: {
      cardCreditLimit: 40000,
      cardSingleTxnLimit: 4000,
      cardPeriodLimit: 25000,
      supplierPaymentTermsDays: 15,
      contractApprovalThreshold: 20000,
      saasRenewalReviewThreshold: 15000,
      saasMinUsageRatePct: 55,
    },
    enabledCategoryIds: [
      'cat-flight',
      'cat-hotel',
      'cat-local-trans',
      'cat-meal',
      'cat-hospitality',
      'cat-office',
      'cat-telecom',
      'cat-software',
    ],
  },
  {
    id: 'poc-multi-entity',
    templateType: 'multi_entity_group',
    governanceMode: 'strict_soe',
    enterpriseName: '华鼎实业控股集团',
    industry: '跨区域制造与科技集团（约 1,800 人）',
    description: '多法人主体分账核算，北京/上海子公司执行差异化住宿与招待标准，大额费用执行多级总监 + 财务 + CFO 审批。',
    legalEntities: [
      { id: 'poc-le-hd1', name: '华鼎实业控股集团有限公司（总部）', code: 'HD-HQ', taxId: '91310000MA1G22110A', costCenterCode: 'CC-HD-HQ' },
      { id: 'poc-le-hd2', name: '华鼎精密制造（北京）有限公司', code: 'HD-BJ', taxId: '91110108MA0233188B', costCenterCode: 'CC-HD-BJ' },
      { id: 'poc-le-hd3', name: '华鼎国际贸易（深圳）有限公司', code: 'HD-SZ', taxId: '91440300MA5H99102K', costCenterCode: 'CC-HD-SZ' },
    ],
    departments: [
      { id: 'poc-dept-hq-sales', name: '集团大客户营销中心', code: 'HD-SL', legalEntityId: 'poc-le-hd1', budgetAmount: 360000, controlMode: 'soft_warn_exception' },
      { id: 'poc-dept-bj-mfg', name: '北京智能制造事业部', code: 'HD-BJ-MFG', legalEntityId: 'poc-le-hd2', budgetAmount: 280000, controlMode: 'hard_block' },
      { id: 'poc-dept-sz-intl', name: '深圳海外业务部', code: 'HD-SZ-INTL', legalEntityId: 'poc-le-hd3', budgetAmount: 220000, controlMode: 'hard_block' },
      { id: 'poc-dept-fin', name: '集团财务共享中心', code: 'HD-FSSC', legalEntityId: 'poc-le-hd1', budgetAmount: 100000, controlMode: 'hard_block' },
    ],
    employees: [
      { id: 'emp-01', empNo: 'HD-201', name: '周明远', role: 'employee', title: '华北区客户经理', jobLevel: 'M1', departmentId: 'poc-dept-bj-mfg', legalEntityId: 'poc-le-hd2' },
      { id: 'emp-02', empNo: 'HD-202', name: '方国栋', role: 'manager', title: '集团营销副总裁', jobLevel: 'VP', departmentId: 'poc-dept-hq-sales', legalEntityId: 'poc-le-hd1' },
      { id: 'emp-03', empNo: 'HD-203', name: '吴婉仪', role: 'finance', title: '财务共享中心总监', jobLevel: 'M3', departmentId: 'poc-dept-fin', legalEntityId: 'poc-le-hd1' },
      { id: 'emp-04', empNo: 'HD-204', name: '郑启航', role: 'admin', title: '集团信息部架构师', jobLevel: 'M2', departmentId: 'poc-dept-fin', legalEntityId: 'poc-le-hd1' },
      { id: 'emp-05', empNo: 'HD-205', name: '何晓琳', role: 'employee', title: '海外拓展专员', jobLevel: 'P6', departmentId: 'poc-dept-sz-intl', legalEntityId: 'poc-le-hd3' },
    ],
    projects: [
      { id: 'poc-proj-hd1', code: 'HD-PRJ-101', name: '华北智能产线二期交付', customerName: '北方重工集团', departmentId: 'poc-dept-bj-mfg', budgetAmount: 200000 },
      { id: 'poc-proj-hd2', code: 'HD-PRJ-102', name: '东南亚出海渠道建设', customerName: '海外分销伙伴', departmentId: 'poc-dept-sz-intl', budgetAmount: 160000 },
    ],
    standards: {
      tier1HotelLimit: 650,
      tier2HotelLimit: 500,
      flightLimit: 2000,
      mealDailyLimit: 180,
      hospitalityPerCapitaLimit: 380,
      smallFastTrackLimit: 200,
      highAmountApprovalThreshold: 20000,
      specialEntityHotelOverride: {
        legalEntityId: 'poc-le-hd2',
        limitAmount: 780,
      },
    },
    approvalRules: {
      directManagerLimit: 8000,
      financeReviewRequired: true,
      cfoThreshold: 20000,
    },
    v12Config: {
      cardCreditLimit: 100000,
      cardSingleTxnLimit: 8000,
      cardPeriodLimit: 60000,
      supplierPaymentTermsDays: 45,
      contractApprovalThreshold: 50000,
      saasRenewalReviewThreshold: 30000,
      saasMinUsageRatePct: 50,
    },
    enabledCategoryIds: [
      'cat-flight',
      'cat-hotel',
      'cat-local-trans',
      'cat-meal',
      'cat-hospitality',
      'cat-office',
      'cat-conference',
      'cat-telecom',
      'cat-software',
    ],
  },
  {
    id: 'poc-project-service',
    templateType: 'project_service',
    governanceMode: 'global_mnc',
    enterpriseName: '致远管理咨询合伙企业',
    industry: '专业咨询与项目交付服务（约 450 人）',
    description: '以客户交付项目为核心成本单元，高频跨城驻场、多项目费用分摊、严格项目预算刚性封顶与客户招待证据管控。',
    legalEntities: [
      { id: 'poc-le-zy1', name: '致远管理咨询（上海）合伙企业', code: 'ZY-SH', taxId: '91310106MA1FY0821P', costCenterCode: 'CC-ZY-SH' },
      { id: 'poc-le-zy2', name: '致远数字咨询（北京）有限公司', code: 'ZY-BJ', taxId: '91110105MA0177452M', costCenterCode: 'CC-ZY-BJ' },
    ],
    departments: [
      { id: 'poc-dept-zy-fin', name: '金融行业咨询部', code: 'ZY-FIN', legalEntityId: 'poc-le-zy1', budgetAmount: 240000, controlMode: 'hard_block' },
      { id: 'poc-dept-zy-mfg', name: '制造数字化交付部', code: 'ZY-MFG', legalEntityId: 'poc-le-zy2', budgetAmount: 210000, controlMode: 'hard_block' },
      { id: 'poc-dept-zy-ops', name: '合伙人财务与合规部', code: 'ZY-OPS', legalEntityId: 'poc-le-zy1', budgetAmount: 90000, controlMode: 'hard_block' },
    ],
    employees: [
      { id: 'emp-01', empNo: 'ZY-301', name: '宋致诚', role: 'employee', title: '高级咨询顾问', jobLevel: 'M1', departmentId: 'poc-dept-zy-fin', legalEntityId: 'poc-le-zy1' },
      { id: 'emp-02', empNo: 'ZY-302', name: '梁文博', role: 'manager', title: '金融咨询合伙人', jobLevel: 'VP', departmentId: 'poc-dept-zy-fin', legalEntityId: 'poc-le-zy1' },
      { id: 'emp-03', empNo: 'ZY-303', name: '谢雅雯', role: 'finance', title: '项目财务控制经理', jobLevel: 'M2', departmentId: 'poc-dept-zy-ops', legalEntityId: 'poc-le-zy1' },
      { id: 'emp-04', empNo: 'ZY-304', name: '陆承泽', role: 'admin', title: '知识与系统主管', jobLevel: 'M1', departmentId: 'poc-dept-zy-ops', legalEntityId: 'poc-le-zy1' },
      { id: 'emp-05', empNo: 'ZY-305', name: '高思源', role: 'employee', title: '驻场实施顾问', jobLevel: 'P6', departmentId: 'poc-dept-zy-mfg', legalEntityId: 'poc-le-zy2' },
    ],
    projects: [
      { id: 'poc-proj-zy1', code: 'ZY-PRJ-2601', name: '某城商行司库转型咨询项目', customerName: '长三角商业银行', departmentId: 'poc-dept-zy-fin', budgetAmount: 130000 },
      { id: 'poc-proj-zy2', code: 'ZY-PRJ-2602', name: '新能源车企供应链优化项目', customerName: '星驰新能源汽车', departmentId: 'poc-dept-zy-mfg', budgetAmount: 110000 },
    ],
    standards: {
      tier1HotelLimit: 700,
      tier2HotelLimit: 520,
      flightLimit: 1900,
      mealDailyLimit: 160,
      hospitalityPerCapitaLimit: 320,
      smallFastTrackLimit: 250,
      highAmountApprovalThreshold: 12000,
    },
    approvalRules: {
      directManagerLimit: 6000,
      financeReviewRequired: true,
      cfoThreshold: 12000,
    },
    v12Config: {
      cardCreditLimit: 60000,
      cardSingleTxnLimit: 6000,
      cardPeriodLimit: 35000,
      supplierPaymentTermsDays: 30,
      contractApprovalThreshold: 30000,
      saasRenewalReviewThreshold: 20000,
      saasMinUsageRatePct: 60,
    },
    enabledCategoryIds: [
      'cat-flight',
      'cat-hotel',
      'cat-local-trans',
      'cat-meal',
      'cat-hospitality',
      'cat-office',
      'cat-conference',
      'cat-telecom',
      'cat-software',
    ],
  },
];

const LEVEL_LABELS: Record<Employee['jobLevel'], string> = {
  P5: 'P5 专员',
  P6: 'P6 高级专员',
  M1: 'M1 经理',
  M2: 'M2 高级经理',
  M3: 'M3 总监',
  VP: 'VP 副总裁',
};

export function buildStateFromPocConfig(config: PocConfig): PlatformState {
  const organizations: Organization[] = [
    ...config.legalEntities.map((le) => ({
      id: le.id,
      name: le.name,
      code: le.code,
      type: 'legal_entity' as const,
      legalEntityId: le.id,
      taxId: le.taxId,
      costCenterCode: le.costCenterCode,
      status: 'active' as const,
    })),
    ...config.departments.map((d) => {
      const mgr = config.employees.find((e) => e.role === 'manager' && e.departmentId === d.id) ||
        config.employees.find((e) => e.role === 'manager') ||
        config.employees[0];
      return {
        id: d.id,
        name: d.name,
        code: d.code,
        type: 'department' as const,
        parentId: d.legalEntityId,
        legalEntityId: d.legalEntityId,
        headEmployeeId: mgr?.id,
        costCenterCode: `CC-${d.code}`,
        status: 'active' as const,
      };
    }),
  ];

  const managerEmp = config.employees.find((e) => e.role === 'manager') || config.employees[0];
  const employees: Employee[] = config.employees.map((e, i) => ({
    id: e.id,
    empNo: e.empNo,
    name: e.name,
    email: `${e.empNo.toLowerCase()}@poc-enterprise.cn`,
    role: e.role,
    title: e.title,
    jobLevel: e.jobLevel,
    jobLevelLabel: LEVEL_LABELS[e.jobLevel],
    departmentId: e.departmentId,
    legalEntityId: e.legalEntityId,
    managerId: e.role === 'employee' ? managerEmp?.id : undefined,
    bankAccount: `6225 8809 **** ${String(1200 + i * 137).slice(-4)}`,
    bankName: '招商银行企业结算支行',
    advanceBalance: e.id === 'emp-01' ? 2000 : 0,
  }));

  const categories = INITIAL_CATEGORIES.map((c) => ({
    ...c,
    status: config.enabledCategoryIds.includes(c.id) ? ('active' as const) : ('inactive' as const),
  }));

  const deptBudgets: Budget[] = config.departments.map((d, idx) => {
    const openingUsed = Math.round(d.budgetAmount * 0.18);
    return {
      id: `bdg-poc-${idx + 1}`,
      code: `BDG-${d.code}-26Q4`,
      name: `${d.name} 2026Q4 费用预算池`,
      dimension: 'department',
      legalEntityId: d.legalEntityId,
      departmentId: d.id,
      period: '2026-Q4',
      totalAmount: d.budgetAmount,
      reservedAmount: 0,
      usedAmount: openingUsed,
      status: 'released',
      controlMode: d.controlMode,
      ledger: [
        {
          id: `led-poc-alloc-${idx + 1}`,
          timestamp: '2026-11-01 09:00',
          action: 'allocate',
          amount: d.budgetAmount,
          refCode: `BDG-${d.code}-26Q4`,
          note: `POC 初始化下达 ${config.enterpriseName} 部门预算`,
          operatorName: 'POC 配置向导',
        },
        ...(openingUsed > 0
          ? [
              {
                id: `led-poc-used-${idx + 1}`,
                timestamp: '2026-11-15 18:00',
                action: 'settle_exact' as const,
                amount: openingUsed,
                refCode: `OPEN-${d.code}-26Q4`,
                note: `期初已核销历史费用 ¥${openingUsed.toLocaleString()}（预算台账与余额精确对齐）`,
                operatorName: 'POC 期初导入',
              },
            ]
          : []),
      ],
    };
  });

  const projBudgets: Budget[] = config.projects.map((p, idx) => {
    const dept = config.departments.find((d) => d.id === p.departmentId) || config.departments[0];
    const openingUsed = Math.round(p.budgetAmount * 0.12);
    return {
      id: `bdg-poc-proj-${idx + 1}`,
      code: `BDG-${p.code}`,
      name: `${p.name} 项目专项预算`,
      dimension: 'project',
      legalEntityId: dept.legalEntityId,
      departmentId: p.departmentId,
      projectId: p.id,
      period: '2026年度',
      totalAmount: p.budgetAmount,
      reservedAmount: 0,
      usedAmount: openingUsed,
      status: 'released',
      controlMode: 'soft_warn_exception',
      ledger: [
        {
          id: `led-poc-proj-alloc-${idx + 1}`,
          timestamp: '2026-11-01 09:00',
          action: 'allocate',
          amount: p.budgetAmount,
          refCode: `BDG-${p.code}`,
          note: `POC 初始化下达项目 ${p.name} 专项预算`,
          operatorName: 'POC 配置向导',
        },
        ...(openingUsed > 0
          ? [
              {
                id: `led-poc-proj-used-${idx + 1}`,
                timestamp: '2026-11-15 18:00',
                action: 'settle_exact' as const,
                amount: openingUsed,
                refCode: `OPEN-${p.code}`,
                note: `期初已核销项目历史成本 ¥${openingUsed.toLocaleString()}`,
                operatorName: 'POC 期初导入',
              },
            ]
          : []),
      ],
    };
  });

  const projects: Project[] = config.projects.map((p, idx) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    customerName: p.customerName,
    departmentId: p.departmentId,
    ownerId: managerEmp?.id || employees[0].id,
    budgetId: `bdg-poc-proj-${idx + 1}`,
    status: 'active',
    startDate: '2026-06-01',
    endDate: '2026-12-31',
  }));

  const policies: ExpensePolicy[] = [
    {
      id: 'pol-01',
      code: 'POC-HTL-T1',
      name: `${config.enterpriseName} · 一线城市住宿标准`,
      policyType: 'accommodation_standard',
      scopeLevel: 'group',
      conflictStrategy: 'override_by_priority',
      description: `赴北上广深一线城市出差，住宿上限 ≤ ¥${config.standards.tier1HotelLimit}/晚，超标进入例外审批。`,
      logicOperator: 'AND',
      conditions: [
        { id: 'pc-1', field: 'cityTier', operator: 'equals', value: '一线城市' },
        { id: 'pc-2', field: 'categoryId', operator: 'equals', value: 'cat-hotel' },
      ],
      limitAmount: config.standards.tier1HotelLimit,
      limitUnit: '晚',
      action: 'require_exception',
      actionDescription: `超过 ${config.standards.tier1HotelLimit} 元/晚进入例外审批`,
      priority: 2,
      effectiveDate: '2026-01-01',
      version: 'v1.0',
      status: 'active',
      history: [{ version: 'v1.0', updatedAt: '2026-11-25 10:00', updatedBy: 'POC 配置向导', summary: '按企业 POC 参数初始化生成' }],
    },
    {
      id: 'pol-02',
      code: 'POC-HTL-T2',
      name: `${config.enterpriseName} · 新一线城市住宿标准`,
      policyType: 'level_standard',
      scopeLevel: 'region',
      conflictStrategy: 'override_by_priority',
      description: `新一线城市出差住宿上限 ≤ ¥${config.standards.tier2HotelLimit}/晚。`,
      logicOperator: 'AND',
      conditions: [
        { id: 'pc-3', field: 'cityTier', operator: 'equals', value: '新一线城市' },
        { id: 'pc-4', field: 'categoryId', operator: 'equals', value: 'cat-hotel' },
      ],
      limitAmount: config.standards.tier2HotelLimit,
      limitUnit: '晚',
      action: 'require_exception',
      actionDescription: `超过 ${config.standards.tier2HotelLimit} 元/晚进入例外审批`,
      priority: 3,
      effectiveDate: '2026-01-01',
      version: 'v1.0',
      status: 'active',
      history: [],
    },
    {
      id: 'pol-03',
      code: 'POC-TRV-FLIGHT',
      name: '城际机票与高铁标准',
      policyType: 'transport_standard',
      scopeLevel: 'group',
      conflictStrategy: 'override_by_priority',
      description: `单程机票/高铁上限 ≤ ¥${config.standards.flightLimit}/次。`,
      logicOperator: 'AND',
      conditions: [{ id: 'pc-5', field: 'categoryId', operator: 'equals', value: 'cat-flight' }],
      limitAmount: config.standards.flightLimit,
      limitUnit: '次',
      action: 'require_exception',
      actionDescription: `单程超 ¥${config.standards.flightLimit} 进入例外审批`,
      priority: 3,
      effectiveDate: '2026-01-01',
      version: 'v1.0',
      status: 'active',
      history: [],
    },
    {
      id: 'pol-05',
      code: 'POC-MEAL-DAILY',
      name: '差旅餐饮补贴标准',
      policyType: 'meal_standard',
      scopeLevel: 'group',
      conflictStrategy: 'override_by_priority',
      description: `差旅餐饮不超过 ¥${config.standards.mealDailyLimit}/天。`,
      logicOperator: 'AND',
      conditions: [{ id: 'pc-6', field: 'categoryId', operator: 'equals', value: 'cat-meal' }],
      limitAmount: config.standards.mealDailyLimit,
      limitUnit: '天',
      action: 'warn',
      actionDescription: `超 ¥${config.standards.mealDailyLimit}/天提示风险`,
      priority: 5,
      effectiveDate: '2026-01-01',
      version: 'v1.0',
      status: 'active',
      history: [],
    },
    {
      id: 'pol-06',
      code: 'POC-HOSP-CAPITA',
      name: '客户商务招待人均标准',
      policyType: 'hospitality_standard',
      scopeLevel: 'group',
      conflictStrategy: 'stack_all',
      description: `客户招待人均 ≤ ¥${config.standards.hospitalityPerCapitaLimit}/人，须附招待名单。`,
      logicOperator: 'AND',
      conditions: [{ id: 'pc-7', field: 'categoryId', operator: 'equals', value: 'cat-hospitality' }],
      limitAmount: config.standards.hospitalityPerCapitaLimit,
      limitUnit: '人',
      action: 'require_exception',
      actionDescription: `人均超 ¥${config.standards.hospitalityPerCapitaLimit} 须例外审批，缺名单阻断`,
      priority: 4,
      effectiveDate: '2026-01-01',
      version: 'v1.0',
      status: 'active',
      history: [],
    },
    {
      id: 'pol-07',
      code: 'POC-BDG-CTRL',
      name: '部门预算超支控制规则',
      policyType: 'budget_control',
      scopeLevel: 'group',
      conflictStrategy: 'strictest_wins',
      description: '超预算单据按部门预算控制模式执行刚性拦截或升级特批。',
      logicOperator: 'AND',
      conditions: [{ id: 'pc-8', field: 'overBudget', operator: 'equals', value: 'true' }],
      action: 'require_exception',
      actionDescription: '超出可用预算时按预算池控制模式执行拦截或特批',
      priority: 1,
      effectiveDate: '2026-01-01',
      version: 'v1.0',
      status: 'active',
      history: [],
    },
    {
      id: 'pol-08',
      code: 'POC-HIGH-AMT',
      name: '大额单据升级审批规则',
      policyType: 'over_limit_approval',
      scopeLevel: 'group',
      conflictStrategy: 'strictest_wins',
      description: `单笔报销总额超过 ¥${config.standards.highAmountApprovalThreshold.toLocaleString()} 自动升级管理层及财务复核。`,
      logicOperator: 'AND',
      conditions: [
        { id: 'pc-9', field: 'totalAmount', operator: 'gt', value: String(config.standards.highAmountApprovalThreshold) },
      ],
      limitAmount: config.standards.highAmountApprovalThreshold,
      limitUnit: '单',
      action: 'require_exception',
      actionDescription: `超 ¥${config.standards.highAmountApprovalThreshold.toLocaleString()} 升级 CFO 审批`,
      priority: 2,
      effectiveDate: '2026-01-01',
      version: 'v1.0',
      status: 'active',
      history: [],
    },
  ];

  if (config.standards.specialEntityHotelOverride) {
    const ov = config.standards.specialEntityHotelOverride;
    const le = config.legalEntities.find((x) => x.id === ov.legalEntityId);
    if (le) {
      policies.unshift({
        id: 'pol-09',
        code: `POC-HTL-${le.code}`,
        name: `${le.name} 专属一线住宿上浮标准`,
        policyType: 'accommodation_standard',
        scopeLevel: 'legal_entity',
        conflictStrategy: 'override_by_priority',
        description: `法人级覆盖：${le.name} 员工赴一线城市住宿上限上浮至 ¥${ov.limitAmount}/晚。`,
        logicOperator: 'AND',
        conditions: [
          { id: 'pc-ov-1', field: 'legalEntityId', operator: 'equals', value: le.id },
          { id: 'pc-ov-2', field: 'cityTier', operator: 'equals', value: '一线城市' },
          { id: 'pc-ov-3', field: 'categoryId', operator: 'equals', value: 'cat-hotel' },
        ],
        limitAmount: ov.limitAmount,
        limitUnit: '晚',
        action: 'require_exception',
        actionDescription: `超过 ${ov.limitAmount} 元/晚进入例外审批`,
        priority: 1,
        effectiveDate: '2026-01-01',
        version: 'v1.0',
        status: 'active',
        history: [],
      });
    }
  }

  // 合并 V1.2 企业卡/供应商应付/SaaS 统一风控规则到 POC 制度库（应用 POC 自定义 V1.2 参数）
  const v12Cfg = config.v12Config || {
    cardCreditLimit: 50000,
    cardSingleTxnLimit: 5000,
    cardPeriodLimit: 30000,
    supplierPaymentTermsDays: 30,
    contractApprovalThreshold: 30000,
    saasRenewalReviewThreshold: 20000,
    saasMinUsageRatePct: 50,
  };
  const v12Policies: ExpensePolicy[] = (JSON.parse(JSON.stringify(INITIAL_V12_POLICIES)) as ExpensePolicy[]).map(
    (pol) => {
      if (pol.code === 'RULE-CARD-SINGLE-01') {
        return {
          ...pol,
          limitAmount: v12Cfg.cardSingleTxnLimit,
          description: `企业信用卡、虚拟卡及企业支付账户单笔交易超过 ¥${v12Cfg.cardSingleTxnLimit.toLocaleString()} 时，自动触发例外审批与财务复核。`,
          actionDescription: `单笔超 ¥${v12Cfg.cardSingleTxnLimit.toLocaleString()} 触发企业卡超额例外审批`,
          conditions: pol.conditions.map((c) =>
            c.field === 'totalAmount' ? { ...c, value: String(v12Cfg.cardSingleTxnLimit) } : c
          ),
        };
      }
      if (pol.code === 'RULE-CARD-PERIOD-01') {
        return {
          ...pol,
          limitAmount: v12Cfg.cardPeriodLimit,
          description: `单张企业信用卡周期消费累计超过 ¥${v12Cfg.cardPeriodLimit.toLocaleString()} 时，触发财务与部门总监双审复核。`,
          actionDescription: `周期消费超 ¥${v12Cfg.cardPeriodLimit.toLocaleString()} 触发周期限额管控`,
          conditions: pol.conditions.map((c) =>
            c.field === 'totalAmount' ? { ...c, value: String(v12Cfg.cardPeriodLimit) } : c
          ),
        };
      }
      if (pol.code === 'RULE-CTR-PAY-01') {
        return {
          ...pol,
          limitAmount: v12Cfg.contractApprovalThreshold,
          description: `合同总金额超过 ¥${v12Cfg.contractApprovalThreshold.toLocaleString()} 须执行分期付款计划并经过财务副总裁加签审批。`,
          actionDescription: `合同总额超 ¥${v12Cfg.contractApprovalThreshold.toLocaleString()} 触发管理层与 CFO 审批`,
          conditions: pol.conditions.map((c) =>
            c.field === 'totalAmount' ? { ...c, value: String(v12Cfg.contractApprovalThreshold) } : c
          ),
        };
      }
      if (pol.code === 'RULE-SAAS-RENEW-01') {
        return {
          ...pol,
          limitAmount: v12Cfg.saasRenewalReviewThreshold,
          description: `SaaS 订阅续费金额超过 ¥${v12Cfg.saasRenewalReviewThreshold.toLocaleString()}，或席位活跃使用率低于 ${v12Cfg.saasMinUsageRatePct}% 时，必须经过预算复核与管理层续费审批。`,
          actionDescription: `SaaS 续费超 ¥${v12Cfg.saasRenewalReviewThreshold.toLocaleString()} 或活跃率 < ${v12Cfg.saasMinUsageRatePct}% 须审批`,
          conditions: pol.conditions.map((c) =>
            c.field === 'totalAmount' ? { ...c, value: String(v12Cfg.saasRenewalReviewThreshold) } : c
          ),
        };
      }
      return pol;
    }
  );
  const allPolicies: ExpensePolicy[] = [...policies, ...v12Policies];

  const primaryEmp = employees.find((e) => e.role === 'employee') || employees[0];
  const primaryDept = config.departments[0];
  const primaryLe = config.legalEntities[0];
  const primaryProj = projects[0];
  const primaryBudget = deptBudgets[0];

  const sampleEvent: BusinessEvent = {
    id: 'evt-poc-init',
    code: 'EV-POC-001',
    title: `${config.enterpriseName} · 首批客户拜访示例事件`,
    type: 'business_travel',
    purpose: `用于验证 ${config.enterpriseName} 定制标准、预算控制与审批路由的初始化业务事件`,
    ownerId: primaryEmp.id,
    departmentId: primaryEmp.departmentId,
    legalEntityId: primaryEmp.legalEntityId,
    projectId: primaryProj?.id,
    customerName: primaryProj?.customerName || '重点客户',
    destinationCity: '北京',
    startDate: '2026-12-03',
    endDate: '2026-12-05',
    days: 3,
    status: 'planned',
    createdAt: '2026-11-25 10:00',
  };

  const pocPaymentInstruments: PaymentInstrument[] = [
    {
      id: `pi-poc-cc-${config.id}`,
      code: 'PI-POC-01',
      name: `${config.enterpriseName} 商务差旅企业信用卡`,
      type: 'corporate_credit_card',
      typeLabel: '企业信用卡',
      networkLabel: '招商银行企业金融（模拟发卡）',
      maskedCardNo: '6225 **** **** 8801',
      legalEntityId: primaryLe.id,
      departmentId: primaryEmp.departmentId,
      holderEmployeeId: primaryEmp.id,
      creditLimit: v12Cfg.cardCreditLimit,
      usedLimit: 0,
      availableLimit: v12Cfg.cardCreditLimit,
      singleTxnLimit: v12Cfg.cardSingleTxnLimit,
      periodLimit: v12Cfg.cardPeriodLimit,
      allowedCategories: ['cat-flight', 'cat-hotel', 'cat-local-trans', 'cat-meal', 'cat-software'],
      blockedMerchants: ['高尔夫', '夜总会', '奢侈品', '博彩'],
      linkedBudgetId: primaryBudget.id,
      linkedPolicyIds: ['pol-13', 'pol-14', 'pol-15'],
      status: 'active',
      validThru: '2028-12',
      simulationTag: 'simulated_card_network',
    },
    {
      id: `pi-poc-vc-${config.id}`,
      code: 'PI-POC-02',
      name: `${config.enterpriseName} 云服务与 SaaS 虚拟卡`,
      type: 'virtual_card',
      typeLabel: '企业虚拟卡',
      networkLabel: '银联企业虚拟卡中心（模拟）',
      maskedCardNo: '6259 **** **** 3920',
      legalEntityId: primaryLe.id,
      departmentId: primaryDept.id,
      creditLimit: Math.round(v12Cfg.cardCreditLimit * 1.2),
      usedLimit: 0,
      availableLimit: Math.round(v12Cfg.cardCreditLimit * 1.2),
      singleTxnLimit: Math.round(v12Cfg.cardSingleTxnLimit * 2.5),
      periodLimit: Math.round(v12Cfg.cardPeriodLimit * 1.5),
      allowedCategories: ['cat-software', 'cat-telecom'],
      blockedMerchants: ['高尔夫', '夜总会', '博彩'],
      linkedBudgetId: primaryBudget.id,
      linkedPolicyIds: ['pol-13', 'pol-14'],
      status: 'active',
      validThru: '2027-12',
      simulationTag: 'simulated_card_network',
    },
  ];

  const pocSuppliers: Supplier[] = [
    {
      id: `sup-poc-1-${config.id}`,
      code: 'SUP-POC-001',
      name: '阿里云计算有限公司',
      category: '云服务与软件订阅',
      unifiedSocialCreditCode: '91330106673959654P',
      legalEntityId: primaryLe.id,
      bankName: '招商银行杭州高新支行',
      maskedBankAccount: '5719 0561 **** 9088',
      contactName: '周明',
      contactPhone: '139-0571-8801',
      cooperationStatus: 'active',
      paymentTermsDays: v12Cfg.supplierPaymentTermsDays,
      createdAt: '2026-11-01',
    },
    {
      id: `sup-poc-2-${config.id}`,
      code: 'SUP-POC-002',
      name: '华展企业数字化服务有限公司',
      category: 'IT 与咨询专业服务',
      unifiedSocialCreditCode: '91310115MA1K88201X',
      legalEntityId: primaryLe.id,
      bankName: '中国银行上海陆家嘴支行',
      maskedBankAccount: '4520 7781 **** 3312',
      contactName: '林致远',
      contactPhone: '138-0021-7712',
      cooperationStatus: 'active',
      paymentTermsDays: v12Cfg.supplierPaymentTermsDays,
      createdAt: '2026-11-01',
    },
  ];

  const pocContracts: PurchaseContract[] = [
    {
      id: `ctr-poc-1-${config.id}`,
      code: 'CTR-POC-001',
      title: `${config.enterpriseName} 年度核心云协作与安全订阅合同`,
      supplierId: pocSuppliers[0].id,
      businessEventId: sampleEvent.id,
      legalEntityId: primaryLe.id,
      departmentId: primaryDept.id,
      projectId: primaryProj?.id,
      budgetId: primaryBudget.id,
      contractType: 'saas_subscription',
      paymentScheduleType: 'recurring',
      paymentScheduleLabel: '周期性年付订阅',
      totalAmount: 24000,
      paidAmount: 0,
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      ownerId: primaryEmp.id,
      status: 'active',
      milestones: [
        {
          id: `ms-poc-1-${config.id}`,
          stageName: '2026 年度订阅结算款',
          dueDate: '2026-12-15',
          amount: 24000,
          ratio: 100,
          status: 'scheduled',
        },
      ],
      createdAt: '2026-11-01',
    },
  ];

  const pocAp: AccountsPayable[] = [];

  const pocSaas: SaasSubscription[] = [
    {
      id: `saas-poc-1-${config.id}`,
      code: 'SAAS-POC-001',
      softwareName: '企业研发协同云套件',
      vendorName: pocSuppliers[0].name,
      supplierId: pocSuppliers[0].id,
      contractId: pocContracts[0].id,
      contractCode: pocContracts[0].code,
      businessEventId: sampleEvent.id,
      categoryLabel: '研发效能与协同',
      ownerId: primaryEmp.id,
      departmentId: primaryDept.id,
      legalEntityId: primaryLe.id,
      projectId: primaryProj?.id,
      budgetId: primaryBudget.id,
      billingCycle: 'annual',
      billingCycleLabel: '按年订阅（12 期摊销）',
      seatCount: 25,
      activeSeatCount: 21,
      usageRatePct: 84,
      inactiveDaysAvg: 6,
      amount: 24000,
      monthlyAmortizationAmount: 2000,
      startDate: '2026-01-01',
      endDate: '2026-12-20',
      autoRenew: true,
      status: 'renewal_due',
      paymentMode: 'corporate_card',
      paymentInstrumentId: pocPaymentInstruments[1].id,
      amortizationPeriods: 12,
      amortizedPeriodsCount: 11,
      prepaidBookedAmount: 24000,
      refundedAmount: 0,
      renewalHistory: [],
      seatAdjustments: [],
      amortizationVoucherIds: [],
      accountsPayableIds: [],
      createdAt: '2026-11-01',
    },
  ];

  // 预生成快照对象以保证一致性
  createPolicySnapshot(allPolicies, '2026-11-25', '2026-11-25 10:00');

  return {
    enterpriseName: config.enterpriseName,
    enterpriseGovernanceMode: config.governanceMode || 'agile_private',
    employeeUiMode: 'minimal',
    activeDemoScenarioId: null,
    activePocProfileId: config.id,
    pocApprovalConfig: config.approvalRules,
    currentRole: 'employee',
    currentUserId: primaryEmp.id,
    activePage: 'emp-requests',
    organizations,
    employees,
    projects,
    categories,
    businessEvents: [sampleEvent],
    expenseRequests: [],
    expenseItems: [],
    budgets: [...deptBudgets, ...projBudgets],
    budgetReservations: [],
    transactions: [],
    invoices: [],
    reimbursements: [],
    approvals: [],
    policies: allPolicies,
    accountingEntries: [],
    payments: [],
    archiveRecords: [],
    employeeAdvances: [
      {
        id: 'adv-poc-1',
        code: 'ADV-POC-001',
        employeeId: primaryEmp.id,
        departmentId: primaryEmp.departmentId,
        legalEntityId: primaryEmp.legalEntityId,
        type: 'travel_advance',
        typeLabel: '差旅备用金借款',
        purpose: `${config.enterpriseName} 员工差旅周转备用金（可用于报销核算冲销演示）`,
        amount: 2000,
        offsetAmount: 0,
        remainingAmount: 2000,
        requestedAt: '2026-11-20',
        dueDate: '2026-12-20',
        status: 'active',
        offsetHistory: [],
      },
    ],
    integrations: JSON.parse(JSON.stringify(INITIAL_INTEGRATIONS)),
    paymentInstruments: pocPaymentInstruments,
    suppliers: pocSuppliers,
    purchaseContracts: pocContracts,
    accountsPayable: pocAp,
    saasSubscriptions: pocSaas,
    ruleEscalations: [],
    auditLogs: [
      {
        id: `log-poc-${Date.now()}`,
        timestamp: '2026-11-25 10:00',
        actorId: 'emp-04',
        actorName: 'POC 配置向导',
        actorRole: 'admin',
        module: '客户 POC 配置',
        action: '激活定制企业环境',
        targetCode: config.id,
        detail: `已加载「${config.enterpriseName}」组织、预算、费用标准、企业支付工具、供应商与 SaaS 订阅台账，与默认演示环境完全隔离`,
      },
    ],
    notifications: [
      {
        id: `ntf-poc-${Date.now()}`,
        title: `POC 企业「${config.enterpriseName}」已激活`,
        description: `当前一线住宿标准 ¥${config.standards.tier1HotelLimit}/晚，大额升级线 ¥${config.standards.highAmountApprovalThreshold.toLocaleString()}，支持 4 类统一支出模式验证。`,
        targetPage: 'emp-requests',
        createdAt: '刚刚',
        read: false,
        severity: 'info',
      },
    ],
  };
}
