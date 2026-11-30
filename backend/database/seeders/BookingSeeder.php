<?php

namespace Database\Seeders;

use App\Enums\BookingStatus;
use App\Models\Attendance;
use App\Models\Booking;
use App\Models\Room;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

/**
 * Demo bookings placed around "now", so every dashboard has something to show:
 * a class running right now (try QR check-in), pending requests for the admin,
 * upcoming approved bookings, past classes with attendance, and a rejected/cancelled one.
 */
class BookingSeeder extends Seeder
{
    public function run(): void
    {
        if (Booking::exists()) {
            return;
        }

        $room = fn (string $code) => Room::where('code', $code)->value('id');
        $user = fn (string $email) => User::where('email', $email)->value('id');
        $admin = $user('admin@campusnest.test');

        $hour = now()->utc()->startOfHour();
        $day = fn (int $d, int $h, int $m = 0) => now()->utc()->startOfDay()->addDays($d)->setTime($h, $m);

        $rows = [
            // Running now → students can check in with the EH-310 QR code.
            ['EH-310', 'teacher@campusnest.test', $hour->copy()->subMinutes(30), $hour->copy()->addMinutes(90), 'class', 'CSE 321 · Database Systems', 'Weekly lecture and lab for section A.', 35, 'CSE321', 'approved'],
            ['SB-101', 'nusrat@campusnest.test', $hour->copy()->subHour(), $hour->copy()->addHour(), 'class', 'EEE 201 · Circuit Analysis', 'Regular theory class for second-year students.', 90, 'EEE201', 'approved'],

            // Upcoming, approved.
            ['EH-G02', 'teacher@campusnest.test', $day(1, 3), $day(1, 5), 'exam', 'CSE 321 Midterm', 'Midterm exam for all sections; needs a large hall with spacing.', 150, 'CSE321', 'approved'],
            ['BS-120', 'kamal@campusnest.test', $day(1, 4), $day(1, 6), 'class', 'BUS 101 · Principles of Management', 'Case discussion class.', 55, 'BUS101', 'approved'],
            ['CL-S1', 'student@campusnest.test', $day(1, 8), $day(1, 10), 'study_group', 'Algorithms study group', 'Preparing for the algorithms quiz with my project team.', 5, null, 'approved'],
            ['BS-BOARD', 'rafiul@campusnest.test', $day(2, 6), $day(2, 7, 30), 'meeting', 'Business Club meeting', 'Monthly planning meeting for the business club committee.', 12, null, 'approved'],

            // Class bookings made by a student (class representative) for a teacher.
            ['SB-204', 'tanvir@campusnest.test', $day(1, 6), $day(1, 7, 30), 'class', 'CSE 350 · Extra class', 'Extra class requested by Sir for the software engineering project review.', 30, 'CSE350', 'approved', 'teacher@campusnest.test'],
            ['BS-120', 'mehjabin@campusnest.test', $day(2, 4), $day(2, 5, 30), 'class', 'CSE 321 · Make-up class', 'Make-up for the class missed on the holiday, as discussed with Sir.', 40, 'CSE321', 'pending', 'teacher@campusnest.test'],
            ['SB-204', 'sadia@campusnest.test', $day(3, 6), $day(3, 7), 'class', 'EEE 201 · Quiz review', 'Madam asked us to book a room for the quiz review session.', 28, 'EEE201', 'pending', 'nusrat@campusnest.test'],

            // Pending → waiting in the admin queue.
            ['CL-CONF', 'student@campusnest.test', $day(2, 9), $day(2, 11), 'meeting', 'Hackathon team planning', 'Planning our hackathon project with the team and mentor.', 8, null, 'pending'],
            ['EH-415', 'tanvir@campusnest.test', $day(3, 5), $day(3, 8), 'study_group', 'UI design sprint', 'Working on the UI for our software engineering course project.', 6, 'CSE350', 'pending'],
            ['SB-204', 'nusrat@campusnest.test', $day(3, 3), $day(3, 4, 30), 'lab', 'EEE 202 · Lab briefing', 'Briefing before the lab session on op-amps.', 30, 'EEE202', 'pending'],
            ['BS-AUD', 'sadia@campusnest.test', $day(5, 8), $day(5, 12), 'event', 'Robotics Club showcase', 'Yearly showcase of student robotics projects, open to all.', 250, null, 'pending'],

            // Past, with attendance.
            ['EH-310', 'teacher@campusnest.test', $day(-2, 4), $day(-2, 6), 'class', 'CSE 321 · Database Systems', 'Weekly lecture and lab for section A.', 35, 'CSE321', 'approved'],
            ['SB-101', 'nusrat@campusnest.test', $day(-1, 3), $day(-1, 5), 'class', 'EEE 201 · Circuit Analysis', 'Regular theory class for second-year students.', 90, 'EEE201', 'approved'],

            // Rejected and cancelled.
            ['CL-S4', 'mehjabin@campusnest.test', $day(1, 10), $day(1, 12), 'study_group', 'Physics revision', 'Group revision for the physics final.', 10, null, 'rejected'],
            ['EH-415', 'student@campusnest.test', $day(2, 3), $day(2, 4), 'study_group', 'Poster design', 'Designing the poster for our club event.', 4, null, 'cancelled'],
        ];

        foreach ($rows as $row) {
            [$code, $email, $start, $end, $purpose, $title, $reason, $people, $course, $status] = $row;
            $status = BookingStatus::from($status);
            $owner = User::where('email', $email)->first();
            // Teachers' own classes are linked to themselves; student-made classes to the named teacher.
            $teacherId = $purpose === 'class' ? ($row[10] ?? null ? $user($row[10]) : $owner->id) : null;
            $reviewed = in_array($status, [BookingStatus::Approved, BookingStatus::Rejected], true);

            $booking = Booking::create([
                'room_id' => $room($code),
                'user_id' => $owner->id,
                'teacher_id' => $teacherId,
                'batch' => $owner->batch,
                'start_at' => Carbon::parse($start),
                'end_at' => Carbon::parse($end),
                'purpose' => $purpose,
                'title' => $title,
                'reason' => $reason,
                'attendees' => $people,
                'course_code' => $course,
                'status' => $status,
                'admin_note' => $status === BookingStatus::Rejected ? 'Study pods are limited to 8 people. Please book a bigger room.' : null,
                'reviewed_by' => $reviewed ? $admin : null,
                'reviewed_at' => $reviewed ? now() : null,
                'cancel_reason' => $status === BookingStatus::Cancelled ? 'We finished the poster early.' : null,
                'cancelled_at' => $status === BookingStatus::Cancelled ? now() : null,
                'cancelled_by' => $status === BookingStatus::Cancelled ? $owner->id : null,
            ]);

            // Past classes: most students attended.
            if ($status === BookingStatus::Approved && $booking->end_at->isPast()) {
                $students = User::where('role', 'student')->orderBy('id')->limit(4)->get();
                foreach ($students as $i => $s) {
                    Attendance::create([
                        'booking_id' => $booking->id,
                        'user_id' => $s->id,
                        'method' => $i === 3 ? 'manual' : 'qr',
                        'checked_in_at' => $booking->start_at->copy()->addMinutes(2 + $i * 3),
                    ]);
                }
            }
        }

        // Students already checked in to the classes running now (otherwise they'd be auto-cancelled
        // as no-shows 20 minutes after the start).
        $live = [
            'CSE 321 · Database Systems' => ['tanvir@campusnest.test', 'mehjabin@campusnest.test'],
            'EEE 201 · Circuit Analysis' => ['sadia@campusnest.test'],
        ];
        foreach ($live as $title => $emails) {
            $booking = Booking::where('title', $title)->runningNow()->first();
            foreach ($emails as $email) {
                Attendance::create(['booking_id' => $booking->id, 'user_id' => $user($email), 'method' => 'qr', 'checked_in_at' => now()->subMinutes(10)]);
            }
        }
    }
}
