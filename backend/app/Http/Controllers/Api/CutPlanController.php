<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CutPlan;
use App\Models\CuttingOrder;
use App\Models\ProductionLog;
use App\Models\Section;
use App\Models\Shift;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CutPlanController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $date = $request->query('date');
        $showAll = filter_var($request->query('show_all', false), FILTER_VALIDATE_BOOLEAN);
        $alloc = $request->query('alloc');
        $shiftId = $request->query('shift_id');
        $includeRunning = filter_var($request->query('include_running', false), FILTER_VALIDATE_BOOLEAN);
        $sectionCode = $request->query('section_code');
        $search = $request->query('search');

        $effectiveDate = $date ?: Carbon::today()->toDateString();

        $query = CutPlan::with(['shift', 'creator:id,name'])
            ->orderByDesc('plan_date')
            ->orderBy('line')
            ->orderBy('style');

        if (! $showAll) {
            if ($includeRunning) {
                $query->where(function ($q) use ($effectiveDate) {
                    $q->where('plan_date', $effectiveDate)
                        ->orWhere(function ($q2) use ($effectiveDate) {
                            $q2->where('plan_date', '<', $effectiveDate)
                                ->whereIn('status', ['planned', 'running']);
                        });
                });
            } elseif ($date) {
                $query->where('plan_date', $date);
            }
        }

        if ($alloc) {
            $query->where('alloc', $alloc);
        }

        if ($sectionCode === 'fuse') {
            $query->where('need_fuse', true);
        } elseif ($sectionCode === 'repinning') {
            $query->where('need_repinning', true);
        }

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('po_number', 'like', "%{$search}%")
                    ->orWhere('style', 'like', "%{$search}%")
                    ->orWhere('buyer', 'like', "%{$search}%")
                    ->orWhere('line', 'like', "%{$search}%");
            });
        }

        $plans = $query->get();

        // When including carry-over unfinished plans, deduplicate by (po_number, style) keeping latest plan_date
        if ($includeRunning && ! $showAll) {
            $seen = [];
            $plans = $plans->filter(function (CutPlan $p) use (&$seen) {
                $key = strtolower(trim((string) $p->po_number)).'|'.strtolower(trim((string) $p->style));
                if (isset($seen[$key])) {
                    return false;
                }
                $seen[$key] = true;
                return true;
            })->values();
        }

        // Compute actual progress per plan (Spreading, Cutting, Loading) up through $effectiveDate
        $sectionIds = Section::whereIn('code', ['spreading', 'cutting', 'loading'])
            ->pluck('id', 'code');

        $poList = $plans->pluck('po_number')->filter()->unique()->values();
        $styleList = $plans->pluck('style')->filter()->unique()->values();
        $planIds = $plans->pluck('id');

        $logs = ProductionLog::whereIn('section_id', $sectionIds->values())
            ->where('production_date', '<=', $effectiveDate)
            ->where(function ($q) use ($planIds, $poList, $styleList) {
                $q->whereIn('cut_plan_id', $planIds);
                if ($poList->isNotEmpty()) {
                    $q->orWhereIn('po_number', $poList);
                }
                if ($styleList->isNotEmpty()) {
                    $q->orWhereIn('style', $styleList);
                }
            })
            ->get(['cut_plan_id', 'po_number', 'style', 'section_id', 'production_date', 'qty_actual']);

        $enriched = $plans->map(function (CutPlan $plan) use ($logs, $sectionIds, $effectiveDate) {
            $planDateStr = Carbon::parse($plan->plan_date)->toDateString();
            $isCarryOver = $planDateStr < $effectiveDate;
            $planStyleNorm = strtolower(trim((string) $plan->style));
            $planPoNorm = strtolower(trim((string) $plan->po_number));

            $matching = $logs->filter(function ($log) use ($plan, $planDateStr, $effectiveDate, $planStyleNorm, $planPoNorm) {
                $logDateStr = Carbon::parse($log->production_date)->toDateString();
                if ($logDateStr < $planDateStr || $logDateStr > $effectiveDate) {
                    return false;
                }
                if ($log->cut_plan_id && (int) $log->cut_plan_id === (int) $plan->id) {
                    return true;
                }
                if ($log->cut_plan_id !== null) {
                    return false;
                }
                $logPo = strtolower(trim((string) ($log->po_number ?? '')));
                $logStyle = strtolower(trim((string) ($log->style ?? '')));

                return ($planPoNorm !== '' && $logPo === $planPoNorm)
                    || ($planStyleNorm !== '' && $logStyle === $planStyleNorm);
            });

            $actualSpreading = round((float) $matching->where('section_id', $sectionIds['spreading'] ?? -1)->sum('qty_actual'), 2);
            $actualCutting = round((float) $matching->where('section_id', $sectionIds['cutting'] ?? -1)->sum('qty_actual'), 2);
            $actualLoading = round((float) $matching->where('section_id', $sectionIds['loading'] ?? -1)->sum('qty_actual'), 2);

            // Check if a carry-over plan was ALREADY fully completed on a day strictly BEFORE $effectiveDate
            $matchingBefore = $isCarryOver
                ? $matching->filter(fn ($log) => Carbon::parse($log->production_date)->toDateString() < $effectiveDate)
                : collect();
            $doneBeforeSpread = round((float) $matchingBefore->where('section_id', $sectionIds['spreading'] ?? -1)->sum('qty_actual'), 2);
            $doneBeforeCut = round((float) $matchingBefore->where('section_id', $sectionIds['cutting'] ?? -1)->sum('qty_actual'), 2);
            $processedBefore = $doneBeforeCut > 0 ? $doneBeforeCut : $doneBeforeSpread;

            $processedForPlan = $actualCutting > 0 ? $actualCutting : $actualSpreading;
            $planSpreadTarget = (float) ($plan->plan_qty_yds > 0 ? $plan->plan_qty_yds : $plan->plan_qty_pcs);
            $effectiveTotalTarget = $plan->to_cut_qty > 0 ? (int) $plan->to_cut_qty : (int) $plan->plan_qty_pcs;
            $effectiveDoneCutting = (float) $plan->cumm_cut_qty + $processedForPlan;
            $remainingToCut = round(max(0, $effectiveTotalTarget - $effectiveDoneCutting), 2);
            $remainingPlanToday = $plan->plan_qty_pcs > 0
                ? round(max(0, (float) $plan->plan_qty_pcs - $processedForPlan), 2)
                : 0.0;

            $alreadyDoneBeforeToday = $isCarryOver
                && (
                    ($plan->plan_qty_pcs > 0 && $processedBefore >= (float) $plan->plan_qty_pcs)
                    || ($plan->plan_qty_pcs <= 0 && ($plan->cumm_cut_qty + $processedBefore) >= $effectiveTotalTarget)
                );

            return [
                ...$plan->toArray(),
                'is_carry_over' => $isCarryOver,
                '_skip_carry_over' => $alreadyDoneBeforeToday,
                'actual_spreading_yds' => $actualSpreading,
                'actual_cutting_pcs' => $actualCutting,
                'actual_loading_pcs' => $actualLoading,
                'processed_today_pcs' => $processedForPlan,
                'remaining_plan_today_pcs' => $remainingPlanToday,
                'balance_spreading_yds' => round($planSpreadTarget - $actualSpreading, 2),
                'balance_cutting_pcs' => $plan->plan_qty_pcs > 0
                    ? round((float) $plan->plan_qty_pcs - $processedForPlan, 2)
                    : $remainingToCut,
                'blc_to_cut_pcs' => $remainingToCut,
                'panel_list' => $plan->panels
                    ? array_values(array_filter(array_map('trim', explode(',', $plan->panels))))
                    : [],
            ];
        })->reject(fn ($item) => $item['_skip_carry_over'])->map(function ($item) {
            unset($item['_skip_carry_over']);
            return $item;
        })->values()->all();

        // Priority sort: Today's Plan Hari Ini first -> Carry-over Plan Hari Ini -> Today's others -> Carry-over others
        usort($enriched, function ($a, $b) {
            $rank = function ($item) {
                $isToday = empty($item['is_carry_over']);
                $hasDailyPlan = (int) ($item['plan_qty_pcs'] ?? 0) > 0;
                if ($isToday && $hasDailyPlan) {
                    return 0;
                }
                if (! $isToday && $hasDailyPlan) {
                    return 1;
                }
                if ($isToday) {
                    return 2;
                }
                return 3;
            };

            $ra = $rank($a);
            $rb = $rank($b);
            if ($ra !== $rb) {
                return $ra <=> $rb;
            }
            if ((int) ($a['plan_qty_pcs'] ?? 0) !== (int) ($b['plan_qty_pcs'] ?? 0)) {
                return (int) ($b['plan_qty_pcs'] ?? 0) <=> (int) ($a['plan_qty_pcs'] ?? 0);
            }
            return [$a['line'] ?? '', $a['style'] ?? ''] <=> [$b['line'] ?? '', $b['style'] ?? ''];
        });

        return response()->json([
            'date' => $date,
            'plans' => $enriched,
        ]);
    }

    /**
     * Lists distinct Plan Cut dates with counts & totals so PPIC can browse previous days.
     */
    public function dates(Request $request): JsonResponse
    {
        $rows = CutPlan::query()
            ->select(
                'plan_date',
                DB::raw('COUNT(*) as styles_count'),
                DB::raw('SUM(CASE WHEN plan_qty_pcs > 0 THEN 1 ELSE 0 END) as daily_plan_count'),
                DB::raw('COALESCE(SUM(plan_qty_pcs), 0) as total_plan_pcs'),
                DB::raw('COALESCE(SUM(to_cut_qty), 0) as total_to_cut')
            )
            ->groupBy('plan_date')
            ->orderByDesc('plan_date')
            ->limit(60)
            ->get()
            ->map(fn ($r) => [
                'plan_date' => Carbon::parse($r->plan_date)->toDateString(),
                'styles_count' => (int) $r->styles_count,
                'daily_plan_count' => (int) $r->daily_plan_count,
                'total_plan_pcs' => (int) $r->total_plan_pcs,
                'total_to_cut' => (int) $r->total_to_cut,
            ]);

        return response()->json(['dates' => $rows]);
    }

    public function store(Request $request): JsonResponse
    {
        if (! $request->user()->canManagePlanning()) {
            return response()->json(['message' => 'Hanya Petugas WIP & Plan Cut (PPIC) yang dapat menambah Plan Cut harian.'], 403);
        }

        $validated = $request->validate([
            'plan_date' => ['required', 'date'],
            'shift_id' => ['nullable', 'exists:shifts,id'],
            'line' => ['nullable', 'string', 'max:50'],
            'buyer' => ['nullable', 'string', 'max:100'],
            'alloc' => ['nullable', 'string', 'max:30'],
            'product_type' => ['nullable', 'string', 'max:20'],
            'po_number' => ['nullable', 'string', 'max:100'],
            'style' => ['required', 'string', 'max:150'],
            'color' => ['nullable', 'string', 'max:80'],
            'special_process' => ['nullable', 'string', 'max:255'],
            'order_qty' => ['nullable', 'integer', 'min:0'],
            'to_cut_qty' => ['nullable', 'integer', 'min:0'],
            'cumm_cut_qty' => ['nullable', 'integer', 'min:0'],
            'plan_qty_yds' => ['nullable', 'numeric', 'min:0'],
            'plan_qty_pcs' => ['required', 'integer', 'min:0'],
            'pcd_date' => ['nullable', 'date'],
            'delivery_date' => ['nullable', 'date'],
            'delivery_status' => ['nullable', 'string', 'max:30'],
            'need_fuse' => ['nullable', 'boolean'],
            'need_repinning' => ['nullable', 'boolean'],
            'panels' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'in:planned,running,done'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $poNumber = trim((string) ($validated['po_number'] ?? ''));
        if ($poNumber === '') {
            $colorSuffix = ! empty($validated['color'])
                ? '-'.preg_replace('/\s+/', '', substr($validated['color'], 0, 12))
                : '';
            $poNumber = substr($validated['style'].$colorSuffix, 0, 95);
        }

        $order = CuttingOrder::firstOrCreate(
            ['po_number' => $poNumber],
            [
                'line' => $validated['line'] ?? null,
                'style' => $validated['style'],
                'buyer' => $validated['buyer'] ?? null,
                'color' => $validated['color'] ?? null,
                'target_pcs' => ($validated['to_cut_qty'] ?? 0) > 0
                    ? $validated['to_cut_qty']
                    : $validated['plan_qty_pcs'],
                'status' => 'active',
            ]
        );

        $defaultShiftId = (int) ($validated['shift_id'] ?? Shift::orderBy('id')->value('id') ?? 1);

        $plan = CutPlan::create([
            ...$validated,
            'shift_id' => $defaultShiftId,
            'po_number' => $poNumber,
            'cutting_order_id' => $order->id,
            'order_qty' => (int) ($validated['order_qty'] ?? 0),
            'to_cut_qty' => (int) ($validated['to_cut_qty'] ?? 0),
            'cumm_cut_qty' => (int) ($validated['cumm_cut_qty'] ?? 0),
            'plan_qty_yds' => $validated['plan_qty_yds'] ?? $validated['plan_qty_pcs'],
            'need_fuse' => (bool) ($validated['need_fuse'] ?? false),
            'need_repinning' => (bool) ($validated['need_repinning'] ?? false),
            'status' => $validated['status'] ?? 'running',
            'created_by' => $request->user()->id,
        ]);

        return response()->json([
            'message' => 'Plan Cut harian berhasil ditambahkan.',
            'data' => $plan->load(['shift', 'creator:id,name']),
        ], 201);
    }

    public function update(Request $request, CutPlan $cutPlan): JsonResponse
    {
        if (! $request->user()->canManagePlanning()) {
            return response()->json(['message' => 'Hanya Petugas WIP & Plan Cut (PPIC) yang dapat mengubah Plan Cut.'], 403);
        }

        $validated = $request->validate([
            'plan_date' => ['sometimes', 'date'],
            'shift_id' => ['sometimes', 'exists:shifts,id'],
            'line' => ['nullable', 'string', 'max:50'],
            'buyer' => ['nullable', 'string', 'max:100'],
            'po_number' => ['sometimes', 'string', 'max:100'],
            'style' => ['sometimes', 'string', 'max:150'],
            'color' => ['nullable', 'string', 'max:80'],
            'order_qty' => ['nullable', 'integer', 'min:0'],
            'to_cut_qty' => ['nullable', 'integer', 'min:0'],
            'cumm_cut_qty' => ['nullable', 'integer', 'min:0'],
            'plan_qty_yds' => ['nullable', 'numeric', 'min:0'],
            'plan_qty_pcs' => ['sometimes', 'integer', 'min:0'],
            'delivery_date' => ['nullable', 'date'],
            'need_fuse' => ['sometimes', 'boolean'],
            'need_repinning' => ['sometimes', 'boolean'],
            'panels' => ['nullable', 'string', 'max:255'],
            'status' => ['sometimes', 'in:planned,running,done'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $cutPlan->update($validated);

        return response()->json([
            'message' => 'Plan Cut berhasil diperbarui.',
            'data' => $cutPlan->fresh(['shift', 'creator:id,name']),
        ]);
    }

    public function destroy(Request $request, CutPlan $cutPlan): JsonResponse
    {
        if (! $request->user()->canManagePlanning()) {
            return response()->json(['message' => 'Hanya Petugas WIP & Plan Cut (PPIC) yang dapat menghapus Plan Cut.'], 403);
        }

        $cutPlan->delete();

        return response()->json(['message' => 'Plan Cut berhasil dihapus.']);
    }

    /**
     * Bulk upload daily Cut Plan rows parsed from Excel/CSV.
     */
    public function upload(Request $request): JsonResponse
    {
        if (! $request->user()->canManagePlanning()) {
            return response()->json(['message' => 'Hanya Petugas WIP & Plan Cut (PPIC) yang dapat mengunggah Plan Cut harian.'], 403);
        }

        $validated = $request->validate([
            'plan_date' => ['required', 'date'],
            'shift_id' => ['nullable', 'exists:shifts,id'],
            'rows' => ['required', 'array', 'min:1'],
            'rows.*.po_number' => ['required', 'string', 'max:100'],
            'rows.*.style' => ['required', 'string', 'max:150'],
            'rows.*.line' => ['nullable', 'string', 'max:50'],
            'rows.*.buyer' => ['nullable', 'string', 'max:100'],
            'rows.*.alloc' => ['nullable', 'string', 'max:30'],
            'rows.*.product_type' => ['nullable', 'string', 'max:20'],
            'rows.*.color' => ['nullable', 'string', 'max:80'],
            'rows.*.special_process' => ['nullable', 'string', 'max:255'],
            'rows.*.order_qty' => ['nullable', 'integer', 'min:0'],
            'rows.*.to_cut_qty' => ['nullable', 'integer', 'min:0'],
            'rows.*.cumm_cut_qty' => ['nullable', 'integer', 'min:0'],
            'rows.*.plan_qty_yds' => ['nullable', 'numeric', 'min:0'],
            'rows.*.plan_qty_pcs' => ['required', 'integer', 'min:0'],
            'rows.*.pcd_date' => ['nullable', 'date'],
            'rows.*.delivery_date' => ['nullable', 'date'],
            'rows.*.delivery_status' => ['nullable', 'string', 'max:30'],
            'rows.*.need_fuse' => ['nullable', 'boolean'],
            'rows.*.need_repinning' => ['nullable', 'boolean'],
            'rows.*.panels' => ['nullable', 'string', 'max:255'],
            'rows.*.status' => ['nullable', 'in:planned,running,done'],
            'rows.*.notes' => ['nullable', 'string', 'max:500'],
        ]);

        $defaultShiftId = (int) ($validated['shift_id'] ?? Shift::orderBy('id')->value('id') ?? 1);
        $now = now();
        $userId = $request->user()->id;

        $count = DB::transaction(function () use ($validated, $defaultShiftId, $now, $userId) {
            // 1) Batch-resolve CuttingOrders (2 queries instead of 2*N)
            $poNumbers = array_values(array_unique(array_column($validated['rows'], 'po_number')));
            $existingOrders = CuttingOrder::whereIn('po_number', $poNumbers)->get()->keyBy('po_number');

            $newOrders = [];
            foreach ($validated['rows'] as $row) {
                $po = $row['po_number'];
                if ($existingOrders->has($po) || isset($newOrders[$po])) {
                    continue;
                }
                $newOrders[$po] = [
                    'po_number' => $po,
                    'line' => $row['line'] ?? null,
                    'style' => $row['style'],
                    'buyer' => $row['buyer'] ?? null,
                    'color' => $row['color'] ?? null,
                    'target_pcs' => (int) $row['plan_qty_pcs'],
                    'status' => 'active',
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            if ($newOrders !== []) {
                foreach (array_chunk(array_values($newOrders), 100) as $chunk) {
                    CuttingOrder::insertOrIgnore($chunk);
                }
                $existingOrders = CuttingOrder::whereIn('po_number', $poNumbers)->get()->keyBy('po_number');
            }

            // 2) Batch-resolve existing CutPlans for this date+shift
            $existingPlans = CutPlan::where('plan_date', $validated['plan_date'])
                ->where('shift_id', $defaultShiftId)
                ->get()
                ->keyBy(fn ($p) => $p->po_number.'|'.$p->style);

            $toInsert = [];
            $inserted = 0;

            foreach ($validated['rows'] as $row) {
                $order = $existingOrders->get($row['po_number']);
                $payload = [
                    'cutting_order_id' => $order?->id,
                    'line' => $row['line'] ?? $order?->line,
                    'buyer' => $row['buyer'] ?? $order?->buyer,
                    'alloc' => $row['alloc'] ?? null,
                    'product_type' => $row['product_type'] ?? null,
                    'color' => $row['color'] ?? $order?->color,
                    'special_process' => $row['special_process'] ?? null,
                    'order_qty' => (int) ($row['order_qty'] ?? 0),
                    'to_cut_qty' => (int) ($row['to_cut_qty'] ?? 0),
                    'cumm_cut_qty' => (int) ($row['cumm_cut_qty'] ?? 0),
                    'plan_qty_yds' => (float) ($row['plan_qty_yds'] ?? $row['plan_qty_pcs']),
                    'plan_qty_pcs' => (int) $row['plan_qty_pcs'],
                    'pcd_date' => $row['pcd_date'] ?? null,
                    'delivery_date' => $row['delivery_date'] ?? null,
                    'delivery_status' => $row['delivery_status'] ?? null,
                    'need_fuse' => (bool) ($row['need_fuse'] ?? false),
                    'need_repinning' => (bool) ($row['need_repinning'] ?? false),
                    'panels' => $row['panels'] ?? null,
                    'status' => $row['status'] ?? 'running',
                    'notes' => $row['notes'] ?? null,
                    'created_by' => $userId,
                ];

                $key = $row['po_number'].'|'.$row['style'];
                if ($existingPlans->has($key)) {
                    $existingPlans->get($key)->update($payload);
                } else {
                    $toInsert[$key] = [
                        ...$payload,
                        'plan_date' => $validated['plan_date'],
                        'shift_id' => $defaultShiftId,
                        'po_number' => $row['po_number'],
                        'style' => $row['style'],
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                }
                $inserted++;
            }

            if ($toInsert !== []) {
                foreach (array_chunk(array_values($toInsert), 100) as $chunk) {
                    CutPlan::insert($chunk);
                }
            }

            return $inserted;
        });

        return response()->json([
            'message' => "Berhasil mengunggah {$count} style ke Plan Cut tanggal {$validated['plan_date']}.",
        ], 201);
    }

    /**
     * Carry over unfinished (planned/running) plans from the most recent previous date into target plan_date.
     */
    public function carryOver(Request $request): JsonResponse
    {
        if (! $request->user()->canManagePlanning()) {
            return response()->json(['message' => 'Hanya Petugas WIP & Plan Cut (PPIC) yang dapat melakukan Carry Over Plan Cut.'], 403);
        }

        $validated = $request->validate([
            'plan_date' => ['required', 'date'],
            'shift_id' => ['nullable', 'exists:shifts,id'],
        ]);

        $targetDate = $validated['plan_date'];
        $shiftId = (int) ($validated['shift_id'] ?? Shift::orderBy('id')->value('id') ?? 1);

        $lastDate = CutPlan::where('plan_date', '<', $targetDate)
            ->whereIn('status', ['planned', 'running'])
            ->max('plan_date');

        if (! $lastDate) {
            return response()->json([
                'message' => 'Tidak ada Plan Cut belum selesai dari hari sebelumnya untuk di-carry over.',
                'carried_count' => 0,
            ]);
        }

        $sourcePlans = CutPlan::where('plan_date', $lastDate)
            ->whereIn('status', ['planned', 'running'])
            ->get();

        $carried = 0;
        foreach ($sourcePlans as $src) {
            $exists = CutPlan::where('plan_date', $targetDate)
                ->where('shift_id', $shiftId)
                ->where('po_number', $src->po_number)
                ->where('style', $src->style)
                ->exists();

            if ($exists) {
                continue;
            }

            CutPlan::create([
                'plan_date' => $targetDate,
                'shift_id' => $shiftId,
                'cutting_order_id' => $src->cutting_order_id,
                'line' => $src->line,
                'buyer' => $src->buyer,
                'po_number' => $src->po_number,
                'style' => $src->style,
                'color' => $src->color,
                'order_qty' => $src->order_qty,
                'to_cut_qty' => $src->to_cut_qty,
                'cumm_cut_qty' => $src->cumm_cut_qty,
                'plan_qty_yds' => $src->plan_qty_yds,
                'plan_qty_pcs' => $src->plan_qty_pcs,
                'delivery_date' => $src->delivery_date,
                'need_fuse' => $src->need_fuse,
                'need_repinning' => $src->need_repinning,
                'panels' => $src->panels,
                'status' => 'running',
                'notes' => trim(($src->notes ? $src->notes.' | ' : '')."Carry over dari {$lastDate}"),
                'created_by' => $request->user()->id,
            ]);
            $carried++;
        }

        return response()->json([
            'message' => $carried > 0
                ? "Berhasil membawa {$carried} style sisa dari tanggal {$lastDate} ke Plan Cut {$targetDate}."
                : "Semua style sisa dari {$lastDate} sudah ada di Plan Cut {$targetDate}.",
            'carried_count' => $carried,
        ]);
    }
}
