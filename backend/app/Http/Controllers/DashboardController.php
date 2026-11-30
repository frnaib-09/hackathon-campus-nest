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
            ],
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
