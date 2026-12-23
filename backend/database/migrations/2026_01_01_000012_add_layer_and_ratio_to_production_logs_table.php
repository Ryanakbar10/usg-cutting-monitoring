<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('production_logs', function (Blueprint $table) {
            $table->string('size', 100)->nullable()->change();
        });
        if (! Schema::hasColumn('production_logs', 'layer')) {
            Schema::table('production_logs', function (Blueprint $table) {
                $table->unsignedInteger('layer')->nullable()->after('qty_pcs');
            });
        }
        if (! Schema::hasColumn('production_logs', 'ratio')) {
            Schema::table('production_logs', function (Blueprint $table) {
                $table->string('ratio', 100)->nullable()->after('layer');
            });
        }
    }

    public function down(): void
    {
        Schema::table('production_logs', function (Blueprint $table) {
            $table->dropColumn(['layer', 'ratio']);
            $table->string('size', 30)->nullable()->change();
        });
    }
};
