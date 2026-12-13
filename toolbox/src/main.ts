import './style.css'
import Database from '@tauri-apps/plugin-sql'
import { open, save } from '@tauri-apps/plugin-dialog'
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs'

type Subscription = {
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

type Profile = {
  id: number
  display_name: string
  default_currency_code: string | null
}

type Route =
  | 'home'
  | 'subscriptions'
  | 'all'
  | 'compare'
  | 'reports'
  | 'categories'
  | 'profile'
  | 'import'

const app = document.querySelector<HTMLDivElement>('#app')!
let db: Database
let subscriptions: Subscription[] = []
let categories: string[] = []
let profile: Profile | null = null
let route: Route = getRoute()
let page = 0
const pageSize = 10

function getRoute(): Route {
  const hash = window.location.hash.replace('#/', '')
  return ['subscriptions', 'all', 'compare', 'reports', 'categories', 'profile', 'import'].includes(hash)
    ? (hash as Route)
    : 'home'
}

async function initialize() {
  try {
    db = await Database.load('sqlite:subscription_toolbox.db')
  } catch (error) {
    app.innerHTML = `
      <main class="error-page">
        <h1>Could not open local database</h1>
        <p>${escapeHtml(String(error))}</p>
      </main>`
    return
  }
  await loadData()
  window.addEventListener('hashchange', () => {
    route = getRoute()
    page = 0
    render()
  })
  render()
}

async function loadData() {
  subscriptions = await db.select<Subscription[]>(
    'SELECT * FROM subscriptions ORDER BY next_payment_date ASC',
  )
  categories = (
    await db.select<{ name: string }[]>('SELECT name FROM categories ORDER BY name ASC')
  ).map((item) => item.name)
  profile =
    (
      await db.select<Profile[]>(
        'SELECT id, display_name, default_currency_code FROM local_profiles WHERE id = 1',
      )
    )[0] ?? null
}

function navigate(next: Route) {
  window.location.hash = next === 'home' ? '/' : `/${next}`
}

function escapeHtml(value: unknown) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function formatAmount(subscription: Subscription) {
  const amount = Number(subscription.amount)
  const formatted = Number.isFinite(amount)
    ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(amount)
    : subscription.amount
  return `${subscription.currency_code} ${formatted}`
}

function shell(content: string, title = 'Subscription Toolbox') {
  const nav = route === 'home'
    ? ''
    : `
      <aside class="sidebar">
        <button class="brand" type="button" data-route="home" aria-label="Back to toolbox">
          <span class="brand-mark">ST</span>
          <span>
            <strong>Subscription Toolbox</strong>
            <small>${escapeHtml(profile?.display_name ?? 'Local profile')}</small>
          </span>
        </button>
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

  app.innerHTML = `
    <main class="app-shell ${nav ? 'with-sidebar' : ''}">
      ${nav}
      <section class="workspace" aria-label="${escapeHtml(title)}">
        ${content}
      </section>
    </main>`
  bindNavigation()
}

function navItem(target: Route, label: string, icon: string) {
  return `
    <button class="nav-item ${route === target ? 'active' : ''}" type="button" data-route="${target}">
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
    element.addEventListener('click', () => navigate(element.dataset.route as Route))
  })
}

function render() {
  switch (route) {
    case 'subscriptions':
      renderDashboard()
      break
    case 'all':
      renderAll()
      break
    case 'compare':
      renderCompare()
      break
    case 'reports':
      renderReports()
      break
    case 'categories':
      renderCategories()
      break
    case 'profile':
      renderProfile()
      break
    case 'import':
      renderImport()
      break
    default:
      renderHome()
  }
}

function renderHome() {
  shell(`
    <header class="toolbox-header">
      <div>
        <p class="eyebrow">YOUR TOOLBOX</p>
        <h1>Good ${timeGreeting()}</h1>
        <p>Choose a tool to get started.</p>
      </div>
      <button class="icon-button" type="button" title="Profile" data-route="profile">○</button>
    </header>
    <section class="tool-grid" aria-label="Available tools">
      <button class="tool-card" type="button" data-route="subscriptions">
        <span class="tool-icon">ST</span>
        <span class="tool-copy">
          <strong>Subscription Tracker</strong>
          <small>${subscriptions.length} saved ${subscriptions.length === 1 ? 'subscription' : 'subscriptions'}</small>
        </span>
        <span class="tool-arrow">›</span>
      </button>
      <article class="tool-card coming-soon" aria-label="More tools coming soon">
        <span class="tool-icon muted">+</span>
        <span class="tool-copy">
          <strong>More tools</strong>
          <small>Coming soon</small>
        </span>
      </article>
    </section>
  `)
}

function timeGreeting() {
  const hour = new Date().getHours()
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
}

function renderDashboard() {
  const active = subscriptions.filter((item) => item.status === 'active')
  const today = new Date()
  const todayKey = dateKey(today)
  const soon = active.filter((item) => item.next_payment_date >= todayKey).sort(
    (a, b) => a.next_payment_date.localeCompare(b.next_payment_date),
  )
  shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">OVERVIEW</p>
        <h1>Subscriptions</h1>
      </div>
      <button class="primary" type="button" id="add-subscription">+ Add subscription</button>
    </header>
    <section class="summary-grid">
      <article class="summary-card">
        <span>Active subscriptions</span>
        <strong>${active.length}</strong>
      </article>
      <article class="summary-card">
        <span>Saved subscriptions</span>
        <strong>${subscriptions.length}</strong>
      </article>
    </section>
    <section>
      <div class="section-heading">
        <h2>Upcoming payments</h2>
        <button class="text-button" type="button" data-route="all">View all</button>
      </div>
      ${soon.length
        ? `<div class="subscription-list">${soon.slice(0, 5).map(subscriptionCard).join('')}</div>`
        : '<div class="empty-state">No upcoming payments found.</div>'}
    </section>
  `)
  document.querySelector('#add-subscription')?.addEventListener('click', () => openEditor())
  bindSubscriptionActions()
}

function subscriptionCard(subscription: Subscription) {
  return `
    <article class="subscription-card">
      <div class="subscription-avatar">${escapeHtml(subscription.name.charAt(0).toUpperCase())}</div>
      <div class="subscription-details">
        <strong>${escapeHtml(subscription.name)}</strong>
        <small>${escapeHtml(subscription.category ?? 'Uncategorized')} · ${escapeHtml(subscription.next_payment_date)}</small>
      </div>
      <div class="subscription-value">
        <strong>${escapeHtml(formatAmount(subscription))}</strong>
        <small>${escapeHtml(subscription.status)}</small>
      </div>
      <button class="icon-button" type="button" data-edit="${subscription.id}" title="Edit ${escapeHtml(subscription.name)}">•••</button>
    </article>`
}

function bindSubscriptionActions() {
  document.querySelectorAll<HTMLElement>('[data-edit]').forEach((button) => {
    button.addEventListener('click', () =>
      openEditor(subscriptions.find((item) => item.id === Number(button.dataset.edit))),
    )
  })
}

function renderAll() {
  const end = (page + 1) * pageSize
  const pageItems = subscriptions.slice(page * pageSize, end)
  shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">SUBSCRIPTION LIBRARY</p>
        <h1>All subscriptions</h1>
      </div>
      <div class="header-actions">
        <button class="secondary" type="button" id="export-csv">Export CSV</button>
        <button class="primary" type="button" id="add-subscription">+ Add subscription</button>
      </div>
    </header>
    ${pageItems.length
      ? `<div class="subscription-list">${pageItems.map(subscriptionCard).join('')}</div>`
      : '<div class="empty-state">No subscriptions yet.</div>'}
    ${subscriptions.length
      ? `<div class="pagination">
          <button type="button" id="previous-page" ${page === 0 ? 'disabled' : ''}>Previous</button>
          <span>Page ${page + 1} of ${Math.ceil(subscriptions.length / pageSize)}</span>
          <button type="button" id="next-page" ${end >= subscriptions.length ? 'disabled' : ''}>Next</button>
        </div>`
      : ''}
  `)
  document.querySelector('#add-subscription')?.addEventListener('click', () => openEditor())
  document.querySelector('#export-csv')?.addEventListener('click', exportCsv)
  document.querySelector('#previous-page')?.addEventListener('click', () => {
    page = Math.max(0, page - 1)
    renderAll()
  })
  document.querySelector('#next-page')?.addEventListener('click', () => {
    page += 1
    renderAll()
  })
  bindSubscriptionActions()
}

async function openEditor(existing?: Subscription) {
  const categoryOptions = ['', ...categories]
  const modal = document.createElement('div')
  modal.className = 'modal-backdrop'
  modal.innerHTML = `
    <section class="modal" role="dialog" aria-modal="true" aria-labelledby="editor-title">
      <header>
        <h2 id="editor-title">${existing ? 'Edit subscription' : 'Add subscription'}</h2>
        <button class="icon-button" type="button" id="close-editor" aria-label="Close">×</button>
      </header>
      <form id="subscription-form">
        <label>Name<input name="name" required maxlength="120" value="${escapeHtml(existing?.name ?? '')}"></label>
        <div class="form-grid">
          <label>Provider<input name="provider_name" value="${escapeHtml(existing?.provider_name ?? '')}"></label>
          <label>Username<input name="username" value="${escapeHtml(existing?.username ?? '')}"></label>
        </div>
        <div class="form-grid">
          <label>Amount<input name="amount" inputmode="decimal" required value="${escapeHtml(existing?.amount ?? '')}"></label>
          <label>Currency
            <select name="currency_code">
              ${currencyOptions(existing?.currency_code ?? profile?.default_currency_code ?? 'USD')}
            </select>
          </label>
        </div>
        <div class="form-grid">
          <label>Category
            <select name="category">
              ${categoryOptions.map((name) =>
                `<option value="${escapeHtml(name)}" ${existing?.category === name ? 'selected' : ''}>${name ? escapeHtml(name) : 'No category'}</option>`,
              ).join('')}
            </select>
          </label>
          <label>Status
            <select name="status">
              ${['active', 'paused', 'cancelled'].map((status) =>
                `<option value="${status}" ${existing?.status === status ? 'selected' : ''}>${status}</option>`,
              ).join('')}
            </select>
          </label>
        </div>
        <div class="form-grid">
          <label>Billing unit
            <select name="billing_unit">
              ${['days', 'weeks', 'months', 'years'].map((unit) =>
                `<option value="${unit}" ${existing?.billing_unit === unit ? 'selected' : ''}>${unit}</option>`,
              ).join('')}
            </select>
          </label>
          <label>Interval<input name="interval" type="number" min="1" value="${existing?.interval ?? 1}"></label>
        </div>
        <label>Next payment date<input name="next_payment_date" type="date" required value="${escapeHtml(existing?.next_payment_date ?? dateKey(new Date()))}"></label>
        <label>Payment method<input name="payment_method_description" value="${escapeHtml(existing?.payment_method_description ?? '')}"></label>
        <label>Notes<textarea name="notes" rows="3">${escapeHtml(existing?.notes ?? '')}</textarea></label>
        <footer>
          ${existing ? '<button class="danger" type="button" id="delete-subscription">Delete</button>' : ''}
          <span></span>
          <button class="secondary" type="button" id="cancel-editor">Cancel</button>
          <button class="primary" type="submit">Save</button>
        </footer>
      </form>
    </section>`
  app.append(modal)

  document.querySelector('#close-editor')?.addEventListener('click', () => modal.remove())
  document.querySelector('#cancel-editor')?.addEventListener('click', () => modal.remove())
  document.querySelector('#delete-subscription')?.addEventListener('click', async () => {
    if (existing && confirm(`Delete "${existing.name}"?`)) {
      await db.execute('DELETE FROM subscriptions WHERE id = $1', [existing.id])
      modal.remove()
      await loadData()
      render()
    }
  })
  const form = document.querySelector<HTMLFormElement>('#subscription-form')!
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const data = new FormData(form)
    const name = String(data.get('name') ?? '').trim()
    const amount = String(data.get('amount') ?? '').trim()
    if (!name || !Number.isFinite(Number(amount)) || Number(amount) < 0) {
      alert('Enter a valid name and non-negative amount.')
      return
    }
    const values = [
      name,
      optional(String(data.get('provider_name') ?? '')),
      optional(String(data.get('username') ?? '')),
      amount,
      String(data.get('currency_code') ?? 'USD'),
      optional(String(data.get('category') ?? '')),
      String(data.get('billing_unit') ?? 'months'),
      Math.max(1, Number(data.get('interval') ?? 1)),
      String(data.get('next_payment_date') ?? dateKey(new Date())),
      optional(String(data.get('payment_method_description') ?? '')),
      optional(String(data.get('notes') ?? '')),
      String(data.get('status') ?? 'active'),
    ]
    if (existing) {
      await db.execute(
        `UPDATE subscriptions SET
          name=$1, provider_name=$2, username=$3, amount=$4, currency_code=$5,
          category=$6, billing_unit=$7, interval=$8, next_payment_date=$9,
          payment_method_description=$10, notes=$11, status=$12
         WHERE id=$13`,
        [...values, existing.id],
      )
    } else {
      await db.execute(
        `INSERT INTO subscriptions (
          name, provider_name, username, amount, currency_code, category,
          billing_unit, interval, next_payment_date, payment_method_description,
          notes, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        values,
      )
    }
    modal.remove()
    await loadData()
    render()
  })
}

function optional(value: string) {
  const trimmed = value.trim()
  return trimmed || null
}

function billingUnitPlural(value: string) {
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

function currencyOptions(selected: string) {
  const currencies = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CHF', 'CNY', 'INR', 'AED', 'SAR', 'SGD', 'NZD']
  if (!currencies.includes(selected.toUpperCase())) currencies.unshift(selected.toUpperCase())
  return currencies.map((currency) =>
    `<option value="${currency}" ${currency === selected.toUpperCase() ? 'selected' : ''}>${currency}</option>`,
  ).join('')
}

function dateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function renderCompare() {
  if (subscriptions.length < 2) {
    shell(`
      <header class="page-header">
        <div>
          <p class="eyebrow">COMPARISON</p>
          <h1>Compare subscriptions</h1>
        </div>
      </header>
      <div class="empty-state">Add at least two subscriptions to compare them.</div>
    `)
    return
  }

  let firstId = Number(document.querySelector<HTMLSelectElement>('#compare-first')?.value ?? subscriptions[0].id)
  let secondId = Number(document.querySelector<HTMLSelectElement>('#compare-second')?.value ?? subscriptions[1].id)
  if (firstId === secondId) {
    secondId = subscriptions.find((item) => item.id !== firstId)?.id ?? secondId
  }
  const first = subscriptions.find((item) => item.id === firstId) ?? subscriptions[0]
  const second = subscriptions.find((item) => item.id === secondId) ?? subscriptions[1]

  shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">COMPARISON</p>
        <h1>Compare subscriptions</h1>
      </div>
    </header>
    <section class="filter-row">
      <label>First subscription
        <select id="compare-first">
          ${subscriptions.map((item) =>
            `<option value="${item.id}" ${item.id === first.id ? 'selected' : ''}>${escapeHtml(item.name)}</option>`,
          ).join('')}
        </select>
      </label>
      <label>Second subscription
        <select id="compare-second">
          ${subscriptions.map((item) =>
            `<option value="${item.id}" ${item.id === second.id ? 'selected' : ''}>${escapeHtml(item.name)}</option>`,
          ).join('')}
        </select>
      </label>
    </section>
    <section class="report-grid">
      ${[first, second].map((item) => `
        <article class="report-card">
          <h2>${escapeHtml(item.name)}</h2>
          <strong class="report-total">${escapeHtml(formatAmount(item))}</strong>
          <p>${escapeHtml(item.category || 'Uncategorized')} · ${escapeHtml(item.status)}</p>
          <p>Every ${item.interval} ${escapeHtml(item.billing_unit)}</p>
          <p>Next payment: ${escapeHtml(item.next_payment_date)}</p>
        </article>
      `).join('')}
    </section>
    <p class="report-note">Amounts are shown as entered without currency conversion.</p>
  `)
  document.querySelector('#compare-first')?.addEventListener('change', () => renderCompare())
  document.querySelector('#compare-second')?.addEventListener('change', () => renderCompare())
}

function renderReports() {
  const active = subscriptions.filter((item) => item.status !== 'cancelled')
  const currencyValues = [...new Set(active.map((item) => item.currency_code.toUpperCase()))]
  if (profile?.default_currency_code) currencyValues.unshift(profile.default_currency_code.toUpperCase())
  const currencies = [...new Set(currencyValues)].sort()
  const selectedCurrency = (document.querySelector<HTMLSelectElement>('#report-currency')?.value)
    ?? profile?.default_currency_code?.toUpperCase()
    ?? currencies[0]
    ?? 'USD'
  const currencyItems = active.filter((item) => item.currency_code.toUpperCase() === selectedCurrency)
  const selectedCategory = document.querySelector<HTMLSelectElement>('#report-category')?.value
    ?? 'All categories'
  const categoryNames = [
    'All categories',
    ...new Set(currencyItems.map((item) => item.category?.trim() || 'Uncategorized')),
  ]
  if (!categoryNames.includes(selectedCategory)) {
    categoryNames.push(selectedCategory)
  }
  const items = selectedCategory === 'All categories'
    ? currencyItems
    : currencyItems.filter((item) => (item.category?.trim() || 'Uncategorized') === selectedCategory)

  const totals = new Map<string, number>()
  let monthlyTotal = 0
  for (const item of items) {
    const amount = Number(item.amount)
    if (!Number.isFinite(amount) || amount < 0) continue
    const category = item.category?.trim() || 'Uncategorized'
    totals.set(category, (totals.get(category) ?? 0) + amount)
    const interval = Math.max(1, item.interval)
    monthlyTotal += item.billing_unit === 'days'
      ? amount * 30 / interval
      : item.billing_unit === 'weeks'
        ? amount * 52 / 12 / interval
        : item.billing_unit === 'years'
          ? amount / 12 / interval
          : amount / interval
  }

  const total = [...totals.values()].reduce((sum, value) => sum + value, 0)
  const palette = ['#0f766e', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#10b981']
  let start = 0
  const segments = [...totals.entries()].map(([, value], index) => {
    const degrees = total > 0 ? value / total * 360 : 0
    const segment = `${palette[index % palette.length]} ${start}deg ${start + degrees}deg`
    start += degrees
    return segment
  })

  shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">EXPENSE ANALYSIS</p>
        <h1>Reports</h1>
      </div>
    </header>
    <section class="filter-row">
      <label>Currency
        <select id="report-currency">
          ${currencies.map((currency) =>
            `<option value="${currency}" ${currency === selectedCurrency ? 'selected' : ''}>${currency}</option>`,
          ).join('')}
        </select>
      </label>
      <label>Category
        <select id="report-category">
          ${categoryNames.map((category) =>
            `<option value="${escapeHtml(category)}" ${category === selectedCategory ? 'selected' : ''}>${escapeHtml(category)}</option>`,
          ).join('')}
        </select>
      </label>
    </section>
    <p class="report-note">Totals use stored currencies without exchange-rate conversion.</p>
    <section class="report-grid">
      <article class="report-card">
        <h2>By category</h2>
        ${total > 0
          ? `<div class="pie-layout">
              <div class="pie-chart" style="background: conic-gradient(${segments.join(',')})"></div>
              <div class="legend">
                ${[...totals.entries()].map(([category, value], index) =>
                  `<div><span class="legend-dot" style="background:${palette[index % palette.length]}"></span><strong>${escapeHtml(category)}</strong><span>${selectedCurrency} ${value.toFixed(2)}</span></div>`,
                ).join('')}
              </div>
            </div>`
          : '<div class="empty-state">No matching subscriptions.</div>'}
      </article>
      <article class="report-card">
        <h2>Monthly estimate</h2>
        <strong class="report-total">${selectedCurrency} ${monthlyTotal.toFixed(2)}</strong>
        <p>Estimated across the selected filters.</p>
      </article>
    </section>
  `)
  document.querySelector('#report-currency')?.addEventListener('change', () => render())
  document.querySelector('#report-category')?.addEventListener('change', () => render())
}

function renderCategories() {
  shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">ORGANIZATION</p>
        <h1>Categories</h1>
      </div>
      <button class="primary" type="button" id="add-category">+ Add category</button>
    </header>
    <section class="category-grid">
      ${categories.map((category) => {
        const count = subscriptions.filter((item) =>
          (item.category?.trim() || 'Uncategorized') === category,
        ).length
        return `
          <article class="category-card">
            <span class="category-icon">◇</span>
            <div><strong>${escapeHtml(category)}</strong><small>${count} subscriptions</small></div>
          </article>`
      }).join('')}
    </section>
  `)
  document.querySelector('#add-category')?.addEventListener('click', addCategory)
}

async function addCategory() {
  const name = prompt('Category name')
  if (!name?.trim()) return
  if (name.trim().length > 80) {
    alert('Category names must be 80 characters or fewer.')
    return
  }
  try {
    await db.execute(
      'INSERT INTO categories (name) VALUES ($1)',
      [name.trim()],
    )
    await loadData()
    render()
  } catch (error) {
    alert(`Could not add category: ${String(error)}`)
  }
}

function renderProfile() {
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
      `INSERT INTO local_profiles (id, display_name, default_currency_code)
       VALUES (1,$1,$2)
       ON CONFLICT(id) DO UPDATE SET
         display_name=excluded.display_name,
         default_currency_code=excluded.default_currency_code`,
      [displayName, String(data.get('default_currency') ?? 'USD')],
    )
    await loadData()
    alert('Profile saved.')
    render()
  })
}

let importPreview: Record<string, string>[] = []
let importErrors: string[] = []

function renderImport() {
  shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">DATA TRANSFER</p>
        <h1>Import CSV</h1>
      </div>
    </header>
    <section class="import-grid">
      <article class="import-panel">
        <h2>Choose a CSV file</h2>
        <p>Import subscriptions exported from the Flutter app or another compatible CSV file.</p>
        <div class="import-actions">
          <button class="primary" type="button" id="pick-csv">Choose file</button>
          <button class="secondary" type="button" id="preview-paste">Preview pasted CSV</button>
        </div>
        <textarea id="csv-input" rows="12" placeholder="Paste CSV content here"></textarea>
      </article>
      <article class="import-panel">
        <h2>Preview</h2>
        ${importPreview.length
          ? `<p>${importPreview.length} valid rows ready to import.</p>
             <div class="preview-list">${importPreview.slice(0, 20).map((row) =>
               `<div><strong>${escapeHtml(row.name)}</strong><span>${escapeHtml(row.currency_code)} ${escapeHtml(row.amount)}</span></div>`,
             ).join('')}</div>
             <button class="primary" type="button" id="confirm-import">Import ${importPreview.length} subscriptions</button>`
          : '<p>No CSV preview yet.</p>'}
        ${importErrors.length
          ? `<div class="import-errors">${importErrors.map((error) => `<p>${escapeHtml(error)}</p>`).join('')}</div>`
          : ''}
      </article>
    </section>
  `)
  document.querySelector('#pick-csv')?.addEventListener('click', pickCsv)
  document.querySelector('#preview-paste')?.addEventListener('click', previewPastedCsv)
  document.querySelector('#confirm-import')?.addEventListener('click', confirmImport)
}

async function pickCsv() {
  try {
    const path = await open({
      multiple: false,
      directory: false,
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    })
    if (!path) return
    const text = await readTextFile(path as string)
    const textarea = document.querySelector<HTMLTextAreaElement>('#csv-input')
    if (textarea) textarea.value = text
    previewCsv(text)
  } catch (error) {
    importErrors = [`Could not read CSV: ${String(error)}`]
    renderImport()
  }
}

function previewPastedCsv() {
  const text = document.querySelector<HTMLTextAreaElement>('#csv-input')?.value ?? ''
  previewCsv(text)
}

function previewCsv(text: string) {
  const result = parseCsv(text)
  importPreview = result.rows
  importErrors = result.errors
  renderImport()
}

function parseCsv(text: string) {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''))
  if (!rows.length) return { rows: [] as Record<string, string>[] , errors: ['CSV content is empty.'] }
  const aliases: Record<string, string> = {
    name: 'name',
    subscription_name: 'name',
    provider_name: 'provider_name',
    provider: 'provider_name',
    username: 'username',
    amount: 'amount',
    currency: 'currency_code',
    currency_code: 'currency_code',
    category: 'category',
    billing_unit: 'billing_unit',
    unit: 'billing_unit',
    interval: 'interval',
    repeat_every: 'interval',
    next_payment_date: 'next_payment_date',
    next_payment: 'next_payment_date',
    trial_end_date: 'trial_end_date',
    trial_end: 'trial_end_date',
    amount_varies: 'amount_varies',
    payment_method_description: 'payment_method_description',
    notes: 'notes',
    status: 'status',
  }
  const headers = rows[0].map((header) => {
    const normalized = header.trim().toLowerCase().replace(/[\s-]+/g, '_')
    return aliases[normalized] ?? normalized
  })
  const required = ['name', 'amount', 'currency_code', 'billing_unit', 'next_payment_date']
  const missing = required.filter((name) => !headers.includes(name))
  if (missing.length) {
    return { rows: [] as Record<string, string>[], errors: [`Missing required column(s): ${missing.join(', ')}.`] }
  }
  const valid: Record<string, string>[] = []
  const errors: string[] = []
  for (let index = 1; index < rows.length; index++) {
    const row = rows[index]
    if (!row.some((cell) => cell.trim())) continue
    const record = Object.fromEntries(headers.map((header, column) => [header, (row[column] ?? '').trim()]))
    try {
      if (!record.name || record.name.length > 120) throw new Error('Subscription name must be 1 to 120 characters.')
      const amount = Number(record.amount)
      if (!Number.isFinite(amount) || amount < 0) throw new Error('Amount must be a non-negative number.')
      const currency = (record.currency_code || '').toUpperCase()
      if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Currency must be a 3-letter code.')
      if (!['days', 'weeks', 'months', 'years', 'day', 'week', 'month', 'year'].includes(record.billing_unit.toLowerCase())) {
        throw new Error('Billing unit must be days, weeks, months, or years.')
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(record.next_payment_date)) throw new Error('Next payment date must use YYYY-MM-DD.')
      const interval = record.interval ? Number(record.interval) : 1
      if (!Number.isInteger(interval) || interval < 1) throw new Error('Interval must be a positive integer.')
      valid.push({
        ...record,
        currency_code: currency,
        amount: amount.toString(),
        billing_unit: billingUnitPlural(record.billing_unit),
        interval: interval.toString(),
      })
    } catch (error) {
      errors.push(`Row ${index + 1}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return { rows: valid, errors }
}

function parseCsvRows(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"'
        index++
      } else {
        quoted = !quoted
      }
    } else if (character === ',' && !quoted) {
      row.push(field)
      field = ''
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && text[index + 1] === '\n') index++
      row.push(field)
      if (row.some((cell) => cell.trim())) rows.push(row)
      row = []
      field = ''
    } else {
      field += character
    }
  }
  row.push(field)
  if (row.some((cell) => cell.trim())) rows.push(row)
  return rows
}

async function confirmImport() {
  if (!importPreview.length) return
  try {
    await db.execute('BEGIN')
    for (const row of importPreview) {
      if (row.category?.trim()) {
        await db.execute(
          'INSERT OR IGNORE INTO categories (name) VALUES ($1)',
          [row.category.trim()],
        )
      }
      await db.execute(
        `INSERT INTO subscriptions (
          name, provider_name, username, amount, currency_code, category,
          billing_unit, interval, next_payment_date, trial_end_date,
          amount_varies, payment_method_description, notes, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          row.name,
          row.provider_name || null,
          row.username || null,
          row.amount,
          row.currency_code,
          row.category || null,
          row.billing_unit,
          Number(row.interval),
          row.next_payment_date,
          row.trial_end_date || null,
          /^(true|1|yes)$/i.test(row.amount_varies || '') ? 1 : 0,
          row.payment_method_description || null,
          row.notes || null,
          row.status || 'active',
        ],
      )
    }
    await db.execute('COMMIT')
    const imported = importPreview.length
    importPreview = []
    importErrors = []
    await loadData()
    alert(`Imported ${imported} subscriptions.`)
    navigate('all')
  } catch (error) {
    await db.execute('ROLLBACK').catch(() => undefined)
    importErrors = [`Import failed: ${String(error)}`]
    renderImport()
  }
}

function csvCell(value: unknown) {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

async function exportCsv() {
  if (!subscriptions.length) {
    alert('There are no subscriptions to export.')
    return
  }
  const headers = [
    'name', 'provider_name', 'username', 'amount', 'currency_code', 'category',
    'billing_unit', 'interval', 'next_payment_date', 'trial_end_date',
    'amount_varies', 'payment_method_description', 'notes', 'status',
  ]
  const csv = [
    headers.join(','),
    ...subscriptions.map((subscription) =>
      headers.map((header) => csvCell(subscription[header as keyof Subscription])).join(','),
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

void initialize()
