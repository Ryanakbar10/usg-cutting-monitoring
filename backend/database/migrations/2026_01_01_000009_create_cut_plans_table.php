<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cut_plans', function (Blueprint $table) {
            $table->id();
            $table->date('plan_date')->index();
            $table->foreignId('shift_id')->constrained('shifts')->cascadeOnDelete();
            $table->foreignId('cutting_order_id')->nullable()->constrained('cutting_orders')->nullOnDelete();
            $table->string('line', 50)->nullable();
            $table->string('buyer', 100)->nullable();
            $table->string('po_number', 100)->index();
            $table->string('style', 150)->index();
            $table->string('color', 80)->nullable();
            $table->decimal('plan_qty_yds', 12, 2)->default(0);
            $table->unsignedInteger('plan_qty_pcs')->default(0);
            $table->boolean('need_fuse')->default(false);
            $table->boolean('need_repinning')->default(false);
            $table->string('panels', 255)->nullable();
            $table->string('status', 30)->default('running'); // planned, running, done
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['plan_date', 'status'], 'cut_plans_date_status_idx');
        });

        Schema::table('production_logs', function (Blueprint $table) {
            $table->foreignId('cut_plan_id')->nullable()->after('cutting_order_id')->constrained('cut_plans')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('production_logs', function (Blueprint $table) {
            $table->dropConstrainedForeignId('cut_plan_id');
        });

        Schema::dropIfExists('cut_plans');
    }
};
