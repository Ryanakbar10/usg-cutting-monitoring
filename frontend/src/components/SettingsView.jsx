import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  Download,
  Eye,
  EyeOff,
  Globe,
  IdCard,
  KeyRound,
  Layers,
  Lock,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Save,
  Shield,
  Sun,
  Trash2,
  Type,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useLanguage } from '../context/LanguageContext';
import { formatNumberID } from '../utils/formatters';
import HolidayCalendarPanel from './HolidayCalendarPanel';
import LoginAccessPanel from './LoginAccessPanel';

function formatTimestampID(iso, lang = 'id') {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export default function SettingsView({
  sections = [],
  attendanceSections = [],
  darkMode = false,
  onChangeDarkMode,
  textSize = 'normal',
  onChangeTextSize,
  onOpenLogin,
  onDataMutated,
}) {
  const { user, isAdmin, isManager } = useAuth();
  const { lang, setLang, L } = useLanguage();
  const { confirm } = useConfirm();
  const [subTab, setSubTab] = useState('users'); // 'users' | 'sections_shifts' | 'activity' | 'display'
  const [nonAdminTab, setNonAdminTab] = useState('profile'); // 'profile' | 'display' | 'activity'
  const [users, setUsers] = useState([]);
  const [allSections, setAllSections] = useState([]);
  const [allShifts, setAllShifts] = useState([]);
  const [activityData, setActivityData] = useState({ stats: null, events: [] });
  const [activityFilter, setActivityFilter] = useState('all');
  const [activityDate, setActivityDate] = useState('');
  const [pinModalUser, setPinModalUser] = useState(null);
  const [nextPinValue, setNextPinValue] = useState('');
  const [showNextPin, setShowNextPin] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [activityPage, setActivityPage] = useState(1);
  const [loadingActivity, setLoadingActivity] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'leader',
    section_id: '',
    employee_code: '',
  });

  const [newShift, setNewShift] = useState({
    name: '',
    start_time: '07:00',
    end_time: '15:00',
  });

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await api.get('/users');
      setUsers(res.data || []);
    } catch {
      // ignore
    }
  }, [isAdmin]);

  const loadSectionsShifts = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await api.get('/settings/sections-shifts');
      setAllSections(res.data.sections || []);
      setAllShifts(
        (res.data.shifts || []).map((s) => ({
          ...s,
          start_time: String(s.start_time || '07:00').slice(0, 5),
          end_time: String(s.end_time || '19:00').slice(0, 5),
        }))
      );
    } catch {
      // ignore
    }
  }, [isAdmin]);

  const loadActivity = useCallback(async () => {
    if (!isAdmin && !isManager) return;
    setLoadingActivity(true);
    try {
      const res = await api.get('/settings/activity', {
        params: activityDate ? { date: activityDate } : undefined,
      });
      setActivityData({
        stats: res.data.stats || null,
        events: res.data.events || [],
      });
    } catch {
      setActivityData({ stats: null, events: [] });
    } finally {
      setLoadingActivity(false);
    }
  }, [isAdmin, isManager, activityDate]);

  useEffect(() => {
    loadUsers();
    loadSectionsShifts();
    loadActivity();
  }, [loadUsers, loadSectionsShifts, loadActivity]);

  if (!user) {
    return (
      <LoginAccessPanel
        title="Masuk ke Pengaturan & Akun"
        subtitle="Ketik sandi akses Anda untuk melihat informasi akun, preferensi tampilan, atau pengaturan sistem."
      />
    );
  }

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const res = await api.post('/users', {
        ...newUser,
        section_id:
          newUser.role === 'attendance_leader' && newUser.section_id
            ? Number(newUser.section_id)
            : null,
      });
      setMessage(res.data.message);
      setNewUser({
        name: '',
        email: '',
        password: '',
        role: 'leader',
        section_id: '',
        employee_code: '',
      });
      loadUsers();
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menambah akun.');
    }
  };

  const handleToggleSection = async (sec) => {
    setMessage('');
    setError('');
    try {
      const res = await api.put(`/settings/sections/${sec.id}`, {
        is_active: !sec.is_active,
      });
      setMessage(res.data.message);
      await loadSectionsShifts();
      onDataMutated?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal mengubah status section.');
    }
  };

  const handleSaveShift = async (shift) => {
    setMessage('');
    setError('');
    try {
      const res = await api.put(`/settings/shifts/${shift.id}`, {
        name: shift.name,
        start_time: shift.start_time,
        end_time: shift.end_time,
        is_active: shift.is_active,
      });
      setMessage(res.data.message);
      await loadSectionsShifts();
      onDataMutated?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menyimpan pengaturan shift.');
    }
  };

  const handleAddShift = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const res = await api.post('/settings/shifts', newShift);
      setMessage(res.data.message);
      setNewShift({ name: '', start_time: '07:00', end_time: '15:00' });
      await loadSectionsShifts();
      onDataMutated?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menambah shift.');
    }
  };

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    setMessage('');
    setError('');
    try {
      const res = await api.get('/settings/backup');
      const blob = new Blob([JSON.stringify(res.data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `Backup_USG_Cutting_Dress2_${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setMessage('Backup database berhasil diunduh (.json).');
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal mengunduh backup data.');
    } finally {
      setDownloadingBackup(false);
    }
  };

  const roleBadgeLabel = (role) => {
    if (role === 'admin') return 'Admin Sistem';
    if (role === 'manager') return 'Manager';
    if (role === 'ppic') return 'WIP & Plan Cut';
    if (role === 'leader') return 'Petugas Input Cutting';
    if (role === 'attendance_leader') return 'Leader Absensi';
    return role || '-';
  };

  const eventTypeBadge = (type) => {
    if (type === 'production') return { label: L('Input Section', 'Section Input'), cls: 'bg-blue-50 text-blue-700' };
    if (type === 'upload') return { label: L('Upload File', 'File Upload'), cls: 'bg-emerald-50 text-emerald-700' };
    if (type === 'plancut') return { label: 'Plan Cut', cls: 'bg-indigo-50 text-indigo-700' };
    if (type === 'wip') return { label: L('Target WIP', 'WIP Target'), cls: 'bg-amber-50 text-amber-800' };
    if (type === 'attendance') return { label: L('Absensi', 'Attendance'), cls: 'bg-teal-50 text-teal-700' };
    if (type === 'skill') return { label: 'Skill', cls: 'bg-purple-50 text-purple-700' };
    return { label: type, cls: 'bg-slate-100 text-slate-600' };
  };

  const filteredEvents =
    activityFilter === 'all'
      ? activityData.events
      : activityData.events.filter((ev) => ev.type === activityFilter);

  const ACTIVITY_PER_PAGE = 10;
  const totalActivityPages = Math.max(1, Math.ceil(filteredEvents.length / ACTIVITY_PER_PAGE));
  const safeActivityPage = Math.min(activityPage, totalActivityPages);
  const activityStartIdx = (safeActivityPage - 1) * ACTIVITY_PER_PAGE;
  const paginatedEvents = filteredEvents.slice(
    activityStartIdx,
    activityStartIdx + ACTIVITY_PER_PAGE
  );

  const roleAuthorityLabel = (u) => {
    if (u.role === 'manager') {
      return 'Akses Monitoring Lengkap Semua Modul (Read-Only)';
    }
    if (u.role === 'leader') {
      return 'Input, Upload & Edit Seluruh Section Cutting';
    }
    if (u.role === 'attendance_leader') {
      return `Absensi Operator — Section ${u.section?.name || '-'}`;
    }
    if (u.role === 'ppic') return 'Kelola Plan Cut Harian & Target Produksi (WIP)';
    return 'Pengaturan Sistem';
  };

  const renderDisplayAndLanguageCard = () => (
    <div className="max-w-xl">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Monitor className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {L('Tampilan & Bahasa', 'Display & Language')}
            </h3>
          </div>
        </div>

        <div className="mt-4 space-y-5">
          {/* Language Switcher */}
          <div>
            <label className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Globe className="h-3.5 w-3.5 text-emerald-600" />
              {L('Bahasa / Language', 'Language / Bahasa')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLang('id')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  lang === 'id'
                    ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-xs'
                    : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-700">
                  ID
                </span>
                <span>Bahasa Indonesia</span>
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  lang === 'en'
                    ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-xs'
                    : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-700">
                  EN
                </span>
                <span>English</span>
              </button>
            </div>
          </div>

          {/* Theme Switcher */}
          <div>
            <label className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
              {darkMode ? (
                <Moon className="h-3.5 w-3.5 text-indigo-500" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-500" />
              )}
              {L('Tema', 'Theme')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeDarkMode?.(false)}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  !darkMode
                    ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-xs'
                    : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Sun className="h-4 w-4 text-amber-500" />
                <span>{L('Mode Terang', 'Light Mode')}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeDarkMode?.(true)}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  darkMode
                    ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-xs'
                    : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Moon className="h-4 w-4 text-indigo-500" />
                <span>{L('Mode Malam', 'Dark Mode')}</span>
              </button>
            </div>
          </div>

          {/* Font Size Switcher */}
          <div>
            <label className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Type className="h-3.5 w-3.5 text-blue-600" />
              {L('Ukuran Teks', 'Text Size')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'small', label: L('Kecil', 'Small'), sub: '88%', sizeCls: 'text-[11px]' },
                { id: 'normal', label: 'Normal', sub: '100%', sizeCls: 'text-xs' },
                { id: 'large', label: L('Besar', 'Large'), sub: '112%', sizeCls: 'text-sm' },
              ].map((opt) => {
                const active = textSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeTextSize?.(opt.id)}
                    className={`flex flex-col items-center justify-center rounded-xl border px-2.5 py-2.5 transition ${
                      active
                        ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-xs'
                        : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span className={`${opt.sizeCls} font-bold`}>{opt.label}</span>
                    <span className="mt-0.5 text-[10px] opacity-75">{opt.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (!isAdmin) {
    const infoItems = [
      {
        label: L('Nama Lengkap', 'Full Name'),
        value: user.name || '-',
        icon: UserIcon,
        iconBg: 'bg-blue-50 text-blue-600',
      },
      {
        label: 'Role',
        value: roleBadgeLabel(user.role),
        icon: Shield,
        iconBg: 'bg-indigo-50 text-indigo-600',
      },
      {
        label: L('Section / Wewenang', 'Section / Access'),
        value: roleAuthorityLabel(user),
        icon: Briefcase,
        iconBg: 'bg-emerald-50 text-emerald-600',
      },
      {
        label: L('Kode Karyawan', 'Employee Code'),
        value: user.employee_code || '-',
        icon: IdCard,
        iconBg: 'bg-amber-50 text-amber-600',
      },
    ];

    return (
      <div className="space-y-5">
        {/* Non-Admin Settings Navigation Tabs: Profil | Tampilan & Bahasa (+ Log Aktivitas for Manager) */}
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs">
          {[
            { id: 'profile', label: L('Profil', 'Profile'), icon: UserIcon },
            { id: 'display', label: L('Tampilan & Bahasa', 'Display & Language'), icon: Monitor },
            ...(isManager ? [{ id: 'activity', label: L('Log Aktivitas', 'Activity Log'), icon: Activity }] : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const active = nonAdminTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setNonAdminTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#2F5BE0] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {nonAdminTab === 'profile' && (
          <div className="max-w-3xl">
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
              {/* Profile Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-5">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#2F5BE0] text-white shadow-xs">
                    <UserIcon className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">{user.name}</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {user.email || 'Akun Operasional USG Dress 2'}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  {roleBadgeLabel(user.role)}
                </span>
              </div>

              {/* 4 Core Account Fields */}
              <div className="grid grid-cols-1 gap-3.5 p-6 sm:grid-cols-2">
                {infoItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4"
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.iconBg}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-sm font-bold break-words text-slate-900">
                          {item.value}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {nonAdminTab === 'display' && renderDisplayAndLanguageCard()}

        {isManager && nonAdminTab === 'activity' && (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Activity className="h-4 w-4 text-blue-600" />
                  {L('Log Aktivitas (Mode Lihat)', 'Activity Log (View Only)')}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {L(
                    'Riwayat produksi, upload, Plan Cut, WIP & Absensi.',
                    'Production, upload, Plan Cut, WIP & Attendance history.'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="date"
                  value={activityDate}
                  onChange={(e) => {
                    setActivityDate(e.target.value);
                    setActivityPage(1);
                  }}
                  className="h-8 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                />
                {activityDate && (
                  <button
                    type="button"
                    onClick={() => {
                      setActivityDate('');
                      setActivityPage(1);
                    }}
                    className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
                  >
                    Semua Tanggal
                  </button>
                )}
                {[
                  { id: 'all', label: L('Semua', 'All') },
                  { id: 'production', label: L('Produksi', 'Production') },
                  { id: 'upload', label: 'Upload' },
                  { id: 'plancut', label: 'Plan Cut' },
                  { id: 'wip', label: 'WIP' },
                  { id: 'attendance', label: L('Absensi', 'Attendance') },
                  { id: 'skill', label: 'Skill' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setActivityFilter(f.id);
                      setActivityPage(1);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      activityFilter === f.id
                        ? 'bg-[#2F5BE0] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingActivity ? (
              <p className="py-8 text-center text-xs text-slate-400">Memuat log aktivitas...</p>
            ) : paginatedEvents.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                Belum ada log aktivitas pada filter ini.
              </p>
            ) : (
              <div className="space-y-2">
                {paginatedEvents.map((ev) => {
                  const badge = eventTypeBadge(ev.type);
                  return (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="font-bold text-slate-800">
                            {ev.action}
                            {ev.section && (
                              <span className="ml-1 font-medium text-slate-400">({ev.section})</span>
                            )}
                          </span>
                          <span className="text-slate-400">• {ev.actor}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">{ev.detail}</p>
                      </div>
                      <span className="text-[11px] font-medium whitespace-nowrap text-slate-400">
                        {formatTimestampID(ev.timestamp)}
                      </span>
                    </div>
                  );
                })}

                {totalActivityPages > 1 && (
                  <div className="flex items-center justify-between pt-2 text-xs">
                    <span className="text-[11px] text-slate-500">
                      Halaman {safeActivityPage} dari {totalActivityPages}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={safeActivityPage <= 1}
                        onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 disabled:opacity-40"
                      >
                        Sebelumnya
                      </button>
                      <button
                        type="button"
                        disabled={safeActivityPage >= totalActivityPages}
                        onClick={() => setActivityPage((p) => Math.min(totalActivityPages, p + 1))}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 disabled:opacity-40"
                      >
                        Berikutnya
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Admin Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'users', label: L('Akun, Role & Sandi', 'Accounts, Roles & PIN'), icon: Users },
          { id: 'sections_shifts', label: L('Kelola Section', 'Manage Sections'), icon: Layers },
          { id: 'holidays', label: L('Kalender Libur', 'Holiday Calendar'), icon: CalendarDays },
          { id: 'activity', label: L('Log Aktivitas & Backup', 'Activity Log & Backup'), icon: Activity },
          { id: 'display', label: L('Tampilan & Bahasa', 'Display & Language'), icon: Monitor },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSubTab(tab.id);
                setMessage('');
                setError('');
                if (tab.id === 'activity') loadActivity();
                if (tab.id === 'sections_shifts') loadSectionsShifts();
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

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {/* TAB 4 (Admin): TAMPILAN & BAHASA */}
      {subTab === 'display' && renderDisplayAndLanguageCard()}

      {/* TAB 5 (Admin): KALENDER HARI LIBUR */}
      {subTab === 'holidays' && <HolidayCalendarPanel />}

      {/* Custom Change Password Modal (replaces native browser prompt) */}
      {pinModalUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => !savingPin && setPinModalUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl"
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-[#192344] via-[#1E3A8A] to-[#2F5BE0]" />
            <div className="p-6">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-[#2F5BE0]">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      {L('Ganti Password / PIN', 'Change Password / PIN')}
                    </h3>
                    <p className="text-[11px] font-medium text-slate-500">{pinModalUser.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingPin}
                  onClick={() => setPinModalUser(null)}
                  className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const trimmed = nextPinValue.trim();
                  if (trimmed.length < 4) return;
                  setSavingPin(true);
                  setError('');
                  setMessage('');
                  try {
                    const res = await api.put(`/users/${pinModalUser.id}/password`, {
                      password: trimmed,
                    });
                    setMessage(res.data.message || L('Sandi berhasil diperbarui.', 'Password updated.'));
                    setPinModalUser(null);
                    setNextPinValue('');
                  } catch (err) {
                    setError(
                      err.response?.data?.message || L('Gagal mengganti sandi.', 'Failed to update password.')
                    );
                  } finally {
                    setSavingPin(false);
                  }
                }}
                className="mt-4 space-y-4"
              >
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    {L('Password / PIN Baru (min. 4 karakter, unik)', 'New Password / PIN (min. 4 chars, unique)')}
                  </label>
                  <div className="relative">
                    <input
                      type={showNextPin ? 'text' : 'password'}
                      required
                      minLength={4}
                      autoFocus
                      value={nextPinValue}
                      onChange={(e) => setNextPinValue(e.target.value)}
                      placeholder={L('Masukkan password baru...', 'Enter new password...')}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-10 pl-3 text-xs font-semibold outline-none focus:border-blue-500 focus:bg-white"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowNextPin((v) => !v)}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showNextPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingPin}
                    onClick={() => setPinModalUser(null)}
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    {L('Batal', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={savingPin || nextPinValue.trim().length < 4}
                    className="flex-1 rounded-xl bg-[#2F5BE0] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
                  >
                    {savingPin ? L('Menyimpan...', 'Saving...') : L('Simpan Sandi', 'Save Password')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: AKUN, ROLE & SANDI */}
      {subTab === 'users' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleCreateUser}
            className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-4"
          >
            <h3 className="text-sm font-bold text-slate-900">
              {L('Tambah Akun Baru', 'Create New Account')}
            </h3>
            <input
              required
              placeholder="Nama Lengkap"
              value={newUser.name}
              onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
            <input
              placeholder="Kode Karyawan (opsional, misal: LDR-09)"
              value={newUser.employee_code}
              onChange={(e) => setNewUser({ ...newUser, employee_code: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
            <input
              type="email"
              required
              placeholder="Email (misal: leader2@usg.co.id)"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
            <div>
              <input
                type="password"
                required
                minLength={4}
                placeholder="Password / PIN Unik (min. 4 karakter)"
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
              />
            </div>
            <select
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value, section_id: '' })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            >
              <option value="attendance_leader">Leader Absensi (Per Section)</option>
              <option value="leader">Petugas Input Cutting (Semua Section)</option>
              <option value="ppic">Petugas WIP &amp; Plan Cut (PPIC)</option>
              <option value="manager">Manager (Akses Lihat Semua — Read-Only)</option>
              <option value="admin">Admin Sistem (Pengaturan Akun)</option>
            </select>
            {newUser.role === 'attendance_leader' && (
              <select
                required
                value={newUser.section_id}
                onChange={(e) => setNewUser({ ...newUser, section_id: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
              >
                <option value="">-- Pilih Tim / Section Absensi --</option>
                {(attendanceSections.length > 0 ? attendanceSections : sections).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.staff_group === 'indirect' ? ' (Indirect Staff)' : ''}
                  </option>
                ))}
              </select>
            )}
            <button
              type="submit"
              className="w-full rounded-xl bg-[#2F5BE0] py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Buat Akun
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-8">
            <h3 className="mb-3 text-sm font-bold text-slate-900">
              {L('Daftar Akun Terdaftar', 'Registered Accounts')}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Nama</th>
                    <th className="py-2 pr-3">Email</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Wewenang / Section</th>
                    <th className="py-2 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-800">{u.name}</div>
                        {u.employee_code && (
                          <div className="text-[10px] font-medium text-slate-400">
                            {u.employee_code}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-500">{u.email}</td>
                      <td className="py-2.5 pr-3">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {roleBadgeLabel(u.role)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        {u.role === 'leader'
                          ? 'Semua Section Cutting'
                          : u.role === 'attendance_leader'
                            ? `Absensi — ${u.section?.name || '-'}`
                            : u.role === 'ppic'
                              ? 'Plan Cut & Target WIP'
                              : u.role === 'manager'
                                ? 'Akses Lihat Semua (Read-Only)'
                                : 'Pengaturan Sistem (Non-Section)'}
                      </td>
                      <td className="py-2.5 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title={L('Ganti Password', 'Change Password')}
                            onClick={() => {
                              setPinModalUser(u);
                              setNextPinValue('');
                              setShowNextPin(false);
                              setError('');
                              setMessage('');
                            }}
                            className="rounded-lg p-1 text-blue-600 hover:bg-blue-50"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </button>
                          {u.id !== user.id && (
                            <button
                              type="button"
                              title="Hapus Akun"
                              onClick={async () => {
                                const ok = await confirm({
                                  title: L('Hapus Akun', 'Delete Account'),
                                  message: L(
                                    `Hapus akun ${u.name}? Akun ini tidak akan bisa login lagi.`,
                                    `Delete account ${u.name}? This account will no longer be able to sign in.`
                                  ),
                                  confirmText: L('Ya, Hapus', 'Yes, Delete'),
                                  cancelText: L('Batal', 'Cancel'),
                                  tone: 'danger',
                                });
                                if (!ok) return;
                                await api.delete(`/users/${u.id}`);
                                loadUsers();
                              }}
                              className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: KELOLA SECTION */}
      {subTab === 'sections_shifts' && (
        <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="mb-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Layers className="h-4 w-4 text-blue-600" />
              {L('Visibilitas Section di Dashboard', 'Dashboard Section Visibility')}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Aktifkan atau sembunyikan section (misal kartu <strong>Sewing</strong>) tanpa mengubah kode. Perubahan langsung diterapkan di Dashboard dan menu Input &amp; Upload.
            </p>
          </div>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {allSections.map((sec) => (
              <div
                key={sec.id}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: sec.color }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{sec.name}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                        {sec.unit}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-slate-400">{sec.subtitle}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleSection(sec)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    sec.is_active
                      ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      sec.is_active ? 'bg-emerald-600' : 'bg-slate-400'
                    }`}
                  />
                  {sec.is_active ? 'Tampil (Aktif)' : 'Disembunyikan'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: LOG AKTIVITAS & BACKUP */}
      {subTab === 'activity' && (
        <div className="space-y-4">
          {/* Database Stats + Backup Download Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Database className="h-4 w-4 text-emerald-600" />
                  {L('Statistik & Backup Data', 'Data Statistics & Backup')}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {L(
                    'Arsip lengkap JSON: Produksi, Plan Cut, Target WIP, Absensi & Operator.',
                    'Full JSON archive: Production, Plan Cut, WIP Targets, Attendance & Operators.'
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={downloadingBackup}
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                {downloadingBackup
                  ? L('Menyiapkan Backup...', 'Preparing Backup...')
                  : L('Download Backup (.json)', 'Download Backup (.json)')}
              </button>
            </div>

            {activityData.stats && (
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                {[
                  { label: L('Produksi', 'Production'), value: activityData.stats.total_logs },
                  { label: 'Upload', value: activityData.stats.total_batches },
                  { label: 'Plan Cut', value: activityData.stats.total_plans },
                  { label: L('Target WIP', 'WIP Targets'), value: activityData.stats.total_targets },
                  { label: L('Operator', 'Operators'), value: activityData.stats.total_operators },
                  { label: L('Cat. Absensi', 'Attendance'), value: activityData.stats.total_attendances },
                  { label: L('Total Akun', 'Accounts'), value: activityData.stats.total_users },
                ].map((st) => (
                  <div
                    key={st.label}
                    className="rounded-xl border border-slate-100 bg-slate-50/80 p-3"
                  >
                    <p className="text-[11px] font-semibold text-slate-500">{st.label}</p>
                    <p className="mt-0.5 text-lg font-extrabold text-slate-900">
                      {formatNumberID(st.value)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Activity Feed */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {L('Log Aktivitas Terbaru', 'Recent Activity Log')}
                </h3>
                <p className="text-xs text-slate-500">
                  {L(
                    'Riwayat produksi, upload, Plan Cut, Target WIP & Absensi.',
                    'Production, upload, Plan Cut, WIP Targets & Attendance history.'
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-1">
                  <input
                    type="date"
                    value={activityDate}
                    onChange={(e) => {
                      setActivityDate(e.target.value);
                      setActivityPage(1);
                    }}
                    title="Filter log berdasarkan tanggal"
                    className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 outline-none focus:border-blue-500"
                  />
                  {activityDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setActivityDate('');
                        setActivityPage(1);
                      }}
                      title="Tampilkan semua tanggal"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      <X className="h-3 w-3" />
                      Semua Tgl
                    </button>
                  )}
                </div>

                {[
                  { id: 'all', label: L('Semua', 'All') },
                  { id: 'production', label: L('Input Section', 'Section Input') },
                  { id: 'upload', label: L('Upload File', 'File Upload') },
                  { id: 'plancut', label: 'Plan Cut' },
                  { id: 'wip', label: L('Target WIP', 'WIP Target') },
                  { id: 'attendance', label: L('Absensi', 'Attendance') },
                  { id: 'skill', label: 'Skill' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setActivityFilter(f.id);
                      setActivityPage(1);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      activityFilter === f.id
                        ? 'bg-[#2F5BE0] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={loadActivity}
                  title="Muat ulang aktivitas"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingActivity ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">{L('Waktu (WIB)', 'Time (WIB)')}</th>
                    <th className="px-4 py-2.5">{L('Kategori', 'Category')}</th>
                    <th className="px-4 py-2.5">{L('Petugas', 'User')}</th>
                    <th className="px-4 py-2.5">{L('Aktivitas', 'Activity')}</th>
                    <th className="px-4 py-2.5">{L('Rincian', 'Details')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingActivity ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        {L('Memuat riwayat aktivitas...', 'Loading activity history...')}
                      </td>
                    </tr>
                  ) : paginatedEvents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        {activityDate
                          ? L(`Belum ada aktivitas tercatat untuk tanggal ${activityDate}.`, `No activity recorded for ${activityDate}.`)
                          : L('Belum ada aktivitas tercatat untuk kategori ini.', 'No activity recorded for this category.')}
                      </td>
                    </tr>
                  ) : (
                    paginatedEvents.map((ev) => {
                      const badge = eventTypeBadge(ev.type);
                      return (
                        <tr key={ev.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 text-[11px] whitespace-nowrap text-slate-500">
                            {formatTimestampID(ev.timestamp, lang)}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-semibold whitespace-nowrap text-slate-800">
                            {ev.actor}
                          </td>
                          <td className="px-4 py-2.5 font-medium whitespace-nowrap text-slate-700">
                            {ev.action}
                            <span className="ml-1.5 text-[11px] text-slate-400">
                              ({ev.section})
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-[11px] text-slate-600">{ev.detail}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredEvents.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
                <span>
                  {L('Menampilkan', 'Showing')}{' '}
                  <strong className="text-slate-700">
                    {activityStartIdx + 1}–{Math.min(activityStartIdx + ACTIVITY_PER_PAGE, filteredEvents.length)}
                  </strong>{' '}
                  {L('dari', 'of')} <strong className="text-slate-700">{filteredEvents.length}</strong>{' '}
                  {L('aktivitas', 'activities')}
                </span>

                {totalActivityPages > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safeActivityPage <= 1}
                      onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      {L('Sebelumnya', 'Prev')}
                    </button>
                    <span className="px-2 text-[11px] font-bold text-slate-700">
                      {L('Hal', 'Page')} {safeActivityPage} / {totalActivityPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeActivityPage >= totalActivityPages}
                      onClick={() => setActivityPage((p) => Math.min(totalActivityPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {L('Berikutnya', 'Next')}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
