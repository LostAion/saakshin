import { useCallback, useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import {
  RotateCcw,
  CalendarClock,
  Truck,
  FlaskConical,
  Plus,
  Search,
  MessageCircle,
  FileText,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { haptics } from '../utils/haptics';
import { MrlBadge } from './Badges';
import { PlotGeoMap } from './PlotGeoMap';
import { PlotLedgerModal } from './PlotLedgerModal';

function estimateValueLakhs(plot) {
  const crop = (plot.crop || '').toLowerCase();
  let lakhsPerTonne = 1.0;
  if (crop.includes('grape')) lakhsPerTonne = 1.4;
  else if (crop.includes('mango')) lakhsPerTonne = 1.5;
  else if (crop.includes('pomegranate')) lakhsPerTonne = 1.2;
  else if (crop.includes('chill')) lakhsPerTonne = 1.8;
  else if (crop.includes('onion')) lakhsPerTonne = 0.45;
  return (Number(plot.projected_yield_tonnes) || 0) * lakhsPerTonne;
}

export function ManagerDashboard({
  plots,
  onRefreshPlots,
  onToast,
  onOpenAddPlot,
  onOpenSprayCheck,
}) {
  const [selectedPlot, setSelectedPlot] = useState(null);
  const [requestingId, setRequestingId] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  const plotsMonitored = plots.length;
  const d7 = plots
    .filter((p) => p.latest_harvest_days <= 7)
    .reduce((s, p) => s + p.projected_yield_tonnes, 0);
  const d14Plots = plots.filter((p) => p.latest_harvest_days <= 14);
  const d14 = d14Plots.reduce((s, p) => s + p.projected_yield_tonnes, 0);
  const d14Cleared = d14Plots
    .filter((p) => p.latest_mrl_risk === 'Low')
    .reduce((s, p) => s + p.projected_yield_tonnes, 0);
  const d30 = plots
    .filter((p) => p.latest_harvest_days <= 30)
    .reduce((s, p) => s + p.projected_yield_tonnes, 0);

  const alerts = plots.filter(
    (p) => p.latest_mrl_risk === 'High' || p.latest_mrl_risk === 'Medium'
  );
  const clearedValueLakhs = plots
    .filter((p) => p.latest_mrl_risk === 'Low')
    .reduce((s, p) => s + estimateValueLakhs(p), 0);
  const heldValueLakhs = alerts.reduce((s, p) => s + estimateValueLakhs(p), 0);

  const allInspections = plots.flatMap((p) => p.inspections || []);
  const verifiedCount = allInspections.filter((i) =>
    (i.geo_status || '').toLowerCase().includes('verified')
  ).length;
  const geoRate =
    allInspections.length === 0
      ? 100
      : Math.round((verifiedCount / allInspections.length) * 100);

  const handleSelectPlot = useCallback((plot) => {
    haptics.tap();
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
            backgroundColor: ['#A7E399', '#57B360', '#2E4735'],
            borderColor: '#2E4735',
            borderWidth: 2,
            borderRadius: 8,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, grid: { color: '#EEF4E8' } },
          x: { grid: { display: false } },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [d7, d14, d30]);

  async function handleRequestRecheck(plot) {
    haptics.tap();
    const defaultNote =
      plot.latest_mrl_risk === 'High'
        ? `Hold harvest ${plot.latest_delay_days}d · verify spray date`
        : 'Verify spray date & PHI buffer';
    const note = window.prompt(`Re-check instruction for field agronomist (${plot.id}):`, defaultNote);
    if (note === null) return;

    setRequestingId(plot.id);
    try {
      const res = await apiFetch(`/api/plots/${encodeURIComponent(plot.id)}/request-recheck`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: note.trim() || defaultNote }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || 'Could not request re-check');
      }
      await onRefreshPlots();
      haptics.success();
      onToast?.(`Re-check flagged for ${plot.id}`);
    } catch (err) {
      haptics.warn();
      onToast?.(err.message || 'Failed to flag re-check', true);
    } finally {
      setRequestingId(null);
    }
  }

  async function handleResetDemo() {
    haptics.tap();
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
      haptics.success();
      onToast?.('Demo dataset restored.');
    } catch (err) {
      haptics.warn();
      onToast?.(err.message || 'Reset demo failed', true);
    } finally {
      setResetting(false);
    }
  }

  function farmerWhatsappUrl(plot) {
    const latest = plot.inspections?.[0];
    const msg =
      latest?.farmer_advisory_text ||
      `Saakshin Update (${plot.id}): MRL Status ${plot.latest_mrl_risk}. Safe export date: ${plot.latest_safe_export_date}.`;
    const digits = (plot.farmer_phone || '').replace(/\D/g, '');
    return digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }

  const filteredPlots = plots.filter((p) => {
    if (filter === 'HOLD' && p.latest_mrl_risk === 'Low') return false;
    if (filter === 'CLEARED' && p.latest_mrl_risk !== 'Low') return false;
    if (filter === 'RECHECK' && !p.recheck_requested) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.id.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      p.crop.toLowerCase().includes(q) ||
      p.region.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4 animate-slide-up">
      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-black uppercase tracking-wider text-[#526B58]">
          Export Readiness & Harvest Desk
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenSprayCheck();
            }}
            className="kawaii-btn px-3 py-1.5 bg-[#A7E399] hover:bg-[#96DB86] text-[#1D3222] text-xs font-black flex items-center gap-1.5"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>PHI Table</span>
          </button>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenAddPlot();
            }}
            className="kawaii-btn px-3 py-1.5 bg-white hover:bg-[#F4FAEF] text-[#243B2A] text-xs font-black flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Plot</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Blocks */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kawaii-card p-3.5">
          <div className="text-[11px] font-bold text-[#647A6A]">Plots Monitored</div>
          <div className="font-mono text-2xl font-black text-[#243B2A] mt-1">{plotsMonitored}</div>
        </div>
        <div className="kawaii-card p-3.5 bg-[#EEF9E8]">
          <div className="text-[11px] font-bold text-[#3A5A42]">Cleared / 14D Total</div>
          <div className="font-mono text-2xl font-black text-[#1E562C] mt-1">
            {d14Cleared.toFixed(1)}t{' '}
            <span className="text-xs font-bold text-[#526B58]">/ {d14.toFixed(1)}t</span>
          </div>
          <div className="font-mono text-[10px] font-black text-[#2E7D32] mt-0.5">
            ₹{clearedValueLakhs.toFixed(1)}L Cleared
          </div>
        </div>
        <div className="kawaii-card p-3.5 bg-rose-50">
          <div className="text-[11px] font-bold text-rose-800">Active MRL Holds</div>
          <div className="font-mono text-2xl font-black text-rose-700 mt-1">{alerts.length}</div>
          <div className="font-mono text-[10px] font-black text-rose-800 mt-0.5">
            ₹{heldValueLakhs.toFixed(1)}L Rejection Prevented
          </div>
        </div>
        <div className="kawaii-card p-3.5">
          <div className="text-[11px] font-bold text-[#647A6A]">On-Site Geo-Proof</div>
          <div className="font-mono text-2xl font-black text-[#243B2A] mt-1">{geoRate}%</div>
        </div>
      </div>

      {/* Responsive 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column: Map + Forecast + Reefer */}
        <div className="lg:col-span-5 space-y-4">
          <div className="kawaii-card p-4 space-y-2.5 bg-white/95">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-black text-sm text-[#243B2A]">Regional Export Map</div>
                <div className="text-[11px] font-semibold text-[#526B58]">
                  Tap any pin to inspect audit dossier
                </div>
              </div>
              <div className="flex items-center gap-2 font-mono text-[10px] font-black">
                <span className="text-rose-600">● Hold</span>
                <span className="text-amber-600">● Med</span>
                <span className="text-emerald-700">● OK</span>
              </div>
            </div>
            <PlotGeoMap
              mode="regional"
              plots={plots}
              onSelectPlot={handleSelectPlot}
              heightClass="h-56"
            />
          </div>

          <div className="kawaii-card p-4 space-y-3 bg-white/95">
            <div>
              <div className="font-black text-sm text-[#243B2A]">Harvest & Reefer Planner</div>
              <div className="text-[11px] font-semibold text-[#526B58]">
                Cumulative export volume across 7, 14, and 30 days
              </div>
            </div>
            <div className="h-44">
              <canvas ref={canvasRef} />
            </div>
            <div className="bg-[#EEF9E8] border-2 border-[#7EC86E] rounded-xl px-3 py-2 flex items-center gap-2 font-mono text-xs font-black text-[#243B2A]">
              <Truck className="w-4 h-4 shrink-0 text-[#2E7D32]" />
              <span>
                Cleared 14d: {d14Cleared.toFixed(1)}t →{' '}
                {d14Cleared > 0 ? Math.ceil(d14Cleared / 10) : 0} × 10t Reefer
                {Math.ceil(d14Cleared / 10) === 1 ? '' : 's'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Dispatch Gatekeeper & Ledger */}
        <div className="lg:col-span-7 space-y-3">
          <div className="kawaii-card p-4 space-y-3 bg-white/95">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-black text-sm text-[#243B2A]">
                Export Dispatch Gatekeeper ({filteredPlots.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['ALL', 'All'],
                  ['HOLD', `Hold (${alerts.length})`],
                  ['CLEARED', 'Cleared'],
                  ['RECHECK', 'Re-Check'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      setFilter(key);
                    }}
                    className={`px-2.5 py-1 border-2 border-[#2E4735] rounded-full text-[11px] font-bold transition-colors ${
                      filter === key
                        ? 'bg-[#2E4735] text-[#D8F5CC]'
                        : 'bg-[#FAF6EE] text-[#243B2A] hover:bg-[#EEF9E8]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#647A6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by plot ID, farm, crop, region..."
                className="kawaii-input w-full pl-9 pr-3 py-2 text-xs font-semibold"
              />
            </div>

            <div className="space-y-2.5">
              {filteredPlots.map((plot) => {
                const latest = plot.inspections?.[0];
                const isHold = plot.latest_mrl_risk === 'High';
                const isMed = plot.latest_mrl_risk === 'Medium';
                return (
                  <div
                    key={plot.id}
                    className={`border-2 border-[#2E4735] rounded-2xl p-3.5 space-y-2.5 transition-colors ${
                      isHold ? 'bg-rose-50/80' : isMed ? 'bg-amber-50/80' : 'bg-[#FAFDF8]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[10px] font-black px-2 py-0.5 bg-[#243B2A] text-[#D8F5CC] rounded-full">
                            {plot.id}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-[#526B58]">
                            {plot.survey_no} · {plot.projected_yield_tonnes}t
                          </span>
                          {plot.recheck_requested && (
                            <span className="text-[10px] font-black px-2 py-0.5 bg-rose-500 text-white rounded-full">
                              Re-Check Pending
                            </span>
                          )}
                        </div>
                        <div className="font-black text-sm text-[#243B2A] mt-1">{plot.name}</div>
                        <div className="text-xs font-semibold text-[#526B58]">
                          {latest
                            ? `${latest.spray_advised} (${latest.phi_days ?? 0}d PHI) · ${latest.estimated_harvest_days}d to harvest`
                            : `${plot.crop} · No inspections yet`}
                        </div>
                      </div>
                      <MrlBadge risk={plot.latest_mrl_risk} compact />
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-black/10">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#243B2A]">
                        <CalendarClock className="w-3.5 h-3.5 text-[#2E7D32]" />
                        <span>
                          Safe Export: {plot.latest_safe_export_date}
                          {plot.latest_delay_days > 0 ? ` (+${plot.latest_delay_days}d)` : ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            haptics.tap();
                            setSelectedPlot(plot);
                          }}
                          className="kawaii-btn px-2.5 py-1 bg-white hover:bg-[#FAF6EE] text-[11px] font-bold flex items-center gap-1"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Dossier</span>
                        </button>

                        <a
                          href={farmerWhatsappUrl(plot)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => haptics.tap()}
                          className="kawaii-btn px-2.5 py-1 bg-[#A7E399] hover:bg-[#96DB86] text-[#1D3222] text-[11px] font-black flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>Alert Farmer</span>
                        </a>

                        {!plot.recheck_requested && (
                          <button
                            type="button"
                            disabled={requestingId === plot.id}
                            onClick={() => handleRequestRecheck(plot)}
                            className="kawaii-btn px-2.5 py-1 bg-[#FAF6EE] hover:bg-[#FDE68A] text-[#243B2A] text-[11px] font-bold flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{requestingId === plot.id ? '...' : 'Re-Check'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <PlotLedgerModal plot={selectedPlot} onClose={() => setSelectedPlot(null)} />

      <div className="pt-2 pb-2 text-center">
        <button
          type="button"
          disabled={resetting}
          onClick={handleResetDemo}
          className="text-xs font-bold text-[#647A6A] hover:text-rose-700 underline transition disabled:opacity-60"
        >
          {resetting ? 'Resetting SQLite Demo Data...' : 'Reset Demo Data'}
        </button>
      </div>
    </div>
  );
}
