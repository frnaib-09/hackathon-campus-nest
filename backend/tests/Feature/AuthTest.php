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

    public function test_student_can_register_and_gets_a_token(): void
    {
        $this->postJson('/api/auth/student/register', $this->registration(['batch' => 'cse 52']))
            ->assertJsonPath('user.batch', 'CSE-52')
            ->assertCreated()
            ->assertJsonPath('user.role', 'student')
            ->assertJsonStructure(['token', 'user' => ['id', 'name', 'email', 'role']]);

        $this->assertDatabaseHas('users', ['email' => 'ada@uni.edu', 'role' => 'student']);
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
