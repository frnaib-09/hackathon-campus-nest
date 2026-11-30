<?php

namespace App\Notifications;

use App\Models\Booking;
use Illuminate\Notifications\Notification;

/** In-app: your booking was cancelled because nobody checked in. */
class BookingAutoCancelled extends Notification
{
    public function __construct(public Booking $booking) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toArray(object $notifiable): array
    {
        $b = $this->booking;
        $room = $b->room?->name ?? 'the room';

        return [
            'kind' => 'booking_auto_cancelled',
            'title' => "{$b->title} was cancelled",
            'message' => 'Nobody checked in within '.Booking::noShowMinutes()." minutes of the start, so {$room} was released for others.",
            'booking_id' => $b->id,
            'start_at' => $b->start_at->toIso8601ZuluString(),
            'end_at' => $b->end_at->toIso8601ZuluString(),
            'link' => '/dashboard/bookings',
        ];
    }
}
