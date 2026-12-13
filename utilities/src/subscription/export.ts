import { save } from '@tauri-apps/plugin-dialog'
import { writeTextFile } from '@tauri-apps/plugin-fs'
import { csvCell } from './helpers'
import { state } from './state'
import type { Subscription } from './state'

export async function exportCsv() {
  const { subscriptions } = state
  if (!subscriptions.length) {
    alert('There are no subscriptions to export.')
    return
  }
  const headers = [
    'name', 'provider_name', 'username', 'amount', 'currency_code', 'category', 'subcategory',
    'billing_unit', 'interval', 'next_payment_date', 'trial_end_date',
    'amount_varies', 'payment_method_description', 'notes', 'status',
  ]
  const csv = [
    headers.join(','),
    ...subscriptions.map((subscription) =>
      headers.map((header) => csvCell(header === 'subcategory'
        ? state.subcategories.find((item) => item.id === subscription.subcategory_id)?.name ?? ''
        : subscription[header as keyof Subscription])).join(','),
    ),
  ].join('\n')
  try {
    const path = await save({
      defaultPath: 'subscriptions.csv',
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    })
    if (!path) return
    await writeTextFile(path, csv)
    alert(`Exported ${subscriptions.length} subscriptions.`)
  } catch (error) {
    alert(`Could not export subscriptions: ${String(error)}`)
  }
}

