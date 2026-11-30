<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Additive only: booking type, expected vs actual attendees and the over-declared flag.
 * Existing rows are back-filled from `purpose` and `attendees`; nothing is dropped.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->string('booking_type', 20)->default('other')->index()->after('purpose'); // class | meeting | club_event | other
            $table->unsignedInteger('expected_attendees')->nullable()->after('attendees');
            // Classes: number of attendance records. Other types: reported by the organizer after the end.
            $table->unsignedInteger('actual_attendees')->nullable()->after('expected_attendees');
            $table->timestamp('actual_reported_at')->nullable()->after('actual_attendees');
            // actual < 50% of expected
            $table->boolean('over_declared')->default(false)->index()->after('actual_reported_at');
        });

        DB::table('bookings')->update(['expected_attendees' => DB::raw('attendees')]);
        DB::table('bookings')->whereIn('purpose', ['class', 'lab', 'exam'])->update(['booking_type' => 'class']);
        DB::table('bookings')->whereIn('purpose', ['meeting', 'study_group'])->update(['booking_type' => 'meeting']);
        DB::table('bookings')->where('purpose', 'event')->update(['booking_type' => 'club_event']);
    }

    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropIndex(['booking_type']);
            $table->dropIndex(['over_declared']);
            $table->dropColumn(['booking_type', 'expected_attendees', 'actual_attendees', 'actual_reported_at', 'over_declared']);
        });
    }
};
