import ExcelJS from 'exceljs';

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

const STATUS_STYLE = {
  H: { label: '✓', fill: 'DCFCE7', font: '15803D' },
  S: { label: 'S', fill: 'FEF3C7', font: 'B45309' },
  CT: { label: 'CT', fill: 'DBEAFE', font: '1D4ED8' },
  P: { label: 'P', fill: 'E0E7FF', font: '4338CA' },
  DR: { label: 'DR', fill: 'FFEDD5', font: 'C2410C' },
  H2: { label: 'H2', fill: 'FCE7F3', font: 'BE185D' },
  A: { label: 'A', fill: 'FFE4E6', font: 'BE123C' },
  SL: { label: 'SL', fill: 'F3E8FF', font: '7E22CE' },
};

const SUMMARY_CODES = ['H', 'S', 'CT', 'P', 'DR', 'H2', 'A', 'SL'];

function formatMonthTitle(monthISO) {
  const [y, m] = String(monthISO || '').split('-').map(Number);
  if (!y || !m) return monthISO || '';
  return `${MONTH_NAMES_ID[m - 1] || ''} ${y}`;
}

export async function exportMonthlyAttendanceExcel(monthlyData) {
  if (!monthlyData) return;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'PT Ungaran Sari Garments — Cutting Monitoring System';
  wb.created = new Date();

  const secName = monthlyData.section?.name || 'Section';
  const secCode = monthlyData.section?.code || '';
  const monthLabel = formatMonthTitle(monthlyData.month);
  const daysInMonth = Number(monthlyData.days_in_month || 31);
  const days = monthlyData.days || [];
  const rows = monthlyData.rows || [];
  const hasRoleCol = secCode === 'fuse' || rows.some((op) => Boolean(op.special_role));
  const baseCols = hasRoleCol ? 4 : 3;
  const totalCols = baseCols + daysInMonth + SUMMARY_CODES.length;

  const ws = wb.addWorksheet(`Absensi ${secName}`.slice(0, 31), {
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
    views: [{ state: 'frozen', xSplit: baseCols, ySplit: 7 }],
  });

  const thinBorder = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  // Title Row
  ws.mergeCells(1, 1, 1, totalCols);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = 'DAFTAR ABSENSI OPERATOR';
  titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF192344' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 28;

  // Subtitle
  ws.mergeCells(2, 1, 2, totalCols);
  const subCell = ws.getCell(2, 1);
  subCell.value = 'PT UNGARAN SARI GARMENTS (BUSANA APPAREL GROUP) — CUTTING DRESS 2';
  subCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF334155' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 19;

  // Meta Info Rows (SECTION / LEADER / MONTH)
  ws.getCell(3, 1).value = 'SECTION';
  ws.getCell(3, 2).value = `: ${secName}`;
  ws.getCell(4, 1).value = 'LEADER';
  ws.getCell(4, 2).value = `: ${monthlyData.leader_name || '-'}`;
  ws.getCell(5, 1).value = 'MONTH';
  ws.getCell(5, 2).value = `: ${monthLabel}`;

  for (const r of [3, 4, 5]) {
    ws.getCell(r, 1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E293B' } };
    ws.getCell(r, 2).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    ws.getRow(r).height = 17;
  }

  // Table Headers (Rows 6 & 7)
  ws.mergeCells(6, 1, 7, 1);
  ws.mergeCells(6, 2, 7, 2);
  ws.mergeCells(6, 3, 7, 3);
  if (hasRoleCol) {
    ws.mergeCells(6, 4, 7, 4);
  }
  ws.mergeCells(6, baseCols + 1, 6, baseCols + daysInMonth);
  ws.mergeCells(6, baseCols + 1 + daysInMonth, 6, totalCols);

  ws.getCell(6, 1).value = 'NO';
  ws.getCell(6, 2).value = 'NAMA';
  ws.getCell(6, 3).value = 'NIK';
  if (hasRoleCol) {
    ws.getCell(6, 4).value = 'TUGAS KHUSUS';
  }
  ws.getCell(6, baseCols + 1).value = `DATE (${monthLabel.toUpperCase()})`;
  ws.getCell(6, baseCols + 1 + daysInMonth).value = 'REKAP';

  for (let d = 1; d <= daysInMonth; d++) {
    const dayObj = days[d - 1];
    const isWorkdayOverride = Boolean(dayObj?.is_workday_override);
    const isRedDay =
      dayObj?.is_red_day !== undefined
        ? Boolean(dayObj.is_red_day)
        : Boolean((dayObj?.is_sunday && !isWorkdayOverride) || dayObj?.is_holiday);
    const cell = ws.getCell(7, baseCols + d);
    cell.value = d;
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {
        argb: isWorkdayOverride ? 'FFD1FAE5' : isRedDay ? 'FFFECDD3' : 'FF1E3A8A',
      },
    };
    cell.font = {
      name: 'Calibri',
      size: 9,
      bold: true,
      color: {
        argb: isWorkdayOverride ? 'FF065F46' : isRedDay ? 'FF9F1239' : 'FFFFFFFF',
      },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = thinBorder;
  }

  SUMMARY_CODES.forEach((code, idx) => {
    const c = ws.getCell(7, baseCols + 1 + daysInMonth + idx);
    c.value = code;
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    c.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = thinBorder;
  });

  for (let col = 1; col <= totalCols; col++) {
    const c6 = ws.getCell(6, col);
    c6.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF192344' } };
    c6.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c6.alignment = { horizontal: 'center', vertical: 'middle' };
    c6.border = thinBorder;
  }
  for (let col = 1; col <= baseCols; col++) {
    ws.getCell(7, col).border = thinBorder;
  }
  ws.getRow(6).height = 20;
  ws.getRow(7).height = 20;

  // Data Rows
  let curRow = 8;
  rows.forEach((op, idx) => {
    const row = ws.getRow(curRow);
    row.height = 19;
    const zebra = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';

    const cNo = ws.getCell(curRow, 1);
    cNo.value = op.no;
    cNo.alignment = { horizontal: 'center', vertical: 'middle' };
    cNo.font = { name: 'Calibri', size: 10 };
    cNo.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
    cNo.border = thinBorder;

    const cName = ws.getCell(curRow, 2);
    cName.value = op.name;
    cName.alignment = { horizontal: 'left', vertical: 'middle' };
    cName.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cName.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
    cName.border = thinBorder;

    const cNik = ws.getCell(curRow, 3);
    cNik.value = op.nik || '';
    cNik.alignment = { horizontal: 'center', vertical: 'middle' };
    cNik.font = { name: 'Calibri', size: 9, color: { argb: 'FF475569' } };
    cNik.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
    cNik.border = thinBorder;

    if (hasRoleCol) {
      const cRole = ws.getCell(curRow, 4);
      const roleVal = op.special_role || '';
      cRole.value = roleVal;
      cRole.alignment = { horizontal: 'center', vertical: 'middle' };
      cRole.border = thinBorder;
      if (roleVal === 'Trial Fuse') {
        cRole.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } };
        cRole.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF4338CA' } };
      } else if (roleVal === 'Set Interlining') {
        cRole.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
        cRole.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0369A1' } };
      } else {
        cRole.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
        cRole.font = { name: 'Calibri', size: 9, color: { argb: 'FF94A3B8' } };
      }
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const code = op.records?.[String(d)] || '';
      const dayObj = days[d - 1];
      const cell = ws.getCell(curRow, baseCols + d);
      const st = STATUS_STYLE[code];
      cell.value = st ? st.label : '';
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = thinBorder;

      if (st) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${st.fill}` } };
        cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: `FF${st.font}` } };
      } else if (
        dayObj?.is_red_day !== undefined
          ? Boolean(dayObj.is_red_day)
          : Boolean((dayObj?.is_sunday && !dayObj?.is_workday_override) || dayObj?.is_holiday)
      ) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF1F2' } };
      } else {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
      }
    }

    SUMMARY_CODES.forEach((code, sIdx) => {
      const val = Number(op.totals?.[code] || 0);
      const cell = ws.getCell(curRow, baseCols + 1 + daysInMonth + sIdx);
      cell.value = val > 0 ? val : 0;
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.font = {
        name: 'Calibri',
        size: 9,
        bold: val > 0,
        color: { argb: val > 0 ? 'FF0F172A' : 'FF94A3B8' },
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      cell.border = thinBorder;
    });

    curRow++;
  });

  // Total Hadir Row
  ws.mergeCells(curRow, 1, curRow, baseCols);
  const totLabel = ws.getCell(curRow, 1);
  totLabel.value = 'TOTAL HADIR PER HARI';
  totLabel.alignment = { horizontal: 'center', vertical: 'middle' };
  totLabel.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
  totLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  for (let col = 1; col <= baseCols; col++) {
    ws.getCell(curRow, col).border = thinBorder;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const hCount = Number(monthlyData.daily_totals?.[d]?.H || 0);
    const cell = ws.getCell(curRow, baseCols + d);
    cell.value = hCount > 0 ? hCount : '';
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF15803D' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
    cell.border = thinBorder;
  }

  SUMMARY_CODES.forEach((code, sIdx) => {
    const val = Number(monthlyData.overall_totals?.[code] || 0);
    const cell = ws.getCell(curRow, baseCols + 1 + daysInMonth + sIdx);
    cell.value = val;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.border = thinBorder;
  });
  ws.getRow(curRow).height = 20;

  // Legend (KETERANGAN) exactly matching official factory form
  curRow += 2;
  const legendTitle = ws.getCell(curRow, 1);
  legendTitle.value = 'KETERANGAN:';
  legendTitle.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
  curRow++;

  const legendItems = [
    '✓ = HADIR (H)',
    '1. SAKIT (S)',
    '2. CUTI (CT)',
    '3. PERMITION / IZIN (P)',
    '4. SAKIT DENGAN SURAT DARI KLINIK PERUSAHAAN / RS (DR)',
    '5. MELAHIRKAN (H2)',
    '6. TANPA KETERANGAN / ALFA (A)',
    '7. SAKIT LAMA (SL)',
  ];
  legendItems.forEach((text) => {
    ws.getCell(curRow, 1).value = text;
    ws.getCell(curRow, 1).font = { name: 'Calibri', size: 9, color: { argb: 'FF334155' } };
    curRow++;
  });

  // Column Widths
  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 24;
  ws.getColumn(3).width = 14;
  if (hasRoleCol) {
    ws.getColumn(4).width = 16;
  }
  for (let d = 1; d <= daysInMonth; d++) {
    ws.getColumn(baseCols + d).width = 4.2;
  }
  SUMMARY_CODES.forEach((_, idx) => {
    ws.getColumn(baseCols + 1 + daysInMonth + idx).width = 5.2;
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Daftar_Absensi_${secName.replace(/\s+/g, '_')}_${monthlyData.month}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportCombinedAttendanceExcel(summaryData) {
  if (!summaryData) return;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'PT Ungaran Sari Garments — Cutting Monitoring System';
  wb.created = new Date();

  const monthLabel = formatMonthTitle(summaryData.month);
  const ws = wb.addWorksheet(`Rekap Gabungan ${summaryData.month}`.slice(0, 31), {
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const thinBorder = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  const headers = ['NO', 'TIM / SECTION', 'GRUP', 'TOTAL MP', 'HARI AKTIF', ...SUMMARY_CODES, 'TOTAL ABSEN', '% HADIR'];
  const totalCols = headers.length;

  ws.mergeCells(1, 1, 1, totalCols);
  ws.getCell(1, 1).value = `REKAP ABSENSI BULANAN GABUNGAN — ${monthLabel.toUpperCase()}`;
  ws.getCell(1, 1).font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getCell(1, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF192344' } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 28;

  ws.mergeCells(2, 1, 2, totalCols);
  ws.getCell(2, 1).value = 'PT UNGARAN SARI GARMENTS (BUSANA APPAREL GROUP) — CUTTING DRESS 2';
  ws.getCell(2, 1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF334155' } };
  ws.getCell(2, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 19;

  const headerRow = ws.getRow(4);
  headerRow.height = 22;
  headers.forEach((h, i) => {
    const c = headerRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = thinBorder;
  });

  const teams = summaryData.teams || [];
  const directTeams = teams.filter((t) => t.staff_group === 'direct');
  const indirectTeams = teams.filter((t) => t.staff_group === 'indirect');
  const directSub = summaryData.direct_subtotal || {};
  const grand = summaryData.grand_total || {};

  let rIdx = 5;
  let no = 1;
  const pushTeamRow = (t) => {
    const row = ws.getRow(rIdx);
    row.height = 20;
    const vals = [
      no++,
      t.code === 'fuse' ? 'Fuse (Fuse + Loading)' : t.code === 'special_process' ? 'Spesial Proses (Repinning + C&R)' : t.name,
      t.staff_group === 'indirect' ? 'Indirect Staff' : 'Direct Staff',
      t.total_mp,
      t.recorded_days,
      ...SUMMARY_CODES.map((c) => Number(t.totals?.[c] || 0)),
      Number(t.total_absent || 0),
      `${Number(t.attendance_pct || 0).toFixed(1)}%`,
    ];
    vals.forEach((v, i) => {
      const c = row.getCell(i + 1);
      c.value = v;
      c.font = { name: 'Calibri', size: 10, bold: i === 1 || i === totalCols - 1 };
      c.alignment = { horizontal: i === 1 ? 'left' : 'center', vertical: 'middle' };
      c.border = thinBorder;
    });
    rIdx++;
  };

  directTeams.forEach(pushTeamRow);

  // Subtotal Direct
  const subRow = ws.getRow(rIdx);
  subRow.height = 21;
  ws.mergeCells(rIdx, 1, rIdx, 3);
  subRow.getCell(1).value = 'SUBTOTAL DIRECT STAFF';
  subRow.getCell(4).value = directSub.total_mp || 0;
  subRow.getCell(5).value = '-';
  SUMMARY_CODES.forEach((c, idx) => {
    subRow.getCell(6 + idx).value = Number(directSub.totals?.[c] || 0);
  });
  subRow.getCell(6 + SUMMARY_CODES.length).value = Number(directSub.total_absent || 0);
  subRow.getCell(7 + SUMMARY_CODES.length).value = `${Number(directSub.attendance_pct || 0).toFixed(1)}%`;
  for (let col = 1; col <= totalCols; col++) {
    const c = subRow.getCell(col);
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    c.alignment = { horizontal: col === 1 ? 'right' : 'center', vertical: 'middle' };
    c.border = thinBorder;
  }
  rIdx++;

  indirectTeams.forEach(pushTeamRow);

  // Grand Total
  const gRow = ws.getRow(rIdx);
  gRow.height = 22;
  ws.mergeCells(rIdx, 1, rIdx, 3);
  gRow.getCell(1).value = 'GRAND TOTAL (SEMUA TIM)';
  gRow.getCell(4).value = grand.total_mp || 0;
  gRow.getCell(5).value = summaryData.recorded_days || 0;
  SUMMARY_CODES.forEach((c, idx) => {
    gRow.getCell(6 + idx).value = Number(grand.totals?.[c] || 0);
  });
  gRow.getCell(6 + SUMMARY_CODES.length).value = Number(grand.total_absent || 0);
  gRow.getCell(7 + SUMMARY_CODES.length).value = `${Number(grand.attendance_pct || 0).toFixed(1)}%`;
  for (let col = 1; col <= totalCols; col++) {
    const c = gRow.getCell(col);
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF192344' } };
    c.alignment = { horizontal: col === 1 ? 'right' : 'center', vertical: 'middle' };
    c.border = thinBorder;
  }

  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 30;
  ws.getColumn(3).width = 14;
  ws.getColumn(4).width = 10;
  ws.getColumn(5).width = 11;
  for (let col = 6; col <= totalCols - 2; col++) ws.getColumn(col).width = 7;
  ws.getColumn(totalCols - 1).width = 13;
  ws.getColumn(totalCols).width = 11;

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rekap_Absensi_Gabungan_${summaryData.month}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
