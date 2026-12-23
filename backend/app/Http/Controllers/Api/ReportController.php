<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CuttingOrder;
use App\Models\ProductionLog;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    /**
     * Aggregated data for "LAPORAN PRODUKSI: RUN IN CUTTING" PDF & preview:
     * - A. Ringkasan per Style (Line, Buyer, Style, Section Totals, Lot Count)
     * - B. Rincian per Lot (Line, Style, Tanggal, Lot, Section Totals)
     */
    public function runInCutting(Request $request): JsonResponse
    {
        $date = $request->query('date');
        $dateFrom = $request->query('date_from');
        $dateTo = $request->query('date_to');
        $lineFilter = $request->query('line');
        $search = $request->query('search');

        $query = ProductionLog::with(['section', 'cuttingOrder'])
            ->orderBy('production_date')
            ->orderBy('style')
            ->orderBy('lot_number');

        if ($date) {
            $query->where('production_date', $date);
        } else {
            if ($dateFrom) {
                $query->where('production_date', '>=', $dateFrom);
            }
            if ($dateTo) {
                $query->where('production_date', '<=', $dateTo);
            }
        }

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('po_number', 'like', "%{$search}%")
                    ->orWhere('style', 'like', "%{$search}%")
                    ->orWhere('lot_number', 'like', "%{$search}%")
                    ->orWhere('panel_name', 'like', "%{$search}%");
            });
        }

        $logs = $query->get();

        // Lookup fallback map from CuttingOrders by po_number & style
        $orders = CuttingOrder::all();
        $ordersByPo = $orders->keyBy('po_number');
        $ordersByStyle = $orders->keyBy('style');

        $sectionKeys = [
            'spreading',
            'cutting',
            'numbering',
            'repinning',
            'check_replace',
            'fuse',
            'loading',
        ];

        $emptySections = array_fill_keys($sectionKeys, 0.0);

        $styleGroups = [];
        $lotGroups = [];

        foreach ($logs as $log) {
            $secCode = $log->section?->code;
            if (! $secCode || ! in_array($secCode, $sectionKeys, true)) {
                continue;
            }

            $order = $log->cuttingOrder
                ?? ($log->po_number ? $ordersByPo->get($log->po_number) : null)
                ?? ($log->style ? $ordersByStyle->get($log->style) : null);

            $line = $log->sewing_line ?: ($order?->line ?: '-');
            $buyer = $order?->buyer ?: '-';
            $style = $log->style ?: ($order?->style ?: ($log->po_number ?: '-'));
            $lot = $log->lot_number ?: '-';
            $prodDate = Carbon::parse($log->production_date)->toDateString();

            if ($lineFilter && strcasecmp(trim($line), trim($lineFilter)) !== 0) {
                continue;
            }

            // A. Ringkasan per Style key: line + buyer + style
            $styleKey = "{$line}|{$buyer}|{$style}";
            if (! isset($styleGroups[$styleKey])) {
                $styleGroups[$styleKey] = [
                    'line' => $line,
                    'buyer' => $buyer,
                    'style' => $style,
                    'sections' => $emptySections,
                    'lots' => [],
                ];
            }
            $valueForReport = ($secCode === 'spreading' && $log->qty_pcs !== null && (float) $log->qty_pcs > 0)
                ? (float) $log->qty_pcs
                : (float) $log->qty_actual;

            $styleGroups[$styleKey]['sections'][$secCode] += $valueForReport;
            if ($lot !== '-') {
                $styleGroups[$styleKey]['lots'][$lot] = true;
            }

            // B. Rincian per Lot key: line + style + date + lot
            $lotKey = "{$line}|{$style}|{$prodDate}|{$lot}";
            if (! isset($lotGroups[$lotKey])) {
                $lotGroups[$lotKey] = [
                    'line' => $line,
                    'style' => $style,
                    'production_date' => $prodDate,
                    'lot_number' => $lot,
                    'sections' => $emptySections,
                ];
            }
            $lotGroups[$lotKey]['sections'][$secCode] += $valueForReport;
        }

        // Format Table A rows + Grand Totals
        $totals = $emptySections;
        $summaryByStyle = [];
        foreach ($styleGroups as $g) {
            $secRounded = [];
            foreach ($sectionKeys as $k) {
                $val = round($g['sections'][$k], 2);
                $secRounded[$k] = $val;
                $totals[$k] += $val;
            }
            $summaryByStyle[] = [
                'line' => $g['line'],
                'buyer' => $g['buyer'],
                'style' => $g['style'],
                ...$secRounded,
                'lot_count' => count($g['lots']),
            ];
        }

        foreach ($sectionKeys as $k) {
            $totals[$k] = round($totals[$k], 2);
        }

        // Sort cleanly by Line then Style
        usort($summaryByStyle, fn ($a, $b) => [$a['line'], $a['style']] <=> [$b['line'], $b['style']]);

        // Format Table B rows
        $detailsByLot = [];
        foreach ($lotGroups as $g) {
            $secRounded = [];
            foreach ($sectionKeys as $k) {
                $secRounded[$k] = round($g['sections'][$k], 2);
            }
            $detailsByLot[] = [
                'line' => $g['line'],
                'style' => $g['style'],
                'production_date' => $g['production_date'],
                'lot_number' => $g['lot_number'],
                ...$secRounded,
            ];
        }

        usort(
            $detailsByLot,
            fn ($a, $b) => [$a['line'], $a['style'], $a['production_date'], $a['lot_number']]
                <=> [$b['line'], $b['style'], $b['production_date'], $b['lot_number']]
        );

        return response()->json([
            'meta' => [
                'date' => $date,
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
                'line' => $lineFilter ?: 'All Lines',
                'style_count' => count($summaryByStyle),
                'lot_count' => count($detailsByLot),
                'generated_at' => Carbon::now('Asia/Jakarta')->toIso8601String(),
            ],
            'summary_by_style' => $summaryByStyle,
            'totals' => $totals,
            'details_by_lot' => $detailsByLot,
        ]);
    }
}
