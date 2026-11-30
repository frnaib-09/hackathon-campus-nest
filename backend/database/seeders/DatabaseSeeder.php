<?php

namespace Database\Seeders;

use App\Enums\BookingStatus;
use App\Models\Booking;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;

class DatabaseSeeder extends Seeder
{
    /**
     * php artisan migrate:fresh --seed
     *
     * Users and rooms are safe to re-seed (updateOrCreate). Demo bookings are only added
     * when the bookings table is empty, so real data is never duplicated or overwritten.
     */
    public function run(): void
    {
        $this->call([
            UserSeeder::class,
            RoomSeeder::class,
            BookingSeeder::class,
            BookingTypeSeeder::class,
        ]);

        // A class in DEMO-101 starting now, so the QR flow can be tried immediately.
        // Later, run `php artisan demo:session` again for a fresh one (the window is only 10 minutes).
        $running = Booking::whereHas('room', fn ($q) => $q->where('code', 'DEMO-101'))
            ->where('status', BookingStatus::Approved->value)
            ->where('end_at', '>', now()->utc())
            ->exists();
        if (! $running) {
            Artisan::call('demo:session');
            $this->command?->info(trim(Artisan::output()));
        }
    }
}
