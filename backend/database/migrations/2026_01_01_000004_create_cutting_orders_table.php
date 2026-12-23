<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cutting_orders', function (Blueprint $table) {
            $table->id();
            $table->string('po_number', 100)->index();
            $table->string('style', 100);
            $table->string('buyer', 100)->nullable();
            $table->string('color', 80)->nullable();
            $table->unsignedInteger('target_pcs')->default(0);
            $table->string('status', 30)->default('active');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cutting_orders');
    }
};
