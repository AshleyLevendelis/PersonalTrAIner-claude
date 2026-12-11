/**
 * test:meal-day-move — swapping a meal with another day's (29 Sep 2026).
 *
 * Ashley: "Moving a meal to another day. Neither the screen nor the coach can
 * do this yet." Her ruling on what happens to the day the meal leaves, from
 * three options: THEY SWAP PLACES (over a fresh dinner for the emptied day and
 * over eating the same dish on both).
 *
 * verify:meal-day-move and verify:chat-day-move drive the screen and the
 * coach. This holds what a screen cannot show:
 *   1. the builder: two dishes trade places, and the card is read off a trial
 *      that IS the week the screen will serve;
 *   2. every refusal, in the phrasebook's own words;
 *   3. THE CARD TELLS THE TRUTH ABOUT THE REST OF THE WEEK: every other meal
 *      that changes, with the reason, against an independent diff;
 *   4. a day is warned about only when the move took it off target;
 *   5. the shopping list: said when stale, said when unreadable;
 *   6. a meal already eaten cannot move, and an unreadable ledger refuses;
 *   7. the days as they are named (today, tomorrow, a weekday, a date);
 *   8. the write: both picks or neither, put back when the second fails;
 *   9. the confirm only writes the swap the card described;
 *  10. the wiring: hook, App, sheet, coach client, coach, parity list.
 */
process.env.TZ = 'Europe/London'

import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const strip = (x: string) => x.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
const read = (p: string) => strip(readFileSync(join(ROOT, p), 'utf8'))

// --- Environment shims --------------------------------------------------------
const storeMap = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => storeMap.get(k) ?? null,
    setItem: (k: string, v: string) => { storeMap.set(k, String(v)) },
    removeItem: (k: string) => { storeMap.delete(k) },
    clear: () => { storeMap.clear() },
  },
  configurable: true,
})
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })

// --- Fake Supabase: just meal_plan_picks, with failures we can aim -------------
type Row = Record<string, unknown>
const db: Record<string, Row[]> = { meal_plan_picks: [], meal_plan_slots: [] }
/** Fail an upsert when this returns true for the row being written. */
let failUpsertWhen: ((row: Row) => boolean) | null = null
/** Fail an insert into the options when this returns true for the row being added. */
let failInsertWhen: ((row: Row) => boolean) | null = null
let failDeletes = false
const writes: string[] = []
function fakeFrom(table: string) {
  const filters: ((r: Row) => boolean)[] = []
  let op: 'select' | 'upsert' | 'delete' | 'insert' = 'select'
  let payload: Row[] = []
  let onConflict: string[] | null = null
  let orderBy: { col: string; asc: boolean } | null = null
  let limitN: number | null = null
  const exec = () => {
    db[table] ??= []
    if (op === 'insert') {
      if (failInsertWhen && payload.some(failInsertWhen)) return { data: null, error: { code: '08006', message: 'connection failure' } }
      for (const raw of payload) { writes.push(`insert ${table}/${raw.slot}/${raw.name}`); db[table].push({ ...raw }) }
      return { data: null, error: null }
    }
    if (op === 'upsert') {
      if (failUpsertWhen && payload.some(failUpsertWhen)) return { data: null, error: { code: '08006', message: 'connection failure' } }
      for (const raw of payload) {
        writes.push(`upsert ${raw.date}/${raw.slot}=${raw.meal_name}`)
        const existing = onConflict ? db[table].find(r => onConflict!.every(c => r[c] === raw[c])) : undefined
        if (existing) Object.assign(existing, raw)
        else db[table].push({ ...raw })
      }
      return { data: null, error: null }
    }
    if (op === 'delete') {
      if (failDeletes) return { data: null, error: { code: '08006', message: 'connection failure' } }
      db[table] = db[table].filter(r => !filters.every(f => f(r)))
      writes.push('delete')
      return { data: null, error: null }
    }
    let rows = db[table].filter(r => filters.every(f => f(r))).map(r => ({ ...r }))
    if (orderBy) rows = rows.sort((x, y) => ((x[orderBy!.col] as number) - (y[orderBy!.col] as number)) * (orderBy!.asc ? 1 : -1))
    if (limitN !== null) rows = rows.slice(0, limitN)
    return { data: rows, error: null }
  }
  const api: Record<string, unknown> = {
    select: () => api,
    upsert: (rows: Row | Row[], opts?: { onConflict?: string }) => {
      op = 'upsert'; payload = Array.isArray(rows) ? rows : [rows]
      onConflict = opts?.onConflict ? opts.onConflict.split(',') : null
      return api
    },
    delete: () => { op = 'delete'; return api },
    insert: (rows: Row | Row[]) => { op = 'insert'; payload = Array.isArray(rows) ? rows : [rows]; return api },
    order: (col: string, opts?: { ascending?: boolean }) => { orderBy = { col, asc: opts?.ascending !== false }; return api },
    limit: (n: number) => { limitN = n; return api },
    eq: (c: string, v: unknown) => { filters.push(r => r[c] === v); return api },
    in: (c: string, vs: unknown[]) => { filters.push(r => vs.includes(r[c])); return api },
    then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) => Promise.resolve().then(() => resolve(exec()), reject),
  }
  return api
}

let ran = 0, failed = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failed++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 500)}` : ''}`) }
}

type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack'
type Opt = import('../src/lib/meal-generation').PoolOption

async function main() {
  const { setSupabaseClient } = await import('../src/lib/supabase')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setSupabaseClient({ from: fakeFrom } as any)
  const { datesFrom, buildRotation, serveMealWeek, pinsFromPicks } = await import('../src/lib/meal-rotation')
  const { dayLabel } = await import('../src/lib/day-labels')
  const { computeMealMacros } = await import('../src/lib/food-db')
  const { buildMealDayMoveProposal, sameMealDayMove, isNoticeableResize, describeOtherChanges } = await import('../src/lib/meal-day-move')
  const { executeMealDayMove } = await import('../src/lib/pending-action-executor')
  const { setDevClockOverride } = await import('../src/lib/dev-clock')
  const { DAY_MOVE } = await import('../src/lib/coach-voice')
  const { gradeDay } = await import('../src/lib/meal-day-grade')

  console.log('meal day move — swapping a meal with another day\'s')

  // Dishes whose stored macros ARE their ingredients', as every real option is.
  const dish = (slot: string, name: string, chicken: number, rice: number, oil: number): Opt => {
    const ingredients = [
      { name: 'chicken breast', quantity: chicken, unit: 'g' },
      { name: 'white rice', quantity: rice, unit: 'g' },
      { name: 'olive oil', quantity: oil, unit: 'g' },
    ]
    const c = computeMealMacros(ingredients)
    return { slot, name, ingredients, tags: [], macros: { calories: Math.round(c.kcal), protein: Math.round(c.protein), carbs: Math.round(c.carbs), fat: Math.round(c.fat) } } as Opt
  }
  const sum = (a: { calories: number; protein: number; carbs: number; fat: number }[]) =>
    a.reduce((s, m) => ({ calories: s.calories + m.calories, protein: s.protein + m.protein, carbs: s.carbs + m.carbs, fat: s.fat + m.fat }), { calories: 0, protein: 0, carbs: 0, fat: 0 })

  const pools = {
    breakfast: [dish('breakfast', 'Oats bowl', 60, 150, 8), dish('breakfast', 'Rice porridge', 55, 160, 7), dish('breakfast', 'Egg rice', 65, 140, 9)],
    lunch: [dish('lunch', 'Chicken salad', 150, 200, 12), dish('lunch', 'Rice and greens', 140, 220, 11), dish('lunch', 'Grain bowl', 160, 190, 13)],
    dinner: [dish('dinner', 'Tray bake', 170, 220, 14), dish('dinner', 'Rice pot', 160, 240, 12), dish('dinner', 'Baked chicken', 180, 210, 15)],
  } as unknown as Record<'breakfast' | 'lunch' | 'dinner', Opt[]>
  const targets = sum([pools.breakfast[0].macros, pools.lunch[0].macros, pools.dinner[0].macros])
  const today = '2026-09-27'
  const dates = datesFrom(today, 7)
  const shapeOff = { mealsPerDay: 3, includeSnacks: false, batchCooking: false }
  const shapeOn = { mealsPerDay: 3, includeSnacks: false, batchCooking: true }

  const servingFor = (shape: typeof shapeOff, over: Record<string, unknown> = {}) => {
    const rotation = buildRotation(pools, targets, [], shape)
    return { today, dates, todaysPins: {}, pinsByDate: {}, pools, targets, softLikedFoods: [], shape, rotation, ...over } as Parameters<typeof serveMealWeek>[0]
  }
  const nameOf = (week: ReturnType<typeof serveMealWeek>, i: number, slot: Slot) => week[i].day.chosen[slot]?.name
  type Proposed = ReturnType<typeof buildMealDayMoveProposal>
  /** The proposal when there is one, else null: every check below reads through this, so a refusal FAILS checks instead of skipping them. */
  const okOf = (r: Proposed) => (r.ok ? r : null)
  // A THROW IS A FAILED CHECK, NOT A DEAD GATE: a builder that throws on some
  // input would otherwise end the run early and read as a crash.
  const build = (serving: Parameters<typeof serveMealWeek>[0], args: Record<string, unknown>, extra: { logged?: Slot[] | null; list?: string[] | null } = {}): Proposed => {
    try {
      return buildMealDayMoveProposal({
        profileId: 'p1', rawArgs: args as never, serving,
        loggedTodaySlots: extra.logged === undefined ? [] : extra.logged,
        listDates: extra.list === undefined ? [] : extra.list,
      })
    } catch (err) {
      return { ok: false, reason: `THREW: ${String(err).slice(0, 120)}` }
    }
  }

  // ---------------------------------------------------------------------------
  console.log('\n[1] Two dishes trade places, and the card is the week the screen serves')
  const serving = servingFor(shapeOff)
  const before = serveMealWeek(serving)
  const dinnerA = nameOf(before, 1, 'dinner')!
  const dinnerB = nameOf(before, 2, 'dinner')!
  {
    check('the fixture is under pressure: the two days serve different dinners', dinnerA !== dinnerB, [dinnerA, dinnerB])
    const r = build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] })
    const o = okOf(r)
    check('a swap between two days is proposed', r.ok, r)
    check('the first day is given the second day\'s dinner', o?.payload.legs[0].date === dates[1] && o?.payload.legs[0].name === dinnerB, o?.payload.legs)
    check('...and the second day the first\'s: they swap places, nothing disappears', o?.payload.legs[1].date === dates[2] && o?.payload.legs[1].name === dinnerA, o?.payload.legs)
    check('the two rows name each day\'s meal, before and after',
      o?.diff.rows.length === 2 && o.diff.rows[0].before === dinnerA && o.diff.rows[0].after === dinnerB
      && o.diff.rows[1].before === dinnerB && o.diff.rows[1].after === dinnerA, o?.diff.rows)
    check('the card names the day in each row', /Monday's dinner/.test(o?.diff.rows[0].field ?? '') && /Tuesday's dinner/.test(o?.diff.rows[1].field ?? ''), o?.diff.rows.map(x => x.field))
    // THE TRIAL IS THE REAL THING: pins built the way the app builds them
    // from stored picks, over the same inputs, serve exactly `after`.
    const names = (w: ReturnType<typeof serveMealWeek>) => JSON.stringify(w.map(d => Object.values(d.day.chosen).map(x => x!.name)))
    const real = o ? serveMealWeek({
      ...serving,
      pinsByDate: {
        ...serving.pinsByDate,
        [o.payload.legs[0].date]: pinsFromPicks({ dinner: o.payload.legs[0].name }, pools),
        [o.payload.legs[1].date]: pinsFromPicks({ dinner: o.payload.legs[1].name }, pools),
      },
    }) : []
    check('the week after the swap is exactly the week the card was read off', !!o && names(real) === names(o.after))
    check('...and the two days now serve each other\'s dinner', !!o && nameOf(o.after, 1, 'dinner') === dinnerB && nameOf(o.after, 2, 'dinner') === dinnerA)
    check('the card leads with a question in the coach\'s voice', o?.diff.lead === `Want me to swap Monday's dinner with Tuesday's?`, o?.diff.lead)
    check('the swap is stated in the card\'s own words', o?.diff.implications?.[0]?.text === DAY_MOVE.swapped('dinner', 'Monday', 'Tuesday'), o?.diff.implications?.[0])
    const flipped = okOf(build(serving, { meal_slot: 'dinner', from_date: dates[2], to_date: dates[1] }))
    check('two asks about the same pair share one card, in either order', !!o && o.scopeKey === flipped?.scopeKey, [o?.scopeKey, flipped?.scopeKey])
    check('nothing has been written: planning is a pure read', writes.length === 0, writes)
    // A pick already made for a day is remembered so a failed write can put it back.
    const picked = servingFor(shapeOff, { pinsByDate: { [dates[1]]: { dinner: pools.dinner[2] } }, todaysPins: { lunch: pools.lunch[1] } })
    const rp = build(picked, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[3] })
    check('a day that already had a pick records it as what to put back',
      okOf(rp)?.payload.legs[0].previous === pools.dinner[2].name && okOf(rp)?.payload.legs[1].previous === null, okOf(rp)?.payload.legs ?? rp)
    const rt = build(picked, { meal_slot: 'lunch', from_date: 'today', to_date: dates[1] })
    check('...and so does today\'s own pick, which lives in a different place from the other days\'',
      okOf(rt)?.payload.legs[0].date === today && okOf(rt)?.payload.legs[0].previous === pools.lunch[1].name, okOf(rt)?.payload.legs ?? rt)
  }

  // ---------------------------------------------------------------------------
  console.log('\n[2] Every refusal, in the phrasebook\'s own words')
  {
    const refused = (args: Record<string, unknown>, extra?: Parameters<typeof build>[2], s = serving) => {
      const r = build(s, args, extra)
      return r.ok ? null : r.reason
    }
    check('no body details, no targets: says so', refused({ meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] }, undefined, { ...serving, targets: null }) === DAY_MOVE.refusals.noBody)
    check('no meal named: asks which', refused({ from_date: dates[1], to_date: dates[2] }) === DAY_MOVE.refusals.whichSlot)
    check('a meal the app does not have (elevenses): asks which', refused({ meal_slot: 'elevenses', from_date: dates[1], to_date: dates[2] }) === DAY_MOVE.refusals.whichSlot)
    check('a day missing: asks which two', refused({ meal_slot: 'dinner', from_date: dates[1] }) === DAY_MOVE.refusals.whichDays)
    check('a day nobody can name: asks which two', refused({ meal_slot: 'dinner', from_date: 'someday', to_date: dates[2] }) === DAY_MOVE.refusals.whichDays)
    check('a day beyond the strip is refused, not written somewhere unseen',
      refused({ meal_slot: 'dinner', from_date: dates[1], to_date: '2026-10-20' }) === DAY_MOVE.refusals.outOfRange)
    check('yesterday is beyond the strip too', refused({ meal_slot: 'dinner', from_date: dates[1], to_date: '2026-09-26' }) === DAY_MOVE.refusals.outOfRange)
    check('the same day twice: nothing to swap', refused({ meal_slot: 'dinner', from_date: dates[1], to_date: dates[1] }) === DAY_MOVE.refusals.sameDay)
    check('a meal the days do not have (no snacks on this plan): says which day', refused({ meal_slot: 'snack', from_date: dates[1], to_date: dates[2] }) === DAY_MOVE.refusals.nothingThere('snack', 'Monday'))

    const same = servingFor(shapeOff, { pinsByDate: { [dates[1]]: { dinner: pools.dinner[0] }, [dates[2]]: { dinner: pools.dinner[0] } } })
    check('the same dish on both days: nothing to swap', refused({ meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] }, undefined, same) === DAY_MOVE.refusals.sameDish('dinner', 'Monday', 'Tuesday'))
    // ONE DISH, ONCE A DAY (whole-app test #13, 2 Nov 2026): Monday's lunch for Tuesday's dinner, when Monday's dinner
    // is already that dish, would serve it twice on Monday. Refused, in the phrasebook's words, and nothing written.
    const twiceKey = pools.dinner[0].name
    const twiceWeek = serveMealWeek(same)
    check('the fixture binds: Monday\'s and Tuesday\'s dinners are the same dish, Monday\'s lunch another', twiceWeek[1]?.day.chosen.dinner?.name === twiceKey && twiceWeek[2]?.day.chosen.dinner?.name === twiceKey && twiceWeek[1]?.day.chosen.lunch?.name !== twiceKey, twiceWeek.slice(1, 3).map(d => [d.day.chosen.lunch?.name, d.day.chosen.dinner?.name]))
    const twice = refused({ meal_slot: 'lunch', from_date: dates[1], to_date: dates[2], to_slot: 'dinner' }, undefined, same)
    check('a swap that would serve one dish twice on a day is refused, saying which', twice === DAY_MOVE.refusals.twiceInDay('Monday', twiceKey, 'lunch', 'dinner'), twice)
    check('...in a sentence that reads right for today too', DAY_MOVE.refusals.twiceInDay('today', 'X', 'lunch', 'dinner').startsWith('That would serve X twice today, as lunch and dinner'))

    // A LEFTOVER LUNCH: with batch cooking on, a lunch that is last night's dinner.
    const on = servingFor(shapeOn)
    const weekOn = serveMealWeek(on)
    const leftoverDay = weekOn.findIndex((d, i) => i >= 1 && d.day.chosen.lunch?.leftoverFrom === 'dinner')
    const freshDay = weekOn.findIndex((d, i) => i >= 1 && i !== leftoverDay && d.day.chosen.lunch && d.day.chosen.lunch.leftoverFrom !== 'dinner')
    check('the fixture is under pressure: one day\'s lunch is leftovers and another is cooked fresh', leftoverDay >= 1 && freshDay >= 1, weekOn.map(d => d.day.chosen.lunch?.leftoverFrom ?? '-'))
    check('a leftover lunch cannot move on its own (as the source)',
      refused({ meal_slot: 'lunch', from_date: dates[leftoverDay], to_date: dates[freshDay] }, undefined, on) === DAY_MOVE.refusals.leftover(new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(dates[leftoverDay] + 'T00:00:00Z'))))
    check('...nor as the destination',
      refused({ meal_slot: 'lunch', from_date: dates[freshDay], to_date: dates[leftoverDay] }, undefined, on)?.includes('leftovers of the dinner the night before') === true)
    check('...but a dinner moves freely, leftovers or no', build(on, { meal_slot: 'dinner', from_date: dates[leftoverDay], to_date: dates[freshDay] }).ok)

    // A pinned meal the day assembler sets aside (it breaks a restriction) must
    // not read as a swap that happened. Two pool entries share a name, the way
    // a pool stored before names were de-duplicated can; the first is marked.
    const marked = { ...pools.dinner[1], breaksRestriction: true as const }
    const dup = { ...servingFor(shapeOff), pools: { ...pools, dinner: [marked, ...pools.dinner] } } as Parameters<typeof serveMealWeek>[0]
    const wk = serveMealWeek(dup)
    const dupDay = wk.findIndex((d, i) => i >= 1 && d.day.chosen.dinner?.name === pools.dinner[1].name && d.day.chosen.dinner?.breaksRestriction !== true)
    const otherDay = wk.findIndex((d, i) => i >= 1 && i !== dupDay && d.day.chosen.dinner && d.day.chosen.dinner.name !== pools.dinner[1].name)
    if (dupDay >= 1 && otherDay >= 1) {
      check('a dish the assembler would set aside is refused rather than shown as swapped',
        refused({ meal_slot: 'dinner', from_date: dates[otherDay], to_date: dates[dupDay] }, undefined, dup) === DAY_MOVE.refusals.wouldNotHold)
      check('...on either side of the swap, not just the first',
        refused({ meal_slot: 'dinner', from_date: dates[dupDay], to_date: dates[otherDay] }, undefined, dup) === DAY_MOVE.refusals.wouldNotHold)
    } else {
      check('the duplicate-name fixture found two days to swap', false, wk.map(d => d.day.chosen.dinner?.name))
      check('...on either side of the swap, not just the first', false)
    }
  }

  // ---------------------------------------------------------------------------
  console.log('\n[3] The card tells the truth about the rest of the week')
  {
    const on = servingFor(shapeOn)
    const weekOn = serveMealWeek(on)
    /** Every OTHER meal that changed, read straight off the two weeks. */
    const diffOf = (after: ReturnType<typeof serveMealWeek> | undefined, moved: [string, string], slot: Slot) => {
      const out: { date: string; slot: Slot; name: string; resized: boolean; wasLeftover: boolean; nowLeftover: boolean }[] = []
      for (const d of after ?? []) {
        const was = weekOn.find(b => b.date === d.date)!
        for (const sl of ['breakfast', 'lunch', 'dinner', 'snack'] as Slot[]) {
          if ((d.date === moved[0] || d.date === moved[1]) && sl === slot) continue
          const n = d.day.chosen[sl]
          const w = was.day.chosen[sl]
          if (!n) continue
          const dk = w ? Math.abs(n.macros.calories - w.macros.calories) : 0
          if (w?.name !== n.name) out.push({ date: d.date, slot: sl, name: n.name, resized: false, wasLeftover: w?.leftoverFrom === 'dinner', nowLeftover: n.leftoverFrom === 'dinner' })
          else if (w && dk >= 50 && dk >= w.macros.calories * 0.1) out.push({ date: d.date, slot: sl, name: n.name, resized: true, wasLeftover: false, nowLeftover: false })
        }
      }
      return out
    }
    // WHICH TWO DAYS IS READ OFF THE WEEK, NOT WRITTEN DOWN (11 Nov 2026). The pair was `dates[1]` and `dates[3]`,
    // chosen for the week the rotation served that day; when the cycle's last day learnt what the next first day
    // serves, those two held the same dinner and every check below failed on correct code. The property is "a swap
    // of two different dinners under leftovers", so the pair is the first one in the week that puts it under the
    // pressure each check needs, and the check that one exists stays.
    const dinnerPairs = [1, 2, 3, 4, 5, 6].flatMap(i => [1, 2, 3, 4, 5, 6].filter(j => j > i).map(j => [i, j] as [number, number]))
    const pairWhere = (want: (t: ReturnType<typeof diffOf>) => boolean): [number, number] =>
      dinnerPairs.find(([i, j]) => {
        const b = build(on, { meal_slot: 'dinner', from_date: dates[i], to_date: dates[j] })
        return b.ok && want(diffOf(okOf(b)?.after, [dates[i], dates[j]], 'dinner'))
      }) ?? [1, 3]
    const [a1, a2] = pairWhere(t => t.length >= 1 && t.length <= 4 && t.some(x => x.nowLeftover) && t.some(x => x.wasLeftover && !x.nowLeftover))
    const r = build(on, { meal_slot: 'dinner', from_date: dates[a1], to_date: dates[a2] })
    const o = okOf(r)
    check('the swap is proposed with batch cooking on', r.ok, r)
    const truth = diffOf(o?.after, [dates[a1], dates[a2]], 'dinner')
    const said = (o?.diff.implications ?? []).map(i => i.text).filter(t => /becomes|goes from/.test(t))
    check('the fixture is under pressure: the swap changes meals on other days', truth.length >= 1 && truth.length <= 4, truth)
    check('every meal that changes is on the card, once: a new dish by name, a resized one by its two sizes',
      said.length === truth.length
      && truth.filter(t => !t.resized).every(t => said.some(x => x.includes(t.name)))
      && said.filter(x => /goes from/.test(x)).length === truth.filter(t => t.resized).length, { truth, said })
    check('a lunch that is now the leftovers of the moved dinner says so',
      truth.some(t => t.nowLeftover) && said.some(x => x.includes('the leftovers of the dinner the night before')), said)
    check('a lunch that stopped being leftovers says it is cooked fresh',
      truth.some(t => t.wasLeftover && !t.nowLeftover) && said.some(x => /cooked fresh instead of leftovers/.test(x)), said)
    // RE-ANCHORED 10 Oct 2026 (runs 3-4, M34, her "Resize, else leave"): a
    // swap of the plan's own dishes no longer brings in a DIFFERENT dish to
    // re-fit a day. Before, this case changed a dish and the card named it;
    // now every other meal keeps its dish, and only sizes or leftovers move.
    const refit = okOf(build(on, { meal_slot: 'breakfast', from_date: dates[4], to_date: dates[6] }))
    const refitTruth = diffOf(refit?.after, [dates[4], dates[6]], 'breakfast')
    const refitSaid = (refit?.diff.implications ?? []).map(i => i.text)
    check('the re-fit swap is proposed (sanity check on the next one)', !!refit, refitSaid)
    check('a swap that needs the day re-fitted keeps every other dish: no meal becomes a different dish to fit',
      !!refit && refitTruth.every(t => t.resized || t.nowLeftover || t.wasLeftover) && !refitSaid.some(x => /becomes .*, so the day still fits\./.test(x)), { refitTruth, refitSaid })

    // MORE THAN FOUR CHANGES: the first four are listed and the rest folded into one counted line, so a card never
    // becomes a wall of text and never hides that there is more. RE-ANCHORED 14 Nov 2026 (his "Ask, and hold Tuesday"):
    // a swap now holds the next day's other meals too, so no swap in this week changes more than four meals or resizes
    // one past the line; the card's own lines are built by describeOtherChanges, asked here of constructed changes.
    const opt = (name: string, kcal: number, leftover = false) => ({ name, macros: { calories: kcal, protein: 30, carbs: 50, fat: 10 }, ingredients: [], tags: [], ...(leftover ? { leftoverFrom: 'dinner' } : {}) }) as never
    const six = [1, 2, 3, 4, 5, 6].map(i => ({ date: dates[i], slot: 'breakfast' as Slot, was: opt(`Old ${i}`, 400), to: opt(`New ${i}`, 400), resized: false }))
    const lines = describeOtherChanges(six, weekOn, today, targets)
    check('the card is built from the one function the tests ask', /for \(const text of describeOtherChanges\(changes, after, today, targets\)\) implications\.push/.test(readFileSync(join(ROOT, 'src/lib/meal-day-move.ts'), 'utf8')))
    check('the first four are listed', lines.filter(t => /becomes|goes from/.test(t)).length === 4, lines)
    check('...and the rest are counted in one line, not dropped', lines.includes(DAY_MOVE.andMore(2)), lines)
    const sizedSaid = describeOtherChanges([{ date: dates[2], slot: 'breakfast', was: opt('Oats bowl', 400), to: opt('Oats bowl', 520), resized: true }, { date: dates[3], slot: 'lunch', was: opt('A', 500), to: opt('B', 500), resized: false }], weekOn, today, targets)
    check('a meal that changes only in SIZE is reported with both sizes, after the new dishes',
      sizedSaid.length === 2 && /goes from 400 to 520 kcal/.test(sizedSaid[1]) && /becomes/.test(sizedSaid[0]), sizedSaid)
    // "SO THE DAY STILL FITS" ONLY ON A DAY THE GRADE CALLS GREEN (11 Dec 2026): the same change on a day 30% over says
    // the change and nothing about fitting.
    const offWeek = weekOn.map(d => d.date === dates[2] ? { ...d, day: { ...d.day, totals: { ...d.day.totals, calories: targets.calories * 1.3 } } } : d)
    const onSaid = describeOtherChanges([{ date: dates[2], slot: 'breakfast', was: opt('Oats bowl', 400), to: opt('Oats bowl', 520), resized: true }], weekOn, today, targets)
    const offSaid = describeOtherChanges([{ date: dates[2], slot: 'breakfast', was: opt('Oats bowl', 400), to: opt('Oats bowl', 520), resized: true }], offWeek, today, targets)
    check('"so the day still fits" is said on a green day and not on one 30% over', /still fits/.test(onSaid[0] ?? '') && !/still fits/.test(offSaid[0] ?? '') && /goes from 400 to 520 kcal/.test(offSaid[0] ?? ''), [onSaid, offSaid])

    // WHEN A SIZE CHANGE IS WORTH A LINE, with literals, so the thresholds
    // bind: at least 50 kcal AND a tenth of the meal.
    check('a small change in a big meal is not worth a line (60 kcal of 800)', isNoticeableResize(800, 860) === false)
    check('...nor a change of a few calories in a small one (30 kcal of 200)', isNoticeableResize(200, 230) === false)
    check('...but 60 kcal of a 400 kcal meal is (15%)', isNoticeableResize(400, 460) === true)
    check('...and so is 100 kcal of a 1000 kcal one, exactly a tenth', isNoticeableResize(1000, 1100) === true)
    check('...in either direction', isNoticeableResize(460, 400) === true && isNoticeableResize(860, 800) === false)
  }

  // ---------------------------------------------------------------------------
  console.log('\n[4] A day is warned about only when the move took it off target')
  {
    // Breakfast, lunch AND dinner pinned on both days, so nothing is free to
    // re-fit: the swap can only land the day where the dishes put it.
    const B = dish('breakfast', 'Oats bowl', 60, 150, 8)
    const Ls = dish('lunch', 'Light lunch', 100, 120, 6), Ll = dish('lunch', 'Big lunch', 200, 260, 14)
    const Ds = dish('dinner', 'Light dinner', 120, 150, 8), Dl = dish('dinner', 'Big dinner', 220, 300, 16)
    const Dl2 = dish('dinner', 'Big dinner two', 215, 310, 15)
    const t1 = sum([B.macros, Ls.macros, Dl.macros]), t2 = sum([B.macros, Ll.macros, Ds.macros])
    const tight = { calories: Math.round((t1.calories + t2.calories) / 2), protein: Math.round((t1.protein + t2.protein) / 2), carbs: Math.round((t1.carbs + t2.carbs) / 2), fat: Math.round((t1.fat + t2.fat) / 2) }
    const tp = { breakfast: [B], lunch: [Ls, Ll], dinner: [Ds, Dl, Dl2] }
    const rot = buildRotation(tp as never, tight, [], shapeOff)
    const tightServing = (pins: Record<string, Record<string, Opt>>) =>
      ({ today, dates, todaysPins: {}, pinsByDate: pins, pools: tp, targets: tight, softLikedFoods: [], shape: shapeOff, rotation: rot }) as unknown as Parameters<typeof serveMealWeek>[0]
    const pins = { [dates[1]]: { breakfast: B, lunch: Ll, dinner: Ds }, [dates[3]]: { breakfast: B, lunch: Ls, dinner: Dl } }
    const s = tightServing(pins)
    const wk = serveMealWeek(s)
    check('the fixture is under pressure: both days start on target', wk[1].day.withinTolerance && wk[3].day.withinTolerance, wk.map(d => [Math.round(d.day.totals.calories), d.day.withinTolerance]))
    const r = build(s, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[3] })
    const o = okOf(r)
    check('the swap is proposed', r.ok, r)
    const warns = (o?.diff.implications ?? []).filter(i => i.severity === 'warn')
    check('BOTH days that fell off target are warned about', warns.length === 2, warns)
    const monday = o?.after[1].day.totals.calories ?? 0
    check('...with the day\'s real total and how far it is out', warns.some(w => w.text === DAY_MOVE.offTarget('Monday', Math.round(monday), Math.round(monday - tight.calories))), { warns, monday })
    check('...and no false reassurance that both days still land on target', !!o && !(o.diff.implications ?? []).some(i => i.text === DAY_MOVE.stillOnTarget))
    check('each row says which way its meal moved in size: up for the day given the bigger dinner, down for the other',
      /^up \d+ kcal$/.test(o?.diff.rows[0].note ?? '') && /^down \d+ kcal$/.test(o?.diff.rows[1].note ?? ''), o?.diff.rows.map(x => x.note))

    // A day that was ALREADY off is not blamed on the move: Monday is off
    // before (a big lunch and a big dinner) and off after (a different big
    // dinner); Wednesday is on and stays on.
    const off = tightServing({ [dates[1]]: { breakfast: B, lunch: Ll, dinner: Dl }, [dates[3]]: { breakfast: B, lunch: Ls, dinner: Dl2 } })
    const wOff = serveMealWeek(off)
    check('the fixture is under pressure: Monday starts off target and Wednesday on', !wOff[1].day.withinTolerance && wOff[3].day.withinTolerance,
      wOff.map(d => [Math.round(d.day.totals.calories), d.day.withinTolerance]))
    const rOff = build(off, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[3] })
    const oOff = okOf(rOff)
    check('the swap is proposed', rOff.ok, rOff)
    check('...Monday is still off target after it, so the fixture is under pressure', oOff?.after[1].day.withinTolerance === false, oOff?.after[1].day.totals)
    const w = (oOff?.diff.implications ?? []).filter(i => i.severity === 'warn')
    check('a day already off target is not blamed on the move', !!oOff && w.length === 0, w)
    check('...and the card does not claim both days land on target', !!oOff && !(oOff.diff.implications ?? []).some(i => i.text === DAY_MOVE.stillOnTarget))
    // And a swap that leaves both on target says so. Its own dinners are one dish's shape at three sizes, because under
    // the 10% bands (runs 7-10, M59) the main fixture's dinners differ in shape enough that a swap moves a day's protein
    // out of its band, and that card rightly names the miss instead.
    const evenPools = { ...pools, dinner: [dish('dinner', 'Tray bake', 170, 220, 14), dish('dinner', 'Rice pot', 166, 215, 14), dish('dinner', 'Baked chicken', 174, 225, 14)] } as typeof pools
    const even = servingFor(shapeOff, { pools: evenPools, rotation: buildRotation(evenPools, targets, [], shapeOff) })
    const evenWeek = serveMealWeek(even)
    check('...the even fixture is a real swap: Monday and Tuesday serve different dinners before it', nameOf(evenWeek, 1, 'dinner') !== nameOf(evenWeek, 2, 'dinner') && !!nameOf(evenWeek, 1, 'dinner'),
      [nameOf(evenWeek, 1, 'dinner'), nameOf(evenWeek, 2, 'dinner')])
    const ok = okOf(build(even, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] }))
    check('a swap that keeps both days on target says so, in the phrasebook\'s words',
      !!ok && (ok.diff.implications ?? []).some(i => i.text === DAY_MOVE.stillOnTarget), ok?.diff.implications)
    // A WARNING IS THE GRADE'S (11 Dec 2026, the rulebook's Decision 4; it replaces the M59 check that named a macro).
    // Over every same-meal swap of the week: a card warns only when a day it touched is past green, and no card ever
    // names carbs or fat. At least one warns, so the property cannot pass on a week where nothing ever does.
    const swaps: NonNullable<ReturnType<typeof okOf>>[] = []
    for (const slot of ['dinner', 'lunch', 'breakfast'] as const) for (let i = 0; i < 6; i++) for (let j = i + 1; j < 7; j++) {
      const r = okOf(build(serving, { meal_slot: slot, from_date: dates[i], to_date: dates[j] }))
      if (r) swaps.push(r)
    }
    // The tight pinned week above, whose swap takes both days past green, joins them.
    if (o) swaps.push(o)
    if (oOff) swaps.push(oOff)
    const offFor = (r: NonNullable<ReturnType<typeof okOf>>) => r.after.some(d => !gradeDay(d.day.totals, r === o || r === oOff ? tight : targets).ok)
    const warned = swaps.filter(r => (r.diff.implications ?? []).some(i => i.severity === 'warn'))
    check('some swap of the week does warn (the property below is not vacuous)', warned.length > 0, swaps.length)
    check('...and every warning is on a card where a day is past green by the grade', warned.every(offFor), warned.filter(r => !offFor(r)).map(r => r.diff.implications))
    check('...and no card names carbs or fat as a miss', !swaps.some(r => (r.diff.implications ?? []).some(i => /\b(carbs|fat) [\d,]+ g/.test(i.text))))
  }

  // ---------------------------------------------------------------------------
  console.log('\n[5] The shopping list: said when stale, said when unreadable')
  {
    const texts = (r: Proposed) => (r.ok ? (r.diff.implications ?? []).map(i => i.text) : [])
    const stale = build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] }, { list: [dates[2], dates[5]] })
    check('a swapped day that is on the list says the list needs rebuilding', texts(stale).includes(DAY_MOVE.listStale(['Tuesday'])), texts(stale))
    const both = build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] }, { list: [dates[1], dates[2]] })
    check('...both days, when both are on it', texts(both).includes(DAY_MOVE.listStale(['Monday', 'Tuesday'])), texts(both))
    const none = build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] }, { list: [dates[6]] })
    check('a list that holds neither day says nothing', none.ok && !texts(none).some(t => /shopping list/.test(t)), texts(none))
    const unknown = build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] }, { list: null })
    check('a list that could not be read is said, never passed off as empty', texts(unknown).includes(DAY_MOVE.listUnknown), texts(unknown))
    // A day the swap changed without being named counts as well.
    const on = servingFor(shapeOn)
    const wk = serveMealWeek(on)
    const names = (d: { day: { chosen: Partial<Record<Slot, Opt>> } }) => JSON.stringify(Object.values(d.day.chosen).map(x => x!.name))
    // The first pair of days whose swap changes a day nobody named, read off the week (11 Nov 2026: it was the
    // literal pair 1 and 3, which stopped holding two different dinners when the rotation changed).
    const otherDayOf = (i: number, j: number) => okOf(build(on, { meal_slot: 'dinner', from_date: dates[i], to_date: dates[j] }, { list: [] }))
      ?.after.find(d => d.date !== dates[i] && d.date !== dates[j] && names(d) !== names(wk.find(b => b.date === d.date)!))
    const [p1, p2] = [1, 2, 3, 4, 5, 6].flatMap(i => [1, 2, 3, 4, 5, 6].filter(j => j > i).map(j => [i, j] as [number, number])).find(([i, j]) => !!otherDayOf(i, j)) ?? [1, 3]
    const changedOther = otherDayOf(p1, p2)
    check('the fixture is under pressure: a day nobody named changes', !!changedOther)
    const r2 = build(on, { meal_slot: 'dinner', from_date: dates[p1], to_date: dates[p2] }, { list: changedOther ? [changedOther.date] : [] })
    check('...and that day being on the list is said too', texts(r2).some(t => /is on your shopping list/.test(t)), texts(r2))
  }

  // ---------------------------------------------------------------------------
  console.log('\n[6] A meal already eaten cannot move')
  {
    const eatenSource = build(serving, { meal_slot: 'dinner', from_date: 'today', to_date: dates[2] }, { logged: ['dinner'] })
    check('today\'s dinner, logged as eaten, cannot go to another day', !eatenSource.ok && eatenSource.reason === DAY_MOVE.refusals.eaten('dinner'), eatenSource)
    const eatenDest = build(serving, { meal_slot: 'dinner', from_date: dates[2], to_date: 'today' }, { logged: ['dinner'] })
    check('...and another day\'s cannot come into it', !eatenDest.ok && eatenDest.reason === DAY_MOVE.refusals.eaten('dinner'), eatenDest)
    const otherSlot = build(serving, { meal_slot: 'dinner', from_date: 'today', to_date: dates[2] }, { logged: ['breakfast', 'lunch'] })
    check('a different meal eaten today does not block this one', otherSlot.ok, otherSlot)
    const unreadable = build(serving, { meal_slot: 'dinner', from_date: 'today', to_date: dates[2] }, { logged: null })
    check('a ledger that could not be read refuses a move involving today', !unreadable.ok && unreadable.reason === DAY_MOVE.refusals.ledgerUnreadable, unreadable)
    const unrelated = build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] }, { logged: null })
    check('...but not one that does not involve today', unrelated.ok, unrelated)
    const withToday = build(serving, { meal_slot: 'dinner', from_date: 'today', to_date: dates[2] })
    check('today\'s dinner, not eaten, swaps with another day\'s',
      withToday.ok && withToday.payload.legs[0].date === today && withToday.after[0].day.chosen.dinner?.name === nameOf(before, 2, 'dinner'), withToday)
  }

  // ---------------------------------------------------------------------------
  console.log('\n[7] Days as they are named')
  {
    const byDate = build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] })
    const words = build(serving, { meal_slot: 'Dinner', from_date: 'Monday', to_date: 'tuesday' })
    const short = build(serving, { meal_slot: 'dinner', from_date: 'mon', to_date: 'tue' })
    const key = (r: ReturnType<typeof build>) => (r.ok ? JSON.stringify(r.payload) : 'refused')
    check('a weekday name means the same day as its date', key(byDate) === key(words) && key(byDate) !== 'refused', [key(byDate), key(words)])
    check('...and so does the three-letter form', key(short) === key(byDate))
    const tomorrow = build(serving, { meal_slot: 'dinner', from_date: 'today', to_date: 'tomorrow' })
    check('"today" and "tomorrow" are understood', tomorrow.ok && tomorrow.payload.legs[0].date === today && tomorrow.payload.legs[1].date === dates[1], tomorrow)
    check('a date the strip does not hold is refused, not guessed', !build(serving, { meal_slot: 'dinner', from_date: '2026-09-27', to_date: '2026-10-04' }).ok)
  }

  // ---------------------------------------------------------------------------
  console.log('\n[8] The write: both picks or neither')
  {
    setDevClockOverride('p1', today)
    const shown: { date: string; slot: string; name: string | null }[][] = []
    const show = (u: { date: string; slot: string; name: string | null }[]) => { shown.push(u) }
    type Leg = { date: string; slot: Slot; name: string; previous: string | null }
    const payload = { legs: [
      { date: dates[1], slot: 'dinner', name: 'Rice pot', previous: null },
      { date: dates[2], slot: 'dinner', name: 'Tray bake', previous: 'Baked chicken' },
    ] as [Leg, Leg] }
    const deps = { show: show as never }
    const reset = () => { db.meal_plan_picks = [{ profile_id: 'p1', date: dates[2], slot: 'dinner', meal_name: 'Baked chicken' }]; db.meal_plan_slots = []; writes.length = 0; shown.length = 0; failUpsertWhen = null; failInsertWhen = null; failDeletes = false }

    reset()
    const ok = await executeMealDayMove('p1', payload, deps)
    const stored = (d: string) => db.meal_plan_picks.find(r => r.date === d && r.slot === 'dinner')?.meal_name
    check('both picks are saved', stored(dates[1]) === 'Rice pot' && stored(dates[2]) === 'Tray bake', db.meal_plan_picks)
    check('the receipt lands both and fails nothing', ok.landed.length === 2 && ok.failed.length === 0, ok)
    check('the screen is told once, with both, after both are saved', shown.length === 1 && shown[0].length === 2, shown)

    // The SECOND write fails: the first is put back to nothing.
    reset()
    failUpsertWhen = row => row.date === dates[2]
    const half = await executeMealDayMove('p1', payload, deps)
    check('when the second pick will not save, the first is taken back off', stored(dates[1]) === undefined && stored(dates[2]) === 'Baked chicken', db.meal_plan_picks)
    check('...the receipt says nothing changed and names why, in the phrasebook\'s words',
      half.landed.length === 0 && half.failed[0]?.error === DAY_MOVE.why.saveFailed, half)
    check('...and the screen is never told of a swap that did not happen', shown.length === 0, shown)

    // The FIRST fails: nothing was written, nothing to put back.
    reset()
    failUpsertWhen = row => row.date === dates[1]
    const first = await executeMealDayMove('p1', payload, deps)
    check('when the first pick will not save, nothing is written at all', !writes.some(w => w.startsWith('upsert')) && first.landed.length === 0, writes)

    // A first pick that replaced an earlier one is put back to it, not cleared.
    reset()
    db.meal_plan_picks.push({ profile_id: 'p1', date: dates[1], slot: 'dinner', meal_name: 'Tray bake' })
    failUpsertWhen = row => row.date === dates[2]
    const withPrev = { ...payload, legs: [{ ...payload.legs[0], previous: 'Tray bake' }, payload.legs[1]] as typeof payload.legs }
    await executeMealDayMove('p1', withPrev, deps)
    check('a first day that had its own pick gets that pick back', stored(dates[1]) === 'Tray bake', db.meal_plan_picks)

    // Putting back fails too: the receipt says half of it saved, and the screen shows the store's truth.
    reset()
    failUpsertWhen = row => row.date === dates[2]
    failDeletes = true
    const stuck = await executeMealDayMove('p1', payload, deps)
    check('when the put-back fails as well, the receipt says only half saved and names it', stuck.failed[0]?.error === DAY_MOVE.why.halfSaved && stuck.landed.length === 1, stuck)
    check('...and the screen shows what the store now holds, not what was asked', shown.length === 1 && shown[0].length === 1 && shown[0][0].date === dates[1] && shown[0][0].name === 'Rice pot', shown)

    // The past is not writeable.
    reset()
    const past = await executeMealDayMove('p1', { ...payload, legs: [{ date: '2026-09-20', slot: 'dinner', name: 'Rice pot', previous: null }, payload.legs[1]] }, deps)
    check('a leg on a past date changes nothing and says so', past.failed.length === 1 && stored(dates[2]) === 'Baked chicken' && !writes.some(w => w.startsWith('upsert')), { past, writes })
    setDevClockOverride('p1', null)
  }

  // ---------------------------------------------------------------------------
  console.log('\n[9] The confirm only writes the swap the card described')
  {
    const a = build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] })
    const again = build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] })
    check('the same week gives the same swap', a.ok && again.ok && sameMealDayMove(a.payload, again.payload))
    // Tuesday's dinner is swapped for something else after the card was built.
    const changed = servingFor(shapeOff, { pinsByDate: { [dates[2]]: { dinner: pools.dinner.find(o => o.name !== dinnerB && o.name !== dinnerA)! } } })
    const now = build(changed, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] })
    check('a dish changed on either day since the card was built is not the same swap', a.ok && now.ok && !sameMealDayMove(a.payload, now.payload), now.ok ? now.payload.legs : now)
    // Only what a day HELD BEFORE differs: the same dishes are served, but one day now has its own pick, which is what an undo would put back.
    const picked = servingFor(shapeOff, { pinsByDate: { [dates[2]]: { dinner: pools.dinner.find(o => o.name === dinnerB)! } } })
    const withPick = build(picked, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] })
    check('...and a card read before a day gained a pick of its own is stale too, though the same dishes are served',
      a.ok && withPick.ok && a.payload.legs.every((l, i) => l.name === withPick.payload.legs[i].name) && !sameMealDayMove(a.payload, withPick.payload), withPick.ok ? withPick.payload.legs : withPick)
    check('a different meal is not the same swap', a.ok && sameMealDayMove(a.payload, { legs: a.payload.legs.map(l => ({ ...l, slot: 'lunch' as const })) as typeof a.payload.legs }) === false)
    // The order the two days were named in is decided by the payload, not the ask.
    check('the payload names its own two days, in an order it keeps', a.ok && a.payload.legs[0].date === dates[1] && a.payload.legs[1].date === dates[2])
  }

  // ---------------------------------------------------------------------------
  console.log('\n[10] The wiring: hook, App, sheet, coach client, coach, parity list')
  {
    const hook = read('src/hooks/useMealDays.ts')
    check('the hook plans over ITS OWN week: today\'s pins, the other days\' pins, the pools, the rotation',
      // Re-anchored 20 Oct 2026: the week's inputs are one object, and the builder is handed that very object.
      /buildMealDayMoveProposal\(\{[^}]*?\n\s+serving,\n/.test(hook)
      // ...and the screen's own week is served from it, Undo dates included (M34).
      && /const serving: MealDayMoveServing = useMemo\(\s*\(\) => \(\{ today, dates, todaysPins, pinsByDate, pools, targets, (?:targetsFor, )?softLikedFoods, shape: mealShape, rotation, keepHeldSizes: keptHeldSizes \}\)/.test(hook)
      && /serveMealWeek\(serving\)/.test(hook))
    check('...reading the ledger, and the shopping list STRICTLY, before it plans',
      /getTodayLedger\(profileId, today, targets\)/.test(hook) && /readGroceryCoverage\([\s\S]*?\{ strict: true \}\)/.test(hook))
    check('...and an unreadable one is passed on as unreadable, never as empty',
      /const loggedTodaySlots = await readLoggedToday\(\)/.test(hook) && /let listDates: string\[\] \| null = null/.test(hook)
      && /const readLoggedToday = async \(\): Promise<MealSlotName\[\] \| null> => \{[\s\S]*?\} catch \{\s*return null\s*\}/.test(hook))
    check('the confirm re-plans and compares with the card before it writes',
      /const live = await planDayMove\(/.test(hook) && /!sameMealDayMove\(live\.payload, payload\)/.test(hook) && /executeMealDayMove\(profileId, live\.payload, \{ show: showPicks, reloadPools \}\)/.test(hook))
    check('the hook hands out the controller both surfaces use', /plan: planDayMove, confirm: confirmDayMove, undo: undoDayMove/.test(hook))
    check('today\'s row is updated through the way App gives the hook, not a second store', /showTodaysPick\?\.\(u\.slot, u\.name\)/.test(hook))

    const app = read('src/App.tsx')
    check('App gives the hook the way to show today\'s pick', /showTodaysPick: \(slot, name\) => setManualMealPicks\(/.test(app))
    check('App hands the SAME controller to the Nutrition tab and to the coach',
      /dayMove=\{mealDays\.dayMove\}/.test(app) && /onMealDayMovePlan=\{mealDays\.dayMove\.plan\}/.test(app) && /onMealDayMoveConfirm=\{mealDays\.dayMove\.confirm\}/.test(app) && /onMealDayMoveUndo=\{mealDays\.dayMove\.undo\}/.test(app))

    const nd = read('src/components/NutritionDisplay.tsx')
    check('the Nutrition tab passes the controller to BOTH day views (today and an upcoming day)', (nd.match(/dayMove=\{dayMove\}/g) ?? []).length === 2, (nd.match(/dayMove=\{dayMove\}/g) ?? []).length)
    const mp = read('src/components/MealPlan.tsx')
    check('the meal row offers Move where there is a day to swap with, even with no meal slot to move to',
      /\(\(moveContext && onMealPickApplied\) \|\| dayMove\) && \(\s*<button/.test(mp))
    check('...and opens the sheet on the same terms, with the day controller, this day and this meal',
      /moveOpen && \(\(moveContext && onMealPickApplied\) \|\| dayMove\)/.test(mp) && /dayMove=\{dayMove \? \{ controller: dayMove, date, slot \} : null\}/.test(mp))
    const sheet = read('src/components/nutrition/MealMoveSheet.tsx')
    check('the sheet plans a day when it is tapped, and confirms through the controller',
      /dayMove\.controller\.plan\(\{ meal_slot: dayMove\.slot, from_date: dayMove\.date, to_date: toDate, to_slot: toMeal \?\? dayMove\.slot \}\)/.test(sheet) && /controller\.confirm\(plan\.payload\)/.test(sheet))

    const chat = read('src/components/ChatAssistant.tsx')
    const dayBranch = chat.slice(chat.indexOf("result.proposal.kind === 'propose_meal_day_move'"), chat.indexOf("result.proposal.kind === 'propose_concurrent_activity'"))
    check('the coach builds the card by asking App\'s plan, and shows its refusal when there is no card',
      dayBranch.length > 100 && /await onMealDayMovePlan\(\{/.test(dayBranch) && /else refusal = moved\.reason/.test(dayBranch) && /built = \{ scopeKey: moved\.scopeKey/.test(dayBranch))
    check('the coach\'s confirm is App\'s confirm, and a missing one fails rather than pretending',
      /await onMealDayMoveConfirm\(payload\)/.test(chat) && /DAY_MOVE\.why\.saveFailed/.test(chat))
    check('...with a receipt title from the phrasebook', /RECEIPTS\['propose_meal_day_move'\]\.done/.test(chat))

    const fn = read('supabase/functions/chat-gemini/index.ts')
    const decl = fn.slice(fn.indexOf('name: "propose_meal_day_move"'), fn.indexOf('name: "propose_meal_refit"'))
    check('the coach declares the tool, needing the meal, both days and the quote', /required: \["meal_slot", "from_date", "to_date", "origin_verbatim_quote"\]/.test(decl))
    check('...and its handler forwards them and decides nothing', /kind: "propose_meal_day_move",\s*rawArgs: \{\s*meal_slot: args\.meal_slot,\s*from_date: args\.from_date,\s*to_date: args\.to_date,/.test(fn))
    check('the prompt no longer tells the coach the app cannot move a meal between days',
      !/the app cannot move a meal from one day to another/.test(fn) && !/Never move a meal from one day to another/.test(fn))
    check('...it points at the tool, from the slot move and from the upcoming days', /Moving a meal to another DAY is propose_meal_day_move/.test(fn) && /propose_meal_day_move with both dates/.test(fn))
    check('...and the slot move\'s own description says it stays between meals', /moves between MEALS; to move a meal to another DAY use propose_meal_day_move/.test(fn))
    check('the quick-replies rule counts it among the tools that render their own buttons', /propose_meal_move, propose_meal_day_move, propose_meal_refit/.test(fn))
    check('the prompt states the ruling, so the coach never calls it a hole', /THE TWO DAYS SWAP PLACES/.test(fn))

    const parity = readFileSync(join(ROOT, 'docs/coach-screen-parity.md'), 'utf8')
    check('the parity list records the tool with a screen counterpart', /\| `propose_meal_day_move` \| SCREEN \|/.test(parity))
  }


  // ---------------------------------------------------------------------------
  // TWO DIFFERENT MEALS ON TWO DAYS (30 Sep 2026): Monday's dinner with
  // Wednesday's lunch. Her 14 Sep slot-move ruling applied across days: they
  // swap places and EACH IS RESIZED to fit the meal it lands in.
  // ---------------------------------------------------------------------------
  console.log('\n[11] Two different meals: swap places, each resized, and no other day moves')
  const across = build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2], to_slot: 'lunch' })
  const acrossOk = okOf(across)
  // A failed build must FAIL the checks below, not end the run: fall back to a swap that builds.
  const sameMealSwap = okOf(build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] }))!.payload
  const acrossPayload = acrossOk?.payload ?? sameMealSwap
  const lunchB = nameOf(before, 2, 'lunch')!
  {
    const [a, b] = acrossOk?.payload.legs ?? []
    check('it builds, with a leg for each meal on its own day', across.ok && a?.date === dates[1] && a?.slot === 'dinner' && b?.date === dates[2] && b?.slot === 'lunch', across)
    check('...each leg carries the OTHER meal resized to its slot, named the way the slot move names one',
      a?.name === `${lunchB} (as dinner)` && b?.name === `${dinnerA} (as lunch)` && a?.option?.name === a?.name && b?.option?.name === b?.name, [a?.name, b?.name])
    const budgets = (await import('../src/lib/meal-generation')).computeSlotBudgets(targets, 3, false)
    check('...and the resize really lands near the slot it goes to (within the calorie tolerance of that slot\'s budget)',
      !!a?.option && !!b?.option
      && Math.abs(a.option.macros.calories - budgets.dinner!.calories) / budgets.dinner!.calories < 0.06
      && Math.abs(b.option.macros.calories - budgets.lunch!.calories) / budgets.lunch!.calories < 0.06,
      [a?.option?.macros.calories, budgets.dinner?.calories, b?.option?.macros.calories, budgets.lunch?.calories])
    const lastDay = dates[dates.length - 1]
    const held = (o?: Opt) => (o?.tags ?? []).find(t => t.startsWith('new-from:'))
    check('...and each copy is held until the day after the strip, so no other day\'s search can find it',
      held(a?.option) === `new-from:${(await import('../src/lib/meal-rotation')).addDays(lastDay, 1)}` && held(b?.option) === held(a?.option), [held(a?.option), held(b?.option)])
    check('the card says both new sizes, in the phrasebook\'s words, and that each is resized',
      acrossOk?.diff.rows.length === 2 && /Tomorrow's dinner|^Thursday's dinner|dinner/.test(acrossOk.diff.rows[0].field)
      && acrossOk.diff.rows.every(r => /kcal|same size/.test(r.note ?? ''))
      && acrossOk.diff.implications?.[0].text.includes('swap places, and each is resized to fit the meal it lands in'), acrossOk?.diff)
    check('...each row shows the dish that will be on the plate (the resized copy\'s own name), and the card offers an Undo',
      acrossOk?.diff.rows[0].after === a?.name && acrossOk?.diff.rows[1].after === b?.name && acrossOk?.diff.reversible === true, acrossOk?.diff.rows)
    check('...its lead names both meals and both days', /swap .*dinner with .*lunch/.test(acrossOk?.diff.lead ?? ''), acrossOk?.diff.lead)
    check('...and "Unchanged" does not claim the amounts stay, because they do not',
      acrossOk?.diff.unchanged?.[0] === DAY_MOVE.unchangedAcross && /only how much of each changes/.test(DAY_MOVE.unchangedAcross))

    // NO OTHER DAY MOVES: every cell except the two is the dish it was.
    const afterWeek = acrossOk?.after ?? []
    const moved = afterWeek.flatMap((d, i) => (['breakfast', 'lunch', 'dinner'] as Slot[])
      .filter(sl => !((i === 1 && sl === 'dinner') || (i === 2 && sl === 'lunch')))
      .filter(sl => d.day.chosen[sl]?.name !== before[i].day.chosen[sl]?.name)
      .map(sl => `${d.date}/${sl}`))
    check('no other meal on any day changes: the copies are invisible to every other day\'s search', afterWeek.length === 7 && moved.length === 0, moved)
    check('the two days serve the two copies', afterWeek[1]?.day.chosen.dinner?.name === a?.name && afterWeek[2]?.day.chosen.lunch?.name === b?.name)
    // AND THE WEEK THE SCREEN SERVES AFTER THE TAP: the copies are then IN the
    // pools (saved as options, held until the strip ends) and the two picks name
    // them. That week must be the trial's, cell for cell, or the card described
    // a different week from the one she gets (runs 7-10, M59, found by the driver).
    const savedPools = { ...pools, dinner: [...pools.dinner, ...(a?.option ? [a.option] : [])], lunch: [...pools.lunch, ...(b?.option ? [b.option] : [])] } as typeof pools
    const screenWeek = serveMealWeek({ ...serving, pools: savedPools, rotation: serving.rotation,
      pinsByDate: { ...serving.pinsByDate, [dates[1]]: { dinner: a?.option }, [dates[2]]: { lunch: b?.option } } } as Parameters<typeof serveMealWeek>[0])
    const differs = screenWeek.flatMap((d, i) => (['breakfast', 'lunch', 'dinner'] as Slot[])
      .filter(sl => d.day.chosen[sl]?.name !== afterWeek[i]?.day.chosen[sl]?.name || Math.round(d.day.totals.calories) !== Math.round(afterWeek[i]?.day.totals.calories ?? -1))
      .map(sl => `${d.date}/${sl}`))
    check('the week served once the copies are saved is the week the card was read off', screenWeek.length === 7 && afterWeek.length === 7 && differs.length === 0, differs)
    check('scope: the key names both meals and both days, in an order that does not depend on which was asked first',
      (() => {
        const rev = build(serving, { meal_slot: 'lunch', from_date: dates[2], to_date: dates[1], to_slot: 'dinner' })
        return across.ok && rev.ok && across.scopeKey === rev.scopeKey && across.scopeKey !== (okOf(build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] }))?.scopeKey ?? '')
      })())
    check('the confirm sameness includes the meal each day gives up: a card for one pair is not the card for another',
      (() => {
        // Another day's lunch, whichever later day the swap can be built for (found, not written down).
        const other = [3, 4, 5, 6].map(j => okOf(build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[j], to_slot: 'lunch' }))).find(x => !!x)
        return !!acrossOk && !!other && !sameMealDayMove(acrossOk.payload, other.payload)
      })())

    // REFUSALS, each in the phrasebook's words and each with no card.
    const reason = (r: Proposed) => (r.ok ? 'CARD' : r.reason)
    check('two different meals on the SAME day is the slot move\'s job, and says so', reason(build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[1], to_slot: 'lunch' })) === DAY_MOVE.refusals.sameDayOtherMeal)
    check('an unknown second meal asks which', reason(build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2], to_slot: 'brunch' })) === DAY_MOVE.refusals.whichSlot)
    check('a meal the plan does not serve on that day is named (no snack planned)', reason(build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2], to_slot: 'snack' })) === DAY_MOVE.refusals.nothingThere('snack', dayLabel(dates[2], today)))
    {
      // A meal with dishes but no BUDGET in this plan's shape (snacks switched off): named, never resized against nothing.
      const stray = { ...pools, snack: [dish('snack', 'Rice cake', 30, 40, 3), dish('snack', 'Yoghurt pot', 25, 30, 2)] } as unknown as typeof pools
      const r = build(servingFor(shapeOff, { pools: stray }), { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2], to_slot: 'snack' })
      check('a meal that has dishes but no budget in this plan\'s shape is named, not resized against nothing', !r.ok && r.reason === DAY_MOVE.refusals.noSuchMeal('snack'), r)
      // And the other way round: the meal the swap starts from is the one the plan does not have (14 Nov 2026).
      const r2 = build(servingFor(shapeOff, { pools: stray }), { meal_slot: 'snack', from_date: dates[1], to_date: dates[2], to_slot: 'dinner' })
      check('...either way round', !r2.ok && r2.reason === DAY_MOVE.refusals.noSuchMeal('snack'), r2)
    }
    check('today\'s meal already eaten cannot move, whichever of the two it is',
      reason(build(serving, { meal_slot: 'dinner', from_date: today, to_date: dates[2], to_slot: 'lunch' }, { logged: ['dinner'] })) === DAY_MOVE.refusals.eaten('dinner')
      && reason(build(serving, { meal_slot: 'dinner', from_date: dates[2], to_date: today, to_slot: 'lunch' }, { logged: ['lunch'] })) === DAY_MOVE.refusals.eaten('lunch'))
    check('...but a meal of today\'s that is NOT one of the two is none of its business',
      build(serving, { meal_slot: 'dinner', from_date: today, to_date: dates[2], to_slot: 'lunch' }, { logged: ['breakfast'] }).ok)
    check('...and an unreadable ledger refuses a swap that touches today', reason(build(serving, { meal_slot: 'dinner', from_date: today, to_date: dates[2], to_slot: 'lunch' }, { logged: null })) === DAY_MOVE.refusals.ledgerUnreadable)
    {
      // A leftover lunch on either side is refused by name; batch cooking on.
      const on = servingFor(shapeOn)
      const week = serveMealWeek(on)
      const leftoverIdx = week.findIndex((d, i) => i > 0 && d.day.chosen.lunch?.leftoverFrom === 'dinner')
      const freshIdx = week.findIndex((d, i) => i > 0 && i !== leftoverIdx && !!d.day.chosen.dinner)
      check('the fixture has a leftover lunch to refuse', leftoverIdx > 0 && freshIdx > 0, week.map(d => d.day.chosen.lunch?.leftoverFrom))
      check('a leftover lunch cannot be the meal that moves, on either side',
        reason(build(on, { meal_slot: 'dinner', from_date: dates[freshIdx], to_date: dates[leftoverIdx], to_slot: 'lunch' })) === DAY_MOVE.refusals.leftover(dayLabel(dates[leftoverIdx], today))
        && reason(build(on, { meal_slot: 'lunch', from_date: dates[leftoverIdx], to_date: dates[freshIdx], to_slot: 'dinner' })) === DAY_MOVE.refusals.leftover(dayLabel(dates[leftoverIdx], today)))
    }
    {
      // A meal that would have to change size past what is sensible is refused, not served.
      const tiny = { ...pools, dinner: [dish('dinner', 'Sliver', 8, 12, 1), ...pools.dinner] } as typeof pools
      const tinyServing = servingFor(shapeOff, { pools: tiny, pinsByDate: { [dates[1]]: { dinner: tiny.dinner[0] } } })
      const r = build(tinyServing, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2], to_slot: 'lunch' })
      check('a meal that would have to be blown up past a sensible size is refused with the slot move\'s own reason',
        !r.ok && /can't become lunch — it would have to more than double to fill that slot/.test(r.reason), r)
    }
    {
      // ...and the other direction: a tiny lunch that would have to become a dinner.
      const tinyLunch = dish('lunch', 'Crumb', 6, 10, 1)
      const stray = { ...pools, lunch: [tinyLunch, ...pools.lunch] } as typeof pools
      const r = build(servingFor(shapeOff, { pools: stray, pinsByDate: { [dates[2]]: { lunch: tinyLunch } } }), { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2], to_slot: 'lunch' })
      check('...in either direction (a tiny lunch cannot become a dinner)', !r.ok && /can't become dinner — it would have to more than double to fill that slot/.test(r.reason), r)
    }
    check('the same-meal swap is untouched: no copies, no held tags, the payload carries no options',
      okOf(build(serving, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2] }))?.payload.legs.every(l => l.option === undefined) === true)
  }


  // ---------------------------------------------------------------------------
  console.log('\n[12] Two different meals: the options and the picks, all or nothing')
  const { USER_REQUESTED_TAG } = await import('../src/lib/meal-store')
  const { undoMealDayMove } = await import('../src/lib/pending-action-executor')
  const seedPool = () => (['dinner', 'lunch'] as Slot[]).flatMap(sl => pools[sl].map((o, i) => ({ profile_id: 'p1', slot: sl, pool_index: i, name: o.name, tags: [] })))
  const poolNames = () => db.meal_plan_slots.map(r => `${r.slot}/${r.pool_index}/${r.name}`).sort()
  const seededNames = seedPool().map(r => `${r.slot}/${r.pool_index}/${r.name}`).sort()
  {
    setDevClockOverride('p1', today)
    const swap = acrossPayload
    const log: string[] = []
    let reloads = 0
    const deps = { show: (u: unknown) => { log.push(`show:${(u as unknown[]).length}`) }, reloadPools: async () => { reloads++; log.push('reload') } }
    const reset = () => {
      db.meal_plan_picks = []; db.meal_plan_slots = seedPool() as Row[]
      writes.length = 0; log.length = 0; reloads = 0; failUpsertWhen = null; failInsertWhen = null; failDeletes = false
    }
    const pickOf = (d: string, sl: Slot) => db.meal_plan_picks.find(r => r.date === d && r.slot === sl)?.meal_name

    reset()
    const ok = await executeMealDayMove('p1', swap, deps)
    check('both resized copies are added to their meals\' options, and both picks name them',
      db.meal_plan_slots.length === seededNames.length + 2 && pickOf(dates[1], 'dinner') === swap.legs[0].name && pickOf(dates[2], 'lunch') === swap.legs[1].name, [poolNames(), db.meal_plan_picks])
    check('...each stored as the user\'s own request AND held until the strip ends, so a regenerate keeps it and no day\'s search finds it',
      db.meal_plan_slots.filter(r => (r.tags as string[]).includes(USER_REQUESTED_TAG) && (r.tags as string[]).some(t => t.startsWith('new-from:'))).length === 2, db.meal_plan_slots.slice(-2))
    check('...the receipt lands both, fails nothing, and the options are re-read BEFORE the screen is told (a pick cannot be shown before its option is known)',
      ok.landed.length === 2 && ok.failed.length === 0 && log.join(',') === 'reload,show:2', { ok, log })

    // The SECOND pick fails: everything comes back out.
    reset()
    failUpsertWhen = row => row.date === dates[2]
    const secondPick = await executeMealDayMove('p1', swap, deps)
    check('when the second pick will not save, BOTH copies are gone again and neither day has a pick',
      poolNames().join('|') === seededNames.join('|') && db.meal_plan_picks.length === 0, [poolNames(), db.meal_plan_picks])
    check('...the receipt says nothing changed, and the screen is never told', secondPick.landed.length === 0 && secondPick.failed[0]?.error === DAY_MOVE.why.saveFailed && log.length === 0, { secondPick, log })

    // The SECOND copy fails to save: the first leg is taken all the way back.
    reset()
    failInsertWhen = row => row.slot === 'lunch'
    const secondCopy = await executeMealDayMove('p1', swap, deps)
    check('when the second copy will not save, the first leg\'s copy and pick are both taken back',
      poolNames().join('|') === seededNames.join('|') && db.meal_plan_picks.length === 0 && secondCopy.failed[0]?.error === DAY_MOVE.why.saveFailed, [poolNames(), db.meal_plan_picks, secondCopy])

    // The FIRST copy fails: nothing at all was written.
    reset()
    failInsertWhen = row => row.slot === 'dinner'
    await executeMealDayMove('p1', swap, deps)
    check('when the first copy will not save nothing is written', !writes.some(w => w.startsWith('upsert')) && poolNames().join('|') === seededNames.join('|'), writes)

    // Putting back fails as well: half saved, and the screen shows the store's truth.
    reset()
    failUpsertWhen = row => row.date === dates[2]
    failDeletes = true
    const stuck = await executeMealDayMove('p1', swap, deps)
    check('when the put-back fails too, the receipt says only half saved and the screen is told what stands',
      stuck.failed[0]?.error === DAY_MOVE.why.halfSaved && stuck.landed.length >= 1 && log.includes('reload') && log[log.length - 1].startsWith('show:'), { stuck, log })

    // The same meal on two days adds nothing and re-reads nothing.
    reset()
    await executeMealDayMove('p1', sameMealSwap, deps)
    check('the same meal on two days adds no options and does not re-read them', db.meal_plan_slots.length === seededNames.length && reloads === 0 && log.join(',') === 'show:2', { rows: db.meal_plan_slots.length, log })
    setDevClockOverride('p1', null)
  }

  // ---------------------------------------------------------------------------
  console.log('\n[13] Putting a swap back')
  {
    setDevClockOverride('p1', today)
    const swap = acrossPayload
    const shown: { date: string; slot: string; name: string | null }[][] = []
    let reloads = 0
    const order: string[] = []
    const deps = {
      show: (u: { date: string; slot: string; name: string | null }[]) => { order.push('show'); shown.push(u) },
      reloadPools: async () => { reloads++; order.push('reload') },
    }
    const undoDeps = { ...deps, today, loggedTodaySlots: [] as Slot[] | null }
    const pickOf = (d: string, sl: Slot) => db.meal_plan_picks.find(r => r.date === d && r.slot === sl)?.meal_name
    /** The swap done for real, over a lunch that already had a pick of its own on the second day. */
    const done = async (legs: typeof swap.legs = [{ ...swap.legs[0] }, { ...swap.legs[1], previous: 'Grain bowl' }]) => {
      db.meal_plan_picks = [{ profile_id: 'p1', date: dates[2], slot: 'lunch', meal_name: 'Grain bowl' }]
      db.meal_plan_slots = seedPool() as Row[]
      writes.length = 0; shown.length = 0; order.length = 0; reloads = 0; failUpsertWhen = null; failInsertWhen = null; failDeletes = false
      const payload = { legs }
      await executeMealDayMove('p1', payload, deps)
      shown.length = 0; order.length = 0; reloads = 0; writes.length = 0
      return payload
    }

    let payload = await done()
    const back = await undoMealDayMove('p1', payload, undoDeps)
    check('undo puts each day back to what it held: cleared where nothing was picked, the earlier pick where there was one',
      pickOf(dates[1], 'dinner') === undefined && pickOf(dates[2], 'lunch') === 'Grain bowl', db.meal_plan_picks)
    check('...and takes the two resized copies out of the options', poolNames().join('|') === seededNames.join('|'), poolNames())
    check('...the receipt lands both and fails nothing; the options are re-read before the screen is told, and it is shown the earlier picks',
      back.landed.length === 2 && back.failed.length === 0 && order.join(',') === 'reload,show'
      && shown[0]?.some(u => u.date === dates[1] && u.name === null) && shown[0]?.some(u => u.date === dates[2] && u.name === 'Grain bowl'), { back, order, shown })

    // ONLY WHEN BOTH DAYS STILL HOLD WHAT THE SWAP WROTE.
    payload = await done()
    db.meal_plan_picks.find(r => r.date === dates[2] && r.slot === 'lunch')!.meal_name = 'Rice and greens'
    const changed = await undoMealDayMove('p1', payload, undoDeps)
    check('a day swapped again since is left alone, and it says so in the phrasebook\'s words',
      changed.failed[0]?.error === DAY_MOVE.undo.changed && changed.landed.length === 0
      && pickOf(dates[2], 'lunch') === 'Rice and greens' && pickOf(dates[1], 'dinner') === payload.legs[0].name && !writes.some(w => w.startsWith('upsert') || w === 'delete'), { changed, writes })
    check('...and the copies stay while the picks stand', poolNames().length === seededNames.length + 2, poolNames())

    // A meal of TODAY'S eaten since is left alone, for the reason the swap refuses to move one.
    const todaySwap = okOf(build(serving, { meal_slot: 'dinner', from_date: today, to_date: dates[2], to_slot: 'lunch' }))?.payload ?? sameMealSwap
    payload = await done([{ ...todaySwap.legs[0] }, { ...todaySwap.legs[1] }])
    const eaten = await undoMealDayMove('p1', payload, { ...undoDeps, loggedTodaySlots: ['dinner'] })
    check('a meal of today\'s logged as eaten since is left alone', eaten.failed[0]?.error === DAY_MOVE.undo.eaten('dinner') && pickOf(today, 'dinner') === payload.legs[0].name, eaten)
    const unreadable = await undoMealDayMove('p1', payload, { ...undoDeps, loggedTodaySlots: null })
    check('...and an unreadable ledger leaves it alone too, saying nothing has changed', unreadable.failed[0]?.error === DAY_MOVE.undo.ledgerUnreadable && pickOf(today, 'dinner') === payload.legs[0].name, unreadable)
    const fine = await undoMealDayMove('p1', payload, { ...undoDeps, loggedTodaySlots: ['breakfast'] })
    check('...but a meal of today\'s that is not one of the two does not stop it', fine.failed.length === 0, fine)

    // BOTH PICKS OR NEITHER: the second restore fails, so the first is swapped again and the pair still agree.
    payload = await done()
    failUpsertWhen = row => row.date === dates[2] && row.meal_name === 'Grain bowl'
    const partial = await undoMealDayMove('p1', payload, undoDeps)
    check('when the second pick will not go back, the first is swapped again so the two days still agree',
      partial.failed[0]?.error === DAY_MOVE.undo.saveFailed && pickOf(dates[1], 'dinner') === payload.legs[0].name && pickOf(dates[2], 'lunch') === payload.legs[1].name, { partial, picks: db.meal_plan_picks })
    check('...and the copies are kept, because the picks still name them', poolNames().length === seededNames.length + 2, poolNames())

    // The same meal on two days: no copies, no re-read.
    const sameSwap = sameMealSwap
    payload = await done([{ ...sameSwap.legs[0] }, { ...sameSwap.legs[1] }])
    db.meal_plan_picks = db.meal_plan_picks.filter(r => r.slot !== 'lunch')
    const sameBack = await undoMealDayMove('p1', payload, undoDeps)
    check('a same-meal swap goes back without touching the options or re-reading them',
      sameBack.failed.length === 0 && pickOf(dates[1], 'dinner') === undefined && reloads === 0 && db.meal_plan_slots.length === seededNames.length, { sameBack, reloads })
    setDevClockOverride('p1', null)
  }

  // ---------------------------------------------------------------------------
  console.log('\n[14] The wiring for two different meals and for Undo')
  {
    const hook = read('src/hooks/useMealDays.ts')
    check('the hook plans the second meal, and hands the builder what a resized meal is checked against',
      /to_slot: payload\.legs\[1\]\.slot/.test(hook) && /dietaryPreferences,\s*dislikedFoods: dislikedFoods\?\.\(\)/.test(hook))
    check('...its undo reads the ledger again and passes the SAME show and re-read as the swap',
      /undoMealDayMove\(profileId, payload, \{ show: showPicks, reloadPools, today, loggedTodaySlots: await readLoggedToday\(\) \}\)/.test(hook))
    check('...and the controller lists the meals this profile has, for the sheet to choose from',
      /slots: targets \? \(Object\.keys\(computeSlotBudgets\(targets, mealShape\.mealsPerDay, mealShape\.includeSnacks(, mealShape\.skipBreakfast)?\)\) as MealSlotName\[\]\) : \[\]/.test(hook))

    const app = read('src/App.tsx')
    check('App gives the hook the way to re-read the options, and what a resized meal is verified against',
      /reloadPools: async \(\) => \{ if \(profile\?\.id\) setMealPools\(await getPools\(profile\.id\)\) \}/.test(app) && /dietaryPreferences: profile \? mealRestrictionsOf\(profile\) : undefined/.test(app) && /dislikedFoods: \(\) => effectiveDislikedFoods/.test(app))

    const sheet = read('src/components/nutrition/MealMoveSheet.tsx')
    check('the sheet offers the other day\'s meals once a day is chosen, the same meal preselected',
      /dayMove\.controller\.slots\.map\(m =>/.test(sheet) && /\(toMeal \?\? dayMove\.slot\) === m/.test(sheet) && /data-testid=\{`meal-move-day-meal-\$\{m\}`\}/.test(sheet))
    check('...and hands the row the undo it just made possible: the controller\'s own, on the plan that was confirmed',
      /await controller\.undo\(plan\.payload\)/.test(sheet) && /onDone\(\s*a\.slot === b\.slot \? DAY_MOVE\.done\(a\.slot, dayA, dayB\) : DAY_MOVE\.doneAcross\(a\.slot, dayA, b\.slot, dayB\)/.test(sheet))
    const mp = read('src/components/MealPlan.tsx')
    check('the row shows an Undo beside the summary while there is one, calls it, and keeps the button when it is refused',
      /data-testid="meal-move-undo"/.test(mp) && /const back = await moveUndo\(\)/.test(mp) && /if \(back\.ok\) setMoveUndo\(null\)/.test(mp) && /setMoveNote\(back\.text\)/.test(mp))

    const chat = read('src/components/ChatAssistant.tsx')
    const confirmStart = chat.indexOf('const payload = row.payload as unknown as MealDayMovePayload\n      const today')
    const confirmBranch = confirmStart < 0 ? '' : chat.slice(confirmStart, chat.indexOf("row.kind === 'propose_injury_adaptation'", confirmStart))
    check('the coach\'s receipt carries Undo when the swap landed, and labels each row by its own meal',
      /undoToken = ok \? row\.id : undefined/.test(confirmBranch) && /DAY_MOVE\.rowLabel\(dayLabel\(l\.date, today\), l\.slot\)/.test(confirmBranch), confirmBranch.slice(0, 200))
    const undoAt = chat.indexOf('await onMealDayMoveUndo(payload)')
    const undoBranch = undoAt < 0 ? '' : chat.slice(Math.max(0, undoAt - 300), undoAt + 1200)
    check('...its Undo calls the controller\'s (the sheet\'s), keeps the button and says why when it is refused',
      undoBranch.length > 100 && /await onMealDayMoveUndo\(payload\)/.test(undoBranch) && /back\.failed\[0\]\.error/.test(undoBranch) && /undoToken: undefined/.test(undoBranch), undoBranch.slice(0, 200))
    check('...and it reaches the second meal to the builder as to_slot', /to_slot: String\(raw\.to_meal_slot \?\? ''\)/.test(chat))

    const fn = read('supabase/functions/chat-gemini/index.ts')
    const decl = fn.slice(fn.indexOf('name: "propose_meal_day_move"'), fn.indexOf('name: "propose_meal_refit"'))
    check('the coach may name a different meal for the other day, and the handler forwards it without deciding anything',
      /to_meal_slot: \{/.test(decl) && /to_meal_slot: args\.to_meal_slot,/.test(decl.length ? fn : '') && !/required: \[[^\]]*to_meal_slot/.test(decl))
    check('the prompt no longer says the app only swaps the same meal, and separates it from the slot move',
      !/It is always the SAME meal on both days/.test(fn) && /to_meal_slot \(lunch\)/.test(fn) && /Two meals on the SAME day \(dinner to the snack slot\) is propose_meal_move, not this/.test(fn))
    const exam = JSON.parse(readFileSync(join(ROOT, 'scripts/exam-cases/meal-day-swap-not-slot-move.json'), 'utf8'))
    check('the coach exam has a turn for the different-meal swap, which must reach the day-move tool',
      exam.messages.length === 3 && exam.checks.expectsProposalKind.some((c: { turn: number; oneOf: string[] }) => c.turn === 2 && c.oneOf.join() === 'propose_meal_day_move'), exam.checks)
  }

  // ---------------------------------------------------------------------------
  // THE WHOLE LOOP, THROUGH THE REAL READ (18 Oct 2026, runs 7-10, H36). The
  // meals are stored, read through readPools (which weighs every line raw or
  // dry), swapped by the real executor, and read again: the week then served
  // must be the week the card was read off, cell for cell. Found by the browser
  // driver, which this reproduces without a browser.
  // ---------------------------------------------------------------------------
  console.log('\n[13] Stored, read, swapped and read again: the week is the card\'s')
  {
    const { readPools } = await import('../src/lib/meal-store')
    setDevClockOverride('p1', today)
    db.meal_plan_picks = []
    db.meal_plan_slots = (['breakfast', 'lunch', 'dinner'] as Slot[]).flatMap(sl => pools[sl].map((o, i) => ({
      profile_id: 'p1', slot: sl, pool_index: i, name: o.name, ingredients: o.ingredients,
      macros: { kcal: o.macros.calories, protein: o.macros.protein, carbs: o.macros.carbs, fat: o.macros.fat }, tags: [], prep: '',
    })))
    const read1 = (await readPools('p1')).pools as typeof pools
    const s1 = servingFor(shapeOn, { pools: read1, rotation: buildRotation(read1, targets, [], shapeOn) })
    const r = okOf(build(s1, { meal_slot: 'dinner', from_date: dates[1], to_date: dates[2], to_slot: 'breakfast' }))
    check('the swap of a dinner with the next day\'s breakfast is proposed off the read pools', !!r, r)
    if (r) await executeMealDayMove('p1', r.payload, { show: () => {}, reloadPools: async () => {} })
    const read2 = (await readPools('p1')).pools as typeof pools
    const picksOn = (d: string) => Object.fromEntries(db.meal_plan_picks.filter(p => p.date === d).map(p => [p.slot, p.meal_name]))
    const pinsByDate = Object.fromEntries(dates.filter(d => d !== today).map(d => [d, pinsFromPicks(picksOn(d) as never, read2)]))
    const after = serveMealWeek({ ...s1, pools: read2, rotation: buildRotation(read2, targets, [], shapeOn), pinsByDate, todaysPins: pinsFromPicks(picksOn(today) as never, read2) } as Parameters<typeof serveMealWeek>[0])
    const cell = (w: typeof after, i: number, sl: Slot) => `${w[i]?.day.chosen[sl]?.name}@${Math.round(w[i]?.day.chosen[sl]?.macros.calories ?? -1)}`
    const differs = after.flatMap((_, i) => (['breakfast', 'lunch', 'dinner'] as Slot[]).filter(sl => cell(after, i, sl) !== cell(r?.after ?? [], i, sl)).map(sl => `${dates[i]}/${sl}: card ${cell(r?.after ?? [], i, sl)}, served ${cell(after, i, sl)}`))
    check('...and the week served after the real write and the real read is the card\'s, cell for cell', !!r && after.length === 7 && differs.length === 0, differs)
  }

  console.log('\n15. The put-back sentence reads as English (whole-app QA walk, 7 Nov 2026)')
  {
    const { DAY_MOVE } = await import('../src/lib/coach-voice')
    check('same meal on both days: "Today\'s and Tuesday\'s dinners are as they were."',
      DAY_MOVE.undo.asTheyWere('dinner', 'today', 'dinner', 'Tuesday') === "Today's and Tuesday's dinners are as they were.",
      DAY_MOVE.undo.asTheyWere('dinner', 'today', 'dinner', 'Tuesday'))
    check('...and lunch takes "lunches"', /Sunday's and Tuesday's lunches are/.test(DAY_MOVE.undo.asTheyWere('lunch', 'Sunday', 'lunch', 'Tuesday')))
    check('different meals keep naming each one', DAY_MOVE.undo.asTheyWere('dinner', 'Sunday', 'lunch', 'Tuesday') === "Sunday's dinner and Tuesday's lunch are as they were.")
  }

  console.log(failed === 0 ? `\nAll ${ran} meal-day-move checks passed.` : `\n${failed} of ${ran} check(s) failed.`)
  console.log(`${ran} checks ran`)
  if (failed > 0) process.exit(1)
}

main().catch(err => { console.error(err); process.exit(1) })
