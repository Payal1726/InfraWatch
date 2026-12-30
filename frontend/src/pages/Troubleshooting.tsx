import { useState, type FormEvent } from 'react';
import { Cpu, HardDrive, Loader2, Network, Play, Server, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import type {
  ConnectivityDiagnostic,
  DiskDiagnostic,
  NetworkInfoDiagnostic,
  ResourcesDiagnostic,
  SystemInfoDiagnostic,
} from '../types';

export function Troubleshooting() {
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [sysInfo, setSysInfo] = useState<SystemInfoDiagnostic | null>(null);
  const [resources, setResources] = useState<ResourcesDiagnostic | null>(null);
  const [disk, setDisk] = useState<DiskDiagnostic | null>(null);
  const [netInfo, setNetInfo] = useState<NetworkInfoDiagnostic | null>(null);
  const [pingResult, setPingResult] = useState<ConnectivityDiagnostic | null>(null);

  const [host, setHost] = useState('127.0.0.1');
  const [port, setPort] = useState('');

  const runTool = async (name: string, fn: () => Promise<void>) => {
    setActiveTool(name);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Diagnostic failed.');
    } finally {
      setActiveTool(null);
    }
  };

  const handlePing = (e: FormEvent) => {
    e.preventDefault();
    runTool('ping', async () => {
      const parsedPort = port.trim() ? Number(port.trim()) : null;
      const res = await api.runPingDiagnostic({ host: host.trim(), port: parsedPort });
      setPingResult(res);
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <span>
          <strong>Safe Diagnostic Mode:</strong> Every action below invokes a fixed, read-only Python
          function or validated connectivity check. Arbitrary shell command execution is disabled.
        </span>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Quick Diagnostic Actions */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => runTool('sysinfo', async () => setSysInfo(await api.getSystemInfo()))}
          disabled={activeTool !== null}
          className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-blue-400 hover:bg-blue-50/30 disabled:opacity-60"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600">
            {activeTool === 'sysinfo' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Server className="h-4 w-4" />}
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">System Info & Hostname</p>
            <p className="text-xs text-slate-500">OS, CPU cores, uptime</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => runTool('resources', async () => setResources(await api.getResources()))}
          disabled={activeTool !== null}
          className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-blue-400 hover:bg-blue-50/30 disabled:opacity-60"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
            {activeTool === 'resources' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cpu className="h-4 w-4" />}
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Resource Usage</p>
            <p className="text-xs text-slate-500">CPU cores, RAM, swap, I/O</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => runTool('disk', async () => setDisk(await api.getDisk()))}
          disabled={activeTool !== null}
          className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-blue-400 hover:bg-blue-50/30 disabled:opacity-60"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-amber-50 text-amber-600">
            {activeTool === 'disk' ? <Loader2 className="h-4 w-4 animate-spin" /> : <HardDrive className="h-4 w-4" />}
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Disk Utilization</p>
            <p className="text-xs text-slate-500">Partitions & free space</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => runTool('netinfo', async () => setNetInfo(await api.getNetworkInfo()))}
          disabled={activeTool !== null}
          className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-blue-400 hover:bg-blue-50/30 disabled:opacity-60"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-700">
            {activeTool === 'netinfo' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Network className="h-4 w-4" />}
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Local IP Information</p>
            <p className="text-xs text-slate-500">Interfaces & addresses</p>
          </div>
        </button>
      </div>

      {/* Controlled Connectivity Check */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Network Connectivity Test</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Validate reachability of a single hostname or IP address using ICMP ping or TCP connect.
        </p>
        <form onSubmit={handlePing} className="mt-3 flex flex-wrap gap-3">
          <input
            required
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="Hostname or IP"
            className="w-64 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
          <input
            type="number"
            min={1}
            max={65535}
            value={port}
            onChange={(e) => setPort(e.target.value)}
            placeholder="Port (optional)"
            className="w-36 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={activeTool !== null}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {activeTool === 'ping' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Run Test
          </button>
        </form>

        {pingResult && (
          <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge value={pingResult.status} />
              <span className="font-mono text-xs text-slate-800">
                {pingResult.host}
                {pingResult.port ? `:${pingResult.port}` : ''} ({pingResult.method.toUpperCase()})
              </span>
              {pingResult.response_time_ms != null && (
                <span className="text-xs font-medium text-slate-700 tabular-nums">
                  Latency: {pingResult.response_time_ms.toFixed(2)} ms
                </span>
              )}
            </div>
            {pingResult.error_message && (
              <p className="mt-2 text-xs text-red-700">{pingResult.error_message}</p>
            )}
          </div>
        )}
      </div>

      {/* Results panels */}
      {sysInfo && (
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">System Information</h3>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Hostname', sysInfo.hostname],
              ['Primary IP', sysInfo.primary_ip],
              ['Operating System', `${sysInfo.os} ${sysInfo.os_release}`],
              ['Architecture', sysInfo.architecture],
              ['Physical / Logical Cores', `${sysInfo.cpu_cores_physical ?? '?'} / ${sysInfo.cpu_cores_logical ?? '?'}`],
              ['Uptime', sysInfo.uptime_formatted],
              ['Python Version', sysInfo.python_version],
              ['Backend PID', String(sysInfo.process_id)],
              ['Processor', sysInfo.processor],
            ].map(([k, v]) => (
              <div key={k} className="rounded bg-slate-50 px-3 py-2">
                <dt className="text-xs text-slate-500">{k}</dt>
                <dd className="mt-0.5 font-mono text-xs font-medium text-slate-900 break-all">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {resources && (
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Live Resource Snapshot</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="rounded bg-slate-50 p-3">
              <p className="text-slate-500">Total CPU</p>
              <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
                {resources.cpu_percent.toFixed(1)}%
              </p>
              <p className="mt-1 text-slate-500">{resources.process_count} running processes</p>
            </div>
            <div className="rounded bg-slate-50 p-3">
              <p className="text-slate-500">Memory</p>
              <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
                {resources.memory.percent.toFixed(1)}%
              </p>
              <p className="mt-1 text-slate-500 tabular-nums">
                {resources.memory.used_gb} / {resources.memory.total_gb} GB used
              </p>
            </div>
            <div className="rounded bg-slate-50 p-3">
              <p className="text-slate-500">Swap</p>
              <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
                {resources.swap.percent.toFixed(1)}%
              </p>
              <p className="mt-1 text-slate-500 tabular-nums">
                {resources.swap.used_gb} / {resources.swap.total_gb} GB used
              </p>
            </div>
            <div className="rounded bg-slate-50 p-3">
              <p className="text-slate-500">Network I/O (since boot)</p>
              <p className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                TX: {resources.network_io.bytes_sent_mb.toLocaleString()} MB
              </p>
              <p className="text-sm font-semibold text-slate-900 tabular-nums">
                RX: {resources.network_io.bytes_recv_mb.toLocaleString()} MB
              </p>
            </div>
          </div>
          {resources.cpu_per_core.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-medium text-slate-600">Per-Core CPU Utilization</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                {resources.cpu_per_core.map((val, idx) => (
                  <div key={idx} className="rounded border border-slate-200 px-2.5 py-1.5 text-center text-xs">
                    <div className="text-slate-400">C{idx}</div>
                    <div className="font-semibold text-slate-900 tabular-nums">{val.toFixed(0)}%</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {disk && (
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-4 py-3">
            <h3 className="text-sm font-semibold text-slate-900">Disk Partitions</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Device</th>
                  <th className="px-4 py-2 font-medium">Mount</th>
                  <th className="px-4 py-2 font-medium">FS Type</th>
                  <th className="px-4 py-2 font-medium">Used / Total</th>
                  <th className="px-4 py-2 font-medium">Free</th>
                  <th className="px-4 py-2 font-medium">Utilization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {disk.partitions.map((p) => (
                  <tr key={p.mountpoint}>
                    <td className="px-4 py-2.5 font-mono text-xs">{p.device}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{p.mountpoint}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{p.fstype}</td>
                    <td className="px-4 py-2.5 text-xs tabular-nums">
                      {p.used_gb} / {p.total_gb} GB
                    </td>
                    <td className="px-4 py-2.5 text-xs tabular-nums">{p.free_gb} GB</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full ${
                              p.percent > 95
                                ? 'bg-red-500'
                                : p.percent > 85
                                ? 'bg-amber-500'
                                : 'bg-blue-600'
                            }`}
                            style={{ width: `${Math.min(100, p.percent)}%` }}
                          />
                        </div>
                        <span className="text-xs font-medium tabular-nums">{p.percent.toFixed(1)}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {netInfo && (
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Network Interfaces</h3>
            <span className="font-mono text-xs text-slate-600">
              {netInfo.hostname} &middot; Primary IP: {netInfo.primary_ip}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {netInfo.interfaces.map((iface) => (
              <div key={iface.name} className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{iface.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      iface.is_up ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {iface.is_up ? 'UP' : 'DOWN'}
                  </span>
                </div>
                <ul className="mt-2 space-y-1">
                  {iface.addresses.map((a, idx) => (
                    <li key={idx} className="font-mono text-slate-700 break-all">
                      <span className="text-slate-500">{a.family}:</span> {a.address}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
