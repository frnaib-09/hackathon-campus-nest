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
        ['code' => 'EH-ROBO', 'name' => 'Robotics Lab', 'type' => 'Laboratory', 'building' => 'Engineering Hall', 'floor' => 2, 'capacity' => 30, 'features' => ['computers', 'whiteboard', 'ac'], 'is_active' => false, 'description' => 'Closed for equipment upgrade.'],
    ];

    public function run(): void
    {
        foreach (self::ROOMS as $room) {
            Room::updateOrCreate(['code' => $room['code']], $room + ['is_active' => true, 'description' => null]);
        }
    }
}
