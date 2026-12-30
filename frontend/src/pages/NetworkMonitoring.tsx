import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorState, LoadingState } from '../components/FeedbackStates';
import { StatusBadge } from '../components/StatusBadge';
import type { NetworkCheck } from '../types';
import { formatTimestamp } from '../utils/format';

export function NetworkMonitoring() {
  const [checks, setChecks] = useState<NetworkCheck[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showFailedOnly, setShowFailedOnly] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NetworkCheck | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [host, setHost] = useState('');
  const [label, setLabel] = useState('');
  const [port, setPort] = useState('');

  const loadChecks = async () => {
    try {
      setError(null);
      const list = await api.getNetworkChecks(150);
      setChecks(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load network checks.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadChecks();
  }, []);

  const handleAddAndCheck = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const parsedPort = port.trim() ? Number(port.trim()) : null;
      const result = await api.createNetworkCheck({
        host: host.trim(),
        label: label.trim() || undefined,
        port: parsedPort,
        is_monitored_host: true,
      });
      setHost('');
      setLabel('');
      setPort('');
      setFeedback({
        type: result.is_reachable ? 'ok' : 'err',
        text: `Checked ${result.host}${result.port ? `:${result.port}` : ''} — ${result.status}${
          result.response_time_ms != null ? ` (${result.response_time_ms.toFixed(2)} ms)` : ''
        }.`,
      });
      await loadChecks();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Check failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRunAll = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const results = await api.runAllNetworkChecks();
      setFeedback({ type: 'ok', text: `Completed connectivity checks for ${results.length} monitored host(s).` });
      await loadChecks();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Batch check failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.deleteNetworkCheck(deleteTarget.id);
      setFeedback({ type: 'ok', text: `Removed monitored host '${deleteTarget.host}'.` });
      setDeleteTarget(null);
      await loadChecks();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    } finally {
      setBusy(false);
    }
  };

  // Deduplicate latest status per (host, port)
  const latestByHost: NetworkCheck[] = [];
  const seen = new Set<string>();
  for (const c of checks) {
    if (!c.is_monitored_host) continue;
    const key = `${c.host}:${c.port ?? 'icmp'}`;
    if (!seen.has(key)) {
      seen.add(key);
      latestByHost.push(c);
    }
  }

  const visibleHistory = showFailedOnly ? checks.filter((c) => !c.is_reachable) : checks;

  if (loading) return <LoadingState message="Loading network connectivity checks..." />;
  if (error) return <ErrorState message={error} onRetry={loadChecks} />;

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-md border px-4 py-2.5 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Add monitored host form */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Add Monitored Host</h2>
            <p className="text-xs text-slate-500">
              Runs a single safe ICMP ping (or TCP socket connect if port is specified). No scanning is performed.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunAll}
            disabled={busy || latestByHost.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            Re-check All Hosts
          </button>
        </div>
        <form onSubmit={handleAddAndCheck} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <input
              required
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder="Hostname or IP (e.g. 127.0.0.1)"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-4">
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Label (optional, e.g. Core Gateway)"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <input
              type="number"
              min={1}
              max={65535}
              value={port}
              onChange={(e) => setPort(e.target.value)}
              placeholder="TCP port"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add & Check
            </button>
          </div>
        </form>
      </div>

      {/* Monitored Hosts Watchlist */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Monitored Hosts ({latestByHost.length})
          </h3>
        </div>
        {latestByHost.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No monitored hosts"
              description="Add localhost, 127.0.0.1, or a known server IP address above."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Label</th>
                  <th className="px-4 py-2.5 font-medium">Target</th>
                  <th className="px-4 py-2.5 font-medium">Method</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Latency</th>
                  <th className="px-4 py-2.5 font-medium">Last Checked</th>
                  <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {latestByHost.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{c.label}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {c.host}
                      {c.port ? `:${c.port}` : ''}
                    </td>
                    <td className="px-4 py-3 text-xs uppercase text-slate-500">{c.method}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={c.status} />
                    </td>
                    <td className="px-4 py-3 tabular-nums text-xs text-slate-700">
                      {c.response_time_ms != null ? `${c.response_time_ms.toFixed(2)} ms` : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatTimestamp(c.checked_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                        title="Remove monitored host"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* History */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">Connectivity Check History</h3>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={showFailedOnly}
              onChange={(e) => setShowFailedOnly(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Show failed checks only
          </label>
        </div>
        {visibleHistory.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No matching check results"
              description={
                showFailedOnly
                  ? 'Great news — there are no failed connectivity checks recorded.'
                  : 'Run a check above to populate history.'
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Host</th>
                  <th className="px-4 py-2.5 font-medium">Method</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Latency</th>
                  <th className="px-4 py-2.5 font-medium">Details</th>
                  <th className="px-4 py-2.5 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleHistory.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-800">
                      {c.host}
                      {c.port ? `:${c.port}` : ''}
                    </td>
                    <td className="px-4 py-2.5 text-xs uppercase text-slate-500">{c.method}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge value={c.status} />
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-xs text-slate-700">
                      {c.response_time_ms != null ? `${c.response_time_ms.toFixed(2)} ms` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-500 max-w-xs truncate">
                      {c.error_message || 'OK'}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-500 whitespace-nowrap">
                      {formatTimestamp(c.checked_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Monitored Host"
        message={`Remove '${deleteTarget?.host ?? ''}' and its check history from monitoring?`}
        confirmLabel="Remove Host"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        busy={busy}
      />
    </div>
  );
}
