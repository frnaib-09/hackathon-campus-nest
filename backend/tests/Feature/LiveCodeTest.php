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

class LiveCodeTest extends TestCase
{
    use RefreshDatabase;

    private Room $room;

    private User $student;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-01 06:01:00'); // 1 minute into a 5-minute window

        $this->room = Room::create(['code' => 'R-1', 'name' => 'Room One', 'type' => 'Hall', 'building' => 'Main', 'floor' => 1, 'capacity' => 50]);
        $teacher = User::factory()->create(['role' => Role::Teacher, 'university_id' => 'FAC-1']);
        Booking::create([
            'room_id' => $this->room->id, 'user_id' => $teacher->id, 'teacher_id' => $teacher->id,
            'start_at' => '2026-12-01 05:55:00', 'end_at' => '2026-12-01 07:30:00',
            'purpose' => 'class', 'title' => 'CSE 101', 'reason' => 'Weekly class.', 'attendees' => 40,
            'status' => BookingStatus::Approved,
        ]);
        $this->student = User::factory()->create(['role' => Role::Student, 'university_id' => '2024001', 'batch' => 'CSE-52']);

        Sanctum::actingAs($teacher);
    }

    public function test_teacher_sees_the_live_code_and_when_it_changes(): void
    {
        $this->getJson("/api/rooms/{$this->room->id}/qr")
            ->assertOk()
            ->assertJsonPath('live_code.code', $this->room->liveCode())
            ->assertJsonPath('live_code.expires_at', '2026-12-01T06:05:00Z')
            ->assertJsonPath('live_code.period_seconds', 300);

        $this->assertMatchesRegularExpression('/^\d{6}$/', $this->room->liveCode());
    }

    public function test_student_checks_in_with_the_current_code(): void
    {
        Sanctum::actingAs($this->student);
        $code = $this->room->liveCode();

        $this->postJson('/api/attendance/check-in-code', ['device_id' => 'phone-1', 'code' => substr($code, 0, 3).' '.substr($code, 3)])
            ->assertCreated()
            ->assertJsonPath('booking.title', 'CSE 101');

        $this->assertSame('code', Attendance::first()->method);
    }

    public function test_a_shared_code_stops_working_after_it_changes(): void
    {
        $old = $this->room->liveCode();

        // 06:05:10 — new window, still inside the 20 s grace period.
        Carbon::setTestNow('2026-12-01 06:05:10');
        $this->assertNotSame($old, $this->room->liveCode());
        $this->assertTrue($this->room->acceptsLiveCode($old));

        // 06:06 — a latecomer trying a code a friend sent them earlier.
        Carbon::setTestNow('2026-12-01 06:06:00');
        Sanctum::actingAs($this->student);
        $this->postJson('/api/attendance/check-in-code', ['device_id' => 'phone-1', 'code' => $old])->assertJsonValidationErrors('code');
        $this->assertSame(0, Attendance::count());
    }

    public function test_codes_differ_per_room_and_change_with_a_new_qr(): void
    {
        $other = Room::create(['code' => 'R-2', 'name' => 'Two', 'type' => 'Hall', 'building' => 'Main', 'floor' => 1, 'capacity' => 50]);
        $this->assertNotSame($this->room->liveCode(), $other->liveCode());

        $before = $this->room->liveCode();
        $this->room->forceFill(['qr_token' => Room::newQrToken()])->save();
        $this->assertNotSame($before, $this->room->liveCode());
    }

    public function test_a_room_with_nothing_running_rejects_its_code(): void
    {
        $idle = Room::create(['code' => 'R-3', 'name' => 'Idle', 'type' => 'Hall', 'building' => 'Main', 'floor' => 1, 'capacity' => 50]);
        Sanctum::actingAs($this->student);

        $this->postJson('/api/attendance/check-in-code', ['device_id' => 'phone-1', 'code' => $idle->liveCode()])->assertJsonValidationErrors('code');
    }

    public function test_guessing_is_locked_after_five_wrong_codes(): void
    {
        Sanctum::actingAs($this->student);
        $right = $this->room->liveCode();
        $wrong = str_pad((string) (((int) $right + 1) % 1_000_000), 6, '0', STR_PAD_LEFT);

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/attendance/check-in-code', ['device_id' => 'phone-1', 'code' => $wrong])->assertJsonValidationErrors('code');
        }

        $this->postJson('/api/attendance/check-in-code', ['device_id' => 'phone-1', 'code' => $right])
            ->assertJsonValidationErrors('code')
            ->assertJsonPath('errors.code.0', fn ($m) => str_contains($m, 'Too many wrong codes'));
    }

    public function test_teachers_cannot_use_the_code_endpoint(): void
    {
        $this->postJson('/api/attendance/check-in-code', ['device_id' => 'phone-1', 'code' => $this->room->liveCode()])->assertForbidden();
    }
}
