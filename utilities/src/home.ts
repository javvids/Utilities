type SubscriptionSummary = {
  icon: string
  count: number
}

export function renderHome(subscription: SubscriptionSummary) {
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
  const app = document.querySelector<HTMLDivElement>('#app')!
  app.innerHTML = `
    <main class="app-shell">
      <section class="workspace" aria-label="Utilities">
        <header class="toolbox-header">
          <div>
            <p class="eyebrow">YOUR UTILITIES</p>
            <h1>Good ${greeting}</h1>
            <p>Choose a utility to get started.</p>
          </div>
          <button class="icon-button" type="button" title="Profile" aria-label="Profile" data-route="profile">○</button>
        </header>
        <section class="tool-grid" aria-label="Available utilities">
          <button class="tool-card" type="button" data-route="subscriptions">
            <img class="tool-icon" src="${subscription.icon}" alt="">
            <span class="tool-copy">
              <strong>Subscription Tracker</strong>
              <small>${subscription.count} saved ${subscription.count === 1 ? 'subscription' : 'subscriptions'}</small>
            </span>
            <span class="tool-arrow">›</span>
          </button>
          <button class="tool-card" type="button" data-route="disk-manager">
            <span class="tool-icon" aria-hidden="true">▤</span>
            <span class="tool-copy">
              <strong>Disk Manager</strong>
              <small>Browse folders and their sizes</small>
            </span>
            <span class="tool-arrow">›</span>
          </button>
          <article class="tool-card coming-soon" aria-label="More utilities coming soon">
            <span class="tool-icon muted">+</span>
            <span class="tool-copy">
              <strong>More utilities</strong>
              <small>Coming soon</small>
            </span>
          </article>
        </section>
      </section>
    </main>`
  app.querySelectorAll<HTMLElement>('[data-route]').forEach((element) => {
    element.addEventListener('click', () => {
      window.location.hash = `/${element.dataset.route}`
    })
  })
}
