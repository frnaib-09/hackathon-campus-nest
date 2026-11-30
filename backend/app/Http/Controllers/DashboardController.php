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
use App\Models\WaitlistEntry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** GET /dashboard — numbers and lists for the overview page, shaped per role. */
class DashboardController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        Booking::releaseNoShows();
        $user = $request->user();

        return response()->json($user->isAdmin() ? $this->admin() : $this->member($user));
    }

    private function member(User $user): array
    {
        $now = now()->utc();
        $mine = fn () => $user->bookings();

        $data = [
            'stats' => [
                'upcoming' => $mine()->where('status', BookingStatus::Approved)->where('end_at', '>', $now)->count(),
                'pending' => $mine()->where('status', BookingStatus::Pending)->where('end_at', '>', $now)->count(),
                'total' => $mine()->count(),
                'cancelled' => $mine()->whereIn('status', [BookingStatus::Cancelled, BookingStatus::Rejected])->count(),
            ],
            'upcoming' => BookingResource::collection(
                $mine()->with('room', 'teacher')->withCount('attendances')
                    ->whereIn('status', BookingStatus::blocking())
                    ->where('end_at', '>', $now)
                    ->orderBy('start_at')->limit(5)->get()
            ),
            'recent' => BookingResource::collection(
                $mine()->with('room', 'teacher', 'canceller')->latest()->limit(5)->get()
            ),
        ];

        if ($user->role === Role::Student) {
            $data['stats']['check_ins'] = $user->attendances()->count();
            $data['batch'] = $user->batch;
            $data['batch_upcoming'] = BookingResource::collection(
                $user->batch
                    ? Booking::with('room', 'user', 'teacher')->where('batch', $user->batch)
                        ->whereIn('status', BookingStatus::blocking())
                        ->where('end_at', '>', $now)->orderBy('start_at')->limit(6)->get()
                    : collect()
            );
            $data['recent_check_ins'] = AttendanceResource::collection(
                $user->attendances()->with('booking.room', 'booking.user')->latest('checked_in_at')->limit(5)->get()
            );
        } else {
            $teaching = fn () => Booking::where(fn ($q) => $q->where('user_id', $user->id)->orWhere('teacher_id', $user->id));
            $data['stats']['students_checked_in'] = Attendance::whereIn('booking_id', $teaching()->select('id'))->count();
            $data['stats']['class_requests'] = $user->teachingBookings()->where('user_id', '!=', $user->id)
                ->whereIn('status', BookingStatus::blocking())->where('end_at', '>', $now)->count();
            $data['live'] = BookingResource::collection(
                $teaching()->runningNow()->with('room', 'user', 'teacher')->withCount('attendances')->get()
            );
            $data['assigned'] = BookingResource::collection(
                $user->teachingBookings()->where('user_id', '!=', $user->id)->with('room', 'user', 'teacher')
                    ->whereIn('status', BookingStatus::blocking())->where('end_at', '>', $now)
                    ->orderBy('start_at')->limit(5)->get()
            );
        }

        return $data;
    }

    /**
     * What the no-show policy achieved: bookings auto-cancelled, rooms given to the waitlist, and
     * room-hours saved (the summed length of every released booking), plus a 14-day trend.
     */
    private function impact(): array
    {
        $noShows = Booking::query()
            ->where('status', BookingStatus::Cancelled->value)
            ->whereNull('cancelled_by')
            ->where('cancel_reason', 'like', Booking::NO_SHOW_PREFIX.'%')
            ->get(['id', 'start_at', 'end_at', 'cancelled_at']);

        $hours = fn ($rows) => round($rows->sum(fn (Booking $b) => $b->start_at->diffInMinutes($b->end_at)) / 60, 1);

        $since = now()->utc()->startOfDay()->subDays(13);
        $trend = collect(range(0, 13))->map(function (int $i) use ($since, $noShows, $hours) {
            $day = $since->copy()->addDays($i);
            $rows = $noShows->filter(fn (Booking $b) => ($b->cancelled_at ?? $b->start_at)->isSameDay($day));

            return ['date' => $day->toDateString(), 'no_shows' => $rows->count(), 'hours' => $hours($rows)];
        });

        $approvedPast = Booking::where('status', BookingStatus::Approved->value)->where('start_at', '<=', now()->utc());

        // Utilisation = actual attendees / room capacity, over every booking with a known actual count.
        $measured = Booking::whereNotNull('actual_attendees')->with('room:id,capacity')->get(['id', 'room_id', 'actual_attendees']);
        $ratios = $measured->filter(fn (Booking $b) => $b->room?->capacity > 0)
            ->map(fn (Booking $b) => min(1, $b->actual_attendees / $b->room->capacity));

        // People whose bookings were over-declared or no-shows, worst first, with their reliability.
        $flagged = User::withReliabilityCounts()
            ->whereHas('bookings', fn ($q) => $q->where('over_declared', true)
                ->orWhere(fn ($w) => $w->where('status', 'cancelled')->whereNull('cancelled_by')->where('cancel_reason', 'like', Booking::NO_SHOW_PREFIX.'%')))
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'role' => $u->role->value,
                'university_id' => $u->university_id,
                'over_declared' => (int) $u->over_declared_count,
                'no_shows' => (int) $u->no_shows_count,
                'reliability' => User::reliabilityScore((int) $u->no_shows_count, (int) $u->over_declared_count),
            ])
            ->sortBy([['over_declared', 'desc'], ['no_shows', 'desc']])
            ->take(8)
            ->values();

        return [
            'total_bookings' => Booking::count(),
            'no_shows' => $noShows->count(),
            'released_to_waitlist' => WaitlistEntry::where('status', WaitlistEntry::BOOKED)->whereNotNull('released_from_booking_id')->count(),
            'waiting' => WaitlistEntry::where('status', WaitlistEntry::WAITING)->count(),
            'room_hours_saved' => $hours($noShows),
            'checked_in_sessions' => (clone $approvedPast)->whereNotNull('checked_in_at')->count(),
            'started_sessions' => (clone $approvedPast)->count(),
            'no_show_minutes' => Booking::noShowMinutes(),
            'avg_utilisation' => $ratios->isEmpty() ? null : (int) round($ratios->avg() * 100),
            'measured_bookings' => $ratios->count(),
            'over_declared' => Booking::where('over_declared', true)->count(),
            'over_declared_ratio' => (int) (Booking::OVER_DECLARED_RATIO * 100),
            'flagged_users' => $flagged,
            'trend' => $trend,
        ];
    }

    private function admin(): array
    {
        $now = now()->utc();
        $todayStart = $now->copy()->startOfDay();
        $todayEnd = $now->copy()->endOfDay();

        $byStatus = Booking::selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status');

        return [
            'stats' => [
                'rooms' => Room::count(),
                'active_rooms' => Room::where('is_active', true)->count(),
                'pending' => Booking::where('status', BookingStatus::Pending)->where('end_at', '>', $now)->count(),
                'today' => Booking::where('status', BookingStatus::Approved)->overlapping($todayStart, $todayEnd)->count(),
                'live' => Booking::runningNow()->count(),
                'students' => User::where('role', Role::Student)->count(),
                'teachers' => User::where('role', Role::Teacher)->count(),
                'check_ins' => Attendance::count(),
                'pending_registrations' => User::where('approval_status', User::PENDING)->where('role', '!=', Role::Admin->value)->count(),
            ],
            'impact' => $this->impact(),
            'by_status' => collect(BookingStatus::cases())->mapWithKeys(fn ($s) => [$s->value => (int) ($byStatus[$s->value] ?? 0)]),
            'top_rooms' => Room::withCount(['bookings' => fn ($q) => $q->where('status', BookingStatus::Approved)])
                ->orderByDesc('bookings_count')->limit(5)->get()
                ->map(fn (Room $r) => ['id' => $r->id, 'code' => $r->code, 'name' => $r->name, 'bookings' => $r->bookings_count]),
            'pending_queue' => BookingResource::collection(
                Booking::with('room', 'user')->where('status', BookingStatus::Pending)
                    ->where('end_at', '>', $now)->orderBy('start_at')->limit(6)->get()
            ),
        ];
    }
}
