import { open } from '@tauri-apps/plugin-dialog'
import { invoke } from '@tauri-apps/api/core'
import { readTextFile } from '@tauri-apps/plugin-fs'
import { billingUnitPlural, escapeHtml, shell } from './helpers'
import { loadData, state } from './state'

let importPreview: Record<string, string>[] = []
let importErrors: string[] = []
let importInProgress = false
let importText = ''
let previewText = ''

export function renderImport() {
  const focusedId = document.activeElement instanceof HTMLElement && document.activeElement.closest('.import-grid')
    ? document.activeElement.id
    : ''
  shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">DATA TRANSFER</p>
        <h1>Import CSV</h1>
      </div>
    </header>
    <section class="import-grid">
      <article class="import-panel">
        <h2>Choose a CSV file</h2>
        <p>Import subscriptions exported from the Flutter app or another compatible CSV file.</p>
        <div class="import-actions">
          <button class="primary" type="button" id="pick-csv" ${importInProgress ? 'disabled' : ''}>Choose file</button>
          <button class="secondary" type="button" id="preview-paste" ${importInProgress ? 'disabled' : ''}>Preview pasted CSV</button>
        </div>
        <textarea id="csv-input" rows="12" aria-label="CSV content" placeholder="Paste CSV content here" ${importInProgress ? 'disabled' : ''}>${escapeHtml(importText)}</textarea>
      </article>
      <article class="import-panel">
        <h2>Preview</h2>
        ${importPreview.length
          ? `<p>${importPreview.length} valid rows ready to import.</p>
             <div class="preview-list">${importPreview.slice(0, 20).map((row) =>
               `<div><strong>${escapeHtml(row.name)}</strong><span>${escapeHtml(row.currency_code)} ${escapeHtml(row.amount)}</span></div>`,
             ).join('')}</div>
             <p id="import-stale" ${importText === previewText ? 'hidden' : ''}>Preview the CSV again after editing.</p>
             <button class="primary" type="button" id="confirm-import" ${importInProgress || importText !== previewText ? 'disabled' : ''}>Import ${importPreview.length} subscriptions</button>`
          : '<p>No CSV preview yet.</p>'}
        ${importErrors.length
          ? `<div class="import-errors">${importErrors.map((error) => `<p>${escapeHtml(error)}</p>`).join('')}</div>`
          : ''}
      </article>
    </section>
  `)
  document.querySelector('#pick-csv')?.addEventListener('click', pickCsv)
  document.querySelector('#preview-paste')?.addEventListener('click', previewPastedCsv)
  document.querySelector('#confirm-import')?.addEventListener('click', confirmImport)
  document.querySelector<HTMLTextAreaElement>('#csv-input')?.addEventListener('input', (event) => {
    importText = (event.currentTarget as HTMLTextAreaElement).value
    const stale = importText !== previewText
    const button = document.querySelector<HTMLButtonElement>('#confirm-import')
    if (button) button.disabled = importInProgress || stale
    const notice = document.querySelector<HTMLElement>('#import-stale')
    if (notice) notice.hidden = !stale
  })
  if (focusedId) document.getElementById(focusedId)?.focus()
}

async function pickCsv() {
  try {
    const path = await open({
      multiple: false,
      directory: false,
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    })
    if (!path) return
    const text = await readTextFile(path as string)
    importText = text
    previewCsv(text)
  } catch (error) {
    importPreview = []
    importErrors = [`Could not read CSV: ${String(error)}`]
    renderImport()
  }
}

function previewPastedCsv() {
  importText = document.querySelector<HTMLTextAreaElement>('#csv-input')!.value
  previewCsv(importText)
}

function previewCsv(text: string) {
  const result = parseCsv(text)
  importPreview = result.rows
  importErrors = result.errors
  previewText = text
  renderImport()
}

function parseCsv(text: string) {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''))
  if (!rows) return { rows: [] as Record<string, string>[], errors: ['CSV contains an unclosed quoted field.'] }
  if (!rows.length) return { rows: [] as Record<string, string>[] , errors: ['CSV content is empty.'] }
  const aliases: Record<string, string> = {
    name: 'name',
    subscription_name: 'name',
    provider_name: 'provider_name',
    provider: 'provider_name',
    username: 'username',
    amount: 'amount',
    currency: 'currency_code',
    currency_code: 'currency_code',
    category: 'category',
    subcategory: 'subcategory',
    sub_category: 'subcategory',
    billing_unit: 'billing_unit',
    unit: 'billing_unit',
    interval: 'interval',
    repeat_every: 'interval',
    next_payment_date: 'next_payment_date',
    next_payment: 'next_payment_date',
    trial_end_date: 'trial_end_date',
    trial_end: 'trial_end_date',
    amount_varies: 'amount_varies',
    payment_method_description: 'payment_method_description',
    notes: 'notes',
    status: 'status',
  }
  const headers = rows[0].map((header) => {
    const normalized = header.trim().toLowerCase().replace(/[\s-]+/g, '_')
    return aliases[normalized] ?? normalized
  })
  const required = ['name', 'amount', 'currency_code', 'billing_unit', 'next_payment_date']
  const missing = required.filter((name) => !headers.includes(name))
  if (missing.length) {
    return { rows: [] as Record<string, string>[], errors: [`Missing required column(s): ${missing.join(', ')}.`] }
  }
  const valid: Record<string, string>[] = []
  const errors: string[] = []
  for (let index = 1; index < rows.length; index++) {
    const row = rows[index]
    if (!row.some((cell) => cell.trim())) continue
    const record = Object.fromEntries(headers.map((header, column) => [header, (row[column] ?? '').trim()]))
    try {
      if (!record.name || record.name.length > 120) throw new Error('Subscription name must be 1 to 120 characters.')
      const amount = Number(record.amount)
      if (!record.amount || !Number.isFinite(amount) || amount < 0) throw new Error('Amount must be a non-negative number.')
      const currency = (record.currency_code || '').toUpperCase()
      if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Currency must be a 3-letter code.')
      if (!['days', 'weeks', 'months', 'years', 'day', 'week', 'month', 'year'].includes(record.billing_unit.toLowerCase())) {
        throw new Error('Billing unit must be days, weeks, months, or years.')
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(record.next_payment_date)) throw new Error('Next payment date must use YYYY-MM-DD.')
      const interval = record.interval ? Number(record.interval) : 1
      if (!Number.isInteger(interval) || interval < 1) throw new Error('Interval must be a positive integer.')
      valid.push({
        ...record,
        currency_code: currency,
        amount: amount.toString(),
        billing_unit: billingUnitPlural(record.billing_unit),
        interval: interval.toString(),
      })
    } catch (error) {
      errors.push(`Row ${index + 1}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return { rows: valid, errors }
}

function parseCsvRows(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"'
        index++
      } else {
        quoted = !quoted
      }
    } else if (character === ',' && !quoted) {
      row.push(field)
      field = ''
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && text[index + 1] === '\n') index++
      row.push(field)
      if (row.some((cell) => cell.trim())) rows.push(row)
      row = []
      field = ''
    } else {
      field += character
    }
  }
  if (quoted) return null
  row.push(field)
  if (row.some((cell) => cell.trim())) rows.push(row)
  return rows
}

async function confirmImport() {
  if (!importPreview.length || importInProgress || importText !== previewText) return
  const rows = importPreview.map((row) => ({
    name: row.name,
    provider_name: row.provider_name || null,
    username: row.username || null,
    amount: row.amount,
    currency_code: row.currency_code,
    category: row.category || null,
    subcategory: row.subcategory || null,
    billing_unit: row.billing_unit,
    interval: Number(row.interval),
    next_payment_date: row.next_payment_date,
    trial_end_date: row.trial_end_date || null,
    amount_varies: /^(true|1|yes)$/i.test(row.amount_varies || '') ? 1 : 0,
    payment_method_description: row.payment_method_description || null,
    notes: row.notes || null,
    status: row.status || 'active',
  }))
  importInProgress = true
  renderImport()
  try {
    await invoke('import_subscriptions', { rows })
  } catch (error) {
    importInProgress = false
    importErrors = [`Import failed: ${String(error)}`]
    if (window.location.hash === '#/import') renderImport()
    else alert(importErrors[0])
    return
  }
  const imported = rows.length
  importPreview = []
  importErrors = []
  importText = ''
  previewText = ''
  importInProgress = false
  try {
    await loadData()
    alert(`Imported ${imported} subscriptions.`)
    if (window.location.hash === '#/import') state.navigate('all')
  } catch (error) {
    importErrors = [`Imported ${imported} subscriptions, but could not refresh the data: ${String(error)}`]
    if (window.location.hash === '#/import') renderImport()
    else alert(importErrors[0])
  }
}
