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
                $mine()->with('room')->withCount('attendances')
                    ->whereIn('status', BookingStatus::blocking())
                    ->where('end_at', '>', $now)
                    ->orderBy('start_at')->limit(5)->get()
            ),
            'recent' => BookingResource::collection(
                $mine()->with('room')->latest()->limit(5)->get()
            ),
        ];

        if ($user->role === Role::Student) {
            $data['stats']['check_ins'] = $user->attendances()->count();
            $data['recent_check_ins'] = AttendanceResource::collection(
                $user->attendances()->with('booking.room', 'booking.user')->latest('checked_in_at')->limit(5)->get()
            );
        } else {
            $data['stats']['students_checked_in'] = Attendance::whereIn('booking_id', $mine()->select('id'))->count();
            $data['live'] = BookingResource::collection(
                $mine()->runningNow()->with('room')->withCount('attendances')->get()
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
