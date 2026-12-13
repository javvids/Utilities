import { shell } from './helpers'
import { bindSubscriptionActions, subscriptionCard } from './cards'
import { openEditor } from './editor'
import { exportCsv } from './export'
import { state } from './state'

export function renderAll() {
  const { subscriptions, pageSize } = state
  const end = (state.page + 1) * pageSize
  const pageItems = subscriptions.slice(state.page * pageSize, end)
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
          <button type="button" id="previous-page" ${state.page === 0 ? 'disabled' : ''}>Previous</button>
          <span>Page ${state.page + 1} of ${Math.ceil(subscriptions.length / pageSize)}</span>
          <button type="button" id="next-page" ${end >= subscriptions.length ? 'disabled' : ''}>Next</button>
        </div>`
      : ''}
  `)
  document.querySelector('#add-subscription')?.addEventListener('click', () => openEditor())
  document.querySelector('#export-csv')?.addEventListener('click', exportCsv)
  document.querySelector('#previous-page')?.addEventListener('click', () => {
    state.page = Math.max(0, state.page - 1)
    renderAll()
  })
  document.querySelector('#next-page')?.addEventListener('click', () => {
    state.page += 1
    renderAll()
  })
  bindSubscriptionActions()
}
