<?php

namespace App\Http\Resources;

use App\Models\Room;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Room */
class RoomResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'type' => $this->type,
            'building' => $this->building,
            'floor' => $this->floor,
            'capacity' => $this->capacity,
            'latitude' => $this->latitude,
            'longitude' => $this->longitude,
            'radius_meters' => $this->radius_meters,
            'features' => $this->features ?? [],
            'description' => $this->description,
            'is_active' => $this->is_active,
            // Set by RoomController@index when a time range is given.
            'available' => $this->when(isset($this->available), fn () => (bool) $this->available),
            'bookings_count' => $this->whenCounted('bookings'),
        ];
    }
}
