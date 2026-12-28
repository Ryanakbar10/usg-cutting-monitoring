import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import api from '../api/client';
import { useConfirm } from '../context/ConfirmContext';
import { formatDateLang, formatMonthLang, useLanguage } from '../context/LanguageContext';
import { getTodayISO } from '../utils/formatters';

function shiftMonthISO(monthISO, delta) {
  const [y, m] = String(monthISO || getTodayISO().slice(0, 7)).split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function HolidayCalendarPanel() {
  const { lang, L } = useLanguage();
  const { confirm } = useConfirm();
  const todayISO = getTodayISO();

  const [viewMonth, setViewMonth] = useState(todayISO.slice(0, 7)); // YYYY-MM
  const viewYear = Number(viewMonth.split('-')[0]);
  const viewMonthNum = Number(viewMonth.split('-')[1]);

  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState('company'); // 'national' | 'company'
  const [listScope, setListScope] = useState('month'); // 'month' | 'year'

  const fetchHolidays = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/holidays', { params: { year: viewYear } });
      setHolidays(res.data.holidays || []);
    } catch {
      setHolidays([]);
    } finally {
      setLoading(false);
    }
  }, [viewYear]);

  useEffect(() => {
    fetchHolidays();
  }, [fetchHolidays]);

  const holidayMap = useMemo(() => {
    const map = {};
    holidays.forEach((h) => {
      const key = String(h.holiday_date || '').slice(0, 10);
      if (key) map[key] = h;
    });
    return map;
  }, [holidays]);

  const selectedIsSunday = useMemo(() => {
    if (!selectedDate) return false;
    const [y, m, d] = selectedDate.split('-').map(Number);
    if (!y || !m || !d) return false;
    return new Date(y, m - 1, d).getDay() === 0;
  }, [selectedDate]);

  // Populate editor form whenever selectedDate or holidayMap changes
  useEffect(() => {
    const existing = holidayMap[selectedDate];
    if (existing) {
      setFormName(existing.name || '');
      setFormType(
        existing.type === 'workday'
          ? 'workday'
          : existing.type === 'company'
            ? 'company'
            : 'national'
      );
    } else {
      setFormName(selectedIsSunday ? 'Lembur / Hari Kerja Pengganti' : '');
      setFormType(selectedIsSunday ? 'workday' : 'company');
    }
  }, [selectedDate, holidayMap, selectedIsSunday]);

  const selectedHoliday = holidayMap[selectedDate] || null;

  // Build 6-row calendar grid for viewMonth (Sunday first)
  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonthNum - 1, 1);
    const startWeekday = firstDay.getDay(); // 0 = Sun
    const daysInMonth = new Date(viewYear, viewMonthNum, 0).getDate();
    const cells = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${viewYear}-${String(viewMonthNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = new Date(viewYear, viewMonthNum - 1, d).getDay();
      cells.push({
        day: d,
        iso,
        isSunday: dow === 0,
        isToday: iso === todayISO,
        holiday: holidayMap[iso] || null,
      });
    }
    return cells;
  }, [viewYear, viewMonthNum, holidayMap, todayISO]);

  const visibleHolidayList = useMemo(() => {
    if (listScope === 'year') return holidays;
    return holidays.filter((h) => String(h.holiday_date || '').startsWith(viewMonth));
  }, [holidays, listScope, viewMonth]);

  const handleSaveHoliday = async (e) => {
    e.preventDefault();
    if (!selectedDate || !formName.trim()) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await api.post('/holidays', {
        holiday_date: selectedDate,
        name: formName.trim(),
        type: formType,
      });
      setMsg(res.data.message);
      await fetchHolidays();
    } catch (e2) {
      setErr(e2.response?.data?.message || L('Gagal menyimpan hari libur.', 'Failed to save holiday.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteHoliday = async (hol) => {
    if (!hol?.id) return;
    const isWorkday = hol.type === 'workday';
    const ok = await confirm({
      title: isWorkday
        ? L('Kembalikan ke Libur Minggu', 'Restore Sunday Holiday')
        : L('Hapus Hari Libur', 'Remove Holiday'),
      message: isWorkday
        ? L(
            `Batalkan jadwal masuk/lembur "${hol.name}" (${hol.holiday_date}) dan kembalikan menjadi hari libur Minggu?`,
            `Cancel overtime/workday "${hol.name}" (${hol.holiday_date}) and restore Sunday day off?`
          )
        : L(
            `Hapus libur "${hol.name}" (${hol.holiday_date}) dan kembalikan menjadi hari kerja?`,
            `Remove holiday "${hol.name}" (${hol.holiday_date}) and restore as a normal workday?`
          ),
      confirmText: isWorkday ? L('Ya, Kembalikan', 'Yes, Restore') : L('Ya, Hapus', 'Yes, Remove'),
      cancelText: L('Batal', 'Cancel'),
      tone: 'danger',
    });
    if (!ok) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await api.delete(`/holidays/${hol.id}`);
      setMsg(res.data.message);
      await fetchHolidays();
    } catch (e2) {
      setErr(e2.response?.data?.message || L('Gagal menghapus hari libur.', 'Failed to remove holiday.'));
    } finally {
      setSaving(false);
    }
  };

  const dayHeaders =
    lang === 'en'
      ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      : ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  return (
    <div className="space-y-4">
      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
          {err}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Interactive Monthly Calendar */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-rose-600" />
              <h3 className="text-sm font-bold text-slate-900">
                {L('Kalender Hari Libur', 'Holiday Calendar')}
              </h3>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMonth((m) => shiftMonthISO(m, -1))}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[130px] px-2 text-center text-xs font-bold text-slate-800">
                  {formatMonthLang(viewMonth, lang)}
                </span>
                <button
                  type="button"
                  onClick={() => setViewMonth((m) => shiftMonthISO(m, 1))}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewMonth(todayISO.slice(0, 7));
                  setSelectedDate(todayISO);
                }}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                {L('Hari Ini', 'Today')}
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold uppercase">
            {dayHeaders.map((lbl, idx) => (
              <div
                key={lbl}
                className={`py-1.5 ${idx === 0 ? 'text-rose-600' : 'text-slate-400'}`}
              >
                {lbl}
              </div>
            ))}
          </div>

          {/* Calendar Cells */}
          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, i) => {
              if (!cell) {
                return <div key={`empty-${i}`} className="h-14 rounded-xl" />;
              }
              const isSelected = cell.iso === selectedDate;
              const isNat = cell.holiday?.type === 'national';
              const isComp = cell.holiday?.type === 'company';
              const isWorkday = cell.holiday?.type === 'workday';

              let cellCls =
                'border-slate-200/80 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40';
              if (isWorkday) {
                cellCls = 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-500';
              } else if (isNat) {
                cellCls = 'border-rose-200 bg-rose-50 text-rose-800 hover:border-rose-400';
              } else if (isComp) {
                cellCls = 'border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-400';
              } else if (cell.isSunday) {
                cellCls = 'border-rose-100 bg-rose-50/40 text-rose-600 hover:border-rose-300';
              }

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.iso);
                    setMsg('');
                    setErr('');
                  }}
                  title={cell.holiday ? `${cell.holiday.name}` : cell.iso}
                  className={`relative flex h-14 flex-col items-start justify-between rounded-xl border p-1.5 text-left transition ${cellCls} ${
                    isSelected ? 'ring-2 ring-[#2F5BE0] ring-offset-1' : ''
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-xs font-extrabold">{cell.day}</span>
                    {cell.isToday && (
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-600" title="Hari ini" />
                    )}
                  </div>
                  {cell.holiday && (
                    <span className="line-clamp-1 w-full text-[9px] leading-tight font-bold">
                      {cell.holiday.name}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 text-[11px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-rose-300 bg-rose-100" />
              {L('Libur Nasional', 'National Holiday')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-amber-300 bg-amber-100" />
              {L('Libur Pabrik / Cuti Bersama', 'Company Holiday / Collective Leave')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-rose-200 bg-rose-50/60" />
              {L('Hari Minggu', 'Sunday')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-emerald-300 bg-emerald-100" />
              {L('Masuk / Lembur (Minggu)', 'Overtime / Workday (Sun)')}
            </span>
          </div>
        </div>

        {/* Right: Selected Date Editor + Holiday List */}
        <div className="space-y-4 lg:col-span-5">
          {/* Editor Card */}
          <form
            onSubmit={handleSaveHoliday}
            className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-900">
                {selectedHoliday
                  ? selectedHoliday.type === 'workday'
                    ? L('Edit Jadwal Masuk / Lembur', 'Edit Overtime / Workday')
                    : L('Edit Hari Libur', 'Edit Holiday')
                  : selectedIsSunday
                    ? L('Atur Hari Minggu (Masuk / Lembur)', 'Set Sunday (Overtime / Workday)')
                    : L('Tandai Tanggal Merah', 'Mark Holiday Date')}
              </h4>
              <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                {formatDateLang(selectedDate, lang)}
              </span>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                {L('Tanggal', 'Date')}
              </label>
              <input
                type="date"
                required
                value={selectedDate}
                onChange={(e) => {
                  if (!e.target.value) return;
                  setSelectedDate(e.target.value);
                  setViewMonth(e.target.value.slice(0, 7));
                }}
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-semibold outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                {L('Nama Hari Libur / Keterangan', 'Holiday Name / Description')}
              </label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder={L(
                  'Misal: Cuti Bersama Lebaran / Libur Pabrik',
                  'e.g. Collective Leave / Factory Holiday'
                )}
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-semibold outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                {L('Status Tanggal', 'Date Status')}
              </label>
              <div className={`grid gap-2 ${selectedIsSunday ? 'grid-cols-3' : 'grid-cols-2'}`}>
                {selectedIsSunday && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormType('workday');
                      if (!formName.trim()) setFormName('Lembur / Hari Kerja Pengganti');
                    }}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                      formType === 'workday'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {L('Masuk / Lembur', 'Overtime / Work')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFormType('national')}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                    formType === 'national'
                      ? 'border-rose-500 bg-rose-50 text-rose-700'
                      : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {L('Libur Nasional', 'National Holiday')}
                </button>
                <button
                  type="button"
                  onClick={() => setFormType('company')}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                    formType === 'company'
                      ? 'border-amber-500 bg-amber-50 text-amber-800'
                      : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {L('Libur Pabrik / Cuti', 'Company / Leave')}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-xs transition disabled:opacity-60 ${
                  formType === 'workday'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-[#2F5BE0] hover:bg-blue-700'
                }`}
              >
                {selectedHoliday ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {saving
                  ? L('Menyimpan...', 'Saving...')
                  : selectedHoliday
                    ? L('Simpan Perubahan', 'Save Changes')
                    : formType === 'workday'
                      ? L('Jadikan Hari Masuk / Lembur', 'Set as Overtime / Workday')
                      : L('Tandai Sebagai Libur', 'Mark as Holiday')}
              </button>

              {selectedHoliday && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleDeleteHoliday(selectedHoliday)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {selectedHoliday.type === 'workday'
                    ? L('Kembalikan Libur', 'Restore Off')
                    : L('Jadikan Hari Kerja', 'Set Workday')}
                </button>
              )}
            </div>
          </form>

          {/* Holiday List Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-900">
                {listScope === 'month'
                  ? `${L('Libur Bulan', 'Holidays in')} ${formatMonthLang(viewMonth, lang)}`
                  : `${L('Semua Libur Tahun', 'All Holidays in')} ${viewYear}`}{' '}
                ({visibleHolidayList.length})
              </h4>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setListScope('month')}
                  className={`rounded-md px-2 py-1 ${
                    listScope === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  {L('Bulan Ini', 'Month')}
                </button>
                <button
                  type="button"
                  onClick={() => setListScope('year')}
                  className={`rounded-md px-2 py-1 ${
                    listScope === 'year' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  {viewYear}
                </button>
              </div>
            </div>

            {loading ? (
              <p className="py-4 text-center text-xs text-slate-400">
                {L('Memuat daftar libur...', 'Loading holidays...')}
              </p>
            ) : visibleHolidayList.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">
                {L('Tidak ada hari libur tercatat.', 'No holidays recorded.')}
              </p>
            ) : (
              <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto pr-1">
                {visibleHolidayList.map((h) => {
                  const dateKey = String(h.holiday_date || '').slice(0, 10);
                  return (
                    <div
                      key={h.id}
                      onClick={() => {
                        setSelectedDate(dateKey);
                        setViewMonth(dateKey.slice(0, 7));
                      }}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-2 text-xs transition hover:bg-slate-50 ${
                        selectedDate === dateKey ? 'bg-blue-50/60' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-800">{h.name}</p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500">
                          <span>{formatDateLang(dateKey, lang)}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                              h.type === 'workday'
                                ? 'bg-emerald-50 text-emerald-700'
                                : h.type === 'company'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {h.type === 'workday'
                              ? L('Masuk/Lembur', 'Overtime')
                              : h.type === 'company'
                                ? L('Pabrik/Cuti', 'Company')
                                : L('Nasional', 'National')}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteHoliday(h);
                        }}
                        title={L('Hapus libur', 'Remove holiday')}
                        className="shrink-0 rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
