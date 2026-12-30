import {
  Bell,
  CheckCircle2,
  ClipboardList,
  Cpu,
  HardDrive,
  MemoryStick,
  RefreshCw,
  Server as ServerIcon,
  ServerOff,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState, ErrorState, LoadingState } from '../components/FeedbackStates';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import type { DashboardSummary, PageKey } from '../types';
import { formatPercent, formatShortTime, formatTimestamp, formatUptime } from '../utils/format';

interface DashboardProps {
  data: DashboardSummary | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onNavigate: (page: PageKey) => void;
}

function MetricChart({
  title,
  color,
  data,
  currentValue,
}: {
  title: string;
  color: string;
  data: Array<{ time: string; value: number }>;
  currentValue: number | null;
}) {
  const gradientId = `grad-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const chartData = data.map((p) => ({
    label: formatShortTime(p.time),
    value: p.value,
  }));

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
        <span className="text-sm font-semibold text-slate-900 tabular-nums">
          {formatPercent(currentValue)}
        </span>
      </div>
      {chartData.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-xs text-slate-400">
          Waiting for metric samples...
        </div>
      ) : (
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 4, right: 6, left: -22, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={color} stopOpacity={0.22} />
                  <stop offset="95%" stopColor={color} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#64748b' }}
                tickLine={false}
                axisLine={{ stroke: '#e2e8f0' }}
                interval="preserveStartEnd"
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 10, fill: '#64748b' }}
                tickLine={false}
                axisLine={false}
                unit="%"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: 'none',
                  borderRadius: '6px',
                  color: '#f8fafc',
                  fontSize: '12px',
                }}
                formatter={(val: number) => [`${val.toFixed(1)}%`, title]}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={color}
                strokeWidth={2}
                fillOpacity={1}
                fill={`url(#${gradientId})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function Dashboard({ data, loading, error, onRefresh, onNavigate }: DashboardProps) {
  if (loading && !data) {
    return <LoadingState message="Collecting live infrastructure metrics..." />;
  }
  if (error && !data) {
    return <ErrorState message={error} onRetry={onRefresh} />;
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">
            Real-time host telemetry refreshes automatically every 5 seconds.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Now
        </button>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Servers"
          value={data.total_servers}
          subtitle={`${data.online_servers} online • ${data.offline_servers} offline`}
          icon={ServerIcon}
        />
        <StatCard
          label="Online / Offline"
          value={`${data.online_servers} / ${data.offline_servers}`}
          subtitle="Remote hosts require an agent"
          icon={data.offline_servers > 0 ? ServerOff : ServerIcon}
          tone={data.offline_servers > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Active Alerts"
          value={data.active_alerts}
          subtitle="Active or acknowledged"
          icon={Bell}
          tone={data.active_alerts > 0 ? 'danger' : 'success'}
        />
        <StatCard
          label="Incidents"
          value={data.open_incidents}
          subtitle={`${data.resolved_incidents} resolved / closed`}
          icon={data.open_incidents > 0 ? ClipboardList : CheckCircle2}
          tone={data.open_incidents > 0 ? 'warning' : 'success'}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Avg CPU Utilization"
          value={formatPercent(data.average_cpu_percent)}
          subtitle="Monitored hosts only"
          icon={Cpu}
          tone={
            (data.average_cpu_percent ?? 0) > 95
              ? 'danger'
              : (data.average_cpu_percent ?? 0) > 85
              ? 'warning'
              : 'default'
          }
        />
        <StatCard
          label="Avg Memory Utilization"
          value={formatPercent(data.average_memory_percent)}
          subtitle="Monitored hosts only"
          icon={MemoryStick}
          tone={
            (data.average_memory_percent ?? 0) > 95
              ? 'danger'
              : (data.average_memory_percent ?? 0) > 85
              ? 'warning'
              : 'default'
          }
        />
        <StatCard
          label="Avg Disk Utilization"
          value={formatPercent(data.average_disk_percent)}
          subtitle="Primary system volume"
          icon={HardDrive}
          tone={
            (data.average_disk_percent ?? 0) > 95
              ? 'danger'
              : (data.average_disk_percent ?? 0) > 85
              ? 'warning'
              : 'default'
          }
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MetricChart
          title="CPU Usage"
          color="#2563eb"
          data={data.cpu_history}
          currentValue={data.average_cpu_percent}
        />
        <MetricChart
          title="Memory Usage"
          color="#059669"
          data={data.memory_history}
          currentValue={data.average_memory_percent}
        />
        <MetricChart
          title="Disk Usage"
          color="#d97706"
          data={data.disk_history}
          currentValue={data.average_disk_percent}
        />
      </div>

      {/* Server Health Overview */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">Server Health Overview</h3>
          <button
            type="button"
            onClick={() => onNavigate('servers')}
            className="text-xs font-medium text-blue-600 hover:text-blue-700"
          >
            Manage Servers &rarr;
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Server</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium">IP Address</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">CPU</th>
                <th className="px-4 py-2.5 font-medium">RAM</th>
                <th className="px-4 py-2.5 font-medium">Disk</th>
                <th className="px-4 py-2.5 font-medium">Uptime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.servers.map((srv) => (
                <tr key={srv.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{srv.name}</div>
                    <div className="text-xs text-slate-500">{srv.operating_system}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {srv.monitoring_enabled ? (
                      <span className="rounded bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                        Local (psutil)
                      </span>
                    ) : (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                        Manual / No Agent
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{srv.ip_address}</td>
                  <td className="px-4 py-3">
                    <StatusBadge value={srv.status} />
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-700">
                    {formatPercent(srv.cpu_percent)}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-700">
                    {formatPercent(srv.memory_percent)}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-700">
                    {formatPercent(srv.disk_percent)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {formatUptime(srv.uptime_seconds)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Alerts & Recent Incidents */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h3 className="text-sm font-semibold text-slate-900">Recent Alerts</h3>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              View All &rarr;
            </button>
          </div>
          <div className="p-4">
            {data.recent_alerts.length === 0 ? (
              <EmptyState
                title="No alerts recorded"
                description="All monitored metrics and hosts are currently within configured thresholds."
              />
            ) : (
              <ul className="divide-y divide-slate-200">
                {data.recent_alerts.map((alert) => (
                  <li key={alert.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge value={alert.severity} />
                          <StatusBadge value={alert.status} />
                          <span className="text-xs font-medium text-slate-700">
                            {alert.server_name}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{alert.description}</p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          {formatTimestamp(alert.updated_at)}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h3 className="text-sm font-semibold text-slate-900">Recent Incidents</h3>
            <button
              type="button"
              onClick={() => onNavigate('incidents')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              Manage Incidents &rarr;
            </button>
          </div>
          <div className="p-4">
            {data.recent_incidents.length === 0 ? (
              <EmptyState
                title="No incidents yet"
                description="Create an incident manually or escalate one directly from the Alerts page."
              />
            ) : (
              <ul className="divide-y divide-slate-200">
                {data.recent_incidents.map((inc) => (
                  <li key={inc.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          INC-{inc.id} &middot; {inc.title}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <StatusBadge value={inc.priority} />
                          <StatusBadge value={inc.status} />
                          {inc.assigned_to && (
                            <span className="text-xs text-slate-500">
                              Assigned: {inc.assigned_to}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">
                          {formatTimestamp(inc.updated_at)}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
