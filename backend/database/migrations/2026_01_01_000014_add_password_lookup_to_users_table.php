<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('users', 'password_lookup')) {
            Schema::table('users', function (Blueprint $table) {
                $table->string('password_lookup', 64)->nullable()->index()->after('password');
            });
        }
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex(['password_lookup']);
            $table->dropColumn('password_lookup');
        });
    }
};
