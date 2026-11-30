<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // People waiting for a room that was already booked at their time.
        Schema::create('waitlist_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->timestamp('start_at');
            $table->timestamp('end_at');
            // The booking form as sent (title, purpose, attendees…), used to create the booking when offered.
            $table->json('details');
            $table->string('status', 20)->default('waiting')->index(); // waiting | booked | expired | cancelled
            // Set when a no-show released the room to this person.
            $table->foreignId('released_from_booking_id')->nullable()->constrained('bookings')->nullOnDelete();
            $table->foreignId('booking_id')->nullable()->constrained('bookings')->nullOnDelete();
            $table->timestamp('offered_at')->nullable();
            $table->timestamps();

            $table->index(['room_id', 'status', 'start_at']);
        });

        // Laravel database notifications (in-app inbox).
        if (! Schema::hasTable('notifications')) {
            Schema::create('notifications', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('type');
                $table->morphs('notifiable');
                $table->text('data');
                $table->timestamp('read_at')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('waitlist_entries');
        Schema::dropIfExists('notifications');
    }
};
