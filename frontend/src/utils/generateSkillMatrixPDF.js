import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

const SKILL_COLS = [
  { code: 'spreading', label: 'Spreading' },
  { code: 'cutting', label: 'Cutting' },
  { code: 'numbering', label: 'Numbering' },
  { code: 'fuse', label: 'Fuse' },
  { code: 'loading', label: 'Loading' },
  { code: 'repinning', label: 'Repinning' },
  { code: 'check_replace', label: 'Check & Replace' },
];

const LEVEL_PDF_STYLE = {
  0: { text: '-', fill: [255, 255, 255], color: [148, 163, 184] },
  1: { text: '1 • Dasar', fill: [254, 243, 199], color: [180, 83, 9] },
  2: { text: '2 • Cukup', fill: [224, 242, 254], color: [3, 105, 161] },
  3: { text: '3 • Menguasai', fill: [220, 252, 231], color: [21, 128, 61] },
  4: { text: '4 • Mahir', fill: [219, 234, 254], color: [29, 78, 216] },
};

function formatDatePrint() {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

function createSkillMatrixPdfDoc(matrixData, filterNote = '') {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const marginX = 9;

  const isAllTeams = !matrixData?.section;
  const secName = matrixData?.section?.name || 'Semua Tim';
  const secCode = matrixData?.section?.code || '';
  const rows = matrixData?.rows || [];
  const summary = matrixData?.summary || {};
  const skills = matrixData?.skills?.length ? matrixData.skills : SKILL_COLS;

  // Top Navy Header Band
  doc.setFillColor(25, 35, 68);
  doc.rect(marginX, 6, pageWidth - marginX * 2, 12, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('MATRIKS SKILL OPERATOR', pageWidth / 2, 11.6, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(203, 213, 225);
  doc.text(
    'PT UNGARAN SARI GARMENTS (BUSANA APPAREL GROUP) - CUTTING DRESS 2',
    pageWidth / 2,
    16,
    { align: 'center' }
  );

  // Meta Info Block
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(7.8);
  const metaY = 22;
  const secExtra =
    secCode === 'special_process'
      ? ' (Repinning + C&R)'
      : secCode === 'fuse'
        ? ' (Fuse + Loading)'
        : '';

  doc.setFont('helvetica', 'bold');
  doc.text('SECTION / TIM', marginX, metaY);
  doc.text('LEADER', marginX, metaY + 3.8);
  doc.text('TANGGAL CETAK', marginX, metaY + 7.6);

  doc.setFont('helvetica', 'normal');
  doc.text(`: ${secName}${secExtra}${filterNote ? ` (${filterNote})` : ''}`, marginX + 26, metaY);
  doc.text(`: ${matrixData?.leader_name || 'Seluruh Leader Cutting'}`, marginX + 26, metaY + 3.8);
  doc.text(`: ${formatDatePrint()}`, marginX + 26, metaY + 7.6);

  // Right-side Summary Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(pageWidth - marginX - 88, metaY - 2.6, 88, 11.2, 1.8, 1.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(71, 85, 105);
  doc.text(`TOTAL OPERATOR: ${summary.total_operators ?? rows.length} ORG`, pageWidth - marginX - 84, metaY + 1.2);
  doc.setTextColor(21, 128, 61);
  doc.text(`MULTI-SKILL (>=2): ${summary.multi_skill_operators ?? 0} ORG`, pageWidth - marginX - 84, metaY + 5.8);
  doc.setTextColor(29, 78, 216);
  doc.text(`RATA-RATA: ${summary.avg_mastered_skills ?? 0} SKILL`, pageWidth - marginX - 38, metaY + 5.8);

  const head = [
    [
      'NO',
      'NAMA OPERATOR',
      'NIK',
      ...(isAllTeams ? ['TIM'] : []),
      ...skills.map((s) => s.label),
      'TOTAL',
    ],
  ];

  const baseCols = isAllTeams ? 4 : 3;

  const bodyRows = rows.map((op) => {
    const displayName = op.special_role ? `${op.name} (${op.special_role})` : op.name || '-';
    const r = [String(op.no), displayName, op.nik || ''];
    if (isAllTeams) {
      r.push(op.section_name || '-');
    }
    skills.forEach((sk) => {
      r.push(String(Number(op.skills?.[sk.code] || 0)));
    });
    r.push(`${Number(op.mastered_count || 0)}/${skills.length}`);
    return r;
  });

  // Footer Summary Row: Total Mastering (>= Level 3) per skill
  const totalRow = [
    {
      content: 'TOTAL MENGUASAI (L3 + L4)',
      colSpan: baseCols,
      styles: {
        halign: 'center',
        fontStyle: 'bold',
        fillColor: [30, 58, 138],
        textColor: [255, 255, 255],
      },
    },
  ];
  skills.forEach((sk) => {
    const cnt = Number(summary.by_skill?.[sk.code]?.mastered || 0);
    totalRow.push({
      content: `${cnt} Org`,
      styles: {
        halign: 'center',
        fontStyle: 'bold',
        fillColor: [236, 253, 245],
        textColor: [21, 128, 61],
      },
    });
  });
  totalRow.push({
    content: String(summary.total_mastered_cells ?? 0),
    styles: {
      halign: 'center',
      fontStyle: 'bold',
      fillColor: [226, 232, 240],
      textColor: [15, 23, 42],
    },
  });
  bodyRows.push(totalRow);

  // Single-page auto-fit for up to ~45 rows (1 section); comfortable multi-page when exporting all 137 ops
  const startY = 32;
  const reservedBottom = 24;
  const fitSinglePage = rows.length <= 45;
  const availBodyH = pageHeight - startY - reservedBottom - 12;
  const isDense = fitSinglePage && rows.length > 22;
  const targetRowH = fitSinglePage && rows.length > 0
    ? Math.min(5.2, Math.max(2.6, availBodyH / rows.length))
    : 5.0;
  const bodyFontSize = isDense ? Math.max(5.0, Math.min(6.4, targetRowH * 1.45)) : 6.7;
  const textLineH = bodyFontSize * 0.3527 * 1.15;
  const padV = isDense ? Math.max(0.25, Math.min(0.9, (targetRowH - textLineH) / 2)) : 1.05;

  const usableWidth = pageWidth - marginX * 2; // 279mm
  const fixedNo = 7;
  const fixedNik = 17;
  const fixedTeam = isAllTeams ? 20 : 0;
  const fixedTotal = 13;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(bodyFontSize);
  let measuredNameW = 42;
  rows.forEach((op) => {
    const label = op.special_role ? `${op.name || '-'} (${op.special_role})` : op.name || '-';
    const w = doc.getTextWidth(label) + 2.8;
    if (w > measuredNameW) measuredNameW = w;
  });
  const fixedName = Math.min(measuredNameW, isAllTeams ? 54 : 62);
  const remainingForSkills = usableWidth - fixedNo - fixedName - fixedNik - fixedTeam - fixedTotal;
  const skillColW = remainingForSkills / skills.length;

  const columnStyles = {
    0: { cellWidth: fixedNo, halign: 'center' },
    1: { cellWidth: fixedName, halign: 'left', fontStyle: 'bold', overflow: 'ellipsize' },
    2: { cellWidth: fixedNik, halign: 'center', overflow: 'ellipsize' },
  };
  if (isAllTeams) {
    columnStyles[3] = { cellWidth: fixedTeam, halign: 'center', overflow: 'ellipsize' };
  }
  skills.forEach((_, idx) => {
    columnStyles[baseCols + idx] = { cellWidth: skillColW, halign: 'center' };
  });
  columnStyles[baseCols + skills.length] = {
    cellWidth: fixedTotal,
    halign: 'center',
    fontStyle: 'bold',
    fillColor: [248, 250, 252],
  };

  const totalRowIdx = bodyRows.length - 1;

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX, bottom: 8 },
    head,
    body: bodyRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: bodyFontSize,
      cellPadding: { top: padV, bottom: padV, left: 0.7, right: 0.7 },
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
      fontSize: isDense ? 6.0 : 6.6,
      halign: 'center',
      cellPadding: isDense ? 0.9 : 1.3,
    },
    columnStyles,
    didParseCell(data) {
      if (data.section !== 'body' || data.row.index === totalRowIdx) return;
      const col = data.column.index;
      if (col >= baseCols && col < baseCols + skills.length) {
        const lvl = Number(data.cell.raw || 0);
        const st = LEVEL_PDF_STYLE[lvl] || LEVEL_PDF_STYLE[0];
        data.cell.text = [st.text];
        data.cell.styles.fillColor = st.fill;
        data.cell.styles.textColor = st.color;
        data.cell.styles.fontStyle = lvl > 0 ? 'bold' : 'normal';
      }
    },
  });

  const finalY = doc.lastAutoTable?.finalY || 140;
  let bottomY = Math.min(finalY + 4.5, pageHeight - 20);
  if (finalY + 20 > pageHeight) {
    doc.addPage();
    bottomY = 14;
  }

  // Legend
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(15, 23, 42);
  doc.text('KETERANGAN LEVEL SKILL:', marginX, bottomY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.3);
  doc.setTextColor(51, 65, 85);
  doc.text('-  : Level 0 — Belum Bisa', marginX, bottomY + 3.5);
  doc.text('1  : Level 1 — Dasar (Butuh Bimbingan)', marginX, bottomY + 6.7);
  doc.text('2  : Level 2 — Cukup (Dengan Pengawasan)', marginX, bottomY + 9.9);
  doc.text('3  : Level 3 — Menguasai (Mandiri & Standar Produksi)', marginX + 76, bottomY + 3.5);
  doc.text('4  : Level 4 — Mahir (Ahli / Dapat Melatih Operator Lain)', marginX + 76, bottomY + 6.7);

  // Signatures
  const sigX1 = pageWidth - marginX - 88;
  const sigX2 = pageWidth - marginX - 42;
  doc.setFontSize(6.8);
  doc.setTextColor(51, 65, 85);
  doc.text('Dibuat oleh,', sigX1 + 18, bottomY, { align: 'center' });
  doc.text('Diketahui oleh,', sigX2 + 18, bottomY, { align: 'center' });

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.line(sigX1, bottomY + 13, sigX1 + 36, bottomY + 13);
  doc.line(sigX2, bottomY + 13, sigX2 + 36, bottomY + 13);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.text(matrixData?.leader_name || 'Leader Section', sigX1 + 18, bottomY + 16.5, {
    align: 'center',
  });
  doc.text('SPV / Manager Cutting', sigX2 + 18, bottomY + 16.5, { align: 'center' });

  const safeSec = secName.replace(/[^A-Za-z0-9]+/g, '_');
  const todayStr = new Date().toISOString().slice(0, 10);
  const fileName = `Matriks_Skill_${safeSec}_${todayStr}.pdf`;

  return { doc, fileName };
}

export function buildSkillMatrixPdfBlobUrl(matrixData, filterNote = '') {
  const { doc, fileName } = createSkillMatrixPdfDoc(matrixData, filterNote);
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  return { blobUrl, fileName };
}

export function downloadSkillMatrixPdf(matrixData, filterNote = '') {
  const { doc, fileName } = createSkillMatrixPdfDoc(matrixData, filterNote);
  doc.save(fileName);
}
