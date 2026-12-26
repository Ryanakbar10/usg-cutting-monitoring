import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Lock,
  Pencil,
  PlusCircle,
  ShieldAlert,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  downloadSectionTemplate,
  formatNumberID,
  parseSpreadsheetFile,
} from '../utils/formatters';
import EditProductionLogModal from './EditProductionLogModal';
import LoginAccessPanel from './LoginAccessPanel';
import SearchableSelect from './SearchableSelect';
import SizeRatioInput, { ALL_USG_SIZES, getRatioSum } from './SizeRatioInput';

const SIZE_SUGGESTIONS = ALL_USG_SIZES;
const RETURN_SOURCES = ['Cutting', 'Repinning', 'Sewing', 'Washing', 'Fuse', 'Lainnya'];

export default function UploadInputView({
  sections,
  selectedDate,
  initialSectionId,
  initialPlanCut,
  onOpenLogin,
  onGoToSettings,
  onDataMutated,
}) {
  const { user, isAdmin, canManageSection } = useAuth();
  const [mode, setMode] = useState('manual'); // 'upload' | 'manual'
  const [sectionId, setSectionId] = useState('');
  const [prodDate, setProdDate] = useState(selectedDate);
  const [batches, setBatches] = useState([]);
  const [statusMsg, setStatusMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Active Plan Cut state
  const [cutPlans, setCutPlans] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState('');

  // Spreading LOT reference state (used by Cutting, Numbering, Fuse, Repinning, Check & Replace, Loading)
  const [spreadingLots, setSpreadingLots] = useState([]);
  const [selectedSpreadKey, setSelectedSpreadKey] = useState('');
  const [allowManualRef, setAllowManualRef] = useState(false);
  const [otherDefectNotes, setOtherDefectNotes] = useState([]);

  // Uploaded / Existing section logs state (for Leader to view & edit!)
  const [sectionLogs, setSectionLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [filterBatch, setFilterBatch] = useState(null);
  const [editingLog, setEditingLog] = useState(null);

  // Upload state
  const [fileName, setFileName] = useState('');
  const [previewRows, setPreviewRows] = useState([]);
  const [uploadNotes, setUploadNotes] = useState('');
  const [uploading, setUploading] = useState(false);

  // Manual form state
  const [form, setForm] = useState({
    recorded_time: '09:00',
    po_number: '',
    style: '',
    lot_number: '',
    panel_name: '',
    size: '',
    sewing_line: '',
    qty_actual: '',
    qty_pcs: '',
    layer: '',
    ratio: '',
    qty_defect: '0',
    defect_note: '',
    repair_status: 'repaired',
    return_source: 'Sewing',
  });
  const [savingManual, setSavingManual] = useState(false);

  useEffect(() => {
    setProdDate(selectedDate);
  }, [selectedDate]);

  // Select initial section (single Petugas Input Cutting can switch freely across all active sections)
  useEffect(() => {
    if (!sections.length) return;
    if (initialSectionId) {
      setSectionId(String(initialSectionId));
    } else if (!sectionId || !sections.some((s) => String(s.id) === String(sectionId))) {
      setSectionId(String(sections[0].id));
    }
  }, [sections, initialSectionId]);

  const activeSection = sections.find((s) => String(s.id) === String(sectionId));
  const allowed = activeSection ? canManageSection(activeSection.id) : false;
  const secCode = activeSection?.code || '';
  const isSpreading = secCode === 'spreading';
  const isSpecial = secCode === 'check_replace';
  const isFuseOrRepinning = secCode === 'fuse' || secCode === 'repinning';
  const isLoading = secCode === 'loading';
  const isCuttingOrNumbering = secCode === 'cutting' || secCode === 'numbering';
  const usesSpreadingRef = [
    'cutting',
    'numbering',
    'fuse',
    'repinning',
    'check_replace',
    'loading',
  ].includes(secCode);

  // Fetch Plan Cuts for selected date PLUS unfinished carry-over plans from previous days
  const fetchCutPlans = useCallback(async () => {
    if (!activeSection || usesSpreadingRef) return;
    try {
      const res = await api.get('/cut-plans', {
        params: {
          date: prodDate,
          include_running: 1,
        },
      });
      const activeOnly = (res.data.plans || [])
        .filter((p) => p.status !== 'done' || Number(p.plan_qty_pcs || 0) > 0)
        .sort((a, b) => {
          const rank = (p) => {
            const isToday = !p.is_carry_over;
            const hasDaily = Number(p.plan_qty_pcs || 0) > 0;
            if (isToday && hasDaily) return 0;
            if (isToday) return 1;
            if (hasDaily) return 2;
            return 3;
          };
          const ra = rank(a);
          const rb = rank(b);
          if (ra !== rb) return ra - rb;
          return Number(b.plan_qty_pcs || 0) - Number(a.plan_qty_pcs || 0);
        });
      setCutPlans(activeOnly);
    } catch {
      setCutPlans([]);
    }
  }, [prodDate, activeSection, usesSpreadingRef]);

  // Fetch Style, PO & LOT from Spreading for Fuse, Repinning, and Check & Replace
  const fetchSpreadingLots = useCallback(async () => {
    if (!activeSection || !usesSpreadingRef) return;
    try {
      const res = await api.get('/spreading-lots', {
        params: {
          section_id: activeSection.id,
        },
      });
      setSpreadingLots(res.data.lots || []);
    } catch {
      setSpreadingLots([]);
    }
  }, [activeSection, usesSpreadingRef]);

  // Fetch defect notes recorded in other sections so Check & Replace sees them automatically
  const fetchOtherDefectNotes = useCallback(async () => {
    if (!isSpecial) {
      setOtherDefectNotes([]);
      return;
    }
    try {
      const res = await api.get('/production-logs', {
        params: {
          has_note: 1,
          exclude_section_code: 'check_replace',
          per_page: 12,
        },
      });
      setOtherDefectNotes(res.data.data || []);
    } catch {
      setOtherDefectNotes([]);
    }
  }, [isSpecial]);

  const fetchBatches = useCallback(async () => {
    if (!sectionId) return;
    try {
      const res = await api.get('/upload-batches', {
        params: { section_id: sectionId },
      });
      setBatches(res.data.data || []);
    } catch {
      // ignore
    }
  }, [sectionId]);

  const fetchSectionLogs = useCallback(async () => {
    if (!sectionId) return;
    setLoadingLogs(true);
    try {
      const params = {
        section_id: sectionId,
        per_page: 50,
      };
      if (filterBatch) {
        params.upload_batch_id = filterBatch.id;
      } else {
        params.date = prodDate;
      }
      const res = await api.get('/production-logs', { params });
      setSectionLogs(res.data.data || []);
    } finally {
      setLoadingLogs(false);
    }
  }, [sectionId, prodDate, filterBatch]);

  useEffect(() => {
    fetchCutPlans();
    fetchSpreadingLots();
    fetchOtherDefectNotes();
    fetchBatches();
  }, [fetchCutPlans, fetchSpreadingLots, fetchOtherDefectNotes, fetchBatches]);

  useEffect(() => {
    fetchSectionLogs();
  }, [fetchSectionLogs]);

  // If navigated from Plan Cut "Input" button, auto-select that plan
  useEffect(() => {
    if (initialPlanCut) {
      setMode('manual');
      applySelectedPlan(initialPlanCut);
    }
  }, [initialPlanCut]);

  const applySelectedPlan = (plan) => {
    if (!plan) {
      setSelectedPlanId('');
      return;
    }
    setSelectedPlanId(String(plan.id));
    setForm((prev) => ({
      ...prev,
      po_number: plan.po_number || '',
      style: plan.style || '',
      sewing_line: plan.line || prev.sewing_line,
      panel_name:
        plan.panel_list && plan.panel_list.length > 0
          ? plan.panel_list[0]
          : prev.panel_name,
    }));
  };

  const applySelectedSpreadLot = (lotItem) => {
    if (!lotItem) {
      setSelectedSpreadKey('');
      return;
    }
    setAllowManualRef(false);
    setSelectedSpreadKey(lotItem.key);
    setSelectedPlanId(lotItem.cut_plan_id ? String(lotItem.cut_plan_id) : '');
    setForm((prev) => ({
      ...prev,
      po_number: lotItem.po_number || '',
      style: lotItem.style || '',
      lot_number: lotItem.lot_number || '',
      sewing_line: lotItem.line || prev.sewing_line,
      size: lotItem.size || prev.size,
    }));
  };

  const applyDefectNoteRef = (noteLog) => {
    const matchedSpread = spreadingLots.find(
      (l) =>
        l.po_number.toLowerCase() === String(noteLog.po_number || '').toLowerCase() &&
        l.style.toLowerCase() === String(noteLog.style || '').toLowerCase() &&
        l.lot_number.toLowerCase() === String(noteLog.lot_number || '').toLowerCase()
    );

    if (matchedSpread) {
      setSelectedSpreadKey(matchedSpread.key);
      setAllowManualRef(false);
    } else {
      setSelectedSpreadKey('');
      setAllowManualRef(true);
    }

    const sourceMap = {
      cutting: 'Cutting',
      repinning: 'Repinning',
      fuse: 'Fuse',
      sewing: 'Sewing',
    };

    const rawPanel = String(noteLog.panel_name || '');
    const cleanPanel = ['Full Roll Fabric', '1 Set Lengkap', '-'].includes(rawPanel) ? '' : rawPanel;

    setForm((prev) => ({
      ...prev,
      po_number: noteLog.po_number || prev.po_number,
      style: noteLog.style || prev.style,
      lot_number: noteLog.lot_number || prev.lot_number,
      return_source: sourceMap[noteLog.section?.code] || 'Lainnya',
      panel_name: cleanPanel || prev.panel_name,
      size: noteLog.size && noteLog.size !== '-' ? noteLog.size : prev.size,
      defect_note: noteLog.defect_note || prev.defect_note,
    }));
  };

  const selectedPlan = cutPlans.find((p) => String(p.id) === String(selectedPlanId));
  const selectedSpreadLot = spreadingLots.find((l) => l.key === selectedSpreadKey);

  // Soft warning calculation for over-cut / over-spread / over-spreading-lot
  const remainingForSelectedPlan = usesSpreadingRef
    ? selectedSpreadLot
      ? selectedSpreadLot.section_balance_pcs
      : null
    : selectedPlan
      ? isSpreading
        ? selectedPlan.balance_spreading_yds
        : selectedPlan.balance_cutting_pcs
      : null;
  const inputQtyNum = Number(form.qty_actual || 0);
  const isOverPlan =
    !isSpecial &&
    remainingForSelectedPlan !== null &&
    inputQtyNum > 0 &&
    inputQtyNum > remainingForSelectedPlan;

  // Gate: Must log in first before filling/uploading data
  if (!user) {
    return (
      <LoginAccessPanel
        title="Masuk untuk Input & Upload Data"
        subtitle="Ketik sandi Petugas Input Cutting untuk mengisi output section, atau sandi Petugas WIP & Plan Cut untuk mengelola jadwal potong."
      />
    );
  }

  const handleFileChange = async (e) => {
    setErrorMsg('');
    setStatusMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (!parsed.length) {
        setErrorMsg('File tidak berisi baris valid (pastikan ada kolom qty_actual / qty).');
        setPreviewRows([]);
        return;
      }
      setFileName(file.name);
      setPreviewRows(parsed);
    } catch {
      setErrorMsg('Gagal membaca file Excel/CSV. Pastikan format file valid (.xlsx, .xls, .csv).');
    }
  };

  const handleConfirmUpload = async () => {
    if (!previewRows.length || !allowed) return;
    setUploading(true);
    setErrorMsg('');
    setStatusMsg(null);
    try {
      const res = await api.post('/production-logs/upload', {
        section_id: Number(sectionId),
        production_date: prodDate,
        file_name: fileName,
        notes: uploadNotes || undefined,
        rows: previewRows,
      });
      setStatusMsg(res.data.message);
      setPreviewRows([]);
      setFileName('');
      setUploadNotes('');
      setFilterBatch(res.data.batch || null);
      fetchBatches();
      fetchCutPlans();
      fetchSpreadingLots();
      fetchSectionLogs();
      onDataMutated?.();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Gagal mengunggah data ke server.');
    } finally {
      setUploading(false);
    }
  };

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

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!allowed) return;
    setSavingManual(true);
    setErrorMsg('');
    setStatusMsg(null);
    try {
      const panelToSave = isSpreading
        ? 'Full Roll Fabric'
        : isCuttingOrNumbering || isLoading
          ? '1 Set Lengkap'
          : form.panel_name || null;

      const res = await api.post('/production-logs', {
        section_id: Number(sectionId),
        cut_plan_id: selectedPlanId ? Number(selectedPlanId) : null,
        production_date: prodDate,
        recorded_time: form.recorded_time,
        po_number: form.po_number || null,
        style: form.style || null,
        lot_number: form.lot_number || null,
        panel_name: panelToSave,
        size: form.size || selectedSpreadLot?.size || null,
        sewing_line: form.sewing_line || selectedSpreadLot?.line || selectedPlan?.line || null,
        qty_actual: Number(form.qty_actual),
        qty_pcs: isSpreading ? Number(form.qty_actual || 0) : null,
        layer: isSpreading && form.layer !== '' ? Number(form.layer) : null,
        ratio: isSpreading && form.ratio.trim() !== '' ? form.ratio.trim() : null,
        qty_defect:
          isSpreading || isLoading || isFuseOrRepinning || isSpecial
            ? 0
            : Number(form.qty_defect || 0),
        defect_note: form.defect_note || null,
        repair_status: null,
        return_source: isSpecial ? form.return_source || null : null,
      });
      setStatusMsg(res.data.message);
      setForm((prev) => ({
        ...prev,
        qty_actual: '',
        qty_pcs: '',
        layer: '',
        ratio: '',
        qty_defect: '0',
        defect_note: '',
      }));
      fetchCutPlans();
      fetchSpreadingLots();
      fetchSectionLogs();
      onDataMutated?.();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Gagal menyimpan data manual.');
    } finally {
      setSavingManual(false);
    }
  };

  const handleDeleteBatch = async (batchId) => {
    if (!window.confirm('Yakin ingin menghapus batch upload ini beserta seluruh baris datanya?')) {
      return;
    }
    try {
      const res = await api.delete(`/upload-batches/${batchId}`);
      setStatusMsg(res.data.message);
      if (filterBatch?.id === batchId) setFilterBatch(null);
      fetchBatches();
      fetchSectionLogs();
      fetchCutPlans();
      fetchSpreadingLots();
      onDataMutated?.();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Gagal menghapus batch upload.');
    }
  };

  const handleDeleteRow = async (log) => {
    if (!window.confirm(`Hapus baris data ${log.po_number || ''} (${log.lot_number || '-'})?`)) {
      return;
    }
    try {
      const res = await api.delete(`/production-logs/${log.id}`);
      setStatusMsg(res.data.message);
      fetchBatches();
      fetchSectionLogs();
      fetchCutPlans();
      fetchSpreadingLots();
      onDataMutated?.();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Gagal menghapus data.');
    }
  };

  // Non-leader / non-manager accounts (Admin, Attendance Leader) see a clean notice
  if (user.role !== 'leader' && user.role !== 'manager') {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <Lock className="h-6 w-6" />
        </div>
        <h3 className="mt-3 text-base font-bold text-amber-950">
          {isAdmin ? 'Akun Admin Sistem' : 'Akses Terbatas'}
        </h3>
        <p className="mt-1 text-xs text-amber-900">
          {isAdmin
            ? 'Admin Sistem hanya mengelola menu Pengaturan (Akun, Role & Sandi) dan tidak dapat menginput atau mengedit data produksi section.'
            : 'Hanya Petugas Input Cutting yang dapat mengisi output produksi, atau Manager untuk memantau data.'}
        </p>
        {isAdmin && onGoToSettings && (
          <button
            type="button"
            onClick={onGoToSettings}
            className="mt-4 rounded-xl bg-[#2F5BE0] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Buka Pengaturan
          </button>
        )}
      </div>
    );
  }

  const isReadOnlyManager = user.role === 'manager';

  return (
    <div className="space-y-5">
      {/* Unified Section Switcher for Petugas Input Cutting & Manager (Read-Only) */}
      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Pilih Section Produksi
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              <strong className="text-slate-700">{user.name}</strong> —{' '}
              {isReadOnlyManager
                ? 'pilih section untuk memantau riwayat upload & rincian output (Mode Lihat).'
                : 'pilih section yang akan diisi, diunggah, atau diedit.'}
            </p>
          </div>

          <input
            type="date"
            value={prodDate}
            onChange={(e) => {
              setProdDate(e.target.value);
              setFilterBatch(null);
            }}
            className="h-9 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 sm:w-auto"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {sections.map((sec) => {
            const isSelected = String(sec.id) === String(sectionId);
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setSectionId(String(sec.id));
                  setFilterBatch(null);
                  setStatusMsg(null);
                  setErrorMsg('');
                  setSelectedPlanId('');
                  setSelectedSpreadKey('');
                  setAllowManualRef(false);
                }}
                style={isSelected ? { backgroundColor: sec.color } : undefined}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  isSelected
                    ? 'text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {!isSelected && (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: sec.color }}
                  />
                )}
                <span>{sec.name}</span>
                <span className={isSelected ? 'opacity-80' : 'text-slate-400'}>
                  ({sec.unit})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Alerts */}
      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!allowed && !isReadOnlyManager ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-900">
          Hanya akun <strong>Petugas Input Cutting</strong> yang dapat mengisi atau mengedit data produksi.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left Panel: Upload or Manual Input (hidden in Manager Read-Only mode) */}
            {allowed && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-7">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Update Data: {activeSection?.name} ({activeSection?.unit})
                  </h3>
                  <p className="text-xs text-slate-500">{activeSection?.subtitle}</p>
                </div>
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setMode('manual')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      mode === 'manual' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    {usesSpreadingRef ? 'Input dari Spreading' : 'Input dari Plan Cut'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('upload')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      mode === 'upload' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <UploadCloud className="h-3.5 w-3.5" />
                    Upload Excel/CSV
                  </button>
                </div>
              </div>

              {mode === 'upload' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3.5">
                    <div className="flex items-center gap-2.5 text-xs text-slate-600">
                      <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                      <span>
                        Gunakan template Excel khusus <strong>{activeSection?.name}</strong> (data
                        yang sudah di-upload tetap bisa diedit per baris di bawah).
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadSectionTemplate(activeSection)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Template (.xlsx)
                    </button>
                  </div>

                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/50 px-6 py-8 text-center transition hover:border-blue-400 hover:bg-blue-50/30">
                    <UploadCloud className="h-9 w-9 text-blue-600" />
                    <p className="mt-2 text-sm font-semibold text-slate-800">
                      {fileName || 'Klik untuk pilih file Excel (.ods / .xlsx / .xls) atau CSV'}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Data akan ditampilkan sebagai preview terlebih dahulu sebelum disimpan
                    </p>
                    <input
                      type="file"
                      accept=".ods,.xlsx,.xls,.csv"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>

                  {previewRows.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">
                          Preview Data ({previewRows.length} baris siap diunggah)
                        </span>
                        <span className="text-xs font-semibold text-blue-700">
                          Total:{' '}
                          {formatNumberID(
                            previewRows.reduce((acc, r) => acc + Number(r.qty_actual || 0), 0)
                          )}{' '}
                          {activeSection?.unit}
                        </span>
                      </div>

                      <div className="max-h-56 overflow-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold text-slate-500">
                            <tr>
                              <th className="px-3 py-2">Jam</th>
                              <th className="px-3 py-2">PO</th>
                              <th className="px-3 py-2">No. LOT</th>
                              <th className="px-3 py-2">Panel</th>
                              <th className="px-3 py-2">Size</th>
                              <th className="px-3 py-2 text-right">Aktual</th>
                              <th className="px-3 py-2 text-right">Defect</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {previewRows.slice(0, 30).map((r, i) => (
                              <tr key={i}>
                                <td className="px-3 py-1.5">{r.recorded_time}</td>
                                <td className="px-3 py-1.5 font-medium">{r.po_number || '-'}</td>
                                <td className="px-3 py-1.5">{r.lot_number || '-'}</td>
                                <td className="px-3 py-1.5">{r.panel_name || '-'}</td>
                                <td className="px-3 py-1.5">{r.size || '-'}</td>
                                <td className="px-3 py-1.5 text-right font-semibold">
                                  {formatNumberID(r.qty_actual)}
                                </td>
                                <td className="px-3 py-1.5 text-right text-rose-600">
                                  {r.qty_defect || 0}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <input
                        type="text"
                        value={uploadNotes}
                        onChange={(e) => setUploadNotes(e.target.value)}
                        placeholder="Catatan upload (opsional, misal: Update data batch 1)"
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs outline-none focus:border-blue-500"
                      />

                      <button
                        type="button"
                        disabled={uploading}
                        onClick={handleConfirmUpload}
                        className="w-full rounded-xl bg-[#2F5BE0] py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60"
                      >
                        {uploading
                          ? 'Mengunggah ke Server...'
                          : `Konfirmasi & Upload ${previewRows.length} Baris ke ${activeSection?.name}`}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={handleManualSubmit}
                  className="grid grid-cols-1 gap-3.5 sm:grid-cols-2"
                >
                  {/* Reference Selector Box: Spreading LOTs for Fuse/Repinning/Check&Replace, Plan Cut for others */}
                  {usesSpreadingRef ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 sm:col-span-2">
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-emerald-950">
                        <span className="inline-flex items-center gap-1.5">
                          <ClipboardList className="h-4 w-4 text-emerald-600" />
                          Pilih Style, PO &amp; No. LOT dari Hasil Spreading ({spreadingLots.length}{' '}
                          LOT tersedia)
                        </span>
                        <button
                          type="button"
                          onClick={() => setAllowManualRef((v) => !v)}
                          className="text-[11px] font-semibold text-emerald-700 underline hover:text-emerald-900"
                        >
                          {allowManualRef ? 'Kunci sesuai Spreading' : 'Edit manual PO/LOT'}
                        </button>
                      </div>

                      <SearchableSelect
                        accent="emerald"
                        value={selectedSpreadKey}
                        placeholder="Ketik Style, No. LOT, Color, atau PO untuk mencari..."
                        emptyText="Belum ada LOT dari Spreading."
                        options={spreadingLots.map((item) => ({
                          value: item.key,
                          prefixBadge: `LOT ${item.lot_number}`,
                          title: item.style || item.po_number || '-',
                          selectedLabel: `[LOT ${item.lot_number}] ${item.style || item.po_number || '-'}`,
                          subtitle: `PO: ${item.po_number || '-'}${item.line ? ` • LN ${item.line}` : ''} • Spreading: ${formatNumberID(item.total_pcs)} Pcs`,
                          rightBadge: `Sisa ${formatNumberID(item.section_balance_pcs)} Pcs`,
                          rightBadgeTone: item.section_balance_pcs > 0 ? 'emerald' : 'slate',
                          searchText: `${item.lot_number} ${item.style} ${item.po_number} ${item.line} ${item.buyer} ${item.size}`,
                        }))}
                        onChange={(val) => {
                          const found = spreadingLots.find((l) => l.key === val);
                          applySelectedSpreadLot(found || null);
                        }}
                      />

                      {spreadingLots.length === 0 && (
                        <p className="mt-2 text-[11px] font-medium text-amber-800">
                          Belum ada data LOT dari Spreading. Pastikan data Spreading sudah
                          menginput data terlebih dahulu (atau klik &quot;Edit manual PO/LOT&quot;).
                        </p>
                      )}

                      {selectedSpreadLot && (
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-100 bg-white px-3 py-2 text-[11px] text-slate-700">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>
                              LOT:{' '}
                              <strong className="font-mono text-slate-900">
                                {selectedSpreadLot.lot_number}
                              </strong>
                            </span>
                            {selectedSpreadLot.ratio && (
                              <span>
                                Size/Rasio:{' '}
                                <strong className="font-mono text-blue-700">
                                  {selectedSpreadLot.ratio}
                                </strong>
                              </span>
                            )}
                            <span>
                              Spreading:{' '}
                              <strong>
                                {formatNumberID(selectedSpreadLot.total_pcs)} Pcs
                                {selectedSpreadLot.total_layer > 0
                                  ? ` (${selectedSpreadLot.total_layer} layer)`
                                  : ''}
                              </strong>
                            </span>
                          </div>
                          <span
                            className={`font-bold ${
                              selectedSpreadLot.section_balance_pcs < 0
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            Sudah {activeSection?.name}:{' '}
                            {formatNumberID(selectedSpreadLot.section_done_pcs)} • Sisa:{' '}
                            {formatNumberID(selectedSpreadLot.section_balance_pcs)} Pcs
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 sm:col-span-2">
                      <label className="mb-1.5 flex items-center justify-between text-xs font-bold text-blue-900">
                        <span className="inline-flex items-center gap-1.5">
                          <ClipboardList className="h-4 w-4 text-blue-600" />
                          Pilih Style / PO dari Plan Cut ({cutPlans.length} aktif)
                        </span>
                        <span className="text-[10px] font-medium text-blue-700/80">
                          Termasuk lanjutan belum selesai
                        </span>
                      </label>
                      <SearchableSelect
                        accent="blue"
                        value={selectedPlanId}
                        placeholder="Ketik Style, Color, Line, Buyer, atau PO untuk mencari..."
                        emptyText={`Belum ada Plan Cut aktif atau lanjutan untuk tanggal ${prodDate}.`}
                        options={cutPlans.map((plan) => {
                          const sisaVal = isSpreading
                            ? plan.balance_spreading_yds
                            : plan.balance_cutting_pcs;
                          const dateTag = plan.is_carry_over
                            ? `Lanjutan ${plan.plan_date}`
                            : plan.plan_date;
                          return {
                            value: String(plan.id),
                            prefixBadge: plan.line ? `LN ${plan.line}` : plan.plan_date,
                            title: plan.style || plan.po_number || '-',
                            selectedLabel: `${plan.line ? `[LN ${plan.line}] ` : ''}${plan.style || plan.po_number}`,
                            subtitle: `${dateTag}${plan.buyer ? ` • ${plan.buyer}` : ''} • PO: ${plan.po_number || '-'}`,
                            rightBadge:
                              Number(plan.plan_qty_pcs || 0) > 0
                                ? `Sisa ${formatNumberID(sisaVal)} ${activeSection?.unit}`
                                : `BLC ${formatNumberID(plan.blc_to_cut_pcs ?? sisaVal)} Pcs`,
                            rightBadgeTone:
                              Number(plan.plan_qty_pcs || 0) > 0 ? 'emerald' : 'slate',
                            searchText: `${plan.style} ${plan.color || ''} ${plan.po_number || ''} ${plan.line || ''} ${plan.buyer || ''} ${plan.plan_date || ''}`,
                          };
                        })}
                        onChange={(val) => {
                          const found = cutPlans.find((p) => String(p.id) === String(val));
                          applySelectedPlan(found || null);
                        }}
                      />

                      {selectedPlan && (
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700">
                          <span>
                            Buyer: <strong>{selectedPlan.buyer || '-'}</strong> • Line:{' '}
                            <strong>{selectedPlan.line || '-'}</strong> • Plan:{' '}
                            <strong>
                              {formatNumberID(
                                isSpreading ? selectedPlan.plan_qty_yds : selectedPlan.plan_qty_pcs
                              )}{' '}
                              {activeSection?.unit}
                            </strong>
                          </span>
                          <span
                            className={`font-bold ${
                              remainingForSelectedPlan < 0 ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            Sisa Balance: {formatNumberID(remainingForSelectedPlan)}{' '}
                            {activeSection?.unit}
                          </span>
                        </div>
                      )}

                      {/* Quick panel chips from Plan Cut */}
                      {!isSpreading && selectedPlan?.panel_list?.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-semibold text-slate-500">
                            Pilih Panel:
                          </span>
                          {selectedPlan.panel_list.map((panel) => (
                            <button
                              key={panel}
                              type="button"
                              onClick={() => setForm((prev) => ({ ...prev, panel_name: panel }))}
                              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                                form.panel_name === panel
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-white text-slate-700 hover:bg-blue-100'
                              }`}
                            >
                              {panel}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Jam Input
                    </label>
                    <input
                      type="time"
                      required
                      value={form.recorded_time}
                      onChange={(e) => setForm({ ...form, recorded_time: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      No. PO {usesSpreadingRef && !allowManualRef && '(dari Spreading)'}
                    </label>
                    <input
                      type="text"
                      required
                      readOnly={usesSpreadingRef && !allowManualRef}
                      value={form.po_number}
                      onChange={(e) => setForm({ ...form, po_number: e.target.value })}
                      placeholder={
                        usesSpreadingRef
                          ? 'Pilih dari dropdown Spreading di atas'
                          : 'PO-USG-2601'
                      }
                      className={`w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 ${
                        usesSpreadingRef && !allowManualRef ? 'bg-slate-50 text-slate-600' : ''
                      }`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Style {usesSpreadingRef && !allowManualRef && '(dari Spreading)'}
                    </label>
                    <input
                      type="text"
                      required
                      readOnly={usesSpreadingRef && !allowManualRef}
                      value={form.style}
                      onChange={(e) => setForm({ ...form, style: e.target.value })}
                      placeholder={
                        usesSpreadingRef
                          ? 'Pilih dari dropdown Spreading di atas'
                          : 'OXF-SHIRT-01 COL NAVY'
                      }
                      className={`w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 ${
                        usesSpreadingRef && !allowManualRef ? 'bg-slate-50 text-slate-600' : ''
                      }`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      No. LOT Kain {usesSpreadingRef && !allowManualRef && '(dari Spreading)'}
                    </label>
                    <input
                      type="text"
                      required
                      readOnly={usesSpreadingRef && !allowManualRef}
                      value={form.lot_number}
                      onChange={(e) => setForm({ ...form, lot_number: e.target.value })}
                      placeholder={
                        usesSpreadingRef
                          ? 'Pilih dari dropdown Spreading di atas'
                          : 'LOT-26A'
                      }
                      className={`w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm font-semibold outline-none focus:border-blue-500 ${
                        usesSpreadingRef && !allowManualRef ? 'bg-slate-50 text-slate-600' : ''
                      }`}
                    />
                  </div>

                  <datalist id="usg-size-options">
                    {SIZE_SUGGESTIONS.map((sz) => (
                      <option key={sz} value={sz} />
                    ))}
                  </datalist>

                  {isSpreading ? (
                    <>
                      <SizeRatioInput
                        value={form.ratio}
                        layer={form.layer}
                        onChange={handleSizeRatioChange}
                      />

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Layer
                        </label>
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
                        <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                          <span>Jumlah Pcs (Hasil Gelaran)</span>
                          {Number(form.layer) > 0 && getRatioSum(form.ratio) > 0 && (
                            <span className="text-[11px] font-medium text-blue-600">
                              Auto: {form.layer} × {getRatioSum(form.ratio)} ={' '}
                              {formatNumberID(Number(form.layer) * getRatioSum(form.ratio))} Pcs
                            </span>
                          )}
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          required
                          value={form.qty_actual}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              qty_actual: e.target.value,
                              qty_pcs: e.target.value,
                            })
                          }
                          placeholder="Contoh: 400"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-blue-500"
                        />
                      </div>
                    </>
                  ) : isCuttingOrNumbering ? (
                    <>
                      <div>
                        <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                          <span>Qty Aktual ({activeSection?.unit})</span>
                          {selectedSpreadLot && selectedSpreadLot.section_balance_pcs > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setForm((p) => ({
                                  ...p,
                                  qty_actual: String(selectedSpreadLot.section_balance_pcs),
                                }))
                              }
                              className="text-[11px] font-bold text-blue-600 hover:underline"
                            >
                              Isi Sisa ({formatNumberID(selectedSpreadLot.section_balance_pcs)})
                            </button>
                          )}
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          required
                          value={form.qty_actual}
                          onChange={(e) => setForm({ ...form, qty_actual: e.target.value })}
                          placeholder="400"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Qty Defect / Reject
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={form.qty_defect}
                          onChange={(e) => setForm({ ...form, qty_defect: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                        />
                      </div>
                    </>
                  ) : isFuseOrRepinning ? (
                    <>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Nama Panel (Opsional)
                        </label>
                        <input
                          type="text"
                          value={form.panel_name}
                          onChange={(e) => setForm({ ...form, panel_name: e.target.value })}
                          placeholder={
                            secCode === 'fuse'
                              ? 'Contoh: Collar, Cuff, Facing'
                              : 'Contoh: Front Body, Back Body'
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                          <span>Jumlah Pcs</span>
                          {selectedSpreadLot && selectedSpreadLot.section_balance_pcs > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setForm((p) => ({
                                  ...p,
                                  qty_actual: String(selectedSpreadLot.section_balance_pcs),
                                }))
                              }
                              className="text-[11px] font-bold text-blue-600 hover:underline"
                            >
                              Isi Sisa ({formatNumberID(selectedSpreadLot.section_balance_pcs)})
                            </button>
                          )}
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          required
                          value={form.qty_actual}
                          onChange={(e) => setForm({ ...form, qty_actual: e.target.value })}
                          placeholder="Contoh: 400"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-blue-500"
                        />
                      </div>
                    </>
                  ) : isLoading ? (
                    <>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Line Sewing Tujuan
                        </label>
                        <input
                          type="text"
                          required
                          value={form.sewing_line}
                          onChange={(e) => setForm({ ...form, sewing_line: e.target.value })}
                          placeholder="Contoh: 1/5, 2, 3 A/B"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                          <span>Qty Loading ({activeSection?.unit})</span>
                          {selectedSpreadLot && selectedSpreadLot.section_balance_pcs > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setForm((p) => ({
                                  ...p,
                                  qty_actual: String(selectedSpreadLot.section_balance_pcs),
                                }))
                              }
                              className="text-[11px] font-bold text-blue-600 hover:underline"
                            >
                              Isi Sisa ({formatNumberID(selectedSpreadLot.section_balance_pcs)})
                            </button>
                          )}
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          required
                          value={form.qty_actual}
                          onChange={(e) => setForm({ ...form, qty_actual: e.target.value })}
                          placeholder="400"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-blue-500"
                        />
                      </div>
                    </>
                  ) : isSpecial ? (
                    <>
                      {otherDefectNotes.length > 0 && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 sm:col-span-2">
                          <p className="text-[11px] font-bold text-amber-900">
                            Catatan Defect / Note dari Section Lain ({otherDefectNotes.length})
                          </p>
                          <div className="mt-2 max-h-32 space-y-1.5 overflow-y-auto pr-1">
                            {otherDefectNotes.map((nl) => (
                              <div
                                key={nl.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-amber-100 bg-white px-2.5 py-1.5 text-[11px]"
                              >
                                <div className="min-w-0">
                                  <span className="font-bold text-amber-800">
                                    [{nl.section?.name}]
                                  </span>{' '}
                                  <span className="font-semibold text-slate-800">
                                    {nl.style || nl.po_number || '-'}
                                  </span>{' '}
                                  <span className="font-mono text-slate-500">
                                    LOT {nl.lot_number || '-'}
                                  </span>
                                  <p className="truncate text-slate-600">{nl.defect_note}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => applyDefectNoteRef(nl)}
                                  className="shrink-0 rounded-md bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-200"
                                >
                                  Pakai
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Asal Barang Return *
                        </label>
                        <select
                          value={form.return_source}
                          onChange={(e) => setForm({ ...form, return_source: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-blue-500"
                        >
                          {RETURN_SOURCES.map((src) => (
                            <option key={src} value={src}>
                              {src}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Nama Panel (Opsional)
                        </label>
                        <input
                          type="text"
                          value={form.panel_name}
                          onChange={(e) => setForm({ ...form, panel_name: e.target.value })}
                          placeholder="Front Body / Back Body / Collar / Sleeve"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Size (Huruf / Angka)
                        </label>
                        <input
                          type="text"
                          list="usg-size-options"
                          value={form.size}
                          onChange={(e) => setForm({ ...form, size: e.target.value })}
                          placeholder="Contoh: M, L, 2, 4, 2P, 0X"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Jumlah Pcs
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          required
                          value={form.qty_actual}
                          onChange={(e) => setForm({ ...form, qty_actual: e.target.value })}
                          placeholder="Contoh: 10"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-blue-500"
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
                          placeholder="Contoh: 1/5, 2, 3 A/B"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Qty Aktual ({activeSection?.unit})
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          required
                          value={form.qty_actual}
                          onChange={(e) => setForm({ ...form, qty_actual: e.target.value })}
                          placeholder="400"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Qty Defect / Reject
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={form.qty_defect}
                          onChange={(e) => setForm({ ...form, qty_defect: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                        />
                      </div>
                    </>
                  )}

                  {/* Soft Over-Cut / Over-Spreading Warning */}
                  {isOverPlan && (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 sm:col-span-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                      <span>
                        <strong>
                          {usesSpreadingRef
                            ? 'Peringatan Melebihi Spreading:'
                            : 'Peringatan Over-Cut:'}
                        </strong>{' '}
                        Qty yang diinput ({formatNumberID(inputQtyNum)}) melebihi sisa{' '}
                        {usesSpreadingRef ? 'hasil Spreading LOT ini' : 'Plan Cut'} (
                        {formatNumberID(Math.max(0, remainingForSelectedPlan))}{' '}
                        {activeSection?.unit}). Data tetap bisa disimpan jika memang sesuai aktual.
                      </span>
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      {secCode === 'repinning'
                        ? 'Catatan / Note (Keterangan Pin atau Defect — otomatis tampil di Check & Replace)'
                        : secCode === 'fuse'
                          ? 'Catatan / Note Defect (Opsional — otomatis tampil di Check & Replace)'
                          : isSpecial
                            ? 'Catatan / Keterangan (Opsional)'
                            : 'Catatan Defect / Keterangan (Opsional)'}
                    </label>
                    <input
                      type="text"
                      value={form.defect_note}
                      onChange={(e) => setForm({ ...form, defect_note: e.target.value })}
                      placeholder={
                        secCode === 'repinning'
                          ? 'Contoh: Front Body 2 pin, 3 pcs kain cacat motif'
                          : secCode === 'fuse'
                            ? 'Contoh: 2 pcs Collar interlining bergelembung'
                            : 'Contoh: Ganti panel Front Body sesuai LOT-26A karena kain bolong'
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={savingManual}
                      className="w-full rounded-xl bg-[#2F5BE0] py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60"
                    >
                      {savingManual ? 'Menyimpan...' : `Simpan Output ${activeSection?.name}`}
                    </button>
                  </div>
                </form>
              )}
            </div>
            )}

            {/* Right Panel: Upload History with "Lihat & Edit Isi" + Rollback */}
            <div
              className={`rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs ${
                allowed ? 'lg:col-span-5' : 'lg:col-span-12'
              }`}
            >
              <h3 className="text-base font-bold text-slate-900">
                Riwayat Upload — {activeSection?.name}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {allowed
                  ? 'Klik Edit Isi untuk membuka & mengedit baris dari file yang sudah diunggah, atau hapus seluruh batch.'
                  : 'Klik Lihat Isi untuk memfilter tabel rincian berdasarkan file yang diunggah (Mode Lihat).'}
              </p>

              <div className="mt-4 max-h-96 space-y-2.5 overflow-y-auto pr-1">
                {batches.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-400">
                    Belum ada riwayat upload untuk section ini.
                  </p>
                ) : (
                  batches.map((b) => {
                    const isSelectedBatch = filterBatch?.id === b.id;
                    return (
                      <div
                        key={b.id}
                        className={`flex items-start justify-between gap-2 rounded-xl border p-3 transition ${
                          isSelectedBatch
                            ? 'border-blue-400 bg-blue-50/70'
                            : 'border-slate-100 bg-slate-50/70'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-800">{b.file_name}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {b.production_date} • {b.total_rows} baris •{' '}
                            <strong>
                              {formatNumberID(b.total_qty)} {b.section?.unit}
                            </strong>
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-400">Oleh: {b.user?.name}</p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setFilterBatch(isSelectedBatch ? null : b)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                              isSelectedBatch
                                ? 'bg-blue-600 text-white'
                                : 'border border-blue-200 bg-white text-blue-700 hover:bg-blue-50'
                            }`}
                          >
                            <FolderOpen className="h-3 w-3" />
                            {isSelectedBatch ? 'Dipilih' : allowed ? 'Edit Isi' : 'Lihat Isi'}
                          </button>

                          {canManageSection(b.section_id) && (
                            <button
                              type="button"
                              onClick={() => handleDeleteBatch(b.id)}
                              title="Hapus / Rollback batch"
                              className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Bottom Full-Width Table: Manage & Edit Uploaded / Submitted Rows for this Section */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {filterBatch
                    ? `Isi File Upload: ${filterBatch.file_name}`
                    : `Data ${activeSection?.name} Terunggah (${prodDate})`}
                </h3>
                <p className="text-xs text-slate-500">
                  {allowed
                    ? 'Klik tombol Edit pada baris mana pun untuk memperbaiki qty, No. LOT, panel, atau catatan defect.'
                    : 'Menampilkan seluruh rincian output section pada tanggal/batch terpilih (Mode Lihat).'}
                </p>
              </div>
              {filterBatch && (
                <button
                  type="button"
                  onClick={() => setFilterBatch(null)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Tampilkan Semua Data Hari Ini
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Jam</th>
                    <th className="px-4 py-2.5">PO / Style</th>
                    <th className="px-4 py-2.5">No. LOT</th>
                    <th className="px-4 py-2.5">
                      {isSpreading ? 'Size & Rasio' : 'Panel / Size / Line'}
                    </th>
                    <th className="px-4 py-2.5 text-right">Qty Aktual</th>
                    <th className="px-4 py-2.5 text-right">
                      {isSpreading ? 'Layer' : 'Defect'}
                    </th>
                    <th className="px-4 py-2.5">Catatan</th>
                    {allowed && <th className="px-4 py-2.5 text-center">Edit / Hapus</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingLogs ? (
                    <tr>
                      <td colSpan={allowed ? 8 : 7} className="py-8 text-center text-slate-400">
                        Memuat data section...
                      </td>
                    </tr>
                  ) : sectionLogs.length === 0 ? (
                    <tr>
                      <td colSpan={allowed ? 8 : 7} className="py-8 text-center text-slate-400">
                        Belum ada data {activeSection?.name} untuk tanggal/batch ini.
                      </td>
                    </tr>
                  ) : (
                    sectionLogs.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-semibold whitespace-nowrap">
                          {String(row.recorded_time || '').slice(0, 5)}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-800">{row.po_number || '-'}</div>
                          <div className="text-[11px] text-slate-400">{row.style || '-'}</div>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {row.lot_number || '-'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          {isSpreading ? (
                            <>
                              <div className="font-medium text-slate-800">
                                Size: {row.size || '-'}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Rasio: {row.ratio || '-'}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="font-medium text-slate-800">
                                {row.panel_name || '-'}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Size: {row.size || '-'}
                                {row.sewing_line ? ` • Line ${row.sewing_line}` : ''}
                              </div>
                            </>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold whitespace-nowrap text-slate-900">
                          {formatNumberID(row.qty_actual)} {activeSection?.unit}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          {isSpreading ? (
                            <span className="font-bold text-slate-800">
                              {row.layer ? `${row.layer} ply` : '-'}
                            </span>
                          ) : row.qty_defect > 0 ? (
                            <span className="font-bold text-rose-600">
                              {formatNumberID(row.qty_defect)}
                            </span>
                          ) : (
                            <span className="text-slate-300">0</span>
                          )}
                        </td>
                        <td className="max-w-44 px-4 py-2.5 text-[11px] text-slate-500">
                          {row.return_source && (
                            <span className="mr-1 inline-block rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                              Dari {row.return_source}
                            </span>
                          )}
                          <span className="truncate">{row.defect_note || '-'}</span>
                        </td>
                        {allowed && (
                          <td className="px-4 py-2.5 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingLog(row)}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRow(row)}
                                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                                title="Hapus baris"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Edit Production Log Modal */}
      <EditProductionLogModal
        log={editingLog}
        onClose={() => setEditingLog(null)}
        onSaved={(_, msg) => {
          setStatusMsg(msg || 'Data berhasil diperbarui.');
          fetchBatches();
          fetchSectionLogs();
          fetchCutPlans();
          fetchSpreadingLots();
          onDataMutated?.();
        }}
      />
    </div>
  );
}
