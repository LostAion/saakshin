import { useCallback, useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { RotateCcw, CalendarClock, Truck } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { MrlBadge } from './Badges';
import { PlotGeoMap } from './PlotGeoMap';
import { PlotLedgerModal } from './PlotLedgerModal';

export function ManagerDashboard({ plots, onRefreshPlots, onToast }) {
  const [selectedPlot, setSelectedPlot] = useState(null);
  const [requestingId, setRequestingId] = useState(null);
  const [resetting, setResetting] = useState(false);
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  const plotsMonitored = plots.length;
  const d7 = plots
    .filter((p) => p.latest_harvest_days <= 7)
    .reduce((s, p) => s + p.projected_yield_tonnes, 0);
  const d14 = plots
    .filter((p) => p.latest_harvest_days <= 14)
    .reduce((s, p) => s + p.projected_yield_tonnes, 0);
  const d30 = plots
    .filter((p) => p.latest_harvest_days <= 30)
    .reduce((s, p) => s + p.projected_yield_tonnes, 0);

  const alerts = plots.filter(
    (p) => p.latest_mrl_risk === 'High' || p.latest_mrl_risk === 'Medium'
  );

  const allInspections = plots.flatMap((p) => p.inspections || []);
  const verifiedCount = allInspections.filter((i) =>
    (i.geo_status || '').toLowerCase().includes('verified')
  ).length;
  const geoRate =
    allInspections.length === 0
      ? 100
      : Math.round((verifiedCount / allInspections.length) * 100);

  const handleSelectPlot = useCallback((plot) => {
    setSelectedPlot(plot);
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;
    if (chartRef.current) {
      chartRef.current.destroy();
    }
    chartRef.current = new Chart(canvasRef.current.getContext('2d'), {
      type: 'bar',
      data: {
        labels: ['7 Days', '14 Days', '30 Days'],
        datasets: [
          {
            label: 'Projected Tonnes',
            data: [d7, d14, d30],
            backgroundColor: ['#15803D', '#14532D', '#064E3B'],
            borderRadius: 8,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true } },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [d7, d14, d30]);

  async function handleRequestRecheck(plotId) {
    setRequestingId(plotId);
    try {
      const res = await apiFetch(`/api/plots/${encodeURIComponent(plotId)}/request-recheck`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: 'Verify sulfur spray date & PHI buffer' }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || 'Could not request re-check');
      }
      await onRefreshPlots();
      onToast?.(`Re-check flagged for ${plotId}`);
    } catch (err) {
      onToast?.(err.message || 'Failed to flag re-check', true);
    } finally {
      setRequestingId(null);
    }
  }

  async function handleResetDemo() {
    if (!window.confirm('Reset all plots and inspections back to the initial 5-plot demo dataset?')) {
      return;
    }
    setResetting(true);
    try {
      const res = await apiFetch('/api/demo/reset', { method: 'POST' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || 'Reset failed');
      }
      await onRefreshPlots();
      onToast?.('Demo dataset restored.');
    } catch (err) {
      onToast?.(err.message || 'Reset demo failed', true);
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-xs font-semibold text-slate-500">Plots Monitored</div>
          <div className="text-2xl font-black text-[#14532D] mt-1">{plotsMonitored}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-xs font-semibold text-slate-500">14-Day Harvest</div>
          <div className="text-2xl font-black text-[#166534] mt-1">{d14.toFixed(1)} t</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-xs font-semibold text-slate-500">Active MRL Alerts</div>
          <div className="text-2xl font-black text-red-700 mt-1">{alerts.length}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-xs font-semibold text-slate-500">On-Site Geo-Verified</div>
          <div className="text-2xl font-black text-[#14532D] mt-1">{geoRate}%</div>
        </div>
      </div>

      {/* Regional Export Map */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-extrabold text-sm text-slate-900">Regional Export Map</div>
            <div className="text-xs text-slate-500">
              Tap any plot pin to inspect its chronological ledger
            </div>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-bold">
            <span className="text-red-700">● High</span>
            <span className="text-amber-700">● Med</span>
            <span className="text-emerald-700">● Low</span>
          </div>
        </div>
        <PlotGeoMap
          mode="regional"
          plots={plots}
          onSelectPlot={handleSelectPlot}
          heightClass="h-52"
        />
      </div>

      {/* Harvest Forecast Chart */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="font-extrabold text-sm text-slate-900">
          Harvest Forecast (Projected Tonnes)
        </div>
        <div className="text-xs text-slate-500 mb-3">
          Cumulative export volume across 7, 14, and 30 days
        </div>
        <div className="h-44">
          <canvas ref={canvasRef} />
        </div>
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center gap-2 text-xs font-bold text-slate-800 bg-emerald-50/70 rounded-xl px-3 py-2">
          <Truck className="w-4 h-4 text-[#14532D] shrink-0" />
          <span>
            14-Day Export Volume: {d14.toFixed(1)} t → Recommended:{' '}
            {d14 > 0 ? Math.ceil(d14 / 10) : 0} × 10t Reefer Truck
            {Math.ceil(d14 / 10) === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {/* MRL Compliance Alerts + Request Re-Check */}
      <div className="space-y-2">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
          MRL Compliance Alerts
        </div>
        {alerts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 text-xs text-slate-500 text-center">
            No active Medium/High MRL risk alerts.
          </div>
        ) : (
          alerts.map((plot) => {
            const latest = plot.inspections?.[0];
            return (
              <div
                key={plot.id}
                className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-sm text-slate-900">{plot.name}</div>
                    <div className="text-xs text-slate-500">
                      {latest
                        ? `${latest.spray_advised} • ${latest.estimated_harvest_days}d to harvest`
                        : `${plot.latest_harvest_days}d to harvest`}
                    </div>
                  </div>
                  <MrlBadge risk={plot.latest_mrl_risk} compact />
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-slate-100">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <CalendarClock className="w-3.5 h-3.5 text-[#14532D]" />
                    <span>
                      Safe Export: {plot.latest_safe_export_date}
                      {plot.latest_delay_days > 0
                        ? ` (delay ${plot.latest_delay_days}d)`
                        : ''}
                    </span>
                  </div>

                  {plot.recheck_requested ? (
                    <span className="px-2.5 py-1 rounded-full bg-red-100 border border-red-300 text-red-800 text-[11px] font-extrabold">
                      Re-Check Requested
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={requestingId === plot.id}
                      onClick={() => handleRequestRecheck(plot.id)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1 disabled:opacity-60"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{requestingId === plot.id ? 'Flagging...' : 'Request Re-Check'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Longitudinal Plot Ledger */}
      <div className="space-y-2">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
          Longitudinal Plot Ledger (Tap to Inspect)
        </div>
        {plots.map((plot) => (
          <button
            key={plot.id}
            type="button"
            onClick={() => setSelectedPlot(plot)}
            className="w-full text-left bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 hover:border-[#14532D] transition"
          >
            <div>
              <div className="font-extrabold text-sm text-slate-900">{plot.name}</div>
              <div className="text-xs text-slate-500">
                {plot.crop} • {(plot.inspections || []).length} logs •{' '}
                {plot.projected_yield_tonnes} t
              </div>
            </div>
            <MrlBadge risk={plot.latest_mrl_risk} compact />
          </button>
        ))}
      </div>

      <PlotLedgerModal plot={selectedPlot} onClose={() => setSelectedPlot(null)} />

      <div className="pt-4 pb-2 text-center">
        <button
          type="button"
          disabled={resetting}
          onClick={handleResetDemo}
          className="text-[11px] font-bold text-slate-400 hover:text-red-600 underline transition disabled:opacity-60"
        >
          {resetting ? 'Resetting SQLite Demo Data...' : 'Reset Demo Data'}
        </button>
      </div>
    </div>
  );
}
