import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Download,
  FileSpreadsheet,
  History,
  Lock,
  Pencil,
  Plus,
  Save,
  Search,
  ShieldAlert,
  Target,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { formatDateLang, useLanguage } from '../context/LanguageContext';
import {
  formatDateID,
  formatNumberID,
  getTodayISO,
} from '../utils/formatters';
import {
  extractCutPlanRowsFromSheet,
  parseCutPlanWorkbook,
  parseWipTargetsWorkbook,
} from '../utils/spreadsheetParsers';

const WIP_MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WIP_TABLE_COLS = [
  { code: 'spreading', label: 'Spreading' },
  { code: 'cutting', label: 'Cutting' },
  { code: 'numbering', label: 'Numbering' },
  { code: 'fuse', label: 'Fuse' },
  { code: 'repinning', label: 'Repinning' },
  { code: 'loading', label: 'Loading' },
  { code: 'sewing', label: 'Sewing' },
];

function shiftMonthISO(monthStr, delta) {
  const [y, m] = String(monthStr || getTodayISO().slice(0, 7))
    .split('-')
    .map(Number);
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthStr) {
  const [y, m] = String(monthStr || '').split('-').map(Number);
  if (!y || !m) return monthStr;
  return `${WIP_MONTH_NAMES[m - 1] || ''} ${y}`;
}

export default function PlanCutView({
  sections = [],
  selectedDate,
  onUsePlanInSection,
  onOpenLogin,
  onDataMutated,
}) {
  const { user, canManagePlanning } = useAuth();
  const { confirm } = useConfirm();
  const { lang, L } = useLanguage();
  const [subTab, setSubTab] = useState('plancut'); // 'plancut' | 'wip_targets'
  const [planViewDate, setPlanViewDate] = useState(selectedDate);
  const [planDatesHistory, setPlanDatesHistory] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [includeRunning, setIncludeRunning] = useState(true);
  const [tableFilter, setTableFilter] = useState('all'); // 'all' | 'today_plan' | 'has_blc' | 'done'
  const [planPage, setPlanPage] = useState(1);
  const PLAN_PAGE_SIZE = 6;
  const [allocFilter, setAllocFilter] = useState('');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [editingPlanId, setEditingPlanId] = useState(null);

  // Target Harian (WIP) state
  const [targets, setTargets] = useState([]);
  const [wipEditDate, setWipEditDate] = useState(selectedDate);
  const [wipMonth, setWipMonth] = useState(String(selectedDate || getTodayISO()).slice(0, 7));
  const [monthlyWip, setMonthlyWip] = useState(null);
  const [loadingMonthly, setLoadingMonthly] = useState(false);
  const [wipOnlyFilled, setWipOnlyFilled] = useState(false);
  const [wipUpload, setWipUpload] = useState(null);
  const [wipFileName, setWipFileName] = useState('');
  const [uploadingWip, setUploadingWip] = useState(false);

  // Form manual & upload panel toggles
  const [showAddForm, setShowAddForm] = useState(false);
  const [showUploadBox, setShowUploadBox] = useState(false);
  const [uploadedWb, setUploadedWb] = useState(null);
  const [sheetNames, setSheetNames] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [detectedFormat, setDetectedFormat] = useState('');
  const [detectedPlanDate, setDetectedPlanDate] = useState(null);
  const [dailyFilterMode, setDailyFilterMode] = useState('all'); // 'all' | 'today_plan' | 'blc_only'
  const [uploadAllocFilter, setUploadAllocFilter] = useState('ALL');
  const [uploadPreview, setUploadPreview] = useState([]);
  const [uploadFileName, setUploadFileName] = useState('');
  const [busy, setBusy] = useState(false);

  const emptyPlanForm = {
    line: '',
    buyer: '',
    po_number: '',
    style: '',
    color: '',
    delivery_date: '',
    order_qty: '',
    to_cut_qty: '',
    cumm_cut_qty: '',
    plan_qty_pcs: '',
    need_fuse: false,
    need_repinning: false,
    status: 'running',
    notes: '',
  };
  const [form, setForm] = useState(emptyPlanForm);

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/cut-plans', {
        params: {
          date: planViewDate,
          include_running: includeRunning ? 1 : 0,
          alloc: allocFilter || undefined,
          search: search || undefined,
        },
      });
      setPlans(res.data.plans || []);
    } finally {
      setLoading(false);
    }
  }, [planViewDate, includeRunning, allocFilter, search]);

  const fetchPlanDates = useCallback(async () => {
    try {
      const res = await api.get('/cut-plans/dates');
      setPlanDatesHistory(res.data.dates || []);
    } catch {
      setPlanDatesHistory([]);
    }
  }, []);

  useEffect(() => {
    setPlanViewDate(selectedDate);
    setWipEditDate(selectedDate);
    if (selectedDate) {
      setWipMonth(String(selectedDate).slice(0, 7));
    }
  }, [selectedDate]);

  const fetchTargets = useCallback(async () => {
    try {
      const res = await api.get('/targets', {
        params: { date: wipEditDate },
      });
      setTargets(res.data.targets || []);
    } catch {
      setTargets([]);
    }
  }, [wipEditDate]);

  const fetchMonthlyWip = useCallback(async () => {
    setLoadingMonthly(true);
    try {
      const res = await api.get('/targets/monthly', {
        params: { month: wipMonth },
      });
      setMonthlyWip(res.data);
    } catch {
      setMonthlyWip(null);
    } finally {
      setLoadingMonthly(false);
    }
  }, [wipMonth]);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  useEffect(() => {
    fetchPlanDates();
  }, [fetchPlanDates]);

  useEffect(() => {
    fetchTargets();
  }, [fetchTargets]);

  useEffect(() => {
    fetchMonthlyWip();
  }, [fetchMonthlyWip]);

  const handleSaveTargets = async () => {
    setMsg('');
    setErr('');
    setBusy(true);
    try {
      const res = await api.put('/targets', {
        production_date: wipEditDate,
        targets: targets.map((t) => ({
          section_id: t.section_id,
          target_qty: Number(t.target_qty || 0),
        })),
      });
      setMsg(`${res.data.message} (${formatDateID(wipEditDate)})`);
      fetchMonthlyWip();
      onDataMutated?.();
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal menyimpan target.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPreviousTargets = async () => {
    setMsg('');
    setErr('');
    // 1) Look for closest previous date with targets in currently loaded month
    const prevInMonth = [...(monthlyWip?.days || [])]
      .reverse()
      .find((d) => d.date < wipEditDate && d.has_any_target);

    if (prevInMonth) {
      setTargets((prev) =>
        prev.map((item) => ({
          ...item,
          target_qty: prevInMonth.targets?.[item.code] ?? 0,
        }))
      );
      setMsg(
        `Target disalin dari ${formatDateID(prevInMonth.date)} — klik "Simpan Target" untuk menyimpan ke ${formatDateID(wipEditDate)}.`
      );
      return;
    }

    // 2) Fallback: fetch yesterday from API (handles 1st of month)
    const dObj = new Date(`${wipEditDate}T00:00:00`);
    dObj.setDate(dObj.getDate() - 1);
    const prevISO = `${dObj.getFullYear()}-${String(dObj.getMonth() + 1).padStart(2, '0')}-${String(dObj.getDate()).padStart(2, '0')}`;
    try {
      const res = await api.get('/targets', {
        params: { date: prevISO },
      });
      const prevList = res.data.targets || [];
      if (!prevList.some((x) => Number(x.target_qty) > 0)) {
        setErr(`Belum ada target pada tanggal sebelumnya (${formatDateID(prevISO)}) untuk disalin.`);
        return;
      }
      setTargets(prevList);
      setMsg(
        `Target disalin dari ${formatDateID(prevISO)} — klik "Simpan Target" untuk menyimpan ke ${formatDateID(wipEditDate)}.`
      );
    } catch {
      setErr('Gagal mengambil target hari sebelumnya.');
    }
  };

  const handleWipFileChange = async (e) => {
    setMsg('');
    setErr('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseWipTargetsWorkbook(file, wipEditDate);
      if (!parsed.entries.length) {
        setErr(
          `Sheet "${parsed.selectedSheet}" tidak memiliki baris target harian (Plan tanggal 1–31). Pastikan file WIP memiliki sheet SUMMARY / SUMMARRY_.`
        );
        setWipUpload(null);
        return;
      }
      setWipFileName(file.name);
      setWipUpload(parsed);
    } catch {
      setErr('Gagal membaca file WIP. Pastikan format .ods / .xlsx / .xls valid.');
      setWipUpload(null);
    }
  };

  const handleConfirmWipTargets = async () => {
    if (!wipUpload?.entries?.length) return;
    setUploadingWip(true);
    setMsg('');
    setErr('');
    const importedMonth = `${wipUpload.year}-${String(wipUpload.month).padStart(2, '0')}`;
    try {
      const res = await api.post('/targets/bulk', {
        entries: wipUpload.entries.map((item) => ({
          production_date: item.production_date,
          section_code: item.section_code,
          target_qty: item.target_qty,
        })),
      });
      setMsg(res.data.message);
      setWipUpload(null);
      setWipFileName('');
      setWipMonth(importedMonth);
      fetchTargets();
      fetchMonthlyWip();
      onDataMutated?.();
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal menyimpan target bulanan dari WIP.');
    } finally {
      setUploadingWip(false);
    }
  };

  const handleCarryOver = async () => {
    setMsg('');
    setErr('');
    setBusy(true);
    try {
      const res = await api.post('/cut-plans/carry-over', {
        plan_date: planViewDate,
      });
      setMsg(res.data.message);
      fetchPlans();
      fetchPlanDates();
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal melakukan carry over.');
    } finally {
      setBusy(false);
    }
  };

  const openEditPlan = (plan) => {
    setEditingPlanId(plan.id);
    setShowAddForm(true);
    setShowUploadBox(false);
    setMsg('');
    setErr('');
    setForm({
      line: plan.line || '',
      buyer: plan.buyer || '',
      po_number: plan.po_number || '',
      style: plan.style || '',
      color: plan.color || '',
      delivery_date: plan.delivery_date || '',
      order_qty: plan.order_qty ? String(plan.order_qty) : '',
      to_cut_qty: plan.to_cut_qty ? String(plan.to_cut_qty) : '',
      cumm_cut_qty: plan.cumm_cut_qty ? String(plan.cumm_cut_qty) : '',
      plan_qty_pcs: String(plan.plan_qty_pcs ?? 0),
      need_fuse: Boolean(plan.need_fuse),
      need_repinning: Boolean(plan.need_repinning),
      status: plan.status || 'running',
      notes: plan.notes || '',
    });
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    setBusy(true);
    const planToday = Number(form.plan_qty_pcs || 0);
    const payload = {
      plan_date: planViewDate,
      line: form.line || null,
      buyer: form.buyer || null,
      po_number: form.po_number || null,
      style: form.style,
      color: form.color || null,
      delivery_date: form.delivery_date || null,
      order_qty: Number(form.order_qty || 0),
      to_cut_qty: Number(form.to_cut_qty || form.order_qty || planToday),
      cumm_cut_qty: Number(form.cumm_cut_qty || 0),
      plan_qty_yds: planToday,
      plan_qty_pcs: planToday,
      need_fuse: Boolean(form.need_fuse),
      need_repinning: Boolean(form.need_repinning),
      status: form.status || 'running',
      notes: form.notes || null,
    };

    try {
      const res = editingPlanId
        ? await api.put(`/cut-plans/${editingPlanId}`, payload)
        : await api.post('/cut-plans', payload);
      setMsg(res.data.message);
      setShowAddForm(false);
      setEditingPlanId(null);
      setForm(emptyPlanForm);
      fetchPlans();
      fetchPlanDates();
    } catch (e2) {
      setErr(e2.response?.data?.message || 'Gagal menyimpan Plan Cut.');
    } finally {
      setBusy(false);
    }
  };

  const handleExcelFile = async (e) => {
    setMsg('');
    setErr('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await parseCutPlanWorkbook(file);
      setUploadedWb(result.workbook);
      setSheetNames(result.sheetNames);
      setSelectedSheet(result.selectedSheet);
      setDetectedFormat(result.format);
      setDetectedPlanDate(result.detectedDate || null);
      setDailyFilterMode('all');
      setUploadFileName(file.name);
      setUploadAllocFilter('ALL');
      setUploadPreview(result.rows || []);
      if (!result.rows?.length) {
        setErr(
          `Sheet "${result.selectedSheet}" tidak memiliki baris Plan Cut valid. Coba pilih sheet lain di dropdown.`
        );
      }
    } catch {
      setErr('Gagal membaca file Excel/ODS Plan Cut. Pastikan format .ods / .xlsx / .xls / .csv valid.');
    }
  };

  const handleSwitchSheet = (sheetName) => {
    setSelectedSheet(sheetName);
    setErr('');
    setUploadAllocFilter('ALL');
    setDailyFilterMode('all');
    if (!uploadedWb) return;
    const extracted = extractCutPlanRowsFromSheet(uploadedWb.Sheets[sheetName], sheetName);
    setDetectedFormat(extracted.format);
    setDetectedPlanDate(extracted.detectedDate || null);
    setUploadPreview(extracted.rows || []);
    if (!extracted.rows?.length) {
      setErr(`Sheet "${sheetName}" tidak memiliki baris Plan Cut valid.`);
    }
  };

  const uploadAllocOptions = Array.from(
    new Set(uploadPreview.map((r) => r.alloc).filter(Boolean))
  );

  const filteredUploadPreview = uploadPreview.filter((r) => {
    if (detectedFormat === 'usg_daily_plan') {
      if (dailyFilterMode === 'today_plan') return r.has_daily_plan;
      if (dailyFilterMode === 'blc_only') return r.has_daily_plan || r.blc_cut_pcs > 0;
      return true;
    }
    return uploadAllocFilter === 'ALL' ? true : r.alloc === uploadAllocFilter;
  });

  const handleConfirmUpload = async () => {
    if (!filteredUploadPreview.length) return;
    setBusy(true);
    setMsg('');
    setErr('');
    const targetPlanDate = detectedPlanDate || planViewDate;
    try {
      const res = await api.post('/cut-plans/upload', {
        plan_date: targetPlanDate,
        rows: filteredUploadPreview,
      });
      setMsg(res.data.message);
      setUploadPreview([]);
      setUploadedWb(null);
      setSheetNames([]);
      setUploadFileName('');
      setShowUploadBox(false);
      setPlanViewDate(targetPlanDate);
      fetchPlans();
      fetchPlanDates();
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal mengunggah Plan Cut.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (plan, status) => {
    try {
      await api.put(`/cut-plans/${plan.id}`, { status });
      fetchPlans();
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal mengubah status.');
    }
  };

  const handleToggleRouting = async (plan, field) => {
    try {
      await api.put(`/cut-plans/${plan.id}`, { [field]: !plan[field] });
      fetchPlans();
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal mengubah routing proses.');
    }
  };

  const handleDelete = async (plan) => {
    const ok = await confirm({
      title: 'Hapus Plan Cut',
      message: `Hapus Plan Cut ${plan.style}?`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      tone: 'danger',
    });
    if (!ok) return;
    await api.delete(`/cut-plans/${plan.id}`);
    fetchPlans();
    fetchPlanDates();
  };

  const dailyPlanCount = plans.filter((p) => Number(p.plan_qty_pcs || 0) > 0).length;
  const blcPlansCount = plans.filter(
    (p) => Number(p.blc_to_cut_pcs ?? p.balance_cutting_pcs ?? 0) > 0
  ).length;
  const donePlansCount = plans.filter((p) => p.status === 'done').length;

  const visiblePlans = plans.filter((p) => {
    if (tableFilter === 'today_plan') return Number(p.plan_qty_pcs || 0) > 0;
    if (tableFilter === 'has_blc')
      return Number(p.blc_to_cut_pcs ?? p.balance_cutting_pcs ?? 0) > 0;
    if (tableFilter === 'done') return p.status === 'done';
    return true;
  });

  const totalPlanPages = Math.max(1, Math.ceil(visiblePlans.length / PLAN_PAGE_SIZE));
  const safePlanPage = Math.min(planPage, totalPlanPages);
  const paginatedPlans = visiblePlans.slice(
    (safePlanPage - 1) * PLAN_PAGE_SIZE,
    safePlanPage * PLAN_PAGE_SIZE
  );

  useEffect(() => {
    setPlanPage(1);
  }, [tableFilter, search, planViewDate]);

  const totalToCut = plans.reduce(
    (a, p) => a + Number(p.to_cut_qty > 0 ? p.to_cut_qty : p.plan_qty_pcs || 0),
    0
  );
  const totalPlanPcs = plans.reduce((a, p) => a + Number(p.plan_qty_pcs || 0), 0);
  const totalRemainingPlanToday = plans.reduce(
    (a, p) =>
      a +
      Number(
        p.remaining_plan_today_pcs !== undefined
          ? p.remaining_plan_today_pcs
          : Math.max(0, Number(p.plan_qty_pcs || 0) - Number(p.processed_today_pcs || p.actual_cutting_pcs || 0))
      ),
    0
  );
  const totalProcessedToday = plans.reduce(
    (a, p) => a + Number(p.processed_today_pcs ?? p.actual_cutting_pcs ?? 0),
    0
  );
  const totalActCutting = plans.reduce((a, p) => a + Number(p.actual_cutting_pcs || 0), 0);
  const totalBalance = plans.reduce(
    (a, p) => a + Math.max(0, Number(p.blc_to_cut_pcs ?? p.balance_cutting_pcs ?? 0)),
    0
  );

  return (
    <div className="space-y-5">
      {/* Sub-Tabs: Plan Cut Harian vs Target Harian (WIP) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'plancut', label: L('Plan Cut Harian', 'Daily Plan Cut'), icon: ClipboardList },
            { id: 'wip_targets', label: L('Target Harian (WIP)', 'Daily Targets (WIP)'), icon: Target },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSubTab(tab.id);
                  setMsg('');
                  setErr('');
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  subTab === tab.id
                    ? 'bg-[#2F5BE0] text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {!canManagePlanning && (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              <span>Dikelola oleh Petugas WIP &amp; Plan Cut (PPIC)</span>
            </span>
            {!user && onOpenLogin && (
              <button
                type="button"
                onClick={onOpenLogin}
                className="rounded-xl bg-[#2F5BE0] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Masuk Petugas
              </button>
            )}
          </div>
        )}
      </div>

      {subTab === 'wip_targets' && (
        <div className="space-y-4">
          {msg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{msg}</span>
            </div>
          )}
          {err && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{err}</span>
            </div>
          )}

          {canManagePlanning && (
            <div className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    {L('Upload Excel Target WIP (1 Bulan)', 'Upload Monthly WIP Targets Excel')}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Sheet <strong>SUMMARRY_</strong> (.ods / .xlsx)
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>{wipFileName || 'Pilih File WIP (.ods / .xlsx)'}</span>
                  <input
                    type="file"
                    accept=".ods,.xlsx,.xls,.csv"
                    onChange={handleWipFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              {wipUpload && (
                <div className="mt-4 space-y-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-emerald-900">
                      Sheet "{wipUpload.selectedSheet}" — {wipUpload.monthLabel} {wipUpload.year} (
                      {wipUpload.daysCount} hari, {wipUpload.entries.length} target section)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setWipUpload(null);
                        setWipFileName('');
                      }}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Batal
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {wipUpload.sectionSummary.map((s) => {
                      const secObj = sections.find((sec) => sec.code === s.section_code);
                      return (
                        <div
                          key={s.section_code}
                          className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="font-bold text-slate-800">
                            {secObj?.name || s.section_code}
                          </span>
                          <span className="ml-1.5 text-slate-500">
                            Tgl {s.min_day}–{s.max_day} ({s.days} hr • Total{' '}
                            {formatNumberID(s.total_qty)})
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={uploadingWip}
                    onClick={handleConfirmWipTargets}
                    className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {uploadingWip
                      ? 'Menyimpan target bulanan...'
                      : `Simpan Semua ${wipUpload.entries.length} Target (${wipUpload.monthLabel} ${wipUpload.year}) ke Database`}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {L('Target Harian', 'Daily Targets')} — {formatDateLang(wipEditDate, lang)}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={wipEditDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    if (!nextDate) return;
                    setWipEditDate(nextDate);
                    setWipMonth(nextDate.slice(0, 7));
                    setMsg('');
                    setErr('');
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                />
                {canManagePlanning && (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyPreviousTargets}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {L('Salin Hari Sebelumnya', 'Copy Previous Day')}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSaveTargets}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5BE0] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {L('Simpan Target', 'Save Targets')}
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {targets.map((item, idx) => (
                <div key={item.section_id} className="rounded-xl border border-slate-200 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">{item.name}</span>
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="number"
                      disabled={!canManagePlanning}
                      value={item.target_qty}
                      onChange={(e) => {
                        const next = [...targets];
                        next[idx] = { ...item, target_qty: e.target.value };
                        setTargets(next);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-bold text-slate-900 outline-none focus:border-blue-500 disabled:bg-slate-50"
                    />
                    <span className="text-xs font-semibold text-slate-500">{item.unit}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Monthly WIP Target & Actual Overview (Days 1..31, browse previous months!) */}
          {(() => {
            const cutTotals = monthlyWip?.totals?.cutting || { target_total: 0, actual_total: 0 };
            const sisaBulan = Math.max(
              0,
              Number(cutTotals.target_total || 0) - Number(cutTotals.actual_total || 0)
            );
            const allDays = monthlyWip?.days || [];
            const visibleDays = wipOnlyFilled
              ? allDays.filter((d) => d.has_any_target || d.has_any_actual)
              : allDays;
            const todayIso = getTodayISO();

            return (
              <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Rekap Target &amp; Aktual Bulanan (WIP)
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        onClick={() => setWipMonth((m) => shiftMonthISO(m, -1))}
                        className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
                        title="Bulan sebelumnya"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="min-w-[120px] px-2 text-center text-xs font-bold text-slate-800">
                        {formatMonthLabel(wipMonth)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setWipMonth((m) => shiftMonthISO(m, 1))}
                        className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
                        title="Bulan berikutnya"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={wipOnlyFilled}
                        onChange={(e) => setWipOnlyFilled(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      Hanya yang Terisi
                    </label>
                  </div>
                </div>

                {/* Monthly KPI Strip */}
                <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                    <p className="text-[11px] font-semibold text-slate-500">Hari Terisi Target</p>
                    <p className="mt-0.5 text-lg font-extrabold text-slate-900">
                      {monthlyWip?.filled_days_count ?? 0}{' '}
                      <span className="text-xs font-semibold text-slate-400">
                        / {monthlyWip?.days_in_month ?? 31} hr
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Total Target Cutting Bulan Ini
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-blue-700">
                      {formatNumberID(cutTotals.target_total)}{' '}
                      <span className="text-xs font-semibold text-slate-400">Pcs</span>
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Total Aktual Cutting Bulan Ini
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-emerald-700">
                      {formatNumberID(cutTotals.actual_total)}{' '}
                      <span className="text-xs font-semibold text-slate-400">Pcs</span>
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Sisa Target s/d Akhir Bulan
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-amber-600">
                      {formatNumberID(sisaBulan)}{' '}
                      <span className="text-xs font-semibold text-slate-400">Pcs</span>
                    </p>
                  </div>
                </div>

                {/* Monthly Days Table */}
                <div className="max-h-[420px] overflow-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Tanggal</th>
                        {WIP_TABLE_COLS.map((col) => (
                          <th key={col.code} className="px-2.5 py-2.5 text-right">
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loadingMonthly ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400">
                            Memuat rekap target bulanan...
                          </td>
                        </tr>
                      ) : visibleDays.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400">
                            Belum ada target yang tersimpan untuk {formatMonthLabel(wipMonth)}.
                          </td>
                        </tr>
                      ) : (
                        visibleDays.map((d) => {
                          const isSelected = d.date === wipEditDate;
                          const isToday = d.date === todayIso;
                          return (
                            <tr
                              key={d.date}
                              onClick={() => {
                                setWipEditDate(d.date);
                                setMsg('');
                                setErr('');
                              }}
                              className={`cursor-pointer transition ${
                                isSelected
                                  ? 'bg-blue-50/90 ring-1 ring-inset ring-blue-300'
                                  : d.is_sunday
                                    ? 'bg-slate-50/70 hover:bg-slate-100/70'
                                    : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="px-3 py-2 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`font-bold ${
                                      isSelected
                                        ? 'text-blue-700'
                                        : d.is_sunday
                                          ? 'text-rose-500'
                                          : 'text-slate-800'
                                    }`}
                                  >
                                    {d.day_name}, {String(d.day).padStart(2, '0')}
                                  </span>
                                  {isToday && (
                                    <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                      Hari Ini
                                    </span>
                                  )}
                                  {isSelected && !isToday && (
                                    <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-bold text-blue-700">
                                      Dipilih
                                    </span>
                                  )}
                                  {d.is_sunday && !d.has_any_target && (
                                    <span className="text-[10px] text-slate-400">Libur</span>
                                  )}
                                </div>
                              </td>
                              {WIP_TABLE_COLS.map((col) => {
                                const tVal = Number(d.targets?.[col.code] || 0);
                                const aVal = Number(d.actuals?.[col.code] || 0);
                                return (
                                  <td
                                    key={col.code}
                                    className="px-2.5 py-2 text-right whitespace-nowrap"
                                  >
                                    {tVal > 0 ? (
                                      <div className="font-semibold text-slate-800">
                                        {formatNumberID(tVal)}
                                      </div>
                                    ) : (
                                      <div className="text-slate-300">-</div>
                                    )}
                                    {aVal > 0 && (
                                      <div
                                        className={`text-[10px] font-bold ${
                                          tVal > 0 && aVal >= tVal
                                            ? 'text-emerald-600'
                                            : 'text-amber-600'
                                        }`}
                                      >
                                        Akt: {formatNumberID(aVal)}
                                      </div>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    {monthlyWip?.totals && (
                      <tfoot className="sticky bottom-0 border-t-2 border-slate-200 bg-slate-100 font-bold text-slate-900">
                        <tr>
                          <td className="px-3 py-2.5 text-[11px] uppercase">Total Bulan</td>
                          {WIP_TABLE_COLS.map((col) => {
                            const secTot = monthlyWip.totals[col.code] || {
                              target_total: 0,
                              actual_total: 0,
                            };
                            return (
                              <td
                                key={col.code}
                                className="px-2.5 py-2.5 text-right whitespace-nowrap"
                              >
                                <div>{formatNumberID(secTot.target_total)}</div>
                                {secTot.actual_total > 0 && (
                                  <div className="text-[10px] text-emerald-700">
                                    Akt: {formatNumberID(secTot.actual_total)}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {subTab === 'plancut' && (
        <>
      {/* Date Navigator & Previous Days History Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="h-4 w-4 text-blue-600" />
            <span className="text-xs font-bold text-slate-800">Tanggal Plan Cut:</span>
            <input
              type="date"
              value={planViewDate}
              onChange={(e) => {
                if (!e.target.value) return;
                setPlanViewDate(e.target.value);
                setMsg('');
                setErr('');
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
            />
            <span className="text-xs text-slate-500">{formatDateID(planViewDate)}</span>
          </div>

          {planDatesHistory.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400">Riwayat Tanggal:</span>
              {planDatesHistory.slice(0, 8).map((d) => {
                const active = d.plan_date === planViewDate;
                return (
                  <button
                    key={d.plan_date}
                    type="button"
                    onClick={() => {
                      setPlanViewDate(d.plan_date);
                      setMsg('');
                      setErr('');
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {d.plan_date.slice(5)} ({d.styles_count})
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total Style di Tanggal Ini</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{plans.length}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {dailyPlanCount} style terjadwal potong hari ini
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Sisa Plan Potong Hari Ini</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">
            {formatNumberID(totalRemainingPlanToday)}{' '}
            <span className="text-xs font-semibold text-slate-500">Pcs</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Plan: {formatNumberID(totalPlanPcs)} • Diproses: {formatNumberID(totalProcessedToday)} Pcs
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total To Cut (Semua Style)</p>
          <p className="mt-1 text-2xl font-extrabold text-blue-700">
            {formatNumberID(totalToCut)}{' '}
            <span className="text-xs font-semibold text-slate-500">Pcs</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Sisa Balance (BLC Cut)</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">
            {formatNumberID(totalBalance)}{' '}
            <span className="text-xs font-semibold text-slate-500">Pcs</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Aktual Input: {formatNumberID(totalActCutting)} Pcs
          </p>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari Style, Color, Buyer, Line..."
              className="w-full rounded-xl border border-slate-200 py-2 pr-3 pl-8 text-xs outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {[
              { id: 'all', label: `Semua (${plans.length})` },
              { id: 'today_plan', label: `Plan Hari Ini (${dailyPlanCount})` },
              { id: 'has_blc', label: `Sisa BLC (${blcPlansCount})` },
              { id: 'done', label: `Selesai (${donePlansCount})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTableFilter(f.id)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                  tableFilter === f.id
                    ? 'bg-[#2F5BE0] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 select-none">
            <input
              type="checkbox"
              checked={includeRunning}
              onChange={(e) => setIncludeRunning(e.target.checked)}
              className="rounded border-amber-300 text-amber-600"
            />
            <span>Lanjutan Belum Selesai</span>
          </label>
        </div>

        {canManagePlanning ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleCarryOver}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
            >
              <History className="h-3.5 w-3.5" />
              Carry Over
            </button>

            <button
              type="button"
              onClick={() => {
                setShowUploadBox((v) => !v);
                setShowAddForm(false);
                setEditingPlanId(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              Upload Excel / ODS
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingPlanId(null);
                setForm(emptyPlanForm);
                setShowAddForm((v) => !v);
                setShowUploadBox(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5BE0] px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Style
            </button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-500">
            <CalendarClock className="h-3.5 w-3.5" />
            <span>Plan Cut dikelola oleh Petugas WIP &amp; Plan Cut (PPIC)</span>
          </div>
        )}
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {/* PPIC: Upload Excel Plan Cut Panel */}
      {canManagePlanning && showUploadBox && (
        <div className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Upload Excel / ODS Plan Cut (Support File Plan Cut Harian &amp; Line Plan Dress 2) — {formatDateID(selectedDate)}
              </h3>
              <p className="text-xs text-slate-500">
                Bisa langsung upload file <strong>PLAN CUTTING AND LOADING DRESS 2 (.ods / .xlsx)</strong>, file jadwal PPIC, atau template standar.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
              const { downloadStyledCutPlanTemplate } = await import('../utils/generateStyledExcel');
              await downloadStyledCutPlanTemplate();
            }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              Download Template Plan Cut (.xlsx)
            </button>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 py-6 text-center hover:border-blue-400">
            <FileSpreadsheet className="h-8 w-8 text-emerald-600" />
            <p className="mt-2 text-xs font-semibold text-slate-700">
              {uploadFileName || 'Klik untuk pilih file Plan Cut (.ods / .xlsx / .xls / .csv)'}
            </p>
            <input
              type="file"
              accept=".ods,.xlsx,.xls,.csv"
              onChange={handleExcelFile}
              className="hidden"
            />
          </label>

          {/* Sheet Selector & Format Badges */}
          {sheetNames.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50/60 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-blue-900">Pilih Sheet:</span>
                <select
                  value={selectedSheet}
                  onChange={(e) => handleSwitchSheet(e.target.value)}
                  className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 outline-none"
                >
                  {sheetNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                {detectedFormat === 'usg_daily_plan' && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                    Format Plan Cut Harian Dress 2 Terdeteksi
                    {detectedPlanDate ? ` (${formatDateID(detectedPlanDate)})` : ''}
                  </span>
                )}
                {detectedFormat === 'usg_schedule' && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                    Format Jadwal PPIC USG Terdeteksi
                  </span>
                )}
              </div>

              {detectedFormat === 'usg_daily_plan' && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-semibold text-slate-600">Tampilkan:</span>
                  {[
                    { id: 'all', label: `Semua (${uploadPreview.length})` },
                    {
                      id: 'blc_only',
                      label: `Ada Sisa BLC (${uploadPreview.filter((r) => r.has_daily_plan || r.blc_cut_pcs > 0).length})`,
                    },
                    {
                      id: 'today_plan',
                      label: `Plan Potong Hari Ini (${uploadPreview.filter((r) => r.has_daily_plan).length})`,
                    },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDailyFilterMode(opt.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        dailyFilterMode === opt.id
                          ? 'bg-[#2F5BE0] text-white'
                          : 'bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {detectedFormat !== 'usg_daily_plan' && uploadAllocOptions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-semibold text-slate-600">Filter Alloc:</span>
                  {['ALL', ...uploadAllocOptions].map((al) => (
                    <button
                      key={al}
                      type="button"
                      onClick={() => setUploadAllocFilter(al)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        uploadAllocFilter === al
                          ? 'bg-[#2F5BE0] text-white'
                          : 'bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {al === 'ALL' ? `Semua (${uploadPreview.length})` : al}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {filteredUploadPreview.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-bold text-slate-700">
                Preview {filteredUploadPreview.length} style siap diunggah dari sheet{' '}
                <span className="text-blue-700">{selectedSheet}</span>:
              </p>
              <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] text-slate-500">
                    <tr>
                      <th className="px-3 py-2">LN</th>
                      <th className="px-3 py-2">Buyer</th>
                      <th className="px-3 py-2">Alloc</th>
                      <th className="px-3 py-2">Style</th>
                      <th className="px-3 py-2">Special Process</th>
                      <th className="px-3 py-2 text-right">Qty / Line</th>
                      <th className="px-3 py-2">PCD / DELY</th>
                      <th className="px-3 py-2">Routing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUploadPreview.map((r, i) => (
                      <tr key={i}>
                        <td className="px-3 py-1.5 font-semibold whitespace-nowrap">{r.line || '-'}</td>
                        <td className="px-3 py-1.5 font-semibold whitespace-nowrap">{r.buyer || '-'}</td>
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          {r.alloc ? (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold">
                              {r.alloc}
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="max-w-56 truncate px-3 py-1.5 font-medium" title={r.style}>
                          {r.style}
                        </td>
                        <td className="max-w-36 truncate px-3 py-1.5 text-[11px] text-slate-500">
                          {r.special_process || '-'}
                        </td>
                        <td className="px-3 py-1.5 text-right font-bold whitespace-nowrap">
                          {formatNumberID(r.plan_qty_pcs)}
                        </td>
                        <td className="px-3 py-1.5 text-[11px] whitespace-nowrap text-slate-500">
                          <div>PCD: {r.pcd_date || '-'}</div>
                          <div>DELY: {r.delivery_date || '-'}</div>
                        </td>
                        <td className="px-3 py-1.5 text-[11px] whitespace-nowrap">
                          {r.need_fuse ? 'Fuse ' : ''}
                          {r.need_repinning ? 'Repinning' : ''}
                          {!r.need_fuse && !r.need_repinning ? 'Standar' : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmUpload}
                className="w-full rounded-xl bg-[#2F5BE0] py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {busy
                  ? 'Mengunggah...'
                  : `Simpan ${filteredUploadPreview.length} Style (${selectedSheet}) ke Plan Cut`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* PPIC: Manual Add / Edit Plan Cut Form (aligned with Dress 2 Excel columns) */}
      {canManagePlanning && showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-blue-200 bg-white p-5 shadow-xs sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="flex items-center justify-between sm:col-span-2 lg:col-span-4">
            <h3 className="text-sm font-bold text-slate-900">
              {editingPlanId ? 'Edit Style Plan Cut' : 'Tambah Style Plan Cut Manual'} —{' '}
              {formatDateID(planViewDate)}
            </h3>
            {editingPlanId && (
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                Mode Edit #{editingPlanId}
              </span>
            )}
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">Line</label>
            <input
              placeholder="Contoh: 1A, 2, 8, 11B"
              value={form.line}
              onChange={(e) => setForm({ ...form, line: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">Buyer</label>
            <input
              placeholder="Contoh: EF, NZ, LP, LLB"
              value={form.buyer}
              onChange={(e) => setForm({ ...form, buyer: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">Style *</label>
            <input
              required
              placeholder="Contoh: DWX-6217"
              value={form.style}
              onChange={(e) => setForm({ ...form, style: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">Color</label>
            <input
              placeholder="Contoh: CROISSANT, BLACK"
              value={form.color}
              onChange={(e) => setForm({ ...form, color: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Delivery (DELY)
            </label>
            <input
              type="date"
              value={form.delivery_date}
              onChange={(e) => setForm({ ...form, delivery_date: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Order Qty (Pcs)
            </label>
            <input
              type="number"
              min="0"
              placeholder="Contoh: 2637"
              value={form.order_qty}
              onChange={(e) => setForm({ ...form, order_qty: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              To Cut (Pcs)
            </label>
            <input
              type="number"
              min="0"
              placeholder="Contoh: 2643"
              value={form.to_cut_qty}
              onChange={(e) => setForm({ ...form, to_cut_qty: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-blue-700">
              Plan Potong Hari Ini (Pcs) *
            </label>
            <input
              type="number"
              min="0"
              required
              placeholder="Contoh: 1948 (atau 0 jika belum potong)"
              value={form.plan_qty_pcs}
              onChange={(e) => setForm({ ...form, plan_qty_pcs: e.target.value })}
              className="w-full rounded-xl border border-blue-300 bg-blue-50/40 px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              No. PO (Opsional — otomatis dari Style &amp; Color jika dikosongkan)
            </label>
            <input
              placeholder="Opsional"
              value={form.po_number}
              onChange={(e) => setForm({ ...form, po_number: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-end gap-4 pb-1.5 sm:col-span-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-orange-700">
              <input
                type="checkbox"
                checked={form.need_fuse}
                onChange={(e) => setForm({ ...form, need_fuse: e.target.checked })}
              />
              Perlu Fuse (Interlining)
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-teal-700">
              <input
                type="checkbox"
                checked={form.need_repinning}
                onChange={(e) => setForm({ ...form, need_repinning: e.target.checked })}
              />
              Perlu Repinning
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 sm:col-span-2 lg:col-span-4">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setEditingPlanId(null);
                setForm(emptyPlanForm);
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-[#2F5BE0] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {editingPlanId ? 'Simpan Perubahan' : 'Simpan Plan Cut'}
            </button>
          </div>
        </form>
      )}

      {/* Plan Cut Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] table-fixed text-left text-xs">
            <colgroup>
              <col className="w-[9%]" />
              <col className="w-[21%]" />
              <col className="w-[9%]" />
              <col className="w-[12%]" />
              <col className="w-[13%]" />
              <col className="w-[12%]" />
              <col className="w-[8%]" />
              <col className="w-[9%]" />
              <col className="w-[7%]" />
            </colgroup>
            <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="py-3 pr-2 pl-4">Line / Buyer</th>
                <th className="px-2.5 py-3">Style &amp; Color</th>
                <th className="px-2 py-3">DELY</th>
                <th className="px-2.5 py-3 text-right">Order / To Cut</th>
                <th className="px-2.5 py-3 text-right">Plan Hari Ini</th>
                <th className="px-2.5 py-3 text-right">Aktual &amp; Sisa (BLC)</th>
                <th className="px-2 py-3">Proses</th>
                <th className="px-2 py-3">Status</th>
                <th className="py-3 pr-3.5 pl-2 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Memuat daftar Plan Cut...
                  </td>
                </tr>
              ) : visiblePlans.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Belum ada Plan Cut untuk tanggal {formatDateID(planViewDate)}. Klik{' '}
                    <strong>Upload Excel / ODS</strong> atau <strong>Tambah Style</strong>.
                  </td>
                </tr>
              ) : (
                paginatedPlans.map((p) => {
                  const totalTarget = p.to_cut_qty > 0 ? p.to_cut_qty : p.plan_qty_pcs;
                  const blc = Number(p.blc_to_cut_pcs ?? p.balance_cutting_pcs ?? 0);
                  const hasTodayPlan = Number(p.plan_qty_pcs || 0) > 0;
                  return (
                    <tr
                      key={p.id}
                      className={
                        hasTodayPlan
                          ? 'bg-emerald-50/35 hover:bg-emerald-50/70'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-3 pr-2 pl-4 whitespace-nowrap">
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                          LN {p.line || '-'}
                        </span>
                        <div className="mt-0.5 truncate text-[11px] font-semibold text-slate-600">
                          {p.buyer || '-'}
                        </div>
                      </td>
                      <td className="px-2.5 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="break-words font-bold text-slate-900">{p.style}</span>
                          {p.is_carry_over && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold whitespace-nowrap text-amber-800">
                              Lanjutan {p.plan_date}
                            </span>
                          )}
                        </div>
                        <div className="break-words text-[11px] text-slate-400">
                          {p.color || p.po_number}
                          {p.special_process ? ` • ${p.special_process}` : ''}
                        </div>
                      </td>
                      <td className="px-2 py-3 text-[11px] whitespace-nowrap text-slate-600">
                        {p.delivery_date || '-'}
                      </td>
                      <td className="px-2.5 py-3 text-right whitespace-nowrap">
                        <div className="font-semibold text-slate-800">
                          To Cut: {formatNumberID(totalTarget)}
                        </div>
                        {p.order_qty > 0 && (
                          <div className="text-[11px] text-slate-400">
                            Order: {formatNumberID(p.order_qty)}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-3 text-right">
                        {hasTodayPlan ? (
                          (() => {
                            const processed = Number(
                              p.processed_today_pcs ?? p.actual_cutting_pcs ?? 0
                            );
                            const rem = Number(
                              p.remaining_plan_today_pcs !== undefined
                                ? p.remaining_plan_today_pcs
                                : Math.max(0, Number(p.plan_qty_pcs || 0) - processed)
                            );
                            return (
                              <div>
                                {rem <= 0 ? (
                                  <span className="inline-block rounded-lg bg-emerald-600 px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap text-white">
                                    Tercapai ✓
                                  </span>
                                ) : (
                                  <span className="inline-block rounded-lg bg-emerald-100 px-2 py-0.5 font-extrabold whitespace-nowrap text-emerald-800">
                                    {formatNumberID(rem)} Pcs
                                  </span>
                                )}
                                {processed > 0 && (
                                  <div className="mt-0.5 text-[10px] leading-tight font-semibold text-slate-500">
                                    Plan {formatNumberID(p.plan_qty_pcs)} • Diproses{' '}
                                    {formatNumberID(processed)}
                                  </div>
                                )}
                              </div>
                            );
                          })()
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="px-2.5 py-3 text-right whitespace-nowrap">
                        <div className="font-semibold text-slate-700">
                          Cumm:{' '}
                          {formatNumberID(
                            Number(p.cumm_cut_qty || 0) +
                              Number(p.processed_today_pcs ?? p.actual_cutting_pcs ?? 0)
                          )}
                        </div>
                        <div
                          className={`text-[11px] font-semibold ${
                            blc > 0 ? 'text-amber-600' : 'text-emerald-600'
                          }`}
                        >
                          {blc > 0 ? `BLC: ${formatNumberID(blc)} Pcs` : 'Selesai (0)'}
                        </div>
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <button
                            type="button"
                            disabled={!canManagePlanning}
                            onClick={() => handleToggleRouting(p, 'need_fuse')}
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                              p.need_fuse
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-slate-100 text-slate-400 line-through'
                            }`}
                          >
                            Fuse
                          </button>
                          <button
                            type="button"
                            disabled={!canManagePlanning}
                            onClick={() => handleToggleRouting(p, 'need_repinning')}
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                              p.need_repinning
                                ? 'bg-teal-100 text-teal-700'
                                : 'bg-slate-100 text-slate-400 line-through'
                            }`}
                          >
                            Repinning
                          </button>
                        </div>
                      </td>
                      <td className="px-2 py-3 whitespace-nowrap">
                        {canManagePlanning ? (
                          <select
                            value={p.status}
                            onChange={(e) => handleStatusChange(p, e.target.value)}
                            className={`w-full rounded-lg border px-1.5 py-1 text-[11px] font-bold outline-none ${
                              p.status === 'done'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : p.status === 'running'
                                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                                  : 'border-slate-200 bg-slate-50 text-slate-600'
                            }`}
                          >
                            <option value="planned">Planned</option>
                            <option value="running">Running</option>
                            <option value="done">Done</option>
                          </select>
                        ) : (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              p.status === 'done'
                                ? 'bg-emerald-50 text-emerald-700'
                                : p.status === 'running'
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {p.status}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3.5 pl-2 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          {user && user.role === 'leader' && p.status !== 'done' && (
                            <button
                              type="button"
                              onClick={() => onUsePlanInSection?.(p)}
                              title="Input output untuk Plan Cut ini"
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              Input
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                          {canManagePlanning && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditPlan(p)}
                                className="rounded-lg p-1 text-blue-600 hover:bg-blue-50"
                                title="Edit Plan Cut"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(p)}
                                className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                                title="Hapus Plan Cut"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer (6 rows per page) */}
        {visiblePlans.length > PLAN_PAGE_SIZE && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-xs">
            <span className="text-slate-500">
              Menampilkan{' '}
              <strong className="text-slate-800">
                {(safePlanPage - 1) * PLAN_PAGE_SIZE + 1}–
                {Math.min(safePlanPage * PLAN_PAGE_SIZE, visiblePlans.length)}
              </strong>{' '}
              dari <strong className="text-slate-800">{visiblePlans.length}</strong> style
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePlanPage <= 1}
                onClick={() => setPlanPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Sebelumnya
              </button>

              <span className="px-2 font-semibold text-slate-600">
                Hal {safePlanPage} / {totalPlanPages}
              </span>

              <button
                type="button"
                disabled={safePlanPage >= totalPlanPages}
                onClick={() => setPlanPage((p) => Math.min(totalPlanPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
