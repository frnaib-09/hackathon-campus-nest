<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bookings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            // Stored in UTC. Any start/end the user picks: there are no fixed slots.
            $table->dateTime('start_at');
            $table->dateTime('end_at');
            $table->string('purpose', 30);                 // App\Enums\BookingPurpose
            $table->string('title');
            $table->text('reason');
            $table->unsignedInteger('attendees')->default(1);
            $table->string('course_code', 30)->nullable();
            $table->string('contact_phone', 30)->nullable();
            $table->string('status', 20)->default('pending'); // App\Enums\BookingStatus
            $table->text('admin_note')->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('cancel_reason')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamps();

            $table->index(['room_id', 'status', 'start_at', 'end_at']);
            $table->index(['user_id', 'start_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bookings');
    }
};
