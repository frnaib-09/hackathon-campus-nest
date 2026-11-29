<?php

namespace App\Enums;

enum Role: string
{
    case Admin = 'admin';
    case Teacher = 'teacher';
    case Student = 'student';

    public function label(): string
    {
        return match ($this) {
            self::Admin => 'administrator',
            self::Teacher => 'teacher',
            self::Student => 'student',
        };
    }
}
