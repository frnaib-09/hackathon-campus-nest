<?php

namespace App\Enums;

enum BookingPurpose: string
{
    case Lecture = 'class';
    case Lab = 'lab';
    case Exam = 'exam';
    case Meeting = 'meeting';
    case StudyGroup = 'study_group';
    case Event = 'event';
    case Other = 'other';
}
