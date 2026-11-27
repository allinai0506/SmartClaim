import React from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { formatCNY } from './CommonUI';

export interface BudgetProgressBarProps {
  usedAmount: number;
  reservedAmount?: number;
  totalAmount: number;
  warningThreshold?: number;
  criticalThreshold?: number;
  showHeader?: boolean;
  showStatus?: boolean;
  showBreakdown?: boolean;
  compact?: boolean;
  label?: string;
  className?: string;
}

export const BudgetProgressBar: React.FC<BudgetProgressBarProps> = ({
  usedAmount,
  reservedAmount = 0,
  totalAmount,
  warningThreshold = 75,
  criticalThreshold = 90,
  showHeader = true,
  showStatus = true,
  showBreakdown = false,
  compact = false,
  label = '预算执行率',
  className = '',
}) => {
  const safeTotal = Math.max(1, totalAmount);
  const safeUsed = Math.max(0, usedAmount);
  const safeReserved = Math.max(0, reservedAmount);
  const committedAmount = safeUsed + safeReserved;

  const usedPct = (safeUsed / safeTotal) * 100;
  const reservedPct = (safeReserved / safeTotal) * 100;
  const utilizationPct = (committedAmount / safeTotal) * 100;
  const availableAmount = totalAmount - safeUsed - safeReserved;
  const remainingPct = 100 - utilizationPct;
  const isOverBudget = availableAmount < 0;

  const usedWidth = Math.min(100, usedPct);
  const reservedWidth = Math.min(100 - usedWidth, reservedPct);

  const status: 'over' | 'critical' | 'warning' | 'healthy' =
    utilizationPct > 100
      ? 'over'
      : utilizationPct >= criticalThreshold
      ? 'critical'
      : utilizationPct >= warningThreshold
      ? 'warning'
      : 'healthy';

  const statusMeta = {
    over: {
      text: '已超支',
      textClass: 'text-rose-700',
      pctClass: 'text-rose-700',
      usedFill: '#9f1239',
      reservedFill: '#e11d48',
      Icon: XCircle,
    },
    critical: {
      text: '红线告警',
      textClass: 'text-rose-700',
      pctClass: 'text-rose-700',
      usedFill: '#be123c',
      reservedFill: '#fb7185',
      Icon: XCircle,
    },
    warning: {
      text: '接近阈值',
      textClass: 'text-amber-700',
      pctClass: 'text-amber-700',
      usedFill: '#0f172a',
      reservedFill: '#d97706',
      Icon: AlertTriangle,
    },
    healthy: {
      text: '健康运行',
      textClass: 'text-emerald-700',
      pctClass: 'text-slate-900',
      usedFill: '#0f172a',
      reservedFill: '#2563eb',
      Icon: CheckCircle2,
    },
  }[status];

  const StatusIcon = statusMeta.Icon;
  const barHeight = compact ? 7 : 9;

  return (
    <div className={`w-full ${className}`}>
      {showHeader && (
        <div className="flex items-center justify-between gap-2 mb-1.5 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-slate-500 truncate">{label}</span>
            <span className={`font-mono tabular-nums font-semibold ${statusMeta.pctClass}`}>
              {utilizationPct.toFixed(1)}%
            </span>
          </div>

          {showStatus ? (
            <span
              className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${statusMeta.textClass}`}
            >
              <StatusIcon className="w-3 h-3 shrink-0" />
              <span>{statusMeta.text}</span>
              <span className="text-slate-400 font-mono tabular-nums font-normal">
                · {isOverBudget ? `超 ${Math.abs(remainingPct).toFixed(1)}%` : `余 ${remainingPct.toFixed(1)}%`}
              </span>
            </span>
          ) : (
            <span className={`font-mono tabular-nums whitespace-nowrap ${isOverBudget ? 'text-rose-700 font-semibold' : 'text-slate-500'}`}>
              {isOverBudget ? `超支 ${Math.abs(remainingPct).toFixed(1)}%` : `剩余 ${remainingPct.toFixed(1)}%`}
            </span>
          )}
        </div>
      )}

      {/* Clean SVG progress bar with spent, reserved, and warning/critical threshold notches */}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={Number(utilizationPct.toFixed(1))}
        aria-valuemin={0}
        aria-valuemax={100}
        title={`已核销 ${usedPct.toFixed(1)}% (${formatCNY(safeUsed)}) · 事前占用 ${reservedPct.toFixed(1)}% (${formatCNY(safeReserved)}) · 总额 ${formatCNY(totalAmount)}`}
        className="w-full"
      >
        <svg
          viewBox={`0 0 100 ${barHeight}`}
          preserveAspectRatio="none"
          className="w-full block rounded-full overflow-hidden"
          height={barHeight}
        >
          {/* Remaining track */}
          <rect x={0} y={0} width={100} height={barHeight} fill="#e2e8f0" />

          {/* Settled / spent segment */}
          {usedWidth > 0 && (
            <rect
              x={0}
              y={0}
              width={usedWidth}
              height={barHeight}
              fill={statusMeta.usedFill}
            />
          )}

          {/* Pre-approved / reserved segment */}
          {reservedWidth > 0 && (
            <rect
              x={usedWidth}
              y={0}
              width={reservedWidth}
              height={barHeight}
              fill={statusMeta.reservedFill}
            />
          )}

          {/* Warning threshold marker */}
          <line
            x1={warningThreshold}
            y1={0}
            x2={warningThreshold}
            y2={barHeight}
            stroke="#f59e0b"
            strokeWidth={0.7}
            vectorEffect="non-scaling-stroke"
          />

          {/* Critical threshold marker */}
          <line
            x1={criticalThreshold}
            y1={0}
            x2={criticalThreshold}
            y2={barHeight}
            stroke="#dc2626"
            strokeWidth={0.8}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>

      {showBreakdown && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span
                className={`w-2 h-2 rounded-xs inline-block ${
                  status === 'critical' || status === 'over' ? 'bg-rose-700' : 'bg-slate-900'
                }`}
              />
              <span className="font-sans">已核销</span>
              <span className="text-slate-700 font-medium">{usedPct.toFixed(1)}%</span>
            </span>
            {safeReserved > 0 && (
              <span className="inline-flex items-center gap-1">
                <span
                  className={`w-2 h-2 rounded-xs inline-block ${
                    status === 'critical' || status === 'over'
                      ? 'bg-rose-400'
                      : status === 'warning'
                      ? 'bg-amber-600'
                      : 'bg-blue-600'
                  }`}
                />
                <span className="font-sans">占用</span>
                <span className="text-slate-700 font-medium">{reservedPct.toFixed(1)}%</span>
              </span>
            )}
          </div>
          <span className="text-slate-400">
            {formatCNY(committedAmount)} / {formatCNY(totalAmount)}
          </span>
        </div>
      )}
    </div>
  );
};
