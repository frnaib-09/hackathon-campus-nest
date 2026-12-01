<?php

namespace App\Services;

use App\Enums\BookingType;
use App\Enums\Role;
use App\Models\Booking;
use App\Models\User;
use App\Notifications\AppNotice;
use Illuminate\Support\Facades\Notification;

/**
 * Sends the in-app notices for booking and account events. Every send is wrapped in rescue() so a
 * notification failure never breaks the request that triggered it.
 */
class Notifier
{
    /** Admins (optionally minus the one who acted). */
    private static function admins(?User $except = null)
    {
        return User::where('role', Role::Admin->value)
            ->when($except, fn ($q) => $q->whereKeyNot($except->id))
            ->get();
    }

    private static function toAdmins(AppNotice $notice, ?User $except = null): void
    {
        rescue(fn () => Notification::send(self::admins($except), $notice));
    }

    private static function to(?User $user, AppNotice $notice): void
    {
        if ($user) {
            rescue(fn () => $user->notify($notice));
        }
    }

    private static function room(Booking $b): string
    {
        return $b->room?->name ?? 'the room';
    }

    private static function adminLink(Booking $b): string
    {
        return "/dashboard/bookings?focus={$b->id}";
    }

    /* ───────────── admin-facing ───────────── */

    /** A student/teacher sent a booking request: admins must review it. */
    public static function bookingRequested(Booking $b): void
    {
        $b->loadMissing('room', 'user');
        $who = $b->user ? "{$b->user->name} ({$b->user->role->label()})" : 'Someone';

        self::toAdmins(new AppNotice(
            'booking_requested',
            "New booking request: {$b->title}",
            "{$who} asked for ".self::room($b).'. Review it to approve or reject.',
            self::adminLink($b),
            $b,
        ));

        // A class booked by a student for a teacher: tell the teacher too.
        if ($b->teacher_id && $b->teacher_id !== $b->user_id) {
            $b->loadMissing('teacher');
            self::to($b->teacher, new AppNotice(
                'class_booked',
                "Room requested for your class: {$b->title}",
                ($b->batch ? "Batch {$b->batch}" : $who).' requested '.self::room($b).' for your class. It is waiting for an admin.',
                '/dashboard/bookings?tab=classes',
                $b,
            ));
        }
    }

    /** A new student/teacher account is waiting for approval. */
    public static function registrationPending(User $user): void
    {
        $detail = collect([$user->university_id, $user->department, $user->batch ? "batch {$user->batch}" : null])->filter()->implode(' · ');

        self::toAdmins(new AppNotice(
            'registration_pending',
            "New {$user->role->label()} sign-up: {$user->name}",
            "{$user->email}".($detail ? " ({$detail})" : '').' is waiting for approval.',
            '/dashboard/users?approval=pending',
        ));
    }

    /** The booker or the class's teacher cancelled a booking. */
    public static function bookingCancelledByMember(Booking $b, User $by): void
    {
        $b->loadMissing('room', 'user');
        $reason = $b->cancel_reason ? " Reason: {$b->cancel_reason}" : '';

        self::toAdmins(new AppNotice(
            'booking_cancelled',
            "Booking cancelled: {$b->title}",
            "{$by->name} cancelled their ".self::room($b).' booking, so the room is free again.'.$reason,
            self::adminLink($b),
            $b,
        ));

        // The teacher cancelled a class a student booked: tell the student.
        if ($b->user_id !== $by->id) {
            self::to($b->user, new AppNotice(
                'booking_cancelled',
                "{$b->title} was cancelled by {$by->name}",
                'Your '.self::room($b).' booking for this class was cancelled by the teacher.'.$reason,
                '/dashboard/bookings',
                $b,
            ));
        }
    }

    /** A booking was auto-cancelled as a no-show (admins see the room was released). */
    public static function noShowToAdmins(Booking $b): void
    {
        $b->loadMissing('room', 'user');

        self::toAdmins(new AppNotice(
            'booking_no_show',
            "No-show: {$b->title}",
            ($b->user?->name ?? 'The booker').' never checked in to '.self::room($b).', so the booking was cancelled automatically and the room released.',
            self::adminLink($b),
            $b,
        ));
    }

    /* ───────────── member-facing ───────────── */

    public static function bookingApproved(Booking $b): void
    {
        $b->loadMissing('room', 'user', 'teacher');
        $note = $b->admin_note ? " Note: {$b->admin_note}" : '';
        $checkIn = $b->type() === BookingType::ClassSession
            ? ''
            : ' Remember to check in within '.Booking::noShowMinutes().' minutes of the start.';

        self::to($b->user, new AppNotice(
            'booking_approved',
            "{$b->title} was approved",
            self::room($b).' is booked for you.'.$checkIn.$note,
            '/dashboard/bookings',
            $b,
        ));

        if ($b->teacher_id && $b->teacher_id !== $b->user_id) {
            self::to($b->teacher, new AppNotice(
                'booking_approved',
                "Room confirmed for your class: {$b->title}",
                self::room($b).' was approved for your class'.($b->batch ? " with batch {$b->batch}" : '').'.',
                '/dashboard/bookings?tab=classes',
                $b,
            ));
        }
    }

    public static function bookingRejected(Booking $b): void
    {
        $b->loadMissing('room', 'user');

        self::to($b->user, new AppNotice(
            'booking_rejected',
            "{$b->title} was not approved",
            'Your request for '.self::room($b).' was rejected.'.($b->admin_note ? " Reason: {$b->admin_note}" : ''),
            '/dashboard/bookings?tab=all',
            $b,
        ));
    }

    /** An admin cancelled a booking. */
    public static function bookingCancelledByAdmin(Booking $b, User $admin): void
    {
        $b->loadMissing('room', 'user', 'teacher');
        $message = 'An administrator cancelled your '.self::room($b).' booking.'.($b->cancel_reason ? " Reason: {$b->cancel_reason}" : '');

        self::to($b->user, new AppNotice('booking_cancelled', "{$b->title} was cancelled", $message, '/dashboard/bookings?tab=all', $b));

        if ($b->teacher_id && $b->teacher_id !== $b->user_id) {
            self::to($b->teacher, new AppNotice('booking_cancelled', "{$b->title} was cancelled", $message, '/dashboard/bookings?tab=classes_all', $b));
        }

        // Let the other admins know too.
        self::toAdmins(new AppNotice(
            'booking_cancelled',
            "Booking cancelled: {$b->title}",
            "{$admin->name} cancelled ".($b->user?->name ? "{$b->user->name}'s " : 'a ').self::room($b).' booking.',
            self::adminLink($b),
            $b,
        ), except: $admin);
    }

    public static function accountApproved(User $user): void
    {
        self::to($user, new AppNotice(
            'account_approved',
            'Welcome! Your account is approved',
            'An administrator approved your account. You can now book rooms'.($user->role === Role::Student ? ' and check in to classes.' : '.'),
            '/dashboard/book',
        ));
    }
}
