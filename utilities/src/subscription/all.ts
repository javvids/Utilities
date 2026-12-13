import { escapeHtml, shell } from './helpers'
import { bindSubscriptionActions, subscriptionCard } from './cards'
import { openEditor } from './editor'
import { exportCsv } from './export'
import { state } from './state'

export function renderAll() {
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
    <label class="subscription-search">Search subscriptions
      <input id="subscription-search" type="search" placeholder="Search name, provider, category, or subcategory" value="${escapeHtml(state.searchQuery)}">
    </label>
    <div id="subscription-results"></div>
  `)
  document.querySelector('#add-subscription')?.addEventListener('click', () => openEditor())
  document.querySelector('#export-csv')?.addEventListener('click', exportCsv)
  document.querySelector<HTMLInputElement>('#subscription-search')?.addEventListener('input', (event) => {
    state.searchQuery = (event.currentTarget as HTMLInputElement).value
    state.page = 0
    renderResults()
  })
  renderResults()
}

function renderResults() {
  const { subscriptions, pageSize } = state
  const query = state.searchQuery.trim().toLocaleLowerCase()
  const matches = subscriptions.filter((subscription) =>
    [subscription.name, subscription.provider_name, subscription.category ?? 'Uncategorized',
      state.subcategories.find((item) => item.id === subscription.subcategory_id)?.name]
      .some((value) => value?.toLocaleLowerCase().includes(query)),
  )
  const totalPages = Math.ceil(matches.length / pageSize)
  state.page = Math.max(0, Math.min(state.page, totalPages - 1))
  const end = (state.page + 1) * pageSize
  const pageItems = matches.slice(state.page * pageSize, end)
  const results = document.querySelector<HTMLDivElement>('#subscription-results')!
  results.innerHTML = `
    ${pageItems.length
      ? `<div class="subscription-list">${pageItems.map(subscriptionCard).join('')}</div>`
      : `<div class="empty-state">${subscriptions.length ? 'No subscriptions match your search.' : 'No subscriptions yet.'}</div>`}
    ${matches.length
      ? `<div class="pagination">
          <button type="button" id="previous-page" ${state.page === 0 ? 'disabled' : ''}>Previous</button>
          <span>Page ${state.page + 1} of ${totalPages}</span>
          <button type="button" id="next-page" ${end >= matches.length ? 'disabled' : ''}>Next</button>
        </div>`
      : ''}`
  results.querySelector('#previous-page')?.addEventListener('click', () => {
    state.page -= 1
    renderResults()
    const button = results.querySelector<HTMLButtonElement>('#previous-page:not(:disabled)')
      ?? results.querySelector<HTMLButtonElement>('#next-page:not(:disabled)')
    button?.focus()
  })
  results.querySelector('#next-page')?.addEventListener('click', () => {
    state.page += 1
    renderResults()
    const button = results.querySelector<HTMLButtonElement>('#next-page:not(:disabled)')
      ?? results.querySelector<HTMLButtonElement>('#previous-page:not(:disabled)')
    button?.focus()
  })
  bindSubscriptionActions()
}
