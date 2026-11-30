<?php

namespace App\Http\Middleware;

use App\Enums\Role;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Usage: ->middleware('role:admin') or ->middleware('role:student,teacher').
 * Must run after auth:sanctum.
 */
class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();
        $allowed = array_map(fn (string $r) => Role::from($r), $roles);

        if (! $user || ! $user->hasRole(...$allowed)) {
            abort(403, 'You do not have permission to do this.');
        }

        return $next($request);
    }
}
