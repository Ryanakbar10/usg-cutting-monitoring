import { useEffect, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart2,
  ClipboardCheck,
  Eye,
  Flame,
  Layers,
  ListChecks,
  Scissors,
  ScrollText,
  Shirt,
  Tag,
  Truck,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../api/client';
import { formatDateLang, useLanguage } from '../context/LanguageContext';
import { formatNumberID, formatPercentID } from '../utils/formatters';
import AttendanceChartCard from './AttendanceChartCard';

export function getSectionIcon(code) {
  switch (code) {
    case 'spreading':
      return ScrollText;
    case 'cutting':
      return Scissors;
    case 'numbering':
      return Tag;
    case 'fuse':
      return Flame;
    case 'repinning':
      return Layers;
    case 'check_replace':
      return ClipboardCheck;
    case 'loading':
      return Truck;
    case 'sewing':
      return Shirt;
    default:
      return Layers;
  }
}

function formatYAxis(val) {
  if (val >= 1000) {
    const k = val / 1000;
    return `${k % 1 === 0 ? k : k.toFixed(1)}k`;
  }
  return val;
}

export default function DashboardView({
  data,
  loading,
  selectedDate,
  range,
  onRangeChange,
  onSelectSectionDetail,
  onGoToAttendance,
  tvMode = false,
}) {
  const { lang, L } = useLanguage();
  const [chartMode, setChartMode] = useState('production'); // 'production' | 'attendance'
  const [hiddenSeries, setHiddenSeries] = useState([]);
  const [attScope, setAttScope] = useState('all'); // 'all' | 'direct' | 'indirect'
  const [attUnit, setAttUnit] = useState('count'); // 'count' | 'percent'
  const [attAnalytics, setAttAnalytics] = useState(null);
  const [loadingAtt, setLoadingAtt] = useState(false);

  useEffect(() => {
    if (chartMode !== 'attendance') return;
    let cancelled = false;
    setLoadingAtt(true);
    api
      .get('/attendance/analytics', {
        params: {
          date: selectedDate || data?.date,
          scope: attScope,
        },
      })
      .then((res) => {
        if (!cancelled) setAttAnalytics(res.data);
      })
      .catch(() => {
        if (!cancelled) setAttAnalytics(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingAtt(false);
      });
    return () => {
      cancelled = true;
    };
  }, [chartMode, selectedDate, data?.date, attScope]);

  if (loading && !data) {
    return (
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="usg-shimmer h-28 rounded-2xl border border-slate-200/70 p-3.5 shadow-xs sm:h-36 sm:p-5"
          />
        ))}
      </div>
    );
  }

  const cards = data?.cards || [];
  const chartPoints = data?.chart?.points || [];
  const chartSeries = data?.chart?.series || [];
  const summary = data?.summary || [];

  return (
    <div className={tvMode ? 'flex min-h-0 flex-1 flex-col gap-3' : 'space-y-5'}>
      {/* KPI Section Cards (Responsive: 2 cols mobile/tablet, 4 cols desktop/TV) */}
      <div
        className={`grid shrink-0 grid-cols-2 ${
          tvMode ? 'gap-2.5 lg:grid-cols-4' : 'gap-2.5 sm:gap-4 xl:grid-cols-4'
        }`}
      >
        {cards.map((card, cardIdx) => {
          const Icon = getSectionIcon(card.code);
          const isPositive = card.delta_pct >= 0;

          return (
            <div
              key={card.id}
              onClick={() => onSelectSectionDetail?.(card)}
              title={L(`Klik untuk melihat detail produksi ${card.name}`, `Click to view ${card.name} production details`)}
              style={{ '--stagger': cardIdx }}
              className={`usg-card-in group relative cursor-pointer overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-slate-300/90 hover:shadow-lg ${
                tvMode ? 'p-3 pl-4' : 'p-3 pl-3.5 sm:p-4 sm:pl-5'
              }`}
            >
              {/* Subtle ambient section color glow in top-right corner */}
              <div
                className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full opacity-[0.11] blur-2xl transition-opacity duration-300 group-hover:opacity-[0.24]"
                style={{ backgroundColor: card.color }}
              />

              {/* Colored left strip */}
              <span
                className="absolute inset-y-0 left-0 w-1.5 rounded-l-2xl transition-all duration-200 group-hover:w-2"
                style={{ backgroundColor: card.color }}
              />

              {/* Top row: Icon + Name + Value */}
              <div className="relative z-10 flex items-start gap-2 sm:gap-2.5">
                <div
                  className={`flex shrink-0 items-center justify-center rounded-lg shadow-xs transition-transform duration-200 group-hover:scale-110 sm:rounded-xl ${
                    tvMode ? 'h-8 w-8' : 'h-8 w-8 sm:h-10 sm:w-10'
                  }`}
                  style={{
                    backgroundColor: `${card.color}18`,
                    color: card.color,
                  }}
                >
                  <Icon className={tvMode ? 'h-4 w-4' : 'h-4 w-4 sm:h-5 sm:w-5'} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <p className="truncate text-xs font-bold text-slate-700 sm:text-[13px]">
                      {card.name}
                    </p>
                    <span className="hidden shrink-0 items-center gap-0.5 rounded-full bg-slate-100/90 px-2 py-0.5 text-[10px] font-semibold text-slate-500 transition group-hover:bg-blue-50 group-hover:text-blue-700 sm:inline-flex">
                      <Eye className="h-2.5 w-2.5" />
                      Detail
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1 sm:gap-1.5">
                    <span
                      className={`font-extrabold tracking-tight tabular-nums text-slate-900 ${
                        tvMode ? 'text-xl xl:text-2xl' : 'text-lg sm:text-2xl'
                      }`}
                    >
                      {formatNumberID(card.actual)}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 sm:text-xs">
                      {card.unit}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom row: Delta from Target + Mini Sparkline */}
              <div
                className={`relative z-10 flex items-end justify-between gap-2 ${
                  tvMode ? 'mt-1.5' : 'mt-2 sm:mt-3'
                }`}
              >
                {card.target > 0 ? (
                  <div
                    className={`inline-flex max-w-full items-center gap-0.5 rounded-lg px-1.5 py-0.5 font-bold sm:px-2 ${
                      tvMode ? 'text-[10px]' : 'text-[10px] sm:text-[11px]'
                    } ${
                      isPositive
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-600'
                    }`}
                  >
                    {isPositive ? (
                      <ArrowUpRight className="h-3 w-3 shrink-0" />
                    ) : (
                      <ArrowDownRight className="h-3 w-3 shrink-0" />
                    )}
                    <span className="truncate">
                      {formatPercentID(card.delta_pct, true)}
                      <span className="hidden sm:inline"> {L('dari target', 'vs target')}</span>
                    </span>
                  </div>
                ) : (
                  <span
                    className={`truncate font-medium text-slate-400 ${
                      tvMode ? 'text-[11px]' : 'text-[11px] sm:text-xs'
                    }`}
                  >
                    {card.actual > 0
                      ? L('Target belum diatur', 'Target not set')
                      : L('Belum ada data', 'No data yet')}
                  </span>
                )}

                <div
                  className={`shrink-0 ${
                    tvMode ? 'block h-7 w-20' : 'hidden h-10 w-20 sm:block sm:w-24'
                  }`}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={card.sparkline || []}
                      margin={{ top: 2, right: 0, bottom: 0, left: 0 }}
                    >
                      <defs>
                        <linearGradient id={`grad-${card.code}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={card.color} stopOpacity={0.38} />
                          <stop offset="95%" stopColor={card.color} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <Area
                        type="monotone"
                        dataKey="value"
                        stroke={card.color}
                        strokeWidth={2.2}
                        fill={`url(#grad-${card.code})`}
                        isAnimationActive={true}
                        animationDuration={650}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Grid: Line Chart (7 cols) + Summary Table (5 cols) */}
      <div
        className={`grid grid-cols-1 ${
          tvMode
            ? 'min-h-0 flex-1 gap-3 lg:grid-cols-12'
            : 'gap-4 sm:gap-5 xl:grid-cols-12'
        }`}
      >
        {/* Left: Grafik Perkembangan Produksi / Grafik Absensi (Switcher Opsi 1) */}
        <div
          className={`rounded-2xl border border-slate-200/70 bg-white shadow-xs ${
            tvMode
              ? 'flex min-h-0 flex-col p-3.5 lg:col-span-7'
              : 'p-4 sm:p-5 xl:col-span-7'
          }`}
        >
          <div className={`flex shrink-0 flex-wrap items-center justify-between gap-2 ${tvMode ? 'mb-2' : 'mb-4'}`}>
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Produksi | Absensi Switcher */}
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setChartMode('production')}
                  className={`inline-flex items-center gap-1.5 rounded-lg font-bold transition ${
                    tvMode ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
                  } ${
                    chartMode === 'production'
                      ? 'bg-[#192344] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BarChart2 className="h-3.5 w-3.5" />
                  {L('Produksi', 'Production')}
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('attendance')}
                  className={`inline-flex items-center gap-1.5 rounded-lg font-bold transition ${
                    tvMode ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
                  } ${
                    chartMode === 'attendance'
                      ? 'bg-[#192344] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  {L('Absensi', 'Attendance')}
                </button>
              </div>

              {!tvMode && (
                <h3 className="hidden text-sm font-bold text-slate-800 sm:block">
                  {chartMode === 'production'
                    ? L('Perkembangan Produksi', 'Production Trend')
                    : L('Grafik Absensi', 'Attendance Chart')}
                </h3>
              )}
            </div>

            {chartMode === 'production' ? (
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
                {[
                  { key: 'today', label: L('Hari Ini', 'Today') },
                  { key: '7d', label: L('7 Hari', '7 Days') },
                  { key: '30d', label: L('30 Hari', '30 Days') },
                ].map((btn) => (
                  <button
                    key={btn.key}
                    type="button"
                    onClick={() => onRangeChange(btn.key)}
                    className={`rounded-lg font-semibold transition ${
                      tvMode ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-[11px]'
                    } ${
                      range === btn.key
                        ? 'bg-[#2F5BE0] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
                  {[
                    { key: 'all', label: L('Semua', 'All') },
                    { key: 'direct', label: 'Direct' },
                    { key: 'indirect', label: 'Indirect' },
                  ].map((sc) => (
                    <button
                      key={sc.key}
                      type="button"
                      onClick={() => setAttScope(sc.key)}
                      className={`rounded-lg font-semibold transition ${
                        tvMode ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-[11px]'
                      } ${
                        attScope === sc.key
                          ? 'bg-[#2F5BE0] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
                  {[
                    { key: 'count', label: L('Org', 'Pax') },
                    { key: 'percent', label: '%' },
                  ].map((u) => (
                    <button
                      key={u.key}
                      type="button"
                      onClick={() => setAttUnit(u.key)}
                      className={`rounded-lg font-bold transition ${
                        tvMode ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-[11px]'
                      } ${
                        attUnit === u.key
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {u.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {chartMode === 'production' ? (
            <>
              <div className={`w-full ${tvMode ? 'min-h-[180px] flex-1' : 'h-60 sm:h-72'}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartPoints} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: '#64748B' }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                      interval="preserveStartEnd"
                      minTickGap={22}
                      tickMargin={6}
                    />
                    <YAxis
                      tickFormatter={formatYAxis}
                      tick={{ fontSize: 10, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      width={36}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                        fontSize: '12px',
                      }}
                      formatter={(value, name) => {
                        const sec = chartSeries.find((s) => s.name === name);
                        return [`${formatNumberID(value)} ${sec?.unit || 'Pcs'}`, name];
                      }}
                    />
                    {chartSeries
                      .filter((serie) => !hiddenSeries.includes(serie.code))
                      .map((serie) => (
                        <Line
                          key={serie.code}
                          type="monotone"
                          dataKey={serie.code}
                          name={serie.name}
                          stroke={serie.color}
                          strokeWidth={2.2}
                          dot={chartPoints.length <= 1 ? { r: 3.5, strokeWidth: 1.5, fill: serie.color } : false}
                          activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff', fill: serie.color }}
                        />
                      ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* Interactive Clickable Legend */}
              <div
                className={`flex shrink-0 flex-wrap items-center justify-center border-t border-slate-100 ${
                  tvMode ? 'mt-1.5 gap-x-2.5 gap-y-1 pt-2' : 'mt-3 gap-x-3 gap-y-1.5 pt-3'
                }`}
              >
                {chartSeries.map((serie) => {
                  const isHidden = hiddenSeries.includes(serie.code);
                  return (
                    <button
                      key={serie.code}
                      type="button"
                      onClick={() =>
                        setHiddenSeries((prev) =>
                          prev.includes(serie.code)
                            ? prev.filter((c) => c !== serie.code)
                            : [...prev, serie.code]
                        )
                      }
                      title={L('Klik untuk tampilkan / sembunyikan garis', 'Click to toggle line')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-1.5 py-0.5 transition hover:bg-slate-100 ${
                        tvMode ? 'text-[11px]' : 'text-xs'
                      } ${isHidden ? 'text-slate-400 line-through opacity-50' : 'text-slate-600'}`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: serie.color }}
                      />
                      <span>{serie.name}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <AttendanceChartCard
              analytics={attAnalytics}
              loading={loadingAtt}
              unitMode={attUnit}
              tvMode={tvMode}
              heightClass="h-60 sm:h-72"
            />
          )}
        </div>

        {/* Right: Ringkasan Produksi / Ringkasan Kehadiran */}
        <div
          className={`rounded-2xl border border-slate-200/70 bg-white shadow-xs ${
            tvMode
              ? 'flex min-h-0 flex-col p-3.5 lg:col-span-5'
              : 'p-4 sm:p-5 xl:col-span-5'
          }`}
        >
          <div className={`flex shrink-0 items-center justify-between gap-2 ${tvMode ? 'mb-2' : 'mb-4'}`}>
            <div className="flex items-center gap-2">
              {chartMode === 'production' ? (
                <ListChecks className={tvMode ? 'h-4 w-4 text-[#1E3A8A]' : 'h-5 w-5 text-[#1E3A8A]'} />
              ) : (
                <Users className={tvMode ? 'h-4 w-4 text-emerald-600' : 'h-5 w-5 text-emerald-600'} />
              )}
              <h3 className={`font-bold text-slate-900 ${tvMode ? 'text-sm' : 'text-base'}`}>
                {chartMode === 'production'
                  ? L('Ringkasan Produksi', 'Production Summary')
                  : L('Ringkasan Kehadiran', 'Attendance Summary')}
              </h3>
            </div>

            {chartMode === 'attendance' && !tvMode && onGoToAttendance && (
              <button
                type="button"
                onClick={onGoToAttendance}
                className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100"
              >
                {L('Buka Absensi →', 'Open Attendance →')}
              </button>
            )}
          </div>

          <div
            className={
              tvMode
                ? 'min-h-0 flex-1 overflow-y-auto'
                : '-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0'
            }
          >
            {chartMode === 'production' ? (
              <table className={`w-full text-left ${tvMode ? 'text-[11px]' : 'min-w-[330px] text-xs'}`}>
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-400">
                    <th className={tvMode ? 'pb-1.5' : 'pb-2.5'}>{L('Proses', 'Process')}</th>
                    <th className={`${tvMode ? 'pb-1.5' : 'pb-2.5'} text-right`}>
                      {L('Jumlah Aktual', 'Actual Qty')}
                    </th>
                    <th className={`${tvMode ? 'pb-1.5' : 'pb-2.5'} text-right`}>Target</th>
                    <th className={`${tvMode ? 'pb-1.5' : 'pb-2.5'} pl-2 text-right`}>
                      {L('Pencapaian', 'Achievement')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/80">
                  {summary.map((row) => {
                    const Icon = getSectionIcon(row.code);
                    const barWidth = Math.min(100, Math.max(0, row.achievement_pct));
                    const rowPad = tvMode ? 'py-1.5' : 'py-2.5';
                    return (
                      <tr key={row.section_id} className="hover:bg-slate-50/80">
                        <td className={`${rowPad} pr-2`}>
                          <div className="flex items-center gap-2">
                            <span
                              className={`flex shrink-0 items-center justify-center rounded-md ${
                                tvMode ? 'h-5 w-5' : 'h-6 w-6'
                              }`}
                              style={{
                                backgroundColor: `${row.color}1A`,
                                color: row.color,
                              }}
                            >
                              <Icon className={tvMode ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
                            </span>
                            <span className="truncate font-medium text-slate-700">{row.name}</span>
                          </div>
                        </td>
                        <td className={`${rowPad} text-right font-semibold whitespace-nowrap text-slate-900`}>
                          {formatNumberID(row.actual)} {row.unit}
                        </td>
                        <td className={`${rowPad} text-right whitespace-nowrap text-slate-500`}>
                          {row.target > 0 ? `${formatNumberID(row.target)} ${row.unit}` : '-'}
                        </td>
                        <td className={`${rowPad} pl-2`}>
                          <div className="flex items-center justify-end gap-1.5">
                            <div
                              className={`overflow-hidden rounded-full bg-slate-100 ${
                                tvMode ? 'h-1.5 w-12 xl:w-14' : 'h-2 w-16'
                              }`}
                            >
                              <div
                                className="h-full rounded-full transition-all duration-500 ease-out"
                                style={{
                                  width: `${barWidth}%`,
                                  backgroundColor: row.color,
                                }}
                              />
                            </div>
                            <span className="w-10 text-right font-bold text-slate-700">
                              {formatPercentID(row.achievement_pct)}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div>
                <p className="mb-2 text-[11px] text-slate-500">
                  <strong>{formatDateLang(selectedDate || data?.date, lang)}</strong>
                </p>
                <table className={`w-full text-left ${tvMode ? 'text-[11px]' : 'min-w-[320px] text-xs'}`}>
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-400">
                      <th className={tvMode ? 'pb-1.5' : 'pb-2'}>{L('Tim / Section', 'Team / Section')}</th>
                      <th className={`${tvMode ? 'pb-1.5' : 'pb-2'} text-right`}>
                        {L('Hadir / MP', 'Present / MP')}
                      </th>
                      <th className={`${tvMode ? 'pb-1.5' : 'pb-2'} text-right`}>
                        {L('Absen', 'Absent')}
                      </th>
                      <th className={`${tvMode ? 'pb-1.5' : 'pb-2'} pl-2 text-right`}>
                        {L('% Hadir', '% Present')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100/80">
                    {(attAnalytics?.section_summary || []).map((row) => {
                      const pct = row.has_today_data ? row.present_pct_today : 0;
                      const barWidth = Math.min(100, Math.max(0, pct));
                      const rowPad = tvMode ? 'py-1.5' : 'py-2';
                      return (
                        <tr key={row.section_id} className="hover:bg-slate-50/80">
                          <td className={`${rowPad} pr-2`}>
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: row.color }}
                              />
                              <span className="truncate font-semibold text-slate-700">{row.name}</span>
                              {row.code === 'fuse' && (
                                <span className="rounded bg-orange-50 px-1 py-0.5 text-[9px] font-bold text-orange-700">
                                  + Loading
                                </span>
                              )}
                              {row.staff_group === 'indirect' && row.name !== 'Indirect Staff' && (
                                <span className="rounded bg-indigo-50 px-1 py-0.5 text-[9px] font-bold text-indigo-700">
                                  Indirect
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={`${rowPad} text-right font-semibold whitespace-nowrap text-slate-900`}>
                            {row.has_today_data ? `${row.present_today} / ${row.total_mp}` : `- / ${row.total_mp}`}
                          </td>
                          <td className={`${rowPad} text-right whitespace-nowrap`}>
                            {row.has_today_data ? (
                              <span className={row.absent_today > 0 ? 'font-bold text-rose-600' : 'text-slate-400'}>
                                {row.absent_today}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className={`${rowPad} pl-2`}>
                            <div className="flex items-center justify-end gap-1.5">
                              <div
                                className={`overflow-hidden rounded-full bg-slate-100 ${
                                  tvMode ? 'h-1.5 w-12' : 'h-2 w-14'
                                }`}
                              >
                                <div
                                  className="h-full rounded-full bg-emerald-500 transition-all"
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>
                              <span className="w-10 text-right font-bold text-slate-700">
                                {row.has_today_data ? formatPercentID(pct) : '-'}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
