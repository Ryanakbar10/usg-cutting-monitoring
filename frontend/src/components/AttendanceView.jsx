import { ArrowLeft, CalendarCheck2, Clock } from 'lucide-react';

export default function AttendanceView({ onBackToDashboard }) {
  return (
    <div className="mx-auto max-w-2xl py-6 sm:py-10">
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="border-b border-slate-100 bg-gradient-to-r from-[#192344] to-[#26386B] px-6 py-5 text-white">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/12 ring-1 ring-white/15">
              <CalendarCheck2 className="h-6 w-6 text-emerald-300" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-amber-200 uppercase">
                <Clock className="h-3 w-3" />
                Segera Hadir
              </span>
              <h2 className="mt-1 text-base font-extrabold sm:text-lg">
                Modul Absensi — Cutting Dress 2
              </h2>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-6 text-center sm:p-8">
          <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-600 sm:text-sm">
            Halaman pencatatan dan rekap absensi karyawan Cutting Dress 2 sedang dalam tahap
            penyusunan format bersama mentor dan akan segera diaktifkan di menu ini.
          </p>

          <div className="pt-2">
            <button
              type="button"
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2F5BE0] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Dashboard
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
