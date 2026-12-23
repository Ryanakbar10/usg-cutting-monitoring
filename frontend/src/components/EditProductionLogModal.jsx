import { useEffect, useState } from 'react';
import { Pencil, Save, ShieldAlert, X } from 'lucide-react';
import api from '../api/client';
import SizeRatioInput, { getRatioSum } from './SizeRatioInput';

export default function EditProductionLogModal({ log, onClose, onSaved }) {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!log) {
      setForm(null);
      return;
    }
    setError('');
    setForm({
      production_date: log.production_date || '',
      recorded_time: String(log.recorded_time || '09:00').slice(0, 5),
      po_number: log.po_number || '',
      style: log.style || '',
      lot_number: log.lot_number || '',
      panel_name: log.panel_name || '',
      size: log.size || '',
      sewing_line: log.sewing_line || '',
      qty_actual: String(log.qty_actual ?? 0),
      qty_pcs: log.qty_pcs !== null && log.qty_pcs !== undefined ? String(log.qty_pcs) : '',
      layer: log.layer !== null && log.layer !== undefined ? String(log.layer) : '',
      ratio: log.ratio || '',
      qty_defect: String(log.qty_defect ?? 0),
      defect_note: log.defect_note || '',
      repair_status: log.repair_status || '',
      return_source: log.return_source || 'Sewing',
    });
  }, [log]);

  if (!log || !form) return null;

  const secCode = log.section?.code || '';
  const secUnit = log.section?.unit || 'Pcs';
  const isSpreading = secCode === 'spreading';
  const isSpecial = secCode === 'check_replace';
  const isSimplePcs = ['fuse', 'repinning', 'check_replace'].includes(secCode);
  const hideDefectField = isSpreading || isSimplePcs || secCode === 'loading';

  const handleLayerChange = (value) => {
    setForm((prev) => {
      const next = { ...prev, layer: value };
      const layerNum = Number(value || 0);
      const ratioSum = getRatioSum(next.ratio);
      if (layerNum > 0 && ratioSum > 0) {
        const autoPcs = String(layerNum * ratioSum);
        next.qty_actual = autoPcs;
        next.qty_pcs = autoPcs;
      }
      return next;
    });
  };

  const handleSizeRatioChange = ({ formatted, sizesSummary, ratioTotal }) => {
    setForm((prev) => {
      const next = {
        ...prev,
        ratio: formatted,
        size: sizesSummary || prev.size,
      };
      const layerNum = Number(next.layer || 0);
      if (layerNum > 0 && ratioTotal > 0) {
        const autoPcs = String(layerNum * ratioTotal);
        next.qty_actual = autoPcs;
        next.qty_pcs = autoPcs;
      }
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        production_date: form.production_date,
        recorded_time: form.recorded_time,
        po_number: form.po_number || null,
        style: form.style || null,
        lot_number: form.lot_number || null,
        panel_name: form.panel_name || null,
        size: form.size || null,
        sewing_line: form.sewing_line || null,
        qty_actual: Number(form.qty_actual || 0),
        qty_pcs: isSpreading ? Number(form.qty_actual || 0) : null,
        layer: isSpreading && form.layer !== '' ? Number(form.layer) : null,
        ratio: isSpreading && form.ratio.trim() !== '' ? form.ratio.trim() : null,
        qty_defect: hideDefectField ? 0 : Number(form.qty_defect || 0),
        defect_note: form.defect_note || null,
        repair_status: null,
        return_source: isSpecial && form.return_source ? form.return_source : null,
      };
      const res = await api.put(`/production-logs/${log.id}`, payload);
      onSaved?.(res.data.data, res.data.message);
      onClose?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal memperbarui data produksi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
              <Pencil className="h-3 w-3" />
              <span>Edit Data Section {log.section?.name}</span>
            </div>
            <h3 className="mt-1.5 text-lg font-bold text-slate-900">
              Perbarui Baris Output #{log.id}
            </h3>
            <p className="text-xs text-slate-500">
              Perubahan akan otomatis memperbarui total batch upload & dashboard monitoring.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 sm:col-span-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal</label>
            <input
              type="date"
              required
              value={form.production_date}
              onChange={(e) => setForm({ ...form, production_date: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Jam</label>
            <input
              type="time"
              required
              value={form.recorded_time}
              onChange={(e) => setForm({ ...form, recorded_time: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">No. PO</label>
            <input
              type="text"
              value={form.po_number}
              onChange={(e) => setForm({ ...form, po_number: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Style</label>
            <input
              type="text"
              value={form.style}
              onChange={(e) => setForm({ ...form, style: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">No. LOT</label>
            <input
              type="text"
              value={form.lot_number}
              onChange={(e) => setForm({ ...form, lot_number: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono font-semibold outline-none focus:border-blue-500"
            />
          </div>

          {isSpreading ? (
            <>
              <SizeRatioInput
                value={form.ratio}
                layer={form.layer}
                onChange={handleSizeRatioChange}
              />

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Layer</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={form.layer}
                  onChange={(e) => handleLayerChange(e.target.value)}
                  placeholder="Contoh: 50"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Jumlah Pcs (Hasil Gelaran)
                </label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  required
                  value={form.qty_actual}
                  onChange={(e) =>
                    setForm({ ...form, qty_actual: e.target.value, qty_pcs: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-blue-500"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Line / Line Sewing
                </label>
                <input
                  type="text"
                  value={form.sewing_line}
                  onChange={(e) => setForm({ ...form, sewing_line: e.target.value })}
                  placeholder="Contoh: 2, 3 A/B, Line 1"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Panel
                </label>
                <input
                  type="text"
                  value={form.panel_name}
                  onChange={(e) => setForm({ ...form, panel_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Size (Huruf / Angka)
                </label>
                <input
                  type="text"
                  value={form.size}
                  onChange={(e) => setForm({ ...form, size: e.target.value })}
                  placeholder="Contoh: M, L, XL atau 2, 4, 6, 8"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {isSimplePcs ? 'Jumlah Pcs' : `Qty Aktual (${secUnit})`}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={form.qty_actual}
                  onChange={(e) => setForm({ ...form, qty_actual: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              {!hideDefectField && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Qty Defect</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={form.qty_defect}
                    onChange={(e) => setForm({ ...form, qty_defect: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-blue-500"
                  />
                </div>
              )}
            </>
          )}

          {isSpecial && (
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Asal Barang Return
              </label>
              <select
                value={form.return_source || 'Sewing'}
                onChange={(e) => setForm({ ...form, return_source: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-blue-500"
              >
                {['Cutting', 'Repinning', 'Sewing', 'Washing', 'Fuse', 'Lainnya'].map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Catatan Defect / Keterangan
            </label>
            <input
              type="text"
              value={form.defect_note}
              onChange={(e) => setForm({ ...form, defect_note: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>

          <div className="mt-1 flex justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5BE0] px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
