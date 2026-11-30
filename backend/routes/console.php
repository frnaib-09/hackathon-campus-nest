<?php

use App\Models\Booking;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Approved bookings with no check-in ATTENDANCE_NO_SHOW_MINUTES (default 15) after the start are
// cancelled, the room is released and offered to the waitlist. Run the scheduler with
// `php artisan schedule:work` (dev) or a cron calling `php artisan schedule:run` every minute.
// API requests also run this lazily, so it works even without a cron worker.
Artisan::command('bookings:release-no-shows', function () {
    $count = Booking::releaseNoShows();
    $this->info("Cancelled {$count} no-show booking(s).");
})->purpose('Cancel approved bookings nobody checked in to, and offer the room to the waitlist');

Schedule::command('bookings:release-no-shows')->everyMinute()->withoutOverlapping();
