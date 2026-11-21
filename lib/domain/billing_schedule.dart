enum BillingUnit {
  days,
  weeks,
  months,
  years;

  String get label => switch (this) {
    BillingUnit.days => 'day(s)',
    BillingUnit.weeks => 'week(s)',
    BillingUnit.months => 'month(s)',
    BillingUnit.years => 'year(s)',
  };
}

enum SubscriptionStatus { active, paused, cancelled }

class BillingSchedule {
  const BillingSchedule({required this.interval, required this.unit})
    : assert(interval > 0);

  final int interval;
  final BillingUnit unit;

  DateTime nextOccurrenceAfter(DateTime anchor, DateTime after) {
    final normalizedAnchor = _dateOnly(anchor);
    final normalizedAfter = _dateOnly(after);

    if (normalizedAnchor.isAfter(normalizedAfter)) {
      return normalizedAnchor;
    }

    if (unit == BillingUnit.days || unit == BillingUnit.weeks) {
      final step = interval * (unit == BillingUnit.weeks ? 7 : 1);
      final elapsedDays = _utcDate(normalizedAfter)
          .difference(_utcDate(normalizedAnchor))
          .inDays;
      final occurrences = elapsedDays ~/ step + 1;
      return _addDays(normalizedAnchor, occurrences * step);
    }

    final monthsPerOccurrence = interval * (unit == BillingUnit.years ? 12 : 1);
    final elapsedMonths =
        (normalizedAfter.year - normalizedAnchor.year) * 12 +
        normalizedAfter.month -
        normalizedAnchor.month;
    var occurrence = elapsedMonths < 0
        ? 0
        : elapsedMonths ~/ monthsPerOccurrence;
    var candidate = _addMonths(
      normalizedAnchor,
      occurrence * monthsPerOccurrence,
    );

    if (!candidate.isAfter(normalizedAfter)) {
      occurrence++;
      candidate = _addMonths(
        normalizedAnchor,
        occurrence * monthsPerOccurrence,
      );
    }

    return candidate;
  }

  static DateTime _dateOnly(DateTime value) =>
      DateTime(value.year, value.month, value.day);

  static DateTime _utcDate(DateTime value) =>
      DateTime.utc(value.year, value.month, value.day);

  static DateTime _addDays(DateTime value, int days) =>
      DateTime(value.year, value.month, value.day + days);

  static DateTime _addMonths(DateTime anchor, int months) {
    final targetMonth = DateTime(anchor.year, anchor.month + months, 1);
    final lastDayOfMonth = DateTime(
      targetMonth.year,
      targetMonth.month + 1,
      0,
    ).day;
    return DateTime(
      targetMonth.year,
      targetMonth.month,
      anchor.day.clamp(1, lastDayOfMonth),
    );
  }
}

String dateKey(DateTime value) {
  final month = value.month.toString().padLeft(2, '0');
  final day = value.day.toString().padLeft(2, '0');
  return '${value.year}-$month-$day';
}

DateTime parseDateKey(String value) {
  final match = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(value);
  if (match == null) {
    throw FormatException('Invalid calendar date: $value');
  }

  final date = DateTime(
    int.parse(match.group(1)!),
    int.parse(match.group(2)!),
    int.parse(match.group(3)!),
  );
  if (dateKey(date) != value) {
    throw FormatException('Invalid calendar date: $value');
  }
  return date;
}
