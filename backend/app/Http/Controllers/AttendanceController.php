<?php

namespace App\Http\Controllers;

use App\Enums\BookingStatus;
use App\Enums\Role;
use App\Http\Resources\AttendanceResource;
use App\Http\Resources\BookingResource;
use App\Models\Attendance;
use App\Models\Booking;
use App\Models\Room;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\ValidationException;

/**
 * QR attendance (bonus feature).
 * Every room has a secret QR token. A student scans the code on the door; if an approved booking
 * is running in that room right now, the student is marked present for it. The booking owner
 * (usually the teacher) sees the list and can add or remove students by hand.
 */
class AttendanceController extends Controller
{
    /** POST /attendance/check-in  {token}  (students) */
    public function checkIn(Request $request): JsonResponse
    {
        $data = $request->validate(['token' => ['required', 'string', 'max:64']]);

        $room = Room::where('qr_token', $data['token'])->first();
        if (! $room) {
            throw ValidationException::withMessages(['token' => 'This QR code is not valid. It may have been replaced.']);
        }

        $booking = $room->bookings()->runningNow()->with('room', 'user')->orderBy('start_at')->first();
        if (! $booking) {
            throw ValidationException::withMessages([
                'token' => "No approved class or session is running in {$room->name} right now.",
            ]);
        }

        $attendance = Attendance::firstOrCreate(
            ['booking_id' => $booking->id, 'user_id' => $request->user()->id],
            ['method' => 'qr', 'checked_in_at' => now()],
        );

        return response()->json([
            'message' => $attendance->wasRecentlyCreated
                ? "You're checked in to {$booking->title}."
                : "You were already checked in to {$booking->title}.",
            'already' => ! $attendance->wasRecentlyCreated,
            'attendance' => new AttendanceResource($attendance),
            'booking' => new BookingResource($booking),
        ], $attendance->wasRecentlyCreated ? 201 : 200);
    }

    /** GET /attendance/mine  (students) */
    public function mine(Request $request): AnonymousResourceCollection
    {
        $items = $request->user()->attendances()
            ->with(['booking.room', 'booking.user'])
            ->latest('checked_in_at')
            ->paginate(50);

        return AttendanceResource::collection($items);
    }

    /** GET /bookings/{booking}/attendance  (booking owner or admin) */
    public function forBooking(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeManage($request->user(), $booking);

        $items = $booking->attendances()->with('user')->orderBy('checked_in_at')->get();

        return response()->json([
            'booking' => new BookingResource($booking->load('room')),
            'data' => AttendanceResource::collection($items),
        ]);
    }

    /** POST /bookings/{booking}/attendance  {university_id}  — mark a student present by hand. */
    public function mark(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeManage($request->user(), $booking);
        $data = $request->validate(['university_id' => ['required', 'string', 'max:50']]);

        if ($booking->status !== BookingStatus::Approved) {
            abort(422, 'Attendance can only be taken for approved bookings.');
        }

        $student = User::where('university_id', trim($data['university_id']))->where('role', Role::Student)->first();
        if (! $student) {
            throw ValidationException::withMessages(['university_id' => 'No student found with this ID.']);
        }

        $attendance = Attendance::firstOrCreate(
            ['booking_id' => $booking->id, 'user_id' => $student->id],
            ['method' => 'manual', 'checked_in_at' => now()],
        );

        return (new AttendanceResource($attendance->load('user')))
            ->response()
            ->setStatusCode($attendance->wasRecentlyCreated ? 201 : 200);
    }

    /** DELETE /attendance/{attendance}  (booking owner or admin) */
    public function destroy(Request $request, Attendance $attendance): JsonResponse
    {
        $this->authorizeManage($request->user(), $attendance->booking);
        $attendance->delete();

        return response()->json(['message' => 'Removed from attendance.']);
    }

    private function authorizeManage(User $user, Booking $booking): void
    {
        abort_unless($user->isAdmin() || $booking->user_id === $user->id, 404);
    }
}
