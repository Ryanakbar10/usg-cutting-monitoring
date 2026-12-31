import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

const MONTH_NAMES_ID = [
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

const SUMMARY_CODES = ['H', 'S', 'CT', 'P', 'DR', 'H2', 'A', 'SL'];

const STATUS_COLORS = {
  H: { fill: [220, 252, 231], text: [21, 128, 61] },
  S: { fill: [254, 243, 199], text: [180, 83, 9] },
  CT: { fill: [219, 234, 254], text: [29, 78, 216] },
  P: { fill: [224, 231, 255], text: [67, 56, 202] },
  DR: { fill: [255, 237, 213], text: [194, 65, 12] },
  H2: { fill: [252, 231, 243], text: [190, 24, 93] },
  A: { fill: [255, 228, 230], text: [190, 18, 60] },
  SL: { fill: [243, 232, 255], text: [126, 34, 206] },
};

function formatMonthTitle(monthISO) {
  const [y, m] = String(monthISO || '').split('-').map(Number);
  if (!y || !m) return monthISO || '';
  return `${MONTH_NAMES_ID[m - 1] || ''} ${y}`;
}

function createAttendancePdfDoc(monthlyData) {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const marginX = 8;

  const secName = monthlyData?.section?.name || 'Section';
  const secCode = monthlyData?.section?.code || '';
  const monthLabel = formatMonthTitle(monthlyData?.month);
  const daysInMonth = Number(monthlyData?.days_in_month || 31);
  const days = monthlyData?.days || [];
  const rows = monthlyData?.rows || [];
  const hasRoleCol = secCode === 'fuse' || rows.some((op) => Boolean(op.special_role));
  const baseCols = hasRoleCol ? 4 : 3;

  // Top Navy Header Band (compact so 40+ operators fit cleanly on 1 A4 Landscape page)
  doc.setFillColor(25, 35, 68);
  doc.rect(marginX, 6, pageWidth - marginX * 2, 11.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('DAFTAR ABSENSI OPERATOR', pageWidth / 2, 11.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(203, 213, 225);
  doc.text(
    'PT UNGARAN SARI GARMENTS (BUSANA APPAREL GROUP) - CUTTING DRESS 2',
    pageWidth / 2,
    15.8,
    { align: 'center' }
  );

  // Meta Info Block (SECTION / LEADER / MONTH)
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(7.8);
  const metaY = 21.8;

  const secExtra =
    secCode === 'special_process'
      ? ' (Repinning + C&R)'
      : secCode === 'fuse'
        ? ' (Fuse + Loading)'
        : '';

  doc.setFont('helvetica', 'bold');
  doc.text('SECTION', marginX, metaY);
  doc.text('LEADER', marginX, metaY + 3.8);
  doc.text('MONTH', marginX, metaY + 7.6);

  doc.setFont('helvetica', 'normal');
  doc.text(`: ${secName}${secExtra}`, marginX + 18, metaY);
  doc.text(`: ${monthlyData?.leader_name || '-'}`, marginX + 18, metaY + 3.8);
  doc.text(`: ${monthLabel}`, marginX + 18, metaY + 7.6);

  // Right-side summary badge
  const totalOps = rows.length;
  const totalH = Number(monthlyData?.overall_totals?.H || 0);
  const totalAbs = SUMMARY_CODES.filter((c) => c !== 'H').reduce(
    (sum, c) => sum + Number(monthlyData?.overall_totals?.[c] || 0),
    0
  );
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(pageWidth - marginX - 78, metaY - 2.6, 78, 11.2, 1.8, 1.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text(`TOTAL OPERATOR: ${totalOps} ORG`, pageWidth - marginX - 74, metaY + 1.2);
  doc.setTextColor(21, 128, 61);
  doc.text(`HADIR: ${totalH}`, pageWidth - marginX - 74, metaY + 5.8);
  doc.setTextColor(190, 18, 60);
  doc.text(`TIDAK HADIR: ${totalAbs}`, pageWidth - marginX - 38, metaY + 5.8);

  // Build Table Headers (2 rows)
  const headRow1 = [
    { content: 'NO', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
    { content: 'NAMA', rowSpan: 2, styles: { halign: 'left', valign: 'middle' } },
    { content: 'NIK', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
    ...(hasRoleCol
      ? [{ content: 'TUGAS', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } }]
      : []),
    {
      content: `DATE (${monthLabel.toUpperCase()})`,
      colSpan: daysInMonth,
      styles: { halign: 'center' },
    },
    {
      content: 'REKAP',
      colSpan: SUMMARY_CODES.length,
      styles: { halign: 'center', fillColor: [15, 23, 42] },
    },
  ];

  const headRow2 = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dayObj = days[d - 1];
    const isWorkdayOverride = Boolean(dayObj?.is_workday_override);
    const isRedDay =
      dayObj?.is_red_day !== undefined
        ? Boolean(dayObj.is_red_day)
        : Boolean((dayObj?.is_sunday && !isWorkdayOverride) || dayObj?.is_holiday);
    headRow2.push({
      content: String(d),
      styles: isWorkdayOverride
        ? { fillColor: [209, 250, 229], textColor: [6, 95, 70], halign: 'center' }
        : isRedDay
          ? { fillColor: [254, 205, 211], textColor: [159, 18, 57], halign: 'center' }
          : { fillColor: [30, 58, 138], textColor: [255, 255, 255], halign: 'center' },
    });
  }
  SUMMARY_CODES.forEach((code) => {
    headRow2.push({
      content: code,
      styles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], halign: 'center' },
    });
  });

  // Build Body Rows
  const bodyRows = rows.map((op) => {
    const r = [String(op.no), op.name || '-', op.nik || ''];
    if (hasRoleCol) {
      r.push(op.special_role || '');
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const code = op.records?.[String(d)] || '';
      r.push(code);
    }
    SUMMARY_CODES.forEach((code) => {
      r.push(String(Number(op.totals?.[code] || 0)));
    });
    return r;
  });

  // Total Hadir Footer Row
  const totalRow = [
    {
      content: 'TOTAL HADIR PER HARI',
      colSpan: baseCols,
      styles: {
        halign: 'center',
        fontStyle: 'bold',
        fillColor: [30, 58, 138],
        textColor: [255, 255, 255],
      },
    },
  ];
  for (let d = 1; d <= daysInMonth; d++) {
    const hCount = Number(monthlyData?.daily_totals?.[d]?.H || 0);
    totalRow.push({
      content: hCount > 0 ? String(hCount) : '',
      styles: {
        halign: 'center',
        fontStyle: 'bold',
        fillColor: [236, 253, 245],
        textColor: [21, 128, 61],
      },
    });
  }
  SUMMARY_CODES.forEach((code) => {
    totalRow.push({
      content: String(Number(monthlyData?.overall_totals?.[code] || 0)),
      styles: {
        halign: 'center',
        fontStyle: 'bold',
        fillColor: [226, 232, 240],
        textColor: [15, 23, 42],
      },
    });
  });
  bodyRows.push(totalRow);

  // Column widths tuned for 281mm usable width on A4 Landscape (extra room on H so 3-4 digit totals never wrap)
  const usableWidth = pageWidth - marginX * 2; // 281mm
  const fixedNo = hasRoleCol ? 6.0 : 6.5;
  const fixedName = hasRoleCol ? 32.0 : 35.0;
  const fixedNik = hasRoleCol ? 15.5 : 16.5;
  const fixedRole = hasRoleCol ? 18.0 : 0;
  const summaryWidths = SUMMARY_CODES.map((code) => (code === 'H' ? 7.6 : 5.2));
  const totalSummaryW = summaryWidths.reduce((a, b) => a + b, 0);
  const remainingForDays = usableWidth - fixedNo - fixedName - fixedNik - fixedRole - totalSummaryW;
  const dayColW = remainingForDays / daysInMonth;

  // Dynamic single-page vertical auto-fit so ALL sections (even 40+ operators) stay on 1 crisp A4 page
  const startY = 32;
  const reservedBottom = 25; // Legend + Signature block at bottom of Page 1
  const headAndTotalH = 12.5;
  const availBodyH = pageHeight - startY - reservedBottom - headAndTotalH; // ~140.5mm
  const isDense = rows.length > 22;
  const targetRowH = rows.length > 0 ? Math.min(4.9, Math.max(2.1, availBodyH / rows.length)) : 4.9;
  const bodyFontSize = isDense ? Math.max(4.6, Math.min(6.3, targetRowH * 1.52)) : 6.6;
  const textLineH = bodyFontSize * 0.3527 * 1.15;
  const padV = isDense ? Math.max(0.22, Math.min(0.85, (targetRowH - textLineH) / 2)) : 1.0;

  const columnStyles = {
    0: { cellWidth: fixedNo, halign: 'center' },
    1: { cellWidth: fixedName, halign: 'left', fontStyle: 'bold', overflow: 'ellipsize' },
    2: { cellWidth: fixedNik, halign: 'center', overflow: 'ellipsize' },
  };
  if (hasRoleCol) {
    columnStyles[3] = { cellWidth: fixedRole, halign: 'center', overflow: 'ellipsize' };
  }
  for (let d = 0; d < daysInMonth; d++) {
    columnStyles[baseCols + d] = { cellWidth: dayColW, halign: 'center' };
  }
  SUMMARY_CODES.forEach((_, idx) => {
    columnStyles[baseCols + daysInMonth + idx] = {
      cellWidth: summaryWidths[idx],
      halign: 'center',
      fillColor: [248, 250, 252],
    };
  });

  const totalRowIdx = bodyRows.length - 1;

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX, bottom: 6 },
    head: [headRow1, headRow2],
    body: bodyRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: bodyFontSize,
      cellPadding: { top: padV, bottom: padV, left: 0.5, right: 0.5 },
      minCellHeight: isDense ? targetRowH : 0,
      lineColor: [203, 213, 225],
      lineWidth: 0.18,
      textColor: [30, 41, 59],
      valign: 'middle',
    },
    headStyles: {
      fillColor: [25, 35, 68],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: isDense ? 5.8 : 6.4,
      cellPadding: isDense ? 0.7 : 1.1,
      minCellHeight: 0,
    },
    columnStyles,
    didParseCell(data) {
      if (data.section !== 'body' || data.row.index === totalRowIdx) return;

      const col = data.column.index;
      // Special Role column (when present)
      if (hasRoleCol && col === 3) {
        const rawRole = String(data.cell.raw || '').trim();
        if (rawRole === 'Trial Fuse') {
          data.cell.styles.fillColor = [238, 242, 255];
          data.cell.styles.textColor = [67, 56, 202];
          data.cell.styles.fontStyle = 'bold';
        } else if (rawRole === 'Set Interlining') {
          data.cell.styles.fillColor = [224, 242, 254];
          data.cell.styles.textColor = [3, 105, 161];
          data.cell.styles.fontStyle = 'bold';
        } else if (rawRole) {
          data.cell.styles.fillColor = [241, 245, 249];
          data.cell.styles.textColor = [51, 65, 85];
          data.cell.styles.fontStyle = 'bold';
        }
        return;
      }

      // Day columns: baseCols .. baseCols + daysInMonth - 1
      if (col >= baseCols && col < baseCols + daysInMonth) {
        const rawCode = String(data.cell.raw || '').trim();
        const dayObj = days[col - baseCols];
        if (rawCode === 'H') {
          data.cell.styles.fillColor = STATUS_COLORS.H.fill;
          data.cell.styles.textColor = STATUS_COLORS.H.text;
          data.cell.text = ['']; // Drawn as crisp vector checkmark in didDrawCell
        } else if (STATUS_COLORS[rawCode]) {
          data.cell.styles.fillColor = STATUS_COLORS[rawCode].fill;
          data.cell.styles.textColor = STATUS_COLORS[rawCode].text;
          data.cell.styles.fontStyle = 'bold';
        } else if (
          dayObj?.is_red_day !== undefined
            ? Boolean(dayObj.is_red_day)
            : Boolean((dayObj?.is_sunday && !dayObj?.is_workday_override) || dayObj?.is_holiday)
        ) {
          data.cell.styles.fillColor = [255, 241, 242];
        }
      }

      // Summary columns: dim zero values
      if (col >= baseCols + daysInMonth) {
        const numVal = Number(data.cell.raw || 0);
        data.cell.styles.fontStyle = numVal > 0 ? 'bold' : 'normal';
        data.cell.styles.textColor = numVal > 0 ? [15, 23, 42] : [148, 163, 184];
      }
    },
    didDrawCell(data) {
      if (data.section !== 'body' || data.row.index === totalRowIdx) return;
      const col = data.column.index;
      if (col >= baseCols && col < baseCols + daysInMonth && String(data.cell.raw || '').trim() === 'H') {
        const cx = data.cell.x + data.cell.width / 2;
        const cy = data.cell.y + data.cell.height / 2;
        const s = Math.min(1.1, Math.max(0.6, data.cell.height * 0.25));
        doc.setDrawColor(21, 128, 61);
        doc.setLineWidth(Math.max(0.3, s * 0.36));
        doc.line(cx - s, cy + s * 0.08, cx - s * 0.25, cy + s * 0.85);
        doc.line(cx - s * 0.25, cy + s * 0.85, cx + s * 1.08, cy - s * 0.85);
      }
    },
  });

  // Official Legend (KETERANGAN) + Signature Block below table (always stays on Page 1)
  const finalY = doc.lastAutoTable?.finalY || 140;
  let bottomY = Math.min(finalY + 4, pageHeight - 21);
  if (finalY + 20 > pageHeight) {
    doc.addPage();
    bottomY = 14;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(15, 23, 42);
  doc.text('KETERANGAN:', marginX, bottomY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(51, 65, 85);

  const legendLeft = [
    '1. SAKIT (S)',
    '2. CUTI (CT)',
    '3. PERMITION / IZIN (P)',
    '4. SAKIT DENGAN SURAT DARI KLINIK PERUSAHAAN / RS (DR)',
  ];
  const legendRight = [
    '5. MELAHIRKAN (H2)',
    '6. TANPA KETERANGAN / ALFA (A)',
    '7. SAKIT LAMA (SL)',
    'CENTANG HIJAU (H) = HADIR BEKERJA',
  ];

  legendLeft.forEach((txt, i) => {
    doc.text(txt, marginX, bottomY + 3.6 + i * 3.2);
  });
  legendRight.forEach((txt, i) => {
    doc.text(txt, marginX + 86, bottomY + 3.6 + i * 3.2);
  });

  // Signature Boxes on right side
  const sigX1 = pageWidth - marginX - 88;
  const sigX2 = pageWidth - marginX - 42;
  doc.setFontSize(6.8);
  doc.setTextColor(51, 65, 85);
  doc.text('Dibuat oleh,', sigX1 + 18, bottomY, { align: 'center' });
  doc.text('Diketahui oleh,', sigX2 + 18, bottomY, { align: 'center' });

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.line(sigX1, bottomY + 13.5, sigX1 + 36, bottomY + 13.5);
  doc.line(sigX2, bottomY + 13.5, sigX2 + 36, bottomY + 13.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.text(monthlyData?.leader_name || 'Leader Section', sigX1 + 18, bottomY + 17, {
    align: 'center',
  });
  doc.text('SPV / Manager Cutting', sigX2 + 18, bottomY + 17, { align: 'center' });

  const safeSec = secName.replace(/[^A-Za-z0-9]+/g, '_');
  const fileName = `Daftar_Absensi_${safeSec}_${monthlyData?.month || 'bulanan'}.pdf`;

  return { doc, fileName };
}

export function buildAttendancePdfBlobUrl(monthlyData) {
  const { doc, fileName } = createAttendancePdfDoc(monthlyData);
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  return { blobUrl, fileName };
}

export function downloadAttendancePdf(monthlyData) {
  const { doc, fileName } = createAttendancePdfDoc(monthlyData);
  doc.save(fileName);
}

function createCombinedAttendancePdfDoc(summaryData) {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const monthLabel = formatMonthTitle(summaryData?.month);
  const teams = summaryData?.teams || [];
  const directSub = summaryData?.direct_subtotal || {};
  const indirectSub = summaryData?.indirect_subtotal || {};
  const grand = summaryData?.grand_total || {};

  // Header Banner
  doc.setFillColor(25, 35, 68);
  doc.rect(marginX, 8, pageWidth - marginX * 2, 14, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('REKAP ABSENSI BULANAN GABUNGAN (SEMUA TIM)', pageWidth / 2, 14.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(
    `PT UNGARAN SARI GARMENTS (BUSANA APPAREL GROUP) — CUTTING DRESS 2 • BULAN: ${monthLabel.toUpperCase()}`,
    pageWidth / 2,
    19.8,
    { align: 'center' }
  );

  const head = [[
    'NO',
    'TIM / SECTION',
    'GRUP',
    'MP',
    'HARI',
    'H',
    'S',
    'CT',
    'P',
    'DR',
    'H2',
    'A',
    'SL',
    'TOTAL ABSEN',
    '% HADIR',
  ]];

  const directTeams = teams.filter((t) => t.staff_group === 'direct');
  const indirectTeams = teams.filter((t) => t.staff_group === 'indirect');

  const body = [];
  let no = 1;
  directTeams.forEach((t) => {
    body.push([
      String(no++),
      t.code === 'fuse' ? 'Fuse (Fuse + Loading)' : t.code === 'special_process' ? 'Spesial Proses (Repinning + C&R)' : t.name,
      'Direct Staff',
      String(t.total_mp),
      String(t.recorded_days),
      ...SUMMARY_CODES.map((c) => String(Number(t.totals?.[c] || 0))),
      String(Number(t.total_absent || 0)),
      `${Number(t.attendance_pct || 0).toFixed(1)}%`,
    ]);
  });

  body.push([
    { content: 'SUBTOTAL DIRECT STAFF', colSpan: 3, styles: { halign: 'right', fontStyle: 'bold', fillColor: [241, 245, 249] } },
    { content: String(directSub.total_mp || 0), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
    { content: '-', styles: { fillColor: [241, 245, 249] } },
    ...SUMMARY_CODES.map((c) => ({ content: String(Number(directSub.totals?.[c] || 0)), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } })),
    { content: String(Number(directSub.total_absent || 0)), styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [190, 18, 60] } },
    { content: `${Number(directSub.attendance_pct || 0).toFixed(1)}%`, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [21, 128, 61] } },
  ]);

  indirectTeams.forEach((t) => {
    body.push([
      String(no++),
      t.name,
      'Indirect Staff',
      String(t.total_mp),
      String(t.recorded_days),
      ...SUMMARY_CODES.map((c) => String(Number(t.totals?.[c] || 0))),
      String(Number(t.total_absent || 0)),
      `${Number(t.attendance_pct || 0).toFixed(1)}%`,
    ]);
  });

  body.push([
    { content: 'GRAND TOTAL (SEMUA TIM)', colSpan: 3, styles: { halign: 'right', fontStyle: 'bold', fillColor: [25, 35, 68], textColor: [255, 255, 255] } },
    { content: String(grand.total_mp || 0), styles: { fontStyle: 'bold', fillColor: [25, 35, 68], textColor: [255, 255, 255] } },
    { content: String(summaryData?.recorded_days || 0), styles: { fontStyle: 'bold', fillColor: [25, 35, 68], textColor: [255, 255, 255] } },
    ...SUMMARY_CODES.map((c) => ({ content: String(Number(grand.totals?.[c] || 0)), styles: { fontStyle: 'bold', fillColor: [25, 35, 68], textColor: [255, 255, 255] } })),
    { content: String(Number(grand.total_absent || 0)), styles: { fontStyle: 'bold', fillColor: [25, 35, 68], textColor: [254, 205, 211] } },
    { content: `${Number(grand.attendance_pct || 0).toFixed(1)}%`, styles: { fontStyle: 'bold', fillColor: [25, 35, 68], textColor: [167, 243, 208] } },
  ]);

  autoTable(doc, {
    startY: 27,
    margin: { left: marginX, right: marginX },
    head,
    body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.2,
      halign: 'center',
      valign: 'middle',
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      1: { halign: 'left', fontStyle: 'bold' },
      2: { halign: 'center' },
    },
  });

  const bottomY = (doc.lastAutoTable?.finalY || 120) + 10;
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Keterangan: H = Hadir • S = Sakit • CT = Cuti • P = Permition • DR = Surat Klinik/RS • H2 = Melahirkan • A = Alfa • SL = Sakit Lama', marginX, bottomY);

  const fileName = `Rekap_Absensi_Gabungan_${summaryData?.month || 'bulanan'}.pdf`;
  return { doc, fileName };
}

export function buildCombinedAttendancePdfBlobUrl(summaryData) {
  const { doc, fileName } = createCombinedAttendancePdfDoc(summaryData);
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  return { blobUrl, fileName };
}

export function downloadCombinedAttendancePdf(summaryData) {
  const { doc, fileName } = createCombinedAttendancePdfDoc(summaryData);
  doc.save(fileName);
}
