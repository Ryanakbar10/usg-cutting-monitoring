<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CutPlan;
use App\Models\DailyTarget;
use App\Models\Holiday;
use App\Models\Operator;
use App\Models\OperatorAttendance;
use App\Models\ProductionLog;
use App\Models\Section;
use App\Models\Shift;
use App\Models\UploadBatch;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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

        // 3) Grouped Plan Cut updates (grouped by creator + plan_date + minute)
        $recentPlans = CutPlan::with('creator:id,name')
            ->when($rangeStart && $rangeEnd, fn ($q) => $q->whereBetween('updated_at', [$rangeStart, $rangeEnd]))
            ->orderByDesc('updated_at')
            ->limit(500)
            ->get()
            ->groupBy(fn ($p) => ($p->created_by ?: 0).'|'.Carbon::parse($p->plan_date)->toDateString().'|'.($p->updated_at?->format('Y-m-d H:i') ?? ''));

        foreach ($recentPlans->take(40) as $key => $group) {
            $first = $group->first();
            $planCount = $group->count();
            $totalToday = (int) $group->sum('plan_qty_pcs');
            $events[] = [
                'id' => "plan-{$key}",
                'type' => 'plancut',
                'action' => $planCount > 1 ? 'Upload / Update Plan Cut' : 'Update Style Plan Cut',
                'actor' => $first->creator?->name ?: 'Petugas PPIC',
                'section' => 'Plan Cut',
                'detail' => $planCount > 1
                    ? sprintf(
                        '%d style pada tgl %s (Plan Hari Ini: %s Pcs)',
                        $planCount,
                        Carbon::parse($first->plan_date)->toDateString(),
                        number_format($totalToday, 0, ',', '.')
                    )
                    : sprintf(
                        '%s (Tgl %s • Plan %s Pcs)',
                        $first->style,
                        Carbon::parse($first->plan_date)->toDateString(),
                        number_format((int) $first->plan_qty_pcs, 0, ',', '.')
                    ),
                'timestamp' => $first->updated_at?->setTimezone('Asia/Jakarta')->toIso8601String(),
                'sort_ts' => $first->updated_at?->timestamp ?? 0,
            ];
        }

        // 4) Grouped WIP Target updates (grouped by updated_by + minute)
        $recentTargets = DailyTarget::with('updater:id,name')
            ->when($rangeStart && $rangeEnd, fn ($q) => $q->whereBetween('updated_at', [$rangeStart, $rangeEnd]))
            ->orderByDesc('updated_at')
            ->limit(500)
            ->get()
            ->groupBy(fn ($t) => ($t->updated_by ?: 0).'|'.($t->updated_at?->format('Y-m-d H:i') ?? ''));

        foreach ($recentTargets->take(40) as $key => $group) {
            $first = $group->first();
            $dates = $group->pluck('production_date')->map(fn ($d) => Carbon::parse($d)->toDateString())->unique()->sort()->values();
            $events[] = [
                'id' => "target-{$key}",
                'type' => 'wip',
                'action' => $dates->count() > 1 ? 'Import Target Bulanan (WIP)' : 'Update Target Harian',
                'actor' => $first->updater?->name ?: 'Petugas PPIC',
                'section' => 'Target WIP',
                'detail' => $dates->count() > 1
                    ? sprintf(
                        '%d target disimpan untuk %d hari (%s s/d %s)',
                        $group->count(),
                        $dates->count(),
                        $dates->first(),
                        $dates->last()
                    )
                    : sprintf(
                        '%d target section diperbarui untuk tgl %s',
                        $group->count(),
                        $dates->first()
                    ),
                'timestamp' => $first->updated_at?->setTimezone('Asia/Jakarta')->toIso8601String(),
                'sort_ts' => $first->updated_at?->timestamp ?? 0,
            ];
        }

        // 5) Grouped Operator Attendance updates (grouped by recorder + section + attendance_date + minute)
        $recentAttendances = OperatorAttendance::with(['section:id,name', 'recorder:id,name'])
            ->when($rangeStart && $rangeEnd, fn ($q) => $q->whereBetween('updated_at', [$rangeStart, $rangeEnd]))
            ->orderByDesc('updated_at')
            ->limit(600)
            ->get()
            ->groupBy(fn ($a) => ($a->recorded_by ?: 0).'|'.$a->section_id.'|'.Carbon::parse($a->attendance_date)->toDateString().'|'.($a->updated_at?->format('Y-m-d H:i') ?? ''));

        foreach ($recentAttendances->take(40) as $key => $group) {
            $first = $group->first();
            $secName = $first->section?->name ?: 'Section';
            $attDate = Carbon::parse($first->attendance_date)->toDateString();
            $presentCount = $group->where('status', 'H')->count();
            $absentCount = $group->count() - $presentCount;
            $events[] = [
                'id' => "att-{$key}",
                'type' => 'attendance',
                'action' => 'Simpan / Update Absensi',
                'actor' => $first->recorder?->name ?: "Leader {$secName}",
                'section' => $secName,
                'detail' => sprintf(
                    '%d operator dicatat untuk tgl %s (Hadir: %d • Tidak Hadir: %d)',
                    $group->count(),
                    $attDate,
                    $presentCount,
                    $absentCount
                ),
                'timestamp' => $first->updated_at?->setTimezone('Asia/Jakarta')->toIso8601String(),
                'sort_ts' => $first->updated_at?->timestamp ?? 0,
            ];
        }

        usort($events, fn ($a, $b) => $b['sort_ts'] <=> $a['sort_ts']);
        $events = array_map(function ($ev) {
            unset($ev['sort_ts']);
            return $ev;
        }, array_slice($events, 0, 200));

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
            'holidays' => \Illuminate\Support\Facades\Schema::hasTable('holidays')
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
