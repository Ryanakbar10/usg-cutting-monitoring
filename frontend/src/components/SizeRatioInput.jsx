import { useEffect, useMemo, useState } from 'react';
import { Plus, RotateCcw } from 'lucide-react';
import { formatNumberID } from '../utils/formatters';

export const SIZE_PRESETS = [
  {
    id: 'letter',
    label: 'Huruf',
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'],
  },
  {
    id: 'us',
    label: '0–14',
    sizes: ['0', '2', '4', '6', '8', '10', '12', '14'],
  },
  {
    id: 'eu',
    label: '32–46',
    sizes: ['32', '34', '36', '38', '40', '42', '44', '46'],
  },
  {
    id: 'petite',
    label: 'Petite (P)',
    sizes: ['SXP', '2P', '4P', '6P', '8P', '10P', '12P', '14P'],
  },
  {
    id: 'plus',
    label: 'Plus (X)',
    sizes: ['0X', '1X', '2X', '3X', '4X', '5X'],
  },
];

export const ALL_USG_SIZES = SIZE_PRESETS.flatMap((p) => p.sizes);

/**
 * Parses spreading-sheet strings like "(M:1),(L:1)", "(2:1),(4:2)", "(2P:1),(4P:1)", "(0X:1),(1X:2)"
 * into [{ size: 'M', ratio: 1 }, { size: 'L', ratio: 1 }].
 */
export function parseSizeRatioPairs(raw) {
  const str = String(raw || '').trim();
  if (!str) return [];

  const pairs = [];
  const regex = /\(?\s*([A-Za-z0-9.\-\/]+)\s*[:=]\s*(\d+(?:\.\d+)?)\s*\)?/g;
  let match;
  while ((match = regex.exec(str)) !== null) {
    const size = match[1].trim().toUpperCase();
    const ratio = Number(match[2]);
    if (size && !Number.isNaN(ratio) && ratio > 0) {
      const existing = pairs.find((p) => p.size === size);
      if (existing) {
        existing.ratio = ratio;
      } else {
        pairs.push({ size, ratio });
      }
    }
  }
  return pairs;
}

export function formatSizeRatioPairs(pairs) {
  return pairs
    .filter((p) => p.size && Number(p.ratio) > 0)
    .map((p) => `(${p.size}:${p.ratio})`)
    .join(',');
}

export function getRatioSum(raw) {
  const pairs = parseSizeRatioPairs(raw);
  if (pairs.length > 0) {
    return pairs.reduce((sum, p) => sum + Number(p.ratio || 0), 0);
  }
  const plainNums = String(raw || '')
    .split(/[:,\-\/\s+]+/)
    .map((v) => Number(v.trim()))
    .filter((n) => !Number.isNaN(n) && n > 0);
  return plainNums.reduce((sum, n) => sum + n, 0);
}

export default function SizeRatioInput({ value = '', layer = '', onChange }) {
  const [presetId, setPresetId] = useState('letter');
  const [customSize, setCustomSize] = useState('');
  const [customRatio, setCustomRatio] = useState('1');

  const pairs = useMemo(() => parseSizeRatioPairs(value), [value]);
  const ratioMap = useMemo(() => {
    const m = {};
    pairs.forEach((p) => {
      m[p.size] = p.ratio;
    });
    return m;
  }, [pairs]);

  // Auto-select matching preset tab when pasting/editing existing values
  useEffect(() => {
    if (!pairs.length) return;
    const matchedPreset = SIZE_PRESETS.find((group) =>
      pairs.every((p) => group.sizes.includes(p.size))
    );
    if (matchedPreset) {
      setPresetId(matchedPreset.id);
    }
  }, [pairs.length]);

  const emitPairs = (nextPairs) => {
    const formatted = formatSizeRatioPairs(nextPairs);
    const sizesSummary = nextPairs.map((p) => p.size).join(', ');
    const ratioTotal = nextPairs.reduce((sum, p) => sum + Number(p.ratio || 0), 0);
    onChange?.({
      formatted,
      sizesSummary,
      ratioTotal,
      pairs: nextPairs,
    });
  };

  const handlePresetCellChange = (sizeLabel, rawVal) => {
    const num = Number(rawVal);
    const nextPairs = pairs.filter((p) => p.size !== sizeLabel);
    if (!Number.isNaN(num) && num > 0) {
      nextPairs.push({ size: sizeLabel, ratio: num });
    }
    nextPairs.sort((a, b) => {
      const ia = ALL_USG_SIZES.indexOf(a.size);
      const ib = ALL_USG_SIZES.indexOf(b.size);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.size.localeCompare(b.size);
    });
    emitPairs(nextPairs);
  };

  const handleAddCustom = () => {
    const sz = customSize.trim().toUpperCase();
    const rt = Number(customRatio);
    if (!sz || Number.isNaN(rt) || rt <= 0) return;
    const nextPairs = pairs.filter((p) => p.size !== sz);
    nextPairs.push({ size: sz, ratio: rt });
    emitPairs(nextPairs);
    setCustomSize('');
    setCustomRatio('1');
  };

  const handleRawTextChange = (text) => {
    const parsed = parseSizeRatioPairs(text);
    const sizesSummary = parsed.map((p) => p.size).join(', ');
    const ratioTotal = getRatioSum(text);
    onChange?.({
      formatted: text,
      sizesSummary,
      ratioTotal,
      pairs: parsed,
    });
  };

  const activePreset = SIZE_PRESETS.find((p) => p.id === presetId) || SIZE_PRESETS[0];
  const ratioTotal = pairs.reduce((sum, p) => sum + Number(p.ratio || 0), 0);
  const layerNum = Number(layer || 0);

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:col-span-2">
      {/* Header + 5 USG Size Group Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-800">
          Size &amp; Rasio{' '}
          <span className="font-normal text-slate-500">(Format Spreading Sheet)</span>
        </label>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex flex-wrap rounded-lg bg-slate-200/80 p-0.5 text-[11px] font-semibold">
            {SIZE_PRESETS.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => setPresetId(group.id)}
                className={`rounded-md px-2 py-1 transition ${
                  presetId === group.id ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                {group.label}
              </button>
            ))}
          </div>

          {value && (
            <button
              type="button"
              onClick={() => emitPairs([])}
              title="Reset size & rasio"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Quick Ratio Input Grid */}
      <div
        className={`grid gap-1.5 ${
          activePreset.sizes.length <= 6
            ? 'grid-cols-3 sm:grid-cols-6'
            : activePreset.sizes.length === 7
              ? 'grid-cols-4 sm:grid-cols-7'
              : 'grid-cols-4 sm:grid-cols-8'
        }`}
      >
        {activePreset.sizes.map((sz) => {
          const val = ratioMap[sz] ?? '';
          const active = Number(val) > 0;
          return (
            <div
              key={sz}
              className={`rounded-lg border p-1.5 text-center transition ${
                active
                  ? 'border-blue-400 bg-blue-50/80 ring-1 ring-blue-200'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div
                className={`text-[11px] font-bold ${active ? 'text-blue-700' : 'text-slate-600'}`}
              >
                {sz}
              </div>
              <input
                type="number"
                min="0"
                step="1"
                value={val}
                onChange={(e) => handlePresetCellChange(sz, e.target.value)}
                placeholder="0"
                className="mt-0.5 w-full rounded border border-slate-200 bg-white px-1 py-0.5 text-center text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
              />
            </div>
          );
        })}
      </div>

      {/* Direct Spreading Sheet Input + Custom Size Adder */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
        <div className="sm:col-span-7">
          <input
            type="text"
            value={value}
            onChange={(e) => handleRawTextChange(e.target.value)}
            placeholder="Atau ketik langsung: (M:1),(L:1) atau (2:1),(4:1) atau (2P:1)"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1.5 sm:col-span-5">
          <input
            type="text"
            value={customSize}
            onChange={(e) => setCustomSize(e.target.value)}
            placeholder="Size lain (mis: 0/32)"
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-blue-500"
          />
          <input
            type="number"
            min="1"
            value={customRatio}
            onChange={(e) => setCustomRatio(e.target.value)}
            placeholder="1"
            className="w-14 shrink-0 rounded-xl border border-slate-200 bg-white px-2 py-2 text-center text-xs font-bold outline-none focus:border-blue-500"
          />
          <button
            type="button"
            onClick={handleAddCustom}
            title="Tambah size custom"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Preview: Pairs & Pcs Breakdown per Size */}
      {pairs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-white px-3 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            {pairs.map((p) => (
              <span
                key={p.size}
                className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-semibold text-blue-800"
              >
                <span className="font-mono">
                  ({p.size}:{p.ratio})
                </span>
                {layerNum > 0 && (
                  <span className="text-slate-500">
                    = {formatNumberID(layerNum * p.ratio)} pcs
                  </span>
                )}
              </span>
            ))}
          </div>

          <div className="font-bold text-slate-800">
            Total Rasio: <span className="text-blue-700">{ratioTotal}</span>
            {layerNum > 0 && (
              <>
                {' '}
                • Total:{' '}
                <span className="text-emerald-700">
                  {formatNumberID(layerNum * ratioTotal)} Pcs
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
