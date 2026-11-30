<?php

namespace App\Http\Controllers;

use App\Enums\BookingStatus;
use App\Http\Resources\RoomResource;
use App\Models\Booking;
use App\Models\Room;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use SimpleSoftwareIO\QrCode\Facades\QrCode;

class RoomController extends Controller
{
    /**
     * Public room search used by the home page finder and the booking form.
     *
     *   min_capacity  only rooms that seat at least this many people (from "How many people?")
     *   start, end    ISO datetimes; adds `available` to every room for that time range
     *   available     1 = only return rooms that are free for start–end
     *   building, type, features[], q
     *
     * Results are sorted: free rooms first, then the smallest room that fits (best fit).
     */
    public function index(Request $request): JsonResponse
    {
        Booking::releaseNoShows();

        $data = $request->validate([
            'min_capacity' => ['nullable', 'integer', 'min:1', 'max:10000'],
            'building' => ['nullable', 'string', 'max:255'],
            'type' => ['nullable', 'string', 'max:50'],
            'features' => ['nullable', 'array'],
            'features.*' => [Rule::in(Room::FEATURES)],
            'q' => ['nullable', 'string', 'max:100'],
            'start' => ['nullable', 'required_with:end', 'date'],
            'end' => ['nullable', 'required_with:start', 'date', 'after:start'],
            'available' => ['nullable', 'boolean'],
        ]);

        $query = Room::query()
            ->where('is_active', true)
            ->when($data['min_capacity'] ?? null, fn ($q, $n) => $q->fits((int) $n))
            ->when($data['building'] ?? null, fn ($q, $b) => $q->where('building', $b))
            ->when($data['type'] ?? null, fn ($q, $t) => $q->where('type', $t))
            ->when($data['q'] ?? null, fn ($q, $s) => $q->where(fn ($w) => $w
                ->where('name', 'like', "%{$s}%")
                ->orWhere('code', 'like', "%{$s}%")
                ->orWhere('building', 'like', "%{$s}%")));

        foreach ($data['features'] ?? [] as $feature) {
            $query->whereJsonContains('features', $feature);
        }

        $rooms = $query->orderBy('capacity')->orderBy('code')->get();

        if (isset($data['start'])) {
            $start = Carbon::parse($data['start'])->utc();
            $end = Carbon::parse($data['end'])->utc();
            $busy = Booking::query()
                ->whereIn('room_id', $rooms->modelKeys())
                ->whereIn('status', BookingStatus::blocking())
                ->overlapping($start, $end)
                ->pluck('room_id')
                ->flip();

            $rooms->each(fn (Room $r) => $r->setAttribute('available', ! $busy->has($r->id)));

            if ($request->boolean('available')) {
                $rooms = $rooms->filter(fn (Room $r) => $r->available)->values();
            }
            // Stable sort keeps capacity order inside each group.
            $rooms = $rooms->sortBy(fn (Room $r) => $r->available ? 0 : 1)->values();
        }

        $all = Room::where('is_active', true);

        return response()->json([
            'data' => RoomResource::collection($rooms),
            'meta' => [
                'total' => $rooms->count(),
                'buildings' => (clone $all)->distinct()->orderBy('building')->pluck('building'),
                'types' => (clone $all)->distinct()->orderBy('type')->pluck('type'),
                'features' => Room::FEATURES,
                'max_capacity' => (int) (clone $all)->max('capacity'),
            ],
        ]);
    }

    public function show(Room $room): RoomResource
    {
        abort_unless($room->is_active || request()->user('sanctum')?->isAdmin(), 404);

        return new RoomResource($room);
    }

    /**
     * Busy time ranges for one room between `from` and `to` (default: the next 7 days).
     * Visitors only see times; the owner and admins also see the booking title.
     */
    public function schedule(Request $request, Room $room): JsonResponse
    {
        Booking::releaseNoShows();

        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after:from'],
        ]);

        $from = isset($data['from']) ? Carbon::parse($data['from'])->utc() : now()->utc()->startOfDay();
        $to = isset($data['to']) ? Carbon::parse($data['to'])->utc() : $from->copy()->addDays(7);
        abort_if($from->diffInDays($to) > 62, 422, 'Please ask for at most two months at a time.');

        $viewer = $request->user('sanctum');

        $busy = $room->bookings()
            ->whereIn('status', BookingStatus::blocking())
            ->overlapping($from, $to)
            ->orderBy('start_at')
            ->get()
            ->map(fn (Booking $b) => [
                'start_at' => $b->start_at->toIso8601ZuluString(),
                'end_at' => $b->end_at->toIso8601ZuluString(),
                'status' => $b->status->value,
                'title' => $viewer && ($viewer->isAdmin() || $viewer->id === $b->user_id) ? $b->title : null,
                'mine' => $viewer?->id === $b->user_id,
            ]);

        return response()->json(['data' => $busy]);
    }

    /**
     * QR code for the room door (teachers and admins). Students scan it to check in.
     * Not given to students, so nobody can check in without being in front of the door.
     */
    public function qr(Room $room): JsonResponse
    {
        $url = $room->checkInUrl();

        return response()->json([
            'room' => new RoomResource($room),
            'url' => $url,
            'svg' => (string) QrCode::format('svg')->size(320)->margin(1)->errorCorrection('M')->generate($url),
            // Shown under the QR on screen (never printed): for students whose camera can't scan.
            'live_code' => [
                'code' => $room->liveCode(),
                'expires_at' => now()->setTimestamp((Room::liveCodeWindow() + 1) * Room::LIVE_CODE_SECONDS)->utc()->toIso8601ZuluString(),
                'period_seconds' => Room::LIVE_CODE_SECONDS,
            ],
        ]);
    }
}
