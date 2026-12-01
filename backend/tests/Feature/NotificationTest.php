<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Room;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class NotificationTest extends TestCase
{
    use RefreshDatabase;

    private Room $room;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-01 06:00:00');
        $this->room = Room::create(['code' => 'R-1', 'name' => 'Room One', 'type' => 'Seminar room', 'building' => 'Main', 'floor' => 1, 'capacity' => 30]);
        $this->admin = User::factory()->create(['role' => Role::Admin, 'university_id' => 'ADM']);
    }

    private function student(): User
    {
        return User::factory()->create(['role' => Role::Student, 'university_id' => '2024001', 'batch' => 'CSE-52']);
    }

    private function book(User $student): int
    {
        Sanctum::actingAs($student);

        return $this->postJson('/api/bookings', [
            'room_id' => $this->room->id,
            'start_at' => '2026-12-02T04:00:00Z',
            'end_at' => '2026-12-02T05:30:00Z',
            'expected_attendees' => 10,
            'booking_type' => 'meeting',
            'purpose' => 'study_group',
            'title' => 'Group study',
            'reason' => 'Preparing for our final exam together.',
            'university_id' => '2024001',
            'batch' => 'CSE-52',
        ])->assertCreated()->json('data.id');
    }

    public function test_admin_is_notified_of_new_booking_requests(): void
    {
        $id = $this->book($this->student());

        Sanctum::actingAs($this->admin);
        $this->getJson('/api/notifications')
            ->assertOk()
            ->assertJsonPath('unread', 1)
            ->assertJsonPath('data.0.kind', 'booking_requested')
            ->assertJsonPath('data.0.link', "/dashboard/bookings?focus={$id}");
    }

    public function test_admin_is_notified_of_new_sign_ups(): void
    {
        $this->postJson('/api/auth/student/register', [
            'name' => 'New Student',
            'email' => 'new@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'university_id' => '2024999',
            'batch' => 'CSE-52',
        ])->assertCreated();

        Sanctum::actingAs($this->admin);
        $this->getJson('/api/notifications')->assertJsonPath('data.0.kind', 'registration_pending');
    }

    public function test_requester_is_notified_when_admin_approves(): void
    {
        $student = $this->student();
        $id = $this->book($student);

        Sanctum::actingAs($this->admin);
        $this->postJson("/api/admin/bookings/{$id}/approve")->assertOk();

        Sanctum::actingAs($student);
        $this->getJson('/api/notifications')->assertJsonPath('data.0.kind', 'booking_approved');
    }

    public function test_admin_is_notified_when_a_member_cancels(): void
    {
        $student = $this->student();
        $id = $this->book($student);
        $this->postJson("/api/bookings/{$id}/cancel")->assertOk();

        Sanctum::actingAs($this->admin);
        $this->getJson('/api/notifications')
            ->assertJsonPath('unread', 2)
            ->assertJsonFragment(['kind' => 'booking_cancelled']);
    }
}
