<?php

use App\Http\Controllers\Auth\AuthController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    // {role} is bound to App\Enums\Role, so only admin|teacher|student match (anything else is a 404).
    Route::middleware('throttle:10,1')->group(function () {
        // Admins can't sign up; they are created by the DatabaseSeeder.
        Route::post('{role}/register', [AuthController::class, 'register'])->whereIn('role', ['student', 'teacher']);
        Route::post('{role}/login', [AuthController::class, 'login']);
    });

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('me', [AuthController::class, 'me']);
        Route::post('logout', [AuthController::class, 'logout']);
    });
});
