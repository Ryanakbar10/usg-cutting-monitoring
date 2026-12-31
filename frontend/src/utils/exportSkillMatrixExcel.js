import ExcelJS from 'exceljs';

const LEVEL_EXCEL_STYLE = {
  0: { label: '-', fill: 'FFFFFFFF', font: 'FF94A3B8' },
  1: { label: '1 • Dasar', fill: 'FFFEF3C7', font: 'FFB45309' },
  2: { label: '2 • Cukup', fill: 'FFE0F2FE', font: 'FF0369A1' },
  3: { label: '3 • Menguasai', fill: 'FFDCFCE7', font: 'FF15803D' },
  4: { label: '4 • Mahir', fill: 'FFDBEAFE', font: 'FF1D4ED8' },
};

export async function exportSkillMatrixExcel(matrixData, filterNote = '') {
  if (!matrixData) return;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'PT Ungaran Sari Garments — Cutting Monitoring System';
  wb.created = new Date();

  const isAllTeams = !matrixData.section;
  const secName = matrixData.section?.name || 'Semua Tim';
  const skills = matrixData.skills || [];
  const rows = matrixData.rows || [];
  const summary = matrixData.summary || {};

  const baseCols = isAllTeams ? 4 : 3;
  const totalCols = baseCols + skills.length + 1;

  const ws = wb.addWorksheet(`Skill ${secName}`.slice(0, 31), {
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
    views: [{ state: 'frozen', xSplit: baseCols, ySplit: 6 }],
  });

  const thinBorder = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  ws.mergeCells(1, 1, 1, totalCols);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = 'MATRIKS SKILL OPERATOR — CUTTING DRESS 2';
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF192344' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 28;

  ws.mergeCells(2, 1, 2, totalCols);
  const subCell = ws.getCell(2, 1);
  subCell.value = `PT UNGARAN SARI GARMENTS (BUSANA APPAREL GROUP) • TIM: ${secName.toUpperCase()}${filterNote ? ` (${filterNote})` : ''}`;
  subCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF334155' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 19;

  ws.getCell(3, 1).value = 'SECTION';
  ws.getCell(3, 2).value = `: ${secName}`;
  ws.getCell(4, 1).value = 'LEADER';
  ws.getCell(4, 2).value = `: ${matrixData.leader_name || 'Seluruh Leader Cutting'}`;
  for (const r of [3, 4]) {
    ws.getCell(r, 1).font = { name: 'Calibri', size: 10, bold: true };
    ws.getCell(r, 2).font = { name: 'Calibri', size: 10, bold: true };
  }

  const headers = [
    'NO',
    'NAMA OPERATOR',
    'NIK',
    ...(isAllTeams ? ['TIM / SECTION'] : []),
    ...skills.map((s) => s.label),
    'TOTAL SKILL',
  ];

  headers.forEach((h, idx) => {
    const c = ws.getCell(6, idx + 1);
    c.value = h;
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF192344' } };
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = thinBorder;
  });
  ws.getRow(6).height = 22;

  let curRow = 7;
  rows.forEach((op, idx) => {
    const zebra = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
    ws.getRow(curRow).height = 20;

    const cNo = ws.getCell(curRow, 1);
    cNo.value = op.no;
    cNo.alignment = { horizontal: 'center', vertical: 'middle' };
    cNo.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
    cNo.border = thinBorder;

    const cName = ws.getCell(curRow, 2);
    cName.value = op.special_role ? `${op.name} (${op.special_role})` : op.name;
    cName.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cName.alignment = { horizontal: 'left', vertical: 'middle' };
    cName.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
    cName.border = thinBorder;

    const cNik = ws.getCell(curRow, 3);
    cNik.value = op.nik || '';
    cNik.alignment = { horizontal: 'center', vertical: 'middle' };
    cNik.font = { name: 'Calibri', size: 9, color: { argb: 'FF475569' } };
    cNik.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
    cNik.border = thinBorder;

    if (isAllTeams) {
      const cSec = ws.getCell(curRow, 4);
      cSec.value = op.section_name || '-';
      cSec.alignment = { horizontal: 'center', vertical: 'middle' };
      cSec.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF334155' } };
      cSec.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
      cSec.border = thinBorder;
    }

    skills.forEach((sk, sIdx) => {
      const lvl = Number(op.skills?.[sk.code] || 0);
      const st = LEVEL_EXCEL_STYLE[lvl] || LEVEL_EXCEL_STYLE[0];
      const cell = ws.getCell(curRow, baseCols + 1 + sIdx);
      cell.value = st.label;
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: lvl === 0 ? zebra : st.fill } };
      cell.font = { name: 'Calibri', size: 9, bold: lvl > 0, color: { argb: st.font } };
      cell.border = thinBorder;
    });

    const cTot = ws.getCell(curRow, totalCols);
    cTot.value = `${Number(op.mastered_count || 0)}/${skills.length}`;
    cTot.alignment = { horizontal: 'center', vertical: 'middle' };
    cTot.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cTot.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cTot.border = thinBorder;

    curRow++;
  });

  // Total Mastering Row
  ws.mergeCells(curRow, 1, curRow, baseCols);
  const totLbl = ws.getCell(curRow, 1);
  totLbl.value = 'TOTAL MENGUASAI (LEVEL 3 + LEVEL 4)';
  totLbl.alignment = { horizontal: 'center', vertical: 'middle' };
  totLbl.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
  totLbl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  for (let col = 1; col <= baseCols; col++) {
    ws.getCell(curRow, col).border = thinBorder;
  }

  skills.forEach((sk, sIdx) => {
    const cnt = Number(summary.by_skill?.[sk.code]?.mastered || 0);
    const cell = ws.getCell(curRow, baseCols + 1 + sIdx);
    cell.value = `${cnt} Org`;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF15803D' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
    cell.border = thinBorder;
  });

  const cGrand = ws.getCell(curRow, totalCols);
  cGrand.value = Number(summary.total_mastered_cells || 0);
  cGrand.alignment = { horizontal: 'center', vertical: 'middle' };
  cGrand.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
  cGrand.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  cGrand.border = thinBorder;
  ws.getRow(curRow).height = 22;

  // Legend
  curRow += 2;
  ws.getCell(curRow, 1).value = 'KETERANGAN LEVEL SKILL:';
  ws.getCell(curRow, 1).font = { name: 'Calibri', size: 10, bold: true };
  curRow++;
  [
    '- = Level 0: Belum Bisa',
    '1 • Dasar = Level 1: Dasar / Butuh Bimbingan',
    '2 • Cukup = Level 2: Bisa dengan Pengawasan',
    '3 • Menguasai = Level 3: Menguasai Proses Secara Mandiri',
    '4 • Mahir = Level 4: Ahli / Dapat Melatih Operator Lain',
  ].forEach((txt) => {
    ws.getCell(curRow, 1).value = txt;
    ws.getCell(curRow, 1).font = { name: 'Calibri', size: 9, color: { argb: 'FF334155' } };
    curRow++;
  });

  // Column Widths
  const maxNameLen = rows.reduce((max, op) => {
    const label = op.special_role ? `${op.name || ''} (${op.special_role})` : op.name || '';
    return Math.max(max, label.length);
  }, 22);
  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = Math.min(48, Math.max(26, maxNameLen + 3));
  ws.getColumn(3).width = 14;
  if (isAllTeams) {
    ws.getColumn(4).width = 16;
  }
  skills.forEach((_, idx) => {
    ws.getColumn(baseCols + 1 + idx).width = 15;
  });
  ws.getColumn(totalCols).width = 12;

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Matriks_Skill_${secName.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
