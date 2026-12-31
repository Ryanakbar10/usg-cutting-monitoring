import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Calendar,
  CalendarDays,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  ListChecks,
  Lock,
  Pencil,
  Plus,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  TrendingUp,
  UploadCloud,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { formatDateLang, formatMonthLang, useLanguage } from '../context/LanguageContext';
import { exportMonthlyAttendanceExcel } from '../utils/exportAttendanceExcel';
import { formatDateID, getTodayISO } from '../utils/formatters';
import AttendanceChartCard from './AttendanceChartCard';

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

const SECTION_SPECIAL_ROLES = {
  fuse: ['Trial Fuse', 'Set Interlining'],
};

function specialRoleBadgeCls(role) {
  if (role === 'Trial Fuse') {
    return 'border border-indigo-200 bg-indigo-50 text-indigo-700';
  }
  if (role === 'Set Interlining') {
    return 'border border-sky-200 bg-sky-50 text-sky-700';
  }
  return 'border border-slate-200 bg-slate-100 text-slate-700';
}

const STATUS_OPTIONS = [
  {
    code: 'H',
    short: '✓',
    label: 'Hadir',
    desc: 'Hadir bekerja',
    activeCls: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
    badgeCls: 'bg-emerald-100 text-emerald-800',
  },
  {
    code: 'S',
    short: 'S',
    label: 'Sakit',
    desc: '1. Sakit (S)',
    activeCls: 'bg-amber-500 text-white border-amber-500 shadow-xs',
    badgeCls: 'bg-amber-100 text-amber-800',
  },
  {
    code: 'CT',
    short: 'CT',
    label: 'Cuti',
    desc: '2. Cuti (CT)',
    activeCls: 'bg-blue-600 text-white border-blue-600 shadow-xs',
    badgeCls: 'bg-blue-100 text-blue-800',
  },
  {
    code: 'P',
    short: 'P',
    label: 'Permition',
    desc: '3. Permition / Izin (P)',
    activeCls: 'bg-indigo-600 text-white border-indigo-600 shadow-xs',
    badgeCls: 'bg-indigo-100 text-indigo-800',
  },
  {
    code: 'DR',
    short: 'DR',
    label: 'Surat Klinik/RS',
    desc: '4. Sakit dengan Surat dari Klinik Perusahaan/RS (DR)',
    activeCls: 'bg-orange-600 text-white border-orange-600 shadow-xs',
    badgeCls: 'bg-orange-100 text-orange-800',
  },
  {
    code: 'H2',
    short: 'H2',
    label: 'Melahirkan',
    desc: '5. Melahirkan (H2)',
    activeCls: 'bg-pink-600 text-white border-pink-600 shadow-xs',
    badgeCls: 'bg-pink-100 text-pink-800',
  },
  {
    code: 'A',
    short: 'A',
    label: 'Alfa',
    desc: '6. Tanpa Keterangan / Alfa (A)',
    activeCls: 'bg-rose-600 text-white border-rose-600 shadow-xs',
    badgeCls: 'bg-rose-100 text-rose-800',
  },
  {
    code: 'SL',
    short: 'SL',
    label: 'Sakit Lama',
    desc: '7. Sakit Lama (SL)',
    activeCls: 'bg-purple-600 text-white border-purple-600 shadow-xs',
    badgeCls: 'bg-purple-100 text-purple-800',
  },
];

const STATUS_MAP = Object.fromEntries(STATUS_OPTIONS.map((s) => [s.code, s]));

const MONTH_NAMES = [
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

function shiftDateISO(isoDate, deltaDays) {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftMonthISO(monthISO, deltaMonths) {
  const [y, m] = String(monthISO || getTodayISO().slice(0, 7)).split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthISO) {
  const [y, m] = String(monthISO || '').split('-').map(Number);
  if (!y || !m) return monthISO;
  return `${MONTH_NAMES[m - 1] || ''} ${y}`;
}

export default function AttendanceView({
  sections = [],
  initialDate = null,
  initialSectionId = null,
  onOpenLogin,
  onDirtyChange,
}) {
  const { user, isAdmin, isManager, isAttendanceLeader, canManageAttendance } = useAuth();
  const { lang, L } = useLanguage();
  const { confirm } = useConfirm();

  const allAttendanceSections = useMemo(() => {
    const filtered = sections.filter((s) => ATTENDANCE_SECTION_CODES.includes(s.code));
    return filtered.sort(
      (a, b) => ATTENDANCE_SECTION_CODES.indexOf(a.code) - ATTENDANCE_SECTION_CODES.indexOf(b.code)
    );
  }, [sections]);

  // Revisi #2: When logged in as a section Leader Absensi, show ONLY their own section
  const attendanceSections = useMemo(() => {
    if (isAttendanceLeader && user?.section_id) {
      return allAttendanceSections.filter((s) => Number(s.id) === Number(user.section_id));
    }
    return allAttendanceSections;
  }, [allAttendanceSections, isAttendanceLeader, user?.section_id]);

  const directSections = useMemo(
    () =>
      attendanceSections.filter(
        (s) => (s.staff_group || (INDIRECT_SECTION_CODES.includes(s.code) ? 'indirect' : 'direct')) === 'direct'
      ),
    [attendanceSections]
  );

  const indirectSections = useMemo(
    () =>
      attendanceSections.filter(
        (s) => (s.staff_group || (INDIRECT_SECTION_CODES.includes(s.code) ? 'indirect' : 'direct')) === 'indirect'
      ),
    [attendanceSections]
  );

  // Admin, Leader Absensi, and Manager (read-only) can view all 3 attendance tabs
  const canViewFullAttendance = isAdmin || isAttendanceLeader || isManager;
  const [subTab, setSubTab] = useState(canViewFullAttendance ? 'daily' : 'chart'); // 'daily' | 'chart' | 'operators'
  const [selectedSectionId, setSelectedSectionId] = useState(null);
  const [selectedDate, setSelectedDate] = useState(initialDate || getTodayISO());
  const [selectedMonth, setSelectedMonth] = useState(
    (initialDate || getTodayISO()).slice(0, 7)
  );

  const [dailyData, setDailyData] = useState(null);
  const [draftEntries, setDraftEntries] = useState({}); // { [operator_id]: { status, notes } }
  const [dirty, setDirty] = useState(false);
  const [loadingDaily, setLoadingDaily] = useState(false);
  const [savingDaily, setSavingDaily] = useState(false);
  const [dailySearch, setDailySearch] = useState('');

  const [chartScope, setChartScope] = useState('all'); // 'all' | 'direct' | 'indirect' | 'section'
  const [chartUnit, setChartUnit] = useState('count'); // 'count' | 'percent'
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  const [operators, setOperators] = useState([]);
  const [loadingOps, setLoadingOps] = useState(false);
  const [opSearch, setOpSearch] = useState('');
  const [newOpName, setNewOpName] = useState('');
  const [newOpNik, setNewOpNik] = useState('');
  const [newOpRole, setNewOpRole] = useState('');
  const [editingOpId, setEditingOpId] = useState(null);
  const [editOpName, setEditOpName] = useState('');
  const [editOpNik, setEditOpNik] = useState('');
  const [editOpRole, setEditOpRole] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [busyOp, setBusyOp] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedOpIds, setSelectedOpIds] = useState([]);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Sync unsaved Attendance state to parent (App navigation guard) and browser close/refresh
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

  const confirmDiscardIfDirty = async () => {
    if (!dirty) return true;
    return confirm({
      title: L('Perubahan Belum Disimpan', 'Unsaved Changes'),
      message: L(
        'Perubahan absensi belum disimpan. Jika lanjut, perubahan yang belum disimpan akan hilang.',
        'Your attendance changes have not been saved yet. Continuing will discard unsaved entries.'
      ),
      confirmText: L('Lanjut Tanpa Simpan', 'Continue Without Saving'),
      cancelText: L('Tetap di Sini', 'Stay Here'),
      tone: 'warning',
    });
  };

  // Before login (or PPIC / Petugas Input), show Grafik Absensi only;
  // for Leader Absensi, Admin, and Manager (read-only), open full 3-tab view.
  useEffect(() => {
    if (!canViewFullAttendance) {
      setSubTab('chart');
    } else if (subTab === 'chart' && !initialDate) {
      setSubTab('daily');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canViewFullAttendance]);

  // Sync jump target when user clicks a specific day from Rekap Bulanan
  useEffect(() => {
    if (initialDate) {
      setSelectedDate(initialDate);
      setSelectedMonth(initialDate.slice(0, 7));
      if (canViewFullAttendance) {
        setSubTab('daily');
      }
    }
    if (initialSectionId && !isAttendanceLeader) {
      setSelectedSectionId(Number(initialSectionId));
    }
  }, [initialDate, initialSectionId, isAttendanceLeader, canViewFullAttendance]);

  // Auto-select leader's own section & lock chart scope, or first section (Spreading)
  useEffect(() => {
    if (isAttendanceLeader && user?.section_id) {
      setSelectedSectionId(Number(user.section_id));
      setChartScope('section');
      return;
    }
    if (!selectedSectionId && attendanceSections.length > 0) {
      setSelectedSectionId(attendanceSections[0].id);
    }
  }, [isAttendanceLeader, user?.section_id, attendanceSections, selectedSectionId]);

  const activeSection = useMemo(
    () => attendanceSections.find((s) => Number(s.id) === Number(selectedSectionId)) || attendanceSections[0] || null,
    [attendanceSections, selectedSectionId]
  );

  const activeSpecialRoles = useMemo(
    () => (activeSection?.code ? SECTION_SPECIAL_ROLES[activeSection.code] || [] : []),
    [activeSection?.code]
  );
  const hasSpecialRoles = activeSpecialRoles.length > 0;

  useEffect(() => {
    setSelectMode(false);
    setSelectedOpIds([]);
    setNewOpRole('');
    setEditingOpId(null);
  }, [activeSection?.id, subTab]);

  const canEditActive = activeSection ? canManageAttendance(activeSection.id) : false;

  const fetchDaily = useCallback(async () => {
    if (!activeSection) return;
    setLoadingDaily(true);
    try {
      const res = await api.get('/attendance/daily', {
        params: { section_id: activeSection.id, date: selectedDate },
      });
      setDailyData(res.data);
      const nextDraft = {};
      (res.data.rows || []).forEach((r) => {
        nextDraft[r.operator_id] = {
          status: r.status || '',
          notes: r.notes || '',
        };
      });
      setDraftEntries(nextDraft);
      setDirty(false);
    } catch {
      setDailyData(null);
    } finally {
      setLoadingDaily(false);
    }
  }, [activeSection, selectedDate]);

  const fetchOperators = useCallback(async () => {
    if (!activeSection) return;
    setLoadingOps(true);
    try {
      const res = await api.get('/attendance/operators', {
        params: { section_id: activeSection.id },
      });
      setOperators(res.data.operators || []);
    } catch {
      setOperators([]);
    } finally {
      setLoadingOps(false);
    }
  }, [activeSection]);

  const fetchAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    try {
      const params = {
        month: selectedMonth,
        date: selectedDate,
        scope: chartScope === 'section' ? 'all' : chartScope,
      };
      if (chartScope === 'section' && activeSection?.id) {
        params.section_id = activeSection.id;
      }
      const res = await api.get('/attendance/analytics', { params });
      setAnalyticsData(res.data);
    } catch {
      setAnalyticsData(null);
    } finally {
      setLoadingAnalytics(false);
    }
  }, [selectedMonth, selectedDate, chartScope, activeSection]);

  useEffect(() => {
    if (subTab === 'daily') fetchDaily();
    if (subTab === 'chart') fetchAnalytics();
    if (subTab === 'operators') fetchOperators();
  }, [subTab, fetchDaily, fetchAnalytics, fetchOperators]);

  const handleStatusToggle = (operatorId, code) => {
    if (!user) {
      setMsg('');
      setErr('Harus login terlebih dahulu sebagai Leader Section untuk mengabsenkan operator.');
      return;
    }
    if (!canEditActive) {
      setMsg('');
      setErr(
        `Akun Anda (${user.name}) hanya memiliki akses lihat. Hanya Leader Absensi ${activeSection?.name || 'section ini'} atau Admin yang dapat mengisi absensi.`
      );
      return;
    }
    setDraftEntries((prev) => {
      const cur = prev[operatorId] || { status: '', notes: '' };
      const nextStatus = cur.status === code ? '' : code;
      return {
        ...prev,
        [operatorId]: { ...cur, status: nextStatus },
      };
    });
    setDirty(true);
    setMsg('');
    setErr('');
  };

  const handleNoteChange = (operatorId, notes) => {
    if (!canEditActive) return;
    setDraftEntries((prev) => ({
      ...prev,
      [operatorId]: { ...(prev[operatorId] || { status: '' }), notes },
    }));
    setDirty(true);
  };

  const handleMarkAllPresent = () => {
    if (!canEditActive || !dailyData?.rows?.length) return;
    setDraftEntries((prev) => {
      const next = { ...prev };
      dailyData.rows.forEach((r) => {
        const cur = next[r.operator_id] || { status: '', notes: '' };
        // Fill empty rows as Hadir (or if all already filled, keep existing absences untouched)
        if (!cur.status) {
          next[r.operator_id] = { ...cur, status: 'H' };
        }
      });
      // If every row already had a status, allow setting all to H
      const hadAnyEmpty = dailyData.rows.some((r) => !prev[r.operator_id]?.status);
      if (!hadAnyEmpty) {
        dailyData.rows.forEach((r) => {
          next[r.operator_id] = { ...(next[r.operator_id] || {}), status: 'H' };
        });
      }
      return next;
    });
    setDirty(true);
    setMsg('');
    setErr('');
  };

  const handleSaveDaily = async () => {
    if (!canEditActive || !activeSection || !dailyData?.rows?.length) return;
    setSavingDaily(true);
    setMsg('');
    setErr('');
    try {
      const entries = dailyData.rows.map((r) => ({
        operator_id: r.operator_id,
        status: draftEntries[r.operator_id]?.status || null,
        notes: draftEntries[r.operator_id]?.notes || '',
      }));
      const res = await api.post('/attendance/daily', {
        section_id: activeSection.id,
        attendance_date: selectedDate,
        entries,
      });
      setMsg(res.data.message);
      setDirty(false);
      fetchDaily();
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal menyimpan absensi harian.');
    } finally {
      setSavingDaily(false);
    }
  };

  // Live KPI counts computed from current draftEntries
  const liveStats = useMemo(() => {
    const rows = dailyData?.rows || [];
    let hadir = 0;
    let absent = 0;
    let unrecorded = 0;
    const byCode = {};
    STATUS_OPTIONS.forEach((s) => {
      byCode[s.code] = 0;
    });
    rows.forEach((r) => {
      const st = draftEntries[r.operator_id]?.status || '';
      if (!st) {
        unrecorded++;
      } else if (st === 'H') {
        hadir++;
        byCode.H++;
      } else {
        absent++;
        if (byCode[st] !== undefined) byCode[st]++;
      }
    });
    return { total: rows.length, hadir, absent, unrecorded, byCode };
  }, [dailyData, draftEntries]);

  const filteredDailyRows = useMemo(() => {
    const q = dailySearch.trim().toLowerCase();
    const rows = dailyData?.rows || [];
    if (!q) return rows;
    return rows.filter(
      (r) =>
        (r.name || '').toLowerCase().includes(q) ||
        (r.nik || '').toLowerCase().includes(q) ||
        (r.special_role || '').toLowerCase().includes(q)
    );
  }, [dailyData, dailySearch]);

  const filteredOperators = useMemo(() => {
    const q = opSearch.trim().toLowerCase();
    if (!q) return operators;
    return operators.filter(
      (op) =>
        (op.name || '').toLowerCase().includes(q) ||
        (op.nik || '').toLowerCase().includes(q) ||
        (op.special_role || '').toLowerCase().includes(q)
    );
  }, [operators, opSearch]);

  // Master Operator Handlers
  const handleAddOperator = async (e) => {
    e.preventDefault();
    if (!canEditActive || !activeSection || !newOpName.trim()) return;
    setBusyOp(true);
    setMsg('');
    setErr('');
    try {
      const res = await api.post('/attendance/operators', {
        section_id: activeSection.id,
        name: newOpName.trim(),
        nik: newOpNik.trim() || null,
        special_role: hasSpecialRoles && newOpRole ? newOpRole : null,
      });
      setMsg(res.data.message);
      setNewOpName('');
      setNewOpNik('');
      setNewOpRole('');
      fetchOperators();
    } catch (e2) {
      setErr(e2.response?.data?.message || 'Gagal menambah operator.');
    } finally {
      setBusyOp(false);
    }
  };

  const handleBulkAddText = async () => {
    if (!canEditActive || !activeSection || !bulkText.trim()) return;
    const parsed = bulkText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(/[\t,;]+/).map((p) => p.trim());
        return { name: parts[0] || '', nik: parts[1] || null };
      })
      .filter((item) => item.name.length > 0);

    if (!parsed.length) return;
    setBusyOp(true);
    setMsg('');
    setErr('');
    try {
      const res = await api.post('/attendance/operators/bulk', {
        section_id: activeSection.id,
        operators: parsed,
      });
      setMsg(res.data.message);
      setBulkText('');
      setBulkOpen(false);
      fetchOperators();
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal menambahkan daftar operator.');
    } finally {
      setBusyOp(false);
    }
  };

  const handleBulkExcelUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canEditActive || !activeSection) return;
    setBusyOp(true);
    setMsg('');
    setErr('');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

      let nameCol = 1;
      let nikCol = 2;
      let roleCol = -1;
      let startRow = 0;

      for (let r = 0; r < Math.min(12, matrix.length); r++) {
        const row = matrix[r].map((c) => String(c || '').trim().toUpperCase());
        const nIdx = row.findIndex((c) => c === 'NAMA' || c === 'NAME' || c === 'NAMA OPERATOR');
        if (nIdx !== -1) {
          nameCol = nIdx;
          const kIdx = row.findIndex((c) => c === 'NIK' || c === 'ID' || c === 'NO NIK');
          nikCol = kIdx !== -1 ? kIdx : nIdx + 1;
          const rIdx = row.findIndex(
            (c) =>
              c === 'ROLE' ||
              c === 'TUGAS' ||
              c === 'TUGAS KHUSUS' ||
              c === 'JABATAN' ||
              c === 'SPECIAL ROLE'
          );
          roleCol = rIdx;
          startRow = r + 1;
          break;
        }
      }

      const parsed = [];
      for (let r = startRow; r < matrix.length; r++) {
        const rawName = String(matrix[r]?.[nameCol] ?? '').trim();
        if (!rawName || /^KETERANGAN|^TOTAL|^NO$/i.test(rawName) || /^\d+$/.test(rawName)) {
          continue;
        }
        const rawNik = String(matrix[r]?.[nikCol] ?? '').trim();
        const rawRole = roleCol !== -1 ? String(matrix[r]?.[roleCol] ?? '').trim() : '';
        parsed.push({
          name: rawName,
          nik: rawNik || null,
          special_role: rawRole || null,
        });
      }

      if (!parsed.length) {
        setErr('Tidak ditemukan kolom NAMA operator di file Excel/ODS tersebut.');
        return;
      }

      const res = await api.post('/attendance/operators/bulk', {
        section_id: activeSection.id,
        operators: parsed,
      });
      setMsg(res.data.message);
      setBulkOpen(false);
      fetchOperators();
    } catch (e2) {
      setErr(e2.response?.data?.message || 'Gagal membaca file daftar operator.');
    } finally {
      setBusyOp(false);
    }
  };

  const handleSaveEditOp = async (opId) => {
    if (!editOpName.trim()) return;
    setBusyOp(true);
    setMsg('');
    setErr('');
    try {
      const payload = {
        name: editOpName.trim(),
        nik: editOpNik.trim() || null,
      };
      if (hasSpecialRoles) {
        payload.special_role = editOpRole || null;
      }
      const res = await api.put(`/attendance/operators/${opId}`, payload);
      setMsg(res.data.message);
      setEditingOpId(null);
      fetchOperators();
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal memperbarui operator.');
    } finally {
      setBusyOp(false);
    }
  };

  const handleQuickRoleChange = async (op, nextRole) => {
    if (!canEditActive) return;
    setMsg('');
    setErr('');
    const normalized = nextRole || null;
    // Optimistic update so dropdown feels instant
    setOperators((prev) =>
      prev.map((item) => (item.id === op.id ? { ...item, special_role: normalized } : item))
    );
    try {
      await api.put(`/attendance/operators/${op.id}`, {
        special_role: normalized,
      });
      setMsg(
        normalized
          ? `Tugas khusus ${op.name} diatur ke ${normalized}.`
          : `Tugas khusus ${op.name} dikosongkan.`
      );
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal memperbarui tugas khusus operator.');
      fetchOperators();
    }
  };

  const handleDeleteOp = async (op) => {
    const ok = await confirm({
      title: L('Hapus Operator', 'Delete Operator'),
      message: L(
        `Hapus operator "${op.name}" beserta seluruh riwayat absensinya?`,
        `Delete operator "${op.name}" along with all attendance records?`
      ),
      confirmText: L('Ya, Hapus', 'Yes, Delete'),
      cancelText: L('Batal', 'Cancel'),
      tone: 'danger',
    });
    if (!ok) return;
    setBusyOp(true);
    setMsg('');
    setErr('');
    try {
      const res = await api.delete(`/attendance/operators/${op.id}`);
      setMsg(res.data.message);
      setSelectedOpIds((prev) => prev.filter((id) => id !== op.id));
      fetchOperators();
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal menghapus operator.');
    } finally {
      setBusyOp(false);
    }
  };

  const allFilteredOpsSelected =
    filteredOperators.length > 0 &&
    filteredOperators.every((op) => selectedOpIds.includes(op.id));

  const toggleSelectOp = (opId) => {
    setSelectedOpIds((prev) =>
      prev.includes(opId) ? prev.filter((id) => id !== opId) : [...prev, opId]
    );
  };

  const toggleSelectAllFilteredOps = () => {
    if (allFilteredOpsSelected) {
      const filteredSet = new Set(filteredOperators.map((op) => op.id));
      setSelectedOpIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedOpIds((prev) => {
        const merged = new Set(prev);
        filteredOperators.forEach((op) => merged.add(op.id));
        return Array.from(merged);
      });
    }
  };

  const handleBulkDeleteOps = async () => {
    if (!selectedOpIds.length) return;
    const ok = await confirm({
      title: L('Hapus Operator Terpilih', 'Delete Selected Operators'),
      message: L(
        `Hapus ${selectedOpIds.length} operator terpilih beserta seluruh riwayat absensinya?`,
        `Delete ${selectedOpIds.length} selected operators along with all attendance records?`
      ),
      confirmText: L(`Hapus (${selectedOpIds.length})`, `Delete (${selectedOpIds.length})`),
      cancelText: L('Batal', 'Cancel'),
      tone: 'danger',
    });
    if (!ok) return;
    setBusyOp(true);
    setMsg('');
    setErr('');
    try {
      const res = await api.post('/attendance/operators/bulk-delete', {
        operator_ids: selectedOpIds,
      });
      setMsg(res.data.message);
      setSelectedOpIds([]);
      setSelectMode(false);
      setEditingOpId(null);
      fetchOperators();
    } catch (e) {
      setErr(e.response?.data?.message || 'Gagal menghapus operator terpilih.');
    } finally {
      setBusyOp(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Sub-Navigation (full 3 tabs for Leader Absensi, Admin, and Manager read-only) */}
      {canViewFullAttendance && (
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'daily', label: L('Absensi Harian', 'Daily Attendance'), icon: UserCheck },
              { id: 'chart', label: L('Grafik Absensi', 'Attendance Chart'), icon: TrendingUp },
              { id: 'operators', label: L('Daftar Operator', 'Operator List'), icon: Users },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={async () => {
                    if (subTab !== tab.id && !(await confirmDiscardIfDirty())) return;
                    if (subTab !== tab.id) setDirty(false);
                    setSubTab(tab.id);
                    setMsg('');
                    setErr('');
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#2F5BE0] text-white shadow-xs'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Section Selector: Leaders see ONLY their own section; everyone else can pick any section (also filters Grafik Absensi!) */}
      {(canViewFullAttendance || subTab === 'chart') && (isAttendanceLeader && activeSection ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: activeSection.color }}
            />
            <div>
              <p className="text-xs font-bold text-slate-900">
                Section: {activeSection.name}
                {activeSection.code === 'fuse' ? ' (Fuse + Loading)' : ''}
                {activeSection.code === 'special_process' ? ' (Repinning + C&R)' : ''}
                {activeSection.staff_group === 'indirect' && activeSection.name !== 'Indirect Staff'
                  ? ' • Indirect Staff'
                  : ''}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Direct Staff
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {directSections.map((sec) => {
              const isSelected =
                subTab === 'chart'
                  ? chartScope === 'section' && Number(activeSection?.id) === Number(sec.id)
                  : Number(activeSection?.id) === Number(sec.id);
              return (
                <button
                  key={sec.id}
                  type="button"
                  title={sec.subtitle || sec.name}
                  onClick={async () => {
                    if (subTab === 'chart') {
                      if (chartScope === 'section' && Number(activeSection?.id) === Number(sec.id)) {
                        setChartScope('all');
                      } else {
                        setSelectedSectionId(sec.id);
                        setChartScope('section');
                      }
                      setMsg('');
                      setErr('');
                      return;
                    }
                    if (
                      Number(activeSection?.id) !== Number(sec.id) &&
                      !(await confirmDiscardIfDirty())
                    ) {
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
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: sec.color }}
                    />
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
                  const isSelected =
                    subTab === 'chart'
                      ? chartScope === 'section' && Number(activeSection?.id) === Number(sec.id)
                      : Number(activeSection?.id) === Number(sec.id);
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      title={sec.subtitle || sec.name}
                      onClick={async () => {
                        if (subTab === 'chart') {
                          if (
                            chartScope === 'section' &&
                            Number(activeSection?.id) === Number(sec.id)
                          ) {
                            setChartScope('all');
                          } else {
                            setSelectedSectionId(sec.id);
                            setChartScope('section');
                          }
                          setMsg('');
                          setErr('');
                          return;
                        }
                        if (
                          Number(activeSection?.id) !== Number(sec.id) &&
                          !(await confirmDiscardIfDirty())
                        ) {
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
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: sec.color }}
                        />
                      )}
                      <span>{sec.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ))}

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
              Login Sekarang
            </button>
          )}
        </div>
      )}

      {/* ==================== TAB 1: ABSENSI HARIAN ==================== */}
      {subTab === 'daily' && (
        <div className="space-y-4">
          {/* Date Filter Bar + Quick Actions */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={async () => {
                    if (!(await confirmDiscardIfDirty())) return;
                    setSelectedDate((d) => shiftDateISO(d, -1));
                  }}
                  title="Hari sebelumnya"
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={async (e) => {
                    const nextDate = e.target.value;
                    if (!nextDate || nextDate === selectedDate) return;
                    if (!(await confirmDiscardIfDirty())) return;
                    setSelectedDate(nextDate);
                  }}
                  className="bg-transparent px-2 text-xs font-bold text-slate-800 outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!(await confirmDiscardIfDirty())) return;
                    setSelectedDate((d) => shiftDateISO(d, 1));
                  }}
                  title="Hari berikutnya"
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={async () => {
                  const today = getTodayISO();
                  if (selectedDate === today) return;
                  if (!(await confirmDiscardIfDirty())) return;
                  setSelectedDate(today);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {L('Hari Ini', 'Today')}
              </button>

              <span className="text-xs font-semibold text-slate-500">
                {formatDateLang(selectedDate, lang)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-52 sm:flex-initial">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={dailySearch}
                  onChange={(e) => setDailySearch(e.target.value)}
                  placeholder={L('Cari nama / NIK...', 'Search name / ID...')}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-8 text-xs outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>

              {canEditActive && (dailyData?.rows?.length || 0) > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleMarkAllPresent}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    {L('Semua Hadir (✓)', 'All Present (✓)')}
                  </button>

                  <button
                    type="button"
                    disabled={savingDaily}
                    onClick={handleSaveDaily}
                    title={dirty ? L('Ada perubahan belum disimpan', 'Unsaved changes') : undefined}
                    className="relative inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#2F5BE0] px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
                  >
                    {dirty && !savingDaily && (
                      <span className="absolute -top-1 -right-1 flex h-3 w-3">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                        <span className="relative inline-flex h-3 w-3 rounded-full bg-rose-500 ring-2 ring-white" />
                      </span>
                    )}
                    <Save className="h-3.5 w-3.5" />
                    {savingDaily
                      ? L('Menyimpan...', 'Saving...')
                      : L('Simpan Absensi', 'Save Attendance')}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Sunday Workday / Overtime Banner (Admin scheduled Sunday as active workday) */}
          {dailyData?.workday_override && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-xs text-emerald-800">
              <span className="flex flex-wrap items-center gap-2 font-semibold">
                <CalendarDays className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  {L('Jadwal Masuk / Lembur:', 'Scheduled Overtime / Workday:')}{' '}
                  {dailyData.workday_override.name}
                </span>
                <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  {L('Hari Kerja Aktif', 'Active Workday')}
                </span>
              </span>
              <span className="text-[11px] text-emerald-700">
                {L(
                  'Silakan isi absensi operator yang hadir hari ini.',
                  'Record attendance for operators working today.'
                )}
              </span>
            </div>
          )}

          {/* Holiday / Sunday Info Banner (non-blocking — overtime can still be recorded) */}
          {!dailyData?.workday_override && (dailyData?.holiday || dailyData?.is_sunday) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-2.5 text-xs text-rose-800">
              <span className="flex flex-wrap items-center gap-2 font-semibold">
                <CalendarDays className="h-4 w-4 shrink-0 text-rose-600" />
                <span>
                  {dailyData?.holiday
                    ? `${L('Tanggal Merah:', 'Holiday:')} ${dailyData.holiday.name}`
                    : L('Hari Minggu (Libur)', 'Sunday (Day Off)')}
                </span>
                {dailyData?.holiday && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                      dailyData.holiday.type === 'company'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {dailyData.holiday.type === 'company'
                      ? L('Libur Pabrik / Cuti', 'Company Holiday')
                      : L('Libur Nasional', 'National Holiday')}
                  </span>
                )}
              </span>
              <span className="text-[11px] text-rose-600">
                {L(
                  'Biarkan kosong jika libur, atau tetap isi jika lembur.',
                  'Leave empty if off, or fill normally for overtime.'
                )}
              </span>
            </div>
          )}

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-semibold text-slate-500">
                {L('Total Operator', 'Total Operators')}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">{liveStats.total}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Section {activeSection?.name || '-'}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-semibold text-emerald-700">
                {L('Hadir (✓)', 'Present (✓)')}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-600">{liveStats.hadir}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {liveStats.total > 0
                  ? `${Math.round((liveStats.hadir / liveStats.total) * 100)}% ${L('kehadiran', 'attendance')}`
                  : `0% ${L('kehadiran', 'attendance')}`}
              </p>
            </div>
            <div className="rounded-2xl border border-rose-200/80 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-semibold text-rose-700">
                {L('Tidak Hadir', 'Absent')}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-rose-600">{liveStats.absent}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                S:{liveStats.byCode.S} • CT:{liveStats.byCode.CT} • P:{liveStats.byCode.P} • A:{liveStats.byCode.A}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200/80 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-semibold text-amber-700">
                {L('Belum Diabsen', 'Not Recorded')}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-amber-600">{liveStats.unrecorded}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {dirty
                  ? L('Ada perubahan belum disimpan', 'Unsaved changes')
                  : L('Tersinkron ke database', 'Synced to database')}
              </p>
            </div>
          </div>

          {/* Daily Operator Checklist Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Daftar Absensi Operator — {activeSection?.name || ''}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Leader: <strong>{dailyData?.leader_name || '-'}</strong> • Tanggal:{' '}
                  <strong>{formatDateID(selectedDate)}</strong>
                </p>
              </div>
              {canEditActive && (dailyData?.rows?.length || 0) === 0 && (
                <button
                  type="button"
                  onClick={() => setSubTab('operators')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5BE0] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Tambah Daftar Operator
                </button>
              )}
            </div>

            {loadingDaily ? (
              <p className="px-5 py-10 text-center text-xs text-slate-400">
                Memuat daftar absensi operator...
              </p>
            ) : !dailyData?.rows?.length ? (
              <div className="px-5 py-10 text-center">
                <Users className="mx-auto h-9 w-9 text-slate-300" />
                <p className="mt-2 text-xs font-semibold text-slate-600">
                  Belum ada operator di {activeSection?.name}.
                </p>
                {canEditActive && (
                  <p className="mt-1 text-[11px] text-slate-400">
                    Tambahkan melalui tab Daftar Operator.
                  </p>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
                    <tr>
                      <th className="w-12 px-4 py-3 text-center">No</th>
                      <th className="min-w-[180px] px-4 py-3">Nama Operator &amp; NIK</th>
                      <th className="px-4 py-3">Status Kehadiran</th>
                      <th className="w-52 px-4 py-3">Catatan (Opsional)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDailyRows.map((row) => {
                      const draft = draftEntries[row.operator_id] || { status: '', notes: '' };
                      return (
                        <tr key={row.operator_id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 text-center font-semibold text-slate-500">
                            {row.no}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-800">{row.name}</span>
                              {row.special_role && (
                                <span
                                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${specialRoleBadgeCls(row.special_role)}`}
                                >
                                  {row.special_role}
                                </span>
                              )}
                            </div>
                            {row.nik && (
                              <div className="font-mono text-[11px] text-slate-400">
                                NIK: {row.nik}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex flex-wrap gap-1.5">
                              {STATUS_OPTIONS.map((opt) => {
                                const isSelected = draft.status === opt.code;
                                return (
                                  <button
                                    key={opt.code}
                                    type="button"
                                    onClick={() => handleStatusToggle(row.operator_id, opt.code)}
                                    title={
                                      !user
                                        ? 'Login terlebih dahulu sebagai Leader Section untuk mengisi absensi'
                                        : opt.desc
                                    }
                                    className={`inline-flex h-8 min-w-[38px] items-center justify-center rounded-lg border px-2.5 text-[11px] font-bold transition ${
                                      isSelected
                                        ? opt.activeCls
                                        : canEditActive
                                          ? 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-slate-50'
                                          : 'cursor-not-allowed border-slate-200 bg-white text-slate-400 opacity-75 hover:border-amber-300'
                                    }`}
                                  >
                                    {opt.code === 'H' ? (
                                      <span className="inline-flex items-center gap-1">
                                        <Check className="h-3.5 w-3.5" />
                                        Hadir
                                      </span>
                                    ) : (
                                      opt.short
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <input
                              type="text"
                              disabled={!canEditActive}
                              value={draft.notes}
                              onChange={(e) => handleNoteChange(row.operator_id, e.target.value)}
                              placeholder={canEditActive ? 'Keterangan...' : '-'}
                              className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 text-xs outline-none focus:border-blue-500 focus:bg-white disabled:border-transparent disabled:bg-transparent"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Official Legend Footer */}
            <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <p className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                Keterangan Kode Absensi:
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
                {STATUS_OPTIONS.map((opt) => (
                  <span key={opt.code} className="inline-flex items-center gap-1">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${opt.badgeCls}`}>
                      {opt.short}
                    </span>
                    <span>{opt.label}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: GRAFIK ABSENSI ==================== */}
      {subTab === 'chart' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftMonthISO(m, -1))}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[130px] px-2 text-center text-xs font-bold text-slate-800">
                  {formatMonthLabel(selectedMonth)}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftMonthISO(m, 1))}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {!isAttendanceLeader && (
                <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-0.5">
                  {[
                    { key: 'all', label: 'Semua Tim' },
                    { key: 'direct', label: 'Direct Staff' },
                    { key: 'indirect', label: 'Indirect Staff' },
                  ].map((sc) => (
                    <button
                      key={sc.key}
                      type="button"
                      onClick={() => setChartScope(sc.key)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                        chartScope === sc.key
                          ? 'bg-[#2F5BE0] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="inline-flex self-start rounded-xl bg-slate-100 p-0.5 lg:self-auto">
              {[
                { key: 'count', label: 'Jumlah (Org)' },
                { key: 'percent', label: 'Persentase (%)' },
              ].map((u) => (
                <button
                  key={u.key}
                  type="button"
                  onClick={() => setChartUnit(u.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    chartUnit === u.key
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4 KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-semibold text-slate-500">Total Manpower Aktif</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {analyticsData?.kpi?.total_mp ?? 0}{' '}
                <span className="text-xs font-semibold text-slate-400">Org</span>
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {analyticsData?.kpi?.recorded_days ?? 0} hari tercatat bulan ini
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-semibold text-emerald-700">Rata-rata Present / Total MP</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-600">
                {analyticsData?.kpi?.avg_present_pct ?? 0}%
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Rata-rata {analyticsData?.kpi?.avg_present ?? 0} org hadir / hari
              </p>
            </div>

            <div className="rounded-2xl border border-rose-200/80 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-semibold text-rose-700">Rata-rata Total Absensi</p>
              <p className="mt-1 text-2xl font-extrabold text-rose-600">
                {analyticsData?.kpi?.avg_total_absent ?? 0}{' '}
                <span className="text-xs font-semibold text-rose-400">Org/hr</span>
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {analyticsData?.kpi?.avg_total_absent_pct ?? 0}% dari Total MP (semua kode)
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200/80 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-semibold text-amber-700">Absen − (H2 + SL)</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-600">
                {analyticsData?.kpi?.avg_controlled_absent ?? 0}{' '}
                <span className="text-xs font-semibold text-amber-400">Org/hr</span>
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {analyticsData?.kpi?.avg_controlled_absent_pct ?? 0}% (tanpa Melahirkan &amp; Sakit Lama)
              </p>
            </div>
          </div>

          {/* Main 3-Curve Line Chart */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {L('Grafik Absensi', 'Attendance Chart')} —{' '}
                {chartScope === 'section'
                  ? activeSection?.name || ''
                  : chartScope === 'direct'
                    ? 'Direct Staff'
                    : chartScope === 'indirect'
                      ? 'Indirect Staff'
                      : L('Semua Tim', 'All Teams')}{' '}
                ({formatMonthLang(selectedMonth, lang)})
              </h3>
            </div>

            <AttendanceChartCard
              analytics={analyticsData}
              loading={loadingAnalytics}
              unitMode={chartUnit}
              heightClass="h-72 sm:h-80"
            />
          </div>

          {/* Breakdown of Absence Causes for the Month */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900">
              {L('Rincian Tidak Hadir', 'Absence Breakdown')} —{' '}
              {chartScope === 'section'
                ? activeSection?.name || ''
                : chartScope === 'direct'
                  ? 'Direct Staff'
                  : chartScope === 'indirect'
                    ? 'Indirect Staff'
                    : L('Semua Tim', 'All Teams')}{' '}
              ({formatMonthLang(selectedMonth, lang)})
            </h3>
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
              {STATUS_OPTIONS.filter((s) => s.code !== 'H').map((opt) => {
                const val = Number(analyticsData?.kpi?.totals_by_code?.[opt.code] || 0);
                const isLongTerm = opt.code === 'H2' || opt.code === 'SL';
                return (
                  <div
                    key={opt.code}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${opt.badgeCls}`}>
                        {opt.code}
                      </span>
                      {isLongTerm && (
                        <span className="text-[9px] font-semibold text-slate-400">Jangka Pjg</span>
                      )}
                    </div>
                    <p className="mt-2 text-xl font-extrabold text-slate-900">{val}</p>
                    <p className="truncate text-[10px] font-medium text-slate-500">{opt.label}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: MASTER DAFTAR OPERATOR ==================== */}
      {subTab === 'operators' && (
        <div className="space-y-4">
          {canEditActive && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <UserPlus className="h-4 w-4 text-blue-600" />
                    Tambah Operator — {activeSection?.name || ''}
                  </h3>
                </div>

                <label
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 ${
                    busyOp ? 'pointer-events-none opacity-60' : ''
                  }`}
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>{busyOp ? L('Mengunggah...', 'Uploading...') : 'Upload Excel'}</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.ods,.csv"
                    disabled={busyOp}
                    onChange={handleBulkExcelUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <form onSubmit={handleAddOperator} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className={hasSpecialRoles ? 'sm:col-span-4' : 'sm:col-span-6'}>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    {L('Nama Operator', 'Operator Name')}
                  </label>
                  <input
                    type="text"
                    required
                    value={newOpName}
                    onChange={(e) => setNewOpName(e.target.value)}
                    placeholder={L('Masukkan nama operator...', 'Enter operator name...')}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-xs font-semibold outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>
                <div className={hasSpecialRoles ? 'sm:col-span-3' : 'sm:col-span-4'}>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    NIK
                  </label>
                  <input
                    type="text"
                    value={newOpNik}
                    onChange={(e) => setNewOpNik(e.target.value)}
                    placeholder={L('Masukkan NIK...', 'Enter employee ID...')}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>
                {hasSpecialRoles && (
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      {L('Tugas Khusus', 'Special Role')}
                    </label>
                    <select
                      value={newOpRole}
                      onChange={(e) => setNewOpRole(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
                    >
                      <option value="">{L('— Tidak ada —', '— None —')}</option>
                      {activeSpecialRoles.map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="flex items-end sm:col-span-2">
                  <button
                    type="submit"
                    disabled={busyOp}
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#2F5BE0] px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    {L('Tambah', 'Add')}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Operator List */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">
                {L('Daftar Operator', 'Operator List')} — {activeSection?.name || ''} ({filteredOperators.length}{' '}
                {L('orang', 'pax')})
              </h3>
              <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                {canEditActive && filteredOperators.length > 0 && (
                  selectMode ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyOp || selectedOpIds.length === 0}
                        onClick={handleBulkDeleteOps}
                        className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-45"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {L('Hapus Terpilih', 'Delete Selected')} ({selectedOpIds.length})
                      </button>
                      <button
                        type="button"
                        disabled={busyOp}
                        onClick={() => {
                          setSelectMode(false);
                          setSelectedOpIds([]);
                        }}
                        className="h-8 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                      >
                        {L('Batal', 'Cancel')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectMode(true);
                        setSelectedOpIds([]);
                        setEditingOpId(null);
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/80 px-3 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                    >
                      <ListChecks className="h-3.5 w-3.5" />
                      {L('Pilih Hapus', 'Select to Delete')}
                    </button>
                  )
                )}
                <div className="relative flex-1 sm:w-52 sm:flex-initial">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={opSearch}
                    onChange={(e) => setOpSearch(e.target.value)}
                    placeholder={L('Cari nama / NIK...', 'Search name / ID...')}
                    className="h-8 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-8 text-xs outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>
              </div>
            </div>

            {loadingOps ? (
              <p className="px-5 py-8 text-center text-xs text-slate-400">
                Memuat daftar operator...
              </p>
            ) : filteredOperators.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-slate-400">
                Belum ada operator terdaftar pada section {activeSection?.name}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
                    <tr>
                      {canEditActive && selectMode && (
                        <th className="w-10 px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={allFilteredOpsSelected}
                            onChange={toggleSelectAllFilteredOps}
                            aria-label="Pilih semua operator"
                            title="Pilih semua operator"
                            className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-rose-600"
                          />
                        </th>
                      )}
                      <th className="w-14 px-4 py-2.5 text-center">No</th>
                      <th className="px-4 py-2.5">Nama Operator</th>
                      <th className="w-40 px-4 py-2.5">NIK</th>
                      {hasSpecialRoles && (
                        <th className="w-44 px-4 py-2.5">{L('Tugas Khusus', 'Special Role')}</th>
                      )}
                      {canEditActive && !selectMode && (
                        <th className="w-36 px-4 py-2.5 text-center">Aksi</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOperators.map((op, idx) => {
                      const isEditing = editingOpId === op.id;
                      const isSelected = selectMode && selectedOpIds.includes(op.id);
                      return (
                        <tr
                          key={op.id}
                          onClick={selectMode ? () => toggleSelectOp(op.id) : undefined}
                          className={
                            selectMode
                              ? isSelected
                                ? 'cursor-pointer bg-rose-50/60 hover:bg-rose-50'
                                : 'cursor-pointer hover:bg-slate-50/70'
                              : 'hover:bg-slate-50/70'
                          }
                        >
                          {canEditActive && selectMode && (
                            <td
                              className="px-3 py-2.5 text-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectOp(op.id)}
                                aria-label={`Pilih ${op.name}`}
                                className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-rose-600"
                              />
                            </td>
                          )}
                          <td className="px-4 py-2.5 text-center font-semibold text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-2.5 font-bold text-slate-800">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editOpName}
                                onChange={(e) => setEditOpName(e.target.value)}
                                className="h-8 w-full rounded-lg border border-blue-400 bg-white px-2.5 text-xs font-semibold outline-none"
                              />
                            ) : (
                              op.name
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-600">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editOpNik}
                                onChange={(e) => setEditOpNik(e.target.value)}
                                placeholder="NIK..."
                                className="h-8 w-full rounded-lg border border-blue-400 bg-white px-2.5 text-xs outline-none"
                              />
                            ) : (
                              op.nik || '-'
                            )}
                          </td>
                          {hasSpecialRoles && (
                            <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                              {isEditing ? (
                                <select
                                  value={editOpRole}
                                  onChange={(e) => setEditOpRole(e.target.value)}
                                  className="h-8 w-full rounded-lg border border-blue-400 bg-white px-2 text-xs font-semibold text-slate-700 outline-none"
                                >
                                  <option value="">{L('— Tidak ada —', '— None —')}</option>
                                  {activeSpecialRoles.map((role) => (
                                    <option key={role} value={role}>
                                      {role}
                                    </option>
                                  ))}
                                </select>
                              ) : canEditActive && !selectMode ? (
                                <select
                                  value={op.special_role || ''}
                                  onChange={(e) => handleQuickRoleChange(op, e.target.value)}
                                  aria-label={`Tugas khusus ${op.name}`}
                                  className={`h-8 w-full cursor-pointer rounded-lg border px-2 text-[11px] font-semibold outline-none transition focus:border-blue-500 ${
                                    op.special_role
                                      ? specialRoleBadgeCls(op.special_role)
                                      : 'border-slate-200 bg-slate-50/70 text-slate-400 hover:border-slate-300 hover:text-slate-600'
                                  }`}
                                >
                                  <option value="">{L('— Tidak ada —', '— None —')}</option>
                                  {activeSpecialRoles.map((role) => (
                                    <option key={role} value={role}>
                                      {role}
                                    </option>
                                  ))}
                                </select>
                              ) : op.special_role ? (
                                <span
                                  className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${specialRoleBadgeCls(op.special_role)}`}
                                >
                                  {op.special_role}
                                </span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                          )}
                          {canEditActive && !selectMode && (
                            <td className="px-4 py-2.5 text-center">
                              {isEditing ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busyOp}
                                    onClick={() => handleSaveEditOp(op.id)}
                                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                  >
                                    Simpan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingOpId(null)}
                                    className="rounded-lg bg-slate-100 p-1 text-slate-500 hover:bg-slate-200"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingOpId(op.id);
                                      setEditOpName(op.name);
                                      setEditOpNik(op.nik || '');
                                      setEditOpRole(op.special_role || '');
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700 hover:bg-blue-100"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteOp(op)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
