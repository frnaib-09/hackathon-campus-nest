<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * Blocks accounts an admin hasn't approved (or has rejected) from every signed-in API route,
 * even if they somehow hold a token. Must run after auth:sanctum.
 */
class EnsureApproved
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && ($message = $user->approvalBlockMessage())) {
            $token = $user->currentAccessToken();
            if ($token instanceof PersonalAccessToken && $token->exists) {
                $token->delete();
            }
            abort(403, $message);
        }

        return $next($request);
    }
}
