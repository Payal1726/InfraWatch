import { useState, type ReactNode } from 'react';
import {
  Activity,
  Bell,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Network,
  Server,
  Settings,
  Wrench,
  X,
} from 'lucide-react';
import type { PageKey } from '../types';

interface LayoutProps {
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
  apiConnected: boolean;
  lastUpdated: string | null;
  activeAlertCount: number;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ key: PageKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'servers', label: 'Server Management', icon: Server },
  { key: 'network', label: 'Network Monitoring', icon: Network },
  { key: 'alerts', label: 'Alerts', icon: Bell },
  { key: 'incidents', label: 'Incident Management', icon: ClipboardList },
  { key: 'troubleshooting', label: 'Troubleshooting Toolkit', icon: Wrench },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export function Layout({
  activePage,
  onNavigate,
  apiConnected,
  lastUpdated,
  activeAlertCount,
  children,
}: LayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const currentLabel = NAV_ITEMS.find((n) => n.key === activePage)?.label ?? 'Dashboard';

  const handleNav = (page: PageKey) => {
    onNavigate(page);
    setSidebarOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-slate-900 text-slate-100 transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-600 text-white">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">InfraWatch</p>
              <p className="text-[11px] text-slate-400">IT Operations Console</p>
            </div>
          </div>
          <button
            type="button"
            className="text-slate-400 hover:text-white lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = activePage === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleNav(key)}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  active
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? 'text-blue-400' : 'text-slate-400'}`} />
                  {label}
                </span>
                {key === 'alerts' && activeAlertCount > 0 && (
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                    {activeAlertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                apiConnected ? 'bg-emerald-500' : 'bg-red-500'
              }`}
            />
            <span>{apiConnected ? 'Backend Connected' : 'Backend Unreachable'}</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Local development mode &bull; 5s polling
          </p>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-lg font-semibold text-slate-900">{currentLabel}</h1>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="hidden sm:inline">
              {lastUpdated ? `Updated ${new Date(lastUpdated).toLocaleTimeString()}` : 'Waiting for telemetry...'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
                apiConnected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiConnected ? 'bg-emerald-500' : 'bg-red-500'
                }`}
              />
              {apiConnected ? 'Live' : 'Offline'}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
