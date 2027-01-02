// test:watch-app — THE WATCH APP AND THE PHONE'S HALF (27 Nov 2026; docs/plans/watch-app.md, his "Go in the watch with
// your recommendations"; his vision: "Track workouts steps and heart rate. On a weight workout see 'next exercise 3x10
// bench press @100kg' then start rest from watch, start next set").
// 1. what the watch is sent: the row's own figures ("100 kg", "4 kg per hand", "BW"), the keys the watch reads;
// 2. the watch's events on the phone: heart rate into the strap's store (live, a session's figure, the gates that read
//    it), a cardio start shown, a cardio end logged once with the watch's steps, a set queued once;
// 3. the two sides agree: message paths, the zone split, the payload's keys, the believable heart rate range;
// 4. the watch app's settings: same app id, its own module, permissions asked on Start, the phone's seven health reads
//    untouched; nothing typed on the watch (no weight sent from it).
// The Exercise tab pressing its own tick is driven in verify:watch-sets. NOTHING HERE RUNS ON A WATCH.
import { readdirSync, readFileSync } from 'fs'

const store = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k),
}
Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true })
// The phone's health store, holding a count of its own (a phone left on the bench), so the watch's figure has something
// to win over.
;(globalThis as { __healthAdapterForTest?: unknown }).__healthAdapterForTest = {
  isAvailable: async () => ({ available: true }),
  stepsBetween: async () => 999,
}

type Row = Record<string, unknown>
const db: Record<string, Row[]> = { cardio_logs: [] }
/** A request of this kind waits on the promise (to put a second write inside its round trip), or fails once. */
const hold: Partial<Record<string, Promise<void>>> = {}
const failNext: Partial<Record<string, boolean>> = {}
function fakeFrom(table: string) {
  const filters: ((r: Row) => boolean)[] = []
  let op: 'select' | 'insert' | 'delete' | 'update' | 'upsert' = 'select'
  let payload: Row[] = []
  const exec = () => {
    db[table] ??= []
    if (op === 'insert') { const rows = payload.map(r => ({ id: `r${Math.random()}`, ...r })); db[table].push(...rows); return { data: rows[0] ?? null, error: null } }
    if (op === 'upsert') { for (const r of payload) { const i = db[table].findIndex(x => x.id === r.id); if (i >= 0) db[table][i] = { ...r }; else db[table].push({ ...r }) } return { data: null, error: null } }
    if (op === 'delete') { db[table] = db[table].filter(r => !filters.every(f => f(r))); return { data: null, error: null } }
    if (op === 'update') { const hit = db[table].filter(r => filters.every(f => f(r))); for (const r of hit) Object.assign(r, payload[0]); return { data: hit.map(r => ({ ...r })), error: null } }
    return { data: db[table].filter(r => filters.every(f => f(r))).map(r => ({ ...r })), error: null }
  }
  const api: Record<string, unknown> = {
    select: () => api, insert: (r: Row | Row[]) => { op = 'insert'; payload = Array.isArray(r) ? r : [r]; return api },
    update: (r: Row) => { op = 'update'; payload = [r]; return api },
    upsert: (r: Row | Row[]) => { op = 'upsert'; payload = Array.isArray(r) ? r : [r]; return api },
    delete: () => { op = 'delete'; return api },
    eq: (c: string, v: unknown) => { filters.push(r => r[c] === v); return api },
    gte: (c: string, v: unknown) => { filters.push(r => String(r[c]) >= String(v)); return api },
    lte: (c: string, v: unknown) => { filters.push(r => String(r[c]) <= String(v)); return api },
    in: (c: string, v: unknown[]) => { filters.push(r => v.includes(r[c])); return api },
    order: () => api, single: () => api, maybeSingle: () => api,
    then: (res: (v: unknown) => void, rej?: (e: unknown) => void) => (hold[op] ?? Promise.resolve()).then(() => res(failNext[op] ? (failNext[op] = false, { data: null, error: { message: 'down' } }) : exec()), rej),
  }
  return api
}

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== '' ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/<!--[\s\S]*?-->/g, '')
const read = (p: string) => { try { return readFileSync(p, 'utf8') } catch { return '' } }

async function main() {
  const { setSupabaseClient } = await import('../src/lib/supabase')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setSupabaseClient({ from: fakeFrom } as any)
  const { watchLoadText, watchTodayPayload, waitingWatchSets, queueWatchSet, dropWatchSets: dropWatchSetsForTest } = await import('../src/lib/watch-session')
  const { applyWatchEvents } = await import('../src/lib/watch-bridge')
  const strap = await import('../src/lib/strap-live')
  const rec = await import('../src/lib/recording-store')
  const { ZONES } = await import('../src/lib/heart-series')

  console.log('\n1. What the watch is sent')
  check('"~100kg" reads "100 kg"', watchLoadText({ suggestedLoad: '~100kg' }) === '100 kg', watchLoadText({ suggestedLoad: '~100kg' }))
  check('"~4kg per hand" keeps its "per hand"', watchLoadText({ suggestedLoad: '~4kg per hand' }) === '4 kg per hand', watchLoadText({ suggestedLoad: '~4kg per hand' }))
  check('bodyweight reads BW, with any added weight', watchLoadText({ suggestedLoad: 'BW' }) === 'BW' && watchLoadText({ suggestedLoad: 'BW', addedLoadKg: 10 }) === 'BW + 10 kg')
  check('no weight is no text, never "0 kg"', watchLoadText({ suggestedLoad: null }) === '')
  const json = watchTodayPayload({ date: '2026-11-27', title: 'Upper Push', estimatedMax: 182, rows: [
    { id: 'bench', name: 'Barbell Bench Press', sets: 3, reps: '10', suggestedLoad: '~100kg', restSeconds: 120, done: 1 },
    { id: 'fly', name: 'Cable Fly', sets: 3, reps: '12-15', suggestedLoad: '~15kg', restSeconds: 60, done: 5 },
  ] })
  const sent = JSON.parse(json ?? '{}')
  check('the payload names today, the session and the zone maximum', sent.date === '2026-11-27' && sent.title === 'Upper Push' && sent.estimatedMax === 182, sent)
  check('each exercise: sets, reps, load, rest and done, the done never over the sets', JSON.stringify(sent.exercises?.[0]) === JSON.stringify({ id: 'bench', name: 'Barbell Bench Press', sets: 3, reps: '10', load: '100 kg', restSeconds: 120, done: 1, kg: 100, step: 2.5, bar: 20 }) && sent.exercises?.[1]?.done === 3, sent.exercises)
  check('no zone maximum is sent as 0 (the watch shows no zone)', JSON.parse(watchTodayPayload({ date: 'd', title: 't', estimatedMax: null, rows: [{ id: 'a', name: 'A', sets: 1, reps: '5', suggestedLoad: null, restSeconds: 60, done: 0 }] }) ?? '{}').estimatedMax === 0)
  // HIS "ADJUST REPS AND WEIGHT" (27 Nov 2026): the watch steps the planned weight a notch at a time.
  const steps = JSON.parse(watchTodayPayload({ date: 'd', title: 't', estimatedMax: null, rows: [
    { id: 'db', name: 'Dumbbell Row', sets: 3, reps: '10', suggestedLoad: '~22kg per hand', restSeconds: 60, done: 0, stepKg: 2 },
    { id: 'pu', name: 'Push-Up', sets: 3, reps: '12', suggestedLoad: 'BW', restSeconds: 60, done: 0 },
  ] }) ?? '{}').exercises
  check('the planned weight goes as a number with the implement\'s notch (22 a hand, a 2 kg step)', steps?.[0]?.kg === 22 && steps?.[0]?.step === 2, steps?.[0])
  check('...and bodyweight has no weight to step (null)', steps?.[1]?.kg === null, steps?.[1])
  // THE WEEK AHEAD (27 Nov 2026, the gym-floor review): the coming days ride with today; the watch picks by date.
  const wk = JSON.parse(watchTodayPayload({ date: '2026-11-27', title: 'Upper', estimatedMax: null,
    rows: [{ id: 'b', name: 'Bench', sets: 3, reps: '10', suggestedLoad: '~100kg', restSeconds: 90, done: 2 }],
    days: [
      { date: '2026-11-26', title: 'Old', rows: [{ id: 'x', name: 'X', sets: 1, reps: '5', suggestedLoad: null, restSeconds: 60, done: 0 }] },
      { date: '2026-11-28', title: 'Legs', rows: [{ id: 'sq', name: 'Back Squat', sets: 4, reps: '6', suggestedLoad: '~120kg', restSeconds: 150, done: 3 }] },
      { date: '2026-11-29', title: 'Rest', rows: [] },
    ] }) ?? '{}')
  check('the days ahead ride with today, each with its date, name and exercises', wk.days?.length === 1 && wk.days[0].date === '2026-11-28' && wk.days[0].title === 'Legs' && wk.days[0].exercises?.[0]?.kg === 120, wk.days)
  check('...never a day already gone, nor one with nothing in it', !JSON.stringify(wk.days).includes('2026-11-26') && !JSON.stringify(wk.days).includes('2026-11-29'))
  check('...and a day ahead starts at no sets done, whatever the row said', wk.days?.[0]?.exercises?.[0]?.done === 0)
  const restDay = JSON.parse(watchTodayPayload({ date: '2026-11-27', title: '', estimatedMax: null, rows: [],
    days: [{ date: '2026-11-28', title: 'Legs', rows: [{ id: 'sq', name: 'Back Squat', sets: 4, reps: '6', suggestedLoad: '~120kg', restSeconds: 150, done: 0 }] }] }) ?? 'null')
  check('a rest day still sends the week ahead (and no session for today)', restDay?.exercises?.length === 0 && restDay?.days?.[0]?.date === '2026-11-28', restDay)
  const todayStoreSrc = strip(read("android/wear/src/main/java/uk/co/personaltrainerapp/wear/TodayStore.java"))
  // THE WATCH FOLLOWS THE PHONE (his gym report 27 Nov 2026: "the watch and phone disagree with each other").
  check('a note from the phone clears his pick and what he moved past only when the SESSION changed, and a lift\'s typed numbers only when that lift\'s sets or next numbers did (23 Dec 2026; run in test:watch-real)',
    /if \(!was\.title\.equals\(now\.title\)\) for \(String k [^{]*\{\s*if \(k\.equals\("chosen:" \+ day\) \|\| k\.startsWith\("skip:" \+ day \+ ":"\)\) e\.remove\(k\);/.test(todayStoreSrc)
    && /if \(sets \|\| numbers\) e\.remove\("reps:" \+ day \+ ":" \+ x\.id\)\.remove\("kg:" \+ day \+ ":" \+ x\.id\);/.test(todayStoreSrc))
  check('...the phone\'s exercise and next set are read from today\'s own entry only, and offered as the set\'s numbers',
    /JSONObject now = o == sent \? o\.optJSONObject\("now"\) : null;/.test(todayStoreSrc) && /x\.nextReps = now\.optInt\("reps", -1\)/.test(todayStoreSrc)
    && /static int reps\(Context c, Exercise x\) \{ return prefs\(c\)\.getInt\("reps:" \+ day\(\) \+ ":" \+ x\.id, plannedReps\(x\)\); \}/.test(todayStoreSrc)
    && /return v == null \? plannedKg\(x\) : Double\.parseDouble\(v\);/.test(todayStoreSrc))
  check('...and the lift screen is redrawn when one arrives', /else if \(a\.screen == Screen\.LOG\) a\.showLift\(\);/.test(strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/MainActivity.java'))))
  check('the watch reads today\'s session out of the week ahead when today\'s own is not the one sent', /JSONObject sent = [^;]*;\s*JSONObject o = dayFor\(sent, day\(\)\)/.test(todayStoreSrc) && /if \(date\.equals\(sent\.optString\("date"\)\)\) return sent;/.test(todayStoreSrc) && /sent\.optJSONArray\("days"\)/.test(todayStoreSrc))
  // A PLANNED CARDIO SESSION (27 Nov 2026): sent with today and with the days ahead, under the plan's own name.
  const { watchCardioOf } = await import('../src/lib/planned-rounds')
  const bike = watchCardioOf({ activity: 'Assault Bike Rounds', duration: 16, targetRpe: 8, rounds: { rounds: 4, workSeconds: 180, restSeconds: 60 } } as never)
  check('a rounds session goes to the watch as its rounds, work and rest, its name and the card\'s line', bike?.activity === 'Assault Bike Rounds' && bike.rounds === 4 && bike.workSeconds === 180 && bike.restSeconds === 60 && bike.minutes === 16 && /4 × 3 min hard · 1 min rest/.test(bike.line), bike)
  const jog = watchCardioOf({ activity: 'Easy jog', duration: 20, targetRpe: 3 } as never)
  check('a steady session goes as its minutes (no rounds)', jog?.rounds === 0 && jog.minutes === 20 && jog.effort === 'Easy', jog)
  check('no planned session, nothing', watchCardioOf(null) === null)
  const cj = JSON.parse(watchTodayPayload({ date: '2026-11-27', title: 'Conditioning', estimatedMax: null, rows: [], cardio: jog,
    days: [{ date: '2026-11-29', title: 'Bike', rows: [], cardio: bike }] }) ?? 'null')
  check('a cardio-only day is sent (no exercises), with "on foot" for a jog', cj?.cardio?.activity === 'Easy jog' && cj.cardio.onFoot === true && cj.exercises.length === 0, cj?.cardio)
  check('...and a cardio day ahead rides with today, not on foot for the bike', cj?.days?.[0]?.cardio?.rounds === 4 && cj.days[0].cardio.onFoot === false, cj?.days)
  // TODAY'S CHANGE ON THE CARD REACHES THE WATCH: one store, read by the card and by the watch link, every write announced.
  const pr = await import('../src/lib/planned-rounds')
  ;(globalThis as unknown as { window: EventTarget }).window ??= new EventTarget()
  let heard = 0
  const offChange = pr.subscribeTodayChange(() => { heard++ })
  pr.writeTodayChange('p1', '2026-11-27', 'Assault Bike Rounds', { rounds: { rounds: 3, workSeconds: 180, restSeconds: 60 } })
  const changed = watchCardioOf(pr.withTodayChange({ activity: 'Assault Bike Rounds', duration: 16, targetRpe: 8, rounds: { rounds: 4, workSeconds: 180, restSeconds: 60 } } as never, pr.readTodayChange('p1', '2026-11-27', 'Assault Bike Rounds')))
  check('a change made on the card today (3 rounds, not 4) is what the watch is sent, under the same name', changed?.rounds === 3 && changed.activity === 'Assault Bike Rounds', changed)
  check('...every write is announced, so the screen sends it again', heard === 1, heard)
  check('...for that date only', pr.readTodayChange('p1', '2026-11-28', 'Assault Bike Rounds') === null)
  pr.writeTodayChange('p1', '2026-11-27', 'Assault Bike Rounds', null)
  check('..."Back to the plan" clears it', pr.readTodayChange('p1', '2026-11-27', 'Assault Bike Rounds') === null && heard === 2)
  offChange()
  const panelSrc = strip(read('src/components/exercise/TodayPanel.tsx'))
  check('the screen sends the watch today\'s cardio WITH today\'s change, and listens for a new one', /watchCardioOf\(withTodayChange\(plannedToday, readTodayChange\(profileId \?\? 'anon', today, plannedToday\.activity\)\)\)/.test(panelSrc) && /subscribeTodayChange\(/.test(panelSrc))
  check('...and the card writes through the same store', /writeTodayChange\(who, date, activity, c\)/.test(strip(read('src/components/exercise/PlannedSessionHero.tsx'))))
  const tsSrc = strip(read("android/wear/src/main/java/uk/co/personaltrainerapp/wear/TodayStore.java"))
  check('the watch reads the planned cardio, and a day with only cardio, only his circuit or nothing at all is still a day (what each opens on is run in test:watch-real)', /JSONObject cj = o\.optJSONObject\("cardio"\)/.test(tsSrc) && /if \(arr != null\) for/.test(tsSrc) && !/arr\.length\(\) == 0/.test(tsSrc))
  check('nothing to send with no rows', watchTodayPayload({ date: 'd', title: 't', estimatedMax: null, rows: [] }) === null)

  // THE BUILD-UP (his gym report, 1 Dec 2026: "the watch doesn't show warm up sets ... deadlifts went straight to my
  // working sets on the watch"). The rows SetGrid draws, read from the same place (watch-ramp.ts), sent before Set 1.
  const { watchRampFor } = await import('../src/lib/watch-ramp')
  const { formatRampSets } = await import('../src/lib/session-derive')
  const dl = { name: 'Trap Bar Deadlift', sets: 3, reps: '6', rest: '150s', tier: 'tier_1_primary', suggested_load_kg: 95,
    ramp_up: { exercise: 'Trap Bar Deadlift', abbreviated: false, sets: [
      { set_number: 1, load_percent: 40, reps: 8, note: '' }, { set_number: 2, load_percent: 60, reps: 5, note: '' }, { set_number: 3, load_percent: 80, reps: 3, note: '' }] } } as never
  const dlLogs = [
    { exercise_id: 'tbdl', exercise_name: 'Trap Bar Deadlift', is_warmup: true, set_number: 1, weight_kg: 40, reps_completed: 8 },
    { exercise_id: 'tbdl', exercise_name: 'Trap Bar Deadlift', is_warmup: false, set_number: 1, weight_kg: 95, reps_completed: 6 },
  ] as never
  const ramp = watchRampFor(dl, dlLogs, 'tbdl', 150) as { warmups?: { reps: number; kg?: number }[]; warmupsDone?: number; warmupRestSeconds?: number }
  const phoneRamp = formatRampSets(dl) as { kind: string; sets: { kg: number; reps: number }[] }
  check('the watch is sent the build-up rows the phone draws, by number, each with the weight and reps its tick saves (a saved row its own log), in order',
    JSON.stringify(ramp.warmups) === JSON.stringify(phoneRamp.sets.map((r, i) => (i === 0 ? { n: 1, reps: 8, kg: 40, done: true } : { n: i + 1, reps: r.reps, kg: r.kg }))) && (ramp.warmups?.length ?? 0) === 3, { ramp, phoneRamp })
  // THE LADDER THE PHONE WILL SAVE (the lead's review M1): Set 1 typed at 110 (a draft, nothing logged) re-works the
  // build-up on the phone (SetGrid: set1SaidKg, liveRamp); the watch is sent exactly those rows and Set 1's weight.
  const { liveRamp, set1SaidKg } = await import('../src/lib/session-derive')
  const typed = { draft: (id: string, n: number) => (id === 'tbdl' && n === 1 ? { weight: '110', reps: '', isBodyweight: false } : undefined), extras: () => [] as number[] }
  const ramp110 = watchRampFor(dl, [], 'tbdl', 150, typed) as { warmups?: { n: number; reps: number; kg?: number }[]; set1Kg?: number }
  const phone110 = liveRamp(phoneRamp.sets.map((r, i) => ({ setNumber: i + 1, reps: r.reps, kg: r.kg, percent: [40, 60, 80][i] })), set1SaidKg(undefined, typed.draft('tbdl', 1)), 95, 'Trap Bar Deadlift') ?? []
  check('Set 1 typed at 110 on the phone: the watch\'s rows ARE the phone\'s re-worked rows (never the printed 37.5/57.5/75), and Set 1 rides along at 110',
    JSON.stringify(ramp110.warmups) === JSON.stringify(phone110.map(r => ({ n: r.setNumber, reps: r.reps, kg: r.kg }))) && ramp110.warmups?.[0]?.kg !== 37.5 && ramp110.set1Kg === 110, { ramp110, phone110 })
  // BY NUMBER (S1): warm-up 2 ticked alone on the phone is done; 1 and 3 stay open. A row he added (4) with no weight
  // typed goes with none (the watch says "Weight by feel"), and with one typed, at that weight.
  const only2 = [{ exercise_id: 'tbdl', exercise_name: 'Trap Bar Deadlift', is_warmup: true, set_number: 2, weight_kg: 60, reps_completed: 5 }] as never
  const added = (w?: string) => ({ draft: (id: string, n: number) => (id === 'tbdl#warmup' && n === 4 && w ? { weight: w, reps: '2', isBodyweight: false } : undefined), extras: (id: string) => (id === 'tbdl#warmup' ? [4] : []) })
  const rOut = watchRampFor(dl, only2, 'tbdl', 150, added()) as { warmups?: { n: number; reps: number; kg?: number; done?: boolean }[] }
  const rTyped = watchRampFor(dl, only2, 'tbdl', 150, added('85')) as { warmups?: { n: number; reps: number; kg?: number; done?: boolean }[] }
  check('a warm-up ticked out of order (2 alone) is done by its NUMBER; 1 and 3 stay open',
    (rOut.warmups ?? []).map(w => `${w.n}${w.done ? 'd' : ''}`).join(',') === '1,2d,3,4', rOut.warmups)
  check('...a row he added with no weight goes with none; typed, at his weight and reps', rOut.warmups?.[3]?.kg === undefined && rTyped.warmups?.[3]?.kg === 85 && rTyped.warmups?.[3]?.reps === 2, { a: rOut.warmups?.[3], b: rTyped.warmups?.[3] })
  check('...the done count is the WARM-UP logs only (a working set never counts as a warm-up)', ramp.warmupsDone === 1, ramp.warmupsDone)
  check('...and the rest after the last one is the phone\'s own (a heavy main lift: 2:00, never over its working rest)', ramp.warmupRestSeconds === 120, ramp.warmupRestSeconds)
  check('a ramp written for another lift (stale), or none, sends no build-up',
    JSON.stringify(watchRampFor({ ...(dl as object), ramp_up: { exercise: 'Back Squat', abbreviated: false, sets: [{ set_number: 1, load_percent: 50, reps: 5, note: '' }] } } as never, [], 'tbdl', 150)) === '{}'
    && JSON.stringify(watchRampFor({ ...(dl as object), ramp_up: undefined } as never, [], 'tbdl', 150)) === '{}')
  const wuJson = JSON.parse(watchTodayPayload({ date: '2026-12-01', title: 'Legs', estimatedMax: null,
    rows: [{ id: 'tbdl', name: 'Trap Bar Deadlift', sets: 3, reps: '6', suggestedLoad: '~95kg', restSeconds: 150, done: 0, ...ramp },
      { id: 'curl', name: 'Curl', sets: 2, reps: '12', suggestedLoad: null, restSeconds: 60, done: 0 }],
    days: [{ date: '2026-12-03', title: 'Legs', rows: [{ id: 'tbdl', name: 'Trap Bar Deadlift', sets: 3, reps: '6', suggestedLoad: '~95kg', restSeconds: 150, done: 0, ...ramp }] }] }) ?? '{}')
  const wu0 = wuJson.exercises?.[0]
  check('the payload carries the build-up under the keys the watch reads (warmups, warmupsDone, warmupRest)',
    JSON.stringify(wu0?.warmups) === JSON.stringify(ramp.warmups) && wu0?.warmupsDone === 1 && wu0?.warmupRest === 120, wu0)
  check('...the working sets are untouched by it (3 sets, none done)', wu0?.sets === 3 && wu0?.done === 0, wu0)
  check('...a lift with no build-up carries none', !('warmups' in (wuJson.exercises?.[1] ?? {})), wuJson.exercises?.[1])
  check('...and a day ahead carries its build-up with none done', wuJson.days?.[0]?.exercises?.[0]?.warmups?.length === 3 && wuJson.days[0].exercises[0].warmupsDone === 0, wuJson.days?.[0]?.exercises?.[0])
  const panelWu = strip(read('src/components/exercise/TodayPanel.tsx'))
  const linkWu = strip(read('src/components/exercise/WatchLink.tsx'))
  check('the Exercise tab hands the watch the row it draws, today\'s and the days ahead\'s, and the watch link works out the build-up (today\'s warm-up logs counted, none for a day ahead)',
    (panelWu.match(/rampFrom: rowEx,/g) ?? []).length === 2 && !/watchRampFor/.test(panelWu)
    && /\.\.\.watchRampFor\(r\.rampFrom, dayLogs, r\.id, r\.restSeconds, held\)/.test(linkWu)
    && /planRows = rows\.map\(r => withFelt\(withRamp\(r, todayLogs, \{ draft: setDraft, extras: extraSetsFor \}\), todayLogs\)\)/.test(linkWu) && /d\.rows\.map\(r => withRamp\(r, \[\]\)\)/.test(linkWu))
  check('every exercise on the day goes to the watch, a movement-prep move (Kettlebell Swings) included: no filter on the list',
    /const watchRows: WatchRow\[\] \| null = planOnWatchToday && workout && isPhoneApp\(\)\s*\? workout\.exercises\.map\(ex =>/.test(panelWu))
  const tsWu = strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/TodayStore.java'))
  check('the watch reads the same keys', /e\.optJSONArray\("warmups"\)/.test(tsWu) && /e\.optInt\("warmupsDone", 0\)/.test(tsWu) && /e\.optInt\("warmupRest", 0\)/.test(tsWu))
  const logWu = strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/SetLog.java'))
  const mainWu = strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/MainActivity.java'))
  check('the watch shows the build-up before the set screen, and a warm-up is sent marked "warmup", never as a numbered working set',
    /if \(LiftFlow\.onWarmup\(x, state\)\) \{ showWarmup\(s, x\); return; \}\s*int setNumber[\s\S]{0,700}?begin\(Screen\.LOG\);/.test(mainWu)
    && /private void warmupDone\([\s\S]{0,900}int n = open\[i\];[\s\S]{0,200}SetLog\.warmUp\(this, s, x, n\)/.test(mainWu) && /of\("set", s, x, n\)\.put\("warmup", true\)/.test(logWu))
  check('...exactly the phone\'s OPEN rows by number ("Log all" too), a row with no weight never counted done on the watch, and nothing open says so',
    /int\[\] open = LiftFlow\.openWarmupNumbers\(x, state\);/.test(mainWu) && /boolean waits = LiftFlow\.warmupByFeel\(x, n\);/.test(logWu) && /if \(waits\) TodayStore\.waitWarm\(c, x, n\); else TodayStore\.tickWarm\(c, x, n\);/.test(logWu)
    && /if \(open\.length == 0\) \{[\s\S]{0,80}Already logged on your phone/.test(mainWu))
  check('...and the watch reads each row\'s number, whether it is saved, and Set 1\'s weight, which its Set 1 screen uses before the phone names a working set',
    /x\.warmN\[k\] = Math\.max\(1, w\.optInt\("n", k \+ 1\)\);/.test(tsWu) && /x\.warmSaved\[k\] = w\.optBoolean\("done", false\);/.test(tsWu)
    && /x\.phoneDone == 0 && !Double\.isNaN\(x\.set1Kg\) && x\.set1Kg > 0 \? x\.set1Kg : x\.kg/.test(tsWu))
  check('...and a weightless row on a loaded lift reads "Weight by feel" on its own screen', /LiftFlow\.warmupByFeel\(x, n\) \? "Weight by feel" : bodyLoad\(x\)/.test(mainWu))
  check('...a warm-up never ticks the working count', !/recordSet/.test(logWu.slice(logWu.indexOf('static boolean warmUp('))) && /recordSet/.test(logWu))

  console.log('\n2. The watch\'s events on the phone')
  const ctx = { profileId: 'p1', body: { weightKg: 80, age: 40, gender: 'male' as const } }
  const now = Date.now()
  const r1 = await applyWatchEvents([{ id: 'h1', type: 'hr', samples: [[now - 3000, 139], [now - 2000, 141], [now - 1000, 143], [now - 500, 900]] }], ctx)
  check('heart rate readings go into the live store, a reading no heart makes dropped', r1.readings === 3 && strap.liveHeartRate() === 143, { r1, live: strap.liveHeartRate() })
  check('...said as the watch\'s', strap.liveHeartSource() === 'watch')
  check('...and with no strap paired the readings still count for a session\'s figure', !strap.pairedStrap() && strap.hasOwnReadings())
  const sum = strap.strapReadingsBetween(new Date(now - 10_000), new Date(now))
  check('...the session\'s figure reads them', sum?.max === 143, sum)
  strap.__resetStrapForTests()
  const late = Date.now() - 60 * 60_000
  await applyWatchEvents([{ id: 'h2', type: 'hr', samples: [[late, 120], [late + 1000, 121], [late + 2000, 119]] }], ctx)
  check('a batch that waited on the watch is kept at its own time but is never "live"', strap.liveHeartRate() === null && strap.strapReadingsBetween(new Date(late - 1000), new Date(late + 5000))?.max === 121, { live: strap.liveHeartRate(), sum: strap.strapReadingsBetween(new Date(late - 1000), new Date(late + 5000)) })
  // CALORIES FOR A WEIGHTS SESSION (his request 27 Nov 2026, "my watch was on the weight session ... it didn't log any
  // calories burned"): kept with the day's session, and on the phone first when there is no row (or no column) yet.
  const cal = await import('../src/lib/session-calories')
  const r0 = await applyWatchEvents([{ id: 'l1', type: 'lift-end', date: '2026-11-27', kcal: 241.6, startedAt: 1, endedAt: 2 }], ctx)
  check('the watch\'s calories for a weights session with no session row yet are kept on the phone and shown', r0.logged === 1 && (await cal.readSessionCalories('p1', '2026-11-27')) === 242)
  db.workout_sessions = [{ id: 'ws1', profile_id: 'p1', date: '2026-11-27' }]
  const shown = await cal.readSessionCalories('p1', '2026-11-27')
  check('...and once the session row exists it is saved to it', shown === 242 && db.workout_sessions[0].active_kcal === 242, db.workout_sessions[0])
  await applyWatchEvents([{ id: 'l2', type: 'lift-end', date: '2026-11-27', kcal: 0 }, { id: 'l3', type: 'lift-end', date: '2026-11-27', kcal: 99999 }], ctx)
  check('...a count of nothing, or an impossible one, is not kept', db.workout_sessions[0].active_kcal === 242)
  const mainKcal = strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/MainActivity.java'))
  check('the watch sends a weights session\'s calories when he ends it', /private void endLift\(\) \{[\s\S]{0,200}WorkoutService\.tellLiftEnd\(this\);/.test(mainKcal) && /static void tellLiftEnd\(Context c\) \{[\s\S]{0,500}e\.put\("type", "lift-end"\);[\s\S]{0,400}e\.put\("kcal", Math\.round\(l\.kcal\)\);[\s\S]{0,300}PhoneLink\.send\(c, e\)/.test(strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/WorkoutService.java'))))
  check('the session summary shows them, from the session\'s own record', /readSessionCalories\(who, day\)/.test(strip(read('src/components/exercise/SessionSummaryDialog.tsx'))) && /data-testid="summary-calories"/.test(read('src/components/exercise/SessionSummaryDialog.tsx')))

  rec.writeRecording(null)
  const startedAt = Date.parse('2026-11-27T09:00:00')
  await applyWatchEvents([{ id: 'c1', type: 'cardio-start', activity: 'Walk', startedAt }], ctx)
  check('a walk started on the watch shows running on the phone', rec.readRecording()?.activity === 'Walk' && rec.readRecording()?.startedAt === new Date(startedAt).toISOString(), rec.readRecording())
  rec.writeRecording({ activity: 'Run', startedAt: new Date(startedAt).toISOString() })
  await applyWatchEvents([{ id: 'c1b', type: 'cardio-start', activity: 'Walk', startedAt }], ctx)
  check('...never over a workout already open on the phone', rec.readRecording()?.activity === 'Run')
  rec.writeRecording({ activity: 'Walk', startedAt: new Date(startedAt).toISOString() })
  const end = { id: 'c2', type: 'cardio-end', activity: 'Walk', startedAt, endedAt: startedAt + 30 * 60_000, effort: 'steady', zone: 3, steps: 3400, distanceM: 2600, kcal: 140, avgBpm: 118, maxBpm: 131 }
  const r2 = await applyWatchEvents([end], ctx)
  const logs = db.cardio_logs.length ? db.cardio_logs : JSON.parse(store.get('fitplan_cardio_pending_v1') ?? '[]')
  const { getCardioLogsForDateMerged } = await import('../src/lib/cardio-log-store')
  const merged = await getCardioLogsForDateMerged('p1', '2026-11-27')
  const w = merged.find(l => l.activity_name === 'Walk')
  check('ended on the watch with its effort tap: logged', r2.logged === 1 && !!w, { r2, merged, logs: logs.length })
  check('...30 minutes, Steady, with the watch\'s steps (over the phone\'s 999), distance and calories', w?.duration_minutes === 30 && w?.steps === 3400 && Number(w?.distance_km) === 2.6 && w?.active_kcal === 140 && w?.kcal_estimated === false, w)
  check('...and the effort he tapped', (w?.intensity_rpe ?? 0) >= 5 && (w?.intensity_rpe ?? 0) <= 6, w?.intensity_rpe)
  check('...the open workout on the phone is closed', rec.readRecording() === null)
  const r3 = await applyWatchEvents([{ ...end, id: 'c3' }], ctx)
  check('THE SAME WORKOUT IS NEVER LOGGED TWICE (ended on the phone too, or sent again)', r3.logged === 0 && (await getCardioLogsForDateMerged('p1', '2026-11-27')).filter(l => l.activity_name === 'Walk').length === 1)
  // A START EVENT THAT ARRIVES LATE never re-opens a walk already logged (27 Nov 2026: it blocked the next walk).
  await applyWatchEvents([{ id: 'c1late', type: 'cardio-start', activity: 'Walk', startedAt }], ctx)
  check('a late "started" for a walk already logged does not open it again on the phone', rec.readRecording() === null, rec.readRecording())
  const r3b = await applyWatchEvents([{ ...end, id: 'c3b', startedAt: startedAt + 5 * 3600_000, endedAt: startedAt + 5 * 3600_000 + 30 * 60_000 }], ctx)
  check('A SECOND WALK THE SAME DAY IS LOGGED (his report 27 Nov 2026: "it doesn\'t get added")',
    r3b.logged === 1 && (await getCardioLogsForDateMerged('p1', '2026-11-27')).filter(l => l.activity_name === 'Walk').length === 2)

  // THE TWO CALORIE GAPS (27 Nov 2026, after "didn't log any calories burned").
  const calMod = await import('../src/lib/session-calories')
  // (1) A weights session ended on the phone only: the watch's running count rides with its heart rate.
  db.workout_sessions = [{ id: 'ws2', profile_id: 'p1', date: '2026-11-28' }]
  await applyWatchEvents([{ id: 'hrk1', type: 'hr', samples: [[Date.now(), 120]], kind: 'lift', activity: '', startedAt: 1, date: '2026-11-28', kcal: 87.4 }], ctx)
  check('a weights session\'s running count from the watch is the session\'s calories, ended on the watch or not',
    (await calMod.readSessionCalories('p1', '2026-11-28')) === 87 && db.workout_sessions[0].active_kcal === 87, db.workout_sessions[0])
  // THE LAST COUNT IS SAVED AT ONCE (27 Nov 2026, the watch leftovers): a running count waits a minute between saves,
  // and the workout's final one, marked by the watch, never does.
  await applyWatchEvents([{ id: 'hrk1b', type: 'hr', samples: [], kind: 'lift', activity: '', startedAt: 1, date: '2026-11-28', kcal: 101 }], ctx)
  const held = db.workout_sessions[0].active_kcal
  await applyWatchEvents([{ id: 'hrk1c', type: 'hr', samples: [], kind: 'lift', activity: '', startedAt: 1, date: '2026-11-28', kcal: 104, final: true }], ctx)
  check('a running count inside the minute waits, and the watch\'s final count is saved at once', held === 87 && db.workout_sessions[0].active_kcal === 104, { held, now: db.workout_sessions[0].active_kcal })
  // (2) A walk the watch app runs and the phone ends: its count is the log's calories, never over a device figure.
  const walkStart = Date.parse('2026-11-27T19:00:00')
  const walkEndIso = new Date(walkStart + 20 * 60_000).toISOString()
  await applyWatchEvents([{ id: 'hrk2', type: 'hr', samples: [[walkStart + 19 * 60_000, 110]], kind: 'cardio', activity: 'Walk', startedAt: walkStart, date: '2026-11-27', kcal: 96, at: walkStart + 19.5 * 60_000 }], ctx)
  check('...a walk the watch is running is known by its count at End, matched by name and start', calMod.watchCardioKcalFor('Walk', new Date(walkStart + 30_000).toISOString(), walkEndIso) === 96
    && calMod.watchCardioKcalFor('Run', new Date(walkStart).toISOString(), walkEndIso) === null && calMod.watchCardioKcalFor('Walk', new Date(walkStart + 10 * 60_000).toISOString(), walkEndIso) === null)
  const ar = await import('../src/lib/activity-recording')
  const fig = (kcal: number | null, est = false) => ({ minutes: 20, steps: null, distanceKm: null, kcal, kcalEstimated: est, avgHeartRate: null, maxHeartRate: null })
  const recW = { activity: 'Walk', startedAt: new Date(walkStart).toISOString(), endedAt: new Date(walkStart + 20 * 60_000).toISOString() }
  const vNone = ar.logRecording({ profileId: 'p1', date: '2026-11-27', recording: recW, figures: fig(null), effort: 'easy', watchKcal: 96 })
  const vEst = ar.logRecording({ profileId: 'p1', date: '2026-11-27', recording: recW, figures: fig(70, true), effort: 'easy', watchKcal: 96 })
  const vDev = ar.logRecording({ profileId: 'p1', date: '2026-11-27', recording: recW, figures: fig(110), effort: 'easy', watchKcal: 96 })
  check('...a walk ended on the phone takes the watch\'s count over none and over an estimate, never over the phone\'s own device figure',
    vNone?.active_kcal === 96 && vNone?.kcal_estimated === false && vEst?.active_kcal === 96 && vDev?.active_kcal === 110, [vNone?.active_kcal, vEst?.active_kcal, vDev?.active_kcal])
  // (3) Ended on the phone first, then on the watch: the watch's figures fill what the log lacks.
  const lateStart = Date.parse('2026-11-27T21:00:00')
  db.cardio_logs.push({ id: 'phone-walk', user_id: 'p1', date: '2026-11-27', activity_name: 'Walk', duration_minutes: 25, intensity_rpe: 3, started_at: new Date(lateStart).toISOString(), completed_at: new Date(lateStart + 25 * 60_000).toISOString(), active_kcal: null, steps: null })
  await applyWatchEvents([{ id: 'late-end', type: 'cardio-end', activity: 'Walk', startedAt: lateStart, endedAt: lateStart + 25 * 60_000, effort: 'easy', kcal: 131, steps: 2900 }], ctx)
  const filledRow = db.cardio_logs.find(r => r.id === 'phone-walk')
  check('...a walk ended on the phone and then on the watch gets the watch\'s calories and steps, once', filledRow?.active_kcal === 131 && filledRow?.steps === 2900
    && db.cardio_logs.filter(r => r.activity_name === 'Walk' && r.started_at === new Date(lateStart).toISOString()).length === 1, filledRow)
  // THE WATCH'S STEPS WIN WHICHEVER END WAS FIRST (his report 28 Nov 2026, "The watch and phone steps disagree"): his
  // walk ended on the phone with the store's 2,090 steps and 1.47 km while the watch had 2,138 and 1.80. The lead's
  // review: only when the two Ends are within two minutes, distance only from the watch's own GPS route.
  const agreeStart = Date.parse('2026-11-27T00:30:00')
  const phoneRow = (id: string, activity: string, startMs: number, endMs: number, extra: Row = {}) => db.cardio_logs.push({ id, user_id: 'p1', date: '2026-11-27', activity_name: activity, duration_minutes: Math.round((endMs - startMs) / 60000), intensity_rpe: 3, started_at: new Date(startMs).toISOString(), completed_at: new Date(endMs).toISOString(), active_kcal: 58, steps: 2090, distance_km: 1.47, ...extra })
  const watchEnd = (id: string, activity: string, startMs: number, endMs: number, extra: Row = {}) => ({ id, type: 'cardio-end', activity, startedAt: startMs, endedAt: endMs, effort: 'easy', kcal: 61, steps: 2138, distanceM: 1802, ...extra })
  phoneRow('phone-walk-2', 'Walk', agreeStart, agreeStart + 20 * 60_000)
  phoneRow('phone-bike', 'Bike', agreeStart, agreeStart + 20 * 60_000, { active_kcal: 140, steps: null, distance_km: null })
  await applyWatchEvents([
    watchEnd('agree-end', 'walk', agreeStart + 30_000, agreeStart + 20 * 60_000 + 40_000), // a name in another case, a start 30 s apart, End 40 s later
    watchEnd('agree-bike', 'Bike', agreeStart, agreeStart + 20 * 60_000, { kcal: 150, steps: 900, distanceM: 6000 }),
  ], ctx)
  const agreed = db.cardio_logs.find(r => r.id === 'phone-walk-2'), bikeRow = db.cardio_logs.find(r => r.id === 'phone-bike')
  check('...a walk the phone ended first takes the WATCH\'s steps (2,138), keeps the phone\'s distance with no GPS route (1.47) and its own calories',
    agreed?.steps === 2138 && agreed?.distance_km === 1.47 && agreed?.active_kcal === 58, agreed)
  check('...matched in any case of name, and never logged a second time', db.cardio_logs.filter(r => String(r.activity_name).toLowerCase() === 'walk' && r.started_at === new Date(agreeStart).toISOString()).length === 1
    && (await getCardioLogsForDateMerged('p1', '2026-11-27')).filter(l => l.started_at != null && Math.abs(Date.parse(l.started_at) - agreeStart) < 120_000 && /walk/i.test(l.activity_name)).length === 1)
  check('...and a bike never takes steps or distance from it', bikeRow?.steps == null && bikeRow?.distance_km == null, bikeRow)
  const gpsStart = agreeStart + 3600_000
  phoneRow('phone-walk-gps', 'Walk', gpsStart, gpsStart + 20 * 60_000)
  await applyWatchEvents([watchEnd('gps-end', 'Walk', gpsStart, gpsStart + 20 * 60_000, { routeM: 1750 })], ctx)
  check('...with a real GPS route, the ROUTE\'s length (1.75) replaces the phone\'s, never the watch\'s other distance (1.80)', db.cardio_logs.find(r => r.id === 'phone-walk-gps')?.distance_km === 1.75, db.cardio_logs.find(r => r.id === 'phone-walk-gps'))
  // THE WATCH ENDED HALF AN HOUR AFTER THE PHONE: its figures cover time the log does not, so none are taken.
  const lateWatch = agreeStart + 2 * 3600_000
  phoneRow('phone-walk-late', 'Walk', lateWatch, lateWatch + 20 * 60_000, { steps: null })
  await applyWatchEvents([watchEnd('late-watch', 'Walk', lateWatch, lateWatch + 50 * 60_000, { steps: 5200, routeM: 4000 })], ctx)
  const lw = db.cardio_logs.find(r => r.id === 'phone-walk-late')
  check('a watch ended 30 minutes after the phone gives the 20-minute log nothing (not even an empty field)', lw?.steps == null && lw?.distance_km === 1.47 && lw?.active_kcal === 58, lw)
  // A ZERO FROM THE WATCH is "nothing counted", on both paths: never over the phone's real figure.
  const zeroStart = agreeStart + 3 * 3600_000
  phoneRow('phone-walk-zero', 'Walk', zeroStart, zeroStart + 20 * 60_000)
  await applyWatchEvents([watchEnd('zero-end', 'Walk', zeroStart, zeroStart + 20 * 60_000, { steps: 0, distanceM: 0, routeM: 0, kcal: 0 })], ctx)
  const zr = db.cardio_logs.find(r => r.id === 'phone-walk-zero')
  check('a watch that counted 0 leaves the phone-first log\'s 2,090, 1.47 and 58 kcal', zr?.steps === 2090 && zr?.distance_km === 1.47 && zr?.active_kcal === 58, zr)
  const zeroFirst = agreeStart + 4 * 3600_000
  await applyWatchEvents([watchEnd('zero-first', 'Run', zeroFirst, zeroFirst + 20 * 60_000, { steps: 0, distanceM: 0, routeM: 0, kcal: 0 })], ctx)
  const zf = (await getCardioLogsForDateMerged('p1', '2026-11-27')).find(l => l.activity_name === 'Run' && l.started_at === new Date(zeroFirst).toISOString())
  check('...and ended on the watch first, a 0 gives way to the phone\'s own store (999 steps)', zf?.steps === 999, zf)
  const hcz = (globalThis as { __healthAdapterForTest?: Record<string, unknown> }).__healthAdapterForTest!
  hcz.activeKcalBetween = async () => 77
  const zeroKcal = agreeStart + 4.2 * 3600_000
  await applyWatchEvents([watchEnd('zero-kcal', 'Run', zeroKcal, zeroKcal + 20 * 60_000, { kcal: 0 })], ctx)
  delete hcz.activeKcalBetween
  const zk = (await getCardioLogsForDateMerged('p1', '2026-11-27')).find(l => l.activity_name === 'Run' && l.started_at === new Date(zeroKcal).toISOString())
  check('...and a watch 0 for calories gives way to the phone\'s real 77 kcal', zk?.active_kcal === 77, zk)
  // ENDED ON THE WATCH FIRST, NO GPS ROUTE, and the phone's store holds a distance: the store's distance stands.
  const hc = (globalThis as { __healthAdapterForTest?: Record<string, unknown> }).__healthAdapterForTest!
  hc.distanceMetersBetween = async () => 1470
  const noGps = agreeStart + 4.5 * 3600_000
  await applyWatchEvents([watchEnd('nogps-first', 'Jog', noGps, noGps + 20 * 60_000)], ctx)
  await applyWatchEvents([watchEnd('gps-first', 'Hike', noGps, noGps + 20 * 60_000, { routeM: 1750 })], ctx)
  delete hc.distanceMetersBetween
  const day = await getCardioLogsForDateMerged('p1', '2026-11-27')
  const ng = day.find(l => l.activity_name === 'Jog'), gp = day.find(l => l.activity_name === 'Hike')
  check('ended on the watch first: its steps, but the STORE\'s distance (1.47) with no real route, and the route\'s length (1.75) with one',
    ng?.steps === 2138 && Number(ng?.distance_km) === 1.47 && Number(gp?.distance_km) === 1.75, [ng, gp])
  // A LOG STILL IN THE PHONE'S QUEUE (no signal when it was ended on the phone): the watch's figures go into the queue.
  const queuedStart = agreeStart + 5 * 3600_000
  const { saveCardioLog } = await import('../src/lib/cardio-log-store')
  saveCardioLog({ userId: 'p1', date: '2026-11-27', activityName: 'Walk', durationMinutes: 20, intensityRpe: 3, startedAt: new Date(queuedStart).toISOString(), endedAt: new Date(queuedStart + 20 * 60_000).toISOString(), steps: 2090, distanceKm: 1.47 })
  await applyWatchEvents([watchEnd('queued-end', 'Walk', queuedStart, queuedStart + 20 * 60_000)], ctx)
  const queued = (await getCardioLogsForDateMerged('p1', '2026-11-27')).filter(l => l.started_at === new Date(queuedStart).toISOString())
  check('a phone log still queued (no signal) takes the watch\'s steps in the queue, once', queued.length === 1 && queued[0].steps === 2138 && queued[0].syncStatus === 'pending', queued)
  // A FILL THAT CANNOT BE WRITTEN IS KEPT AND TRIED AGAIN (the lead's second review): the database refuses once.
  const retryStart = agreeStart + 6 * 3600_000
  phoneRow('phone-walk-retry', 'Walk', retryStart, retryStart + 20 * 60_000)
  failNext.update = true
  await applyWatchEvents([watchEnd('retry-end', 'Walk', retryStart, retryStart + 20 * 60_000)], ctx)
  const before = db.cardio_logs.find(r => r.id === 'phone-walk-retry')?.steps
  const keptFills = JSON.parse(store.get('fitplan_watch_fill_retry') ?? '[]')
  const { retryWaitingFills } = await import('../src/lib/watch-bridge')
  const landed = await retryWaitingFills(ctx)
  check('a refused update keeps the watch\'s figures and the next pass writes them (2,090 -> 2,138), then forgets them',
    before === 2090 && keptFills.length === 1 && landed === 1 && db.cardio_logs.find(r => r.id === 'phone-walk-retry')?.steps === 2138 && !store.get('fitplan_watch_fill_retry'), { before, kept: keptFills.length, landed })
  // THE QUEUE'S CATCH-UP NEVER ERASES A WRITE MADE DURING IT (the lead's second review, a MUST): a log is sent, the
  // watch's steps reach it while the insert is in flight, and a second log is saved while the catch-up update is.
  const cls = await import('../src/lib/cardio-log-store')
  const raceStart = agreeStart + 7 * 3600_000
  const first = cls.saveCardioLog({ userId: 'p1', date: '2026-11-27', activityName: 'Walk', durationMinutes: 20, intensityRpe: 3, startedAt: new Date(raceStart).toISOString(), endedAt: new Date(raceStart + 20 * 60_000).toISOString(), steps: 2090 })!
  let openInsert!: () => void, openUpdate!: () => void
  hold.insert = new Promise<void>(r => { openInsert = r })
  hold.update = new Promise<void>(r => { openUpdate = r })
  ;(globalThis as { navigator: { onLine: boolean } }).navigator.onLine = true
  const flushing = cls.flushPending()
  await new Promise(r => setTimeout(r, 0))
  cls.patchQueuedCardioLog(first.clientId!, { steps: 2138 }) // the watch's steps, while the insert is in flight
  openInsert(); delete hold.insert
  await new Promise(r => setTimeout(r, 0)); await new Promise(r => setTimeout(r, 0))
  ;(globalThis as { navigator: { onLine: boolean } }).navigator.onLine = false
  const second = cls.saveCardioLog({ userId: 'p1', date: '2026-11-27', activityName: 'Row', durationMinutes: 10, intensityRpe: 3 })! // saved during the catch-up
  openUpdate(); delete hold.update
  await flushing
  const queue = JSON.parse(store.get('fitplan_cardio_pending_v1') ?? '[]') as { clientId: string; status: string; lateFigures?: unknown }[]
  const sentRow = db.cardio_logs.find(r => r.started_at === new Date(raceStart).toISOString())
  check('a log saved while the catch-up update was in flight survives it', queue.some(i => i.clientId === second.clientId), queue.map(i => i.clientId))
  check('...and the steps that arrived during the insert reach the database row (2,138), the mark then cleared', sentRow?.steps === 2138 && !queue.find(i => i.clientId === first.clientId)?.lateFigures, sentRow)
  // And while it runs: its running steps and distance ride with the heart rate, stamped with the watch's own time.
  await applyWatchEvents([{ id: 'hrs1', type: 'hr', samples: [[agreeStart + 599_000, 104]], kind: 'cardio', activity: 'Walk', startedAt: agreeStart + 600_000, date: '2026-11-27', kcal: 40, steps: 1180, distanceM: 900, at: agreeStart + 610_000 }], ctx)
  const wlive = (await import('../src/lib/watch-cardio-live')).watchCardioAt('Walk', new Date(agreeStart + 600_000).toISOString(), agreeStart + 620_000)
  check('the watch\'s running steps and distance reach the phone with its heart rate, at the watch\'s own time', wlive?.steps === 1180 && wlive?.distanceM === 900 && wlive?.at === agreeStart + 610_000, wlive)
  const svcK = strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/WorkoutService.java'))
  check('the watch sends its running count with every heart rate batch', /e\.put\("type", "hr"\);[\s\S]{0,300}e\.put\("kind", LIVE\.kind\);[\s\S]{0,200}if \(LIVE\.kcal > 0\) e\.put\("kcal", Math\.round\(LIVE\.kcal\)\);/.test(svcK))
  check('...and its steps, distance, its own time, and a real route\'s own length, in the same batch', /e\.put\("type", "hr"\);[\s\S]{0,600}if \(LIVE\.steps > 0\) e\.put\("steps", LIVE\.steps\);\s*if \(LIVE\.distanceM > 0\) e\.put\("distanceM", Math\.round\(LIVE\.distanceM\)\);[\s\S]{0,200}e\.put\("at", System\.currentTimeMillis\(\)\);[\s\S]{0,200}long routeM = realRouteMetres\(LIVE, System\.currentTimeMillis\(\)\);\s*if \(routeM > 0\) e\.put\("routeM", routeM\);[\s\S]{0,200}PhoneLink\.send/.test(svcK))
  const realRoute = svcK.slice(svcK.indexOf('static long realRouteMetres('), svcK.indexOf('static long realRouteMetres(') + 500)
  check('...a REAL route only: at least 200 m, its points spanning at least half the workout (a fix at the door or indoor jitter is not a distance)',
    /static final double REAL_ROUTE_MIN_M = 200;/.test(svcK) && /if \(l\.routeMetres < REAL_ROUTE_MIN_M \|\| l\.firstRouteAt == 0 \|\| elapsed <= 0\) return -1;/.test(realRoute) && /return \(l\.lastRouteAt - l\.firstRouteAt\) \* 2 >= elapsed \? Math\.round\(l\.routeMetres\) : -1;/.test(realRoute))
  check('...its length is added along the kept points, and a new workout starts at none', /if \(!Double\.isNaN\(lastKeptLat\)\) LIVE\.routeMetres \+= metres\(lastKeptLat, lastKeptLng, lat, lng\);\s*if \(LIVE\.firstRouteAt == 0\) LIVE\.firstRouteAt = at;\s*LIVE\.lastRouteAt = at;\s*lastKeptLat = lat;/.test(svcK)
    && /l\.endedAt = 0; l\.routeMetres = 0; l\.firstRouteAt = 0; l\.lastRouteAt = 0;/.test(svcK))
  check('...and the watch\'s End sends the same', /long routeM = WorkoutService\.realRouteMetres\(l, System\.currentTimeMillis\(\)\);\s*if \(routeM > 0\) e\.put\("routeM", routeM\);/.test(strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/MainActivity.java'))))
  check('the phone\'s live card shows the watch\'s steps first, the phone\'s own sensor only without it', /const liveSteps = watchSteps \?\? phoneSteps/.test(strip(read('src/components/RecordActivityCard.tsx'))))
  check('the phone\'s recorder hands the watch\'s count AT END to the log', /watchKcal: rec\.endedAt \? watchCardioKcalFor\(rec\.activity, rec\.startedAt, rec\.endedAt\) : null/.test(read('src/components/RecordActivityCard.tsx')))
  rec.writeRecording({ activity: 'Bike', startedAt: new Date().toISOString() })
  await applyWatchEvents([{ ...end, id: 'c4', activity: 'Run', startedAt: startedAt + 3 * 3600_000, endedAt: startedAt + 3.5 * 3600_000 }], ctx)
  check('logging a watch workout leaves a different open workout on the phone as it was', rec.readRecording()?.activity === 'Bike')
  const r4 = await applyWatchEvents([{ id: 'c5', type: 'cardio-end', activity: 'Walk', startedAt: startedAt + 6 * 3600_000, endedAt: startedAt + 6 * 3600_000 + 20 * 60_000, effort: 'flat-out' }], ctx)
  check('an effort the app does not know is not logged as a guess', r4.logged === 0)

  const r5 = await applyWatchEvents([
    { id: 's1', type: 'set', date: '2026-11-27', exerciseId: 'bench', name: 'Barbell Bench Press', setNumber: 1, at: 1 },
    { id: 's1', type: 'set', date: '2026-11-27', exerciseId: 'bench', name: 'Barbell Bench Press', setNumber: 1, at: 1 },
    { id: 's2', type: 'set', date: '2026-11-27', exerciseId: 'bench', name: 'Barbell Bench Press', setNumber: 2, at: 2 },
  ], ctx)
  check('a set ticked on the watch waits for the Exercise tab, once', r5.sets === 3 && waitingWatchSets().length === 2, waitingWatchSets())
  queueWatchSet({ id: 's2', date: '2026-11-27', exerciseId: 'bench', name: 'Barbell Bench Press', setNumber: 2, at: 3 })
  const sameId = waitingWatchSets().length
  queueWatchSet({ id: 'other-id', date: '2026-11-27', exerciseId: 'bench', name: 'Barbell Bench Press', setNumber: 2, at: 3 })
  check('...a set is one set by its own id, and only by that: two with the same number are both kept (23 Dec 2026)', sameId === 2 && waitingWatchSets().length === 3)
  dropWatchSetsForTest(['other-id'])
  const r6 = await applyWatchEvents([{ id: 'x', type: 'set', name: 'Bench', setNumber: 1, date: '2026-11-27', weightKg: 140 }], ctx)
  check('a weight under any other name is never read (only the watch\'s "kg")', waitingWatchSets().every(w => w.kg !== 140 && w.reps !== 140 && !('weightKg' in w)) && r6.sets === 1)
  // HIS "ADJUST REPS AND WEIGHT": what he did on the watch rides with the set; a number no set has is dropped.
  await applyWatchEvents([
    { id: 'a1', type: 'set', date: '2026-11-27', exerciseId: 'row', name: 'Cable Row', setNumber: 1, reps: 8, kg: 57.5, at: 4 },
    { id: 'a2', type: 'set', date: '2026-11-27', exerciseId: 'row', name: 'Cable Row', setNumber: 2, reps: 9000, kg: -5, at: 5 },
  ], ctx)
  const a1 = waitingWatchSets().find(x => x.id === 'a1'), a2 = waitingWatchSets().find(x => x.id === 'a2')
  check('his reps and weight ride with the set', a1?.reps === 8 && a1?.kg === 57.5, a1)
  check('...a count or weight no set has is dropped, never saved', a2 != null && a2.reps === undefined && a2.kg === undefined, a2)
  // A BUILD-UP ROW FROM THE WATCH (1 Dec 2026): kept as a warm-up, beside (never instead of) working set 1.
  await applyWatchEvents([
    { type: 'set', warmup: true, date: '2026-11-27', exerciseId: 'tbdl', name: 'Trap Bar Deadlift', setNumber: 1, at: 5.1 },
    { type: 'set', date: '2026-11-27', exerciseId: 'tbdl', name: 'Trap Bar Deadlift', setNumber: 1, at: 5.2 },
  ], ctx)
  const w1 = waitingWatchSets().filter(x => x.exerciseId === 'tbdl')
  check('a warm-up from the watch is kept marked as a warm-up, and working set 1 beside it is a different set',
    w1.length === 2 && w1.filter(x => x.warmup).length === 1 && w1.find(x => x.warmup)?.setNumber === 1 && w1[0].id !== w1[1].id, w1)
  const { watchSetLabel } = await import('../src/lib/watch-ticks')
  check('...its tick is "Warm-up 1", the working one "Set 1" (the phone\'s own spoken names)', watchSetLabel({ setNumber: 1, warmup: true }) === 'Warm-up 1' && watchSetLabel({ setNumber: 1 }) === 'Set 1')
  dropWatchSetsForTest(w1.map(x => x.id))
  // UNDO: a set still waiting simply comes off; one the list already saved waits here to be deleted from it.
  await applyWatchEvents([{ id: 'u1', type: 'set-undo', date: '2026-11-27', exerciseId: 'row', name: 'Cable Row', setNumber: 1, at: 6 }], ctx)
  // Kept behind the set, not taken off here: only the Exercise tab knows whether it already pressed that set's tick
  // (a set saved a moment ago is still in this queue until the save is confirmed; verify:watch-sets 5 drives both).
  const qa = waitingWatchSets()
  check('an undo is kept BEHIND the set it undoes, for the Exercise tab to settle', qa.findIndex(x => x.id === 'a1') >= 0 && qa.findIndex(x => x.id === 'a1') < qa.findIndex(x => x.id === 'u1'), qa.map(x => x.id))
  await applyWatchEvents([{ id: 'u2', type: 'set-undo', date: '2026-11-27', exerciseId: 'fly', name: 'Cable Fly', setNumber: 3, at: 7 }], ctx)
  check('an undo of a set already on the list waits, to delete it there', waitingWatchSets().some(x => x.id === 'u2' && x.undo), waitingWatchSets())
  queueWatchSet({ id: 'again', date: '2026-11-27', exerciseId: 'fly', name: 'Cable Fly', setNumber: 3, reps: 12, at: 8 })
  const q = waitingWatchSets()
  check('...and the same set logged again waits BEHIND the undo, both kept', q.findIndex(x => x.id === 'u2') >= 0 && q.findIndex(x => x.id === 'u2') < q.findIndex(x => x.id === 'again'), q.map(x => x.id))
  const r7 = await applyWatchEvents([null, 'junk', { type: 'hr', samples: 'no' }, { id: 'h9', type: 'hr', samples: [[Date.now(), 99]] }], ctx)
  check('a bad event never stops the rest', r7.readings === 1)

  console.log('\n3. The two sides agree')
  const W = 'android/wear/src/main/java/uk/co/personaltrainerapp/wear/'
  const P = 'android/app/src/main/java/uk/co/personaltrainerapp/'
  const proto = read(`${W}Protocol.java`)
  const today = /TODAY_PATH = "([^"]+)"/.exec(proto)?.[1], event = /EVENT_PATH = "([^"]+)"/.exec(proto)?.[1]
  const plugin = read(`${P}WatchBridgePlugin.java`), account = /ACCOUNT_PATH = "([^"]+)"/.exec(proto)?.[1]
  check('the watch reads today, and who is signed in, at the paths the phone writes', !!today && !!account && plugin.includes(`publish(call, "${today}")`) && plugin.includes(`publish(call, "${account}")`) && plugin.includes('PutDataMapRequest.create(path)'), { today, account })
  check('the phone listens at the path the watch sends on', !!event && read(`${P}PhoneWatchListenerService.java`).includes(`"${event}".equals(event.getPath())`), event)
  const froms = (/FROM = \{([^}]+)\}/.exec(read(`${W}Zones.java`))?.[1] ?? '').split(',').map(Number)
  check('the watch\'s zones are the phone\'s five (tenths of the maximum)', JSON.stringify(froms) === JSON.stringify(ZONES.map(z => z.from)), { watch: froms, phone: ZONES.map(z => z.from) })
  const todayStore = strip(read(`${W}TodayStore.java`))
  const keys = ['date', 'title', 'estimatedMax', 'exercises', 'id', 'name', 'sets', 'reps', 'load', 'restSeconds', 'done']
  check('every key the phone sends is one the watch reads', keys.every(k => todayStore.includes(`"${k}"`)), keys.filter(k => !todayStore.includes(`"${k}"`)))
  const service = strip(read(`${W}WorkoutService.java`))
  check('the watch drops heart rates the phone would (30 to 230)', /bpm < 30 \|\| bpm > 230/.test(service))
  // REVERSED 27 Nov 2026 by his "Adjust reps and weight": the set carries his reps, and his weight under "kg" only.
  const mainSrc = strip(read(`${W}SetLog.java`))
  // ONLY WHERE HE CHANGED THEM: unchanged, the phone saves its own number, the right one even for a session that came
  // days ago with the week ahead.
  check('a watch set carries his reps and weight only where he changed them, or where this set went back to the plan after a changed one', /boolean sendReps = x\.planOnly \|\| reps != TodayStore\.plannedReps\(x\);/.test(mainSrc) && /boolean sendKg = LiftFlow\.sendsKg\(x\.kg >= 0, x\.byFeel, x\.planOnly, kg, TodayStore\.plannedKg\(x\)\);/.test(mainSrc) && /if \(sendReps\) e\.put\("reps", reps\);\s*if \(sendKg\) e\.put\("kg", kg\);/.test(mainSrc) && !/put\("weight/.test(mainSrc))
  check('...read before the set is recorded, which moves what "the plan" means', mainSrc.indexOf('boolean sendReps') > 0 && mainSrc.indexOf('boolean sendReps') < mainSrc.indexOf('TodayStore.recordSet(c'))
  check('steps and distance only on foot (walk, run, or a planned session the phone calls on foot), as the phone records them', /onFoot = "cardio"\.equals\(kind\) && isOnFoot\(activity, onFootPlanned\);/.test(service)
    && /if \(plannedOnFoot\) return true;/.test(service) && /a\.matches\("\.\*\\\\b\(walk\|run\|jog\|hik\)\.\*"\)/.test(service))
  const main = strip(read(`${W}MainActivity.java`))
  // HIS FLOW, 27 Nov 2026 ("One tap, with options"): the words and the order come from LiftFlow, which
  // test:watch-flow RUNS; these hold that the screens draw what it decides rather than words of their own.
  const fnBody = (name: string) => new RegExp(`private [\\w.<>\\[\\]]+ ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}`).exec(main)?.[0] ?? ''
  const logScreen = fnBody('showLog')
  check('Log set draws LiftFlow\'s set line, the weight and reps side by side as numbers to tap, the set before, and the name', /LiftFlow\.setOf\(setNumber, x\.sets\)/.test(logScreen)
    && /Line\[\] n = pair\(LiftFlow\.kgShown\(kg, x\.byFeel\), String\.valueOf\(reps\)/.test(logScreen) && /n\[0\]\.setOnClickListener\(v -> showEdit\(x, true\)\)/.test(logScreen) && /n\[1\]\.setOnClickListener\(v -> showEdit\(x, false\)\)/.test(logScreen)
    && /big\.setOnClickListener\(v -> showEdit\(x, false\)\)/.test(logScreen) && /LiftFlow\.previousLine\(/.test(logScreen) && /head\(x\.name, v -> showList\(\),/.test(logScreen) && /underLines\(LiftFlow\.setOf\(setNumber, x\.sets\), SetBars\.of\(setStates\(x\)\), below,/.test(logScreen))
  check('a new lift is announced by name while he rests, with its weight and reps, and has no screen of its own in between (his "Build A", 31 Dec 2026)',
    !/Screen\.NEXT|showNext/.test(main) && /boolean newLift = x != null && \(was == null \|\| !x\.id\.equals\(was\.id\)\);/.test(fnBody('showRest')) && /if \(newLift\) \{\s*say\([^;]*\);\s*name\(x\.name,/.test(fnBody('showRest')) && /showLog\(\);\s*\}$/.test(fnBody('showLift'))
    && /if \(setNumber == 1\) below = LiftFlow\.exerciseOf\(s\.exercises, x\);/.test(logScreen))
  check('Log set is ONE tap: it ticks the set and starts the rest', /edge\(hold \? LiftFlow\.holdStart\(reps, x\.perSide\) : "Log set", true, v -> \{ if \(hold\) showHold\(x, reps\); else setDone\(s, x, kg, reps\); \}\)/.test(main) && /startRest\(x\.restSeconds \* 1000L, x\.restSeconds \* 1000L, after\);\s*showRest\(\);/.test(main))
    check('a number is logged from the screen it was changed on (his "Build A"): the numbers on the glass, never for a set the phone saved meanwhile or a lift it no longer has',
      /edge\(hold \? LiftFlow\.holdStart\(editReps, x\.perSide\) : "Log set", true, v -> logEdited\(\)\)/.test(fnBody('showEdit')) && /if \(x == null \|\| !LiftFlow\.stillOnDay\(editing, s\.exercises\)\) \{ toast\([^)]*\); showLift\(\); return; \}\s*if \(editMoved\(x\)\) return;/.test(fnBody('logEdited'))
      && /setDone\(s, x, editKg, editReps\)/.test(fnBody('logEdited')) && /if \(TodayStore\.done\(this, x\) \+ 1 == editingSet\) return false;/.test(fnBody('editMoved')))
  const rest = fnBody('showRest')
  // HIS 1 DEC REPORT: "the watch doesn't show what the next exercise [is] during a rest". The rest names the lift, which
  // set, its weight and reps, from the SAME readers the next set's screen opens on (the phone's next set).
  check('the rest shows the next lift, which set, and its weight and reps, read as the set screen reads them',
    /LiftFlow\.upNextLoad\(x, state, workKg\(x\), TodayStore\.reps\(this, x\)\)/.test(rest) && /LiftFlow\.nextUp\(x, state, newLift\)/.test(rest) && /if \(x == null\) say\([^;]*LiftFlow\.LAST_REST_LINE/.test(rest)
    && /private double workKg\(TodayStore\.Exercise x\) \{ return x\.kg >= 0 \? TodayStore\.kg\(this, x\) : -1; \}/.test(main)
    && /int reps = TodayStore\.reps\(this, x\);\s*double kg = x\.kg >= 0 \? TodayStore\.kg\(this, x\) : 0;/.test(fnBody('showLog')))
  check('...the screen-off notification says the same (lift, set, weight and reps)', /LiftFlow\.upNextLine\(next, state, workKg\(next\), TodayStore\.reps\(this, next\)\)/.test(fnBody('startRest')))
  check('...and a rest is redrawn when the phone sends its next set (the nudged weight, the copied reps)', /else if \(a\.screen == Screen\.REST && a\.resting\(\)\) a\.showRest\(\);/.test(main))
  check('the rest ends on the next set: Skip rest (Start lift before a new one), or after the last set Finish workout', /if \(x == null\) edge\("Finish workout", true, v -> skipRest\(\)\);\s*else edge\(newLift \? "Start lift" : "Skip rest", false, v -> skipRest\(\)\);/.test(rest) && /private void skipRest\(\) \{\s*if \(resting\(\)\) sendRest\(0, WorkoutService\.LIVE\.restTotalMs\);\s*endRest\(\);/.test(main) && /private void endRest\(\) \{\s*WorkoutService\.rest\(this, 0, 0, null, null\);\s*showLift\(\);/.test(main))
  check('at 0:00 the screen goes on by itself (no "Start set" tap)', /screen == Screen\.REST && resting\(\) && WorkoutService\.LIVE\.restEndsAt <= SystemClock\.elapsedRealtime\(\) && !inAmbient\) \{\s*endRest\(\);/.test(main) && !/"Start set"/.test(main))

  check('one main button on each screen, the curved one at the foot of the glass, and the way out of a wait is never mint (Skip rest, Pause, Done)',
    /if \(edge != null\) glass\.removeView\(edge\);/.test(fnBody('edge')) && ['showHome', 'showLog', 'showWarmup', 'showEdit', 'showRest', 'showSummary', 'showPaused', 'showCardioStart', 'showCardioDone', 'showCardio', 'showCircuit', 'showInProgress', 'showSent'].every(f => /\bedge\(/.test(fnBody(f)))
    && /edge\("Pause", false,/.test(main) && /edge\(kept \? "Back" : "Done", false,/.test(main) && !/WatchStyle\.mintPill|\bmint\(/.test(main))

  check('every button is drawn at least 64 units tall (what it ANSWERS to, 48 dp, is measured on the real screens in test:watch-real)', (ms => ms.length >= 4 && ms.every(m => Number(m[1]) >= 64))([...main.matchAll(/\bbutton\([^;]*?, -?[\w\[\] /]+, [\w\[\]]+, [\w\[\]]+, (\d+), \d+, [ev] ?-?>? ?/g)]) && /new LinearLayout\.LayoutParams\(u\(width\), u\(64\)\)/.test(main) && /round\(x, \d+, [89]\d, /.test(main.slice(main.indexOf('private View stepButton('))) && /, 266, 88, 88, /.test(fnBody('key')))
  // THE GYM-FLOOR REVIEW, 27 Nov 2026: what a lifter needs with chalky hands and a sleeping screen.
  check('the bezel turns the number being changed, one haptic tick a step', /SOURCE_ROTARY_ENCODER[\s\S]{0,300}if \(screen == Screen\.EDIT\) \{ stepEdit\(dir, true\); content\.performHapticFeedback\(HapticFeedbackConstants\.CLOCK_TICK\);/.test(main))
  check('...and a held − or + repeats', /main\.postDelayed\(repeat, REPEAT_AFTER_MS\);/.test(fnBody('stepButton')) && /main\.postDelayed\(this, REPEAT_EVERY_MS\);/.test(fnBody('stepButton')) && /main\.removeCallbacks\(repeat\);/.test(fnBody('stepButton')))
  check('the − / + step through LiftFlow, by the implement\'s notch and the count\'s step', /LiftFlow\.stepKg\(TodayStore\.kg\(this, editing\), dir, fine \? LiftFlow\.FINE_KG : editing\.step\)/.test(main) && /private void stepEdit\(int dir\) \{ stepEdit\(dir, false\); \}/.test(main) && /LiftFlow\.stepReps\(TodayStore\.reps\(this, editing\), dir, editing\.reps\)/.test(main))
  check('the rest moves ±15s', /key\(LEFT, "−15", "−15s", v -> nudgeRest\(-1\)\)/.test(main) && /key\(RIGHT, "\+15", "\+15s", v -> nudgeRest\(1\)\)/.test(main) && /LiftFlow\.nudgeRestMs\(left, dir\)/.test(main))
  const undoSrc = /private void undoLast\([\s\S]*?\n    \}/.exec(main)?.[0] ?? ''
  check('Undo takes the set off the watch AND tells the phone ("set-undo")', /SetLog\.undo\(this, s, x\);/.test(undoSrc) && /TodayStore\.unrecordSet\(c, x\);[\s\S]{0,200}of\("set-undo", s, x, number\)[\s\S]{0,200}PhoneLink\.sendSet\(c, e\)/.test(mainSrc), undoSrc.slice(0, 200))
  check('the exercise name (and the clock of a rest) opens every exercise, and a tap makes one next', /for \(TodayStore\.Exercise e : s\.exercises\)/.test(fnBody('showList')) && /TodayStore\.choose\(this, e\);[^}]*showLift\(\);/.test(fnBody('showList')) && /restClock\.setOnClickListener\(v -> showList\(\)\)/.test(rest))
  check('"Next exercise" and Undo are in that list, while there is somewhere to go', /if \(x != null && exerciseAfter\(s, x\) != null\) listButton\("Next exercise", v -> moveOn\(x\)\)/.test(fnBody('showList')) && /listButton\("Undo set " \+ TodayStore\.done\(this, last\), v -> undoLast\(s, last\)\)/.test(fnBody('showList')))
  const moveOn = /private void moveOn\([\s\S]*?\n    \}/.exec(main)?.[0] ?? ''
  check('moving on is kept on the watch only: nothing is sent, so the phone keeps those sets open', /TodayStore\.skip\(this, x\)/.test(moveOn) && !/PhoneLink/.test(moveOn), moveOn)
  check('the watch decides "what next" through LiftFlow, with its own counts', /LiftFlow\.next\(s\.exercises, state\)/.test(main) && /TodayStore\.skipped\(MainActivity\.this, x\)/.test(main) && /prefs\(c\)\.getBoolean\(skipKey\(x\), false\)/.test(todayStore) && /"skip:" \+ day\(\)/.test(todayStore))
  check('...and a move-on is saved, so it holds when the watch screen is reopened', /static void skip\(Context c, Exercise x\) \{ prefs\(c\)\.edit\(\)\.putBoolean\(skipKey\(x\), true\)\.apply\(\); \}/.test(todayStore))
  // THE REST BUZZES WITH THE SCREEN OFF: the workout service holds it, keeps the CPU awake for it, and buzzes 10s
  // before (LiftFlow.warnBeforeMs) and at the end; the screen only shows it.
  check('the rest buzzes from the workout service, early and at the end, with the CPU kept awake', /restLock\.acquire\(left \+ 15_000L\)/.test(service) && /main\.postDelayed\(warnBuzz, left - warn\)/.test(service) && /main\.postDelayed\(endBuzz, left\)/.test(service) && /LiftFlow\.warnBeforeMs\(LIVE\.restTotalMs\)/.test(service))
  // NARROWED 1 Dec 2026 (the phone's timer on the watch): no workout service runs for a timer started on the phone, so
  // its buzzes come from the screen, through vibrateTimer only, and only from the phone-timer schedule. A rest or a
  // planned session still buzzes from the service alone.
  check('...and the screen never buzzes itself (no second buzz): the phone\'s timer buzzes from TimerService (W-C 3), the rest and planned sessions from WorkoutService',
    !/vibrate/.test(main) && /h\.postDelayed\(\(\) -> \{ if \(forKey\.equals\(PhoneTimer\.key\(TodayStore\.readTimer\(this\)\)\)\) vibrate\(pattern\); refresh\(\); \}, in\);/.test(strip(read(`${W}TimerService.java`))))
  // A PLANNED CARDIO SESSION RUNS IN THE SERVICE: every buzz of IntervalFlow scheduled with the CPU held, under the plan's name.
  check('a planned session\'s buzzes are IntervalFlow\'s, scheduled in the service with the CPU kept awake', /IntervalFlow\.buzzes\(l\.pRounds, l\.pWork, l\.pRest, l\.pMinutes\)/.test(service) && /restLock\.acquire\(total \+ 60_000L\)/.test(service) && /main\.postDelayed\(r, in\)/.test(service))
  check('...it starts from the cardio screen under the plan\'s own activity name (so the phone marks the day done)', /if \(planned\) startPlannedCardio\(k\); else startCardio\(free\[0\]\);/.test(main) && /WorkoutService\.startPlanned\(this, k, inside\(\) \|\| treadmill\(k\)\)/.test(main) && /putExtra\(EXTRA_ACTIVITY, k\.activity\)/.test(service))
  check('...and its screen reads IntervalFlow: WORK / REST, the round, this round\'s time left', /IntervalFlow\.kicker\(ph, l\.effort\)/.test(main) && /IntervalFlow\.line\(ph, l\.pMinutes\)/.test(main) && /duration\([^;]*ph\.leftMs \+ 999\)/.test(main))
  // THE REVIEW OF 27 NOV 2026, before his first gym test (an independent read of the watch code, findings fixed):
  const manifest = read('android/wear/src/main/AndroidManifest.xml')
  const styles = read('android/wear/src/main/res/values/styles.xml')
  check('swipe-to-close is off (a swipe mid-workout closed the app)', /android:theme="@style\/WatchTheme"/.test(manifest) && /<item name="android:windowSwipeToDismiss">false<\/item>/.test(styles))
  // 29 Nov 2026 (his watch report): through the Back dispatcher, since Android 16 never calls onBackPressed; the targets
  // are LiftFlow.backTarget's, played through in test:watch-flow §11.
  const back = main.slice(main.indexOf('private void stepBack()'), main.indexOf('private boolean hasLifting()'))
  check('Back steps back a screen: a number to the set, never out of an ended cardio session', /getOnBackPressedDispatcher\(\)\.addCallback\(this, back\)/.test(main) && /case "LOG": showLog\(\); return;/.test(back) && /case "LIFT": showLift\(\); return;/.test(back) && /case "stay": toast\([^;]*\); return;/.test(back), back.slice(0, 400))
  check('Health Services is declared, so Android does not hide it', /<package android:name="com\.google\.android\.wearable\.healthservices" \/>/.test(manifest))
  check('a buzz is an alarm, so Do Not Disturb does not swallow it', /VibrationAttributes\.USAGE_ALARM/.test(service))
  check('a workout type the watch does not list falls back to a general workout (no crash)', /ExerciseType use = caps\.getSupportedExerciseTypes\(\)\.contains\(own\) \? own : ExerciseType\.WORKOUT;/.test(service) && /getExerciseTypeCapabilities\(use\)/.test(service))
  check('a start that fails ends any earlier exercise and tries once more', /exercise\.endExerciseAsync\(\), new FutureCallback<Void>\(\)[\s\S]{0,200}exercise\.startExerciseAsync\(config\)/.test(service))
  check('the last set of a session can be undone from the summary (its heading opens the list)', /kicker\.setOnClickListener\(v -> showList\(\)\)/.test(main.slice(main.indexOf('private void showSummary('), main.indexOf('private void endLift('))))
  check('a rest asked of a service with no workout stops it', /if \(LIVE\.running\) scheduleRest\([^)]*\)[^;]*;\s*else stopSelf\(\);/.test(service))
  check('a denied heart-rate permission says where to switch it on', /if \(!hasHeartPermission\(\)\) \{ askForHeart\(\); return; \}/.test(main) && /Switch it on in the watch's Settings/.test(main))
  check('...and ending a workout cancels every buzz still to come', /for \(Runnable r : programBuzzes\) main\.removeCallbacks\(r\);/.test(service))
  check('a cardio session ends on a 1.5 s hold, not a tap, and letting go early cancels', /main\.postDelayed\(end, LiftFlow\.HOLD_TO_END_MS\);/.test(main) && /ACTION_UP \|\| a == MotionEvent\.ACTION_CANCEL\) \{[\s\S]{0,160}main\.removeCallbacks\(end\);/.test(main) && /HOLD_TO_END_MS = 1500;/.test(read(`${W}LiftFlow.java`)))
  // FOUND ON THE EMULATOR, 28 Nov 2026: a screen that marked the workout running before the service started made the
  // service refuse to start, and Android killed the app.
  check('no screen marks a workout running: only the service does (else it refuses to start and the app is killed)', !/LIVE\.running = true|l\.running = true/.test(main) && /l\.running = true; l\.kind = kind;/.test(service))
  // ALSO FOUND THERE: a pause still open at End was counted in the time shown.
  check('a pause still open at End is taken off the time at once', /static void endAt\(Context c, long wallMs\) \{[\s\S]{0,400}LIVE\.pausedMs \+= Math\.max\(0, LIVE\.endedAt - LIVE\.pausedAt\);/.test(service))
  // Since 29 Nov 2026 (the lead's review, S4) the real End goes with the time moving and the pauses; the phone logs the
  // time moving (test:watch-pauses runs the phone's half).
  check('the paused time is never logged as moving time', /long end = l\.endedAt > 0 \? l\.endedAt : System\.currentTimeMillis\(\);\s*e\.put\("endedAt", end\);\s*e\.put\("movingMs", Math\.max\(0, end - l\.startedAt - l\.pausedMs\)\);/.test(main) && /e\.put\("pauses", pauses\)/.test(main))
  console.log('\n4. The watch app\'s settings')
  const settings = read('android/settings.gradle')
  check('the watch is its own module in the phone\'s project', /include ':wear'/.test(settings))
  const wearGradle = read('android/wear/build.gradle')
  check('same app id as the phone, or they cannot talk', /applicationId "uk\.co\.personaltrainerapp"/.test(wearGradle) && /applicationId "uk\.co\.personaltrainerapp"/.test(read('android/app/build.gradle')))
  check('signed with the phone\'s key file', /keystore\.properties/.test(wearGradle))
  check('a version code of its own range', Number(/versionCode (\d+)/.exec(wearGradle)?.[1]) >= 1000)
  const wm = strip(read('android/wear/src/main/AndroidManifest.xml'))
  check('a watch app that needs its phone', /android\.hardware\.type\.watch/.test(wm) && /wearable\.standalone" android:value="false"/.test(wm))
  check('heart rate under BODY_SENSORS to Wear OS 5 and the health permission after', /BODY_SENSORS" android:maxSdkVersion="35"/.test(wm) && /health\.READ_HEART_RATE/.test(wm))
  check('the workout runs as a health foreground service', /foregroundServiceType="health(\|location)?"/.test(wm) && /FOREGROUND_SERVICE_HEALTH/.test(wm))
  check('the watch reads only heart rate among health permissions', (wm.match(/android\.permission\.health\.[A-Z_]+/g) ?? []).every(p => p === 'android.permission.health.READ_HEART_RATE'))
  const pm = strip(read('android/app/src/main/AndroidManifest.xml'))
  const kept = (pm.match(/<uses-permission android:name="android\.permission\.health\.([A-Z_]+)"\s*\/>/g) ?? []).map(l => /health\.([A-Z_]+)/.exec(l)![1]).sort()
  const SEVEN = ['READ_ACTIVE_CALORIES_BURNED', 'READ_DISTANCE', 'READ_EXERCISE', 'READ_HEART_RATE', 'READ_RESTING_HEART_RATE', 'READ_SLEEP', 'READ_STEPS']
  check('the phone keeps exactly its seven health reads: none added for the watch', JSON.stringify(kept) === JSON.stringify(SEVEN), kept)
  check('the phone listens for the watch\'s messages only on its own paths', /MESSAGE_RECEIVED/.test(pm) && /android:pathPrefix="\/pt\/"/.test(pm))
  check('the phone app registers the watch plugin', /registerPlugin\(WatchBridgePlugin\.class\)/.test(read(`${P}MainActivity.java`)))
  check('permissions are asked when he starts a workout, not on install alone', /if \(!hasHeartPermission\(\)\) \{ askForHeart\(\); return; \}/.test(main))
  const bridge = strip(read('src/lib/watch-bridge.ts'))
  check('the plugin is loaded inside the Android phone app only, by a dynamic import', /await import\('@capacitor\/core'\)/.test(bridge) && /getPlatform\(\) !== 'android'/.test(bridge) && !/^import .*@capacitor/m.test(bridge))
  check('the phone shows the watch\'s live number as the watch\'s', /liveHeartSource\(\) === 'watch' \? 'Heart rate live from your watch\.'/.test(read('src/components/RecordActivityCard.tsx')))
  check('every reader of the strap\'s readings reads the watch\'s too', ['src/lib/health-heart.ts', 'src/lib/activity-recording.ts', 'src/lib/watch-workouts.ts'].every(f => /hasOwnReadings\(\)/.test(read(f)) && !/strap\.pairedStrap\(\)/.test(strip(read(f)))))

  console.log('\n5. The look is the app\'s (his "the watch needs to look more high end", 27 Nov 2026)')
  const css = read('src/index.css')
  const nightshift = css.slice(css.indexOf('[data-theme="nightshift"]'), css.indexOf('}', css.indexOf('[data-theme="nightshift"]')))
  const token = (name: string, src = nightshift) => new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`).exec(src)?.[1]?.toUpperCase()
  const style = read(`${W}WatchStyle.java`)
  const javaColor = (name: string) => new RegExp(`${name} = Color\\.parseColor\\("(#[0-9A-Fa-f]{6})"\\)`).exec(style)?.[1]?.toUpperCase()
  const pairs: [string, string | undefined][] = [
    ['BG', token('background')], ['FG', token('foreground')], ['MUTED', token('muted-foreground')], ['BORDER', token('border')],
    ['MINT', token('theme-primary')], ['ON_MINT', token('primary-foreground')],
    ['NUM', token('num-hero')], ['VIOLET', '#9C8DFF'], ['CARD', '#241E4E'],
  ]
  const off = pairs.filter(([j, t]) => !t || javaColor(j) !== t).map(([j, t]) => `${j}: watch ${javaColor(j)} app ${t}`)
  check('the watch colours are the app\'s default theme, and his design\'s tokens', off.length === 0, off)
  const fonts = ['space_grotesk_medium', 'space_grotesk_semibold', 'space_grotesk_bold', 'jetbrains_mono_bold']
  const { existsSync, statSync } = await import('fs')
  check('Space Grotesk for every word and number, bundled, and no monospace', ['space_grotesk_medium', 'space_grotesk_semibold', 'space_grotesk_bold'].every(f => existsSync(`android/wear/src/main/res/font/${f}.ttf`) && statSync(`android/wear/src/main/res/font/${f}.ttf`).size > 20_000 && style.includes(`R.font.${f}`)) && !/mono/i.test(strip(style)) && !/mono|MONOSPACE/i.test(main))

  const faceSrc = strip(read(`${W}FaceView.java`))
  check('what runs out or fills up is one thick bar the screen places, and the dial is gone: the rest draining in violet, a planned cardio filling; the sets have bars of their own', /face\.progress\(l\.restTotalMs > 0 \? left \/ \(float\) l\.restTotalMs : 0f, WatchStyle\.VIOLET\);/.test(main) && /face\.track\(/.test(fnBody('showRest')) && /face\.track\(/.test(fnBody('showCardio')) && /SetBars\.of\(setStates\(x\)\)/.test(fnBody('showLog')) && /drawTrack\(canvas\);/.test(faceSrc) && !/TICKS|segments\(|void dial/.test(faceSrc) && !/\.caps\(\)|(?<!substring\(0, 1\))\.toUpperCase/.test(main))

  check('a stale heart rate is hidden, never shown as its last number', /boolean fresh = l\.running && l\.bpm > 0 && System\.currentTimeMillis\(\) - l\.bpmAt <= WorkoutService\.HR_HOLD_MS;\s*face\.heart\(heartScreen\(\) && fresh/.test(main))
  // His ruling 29 Nov 2026 ("go with Base · Tempo · Threshold · Peak", zone 1 Recovery; no "Fat Burn"): the
  // badge draws the one word from LiftFlow's zoneLine, never a "Zone N ·" prefix that wraps the curved pill.
  check('cardio names the zone in one word (his 29 Nov names, no "fat burn") from zoneLine; WHILE LIFTING the heart rate is a number in one colour, never a zone (his "Build A")', !/fat burn/i.test(strip(read(`${W}LiftFlow.java`))) && /LiftFlow\.zoneLine\(/.test(faceSrc) && /case 2: return "Base";/.test(strip(read(`${W}LiftFlow.java`))) && !/"Zone " \+ zone \+ " · "/.test(strip(read(`${W}LiftFlow.java`)))
    && /if \(next == Screen\.LOG \|\| next == Screen\.REST\) face\.heartAt\([^;]*, false, WatchStyle\.HEART\);/.test(main) && /face\.heartAt\([^;]*, true, 0\);/.test(fnBody('showCardio')) && [...main.matchAll(/face\.heartAt\(([^;]*)\);/g)].every(h => /, true, 0$|, true, clockOnly \? 0 : ink$|, false, WatchStyle\.HEART$/.test(h[1])) && (main.match(/face\.heartAt\(/g) ?? []).length === 6)
  const svcHr = strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/WorkoutService.java'))
  const holdMs = Number(/HR_HOLD_MS = ([\d_]+)L?;/.exec(svcHr)?.[1]?.replace(/_/g, ''))
  check('the watch holds a reading through a sensor skip exactly as long as the phone does', holdMs === strap.WATCH_STALE_MS, { holdMs })
  // RE-ANCHORED 27 Nov 2026 (his "draining my watch battery fast"): cardio only.
  check('with the screen off a CARDIO workout is asked for heart rate every five seconds, where the watch says it can (his walk, 27 Nov 2026)',
    /if \("cardio"\.equals\(kind\) && caps\.getSupportedBatchingModeOverrides\(\)\.contains\(BatchingMode\.HEART_RATE_5_SECONDS\)\) \{\s*builder\.setBatchingModeOverrides\(java\.util\.Collections\.singleton\(BatchingMode\.HEART_RATE_5_SECONDS\)\);/.test(svcHr) && /ExerciseConfig config = builder\.build\(\);/.test(svcHr))
  // THE BATTERY (27 Nov 2026, his "the app is draining my watch battery fast").
  const msOf = (name: string) => Number((new RegExp(`${name} = ([\\d_]+);`).exec(svcHr)?.[1] ?? '').replace(/_/g, ''))
  check('readings go to the phone every second while the watch app is on screen (the phone keeps up with the wrist)', msOf('BATCH_VISIBLE_MS') <= 1000 && /appVisible \? BATCH_VISIBLE_MS : BATCH_HIDDEN_MS/.test(svcHr))
  check('...and every 10 seconds with it away, inside the phone\'s 15 second hold', msOf('BATCH_HIDDEN_MS') >= 5000 && msOf('BATCH_HIDDEN_MS') < strap.WATCH_STALE_MS)
  const mainB = strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/MainActivity.java'))
  // HIS "the watch screen isn't showing steps" (29 Nov 2026): the redesign had dropped the count on foot.
  check('steps show while walking or running, paused, and on the done screen', /steps\.text\(LiftFlow\.stepsLine\(l\.steps\)\);/.test(mainB) && /distance\.text\(LiftFlow\.joined\(distanceWords\(\), LiftFlow\.stepsLine\(l\.steps\)\)\);/.test(mainB)
    && /LiftFlow\.joined\(distanceWords\(\), LiftFlow\.stepsLine\(WorkoutService\.LIVE\.steps\)\)/.test(fnBody('showPaused')) && /LiftFlow\.joined\(distanceWords\(\), LiftFlow\.stepsLine\(l\.steps\)\)/.test(fnBody('showCardioDone')))
  check('the watch app says when it is on screen', /super\.onResume\(\);\s*WorkoutService\.appVisible = true;/.test(mainB) && /super\.onPause\(\);\s*WorkoutService\.appVisible = false;/.test(mainB))
  // REPLACED 4 Dec 2026 by his report "The watch screen goes off too quickly ... keep it awake": the screen is kept on
  // only while used (section 15), and a workout still dims to ambient when the wrist drops or that time is up.
  check('a workout dims to ambient, showing the time and when the rest ends; the screen is kept on only through keepOn (15a)', /private void keepOn\(long ms\) \{[\s\S]{0,300}addFlags\(WindowManager\.LayoutParams\.FLAG_KEEP_SCREEN_ON\)/.test(mainB) && /boolean want = WorkoutService\.LIVE\.running \|\| \(screen == Screen\.TIMER && PhoneTimer\.live\(TodayStore\.readTimer\(this\)\)\);/.test(mainB) && /getLifecycle\(\)\.addObserver\(ambient\)/.test(mainB) && /"Rest ends "/.test(mainB))
  check('a weights workout with no set or rest for 90 minutes ends itself', msOf('LIFT_IDLE_END_MS') === 0 ? /LIFT_IDLE_END_MS = 90 \* 60 \* 1000;/.test(svcHr) && /long idle = SystemClock\.elapsedRealtime\(\) - l\.lastActionAt;\s*if \(!l\.running \|\| !"lift"\.equals\(l\.kind\) \|\| idle <= LIFT_IDLE_END_MS\) return;[\s\S]{0,200}l\.endedAt = Math\.max\(l\.startedAt, System\.currentTimeMillis\(\) - idle\);/.test(svcHr) && ['MainActivity', 'TodayListenerService', 'TodayTile'].every(f => /WorkoutService\.endIdle\((this|c)\)/.test(strip(read(`${W}${f}.java`)))) && /static void rest\([^)]*\) \{\s*LIVE\.lastActionAt = SystemClock\.elapsedRealtime\(\);/.test(svcHr) : false)
  const listenerSrc = strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/TodayListenerService.java'))
  check('a session finished on the phone ends the watch\'s weights workout', /boolean over = TodayStore\.finishedToday\(json\);[\s\S]{0,300}if \(over && WorkoutService\.LIVE\.heedFinish && WorkoutService\.LIVE\.running && "lift"\.equals\(WorkoutService\.LIVE\.kind\)\) \{ WorkoutService\.LIVE\.endTold = true; WorkoutService\.end\(this\); \}/.test(listenerSrc)
    && JSON.parse(watchTodayPayload({ date: '2026-11-27', title: 't', estimatedMax: null, rows: [{ id: 'a', name: 'A', sets: 1, reps: '5', suggestedLoad: '', restSeconds: 60, done: 1 }] as never, finished: true }) ?? '{}').finished === true
    && /finished=\{status === 'finished'\}/.test(read('src/components/exercise/TodayPanel.tsx')))

  // THE ROUTE OF A WALK, JOG OR RUN (his request 28 Nov 2026, "map out your journey"; his ruling "Save the route").
  {
    const rt = await import('../src/lib/workout-routes')
    const rStart = Date.parse('2026-11-28T08:00:00')
    const pts = (from: number, n: number) => Array.from({ length: n }, (_, i) => [rStart + (from + i) * 10_000, 51.5 + (from + i) * 0.0004, -0.12 + (from + i) * 0.0003])
    await applyWatchEvents([
      { id: 'rt1', type: 'route', activity: 'Walk', startedAt: rStart, date: '2026-11-28', points: pts(0, 3) },
      // Sent again (a resend after a lost link) and the next half minute: each point kept once, in time order.
      { id: 'rt2', type: 'route', activity: 'Walk', startedAt: rStart, date: '2026-11-28', points: [...pts(4, 1), ...pts(3, 1), ...pts(1, 2)] },
      // Nonsense from the sensor is never kept: off the globe, the 0,0 a lost fix reports, a string.
      { id: 'rt3', type: 'route', activity: 'Walk', startedAt: rStart, date: '2026-11-28', points: [[rStart + 99_000, 91, 0], [rStart + 98_000, 0, 0], ['x', 1, 2]] },
    ], ctx)
    const got = await rt.readRoute('p1', 'Walk', new Date(rStart + 20_000).toISOString())
    check('a route from the watch is kept with its walk: each point once, in time order, nonsense dropped',
      got?.points.length === 5 && got.points.every((p, i, a) => i === 0 || p[0] > a[i - 1][0]), got?.points)
    const dbRoutes = db.workout_routes; db.workout_routes = [] // the phone's copy alone
    const anyCase = await rt.readRoute('p1', ' walk ', new Date(rStart + 90_000).toISOString())
    db.workout_routes = dbRoutes
    check('...found on the phone by the one same-workout rule: the name in any case, a start 90 s off', anyCase?.points.length === 5, anyCase)
    const row = (db.workout_routes ?? [])[0]
    check('...saved to his account, under his profile, with the whole route', db.workout_routes?.length === 1 && row?.user_id === 'p1' && (row?.points as unknown[])?.length === 5 && row?.activity === 'Walk', row)
    store.delete('fitplan_routes_v1')
    const fromDb = await rt.readRoute('p1', 'Walk', new Date(rStart).toISOString())
    check('...read back from his account when the phone has no copy', fromDb?.points.length === 5, fromDb)
    check('...never for another workout (a run, or a walk at another time)', (await rt.readRoute('p1', 'Run', new Date(rStart).toISOString())) === null
      && (await rt.readRoute('p1', 'Walk', new Date(rStart + 3_600_000).toISOString())) === null)
    const km = rt.routeKm(got?.points ?? [])
    check('the route\'s length is measured along it (5 points, about 0.2 km)', km > 0.15 && km < 0.25, km)
    const drawn = rt.mapLayout([[0, 51.5, -0.1], [1, 51.501, -0.1]], 320, 180)
    check('the drawing is north up: going north moves up the box', !!drawn && drawn.end[1] < drawn.start[1] && drawn.end[0] === drawn.start[0], drawn)
    const sq = rt.mapLayout([[0, 60, 0], [1, 60, 0.002], [2, 60.001, 0.002]], 300, 300, 0)
    // At 60 degrees north 0.002 of longitude is ~111 m and 0.001 of latitude ~111 m: equal on the map.
    check('...and a metre is the same length both ways (longitude shrinks with latitude)', !!sq && Math.abs(Math.abs(sq.end[0] - sq.start[0]) - Math.abs(sq.end[1] - sq.start[1])) / Math.abs(sq.end[1] - sq.start[1]) < 0.03, sq)
    // THE STREETS (his ruling 28 Nov 2026, "Streets, OpenStreetMap"): squares by area, covering the box, never the route.
    const loopPts = (got?.points ?? []) as [number, number, number][]
    const lay = rt.mapLayout(loopPts, 320, 180)
    const inBox = (p: [number, number]) => p[0] >= 0 && p[0] <= 320 && p[1] >= 0 && p[1] <= 180
    check('the whole route sits in the box at the closest zoom that fits it', !!lay && lay.zoom >= 2 && lay.zoom <= 17 && lay.line.split(' ').every(xy => inBox(xy.split(',').map(Number) as [number, number]))
      && (rt.mapLayout(loopPts, 320, 180)!.zoom === lay!.zoom), lay?.zoom)
    // Ten metres: every zoom would fit it, so the cap is what decides (17, streets still readable around it).
    check('...and a very short route is never zoomed past street level (17)', rt.mapLayout([[0, 51.5, -0.1], [1, 51.50009, -0.1]], 320, 180)?.zoom === 17)
    const urls = lay?.tiles.map(t => t.url) ?? []
    check('...under it, OpenStreetMap squares that cover the whole box', urls.length > 0 && urls.every(u => /^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/.test(u))
      && !!lay && Math.min(...lay.tiles.map(t => t.x)) <= 0 && Math.min(...lay.tiles.map(t => t.y)) <= 0
      && Math.max(...lay.tiles.map(t => t.x + t.size)) >= 320 && Math.max(...lay.tiles.map(t => t.y + t.size)) >= 180, urls)
    check('...each asked for by its zoom and place on the grid only: no point, time or name in any address',
      urls.every(u => !/51\.5|-0\.1|p1|Walk|2026/.test(u)), urls)
    const tileOf = (lat: number, lng: number, z: number) => [Math.floor((lng + 180) / 360 * 2 ** z), Math.floor((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z)]
    const [ex, ey] = tileOf(loopPts[0]?.[1] ?? 0, loopPts[0]?.[2] ?? 0, lay?.zoom ?? 0)
    check('...the square under where he started is among them (the standard map grid)', urls.includes(`https://tile.openstreetmap.org/${lay?.zoom}/${ex}/${ey}.png`), { want: `${lay?.zoom}/${ex}/${ey}`, urls })
    const okDel = await rt.deleteRoute('p1', { activity: 'Walk', startedAt: rStart })
    check('"Delete route" takes it off the phone and his account', okDel && (db.workout_routes ?? []).length === 0 && (await rt.readRoute('p1', 'Walk', new Date(rStart).toISOString())) === null, db.workout_routes)
    const cardioRow = strip(read('src/components/exercise/CardioSetRow.tsx'))
    check('a logged walk with a start draws its route under it', /\{log\.started_at && log\.user_id && <Suspense fallback=\{null\}><RouteMap profileId=\{log\.user_id\} activity=\{log\.activity_name\} startedAt=\{log\.started_at\} \/><\/Suspense>\}/.test(cardioRow))
    const mapSrc = strip(read('src/components/RouteMap.tsx'))
    check('...drawn on the squares mapLayout names, with the credit OpenStreetMap asks for', /mapLayout\(route\.points, W, H\)/.test(mapSrc)
      && /drawn\.tiles\.map\(t => <image key=\{t\.url\} href=\{t\.url\}/.test(mapSrc) && /© OpenStreetMap contributors/.test(mapSrc)
      && /href="https:\/\/www\.openstreetmap\.org\/copyright"/.test(mapSrc))
    // The watch's half.
    const man = read('android/wear/src/main/AndroidManifest.xml')
    const mainP = strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/MainActivity.java'))
    check('the watch asks for location with heart rate, and may run a location workout', /ACCESS_FINE_LOCATION/.test(man) && /FOREGROUND_SERVICE_LOCATION/.test(man) && /foregroundServiceType="health\|location"/.test(man)
      && /private void askPermissions\(\) \{[\s\S]{0,600}want\.add\(Manifest\.permission\.ACCESS_FINE_LOCATION\);/.test(mainP))
    check('...GPS only on foot, never indoors, only with his permission, and the service says so only then',
      /gps = "cardio"\.equals\(kind\) && !LIVE\.inside && isOnFoot\(activity, onFootPlanned\) && locationAllowed\(\);\s*goForeground\(activity\);/.test(svcHr)
      && /FOREGROUND_SERVICE_TYPE_HEALTH : 0\) \| \(gps \? ServiceInfo\.FOREGROUND_SERVICE_TYPE_LOCATION : 0\)/.test(svcHr)
      && /if \(gps\) want\.add\(DataType\.LOCATION\);/.test(svcHr) && /\.setIsGpsEnabled\(withGps\)/.test(svcHr) && !/setIsGpsEnabled\(true\)/.test(svcHr))
    check('...a point after End, nonsense, or one under 5 m from the last is not kept',
      /if \(d == null \|\| LIVE\.endedAt > 0 && at > LIVE\.endedAt\) return;/.test(svcHr) && /metres\(lastKeptLat, lastKeptLng, lat, lng\) < ROUTE_STEP_M\) return;/.test(svcHr)
      && /ROUTE_STEP_M = 5;/.test(svcHr))
    const typeFn = svcHr.slice(svcHr.indexOf('private static ExerciseType exerciseTypeFor'), svcHr.indexOf('private static ExerciseType exerciseTypeFor') + 900)
    check('a bike session named "Sprints" is recorded as a bike, never a run', typeFn.indexOf('ExerciseType.BIKING') > 0 && typeFn.indexOf('ExerciseType.BIKING') < typeFn.indexOf('ExerciseType.RUNNING'), typeFn.slice(0, 200))
    check('...and the route goes to the phone every half minute and once more at End', /sendRoute\(finishing\);/.test(svcHr) && /sendBatch\(true\);\s*sendRoute\(true\);/.test(svcHr) && /ROUTE_EVERY_MS = 30_000;/.test(svcHr))
  }

  // THE WATCH LEFTOVERS (27 Nov 2026).
  // (1) The cardio tail: a workout ends when End is tapped, and the watch's last readings, held back until then, still
  // reach the phone.
  const mainT = strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/MainActivity.java'))
  check('the logged walk ends when End was tapped, not when Log was', /long end = l\.endedAt > 0 \? l\.endedAt : System\.currentTimeMillis\(\);\s*e\.put\("endedAt", end\);/.test(mainT)
    && /long ms = \(l\.endedAt > 0 \? l\.endedAt : System\.currentTimeMillis\(\)\) - l\.startedAt - l\.pausedMs;\s*at\(\d+, \d+\)\.add\(LiftFlow\.duration\(ms\)/.test(mainT)
    && /static void endAt\(Context c, long wallMs\) \{\s*if \(LIVE\.running && LIVE\.endedAt == 0\) LIVE\.endedAt = wallMs;/.test(svcHr))
  check('...the service listens on after End until the watch hands over its last readings (or a few seconds pass)',
    /if \(finishing && update\.getExerciseStateInfo\(\)\.getState\(\)\.isEnded\(\)\) \{ main\.removeCallbacks\(stopNow\); stopNow\.run\(\); return; \}/.test(svcHr)
    && /finishing = true;[\s\S]{0,160}endExerciseAsync\(\)[\s\S]{0,120}main\.postDelayed\(stopNow, LAST_READINGS_WAIT_MS\);/.test(svcHr)
    && !/private void finish\(\) \{[\s\S]{0,400}clearUpdateCallbackAsync/.test(svcHr))
  check('...a reading after End is not part of the workout, and the last message goes even empty, marked final',
    /if \(l\.endedAt > 0 && at > l\.endedAt\) return;/.test(svcHr) && /pending\.length\(\) == 0 && !\(force && finishing\)/.test(svcHr) && /if \(finishing\) e\.put\("final", true\);/.test(svcHr))
  // Since 29 Nov 2026 the counting is ZoneClock's (paused time left out, B11), run by test:watch-flow §9b, where the last
  // reading counting up to the end is held; here, that the service asks it up to End.
  check('...the zone that held the most counts the last reading up to End', /return l\.zones\.mostly\(l\.endedAt > 0 \? l\.endedAt : System\.currentTimeMillis\(\)\);/.test(svcHr))
  // (2) The outbox: heart rate folded while the phone is away, one send at a time, and sent when the phone is back.
  const link = strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/PhoneLink.java'))
  check('heart rate waiting for the phone is folded into the LAST waiting message, never the first (it may be on its way)',
    /JSONObject merged = box\.length\(\) >= 2 \? fold\(box\.optString\(box\.length\(\) - 1\), event\) : null;/.test(link)
    && /try \{ box\.put\(box\.length\(\) - 1, merged\.toString\(\)\); folded = true; \}\s*catch \(Exception e\)[^}]*\}\s*\}\s*if \(!folded\) box\.put\(event\.toString\(\)\);/.test(link)
    && /if \(!"hr"\.equals\(t\.optString\("type"\)\) \|\| t\.optBoolean\("final"\)\) return null;/.test(link)
    && /t\.optLong\("startedAt"\) != next\.optLong\("startedAt"\)/.test(link)
    && /t\.put\("id", next\.getString\("id"\)\);/.test(link))
  check('...one send at a time, and whatever arrives (or asks) as a send finishes goes too', /if \(!SENDING\.compareAndSet\(false, true\)\) \{ ASKED\.set\(true\); return; \}/.test(link) && /finally \{\s*SENDING\.set\(false\);\s*\}/.test(link) && /if \(\(ASKED\.get\(\) \|\| sentAll\) && waiting\(app\) > 0\) flush\(app\);/.test(link))
  check('...and the phone sending "today" (its app opened) sends whatever waited', /PhoneLink\.flush\(this\);[\s\S]{0,80}MainActivity\.refreshIfOpen\(\);/.test(strip(read('android/wear/src/main/java/uk/co/personaltrainerapp/wear/TodayListenerService.java'))))
  // (3) On the watch face while it runs.
  check('a running workout is an ongoing activity: its icon on the watch face, its clock or the rest counting down',
    /new OngoingActivity\.Builder\(this, NOTIFICATION_ID, b\)[\s\S]{0,120}setStaticIcon\(iconFor\(LIVE\.kind, LIVE\.activity\)\)[\s\S]{0,400}\.apply\(this\);[\s\S]{0,200}return b\.build\(\);/.test(svcHr)
    && /new Status\.TimerPart\(LIVE\.restEndsAt\)/.test(svcHr) && /new Status\.StopwatchPart\(/.test(svcHr)
    && /implementation "androidx\.wear:wear-ongoing:/.test(read('android/wear/build.gradle')))
  check('...posted again once the workout has begun, so the face\'s clock counts from its start', /begin\(kind == null[^;]*;\s*(?:if \(fromPhone\) followTodayRest\(this\);\s*)?showRunning\(\);/.test(svcHr))
  // (4) The summary (28 Nov 2026 redesign): time, sets and exercises, kilograms lifted, and Save.
  check('the summary says the sets, the exercises and the kilograms lifted, from LiftFlow\'s words, with Save', /LiftFlow\.summaryLine\(sets, exercises\)/.test(mainT) && /LiftFlow\.liftedLine\(lifted\)/.test(mainT) && /edge\("Save", true, v -> endLift\(\)\)/.test(mainT))

  // HIS "we dont need it. Clean it up" (28 Nov 2026): no words about the phone on the home screen; the cardio list leads.
  check('the home screen says nothing about opening the phone app', !/Open Exercise in the phone app|PERSONAL TRAINER/.test(mainT))
  check('...and with nothing from the phone, the cardio screen is what opens', /if \(s == null \|\| s\.exercises\.isEmpty\(\)\) \{ cardioIndex = 0; switchedAt = 0; showCardioStart\(\); cardioIsHome = true; return; \}/.test(mainT))

  console.log('\n6. The phone\'s timer on the watch (his report, 1 Dec 2026: "you can\'t see that timer on the watch")')
  {
    const { watchTimerFrom } = await import('../src/lib/watch-timer')
    const { defaultTimerRecord } = await import('../src/lib/timer-store')
    const T = Date.parse('2026-12-01T09:00:00Z')
    const cfg = { rounds: 8, workSeconds: 20, restSeconds: 10, leadInSeconds: 10 }
    const running = { ...defaultTimerRecord('round'), running: true, startedAtIso: new Date(T).toISOString(), roundConfig: cfg, selectedRoundConfig: cfg }
    const r = watchTimerFrom(running, T + 5000)
    check('a running round goes as its anchor (the phone\'s start instant) and its plan of phases, never a tick',
      r.kind === 'round' && r.running === true && r.startedAt === T && JSON.stringify(r.round) === JSON.stringify({ rounds: 8, workSeconds: 20, restSeconds: 10, leadInSeconds: 10, carriedRounds: 0, emom: false }) && r.done === false && r.name === 'Tabata', r)
    const paused = watchTimerFrom({ ...running, running: false, startedAtIso: null, accumulatedMs: 33_000 }, T + 99_000)
    check('paused: no anchor, the time banked, not done', paused.kind === 'round' && paused.running === false && paused.startedAt === null && paused.elapsedMs === 33_000 && paused.done === false, paused)
    const total = (10 + 8 * 20 + 7 * 10) * 1000
    const fin = watchTimerFrom({ ...running, running: false, startedAtIso: null, accumulatedMs: total }, T)
    check('finished: "done" is the phone engine\'s own answer (lead-in included)', fin.done === true, fin)
    check('...one second short of the end is not done', watchTimerFrom({ ...running, running: false, startedAtIso: null, accumulatedMs: total - 1000 }, T).done === false)
    const carried = watchTimerFrom({ ...running, roundConfig: { ...cfg, rounds: 5, leadInSeconds: 0, carried: { rounds: 3, seconds: 90 }, style: 'emom', planned: { activity: 'Assault Bike Rounds', date: '2026-12-01' } } }, T)
    check('rounds carried from a switch, an EMOM, and a planned session\'s own name go with it', carried.round?.carriedRounds === 3 && carried.round?.emom === true && carried.name === 'Assault Bike Rounds', carried)
    check('a reset (or nothing at all) is "off", which takes the timer off the watch',
      watchTimerFrom(defaultTimerRecord('round'), T).kind === 'off' && watchTimerFrom(null, T).kind === 'off' && watchTimerFrom({ ...defaultTimerRecord('round'), running: true, startedAtIso: new Date(T).toISOString() }, T).kind === 'off')
    const cd = watchTimerFrom({ ...defaultTimerRecord('countdown'), running: true, startedAtIso: new Date(T).toISOString(), countdownMs: 1_800_000, countdownPlanned: { activity: 'Easy jog', date: '2026-12-01' } }, T)
    const cdDone = watchTimerFrom({ ...defaultTimerRecord('countdown'), running: false, accumulatedMs: 1_800_000, countdownMs: 1_800_000 }, T)
    check('a countdown goes with its length and name; at its length it is done', cd.kind === 'countdown' && cd.countdownMs === 1_800_000 && cd.name === 'Easy jog' && cd.done === false && cdDone.done === true, { cd, cdDone })
    const sw = watchTimerFrom({ ...defaultTimerRecord('stopwatch'), running: true, startedAtIso: new Date(T).toISOString() }, T)
    const lap = watchTimerFrom({ ...defaultTimerRecord('lap'), running: false, accumulatedMs: 65_000 }, T)
    check('the stopwatch and the lap timer go too, running or paused', sw.kind === 'stopwatch' && sw.startedAt === T && lap.kind === 'lap' && lap.elapsedMs === 65_000 && lap.running === false, { sw, lap })
    const sentT: string[] = []
    ;(globalThis as { __watchBridgeForTest?: unknown }).__watchBridgeForTest = { publishTimer: async (j: string) => { sentT.push(j) } }
    const { publishTimer } = await import('../src/lib/watch-bridge')
    await publishTimer(JSON.stringify(watchTimerFrom(running, T)))
    await publishTimer(JSON.stringify(watchTimerFrom(running, T + 4000)))
    await publishTimer(JSON.stringify(watchTimerFrom({ ...running, running: false, startedAtIso: null, accumulatedMs: 4000 }, T + 4000)))
    check('the bridge sends each change once: a start, then a pause (the same state at a later moment is not resent)', sentT.length === 2 && JSON.parse(sentT[1]).running === false, sentT.length)
    delete (globalThis as { __watchBridgeForTest?: unknown }).__watchBridgeForTest
    const hook = strip(read('src/hooks/useTimers.tsx'))
    const wt = strip(read('src/lib/watch-timer.ts'))
    const bridge = strip(read('src/lib/watch-bridge.ts'))
    check('every change to the phone\'s timer record is announced by its store, and the phone app\'s watch bridge (loaded only there) sends it as it stands',
      (strip(read('src/lib/timer-store.ts')).match(/changed\(\)\n\}/g) ?? []).length === 3
      && /const sendTimer = \(said\?: string\) => \{[\s\S]{0,160}const rec = getTimerRecord\(ctx\.profileId\)[\s\S]{0,200}void publishTimer\(JSON\.stringify\(\{ \.\.\.watchTimerFrom\(rec, now\)/.test(bridge)
      && /const onChanged = \(\) => sendTimer\(\)/.test(bridge) && /globalThis\.addEventListener\?\.\(TIMER_CHANGED, onChanged\)[\s\S]{0,80}sendTimer\(\)/.test(bridge) && !/from '@\/lib\/watch-timer|from '\.\/watch-timer/.test(hook) && wt.length > 0)
    check('the phone app puts it on its own road, /pt/timer, and the watch listens there',
      /public void publishTimer\(PluginCall call\) \{ publish\(call, "\/pt\/timer"\); \}/.test(read('android/app/src/main/java/uk/co/personaltrainerapp/WatchBridgePlugin.java'))
      && /TIMER_PATH = "\/pt\/timer"/.test(read(`${W}Protocol.java`)) && /if \(Protocol\.TIMER_PATH\.equals\(path\)\) \{[\s\S]{0,420}TodayStore\.saveTimer\(this, tj\);/.test(read(`${W}TodayListenerService.java`)))
    const store = strip(read(`${W}TodayStore.java`))
    check('the watch reads the keys the phone sends', ['"kind"', '"running"', '"startedAt"', '"elapsedMs"', '"done"', '"countdownMs"', '"name"', '"round"', '"rounds"', '"workSeconds"', '"restSeconds"', '"leadInSeconds"', '"carriedRounds"', '"emom"'].every(k => store.includes(k))
      && Object.keys({ ...r, ...cd }).every(k => k === 'v' || k === 'at' || store.includes(`"${k}"`)))
    const m = strip(read(`${W}MainActivity.java`))
    check('the timer screen is drawn from PhoneTimer in the phone\'s colour for the phase, the heart rate on top',
      /WatchStyle\.phaseColor\(PhoneTimer\.colour\(v\)\)/.test(m) && /screen == Screen\.CARDIO \|\| screen == Screen\.TIMER;/.test(m) && /face\.heartAt\([^;]*, true, clockOnly \? 0 : ink\);/.test(m))
    check('...it opens when the phone starts or changes a timer (never over an edit, a running cardio or a summary), follows it, and goes when the phone ends it',
      /a\.onPhoneTimer\(\);/.test(m) && /if \(!PhoneTimer\.live\(t\)\) \{ if \(screen == Screen\.TIMER\) leaveTimer\(\); return; \}/.test(m) && /if \(!busy && PhoneTimer\.autoShow\(t, PhoneLink\.phoneNow\(this\), TodayStore\.timerSeen\(this\)\)\) showTimer\(\);/.test(m) && /boolean busy = WatchSync\.busyScreen\(screen\.name\(\), false\);/.test(m) && /case "EDIT": case "CARDIO": case "PAUSED": case "CARDIO_DONE": case "EFFORT": case "SUMMARY": case "SENT": case "HOLD":\s*return true;/.test(strip(read(`${W}WatchSync.java`))))
    const ts3 = strip(read(`${W}TimerService.java`)), man = read('android/wear/src/main/AndroidManifest.xml')
    check('...buzzes as the planned intervals do, in TimerService (W-C 3: on with the app closed, the CPU held to the last), set again only when the anchor changes',
      /if \(!key\.equals\(timerKey\) && TimerService\.sync\(this\)\) timerKey = key;/.test(m) && /for \(IntervalFlow\.Buzz b : PhoneTimer\.buzzes\(t\)\)/.test(ts3) && /if \(!k\.equals\(key\)\) \{ key = k; schedule\(t, now\); \}/.test(ts3)
      && /lock\.acquire\(last \+ 5_000L\);/.test(ts3))
    check('W-C 3: while it runs the phone\'s timer is an ongoing activity on the face (the phase counting down, one tap back in), a foreground service declared in the manifest; paused, reset or done, it goes',
      /new OngoingActivity\.Builder\(this, NOTIFICATION_ID, b\)/.test(ts3) && /new Status\.TimerPart\(er \+ v\.ms\)/.test(ts3) && /if \(!running\(t, now\)\) \{ finish\(\); return START_NOT_STICKY; \}/.test(ts3)
      && /return PhoneTimer\.live\(t\) && t\.running && !"done"\.equals\(PhoneTimer\.at\(t, now\)\.phase\);/.test(ts3)
      && /android:name="\.TimerService"[\s\S]{0,120}android:foregroundServiceType="specialUse"/.test(man) && /FOREGROUND_SERVICE_SPECIAL_USE/.test(man))
    // STARTED FROM THE WATCH (his words 3 Dec 2026): REPLACES "the watch shows, the phone controls". Each control sends a
    // command; nothing on the watch keeps time of its own.
    check('...the watch\'s controls send a command to the phone and keep no clock of their own',
      /String\[\] all = PhoneTimer\.controls\(t, PhoneTimer\.at\(t, PhoneLink\.phoneNow\(this\)\)\);[\s\S]{0,900}small\(across, c, [^;]*v -> \{\s*sendTimer\(PhoneTimer\.commandOf\(c\), null, null, 0, aim\);/.test(m)
      && /e\.put\("type", "timer-cmd"\);/.test(m) && /PhoneLink\.send\(this, e\);[\s\S]{0,120}if \(!"start"\.equals\(cmd\)\) return;/.test(m))
    check('...the Timers list offers the phone\'s round setups, its countdown lengths, the stopwatch and the lap timer, each starting the PHONE\'s timer; the bezel scrolls it; Home (with a workout in progress too), the cardio start and his circuit\'s start (WA1) open it',
      /for \(String\[\] r : TodayStore\.timerRounds\(this\)\) tile\(r\[1\], r\[2\], false, false, v -> sendTimer\("start", "round", r\[0\], 0\)\);/.test(m)
      && /for \(int m : TodayStore\.timerMinutes\(this\)\) tile\(PhoneTimer\.minutesLabel\(m\), "Countdown", false, false, v -> sendTimer\("start", "countdown", null, m \* 60\)\);/.test(m)
      && /sendTimer\("start", "stopwatch"/.test(m) && /sendTimer\("start", "lap"/.test(m)
      && /\(screen == Screen\.LIST \|\| screen == Screen\.TIMERS\) && scroll != null/.test(m) && /iconPill\([^;]*"Timers", \d+, v -> showTimers\(\)\), cardio \? RIGHT : BOTH\);/.test(m.slice(m.indexOf('private void homeKeys('))) && (m.match(/\bhomeKeys\([^)]*\);/g) ?? []).length === 3 && /iconPill\([^;]*"Timers", \d+, v -> showTimers\(\)\), 0, 0, 480, \d+\);/.test(m.slice(m.indexOf('private void showCardioStart('), m.indexOf('private void startPlannedCardio('))))
    {
      const ts2 = read(`${W}TodayStore.java`)
      check('N2/N5: the watch shows a timer only for the account it holds and only from today (a timer finished yesterday is never read back)',
        /String tag = PhoneLink\.account\(c\)\.tag;\s*if \(tag == null \|\| !tag\.equals\(o\.optString\("account", ""\)\)\) return new PhoneTimer\.State\(\);[\s\S]*?if \(!PhoneTimer\.fresh\(s, System\.currentTimeMillis\(\), java\.util\.TimeZone\.getDefault\(\)\)\) return s;/.test(ts2)
        && /s\.changedAt = o\.optLong\("changedAt", 0\);/.test(ts2) && /s\.endedAt = o\.optLong\("endedAt", 0\);/.test(ts2))
      check('N2: it takes the screen only when it has changed since the watch last showed it, a key kept ON DISK; showing it records the key',
        /PhoneTimer\.autoShow\(t, PhoneLink\.phoneNow\(this\), TodayStore\.timerSeen\(this\)\)\) showTimer\(\);/.test(m) && /TodayStore\.seeTimer\(this, PhoneTimer\.key\(t\)\);\s*begin\(Screen\.TIMER\);/.test(m)
        && /putString\("timerSeen", key\)/.test(ts2) && !/timerLeftKey/.test(m))
      check('N1/N4: the buzzes count from the timer\'s own elapsed time (banked included), and no per-note clock offset is applied anywhere (a late note is not a clock difference)',
        /long since = PhoneTimer\.elapsed\(t, now\);/.test(strip(read(`${W}TimerService.java`))) && !/offsetMs|clockOffset|timerAt/.test(ts2 + m + strip(read(`${W}PhoneTimer.java`))))
      const ls = strip(read(`${W}TodayListenerService.java`)), pl = strip(read(`${W}PhoneLink.java`))
      check('N5: the watch asks for the phone\'s timer on start-up and when an account note comes with no timer kept; the phone always answers, bypassing its "same as last time"',
        /askPermissions\(\);\s*PhoneLink\.askTimer\(this\);/.test(m) && /PhoneLink\.onSignedInNote\(this, json\)[\s\S]{0,400}if \(!TodayStore\.hasTimer\(this\)\) PhoneLink\.askTimer\(this\);/.test(ls)
        && /e\.put\("type", "timer-ask"\);[\s\S]{0,120}return send\(c, e\);/.test(pl)
        && /e\.type === 'timer-ask'\)[\s\S]{0,200}resendTimer\?\.\(\)/.test(strip(read('src/lib/watch-bridge.ts'))) && /resendTimer = \(said\?: string\) => \{ lastTimer = null; sendTimer\(said\) \}/.test(strip(read('src/lib/watch-bridge.ts'))))
      check('W1: each control is aimed at the timer on screen (its target), and W2: a start says "Sending", then "Open the app" if the phone has not answered within the wait; what the phone says back is shown once',
        /String aim = PhoneTimer\.target\(t\);[\s\S]{0,1200}sendTimer\(PhoneTimer\.commandOf\(c\), null, null, 0, aim\)/.test(m) && /if \(target != null\) e\.put\("target", target\);/.test(m)
        && /toast\("Sending to your phone"\);/.test(m) && /if \(!PhoneTimer\.startAnswered\(TodayStore\.readTimer\(this\), before, kind, tapped\)\) toast\("setup"\.equals\(key\) \? PhoneTimer\.SETUP_NOT_STARTED : PhoneTimer\.OPEN_PHONE\);[\s\S]{0,40}PhoneTimer\.START_WAIT_MS\);/.test(m)
        && !/toast\("Starting on your phone"\)/.test(m)
        && /if \(t\.saidAt > TodayStore\.timerSaidShown\(this\)[\s\S]{0,140}TodayStore\.timerSaid\(this, t\.saidAt\);\s*toast\(t\.said\);/.test(m))
      check('N3: a row with no weight is sent, said ("Type its weight on your phone") and moved past, never ticked done',
        /if \(SetLog\.warmUp\(this, s, x, n\)\) toast\(LiftFlow\.TYPE_WEIGHT_ON_PHONE\);/.test(m) && /if \(waits\) TodayStore\.waitWarm\(c, x, n\); else TodayStore\.tickWarm\(c, x, n\);\s*return waits;/.test(strip(read(`${W}SetLog.java`))))
      const br = strip(read('src/lib/watch-bridge.ts'))
      check('N5: the phone stamps the timer note with the account, and forgets the last note sent on sign-out so the next account\'s is sent afresh',
        /account: watchAccountTag\(ctx\.profileId\), \.\.\.\(said \?/.test(br) && /export async function clearWatchOnSignOut[\s\S]{0,900}lastTimer = null/.test(br))
    }
    const tsT = read(`${W}TodayStore.java`)
    check('...the watch reads the presets the phone sends with its timer note', /optJSONObject\("presets"\)[\s\S]{0,80}optJSONArray\("rounds"\)/.test(tsT) && /optJSONArray\("countdownMinutes"\)/.test(tsT))
    {
      const ctl = await import('../src/lib/watch-timer-control')
      const now = 2_000_000_000_000
      const calls: string[] = []
      const api = (rec: Partial<import('../src/lib/timer-store').TimerRecord>) => ({
        record: { mode: 'stopwatch', running: false, accumulatedMs: 0, roundConfig: null, customRoundConfig: { rounds: 6, workSeconds: 45, restSeconds: 15 }, ...rec } as never,
        leadInSeconds: 7,
        startRound: (c: unknown) => calls.push('round ' + JSON.stringify(c)), startCountdown: (ms: number) => calls.push('countdown ' + ms),
        startClock: (k: string) => calls.push('clock ' + k), pauseRound: () => calls.push('pauseRound'), resumeRound: () => calls.push('resumeRound'),
        stop: () => calls.push('stop'), start: () => calls.push('start'), reset: () => calls.push('reset'), lap: () => calls.push('lap'), openLog: () => calls.push('openLog'),
      })
      const provT0 = strip(read('src/hooks/useTimers.tsx'))
      const run = (e: Record<string, unknown>, rec: Partial<import('../src/lib/timer-store').TimerRecord> = {}) => {
        calls.length = 0
        const full = { mode: 'stopwatch', running: false, accumulatedMs: 0, startedAtIso: null, ...rec } as import('../src/lib/timer-store').TimerRecord
        // A control aimed at the record as it stands, unless the event names its own target (the W1 fixtures do).
        const aim = `${full.mode}:${full.running && full.startedAtIso ? 'r' + new Date(full.startedAtIso).getTime() : 'p' + full.accumulatedMs}`
        const c = ctl.watchTimerCommand({ at: now, arrivedAt: now, ...(e.cmd !== 'start' ? { target: aim } : {}), ...e }, now)
        if (!c) return 'refused'
        const o = ctl.applyWatchTimerCommand(c, api(rec), now)
        return o.did + ' :: ' + calls.join(';') + (o.say ? ' :: ' + o.say : '')
      }
      const RUN_AT = '2026-12-03T10:00:00.000Z', RUN_MS = Date.parse(RUN_AT)
      check('6b. a round from the watch starts the phone\'s own startRound with that preset and his countdown lead-in',
        run({ cmd: 'start', kind: 'round', key: 'tabata' }) === 'round tabata :: round {"rounds":8,"workSeconds":20,"restSeconds":10,"leadInSeconds":7}', run({ cmd: 'start', kind: 'round', key: 'tabata' }))
      check('...his own round ("custom") is his saved custom setup; an unknown key starts nothing',
        run({ cmd: 'start', kind: 'round', key: 'custom' }) === 'round custom :: round {"rounds":6,"workSeconds":45,"restSeconds":15,"leadInSeconds":7}' && run({ cmd: 'start', kind: 'round', key: 'nope' }) === "no such round ::  :: Your phone doesn't have that round, so nothing started.")
      // THE SETUP SCREEN'S NUMBERS (the lead's review 1-3): the sheet's ranges, whole numbers, no rest an EMOM, a refusal said.
      const REFUSED = "refused ::  :: Your phone couldn't use those numbers, so nothing started."
      const su = (x: Record<string, unknown>) => run({ cmd: 'start', kind: 'round', key: 'setup', ...x })
      check('6c. the setup screen\'s numbers start the phone\'s round as they are (30 x 0:25 / 0:40), with his countdown',
        su({ rounds: 30, workSeconds: 25, restSeconds: 40 }) === 'round setup :: round {"rounds":30,"workSeconds":25,"restSeconds":40,"leadInSeconds":7}', su({ rounds: 30, workSeconds: 25, restSeconds: 40 }))
      check('6d. rest 0 from the watch starts an EMOM, the sheet\'s own rule', su({ rounds: 10, workSeconds: 60, restSeconds: 0 }) === 'round setup :: round {"rounds":10,"workSeconds":60,"restSeconds":0,"style":"emom","leadInSeconds":7}', su({ rounds: 10, workSeconds: 60, restSeconds: 0 }))
      check('6e. refused, and said, outside the sheet\'s ranges (51 rounds, 5 s or 5:15 of work, 2:15 of rest), with a field missing, or a fraction',
        [{ rounds: 51, workSeconds: 60, restSeconds: 0 }, { rounds: 3, workSeconds: 5, restSeconds: 0 }, { rounds: 3, workSeconds: 315, restSeconds: 0 }, { rounds: 3, workSeconds: 60, restSeconds: 135 },
         { rounds: 3, workSeconds: 60 }, { rounds: 3, workSeconds: 45.5, restSeconds: 15 }, { rounds: 0, workSeconds: 60, restSeconds: 15 }].every(x => su(x) === REFUSED)
        && su({ rounds: 50, workSeconds: 300, restSeconds: 120 }).startsWith('round setup') && su({ rounds: 1, workSeconds: 10, restSeconds: 0 }).startsWith('round setup'))
      {
        const pr = ctl.watchTimerPresets(null, { rounds: 10, workSeconds: 60, restSeconds: 0, style: 'emom', leadInSeconds: 10 }, { countdownSeconds: 5, beepsOn: false })
        const pi = ctl.watchTimerPresets(null, { rounds: 3, workSeconds: 180, restSeconds: 60 })
        check('6f. the note opens the setup screen on the last round, an EMOM as one, with the phone\'s countdown and sound; no settings, none sent',
          JSON.stringify(pr.setup) === '{"rounds":10,"workSeconds":60,"restSeconds":0,"style":"emom"}' && pr.countdownSeconds === 5 && pr.sound === false
          && JSON.stringify(pi.setup) === '{"rounds":3,"workSeconds":180,"restSeconds":60}' && !('countdownSeconds' in pi) && !('sound' in pi), { pr, pi })
      }
      check('...a countdown, a stopwatch and a lap timer start through the phone\'s own functions',
        run({ cmd: 'start', kind: 'countdown', seconds: 300 }) === 'countdown 300s :: countdown 300000' && run({ cmd: 'start', kind: 'stopwatch' }) === 'stopwatch :: clock stopwatch' && run({ cmd: 'start', kind: 'lap' }) === 'lap :: clock lap')
      check('...pause and resume: a round by its own pause/resume (the anchor moves), a clock by stop/start; nothing to do says so',
        run({ cmd: 'pause' }, { mode: 'round', running: true, startedAtIso: RUN_AT }) === 'paused :: pauseRound' && run({ cmd: 'pause' }, { mode: 'countdown', running: true, startedAtIso: RUN_AT }) === 'paused :: stop'
        && run({ cmd: 'resume' }, { mode: 'round', accumulatedMs: 5000 }) === 'resumed :: resumeRound' && run({ cmd: 'resume' }, { mode: 'stopwatch', accumulatedMs: 5000 }) === 'resumed :: start'
        && run({ cmd: 'pause' }) === 'not running :: ' && run({ cmd: 'resume' }) === 'nothing to resume :: ')
      check('...lap only on a running lap timer; reset always', run({ cmd: 'lap' }, { mode: 'lap', running: true, startedAtIso: RUN_AT }) === 'lap :: lap' && run({ cmd: 'lap' }, { mode: 'stopwatch', running: true, startedAtIso: RUN_AT }) === 'not a running lap timer :: ' && run({ cmd: 'reset' }) === 'reset :: reset')
      check('W1: a control with no target is malformed; one aimed at a timer that has CHANGED between the tap and the delivery does nothing and tells the watch',
        ctl.watchTimerCommand({ cmd: 'pause', at: now, arrivedAt: now }, now) === null
        && run({ cmd: 'pause', target: `countdown:r${RUN_MS}` }, { mode: 'countdown', running: true, startedAtIso: '2026-12-03T10:05:00.000Z' }) === 'changed ::  :: That timer had changed on your phone, so nothing was done.'
        && run({ cmd: 'reset', target: `round:r${RUN_MS}` }, { mode: 'stopwatch', running: true, startedAtIso: RUN_AT }) === 'changed ::  :: That timer had changed on your phone, so nothing was done.'
        && run({ cmd: 'resume', target: 'stopwatch:p5000' }, { mode: 'stopwatch', accumulatedMs: 9000 }) === 'changed ::  :: That timer had changed on your phone, so nothing was done.'
        && run({ cmd: 'pause', target: `round:r${RUN_MS}` }, { mode: 'round', running: true, startedAtIso: RUN_AT }) === 'paused :: pauseRound')
      check('W4: a second tap on the round running on the phone does not restart it (said); another round, or the same one finished, does',
        run({ cmd: 'start', kind: 'round', key: 'tabata' }, { mode: 'round', running: true, startedAtIso: RUN_AT, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10, leadInSeconds: 7 } }) === 'already running ::  :: Tabata is already running on your phone.'
        && run({ cmd: 'start', kind: 'round', key: 'custom' }, { mode: 'round', running: true, startedAtIso: RUN_AT, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10 } }).startsWith('round custom :: round')
        && run({ cmd: 'start', kind: 'round', key: 'tabata' }, { mode: 'round', running: false, accumulatedMs: 240000, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10 } }).startsWith('round tabata :: round')
        && run({ cmd: 'start', kind: 'countdown', seconds: 300 }, { mode: 'countdown', running: true, startedAtIso: RUN_AT, countdownMs: 300000 }) === 'already running ::  :: That countdown is already running on your phone.'
        && run({ cmd: 'start', kind: 'stopwatch' }, { mode: 'stopwatch', running: true, startedAtIso: RUN_AT }) === 'already running ::  :: The stopwatch is already running on your phone.')
      check('S1: a Reset aimed at the RUNNING round or countdown, arriving after the phone marked it finished, still resets it; a Pause so aimed does not; another start does not',
        run({ cmd: 'reset', target: `round:r${RUN_MS}` }, { mode: 'round', running: false, accumulatedMs: 240000, startedAtIso: RUN_AT, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10 } }) === 'reset :: reset'
        && run({ cmd: 'pause', target: `round:r${RUN_MS}` }, { mode: 'round', running: false, accumulatedMs: 240000, startedAtIso: RUN_AT }).startsWith('changed')
        && run({ cmd: 'reset', target: `round:r${RUN_MS - 5000}` }, { mode: 'round', running: false, accumulatedMs: 240000, startedAtIso: RUN_AT }).startsWith('changed')
        && run({ cmd: 'reset', target: `countdown:r${RUN_MS}` }, { mode: 'countdown', running: false, accumulatedMs: 300000, countdownMs: 300000, endedAtIso: new Date(RUN_MS + 300000).toISOString() }) === 'reset :: reset'
        && run({ cmd: 'reset', target: `countdown:r${RUN_MS}` }, { mode: 'countdown', running: false, accumulatedMs: 300000, countdownMs: 300000, endedAtIso: new Date(RUN_MS + 900000).toISOString() }).startsWith('changed'))
      check('S4: the same round tapped while it is PAUSED part-way carries it on (said), never restarts it; finished, it starts afresh',
        run({ cmd: 'start', kind: 'round', key: 'tabata' }, { mode: 'round', running: false, accumulatedMs: 60000, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10 } }) === 'resumed :: resumeRound :: Tabata was paused on your phone, so it carried on from there.'
        && run({ cmd: 'start', kind: 'round', key: 'tabata' }, { mode: 'round', running: false, accumulatedMs: 240000, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10 } }).startsWith('round tabata :: round'))
      // CHANGED 10 Dec 2026 (his sync report: "starting a timer on one doesn't always start it on the other"): a command
      // that reached the phone and waited there, the app asleep, runs AS OF ITS TAP, never dropped after 10 s.
      check('SYNC (3): a command runs as of its tap on the phone\'s clock (its tap plus the watch\'s measured difference); with no measurement, as of when it reached the phone; a tap read past its own arrival is not believed; an event with no arrival stamp is not read; ten minutes waiting is the limit',
        ctl.watchTimerCommand({ cmd: 'start', kind: 'stopwatch', at: now - 30_500, skew: 500, arrivedAt: now - 30_000 }, now)?.at === now - 30_000
        && ctl.watchTimerCommand({ cmd: 'start', kind: 'stopwatch', at: now - 31_000, arrivedAt: now - 30_000 }, now)?.at === now - 30_000
        && ctl.watchTimerCommand({ cmd: 'start', kind: 'stopwatch', at: now, skew: 60_000, arrivedAt: now - 1_000 }, now)?.at === now - 1_000
        && ctl.watchTimerCommand({ cmd: 'start', kind: 'stopwatch', at: now }, now) === null
        && ctl.watchTimerCommand({ cmd: 'start', kind: 'stopwatch', arrivedAt: now - 9 * 60_000 }, now)?.cmd === 'start'
        && ctl.watchTimerCommand({ cmd: 'reset', target: 'stopwatch:p0', arrivedAt: now - 11 * 60_000 }, now)?.cmd === 'late'
        && /if \("timer-cmd"\.equals\(o\.optString\("type"\)\) && !o\.has\("arrivedAt"\)\) \{ o\.put\("arrivedAt", System\.currentTimeMillis\(\)\); json = o\.toString\(\); \}/.test(strip(read('android/app/src/main/java/uk/co/personaltrainerapp/WatchInbox.java'))))
      // CHANGED 11 Dec 2026 (his report, "no way to end and log ... if all rounds haven't been completed"): a round ended
      // early with a round done is logged too ("log early"), paused first if it still runs; none done, still nothing.
      const recentStart = new Date(now - 60_000).toISOString()
      check('W-B: Log session from the watch opens the phone\'s OWN log for a finished round (one route), also just after the "done" note; End and log for a round ended early with a round done (paused first if running); never with no round done, for a round whose time ran out unseen, or a timer that changed',
        run({ cmd: 'log', target: `round:p240000` }, { mode: 'round', running: false, accumulatedMs: 240000, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10 } }) === 'log :: openLog'
        && run({ cmd: 'log', target: `round:r${RUN_MS}` }, { mode: 'round', running: false, accumulatedMs: 240000, startedAtIso: RUN_AT, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10 } }) === 'log :: openLog'
        && run({ cmd: 'log', target: `round:r${RUN_MS}` }, { mode: 'round', running: true, startedAtIso: RUN_AT, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10 } }) === 'not finished :: '
        && run({ cmd: 'log', target: 'round:p60000' }, { mode: 'round', running: false, accumulatedMs: 60000, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10 } }) === 'log early :: openLog'
        && run({ cmd: 'log', target: `round:r${Date.parse(recentStart)}` }, { mode: 'round', running: true, startedAtIso: recentStart, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10 } }) === 'log early :: pauseRound;openLog'
        && run({ cmd: 'log', target: 'round:p5000' }, { mode: 'round', running: false, accumulatedMs: 5000, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10 } }) === 'not finished :: '
        && run({ cmd: 'log', target: 'stopwatch:p5000' }, { mode: 'round', running: false, accumulatedMs: 240000, roundConfig: { rounds: 8, workSeconds: 20, restSeconds: 10 } }).startsWith('changed'))
      {
        const tools = strip(read('src/components/ToolsTab.tsx')), store = strip(read('src/lib/timer-store.ts'))
        check('...the phone runs it through Tools\' own Log session sheet (setRoundToLog with the round\'s summary), kept until Tools takes it, and Tools is opened',
          /const take = \(\) => \{ if \(takeWatchRoundLog\(\) && timers\.roundConfig\) setRoundToLog\(roundLogAt\(timers\.roundConfig, timers\.roundElapsedMs, timers\.roundTally\)\) \}\s*take\(\)\s*globalThis\.addEventListener\?\.\(WATCH_TIMER_LOG, take\)/.test(tools)
          && /export function askWatchRoundLog\(\): void \{ watchLogAsked = true;/.test(store) && /const openLog = \(\) => \{ askWatchRoundLog\(\); requestOpen\('tools'\) \}/.test(provT0))
      }
      check('NEAR THE LINE (10 Dec 2026): a start whose whole run would still be going runs as of its tap; one whose run would be over starts nothing AND the watch is told; a late pause still pauses; malformed is not read',
        run({ cmd: 'start', kind: 'countdown', seconds: 120, at: now - 119_000, arrivedAt: now - 119_000 }) === 'countdown 120s :: countdown 120000'
        && run({ cmd: 'start', kind: 'countdown', seconds: 120, at: now - 121_000, arrivedAt: now - 121_000 }) === "too late ::  :: That timer would already have finished by the time your phone got it, so it didn't start."
        && run({ cmd: 'start', kind: 'round', key: 'tabata', at: now - 236_000, arrivedAt: now - 236_000 }).startsWith('round tabata :: round')
        && run({ cmd: 'start', kind: 'round', key: 'tabata', at: now - 238_000, arrivedAt: now - 238_000 }).startsWith('too late')
        && run({ cmd: 'pause', at: now - 30_000, arrivedAt: now - 30_000 }, { mode: 'stopwatch', running: true, startedAtIso: RUN_AT }) === 'paused :: stop'
        && ctl.watchTimerCommand({ cmd: 'start', kind: 'countdown', seconds: -5, arrivedAt: now }, now) === null && ctl.watchTimerCommand({ cmd: 'explode', arrivedAt: now }, now) === null)
      const provAnchor = strip(read('src/hooks/useTimers.tsx'))
      check('...and the phone\'s timer store runs it with "now" held at the tap while it applies, and only then',
        /let commandAnchor: number \| null = null\s*const nowMs = \(\) => commandAnchor \?\? Date\.now\(\)/.test(provAnchor)
        && /commandAnchor = at\s*try \{ out = m\.applyWatchTimerCommand\(/.test(provAnchor) && /finally \{ commandAnchor = null \}/.test(provAnchor))
      const pre = ctl.watchTimerPresets({ rounds: 6, workSeconds: 45, restSeconds: 15 })
      check('the presets sent are the phone\'s: his own round first, then every protocol the phone offers, and its countdown chips',
        pre.rounds[0]?.key === 'custom' && pre.rounds.length === 1 + (await import('../src/lib/timer-engine')).ROUND_PRESETS.length && pre.countdownMinutes.join(',') === '1,2,3,5,10,15,20,30'
        && ctl.watchTimerPresets(null).rounds[0]?.key === 'tabata' && ctl.watchTimerPresets({ rounds: 8, workSeconds: 20, restSeconds: 10 }).rounds[0]?.key === 'tabata', pre)
      const bridgeT = strip(read('src/lib/watch-bridge.ts')), provT = strip(read('src/hooks/useTimers.tsx'))
      check('...sent with every timer note, and a watch command is handed to the phone\'s timer store, which runs it with its own functions (loaded only when one comes)',
        /presets: watchTimerPresets\(rec\?\.customRoundConfig, rec\?\.selectedRoundConfig, getTimerPrefs\(ctx\.profileId\)\)/.test(bridgeT) && /e\.type === 'timer-cmd'[\s\S]{0,200}watchTimerCommand\(e, Date\.now\(\)\)[\s\S]{0,120}new CustomEvent\(WATCH_TIMER_COMMAND, \{ detail: cmd \}\)/.test(bridgeT)
        && /addEventListener\?\.\(WATCH_TIMER_COMMAND, on\)/.test(provT) && /import\('@\/lib\/watch-timer-control'\)[\s\S]{0,1200}applyWatchTimerCommand\(cmd, \{ \.\.\.v, record: recordRef\.current, leadInSeconds: v\.timerPrefs\.countdownSeconds, openLog, circuitFor: \(\) => own \}\)/.test(provT)
        && /if \(out\.say\) globalThis\.dispatchEvent\?\.\(new CustomEvent\(WATCH_TIMER_SAID, \{ detail: out\.say \}\)\)/.test(provT))
      // W3: every action reads the record as last WRITTEN, so two commands in one batch act in order.
      const acts = ['start', 'startClock', 'startCountdown', 'stop', 'reset', 'lap', 'pauseRound', 'resumeRound', 'startRound']
      check('W3: every timer action reads the record as last written (recordRef), and every write keeps it',
        acts.every(n => new RegExp(`const ${n} = useCallback\\([^)]*\\) => \\{\\s*const record = recordRef\\.current`).test(provT))
        && /const next = \{ \.\.\.withStops\(recordRef\.current, stamped, nowMs\(\)\), changedAtIso: new Date\(nowMs\(\)\)\.toISOString\(\) \}\s*recordRef\.current = next/.test(provT) && /recordRef\.current = next\s*setRecord\(next\)/.test(provT),
        acts.filter(n => !new RegExp(`const ${n} = useCallback\\([^)]*\\) => \\{\\s*const record = recordRef\\.current`).test(provT)))
    }
    {
      const m2 = strip(read(`${W}MainActivity.java`)), fv = strip(read(`${W}FaceView.java`))
      check('W-B: the whole face takes the phase\'s colour with its own ink (a clock keeps the app\'s look); ROUND n OF 8 over the time, the phase word beside it, what is next under it; any other screen goes back to the app\'s colour',
        /face\.fill\(fill\);/.test(m2) && /int fill = clockOnly \? 0 : WatchStyle\.phaseColor\(PhoneTimer\.colour\(v\)\);/.test(m2) && /int ink = clockOnly \? NUM : WatchStyle\.phaseInk\(PhoneTimer\.colour\(v\)\);/.test(m2)
        && /timerKicker\.text\(PhoneTimer\.headline\(t, v\)\);/.test(m2) && /timerClock\.text\(LiftFlow\.duration\([^;]+, PhoneTimer\.phaseWord\(v\)\);/.test(m2) && /timerNext\.text\(PhoneTimer\.next\(t, v\)\);/.test(m2)
        && /face\.none\(\);\s*face\.fill\(0\);/.test(m2) && /canvas\.drawColor\(ambient \? Color\.BLACK : fillColor != 0 \? fillColor : WatchStyle\.GROUND\);/.test(fv) && (m2.match(/face\.none\(\);\s*face\.fill\(0\);/g) ?? []).length === 2 && /if \(fillColor == 0\) \{\s*drawGround\(canvas\);/.test(fv))
      check('W-B: while it runs the controls are hidden behind "Hold to unlock" (a long press shows them for a few seconds); Log session tells him to finish on the phone',
        /boolean locked = PhoneTimer\.locked\(t, v\) && SystemClock\.elapsedRealtime\(\) > unlockedUntil;\s*timerControls\.setVisibility\(locked \? View\.GONE : View\.VISIBLE\);\s*timerUnlock\.setVisibility\(locked \? View\.VISIBLE : View\.GONE\);/.test(m2)
        && /timerUnlock\.setOnLongClickListener\(v -> \{ unlockedUntil = SystemClock\.elapsedRealtime\(\) \+ PhoneTimer\.UNLOCK_MS;/.test(m2) && /if \("Log session"\.equals\(c\) \|\| "End and log"\.equals\(c\)\) toast\("Finish logging it on your phone"\);/.test(m2))
    }
    {
      const m3 = strip(read(`${W}MainActivity.java`))
      check('W-C 2: on the timer screen the bezel and a free hardware button send the on-screen controls\' own command, aimed at this timer, a lap at most once a second; the Galaxy\'s Back key stays Back',
        /if \(screen == Screen\.TIMER\) \{ timerHardware\(false\); return true; \}/.test(m3) && /if \(stem && screen == Screen\.TIMER && event\.getRepeatCount\(\) == 0\) \{ timerHardware\(true\); return true; \}/.test(m3)
        && /String cmd = button \? PhoneTimer\.buttonCommand\(t, v\) : PhoneTimer\.bezelCommand\(t, v\);/.test(m3) && /if \(now - lastBezelLap < PhoneTimer\.BEZEL_LAP_GAP_MS\) return;/.test(m3)
        && /sendTimer\(cmd, null, null, 0, PhoneTimer\.target\(t\)\);/.test(m3) && !/KEYCODE_BACK/.test(m3.slice(m3.indexOf('public boolean onKeyDown'), m3.indexOf('private long lastBezelLap'))))
    }
    {
      const pt = strip(read(`${W}PtTile.java`)), mT = strip(read(`${W}MainActivity.java`)), lsT = strip(read(`${W}TodayListenerService.java`)), manT = read('android/wear/src/main/AndroidManifest.xml')
      check('W-C 4: two tiles declared as tile providers; each draws TileWords\' kicker, title and line and opens the app at its screen (the timer tile the running timer or the Timers list); both redraw when the phone sends a session or a timer',
        ['TodayTile', 'TimerTile'].every(n => new RegExp(`android:name="\\.${n}"[\\s\\S]{0,200}BIND_TILE_PROVIDER[\\s\\S]{0,160}androidx\\.wear\\.tiles\\.action\\.BIND_TILE_PROVIDER`).test(manT))
        && /String\[\] w = words\(this\);/.test(pt) && /addKeyToExtraMapping\("open", new ActionBuilders\.AndroidStringExtra\.Builder\(\)\.setValue\(opens\(\)\)\.build\(\)\)/.test(pt)
        && /return TileWords\.timer\(TodayStore\.readTimer\(c\), System\.currentTimeMillis\(\)\);/.test(strip(read(`${W}TimerTile.java`))) && /TileWords\.today\(/.test(strip(read(`${W}TodayTile.java`)))
        && /if \("timers"\.equals\(opened\) && !WorkoutService\.LIVE\.running && !WorkoutService\.LIVE\.unsaved\) \{\s*if \(PhoneTimer\.live\(TodayStore\.readTimer\(this\)\)\) showTimer\(\); else showTimers\(\);/.test(mT)
        && /protected void onNewIntent\(Intent intent\) \{\s*super\.onNewIntent\(intent\);\s*setIntent\(intent\);/.test(mT) && /PtTile\.refresh\(this\);/.test(lsT)
        && /androidx\.wear\.tiles:tiles:/.test(read('android/wear/build.gradle'))
        && /String opens\(\) \{ return "timers"; \}/.test(strip(read(`${W}TimerTile.java`))) && /String opens\(\) \{ return "home"; \}/.test(strip(read(`${W}TodayTile.java`))))
    }
    {
      const m6 = strip(read(`${W}MainActivity.java`)), ts6 = strip(read(`${W}TodayStore.java`)), br6 = strip(read('src/lib/watch-bridge.ts')), wl6 = strip(read('src/components/exercise/WatchLink.tsx')), tp6 = strip(read('src/components/exercise/TodayPanel.tsx'))
      check('W-C 6: the watch asks after the lift\'s last working set on the rest screen, sends the answer as "lift-effort"; the phone queues it and presses that lift\'s OWN answer button (saved where his tap is), never a second write; the row and the watch ask by one rule',
        /boolean asks = was != null && felt\.isEmpty\(\) && LiftFlow\.asksEffort\(was\.askEffort, TodayStore\.done\(this, was\), was\.sets\);/.test(m6) && /e\.put\("type", "lift-effort"\);/.test(m6) && /x\.askEffort = e\.optBoolean\("askEffort", false\);/.test(ts6)
        && /e\.type === 'lift-effort'[\s\S]{0,300}queueWatchSet\(\{[\s\S]{0,300}effort: e\.effort \}\)/.test(br6)
        && /\[data-testid="lift-effort"\] \[data-effort="\$\{w\.effort\}"\]/.test(wl6) && /btn\?\.getAttribute\('aria-pressed'\) === 'true'\) \{ done\.push\(w\.id\); continue \}/.test(wl6)
        && (tp6.match(/asksEffort\(ex, currentMesoWeekObj\)/g) ?? []).length === 2 && !/logSet\(/.test(wl6))
    }
    {
      const ws7 = strip(read(`${W}WorkoutService.java`)), m7 = strip(read(`${W}MainActivity.java`))
      check('W-C 7 (went with his "Build A", 31 Dec 2026): no beats-since-your-set line, and nothing kept for one', !/restRecovery|restStartBpm|recovery\(/.test(ws7 + m7 + strip(read(`${W}LiftFlow.java`))))
    }
    {
      const m8 = strip(read(`${W}MainActivity.java`))
      check('W-C 8: ambient is grey lines on black (what, the time of day, what next): the phone\'s timer by PhoneTimer.ambient, the rest by when it ends, cardio by its activity and minutes, lifting by the lift and its next set',
        /ambientView\.addView\(ambientTop, wide\(\)\);\s*ambientView\.addView\(ambientClock, wide\(\)\);/.test(m8) && /String\[\] a = PhoneTimer\.ambient\(TodayStore\.readTimer\(this\), PhoneLink\.phoneNow\(this\), java\.util\.TimeZone\.getDefault\(\)\);/.test(m8)
        && /if \(rests\) top = "Rest ends "/.test(m8) && /else if \(x != null\) top = x\.name;/.test(m8) && /bottom = LiftFlow\.upNextSet\(x, state\); load = LiftFlow\.upNextLoad\(/.test(m8)
        && /ambientTop\.text\(top\);\s*ambientRest\.text\(bottom\);\s*ambientLoad\.text\(load\);/.test(m8))
    }
    check('HIS REPORT 3 Dec 2026: the watch is sent a 1 kg step for dumbbells and kettlebells, the implement\'s notch otherwise; the bezel moves a weight in quarter kilos, the − / + by that step',
      /return mode === 'dumbbell' \|\| mode === 'single_implement' \? 1 : plateStepKg\(mode\)/.test(strip(read('src/components/exercise/TodayPanel.tsx')))
      && /if \(screen == Screen\.EDIT\) \{ stepEdit\(dir, true\);/.test(strip(read(`${W}MainActivity.java`))) && /fine \? LiftFlow\.FINE_KG : editing\.step/.test(strip(read(`${W}MainActivity.java`))))
    {
      const ts9 = strip(read(`${W}TimerService.java`)), ls9 = strip(read(`${W}TodayListenerService.java`)), pl9 = strip(read(`${W}PhoneLink.java`)), m9 = strip(read(`${W}MainActivity.java`)), wl9 = strip(read('src/components/exercise/WatchLink.tsx'))
      check('M1: the watch drops a timer command too old by ITS clock as it sends the queue, and says so once',
        /if \(Protocol\.staleTimerCmd\(next, System\.currentTimeMillis\(\)\)\) \{\s*box\.remove\(0\);\s*write\(app, box\);\s*prefs\(app\)\.edit\(\)\.putLong\("timerDropped"/.test(pl9)
        && /if \(dropped > TodayStore\.timerDropShown\(this\)[\s\S]{0,160}toast\(PhoneLink\.timerDroppedStart\(this\) \? "Your phone was out of reach, so that timer didn't start"/.test(m9))
      check('M2: every timer note and a sign-out bring the running service up to date (rescheduled or stopped); it stops for a timer paused, reset or gone; the instance is let go on destroy',
        /TimerService\.wake\(this, t\);\s*TimerService\.resync\(\);/.test(ls9) && /TodayStore\.clearAll\(this\);\s*TimerService\.resync\(\);/.test(ls9)
        && /private void onTimerChanged\(\) \{[\s\S]{0,160}if \(!running\(t, now\)\) \{[\s\S]{0,500}finish\(\);\s*return;\s*\}/.test(ts9) && /if \(live\.get\(\) == this\) live = new java\.lang\.ref\.WeakReference<>\(null\);/.test(ts9))
      check('M3: a start Android refused is not recorded as done (the key is kept only when the service took it), so the next resume tries again',
        /return true;\s*\} catch \(Exception e\) \{[\s\S]{0,200}return false;/.test(ts9))
      check('S6: the service goes to the foreground before it can stop; S4: its notification opens the timer',
        ts9.indexOf('ServiceCompat.startForeground(this, NOTIFICATION_ID') > 0 && ts9.indexOf('ServiceCompat.startForeground(this, NOTIFICATION_ID') < ts9.indexOf('if (!running(t, now)) { finish(); return START_NOT_STICKY; }')
        && /new Intent\(this, MainActivity\.class\)\.putExtra\("open", "timers"\)/.test(ts9))
      check('M5: the watch lights an answer only once it is on its way, and says so when it cannot be sent; the phone presses again until the button shows it, a few times, and only once every set of that lift from the watch is saved (S1), matched by id as well as name (S3)',
        /sent = PhoneLink\.send\(this, e\);/.test(m9) && /if \(!sent\) \{ toast\(LiftFlow\.NOT_SENT\); return; \}\s*TodayStore\.saveEffort/.test(m9) && /NOT_SENT = "Not sent: sign in on your phone";/.test(read(`${W}LiftFlow.java`))
        && /if \(tries >= 3\) \{ waiting\.push\(\{ set: w, why: 'effort' \}\); continue \}\s*if \(btn && !acted\)/.test(wl9) && /const blockers = todays\.filter\(u => !u\.effort && !u\.undo && sameLift\(u\) && !done\.includes\(u\.id\)\)\s*if \(blockers\.length\) \{[\s\S]{0,200}continue \}/.test(wl9)
        && /r\.dataset\.exerciseId === w\.exerciseId/.test(wl9) && /data-exercise-id=\{exerciseId\}/.test(read('src/components/exercise/ExerciseRow.tsx')))
    }
    {
      const m10 = strip(read(`${W}MainActivity.java`)), ts10 = strip(read(`${W}TimerService.java`)), wl10 = strip(read('src/components/exercise/WatchLink.tsx'))
      check('FOLLOW-UPS: the rest says when the watch\'s answer is not yet the phone\'s (the payload carries the phone\'s); the drop is said in a control\'s own words; an early "done" lets the end buzz play; the phone shows an answer that could not land, and one from an earlier day goes on that day\'s last set',
        /waiting = LiftFlow\.effortStatus\(felt, was\.felt\);/.test(m10) && /felt: r\.felt/.test(strip(read('src/lib/watch-session.ts')))
        && /PhoneLink\.timerDroppedStart\(this\) \? "Your phone was out of reach, so that timer didn't start" : "That didn't reach your phone in time, so nothing changed"/.test(m10)
        && /long in = PhoneTimer\.endBuzzStillDue\(t, endAt, now\);/.test(ts10)
        && /if \(tries >= 3\) \{ waiting\.push\(\{ set: w, why: 'effort' \}\); continue \}/.test(wl10) && /if \(mine\) saveSet\(\{ \.\.\.mine, rpe: EFFORT_RPE\[s\.effort\] \}\)/.test(strip(read('src/lib/watch-late.ts'))))
    }
    check('W-C 5: a timer note the phone just sent, with the watch app closed, posts a notification that opens the app on the timer (full-screen where Android allows); the permission is declared',
      /if \(!WorkoutService\.appVisible && PhoneTimer\.wake\(t, PhoneLink\.phoneNow\(this\), TodayStore\.timerSeen\(this\)\)\) TimerService\.wake\(this, t\);/.test(strip(read(`${W}TodayListenerService.java`)))
      && /putExtra\("open", "timers"\)/.test(strip(read(`${W}TimerService.java`))) && /\.setFullScreenIntent\(open, true\)/.test(strip(read(`${W}TimerService.java`)))
      && /USE_FULL_SCREEN_INTENT/.test(read('android/wear/src/main/AndroidManifest.xml')))
    check('W-C 1: the planned intervals and the phone\'s timer buzz from ONE set of patterns (IntervalFlow.pattern), none written out on their own',
      /long\[\] pattern = IntervalFlow\.pattern\(b\.kind\);/.test(strip(read(`${W}TimerService.java`))) && /long\[\] pattern = IntervalFlow\.pattern\(b\.kind\);/.test(strip(read(`${W}WorkoutService.java`)))
      && !/new long\[\] \{ 0, 600 \}/.test(strip(read(`${W}MainActivity.java`)) + strip(read(`${W}WorkoutService.java`))))
    const style = read(`${W}WatchStyle.java`)
    const jc = (n: string) => new RegExp(`${n} = Color\\.parseColor\\("(#[0-9A-Fa-f]{6})"\\)`).exec(style)?.[1]?.toUpperCase()
    const tk = (n: string): string | undefined => {
      const css = read('src/index.css')
      const hex = new RegExp(`--${n}:\\s*(#[0-9A-Fa-f]{6})`).exec(css)?.[1]?.toUpperCase()
      // A token that points at another (the work ink is the theme's own text-on-main-colour, 22 Dec 2026): Nightshift's, the
      // watch's one theme, which is the first the stylesheet writes.
      const at = new RegExp(`--${n}:\\s*var\\(--([\\w-]+)\\)`).exec(css)
      return at && at.index < (css.search(new RegExp(`--${n}:\\s*#`)) >>> 0) ? tk(at[1]) : hex
    }
    check('the phase colours are the phone\'s own tokens: get ready, rest amber, done red; work the mint',
      jc('PHASE_READY') === tk('phase-ready') && jc('WARN') === tk('role-warn') && jc('RED') === tk('destructive') && !!tk('role-warn')
      && ['ready', 'work', 'rest', 'done'].every(ph => jc(`INK_${ph.toUpperCase()}`) === tk(`phase-${ph}-ink`) && !!tk(`phase-${ph}-ink`))
      && /case "ready": return PHASE_READY;\s*case "rest": return WARN;\s*case "done": return RED;\s*default: return MINT;/.test(style), { ready: [jc('PHASE_READY'), tk('phase-ready')], warn: [jc('WARN'), tk('role-warn')], red: [jc('RED'), tk('destructive')] })
  }

  console.log('\n12. The round timer setup screen (his chosen design, 4 Dec 2026)')
  {
    const rs = strip(read(`${W}RoundSetup.java`))
    const rv = strip(read(`${W}RoundSetupView.java`))
    const m12 = strip(read(`${W}MainActivity.java`))
    const ts12 = strip(read(`${W}TodayStore.java`))
    check('the setup rules and drawing are plain Java (no Android, no colour of their own), so test:watch-flow runs the very drawing the watch shows',
      rs.length > 0 && !/import android|Color\.|0x[0-9A-Fa-f]{6,8}|#[0-9A-Fa-f]{6}/.test(rs) && /void draw\(Pen pen, Palette c, int leadIn, int sound\)/.test(rs))
    const palette = /RoundSetup\.Palette p = palette;([\s\S]*?)setContentDescription/.exec(rv)?.[1] ?? ''
    const fields = ['bg', 'card', 'border', 'fg', 'label', 'num', 'mint', 'mintDim', 'onMint', 'violet', 'warn', 'glow']
    check('every colour on the screen is the app\'s, from WatchStyle (held to its tokens in section 5)',
      fields.every(f => new RegExp(`p\\.${f} = WatchStyle\\.`).test(palette)) && !/parseColor|0x[0-9A-Fa-f]{6,8}|#[0-9A-Fa-f]{6}/.test(rv), palette.slice(0, 300))
    check('its words in the app\'s fonts: Space Grotesk medium, semibold and bold',
      /faces = new Typeface\[\] \{ WatchStyle\.medium\(c\), WatchStyle\.semibold\(c\), WatchStyle\.bold\(c\) \}/.test(rv) && /paint\.setTypeface\(faces\[/.test(rv))
    check('a tap is judged with 48 dp touch boxes, in face units', /float min = 48 \* getResources\(\)\.getDisplayMetrics\(\)\.density \/ scale;\s*return RoundSetup\.hit\(x, y, min\);/.test(rv))
    check('a tapped pill selects it, − and + step it, START hands the numbers on', /if \(t == RoundSetup\.START\) \{ listener\.onStart\(setup\); return true; \}/.test(rv)
      && /if \(t == RoundSetup\.MINUS\) setup\.step\(-1\);\s*else if \(t == RoundSetup\.PLUS\) setup\.step\(1\);\s*else setup\.select\(t - RoundSetup\.PILL_0\);\s*invalidate\(\);/.test(rv))
    check('it is first in the Timers list', /beginList\(Screen\.TIMERS, "Timers"\);[\s\S]{0,200}tile\("Round timer", "Set rounds, work and rest", false, false, v -> showRoundSetup\(\)\);\s*for \(String\[\] r : TodayStore\.timerRounds/.test(m12))
    check('it opens on the phone\'s last round and shows the phone\'s own countdown and sound, only when the phone sent them (else -1, not said)',
      /int\[\] last = TodayStore\.timerSetup\(this\);[\s\S]{0,300}RoundSetup\.of\(last\[0\], last\[1\], last\[2\]\), last\[3\], last\[4\],/.test(m12)
      && /optJSONObject\("presets"\);\s*JSONObject s = p == null \? null : p\.optJSONObject\("setup"\);/.test(ts12) && /int\[\] out = \{ 0, 0, 0, -1, -1 \};/.test(ts12)
      && /if \(p != null && p\.has\("countdownSeconds"\)\) out\[3\]/.test(ts12) && /if \(p != null && p\.has\("sound"\)\) out\[4\]/.test(ts12))
    check('an open setup screen follows a new note\'s countdown and sound, keeping his rounds, work and rest',
      /if \(screen == Screen\.SETUP && setupView != null\) \{ int\[\] now = TodayStore\.timerSetup\(this\); setupView\.settings\(now\[3\], now\[4\]\); \}/.test(m12)
      && /void settings\(int leadIn, int sound\) \{[^}]*this\.leadIn = leadIn;\s*this\.sound = sound;\s*invalidate\(\);/.test(rv) && !/settings\([^)]*\)\s*\{[^}]*setup\.(set|select|rounds|work|rest)/.test(rv))
    check('a screen-off keeps the setup screen as he left it: onResume never redraws it, with or without a lift running',
      /else if \(screen != Screen\.EDIT && screen != Screen\.LIST && screen != Screen\.SETUP && screen != Screen\.HOLD\) showLift\(\);/.test(m12) && /screen != Screen\.SENT && screen != Screen\.SETUP && (?:screen != Screen\.TIMER && )?!\(screen == Screen\.CARDIO_START/.test(m12) && /l\.unsaved && \"cardio\"\.equals\(l\.kind\) && screen != Screen\.CARDIO_DONE && screen != Screen\.EFFORT && screen != Screen\.SETUP\)/.test(m12))
    check('a press acts only as a tap: the control under the finger going down and coming up, inside the touch slop (a drag onto START starts nothing)',
      /if \(action == MotionEvent\.ACTION_DOWN\) \{ downTarget = target\(e\);/.test(rv) && /boolean tap = RoundSetup\.isTap\(downTarget, t, Math\.hypot\(e\.getX\(\) - downX, e\.getY\(\) - downY\), slop\);[\s\S]{0,80}if \(!tap\) return true;/.test(rv)
      && /return down != NONE && down == up && travelled <= slop;/.test(rs))
    check('the bezel goes through step(), the one path test:watch-flow plays (no second turning rule)', /void turn\(int dir\) \{\s*if \(setup\.step\(dir\)\)/.test(rv) && !/void turn\(/.test(rs))
    check('a setup start the phone never answers (an older phone app) says so in its own words, not only "open the app"',
      /toast\("setup"\.equals\(key\) \? PhoneTimer\.SETUP_NOT_STARTED : PhoneTimer\.OPEN_PHONE\)/.test(m12) && /SETUP_NOT_STARTED = "Your phone didn't start it\. Open the app on your phone, or update it";/.test(read(`${W}PhoneTimer.java`)))
    {
      // S3: ONE SET OF LIMITS. The watch's lists and round range are the phone sheet's (round-setup.ts), value for value.
      const rsetup = await import('../src/lib/round-setup')
      const javaList = (n: string) => (new RegExp(`static final int\\[\\] ${n} = \\{([^}]*)\\}`).exec(rs)?.[1] ?? '').split(',').map(x => Number(x.trim())).filter(x => Number.isFinite(x))
      const javaInt = (n: string) => Number(new RegExp(`${n} = (\\d+)`).exec(rs)?.[1])
      const same = (a: number[], b: number[]) => a.length > 0 && JSON.stringify(a) === JSON.stringify(b)
      check('S3: the watch\'s limits ARE the phone sheet\'s: work steps, rest steps, rounds 1-50, value for value',
        same(javaList('WORK_STEPS'), rsetup.WORK_STEPS) && same(javaList('REST_STEPS'), rsetup.REST_STEPS) && javaInt('ROUNDS_MIN') === rsetup.ROUNDS_MIN && javaInt('ROUNDS_MAX') === rsetup.ROUNDS_MAX,
        { work: javaList('WORK_STEPS'), rest: javaList('REST_STEPS'), min: javaInt('ROUNDS_MIN'), max: javaInt('ROUNDS_MAX') })
      const ctl = strip(read('src/lib/watch-timer-control.ts'))
      check('...and the phone checks the watch\'s numbers against those same lists, and no rest makes it an EMOM (withRest)',
        /rounds >= ROUNDS_MIN && rounds <= ROUNDS_MAX && work >= WORK_STEPS\[0\] && work <= WORK_STEPS\[WORK_STEPS\.length - 1\]/.test(ctl) && /return withRest\(\{ rounds, workSeconds: work, restSeconds: rest \}, rest\)/.test(ctl))
    }
    check('START runs the same two-way path as every watch timer: a timer-cmd to the phone\'s round timer, with the numbers',
      /s -> sendTimer\("start", "round", "setup", 0, null, new int\[\] \{ s\.rounds, s\.work, s\.rest \}\)\)/.test(m12)
      && /if \(round != null\) \{ e\.put\("rounds", round\[0\]\); e\.put\("workSeconds", round\[1\]\); e\.put\("restSeconds", round\[2\]\); \}/.test(m12)
      && /e\.put\("type", "timer-cmd"\);/.test(m12))
    check('the bezel turns the selected value on this screen', /if \(screen == Screen\.SETUP && setupView != null\) \{ setupView\.turn\(dir\); return true; \}/.test(m12))
    check('Back from it goes to the Timers list', /if \(screen == Screen\.SETUP\) \{ showTimers\(\); return; \}/.test(m12) && /case "SETUP": return "TIMERS";/.test(strip(read(`${W}LiftFlow.java`))))
    const { existsSync } = await import('fs')
    check('a preview drawn by RoundSetup sits beside his design, marked as a preview', existsSync('docs/design/watch/round-timer-setup-preview-2026-12-04.png') && existsSync('docs/design/watch/round-timer-setup-2026-12-04.png')
      && /PREVIEW: drawn by RoundSetup\.java, not a watch screenshot/.test(read('scripts/test-watch-flow.ts')))
  }

  console.log('\n13. Ended on the watch, finished on the phone (his live session 4 Dec 2026)')
  {
    const ws = await import('../src/lib/watch-session')
    const f = { date: '2026-12-04', endedAt: 1 }
    const set = (date: string, extra: Record<string, unknown> = {}) => ({ id: 'a' + date, date, exerciseId: 'x', name: 'X', setNumber: 1, at: 0, ...extra }) as import('../src/lib/watch-session').WatchSet
    const step = ws.watchFinishStep
    check('13a. the phone finishes a running session the watch ended, at once when nothing from the watch is waiting',
      step(f, '2026-12-04', 'running', []) === 'finish' && step(null, '2026-12-04', 'running', []) === 'none')
    check('13b. ...but WAITS while a set the watch sent for that day is still to be saved (the summary counts it); another day\'s set, or an unanswered "how did that feel", does not hold it',
      step(f, '2026-12-04', 'running', [set('2026-12-04')]) === 'wait' && step(f, '2026-12-04', 'running', [set('2026-12-03')]) === 'finish'
      && step(f, '2026-12-04', 'running', [set('2026-12-04', { effort: 'right', setNumber: 0 })]) === 'finish')
    check('13c. nothing to finish (done already, never started) is dropped; an earlier day\'s is left for the late saver (23 Dec 2026); a later day\'s waits for that day',
      step(f, '2026-12-04', 'finished', []) === 'drop' && step(f, '2026-12-04', 'idle', []) === 'drop' && step(f, '2026-12-05', 'running', []) === 'none' && step(f, '2026-12-03', 'running', []) === 'wait')
    const m13 = strip(read(`${W}MainActivity.java`))
    check('13d. the watch always tells the phone a weights workout ended, calories or none, dated the day it STARTED (an End after midnight)',
      /WorkoutService\.tellLiftEnd\(this\);/.test(m13) && /e\.put\("type", "lift-end"\);\s*e\.put\("date", l\.day != null \? l\.day : l\.startedAt > 0 \? LiftFlow\.workoutDate\(l\.startedAt, java\.util\.TimeZone\.getDefault\(\)\) : TodayStore\.today\(\)\);\s*if \(l\.kcal > 0\) e\.put\("kcal"/.test(strip(read(`${W}WorkoutService.java`))))
    const br = strip(read('src/lib/watch-bridge.ts'))
    check('13e. the phone keeps the end, with the watch\'s start, until it can finish (never only the calories)', /e\.type === 'lift-end'[\s\S]{0,500}noteWatchFinish\(\{ date: e\.date, endedAt: num\(e\.endedAt\) != null \? phoneTimeOf\(e, num\(e\.endedAt\)!\) : Date\.now\(\), \.\.\.\(num\(e\.startedAt\) != null \? \{ startedAt: phoneTimeOf\(e, num\(e\.startedAt\)!\) \} : \{\}\) \}\)/.test(br))
    const tp13 = strip(read('src/components/exercise/TodayPanel.tsx'))
    const hook13 = strip(read('src/hooks/useActiveSession.tsx'))
    check('13f. ONE Finish (the lead\'s review S4): the Exercise tab\'s own requestFinish runs the watch\'s End, from the STORED record\'s status (S1), and the provider runs no second one',
      /watchFinishStep\(f, today, \(f && getActiveSessionRecord\(profileId, f\.date\)\?\.status\) \|\| 'idle', waitingWatchSets\(\)\)/.test(tp13) && /requestFinishRef\.current\(\{/.test(tp13)
      && /const result = await finishSession\(finishAt\.current\)/.test(tp13) && !/pendingWatchFinish|watchFinishStep/.test(hook13) && /onClick=\{\(\) => requestFinish\(\)\}/.test(tp13))
    check('13f2. finishSession never finishes twice, never stamps an end before the start, and takes the watch\'s start when it began first (S2)',
      /if \(record\?\.status === 'finished'\) return null/.test(hook13) && /const startMs = Math\.min\(\.\.\.\[ms\(record\?\.startedAtIso\), ms\(at\?\.startedAtIso\)\]\.filter\(Number\.isFinite\)\)/.test(hook13) && /Math\.max\(endMs, startMs\)/.test(hook13))
    check('13f3. a finish waiting on a stuck set says so under it, and on Home (S6)', /data-testid="watch-finish-waits"/.test(read('src/components/exercise/WatchLink.tsx')) && /Your watch ended your workout/.test(read('src/components/WatchSetsWaiting.tsx')))
    check('13g. a new day from the phone redraws the watch\'s exercise list, and leaves an edit of an exercise the phone no longer has, saying so',
      /else if \(a\.screen == Screen\.LIST\) a\.showList\(\);/.test(m13) && /else if \(a\.screen == Screen\.EDIT && a\.editing != null\) a\.editFollowsPhone\(\);/.test(m13)
      && /private void editFollowsPhone\(\) \{[\s\S]{0,200}if \(x == null \|\| !LiftFlow\.stillOnDay\(editing, todayExercises\(\)\)\) \{ toast\("That exercise changed on your phone"\); showLift\(\); return; \}/.test(m13))
  }

  console.log('\n14. A timed hold is seconds, and runs (his live session 4 Dec 2026: "40" read as reps)')
  {
    const ws = await import('../src/lib/watch-session')
    const row = (x: Record<string, unknown>) => ({ id: 'sp', name: 'Side Plank', sets: 2, reps: '40-55', suggestedLoad: 'BW', restSeconds: 45, done: 0, ...x }) as import('../src/lib/watch-session').WatchRow
    const sent = JSON.parse(ws.watchTodayPayload({ date: '2026-12-04', title: 'Core', estimatedMax: null, rows: [row({ timed: true, perSide: true }), row({ id: 'pl', name: 'Plank', reps: '30s', timed: true }), row({ id: 'sq', name: 'Squat', reps: '8-12' })] }) ?? '{}')
    check('14a. a timed row goes to the watch in seconds ("40-55s", "30s" kept), each side marked; a rep row is untouched',
      sent.exercises?.[0]?.reps === '40-55s' && sent.exercises?.[0]?.perSide === true && sent.exercises?.[1]?.reps === '30s' && !('perSide' in (sent.exercises?.[1] ?? {})) && sent.exercises?.[2]?.reps === '8-12', sent.exercises)
    const tp = strip(read('src/components/exercise/TodayPanel.tsx'))
    check('14b. today\'s rows and the days ahead both say which are holds, and which are held each side', (tp.match(/rowEx\.prescription_type === 'time' \? \{ timed: true/g) ?? []).length === 2)
    const m14 = strip(read(`${W}MainActivity.java`))
    check('14c. on the watch a hold\'s button is "Start 40s" and opens the countdown; a rep set\'s is "Log set"',
      /boolean hold = LiftFlow\.timed\(x\.reps\);/.test(m14) && /edge\(hold \? LiftFlow\.holdStart\(reps, x\.perSide\) : "Log set"[\s\S]{0,120}if \(hold\) showHold\(x, reps\); else setDone\(s, x, kg, reps\);/.test(m14)
      && /static int plannedReps\(Exercise x\) \{ return LiftFlow\.nextReps\(x\); \}/.test(strip(read(`${W}TodayStore.java`))))
    check('14d. Stop logs what LiftFlow.holdStop says: the shorter side, else asks "one side" or Discard; the end logs the full seconds',
      /int\[\] r = LiftFlow\.holdStop\(SystemClock\.elapsedRealtime\(\) - l\.holdStartedAt, l\.holdTarget, l\.holdPerSide\);/.test(m14)
      && /if \(r\[0\] > 0\) \{ logHold\(x, r\[0\]\); return; \}\s*if \(r\[1\] > 0\) \{ showHoldChoice\(x, r\[1\]\); return; \}/.test(m14) && /if \(h\[0\] == LiftFlow\.HOLD_DONE\) \{ logHold\(holdExercise\(\), h\[3\]\); return; \}/.test(m14))
    const svc = strip(read(`${W}WorkoutService.java`))
    const fnBody14 = (s: string) => s.slice(s.indexOf('private void letGo()'), s.indexOf('private void letGo()') + 700)
    check('14e. the hold lives in the workout service (S8): its exercise, start, seconds and sides; its buzzes with their own wake lock (S9); End clears them',
      /LIVE\.holdId = seconds > 0 \? exerciseId : null;/.test(svc) && /for \(long\[\] b : LiftFlow\.holdBuzzes\(seconds, each\)\)/.test(svc) && /holdLock\.acquire\(last \+ 15_000L\);/.test(svc)
      && /for \(Runnable r : holdBuzzes\) main\.removeCallbacks\(r\);\s*holdBuzzes\.clear\(\);/.test(fnBody14(svc)) && /l\.holdId = null;/.test(svc))
    check('14f. a screen-off or a new screen picks the hold up from the service; it is busy (no phone timer takes it); a swap stops it (S7)',
      /else if \(l\.holdId != null\) \{ if \(screen == Screen\.HOLD\) \{ main\.removeCallbacks\(holdTicker\); holdTicker\.run\(\); \} else drawHold\(\); \}/.test(m14)
      && /case "SENT": case "HOLD":\s*return true;/.test(strip(read(`${W}WatchSync.java`))) && /WatchSync\.busyScreen\(screen\.name\(\), false\)/.test(m14) && /a\.screen == Screen\.HOLD && WorkoutService\.LIVE\.holdId != null && a\.holdExercise\(\) == null/.test(m14))
    const sg = strip(read('src/components/exercise/SetGrid.tsx'))
    check('14g. the phone\'s row starts the SAME seconds as the watch (M2: the row\'s next value), logs itself, and Stop follows the same rule (M1)',
      /const n = Number\(typed \|\| blankRepsFor\(ref\)\)/.test(sg) && /Start \{holdSecondsFor\(ref, input\.reps\)\}s/.test(sg)
      && /if \(holdNow\.phase === 'done'\) finishHold\(holdTimer\.ref, holdNow\.held\)/.test(sg) && /const r = holdStop\(holdTimer\.ms, holdTimer\.target, holdPerSide\)/.test(sg) && /data-testid="hold-one-side"/.test(sg))
  }

  console.log('\n15. Screen on only while used, never rotated, and the battery (his three watch reports, 4 Dec 2026)')
  {
    const WD = 'android/wear/src/main/java/uk/co/personaltrainerapp/wear/'
    const act = strip(read(`${WD}MainActivity.java`))
    const svc = strip(read(`${WD}WorkoutService.java`))
    const tsvc = strip(read(`${WD}TimerService.java`))
    const man = strip(read('android/wear/src/main/AndroidManifest.xml'))
    const allJava = readdirSync(WD).filter(f => f.endsWith('.java')).map(f => strip(read(WD + f))).join('\n')
    const fnBody = (src: string, sig: string) => { const i = src.indexOf(sig); if (i < 0) return ''; let d = 0; for (let j = src.indexOf('{', i); j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) return src.slice(i, j + 1) } return '' }
    const keepOn = fnBody(act, 'private void keepOn(long ms)')
    const apply = fnBody(act, 'private void applyKeepOn()')
    check('15a the window flag is the one way the screen is kept on: added and cleared in keepOn only, never a screen wake lock',
      (act.match(/FLAG_KEEP_SCREEN_ON/g) ?? []).length === 2 && /addFlags\(WindowManager\.LayoutParams\.FLAG_KEEP_SCREEN_ON\)/.test(keepOn) && /clearFlags\(WindowManager\.LayoutParams\.FLAG_KEEP_SCREEN_ON\)/.test(keepOn)
      && !/setKeepScreenOn\(true\)|SCREEN_BRIGHT_WAKE_LOCK|FULL_WAKE_LOCK|SCREEN_DIM_WAKE_LOCK|ACQUIRE_CAUSES_WAKEUP/.test(allJava))
    check('15b ...decided by LiftFlow.keepOnFor from the screen, the workout, the rest, the hold, the timer, pause, ambient and the time since use',
      /LiftFlow\.keepOnFor\(screen\.name\(\), l\.running, resting\(\), [^;]*inAmbient,\s*SystemClock\.elapsedRealtime\(\) - lastActivityAt\)/.test(apply) && /keepOn\(ms\)/.test(apply))
    check('15c ...asked again on every screen (begin, the list, the timers list), every live redraw, ambient in and out, and Resume',
      /redrawLive\(\);\s*applyKeepOn\(\);\s*\}/.test(fnBody(act, 'private void begin(Screen next)')) && /screen = next;\s*stopTimers\(\);\s*applyKeepOn\(\);/.test(fnBody(act, 'private void beginList(Screen next, String heading)'))
      && /beginList\(Screen\.LIST, /.test(act) && /beginList\(Screen\.TIMERS, /.test(act) && /applyKeepOn\(\);/.test(fnBody(act, 'private void redrawLive()'))
      && /applyKeepOn\(\);/.test(fnBody(act, 'private void ambient(boolean on)')) && /applyKeepOn\(\);\s*\}$/.test(fnBody(act, 'protected void onResume()')))
    check('15d ...a touch, the bezel and a new screen count as use; a timed keep-on asks again when its time is up',
      /ACTION_DOWN\) \{ used\(\);/.test(fnBody(act, 'public boolean dispatchTouchEvent')) && /SOURCE_ROTARY_ENCODER\)\) \{\s*used\(\);/.test(act)
      && /if \(screen != next\) \{[^}]*lastActivityAt = SystemClock\.elapsedRealtime\(\);[^}]*\}/.test(act) && /if \(ms > 0\) keepOnTimeout\.postDelayed\(keepOnCheck, ms/.test(keepOn) && /keepOnTimeout\.removeCallbacks\(keepOnCheck\)/.test(keepOn))
    check('15e leaving the app clears the flag and stops every screen ticker', /keepOn\(0\);\s*stopTimers\(\);/.test(fnBody(act, 'protected void onPause()')))
    check('15f in ambient no ticker runs (each returns while inAmbient) and the heart rate goes every 10 s, not every second; back on, the screen\'s ticker starts again',
      /screen != Screen\.TIMER \|\| inAmbient\) return;/.test(act) && /l\.holdId == null \|\| inAmbient\) return;/.test(act) && /if \(inAmbient\) return;/.test(fnBody(act, 'private final Runnable ticker'))
      && /WorkoutService\.appVisible = !on;/.test(fnBody(act, 'private void ambient(boolean on)')) && /resumeTickers\(\);/.test(fnBody(act, 'private void ambient(boolean on)')))
    const destroy = fnBody(svc, 'public void onDestroy()')
    check('15g the workout service lets both wake locks and every queued buzz go on destroy, as well as at End',
      /main\.removeCallbacksAndMessages\(null\)/.test(destroy) && /releaseRestLock\(\)/.test(destroy) && /holdLock\.release\(\)/.test(destroy)
      && /letGo\(\);/.test(fnBody(svc, 'private void finish(boolean stillHere)')) && /finish\(false\);/.test(fnBody(svc, 'private void finish()')) && /releaseRestLock\(\);/.test(fnBody(svc, 'private void letGo()')) && /holdLock\.release\(\)/.test(fnBody(svc, 'private void letGo()')))
    const pauseBranch = svc.slice(svc.indexOf('ACTION_PAUSE.equals(action)'), svc.indexOf('ACTION_RESUME.equals(action)'))
    check('15h ...a paused planned session lets the CPU go (no buzz is due); a hold stopped lets its lock go',
      /releaseRestLock\(\);/.test(pauseBranch) && /\} else \{\s*if \(holdLock != null && holdLock\.isHeld\(\)\) holdLock\.release\(\);/.test(svc))
    check('15i every partial wake lock carries a timeout (acquire(ms)), so no path can hold one past its countdown',
      (allJava.match(/\.acquire\(\)/g) ?? []).length === 0 && (allJava.match(/\.acquire\([^)]+\)/g) ?? []).length >= 4)
    check('15j the phone-timer service lets its lock and buzzes go on finish and on destroy',
      /lock\.release\(\)/.test(fnBody(tsvc, 'private void finish()')) && /lock\.release\(\)/.test(fnBody(tsvc, 'public void onDestroy()')) && /h\.removeCallbacksAndMessages\(null\)/.test(fnBody(tsvc, 'public void onDestroy()')))
    check('15k the app is portrait, never sensor-driven, and never asks for or sets a rotation',
      /android:name="\.MainActivity"[^>]*android:screenOrientation="portrait"/.test(man) && !/sensor|fullUser|unspecified/i.test((man.match(/screenOrientation="[^"]*"/g) ?? []).join(' '))
      && !/setRequestedOrientation|Settings\.System|ACCELEROMETER_ROTATION|USER_ROTATION/.test(allJava) && !/WRITE_SETTINGS/.test(man))
  }

  console.log('\n16. His own workouts on the watch (WA1, 19 Dec 2026: "build watch support for home and hotel workouts")')
  {
    const own = JSON.parse(watchTodayPayload({ date: '2026-12-19', title: 'Hotel workout', estimatedMax: null,
      rows: [{ id: 'own:p:1', name: 'Push-Ups', sets: 3, reps: '10', suggestedLoad: 'BW', restSeconds: 60, done: 0, part: 'Hotel workout' }],
      circuit: { key: 'circuit:p2', name: '20-minute circuit', line: '4 moves × 3 · 40s on, 20s off', warmUp: 'Warm up first, 5 min' } }) ?? '{}')
    const ts16 = read(`${W}TodayStore.java`)
    const keysSent = [...Object.keys(own.circuit ?? {}).map(k => `cc.optString("${k}"`), ...(own.exercises?.[0]?.part ? ['e.optString("part"'] : [])]
    check('16a every key the phone sends for his workout (each lift\'s "part", the circuit\'s key, name, line and warm-up) is one the watch reads',
      keysSent.length === 5 && keysSent.every(k => ts16.includes(k)), keysSent)
    const main16 = strip(read(`${W}MainActivity.java`))
    check('16b with nothing to lift and his circuit today, the watch opens on the circuit, before the cardio start; the warm-up line shows above Start',
      /if \(s != null && s\.exercises\.isEmpty\(\) && s\.circuitKey != null\) \{ showCircuit\(s\); return; \}\s*if \(s == null \|\| s\.exercises\.isEmpty\(\)\) \{ cardioIndex = 0;/.test(main16)
      && /private void showCircuit\([\s\S]{0,1400}s\.circuitWarmUp[\s\S]{0,900}edge\("Start circuit"/.test(main16))
    check('16c his lifts\' screen is the plan\'s own (exerciseOf names his workout beside the plan\'s): no second flow', /below = LiftFlow\.exerciseOf\(s\.exercises, x\);/.test(main16) && !/OwnFlow|ownFlow/.test(main16))
  }

  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.error(`${failures} failure(s)`); process.exit(1) }
  console.log('All watch-app checks passed.')
}
main().catch(e => { console.error('crashed', e); process.exit(1) })
