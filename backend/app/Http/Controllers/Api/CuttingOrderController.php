<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CuttingOrder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CuttingOrderController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(
            CuttingOrder::orderByDesc('id')->get()
        );
    }

    public function store(Request $request): JsonResponse
    {
        if (! $request->user()->isAdmin() && ! $request->user()->canManagePlanning()) {
            return response()->json(['message' => 'Hanya Admin / Petugas PPIC yang dapat menambah PO/Cutting Order.'], 403);
        }

        $validated = $request->validate([
            'po_number' => ['required', 'string', 'max:100'],
            'line' => ['nullable', 'string', 'max:50'],
            'style' => ['required', 'string', 'max:100'],
            'buyer' => ['nullable', 'string', 'max:100'],
            'color' => ['nullable', 'string', 'max:80'],
            'target_pcs' => ['required', 'integer', 'min:0'],
            'status' => ['nullable', 'in:active,completed,cancelled'],
        ]);

        $order = CuttingOrder::create([
            ...$validated,
            'status' => $validated['status'] ?? 'active',
        ]);

        return response()->json([
            'message' => 'Cutting Order berhasil ditambahkan.',
            'data' => $order,
        ], 201);
    }

    public function destroy(Request $request, CuttingOrder $cuttingOrder): JsonResponse
    {
        if (! $request->user()->isAdmin() && ! $request->user()->canManagePlanning()) {
            return response()->json(['message' => 'Hanya Admin / Petugas PPIC yang dapat menghapus Cutting Order.'], 403);
        }

        $cuttingOrder->delete();

        return response()->json(['message' => 'Cutting Order berhasil dihapus.']);
    }
}
