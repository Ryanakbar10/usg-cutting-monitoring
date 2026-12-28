import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export default function LoginModal({ open, onClose, onSuccess }) {
  const { user, login } = useAuth();
  const { L } = useLanguage();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inFlightRef = useRef(false);

  // Always reset state when modal opens or closes
  useEffect(() => {
    setPassword('');
    setShowPassword(false);
    setError('');
    setSubmitting(false);
    inFlightRef.current = false;
  }, [open]);

  // Safety guard: immediately close modal the instant user becomes logged in
  useEffect(() => {
    if (open && user) {
      inFlightRef.current = false;
      setSubmitting(false);
      onClose?.();
    }
  }, [open, user, onClose]);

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
      onClose?.();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          L(
            'Password salah. Periksa kembali password Anda.',
            'Wrong password. Please check your password and try again.'
          )
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  // Auto-login once user pauses after typing a PIN/password (>= 4 chars)
  useEffect(() => {
    if (!open || user) return;
    const trimmed = password.trim();
    if (trimmed.length < 4) return;

    const timer = setTimeout(() => {
      performLogin(trimmed, { silent: false });
    }, 550);

    return () => clearTimeout(timer);
  }, [password, open, user]);

  if (!open || user) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    performLogin(password, { silent: false });
  };

  const filledCount = Math.min(4, password.trim().length);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="usg-modal-in w-full max-w-md overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl"
      >
        {/* Brand Navy Top Header */}
        <div className="relative overflow-hidden bg-gradient-to-r from-[#131C3A] via-[#192344] to-[#1E3A8A] px-6 py-5 text-white">
          <div className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full bg-amber-400/20 blur-2xl" />
          <div className="relative z-10 flex items-start justify-between gap-3">
            <div>
              <img
                src="/logo-usg-light.png?v=2"
                alt="Busana Apparel Group — Ungaran Sari Garments"
                className="h-9 object-contain"
              />
              <div className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-200">
                <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
                <span>Cutting Monitoring System — Dress 2</span>
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="rounded-xl bg-white/10 p-1.5 text-slate-200 transition hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Form Body */}
        <div className="p-6">
          <h2 className="text-lg font-extrabold text-slate-900">
            {L('Masuk ke Sistem', 'Sign In')}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {L('Masukkan password akses Anda.', 'Enter your access password.')}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">Password</label>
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
                <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
                  placeholder={L('Masukkan password...', 'Enter password...')}
                  className={`w-full rounded-2xl border py-3 pr-10 pl-10 text-sm font-semibold tracking-widest text-slate-900 outline-none transition placeholder:font-normal placeholder:tracking-normal focus:bg-white focus:ring-4 ${
                    error
                      ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/15'
                      : 'border-slate-200 bg-slate-50/70 focus:border-blue-500 focus:ring-blue-500/10'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  tabIndex={-1}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#3B6CF5] to-[#2F5BE0] py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-105 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{L('Memverifikasi...', 'Verifying...')}</span>
                </>
              ) : (
                <>
                  <span>{L('Masuk Sekarang', 'Sign In Now')}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
