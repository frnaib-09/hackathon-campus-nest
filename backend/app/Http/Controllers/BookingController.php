<?php

namespace App\Http\Controllers;

use App\Enums\BookingPurpose;
use App\Enums\BookingStatus;
use App\Enums\Role;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Models\Room;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** A student's or teacher's own bookings. */
class BookingController extends Controller
{
    public const MIN_MINUTES = 15;

    public const MAX_HOURS = 12;

    public const MAX_DAYS_AHEAD = 90;

    /** Purposes only teachers may book. */
    public const TEACHER_ONLY = [BookingPurpose::Lecture, BookingPurpose::Lab, BookingPurpose::Exam];

    public function index(Request $request): AnonymousResourceCollection
    {
        $data = $request->validate([
            'status' => ['nullable', Rule::enum(BookingStatus::class)],
            'when' => ['nullable', Rule::in(['upcoming', 'past'])],
        ]);

        $bookings = $request->user()->bookings()
            ->with('room', 'reviewer')
            ->withCount('attendances')
            ->when($data['status'] ?? null, fn ($q, $s) => $q->where('status', $s))
            ->when(($data['when'] ?? null) === 'upcoming', fn ($q) => $q->where('end_at', '>', now()->utc())->orderBy('start_at'))
            ->when(($data['when'] ?? null) === 'past', fn ($q) => $q->where('end_at', '<=', now()->utc())->orderByDesc('start_at'))
            ->orderByDesc('start_at')
            ->paginate(50);

        return BookingResource::collection($bookings);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $data = $request->validate([
            'room_id' => ['required', 'integer', Rule::exists('rooms', 'id')->where('is_active', true)],
            'start_at' => ['required', 'date', 'after:now'],
            'end_at' => ['required', 'date', 'after:start_at'],
            'attendees' => ['required', 'integer', 'min:1', 'max:10000'],
            'purpose' => ['required', Rule::enum(BookingPurpose::class)],
            'title' => ['required', 'string', 'min:3', 'max:120'],
            'reason' => ['required', 'string', 'min:10', 'max:1000'],
            'university_id' => ['required', 'string', 'max:50'],
            'course_code' => ['nullable', 'string', 'max:30'],
            'contact_phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+\-\s()]{6,30}$/'],
        ], [
            'room_id.exists' => 'This room is not available for booking.',
            'start_at.after' => 'The start time must be in the future.',
            'end_at.after' => 'The end time must be after the start time.',
            'contact_phone.regex' => 'Please enter a valid phone number.',
        ]);

        $start = Carbon::parse($data['start_at'])->utc()->second(0);
        $end = Carbon::parse($data['end_at'])->utc()->second(0);
        $room = Room::findOrFail($data['room_id']);
        $purpose = BookingPurpose::from($data['purpose']);

        $errors = [];
        if (strcasecmp(trim($data['university_id']), (string) $user->university_id) !== 0) {
            $errors['university_id'] = 'This does not match the ID on your account.';
        }
        if ($start->diffInMinutes($end) < self::MIN_MINUTES) {
            $errors['end_at'] = 'A booking must be at least '.self::MIN_MINUTES.' minutes long.';
        } elseif ($start->diffInMinutes($end) > self::MAX_HOURS * 60) {
            $errors['end_at'] = 'A booking can be at most '.self::MAX_HOURS.' hours long.';
        }
        if ($start->gt(now()->addDays(self::MAX_DAYS_AHEAD))) {
            $errors['start_at'] = 'You can book at most '.self::MAX_DAYS_AHEAD.' days ahead.';
        }
        if ($data['attendees'] > $room->capacity) {
            $errors['attendees'] = "{$room->name} seats {$room->capacity} people. Pick a bigger room or fewer people.";
        }
        if ($user->role === Role::Student && in_array($purpose, self::TEACHER_ONLY, true)) {
            $errors['purpose'] = 'Only teachers can book rooms for classes, labs and exams.';
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }

        // Check + insert inside one transaction with the room row locked, so two requests for
        // the same room and time can't both pass the overlap check.
        $result = DB::transaction(function () use ($room, $start, $end, $data, $user) {
            Room::whereKey($room->id)->lockForUpdate()->first();

            $conflicts = $room->conflictingBookings($start, $end)->orderBy('start_at')->get(['start_at', 'end_at', 'status']);
            if ($conflicts->isNotEmpty()) {
                return $conflicts;
            }

            return Booking::create([
                'room_id' => $room->id,
                'user_id' => $user->id,
                'start_at' => $start,
                'end_at' => $end,
                'attendees' => $data['attendees'],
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
                'message' => "{$room->name} is already booked during part of this time. Please choose another time or room.",
                'conflicts' => $result->map(fn (Booking $b) => [
                    'start_at' => $b->start_at->toIso8601ZuluString(),
                    'end_at' => $b->end_at->toIso8601ZuluString(),
                    'status' => $b->status->value,
                ]),
            ], 409);
        }

        return (new BookingResource($result->load('room')))
            ->additional(['message' => 'Booking request sent. An administrator will review it soon.'])
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, Booking $booking): BookingResource
    {
        $this->authorizeOwner($request->user(), $booking);

        return new BookingResource($booking->load('room', 'reviewer')->loadCount('attendances'));
    }

    public function cancel(Request $request, Booking $booking): BookingResource
    {
        $this->authorizeOwner($request->user(), $booking);
        $data = $request->validate(['reason' => ['nullable', 'string', 'max:500']]);

        if (! $booking->isCancellable()) {
            abort(422, 'This booking can no longer be cancelled.');
        }

        $booking->update([
            'status' => BookingStatus::Cancelled,
            'cancel_reason' => $data['reason'] ?? null,
            'cancelled_at' => now(),
        ]);

        return (new BookingResource($booking->load('room')))->additional(['message' => 'Booking cancelled.']);
    }

    private function authorizeOwner(User $user, Booking $booking): void
    {
        abort_unless($user->isAdmin() || $booking->user_id === $user->id, 404);
    }
}
