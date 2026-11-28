# RULES.md — 强制工程红线与标准作业流程

> 本文件定义本仓库所有开发与变更必须严格遵守的**强制红线**。任何功能新增、体验重构或 Bug 修复均不得突破以下约束。

---

## 一、前端开发禁忌（Frontend Taboos）

1. **禁止使用浏览器阻塞弹窗**：严禁调用 `window.alert`、`window.confirm`、`window.prompt`、`window.open`（AI Studio 预览运行在 iFrame 中，统一使用平台内 Toast 或 Modal）。
2. **禁止内联样式与独立 CSS 文件**：统一使用 Tailwind CSS v4（`src/index.css` 中 `@import "tailwindcss";`），禁止新增零散 `.css` 文件或滥用 `style={{ ... }}`。
3. **强制遵守设计规范与反模式禁令（详见 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)）**：
   - 所有新增页面与 UI 调整必须严格遵循 `DESIGN_SYSTEM.md`（纯白主画布 `#FFFFFF` + 浅石侧栏 `#F7F9F9` + 翠青主色 `#0F766E`，严禁大面积 `bg-slate-900` 暗黑块与“灰底 + 浮白卡片 + 灰缝”模板）。
   - 禁止在列表/卡片中堆砌无交互的静态圆角胶囊标签（优先用 `6px` 语义状态圆点 + 无框语义文字 + `·` 分隔）；禁止“卡片内嵌卡片”双重边框/阴影；禁止 `border-l-4` 粗竖条与无意义 `animate-pulse` 呼吸点。
   - 全站严格限定 2 款无衬线字体（`Plus Jakarta Sans` + `Noto Sans SC`），严禁引入第 3 款等宽字体；所有金额、编号、百分比与日期必须使用 `tabular-nums` 对齐；首屏严格遵守 `15px / 14px / 13px` 三级字号且禁止 `< 13px` 微字。
   - 严禁使用 `transition-all`（统一显式 `transition-colors` 或 `transition-[border-color,box-shadow]`）；顶栏与侧栏顶栏等高 `52px`，顶栏按钮与切换器必须 `whitespace-nowrap shrink-0`。
4. **禁止在员工极简首页暴露 ERP 术语墙**：极简首页只聚焦「我要报销 / 按需轻提示 / 我需要处理 / 我的报销进度」，不得堆放财务 KPI 看板或强制新员工理解科目编码；复杂功能统一通过「更多设置」渐进披露或「专业工作台」承载。
5. **禁止前端绕过规则引擎与编造企业制度**：
   - AI 制度问答与 3 步引导报销必须 100% 调用 `src/engines/employeeClaimEngine.ts` 与 `src/engines/ruleEngine.ts`。
   - 严禁硬编码或由 AI 凭空编造报销限额；所有标准与依据必须实时来自 `state.policies`（含制度名称、编号、版本号与生效日）。
   - 遇到制度未覆盖或规则冲突（Path E），必须诚实声明并转交财务规则负责人，严禁系统自行猜测“可报”或“不可报”。
6. **禁止 React Key 冲突**：动态列表必须使用业务唯一 ID 或复合键，严禁使用重复值或不稳定随机数作为 `key`。

---

## 二、后端、状态与财务守恒禁忌（Backend & State Taboos）

1. **单一状态写入入口**：所有业务写操作必须收敛在 `src/store/PlatformContext.tsx`，严禁在页面组件内直接原地修改（mutate）`state` 对象或数组。
2. **严禁修改服务器与构建底线**：
   - 开发端口固定 `3000`，主机 `0.0.0.0`。
   - 若未来扩展全栈后端，必须采用独立 `server.ts` 承载 Express 并挂载 `vite.middlewares`，**严禁**将 Express 挂载到 `vite.config.ts` 中。
   - 严禁删除 `vite.config.ts` 中的 `DISABLE_HMR` 判断与 `copy-unbundled-src-assets` 插件。
3. **禁止状态持久化断层**：每当 `PlatformState` 新增必填字段，必须同步补齐 `createInitialState()`、`loadPersistedState()`（向后兼容旧浏览器缓存）与 `buildStateFromPocConfig()`。
4. **财务守恒铁律（零容忍）**：
   - **禁止重复扣减员工借款**：借款余额仅在财务核算制证（`createAccountingVoucher`）时真实扣减，撤回时由 `withdrawReimbursement` 恢复；员工报销提交（`submitGuidedEmployeeClaim`）只记录 `advanceOffsetAmount` 与 `netPayableAmount = totalAmount - advanceOffsetAmount`，绝不可提前扣减 `employeeAdvances`。
   - **一票拆多笔精确守恒**：拆分后的明细金额之和必须严格等于票面总额、分摊税额之和必须严格等于票面税额（末位分差吸收在首项）。
   - **多项目分摊精确守恒**：分摊比例之和必须严格等于 `100%`，分摊金额之和必须严格等于明细金额（末位分差吸收在首项）。
   - **跨模式全局发票防重**：`findGlobalDuplicateInvoice` 必须覆盖个人报销、企业卡、供应商 AP、SaaS 四类支出，禁止同票号重复入账。
   - **企业卡严禁个人报销打款**：`spendMode === 'corporate_card'` 或公司账户支付的消费，绝对禁止进入个人垫付打款流程。
   - **总账借贷绝对平衡**：每一张核算凭证的借方合计必须严格等于贷方合计。
   - **规则版本快照不可变**：已提交单据永久冻结提交时的 `policySnapshot`，后续制度修改或 AI 解析导入必须先落入 `draft` 草稿态，经财务人工确认发布后仅影响新单据。

---

## 三、安全红线（Security Requirements）

1. **零凭据硬编码**：严禁在源码、示例数据或提交记录中硬编码任何真实 API Key、数据库密码、OAuth Secret 或私人 Token。环境变量仅在 `.env.example` 中声明键名，浏览器端可用变量必须以 `VITE_` 前缀严格限定且仅限公开配置。
2. **服务端代理敏感密钥**：任何涉及私有密钥的外部模型或第三方接口调用必须通过服务端 `/api/*` 代理执行，严禁在前端 UI 中设计“用户输入 API Key”的表单。
3. **输入校验与防越界**：所有用户输入（金额、拆票金额、分摊比例、冲销金额、导入 JSON、文本描述）在写入状态前必须做类型、上下界、非负与结构完整性校验（防止 `NaN`、负数或非法 JSON 污染状态树）。
4. **防 XSS 与不安全注入**：严禁使用 `dangerouslySetInnerHTML`、`eval`、`new Function` 或拼接未转义的 HTML/URL；全部内容通过 React 安全数据绑定渲染。
5. **角色访问控制（RBAC）与全链路审计**：
   - 关键财务/审批/治理操作必须经过角色校验（`requireRole`）与菜单级隔离，防止越权执行。
   - 所有登录/退出、规则变更、企业治理模式切换、报销提交、例外审批、核算与付款操作，必须通过 `appendAudit` 写入不可篡改的操作审计日志。
6. **模拟边界透明声明**：本地模拟验真引擎与模拟集成通道必须在界面显式声明为沙箱模拟，严禁伪造或误导用户认为已直连真实税务总局或真实银行资金通道。
