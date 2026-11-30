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
            // Admin users list (withReliabilityCounts): no-shows, over-declared bookings and the resulting score.
            'no_shows' => $this->when(isset($this->no_shows_count), fn () => (int) $this->no_shows_count),
            'over_declared' => $this->when(isset($this->over_declared_count), fn () => (int) $this->over_declared_count),
            'reliability' => $this->when(isset($this->no_shows_count, $this->over_declared_count),
                fn () => User::reliabilityScore((int) $this->no_shows_count, (int) $this->over_declared_count)),
            // Registration approval (admin only).
            'approval_status' => $this->when($request->user()?->isAdmin(), fn () => $this->isAdmin() ? User::APPROVED : ($this->approval_status ?? User::APPROVED)),
            'rejection_reason' => $this->when($request->user()?->isAdmin(), fn () => $this->rejection_reason),
            'created_at' => $this->created_at?->toIso8601ZuluString(),
            'bookings_count' => $this->whenCounted('bookings'),
        ];
    }
}
