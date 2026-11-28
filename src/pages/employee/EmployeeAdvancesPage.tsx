import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Plus,
  Wallet,
  X,
} from 'lucide-react';
import { formatCNY, MetricStrip, PageHeader, StatusLabel } from '../../components/ui/CommonUI';
import { usePlatform } from '../../store/PlatformContext';
import { EmployeeAdvance } from '../../types/domain';

function advanceStatusMeta(status: EmployeeAdvance['status']) {
  if (status === 'settled') return { label: '已全额核销', tone: 'success' as const };
  if (status === 'overdue') return { label: '已逾期未核销', tone: 'danger' as const };
  if (status === 'partially_offset') return { label: '部分冲销中', tone: 'info' as const };
  return { label: '待费用冲销', tone: 'warning' as const };
}

export const EmployeeAdvancesPage: React.FC = () => {
  const { state, createEmployeeAdvance, refundEmployeeAdvance, setActivePage, switchRole } =
    usePlatform();
  const [showModal, setShowModal] = useState(false);
  const [scopeFilter, setScopeFilter] = useState<'mine' | 'all'>('mine');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [refundTarget, setRefundTarget] = useState<EmployeeAdvance | null>(null);
  const [refundAmount, setRefundAmount] = useState<number>(0);
  const [refundChannel, setRefundChannel] = useState<string>('企业对公账户网银退回');
  const [refundNote, setRefundNote] = useState<string>('');

  const [formType, setFormType] = useState<EmployeeAdvance['type']>('travel_advance');
  const [formAmount, setFormAmount] = useState<number>(3000);
  const [formDueDate, setFormDueDate] = useState<string>('2026-12-20');
  const [formPurpose, setFormPurpose] = useState<string>('');

  const currentUser = state.employees.find((e) => e.id === state.currentUserId);
  const visibleAdvances =
    scopeFilter === 'mine' && state.currentRole === 'employee'
      ? state.employeeAdvances.filter((a) => a.employeeId === state.currentUserId)
      : state.employeeAdvances;

  const myRemaining = state.employeeAdvances
    .filter((a) => a.employeeId === state.currentUserId)
    .reduce((s, a) => s + a.remainingAmount, 0);
  const allRemaining = state.employeeAdvances.reduce((s, a) => s + a.remainingAmount, 0);
  const allOffset = state.employeeAdvances.reduce((s, a) => s + a.offsetAmount, 0);
  const overdueList = state.employeeAdvances.filter((a) => a.status === 'overdue');
  const corpPrepayTotal = state.employeeAdvances
    .filter((a) => a.type === 'corporate_prepay')
    .reduce((s, a) => s + a.amount, 0);

  // 员工个人垫付尚未打款总额
  const personalPendingReimb = state.reimbursements
    .filter(
      (r) =>
        (scopeFilter === 'all' || r.applicantId === state.currentUserId) &&
        !['paid', 'archived', 'rejected', 'withdrawn'].includes(r.status)
    )
    .reduce((s, r) => s + r.totalAmount, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formPurpose.trim() || formAmount <= 0) return;
    createEmployeeAdvance({
      type: formType,
      purpose: formPurpose.trim(),
      amount: formAmount,
      dueDate: formDueDate,
    });
    setFormPurpose('');
    setFormAmount(3000);
    setShowModal(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="员工垫付、备用金与借款核销"
        subtitle="统一管理员工个人垫付、企业预付款与备用金借款台账，支持多笔报销费用自动冲销、实时余额查询与逾期预警"
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActivePage('emp-reimbursements')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <span>前往报销发起冲销</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setShowModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-teal-700 text-white shadow-xs hover:bg-teal-800 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>申请备用金 / 预付款</span>
            </button>
          </div>
        }
      />

      <MetricStrip
        items={[
          {
            label: `${currentUser?.name || '当前员工'}未核销借款`,
            value: formatCNY(myRemaining),
            tone: myRemaining > 0 ? 'warning' : 'success',
            subtext: '与员工台账 advanceBalance 实时同步',
          },
          {
            label: '在途个人垫付待回款',
            value: formatCNY(personalPendingReimb),
            subtext: '已提交未完成银企付款的报销额',
          },
          {
            label: '全公司未核销备用金',
            value: formatCNY(allRemaining),
            subtext: `${state.employeeAdvances.filter((a) => a.remainingAmount > 0).length} 笔在途借款`,
          },
          {
            label: '累计已费用冲销',
            value: formatCNY(allOffset),
            tone: 'success',
            subtext: '由财务核算凭证实时回写冲减',
          },
          {
            label: '企业对公预付款累计',
            value: formatCNY(corpPrepayTotal),
            subtext: '供应商/活动预付闭环管理',
          },
          {
            label: '逾期未核销预警',
            value: `${overdueList.length} 笔`,
            tone: overdueList.length > 0 ? 'danger' : 'success',
            subtext: overdueList.length > 0 ? '超期应尽快关联报销冲销' : '全部在账期内',
          },
        ]}
      />

      {overdueList.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
            <div>
              <strong className="font-semibold">逾期借款核销提醒：</strong>
              当前共有 {overdueList.length} 笔备用金已超过约定核销日期（合计未核销{' '}
              <span className="font-mono font-semibold tabular-nums">
                {formatCNY(overdueList.reduce((s, a) => s + a.remainingAmount, 0))}
              </span>
              ）。员工提交后续报销并在「财务核算」制证时，系统可自动按借款余额执行多笔费用冲销。
            </div>
          </div>
          <button
            onClick={() => setScopeFilter('all')}
            className="text-xs font-medium text-rose-700 underline whitespace-nowrap self-start sm:self-center"
          >
            查看全公司逾期台账
          </button>
        </div>
      )}

      {/* 视角切换与列表 */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-slate-600" />
            <span className="text-xs font-semibold text-slate-800">备用金、预付款与多笔费用冲销明细台账</span>
          </div>
          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-md p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setScopeFilter('mine')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                scopeFilter === 'mine' ? 'bg-white text-teal-800 font-semibold shadow-xs' : 'font-medium text-slate-600 hover:text-slate-900'
              }`}
            >
              仅看本人
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                scopeFilter === 'all' ? 'bg-white text-teal-800 font-semibold shadow-xs' : 'font-medium text-slate-600 hover:text-slate-900'
              }`}
            >
              全公司台账 ({state.employeeAdvances.length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-white text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium">单号与类型</th>
                <th className="text-left px-4 py-2.5 font-medium">借款人 / 部门</th>
                <th className="text-left px-4 py-2.5 font-medium">事由说明</th>
                <th className="text-right px-4 py-2.5 font-medium">借款总额</th>
                <th className="text-right px-4 py-2.5 font-medium">已冲销金额</th>
                <th className="text-right px-4 py-2.5 font-medium">剩余未核销</th>
                <th className="text-left px-4 py-2.5 font-medium">到期核销日</th>
                <th className="text-left px-4 py-2.5 font-medium">核销状态</th>
                <th className="text-right px-4 py-2.5 font-medium">冲销记录</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleAdvances.map((adv) => {
                const emp = state.employees.find((e) => e.id === adv.employeeId);
                const dept = state.organizations.find((o) => o.id === adv.departmentId);
                const meta = advanceStatusMeta(adv.status);
                const isExpanded = expandedId === adv.id;
                return (
                  <React.Fragment key={adv.id}>
                    <tr className={adv.status === 'overdue' ? 'bg-rose-50/40' : 'hover:bg-slate-50'}>
                      <td className="px-4 py-3">
                        <div className="font-mono font-medium text-slate-900">{adv.code}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{adv.typeLabel}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{emp?.name || adv.employeeId}</div>
                        <div className="text-[11px] text-slate-500">{dept?.name || '—'}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700 max-w-xs">{adv.purpose}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                        {formatCNY(adv.amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                        {formatCNY(adv.offsetAmount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatCNY(adv.remainingAmount)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-600">
                        <span className={adv.status === 'overdue' ? 'text-rose-700 font-semibold' : ''}>
                          {adv.dueDate}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <StatusLabel label={meta.label} tone={meta.tone} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2.5">
                          {adv.remainingAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setRefundTarget(adv);
                                setRefundAmount(adv.remainingAmount);
                                setRefundNote('');
                              }}
                              className="text-emerald-700 hover:underline font-medium whitespace-nowrap"
                            >
                              余额退回
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : adv.id)}
                            className="inline-flex items-center gap-1 text-blue-700 hover:underline whitespace-nowrap"
                          >
                            <span>
                              {adv.offsetHistory.length} 冲销
                              {(adv.refundHistory?.length || 0) > 0
                                ? ` / ${adv.refundHistory!.length} 退回`
                                : ''}
                            </span>
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50/70">
                        <td colSpan={9} className="px-6 py-3.5 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-slate-800">
                              关联报销单冲销与现金退回明细（借款申请日：{adv.requestedAt}
                              {(adv.refundedAmount || 0) > 0
                                ? ` · 累计已退回余额 ${formatCNY(adv.refundedAmount || 0)}`
                                : ''}
                              ）
                            </div>
                            {adv.remainingAmount > 0 && (
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRefundTarget(adv);
                                    setRefundAmount(adv.remainingAmount);
                                    setRefundNote('');
                                  }}
                                  className="text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap"
                                >
                                  退回多余借款余额
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    switchRole('finance', true);
                                    setActivePage('fin-accounting');
                                  }}
                                  className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                                >
                                  切至财务核算执行报销冲销 →
                                </button>
                              </div>
                            )}
                          </div>
                          {adv.offsetHistory.length === 0 && (!adv.refundHistory || adv.refundHistory.length === 0) ? (
                            <div className="text-xs text-slate-500">
                              暂无冲销或退回记录。当该员工有审核通过的报销单在「财务核算」制证时，输入冲销金额即可核减本笔借款余额；未用完部分也可通过「余额退回」归还企业账户。
                            </div>
                          ) : (
                            <div className="divide-y divide-slate-200 border border-slate-200 rounded bg-white">
                              {adv.offsetHistory.map((h, i) => (
                                <div key={`off-${i}`} className="px-3.5 py-2 flex items-center justify-between text-xs">
                                  <div className="flex items-center gap-3">
                                    <span className="font-mono text-slate-500">{h.timestamp}</span>
                                    <span className="font-mono font-medium text-blue-700">{h.reimbursementCode}</span>
                                    <span className="text-slate-600">财务核算制证冲减个人借款</span>
                                  </div>
                                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                                    - {formatCNY(h.amount)}
                                  </span>
                                </div>
                              ))}
                              {(adv.refundHistory || []).map((rf) => (
                                <div key={rf.id} className="px-3.5 py-2 flex items-center justify-between text-xs bg-emerald-50/40">
                                  <div className="flex items-center gap-3">
                                    <span className="font-mono text-slate-500">{rf.timestamp}</span>
                                    <span className="font-medium text-emerald-800">余额退回（{rf.channel}）</span>
                                    <span className="text-slate-600">{rf.note} · 操作人 {rf.operatorName}</span>
                                  </div>
                                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                                    - {formatCNY(rf.amount)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {visibleAdvances.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    当前筛选条件下暂无借款或备用金记录。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 申请备用金 / 预付款 Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">新建备用金 / 借款 / 企业预付款申请</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">款项类型</label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as EmployeeAdvance['type'])}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="travel_advance">差旅备用金借款（个人周转，后续多笔报销冲销）</option>
                  <option value="petty_cash">项目/驻场备用金（小额高频采买周转）</option>
                  <option value="corporate_prepay">企业对公预付款（供应商首付/押金，凭证核销）</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">申请金额 (元)</label>
                  <input
                    type="number"
                    min={100}
                    max={50000}
                    required
                    value={formAmount}
                    onChange={(e) => setFormAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">预计核销到期日</label>
                  <input
                    type="date"
                    required
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">借款/预付业务事由</label>
                <textarea
                  rows={3}
                  required
                  value={formPurpose}
                  onChange={(e) => setFormPurpose(e.target.value)}
                  placeholder="例如：华北客户现场实施团队 2 周差旅与客户招待备用金周转"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium rounded-lg bg-teal-700 text-white shadow-xs hover:bg-teal-800 transition-colors"
                >
                  确认提交并计入借款余额
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 退回多余借款余额 Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                退回多余借款余额 · {refundTarget.code}
              </h3>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const ok = refundEmployeeAdvance(
                  refundTarget.id,
                  refundAmount,
                  refundChannel,
                  refundNote.trim() || '员工退回未使用备用金余款'
                );
                if (ok) setRefundTarget(null);
              }}
              className="p-5 space-y-4 text-xs"
            >
              <div className="px-3 py-2.5 rounded bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="text-slate-600">当前未核销借款余额：</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCNY(refundTarget.remainingAmount)}
                </span>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">本次退回金额 (元)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  max={refundTarget.remainingAmount}
                  required
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
                {refundAmount > refundTarget.remainingAmount && (
                  <div className="text-rose-700 mt-1">
                    超出剩余未核销余额，系统将强控阻断提交
                  </div>
                )}
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">退回资金通道</label>
                <select
                  value={refundChannel}
                  onChange={(e) => setRefundChannel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="企业对公账户网银退回">企业对公账户网银退回</option>
                  <option value="企业收款二维码转账">企业收款二维码转账</option>
                  <option value="出纳柜面现金缴回">出纳柜面现金缴回</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">退回流水备注</label>
                <input
                  type="text"
                  value={refundNote}
                  onChange={(e) => setRefundNote(e.target.value)}
                  placeholder="例如：招行转账回单号 202611250088，出差结余备用金退回"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="text-[11px] text-slate-500">
                说明：借款余额退回仅核减个人往来借款余额与企业资金应收，绝不重复核销部门费用预算。
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setRefundTarget(null)}
                  className="px-3.5 py-1.5 font-medium rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800"
                >
                  确认登记退回并核减借款
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
