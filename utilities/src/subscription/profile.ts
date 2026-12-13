import { currencyOptions, escapeHtml, shell } from './helpers'
import { loadData, state } from './state'

export function renderProfile() {
  const { db, profile } = state
  shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">LOCAL SETTINGS</p>
        <h1>Profile</h1>
      </div>
    </header>
    <form class="profile-card" id="profile-form">
      <label>Display name
        <input name="display_name" maxlength="80" required value="${escapeHtml(profile?.display_name ?? '')}">
      </label>
      <label>Default currency
        <select name="default_currency">
          ${currencyOptions(profile?.default_currency_code ?? 'USD')}
        </select>
      </label>
      <button class="primary" type="submit">Save profile</button>
    </form>
  `)
  document.querySelector('#profile-form')?.addEventListener('submit', async (event) => {
    event.preventDefault()
    const form = event.currentTarget as HTMLFormElement
    const data = new FormData(form)
    const displayName = String(data.get('display_name') ?? '').trim()
    if (!displayName) {
      alert('Enter a display name.')
      return
    }
    await db.execute(
      `INSERT INTO subscription_tracker_local_profiles (id, display_name, default_currency_code)
       VALUES (1,$1,$2)
       ON CONFLICT(id) DO UPDATE SET
         display_name=excluded.display_name,
         default_currency_code=excluded.default_currency_code`,
      [displayName, String(data.get('default_currency') ?? 'USD')],
    )
    await loadData()
    alert('Profile saved.')
    state.render()
    document.querySelector<HTMLButtonElement>('#profile-form button[type="submit"]')?.focus()
  })
}

