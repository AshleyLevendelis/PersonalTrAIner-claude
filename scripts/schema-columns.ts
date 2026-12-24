// ---------------------------------------------------------------------------
// WHAT COLUMNS A TABLE REALLY HAS, read off the migrations (23 Dec 2026). The coach's turn asked `exercise_set_logs` for a
// `date` it has never had. Every fake here carried one, so 41 checks and four simulated weeks passed on code the database
// would have refused at the first read: the coach would never have spoken in the app. A fake that is told these columns
// refuses what Postgres refuses.
// ---------------------------------------------------------------------------
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const DIR = join(import.meta.dirname ?? __dirname, '..', 'supabase', 'migrations')

/** Every column the migrations give a table: its CREATE TABLE and each ADD COLUMN since. */
export function tableColumns(table: string): Set<string> {
  const cols = new Set<string>()
  for (const f of readdirSync(DIR).filter(x => x.endsWith('.sql')).sort()) {
    const sql = readFileSync(join(DIR, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')
    const made = new RegExp(`create table (?:if not exists )?(?:public\\.)?${table}\\s*\\(([\\s\\S]*?)\\n\\s*\\);`, 'i').exec(sql)
    if (made) for (const line of made[1].split('\n')) { const m = /^\s*"?([a-z_][a-z0-9_]*)"?\s+[a-z]/i.exec(line); if (m && !/^(constraint|unique|primary|foreign|check)$/i.test(m[1])) cols.add(m[1]) }
    for (const alter of sql.matchAll(new RegExp(`alter table (?:if exists )?(?:only )?(?:public\\.)?${table}\\b([\\s\\S]*?);`, 'gi'))) {
      for (const m of alter[1].matchAll(/add column (?:if not exists )?"?([a-z_][a-z0-9_]*)"?/gi)) cols.add(m[1])
    }
  }
  return cols
}

const HELD = new Map<string, Set<string>>()
/** The same, read once a run: hand it to a fake database as its `columnsOf`. */
export function realColumns(table: string): Set<string> {
  let cols = HELD.get(table)
  if (!cols) HELD.set(table, cols = tableColumns(table))
  return cols
}
