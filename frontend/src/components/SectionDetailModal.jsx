import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  Layers,
  Lock,
  Pencil,
  Search,
  Target,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDateLang, useLanguage } from '../context/LanguageContext';
import { formatNumberID, formatPercentID } from '../utils/formatters';
import { getSectionIcon } from './DashboardView';
import EditProductionLogModal from './EditProductionLogModal';

export default function SectionDetailModal({
  sectionCard,
  selectedDate,
  range,
  onClose,
  onGoToUpload,
  onGoToReports,
  onDataMutated,
}) {
  const { user, canManageSection } = useAuth();
  const { lang, L } = useLanguage();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pendingStatusFilter, setPendingStatusFilter] = useState('all'); // 'all' | 'belum' | 'running' | 'done'
  const [onlyTodayPlan, setOnlyTodayPlan] = useState(false);
  const [pendingInfo, setPendingInfo] = useState(null);
  const [loadingPending, setLoadingPending] = useState(false);
  const [pendingSearch, setPendingSearch] = useState('');
  const [search, setSearch] = useState('');
  const [editingLog, setEditingLog] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Reset filters whenever modal opens on a new date or section
  useEffect(() => {
    if (!sectionCard) return;
    setPendingStatusFilter('all');
    setOnlyTodayPlan(false);
    setPendingSearch('');
    setSearch('');
  }, [sectionCard, selectedDate]);

  useEffect(() => {
    if (!sectionCard) return;
    setLoading(true);
    setLoadingPending(true);

    api
      .get('/production-logs', {
        params: {
          section_id: sectionCard.id,
          date: selectedDate,
          per_page: 100,
        },
      })
      .then((res) => {
        setLogs(res.data.data || []);
      })
      .catch(() => {
        setLogs([]);
      })
      .finally(() => {
        setLoading(false);
      });

    api
      .get(`/sections/${sectionCard.id}/pending-styles`, {
        params: { date: selectedDate },
      })
      .then((res) => {
        setPendingInfo(res.data || null);
      })
      .catch(() => {
        setPendingInfo(null);
      })
      .finally(() => {
        setLoadingPending(false);
      });
  }, [sectionCard, selectedDate, refreshTick]);

  // Close on Escape key
  useEffect(() => {
    if (!sectionCard) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sectionCard, onClose]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (item) =>
        (item.po_number || '').toLowerCase().includes(q) ||
        (item.style || '').toLowerCase().includes(q) ||
        (item.lot_number || '').toLowerCase().includes(q) ||
        (item.panel_name || '').toLowerCase().includes(q) ||
        (item.defect_note || '').toLowerCase().includes(q) ||
        (item.sewing_line || '').toLowerCase().includes(q)
    );
  }, [logs, search]);

  // Group quick LOT summary chips
  const lotSummary = useMemo(() => {
    const map = new Map();
    logs.forEach((item) => {
      const lot = item.lot_number || 'Tanpa LOT';
      const cur = map.get(lot) || { lot, qty: 0, defect: 0, rows: 0 };
      cur.qty += Number(item.qty_actual || 0);
      cur.defect += Number(item.qty_defect || 0);
      cur.rows += 1;
      map.set(lot, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
  }, [logs]);

  // Special process repair status counts
  const repairStats = useMemo(() => {
    let pending = 0;
    let repaired = 0;
    let rejected = 0;
    logs.forEach((item) => {
      if (item.repair_status === 'pending') pending += Number(item.qty_defect || 1);
      if (item.repair_status === 'repaired') repaired += Number(item.qty_defect || 1);
      if (item.repair_status === 'rejected') rejected += Number(item.qty_defect || 1);
    });
    return { pending, repaired, rejected };
  }, [logs]);

  const todayOnlyCount = useMemo(
    () => (pendingInfo?.styles || []).filter((item) => !item.is_carry_over).length,
    [pendingInfo]
  );

  const filteredPlanStyles = useMemo(() => {
    let list = pendingInfo?.styles || [];
    if (onlyTodayPlan) {
      list = list.filter((item) => !item.is_carry_over);
    }
    if (pendingStatusFilter !== 'all') {
      list = list.filter((item) => item.work_status === pendingStatusFilter);
    }
    const q = pendingSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        (item.style || '').toLowerCase().includes(q) ||
        (item.line || '').toLowerCase().includes(q) ||
        (item.buyer || '').toLowerCase().includes(q) ||
        (item.color || '').toLowerCase().includes(q) ||
        (item.po_number || '').toLowerCase().includes(q)
    );
  }, [pendingInfo, onlyTodayPlan, pendingStatusFilter, pendingSearch]);

  if (!sectionCard) return null;

  const Icon = getSectionIcon(sectionCard.code);
  const isPositive = sectionCard.delta_pct >= 0;
  const barWidth = Math.min(100, Math.max(0, sectionCard.achievement_pct || 0));
  const canEdit = canManageSection(sectionCard.id);
  const isSpecial = sectionCard.code === 'check_replace';
  const isSpreading = sectionCard.code === 'spreading';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-2 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        {/* Top Colored Banner Header */}
        <div
          className="relative flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6"
          style={{ borderTop: `5px solid ${sectionCard.color}` }}
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: `${sectionCard.color}1A`,
                color: sectionCard.color,
              }}
            >
              <Icon className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                  {L('Detail Section:', 'Section Details:')} {sectionCard.name}
                </h2>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: `${sectionCard.color}1A`,
                    color: sectionCard.color,
                  }}
                >
                  {L('Satuan:', 'Unit:')} {sectionCard.unit}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {sectionCard.subtitle} • <strong>{formatDateLang(selectedDate, lang)}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail section"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                {L('Hasil Aktual', 'Actual Output')}
              </p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">
                {formatNumberID(sectionCard.actual)}{' '}
                <span className="text-xs font-semibold text-slate-500">{sectionCard.unit}</span>
              </p>
              <p
                className={`mt-1 inline-flex items-center gap-0.5 text-[11px] font-semibold ${
                  isPositive ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {isPositive ? (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5" />
                )}
                {formatPercentID(sectionCard.delta_pct, true)} {L('dari target', 'vs target')}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>{L('Target Harian', 'Daily Target')}</span>
                <Target className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <p className="mt-1 text-xl font-extrabold text-slate-900">
                {formatNumberID(sectionCard.target)}{' '}
                <span className="text-xs font-semibold text-slate-500">{sectionCard.unit}</span>
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {L('Selisih:', 'Variance:')}{' '}
                <strong className={isPositive ? 'text-emerald-700' : 'text-rose-600'}>
                  {sectionCard.actual - sectionCard.target >= 0 ? '+' : ''}
                  {formatNumberID(sectionCard.actual - sectionCard.target)} {sectionCard.unit}
                </strong>
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                {L('Pencapaian', 'Achievement')}
              </p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">
                {formatPercentID(sectionCard.achievement_pct)}
              </p>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${barWidth}%`, backgroundColor: sectionCard.color }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Total Defect / Reject</span>
                <AlertTriangle
                  className={`h-3.5 w-3.5 ${
                    sectionCard.defect_total > 0 ? 'text-rose-500' : 'text-slate-300'
                  }`}
                />
              </div>
              <p
                className={`mt-1 text-xl font-extrabold ${
                  sectionCard.defect_total > 0 ? 'text-rose-600' : 'text-slate-900'
                }`}
              >
                {formatNumberID(sectionCard.defect_total)}{' '}
                <span className="text-xs font-semibold text-slate-500">Pcs</span>
              </p>
              {isSpecial ? (
                <p className="mt-1 text-[11px] text-slate-500">
                  Repaired: <strong className="text-emerald-700">{repairStats.repaired}</strong> •
                  Pending: <strong className="text-amber-700">{repairStats.pending}</strong>
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-500">
                  Total entri: <strong>{logs.length}</strong> log
                </p>
              )}
            </div>
          </div>

          {/* Section Output Trend Chart + LOT Breakdown */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 lg:col-span-7">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Clock className="h-4 w-4 text-slate-400" />
                  Tren Output {sectionCard.name} (
                  {range === 'today' ? 'Per Slot Jam Hari Ini' : range === '7d' ? '7 Hari' : '30 Hari'})
                </h3>
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={sectionCard.sparkline || []}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id={`detail-grad-${sectionCard.code}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={sectionCard.color} stopOpacity={0.32} />
                        <stop offset="95%" stopColor={sectionCard.color} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      width={42}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                      formatter={(val) => [`${formatNumberID(val)} ${sectionCard.unit}`, sectionCard.name]}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke={sectionCard.color}
                      strokeWidth={2.4}
                      fill={`url(#detail-grad-${sectionCard.code})`}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-4 lg:col-span-5">
              <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Layers className="h-4 w-4 text-slate-400" />
                Ringkasan per No. LOT ({lotSummary.length} LOT)
              </h3>
              {lotSummary.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  Belum ada catatan No. LOT pada tanggal ini.
                </p>
              ) : (
                <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                  {lotSummary.map((item) => (
                    <div
                      key={item.lot}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-slate-800">{item.lot}</span>
                        <span className="ml-2 text-[11px] text-slate-400">
                          ({item.rows} input)
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-slate-900">
                          {formatNumberID(item.qty)} {sectionCard.unit}
                        </span>
                        {item.defect > 0 && (
                          <span className="ml-2 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">
                            Defect {formatNumberID(item.defect)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Status Plan Cut Harian (Belum Dikerjakan / Running / Selesai) — mengikuti tanggal Dashboard */}
          <div className="overflow-hidden rounded-xl border border-amber-200/80 bg-white">
            <div className="space-y-2.5 border-b border-slate-100 bg-amber-50/50 p-3.5">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <ClipboardList className="h-4 w-4 text-amber-600" />
                      Status Plan Hari Ini — {sectionCard.name}
                    </h3>
                    {pendingInfo && pendingInfo.total_plan_styles > 0 && (
                      <>
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          Belum: {pendingInfo.pending_count}
                        </span>
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                          Running: {pendingInfo.running_count}
                        </span>
                        {pendingInfo.done_count > 0 && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            Selesai: {pendingInfo.done_count}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <strong className="text-slate-800 dark:text-slate-100">
                      {formatDateLang(selectedDate, lang)}
                    </strong>
                    {pendingInfo?.carry_over_count > 0
                      ? ` • +${pendingInfo.carry_over_count} ${L('lanjutan', 'carry-over')}`
                      : ''}
                  </p>
                </div>

                {(pendingInfo?.styles?.length || 0) > 3 && (
                  <div className="relative w-full sm:w-52">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={pendingSearch}
                      onChange={(e) => setPendingSearch(e.target.value)}
                      placeholder="Cari style / line..."
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white pr-2.5 pl-8 text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                )}
              </div>

              {pendingInfo && pendingInfo.total_plan_styles > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'all', label: `Semua (${pendingInfo.total_plan_styles})` },
                      { id: 'belum', label: `Belum (${pendingInfo.pending_count})` },
                      { id: 'running', label: `Running (${pendingInfo.running_count})` },
                      ...(pendingInfo.done_count > 0
                        ? [{ id: 'done', label: `Selesai (${pendingInfo.done_count})` }]
                        : []),
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setPendingStatusFilter(f.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                          pendingStatusFilter === f.id
                            ? 'bg-[#2F5BE0] text-white'
                            : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setOnlyTodayPlan((v) => !v)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      onlyTodayPlan
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-white text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50'
                    }`}
                  >
                    Hari Ini ({todayOnlyCount})
                  </button>
                </div>
              )}
            </div>

            {loadingPending ? (
              <p className="px-4 py-6 text-center text-xs text-slate-400 dark:text-slate-300">
                Memeriksa daftar Plan Hari Ini...
              </p>
            ) : !pendingInfo || pendingInfo.total_plan_styles === 0 ? (
              <p className="px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-300">
                {sectionCard.code === 'fuse' || sectionCard.code === 'repinning'
                  ? L(
                      `Tidak ada style Plan Hari Ini yang membutuhkan proses ${sectionCard.name} pada ${formatDateLang(selectedDate, lang)}.`,
                      `No planned styles require ${sectionCard.name} on ${formatDateLang(selectedDate, lang)}.`
                    )
                  : L(
                      `Belum ada Plan Cut (Plan Hari Ini) pada tanggal ${formatDateLang(selectedDate, lang)}.`,
                      `No Plan Cut scheduled for ${formatDateLang(selectedDate, lang)}.`
                    )}
              </p>
            ) : filteredPlanStyles.length === 0 ? (
              <div className="flex items-center justify-center gap-2 px-4 py-5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {pendingSearch
                    ? L('Tidak ada style yang cocok dengan pencarian.', 'No matching styles found.')
                    : onlyTodayPlan
                      ? L(
                          `Belum ada Plan Cut khusus tanggal ${formatDateLang(selectedDate, lang)} (klik "Hari Ini" lagi untuk melihat lanjutan dari hari sebelumnya).`,
                          `No Plan Cut specifically for ${formatDateLang(selectedDate, lang)}.`
                        )
                      : pendingStatusFilter === 'belum'
                        ? L(
                            `Semua style Plan Hari Ini sudah mulai dikerjakan di ${sectionCard.name}!`,
                            `All planned styles have started in ${sectionCard.name}!`
                          )
                        : L('Tidak ada style pada filter status ini.', 'No styles in this status filter.')}
                </span>
              </div>
            ) : (
              <div className="max-h-60 overflow-x-auto overflow-y-auto">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <tr>
                      <th className="px-3.5 py-2">Line</th>
                      <th className="px-3.5 py-2">Style &amp; Color</th>
                      <th className="px-3.5 py-2 text-right">Plan Hari Ini</th>
                      <th className="px-3.5 py-2 text-right">Aktual ({sectionCard.name})</th>
                      <th className="px-3.5 py-2 text-right">Sisa BLC</th>
                      <th className="px-3.5 py-2 text-center">Status</th>
                      {canEdit && <th className="px-3.5 py-2 text-center">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPlanStyles.map((item) => {
                      const statusCfg =
                        item.work_status === 'done'
                          ? { label: 'Selesai', cls: 'bg-emerald-100 text-emerald-800' }
                          : item.work_status === 'running'
                            ? { label: 'Running', cls: 'bg-blue-100 text-blue-700' }
                            : { label: 'Belum Dikerjakan', cls: 'bg-rose-50 text-rose-700' };

                      return (
                        <tr
                          key={item.id}
                          className={
                            item.work_status === 'running'
                              ? 'bg-blue-50/35 hover:bg-blue-50/60'
                              : item.work_status === 'done'
                                ? 'bg-emerald-50/30 hover:bg-emerald-50/50'
                                : 'hover:bg-slate-50/70'
                          }
                        >
                          <td className="px-3.5 py-2 whitespace-nowrap">
                            <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                              {item.line}
                            </span>
                          </td>
                          <td className="px-3.5 py-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-800">{item.style}</span>
                              {item.is_carry_over && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                                  Lanjutan {item.plan_date}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {item.color !== '-' ? item.color : ''}
                              {item.buyer && item.buyer !== '-' ? ` • ${item.buyer}` : ''}
                              {item.delivery_date ? ` • Dely ${item.delivery_date}` : ''}
                            </div>
                          </td>
                          <td className="px-3.5 py-2 text-right whitespace-nowrap">
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                              {formatNumberID(item.plan_qty_pcs)} Pcs
                            </span>
                          </td>
                          <td className="px-3.5 py-2 text-right font-bold whitespace-nowrap text-slate-800">
                            {item.actual_in_section > 0 ? (
                              <span className="text-blue-700">
                                {formatNumberID(item.actual_in_section)} {sectionCard.unit}
                              </span>
                            ) : (
                              <span className="font-normal text-slate-400">0 {sectionCard.unit}</span>
                            )}
                          </td>
                          <td className="px-3.5 py-2 text-right font-semibold whitespace-nowrap text-amber-700">
                            {item.blc_to_cut_pcs > 0
                              ? `${formatNumberID(item.blc_to_cut_pcs)} Pcs`
                              : '0 Pcs'}
                          </td>
                          <td className="px-3.5 py-2 text-center whitespace-nowrap">
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${statusCfg.cls}`}>
                              {statusCfg.label}
                            </span>
                          </td>
                          {canEdit && (
                            <td className="px-3.5 py-2 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => onGoToUpload?.(sectionCard.id, item)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#2F5BE0] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-blue-700"
                              >
                                Input
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Detailed Production Logs Table for this Section */}
          <div className="rounded-xl border border-slate-200/80 bg-white">
            <div className="flex flex-col gap-2.5 border-b border-slate-100 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-xs font-bold text-slate-800">
                Rincian Output {sectionCard.name} ({filteredLogs.length} baris)
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari PO, Style, No. LOT, Panel..."
                  className="w-full rounded-lg border border-slate-200 py-1.5 pr-3 pl-8 text-xs outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[660px] text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="px-3.5 py-2.5">Jam</th>
                    <th className="px-3.5 py-2.5">PO / Style</th>
                    <th className="px-3.5 py-2.5">No. LOT</th>
                    <th className="px-3.5 py-2.5">
                      {isSpreading ? 'Size & Rasio' : 'Panel & Size'}
                    </th>
                    <th className="px-3.5 py-2.5 text-right">Aktual</th>
                    <th className="px-3.5 py-2.5 text-right">
                      {isSpreading ? 'Layer' : 'Defect'}
                    </th>
                    <th className="px-3.5 py-2.5">Status / Catatan</th>
                    <th className="px-3.5 py-2.5">Petugas</th>
                    {canEdit && <th className="px-3.5 py-2.5 text-center">Edit</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={canEdit ? 9 : 8} className="px-4 py-8 text-center text-slate-400">
                        Memuat rincian section {sectionCard.name}...
                      </td>
                    </tr>
                  ) : filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={canEdit ? 9 : 8} className="px-4 py-8 text-center text-slate-400">
                        {L(
                          `Belum ada data output ${sectionCard.name} pada ${formatDateLang(selectedDate, lang)}.`,
                          `No ${sectionCard.name} output recorded for ${formatDateLang(selectedDate, lang)}.`
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="px-3.5 py-2.5 font-semibold whitespace-nowrap text-slate-700">
                          {String(row.recorded_time || '').slice(0, 5)}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-slate-800">{row.po_number || '-'}</div>
                          <div className="text-[11px] text-slate-400">{row.style || '-'}</div>
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {row.lot_number || '-'}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5">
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
                                {row.sewing_line ? ` • ${row.sewing_line}` : ''}
                              </div>
                            </>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-bold whitespace-nowrap text-slate-900">
                          <div>
                            {formatNumberID(row.qty_actual)} {sectionCard.unit}
                          </div>
                          {row.qty_pcs > 0 && (
                            <div className="text-[11px] font-semibold text-blue-700">
                              {formatNumberID(row.qty_pcs)} Pcs
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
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
                        <td className="max-w-44 px-3.5 py-2.5">
                          {row.return_source && (
                            <span className="mr-1 inline-block rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                              Dari {row.return_source}
                            </span>
                          )}
                          {row.repair_status && (
                            <span
                              className={`mr-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                row.repair_status === 'repaired'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : row.repair_status === 'pending'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {row.repair_status}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500">{row.defect_note || '-'}</span>
                        </td>
                        <td className="px-3.5 py-2.5 text-[11px] whitespace-nowrap text-slate-600">
                          {row.user?.name || '-'}
                        </td>
                        {canEdit && (
                          <td className="px-3.5 py-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => setEditingLog(row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/80 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <button
            type="button"
            onClick={() => onGoToReports?.(sectionCard.id)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Buka di Halaman Laporan
          </button>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {canEdit ? (
              <button
                type="button"
                onClick={() => onGoToUpload?.(sectionCard.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2F5BE0] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                Input / Upload Data {sectionCard.name}
              </button>
            ) : !user ? (
              <button
                type="button"
                onClick={() => onGoToUpload?.(sectionCard.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <Lock className="h-3.5 w-3.5" />
                Login Petugas untuk Update Data
              </button>
            ) : (
              <span className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 text-[11px] font-medium text-slate-500">
                <Lock className="h-3.5 w-3.5" />
                Hanya Petugas Input Cutting yang dapat mengedit
              </span>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>

      <EditProductionLogModal
        log={editingLog}
        onClose={() => setEditingLog(null)}
        onSaved={() => {
          setRefreshTick((n) => n + 1);
          onDataMutated?.();
        }}
      />
    </div>
  );
}
