import { currencyOptions, dateKey, escapeHtml, optional } from './helpers'
import { loadData, state, type Subscription } from './state'

export async function openEditor(existing?: Subscription) {
  const { app, db, categories, subcategories, defaultCurrency } = state
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const categoryOptions = ['', ...categories.map((category) => category.name)]
  if (existing?.category && !categoryOptions.includes(existing.category)) categoryOptions.push(existing.category)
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
              ${currencyOptions(existing?.currency_code ?? defaultCurrency ?? 'USD')}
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
          <label>Subcategory
            <select name="subcategory_id"></select>
          </label>
        </div>
        <label>Status
          <select name="status">
            ${['active', 'paused', 'cancelled'].map((status) =>
              `<option value="${status}" ${existing?.status === status ? 'selected' : ''}>${status}</option>`,
            ).join('')}
          </select>
        </label>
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
          <button class="primary" type="submit">Save</button>
          <button class="secondary" type="button" id="cancel-editor">Cancel</button>
        </footer>
      </form>
    </section>`
  app.append(modal)

  const categorySelect = modal.querySelector<HTMLSelectElement>('[name="category"]')!
  const subcategorySelect = modal.querySelector<HTMLSelectElement>('[name="subcategory_id"]')!
  const updateSubcategories = (selectedId?: number | null) => {
    const category = categories.find((item) => item.name === categorySelect.value)
    const options = subcategories.filter((item) => item.category_id === category?.id)
    subcategorySelect.innerHTML = `<option value="">No subcategory</option>${options.map((item) =>
      `<option value="${item.id}" ${item.id === selectedId ? 'selected' : ''}>${escapeHtml(item.name)}</option>`,
    ).join('')}`
    subcategorySelect.disabled = !category
  }
  updateSubcategories(existing?.subcategory_id)
  categorySelect.addEventListener('change', () => updateSubcategories())

  const closeEditor = () => {
    modal.remove()
    previousFocus?.focus()
  }
  modal.querySelector('#close-editor')?.addEventListener('click', closeEditor)
  modal.querySelector('#cancel-editor')?.addEventListener('click', closeEditor)
  modal.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return
    const controls = modal.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')
    const first = controls[0]
    const last = controls[controls.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  })
  modal.querySelector<HTMLInputElement>('[name="name"]')?.focus()
  document.querySelector('#delete-subscription')?.addEventListener('click', async () => {
    if (existing && confirm(`Delete "${existing.name}"?`)) {
      await db.execute('DELETE FROM subscription_tracker_subscriptions WHERE id = $1', [existing.id])
      modal.remove()
      await loadData()
      state.render()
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
    const category = optional(String(data.get('category') ?? ''))
    const subcategoryValue = String(data.get('subcategory_id') ?? '')
    const selectedSubcategory = subcategoryValue
      ? subcategories.find((item) => item.id === Number(subcategoryValue))
      : undefined
    if (subcategoryValue && (!selectedSubcategory ||
      !categories.some((item) => item.id === selectedSubcategory.category_id && item.name === category))) {
      alert('Select a subcategory belonging to the selected category.')
      return
    }
    const values = [
      name,
      optional(String(data.get('provider_name') ?? '')),
      optional(String(data.get('username') ?? '')),
      amount,
      String(data.get('currency_code') ?? 'USD'),
      category,
      selectedSubcategory?.id ?? null,
      String(data.get('billing_unit') ?? 'months'),
      Math.max(1, Number(data.get('interval') ?? 1)),
      String(data.get('next_payment_date') ?? dateKey(new Date())),
      optional(String(data.get('payment_method_description') ?? '')),
      optional(String(data.get('notes') ?? '')),
      String(data.get('status') ?? 'active'),
    ]
    if (existing) {
      await db.execute(
        `UPDATE subscription_tracker_subscriptions SET
          name=$1, provider_name=$2, username=$3, amount=$4, currency_code=$5,
          category=$6, subcategory_id=$7, billing_unit=$8, interval=$9, next_payment_date=$10,
          payment_method_description=$11, notes=$12, status=$13
         WHERE id=$14`,
        [...values, existing.id],
      )
    } else {
      await db.execute(
        `INSERT INTO subscription_tracker_subscriptions (
          name, provider_name, username, amount, currency_code, category, subcategory_id,
          billing_unit, interval, next_payment_date, payment_method_description,
          notes, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        values,
      )
    }
    modal.remove()
    await loadData()
    state.render()
  })
}
