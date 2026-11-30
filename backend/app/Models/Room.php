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

#[Fillable(['code', 'name', 'type', 'building', 'floor', 'latitude', 'longitude', 'radius_meters', 'capacity', 'features', 'description', 'is_active'])]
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
            'latitude' => 'float',
            'longitude' => 'float',
            'radius_meters' => 'integer',
        ];
    }

    public function hasLocation(): bool
    {
        return $this->latitude !== null && $this->longitude !== null;
    }

    /** Allowed distance for check-in, in metres. */
    public function radius(): int
    {
        return $this->radius_meters ?: (int) config('attendance.default_radius_meters', 50);
    }

    /** Great-circle distance in metres from this room to a point (Haversine formula). */
    public function distanceTo(float $lat, float $lng): float
    {
        $earth = 6_371_000; // mean Earth radius, metres
        $dLat = deg2rad($lat - $this->latitude);
        $dLng = deg2rad($lng - $this->longitude);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($this->latitude)) * cos(deg2rad($lat)) * sin($dLng / 2) ** 2;

        return 2 * $earth * asin(min(1.0, sqrt($a)));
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

    /** The 6-digit check-in code below the QR changes every this many seconds. */
    public const LIVE_CODE_SECONDS = 300;

    /** A code from the previous window is still accepted this long after it changes (typing in progress). */
    public const LIVE_CODE_GRACE_SECONDS = 20;

    /**
     * 6-digit code for one 5-minute window. Derived (HMAC) from the app key and the room's secret
     * QR token, so it is never stored, can't be guessed from earlier codes, and changes when the QR
     * code is regenerated. A code shared with someone outside stops working within 5 minutes.
     */
    public function liveCode(?int $window = null): string
    {
        $window ??= self::liveCodeWindow();
        $hash = hash_hmac('sha256', "room:{$this->id}:{$window}", config('app.key').'|'.$this->qr_token);

        return str_pad((string) (hexdec(substr($hash, 0, 12)) % 1_000_000), 6, '0', STR_PAD_LEFT);
    }

    public static function liveCodeWindow(): int
    {
        return intdiv(now()->getTimestamp(), self::LIVE_CODE_SECONDS);
    }

    /** Does $code match this room right now (current window, or the previous one during the grace period)? */
    public function acceptsLiveCode(string $code): bool
    {
        $window = self::liveCodeWindow();
        if (hash_equals($this->liveCode($window), $code)) {
            return true;
        }
        $intoWindow = now()->getTimestamp() - $window * self::LIVE_CODE_SECONDS;

        return $intoWindow < self::LIVE_CODE_GRACE_SECONDS && hash_equals($this->liveCode($window - 1), $code);
    }

    /** The URL inside the room's QR code. Opening it on a phone checks the student in. */
    public function checkInUrl(): string
    {
        return rtrim(config('app.frontend_url'), '/').'/checkin/'.$this->qr_token;
    }
}
