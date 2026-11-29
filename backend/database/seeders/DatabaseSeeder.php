<?php

namespace Database\Seeders;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Built-in accounts. Admins can't sign up, so this is the only way an admin is created.
     * The same credentials are shown on the frontend login pages while the app is in testing
     * (frontend/lib/demoAccounts.js) — change both before going live.
     */
    public const ACCOUNTS = [
        [
            'role' => Role::Admin,
            'name' => 'Campus Admin',
            'email' => 'admin@campusnest.test',
            'password' => 'Admin@1234',
            'university_id' => 'ADM-0001',
            'department' => 'Facilities Management',
        ],
        [
            'role' => Role::Teacher,
            'name' => 'Demo Teacher',
            'email' => 'teacher@campusnest.test',
            'password' => 'Teacher@1234',
            'university_id' => 'FAC-0001',
            'department' => 'Computer Science & Engineering',
        ],
        [
            'role' => Role::Student,
            'name' => 'Demo Student',
            'email' => 'student@campusnest.test',
            'password' => 'Student@1234',
            'university_id' => '20240001',
            'department' => 'Computer Science & Engineering',
        ],
    ];

    /**
     * Seed the application's database. Safe to run more than once (php artisan db:seed).
     */
    public function run(): void
    {
        foreach (self::ACCOUNTS as $account) {
            User::updateOrCreate(
                ['email' => $account['email']],
                [
                    'name' => $account['name'],
                    'role' => $account['role'],
                    'university_id' => $account['university_id'],
                    'department' => $account['department'],
                    'password' => Hash::make($account['password']),
                    'email_verified_at' => now(),
                ],
            );
        }
    }
}
