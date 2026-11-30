<?php

namespace App\Http\Controllers\Admin;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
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
        ]);

        return UserResource::collection(
            User::withCount('bookings')->withReliabilityCounts()
                ->when($data['role'] ?? null, fn ($q, $r) => $q->where('role', $r))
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
}
