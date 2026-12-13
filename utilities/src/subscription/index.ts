import type Database from '@tauri-apps/plugin-sql'
import icon from './icon.svg'
import { renderDashboard } from './dashboard'
import { renderAll } from './all'
import { renderCompare } from './compare'
import { renderReports } from './reports'
import { renderCategories } from './categories'
import { renderProfile } from './profile'
import { renderImport } from './import'
import { loadData, state, type Route } from './state'

const routes = ['subscriptions', 'all', 'compare', 'reports', 'categories', 'profile', 'import'] as const

function render() {
  switch (state.route) {
    case 'subscriptions': renderDashboard(); break
    case 'all': renderAll(); break
    case 'compare': renderCompare(); break
    case 'reports': renderReports(); break
    case 'categories': renderCategories(); break
    case 'profile': renderProfile(); break
    case 'import': renderImport(); break
  }
}

export const subscriptionUtility = {
  icon,
  get count() {
    return state.subscriptions.length
  },
  async initialize(db: Database, renderHome: () => void) {
    state.db = db
    state.navigate = (next: Route) => {
      window.location.hash = next === 'home' ? '/' : `/${next}`
    }
    state.render = () => {
      if (state.route === 'home') renderHome()
      else render()
    }
    await loadData()
  },
  renderRoute(route: string) {
    const subscriptionRoute = routes.find((candidate) => candidate === route)
    if (!subscriptionRoute) {
      state.route = 'home'
      state.page = 0
      return false
    }
    state.route = subscriptionRoute
    state.page = 0
    render()
    return true
  },
}
