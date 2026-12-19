import './style.css'
import { isTauri } from '@tauri-apps/api/core'
import Database from '@tauri-apps/plugin-sql'
import { loadGlobalProfile } from './global-profile'
import { renderHome } from './home'
import { renderProfile } from './profile'
import { subscriptionUtility } from './subscription'
import { renderDiskManager } from './disk/disk'

async function initialize() {
  const app = document.querySelector<HTMLDivElement>('#app')!
  if (!isTauri()) {
    app.innerHTML = `
      <main class="error-page">
        <h1>Desktop app required</h1>
        <p>Utilities requires the Tauri desktop runtime. Run <strong>npm run tauri:dev</strong> from the <strong>utilities</strong> folder instead of opening it in a normal browser.</p>
      </main>`
    return
  }

  let db: Database
  try {
    db = await Database.load('sqlite:subscription_toolbox.db')
    await loadGlobalProfile(db)
    await subscriptionUtility.initialize(db, () => {
      if (window.location.hash !== '#/disk-manager') renderHome(subscriptionUtility)
    })
  } catch (error) {
    app.innerHTML = `
      <main class="error-page">
        <h1>Could not initialize local database</h1>
        <p></p>
      </main>`
    app.querySelector('p')!.textContent = String(error)
    return
  }

  function renderRoute() {
    const route = window.location.hash.replace('#/', '')
    if (route === 'profile') {
      renderProfile(subscriptionUtility.defaultCurrency, async () => {
        await loadGlobalProfile(db)
        await subscriptionUtility.reloadData()
        renderRoute()
      })
      return
    }
    if (route === 'disk-manager') {
      subscriptionUtility.renderRoute(route)
      renderDiskManager()
      return
    }
    if (!subscriptionUtility.renderRoute(route)) {
      renderHome(subscriptionUtility)
    }
  }

  window.addEventListener('hashchange', renderRoute)
  renderRoute()
}

void initialize()
