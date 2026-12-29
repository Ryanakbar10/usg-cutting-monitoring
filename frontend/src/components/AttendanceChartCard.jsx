import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDateLang, useLanguage } from '../context/LanguageContext';

function AttendanceTooltip({ active, payload, lang, L }) {
  if (!active || !payload?.length) return null;
  const pt = payload[0]?.payload;
  if (!pt || !pt.has_data) return null;

  const b = pt.breakdown || {};
  const absenceCodes = [
    { code: 'S', label: L('Sakit', 'Sick'), cls: 'bg-amber-100 text-amber-800' },
    { code: 'CT', label: L('Cuti', 'Leave'), cls: 'bg-blue-100 text-blue-800' },
    { code: 'P', label: 'Permition', cls: 'bg-indigo-100 text-indigo-800' },
    { code: 'DR', label: L('Klinik/RS', 'Clinic/Hospital'), cls: 'bg-orange-100 text-orange-800' },
    { code: 'H2', label: L('Melahirkan', 'Maternity'), cls: 'bg-pink-100 text-pink-800' },
    { code: 'A', label: L('Alfa', 'AWOL'), cls: 'bg-rose-100 text-rose-800' },
    { code: 'SL', label: L('Sakit Lama', 'Long-Term Sick'), cls: 'bg-purple-100 text-purple-800' },
  ].filter((c) => Number(b[c.code] || 0) > 0);
  const unitLbl = L('Org', 'Pax');

  return (
    <div className="min-w-[230px] rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg dark:border-slate-700 dark:bg-[#0f172a]">
      <p className="mb-2 border-b border-slate-100 pb-1.5 font-bold text-slate-800 dark:border-slate-700 dark:text-slate-100">
        {formatDateLang(pt.date, lang)}
      </p>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Present / Total MP
          </span>
          <span className="font-bold text-emerald-600 dark:text-emerald-400">
            {pt.present} / {pt.total_mp} {unitLbl} ({pt.present_pct ?? 0}%)
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            {L('Total Absensi', 'Total Absent')}
          </span>
          <span className="font-bold text-rose-600 dark:text-rose-400">
            {pt.total_absent} {unitLbl} ({pt.total_absent_pct ?? 0}%)
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            {L('Absen − (H2 + SL)', 'Absent − (H2 + SL)')}
          </span>
          <span className="font-bold text-amber-600 dark:text-amber-400">
            {pt.controlled_absent} {unitLbl} ({pt.controlled_absent_pct ?? 0}%)
          </span>
        </div>
      </div>

      {absenceCodes.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-100 pt-2 dark:border-slate-700">
          {absenceCodes.map((c) => (
            <span
              key={c.code}
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${c.cls}`}
            >
              {c.code}: {b[c.code]}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Reusable 3-curve Attendance Chart (Dual-Axis: Left = Present/Total MP, Right = Absensi)
 * Supports both 'count' (Orang) and 'percent' (%) modes and compact TV layout.
 */
export default function AttendanceChartCard({
  analytics,
  loading = false,
  unitMode = 'count', // 'count' | 'percent'
  tvMode = false,
  heightClass = 'h-60 sm:h-72',
}) {
  const { lang, L } = useLanguage();
  const series = analytics?.series || [];
  const totalMp = Number(analytics?.total_mp || 0);
  const recordedDays = Number(analytics?.kpi?.recorded_days || 0);
  const isPct = unitMode === 'percent';

  // Compute smart right Y-axis max so absence curves look crisp & never squashed
  const maxAbsentVal = series.reduce((acc, pt) => {
    const val = isPct ? Number(pt.total_absent_pct || 0) : Number(pt.total_absent || 0);
    return Math.max(acc, val);
  }, 0);
  const rightDomainMax = isPct
    ? Math.max(10, Math.ceil(maxAbsentVal / 5) * 5 + 5)
    : Math.max(5, Math.ceil(maxAbsentVal / 2) * 2 + 2);

  const leftDomainMax = isPct ? 100 : Math.max(10, Math.ceil(totalMp * 1.1));

  if (loading) {
    return (
      <div className={`flex w-full items-center justify-center text-xs text-slate-400 ${heightClass}`}>
        {L('Memuat grafik absensi...', 'Loading attendance chart...')}
      </div>
    );
  }

  if (recordedDays === 0) {
    return (
      <div
        className={`flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 text-center ${heightClass}`}
      >
        <p className="text-xs font-bold text-slate-600">
          {L('Belum ada data absensi bulan ini', 'No attendance records this month yet')}
        </p>
        <p className="mt-1 text-[11px] text-slate-400">
          {L('Total MP aktif:', 'Active MP:')}{' '}
          <strong>
            {totalMp} {L('org', 'pax')}
          </strong>
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={`w-full ${tvMode ? 'min-h-[180px] flex-1' : heightClass}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ top: 10, right: 8, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: '#64748B' }}
              axisLine={{ stroke: '#CBD5E1' }}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={16}
              tickMargin={6}
            />
            <YAxis
              yAxisId="left"
              domain={[0, leftDomainMax]}
              tick={{ fontSize: 10, fill: '#10B981' }}
              tickFormatter={(v) => (isPct ? `${v}%` : v)}
              axisLine={false}
              tickLine={false}
              width={34}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              domain={[0, rightDomainMax]}
              tick={{ fontSize: 10, fill: '#F43F5E' }}
              tickFormatter={(v) => (isPct ? `${v}%` : v)}
              axisLine={false}
              tickLine={false}
              width={32}
            />
            <Tooltip content={<AttendanceTooltip lang={lang} L={L} />} />

            {!isPct && totalMp > 0 && (
              <ReferenceLine
                yAxisId="left"
                y={totalMp}
                stroke="#94A3B8"
                strokeDasharray="4 4"
                label={{
                  value: `Total MP: ${totalMp}`,
                  position: 'insideTopRight',
                  fill: '#64748B',
                  fontSize: 10,
                }}
              />
            )}

            <Line
              yAxisId="left"
              type="monotone"
              dataKey={isPct ? 'present_pct' : 'present'}
              name="Present / Total MP"
              stroke="#10B981"
              strokeWidth={2.6}
              connectNulls
              dot={{ r: 3, strokeWidth: 1.5, fill: '#10B981' }}
              activeDot={{ r: 5 }}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey={isPct ? 'total_absent_pct' : 'total_absent'}
              name="Total Absensi"
              stroke="#F43F5E"
              strokeWidth={2.3}
              connectNulls
              dot={{ r: 2.8, strokeWidth: 1.5, fill: '#F43F5E' }}
              activeDot={{ r: 5 }}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey={isPct ? 'controlled_absent_pct' : 'controlled_absent'}
              name="Total Absen − (H2 + SL)"
              stroke="#F59E0B"
              strokeWidth={2.3}
              strokeDasharray="5 3"
              connectNulls
              dot={{ r: 2.8, strokeWidth: 1.5, fill: '#F59E0B' }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Clear 3-Curve Legend */}
      <div
        className={`flex shrink-0 flex-wrap items-center justify-center border-t border-slate-100 ${
          tvMode ? 'mt-1.5 gap-x-3 gap-y-1 pt-2 text-[10px]' : 'mt-3 gap-x-4 gap-y-1.5 pt-3 text-xs'
        }`}
      >
        <div className="flex items-center gap-1.5 text-slate-600">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          <span>
            Present / Total MP{' '}
            <span className="text-[10px] text-slate-400">({L('Sumbu Kiri', 'Left Axis')})</span>
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-600">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
          <span>
            {L('Total Absensi', 'Total Absent')}{' '}
            <span className="text-[10px] text-slate-400">({L('Sumbu Kanan', 'Right Axis')})</span>
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-600">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          <span>
            {L('Total Absen − (H2 + SL)', 'Total Absent − (H2 + SL)')}{' '}
            <span className="text-[10px] text-slate-400">({L('Sumbu Kanan', 'Right Axis')})</span>
          </span>
        </div>
      </div>
    </div>
  );
}
