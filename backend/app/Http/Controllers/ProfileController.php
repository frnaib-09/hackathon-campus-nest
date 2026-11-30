<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class ProfileController extends Controller
{
    /** PATCH /profile  — name, department and (students) batch. Email, role and ID are fixed. */
    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'department' => ['nullable', 'string', 'max:255'],
            'batch' => [$user->role === Role::Student ? 'required' : 'prohibited', 'nullable', 'string', 'max:30', 'regex:/^[A-Za-z0-9][A-Za-z0-9\s\-_]*$/'],
        ], ['batch.regex' => 'Use letters, numbers and dashes only, e.g. CSE-52.']);

        if (array_key_exists('batch', $data)) {
            $data['batch'] = User::normalizeBatch($data['batch']);
        }
        $user->update($data);

        return response()->json(['user' => new UserResource($request->user()), 'message' => 'Profile saved.']);
    }

    /** PUT /profile/password  — needs the current password; signs out every other device. */
    public function password(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'confirmed', Password::defaults(), 'different:current_password'],
        ]);

        $user = $request->user();
        if (! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages(['current_password' => 'Your current password is incorrect.']);
        }

        $user->update(['password' => $data['password']]); // hashed by the model cast
        $user->tokens()->whereKeyNot($user->currentAccessToken()->id)->delete();

        return response()->json(['message' => 'Password changed. Other devices have been signed out.']);
    }
}
