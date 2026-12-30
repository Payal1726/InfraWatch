import { useEffect, useState, type FormEvent } from 'react';
import { MessageSquarePlus, Plus, Search, X } from 'lucide-react';
import { api } from '../api/client';
import { EmptyState, ErrorState, LoadingState } from '../components/FeedbackStates';
import { StatusBadge } from '../components/StatusBadge';
import type { Incident, IncidentPriority, IncidentStatus, Server } from '../types';
import { formatTimestamp } from '../utils/format';

export function Incidents() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [servers, setServers] = useState<Server[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [createForm, setCreateForm] = useState({
    title: '',
    description: '',
    server_id: '',
    priority: 'Medium' as IncidentPriority,
    assigned_to: '',
  });
  const [noteAuthor, setNoteAuthor] = useState('Administrator');
  const [noteContent, setNoteContent] = useState('');
  const [assigneeInput, setAssigneeInput] = useState('');

  const loadData = async () => {
    try {
      setError(null);
      const [incList, srvList] = await Promise.all([
        api.getIncidents({
          status: statusFilter || undefined,
          priority: priorityFilter || undefined,
        }),
        api.getServers(),
      ]);
      setIncidents(incList);
      setServers(srvList);
      if (selectedId != null && !incList.some((i) => i.id === selectedId)) {
        setSelectedId(incList[0]?.id ?? null);
      } else if (selectedId == null && incList.length > 0) {
        setSelectedId(incList[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load incidents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter, priorityFilter]);

  const selected = incidents.find((i) => i.id === selectedId) ?? null;

  useEffect(() => {
    setAssigneeInput(selected?.assigned_to ?? '');
  }, [selected?.id, selected?.assigned_to]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const created = await api.createIncident({
        title: createForm.title,
        description: createForm.description,
        server_id: createForm.server_id ? Number(createForm.server_id) : null,
        priority: createForm.priority,
        assigned_to: createForm.assigned_to.trim() || null,
      });
      setShowCreate(false);
      setCreateForm({ title: '', description: '', server_id: '', priority: 'Medium', assigned_to: '' });
      setFeedback({ type: 'ok', text: `Created incident INC-${created.id}.` });
      await loadData();
      setSelectedId(created.id);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Creation failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdate = async (patch: {
    status?: IncidentStatus;
    priority?: IncidentPriority;
    assigned_to?: string | null;
  }) => {
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      await api.updateIncident(selected.id, patch);
      setFeedback({ type: 'ok', text: `Updated incident INC-${selected.id}.` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected || !noteContent.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      await api.addIncidentNote(selected.id, {
        author: noteAuthor.trim() || 'Administrator',
        content: noteContent.trim(),
      });
      setNoteContent('');
      setFeedback({ type: 'ok', text: `Added note to INC-${selected.id}.` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to add note.' });
    } finally {
      setBusy(false);
    }
  };

  const filtered = incidents.filter((inc) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      `inc-${inc.id}`.includes(q) ||
      inc.title.toLowerCase().includes(q) ||
      inc.description.toLowerCase().includes(q) ||
      (inc.assigned_to ?? '').toLowerCase().includes(q)
    );
  });

  if (loading) return <LoadingState message="Loading incidents..." />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;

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
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search incidents..."
              className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="Open">Open</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Priorities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          New Incident
        </button>
      </div>

      {/* Two-pane view */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* List */}
        <div className="lg:col-span-5">
          {filtered.length === 0 ? (
            <EmptyState
              title="No incidents recorded"
              description="Click 'New Incident' to log an IT issue or escalate from an alert."
            />
          ) : (
            <div className="space-y-2">
              {filtered.map((inc) => {
                const active = inc.id === selectedId;
                return (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => setSelectedId(inc.id)}
                    className={`w-full rounded-lg border p-4 text-left transition-colors ${
                      active
                        ? 'border-blue-500 bg-blue-50/40 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-slate-500">
                        INC-{inc.id}
                      </span>
                      <StatusBadge value={inc.status} />
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">{inc.title}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <StatusBadge value={inc.priority} />
                      {inc.server_name && <span>{inc.server_name}</span>}
                      <span>&bull; {inc.notes.length} note(s)</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Detail panel */}
        <div className="lg:col-span-7">
          {!selected ? (
            <EmptyState
              title="Select an incident"
              description="Choose an incident from the list to view details, update status, or add investigation notes."
            />
          ) : (
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm space-y-5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-slate-500">INC-{selected.id}</span>
                  <div className="flex items-center gap-2">
                    <StatusBadge value={selected.priority} />
                    <StatusBadge value={selected.status} />
                  </div>
                </div>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">{selected.title}</h2>
                <p className="mt-2 text-sm text-slate-700 whitespace-pre-wrap">{selected.description}</p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                  <span>Created: {formatTimestamp(selected.created_at)}</span>
                  <span>Updated: {formatTimestamp(selected.updated_at)}</span>
                  {selected.resolved_at && (
                    <span className="text-emerald-700 font-medium">
                      Resolved: {formatTimestamp(selected.resolved_at)}
                    </span>
                  )}
                  {selected.server_name && <span>Server: {selected.server_name}</span>}
                  {selected.alert_id && <span>Source Alert: #{selected.alert_id}</span>}
                </div>
              </div>

              {/* Workflow controls */}
              <div className="grid grid-cols-1 gap-3 border-y border-slate-200 py-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Status</label>
                  <select
                    disabled={busy}
                    value={selected.status}
                    onChange={(e) => handleUpdate({ status: e.target.value as IncidentStatus })}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Priority</label>
                  <select
                    disabled={busy}
                    value={selected.priority}
                    onChange={(e) => handleUpdate({ priority: e.target.value as IncidentPriority })}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Assigned To</label>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      value={assigneeInput}
                      onChange={(e) => setAssigneeInput(e.target.value)}
                      placeholder="Admin name"
                      className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleUpdate({ assigned_to: assigneeInput.trim() || null })}
                      className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>

              {/* Notes timeline */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Investigation Notes ({selected.notes.length})
                </h3>
                {selected.notes.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No investigation notes added yet.</p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {selected.notes.map((note) => (
                      <li key={note.id} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="font-semibold text-slate-800">{note.author}</span>
                          <span>{formatTimestamp(note.created_at)}</span>
                        </div>
                        <p className="mt-1 text-sm text-slate-700 whitespace-pre-wrap">
                          {note.content}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                <form onSubmit={handleAddNote} className="mt-4 space-y-2">
                  <div className="flex gap-2">
                    <input
                      value={noteAuthor}
                      onChange={(e) => setNoteAuthor(e.target.value)}
                      placeholder="Author"
                      className="w-40 rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Document root cause findings, actions taken, or verification steps..."
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy || !noteContent.trim()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    Add Investigation Note
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create Incident Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Create Incident</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Title *</label>
                <input
                  required
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  placeholder="e.g. High memory usage on application host"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Description *</label>
                <textarea
                  required
                  rows={3}
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  placeholder="Describe the observed symptom and scope..."
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Priority</label>
                  <select
                    value={createForm.priority}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, priority: e.target.value as IncidentPriority })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Affected Server</label>
                  <select
                    value={createForm.server_id}
                    onChange={(e) => setCreateForm({ ...createForm, server_id: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">None / General</option>
                    {servers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Assign To</label>
                <input
                  value={createForm.assigned_to}
                  onChange={(e) => setCreateForm({ ...createForm, assigned_to: e.target.value })}
                  placeholder="Optional administrator name"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {busy ? 'Creating...' : 'Create Incident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
