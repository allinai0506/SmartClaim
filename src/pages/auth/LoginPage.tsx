import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Film, Lock, User } from 'lucide-react';
import { usePlatform } from '../../store/PlatformContext';
import { UserRole } from '../../types/domain';
import { LaunchVideoStudioPage } from '../admin/LaunchVideoStudioPage';

interface QuickAccountItem {
  role: UserRole;
  roleLabel: string;
  name: string;
  title: string;
  account: string;
}

const ROLE_SPECS: { role: UserRole; roleLabel: string; fallbackName: string; fallbackTitle: string }[] = [
  { role: 'employee', roleLabel: '员工视角', fallbackName: '张明', fallbackTitle: '大客户销售经理' },
  { role: 'manager', roleLabel: '管理者视角', fallbackName: '陈志远', fallbackTitle: '华东销售总监' },
  { role: 'finance', roleLabel: '财务视角', fallbackName: '林静', fallbackTitle: '费用审核与税务经理' },
  { role: 'admin', roleLabel: '系统管理', fallbackName: '周维', fallbackTitle: '财务数字化架构师' },
];

export const LoginPage: React.FC = () => {
  const { state, login, loginAsRole } = usePlatform();
  const quickAccounts: QuickAccountItem[] = ROLE_SPECS.map((spec) => {
    const emp = state.employees.find((e) => e.role === spec.role);
    return {
      role: spec.role,
      roleLabel: spec.roleLabel,
      name: emp?.name || spec.fallbackName,
      title: emp?.title || spec.fallbackTitle,
      account: emp?.email || '',
    };
  });

  const defaultAccount =
    state.employees.find((e) => e.role === 'finance')?.email ||
    state.employees[0]?.email ||
    'linjing@yunshu-tech.cn';

  const [account, setAccount] = useState(defaultAccount);
  const [password, setPassword] = useState('123456');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showLaunchFilm, setShowLaunchFilm] = useState(false);

  if (showLaunchFilm) {
    return (
      <LaunchVideoStudioPage
        standalone
        onBackToLogin={() => setShowLaunchFilm(false)}
      />
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = login(account, password);
    if (!res.ok) {
      setErrorMsg(res.error || '登录失败，请检查输入');
    } else {
      setErrorMsg(null);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F6F8F8] text-slate-900">
      {/* Left Brand & Platform Summary Panel */}
      <aside className="lg:col-span-5 bg-gradient-to-br from-[#0B3B38] via-[#0F4C47] to-[#115E59] text-teal-50 px-8 py-10 lg:px-12 lg:py-14 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/20 text-sm font-bold text-white"
            >
              云
            </span>
            <div>
              <div className="text-base font-bold tracking-tight text-white">云枢智费</div>
              <p className="text-[11px] text-teal-200/80">企业智能费用管理平台</p>
            </div>
          </div>

          <div className="mt-12 lg:mt-20 max-w-md">
            <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-white leading-snug text-balance">
              统一企业支出与资金治理工作台
            </h1>
            <p className="mt-4 text-sm text-teal-100/80 leading-relaxed">
              以业务事件为核心，统一管控员工垫付报销、企业卡直付消费、供应商采购应付及
              SaaS 订阅全生命周期核算与归档。
            </p>
            <button
              type="button"
              onClick={() => setShowLaunchFilm(true)}
              className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/12 hover:bg-white/20 ring-1 ring-white/25 text-white text-xs font-semibold transition-colors"
            >
              <Film className="w-4 h-4 text-teal-200" />
              <span>观看 42 秒品牌发布宣传片</span>
              <ArrowRight className="w-3.5 h-3.5 text-teal-200" />
            </button>
          </div>

          <dl className="mt-10 lg:mt-14 border-t border-white/15 divide-y divide-white/10 max-w-md text-xs">
            <div className="py-3.5 flex items-baseline justify-between gap-4">
              <dt className="text-teal-200/75">支出模式</dt>
              <dd className="text-white text-right">
                报销 / 企业卡 / 供应商应付 / SaaS 订阅
              </dd>
            </div>
            <div className="py-3.5 flex items-baseline justify-between gap-4">
              <dt className="text-teal-200/75">资金与总账</dt>
              <dd className="text-white text-right">
                统一预算占用核销 · 自动制证与电子归档
              </dd>
            </div>
            <div className="py-3.5 flex items-baseline justify-between gap-4">
              <dt className="text-teal-200/75">多组织体系</dt>
              <dd className="text-white text-right font-mono tabular-nums">
                {state.organizations.filter((o) => o.type === 'legal_entity').length} 家法人 ·{' '}
                {state.organizations.filter((o) => o.type === 'department').length} 个部门 ·{' '}
                {state.employees.length} 名员工
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-10 pt-6 border-t border-white/15 flex items-center justify-between text-xs text-teal-200/75">
          <span className="truncate">{state.enterpriseName}</span>
          <span className="shrink-0">企业财务内控系统</span>
        </div>
      </aside>

      {/* Right Login Form Panel */}
      <main className="lg:col-span-7 bg-white flex items-center justify-center px-6 py-12 lg:px-16">
        <div className="w-full max-w-md">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">账号登录</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              请输入企业邮箱、工号或姓名进入工作台（演示密码默认 123456）
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            <div>
              <label
                htmlFor="login-account"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                企业账号
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-account"
                  type="text"
                  autoComplete="username"
                  value={account}
                  onChange={(e) => {
                    setAccount(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="例如 linjing@yunshu-tech.cn 或 YS-1003"
                  className="w-full h-11 pl-10 pr-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg outline-none transition-colors focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 placeholder:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                密码
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="请输入密码"
                  className="w-full h-11 pl-10 pr-11 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg outline-none transition-colors focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-md focus-visible:outline-2 focus-visible:outline-teal-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full h-11 px-4 flex items-center justify-center gap-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium shadow-xs transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <span>登录工作台</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          {/* Quick Role Demo Login */}
          <div className="mt-8 pt-6 border-t border-slate-200/80">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
              <span className="font-medium text-slate-700">快捷角色登录</span>
              <span>点击直接进入对应工作台</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {quickAccounts.map((item) => (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => loginAsRole(item.role)}
                  className="text-left px-3.5 py-3 rounded-lg border border-slate-200/90 bg-slate-50/50 hover:bg-teal-50/50 hover:border-teal-300 transition-colors focus-visible:outline-2 focus-visible:outline-teal-700"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">{item.roleLabel}</span>
                    <span className="text-xs text-teal-700 font-medium">{item.name}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate">{item.title}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
