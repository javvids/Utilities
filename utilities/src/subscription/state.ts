import type Database from '@tauri-apps/plugin-sql'

export type Subscription = {
  id: number
  name: string
  provider_name: string | null
  username: string | null
  amount: string
  currency_code: string
  category: string | null
  subcategory_id: number | null
  billing_unit: string
  interval: number
  next_payment_date: string
  trial_end_date: string | null
  amount_varies: number
  payment_method_description: string | null
  notes: string | null
  status: string
  created_at: string
}

export type Category = {
  id: number
  name: string
}

export type Subcategory = {
  id: number
  category_id: number
  name: string
}

export type Route =
  | 'home'
  | 'subscriptions'
  | 'all'
  | 'compare'
  | 'reports'
  | 'categories'
  | 'profile'
  | 'import'

class SubscriptionState {
  app = document.querySelector<HTMLDivElement>('#app')!
  db!: Database
  subscriptions: Subscription[] = []
  categories: Category[] = []
  subcategories: Subcategory[] = []
  defaultCurrency: string | null = null
  route: Route = 'home'
  page = 0
  pageSize = 10
  searchQuery = ''
  navigate!: (route: Route) => void
  render!: () => void
}

export const state = new SubscriptionState()

export async function loadData() {
  state.subscriptions = await state.db.select<Subscription[]>(
    'SELECT * FROM subscription_tracker_subscriptions ORDER BY next_payment_date ASC',
  )
  state.categories = await state.db.select<Category[]>(
    'SELECT id, name FROM subscription_tracker_categories ORDER BY name ASC',
  )
  state.subcategories = await state.db.select<Subcategory[]>(
    'SELECT id, category_id, name FROM subscription_tracker_subcategories ORDER BY name ASC',
  )
  const settings = await state.db.select<{ default_currency_code: string }[]>(
    'SELECT default_currency_code FROM subscription_tracker_settings WHERE id = 1',
  )
  state.defaultCurrency = settings[0]?.default_currency_code ?? null
}
