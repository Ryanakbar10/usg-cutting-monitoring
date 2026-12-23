import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';

/**
 * Compact, searchable dropdown combobox designed for fast Style / PO / LOT lookup.
 * Supports multi-word case-insensitive search (e.g. "DWX croissant" or "WSB 001").
 */
export default function SearchableSelect({
  options = [],
  value = '',
  onChange,
  placeholder = 'Ketik Style, Color, PO, atau No. LOT...',
  emptyText = 'Tidak ada data yang cocok.',
  accent = 'blue', // 'blue' | 'emerald'
}) {
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedOption = useMemo(
    () => options.find((o) => String(o.value) === String(value)) || null,
    [options, value]
  );

  // Sync displayed text with selected option when closed
  useEffect(() => {
    if (!open) {
      setQuery(selectedOption ? selectedOption.selectedLabel || selectedOption.title : '');
    }
  }, [selectedOption, open]);

  // Close when clicking outside
  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filtered = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (!tokens.length) return options;

    return options.filter((opt) => {
      const hay = String(opt.searchText || `${opt.title || ''} ${opt.subtitle || ''}`).toLowerCase();
      return tokens.every((tk) => hay.includes(tk));
    });
  }, [options, query]);

  const borderClass =
    accent === 'emerald'
      ? 'border-emerald-200 focus-within:border-emerald-500 focus-within:ring-emerald-100'
      : 'border-blue-200 focus-within:border-blue-500 focus-within:ring-blue-100';

  const activeItemClass =
    accent === 'emerald'
      ? 'bg-emerald-50 text-emerald-950'
      : 'bg-blue-50 text-blue-950';

  const handleSelect = (opt) => {
    onChange?.(opt.value, opt);
    setQuery(opt.selectedLabel || opt.title);
    setOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange?.('', null);
    setQuery('');
    setOpen(true);
    inputRef.current?.focus();
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div
        className={`flex items-center rounded-xl border bg-white px-3 py-2 transition focus-within:ring-2 ${borderClass}`}
      >
        <Search className="mr-2 h-4 w-4 shrink-0 text-slate-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            if (selectedOption && query === (selectedOption.selectedLabel || selectedOption.title)) {
              setQuery('');
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
            } else if (e.key === 'Enter' && open && filtered.length === 1) {
              e.preventDefault();
              handleSelect(filtered[0]);
            }
          }}
          className="w-full bg-transparent text-xs font-semibold text-slate-800 outline-none placeholder:font-normal placeholder:text-slate-400"
        />
        {(query || value) && (
          <button
            type="button"
            onClick={handleClear}
            title="Hapus pilihan / cari ulang"
            className="ml-1 rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setOpen((v) => !v);
            if (!open) inputRef.current?.focus();
          }}
          className="ml-1 text-slate-400 hover:text-slate-600"
        >
          <ChevronDown
            className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {open && (
        <div className="absolute right-0 left-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {filtered.length === 0 ? (
            <div className="px-3.5 py-4 text-center text-xs text-slate-400">
              {query.trim()
                ? `Tidak ada Style / LOT yang cocok dengan "${query.trim()}".`
                : emptyText}
            </div>
          ) : (
            filtered.map((opt) => {
              const isSelected = String(opt.value) === String(value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(opt);
                  }}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:bg-slate-50 ${
                    isSelected ? activeItemClass : 'text-slate-800'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {opt.prefixBadge && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                          {opt.prefixBadge}
                        </span>
                      )}
                      <span className="truncate text-xs font-bold text-slate-900">
                        {opt.title}
                      </span>
                    </div>
                    {opt.subtitle && (
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">{opt.subtitle}</p>
                    )}
                  </div>
                  {opt.rightBadge && (
                    <span
                      className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                        opt.rightBadgeTone === 'emerald'
                          ? 'bg-emerald-100 text-emerald-800'
                          : opt.rightBadgeTone === 'amber'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {opt.rightBadge}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
