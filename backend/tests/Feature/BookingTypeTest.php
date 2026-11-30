<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Enums\Role;
use App\Models\Attendance;
use App\Models\Booking;
use App\Models\Room;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Booking types, best-fit capacity, organizer check-in, actual attendees, over-declaring, reliability. */
class BookingTypeTest extends TestCase
{
    use RefreshDatabase;

    private Room $small;

    private Room $big;

    protected function setUp(): void
    {
        parent::setUp();
        config(['attendance.window_minutes' => 10, 'attendance.no_show_minutes' => 15, 'attendance.location_check' => false, 'attendance.device_binding' => true]);
        Carbon::setTestNow('2026-12-01 06:00:00');
        $this->small = Room::create(['code' => 'S-1', 'name' => 'Small', 'type' => 'Seminar room', 'building' => 'Main', 'floor' => 1, 'capacity' => 12]);
        $this->big = Room::create(['code' => 'B-1', 'name' => 'Big', 'type' => 'Hall', 'building' => 'Main', 'floor' => 1, 'capacity' => 100]);
    }

    private function student(string $id = '2024001'): User
    {
        return User::factory()->create(['role' => Role::Student, 'university_id' => $id, 'batch' => 'CSE-52']);
    }

    private function form(array $overrides = []): array
    {
        return array_merge([
            'room_id' => $this->small->id, 'start_at' => '2026-12-02T04:00:00Z', 'end_at' => '2026-12-02T05:00:00Z',
            'booking_type' => 'meeting', 'expected_attendees' => 10, 'title' => 'Team meeting',
            'reason' => 'Weekly planning meeting for our project.', 'university_id' => '2024001', 'batch' => 'CSE-52',
        ], $overrides);
    }

    private function meetingNow(User $organizer, array $overrides = []): Booking
    {
        return Booking::create(array_merge([
            'room_id' => $this->small->id, 'user_id' => $organizer->id, 'start_at' => '2026-12-01 06:00:00', 'end_at' => '2026-12-01 07:00:00',
            'booking_type' => 'meeting', 'purpose' => 'meeting', 'title' => 'Team meeting', 'reason' => 'Planning.',
            'expected_attendees' => 10, 'status' => BookingStatus::Approved,
        ], $overrides));
    }

    public function test_type_and_expected_attendees_are_required_and_saved(): void
    {
        Sanctum::actingAs($this->student());

        $this->postJson('/api/bookings', $this->form(['booking_type' => null, 'expected_attendees' => null]))
            ->assertJsonValidationErrors(['booking_type', 'expected_attendees']);
        $this->postJson('/api/bookings', $this->form(['booking_type' => 'party']))->assertJsonValidationErrors('booking_type');
        $this->postJson('/api/bookings', $this->form(['expected_attendees' => 0]))->assertJsonValidationErrors('expected_attendees');

        $this->postJson('/api/bookings', $this->form(['booking_type' => 'club_event']))->assertCreated()
            ->assertJsonPath('data.booking_type', 'club_event')
            ->assertJsonPath('data.purpose', 'event')
            ->assertJsonPath('data.expected_attendees', 10);
    }

    public function test_more_expected_people_than_seats_is_rejected(): void
    {
        Sanctum::actingAs($this->student());

        $this->postJson('/api/bookings', $this->form(['expected_attendees' => 13]))->assertJsonValidationErrors('expected_attendees');
        $this->postJson('/api/bookings', $this->form(['expected_attendees' => 13, 'room_id' => $this->big->id]))->assertCreated();
    }

    public function test_room_search_lists_the_smallest_fitting_free_room_first(): void
    {
        $this->getJson('/api/rooms?min_capacity=10&start=2026-12-02T04:00:00Z&end=2026-12-02T05:00:00Z&available=1')
            ->assertOk()
            ->assertJsonPath('data.0.code', 'S-1')
            ->assertJsonPath('data.1.code', 'B-1');
        $this->getJson('/api/rooms?min_capacity=13&start=2026-12-02T04:00:00Z&end=2026-12-02T05:00:00Z&available=1')
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.code', 'B-1');
    }

    public function test_meeting_only_the_organizer_checks_in_with_the_room_qr(): void
    {
        $organizer = $this->student('2024001');
        $booking = $this->meetingNow($organizer);
        $scan = ['token' => $this->small->qr_token, 'device_id' => 'phone-1'];

        // Someone else: no attendance for meetings.
        Sanctum::actingAs($this->student('2024002'));
        $this->postJson('/api/attendance/check-in', $scan + ['device_id' => 'phone-2'])->assertJsonValidationErrors('token');
        $this->assertSame(0, Attendance::count());

        // The organizer: room check-in, once.
        Sanctum::actingAs($organizer);
        $this->postJson('/api/attendance/check-in', $scan)->assertCreated()->assertJsonPath('organizer', true);
        $this->postJson('/api/attendance/check-in', $scan)->assertOk()->assertJsonPath('already', true);
        $this->assertNotNull($booking->fresh()->checked_in_at);
        $this->assertSame(0, Attendance::count());

        // No class QR or manual marks for meetings.
        $this->getJson("/api/bookings/{$booking->id}/qr")->assertForbidden(); // students never see QR secrets
        Carbon::setTestNow('2026-12-01 06:30:00');
        $this->artisan('bookings:release-no-shows');
        $this->assertSame(BookingStatus::Approved, $booking->fresh()->status);
    }

    public function test_teacher_organizer_can_check_in_a_meeting_but_only_inside_the_window(): void
    {
        $teacher = User::factory()->create(['role' => Role::Teacher, 'university_id' => 'FAC-1']);
        $booking = $this->meetingNow($teacher);
        Sanctum::actingAs($teacher);

        Carbon::setTestNow('2026-12-01 06:11:00');
        $this->postJson('/api/attendance/check-in', ['token' => $this->small->qr_token])->assertJsonValidationErrors('token');
        $this->postJson("/api/bookings/{$booking->id}/start")->assertUnprocessable(); // must scan, not click

        Carbon::setTestNow('2026-12-01 06:05:00');
        $this->postJson('/api/attendance/check-in', ['token' => $this->small->qr_token])->assertCreated();
    }

    public function test_meeting_without_organizer_check_in_is_released_after_15_minutes(): void
    {
        $booking = $this->meetingNow($this->student());

        Carbon::setTestNow('2026-12-01 06:15:00');
        $this->getJson('/api/rooms');
        $this->assertTrue($booking->fresh()->isAutoCancelled());
    }

    public function test_organizer_reports_actual_attendees_and_low_numbers_are_over_declared(): void
    {
        $organizer = $this->student();
        $fine = $this->meetingNow($organizer, ['checked_in_at' => now()]);
        $low = $this->meetingNow($organizer, ['checked_in_at' => now(), 'start_at' => '2026-12-01 07:00:00', 'end_at' => '2026-12-01 08:00:00']);
        Sanctum::actingAs($organizer);

        // Not before the end.
        $this->postJson("/api/bookings/{$fine->id}/actual-attendees", ['actual_attendees' => 9])->assertUnprocessable();

        Carbon::setTestNow('2026-12-01 08:05:00');
        $this->getJson('/api/bookings/needs-report')->assertOk()->assertJsonCount(2, 'data');

        $this->postJson("/api/bookings/{$fine->id}/actual-attendees", ['actual_attendees' => 5])->assertOk()
            ->assertJsonPath('data.over_declared', false); // exactly 50% is fine
        $this->postJson("/api/bookings/{$low->id}/actual-attendees", ['actual_attendees' => 4])->assertOk()
            ->assertJsonPath('data.over_declared', true)
            ->assertJsonPath('data.actual_attendees', 4);
        $this->postJson("/api/bookings/{$low->id}/actual-attendees", ['actual_attendees' => 9])->assertUnprocessable(); // once only
        $this->getJson('/api/bookings/needs-report')->assertJsonCount(0, 'data');

        // Someone else can't report.
        Sanctum::actingAs($this->student('2024009'));
        $this->postJson("/api/bookings/{$fine->id}/actual-attendees", ['actual_attendees' => 1])->assertNotFound();
    }

    public function test_class_actual_attendees_come_from_check_ins(): void
    {
        $teacher = User::factory()->create(['role' => Role::Teacher, 'university_id' => 'FAC-1']);
        $class = Booking::create([
            'room_id' => $this->big->id, 'user_id' => $teacher->id, 'teacher_id' => $teacher->id,
            'start_at' => '2026-12-01 04:00:00', 'end_at' => '2026-12-01 05:00:00', 'booking_type' => 'class', 'purpose' => 'class',
            'title' => 'CSE 101', 'reason' => 'Class.', 'expected_attendees' => 40, 'status' => BookingStatus::Approved, 'checked_in_at' => '2026-12-01 04:02:00',
        ]);
        foreach (['2024001', '2024002', '2024003'] as $id) {
            Attendance::create(['booking_id' => $class->id, 'user_id' => $this->student($id)->id, 'method' => 'qr', 'checked_in_at' => now()]);
        }

        $this->artisan('bookings:release-no-shows');
        $class->refresh();
        $this->assertSame(3, $class->actual_attendees);
        $this->assertTrue($class->over_declared);

        // Teachers can't "report" a class; it's counted.
        Sanctum::actingAs($teacher);
        $this->postJson("/api/bookings/{$class->id}/actual-attendees", ['actual_attendees' => 40])->assertUnprocessable();
        $this->assertSame(3, $class->fresh()->actual_attendees);
    }

    public function test_reliability_and_impact_count_no_shows_and_over_declared(): void
    {
        $organizer = $this->student();
        $this->meetingNow($organizer, ['checked_in_at' => now(), 'end_at' => '2026-12-01 06:30:00'])->recordActualAttendees(2, reported: true); // over-declared (2/10)
        $this->meetingNow($organizer, ['room_id' => $this->big->id, 'start_at' => '2026-12-01 05:00:00', 'end_at' => '2026-12-01 05:30:00', 'status' => BookingStatus::Cancelled,
            'cancel_reason' => Booking::noShowReason(), 'cancelled_at' => now()]);

        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));
        $this->getJson('/api/admin/users?role=student')->assertOk()
            ->assertJsonPath('data.0.over_declared', 1)
            ->assertJsonPath('data.0.no_shows', 1)
            ->assertJsonPath('data.0.reliability', 100 - User::RELIABILITY_NO_SHOW_PENALTY - User::RELIABILITY_OVER_DECLARED_PENALTY);

        $this->getJson('/api/dashboard')->assertOk()
            ->assertJsonPath('impact.over_declared', 1)
            ->assertJsonPath('impact.avg_utilisation', 17) // 2 people in a 12-seat room
            ->assertJsonPath('impact.flagged_users.0.over_declared', 1);
    }
}
