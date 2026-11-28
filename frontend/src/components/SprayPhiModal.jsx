import { useState } from 'react';
import { FlaskConical, X, ShieldCheck, AlertOctagon, Clock } from 'lucide-react';
import { haptics } from '../utils/haptics';
import { evaluatePhiAndMrlLocal, PHI_REFERENCE_LIST } from '../utils/offlineAndMrl';

export function SprayPhiModal({ open, onClose }) {
  const [selectedSpray, setSelectedSpray] = useState('Sulfur Spray');
  const [customSpray, setCustomSpray] = useState('');
  const [harvestDays, setHarvestDays] = useState(12);

  if (!open) return null;

  const activeSpray = customSpray.trim() || selectedSpray;
  const daysNum = Math.max(0, Math.min(365, Number(harvestDays) || 0));
  const result = evaluatePhiAndMrlLocal(activeSpray, daysNum);

  const safeAlternatives = PHI_REFERENCE_LIST.filter((c) => c.phiDays <= daysNum).slice(0, 4);

  return (
    <div className="fixed inset-0 z-50 bg-[#1B2B1F]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="kawaii-card w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden bg-[#FAF6EE] animate-pop-in">
        <div className="bg-[#2E4735] text-white px-4 py-3.5 flex items-center justify-between border-b-2 border-[#2E4735]">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-[#A7E399]" />
            <span className="font-black text-sm tracking-tight">
              Safe-Spray & PHI Calculator
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onClose();
            }}
            className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          <p className="text-xs font-semibold text-[#526B58] leading-relaxed">
            Check before spraying: pick a chemical and days left until harvest to verify EU
            Maximum Residue Limit (MRL) clearance.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#425A48] mb-1">
                Chemical / Bio-Input
              </label>
              <select
                value={selectedSpray}
                onChange={(e) => {
                  haptics.tap();
                  setSelectedSpray(e.target.value);
                  setCustomSpray('');
                }}
                className="kawaii-input w-full px-3 py-2 text-xs font-bold"
              >
                {PHI_REFERENCE_LIST.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name} ({item.phiDays}d PHI)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#425A48] mb-1">
                Days Until Harvest
              </label>
              <input
                type="number"
                min="0"
                max="120"
                value={harvestDays}
                onChange={(e) => setHarvestDays(e.target.value)}
                className="kawaii-input w-full px-3 py-2 text-sm font-mono font-black"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#425A48] mb-1">
              Or Type Custom Chemical Name
            </label>
            <input
              type="text"
              value={customSpray}
              onChange={(e) => setCustomSpray(e.target.value)}
              placeholder="e.g. Chlorpyrifos, Neem, Azoxystrobin..."
              className="kawaii-input w-full px-3 py-2 text-xs font-semibold"
            />
          </div>

          {/* Verdict Box */}
          <div
            className={`p-4 border-2 rounded-2xl space-y-2 transition-colors duration-200 ${
              result.risk === 'High'
                ? 'bg-rose-50 border-rose-400'
                : result.risk === 'Medium'
                ? 'bg-amber-50 border-amber-400'
                : 'bg-[#EEF9E8] border-[#7EC86E]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-black text-sm text-[#243B2A]">
                {result.risk === 'High' ? (
                  <AlertOctagon className="w-5 h-5 text-rose-600" />
                ) : result.risk === 'Medium' ? (
                  <Clock className="w-5 h-5 text-amber-700" />
                ) : (
                  <ShieldCheck className="w-5 h-5 text-[#2E7D32]" />
                )}
                <span>
                  {result.risk === 'High'
                    ? 'Hold — Too close to harvest'
                    : result.risk === 'Medium'
                    ? 'Tight buffer — Lab test advised'
                    : 'Cleared for EU Export'}
                </span>
              </div>
              <span className="font-mono text-xs font-black px-2.5 py-0.5 bg-white border-2 border-[#2E4735] rounded-full">
                {result.phiDays}d PHI
              </span>
            </div>

            <div className="text-xs font-bold text-[#243B2A]">{result.reason}</div>
            <div className="font-mono text-xs font-black pt-2 border-t border-black/10 flex items-center justify-between">
              <span>Safe Export: {result.safeDate}</span>
              {result.delayDays > 0 && (
                <span className="text-rose-700">Delay +{result.delayDays}d</span>
              )}
            </div>
          </div>

          {/* Safer Alternatives */}
          {result.risk !== 'Low' && safeAlternatives.length > 0 && (
            <div className="bg-white border-2 border-[#CFE0C3] rounded-2xl p-3.5 space-y-2 animate-pop-in">
              <div className="text-[11px] font-bold text-[#425A48]">
                Safe options for a {daysNum}-day harvest window:
              </div>
              <div className="flex flex-wrap gap-2">
                {safeAlternatives.map((alt) => (
                  <button
                    key={alt.name}
                    type="button"
                    onClick={() => {
                      haptics.pop();
                      setSelectedSpray(alt.name);
                      setCustomSpray('');
                    }}
                    className="kawaii-btn px-3 py-1 bg-[#F4FAEF] hover:bg-[#A7E399] text-[11px] font-bold font-mono"
                  >
                    {alt.name} ({alt.phiDays}d)
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
