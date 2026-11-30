<?php

namespace App\Enums;

/**
 * What a booking is for, which decides how attendance works:
 *   class                        students check in with the QR (first minutes only)
 *   meeting / club_event / other no student attendance; the organizer checks in once and
 *                                reports how many people came afterwards
 * Each type has one or more finer purposes (BookingPurpose), e.g. a class can be a lecture, lab or exam.
 */
enum BookingType: string
{
    case ClassSession = 'class';
    case Meeting = 'meeting';
    case ClubEvent = 'club_event';
    case Other = 'other';

    /** @return list<BookingPurpose> the purposes allowed for this type; the first is the default. */
    public function purposes(): array
    {
        return match ($this) {
            self::ClassSession => [BookingPurpose::Lecture, BookingPurpose::Lab, BookingPurpose::Exam],
            self::Meeting => [BookingPurpose::Meeting, BookingPurpose::StudyGroup],
            self::ClubEvent => [BookingPurpose::Event],
            self::Other => [BookingPurpose::Other],
        };
    }

    public static function fromPurpose(BookingPurpose|string|null $purpose): self
    {
        $purpose = $purpose instanceof BookingPurpose ? $purpose : BookingPurpose::tryFrom((string) $purpose);

        return match ($purpose) {
            BookingPurpose::Lecture, BookingPurpose::Lab, BookingPurpose::Exam => self::ClassSession,
            BookingPurpose::Meeting, BookingPurpose::StudyGroup => self::Meeting,
            BookingPurpose::Event => self::ClubEvent,
            default => self::Other,
        };
    }

    /** Students check in individually only for classes. */
    public function takesAttendance(): bool
    {
        return $this === self::ClassSession;
    }

    public function label(): string
    {
        return match ($this) {
            self::ClassSession => 'class',
            self::Meeting => 'meeting',
            self::ClubEvent => 'club event',
            self::Other => 'booking',
        };
    }
}
