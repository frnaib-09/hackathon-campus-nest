<?php

namespace App\Http\Controllers;

use App\Http\Resources\RoomResource;
use App\Models\Booking;
use App\Models\WaitlistEntry;
use App\Services\Waitlist;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Waitlist for rooms that are already booked. If the booking holding the room is a no-show,
 * the room goes to the first person waiting (see App\Services\Waitlist).
 */
class WaitlistController extends Controller
{
    /** GET /waitlist — my entries. */
    public function index(Request $request): JsonResponse
    {
        Booking::releaseNoShows();
        Waitlist::expireOld();

        $entries = $request->user()->waitlistEntries()->with('room')->latest()->limit(50)->get();

        return response()->json(['data' => $entries->map(fn (WaitlistEntry $e) => $this->present($e))]);
    }

    /** POST /waitlist — same fields as a booking request. */
    public function store(Request $request, BookingController $bookings): JsonResponse
    {
        Booking::releaseNoShows();
        $user = $request->user();
        [$data, $start, $end, $room, $teacherId, $batch] = $bookings->validateBooking($request, $user);

        if ($room->isFree($start, $end)) {
            abort(422, "{$room->name} is free at this time. Book it directly instead of joining the waitlist.");
        }

        $duplicate = $user->waitlistEntries()->where('room_id', $room->id)->where('status', WaitlistEntry::WAITING)
            ->where('start_at', '<', $end)->where('end_at', '>', $start)->exists();
        if ($duplicate) {
            abort(422, "You are already on the waitlist for {$room->name} at this time.");
        }

        $entry = WaitlistEntry::create([
            'room_id' => $room->id,
            'user_id' => $user->id,
            'start_at' => $start,
            'end_at' => $end,
            'status' => WaitlistEntry::WAITING,
            'details' => [
                'booking_type' => $data['booking_type'],
                'purpose' => $data['purpose'],
                'title' => trim($data['title']),
                'reason' => trim($data['reason']),
                'attendees' => (int) $data['expected_attendees'],
                'expected_attendees' => (int) $data['expected_attendees'],
                'teacher_id' => $teacherId,
                'batch' => $batch,
                'course_code' => $data['course_code'] ?? null,
                'contact_phone' => $data['contact_phone'] ?? null,
            ],
        ]);

        $ahead = WaitlistEntry::where('room_id', $room->id)->where('status', WaitlistEntry::WAITING)
            ->where('start_at', '<', $end)->where('end_at', '>', $start)->where('id', '<', $entry->id)->count();

        return response()->json([
            'message' => "You're on the waitlist for {$room->name}"
                .($ahead ? " ({$ahead} ahead of you)" : ' (first in line)')
                .'. If the current booking is a no-show, the room is booked for you and you get a notification.',
            'data' => $this->present($entry->load('room')),
        ], 201);
    }

    /** DELETE /waitlist/{entry} — leave the waitlist. */
    public function destroy(Request $request, WaitlistEntry $entry): JsonResponse
    {
        abort_unless($entry->user_id === $request->user()->id, 404);
        if ($entry->status === WaitlistEntry::WAITING) {
            $entry->update(['status' => WaitlistEntry::CANCELLED]);
        }

        return response()->json(['message' => 'You left the waitlist.']);
    }

    private function present(WaitlistEntry $e): array
    {
        return [
            'id' => $e->id,
            'room' => new RoomResource($e->room),
            'start_at' => $e->start_at->toIso8601ZuluString(),
            'end_at' => $e->end_at->toIso8601ZuluString(),
            'title' => $e->details['title'] ?? null,
            'status' => $e->status,
            'booking_id' => $e->booking_id,
            'offered_at' => $e->offered_at?->toIso8601ZuluString(),
            'created_at' => $e->created_at?->toIso8601ZuluString(),
        ];
    }
}
