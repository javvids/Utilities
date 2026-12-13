import { escapeHtml, shell } from './helpers'
import { state } from './state'

export function renderReports() {
  const { subscriptions, profile } = state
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
  for (const id of ['report-currency', 'report-category']) {
    document.getElementById(id)?.addEventListener('change', () => {
      state.render()
      document.getElementById(id)?.focus()
    })
  }
}
