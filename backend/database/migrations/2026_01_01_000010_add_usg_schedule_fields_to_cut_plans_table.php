<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cut_plans', function (Blueprint $table) {
            if (! Schema::hasColumn('cut_plans', 'alloc')) {
                $table->string('alloc', 30)->nullable()->after('buyer');
            }
            if (! Schema::hasColumn('cut_plans', 'product_type')) {
                $table->string('product_type', 20)->nullable()->after('alloc');
            }
            if (! Schema::hasColumn('cut_plans', 'special_process')) {
                $table->string('special_process', 255)->nullable()->after('color');
            }
            if (! Schema::hasColumn('cut_plans', 'pcd_date')) {
                $table->date('pcd_date')->nullable()->after('plan_qty_pcs');
            }
            if (! Schema::hasColumn('cut_plans', 'delivery_date')) {
                $table->date('delivery_date')->nullable()->after('pcd_date');
            }
            if (! Schema::hasColumn('cut_plans', 'delivery_status')) {
                $table->string('delivery_status', 30)->nullable()->after('delivery_date');
            }
        });
    }

    public function down(): void
    {
        Schema::table('cut_plans', function (Blueprint $table) {
            $table->dropColumn([
                'alloc',
                'product_type',
                'special_process',
                'pcd_date',
                'delivery_date',
                'delivery_status',
            ]);
        });
    }
};
