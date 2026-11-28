import React, { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  GitBranch,
  Play,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { MetricStrip, PageHeader, StatusLabel, formatCNY } from '../../components/ui/CommonUI';
import { getReimbursementStatusMeta } from '../../engines/workflowEngine';
import { usePlatform } from '../../store/PlatformContext';

export const EmployeeHomePage: React.FC = () => {
  const {
    state,
    setActivePage,
    createReimbursementDraftFromEvent,
    openTraceModal,
  } = usePlatform();

  const currentUser =
    state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
  const myEvents = state.businessEvents.filter((e) => e.ownerId === currentUser.id);
  const myRequests = state.expenseRequests.filter((r) => r.applicantId === currentUser.id);
  const myReimbursements = state.reimbursements.filter((r) => r.applicantId === currentUser.id);
  const myReadyItems = state.expenseItems.filter(
    (i) => i.employeeId === currentUser.id && !i.reimbursementId
  );
  const myUnmatchedTxns = state.transactions.filter(
    (t) => t.employeeId === currentUser.id && t.matchStatus !== 'matched'
  );
  const deptBudget = state.budgets.find(
    (b) => b.dimension === 'department' && b.departmentId === currentUser.departmentId
  );
  const deptAvailable = deptBudget
    ? deptBudget.totalAmount - deptBudget.reservedAmount - deptBudget.usedAmount
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`你好，${currentUser.name}`}
        subtitle={`${currentUser.title} · ${currentUser.jobLevelLabel} · 以业务事件为起点，系统自动帮您完成标准匹配、发票归集与合规预检`}
        actions={
          <>
            <button
              onClick={() => setActivePage('emp-reimbursements')}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
            >
              查看我的报销
            </button>
            <button
              onClick={() => setActivePage('emp-ai')}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI 发起出差/费用申请</span>
            </button>
          </>
        }
      />

      <MetricStrip
        items={[
          {
            label: '进行中业务事件',
            value: String(myEvents.filter((e) => e.status !== 'settled' && e.status !== 'cancelled').length),
            subtext: `累计 ${myEvents.length} 项业务事件`,
          },
          {
            label: '待报销费用明细',
            value: formatCNY(myReadyItems.reduce((s, i) => s + i.amount, 0)),
            subtext: `${myReadyItems.length} 笔已同步待汇总`,
          },
          {
            label: '待补充凭证/消费',
            value: String(myUnmatchedTxns.length),
            subtext: '缺发票或未关联事件',
            tone: myUnmatchedTxns.length > 0 ? 'warning' : 'success',
          },
          {
            label: '报销在途金额',
            value: formatCNY(
              myReimbursements
                .filter((r) => r.status !== 'archived' && r.status !== 'paid' && r.status !== 'rejected')
                .reduce((s, r) => s + r.totalAmount, 0)
            ),
            subtext: '可实时查看预计付款日',
          },
          {
            label: '个人未冲销借款',
            value: formatCNY(currentUser.advanceBalance),
            subtext: '核算时支持自动冲销',
          },
          {
            label: '所属部门可用预算',
            value: formatCNY(deptAvailable),
            subtext: deptBudget ? `总额 ${formatCNY(deptBudget.totalAmount)}` : '',
          },
        ]}
      />

      {/* 端到端员工主流程引导条 */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="text-xs font-semibold text-slate-900 mb-3">
          员工自助费用全流程快捷入口（点击即可进入对应环节）
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[
            {
              step: '01',
              title: '自然语言发起出差申请',
              desc: '输入“下周去北京出差三天...”，AI 自动查标准、占预算、推审批',
              action: '打开 AI 费用助手',
              onClick: () => setActivePage('emp-ai'),
            },
            {
              step: '02',
              title: '行程消费与发票自动归集',
              desc: '批准后一键模拟同步机票/酒店/打车/招待，或 OCR 传票防重',
              action: '管理消费与发票',
              onClick: () => setActivePage('emp-transactions'),
            },
            {
              step: '03',
              title: '报销草稿与事前合规预检',
              desc: '提交前识别超标、缺票、缺名单并给出修正或例外审批建议',
              action: '前往我的报销',
              onClick: () => setActivePage('emp-reimbursements'),
            },
            {
              step: '04',
              title: '追踪审批与预计付款时间',
              desc: '实时掌握审核进度、借款冲销及银企直联打款到账时间',
              action: '查看业务事件链',
              onClick: () => setActivePage('emp-events'),
            },
          ].map((item) => (
            <div key={item.step} className="flex flex-col justify-between gap-3 pt-1">
              <div>
                <div className="font-mono text-xs font-semibold text-blue-700">{item.step}</div>
                <div className="text-sm font-semibold text-slate-900 mt-1">{item.title}</div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{item.desc}</p>
              </div>
              <button
                onClick={item.onClick}
                className="text-xs font-medium text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 self-start"
              >
                <span>{item.action}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 下半区：我的业务事件 + 最近报销进度 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">我的业务事件与待汇总费用</h2>
            <button
              onClick={() => setActivePage('emp-events')}
              className="text-xs text-blue-700 hover:underline"
            >
              查看全部
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {myEvents.map((evt) => {
              const evtItems = state.expenseItems.filter((i) => i.businessEventId === evt.id);
              const unsubmitted = evtItems.filter((i) => !i.reimbursementId);
              const req = myRequests.find((r) => r.businessEventId === evt.id);
              return (
                <div key={evt.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono">{evt.code}</span>
                      <span>·</span>
                      <span>{evt.destinationCity || '本地'}</span>
                      <span>·</span>
                      <span className="font-mono">{evt.startDate} ~ {evt.endDate}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
                      {evt.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      事前申请：{req ? formatCNY(req.totalEstimatedAmount) : '无'} · 已产生明细：
                      {evtItems.length} 笔（{formatCNY(evtItems.reduce((s, i) => s + i.amount, 0))}）
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {unsubmitted.length > 0 && (
                      <button
                        onClick={() => {
                          createReimbursementDraftFromEvent(evt.id);
                          setActivePage('emp-reimbursements');
                        }}
                        className="px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md whitespace-nowrap"
                      >
                        生成报销草稿 ({unsubmitted.length})
                      </button>
                    )}
                    <button
                      onClick={() => openTraceModal(evt.id)}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 rounded-md inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      <span>追溯</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">我的报销进度与预计付款</h2>
            <button
              onClick={() => setActivePage('emp-reimbursements')}
              className="text-xs text-blue-700 hover:underline"
            >
              管理报销
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {myReimbursements.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">暂无个人报销单</div>
            ) : (
              myReimbursements.map((rbm) => {
                const meta = getReimbursementStatusMeta(rbm.status);
                return (
                  <div key={rbm.id} className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-slate-500">{rbm.code}</span>
                      <StatusLabel label={meta.label} tone={meta.tone} />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-medium text-slate-900 truncate">{rbm.title}</div>
                      <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 shrink-0">
                        {formatCNY(rbm.totalAmount)}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>提交时间：{rbm.submittedAt}</span>
                      <span>预计付款：{rbm.expectedPayDate}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const BusinessEventsPage: React.FC = () => {
  const {
    state,
    simulateTripExpenses,
    createReimbursementDraftFromEvent,
    setActivePage,
    openTraceModal,
  } = usePlatform();

  const [selectedId, setSelectedId] = useState<string>(state.businessEvents[0]?.id || '');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  const events = state.businessEvents.filter((e) => {
    const ownerMatch = state.currentRole === 'employee' ? e.ownerId === state.currentUserId : true;
    const statusMatch = filterStatus === 'all' ? true : e.status === filterStatus;
    return ownerMatch && statusMatch;
  });

  const activeEvent = events.find((e) => e.id === selectedId) || events[0];
  const linkedReq = activeEvent
    ? state.expenseRequests.find((r) => r.businessEventId === activeEvent.id)
    : undefined;
  const linkedItems = activeEvent
    ? state.expenseItems.filter((i) => i.businessEventId === activeEvent.id)
    : [];
  const linkedRbms = activeEvent
    ? state.reimbursements.filter((r) => r.businessEventId === activeEvent.id)
    : [];
  const linkedProj = activeEvent
    ? state.projects.find((p) => p.id === activeEvent.projectId)
    : undefined;

  const statusText: Record<string, { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }> = {
    planned: { label: '计划中', tone: 'neutral' },
    pending_approval: { label: '申请审批中', tone: 'info' },
    approved: { label: '已批准待出行', tone: 'success' },
    in_progress: { label: '执行中', tone: 'info' },
    completed: { label: '已完成待报销', tone: 'warning' },
    reimbursing: { label: '报销核算中', tone: 'info' },
    settled: { label: '已付款归档', tone: 'success' },
    cancelled: { label: '已取消', tone: 'neutral' },
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="我的业务事件"
        subtitle="以业务事件而非传统报销单为核心起点，自动串联事前申请、预算占用、消费交易、发票凭证、报销与归档。"
        actions={
          <button
            onClick={() => setActivePage('emp-ai')}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>发起新业务事件</span>
          </button>
        }
      />

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md w-fit">
        {[
          { id: 'all', label: '全部事件' },
          { id: 'pending_approval', label: '审批中' },
          { id: 'approved', label: '已批准待出行' },
          { id: 'completed', label: '已完成待报销' },
          { id: 'settled', label: '已归档' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilterStatus(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
              filterStatus === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {events.map((evt) => {
            const st = statusText[evt.status] || { label: evt.status, tone: 'neutral' };
            const isSel = activeEvent?.id === evt.id;
            return (
              <button
                key={evt.id}
                onClick={() => setSelectedId(evt.id)}
                className={`w-full text-left p-4 transition-colors ${
                  isSel ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-slate-500">{evt.code}</span>
                  <StatusLabel label={st.label} tone={st.tone} />
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1">{evt.title}</div>
                <div className="text-xs text-slate-500 mt-1">
                  {evt.destinationCity || '本地'} · {evt.startDate} 至 {evt.endDate}（{evt.days}天）
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {activeEvent ? (
            <>
              <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Briefcase className="w-3.5 h-3.5" />
                    <span className="font-mono">{activeEvent.code}</span>
                    <span>·</span>
                    <span>{activeEvent.destinationCity || '本地'}</span>
                    <span>·</span>
                    <span>客户：{activeEvent.customerName || '内部业务'}</span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 mt-1">{activeEvent.title}</h2>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{activeEvent.purpose}</p>
                  {linkedProj && (
                    <div className="text-xs text-slate-500 mt-2">
                      关联项目：<span className="font-medium text-slate-800">{linkedProj.code} {linkedProj.name}</span>
                    </div>
                  )}
                </div>
                <button
                  onClick={() => openTraceModal(activeEvent.id)}
                  className="px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 bg-blue-50/50 hover:bg-blue-50 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  <span>全链路追溯</span>
                </button>
              </div>

              {/* 关键操作区 */}
              <div className="p-4 bg-slate-50/70 flex flex-wrap items-center gap-2.5">
                {linkedReq && linkedReq.status === 'approved' && !activeEvent.hasGeneratedExpenses && (
                  <button
                    onClick={() => simulateTripExpenses(linkedReq.id)}
                    className="px-3.5 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>模拟完成出差并同步行程消费（机票/酒店/打车/餐饮/招待）</span>
                  </button>
                )}

                {linkedItems.some((i) => !i.reimbursementId) && (
                  <button
                    onClick={() => {
                      createReimbursementDraftFromEvent(activeEvent.id);
                      setActivePage('emp-reimbursements');
                    }}
                    className="px-3.5 py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md inline-flex items-center gap-1.5"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>一键汇总生成报销草稿</span>
                  </button>
                )}

                {linkedReq && (
                  <span className="text-xs text-slate-500">
                    事前申请 {linkedReq.code}（预计 {formatCNY(linkedReq.totalEstimatedAmount)}）
                  </span>
                )}
              </div>

              {/* 关联费用明细 */}
              <div className="p-5">
                <div className="text-xs font-semibold text-slate-900 mb-3">
                  关联费用明细（{linkedItems.length} 笔，合计{' '}
                  <span className="font-mono tabular-nums">
                    {formatCNY(linkedItems.reduce((s, i) => s + i.amount, 0))}
                  </span>
                  ）
                </div>
                {linkedItems.length === 0 ? (
                  <div className="text-xs text-slate-400 py-6 text-center border border-dashed border-slate-200 rounded">
                    该业务事件尚未同步消费记录。审批通过后可点击上方“模拟完成出差并同步行程消费”。
                  </div>
                ) : (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 font-medium">商户与说明</th>
                        <th className="py-2 font-medium">类别</th>
                        <th className="py-2 font-medium">凭证</th>
                        <th className="py-2 font-medium text-right">金额</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {linkedItems.map((item) => {
                        const cat = state.categories.find((c) => c.id === item.categoryId);
                        return (
                          <tr key={item.id}>
                            <td className="py-2.5 pr-2">
                              <div className="font-medium text-slate-900">{item.merchant}</div>
                              <div className="text-slate-500">{item.businessNote}</div>
                            </td>
                            <td className="py-2.5 pr-2 text-slate-600">{cat?.name}</td>
                            <td className="py-2.5 pr-2">
                              {item.invoiceId ? (
                                <span className="text-emerald-700">已关联发票</span>
                              ) : (
                                <span className="text-amber-700">待补发票</span>
                              )}
                            </td>
                            <td className="py-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                              {formatCNY(item.amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {linkedRbms.length > 0 && (
                <div className="p-5">
                  <div className="text-xs font-semibold text-slate-900 mb-2">关联报销单</div>
                  <div className="space-y-2">
                    {linkedRbms.map((r) => {
                      const meta = getReimbursementStatusMeta(r.status);
                      return (
                        <div key={r.id} className="flex items-center justify-between text-xs">
                          <span className="font-mono text-slate-700">
                            {r.code} · {r.title}
                          </span>
                          <div className="flex items-center gap-3">
                            <span className="font-mono tabular-nums font-semibold">
                              {formatCNY(r.totalAmount)}
                            </span>
                            <StatusLabel label={meta.label} tone={meta.tone} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="p-8 text-center text-xs text-slate-400">暂无符合条件的业务事件</div>
          )}
        </div>
      </div>
    </div>
  );
};

export const EmployeeTodosPage: React.FC = () => {
  const { state, setActivePage } = usePlatform();
  const uid = state.currentUserId;

  const missingItems = state.expenseItems.filter(
    (i) => i.employeeId === uid && (i.needsSupplement || !i.invoiceId && i.categoryId !== 'cat-meal')
  );
  const unmatchedTxns = state.transactions.filter(
    (t) => t.employeeId === uid && t.matchStatus !== 'matched'
  );
  const draftOrNeedInfoRbms = state.reimbursements.filter(
    (r) => r.applicantId === uid && (r.status === 'draft' || r.status === 'need_info')
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="我的待办"
        subtitle="集中展示待补充材料、未关联业务事件的消费及待提交的报销草稿，缩短处理路径。"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
            待补充材料与未匹配消费 ({unmatchedTxns.length + missingItems.length})
          </div>
          <div className="divide-y divide-slate-100">
            {unmatchedTxns.map((t) => (
              <div key={t.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-amber-700 font-medium">
                    {t.matchStatus === 'unmatched' ? '未关联业务事件' : '缺少电子发票'} · {t.sourceLabel}
                  </div>
                  <div className="text-sm font-medium text-slate-900 mt-0.5">{t.merchant}</div>
                  <div className="text-xs text-slate-500 font-mono">
                    {t.transactedAt} · {formatCNY(t.amount)}
                  </div>
                </div>
                <button
                  onClick={() => setActivePage('emp-transactions')}
                  className="px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 rounded-md hover:bg-blue-50 whitespace-nowrap"
                >
                  去补充处理
                </button>
              </div>
            ))}
            {unmatchedTxns.length === 0 && missingItems.length === 0 && (
              <div className="p-8 text-center text-xs text-emerald-700 flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>当前无待补充消费或缺失材料</span>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
            待提交 / 退回补正报销单 ({draftOrNeedInfoRbms.length})
          </div>
          <div className="divide-y divide-slate-100">
            {draftOrNeedInfoRbms.map((r) => (
              <div key={r.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-mono text-slate-500">{r.code}</div>
                  <div className="text-sm font-medium text-slate-900 mt-0.5">{r.title}</div>
                  <div className="text-xs text-slate-500 font-mono">{formatCNY(r.totalAmount)}</div>
                </div>
                <button
                  onClick={() => setActivePage('emp-reimbursements')}
                  className="px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-lg shadow-xs hover:bg-teal-800 transition-colors whitespace-nowrap"
                >
                  进入检查与提交
                </button>
              </div>
            ))}
            {draftOrNeedInfoRbms.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-400">
                暂无待提交草稿，可在“我的报销”中从已完成出差事件一键汇总生成。
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
