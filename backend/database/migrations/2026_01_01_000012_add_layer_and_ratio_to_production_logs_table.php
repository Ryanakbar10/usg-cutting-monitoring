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
            $table->unsignedInteger('layer')->nullable()->after('qty_pcs');
            $table->string('ratio', 100)->nullable()->after('layer');
        });
    }

    public function down(): void
    {
        Schema::table('production_logs', function (Blueprint $table) {
            $table->dropColumn(['layer', 'ratio']);
            $table->string('size', 30)->nullable()->change();
        });
    }
};
