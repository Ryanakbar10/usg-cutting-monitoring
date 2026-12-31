<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('operators') && ! Schema::hasColumn('operators', 'special_role')) {
            Schema::table('operators', function (Blueprint $table) {
                $table->string('special_role', 60)->nullable()->after('nik');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('operators') && Schema::hasColumn('operators', 'special_role')) {
            Schema::table('operators', function (Blueprint $table) {
                $table->dropColumn('special_role');
            });
        }
    }
};
