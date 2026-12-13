import { escapeHtml, formatAmount } from './helpers'
import { state, type Subscription } from './state'
import { openEditor } from './editor'

export function subscriptionCard(subscription: Subscription, selected?: boolean) {
  const subcategory = state.subcategories.find((item) => item.id === subscription.subcategory_id)
  return `
    <article class="subscription-card${selected === undefined ? '' : ' selectable'}">
      ${selected === undefined ? '' : `<input type="checkbox" data-select-subscription="${subscription.id}" aria-label="Select ${escapeHtml(subscription.name)}" ${selected ? 'checked' : ''}>`}
      <div class="subscription-avatar">${escapeHtml(subscription.name.charAt(0).toUpperCase())}</div>
      <div class="subscription-details">
        <strong>${escapeHtml(subscription.name)}</strong>
        <small>${escapeHtml(subscription.category ?? 'Uncategorized')}${subcategory ? ` / ${escapeHtml(subcategory.name)}` : ''} · ${escapeHtml(subscription.next_payment_date)}</small>
      </div>
      <div class="subscription-value">
        <strong>${escapeHtml(formatAmount(subscription))}</strong>
        <small>${escapeHtml(subscription.status)}</small>
      </div>
      <button class="icon-button" type="button" data-edit="${subscription.id}" title="Edit ${escapeHtml(subscription.name)}">•••</button>
    </article>`
}

export function bindSubscriptionActions() {
  const { subscriptions } = state
  document.querySelectorAll<HTMLElement>('[data-edit]').forEach((button) => {
    button.addEventListener('click', () =>
      openEditor(subscriptions.find((item) => item.id === Number(button.dataset.edit))),
    )
  })
}
