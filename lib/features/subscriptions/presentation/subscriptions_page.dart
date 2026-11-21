import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../data/app_database.dart';
import '../../../domain/billing_schedule.dart';
import '../../../domain/subscription_draft.dart';
import '../../../domain/upcoming_payments.dart';
import '../../../providers.dart';
import 'comparison_page.dart';
import 'import_subscriptions_page.dart';
import 'local_settings_pages.dart';
import 'subscription_editor_dialog.dart';

class SubscriptionsPage extends ConsumerStatefulWidget {
  const SubscriptionsPage({super.key});

  @override
  ConsumerState<SubscriptionsPage> createState() => _SubscriptionsPageState();
}

class _SubscriptionsPageState extends ConsumerState<SubscriptionsPage> {
  int _selectedPage = 0;

  @override
  Widget build(BuildContext context) {
    ref.watch(categoriesProvider);
    final displayName = ref.watch(profileProvider).asData?.value?.displayName;
    return Scaffold(
      appBar: AppBar(
        title: Text(
          [
            'Subscriptions',
            'Compare',
            'Categories',
            'Profile',
            'Import CSV',
          ][_selectedPage],
        ),
        actions: const [
          Padding(
            padding: EdgeInsets.only(right: 20),
            child: Tooltip(
              message: 'Your subscription data is stored on this device',
              child: Icon(Icons.phonelink_lock_outlined),
            ),
          ),
        ],
      ),
      drawer: Drawer(
        child: SafeArea(
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 24, 20, 20),
                child: Row(
                  children: [
                    CircleAvatar(
                      backgroundColor: Theme.of(context).colorScheme.primary,
                      foregroundColor: Colors.white,
                      child: const Icon(Icons.layers_outlined),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Subscription Tracker',
                            style: TextStyle(fontWeight: FontWeight.w700),
                          ),
                          if (displayName != null) Text(displayName),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              ListTile(
                leading: const Icon(Icons.dashboard_outlined),
                title: const Text('Subscriptions'),
                selected: _selectedPage == 0,
                onTap: () => _navigateTo(0),
              ),
              ListTile(
                leading: const Icon(Icons.compare_arrows),
                title: const Text('Compare'),
                selected: _selectedPage == 1,
                onTap: () => _navigateTo(1),
              ),
              ListTile(
                leading: const Icon(Icons.category_outlined),
                title: const Text('Categories'),
                selected: _selectedPage == 2,
                onTap: () => _navigateTo(2),
              ),
              ListTile(
                leading: const Icon(Icons.person_outline),
                title: const Text('Profile'),
                selected: _selectedPage == 3,
                onTap: () => _navigateTo(3),
              ),
              ListTile(
                leading: const Icon(Icons.upload_file_outlined),
                title: const Text('Import CSV'),
                selected: _selectedPage == 4,
                onTap: () => _navigateTo(4),
              ),
              const Spacer(),
              const Padding(
                padding: EdgeInsets.all(20),
                child: Text(
                  'Your data stays on this device. '
                  'Database encryption is not yet available.',
                ),
              ),
            ],
          ),
        ),
      ),
      body: switch (_selectedPage) {
        1 => const ComparisonPage(),
        2 => const CategoriesPage(),
        3 => const ProfilePage(),
        4 => ImportSubscriptionsPage(
          onImported: () => setState(() => _selectedPage = 0),
        ),
        _ =>
          ref
              .watch(subscriptionsProvider)
              .when(
                data: (items) => _SubscriptionList(
                  subscriptions: items,
                  onEdit: (item) => _openEditor(context, ref, existing: item),
                  onStatusChange: (item, status) =>
                      _setStatus(context, ref, item, status),
                  onDelete: (item) => _delete(context, ref, item),
                  onAdd: () => _openEditor(context, ref),
                  onCompare: () => setState(() => _selectedPage = 1),
                ),
                error: (error, stackTrace) => _LoadError(
                  onRetry: () => ref.invalidate(subscriptionsProvider),
                ),
                loading: () => const Center(child: CircularProgressIndicator()),
              ),
      },
      floatingActionButton: _selectedPage == 0
          ? FloatingActionButton.extended(
              onPressed: () => _openEditor(context, ref),
              icon: const Icon(Icons.add),
              label: const Text('Add subscription'),
            )
          : null,
    );
  }

  void _navigateTo(int page) {
    Navigator.of(context).pop();
    setState(() => _selectedPage = page);
  }

  Future<void> _openEditor(
    BuildContext context,
    WidgetRef ref, {
    SubscriptionRow? existing,
  }) async {
    List<Category> categories;
    try {
      categories = await ref.read(categoriesProvider.future);
    } catch (error, stackTrace) {
      debugPrint('Unable to load categories: $error\n$stackTrace');
      if (context.mounted) {
        _showError(context, 'Could not load categories. Please try again.');
      }
      return;
    }
    if (!context.mounted) return;
    final draft = await showDialog<SubscriptionDraft>(
      context: context,
      builder: (context) => SubscriptionEditorDialog(
        subscription: existing,
        categories: categories.map((category) => category.name).toList(),
      ),
    );
    if (draft == null || !context.mounted) {
      return;
    }

    try {
      await ref
          .read(subscriptionRepositoryProvider)
          .save(draft, id: existing?.id);
    } catch (error, stackTrace) {
      debugPrint('Unable to save subscription: $error\n$stackTrace');
      if (context.mounted) {
        _showError(context, 'Could not save subscription. Please try again.');
      }
    }
  }

  Future<void> _setStatus(
    BuildContext context,
    WidgetRef ref,
    SubscriptionRow subscription,
    SubscriptionStatus status,
  ) async {
    try {
      await ref
          .read(subscriptionRepositoryProvider)
          .setStatus(subscription.id, status);
    } catch (error, stackTrace) {
      debugPrint('Unable to update subscription status: $error\n$stackTrace');
      if (context.mounted) {
        _showError(context, 'Could not update subscription. Please try again.');
      }
    }
  }

  Future<void> _delete(
    BuildContext context,
    WidgetRef ref,
    SubscriptionRow subscription,
  ) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Remove subscription?'),
        content: Text('Remove "${subscription.name}" from this device?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Keep'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Remove'),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) {
      return;
    }

    try {
      await ref.read(subscriptionRepositoryProvider).delete(subscription.id);
    } catch (error, stackTrace) {
      debugPrint('Unable to remove subscription: $error\n$stackTrace');
      if (context.mounted) {
        _showError(context, 'Could not remove subscription. Please try again.');
      }
    }
  }

  void _showError(BuildContext context, String message) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }
}

class _SubscriptionList extends StatelessWidget {
  const _SubscriptionList({
    required this.subscriptions,
    required this.onEdit,
    required this.onStatusChange,
    required this.onDelete,
    required this.onAdd,
    required this.onCompare,
  });

  final List<SubscriptionRow> subscriptions;
  final ValueChanged<SubscriptionRow> onEdit;
  final void Function(SubscriptionRow, SubscriptionStatus) onStatusChange;
  final ValueChanged<SubscriptionRow> onDelete;
  final VoidCallback onAdd;
  final VoidCallback onCompare;

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final upcoming = upcomingPayments(subscriptions, today);
    final thirtyDaysAhead = DateTime(today.year, today.month, today.day + 30);
    final activeCount = subscriptions
        .where((item) => item.status == SubscriptionStatus.active.name)
        .length;
    final dueSoonCount = subscriptions.where((item) {
      if (item.status != SubscriptionStatus.active.name) {
        return false;
      }
      final date = parseDateKey(item.nextPaymentDate);
      return !date.isBefore(today) && !date.isAfter(thirtyDaysAhead);
    }).length;

    return LayoutBuilder(
      builder: (context, constraints) {
        final horizontalPadding = constraints.maxWidth > 900 ? 48.0 : 20.0;
        return Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 980),
            child: ListView(
              padding: EdgeInsets.fromLTRB(
                horizontalPadding,
                24,
                horizontalPadding,
                104,
              ),
              children: [
                Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [Color(0xFF0F172A), Color(0xFF115E59)],
                    ),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'YOUR SUBSCRIPTION DASHBOARD',
                        style: Theme.of(context).textTheme.labelSmall?.copyWith(
                          color: const Color(0xFF99F6E4),
                          fontWeight: FontWeight.bold,
                          letterSpacing: 1.1,
                        ),
                      ),
                      const SizedBox(height: 10),
                      Text(
                        'Your subscriptions, in one place.',
                        style: Theme.of(context).textTheme.headlineSmall
                            ?.copyWith(
                              color: Colors.white,
                              fontWeight: FontWeight.bold,
                            ),
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'Keep track of recurring expenses, right on your device.',
                        style: TextStyle(color: Color(0xFFCBD5E1)),
                      ),
                      const SizedBox(height: 16),
                      OutlinedButton.icon(
                        onPressed: onCompare,
                        style: OutlinedButton.styleFrom(
                          foregroundColor: Colors.white,
                          side: const BorderSide(color: Color(0xFF5EEAD4)),
                        ),
                        icon: const Icon(Icons.compare_arrows),
                        label: const Text('Compare subscriptions'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                Row(
                  children: [
                    Expanded(
                      child: _SummaryCard(
                        label: 'Active subscriptions',
                        value: '$activeCount',
                        icon: Icons.autorenew,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: _SummaryCard(
                        label: 'Due in next 30 days',
                        value: '$dueSoonCount',
                        icon: Icons.event_available_outlined,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 28),
                Text(
                  'Payments due in the next 5 days',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 4),
                const Text('Today through five days from today'),
                const SizedBox(height: 12),
                if (upcoming.isEmpty)
                  const Card(
                    child: Padding(
                      padding: EdgeInsets.all(20),
                      child: Text('No upcoming payments in this period.'),
                    ),
                  )
                else
                  ...upcoming.map(
                    (subscription) => Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: _SubscriptionCard(
                        subscription: subscription,
                        onEdit: () => onEdit(subscription),
                        onStatusChange: (status) =>
                            onStatusChange(subscription, status),
                        onDelete: () => onDelete(subscription),
                      ),
                    ),
                  ),
                const SizedBox(height: 28),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'All subscriptions',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                    ),
                    Text('${subscriptions.length} total'),
                  ],
                ),
                const SizedBox(height: 12),
                if (subscriptions.isEmpty)
                  _EmptyState(onAdd: onAdd)
                else
                  ...subscriptions.map(
                    (subscription) => Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: _SubscriptionCard(
                        subscription: subscription,
                        onEdit: () => onEdit(subscription),
                        onStatusChange: (status) =>
                            onStatusChange(subscription, status),
                        onDelete: () => onDelete(subscription),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _SummaryCard extends StatelessWidget {
  const _SummaryCard({
    required this.label,
    required this.value,
    required this.icon,
  });

  final String label;
  final String value;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: const Color(0xFFF0FDFA),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icon, color: Theme.of(context).colorScheme.primary),
            ),
            const SizedBox(height: 14),
            Text(
              value,
              style: Theme.of(context).textTheme.headlineMedium
                  ?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 4),
            Text(
              label,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.onAdd});

  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 40),
        child: Column(
          children: [
            Icon(
              Icons.receipt_long_outlined,
              size: 44,
              color: Theme.of(context).colorScheme.primary,
            ),
            const SizedBox(height: 16),
            Text(
              'No subscriptions yet',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 8),
            const Text(
              'Add your first subscription to see upcoming payments here.',
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 20),
            OutlinedButton.icon(
              onPressed: onAdd,
              icon: const Icon(Icons.add),
              label: const Text('Add a subscription'),
            ),
          ],
        ),
      ),
    );
  }
}

class _SubscriptionCard extends StatelessWidget {
  const _SubscriptionCard({
    required this.subscription,
    required this.onEdit,
    required this.onStatusChange,
    required this.onDelete,
  });

  final SubscriptionRow subscription;
  final VoidCallback onEdit;
  final ValueChanged<SubscriptionStatus> onStatusChange;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final formatter = DateFormat.yMMMd();
    final nextPayment = parseDateKey(subscription.nextPaymentDate);
    final status = _readStatus(subscription.status);
    final frequency = subscription.interval == 1
        ? 'Every ${_unitLabel(subscription.billingUnit, plural: false)}'
        : 'Every ${subscription.interval} ${_unitLabel(subscription.billingUnit, plural: true)}';
    final detailParts = <String>[
      if (subscription.providerName?.isNotEmpty ?? false)
        subscription.providerName!,
      if (subscription.username?.isNotEmpty ?? false)
        'Username: ${subscription.username}',
      if (subscription.category?.isNotEmpty ?? false) subscription.category!,
      frequency,
      'Next ${formatter.format(nextPayment)}',
    ];

    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
        leading: CircleAvatar(
          backgroundColor: const Color(0xFFCCFBF1),
          foregroundColor: Theme.of(context).colorScheme.primary,
          child: Text(
            subscription.name.characters.first.toUpperCase(),
            style: const TextStyle(fontWeight: FontWeight.w700),
            semanticsLabel: subscription.name,
          ),
        ),
        title: Text(
          subscription.name,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        subtitle: Padding(
          padding: const EdgeInsets.only(top: 4),
          child: Text(
            detailParts.join(' · '),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
          ),
        ),
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(
                  '${subscription.currencyCode} ${subscription.amount}',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                const SizedBox(height: 4),
                _StatusLabel(status: status),
              ],
            ),
            PopupMenuButton<String>(
              tooltip: 'Subscription actions',
              onSelected: (action) {
                switch (action) {
                  case 'edit':
                    onEdit();
                  case 'toggle':
                    onStatusChange(
                      status == SubscriptionStatus.active
                          ? SubscriptionStatus.paused
                          : SubscriptionStatus.active,
                    );
                  case 'cancel':
                    onStatusChange(SubscriptionStatus.cancelled);
                  case 'delete':
                    onDelete();
                }
              },
              itemBuilder: (context) => [
                const PopupMenuItem(value: 'edit', child: Text('Edit')),
                if (status != SubscriptionStatus.cancelled)
                  PopupMenuItem(
                    value: 'toggle',
                    child: Text(
                      status == SubscriptionStatus.active ? 'Pause' : 'Resume',
                    ),
                  )
                else
                  const PopupMenuItem(
                    value: 'toggle',
                    child: Text('Reactivate'),
                  ),
                if (status != SubscriptionStatus.cancelled)
                  const PopupMenuItem(value: 'cancel', child: Text('Cancel')),
                const PopupMenuItem(value: 'delete', child: Text('Remove')),
              ],
            ),
          ],
        ),
        onTap: onEdit,
      ),
    );
  }

  SubscriptionStatus _readStatus(String value) {
    for (final status in SubscriptionStatus.values) {
      if (status.name == value) {
        return status;
      }
    }
    throw FormatException('Unknown subscription status: $value');
  }

  String _unitLabel(String value, {required bool plural}) {
    for (final unit in BillingUnit.values) {
      if (unit.name == value) {
        return plural
            ? unit.name
            : unit.name.substring(0, unit.name.length - 1);
      }
    }
    throw FormatException('Unknown billing unit: $value');
  }
}

class _StatusLabel extends StatelessWidget {
  const _StatusLabel({required this.status});

  final SubscriptionStatus status;

  @override
  Widget build(BuildContext context) {
    final (label, foreground, background) = switch (status) {
      SubscriptionStatus.active => (
        'Active',
        const Color(0xFF0F766E),
        const Color(0xFFCCFBF1),
      ),
      SubscriptionStatus.paused => (
        'Paused',
        const Color(0xFFB45309),
        const Color(0xFFFEF3C7),
      ),
      SubscriptionStatus.cancelled => (
        'Cancelled',
        const Color(0xFF475569),
        const Color(0xFFF1F5F9),
      ),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelSmall
            ?.copyWith(color: foreground, fontWeight: FontWeight.w600),
      ),
    );
  }
}

class _LoadError extends StatelessWidget {
  const _LoadError({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.error_outline, size: 40),
            const SizedBox(height: 12),
            const Text('Subscriptions could not be loaded.'),
            const SizedBox(height: 12),
            FilledButton(onPressed: onRetry, child: const Text('Try again')),
          ],
        ),
      ),
    );
  }
}
