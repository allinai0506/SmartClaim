# DESIGN_SYSTEM.md — 云枢智费（EEMP）UI/UX 设计规范

> **状态**：已固化（唯一视觉事实来源 / Single Source of Truth）  
> **适用范围**：本系统所有现有页面优化与未来新增页面（员工极简端、专业工作台、财务端、管理者端、系统管理端）  
> **核心理念**：融合 **Scheme B（现代翠青 · 冷静财务）** 视觉语言与 **工具型工作台精细化纪律（Linear / Ramp 级克制工艺）**，让字体层级、空间比例、语义色彩与交互反馈承担全部体验，零装饰性冗余。

---

## 一、核心设计哲学（Design Principles）

1. **开屏即工作台（Workspace-First Immediacy）**
   - 本系统是高频企业费用工具，不是营销落地页。严禁在首屏放置 `100vh` 宣传横幅、营销口号或装饰性插画区，打开页面必须直接进入可执行的工作台与真实数据。
2. **纯白画布 + 浅石侧栏极性（Pure-White Canvas Polarity）**
   - 彻底摒弃“浅灰画布 + 浮白大圆角卡片 + 灰色断层缝”的旧模板。主工作区采用**纯白画布（`#FFFFFF`）**，左侧导航采用**温润浅石色（`#F7F9F9`）**，通过极简 1px 细线与留白建立自然边界。
3. **全场单一视觉主角（Single Hero Focus）**
   - 每个核心页面只允许存在**一个**带微浮阴影的主交互容器（如员工首页的智能报销输入区）；其余辅助信息、列表与进度全部退居纯白画布上的扁平瑞士网格，形成清晰的主次落差。
4. **内容驱动与渐进披露（Content-Led & Progressive Disclosure）**
   - 员工极简模式默认隐藏 ERP 专业术语墙（科目编码、分摊比例、冲销凭证等），仅在存在真实个人上下文（如未核销借款、已批事前申请）时按需浮现轻提示；复杂配置收纳在「更多设置」或「专业工作台」。
5. **去演示化真实感（Production-Grade Copy）**
   - 所有界面文案与快捷入口必须贴近真实办公场景（如「市内打车 / 办公耗材 / 差旅住宿」），**严禁**在正常业务界面暴露测试/脚本括号（如 `（正常）`、`（超标）`、`（暂无票）`）。

---

## 二、色彩与表面层级 Token（Color & Surface System）

所有核心色值定义在 `src/index.css` 的 `@theme` 区块中，新增组件严禁随意引入体系外色值。

### 1. 表面与背景（Surfaces）
| 用途 | Token / Tailwind | 色值 | 使用场景 |
| --- | --- | --- | --- |
| 主工作画布 | `--color-surface-canvas` / `bg-white` | `#FFFFFF` | 主内容区底色、列表区域、抽屉底色 |
| 侧边栏背景 | `--color-surface-sidebar` / `bg-[#F7F9F9]` | `#F7F9F9` | 桌面侧栏与移动端抽屉底色、列表行 Hover 背景 |
| 侧栏底部锚点 | `bg-[#F2F5F5]/65` | `#F2F5F5` | 侧栏底部用户信息与退出操作条 |
| 沉底功能带 | `bg-[#F8FAFA]` | `#F8FAFA` | 主输入区顶部上下文细条、底部沉底工具栏 |
| 细边框 / 分隔线 | `--color-border-hairline` / `border-slate-200/80` · `border-slate-100` | `#E5EBEB` / `#E2E8F0` / `#F1F5F9` | 区块通栏细线、双栏竖向分割、列表行分割 |

### 2. 品牌主色（Scheme B: Modern Emerald-Teal）
| 用途 | Token / Tailwind | 色值 | 使用场景 |
| --- | --- | --- | --- |
| 主行动色 | `--color-brand-primary` / `bg-teal-700` · `text-teal-700` | `#0F766E` | 页面唯一主 CTA 按钮、品牌徽标、关键操作链接、聚焦环 |
| 主色悬停 | `--color-brand-primary-hover` / `hover:bg-teal-800` | `#115E59` | 主 CTA 与链接 Hover 状态 |
| 品牌轻底 | `--color-brand-soft` / `bg-teal-50` | `#F0FDFA` | 选中态徽章、聚焦轻反馈背景 |
| 品牌轻边框 | `--color-brand-soft-border` / `border-teal-200` | `#99F6E4` | 品牌轻提示边框、按钮 Hover 描边 |

> **铁律**：全站严禁使用大面积 `bg-slate-900` / 纯黑块充当卡片底板、深色横幅或主 CTA 按钮（选中与主行动统一由 `#0F766E` 承担）。

### 3. 文字灰度层级（WCAG AA `>= 4.5:1`）
- **一级主文（标题 / 金额 / 核心正文）**：`text-slate-900` (`#0F172A`)
- **二级正文（描述 / 按钮文字）**：`text-slate-700` (`#334155`) / `text-slate-800` (`#1E293B`)
- **三级次文（摘要 / 辅助按钮 / 面包屑前段）**：`text-slate-500` (`#64748B`)
- **弱信息（日期 / 计数 / 占位符 / 分组标签）**：`text-slate-400` (`#94A3B8`)

### 4. 语义状态色（仅用于真实业务状态，严禁装饰性滥用）
- **通过 / 已完成 / 可报销**：Emerald (`bg-emerald-500` 状态点、`text-emerald-700` 状态文)
- **进行中 / 已关联 / 规则生效**：Teal (`bg-teal-600` 状态点、`text-teal-700` 状态文)
- **待处理 / 缺材料 / 超标预警**：Amber (`bg-amber-500` 状态点、`text-amber-700/90` 状态文)
- **驳回 / 拦截 / 风险阻断**：Rose (`bg-rose-500` 状态点、`text-rose-700` 状态文)
- **规则冲突转人工（Path E）**：Indigo (`bg-indigo-500` 状态点、`text-indigo-700` 状态文)

---

## 三、字体与三级字号体系（Typography Discipline）

### 1. 严格双字体上限
- 全站仅加载并使用 **2 款无衬线字体**：
  1. `Plus Jakarta Sans`（拉丁字符与数字）
  2. `Noto Sans SC`（简体中文）
- **严禁引入第 3 款等宽字体**（如 `IBM Plex Mono`、`JetBrains Mono`）。在 `src/index.css` 中 `--font-mono` 已对齐至同一无衬线字体族。

### 2. 数字对齐铁律（Tabular Numerals）
- 所有**金额（`¥5,890`）、日期（`2026-11-07`）、笔数、百分比、单据编号**必须添加 `tabular-nums`（`font-variant-numeric: tabular-nums`），确保列表与表格中的数字严格垂直对齐，同时保持与中文一致的温润视觉气质。

### 3. 严格三级正文尺规（3-Size Body Scale）
页面主工作区严格收敛在 **3 个字号档位**，依靠**字重（`font-semibold` / `font-medium` / `font-normal`）与色彩灰度**区分层级，严禁随意发明 `18px / 20px / 22px` 中间档：

| 档位 | 字号 | Tailwind | 适用元素 |
| --- | --- | --- | --- |
| **L1 标题 / 主输入** | `15px` | `text-[15px]` | 分栏主标题（`<h2>`）、智能输入区正文与 placeholder、侧边栏品牌 Wordmark（`font-bold tracking-tight`） |
| **L2 标准正文 / 金额** | `14px` | `text-sm` | 列表项主标题、核心金额数字、正文段落、表单主控件 |
| **L3 次级信息 / 控件** | `13px` | `text-[13px]` | 状态标签、列表摘要、日期、按钮文字、顶栏控件与面包屑、快捷场景行 |

- **首屏底线**：首屏（Above-the-fold）工作区内**严禁出现 `< 13px` 的微字**（如 `10.5px / 11px / 12px`），避免廉价堆叠感。
- **有限豁免**：
  - 侧边栏导航项 `13.5px`，分组标题与数字徽章 `12px`；
  - 财务/管理端高密度多列表格、抽屉辅助元数据在确有必要时，最多允许第 4 档紧凑字号（`12px` / `text-xs`）；
  - 详情抽屉总额、关键 KPI 汇总数字可按需要提升为独立大字号（`text-2xl` / `text-3xl` + `tabular-nums`）。
- **排版纪律**：禁止拉宽字距的 `ALL CAPS` 微标签；正文列表与连续段落保持统一字号，不拆分为超大 `.lead` 首段。

---

## 四、空间骨架与导航架构（Shell & Navigation）

### 1. 齐平 `52px` 单层顶栏
- 左侧边栏顶部品牌栏与右侧主内容顶栏**严格等高 `h-[52px]`**，底部分割线水平贯通，形成精致的几何对齐。
- 主顶栏采用 `sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-100`，保持单行紧凑：左面包屑（`13px`），右全局搜索、治理模式切换器、角色视角切换器、通知铃铛，全部控件强制 `whitespace-nowrap shrink-0`。

### 2. 品牌 Wordmark 视觉压舱
- 左侧顶栏由「`h-7 w-7 rounded-lg bg-teal-700` 品牌方块徽标 + `text-[15px] font-bold tracking-tight text-slate-900` 品牌名（云枢智费）+ `text-[12px] text-slate-500` 企业名」组成，视觉分量必须显著强于下方 `13.5px` 的导航菜单项。

### 3. 拒绝双层冗余头部（Linear-Style Clean Entry）
- 当顶部已有单层导航与面包屑时，**严禁**在主画布上方重复放置“你好，张明 · 发起报销”之类的独立大标题横条。
- 个性化问候语应自然融入核心交互组件内部（如员工首页的智能报销输入区 placeholder：`你好，张明，这次想报销什么费用？…`）。

### 4. 导航去重与侧栏层级
- 侧栏固定宽度 `w-64`（`256px`），选中态使用纯白轻浮卡片（`bg-white text-teal-800 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-inset ring-slate-200/75`）。
- 低频视图切换（如员工端「切换专业工作台 / 返回极简模式」）统一收纳在侧边栏底部用户信息条上方，严禁在顶栏和主页面重复放置。

### 5. 画布宽度与区块分割
- 聚焦型员工工作台容器最大宽度 `max-w-[1060px] mx-auto pt-3 pb-12`；财务/管理宽表页按需使用 `max-w-[1440px]`。
- 大模块之间使用纯白画布上的通栏细线（`<hr className="my-8 border-slate-200/75" />`）或留白分隔，禁止使用灰色间隙块。

---

## 五、核心组件规范（Canonical UI Patterns）

### 1. 主角交互容器（Hero Composer）
- **外框**：`rounded-2xl border border-slate-200/95 bg-white overflow-hidden`，配合克制双层环境阴影与聚焦态 Teal 边框：
  - 默认：`shadow-[0_2px_14px_-4px_rgba(15,23,42,0.07),0_1px_2px_rgba(15,23,42,0.04)]`
  - 聚焦：`focus-within:border-teal-600/75 focus-within:shadow-[0_6px_24px_-6px_rgba(15,118,110,0.14),0_1px_3px_rgba(15,23,42,0.05)]`
  - 拖拽文件：`border-teal-500 ring-2 ring-teal-500/20`
- **三段一体化结构**：
  1. **顶部前置上下文细条（按需浮现）**：`bg-[#F8FAFA] border-b border-slate-100 px-5 py-2.5 text-[13px]`，仅存在未核销借款、已批申请、部门预算余量时显示，无内容时不占位。
  2. **核心输入区**：纯白底、`px-5 pt-4 pb-3`、`text-[15px] leading-relaxed`，将个性化问候与示例融入 `placeholder`。
  3. **底部主次分层工具栏**：`bg-[#F8FAFA]/90 border-t border-slate-100 px-4 py-2.5`
     - 左侧高频第一动作（如「上传发票」）：纯白实体轻边框按钮（`bg-white border border-slate-200/90 text-slate-800`）；
     - 左侧低频辅助动作（如「导入消费 / 语音描述」）：无框轻文本按钮（`text-slate-500 hover:bg-slate-200/55 hover:text-slate-900`）；
     - 右侧次要出口（如「手动填单」）+ 全场唯一翠青主 CTA（`bg-teal-700 text-white hover:bg-teal-800`）。

### 2. 对称瑞士网格双栏列表（Symmetric Swiss-Grid Lists）
- 双栏采用 `grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-0 lg:divide-x lg:divide-slate-200/75`，左栏 `lg:pr-8`，右栏 `lg:pl-8`。
- **栏头同构**：`flex items-center justify-between pb-3 border-b border-slate-100`，左侧 `15px font-semibold` 栏标题 + `13px text-slate-400 tabular-nums` 计数，右侧状态文本或跳转链接。
- **列表行严格对齐骨架**：
  - 负边距悬停高光：`-mx-3 px-3 py-3.5 rounded-xl transition-colors hover:bg-[#F7F9F9]`，保证静止状态下文字与栏头完全左齐。
  - 左侧：`6px` 实心语义圆点（`mt-2 h-1.5 w-1.5 rounded-full`）+ 精简主标题（`text-sm font-medium text-slate-900 truncate`）+ 内联无框语义状态文（`text-[13px] font-medium`）；第二行 `13px text-slate-500 truncate` 摘要。
  - 右侧：右对齐金额（`text-sm font-semibold text-slate-900 tabular-nums`）与日期（`text-[13px] text-slate-400 tabular-nums`）双行堆叠 + `ChevronRight` 或轻量操作按钮（`rounded-md border border-slate-200/90 bg-white px-2.5 py-1 text-[13px]`）。

### 3. 详情抽屉与反馈弹窗（Drawers & Modals）
- 详情查阅默认采用右侧滑出抽屉（`fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[1px]`，内容壳 `w-full max-w-md bg-white shadow-2xl`），不破坏当前列表上下文。
- 严禁调用原生 `window.alert` / `window.confirm` / `window.prompt` / `window.open`，统一通过平台 Toast 与 Modal 交互。

---

## 六、动效、过渡与无障碍规范（Motion & Accessibility）

1. **禁止 `transition-all`**：所有动效必须声明显式属性——常规色彩/背景变化用 `transition-colors`，主角容器边框与阴影变化用 `transition-[border-color,box-shadow] duration-200`。
2. **统一缓动曲线**：交互控件全局统一 `cubic-bezier(0.22, 1, 0.36, 1)`、`180ms`（在 `src/index.css` 中固化），手感干脆克制、不拖泥带水。
3. **减弱动态偏好支持**：全局必须保留 `@media (prefers-reduced-motion: reduce)` 降级策略。
4. **键盘可达性**：所有交互按钮、链接、下拉框聚焦态统一 `outline: 2px solid #0f766e; outline-offset: 2px`；装饰性圆点与图标标注 `aria-hidden="true"`；纯图标按钮必须提供 `aria-label`。

---

## 七、绝对禁令清单（Anti-Slop Taboos）

| 禁止项 | 正确替代方案 |
| --- | --- |
| 灰底画布 + 多张浮白圆角卡片 + 灰色断层缝 | 纯白主画布 + 单一微浮主角容器 + 通栏细线 + 扁平瑞士网格 |
| 页面顶部重复双层标题（顶栏下方再放孤立大字问候条） | 单层 `52px` 顶栏 + 个性化问候融入核心输入区 placeholder |
| 无交互静态圆角胶囊标签堆砌（`rounded-full bg-xx-100`） | 无框语义状态文字 + `6px` 语义圆点 + `·` 分隔 |
| 卡片内嵌卡片（双重边框 / 双重阴影） | 单层 `1px` 细边框或纯白画布细线分隔 |
| 卡片左侧粗竖条（`border-l-4`）或无意义呼吸动画点（`animate-pulse`） | `6px` 静态语义圆点或轻质底边分割 |
| 列表项左侧堆放不同尺寸的彩色图标方块 | 统一 `6px` 语义状态点，保持视觉重心集中在标题与金额 |
| 引入第 3 款等宽字体（如 `IBM Plex Mono`）显示金额 | 统一 2 款无衬线字体 + `tabular-nums` |
| 首屏出现 `< 13px` 微小字号 | 首屏严格锁定 `15px / 14px / 13px` 三级阶梯 |
| 使用 `bg-slate-900` 大面积暗黑块充当主按钮或卡片底板 | 统一使用翠青主题色 `#0F766E`（`teal-700`）与纯白/浅石层级 |
| 在业务界面保留 `（正常）/（超标）/（暂无票）` 等演示括号 | 使用真实办公场景词（如「市内打车 / 办公耗材 / 差旅住宿」） |
| 使用 `transition-all` 或浏览器原生 `alert/confirm/open` | 显式 `transition-colors` / `transition-[border-color,box-shadow]` + 平台 Toast/Modal |

---

## 八、历史关键设计决策备忘（Design Decisions Log）

记录本规范形成过程中的关键取舍，确保未来迭代不走回头路：

1. **确立 Scheme B（翠青冷静财务）**：告别重暗色块，用 `#0F766E` 与中性石色传递专业、可信、冷静的企业财务质感。
2. **极性反转（灰底浮卡 → 纯白画布 + 浅石侧栏）**：消除“大块白卡之间出现莫名灰缝”以及“孤立文字漂浮在灰底上”的割裂感。
3. **头部去冗（Linear 模式 + 问候融合）**：去除顶栏下方的冗余二级标题行，将「你好，张明…」自然融入智能报销输入框 placeholder，首屏立即可输入。
4. **主角容器分层（Context Ribbon + Tiered Toolbar）**：把零散在外的借款/申请轻提示收敛为输入框顶部一体细条，底部工具栏按频率区分实体白按钮（上传发票）与无框轻按钮（导入/语音）。
5. **双栏完全同构（Swiss Grid Symmetry）**：统一「我的报销进度」与「我需要处理」的圆点尺寸、标题标签排布、金额日期右对齐双行堆叠，消除左右视觉权重失衡。
6. **字体与尺规收口（Precision Polish）**：移除第 3 字体 `IBM Plex Mono`，锁定 `Plus Jakarta Sans + Noto Sans SC` + `tabular-nums`，收口首屏三级字号 `15px / 14px / 13px`，对齐 `52px` 顶栏并补全显式过渡与减弱动态偏好。

---

## 九、上线前设计验收清单（Design QA Gate）

每次新增页面或重构 UI，交付前必须逐条核对：

- [ ] **画布极性**：主工作区为纯白 `#FFFFFF`，侧栏为 `#F7F9F9`，无多余灰底断层与 `bg-slate-900` 暗黑块。
- [ ] **单一主角**：首屏仅有一个视觉重心，无双层冗余页头、无卡片套卡片。
- [ ] **字体合规**：仅使用 `Plus Jakarta Sans` + `Noto Sans SC`，所有金额/日期/计数带 `tabular-nums`。
- [ ] **字号合规**：首屏严格遵守 `15px / 14px / 13px` 三级阶梯，无 `< 13px` 琐碎微字。
- [ ] **顶栏对齐**：侧栏顶栏与主顶栏等高 `52px`，所有顶栏按钮 `whitespace-nowrap shrink-0` 无折行。
- [ ] **去胶囊去噪音**：无静态圆角胶囊堆砌、无 `border-l-4` 粗竖条、无测试演示括号。
- [ ] **列表对称**：左右双栏或同类列表的行高、状态点、金额日期对齐方式完全一致。
- [ ] **显式动效**：无 `transition-all`，悬停与聚焦反馈克制流畅，兼容 `prefers-reduced-motion`。
- [ ] **对比度与无障碍**：文字对比度达标，键盘焦点清晰，零 `window.alert/confirm/open`。
- [ ] **构建校验**：`npm run lint`（`tsc --noEmit`）与 `npm run build` 均零错误通过。
