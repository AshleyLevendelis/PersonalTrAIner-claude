// The reach-out run's own queries (reach-out-reads.ts) answered from the simulator's tables.
import type { FakeDb, FakeRow } from '../sim-users/fake-db'
import { realColumns } from '../schema-columns'

/** PostgREST's query language, over the fake database: it filters as it is asked. */
export function fakeRest(db: FakeDb, asked: string[]) {
  return async <T,>(path: string): Promise<T> => {
    asked.push(path)
    const [table, query = ''] = path.split('?')
    let rows = db.table(table)
    let order: { col: string; asc: boolean }[] = []
    let limit: number | null = null
    const val = (r: FakeRow, col: string): unknown => col.includes('->>') ? (r[col.split('->>')[0]] as FakeRow | undefined)?.[col.split('->>')[1]] : r[col]
    for (const part of query.split('&')) {
      const i = part.indexOf('=')
      const col = part.slice(0, i), v = part.slice(i + 1)
      if (col === 'select') {
        const real = realColumns(table), unknown = real.size > 0 && v !== '*' ? v.split(',').map(c => c.split('->')[0].split(':').pop()!.trim()).find(c => c && !/[()*]/.test(c) && !real.has(c)) : undefined
        if (unknown) throw new Error(`column ${table}.${unknown} does not exist`)
        continue
      }
      if (col === 'order') { order = v.split(',').map(x => ({ col: x.split('.')[0], asc: x.split('.')[1] !== 'desc' })); continue }
      if (col === 'limit') { limit = Number(v); continue }
      const op = v.slice(0, v.indexOf('.')), want = v.slice(v.indexOf('.') + 1)
      rows = rows.filter(r => {
        const have = val(r, col)
        if (op === 'eq') return String(have) === want
        if (op === 'gte') return have != null && String(have) >= want
        if (op === 'lt') return have != null && String(have) < want
        if (op === 'gt') return have != null && String(have) > want
        if (op === 'in') return want.slice(1, -1).split(',').includes(String(have))
        throw new Error(`fake rest does not know ${op}`)
      })
    }
    for (const o of [...order].reverse()) rows = [...rows].sort((a, b) => (o.asc ? 1 : -1) * String(a[o.col] ?? '').localeCompare(String(b[o.col] ?? '')))
    if (limit != null) rows = rows.slice(0, limit)
    return JSON.parse(JSON.stringify(rows)) as T
  }
}
