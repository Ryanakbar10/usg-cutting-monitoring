<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('role', 30)->default('leader')->after('password');
            $table->foreignId('section_id')->nullable()->after('role')->constrained('sections')->nullOnDelete();
            $table->string('employee_code', 50)->nullable()->after('section_id');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('section_id');
            $table->dropColumn(['role', 'employee_code']);
        });
    }
};
