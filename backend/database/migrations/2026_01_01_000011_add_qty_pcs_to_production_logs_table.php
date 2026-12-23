<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('production_logs', 'qty_pcs')) {
            Schema::table('production_logs', function (Blueprint $table) {
                $table->decimal('qty_pcs', 12, 2)->nullable()->after('qty_actual');
            });
        }
    }

    public function down(): void
    {
        Schema::table('production_logs', function (Blueprint $table) {
            $table->dropColumn('qty_pcs');
        });
    }
};
