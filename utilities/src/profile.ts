import { invoke } from '@tauri-apps/api/core'
import { globalUsername } from './global-profile'
import { currencyOptions, escapeHtml } from './subscription/helpers'

export function renderProfile(defaultCurrency: string | null, onSaved: () => Promise<void>) {
  const app = document.querySelector<HTMLDivElement>('#app')!
  app.innerHTML = `
    <main class="app-shell">
      <section class="workspace" aria-label="Profile">
        <header class="utility-topbar">
          <button class="back-button" type="button" id="profile-home">
            <span aria-hidden="true">‹</span> Dashboard
          </button>
          <div class="utility-title">Profile</div>
        </header>
        <header class="page-header">
          <div>
            <p class="eyebrow">GLOBAL SETTINGS</p>
            <h1>Profile</h1>
          </div>
        </header>
        <form class="profile-card" id="profile-form">
          <label>Username
            <input name="username" maxlength="80" required value="${escapeHtml(globalUsername ?? '')}">
          </label>
          <h2>Subscription Tracker</h2>
          <label>Default currency
            <select name="default_currency">
              ${currencyOptions(defaultCurrency ?? 'USD')}
            </select>
          </label>
          <button class="primary" type="submit">Save profile</button>
        </form>
      </section>
    </main>`

  document.querySelector('#profile-home')?.addEventListener('click', () => {
    window.location.hash = '/'
  })
  const form = document.querySelector<HTMLFormElement>('#profile-form')!
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const data = new FormData(form)
    const username = String(data.get('username') ?? '').trim()
    if (!username) {
      alert('Enter a username.')
      return
    }
    const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
    button.disabled = true
    try {
      await invoke('save_profile_settings', {
        username,
        defaultCurrency: String(data.get('default_currency')),
      })
    } catch (error) {
      alert(`Could not save profile: ${String(error)}`)
      button.disabled = false
      return
    }
    try {
      await onSaved()
      alert('Profile saved.')
      document.querySelector<HTMLButtonElement>('#profile-form button[type="submit"]')?.focus()
    } catch (error) {
      button.disabled = false
      alert(`Profile saved, but settings could not be reloaded: ${String(error)}`)
    }
  })
}
