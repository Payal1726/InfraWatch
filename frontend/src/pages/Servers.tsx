import { useEffect, useState, type FormEvent } from 'react';
import { Info, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorState, LoadingState } from '../components/FeedbackStates';
import { StatusBadge } from '../components/StatusBadge';
import type { Server } from '../types';
import { formatPercent, formatTimestamp, formatUptime } from '../utils/format';

export function Servers() {
  const [servers, setServers] = useState<Server[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Server | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [form, setForm] = useState({
    name: '',
    hostname: '',
    ip_address: '',
    operating_system: 'Linux Ubuntu 22.04',
    environment: 'Production',
    notes: '',
  });

  const loadServers = async () => {
    try {
      setError(null);
      const list = await api.getServers();
      setServers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load servers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadServers();
    const timer = setInterval(loadServers, 5000);
    return () => clearInterval(timer);
  }, []);

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await api.createServer(form);
      setShowAdd(false);
      setForm({
        name: '',
        hostname: '',
        ip_address: '',
        operating_system: 'Linux Ubuntu 22.04',
        environment: 'Production',
        notes: '',
      });
      setFeedback({ type: 'ok', text: 'Remote server added to inventory (agent not configured).' });
      await loadServers();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Registration failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshLocal = async (srv: Server) => {
    setBusy(true);
    try {
      await api.refreshServer(srv.id);
      setFeedback({ type: 'ok', text: `Collected fresh psutil metrics from ${srv.name}.` });
      await loadServers();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Refresh failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.deleteServer(deleteTarget.id);
      setFeedback({ type: 'ok', text: `Removed server '${deleteTarget.name}'.` });
      setDeleteTarget(null);
      await loadServers();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    } finally {
      setBusy(false);
    }
  };

  const filtered = servers.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.hostname.toLowerCase().includes(q) ||
      s.ip_address.toLowerCase().includes(q) ||
      s.environment.toLowerCase().includes(q)
    );
  });

  if (loading) return <LoadingState message="Loading server inventory..." />;
  if (error) return <ErrorState message={error} onRetry={loadServers} />;

  return (
    <div className="space-y-5">
      {/* Honest remote monitoring notice */}
      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <div>
          <span className="font-semibold">Monitoring Scope:</span> The machine hosting the
          InfraWatch backend is monitored in real time using <code className="rounded bg-blue-100 px-1">psutil</code>.
          Manually registered remote servers are stored for inventory tracking only — real-time
          remote telemetry requires installing a monitoring agent or configuring a secure connection (e.g., SSH/SNMP).
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-md border px-4 py-2.5 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="ml-2 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, hostname, IP..."
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Register Server
        </button>
      </div>

      {/* Server cards */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No matching servers"
          description="Try clearing the search query or register a new remote server."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((srv) => (
            <div key={srv.id} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-900">{srv.name}</h3>
                    <StatusBadge value={srv.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {srv.hostname} &middot; <span className="font-mono">{srv.ip_address}</span> &middot;{' '}
                    {srv.environment}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {srv.monitoring_enabled && (
                    <button
                      type="button"
                      onClick={() => handleRefreshLocal(srv)}
                      disabled={busy}
                      title="Poll local metrics now"
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 hover:text-blue-600 disabled:opacity-50"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </button>
                  )}
                  {srv.server_type !== 'local' && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(srv)}
                      title="Remove server"
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded bg-slate-50 p-2.5">
                  <p className="text-slate-500">CPU</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                    {formatPercent(srv.cpu_percent)}
                  </p>
                </div>
                <div className="rounded bg-slate-50 p-2.5">
                  <p className="text-slate-500">RAM</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                    {formatPercent(srv.memory_percent)}
                  </p>
                  {srv.memory_total_gb != null && (
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {srv.memory_available_gb?.toFixed(1)} / {srv.memory_total_gb.toFixed(1)} GB free
                    </p>
                  )}
                </div>
                <div className="rounded bg-slate-50 p-2.5">
                  <p className="text-slate-500">Disk</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                    {formatPercent(srv.disk_percent)}
                  </p>
                  {srv.disk_total_gb != null && (
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {srv.disk_free_gb?.toFixed(1)} / {srv.disk_total_gb.toFixed(1)} GB free
                    </p>
                  )}
                </div>
                <div className="rounded bg-slate-50 p-2.5">
                  <p className="text-slate-500">Uptime</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900">
                    {formatUptime(srv.uptime_seconds)}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>OS: {srv.operating_system}</span>
                <span>
                  {srv.monitoring_enabled
                    ? `Last seen: ${formatTimestamp(srv.last_seen)}`
                    : 'Agent not configured — no live metrics'}
                </span>
              </div>
              {srv.notes && !srv.monitoring_enabled && (
                <p className="mt-2 text-xs text-amber-700">{srv.notes}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Register modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Register Remote Server</h2>
              <button type="button" onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Adds the host to inventory with status Offline. Real-time telemetry requires an installed monitoring agent.
            </p>
            <form onSubmit={handleRegister} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Display Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Web Server 01"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Environment</label>
                  <select
                    value={form.environment}
                    onChange={(e) => setForm({ ...form, environment: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option>Production</option>
                    <option>Staging</option>
                    <option>Development</option>
                    <option>Local</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Hostname *</label>
                  <input
                    required
                    value={form.hostname}
                    onChange={(e) => setForm({ ...form, hostname: e.target.value })}
                    placeholder="web-01.internal"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">IP Address *</label>
                  <input
                    required
                    value={form.ip_address}
                    onChange={(e) => setForm({ ...form, ip_address: e.target.value })}
                    placeholder="192.168.1.25"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Operating System</label>
                <input
                  value={form.operating_system}
                  onChange={(e) => setForm({ ...form, operating_system: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional role or agent configuration notes"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {busy ? 'Registering...' : 'Register'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Server"
        message={`Remove '${deleteTarget?.name ?? ''}' from inventory? Associated historical records will also be deleted.`}
        confirmLabel="Remove Server"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        busy={busy}
      />
    </div>
  );
}
