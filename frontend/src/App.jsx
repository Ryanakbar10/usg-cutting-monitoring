import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Clock, Maximize2, Menu, Minimize2, Moon, Sun, User as UserIcon, X } from 'lucide-react';
import api from './api/client';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ConfirmProvider, useConfirm } from './context/ConfirmContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import DashboardView from './components/DashboardView';
import Sidebar from './components/Sidebar';
import { getTodayISO } from './utils/formatters';

const AttendanceRecapView = lazy(() => import('./components/AttendanceRecapView'));
const AttendanceView = lazy(() => import('./components/AttendanceView'));
const LoginModal = lazy(() => import('./components/LoginModal'));
const PlanCutView = lazy(() => import('./components/PlanCutView'));
const ReportsView = lazy(() => import('./components/ReportsView'));
const SectionDetailModal = lazy(() => import('./components/SectionDetailModal'));
const SettingsView = lazy(() => import('./components/SettingsView'));
const SkillMatrixView = lazy(() => import('./components/SkillMatrixView'));
const UploadInputView = lazy(() => import('./components/UploadInputView'));

function ViewFallback() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="usg-shimmer h-24 rounded-2xl border border-slate-200/70 shadow-xs"
          />
        ))}
      </div>
      <div className="usg-shimmer h-64 rounded-2xl border border-slate-200/70 shadow-xs" />
    </div>
  );
}

function AppShell() {
  const { user, idleLoggedOut, idleLoggedOutMin, clearIdleNotice } = useAuth();
  const { L } = useLanguage();
  const { confirm } = useConfirm();

  useEffect(() => {
    if (!idleLoggedOut) return undefined;
    const t = window.setTimeout(() => clearIdleNotice(), 7000);
    return () => window.clearTimeout(t);
  }, [idleLoggedOut, clearIdleNotice]);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [loginOpen, setLoginOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [tvMode, setTvMode] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('usg_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [textSize, setTextSize] = useState(() => {
    try {
      const saved = localStorage.getItem('usg_text_size');
      return saved === 'small' || saved === 'large' ? saved : 'normal';
    } catch {
      return 'normal';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('usg_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.classList.toggle('text-small', textSize === 'small');
    document.documentElement.classList.toggle('text-large', textSize === 'large');
    try {
      localStorage.setItem('usg_text_size', textSize);
    } catch {
      // ignore storage errors
    }
  }, [textSize]);

  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement) {
        setTvMode(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleTvMode = useCallback(async () => {
    if (!tvMode) {
      setTvMode(true);
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        // Fallback: stay in wide TV layout without sidebar even if fullscreen is blocked
      }
    } else {
      setTvMode(false);
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // ignore
      }
    }
  }, [tvMode]);

  const [sections, setSections] = useState([]);
  const [attendanceSections, setAttendanceSections] = useState([]);
  const [selectedDate, setSelectedDate] = useState(getTodayISO());
  const [attendanceJumpDate, setAttendanceJumpDate] = useState(null);
  const [attendanceJumpSectionId, setAttendanceJumpSectionId] = useState(null);
  const [attendanceDirty, setAttendanceDirty] = useState(false);
  const [skillDirty, setSkillDirty] = useState(false);
  const [managerUploadTab, setManagerUploadTab] = useState('cutting'); // 'cutting' | 'plancut'
  const [range, setRange] = useState('today');
  const [focusedSectionId, setFocusedSectionId] = useState(null);
  const [focusedPlanCut, setFocusedPlanCut] = useState(null);
  const [detailSectionCard, setDetailSectionCard] = useState(null);
  const [reportSectionFilter, setReportSectionFilter] = useState('');

  const [dashboardData, setDashboardData] = useState(null);
  const [loadingDash, setLoadingDash] = useState(true);
  const [apiError, setApiError] = useState('');

  const fetchMeta = useCallback(async () => {
    try {
      const res = await api.get('/meta');
      setSections(res.data.sections || []);
      setAttendanceSections(res.data.attendance_sections || []);
    } catch {
      setApiError(
        'Tidak dapat terhubung ke Laravel API. Pastikan server backend (php artisan serve) dan MySQL Laragon sudah berjalan.'
      );
    }
  }, []);

  useEffect(() => {
    fetchMeta();
  }, [fetchMeta]);

  const fetchDashboard = useCallback(async () => {
    setLoadingDash(true);
    setApiError('');
    try {
      const res = await api.get('/dashboard', {
        params: {
          date: selectedDate,
          range,
        },
      });
      setDashboardData(res.data);
    } catch {
      setApiError(
        'Gagal memuat data dashboard. Pastikan Laravel backend (http://127.0.0.1:8000) & database MySQL Laragon aktif.'
      );
    } finally {
      setLoadingDash(false);
    }
  }, [selectedDate, range]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleOpenSectionDetail = (card) => {
    setDetailSectionCard(card);
  };

  const canAccessUploadTab =
    user?.role === 'leader' || user?.role === 'ppic' || user?.role === 'manager';

  const handleSelectTab = useCallback(
    async (nextTab) => {
      if (activeTab === 'attendance' && attendanceDirty && nextTab !== 'attendance') {
        const ok = await confirm({
          title: L('Perubahan Belum Disimpan', 'Unsaved Changes'),
          message: L(
            'Perubahan absensi belum disimpan. Pindah halaman sekarang akan membatalkan perubahan tersebut.',
            'Your attendance changes have not been saved yet. Leaving now will discard them.'
          ),
          confirmText: L('Keluar Tanpa Simpan', 'Leave Without Saving'),
          cancelText: L('Tetap di Sini', 'Stay Here'),
          tone: 'warning',
        });
        if (!ok) return;
      }
      if (activeTab === 'skill_matrix' && skillDirty && nextTab !== 'skill_matrix') {
        const ok = await confirm({
          title: L('Perubahan Belum Disimpan', 'Unsaved Changes'),
          message: L(
            'Perubahan matriks skill belum disimpan. Pindah halaman sekarang akan membatalkan perubahan tersebut.',
            'Your skill matrix changes have not been saved yet. Leaving now will discard them.'
          ),
          confirmText: L('Keluar Tanpa Simpan', 'Leave Without Saving'),
          cancelText: L('Tetap di Sini', 'Stay Here'),
          tone: 'warning',
        });
        if (!ok) return;
      }
      if (nextTab !== 'attendance') {
        setAttendanceDirty(false);
      }
      if (nextTab !== 'skill_matrix') {
        setSkillDirty(false);
      }
      setActiveTab(nextTab);
    },
    [activeTab, attendanceDirty, skillDirty, confirm, L]
  );

  const handleGoToUploadFromDetail = (secId, plan = null) => {
    setDetailSectionCard(null);
    setFocusedSectionId(secId);
    if (plan) {
      setFocusedPlanCut(plan);
    }
    if (!user) {
      setLoginOpen(true);
      return;
    }
    if (!canAccessUploadTab) return;
    handleSelectTab('upload');
  };

  const handleGoToReportsFromDetail = (secId) => {
    setDetailSectionCard(null);
    setReportSectionFilter(String(secId));
    handleSelectTab('reports');
  };

  const handleUsePlanInSection = (plan) => {
    setFocusedPlanCut(plan);
    if (!user) {
      setLoginOpen(true);
      return;
    }
    if (!canAccessUploadTab) return;
    handleSelectTab('upload');
  };

  // Redirect cleanly if user logs out or does not have permission for Upload / Settings
  useEffect(() => {
    if (!user && (activeTab === 'settings' || activeTab === 'upload')) {
      setActiveTab('dashboard');
      return;
    }
    if (activeTab === 'upload' && !canAccessUploadTab) {
      setActiveTab(user?.role === 'attendance_leader' ? 'attendance' : 'dashboard');
    }
  }, [user, activeTab, canAccessUploadTab]);

  const pageMeta = {
    dashboard: {
      title: L('Production Dashboard', 'Production Dashboard'),
      subtitle: 'Ungaran Sari Garments — Cutting Dress 2',
    },
    upload:
      user?.role === 'ppic'
        ? {
            title: L('Plan Cut & Target WIP', 'Plan Cut & WIP Target'),
            subtitle: L('Jadwal potong & target bulanan', 'Cutting schedule & monthly targets'),
          }
        : user?.role === 'manager'
          ? {
              title: L('Input Cutting, Plan Cut & WIP', 'Cutting Input, Plan Cut & WIP'),
              subtitle: L('Mode lihat — Cutting Dress 2', 'Read-only view — Cutting Dress 2'),
            }
          : user?.role === 'leader'
            ? {
                title: L('Input & Upload Cutting', 'Cutting Input & Upload'),
                subtitle: L('Input & upload output section', 'Section output input & upload'),
              }
            : {
                title: L('Input & Upload', 'Input & Upload'),
                subtitle: 'Cutting Dress 2',
              },
    reports: {
      title: L('Laporan Produksi', 'Production Reports'),
      subtitle: L('Rekap Style, No. LOT & Catatan', 'Style summary, LOT No. & logs'),
    },
    attendance: {
      title: L('Absensi Karyawan', 'Employee Attendance'),
      subtitle: 'Cutting Dress 2',
    },
    attendance_recap: {
      title: L('Rekap Absensi Bulanan', 'Monthly Attendance Recap'),
      subtitle: L('Per Bulan • PDF & Excel', 'Monthly • PDF & Excel'),
    },
    skill_matrix: {
      title: L('Matriks Skill Operator', 'Operator Skill Matrix'),
      subtitle: L('Pemetaan keahlian operator Cutting Dress 2', 'Cutting Dress 2 operator skill mapping'),
    },
    settings:
      user && user.role !== 'admin'
        ? {
            title: L('Pengaturan', 'Settings'),
            subtitle: L('Profil, tampilan & bahasa', 'Profile, display & language'),
          }
        : {
            title: L('Pengaturan Sistem', 'System Settings'),
            subtitle: L('Akun, Section, Log, Backup & Tampilan', 'Accounts, Sections, Logs, Backup & Display'),
          },
  }[activeTab];

  const isTvActive = tvMode && activeTab === 'dashboard';

  return (
    <div className="usg-app-bg flex min-h-screen flex-col lg:flex-row">
      {/* Mobile / Tablet Sticky Top Bar */}
      {!isTvActive && (
      <div className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-[#192344] px-3 py-2.5 text-white shadow-md sm:gap-3 sm:px-4 sm:py-3 lg:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Buka menu navigasi"
            className="shrink-0 rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <Menu className="h-5 w-5" />
          </button>
          <img
            src="/logo-usg-light.png?v=2"
            alt="Ungaran Sari Garments"
            className="h-7 w-auto max-w-[145px] shrink object-contain object-left sm:h-9 sm:max-w-[200px]"
          />
        </div>

        {user && (
          <button
            type="button"
            onClick={() =>
              handleSelectTab(
                user.role === 'admin' || user.role === 'manager'
                  ? 'settings'
                  : user.role === 'attendance_leader'
                    ? 'attendance'
                    : 'upload'
              )
            }
            className="flex max-w-[132px] shrink-0 items-center gap-1.5 rounded-full bg-white/12 py-1 pr-2.5 pl-1 text-[11px] font-semibold text-white hover:bg-white/20 sm:max-w-[180px] sm:py-1.5 sm:pr-3 sm:pl-1.5 sm:text-xs"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-500 text-white">
              <UserIcon className="h-3.5 w-3.5" />
            </span>
            <span className="truncate">{user.name}</span>
          </button>
        )}
      </div>
      )}

      {!isTvActive && (
        <Sidebar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          onOpenLogin={() => setLoginOpen(true)}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />
      )}

      <main
        className={`min-w-0 flex-1 overflow-x-hidden ${
          isTvActive
            ? 'flex flex-col px-4 py-3 sm:px-6 lg:h-screen lg:overflow-hidden lg:py-3.5'
            : 'px-4 py-4 sm:px-6 sm:py-5 lg:px-8'
        }`}
      >
        {/* Top Header matching USG Mockup — crisp single-row layout */}
        <header
          className={`flex shrink-0 flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between ${
            isTvActive ? 'mb-3' : 'mb-5 sm:mb-6'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3.5">
            {isTvActive && (
              <>
                <img
                  src="/logo-usg.png"
                  alt="Ungaran Sari Garments"
                  className="h-9 w-auto shrink-0 object-contain dark:hidden"
                />
                <img
                  src="/logo-usg-light.png?v=2"
                  alt="Ungaran Sari Garments"
                  className="hidden h-8 w-auto shrink-0 object-contain dark:block"
                />
                <div className="hidden h-7 w-px bg-slate-200 sm:block" />
              </>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1
                  className={`truncate font-extrabold tracking-tight text-[#172554] ${
                    isTvActive ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
                  }`}
                >
                  {pageMeta.title}
                </h1>
                {activeTab === 'dashboard' && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 shadow-xs">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                    </span>
                    Dress 2
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">
                {pageMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-nowrap">
            {/* Date, Night Mode (guests only) & TV Mode shown on Dashboard only */}
            {activeTab === 'dashboard' && (
              <>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="h-9 cursor-pointer rounded-xl border border-slate-200/80 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs outline-none transition hover:border-blue-300 focus:border-blue-500"
                />

                {/* Night Mode Toggle on Main Dashboard: shown ONLY when logged out (logged-in roles change theme in Settings) */}
                {!user && (
                  <button
                    type="button"
                    onClick={() => setDarkMode((prev) => !prev)}
                    aria-label={
                      darkMode
                        ? L('Aktifkan Mode Terang', 'Switch to Light Mode')
                        : L('Aktifkan Mode Malam', 'Switch to Dark Mode')
                    }
                    title={
                      darkMode
                        ? L('Ganti ke Mode Terang', 'Switch to Light Mode')
                        : L('Ganti ke Mode Malam (Night Mode)', 'Switch to Dark Mode')
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-blue-300"
                  >
                    {darkMode ? (
                      <>
                        <Sun className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span className="hidden sm:inline">{L('Mode Terang', 'Light Mode')}</span>
                      </>
                    ) : (
                      <>
                        <Moon className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                        <span className="hidden sm:inline">{L('Mode Malam', 'Dark Mode')}</span>
                      </>
                    )}
                  </button>
                )}

                {/* TV Fullscreen Toggle on Main Dashboard */}
                <button
                  type="button"
                  onClick={toggleTvMode}
                  aria-label={
                    isTvActive
                      ? L('Keluar Mode TV Fullscreen', 'Exit Fullscreen TV Mode')
                      : L('Tampilkan Mode TV Fullscreen', 'Enter Fullscreen TV Mode')
                  }
                  title={
                    isTvActive
                      ? L('Keluar Mode TV (ESC)', 'Exit TV Mode (ESC)')
                      : L('Layar Penuh untuk TV Monitoring', 'Fullscreen for TV Monitoring')
                  }
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold shadow-xs transition ${
                    isTvActive
                      ? 'bg-[#2F5BE0] text-white hover:bg-blue-700'
                      : 'border border-slate-200/80 bg-white text-slate-700 hover:border-blue-300'
                  }`}
                >
                  {isTvActive ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="hidden sm:inline">{L('Keluar TV', 'Exit TV')}</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                      <span className="hidden sm:inline">{L('Mode TV', 'TV Mode')}</span>
                    </>
                  )}
                </button>
              </>
            )}

            {/* Compact Active User Pill (shown only after signing in & outside TV mode) */}
            {user && !isTvActive && (
              <button
                type="button"
                onClick={() =>
                  handleSelectTab(
                    user.role === 'admin' || user.role === 'manager'
                      ? 'settings'
                      : user.role === 'attendance_leader'
                        ? 'attendance'
                        : 'upload'
                  )
                }
                title={user.name}
                className="hidden h-9 max-w-[165px] items-center gap-2 rounded-full border border-slate-200/80 bg-white py-1 pr-3 pl-1 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-blue-300 lg:flex"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
                  <UserIcon className="h-3.5 w-3.5" />
                </span>
                <span className="truncate">{user.name}</span>
              </button>
            )}
          </div>
        </header>

        {idleLoggedOut && (
          <div className="usg-fade-up mb-4 flex items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-blue-900 shadow-xs">
            <span className="flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-[#2F5BE0]" />
              <span>
                {L(
                  `Sesi login berakhir otomatis karena tidak ada aktivitas selama ${idleLoggedOutMin || 10} menit.`,
                  `Your session was automatically signed out after ${idleLoggedOutMin || 10} minutes of inactivity.`
                )}
              </span>
            </span>
            <button
              type="button"
              onClick={clearIdleNotice}
              aria-label={L('Tutup', 'Close')}
              className="rounded-lg p-1 text-blue-600 hover:bg-blue-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {apiError && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            {apiError}
          </div>
        )}

        <div
          key={activeTab}
          className={isTvActive ? 'usg-fade-up flex min-h-0 flex-1 flex-col' : 'usg-fade-up'}
        >
        <Suspense fallback={<ViewFallback />}>
        {activeTab === 'dashboard' && (
          <div className={isTvActive ? 'flex min-h-0 flex-1 flex-col' : ''}>
            <DashboardView
              data={dashboardData}
              loading={loadingDash}
              selectedDate={selectedDate}
              range={range}
              onRangeChange={setRange}
              onSelectSectionDetail={handleOpenSectionDetail}
              onGoToAttendance={() => handleSelectTab('attendance')}
              tvMode={isTvActive}
            />
          </div>
        )}

        {activeTab === 'upload' &&
          (user?.role === 'ppic' ? (
            <PlanCutView
              sections={sections}
              selectedDate={selectedDate}
              onUsePlanInSection={handleUsePlanInSection}
              onOpenLogin={() => setLoginOpen(true)}
              onDataMutated={fetchDashboard}
            />
          ) : user?.role === 'manager' ? (
            <div className="space-y-4">
              <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs">
                <button
                  type="button"
                  onClick={() => setManagerUploadTab('cutting')}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    managerUploadTab === 'cutting'
                      ? 'bg-[#2F5BE0] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {L('Input Output Cutting (Mode Lihat)', 'Cutting Output Input (View Only)')}
                </button>
                <button
                  type="button"
                  onClick={() => setManagerUploadTab('plancut')}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    managerUploadTab === 'plancut'
                      ? 'bg-[#2F5BE0] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {L('Plan Cut & Target WIP (Mode Lihat)', 'Plan Cut & WIP Target (View Only)')}
                </button>
              </div>

              {managerUploadTab === 'cutting' ? (
                <UploadInputView
                  sections={sections}
                  selectedDate={selectedDate}
                  initialSectionId={focusedSectionId}
                  initialPlanCut={focusedPlanCut}
                  onOpenLogin={() => setLoginOpen(true)}
                  onGoToSettings={() => setActiveTab('settings')}
                  onDataMutated={fetchDashboard}
                />
              ) : (
                <PlanCutView
                  sections={sections}
                  selectedDate={selectedDate}
                  onUsePlanInSection={handleUsePlanInSection}
                  onOpenLogin={() => setLoginOpen(true)}
                  onDataMutated={fetchDashboard}
                />
              )}
            </div>
          ) : (
            <UploadInputView
              sections={sections}
              selectedDate={selectedDate}
              initialSectionId={focusedSectionId}
              initialPlanCut={focusedPlanCut}
              onOpenLogin={() => setLoginOpen(true)}
              onGoToSettings={() => setActiveTab('settings')}
              onDataMutated={fetchDashboard}
            />
          ))}

        {activeTab === 'reports' && (
          <ReportsView
            sections={sections}
            initialSectionId={reportSectionFilter}
            onDataMutated={fetchDashboard}
          />
        )}

        {activeTab === 'attendance' && (
          <AttendanceView
            sections={attendanceSections.length > 0 ? attendanceSections : sections}
            initialDate={attendanceJumpDate}
            initialSectionId={attendanceJumpSectionId}
            onOpenLogin={() => setLoginOpen(true)}
            onOpenRecap={() => handleSelectTab('attendance_recap')}
            onDirtyChange={setAttendanceDirty}
          />
        )}

        {activeTab === 'attendance_recap' && (
          <AttendanceRecapView
            sections={attendanceSections.length > 0 ? attendanceSections : sections}
            onOpenDateInAttendance={(dateStr, secId) => {
              setAttendanceJumpDate(dateStr);
              setAttendanceJumpSectionId(secId || null);
              setActiveTab('attendance');
            }}
          />
        )}

        {activeTab === 'skill_matrix' && (
          <SkillMatrixView
            sections={attendanceSections.length > 0 ? attendanceSections : sections}
            onOpenLogin={() => setLoginOpen(true)}
            onDirtyChange={setSkillDirty}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            sections={sections}
            attendanceSections={attendanceSections}
            selectedDate={selectedDate}
            darkMode={darkMode}
            onChangeDarkMode={setDarkMode}
            textSize={textSize}
            onChangeTextSize={setTextSize}
            onOpenLogin={() => setLoginOpen(true)}
            onDataMutated={() => {
              fetchMeta();
              fetchDashboard();
            }}
          />
        )}
        </Suspense>
        </div>
      </main>

      {detailSectionCard && (
        <Suspense fallback={null}>
          <SectionDetailModal
            sectionCard={detailSectionCard}
            selectedDate={selectedDate}
            range={range}
            onClose={() => setDetailSectionCard(null)}
            onGoToUpload={handleGoToUploadFromDetail}
            onGoToReports={handleGoToReportsFromDetail}
            onDataMutated={fetchDashboard}
          />
        </Suspense>
      )}

      {loginOpen && (
        <Suspense fallback={null}>
          <LoginModal
            open={loginOpen}
            onClose={() => setLoginOpen(false)}
            onSuccess={(loggedUser) => {
              if (loggedUser?.role === 'leader' || loggedUser?.role === 'ppic') {
                setActiveTab('upload');
              } else if (loggedUser?.role === 'attendance_leader') {
                setActiveTab('attendance');
              } else if (loggedUser?.role === 'admin' || loggedUser?.role === 'manager') {
                setActiveTab('dashboard');
              }
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <ConfirmProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </ConfirmProvider>
    </LanguageProvider>
  );
}
