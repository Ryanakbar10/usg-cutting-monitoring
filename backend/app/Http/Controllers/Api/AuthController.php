<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;

class AuthController extends Controller
{
    private const MAX_LOGIN_ATTEMPTS = 5;
    private const LOCKOUT_MINUTES = 5;
    private const DECAY_MINUTES = 15;

    public function login(Request $request): JsonResponse
    {
        $ip = substr((string) ($request->ip() ?: 'unknown'), 0, 45);
        $hasRateLimitTable = Schema::hasTable('login_attempts');

        // 1) Check active IP lockout before verifying password (serverless-safe via DB)
        if ($hasRateLimitTable) {
            $record = DB::table('login_attempts')->where('ip_address', $ip)->first();
            if ($record && $record->locked_until) {
                $lockedUntil = Carbon::parse($record->locked_until);
                if ($lockedUntil->isFuture()) {
                    $remainingSec = max(1, (int) now()->diffInSeconds($lockedUntil));
                    $mins = intdiv($remainingSec, 60);
                    $secs = $remainingSec % 60;
                    $waitText = $mins > 0
                        ? "{$mins} menit {$secs} detik"
                        : "{$secs} detik";

                    return response()->json([
                        'message' => "Terlalu banyak percobaan login gagal. Coba lagi dalam {$waitText}.",
                        'retry_after' => $remainingSec,
                    ], 429)->header('Retry-After', (string) $remainingSec);
                }
            }
        }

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
            if ($hasRateLimitTable) {
                return $this->recordFailedLogin($ip);
            }

            return response()->json([
                'message' => 'Password salah. Periksa kembali password Anda.',
            ], 422);
        }

        // Clear failed login attempts upon successful authentication
        if ($hasRateLimitTable) {
            DB::table('login_attempts')->where('ip_address', $ip)->delete();
        }

        // Prune already-expired tokens for this user to keep personal_access_tokens tidy
        $expirationMinutes = (int) config('sanctum.expiration', 480);
        if ($expirationMinutes > 0) {
            $user->tokens()
                ->where('created_at', '<', now()->subMinutes($expirationMinutes))
                ->delete();
        }

        $token = $user->createToken('usg-dashboard-token')->plainTextToken;

        return response()->json([
            'token' => $token,
            'expires_in_minutes' => $expirationMinutes > 0 ? $expirationMinutes : null,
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

    private function recordFailedLogin(string $ip): JsonResponse
    {
        $now = now();
        $existing = DB::table('login_attempts')->where('ip_address', $ip)->first();

        $prevAttempts = 0;
        if ($existing) {
            $expiredLock = $existing->locked_until && Carbon::parse($existing->locked_until)->isPast();
            $decayed = $existing->last_attempt_at
                && Carbon::parse($existing->last_attempt_at)->lt($now->copy()->subMinutes(self::DECAY_MINUTES));

            if (! $expiredLock && ! $decayed) {
                $prevAttempts = (int) $existing->attempts;
            }
        }

        $nextAttempts = $prevAttempts + 1;
        $isLocked = $nextAttempts >= self::MAX_LOGIN_ATTEMPTS;
        $lockedUntil = $isLocked ? $now->copy()->addMinutes(self::LOCKOUT_MINUTES) : null;

        DB::table('login_attempts')->updateOrInsert(
            ['ip_address' => $ip],
            [
                'attempts' => $nextAttempts,
                'locked_until' => $lockedUntil,
                'last_attempt_at' => $now,
                'updated_at' => $now,
                'created_at' => $existing ? $existing->created_at : $now,
            ]
        );

        if ($isLocked) {
            $retrySec = self::LOCKOUT_MINUTES * 60;
            return response()->json([
                'message' => 'Terlalu banyak percobaan login gagal ('.self::MAX_LOGIN_ATTEMPTS.'×). Akses login dikunci sementara selama '.self::LOCKOUT_MINUTES.' menit.',
                'retry_after' => $retrySec,
            ], 429)->header('Retry-After', (string) $retrySec);
        }

        $remaining = self::MAX_LOGIN_ATTEMPTS - $nextAttempts;

        return response()->json([
            'message' => "Password salah. Sisa percobaan: {$remaining}× lagi.",
        ], 422);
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
