import { escapeHtml, shell } from './helpers'
import { loadData, state, type Category } from './state'

export function renderCategories() {
  const { subscriptions, categories, subcategories } = state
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
          (item.category?.trim() || 'Uncategorized') === category.name,
        ).length
        return `
          <article class="category-card">
            <span class="category-icon">◇</span>
            <div class="category-content">
              <strong>${escapeHtml(category.name)}</strong><small>${count} subscriptions</small>
              ${subcategories.some((item) => item.category_id === category.id)
                ? `<ul class="subcategory-list">${subcategories.filter((item) => item.category_id === category.id)
                  .map((item) => `<li>${escapeHtml(item.name)}</li>`).join('')}</ul>`
                : ''}
              <button class="text-button" type="button" data-add-subcategory="${category.id}" aria-label="Add subcategory to ${escapeHtml(category.name)}">+ Add subcategory</button>
            </div>
          </article>`
      }).join('')}
    </section>
  `)
  document.querySelector('#add-category')?.addEventListener('click', () => addCategory())
  document.querySelectorAll<HTMLButtonElement>('[data-add-subcategory]').forEach((button) => {
    button.addEventListener('click', () => {
      const parent = categories.find((category) => category.id === Number(button.dataset.addSubcategory))
      if (parent) addCategory(parent)
    })
  })
}

function addCategory(parent?: Category) {
  const { db } = state
  const addButton = document.querySelector<HTMLButtonElement>('#add-category')!
  if (document.querySelector('#category-form')) return

  const form = document.createElement('form')
  form.id = 'category-form'
  form.className = 'profile-card category-form'
  form.innerHTML = `
    ${parent ? `<strong>New subcategory for ${escapeHtml(parent.name)}</strong>` : ''}
    <label>${parent ? 'Subcategory' : 'Category'} name
      <input name="name" maxlength="80" required>
    </label>
    <p class="form-error" role="alert"></p>
    <div class="header-actions">
      <button class="primary" type="submit">Save</button>
      <button class="secondary" type="button" id="cancel-category">Cancel</button>
    </div>`
  document.querySelector('.category-grid')!.before(form)
  addButton.disabled = true
  const input = form.querySelector<HTMLInputElement>('input')!
  const errorMessage = form.querySelector<HTMLElement>('.form-error')!
  const saveButton = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
  const cancelButton = form.querySelector<HTMLButtonElement>('#cancel-category')!
  const opener = parent
    ? document.querySelector<HTMLButtonElement>(`[data-add-subcategory="${parent.id}"]`)
    : addButton
  const closeForm = () => {
    form.remove()
    addButton.disabled = false
    opener?.focus()
  }
  cancelButton.addEventListener('click', closeForm)
  input.focus()

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const name = input.value.trim()
    if (!name) {
      errorMessage.textContent = `Enter a ${parent ? 'subcategory' : 'category'} name.`
      input.focus()
      return
    }
    errorMessage.textContent = ''
    if (parent && state.subcategories.some((item) =>
      item.category_id === parent.id && item.name.toLowerCase() === name.toLowerCase(),
    )) {
      errorMessage.textContent = 'This subcategory already exists in this category.'
      input.focus()
      return
    }
    saveButton.disabled = true
    cancelButton.disabled = true
    try {
      if (parent) {
        await db.execute(
          'INSERT INTO subscription_tracker_subcategories (category_id, name) VALUES ($1, $2)',
          [parent.id, name],
        )
      } else {
        await db.execute('INSERT INTO subscription_tracker_categories (name) VALUES ($1)', [name])
      }
    } catch (error) {
      errorMessage.textContent = `Could not add ${parent ? 'subcategory' : 'category'}: ${String(error)}`
      saveButton.disabled = false
      cancelButton.disabled = false
      input.focus()
      return
    }
    try {
      await loadData()
      state.render()
      document.querySelector<HTMLButtonElement>(parent
        ? `[data-add-subcategory="${parent.id}"]`
        : '#add-category')?.focus()
    } catch (error) {
      errorMessage.textContent = `${parent ? 'Subcategory' : 'Category'} saved, but the list could not be refreshed: ${String(error)}`
      cancelButton.disabled = false
      cancelButton.focus()
    }
  })
}
