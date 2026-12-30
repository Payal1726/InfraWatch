import { useEffect, useState, type FormEvent } from 'react';
import { Save, ShieldAlert, X } from 'lucide-react';
import { api } from '../api/client';
import { ErrorState, LoadingState } from '../components/FeedbackStates';
import type { AlertThreshold } from '../types';

const LABELS: Record<string, string> = {
  cpu: 'CPU Utilization (%)',
  memory: 'Memory (RAM) Utilization (%)',
  disk: 'Disk Utilization (%)',
};

export function Settings() {
  const [thresholds, setThresholds] = useState<AlertThreshold[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadThresholds = async () => {
    try {
      setError(null);
      setThresholds(await api.getThresholds());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load thresholds.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadThresholds();
  }, []);

  const updateRow = (
    metric: string,
    patch: Partial<Pick<AlertThreshold, 'warning_threshold' | 'critical_threshold' | 'enabled'>>
  ) => {
    setThresholds((prev) =>
      prev.map((row) => (row.metric === metric ? { ...row, ...patch } : row))
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    for (const t of thresholds) {
      if (t.critical_threshold <= t.warning_threshold) {
        setFeedback({
          type: 'err',
          text: `${LABELS[t.metric]}: Critical threshold must be greater than Warning threshold.`,
        });
        return;
      }
    }

    setSaving(true);
    try {
      const updated = await api.updateThresholds(
        thresholds.map((t) => ({
          metric: t.metric,
          warning_threshold: Number(t.warning_threshold),
          critical_threshold: Number(t.critical_threshold),
          enabled: t.enabled,
        }))
      );
      setThresholds(updated);
      setFeedback({ type: 'ok', text: 'Alert thresholds saved and active on the next polling cycle.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save thresholds.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState message="Loading settings..." />;
  if (error) return <ErrorState message={error} onRetry={loadThresholds} />;

  return (
    <div className="space-y-6 max-w-3xl">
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

      <form onSubmit={handleSave} className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Alert Threshold Configuration</h2>
          <p className="mt-1 text-xs text-slate-500">
            Thresholds are evaluated automatically after every local monitoring poll. Duplicate alerts
            for an active condition are suppressed, and recovered conditions auto-resolve.
          </p>
        </div>

        <div className="space-y-4">
          {thresholds.map((t) => (
            <div
              key={t.metric}
              className="grid grid-cols-1 gap-3 rounded-md border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12 sm:items-center"
            >
              <div className="sm:col-span-4">
                <p className="text-sm font-medium text-slate-900">{LABELS[t.metric] ?? t.metric}</p>
                <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={t.enabled}
                    onChange={(e) => updateRow(t.metric, { enabled: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  Enabled
                </label>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-amber-700">Warning (%)</label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  step={0.5}
                  value={t.warning_threshold}
                  onChange={(e) =>
                    updateRow(t.metric, { warning_threshold: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm tabular-nums focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-red-700">Critical (%)</label>
                <input
                  type="number"
                  min={2}
                  max={100}
                  step={0.5}
                  value={t.critical_threshold}
                  onChange={(e) =>
                    updateRow(t.metric, { critical_threshold: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm tabular-nums focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-500">
            Connectivity unreachable checks always generate a Critical alert.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Thresholds'}
          </button>
        </div>
      </form>

      {/* Portfolio / Security notice */}
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-5 text-xs text-amber-900">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p className="font-semibold">Development & Portfolio Notice</p>
            <p>
              InfraWatch is configured for local development and demonstration using SQLite and no
              authentication layer. Do not expose this instance directly to the public internet or
              use it as a production monitoring platform without adding authentication, RBAC, TLS,
              a production database (e.g., PostgreSQL), and signed remote monitoring agents.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
