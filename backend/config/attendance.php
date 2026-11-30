<?php

/*
 * QR attendance, anti-proxy checks and no-show release.
 * Every value can be changed per environment (Railway variables) without a deploy.
 */
return [
    // A booking's QR code accepts scans from its start time until start + this many minutes.
    'window_minutes' => (int) env('ATTENDANCE_WINDOW_MINUTES', 10),

    // Approved bookings with no check-in this many minutes after the start are cancelled and the room is released.
    'no_show_minutes' => (int) env('ATTENDANCE_NO_SHOW_MINUTES', 15),

    // Check the student's GPS position against the room's latitude/longitude/radius.
    // Turn off (false) if indoor GPS is unreliable during a demo.
    'location_check' => filter_var(env('ATTENDANCE_LOCATION_CHECK', true), FILTER_VALIDATE_BOOLEAN),

    // Radius used for rooms without their own radius_meters.
    'default_radius_meters' => (int) env('ATTENDANCE_DEFAULT_RADIUS_METERS', 50),

    // A student account works on one device only (bound at the first login). Admins can reset it.
    'device_binding' => filter_var(env('ATTENDANCE_DEVICE_BINDING', true), FILTER_VALIDATE_BOOLEAN),
];
