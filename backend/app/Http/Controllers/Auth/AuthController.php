<?php

namespace App\Http\Controllers\Auth;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Notifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/**
 * Token (Sanctum) auth with one portal per role:
 *   /api/auth/{teacher|student}/register   (admins are built in, see DatabaseSeeder)
 *   /api/auth/{admin|teacher|student}/login
 * A user can only sign in through the portal that matches their role.
 */
class AuthController extends Controller
{
    public function register(Request $request, Role $role): JsonResponse
    {
        $rules = [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'lowercase', 'email', 'max:255', Rule::unique(User::class)],
            'password' => ['required', 'confirmed', Password::defaults()],
            'university_id' => ['required', 'string', 'max:50', Rule::unique(User::class)],
            'department' => ['nullable', 'string', 'max:255'],
            // Students: e.g. CSE-52. Teachers use it to recognise who booked their class.
            'batch' => [$role === Role::Student ? 'required' : 'prohibited', 'nullable', 'string', 'max:30', 'regex:/^[A-Za-z0-9][A-Za-z0-9\s\-_]*$/'],
        ];

        $data = $request->validate($rules, [
            'university_id.required' => $role === Role::Student
                ? 'Please enter your student ID.'
                : 'Please enter your staff ID.',
            'batch.required' => 'Please enter your batch, e.g. CSE-52.',
            'batch.regex' => 'Use letters, numbers and dashes only, e.g. CSE-52.',
        ]);

        $user = User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => $data['password'],
            'role' => $role,
            'university_id' => $data['university_id'] ?? null,
            'department' => $data['department'] ?? null,
            'batch' => User::normalizeBatch($data['batch'] ?? null),
        ]);

        // New students and teachers wait for an admin before they can sign in (no token yet).
        $user->forceFill(['approval_status' => User::PENDING])->save();
        Notifier::registrationPending($user);

        // Signing up counts as the first login: bind this device straight away.
        $deviceId = trim((string) $request->input('device_id'));
        if ($user->needsDeviceBinding() && $deviceId !== '' && strlen($deviceId) <= 64) {
            $user->bindDevice($deviceId);
        }

        return response()->json([
            'pending' => true,
            'message' => 'Account created. An administrator will check your details and approve it; you can sign in after that.',
            'user' => $this->present($user->fresh()),
        ], 201);
    }

    public function login(Request $request, Role $role): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
            'device_id' => ['nullable', 'string', 'max:64'],
        ]);

        $user = User::where('email', strtolower($data['email']))->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => 'These credentials do not match our records.',
            ]);
        }

        if (! $user->hasRole($role)) {
            throw ValidationException::withMessages([
                'email' => "This is not a {$role->label()} account. Please use the {$user->role->label()} sign-in page.",
            ]);
        }

        // Sign-ups must be approved by an admin first.
        if ($blocked = $user->approvalBlockMessage()) {
            throw ValidationException::withMessages(['email' => $blocked]);
        }

        // Anti-proxy: a student account works on one device. The first login binds it.
        if ($user->needsDeviceBinding()) {
            $deviceId = trim((string) ($data['device_id'] ?? ''));
            if ($deviceId === '') {
                throw ValidationException::withMessages(['device_id' => 'Your device could not be identified. Reload the page and try again.']);
            }
            if (! $user->bindDevice($deviceId)) {
                throw ValidationException::withMessages([
                    'email' => 'This account is already linked to another device. Sign in on your own phone, or ask an admin to reset your device.',
                ]);
            }
        }

        return $this->tokenResponse($user);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json(['user' => $this->present($request->user())]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json(['message' => 'Signed out.']);
    }

    private function tokenResponse(User $user, int $status = 200): JsonResponse
    {
        $token = $user->createToken('web', [$user->role->value])->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => $this->present($user),
        ], $status);
    }

    /**
     * @return array<string, mixed>
     */
    private function present(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role->value,
            'university_id' => $user->university_id,
            'department' => $user->department,
            'batch' => $user->batch,
            'device_bound' => $user->device_id !== null,
            'approval_status' => $user->isAdmin() ? User::APPROVED : ($user->approval_status ?? User::APPROVED),
        ];
    }
}
