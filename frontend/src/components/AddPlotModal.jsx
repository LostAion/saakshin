import { useState } from 'react';
import { Crosshair, Plus, X } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { haptics } from '../utils/haptics';

export function AddPlotModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({
    id: '',
    name: '',
    farmer: '',
    farmer_phone: '',
    crop: '',
    region: '',
    survey_no: '',
    acreage: '3.5',
    lat: '19.9975',
    lng: '73.7898',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  function useCurrentGps() {
    haptics.tap();
    if (!navigator.geolocation) {
      haptics.warn();
      setError('Geolocation is not supported by this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        haptics.pop();
        setForm((prev) => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        }));
        setError('');
      },
      (err) => {
        haptics.warn();
        setError(`GPS error: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    haptics.tap();
    setError('');
    setSaving(true);
    try {
      const res = await apiFetch('/api/plots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: form.id.trim() || null,
          name: form.name.trim(),
          farmer: form.farmer.trim(),
          farmer_phone: form.farmer_phone.trim(),
          crop: form.crop.trim(),
          region: form.region.trim(),
          survey_no: form.survey_no.trim() || 'Survey 1/A',
          acreage: parseFloat(form.acreage) || 3.0,
          lat: parseFloat(form.lat),
          lng: parseFloat(form.lng),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || 'Could not register plot');
      }
      const created = await res.json();
      haptics.success();
      setForm({
        id: '',
        name: '',
        farmer: '',
        farmer_phone: '',
        crop: '',
        region: '',
        survey_no: '',
        acreage: '3.5',
        lat: '19.9975',
        lng: '73.7898',
      });
      await onCreated?.(created);
      onClose();
    } catch (err) {
      haptics.warn();
      setError(err.message || 'Failed to register plot');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#1B2B1F]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="kawaii-card w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden bg-[#FAF6EE] animate-pop-in">
        <div className="bg-[#2E4735] text-white px-4 py-3.5 flex items-center justify-between border-b-2 border-[#2E4735]">
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#A7E399]" />
            <span className="font-black text-sm tracking-tight">Register Farm Plot</span>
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

        <form onSubmit={handleSubmit} className="p-4 space-y-3 overflow-y-auto">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-[#425A48] mb-1">
                Plot Code (Optional)
              </label>
              <input
                value={form.id}
                onChange={(e) => setForm({ ...form, id: e.target.value })}
                placeholder="e.g. PLOT-25"
                className="kawaii-input w-full px-3 py-2 text-xs font-mono font-bold uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#425A48] mb-1">
                Survey / Gat No.
              </label>
              <input
                required
                value={form.survey_no}
                onChange={(e) => setForm({ ...form, survey_no: e.target.value })}
                placeholder="Gat No. 74/B"
                className="kawaii-input w-full px-3 py-2 text-xs font-mono font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#425A48] mb-1">
              Farm / Plot Name
            </label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Plot 25 – Pawar Vineyard"
              className="kawaii-input w-full px-3 py-2 text-xs font-bold"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-[#425A48] mb-1">
                Farmer Name
              </label>
              <input
                required
                value={form.farmer}
                onChange={(e) => setForm({ ...form, farmer: e.target.value })}
                placeholder="Mahesh Pawar"
                className="kawaii-input w-full px-3 py-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#425A48] mb-1">
                WhatsApp Phone
              </label>
              <input
                value={form.farmer_phone}
                onChange={(e) => setForm({ ...form, farmer_phone: e.target.value })}
                placeholder="+91 9876543210"
                className="kawaii-input w-full px-3 py-2 text-xs font-mono font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-[#425A48] mb-1">
                Crop & Variety
              </label>
              <input
                required
                value={form.crop}
                onChange={(e) => setForm({ ...form, crop: e.target.value })}
                placeholder="Grapes (Sharad)"
                className="kawaii-input w-full px-3 py-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#425A48] mb-1">
                Region / District
              </label>
              <input
                required
                value={form.region}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
                placeholder="Sangli, Maharashtra"
                className="kawaii-input w-full px-3 py-2 text-xs font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-[#425A48] mb-1">Acres</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={form.acreage}
                onChange={(e) => setForm({ ...form, acreage: e.target.value })}
                className="kawaii-input w-full px-2.5 py-2 text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#425A48] mb-1">Latitude</label>
              <input
                type="number"
                step="any"
                required
                value={form.lat}
                onChange={(e) => setForm({ ...form, lat: e.target.value })}
                className="kawaii-input w-full px-2.5 py-2 text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#425A48] mb-1">Longitude</label>
              <input
                type="number"
                step="any"
                required
                value={form.lng}
                onChange={(e) => setForm({ ...form, lng: e.target.value })}
                className="kawaii-input w-full px-2.5 py-2 text-xs font-mono font-bold"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={useCurrentGps}
            className="kawaii-btn w-full py-2 px-3 bg-white hover:bg-[#F4FAEF] text-xs font-black flex items-center justify-center gap-1.5"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Fill From Current Device GPS</span>
          </button>

          {error && (
            <div className="bg-rose-100 border-2 border-rose-400 rounded-xl px-3 py-2 text-xs font-bold text-rose-900">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="kawaii-btn w-full py-3 bg-[#A7E399] hover:bg-[#96DB86] text-[#1D3222] font-black text-sm"
          >
            {saving ? 'Saving Plot...' : 'Save Plot to Registry'}
          </button>
        </form>
      </div>
    </div>
  );
}
