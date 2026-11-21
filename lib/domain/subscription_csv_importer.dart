import 'billing_schedule.dart';
import 'subscription_draft.dart';

class CsvRowError {
  const CsvRowError({required this.rowNumber, required this.message});

  final int rowNumber;
  final String message;
}

class CsvImportResult {
  const CsvImportResult({required this.drafts, required this.errors});

  final List<SubscriptionDraft> drafts;
  final List<CsvRowError> errors;

  bool get hasErrors => errors.isNotEmpty;
}

class SubscriptionCsvImporter {
  static const sampleCsv =
      'name,provider_name,username,amount,currency_code,category,billing_unit,interval,next_payment_date,trial_end_date,amount_varies,payment_method_description,notes\n'
      'Music Plus,Example Audio,alex@example.com,9.99,USD,Music,months,1,2027-01-15,,false,Visa ending 1234,Family plan\n';

  static CsvImportResult parse(String input) {
    final normalized = input.startsWith('\uFEFF') ? input.substring(1) : input;
    final rows = _parseCsvRows(normalized);
    if (rows.isEmpty) {
      return const CsvImportResult(
        drafts: [],
        errors: [CsvRowError(rowNumber: 1, message: 'CSV content is empty.')],
      );
    }

    final header = rows.first.map(_normalizeHeader).toList();
    final columnIndex = <String, int>{};
    for (var i = 0; i < header.length; i++) {
      final canonical = _headerAliases[header[i]];
      if (canonical != null && !columnIndex.containsKey(canonical)) {
        columnIndex[canonical] = i;
      }
    }

    final missingRequired = [
      'name',
      'amount',
      'currency_code',
      'billing_unit',
      'next_payment_date',
    ].where((col) => !columnIndex.containsKey(col)).toList();

    if (missingRequired.isNotEmpty) {
      return CsvImportResult(
        drafts: const [],
        errors: [
          CsvRowError(
            rowNumber: 1,
            message:
                'Missing required column(s): ${missingRequired.join(', ')}.',
          ),
        ],
      );
    }

    final drafts = <SubscriptionDraft>[];
    final errors = <CsvRowError>[];

    for (var rowIdx = 1; rowIdx < rows.length; rowIdx++) {
      final row = rows[rowIdx];
      if (row.every((cell) => cell.trim().isEmpty)) {
        continue;
      }
      final lineNumber = rowIdx + 1;
      String cell(String key) {
        final idx = columnIndex[key];
        if (idx == null || idx >= row.length) return '';
        return row[idx].trim();
      }

      try {
        final name = cell('name');
        if (name.isEmpty || name.length > 120) {
          throw const FormatException(
            'Subscription name must be 1 to 120 characters.',
          );
        }

        final amountRaw = cell('amount');
        final amount = SubscriptionDraft.parseAmount(amountRaw);

        final currency = cell('currency_code').toUpperCase();
        if (!RegExp(r'^[A-Z]{3}$').hasMatch(currency)) {
          throw const FormatException(
            'Currency must be a 3-letter code (e.g. USD).',
          );
        }

        final unit = _parseBillingUnit(cell('billing_unit'));

        final intervalRaw = cell('interval');
        final interval = intervalRaw.isEmpty ? 1 : int.tryParse(intervalRaw);
        if (interval == null || interval < 1) {
          throw const FormatException('Interval must be a positive integer.');
        }

        final nextPaymentRaw = cell('next_payment_date');
        parseDateKey(nextPaymentRaw);

        final trialEndRaw = cell('trial_end_date');
        if (trialEndRaw.isNotEmpty) {
          parseDateKey(trialEndRaw);
        }

        final amountVaries = _parseBool(cell('amount_varies'));

        drafts.add(
          SubscriptionDraft(
            name: name,
            providerName: cell('provider_name'),
            username: cell('username'),
            amount: amount.toString(),
            currencyCode: currency,
            category: cell('category'),
            billingUnit: unit,
            interval: interval,
            nextPaymentDateKey: nextPaymentRaw,
            trialEndDateKey: trialEndRaw.isEmpty ? null : trialEndRaw,
            amountVaries: amountVaries,
            paymentMethodDescription: cell('payment_method_description'),
            notes: cell('notes'),
          ),
        );
      } on FormatException catch (error) {
        errors.add(CsvRowError(rowNumber: lineNumber, message: error.message));
      }
    }

    if (drafts.isEmpty && errors.isEmpty) {
      errors.add(
        const CsvRowError(
          rowNumber: 2,
          message: 'No subscription rows found after the header.',
        ),
      );
    }

    return CsvImportResult(drafts: drafts, errors: errors);
  }

  static String _normalizeHeader(String raw) =>
      raw.trim().toLowerCase().replaceAll(RegExp(r'[\s\-]+'), '_');

  static const _headerAliases = <String, String>{
    'name': 'name',
    'subscription_name': 'name',
    'provider': 'provider_name',
    'provider_name': 'provider_name',
    'username': 'username',
    'user_name': 'username',
    'amount': 'amount',
    'currency': 'currency_code',
    'currency_code': 'currency_code',
    'category': 'category',
    'unit': 'billing_unit',
    'billing_unit': 'billing_unit',
    'interval': 'interval',
    'repeat_every': 'interval',
    'next_payment': 'next_payment_date',
    'next_payment_date': 'next_payment_date',
    'trial_end': 'trial_end_date',
    'trial_end_date': 'trial_end_date',
    'amount_varies': 'amount_varies',
    'payment_method': 'payment_method_description',
    'payment_method_description': 'payment_method_description',
    'notes': 'notes',
  };

  static BillingUnit _parseBillingUnit(String raw) {
    final normalized = raw.trim().toLowerCase();
    return switch (normalized) {
      'day' || 'days' => BillingUnit.days,
      'week' || 'weeks' => BillingUnit.weeks,
      'month' || 'months' => BillingUnit.months,
      'year' || 'years' => BillingUnit.years,
      _ => throw FormatException(
        'Invalid billing unit "$raw". Use days, weeks, months, or years.',
      ),
    };
  }

  static bool _parseBool(String raw) {
    final normalized = raw.trim().toLowerCase();
    if (normalized.isEmpty ||
        normalized == 'false' ||
        normalized == '0' ||
        normalized == 'no') {
      return false;
    }
    if (normalized == 'true' || normalized == '1' || normalized == 'yes') {
      return true;
    }
    throw FormatException('Invalid boolean "$raw" for amount_varies.');
  }

  static List<List<String>> _parseCsvRows(String text) {
    final rows = <List<String>>[];
    var currentRow = <String>[];
    final currentField = StringBuffer();
    var inQuotes = false;

    for (var i = 0; i < text.length; i++) {
      final char = text[i];
      if (inQuotes) {
        if (char == '"') {
          if (i + 1 < text.length && text[i + 1] == '"') {
            currentField.write('"');
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          currentField.write(char);
        }
      } else {
        if (char == '"') {
          inQuotes = true;
        } else if (char == ',') {
          currentRow.add(currentField.toString());
          currentField.clear();
        } else if (char == '\r' || char == '\n') {
          if (char == '\r' && i + 1 < text.length && text[i + 1] == '\n') {
            i++;
          }
          currentRow.add(currentField.toString());
          currentField.clear();
          rows.add(currentRow);
          currentRow = <String>[];
        } else {
          currentField.write(char);
        }
      }
    }

    if (currentField.isNotEmpty || currentRow.isNotEmpty) {
      currentRow.add(currentField.toString());
      rows.add(currentRow);
    }
    return rows;
  }
}
