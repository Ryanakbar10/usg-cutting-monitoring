import { useCallback, useEffect, useState } from 'react';
import { Maximize2, Menu, Minimize2, Moon, Sun, User as UserIcon } from 'lucide-react';
import api from './api/client';
import { AuthProvider, useAuth } from './context/AuthContext';
import AttendanceRecapView from './components/AttendanceRecapView';
import AttendanceView from './components/AttendanceView';
import DashboardView from './components/DashboardView';
import LoginModal from './components/LoginModal';
import PlanCutView from './components/PlanCutView';
import ReportsView from './components/ReportsView';
import SectionDetailModal from './components/SectionDetailModal';
import SettingsView from './components/SettingsView';
import Sidebar from './components/Sidebar';
import UploadInputView from './components/UploadInputView';
import { getTodayISO } from './utils/formatters';

function AppShell() {
  const { user } = useAuth();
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
    setActiveTab('upload');
  };

  const handleGoToReportsFromDetail = (secId) => {
    setDetailSectionCard(null);
    setReportSectionFilter(String(secId));
    setActiveTab('reports');
  };

  const handleUsePlanInSection = (plan) => {
    setFocusedPlanCut(plan);
    if (!user) {
      setLoginOpen(true);
      return;
    }
    setActiveTab('upload');
  };

  // If user logs out while viewing Pengaturan or Input & Upload, return cleanly to Dashboard (read-only)
  useEffect(() => {
    if (!user && (activeTab === 'settings' || activeTab === 'upload')) {
      setActiveTab('dashboard');
    }
  }, [user, activeTab]);

  const pageMeta = {
    dashboard: {
      title: 'Production Dashboard',
      subtitle: 'Ungaran Sari Garments — Cutting Dress 2',
    },
    upload:
      user?.role === 'ppic'
        ? {
            title: 'Plan Cut & Target WIP',
            subtitle: 'Jadwal Potong Harian & Target Bulanan — Cutting Dress 2',
          }
        : user?.role === 'manager'
          ? {
              title: 'Input Cutting, Plan Cut & WIP (Mode Lihat)',
              subtitle: 'Pantau Input Output Cutting, Jadwal Plan Cut & Target WIP — Cutting Dress 2',
            }
          : user?.role === 'leader'
            ? {
                title: 'Input & Upload — Cutting',
                subtitle: 'Input, upload Excel/ODS & edit seluruh section — Cutting Dress 2',
              }
            : {
                title: 'Input & Upload Data',
                subtitle: 'Masuk dengan sandi Petugas Input Cutting atau Petugas WIP & Plan Cut',
              },
    reports: {
      title: 'Laporan Produksi',
      subtitle: 'Rekap per Style, No. LOT, Panel & Catatan — Cutting Dress 2',
    },
    attendance: {
      title: 'Absensi Karyawan',
      subtitle: 'Absensi Harian, Grafik & Daftar Operator — Cutting Dress 2',
    },
    attendance_recap: {
      title: 'Rekap Absensi Bulanan',
      subtitle: 'Matriks Tanggal 1–31, Preview & Download PDF / Excel — Cutting Dress 2',
    },
    settings:
      user && user.role !== 'admin'
        ? {
            title: 'Informasi Akun',
            subtitle: 'Detail Akun & Wewenang Akses — Cutting Dress 2',
          }
        : {
            title: 'Pengaturan Sistem',
            subtitle: 'Kelola Akun, Section, Log Aktivitas & Backup — Cutting Dress 2',
          },
  }[activeTab];

  const isTvActive = tvMode && activeTab === 'dashboard';

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F7FC] lg:flex-row">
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
            onClick={() => setActiveTab(user.role === 'admin' ? 'settings' : 'upload')}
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
          onSelectTab={setActiveTab}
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
              <h1
                className={`truncate font-extrabold tracking-tight text-[#172554] ${
                  isTvActive ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
                }`}
              >
                {pageMeta.title}
              </h1>
              <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">
                {pageMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-nowrap">
            {/* Date, Night Mode & TV Mode shown on Dashboard only */}
            {activeTab === 'dashboard' && (
              <>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="h-9 cursor-pointer rounded-xl border border-slate-200/80 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs outline-none transition hover:border-blue-300 focus:border-blue-500"
                />

                {/* Night Mode Toggle on Main Dashboard */}
                <button
                  type="button"
                  onClick={() => setDarkMode((prev) => !prev)}
                  aria-label={darkMode ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Malam'}
                  title={darkMode ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Malam (Night Mode)'}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-blue-300"
                >
                  {darkMode ? (
                    <>
                      <Sun className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span className="hidden sm:inline">Mode Terang</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                      <span className="hidden sm:inline">Mode Malam</span>
                    </>
                  )}
                </button>

                {/* TV Fullscreen Toggle on Main Dashboard */}
                <button
                  type="button"
                  onClick={toggleTvMode}
                  aria-label={isTvActive ? 'Keluar Mode TV Fullscreen' : 'Tampilkan Mode TV Fullscreen'}
                  title={isTvActive ? 'Keluar Mode TV (ESC)' : 'Layar Penuh untuk TV Monitoring'}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold shadow-xs transition ${
                    isTvActive
                      ? 'bg-[#2F5BE0] text-white hover:bg-blue-700'
                      : 'border border-slate-200/80 bg-white text-slate-700 hover:border-blue-300'
                  }`}
                >
                  {isTvActive ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="hidden sm:inline">Keluar TV</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                      <span className="hidden sm:inline">Mode TV</span>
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
                  setActiveTab(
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

        {apiError && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            {apiError}
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className={isTvActive ? 'flex min-h-0 flex-1 flex-col' : ''}>
            <DashboardView
              data={dashboardData}
              loading={loadingDash}
              selectedDate={selectedDate}
              range={range}
              onRangeChange={setRange}
              onSelectSectionDetail={handleOpenSectionDetail}
              onGoToAttendance={() => setActiveTab('attendance')}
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
                  Input Output Cutting (Mode Lihat)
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
                  Plan Cut &amp; Target WIP (Mode Lihat)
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
            onOpenRecap={() => setActiveTab('attendance_recap')}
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
      </main>

      <SectionDetailModal
        sectionCard={detailSectionCard}
        selectedDate={selectedDate}
        range={range}
        onClose={() => setDetailSectionCard(null)}
        onGoToUpload={handleGoToUploadFromDetail}
        onGoToReports={handleGoToReportsFromDetail}
        onDataMutated={fetchDashboard}
      />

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
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
