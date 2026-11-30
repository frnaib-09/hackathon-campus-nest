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
use Illuminate\Support\Facades\RateLimiter;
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

        Booking::releaseNoShows();

        $room = Room::where('qr_token', $data['token'])->first();
        if (! $room) {
            throw ValidationException::withMessages(['token' => 'This QR code is not valid. It may have been replaced.']);
        }

        $booking = $room->bookings()->runningNow()->with('room', 'user', 'teacher')->orderBy('start_at')->first();
        if (! $booking) {
            throw ValidationException::withMessages([
                'token' => "No approved class or session is running in {$room->name} right now.",
            ]);
        }

        return $this->record($booking, $request->user(), 'qr');
    }

    /**
     * POST /attendance/check-in-code  {code}  (students)
     * The 6-digit code under the QR, for when scanning doesn't work. It changes every 5 minutes, so
     * a code passed to someone who isn't in the room expires almost immediately.
     */
    public function checkInWithCode(Request $request): JsonResponse
    {
        $data = $request->validate(['code' => ['required', 'string', 'regex:/^\s*\d{3}\s?\d{3}\s*$/']], [
            'code.regex' => 'Enter the 6-digit code shown under the QR code.',
        ]);
        $code = preg_replace('/\s+/', '', $data['code']);

        // 5 wrong codes → locked out of code check-in for 5 minutes (stops guessing 000000–999999).
        $key = 'checkin-code:'.$request->user()->id;
        if (RateLimiter::tooManyAttempts($key, 5)) {
            $minutes = (int) ceil(RateLimiter::availableIn($key) / 60);
            throw ValidationException::withMessages(['code' => "Too many wrong codes. Try again in {$minutes} min, or scan the QR code."]);
        }

        Booking::releaseNoShows();

        // Only rooms with a session running now can accept a code.
        $booking = Booking::runningNow()->with('room', 'user', 'teacher')->orderBy('start_at')->get()
            ->first(fn (Booking $b) => $b->room->acceptsLiveCode($code));

        if (! $booking) {
            RateLimiter::hit($key, Room::LIVE_CODE_SECONDS);
            throw ValidationException::withMessages([
                'code' => 'This code is wrong or has expired. Codes change every 5 minutes; use the one on the screen now.',
            ]);
        }

        RateLimiter::clear($key);

        return $this->record($booking, $request->user(), 'code');
    }

    private function record(Booking $booking, User $user, string $method): JsonResponse
    {
        $attendance = Attendance::firstOrCreate(
            ['booking_id' => $booking->id, 'user_id' => $user->id],
            ['method' => $method, 'checked_in_at' => now()],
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
        Booking::releaseNoShows();
        $booking->refresh();

        $items = $booking->attendances()->with('user')->orderBy('checked_in_at')->get();

        return response()->json([
            'booking' => new BookingResource($booking->load('room', 'user', 'teacher')),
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

        // Any student, or the class's own teacher/booker marking themselves present.
        $id = trim($data['university_id']);
        $student = User::where('university_id', $id)
            ->where(fn ($q) => $q->where('role', Role::Student)->orWhereIn('id', array_filter([$booking->user_id, $booking->teacher_id])))
            ->first();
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
        abort_unless($user->isAdmin() || $booking->user_id === $user->id || $booking->teacher_id === $user->id, 404);
    }
}
