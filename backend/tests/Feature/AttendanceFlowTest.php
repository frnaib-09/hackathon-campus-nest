<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Enums\Role;
use App\Models\Attendance;
use App\Models\Booking;
use App\Models\Room;
use App\Models\User;
use App\Models\WaitlistEntry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Per-booking QR, device binding, location check, manual marks, no-show release and the waitlist. */
class AttendanceFlowTest extends TestCase
{
    use RefreshDatabase;

    private Room $room;

    private User $teacher;

    private Booking $booking;

    // Room position and a point ~30 m away / ~500 m away.
    private const LAT = 23.7808875;

    private const LNG = 90.4071920;

    protected function setUp(): void
    {
        parent::setUp();
        config(['attendance.window_minutes' => 10, 'attendance.no_show_minutes' => 15, 'attendance.location_check' => true, 'attendance.device_binding' => true]);
        Carbon::setTestNow('2026-12-01 06:00:00');

        $this->room = Room::create(['code' => 'R-1', 'name' => 'Room One', 'type' => 'Classroom', 'building' => 'Main', 'floor' => 1, 'capacity' => 60,
            'latitude' => self::LAT, 'longitude' => self::LNG, 'radius_meters' => 50]);
        $this->teacher = User::factory()->create(['role' => Role::Teacher, 'university_id' => 'FAC-1']);
        $this->booking = $this->classAt('2026-12-01 06:00:00', '2026-12-01 07:00:00');
    }

    private function classAt(string $start, string $end, ?Room $room = null): Booking
    {
        return Booking::create([
            'room_id' => ($room ?? $this->room)->id, 'user_id' => $this->teacher->id, 'teacher_id' => $this->teacher->id,
            'start_at' => $start, 'end_at' => $end, 'purpose' => 'class', 'title' => 'CSE 101', 'reason' => 'Weekly class.',
            'attendees' => 40, 'status' => BookingStatus::Approved,
        ]);
    }

    private function student(string $id): User
    {
        return User::factory()->create(['role' => Role::Student, 'university_id' => $id, 'batch' => 'CSE-52']);
    }

    private function scan(array $overrides = [])
    {
        return $this->postJson('/api/attendance/check-in', array_merge([
            'token' => $this->booking->attendance_token,
            'device_id' => 'phone-A',
            'latitude' => self::LAT + 0.0002, // ~22 m north
            'longitude' => self::LNG,
        ], $overrides));
    }

    public function test_every_booking_gets_its_own_secret_token(): void
    {
        $other = $this->classAt('2026-12-02 06:00:00', '2026-12-02 07:00:00');

        $this->assertSame(48, strlen($this->booking->attendance_token));
        $this->assertNotSame($this->booking->attendance_token, $other->attendance_token);
        $this->assertMatchesRegularExpression('/^[A-Za-z0-9]{48}$/', $this->booking->attendance_token);

        // Never in normal API output…
        Sanctum::actingAs($this->teacher);
        $this->getJson("/api/bookings/{$this->booking->id}")->assertOk()->assertJsonMissingPath('data.attendance_token');

        // …only through the QR endpoint, for the teacher.
        $this->getJson("/api/bookings/{$this->booking->id}/qr")->assertOk()
            ->assertJsonPath('url', rtrim(config('app.frontend_url'), '/').'/checkin/'.$this->booking->attendance_token)
            ->assertJsonPath('window.state', 'open')
            ->assertJsonPath('window.closes_at', '2026-12-01T06:10:00Z');

        Sanctum::actingAs($this->student('2024001'));
        $this->getJson("/api/bookings/{$this->booking->id}/qr")->assertForbidden();
    }

    public function test_scan_only_works_inside_the_attendance_window(): void
    {
        Sanctum::actingAs($this->student('2024001'));

        Carbon::setTestNow('2026-12-01 05:58:00');
        $this->scan()->assertJsonValidationErrors('token');

        Carbon::setTestNow('2026-12-01 06:10:00');
        $this->scan()->assertJsonValidationErrors(['token' => 'Attendance window closed, ask your teacher.']);

        Carbon::setTestNow('2026-12-01 06:09:59');
        $this->scan()->assertCreated()->assertJsonPath('attendance.source', 'qr');

        // A second scan is harmless; there is still only one record.
        $this->scan()->assertOk()->assertJsonPath('already', true);
        $this->assertSame(1, Attendance::count());
        $this->assertNotNull($this->booking->fresh()->checked_in_at);
    }

    public function test_window_length_comes_from_config(): void
    {
        config(['attendance.window_minutes' => 3]);
        Carbon::setTestNow('2026-12-01 06:04:00');
        Sanctum::actingAs($this->student('2024001'));

        $this->scan()->assertJsonValidationErrors('token');
    }

    public function test_one_device_per_account_and_one_account_per_device(): void
    {
        $alice = $this->student('2024001');
        $bob = $this->student('2024002');

        // Alice signs in on phone A: bound.
        $this->postJson('/api/auth/student/login', ['email' => $alice->email, 'password' => 'password', 'device_id' => 'phone-A'])->assertOk();
        // Alice's account on Bob's phone: blocked.
        $this->postJson('/api/auth/student/login', ['email' => $alice->email, 'password' => 'password', 'device_id' => 'phone-B'])
            ->assertJsonValidationErrors('email');

        Sanctum::actingAs($alice->fresh());
        $this->scan(['device_id' => 'phone-B'])->assertJsonValidationErrors('device_id');
        $this->scan(['device_id' => 'phone-A'])->assertCreated();

        // Bob (not bound yet) tries to check in with Alice's phone: the phone already marked someone.
        Sanctum::actingAs($bob);
        $this->scan(['device_id' => 'phone-A'])->assertJsonValidationErrors('device_id');
        $this->assertSame(1, Attendance::count());

        // Admin resets Alice's device; she can sign in on a new phone.
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));
        $this->postJson("/api/admin/users/{$alice->id}/reset-device")->assertOk();
        $this->assertNull($alice->fresh()->device_id);
        $this->postJson('/api/auth/student/login', ['email' => $alice->email, 'password' => 'password', 'device_id' => 'phone-C'])->assertOk();
    }

    public function test_device_binding_can_be_turned_off(): void
    {
        config(['attendance.device_binding' => false]);
        $alice = $this->student('2024001');
        $this->postJson('/api/auth/student/login', ['email' => $alice->email, 'password' => 'password'])->assertOk();

        Sanctum::actingAs($alice);
        $this->scan(['device_id' => null])->assertCreated();
    }

    public function test_location_is_checked_with_haversine_and_can_be_turned_off(): void
    {
        Sanctum::actingAs($this->student('2024001'));

        $this->assertEqualsWithDelta(556, $this->room->distanceTo(self::LAT + 0.005, self::LNG), 2);

        $this->scan(['latitude' => null, 'longitude' => null])->assertJsonValidationErrors('location');
        $this->scan(['latitude' => self::LAT + 0.005])->assertJsonValidationErrors('location');

        config(['attendance.location_check' => false]);
        $this->scan(['latitude' => self::LAT + 0.005])->assertCreated();
    }

    public function test_teacher_marks_latecomers_by_hand_after_the_window(): void
    {
        $this->student('2024009');
        Carbon::setTestNow('2026-12-01 06:20:00');

        Sanctum::actingAs($this->teacher);
        $this->postJson("/api/bookings/{$this->booking->id}/attendance", ['university_id' => '2024009'])->assertCreated()
            ->assertJsonPath('data.source', 'manual');

        $this->getJson("/api/bookings/{$this->booking->id}/attendance")->assertOk()
            ->assertJsonPath('present', 1)
            ->assertJsonPath('window.state', 'closed');
    }

    public function test_teacher_starting_the_session_prevents_the_no_show_cancel(): void
    {
        Sanctum::actingAs($this->teacher);
        $this->postJson("/api/bookings/{$this->booking->id}/start")->assertOk();

        Carbon::setTestNow('2026-12-01 06:30:00');
        $this->artisan('bookings:release-no-shows')->assertSuccessful();
        $this->assertSame(BookingStatus::Approved, $this->booking->fresh()->status);
    }

    public function test_no_show_releases_the_room_to_the_waitlist_and_notifies(): void
    {
        $waiting = $this->student('2024003');
        $later = $this->student('2024004');

        // The room is taken, so booking it is refused and the waitlist is offered.
        Sanctum::actingAs($waiting);
        $form = ['room_id' => $this->room->id, 'start_at' => '2026-12-01T06:05:00Z', 'end_at' => '2026-12-01T07:00:00Z',
            'attendees' => 5, 'purpose' => 'study_group', 'title' => 'Project meeting', 'reason' => 'We need a room for our project.',
            'university_id' => '2024003', 'batch' => 'CSE-52'];
        $this->postJson('/api/bookings', $form)->assertStatus(409)->assertJsonPath('waitlist', true);
        $this->postJson('/api/waitlist', $form)->assertCreated();
        $this->postJson('/api/waitlist', $form)->assertUnprocessable(); // no duplicates

        Sanctum::actingAs($later);
        $this->postJson('/api/waitlist', array_merge($form, ['university_id' => '2024004']))->assertCreated();

        // 15 minutes, nobody checked in → released (lazily, on any request).
        Carbon::setTestNow('2026-12-01 06:15:00');
        $this->getJson('/api/rooms');

        $this->assertTrue($this->booking->fresh()->isAutoCancelled());
        $entry = WaitlistEntry::where('user_id', $waiting->id)->first();
        $this->assertSame(WaitlistEntry::BOOKED, $entry->status);
        $given = $entry->booking;
        $this->assertSame(BookingStatus::Approved, $given->status);
        $this->assertSame('2026-12-01 06:16:00', $given->start_at->toDateTimeString());
        $this->assertSame(WaitlistEntry::WAITING, WaitlistEntry::where('user_id', $later->id)->value('status'));

        // In-app notifications: the waiting student gets the room, the teacher hears it was released.
        Sanctum::actingAs($waiting);
        $this->getJson('/api/notifications')->assertOk()->assertJsonPath('unread', 1)->assertJsonPath('data.0.kind', 'waitlist_offered');
        $this->postJson('/api/notifications/read')->assertOk();
        $this->getJson('/api/notifications')->assertJsonPath('unread', 0);
        $this->assertSame(1, $this->teacher->notifications()->count());

        // Impact dashboard.
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));
        $this->getJson('/api/dashboard')->assertOk()
            ->assertJsonPath('impact.no_shows', 1)
            ->assertJsonPath('impact.released_to_waitlist', 1)
            ->assertJsonPath('impact.room_hours_saved', 1);
    }

    public function test_waitlist_is_refused_when_the_room_is_free(): void
    {
        Sanctum::actingAs($this->student('2024003'));
        $this->postJson('/api/waitlist', ['room_id' => $this->room->id, 'start_at' => '2026-12-01T08:00:00Z', 'end_at' => '2026-12-01T09:00:00Z',
            'attendees' => 5, 'purpose' => 'study_group', 'title' => 'Project meeting', 'reason' => 'We need a room for our project.',
            'university_id' => '2024003', 'batch' => 'CSE-52'])->assertUnprocessable();
    }

    public function test_right_size_reports_average_attendance(): void
    {
        $past = $this->classAt('2026-11-30 06:00:00', '2026-11-30 07:00:00');
        foreach (['2024001', '2024002'] as $id) {
            Attendance::create(['booking_id' => $past->id, 'user_id' => $this->student($id)->id, 'method' => 'qr', 'checked_in_at' => now()]);
        }

        Sanctum::actingAs($this->teacher);
        $this->getJson('/api/bookings/right-size')->assertOk()
            ->assertJsonPath('sessions', 1)
            ->assertJsonPath('avg_present', 2)
            ->assertJsonPath('avg_capacity', 60);
    }
}
