import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Pencil,
  Printer,
  RotateCcw,
  Search,
  Table as TableIcon,
  Trash2,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useLanguage } from '../context/LanguageContext';
import { formatDateID, formatNumberID, getTodayISO } from '../utils/formatters';
import EditProductionLogModal from './EditProductionLogModal';

function fmtCell(val) {
  const n = Number(val || 0);
  return n > 0 ? formatNumberID(n) : '-';
}

function toISO(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDatePresetRange(preset) {
  const today = new Date(`${getTodayISO()}T00:00:00`);
  if (preset === 'today') {
    const iso = toISO(today);
    return { date_from: iso, date_to: iso };
  }
  if (preset === 'yesterday') {
    const y = new Date(today);
    y.setDate(y.getDate() - 1);
    const iso = toISO(y);
    return { date_from: iso, date_to: iso };
  }
  if (preset === '7d') {
    const start = new Date(today);
    start.setDate(start.getDate() - 6);
    return { date_from: toISO(start), date_to: toISO(today) };
  }
  if (preset === 'month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    return { date_from: toISO(start), date_to: toISO(today) };
  }
  return { date_from: '', date_to: '' };
}

export default function ReportsView({
  sections,
  initialSectionId = '',
  onDataMutated,
}) {
  const { canManageSection } = useAuth();
  const { L } = useLanguage();
  const { confirm } = useConfirm();
  const unitName = 'Cutting Dress 2';
  const [viewMode, setViewMode] = useState('summary'); // 'summary' | 'logs'
  const [activePreset, setActivePreset] = useState('today');

  // Detailed logs state
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Run-in-cutting summary state (for PDF & live preview)
  const [reportData, setReportData] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [editingLog, setEditingLog] = useState(null);

  const [filters, setFilters] = useState(() => {
    const today = getTodayISO();
    return {
      date_from: today,
      date_to: today,
      section_id: '',
      line: '',
      search: '',
      page: 1,
    };
  });

  useEffect(() => {
    if (initialSectionId) {
      setViewMode('logs');
      setFilters((prev) => ({ ...prev, section_id: String(initialSectionId), page: 1 }));
    }
  }, [initialSectionId]);

  const buildDateParams = (f) => {
    const p = {};
    if (f.date_from && f.date_to && f.date_from === f.date_to) {
      p.date = f.date_from;
    } else {
      if (f.date_from) p.date_from = f.date_from;
      if (f.date_to) p.date_to = f.date_to;
    }
    return p;
  };

  const fetchLogs = async (customFilters = filters) => {
    setLoadingLogs(true);
    try {
      const params = {
        per_page: 20,
        page: customFilters.page,
        ...buildDateParams(customFilters),
      };
      if (customFilters.section_id) params.section_id = customFilters.section_id;
      if (customFilters.search) params.search = customFilters.search;

      const res = await api.get('/production-logs', { params });
      setLogs(res.data.data || []);
      setMeta({
        current_page: res.data.current_page,
        last_page: res.data.last_page,
        total: res.data.total,
      });
    } finally {
      setLoadingLogs(false);
    }
  };

  const fetchRunInCuttingReport = async (customFilters = filters) => {
    setLoadingReport(true);
    try {
      const params = {
        ...buildDateParams(customFilters),
      };
      if (customFilters.line) params.line = customFilters.line;
      if (customFilters.search) params.search = customFilters.search;

      const res = await api.get('/reports/run-in-cutting', { params });
      setReportData(res.data);
      return res.data;
    } finally {
      setLoadingReport(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    fetchRunInCuttingReport();
  }, [filters.date_from, filters.date_to, filters.section_id, filters.page]);

  const handleApplyPreset = (preset) => {
    const range = getDatePresetRange(preset);
    setActivePreset(preset);
    setFilters((prev) => ({
      ...prev,
      date_from: range.date_from,
      date_to: range.date_to,
      page: 1,
    }));
  };

  const handleResetFilters = () => {
    const today = getTodayISO();
    const reset = {
      date_from: today,
      date_to: today,
      section_id: '',
      line: '',
      search: '',
      page: 1,
    };
    setActivePreset('today');
    setFilters(reset);
    fetchLogs(reset);
    fetchRunInCuttingReport(reset);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const next = { ...filters, page: 1 };
    setFilters(next);
    fetchLogs(next);
    fetchRunInCuttingReport(next);
  };

  const dateRangeLabel =
    filters.date_from && filters.date_to
      ? filters.date_from === filters.date_to
        ? formatDateID(filters.date_from)
        : `${formatDateID(filters.date_from)} – ${formatDateID(filters.date_to)}`
      : filters.date_from
        ? `Mulai ${formatDateID(filters.date_from)}`
        : filters.date_to
          ? `s/d ${formatDateID(filters.date_to)}`
          : 'Semua Tanggal';

  const handleExportPDF = async (mode = 'download') => {
    setExportingPdf(true);
    try {
      const [freshData, { generateRunInCuttingPDF }] = await Promise.all([
        reportData ? Promise.resolve(reportData) : fetchRunInCuttingReport(),
        import('../utils/generateRunInCuttingPDF'),
      ]);
      generateRunInCuttingPDF(freshData, {
        unitName,
        mode,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const logParams = {
        per_page: 1000,
        page: 1,
        ...buildDateParams(filters),
      };
      if (filters.section_id) logParams.section_id = filters.section_id;
      if (filters.search) logParams.search = filters.search;

      const [freshReport, allLogsRes, { exportStyledProductionExcel }] = await Promise.all([
        reportData ? Promise.resolve(reportData) : fetchRunInCuttingReport(),
        api.get('/production-logs', { params: logParams }),
        import('../utils/generateStyledExcel'),
      ]);

      const fileSuffix =
        filters.date_from && filters.date_to && filters.date_from === filters.date_to
          ? filters.date_from
          : filters.date_from || filters.date_to
            ? `${filters.date_from || 'awal'}_sd_${filters.date_to || 'akhir'}`
            : 'semua';

      await exportStyledProductionExcel({
        reportData: freshReport,
        logs: allLogsRes.data.data || [],
        unitName,
        dateLabel: dateRangeLabel,
        filename: `Laporan_Run_In_Cutting_Dress2_USG_${fileSuffix}.xlsx`,
      });
    } finally {
      setExportingExcel(false);
    }
  };

  const handleDeleteLog = async (log) => {
    const ok = await confirm({
      title: L('Hapus Data Produksi', 'Delete Production Record'),
      message: L(
        `Hapus baris data ${log.section?.name} (${log.lot_number || log.po_number})?`,
        `Delete ${log.section?.name} record (${log.lot_number || log.po_number})?`
      ),
      confirmText: L('Ya, Hapus', 'Yes, Delete'),
      cancelText: L('Batal', 'Cancel'),
      tone: 'danger',
    });
    if (!ok) return;
    await api.delete(`/production-logs/${log.id}`);
    fetchLogs();
    fetchRunInCuttingReport();
    onDataMutated?.();
  };

  const summaryRows = reportData?.summary_by_style || [];
  const totals = reportData?.totals || {};
  const lotRows = reportData?.details_by_lot || [];

  return (
    <div className="space-y-4">
      {/* Top Action Bar: Clean 1-row View Mode Switcher + Export Buttons */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex w-full shrink-0 rounded-xl bg-slate-100 p-1 sm:w-auto">
          <button
            type="button"
            onClick={() => setViewMode('summary')}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition sm:flex-none ${
              viewMode === 'summary'
                ? 'bg-[#2F5BE0] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Run In Cutting
          </button>
          <button
            type="button"
            onClick={() => setViewMode('logs')}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition sm:flex-none ${
              viewMode === 'logs'
                ? 'bg-[#2F5BE0] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TableIcon className="h-3.5 w-3.5" />
            {L('Log Detail Transaksi', 'Detailed Transaction Log')}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingPdf || loadingReport}
            onClick={() => handleExportPDF('preview')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold whitespace-nowrap text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Preview PDF
          </button>

          <button
            type="button"
            disabled={exportingPdf || loadingReport}
            onClick={() => handleExportPDF('download')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            {exportingPdf ? L('Membuat PDF...', 'Generating PDF...') : 'Download PDF'}
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exportingExcel || loadingReport}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold whitespace-nowrap text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exportingExcel ? L('Menyiapkan Excel...', 'Preparing Excel...') : 'Download Excel'}
          </button>
        </div>
      </div>

      {/* Unified Filter Bar with Quick Date Presets */}
      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold text-slate-400">
              {L('Periode Cepat:', 'Quick Range:')}
            </span>
            {[
              { id: 'today', label: L('Hari Ini', 'Today') },
              { id: 'yesterday', label: L('Kemarin', 'Yesterday') },
              { id: '7d', label: L('7 Hari Terakhir', 'Last 7 Days') },
              { id: 'month', label: L('Bulan Ini', 'This Month') },
              { id: 'all', label: L('Semua', 'All') },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleApplyPreset(p.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  activePreset === p.id
                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
          >
            <RotateCcw className="h-3 w-3" />
            {L('Reset Filter', 'Reset Filters')}
          </button>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:items-center"
        >
          <div className="flex items-center gap-1.5 sm:col-span-2 lg:col-span-1">
            <input
              type="date"
              value={filters.date_from}
              onChange={(e) => {
                setActivePreset('custom');
                setFilters({ ...filters, date_from: e.target.value, page: 1 });
              }}
              title="Dari tanggal"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-500 focus:bg-white lg:w-36"
            />
            <span className="text-xs font-semibold text-slate-400">–</span>
            <input
              type="date"
              value={filters.date_to}
              onChange={(e) => {
                setActivePreset('custom');
                setFilters({ ...filters, date_to: e.target.value, page: 1 });
              }}
              title="Sampai tanggal"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-500 focus:bg-white lg:w-36"
            />
          </div>

          {viewMode === 'logs' ? (
            <select
              value={filters.section_id}
              onChange={(e) => setFilters({ ...filters, section_id: e.target.value, page: 1 })}
              className="h-9 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-700 outline-none focus:border-blue-500 focus:bg-white lg:w-40"
            >
              <option value="">{L('Semua Section', 'All Sections')}</option>
              {sections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={filters.line}
              onChange={(e) => setFilters({ ...filters, line: e.target.value })}
              placeholder={L('Filter Line (misal: 11B)', 'Filter Line (e.g. 11B)')}
              className="h-9 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-700 outline-none focus:border-blue-500 focus:bg-white lg:w-36"
            />
          )}

          <div className="relative sm:col-span-2 lg:min-w-48 lg:flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder={L(
                'Cari Style, PO, No. LOT, Panel, Catatan...',
                'Search Style, PO, LOT No., Panel, Notes...'
              )}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-8 text-xs text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>

          <button
            type="submit"
            className="h-9 shrink-0 rounded-xl bg-[#2F5BE0] px-4 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            {L('Terapkan', 'Apply')}
          </button>
        </form>
      </div>

      {/* Compact KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">
            {L('Cakupan Laporan', 'Report Scope')}
          </p>
          <p className="mt-1 text-lg font-extrabold text-slate-900">
            {summaryRows.length}{' '}
            <span className="text-xs font-semibold text-slate-500">
              Style • {lotRows.length} LOT
            </span>
          </p>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">{dateRangeLabel}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Spreading / Cutting</p>
          <p className="mt-1 text-lg font-extrabold text-blue-700">
            {formatNumberID(totals.spreading)}{' '}
            <span className="text-xs font-semibold text-slate-400">/</span>{' '}
            <span className="text-emerald-700">{formatNumberID(totals.cutting)}</span>{' '}
            <span className="text-xs font-semibold text-slate-500">Pcs</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {L('Output gelar & potong', 'Spreading & cutting output')}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Numbering / Fuse / Repin</p>
          <p className="mt-1 text-lg font-extrabold text-slate-900">
            {formatNumberID(totals.numbering)}{' '}
            <span className="text-xs font-normal text-slate-300">|</span>{' '}
            {formatNumberID(totals.fuse)}{' '}
            <span className="text-xs font-normal text-slate-300">|</span>{' '}
            {formatNumberID(totals.repinning)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {L('Proses lanjutan (Pcs)', 'Secondary processes (Pcs)')}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Loading &amp; Replace</p>
          <p className="mt-1 text-lg font-extrabold text-indigo-700">
            {formatNumberID(totals.loading)}{' '}
            <span className="text-xs font-semibold text-slate-500">Load</span>{' '}
            <span className="text-xs font-normal text-slate-300">•</span>{' '}
            <span className="text-amber-600">{formatNumberID(totals.check_replace)}</span>{' '}
            <span className="text-xs font-semibold text-slate-500">Rep</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {L('Serah terima & ganti panel', 'Handover & panel replacement')}
          </p>
        </div>
      </div>

      {/* VIEW 1: RUN IN CUTTING SUMMARY */}
      {viewMode === 'summary' ? (
        <div className="space-y-4">
          {/* A. Ringkasan per Style */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {L('A. Ringkasan per Style', 'A. Summary by Style')} — {unitName}
                </h3>
                <p className="text-xs text-slate-500">
                  {L('Cakupan:', 'Scope:')} <strong>{reportData?.meta?.line || 'All Lines'}</strong> •{' '}
                  {dateRangeLabel}
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                {summaryRows.length} Style
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 text-center">Line</th>
                    <th className="px-3 py-2.5 text-center">Buyer</th>
                    <th className="px-4 py-2.5 text-left">Style</th>
                    <th className="px-3 py-2.5 text-right">Spreading</th>
                    <th className="px-3 py-2.5 text-right">Cutting</th>
                    <th className="px-3 py-2.5 text-right">Numbering</th>
                    <th className="px-3 py-2.5 text-right">Repinning</th>
                    <th className="px-3 py-2.5 text-right">Replace</th>
                    <th className="px-3 py-2.5 text-right">Fuse</th>
                    <th className="px-3 py-2.5 text-right">Loading</th>
                    <th className="px-3 py-2.5 text-center">Lot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {loadingReport ? (
                    <tr>
                      <td colSpan={11} className="py-10 text-center text-slate-400">
                        Menyusun ringkasan per style...
                      </td>
                    </tr>
                  ) : summaryRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-10 text-center text-slate-400">
                        Belum ada data produksi untuk periode/filter ini.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {summaryRows.map((r, i) => (
                        <tr key={i} className="hover:bg-slate-50/80">
                          <td className="px-3 py-2.5 text-center whitespace-nowrap">
                            <span className="rounded bg-blue-50 px-2 py-0.5 font-bold text-blue-700">
                              {r.line}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center font-semibold text-slate-600">
                            {r.buyer}
                          </td>
                          <td className="px-4 py-2.5 text-left font-bold text-slate-900">
                            {r.style}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-slate-800">
                            {fmtCell(r.spreading)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-slate-800">
                            {fmtCell(r.cutting)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-700">
                            {fmtCell(r.numbering)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-700">
                            {fmtCell(r.repinning)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-700">
                            {fmtCell(r.check_replace)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-700">
                            {fmtCell(r.fuse)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-indigo-700">
                            {fmtCell(r.loading)}
                          </td>
                          <td className="px-3 py-2.5 text-center font-bold text-slate-700">
                            {fmtCell(r.lot_count)}
                          </td>
                        </tr>
                      ))}
                      <tr className="border-t-2 border-slate-200 bg-slate-100/90 font-extrabold text-slate-900">
                        <td className="px-3 py-2.5 text-center">TOTAL</td>
                        <td className="px-3 py-2.5" />
                        <td className="px-4 py-2.5 text-left">{summaryRows.length} style</td>
                        <td className="px-3 py-2.5 text-right">{fmtCell(totals.spreading)}</td>
                        <td className="px-3 py-2.5 text-right">{fmtCell(totals.cutting)}</td>
                        <td className="px-3 py-2.5 text-right">{fmtCell(totals.numbering)}</td>
                        <td className="px-3 py-2.5 text-right">{fmtCell(totals.repinning)}</td>
                        <td className="px-3 py-2.5 text-right">{fmtCell(totals.check_replace)}</td>
                        <td className="px-3 py-2.5 text-right">{fmtCell(totals.fuse)}</td>
                        <td className="px-3 py-2.5 text-right">{fmtCell(totals.loading)}</td>
                        <td className="px-3 py-2.5 text-center">{fmtCell(lotRows.length)}</td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* B. Rincian per Lot */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">B. Rincian per Lot</h3>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                {lotRows.length} LOT
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 text-center">Line</th>
                    <th className="px-4 py-2.5 text-left">Style</th>
                    <th className="px-3 py-2.5 text-center">Tanggal</th>
                    <th className="px-3 py-2.5 text-center">No. Lot</th>
                    <th className="px-3 py-2.5 text-right">Spreading</th>
                    <th className="px-3 py-2.5 text-right">Cutting</th>
                    <th className="px-3 py-2.5 text-right">Numbering</th>
                    <th className="px-3 py-2.5 text-right">Repinning</th>
                    <th className="px-3 py-2.5 text-right">Replace</th>
                    <th className="px-3 py-2.5 text-right">Fuse</th>
                    <th className="px-3 py-2.5 text-right">Loading</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {lotRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-10 text-center text-slate-400">
                        Belum ada rincian lot untuk periode/filter ini.
                      </td>
                    </tr>
                  ) : (
                    lotRows.map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50/80">
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <span className="rounded bg-blue-50 px-2 py-0.5 font-bold text-blue-700">
                            {r.line}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-left font-bold text-slate-900">
                          {r.style}
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap text-slate-500">
                          {r.production_date}
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-bold text-slate-800">
                            {r.lot_number}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-800">
                          {fmtCell(r.spreading)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-800">
                          {fmtCell(r.cutting)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700">
                          {fmtCell(r.numbering)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700">
                          {fmtCell(r.repinning)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700">
                          {fmtCell(r.check_replace)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700">
                          {fmtCell(r.fuse)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-indigo-700">
                          {fmtCell(r.loading)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* VIEW 2: DETAILED TRANSACTION LOGS TABLE */
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Tanggal / Jam</th>
                  <th className="px-4 py-3">Section</th>
                  <th className="px-4 py-3">Style / PO</th>
                  <th className="px-4 py-3">No. LOT</th>
                  <th className="px-4 py-3">Detail (Panel / Size / Layer)</th>
                  <th className="px-4 py-3 text-right">Jumlah</th>
                  <th className="px-4 py-3">Asal Return &amp; Catatan</th>
                  <th className="px-4 py-3">Petugas</th>
                  <th className="px-4 py-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingLogs ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                      Memuat data transaksi...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                      Tidak ada data produksi yang cocok dengan filter.
                    </td>
                  </tr>
                ) : (
                  logs.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{row.production_date}</div>
                        <div className="text-[11px] text-slate-400">
                          {String(row.recorded_time || '').slice(0, 5)} WIB
                        </div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: `${row.section?.color}1A`,
                            color: row.section?.color,
                          }}
                        >
                          {row.section?.name}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-bold text-slate-900">{row.style || '-'}</div>
                        <div className="text-[11px] text-slate-400">
                          {row.po_number || '-'}
                          {row.sewing_line ? ` • LN ${row.sewing_line}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                          {row.lot_number || '-'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-800">{row.panel_name || '-'}</div>
                        <div className="text-[11px] text-slate-400">
                          Size: {row.size || '-'}
                          {row.ratio ? ` • ${row.ratio}` : ''}
                          {row.layer ? ` • ${row.layer} layer` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold whitespace-nowrap tabular-nums text-slate-900">
                        <div>
                          {formatNumberID(row.qty_actual)} {row.section?.unit}
                        </div>
                        {row.qty_defect > 0 && (
                          <div className="text-[10px] font-semibold text-rose-600">
                            Defect: {formatNumberID(row.qty_defect)}
                          </div>
                        )}
                      </td>
                      <td className="max-w-52 px-4 py-2.5">
                        {row.return_source && (
                          <span className="mr-1 mb-0.5 inline-block rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                            Dari {row.return_source}
                          </span>
                        )}
                        <p
                          className="truncate text-[11px] text-slate-500"
                          title={row.defect_note || ''}
                        >
                          {row.defect_note || '-'}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-[11px] whitespace-nowrap text-slate-600">
                        {row.user?.name || '-'}
                      </td>
                      <td className="px-4 py-2.5 text-center whitespace-nowrap">
                        {canManageSection(row.section_id) ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingLog(row)}
                              className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50"
                              title="Edit baris"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLog(row)}
                              className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                              title="Hapus baris"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-300">Terkunci</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-xs text-slate-500">
            <span>
              Total <strong className="text-slate-800">{meta.total}</strong> baris catatan produksi
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={meta.current_page <= 1}
                onClick={() => setFilters((p) => ({ ...p, page: p.page - 1 }))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Sebelumnya
              </button>
              <span className="px-2 font-semibold text-slate-600">
                Hal {meta.current_page} / {meta.last_page}
              </span>
              <button
                type="button"
                disabled={meta.current_page >= meta.last_page}
                onClick={() => setFilters((p) => ({ ...p, page: p.page + 1 }))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <EditProductionLogModal
        log={editingLog}
        onClose={() => setEditingLog(null)}
        onSaved={() => {
          fetchLogs();
          fetchRunInCuttingReport();
          onDataMutated?.();
        }}
      />
    </div>
  );
}
