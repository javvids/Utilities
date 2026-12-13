import type Database from '@tauri-apps/plugin-sql'

export type Subscription = {
  id: number
  name: string
  provider_name: string | null
  username: string | null
  amount: string
  currency_code: string
  category: string | null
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

export type Profile = {
  id: number
  display_name: string
  default_currency_code: string | null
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
  categories: string[] = []
  profile: Profile | null = null
  route: Route = 'home'
  page = 0
  pageSize = 10
  navigate!: (route: Route) => void
  render!: () => void
}

export const state = new SubscriptionState()

export async function loadData() {
  state.subscriptions = await state.db.select<Subscription[]>(
    'SELECT * FROM subscription_tracker_subscriptions ORDER BY next_payment_date ASC',
  )
  state.categories = (
    await state.db.select<{ name: string }[]>('SELECT name FROM subscription_tracker_categories ORDER BY name ASC')
  ).map((item) => item.name)
  state.profile =
    (
      await state.db.select<Profile[]>(
        'SELECT id, display_name, default_currency_code FROM subscription_tracker_local_profiles WHERE id = 1',
      )
    )[0] ?? null
}
