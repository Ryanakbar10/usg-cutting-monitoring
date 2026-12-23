<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cut_plans', function (Blueprint $table) {
            $table->string('alloc', 30)->nullable()->after('buyer');
            $table->string('product_type', 20)->nullable()->after('alloc');
            $table->string('special_process', 255)->nullable()->after('color');
            $table->date('pcd_date')->nullable()->after('plan_qty_pcs');
            $table->date('delivery_date')->nullable()->after('pcd_date');
            $table->string('delivery_status', 30)->nullable()->after('delivery_date');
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
