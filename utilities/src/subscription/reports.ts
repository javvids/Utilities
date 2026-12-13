import { escapeHtml, shell } from './helpers'
import { state } from './state'

export function renderReports() {
  const { subscriptions, defaultCurrency } = state
  const active = subscriptions.filter((item) => item.status !== 'cancelled')
  const currencyValues = [...new Set(active.map((item) => item.currency_code.toUpperCase()))]
  if (defaultCurrency) currencyValues.unshift(defaultCurrency.toUpperCase())
  const currencies = [...new Set(currencyValues)].sort()
  const selectedCurrency = (document.querySelector<HTMLSelectElement>('#report-currency')?.value)
    ?? defaultCurrency?.toUpperCase()
    ?? currencies[0]
    ?? 'USD'
  const currencyItems = active.filter((item) => item.currency_code.toUpperCase() === selectedCurrency)
  const categoryNames = [...new Set(currencyItems.map((item) => item.category?.trim() || 'Uncategorized'))]
  const previousCategory = document.querySelector<HTMLSelectElement>('#report-category')?.value ?? ''
  const selectedCategory = categoryNames.includes(previousCategory) ? previousCategory : ''
  const categoryItems = !selectedCategory
    ? currencyItems
    : currencyItems.filter((item) => (item.category?.trim() || 'Uncategorized') === selectedCategory)

  const availableIds = new Set(categoryItems.map((item) => item.subcategory_id))
  const availableSubcategories = state.subcategories.filter((item) => availableIds.has(item.id))
  const previousSubcategory = document.querySelector<HTMLSelectElement>('#report-subcategory')?.value ?? ''
  const selectedSubcategory = previousSubcategory === 'none' ||
    availableSubcategories.some((item) => String(item.id) === previousSubcategory)
    ? previousSubcategory : ''
  const items = !selectedSubcategory ? categoryItems : categoryItems.filter((item) =>
    selectedSubcategory === 'none' ? item.subcategory_id === null : String(item.subcategory_id) === selectedSubcategory,
  )
  const groupBy = document.querySelector<HTMLSelectElement>('#report-group')?.value === 'subcategory'
    ? 'subcategory' : 'category'
  const totals = new Map<string, { label: string, value: number }>()
  let monthlyTotal = 0
  for (const item of items) {
    const amount = Number(item.amount)
    if (!Number.isFinite(amount) || amount < 0) continue
    const category = item.category?.trim() || 'Uncategorized'
    const subcategory = state.subcategories.find((entry) => entry.id === item.subcategory_id)
    const key = groupBy === 'category' ? `category:${category}`
      : subcategory ? `subcategory:${subcategory.id}` : `none:${category}`
    const label = groupBy === 'category' ? category
      : `${category} / ${subcategory?.name ?? 'No subcategory'}`
    const group = totals.get(key) ?? { label, value: 0 }
    group.value += amount
    totals.set(key, group)
    const interval = Math.max(1, item.interval)
    monthlyTotal += item.billing_unit === 'days'
      ? amount * 30 / interval
      : item.billing_unit === 'weeks'
        ? amount * 52 / 12 / interval
        : item.billing_unit === 'years'
          ? amount / 12 / interval
          : amount / interval
  }

  const total = [...totals.values()].reduce((sum, group) => sum + group.value, 0)
  const palette = ['#0f766e', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#10b981']
  let start = 0
  const segments = [...totals.values()].map(({ value }, index) => {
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
            `<option value="${escapeHtml(currency)}" ${currency === selectedCurrency ? 'selected' : ''}>${escapeHtml(currency)}</option>`,
          ).join('')}
        </select>
      </label>
      <label>Category
        <select id="report-category">
          <option value="">All categories</option>
          ${categoryNames.map((category) =>
            `<option value="${escapeHtml(category)}" ${category === selectedCategory ? 'selected' : ''}>${escapeHtml(category)}</option>`,
          ).join('')}
        </select>
      </label>
      <label>Subcategory
        <select id="report-subcategory">
          <option value="">All subcategories</option>
          <option value="none" ${selectedSubcategory === 'none' ? 'selected' : ''}>No subcategory</option>
          ${availableSubcategories.map((subcategory) => {
            const parent = state.categories.find((category) => category.id === subcategory.category_id)
            const label = selectedCategory ? subcategory.name : `${parent?.name ?? 'Unknown category'} / ${subcategory.name}`
            return `<option value="${subcategory.id}" ${selectedSubcategory === String(subcategory.id) ? 'selected' : ''}>${escapeHtml(label)}</option>`
          }).join('')}
        </select>
      </label>
      <label>Group by
        <select id="report-group">
          <option value="category" ${groupBy === 'category' ? 'selected' : ''}>Category</option>
          <option value="subcategory" ${groupBy === 'subcategory' ? 'selected' : ''}>Subcategory</option>
        </select>
      </label>
    </section>
    <p class="report-note">Totals use stored currencies without exchange-rate conversion.</p>
    <section class="report-grid">
      <article class="report-card">
        <h2>By ${groupBy}</h2>
        ${total > 0
          ? `<div class="pie-layout">
              <div class="pie-chart" style="background: conic-gradient(${segments.join(',')})"></div>
              <div class="legend">
                ${[...totals.values()].map(({ label, value }, index) =>
                  `<div><span class="legend-dot" style="background:${palette[index % palette.length]}"></span><strong>${escapeHtml(label)}</strong><span>${escapeHtml(selectedCurrency)} ${value.toFixed(2)}</span></div>`,
                ).join('')}
              </div>
            </div>`
          : '<div class="empty-state">No matching subscriptions.</div>'}
      </article>
      <article class="report-card">
        <h2>Monthly estimate</h2>
        <strong class="report-total">${escapeHtml(selectedCurrency)} ${monthlyTotal.toFixed(2)}</strong>
        <p>Estimated across the selected filters.</p>
      </article>
    </section>
  `)
  for (const id of ['report-currency', 'report-category', 'report-subcategory', 'report-group']) {
    document.getElementById(id)?.addEventListener('change', () => {
      state.render()
      document.getElementById(id)?.focus()
    })
  }
}
