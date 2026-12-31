<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Holiday;
use App\Models\Operator;
use App\Models\OperatorAttendance;
use App\Models\Section;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class AttendanceController extends Controller
{
    public const STATUS_META = [
        'H' => 'Hadir',
        'S' => 'Sakit',
        'CT' => 'Cuti',
        'P' => 'Permition / Izin',
        'DR' => 'Sakit Surat Klinik/RS',
        'H2' => 'Melahirkan',
        'A' => 'Tanpa Keterangan (Alfa)',
        'SL' => 'Sakit Lama',
    ];

    public function operators(Request $request): JsonResponse
    {
        $query = Operator::with('section:id,code,name,color')
            ->orderBy('section_id')
            ->orderBy('sort_order')
            ->orderBy('id');

        if ($request->filled('section_id')) {
            $query->where('section_id', (int) $request->query('section_id'));
        }

        if (! $request->boolean('include_inactive')) {
            $query->where('is_active', true);
        }

        return response()->json([
            'operators' => $query->get(),
        ]);
    }

    public function storeOperator(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'section_id' => ['required', 'exists:sections,id'],
            'name' => ['required', 'string', 'max:120'],
            'nik' => ['nullable', 'string', 'max:50'],
            'special_role' => ['nullable', 'string', 'max:60'],
        ]);

        $sectionId = (int) $validated['section_id'];
        if (! $request->user()->canManageAttendance($sectionId)) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses mengelola operator pada section ini.',
            ], 403);
        }

        $nextOrder = (int) Operator::where('section_id', $sectionId)->max('sort_order') + 1;

        $operator = Operator::create([
            'section_id' => $sectionId,
            'name' => strtoupper(trim($validated['name'])),
            'nik' => ! empty($validated['nik']) ? trim($validated['nik']) : null,
            'special_role' => ! empty($validated['special_role']) ? trim($validated['special_role']) : null,
            'is_active' => true,
            'sort_order' => $nextOrder,
            'created_by' => $request->user()->id,
        ]);

        return response()->json([
            'message' => "Operator {$operator->name} berhasil ditambahkan.",
            'data' => $operator->load('section:id,code,name,color'),
        ], 201);
    }

    public function bulkStoreOperators(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'section_id' => ['required', 'exists:sections,id'],
            'operators' => ['required', 'array', 'min:1'],
            'operators.*.name' => ['required', 'string', 'max:120'],
            'operators.*.nik' => ['nullable', 'string', 'max:50'],
            'operators.*.special_role' => ['nullable', 'string', 'max:60'],
        ]);

        $sectionId = (int) $validated['section_id'];
        if (! $request->user()->canManageAttendance($sectionId)) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses menambah operator pada section ini.',
            ], 403);
        }

        $existingNames = Operator::where('section_id', $sectionId)
            ->pluck('name')
            ->map(fn ($n) => strtoupper(trim((string) $n)))
            ->flip();

        $nextOrder = (int) Operator::where('section_id', $sectionId)->max('sort_order');
        $now = now();
        $userId = $request->user()->id;
        $toInsert = [];

        foreach ($validated['operators'] as $item) {
            $cleanName = strtoupper(trim((string) $item['name']));
            if ($cleanName === '' || $existingNames->has($cleanName)) {
                continue;
            }
            $existingNames->put($cleanName, true);
            $nextOrder++;
            $toInsert[] = [
                'section_id' => $sectionId,
                'name' => $cleanName,
                'nik' => isset($item['nik']) && trim((string) $item['nik']) !== '' ? trim((string) $item['nik']) : null,
                'special_role' => isset($item['special_role']) && trim((string) $item['special_role']) !== '' ? trim((string) $item['special_role']) : null,
                'is_active' => true,
                'sort_order' => $nextOrder,
                'created_by' => $userId,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($toInsert !== []) {
            foreach (array_chunk($toInsert, 100) as $chunk) {
                Operator::insert($chunk);
            }
        }

        $addedCount = count($toInsert);

        return response()->json([
            'message' => $addedCount > 0
                ? "Berhasil menambahkan {$addedCount} operator baru."
                : 'Semua nama operator sudah terdaftar pada section ini.',
            'added_count' => $addedCount,
        ], 201);
    }

    public function updateOperator(Request $request, Operator $operator): JsonResponse
    {
        if (! $request->user()->canManageAttendance((int) $operator->section_id)) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses mengubah operator pada section ini.',
            ], 403);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'nik' => ['nullable', 'string', 'max:50'],
            'special_role' => ['nullable', 'string', 'max:60'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (isset($validated['name'])) {
            $validated['name'] = strtoupper(trim($validated['name']));
        }
        if (array_key_exists('nik', $validated)) {
            $validated['nik'] = $validated['nik'] ? trim($validated['nik']) : null;
        }
        if (array_key_exists('special_role', $validated)) {
            $validated['special_role'] = $validated['special_role'] ? trim($validated['special_role']) : null;
        }

        $operator->update($validated);

        return response()->json([
            'message' => "Data operator {$operator->name} berhasil diperbarui.",
            'data' => $operator->fresh('section:id,code,name,color'),
        ]);
    }

    public function destroyOperator(Request $request, Operator $operator): JsonResponse
    {
        if (! $request->user()->canManageAttendance((int) $operator->section_id)) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses menghapus operator pada section ini.',
            ], 403);
        }

        $name = $operator->name;
        $operator->delete();

        return response()->json([
            'message' => "Operator {$name} berhasil dihapus.",
        ]);
    }

    public function bulkDestroyOperators(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'operator_ids' => ['required', 'array', 'min:1'],
            'operator_ids.*' => ['required', 'integer'],
        ]);

        $operators = Operator::whereIn('id', $validated['operator_ids'])->get();
        if ($operators->isEmpty()) {
            return response()->json(['message' => 'Tidak ada operator yang dipilih untuk dihapus.'], 422);
        }

        $user = $request->user();
        foreach ($operators as $op) {
            if (! $user->canManageAttendance((int) $op->section_id)) {
                return response()->json([
                    'message' => 'Anda tidak memiliki akses menghapus salah satu operator yang dipilih.',
                ], 403);
            }
        }

        $ids = $operators->pluck('id')->all();
        $deletedCount = Operator::whereIn('id', $ids)->delete();

        return response()->json([
            'message' => "Berhasil menghapus {$deletedCount} operator terpilih.",
            'deleted_count' => $deletedCount,
        ]);
    }

    public function daily(Request $request): JsonResponse
    {
        $date = $request->query('date', Carbon::today()->toDateString());
        $sectionId = $request->filled('section_id') ? (int) $request->query('section_id') : null;

        if (! $sectionId) {
            $sectionId = (int) Section::where('code', 'spreading')->value('id');
        }

        $section = Section::find($sectionId);
        if (! $section) {
            return response()->json(['message' => 'Section tidak ditemukan.'], 404);
        }

        $leader = User::where('role', 'attendance_leader')
            ->where('section_id', $section->id)
            ->first(['id', 'name', 'employee_code']);

        $operators = Operator::where('section_id', $section->id)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $recordsByOp = OperatorAttendance::with('recorder:id,name')
            ->where('section_id', $section->id)
            ->where('attendance_date', $date)
            ->get()
            ->keyBy('operator_id');

        $counts = array_fill_keys(OperatorAttendance::STATUS_CODES, 0);
        $recordedCount = 0;

        $rows = $operators->values()->map(function (Operator $op, int $idx) use ($recordsByOp, &$counts, &$recordedCount) {
            $rec = $recordsByOp->get($op->id);
            $status = $rec?->status;
            if ($status && array_key_exists($status, $counts)) {
                $counts[$status]++;
                $recordedCount++;
            }

            return [
                'no' => $idx + 1,
                'operator_id' => $op->id,
                'name' => $op->name,
                'nik' => $op->nik ?: '',
                'special_role' => $op->special_role ?: null,
                'status' => $status,
                'notes' => $rec?->notes ?: '',
                'recorded_by' => $rec?->recorder?->name,
                'updated_at' => $rec?->updated_at?->setTimezone('Asia/Jakarta')->toIso8601String(),
            ];
        });

        $totalOps = $operators->count();
        $parsedDate = Carbon::parse($date);
        $isSunday = $parsedDate->dayOfWeek === Carbon::SUNDAY;
        $calEntry = Schema::hasTable('holidays')
            ? Holiday::where('holiday_date', $parsedDate->toDateString())->first(['id', 'holiday_date', 'name', 'type'])
            : null;
        $isWorkdayOverride = $calEntry && $calEntry->type === 'workday';
        $holiday = ($calEntry && ! $isWorkdayOverride) ? $calEntry : null;
        $workdayOverride = $isWorkdayOverride ? $calEntry : null;

        return response()->json([
            'date' => $date,
            'is_sunday' => $isSunday,
            'is_red_day' => ($isSunday && ! $isWorkdayOverride) || $holiday !== null,
            'holiday' => $holiday,
            'workday_override' => $workdayOverride,
            'section' => [
                'id' => $section->id,
                'code' => $section->code,
                'name' => $section->name,
                'color' => $section->color,
            ],
            'leader_name' => $leader?->name ?: "Leader {$section->name}",
            'summary' => [
                'total_operators' => $totalOps,
                'recorded_count' => $recordedCount,
                'unrecorded_count' => max(0, $totalOps - $recordedCount),
                'absent_count' => max(0, $recordedCount - $counts['H']),
                'counts' => $counts,
            ],
            'rows' => $rows,
        ]);
    }

    public function saveDaily(Request $request): JsonResponse
    {
        $validStatuses = implode(',', OperatorAttendance::STATUS_CODES);

        $validated = $request->validate([
            'section_id' => ['required', 'exists:sections,id'],
            'attendance_date' => ['required', 'date'],
            'entries' => ['required', 'array', 'min:1'],
            'entries.*.operator_id' => ['required', 'integer', 'exists:operators,id'],
            'entries.*.status' => ['nullable', "in:{$validStatuses}"],
            'entries.*.notes' => ['nullable', 'string', 'max:255'],
        ]);

        $sectionId = (int) $validated['section_id'];
        if (! $request->user()->canManageAttendance($sectionId)) {
            return response()->json([
                'message' => 'Hanya Leader Absensi section ini atau Admin yang dapat menyimpan absensi.',
            ], 403);
        }

        // Restrict operator_ids strictly to operators belonging to $sectionId
        $validOperatorIds = Operator::where('section_id', $sectionId)
            ->pluck('id')
            ->flip();

        $date = Carbon::parse($validated['attendance_date'])->toDateString();
        $userId = $request->user()->id;
        $now = now();

        $upsertRows = [];
        $clearOperatorIds = [];

        foreach ($validated['entries'] as $entry) {
            $opId = (int) $entry['operator_id'];
            if (! $validOperatorIds->has($opId)) {
                continue;
            }
            $status = isset($entry['status']) ? trim((string) $entry['status']) : '';
            if ($status === '') {
                $clearOperatorIds[] = $opId;
                continue;
            }

            $upsertRows[] = [
                'operator_id' => $opId,
                'section_id' => $sectionId,
                'attendance_date' => $date,
                'status' => $status,
                'notes' => isset($entry['notes']) && trim((string) $entry['notes']) !== '' ? trim((string) $entry['notes']) : null,
                'recorded_by' => $userId,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($clearOperatorIds !== []) {
            OperatorAttendance::where('section_id', $sectionId)
                ->where('attendance_date', $date)
                ->whereIn('operator_id', $clearOperatorIds)
                ->delete();
        }

        if ($upsertRows !== []) {
            foreach (array_chunk($upsertRows, 200) as $chunk) {
                OperatorAttendance::upsert(
                    $chunk,
                    ['operator_id', 'attendance_date'],
                    ['section_id', 'status', 'notes', 'recorded_by', 'updated_at']
                );
            }
        }

        $savedCount = count($upsertRows);

        return response()->json([
            'message' => "Absensi tanggal {$date} berhasil disimpan ({$savedCount} operator tercatat).",
            'saved_count' => $savedCount,
        ]);
    }

    public function monthly(Request $request): JsonResponse
    {
        $monthParam = $request->query('month', Carbon::today()->format('Y-m'));
        try {
            $start = Carbon::createFromFormat('!Y-m', $monthParam)->startOfMonth();
        } catch (\Throwable) {
            $start = Carbon::today()->startOfMonth();
        }
        $end = $start->copy()->endOfMonth();

        $sectionId = $request->filled('section_id') ? (int) $request->query('section_id') : null;
        if (! $sectionId) {
            $sectionId = (int) Section::where('code', 'spreading')->value('id');
        }

        $section = Section::find($sectionId);
        if (! $section) {
            return response()->json(['message' => 'Section tidak ditemukan.'], 404);
        }

        $leader = User::where('role', 'attendance_leader')
            ->where('section_id', $section->id)
            ->first(['id', 'name', 'employee_code']);

        $operators = Operator::where('section_id', $section->id)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $records = OperatorAttendance::where('section_id', $section->id)
            ->whereBetween('attendance_date', [$start->toDateString(), $end->toDateString()])
            ->get();

        $matrix = [];
        $dailyTotals = [];
        for ($d = 1; $d <= $start->daysInMonth; $d++) {
            $dailyTotals[$d] = ['H' => 0, 'absent' => 0];
        }

        foreach ($records as $rec) {
            $dayNum = (int) Carbon::parse($rec->attendance_date)->day;
            $matrix[$rec->operator_id][$dayNum] = $rec->status;
            if ($rec->status === 'H') {
                $dailyTotals[$dayNum]['H']++;
            } else {
                $dailyTotals[$dayNum]['absent']++;
            }
        }

        $monthCalEntries = Schema::hasTable('holidays')
            ? Holiday::whereBetween('holiday_date', [$start->toDateString(), $end->toDateString()])
                ->orderBy('holiday_date')
                ->get(['id', 'holiday_date', 'name', 'type'])
            : collect();
        $calByDate = $monthCalEntries->keyBy(fn ($h) => Carbon::parse($h->holiday_date)->toDateString());
        $monthHolidays = $monthCalEntries->filter(fn ($h) => $h->type !== 'workday')->values();
        $monthWorkdayOverrides = $monthCalEntries->filter(fn ($h) => $h->type === 'workday')->values();

        $dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
        $days = [];
        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $dStr = $cursor->toDateString();
            $cal = $calByDate->get($dStr);
            $isSunday = $cursor->dayOfWeek === Carbon::SUNDAY;
            $isWorkdayOverride = $cal !== null && $cal->type === 'workday';
            $isHoliday = $cal !== null && $cal->type !== 'workday';
            $days[] = [
                'day' => $cursor->day,
                'date' => $dStr,
                'day_name' => $dayNames[$cursor->dayOfWeek],
                'is_sunday' => $isSunday,
                'is_holiday' => $isHoliday,
                'holiday_name' => $isHoliday ? $cal->name : null,
                'holiday_type' => $isHoliday ? $cal->type : null,
                'is_workday_override' => $isWorkdayOverride,
                'workday_note' => $isWorkdayOverride ? $cal->name : null,
                'is_red_day' => ($isSunday && ! $isWorkdayOverride) || $isHoliday,
            ];
            $cursor->addDay();
        }

        $overallTotals = array_fill_keys(OperatorAttendance::STATUS_CODES, 0);

        $rows = $operators->values()->map(function (Operator $op, int $idx) use ($matrix, $start, &$overallTotals) {
            $opTotals = array_fill_keys(OperatorAttendance::STATUS_CODES, 0);
            $dayMap = [];
            for ($d = 1; $d <= $start->daysInMonth; $d++) {
                $code = $matrix[$op->id][$d] ?? null;
                if ($code) {
                    $dayMap[(string) $d] = $code;
                    if (isset($opTotals[$code])) {
                        $opTotals[$code]++;
                        $overallTotals[$code]++;
                    }
                }
            }

            return [
                'no' => $idx + 1,
                'operator_id' => $op->id,
                'name' => $op->name,
                'nik' => $op->nik ?: '',
                'special_role' => $op->special_role ?: null,
                'records' => $dayMap,
                'totals' => $opTotals,
            ];
        });

        return response()->json([
            'month' => $start->format('Y-m'),
            'days_in_month' => $start->daysInMonth,
            'section' => [
                'id' => $section->id,
                'code' => $section->code,
                'name' => $section->name,
                'color' => $section->color,
            ],
            'leader_name' => $leader?->name ?: "Leader {$section->name}",
            'holidays' => $monthHolidays,
            'workday_overrides' => $monthWorkdayOverrides,
            'days' => $days,
            'rows' => $rows,
            'daily_totals' => $dailyTotals,
            'overall_totals' => $overallTotals,
        ]);
    }

    /**
     * Combined Monthly Recap Summary across ALL Attendance teams (Direct Staff + Indirect Staff).
     */
    public function monthlySummary(Request $request): JsonResponse
    {
        $monthParam = $request->query('month', Carbon::today()->format('Y-m'));
        try {
            $start = Carbon::createFromFormat('!Y-m', $monthParam)->startOfMonth();
        } catch (\Throwable) {
            $start = Carbon::today()->startOfMonth();
        }
        $end = $start->copy()->endOfMonth();

        $codeOrder = array_flip(Section::ATTENDANCE_CODES);
        $sections = Section::whereIn('code', Section::ATTENDANCE_CODES)
            ->get()
            ->sortBy(fn (Section $s) => $codeOrder[$s->code] ?? 99)
            ->values();
        $sectionIds = $sections->pluck('id')->all();

        $mpBySection = Operator::whereIn('section_id', $sectionIds)
            ->where('is_active', true)
            ->selectRaw('section_id, COUNT(*) as cnt')
            ->groupBy('section_id')
            ->pluck('cnt', 'section_id');

        $leadersBySection = User::where('role', 'attendance_leader')
            ->whereIn('section_id', $sectionIds)
            ->get(['section_id', 'name'])
            ->keyBy('section_id');

        $records = OperatorAttendance::whereIn('section_id', $sectionIds)
            ->whereBetween('attendance_date', [$start->toDateString(), $end->toDateString()])
            ->get(['section_id', 'attendance_date', 'status']);

        $bySecTotals = [];
        $bySecDays = [];
        $allRecordedDates = [];
        foreach ($records as $rec) {
            $sid = (int) $rec->section_id;
            $dStr = Carbon::parse($rec->attendance_date)->toDateString();
            $st = $rec->status;
            if (! isset($bySecTotals[$sid])) {
                $bySecTotals[$sid] = array_fill_keys(OperatorAttendance::STATUS_CODES, 0);
            }
            if (isset($bySecTotals[$sid][$st])) {
                $bySecTotals[$sid][$st]++;
            }
            $bySecDays[$sid][$dStr] = true;
            $allRecordedDates[$dStr] = true;
        }

        $calEntries = Schema::hasTable('holidays')
            ? Holiday::whereBetween('holiday_date', [$start->toDateString(), $end->toDateString()])
                ->orderBy('holiday_date')
                ->get(['id', 'holiday_date', 'name', 'type'])
            : collect();

        $emptyTotals = fn () => [
            'total_mp' => 0,
            'totals' => array_fill_keys(OperatorAttendance::STATUS_CODES, 0),
            'total_absent' => 0,
            'total_recorded' => 0,
            'attendance_pct' => 0.0,
        ];

        $directSub = $emptyTotals();
        $indirectSub = $emptyTotals();
        $grand = $emptyTotals();

        $teams = $sections->map(function (Section $sec) use (
            $mpBySection,
            $leadersBySection,
            $bySecTotals,
            $bySecDays,
            &$directSub,
            &$indirectSub,
            &$grand
        ) {
            $mp = (int) ($mpBySection[$sec->id] ?? 0);
            $t = $bySecTotals[$sec->id] ?? array_fill_keys(OperatorAttendance::STATUS_CODES, 0);
            $daysRecorded = isset($bySecDays[$sec->id]) ? count($bySecDays[$sec->id]) : 0;
            $totalRecorded = array_sum($t);
            $totalAbsent = max(0, $totalRecorded - $t['H']);
            $pct = $totalRecorded > 0 ? round(($t['H'] / $totalRecorded) * 100, 1) : 0.0;
            $group = in_array($sec->code, Section::INDIRECT_CODES, true) ? 'indirect' : 'direct';

            $targetSub = &$directSub;
            if ($group === 'indirect') {
                $targetSub = &$indirectSub;
            }
            $targetSub['total_mp'] += $mp;
            $targetSub['total_absent'] += $totalAbsent;
            $targetSub['total_recorded'] += $totalRecorded;
            $grand['total_mp'] += $mp;
            $grand['total_absent'] += $totalAbsent;
            $grand['total_recorded'] += $totalRecorded;

            foreach (OperatorAttendance::STATUS_CODES as $code) {
                $targetSub['totals'][$code] += $t[$code];
                $grand['totals'][$code] += $t[$code];
            }

            return [
                'section_id' => $sec->id,
                'code' => $sec->code,
                'name' => $sec->name,
                'color' => $sec->color,
                'staff_group' => $group,
                'leader_name' => $leadersBySection->get($sec->id)?->name ?: "Leader {$sec->name}",
                'total_mp' => $mp,
                'recorded_days' => $daysRecorded,
                'totals' => $t,
                'total_absent' => $totalAbsent,
                'total_recorded' => $totalRecorded,
                'attendance_pct' => $pct,
            ];
        })->values();

        $directSub['attendance_pct'] = $directSub['total_recorded'] > 0
            ? round(($directSub['totals']['H'] / $directSub['total_recorded']) * 100, 1)
            : 0.0;
        $indirectSub['attendance_pct'] = $indirectSub['total_recorded'] > 0
            ? round(($indirectSub['totals']['H'] / $indirectSub['total_recorded']) * 100, 1)
            : 0.0;
        $grand['attendance_pct'] = $grand['total_recorded'] > 0
            ? round(($grand['totals']['H'] / $grand['total_recorded']) * 100, 1)
            : 0.0;

        return response()->json([
            'month' => $start->format('Y-m'),
            'days_in_month' => $start->daysInMonth,
            'recorded_days' => count($allRecordedDates),
            'holidays' => $calEntries->filter(fn ($h) => $h->type !== 'workday')->values(),
            'workday_overrides' => $calEntries->filter(fn ($h) => $h->type === 'workday')->values(),
            'teams' => $teams,
            'direct_subtotal' => $directSub,
            'indirect_subtotal' => $indirectSub,
            'grand_total' => $grand,
        ]);
    }

    /**
     * Monthly attendance chart analytics (days 1..31) with the 3 mentor KPI series:
     * 1) Present / Total MP
     * 2) Total Absensi (S + CT + P + DR + H2 + A + SL)
     * 3) Total Absen - (H2 + SL)  [Controlled absenteeism: S + CT + P + DR + A]
     * Plus per-team summary for the selected date (or latest recorded date in month).
     */
    public function analytics(Request $request): JsonResponse
    {
        $dateParam = $request->query('date');
        $monthParam = $request->query(
            'month',
            $dateParam ? Carbon::parse($dateParam)->format('Y-m') : Carbon::today()->format('Y-m')
        );

        try {
            $start = Carbon::createFromFormat('!Y-m', $monthParam)->startOfMonth();
        } catch (\Throwable) {
            $start = Carbon::today()->startOfMonth();
        }
        $end = $start->copy()->endOfMonth();
        $focusDate = $dateParam ? Carbon::parse($dateParam)->toDateString() : Carbon::today()->toDateString();

        $scope = $request->query('scope', 'all'); // 'all' | 'direct' | 'indirect'
        $sectionIdFilter = $request->filled('section_id') ? (int) $request->query('section_id') : null;

        $codeOrder = array_flip(Section::ATTENDANCE_CODES);
        $allAttendanceSections = Section::whereIn('code', Section::ATTENDANCE_CODES)
            ->get()
            ->sortBy(fn (Section $s) => $codeOrder[$s->code] ?? 99)
            ->values();

        $allSectionIds = $allAttendanceSections->pluck('id')->all();

        // Active MP count per attendance section (1 query)
        $mpBySection = Operator::whereIn('section_id', $allSectionIds)
            ->where('is_active', true)
            ->selectRaw('section_id, COUNT(*) as cnt')
            ->groupBy('section_id')
            ->pluck('cnt', 'section_id');

        // Determine scoped section IDs for the 3-curve chart
        if ($sectionIdFilter) {
            $scopedSectionIds = [$sectionIdFilter];
        } elseif ($scope === 'direct') {
            $scopedSectionIds = $allAttendanceSections
                ->reject(fn (Section $s) => in_array($s->code, Section::INDIRECT_CODES, true))
                ->pluck('id')
                ->all();
        } elseif ($scope === 'indirect') {
            $scopedSectionIds = $allAttendanceSections
                ->filter(fn (Section $s) => in_array($s->code, Section::INDIRECT_CODES, true))
                ->pluck('id')
                ->all();
        } else {
            $scopedSectionIds = $allSectionIds;
        }

        $totalMp = 0;
        foreach ($scopedSectionIds as $sid) {
            $totalMp += (int) ($mpBySection[$sid] ?? 0);
        }

        // All attendance records for this month across all 8 attendance teams (1 query)
        $monthRecords = OperatorAttendance::whereIn('section_id', $allSectionIds)
            ->whereBetween('attendance_date', [$start->toDateString(), $end->toDateString()])
            ->get(['section_id', 'attendance_date', 'status']);

        $scopedLookup = array_flip($scopedSectionIds);
        $dayBuckets = [];
        for ($d = 1; $d <= $start->daysInMonth; $d++) {
            $dayBuckets[$d] = array_fill_keys(OperatorAttendance::STATUS_CODES, 0);
        }

        // Also build per-section summary for $focusDate (and monthly fallback)
        $todayBySec = [];
        $monthPresentBySec = [];
        $monthDaysBySec = [];

        foreach ($monthRecords as $rec) {
            $recDate = Carbon::parse($rec->attendance_date)->toDateString();
            $dayNum = (int) Carbon::parse($rec->attendance_date)->day;
            $st = $rec->status;

            if (isset($scopedLookup[$rec->section_id]) && isset($dayBuckets[$dayNum][$st])) {
                $dayBuckets[$dayNum][$st]++;
            }

            if ($recDate === $focusDate) {
                if (! isset($todayBySec[$rec->section_id])) {
                    $todayBySec[$rec->section_id] = array_fill_keys(OperatorAttendance::STATUS_CODES, 0);
                }
                if (isset($todayBySec[$rec->section_id][$st])) {
                    $todayBySec[$rec->section_id][$st]++;
                }
            }

            $monthDaysBySec[$rec->section_id][$recDate] = true;
            if ($st === 'H') {
                $monthPresentBySec[$rec->section_id] = ($monthPresentBySec[$rec->section_id] ?? 0) + 1;
            }
        }

        $dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
        $series = [];
        $recordedDays = 0;
        $sumPresent = 0;
        $sumTotalAbsent = 0;
        $sumControlledAbsent = 0;
        $totalsByCode = array_fill_keys(OperatorAttendance::STATUS_CODES, 0);

        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $d = $cursor->day;
            $b = $dayBuckets[$d];
            $recorded = array_sum($b);
            $hasData = $recorded > 0;

            $present = $b['H'];
            $longTerm = $b['H2'] + $b['SL'];
            $totalAbsent = $b['S'] + $b['CT'] + $b['P'] + $b['DR'] + $b['H2'] + $b['A'] + $b['SL'];
            $controlledAbsent = max(0, $totalAbsent - $longTerm);

            // Denominator: active MP (fallback to recorded if operators were added/removed)
            $denom = $totalMp > 0 ? $totalMp : $recorded;

            $presentPct = ($hasData && $denom > 0) ? round(($present / $denom) * 100, 1) : null;
            $totalAbsentPct = ($hasData && $denom > 0) ? round(($totalAbsent / $denom) * 100, 1) : null;
            $controlledAbsentPct = ($hasData && $denom > 0) ? round(($controlledAbsent / $denom) * 100, 1) : null;

            if ($hasData) {
                $recordedDays++;
                $sumPresent += $present;
                $sumTotalAbsent += $totalAbsent;
                $sumControlledAbsent += $controlledAbsent;
                foreach (OperatorAttendance::STATUS_CODES as $code) {
                    $totalsByCode[$code] += $b[$code];
                }
            }

            $series[] = [
                'day' => $d,
                'label' => (string) $d,
                'date' => $cursor->toDateString(),
                'day_name' => $dayNames[$cursor->dayOfWeek],
                'is_sunday' => $cursor->dayOfWeek === Carbon::SUNDAY,
                'has_data' => $hasData,
                'total_mp' => $totalMp,
                'present' => $hasData ? $present : null,
                'total_absent' => $hasData ? $totalAbsent : null,
                'controlled_absent' => $hasData ? $controlledAbsent : null,
                'present_pct' => $presentPct,
                'total_absent_pct' => $totalAbsentPct,
                'controlled_absent_pct' => $controlledAbsentPct,
                'breakdown' => $b,
            ];

            $cursor->addDay();
        }

        $avgPresent = $recordedDays > 0 ? round($sumPresent / $recordedDays, 1) : 0.0;
        $avgTotalAbsent = $recordedDays > 0 ? round($sumTotalAbsent / $recordedDays, 1) : 0.0;
        $avgControlledAbsent = $recordedDays > 0 ? round($sumControlledAbsent / $recordedDays, 1) : 0.0;

        $avgPresentPct = ($recordedDays > 0 && $totalMp > 0) ? round(($avgPresent / $totalMp) * 100, 1) : 0.0;
        $avgTotalAbsentPct = ($recordedDays > 0 && $totalMp > 0) ? round(($avgTotalAbsent / $totalMp) * 100, 1) : 0.0;
        $avgControlledAbsentPct = ($recordedDays > 0 && $totalMp > 0) ? round(($avgControlledAbsent / $totalMp) * 100, 1) : 0.0;

        $sectionSummary = $allAttendanceSections->map(function (Section $sec) use ($mpBySection, $todayBySec, $monthPresentBySec, $monthDaysBySec) {
            $mp = (int) ($mpBySection[$sec->id] ?? 0);
            $tb = $todayBySec[$sec->id] ?? null;
            $hasToday = $tb !== null && array_sum($tb) > 0;
            $presentToday = $tb ? (int) $tb['H'] : 0;
            $absentToday = $tb ? max(0, array_sum($tb) - $presentToday) : 0;
            $controlledToday = $tb ? max(0, $absentToday - ((int) $tb['H2'] + (int) $tb['SL'])) : 0;
            $pctToday = ($hasToday && $mp > 0) ? round(($presentToday / $mp) * 100, 1) : 0.0;

            $secRecordedDays = isset($monthDaysBySec[$sec->id]) ? count($monthDaysBySec[$sec->id]) : 0;
            $secAvgPct = ($secRecordedDays > 0 && $mp > 0)
                ? round((($monthPresentBySec[$sec->id] ?? 0) / ($secRecordedDays * $mp)) * 100, 1)
                : 0.0;

            return [
                'section_id' => $sec->id,
                'code' => $sec->code,
                'name' => $sec->name,
                'color' => $sec->color,
                'staff_group' => in_array($sec->code, Section::INDIRECT_CODES, true) ? 'indirect' : 'direct',
                'total_mp' => $mp,
                'has_today_data' => $hasToday,
                'present_today' => $presentToday,
                'absent_today' => $absentToday,
                'controlled_absent_today' => $controlledToday,
                'present_pct_today' => $pctToday,
                'monthly_avg_pct' => $secAvgPct,
            ];
        })->values();

        return response()->json([
            'month' => $start->format('Y-m'),
            'date' => $focusDate,
            'scope' => $scope,
            'section_id' => $sectionIdFilter,
            'days_in_month' => $start->daysInMonth,
            'total_mp' => $totalMp,
            'kpi' => [
                'total_mp' => $totalMp,
                'recorded_days' => $recordedDays,
                'avg_present' => $avgPresent,
                'avg_present_pct' => $avgPresentPct,
                'avg_total_absent' => $avgTotalAbsent,
                'avg_total_absent_pct' => $avgTotalAbsentPct,
                'avg_controlled_absent' => $avgControlledAbsent,
                'avg_controlled_absent_pct' => $avgControlledAbsentPct,
                'totals_by_code' => $totalsByCode,
            ],
            'series' => $series,
            'section_summary' => $sectionSummary,
        ]);
    }
}
