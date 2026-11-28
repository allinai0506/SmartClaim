# CLAUDE.md — 执行入口、命令与环境排坑指南

> 本文件面向在本仓库执行研发、调试与验收任务的工程师/AI Agent，提供最短执行路径、高频命令、交付验收清单与已知环境坑点。
> 完整目录地图见 [AGENTS.md](./AGENTS.md)，工程红线见 [RULES.md](./RULES.md)，UI/UX 视觉规范见 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)。

---

## 一、核心路径速查

| 关注点 | 路径 |
| --- | --- |
| 领域类型与状态契约 | `src/types/domain.ts` |
| 全局状态树与所有写操作 | `src/store/PlatformContext.tsx` |
| 确定性规则引擎与快照 | `src/engines/ruleEngine.ts` |
| 员工引导解析 / 5 路径判断 / AI 制度问答 | `src/engines/employeeClaimEngine.ts` |
| 企业治理模式配置（民企/国企/外企） | `src/data/governanceModes.ts` |
| POC 行业模板与状态生成器 | `src/data/pocTemplates.ts` |
| 演示场景 A~F 隔离构建器 | `src/data/demoScenarios.ts` |
| 布局壳、角色切换、双视图与治理模式切换 | `src/components/layout/AppShell.tsx` |
| 员工极简首页 / 引导报销 / 费用与问答 | `src/pages/employee/EmployeeMinimalHome.tsx` · `GuidedClaimPage.tsx` · `EmployeeExpensesAndMessages.tsx` |
| 财务审核 / 规则中心 / 核算与付款 | `src/pages/finance/FinanceAuditPage.tsx` · `RulesCenterPage.tsx` · `BudgetAndSettlementPages.tsx` |
| 客户 POC 配置向导 | `src/pages/admin/PocConfigWizardPage.tsx` |

---

## 二、常用命令

在项目根目录执行：

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务器（固定 3000 端口，0.0.0.0）
npm run dev

# 3. TypeScript 静态类型检查（核心 lint 命令，捕获缺失导入与类型错误）
npm run lint

# 4. 生产构建检查（Vite 打包 + 资源复制插件）
npm run build

# 5. 清理构建产物
npm run clean
```

### 引擎与财务不变量快速验证命令（TDD / 回归）

```bash
npx tsx -e "
import { createInitialState } from './src/store/PlatformContext';
import {
  parseEmployeeExpenseInput,
  evaluateGuidedEmployeeClaim,
  answerEmployeePolicyQuestion,
  GUIDED_DEMO_SCENARIOS,
  SAMPLE_VOUCHER_TEMPLATES,
} from './src/engines/employeeClaimEngine';

const s = createInitialState();
const emp = s.employees.find(e => e.id === 'emp-01')!;
for (const p of GUIDED_DEMO_SCENARIOS) {
  const d = parseEmployeeExpenseInput({
    rawInput: p.promptText,
    inputMethod: 'text',
    uploadedVouchers: p.attachSampleVoucher ? [p.attachSampleVoucher] : [],
    employee: emp,
    businessEvents: s.businessEvents,
    expenseRequests: s.expenseRequests,
    projects: s.projects,
    governanceMode: s.enterpriseGovernanceMode,
  });
  console.log(p.id, '->', evaluateGuidedEmployeeClaim(d, s, emp).outcome);
}
console.log('QA:', answerEmployeePolicyQuestion('北京住酒店850元能报吗？', s, emp).badgeLabel);
"
```

---

## 三、交付前强制验收清单（Verification Checklist）

每次完成代码修改并准备交付前，必须逐项确认：

- [ ] **类型检查通过**：`npm run lint`（`tsc --noEmit`）返回退出码 `0`，无任何 TS 错误。
- [ ] **构建检查通过**：`npm run build`（`vite build`）成功生成 `dist/`，无打包错误。
- [ ] **核心场景回归通过**：
  - [ ] V1.3 引导报销 5 路径（`A_PASS` / `B_MISSING_MATERIAL` / `C_OVER_STANDARD` / `D_NOT_ALLOWED` / `E_UNCOVERED_OR_CONFLICT`）及企业卡防误报销拦截正常。
  - [ ] V1.4 三类治理模式（`agile_private` / `strict_soe` / `global_mnc`）行为准确：国企无事前申请拦截且可转事后补单例外；外企缺项目/FCPA 拦截且补齐后放行；AI 制度问答透出当前模式且不编造金额。
  - [ ] 渐进披露财务守恒：一票拆多笔金额与税额守恒、多项目比例合计 `100%` 且金额守恒、借款冲销不超余额且不提前扣减 `employeeAdvances`。
- [ ] **状态持久化兼容**：若修改了 `PlatformState` 字段，确认 `createInitialState()`、`loadPersistedState()`（旧缓存兜底）与 `buildStateFromPocConfig()` 均已同步更新。
- [ ] **双视图与 RBAC 无回归**：员工极简模式 / 专业工作台可无缝切换且退出到极简模式时不会停留在隐藏页；财务/管理者/系统管理页面均可正常渲染。
- [ ] **设计规范验收通过**：涉及 UI 变更时，已逐条通过 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) 第九章「上线前设计验收清单」（纯白画布极性、双字体 + `tabular-nums`、首屏 `15/14/13px` 三级字号、`52px` 齐平顶栏、显式过渡、无 Anti-Slop 反模式）。

---

## 四、已知环境坑点与注意事项（Environment Pitfalls）

1. **HMR 与文件监听默认关闭**：
   - `vite.config.ts` 中通过 `DISABLE_HMR === 'true'` 禁用 HMR 与文件监听，以防止编辑时预览闪烁。
   - 控制台若出现 HMR WebSocket 报错属于预期现象，**切勿修改 `vite.config.ts` 中的 HMR 逻辑**。
2. **端口与 iFrame 约束**：
   - 开发服务必须运行在 `3000` 端口；应用在预览 iFrame 中运行，禁止使用 `window.alert` / `window.confirm` / `window.open`。
3. **静态资源复制插件不可移除**：
   - `vite.config.ts` 内置 `copy-unbundled-src-assets` 插件，负责在生产构建后复制 `src/assets` 至 `dist/src/assets`，严禁删除。
4. **LocalStorage 旧快照陷阱**：
   - 浏览器持久化键为 `eemp_v12_platform_state_v1`（位于 `src/store/PlatformContext.tsx`）。
   - 如果新增了 `PlatformState` 必填字段但忘记在 `loadPersistedState()` 中做缺省值补全，已访问过旧版本的浏览器会加载到缺字段状态并引发运行时异常。
5. **高频字段命名易错点（直接以 `domain.ts` 与 `governanceModes.ts` 为准）**：
   - `GovernanceModeProfile` 使用 `name`（不是 `label`），布尔开关为 `requirePreSpendRequestForTravel`、`showAvailableBudgetToEmployee`、`requireProjectOrCostCenter`、`requireMncComplianceDeclaration`。
   - `ExpenseRequest` 预估总额字段为 `totalEstimatedAmount`（不是 `estimatedAmount`）。
6. **借款冲销单点扣减机制**：
   - `submitGuidedEmployeeClaim` 仅在 `Reimbursement` 上保存员工勾选的 `advanceOffsetAmount` 与 `netPayableAmount`；真实扣减 `employeeAdvances` 发生在 `createAccountingVoucher`，且 `AccountingPage` 会优先以 `activeRbm.advanceOffsetAmount` 初始化制证冲销框，切勿在提交阶段二次扣减。
7. **超大单文件编辑策略**：
   - `src/store/PlatformContext.tsx` 超过 10,000 行，检索符号优先用 `grep -rn` 定位行号后再精准局部读取与修改，避免全量覆盖。
