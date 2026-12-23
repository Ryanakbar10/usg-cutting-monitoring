<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CutPlanController;
use App\Http\Controllers\Api\CuttingOrderController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\ProductionLogController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\SettingsController;
use App\Http\Controllers\Api\TargetController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Route;

// One-time safe database setup endpoint for serverless deploy (idempotent: runs migrations + seeds only if empty)
Route::get('/setup', function () {
    try {
        Artisan::call('migrate', ['--force' => true]);
        $seeded = false;
        if (\App\Models\User::count() === 0) {
            Artisan::call('db:seed', ['--force' => true]);
            $seeded = true;
        }

        return response()->json([
            'status' => 'ok',
            'migrated' => true,
            'seeded_initial_accounts' => $seeded,
            'sections_count' => \App\Models\Section::count(),
            'users_count' => \App\Models\User::count(),
        ]);
    } catch (\Throwable $e) {
        return response()->json([
            'status' => 'error',
            'message' => $e->getMessage(),
        ], 500);
    }
});

// Public read-only monitoring endpoints
Route::get('/meta', [DashboardController::class, 'meta']);
Route::get('/dashboard', [DashboardController::class, 'index']);
Route::get('/sections/{section}/pending-styles', [DashboardController::class, 'sectionPendingStyles']);
Route::get('/production-logs', [ProductionLogController::class, 'index']);
Route::get('/spreading-lots', [ProductionLogController::class, 'spreadingLots']);
Route::get('/reports/run-in-cutting', [ReportController::class, 'runInCutting']);
Route::get('/upload-batches', [ProductionLogController::class, 'batches']);
Route::get('/targets', [TargetController::class, 'index']);
Route::get('/targets/monthly', [TargetController::class, 'monthly']);
Route::get('/cutting-orders', [CuttingOrderController::class, 'index']);
Route::get('/cut-plans', [CutPlanController::class, 'index']);
Route::get('/cut-plans/dates', [CutPlanController::class, 'dates']);

// Auth
Route::post('/auth/login', [AuthController::class, 'login']);

// Protected routes (Login wajib + validasi Leader per Section / Admin di Controller)
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);

    // Production Data Input & Upload (Per-Section Leader Guarded)
    Route::post('/production-logs', [ProductionLogController::class, 'store']);
    Route::put('/production-logs/{productionLog}', [ProductionLogController::class, 'update']);
    Route::delete('/production-logs/{productionLog}', [ProductionLogController::class, 'destroy']);
    Route::post('/production-logs/upload', [ProductionLogController::class, 'upload']);
    Route::delete('/upload-batches/{uploadBatch}', [ProductionLogController::class, 'destroyBatch']);

    // Admin Settings: Targets, Cutting Orders, Cut Plans, Users
    Route::put('/targets', [TargetController::class, 'upsert']);
    Route::post('/targets/bulk', [TargetController::class, 'bulkUpsert']);
    Route::post('/cutting-orders', [CuttingOrderController::class, 'store']);
    Route::delete('/cutting-orders/{cuttingOrder}', [CuttingOrderController::class, 'destroy']);
    Route::post('/cut-plans', [CutPlanController::class, 'store']);
    Route::post('/cut-plans/upload', [CutPlanController::class, 'upload']);
    Route::post('/cut-plans/carry-over', [CutPlanController::class, 'carryOver']);
    Route::put('/cut-plans/{cutPlan}', [CutPlanController::class, 'update']);
    Route::delete('/cut-plans/{cutPlan}', [CutPlanController::class, 'destroy']);
    Route::get('/users', [UserController::class, 'index']);
    Route::post('/users', [UserController::class, 'store']);
    Route::put('/users/{user}/password', [UserController::class, 'updatePassword']);
    Route::delete('/users/{user}', [UserController::class, 'destroy']);

    // Admin Settings: Sections, Shifts, Activity Log & Backup
    Route::get('/settings/sections-shifts', [SettingsController::class, 'sectionsAndShifts']);
    Route::put('/settings/sections/{section}', [SettingsController::class, 'updateSection']);
    Route::post('/settings/shifts', [SettingsController::class, 'storeShift']);
    Route::put('/settings/shifts/{shift}', [SettingsController::class, 'updateShift']);
    Route::get('/settings/activity', [SettingsController::class, 'activity']);
    Route::get('/settings/backup', [SettingsController::class, 'backup']);
});
