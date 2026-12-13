import { dateKey, shell } from './helpers'
import { bindSubscriptionActions, subscriptionCard } from './cards'
import { openEditor } from './editor'
import { state } from './state'

export function renderDashboard() {
  const { subscriptions } = state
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
        ? `<div class="subscription-list">${soon.slice(0, 5).map((item) => subscriptionCard(item)).join('')}</div>`
        : '<div class="empty-state">No upcoming payments found.</div>'}
    </section>
  `)
  document.querySelector('#add-subscription')?.addEventListener('click', () => openEditor())
  bindSubscriptionActions()
}
