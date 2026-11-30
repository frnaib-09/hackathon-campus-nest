<?php

namespace Database\Seeders;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class UserSeeder extends Seeder
{
    /**
     * Built-in accounts. Admins can't sign up, so this is the only way an admin is created.
     * Passwords are stored as bcrypt hashes (Hash::make), never in plain text.
     * The first account of each role is shown on the frontend login pages while testing
     * (frontend/lib/demoAccounts.js). Change these passwords before going live.
     */
    public const ACCOUNTS = [
        ['role' => Role::Admin, 'name' => 'Campus Admin', 'email' => 'admin@campusnest.test', 'password' => 'Admin@1234', 'university_id' => 'ADM-0001', 'department' => 'Facilities Management'],

        ['role' => Role::Teacher, 'name' => 'Demo Teacher', 'email' => 'teacher@campusnest.test', 'password' => 'Teacher@1234', 'university_id' => 'FAC-0001', 'department' => 'Computer Science & Engineering'],
        ['role' => Role::Teacher, 'name' => 'Dr. Nusrat Jahan', 'email' => 'nusrat@campusnest.test', 'password' => 'Teacher@1234', 'university_id' => 'FAC-0002', 'department' => 'Electrical & Electronic Engineering'],
        ['role' => Role::Teacher, 'name' => 'Prof. Kamal Hossain', 'email' => 'kamal@campusnest.test', 'password' => 'Teacher@1234', 'university_id' => 'FAC-0003', 'department' => 'Business Administration'],

        ['role' => Role::Student, 'name' => 'Demo Student', 'email' => 'student@campusnest.test', 'password' => 'Student@1234', 'university_id' => '20240001', 'department' => 'Computer Science & Engineering', 'batch' => 'CSE-52'],
        ['role' => Role::Student, 'name' => 'Tanvir Ahmed', 'email' => 'tanvir@campusnest.test', 'password' => 'Student@1234', 'university_id' => '20240002', 'department' => 'Computer Science & Engineering', 'batch' => 'CSE-52'],
        ['role' => Role::Student, 'name' => 'Sadia Islam', 'email' => 'sadia@campusnest.test', 'password' => 'Student@1234', 'university_id' => '20240003', 'department' => 'Electrical & Electronic Engineering', 'batch' => 'EEE-50'],
        ['role' => Role::Student, 'name' => 'Rafiul Karim', 'email' => 'rafiul@campusnest.test', 'password' => 'Student@1234', 'university_id' => '20240004', 'department' => 'Business Administration', 'batch' => 'BBA-48'],
        ['role' => Role::Student, 'name' => 'Mehjabin Chowdhury', 'email' => 'mehjabin@campusnest.test', 'password' => 'Student@1234', 'university_id' => '20240005', 'department' => 'Computer Science & Engineering', 'batch' => 'CSE-52'],
    ];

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
                    'batch' => $account['batch'] ?? null,
                    'password' => Hash::make($account['password']),
                    'email_verified_at' => now(),
                ],
            );
        }
    }
}
