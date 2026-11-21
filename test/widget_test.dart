import 'package:drift/native.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:subscription_tracker/data/app_database.dart';
import 'package:subscription_tracker/data/local_settings_repository.dart';
import 'package:subscription_tracker/data/subscription_repository.dart';
import 'package:subscription_tracker/domain/subscription_draft.dart';
import 'package:subscription_tracker/domain/billing_schedule.dart';
import 'package:subscription_tracker/features/subscriptions/presentation/subscription_editor_dialog.dart';
import 'package:subscription_tracker/main.dart';
import 'package:subscription_tracker/providers.dart';

void main() {
  testWidgets('shows the local empty state and opens the subscription form', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          subscriptionsProvider.overrideWith((ref) => Stream.value([])),
          categoriesProvider.overrideWith((ref) => Stream.value([])),
          profileProvider.overrideWith(
            (ref) => Stream<LocalProfile?>.value(null),
          ),
        ],
        child: const SubscriptionTrackerApp(),
      ),
    );
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(
      find.text('No subscriptions yet'),
      250,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('No subscriptions yet'), findsOneWidget);

    await tester.tap(find.text('Add subscription').first);
    await tester.pumpAndSettle();
    expect(find.text('Subscription name'), findsOneWidget);

    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(find.byType(AlertDialog), findsNothing);
  });

  testWidgets('narrow subscription form keeps paired fields separate', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          subscriptionsProvider.overrideWith((ref) => Stream.value([])),
          categoriesProvider.overrideWith((ref) => Stream.value([])),
          profileProvider.overrideWith(
            (ref) => Stream<LocalProfile?>.value(null),
          ),
        ],
        child: const SubscriptionTrackerApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byType(FloatingActionButton));
    await tester.pumpAndSettle();

    expect(find.text('Subscription name'), findsOneWidget);
    final amount = find.byKey(const Key('subscription-amount'));
    final currency = find.byKey(const Key('subscription-currency'));
    expect(
      tester.getRect(amount).bottom,
      lessThan(tester.getRect(currency).top),
    );
    await tester.enterText(amount, '12.50');
    await tester.pump(const Duration(milliseconds: 250));
    await tester.pump(const Duration(milliseconds: 250));
    final amountLabel = tester.getRect(find.text('Amount'));
    final amountInput = tester.getRect(
      find.descendant(of: amount, matching: find.byType(EditableText)),
    );
    expect(amountLabel.bottom, lessThanOrEqualTo(amountInput.top));
    expect(tester.takeException(), isNull);
  });

  testWidgets('subscription editor returns entered values', (tester) async {
    SubscriptionDraft? saved;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (context) => TextButton(
              onPressed: () async {
                saved = await showDialog<SubscriptionDraft>(
                  context: context,
                  builder: (context) =>
                      const SubscriptionEditorDialog(categories: ['Music']),
                );
              },
              child: const Text('Open editor'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open editor'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const Key('subscription-name')),
      'Streaming',
    );
    await tester.enterText(
      find.byKey(const Key('subscription-username')),
      'my-user',
    );
    await tester.enterText(
      find.byKey(const Key('subscription-amount')),
      '9.99',
    );
    await tester.enterText(
      find.byKey(const Key('subscription-currency')),
      'usd',
    );
    final category = find.byType(DropdownButtonFormField<String>);
    await tester.ensureVisible(category);
    await tester.tap(category);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Music').last);
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Add subscription'));
    await tester.pump();

    expect(saved?.name, 'Streaming');
    expect(saved?.username, 'my-user');
    expect(saved?.category, 'Music');
    expect(saved?.amount, '9.99');
    expect(saved?.currencyCode, 'USD');
    expect(tester.takeException(), isNull);
  });

  testWidgets('comparison explains when more subscriptions are needed', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          subscriptionsProvider.overrideWith((ref) => Stream.value([])),
          categoriesProvider.overrideWith((ref) => Stream.value([])),
          profileProvider.overrideWith(
            (ref) => Stream<LocalProfile?>.value(null),
          ),
        ],
        child: const SubscriptionTrackerApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Compare subscriptions'));
    await tester.pumpAndSettle();
    expect(
      find.text('Add at least two subscriptions to compare them.'),
      findsOneWidget,
    );
    await tester.tap(find.byTooltip('Open navigation menu'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Subscriptions').last);
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('No subscriptions yet'),
      250,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('No subscriptions yet'), findsOneWidget);
  });

  testWidgets('menu opens comparison of two saved subscriptions', (
    tester,
  ) async {
    final items = [
      SubscriptionRow(
        id: 1,
        name: 'First service',
        amount: '12.50',
        currencyCode: 'USD',
        billingUnit: 'months',
        interval: 1,
        nextPaymentDate: '2027-01-01',
        amountVaries: false,
        status: 'active',
        createdAt: DateTime(2026),
      ),
      SubscriptionRow(
        id: 2,
        name: 'Second service',
        amount: '30',
        currencyCode: 'EUR',
        billingUnit: 'years',
        interval: 1,
        nextPaymentDate: '2027-02-01',
        amountVaries: true,
        status: 'active',
        createdAt: DateTime(2026),
      ),
    ];

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          subscriptionsProvider.overrideWith((ref) => Stream.value(items)),
          categoriesProvider.overrideWith((ref) => Stream.value([])),
          profileProvider.overrideWith(
            (ref) => Stream<LocalProfile?>.value(null),
          ),
        ],
        child: const SubscriptionTrackerApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Open navigation menu'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Compare').last);
    await tester.pumpAndSettle();

    expect(
      find.textContaining('Online competitor prices are not available yet.'),
      findsOneWidget,
    );
    await tester.tap(find.byType(DropdownButtonFormField<int>).first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('First service').last);
    await tester.pumpAndSettle();
    await tester.tap(find.byType(DropdownButtonFormField<int>).last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Second service').last);
    await tester.pumpAndSettle();

    expect(find.text('USD 12.50'), findsOneWidget);
    expect(find.text('EUR 30 (varies)'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'large-text narrow editor validates and keeps labels above inputs',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: const TextScaler.linear(1.5)),
            child: child!,
          ),
          home: Scaffold(
            body: Builder(
              builder: (context) => TextButton(
                onPressed: () => showDialog<void>(
                  context: context,
                  builder: (_) =>
                      const SubscriptionEditorDialog(categories: ['Music']),
                ),
                child: const Text('Open'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Open'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Add subscription'));
      await tester.pumpAndSettle();
      expect(find.text('Enter a name'), findsOneWidget);
      final name = find.byKey(const Key('subscription-name'));
      expect(
        tester.getRect(find.text('Subscription name')).bottom,
        lessThanOrEqualTo(tester.getRect(name).top),
      );
      await tester.enterText(name, 'Test');
      await tester.ensureVisible(find.byKey(const Key('subscription-amount')));
      await tester.pumpAndSettle();
      final amount = find.byKey(const Key('subscription-amount'));
      expect(
        tester.getRect(find.text('Amount')).bottom,
        lessThanOrEqualTo(tester.getRect(amount).top),
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'category drill-down and local profile are accessible from the menu',
    (tester) async {
      final item = SubscriptionRow(
        id: 1,
        name: 'Music service',
        amount: '10',
        currencyCode: 'USD',
        billingUnit: 'months',
        interval: 1,
        nextPaymentDate: '2027-01-01',
        amountVaries: false,
        status: 'active',
        createdAt: DateTime(2026),
        category: 'music',
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            subscriptionsProvider.overrideWith((ref) => Stream.value([item])),
            categoriesProvider.overrideWith(
              (ref) => Stream.value([const Category(id: 1, name: 'Music')]),
            ),
            profileProvider.overrideWith(
              (ref) =>
                  Stream.value(const LocalProfile(id: 1, displayName: 'Alex')),
            ),
          ],
          child: const SubscriptionTrackerApp(),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Open navigation menu'));
      await tester.pumpAndSettle();
      expect(find.text('Alex'), findsOneWidget);
      await tester.tap(find.text('Categories'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Music'));
      await tester.pumpAndSettle();
      expect(find.text('Music service'), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Open navigation menu'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Profile'));
      await tester.pumpAndSettle();
      expect(
        tester
            .widget<TextField>(find.byKey(const Key('profile-name')))
            .controller
            ?.text,
        'Alex',
      );
    },
  );

  testWidgets('category creation and profile saving use local settings', (
    tester,
  ) async {
    final database = AppDatabase(NativeDatabase.memory());
    addTearDown(database.close);
    final settings = _TestSettings(database);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          localSettingsRepositoryProvider.overrideWithValue(settings),
          subscriptionsProvider.overrideWith((ref) => Stream.value([])),
          categoriesProvider.overrideWith((ref) => Stream.value([])),
          profileProvider.overrideWith(
            (ref) => Stream<LocalProfile?>.value(null),
          ),
        ],
        child: const SubscriptionTrackerApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Open navigation menu'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Categories'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Add category'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'Education');
    await tester.tap(find.widgetWithText(FilledButton, 'Add category').last);
    await tester.pumpAndSettle();
    expect(settings.category, 'Education');
    await tester.tap(find.byTooltip('Open navigation menu'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Profile'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('profile-name')), 'Alex');
    await tester.tap(find.text('Save profile'));
    await tester.pumpAndSettle();
    expect(settings.displayName, 'Alex');
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('dashboard displays active payments due within five days', (
    tester,
  ) async {
    final today = DateTime.now();
    SubscriptionRow item(int id, String name, int days, String status) =>
        SubscriptionRow(
          id: id,
          name: name,
          amount: '1',
          currencyCode: 'USD',
          billingUnit: 'months',
          interval: 1,
          nextPaymentDate: dateKey(
            DateTime(today.year, today.month, today.day + days),
          ),
          amountVaries: false,
          status: status,
          createdAt: today,
        );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          subscriptionsProvider.overrideWith(
            (ref) => Stream.value([
              item(1, 'Due soon', 5, 'active'),
              item(2, 'Paused', 1, 'paused'),
              item(3, 'Later', 6, 'active'),
            ]),
          ),
          categoriesProvider.overrideWith((ref) => Stream.value([])),
          profileProvider.overrideWith(
            (ref) => Stream<LocalProfile?>.value(null),
          ),
        ],
        child: const SubscriptionTrackerApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Payments due in the next 5 days'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -250));
    await tester.pumpAndSettle();
    expect(find.text('Due soon'), findsWidgets);
    expect(find.text('No upcoming payments in this period.'), findsNothing);
  });

  testWidgets('CSV import page previews and imports pasted CSV rows', (
    tester,
  ) async {
    final database = AppDatabase(NativeDatabase.memory());
    addTearDown(database.close);
    final repo = SubscriptionRepository(database);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          subscriptionRepositoryProvider.overrideWithValue(repo),
          subscriptionsProvider.overrideWith((ref) => Stream.value([])),
          categoriesProvider.overrideWith((ref) => Stream.value([])),
          profileProvider.overrideWith(
            (ref) => Stream<LocalProfile?>.value(null),
          ),
        ],
        child: const SubscriptionTrackerApp(),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Open navigation menu'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Import CSV'));
    await tester.pumpAndSettle();

    await tester.enterText(
      find.byKey(const Key('csv-input')),
      'name,amount,currency_code,billing_unit,interval,next_payment_date,username,category\n'
      'Imported App,11.99,USD,months,1,2027-06-01,alex@example.com,Productivity\n',
    );
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -400));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Preview CSV'));
    await tester.pumpAndSettle();

    expect(find.text('Ready to import (1)'), findsOneWidget);

    await tester.drag(find.byType(Scrollable).first, const Offset(0, -300));
    await tester.pumpAndSettle();
    expect(find.text('Imported App'), findsOneWidget);
    await tester.tap(find.byKey(const Key('import-confirm-button')));
    await tester.pumpAndSettle();

    final rows = await database.select(database.subscriptionRows).get();
    expect(rows, hasLength(1));
    expect(rows.single.name, 'Imported App');
    expect(rows.single.username, 'alex@example.com');
    expect(rows.single.category, 'Productivity');
    await tester.pumpWidget(const SizedBox.shrink());
  });
}

class _TestSettings extends LocalSettingsRepository {
  _TestSettings(super.database);

  String? category;
  String? displayName;

  @override
  Future<void> addCategory(String input) async => category = input;

  @override
  Future<void> saveDisplayName(String input) async => displayName = input;
}
