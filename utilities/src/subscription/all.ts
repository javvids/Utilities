import { escapeHtml, shell } from './helpers'
import { bindSubscriptionActions, subscriptionCard } from './cards'
import { openEditor } from './editor'
import { exportCsv } from './export'
import { state } from './state'
import { ask } from '@tauri-apps/plugin-dialog'

export function renderAll() {
  const selectedIds = new Set<number>()
  const deletion = { inProgress: false }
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
    <p class="form-error" id="delete-error" role="alert"></p>
    <div id="subscription-results"></div>
  `)
  document.querySelector('#add-subscription')?.addEventListener('click', () => openEditor())
  document.querySelector('#export-csv')?.addEventListener('click', exportCsv)
  document.querySelector<HTMLInputElement>('#subscription-search')?.addEventListener('input', (event) => {
    state.searchQuery = (event.currentTarget as HTMLInputElement).value
    state.page = 0
    renderResults(selectedIds, deletion)
  })
  renderResults(selectedIds, deletion)
}

function renderResults(selectedIds: Set<number>, deletion: { inProgress: boolean }) {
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
    <div class="selection-actions">
      <label><input id="select-page" type="checkbox" ${pageItems.length ? '' : 'disabled'}> Select all on this page</label>
      <span id="selection-count" aria-live="polite"></span>
      <button class="danger" type="button" id="delete-selected">Delete selected</button>
    </div>
    ${pageItems.length
      ? `<div class="subscription-list">${pageItems.map((item) => subscriptionCard(item, selectedIds.has(item.id))).join('')}</div>`
      : `<div class="empty-state">${subscriptions.length ? 'No subscriptions match your search.' : 'No subscriptions yet.'}</div>`}
    ${matches.length
      ? `<div class="pagination">
          <button type="button" id="previous-page" ${state.page === 0 ? 'disabled' : ''}>Previous</button>
          <span>Page ${state.page + 1} of ${totalPages}</span>
          <button type="button" id="next-page" ${end >= matches.length ? 'disabled' : ''}>Next</button>
        </div>`
      : ''}`
  const selectPage = results.querySelector<HTMLInputElement>('#select-page')!
  const deleteButton = results.querySelector<HTMLButtonElement>('#delete-selected')!
  const search = document.querySelector<HTMLInputElement>('#subscription-search')!
  const checkboxes = results.querySelectorAll<HTMLInputElement>('[data-select-subscription]')
  function syncSelection() {
    const selectedOnPage = pageItems.filter((item) => selectedIds.has(item.id)).length
    selectPage.checked = pageItems.length > 0 && selectedOnPage === pageItems.length
    selectPage.indeterminate = selectedOnPage > 0 && selectedOnPage < pageItems.length
    selectPage.disabled = deletion.inProgress || pageItems.length === 0
    deleteButton.disabled = deletion.inProgress || selectedIds.size === 0
    results.querySelector<HTMLElement>('#selection-count')!.textContent = `${selectedIds.size} selected`
    search.disabled = deletion.inProgress
    checkboxes.forEach((checkbox) => {
      checkbox.checked = selectedIds.has(Number(checkbox.dataset.selectSubscription))
      checkbox.disabled = deletion.inProgress
    })
    results.querySelectorAll<HTMLButtonElement>('.pagination button').forEach((button) => {
      if (deletion.inProgress) button.disabled = true
    })
  }
  selectPage.addEventListener('change', () => {
    pageItems.forEach((item) => selectPage.checked ? selectedIds.add(item.id) : selectedIds.delete(item.id))
    syncSelection()
  })
  checkboxes.forEach((checkbox) => checkbox.addEventListener('change', () => {
    const id = Number(checkbox.dataset.selectSubscription)
    if (checkbox.checked) selectedIds.add(id)
    else selectedIds.delete(id)
    syncSelection()
  }))
  deleteButton.addEventListener('click', async () => {
    if (deletion.inProgress || selectedIds.size === 0) return
    const ids = [...selectedIds]
    const error = document.querySelector<HTMLElement>('#delete-error')!
    error.textContent = ''
    deletion.inProgress = true
    syncSelection()
    try {
      const confirmed = await ask(`Permanently delete ${ids.length} selected subscription${ids.length === 1 ? '' : 's'}?`, {
        title: 'Delete subscriptions',
        kind: 'warning',
      })
      if (!confirmed) return
      await state.db.execute(
        'DELETE FROM subscription_tracker_subscriptions WHERE id IN (SELECT value FROM json_each($1))',
        [JSON.stringify(ids)],
      )
      const deleted = new Set(ids)
      state.subscriptions = state.subscriptions.filter((item) => !deleted.has(item.id))
      selectedIds.clear()
    } catch (reason) {
      if (error.isConnected) error.textContent = `Could not delete subscriptions: ${String(reason)}`
      else console.error('Could not delete subscriptions:', reason)
    } finally {
      deletion.inProgress = false
      if (results.isConnected) {
        renderResults(selectedIds, deletion)
        const focus = selectedIds.size
          ? results.querySelector<HTMLButtonElement>('#delete-selected')
          : results.querySelector<HTMLInputElement>('#select-page:not(:disabled)') ?? search
        focus?.focus()
      }
    }
  })
  syncSelection()
  results.querySelector('#previous-page')?.addEventListener('click', () => {
    state.page -= 1
    renderResults(selectedIds, deletion)
    const button = results.querySelector<HTMLButtonElement>('#previous-page:not(:disabled)')
      ?? results.querySelector<HTMLButtonElement>('#next-page:not(:disabled)')
    button?.focus()
  })
  results.querySelector('#next-page')?.addEventListener('click', () => {
    state.page += 1
    renderResults(selectedIds, deletion)
    const button = results.querySelector<HTMLButtonElement>('#next-page:not(:disabled)')
      ?? results.querySelector<HTMLButtonElement>('#previous-page:not(:disabled)')
    button?.focus()
  })
  bindSubscriptionActions()
}
