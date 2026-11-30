<?php

namespace App\Services;

use App\Enums\BookingStatus;
use App\Http\Controllers\BookingController;
use App\Models\Booking;
use App\Models\Room;
use App\Models\WaitlistEntry;
use App\Notifications\WaitlistOffered;
use Illuminate\Support\Facades\DB;

/**
 * Gives a room released by a no-show to the people waiting for it, first come first served.
 *
 * The released time has already started, so there is no time for an admin review: the person gets
 * an approved booking straight away (from now until the end of the time they asked for) and an
 * in-app notification. They then need to check in like everyone else, or it is released again.
 */
class Waitlist
{
    /** @return int number of waitlist entries that got a booking */
    public static function offerReleasedSlot(Booking $released): int
    {
        self::expireOld();

        $entries = WaitlistEntry::query()
            ->where('room_id', $released->room_id)
            ->where('status', WaitlistEntry::WAITING)
            ->where('start_at', '<', $released->end_at)
            ->where('end_at', '>', now()->utc()->addMinutes(BookingController::MIN_MINUTES))
            ->where('end_at', '>', $released->start_at)
            ->orderBy('created_at')
            ->orderBy('id')
            ->get();

        $given = 0;
        foreach ($entries as $entry) {
            if (self::book($entry, $released)) {
                $given++;
            }
        }

        return $given;
    }

    private static function book(WaitlistEntry $entry, Booking $released): bool
    {
        // The slot may already be running: start now (to the next minute) if their start has passed.
        $start = $entry->start_at->copy()->utc()->max(now()->utc()->addMinute()->second(0));
        $end = $entry->end_at->copy()->utc();
        if ($start->diffInMinutes($end, false) < BookingController::MIN_MINUTES) {
            return false;
        }

        $booking = DB::transaction(function () use ($entry, $released, $start, $end) {
            $room = Room::whereKey($entry->room_id)->lockForUpdate()->first();
            $fresh = WaitlistEntry::whereKey($entry->id)->lockForUpdate()->first();
            if (! $room || ! $room->is_active || $fresh?->status !== WaitlistEntry::WAITING || ! $room->isFree($start, $end)) {
                return null;
            }

            $d = $entry->details ?? [];
            $booking = Booking::create([
                'room_id' => $entry->room_id,
                'user_id' => $entry->user_id,
                'teacher_id' => $d['teacher_id'] ?? null,
                'batch' => $d['batch'] ?? null,
                'start_at' => $start,
                'end_at' => $end,
                'purpose' => $d['purpose'] ?? 'other',
                'booking_type' => $d['booking_type'] ?? null,
                'expected_attendees' => $d['expected_attendees'] ?? ($d['attendees'] ?? 1),
                'title' => $d['title'] ?? 'Waitlist booking',
                'reason' => $d['reason'] ?? 'Room released to the waitlist.',
                'attendees' => $d['attendees'] ?? 1,
                'course_code' => $d['course_code'] ?? null,
                'contact_phone' => $d['contact_phone'] ?? null,
                'status' => BookingStatus::Approved,
                'admin_note' => "Given to you from the waitlist: the previous booking (#{$released->id}) was a no-show.",
                'reviewed_at' => now(),
            ]);

            $fresh->update([
                'status' => WaitlistEntry::BOOKED,
                'booking_id' => $booking->id,
                'released_from_booking_id' => $released->id,
                'offered_at' => now(),
            ]);

            return $booking;
        });

        if (! $booking) {
            return false;
        }

        rescue(fn () => $entry->user?->notify(new WaitlistOffered($booking->load('room'))));

        return true;
    }

    /** Entries whose time has passed can never be offered. */
    public static function expireOld(): void
    {
        WaitlistEntry::where('status', WaitlistEntry::WAITING)
            ->where('end_at', '<=', now()->utc())
            ->update(['status' => WaitlistEntry::EXPIRED, 'updated_at' => now()]);
    }
}
