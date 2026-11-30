<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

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
        ]);
    }
}
