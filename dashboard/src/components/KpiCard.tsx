import React from 'react';
import { CheckCircle2, AlertTriangle, XOctagon, Info } from 'lucide-react';
import type { KpiItem } from '../types/analytics';

interface KpiCardProps {
  kpi: KpiItem;
}

export const KpiCard: React.FC<KpiCardProps> = ({ kpi }) => {
  const statusStyles = {
    good: {
      badge: 'bg-emerald-500/12 text-emerald-500 border-emerald-500/25',
      stripe: 'bg-emerald-500',
      Icon: CheckCircle2,
      label: 'On Track',
    },
    warning: {
      badge: 'bg-amber-500/12 text-amber-500 border-amber-500/25',
      stripe: 'bg-amber-500',
      Icon: AlertTriangle,
      label: 'Watch',
    },
    critical: {
      badge: 'bg-rose-500/12 text-rose-500 border-rose-500/25',
      stripe: 'bg-rose-500',
      Icon: XOctagon,
      label: 'Action',
    },
  }[kpi.status];

  const StatusIcon = statusStyles.Icon;

  return (
    <div className="surface-card rounded-xl overflow-hidden flex flex-col justify-between transition-all hover:-translate-y-0.5">
      <div className={`h-1 w-full ${statusStyles.stripe}`} />

      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider font-mono-num" style={{ color: 'var(--text-muted)' }}>
              KPI #{kpi.id} • {kpi.cadence}
            </span>
            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border whitespace-nowrap ${statusStyles.badge}`}>
              <StatusIcon className="h-3 w-3" />
              {statusStyles.label}
            </span>
          </div>

          <h4 className="text-xs font-semibold leading-snug mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            {kpi.name}
          </h4>

          <div className="text-xl sm:text-2xl font-display font-extrabold font-mono-num tracking-tight">
            {kpi.display}
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t flex items-center justify-between gap-2 text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-1.5">
            <span style={{ color: 'var(--text-muted)' }}>Target:</span>
            <span className="font-semibold font-mono-num" style={{ color: 'var(--accent-primary)' }}>
              {kpi.target}
            </span>
          </div>
          <span
            title={`Formula: ${kpi.formula}`}
            className="p-1 rounded hover:bg-sky-500/10 cursor-help transition"
            style={{ color: 'var(--text-muted)' }}
          >
            <Info className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </div>
  );
};
