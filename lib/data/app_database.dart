import 'package:drift/drift.dart';
import 'package:drift_flutter/drift_flutter.dart';
import 'package:path_provider/path_provider.dart';

part 'app_database.g.dart';

class SubscriptionRows extends Table {
  IntColumn get id => integer().autoIncrement()();

  TextColumn get name => text().withLength(min: 1, max: 120)();

  TextColumn get providerName => text().nullable()();

  TextColumn get username => text().nullable()();

  TextColumn get amount => text()();

  TextColumn get currencyCode => text().withLength(min: 3, max: 3)();

  TextColumn get category => text().nullable()();

  TextColumn get billingUnit => text()();

  IntColumn get interval => integer()();

  TextColumn get nextPaymentDate => text()();

  TextColumn get trialEndDate => text().nullable()();

  BoolColumn get amountVaries => boolean().withDefault(const Constant(false))();

  TextColumn get paymentMethodDescription => text().nullable()();

  TextColumn get notes => text().nullable()();

  TextColumn get status => text().withDefault(const Constant('active'))();

  DateTimeColumn get createdAt => dateTime().clientDefault(DateTime.now)();
}

class Categories extends Table {
  IntColumn get id => integer().autoIncrement()();
  TextColumn get name =>
      text().customConstraint('NOT NULL COLLATE NOCASE UNIQUE')();
}

class LocalProfiles extends Table {
  IntColumn get id => integer()();
  TextColumn get displayName => text()();

  @override
  Set<Column> get primaryKey => {id};
}

@DriftDatabase(tables: [SubscriptionRows, Categories, LocalProfiles])
class AppDatabase extends _$AppDatabase {
  AppDatabase([QueryExecutor? executor])
    : super(
        executor ??
            driftDatabase(
              name: 'subscription_tracker',
              native: DriftNativeOptions(
                databaseDirectory: getApplicationSupportDirectory,
              ),
            ),
      );

  @override
  int get schemaVersion => 2;

  static const defaultCategories = [
    'Entertainment',
    'Music',
    'Software',
    'News',
    'Health & Fitness',
    'Shopping',
    'Utilities',
    'Other',
  ];

  @override
  MigrationStrategy get migration => MigrationStrategy(
    onCreate: (migrator) async {
      await migrator.createAll();
      await _seedCategories();
    },
    onUpgrade: (migrator, from, to) async {
      if (from < 2) {
        await migrator.addColumn(subscriptionRows, subscriptionRows.username);
        await migrator.createTable(categories);
        await migrator.createTable(localProfiles);
        await _seedCategories();
        await customStatement(
          "UPDATE subscription_rows SET category = trim(category) "
          "WHERE category IS NOT NULL",
        );
        await customStatement(
          "INSERT OR IGNORE INTO categories (name) "
          "SELECT DISTINCT category FROM subscription_rows "
          "WHERE category IS NOT NULL AND category != ''",
        );
      }
    },
  );

  Future<void> _seedCategories() async {
    for (final name in defaultCategories) {
      await into(categories).insert(
        CategoriesCompanion.insert(name: name),
        mode: InsertMode.insertOrIgnore,
      );
    }
  }
}
