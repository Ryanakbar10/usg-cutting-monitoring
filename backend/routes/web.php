<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'app' => 'PT Ungaran Sari Garments — Cutting Monitoring API (Dress 2)',
        'status' => 'ok',
    ]);
});
