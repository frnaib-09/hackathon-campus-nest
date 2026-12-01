<?php

namespace App\Http\Controllers;

use App\Enums\BookingPurpose;
use App\Enums\BookingStatus;
use App\Enums\BookingType;
use App\Enums\Role;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Models\Room;
use App\Models\User;
use App\Services\Notifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** A student's or teacher's own bookings, plus class bookings made for a teacher. */
class BookingController extends Controller
{
    public const MIN_MINUTES = 15;

    public const MAX_HOURS = 12;

    public const MAX_DAYS_AHEAD = 90;

    /** Purposes only teachers may book. Students may book a class, but must name the teacher. */
    public const TEACHER_ONLY = [BookingPurpose::Lab, BookingPurpose::Exam];

    /**
     * scope = mine (default)  bookings I made
     *         assigned        class bookings students made for me (teachers)
     *         teaching        both of the above (teacher attendance page)
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        Booking::releaseNoShows();
        $user = $request->user();

        $data = $request->validate([
            'status' => ['nullable', Rule::enum(BookingStatus::class)],
            'when' => ['nullable', Rule::in(['upcoming', 'past'])],
            'scope' => ['nullable', Rule::in(['mine', 'assigned', 'teaching'])],
            'type' => ['nullable', Rule::enum(BookingType::class)],
        ]);
        $scope = $data['scope'] ?? 'mine';
        abort_if($scope !== 'mine' && $user->role !== Role::Teacher, 403);

        $bookings = Booking::query()
            ->with('room', 'reviewer', 'teacher', 'user', 'canceller')
            ->withCount('attendances')
            ->when($scope === 'mine', fn ($q) => $q->where('user_id', $user->id))
            ->when($scope === 'assigned', fn ($q) => $q->where('teacher_id', $user->id)->where('user_id', '!=', $user->id))
            ->when($scope === 'teaching', fn ($q) => $q->where(fn ($w) => $w->where('user_id', $user->id)->orWhere('teacher_id', $user->id)))
            ->when($data['status'] ?? null, fn ($q, $s) => $q->where('status', $s))
            ->when($data['type'] ?? null, fn ($q, $t) => $q->where('booking_type', $t))
            ->when(($data['when'] ?? null) === 'upcoming', fn ($q) => $q->where('end_at', '>', now()->utc())->orderBy('start_at'))
            ->when(($data['when'] ?? null) === 'past', fn ($q) => $q->where('end_at', '<=', now()->utc())->orderByDesc('start_at'))
            ->orderByDesc('start_at')
            ->paginate(50);

        return BookingResource::collection($bookings);
    }

    public function store(Request $request): JsonResponse
    {
        Booking::releaseNoShows();

        /** @var User $user */
        $user = $request->user();
        [$data, $start, $end, $room, $teacherId, $batch] = $this->validateBooking($request, $user);

        // Check + insert inside one transaction with the room row locked, so two requests for
        // the same room and time can't both pass the overlap check.
        $result = DB::transaction(function () use ($room, $start, $end, $data, $user, $teacherId, $batch) {
            Room::whereKey($room->id)->lockForUpdate()->first();

            $conflicts = $room->conflictingBookings($start, $end)->orderBy('start_at')->get(['start_at', 'end_at', 'status']);
            if ($conflicts->isNotEmpty()) {
                return $conflicts;
            }

            return Booking::create([
                'room_id' => $room->id,
                'user_id' => $user->id,
                'teacher_id' => $teacherId,
                'batch' => $batch,
                'start_at' => $start,
                'end_at' => $end,
                'attendees' => $data['attendees'],
                'expected_attendees' => $data['expected_attendees'],
                'booking_type' => $data['booking_type'],
                'purpose' => $data['purpose'],
                'title' => trim($data['title']),
                'reason' => trim($data['reason']),
                'course_code' => $data['course_code'] ?? null,
                'contact_phone' => $data['contact_phone'] ?? null,
                'status' => BookingStatus::Pending,
            ]);
        });

        if (! $result instanceof Booking) {
            return response()->json([
                'message' => "{$room->name} is already booked during part of this time. Please choose another time or room, or join the waitlist.",
                'waitlist' => true,
                'conflicts' => $result->map(fn (Booking $b) => [
                    'start_at' => $b->start_at->toIso8601ZuluString(),
                    'end_at' => $b->end_at->toIso8601ZuluString(),
                    'status' => $b->status->value,
                ]),
            ], 409);
        }

        Notifier::bookingRequested($result);

        return (new BookingResource($result->load('room', 'teacher')))
            ->additional(['message' => 'Booking request sent. An administrator will review it soon.'])
            ->response()
            ->setStatusCode(201);
    }

    /**
     * Validates the booking form (also used for waitlist requests).
     *
     * @return array{0: array, 1: Carbon, 2: Carbon, 3: Room, 4: ?int, 5: ?string}
     */
    public function validateBooking(Request $request, User $user): array
    {
        $isStudent = $user->role === Role::Student;

        $data = $request->validate([
            'room_id' => ['required', 'integer', Rule::exists('rooms', 'id')->where('is_active', true)],
            'start_at' => ['required', 'date', 'after:now'],
            'end_at' => ['required', 'date', 'after:start_at'],
            'booking_type' => ['required', Rule::enum(BookingType::class)],
            'expected_attendees' => ['required', 'integer', 'min:1', 'max:10000'],
            // The finer kind inside the type (lecture/lab/exam, meeting/study group). Defaults per type.
            'purpose' => ['nullable', Rule::enum(BookingPurpose::class)],
            'teacher_id' => [
                Rule::requiredIf(fn () => $isStudent && $request->input('booking_type') === BookingType::ClassSession->value
                    && in_array($request->input('purpose'), [null, '', BookingPurpose::Lecture->value], true)),
                'nullable', 'integer',
                Rule::exists('users', 'id')->where('role', Role::Teacher->value),
            ],
            'batch' => [$isStudent ? 'required' : 'nullable', 'string', 'max:30', 'regex:/^[A-Za-z0-9][A-Za-z0-9\s\-_]*$/'],
            'title' => ['required', 'string', 'min:3', 'max:120'],
            'reason' => ['required', 'string', 'min:10', 'max:1000'],
            'university_id' => ['required', 'string', 'max:50'],
            'course_code' => ['nullable', 'string', 'max:30'],
            'contact_phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+\-\s()]{6,30}$/'],
        ], [
            'room_id.exists' => 'This room is not available for booking.',
            'booking_type.required' => 'Choose what the booking is for.',
            'expected_attendees.required' => 'Enter how many people you expect.',
            'expected_attendees.min' => 'At least 1 person.',
            'start_at.after' => 'The start time must be in the future.',
            'end_at.after' => 'The end time must be after the start time.',
            'teacher_id.required' => 'Please choose the teacher whose class this is.',
            'teacher_id.exists' => 'Please choose a teacher from the list.',
            'batch.required' => 'Please enter your batch, e.g. CSE-52.',
            'batch.regex' => 'Use letters, numbers and dashes only, e.g. CSE-52.',
            'contact_phone.regex' => 'Please enter a valid phone number.',
        ]);

        $start = Carbon::parse($data['start_at'])->utc()->second(0);
        $end = Carbon::parse($data['end_at'])->utc()->second(0);
        $room = Room::findOrFail($data['room_id']);
        $type = BookingType::from($data['booking_type']);
        $purpose = isset($data['purpose']) ? BookingPurpose::from($data['purpose']) : $type->purposes()[0];
        $data['purpose'] = $purpose->value;
        $data['attendees'] = (int) $data['expected_attendees'];
        $batch = $isStudent ? User::normalizeBatch($data['batch']) : null;

        // A class is always linked to a teacher: the one picked, or the teacher booking it.
        $teacherId = $purpose === BookingPurpose::Lecture
            ? ($data['teacher_id'] ?? ($user->role === Role::Teacher ? $user->id : null))
            : null;

        $errors = [];
        if (strcasecmp(trim($data['university_id']), (string) $user->university_id) !== 0) {
            $errors['university_id'] = 'This does not match the ID on your account.';
        }
        if ($isStudent && $user->batch && $batch !== $user->batch) {
            $errors['batch'] = "Your account is in batch {$user->batch}. Update it in your profile if that's wrong.";
        }
        if ($start->diffInMinutes($end) < self::MIN_MINUTES) {
            $errors['end_at'] = 'A booking must be at least '.self::MIN_MINUTES.' minutes long.';
        } elseif ($start->diffInMinutes($end) > self::MAX_HOURS * 60) {
            $errors['end_at'] = 'A booking can be at most '.self::MAX_HOURS.' hours long.';
        }
        if ($start->gt(now()->addDays(self::MAX_DAYS_AHEAD))) {
            $errors['start_at'] = 'You can book at most '.self::MAX_DAYS_AHEAD.' days ahead.';
        }
        // Best fit is enforced here too: never more expected people than seats.
        if ($data['expected_attendees'] > $room->capacity) {
            $errors['expected_attendees'] = "{$room->name} seats {$room->capacity} people, fewer than the {$data['expected_attendees']} you expect. Pick a bigger room.";
        }
        if (! in_array($purpose, $type->purposes(), true)) {
            $errors['purpose'] = 'This kind does not match the booking type.';
        }
        if ($isStudent && in_array($purpose, self::TEACHER_ONLY, true)) {
            $errors['purpose'] = 'Only teachers can book rooms for labs and exams.';
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }

        // First booking from an account without a batch saves it to the profile.
        if ($isStudent && ! $user->batch) {
            $user->update(['batch' => $batch]);
        }

        return [$data, $start, $end, $room, $teacherId, $batch];
    }

    /**
     * GET /bookings/needs-report
     * My ended meetings/events (no student attendance) that still need "how many people came?".
     */
    public function needsReport(Request $request): AnonymousResourceCollection
    {
        Booking::releaseNoShows();

        return BookingResource::collection(
            $request->user()->bookings()->with('room')
                ->where('booking_type', '!=', BookingType::ClassSession->value)
                ->where('status', BookingStatus::Approved->value)
                ->whereNull('actual_attendees')
                ->where('end_at', '<=', now()->utc())
                ->where('end_at', '>', now()->utc()->subDays(30))
                ->orderByDesc('end_at')
                ->limit(10)
                ->get()
        );
    }

    /**
     * POST /bookings/{booking}/actual-attendees  {actual_attendees}
     * The organizer reports how many people came to a meeting/event after it ended.
     */
    public function reportActual(Request $request, Booking $booking): BookingResource
    {
        abort_unless($booking->user_id === $request->user()->id, 404);
        $data = $request->validate(['actual_attendees' => ['required', 'integer', 'min:0', 'max:10000']], [
            'actual_attendees.required' => 'Enter how many people attended (0 if nobody came).',
        ]);

        abort_if($booking->type()->takesAttendance(), 422, 'Class attendance is counted from the QR check-ins.');
        abort_if($booking->status !== BookingStatus::Approved, 422, 'Only bookings that took place can be reported.');
        abort_unless($booking->end_at->isPast(), 422, 'You can report attendance once the booking has ended.');
        abort_if($booking->actual_attendees !== null, 422, 'Attendance for this booking was already reported.');

        $booking->recordActualAttendees((int) $data['actual_attendees'], reported: true);

        return (new BookingResource($booking->load('room')))->additional([
            'message' => $booking->over_declared
                ? "Thanks. Only {$booking->actual_attendees} of {$booking->expected_attendees} expected came, so this booking is marked as over-declared. Please book a smaller room next time."
                : 'Thanks, attendance saved.',
        ]);
    }

    public function show(Request $request, Booking $booking): BookingResource
    {
        $this->authorizeView($request->user(), $booking);

        return new BookingResource($booking->load('room', 'reviewer', 'teacher', 'user', 'canceller')->loadCount('attendances'));
    }

    /**
     * The booker can cancel their own booking. The teacher a class was booked for can cancel it too
     * (e.g. the batch booked the wrong time) and must say why.
     */
    public function cancel(Request $request, Booking $booking): BookingResource
    {
        $user = $request->user();
        $this->authorizeView($user, $booking);
        $isOwner = $booking->user_id === $user->id;

        $data = $request->validate([
            'reason' => [$isOwner ? 'nullable' : 'required', 'string', 'min:3', 'max:500'],
        ], ['reason.required' => 'Please tell the batch why you are cancelling.']);

        if (! $booking->isCancellable()) {
            abort(422, 'This booking can no longer be cancelled.');
        }

        $booking->update([
            'status' => BookingStatus::Cancelled,
            'cancel_reason' => $data['reason'] ?? null,
            'cancelled_at' => now(),
            'cancelled_by' => $user->id,
        ]);
        Notifier::bookingCancelledByMember($booking, $user);

        return (new BookingResource($booking->load('room', 'teacher', 'user', 'canceller')))->additional(['message' => 'Booking cancelled.']);
    }

    /**
     * GET /bookings/batch-check?start=&end=&teacher_id=
     * Lets a student see what their batch has already booked before booking again, and warns when
     * the chosen teacher already has a class at that time.
     */
    public function batchCheck(Request $request): JsonResponse
    {
        Booking::releaseNoShows();
        $user = $request->user();

        $data = $request->validate([
            'start' => ['nullable', 'required_with:end', 'date'],
            'end' => ['nullable', 'required_with:start', 'date', 'after:start'],
            'teacher_id' => ['nullable', 'integer'],
        ]);
        $start = isset($data['start']) ? Carbon::parse($data['start'])->utc() : null;
        $end = isset($data['end']) ? Carbon::parse($data['end'])->utc() : null;

        $present = function (Booking $b) use ($start, $end, $user) {
            return (new BookingResource($b))->toArray(request()) + [
                'overlaps' => $start && $b->start_at->lt($end) && $b->end_at->gt($start),
                'mine' => $b->user_id === $user->id,
            ];
        };

        $batchBookings = collect();
        if ($user->batch) {
            $batchBookings = Booking::with('room', 'user', 'teacher')
                ->where('batch', $user->batch)
                ->whereIn('status', BookingStatus::blocking())
                ->where('end_at', '>', now()->utc())
                ->orderBy('start_at')
                ->limit(30)
                ->get()
                ->map($present);
        }

        $teacherClasses = collect();
        if (($data['teacher_id'] ?? null) && $start) {
            $teacherClasses = Booking::with('room', 'user', 'teacher')
                ->where('teacher_id', $data['teacher_id'])
                ->whereIn('status', BookingStatus::blocking())
                ->overlapping($start, $end)
                ->orderBy('start_at')
                ->get()
                ->map($present);
        }

        return response()->json([
            'batch' => $user->batch,
            'batch_bookings' => $batchBookings->values(),
            'overlapping' => $batchBookings->where('overlaps', true)->values(),
            'teacher_classes' => $teacherClasses->values(),
        ]);
    }

    /** GET /teachers — for the "whose class is this?" select. */
    public function teachers(): JsonResponse
    {
        $teachers = User::where('role', Role::Teacher)->orderBy('department')->orderBy('name')
            ->get(['id', 'name', 'department', 'university_id']);

        return response()->json([
            'data' => $teachers,
            'departments' => $teachers->pluck('department')->filter()->unique()->values(),
        ]);
    }

    /** Booker, the class's teacher, or an admin. Others get 404 so IDs can't be probed. */
    private function authorizeView(User $user, Booking $booking): void
    {
        abort_unless($user->isAdmin() || $booking->user_id === $user->id || $booking->teacher_id === $user->id, 404);
    }
}
