import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X, FileCheck2, QrCode, ExternalLink } from 'lucide-react';
import { haptics } from '../utils/haptics';
import { GeoBadge, MrlBadge } from './Badges';

export function PlotLedgerModal({ plot, onClose }) {
  const [qrDataUrl, setQrDataUrl] = useState('');

  const passportPath = plot ? `/lot/${encodeURIComponent(plot.id)}` : '';
  const passportUrl =
    typeof window !== 'undefined' && passportPath
      ? `${window.location.origin}${passportPath}`
      : passportPath;

  useEffect(() => {
    let active = true;
    if (!passportUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(passportUrl, {
      width: 140,
      margin: 1,
      color: { dark: '#1B2B1F', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [passportUrl]);

  if (!plot) return null;

  const gateStatus =
    plot.latest_mrl_risk === 'High'
      ? `Hold · Safe Export ${plot.latest_safe_export_date}`
      : plot.latest_mrl_risk === 'Medium'
      ? 'Buffer Review · Lab Test Advised'
      : 'Cleared for EU / APEDA Dispatch';

  return (
    <div className="fixed inset-0 z-50 bg-[#1B2B1F]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        id="print-audit-dossier"
        className="kawaii-card bg-[#FAF6EE] w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-pop-in"
      >
        <div className="bg-white px-4 py-3.5 border-b-2 border-[#2E4735] flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[10px] font-black px-2 py-0.5 bg-[#243B2A] text-[#D8F5CC] rounded-full">
                {plot.id}
              </span>
              <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full border border-[#7EC86E] bg-[#EEF9E8] text-[#243B2A]">
                EU / APEDA Audit Dossier
              </span>
            </div>
            <h3 className="font-black text-base text-[#243B2A] truncate">{plot.name}</h3>
            <p className="text-xs font-bold text-[#526B58]">
              {plot.crop} · {plot.region} · Grower: {plot.farmer}
            </p>
            <p className="font-mono text-[11px] font-bold text-[#647A6A]">
              {plot.survey_no} · {plot.acreage ?? plot.area_acres} ac · GPS:{' '}
              {plot.lat?.toFixed(4)}, {plot.lng?.toFixed(4)}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 no-print">
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                window.print();
              }}
              className="kawaii-btn px-3 py-1.5 bg-[#A7E399] hover:bg-[#96DB86] text-[#1D3222] font-black text-xs flex items-center gap-1"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onClose();
              }}
              className="kawaii-btn p-1.5 bg-white hover:bg-[#FAF6EE] text-[#243B2A]"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Gate Summary Bar */}
        <div
          className={`px-4 py-2 border-b-2 border-[#2E4735] flex items-center justify-between gap-2 font-mono text-xs font-black ${
            plot.latest_mrl_risk === 'High'
              ? 'bg-rose-100 text-rose-950'
              : plot.latest_mrl_risk === 'Medium'
              ? 'bg-amber-100 text-amber-950'
              : 'bg-[#E6F7DF] text-[#243B2A]'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <FileCheck2 className="w-4 h-4" />
            <span>{gateStatus}</span>
          </span>
          <span>{plot.projected_yield_tonnes} t</span>
        </div>

        {/* Scannable QR Lot Passport Strip */}
        <div className="bg-white px-4 py-2.5 border-b border-[#CFE0C3] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Lot Passport for ${plot.id}`}
                className="w-14 h-14 rounded-lg border border-[#2E4735] shrink-0 bg-white p-0.5"
              />
            ) : (
              <div className="w-14 h-14 rounded-lg border border-[#CFE0C3] flex items-center justify-center shrink-0">
                <QrCode className="w-6 h-6 text-[#526B58]" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-xs font-black text-[#243B2A]">
                EU / APEDA Scannable Lot Passport
              </div>
              <div className="text-[11px] font-semibold text-[#526B58] truncate">
                Scan QR on crate/carton to verify live MRL clearance
              </div>
            </div>
          </div>
          <a
            href={passportPath}
            target="_blank"
            rel="noopener noreferrer"
            className="no-print shrink-0 kawaii-btn px-2.5 py-1.5 bg-[#FAF6EE] hover:bg-[#EEF9E8] text-[11px] font-black text-[#243B2A] flex items-center gap-1"
          >
            <span>Open</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          {(plot.inspections || []).length === 0 ? (
            <div className="kawaii-card-sm p-6 text-center text-xs font-bold text-[#526B58]">
              No inspections logged for this plot yet.
            </div>
          ) : (
            (plot.inspections || []).map((insp) => (
              <div key={insp.id} className="kawaii-card-sm p-3.5 space-y-2.5 bg-white">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-black text-[#243B2A]">
                      {(insp.created_at || '').split('T')[0]}
                    </span>
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 bg-[#FAF6EE] border border-[#CFE0C3] rounded-full">
                      {insp.language}
                    </span>
                    {insp.synced_from_offline && (
                      <span className="font-mono text-[10px] font-black px-2 py-0.5 bg-amber-100 border border-amber-300 rounded-full">
                        Offline Synced
                      </span>
                    )}
                  </div>
                  <MrlBadge risk={insp.mrl_risk} compact />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <GeoBadge status={insp.geo_status} label={insp.geo_label} />
                  <span className="font-mono text-[11px] font-bold text-[#526B58]">
                    Safe Export: {insp.safe_export_date}
                    {insp.delay_days > 0 ? ` (+${insp.delay_days}d delay)` : ''}
                  </span>
                </div>

                {insp.transcript && (
                  <div className="bg-[#FAF6EE] border border-[#CFE0C3] rounded-xl p-2.5 text-xs italic font-medium text-[#243B2A] space-y-2">
                    <div>"{insp.transcript}"</div>
                    {insp.audio_url && (
                      <audio controls src={insp.audio_url} className="w-full h-8 no-print" />
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-[#EEF4E8]">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#647A6A] block">
                      Issue
                    </span>
                    <span className="font-bold">{insp.crop_issue}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#647A6A] block">
                      Growth Stage
                    </span>
                    <span className="font-bold">{insp.growth_stage || 'Pre-Harvest'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#647A6A] block">
                      Spray Advised
                    </span>
                    <span className="font-bold">{insp.spray_advised}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#647A6A] block">
                      Dosage
                    </span>
                    <span className="font-mono font-bold">
                      {insp.dosage || 'Standard label dose'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#647A6A] block">
                      Harvest / PHI
                    </span>
                    <span className="font-mono font-bold">
                      {insp.estimated_harvest_days}d (PHI: {insp.phi_days ?? 0}d)
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#647A6A] block">
                      Yield & Grade
                    </span>
                    <span className="font-mono font-bold">
                      {insp.projected_yield_tonnes} t ({insp.yield_grade})
                    </span>
                  </div>
                </div>

                {insp.photo_path && (
                  <img
                    src={insp.photo_path}
                    alt="Crop evidence"
                    className="w-full h-44 object-cover rounded-xl border-2 border-[#2E4735]"
                  />
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
