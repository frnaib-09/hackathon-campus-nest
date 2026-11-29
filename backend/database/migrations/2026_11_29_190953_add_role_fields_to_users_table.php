<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // admin | teacher | student (see App\Enums\Role)
            $table->string('role', 20)->default('student')->index()->after('email');
            // Student ID or staff/employee ID, as printed on the university card.
            $table->string('university_id', 50)->nullable()->unique()->after('role');
            $table->string('department')->nullable()->after('university_id');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['university_id']);
            $table->dropIndex(['role']);
            $table->dropColumn(['role', 'university_id', 'department']);
        });
    }
};
