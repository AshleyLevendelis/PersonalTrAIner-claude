// THE BATCH 2 CARDS ARE CHECKED AT THE TAP (the lead's review, 5 Dec 2026): the water target, a Profile answer, a log
// taken off and a set deleted each describe a value or a log as it was when the card was made. offerStillHolds turns
// one that has changed since stale rather than writing over it. Run with: npm run test:batch2-stale
const storeMap = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  value: { getItem: (k: string) => storeMap.get(k) ?? null, setItem: (k: string, v: string) => { storeMap.set(k, String(v)) }, removeItem: (k: string) => { storeMap.delete(k) }, clear: () => storeMap.clear(), key: (i: number) => [...storeMap.keys()][i] ?? null, get length() { return storeMap.size } },
  configurable: true,
})
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })
;(globalThis as unknown as { window: unknown }).window = globalThis
for (const m of ['addEventListener', 'removeEventListener', 'dispatchEvent'] as const) {
  if (typeof (globalThis as Record<string, unknown>)[m] !== 'function') (globalThis as Record<string, unknown>)[m] = () => true
}

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) } }

async function main() {
  const { offerStillHolds } = await import('../src/lib/offer-still-holds')
  const TODAY = '2026-12-05'
  const base = { profileId: 'p', today: TODAY, planForDate: () => [], weekOf: () => 1, mesocycle: [] }
  const ctx = (extra: Record<string, unknown>) => ({ ...base, ...extra }) as Parameters<typeof offerStillHolds>[2]

  // Water target: only while the target is still the one the card read.
  check('water target: holds while the target is still the card\'s 2.5 L', await offerStillHolds('propose_water_target', { ml: 3000, before: 2500 }, ctx({ liveProfile: { water_target_ml: 2500 } })) === true)
  check('...and is stale once Nutrition has changed it to 2.8 L', await offerStillHolds('propose_water_target', { ml: 3000, before: 2500 }, ctx({ liveProfile: { water_target_ml: 2800 } })) === false)
  check('...an unset target reads as the screen\'s 2 L', await offerStillHolds('propose_water_target', { ml: 3000, before: 2000 }, ctx({ liveProfile: {} })) === true)

  // A Profile answer: only while the column is still what the card read; cuisines are worked out at the tap.
  check('profile answer: holds while recovery is still "moderate"', await offerStillHolds('propose_profile_answer', { before: { recovery_capacity: 'moderate' }, patch: { recovery_capacity: 'high' } }, ctx({ liveProfile: { recovery_capacity: 'moderate' } })) === true)
  check('...and is stale once Profile changed it', await offerStillHolds('propose_profile_answer', { before: { recovery_capacity: 'moderate' }, patch: { recovery_capacity: 'high' } }, ctx({ liveProfile: { recovery_capacity: 'low' } })) === false)
  check('...a cuisines card still holds when the list moved (Apply works it out from the live list)', await offerStillHolds('propose_profile_answer', { before: { favorite_cuisines: ['Italian'] }, patch: { favorite_cuisines: ['Italian', 'Thai'] }, cuisines: { add: ['Thai'], remove: [] } }, ctx({ liveProfile: { favorite_cuisines: ['Italian', 'Indian'] } })) === true)

  // A set: only while that exact row is on today's log.
  const key = { exerciseId: 'bench', setNumber: 2, isWarmup: false, dropIndex: 0 }
  check('set delete: holds while set 2 is on today\'s log', await offerStillHolds('propose_set_delete', { date: TODAY, key }, ctx({ setLogsToday: [{ exercise_id: 'bench', set_number: 2 }] })) === true)
  check('...stale once it is gone (taken off on the grid since)', await offerStillHolds('propose_set_delete', { date: TODAY, key }, ctx({ setLogsToday: [{ exercise_id: 'bench', set_number: 1 }] })) === false)
  check('...the warm-up of the same number is a different row', await offerStillHolds('propose_set_delete', { date: TODAY, key }, ctx({ setLogsToday: [{ exercise_id: 'bench', set_number: 2, is_warmup: true }] })) === false)
  check('...a card from yesterday never holds today', await offerStillHolds('propose_set_delete', { date: '2026-12-04', key }, ctx({ setLogsToday: [{ exercise_id: 'bench', set_number: 2 }] })) === false)

  // A meal or water entry: only while it is still logged.
  check('log remove (meal): holds while every event is still eaten', await offerStillHolds('propose_log_remove', { what: 'meal', date: TODAY, events: [{ clientId: 'a' }] }, ctx({ mealEventsToday: async () => [{ clientId: 'a', eventType: 'confirmed' }] })) === true)
  // A voided event is not in the ledger at all (getTodayLedger reads voided_at is null), so it is simply absent.
  check('...stale once its circle took it off (gone from the ledger)', await offerStillHolds('propose_log_remove', { what: 'meal', date: TODAY, events: [{ clientId: 'a' }] }, ctx({ mealEventsToday: async () => [{ clientId: 'b', eventType: 'confirmed' }] })) === false)
  check('...and stale when it is only skipped now (a skip does not count as eaten)', await offerStillHolds('propose_log_remove', { what: 'meal', date: TODAY, events: [{ clientId: 'a' }] }, ctx({ mealEventsToday: async () => [{ clientId: 'a', eventType: 'skipped' }] })) === false)
  check('log remove (water): holds while the entry is there', await offerStillHolds('propose_log_remove', { what: 'water', date: TODAY, row: { id: 'w2' } }, ctx({ waterRowsToday: async () => [{ id: 'w1' }, { id: 'w2' }] })) === true)
  check('...stale once it is gone', await offerStillHolds('propose_log_remove', { what: 'water', date: TODAY, row: { id: 'w2' } }, ctx({ waterRowsToday: async () => [{ id: 'w1' }] })) === false)
  check('...a read that fails answers "holds" (the write fails honestly on the same connection)', await offerStillHolds('propose_log_remove', { what: 'water', date: TODAY, row: { id: 'w2' } }, ctx({ waterRowsToday: async () => null })) === true)
}

main().then(() => {
  console.log(`\n${ran} checks ran, ${failures} failed.`)
  if (failures > 0) process.exit(1)
}, err => { console.error(err); console.log(`\n${ran} checks ran, crashed.`); process.exit(1) })
