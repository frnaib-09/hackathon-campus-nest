<?php

namespace App\Http\Controllers\Admin;

use App\Enums\BookingStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\RoomResource;
use App\Models\Room;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class RoomController extends Controller
{
    /** All rooms, including closed ones. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $q = $request->string('q')->trim()->value();

        return RoomResource::collection(
            Room::withCount('bookings')
                ->when($q, fn ($query) => $query->where(fn ($w) => $w
                    ->where('name', 'like', "%{$q}%")
                    ->orWhere('code', 'like', "%{$q}%")
                    ->orWhere('building', 'like', "%{$q}%")))
                ->orderBy('building')->orderBy('code')->get()
        );
    }

    /** Common room types offered even before any room uses them. */
    public const DEFAULT_TYPES = ['Classroom', 'Lecture hall', 'Seminar room', 'Laboratory', 'Computer lab', 'Meeting room', 'Group study', 'Studio', 'Auditorium'];

    /** Choices for the add/edit room form: room types, buildings and features. */
    public function options(): JsonResponse
    {
        $distinct = fn (string $column) => Room::query()->whereNotNull($column)->where($column, '!=', '')
            ->distinct()->orderBy($column)->pluck($column)->all();

        $types = array_values(array_unique(array_merge(self::DEFAULT_TYPES, $distinct('type'))));
        sort($types, SORT_NATURAL | SORT_FLAG_CASE);

        return response()->json([
            'types' => $types,
            'buildings' => $distinct('building'),
            'features' => Room::FEATURES,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $room = Room::create($this->validated($request));

        return (new RoomResource($room))->additional(['message' => 'Room added.'])->response()->setStatusCode(201);
    }

    public function update(Request $request, Room $room): JsonResponse
    {
        $room->update($this->validated($request, $room));

        return (new RoomResource($room))->additional(['message' => 'Room saved.'])->response();
    }

    /** Rooms with upcoming bookings can't be deleted; close them instead (is_active = false). */
    public function destroy(Room $room): JsonResponse
    {
        $upcoming = $room->bookings()
            ->whereIn('status', BookingStatus::blocking())
            ->where('end_at', '>', now()->utc())
            ->exists();

        abort_if($upcoming, 422, 'This room has upcoming bookings. Close it instead, or cancel those bookings first.');

        $room->delete();

        return response()->json(['message' => 'Room deleted.']);
    }

    /** New secret for the door QR code. Old printed codes stop working. */
    public function regenerateQr(Room $room): JsonResponse
    {
        $room->forceFill(['qr_token' => Room::newQrToken()])->save();

        return response()->json(['message' => 'New QR code created. Print it and replace the old one.']);
    }

    private function validated(Request $request, ?Room $room = null): array
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:30', 'regex:/^[A-Za-z0-9\-_.]+$/', Rule::unique('rooms', 'code')->ignore($room)],
            'name' => ['required', 'string', 'max:255'],
            'type' => ['required', 'string', 'max:50'],
            'building' => ['required', 'string', 'max:255'],
            'floor' => ['required', 'integer', 'min:-5', 'max:200'],
            'capacity' => ['required', 'integer', 'min:1', 'max:10000'],
            // Room position for the attendance location check (both or neither).
            'latitude' => ['nullable', 'required_with:longitude', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'required_with:latitude', 'numeric', 'between:-180,180'],
            'radius_meters' => ['nullable', 'integer', 'min:5', 'max:5000'],
            'features' => ['nullable', 'array'],
            'features.*' => [Rule::in(Room::FEATURES)],
            'description' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['boolean'],
        ], ['code.regex' => 'Use letters, numbers and dashes only (e.g. SB-101).']);

        $data['code'] = strtoupper($data['code']);
        $data['features'] = array_values(array_unique($data['features'] ?? []));
        $data['radius_meters'] = $data['radius_meters'] ?? (int) config('attendance.default_radius_meters', 50);

        return $data;
    }
}
