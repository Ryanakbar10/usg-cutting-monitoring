import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Check,
  CheckCheck,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers,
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
import { useConfirm } from '../context/ConfirmContext';
import { useLanguage } from '../context/LanguageContext';
import { exportSkillMatrixExcel } from '../utils/exportSkillMatrixExcel';
import {
  buildSkillMatrixPdfBlobUrl,
  downloadSkillMatrixPdf,
} from '../utils/generateSkillMatrixPDF';

const ATTENDANCE_SECTION_CODES = [
  'preparation',
  'spreading',
  'cutting',
  'numbering',
  'fuse',
  'special_process',
  'record',
];

const INDIRECT_SECTION_CODES = ['record'];

const SKILL_DEFINITIONS = [
  { code: 'preparation', label: 'Preparation', short: 'Prep' },
  { code: 'spreading', label: 'Spreading', short: 'Spreading' },
  { code: 'cutting', label: 'Cutting', short: 'Cutting' },
  { code: 'numbering', label: 'Numbering', short: 'Numbering' },
  { code: 'fuse', label: 'Fuse', short: 'Fuse' },
  { code: 'loading', label: 'Loading', short: 'Loading' },
  { code: 'repinning', label: 'Repinning', short: 'Repinning' },
  { code: 'check_replace', label: 'Check & Replace', short: 'C&R' },
];

// Primary skill code mapped to each section for 1-click quick-fill
const PRIMARY_SKILL_BY_SECTION = {
  preparation: 'preparation',
  spreading: 'spreading',
  cutting: 'cutting',
  numbering: 'numbering',
  fuse: 'fuse',
  special_process: 'repinning',
};

const SKILL_LEVELS = [
  {
    level: 0,
    label: 'Belum',
    labelEn: 'None',
    desc: 'Belum menguasai',
    btnCls: 'border-slate-200 bg-slate-50/70 text-slate-300 hover:border-slate-300 hover:text-slate-500',
    viewCls: 'border-slate-100 bg-slate-50/50 text-slate-300',
    pillCls: 'bg-slate-100 text-slate-500 border border-slate-200',
  },
  {
    level: 1,
    label: 'Belajar',
    labelEn: 'Learning',
    desc: 'Level 1 — Tahap belajar / pendampingan',
    btnCls: 'border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-200/80 shadow-2xs',
    viewCls: 'border-amber-200 bg-amber-50 text-amber-800',
    pillCls: 'bg-amber-100 text-amber-800 border border-amber-200',
  },
  {
    level: 2,
    label: 'Menguasai',
    labelEn: 'Proficient',
    desc: 'Level 2 — Menguasai secara mandiri',
    btnCls: 'border-emerald-300 bg-emerald-100 text-emerald-700 hover:bg-emerald-200/80 shadow-2xs',
    viewCls: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    pillCls: 'bg-emerald-100 text-emerald-700 border border-emerald-200',
  },
  {
    level: 3,
    label: 'Mahir',
    labelEn: 'Expert',
    desc: 'Level 3 — Ahli & bisa melatih',
    btnCls: 'border-[#2F5BE0] bg-[#2F5BE0] text-white hover:bg-blue-700 shadow-xs',
    viewCls: 'border-[#2F5BE0] bg-[#2F5BE0] text-white',
    pillCls: 'bg-[#2F5BE0] text-white border border-[#2F5BE0]',
  },
];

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
  const { user, isAttendanceLeader, canManageAttendance } = useAuth();
  const { L } = useLanguage();
  const { confirm } = useConfirm();

  const allAttendanceSections = useMemo(() => {
    const filtered = sections.filter((s) => ATTENDANCE_SECTION_CODES.includes(s.code));
    return filtered.sort(
      (a, b) => ATTENDANCE_SECTION_CODES.indexOf(a.code) - ATTENDANCE_SECTION_CODES.indexOf(b.code)
    );
  }, [sections]);

  // Leader Absensi sees ONLY their own section; Admin / Manager / Guest can view All Teams or any section
  const visibleSections = useMemo(() => {
    if (isAttendanceLeader && user?.section_id) {
      return allAttendanceSections.filter((s) => Number(s.id) === Number(user.section_id));
    }
    return allAttendanceSections;
  }, [allAttendanceSections, isAttendanceLeader, user?.section_id]);

  const directSections = useMemo(
    () =>
      visibleSections.filter(
        (s) => (s.staff_group || (INDIRECT_SECTION_CODES.includes(s.code) ? 'indirect' : 'direct')) === 'direct'
      ),
    [visibleSections]
  );

  const indirectSections = useMemo(
    () =>
      visibleSections.filter(
        (s) => (s.staff_group || (INDIRECT_SECTION_CODES.includes(s.code) ? 'indirect' : 'direct')) === 'indirect'
      ),
    [visibleSections]
  );

  // 'all' for non-leaders by default (great for cross-section skill lookup), locked to own section for leaders
  const [selectedSectionId, setSelectedSectionId] = useState(
    isAttendanceLeader && user?.section_id ? Number(user.section_id) : 'all'
  );

  const [matrixData, setMatrixData] = useState(null);
  const [draftSkills, setDraftSkills] = useState({}); // { [operator_id]: { [skill_code]: 0..3 } }
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Filter Cari Skill
  const [searchText, setSearchText] = useState('');
  const [filterSkill, setFilterSkill] = useState('');
  const [filterLevel, setFilterLevel] = useState('2'); // '1' | '2' | '3' | '0'

  // PDF Preview modal
  const [pdfPreview, setPdfPreview] = useState(null);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  useEffect(() => {
    if (!dirty) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  // Sync locked section for attendance_leader
  useEffect(() => {
    if (isAttendanceLeader && user?.section_id) {
      setSelectedSectionId(Number(user.section_id));
    }
  }, [isAttendanceLeader, user?.section_id]);

  // Clean up PDF blob URL
  useEffect(() => {
    return () => {
      if (pdfPreview?.blobUrl) {
        URL.revokeObjectURL(pdfPreview.blobUrl);
      }
    };
  }, [pdfPreview]);

  const activeSection = useMemo(() => {
    if (selectedSectionId === 'all') return null;
    return visibleSections.find((s) => Number(s.id) === Number(selectedSectionId)) || null;
  }, [visibleSections, selectedSectionId]);

  const canEditActive = activeSection ? canManageAttendance(activeSection.id) : false;

  const confirmDiscardIfDirty = async () => {
    if (!dirty) return true;
    return confirm({
      title: L('Perubahan Belum Disimpan', 'Unsaved Changes'),
      message: L(
        'Perubahan matriks skill belum disimpan. Jika lanjut, perubahan yang belum disimpan akan hilang.',
        'Your skill matrix changes have not been saved yet. Continuing will discard unsaved entries.'
      ),
      confirmText: L('Lanjut Tanpa Simpan', 'Continue Without Saving'),
      cancelText: L('Tetap di Sini', 'Stay Here'),
      tone: 'warning',
    });
  };

  const fetchMatrix = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (selectedSectionId !== 'all' && selectedSectionId) {
        params.section_id = selectedSectionId;
      }
      const res = await api.get('/skill-matrix', { params });
      setMatrixData(res.data);
      const nextDraft = {};
      (res.data.rows || []).forEach((r) => {
        nextDraft[r.operator_id] = { ...(r.skills || {}) };
      });
      setDraftSkills(nextDraft);
      setDirty(false);
    } catch {
      setMatrixData(null);
    } finally {
      setLoading(false);
    }
  }, [selectedSectionId]);

  useEffect(() => {
    fetchMatrix();
  }, [fetchMatrix]);

  const handleCycleSkill = (operatorId, skillCode) => {
    if (!user) {
      setMsg('');
      setErr(L('Harus login terlebih dahulu sebagai Leader Section untuk mengisi matriks skill.', 'Please sign in as a Section Leader to edit the skill matrix.'));
      return;
    }
    if (!activeSection) {
      setMsg('');
      setErr(L('Pilih section tertentu terlebih dahulu untuk mengisi atau mengubah skill operator.', 'Select a specific section first to edit operator skills.'));
      return;
    }
    if (!canEditActive) {
      setMsg('');
      setErr(
        `Akun Anda (${user.name}) hanya memiliki akses lihat. Hanya Leader ${activeSection.name} atau Admin yang dapat mengisi matriks skill.`
      );
      return;
    }

    setDraftSkills((prev) => {
      const curRow = prev[operatorId] || {};
      const curLvl = Number(curRow[skillCode] || 0);
      const nextLvl = (curLvl + 1) % 4; // 0 -> 1 -> 2 -> 3 -> 0
      return {
        ...prev,
        [operatorId]: {
          ...curRow,
          [skillCode]: nextLvl,
        },
      };
    });
    setDirty(true);
    setMsg('');
    setErr('');
  };

  const primarySkillCode = activeSection ? PRIMARY_SKILL_BY_SECTION[activeSection.code] || null : null;
  const primarySkillLabel = primarySkillCode
    ? SKILL_DEFINITIONS.find((s) => s.code === primarySkillCode)?.label
    : null;

  const handleQuickFillPrimarySkill = () => {
    if (!canEditActive || !primarySkillCode || !matrixData?.rows?.length) return;
    setDraftSkills((prev) => {
      const next = { ...prev };
      matrixData.rows.forEach((r) => {
        const curRow = next[r.operator_id] || {};
        if (!curRow[primarySkillCode]) {
          next[r.operator_id] = {
            ...curRow,
            [primarySkillCode]: 2, // Menguasai
          };
        }
      });
      return next;
    });
    setDirty(true);
    setMsg('');
    setErr('');
  };

  const handleSave = async () => {
    if (!canEditActive || !activeSection || !matrixData?.rows?.length) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const entries = matrixData.rows.map((r) => ({
        operator_id: r.operator_id,
        skills: draftSkills[r.operator_id] || r.skills || {},
      }));
      const res = await api.post('/skill-matrix', {
        section_id: activeSection.id,
        entries,
      });
      setMsg(res.data.message);
      setDirty(false);
      fetchMatrix();
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal menyimpan matriks skill.');
    } finally {
      setSaving(false);
    }
  };

  // Compute live enriched & filtered rows from draftSkills
  const liveModel = useMemo(() => {
    const rawRows = matrixData?.rows || [];
    const q = searchText.trim().toLowerCase();

    const bySkill = {};
    SKILL_DEFINITIONS.forEach((sk) => {
      bySkill[sk.code] = { level_1: 0, level_2: 0, level_3: 0, mastered: 0 };
    });

    const enriched = [];
    let multiSkillOps = 0;
    let totalMasteredCells = 0;

    rawRows.forEach((r) => {
      const skMap = draftSkills[r.operator_id] || r.skills || {};
      let masteredCount = 0;
      let learningCount = 0;
      let expertCount = 0;

      SKILL_DEFINITIONS.forEach((sk) => {
        const lvl = Number(skMap[sk.code] || 0);
        if (lvl === 1) learningCount++;
        else if (lvl === 2) masteredCount++;
        else if (lvl === 3) {
          masteredCount++;
          expertCount++;
        }
      });

      // Text search filter
      if (q) {
        const hay = `${r.name || ''} ${r.nik || ''} ${r.special_role || ''} ${r.section_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return;
      }

      // Skill & level filter
      if (filterSkill) {
        const opLvl = Number(skMap[filterSkill] || 0);
        if (filterLevel === '0') {
          if (opLvl !== 0) return;
        } else {
          const minLvl = Number(filterLevel || 2);
          if (opLvl < minLvl) return;
        }
      }

      if (masteredCount >= 2) multiSkillOps++;
      totalMasteredCells += masteredCount;

      SKILL_DEFINITIONS.forEach((sk) => {
        const lvl = Number(skMap[sk.code] || 0);
        if (lvl === 1) bySkill[sk.code].level_1++;
        else if (lvl === 2) {
          bySkill[sk.code].level_2++;
          bySkill[sk.code].mastered++;
        } else if (lvl === 3) {
          bySkill[sk.code].level_3++;
          bySkill[sk.code].mastered++;
        }
      });

      enriched.push({
        ...r,
        no: enriched.length + 1,
        skills: skMap,
        mastered_count: masteredCount,
        learning_count: learningCount,
        expert_count: expertCount,
      });
    });

    const totalOps = enriched.length;
    return {
      rows: enriched,
      summary: {
        total_operators: totalOps,
        multi_skill_operators: multiSkillOps,
        total_mastered_cells: totalMasteredCells,
        avg_mastered_skills: totalOps > 0 ? Number((totalMasteredCells / totalOps).toFixed(1)) : 0,
        by_skill: bySkill,
      },
    };
  }, [matrixData, draftSkills, searchText, filterSkill, filterLevel]);

  const filterNote = useMemo(() => {
    if (!filterSkill) return '';
    const skLabel = SKILL_DEFINITIONS.find((s) => s.code === filterSkill)?.label || filterSkill;
    if (filterLevel === '0') return `Filter: Belum ${skLabel}`;
    if (filterLevel === '1') return `Filter: Min. Belajar ${skLabel}`;
    if (filterLevel === '3') return `Filter: Mahir ${skLabel}`;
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
    if (lvl === 2) return <Check className="h-3.5 w-3.5 stroke-[2.75]" />;
    if (lvl === 3) return <Star className="h-3.5 w-3.5 fill-current" />;
    return <span className="text-xs font-medium">-</span>;
  };

  const hasActiveFilter = Boolean(searchText.trim() || filterSkill);

  return (
    <div className="space-y-4">
      {/* Section Selector: Leaders see ONLY their own section; Admin/Manager/Guest can pick All Teams or any section */}
      {isAttendanceLeader && activeSection ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: activeSection.color }}
            />
            <p className="text-xs font-bold text-slate-900">
              Section: {activeSection.name}
              {activeSection.code === 'fuse' ? ' (Fuse + Loading)' : ''}
              {activeSection.code === 'special_process' ? ' (Repinning + C&R)' : ''}
            </p>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            {L('Klik kotak skill untuk ubah level (Belum → Belajar → Menguasai → Mahir)', 'Click skill cells to cycle level (None → Learning → Proficient → Expert)')}
          </span>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (selectedSectionId !== 'all' && !(await confirmDiscardIfDirty())) return;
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
              <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                • Direct Staff
              </span>
            </div>
            {user?.role === 'admin' && selectedSectionId === 'all' && (
              <span className="text-[11px] text-slate-400">
                {L('Pilih section untuk edit skill', 'Select a section to edit skills')}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {directSections.map((sec) => {
              const isSelected = Number(selectedSectionId) === Number(sec.id);
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={async () => {
                    if (Number(selectedSectionId) !== Number(sec.id) && !(await confirmDiscardIfDirty())) {
                      return;
                    }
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

          {indirectSections.length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                Indirect Staff
              </p>
              <div className="flex flex-wrap gap-1.5">
                {indirectSections.map((sec) => {
                  const isSelected = Number(selectedSectionId) === Number(sec.id);
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={async () => {
                        if (Number(selectedSectionId) !== Number(sec.id) && !(await confirmDiscardIfDirty())) {
                          return;
                        }
                        setSelectedSectionId(sec.id);
                        setMsg('');
                        setErr('');
                      }}
                      style={isSelected ? { backgroundColor: sec.color } : undefined}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                        isSelected
                          ? 'text-white shadow-xs'
                          : 'border border-slate-200 bg-slate-50/70 text-slate-700 hover:border-indigo-300 hover:bg-white'
                      }`}
                    >
                      {!isSelected && (
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: sec.color }} />
                      )}
                      <span>{sec.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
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
            {activeSection ? `Section ${activeSection.name}` : L('Seluruh Tim Cutting', 'All Cutting Teams')}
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
            <span className="text-xs font-semibold text-blue-400">/ 8</span>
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
            {dirty
              ? L('Ada perubahan belum disimpan', 'Unsaved changes')
              : L('Tersinkron ke database', 'Synced to database')}
          </p>
        </div>
      </div>

      {/* Filter Cari Skill + Action Toolbar */}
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

          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Filter className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <select
                value={filterSkill}
                onChange={(e) => {
                  setFilterSkill(e.target.value);
                  if (!e.target.value) setFilterLevel('2');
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
                <option value="2">{L('Min. Menguasai (✓ & ★)', 'Min. Proficient (✓ & ★)')}</option>
                <option value="1">{L('Min. Belajar (1, ✓, ★)', 'Min. Learning (1, ✓, ★)')}</option>
                <option value="3">{L('Khusus Mahir (★)', 'Expert Only (★)')}</option>
                <option value="0">{L('Belum Menguasai (-)', 'Not Yet (-)')}</option>
              </select>
            )}

            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearchText('');
                  setFilterSkill('');
                  setFilterLevel('2');
                }}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Right: Save / Quick-fill + PDF/Excel Exports */}
        <div className="flex flex-wrap items-center gap-2">
          {canEditActive && (matrixData?.rows?.length || 0) > 0 && (
            <>
              {primarySkillLabel && (
                <button
                  type="button"
                  onClick={handleQuickFillPrimarySkill}
                  title={`Tandai semua operator kosong sebagai Menguasai ${primarySkillLabel}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  {L(`Isi ${primarySkillLabel} (✓)`, `Fill ${primarySkillLabel} (✓)`)}
                </button>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                title={dirty ? L('Ada perubahan belum disimpan', 'Unsaved changes') : undefined}
                className="relative inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#2F5BE0] px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
              >
                {dirty && !saving && (
                  <span className="absolute -top-1 -right-1 flex h-3 w-3">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                    <span className="relative inline-flex h-3 w-3 rounded-full bg-rose-500 ring-2 ring-white" />
                  </span>
                )}
                <Save className="h-3.5 w-3.5" />
                {saving ? L('Menyimpan...', 'Saving...') : L('Simpan Skill', 'Save Skills')}
              </button>
            </>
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

      {/* Main Skill Matrix Table */}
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
                  {lv.level === 0 ? '-' : lv.level === 1 ? '1' : lv.level === 2 ? '✓' : '★'}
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-xs">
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
                  <th className="w-16 bg-slate-100 px-2.5 py-3 text-center font-extrabold text-slate-700">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {liveModel.rows.map((row) => (
                  <tr key={row.operator_id} className="hover:bg-slate-50/70">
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
                          <button
                            type="button"
                            onClick={() => handleCycleSkill(row.operator_id, sk.code)}
                            title={
                              canEditActive
                                ? `${sk.label}: ${meta.label} — klik untuk ganti level`
                                : `${sk.label}: ${meta.label}`
                            }
                            className={`mx-auto inline-flex h-8 w-14 items-center justify-center gap-1 rounded-lg border text-[11px] font-bold transition ${
                              canEditActive
                                ? `cursor-pointer active:scale-95 ${meta.btnCls}`
                                : `cursor-default ${meta.viewCls}`
                            }`}
                          >
                            {renderLevelSymbol(lvl)}
                          </button>
                        </td>
                      );
                    })}
                    <td className="bg-slate-50/70 px-2.5 py-2 text-center font-extrabold text-slate-800">
                      <span
                        className={
                          row.mastered_count >= 2
                            ? 'text-emerald-700'
                            : row.mastered_count === 1
                              ? 'text-slate-800'
                              : 'text-slate-300'
                        }
                      >
                        {row.mastered_count}/8
                      </span>
                    </td>
                  </tr>
                ))}

                {/* Footer Totals Row: Total Mastering (Level 2 + Level 3) per Skill */}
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
                        {cnt} <span className="text-[10px] font-semibold opacity-75">{L('Org', 'Pax')}</span>
                      </td>
                    );
                  })}
                  <td className="bg-slate-100 px-2.5 py-2.5 text-center text-[11px] font-extrabold text-slate-900">
                    {liveModel.summary.total_mastered_cells}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PDF PREVIEW MODAL (Portaled to body) */}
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
