<?php

namespace App\Models;

use App\Enums\BookingPurpose;
use App\Enums\BookingStatus;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'room_id', 'user_id', 'start_at', 'end_at', 'purpose', 'title', 'reason', 'attendees',
    'course_code', 'contact_phone', 'status', 'admin_note', 'reviewed_by', 'reviewed_at',
    'cancel_reason', 'cancelled_at',
])]
class Booking extends Model
{
    /** Students may check in this many minutes before a session starts. */
    public const CHECK_IN_EARLY_MINUTES = 15;

    protected function casts(): array
    {
        return [
            'start_at' => 'datetime',
            'end_at' => 'datetime',
            'reviewed_at' => 'datetime',
            'cancelled_at' => 'datetime',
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
