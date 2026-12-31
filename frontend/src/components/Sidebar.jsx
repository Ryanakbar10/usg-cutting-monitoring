import { useState } from 'react';
import {
  Award,
  BarChart3,
  CalendarRange,
  ChevronRight,
  LayoutGrid,
  LogIn,
  LogOut,
  MonitorDown,
  PlusCircle,
  Settings,
  Share,
  ShieldCheck,
  Smartphone,
  UploadCloud,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePwaInstall } from '../hooks/usePwaInstall';

export default function Sidebar({
  activeTab,
  onSelectTab,
  onOpenLogin,
  mobileOpen = false,
  onCloseMobile,
}) {
  const { user, logout } = useAuth();
  const { L } = useLanguage();
  const { isInstalled, installing, platform, triggerInstall } = usePwaInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  const canSeeUploadMenu =
    user?.role === 'leader' || user?.role === 'ppic' || user?.role === 'manager';

  const productionItems = [
    { id: 'dashboard', label: L('Dashboard', 'Dashboard'), icon: LayoutGrid },
    ...(canSeeUploadMenu
      ? [{ id: 'upload', label: L('Input & Upload', 'Input & Upload'), icon: UploadCloud }]
      : []),
    { id: 'reports', label: L('Laporan', 'Reports'), icon: BarChart3 },
  ];

  const attendanceItems = [
    { id: 'attendance', label: L('Absensi', 'Attendance'), icon: UserCheck },
    { id: 'attendance_recap', label: L('Rekap Bulanan', 'Monthly Recap'), icon: CalendarRange },
  ];

  const skillItems = [
    { id: 'skill_matrix', label: L('Matriks Skill', 'Skill Matrix'), icon: Award },
  ];

  const systemItems = [
    { id: 'settings', label: L('Pengaturan', 'Settings'), icon: Settings },
  ];

  const handleSelect = (id) => {
    onSelectTab(id);
    onCloseMobile?.();
  };

  const renderNavButton = (item) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelect(item.id)}
        className={`group relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
          isActive
            ? 'bg-gradient-to-r from-[#3B6CF5] to-[#2F5BE0] text-white shadow-lg shadow-blue-600/35 ring-1 ring-white/15'
            : 'text-slate-300 hover:bg-white/8 hover:text-white'
        }`}
      >
        {isActive && (
          <span className="absolute top-2 bottom-2 left-1 w-1 rounded-full bg-white/90 shadow-xs" />
        )}
        <Icon
          className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
            isActive ? 'scale-105' : 'group-hover:translate-x-0.5'
          }`}
        />
        <span>{item.label}</span>
      </button>
    );
  };

  const handleInstallClick = async () => {
    const res = await triggerInstall();
    if (res.outcome === 'manual_guide') {
      onCloseMobile?.();
      setGuideOpen(true);
    } else if (res.outcome === 'accepted') {
      onCloseMobile?.();
    }
  };

  const sidebarContent = (
    <div className="usg-sidebar-bg relative flex h-full w-64 flex-col justify-between overflow-y-auto text-white select-none lg:w-60">
      {/* Subtle top ambient brand glow */}
      <div className="pointer-events-none absolute -top-12 left-1/2 h-36 w-48 -translate-x-1/2 rounded-full bg-blue-500/18 blur-3xl" />
      <div className="relative z-10">
        {/* Close button on mobile drawer */}
        <div className="flex items-center justify-end px-4 pt-3 lg:hidden">
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Official Brand Logo: Busana Apparel Group — Ungaran Sari Garments */}
        <div className="px-3 pt-4 pb-5 lg:pt-6">
          <img
            src="/logo-usg-light.png?v=2"
            alt="Busana Apparel Group — Ungaran Sari Garments"
            className="mx-auto h-auto w-full max-w-[220px] object-contain"
          />
          <p className="mt-2.5 text-center text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            Cutting Monitoring System
          </p>
        </div>

        {/* Grouped Navigation Links */}
        <nav className="space-y-4 px-3.5">
          {/* Group 1: PRODUKSI */}
          <div>
            <p className="px-3 pb-1.5 text-[10px] font-bold tracking-widest text-slate-400/80 uppercase">
              {L('Produksi', 'Production')}
            </p>
            <div className="space-y-1">{productionItems.map(renderNavButton)}</div>
          </div>

          {/* Group 2: KEHADIRAN */}
          <div>
            <p className="px-3 pb-1.5 text-[10px] font-bold tracking-widest text-slate-400/80 uppercase">
              {L('Kehadiran', 'Attendance')}
            </p>
            <div className="space-y-1">{attendanceItems.map(renderNavButton)}</div>
          </div>

          {/* Group 3: SKILL */}
          <div>
            <p className="px-3 pb-1.5 text-[10px] font-bold tracking-widest text-slate-400/80 uppercase">
              Skill
            </p>
            <div className="space-y-1">{skillItems.map(renderNavButton)}</div>
          </div>

          {/* Group 4: SISTEM */}
          <div>
            <p className="px-3 pb-1.5 text-[10px] font-bold tracking-widest text-slate-400/80 uppercase">
              {L('Sistem', 'System')}
            </p>
            <div className="space-y-1.5">
              {/* Revisi #4: Pengaturan ONLY shown when logged in; show Login button when logged out */}
              {user ? (
                systemItems.map(renderNavButton)
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile?.();
                    onOpenLogin?.();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 transition-all hover:bg-blue-500/20 hover:text-white"
                >
                  <LogIn className="h-4 w-4 shrink-0 text-blue-300" />
                  <span>{L('Masuk / Login', 'Sign In')}</span>
                </button>
              )}

              {/* Install Shortcut to Home Screen (PWA) — inside Sistem; auto-hides when installed */}
              {!isInstalled && (
                <button
                  type="button"
                  disabled={installing}
                  onClick={handleInstallClick}
                  title={L(
                    'Pasang pintasan USG Cutting di layar utama HP / PC',
                    'Install USG Cutting shortcut to your home screen'
                  )}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/12 px-3.5 py-2.5 text-left text-xs font-semibold text-emerald-200 transition-all hover:border-emerald-400/45 hover:bg-emerald-500/22 hover:text-white disabled:opacity-60"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <PlusCircle className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span className="truncate">
                      {installing ? L('Memasang...', 'Installing...') : L('Pasang Aplikasi', 'Install App')}
                    </span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                </button>
              )}

              {/* Logout Action: shown ONLY while logged in; disappears automatically after logout */}
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    onCloseMobile?.();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 transition-all hover:bg-rose-500/15 hover:text-rose-200"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>{L('Keluar', 'Sign Out')}</span>
                </button>
              )}
            </div>
          </div>
        </nav>

        {/* Active Session Pill */}
        {user && (
          <div className="mx-3.5 mt-6 rounded-xl border border-white/12 bg-white/[0.06] p-3 backdrop-blur-xs">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              <span className="truncate">{user.name}</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              {user.role === 'admin'
                ? L('Admin Sistem (Pengaturan)', 'System Admin (Settings)')
                : user.role === 'manager'
                  ? L('Manager (Akses Lihat Semua)', 'Manager (View-Only All)')
                  : user.role === 'ppic'
                    ? L('Petugas WIP & Plan Cut', 'WIP & Plan Cut Officer')
                    : user.role === 'leader'
                      ? L('Petugas Input Cutting (Semua Section)', 'Cutting Input Officer (All Sections)')
                      : L(
                          `Leader Absensi (${user.section?.name || 'Section'})`,
                          `Attendance Leader (${user.section?.name || 'Section'})`
                        )}
            </p>
          </div>
        )}
      </div>

      {/* Subtle Sewing Machine Silhouette at Bottom */}
      <div className="pointer-events-none px-4 pb-4 opacity-15">
        <svg viewBox="0 0 180 110" className="h-24 w-full text-slate-300" fill="currentColor">
          <path d="M22 92h136v12H22z" />
          <path d="M126 30h24v62h-24z" />
          <path d="M38 30h102v20H62v22H48V50H38z" />
          <circle cx="154" cy="40" r="10" />
          <rect x="44" y="16" width="8" height="14" rx="2" />
          <rect x="52" y="72" width="4" height="16" />
        </svg>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile & Tablet Slide-Over Drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden ${
          mobileOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div
          onClick={onCloseMobile}
          className={`absolute inset-0 bg-slate-950/55 backdrop-blur-xs transition-opacity duration-200 ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <div
          className={`relative h-full w-64 shadow-2xl transition-transform duration-200 ease-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {sidebarContent}
        </div>
      </div>

      {/* Fallback Manual Install Guide Modal (iOS Safari / browsers without instant prompt) */}
      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setGuideOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-[#192344] px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <img
                  src="/icon-192.png"
                  alt="USG Cutting"
                  className="h-10 w-10 rounded-xl border border-white/15 shadow-xs"
                />
                <div>
                  <h3 className="text-sm font-bold">Pasang Aplikasi di Layar Utama</h3>
                  <p className="text-[11px] text-slate-300">USG Cutting Monitoring — Dress 2</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Tutup panduan"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-5 text-xs text-slate-600">
              {platform === 'ios' ? (
                <>
                  <p className="flex items-center gap-2 font-semibold text-slate-800">
                    <Smartphone className="h-4 w-4 text-blue-600" />
                    Cara pasang di iPhone / iPad (Safari):
                  </p>
                  <ol className="list-decimal space-y-2 pl-5 leading-relaxed">
                    <li>
                      Ketuk ikon <strong>Bagikan (Share)</strong>{' '}
                      <Share className="mx-0.5 inline h-3.5 w-3.5 text-blue-600" /> di bagian bawah
                      layar Safari.
                    </li>
                    <li>
                      Geser ke bawah lalu pilih <strong>&ldquo;Tambah ke Layar Utama&rdquo;</strong>{' '}
                      (<em>Add to Home Screen</em>).
                    </li>
                    <li>
                      Ketuk <strong>Tambah (Add)</strong> di pojok kanan atas — ikon{' '}
                      <strong>USG Cutting</strong> langsung muncul di layar utama!
                    </li>
                  </ol>
                </>
              ) : platform === 'android' ? (
                <>
                  <p className="flex items-center gap-2 font-semibold text-slate-800">
                    <Smartphone className="h-4 w-4 text-emerald-600" />
                    Cara pasang di HP Android (Chrome / Edge):
                  </p>
                  <ol className="list-decimal space-y-2 pl-5 leading-relaxed">
                    <li>
                      Ketuk ikon <strong>menu titik tiga (⋮)</strong> di pojok kanan atas browser.
                    </li>
                    <li>
                      Pilih <strong>&ldquo;Tambahkan ke layar utama&rdquo;</strong> atau{' '}
                      <strong>&ldquo;Instal aplikasi&rdquo;</strong>.
                    </li>
                    <li>
                      Ketuk <strong>Instal</strong> — pintasan <strong>USG Cutting</strong> langsung
                      terpasang di layar utama HP.
                    </li>
                  </ol>
                </>
              ) : (
                <>
                  <p className="flex items-center gap-2 font-semibold text-slate-800">
                    <MonitorDown className="h-4 w-4 text-blue-600" />
                    Cara pasang di Laptop / PC (Chrome / Edge):
                  </p>
                  <ol className="list-decimal space-y-2 pl-5 leading-relaxed">
                    <li>
                      Klik ikon <strong>Instal Aplikasi</strong> di ujung kanan kolom alamat (URL
                      bar) browser, atau klik menu <strong>⋮</strong> →{' '}
                      <strong>Cast, save, and share</strong> → <strong>Install page as app</strong>.
                    </li>
                    <li>
                      Klik <strong>Install</strong> — pintasan <strong>USG Cutting</strong> akan
                      muncul di Desktop &amp; Start Menu seperti aplikasi biasa.
                    </li>
                  </ol>
                </>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="rounded-xl bg-[#2F5BE0] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Mengerti
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
