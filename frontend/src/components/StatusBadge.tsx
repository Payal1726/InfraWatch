interface StatusBadgeProps {
  value: string;
}

const STYLES: Record<string, string> = {
  // Server / Network statuses
  Healthy: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Reachable: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',

  Warning: 'bg-amber-50 text-amber-700 border-amber-200',
  Acknowledged: 'bg-amber-50 text-amber-700 border-amber-200',
  'In Progress': 'bg-amber-50 text-amber-700 border-amber-200',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200',

  Critical: 'bg-red-50 text-red-700 border-red-200',
  Unreachable: 'bg-red-50 text-red-700 border-red-200',
  Active: 'bg-red-50 text-red-700 border-red-200',
  High: 'bg-orange-50 text-orange-700 border-orange-200',

  Offline: 'bg-slate-100 text-slate-600 border-slate-200',
  Closed: 'bg-slate-100 text-slate-600 border-slate-200',
  Low: 'bg-slate-100 text-slate-600 border-slate-200',
  Open: 'bg-blue-50 text-blue-700 border-blue-200',
};

const DOTS: Record<string, string> = {
  Healthy: 'bg-emerald-500',
  Reachable: 'bg-emerald-500',
  Resolved: 'bg-emerald-500',
  Warning: 'bg-amber-500',
  Acknowledged: 'bg-amber-500',
  'In Progress': 'bg-amber-500',
  Medium: 'bg-amber-500',
  Critical: 'bg-red-500',
  Unreachable: 'bg-red-500',
  Active: 'bg-red-500',
  High: 'bg-orange-500',
  Offline: 'bg-slate-400',
  Closed: 'bg-slate-400',
  Low: 'bg-slate-400',
  Open: 'bg-blue-500',
};

export function StatusBadge({ value }: StatusBadgeProps) {
  const cls = STYLES[value] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  const dot = DOTS[value] ?? 'bg-slate-400';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {value}
    </span>
  );
}
