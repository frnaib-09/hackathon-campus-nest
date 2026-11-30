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
#[Hidden(['password', 'remember_token', 'device_id'])]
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
            'device_bound_at' => 'datetime',
            'approved_at' => 'datetime',
        ];
    }

    /** Same default as the column: only registration sets "pending". */
    protected $attributes = ['approval_status' => 'approved'];

    public const PENDING = 'pending';

    public const APPROVED = 'approved';

    public const REJECTED = 'rejected';

    /** Admins are always approved; students/teachers need an admin to approve their sign-up. */
    public function isApproved(): bool
    {
        return $this->isAdmin() || $this->approval_status === self::APPROVED;
    }

    /** Why this account can't sign in yet, or null if it can. */
    public function approvalBlockMessage(): ?string
    {
        return match (true) {
            $this->isApproved() => null,
            $this->approval_status === self::REJECTED => 'Your registration was not approved'
                .($this->rejection_reason ? ": {$this->rejection_reason}" : '.').' Contact the administration office if this is a mistake.',
            default => 'Your account is waiting for an administrator to approve it. You can sign in once it is approved.',
        };
    }

    /**
     * Device binding (anti-proxy) applies to students only: teachers show the QR from shared or
     * projector machines. Off entirely when ATTENDANCE_DEVICE_BINDING=false.
     */
    public function needsDeviceBinding(): bool
    {
        return $this->role === Role::Student && config('attendance.device_binding', true);
    }

    /** Bind $deviceId if no device is bound yet. False if a different device is already bound. */
    public function bindDevice(string $deviceId): bool
    {
        // Atomic: two first logins racing from different phones can't both win.
        $bound = static::whereKey($this->id)->whereNull('device_id')
            ->update(['device_id' => $deviceId, 'device_bound_at' => now()]);

        $this->refresh();

        return $bound === 1 || hash_equals((string) $this->device_id, $deviceId);
    }

    public function resetDevice(): void
    {
        $this->forceFill(['device_id' => null, 'device_bound_at' => null])->save();
    }

    /** Points lost per no-show (auto-cancelled booking) and per over-declared booking. */
    public const RELIABILITY_NO_SHOW_PENALTY = 15;

    public const RELIABILITY_OVER_DECLARED_PENALTY = 10;

    /**
     * Reliability score 0–100 for the person who made bookings: starts at 100 and drops for every
     * booking they never showed up to and every booking where far fewer people came than declared.
     */
    public static function reliabilityScore(int $noShows, int $overDeclared): int
    {
        return max(0, 100 - $noShows * self::RELIABILITY_NO_SHOW_PENALTY - $overDeclared * self::RELIABILITY_OVER_DECLARED_PENALTY);
    }

    /** Adds no_shows_count and over_declared_count to a user query (for reliability). */
    public function scopeWithReliabilityCounts($query): void
    {
        $query->withCount([
            'bookings as no_shows_count' => fn ($q) => $q->where('status', 'cancelled')->whereNull('cancelled_by')
                ->where('cancel_reason', 'like', Booking::NO_SHOW_PREFIX.'%'),
            'bookings as over_declared_count' => fn ($q) => $q->where('over_declared', true),
        ]);
    }

    public function waitlistEntries(): HasMany
    {
        return $this->hasMany(WaitlistEntry::class);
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
