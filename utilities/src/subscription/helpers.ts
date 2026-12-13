import { state, type Route, type Subscription } from './state'
import { globalUsername } from '../global-profile'
import subscriptionIcon from './icon.svg'

export function escapeHtml(value: unknown) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

export function formatAmount(subscription: Subscription) {
  const amount = Number(subscription.amount)
  const formatted = Number.isFinite(amount)
    ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(amount)
    : subscription.amount
  return `${subscription.currency_code} ${formatted}`
}

export function shell(content: string, title = 'Utilities') {
  const nav = state.route === 'home'
    ? ''
    : `
      <aside class="sidebar">
        <div class="brand">
          <img class="brand-mark" src="${subscriptionIcon}" alt="">
          <span>
            <strong>Subscription Tracker</strong>
            <small>${escapeHtml(globalUsername ?? 'Local profile')}</small>
          </span>
        </div>
        <nav aria-label="Subscription tools">
          ${navItem('subscriptions', 'Dashboard', 'grid')}
          ${navItem('all', 'All subscriptions', 'list')}
          ${navItem('compare', 'Compare', 'compare')}
          ${navItem('reports', 'Reports', 'chart')}
          ${navItem('categories', 'Categories', 'folder')}
          ${navItem('profile', 'Profile', 'person')}
          ${navItem('import', 'Import CSV', 'upload')}
        </nav>
      </aside>`

  state.app.innerHTML = `
    <main class="app-shell ${nav ? 'with-sidebar' : ''}">
      ${nav}
      <section class="workspace" aria-label="${escapeHtml(title)}">
        <header class="utility-topbar">
          <button class="back-button" type="button" data-route="home" aria-label="Back to utilities dashboard">
            <span aria-hidden="true">‹</span> Dashboard
          </button>
          <div class="utility-title">
            <img src="${subscriptionIcon}" alt="">
            <span>Subscription Tracker</span>
          </div>
        </header>
        ${content}
      </section>
    </main>`
  bindNavigation()
}

function navItem(target: Route, label: string, icon: string) {
  return `
    <button class="nav-item ${state.route === target ? 'active' : ''}" type="button" data-route="${target}">
      <span class="nav-icon">${iconSymbol(icon)}</span>
      <span>${label}</span>
    </button>`
}

function iconSymbol(icon: string) {
  const symbols: Record<string, string> = {
    grid: '▦',
    list: '≡',
    chart: '◔',
    compare: '⇄',
    folder: '◇',
    person: '○',
    upload: '↑',
  }
  return symbols[icon] ?? '•'
}

function bindNavigation() {
  document.querySelectorAll<HTMLElement>('[data-route]').forEach((element) => {
    element.addEventListener('click', () => state.navigate(element.dataset.route as Route))
  })
}

export function optional(value: string) {
  const trimmed = value.trim()
  return trimmed || null
}

export function billingUnitPlural(value: string) {
  switch (value.trim().toLowerCase()) {
    case 'day':
    case 'days':
      return 'days'
    case 'week':
    case 'weeks':
      return 'weeks'
    case 'month':
    case 'months':
      return 'months'
    case 'year':
    case 'years':
      return 'years'
    default:
      return 'months'
  }
}

export function currencyOptions(selected: string) {
  const currencies = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CHF', 'CNY', 'INR', 'AED', 'SAR', 'SGD', 'NZD']
  if (!currencies.includes(selected.toUpperCase())) currencies.unshift(selected.toUpperCase())
  return currencies.map((currency) =>
    `<option value="${escapeHtml(currency)}" ${currency === selected.toUpperCase() ? 'selected' : ''}>${escapeHtml(currency)}</option>`,
  ).join('')
}

export function dateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function csvCell(value: unknown) {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}
