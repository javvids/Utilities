import 'dart:convert';
import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../domain/subscription_csv_importer.dart';
import '../../../providers.dart';

class ImportSubscriptionsPage extends ConsumerStatefulWidget {
  const ImportSubscriptionsPage({super.key, this.onImported});

  final VoidCallback? onImported;

  @override
  ConsumerState<ImportSubscriptionsPage> createState() =>
      _ImportSubscriptionsPageState();
}

class _ImportSubscriptionsPageState
    extends ConsumerState<ImportSubscriptionsPage> {
  final _csvController = TextEditingController();
  CsvImportResult? _preview;
  String? _selectedFileName;
  String? _fileError;
  bool _importing = false;

  @override
  void dispose() {
    _csvController.dispose();
    super.dispose();
  }

  Future<void> _pickFile() async {
    setState(() => _fileError = null);
    try {
      final result = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: const ['csv'],
        withData: true,
      );
      if (result == null || result.files.isEmpty) {
        return;
      }

      final file = result.files.single;
      String content;
      if (file.bytes != null) {
        content = utf8.decode(file.bytes!, allowMalformed: false);
      } else if (file.path != null) {
        content = await File(file.path!).readAsString();
      } else {
        setState(() => _fileError = 'Could not read the selected file.');
        return;
      }

      if (!mounted) return;
      _csvController.text = content;
      setState(() {
        _selectedFileName = file.name;
        _preview = SubscriptionCsvImporter.parse(content);
      });
    } on FormatException {
      if (mounted) {
        setState(
          () => _fileError = 'Selected file is not valid UTF-8 CSV text.',
        );
      }
    } catch (error, stackTrace) {
      debugPrint('Unable to pick CSV file: $error\n$stackTrace');
      if (mounted) {
        setState(() => _fileError = 'Could not open the CSV file.');
      }
    }
  }

  void _parseText() {
    setState(() {
      _fileError = null;
      _preview = SubscriptionCsvImporter.parse(_csvController.text);
    });
  }

  Future<void> _copySample() async {
    await Clipboard.setData(
      const ClipboardData(text: SubscriptionCsvImporter.sampleCsv),
    );
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Sample CSV copied to clipboard.')),
      );
    }
  }

  void _useSample() {
    _csvController.text = SubscriptionCsvImporter.sampleCsv;
    setState(() {
      _selectedFileName = 'sample.csv';
      _fileError = null;
      _preview = SubscriptionCsvImporter.parse(
        SubscriptionCsvImporter.sampleCsv,
      );
    });
  }

  Future<void> _importRows() async {
    final preview = _preview;
    if (preview == null || preview.drafts.isEmpty) return;

    setState(() => _importing = true);
    try {
      final count = await ref
          .read(subscriptionRepositoryProvider)
          .importDrafts(preview.drafts);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Imported $count subscription${count == 1 ? '' : 's'}.',
          ),
        ),
      );
      _csvController.clear();
      setState(() {
        _preview = null;
        _selectedFileName = null;
      });
      widget.onImported?.call();
    } catch (error, stackTrace) {
      debugPrint('Unable to import subscriptions: $error\n$stackTrace');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Could not import subscriptions. Please try again.'),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _importing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final preview = _preview;
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 980),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 24, 20, 48),
          children: [
            Text(
              'Import subscriptions from CSV',
              style: Theme.of(context).textTheme.headlineSmall
                  ?.copyWith(fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            const Text(
              'Upload a CSV file or paste CSV rows containing your subscription '
              'fields. New categories in your CSV will be added automatically.',
            ),
            const SizedBox(height: 20),
            Card(
              color: const Color(0xFFF0FDFA),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(18),
                side: const BorderSide(color: Color(0xFFCCFBF1)),
              ),
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Expected CSV columns',
                      style: Theme.of(context).textTheme.titleSmall
                          ?.copyWith(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 6),
                    const Text(
                      'Required: name, amount, currency_code, billing_unit '
                      '(days/weeks/months/years), next_payment_date (YYYY-MM-DD).\n'
                      'Optional: provider_name, username, category, interval '
                      '(default 1), trial_end_date (YYYY-MM-DD), amount_varies '
                      '(true/false), payment_method_description, notes.',
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 10,
                      runSpacing: 8,
                      children: [
                        OutlinedButton.icon(
                          onPressed: _copySample,
                          icon: const Icon(Icons.copy_outlined, size: 18),
                          label: const Text('Copy sample CSV'),
                        ),
                        TextButton.icon(
                          onPressed: _useSample,
                          icon: const Icon(Icons.playlist_add, size: 18),
                          label: const Text('Load sample into preview'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 20),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Wrap(
                      spacing: 12,
                      runSpacing: 12,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        FilledButton.icon(
                          onPressed: _importing ? null : _pickFile,
                          icon: const Icon(Icons.upload_file_outlined),
                          label: const Text('Choose CSV file'),
                        ),
                        if (_selectedFileName != null)
                          Text(
                            'Selected: $_selectedFileName',
                            style: Theme.of(context).textTheme.bodyMedium,
                          ),
                      ],
                    ),
                    if (_fileError != null) ...[
                      const SizedBox(height: 10),
                      Text(
                        _fileError!,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    ],
                    const SizedBox(height: 18),
                    Text(
                      'Or paste CSV content',
                      style: Theme.of(context).textTheme.labelLarge,
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      key: const Key('csv-input'),
                      controller: _csvController,
                      minLines: 5,
                      maxLines: 10,
                      decoration: const InputDecoration(
                        hintText: SubscriptionCsvImporter.sampleCsv,
                      ),
                    ),
                    const SizedBox(height: 14),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: OutlinedButton.icon(
                        onPressed: _importing ? null : _parseText,
                        icon: const Icon(Icons.preview_outlined),
                        label: const Text('Preview CSV'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            if (preview != null) ...[
              const SizedBox(height: 24),
              if (preview.hasErrors) ...[
                Card(
                  color: const Color(0xFFFEF2F2),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(18),
                    side: const BorderSide(color: Color(0xFFFECACA)),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${preview.errors.length} issue'
                          '${preview.errors.length == 1 ? '' : 's'} found',
                          style: Theme.of(context).textTheme.titleSmall
                              ?.copyWith(
                                color: const Color(0xFFB91C1C),
                                fontWeight: FontWeight.w700,
                              ),
                        ),
                        const SizedBox(height: 8),
                        ...preview.errors.map(
                          (err) => Padding(
                            padding: const EdgeInsets.only(bottom: 4),
                            child: Text('Row ${err.rowNumber}: ${err.message}'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
              ],
              if (preview.drafts.isNotEmpty) ...[
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Ready to import (${preview.drafts.length})',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                    ),
                    FilledButton.icon(
                      key: const Key('import-confirm-button'),
                      onPressed: _importing ? null : _importRows,
                      icon: const Icon(Icons.download_done),
                      label: Text(
                        _importing
                            ? 'Importing...'
                            : 'Import ${preview.drafts.length} '
                                  'subscription${preview.drafts.length == 1 ? '' : 's'}',
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                ...preview.drafts.map(
                  (draft) => Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Card(
                      child: ListTile(
                        title: Text(draft.name),
                        subtitle: Text(
                          [
                            if (draft.providerName.isNotEmpty)
                              draft.providerName,
                            if (draft.username.isNotEmpty)
                              'Username: ${draft.username}',
                            if (draft.category.isNotEmpty) draft.category,
                            'Every ${draft.interval} ${draft.billingUnit.name}',
                            'Next ${draft.nextPaymentDateKey}',
                          ].join(' · '),
                        ),
                        trailing: Text('${draft.currencyCode} ${draft.amount}'),
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ],
        ),
      ),
    );
  }
}
