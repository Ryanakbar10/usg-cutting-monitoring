import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  Printer,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatMonthLang, useLanguage } from '../context/LanguageContext';
import {
  exportCombinedAttendanceExcel,
  exportMonthlyAttendanceExcel,
} from '../utils/exportAttendanceExcel';
import { formatDateID, getTodayISO } from '../utils/formatters';
import {
  buildAttendancePdfBlobUrl,
  buildCombinedAttendancePdfBlobUrl,
  downloadAttendancePdf,
  downloadCombinedAttendancePdf,
} from '../utils/generateAttendancePDF';

const ATTENDANCE_SECTION_CODES = [
  'preparation',
  'spreading',
  'cutting',
  'numbering',
  'fuse',
  'special_process',
  'record',
];

const INDIRECT_SECTION_CODES = ['record'];

const STATUS_OPTIONS = [
  { code: 'H', short: '✓', label: 'Hadir', desc: 'Hadir bekerja', badgeCls: 'bg-emerald-100 text-emerald-800' },
  { code: 'S', short: 'S', label: 'Sakit', desc: '1. Sakit (S)', badgeCls: 'bg-amber-100 text-amber-800' },
  { code: 'CT', short: 'CT', label: 'Cuti', desc: '2. Cuti (CT)', badgeCls: 'bg-blue-100 text-blue-800' },
  { code: 'P', short: 'P', label: 'Permition', desc: '3. Permition / Izin (P)', badgeCls: 'bg-indigo-100 text-indigo-800' },
  { code: 'DR', short: 'DR', label: 'Surat Klinik/RS', desc: '4. Sakit Surat Klinik/RS (DR)', badgeCls: 'bg-orange-100 text-orange-800' },
  { code: 'H2', short: 'H2', label: 'Melahirkan', desc: '5. Melahirkan (H2)', badgeCls: 'bg-pink-100 text-pink-800' },
  { code: 'A', short: 'A', label: 'Alfa', desc: '6. Tanpa Keterangan / Alfa (A)', badgeCls: 'bg-rose-100 text-rose-800' },
  { code: 'SL', short: 'SL', label: 'Sakit Lama', desc: '7. Sakit Lama (SL)', badgeCls: 'bg-purple-100 text-purple-800' },
];

const STATUS_MAP = Object.fromEntries(STATUS_OPTIONS.map((s) => [s.code, s]));

function specialRoleBadgeCls(role) {
  if (role === 'Trial Fuse') {
    return 'border border-indigo-200 bg-indigo-50 text-indigo-700';
  }
  if (role === 'Set Interlining') {
    return 'border border-sky-200 bg-sky-50 text-sky-700';
  }
  return 'border border-slate-200 bg-slate-100 text-slate-700';
}

const MONTH_NAMES = [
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

function shiftMonthISO(monthISO, deltaMonths) {
  const [y, m] = String(monthISO || getTodayISO().slice(0, 7)).split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthISO) {
  const [y, m] = String(monthISO || '').split('-').map(Number);
  if (!y || !m) return monthISO;
  return `${MONTH_NAMES[m - 1] || ''} ${y}`;
}

export default function AttendanceRecapView({ sections = [], onOpenDateInAttendance }) {
  const { user, isAttendanceLeader } = useAuth();
  const { lang, L } = useLanguage();

  const allAttendanceSections = useMemo(() => {
    const filtered = sections.filter((s) => ATTENDANCE_SECTION_CODES.includes(s.code));
    return filtered.sort(
      (a, b) => ATTENDANCE_SECTION_CODES.indexOf(a.code) - ATTENDANCE_SECTION_CODES.indexOf(b.code)
    );
  }, [sections]);

  // If logged in as a section Leader Absensi, show ONLY their own section
  const visibleSections = useMemo(() => {
    if (isAttendanceLeader && user?.section_id) {
      return allAttendanceSections.filter((s) => Number(s.id) === Number(user.section_id));
    }
    return allAttendanceSections;
  }, [allAttendanceSections, isAttendanceLeader, user?.section_id]);

  const directSections = useMemo(
    () =>
      visibleSections.filter(
        (s) => (s.staff_group || (INDIRECT_SECTION_CODES.includes(s.code) ? 'indirect' : 'direct')) === 'direct'
      ),
    [visibleSections]
  );

  const indirectSections = useMemo(
    () =>
      visibleSections.filter(
        (s) => (s.staff_group || (INDIRECT_SECTION_CODES.includes(s.code) ? 'indirect' : 'direct')) === 'indirect'
      ),
    [visibleSections]
  );

  const [recapMode, setRecapMode] = useState('section'); // 'section' | 'combined'
  const [selectedSectionId, setSelectedSectionId] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(getTodayISO().slice(0, 7));
  const [monthlyData, setMonthlyData] = useState(null);
  const [loading, setLoading] = useState(false);

  const [combinedData, setCombinedData] = useState(null);
  const [loadingCombined, setLoadingCombined] = useState(false);

  // PDF Preview Modal State
  const [pdfPreview, setPdfPreview] = useState(null); // { blobUrl, fileName }

  useEffect(() => {
    if (isAttendanceLeader) {
      setRecapMode('section');
    }
  }, [isAttendanceLeader]);

  useEffect(() => {
    if (isAttendanceLeader && user?.section_id) {
      setSelectedSectionId(Number(user.section_id));
      return;
    }
    if (!selectedSectionId && visibleSections.length > 0) {
      setSelectedSectionId(visibleSections[0].id);
    }
  }, [isAttendanceLeader, user?.section_id, visibleSections, selectedSectionId]);

  const activeSection = useMemo(
    () => visibleSections.find((s) => Number(s.id) === Number(selectedSectionId)) || visibleSections[0] || null,
    [visibleSections, selectedSectionId]
  );

  const fetchMonthly = useCallback(async () => {
    if (!activeSection) return;
    setLoading(true);
    try {
      const res = await api.get('/attendance/monthly', {
        params: { section_id: activeSection.id, month: selectedMonth },
      });
      setMonthlyData(res.data);
    } catch {
      setMonthlyData(null);
    } finally {
      setLoading(false);
    }
  }, [activeSection, selectedMonth]);

  const fetchCombined = useCallback(async () => {
    setLoadingCombined(true);
    try {
      const res = await api.get('/attendance/monthly-summary', {
        params: { month: selectedMonth },
      });
      setCombinedData(res.data);
    } catch {
      setCombinedData(null);
    } finally {
      setLoadingCombined(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    if (recapMode === 'combined' && !isAttendanceLeader) {
      fetchCombined();
    } else {
      fetchMonthly();
    }
  }, [recapMode, isAttendanceLeader, fetchMonthly, fetchCombined]);

  // Clean up PDF blob URL on unmount or modal close
  useEffect(() => {
    return () => {
      if (pdfPreview?.blobUrl) {
        URL.revokeObjectURL(pdfPreview.blobUrl);
      }
    };
  }, [pdfPreview]);

  const handleOpenPdfPreview = () => {
    if (recapMode === 'combined') {
      if (!combinedData?.teams?.length) return;
      if (pdfPreview?.blobUrl) URL.revokeObjectURL(pdfPreview.blobUrl);
      setPdfPreview(buildCombinedAttendancePdfBlobUrl(combinedData));
      return;
    }
    if (!monthlyData) return;
    if (pdfPreview?.blobUrl) {
      URL.revokeObjectURL(pdfPreview.blobUrl);
    }
    const built = buildAttendancePdfBlobUrl(monthlyData);
    setPdfPreview(built);
  };

  const handleClosePdfPreview = () => {
    if (pdfPreview?.blobUrl) {
      URL.revokeObjectURL(pdfPreview.blobUrl);
    }
    setPdfPreview(null);
  };

  const handlePrintPdf = () => {
    const iframe = document.getElementById('usg-attendance-pdf-iframe');
    if (iframe?.contentWindow) {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    }
  };

  const isCombined = recapMode === 'combined' && !isAttendanceLeader;
  const totalOps = isCombined
    ? Number(combinedData?.grand_total?.total_mp || 0)
    : monthlyData?.rows?.length || 0;
  const totalH = isCombined
    ? Number(combinedData?.grand_total?.totals?.H || 0)
    : Number(monthlyData?.overall_totals?.H || 0);
  const totalAbs = isCombined
    ? Number(combinedData?.grand_total?.total_absent || 0)
    : STATUS_OPTIONS.filter((s) => s.code !== 'H').reduce(
        (sum, s) => sum + Number(monthlyData?.overall_totals?.[s.code] || 0),
        0
      );
  const canExport = isCombined
    ? Boolean(combinedData?.teams?.length)
    : Boolean(monthlyData?.rows?.length);
  const hasSpecialRoleCol =
    activeSection?.code === 'fuse' ||
    (monthlyData?.rows || []).some((op) => Boolean(op.special_role));

  return (
    <div className="space-y-4">
      {/* Mode Switcher: Per Tim (Tgl 1-31) vs Ringkasan Semua Tim (hidden for section-locked Leaders) */}
      {!isAttendanceLeader && (
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs">
          <button
            type="button"
            onClick={() => setRecapMode('section')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              recapMode === 'section'
                ? 'bg-[#2F5BE0] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            {L('Per Tim', 'By Team')}
          </button>
          <button
            type="button"
            onClick={() => setRecapMode('combined')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              recapMode === 'combined'
                ? 'bg-[#2F5BE0] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            {L('Semua Tim', 'All Teams')}
          </button>
        </div>
      )}

      {/* Section Selector (only in 'section' mode; locked to Leader's own section when logged in as Leader Absensi) */}
      {!isCombined && (isAttendanceLeader && activeSection ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: activeSection.color }}
            />
            <div>
              <p className="text-xs font-bold text-slate-900">
                Section: {activeSection.name}
                {activeSection.code === 'fuse' ? ' (Fuse + Loading)' : ''}
                {activeSection.code === 'special_process' ? ' (Repinning + C&R)' : ''}
                {activeSection.staff_group === 'indirect' && activeSection.name !== 'Indirect Staff'
                  ? ' • Indirect Staff'
                  : ''}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div>
            <p className="mb-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Direct Staff
            </p>
            <div className="flex flex-wrap gap-1.5">
              {directSections.map((sec) => {
                const isSelected = Number(activeSection?.id) === Number(sec.id);
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setSelectedSectionId(sec.id)}
                    style={isSelected ? { backgroundColor: sec.color } : undefined}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                      isSelected
                        ? 'text-white shadow-xs'
                        : 'border border-slate-200 bg-slate-50/70 text-slate-700 hover:border-blue-300 hover:bg-white'
                    }`}
                  >
                    {!isSelected && (
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: sec.color }} />
                    )}
                    <span>{sec.name}</span>
                    {sec.code === 'fuse' && (
                      <span
                        className={`rounded px-1 py-0.5 text-[9px] font-bold ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-orange-50 text-orange-700'
                        }`}
                      >
                        Fuse + Loading
                      </span>
                    )}
                    {sec.code === 'special_process' && (
                      <span
                        className={`rounded px-1 py-0.5 text-[9px] font-bold ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-teal-50 text-teal-700'
                        }`}
                      >
                        Repinning + C&amp;R
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {indirectSections.length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                Indirect Staff
              </p>
              <div className="flex flex-wrap gap-1.5">
                {indirectSections.map((sec) => {
                  const isSelected = Number(activeSection?.id) === Number(sec.id);
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setSelectedSectionId(sec.id)}
                      style={isSelected ? { backgroundColor: sec.color } : undefined}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                        isSelected
                          ? 'text-white shadow-xs'
                          : 'border border-slate-200 bg-slate-50/70 text-slate-700 hover:border-indigo-300 hover:bg-white'
                      }`}
                    >
                      {!isSelected && (
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: sec.color }} />
                      )}
                      <span>{sec.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ))}

      {/* Month Picker + PDF Preview / PDF Download / Excel Export Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthISO(m, -1))}
              title="Bulan sebelumnya"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[135px] px-2 text-center text-xs font-bold text-slate-800">
              {formatMonthLang(selectedMonth, lang)}
            </span>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthISO(m, 1))}
              title={L('Bulan berikutnya', 'Next month')}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700">
              {L('Operator:', 'Operators:')} {totalOps} {L('Org', 'Pax')}
            </span>
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700">
              {L('Total Hadir:', 'Total Present:')} {totalH}
            </span>
            <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-700">
              {L('Total Tidak Hadir:', 'Total Absent:')} {totalAbs}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canExport}
            title={
              !canExport
                ? L('Belum ada data untuk preview PDF', 'No data available for PDF preview')
                : L('Lihat tampilan PDF sebelum mengunduh', 'Preview PDF before downloading')
            }
            onClick={handleOpenPdfPreview}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Eye className="h-3.5 w-3.5" />
            Preview PDF
          </button>

          <button
            type="button"
            disabled={!canExport}
            onClick={() =>
              isCombined
                ? downloadCombinedAttendancePdf(combinedData)
                : downloadAttendancePdf(monthlyData)
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            Download PDF
          </button>

          <button
            type="button"
            disabled={!canExport}
            onClick={() =>
              isCombined
                ? exportCombinedAttendanceExcel(combinedData)
                : exportMonthlyAttendanceExcel(monthlyData)
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Excel
          </button>
        </div>
      </div>

      {/* COMBINED ALL-TEAMS MONTHLY RECAP TABLE */}
      {isCombined ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                {L('REKAP ABSENSI BULANAN', 'MONTHLY ATTENDANCE RECAP')}
              </h3>
              <p className="text-[11px] text-slate-500">
                <strong>{formatMonthLang(selectedMonth, lang)}</strong> •{' '}
                {L('Klik tim untuk lihat detail', 'Click a team for details')}
              </p>
            </div>
            {combinedData?.grand_total && (
              <span className="rounded-xl bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700">
                {L('Kehadiran Total:', 'Overall Attendance:')}{' '}
                {Number(combinedData.grand_total.attendance_pct || 0).toFixed(1)}%
              </span>
            )}
          </div>

          {loadingCombined ? (
            <p className="px-5 py-10 text-center text-xs text-slate-400">
              {L('Memuat ringkasan semua tim...', 'Loading combined summary...')}
            </p>
          ) : !combinedData?.teams?.length ? (
            <p className="px-5 py-10 text-center text-xs text-slate-400">
              {L('Belum ada data tim absensi.', 'No attendance team data available.')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <tr>
                    <th className="w-10 px-3 py-2.5 text-center">No</th>
                    <th className="px-4 py-2.5">{L('Tim / Section', 'Team / Section')}</th>
                    <th className="px-3 py-2.5 text-center">{L('Grup', 'Group')}</th>
                    <th className="px-3 py-2.5 text-center">MP</th>
                    <th className="px-3 py-2.5 text-center">{L('Hari', 'Days')}</th>
                    {STATUS_OPTIONS.map((s) => (
                      <th key={s.code} title={s.desc} className="px-2 py-2.5 text-center">
                        {s.code}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 text-center">{L('Absen', 'Absent')}</th>
                    <th className="px-3 py-2.5 text-right">{L('% Hadir', '% Present')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {combinedData.teams
                    .filter((t) => t.staff_group === 'direct')
                    .map((t, idx) => (
                      <tr
                        key={t.section_id}
                        onClick={() => {
                          setSelectedSectionId(t.section_id);
                          setRecapMode('section');
                        }}
                        className="cursor-pointer hover:bg-blue-50/40"
                      >
                        <td className="px-3 py-2.5 text-center font-semibold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-2.5 font-bold text-slate-800">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: t.color }}
                            />
                            <span>{t.name}</span>
                            {t.code === 'fuse' && (
                              <span className="rounded bg-orange-50 px-1 py-0.5 text-[9px] font-bold text-orange-700">
                                + Loading
                              </span>
                            )}
                            {t.code === 'special_process' && (
                              <span className="rounded bg-teal-50 px-1 py-0.5 text-[9px] font-bold text-teal-700">
                                Repinning + C&amp;R
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                            Direct
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-slate-800">{t.total_mp}</td>
                        <td className="px-3 py-2.5 text-center text-slate-500">{t.recorded_days}</td>
                        {STATUS_OPTIONS.map((s) => {
                          const v = Number(t.totals?.[s.code] || 0);
                          return (
                            <td
                              key={s.code}
                              className={`px-2 py-2.5 text-center font-semibold ${
                                v > 0
                                  ? s.code === 'H'
                                    ? 'text-emerald-700'
                                    : 'text-slate-800'
                                  : 'text-slate-300'
                              }`}
                            >
                              {v}
                            </td>
                          );
                        })}
                        <td
                          className={`px-3 py-2.5 text-center font-bold ${
                            t.total_absent > 0 ? 'text-rose-600' : 'text-slate-300'
                          }`}
                        >
                          {t.total_absent}
                        </td>
                        <td className="px-3 py-2.5 text-right font-extrabold text-emerald-700">
                          {t.total_recorded > 0 ? `${Number(t.attendance_pct || 0).toFixed(1)}%` : '-'}
                        </td>
                      </tr>
                    ))}

                  {/* Direct Staff Subtotal */}
                  {combinedData.direct_subtotal && (
                    <tr className="bg-slate-50/90 font-bold">
                      <td colSpan={3} className="px-4 py-2.5 text-right text-[11px] text-slate-700 uppercase">
                        Subtotal Direct Staff
                      </td>
                      <td className="px-3 py-2.5 text-center text-slate-900">
                        {combinedData.direct_subtotal.total_mp}
                      </td>
                      <td className="px-3 py-2.5 text-center text-slate-400">-</td>
                      {STATUS_OPTIONS.map((s) => (
                        <td key={s.code} className="px-2 py-2.5 text-center text-slate-800">
                          {Number(combinedData.direct_subtotal.totals?.[s.code] || 0)}
                        </td>
                      ))}
                      <td className="px-3 py-2.5 text-center text-rose-600">
                        {combinedData.direct_subtotal.total_absent}
                      </td>
                      <td className="px-3 py-2.5 text-right text-emerald-700">
                        {combinedData.direct_subtotal.total_recorded > 0
                          ? `${Number(combinedData.direct_subtotal.attendance_pct || 0).toFixed(1)}%`
                          : '-'}
                      </td>
                    </tr>
                  )}

                  {/* Indirect Staff Rows */}
                  {combinedData.teams
                    .filter((t) => t.staff_group === 'indirect')
                    .map((t, idx) => (
                      <tr
                        key={t.section_id}
                        onClick={() => {
                          setSelectedSectionId(t.section_id);
                          setRecapMode('section');
                        }}
                        className="cursor-pointer hover:bg-blue-50/40"
                      >
                        <td className="px-3 py-2.5 text-center font-semibold text-slate-400">
                          {combinedData.teams.filter((x) => x.staff_group === 'direct').length + idx + 1}
                        </td>
                        <td className="px-4 py-2.5 font-bold text-slate-800">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: t.color }}
                            />
                            <span>{t.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                            Indirect
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-slate-800">{t.total_mp}</td>
                        <td className="px-3 py-2.5 text-center text-slate-500">{t.recorded_days}</td>
                        {STATUS_OPTIONS.map((s) => {
                          const v = Number(t.totals?.[s.code] || 0);
                          return (
                            <td
                              key={s.code}
                              className={`px-2 py-2.5 text-center font-semibold ${
                                v > 0
                                  ? s.code === 'H'
                                    ? 'text-emerald-700'
                                    : 'text-slate-800'
                                  : 'text-slate-300'
                              }`}
                            >
                              {v}
                            </td>
                          );
                        })}
                        <td
                          className={`px-3 py-2.5 text-center font-bold ${
                            t.total_absent > 0 ? 'text-rose-600' : 'text-slate-300'
                          }`}
                        >
                          {t.total_absent}
                        </td>
                        <td className="px-3 py-2.5 text-right font-extrabold text-emerald-700">
                          {t.total_recorded > 0 ? `${Number(t.attendance_pct || 0).toFixed(1)}%` : '-'}
                        </td>
                      </tr>
                    ))}

                  {/* Grand Total */}
                  {combinedData.grand_total && (
                    <tr className="border-t-2 border-slate-200 bg-[#192344] font-extrabold text-white">
                      <td colSpan={3} className="px-4 py-3 text-right text-[11px] tracking-wide uppercase">
                        Grand Total ({L('Semua Tim', 'All Teams')})
                      </td>
                      <td className="px-3 py-3 text-center">{combinedData.grand_total.total_mp}</td>
                      <td className="px-3 py-3 text-center">{combinedData.recorded_days || 0}</td>
                      {STATUS_OPTIONS.map((s) => (
                        <td key={s.code} className="px-2 py-3 text-center">
                          {Number(combinedData.grand_total.totals?.[s.code] || 0)}
                        </td>
                      ))}
                      <td className="px-3 py-3 text-center text-rose-200">
                        {combinedData.grand_total.total_absent}
                      </td>
                      <td className="px-3 py-3 text-right text-emerald-300">
                        {combinedData.grand_total.total_recorded > 0
                          ? `${Number(combinedData.grand_total.attendance_pct || 0).toFixed(1)}%`
                          : '-'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
      /* Monthly Matrix Table (DAFTAR ABSENSI OPERATOR 1..31) */
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              {L('DAFTAR ABSENSI OPERATOR', 'OPERATOR ATTENDANCE LIST')} —{' '}
              {activeSection?.name?.toUpperCase() || ''}
            </h3>
            <p className="text-[11px] text-slate-500">
              Leader: <strong>{monthlyData?.leader_name || '-'}</strong> •{' '}
              <strong>{formatMonthLang(selectedMonth, lang)}</strong>
            </p>
          </div>
        </div>

        {loading ? (
          <p className="px-5 py-10 text-center text-xs text-slate-400">
            {L('Memuat rekap absensi bulanan...', 'Loading monthly attendance recap...')}
          </p>
        ) : !monthlyData?.rows?.length ? (
          <p className="px-5 py-10 text-center text-xs text-slate-400">
            {L(
              `Belum ada operator di ${activeSection?.name}.`,
              `No operators registered in ${activeSection?.name} yet.`
            )}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="bg-slate-50 font-bold text-slate-600">
                  <th className="sticky left-0 z-10 border-r border-b border-slate-200 bg-slate-50 px-2.5 py-2 text-center">
                    No
                  </th>
                  <th className="sticky left-9 z-10 min-w-[155px] border-r border-b border-slate-200 bg-slate-50 px-3 py-2">
                    {L('Nama', 'Name')}
                  </th>
                  <th className="min-w-[80px] border-r border-b border-slate-200 px-2.5 py-2">
                    NIK
                  </th>
                  {hasSpecialRoleCol && (
                    <th className="min-w-[112px] border-r border-b border-slate-200 px-2.5 py-2">
                      {L('Tugas Khusus', 'Special Role')}
                    </th>
                  )}
                  {(monthlyData.days || []).map((d) => {
                    const isWorkdayOverride = Boolean(d.is_workday_override);
                    const isRed =
                      d.is_red_day !== undefined
                        ? Boolean(d.is_red_day)
                        : Boolean((d.is_sunday && !isWorkdayOverride) || d.is_holiday);
                    return (
                      <th
                        key={d.day}
                        onClick={() => onOpenDateInAttendance?.(d.date, activeSection?.id)}
                        title={
                          d.workday_note
                            ? `${formatDateID(d.date)} — ${L('Masuk/Lembur:', 'Overtime:')} ${d.workday_note}`
                            : d.holiday_name
                              ? `${formatDateID(d.date)} — ${d.holiday_name}`
                              : `${L('Buka absensi harian tgl', 'Open daily attendance')} ${formatDateID(d.date)}`
                        }
                        className={`min-w-[30px] cursor-pointer border-r border-b border-slate-200 px-1 py-2 text-center transition hover:bg-blue-100 ${
                          isWorkdayOverride
                            ? 'bg-emerald-50 text-emerald-700'
                            : isRed
                              ? 'bg-rose-50 text-rose-600'
                              : ''
                        }`}
                      >
                        <div>{d.day}</div>
                        <div className="text-[9px] font-medium opacity-75">
                          {isWorkdayOverride ? 'MSK' : d.is_holiday ? 'LBR' : d.day_name}
                        </div>
                      </th>
                    );
                  })}
                  {STATUS_OPTIONS.map((s) => (
                    <th
                      key={s.code}
                      title={s.desc}
                      className="min-w-[32px] border-r border-b border-slate-200 bg-slate-100 px-1.5 py-2 text-center font-extrabold text-slate-700"
                    >
                      {s.code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyData.rows.map((op) => (
                  <tr key={op.operator_id} className="hover:bg-slate-50/70">
                    <td className="sticky left-0 z-10 border-r border-slate-100 bg-white px-2.5 py-2 text-center font-semibold text-slate-500">
                      {op.no}
                    </td>
                    <td className="sticky left-9 z-10 border-r border-slate-100 bg-white px-3 py-2 font-bold whitespace-nowrap text-slate-800">
                      {op.name}
                    </td>
                    <td className="border-r border-slate-100 px-2.5 py-2 font-mono text-[10px] whitespace-nowrap text-slate-500">
                      {op.nik || '-'}
                    </td>
                    {hasSpecialRoleCol && (
                      <td className="border-r border-slate-100 px-2.5 py-1.5 whitespace-nowrap">
                        {op.special_role ? (
                          <span
                            className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold ${specialRoleBadgeCls(op.special_role)}`}
                          >
                            {op.special_role}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                    )}
                    {(monthlyData.days || []).map((d) => {
                      const code = op.records?.[String(d.day)] || '';
                      const st = STATUS_MAP[code];
                      const isRed =
                        d.is_red_day !== undefined
                          ? Boolean(d.is_red_day)
                          : Boolean((d.is_sunday && !d.is_workday_override) || d.is_holiday);
                      return (
                        <td
                          key={d.day}
                          onClick={() => onOpenDateInAttendance?.(d.date, activeSection?.id)}
                          title={d.workday_note || d.holiday_name || undefined}
                          className={`cursor-pointer border-r border-slate-100 px-1 py-1.5 text-center font-bold ${
                            isRed && !st ? 'bg-rose-50/50' : ''
                          }`}
                        >
                          {st ? (
                            <span
                              className={`inline-block min-w-[22px] rounded px-1 py-0.5 text-[10px] ${st.badgeCls}`}
                            >
                              {st.short}
                            </span>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                      );
                    })}
                    {STATUS_OPTIONS.map((s) => {
                      const val = Number(op.totals?.[s.code] || 0);
                      return (
                        <td
                          key={s.code}
                          className={`border-r border-slate-100 bg-slate-50/70 px-1.5 py-2 text-center font-bold ${
                            val > 0 ? 'text-slate-800' : 'text-slate-300'
                          }`}
                        >
                          {val}
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {/* Daily Present Totals Row */}
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold">
                  <td
                    colSpan={hasSpecialRoleCol ? 4 : 3}
                    className="sticky left-0 z-10 border-r border-slate-200 bg-slate-100 px-3 py-2 text-center text-[10px] tracking-wide text-slate-700 uppercase"
                  >
                    Total Hadir / Hari
                  </td>
                  {(monthlyData.days || []).map((d) => {
                    const h = Number(monthlyData.daily_totals?.[d.day]?.H || 0);
                    return (
                      <td
                        key={d.day}
                        className="border-r border-slate-200 bg-emerald-50/60 px-1 py-2 text-center text-[10px] font-extrabold text-emerald-700"
                      >
                        {h > 0 ? h : ''}
                      </td>
                    );
                  })}
                  {STATUS_OPTIONS.map((s) => (
                    <td
                      key={s.code}
                      className="border-r border-slate-200 bg-slate-100 px-1.5 py-2 text-center text-[10px] font-extrabold text-slate-900"
                    >
                      {Number(monthlyData.overall_totals?.[s.code] || 0)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Official Legend + Month Holidays */}
        <div className="space-y-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
          {(monthlyData?.holidays?.length || 0) > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-rose-700">
                {L('Tanggal Merah:', 'Holidays:')}
              </span>
              {monthlyData.holidays.map((h) => {
                const dayNum = Number(String(h.holiday_date || '').slice(8, 10));
                return (
                  <span
                    key={h.id}
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      h.type === 'company'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    Tgl {dayNum}: {h.name}
                  </span>
                );
              })}
            </div>
          )}
          {(monthlyData?.workday_overrides?.length || 0) > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-emerald-700">
                {L('Masuk / Lembur (Minggu):', 'Scheduled Overtime (Sun):')}
              </span>
              {monthlyData.workday_overrides.map((w) => {
                const dayNum = Number(String(w.holiday_date || '').slice(8, 10));
                return (
                  <span
                    key={w.id}
                    className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800"
                  >
                    Tgl {dayNum}: {w.name}
                  </span>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
            {STATUS_OPTIONS.map((opt) => (
              <span key={opt.code} className="inline-flex items-center gap-1">
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${opt.badgeCls}`}>
                  {opt.short}
                </span>
                <span>{opt.desc}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
      )}

      {/* ==================== PDF PREVIEW MODAL (Portaled to body for true viewport centering) ==================== */}
      {pdfPreview &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs sm:p-6"
            onClick={handleClosePdfPreview}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="usg-modal-in flex h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#192344] px-4 py-3 text-white">
                <div className="min-w-0">
                  <h3 className="truncate text-xs font-bold sm:text-sm">
                    Preview PDF — {pdfPreview.fileName}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Format A4 Landscape (1 Halaman) • PT Ungaran Sari Garments
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    {L('Cetak', 'Print')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      isCombined
                        ? downloadCombinedAttendancePdf(combinedData)
                        : downloadAttendancePdf(monthlyData)
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleClosePdfPreview}
                    aria-label="Tutup preview PDF"
                    className="rounded-xl p-1.5 text-slate-300 hover:bg-white/15 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 bg-slate-100">
                <iframe
                  id="usg-attendance-pdf-iframe"
                  src={`${pdfPreview.blobUrl}#view=Fit`}
                  title="Preview PDF Rekap Absensi Bulanan"
                  className="h-full w-full border-0"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
