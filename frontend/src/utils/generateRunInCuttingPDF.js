import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

const MONTHS_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const MONTHS_FULL_ID = [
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

const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function formatShortDateID(isoDate) {
  if (!isoDate) return 'Semua Tanggal';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return `${d.getDate()} ${MONTHS_SHORT_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function formatPrintTimestampID(dateObj = new Date()) {
  const dayName = DAYS_ID[dateObj.getDay()];
  const day = dateObj.getDate();
  const month = MONTHS_FULL_ID[dateObj.getMonth()];
  const year = dateObj.getFullYear();
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');
  return `${dayName}, ${day} ${month} ${year}, ${hh}.${mm} WIB`;
}

function formatQtyCell(val) {
  const num = Number(val || 0);
  if (!num || num === 0) return '-';
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: num % 1 === 0 ? 0 : 1,
  }).format(num);
}

/**
 * Generates an A4 Landscape "LAPORAN PRODUKSI: RUN IN CUTTING" PDF
 * matching the Ungaran Sari Garments factory report layout.
 */
export function generateRunInCuttingPDF(reportData, options = {}) {
  const {
    unitName = 'Cutting Dress 2',
    mode = 'download', // 'download' | 'preview'
  } = options;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  const meta = reportData?.meta || {};
  const summaryRows = reportData?.summary_by_style || [];
  const totals = reportData?.totals || {};
  const lotRows = reportData?.details_by_lot || [];

  const dateLabel = meta.date
    ? formatShortDateID(meta.date)
    : meta.date_from || meta.date_to
      ? `${formatShortDateID(meta.date_from)} s/d ${formatShortDateID(meta.date_to)}`
      : 'Semua Tanggal';

  const scopeText = `${meta.line || 'All Lines'} - ${dateLabel}`;

  // =========================================================================
  // PAGE 1: HEADER + A. RINGKASAN PER STYLE
  // =========================================================================
  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(0, 0, 0);
  doc.text(
    `LAPORAN PRODUKSI: RUN IN CUTTING — ${String(unitName).toUpperCase()}`,
    marginX,
    15
  );

  doc.setFont('times', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    `Tanggal Cetak: ${formatPrintTimestampID(new Date())}`,
    pageWidth - marginX,
    15,
    { align: 'right' }
  );

  // Horizontal rule under header
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.45);
  doc.line(marginX, 17.5, pageWidth - marginX, 17.5);

  // Meta block: Cakupan & Jumlah style
  doc.setFont('times', 'bold');
  doc.setFontSize(8.5);
  doc.text('Cakupan', marginX, 23);
  doc.text(`: ${scopeText}`, marginX + 24, 23);

  doc.text('Jumlah style', marginX, 27.5);
  doc.text(`: ${meta.style_count ?? summaryRows.length}`, marginX + 24, 27.5);

  // Section A Title
  doc.setFont('times', 'bold');
  doc.setFontSize(9);
  doc.text('A. Ringkasan per Style', marginX, 34);

  const tableABody = summaryRows.map((row) => [
    row.line || '-',
    row.buyer || '-',
    row.style || '-',
    formatQtyCell(row.spreading),
    formatQtyCell(row.cutting),
    formatQtyCell(row.numbering),
    formatQtyCell(row.repinning),
    formatQtyCell(row.check_replace),
    formatQtyCell(row.fuse),
    formatQtyCell(row.loading),
    formatQtyCell(row.lot_count),
  ]);

  // Add TOTAL row at bottom of Table A
  tableABody.push([
    'TOTAL',
    '',
    `${summaryRows.length} style`,
    formatQtyCell(totals.spreading),
    formatQtyCell(totals.cutting),
    formatQtyCell(totals.numbering),
    formatQtyCell(totals.repinning),
    formatQtyCell(totals.check_replace),
    formatQtyCell(totals.fuse),
    formatQtyCell(totals.loading),
    '',
  ]);

  autoTable(doc, {
    startY: 36.5,
    margin: { left: marginX, right: marginX, bottom: 18 },
    tableWidth: contentWidth,
    theme: 'grid',
    head: [
      [
        'Line',
        'Buyer',
        'Style',
        'Spreading',
        'Cutting',
        'Numbering',
        'Repinning',
        'Spesial',
        'Fuse',
        'Loading',
        'Lot',
      ],
    ],
    body: tableABody,
    styles: {
      font: 'times',
      fontSize: 8.5,
      fontStyle: 'bold',
      textColor: [0, 0, 0],
      fillColor: [255, 255, 255],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      halign: 'center',
      valign: 'middle',
      cellPadding: { top: 1.6, right: 1.8, bottom: 1.6, left: 1.8 },
    },
    headStyles: {
      font: 'times',
      fontStyle: 'bold',
      fontSize: 8.5,
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.35,
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 18 },
      1: { cellWidth: 18 },
      2: { cellWidth: 78, halign: 'center' },
      3: { cellWidth: 22 },
      4: { cellWidth: 20 },
      5: { cellWidth: 23 },
      6: { cellWidth: 22 },
      7: { cellWidth: 20 },
      8: { cellWidth: 18 },
      9: { cellWidth: 18 },
      10: { cellWidth: 12 },
    },
    didParseCell: (data) => {
      // Bold thick border on TOTAL row
      if (data.section === 'body' && data.row.index === tableABody.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.lineWidth = 0.35;
      }
    },
  });

  // =========================================================================
  // PAGE 2+: B. RINCIAN PER LOT
  // =========================================================================
  doc.addPage('a4', 'landscape');

  doc.setFont('times', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text('B. Rincian per Lot', marginX, 16);

  const tableBBody = lotRows.length
    ? lotRows.map((row) => [
        row.line || '-',
        row.style || '-',
        formatShortDateID(row.production_date),
        row.lot_number || '-',
        formatQtyCell(row.spreading),
        formatQtyCell(row.cutting),
        formatQtyCell(row.numbering),
        formatQtyCell(row.repinning),
        formatQtyCell(row.check_replace),
        formatQtyCell(row.fuse),
        formatQtyCell(row.loading),
      ])
    : [['-', 'Belum ada rincian data lot pada cakupan ini', '-', '-', '-', '-', '-', '-', '-', '-', '-']];

  autoTable(doc, {
    startY: 18.5,
    margin: { left: marginX, right: marginX, top: 16, bottom: 18 },
    tableWidth: contentWidth,
    theme: 'grid',
    head: [
      [
        'Line',
        'Style',
        'Tanggal',
        'Lot',
        'Spreading',
        'Cutting',
        'Numbering',
        'Repinning',
        'Spesial',
        'Fuse',
        'Loading',
      ],
    ],
    body: tableBBody,
    styles: {
      font: 'times',
      fontSize: 8.5,
      fontStyle: 'bold',
      textColor: [0, 0, 0],
      fillColor: [255, 255, 255],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      halign: 'center',
      valign: 'middle',
      cellPadding: { top: 1.5, right: 1.8, bottom: 1.5, left: 1.8 },
    },
    headStyles: {
      font: 'times',
      fontStyle: 'bold',
      fontSize: 8.5,
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.35,
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 17 },
      1: { cellWidth: 74, halign: 'center' },
      2: { cellWidth: 25 },
      3: { cellWidth: 19 },
      4: { cellWidth: 21 },
      5: { cellWidth: 19 },
      6: { cellWidth: 22 },
      7: { cellWidth: 21 },
      8: { cellWidth: 18 },
      9: { cellWidth: 16 },
      10: { cellWidth: 17 },
    },
  });

  // =========================================================================
  // FOOTER ON EVERY PAGE ("Garment Production Tracker - ..." & "Halaman X dari Y")
  // =========================================================================
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);
    doc.line(marginX, pageHeight - 13.5, pageWidth - marginX, pageHeight - 13.5);

    doc.setFont('times', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(0, 0, 0);
    doc.text(
      `Garment Production Tracker - ${unitName}`,
      marginX,
      pageHeight - 9
    );
    doc.text(
      `Halaman ${i} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 9,
      { align: 'right' }
    );
  }

  const safeDate = meta.date || 'all';
  const fileName = `Laporan_Run_In_Cutting_Dress2_USG_${safeDate}.pdf`;

  if (mode === 'preview') {
    const blobUrl = doc.output('bloburl');
    window.open(blobUrl, '_blank', 'noopener,noreferrer');
  } else {
    doc.save(fileName);
  }
}
