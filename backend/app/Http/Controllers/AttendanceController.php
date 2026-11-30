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
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;
use SimpleSoftwareIO\QrCode\Facades\QrCode;

/**
 * QR attendance.
 *
 * Every booking has its own secret token. The teacher shows the booking's QR code; a signed-in
 * student scans it and is marked present if:
 *   - the scan is inside the attendance window (start → start + ATTENDANCE_WINDOW_MINUTES),
 *   - the phone is the device bound to the student's account (anti-proxy),
 *   - that phone hasn't already checked in another student for this booking,
 *   - the phone is within the room's radius (Haversine; ATTENDANCE_LOCATION_CHECK).
 * The older room-door QR and the 6-digit code go through the same checks.
 * After the window closes, the teacher marks latecomers by hand (source "manual").
 */
class AttendanceController extends Controller
{
    /** POST /attendance/check-in  {token, device_id, latitude, longitude, accuracy}  (students) */
    public function checkIn(Request $request): JsonResponse
    {
        $data = $request->validate(['token' => ['required', 'string', 'max:64']] + $this->scanRules());

        Booking::releaseNoShows();

        // A booking's own QR (preferred)…
        $booking = Booking::where('attendance_token', $data['token'])->with('room', 'user', 'teacher')->first();

        // …or the room-door QR, which means "whatever is running in this room now".
        if (! $booking) {
            $room = Room::where('qr_token', $data['token'])->first();
            if (! $room) {
                throw ValidationException::withMessages(['token' => 'This QR code is not valid. Ask your teacher to show the current one.']);
            }
            $booking = $room->bookings()->runningNow()->with('room', 'user', 'teacher')->orderBy('start_at')->first();
            if (! $booking) {
                throw ValidationException::withMessages([
                    'token' => "No approved class or session is running in {$room->name} right now.",
                ]);
            }
        }

        return $this->recordScan($request, $booking, 'qr');
    }

    /**
     * POST /attendance/check-in-code  {code, device_id, latitude, longitude}  (students)
     * The 6-digit code under the room QR, for when scanning doesn't work. It changes every 5 minutes.
     */
    public function checkInWithCode(Request $request): JsonResponse
    {
        $data = $request->validate(['code' => ['required', 'string', 'regex:/^\s*\d{3}\s?\d{3}\s*$/']] + $this->scanRules(), [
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

        $booking = Booking::runningNow()->with('room', 'user', 'teacher')->orderBy('start_at')->get()
            ->first(fn (Booking $b) => $b->room->acceptsLiveCode($code));

        if (! $booking) {
            RateLimiter::hit($key, Room::LIVE_CODE_SECONDS);
            throw ValidationException::withMessages([
                'code' => 'This code is wrong or has expired. Codes change every 5 minutes; use the one on the screen now.',
            ]);
        }

        RateLimiter::clear($key);

        return $this->recordScan($request, $booking, 'code');
    }

    /** Extra fields every scan may send. */
    private function scanRules(): array
    {
        return [
            'device_id' => ['nullable', 'string', 'max:64'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'accuracy' => ['nullable', 'numeric', 'min:0'],
        ];
    }

    /** The one place a student's own check-in is accepted or refused. */
    private function recordScan(Request $request, Booking $booking, string $method): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if ($booking->status !== BookingStatus::Approved) {
            throw ValidationException::withMessages(['token' => 'This session is not active (it was cancelled or never approved).']);
        }

        $type = $booking->type();
        $isOrganizer = $booking->user_id === $user->id || ($type->takesAttendance() && $booking->teacher_id === $user->id);

        // Meetings / club events / other: no student attendance. The organizer scans once = room check-in.
        // Classes scanned by their teacher (or a teacher-booker) also just check the room in.
        if (! $type->takesAttendance() || $user->role !== Role::Student) {
            if (! $isOrganizer) {
                throw ValidationException::withMessages(['token' => $type->takesAttendance()
                    ? 'Only students check in to classes. Teachers see the attendance list in their dashboard.'
                    : "\"{$booking->title}\" is a {$type->label()}: no attendance is taken. Only the person who booked it checks the room in."]);
            }
            if ($booking->checked_in_at) {
                return $this->organizerResponse($booking, false);
            }
            $this->guardWindow($booking);
            $this->guardDevice($user, $request, null);
            $this->guardLocation($booking, $request);
            $booking->markCheckedIn();

            return $this->organizerResponse($booking, true);
        }

        // Scanning twice is harmless: say so before any other check.
        $existing = Attendance::where('booking_id', $booking->id)->where('user_id', $user->id)->first();
        if ($existing) {
            return $this->scanResponse($booking, $existing, false);
        }

        $this->guardWindow($booking);
        $deviceId = $this->guardDevice($user, $request, $booking);
        [$lat, $lng, $distance] = $this->guardLocation($booking, $request);

        try {
            $attendance = Attendance::create([
                'booking_id' => $booking->id,
                'user_id' => $user->id,
                'method' => $method,
                'device_id' => $deviceId,
                'latitude' => $lat,
                'longitude' => $lng,
                'distance_meters' => $distance,
                'checked_in_at' => now(),
            ]);
        } catch (UniqueConstraintViolationException) {
            // Two scans raced: either this student (fine) or this device (refuse).
            $existing = Attendance::where('booking_id', $booking->id)->where('user_id', $user->id)->first();
            if ($existing) {
                return $this->scanResponse($booking, $existing, false);
            }
            throw ValidationException::withMessages([
                'device_id' => 'This device has already been used to check in a student for this session.',
            ]);
        }

        $booking->markCheckedIn();

        return $this->scanResponse($booking, $attendance, true);
    }

    private function organizerResponse(Booking $booking, bool $created): JsonResponse
    {
        return response()->json([
            'message' => $created
                ? "Room checked in for {$booking->title}. It won't be released as a no-show."
                : "The room was already checked in for {$booking->title}.",
            'already' => ! $created,
            'organizer' => true,
            'booking' => new BookingResource($booking),
        ], $created ? 201 : 200);
    }

    /** Scans only count from the start until start + ATTENDANCE_WINDOW_MINUTES. */
    private function guardWindow(Booking $booking): void
    {
        $window = $booking->attendanceWindowState();
        if ($window === 'not_open') {
            throw ValidationException::withMessages([
                'token' => 'Attendance opens when the session starts, at '.$booking->start_at->toIso8601ZuluString().'. Scan again then.',
            ]);
        }
        if ($window === 'closed') {
            throw ValidationException::withMessages(['token' => $booking->type()->takesAttendance()
                ? 'Attendance window closed, ask your teacher.'
                : 'The check-in window for this booking has closed (it is only open for the first '.Booking::windowMinutes().' minutes).']);
        }
    }

    /**
     * Device binding (anti-proxy): one account ↔ one phone. With $booking (student attendance),
     * also one phone ↔ one student per booking. Returns the device ID to store, if any.
     */
    private function guardDevice(User $user, Request $request, ?Booking $booking): ?string
    {
        if (! $user->needsDeviceBinding()) {
            return null;
        }
        $deviceId = trim((string) $request->input('device_id'));
        if ($deviceId === '') {
            throw ValidationException::withMessages(['device_id' => 'Your device could not be identified. Reload the page and try again.']);
        }
        if (! $user->bindDevice($deviceId)) {
            throw ValidationException::withMessages([
                'device_id' => 'Your account is linked to a different device. Use your own phone, or ask an admin to reset your device.',
            ]);
        }
        if ($booking && Attendance::where('booking_id', $booking->id)->where('device_id', $deviceId)->exists()) {
            throw ValidationException::withMessages([
                'device_id' => 'This device has already been used to check in a student for this session.',
            ]);
        }

        return $deviceId;
    }

    /**
     * Location: the phone must be inside the room's radius (ATTENDANCE_LOCATION_CHECK).
     *
     * @return array{0: ?float, 1: ?float, 2: ?int} latitude, longitude, distance in metres
     */
    private function guardLocation(Booking $booking, Request $request): array
    {
        $room = $booking->room;
        $lat = $request->filled('latitude') ? (float) $request->input('latitude') : null;
        $lng = $request->filled('longitude') ? (float) $request->input('longitude') : null;
        $distance = null;
        if ($room->hasLocation() && $lat !== null && $lng !== null) {
            $distance = (int) round($room->distanceTo($lat, $lng));
        }
        if (config('attendance.location_check') && $room->hasLocation()) {
            if ($distance === null) {
                throw ValidationException::withMessages([
                    'location' => 'Turn on location access so we can confirm you are in the room, then try again.',
                ]);
            }
            if ($distance > $room->radius()) {
                throw ValidationException::withMessages([
                    'location' => "You seem to be about {$distance} m from {$room->name}. You must be within {$room->radius()} m to check in.",
                ]);
            }
        }

        return [$lat, $lng, $distance];
    }

    private function scanResponse(Booking $booking, Attendance $attendance, bool $created): JsonResponse
    {
        return response()->json([
            'message' => $created
                ? "You're checked in to {$booking->title}."
                : "You were already checked in to {$booking->title}.",
            'already' => ! $created,
            'attendance' => new AttendanceResource($attendance),
            'booking' => new BookingResource($booking),
        ], $created ? 201 : 200);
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

    /**
     * GET /bookings/{booking}/qr  (booking owner, the class's teacher, or admin)
     * The booking's own QR code. It only works during the attendance window.
     */
    public function bookingQr(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeManage($request->user(), $booking);
        abort_if($booking->status !== BookingStatus::Approved, 422, 'The QR code is only available for approved bookings.');
        abort_unless($booking->type()->takesAttendance(), 422, 'Meetings and events take no attendance: the organizer checks in by scanning the QR on the room door.');

        $url = $booking->checkInUrl();

        return response()->json([
            'url' => $url,
            'svg' => (string) QrCode::format('svg')->size(320)->margin(1)->errorCorrection('M')->generate($url),
        ] + $this->windowInfo($booking));
    }

    /** POST /bookings/{booking}/start — the teacher confirms the session is happening (counts as check-in). */
    public function start(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeManage($request->user(), $booking);
        Booking::releaseNoShows();
        $booking->refresh();

        abort_if($booking->status !== BookingStatus::Approved, 422, 'Only approved bookings can be started. This one may have been released as a no-show.');
        abort_if($booking->hasEnded(), 422, 'This session has already ended.');
        abort_unless($booking->type()->takesAttendance(), 422, 'For meetings and events, check in by scanning the QR code on the room door.');
        abort_if(now()->lt($booking->start_at->copy()->subMinutes(Booking::CHECK_IN_EARLY_MINUTES)), 422,
            'You can start the session up to '.Booking::CHECK_IN_EARLY_MINUTES.' minutes before it begins.');

        $booking->markCheckedIn();

        return response()->json(['message' => 'Session started. The room is marked as in use.', 'checked_in_at' => $booking->fresh()->checked_in_at?->toIso8601ZuluString()]);
    }

    /** GET /bookings/{booking}/attendance  (booking owner or admin). Polled every few seconds. */
    public function forBooking(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeManage($request->user(), $booking);
        Booking::releaseNoShows();
        $booking->refresh();

        $items = $booking->attendances()->with('user')->orderBy('checked_in_at')->get();

        return response()->json([
            'booking' => new BookingResource($booking->load('room', 'user', 'teacher')),
            'data' => AttendanceResource::collection($items),
            'present' => $items->count(),
        ] + $this->windowInfo($booking));
    }

    /** Attendance window and check-in state, with the server time so the countdown is accurate. */
    private function windowInfo(Booking $booking): array
    {
        return [
            'window' => [
                'opens_at' => $booking->attendanceWindowOpensAt()->toIso8601ZuluString(),
                'closes_at' => $booking->attendanceWindowClosesAt()->toIso8601ZuluString(),
                'minutes' => Booking::windowMinutes(),
                'state' => $booking->attendanceWindowState(),
            ],
            'checked_in_at' => $booking->checked_in_at?->toIso8601ZuluString(),
            'no_show_at' => $booking->start_at->copy()->addMinutes(Booking::noShowMinutes())->toIso8601ZuluString(),
            'location_check' => (bool) config('attendance.location_check') && $booking->room?->hasLocation(),
            'server_now' => now()->toIso8601ZuluString(),
        ];
    }

    /** POST /bookings/{booking}/attendance  {university_id}  — mark a student present by hand (e.g. latecomers). */
    public function mark(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeManage($request->user(), $booking);
        $data = $request->validate(['university_id' => ['required', 'string', 'max:50']]);

        if ($booking->status !== BookingStatus::Approved) {
            abort(422, 'Attendance can only be taken for approved bookings.');
        }
        abort_unless($booking->type()->takesAttendance(), 422, 'Meetings and events take no attendance. The organizer reports how many came after it ends.');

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
        $booking->markCheckedIn();
        $this->refreshActual($booking);

        return (new AttendanceResource($attendance->load('user')))
            ->response()
            ->setStatusCode($attendance->wasRecentlyCreated ? 201 : 200);
    }

    /** DELETE /attendance/{attendance}  (booking owner or admin) */
    public function destroy(Request $request, Attendance $attendance): JsonResponse
    {
        $this->authorizeManage($request->user(), $attendance->booking);
        $attendance->delete();
        $this->refreshActual($attendance->booking);

        return response()->json(['message' => 'Removed from attendance.']);
    }

    /** A class that already ended keeps its actual count (and over-declared flag) in step with edits. */
    private function refreshActual(Booking $booking): void
    {
        if ($booking->type()->takesAttendance() && $booking->actual_attendees !== null) {
            $booking->recordActualAttendees($booking->attendances()->count());
        }
    }

    private function authorizeManage(User $user, Booking $booking): void
    {
        abort_unless($user->isAdmin() || $booking->user_id === $user->id || $booking->teacher_id === $user->id, 404);
    }
}
