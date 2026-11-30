<?php

namespace App\Notifications;

use App\Models\Booking;
use Illuminate\Notifications\Notification;

/** In-app: a room you were waiting for was released by a no-show and is now booked for you. */
class WaitlistOffered extends Notification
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
            'kind' => 'waitlist_offered',
            'title' => "{$room} is yours",
            'message' => "The earlier booking was a no-show, so {$room} has been booked for you from the waitlist. "
                .'Check in within '.Booking::noShowMinutes().' minutes or it is released again.',
            'booking_id' => $b->id,
            'start_at' => $b->start_at->toIso8601ZuluString(),
            'end_at' => $b->end_at->toIso8601ZuluString(),
            'link' => '/dashboard/bookings',
        ];
    }
}
