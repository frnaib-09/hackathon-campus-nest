<?php

namespace Database\Seeders;

use App\Models\Room;
use Illuminate\Database\Seeder;

class RoomSeeder extends Seeder
{
    public const ROOMS = [
        ['code' => 'SB-101', 'name' => 'SB-101', 'type' => 'Lecture hall', 'building' => 'Science Block', 'floor' => 1, 'capacity' => 120, 'features' => ['projector', 'accessible', 'ac']],
        ['code' => 'SB-204', 'name' => 'SB-204', 'type' => 'Seminar room', 'building' => 'Science Block', 'floor' => 2, 'capacity' => 35, 'features' => ['projector', 'whiteboard']],
        ['code' => 'SB-LAB3', 'name' => 'Chem Lab 3', 'type' => 'Laboratory', 'building' => 'Science Block', 'floor' => 3, 'capacity' => 24, 'features' => ['whiteboard', 'accessible']],
        ['code' => 'EH-G02', 'name' => 'EH-G02', 'type' => 'Lecture hall', 'building' => 'Engineering Hall', 'floor' => 0, 'capacity' => 200, 'features' => ['projector', 'video', 'accessible', 'ac']],
        ['code' => 'EH-310', 'name' => 'EH-310', 'type' => 'Computer lab', 'building' => 'Engineering Hall', 'floor' => 3, 'capacity' => 40, 'features' => ['projector', 'whiteboard', 'computers', 'ac']],
        ['code' => 'EH-415', 'name' => 'Design Studio', 'type' => 'Studio', 'building' => 'Engineering Hall', 'floor' => 4, 'capacity' => 18, 'features' => ['whiteboard', 'video']],
        ['code' => 'CL-S1', 'name' => 'Study Pod S1', 'type' => 'Group study', 'building' => 'Central Library', 'floor' => 1, 'capacity' => 6, 'features' => ['whiteboard', 'accessible']],
        ['code' => 'CL-S4', 'name' => 'Study Pod S4', 'type' => 'Group study', 'building' => 'Central Library', 'floor' => 2, 'capacity' => 8, 'features' => ['whiteboard', 'video']],
        ['code' => 'CL-CONF', 'name' => 'Library Conference', 'type' => 'Meeting room', 'building' => 'Central Library', 'floor' => 3, 'capacity' => 20, 'features' => ['projector', 'video', 'accessible', 'ac']],
        ['code' => 'BS-120', 'name' => 'BS-120', 'type' => 'Case room', 'building' => 'Business School', 'floor' => 1, 'capacity' => 60, 'features' => ['projector', 'video', 'accessible', 'ac']],
        ['code' => 'BS-BOARD', 'name' => 'Boardroom', 'type' => 'Meeting room', 'building' => 'Business School', 'floor' => 2, 'capacity' => 14, 'features' => ['video', 'whiteboard', 'ac']],
        ['code' => 'BS-AUD', 'name' => 'Business Auditorium', 'type' => 'Auditorium', 'building' => 'Business School', 'floor' => 0, 'capacity' => 300, 'features' => ['projector', 'video', 'accessible', 'ac']],
        // Regular classrooms (with the lecture halls and case room above: 10+ classrooms in total).
        ['code' => 'SB-102', 'name' => 'SB-102', 'type' => 'Classroom', 'building' => 'Science Block', 'floor' => 1, 'capacity' => 45, 'features' => ['projector', 'whiteboard', 'ac']],
        ['code' => 'SB-103', 'name' => 'SB-103', 'type' => 'Classroom', 'building' => 'Science Block', 'floor' => 1, 'capacity' => 45, 'features' => ['whiteboard', 'accessible']],
        ['code' => 'SB-205', 'name' => 'SB-205', 'type' => 'Classroom', 'building' => 'Science Block', 'floor' => 2, 'capacity' => 50, 'features' => ['projector', 'whiteboard']],
        ['code' => 'EH-201', 'name' => 'EH-201', 'type' => 'Classroom', 'building' => 'Engineering Hall', 'floor' => 2, 'capacity' => 60, 'features' => ['projector', 'whiteboard', 'ac']],
        ['code' => 'EH-202', 'name' => 'EH-202', 'type' => 'Classroom', 'building' => 'Engineering Hall', 'floor' => 2, 'capacity' => 60, 'features' => ['projector', 'video', 'ac']],
        ['code' => 'BS-110', 'name' => 'BS-110', 'type' => 'Classroom', 'building' => 'Business School', 'floor' => 1, 'capacity' => 40, 'features' => ['projector', 'whiteboard', 'accessible']],
        ['code' => 'BS-210', 'name' => 'BS-210', 'type' => 'Classroom', 'building' => 'Business School', 'floor' => 2, 'capacity' => 40, 'features' => ['whiteboard', 'ac']],
        ['code' => 'EH-LAB1', 'name' => 'Electronics Lab', 'type' => 'Laboratory', 'building' => 'Engineering Hall', 'floor' => 1, 'capacity' => 32, 'features' => ['computers', 'whiteboard', 'ac']],
        ['code' => 'CL-SEM2', 'name' => 'Seminar Room 2', 'type' => 'Seminar room', 'building' => 'Central Library', 'floor' => 2, 'capacity' => 40, 'features' => ['projector', 'video', 'accessible']],
        ['code' => 'EH-ROBO', 'name' => 'Robotics Lab', 'type' => 'Laboratory', 'building' => 'Engineering Hall', 'floor' => 2, 'capacity' => 30, 'features' => ['computers', 'whiteboard', 'ac'], 'is_active' => false, 'description' => 'Closed for equipment upgrade.'],
        // Used by `php artisan demo:session` for the live QR demo.
        ['code' => 'DEMO-101', 'name' => 'Demo Classroom', 'type' => 'Classroom', 'building' => 'Science Block', 'floor' => 1, 'capacity' => 40, 'features' => ['projector', 'whiteboard', 'ac'], 'description' => 'Room for the live attendance demo. Set its location to where you are presenting (Manage rooms → Edit → Use my location).'],
    ];

    /**
     * Demo campus coordinates (Dhaka) for the attendance location check, per building.
     * Placeholders: in Manage rooms, edit a room and press "Use my current location" to set the real spot.
     */
    public const BUILDINGS = [
        'Science Block' => [23.7808875, 90.4071920],
        'Engineering Hall' => [23.7812100, 90.4078400],
        'Central Library' => [23.7803600, 90.4067300],
        'Business School' => [23.7799500, 90.4075800],
    ];

    public function run(): void
    {
        foreach (self::ROOMS as $room) {
            $model = Room::updateOrCreate(['code' => $room['code']], $room + ['is_active' => true, 'description' => null]);

            // Only fill in a location the admin hasn't set already.
            if ($model->latitude === null && isset(self::BUILDINGS[$model->building])) {
                [$lat, $lng] = self::BUILDINGS[$model->building];
                $model->update(['latitude' => $lat, 'longitude' => $lng, 'radius_meters' => 50]);
            }
        }
    }
}
