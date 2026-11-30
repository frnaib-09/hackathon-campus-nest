<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\UserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    private function registration(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Ada Lovelace',
            'email' => 'ada@uni.edu',
            'password' => 'secret-pass-123',
            'password_confirmation' => 'secret-pass-123',
            'university_id' => '20240001',
            'department' => 'Computer Science',
        ], $overrides);
    }

    public function test_student_can_register_and_waits_for_approval(): void
    {
        $this->postJson('/api/auth/student/register', $this->registration(['batch' => 'cse 52']))
            ->assertJsonPath('user.batch', 'CSE-52')
            ->assertCreated()
            ->assertJsonPath('user.role', 'student')
            ->assertJsonPath('pending', true)
            ->assertJsonPath('user.approval_status', 'pending')
            ->assertJsonMissingPath('token');

        $this->assertDatabaseHas('users', ['email' => 'ada@uni.edu', 'role' => 'student', 'approval_status' => 'pending']);
    }

    public function test_pending_and_rejected_accounts_cannot_sign_in_until_an_admin_approves(): void
    {
        $this->postJson('/api/auth/teacher/register', $this->registration())->assertCreated();
        $teacher = User::where('email', 'ada@uni.edu')->firstOrFail();
        $login = ['email' => 'ada@uni.edu', 'password' => 'secret-pass-123'];

        $this->postJson('/api/auth/teacher/login', $login)->assertJsonValidationErrors('email')
            ->assertJsonFragment(['message' => 'Your account is waiting for an administrator to approve it. You can sign in once it is approved.']);

        // Even with a token, a pending account can't use the API.
        $this->withToken($teacher->createToken('x')->plainTextToken)->getJson('/api/dashboard')->assertForbidden();
        $this->app['auth']->forgetGuards(); // the test client keeps the last resolved user otherwise

        $admin = User::factory()->role(Role::Admin)->create();
        $adminToken = $admin->createToken('a')->plainTextToken;
        $this->withToken($adminToken)->getJson('/api/admin/users?approval=pending')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.email', 'ada@uni.edu');
        $this->withToken($adminToken)->getJson('/api/dashboard')->assertJsonPath('stats.pending_registrations', 1);

        // Rejected: sign-in shows the reason.
        $this->withToken($adminToken)->postJson("/api/admin/users/{$teacher->id}/reject", [])->assertJsonValidationErrors('reason');
        $this->withToken($adminToken)->postJson("/api/admin/users/{$teacher->id}/reject", ['reason' => 'Not on the staff list'])->assertOk();
        $this->postJson('/api/auth/teacher/login', $login)->assertJsonValidationErrors('email')
            ->assertJsonFragment(['message' => 'Your registration was not approved: Not on the staff list Contact the administration office if this is a mistake.']);

        // Approved: sign-in works.
        $this->withToken($adminToken)->postJson("/api/admin/users/{$teacher->id}/approve")->assertOk();
        $this->assertSame('approved', $teacher->fresh()->approval_status);
        $this->postJson('/api/auth/teacher/login', $login)->assertOk()->assertJsonStructure(['token']);
    }

    public function test_only_admins_approve_registrations(): void
    {
        $student = User::factory()->create(['role' => Role::Student, 'approval_status' => 'pending']);
        $teacher = User::factory()->role(Role::Teacher)->create();

        $this->withToken($teacher->createToken('t')->plainTextToken)->postJson("/api/admin/users/{$student->id}/approve")->assertForbidden();
        $this->assertSame('pending', $student->fresh()->approval_status);
    }

    public function test_teacher_can_register(): void
    {
        $this->postJson('/api/auth/teacher/register', $this->registration())
            ->assertCreated()
            ->assertJsonPath('user.role', 'teacher');
    }

    public function test_student_registration_requires_a_university_id(): void
    {
        $this->postJson('/api/auth/student/register', $this->registration())->assertJsonValidationErrors('batch');
        $this->postJson('/api/auth/student/register', $this->registration(['university_id' => '', 'batch' => 'CSE-52']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('university_id');
    }

    public function test_unknown_role_is_not_found(): void
    {
        $this->postJson('/api/auth/superuser/register', $this->registration())->assertNotFound();
    }

    public function test_admins_cannot_sign_up(): void
    {
        $this->postJson('/api/auth/admin/register', $this->registration())->assertNotFound();

        $this->assertDatabaseCount('users', 0);
    }

    public function test_seeded_accounts_have_hashed_passwords_and_can_log_in(): void
    {
        $this->seed(DatabaseSeeder::class);

        foreach (UserSeeder::ACCOUNTS as $account) {
            $user = User::where('email', $account['email'])->firstOrFail();
            $this->assertNotSame($account['password'], $user->password);
            $this->assertTrue(Hash::check($account['password'], $user->password));

            $role = $account['role']->value;
            $this->postJson("/api/auth/{$role}/login", ['email' => $account['email'], 'password' => $account['password'], 'device_id' => "device-{$role}"])
                ->assertOk()
                ->assertJsonPath('user.role', $role);
        }

        // Running the seeder again must not create duplicates.
        $this->seed(DatabaseSeeder::class);
        $this->assertDatabaseCount('users', count(UserSeeder::ACCOUNTS));
    }

    public function test_user_can_log_in_through_their_own_portal(): void
    {
        User::factory()->role(Role::Teacher)->create(['email' => 'prof@uni.edu']);

        $this->postJson('/api/auth/teacher/login', ['email' => 'prof@uni.edu', 'password' => 'password'])
            ->assertOk()
            ->assertJsonPath('user.role', 'teacher')
            ->assertJsonStructure(['token']);
    }

    public function test_user_cannot_log_in_through_another_roles_portal(): void
    {
        User::factory()->role(Role::Student)->create(['email' => 'kid@uni.edu']);

        $this->postJson('/api/auth/admin/login', ['email' => 'kid@uni.edu', 'password' => 'password'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');
    }

    public function test_wrong_password_is_rejected(): void
    {
        User::factory()->create(['email' => 'kid@uni.edu']);

        $this->postJson('/api/auth/student/login', ['email' => 'kid@uni.edu', 'password' => 'nope'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');
    }

    public function test_me_and_logout_use_the_token(): void
    {
        User::factory()->create(['email' => 'kid@uni.edu']);
        $token = $this->postJson('/api/auth/student/login', ['email' => 'kid@uni.edu', 'password' => 'password', 'device_id' => 'phone-1'])
            ->json('token');

        $this->withToken($token)->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('user.email', 'kid@uni.edu');

        $this->withToken($token)->postJson('/api/auth/logout')->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_me_requires_authentication(): void
    {
        $this->getJson('/api/auth/me')->assertUnauthorized();
    }
}
