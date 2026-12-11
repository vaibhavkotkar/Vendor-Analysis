import React from 'react';
import { CheckCircle2, AlertTriangle, XOctagon, Info } from 'lucide-react';
import type { KpiItem } from '../types/analytics';

interface KpiCardProps {
  kpi: KpiItem;
}

export const KpiCard: React.FC<KpiCardProps> = ({ kpi }) => {
  const statusStyles = {
    good: {
      badge: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
      bar: 'bg-emerald-500',
      Icon: CheckCircle2,
      label: 'On Track',
    },
    warning: {
      badge: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
      bar: 'bg-amber-500',
      Icon: AlertTriangle,
      label: 'Watch',
    },
    critical: {
      badge: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
      bar: 'bg-rose-500',
      Icon: XOctagon,
      label: 'Action Needed',
    },
  }[kpi.status];

  const StatusIcon = statusStyles.Icon;

  return (
    <div className="surface-card rounded-2xl p-4 flex flex-col justify-between transition-transform hover:-translate-y-0.5">
      <div>
        <div className="flex items-start justify-between gap-2 mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md surface-elevated" style={{ color: 'var(--text-muted)' }}>
            KPI #{kpi.id} • {kpi.cadence}
          </span>
          <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${statusStyles.badge}`}>
            <StatusIcon className="h-3 w-3" />
            {statusStyles.label}
          </span>
        </div>

        <h4 className="text-sm font-semibold leading-snug mb-1.5" style={{ color: 'var(--text-secondary)' }}>
          {kpi.name}
        </h4>

        <div className="text-2xl font-display font-extrabold font-mono-num tracking-tight mb-2">
          {kpi.display}
        </div>
      </div>

      <div className="pt-2.5 border-t space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center justify-between text-xs">
          <span style={{ color: 'var(--text-muted)' }}>BRD Target:</span>
          <span className="font-semibold font-mono-num" style={{ color: 'var(--accent-primary)' }}>
            {kpi.target}
          </span>
        </div>
        <div className="flex items-center justify-between text-[11px]" title={kpi.formula}>
          <span className="inline-flex items-center gap-1 truncate max-w-[200px]" style={{ color: 'var(--text-muted)' }}>
            <Info className="h-3 w-3 shrink-0" />
            <span className="truncate">{kpi.formula}</span>
          </span>
        </div>
      </div>
    </div>
  );
};
