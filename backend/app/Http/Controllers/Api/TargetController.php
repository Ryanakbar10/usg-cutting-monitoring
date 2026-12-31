<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DailyTarget;
use App\Models\ProductionLog;
use App\Models\Section;
use App\Models\Shift;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TargetController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $date = $request->query('date', Carbon::today()->toDateString());

        $sections = Section::where('is_active', true)->orderBy('sort_order')->get();
        $targets = DailyTarget::where('production_date', $date)
            ->get()
            ->groupBy('section_id')
            ->map(fn ($group) => (float) $group->sum('target_qty'));

        $result = $sections->map(fn ($section) => [
            'section_id' => $section->id,
            'code' => $section->code,
            'name' => $section->name,
            'unit' => $section->unit,
            'color' => $section->color,
            'target_qty' => (float) ($targets->get($section->id) ?? 0),
        ]);

        return response()->json([
            'production_date' => $date,
            'targets' => $result,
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

        $sections = Section::where('is_active', true)->orderBy('sort_order')->get();
        $sectionsById = $sections->keyBy('id');

        $targets = DailyTarget::whereBetween('production_date', [$start->toDateString(), $end->toDateString()])
            ->get();

        $targetMatrix = [];
        foreach ($targets as $t) {
            $d = Carbon::parse($t->production_date)->toDateString();
            $sec = $sectionsById->get($t->section_id);
            if (! $sec) {
                continue;
            }
            $targetMatrix[$d][$sec->code] = ($targetMatrix[$d][$sec->code] ?? 0) + (float) $t->target_qty;
        }

        $actualRows = ProductionLog::whereBetween('production_date', [$start->toDateString(), $end->toDateString()])
            ->select('production_date', 'section_id', DB::raw('SUM(qty_actual) as total_actual'))
            ->groupBy('production_date', 'section_id')
            ->get();

        $actualMatrix = [];
        foreach ($actualRows as $row) {
            $d = Carbon::parse($row->production_date)->toDateString();
            $sec = $sectionsById->get($row->section_id);
            if (! $sec) {
                continue;
            }
            $actualMatrix[$d][$sec->code] = round((float) $row->total_actual, 2);
        }

        $dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
        $days = [];
        $totalsBySection = [];
        foreach ($sections as $sec) {
            $totalsBySection[$sec->code] = [
                'code' => $sec->code,
                'name' => $sec->name,
                'unit' => $sec->unit,
                'target_total' => 0.0,
                'actual_total' => 0.0,
                'filled_days' => 0,
            ];
        }

        $filledDaysCount = 0;
        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $dateStr = $cursor->toDateString();
            $dayTargets = [];
            $dayActuals = [];
            $hasAnyTarget = false;
            $hasAnyActual = false;

            foreach ($sections as $sec) {
                $tVal = (float) ($targetMatrix[$dateStr][$sec->code] ?? 0);
                $aVal = (float) ($actualMatrix[$dateStr][$sec->code] ?? 0);
                $dayTargets[$sec->code] = $tVal;
                $dayActuals[$sec->code] = $aVal;

                if ($tVal > 0) {
                    $hasAnyTarget = true;
                    $totalsBySection[$sec->code]['target_total'] += $tVal;
                    $totalsBySection[$sec->code]['filled_days'] += 1;
                }
                if ($aVal > 0) {
                    $hasAnyActual = true;
                    $totalsBySection[$sec->code]['actual_total'] += $aVal;
                }
            }

            if ($hasAnyTarget) {
                $filledDaysCount++;
            }

            $days[] = [
                'date' => $dateStr,
                'day' => $cursor->day,
                'day_name' => $dayNames[$cursor->dayOfWeek],
                'is_sunday' => $cursor->dayOfWeek === Carbon::SUNDAY,
                'has_any_target' => $hasAnyTarget,
                'has_any_actual' => $hasAnyActual,
                'targets' => $dayTargets,
                'actuals' => $dayActuals,
            ];

            $cursor->addDay();
        }

        return response()->json([
            'month' => $start->format('Y-m'),
            'days_in_month' => $start->daysInMonth,
            'filled_days_count' => $filledDaysCount,
            'days' => $days,
            'totals' => $totalsBySection,
        ]);
    }

    public function upsert(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user->canManagePlanning()) {
            return response()->json([
                'message' => 'Hanya Petugas WIP & Plan Cut (PPIC) yang dapat mengubah target produksi.',
            ], 403);
        }

        $validated = $request->validate([
            'production_date' => ['required', 'date'],
            'shift_id' => ['nullable', 'exists:shifts,id'],
            'targets' => ['required', 'array', 'min:1'],
            'targets.*.section_id' => ['required', 'exists:sections,id'],
            'targets.*.target_qty' => ['required', 'numeric', 'min:0'],
        ]);

        $defaultShiftId = (int) ($validated['shift_id'] ?? Shift::orderBy('id')->value('id') ?? 1);
        $now = now();

        $rows = [];
        foreach ($validated['targets'] as $item) {
            $rows[] = [
                'production_date' => $validated['production_date'],
                'shift_id' => $defaultShiftId,
                'section_id' => (int) $item['section_id'],
                'target_qty' => (float) $item['target_qty'],
                'updated_by' => $user->id,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($rows !== []) {
            DailyTarget::upsert(
                $rows,
                ['production_date', 'shift_id', 'section_id'],
                ['target_qty', 'updated_by', 'updated_at']
            );
        }

        return response()->json([
            'message' => 'Target produksi harian berhasil diperbarui.',
        ]);
    }

    public function bulkUpsert(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user->canManagePlanning()) {
            return response()->json([
                'message' => 'Hanya Petugas WIP & Plan Cut (PPIC) yang dapat mengunggah target produksi.',
            ], 403);
        }

        $validated = $request->validate([
            'shift_id' => ['nullable', 'exists:shifts,id'],
            'entries' => ['required', 'array', 'min:1'],
            'entries.*.production_date' => ['required', 'date'],
            'entries.*.section_code' => ['required', 'string'],
            'entries.*.target_qty' => ['required', 'numeric', 'min:0'],
        ]);

        $defaultShiftId = (int) ($validated['shift_id'] ?? Shift::orderBy('id')->value('id') ?? 1);
        $sectionsByCode = Section::where('is_active', true)->get()->keyBy('code');
        $now = now();
        $deduped = [];
        $dates = [];

        foreach ($validated['entries'] as $entry) {
            $section = $sectionsByCode->get($entry['section_code']);
            if (! $section) {
                continue;
            }

            $key = $entry['production_date'].'|'.$section->id;
            $deduped[$key] = [
                'production_date' => $entry['production_date'],
                'shift_id' => $defaultShiftId,
                'section_id' => $section->id,
                'target_qty' => (float) $entry['target_qty'],
                'updated_by' => $user->id,
                'created_at' => $now,
                'updated_at' => $now,
            ];
            $dates[$entry['production_date']] = true;
        }

        $rows = array_values($deduped);
        foreach (array_chunk($rows, 200) as $chunk) {
            DailyTarget::upsert(
                $chunk,
                ['production_date', 'shift_id', 'section_id'],
                ['target_qty', 'updated_by', 'updated_at']
            );
        }

        $saved = count($rows);
        $dayCount = count($dates);

        return response()->json([
            'message' => "Berhasil menyimpan {$saved} target produksi untuk {$dayCount} hari kerja dari file WIP.",
            'saved_count' => $saved,
            'days_count' => $dayCount,
        ]);
    }
}
