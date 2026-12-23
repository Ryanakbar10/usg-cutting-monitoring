<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('production_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('section_id')->constrained('sections')->cascadeOnDelete();
            $table->foreignId('shift_id')->constrained('shifts')->cascadeOnDelete();
            $table->foreignId('cutting_order_id')->nullable()->constrained('cutting_orders')->nullOnDelete();
            $table->foreignId('upload_batch_id')->nullable()->constrained('upload_batches')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->date('production_date');
            $table->time('recorded_time');
            $table->string('po_number', 100)->nullable()->index();
            $table->string('style', 100)->nullable();
            $table->string('lot_number', 100)->nullable()->index();
            $table->string('panel_name', 100)->nullable();
            $table->string('size', 30)->nullable();
            $table->string('sewing_line', 50)->nullable();
            $table->decimal('qty_actual', 12, 2)->default(0);
            $table->decimal('qty_defect', 12, 2)->default(0);
            $table->string('defect_note', 255)->nullable();
            $table->string('repair_status', 30)->nullable();
            $table->timestamps();

            $table->index(['production_date', 'shift_id', 'section_id'], 'prod_logs_date_shift_section_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('production_logs');
    }
};
