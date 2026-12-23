import {
  BarChart3,
  LayoutGrid,
  LogOut,
  Settings,
  ShieldCheck,
  UploadCloud,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen = false,
  onCloseMobile,
}) {
  const { user, logout } = useAuth();

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
    { id: 'upload', label: 'Input & Upload', icon: UploadCloud },
    { id: 'reports', label: 'Laporan', icon: BarChart3 },
    { id: 'settings', label: 'Pengaturan', icon: Settings },
  ];

  const handleSelect = (id) => {
    onSelectTab(id);
    onCloseMobile?.();
  };

  const sidebarContent = (
    <div className="relative flex h-full w-64 flex-col justify-between overflow-y-auto bg-[#192344] text-white select-none lg:w-60">
      <div>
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

        {/* Navigation Links */}
        <nav className="space-y-1.5 px-3.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-[#3B6CF5] to-[#2F5BE0] text-white shadow-lg shadow-blue-900/40'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}

          {/* Logout Action: shown ONLY while logged in; disappears automatically after logout */}
          {user && (
            <button
              type="button"
              onClick={() => {
                logout();
                onCloseMobile?.();
              }}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-300 transition-all hover:bg-rose-500/15 hover:text-rose-200"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Keluar</span>
            </button>
          )}
        </nav>

        {/* Active Session Pill */}
        {user && (
          <div className="mx-3.5 mt-6 rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span className="truncate">{user.name}</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              {user.role === 'admin'
                ? 'Admin Sistem (Pengaturan)'
                : user.role === 'ppic'
                  ? 'Petugas WIP & Plan Cut'
                  : user.role === 'leader'
                    ? 'Petugas Input Cutting (Semua Section)'
                    : 'Viewer (Read-Only)'}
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
    </>
  );
}
