import * as XLSX from 'xlsx';
import { downloadStyledSectionTemplate } from './generateStyledExcel';

export function formatNumberID(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: num % 1 === 0 ? 0 : 1,
  }).format(num);
}

export function formatPercentID(value, withSign = false) {
  const num = Number(value || 0);
  const formatted = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.abs(num));

  if (withSign) {
    const sign = num >= 0 ? '+' : '-';
    return `${sign}${formatted}%`;
  }
  return `${formatted}%`;
}

export function formatDateID(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function downloadSectionTemplate(section) {
  return downloadStyledSectionTemplate(section);
}

export async function parseSpreadsheetFile(file) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });

  const normalized = [];
  rawRows.forEach((row) => {
    const map = {};
    Object.entries(row).forEach(([key, val]) => {
      map[String(key).trim().toLowerCase().replace(/\s+/g, '_')] = val;
    });

    const rawQty = map.qty_actual ?? map.qty ?? map.actual ?? map.jumlah_aktual ?? map.output;
    const qtyActual = Number(rawQty);
    if (rawQty === '' || rawQty === undefined || Number.isNaN(qtyActual)) {
      return;
    }

    const rawDefect = map.qty_defect ?? map.defect ?? map.reject ?? 0;
    const qtyDefect = Number(rawDefect) || 0;

    let timeStr = String(map.recorded_time ?? map.jam ?? map.time ?? '09:00').trim();
    // Handle Excel serial time numbers (e.g. 0.375 -> 09:00)
    if (!Number.isNaN(Number(timeStr)) && Number(timeStr) > 0 && Number(timeStr) < 1) {
      const totalMinutes = Math.round(Number(timeStr) * 24 * 60);
      const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
      const mm = String(totalMinutes % 60).padStart(2, '0');
      timeStr = `${hh}:${mm}`;
    }

    const repairRaw = String(map.repair_status ?? map.status_perbaikan ?? '').trim().toLowerCase();
    const repairStatus = ['pending', 'repaired', 'rejected'].includes(repairRaw) ? repairRaw : null;

    normalized.push({
      recorded_time: timeStr || '09:00',
      po_number: String(map.po_number ?? map.po ?? map.no_po ?? '').trim() || null,
      style: String(map.style ?? '').trim() || null,
      lot_number: String(map.lot_number ?? map.no_lot ?? map.lot ?? '').trim() || null,
      panel_name: String(map.panel_name ?? map.panel ?? map.komponen ?? '').trim() || null,
      size: String(map.size ?? map.ukuran ?? '').trim() || null,
      sewing_line: String(map.sewing_line ?? map.line ?? '').trim() || null,
      qty_actual: qtyActual,
      qty_pcs:
        map.qty_pcs !== undefined && map.qty_pcs !== '' && !Number.isNaN(Number(map.qty_pcs))
          ? Number(map.qty_pcs)
          : map.pcs !== undefined && map.pcs !== '' && !Number.isNaN(Number(map.pcs))
            ? Number(map.pcs)
            : null,
      layer:
        map.layer !== undefined && map.layer !== '' && !Number.isNaN(Number(map.layer))
          ? Math.round(Number(map.layer))
          : map.ply !== undefined && map.ply !== '' && !Number.isNaN(Number(map.ply))
            ? Math.round(Number(map.ply))
            : null,
      ratio: String(map.ratio ?? map.rasio ?? '').trim() || null,
      qty_defect: qtyDefect,
      defect_note: String(map.defect_note ?? map.keterangan_defect ?? map.catatan ?? '').trim() || null,
      repair_status: repairStatus,
      return_source: String(map.return_source ?? map.asal_return ?? '').trim() || null,
    });
  });

  return normalized;
}

const EN_MONTHS = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  mei: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  agu: 8,
  sep: 9,
  oct: 10,
  okt: 10,
  nov: 11,
  dec: 12,
  des: 12,
};

const ID_MONTH_NAMES = [
  '',
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function parseMonthNameToNumber(text) {
  if (!text) return null;
  const clean = String(text).trim().toLowerCase();
  for (const [prefix, num] of Object.entries(EN_MONTHS)) {
    if (clean.startsWith(prefix)) return num;
  }
  return null;
}

function parseFlexibleExcelDate(raw, baseYear = 2026) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  // Match MM/DD/YY or MM/DD/YYYY (common in USG ODS sheets like 12/29/26)
  const usMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (usMatch) {
    const m = Number(usMatch[1]);
    const d = Number(usMatch[2]);
    const y = usMatch[3].length === 2 ? Number(`20${usMatch[3]}`) : Number(usMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // Match "21-Nov", "01/Dec", "9-Jan", "18/Dec", "21 DESEMBER"
  const m = str.match(/^(\d{1,2})[\s\-\/]([A-Za-z]{3,})/);
  if (m) {
    const day = Number(m[1]);
    const mon = EN_MONTHS[m[2].slice(0, 3).toLowerCase()];
    if (mon && day >= 1 && day <= 31) {
      const year = mon <= 4 && baseYear === 2026 ? baseYear + 1 : baseYear;
      return `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // Match "Dec 21"
  const mRev = str.match(/^([A-Za-z]{3,})[\s\-\/]+(\d{1,2})$/);
  if (mRev) {
    const mon = EN_MONTHS[mRev[1].slice(0, 3).toLowerCase()];
    const day = Number(mRev[2]);
    if (mon && day >= 1 && day <= 31) {
      return `${baseYear}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

/**
 * Parses USG WIP Excel/ODS workbook (sheet "SUMMARRY_" / "SUMMARY")
 * to extract daily Plan targets for days 1..31 across all cutting sections.
 */
export async function parseWipTargetsWorkbook(file, fallbackDateISO = getTodayISO()) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetNames = workbook.SheetNames || [];
  const summarySheetName =
    sheetNames.find((n) => /summar/i.test(n)) || sheetNames[0];

  const [fbYear, fbMonth] = String(fallbackDateISO || getTodayISO())
    .split('-')
    .map(Number);

  // Try detecting realistic year (2020..2039) from header/title rows (e.g. "18 DESEMBER 2026")
  let detectedYear = fbYear || new Date().getFullYear();
  let yearFound = false;
  for (const sName of sheetNames) {
    if (yearFound) break;
    const sMatrix = XLSX.utils.sheet_to_json(workbook.Sheets[sName], {
      header: 1,
      defval: '',
    });
    for (let i = 0; i < Math.min(4, sMatrix.length); i++) {
      const joined = sMatrix[i].join(' ');
      const ym = joined.match(/\b(20[2-3]\d)\b/);
      if (ym) {
        detectedYear = Number(ym[1]);
        yearFound = true;
        break;
      }
    }
  }

  return extractWipTargetsFromSheet(
    workbook.Sheets[summarySheetName],
    summarySheetName,
    sheetNames,
    workbook,
    detectedYear,
    fbMonth || new Date().getMonth() + 1
  );
}

export function extractWipTargetsFromSheet(
  sheet,
  sheetName,
  sheetNames = [],
  workbook = null,
  fallbackYear = new Date().getFullYear(),
  fallbackMonth = new Date().getMonth() + 1
) {
  if (!sheet) {
    return {
      workbook,
      sheetNames,
      selectedSheet: sheetName,
      year: fallbackYear,
      month: fallbackMonth,
      monthLabel: ID_MONTH_NAMES[fallbackMonth] || '',
      entries: [],
      sectionSummary: [],
      daysCount: 0,
    };
  }

  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  // Find header row containing DATE and day numbers (1..31)
  let headerRowIdx = -1;
  let dayCols = [];
  for (let r = 0; r < Math.min(12, matrix.length); r++) {
    const row = matrix[r];
    const foundDays = [];
    for (let c = 2; c < row.length; c++) {
      const v = String(row[c] ?? '').trim();
      if (/^\d{1,2}$/.test(v)) {
        const num = Number(v);
        if (num >= 1 && num <= 31) {
          foundDays.push({ colIdx: c, day: num });
        }
      }
    }
    if (foundDays.length >= 5) {
      headerRowIdx = r;
      dayCols = foundDays;
      break;
    }
  }

  if (headerRowIdx === -1) {
    return {
      workbook,
      sheetNames,
      selectedSheet: sheetName,
      year: fallbackYear,
      month: fallbackMonth,
      monthLabel: ID_MONTH_NAMES[fallbackMonth] || '',
      entries: [],
      sectionSummary: [],
      daysCount: 0,
    };
  }

  // Detect month from header row col A/B (e.g. "DESEMBER")
  let month = fallbackMonth;
  for (let c = 0; c < 3; c++) {
    const m = parseMonthNameToNumber(matrix[headerRowIdx][c]);
    if (m) {
      month = m;
      break;
    }
  }

  const daysInMonth = new Date(fallbackYear, month, 0).getDate();

  const mapSectionCode = (rawLabel) => {
    const s = String(rawLabel || '').trim().toUpperCase();
    if (!s) return null;
    if (/SPREAD/.test(s)) return 'spreading';
    if (s === 'CUTTING') return 'cutting';
    if (/NUMBER/.test(s)) return 'numbering';
    if (/REPIN/.test(s)) return 'repinning';
    if (/REPLACE|CHECK/.test(s)) return 'check_replace';
    if (s === 'FUSE') return 'fuse';
    if (s === 'LOAD' || s === 'LOADING') return 'loading';
    if (/PLAN\s*SEWING/.test(s)) return 'sewing';
    return '__OTHER__';
  };

  const entries = [];
  const summaryMap = {};
  const uniqueDates = new Set();
  let currentSection = null;

  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r];
    const colB = String(row[1] ?? '').trim();
    const colC = String(row[2] ?? '').trim();

    if (/BACK\s*LOG/i.test(colB)) break;

    if (colB) {
      const mapped = mapSectionCode(colB);
      currentSection = mapped === '__OTHER__' ? null : mapped;
    }

    if (!currentSection) continue;

    const isPlanRow =
      /^plan$/i.test(colC) ||
      (currentSection === 'sewing' && /PLAN\s*SEWING/i.test(colB));

    if (!isPlanRow) continue;

    for (const { colIdx, day } of dayCols) {
      if (day > daysInMonth) continue;
      const rawVal = row[colIdx];
      if (rawVal === '' || rawVal === null || rawVal === undefined) continue;
      const num = Number(rawVal);
      if (Number.isNaN(num) || num <= 0) continue;

      const prodDate = `${fallbackYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const qty = Math.round(num);
      entries.push({
        production_date: prodDate,
        day,
        section_code: currentSection,
        target_qty: qty,
      });
      uniqueDates.add(prodDate);

      if (!summaryMap[currentSection]) {
        summaryMap[currentSection] = {
          section_code: currentSection,
          days: 0,
          total_qty: 0,
          min_day: day,
          max_day: day,
        };
      }
      summaryMap[currentSection].days += 1;
      summaryMap[currentSection].total_qty += qty;
      summaryMap[currentSection].min_day = Math.min(summaryMap[currentSection].min_day, day);
      summaryMap[currentSection].max_day = Math.max(summaryMap[currentSection].max_day, day);
    }
  }

  return {
    workbook,
    sheetNames,
    selectedSheet: sheetName,
    year: fallbackYear,
    month,
    monthLabel: ID_MONTH_NAMES[month] || '',
    entries,
    sectionSummary: Object.values(summaryMap),
    daysCount: uniqueDates.size,
  };
}

/**
 * Inspects an uploaded Excel/ODS workbook and parses:
 * 1) Daily Plan Cutting & Loading Dress 2 (e.g. "21 DESEMBER" with PLAN SPREAD / PLAN CUTT)
 * 2) Native PPIC USG Production Schedule (e.g. "DRESS 2 12.11 MID OF MONTH" with header on Row 8)
 * 3) Standard Template Plan Cut (header on Row 1)
 */
export async function parseCutPlanWorkbook(file, preferredSheetName = null) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetNames = workbook.SheetNames || [];

  const selectedSheet =
    preferredSheetName && sheetNames.includes(preferredSheetName)
      ? preferredSheetName
      : sheetNames.find((name) => /dress\s*2/i.test(name)) || sheetNames[0];

  const extracted = extractCutPlanRowsFromSheet(workbook.Sheets[selectedSheet], selectedSheet);
  return {
    workbook,
    sheetNames,
    selectedSheet,
    ...extracted,
  };
}

export function extractCutPlanRowsFromSheet(sheet, sheetName = '') {
  if (!sheet) return { format: 'unknown', rows: [], detectedDate: null };

  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  if (!matrix.length) return { format: 'unknown', rows: [], detectedDate: null };

  // Detect base year from top title rows (e.g. "DECEMBER'26" or "2026")
  let baseYear = new Date().getFullYear();
  for (let i = 0; i < Math.min(6, matrix.length); i++) {
    const joined = matrix[i].join(' ');
    const yMatch = joined.match(/\b(20[2-3]\d)\b|'(\d{2})\b/);
    if (yMatch) {
      baseYear = Number(yMatch[1] || `20${yMatch[2]}`);
      break;
    }
  }

  // 1) Try detecting Daily "PLAN CUTTING AND LOADING DRESS 2" sheet (.ods / .xlsx)
  let dailyHeaderIdx = -1;
  for (let i = 0; i < Math.min(10, matrix.length); i++) {
    const norm = matrix[i].map((c) =>
      String(c || '')
        .replace(/\r?\n/g, ' ')
        .trim()
        .toUpperCase()
    );
    const hasLine = norm.includes('LINE');
    const hasStyle = norm.includes('STYLE');
    const hasPlanCutt = norm.some((h) => /^PLAN\s*CUT/.test(h) || /^PLAN\s*SPREAD/.test(h));
    if (hasLine && hasStyle && hasPlanCutt) {
      dailyHeaderIdx = i;
      break;
    }
  }

  if (dailyHeaderIdx !== -1) {
    const header = matrix[dailyHeaderIdx].map((c) =>
      String(c || '')
        .replace(/\r?\n/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase()
    );
    const subHeader5 = (matrix[dailyHeaderIdx + 1] || []).map((c) =>
      String(c || '').trim().toUpperCase()
    );
    const subHeader6 = (matrix[dailyHeaderIdx + 2] || []).map((c) =>
      String(c || '').trim().toUpperCase()
    );

    const findCol = (predicate) => header.findIndex(predicate);
    const colLine = findCol((h) => h === 'LINE');
    const colBuyer = findCol((h) => h === 'BUYER');
    const colStyle = findCol((h) => h === 'STYLE');
    const colColor = findCol((h) => h === 'COLOR');
    const colDely = findCol((h) => h === 'DELY');
    const colOrder = findCol((h) => h === 'ORDER');
    const colToCut = findCol((h) => h === 'TO CUT' || h === 'TO CUTT');
    const colCummCut = findCol((h) => /^CUMM\s*CUT/.test(h));
    const colBlcCut = findCol((h) => h === 'BLC CUT');
    const colPlanSpread = findCol((h) => /^PLAN\s*SPREAD/.test(h));
    const colPlanCut = findCol((h) => /^PLAN\s*CUT/.test(h));

    // Check Interlining column (either marker INTERLINIG or checklist INTERLINIG)
    const colIlMarker = subHeader5.findIndex((h) => /INTERLIN/.test(h));
    const colIlCheck = subHeader6.findIndex((h) => /INTERLIN/.test(h));

    // Try detecting plan date from sheet name (e.g. "21 DESEMBER") or Row 1 cells
    let detectedDate = parseFlexibleExcelDate(sheetName, baseYear);
    if (!detectedDate && matrix[0]) {
      for (const cell of matrix[0]) {
        const d = parseFlexibleExcelDate(cell, baseYear);
        if (d) {
          detectedDate = d;
          break;
        }
      }
    }

    const rows = [];
    let currentLine = '';
    let currentBuyer = '';
    let currentStyle = '';
    let currentColor = '';

    for (let r = dailyHeaderIdx + 3; r < matrix.length; r++) {
      const row = matrix[r];
      const rawLine = String(row[colLine] ?? '').trim();
      const rawBuyer = colBuyer !== -1 ? String(row[colBuyer] ?? '').trim() : '';
      const rawStyle = colStyle !== -1 ? String(row[colStyle] ?? '').trim() : '';
      const rawColor = colColor !== -1 ? String(row[colColor] ?? '').trim() : '';

      // Stop at GRAND TOTAL or footer notes
      if (/GRAND\s*TOTAL|PREPARE\s*BY/i.test(rawLine) || /GRAND\s*TOTAL/i.test(rawBuyer)) {
        break;
      }

      // Reset carry-forward on group subtotal row
      if (/^TOTAL$/i.test(rawLine)) {
        currentLine = '';
        currentBuyer = '';
        currentStyle = '';
        currentColor = '';
        continue;
      }

      if (rawLine) currentLine = rawLine.toUpperCase();
      if (rawBuyer) currentBuyer = rawBuyer.toUpperCase();
      if (rawStyle) currentStyle = rawStyle;
      if (rawColor) currentColor = rawColor;

      const orderQty = colOrder !== -1 ? Math.max(0, Math.round(Number(row[colOrder]) || 0)) : 0;
      const toCutQty = colToCut !== -1 ? Math.max(0, Math.round(Number(row[colToCut]) || 0)) : 0;
      const rawCummCut = colCummCut !== -1 ? Math.max(0, Math.round(Number(row[colCummCut]) || 0)) : 0;
      const rawBlc = colBlcCut !== -1 ? Number(row[colBlcCut]) : 0;
      const blcRemaining = !Number.isNaN(rawBlc) && rawBlc < 0 ? Math.abs(Math.round(rawBlc)) : 0;
      const cummCutQty =
        toCutQty > 0 && blcRemaining >= 0
          ? Math.max(rawCummCut, Math.max(0, toCutQty - blcRemaining))
          : rawCummCut;
      const planSpread = colPlanSpread !== -1 ? Math.max(0, Math.round(Number(row[colPlanSpread]) || 0)) : 0;
      const planCut = colPlanCut !== -1 ? Math.max(0, Math.round(Number(row[colPlanCut]) || 0)) : 0;

      if (!currentStyle || (orderQty <= 0 && toCutQty <= 0 && planCut <= 0 && planSpread <= 0)) {
        continue;
      }

      const hasDailyPlan = planCut > 0 || planSpread > 0;
      const dailyPlanPcs = planCut > 0 ? planCut : planSpread;

      const delyDate = colDely !== -1 ? parseFlexibleExcelDate(row[colDely], baseYear) : null;
      const ilMarkerVal = colIlMarker !== -1 ? String(row[colIlMarker] ?? '').trim() : '';
      const ilCheckVal = colIlCheck !== -1 ? String(row[colIlCheck] ?? '').trim() : '';
      const needFuse = Boolean(ilMarkerVal || /OK/i.test(ilCheckVal));
      const effectiveColor = currentColor;
      const needRepinning = /STRIPE|PLAID|MIX|SPOT|EYELET|GARDEN|PRINT|CHECK/i.test(
        `${currentStyle} ${effectiveColor}`
      );

      const displayStyle = effectiveColor ? `${currentStyle} — ${effectiveColor}` : currentStyle;
      const poKey = `${currentStyle}${effectiveColor ? `-${effectiveColor.replace(/\s+/g, '').slice(0, 12)}` : ''}`.slice(0, 95);

      rows.push({
        line: currentLine || null,
        buyer: currentBuyer || null,
        alloc: null,
        product_type: null,
        po_number: poKey,
        style: displayStyle.slice(0, 145),
        color: effectiveColor || null,
        special_process: needFuse ? 'INTERLINING / FUSE' : null,
        order_qty: orderQty,
        to_cut_qty: toCutQty > 0 ? toCutQty : orderQty,
        cumm_cut_qty: cummCutQty,
        plan_qty_yds: dailyPlanPcs,
        plan_qty_pcs: dailyPlanPcs,
        plan_spread_pcs: planSpread,
        plan_cut_pcs: planCut,
        blc_cut_pcs: blcRemaining,
        has_daily_plan: hasDailyPlan,
        pcd_date: null,
        delivery_date: delyDate,
        delivery_status: null,
        need_fuse: needFuse,
        need_repinning: needRepinning,
        panels: null,
        status: hasDailyPlan || blcRemaining > 0 ? 'running' : 'done',
        notes: [
          planSpread > 0 ? `Plan Spread: ${planSpread} Pcs` : '',
          blcRemaining > 0 ? `BLC Cut: ${blcRemaining} Pcs` : '',
        ]
          .filter(Boolean)
          .join(' | ') || null,
      });
    }

    return { format: 'usg_daily_plan', detectedDate, rows };
  }

  // 1) Try detecting PPIC USG Production Schedule header row (contains LN, ORDER, STYLE)
  let usgHeaderIdx = -1;
  for (let i = 0; i < Math.min(15, matrix.length); i++) {
    const norm = matrix[i].map((c) => String(c || '').trim().toUpperCase());
    if (norm.includes('LN') && norm.includes('ORDER') && norm.includes('STYLE')) {
      usgHeaderIdx = i;
      break;
    }
  }

  if (usgHeaderIdx !== -1) {
    const header = matrix[usgHeaderIdx].map((c) => String(c || '').trim().toUpperCase());
    const idxOf = (...names) => {
      for (const n of names) {
        const pos = header.findIndex((h) => h === n || h.includes(n));
        if (pos !== -1) return pos;
      }
      return -1;
    };

    const colLn = idxOf('LN');
    const colOrder = idxOf('ORDER');
    const colAlloc = idxOf('ALLOC');
    const colDs = idxOf('DS');
    const colStyle = idxOf('STYLE');
    const colDetails = idxOf('DETAILS');
    const colSpecial = idxOf('SPECIAL PROCESS');
    const colDesc = idxOf('DESC');
    const colOrderQty = idxOf('ORDER QTY');
    const colLineQty = idxOf('QTY PER LINE');
    const colPcd = idxOf('PCD');
    const colDely = idxOf('DELY');
    const colStatusDel = idxOf('STATUS DEL');

    const rows = [];
    for (let r = usgHeaderIdx + 1; r < matrix.length; r++) {
      const row = matrix[r];
      const rawLn = String(row[colLn] ?? '').trim();
      const rawBuyer = String(row[colOrder] ?? '').trim();
      const rawStyleBlock = String(row[colStyle] ?? '').trim();

      // Skip blank, subtotal, divider, or empty-month rows
      if (!rawStyleBlock || !rawBuyer) continue;
      if (/^(SUBTOTAL|LINE\s+\d|COMBINED|EMPTY)/i.test(rawLn)) continue;

      const qtyLine = Number(row[colLineQty]);
      const qtyOrder = Number(row[colOrderQty]);
      const planQtyPcs =
        !Number.isNaN(qtyLine) && qtyLine > 0
          ? Math.round(qtyLine)
          : !Number.isNaN(qtyOrder) && qtyOrder > 0
            ? Math.round(qtyOrder)
            : 0;

      if (planQtyPcs <= 0) continue;

      const styleLines = rawStyleBlock
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      const styleCode = styleLines[0] || rawStyleBlock.slice(0, 40);
      const colorLines = styleLines.slice(1).filter((s) => !/GMT\s+DEL/i.test(s));
      const firstColor = (colorLines[0] || '')
        .replace(/^Col\.?\s*['\-]?\s*/i, '')
        .slice(0, 75);

      const cleanStyle = (
        colorLines.length > 0 ? `${styleCode} — ${colorLines.join(', ')}` : styleCode
      ).slice(0, 145);

      const alloc = colAlloc !== -1 ? String(row[colAlloc] ?? '').trim().toUpperCase() || null : null;
      const productType = colDs !== -1 ? String(row[colDs] ?? '').trim().toUpperCase() || null : null;
      const specialProcess =
        colSpecial !== -1
          ? String(row[colSpecial] ?? '')
              .replace(/\r?\n/g, ' / ')
              .trim()
              .slice(0, 240) || null
          : null;
      const desc = colDesc !== -1 ? String(row[colDesc] ?? '').replace(/\r?\n/g, ' ').trim() : '';
      const details = colDetails !== -1 ? String(row[colDetails] ?? '').replace(/\r?\n/g, ' ').trim() : '';

      const pcdDate = colPcd !== -1 ? parseFlexibleExcelDate(row[colPcd], baseYear) : null;
      const deliveryDate = colDely !== -1 ? parseFlexibleExcelDate(row[colDely], baseYear) : null;
      const deliveryStatus =
        colStatusDel !== -1 ? String(row[colStatusDel] ?? '').trim().toUpperCase() || null : null;

      const combinedHints = `${rawStyleBlock} ${specialProcess || ''} ${desc} ${details}`;
      const needFuse = /collar|cuff|fuse|placket|interlining/i.test(combinedHints);
      const needRepinning = /stripe|plaid|multi|spot|patt|eyelet|print|check/i.test(combinedHints);

      // Build unique PO identifier from Style Code + Alloc + Line when PPIC sheet has no separate PO col
      const poNumber = `${styleCode}${alloc ? `-${alloc}` : ''}`.slice(0, 95);

      rows.push({
        line: rawLn || null,
        buyer: rawBuyer,
        alloc,
        product_type: productType,
        po_number: poNumber,
        style: cleanStyle,
        color: firstColor || null,
        special_process: specialProcess,
        plan_qty_yds: planQtyPcs,
        plan_qty_pcs: planQtyPcs,
        pcd_date: pcdDate,
        delivery_date: deliveryDate,
        delivery_status: deliveryStatus,
        need_fuse: needFuse,
        need_repinning: needRepinning,
        panels: 'Front Body, Back Body, Collar, Cuff, Sleeve',
        status: 'running',
        notes: [details, desc].filter(Boolean).join(' | ').slice(0, 480) || null,
      });
    }

    return { format: 'usg_schedule', rows };
  }

  // 2) Fallback: Standard Template Plan Cut (header on Row 1)
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  const toBool = (val) => {
    const s = String(val ?? '').trim().toLowerCase();
    return ['ya', 'yes', 'true', '1', 'y', 'v', '✓'].includes(s);
  };

  const rows = [];
  rawRows.forEach((row) => {
    const map = {};
    Object.entries(row).forEach(([k, v]) => {
      map[String(k).trim().toLowerCase().replace(/\s+/g, '_')] = v;
    });

    const po = String(map.po_number ?? map.po ?? map.no_po ?? '').trim();
    const style = String(map.style ?? '').trim();
    if (!po || !style) return;

    rows.push({
      line: String(map.line ?? map.ln ?? map.sewing_line ?? '').trim() || null,
      buyer: String(map.buyer ?? map.order ?? '').trim() || null,
      alloc: String(map.alloc ?? '').trim().toUpperCase() || null,
      product_type: String(map.ds ?? map.product_type ?? '').trim().toUpperCase() || null,
      po_number: po,
      style,
      color: String(map.color ?? map.warna ?? '').trim() || null,
      special_process: String(map.special_process ?? '').trim() || null,
      plan_qty_yds: Number(map.plan_qty_yds ?? map.plan_yds ?? map.yds ?? 0) || 0,
      plan_qty_pcs: Math.max(
        0,
        Math.round(Number(map.plan_qty_pcs ?? map.plan_pcs ?? map.qty ?? map.target ?? 0) || 0)
      ),
      pcd_date: parseFlexibleExcelDate(map.pcd_date ?? map.pcd, baseYear),
      delivery_date: parseFlexibleExcelDate(map.delivery_date ?? map.dely, baseYear),
      delivery_status: String(map.delivery_status ?? map.status_del ?? '').trim().toUpperCase() || null,
      need_fuse: toBool(map.need_fuse ?? map.fuse ?? map.perlu_fuse),
      need_repinning: toBool(map.need_repinning ?? map.repinning ?? map.perlu_repinning),
      panels: String(map.panels ?? map.panel ?? map.daftar_panel ?? '').trim() || null,
      status: 'running',
      notes: String(map.notes ?? map.catatan ?? '').trim() || null,
    });
  });

  return { format: 'standard_template', rows };
}

export async function parseCutPlanSpreadsheet(file) {
  const result = await parseCutPlanWorkbook(file);
  return result.rows;
}

export function exportLogsToExcel(logs, filename = 'laporan_produksi_usg.xlsx') {
  const rows = logs.map((item) => ({
    Tanggal: item.production_date,
    Jam: String(item.recorded_time || '').slice(0, 5),
    Shift: item.shift?.name || '-',
    Section: item.section?.name || '-',
    'No. PO': item.po_number || '-',
    Style: item.style || '-',
    'No. LOT': item.lot_number || '-',
    Panel: item.panel_name || '-',
    Size: item.size || '-',
    'Line Sewing': item.sewing_line || '-',
    'Qty Aktual': item.qty_actual,
    Satuan: item.section?.unit || 'Pcs',
    'Qty Defect': item.qty_defect,
    'Catatan Defect': item.defect_note || '-',
    'Status Perbaikan': item.repair_status || '-',
    'Diinput Oleh': item.user?.name || '-',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Laporan Produksi');
  XLSX.writeFile(workbook, filename);
}
