import 'package:flutter_test/flutter_test.dart';
import 'package:subscription_tracker/data/app_database.dart';
import 'package:subscription_tracker/domain/upcoming_payments.dart';

void main() {
  SubscriptionRow row(String name, String date, {String status = 'active'}) =>
      SubscriptionRow(
        id: name.hashCode,
        name: name,
        amount: '1',
        currencyCode: 'USD',
        billingUnit: 'months',
        interval: 1,
        nextPaymentDate: date,
        amountVaries: false,
        status: status,
        createdAt: DateTime(2026),
      );

  test(
    'includes today and day five, excludes overdue, day six and inactive',
    () {
      final result = upcomingPayments([
        row('day five', '2027-01-05'),
        row('overdue', '2026-12-30'),
        row('today', '2026-12-31'),
        row('day six', '2027-01-06'),
        row('paused', '2027-01-01', status: 'paused'),
        row('cancelled', '2027-01-01', status: 'cancelled'),
      ], DateTime(2026, 12, 31, 23, 59));
      expect(result.map((item) => item.name), ['today', 'day five']);
    },
  );
}
