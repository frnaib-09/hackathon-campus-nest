<?php

namespace App\Http\Controllers;

use App\Models\Booking;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;

/** In-app notifications (Laravel database notifications). */
class NotificationController extends Controller
{
    /** GET /notifications — latest 30 plus the unread count. The navbar polls this. */
    public function index(Request $request): JsonResponse
    {
        Booking::releaseNoShows();
        $user = $request->user();

        return response()->json([
            'unread' => $user->unreadNotifications()->count(),
            'data' => $user->notifications()->latest()->limit(30)->get()->map(fn (DatabaseNotification $n) => [
                'id' => $n->id,
                'read' => $n->read_at !== null,
                'created_at' => $n->created_at?->toIso8601ZuluString(),
            ] + $n->data),
        ]);
    }

    /** POST /notifications/read — mark all as read. */
    public function readAll(Request $request): JsonResponse
    {
        $request->user()->unreadNotifications()->update(['read_at' => now()]);

        return response()->json(['message' => 'All caught up.']);
    }
}
