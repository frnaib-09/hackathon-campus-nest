<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Students only, e.g. "CSE-52". Batchmates share the same value.
            $table->string('batch', 30)->nullable()->index()->after('department');
        });

        Schema::table('bookings', function (Blueprint $table) {
            // For purpose = class: whose class it is. That teacher can see and cancel the booking.
            $table->foreignId('teacher_id')->nullable()->after('user_id')->constrained('users')->nullOnDelete();
            // The booker's batch at booking time, so batchmates can see each other's bookings.
            $table->string('batch', 30)->nullable()->index()->after('teacher_id');
            // Who cancelled it. Null on a cancelled booking = cancelled automatically (no check-in).
            $table->foreignId('cancelled_by')->nullable()->after('cancelled_at')->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropConstrainedForeignId('cancelled_by');
            $table->dropIndex(['batch']);
            $table->dropColumn('batch');
            $table->dropConstrainedForeignId('teacher_id');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex(['batch']);
            $table->dropColumn('batch');
        });
    }
};
