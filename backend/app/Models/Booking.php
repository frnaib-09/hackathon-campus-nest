<?php

namespace App\Models;

use App\Enums\BookingPurpose;
use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Notifications\BookingAutoCancelled;
use App\Services\Notifier;
use App\Services\Waitlist;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

#[Fillable([
    'room_id', 'user_id', 'teacher_id', 'batch', 'start_at', 'end_at', 'purpose', 'title', 'reason', 'attendees',
    'course_code', 'contact_phone', 'status', 'admin_note', 'reviewed_by', 'reviewed_at',
    'cancel_reason', 'cancelled_at', 'cancelled_by', 'checked_in_at',
    'booking_type', 'expected_attendees', 'actual_attendees', 'actual_reported_at', 'over_declared',
])]
#[Hidden(['attendance_token'])]
class Booking extends Model
{
    /** Fewer than this share of the expected attendees actually came → "over-declared". */
    public const OVER_DECLARED_RATIO = 0.5;

    protected static function booted(): void
    {
        static::creating(function (Booking $booking) {
            // Every booking gets its own unguessable QR secret (never the booking ID).
            $booking->attendance_token ??= self::newAttendanceToken();
            // Older callers (seeders, waitlist) may only set purpose/attendees: derive the rest.
            $type = BookingType::tryFrom((string) ($booking->booking_type instanceof BookingType ? $booking->booking_type->value : $booking->booking_type));
            $purpose = $booking->purpose instanceof BookingPurpose ? $booking->purpose : BookingPurpose::tryFrom((string) $booking->purpose);
            if (! $type || ($purpose && ! in_array($purpose, $type->purposes(), true))) {
                $booking->booking_type = BookingType::fromPurpose($purpose)->value;
            }
            $booking->expected_attendees ??= $booking->attendees;
            $booking->attendees ??= $booking->expected_attendees;
        });
    }

    public function type(): BookingType
    {
        return $this->booking_type instanceof BookingType ? $this->booking_type : BookingType::from($this->booking_type ?? 'other');
    }

    /**
     * Store how many people came and flag the booking as over-declared when it is below
     * OVER_DECLARED_RATIO of what was expected. Over-declared bookings lower the booker's reliability.
     */
    public function recordActualAttendees(int $actual, bool $reported = false): void
    {
        $expected = (int) ($this->expected_attendees ?: $this->attendees);
        $this->forceFill([
            'actual_attendees' => $actual,
            'actual_reported_at' => $reported ? now() : $this->actual_reported_at,
            'over_declared' => $expected > 0 && $actual < $expected * self::OVER_DECLARED_RATIO,
        ])->save();
    }

    /**
     * Ended classes: the actual number is the attendance count. Runs lazily with releaseNoShows().
     *
     * @return int number of classes finalised
     */
    public static function finalizeEndedClasses(): int
    {
        $ended = static::query()
            ->where('booking_type', BookingType::ClassSession->value)
            ->where('status', BookingStatus::Approved->value)
            ->whereNull('actual_attendees')
            ->where('end_at', '<=', now()->utc())
            ->withCount('attendances')
            ->limit(200)
            ->get();

        foreach ($ended as $booking) {
            $booking->recordActualAttendees($booking->attendances_count);
        }

        return $ended->count();
    }

    /** Meetings/events that ended and still need "how many people came?" from the organizer. */
    public function needsAttendanceReport(): bool
    {
        return ! $this->type()->takesAttendance()
            && $this->status === BookingStatus::Approved
            && $this->actual_attendees === null
            && $this->end_at->isPast();
    }

    public static function newAttendanceToken(): string
    {
        return Str::random(48);
    }

    /** Students may check in this many minutes before a session starts. */
    public const CHECK_IN_EARLY_MINUTES = 15;

    /** Every auto-cancel reason starts with this, so no-shows can be recognised and counted. */
    public const NO_SHOW_PREFIX = 'Cancelled automatically:';

    /** Minutes after the start with no check-in before an approved booking is cancelled (ATTENDANCE_NO_SHOW_MINUTES). */
    public static function noShowMinutes(): int
    {
        return max(1, (int) config('attendance.no_show_minutes', 15));
    }

    /** Minutes after the start during which the booking's QR code accepts scans (ATTENDANCE_WINDOW_MINUTES). */
    public static function windowMinutes(): int
    {
        return max(1, (int) config('attendance.window_minutes', 10));
    }

    public static function noShowReason(): string
    {
        return self::NO_SHOW_PREFIX.' nobody checked in within '.self::noShowMinutes().' minutes of the start time.';
    }

    /**
     * Cancel approved bookings that started noShowMinutes()+ ago with no check-in, free the room and
     * offer it to the next person on the waitlist. Runs every minute from the scheduler, and also
     * lazily on busy endpoints so it works on hosts without a cron worker.
     *
     * @return int number of bookings cancelled
     */
    public static function releaseNoShows(): int
    {
        $overdue = static::query()
            ->where('status', BookingStatus::Approved->value)
            ->whereNull('checked_in_at')
            ->where('start_at', '<=', now()->utc()->subMinutes(self::noShowMinutes()))
            ->whereDoesntHave('attendances')
            ->orderBy('start_at')
            ->pluck('id');

        $count = 0;
        foreach ($overdue as $id) {
            // Conditional update: if a parallel request released it first, this one does nothing.
            $won = static::whereKey($id)
                ->where('status', BookingStatus::Approved->value)
                ->whereNull('checked_in_at')
                ->update([
                    'status' => BookingStatus::Cancelled->value,
                    'cancel_reason' => self::noShowReason(),
                    'cancelled_at' => now(),
                    'cancelled_by' => null,
                    'updated_at' => now(),
                ]);
            if (! $won) {
                continue;
            }
            $count++;

            $booking = static::with('room', 'user')->find($id);
            // Only tell people about rooms released while the slot still matters.
            if ($booking->end_at->isFuture()) {
                rescue(fn () => $booking->user?->notify(new BookingAutoCancelled($booking)));
                rescue(fn () => Waitlist::offerReleasedSlot($booking));
                Notifier::noShowToAdmins($booking);
            }
        }

        // Same lazy maintenance pass: ended classes get their actual attendance count.
        self::finalizeEndedClasses();

        return $count;
    }

    /** Mark the room as in use (first valid scan, a manual mark, or the teacher starting the session). */
    public function markCheckedIn(): void
    {
        if (! $this->checked_in_at) {
            static::whereKey($this->id)->whereNull('checked_in_at')->update(['checked_in_at' => now()]);
            $this->checked_in_at = now();
        }
    }

    public function attendanceWindowOpensAt(): CarbonImmutable
    {
        return $this->start_at->toImmutable();
    }

    public function attendanceWindowClosesAt(): CarbonImmutable
    {
        return $this->start_at->toImmutable()->addMinutes(self::windowMinutes());
    }

    /** "not_open" | "open" | "closed": can the QR be scanned right now? */
    public function attendanceWindowState(): string
    {
        $now = now();

        return match (true) {
            $now->lt($this->attendanceWindowOpensAt()) => 'not_open',
            $now->gte($this->attendanceWindowClosesAt()) => 'closed',
            default => 'open',
        };
    }

    /** The URL inside this booking's QR code. */
    public function checkInUrl(): string
    {
        return rtrim(config('app.frontend_url'), '/').'/checkin/'.$this->attendance_token;
    }

    /** Waitlist entries that got this room after this booking was a no-show. */
    public function waitlistOffers(): HasMany
    {
        return $this->hasMany(WaitlistEntry::class, 'released_from_booking_id');
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function canceller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    public function isAutoCancelled(): bool
    {
        return $this->status === BookingStatus::Cancelled && $this->cancelled_by === null
            && str_starts_with((string) $this->cancel_reason, self::NO_SHOW_PREFIX);
    }

    protected function casts(): array
    {
        return [
            'start_at' => 'datetime',
            'end_at' => 'datetime',
            'reviewed_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'checked_in_at' => 'datetime',
            'actual_reported_at' => 'datetime',
            'expected_attendees' => 'integer',
            'actual_attendees' => 'integer',
            'over_declared' => 'boolean',
            'status' => BookingStatus::class,
            'purpose' => BookingPurpose::class,
            'attendees' => 'integer',
        ];
    }

    public function room(): BelongsTo
    {
        return $this->belongsTo(Room::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function attendances(): HasMany
    {
        return $this->hasMany(Attendance::class);
    }

    /**
     * Half-open interval overlap: [start_at, end_at) ∩ [start, end) ≠ ∅.
     * Back-to-back bookings (one ends 10:00, next starts 10:00) are allowed.
     */
    public function scopeOverlapping(Builder $query, CarbonInterface $start, CarbonInterface $end): void
    {
        $query->where('start_at', '<', $end->copy()->utc())
            ->where('end_at', '>', $start->copy()->utc());
    }

    /** Approved bookings that are running now (check-in opens a little early). */
    public function scopeRunningNow(Builder $query): void
    {
        $now = now()->utc();
        $query->where('status', BookingStatus::Approved->value)
            ->where('start_at', '<=', $now->copy()->addMinutes(self::CHECK_IN_EARLY_MINUTES))
            ->where('end_at', '>', $now);
    }

    public function hasEnded(): bool
    {
        return $this->end_at->isPast();
    }

    public function isCancellable(): bool
    {
        return $this->status->isCancellable() && ! $this->hasEnded();
    }
}
