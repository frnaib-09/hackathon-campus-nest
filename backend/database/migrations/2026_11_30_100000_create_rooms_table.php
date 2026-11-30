<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rooms', function (Blueprint $table) {
            $table->id();
            $table->string('code', 30)->unique();          // e.g. SB-101, printed on the door
            $table->string('name');
            $table->string('type', 50);                    // Lecture hall, Lab, Seminar room…
            $table->string('building');
            $table->integer('floor')->default(0);
            $table->unsignedInteger('capacity')->index();
            $table->json('features')->nullable();          // ["projector","whiteboard",…]
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true);   // false = closed / under maintenance
            $table->string('qr_token', 64)->unique();      // secret inside the door QR code, used for check-in
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rooms');
    }
};
