import React, { useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CheckSquare,
  ChevronRight,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Film,
  FolderKanban,
  GitBranch,
  GitMerge,
  Home,
  Layers,
  ListChecks,
  LogOut,
  Menu,
  PieChart,
  Play,
  PlusCircle,
  Receipt,
  RotateCcw,
  Scale,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  Wand2,
  X,
} from 'lucide-react';
import { DEMO_SCENARIOS } from '../../data/demoScenarios';
import { GOVERNANCE_MODE_LIST, getGovernanceProfile } from '../../data/governanceModes';
import { usePlatform } from '../../store/PlatformContext';
import { EnterpriseGovernanceMode, NavSection, PageId, UserRole } from '../../types/domain';
import { formatCNY } from '../ui/CommonUI';

interface MenuItemDef {
  id: PageId;
  label: string;
  icon: React.FC<{ className?: string }>;
  badgeCount?: number;
}

interface MenuGroupDef {
  section: NavSection;
  title: string;
  roles: UserRole[];
  items: MenuItemDef[];
}

export const ROLE_OPTIONS: {
  role: UserRole;
  label: string;
  userName: string;
  title: string;
}[] = [
  { role: 'employee', label: '员工视角', userName: '张明', title: '大客户销售经理 · M1' },
  { role: 'manager', label: '管理者视角', userName: '陈志远', title: '华东销售总监 · M3' },
  { role: 'finance', label: '财务视角', userName: '林静', title: '费用审核经理 · M2' },
  { role: 'admin', label: '系统管理', userName: '周维', title: '财务数字化架构师' },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    state,
    switchRole,
    setActivePage,
    setEmployeeUiMode,
    setEnterpriseGovernanceMode,
    markNotificationRead,
    openTraceModal,
    resetDemoData,
    resetActiveScenario,
    logout,
  } = usePlatform();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  const pendingFinanceCount = state.reimbursements.filter(
    (r) => r.status === 'pending_finance' || r.status === 'pending_exception'
  ).length;
  const pendingApprovalCount = state.approvals.filter((a) => a.status === 'pending').length;
  const pendingAccountingCount = state.reimbursements.filter(
    (r) => r.status === 'approved_for_accounting'
  ).length;
  const pendingPaymentCount = state.payments.filter(
    (p) => p.status === 'pending' || p.status === 'processing'
  ).length;
  const empTodoCount =
    state.expenseItems.filter(
      (i) => i.employeeId === state.currentUserId && (i.needsSupplement || i.status === 'unmatched')
    ).length +
    state.reimbursements.filter(
      (r) => r.applicantId === state.currentUserId && (r.status === 'draft' || r.status === 'need_info')
    ).length;

  const openAdvancesCount = state.employeeAdvances.filter((a) => a.remainingAmount > 0).length;
  const pendingCardCount = state.transactions.filter(
    (t) =>
      (t.spendMode === 'corporate_card' || t.source === 'corporate_card') &&
      t.cardSettlementStatus !== 'archived'
  ).length;
  const unpaidApCount = state.accountsPayable.filter((a) => a.unpaidAmount > 0).length;
  const renewalSaasCount = state.saasSubscriptions.filter(
    (s) => s.status === 'renewal_due' || s.status === 'renewing'
  ).length;

  const employeeUnreadCount = state.notifications.filter(
    (n) => (!n.targetRole || n.targetRole === 'employee') && !n.read
  ).length;

  const menuGroups: MenuGroupDef[] = useMemo(
    () => [
      ...(state.currentRole === 'employee'
        ? state.employeeUiMode === 'pro'
          ? [
              {
                section: 'employee' as NavSection,
                title: '极简引导与问答',
                roles: ['employee'] as UserRole[],
                items: [
                  { id: 'emp-home' as PageId, label: '员工首页', icon: Home },
                  { id: 'emp-claim' as PageId, label: '我要报销', icon: PlusCircle },
                  { id: 'emp-expenses' as PageId, label: '我的费用', icon: Receipt },
                  {
                    id: 'emp-messages' as PageId,
                    label: '我的消息',
                    icon: Bell,
                    badgeCount: employeeUnreadCount,
                  },
                  { id: 'emp-policy-help' as PageId, label: 'AI 制度问答', icon: BookOpen },
                ],
              },
              {
                section: 'employee' as NavSection,
                title: '专业工作台（完整能力）',
                roles: ['employee'] as UserRole[],
                items: [
                  { id: 'emp-events' as PageId, label: '业务事件', icon: Briefcase },
                  { id: 'emp-requests' as PageId, label: '费用申请', icon: FileText },
                  { id: 'emp-transactions' as PageId, label: '我的消费', icon: CreditCard },
                  { id: 'emp-reimbursements' as PageId, label: '报销明细台账', icon: Receipt },
                  { id: 'emp-advances' as PageId, label: '垫付与备用金', icon: Wallet, badgeCount: openAdvancesCount },
                  { id: 'emp-todos' as PageId, label: '我的待办', icon: ListChecks, badgeCount: empTodoCount },
                  { id: 'emp-invoices' as PageId, label: '电子凭证中心', icon: FileCheck2 },
                  { id: 'emp-ai' as PageId, label: 'AI 费用助手', icon: Sparkles },
                ],
              },
            ]
          : [
              {
                section: 'employee' as NavSection,
                title: '我的报销',
                roles: ['employee'] as UserRole[],
                items: [
                  { id: 'emp-home' as PageId, label: '首页', icon: Home },
                  { id: 'emp-claim' as PageId, label: '我要报销', icon: PlusCircle },
                  { id: 'emp-expenses' as PageId, label: '我的费用', icon: Receipt },
                  {
                    id: 'emp-messages' as PageId,
                    label: '我的消息',
                    icon: Bell,
                    badgeCount: employeeUnreadCount,
                  },
                ],
              },
              {
                section: 'employee' as NavSection,
                title: '帮助与问答（可选）',
                roles: ['employee'] as UserRole[],
                items: [
                  { id: 'emp-policy-help' as PageId, label: 'AI 制度问答', icon: BookOpen },
                ],
              },
            ]
        : [
            {
              section: 'employee' as NavSection,
              title: 'A. 员工工作台',
              roles: ['manager', 'finance', 'admin'] as UserRole[],
              items: [
                { id: 'emp-home' as PageId, label: '员工极简首页', icon: Home },
                { id: 'emp-claim' as PageId, label: '我要报销（极简引导）', icon: PlusCircle },
                { id: 'emp-expenses' as PageId, label: '我的费用', icon: Receipt },
                { id: 'emp-messages' as PageId, label: '我的消息', icon: Bell, badgeCount: employeeUnreadCount },
                { id: 'emp-events' as PageId, label: '业务事件（专业视图）', icon: Briefcase },
                { id: 'emp-requests' as PageId, label: '费用申请', icon: FileText },
                { id: 'emp-transactions' as PageId, label: '我的消费', icon: CreditCard },
                { id: 'emp-reimbursements' as PageId, label: '报销明细台账', icon: Receipt },
                { id: 'emp-advances' as PageId, label: '垫付与备用金', icon: Wallet, badgeCount: openAdvancesCount },
                { id: 'emp-todos' as PageId, label: '我的待办', icon: ListChecks, badgeCount: empTodoCount },
                { id: 'emp-invoices' as PageId, label: '电子凭证中心', icon: FileCheck2 },
                { id: 'emp-ai' as PageId, label: 'AI 费用助手', icon: Sparkles },
              ],
            },
          ]),
      {
        section: 'finance',
        title: 'B. 财务管理中心',
        roles: ['finance', 'admin'],
        items: [
          { id: 'fin-workbench', label: '财务工作台', icon: BarChart3 },
          { id: 'fin-audit', label: '财务智能审核', icon: ShieldCheck, badgeCount: pendingFinanceCount },
          { id: 'fin-card-spend', label: '企业消费与支付工具', icon: CreditCard, badgeCount: pendingCardCount },
          { id: 'fin-suppliers-ap', label: '供应商与应付 (AP)', icon: Building2, badgeCount: unpaidApCount },
          { id: 'fin-saas-subs', label: 'SaaS 订阅治理', icon: Layers, badgeCount: renewalSaasCount },
          { id: 'fin-risk', label: '风险管理', icon: ShieldAlert },
          { id: 'fin-rules', label: '费用规则中心', icon: Sliders },
          { id: 'fin-budgets', label: '预算管理', icon: Wallet },
          { id: 'fin-standards', label: '费用标准管理', icon: Scale },
          { id: 'fin-categories', label: '费用类型管理', icon: Layers },
          { id: 'fin-accounting', label: '财务核算', icon: BookOpen, badgeCount: pendingAccountingCount },
          { id: 'fin-payments', label: '付款管理', icon: CreditCard, badgeCount: pendingPaymentCount },
          { id: 'fin-invoices', label: '电子凭证中心', icon: FileSpreadsheet },
          { id: 'fin-archives', label: '电子档案', icon: Archive },
          { id: 'fin-analytics', label: '财务分析', icon: PieChart },
        ],
      },
      {
        section: 'manager',
        title: 'C. 管理者工作台',
        roles: ['manager', 'admin'],
        items: [
          { id: 'mgr-overview', label: '经营分析中心', icon: BarChart3 },
          { id: 'mgr-dept-budget', label: '部门预算', icon: Wallet },
          { id: 'mgr-projects', label: '项目费用', icon: FolderKanban },
          { id: 'mgr-approvals', label: '审批管理', icon: CheckSquare, badgeCount: pendingApprovalCount },
          { id: 'mgr-trends', label: '费用趋势', icon: TrendingUp },
          { id: 'mgr-risk', label: '风险分析', icon: ShieldAlert },
        ],
      },
      {
        section: 'admin',
        title: 'D. 演示、POC 与系统管理',
        roles: ['admin'],
        items: [
          { id: 'promo-video', label: '品牌发布宣传片', icon: Film },
          { id: 'sys-demo-center', label: '客户演示中心', icon: Play },
          { id: 'sys-poc-config', label: '客户 POC 配置', icon: Wand2 },
          { id: 'sys-integrations', label: '企业集成中心', icon: Settings2 },
          { id: 'sys-orgs', label: '组织管理', icon: Building2 },
          { id: 'sys-employees', label: '员工管理', icon: Users },
          { id: 'sys-roles', label: '角色权限', icon: UserCheck },
          { id: 'sys-workflows', label: '审批流程', icon: GitMerge },
          { id: 'sys-audit-logs', label: '操作审计', icon: FileText },
        ],
      },
    ],
    [
      state.currentRole,
      state.employeeUiMode,
      employeeUnreadCount,
      openAdvancesCount,
      empTodoCount,
      pendingFinanceCount,
      pendingCardCount,
      unpaidApCount,
      renewalSaasCount,
      pendingAccountingCount,
      pendingPaymentCount,
      pendingApprovalCount,
    ]
  );

  // 根据角色排列可见菜单组，使当前角色的核心工作台永远排在最上方
  const visibleGroups = useMemo(() => {
    const allowed = menuGroups.filter((g) => g.roles.includes(state.currentRole));
    return [...allowed].sort((a, b) => {
      if (a.section === state.currentRole) return -1;
      if (b.section === state.currentRole) return 1;
      return 0;
    });
  }, [menuGroups, state.currentRole]);

  const activeBreadcrumb = useMemo(() => {
    if (state.activePage === 'promo-video') {
      return { group: '品牌发布', page: '品牌发布宣传片' };
    }
    for (const g of menuGroups) {
      const found = g.items.find((i) => i.id === state.activePage);
      if (found) return { group: g.title, page: found.label };
    }
    return { group: '工作台', page: '概览' };
  }, [menuGroups, state.activePage]);

  const roleNotifications = state.notifications.filter(
    (n) => !n.targetRole || n.targetRole === state.currentRole || state.currentRole === 'admin'
  );
  const unreadCount = roleNotifications.filter((n) => !n.read).length;

  // 全局搜索结果
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: {
      id: string;
      type: string;
      code: string;
      title: string;
      meta: string;
      onClick: () => void;
    }[] = [];

    state.businessEvents
      .filter((e) => e.title.toLowerCase().includes(q) || e.code.toLowerCase().includes(q) || (e.destinationCity || '').includes(q))
      .slice(0, 4)
      .forEach((e) =>
        results.push({
          id: e.id,
          type: '业务事件',
          code: e.code,
          title: e.title,
          meta: `${e.destinationCity || '本地'} · ${e.startDate}`,
          onClick: () => {
            openTraceModal(e.id);
            setSearchOpen(false);
          },
        })
      );

    state.reimbursements
      .filter((r) => r.title.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((r) =>
        results.push({
          id: r.id,
          type: '报销单',
          code: r.code,
          title: r.title,
          meta: `${formatCNY(r.totalAmount)} · ${r.status}`,
          onClick: () => {
            setActivePage(
              state.currentRole === 'finance'
                ? 'fin-audit'
                : state.currentRole === 'employee' && state.employeeUiMode === 'minimal'
                ? 'emp-expenses'
                : 'emp-reimbursements'
            );
            setSearchOpen(false);
          },
        })
      );

    state.policies
      .filter((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((p) =>
        results.push({
          id: p.id,
          type: '费用规则',
          code: p.code,
          title: p.name,
          meta: `${p.version} · ${p.status === 'active' ? '生效中' : '已停用'}`,
          onClick: () => {
            if (state.currentRole !== 'finance' && state.currentRole !== 'admin') {
              switchRole('finance', true);
            }
            setActivePage('fin-rules');
            setSearchOpen(false);
          },
        })
      );

    state.invoices
      .filter((i) => i.invoiceNumber.includes(q) || i.sellerName.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((i) =>
        results.push({
          id: i.id,
          type: '电子发票',
          code: i.invoiceNumber,
          title: i.sellerName,
          meta: `${formatCNY(i.totalAmount)} · ${i.issueDate}`,
          onClick: () => {
            setActivePage(
              state.currentRole === 'finance'
                ? 'fin-invoices'
                : state.currentRole === 'employee' && state.employeeUiMode === 'minimal'
                ? 'emp-expenses'
                : 'emp-invoices'
            );
            setSearchOpen(false);
          },
        })
      );

    state.accountsPayable
      .filter((a) => a.code.toLowerCase().includes(q) || a.title.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((a) =>
        results.push({
          id: a.id,
          type: '供应商应付',
          code: a.code,
          title: a.title,
          meta: `未付 ${formatCNY(a.unpaidAmount)} / 总额 ${formatCNY(a.totalAmount)}`,
          onClick: () => {
            if (state.currentRole !== 'finance' && state.currentRole !== 'admin') {
              switchRole('finance', true);
            }
            setActivePage('fin-suppliers-ap');
            setSearchOpen(false);
          },
        })
      );

    state.saasSubscriptions
      .filter((s) => s.softwareName.toLowerCase().includes(q) || s.code.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((s) =>
        results.push({
          id: s.id,
          type: 'SaaS订阅',
          code: s.code,
          title: s.softwareName,
          meta: `${formatCNY(s.amount)}/周期 · ${s.status}`,
          onClick: () => {
            if (state.currentRole !== 'finance' && state.currentRole !== 'admin') {
              switchRole('finance', true);
            }
            setActivePage('fin-saas-subs');
            setSearchOpen(false);
          },
        })
      );

    return results;
  }, [searchQuery, state, openTraceModal, setActivePage, switchRole]);

  const currentRoleMeta = ROLE_OPTIONS.find((r) => r.role === state.currentRole) || ROLE_OPTIONS[0];
  const currentUser = state.employees.find((e) => e.id === state.currentUserId);
  const activeScenario = state.activeDemoScenarioId
    ? DEMO_SCENARIOS.find((s) => s.id === state.activeDemoScenarioId) || null
    : null;

  const activeGovProfile = getGovernanceProfile(state.enterpriseGovernanceMode);

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#F7F9F9] border-r border-slate-200/80">
      <div className="h-[52px] px-4 flex items-center justify-between border-b border-slate-200/70 shrink-0">
        <button
          onClick={() => setActivePage(visibleGroups[0]?.items[0]?.id || 'emp-home')}
          className="flex items-center gap-2.5 text-left min-w-0 group"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-[13px] font-bold text-white shadow-xs transition-colors group-hover:bg-teal-800"
          >
            云
          </span>
          <div className="min-w-0 leading-tight">
            <div className="text-[15px] font-bold tracking-tight text-slate-900 whitespace-nowrap truncate">
              云枢智费
            </div>
            <div className="text-[12px] text-slate-500 truncate mt-0.5">{state.enterpriseName}</div>
          </div>
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
          aria-label="关闭侧边栏"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
        {visibleGroups.map((group) => (
          <div key={`${group.section}-${group.title}`}>
            <div className="px-3 mb-2 text-[12px] font-medium text-slate-400">
              {group.title}
            </div>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = state.activePage === item.id;
                return (
                  <li key={item.id}>
                    <button
                      onClick={() => {
                        setActivePage(item.id);
                        setMobileOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13.5px] transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-white text-teal-800 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-inset ring-slate-200/75'
                          : 'font-medium text-slate-600 hover:bg-slate-200/55 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-teal-700' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badgeCount !== undefined && item.badgeCount > 0 && (
                        <span
                          className={`tabular-nums text-[12px] px-1.5 py-0.5 rounded-md ${
                            isActive
                              ? 'bg-teal-50 text-teal-800 font-semibold'
                              : 'bg-slate-200/60 text-slate-600'
                          }`}
                        >
                          {item.badgeCount}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="px-3.5 pb-2.5 space-y-1 shrink-0">
        {state.currentRole !== 'admin' && (
          <button
            type="button"
            onClick={() => {
              setActivePage('promo-video');
              setMobileOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
              state.activePage === 'promo-video'
                ? 'bg-white text-teal-800 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-inset ring-slate-200/75'
                : 'text-slate-600 hover:bg-slate-200/55 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Film
                className={`w-3.5 h-3.5 shrink-0 ${
                  state.activePage === 'promo-video' ? 'text-teal-700' : 'text-teal-600'
                }`}
              />
              <span className="truncate">品牌发布宣传片</span>
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>
        )}
        {state.currentRole === 'employee' && (
          <button
            type="button"
            onClick={() =>
              setEmployeeUiMode(state.employeeUiMode === 'minimal' ? 'pro' : 'minimal')
            }
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200/55 hover:text-slate-900 transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              {state.employeeUiMode === 'minimal' ? (
                <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              )}
              <span className="truncate">
                {state.employeeUiMode === 'minimal' ? '切换专业工作台' : '返回极简模式'}
              </span>
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>
        )}
      </div>

      <div className="p-3 border-t border-slate-200/80 bg-[#F2F5F5]/65 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {currentUser?.name || currentRoleMeta.userName}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {currentUser ? `${currentUser.title} · ${currentUser.jobLevel}` : currentRoleMeta.title}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={resetDemoData}
              title="重置全部演示模拟数据"
              aria-label="重置全部演示模拟数据"
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-md transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={logout}
              title="退出登录"
              aria-label="退出登录"
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-white text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{SidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{SidebarContent}</div>
          <div className="flex-1 bg-slate-900/35 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 bg-white">
        {/* Top Bar (Linear-style compact 52px quiet header, >=13px legibility) */}
        <header className="sticky top-0 z-30 h-[52px] bg-white/95 backdrop-blur-xs border-b border-slate-100 px-5 lg:px-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
              aria-label="打开菜单"
            >
              <Menu className="w-4.5 h-4.5" />
            </button>
            <div className="flex items-center gap-1.5 text-[13px] text-slate-500 truncate">
              <span className="hidden sm:inline truncate">{activeBreadcrumb.group}</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 hidden sm:inline shrink-0" />
              <span className="font-medium text-slate-900 truncate">{activeBreadcrumb.page}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Global Search Trigger */}
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 text-[13px] text-slate-400 bg-transparent border border-slate-200/75 rounded-md hover:bg-slate-50 hover:text-slate-600 hover:border-slate-300/80 transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden xl:inline">搜索单号、发票、规则...</span>
            </button>

            {/* Enterprise Governance Mode Quick Switcher (民企敏捷 / 国企强控 / 外企合规) */}
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100/70 hover:bg-slate-100 border border-transparent hover:border-slate-200/80 rounded-md shrink-0 transition-colors"
              title={`当前企业治理模式：${activeGovProfile.name} — ${activeGovProfile.tagline}`}
            >
              <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                value={state.enterpriseGovernanceMode}
                onChange={(e) =>
                  setEnterpriseGovernanceMode(e.target.value as EnterpriseGovernanceMode)
                }
                aria-label="切换企业治理模式"
                className="bg-transparent text-[13px] font-medium text-slate-700 outline-none cursor-pointer whitespace-nowrap"
              >
                {GOVERNANCE_MODE_LIST.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <span className="hidden sm:block h-3.5 w-px bg-slate-200/80 mx-0.5" aria-hidden="true" />

            {/* Role Switcher Segmented Bar */}
            <div className="hidden sm:flex items-center p-0.5 bg-slate-100/80 rounded-md border border-slate-200/60 shrink-0">
              {ROLE_OPTIONS.map((opt) => {
                const active = state.currentRole === opt.role;
                return (
                  <button
                    key={opt.role}
                    onClick={() => switchRole(opt.role)}
                    className={`px-2.5 py-1 text-[13px] rounded-[5px] transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-slate-900 font-medium shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Mobile compact role select */}
            <select
              value={state.currentRole}
              onChange={(e) => switchRole(e.target.value as UserRole)}
              aria-label="切换角色视角"
              className="sm:hidden text-xs border border-slate-200 rounded-md px-2 py-1.5 bg-white text-slate-800"
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.role} value={opt.role}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                aria-label="系统通知"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 flex items-center justify-center text-[10px] font-mono font-semibold bg-rose-600 text-white rounded-full">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-lg shadow-xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">
                        业务提醒与待办通知 ({unreadCount} 未读)
                      </span>
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-slate-400 hover:text-slate-700"
                      >
                        关闭
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {roleNotifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => {
                            markNotificationRead(n.id);
                            if (n.targetRole && n.targetRole !== state.currentRole) {
                              switchRole(n.targetRole, true);
                            }
                            setActivePage(n.targetPage);
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                            !n.read ? 'bg-blue-50/30' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs font-semibold ${
                                n.severity === 'urgent'
                                  ? 'text-rose-700'
                                  : n.severity === 'warning'
                                  ? 'text-amber-700'
                                  : 'text-slate-900'
                              }`}
                            >
                              {n.title}
                            </span>
                            <span className="text-[11px] text-slate-400 shrink-0">{n.createdAt}</span>
                          </div>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.description}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* 客户演示场景 / POC 激活时的单行紧凑上下文提示条 */}
        {(activeScenario || state.activePocProfileId) && (
          <div className="bg-teal-50/90 border-b border-teal-200/80 text-teal-950 px-5 lg:px-7 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {activeScenario ? (
                <>
                  <span className="font-mono font-semibold text-teal-800 shrink-0">
                    {activeScenario.code}
                  </span>
                  <span className="font-semibold text-slate-900 truncate">{activeScenario.title}</span>
                  <span className="text-teal-300 hidden md:inline">·</span>
                  <span className="text-teal-900/80 truncate hidden md:inline">
                    {activeScenario.focusSummary(state)}
                  </span>
                  <span className="font-mono font-semibold text-teal-700 shrink-0 tabular-nums">
                    ({activeScenario.steps.filter((st) => st.isDone(state)).length}/{activeScenario.steps.length})
                  </span>
                </>
              ) : (
                <>
                  <span className="font-semibold text-teal-800 shrink-0">POC 定制环境</span>
                  <span className="truncate text-teal-900/80">{state.enterpriseName}（所有组织、规则、预算实时生效）</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeScenario && (
                <>
                  <button
                    type="button"
                    onClick={() => openTraceModal(activeScenario.focusEventId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-teal-200 hover:border-teal-300 hover:bg-teal-50 text-teal-800 font-medium whitespace-nowrap transition-colors"
                  >
                    <GitBranch className="w-3 h-3" />
                    <span>全链路追溯</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetActiveScenario}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium whitespace-nowrap transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>重置场景</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  switchRole('admin', true);
                  setActivePage(activeScenario ? 'sys-demo-center' : 'sys-poc-config');
                }}
                className="px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-medium whitespace-nowrap shadow-xs transition-colors"
              >
                {activeScenario ? '返回演示中心' : '返回 POC 配置'}
              </button>
            </div>
          </div>
        )}

        {/* Page Viewport */}
        <main className="flex-1 p-5 lg:p-7 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-start justify-center pt-20 px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="输入单号、城市（如北京）、发票号（如40192837）或规则名称..."
                className="flex-1 text-sm outline-none text-slate-900 placeholder:text-slate-400"
              />
              <button
                onClick={() => setSearchOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-700 px-1.5 py-0.5"
              >
                ESC
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
              {searchQuery.trim() === '' ? (
                <div className="p-5 text-xs text-slate-500 space-y-2">
                  <div className="font-medium text-slate-700">快速检索示例：</div>
                  <div className="flex flex-wrap gap-2">
                    {['北京', '40192837', 'RBM-202611-002', '住宿标准', '峰会'].map((kw) => (
                      <button
                        key={kw}
                        onClick={() => setSearchQuery(kw)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs"
                      >
                        {kw}
                      </button>
                    ))}
                  </div>
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  未找到与“{searchQuery}”匹配的业务对象
                </div>
              ) : (
                searchResults.map((res) => (
                  <button
                    key={`${res.type}-${res.id}`}
                    onClick={res.onClick}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-medium text-teal-700">{res.type}</span>
                        <span>·</span>
                        <span className="font-mono">{res.code}</span>
                      </div>
                      <div className="text-sm font-medium text-slate-900 truncate mt-0.5">
                        {res.title}
                      </div>
                    </div>
                    <div className="text-xs text-slate-500 shrink-0 font-mono tabular-nums">
                      {res.meta}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
