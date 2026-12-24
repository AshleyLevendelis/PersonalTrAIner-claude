// ---------------------------------------------------------------------------
// THE SIMULATOR'S DATABASE (sim:users, 4 Dec 2026). An in-memory stand-in for the Supabase client, installed through the
// app's own test seam (setSupabaseClient), so the app's real readers (getLastSessionSets, getLastWorkingSessionDate,
// the progression engine) run unchanged against the sets a simulated lifter logged.
//
// It filters as it is ASKED (CLAUDE.md, "a fake that ignores filters cannot see a missing filter"): eq / neq / lt / lte
// / gt / gte / in / is, order, limit. A table it holds nothing for answers an empty list. Writes are accepted and
// dropped: the simulator writes its sets straight into `rows`, the way a synced server would hold them.
// ---------------------------------------------------------------------------

export interface FakeRow { [k: string]: unknown }

type Filter = (r: FakeRow) => boolean
let idSeq = 0

export class FakeDb {
  tables = new Map<string, FakeRow[]>()
  /** Every read: table and the filters asked, for a check that wants to know what was asked. */
  reads = 0
  /** Off (the simulator writes its own rows): updates and deletes are dropped. On: applied, an upsert merges on its
   *  conflict key, and a reservation is refused twice, as the database does. */
  applyWrites = false
  /** The columns a table really has (scripts/schema-columns.ts). With it, a query naming any other is refused and a row
   *  comes back without them, as Postgres would: a fake with a column too many hid a read the database refuses. */
  columnsOf: ((table: string) => ReadonlySet<string>) | null = null
  table(name: string): FakeRow[] {
    let t = this.tables.get(name)
    if (!t) { t = []; this.tables.set(name, t) }
    return t
  }
  reset(): void { this.tables.clear(); this.reads = 0 }
  client(): unknown {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const db = this
    return {
      from(name: string) { return new Query(db, name) },
      rpc: async () => ({ data: null, error: null }),
      auth: { getUser: async () => ({ data: { user: null }, error: null }), getSession: async () => ({ data: { session: null }, error: null }) },
      functions: { invoke: async () => ({ data: null, error: { message: 'offline simulator' } }) },
      channel: () => ({ on() { return this }, subscribe() { return this } }),
      removeChannel: () => {},
    }
  }
}

const cmp = (a: unknown, b: unknown): number => {
  if (a == null && b == null) return 0
  if (a == null) return -1
  if (b == null) return 1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0
}

class Query implements PromiseLike<{ data: unknown; error: null }> {
  private filters: Filter[] = []
  private orders: { col: string; asc: boolean }[] = []
  private lim: number | null = null
  private singleMode: 'one' | 'maybe' | null = null
  private write: 'insert' | 'update' | 'delete' | 'upsert' | null = null
  private patch: FakeRow = {}
  private conflict: string[] = []
  private payload: FakeRow[] = []
  private unknown: string | null = null
  constructor(private db: FakeDb, private name: string) {}
  /** The column, noted when this table has no such one. */
  private col(c: string): string {
    const cols = this.db.columnsOf?.(this.name)
    if (cols && cols.size > 0 && !cols.has(c.split('->')[0])) this.unknown ??= c
    return c
  }
  private real(r: FakeRow): FakeRow {
    const cols = this.db.columnsOf?.(this.name)
    return cols && cols.size > 0 ? Object.fromEntries(Object.entries(r).filter(([k]) => cols.has(k))) : { ...r }
  }
  select(cols?: string): this { if (cols && !/[*()]/.test(cols)) cols.split(',').forEach(c => this.col(c.trim())); return this }
  // An insert or upsert is kept and answered with its rows (ids filled in), as PostgREST answers `.select()` after a
  // write: the app's pending-action rail reads the new row's id. Upserts are not merged on a conflict key.
  insert(rows: FakeRow | FakeRow[]): this { this.write = 'insert'; this.payload = (Array.isArray(rows) ? rows : [rows]).map(r => ({ id: `fake-${++idSeq}`, created_at: new Date().toISOString(), ...r })); return this }
  upsert(rows: FakeRow | FakeRow[], opts: { onConflict?: string } = {}): this {
    this.insert(rows)
    if (this.db.applyWrites && opts.onConflict) { this.write = 'upsert'; this.conflict = opts.onConflict.split(','); this.payload = (Array.isArray(rows) ? rows : [rows]).map(r => ({ ...r })) }
    return this
  }
  update(patch: FakeRow = {}): this { this.write = 'update'; this.patch = patch; return this }
  delete(): this { this.write = 'delete'; return this }
  eq(c: string, v: unknown): this { this.col(c); this.filters.push(r => r[c] === v); return this }
  neq(c: string, v: unknown): this { this.col(c); this.filters.push(r => r[c] !== v); return this }
  lt(c: string, v: unknown): this { this.col(c); this.filters.push(r => cmp(r[c], v) < 0); return this }
  lte(c: string, v: unknown): this { this.col(c); this.filters.push(r => cmp(r[c], v) <= 0); return this }
  gt(c: string, v: unknown): this { this.col(c); this.filters.push(r => cmp(r[c], v) > 0); return this }
  gte(c: string, v: unknown): this { this.col(c); this.filters.push(r => cmp(r[c], v) >= 0); return this }
  in(c: string, vs: unknown[]): this { this.col(c); this.filters.push(r => vs.includes(r[c])); return this }
  is(c: string, v: unknown): this { this.col(c); this.filters.push(r => (r[c] ?? null) === v); return this }
  not(): this { return this }
  or(): this { return this }
  filter(): this { return this }
  match(o: Record<string, unknown>): this { for (const [k, v] of Object.entries(o)) this.eq(k, v); return this }
  order(col: string, opts: { ascending?: boolean } = {}): this { this.col(col); this.orders.push({ col, asc: opts.ascending !== false }); return this }
  limit(n: number): this { this.lim = n; return this }
  range(a: number, b: number): this { this.lim = b - a + 1; return this }
  maybeSingle(): this { this.singleMode = 'maybe'; return this }
  single(): this { this.singleMode = 'one'; return this }
  abortSignal(): this { return this }
  private run(): { data: unknown; error: null } {
    this.db.reads++
    if (this.unknown) return { data: null, error: { code: '42703', message: `column ${this.name}.${this.unknown} does not exist` } as unknown as null }
    if (this.db.applyWrites && this.write === 'insert' && this.name === 'coach_notifications_sent') {
      const same = (a: FakeRow, b: FakeRow) => ['user_id', 'sent_on', 'moment'].every(k => a[k] === b[k])
      if (this.payload.some(p => this.db.table(this.name).some(r => same(r, p)))) return { data: null, error: { code: '23505', message: 'duplicate key' } as unknown as null }
    }
    if (this.write === 'upsert') {
      for (const p of this.payload) {
        const held = this.db.table(this.name).find(r => this.conflict.every(k => r[k] === p[k]))
        if (held) Object.assign(held, p)
        else this.db.table(this.name).push({ id: `fake-${++idSeq}`, ...p })
      }
      return { data: null, error: null }
    }
    if (this.write === 'insert') {
      if (this.name !== 'exercise_set_logs') this.db.table(this.name).push(...this.payload) // the simulator writes its own sets
      const rows = this.payload.map(r => ({ ...r }))
      return { data: this.singleMode ? rows[0] ?? null : rows, error: null }
    }
    if (this.write) {
      if (this.db.applyWrites) {
        const hit = (r: FakeRow) => this.filters.every(f => f(r))
        if (this.write === 'update') for (const r of this.db.table(this.name).filter(hit)) Object.assign(r, JSON.parse(JSON.stringify(this.patch)) as FakeRow)
        else this.db.tables.set(this.name, this.db.table(this.name).filter(r => !hit(r)))
      }
      return { data: null, error: null }
    }
    let rows = this.db.table(this.name).filter(r => this.filters.every(f => f(r)))
    for (const o of [...this.orders].reverse()) rows = [...rows].sort((a, b) => (o.asc ? 1 : -1) * cmp(a[o.col], b[o.col]))
    if (this.lim != null) rows = rows.slice(0, this.lim)
    if (this.singleMode) return { data: rows[0] ? this.real(rows[0]) : null, error: null }
    return { data: rows.map(r => this.real(r)), error: null }
  }
  then<T1 = { data: unknown; error: null }, T2 = never>(ok?: ((v: { data: unknown; error: null }) => T1 | PromiseLike<T1>) | null, bad?: ((e: unknown) => T2 | PromiseLike<T2>) | null): PromiseLike<T1 | T2> {
    return Promise.resolve(this.run()).then(ok, bad)
  }
}

/**
 * A localStorage for plain Node, so the app's dev clock (getAppNow reads its override from localStorage) can stand on
 * the simulated date: generation dates a plan from "now", and pregnancy weeks, layoffs and blocks are read from it.
 */
export function installMemoryStorage(): void {
  const g = globalThis as unknown as { localStorage?: unknown }
  if (g.localStorage) return
  const m = new Map<string, string>()
  g.localStorage = {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { m.set(k, String(v)) },
    removeItem: (k: string) => { m.delete(k) },
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() { return m.size },
  }
}
