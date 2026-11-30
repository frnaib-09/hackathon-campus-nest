<?php

use App\Http\Controllers\Admin;
use App\Http\Controllers\AttendanceController;
use App\Http\Controllers\Auth\AuthController;
use App\Http\Controllers\BookingController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\RoomController;
use App\Http\Controllers\WaitlistController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    // {role} is bound to App\Enums\Role, so only admin|teacher|student match (anything else is a 404).
    Route::middleware('throttle:10,1')->group(function () {
        // Admins can't sign up; they are created by the DatabaseSeeder.
        Route::post('{role}/register', [AuthController::class, 'register'])->whereIn('role', ['student', 'teacher']);
        Route::post('{role}/login', [AuthController::class, 'login']);
    });

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('me', [AuthController::class, 'me'])->middleware('approved');
        Route::post('logout', [AuthController::class, 'logout']);
    });
});

// Public: anyone can search rooms and see when they're busy. Booking needs an account.
Route::middleware('throttle:120,1')->group(function () {
    Route::get('rooms', [RoomController::class, 'index']);
    Route::get('rooms/{room}', [RoomController::class, 'show']);
    Route::get('rooms/{room}/schedule', [RoomController::class, 'schedule']);
});

// Signed-in routes: only for accounts an admin has approved.
Route::middleware(['auth:sanctum', 'approved'])->group(function () {
    Route::get('dashboard', DashboardController::class);
    Route::get('notifications', [NotificationController::class, 'index']);
    Route::post('notifications/read', [NotificationController::class, 'readAll']);
    // Booking owner / class teacher / admin confirms the session is happening (room check-in).
    Route::post('bookings/{booking}/start', [AttendanceController::class, 'start']);
    Route::patch('profile', [ProfileController::class, 'update']);
    Route::put('profile/password', [ProfileController::class, 'password'])->middleware('throttle:6,1');

    // Students and teachers book rooms; every request waits for an admin.
    Route::middleware('role:student,teacher')->group(function () {
        Route::get('teachers', [BookingController::class, 'teachers']);
        Route::get('bookings/batch-check', [BookingController::class, 'batchCheck']);
        Route::get('bookings/needs-report', [BookingController::class, 'needsReport']);
        Route::post('bookings/{booking}/actual-attendees', [BookingController::class, 'reportActual']);
        Route::get('waitlist', [WaitlistController::class, 'index']);
        Route::post('waitlist', [WaitlistController::class, 'store'])->middleware('throttle:20,1');
        Route::delete('waitlist/{entry}', [WaitlistController::class, 'destroy']);
        Route::get('bookings', [BookingController::class, 'index']);
        Route::post('bookings', [BookingController::class, 'store'])->middleware('throttle:20,1');
        Route::get('bookings/{booking}', [BookingController::class, 'show']);
        Route::post('bookings/{booking}/cancel', [BookingController::class, 'cancel']);
    });

    // QR attendance (bonus).
    // Room QR scan: students mark attendance (classes); any organizer checks the room in (meetings/events).
    Route::post('attendance/check-in', [AttendanceController::class, 'checkIn'])->middleware(['role:student,teacher', 'throttle:20,1']);

    Route::middleware('role:student')->group(function () {
        Route::post('attendance/check-in-code', [AttendanceController::class, 'checkInWithCode'])->middleware('throttle:10,1');
        Route::get('attendance/mine', [AttendanceController::class, 'mine']);
    });
    Route::middleware('role:teacher,admin')->group(function () {
        Route::get('rooms/{room}/qr', [RoomController::class, 'qr']);
        Route::get('bookings/{booking}/qr', [AttendanceController::class, 'bookingQr']);
        Route::get('bookings/{booking}/attendance', [AttendanceController::class, 'forBooking']);
        Route::post('bookings/{booking}/attendance', [AttendanceController::class, 'mark']);
        Route::delete('attendance/{attendance}', [AttendanceController::class, 'destroy']);
    });

    Route::prefix('admin')->middleware('role:admin')->group(function () {
        Route::get('rooms', [Admin\RoomController::class, 'index']);
        Route::get('rooms/options', [Admin\RoomController::class, 'options']);
        Route::post('rooms', [Admin\RoomController::class, 'store']);
        Route::put('rooms/{room}', [Admin\RoomController::class, 'update']);
        Route::delete('rooms/{room}', [Admin\RoomController::class, 'destroy']);
        Route::post('rooms/{room}/qr', [Admin\RoomController::class, 'regenerateQr']);

        Route::get('bookings', [Admin\BookingController::class, 'index']);
        Route::post('bookings/{booking}/approve', [Admin\BookingController::class, 'approve']);
        Route::post('bookings/{booking}/reject', [Admin\BookingController::class, 'reject']);
        Route::post('bookings/{booking}/cancel', [Admin\BookingController::class, 'cancel']);

        Route::get('users', [Admin\UserController::class, 'index']);
        Route::post('users/{user}/reset-device', [Admin\UserController::class, 'resetDevice']);
        Route::post('users/{user}/approve', [Admin\UserController::class, 'approve']);
        Route::post('users/{user}/reject', [Admin\UserController::class, 'reject']);
    });
});
