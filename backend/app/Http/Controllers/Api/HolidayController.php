<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Holiday;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class HolidayController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Holiday::orderBy('holiday_date');

        if ($request->filled('month')) {
            try {
                $start = Carbon::createFromFormat('!Y-m', (string) $request->query('month'))->startOfMonth();
                $end = $start->copy()->endOfMonth();
                $query->whereBetween('holiday_date', [$start->toDateString(), $end->toDateString()]);
            } catch (\Throwable) {
                // ignore invalid month
            }
        } elseif ($request->filled('year')) {
            $year = (int) $request->query('year');
            if ($year >= 2020 && $year <= 2100) {
                $query->whereBetween('holiday_date', ["{$year}-01-01", "{$year}-12-31"]);
            }
        }

        return response()->json([
            'holidays' => $query->get(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json([
                'message' => 'Hanya Admin Sistem yang dapat mengatur kalender hari libur.',
            ], 403);
        }

        $validated = $request->validate([
            'holiday_date' => ['required', 'date'],
            'name' => ['required', 'string', 'max:120'],
            'type' => ['nullable', 'in:national,company,workday'],
        ]);

        $date = Carbon::parse($validated['holiday_date'])->toDateString();
        $type = $validated['type'] ?? 'national';
        $holiday = Holiday::updateOrCreate(
            ['holiday_date' => $date],
            [
                'name' => trim($validated['name']),
                'type' => $type,
                'created_by' => $request->user()->id,
            ]
        );

        $msg = $type === 'workday'
            ? "Tanggal {$date} diatur sebagai Jadwal Masuk / Lembur ({$holiday->name})."
            : "Hari libur tanggal {$date} ({$holiday->name}) berhasil disimpan.";

        return response()->json([
            'message' => $msg,
            'data' => $holiday,
        ]);
    }

    public function destroy(Request $request, Holiday $holiday): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json([
                'message' => 'Hanya Admin Sistem yang dapat menghapus pengaturan kalender.',
            ], 403);
        }

        $dateStr = Carbon::parse($holiday->holiday_date)->toDateString();
        $name = $holiday->name;
        $wasWorkday = $holiday->type === 'workday';
        $holiday->delete();

        $msg = $wasWorkday
            ? "Jadwal lembur/masuk tanggal {$dateStr} ({$name}) dihapus dan dikembalikan ke status libur normal."
            : "Hari libur tanggal {$dateStr} ({$name}) dihapus dan kembali menjadi hari kerja.";

        return response()->json([
            'message' => $msg,
        ]);
    }
}
