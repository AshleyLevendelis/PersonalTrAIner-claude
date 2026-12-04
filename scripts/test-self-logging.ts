/**
 * test:self-logging — LOGGING FOOD, A DRINK AND WATER YOURSELF (batch 1, 4 Dec 2026).
 *
 * His words: "The user ... may just want to go into the app and add it itself"; "Can they log water that isn't
 * 250 ml? ... can they undo all 3? Can they change their water target?" His approval of the design, "Build as shown":
 * a glass of water = 250 ml = a cup; a logged food goes under the meal he picks; typing his own numbers for an
 * unlisted food is allowed (calories required, the rest optional); fl oz is the UK size.
 *
 * The rules, held by calling them: what a food costs and how it is named in the ledger and read back; his own
 * numbers; water units and the target's steps; and the ledger half that matters most — an extra counts in the day's
 * totals and NEVER marks the planned meal it sits under as eaten. verify:self-logging drives the screens.
 */
const storeMap = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => storeMap.get(k) ?? null,
    setItem: (k: string, v: string) => { storeMap.set(k, String(v)) },
    removeItem: (k: string) => { storeMap.delete(k) },
    clear: () => { storeMap.clear() },
    get length() { return storeMap.size },
    key: (i: number) => [...storeMap.keys()][i] ?? null,
  },
  configurable: true,
})
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })

type Row = Record<string, unknown>
const serverRows: Row[] = []
const waterRows: Row[] = []
// THE SERVER'S ORDER, and a hand on it (batch 1 review): a write can be held mid-flight and a network can be down, so
// the races the lead found are reached, not reasoned about. `sent` records what reached the server, in order.
const sent: string[] = []
let insertHold: Promise<void> | null = null
let upsertHold: Promise<void> | null = null
let netDown = false
let failNextInsert = false
const DOWN = { error: { message: 'TypeError: Failed to fetch' } }
function makeFake() {
  const builder = (table: string) => {
    const api: Record<string, unknown> = {}
    const chain = () => api
    Object.assign(api, {
      select: chain, eq: chain, is: chain, order: chain, limit: chain, in: chain, gte: chain, lte: chain,
      insert: async (row: Row) => {
        if (netDown) return DOWN
        if (insertHold) await insertHold
        if (failNextInsert) { failNextInsert = false; return DOWN }
        if (table === 'meal_events') { serverRows.push({ ...row }); sent.push(`insert:${row.client_id}`) }
        return { error: null }
      },
      upsert: async (row: Row) => {
        if (netDown) return DOWN
        if (upsertHold) await upsertHold
        if (table === 'water_logs') { const i = waterRows.findIndex(r => r.id === row.id); if (i >= 0) waterRows[i] = { ...row }; else waterRows.push({ ...row }); sent.push(`upsert:${row.id}`) }
        return { error: null }
      },
      update: (patch: Row) => ({ eq: async (col: string, val: unknown) => {
        if (netDown) return DOWN
        for (const r of serverRows) if (r[col] === val) Object.assign(r, patch)
        sent.push(`void:${val}`)
        return { error: null }
      } }),
      delete: () => ({ eq: async (_c: string, val: unknown) => {
        if (netDown) return DOWN
        const i = waterRows.findIndex(r => r.id === val); if (i >= 0) waterRows.splice(i, 1)
        sent.push(`delete:${val}`)
        return { error: null }
      } }),
      then: (resolve: (v: unknown) => void) => Promise.resolve().then(() => resolve({ data: table === 'water_logs' ? waterRows : serverRows.filter(r => r.voided_at == null), error: null })),
    })
    return api
  }
  return { from: (t: string) => builder(t) }
}

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}
const flush = () => new Promise(r => setTimeout(r, 30))

async function main() {
  const { setSupabaseClient } = await import('../src/lib/supabase')
  setSupabaseClient(makeFake() as never)
  const F = await import('../src/lib/food-quick-log')
  const W = await import('../src/lib/water-units')
  const M = await import('../src/lib/meal-store')
  const WS = await import('../src/lib/water-store')

  console.log('\n1. A food from the table: search, units, cost')
  check('a search finds banana from "banan"', F.searchFoods('banan').includes('banana'))
  check('...and a name that starts with it comes first', F.searchFoods('milk')[0]?.startsWith('milk') === true, F.searchFoods('milk'))
  check('nothing under two letters', F.searchFoods('b').length === 0 && F.searchFoods(' ').length === 0)
  const units = F.amountUnits('banana')
  check('a banana is said in its own piece first, then grams', units[0]?.grams === 118 && units[units.length - 1]?.key === 'g', units)
  check('a banana costs 105 kcal, from the food table', F.costFood('banana', 1, 'medium')?.macros.kcal === 105)
  check('half a banana costs half', F.costFood('banana', 0.5, 'medium')?.macros.kcal === 52 || F.costFood('banana', 0.5, 'medium')?.macros.kcal === 53)
  check('150 g of banana costs 134 kcal', F.costFood('banana', 150, 'g')?.macros.kcal === 134)
  check('no amount, an unknown unit or an unknown food costs nothing', F.costFood('banana', 0, 'medium') === null && F.costFood('banana', 1, 'slice') === null && F.costFood('unicorn steak', 1, 'g') === null)
  check('every quick chip is a food the app can count, in a unit it knows', F.QUICK_FOODS.every(q => F.amountUnits(q.food).some(u => u.key === q.unit)), F.QUICK_FOODS.filter(q => !F.amountUnits(q.food).some(u => u.key === q.unit)))
  check('a quick chip opens on its own unit', F.defaultAmount('black coffee', 'cup').unit === 'cup' && F.defaultAmount('black coffee', 'cup').amount === 1)
  check('a food with no pieces opens on 100 g', JSON.stringify(F.defaultAmount('chicken breast raw')) === JSON.stringify({ amount: 100, unit: 'g' }))

  console.log('\n2. The ledger name, and reading it back for the edit')
  const cases: [string, number, string][] = [['banana', 1, 'medium'], ['black coffee', 2, 'cup'], ['banana', 150, 'g'], ['banana', 0.5, 'medium'], ['milk semi skimmed', 1, 'glass']]
  for (const [food, amount, unit] of cases) {
    const name = F.extraName(food, amount, unit)
    const back = F.readExtraName(name)
    check(`"${name}" reads back as ${amount} ${unit} of ${food}`, back?.food === food && back.amount === amount && back.unit === unit, back)
  }
  check('"Banana · 1 banana" is how a banana is named', F.extraName('banana', 1, 'medium') === 'Banana · 1 banana')
  check('his own food is named as his numbers, and does not read back as a table food', F.ownExtraName('Flat white, Pret') === 'Flat white, Pret · your numbers' && F.readExtraName('Flat white, Pret · your numbers') === null)
  // A CASE WHERE THE RULE BINDS: his own numbers for something the table also has ("banana") must still not be re-costed
  // from the table on an edit (a MISSED mutation found the "Flat white" case could never reach the rule).
  check('his own numbers for a food the table has ("banana · your numbers") are still his, not the table\'s', F.readExtraName(F.ownExtraName('banana')) === null)
  check('a planned meal\'s name does not read back as an extra', F.readExtraName('Greek yoghurt, berries and honey') === null)

  console.log('\n3. His own numbers (calories required, the rest optional)')
  const own = (o: Partial<{ name: string; kcal: string; protein: string; carbs: string; fat: string }>) => F.readOwnNumbers({ name: 'Flat white', kcal: '', protein: '', carbs: '', fat: '', ...o })
  check('no calories: not logged, and says why', !own({}).ok && /Calories are needed/.test((own({}) as { reason: string }).reason))
  check('no name: not logged', !own({ name: ' ', kcal: '110' }).ok)
  const ok110 = own({ kcal: '110' })
  check('calories alone log, the rest as 0', ok110.ok && JSON.stringify(ok110.macros) === JSON.stringify({ kcal: 110, protein: 0, carbs: 0, fat: 0 }), ok110)
  check('a comma decimal is read', (own({ kcal: '110', protein: '6,5' }) as { ok: true; macros: { protein: number } }).macros?.protein === 6.5)
  check('more than 3,000 kcal is asked about', !own({ kcal: '4000' }).ok)
  check('3,000 kcal is allowed (the bound binds at the line)', own({ kcal: '3000' }).ok)
  check('a macro over 300 g or below 0 is refused', !own({ kcal: '200', protein: '301' }).ok && !own({ kcal: '200', fat: '-1' }).ok)

  console.log('\n4. Which meal a log opens on, by the clock')
  check('09:00 breakfast, 12:00 lunch, 15:30 snack, 19:00 dinner, 22:00 snack',
    [9 * 60, 12 * 60, 15 * 60 + 30, 19 * 60, 22 * 60].map(F.defaultSlotFor).join() === 'breakfast,lunch,snack,dinner,snack')
  check('the edges: 10:29 breakfast, 10:30 lunch', F.defaultSlotFor(10 * 60 + 29) === 'breakfast' && F.defaultSlotFor(10 * 60 + 30) === 'lunch')

  console.log('\n5. Water units (his ruling: a cup and a glass are 250 ml; fl oz is the UK size)')
  check('2 cups = 500 ml', W.toMl(2, 'cups') === 500)
  check('2 glasses = 500 ml', W.toMl(2, 'glasses') === 500)
  check('10 fl oz (UK) = 284 ml, not the US 296', W.toMl(10, 'floz') === 284)
  const r2 = W.readWaterAmount('2', 'cups')
  check('the line says "2 cups = 500 ml"', r2.ok && r2.line === '2 cups = 500 ml', r2)
  const r1 = W.readWaterAmount('1', 'glasses')
  check('one glass reads "1 glass = 250 ml"', r1.ok && r1.line === '1 glass = 250 ml', r1)
  check('fl oz is said as UK', (W.readWaterAmount('10', 'floz') as { line: string }).line === '10 fl oz (UK) = 284 ml')
  check('120 ml logs as 120 (under 250 is fine)', (W.readWaterAmount('120', 'ml') as { ml: number }).ml === 120)
  check('3,000 ml in one go is allowed, 3,001 is asked about', W.readWaterAmount('3000', 'ml').ok && !W.readWaterAmount('3001', 'ml').ok)
  check('under 10 ml and nothing typed are refused', !W.readWaterAmount('5', 'ml').ok && !W.readWaterAmount('', 'ml').ok && !W.readWaterAmount('abc', 'cups').ok)
  check('the chips are 150, 250, 330, 500', JSON.stringify(W.WATER_CHIPS_ML) === '[150,250,330,500]')

  console.log('\n6. The water target, in cups')
  check('2,000 + a cup = 2,250', W.stepTarget(2000, 1) === 2250)
  check('2,000 - a cup = 1,750', W.stepTarget(2000, -1) === 1750)
  check('an off-step 2,100 goes to the next whole cup either way', W.stepTarget(2100, 1) === 2250 && W.stepTarget(2100, -1) === 2000)
  check('it stays between 1 and 6 litres', W.stepTarget(1000, -1) === 1000 && W.stepTarget(6000, 1) === 6000)
  check('"2.5 L · 10 cups"', W.targetLabel(2500) === '2.5 L · 10 cups', W.targetLabel(2500))

  console.log('\n7. The ledger: an extra counts, and never marks the meal eaten')
  const PROFILE = 'p1'; const DATE = '2026-12-04'
  const T = { calories: 2000, protein: 150, carbs: 200, fat: 60 }
  await M.getTodayLedger(PROFILE, DATE, T as never)
  const rec = M.logExtraFood(PROFILE, DATE, 'snack', 'Banana · 1 banana', { kcal: 105, protein: 1.3, carbs: 27.1, fat: 0.4 })
  check('logExtraFood writes an extra, from the screen', rec.eventType === 'extra' && rec.source === 'manual' && rec.slot === 'snack')
  await flush()
  const ledger = await M.getTodayLedger(PROFILE, DATE, T as never)
  check('it counts in the day\'s eaten total', ledger.eaten.kcal === 105, ledger.eaten)
  check('it is NOT the snack eaten (loggedEventsBySlot)', !M.loggedEventsBySlot(ledger.events).snack)
  check('it is drawn as an extra under the snack (extrasBySlot)', M.extrasBySlot(ledger.events).snack?.length === 1)
  M.logMealEaten(PROFILE, DATE, 'snack', 'Greek yoghurt', { kcal: 240, protein: 20, carbs: 20, fat: 5 })
  await flush()
  const l2 = await M.getTodayLedger(PROFILE, DATE, T as never)
  check('a meal logged as eaten is the meal, never an extra', M.loggedEventsBySlot(l2.events).snack?.length === 1 && M.extrasBySlot(l2.events).snack?.length === 1 && l2.eaten.kcal === 345)
  check('the row reached the server as an extra', serverRows.some(r => r.event_type === 'extra' && r.meal_name === 'Banana · 1 banana'))
  await M.voidMealEvent(rec.clientId)
  const l3 = await M.getTodayLedger(PROFILE, DATE, T as never)
  check('removing it (the void) takes it off the totals and the extras', l3.eaten.kcal === 240 && !M.extrasBySlot(l3.events).snack)

  console.log('\n8. Water: removed, then put back exactly')
  const rows = [1, 2, 3].map(() => WS.logWater({ profileId: PROFILE, date: DATE, amountMl: 500, source: 'manual' }))
  await flush()
  check('three 500 ml logs reach the table', waterRows.length === 3)
  for (const r of rows) WS.deleteLog(r)
  await flush()
  check('three removed', waterRows.length === 0 && (await WS.getLogsForDate(PROFILE, DATE)).length === 0)
  for (const r of rows) WS.restoreLog(r)
  await flush()
  const back = await WS.getLogsForDate(PROFILE, DATE)
  check('restoreLog puts all three back with their own ids and times', waterRows.length === 3 && back.map(b => b.id).sort().join() === rows.map(r => r.id).sort().join() && back.every(b => rows.some(r => r.id === b.id && r.created_at === b.created_at)), back)

  const FL = await import('../src/lib/food-log-line')
  const H = await import('../src/lib/food-log-handoff')
  const WA = await import('../src/lib/weekly-average')
  const { readFileSync } = await import('fs')
  const T2 = { calories: 2000, protein: 150, carbs: 200, fat: 60 } as never
  const D2 = '2026-12-05'
  const live = async () => (await M.getTodayLedger(PROFILE, D2, T2)).events.map(e => e.mealName)

  console.log('\n9. A removal racing its own log, and a removal offline (the lead\'s review, a and b)')
  {
    let release!: () => void
    insertHold = new Promise<void>(r => { release = r })
    const rec2 = M.logExtraFood(PROFILE, D2, 'lunch', 'Banana · 1 banana', { kcal: 105, protein: 1, carbs: 27, fat: 0 })
    await new Promise(r => setTimeout(r, 5)) // the insert is now in flight, held
    M.queueVoidMealEvent(rec2.clientId)
    check('removed while its log is still sending: gone from the day at once', !(await live()).includes('Banana · 1 banana'))
    release(); insertHold = null
    await M.flushPending(); await flush(); await M.flushPending()
    const row = serverRows.find(r => r.client_id === rec2.clientId)
    check('...and on the server the void comes AFTER the insert, so it lands voided (never counted twice)',
      sent.indexOf(`insert:${rec2.clientId}`) >= 0 && sent.indexOf(`void:${rec2.clientId}`) > sent.indexOf(`insert:${rec2.clientId}`) && !!row?.voided_at, { sent: sent.slice(-4), row })
    check('...and stays gone once its void has landed (the remembered server rows drop it too)', !(M.getLedgerSnapshot(PROFILE, D2)?.events ?? []).some(e => e.clientId === rec2.clientId) && !(await live()).includes('Banana · 1 banana'))
    // THE CASE THE ORDER GUARD EXISTS FOR (a MISSED mutation found the race above never reached it): the log fails
    // mid-send and is still waiting when its removal comes up. The removal must wait for the log, not go first and miss.
    {
      let release2!: () => void
      insertHold = new Promise<void>(r => { release2 = r })
      const recF = M.logExtraFood(PROFILE, D2, 'dinner', 'Pear · 1 pear', { kcal: 57, protein: 0, carbs: 15, fat: 0 })
      await new Promise(r => setTimeout(r, 5))
      M.queueVoidMealEvent(recF.clientId)
      failNextInsert = true
      release2(); insertHold = null
      await M.flushPending(); await flush()
      check('a log that failed mid-send keeps its removal waiting behind it', (localStorage.getItem('fitplan_mealevent_voids_v1') ?? '').includes(recF.clientId) && !sent.includes(`void:${recF.clientId}`))
      await M.flushPending(); await flush(); await M.flushPending(); await flush()
      const rowF = serverRows.find(r => r.client_id === recF.clientId)
      check('...and when the log lands, the removal follows it: voided, never counted', !!rowF?.voided_at && sent.indexOf(`void:${recF.clientId}`) > sent.indexOf(`insert:${recF.clientId}`), { rowF, sent: sent.slice(-3) })
    }
    const rec3 = M.logExtraFood(PROFILE, D2, 'snack', 'Apple · 1 apple', { kcal: 95, protein: 0, carbs: 25, fat: 0 })
    await M.flushPending(); await flush()
    netDown = true
    M.queueVoidMealEvent(rec3.clientId)
    check('removed offline: never refused, gone from the day at once', !(await live()).includes('Apple · 1 apple'))
    const byDay = await M.getEatenByDate(PROFILE, [D2])
    check('...and from the eaten-by-day read the coach and the week use', byDay?.[D2]?.kcal === 0, byDay?.[D2])
    check('...and kept on the phone until it is sent', (localStorage.getItem('fitplan_mealevent_voids_v1') ?? '').includes(rec3.clientId))
    netDown = false
    await M.flushPending(); await flush()
    check('...and sent when the signal is back', !!serverRows.find(r => r.client_id === rec3.clientId)?.voided_at && !(localStorage.getItem('fitplan_mealevent_voids_v1') ?? '').includes(rec3.clientId))
  }

  console.log('\n10. An extra is never a meal eaten (e)')
  {
    const D3 = '2026-12-06'
    M.logExtraFood(PROFILE, D3, 'breakfast', 'Black coffee · 1 cup', { kcal: 2, protein: 0, carbs: 0, fat: 0 })
    await M.flushPending(); await flush()
    const day = (await M.getEatenByDate(PROFILE, [D3]))?.[D3]
    check('a day with only a coffee extra has its calories, and no meal', day?.kcal === 2 && day?.meals === 0, day)
    check('...so the week\'s average does not count it as a day logged', WA.weeklyAverage({ [D3]: day! }, '2026-12-07', T2) === null)
    const dash = readFileSync('src/lib/dashboard-data.ts', 'utf8')
    const reach = readFileSync('supabase/functions/coach-reach-out/index.ts', 'utf8')
    check('Home\'s and the phone\'s "meals accounted for" leave an extra out', /mealsAccountedToday: ledger\.events\.filter\(e => \['confirmed', 'swapped_in', 'skipped'\]\.includes/.test(dash) && /\(EATEN\.has\(r\.event_type\) && r\.event_type !== "extra"\) \|\| r\.event_type === "skipped"\) mealsAccountedToday\+\+/.test(reach))
  }

  console.log('\n11. An Undo runs once (d)')
  {
    let runs = 0
    const undo = FL.onceUndo(() => { runs++ })
    const both = await Promise.all([undo(), undo()])
    await undo()
    check('three taps, one put-back', runs === 1 && both.every(Boolean))
    let tries = 0
    const flaky = FL.onceUndo(() => { tries++; if (tries === 1) throw new Error('storage') })
    check('one that threw says so, and can be tried again', (await flaky()) === false && (await flaky()) === true && (await flaky()) === true && tries === 2)
  }

  console.log('\n12. The size survives an edit (f)')
  for (const [food, amount, unit] of [['egg', 2, 'large'], ['egg', 1, 'small'], ['egg', 3, 'medium'], ['milkshake', 1, 'large'], ['milkshake', 1, 'small'], ['cappuccino', 1, 'small'], ['cappuccino', 1, 'medium'], ['cappuccino', 2, 'cup'], ['sausage roll', 1, 'whole'], ['sausage roll', 3, 'mini']] as [string, number, string][]) {
    const name = F.extraName(food, amount, unit)
    const back = F.readExtraName(name)
    check(`"${name}" comes back as ${amount} ${unit}`, back?.food === food && back.amount === amount && back.unit === unit, back)
  }
  check('"2 large egg" names the size; a bare egg is medium', F.extraName('egg', 2, 'large') === 'Egg · 2 large egg' && F.extraName('egg', 1, 'medium') === 'Egg · 1 egg')

  console.log('\n13. Water: a removal queued while its write is sending is kept (g)')
  {
    let release!: () => void
    upsertHold = new Promise<void>(r => { release = r })
    const w = WS.logWater({ profileId: PROFILE, date: D2, amountMl: 500, source: 'manual' })
    await new Promise(r => setTimeout(r, 5))
    WS.deleteLog(w)
    release(); upsertHold = null
    await WS.flushPending(); await flush(); await WS.flushPending(); await flush()
    check('the write lands, then the removal: the entry is gone from the table', !waterRows.some(r => r.id === w.id) && sent.indexOf(`delete:${w.id}`) > sent.indexOf(`upsert:${w.id}`), sent.slice(-3))
    check('...and nothing is left waiting', (localStorage.getItem('fitplan_water_pending_v1') ?? '[]') === '[]')
  }

  console.log('\n14. The coach\'s estimate from the + sheet lands as an extra under the picked meal (i)')
  {
    const store = new Map<string, string>()
    Object.defineProperty(globalThis, 'sessionStorage', { value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) } }, configurable: true })
    H.setFoodLogHandoff({ profileId: PROFILE, date: D2, slot: 'lunch' }, 1_000_000)
    check('the hand-off is read back for this person and day', H.readFoodLogHandoff(PROFILE, D2, 1_000_000 + 60_000)?.slot === 'lunch')
    check('...not for another day, and not after an hour', H.readFoodLogHandoff(PROFILE, '2026-12-09', 1_000_000) === null && H.readFoodLogHandoff(PROFILE, D2, 1_000_000 + 61 * 60_000) === null)
    check('the ask names the meal', F.estimateAsk('a flat white', 'Lunch') === 'Can you estimate a flat white and log it as an extra with my lunch?')
    const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8')
    check('the chat\'s card files it under the hand-off\'s meal, as an extra, and clears it once applied',
      /const handoff = readFoodLogHandoff\(profile\.id, getSessionDateContext\(profile\.id\)\.date\)[\s\S]{0,200}rawArgs: handoff \? \{ \.\.\.result\.proposal\.rawArgs, meal_slot: handoff\.slot \}/.test(chat)
      && /handoff \? \{ \.\.\.logged\.payload, asExtra: true \}/.test(chat)
      && /eventType: payload\.asExtra \? 'extra' : 'confirmed'/.test(chat) && /if \(payload\.asExtra\) clearFoodLogHandoff\(\)/.test(chat))
  }

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} check(s) FAILED.`); process.exit(1) }
  console.log('Self-logging: every check passed.')
}
main().catch(e => { console.error(e); process.exit(1) })
