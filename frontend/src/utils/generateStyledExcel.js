import ExcelJS from 'exceljs';

const FONT_FAMILY = 'Calibri';

const COLORS = {
  navy: 'FF192344',
  navyMid: 'FF1E3A8A',
  gold: 'FFF59E0B',
  slateDark: 'FF0F172A',
  slateText: 'FF334155',
  slateMuted: 'FF64748B',
  slateBorder: 'FFD5DFEC',
  slateBorderStrong: 'FF94A3B8',
  zebra: 'FFF8FAFC',
  metaBg: 'FFF1F5F9',
  totalBg: 'FFE2E8F0',
  kpiBlueBg: 'FFEFF6FF',
  kpiBlueText: 'FF1D4ED8',
  kpiEmeraldBg: 'FFECFDF5',
  kpiEmeraldText: 'FF047857',
  kpiIndigoBg: 'FFEEF2FF',
  kpiIndigoText: 'FF4338CA',
  kpiAmberBg: 'FFFFFBEB',
  kpiAmberText: 'FFB45309',
  white: 'FFFFFFFF',
};

const NAVY_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: COLORS.navy },
};

const SUBHEADER_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: COLORS.navyMid },
};

const META_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: COLORS.metaBg },
};

const ZEBRA_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: COLORS.zebra },
};

const TOTAL_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: COLORS.totalBg },
};

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: COLORS.slateBorder } },
  left: { style: 'thin', color: { argb: COLORS.slateBorder } },
  bottom: { style: 'thin', color: { argb: COLORS.slateBorder } },
  right: { style: 'thin', color: { argb: COLORS.slateBorder } },
};

const HEADER_BORDER = {
  top: { style: 'thin', color: { argb: COLORS.navy } },
  left: { style: 'thin', color: { argb: 'FF334E88' } },
  bottom: { style: 'medium', color: { argb: COLORS.gold } },
  right: { style: 'thin', color: { argb: 'FF334E88' } },
};

const DARK_BORDER = {
  top: { style: 'medium', color: { argb: COLORS.navy } },
  left: { style: 'thin', color: { argb: COLORS.slateBorderStrong } },
  bottom: { style: 'double', color: { argb: COLORS.navy } },
  right: { style: 'thin', color: { argb: COLORS.slateBorderStrong } },
};

// Shows 1,250 for positive numbers and clean "-" for 0 while remaining numeric for SUM()
const QTY_NUM_FMT = '#,##0;-#,##0;"-"';

function formatPrintTimeWIB(dateObj = new Date()) {
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const months = [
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
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');
  return `${days[dateObj.getDay()]}, ${dateObj.getDate()} ${months[dateObj.getMonth()]} ${dateObj.getFullYear()}, ${hh}.${mm} WIB`;
}

function colLetter(colNumber) {
  let num = colNumber;
  let str = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    str = String.fromCharCode(65 + rem) + str;
    num = Math.floor((num - 1) / 26);
  }
  return str;
}

function estimateRowHeight(textsWithWidths, minHeight = 22) {
  let maxLines = 1;
  textsWithWidths.forEach(([text, width]) => {
    const s = String(text || '');
    if (!s) return;
    const usable = Math.max(8, width - 3);
    const lines = s.split('\n').reduce((acc, part) => acc + Math.max(1, Math.ceil(part.length / usable)), 0);
    if (lines > maxLines) maxLines = lines;
  });
  return Math.max(minHeight, maxLines * 15 + 7);
}

function applySheetBanner(ws, { lastColNum, title, subtitle, leftMeta, rightMeta }) {
  const lastCol = colLetter(lastColNum);
  const splitColNum = Math.max(2, Math.floor(lastColNum * 0.58));
  const splitCol = colLetter(splitColNum);
  const rightStartCol = colLetter(splitColNum + 1);

  // Row 1: Primary Navy Title Banner with Gold Accent Bottom Border
  ws.mergeCells(`A1:${lastCol}1`);
  const r1 = ws.getRow(1);
  r1.height = 30;
  for (let c = 1; c <= lastColNum; c += 1) {
    const cell = ws.getCell(1, c);
    cell.fill = NAVY_FILL;
    cell.border = { bottom: { style: 'medium', color: { argb: COLORS.gold } } };
  }
  const c1 = ws.getCell('A1');
  c1.value = title;
  c1.font = { name: FONT_FAMILY, size: 13, bold: true, color: { argb: COLORS.white } };
  c1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  // Row 2: Company Subtitle Strip
  ws.mergeCells(`A2:${lastCol}2`);
  const r2 = ws.getRow(2);
  r2.height = 20;
  const c2 = ws.getCell('A2');
  c2.value = subtitle;
  c2.font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: COLORS.slateMuted } };
  c2.fill = META_FILL;
  c2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  // Row 3: Scope & Print Timestamp
  ws.mergeCells(`A3:${splitCol}3`);
  ws.mergeCells(`${rightStartCol}3:${lastCol}3`);
  const r3 = ws.getRow(3);
  r3.height = 20;
  for (let c = 1; c <= lastColNum; c += 1) {
    const cell = ws.getCell(3, c);
    cell.fill = META_FILL;
    cell.border = { bottom: { style: 'thin', color: { argb: COLORS.slateBorder } } };
  }
  const leftCell = ws.getCell('A3');
  leftCell.value = leftMeta;
  leftCell.font = { name: FONT_FAMILY, size: 9.5, color: { argb: COLORS.slateText } };
  leftCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const rightCell = ws.getCell(`${rightStartCol}3`);
  rightCell.value = rightMeta;
  rightCell.font = { name: FONT_FAMILY, size: 9, italic: true, color: { argb: COLORS.slateMuted } };
  rightCell.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
}

function addEmptyNoticeRow(ws, lastColNum, text) {
  const row = ws.addRow([text]);
  row.height = 28;
  ws.mergeCells(row.number, 1, row.number, lastColNum);
  const cell = row.getCell(1);
  cell.font = { name: FONT_FAMILY, size: 10, italic: true, color: { argb: COLORS.slateMuted } };
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
  for (let c = 1; c <= lastColNum; c += 1) {
    row.getCell(c).border = THIN_BORDER;
    row.getCell(c).fill = ZEBRA_FILL;
  }
}

async function downloadWorkbook(workbook, filename) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function numVal(val) {
  const n = Number(val || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Builds the styled ExcelJS Workbook (exported separately so it can also be tested cleanly).
 * 3 Executive Sheets for PT Ungaran Sari Garments — Cutting Dress 2:
 *   1. Ringkasan per Style (KPI Strip + Matrix per Style + SUM Formula)
 *   2. Rincian per Lot (Matrix per LOT + SUM Formula)
 *   3. Log Detail Transaksi (Clean 13-column operational log + SUM Formula)
 */
export function buildStyledProductionWorkbook({
  reportData,
  logs = [],
  unitName = 'Cutting Dress 2',
  dateLabel = 'Semua Tanggal',
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PT Ungaran Sari Garments — Cutting Monitoring System';
  workbook.created = new Date();

  const printedAt = formatPrintTimeWIB(new Date());
  const meta = reportData?.meta || {};
  const summaryRows = reportData?.summary_by_style || [];
  const totals = reportData?.totals || {};
  const lotRows = reportData?.details_by_lot || [];
  const scopeText = `${meta.line || 'All Lines'}  •  Periode: ${dateLabel}  •  Satuan: Pcs`;

  // =========================================================================
  // SHEET 1: RINGKASAN PER STYLE
  // =========================================================================
  const ws1 = workbook.addWorksheet('Ringkasan per Style', {
    properties: { tabColor: { argb: COLORS.navyMid } },
    views: [{ state: 'frozen', ySplit: 8, showGridLines: false }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.35, right: 0.35, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 },
    },
  });
  ws1.pageSetup.printTitlesRow = '8:8';

  const cols1 = [
    { width: 12 }, // A: Line
    { width: 14 }, // B: Buyer
    { width: 34 }, // C: Style
    { width: 14 }, // D: Spreading
    { width: 13 }, // E: Cutting
    { width: 14 }, // F: Numbering
    { width: 12 }, // G: Fuse
    { width: 14 }, // H: Repinning
    { width: 19 }, // I: Check & Replace
    { width: 13 }, // J: Loading
    { width: 12 }, // K: Jml Lot
  ];
  cols1.forEach((col, i) => {
    ws1.getColumn(i + 1).width = col.width;
  });

  applySheetBanner(ws1, {
    lastColNum: 11,
    title: `LAPORAN PRODUKSI RUN IN CUTTING — ${String(unitName).toUpperCase()}`,
    subtitle: 'PT UNGARAN SARI GARMENTS  |  BUSANA APPAREL GROUP',
    leftMeta: `Cakupan: ${scopeText}`,
    rightMeta: `Dicetak: ${printedAt}`,
  });

  ws1.getRow(4).height = 8; // breathing space

  // Compact Executive KPI Summary Strip (Rows 5–6)
  const kpiCards = [
    { rangeLabel: 'A5:B5', rangeVal: 'A6:B6', label: 'TOTAL STYLE', val: summaryRows.length, suffix: ' Style', bg: COLORS.kpiBlueBg, fg: COLORS.kpiBlueText },
    { rangeLabel: 'C5:C5', rangeVal: 'C6:C6', label: 'TOTAL NO. LOT', val: lotRows.length, suffix: ' Lot', bg: COLORS.kpiIndigoBg, fg: COLORS.kpiIndigoText },
    { rangeLabel: 'D5:E5', rangeVal: 'D6:E6', label: 'TOTAL SPREADING', val: numVal(totals.spreading), suffix: ' Pcs', bg: COLORS.kpiBlueBg, fg: COLORS.kpiBlueText },
    { rangeLabel: 'F5:G5', rangeVal: 'F6:G6', label: 'TOTAL CUTTING', val: numVal(totals.cutting), suffix: ' Pcs', bg: COLORS.kpiEmeraldBg, fg: COLORS.kpiEmeraldText },
    { rangeLabel: 'H5:I5', rangeVal: 'H6:I6', label: 'CHECK & REPLACE', val: numVal(totals.check_replace), suffix: ' Pcs', bg: COLORS.kpiAmberBg, fg: COLORS.kpiAmberText },
    { rangeLabel: 'J5:K5', rangeVal: 'J6:K6', label: 'TOTAL LOADING', val: numVal(totals.loading), suffix: ' Pcs', bg: COLORS.kpiEmeraldBg, fg: COLORS.kpiEmeraldText },
  ];
  ws1.getRow(5).height = 17;
  ws1.getRow(6).height = 24;
  kpiCards.forEach((k) => {
    if (k.rangeLabel.includes(':') && k.rangeLabel.split(':')[0] !== k.rangeLabel.split(':')[1]) {
      ws1.mergeCells(k.rangeLabel);
      ws1.mergeCells(k.rangeVal);
    }
    const startLabel = k.rangeLabel.split(':')[0];
    const startVal = k.rangeVal.split(':')[0];
    const lblCell = ws1.getCell(startLabel);
    lblCell.value = k.label;
    lblCell.font = { name: FONT_FAMILY, size: 8.5, bold: true, color: { argb: COLORS.slateMuted } };
    lblCell.alignment = { vertical: 'bottom', horizontal: 'center' };
    lblCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: k.bg } };

    const valCell = ws1.getCell(startVal);
    valCell.value = `${Number(k.val || 0).toLocaleString('id-ID')}${k.suffix}`;
    valCell.font = { name: FONT_FAMILY, size: 12, bold: true, color: { argb: k.fg } };
    valCell.alignment = { vertical: 'middle', horizontal: 'center' };
    valCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: k.bg } };

    // Clean borders around each KPI card
    const [lStart, lEnd] = k.rangeLabel.split(':');
    const cStart = ws1.getCell(lStart).col;
    const cEnd = ws1.getCell(lEnd).col;
    for (let c = cStart; c <= cEnd; c += 1) {
      ws1.getCell(5, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: k.bg } };
      ws1.getCell(6, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: k.bg } };
      ws1.getCell(5, c).border = {
        top: { style: 'thin', color: { argb: COLORS.slateBorder } },
        left: c === cStart ? { style: 'thin', color: { argb: COLORS.slateBorder } } : undefined,
        right: c === cEnd ? { style: 'thin', color: { argb: COLORS.slateBorder } } : undefined,
      };
      ws1.getCell(6, c).border = {
        bottom: { style: 'thin', color: { argb: COLORS.slateBorder } },
        left: c === cStart ? { style: 'thin', color: { argb: COLORS.slateBorder } } : undefined,
        right: c === cEnd ? { style: 'thin', color: { argb: COLORS.slateBorder } } : undefined,
      };
    }
  });

  ws1.getRow(7).height = 10; // breathing space

  // Table A Header (Row 8)
  const headersA = [
    'Line',
    'Buyer',
    'Style',
    'Spreading',
    'Cutting',
    'Numbering',
    'Fuse',
    'Repinning',
    'Check & Replace',
    'Loading',
    'Jml Lot',
  ];
  const headerRowA = ws1.getRow(8);
  headerRowA.values = headersA;
  headerRowA.height = 26;
  headerRowA.eachCell((cell) => {
    cell.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: COLORS.white } };
    cell.fill = SUBHEADER_FILL;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = HEADER_BORDER;
  });

  const dataStart1 = 9;
  if (summaryRows.length === 0) {
    addEmptyNoticeRow(ws1, 11, 'Belum ada data produksi untuk periode / filter yang dipilih.');
  } else {
    summaryRows.forEach((r, idx) => {
      const styleText = r.style || '-';
      const row = ws1.addRow([
        r.line || '-',
        r.buyer || '-',
        styleText,
        numVal(r.spreading),
        numVal(r.cutting),
        numVal(r.numbering),
        numVal(r.fuse),
        numVal(r.repinning),
        numVal(r.check_replace),
        numVal(r.loading),
        numVal(r.lot_count),
      ]);
      row.height = estimateRowHeight([[styleText, 34]], 22);
      row.eachCell((cell, colNum) => {
        const isNumCol = colNum >= 4;
        const isZero = isNumCol && cell.value === 0;
        cell.font = {
          name: FONT_FAMILY,
          size: 10,
          bold: colNum === 3,
          color: { argb: isZero ? COLORS.slateMuted : COLORS.slateDark },
        };
        cell.border = THIN_BORDER;
        if (idx % 2 === 1) cell.fill = ZEBRA_FILL;

        if (colNum === 3) {
          cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
        } else if (isNumCol) {
          cell.alignment = { vertical: 'middle', horizontal: isZero ? 'center' : 'right' };
          cell.numFmt = QTY_NUM_FMT;
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
      });
    });

    const dataEnd1 = dataStart1 + summaryRows.length - 1;
    const totalRowA = ws1.addRow([
      'TOTAL',
      '',
      `${summaryRows.length} style`,
      { formula: `SUM(D${dataStart1}:D${dataEnd1})`, result: numVal(totals.spreading) },
      { formula: `SUM(E${dataStart1}:E${dataEnd1})`, result: numVal(totals.cutting) },
      { formula: `SUM(F${dataStart1}:F${dataEnd1})`, result: numVal(totals.numbering) },
      { formula: `SUM(G${dataStart1}:G${dataEnd1})`, result: numVal(totals.fuse) },
      { formula: `SUM(H${dataStart1}:H${dataEnd1})`, result: numVal(totals.repinning) },
      { formula: `SUM(I${dataStart1}:I${dataEnd1})`, result: numVal(totals.check_replace) },
      { formula: `SUM(J${dataStart1}:J${dataEnd1})`, result: numVal(totals.loading) },
      { formula: `SUM(K${dataStart1}:K${dataEnd1})`, result: lotRows.length },
    ]);
    totalRowA.height = 24;
    totalRowA.eachCell((cell, colNum) => {
      const numResult = typeof cell.value === 'object' ? Number(cell.value?.result || 0) : Number(cell.value || 0);
      cell.font = {
        name: FONT_FAMILY,
        size: 10,
        bold: true,
        color: { argb: colNum >= 4 && numResult === 0 ? COLORS.slateMuted : COLORS.slateDark },
      };
      cell.fill = TOTAL_FILL;
      cell.border = DARK_BORDER;
      if (colNum >= 4) {
        cell.alignment = { vertical: 'middle', horizontal: numResult === 0 ? 'center' : 'right' };
        cell.numFmt = QTY_NUM_FMT;
      } else {
        cell.alignment = { vertical: 'middle', horizontal: colNum === 3 ? 'left' : 'center' };
      }
    });
  }

  ws1.autoFilter = { from: 'A8', to: 'K8' };

  // =========================================================================
  // SHEET 2: RINCIAN PER LOT
  // =========================================================================
  const ws2 = workbook.addWorksheet('Rincian per Lot', {
    properties: { tabColor: { argb: COLORS.kpiIndigoText } },
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.35, right: 0.35, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 },
    },
  });
  ws2.pageSetup.printTitlesRow = '5:5';

  const cols2 = [
    { width: 12 }, // A: Line
    { width: 34 }, // B: Style
    { width: 14 }, // C: Tanggal
    { width: 14 }, // D: No. LOT
    { width: 14 }, // E: Spreading
    { width: 13 }, // F: Cutting
    { width: 14 }, // G: Numbering
    { width: 12 }, // H: Fuse
    { width: 14 }, // I: Repinning
    { width: 19 }, // J: Check & Replace
    { width: 13 }, // K: Loading
  ];
  cols2.forEach((col, i) => {
    ws2.getColumn(i + 1).width = col.width;
  });

  applySheetBanner(ws2, {
    lastColNum: 11,
    title: `RINCIAN PRODUKSI PER NO. LOT — ${String(unitName).toUpperCase()}`,
    subtitle: 'PT UNGARAN SARI GARMENTS  |  BUSANA APPAREL GROUP',
    leftMeta: `Cakupan: ${scopeText}  •  Total Lot: ${lotRows.length}`,
    rightMeta: `Dicetak: ${printedAt}`,
  });

  ws2.getRow(4).height = 8;

  const headersB = [
    'Line',
    'Style',
    'Tanggal',
    'No. LOT',
    'Spreading',
    'Cutting',
    'Numbering',
    'Fuse',
    'Repinning',
    'Check & Replace',
    'Loading',
  ];
  const headerRowB = ws2.getRow(5);
  headerRowB.values = headersB;
  headerRowB.height = 26;
  headerRowB.eachCell((cell) => {
    cell.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: COLORS.white } };
    cell.fill = SUBHEADER_FILL;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = HEADER_BORDER;
  });

  const dataStart2 = 6;
  if (lotRows.length === 0) {
    addEmptyNoticeRow(ws2, 11, 'Belum ada rincian No. LOT untuk periode / filter yang dipilih.');
  } else {
    lotRows.forEach((r, idx) => {
      const styleText = r.style || '-';
      const row = ws2.addRow([
        r.line || '-',
        styleText,
        r.production_date || '-',
        r.lot_number || '-',
        numVal(r.spreading),
        numVal(r.cutting),
        numVal(r.numbering),
        numVal(r.fuse),
        numVal(r.repinning),
        numVal(r.check_replace),
        numVal(r.loading),
      ]);
      row.height = estimateRowHeight([[styleText, 34]], 22);
      row.eachCell((cell, colNum) => {
        const isNumCol = colNum >= 5;
        const isZero = isNumCol && cell.value === 0;
        cell.font = {
          name: FONT_FAMILY,
          size: 10,
          bold: colNum === 4,
          color: { argb: isZero ? COLORS.slateMuted : colNum === 4 ? COLORS.navyMid : COLORS.slateDark },
        };
        cell.border = THIN_BORDER;
        if (idx % 2 === 1) cell.fill = ZEBRA_FILL;

        if (colNum === 2) {
          cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
        } else if (isNumCol) {
          cell.alignment = { vertical: 'middle', horizontal: isZero ? 'center' : 'right' };
          cell.numFmt = QTY_NUM_FMT;
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
      });
    });

    const dataEnd2 = dataStart2 + lotRows.length - 1;
    const totalRowB = ws2.addRow([
      'TOTAL',
      `${lotRows.length} lot`,
      '',
      '',
      { formula: `SUM(E${dataStart2}:E${dataEnd2})`, result: numVal(totals.spreading) },
      { formula: `SUM(F${dataStart2}:F${dataEnd2})`, result: numVal(totals.cutting) },
      { formula: `SUM(G${dataStart2}:G${dataEnd2})`, result: numVal(totals.numbering) },
      { formula: `SUM(H${dataStart2}:H${dataEnd2})`, result: numVal(totals.fuse) },
      { formula: `SUM(I${dataStart2}:I${dataEnd2})`, result: numVal(totals.repinning) },
      { formula: `SUM(J${dataStart2}:J${dataEnd2})`, result: numVal(totals.check_replace) },
      { formula: `SUM(K${dataStart2}:K${dataEnd2})`, result: numVal(totals.loading) },
    ]);
    totalRowB.height = 24;
    totalRowB.eachCell((cell, colNum) => {
      const numResult = typeof cell.value === 'object' ? Number(cell.value?.result || 0) : Number(cell.value || 0);
      cell.font = {
        name: FONT_FAMILY,
        size: 10,
        bold: true,
        color: { argb: colNum >= 5 && numResult === 0 ? COLORS.slateMuted : COLORS.slateDark },
      };
      cell.fill = TOTAL_FILL;
      cell.border = DARK_BORDER;
      if (colNum >= 5) {
        cell.alignment = { vertical: 'middle', horizontal: numResult === 0 ? 'center' : 'right' };
        cell.numFmt = QTY_NUM_FMT;
      } else {
        cell.alignment = { vertical: 'middle', horizontal: colNum === 2 ? 'left' : 'center' };
      }
    });
  }

  ws2.autoFilter = { from: 'A5', to: 'K5' };

  // =========================================================================
  // SHEET 3: LOG DETAIL TRANSAKSI (CLEAN 13 COLUMNS — FITS 1 LANDSCAPE PAGE)
  // =========================================================================
  const ws3 = workbook.addWorksheet('Log Detail Transaksi', {
    properties: { tabColor: { argb: COLORS.kpiEmeraldText } },
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 },
    },
  });
  ws3.pageSetup.printTitlesRow = '5:5';

  const cols3 = [
    { width: 8 },  // A: No
    { width: 14 }, // B: Tanggal
    { width: 10 }, // C: Jam
    { width: 17 }, // D: Section
    { width: 32 }, // E: Style
    { width: 13 }, // F: No. LOT
    { width: 17 }, // G: Panel
    { width: 20 }, // H: Size / Rasio
    { width: 11 }, // I: Layer
    { width: 14 }, // J: Qty (Pcs)
    { width: 15 }, // K: Asal Return
    { width: 28 }, // L: Catatan
    { width: 20 }, // M: Petugas
  ];
  cols3.forEach((col, i) => {
    ws3.getColumn(i + 1).width = col.width;
  });

  applySheetBanner(ws3, {
    lastColNum: 13,
    title: `LOG DETAIL TRANSAKSI PRODUKSI — ${String(unitName).toUpperCase()}`,
    subtitle: 'PT UNGARAN SARI GARMENTS  |  BUSANA APPAREL GROUP',
    leftMeta: `Cakupan: ${scopeText}  •  Jumlah Transaksi: ${logs.length} baris`,
    rightMeta: `Dicetak: ${printedAt}`,
  });

  ws3.getRow(4).height = 8;

  const headersC = [
    'No',
    'Tanggal',
    'Jam',
    'Section',
    'Style',
    'No. LOT',
    'Panel',
    'Size / Rasio',
    'Layer',
    'Qty (Pcs)',
    'Asal Return',
    'Catatan',
    'Petugas',
  ];
  const headerRowC = ws3.getRow(5);
  headerRowC.values = headersC;
  headerRowC.height = 26;
  headerRowC.eachCell((cell) => {
    cell.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: COLORS.white } };
    cell.fill = SUBHEADER_FILL;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = HEADER_BORDER;
  });

  const dataStart3 = 6;
  let sumActual = 0;

  if (logs.length === 0) {
    addEmptyNoticeRow(ws3, 13, 'Belum ada catatan transaksi untuk periode / filter yang dipilih.');
  } else {
    logs.forEach((item, idx) => {
      const qtyActual = numVal(item.qty_actual);
      const layerVal = numVal(item.layer);
      sumActual += qtyActual;

      const sizeRatioText = item.ratio || item.size || '-';
      const styleText = item.style || item.po_number || '-';
      const panelText = item.panel_name || '-';
      const noteText = item.defect_note || '-';

      const row = ws3.addRow([
        idx + 1,
        item.production_date || '-',
        String(item.recorded_time || '').slice(0, 5) || '-',
        item.section?.name || '-',
        styleText,
        item.lot_number || '-',
        panelText,
        sizeRatioText,
        layerVal,
        qtyActual,
        item.return_source || '-',
        noteText,
        item.user?.name || '-',
      ]);

      row.height = estimateRowHeight(
        [
          [styleText, 32],
          [sizeRatioText, 20],
          [noteText, 28],
          [panelText, 17],
        ],
        22
      );

      row.eachCell((cell, colNum) => {
        const isZeroNum = (colNum === 9 || colNum === 10) && cell.value === 0;
        cell.font = {
          name: FONT_FAMILY,
          size: 9.5,
          bold: colNum === 10 || colNum === 6,
          color: {
            argb: isZeroNum
              ? COLORS.slateMuted
              : colNum === 6
                ? COLORS.navyMid
                : COLORS.slateDark,
          },
        };
        cell.border = THIN_BORDER;
        if (idx % 2 === 1) cell.fill = ZEBRA_FILL;

        if (colNum === 9 || colNum === 10) {
          cell.alignment = { vertical: 'middle', horizontal: isZeroNum ? 'center' : 'right' };
          cell.numFmt = QTY_NUM_FMT;
        } else if ([5, 7, 8, 12, 13].includes(colNum)) {
          const isDash = cell.value === '-';
          cell.alignment = {
            vertical: 'middle',
            horizontal: isDash ? 'center' : 'left',
            wrapText: true,
          };
          if (isDash) cell.font = { ...cell.font, color: { argb: COLORS.slateMuted } };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }

        // Subtle highlight if a note / defect comment is present
        if (colNum === 12 && item.defect_note) {
          cell.font = { name: FONT_FAMILY, size: 9.5, color: { argb: COLORS.kpiAmberText } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.kpiAmberBg } };
        }
      });
    });

    const dataEnd3 = dataStart3 + logs.length - 1;
    const totalRowC = ws3.addRow([
      '',
      'TOTAL',
      '',
      `${logs.length} transaksi`,
      '',
      '',
      '',
      '',
      '',
      { formula: `SUM(J${dataStart3}:J${dataEnd3})`, result: sumActual },
      '',
      '',
      '',
    ]);
    totalRowC.height = 24;
    totalRowC.eachCell((cell, colNum) => {
      cell.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: COLORS.slateDark } };
      cell.fill = TOTAL_FILL;
      cell.border = DARK_BORDER;
      if (colNum === 10) {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        cell.numFmt = QTY_NUM_FMT;
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      }
    });
  }

  ws3.autoFilter = { from: 'A5', to: 'M5' };

  return workbook;
}

/**
 * Generates & downloads the cleanly styled 3-sheet Excel report.
 */
export async function exportStyledProductionExcel({
  reportData,
  logs = [],
  unitName = 'Cutting Dress 2',
  dateLabel = 'Semua Tanggal',
  filename = 'Laporan_Produksi_Dress2_USG.xlsx',
}) {
  const workbook = buildStyledProductionWorkbook({
    reportData,
    logs,
    unitName,
    dateLabel,
  });
  await downloadWorkbook(workbook, filename);
}

/**
 * Generates a cleanly formatted Excel upload template tailored per section,
 * complete with styled headers, sample rows, and a "Petunjuk Pengisian" sheet.
 */
export async function downloadStyledSectionTemplate(section) {
  const code = section?.code || 'cutting';
  const secName = section?.name || 'Cutting';
  const unit = section?.unit || 'Pcs';

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Ungaran Sari Garments — Production Monitoring';

  const ws = workbook.addWorksheet(`Template ${secName}`, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  let columns = [];
  let sampleRows = [];

  if (code === 'spreading') {
    columns = [
      { header: 'recorded_time', key: 'recorded_time', width: 15 },
      { header: 'po_number', key: 'po_number', width: 18 },
      { header: 'style', key: 'style', width: 26 },
      { header: 'lot_number', key: 'lot_number', width: 15 },
      { header: 'size', key: 'size', width: 18 },
      { header: 'ratio', key: 'ratio', width: 14 },
      { header: 'layer', key: 'layer', width: 12 },
      { header: 'qty_actual', key: 'qty_actual', width: 16 },
      { header: 'defect_note', key: 'defect_note', width: 28 },
    ];
    sampleRows = [
      {
        recorded_time: '09:00',
        po_number: 'S7OLA-T6450M-DEC',
        style: 'S7OLA-T6450M — M-Black, M-Endive',
        lot_number: '613',
        size: 'S, M, L, XL',
        ratio: '(S:1),(M:2),(L:2),(XL:1)',
        layer: 50,
        qty_actual: 300,
        defect_note: '',
      },
      {
        recorded_time: '11:00',
        po_number: '024261-DEC',
        style: '024261 — Col. Low Tide Navy',
        lot_number: '618',
        size: '2, 4, 6, 8, 10',
        ratio: '(2:1),(4:2),(6:2),(8:2),(10:1)',
        layer: 40,
        qty_actual: 320,
        defect_note: '',
      },
    ];
  } else if (code === 'check_replace') {
    columns = [
      { header: 'recorded_time', key: 'recorded_time', width: 15 },
      { header: 'po_number', key: 'po_number', width: 18 },
      { header: 'style', key: 'style', width: 26 },
      { header: 'lot_number', key: 'lot_number', width: 15 },
      { header: 'return_source', key: 'return_source', width: 16 },
      { header: 'panel_name', key: 'panel_name', width: 20 },
      { header: 'size', key: 'size', width: 10 },
      { header: 'qty_actual', key: 'qty_actual', width: 15 },
      { header: 'defect_note', key: 'defect_note', width: 32 },
    ];
    sampleRows = [
      {
        recorded_time: '10:00',
        po_number: 'S7OLA-T6450M-DEC',
        style: 'S7OLA-T6450M — M-Black, M-Endive',
        lot_number: '613',
        return_source: 'Sewing',
        panel_name: 'Front Body',
        size: 'M',
        qty_actual: 12,
        defect_note: 'Ganti panel sesuai LOT 613 (kain bolong)',
      },
      {
        recorded_time: '13:00',
        po_number: '024261-DEC',
        style: '024261 — Col. Low Tide Navy',
        lot_number: '618',
        return_source: 'Washing',
        panel_name: 'Collar',
        size: '4',
        qty_actual: 8,
        defect_note: 'Shading beda warna',
      },
    ];
  } else if (code === 'fuse' || code === 'repinning') {
    columns = [
      { header: 'recorded_time', key: 'recorded_time', width: 15 },
      { header: 'po_number', key: 'po_number', width: 18 },
      { header: 'style', key: 'style', width: 26 },
      { header: 'lot_number', key: 'lot_number', width: 15 },
      { header: 'panel_name', key: 'panel_name', width: 20 },
      { header: 'qty_actual', key: 'qty_actual', width: 15 },
      { header: 'defect_note', key: 'defect_note', width: 30 },
    ];
    sampleRows = [
      {
        recorded_time: '09:00',
        po_number: 'S7OLA-T6450M-DEC',
        style: 'S7OLA-T6450M — M-Black, M-Endive',
        lot_number: '613',
        panel_name: code === 'fuse' ? 'Collar' : 'Front Body',
        qty_actual: 400,
        defect_note: code === 'repinning' ? '2 pin per panel' : '',
      },
    ];
  } else if (code === 'loading' || code === 'sewing') {
    columns = [
      { header: 'recorded_time', key: 'recorded_time', width: 15 },
      { header: 'po_number', key: 'po_number', width: 18 },
      { header: 'style', key: 'style', width: 26 },
      { header: 'lot_number', key: 'lot_number', width: 15 },
      { header: 'panel_name', key: 'panel_name', width: 18 },
      { header: 'size', key: 'size', width: 10 },
      { header: 'sewing_line', key: 'sewing_line', width: 14 },
      { header: 'qty_actual', key: 'qty_actual', width: 15 },
      { header: 'qty_defect', key: 'qty_defect', width: 14 },
      { header: 'defect_note', key: 'defect_note', width: 26 },
    ];
    sampleRows = [
      {
        recorded_time: '09:00',
        po_number: 'PO-USG-2601',
        style: 'OXF-SHIRT-01 COL NAVY',
        lot_number: 'LOT-26A',
        panel_name: 'Complete Set',
        size: 'M',
        sewing_line: '2',
        qty_actual: 1800,
        qty_defect: 0,
        defect_note: '',
      },
      {
        recorded_time: '13:00',
        po_number: 'PO-USG-2602',
        style: 'POLO-PIQUE-14 COL WHITE',
        lot_number: 'LOT-26B',
        panel_name: 'Complete Set',
        size: 'L',
        sewing_line: '3 A/B',
        qty_actual: 1650,
        qty_defect: 0,
        defect_note: '',
      },
    ];
  } else {
    // Cutting & Numbering: simple Style + No. LOT + Qty Pcs (set lengkap)
    columns = [
      { header: 'recorded_time', key: 'recorded_time', width: 15 },
      { header: 'po_number', key: 'po_number', width: 20 },
      { header: 'style', key: 'style', width: 30 },
      { header: 'lot_number', key: 'lot_number', width: 15 },
      { header: 'qty_actual', key: 'qty_actual', width: 15 },
      { header: 'qty_defect', key: 'qty_defect', width: 14 },
      { header: 'defect_note', key: 'defect_note', width: 28 },
    ];
    sampleRows = [
      {
        recorded_time: '09:00',
        po_number: 'S7OLA-T6450M-DEC',
        style: 'S7OLA-T6450M — M-Black, M-Endive',
        lot_number: '613',
        qty_actual: 400,
        qty_defect: 0,
        defect_note: '',
      },
      {
        recorded_time: '11:00',
        po_number: '024261-DEC',
        style: '024261 — Col. Low Tide Navy',
        lot_number: '618',
        qty_actual: 124,
        qty_defect: 0,
        defect_note: '',
      },
    ];
  }

  ws.columns = columns;
  const headerRow = ws.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = NAVY_FILL;
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = THIN_BORDER;
  });

  sampleRows.forEach((data, idx) => {
    const row = ws.addRow(data);
    row.height = 20;
    row.eachCell((cell) => {
      cell.font = { name: 'Calibri', size: 10 };
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
      if (typeof cell.value === 'number') {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        cell.numFmt = '#,##0';
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
    });
  });

  // Sheet 2: Petunjuk Pengisian
  const guide = workbook.addWorksheet('Petunjuk Pengisian');
  guide.columns = [
    { header: 'Kolom', key: 'col', width: 20 },
    { header: 'Keterangan', key: 'desc', width: 62 },
  ];
  const gHeader = guide.getRow(1);
  gHeader.height = 22;
  gHeader.eachCell((c) => {
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = SUBHEADER_FILL;
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    c.border = THIN_BORDER;
  });

  const guideItems = [
    { col: 'recorded_time', desc: 'Jam pencatatan output format 24 jam, contoh: 09:00 atau 13:30.' },
    { col: 'po_number', desc: 'Nomor PO sesuai Cutting Order, contoh: PO-USG-2601.' },
    { col: 'style', desc: 'Nama Style lengkap beserta warna, contoh: OXF-SHIRT-01 COL NAVY.' },
    { col: 'lot_number', desc: 'Nomor LOT kain yang diproses (wajib konsisten untuk matching shade/lot).' },
    { col: 'panel_name', desc: 'Nama panel/komponen kain (Front Body, Back Body, Collar, Cuff, Sleeve, dll).' },
    { col: 'size', desc: 'Ukuran garmen (XS, S, M, L, XL, XXL).' },
    { col: 'qty_actual', desc: `Jumlah hasil aktual dalam satuan ${unit} (angka tanpa titik/koma ribuan).` },
    { col: 'qty_defect', desc: 'Jumlah panel/kain defect atau reject (isi 0 jika tidak ada defect).' },
    { col: 'repair_status', desc: 'Khusus Check & Replace (Spesial Proses): isi pending, repaired, atau rejected.' },
    { col: 'defect_note', desc: 'Catatan jenis defect atau keterangan perbaikan (opsional).' },
  ];

  guideItems.forEach((item, idx) => {
    const r = guide.addRow(item);
    r.height = 20;
    r.eachCell((c, colNum) => {
      c.font = { name: 'Calibri', size: 10, bold: colNum === 1 };
      c.border = THIN_BORDER;
      if (idx % 2 === 1) c.fill = ZEBRA_FILL;
    });
  });

  await downloadWorkbook(workbook, `Template_${code}_USG.xlsx`);
}

/**
 * Generates a styled Excel upload template for Daily Plan Cut (PPIC / Admin).
 */
export async function downloadStyledCutPlanTemplate() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Ungaran Sari Garments — Production Monitoring';

  const ws = workbook.addWorksheet('Template Plan Cut', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  ws.columns = [
    { header: 'line', key: 'line', width: 12 },
    { header: 'buyer', key: 'buyer', width: 14 },
    { header: 'po_number', key: 'po_number', width: 18 },
    { header: 'style', key: 'style', width: 32 },
    { header: 'color', key: 'color', width: 16 },
    { header: 'plan_qty_yds', key: 'plan_qty_yds', width: 15 },
    { header: 'plan_qty_pcs', key: 'plan_qty_pcs', width: 15 },
    { header: 'need_fuse', key: 'need_fuse', width: 13 },
    { header: 'need_repinning', key: 'need_repinning', width: 16 },
    { header: 'panels', key: 'panels', width: 38 },
    { header: 'notes', key: 'notes', width: 24 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = NAVY_FILL;
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = THIN_BORDER;
  });

  const samples = [
    {
      line: '2',
      buyer: 'AR',
      po_number: 'PO-USG-2610',
      style: '02-51631 COL BLACK',
      color: 'Black',
      plan_qty_yds: 900,
      plan_qty_pcs: 850,
      need_fuse: 'Ya',
      need_repinning: 'Tidak',
      panels: 'Front Body, Back Body, Collar, Cuff',
      notes: 'Prioritas pagi',
    },
    {
      line: '5/8A',
      buyer: 'NZ',
      po_number: 'PO-USG-2611',
      style: 'S271868 Col. Blue Mix Patt A, B, C',
      color: 'Blue Mix',
      plan_qty_yds: 300,
      plan_qty_pcs: 260,
      need_fuse: 'Tidak',
      need_repinning: 'Ya',
      panels: 'Front Body, Back Body, Sleeve',
      notes: 'Kain motif, wajib repinning',
    },
  ];

  samples.forEach((s, idx) => {
    const r = ws.addRow(s);
    r.height = 20;
    r.eachCell((c) => {
      c.font = { name: 'Calibri', size: 10 };
      c.border = THIN_BORDER;
      if (idx % 2 === 1) c.fill = ZEBRA_FILL;
      if (typeof c.value === 'number') {
        c.alignment = { vertical: 'middle', horizontal: 'right' };
        c.numFmt = '#,##0';
      }
    });
  });

  const guide = workbook.addWorksheet('Petunjuk');
  guide.columns = [
    { header: 'Kolom', key: 'col', width: 18 },
    { header: 'Keterangan', key: 'desc', width: 64 },
  ];
  const gh = guide.getRow(1);
  gh.height = 22;
  gh.eachCell((c) => {
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = SUBHEADER_FILL;
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    c.border = THIN_BORDER;
  });

  [
    { col: 'line', desc: 'Line sewing tujuan (contoh: 2, 3 A/B, 5/8A, 14 A/B).' },
    { col: 'buyer', desc: 'Nama / kode buyer (contoh: AR, J.Jill, NZ, EF, LP).' },
    { col: 'po_number', desc: 'Nomor PO wajib diisi (contoh: PO-USG-2610).' },
    { col: 'style', desc: 'Nama Style lengkap beserta warna (wajib diisi).' },
    { col: 'plan_qty_yds', desc: 'Target Plan Spreading dalam Pcs (angka).' },
    { col: 'plan_qty_pcs', desc: 'Target Plan Cutting dalam Pcs (angka, wajib diisi).' },
    { col: 'need_fuse', desc: 'Isi Ya jika style ini melewati section Fuse, atau Tidak jika di-skip.' },
    { col: 'need_repinning', desc: 'Isi Ya jika style ini melewati section Repinning, atau Tidak jika di-skip.' },
    { col: 'panels', desc: 'Daftar panel dipisahkan koma (misal: Front Body, Back Body, Collar, Cuff).' },
  ].forEach((g, idx) => {
    const r = guide.addRow(g);
    r.height = 20;
    r.eachCell((c, colNum) => {
      c.font = { name: 'Calibri', size: 10, bold: colNum === 1 };
      c.border = THIN_BORDER;
      if (idx % 2 === 1) c.fill = ZEBRA_FILL;
    });
  });

  await downloadWorkbook(workbook, 'Template_Plan_Cut_Harian_USG.xlsx');
}
