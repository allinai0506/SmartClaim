import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, ShieldAlert } from 'lucide-react';
import { StatusLabel, formatCNY } from '../ui/CommonUI';
import { Budget, Organization } from '../../types/domain';

interface DepartmentBudgetUtilizationProps {
  budgets: Budget[];
  organizations: Organization[];
  selectedBudgetId?: string;
  onSelectBudget?: (budgetId: string) => void;
  title?: string;
  subtitle?: string;
  actionLabel?: string;
  onActionClick?: () => void;
}

interface DeptUtilizationRow {
  id: string;
  code: string;
  period: string;
  fullName: string;
  shortName: string;
  totalAmount: number;
  usedAmount: number;
  reservedAmount: number;
  availableAmount: number;
  usedPct: number;
  reservedPct: number;
  utilizationPct: number;
  remainingPct: number;
  usedBarPct: number;
  reservedBarPct: number;
  remainingBarPct: number;
  status: 'critical' | 'warning' | 'healthy';
}

interface ThresholdPreset {
  id: 'standard' | 'strict';
  label: string;
  warningPct: number;
  criticalPct: number;
}

const THRESHOLD_PRESETS: ThresholdPreset[] = [
  { id: 'standard', label: '标准阈值 (75% / 90%)', warningPct: 75, criticalPct: 90 },
  { id: 'strict', label: '严格管控 (70% / 85%)', warningPct: 70, criticalPct: 85 },
];

const UtilizationTooltip: React.FC<{
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: DeptUtilizationRow }>;
  warningPct: number;
  criticalPct: number;
}> = ({ active, payload, warningPct, criticalPct }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const minRemainingCritical = 100 - criticalPct;
  const minRemainingWarning = 100 - warningPct;

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-lg p-3.5 text-xs min-w-[240px]">
      <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100">
        <div>
          <div className="font-semibold text-slate-900">{row.fullName}</div>
          <div className="text-[11px] text-slate-400 font-mono mt-0.5">
            {row.code} · {row.period}
          </div>
        </div>
        <StatusLabel
          label={
            row.status === 'critical'
              ? '红线告警'
              : row.status === 'warning'
              ? '接近阈值'
              : '健康运行'
          }
          tone={
            row.status === 'critical'
              ? 'danger'
              : row.status === 'warning'
              ? 'warning'
              : 'success'
          }
        />
      </div>

      <div className="mt-2.5 space-y-1.5 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-slate-500">综合执行率 (核销+占用)</span>
          <span
            className={`font-semibold ${
              row.status === 'critical'
                ? 'text-rose-700'
                : row.status === 'warning'
                ? 'text-amber-700'
                : 'text-slate-900'
            }`}
          >
            {row.utilizationPct.toFixed(1)}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-slate-500 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-slate-900 inline-block" />
            已核销支出
          </span>
          <span className="text-slate-800">
            {formatCNY(row.usedAmount)} ({row.usedPct.toFixed(1)}%)
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-slate-500 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-blue-600 inline-block" />
            事前占用锁定
          </span>
          <span className="text-blue-700">
            {formatCNY(row.reservedAmount)} ({row.reservedPct.toFixed(1)}%)
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1.5 border-t border-slate-100">
          <span className="font-sans text-slate-600 font-medium">剩余可用额度</span>
          <span
            className={`font-semibold ${
              row.remainingPct <= minRemainingCritical
                ? 'text-rose-700'
                : row.remainingPct <= minRemainingWarning
                ? 'text-amber-700'
                : 'text-emerald-700'
            }`}
          >
            {formatCNY(row.availableAmount)} ({row.remainingPct < 0 ? `超支 ${Math.abs(row.remainingPct).toFixed(1)}%` : `${row.remainingPct.toFixed(1)}%`})
          </span>
        </div>
      </div>

      <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
        <span>预算总额 {formatCNY(row.totalAmount)}</span>
        <span>红线剩余阈值 ≤{minRemainingCritical}%</span>
      </div>
    </div>
  );
};

export const DepartmentBudgetUtilization: React.FC<DepartmentBudgetUtilizationProps> = ({
  budgets,
  organizations,
  selectedBudgetId,
  onSelectBudget,
  title = '各部门预算执行进度与剩余阈值监控',
  subtitle = '按部门实时聚合已核销与事前占用进度，对照预警线与红线剩余阈值识别高风险部门。',
  actionLabel,
  onActionClick,
}) => {
  const [presetId, setPresetId] = useState<'standard' | 'strict'>('standard');

  const preset =
    THRESHOLD_PRESETS.find((p) => p.id === presetId) || THRESHOLD_PRESETS[0];
  const minRemainingWarning = 100 - preset.warningPct;
  const minRemainingCritical = 100 - preset.criticalPct;

  const rows = useMemo<DeptUtilizationRow[]>(() => {
    const deptOnly = budgets.filter((b) => b.dimension === 'department');
    const source = deptOnly.length > 0 ? deptOnly : budgets;

    return source
      .map((b) => {
        const org = organizations.find((o) => o.id === b.departmentId);
        const fullName = org?.name || b.name;
        const shortName = fullName
          .replace(/（.*?）|\(.*?\)/g, '')
          .replace('中心', '')
          .replace('部', '');

        const total = Math.max(1, b.totalAmount);
        const usedPct = (b.usedAmount / total) * 100;
        const reservedPct = (b.reservedAmount / total) * 100;
        const utilizationPct = usedPct + reservedPct;
        const availableAmount = b.totalAmount - b.usedAmount - b.reservedAmount;
        const remainingPct = 100 - utilizationPct;

        const usedBarPct = Math.min(100, Math.max(0, usedPct));
        const reservedBarPct = Math.min(100 - usedBarPct, Math.max(0, reservedPct));
        const remainingBarPct = Math.max(0, 100 - usedBarPct - reservedBarPct);

        const status: DeptUtilizationRow['status'] =
          utilizationPct >= preset.criticalPct
            ? 'critical'
            : utilizationPct >= preset.warningPct
            ? 'warning'
            : 'healthy';

        return {
          id: b.id,
          code: b.code,
          period: b.period,
          fullName,
          shortName: shortName || fullName,
          totalAmount: b.totalAmount,
          usedAmount: b.usedAmount,
          reservedAmount: b.reservedAmount,
          availableAmount,
          usedPct,
          reservedPct,
          utilizationPct,
          remainingPct,
          usedBarPct: Number(usedBarPct.toFixed(2)),
          reservedBarPct: Number(reservedBarPct.toFixed(2)),
          remainingBarPct: Number(remainingBarPct.toFixed(2)),
          status,
        };
      })
      .sort((a, b) => b.utilizationPct - a.utilizationPct);
  }, [budgets, organizations, preset.criticalPct, preset.warningPct]);

  const summary = useMemo(() => {
    const total = rows.reduce((s, r) => s + r.totalAmount, 0);
    const used = rows.reduce((s, r) => s + r.usedAmount, 0);
    const reserved = rows.reduce((s, r) => s + r.reservedAmount, 0);
    const overallUtilizationPct = total > 0 ? ((used + reserved) / total) * 100 : 0;
    const criticalCount = rows.filter((r) => r.status === 'critical').length;
    const warningCount = rows.filter((r) => r.status === 'warning').length;
    return {
      overallUtilizationPct,
      overallRemainingPct: Math.max(0, 100 - overallUtilizationPct),
      criticalCount,
      warningCount,
    };
  }, [rows]);

  const handleBarClick = (entry: unknown) => {
    if (!onSelectBudget || !entry || typeof entry !== 'object') return;
    const candidate = entry as { id?: string; payload?: { id?: string } };
    const id = candidate.id || candidate.payload?.id;
    if (id) {
      onSelectBudget(id);
    }
  };

  const chartHeight = Math.max(190, rows.length * 46 + 44);

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* 顶部标题与阈值档位切换 */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              整体执行 {summary.overallUtilizationPct.toFixed(1)}% · 剩余{' '}
              {summary.overallRemainingPct.toFixed(1)}%
            </span>
            {summary.criticalCount > 0 && (
              <>
                <span className="text-xs text-slate-400">·</span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{summary.criticalCount} 个部门触及红线</span>
                </span>
              </>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            className="inline-flex items-center p-0.5 bg-slate-100 rounded-md"
            role="group"
            aria-label="阈值管控标准"
          >
            {THRESHOLD_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPresetId(item.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  presetId === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {actionLabel && onActionClick && (
            <button
              type="button"
              onClick={onActionClick}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>{actionLabel}</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          )}
        </div>
      </div>

      {/* 图例与阈值说明 */}
      <div className="px-5 pt-4 pb-1 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 inline-block" />
            <span>已核销占比</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
            <span>事前占用占比</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-600 inline-block" />
            <span>红线超限区</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 inline-block" />
            <span>剩余可用空间</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-amber-700">
            <span className="w-3.5 border-t-2 border-dashed border-amber-500 inline-block" />
            <span>
              预警线 {preset.warningPct}% (剩余 ≤{minRemainingWarning}%)
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-700">
            <span className="w-3.5 border-t-2 border-dashed border-rose-600 inline-block" />
            <span>
              红线 {preset.criticalPct}% (剩余 ≤{minRemainingCritical}%)
            </span>
          </span>
        </div>
      </div>

      {/* Recharts 100% 水平堆叠进度指示图 */}
      <div className="px-5 pt-2 pb-4">
        {rows.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">暂无部门预算数据</div>
        ) : (
          <div style={{ height: chartHeight }} className="w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rows}
                layout="vertical"
                margin={{ top: 22, right: 24, left: 8, bottom: 4 }}
                barCategoryGap="28%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  ticks={[0, 25, 50, preset.warningPct, preset.criticalPct, 100]}
                  tickFormatter={(v: number) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  dataKey="shortName"
                  type="category"
                  width={108}
                  tick={{ fontSize: 12, fill: '#1e293b', fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  content={
                    <UtilizationTooltip
                      warningPct={preset.warningPct}
                      criticalPct={preset.criticalPct}
                    />
                  }
                />

                <Bar
                  dataKey="usedBarPct"
                  name="已核销占比"
                  stackId="progress"
                  barSize={18}
                  radius={[3, 0, 0, 3]}
                  onClick={handleBarClick}
                  className={onSelectBudget ? 'cursor-pointer' : undefined}
                >
                  {rows.map((row) => (
                    <Cell
                      key={`used-${row.id}`}
                      fill={row.status === 'critical' ? '#be123c' : '#0f172a'}
                    />
                  ))}
                </Bar>

                <Bar
                  dataKey="reservedBarPct"
                  name="事前占用占比"
                  stackId="progress"
                  barSize={18}
                  onClick={handleBarClick}
                  className={onSelectBudget ? 'cursor-pointer' : undefined}
                >
                  {rows.map((row) => (
                    <Cell
                      key={`res-${row.id}`}
                      fill={
                        row.status === 'critical'
                          ? '#fb7185'
                          : row.status === 'warning'
                          ? '#2563eb'
                          : '#3b82f6'
                      }
                    />
                  ))}
                </Bar>

                <Bar
                  dataKey="remainingBarPct"
                  name="剩余可用占比"
                  stackId="progress"
                  barSize={18}
                  radius={[0, 3, 3, 0]}
                  onClick={handleBarClick}
                  className={onSelectBudget ? 'cursor-pointer' : undefined}
                >
                  {rows.map((row) => (
                    <Cell key={`rem-${row.id}`} fill="#e2e8f0" />
                  ))}
                </Bar>

                <ReferenceLine
                  x={preset.warningPct}
                  stroke="#d97706"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  label={{
                    value: `预警 ${preset.warningPct}%`,
                    position: 'top',
                    fill: '#b45309',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
                <ReferenceLine
                  x={preset.criticalPct}
                  stroke="#dc2626"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  label={{
                    value: `红线 ${preset.criticalPct}%`,
                    position: 'top',
                    fill: '#b91c1c',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 部门剩余阈值明细表（单层平面 hairline 分隔） */}
      <div className="border-t border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <th className="px-5 py-2.5 font-medium">部门与预算编码</th>
              <th className="px-4 py-2.5 font-medium text-right">执行进度 (已核销 / 占用)</th>
              <th className="px-4 py-2.5 font-medium text-right">剩余可用额度</th>
              <th className="px-4 py-2.5 font-medium text-right">剩余占比与阈值距离</th>
              <th className="px-5 py-2.5 font-medium text-right">阈值状态</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const isSelected = selectedBudgetId === row.id;
              const gapToCritical = row.remainingPct - minRemainingCritical;
              const gapToWarning = row.remainingPct - minRemainingWarning;

              const thresholdNote =
                row.status === 'critical'
                  ? `已击穿红线 ${Math.abs(gapToCritical).toFixed(1)}%`
                  : row.status === 'warning'
                  ? `距红线仅余 ${gapToCritical.toFixed(1)}%`
                  : `距预警余量 ${gapToWarning.toFixed(1)}%`;

              return (
                <tr
                  key={row.id}
                  onClick={() => onSelectBudget?.(row.id)}
                  className={`transition-colors ${
                    onSelectBudget ? 'cursor-pointer' : ''
                  } ${
                    isSelected
                      ? 'bg-slate-50'
                      : 'hover:bg-slate-50/70'
                  }`}
                >
                  <td className="px-5 py-3">
                    <div className="font-medium text-slate-900">{row.fullName}</div>
                    <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                      {row.code} · {row.period} · 总额 {formatCNY(row.totalAmount)}
                    </div>
                  </td>

                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    <div
                      className={`font-semibold ${
                        row.status === 'critical'
                          ? 'text-rose-700'
                          : row.status === 'warning'
                          ? 'text-amber-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {row.utilizationPct.toFixed(1)}%
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      核销 {row.usedPct.toFixed(1)}% · 占用 {row.reservedPct.toFixed(1)}%
                    </div>
                  </td>

                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    <div
                      className={`font-semibold ${
                        row.availableAmount <= 5000
                          ? 'text-rose-700'
                          : row.status === 'warning'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatCNY(row.availableAmount)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      已用+占用 {formatCNY(row.usedAmount + row.reservedAmount)}
                    </div>
                  </td>

                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    <div className={`font-semibold ${row.remainingPct < 0 ? 'text-rose-700' : 'text-slate-900'}`}>
                      {row.remainingPct < 0 ? `超支 ${Math.abs(row.remainingPct).toFixed(1)}%` : `剩余 ${row.remainingPct.toFixed(1)}%`}
                    </div>
                    <div
                      className={`text-[11px] font-sans mt-0.5 ${
                        row.status === 'critical'
                          ? 'text-rose-700 font-medium'
                          : row.status === 'warning'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {thresholdNote}
                    </div>
                  </td>

                  <td className="px-5 py-3 text-right">
                    <StatusLabel
                      label={
                        row.status === 'critical'
                          ? '红线告警'
                          : row.status === 'warning'
                          ? '接近阈值'
                          : '健康运行'
                      }
                      tone={
                        row.status === 'critical'
                          ? 'danger'
                          : row.status === 'warning'
                          ? 'warning'
                          : 'success'
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
