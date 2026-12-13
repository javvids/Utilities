import { escapeHtml, shell } from './helpers'
import { loadData, state } from './state'

export function renderCategories() {
  const { subscriptions, categories } = state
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
          (item.category?.trim() || 'Uncategorized') === category,
        ).length
        return `
          <article class="category-card">
            <span class="category-icon">◇</span>
            <div><strong>${escapeHtml(category)}</strong><small>${count} subscriptions</small></div>
          </article>`
      }).join('')}
    </section>
  `)
  document.querySelector('#add-category')?.addEventListener('click', addCategory)
}

async function addCategory() {
  const { db } = state
  const name = prompt('Category name')
  if (!name?.trim()) return
  if (name.trim().length > 80) {
    alert('Category names must be 80 characters or fewer.')
    return
  }
  try {
    await db.execute(
      'INSERT INTO subscription_tracker_categories (name) VALUES ($1)',
      [name.trim()],
    )
    await loadData()
    state.render()
  } catch (error) {
    alert(`Could not add category: ${String(error)}`)
  }
}
