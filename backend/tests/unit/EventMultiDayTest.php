<?php

use App\Models\EventModel;
use CodeIgniter\Test\CIUnitTestCase;

/**
 * @internal
 */
final class EventMultiDayTest extends CIUnitTestCase
{
    private function resolve(array $event): array
    {
        return EventModel::resolveOccurrence($event, new DateTimeImmutable('2027-05-01 12:00:00'));
    }

    public function testEndDateMarksMultiDay(): void
    {
        $event = $this->resolve(['date' => '2027-05-03 10:00:00', 'end_date' => '2027-05-05']);

        $this->assertTrue($event['is_multiday']);
        $this->assertFalse($event['is_recurring']);
        $this->assertSame('2027-05-03 10:00:00', $event['date']);
    }

    public function testRecurringEventIsNeverMultiDay(): void
    {
        $event = $this->resolve([
            'date'                     => '2027-05-03 10:00:00',
            'end_date'                 => '2027-05-05',
            'recurrence_interval_days' => 7,
            'recurrence_end_date'      => '2027-06-30',
        ]);

        $this->assertFalse($event['is_multiday']);
    }

    public function testMultiDayIsNotPastUntilItsLastDayEnds(): void
    {
        $event = $this->resolve(['date' => '2027-05-03 10:00:00', 'end_date' => '2027-05-05']);

        $this->assertFalse(EventModel::isPast($event, new DateTimeImmutable('2027-05-04 09:00:00')));
        $this->assertFalse(EventModel::isPast($event, new DateTimeImmutable('2027-05-05 23:00:00')));
        $this->assertTrue(EventModel::isPast($event, new DateTimeImmutable('2027-05-06 00:00:00')));
    }

    public function testSingleDayIsPastOnceStarted(): void
    {
        $event = $this->resolve(['date' => '2027-05-03 10:00:00', 'end_date' => null]);

        $this->assertFalse($event['is_multiday']);
        $this->assertFalse(EventModel::isPast($event, new DateTimeImmutable('2027-05-03 09:59:00')));
        $this->assertTrue(EventModel::isPast($event, new DateTimeImmutable('2027-05-03 10:01:00')));
    }

    public function testUndatedEventIsNeverPast(): void
    {
        $event = $this->resolve(['date' => null]);

        $this->assertFalse(EventModel::isPast($event));
    }
}
