import { Channel, invoke } from '@tauri-apps/api/core'
import { ask } from '@tauri-apps/plugin-dialog'

type DiskEntry = {
  name: string
  path: string
  protected_reason: string | null
  browsable: boolean
  hidden: boolean
  file_size: number | null
  size_on_expand: boolean
}

type DiskSize = {
  bytes: number
  incomplete_reason: string | null
}

function formatSize(bytes: number) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  let value = bytes
  let unit = 0
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000
    unit += 1
  }
  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`
}

export function renderDiskManager() {
  const app = document.querySelector<HTMLDivElement>('#app')!
  app.innerHTML = `
    <main class="app-shell">
      <section class="workspace" aria-label="Disk Manager">
        <header class="utility-topbar">
          <button class="back-button" type="button" id="disk-home"><span aria-hidden="true">‹</span> Dashboard</button>
          <div class="utility-title">Disk Manager</div>
        </header>
        <header class="page-header"><div><p class="eyebrow">STORAGE</p><h1>Disk Manager</h1></div></header>
        <p class="disk-description">Browse folders. Deletion is limited to eligible folders in your home directory; protected items cannot be deleted here.</p>
        <label class="disk-hidden-control"><input id="disk-show-hidden" type="checkbox"> Show hidden folders and files</label>
        <p id="disk-error" class="form-error" role="alert"></p>
        <section class="disk-panel" aria-label="Folders"><p id="disk-loading">Loading folders…</p><ul class="disk-tree"></ul></section>
      </section>
    </main>`
  app.querySelector('#disk-home')!.addEventListener('click', () => { window.location.hash = '/' })
  const panel = app.querySelector<HTMLElement>('.disk-panel')!
  const tree = panel.querySelector<HTMLUListElement>('.disk-tree')!
  const error = app.querySelector<HTMLElement>('#disk-error')!
  const showHidden = app.querySelector<HTMLInputElement>('#disk-show-hidden')!
  const workspace = app.querySelector<HTMLElement>('.workspace')!
  const menu = document.createElement('div')
  menu.className = 'disk-context-menu'
  menu.setAttribute('role', 'menu')
  menu.hidden = true
  const openFolder = document.createElement('button')
  openFolder.type = 'button'
  openFolder.setAttribute('role', 'menuitem')
  openFolder.textContent = /Mac/i.test(navigator.userAgent) ? 'Open in Finder' : 'Open in file manager'
  const reloadFolder = document.createElement('button')
  reloadFolder.type = 'button'
  reloadFolder.setAttribute('role', 'menuitem')
  reloadFolder.textContent = 'Reload'
  menu.append(openFolder, reloadFolder)
  workspace.append(menu)
  let menuPath = ''
  let menuOpener: HTMLElement | null = null
  let menuError: HTMLElement | null = null
  let menuReload: (() => void) | null = null
  let menuPointerDown = false
  const queue: Array<() => Promise<void>> = []
  const fullScans = new Map<string, HTMLElement>()
  let running = 0

  function closeMenu(restoreFocus: boolean) {
    menuPointerDown = false
    menu.hidden = true
    if (restoreFocus && menuOpener?.isConnected) menuOpener.focus()
  }

  function showMenu(path: string, opener: HTMLElement, nodeError: HTMLElement, reload: () => void, x: number, y: number) {
    menuPath = path
    menuOpener = opener
    menuError = nodeError
    menuReload = reload
    menu.hidden = false
    menu.style.left = `${Math.max(0, Math.min(x, window.innerWidth - menu.offsetWidth - 8))}px`
    menu.style.top = `${Math.max(0, Math.min(y, window.innerHeight - menu.offsetHeight - 8))}px`
    openFolder.focus()
  }

  workspace.addEventListener('pointerdown', (event) => {
    if (!(event.target instanceof Node) || !menu.contains(event.target)) closeMenu(false)
  })
  menu.addEventListener('pointerdown', (event) => {
    menuPointerDown = true
    event.preventDefault()
  })
  workspace.addEventListener('pointerup', () => { menuPointerDown = false })
  workspace.addEventListener('pointercancel', () => { menuPointerDown = false })
  menu.addEventListener('focusout', (event) => {
    if (!menuPointerDown && (!(event.relatedTarget instanceof Node) || !menu.contains(event.relatedTarget))) closeMenu(false)
  })
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeMenu(true)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (document.activeElement === openFolder) reloadFolder.focus()
      else openFolder.focus()
    }
  })
  openFolder.addEventListener('click', async () => {
    const path = menuPath
    const nodeError = menuError
    closeMenu(true)
    error.textContent = ''
    if (nodeError) nodeError.textContent = ''
    try {
      await invoke('disk_open_folder', { path })
    } catch (reason) {
      if (nodeError?.isConnected) nodeError.textContent = `Could not open in the file manager: ${String(reason)}`
      else console.error(`Could not open ${path} in the file manager:`, reason)
    }
  })
  reloadFolder.addEventListener('click', () => {
    const reload = menuReload
    closeMenu(true)
    reload?.()
  })

  function updateEmpty(container: HTMLUListElement) {
    const empty = container.querySelector<HTMLElement>(':scope > .disk-empty')
    if (empty) empty.hidden = !!container.querySelector(':scope > .disk-node:not([hidden])')
  }

  showHidden.addEventListener('change', () => {
    tree.querySelectorAll<HTMLLIElement>('.disk-node[data-hidden="true"]').forEach((node) => {
      node.hidden = !showHidden.checked
      const size = node.querySelector<HTMLElement>(':scope > .disk-row > .disk-size[data-needs-scan]')
      if (!node.hidden && size && node.dataset.path) {
        delete size.dataset.needsScan
        scheduleSize(node.dataset.path, size)
      }
    })
    tree.querySelectorAll<HTMLUListElement>('.disk-children').forEach(updateEmpty)
  })

  function runQueue() {
    while (running < 2 && queue.length > 0) {
      const task = queue.shift()!
      running += 1
      void task().finally(() => {
        running -= 1
        runQueue()
      })
    }
  }

  function scheduleSize(path: string, label: HTMLElement, full = false): boolean {
    if (fullScans.get(path) === label || (full && fullScans.has(path))) return false
    if (full) fullScans.set(path, label)
    const version = Number(label.dataset.version ?? 0) + 1
    label.dataset.version = String(version)
    label.textContent = 'Queued…'
    label.title = 'Waiting for an available size scanner.'
    const task = async () => {
      if (!label.isConnected || Number(label.dataset.version) !== version) {
        if (full) fullScans.delete(path)
        return
      }
      label.textContent = '≥ 0 B'
      label.title = 'Size scan in progress; the displayed value is partial.'
      let completed = false
      try {
        const onProgress = new Channel<number>((bytes) => {
          if (!completed && label.isConnected && Number(label.dataset.version) === version) {
            label.textContent = `≥ ${formatSize(bytes)}`
          }
        })
        const size = await invoke<DiskSize>('disk_size', { path, full, onProgress })
        completed = true
        if (label.isConnected && Number(label.dataset.version) === version) {
          label.textContent = `${size.incomplete_reason ? '≥ ' : ''}${formatSize(size.bytes)}`
          label.title = `${size.incomplete_reason ? `Partial size: ${size.incomplete_reason} ` : 'Total file size. '}Links and detected device boundaries excluded.`
        }
      } catch (reason) {
        if (label.isConnected && Number(label.dataset.version) === version) {
          label.textContent = 'Unavailable'
          label.title = `Could not calculate size: ${String(reason)}`
        }
      } finally {
        completed = true
        if (full) fullScans.delete(path)
      }
    }
    if (full) queue.unshift(task)
    else queue.push(task)
    runQueue()
    return true
  }

  function refreshAncestorSizes(container: Element | null) {
    let parent = container?.closest<HTMLLIElement>('.disk-node') ?? null
    while (parent) {
      const parentSize = parent.querySelector<HTMLElement>(':scope > .disk-row > .disk-size')
      if (parent.dataset.path && parentSize) scheduleSize(parent.dataset.path, parentSize)
      parent = parent.parentElement?.closest<HTMLLIElement>('.disk-node') ?? null
    }
  }

  function appendEntry(container: HTMLUListElement, entry: DiskEntry) {
    const node = document.createElement('li')
    node.className = 'disk-node'
    node.dataset.path = entry.path
    node.dataset.entry = JSON.stringify(entry)
    node.dataset.hidden = String(entry.hidden)
    node.hidden = entry.hidden && !showHidden.checked
    const row = document.createElement('div')
    row.className = 'disk-row'
    const expand = document.createElement('button')
    expand.type = 'button'
    expand.className = 'disk-expand'
    expand.textContent = '›'
    expand.setAttribute('aria-label', `Expand ${entry.name}`)
    expand.setAttribute('aria-expanded', 'false')
    expand.disabled = !entry.browsable
    if (!entry.browsable) expand.title = 'Links and junctions cannot be opened'
    const name = document.createElement(entry.browsable ? 'button' : 'span')
    name.className = 'disk-name'
    if (name instanceof HTMLButtonElement) {
      name.type = 'button'
      name.setAttribute('aria-expanded', 'false')
    }
    name.textContent = entry.name
    name.title = entry.path
    const size = document.createElement('span')
    size.className = 'disk-size'
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'danger disk-delete'
    remove.textContent = entry.protected_reason ? 'Protected' : 'Delete'
    remove.setAttribute('aria-label', `Delete ${entry.name}`)
    remove.disabled = entry.protected_reason !== null
    if (entry.protected_reason) remove.title = entry.protected_reason
    const children = document.createElement('ul')
    children.className = 'disk-children'
    children.hidden = true
    const nodeError = document.createElement('p')
    nodeError.className = 'form-error disk-operation-error'
    nodeError.setAttribute('role', 'alert')
    row.append(expand, name, size, remove)
    if (entry.browsable) {
      const actions = document.createElement('button')
      actions.type = 'button'
      actions.className = 'icon-button disk-actions'
      actions.textContent = '⋯'
      actions.setAttribute('aria-label', `Folder actions for ${entry.name}`)
      actions.setAttribute('aria-haspopup', 'menu')
      actions.addEventListener('click', () => {
        const bounds = actions.getBoundingClientRect()
        showMenu(entry.path, actions, nodeError, () => { void reload() }, bounds.left, bounds.bottom)
      })
      row.addEventListener('contextmenu', (event) => {
        event.preventDefault()
        const bounds = row.getBoundingClientRect()
        const opener = document.activeElement instanceof HTMLElement && row.contains(document.activeElement)
          ? document.activeElement : actions
        showMenu(entry.path, opener, nodeError, () => { void reload() }, event.clientX || bounds.left, event.clientY || bounds.bottom)
      })
      row.append(actions)
    }
    node.append(row)
    node.append(nodeError)
    if (entry.protected_reason) {
      const reason = document.createElement('p')
      reason.className = 'disk-protection'
      reason.textContent = entry.protected_reason
      node.append(reason)
    }
    node.append(children)
    container.append(node)
    if (entry.browsable && !node.hidden && !entry.size_on_expand) scheduleSize(entry.path, size)
    else if (entry.browsable) size.dataset.needsScan = 'true'
    else if (entry.file_size !== null) size.textContent = formatSize(entry.file_size)
    else size.textContent = 'Link'

    let loading = false
    let reloadPending = false

    function beginLoading() {
      loading = true
      expand.setAttribute('aria-busy', 'true')
      name.setAttribute('aria-busy', 'true')
    }

    function finishLoading() {
      loading = false
      expand.removeAttribute('aria-busy')
      name.removeAttribute('aria-busy')
      if (reloadPending && node.isConnected) {
        reloadPending = false
        void reload()
      }
    }

    async function loadChildren() {
      const entries = await invoke<DiskEntry[]>('disk_children', { path: entry.path })
      if (!node.isConnected) return
      const existing = new Map(
        Array.from(children.querySelectorAll<HTMLLIElement>(':scope > .disk-node'))
          .map((child) => [child.dataset.path, child]),
      )
      for (const child of entries) {
        const previous = existing.get(child.path)
        existing.delete(child.path)
        if (previous?.dataset.entry === JSON.stringify(child)) {
          children.append(previous)
        } else {
          previous?.remove()
          appendEntry(children, child)
        }
      }
      existing.forEach((child) => child.remove())
      let empty = children.querySelector<HTMLLIElement>(':scope > .disk-empty')
      if (!empty) {
        empty = document.createElement('li')
        empty.className = 'disk-empty'
        empty.textContent = 'No visible items'
      }
      children.append(empty)
      children.dataset.loaded = 'true'
      updateEmpty(children)
    }

    async function reload() {
      if (loading) {
        reloadPending = true
        return
      }
      beginLoading()
      error.textContent = ''
      nodeError.textContent = ''
      if (!scheduleSize(entry.path, size, true)) {
        nodeError.textContent = 'A full size scan is already running.'
      }
      refreshAncestorSizes(node.parentElement)
      try {
        await loadChildren()
      } catch (reason) {
        if (nodeError.isConnected) nodeError.textContent = `Could not reload ${entry.path}: ${String(reason)}`
        else console.error(`Could not reload ${entry.path}:`, reason)
      } finally {
        finishLoading()
      }
    }

    async function toggle() {
      if (loading) return
      if (expand.getAttribute('aria-expanded') === 'true') {
        expand.setAttribute('aria-expanded', 'false')
        expand.setAttribute('aria-label', `Expand ${entry.name}`)
        name.setAttribute('aria-expanded', 'false')
        expand.textContent = '›'
        children.hidden = true
        return
      }
      beginLoading()
      error.textContent = ''
      nodeError.textContent = ''
      try {
        if (size.dataset.needsScan) {
          delete size.dataset.needsScan
          scheduleSize(entry.path, size)
        }
        if (children.dataset.loaded !== 'true') {
          await loadChildren()
        }
        if (!node.isConnected) return
        children.hidden = false
        expand.setAttribute('aria-expanded', 'true')
        expand.setAttribute('aria-label', `Collapse ${entry.name}`)
        name.setAttribute('aria-expanded', 'true')
        expand.textContent = '⌄'
      } catch (reason) {
        if (error.isConnected) error.textContent = `Could not open ${entry.path}: ${String(reason)}`
        else console.error(`Could not open ${entry.path}:`, reason)
      } finally {
        finishLoading()
      }
    }
    expand.addEventListener('click', () => { void toggle() })
    if (name instanceof HTMLButtonElement) name.addEventListener('click', () => { void toggle() })

    let deleting = false
    remove.addEventListener('click', async () => {
      if (deleting) return
      deleting = true
      remove.setAttribute('aria-busy', 'true')
      error.textContent = ''
      try {
        const confirmed = await ask(`Permanently delete "${entry.path}" and everything in it? This cannot be undone.`, {
          title: 'Delete folder',
          kind: 'warning',
        })
        if (!confirmed) return
        await invoke('disk_delete_folder', { path: entry.path })
        const container = node.parentElement instanceof HTMLUListElement ? node.parentElement : null
        node.remove()
        if (container) updateEmpty(container)
        refreshAncestorSizes(container)
      } catch (reason) {
        if (error.isConnected) error.textContent = `Could not delete ${entry.path}: ${String(reason)}`
        else console.error(`Could not delete ${entry.path}:`, reason)
      } finally {
        deleting = false
        remove.removeAttribute('aria-busy')
      }
    })
  }

  void invoke<DiskEntry[]>('disk_roots').then((roots) => {
    if (!panel.isConnected) return
    panel.querySelector('#disk-loading')?.remove()
    if (roots.length === 0) {
      error.textContent = 'No filesystem roots are available.'
      return
    }
    roots.forEach((root) => appendEntry(tree, root))
  }).catch((reason: unknown) => {
    if (!panel.isConnected) return
    panel.querySelector('#disk-loading')?.remove()
    error.textContent = `Could not load filesystem roots: ${String(reason)}`
  })
}
