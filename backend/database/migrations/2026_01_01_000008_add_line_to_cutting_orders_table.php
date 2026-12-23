<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cutting_orders', function (Blueprint $table) {
            $table->string('line', 50)->nullable()->after('po_number');
        });
    }

    public function down(): void
    {
        Schema::table('cutting_orders', function (Blueprint $table) {
            $table->dropColumn('line');
        });
    }
};
