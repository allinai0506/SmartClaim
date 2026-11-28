# AGENTS.md — 项目上下文地图（Table of Contents）

> 本文件仅作为注入 AI 上下文的**导航目录**（严格控制在 ~100 行），绝不充当百科全书。
> 任何规则细节、验收命令与业务逻辑，请严格按下方指针直达对应事实来源（Source of Truth）。

## 1. 顶级规范与入口文档
- 产品定位、核心功能与技术栈 → [README.md](./README.md)
- 强制红线、前后端禁忌、财务守恒铁律与安全要求 → [RULES.md](./RULES.md)
- UI/UX 视觉与交互设计规范（唯一设计事实来源） → [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)
- 执行入口、命令清单、验收清单与环境坑点 → [CLAUDE.md](./CLAUDE.md)

## 2. 工程与运行时配置
- 脚本命令与依赖清单 → [package.json](./package.json)
- 构建配置、端口、HMR 开关与静态资源插件 → [vite.config.ts](./vite.config.ts)
- TypeScript 编译与路径别名配置 → [tsconfig.json](./tsconfig.json)
- HTML 标题、元数据与挂载点 → [index.html](./index.html)
- 平台元信息声明 → [metadata.json](./metadata.json)
- 环境变量模板（仅键名，严禁密钥） → [.env.example](./.env.example)
- 独立 Express 服务端与 Gemini 多模态代理 → [server.ts](./server.ts)、[server/geminiClient.ts](./server/geminiClient.ts)、[server/aiRoutes.ts](./server/aiRoutes.ts)

## 3. 应用骨架与共享组件
- React 启动入口 → [src/main.tsx](./src/main.tsx)
- 路由分发、登录门禁与全链路追溯弹窗 → [src/App.tsx](./src/App.tsx)
- Tailwind v4 全局样式与字体 Token → [src/index.css](./src/index.css)
- 应用壳、角色切换、员工极简/专业切换与顶栏治理模式切换 → [src/components/layout/AppShell.tsx](./src/components/layout/AppShell.tsx)
- 通用 UI 组件与金额格式化工具 → [src/components/ui/CommonUI.tsx](./src/components/ui/CommonUI.tsx)
- 预算进度条与部门预算可视化图表 →
  - [src/components/ui/BudgetProgressBar.tsx](./src/components/ui/BudgetProgressBar.tsx)
  - [src/components/charts/DepartmentBudgetUtilization.tsx](./src/components/charts/DepartmentBudgetUtilization.tsx)

## 4. 领域模型与单一状态源
- 全量业务实体、治理模式枚举与 `PlatformState` 契约 → [src/types/domain.ts](./src/types/domain.ts)
- 全局状态树、localStorage 迁移、RBAC 与全部写操作 → [src/store/PlatformContext.tsx](./src/store/PlatformContext.tsx)

## 5. 核心业务引擎（确定性逻辑 / 纯函数）
- 规则引擎、7 级冲突裁决、差旅标准与版本快照 → [src/engines/ruleEngine.ts](./src/engines/ruleEngine.ts)
- 员工 3 步引导解析、渐进披露校验、5 路径解释与 AI 制度问答 → [src/engines/employeeClaimEngine.ts](./src/engines/employeeClaimEngine.ts)
- 审批路径动态计算引擎 → [src/engines/workflowEngine.ts](./src/engines/workflowEngine.ts)
- AI 费用助手、模拟 OCR 与制度草稿解析 → [src/engines/aiEngine.ts](./src/engines/aiEngine.ts)
- 前端双模式 AI 服务层（实时模型 + 本地规则兜底） → [src/services/aiClient.ts](./src/services/aiClient.ts)

## 6. 治理模式、POC 模板与种子数据
- 中国三类企业治理模式（民企敏捷 / 国企强控 / 外企合规） → [src/data/governanceModes.ts](./src/data/governanceModes.ts)
- 客户 POC 三套行业模板与隔离状态构造器 → [src/data/pocTemplates.ts](./src/data/pocTemplates.ts)
- 客户演示中心 A~F 隔离剧本 → [src/data/demoScenarios.ts](./src/data/demoScenarios.ts)
- 组织/员工/项目/预算/类别/制度主数据 → [src/data/masterData.ts](./src/data/masterData.ts)
- 业务交易、V1.1 垫付/集成、V1.2 企业卡/AP/SaaS 数据 →
  - [src/data/transactionalData.ts](./src/data/transactionalData.ts)
  - [src/data/v11Data.ts](./src/data/v11Data.ts)
  - [src/data/v12Data.ts](./src/data/v12Data.ts)

## 7. 页面模块索引（按角色视角）
### 员工端（默认极简模式，支持一键切换 V1.2 专业工作台）
- 极简首页与按需浮现个人轻提示 → [src/pages/employee/EmployeeMinimalHome.tsx](./src/pages/employee/EmployeeMinimalHome.tsx)
- 3 步引导报销与渐进披露「更多设置」 → [src/pages/employee/GuidedClaimPage.tsx](./src/pages/employee/GuidedClaimPage.tsx)
- 我的费用、我的消息与 AI 制度问答 → [src/pages/employee/EmployeeExpensesAndMessages.tsx](./src/pages/employee/EmployeeExpensesAndMessages.tsx)
- 专业工作台（事件/申请/消费/台账/借款/AI 助手） →
  - [src/pages/employee/EmployeeHomeAndEvents.tsx](./src/pages/employee/EmployeeHomeAndEvents.tsx)
  - [src/pages/employee/ExpenseRequestsAndConsumption.tsx](./src/pages/employee/ExpenseRequestsAndConsumption.tsx)
  - [src/pages/employee/MyReimbursementsPage.tsx](./src/pages/employee/MyReimbursementsPage.tsx)
  - [src/pages/employee/EmployeeAdvancesPage.tsx](./src/pages/employee/EmployeeAdvancesPage.tsx)
  - [src/pages/employee/AIExpenseAssistantPage.tsx](./src/pages/employee/AIExpenseAssistantPage.tsx)

### 财务端
- 异常优先智能审核 → [src/pages/finance/FinanceAuditPage.tsx](./src/pages/finance/FinanceAuditPage.tsx)
- 费用规则中心（模板 / AI 草稿 / 影响分析） → [src/pages/finance/RulesCenterPage.tsx](./src/pages/finance/RulesCenterPage.tsx)
- 预算管理、统一总账核算与付款档案 → [src/pages/finance/BudgetAndSettlementPages.tsx](./src/pages/finance/BudgetAndSettlementPages.tsx)
- 电子凭证中心（数电票 / 查重 / 拆票） → [src/pages/finance/EVoucherCenterPage.tsx](./src/pages/finance/EVoucherCenterPage.tsx)
- 企业卡直付、供应商应付（AP）与 SaaS 治理 →
  - [src/pages/finance/CorporateSpendPage.tsx](./src/pages/finance/CorporateSpendPage.tsx)
  - [src/pages/finance/SupplierAndApPage.tsx](./src/pages/finance/SupplierAndApPage.tsx)
  - [src/pages/finance/SaasSubscriptionPage.tsx](./src/pages/finance/SaasSubscriptionPage.tsx)

### 管理者、系统管理与鉴权
- 管理者经营分析、审批与项目费用 → [src/pages/manager/ManagerWorkspacePages.tsx](./src/pages/manager/ManagerWorkspacePages.tsx)
- 客户演示中心与 POC 配置向导 →
  - [src/pages/admin/DemoCenterPage.tsx](./src/pages/admin/DemoCenterPage.tsx)
  - [src/pages/admin/PocConfigWizardPage.tsx](./src/pages/admin/PocConfigWizardPage.tsx)
- 企业集成中心与组织/角色/审计管理 →
  - [src/pages/admin/IntegrationCenterPage.tsx](./src/pages/admin/IntegrationCenterPage.tsx)
  - [src/pages/admin/SystemAdminPages.tsx](./src/pages/admin/SystemAdminPages.tsx)
- 快捷角色登录页 → [src/pages/auth/LoginPage.tsx](./src/pages/auth/LoginPage.tsx)

## 8. 变更前必读指针
- 架构与安全红线 → 先读 [RULES.md](./RULES.md)（特别是前后端禁忌、财务守恒与安全要求）。
- 视觉与交互规范 → 凡涉及页面、样式或组件变更，先读 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)。
- 命令与防坑排查 → 先读 [CLAUDE.md](./CLAUDE.md)（特别是 `localStorage` 字段兼容与高频命名陷阱）。
