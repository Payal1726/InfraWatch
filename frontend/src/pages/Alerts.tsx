import { useEffect, useState } from 'react';
import { Check, CheckCheck, ClipboardPlus, Search, X } from 'lucide-react';
import { api } from '../api/client';
import { EmptyState, ErrorState, LoadingState } from '../components/FeedbackStates';
import { StatusBadge } from '../components/StatusBadge';
import type { Alert, IncidentPriority, PageKey } from '../types';
import { formatTimestamp } from '../utils/format';

interface AlertsProps {
  onNavigate: (page: PageKey) => void;
  onAlertChanged?: () => void;
}

export function Alerts({ onNavigate, onAlertChanged }: AlertsProps) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadAlerts = async () => {
    try {
      setError(null);
      const list = await api.getAlerts({
        status: statusFilter || undefined,
        severity: severityFilter || undefined,
      });
      setAlerts(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load alerts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
    const timer = setInterval(loadAlerts, 5000);
    return () => clearInterval(timer);
  }, [statusFilter, severityFilter]);

  const handleStatusUpdate = async (alert: Alert, nextStatus: 'Acknowledged' | 'Resolved') => {
    setBusyId(alert.id);
    setFeedback(null);
    try {
      await api.updateAlert(alert.id, {
        status: nextStatus,
        acknowledged_by: 'Administrator',
      });
      setFeedback({ type: 'ok', text: `Alert #${alert.id} marked as ${nextStatus}.` });
      await loadAlerts();
      onAlertChanged?.();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleEscalateToIncident = async (alert: Alert) => {
    setBusyId(alert.id);
    setFeedback(null);
    try {
      const priority: IncidentPriority = alert.severity === 'Critical' ? 'Critical' : 'High';
      const incident = await api.createIncident({
        title: `[${alert.severity}] ${alert.alert_type.toUpperCase()} alert on ${alert.server_name}`,
        description: alert.description,
        server_id: alert.server_id,
        alert_id: alert.id,
        priority,
        assigned_to: 'On-Call Administrator',
      });
      setFeedback({
        type: 'ok',
        text: `Created incident INC-${incident.id} from Alert #${alert.id}.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Escalation failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const filtered = alerts.filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.server_name.toLowerCase().includes(q) ||
      a.alert_type.toLowerCase().includes(q) ||
      a.description.toLowerCase().includes(q)
    );
  });

  if (loading) return <LoadingState message="Loading alerts..." />;
  if (error) return <ErrorState message={error} onRetry={loadAlerts} />;

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-md border px-4 py-2.5 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>
            {feedback.text}{' '}
            {feedback.text.startsWith('Created incident') && (
              <button
                type="button"
                onClick={() => onNavigate('incidents')}
                className="ml-2 font-semibold underline"
              >
                Open Incidents
              </button>
            )}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search alerts..."
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Acknowledged">Acknowledged</option>
          <option value="Resolved">Resolved</option>
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Severities</option>
          <option value="Critical">Critical</option>
          <option value="Warning">Warning</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No alerts found"
              description="Threshold violations and unreachable hosts will automatically trigger deduplicated alerts here."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">ID</th>
                  <th className="px-4 py-2.5 font-medium">Target</th>
                  <th className="px-4 py-2.5 font-medium">Type</th>
                  <th className="px-4 py-2.5 font-medium">Severity</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Description</th>
                  <th className="px-4 py-2.5 font-medium">Updated</th>
                  <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((alert) => (
                  <tr key={alert.id} className="hover:bg-slate-50 align-top">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">#{alert.id}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{alert.server_name}</td>
                    <td className="px-4 py-3 text-xs uppercase text-slate-600">{alert.alert_type}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={alert.severity} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={alert.status} />
                      {alert.acknowledged_by && (
                        <p className="mt-1 text-[11px] text-slate-500">
                          by {alert.acknowledged_by}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 max-w-xs">
                      {alert.description}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatTimestamp(alert.updated_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {alert.status === 'Active' && (
                          <button
                            type="button"
                            disabled={busyId === alert.id}
                            onClick={() => handleStatusUpdate(alert, 'Acknowledged')}
                            title="Acknowledge alert"
                            className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                          >
                            <Check className="h-3 w-3" />
                            Ack
                          </button>
                        )}
                        {alert.status !== 'Resolved' && (
                          <button
                            type="button"
                            disabled={busyId === alert.id}
                            onClick={() => handleStatusUpdate(alert, 'Resolved')}
                            title="Resolve alert"
                            className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <CheckCheck className="h-3 w-3" />
                            Resolve
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === alert.id}
                          onClick={() => handleEscalateToIncident(alert)}
                          title="Create incident from this alert"
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <ClipboardPlus className="h-3 w-3" />
                          Incident
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
