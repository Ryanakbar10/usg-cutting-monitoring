<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Operator;
use App\Models\OperatorAttendance;
use App\Models\Section;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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
            'nik' => $validated['nik'] ? trim($validated['nik']) : null,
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
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (isset($validated['name'])) {
            $validated['name'] = strtoupper(trim($validated['name']));
        }
        if (array_key_exists('nik', $validated)) {
            $validated['nik'] = $validated['nik'] ? trim($validated['nik']) : null;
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
                'status' => $status,
                'notes' => $rec?->notes ?: '',
                'recorded_by' => $rec?->recorder?->name,
                'updated_at' => $rec?->updated_at?->setTimezone('Asia/Jakarta')->toIso8601String(),
            ];
        });

        $totalOps = $operators->count();

        return response()->json([
            'date' => $date,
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
            $start = Carbon::createFromFormat('Y-m', $monthParam)->startOfMonth();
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

        $dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
        $days = [];
        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $days[] = [
                'day' => $cursor->day,
                'date' => $cursor->toDateString(),
                'day_name' => $dayNames[$cursor->dayOfWeek],
                'is_sunday' => $cursor->dayOfWeek === Carbon::SUNDAY,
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
            'days' => $days,
            'rows' => $rows,
            'daily_totals' => $dailyTotals,
            'overall_totals' => $overallTotals,
        ]);
    }
}
