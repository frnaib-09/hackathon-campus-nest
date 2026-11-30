<?php

namespace App\Enums;

enum BookingStatus: string
{
    case Pending = 'pending';
    case Approved = 'approved';
    case Rejected = 'rejected';
    case Cancelled = 'cancelled';

    /**
     * Statuses that hold a room's time. A new booking may not overlap any of these, so
     * two people can never request (or be given) the same room at the same time.
     *
     * @return list<string>
     */
    public static function blocking(): array
    {
        return [self::Pending->value, self::Approved->value];
    }

    public function isCancellable(): bool
    {
        return in_array($this, [self::Pending, self::Approved], true);
    }
}
