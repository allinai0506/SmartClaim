import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Server,
  ShieldAlert,
} from 'lucide-react';
import { MetricStrip, PageHeader, StatusLabel } from '../../components/ui/CommonUI';
import { usePlatform } from '../../store/PlatformContext';
import { IntegrationConnector } from '../../types/domain';

function connectorStatusMeta(status: IntegrationConnector['status']) {
  if (status === 'connected_sim') return { label: '模拟在线（沙箱）', tone: 'success' as const };
  if (status === 'warning_sim') return { label: '模拟异常待处理', tone: 'warning' as const };
  if (status === 'failed_sim') return { label: '模拟同步失败', tone: 'danger' as const };
  return { label: '已暂停（模拟）', tone: 'neutral' as const };
}

export const IntegrationCenterPage: React.FC = () => {
  const {
    state,
    triggerIntegrationSync,
    resolveIntegrationConflict,
    toggleIntegrationPause,
  } = usePlatform();
  const [selectedId, setSelectedId] = useState<string>(state.integrations[0]?.id || 'int-hr');

  const selected =
    state.integrations.find((c) => c.id === selectedId) || state.integrations[0];

  const connectedCount = state.integrations.filter((c) => c.status === 'connected_sim').length;
  const issueCount = state.integrations.filter(
    (c) => c.status === 'warning_sim' || c.status === 'failed_sim'
  ).length;
  const pausedCount = state.integrations.filter((c) => c.status === 'paused').length;
  const totalLogs = state.integrations.reduce((s, c) => s + c.recentLogs.length, 0);
  const totalMappings = state.integrations.reduce((s, c) => s + c.fieldMappings.length, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="企业集成中心"
        subtitle="展示平台与 HR、OA、ERP 总账、银企直联、商旅、电子发票及电子会计档案 7 大外部系统的集成架构与接口契约"
      />

      {/* 明确合规声明：绝不冒充已真实连接外部系统 */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex items-start gap-3">
        <ShieldAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
        <div className="text-xs text-amber-900 leading-relaxed">
          <strong className="font-semibold">模拟集成通道声明（本地沙箱环境）：</strong>
          当前所有 7 个外部企业系统连接器均运行于<strong>本地模拟协议层（sim://）</strong>，用于向客户完整呈现字段映射、同步频率、日志追溯与失败重试机制，<strong>不向真实税务、银行或 ERP 生产接口发起外网请求</strong>。正式交付时替换生产网关与凭据即可接入。
        </div>
      </div>

      <MetricStrip
        items={[
          { label: '已配置集成域', value: `${state.integrations.length} 大系统`, subtext: '覆盖前中后台全链路' },
          { label: '模拟在线通道', value: `${connectedCount}`, tone: 'success', subtext: '本地沙箱心跳正常' },
          { label: '模拟异常/预警', value: `${issueCount}`, tone: issueCount > 0 ? 'warning' : 'default', subtext: '支持演练失败与重试' },
          { label: '已暂停通道', value: `${pausedCount}`, subtext: '按需启停同步任务' },
          { label: '标准字段映射', value: `${totalMappings} 项`, subtext: '主数据/凭证/回单契约' },
          { label: '累计模拟同步日志', value: `${totalLogs} 条`, subtext: '每次触发实时追加' },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 左侧 7 大系统连接器列表 */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">外部系统连接器目录（7）</span>
            <span className="text-[11px] font-mono text-slate-400">MODE: SIMULATED</span>
          </div>
          {state.integrations.map((conn) => {
            const meta = connectorStatusMeta(conn.status);
            const active = selected?.id === conn.id;
            return (
              <button
                key={conn.id}
                type="button"
                onClick={() => setSelectedId(conn.id)}
                className={`w-full text-left px-4 py-3.5 transition-colors flex flex-col gap-1.5 ${
                  active ? 'bg-blue-50/50' : 'bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-blue-700">{conn.domainLabel}</span>
                  <StatusLabel label={meta.label} tone={meta.tone} />
                </div>
                <div className="text-sm font-medium text-slate-900">{conn.name}</div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                  <span className="truncate max-w-[230px]">{conn.endpoint}</span>
                  <span className="shrink-0">最近：{conn.lastSyncAt}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* 右侧连接器详情、字段映射与演练控制 */}
        {selected && (
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-slate-500" />
                    <span className="text-xs font-semibold text-blue-700">{selected.domainLabel}</span>
                    <span className="text-xs font-mono text-slate-400">· 本地模拟连接器</span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 mt-1">{selected.name}</h2>
                </div>
                <StatusLabel
                  label={connectorStatusMeta(selected.status).label}
                  tone={connectorStatusMeta(selected.status).tone}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border-t border-b border-slate-200 py-3.5">
                <div>
                  <div className="text-slate-500">模拟接口端点</div>
                  <div className="font-mono text-slate-900 mt-0.5 break-all">{selected.endpoint}</div>
                </div>
                <div>
                  <div className="text-slate-500">通信协议与鉴权</div>
                  <div className="text-slate-900 mt-0.5">{selected.protocol}</div>
                </div>
                <div>
                  <div className="text-slate-500">同步方向</div>
                  <div className="font-medium text-blue-700 mt-0.5">{selected.syncDirectionLabel}</div>
                </div>
                <div>
                  <div className="text-slate-500">同步频率与策略</div>
                  <div className="text-slate-900 mt-0.5">{selected.syncFrequency}</div>
                </div>
                <div>
                  <div className="text-slate-500">幂等防重主键（Idempotency Key）</div>
                  <div className="font-mono text-slate-900 mt-0.5">{selected.idempotencyKey}</div>
                </div>
                <div>
                  <div className="text-slate-500">数据冲突处理策略</div>
                  <div className="text-slate-900 mt-0.5">{selected.conflictPolicy}</div>
                </div>
                <div>
                  <div className="text-slate-500">最近一次同步时间</div>
                  <div className="font-mono text-slate-900 mt-0.5 tabular-nums">{selected.lastSyncAt}</div>
                </div>
                <div>
                  <div className="text-slate-500">最近幂等批次号</div>
                  <div className="font-mono text-slate-700 mt-0.5">{selected.lastBatchHash || '—'}</div>
                </div>
              </div>

              {selected.lastError && (
                <div className="px-3.5 py-2.5 rounded-md border border-rose-200 bg-rose-50 flex items-start gap-2.5 text-xs text-rose-800">
                  <AlertTriangle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <div className="font-semibold">最近异常报错信息</div>
                    <div className="mt-0.5">{selected.lastError}</div>
                  </div>
                </div>
              )}

              {/* 待人工裁决的数据同步冲突列表 */}
              {selected.pendingConflicts && selected.pendingConflicts.length > 0 && (
                <div className="border border-amber-200 bg-amber-50/50 rounded-md p-3.5 space-y-2.5 text-xs">
                  <div className="font-semibold text-amber-900">
                    数据同步冲突治理（共 {selected.pendingConflicts.length} 条 · 待裁决{' '}
                    {selected.pendingConflicts.filter((c) => c.status === 'open').length} 条）
                  </div>
                  <div className="space-y-2">
                    {selected.pendingConflicts.map((cf) => (
                      <div
                        key={cf.id}
                        className="bg-white border border-amber-200 rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5">
                          <div className="font-medium text-slate-900">
                            {cf.recordCode} · <span className="font-mono text-blue-700">{cf.field}</span>
                          </div>
                          <div className="text-slate-600">
                            本地值：{cf.localValue} <span className="mx-1 text-slate-400">vs</span> 外部值：{cf.remoteValue}
                          </div>
                        </div>
                        {cf.status === 'open' ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => resolveIntegrationConflict(selected.id, cf.id, 'resolved_local')}
                              className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-medium"
                            >
                              保留本地值
                            </button>
                            <button
                              type="button"
                              onClick={() => resolveIntegrationConflict(selected.id, cf.id, 'resolved_remote')}
                              className="px-2.5 py-1 rounded bg-blue-700 text-white hover:bg-blue-800 font-medium"
                            >
                              采纳外部值
                            </button>
                          </div>
                        ) : (
                          <StatusLabel
                            label={cf.status === 'resolved_remote' ? '已采纳外部值' : '已保留本地值'}
                            tone="success"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerIntegrationSync(selected.id, false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-700 text-white shadow-xs hover:bg-teal-800 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{selected.status === 'failed_sim' || selected.status === 'warning_sim' ? '重试同步（恢复正常）' : '立即执行模拟同步'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerIntegrationSync(selected.id, false, true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>幂等重放演练（防重校验）</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerIntegrationSync(selected.id, true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 whitespace-nowrap"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>模拟接口失败</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleIntegrationPause(selected.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  {selected.status === 'paused' ? (
                    <>
                      <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                      <span>恢复通道</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-3.5 h-3.5 text-slate-500" />
                      <span>暂停通道</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 字段映射契约表 */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                数据结构与字段映射契约（{selected.fieldMappings.length} 项）
              </div>
              <table className="w-full text-xs">
                <thead className="bg-white text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium">源系统字段</th>
                    <th className="w-8 px-1 py-2"></th>
                    <th className="text-left px-4 py-2 font-medium">平台业务对象字段</th>
                    <th className="text-left px-4 py-2 font-medium">转换与校验规则</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {selected.fieldMappings.map((m, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-2.5 font-mono text-slate-800">{m.sourceField}</td>
                      <td className="px-1 py-2.5 text-slate-400">
                        <ArrowRight className="w-3.5 h-3.5" />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-blue-700">{m.targetField}</td>
                      <td className="px-4 py-2.5 text-slate-600">{m.transform}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 最近同步日志 */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                同步执行日志（实时记录）
              </div>
              <div className="divide-y divide-slate-200">
                {selected.recentLogs.map((log) => (
                  <div key={log.id} className="px-4 py-3 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-slate-500 tabular-nums">{log.timestamp}</span>
                        <StatusLabel
                          label={log.status === 'success' ? '成功' : log.status === 'failed' ? '失败' : '预警'}
                          tone={log.status === 'success' ? 'success' : log.status === 'failed' ? 'danger' : 'warning'}
                        />
                      </div>
                      <div className="text-slate-700">{log.message}</div>
                    </div>
                    <span className="font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {log.recordsCount} 条记录
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
