import { escapeHtml, formatAmount, shell } from './helpers'
import { state } from './state'

export function renderCompare() {
  const { subscriptions } = state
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
  for (const id of ['compare-first', 'compare-second']) {
    document.getElementById(id)?.addEventListener('change', () => {
      renderCompare()
      document.getElementById(id)?.focus()
    })
  }
}
