<?php

namespace App\Notifications;

use App\Models\Booking;
use Illuminate\Notifications\Notification;

/**
 * Generic in-app notice (database channel). Every notice has a `kind` the frontend uses to pick an
 * icon, a title, a message and a link; booking notices also carry the booking's time.
 */
class AppNotice extends Notification
{
    public function __construct(
        public string $kind,
        public string $title,
        public string $message,
        public string $link,
        public ?Booking $booking = null,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toArray(object $notifiable): array
    {
        $b = $this->booking;

        return array_filter([
            'kind' => $this->kind,
            'title' => $this->title,
            'message' => $this->message,
            'link' => $this->link,
            'booking_id' => $b?->id,
            'start_at' => $b?->start_at?->toIso8601ZuluString(),
            'end_at' => $b?->end_at?->toIso8601ZuluString(),
        ], fn ($v) => $v !== null);
    }
}
