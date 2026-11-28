import { EnterpriseGovernanceMode } from '../types/domain';

export interface GovernanceModeProfile {
  id: EnterpriseGovernanceMode;
  shortLabel: string;
  name: string;
  archetypeLabel: string;
  tagline: string;
  description: string;
  requirePreSpendRequestForTravel: boolean;
  showAvailableBudgetToEmployee: boolean;
  requireProjectOrCostCenter: boolean;
  requireMncComplianceDeclaration: boolean;
  autoExpandAdvanceOffset: boolean;
  autoExpandMoreSettings: boolean;
  employeePolicyHint: string;
  highlights: string[];
}

export const GOVERNANCE_MODE_PROFILES: Record<EnterpriseGovernanceMode, GovernanceModeProfile> = {
  agile_private: {
    id: 'agile_private',
    shortLabel: '民企敏捷',
    name: '民营企业 · 敏捷高效模式',
    archetypeLabel: '民企敏捷',
    tagline: '极简直报优先，低风险单据快速直通财务',
    description:
      '面向效率优先的民营与成长型企业：默认隐藏事前申请、项目分摊与拆票等高级选项，普通合规报销 3 步提交直通财务审核，按需展开专业能力。',
    requirePreSpendRequestForTravel: false,
    showAvailableBudgetToEmployee: false,
    requireProjectOrCostCenter: false,
    requireMncComplianceDeclaration: false,
    autoExpandAdvanceOffset: false,
    autoExpandMoreSettings: false,
    employeePolicyHint:
      '当前为「民企敏捷模式」：小额日常及合规差旅无需强制事前申请，核验发票与标准通过后直通财务快捷审核。',
    highlights: [
      '极简报销默认折叠高级设置，0 培训 30 秒首报',
      '事前申请、项目分摊、一票拆多笔按需展开或语音唤醒',
      '低风险合规单据免层层签字，直通财务审核打款',
    ],
  },
  strict_soe: {
    id: 'strict_soe',
    shortLabel: '国企强控',
    name: '国企/央企 · 预算强控模式',
    archetypeLabel: '国企强控',
    tagline: '先批后花、预算透明、优先冲销备用金',
    description:
      '面向强调预算刚性与合规留痕的国有及大型集团企业：员工首页与报销页显式展示部门可用预算余量，差旅/招待/大额费用自动展开并校验事前申请关联，优先提示冲销个人借款。',
    requirePreSpendRequestForTravel: true,
    showAvailableBudgetToEmployee: true,
    requireProjectOrCostCenter: false,
    requireMncComplianceDeclaration: false,
    autoExpandAdvanceOffset: true,
    autoExpandMoreSettings: true,
    employeePolicyHint:
      '当前为「国企强控模式」：差旅住宿、机票、商务招待及 500 元以上支出要求关联已审批事前申请（未提前申请须说明事后补单原因走例外审批），并同步核验部门可用预算与未核销借款。',
    highlights: [
      '首页与报销页显式透明展示部门可用预算余额',
      '差旅/招待及 500 元以上费用强制校验事前申请关联',
      '存在未核销备用金借款时自动展开并建议一键冲销',
    ],
  },
  global_mnc: {
    id: 'global_mnc',
    shortLabel: '外企合规',
    name: '外资企业 · 全球合规模式',
    archetypeLabel: '外企合规',
    tagline: '项目/WBS 强制归集 + FCPA 商务招待合规声明',
    description:
      '面向强调精细化成本核算与全球内控审计的外资/跨国企业：报销时自动展开核算项目/WBS 归集与多项目比例分摊，商务招待类支出强制补充外部机构/职务与反商业贿赂(FCPA)合规确认。',
    requirePreSpendRequestForTravel: false,
    showAvailableBudgetToEmployee: false,
    requireProjectOrCostCenter: true,
    requireMncComplianceDeclaration: true,
    autoExpandAdvanceOffset: false,
    autoExpandMoreSettings: true,
    employeePolicyHint:
      '当前为「外企全球合规模式」：每笔费用需明确归属核算项目/WBS 或启用多项目比例分摊；涉及外部客户招待时须登记外部单位/职务并勾选反商业贿赂（FCPA）合规声明。',
    highlights: [
      '报销自动展开核算项目 / WBS 维度，一键多项目比例分摊',
      '客户招待附加外部宾客单位与 FCPA 反商业贿赂合规声明',
      '全链路保留提交时制度版本快照与审计追溯记录',
    ],
  },
};

export const GOVERNANCE_MODE_LIST: GovernanceModeProfile[] = [
  GOVERNANCE_MODE_PROFILES.agile_private,
  GOVERNANCE_MODE_PROFILES.strict_soe,
  GOVERNANCE_MODE_PROFILES.global_mnc,
];

export function getGovernanceProfile(mode?: EnterpriseGovernanceMode): GovernanceModeProfile {
  return GOVERNANCE_MODE_PROFILES[mode || 'agile_private'] || GOVERNANCE_MODE_PROFILES.agile_private;
}
