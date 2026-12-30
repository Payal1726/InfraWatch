import { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import { Layout } from './components/Layout';
import { Alerts } from './pages/Alerts';
import { Dashboard } from './pages/Dashboard';
import { Incidents } from './pages/Incidents';
import { NetworkMonitoring } from './pages/NetworkMonitoring';
import { Servers } from './pages/Servers';
import { Settings } from './pages/Settings';
import { Troubleshooting } from './pages/Troubleshooting';
import type { DashboardSummary, PageKey } from './types';

export default function App() {
  const [activePage, setActivePage] = useState<PageKey>('dashboard');
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [apiConnected, setApiConnected] = useState(false);

  const fetchDashboard = useCallback(async () => {
    try {
      const summary = await api.getDashboard();
      setDashboard(summary);
      setApiConnected(true);
      setError(null);
    } catch (err) {
      setApiConnected(false);
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach InfraWatch backend at /api/dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
    const timer = setInterval(fetchDashboard, 5000);
    return () => clearInterval(timer);
  }, [fetchDashboard]);

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      apiConnected={apiConnected}
      lastUpdated={dashboard?.last_updated ?? null}
      activeAlertCount={dashboard?.active_alerts ?? 0}
    >
      {activePage === 'dashboard' && (
        <Dashboard
          data={dashboard}
          loading={loading}
          error={error}
          onRefresh={fetchDashboard}
          onNavigate={setActivePage}
        />
      )}
      {activePage === 'servers' && <Servers />}
      {activePage === 'network' && <NetworkMonitoring />}
      {activePage === 'alerts' && (
        <Alerts onNavigate={setActivePage} onAlertChanged={fetchDashboard} />
      )}
      {activePage === 'incidents' && <Incidents />}
      {activePage === 'troubleshooting' && <Troubleshooting />}
      {activePage === 'settings' && <Settings />}
    </Layout>
  );
}
