<?php

namespace App\Http\Resources;

use App\Models\Booking;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Booking */
class BookingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'room' => new RoomResource($this->whenLoaded('room')),
            'user' => new UserResource($this->whenLoaded('user')),
            'teacher' => $this->whenLoaded('teacher', fn () => $this->teacher ? [
                'id' => $this->teacher->id,
                'name' => $this->teacher->name,
                'department' => $this->teacher->department,
            ] : null),
            'teacher_id' => $this->teacher_id,
            'batch' => $this->batch,
            'start_at' => $this->start_at?->toIso8601ZuluString(),
            'end_at' => $this->end_at?->toIso8601ZuluString(),
            'purpose' => $this->purpose->value,
            'booking_type' => $this->type()->value,
            'expected_attendees' => $this->expected_attendees ?? $this->attendees,
            'actual_attendees' => $this->actual_attendees,
            'over_declared' => (bool) $this->over_declared,
            'needs_report' => $this->needsAttendanceReport(),
            'title' => $this->title,
            'reason' => $this->reason,
            'attendees' => $this->attendees,
            'course_code' => $this->course_code,
            'contact_phone' => $this->contact_phone,
            'status' => $this->status->value,
            'has_ended' => $this->hasEnded(),
            'can_cancel' => $this->isCancellable(),
            'admin_note' => $this->admin_note,
            'reviewed_by' => $this->whenLoaded('reviewer', fn () => $this->reviewer?->name),
            'reviewed_at' => $this->reviewed_at?->toIso8601ZuluString(),
            'cancel_reason' => $this->cancel_reason,
            'cancelled_by' => $this->whenLoaded('canceller', fn () => $this->canceller?->name),
            'auto_cancelled' => $this->isAutoCancelled(),
            'checked_in_at' => $this->checked_in_at?->toIso8601ZuluString(),
            'cancelled_at' => $this->cancelled_at?->toIso8601ZuluString(),
            'attendance_count' => $this->whenCounted('attendances'),
            'created_at' => $this->created_at?->toIso8601ZuluString(),
        ];
    }
}
