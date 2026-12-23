<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('operators')) {
            Schema::create('operators', function (Blueprint $table) {
                $table->id();
                $table->foreignId('section_id')->constrained('sections')->cascadeOnDelete();
                $table->string('name', 120);
                $table->string('nik', 50)->nullable();
                $table->boolean('is_active')->default(true);
                $table->unsignedInteger('sort_order')->default(0);
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->index(['section_id', 'is_active']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('operators');
    }
};
