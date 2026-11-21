import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../../../data/app_database.dart';
import '../../../domain/billing_schedule.dart';
import '../../../providers.dart';

class ComparisonPage extends ConsumerStatefulWidget {
  const ComparisonPage({super.key});

  @override
  ConsumerState<ComparisonPage> createState() => _ComparisonPageState();
}

class _ComparisonPageState extends ConsumerState<ComparisonPage> {
  int? _firstId;
  int? _secondId;

  @override
  Widget build(BuildContext context) {
    final subscriptions = ref.watch(subscriptionsProvider);
    return subscriptions.when(
      data: (items) {
        final first = _find(items, _firstId);
        final second = _find(items, _secondId);

        return Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 980),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 24, 20, 40),
              children: [
                Text(
                  'Compare your subscriptions',
                  style: Theme.of(context).textTheme.headlineSmall
                      ?.copyWith(fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Choose two saved subscriptions to compare their details. '
                  'Amounts are shown as entered, without currency conversion.',
                ),
                const SizedBox(height: 20),
                Card(
                  color: const Color(0xFFF0FDFA),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(18),
                    side: const BorderSide(color: Color(0xFFCCFBF1)),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          Icons.info_outline,
                          color: Theme.of(context).colorScheme.primary,
                        ),
                        const SizedBox(width: 12),
                        const Expanded(
                          child: Text(
                            'Online competitor prices are not available yet. '
                            'This comparison uses only subscriptions saved '
                            'on this device.',
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 24),
                if (items.length < 2)
                  const Card(
                    child: Padding(
                      padding: EdgeInsets.all(24),
                      child: Text(
                        'Add at least two subscriptions to compare them.',
                      ),
                    ),
                  )
                else ...[
                  _ComparisonSelector(
                    label: 'First subscription',
                    items: items,
                    selected: first,
                    onChanged: (id) => setState(() => _firstId = id),
                  ),
                  const SizedBox(height: 20),
                  _ComparisonSelector(
                    label: 'Second subscription',
                    items: items,
                    selected: second,
                    onChanged: (id) => setState(() => _secondId = id),
                  ),
                  const SizedBox(height: 24),
                  if (first != null && second != null)
                    if (first.id == second.id)
                      const Text('Choose two different subscriptions.')
                    else
                      LayoutBuilder(
                        builder: (context, constraints) {
                          final cards = [
                            _ComparisonCard(subscription: first),
                            _ComparisonCard(subscription: second),
                          ];
                          if (constraints.maxWidth < 600) {
                            return Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                cards[0],
                                const SizedBox(height: 12),
                                cards[1],
                              ],
                            );
                          }
                          return Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(child: cards[0]),
                              const SizedBox(width: 16),
                              Expanded(child: cards[1]),
                            ],
                          );
                        },
                      ),
                ],
              ],
            ),
          ),
        );
      },
      error: (error, stackTrace) => Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('Subscriptions could not be loaded.'),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () => ref.invalidate(subscriptionsProvider),
              child: const Text('Try again'),
            ),
          ],
        ),
      ),
      loading: () => const Center(child: CircularProgressIndicator()),
    );
  }

  SubscriptionRow? _find(List<SubscriptionRow> items, int? id) {
    for (final item in items) {
      if (item.id == id) return item;
    }
    return null;
  }
}

class _ComparisonSelector extends StatelessWidget {
  const _ComparisonSelector({
    required this.label,
    required this.items,
    required this.selected,
    required this.onChanged,
  });

  final String label;
  final List<SubscriptionRow> items;
  final SubscriptionRow? selected;
  final ValueChanged<int?> onChanged;

  @override
  Widget build(BuildContext context) {
    return DropdownButtonFormField<int>(
      key: ValueKey('$label-${selected?.id}'),
      initialValue: selected?.id,
      isExpanded: true,
      decoration: InputDecoration(labelText: label),
      hint: const Text('Select a subscription'),
      items: items
          .map(
            (item) => DropdownMenuItem(
              value: item.id,
              child: Text(item.name, overflow: TextOverflow.ellipsis),
            ),
          )
          .toList(),
      onChanged: onChanged,
    );
  }
}

class _ComparisonCard extends StatelessWidget {
  const _ComparisonCard({required this.subscription});

  final SubscriptionRow subscription;

  @override
  Widget build(BuildContext context) {
    final billingUnit = BillingUnit.values.firstWhere(
      (unit) => unit.name == subscription.billingUnit,
    );
    final date = DateFormat.yMMMd().format(
      parseDateKey(subscription.nextPaymentDate),
    );
    final frequency = subscription.interval == 1
        ? 'Every ${billingUnit.name.substring(0, billingUnit.name.length - 1)}'
        : 'Every ${subscription.interval} ${billingUnit.name}';

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              subscription.name,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 16),
            _Detail(
              label: 'Amount',
              value:
                  '${subscription.currencyCode} ${subscription.amount}'
                  '${subscription.amountVaries ? ' (varies)' : ''}',
            ),
            _Detail(label: 'Billing', value: frequency),
            _Detail(label: 'Next payment', value: date),
            _Detail(label: 'Status', value: subscription.status),
            _Detail(
              label: 'Provider',
              value: subscription.providerName ?? 'Not specified',
            ),
            _Detail(
              label: 'Category',
              value: subscription.category ?? 'Not specified',
            ),
          ],
        ),
      ),
    );
  }
}

class _Detail extends StatelessWidget {
  const _Detail({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: Theme.of(context).textTheme.labelMedium),
          const SizedBox(height: 2),
          Text(value, style: Theme.of(context).textTheme.bodyLarge),
        ],
      ),
    );
  }
}
