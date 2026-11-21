import 'package:flutter_test/flutter_test.dart';
import 'package:subscription_tracker/domain/billing_schedule.dart';
import 'package:subscription_tracker/domain/subscription_csv_importer.dart';

void main() {
  test('parses valid CSV with all subscription fields and quoted commas', () {
    const csv =
        'name,provider_name,username,amount,currency_code,category,billing_unit,interval,next_payment_date,trial_end_date,amount_varies,payment_method_description,notes\n'
        '"Cloud Storage",Example Cloud,alex@example.com,19.99,usd,Software,months,1,2027-03-01,2027-02-15,true,"Visa 4242","Includes 2TB, family"\n'
        'News Daily,,,5,eur,,weeks,2,2027-04-10,,no,,\n';

    final result = SubscriptionCsvImporter.parse(csv);

    expect(result.errors, isEmpty);
    expect(result.drafts, hasLength(2));

    final first = result.drafts.first;
    expect(first.name, 'Cloud Storage');
    expect(first.providerName, 'Example Cloud');
    expect(first.username, 'alex@example.com');
    expect(first.amount, '19.99');
    expect(first.currencyCode, 'USD');
    expect(first.category, 'Software');
    expect(first.billingUnit, BillingUnit.months);
    expect(first.interval, 1);
    expect(first.nextPaymentDateKey, '2027-03-01');
    expect(first.trialEndDateKey, '2027-02-15');
    expect(first.amountVaries, isTrue);
    expect(first.paymentMethodDescription, 'Visa 4242');
    expect(first.notes, 'Includes 2TB, family');

    final second = result.drafts.last;
    expect(second.name, 'News Daily');
    expect(second.currencyCode, 'EUR');
    expect(second.billingUnit, BillingUnit.weeks);
    expect(second.interval, 2);
    expect(second.amountVaries, isFalse);
  });

  test('supports human-friendly column aliases and reports row errors', () {
    const csv =
        'Subscription name,Amount,Currency,Unit,Repeat every,Next payment\n'
        'Valid App,12.50,USD,month,1,2027-05-01\n'
        'Bad Amount,-5,USD,months,1,2027-05-01\n'
        'Bad Date,10,USD,months,1,2027-02-30\n';

    final result = SubscriptionCsvImporter.parse(csv);

    expect(result.drafts, hasLength(1));
    expect(result.drafts.single.name, 'Valid App');
    expect(result.drafts.single.billingUnit, BillingUnit.months);
    expect(result.errors, hasLength(2));
    expect(result.errors[0].rowNumber, 3);
    expect(result.errors[1].rowNumber, 4);
  });

  test('reports missing required headers', () {
    const csv = 'name,amount\nMusic,9.99\n';
    final result = SubscriptionCsvImporter.parse(csv);

    expect(result.drafts, isEmpty);
    expect(result.errors, hasLength(1));
    expect(result.errors.single.message, contains('Missing required column'));
  });
}
