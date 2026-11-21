import 'package:decimal/decimal.dart';

import 'billing_schedule.dart';

class SubscriptionDraft {
  const SubscriptionDraft({
    required this.name,
    required this.amount,
    required this.currencyCode,
    required this.billingUnit,
    required this.interval,
    required this.nextPaymentDateKey,
    required this.amountVaries,
    this.providerName = '',
    this.username = '',
    this.category = '',
    this.trialEndDateKey,
    this.paymentMethodDescription = '',
    this.notes = '',
  });

  final String name;
  final String amount;
  final String currencyCode;
  final BillingUnit billingUnit;
  final int interval;
  final String nextPaymentDateKey;
  final String? trialEndDateKey;
  final bool amountVaries;
  final String providerName;
  final String username;
  final String category;
  final String paymentMethodDescription;
  final String notes;

  static Decimal parseAmount(String input) {
    final normalized = input.trim();
    if (!RegExp(r'^\d+(?:\.\d{1,8})?$').hasMatch(normalized)) {
      throw const FormatException(
        'Enter a non-negative amount with up to 8 decimal places.',
      );
    }
    return Decimal.parse(normalized);
  }
}
