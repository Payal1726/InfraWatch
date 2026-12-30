import type {
  Alert,
  AlertStatus,
  AlertThreshold,
  ConnectivityDiagnostic,
  DashboardSummary,
  DiskDiagnostic,
  Incident,
  IncidentNote,
  IncidentPriority,
  IncidentStatus,
  MonitoringMetric,
  NetworkCheck,
  NetworkInfoDiagnostic,
  ResourcesDiagnostic,
  Server,
  SystemInfoDiagnostic,
} from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (typeof data?.detail === 'string') {
        message = data.detail;
      } else if (Array.isArray(data?.detail)) {
        message = data.detail.map((d: { msg?: string }) => d.msg ?? 'Validation error').join('; ');
      }
    } catch {
      // ignore non-JSON body
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export const api = {
  getHealth: () => request<{ status: string; app: string; environment: string; monitor_interval_seconds: number }>('/api/health'),

  getDashboard: () => request<DashboardSummary>('/api/dashboard'),

  // Servers
  getServers: () => request<Server[]>('/api/servers'),
  createServer: (payload: {
    name: string;
    hostname: string;
    ip_address: string;
    operating_system: string;
    environment: string;
    notes?: string;
  }) => request<Server>('/api/servers', { method: 'POST', body: JSON.stringify(payload) }),
  refreshServer: (id: number) => request<Server>(`/api/servers/${id}/refresh`, { method: 'POST' }),
  deleteServer: (id: number) => request<{ message: string; deleted_id: number }>(`/api/servers/${id}`, { method: 'DELETE' }),

  // Metrics
  getMetrics: (serverId?: number, limit = 40) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (serverId) params.set('server_id', String(serverId));
    return request<MonitoringMetric[]>(`/api/metrics?${params.toString()}`);
  },

  // Alerts
  getAlerts: (params?: { status?: string; severity?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.severity) q.set('severity', params.severity);
    const qs = q.toString();
    return request<Alert[]>(`/api/alerts${qs ? `?${qs}` : ''}`);
  },
  updateAlert: (id: number, payload: { status: AlertStatus; acknowledged_by?: string }) =>
    request<Alert>(`/api/alerts/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Incidents
  getIncidents: (params?: { status?: string; priority?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.priority) q.set('priority', params.priority);
    const qs = q.toString();
    return request<Incident[]>(`/api/incidents${qs ? `?${qs}` : ''}`);
  },
  createIncident: (payload: {
    title: string;
    description: string;
    server_id?: number | null;
    alert_id?: number | null;
    priority: IncidentPriority;
    assigned_to?: string | null;
  }) => request<Incident>('/api/incidents', { method: 'POST', body: JSON.stringify(payload) }),
  updateIncident: (
    id: number,
    payload: {
      priority?: IncidentPriority;
      status?: IncidentStatus;
      assigned_to?: string | null;
    }
  ) => request<Incident>(`/api/incidents/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  addIncidentNote: (id: number, payload: { author: string; content: string }) =>
    request<IncidentNote>(`/api/incidents/${id}/notes`, { method: 'POST', body: JSON.stringify(payload) }),

  // Network Checks
  getNetworkChecks: (limit = 100) => request<NetworkCheck[]>(`/api/network/checks?limit=${limit}`),
  createNetworkCheck: (payload: {
    host: string;
    label?: string;
    port?: number | null;
    is_monitored_host?: boolean;
  }) => request<NetworkCheck>('/api/network/checks', { method: 'POST', body: JSON.stringify(payload) }),
  runAllNetworkChecks: () => request<NetworkCheck[]>('/api/network/checks/run-all', { method: 'POST' }),
  deleteNetworkCheck: (id: number) =>
    request<{ message: string; deleted_id: number }>(`/api/network/checks/${id}`, { method: 'DELETE' }),

  // Thresholds
  getThresholds: () => request<AlertThreshold[]>('/api/thresholds'),
  updateThresholds: (thresholds: Array<{
    metric: 'cpu' | 'memory' | 'disk';
    warning_threshold: number;
    critical_threshold: number;
    enabled: boolean;
  }>) => request<AlertThreshold[]>('/api/thresholds', { method: 'PUT', body: JSON.stringify({ thresholds }) }),

  // Diagnostics
  getSystemInfo: () => request<SystemInfoDiagnostic>('/api/diagnostics/system-info'),
  getResources: () => request<ResourcesDiagnostic>('/api/diagnostics/resources'),
  getDisk: () => request<DiskDiagnostic>('/api/diagnostics/disk'),
  getNetworkInfo: () => request<NetworkInfoDiagnostic>('/api/diagnostics/network-info'),
  runPingDiagnostic: (payload: { host: string; port?: number | null }) =>
    request<ConnectivityDiagnostic>('/api/diagnostics/ping', { method: 'POST', body: JSON.stringify(payload) }),
};
