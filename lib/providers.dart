import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'data/app_database.dart';
import 'data/local_settings_repository.dart';
import 'data/subscription_repository.dart';

final appDatabaseProvider = Provider<AppDatabase>((ref) {
  final database = AppDatabase();
  ref.onDispose(() => unawaited(database.close()));
  return database;
});

final subscriptionRepositoryProvider = Provider<SubscriptionRepository>(
  (ref) => SubscriptionRepository(ref.watch(appDatabaseProvider)),
);

final subscriptionsProvider = StreamProvider<List<SubscriptionRow>>(
  (ref) => ref.watch(subscriptionRepositoryProvider).watchAll(),
);

final localSettingsRepositoryProvider = Provider<LocalSettingsRepository>(
  (ref) => LocalSettingsRepository(ref.watch(appDatabaseProvider)),
);

final categoriesProvider = StreamProvider<List<Category>>(
  (ref) => ref.watch(localSettingsRepositoryProvider).watchCategories(),
);

final profileProvider = StreamProvider<LocalProfile?>(
  (ref) => ref.watch(localSettingsRepositoryProvider).watchProfile(),
);
