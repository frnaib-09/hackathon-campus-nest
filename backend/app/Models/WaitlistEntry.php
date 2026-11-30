<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Someone waiting for a room that was already taken at their time. If the booking holding the
 * room is a no-show, the room is released and offered to the first matching entry (see Waitlist).
 */
#[Fillable(['room_id', 'user_id', 'start_at', 'end_at', 'details', 'status', 'released_from_booking_id', 'booking_id', 'offered_at'])]
class WaitlistEntry extends Model
{
    public const WAITING = 'waiting';

    public const BOOKED = 'booked';

    public const EXPIRED = 'expired';

    public const CANCELLED = 'cancelled';

    protected function casts(): array
    {
        return [
            'start_at' => 'datetime',
            'end_at' => 'datetime',
            'offered_at' => 'datetime',
            'details' => 'array',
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

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function releasedFrom(): BelongsTo
    {
        return $this->belongsTo(Booking::class, 'released_from_booking_id');
    }
}
