<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('sections', 'scope')) {
            Schema::table('sections', function (Blueprint $table) {
                $table->string('scope', 20)->default('production')->after('is_active');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('sections', 'scope')) {
            Schema::table('sections', function (Blueprint $table) {
                $table->dropColumn('scope');
            });
        }
    }
};
