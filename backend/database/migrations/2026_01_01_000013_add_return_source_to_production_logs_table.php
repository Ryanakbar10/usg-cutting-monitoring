<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('production_logs', 'return_source')) {
            Schema::table('production_logs', function (Blueprint $table) {
                $table->string('return_source', 40)->nullable()->after('repair_status');
            });
        }
    }

    public function down(): void
    {
        Schema::table('production_logs', function (Blueprint $table) {
            $table->dropColumn('return_source');
        });
    }
};
