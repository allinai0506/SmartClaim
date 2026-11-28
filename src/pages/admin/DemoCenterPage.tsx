import React, { useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  GitBranch,
  Play,
  RotateCcw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { PageHeader, StatusLabel } from '../../components/ui/CommonUI';
import {
  DEMO_SCENARIOS,
  buildDemoScenarioState,
  getDemoSnapshotInventory,
} from '../../data/demoScenarios';
import { createInitialState, usePlatform } from '../../store/PlatformContext';
import { DemoScenarioId, UserRole } from '../../types/domain';

const ROLE_LABELS: Record<UserRole, string> = {
  employee: '员工',
  finance: '财务',
  manager: '管理者',
  admin: '系统管理员',
};

export const DemoCenterPage: React.FC = () => {
  const {
    state,
    loadDemoScenario,
    resetActiveScenario,
    resetDemoData,
    switchRole,
    setActivePage,
    openTraceModal,
  } = usePlatform();

  const activeScenario = state.activeDemoScenarioId
    ? DEMO_SCENARIOS.find((s) => s.id === state.activeDemoScenarioId) || null
    : null;

  const currentUser = state.employees.find((e) => e.id === state.currentUserId);

  const handleLoadAndGo = (scenarioId: DemoScenarioId, jumpNow = false) => {
    loadDemoScenario(scenarioId);
    if (!jumpNow) {
      // 留在演示中心以便先浏览剧本步骤；loadDemoScenario 会自动切到 startRole 与 startPage，
      // 因此此处若用户点击“留在演示中心预览”则不额外跳转，点击“加载并进入演示”则直接进入
      return;
    }
  };

  const handleJumpStep = (role: UserRole, targetPage: typeof state.activePage) => {
    switchRole(role, true);
    setActivePage(targetPage);
  };

  const activeStepsDone = activeScenario
    ? activeScenario.steps.filter((st) => st.isDone(state)).length
    : 0;

  // 实时比对当前内存全量对象计数与该场景纯净基线快照，证明重置覆盖所有核心业务对象
  const liveInventory = useMemo(() => getDemoSnapshotInventory(state), [state]);
  const baselineInventory = useMemo(() => {
    const clean = state.activeDemoScenarioId
      ? buildDemoScenarioState(state.activeDemoScenarioId, createInitialState)
      : createInitialState();
    return getDemoSnapshotInventory(clean);
  }, [state.activeDemoScenarioId]);

  const isCleanSnapshot = useMemo(() => {
    return (
      liveInventory.budgetLedgerEntries === baselineInventory.budgetLedgerEntries &&
      liveInventory.budgetReservations === baselineInventory.budgetReservations &&
      liveInventory.approvals === baselineInventory.approvals &&
      liveInventory.invoices === baselineInventory.invoices &&
      liveInventory.reimbursements === baselineInventory.reimbursements &&
      liveInventory.accountingEntries === baselineInventory.accountingEntries &&
      liveInventory.payments === baselineInventory.payments &&
      liveInventory.archiveRecords === baselineInventory.archiveRecords &&
      liveInventory.transactions === baselineInventory.transactions &&
      liveInventory.purchaseContracts === baselineInventory.purchaseContracts &&
      liveInventory.accountsPayable === baselineInventory.accountsPayable &&
      liveInventory.saasSubscriptions === baselineInventory.saasSubscriptions
    );
  }, [liveInventory, baselineInventory]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="客户演示中心"
        subtitle="为真实企业客户与 POC 售前演示提供 9 大独立隔离场景（覆盖报销闭环、制度风控、企业卡消费、供应商应付及 SaaS 订阅），一键加载并严格重置全部对象"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeScenario && (
              <>
                <button
                  onClick={() => openTraceModal(activeScenario.focusEventId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <GitBranch className="w-3.5 h-3.5 text-blue-600" />
                  <span>全链路对象追溯</span>
                </button>
                <button
                  onClick={resetActiveScenario}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>重置当前场景</span>
                </button>
              </>
            )}
            <button
              onClick={resetDemoData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>恢复默认完整数据</span>
            </button>
          </div>
        }
      />

      {/* 当前演示状态横幅 */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-medium text-slate-500">当前演示环境</span>
              <span className="text-sm font-semibold text-slate-900">{state.enterpriseName}</span>
              <span className="text-slate-300">|</span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                当前角色：{ROLE_LABELS[state.currentRole]}（{currentUser?.name || '默认用户'}）
              </span>
            </div>
            <div className="text-sm text-slate-700">
              {activeScenario ? (
                <span>
                  正在运行 <strong className="text-slate-900">{activeScenario.code} · {activeScenario.title}</strong>：
                  {activeScenario.focusSummary(state)}
                </span>
              ) : (
                <span>
                  当前为完整默认企业数据集（含 15+ 类业务对象、4 类通用费用与历史闭环样例）。点击下方任一场景即可进入隔离沙箱演练。
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="text-xs text-slate-500">数据隔离保障</div>
              <div className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1 mt-0.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>每次加载重建独立状态，互不污染</span>
              </div>
            </div>
            {activeScenario && (
              <div className="pl-4 border-l border-slate-200 text-right">
                <div className="text-xs text-slate-500">场景执行进度</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                  {activeStepsDone} / {activeScenario.steps.length}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 独立快照全量业务对象状态核验条（覆盖预算台账、审批、发票、报销、凭证、付款、归档） */}
        <div className="mt-4 pt-4 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-medium text-slate-600">
              当前独立快照对象盘点（重置时同步恢复全部底层台账与关联对象）
            </span>
            <span
              className={`text-xs font-medium ${
                isCleanSnapshot ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {isCleanSnapshot
                ? '● 与场景初始快照完全一致（零残留污染）'
                : '● 已产生本轮演示业务变更（点击「重置当前场景」即可一键还原全部对象）'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
            {[
              { label: '预算台账', live: liveInventory.budgetLedgerEntries, base: baselineInventory.budgetLedgerEntries },
              { label: '审批记录', live: liveInventory.approvals, base: baselineInventory.approvals },
              { label: '电子发票', live: liveInventory.invoices, base: baselineInventory.invoices },
              { label: '报销单据', live: liveInventory.reimbursements, base: baselineInventory.reimbursements },
              { label: '消费交易', live: liveInventory.transactions, base: baselineInventory.transactions },
              { label: '采购合同', live: liveInventory.purchaseContracts, base: baselineInventory.purchaseContracts },
              { label: '应付账款', live: liveInventory.accountsPayable, base: baselineInventory.accountsPayable },
              { label: 'SaaS订阅', live: liveInventory.saasSubscriptions, base: baselineInventory.saasSubscriptions },
              { label: '会计凭证', live: liveInventory.accountingEntries, base: baselineInventory.accountingEntries },
              { label: '付款/归档', live: liveInventory.payments + liveInventory.archiveRecords, base: baselineInventory.payments + baselineInventory.archiveRecords },
            ].map((item) => {
              const changed = item.live !== item.base;
              return (
                <div
                  key={item.label}
                  className={`px-2.5 py-2 rounded border text-xs ${
                    changed
                      ? 'border-amber-200 bg-amber-50/50'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="text-[11px] text-slate-500">{item.label}</div>
                  <div className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 flex items-baseline gap-1">
                    <span>{item.live}</span>
                    {changed && (
                      <span className="text-[10px] font-normal text-amber-700">
                        (基线 {item.base})
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 若已激活某个场景，展开交互式步骤引导条 */}
        {activeScenario && (
          <div className="mt-5 pt-5 border-t border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-semibold text-slate-800">
                {activeScenario.code} 实时演练步骤清单（根据真实业务状态自动勾选）
              </div>
              <button
                onClick={() => openTraceModal(activeScenario.focusEventId)}
                className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1"
              >
                <GitBranch className="w-3.5 h-3.5" />
                查看对象全链路 ({activeScenario.focusEventId})
              </button>
            </div>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-md overflow-hidden">
              {activeScenario.steps.map((step) => {
                const done = step.isDone(state);
                return (
                  <div
                    key={step.stepNo}
                    className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      done ? 'bg-emerald-50/40' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="mt-0.5 shrink-0">
                        {done ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs text-slate-400">STEP 0{step.stepNo}</span>
                          <span className="text-sm font-medium text-slate-900">{step.title}</span>
                          <span className="text-xs text-slate-500">· {step.roleLabel}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{step.instruction}</p>
                      </div>
                    </div>

                    <button
                      onClick={() => handleJumpStep(step.role, step.targetPage)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      <span>切换至「{ROLE_LABELS[step.role]}」执行</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 9大预置客户演示场景矩阵（V1.1 六大报销与风控场景 + V1.2 三大企业消费/应付/SaaS场景） */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {DEMO_SCENARIOS.map((sc) => {
          const isActive = state.activeDemoScenarioId === sc.id;
          const doneCount = isActive ? sc.steps.filter((st) => st.isDone(state)).length : 0;

          return (
            <div
              key={sc.id}
              className={`bg-white rounded-lg border flex flex-col justify-between transition-colors ${
                isActive ? 'border-blue-600 ring-1 ring-blue-600/20' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700">{sc.code}</span>
                      {isActive ? (
                        <StatusLabel label={`演练中 ${doneCount}/${sc.steps.length}`} tone="info" />
                      ) : (
                        <StatusLabel label={`共 ${sc.steps.length} 个联动步骤`} tone="neutral" />
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 mt-1">{sc.title}</h3>
                  </div>
                  <span className="text-xs text-slate-500 whitespace-nowrap">
                    起点：{ROLE_LABELS[sc.startRole]}
                  </span>
                </div>

                <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded px-3 py-2 font-mono leading-relaxed">
                  {sc.tagline}
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  <span className="font-medium text-slate-800">客户演示价值：</span>
                  {sc.businessValue}
                </p>

                <div className="pt-1 space-y-1.5">
                  {sc.steps.map((st) => {
                    const stepDone = isActive && st.isDone(state);
                    return (
                      <div key={st.stepNo} className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {stepDone ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <span className="font-mono text-[11px] text-slate-400 w-3.5 text-center shrink-0">
                              {st.stepNo}
                            </span>
                          )}
                          <span className={`truncate ${stepDone ? 'text-emerald-800 font-medium' : 'text-slate-700'}`}>
                            {st.title}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0">{st.roleLabel}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 rounded-b-lg flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-500 truncate max-w-[260px]">
                  {isActive ? sc.focusSummary(state) : `核心追溯事件：${sc.focusEventId}`}
                </div>
                <div className="flex items-center gap-2">
                  {isActive && (
                    <button
                      onClick={() => openTraceModal(sc.focusEventId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      <span>对象追溯</span>
                    </button>
                  )}
                  <button
                    onClick={() => handleLoadAndGo(sc.id, true)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'bg-teal-700 text-white shadow-xs hover:bg-teal-800'
                    }`}
                  >
                    {isActive ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isActive ? '重新加载场景' : '一键加载并演示'}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
