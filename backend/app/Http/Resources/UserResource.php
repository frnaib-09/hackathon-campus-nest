<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin User */
class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'role' => $this->role->value,
            'university_id' => $this->university_id,
            'department' => $this->department,
            'batch' => $this->batch,
            // Admins see whether a device is bound (to reset it); everyone else never sees device data.
            'device_bound' => $this->when($request->user()?->isAdmin(), fn () => $this->device_id !== null),
            'device_bound_at' => $this->when($request->user()?->isAdmin(), fn () => $this->device_bound_at?->toIso8601ZuluString()),
            'created_at' => $this->created_at?->toIso8601ZuluString(),
            'bookings_count' => $this->whenCounted('bookings'),
        ];
    }
}
