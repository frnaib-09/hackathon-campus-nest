<?php

namespace App\Http\Controllers\Admin;

use App\Enums\BookingStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Models\Room;
use App\Services\Notifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Every booking request goes through here: approve, reject or cancel. */
class BookingController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        Booking::releaseNoShows();

        $data = $request->validate([
            'status' => ['nullable', Rule::enum(BookingStatus::class)],
            'room_id' => ['nullable', 'integer'],
            'q' => ['nullable', 'string', 'max:100'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'when' => ['nullable', Rule::in(['upcoming', 'past'])],
            'id' => ['nullable', 'integer'],
        ]);

        $bookings = Booking::query()
            ->with('room', 'user', 'reviewer', 'teacher', 'canceller')
            ->withCount('attendances')
            ->when($data['id'] ?? null, fn ($q, $id) => $q->whereKey($id))
            ->when($data['status'] ?? null, fn ($q, $s) => $q->where('status', $s))
            ->when($data['room_id'] ?? null, fn ($q, $r) => $q->where('room_id', $r))
            ->when($data['from'] ?? null, fn ($q, $d) => $q->where('end_at', '>', Carbon::parse($d)->utc()))
            ->when($data['to'] ?? null, fn ($q, $d) => $q->where('start_at', '<', Carbon::parse($d)->utc()))
            ->when(($data['when'] ?? null) === 'upcoming', fn ($q) => $q->where('end_at', '>', now()->utc()))
            ->when(($data['when'] ?? null) === 'past', fn ($q) => $q->where('end_at', '<=', now()->utc()))
            ->when($data['q'] ?? null, fn ($q, $s) => $q->where(fn ($w) => $w
                ->where('title', 'like', "%{$s}%")
                ->orWhere('batch', 'like', "%{$s}%")
                ->orWhereHas('user', fn ($u) => $u->where('name', 'like', "%{$s}%")->orWhere('university_id', 'like', "%{$s}%"))
                ->orWhereHas('room', fn ($r) => $r->where('name', 'like', "%{$s}%")->orWhere('code', 'like', "%{$s}%"))))
            // Pending first (oldest request first), then everything else newest first.
            ->orderByRaw("case when status = 'pending' then 0 else 1 end")
            ->orderByRaw("case when status = 'pending' then start_at end asc")
            ->orderByDesc('start_at')
            ->paginate(25);

        return BookingResource::collection($bookings);
    }

    public function approve(Request $request, Booking $booking): JsonResponse
    {
        $data = $request->validate(['note' => ['nullable', 'string', 'max:500']]);

        if ($booking->status !== BookingStatus::Pending) {
            abort(422, 'Only pending bookings can be approved.');
        }
        if ($booking->hasEnded()) {
            abort(422, 'This booking is already in the past.');
        }
        if (! $booking->room->is_active) {
            abort(422, 'This room is closed. Re-open it before approving bookings.');
        }

        $ok = DB::transaction(function () use ($booking, $data, $request) {
            Room::whereKey($booking->room_id)->lockForUpdate()->first();
            if (! $booking->room->isFree($booking->start_at, $booking->end_at, $booking->id)) {
                return false;
            }
            $booking->update([
                'status' => BookingStatus::Approved,
                'admin_note' => $data['note'] ?? null,
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
            ]);

            return true;
        });

        abort_unless($ok, 409, 'Another booking already holds this room at this time.');
        Notifier::bookingApproved($booking);

        return $this->respond($booking, 'Booking approved.');
    }

    public function reject(Request $request, Booking $booking): JsonResponse
    {
        $data = $request->validate(['note' => ['required', 'string', 'min:3', 'max:500']], [
            'note.required' => 'Please tell the requester why the booking was rejected.',
        ]);

        if ($booking->status !== BookingStatus::Pending) {
            abort(422, 'Only pending bookings can be rejected.');
        }

        $booking->update([
            'status' => BookingStatus::Rejected,
            'admin_note' => $data['note'],
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
        ]);
        Notifier::bookingRejected($booking);

        return $this->respond($booking, 'Booking rejected.');
    }

    public function cancel(Request $request, Booking $booking): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:500']]);

        if (! $booking->isCancellable()) {
            abort(422, 'This booking can no longer be cancelled.');
        }

        $booking->update([
            'status' => BookingStatus::Cancelled,
            'cancel_reason' => $data['reason'],
            'cancelled_at' => now(),
            'cancelled_by' => $request->user()->id,
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
        ]);
        Notifier::bookingCancelledByAdmin($booking, $request->user());

        return $this->respond($booking, 'Booking cancelled.');
    }

    private function respond(Booking $booking, string $message): JsonResponse
    {
        return (new BookingResource($booking->load('room', 'user', 'reviewer', 'teacher', 'canceller')))
            ->additional(['message' => $message])
            ->response();
    }
}
