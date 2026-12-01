<?php

namespace App\Http\Controllers\Admin;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\Notifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $data = $request->validate([
            'role' => ['nullable', Rule::enum(Role::class)],
            'q' => ['nullable', 'string', 'max:100'],
            'approval' => ['nullable', Rule::in([User::PENDING, User::APPROVED, User::REJECTED])],
        ]);

        return UserResource::collection(
            User::withCount('bookings')->withReliabilityCounts()
                ->when($data['role'] ?? null, fn ($q, $r) => $q->where('role', $r))
                ->when($data['approval'] ?? null, fn ($q, $a) => $q->where('approval_status', $a))
                ->when($data['q'] ?? null, fn ($q, $s) => $q->where(fn ($w) => $w
                    ->where('name', 'like', "%{$s}%")
                    ->orWhere('email', 'like', "%{$s}%")
                    ->orWhere('university_id', 'like', "%{$s}%")))
                ->orderBy('role')->orderBy('name')
                ->paginate(50)
        );
    }

    /**
     * POST /admin/users/{user}/reset-device
     * Unbinds the student's device (lost or new phone). Their next sign-in binds the new device.
     */
    public function resetDevice(User $user): JsonResponse
    {
        $user->resetDevice();

        return response()->json(['message' => "{$user->name} can now sign in on a new device."]);
    }

    /** POST /admin/users/{user}/approve — the student/teacher can now sign in and book. */
    public function approve(Request $request, User $user): JsonResponse
    {
        abort_if($user->isAdmin(), 422, 'Admin accounts do not need approval.');
        $wasApproved = $user->approval_status === User::APPROVED;

        $user->forceFill([
            'approval_status' => User::APPROVED,
            'approved_at' => now(),
            'approved_by' => $request->user()->id,
            'rejection_reason' => null,
        ])->save();
        if (! $wasApproved) {
            Notifier::accountApproved($user);
        }

        return response()->json(['message' => "{$user->name} is approved and can sign in now."]);
    }

    /** POST /admin/users/{user}/reject {reason} — blocks the account; its sign-ins are refused with the reason. */
    public function reject(Request $request, User $user): JsonResponse
    {
        abort_if($user->isAdmin(), 422, 'Admin accounts cannot be rejected.');
        abort_if($user->id === $request->user()->id, 422, 'You cannot reject your own account.');
        $data = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:500']], [
            'reason.required' => 'Tell the person why (they see this when they try to sign in).',
        ]);

        $user->forceFill([
            'approval_status' => User::REJECTED,
            'approved_at' => null,
            'approved_by' => $request->user()->id,
            'rejection_reason' => trim($data['reason']),
        ])->save();
        $user->tokens()->delete(); // signed out everywhere

        return response()->json(['message' => "{$user->name}'s registration was rejected."]);
    }
}
