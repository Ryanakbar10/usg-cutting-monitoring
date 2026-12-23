<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['nullable', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = null;

        if (! empty($credentials['email'])) {
            $candidate = User::with('section')->where('email', $credentials['email'])->first();
            if ($candidate && Hash::check($credentials['password'], $candidate->password)) {
                $user = $candidate;
            }
        } else {
            $lookup = User::makePasswordLookup($credentials['password']);
            $matches = User::with('section')
                ->where('password_lookup', $lookup)
                ->get()
                ->filter(fn (User $u) => Hash::check($credentials['password'], $u->password))
                ->values();

            // Fallback for any legacy users without password_lookup populated yet
            if ($matches->isEmpty()) {
                $matches = User::with('section')
                    ->whereNull('password_lookup')
                    ->get()
                    ->filter(fn (User $u) => Hash::check($credentials['password'], $u->password))
                    ->values();

                if ($matches->count() === 1) {
                    $matches->first()->update(['password_lookup' => $lookup]);
                }
            }

            if ($matches->count() > 1) {
                return response()->json([
                    'message' => 'Sandi dipakai oleh lebih dari satu akun. Jalankan php artisan db:seed agar tiap section memiliki sandi unik.',
                ], 422);
            }

            $user = $matches->first();
        }

        if (! $user) {
            return response()->json([
                'message' => 'Sandi salah. Periksa kembali sandi akses Anda.',
            ], 422);
        }

        $token = $user->createToken('usg-dashboard-token')->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'employee_code' => $user->employee_code,
                'section_id' => $user->section_id,
                'section' => $user->section,
            ],
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load('section');

        return response()->json([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'employee_code' => $user->employee_code,
                'section_id' => $user->section_id,
                'section' => $user->section,
            ],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json([
            'message' => 'Berhasil keluar dari sesi.',
        ]);
    }
}
