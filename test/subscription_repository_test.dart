import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:subscription_tracker/data/app_database.dart';
import 'package:subscription_tracker/data/local_settings_repository.dart';
import 'package:subscription_tracker/data/subscription_repository.dart';
import 'package:subscription_tracker/domain/billing_schedule.dart';
import 'package:subscription_tracker/domain/subscription_draft.dart';

void main() {
  late AppDatabase database;
  late SubscriptionRepository repository;

  setUp(() {
    database = AppDatabase(NativeDatabase.memory());
    repository = SubscriptionRepository(database);
  });

  tearDown(() async {
    await database.close();
  });

  test(
    'persists, updates, changes status, and deletes a subscription',
    () async {
      const draft = SubscriptionDraft(
        name: 'Example service',
        amount: '12.99',
        currencyCode: 'USD',
        billingUnit: BillingUnit.months,
        interval: 1,
        nextPaymentDateKey: '2026-12-01',
        amountVaries: false,
        category: 'Media',
      );

      await repository.save(draft);
      var rows = await database.select(database.subscriptionRows).get();
      expect(rows, hasLength(1));
      expect(rows.single.amount, '12.99');
      expect(rows.single.category, 'Media');
      final originalCreatedAt = rows.single.createdAt;
      await repository.setStatus(rows.single.id, SubscriptionStatus.paused);

      const updatedDraft = SubscriptionDraft(
        name: 'Updated service',
        amount: '14.50',
        currencyCode: 'USD',
        billingUnit: BillingUnit.months,
        interval: 1,
        nextPaymentDateKey: '2027-01-01',
        amountVaries: true,
        username: 'account@example.test',
      );
      await repository.save(updatedDraft, id: rows.single.id);

      rows = await database.select(database.subscriptionRows).get();
      expect(rows, hasLength(1));
      expect(rows.single.name, 'Updated service');
      expect(rows.single.amount, '14.50');
      expect(rows.single.amountVaries, isTrue);
      expect(rows.single.status, 'paused');
      expect(rows.single.createdAt, originalCreatedAt);
      expect(rows.single.username, 'account@example.test');

      await repository.delete(rows.single.id);
      expect(await database.select(database.subscriptionRows).get(), isEmpty);
    },
  );

  test(
    'seeds categories, rejects duplicates, and persists the display name',
    () async {
      final settings = LocalSettingsRepository(database);
      final defaults = await settings.watchCategories().first;
      expect(
        defaults.map((item) => item.name),
        containsAll(AppDatabase.defaultCategories),
      );
      await settings.addCategory('  Education  ');
      expect(
        (await settings.watchCategories().first).map((item) => item.name),
        contains('Education'),
      );
      await expectLater(
        settings.addCategory('education'),
        throwsFormatException,
      );
      await expectLater(settings.addCategory('  '), throwsFormatException);
      await settings.saveDisplayName('  Alex  ');
      expect((await settings.watchProfile().first)?.displayName, 'Alex');
      await settings.saveDisplayName('Sam');
      expect((await settings.watchProfile().first)?.displayName, 'Sam');
      await expectLater(settings.saveDisplayName(' '), throwsFormatException);
    },
  );

  test('importDrafts inserts subscriptions and adds new categories', () async {
    const drafts = [
      SubscriptionDraft(
        name: 'Cloud Pro',
        amount: '15.00',
        currencyCode: 'USD',
        billingUnit: BillingUnit.months,
        interval: 1,
        nextPaymentDateKey: '2027-02-01',
        amountVaries: false,
        category: 'Cloud',
        username: 'user@example.com',
      ),
      SubscriptionDraft(
        name: 'Audio Plus',
        amount: '9.99',
        currencyCode: 'USD',
        billingUnit: BillingUnit.months,
        interval: 1,
        nextPaymentDateKey: '2027-02-05',
        amountVaries: false,
        category: 'music',
      ),
    ];

    final imported = await repository.importDrafts(drafts);
    expect(imported, 2);

    final rows = await database.select(database.subscriptionRows).get();
    expect(rows, hasLength(2));
    expect(rows.first.username, 'user@example.com');

    final categories = await database.select(database.categories).get();
    expect(categories.map((c) => c.name), contains('Cloud'));
    expect(
      categories.where((c) => c.name.toLowerCase() == 'music'),
      hasLength(1),
    );
  });
}
