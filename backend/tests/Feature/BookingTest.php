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

class BookingTest extends TestCase
{
    use RefreshDatabase;

    private Room $room;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-01 06:00:00');
        $this->room = Room::create(['code' => 'R-1', 'name' => 'Room One', 'type' => 'Seminar room', 'building' => 'Main', 'floor' => 1, 'capacity' => 30, 'features' => ['projector']]);
    }

    private function user(Role $role = Role::Student, string $id = '2024001'): User
    {
        return User::factory()->create(['role' => $role, 'university_id' => $id]);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'room_id' => $this->room->id,
            'start_at' => '2026-12-02T04:00:00Z',
            'end_at' => '2026-12-02T05:30:00Z',
            'attendees' => 10,
            'purpose' => 'study_group',
            'title' => 'Group study',
            'reason' => 'Preparing for our final exam together.',
            'university_id' => '2024001',
        ], $overrides);
    }

    public function test_guests_cannot_book(): void
    {
        $this->postJson('/api/bookings', $this->payload())->assertUnauthorized();
    }

    public function test_admin_cannot_book(): void
    {
        Sanctum::actingAs($this->user(Role::Admin, 'ADM'));
        $this->postJson('/api/bookings', $this->payload())->assertForbidden();
    }

    public function test_student_books_any_custom_time_and_it_waits_for_approval(): void
    {
        Sanctum::actingAs($this->user());

        $this->postJson('/api/bookings', $this->payload(['start_at' => '2026-12-02T04:07:00Z', 'end_at' => '2026-12-02T05:52:00Z']))
            ->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.start_at', '2026-12-02T04:07:00Z');
    }

    public function test_overlapping_bookings_are_refused(): void
    {
        Sanctum::actingAs($this->user());
        $this->postJson('/api/bookings', $this->payload())->assertCreated();

        Sanctum::actingAs($this->user(Role::Student, '2024002'));
        $this->postJson('/api/bookings', $this->payload([
            'university_id' => '2024002',
            'start_at' => '2026-12-02T05:00:00Z',
            'end_at' => '2026-12-02T06:00:00Z',
        ]))->assertStatus(409)->assertJsonCount(1, 'conflicts');

        // Back-to-back is fine.
        $this->postJson('/api/bookings', $this->payload([
            'university_id' => '2024002',
            'start_at' => '2026-12-02T05:30:00Z',
            'end_at' => '2026-12-02T06:30:00Z',
        ]))->assertCreated();
    }

    public function test_rejected_or_cancelled_bookings_free_the_room(): void
    {
        $other = $this->user(Role::Student, '2024009');
        Booking::create($this->payload(['user_id' => $other->id, 'status' => BookingStatus::Rejected, 'title' => 'x']));

        Sanctum::actingAs($this->user());
        $this->postJson('/api/bookings', $this->payload())->assertCreated();
    }

    public function test_form_rules(): void
    {
        Sanctum::actingAs($this->user());

        $this->postJson('/api/bookings', $this->payload(['university_id' => 'WRONG']))->assertJsonValidationErrors('university_id');
        $this->postJson('/api/bookings', $this->payload(['attendees' => 31]))->assertJsonValidationErrors('attendees');
        $this->postJson('/api/bookings', $this->payload(['start_at' => '2026-11-30T04:00:00Z']))->assertJsonValidationErrors('start_at');
        $this->postJson('/api/bookings', $this->payload(['end_at' => '2026-12-02T04:05:00Z']))->assertJsonValidationErrors('end_at');
        $this->postJson('/api/bookings', $this->payload(['purpose' => 'exam']))->assertJsonValidationErrors('purpose');
        $this->postJson('/api/bookings', $this->payload(['reason' => 'short']))->assertJsonValidationErrors('reason');
    }

    public function test_room_search_filters_by_capacity_and_availability(): void
    {
        Room::create(['code' => 'R-2', 'name' => 'Small', 'type' => 'Pod', 'building' => 'Main', 'floor' => 1, 'capacity' => 6]);
        Room::create(['code' => 'R-3', 'name' => 'Big', 'type' => 'Hall', 'building' => 'Main', 'floor' => 1, 'capacity' => 100]);
        Booking::create($this->payload(['user_id' => $this->user()->id, 'status' => BookingStatus::Approved]));

        $this->getJson('/api/rooms?min_capacity=20')
            ->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.code', 'R-1'); // smallest room that fits comes first

        $this->getJson('/api/rooms?min_capacity=20&start=2026-12-02T05:00:00Z&end=2026-12-02T06:00:00Z')
            ->assertJsonPath('data.0.code', 'R-3') // free rooms first
            ->assertJsonPath('data.0.available', true)
            ->assertJsonPath('data.1.available', false);

        $this->getJson('/api/rooms?min_capacity=20&start=2026-12-02T05:00:00Z&end=2026-12-02T06:00:00Z&available=1')
            ->assertJsonCount(1, 'data');
    }

    public function test_admin_approves_rejects_and_owner_cancels(): void
    {
        $student = $this->user();
        $booking = Booking::create($this->payload(['user_id' => $student->id, 'status' => BookingStatus::Pending]));

        Sanctum::actingAs($student);
        $this->postJson("/api/admin/bookings/{$booking->id}/approve")->assertForbidden();

        Sanctum::actingAs($this->user(Role::Admin, 'ADM'));
        $this->postJson("/api/admin/bookings/{$booking->id}/approve")->assertOk()->assertJsonPath('data.status', 'approved');
        $this->postJson("/api/admin/bookings/{$booking->id}/reject", ['note' => 'no'])->assertStatus(422);

        Sanctum::actingAs($student);
        $this->postJson("/api/bookings/{$booking->id}/cancel", ['reason' => 'Plans changed'])
            ->assertOk()->assertJsonPath('data.status', 'cancelled');

        // Someone else can't see or cancel it.
        Sanctum::actingAs($this->user(Role::Student, '2024002'));
        $this->postJson("/api/bookings/{$booking->id}/cancel")->assertNotFound();
    }

    public function test_reject_needs_a_reason(): void
    {
        $booking = Booking::create($this->payload(['user_id' => $this->user()->id, 'status' => BookingStatus::Pending]));
        Sanctum::actingAs($this->user(Role::Admin, 'ADM'));

        $this->postJson("/api/admin/bookings/{$booking->id}/reject")->assertJsonValidationErrors('note');
        $this->postJson("/api/admin/bookings/{$booking->id}/reject", ['note' => 'Room is reserved for exams'])
            ->assertOk()->assertJsonPath('data.status', 'rejected');
    }

    public function test_admin_manages_rooms(): void
    {
        Sanctum::actingAs($this->user(Role::Admin, 'ADM'));

        $id = $this->postJson('/api/admin/rooms', [
            'code' => 'new-1', 'name' => 'New Lab', 'type' => 'Laboratory', 'building' => 'Main',
            'floor' => 2, 'capacity' => 25, 'features' => ['computers'],
        ])->assertCreated()->assertJsonPath('data.code', 'NEW-1')->json('data.id');

        $this->assertNotEmpty(Room::find($id)->qr_token);
        $this->getJson("/api/rooms/{$id}/qr")->assertOk()->assertJsonStructure(['url', 'svg']);
        $this->getJson('/api/rooms')->assertJsonMissingPath('data.0.qr_token');
    }

    public function test_qr_check_in_and_teacher_attendance(): void
    {
        $teacher = $this->user(Role::Teacher, 'FAC-1');
        $booking = Booking::create($this->payload([
            'user_id' => $teacher->id, 'status' => BookingStatus::Approved, 'purpose' => 'class',
            'start_at' => '2026-12-01T05:30:00Z', 'end_at' => '2026-12-01T07:00:00Z',
        ]));
        $student = $this->user(Role::Student, '2024005');

        // Students can't read the QR secret.
        Sanctum::actingAs($student);
        $this->getJson("/api/rooms/{$this->room->id}/qr")->assertForbidden();

        $this->postJson('/api/attendance/check-in', ['token' => 'nope'])->assertJsonValidationErrors('token');
        $this->postJson('/api/attendance/check-in', ['token' => $this->room->qr_token])->assertCreated()->assertJsonPath('already', false);
        $this->postJson('/api/attendance/check-in', ['token' => $this->room->qr_token])->assertOk()->assertJsonPath('already', true);
        $this->assertSame(1, Attendance::count());

        Sanctum::actingAs($teacher);
        $this->getJson("/api/bookings/{$booking->id}/attendance")->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.student.university_id', '2024005');
        $this->postJson("/api/bookings/{$booking->id}/attendance", ['university_id' => '2024001'])->assertJsonValidationErrors('university_id');

        // Another teacher can't see it.
        Sanctum::actingAs($this->user(Role::Teacher, 'FAC-2'));
        $this->getJson("/api/bookings/{$booking->id}/attendance")->assertNotFound();
    }

    public function test_check_in_fails_when_nothing_is_running(): void
    {
        Sanctum::actingAs($this->user());
        $this->postJson('/api/attendance/check-in', ['token' => $this->room->qr_token])
            ->assertJsonValidationErrors('token');
    }

    public function test_password_change_requires_current_password_and_stays_hashed(): void
    {
        $user = $this->user();
        $token = $user->createToken('web')->plainTextToken;

        $this->withToken($token)->putJson('/api/profile/password', [
            'current_password' => 'wrong', 'password' => 'NewPass@123', 'password_confirmation' => 'NewPass@123',
        ])->assertJsonValidationErrors('current_password');

        $this->withToken($token)->putJson('/api/profile/password', [
            'current_password' => 'password', 'password' => 'NewPass@123', 'password_confirmation' => 'NewPass@123',
        ])->assertOk();

        $this->assertNotSame('NewPass@123', $user->fresh()->password);
        $this->assertTrue(password_verify('NewPass@123', $user->fresh()->password));
    }

    public function test_dashboards_load_for_every_role(): void
    {
        $this->seed();
        foreach (['admin@campusnest.test', 'teacher@campusnest.test', 'student@campusnest.test'] as $email) {
            Sanctum::actingAs(User::where('email', $email)->first());
            $this->getJson('/api/dashboard')->assertOk()->assertJsonStructure(['stats']);
        }
        $this->assertGreaterThanOrEqual(10, Room::count());
    }
}
