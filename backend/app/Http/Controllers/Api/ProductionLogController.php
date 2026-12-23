<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CutPlan;
use App\Models\CuttingOrder;
use App\Models\ProductionLog;
use App\Models\Section;
use App\Models\Shift;
use App\Models\UploadBatch;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProductionLogController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = ProductionLog::with(['section', 'shift', 'user:id,name,email,role,section_id'])
            ->orderByDesc('production_date')
            ->orderByDesc('recorded_time')
            ->orderByDesc('id');

        if ($request->filled('date')) {
            $query->where('production_date', $request->query('date'));
        }
        if ($request->filled('date_from')) {
            $query->where('production_date', '>=', $request->query('date_from'));
        }
        if ($request->filled('date_to')) {
            $query->where('production_date', '<=', $request->query('date_to'));
        }
        if ($request->filled('section_id')) {
            $query->where('section_id', (int) $request->query('section_id'));
        }
        if ($request->filled('exclude_section_code')) {
            $excludedCode = $request->query('exclude_section_code');
            $query->whereHas('section', fn ($q) => $q->where('code', '!=', $excludedCode));
        }
        if ($request->boolean('has_note')) {
            $query->whereNotNull('defect_note')
                ->whereRaw("TRIM(defect_note) != ''");
        }
        if ($request->filled('upload_batch_id')) {
            $query->where('upload_batch_id', (int) $request->query('upload_batch_id'));
        }
        if ($request->filled('cut_plan_id')) {
            $query->where('cut_plan_id', (int) $request->query('cut_plan_id'));
        }
        if ($request->filled('lot_number')) {
            $query->where('lot_number', 'like', '%'.$request->query('lot_number').'%');
        }
        if ($request->filled('search')) {
            $search = $request->query('search');
            $query->where(function ($q) use ($search) {
                $q->where('po_number', 'like', "%{$search}%")
                    ->orWhere('style', 'like', "%{$search}%")
                    ->orWhere('lot_number', 'like', "%{$search}%")
                    ->orWhere('panel_name', 'like', "%{$search}%")
                    ->orWhere('defect_note', 'like', "%{$search}%");
            });
        }

        $perPage = min(max((int) $request->query('per_page', 25), 5), 1000);

        return response()->json($query->paginate($perPage));
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'section_id' => ['required', 'exists:sections,id'],
            'shift_id' => ['nullable', 'exists:shifts,id'],
            'cut_plan_id' => ['nullable', 'exists:cut_plans,id'],
            'production_date' => ['required', 'date'],
            'recorded_time' => ['required', 'string'],
            'po_number' => ['nullable', 'string', 'max:100'],
            'style' => ['nullable', 'string', 'max:100'],
            'lot_number' => ['nullable', 'string', 'max:100'],
            'panel_name' => ['nullable', 'string', 'max:100'],
            'size' => ['nullable', 'string', 'max:100'],
            'sewing_line' => ['nullable', 'string', 'max:50'],
            'qty_actual' => ['required', 'numeric', 'min:0'],
            'qty_pcs' => ['nullable', 'numeric', 'min:0'],
            'layer' => ['nullable', 'integer', 'min:0'],
            'ratio' => ['nullable', 'string', 'max:100'],
            'qty_defect' => ['nullable', 'numeric', 'min:0'],
            'defect_note' => ['nullable', 'string', 'max:255'],
            'repair_status' => ['nullable', 'in:pending,repaired,rejected'],
            'return_source' => ['nullable', 'string', 'max:40'],
        ]);

        $user = $request->user();
        if (! $user->canManageSection((int) $validated['section_id'])) {
            return response()->json([
                'message' => 'Akses ditolak. Hanya Petugas Input Cutting yang dapat menyimpan data produksi.',
            ], 403);
        }

        $defaultShiftId = (int) ($validated['shift_id'] ?? Shift::orderBy('id')->value('id') ?? 1);

        $orderId = null;
        if (! empty($validated['po_number'])) {
            $orderId = CuttingOrder::where('po_number', $validated['po_number'])->value('id');
        }

        $log = ProductionLog::create([
            ...$validated,
            'shift_id' => $defaultShiftId,
            'cutting_order_id' => $orderId,
            'user_id' => $user->id,
            'recorded_time' => $this->normalizeTime($validated['recorded_time']),
            'qty_defect' => $validated['qty_defect'] ?? 0,
        ]);

        $this->syncCutPlanStatusFromLog($log);

        return response()->json([
            'message' => 'Data produksi berhasil disimpan.',
            'data' => $log->load(['section', 'shift', 'user:id,name,email,role']),
        ], 201);
    }

    public function update(Request $request, ProductionLog $productionLog): JsonResponse
    {
        $user = $request->user();
        if (! $user->canManageSection((int) $productionLog->section_id)) {
            return response()->json([
                'message' => 'Akses ditolak. Anda tidak memiliki izin mengubah data section ini.',
            ], 403);
        }

        $validated = $request->validate([
            'shift_id' => ['sometimes', 'exists:shifts,id'],
            'production_date' => ['sometimes', 'date'],
            'recorded_time' => ['sometimes', 'string'],
            'po_number' => ['nullable', 'string', 'max:100'],
            'style' => ['nullable', 'string', 'max:100'],
            'lot_number' => ['nullable', 'string', 'max:100'],
            'panel_name' => ['nullable', 'string', 'max:100'],
            'size' => ['nullable', 'string', 'max:100'],
            'sewing_line' => ['nullable', 'string', 'max:50'],
            'qty_actual' => ['sometimes', 'numeric', 'min:0'],
            'qty_pcs' => ['nullable', 'numeric', 'min:0'],
            'layer' => ['nullable', 'integer', 'min:0'],
            'ratio' => ['nullable', 'string', 'max:100'],
            'qty_defect' => ['nullable', 'numeric', 'min:0'],
            'defect_note' => ['nullable', 'string', 'max:255'],
            'repair_status' => ['nullable', 'in:pending,repaired,rejected'],
            'return_source' => ['nullable', 'string', 'max:40'],
        ]);

        if (isset($validated['recorded_time'])) {
            $validated['recorded_time'] = $this->normalizeTime($validated['recorded_time']);
        }

        $productionLog->update($validated);

        // Keep parent upload batch summary synchronized after edit
        if ($productionLog->upload_batch_id) {
            $this->syncUploadBatchTotals($productionLog->upload_batch_id);
        }

        $this->syncCutPlanStatusFromLog($productionLog->fresh());

        return response()->json([
            'message' => 'Data produksi berhasil diperbarui.',
            'data' => $productionLog->fresh(['section', 'shift', 'user:id,name,email,role']),
        ]);
    }

    public function destroy(Request $request, ProductionLog $productionLog): JsonResponse
    {
        $user = $request->user();
        if (! $user->canManageSection((int) $productionLog->section_id)) {
            return response()->json([
                'message' => 'Akses ditolak. Anda tidak memiliki izin menghapus data section ini.',
            ], 403);
        }

        $batchId = $productionLog->upload_batch_id;
        $snapshot = clone $productionLog;
        $productionLog->delete();

        if ($batchId) {
            $this->syncUploadBatchTotals($batchId);
        }

        $this->syncCutPlanStatusFromLog($snapshot);

        return response()->json([
            'message' => 'Data produksi berhasil dihapus.',
        ]);
    }

    /**
     * Bulk upload via parsed rows (from Excel/CSV in frontend) or direct CSV file upload.
     */
    public function upload(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'section_id' => ['required', 'exists:sections,id'],
            'shift_id' => ['nullable', 'exists:shifts,id'],
            'cut_plan_id' => ['nullable', 'exists:cut_plans,id'],
            'production_date' => ['required', 'date'],
            'file_name' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:500'],
            'file' => ['nullable', 'file', 'mimes:csv,txt', 'max:5120'],
            'rows' => ['nullable', 'array', 'min:1'],
            'rows.*.recorded_time' => ['nullable', 'string'],
            'rows.*.po_number' => ['nullable', 'string', 'max:100'],
            'rows.*.style' => ['nullable', 'string', 'max:100'],
            'rows.*.lot_number' => ['nullable', 'string', 'max:100'],
            'rows.*.panel_name' => ['nullable', 'string', 'max:100'],
            'rows.*.size' => ['nullable', 'string', 'max:100'],
            'rows.*.sewing_line' => ['nullable', 'string', 'max:50'],
            'rows.*.qty_actual' => ['required_with:rows', 'numeric', 'min:0'],
            'rows.*.qty_pcs' => ['nullable', 'numeric', 'min:0'],
            'rows.*.layer' => ['nullable', 'integer', 'min:0'],
            'rows.*.ratio' => ['nullable', 'string', 'max:100'],
            'rows.*.qty_defect' => ['nullable', 'numeric', 'min:0'],
            'rows.*.defect_note' => ['nullable', 'string', 'max:255'],
            'rows.*.repair_status' => ['nullable', 'in:pending,repaired,rejected'],
            'rows.*.return_source' => ['nullable', 'string', 'max:40'],
        ]);

        $user = $request->user();
        $sectionId = (int) $validated['section_id'];

        if (! $user->canManageSection($sectionId)) {
            return response()->json([
                'message' => 'Akses ditolak. Hanya Petugas Input Cutting yang dapat mengunggah data produksi.',
            ], 403);
        }

        $defaultShiftId = (int) ($validated['shift_id'] ?? Shift::orderBy('id')->value('id') ?? 1);

        $rows = $validated['rows'] ?? [];
        $fileName = $validated['file_name'] ?? 'upload_manual.xlsx';

        if ($request->hasFile('file')) {
            $file = $request->file('file');
            $fileName = $file->getClientOriginalName();
            $rows = $this->parseCsvFile($file->getRealPath());
        }

        if (empty($rows)) {
            return response()->json([
                'message' => 'Tidak ada baris data valid untuk diunggah.',
            ], 422);
        }

        $orderMap = CuttingOrder::pluck('id', 'po_number');
        $planMap = CutPlan::whereIn('status', ['planned', 'running'])
            ->orderByDesc('plan_date')
            ->get()
            ->keyBy(fn ($p) => strtolower(trim($p->po_number)).'|'.strtolower(trim($p->style)));

        $batch = DB::transaction(function () use ($rows, $validated, $sectionId, $user, $fileName, $orderMap, $planMap, $defaultShiftId) {
            $totalQty = 0.0;
            $touchedPlanIds = [];

            $batch = UploadBatch::create([
                'section_id' => $sectionId,
                'shift_id' => $defaultShiftId,
                'user_id' => $user->id,
                'production_date' => $validated['production_date'],
                'file_name' => $fileName,
                'source_type' => 'upload',
                'total_rows' => count($rows),
                'total_qty' => 0,
                'notes' => $validated['notes'] ?? null,
            ]);

            $now = now();
            $logsToInsert = [];

            foreach ($rows as $row) {
                $qtyActual = (float) ($row['qty_actual'] ?? 0);
                $totalQty += $qtyActual;
                $poNumber = $row['po_number'] ?? null;
                $style = $row['style'] ?? null;

                $matchedPlanId = null;
                if ($poNumber && $style) {
                    $planKey = strtolower(trim($poNumber)).'|'.strtolower(trim($style));
                    $matchedPlanId = $planMap->get($planKey)?->id;
                }
                if ($matchedPlanId) {
                    $touchedPlanIds[$matchedPlanId] = true;
                }

                $logsToInsert[] = [
                    'section_id' => $sectionId,
                    'shift_id' => $defaultShiftId,
                    'cutting_order_id' => $poNumber ? ($orderMap[$poNumber] ?? null) : null,
                    'cut_plan_id' => $matchedPlanId,
                    'upload_batch_id' => $batch->id,
                    'user_id' => $user->id,
                    'production_date' => $validated['production_date'],
                    'recorded_time' => $this->normalizeTime($row['recorded_time'] ?? Carbon::now()->format('H:i')),
                    'po_number' => $poNumber,
                    'style' => $style,
                    'lot_number' => $row['lot_number'] ?? null,
                    'panel_name' => $row['panel_name'] ?? null,
                    'size' => $row['size'] ?? null,
                    'sewing_line' => $row['sewing_line'] ?? null,
                    'qty_actual' => $qtyActual,
                    'qty_pcs' => isset($row['qty_pcs']) && $row['qty_pcs'] !== '' ? (float) $row['qty_pcs'] : null,
                    'layer' => isset($row['layer']) && $row['layer'] !== '' ? (int) $row['layer'] : null,
                    'ratio' => $row['ratio'] ?? null,
                    'qty_defect' => (float) ($row['qty_defect'] ?? 0),
                    'defect_note' => $row['defect_note'] ?? null,
                    'repair_status' => ! empty($row['repair_status']) ? $row['repair_status'] : null,
                    'return_source' => ! empty($row['return_source']) ? $row['return_source'] : null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            foreach (array_chunk($logsToInsert, 100) as $chunk) {
                ProductionLog::insert($chunk);
            }

            if (! empty($touchedPlanIds)) {
                CutPlan::whereIn('id', array_keys($touchedPlanIds))
                    ->where('status', 'planned')
                    ->update(['status' => 'running']);
            }

            $batch->update(['total_qty' => round($totalQty, 2)]);

            // Sync auto-Done on CutPlans if this upload batch is for Loading
            $uploadedSecCode = Section::where('id', $sectionId)->value('code');
            if ($uploadedSecCode === 'loading') {
                foreach ($batch->logs()->get() as $uploadedLog) {
                    $this->syncCutPlanStatusFromLog($uploadedLog);
                }
            }

            return $batch->load(['section', 'shift', 'user:id,name,email,role']);
        });

        return response()->json([
            'message' => "Berhasil mengunggah {$batch->total_rows} baris data ({$batch->total_qty} {$batch->section->unit}).",
            'batch' => $batch,
        ], 201);
    }

    public function batches(Request $request): JsonResponse
    {
        $query = UploadBatch::with(['section', 'shift', 'user:id,name,email,role'])
            ->orderByDesc('created_at');

        if ($request->filled('section_id')) {
            $query->where('section_id', (int) $request->query('section_id'));
        }
        if ($request->filled('date')) {
            $query->where('production_date', $request->query('date'));
        }

        return response()->json($query->paginate(15));
    }

    /**
     * Returns unique (PO, Style, No. LOT) entries produced in Spreading
     * so downstream sections (Fuse, Repinning, Check & Replace) reference
     * exact Style, PO, and LOT values from Spreading.
     */
    public function spreadingLots(Request $request): JsonResponse
    {
        $spreadingId = Section::where('code', 'spreading')->value('id');
        if (! $spreadingId) {
            return response()->json(['lots' => []]);
        }

        $targetSectionId = $request->filled('section_id') ? (int) $request->query('section_id') : null;
        $search = $request->query('search');
        $days = min(max((int) $request->query('days', 45), 1), 180);
        $sinceDate = Carbon::today()->subDays($days)->toDateString();

        $query = ProductionLog::with('cuttingOrder:id,line,buyer')
            ->where('section_id', $spreadingId)
            ->where('production_date', '>=', $sinceDate)
            ->whereNotNull('lot_number')
            ->where('lot_number', '!=', '')
            ->orderByDesc('production_date')
            ->orderByDesc('id');

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('po_number', 'like', "%{$search}%")
                    ->orWhere('style', 'like', "%{$search}%")
                    ->orWhere('lot_number', 'like', "%{$search}%");
            });
        }

        $spreadLogs = $query->get();

        // Group by PO + Style + LOT
        $grouped = [];
        foreach ($spreadLogs as $log) {
            $po = trim((string) ($log->po_number ?? ''));
            $style = trim((string) ($log->style ?? ''));
            $lot = trim((string) ($log->lot_number ?? ''));
            $key = strtolower("{$po}|{$style}|{$lot}");

            if (! isset($grouped[$key])) {
                $grouped[$key] = [
                    'key' => $key,
                    'po_number' => $po,
                    'style' => $style,
                    'lot_number' => $lot,
                    'line' => $log->sewing_line ?: ($log->cuttingOrder?->line ?: ''),
                    'buyer' => $log->cuttingOrder?->buyer ?: '',
                    'size' => $log->size ?: '',
                    'ratio' => $log->ratio ?: '',
                    'cut_plan_id' => $log->cut_plan_id,
                    'last_spread_date' => Carbon::parse($log->production_date)->toDateString(),
                    'total_layer' => 0,
                    'total_yds' => 0.0,
                    'total_pcs' => 0.0,
                ];
            }

            $grouped[$key]['total_layer'] += (int) ($log->layer ?? 0);
            $grouped[$key]['total_yds'] += (float) ($log->qty_actual ?? 0);
            $grouped[$key]['total_pcs'] += (float) ($log->qty_pcs !== null && $log->qty_pcs > 0
                ? $log->qty_pcs
                : $log->qty_actual);

            if (! $grouped[$key]['size'] && $log->size) {
                $grouped[$key]['size'] = $log->size;
            }
            if (! $grouped[$key]['ratio'] && $log->ratio) {
                $grouped[$key]['ratio'] = $log->ratio;
            }
            if (! $grouped[$key]['line'] && $log->sewing_line) {
                $grouped[$key]['line'] = $log->sewing_line;
            }
        }

        // Compute already-logged qty for target section (Fuse / Repinning / Check & Replace)
        $sectionTotals = [];
        if ($targetSectionId && ! empty($grouped)) {
            $lotNumbers = array_values(array_unique(array_column($grouped, 'lot_number')));
            $targetLogs = ProductionLog::where('section_id', $targetSectionId)
                ->whereIn('lot_number', $lotNumbers)
                ->get(['po_number', 'style', 'lot_number', 'qty_actual', 'qty_defect']);

            foreach ($targetLogs as $tl) {
                $k = strtolower(trim((string) ($tl->po_number ?? '')).'|'.trim((string) ($tl->style ?? '')).'|'.trim((string) ($tl->lot_number ?? '')));
                if (! isset($sectionTotals[$k])) {
                    $sectionTotals[$k] = ['done_pcs' => 0.0, 'defect_pcs' => 0.0];
                }
                $sectionTotals[$k]['done_pcs'] += (float) $tl->qty_actual;
                $sectionTotals[$k]['defect_pcs'] += (float) $tl->qty_defect;
            }
        }

        $result = [];
        foreach ($grouped as $key => $item) {
            $done = round((float) ($sectionTotals[$key]['done_pcs'] ?? 0), 2);
            $defect = round((float) ($sectionTotals[$key]['defect_pcs'] ?? 0), 2);
            $totalPcs = round($item['total_pcs'], 2);

            $result[] = [
                ...$item,
                'total_yds' => round($item['total_yds'], 2),
                'total_pcs' => $totalPcs,
                'section_done_pcs' => $done,
                'section_defect_pcs' => $defect,
                'section_balance_pcs' => round($totalPcs - $done, 2),
            ];
        }

        return response()->json([
            'lots' => $result,
        ]);
    }

    public function destroyBatch(Request $request, UploadBatch $uploadBatch): JsonResponse
    {
        $user = $request->user();
        if (! $user->canManageSection((int) $uploadBatch->section_id)) {
            return response()->json([
                'message' => 'Akses ditolak. Anda hanya dapat menghapus batch upload milik section Anda.',
            ], 403);
        }

        $uploadBatch->delete();

        return response()->json([
            'message' => 'Batch upload beserta seluruh baris datanya berhasil dihapus (rollback).',
        ]);
    }

    private function syncUploadBatchTotals(int $batchId): void
    {
        $batch = UploadBatch::find($batchId);
        if (! $batch) {
            return;
        }
        $stats = ProductionLog::where('upload_batch_id', $batchId)
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(qty_actual), 0) as total_qty')
            ->first();

        $batch->update([
            'total_rows' => (int) ($stats->cnt ?? 0),
            'total_qty' => round((float) ($stats->total_qty ?? 0), 2),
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

        return Carbon::now()->format('H:i:00');
    }

    private function parseCsvFile(string $path): array
    {
        $handle = fopen($path, 'r');
        if (! $handle) {
            return [];
        }

        $headers = fgetcsv($handle);
        if (! $headers) {
            fclose($handle);
            return [];
        }

        $normalizedHeaders = array_map(
            fn ($h) => strtolower(trim(preg_replace('/^\xEF\xBB\xBF/', '', (string) $h))),
            $headers
        );

        $rows = [];
        while (($data = fgetcsv($handle)) !== false) {
            if (count(array_filter($data, fn ($v) => trim((string) $v) !== '')) === 0) {
                continue;
            }
            $assoc = [];
            foreach ($normalizedHeaders as $i => $key) {
                $assoc[$key] = isset($data[$i]) ? trim((string) $data[$i]) : null;
            }

            $qtyActual = $assoc['qty_actual'] ?? $assoc['qty'] ?? $assoc['actual'] ?? null;
            if ($qtyActual === null || ! is_numeric($qtyActual)) {
                continue;
            }

            $rows[] = [
                'recorded_time' => $assoc['recorded_time'] ?? $assoc['jam'] ?? $assoc['time'] ?? '09:00',
                'po_number' => $assoc['po_number'] ?? $assoc['po'] ?? null,
                'style' => $assoc['style'] ?? null,
                'lot_number' => $assoc['lot_number'] ?? $assoc['no_lot'] ?? $assoc['lot'] ?? null,
                'panel_name' => $assoc['panel_name'] ?? $assoc['panel'] ?? null,
                'size' => $assoc['size'] ?? null,
                'sewing_line' => $assoc['sewing_line'] ?? $assoc['line'] ?? null,
                'qty_actual' => (float) $qtyActual,
                'qty_pcs' => is_numeric($assoc['qty_pcs'] ?? $assoc['pcs'] ?? null)
                    ? (float) ($assoc['qty_pcs'] ?? $assoc['pcs'])
                    : null,
                'layer' => is_numeric($assoc['layer'] ?? $assoc['ply'] ?? null)
                    ? (int) ($assoc['layer'] ?? $assoc['ply'])
                    : null,
                'ratio' => $assoc['ratio'] ?? $assoc['rasio'] ?? null,
                'qty_defect' => is_numeric($assoc['qty_defect'] ?? $assoc['defect'] ?? null)
                    ? (float) ($assoc['qty_defect'] ?? $assoc['defect'])
                    : 0,
                'defect_note' => $assoc['defect_note'] ?? $assoc['keterangan_defect'] ?? null,
                'repair_status' => $assoc['repair_status'] ?? null,
                'return_source' => $assoc['return_source'] ?? $assoc['asal_return'] ?? null,
            ];
        }

        fclose($handle);

        return $rows;
    }

    /**
     * Keeps CutPlan status automatically in sync with production progress:
     * - Any production input flips 'planned' -> 'running'
     * - Loading completion (>= daily Plan Hari Ini, or >= remaining BLC if Plan Hari Ini is 0)
     *   automatically flips the matching CutPlan to 'done' (and reverts to 'running' if edited/deleted below target)
     */
    private function syncCutPlanStatusFromLog(ProductionLog $log): void
    {
        $secCode = Section::where('id', $log->section_id)->value('code');
        $logDate = Carbon::parse($log->production_date)->toDateString();

        $matchingPlans = collect();
        if ($log->cut_plan_id) {
            $direct = CutPlan::find($log->cut_plan_id);
            if ($direct) {
                $matchingPlans->push($direct);
            }
        }

        if ($matchingPlans->isEmpty() && (! empty($log->po_number) || ! empty($log->style))) {
            $q = CutPlan::where('plan_date', '<=', $logDate)
                ->orderByDesc('plan_date')
                ->limit(1);

            $q->where(function ($sub) use ($log) {
                if (! empty($log->po_number)) {
                    $sub->orWhere('po_number', $log->po_number);
                }
                if (! empty($log->style)) {
                    $sub->orWhere('style', $log->style);
                }
            });

            $found = $q->first();
            if ($found) {
                $matchingPlans->push($found);
            }
        }

        if ($matchingPlans->isEmpty()) {
            return;
        }

        $loadingSectionId = Section::where('code', 'loading')->value('id');

        foreach ($matchingPlans as $plan) {
            if ($plan->status === 'planned') {
                $plan->update(['status' => 'running']);
            }

            if ($secCode === 'loading' && $loadingSectionId) {
                $planDateStr = Carbon::parse($plan->plan_date)->toDateString();
                $totalLoaded = (float) ProductionLog::where('section_id', $loadingSectionId)
                    ->where('production_date', '>=', $planDateStr)
                    ->where(function ($sub) use ($plan) {
                        $sub->where('cut_plan_id', $plan->id);
                        if (! empty($plan->po_number)) {
                            $sub->orWhere('po_number', $plan->po_number);
                        }
                        if (! empty($plan->style)) {
                            $sub->orWhere('style', $plan->style);
                        }
                    })
                    ->sum('qty_actual');

                $target = $plan->plan_qty_pcs > 0
                    ? (float) $plan->plan_qty_pcs
                    : (float) max(0, (int) $plan->to_cut_qty - (int) $plan->cumm_cut_qty);

                if ($target > 0 && $totalLoaded >= $target) {
                    if ($plan->status !== 'done') {
                        $plan->update(['status' => 'done']);
                    }
                } elseif ($plan->status === 'done' && $totalLoaded < $target) {
                    $plan->update(['status' => 'running']);
                }
            }
        }
    }
}
