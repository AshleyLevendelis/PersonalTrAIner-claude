import { anchorNowMs } from './anchor.mjs'
// ---------------------------------------------------------------------------
// An in-memory stand-in for the Supabase client, for driving the REAL screens
// in a browser.
//
// WHY. The tour's targets live inside Dashboard, NutritionDisplay, MealPlan,
// WeekContextRow, SetGrid, ToolsTab and BottomTabBar, and most of those load
// their own data in a useEffect. Without a client they sit in their loading
// state forever — and a tour that spotlights a skeleton looks like it works.
// `*.supabase.co` is unreachable from the sandbox, so the choice is a fake or
// no real screens at all.
//
// It goes in through src/lib/supabase.ts's OWN test seam
// (`setSupabaseClient`), the one test-logging-roundtrip.ts already uses —
// not a vite alias — so nothing about the app's module graph changes for the
// harness. The app under test is the app.
//
// The query-builder surface is copied from the fakes those scripts already
// carry, minus their schema-specific constraint checks: those exist to prove
// writes are rejected correctly, which is not what this is for. Reads are
// what matter here.
// ---------------------------------------------------------------------------

export type Row = Record<string, unknown>
export type Db = Record<string, Row[]>

const cmp = (a: unknown, b: unknown): number =>
  a === b ? 0 : (a as never) < (b as never) ? -1 : 1

/**
 * Milliseconds to hold every read before answering — `?slow=800` in the URL.
 *
 * Added 7 Sep 2026. The fake answered in the same microtask, which is fine for
 * "does this screen render" and useless for the whole class of bug Ashley
 * reported from her phone: the chat announcing a rest day because the plan had
 * not arrived, and Home blank for seconds on a tab switch. Both are about the
 * window BEFORE the data lands, and a fake with no window has no way to show
 * one.
 *
 * Zero by default, so every existing harness run is unchanged.
 */
const SLOW_MS = (() => {
  try {
    const n = Number(new URLSearchParams(location.search).get('slow'))
    return Number.isFinite(n) && n > 0 ? Math.min(n, 10_000) : 0
  } catch {
    return 0
  }
})()

/**
 * A CONNECTION THAT IS UP BUT DEAD — `window.__netDown = true`, or `?netdown=1`
 * to start that way. Added 9 Oct 2026 for H20.
 *
 * Every request, read or write, comes back the way the real client reports a
 * dead network: RESOLVED, with `{ data: null, error }` and an empty `code` —
 * not thrown (postgrest-js, read in the installed package). `navigator.onLine`
 * is left alone on purpose: the bug is the case where the browser never learns
 * it is offline, so the app's `online`/`offline` guards cannot help.
 *
 * Until this existed the fake always answered, and that is why no driver had
 * ever seen a logged set read back as "0 logged": a fake that cannot fail a
 * read cannot show what a failed read does to the screen. Off by default, so
 * every existing run is unchanged. Combine with `?slow=` for the seconds a real
 * dead read takes to give up.
 */
const NET_DOWN_AT_START = (() => {
  try { return new URLSearchParams(location.search).get('netdown') === '1' } catch { return false }
})()
if (NET_DOWN_AT_START) (window as unknown as { __netDown?: boolean }).__netDown = true
const netDown = () => (window as unknown as { __netDown?: boolean }).__netDown === true
// ONE TABLE'S READS FAIL, the rest answer (8 Nov 2026) — `?fail-read=daily_metrics`. A connection that drops part of
// a burst of reads is the case a whole-network switch cannot show: the weigh-ins unread while the profile and the
// targets answered is what turned a blip into a saved, announced target move.
const FAIL_READ = (() => {
  try { return new Set((new URLSearchParams(location.search).get('fail-read') ?? '').split(',').filter(Boolean)) } catch { return new Set<string>() }
})()
const DEAD = () => ({ data: null, error: { message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' } })

/**
 * THE COLUMNS POSTGRES HOLDS AS WHOLE NUMBERS — and refuses anything else for.
 *
 * WHY, 9 Oct 2026 (the test log's M21). The favourite heart had never saved a
 * real meal: it wrote the meal's protein, carbs and fat with one decimal
 * (46.6) into `integer` columns, and PostgREST does not round — it rejects the
 * row (22P02, "invalid input syntax for type integer"). Every check of the
 * heart ran against this fake, which took 46.6 without a word, so the browser
 * driver showed a heart filling in while the real one did nothing. "A fake
 * must fill what the database fills" has a twin: A FAKE MUST REFUSE WHAT THE
 * DATABASE REFUSES, or the whole class is invisible.
 *
 * Read off supabase/migrations (every `integer`/`smallint`/`bigint` column of
 * a CREATE TABLE or an ADD COLUMN) and written out here, because this file is
 * bundled for the browser and cannot read SQL. test:meal-favourite section 9
 * re-derives the list from the migrations and fails when the two differ, so a
 * new integer column cannot be forgotten.
 *
 * Only NUMBERS are judged. null is allowed (nullability is a different
 * constraint), and a whole number is allowed whatever its size.
 */
export const INTEGER_COLUMNS: Record<string, readonly string[]> = {
  ai_usage_daily: ['requests'],
  cardio_logs: ['active_kcal', 'avg_heart_rate', 'duration_minutes', 'intensity_rpe', 'max_heart_rate', 'steps'],
  coach_reply_reports: ['github_issue'],
  coach_moment_facts: ['streak_days', 'protein_target_g', 'week_sessions_done', 'week_sessions_planned'],
  daily_nutrition_targets: ['calculated_bmr', 'calculated_tdee', 'estimated_eee', 'target_calories', 'target_carbs_g', 'target_fats_g', 'target_protein_g'],
  daily_resting_heart_rate: ['bpm'],
  daily_steps: ['steps'],
  exercise_plans: ['sets', 'week_number'],
  exercise_set_logs: ['drop_index', 'reps_completed', 'set_number', 'week_number'],
  favorite_meals: ['calories', 'carbs', 'fat', 'protein', 'times_used'],
  fitness_profiles: ['age', 'cardio_days_per_week', 'daily_step_target', 'meals_per_day', 'running_base_minutes', 'water_target_ml'],
  load_suggestions: ['block_number', 'exercise_index'],
  meal_plan_slots: ['pool_index'],
  meal_plans: ['calories', 'carbs', 'fat', 'protein', 'sub_calories', 'sub_carbs', 'sub_fat', 'sub_protein'],
  mesocycle_weeks: ['block_number', 'week_in_block', 'week_number'],
  nutrition_cache: ['calories', 'carbs', 'fat', 'protein'],
  pending_actions: ['payload_version'],
  report_issue_deletions: ['issue_number'],
  set_logs: ['reps_completed', 'set_number', 'week_number'],
  tester_reports: ['github_issue'],
  water_logs: ['amount_ml'],
  weight_basis_offers: ['applied_from_week'],
  workout_exercises: ['execution_order', 'rest_seconds', 'rpe_target', 'sets', 'tier'],
  workout_logs: ['reps_completed', 'set_number'],
  workout_sessions: ['active_kcal', 'avg_heart_rate', 'duration_minutes', 'effort', 'max_heart_rate', 'week_number'],
}

/**
 * Defaults the real table fills in that a writer then READS BACK and does
 * arithmetic on. One so far: a favourite's `times_used` (DEFAULT 1 in the
 * migration). The heart's second tap adds one to it; with no default here that
 * was `undefined + 1`, and the whole-number check above — correctly — refused
 * the NaN. Found the first time the heart's update path was run at all.
 */
const COLUMN_DEFAULTS: Record<string, Row> = {
  favorite_meals: { times_used: 1 },
}

/**
 * COLUMNS A READER HAS ASKED FOR THAT NO MIGRATION EVER MADE (23 Dec 2026). The coach's turn filtered exercise_set_logs by
 * `date`; a set's day is its session's. Every fixture row carried one, so every driver passed on a read the live database
 * refuses (42703), and the coach would never have spoken in the app. Refused here, and stripped from what is read back.
 * test:coach-app holds this list against the migrations.
 */
export const NOT_A_COLUMN: Record<string, readonly string[]> = {
  exercise_set_logs: ['date'],
}

/**
 * TABLE CHECK RULES THE APP HAS ALREADY TRIPPED, refused here as Postgres
 * refuses them (23514). One so far, and it is why this exists: user_goals'
 * "an active measurable goal has a baseline, its date AND a target"
 * (20260806090000_create_memory_and_goals.sql). On 7 Nov 2026 a bench goal
 * with no target was refused by the real table and Apply looked dead; a fake
 * that stored it anyway could never have shown that. test:goal-ask reads the
 * migration's CHECK and fails if it stops saying this.
 */
export const ROW_CHECKS: Record<string, (row: Row) => string | null> = {
  user_goals: r => (r.status !== 'active' || r.trackable === 'directional'
    || (r.baseline_value != null && r.baseline_captured_at != null && r.target_value != null))
    ? null : 'user_goals_check',
}

/** The first value in `row` that an integer column would refuse, or null. */
export function integerViolation(tableName: string, row: Row): { column: string; value: number } | null {
  for (const column of INTEGER_COLUMNS[tableName] ?? []) {
    const value = row[column]
    if (typeof value === 'number' && !Number.isInteger(value)) return { column, value }
  }
  return null
}

/** Every write this fake refused for a non-integer, so a driver can ask "did anything else trip?" (window.__intRejects). */
const rejectAsPostgres = (tableName: string, v: { column: string; value: number }) => {
  try {
    const w = window as unknown as { __intRejects?: { table: string; column: string; value: number }[] }
    ;(w.__intRejects ??= []).push({ table: tableName, ...v })
  } catch { /* no window: a logic gate is calling this directly */ }
  return { data: null, error: { code: '22P02', message: `invalid input syntax for type integer: "${v.value}"`, details: null, hint: null } }
}

/**
 * `opts` is for app-boot.tsx (31 Oct 2026), the one page that boots the whole App: a signed-in session for
 * ensureSignedIn, and a per-client delay so the fixture can be laid down with none and then read with ?slow.
 * Every other page passes nothing and gets exactly what it always got.
 */
function authCall(name: string, args: Record<string, unknown>): void {
  try {
    const was = JSON.parse(sessionStorage.getItem('__fakeAuthCalls') ?? '[]') as unknown[]
    sessionStorage.setItem('__fakeAuthCalls', JSON.stringify([...was, { name, ...args }]))
  } catch { /* a page with no storage records nothing */ }
}

/** What jsonb does to a stored value: nested keys re-ordered, shorter first, then bytewise. The row's own columns keep theirs. */
const jsonb = (v: unknown): unknown => Array.isArray(v) ? v.map(jsonb)
  : v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype
    ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, jsonb(x)]))
    : v
const asJsonb = (r: Row): Row => Object.fromEntries(Object.entries(r ?? {}).map(([k, v]) => [k, jsonb(v)]))

export function makeFakeSupabase(db: Db, opts: { session?: { user: { id: string; email: string | null; new_email?: string | null } }; slowMs?: number; alwaysUp?: boolean; confirmEmail?: boolean } = {}) {
  const down = () => !opts.alwaysUp && netDown()
  const slowMs = opts.slowMs ?? SLOW_MS
  // A DRIVER MAY SLOW ONE TABLE (window.__slowTables = { meal_events: 4000 }): the device check of 29 Nov 2026 saw
  // the meal circle wait seconds for a slow read, which a page-wide delay cannot isolate.
  const tableMs = (name?: string) => (name ? Number((globalThis as unknown as { __slowTables?: Record<string, number> }).__slowTables?.[name] ?? 0) : 0)
  const wait = (name?: string) => { const ms = slowMs + tableMs(name); return ms > 0 ? new Promise<void>(r => setTimeout(r, ms)) : Promise.resolve() }
  const table = (name: string) => (db[name] ??= [])
  // WHOSE PHONES (23 Dec 2026, verify:sign-out-push): on a page that says who is signed in, a row among the phones that
  // said yes is read, changed and deleted by its profile's owner only, as the policies have it (owns_profile). Without
  // this the next person on a phone could see the last one's row, which no real server shows them.
  const mine = (name: string) => (r: Row) => name !== 'push_subscriptions' || opts.alwaysUp || !opts.session
    || (db.fitness_profiles ?? []).some(p => p.id === r.user_id && p.owner_id === opts.session!.user.id)

  const from = (name: string) => {
    let op: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select'
    let payload: Row[] = []
    let updateObj: Row = {}
    let onConflict: string[] | null = null
    let single = false
    let limitN: number | null = null
    let wantCount = false
    let returning = false
    const filters: ((r: Row) => boolean)[] = [mine(name)]
    const orders: [string, boolean][] = []
    /** The first column asked for that the table does not have. */
    let unknown: string | null = null
    const asks = (c: string) => { if (NOT_A_COLUMN[name]?.includes(c)) unknown ??= c }
    const asStored = (r: Row): Row => (NOT_A_COLUMN[name] ? Object.fromEntries(Object.entries(r).filter(([k]) => !NOT_A_COLUMN[name].includes(k))) : { ...r })

    const exec = () => {
      if (down()) return DEAD()
      // KEYS COME BACK IN THE DATABASE'S ORDER, NOT THE WRITER'S (2 Jan 2027, his "my session won't move"): a fake that
      // kept the writer's order let every dated move in the chat pass here and fail on his phone.
      payload = payload.map(asJsonb)
      updateObj = asJsonb(updateObj)
      if (unknown) return { data: null, error: { code: '42703', message: `column ${name}.${unknown} does not exist`, details: null, hint: null } }
      // ...or from a moment a driver chooses: `window.__failRead = table => boolean`, asked on every read.
      const failRead = (window as unknown as { __failRead?: (t: string) => boolean }).__failRead
      if (!opts.alwaysUp && op === 'select' && (FAIL_READ.has(name) || failRead?.(name) === true)) return DEAD()
      const rows0 = table(name)
      // A WRITE A DRIVER WANTS TO FAIL. Opt-in: a driver sets window.__failWrite
      // to a predicate over (table, operation, row); nothing sets it by
      // default, so every other run is unchanged. It is how a half-saved swap
      // is proved put back, which no happy path can show.
      const failWrite = (window as unknown as { __failWrite?: (t: string, o: string, r: Row) => boolean }).__failWrite
      // (`window.__failCode = '23514'` for a plain refusal; without it the failure reads as a lost connection.)
      const failCode = (window as unknown as { __failCode?: string }).__failCode ?? '08006'
      // UPDATES TOO (27 Oct 2026): every day flag (rest, missed, moved, swapped) is an update of an existing row, so a
      // fake that could only fail inserts could never show an Undo that did not save.
      if (failWrite && (op === 'insert' || op === 'upsert' || op === 'delete' || op === 'update') && (op === 'delete' ? failWrite(name, op, {}) : op === 'update' ? failWrite(name, op, updateObj) : payload.some(r => failWrite(name, op, r)))) {
        return { data: null, error: { code: failCode, message: 'simulated write failure' } }
      }
      // A COLUMN THE DATABASE HAS NOT GOT YET (11 Nov 2026). Opt-in: a driver sets window.__missingColumns to the
      // names; a write naming one is refused the way PostgREST refuses it (missing-column.ts), so a screen's "not
      // switched on yet" path can be driven. Nothing sets it by default.
      const missing = (window as unknown as { __missingColumns?: string[] }).__missingColumns
      if (missing?.length) {
        const named = (op === 'insert' || op === 'upsert' ? payload : op === 'update' ? [updateObj] : []).flatMap(r => Object.keys(r ?? {})).find(k => missing.includes(k))
        if (named) return { data: null, error: { code: 'PGRST204', message: `Could not find the '${named}' column of '${name}' in the schema cache`, details: null, hint: null } }
      }
      // A DECIMAL IN A WHOLE-NUMBER COLUMN IS REFUSED, AS POSTGRES REFUSES IT
      // (INTEGER_COLUMNS above). Before anything is stored: a rejected insert
      // leaves no row, and a rejected update changes none.
      for (const row of op === 'insert' || op === 'upsert' ? payload : op === 'update' ? [updateObj] : []) {
        const bad = integerViolation(name, row)
        if (bad) return rejectAsPostgres(name, bad)
      }
      for (const row of op === 'insert' || op === 'upsert' ? payload : []) {
        const broke = ROW_CHECKS[name]?.(row)
        if (broke) return { data: null, error: { code: '23514', message: `new row for relation "${name}" violates check constraint "${broke}"`, details: null, hint: null } }
      }
      // THE ONE-OPEN-OFFER INDEX, AS POSTGRES HAS IT (idx_pending_actions_scope_key_open, 8 Nov 2026). Without it the
      // fake let two open offers for one thing coexist, so no driver could see the chat show the OLD offer again when a
      // different one was asked for: on the real database the second insert is refused with 23505.
      if (name === 'pending_actions' && op === 'insert') {
        const open = (r: Row) => ['pending', 'claimed', 'executing'].includes(String(r.status))
        for (const raw of payload) {
          if (open(raw) && rows0.some(r => open(r) && r.profile_id === raw.profile_id && r.scope_key === raw.scope_key)) {
            return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "idx_pending_actions_scope_key_open"', details: null, hint: null } }
          }
        }
      }
      // ONE MESSAGE OF A KIND A DAY (coach_notifications_sent_one_moment_a_day, 4 Nov 2026): what stops the chat and the
      // phone both saying it (coach-app.ts reserves before it writes).
      if (name === 'coach_notifications_sent' && op === 'insert') {
        for (const raw of payload) {
          if (rows0.some(r => r.user_id === raw.user_id && r.sent_on === raw.sent_on && r.moment === raw.moment)) {
            return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "coach_notifications_sent_one_moment_a_day"', details: null, hint: null } }
          }
        }
      }
      // ONE SESSION A DAY, AS POSTGRES HAS IT (unique_profile_date_session, 10 Nov 2026). Without it two writers that
      // both found no row for a date (the set queue and a finish retried as the signal came back) each inserted one,
      // and every later `.maybeSingle()` on that day failed for good: a duplicate the real database refuses.
      if (name === 'workout_sessions' && op === 'insert') {
        for (const raw of payload) {
          if (rows0.some(r => r.profile_id === raw.profile_id && r.date === raw.date)) {
            return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "unique_profile_date_session"', details: null, hint: null } }
          }
        }
      }
      if (name === 'push_subscriptions' && (op === 'insert' || op === 'upsert')) {
        const theirs = payload.some(r => !mine(name)(r) || rows0.some(o => o.endpoint === r.endpoint && !mine(name)(o)))
        if (theirs) return { data: null, error: { code: '42501', message: 'new row violates row-level security policy for table "push_subscriptions"', details: null, hint: null } }
      }
      if (op === 'insert' || op === 'upsert') {
        // RETURN THE STORED ROWS, not the payload. The payload has no `id` —
        // Postgres generates it — so returning it made `.insert().select()
        // .single()` hand back a row with no id, and every caller that needs
        // one silently gave up. That is what made the tour's gated set stop
        // look like a tour bug: the ✓ was tapped, saveSet could not resolve
        // its workout_sessions id, nothing saved, and the tour sat waiting
        // for an attribute that was never going to clear.
        const stored: Row[] = []
        // A set written without its drop marker is a set (Postgres fills in 0), so it meets the row that says 0.
        const keyOf = (r: Row, c: string) => r[c] ?? (c === 'drop_index' ? 0 : undefined)
        for (const raw of payload) {
          const existing = onConflict ? rows0.find(r => onConflict!.every(c => keyOf(r, c) === keyOf(raw, c))) : undefined
          if (existing) { Object.assign(existing, raw); stored.push(existing) }
          // AND `created_at`, which Postgres also fills in. Found 27 Sep 2026:
          // a grocery row synced here with no created_at, the store's read
          // sorts on it, and the sort threw — so the list read back EMPTY
          // while the table held every row. Read off the harness's one clock,
          // not the machine's, so a run gives the same answer on a Tuesday.
          // A DRIVER MAY CHOOSE ONE INPUT OF A NEW ROW (9 Oct 2026):
          // `window.__rowPatch = { pending_actions: () => ({ expires_at }) }`.
          // An offer's window is ten real minutes and no driver can wait that
          // long; this lets one be made eight seconds from its end, so the
          // card's OWN timer is what is watched. Opt-in, applied to inserts
          // only, and absent on every run that does not set it.
          // ...AND THE COLUMN DEFAULTS A WRITER RELIES ON (COLUMN_DEFAULTS below).
          else {
            const patch = (window as unknown as { __rowPatch?: Record<string, (row: Row) => Row> }).__rowPatch?.[name]
            const row = { id: crypto.randomUUID(), created_at: new Date(anchorNowMs()).toISOString(), ...(COLUMN_DEFAULTS[name] ?? {}), ...raw, ...(patch ? patch(raw) : {}) }
            rows0.push(row); stored.push(row)
          }
        }
        const out = stored.map(r => ({ ...r }))
        return { data: single ? (out[0] ?? null) : out, error: null }
      }
      if (op === 'update') {
        // RETURN THE UPDATED ROWS — the same lesson the insert branch above
        // learned, one operation later, and it cost more.
        //
        // FOUND 15 Sep 2026 while writing the first driver that ever tapped
        // Apply on a coach proposal. `data: null` made
        // `.update().select().maybeSingle()` answer null, and
        // claimPendingAction reads exactly that to decide who won the claim:
        //   if (error || !data) return { outcome: 'already_resolved' }
        // So every confirm in this harness wrote status='claimed' to the row
        // and then returned 'already_resolved' to its caller, which returns
        // early. The card stayed on screen, nothing executed, and no error was
        // raised anywhere.
        //
        // WHAT THAT MEANS FOR EVERY DRIVER BEFORE THIS ONE: not one of them
        // could have confirmed a proposal, so "the coach's confirm path works"
        // was never proven on a real screen — the chat drivers all stop at the
        // card. That is not a fact about this change; it is a hole in what the
        // harness was able to prove at all.
        const hit: Row[] = []
        for (const r of rows0) if (filters.every(f => f(r))) { Object.assign(r, updateObj); hit.push(r) }
        const out = hit.map(r => ({ ...r }))
        return { data: single ? (out[0] ?? null) : out, error: null }
      }
      if (op === 'delete') {
        // ...and the deleted rows, when they were asked for (`.delete().select()`), as PostgREST answers.
        const out = returning ? rows0.filter(r => filters.every(f => f(r))).map(r => ({ ...r })) : null
        db[name] = rows0.filter(r => !filters.every(f => f(r)))
        return { data: single && out ? (out[0] ?? null) : out, error: null }
      }
      let rows = rows0.filter(r => filters.every(f => f(r)))
      for (const [col, asc] of [...orders].reverse()) {
        rows = [...rows].sort((a, b) => (asc ? 1 : -1) * cmp(a[col], b[col]))
      }
      // The MATCHING row count, before the limit — which is what
      // `{ count: 'exact' }` means and what the fake silently omitted until
      // 7 Sep 2026. loadChatHistory reads it to decide whether this is a
      // brand-new account, so an absent count made every seeded conversation
      // look like a first-ever chat, and every feature gated on "they have
      // talked to the coach before" was unreachable in the harness.
      const total = rows.length
      if (limitN != null) rows = rows.slice(0, limitN)
      return {
        data: single ? (rows[0] ? asStored(rows[0]) : null) : rows.map(asStored),
        error: null,
        ...(wantCount ? { count: total } : {}),
      }
    }

    const api: Record<string, unknown> = {
      select: (cols?: string, opts?: { count?: string }) => { returning = true; if (cols && !/[*()]/.test(cols)) cols.split(',').forEach(c => asks(c.trim())); if (opts?.count) wantCount = true; return api },
      insert: (rows: Row | Row[]) => { op = 'insert'; payload = Array.isArray(rows) ? rows : [rows]; return api },
      upsert: (rows: Row | Row[], opts?: { onConflict?: string }) => {
        op = 'upsert'; payload = Array.isArray(rows) ? rows : [rows]
        onConflict = opts?.onConflict ? opts.onConflict.split(',') : null
        return api
      },
      update: (obj: Row) => { op = 'update'; updateObj = obj; return api },
      delete: () => { op = 'delete'; return api },
      eq: (c: string, v: unknown) => { asks(c); filters.push(r => r[c] === v); return api },
      neq: (c: string, v: unknown) => { asks(c); filters.push(r => r[c] !== v); return api },
      gt: (c: string, v: unknown) => { asks(c); filters.push(r => cmp(r[c], v) > 0); return api },
      gte: (c: string, v: unknown) => { asks(c); filters.push(r => cmp(r[c], v) >= 0); return api },
      lt: (c: string, v: unknown) => { asks(c); filters.push(r => cmp(r[c], v) < 0); return api },
      lte: (c: string, v: unknown) => { asks(c); filters.push(r => cmp(r[c], v) <= 0); return api },
      is: (c: string, v: unknown) => { filters.push(r => (r[c] ?? null) === v); return api },
      // `.not('felt', 'is', null)` — session-feel.ts's answered-sessions query.
      // Absent until 7 Sep 2026, so that query threw, loadFeelContext's
      // .catch(() => {}) swallowed it, and feelContext stayed null forever:
      // every screen that waits for it (the opener, and now coach-nudge.ts)
      // sat waiting on a fake that could not answer.
      not: (c: string, op: string, v: unknown) => {
        filters.push(r => (op === 'is' ? (r[c] ?? null) !== v : r[c] !== v))
        return api
      },
      in: (c: string, vs: unknown[]) => { filters.push(r => vs.includes(r[c])); return api },
      // SQL LIKE — `%` any run, `_` one character, everything else literal.
      // Missing until 9 Oct 2026, so the one production query that uses it
      // (sweepStaleForTarget, after a tap-swap) threw here and read as "that
      // swap didn't save": a fake must answer what the database answers.
      like: (c: string, pattern: string) => {
        const re = new RegExp('^' + pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$')
        filters.push(r => typeof r[c] === 'string' && re.test(r[c] as string))
        return api
      },
      match: (obj: Row) => { for (const [c, v] of Object.entries(obj)) filters.push(r => r[c] === v); return api },
      order: (c: string, opts?: { ascending?: boolean }) => { asks(c); orders.push([c, opts?.ascending !== false]); return api },
      limit: (n: number) => { limitN = n; return api },
      maybeSingle: () => { single = true; return api },
      single: () => { single = true; return api },
      then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
        wait(name).then(() => resolve(exec()), reject),
    }
    return api
  }

  return {
    from,
    // Nothing in the tour path uses these, but a component reaching for one
    // should get a shape rather than a crash that reads like a tour bug.
    /**
     * THE EXERCISE CLIPS (2 Jan 2027). Served only when a page asks (`?demos=1`), from the driver's own temporary folder at
     * /__demo/, and answering as storage does: a file it has not got is a 404 with a status, a lost signal an error without
     * one. Every file asked for is kept in window.__demoAsked. Without `?demos=1` the bucket is there and empty.
     */
    storage: {
      from: (bucket: string) => ({
        download: async (path: string) => {
          const w = window as unknown as { __demoAsked?: string[] }
          ;(w.__demoAsked ??= []).push(`${bucket}/${path}`)
          const notHere = { data: null, error: { name: 'StorageApiError', status: 404, statusCode: '404', message: 'Object not found' } }
          const lost = { data: null, error: { name: 'StorageUnknownError', message: 'Failed to fetch' } }
          if (down()) return lost
          if (!new URLSearchParams(location.search).has('demos') || bucket !== 'exercise-demos') return notHere
          try {
            const r = await fetch(`/__demo/${path}`)
            return r.ok ? { data: await r.blob(), error: null } : notHere
          } catch { return lost }
        },
      }),
    },
    auth: {
      getUser: async () => ({ data: { user: opts.session?.user ?? null }, error: null }),
      // Read from the phone, no round trip, as the real client does while its token is fresh.
      // (Signed in on the clips' pages: storage's "not here" is only believed from someone signed in, exercise-demos.ts.)
      getSession: async () => ({ data: { session: opts.session ?? (new URLSearchParams(location.search).has('demos') ? { user: { id: 'harness', email: null } } : null) }, error: null }),
      signInAnonymously: async () => (await wait(), { data: { user: opts.session?.user ?? null }, error: null }),
      // The Account row (20 Nov 2026). A project that asks for the address to be confirmed holds it as new_email
      // until the link is tapped; one that does not sets email at once. Writes into the session's own user, so a
      // later getUser reads what the save did, as the real client does.
      updateUser: async (attrs: { email?: string; password?: string }, options?: { emailRedirectTo?: string }) => {
        await wait()
        const user = opts.session?.user
        if (!user) return { data: { user: null }, error: { message: 'Auth session missing!' } }
        if (attrs.email) { if (opts.confirmEmail) user.new_email = attrs.email; else user.email = attrs.email }
        ;(window as unknown as { __authWrites?: unknown[] }).__authWrites = [...((window as unknown as { __authWrites?: unknown[] }).__authWrites ?? []), attrs]
        authCall('updateUser', { ...attrs, ...(options?.emailRedirectTo ? { redirect: options.emailRedirectTo } : {}) })
        return { data: { user }, error: null }
      },
      // The rest of an account (23 Nov 2026). Each call is recorded in sessionStorage, which a sign-out's fresh load
      // keeps, so a driver can read what the screen asked for after the page has reloaded.
      resend: async (args: { type: string; email: string; options?: { emailRedirectTo?: string } }) => {
        await wait(); authCall('resend', { type: args.type, email: args.email, redirect: args.options?.emailRedirectTo ?? null })
        return { data: {}, error: null }
      },
      resetPasswordForEmail: async (email: string, options?: { redirectTo?: string }) => {
        await wait(); authCall('resetPasswordForEmail', { email, redirect: options?.redirectTo ?? null })
        return { data: {}, error: null }
      },
      signOut: async (args?: { scope?: string }) => {
        // With no signal the real client keeps the login and says so.
        if (down()) return { error: { message: 'Failed to fetch' } }
        await wait(); authCall('signOut', { scope: args?.scope ?? null })
        return { error: null }
      },
      signInWithPassword: async (args: { email: string; password: string }) => {
        await wait(); authCall('signInWithPassword', { email: args.email })
        return args.password === 'right-password'
          ? { data: { user: { id: 'u2', email: args.email } }, error: null }
          : { data: { user: null }, error: { message: 'Invalid login credentials' } }
      },
    },
    // claim_profile and friends: one round trip, "yes".
    rpc: async () => (await wait(), down() ? DEAD() : { data: true, error: null }),
    functions: { invoke: async () => ({ data: null, error: null }) },
    channel: () => ({ on: () => ({ subscribe: () => ({}) }), subscribe: () => ({}) }),
    removeChannel: () => {},
  }
}
