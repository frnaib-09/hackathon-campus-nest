<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['booking_id', 'user_id', 'method', 'device_id', 'latitude', 'longitude', 'distance_meters', 'checked_in_at'])]
class Attendance extends Model
{
    protected function casts(): array
    {
        return [
            'checked_in_at' => 'datetime',
            'latitude' => 'float',
            'longitude' => 'float',
            'distance_meters' => 'integer',
        ];
    }

    /** "manual" when the teacher added the student, otherwise "qr" (scan or the code under the QR). */
    public function source(): string
    {
        return $this->method === 'manual' ? 'manual' : 'qr';
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
