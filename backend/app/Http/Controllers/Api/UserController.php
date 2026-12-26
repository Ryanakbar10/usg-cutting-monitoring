<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Admin yang dapat mengakses daftar akun.'], 403);
        }

        return response()->json(
            User::with('section')->orderBy('role')->orderBy('section_id')->get()
        );
    }

    public function store(Request $request): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Admin yang dapat menambah akun.'], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'unique:users,email'],
            'password' => ['required', 'string', 'min:4'],
            'role' => ['required', 'in:admin,manager,ppic,leader,attendance_leader'],
            'section_id' => ['nullable', 'exists:sections,id'],
            'employee_code' => ['nullable', 'string', 'max:50'],
        ]);

        if ($validated['role'] === 'attendance_leader' && empty($validated['section_id'])) {
            return response()->json([
                'message' => 'Pilih Section untuk akun Leader Absensi.',
            ], 422);
        }

        $lookup = User::makePasswordLookup($validated['password']);
        $passwordTaken = User::where('password_lookup', $lookup)->exists()
            || User::whereNull('password_lookup')->get()->contains(
                fn (User $existing) => Hash::check($validated['password'], $existing->password)
            );

        if ($passwordTaken) {
            return response()->json([
                'message' => 'Sandi sudah digunakan oleh akun lain. Gunakan sandi unik untuk setiap akun.',
            ], 422);
        }

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => Hash::make($validated['password']),
            'password_lookup' => $lookup,
            'role' => $validated['role'],
            'section_id' => $validated['role'] === 'attendance_leader' ? (int) $validated['section_id'] : null,
            'employee_code' => $validated['employee_code'] ?? null,
        ]);

        return response()->json([
            'message' => 'Akun berhasil dibuat.',
            'data' => $user->load('section'),
        ], 201);
    }

    public function updatePassword(Request $request, User $user): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Admin yang dapat mengubah sandi akun.'], 403);
        }

        $validated = $request->validate([
            'password' => ['required', 'string', 'min:4'],
        ]);

        $lookup = User::makePasswordLookup($validated['password']);
        $passwordTaken = User::where('id', '!=', $user->id)
            ->where('password_lookup', $lookup)
            ->exists()
            || User::where('id', '!=', $user->id)
                ->whereNull('password_lookup')
                ->get()
                ->contains(fn (User $existing) => Hash::check($validated['password'], $existing->password));

        if ($passwordTaken) {
            return response()->json([
                'message' => 'Sandi sudah digunakan oleh akun lain. Gunakan sandi unik untuk setiap akun.',
            ], 422);
        }

        $user->update([
            'password' => Hash::make($validated['password']),
            'password_lookup' => $lookup,
        ]);

        return response()->json([
            'message' => "Sandi untuk {$user->name} berhasil diperbarui.",
        ]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Hanya Admin yang dapat menghapus akun.'], 403);
        }

        if ($request->user()->id === $user->id) {
            return response()->json(['message' => 'Tidak dapat menghapus akun Anda sendiri.'], 422);
        }

        $user->delete();

        return response()->json(['message' => 'Akun berhasil dihapus.']);
    }
}
