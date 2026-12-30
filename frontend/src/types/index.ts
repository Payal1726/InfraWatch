export type ServerStatus = 'Healthy' | 'Warning' | 'Critical' | 'Offline';
export type AlertSeverity = 'Warning' | 'Critical';
export type AlertStatus = 'Active' | 'Acknowledged' | 'Resolved';
export type IncidentPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type IncidentStatus = 'Open' | 'In Progress' | 'Resolved' | 'Closed';

export interface Server {
  id: number;
  name: string;
  hostname: string;
  ip_address: string;
  operating_system: string;
  environment: string;
  server_type: 'local' | 'remote';
  monitoring_enabled: boolean;
  status: ServerStatus;
  cpu_percent: number | null;
  memory_percent: number | null;
  memory_total_gb: number | null;
  memory_available_gb: number | null;
  disk_percent: number | null;
  disk_total_gb: number | null;
  disk_free_gb: number | null;
  uptime_seconds: number | null;
  last_seen: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface MonitoringMetric {
  id: number;
  server_id: number;
  cpu_percent: number;
  memory_percent: number;
  memory_total_gb: number;
  memory_available_gb: number;
  disk_percent: number;
  disk_total_gb: number;
  disk_free_gb: number;
  uptime_seconds: number;
  recorded_at: string;
}

export interface Alert {
  id: number;
  server_id: number | null;
  server_name: string;
  alert_type: string;
  dedup_key: string;
  severity: AlertSeverity;
  description: string;
  metric_value: number | null;
  threshold_value: number | null;
  status: AlertStatus;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface IncidentNote {
  id: number;
  incident_id: number;
  author: string;
  content: string;
  created_at: string;
}

export interface Incident {
  id: number;
  title: string;
  description: string;
  server_id: number | null;
  server_name: string | null;
  alert_id: number | null;
  priority: IncidentPriority;
  status: IncidentStatus;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  notes: IncidentNote[];
}

export interface NetworkCheck {
  id: number;
  host: string;
  label: string;
  port: number | null;
  method: string;
  is_reachable: boolean;
  response_time_ms: number | null;
  status: 'Reachable' | 'Unreachable';
  error_message: string | null;
  is_monitored_host: boolean;
  checked_at: string;
}

export interface AlertThreshold {
  id: number;
  metric: 'cpu' | 'memory' | 'disk';
  warning_threshold: number;
  critical_threshold: number;
  enabled: boolean;
  updated_at: string;
}

export interface MetricPoint {
  time: string;
  value: number;
}

export interface DashboardSummary {
  total_servers: number;
  online_servers: number;
  offline_servers: number;
  active_alerts: number;
  open_incidents: number;
  resolved_incidents: number;
  average_cpu_percent: number | null;
  average_memory_percent: number | null;
  average_disk_percent: number | null;
  servers: Server[];
  recent_alerts: Alert[];
  recent_incidents: Incident[];
  cpu_history: MetricPoint[];
  memory_history: MetricPoint[];
  disk_history: MetricPoint[];
  last_updated: string;
}

export interface SystemInfoDiagnostic {
  hostname: string;
  primary_ip: string;
  os: string;
  os_release: string;
  os_version: string;
  architecture: string;
  processor: string;
  python_version: string;
  cpu_cores_physical: number | null;
  cpu_cores_logical: number | null;
  boot_time: string;
  uptime_seconds: number;
  uptime_formatted: string;
  process_id: number;
}

export interface ResourcesDiagnostic {
  cpu_percent: number;
  cpu_per_core: number[];
  memory: { percent: number; total_gb: number; used_gb: number; available_gb: number };
  swap: { percent: number; total_gb: number; used_gb: number; free_gb: number };
  network_io: { bytes_sent_mb: number; bytes_recv_mb: number; packets_sent: number; packets_recv: number };
  process_count: number;
  collected_at: string;
}

export interface DiskDiagnostic {
  partitions: Array<{
    device: string;
    mountpoint: string;
    fstype: string;
    total_gb: number;
    used_gb: number;
    free_gb: number;
    percent: number;
  }>;
  collected_at: string;
}

export interface NetworkInfoDiagnostic {
  hostname: string;
  primary_ip: string;
  interfaces: Array<{
    name: string;
    is_up: boolean;
    speed_mbps: number;
    addresses: Array<{ family: string; address: string; netmask: string | null }>;
  }>;
  collected_at: string;
}

export interface ConnectivityDiagnostic {
  host: string;
  port: number | null;
  method: string;
  is_reachable: boolean;
  response_time_ms: number | null;
  status: string;
  error_message: string | null;
  checked_at: string;
}

export type PageKey =
  | 'dashboard'
  | 'servers'
  | 'network'
  | 'alerts'
  | 'incidents'
  | 'troubleshooting'
  | 'settings';
