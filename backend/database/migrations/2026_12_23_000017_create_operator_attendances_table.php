<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('operator_attendances')) {
            Schema::create('operator_attendances', function (Blueprint $table) {
                $table->id();
                $table->foreignId('operator_id')->constrained('operators')->cascadeOnDelete();
                $table->foreignId('section_id')->constrained('sections')->cascadeOnDelete();
                $table->date('attendance_date');
                $table->string('status', 10); // H, S, CT, P, DR, H2, A, SL
                $table->string('notes', 255)->nullable();
                $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->unique(['operator_id', 'attendance_date'], 'operator_attendance_unique');
                $table->index(['section_id', 'attendance_date']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('operator_attendances');
    }
};
