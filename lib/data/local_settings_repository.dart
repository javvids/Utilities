import 'package:drift/drift.dart';

import 'app_database.dart';

class LocalSettingsRepository {
  const LocalSettingsRepository(this._database);

  final AppDatabase _database;

  Stream<List<Category>> watchCategories() => (_database.select(
    _database.categories,
  )..orderBy([(category) => OrderingTerm.asc(category.name)])).watch();

  Future<void> addCategory(String input) async {
    final name = input.trim();
    if (name.isEmpty || name.length > 80) {
      throw const FormatException(
        'Enter a category name of 1 to 80 characters.',
      );
    }
    final existing = await (_database.select(
      _database.categories,
    )..where((category) => category.name.equals(name))).get();
    if (existing.isNotEmpty) {
      throw const FormatException('This category already exists.');
    }
    await _database
        .into(_database.categories)
        .insert(CategoriesCompanion.insert(name: name));
  }

  Stream<LocalProfile?> watchProfile() => (_database.select(
    _database.localProfiles,
  )..where((profile) => profile.id.equals(1))).watchSingleOrNull();

  Future<void> saveDisplayName(String input) async {
    final name = input.trim();
    if (name.isEmpty || name.length > 80) {
      throw const FormatException('Enter a name of 1 to 80 characters.');
    }
    await _database
        .into(_database.localProfiles)
        .insertOnConflictUpdate(
          LocalProfilesCompanion.insert(id: const Value(1), displayName: name),
        );
  }
}
