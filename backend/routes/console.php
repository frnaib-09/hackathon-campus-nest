<?php

use App\Models\Booking;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Approved bookings with no check-in 20 minutes after the start are cancelled, freeing the room.
// Run the scheduler with `php artisan schedule:work` (dev) or a cron calling `schedule:run`.
Artisan::command('bookings:release-no-shows', function () {
    $count = Booking::releaseNoShows();
    $this->info("Cancelled {$count} no-show booking(s).");
})->purpose('Cancel approved bookings nobody checked in to within 20 minutes');

Schedule::command('bookings:release-no-shows')->everyMinute()->withoutOverlapping();
