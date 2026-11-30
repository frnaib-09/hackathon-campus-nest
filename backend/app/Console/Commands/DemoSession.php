<?php

namespace App\Console\Commands;

use App\Enums\BookingStatus;
use App\Enums\BookingType;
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
        {--type=class : class | meeting | club_event | other}
        {--teacher=teacher@campusnest.test : Teacher email (classes)}
        {--organizer=student@campusnest.test : Who booked it (meetings / club events / other)}
        {--expected=30 : Expected attendees}
        {--waitlist=rafiul@campusnest.test : Student who waits for the room (empty to skip)}
        {--reset-devices : Unbind every student device (fresh demo)}';

    protected $description = 'Create a class starting now, with a waitlist entry, for testing the QR attendance flow';

    public function handle(): int
    {
        $type = BookingType::tryFrom((string) $this->option('type'));
        if (! $type) {
            $this->error('--type must be class, meeting, club_event or other.');

            return self::FAILURE;
        }
        $room = Room::where('code', $this->option('room'))->first();
        $teacher = User::where('email', $this->option('teacher'))->first();
        $booker = $type === BookingType::ClassSession ? $teacher : User::where('email', $this->option('organizer'))->first();
        if (! $room || ! $teacher || ! $booker) {
            $this->error('Room, teacher or organizer not found. Run `php artisan db:seed` first.');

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

        $isClass = $type === BookingType::ClassSession;
        $booking = Booking::create([
            'room_id' => $room->id,
            'user_id' => $booker->id,
            'teacher_id' => $isClass ? $teacher->id : null,
            'batch' => $isClass ? null : $booker->batch,
            'start_at' => $start,
            'end_at' => $end,
            'booking_type' => $type->value,
            'purpose' => $type->purposes()[0]->value,
            'title' => match ($type) {
                BookingType::ClassSession => 'CSE 499 · Demo class',
                BookingType::Meeting => 'Demo project meeting',
                BookingType::ClubEvent => 'Demo club event',
                BookingType::Other => 'Demo booking',
            },
            'reason' => 'Live demo of QR check-in, no-show release and the waitlist.',
            'expected_attendees' => min((int) $this->option('expected'), $room->capacity),
            'course_code' => $isClass ? 'CSE499' : null,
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
                    'booking_type' => 'meeting',
                    'expected_attendees' => 6,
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
        if ($isClass) {
            $this->line("Teacher: sign in as {$teacher->email}, open Attendance, then this session to show the QR.");
            $this->line("Class QR URL: {$booking->checkInUrl()}");
        } else {
            $this->line("Organizer: sign in as {$booking->user->email} and scan the QR on the room door (or open the URL below) to check the room in.");
            $this->line("Room door QR URL: {$room->checkInUrl()}");
        }
        if ($waiter) {
            $this->line("Waitlist: {$waiter->email} gets the room (and a notification) if this is a no-show.");
        }

        return self::SUCCESS;
    }
}
