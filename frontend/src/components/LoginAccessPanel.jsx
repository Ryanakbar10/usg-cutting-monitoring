import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginAccessPanel({
  title = 'Masuk ke Sistem Produksi',
  subtitle = 'Ketik sandi akses Anda — sistem otomatis mengenali peran & langsung membuka akses.',
  onSuccess,
}) {
  const { user, login } = useAuth();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inFlightRef = useRef(false);

  const performLogin = async (rawPin, { silent = false } = {}) => {
    const trimmed = rawPin.trim();
    if (!trimmed || inFlightRef.current) return;

    inFlightRef.current = true;
    setSubmitting(true);
    if (!silent) {
      setError('');
    }

    try {
      const loggedInUser = await login(trimmed);
      setPassword('');
      setError('');
      onSuccess?.(loggedInUser);
    } catch (err) {
      setError(err.response?.data?.message || 'Password salah. Periksa kembali password Anda.');
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  // Auto-login once user pauses after typing >= 4 characters
  useEffect(() => {
    if (user) return;
    const trimmed = password.trim();
    if (trimmed.length < 4) return;

    const timer = setTimeout(() => {
      performLogin(trimmed, { silent: false });
    }, 550);

    return () => clearTimeout(timer);
  }, [password, user]);

  if (user) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    performLogin(password, { silent: false });
  };

  const filledCount = Math.min(4, password.trim().length);

  return (
    <div className="mx-auto my-6 max-w-md overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xl shadow-slate-900/5 sm:my-10">
      {/* Subtle Top Gradient Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#192344] via-[#2F5BE0] to-[#F59E0B]" />

      <div className="p-6 sm:p-8">
        <div className="text-center">
          <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-100 text-[#2F5BE0] ring-4 ring-blue-50/70">
            <KeyRound className="h-6 w-6" />
          </div>

          <h3 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">{title}</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{subtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">Sandi Akses</label>
              {/* Live 4-dot PIN Progress Indicator */}
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {[0, 1, 2, 3].map((idx) => (
                  <span
                    key={idx}
                    className={`h-2 w-2 rounded-full transition-all ${
                      idx < filledCount ? 'scale-110 bg-[#2F5BE0]' : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoFocus
                autoComplete="off"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Ketik sandi akses Anda..."
                className={`w-full rounded-2xl border py-3.5 pr-11 pl-11 text-sm font-semibold tracking-widest text-slate-900 outline-none transition placeholder:font-normal placeholder:tracking-normal focus:bg-white focus:ring-4 ${
                  error
                    ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/15'
                    : 'border-slate-200 bg-slate-50/70 focus:border-blue-500 focus:ring-blue-500/10'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                tabIndex={-1}
                aria-label={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                className="absolute top-1/2 right-3.5 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#3B6CF5] to-[#2F5BE0] py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Memverifikasi Sandi...</span>
              </>
            ) : (
              <>
                <span>Masuk Sekarang</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            <span>Akses tervalidasi otomatis — Cutting Dress 2</span>
          </div>
        </form>
      </div>
    </div>
  );
}
