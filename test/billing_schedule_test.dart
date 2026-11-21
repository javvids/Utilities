import 'package:flutter_test/flutter_test.dart';
import 'package:subscription_tracker/domain/billing_schedule.dart';

void main() {
  group('BillingSchedule.nextOccurrenceAfter', () {
    test('returns the next weekly occurrence after the given date', () {
      final next = const BillingSchedule(
        interval: 1,
        unit: BillingUnit.weeks,
      ).nextOccurrenceAfter(DateTime(2026, 3, 7), DateTime(2026, 3, 8));

      expect(dateKey(next), '2026-03-14');
    });

    test('keeps the original month day when a month is shorter', () {
      final next = const BillingSchedule(
        interval: 1,
        unit: BillingUnit.months,
      ).nextOccurrenceAfter(DateTime(2026, 1, 31), DateTime(2026, 2, 28));

      expect(dateKey(next), '2026-03-31');
    });

    test('clamps a leap-day yearly schedule without date drift', () {
      final next = const BillingSchedule(
        interval: 1,
        unit: BillingUnit.years,
      ).nextOccurrenceAfter(DateTime(2024, 2, 29), DateTime(2025, 3, 1));

      expect(dateKey(next), '2026-02-28');
    });

    test('supports custom intervals', () {
      final next = const BillingSchedule(
        interval: 3,
        unit: BillingUnit.weeks,
      ).nextOccurrenceAfter(DateTime(2026, 1, 1), DateTime(2026, 1, 2));

      expect(dateKey(next), '2026-01-22');
    });
  });

  group('calendar date storage', () {
    test('round trips a date-only value', () {
      expect(dateKey(parseDateKey('2026-11-21')), '2026-11-21');
    });

    test('rejects invalid calendar dates', () {
      expect(() => parseDateKey('2026-02-30'), throwsFormatException);
      expect(() => parseDateKey('not-a-date'), throwsFormatException);
    });
  });
}
