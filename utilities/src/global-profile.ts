import type Database from '@tauri-apps/plugin-sql'

export let globalUsername: string | null = null

export async function loadGlobalProfile(db: Database) {
  const rows = await db.select<{ username: string }[]>(
    'SELECT username FROM utilities_profile WHERE id = 1',
  )
  globalUsername = rows[0]?.username ?? null
}
