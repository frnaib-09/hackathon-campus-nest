<?php

namespace App\Console\Commands;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\Room;
use App\Models\User;
use App\Models\WaitlistEntry;
use Illuminate\Console\Command;

/**
 * php artisan demo:session
 *
 * Creates an approved class for the demo teacher that starts right now (QR window open), plus a
 * waitlist entry from a student for the same room and time, so the whole flow can be shown live:
 * scan → window closes → manual mark, or no scan → auto-cancel → waitlist notification.
 */
class DemoSession extends Command
{
    protected $signature = 'demo:session
        {--room=DEMO-101 : Room code}
        {--minutes=60 : Length of the session}
        {--ago=0 : Start the session this many minutes ago (e.g. 16 = already a no-show, to demo the waitlist)}
        {--teacher=teacher@campusnest.test : Teacher email}
        {--waitlist=rafiul@campusnest.test : Student who waits for the room (empty to skip)}
        {--reset-devices : Unbind every student device (fresh demo)}';

    protected $description = 'Create a class starting now, with a waitlist entry, for testing the QR attendance flow';

    public function handle(): int
    {
        $room = Room::where('code', $this->option('room'))->first();
        $teacher = User::where('email', $this->option('teacher'))->first();
        if (! $room || ! $teacher) {
            $this->error('Room or teacher not found. Run `php artisan db:seed` first.');

            return self::FAILURE;
        }

        if ($this->option('reset-devices')) {
            User::where('role', 'student')->update(['device_id' => null, 'device_bound_at' => null]);
            $this->info('All student devices unbound.');
        }

        $start = now()->utc()->second(0)->subMinutes((int) $this->option('ago'));
        $end = $start->copy()->addMinutes((int) $this->option('minutes'));

        // Free the room for the demo slot.
        $room->conflictingBookings($start, $end)->update([
            'status' => BookingStatus::Cancelled->value,
            'cancel_reason' => 'Cleared for the demo session.',
            'cancelled_at' => now(),
        ]);

        $booking = Booking::create([
            'room_id' => $room->id,
            'user_id' => $teacher->id,
            'teacher_id' => $teacher->id,
            'start_at' => $start,
            'end_at' => $end,
            'purpose' => 'class',
            'title' => 'CSE 499 · Demo class',
            'reason' => 'Live demo of QR attendance, no-show release and the waitlist.',
            'attendees' => min(30, $room->capacity),
            'course_code' => 'CSE499',
            'status' => BookingStatus::Approved,
            'reviewed_at' => now(),
            'admin_note' => 'Demo session.',
        ]);

        $waiter = $this->option('waitlist') ? User::where('email', $this->option('waitlist'))->first() : null;
        // Re-running the command must not stack duplicate waitlist entries.
        if ($waiter) {
            WaitlistEntry::where('user_id', $waiter->id)->where('room_id', $room->id)->where('status', WaitlistEntry::WAITING)
                ->update(['status' => WaitlistEntry::CANCELLED]);
        }
        if ($waiter) {
            WaitlistEntry::create([
                'room_id' => $room->id,
                'user_id' => $waiter->id,
                'start_at' => $start,
                'end_at' => $end,
                'status' => WaitlistEntry::WAITING,
                'details' => [
                    'purpose' => 'study_group',
                    'title' => 'Project team meeting (waitlist)',
                    'reason' => 'Waiting for this room in case the class does not happen.',
                    'attendees' => 6,
                    'batch' => $waiter->batch,
                ],
            ]);
        }

        $this->info("Booking #{$booking->id} \"{$booking->title}\" in {$room->name}: {$start->toDateTimeString()} – {$end->toDateTimeString()} UTC");
        $this->line('QR window closes at '.$booking->attendanceWindowClosesAt()->toDateTimeString().' UTC; auto-cancel at '
            .$start->copy()->addMinutes(Booking::noShowMinutes())->toDateTimeString().' UTC if nobody checks in.');
        $this->line("Teacher: sign in as {$teacher->email}, open Attendance, then this session to show the QR.");
        $this->line("Check-in URL: {$booking->checkInUrl()}");
        if ($waiter) {
            $this->line("Waitlist: {$waiter->email} gets the room (and a notification) if this class is a no-show.");
        }

        return self::SUCCESS;
    }
}
