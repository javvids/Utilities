import 'package:drift/drift.dart';

import '../domain/billing_schedule.dart';
import '../domain/subscription_draft.dart';
import 'app_database.dart';

class SubscriptionRepository {
  const SubscriptionRepository(this._database);

  final AppDatabase _database;

  Stream<List<SubscriptionRow>> watchAll() {
    return (_database.select(
      _database.subscriptionRows,
    )..orderBy([(row) => OrderingTerm.asc(row.nextPaymentDate)])).watch();
  }

  Future<void> save(SubscriptionDraft draft, {int? id}) async {
    final row = SubscriptionRowsCompanion.insert(
      id: id == null ? const Value.absent() : Value(id),
      name: draft.name,
      providerName: Value(_optionalText(draft.providerName)),
      username: Value(_optionalText(draft.username)),
      amount: draft.amount,
      currencyCode: draft.currencyCode,
      category: Value(_optionalText(draft.category)),
      billingUnit: draft.billingUnit.name,
      interval: draft.interval,
      nextPaymentDate: draft.nextPaymentDateKey,
      trialEndDate: Value(draft.trialEndDateKey),
      amountVaries: Value(draft.amountVaries),
      paymentMethodDescription: Value(
        _optionalText(draft.paymentMethodDescription),
      ),
      notes: Value(_optionalText(draft.notes)),
    );

    if (id == null) {
      await _database.into(_database.subscriptionRows).insert(row);
    } else {
      final updated =
          await (_database.update(_database.subscriptionRows)
                ..where((record) => record.id.equals(id)))
              .write(row.copyWith(id: const Value.absent()));
      if (updated != 1) {
        throw StateError('Subscription no longer exists');
      }
    }
  }

  Future<void> setStatus(int id, SubscriptionStatus status) async {
    await (_database.update(_database.subscriptionRows)
          ..where((row) => row.id.equals(id)))
        .write(SubscriptionRowsCompanion(status: Value(status.name)));
  }

  Future<void> delete(int id) async {
    await (_database.delete(
      _database.subscriptionRows,
    )..where((row) => row.id.equals(id))).go();
  }

  Future<int> importDrafts(List<SubscriptionDraft> drafts) async {
    if (drafts.isEmpty) return 0;
    return _database.transaction(() async {
      for (final draft in drafts) {
        final category = _optionalText(draft.category);
        if (category != null) {
          await _database
              .into(_database.categories)
              .insert(
                CategoriesCompanion.insert(name: category),
                mode: InsertMode.insertOrIgnore,
              );
        }
        await _database
            .into(_database.subscriptionRows)
            .insert(
              SubscriptionRowsCompanion.insert(
                name: draft.name,
                providerName: Value(_optionalText(draft.providerName)),
                username: Value(_optionalText(draft.username)),
                amount: draft.amount,
                currencyCode: draft.currencyCode,
                category: Value(category),
                billingUnit: draft.billingUnit.name,
                interval: draft.interval,
                nextPaymentDate: draft.nextPaymentDateKey,
                trialEndDate: Value(draft.trialEndDateKey),
                amountVaries: Value(draft.amountVaries),
                paymentMethodDescription: Value(
                  _optionalText(draft.paymentMethodDescription),
                ),
                notes: Value(_optionalText(draft.notes)),
              ),
            );
      }
      return drafts.length;
    });
  }

  String? _optionalText(String value) {
    final trimmed = value.trim();
    return trimmed.isEmpty ? null : trimmed;
  }
}
