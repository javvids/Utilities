import '../data/app_database.dart';
import 'billing_schedule.dart';

/// Includes today and the following five calendar days, using stored due dates.
List<SubscriptionRow> upcomingPayments(
  List<SubscriptionRow> subscriptions,
  DateTime now,
) {
  final today = DateTime(now.year, now.month, now.day);
  final lastDay = DateTime(today.year, today.month, today.day + 5);
  return subscriptions.where((item) {
    if (item.status != SubscriptionStatus.active.name) return false;
    final due = parseDateKey(item.nextPaymentDate);
    return !due.isBefore(today) && !due.isAfter(lastDay);
  }).toList()..sort((a, b) => a.nextPaymentDate.compareTo(b.nextPaymentDate));
}
