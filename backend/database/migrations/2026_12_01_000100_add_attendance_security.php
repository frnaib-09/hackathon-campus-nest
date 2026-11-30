<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Additive only: per-booking QR tokens, room check-in, device binding and room location.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            // Secret in the booking's QR code. Random, never the booking ID.
            $table->string('attendance_token', 64)->nullable()->unique()->after('status');
            // First valid scan, manual mark or "start session" by the teacher. No check-in → no-show.
            $table->timestamp('checked_in_at')->nullable()->after('attendance_token');
        });

        // Existing bookings get a token too.
        DB::table('bookings')->whereNull('attendance_token')->orderBy('id')->select('id')->chunkById(200, function ($rows) {
            foreach ($rows as $row) {
                DB::table('bookings')->where('id', $row->id)->update(['attendance_token' => Str::random(48)]);
            }
        });

        // Bookings that already have attendance count as checked in.
        DB::table('bookings')->whereNull('checked_in_at')->whereExists(fn ($q) => $q
            ->select(DB::raw(1))->from('attendances')->whereColumn('attendances.booking_id', 'bookings.id'))
            ->update(['checked_in_at' => DB::raw('start_at')]);

        Schema::table('users', function (Blueprint $table) {
            $table->string('device_id', 64)->nullable()->after('batch');
            $table->timestamp('device_bound_at')->nullable()->after('device_id');
        });

        Schema::table('attendances', function (Blueprint $table) {
            $table->string('device_id', 64)->nullable()->after('method');
            $table->decimal('latitude', 10, 7)->nullable()->after('device_id');
            $table->decimal('longitude', 10, 7)->nullable()->after('latitude');
            $table->unsignedInteger('distance_meters')->nullable()->after('longitude');
            // One phone marks one student per booking. Manual rows have no device (NULLs never clash).
            $table->unique(['booking_id', 'device_id']);
        });

        Schema::table('rooms', function (Blueprint $table) {
            $table->decimal('latitude', 10, 7)->nullable()->after('floor');
            $table->decimal('longitude', 10, 7)->nullable()->after('latitude');
            $table->unsignedInteger('radius_meters')->default(50)->after('longitude');
        });
    }

    public function down(): void
    {
        Schema::table('rooms', fn (Blueprint $t) => $t->dropColumn(['latitude', 'longitude', 'radius_meters']));
        Schema::table('attendances', function (Blueprint $t) {
            $t->dropUnique(['booking_id', 'device_id']);
            $t->dropColumn(['device_id', 'latitude', 'longitude', 'distance_meters']);
        });
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['device_id', 'device_bound_at']));
        Schema::table('bookings', function (Blueprint $t) {
            $t->dropUnique(['attendance_token']);
            $t->dropColumn(['attendance_token', 'checked_in_at']);
        });
    }
};
