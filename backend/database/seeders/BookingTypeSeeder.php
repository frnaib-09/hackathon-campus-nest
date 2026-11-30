<?php

namespace Database\Seeders;

use App\Enums\BookingStatus;
use App\Models\Attendance;
use App\Models\Booking;
use App\Models\Room;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Demo bookings of every type (class, meeting, club_event, other) for the attendance-by-type,
 * over-declaring and reliability flows. Safe to re-run: each row is added once (matched by title).
 *
 *   - a meeting that ended and still waits for "How many people actually attended?"
 *   - a club event reported far below expectations      → over-declared
 *   - a class with only a few QR check-ins              → over-declared (counted automatically)
 *   - a meeting reported close to expectations          → fine
 *   - an "other" booking nobody checked in to           → no-show (lowers reliability)
 *   - upcoming bookings of each type
 */
class BookingTypeSeeder extends Seeder
{
    public function run(): void
    {
        $room = fn (string $code) => Room::where('code', $code)->value('id');
        $user = fn (string $email) => User::where('email', $email)->first();
        $admin = $user('admin@campusnest.test');
        $day = fn (int $d, int $h, int $m = 0) => now()->utc()->startOfDay()->addDays($d)->setTime($h, $m);

        $rows = [
            // [title, type, purpose, room, booker, start, end, expected, status, extra]
            ['Hackathon team sync', 'meeting', 'meeting', 'CL-CONF', 'student@campusnest.test', $day(-1, 9), $day(-1, 10), 8, 'approved', ['checked_in' => true]],
            ['Robotics Club open house', 'club_event', 'event', 'BS-AUD', 'rafiul@campusnest.test', $day(-2, 9), $day(-2, 11), 200, 'approved', ['checked_in' => true, 'actual' => 40]],
            ['CSE 321 · Revision lecture', 'class', 'class', 'SB-101', 'teacher@campusnest.test', $day(-3, 9), $day(-3, 10, 30), 100, 'approved', ['checked_in' => true, 'present' => 3]],
            ['Faculty curriculum meeting', 'meeting', 'meeting', 'BS-BOARD', 'kamal@campusnest.test', $day(-2, 6), $day(-2, 7), 10, 'approved', ['checked_in' => true, 'actual' => 9]],
            ['Photography walk briefing', 'other', 'other', 'SB-204', 'mehjabin@campusnest.test', $day(-1, 6), $day(-1, 7), 20, 'no_show'],
            ['Debate Club weekly session', 'club_event', 'event', 'CL-SEM2', 'sadia@campusnest.test', $day(1, 9), $day(1, 11), 35, 'approved'],
            ['Thesis committee meeting', 'meeting', 'meeting', 'BS-BOARD', 'nusrat@campusnest.test', $day(2, 8), $day(2, 9), 6, 'approved'],
            ['Laptop repair camp', 'other', 'other', 'EH-LAB1', 'tanvir@campusnest.test', $day(3, 8), $day(3, 10), 25, 'pending'],
        ];

        foreach ($rows as $row) {
            [$title, $type, $purpose, $code, $email, $start, $end, $expected, $status] = $row;
            $extra = $row[9] ?? [];
            if (Booking::where('title', $title)->exists() || ! $room($code) || ! ($booker = $user($email))) {
                continue;
            }
            $noShow = $status === 'no_show';

            $booking = Booking::create([
                'room_id' => $room($code),
                'user_id' => $booker->id,
                'teacher_id' => $type === 'class' ? $booker->id : null,
                'batch' => $booker->batch,
                'start_at' => $start,
                'end_at' => $end,
                'booking_type' => $type,
                'purpose' => $purpose,
                'title' => $title,
                'reason' => 'Demo booking for the attendance-by-type flow.',
                'expected_attendees' => $expected,
                'status' => $noShow ? BookingStatus::Cancelled : BookingStatus::from($status),
                'reviewed_by' => $status === 'pending' ? null : $admin?->id,
                'reviewed_at' => $status === 'pending' ? null : now(),
                'cancel_reason' => $noShow ? Booking::noShowReason() : null,
                'cancelled_at' => $noShow ? $start->copy()->addMinutes(Booking::noShowMinutes()) : null,
                'checked_in_at' => ($extra['checked_in'] ?? false) ? $start->copy()->addMinutes(3) : null,
            ]);

            // Class: a few students scanned in. The actual count is filled in automatically after the end.
            foreach (User::where('role', 'student')->orderBy('id')->limit($extra['present'] ?? 0)->get() as $i => $s) {
                Attendance::create(['booking_id' => $booking->id, 'user_id' => $s->id, 'method' => 'qr', 'checked_in_at' => $start->copy()->addMinutes(2 + $i)]);
            }
            if (isset($extra['actual'])) {
                $booking->recordActualAttendees($extra['actual'], reported: true);
            }
        }

        Booking::finalizeEndedClasses();
    }
}
