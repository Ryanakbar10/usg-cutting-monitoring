<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CutPlan;
use App\Models\DailyTarget;
use App\Models\ProductionLog;
use App\Models\Section;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function meta(): JsonResponse
    {
        $productionSections = Section::where('scope', 'production')
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get();

        $codeOrder = array_flip(Section::ATTENDANCE_CODES);
        $attendanceSections = Section::whereIn('code', Section::ATTENDANCE_CODES)
            ->get()
            ->sortBy(fn (Section $s) => $codeOrder[$s->code] ?? 99)
            ->values()
            ->map(fn (Section $s) => [
                'id' => $s->id,
                'code' => $s->code,
                'name' => $s->name,
                'subtitle' => $s->subtitle,
                'color' => $s->color,
                'staff_group' => in_array($s->code, Section::INDIRECT_CODES, true) ? 'indirect' : 'direct',
            ]);

        return response()->json([
            'sections' => $productionSections,
            'attendance_sections' => $attendanceSections,
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $date = $request->query('date', Carbon::today()->toDateString());
        $range = $request->query('range', 'today');
        if (! in_array($range, ['today', '7d', '30d'], true)) {
            $range = 'today';
        }

        $sections = Section::where('is_active', true)->orderBy('sort_order')->get();
        $selectedDate = Carbon::parse($date);

        $startDate = match ($range) {
            '7d' => $selectedDate->copy()->subDays(6)->toDateString(),
            '30d' => $selectedDate->copy()->subDays(29)->toDateString(),
            default => $selectedDate->toDateString(),
        };
        $endDate = $selectedDate->toDateString();

        // Daily targets (full day, no shift split)
        $targetsBySection = DailyTarget::where('production_date', $endDate)
            ->get()
            ->groupBy('section_id')
            ->map(fn ($group) => (float) $group->sum('target_qty'));

        // Logs for selected date (full day)
        $todayLogs = ProductionLog::where('production_date', $endDate)->get();

        // Logs for chart range (full day)
        $rangeLogs = $range === 'today'
            ? $todayLogs
            : ProductionLog::whereBetween('production_date', [$startDate, $endDate])->get();

        // Build time labels
        $labels = [];
        if ($range === 'today') {
            $slotHours = [7, 9, 11, 13, 15, 17, 19];
            foreach ($slotHours as $h) {
                $labels[] = sprintf('%02d:00', $h);
            }
        } else {
            $cursor = Carbon::parse($startDate);
            while ($cursor->lte($selectedDate)) {
                $labels[] = $cursor->format('d M');
                $cursor->addDay();
            }
        }

        $cards = [];
        $chartSeries = [];
        $summary = [];

        foreach ($sections as $section) {
            $secTodayLogs = $todayLogs->where('section_id', $section->id);
            $actual = round((float) $secTodayLogs->sum('qty_actual'), 2);
            $defect = round((float) $secTodayLogs->sum('qty_defect'), 2);
            $target = (float) ($targetsBySection->get($section->id) ?? 0);

            $achievementPct = $target > 0 ? round(($actual / $target) * 100, 1) : 0.0;
            $deltaPct = $target > 0 ? round((($actual - $target) / $target) * 100, 1) : 0.0;

            // Build series points
            $points = [];
            $sparkline = [];
            $secRangeLogs = $rangeLogs->where('section_id', $section->id);

            if ($range === 'today') {
                $slotHours = [7, 9, 11, 13, 15, 17, 19];
                $cumulative = 0.0;

                foreach ($slotHours as $idx => $hour) {
                    $prevHour = $idx === 0 ? -1 : $slotHours[$idx - 1];
                    $bucketSum = $secTodayLogs->filter(function ($log) use ($hour, $prevHour, $idx) {
                        $logHour = (int) substr((string) $log->recorded_time, 0, 2);
                        if ($idx === 0) {
                            return $logHour <= $hour;
                        }
                        return $logHour > $prevHour && $logHour <= $hour;
                    })->sum('qty_actual');

                    $cumulative += (float) $bucketSum;
                    $rounded = round($cumulative, 2);
                    $points[] = $rounded;
                    $sparkline[] = [
                        'label' => sprintf('%02d:00', $hour),
                        'value' => round((float) $bucketSum, 2),
                    ];
                }
            } else {
                $byDate = $secRangeLogs->groupBy(fn ($log) => Carbon::parse($log->production_date)->toDateString());
                $cursor = Carbon::parse($startDate);
                while ($cursor->lte($selectedDate)) {
                    $key = $cursor->toDateString();
                    $dayVal = round((float) ($byDate->get($key)?->sum('qty_actual') ?? 0), 2);
                    $points[] = $dayVal;
                    $sparkline[] = [
                        'label' => $cursor->format('d M'),
                        'value' => $dayVal,
                    ];
                    $cursor->addDay();
                }
            }

            $cards[] = [
                'id' => $section->id,
                'code' => $section->code,
                'name' => $section->name,
                'subtitle' => $section->subtitle,
                'unit' => $section->unit,
                'color' => $section->color,
                'actual' => $actual,
                'target' => $target,
                'defect_total' => $defect,
                'achievement_pct' => $achievementPct,
                'delta_pct' => $deltaPct,
                'sparkline' => $sparkline,
            ];

            $chartSeries[] = [
                'section_id' => $section->id,
                'code' => $section->code,
                'name' => $section->name,
                'color' => $section->color,
                'unit' => $section->unit,
                'data' => $points,
            ];

            $summary[] = [
                'section_id' => $section->id,
                'code' => $section->code,
                'name' => $section->name,
                'color' => $section->color,
                'unit' => $section->unit,
                'actual' => $actual,
                'target' => $target,
                'achievement_pct' => $achievementPct,
            ];
        }

        // Chart data formatted directly for Recharts: [{ label: '07:00', spreading: 3000, cutting: ... }]
        $chartPoints = [];
        foreach ($labels as $idx => $label) {
            $row = ['label' => $label];
            foreach ($chartSeries as $serie) {
                $row[$serie['code']] = $serie['data'][$idx] ?? 0;
            }
            $chartPoints[] = $row;
        }

        return response()->json([
            'date' => $endDate,
            'range' => $range,
            'cards' => $cards,
            'chart' => [
                'labels' => $labels,
                'series' => $chartSeries,
                'points' => $chartPoints,
            ],
            'summary' => $summary,
        ]);
    }

    /**
     * Returns daily Plan Cut ("Plan Hari Ini") styles for the chosen date & section,
     * automatically carrying forward unfinished Plan Hari Ini styles from earlier dates
     * (plan_date < $date) until completed in this section:
     * - cumulative actual === 0                => 'belum'   (Belum Dikerjakan)
     * - 0 < cumulative actual < plan_qty_pcs   => 'running' (Running)
     * - cumulative actual >= plan_qty_pcs      => 'done'    (Selesai on completion day, hidden next day)
     */
    public function sectionPendingStyles(Request $request, Section $section): JsonResponse
    {
        $date = $request->query('date', Carbon::today()->toDateString());

        // Include Plan Hari Ini for $date PLUS unfinished Plan Hari Ini from earlier dates
        $plansQuery = CutPlan::where('plan_qty_pcs', '>', 0)
            ->where(function ($q) use ($date) {
                $q->where('plan_date', $date)
                    ->orWhere(function ($q2) use ($date) {
                        $q2->where('plan_date', '<', $date)
                            ->where('status', '!=', 'done');
                    });
            })
            ->orderByDesc('plan_date')
            ->orderByDesc('plan_qty_pcs')
            ->orderBy('line')
            ->orderBy('style');

        if ($section->code === 'fuse') {
            $plansQuery->where('need_fuse', true);
        } elseif ($section->code === 'repinning') {
            $plansQuery->where('need_repinning', true);
        }

        // Deduplicate by (po_number, style), preferring the latest plan_date <= $date
        $seen = [];
        $plans = $plansQuery->get()->filter(function (CutPlan $p) use (&$seen) {
            $key = strtolower(trim((string) $p->po_number)).'|'.strtolower(trim((string) $p->style));
            if (isset($seen[$key])) {
                return false;
            }
            $seen[$key] = true;
            return true;
        })->values();

        $earliestPlanDate = $plans->min(fn ($p) => Carbon::parse($p->plan_date)->toDateString());

        // Logs recorded for this section from earliest active plan_date through $date
        $sectionLogs = $earliestPlanDate
            ? ProductionLog::where('section_id', $section->id)
                ->whereBetween('production_date', [$earliestPlanDate, $date])
                ->get(['cut_plan_id', 'po_number', 'style', 'production_date', 'qty_actual'])
            : collect();

        $items = [];
        $pendingCount = 0;
        $runningCount = 0;
        $doneCount = 0;
        $carryOverCount = 0;

        foreach ($plans as $plan) {
            $planDateStr = Carbon::parse($plan->plan_date)->toDateString();
            $isCarryOver = $planDateStr < $date;
            $planStyleNorm = strtolower(trim((string) $plan->style));
            $planPoNorm = strtolower(trim((string) $plan->po_number));

            $matchingLogs = $sectionLogs->filter(function ($log) use ($plan, $planDateStr, $date, $planStyleNorm, $planPoNorm) {
                $logDateStr = Carbon::parse($log->production_date)->toDateString();
                if ($logDateStr < $planDateStr || $logDateStr > $date) {
                    return false;
                }
                if ($log->cut_plan_id && (int) $log->cut_plan_id === (int) $plan->id) {
                    return true;
                }
                $logPo = strtolower(trim((string) ($log->po_number ?? '')));
                $logStyle = strtolower(trim((string) ($log->style ?? '')));

                return ($planPoNorm !== '' && $logPo === $planPoNorm)
                    || ($planStyleNorm !== '' && $logStyle === $planStyleNorm);
            });

            $actualBeforeDate = $isCarryOver
                ? round((float) $matchingLogs->filter(fn ($l) => Carbon::parse($l->production_date)->toDateString() < $date)->sum('qty_actual'), 2)
                : 0.0;
            $actualCumulative = round((float) $matchingLogs->sum('qty_actual'), 2);
            $planToday = (int) $plan->plan_qty_pcs;

            // If this carry-over style was ALREADY completed strictly before $date, do not carry it forward
            if ($isCarryOver && $planToday > 0 && $actualBeforeDate >= $planToday) {
                continue;
            }

            $remainingToday = round(max(0, $planToday - $actualCumulative), 2);
            $baseBlc = max(0, (int) $plan->to_cut_qty - (int) $plan->cumm_cut_qty);
            $effectiveBlc = round(max(0, $baseBlc - $actualCumulative), 2);

            if ($actualCumulative <= 0) {
                $workStatus = 'belum';
                $pendingCount++;
            } elseif ($planToday > 0 && $actualCumulative >= $planToday) {
                $workStatus = 'done';
                $doneCount++;
            } else {
                $workStatus = 'running';
                $runningCount++;
            }

            if ($isCarryOver) {
                $carryOverCount++;
            }

            $items[] = [
                'id' => $plan->id,
                'plan_date' => $planDateStr,
                'is_carry_over' => $isCarryOver,
                'line' => $plan->line ?: '-',
                'buyer' => $plan->buyer ?: '-',
                'po_number' => $plan->po_number,
                'style' => $plan->style,
                'color' => $plan->color ?: '-',
                'plan_qty_pcs' => $planToday,
                'actual_in_section' => $actualCumulative,
                'remaining_plan_today' => $remainingToday,
                'to_cut_qty' => (int) $plan->to_cut_qty,
                'blc_to_cut_pcs' => $effectiveBlc,
                'delivery_date' => $plan->delivery_date ? Carbon::parse($plan->delivery_date)->toDateString() : null,
                'need_fuse' => (bool) $plan->need_fuse,
                'need_repinning' => (bool) $plan->need_repinning,
                'work_status' => $workStatus, // 'belum' | 'running' | 'done'
                'status' => $plan->status,
            ];
        }

        // Priority order: Today's Plan Cut FIRST, then Carry-over from previous days;
        // within each group: Belum Dikerjakan -> Running -> Selesai, largest plan first
        $statusRank = ['belum' => 0, 'running' => 1, 'done' => 2];
        usort($items, function ($a, $b) use ($statusRank) {
            $aCarry = ! empty($a['is_carry_over']) ? 1 : 0;
            $bCarry = ! empty($b['is_carry_over']) ? 1 : 0;
            if ($aCarry !== $bCarry) {
                return $aCarry <=> $bCarry;
            }
            $ra = $statusRank[$a['work_status']] ?? 9;
            $rb = $statusRank[$b['work_status']] ?? 9;
            if ($ra !== $rb) {
                return $ra <=> $rb;
            }
            if ($a['plan_qty_pcs'] !== $b['plan_qty_pcs']) {
                return $b['plan_qty_pcs'] <=> $a['plan_qty_pcs'];
            }
            return [$a['line'], $a['style']] <=> [$b['line'], $b['style']];
        });

        return response()->json([
            'date' => $date,
            'available_dates' => [],
            'section' => [
                'id' => $section->id,
                'code' => $section->code,
                'name' => $section->name,
                'unit' => $section->unit,
            ],
            'total_plan_styles' => count($items),
            'carry_over_count' => $carryOverCount,
            'pending_count' => $pendingCount,
            'running_count' => $runningCount,
            'done_count' => $doneCount,
            'worked_count' => $runningCount + $doneCount,
            'styles' => $items,
            'pending_styles' => array_values(array_filter($items, fn ($i) => $i['work_status'] === 'belum')),
        ]);
    }
}
