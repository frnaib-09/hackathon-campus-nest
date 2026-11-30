<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use App\Enums\Role;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable(['name', 'email', 'password', 'role', 'university_id', 'department', 'batch'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'role' => Role::class,
        ];
    }

    public function hasRole(Role ...$roles): bool
    {
        return in_array($this->role, $roles, true);
    }

    public function isAdmin(): bool
    {
        return $this->role === Role::Admin;
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    /** Class bookings made for this teacher (usually by a batch's student). */
    public function teachingBookings(): HasMany
    {
        return $this->hasMany(Booking::class, 'teacher_id');
    }

    /** "cse 52" / "CSE-52 " → "CSE-52", so batchmates always match. */
    public static function normalizeBatch(?string $batch): ?string
    {
        $batch = strtoupper(trim(preg_replace('/[\s_]+/', '-', (string) $batch), '- '));

        return $batch === '' ? null : $batch;
    }

    public function attendances(): HasMany
    {
        return $this->hasMany(Attendance::class);
    }
}
