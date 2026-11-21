import 'package:decimal/decimal.dart';
import 'package:material_ui/material_ui.dart';
import 'package:intl/intl.dart';

import '../../../data/app_database.dart';
import '../../../domain/billing_schedule.dart';
import '../../../domain/subscription_draft.dart';

class SubscriptionEditorDialog extends StatefulWidget {
  const SubscriptionEditorDialog({
    super.key,
    this.subscription,
    this.categories = const [],
  });

  final SubscriptionRow? subscription;
  final List<String> categories;

  @override
  State<SubscriptionEditorDialog> createState() =>
      _SubscriptionEditorDialogState();
}

class _SubscriptionEditorDialogState extends State<SubscriptionEditorDialog> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameController;
  late final TextEditingController _providerController;
  late final TextEditingController _usernameController;
  late final TextEditingController _amountController;
  late final TextEditingController _currencyController;
  late String _category;
  late final TextEditingController _intervalController;
  late final TextEditingController _paymentMethodController;
  late final TextEditingController _notesController;

  late BillingUnit _billingUnit;
  late DateTime _nextPaymentDate;
  DateTime? _trialEndDate;
  late bool _amountVaries;

  bool get _isEditing => widget.subscription != null;

  @override
  void initState() {
    super.initState();
    final subscription = widget.subscription;
    _nameController = TextEditingController(text: subscription?.name ?? '');
    _providerController = TextEditingController(
      text: subscription?.providerName ?? '',
    );
    _usernameController = TextEditingController(
      text: subscription?.username ?? '',
    );
    _amountController = TextEditingController(text: subscription?.amount ?? '');
    _currencyController = TextEditingController(
      text: subscription?.currencyCode ?? '',
    );
    final oldCategory = subscription?.category ?? '';
    _category = widget.categories.firstWhere(
      (name) => name.toLowerCase() == oldCategory.toLowerCase(),
      orElse: () => oldCategory,
    );
    _intervalController = TextEditingController(
      text: (subscription?.interval ?? 1).toString(),
    );
    _paymentMethodController = TextEditingController(
      text: subscription?.paymentMethodDescription ?? '',
    );
    _notesController = TextEditingController(text: subscription?.notes ?? '');
    _billingUnit = subscription == null
        ? BillingUnit.months
        : _billingUnitFromStorage(subscription.billingUnit);
    _nextPaymentDate = subscription == null
        ? _dateOnly(DateTime.now())
        : parseDateKey(subscription.nextPaymentDate);
    _trialEndDate = subscription?.trialEndDate == null
        ? null
        : parseDateKey(subscription!.trialEndDate!);
    _amountVaries = subscription?.amountVaries ?? false;
  }

  @override
  void dispose() {
    _nameController.dispose();
    _providerController.dispose();
    _usernameController.dispose();
    _amountController.dispose();
    _currencyController.dispose();
    _intervalController.dispose();
    _paymentMethodController.dispose();
    _notesController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final formatter = DateFormat.yMMMd();

    return AlertDialog(
      title: Text(_isEditing ? 'Edit subscription' : 'Add subscription'),
      content: ConstrainedBox(
        constraints: BoxConstraints(
          minWidth: 520,
          maxWidth: 520,
          maxHeight: MediaQuery.sizeOf(context).height * 0.68,
        ),
        child: Form(
          key: _formKey,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'SUBSCRIPTION DETAILS',
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    color: Theme.of(context).colorScheme.primary,
                    fontWeight: FontWeight.bold,
                    letterSpacing: 0.8,
                  ),
                ),
                const SizedBox(height: 20),
                _LabeledField(
                  label: 'Subscription name',
                  child: TextFormField(
                    key: const Key('subscription-name'),
                    controller: _nameController,
                    autofocus: true,
                    textCapitalization: TextCapitalization.sentences,
                    decoration: const InputDecoration(
                      hintText: 'e.g. Music service',
                    ),
                    maxLength: 120,
                    validator: (value) => value == null || value.trim().isEmpty
                        ? 'Enter a name'
                        : null,
                  ),
                ),
                const SizedBox(height: 16),
                _LabeledField(
                  label: 'Provider (optional)',
                  child: TextFormField(
                    controller: _providerController,
                    textCapitalization: TextCapitalization.words,
                  ),
                ),
                const SizedBox(height: 16),
                _LabeledField(
                  label: 'Username (optional)',
                  child: TextFormField(
                    key: const Key('subscription-username'),
                    controller: _usernameController,
                  ),
                ),
                const SizedBox(height: 24),
                _ResponsiveFields(
                  first: _LabeledField(
                    label: 'Amount',
                    child: TextFormField(
                      key: const Key('subscription-amount'),
                      controller: _amountController,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      validator: (value) {
                        try {
                          SubscriptionDraft.parseAmount(value ?? '');
                        } on FormatException {
                          return 'Enter a valid non-negative amount';
                        }
                        return null;
                      },
                    ),
                  ),
                  second: _LabeledField(
                    label: 'Currency',
                    child: TextFormField(
                      key: const Key('subscription-currency'),
                      controller: _currencyController,
                      textCapitalization: TextCapitalization.characters,
                      maxLength: 3,
                      decoration: const InputDecoration(
                        hintText: 'USD',
                        counterText: '',
                      ),
                      validator: (value) {
                        if (value == null ||
                            !RegExp(r'^[A-Za-z]{3}$').hasMatch(value.trim())) {
                          return 'Use a 3-letter code';
                        }
                        return null;
                      },
                    ),
                  ),
                ),
                const SizedBox(height: 24),
                _LabeledField(
                  label: 'Category (optional)',
                  child: DropdownButtonFormField<String>(
                    initialValue: _category,
                    isExpanded: true,
                    items: [
                      const DropdownMenuItem(
                        value: '',
                        child: Text('No category'),
                      ),
                      ...{
                        ...widget.categories,
                        if (_category.isNotEmpty &&
                            !widget.categories.contains(_category))
                          _category,
                      }.map(
                        (name) => DropdownMenuItem(
                          value: name,
                          child: Text(name, overflow: TextOverflow.ellipsis),
                        ),
                      ),
                    ],
                    onChanged: (value) =>
                        setState(() => _category = value ?? ''),
                  ),
                ),
                const SizedBox(height: 28),
                Text(
                  'BILLING SCHEDULE',
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    color: Theme.of(context).colorScheme.primary,
                    fontWeight: FontWeight.bold,
                    letterSpacing: 0.8,
                  ),
                ),
                const SizedBox(height: 20),
                _ResponsiveFields(
                  first: _LabeledField(
                    label: 'Repeat every',
                    child: TextFormField(
                      controller: _intervalController,
                      keyboardType: TextInputType.number,
                      validator: (value) {
                        final interval = int.tryParse(value ?? '');
                        return interval == null || interval < 1
                            ? 'Enter a positive number'
                            : null;
                      },
                    ),
                  ),
                  second: _LabeledField(
                    label: 'Unit',
                    child: DropdownButtonFormField<BillingUnit>(
                      initialValue: _billingUnit,
                      isExpanded: true,
                      items: BillingUnit.values
                          .map(
                            (unit) => DropdownMenuItem(
                              value: unit,
                              child: Text(unit.label),
                            ),
                          )
                          .toList(),
                      onChanged: (unit) {
                        if (unit != null) {
                          setState(() => _billingUnit = unit);
                        }
                      },
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: _chooseNextPaymentDate,
                    icon: const Icon(Icons.event_outlined),
                    label: Text(
                      'Next payment: ${formatter.format(_nextPaymentDate)}',
                    ),
                  ),
                ),
                Align(
                  alignment: Alignment.centerLeft,
                  child: Wrap(
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 8,
                    children: [
                      TextButton.icon(
                        onPressed: _chooseTrialEndDate,
                        icon: const Icon(Icons.hourglass_bottom),
                        label: Text(
                          _trialEndDate == null
                              ? 'Add trial end date'
                              : 'Trial ends: ${formatter.format(_trialEndDate!)}',
                        ),
                      ),
                      if (_trialEndDate != null)
                        IconButton(
                          tooltip: 'Clear trial end date',
                          onPressed: () => setState(() => _trialEndDate = null),
                          icon: const Icon(Icons.close),
                        ),
                    ],
                  ),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Amount can vary'),
                  value: _amountVaries,
                  onChanged: (value) => setState(() => _amountVaries = value),
                ),
                const SizedBox(height: 16),
                _LabeledField(
                  label: 'Payment method description (optional)',
                  child: TextFormField(
                    controller: _paymentMethodController,
                    textCapitalization: TextCapitalization.sentences,
                  ),
                ),
                const SizedBox(height: 24),
                _LabeledField(
                  label: 'Notes',
                  child: TextFormField(
                    controller: _notesController,
                    textCapitalization: TextCapitalization.sentences,
                    minLines: 1,
                    maxLines: 3,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context, rootNavigator: true).pop(),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: _save,
          child: Text(_isEditing ? 'Save changes' : 'Add subscription'),
        ),
      ],
    );
  }

  Future<void> _chooseNextPaymentDate() async {
    final selected = await showDatePicker(
      context: context,
      initialDate: _nextPaymentDate,
      firstDate: DateTime(1900),
      lastDate: DateTime(2200),
    );
    if (selected != null && mounted) {
      setState(() => _nextPaymentDate = _dateOnly(selected));
    }
  }

  Future<void> _chooseTrialEndDate() async {
    final selected = await showDatePicker(
      context: context,
      initialDate: _trialEndDate ?? _nextPaymentDate,
      firstDate: DateTime(1900),
      lastDate: DateTime(2200),
    );
    if (selected != null && mounted) {
      setState(() => _trialEndDate = _dateOnly(selected));
    }
  }

  void _save() {
    final isValid = _formKey.currentState!.validate();
    if (!isValid) {
      return;
    }

    final amount = Decimal.parse(_amountController.text.trim());
    final interval = int.parse(_intervalController.text.trim());
    Navigator.of(context, rootNavigator: true).pop(
      SubscriptionDraft(
        name: _nameController.text.trim(),
        providerName: _providerController.text.trim(),
        username: _usernameController.text.trim(),
        amount: amount.toString(),
        currencyCode: _currencyController.text.trim().toUpperCase(),
        category: _category,
        billingUnit: _billingUnit,
        interval: interval,
        nextPaymentDateKey: dateKey(_nextPaymentDate),
        trialEndDateKey: _trialEndDate == null ? null : dateKey(_trialEndDate!),
        amountVaries: _amountVaries,
        paymentMethodDescription: _paymentMethodController.text.trim(),
        notes: _notesController.text.trim(),
      ),
    );
  }

  BillingUnit _billingUnitFromStorage(String value) {
    for (final unit in BillingUnit.values) {
      if (unit.name == value) {
        return unit;
      }
    }
    throw FormatException('Unknown billing unit: $value');
  }

  DateTime _dateOnly(DateTime value) =>
      DateTime(value.year, value.month, value.day);
}

class _LabeledField extends StatelessWidget {
  const _LabeledField({required this.label, required this.child});

  final String label;
  final Widget child;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(label, style: Theme.of(context).textTheme.labelLarge),
      const SizedBox(height: 8),
      child,
    ],
  );
}

class _ResponsiveFields extends StatelessWidget {
  const _ResponsiveFields({required this.first, required this.second});

  final Widget first;
  final Widget second;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth < 440 ||
            MediaQuery.textScalerOf(context).scale(1) > 1.2) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [first, const SizedBox(height: 24), second],
          );
        }
        return Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: first),
            const SizedBox(width: 16),
            Expanded(child: second),
          ],
        );
      },
    );
  }
}
