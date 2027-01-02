<?php

use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CutPlanController;
use App\Http\Controllers\Api\CuttingOrderController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\HolidayController;
use App\Http\Controllers\Api\ProductionLogController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\SettingsController;
use App\Http\Controllers\Api\SkillMatrixController;
use App\Http\Controllers\Api\TargetController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;

// Protected database setup/migration endpoint (Admin Bearer token OR optional SETUP_SECRET header only)
Route::get('/setup', function (Request $request) {
    $setupSecret = (string) env('SETUP_SECRET', '');
    $providedSecret = (string) $request->header('X-Setup-Secret', '');
    $hasValidSecret = $setupSecret !== '' && hash_equals($setupSecret, $providedSecret);
    $authUser = $request->user('sanctum');
    $isAdminUser = $authUser && $authUser->isAdmin();

    if (! $isAdminUser && ! $hasValidSecret) {
        return response()->json([
            'message' => 'Endpoint setup dilindungi. Hanya Admin Sistem yang dapat mengaksesnya.',
        ], 403);
    }

    try {
        // Recover cleanly if a previous serverless invocation timed out right after CREATE TABLE
        if (Schema::hasTable('migrations')) {
            $tableToMigration = [
                'sections' => '2026_01_01_000001_create_sections_table',
                'shifts' => '2026_01_01_000003_create_shifts_table',
                'cutting_orders' => '2026_01_01_000004_create_cutting_orders_table',
                'daily_targets' => '2026_01_01_000005_create_daily_targets_table',
                'upload_batches' => '2026_01_01_000006_create_upload_batches_table',
                'production_logs' => '2026_01_01_000007_create_production_logs_table',
                'cut_plans' => '2026_01_01_000009_create_cut_plans_table',
                'personal_access_tokens' => '2026_12_19_020518_create_personal_access_tokens_table',
                'operators' => '2026_12_23_000016_create_operators_table',
                'operator_attendances' => '2026_12_23_000017_create_operator_attendances_table',
                'holidays' => '2026_12_28_000019_create_holidays_table',
                'operator_skills' => '2026_12_31_000021_create_operator_skills_table',
                'login_attempts' => '2027_01_02_000022_create_login_attempts_table',
            ];
            foreach ($tableToMigration as $table => $migration) {
                if (Schema::hasTable($table) && DB::table('migrations')->where('migration', $migration)->doesntExist()) {
                    DB::table('migrations')->insert(['migration' => $migration, 'batch' => 1]);
                }
            }
        }

        Artisan::call('migrate', ['--force' => true]);
        $seeded = false;
        if (\App\Models\User::count() === 0) {
            Artisan::call('db:seed', ['--force' => true]);
            $seeded = true;
        }
        $addedLeaders = \Database\Seeders\DatabaseSeeder::seedAttendanceLeaders();
        $seededHolidays = \Database\Seeders\DatabaseSeeder::seedDefaultHolidays();

        return response()->json([
            'status' => 'ok',
            'migrated' => true,
            'seeded_initial_accounts' => $seeded,
            'added_attendance_leaders' => $addedLeaders,
            'seeded_holidays' => $seededHolidays,
            'holidays_count' => Schema::hasTable('holidays') ? \App\Models\Holiday::count() : 0,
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
Route::get('/attendance/operators', [AttendanceController::class, 'operators']);
Route::get('/attendance/daily', [AttendanceController::class, 'daily']);
Route::get('/attendance/monthly', [AttendanceController::class, 'monthly']);
Route::get('/attendance/monthly-summary', [AttendanceController::class, 'monthlySummary']);
Route::get('/attendance/analytics', [AttendanceController::class, 'analytics']);
Route::get('/skill-matrix', [SkillMatrixController::class, 'index']);
Route::get('/holidays', [HolidayController::class, 'index']);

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

    // Operator Attendance & Master Operator (Leader Absensi per Section & Admin)
    Route::post('/attendance/operators', [AttendanceController::class, 'storeOperator']);
    Route::post('/attendance/operators/bulk', [AttendanceController::class, 'bulkStoreOperators']);
    Route::post('/attendance/operators/bulk-delete', [AttendanceController::class, 'bulkDestroyOperators']);
    Route::put('/attendance/operators/{operator}', [AttendanceController::class, 'updateOperator']);
    Route::delete('/attendance/operators/{operator}', [AttendanceController::class, 'destroyOperator']);
    Route::post('/attendance/daily', [AttendanceController::class, 'saveDaily']);

    // Operator Skill Matrix (Leader per Section & Admin)
    Route::post('/skill-matrix', [SkillMatrixController::class, 'save']);

    // Holiday Calendar (Admin)
    Route::post('/holidays', [HolidayController::class, 'store']);
    Route::delete('/holidays/{holiday}', [HolidayController::class, 'destroy']);
});
