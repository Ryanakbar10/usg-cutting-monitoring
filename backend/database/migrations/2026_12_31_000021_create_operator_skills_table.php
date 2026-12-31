<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('operator_skills')) {
            Schema::create('operator_skills', function (Blueprint $table) {
                $table->id();
                $table->foreignId('operator_id')->constrained('operators')->cascadeOnDelete();
                $table->string('skill_code', 32);
                $table->unsignedTinyInteger('level')->default(0); // 0=Belum, 1=Belajar, 2=Menguasai, 3=Mahir
                $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->unique(['operator_id', 'skill_code'], 'operator_skill_unique');
                $table->index(['skill_code', 'level']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('operator_skills');
    }
};
