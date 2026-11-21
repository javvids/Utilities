import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:subscription_tracker/data/app_database.dart';

void main() {
  test(
    'upgrades a version 1 database without losing subscription data',
    () async {
      final database = AppDatabase(
        NativeDatabase.memory(
          setup: (sqlite) {
            sqlite.execute('''
        CREATE TABLE subscription_rows (
          id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          provider_name TEXT,
          amount TEXT NOT NULL,
          currency_code TEXT NOT NULL,
          category TEXT,
          billing_unit TEXT NOT NULL,
          interval INTEGER NOT NULL,
          next_payment_date TEXT NOT NULL,
          trial_end_date TEXT,
          amount_varies INTEGER NOT NULL DEFAULT 0,
          payment_method_description TEXT,
          notes TEXT,
          status TEXT NOT NULL DEFAULT 'active',
          created_at INTEGER NOT NULL
        )
      ''');
            sqlite.execute('''
        INSERT INTO subscription_rows
          (id, name, amount, currency_code, category, billing_unit, interval,
           next_payment_date, status, created_at)
        VALUES
          (1, 'Old service', '9.99', 'USD', '  Hobbies  ', 'months', 1,
           '2027-01-01', 'paused', 1700000000),
          (2, 'Other service', '2', 'USD', 'music', 'months', 1,
           '2027-01-02', 'active', 1700000000)
      ''');
            sqlite.execute('PRAGMA user_version = 1');
          },
        ),
      );
      addTearDown(database.close);

      final rows = await database.select(database.subscriptionRows).get();
      expect(rows, hasLength(2));
      expect(rows.first.name, 'Old service');
      expect(rows.first.category, 'Hobbies');
      expect(rows.first.status, 'paused');
      expect(rows.first.amount, '9.99');
      expect(rows.first.username, isNull);
      expect(rows.first.createdAt.millisecondsSinceEpoch, 1700000000000);
      final categories = await database.select(database.categories).get();
      expect(categories.map((c) => c.name), contains('Hobbies'));
      expect(
        categories.where((c) => c.name.toLowerCase() == 'music'),
        hasLength(1),
      );
      expect(
        categories.map((c) => c.name),
        containsAll(AppDatabase.defaultCategories),
      );
      expect(await database.select(database.localProfiles).get(), isEmpty);
      final version = await database
          .customSelect('PRAGMA user_version')
          .getSingle();
      expect(version.read<int>('user_version'), 2);
    },
  );
}
