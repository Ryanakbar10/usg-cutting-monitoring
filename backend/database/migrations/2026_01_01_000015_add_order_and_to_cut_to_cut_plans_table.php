<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('cut_plans', 'order_qty')) {
            Schema::table('cut_plans', function (Blueprint $table) {
                $table->unsignedInteger('order_qty')->default(0)->after('special_process');
            });
        }
        if (! Schema::hasColumn('cut_plans', 'to_cut_qty')) {
            Schema::table('cut_plans', function (Blueprint $table) {
                $table->unsignedInteger('to_cut_qty')->default(0)->after('order_qty');
            });
        }
        if (! Schema::hasColumn('cut_plans', 'cumm_cut_qty')) {
            Schema::table('cut_plans', function (Blueprint $table) {
                $table->unsignedInteger('cumm_cut_qty')->default(0)->after('to_cut_qty');
            });
        }
    }

    public function down(): void
    {
        Schema::table('cut_plans', function (Blueprint $table) {
            $table->dropColumn(['order_qty', 'to_cut_qty', 'cumm_cut_qty']);
        });
    }
};
