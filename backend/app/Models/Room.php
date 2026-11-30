<?php

namespace App\Models;

use App\Enums\BookingStatus;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

#[Fillable(['code', 'name', 'type', 'building', 'floor', 'capacity', 'features', 'description', 'is_active'])]
#[Hidden(['qr_token'])]
class Room extends Model
{
    public const FEATURES = ['projector', 'whiteboard', 'video', 'accessible', 'computers', 'ac'];

    protected static function booted(): void
    {
        static::creating(function (Room $room) {
            $room->qr_token ??= self::newQrToken();
        });
    }

    public static function newQrToken(): string
    {
        return Str::random(40);
    }

    protected function casts(): array
    {
        return [
            'features' => 'array',
            'is_active' => 'boolean',
            'floor' => 'integer',
            'capacity' => 'integer',
        ];
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    /** Rooms that can seat at least $people. */
    public function scopeFits(Builder $query, int $people): void
    {
        $query->where('capacity', '>=', $people);
    }

    /** Rooms with no pending/approved booking overlapping [start, end). */
    public function scopeFreeBetween(Builder $query, CarbonInterface $start, CarbonInterface $end): void
    {
        $query->whereDoesntHave('bookings', fn ($q) => $q
            ->whereIn('status', BookingStatus::blocking())
            ->overlapping($start, $end));
    }

    /** Pending/approved bookings in this room that overlap [start, end). */
    public function conflictingBookings(CarbonInterface $start, CarbonInterface $end, ?int $ignoreId = null)
    {
        return $this->bookings()
            ->whereIn('status', BookingStatus::blocking())
            ->when($ignoreId, fn ($q) => $q->whereKeyNot($ignoreId))
            ->overlapping($start, $end);
    }

    public function isFree(CarbonInterface $start, CarbonInterface $end, ?int $ignoreId = null): bool
    {
        return ! $this->conflictingBookings($start, $end, $ignoreId)->exists();
    }

    /** The URL inside the room's QR code. Opening it on a phone checks the student in. */
    public function checkInUrl(): string
    {
        return rtrim(config('app.frontend_url'), '/').'/checkin/'.$this->qr_token;
    }
}
