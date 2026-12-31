<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CutPlan;
use App\Models\DailyTarget;
use App\Models\Holiday;
use App\Models\Operator;
use App\Models\OperatorAttendance;
use App\Models\OperatorSkill;
use App\Models\ProductionLog;
use App\Models\Section;
use App\Models\Shift;
use App\Models\UploadBatch;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class SettingsController extends Controller
{
    public function sectionsAndShifts(Request $request): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Admin Sistem yang dapat mengakses pengaturan section & shift.'], 403);
        }

        return response()->json([
            'sections' => Section::where('scope', 'production')->orderBy('sort_order')->get(),
            'shifts' => Shift::orderBy('id')->get(),
        ]);
    }

    public function updateSection(Request $request, Section $section): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Admin Sistem yang dapat mengubah pengaturan section.'], 403);
        }

        $validated = $request->validate([
            'is_active' => ['sometimes', 'boolean'],
            'subtitle' => ['sometimes', 'nullable', 'string', 'max:150'],
            'unit' => ['sometimes', 'string', 'max:20'],
        ]);

        if (isset($validated['is_active']) && ! $validated['is_active']) {
            $activeOthers = Section::where('id', '!=', $section->id)->where('is_active', true)->count();
            if ($activeOthers < 1) {
                return response()->json([
                    'message' => 'Minimal harus ada 1 section yang aktif di sistem.',
                ], 422);
            }
        }

        $section->update($validated);

        return response()->json([
            'message' => "Pengaturan section {$section->name} berhasil diperbarui.",
            'data' => $section->fresh(),
        ]);
    }

    public function storeShift(Request $request): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Admin Sistem yang dapat menambah shift.'], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'start_time' => ['required', 'string'],
            'end_time' => ['required', 'string'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $shift = Shift::create([
            'name' => $validated['name'],
            'start_time' => $this->normalizeTime($validated['start_time']),
            'end_time' => $this->normalizeTime($validated['end_time']),
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        return response()->json([
            'message' => "Shift {$shift->name} berhasil ditambahkan.",
            'data' => $shift,
        ], 201);
    }

    public function updateShift(Request $request, Shift $shift): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Admin Sistem yang dapat mengubah pengaturan shift.'], 403);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:60'],
            'start_time' => ['sometimes', 'string'],
            'end_time' => ['sometimes', 'string'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (isset($validated['is_active']) && ! $validated['is_active']) {
            $activeOthers = Shift::where('id', '!=', $shift->id)->where('is_active', true)->count();
            if ($activeOthers < 1) {
                return response()->json([
                    'message' => 'Minimal harus ada 1 shift yang aktif.',
                ], 422);
            }
        }

        if (isset($validated['start_time'])) {
            $validated['start_time'] = $this->normalizeTime($validated['start_time']);
        }
        if (isset($validated['end_time'])) {
            $validated['end_time'] = $this->normalizeTime($validated['end_time']);
        }

        $shift->update($validated);

        return response()->json([
            'message' => "Pengaturan {$shift->name} berhasil diperbarui.",
            'data' => $shift->fresh(),
        ]);
    }

    /**
     * Aggregated recent activity log + database stats for Admin transparency & backup.
     */
    public function activity(Request $request): JsonResponse
    {
        if (! $request->user()->isAdmin() && ! $request->user()->isManager()) {
            return response()->json(['message' => 'Hanya Admin Sistem atau Manager yang dapat melihat log aktivitas.'], 403);
        }

        $dateParam = $request->query('date');
        $rangeStart = null;
        $rangeEnd = null;
        if (is_string($dateParam) && preg_match('/^\d{4}-\d{2}-\d{2}$/', trim($dateParam))) {
            $appTz = config('app.timezone', 'UTC');
            $rangeStart = Carbon::parse(trim($dateParam), 'Asia/Jakarta')->startOfDay()->setTimezone($appTz);
            $rangeEnd = Carbon::parse(trim($dateParam), 'Asia/Jakarta')->endOfDay()->setTimezone($appTz);
        }

        $events = [];

        // 1) Recent individual production log inputs / edits
        $recentLogs = ProductionLog::with(['section:id,name,unit,color', 'user:id,name,role'])
            ->when($rangeStart && $rangeEnd, fn ($q) => $q->whereBetween('updated_at', [$rangeStart, $rangeEnd]))
            ->orderByDesc('updated_at')
            ->limit(150)
            ->get();

        foreach ($recentLogs as $log) {
            $isEdited = $log->updated_at && $log->created_at
                && $log->updated_at->gt($log->created_at->copy()->addSeconds(5));
            $events[] = [
                'id' => "log-{$log->id}",
                'type' => 'production',
                'action' => $isEdited ? 'Edit Output Section' : 'Input Output Section',
                'actor' => $log->user?->name ?: 'Sistem',
                'section' => $log->section?->name ?: '-',
                'detail' => sprintf(
                    '%s • LOT %s • %s %s (Tgl %s)',
                    $log->style ?: ($log->po_number ?: '-'),
                    $log->lot_number ?: '-',
                    number_format((float) $log->qty_actual, 0, ',', '.'),
                    $log->section?->unit ?: 'Pcs',
                    Carbon::parse($log->production_date)->toDateString()
                ),
                'timestamp' => $log->updated_at?->setTimezone('Asia/Jakarta')->toIso8601String(),
                'sort_ts' => $log->updated_at?->timestamp ?? 0,
            ];
        }

        // 2) Recent file upload batches
        $recentBatches = UploadBatch::with(['section:id,name,unit', 'user:id,name'])
            ->when($rangeStart && $rangeEnd, fn ($q) => $q->whereBetween('created_at', [$rangeStart, $rangeEnd]))
            ->orderByDesc('created_at')
            ->limit(60)
            ->get();

        foreach ($recentBatches as $b) {
            $events[] = [
                'id' => "batch-{$b->id}",
                'type' => 'upload',
                'action' => 'Upload File Produksi',
                'actor' => $b->user?->name ?: 'Sistem',
                'section' => $b->section?->name ?: '-',
                'detail' => sprintf(
                    '%s (%d baris • %s %s)',
                    $b->file_name ?: 'File Excel/ODS',
                    (int) $b->total_rows,
                    number_format((float) $b->total_qty, 0, ',', '.'),
                    $b->section?->unit ?: 'Pcs'
                ),
                'timestamp' => $b->created_at?->setTimezone('Asia/Jakarta')->toIso8601String(),
                'sort_ts' => $b->created_at?->timestamp ?? 0,
            ];
        }

        $appTz = config('app.timezone', 'UTC');
        $driver = DB::connection()->getDriverName();
        $minuteExpr = $driver === 'sqlite'
            ? "strftime('%Y-%m-%d %H:%M', updated_at)"
            : "DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i')";

        // 3) Grouped Plan Cut updates (aggregated in SQL so bulk uploads never truncate older events)
        $planGroups = DB::table('cut_plans')
            ->selectRaw("created_by, plan_date, {$minuteExpr} as minute_bucket, MAX(updated_at) as last_updated_at, COUNT(*) as plan_count, SUM(plan_qty_pcs) as total_today, MIN(style) as sample_style")
            ->when($rangeStart && $rangeEnd, fn ($q) => $q->whereBetween('updated_at', [$rangeStart, $rangeEnd]))
            ->groupByRaw("created_by, plan_date, {$minuteExpr}")
            ->orderByDesc('last_updated_at')
            ->limit(60)
            ->get();

        // 4) Grouped WIP Target updates (aggregated in SQL)
        $targetGroups = DB::table('daily_targets')
            ->selectRaw("updated_by, {$minuteExpr} as minute_bucket, MAX(updated_at) as last_updated_at, COUNT(*) as target_count, COUNT(DISTINCT production_date) as date_count, MIN(production_date) as min_date, MAX(production_date) as max_date")
            ->when($rangeStart && $rangeEnd, fn ($q) => $q->whereBetween('updated_at', [$rangeStart, $rangeEnd]))
            ->groupByRaw("updated_by, {$minuteExpr}")
            ->orderByDesc('last_updated_at')
            ->limit(60)
            ->get();

        // 5) Grouped Operator Attendance updates (aggregated in SQL so large sections never crowd out other sections)
        $attGroups = DB::table('operator_attendances')
            ->selectRaw("recorded_by, section_id, attendance_date, {$minuteExpr} as minute_bucket, MAX(updated_at) as last_updated_at, COUNT(*) as total_count, SUM(CASE WHEN status = 'H' THEN 1 ELSE 0 END) as present_count")
            ->when($rangeStart && $rangeEnd, fn ($q) => $q->whereBetween('updated_at', [$rangeStart, $rangeEnd]))
            ->groupByRaw("recorded_by, section_id, attendance_date, {$minuteExpr}")
            ->orderByDesc('last_updated_at')
            ->limit(200)
            ->get();

        // 6) Grouped Operator Skill Matrix updates (aggregated in SQL)
        $skillGroups = collect();
        if (Schema::hasTable('operator_skills')) {
            $skillMinuteExpr = $driver === 'sqlite'
                ? "strftime('%Y-%m-%d %H:%M', operator_skills.updated_at)"
                : "DATE_FORMAT(operator_skills.updated_at, '%Y-%m-%d %H:%i')";
            $skillGroups = DB::table('operator_skills')
                ->join('operators', 'operators.id', '=', 'operator_skills.operator_id')
                ->selectRaw("operator_skills.updated_by, operators.section_id, {$skillMinuteExpr} as minute_bucket, MAX(operator_skills.updated_at) as last_updated_at, COUNT(DISTINCT operator_skills.operator_id) as op_count, COUNT(*) as skill_count")
                ->when($rangeStart && $rangeEnd, fn ($q) => $q->whereBetween('operator_skills.updated_at', [$rangeStart, $rangeEnd]))
                ->groupByRaw("operator_skills.updated_by, operators.section_id, {$skillMinuteExpr}")
                ->orderByDesc('last_updated_at')
                ->limit(60)
                ->get();
        }

        $userIds = collect()
            ->merge($planGroups->pluck('created_by'))
            ->merge($targetGroups->pluck('updated_by'))
            ->merge($attGroups->pluck('recorded_by'))
            ->merge($skillGroups->pluck('updated_by'))
            ->filter()
            ->unique()
            ->values();
        $userNames = $userIds->isNotEmpty()
            ? User::whereIn('id', $userIds)->pluck('name', 'id')
            : collect();

        $attSectionIds = collect()
            ->merge($attGroups->pluck('section_id'))
            ->merge($skillGroups->pluck('section_id'))
            ->filter()
            ->unique()
            ->values();
        $sectionNames = $attSectionIds->isNotEmpty()
            ? Section::whereIn('id', $attSectionIds)->pluck('name', 'id')
            : collect();

        foreach ($planGroups as $row) {
            $planCount = (int) $row->plan_count;
            $totalToday = (int) $row->total_today;
            $planDateStr = Carbon::parse($row->plan_date)->toDateString();
            $ts = $row->last_updated_at ? Carbon::parse($row->last_updated_at, $appTz) : null;
            $key = ($row->created_by ?: 0).'|'.$planDateStr.'|'.($row->minute_bucket ?? '');
            $events[] = [
                'id' => "plan-{$key}",
                'type' => 'plancut',
                'action' => $planCount > 1 ? 'Upload / Update Plan Cut' : 'Update Style Plan Cut',
                'actor' => ($row->created_by ? ($userNames[$row->created_by] ?? null) : null) ?: 'Petugas PPIC',
                'section' => 'Plan Cut',
                'detail' => $planCount > 1
                    ? sprintf(
                        '%d style pada tgl %s (Plan Hari Ini: %s Pcs)',
                        $planCount,
                        $planDateStr,
                        number_format($totalToday, 0, ',', '.')
                    )
                    : sprintf(
                        '%s (Tgl %s • Plan %s Pcs)',
                        $row->sample_style ?: '-',
                        $planDateStr,
                        number_format($totalToday, 0, ',', '.')
                    ),
                'timestamp' => $ts?->setTimezone('Asia/Jakarta')->toIso8601String(),
                'sort_ts' => $ts?->timestamp ?? 0,
            ];
        }

        foreach ($targetGroups as $row) {
            $dateCount = (int) $row->date_count;
            $minDate = $row->min_date ? Carbon::parse($row->min_date)->toDateString() : '-';
            $maxDate = $row->max_date ? Carbon::parse($row->max_date)->toDateString() : '-';
            $ts = $row->last_updated_at ? Carbon::parse($row->last_updated_at, $appTz) : null;
            $key = ($row->updated_by ?: 0).'|'.($row->minute_bucket ?? '');
            $events[] = [
                'id' => "target-{$key}",
                'type' => 'wip',
                'action' => $dateCount > 1 ? 'Import Target Bulanan (WIP)' : 'Update Target Harian',
                'actor' => ($row->updated_by ? ($userNames[$row->updated_by] ?? null) : null) ?: 'Petugas PPIC',
                'section' => 'Target WIP',
                'detail' => $dateCount > 1
                    ? sprintf(
                        '%d target disimpan untuk %d hari (%s s/d %s)',
                        (int) $row->target_count,
                        $dateCount,
                        $minDate,
                        $maxDate
                    )
                    : sprintf(
                        '%d target section diperbarui untuk tgl %s',
                        (int) $row->target_count,
                        $minDate
                    ),
                'timestamp' => $ts?->setTimezone('Asia/Jakarta')->toIso8601String(),
                'sort_ts' => $ts?->timestamp ?? 0,
            ];
        }

        foreach ($attGroups as $row) {
            $secName = ($row->section_id ? ($sectionNames[$row->section_id] ?? null) : null) ?: 'Section';
            $attDate = Carbon::parse($row->attendance_date)->toDateString();
            $totalCount = (int) $row->total_count;
            $presentCount = (int) $row->present_count;
            $absentCount = max(0, $totalCount - $presentCount);
            $ts = $row->last_updated_at ? Carbon::parse($row->last_updated_at, $appTz) : null;
            $key = ($row->recorded_by ?: 0).'|'.$row->section_id.'|'.$attDate.'|'.($row->minute_bucket ?? '');
            $events[] = [
                'id' => "att-{$key}",
                'type' => 'attendance',
                'action' => 'Simpan / Update Absensi',
                'actor' => ($row->recorded_by ? ($userNames[$row->recorded_by] ?? null) : null) ?: "Leader {$secName}",
                'section' => $secName,
                'detail' => sprintf(
                    '%d operator dicatat untuk tgl %s (Hadir: %d • Tidak Hadir: %d)',
                    $totalCount,
                    $attDate,
                    $presentCount,
                    $absentCount
                ),
                'timestamp' => $ts?->setTimezone('Asia/Jakarta')->toIso8601String(),
                'sort_ts' => $ts?->timestamp ?? 0,
            ];
        }

        foreach ($skillGroups as $row) {
            $secName = ($row->section_id ? ($sectionNames[$row->section_id] ?? null) : null) ?: 'Section';
            $ts = $row->last_updated_at ? Carbon::parse($row->last_updated_at, $appTz) : null;
            $key = ($row->updated_by ?: 0).'|'.$row->section_id.'|'.($row->minute_bucket ?? '');
            $events[] = [
                'id' => "skill-{$key}",
                'type' => 'skill',
                'action' => 'Simpan / Update Matriks Skill',
                'actor' => ($row->updated_by ? ($userNames[$row->updated_by] ?? null) : null) ?: "Leader {$secName}",
                'section' => $secName,
                'detail' => sprintf(
                    '%d operator (%d data skill) diperbarui pada tim %s',
                    (int) $row->op_count,
                    (int) $row->skill_count,
                    $secName
                ),
                'timestamp' => $ts?->setTimezone('Asia/Jakarta')->toIso8601String(),
                'sort_ts' => $ts?->timestamp ?? 0,
            ];
        }

        usort($events, fn ($a, $b) => $b['sort_ts'] <=> $a['sort_ts']);
        $events = array_map(function ($ev) {
            unset($ev['sort_ts']);
            return $ev;
        }, array_slice($events, 0, 300));

        return response()->json([
            'stats' => [
                'total_logs' => ProductionLog::count(),
                'total_batches' => UploadBatch::count(),
                'total_plans' => CutPlan::count(),
                'total_targets' => DailyTarget::count(),
                'total_operators' => Operator::count(),
                'total_attendances' => OperatorAttendance::count(),
                'total_users' => User::count(),
            ],
            'events' => $events,
        ]);
    }

    /**
     * Generates a clean JSON backup of operational data (excluding password hashes).
     */
    public function backup(Request $request): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Admin Sistem yang dapat mengunduh backup data.'], 403);
        }

        return response()->json([
            'exported_at' => Carbon::now('Asia/Jakarta')->toIso8601String(),
            'unit' => 'PT Ungaran Sari Garments — Cutting Dress 2',
            'sections' => Section::orderBy('sort_order')->get(),
            'shifts' => Shift::orderBy('id')->get(),
            'users' => User::select('id', 'name', 'email', 'role', 'section_id', 'employee_code')->get(),
            'daily_targets' => DailyTarget::orderBy('production_date')->get(),
            'cut_plans' => CutPlan::orderBy('plan_date')->get(),
            'upload_batches' => UploadBatch::orderBy('created_at')->get(),
            'production_logs' => ProductionLog::orderBy('production_date')->get(),
            'operators' => Operator::orderBy('section_id')->orderBy('sort_order')->get(),
            'operator_attendances' => OperatorAttendance::orderBy('attendance_date')->get(),
            'operator_skills' => Schema::hasTable('operator_skills')
                ? OperatorSkill::orderBy('operator_id')->orderBy('skill_code')->get()
                : [],
            'holidays' => Schema::hasTable('holidays')
                ? Holiday::orderBy('holiday_date')->get()
                : [],
        ]);
    }

    private function normalizeTime(string $time): string
    {
        $clean = trim($time);
        if (preg_match('/^\d{1,2}:\d{2}$/', $clean)) {
            return str_pad($clean, 5, '0', STR_PAD_LEFT).':00';
        }
        if (preg_match('/^\d{1,2}:\d{2}:\d{2}$/', $clean)) {
            return str_pad($clean, 8, '0', STR_PAD_LEFT);
        }

        return '07:00:00';
    }
}
