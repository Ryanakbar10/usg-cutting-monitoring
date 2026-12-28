import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Info, Trash2, X } from 'lucide-react';
import { useLanguage } from './LanguageContext';

const ConfirmContext = createContext({
  confirm: () => Promise.resolve(false),
});

export function ConfirmProvider({ children }) {
  const { L } = useLanguage();
  const [dialog, setDialog] = useState(null);
  const resolverRef = useRef(null);

  const closeWith = useCallback((result) => {
    setDialog(null);
    if (resolverRef.current) {
      const resolve = resolverRef.current;
      resolverRef.current = null;
      resolve(result);
    }
  }, []);

  const confirm = useCallback((options) => {
    const normalized =
      typeof options === 'string'
        ? { message: options }
        : options || {};

    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setDialog({
        title: normalized.title || '',
        message: normalized.message || '',
        confirmText: normalized.confirmText || '',
        cancelText: normalized.cancelText || '',
        tone: normalized.tone || 'warning', // 'warning' | 'danger' | 'info'
      });
    });
  }, []);

  useEffect(() => {
    if (!dialog) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeWith(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog, closeWith]);

  const tone = dialog?.tone || 'warning';
  const isDanger = tone === 'danger';
  const isWarning = tone === 'warning';

  const ToneIcon = isDanger ? Trash2 : isWarning ? AlertTriangle : Info;
  const iconBoxCls = isDanger
    ? 'bg-rose-50 text-rose-600 ring-8 ring-rose-50/70'
    : 'bg-blue-50 text-[#2F5BE0] ring-8 ring-blue-50/70';

  const cancelBtnCls = isWarning
    ? 'flex-1 rounded-xl bg-[#2F5BE0] px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700'
    : 'flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100';

  const confirmBtnCls = isDanger
    ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/20 hover:bg-rose-700'
    : isWarning
      ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
      : 'bg-[#2F5BE0] text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700';

  const topAccentCls = isDanger
    ? 'from-rose-500 to-rose-600'
    : 'from-[#192344] via-[#1E3A8A] to-[#2F5BE0]';

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      {children}

      {dialog && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => closeWith(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="usg-modal-in relative w-full max-w-sm overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl"
          >
            {/* Brand top accent bar */}
            <div className={`h-1.5 w-full bg-gradient-to-r ${topAccentCls}`} />

            <button
              type="button"
              onClick={() => closeWith(false)}
              aria-label={L('Tutup', 'Close')}
              className="absolute top-4 right-4 rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="px-6 pt-6 pb-5 text-center">
              <div
                className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl ${iconBoxCls}`}
              >
                <ToneIcon className="h-6 w-6" />
              </div>

              <h3 className="text-base font-extrabold text-slate-900">
                {dialog.title ||
                  (isDanger
                    ? L('Konfirmasi Hapus', 'Confirm Deletion')
                    : L('Konfirmasi', 'Confirmation'))}
              </h3>

              {dialog.message && (
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  {dialog.message}
                </p>
              )}

              <div className="mt-6 flex items-center gap-2.5">
                <button
                  type="button"
                  autoFocus={isWarning}
                  onClick={() => closeWith(false)}
                  className={cancelBtnCls}
                >
                  {dialog.cancelText || L('Batal', 'Cancel')}
                </button>
                <button
                  type="button"
                  autoFocus={!isWarning}
                  onClick={() => closeWith(true)}
                  className={`flex-1 rounded-xl px-4 py-2.5 text-xs font-bold transition ${confirmBtnCls}`}
                >
                  {dialog.confirmText ||
                    (isDanger ? L('Ya, Hapus', 'Yes, Delete') : L('Lanjutkan', 'Continue'))}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  return useContext(ConfirmContext);
}
