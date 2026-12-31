import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers,
  Pencil,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  Star,
  Users,
  X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { exportSkillMatrixExcel } from '../utils/exportSkillMatrixExcel';
import {
  buildSkillMatrixPdfBlobUrl,
  downloadSkillMatrixPdf,
} from '../utils/generateSkillMatrixPDF';

// Only operator sections from Spreading through Spesial Proses (no Preparation, no Indirect Staff)
const SKILL_MATRIX_SECTION_CODES = [
  'spreading',
  'cutting',
  'numbering',
  'fuse',
  'special_process',
];

const SKILL_DEFINITIONS = [
  { code: 'spreading', label: 'Spreading', short: 'Spreading' },
  { code: 'cutting', label: 'Cutting', short: 'Cutting' },
  { code: 'numbering', label: 'Numbering', short: 'Numbering' },
  { code: 'fuse', label: 'Fuse', short: 'Fuse' },
  { code: 'loading', label: 'Loading', short: 'Loading' },
  { code: 'repinning', label: 'Repinning', short: 'Repinning' },
  { code: 'check_replace', label: 'Check & Replace', short: 'C&R' },
];

const SKILL_LEVELS = [
  {
    level: 0,
    label: 'Belum',
    labelEn: 'None',
    desc: 'Level 0 — Belum bisa',
    cellCls: 'border-slate-100 bg-slate-50/70 text-slate-300',
    activeBtnCls: 'border-slate-400 bg-slate-200 text-slate-800 shadow-2xs',
    pillCls: 'bg-slate-100 text-slate-500 border border-slate-200',
  },
  {
    level: 1,
    label: 'Dasar',
    labelEn: 'Basic',
    desc: 'Level 1 — Dasar / butuh bimbingan',
    cellCls: 'border-amber-200 bg-amber-50 text-amber-800',
    activeBtnCls: 'border-amber-400 bg-amber-100 text-amber-900 shadow-2xs',
    pillCls: 'bg-amber-100 text-amber-800 border border-amber-200',
  },
  {
    level: 2,
    label: 'Cukup',
    labelEn: 'Fair',
    desc: 'Level 2 — Bisa dengan pengawasan',
    cellCls: 'border-sky-200 bg-sky-50 text-sky-700',
    activeBtnCls: 'border-sky-400 bg-sky-100 text-sky-900 shadow-2xs',
    pillCls: 'bg-sky-100 text-sky-700 border border-sky-200',
  },
  {
    level: 3,
    label: 'Menguasai',
    labelEn: 'Proficient',
    desc: 'Level 3 — Menguasai secara mandiri',
    cellCls: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    activeBtnCls: 'border-emerald-500 bg-emerald-600 text-white shadow-xs',
    pillCls: 'bg-emerald-100 text-emerald-700 border border-emerald-200',
  },
  {
    level: 4,
    label: 'Mahir',
    labelEn: 'Expert',
    desc: 'Level 4 — Ahli & bisa melatih',
    cellCls: 'border-[#2F5BE0] bg-[#2F5BE0] text-white',
    activeBtnCls: 'border-[#192344] bg-[#2F5BE0] text-white shadow-xs',
    pillCls: 'bg-[#2F5BE0] text-white border border-[#2F5BE0]',
  },
];

const ROWS_PER_PAGE = 10;

function specialRoleBadgeCls(role) {
  if (role === 'Trial Fuse') {
    return 'border border-indigo-200 bg-indigo-50 text-indigo-700';
  }
  if (role === 'Set Interlining') {
    return 'border border-sky-200 bg-sky-50 text-sky-700';
  }
  return 'border border-slate-200 bg-slate-100 text-slate-700';
}

export default function SkillMatrixView({ sections = [], onOpenLogin, onDirtyChange }) {
  const { user, isAdmin, isAttendanceLeader, canManageAttendance } = useAuth();
  const { L } = useLanguage();

  const matrixSections = useMemo(() => {
    const filtered = sections.filter((s) => SKILL_MATRIX_SECTION_CODES.includes(s.code));
    return filtered.sort(
      (a, b) => SKILL_MATRIX_SECTION_CODES.indexOf(a.code) - SKILL_MATRIX_SECTION_CODES.indexOf(b.code)
    );
  }, [sections]);

  // Check if logged-in attendance_leader belongs to one of the 5 matrix sections (Spreading..Spesial Proses)
  const leaderMatrixSection = useMemo(() => {
    if (!isAttendanceLeader || !user?.section_id) return null;
    return matrixSections.find((s) => Number(s.id) === Number(user.section_id)) || null;
  }, [isAttendanceLeader, user?.section_id, matrixSections]);

  // Leaders of Spreading..Spesial Proses are locked to their own section; everyone else can view All Teams or pick a section
  const [selectedSectionId, setSelectedSectionId] = useState('all');

  useEffect(() => {
    if (leaderMatrixSection) {
      setSelectedSectionId(Number(leaderMatrixSection.id));
    } else if (
      selectedSectionId !== 'all' &&
      matrixSections.length > 0 &&
      !matrixSections.some((s) => Number(s.id) === Number(selectedSectionId))
    ) {
      setSelectedSectionId('all');
    }
  }, [leaderMatrixSection, matrixSections, selectedSectionId]);

  const activeSection = useMemo(() => {
    if (selectedSectionId === 'all') return null;
    return matrixSections.find((s) => Number(s.id) === Number(selectedSectionId)) || null;
  }, [matrixSections, selectedSectionId]);

  const [matrixData, setMatrixData] = useState(null);
  const [loading, setLoading] = useState(false);

  // Filter Cari Skill & Pagination (max 10 rows per page)
  const [searchText, setSearchText] = useState('');
  const [filterSkill, setFilterSkill] = useState('');
  const [filterLevel, setFilterLevel] = useState('3'); // '1' | '2' | '3' | '4' | '0'
  const [page, setPage] = useState(1);

  // Pop-up Estafet state for assessing operators continuously (Previous / Save & Next)
  const [editingRow, setEditingRow] = useState(null); // current operator row object
  const [modalQueue, setModalQueue] = useState([]); // snapshotted editable operator_ids in order
  const [modalSkills, setModalSkills] = useState({}); // { [skill_code]: 0..4 }
  const [modalDirty, setModalDirty] = useState(false);
  const [modalSavedFlash, setModalSavedFlash] = useState('');
  const [savingModal, setSavingModal] = useState(false);

  // PDF Preview modal
  const [pdfPreview, setPdfPreview] = useState(null);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // No unsaved table state since each pop-up saves directly
  useEffect(() => {
    onDirtyChange?.(false);
  }, [onDirtyChange]);

  useEffect(() => {
    return () => {
      if (pdfPreview?.blobUrl) {
        URL.revokeObjectURL(pdfPreview.blobUrl);
      }
    };
  }, [pdfPreview]);

  // Reset pagination to slide 1 whenever section or filters change
  useEffect(() => {
    setPage(1);
  }, [selectedSectionId, searchText, filterSkill, filterLevel]);

  const fetchMatrix = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (selectedSectionId !== 'all' && selectedSectionId) {
        params.section_id = selectedSectionId;
      }
      const res = await api.get('/skill-matrix', { params });
      setMatrixData(res.data);
    } catch {
      setMatrixData(null);
    } finally {
      setLoading(false);
    }
  }, [selectedSectionId]);

  useEffect(() => {
    fetchMatrix();
  }, [fetchMatrix]);

  const canEditRow = useCallback(
    (row) => {
      if (!row?.section_id) return false;
      return canManageAttendance(row.section_id);
    },
    [canManageAttendance]
  );

  const canEditAnyVisible = isAdmin || Boolean(leaderMatrixSection);

  const loadRowIntoModal = useCallback((row) => {
    const initial = {};
    SKILL_DEFINITIONS.forEach((sk) => {
      initial[sk.code] = Number(row.skills?.[sk.code] || 0);
    });
    setModalSkills(initial);
    setModalDirty(false);
    setEditingRow(row);
  }, []);

  const handleOpenEditModal = (row, queueRows = null) => {
    if (!user) {
      setMsg('');
      setErr(
        L(
          'Harus login terlebih dahulu sebagai Leader Section untuk mengisi penilaian skill.',
          'Please sign in as a Section Leader to assess operator skills.'
        )
      );
      return;
    }
    if (!canEditRow(row)) {
      setMsg('');
      setErr(
        `Akun Anda (${user.name}) hanya memiliki akses lihat. Hanya Leader ${row.section_name} atau Admin yang dapat menilai skill operator ini.`
      );
      return;
    }
    setMsg('');
    setErr('');
    setModalSavedFlash('');
    const sourceRows = queueRows || liveModel.rows;
    const editableIds = sourceRows.filter((r) => canEditRow(r)).map((r) => r.operator_id);
    setModalQueue(editableIds.includes(row.operator_id) ? editableIds : [row.operator_id]);
    loadRowIntoModal(row);
  };

  const persistCurrentModalRow = async () => {
    if (!editingRow) return true;
    if (!modalDirty) return true;

    setSavingModal(true);
    setErr('');
    try {
      const savedMap = { ...modalSkills };
      await api.post('/skill-matrix', {
        section_id: editingRow.section_id,
        entries: [
          {
            operator_id: editingRow.operator_id,
            skills: savedMap,
          },
        ],
      });

      // Update local matrixData immediately so table updates smoothly with zero reload flash
      setMatrixData((prev) => {
        if (!prev?.rows) return prev;
        return {
          ...prev,
          rows: prev.rows.map((r) =>
            r.operator_id === editingRow.operator_id
              ? { ...r, skills: savedMap }
              : r
          ),
        };
      });
      setModalDirty(false);
      return true;
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal menyimpan penilaian skill.');
      return false;
    } finally {
      setSavingModal(false);
    }
  };

  const editingQueueIdx = editingRow ? modalQueue.indexOf(editingRow.operator_id) : -1;
  const hasPrevInQueue = editingQueueIdx > 0;
  const hasNextInQueue = editingQueueIdx !== -1 && editingQueueIdx < modalQueue.length - 1;

  const navigateModalToIndex = (targetIdx, flashName = '') => {
    const targetOpId = modalQueue[targetIdx];
    const targetRow = (matrixData?.rows || []).find((r) => r.operator_id === targetOpId);
    if (!targetRow) {
      setEditingRow(null);
      return;
    }
    loadRowIntoModal(targetRow);
    setModalSavedFlash(flashName);
    // Keep background pagination slide synced with current operator
    const liveIdx = liveModel.rows.findIndex((r) => r.operator_id === targetOpId);
    if (liveIdx !== -1) {
      setPage(Math.floor(liveIdx / ROWS_PER_PAGE) + 1);
    }
  };

  const handleModalPrev = async () => {
    if (!hasPrevInQueue || savingModal) return;
    const prevName = modalDirty ? editingRow?.name : '';
    const ok = await persistCurrentModalRow();
    if (!ok) return;
    navigateModalToIndex(editingQueueIdx - 1, prevName);
  };

  const handleModalSaveAndNext = async () => {
    if (!editingRow || savingModal) return;
    const curName = editingRow.name;
    const wasDirty = modalDirty;
    const ok = await persistCurrentModalRow();
    if (!ok) return;

    if (hasNextInQueue) {
      navigateModalToIndex(editingQueueIdx + 1, wasDirty ? curName : '');
    } else {
      setEditingRow(null);
      setModalSavedFlash('');
      setMsg(L('Penilaian skill selesai disimpan.', 'Skill assessment saved.'));
    }
  };

  const handleModalSaveAndClose = async () => {
    if (!editingRow || savingModal) return;
    const curName = editingRow.name;
    const wasDirty = modalDirty;
    const ok = await persistCurrentModalRow();
    if (!ok) return;
    setEditingRow(null);
    setModalSavedFlash('');
    if (wasDirty) {
      setMsg(`Penilaian skill ${curName} berhasil disimpan.`);
    }
  };

  // Compute filtered rows & summary across ALL filtered rows (before 10-row pagination)
  const liveModel = useMemo(() => {
    const rawRows = matrixData?.rows || [];
    const q = searchText.trim().toLowerCase();

    const bySkill = {};
    SKILL_DEFINITIONS.forEach((sk) => {
      bySkill[sk.code] = { level_1: 0, level_2: 0, level_3: 0, level_4: 0, mastered: 0 };
    });

    const filtered = [];
    let multiSkillOps = 0;
    let totalMasteredCells = 0;

    rawRows.forEach((r) => {
      const skMap = r.skills || {};
      let masteredCount = 0;
      let learningCount = 0;
      let expertCount = 0;

      SKILL_DEFINITIONS.forEach((sk) => {
        const lvl = Number(skMap[sk.code] || 0);
        if (lvl === 1 || lvl === 2) learningCount++;
        else if (lvl === 3) masteredCount++;
        else if (lvl === 4) {
          masteredCount++;
          expertCount++;
        }
      });

      if (q) {
        const hay = `${r.name || ''} ${r.nik || ''} ${r.special_role || ''} ${r.section_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return;
      }

      if (filterSkill) {
        const opLvl = Number(skMap[filterSkill] || 0);
        if (filterLevel === '0') {
          if (opLvl !== 0) return;
        } else {
          const minLvl = Number(filterLevel || 3);
          if (opLvl < minLvl) return;
        }
      }

      if (masteredCount >= 2) multiSkillOps++;
      totalMasteredCells += masteredCount;

      SKILL_DEFINITIONS.forEach((sk) => {
        const lvl = Number(skMap[sk.code] || 0);
        if (lvl === 1) bySkill[sk.code].level_1++;
        else if (lvl === 2) bySkill[sk.code].level_2++;
        else if (lvl === 3) {
          bySkill[sk.code].level_3++;
          bySkill[sk.code].mastered++;
        } else if (lvl === 4) {
          bySkill[sk.code].level_4++;
          bySkill[sk.code].mastered++;
        }
      });

      filtered.push({
        ...r,
        no: filtered.length + 1,
        skills: skMap,
        mastered_count: masteredCount,
        learning_count: learningCount,
        expert_count: expertCount,
      });
    });

    const totalOps = filtered.length;
    return {
      rows: filtered,
      summary: {
        total_operators: totalOps,
        multi_skill_operators: multiSkillOps,
        total_mastered_cells: totalMasteredCells,
        avg_mastered_skills: totalOps > 0 ? Number((totalMasteredCells / totalOps).toFixed(1)) : 0,
        by_skill: bySkill,
      },
    };
  }, [matrixData, searchText, filterSkill, filterLevel]);

  // Pagination (max 10 rows per page)
  const totalPages = Math.max(1, Math.ceil(liveModel.rows.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * ROWS_PER_PAGE;
  const paginatedRows = liveModel.rows.slice(startIdx, startIdx + ROWS_PER_PAGE);

  const visiblePageNumbers = useMemo(() => {
    const pages = [];
    const maxButtons = 5;
    let start = Math.max(1, safePage - 2);
    let end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start + 1 < maxButtons) {
      start = Math.max(1, end - maxButtons + 1);
    }
    for (let p = start; p <= end; p++) pages.push(p);
    return pages;
  }, [safePage, totalPages]);

  const filterNote = useMemo(() => {
    if (!filterSkill) return '';
    const skLabel = SKILL_DEFINITIONS.find((s) => s.code === filterSkill)?.label || filterSkill;
    if (filterLevel === '0') return `Filter: Belum ${skLabel}`;
    if (filterLevel === '1') return `Filter: Min. Dasar ${skLabel}`;
    if (filterLevel === '2') return `Filter: Min. Cukup ${skLabel}`;
    if (filterLevel === '4') return `Filter: Mahir ${skLabel}`;
    return `Filter: Menguasai ${skLabel}`;
  }, [filterSkill, filterLevel]);

  const exportPayload = useMemo(
    () => ({
      skills: SKILL_DEFINITIONS,
      section: activeSection,
      leader_name: matrixData?.leader_name || null,
      summary: liveModel.summary,
      rows: liveModel.rows,
    }),
    [activeSection, matrixData?.leader_name, liveModel]
  );

  const handleOpenPdfPreview = () => {
    if (!liveModel.rows.length) return;
    if (pdfPreview?.blobUrl) URL.revokeObjectURL(pdfPreview.blobUrl);
    setPdfPreview(buildSkillMatrixPdfBlobUrl(exportPayload, filterNote));
  };

  const handleClosePdfPreview = () => {
    if (pdfPreview?.blobUrl) URL.revokeObjectURL(pdfPreview.blobUrl);
    setPdfPreview(null);
  };

  const handlePrintPdf = () => {
    const iframe = document.getElementById('usg-skill-pdf-iframe');
    if (iframe?.contentWindow) {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    }
  };

  const renderLevelSymbol = (lvl) => {
    if (lvl === 1) return <span className="text-[11px] font-extrabold">1</span>;
    if (lvl === 2) return <span className="text-[11px] font-extrabold">2</span>;
    if (lvl === 3) return <Check className="h-3.5 w-3.5 stroke-[2.75]" />;
    if (lvl === 4) return <Star className="h-3.5 w-3.5 fill-current" />;
    return <span className="text-xs font-medium">-</span>;
  };

  const hasActiveFilter = Boolean(searchText.trim() || filterSkill);

  return (
    <div className="space-y-4">
      {/* Section Selector: Only Spreading -> Spesial Proses (no Preparation, no Indirect Staff) */}
      {leaderMatrixSection ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: leaderMatrixSection.color }}
            />
            <p className="text-xs font-bold text-slate-900">
              Section: {leaderMatrixSection.name}
              {leaderMatrixSection.code === 'fuse' ? ' (Fuse + Loading)' : ''}
              {leaderMatrixSection.code === 'special_process' ? ' (Repinning + C&R)' : ''}
            </p>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            {L(
              'Klik baris operator atau tombol Nilai untuk mengisi skill',
              'Click an operator row or Assess button to rate skills'
            )}
          </span>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedSectionId('all');
                setMsg('');
                setErr('');
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                selectedSectionId === 'all'
                  ? 'bg-[#2F5BE0] text-white shadow-xs'
                  : 'border border-slate-200 bg-slate-50/70 text-slate-700 hover:border-blue-300 hover:bg-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              {L('Semua Tim', 'All Teams')}
            </button>

            {matrixSections.map((sec) => {
              const isSelected = Number(selectedSectionId) === Number(sec.id);
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    setSelectedSectionId(sec.id);
                    setMsg('');
                    setErr('');
                  }}
                  style={isSelected ? { backgroundColor: sec.color } : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    isSelected
                      ? 'text-white shadow-xs'
                      : 'border border-slate-200 bg-slate-50/70 text-slate-700 hover:border-blue-300 hover:bg-white'
                  }`}
                >
                  {!isSelected && (
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: sec.color }} />
                  )}
                  <span>{sec.name}</span>
                  {sec.code === 'fuse' && (
                    <span
                      className={`rounded px-1 py-0.5 text-[9px] font-bold ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-orange-50 text-orange-700'
                      }`}
                    >
                      Fuse + Loading
                    </span>
                  )}
                  {sec.code === 'special_process' && (
                    <span
                      className={`rounded px-1 py-0.5 text-[9px] font-bold ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-teal-50 text-teal-700'
                      }`}
                    >
                      Repinning + C&amp;R
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Feedback Alerts */}
      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
          <span className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{err}</span>
          </span>
          {!user && onOpenLogin && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
            >
              {L('Login Sekarang', 'Sign In Now')}
            </button>
          )}
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">
            {L('Operator Ditampilkan', 'Operators Shown')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {liveModel.summary.total_operators}{' '}
            <span className="text-xs font-semibold text-slate-400">{L('Org', 'Pax')}</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {activeSection ? `Section ${activeSection.name}` : 'Spreading – Spesial Proses'}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-emerald-700">
            {L('Multi-Skill (≥ 2 Skill)', 'Multi-Skill (≥ 2 Skills)')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600">
            {liveModel.summary.multi_skill_operators}{' '}
            <span className="text-xs font-semibold text-emerald-400">{L('Org', 'Pax')}</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {liveModel.summary.total_operators > 0
              ? `${Math.round((liveModel.summary.multi_skill_operators / liveModel.summary.total_operators) * 100)}% ${L('siap backup silang', 'cross-backup ready')}`
              : '0%'}
          </p>
        </div>

        <div className="rounded-2xl border border-blue-200/80 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-blue-700">
            {L('Rata-rata Penguasaan', 'Avg. Skills Mastered')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#2F5BE0]">
            {liveModel.summary.avg_mastered_skills}{' '}
            <span className="text-xs font-semibold text-blue-400">/ {SKILL_DEFINITIONS.length}</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {L('Level Menguasai & Mahir', 'Proficient & Expert levels')}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200/80 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-amber-700">
            {L('Total Skill Dikuasai', 'Total Mastered Skills')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">
            {liveModel.summary.total_mastered_cells}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {L('Tersinkron ke database', 'Synced to database')}
          </p>
        </div>
      </div>

      {/* Filter Cari Skill + Export Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs xl:flex-row xl:items-center xl:justify-between">
        {/* Left: Search & Skill Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1 sm:w-48 sm:flex-initial">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={L('Cari nama / NIK...', 'Search name / ID...')}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-8 text-xs outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative">
              <Filter className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <select
                value={filterSkill}
                onChange={(e) => {
                  setFilterSkill(e.target.value);
                  if (!e.target.value) setFilterLevel('3');
                }}
                aria-label="Filter berdasarkan skill"
                className="h-9 cursor-pointer rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-8 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
              >
                <option value="">{L('Cari Skill: Semua', 'Filter Skill: All')}</option>
                {SKILL_DEFINITIONS.map((sk) => (
                  <option key={sk.code} value={sk.code}>
                    {sk.label}
                  </option>
                ))}
              </select>
            </div>

            {filterSkill && (
              <select
                value={filterLevel}
                onChange={(e) => setFilterLevel(e.target.value)}
                aria-label="Filter level skill"
                className="h-9 cursor-pointer rounded-xl border border-blue-200 bg-blue-50/70 px-2.5 text-xs font-semibold text-blue-700 outline-none focus:border-blue-500"
              >
                <option value="3">{L('Min. Menguasai (✓ & ★)', 'Min. Proficient (✓ & ★)')}</option>
                <option value="2">{L('Min. Cukup (2, ✓, ★)', 'Min. Fair (2, ✓, ★)')}</option>
                <option value="1">{L('Min. Dasar (1–★)', 'Min. Basic (1–★)')}</option>
                <option value="4">{L('Khusus Mahir (★)', 'Expert Only (★)')}</option>
                <option value="0">{L('Belum Bisa (-)', 'None (-)')}</option>
              </select>
            )}

            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearchText('');
                  setFilterSkill('');
                  setFilterLevel('3');
                }}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Right: Quick Relay Start + PDF / Excel Exports */}
        <div className="flex flex-wrap items-center gap-2">
          {canEditAnyVisible && liveModel.rows.some((r) => canEditRow(r)) && (
            <button
              type="button"
              onClick={() => {
                const firstEditable =
                  paginatedRows.find((r) => canEditRow(r)) ||
                  liveModel.rows.find((r) => canEditRow(r));
                if (firstEditable) handleOpenEditModal(firstEditable, liveModel.rows);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#2F5BE0] px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              <Pencil className="h-3.5 w-3.5" />
              {L('Mulai Nilai Estafet', 'Start Relay Rating')}
            </button>
          )}

          <button
            type="button"
            disabled={!liveModel.rows.length}
            onClick={handleOpenPdfPreview}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
          >
            <Eye className="h-3.5 w-3.5" />
            Preview PDF
          </button>

          <button
            type="button"
            disabled={!liveModel.rows.length}
            onClick={() => downloadSkillMatrixPdf(exportPayload, filterNote)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            PDF
          </button>

          <button
            type="button"
            disabled={!liveModel.rows.length}
            onClick={() => exportSkillMatrixExcel(exportPayload, filterNote)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel
          </button>
        </div>
      </div>

      {/* Main Skill Matrix Table (Max 10 rows per slide) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Award className="h-4 w-4 text-[#2F5BE0]" />
              {L('MATRIKS SKILL OPERATOR', 'OPERATOR SKILL MATRIX')} —{' '}
              {(activeSection?.name || L('SEMUA TIM', 'ALL TEAMS')).toUpperCase()}
            </h3>
            {filterNote && (
              <p className="mt-0.5 text-[11px] font-semibold text-blue-600">{filterNote}</p>
            )}
          </div>

          {/* Compact Level Legend in Header */}
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {SKILL_LEVELS.map((lv) => (
              <span
                key={lv.level}
                title={lv.desc}
                className="inline-flex items-center gap-1 text-slate-600"
              >
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-bold ${lv.pillCls}`}
                >
                  {lv.level === 0
                    ? '-'
                    : lv.level === 1
                      ? '1'
                      : lv.level === 2
                        ? '2'
                        : lv.level === 3
                          ? '✓'
                          : '★'}
                </span>
                <span className="font-semibold">{L(lv.label, lv.labelEn)}</span>
              </span>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="px-5 py-10 text-center text-xs text-slate-400">
            {L('Memuat matriks skill operator...', 'Loading operator skill matrix...')}
          </p>
        ) : liveModel.rows.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <Users className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-xs font-semibold text-slate-600">
              {hasActiveFilter
                ? L('Tidak ada operator yang cocok dengan filter skill ini.', 'No operators match this skill filter.')
                : L('Belum ada operator terdaftar pada section ini.', 'No operators registered in this section yet.')}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                    <th className="sticky left-0 z-10 w-11 border-r border-slate-200 bg-slate-50 px-2.5 py-3 text-center">
                      No
                    </th>
                    <th className="sticky left-11 z-10 min-w-[195px] border-r border-slate-200 bg-slate-50 px-3.5 py-3">
                      {L('Nama Operator', 'Operator Name')}
                    </th>
                    {!activeSection && (
                      <th className="min-w-[115px] border-r border-slate-200 px-3 py-3">
                        {L('Tim', 'Team')}
                      </th>
                    )}
                    {SKILL_DEFINITIONS.map((sk) => {
                      const isFilteredCol = filterSkill === sk.code;
                      return (
                        <th
                          key={sk.code}
                          onClick={() =>
                            setFilterSkill((prev) => (prev === sk.code ? '' : sk.code))
                          }
                          title={L(`Klik untuk filter skill ${sk.label}`, `Click to filter by ${sk.label}`)}
                          className={`min-w-[88px] cursor-pointer border-r border-slate-200 px-2 py-3 text-center transition hover:bg-blue-50 ${
                            isFilteredCol ? 'bg-blue-50 text-[#2F5BE0]' : ''
                          }`}
                        >
                          <div>{sk.label}</div>
                        </th>
                      );
                    })}
                    <th className="w-16 border-r border-slate-200 bg-slate-100 px-2.5 py-3 text-center font-extrabold text-slate-700">
                      Total
                    </th>
                    {canEditAnyVisible && (
                      <th className="w-24 bg-slate-50 px-2.5 py-3 text-center">
                        {L('Aksi', 'Action')}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedRows.map((row) => {
                    const editable = canEditRow(row);
                    return (
                      <tr
                        key={row.operator_id}
                        onClick={editable ? () => handleOpenEditModal(row) : undefined}
                        className={
                          editable
                            ? 'cursor-pointer transition hover:bg-blue-50/40'
                            : 'hover:bg-slate-50/70'
                        }
                      >
                        <td className="sticky left-0 z-10 border-r border-slate-100 bg-white px-2.5 py-2 text-center font-semibold text-slate-500">
                          {row.no}
                        </td>
                        <td className="sticky left-11 z-10 border-r border-slate-100 bg-white px-3.5 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-800">{row.name}</span>
                            {row.special_role && (
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold ${specialRoleBadgeCls(row.special_role)}`}
                              >
                                {row.special_role}
                              </span>
                            )}
                          </div>
                          {row.nik && (
                            <div className="font-mono text-[10px] text-slate-400">
                              {row.nik}
                            </div>
                          )}
                        </td>
                        {!activeSection && (
                          <td className="border-r border-slate-100 px-3 py-2 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: row.section_color }}
                              />
                              {row.section_name}
                            </span>
                          </td>
                        )}
                        {SKILL_DEFINITIONS.map((sk) => {
                          const lvl = Number(row.skills?.[sk.code] || 0);
                          const meta = SKILL_LEVELS[lvl] || SKILL_LEVELS[0];
                          const isFilteredCol = filterSkill === sk.code;
                          return (
                            <td
                              key={sk.code}
                              className={`border-r border-slate-100 px-1.5 py-2 text-center ${
                                isFilteredCol ? 'bg-blue-50/35' : ''
                              }`}
                            >
                              <span
                                title={`${sk.label}: ${meta.label}`}
                                className={`mx-auto inline-flex h-7 w-12 items-center justify-center rounded-lg border text-[11px] font-bold ${meta.cellCls}`}
                              >
                                {renderLevelSymbol(lvl)}
                              </span>
                            </td>
                          );
                        })}
                        <td className="border-r border-slate-100 bg-slate-50/70 px-2.5 py-2 text-center font-extrabold text-slate-800">
                          <span
                            className={
                              row.mastered_count >= 2
                                ? 'text-emerald-700'
                                : row.mastered_count === 1
                                  ? 'text-slate-800'
                                  : 'text-slate-300'
                            }
                          >
                            {row.mastered_count}/{SKILL_DEFINITIONS.length}
                          </span>
                        </td>
                        {canEditAnyVisible && (
                          <td
                            className="px-2.5 py-2 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {editable ? (
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(row)}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100"
                              >
                                <Pencil className="h-3 w-3" />
                                {L('Nilai', 'Rate')}
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-300">-</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}

                  {/* Footer Totals Row: Total Mastering (Level 2 + Level 3) across ALL filtered operators */}
                  <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold">
                    <td
                      colSpan={activeSection ? 2 : 3}
                      className="sticky left-0 z-10 border-r border-slate-200 bg-slate-100 px-3.5 py-2.5 text-center text-[10px] tracking-wide text-slate-700 uppercase"
                    >
                      {L('Total Menguasai (✓ & ★)', 'Total Proficient (✓ & ★)')}
                    </td>
                    {SKILL_DEFINITIONS.map((sk) => {
                      const cnt = Number(liveModel.summary.by_skill?.[sk.code]?.mastered || 0);
                      return (
                        <td
                          key={sk.code}
                          className="border-r border-slate-200 bg-emerald-50/60 px-2 py-2.5 text-center text-[11px] font-extrabold text-emerald-700"
                        >
                          {cnt}{' '}
                          <span className="text-[10px] font-semibold opacity-75">
                            {L('Org', 'Pax')}
                          </span>
                        </td>
                      );
                    })}
                    <td className="border-r border-slate-200 bg-slate-100 px-2.5 py-2.5 text-center text-[11px] font-extrabold text-slate-900">
                      {liveModel.summary.total_mastered_cells}
                    </td>
                    {canEditAnyVisible && <td className="bg-slate-100" />}
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Pagination Bar (Max 10 rows per slide) */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3 text-xs text-slate-500">
              <span>
                {L('Menampilkan', 'Showing')}{' '}
                <strong className="text-slate-800">
                  {startIdx + 1}–{Math.min(startIdx + ROWS_PER_PAGE, liveModel.rows.length)}
                </strong>{' '}
                {L('dari', 'of')}{' '}
                <strong className="text-slate-800">{liveModel.rows.length}</strong>{' '}
                {L('operator', 'operators')}
              </span>

              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Halaman sebelumnya"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{L('Sebelumnya', 'Prev')}</span>
                  </button>

                  {visiblePageNumbers[0] > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPage(1)}
                        className="h-8 min-w-[32px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                      >
                        1
                      </button>
                      {visiblePageNumbers[0] > 2 && (
                        <span className="px-1 text-slate-400">…</span>
                      )}
                    </>
                  )}

                  {visiblePageNumbers.map((pNum) => (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => setPage(pNum)}
                      className={`h-8 min-w-[32px] rounded-lg px-2 text-xs font-bold transition ${
                        pNum === safePage
                          ? 'bg-[#2F5BE0] text-white shadow-xs'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {pNum}
                    </button>
                  ))}

                  {visiblePageNumbers[visiblePageNumbers.length - 1] < totalPages && (
                    <>
                      {visiblePageNumbers[visiblePageNumbers.length - 1] < totalPages - 1 && (
                        <span className="px-1 text-slate-400">…</span>
                      )}
                      <button
                        type="button"
                        onClick={() => setPage(totalPages)}
                        className="h-8 min-w-[32px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                      >
                        {totalPages}
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Halaman berikutnya"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span className="hidden sm:inline">{L('Selanjutnya', 'Next')}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ==================== POP-UP ESTAFET PENILAIAN SKILL OPERATOR (Portaled to body) ==================== */}
      {editingRow &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs sm:p-5"
            onClick={() => {
              if (!savingModal) handleModalSaveAndClose();
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="usg-modal-in flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            >
              {/* Navy USG Header + Relay Counter */}
              <div className="bg-[#192344] px-5 pt-4 pb-3.5 text-white">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Award className="h-4 w-4 shrink-0 text-blue-300" />
                      <h3 className="truncate text-sm font-extrabold">
                        {L('Penilaian Skill Operator', 'Operator Skill Assessment')}
                      </h3>
                      {modalQueue.length > 1 && editingQueueIdx !== -1 && (
                        <span className="rounded-full bg-blue-500/30 px-2.5 py-0.5 text-[11px] font-extrabold text-blue-100 ring-1 ring-blue-300/30">
                          {editingQueueIdx + 1} / {modalQueue.length}
                        </span>
                      )}
                      {modalSavedFlash && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                          <CheckCircle2 className="h-3 w-3" />
                          {modalSavedFlash} tersimpan
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-200">
                      <span className="text-sm font-extrabold text-white">{editingRow.name}</span>
                      {editingRow.nik && (
                        <span className="rounded bg-white/12 px-1.5 py-0.5 font-mono text-[10px]">
                          {editingRow.nik}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded bg-white/12 px-2 py-0.5 text-[10px] font-semibold">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: editingRow.section_color }}
                        />
                        {editingRow.section_name}
                      </span>
                      {editingRow.special_role && (
                        <span className="rounded bg-indigo-400/25 px-2 py-0.5 text-[10px] font-bold text-indigo-100">
                          {editingRow.special_role}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={savingModal}
                    onClick={() => setEditingRow(null)}
                    aria-label="Tutup pop-up penilaian skill"
                    className="rounded-xl p-1.5 text-slate-300 transition hover:bg-white/15 hover:text-white disabled:opacity-40"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Progress Bar */}
                {modalQueue.length > 1 && editingQueueIdx !== -1 && (
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-400 to-emerald-400 transition-all duration-300"
                      style={{
                        width: `${Math.round(((editingQueueIdx + 1) / modalQueue.length) * 100)}%`,
                      }}
                    />
                  </div>
                )}
              </div>

              {/* 7 Skills Direct 5-Level Picker */}
              <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
                {SKILL_DEFINITIONS.map((sk) => {
                  const currentLvl = Number(modalSkills[sk.code] || 0);
                  return (
                    <div
                      key={sk.code}
                      className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="text-xs font-bold text-slate-800">{sk.label}</span>
                      <div className="grid grid-cols-5 gap-1.5 sm:flex sm:items-center">
                        {SKILL_LEVELS.map((lv) => {
                          const isActive = currentLvl === lv.level;
                          return (
                            <button
                              key={lv.level}
                              type="button"
                              onClick={() => {
                                setModalSkills((prev) => ({
                                  ...prev,
                                  [sk.code]: lv.level,
                                }));
                                setModalDirty(true);
                                setModalSavedFlash('');
                              }}
                              title={lv.desc}
                              className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition ${
                                isActive
                                  ? lv.activeBtnCls
                                  : 'border-slate-200 bg-white text-slate-500 hover:border-blue-300 hover:text-slate-800'
                              }`}
                            >
                              {lv.level === 0 && <span>-</span>}
                              {lv.level === 1 && <span>1</span>}
                              {lv.level === 2 && <span>2</span>}
                              {lv.level === 3 && <Check className="h-3 w-3 stroke-[2.75]" />}
                              {lv.level === 4 && <Star className="h-3 w-3 fill-current" />}
                              <span className="hidden sm:inline">{L(lv.label, lv.labelEn)}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Modal Relay Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/80 px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!hasPrevInQueue || savingModal}
                    onClick={handleModalPrev}
                    className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    {L('Sebelumnya', 'Prev')}
                  </button>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {L('Dikuasai:', 'Mastered:')}{' '}
                    <strong className="text-emerald-700">
                      {
                        SKILL_DEFINITIONS.filter((sk) => Number(modalSkills[sk.code] || 0) >= 3)
                          .length
                      }
                      /{SKILL_DEFINITIONS.length}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingModal}
                    onClick={handleModalSaveAndClose}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {modalDirty ? L('Simpan & Tutup', 'Save & Close') : L('Tutup', 'Close')}
                  </button>
                  <button
                    type="button"
                    disabled={savingModal}
                    onClick={handleModalSaveAndNext}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#2F5BE0] px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
                  >
                    {savingModal ? (
                      <span>{L('Menyimpan...', 'Saving...')}</span>
                    ) : hasNextInQueue ? (
                      <>
                        <span>
                          {modalDirty
                            ? L('Simpan & Lanjut', 'Save & Next')
                            : L('Operator Berikutnya', 'Next Operator')}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>{L('Simpan & Selesai', 'Save & Finish')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ==================== PDF PREVIEW MODAL (Portaled to body) ==================== */}
      {pdfPreview &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs sm:p-6"
            onClick={handleClosePdfPreview}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="usg-modal-in flex h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#192344] px-4 py-3 text-white">
                <div className="min-w-0">
                  <h3 className="truncate text-xs font-bold sm:text-sm">
                    Preview PDF — {pdfPreview.fileName}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Format A4 Landscape • PT Ungaran Sari Garments
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    {L('Cetak', 'Print')}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadSkillMatrixPdf(exportPayload, filterNote)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleClosePdfPreview}
                    aria-label="Tutup preview PDF"
                    className="rounded-xl p-1.5 text-slate-300 hover:bg-white/15 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <div className="flex-1 bg-slate-100">
                <iframe
                  id="usg-skill-pdf-iframe"
                  src={`${pdfPreview.blobUrl}#view=Fit`}
                  title="Preview PDF Matriks Skill Operator"
                  className="h-full w-full border-0"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
