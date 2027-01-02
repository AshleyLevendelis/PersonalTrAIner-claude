// ---------------------------------------------------------------------------
// ONE QUEUE FOR EVERY WRITE TO HIS PLAN (28 Dec 2026, the third review; plan-live.ts). The app's own edit functions and savers, against a store whose
// answers take 0 to 3 seconds (a hundredth of that here) and sometimes fail. Asked at the end of every run: storage, the plan in hand and the last
// plan the screen was told are one and the same, every change that said it saved is there, and none that said it did not.
//   ONLY=2 runs one section, RUNS=100 more seeds. What it cannot see: App itself (verify:edit-at-startup drives it) and a real network.
// ---------------------------------------------------------------------------
import { readFileSync, writeFileSync, mkdtempSync, rmSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), AT = '2026-09-07T08:00:00.000Z'
const box = new Map<string, string>()
;(globalThis as any).localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v) }, removeItem: (k: string) => { box.delete(k) }, key: (i: number) => [...box.keys()][i] ?? null, get length() { return box.size } }
let ran = 0, failures = 0
const out = console.log, err = console.error
const check = (name: string, ok: boolean, saw?: unknown) => { ran++; if (!ok) failures++; (ok ? out : err)(`  ${ok ? 'ok' : 'FAIL'}: ${name}${ok || saw === undefined ? '' : ` ... ${JSON.stringify(saw)?.slice(0, 1500)}`}`) }
const none = (name: string, bad: unknown[]) => check(name, bad.length === 0, [bad.length, ...bad.slice(0, 5)])
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const say = out
for (const k of ['warn', 'info', 'debug'] as const) console[k] = () => {}
const quiet = async <T,>(f: () => T | Promise<T>): Promise<T> => { const l = console.log, e = console.error; console.log = () => {}; console.error = () => {}; try { return await f() } finally { console.log = l; console.error = e } }

process.on('exit', c => { if (c === 0 && !finished) { process.exitCode = 1; process.stderr.write('  FAIL: it stopped before the end (something was waited for that never came)\n') } })
let finished = false
void (async () => {
  const L = (m: string) => import(join(ROOT, 'src/lib', `${m}.ts`)) as Promise<any>
  const [live, store, sb, plans, seeded, edit, exec, swap, undo, inval, adapt, db, canon] = await Promise.all(['plan-live', 'mesocycle-persistence', 'supabase', 'exercise-plan', 'seeded-random', 'session-edit', 'pending-action-executor', 'screen-swap', 'screen-edit-undo', 'plan-invalidation', 'plan-adaptations', 'exercise-db', 'canonical'].map(L))
  // ---- the store: its own rows, answers in any order it likes, and a refusal, a lost connection or an answer lost after it landed when asked.
  type Mode = 'ok' | 'refuse' | 'lost' | 'landed-lost'
  let rows = new Map<number, any>(), delay: () => number = () => 1, mode: (t: string) => Mode = () => 'ok', inFlight = 0, most = 0, hang = false, row: any = { status: 'none' }, saves: number[][] = []
  const from = (table: string) => {
    let op = 'select', body: any = null, gt: number | null = null, st: string | null = null
    const run = async () => {
      if (table === 'mesocycle_weeks' && op === 'upsert') { inFlight++; most = Math.max(most, inFlight) }
      const how = table === 'mesocycle_weeks' && op === 'upsert' ? mode(table) : 'ok', all = [body].flat(), sent = structuredClone(all)
      await wait(delay())
      if (table === 'plan_adaptations') { if (op === 'update') { if (st != null && row.status !== st) return { data: [], error: null }; row = { ...row, ...body }; return { data: [{ id: row.id }], error: null } } return { data: st == null || row.status === st ? [structuredClone(row)] : [], error: null } }
      if (table !== 'mesocycle_weeks') return { data: op === 'insert' ? { id: `r${Math.random()}`, ...body } : [], error: null }
      if (op === 'upsert') {
        inFlight--
        if (how === 'refuse') return { data: null, error: { code: '23514', message: 'refused' } }
        if (how === 'lost') return { data: null, error: { message: 'Failed to fetch', code: '' } }
        for (const r of sent) rows.set(r.week_number, { created_at: AT, ...rows.get(r.week_number), ...r })
        saves.push(sent.map((r: any) => r.week_number))
        return how === 'landed-lost' ? { data: null, error: { message: 'Failed to fetch', code: '' } } : { data: null, error: null }
      }
      if (op === 'delete') { if (hang) await new Promise(() => {}); for (const n of [...rows.keys()]) if (gt != null && n > gt) rows.delete(n); return { data: null, error: null } }
      return { data: [...rows.values()].sort((a, b) => a.week_number - b.week_number).map(r => structuredClone(r)), error: null }
    }
    const q: any = new Proxy({}, { get: (_t, k: string) => (k === 'then' ? (ok: any, no: any) => run().then(ok, no) : k === 'abortSignal' ? undefined : (...a: any[]) => { if (['insert', 'upsert', 'update', 'delete'].includes(k)) { op = k; body = a[0] } if (k === 'gt') gt = a[1]; if (k === 'eq' && a[0] === 'status') st = a[1]; return q }) })
    return q
  }
  sb.setSupabaseClient({ from, auth: { getSession: async () => ({ data: { session: null } }) } })
  const profile: any = { id: 'p', age: 35, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'light', preferred_time: 'morning', start_preference: 'train', workout_split_preference: 'ai_recommendation', dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', created_at: AT, fitness_goal: 'hypertrophy', training_experience: 'intermediate', equipment_access: 'full_gym', training_style: 'hybrid', injuries: [], health_conditions: [], session_duration_preference: '45-60', training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day, i) => ({ day, available: [0, 2, 4].includes(i) })) }
  const PLAN: any[] = await quiet(() => { plans.setRandomSource(seeded.seededRngFromKey('queue')); try { return plans.generateMesocycle(structuredClone(profile), plans.generateExercisePlan(structuredClone(profile), []).plan, [], undefined, AT) } finally { plans.resetRandomSource() } })
  const asStored = (plan: any[]) => plan.map(w => store.fromRow(structuredClone(store.toRow('p', w)))), print = (plan: any[]) => canon.canonical(asStored(plan)), storedPlan = () => [...rows.values()].sort((a, b) => a.week_number - b.week_number).map(r => store.fromRow(structuredClone(r)))
  let screen: any[] = [], off = () => {}
  const open = (id = 'p') => { off(); box.clear(); rows = new Map(PLAN.map(w => [w.week_number, { ...structuredClone(store.toRow('p', w)), created_at: AT }])); delay = () => 1; mode = () => 'ok'; most = 0; saves = []; live.forgetPlan(id); live.holdPlan(id, asStored(PLAN), true); off = live.onPlanInHand(id, (p: any[]) => { screen = p }) }
  const dayIn = (plan: any[], w: number, d: string) => plan.find(x => x.week_number === w).days.find((x: any) => x.day === d)
  const names = (plan: any[], w: number, d: string): string[] => dayIn(plan, w, d).exercises.map((e: any) => e.name)
  const differ = () => { const [a, b, c] = [print(storedPlan()), print(live.planInHand('p', [])), print(screen)]; return a === b && b === c ? null : a !== b ? `storage is not the plan in hand: weeks ${storedPlan().filter((w, i) => canon.canonical(w) !== canon.canonical(asStored(live.planInHand('p', []))[i])).map(w => w.week_number)}` : 'the screen is not the plan in hand' }
  const only = process.env.ONLY?.split(',').map(Number), section = (n: number) => !only || only.includes(n)

  // Reopened after a close (section 5): another process, the same storage and phone.
  if (process.argv[2] === 'reopen') {
    const s = JSON.parse(readFileSync(process.argv[3], 'utf8'))
    rows = new Map(s.rows); for (const [k, v] of s.box) box.set(k, v)
    const got = await store.restoreMesocycle('p'); live.holdPlan('p', got.weeks); const pill = store.hasKeptPlanWeeks()
    await store.sendKeptPlanWeeks('p')
    writeFileSync(process.argv[3], JSON.stringify({ drawn: names(got.weeks, s.w, s.d), same: print(storedPlan()) === print(live.planInHand('p', [])), pill, left: store.hasKeptPlanWeeks() }))
    finished = true
    return
  }

  const W = 5, DAYS = PLAN[W - 1].days.filter((d: any) => d.exercises.length > 3).map((d: any) => d.day)
  const removeRow = (plan: any[], day: string, i: number, scope = 'today') => edit.removeExerciseFromSession({ mesocycle: plan, profile, weekNumber: W, dayName: day, exIndex: i, scope }).mesocycle
  const saveScreen = (plan: any[], next: any[], scope = 'today') => store.saveScopedEdit('p', next, W, scope, { keepOffline: true, from: plan })

  if (section(1)) {
    say('\n1. Thirty seeded runs of everything at once, 0 to 3 s an answer')
    const bad: string[] = [], did: Record<string, number> = {}, late: string[] = []
    let moved = 0, redone = 0, notLanded = 0
    for (let seed = 1; seed <= Number(process.env.RUNS ?? 30); seed++) await quiet(async () => {
      open()
      const dice = seeded.seededRngFromKey(`run${seed}`), pick = <T,>(xs: T[]): T => xs[Math.floor(dice() * xs.length)], lat = seeded.seededRngFromKey(`lat${seed}`)
      delay = () => lat() * 30
      if (seed % 3 === 0) mode = () => (lat() < 0.25 ? pick<Mode>(['refuse', 'lost', 'landed-lost']) : 'ok')
      const now = () => live.planInHand('p', []), jobs: Promise<unknown>[] = []
      const said: { what: string; ok: () => boolean }[] = []
      const track = (what: string, f: () => Promise<unknown>) => { did[what] = (did[what] ?? 0) + 1; jobs.push(f().catch(e => { if (e?.name === 'PlanMoved') { moved++; return } if (e?.code === '23514' || /fetch/.test(String(e?.message))) return; bad.push(`run ${seed} ${what}: ${String(e?.stack ?? e).slice(0, 300)}`) })) }
      // Each change leaves something of its own that can be looked for at the end: a row nobody else touches, or a mark on the week.
      const KEEP = `Kept ${seed}`
      const act: Record<string, () => void> = {
        add: () => { const plan = now(), d = pick(DAYS as string[]), name = pick(['Lateral Raises', 'Hammer Curls', 'Face Pulls']); if (names(plan, W, d).includes(name)) return; track('add', async () => { const r = edit.addExerciseToSession({ mesocycle: plan, profile, weekNumber: W, dayName: d, entry: db.getExerciseEntry(name), load: null, scope: 'today' }); if (r.changed) await saveScreen(plan, r.mesocycle) }) },
        remove: () => { const plan = now(), d = pick(DAYS as string[]); if (names(plan, W, d).length < 4) return; track('remove', () => saveScreen(plan, removeRow(plan, d, names(plan, W, d).length - 1))) },
        sets: () => { const plan = now(), d = pick(DAYS as string[]); track('sets', () => saveScreen(plan, plan.map((w: any) => (w.week_number !== W ? w : { ...w, days: w.days.map((x: any) => (x.day !== d ? x : { ...x, exercises: x.exercises.map((e: any, i: number) => (i === 1 ? { ...e, sets: 1 + Math.floor(dice() * 6), sets_by_person: true } : e)) })) })))) },
        swap: () => { const plan = now(), d = pick(DAYS as string[]), i = 2 + Math.floor(dice() * 2), to = db.getExerciseEntry(pick(['Dumbbell Bench Press', 'Goblet Squats', 'Hammer Curls'])); if (!names(plan, W, d)[i] || names(plan, W, d).includes(to.name)) return; track('swap', () => swap.swapOnScreen({ profile, mesocycle: plan, weekNumber: W, dayName: d, exIndex: i, newExercise: to, scope: pick(['today', 'permanent']), planCreatedAt: AT, show: () => {} })) },
        shorten: () => { const plan = now(); track('shorten (coach)', () => live.onLatestPlan('p', plan, (p: any[]) => exec.executeSessionShorten(profile, p, { weekNumber: W, dayName: pick(DAYS as string[]), minutes: 30 }))) },
        ban: () => { const plan = now(), name = names(plan, W, pick(DAYS as string[]))[3]; if (name) track('ban (coach)', () => exec.executeExerciseBan(profile, plan, { exerciseName: name, sessionsAffected: 1 }, [], AT)) },
        undo: () => { const plan = now(), d = pick(DAYS as string[]); if (names(plan, W, d).length < 4) return; track('undo', async () => { const next = removeRow(plan, d, names(plan, W, d).length - 1); await saveScreen(plan, next); const rec = undo.recordScreenEdit(plan, next, W, 'today', 'x', Date.now()), after = now(); await undo.undoScreenEdit(rec, after, Date.now(), undo.saveWeeksFor('p', after)) }) },
        quick: () => { const d = pick(DAYS as string[]); for (let k = 0; k < 2; k++) { const plan = now(); if (names(plan, W, d).length < 4) return; track('two quick edits', () => saveScreen(plan, removeRow(plan, d, names(plan, W, d).length - 1))) } },
        rebuild: () => { const plan = now(); track('rebuild', () => live.onLatestPlan('p', plan, async (p: any[]) => { const r = await inval.rebuildFromCurrentWeek(profile, [], p, 9, adapt.untrainedPlanContext({ planCreatedAt: AT, today: '2026-11-02', moves: [] }), { seedKey: `s${seed}` }); if (r.ok) await store.saveMesocycle('p', r.mesocycle, AT, p) })) },
        note: () => { const mark = `his ${seed} ${jobs.length};`, w = pick([W, W + 1]); let saved = false; track('note (coach)', async () => { said.push({ what: `${mark} saved ${saved}`, ok: () => (storedPlan().find(x => x.week_number === w).coach_note ?? '').includes(mark) === saved }); await live.onLatestPlan('p', now(), async (p: any[]) => { const x = p.find((y: any) => y.week_number === w); await wait(delay()); await store.saveMesocycleWeek('p', { ...x, coach_note: `${x.coach_note ?? ''}|${mark}` }, p) }); saved = true }) },
        app: () => { const mark = `${KEEP} ${Object.keys(did).length} ${jobs.length}`, w = pick([W, W, W + 1, 9]); let tries = 0; track('the app\'s own', async () => { const r = await live.writeForApp('p', now(), { profile }, async (p: any[]) => { tries++; await wait(10 + delay()); return { next: p.map((x: any) => (x.week_number !== w ? x : { ...x, coach_note: `${x.coach_note ?? ''}|${mark}`, days: x.days.map((d: any) => ({ ...d, exercises: d.exercises.map((e: any) => (e.suggested_load_kg ? { ...e, suggested_load_kg: e.suggested_load_kg + 1 } : e)) })) })), value: 1 } }); if (tries > 1) redone++; if (!r.landed) notLanded++; said.push({ what: `${mark} landed ${r.landed}`, ok: () => (storedPlan().find(x => x.week_number === w).coach_note ?? '').includes(mark) === r.landed || w >= 9 }) }) },
      }
      const order = [...Object.keys(act), 'app', 'app', 'note', 'note']
      for (let k = 0; k < 9; k++) { act[pick(order)](); await wait(dice() * 25) }
      await Promise.all(jobs); await live.planSettled('p'); mode = () => 'ok'; await store.sendKeptPlanWeeks('p'); await live.planSettled('p')
      const d = differ(); if (d) bad.push(`run ${seed}: ${d}`)
      if (most > 1) late.push(`run ${seed}: ${most} saves at once`)
      for (const s of said) if (!s.ok()) bad.push(`run ${seed}: ${s.what}, and storage says otherwise`)
    })
    say(`      ${JSON.stringify(did)}; app writes worked out again ${redone}, not landed ${notLanded}; his refused before anything was touched ${moved}`)
    none('1a. storage, the plan in hand and the screen end the same; what said it saved or landed is there, and what did not is not', bad)
    none('1b. never two saves on their way at once', late)
    check('1c. ...and the runs reach every kind of change, and app writes that had to be worked out again', Object.keys(did).length >= 9 && redone > 5, [did, redone])
  }

  if (section(2)) {
    say('\n2. His edit against the app\'s own write, at every moment of it')
    const lost: string[] = [], half: string[] = []
    let landed = 0
    for (const at of [0, 5, 15, 30, 50]) for (const what of ['remove', 'swap', 'add']) await quiet(async () => {
      open(); delay = () => 20
      const d = DAYS[0], gone = names(PLAN, W, d).at(-1)!, before = live.planInHand('p', [])
      const app = live.writeForApp('p', before, { profile }, async (p: any[]) => { await wait(20); return { next: p.map((x: any) => (x.week_number !== W && x.week_number !== W + 1 ? x : { ...x, coach_note: 'app', days: x.days.map((y: any) => ({ ...y, exercises: y.exercises.map((e: any) => ({ ...e, rest: '77 seconds' })) })) })), value: 1 } })
      await wait(at)
      const plan = live.planInHand('p', [])
      const his = what === 'remove' ? saveScreen(plan, removeRow(plan, d, names(plan, W, d).length - 1)) : what === 'add' ? saveScreen(plan, edit.addExerciseToSession({ mesocycle: plan, profile, weekNumber: W, dayName: d, entry: db.getExerciseEntry('Hammer Curls'), load: null, scope: 'today' }).mesocycle)
        : swap.swapOnScreen({ profile, mesocycle: plan, weekNumber: W, dayName: d, exIndex: names(plan, W, d).length - 1, newExercise: db.getExerciseEntry('Hammer Curls'), scope: 'today', planCreatedAt: AT, show: () => {} })
      await his; const r = await app; await live.planSettled('p')
      const now = names(storedPlan(), W, d), s = storedPlan()
      if ((what !== 'add' && now.includes(gone)) || (what !== 'remove' && !now.includes('Hammer Curls')) || differ()) lost.push(`${what} at ${at}: ${now} ${differ()}`)
      if (r.landed) landed++
      const marked = [W, W + 1].map(n => s.find(x => x.week_number === n).coach_note === 'app')
      if (marked.some(m => m !== r.landed)) half.push(`${what} at ${at}: landed ${r.landed}, weeks ${marked}`)
    })
    none('2a. his change is in storage and on the screen, whenever he made it', lost)
    none('2b. the app\'s write is there whole when it says so, and not at all when it does not', half)
    check('2c. ...and it did land, worked out again on his plan', landed === 15, landed)
    await quiet(async () => {
      open(); delay = () => 15
      const order: string[] = [], d = DAYS[0], app = (n: number) => live.writeForApp('p', live.planInHand('p', []), { profile }, async (p: any[]) => ({ next: p.map((x: any) => (x.week_number === n ? { ...x, coach_note: 'app' } : x)), value: 1 })).then(() => order.push(`app ${n}`))
      const all = [app(9), app(10), app(11)]; await wait(3); const p = live.planInHand('p', []); all.push(saveScreen(p, removeRow(p, d, 3)).then(() => order.push('his')))
      await Promise.all(all)
      order.join() === 'app 9,his,app 10,app 11' ? check('2d. his goes ahead of the app\'s that are waiting', true) : check('2d. his goes ahead of the app\'s that are waiting', false, order)
    })
    await quiet(async () => {
      open(); let tries = 0
      const r = await live.writeForApp('p', live.planInHand('p', []), { profile }, async (p: any[]) => { tries++; const q = live.planInHand('p', []); await saveScreen(q, q.map((x: any) => (x.week_number === W ? { ...x, coach_note: `his ${tries}` } : x))); return { next: p.map((x: any) => (x.week_number === W ? { ...x, coach_note: 'app' } : x)), value: 1 } })
      check('2e. worked out three times at most, and then nothing of it is written', !r.landed && tries === 3 && storedPlan()[W - 1].coach_note === 'his 3' && !differ(), [r.landed, tries, storedPlan()[W - 1].coach_note])
    })
    await quiet(async () => {
      // A card of the coach's answers with a receipt, never a throw: refused because the plan moved, it is run again all the same.
      open(); delay = () => 5; const d = DAYS[0], last = names(PLAN, W, d).at(-1)!; let runs = 0
      const card = await live.onLatestPlan('p', live.planInHand('p', []), async (p: any[]) => { if (++runs === 1) { const q = live.planInHand('p', []); await saveScreen(q, removeRow(q, d, 0)) } return exec.executeExerciseRemove(profile, p, { weekNumber: W, dayName: d, exIndex: names(p, W, d).indexOf(last), exerciseName: last, scope: 'today' }) })
      await live.planSettled('p')
      check('2f. a card refused because the plan moved is run again on the newer one, and lands with his edit', runs === 2 && card.receipt.failed.length === 0 && !names(storedPlan(), W, d).includes(last) && names(storedPlan(), W, d).length === names(PLAN, W, d).length - 2 && !differ(), [runs, card.receipt, names(storedPlan(), W, d)])
    })
  }

  if (section(3)) {
    say('\n3. A save that fails')
    const d = DAYS[0]
    await quiet(async () => {
      for (const how of ['refuse', 'lost', 'landed-lost'] as Mode[]) {
        open(); mode = () => how; const plan = live.planInHand('p', []); let kept: any = null
        const next = removeRow(plan, d, 3), said = await store.saveScopedEdit('p', next, W, 'today', { from: plan }).then(() => 'saved', () => 'not saved'); mode = () => 'ok'; await live.planSettled('p')
        check(`3a. ${how}: it says it did not save, and storage, phone and screen are all as before`, said === 'not saved' && print(storedPlan()) === print(PLAN) && !differ(), [said, differ()])
        open(); mode = () => how; const p2 = live.planInHand('p', []); kept = await saveScreen(p2, removeRow(p2, d, 3)).catch(() => 'not saved')
        const held = live.planInHand('p', []); mode = () => 'ok'
        if (how === 'refuse') check('3b. refused on the Exercise screen: put back, nothing waiting', kept === 'not saved' && store.keptPlanWeeks('p').size === 0 && !differ(), [kept, differ()])
        else { const pill = store.hasKeptPlanWeeks(); await store.sendKeptPlanWeeks('p'); check(`3b. ${how} on the Exercise screen: kept, said to be waiting, and sent later`, kept === 'kept' && pill && !store.hasKeptPlanWeeks() && names(held, W, d).length === names(PLAN, W, d).length - 1 && !differ(), [kept, pill, differ()]) }
      }
    })
    await quiet(async () => {
      open(); delay = () => 20; let n = 0; mode = () => (n++ === 0 ? 'refuse' : 'ok')
      const a = live.planInHand('p', []), one = store.saveScopedEdit('p', removeRow(a, d, names(a, W, d).length - 1), W, 'today', { from: a }).then(() => 'saved', () => 'not saved')
      await wait(5); const b = live.planInHand('p', []), two = store.saveScopedEdit('p', removeRow(b, d, names(b, W, d).length - 1), W, 'today', { from: b }).then(() => 'saved', () => 'not saved')
      const said = [await one, await two]; await live.planSettled('p')
      check('3c. two quick edits of one day and the first save fails: the second takes both, and both say saved', said.join() === 'saved,saved' && names(storedPlan(), W, d).length === names(PLAN, W, d).length - 2 && !differ(), [said, names(storedPlan(), W, d), differ()])
      open(); mode = () => 'refuse'; const r = await live.writeForApp('p', live.planInHand('p', []), { profile }, async (p: any[]) => ({ next: p.map((x: any) => ({ ...x, coach_note: 'app' })), value: 1 })); mode = () => 'ok'
      check('3d. the app\'s own write that fails has not landed, and nothing shows', !r.landed && !!r.error && print(storedPlan()) === print(PLAN) && !differ())
      open(); const all = live.planInHand('p', []); await store.saveMesocycle('p', all.map((x: any) => ({ ...x, coach_note: 'x' })), AT, all)
      check('3e. a change of every week is one request', saves.length === 1 && saves[0].length === 16, saves)
      open(); const few = live.planInHand('p', []); await store.saveMesocycle('p', few.map((x: any) => (x.week_number === W ? { ...x, coach_note: 'x' } : structuredClone(x))), AT, few)
      check('3f. ...and only the weeks it changed are sent', JSON.stringify(saves) === `[[${W}]]`, saves)
    })
  }

  if (section(4)) {
    say('\n4. A plan read or replaced while something is on its way')
    const d = DAYS[0]
    await quiet(async () => {
      open(); delay = () => 25
      const read = store.restoreMesocycle('p'); await wait(5); const p = live.planInHand('p', []), his = store.saveScopedEdit('p', removeRow(p, d, 3), W, 'today', { from: p }); const got = await read
      check('4a. a read that began before his edit landed has it', names(got.weeks, W, d).length === names(PLAN, W, d).length - 1)
      live.holdPlan('p', got.weeks); await his; await live.planSettled('p'); check('4b. ...and nothing is lost by drawing it', !differ(), differ())
      // The new plan holds the very same days (started again), so nothing but its being new can tell the two apart.
      const forOld = (x: any[]) => ({ next: x.map((w: any) => ({ ...w, coach_note: 'for the old plan' })), value: 1 }), again: any[] = []
      for (const when of ['while it is worked out', 'while it waits its turn']) {
        open(); delay = () => 10; let asked = 0; const waits = when.includes('turn'), first = waits ? live.writeForApp('p', live.planInHand('p', []), { profile }, async (x: any[]) => ({ next: x.map((w: any) => (w.week_number === 2 ? { ...w, notes: 'z' } : w)), value: 1 })) : null
        const app = live.writeForApp('p', live.planInHand('p', []), { profile }, async (x: any[]) => { asked++; if (!waits) await wait(30); return forOld(x) }); await wait(2)
        await store.saveMesocycle('p', structuredClone(PLAN), '2026-12-01T00:00:00.000Z'); const r = await app; await first; await live.planSettled('p')
        if (r.landed || asked !== 1 || storedPlan().some(w => w.coach_note === 'for the old plan') || differ()) again.push([when, r.landed, asked, differ()])
      }
      none('4c. a new plan takes the old one\'s place: nothing worked out for the old one is written into it', again)
      const both = await exec.executeSessionShorten(profile, structuredClone(PLAN), { weekNumber: W, dayName: d, minutes: 30 }); check('4d. a plan nobody holds is still saved as given', both.receipt.failed.length === 0)
    })
  }

  if (section(5)) {
    say('\n5. The app closed while a save is on its way')
    const dir = mkdtempSync(join(tmpdir(), 'plan-queue-')), bad: string[] = []
    const d = DAYS[0], file = join(dir, 's.json')
    for (const landed of [false, true]) {
      await quiet(async () => {
        open(); delay = () => 1; mode = () => (landed ? 'landed-lost' : 'lost'); const p = live.planInHand('p', [])
        delay = () => 60; const his = saveScreen(p, removeRow(p, d, 3)); if (landed) await wait(70); else await wait(10)
        writeFileSync(file, JSON.stringify({ rows: [...rows], box: [...box], w: W, d })); await his.catch(() => {})
      })
      const out = spawnSync(process.execPath, [...process.execArgv, process.argv[1], 'reopen', file], { encoding: 'utf8' })
      const s = JSON.parse(readFileSync(file, 'utf8'))
      if (s.drawn?.length !== names(PLAN, W, d).length - 1 || !s.same || !s.pill || s.left) bad.push(`landed ${landed}: ${JSON.stringify(s).slice(0, 200)} ${out.stderr.slice(-300)}`)
    }
    rmSync(dir, { recursive: true, force: true })
    none('5a. his edit is there when he opens it again, landed or not, and it is sent', bad)
  }

  if (section(7)) {
    say('\n7. The app\'s own writes, the real ones, with an edit of his while they run')
    const [st, up, pv, cons] = await Promise.all(['plan-adaptations-store', 'plan-update', 'plan-version', 'block-consistency'].map(L)), RealDate = Date, at = RealDate.parse('2026-10-12T07:00:00Z')
    const today = '2026-10-12', ctx = adapt.untrainedPlanContext({ planCreatedAt: AT, today, moves: [] }), days = [6, 7, 8].flatMap(w => DAYS.map((dayName: string) => ({ weekNumber: w, dayName })))
    const clock = async (f: () => Promise<void>) => { globalThis.Date = class extends RealDate { constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(at) } static now() { return at + (RealDate.now() % 1e6) } } as any; try { await quiet(f) } finally { globalThis.Date = RealDate } }
    const out = (plan: any[], w: number, d: string, i: number) => edit.removeExerciseFromSession({ mesocycle: plan, profile, weekNumber: w, dayName: d, exIndex: i, scope: 'permanent' }).mesocycle
    await clock(async () => {
      const eased = await adapt.substituteForInjury({ mesocycle: PLAN, profile, injuryCode: 'knees', targetDays: days, exclusions: [], context: ctx }), touched = new Set(eased.changes.map((c: any) => `${c.weekNumber}|${c.dayName}`))
      const ended = async (his: number | null, how: Mode = 'ok') => {
        open(); const mine = asStored(eased.mesocycle); rows = new Map(mine.map(w => [w.week_number, { ...structuredClone(store.toRow('p', w)), created_at: AT }])); live.holdPlan('p', mine, true)
        row = { id: 'a1', profile_id: 'p', kind: 'injury', status: 'active', injury_code: 'knees', equipment_override: null, affected_week_numbers: [6, 7, 8], pre_image: { version: 2, days, changes: eased.changes }, starts_at: AT, expires_at: '2026-10-11T00:00:00Z', ended_at: null, created_at: AT }
        delay = () => 20; if (how !== 'ok') mode = () => how
        const d = DAYS[0], gone = names(mine, 6, d).at(-1)!, run = st.checkAndRevertExpiredAdaptations('p', { mesocycle: mine, isProtected: () => false, profile, exclusions: [], planCreatedAt: AT, readFailed: false, adaptations: [row] })
        let saved: any = null
        if (his != null) { await wait(his); const p = live.planInHand('p', []); saved = await store.saveScopedEdit('p', out(p, 6, d, names(p, 6, d).indexOf(gone)), 6, 'permanent', { keepOffline: true, from: p }) }
        const r = await run; await live.planSettled('p')
        // How many of the days it changed still hold an exercise that is not the plan's own.
        const left = eased.changes.filter((c: any) => names(storedPlan(), c.weekNumber, c.dayName).some((n: string) => !names(PLAN, c.weekNumber, c.dayName).includes(n))).length
        return { r, gone: !names(storedPlan(), 6, d).includes(gone), left, same: !differ(), status: row.status, saved }
      }
      const plain = await ended(null), bad: any[] = []
      check('7a. the fixture: an ease-off changed some days, and its ending puts them back and says so', touched.size > 2 && plain.left === 0 && plain.status === 'expired' && plain.r.messages.length === 1 && plain.same, [touched.size, plain.left, plain.status, plain.r.messages])
      for (const t of [0, 15, 30, 45, 60, 80]) { const x = await ended(t); if (!x.gone || x.left > 0 || !x.same || x.status !== 'expired') bad.push([t, x.gone, x.left, x.same, x.status]) }
      none('7b. an exercise he takes out while it ends stays out, and every day it had changed is back', bad)
      const failed = await ended(null, 'refuse'); mode = () => 'ok'
      // (As many as the ease-off left: a place on the sheet with nothing kind to the joint is emptied, and that day holds no name that is not the plan's own.)
      const held = eased.changes.filter((c: any) => names(asStored(eased.mesocycle), c.weekNumber, c.dayName).some((n: string) => !names(PLAN, c.weekNumber, c.dayName).includes(n))).length
      check('7c. it does not save: the ease-off is still running, nothing is said and nothing is half back', failed.status === 'active' && failed.r.messages.length === 0 && failed.left === held && failed.left > 0 && failed.same, [failed.status, failed.r.messages, failed.left])

      // He trains one of its days between the open's reading and the ending being worked out.
      open(); rows = new Map(asStored(eased.mesocycle).map(w => [w.week_number, { ...structuredClone(store.toRow('p', w)), created_at: AT }])); live.holdPlan('p', asStored(eased.mesocycle), true); row = { ...row, status: 'active', ended_at: null }
      const c0 = eased.changes[0], other = eased.changes.find((c: any) => c.weekNumber !== c0.weekNumber || c.dayName !== c0.dayName), easedDay = names(asStored(eased.mesocycle), c0.weekNumber, c0.dayName).join()
      await st.checkAndRevertExpiredAdaptations('p', { mesocycle: live.planInHand('p', []), isProtected: () => false, profile, exclusions: [], planCreatedAt: AT, readFailed: false, adaptations: [row], again: async () => ({ ...ctx, isProtected: (w: number, x: string) => w === c0.weekNumber && x === c0.dayName }) })
      check('7i. a day trained since the open read the log is left as he trained it, and the rest is put back', row.status === 'expired' && names(storedPlan(), c0.weekNumber, c0.dayName).join() === easedDay && names(storedPlan(), other.weekNumber, other.dayName).join() === names(PLAN, other.weekNumber, other.dayName).join(), [row.status, c0.weekNumber, c0.dayName])

      // Closed between the plan landing and the mark: the row is still running over a plan already put back.
      open(); await ended(null); const back = print(storedPlan()); row = { ...row, status: 'active', ended_at: null }; saves = []
      const mineNow = live.planInHand('p', []), twice = await st.checkAndRevertExpiredAdaptations('p', { mesocycle: mineNow, isProtected: () => false, profile, exclusions: [], planCreatedAt: AT, readFailed: false, adaptations: [row] })
      check('7g. closed before it was marked ended: the next open marks it, says it once, and changes nothing', row.status === 'expired' && twice.messages.length === 1 && saves.length === 0 && print(storedPlan()) === back, [row.status, twice.messages, saves])

      // Two tabs (or one start-up run twice) end it at the same moment.
      open(); rows = new Map(asStored(eased.mesocycle).map(w => [w.week_number, { ...structuredClone(store.toRow('p', w)), created_at: AT }])); live.holdPlan('p', asStored(eased.mesocycle), true); row = { ...row, status: 'active', ended_at: null }; delay = () => 20
      const both = await Promise.all([0, 1].map(() => st.checkAndRevertExpiredAdaptations('p', { mesocycle: live.planInHand('p', []), isProtected: () => false, profile, exclusions: [], planCreatedAt: AT, readFailed: false, adaptations: [{ ...row }] })))
      check('7h. ended twice at the same moment: one of them says so', both.flatMap((x: any) => x.messages).length === 1 && row.status === 'expired' && !differ(), both.map((x: any) => x.messages))

      // "Update my plan", changed under him as it is worked out.
      const old = asStored(PLAN).map(w => ({ ...w, days: w.days.map((d: any) => ({ ...d, engine_version: 1 })) })), shorter = { ...profile, session_duration_preference: '60-90' }
      const update = async (his: number | null) => {
        open(); rows = new Map(old.map(w => [w.week_number, { ...structuredClone(store.toRow('p', w)), created_at: AT }])); live.holdPlan('p', old, true); delay = () => 15
        const memory = { landing: null }, make = (plan: any[]) => up.makePlanUpdateController({ profile: shorter, mesocycle: plan, planCreatedAt: AT, exclusions: [], liveWeek: 6, today, paused: false, loadContext: async () => { await wait(20); return ctx }, save: (w: any, forApp: boolean) => store.saveMesocycle('p', w, AT, plan, forApp ? 'app' : 'his'), show: () => {}, memory })
        const run = live.onNewestPlan('p', old, { profile: shorter }, make, ['confirm', 'plan']).confirm(`plan-update:p:v${pv.PLAN_ENGINE_VERSION}:${today}`)
        const d = DAYS[0], gone = names(old, 6, d).at(-1)!
        if (his != null) { await wait(his); const p = live.planInHand('p', []), i = names(p, 6, d).indexOf(gone); if (i >= 0) await store.saveScopedEdit('p', out(p, 6, d, i), 6, 'permanent', { keepOffline: true, from: p }) }
        const r = await run; await live.planSettled('p')
        const s = storedPlan(), stamps = s.filter(w => w.week_number >= 6).flatMap(w => w.days.filter((x: any) => x.exercises.length > 0).map((x: any) => [w.week_number, x.day, x.engine_version, x.exercises.length]))
        return { r, s, same: !differ(), stamps, has: names(s, 6, d).includes(gone) }
      }
      const clean = await update(null), wrong: any[] = []
      check('7d. the fixture: an older plan, updated', clean.r.ok && clean.same && clean.stamps.every((x: any) => x[2] === pv.PLAN_ENGINE_VERSION), [clean.r, clean.stamps.slice(0, 4)])
      const thin = clean.stamps.reduce((a: number, x: any) => Math.min(a, x[3]), 99)
      for (const t of [0, 10, 25, 40]) { const x = await update(t); if (!x.r.ok || !x.same || !x.stamps.every((y: any) => y[2] === pv.PLAN_ENGINE_VERSION && y[3] >= thin - 2)) wrong.push([t, x.r, x.same, x.stamps.filter((y: any) => y[2] !== pv.PLAN_ENGINE_VERSION).slice(0, 3)]) }
      none('7e. changed while it is worked out, it is worked out again on his plan, and every day it stamps is a whole day of it', wrong)

      // A check that does not land marks nothing and says nothing.
      open(); mode = () => 'refuse'
      const hold = await cons.checkForConsistencyHold('p', live.planInHand('p', []), profile, AT, new RealDate('2026-10-05T07:00:00Z')); mode = () => 'ok'; const again = await cons.checkForConsistencyHold('p', live.planInHand('p', []), profile, AT, new RealDate('2026-10-05T07:00:00Z'))
      check('7f. a check whose save is refused says nothing and leaves no mark, and the next open does it', hold.messages.length === 0 && again.messages.length === 1 && !differ(), [hold.messages, again.messages])
    })
  }

  if (section(8)) {
    say('\n8. The review of 1 Jan 2027: who an app write is for, and what is left where when saves fail')
    const d = DAYS[0], [flag, session, clock8, screenSave] = await Promise.all(['red-flag', 'active-session-store', 'dev-clock', 'screen-session-save'].map(L))
    const mark = (p: any[], w: number, note: string) => p.map((x: any) => (x.week_number === w ? { ...x, coach_note: note } : x)), noteOf = (w: number) => storedPlan()[w - 1].coach_note
    const who = (o: any = {}) => ({ profile: { ...profile, ...o }, pool: { ...profile, ...o }, exclusions: [] })
    const later: any[] = [], ended: any[] = [], safety: any[] = []
    await quiet(async () => {
      for (const when of ['while it is worked out', 'while it waits its turn']) {
        // She ticks Pregnant; an ease-off lands; he starts today's session: worked out again, for the person as they are now.
        for (const [what, happens, sees] of [
          ['a due date', () => live.holdPerson('p', who({ health_conditions: ['pregnancy'], due_date: '2026-10-20' })), (w: any) => w.profile.due_date === '2026-10-20'],
          ['an ease-off', () => live.holdPerson('p', { ...who(), pool: { ...profile, injuries: ['knees'] } }), (w: any) => w.pool.injuries[0] === 'knees'],
          ['a ban', () => live.holdPerson('p', { ...who(), exclusions: ['Deadlifts'] }), (w: any) => w.exclusions[0] === 'Deadlifts'],
        ] as [string, () => void, (w: any) => boolean][]) {
          open(); live.holdPerson('p', who()); delay = () => 15
          const ahead = when.includes('turn') ? live.writeForApp('p', live.planInHand('p', []), { profile }, async (p: any[]) => ({ next: mark(p, 9, 'first'), value: 1 })) : null, handed: any[] = []
          const app = live.writeForApp('p', live.planInHand('p', []), { profile }, async (p: any[], w: any) => { handed.push(w); if (!ahead) await wait(15); return { next: mark(p, 2, sees(w) ? 'new' : 'old'), value: 1 } })
          await wait(4); happens(); const r = await app; await ahead; await live.planSettled('p')
          if (!r.landed || handed.length !== 2 || sees(handed[0]) || noteOf(2) !== 'new' || differ()) later.push([what, when, r.landed, handed.length, noteOf(2)])
        }
        // A red flag, or the GP question answered yes: nothing of it is written.
        for (const [what, happens] of [['a red flag', () => flag.writeRedFlag('p', flag.redFlagStateAt(Date.now()))], ['a GP hold', () => live.holdPerson('p', who({ health_symptoms: ['chest_pain'], health_symptoms_on: '2026-10-01' }))]] as [string, () => void][]) {
          open(); live.holdPerson('p', who()); delay = () => 15
          const ahead = when.includes('turn') ? live.writeForApp('p', live.planInHand('p', []), { profile }, async (p: any[]) => ({ next: mark(p, 9, 'first'), value: 1 })) : null
          const app = live.writeForApp('p', live.planInHand('p', []), { profile }, async (p: any[]) => { if (!ahead) await wait(15); return { next: mark(p, 2, 'raised'), value: 1 } })
          await wait(4); happens(); const r = await app; await ahead; await live.planSettled('p')
          if (r.landed || noteOf(2) === 'raised' || differ()) ended.push([what, when, r.landed, noteOf(2)])
        }
      }
      // The silent safety fix takes the other road (onNewestPlan, saved as the app's).
      open(); live.holdPerson('p', who()); delay = () => 5; const built: any[] = []
      const fix = live.onNewestPlan('p', live.planInHand('p', []), { profile }, (plan: any[], w: any) => ({ run: async () => { built.push(w.profile.due_date ?? 'none'); await wait(15); await store.saveMesocycle('p', mark(plan, 2, w.profile.due_date ?? 'none'), AT, plan, 'app') } }), ['run']).run()
      await wait(4); live.holdPerson('p', who({ health_conditions: ['pregnancy'], due_date: '2026-10-20' })); await fix; await live.planSettled('p')
      if (built.join() !== 'none,2026-10-20' || noteOf(2) !== '2026-10-20' || differ()) safety.push([built, noteOf(2)])
      live.holdPerson('p', who())
    })
    none('8a. a due date, an ease-off or a ban that lands while the app is working: worked out again, for the person as they are now', later)
    none('8b. a red flag or a GP hold meanwhile: nothing of it is written', ended)
    none('8c. the silent safety fix, the same', safety)
    await quiet(async () => {
      open(); delay = () => 15; let tries = 0
      const app = live.writeForApp('p', live.planInHand('p', []), { profile }, async (p: any[]) => { tries++; await wait(15); return { next: mark(p, 2, 'x'), value: 1 } })
      await wait(4); session.saveActiveSessionRecord({ profileId: 'p', date: clock8.getLocalDateString(clock8.getAppNow('p')), status: 'running' })
      await app; check('8d. he starts today\'s session meanwhile: worked out again', tries === 2, tries)
    })

    await quiet(async () => {
      // The signal goes with the app's own save on its way; he edits another day of that week.
      open(); delay = () => 30; mode = () => 'lost'
      const app = live.writeForApp('p', live.planInHand('p', []), { profile }, async (p: any[]) => ({ next: mark(p, W, 'app'), value: 1 })); await wait(5)
      const p = live.planInHand('p', []), his = saveScreen(p, removeRow(p, d, 3)), r = await app, atOnce = store.keptPlanWeeks('p').get(W), said = await his; await live.planSettled('p')
      const phone = store.keptPlanWeeks('p').get(W), pill = store.hasKeptPlanWeeks(); mode = () => 'ok'; await store.sendKeptPlanWeeks('p'); await live.planSettled('p')
      check('8e. no signal, and the app\'s save on the same week fails first: his edit is on the phone, without the app\'s, and is sent later', said === 'kept' && !r.landed && pill && names([phone], W, d).length === names(PLAN, W, d).length - 1 && phone.coach_note !== 'app' && atOnce && atOnce.coach_note !== 'app' && names([atOnce], W, d).length === names([phone], W, d).length && names(storedPlan(), W, d).length === names(PLAN, W, d).length - 1 && !differ(), [said, r.landed, pill, !!phone, differ()])
      // One kept with no signal, then a coach's card on that week is refused: the kept one stays, alone.
      open(); mode = () => 'lost'; const a = live.planInHand('p', []); await saveScreen(a, removeRow(a, d, 3)); mode = () => 'refuse'
      const b = live.planInHand('p', []), two = await store.saveScopedEdit('p', mark(b, W, 'card'), W, 'today', { from: b }).then(() => 'saved', () => 'not saved'), c = live.planInHand('p', []), three = await saveScreen(c, mark(c, W, 'again')).catch(() => 'not saved')
      const left = store.keptPlanWeeks('p').get(W); mode = () => 'ok'; await store.sendKeptPlanWeeks('p')
      check('8f. kept with no signal, and two later changes of that week refused: the kept one is still there, alone, and is sent', two === 'not saved' && three === 'not saved' && left?.coach_note == null === (PLAN[W - 1].coach_note == null) && left?.coach_note === asStored(PLAN)[W - 1].coach_note && names(storedPlan(), W, d).length === names(PLAN, W, d).length - 1 && !differ(), [two, three, left?.coach_note, differ()])
      // Two edits of one week, one after the other, and only the second refused.
      open(); delay = () => 20; let n = 0; mode = () => (n++ < 2 ? 'ok' : 'refuse'); const at = (w: number, text: string) => { const x = live.planInHand('p', []); return store.saveScopedEdit('p', text === 'day' ? removeRow(x, d, 3) : mark(x, w, text), w, 'today', { from: x }).then(() => 'saved', () => 'not saved') }
      const all = await Promise.all([at(1, 'one'), at(W, 'two'), at(W, 'day')]); await live.planSettled('p'); mode = () => 'ok'
      check('8g. a second edit of the week that is refused is in storage nowhere', all.join() === 'saved,saved,not saved' && noteOf(W) === 'two' && names(storedPlan(), W, d).length === names(PLAN, W, d).length && !differ(), [all, differ()])
      // Three of one field: the first lands as it was asked, whatever is waiting behind it.
      open(); delay = () => 20; n = 0; mode = () => (n++ < 2 ? 'ok' : 'refuse'); const three8 = (await Promise.all([at(1, 'ahead'), at(W, 'one'), at(W, 'two'), at(W, 'three')])).slice(1); await live.planSettled('p'); mode = () => 'ok'
      check('8m. three changes of one thing and the last two refused: the first is what is stored', three8.join() === 'saved,not saved,not saved' && noteOf(W) === 'one' && !differ(), [three8, noteOf(W)])
      // It landed but the answer was lost, and so was the first try at putting storage right.
      open(); n = 0; delay = () => 5; mode = () => (['landed-lost', 'lost', 'refuse'] as Mode[])[n++] ?? 'ok'; const lost8 = await at(W, 'landed, no answer'); await live.planSettled('p'); mode = () => 'ok'
      check('8n. a save that landed with its answer lost: storage is put right, also when the first two tries at it fail', lost8 === 'not saved' && noteOf(W) === asStored(PLAN)[W - 1].coach_note && !differ(), [lost8, noteOf(W)])
      open(); n = 0; delay = () => 20; mode = () => (['ok', 'landed-lost', 'refuse'] as Mode[])[n++] ?? 'ok'; const took8 = (await Promise.all([at(1, 'ahead'), at(W, 'no answer'), at(W, 'takes it on')])).slice(1); await live.planSettled('p'); mode = () => 'ok'
      check('8o. ...also when the edit that took it on is refused', took8.join() === 'not saved,not saved' && noteOf(W) === asStored(PLAN)[W - 1].coach_note && !differ(), [took8, noteOf(W)])
      // The same change asked for twice, and the first save of it refused.
      open(); delay = () => 20; n = 0; mode = () => (n++ === 0 ? 'refuse' : 'ok'); const same = () => live.writeForApp('p', live.planInHand('p', []), { profile }, async (x: any[]) => ({ next: mark(x, 2, 'same'), value: 1 }))
      const first = same(); await wait(8); const second = await same(), one = await first
      check('8h. nothing left to change because another save is doing it: it lands when that does, and is done again when that fails', !one.landed && second.landed && noteOf(2) === 'same' && !differ(), [one.landed, second.landed, noteOf(2)])
      open(); delay = () => 20; mode = () => 'refuse'; const x1 = same(); await wait(8); const x2 = await same(); await x1; mode = () => 'ok'
      check('8i. ...and has not landed when neither does', !x2.landed && noteOf(2) !== 'same', x2.landed)
      // Add, remove and move, from a screen drawn a moment ago.
      open(); const drawn = live.planInHand('p', []); await store.saveScopedEdit('p', removeRow(drawn, d, 1), W, 'today', { from: drawn })
      const gone = names(PLAN, W, d).at(-1)!, said9 = await screenSave.saveScreenSessionEdit({ profileId: 'p', before: drawn, edit: (q: any[]) => edit.removeExerciseFromSession({ mesocycle: q, profile, weekNumber: W, dayName: d, exIndex: live.rowNow(drawn, q, W, d, names(drawn, W, d).length - 1), scope: 'today' }), weekNumber: W, scope: 'today', undoText: 'x' })
      check('8j. taking one out from a screen drawn before the last change is done on the plan as it is', said9 === null && !names(storedPlan(), W, d).includes(gone) && names(storedPlan(), W, d).length === names(PLAN, W, d).length - 2 && !differ(), [said9, names(storedPlan(), W, d)])
    })
    await quiet(async () => {
      // (Real seconds: a whole plan that takes longer than one week is allowed, and a tidy-up that never answers.)
      const rowsOf = (p: any[]) => p.map(w => store.toRow('p', w)); open(); delay = () => 6400; const whole = live.planInHand('p', []), slow = store.saveMesocycle('p', whole.map((x: any) => ({ ...x, coach_note: 'all' })), AT, whole).then(() => 'saved', () => 'not saved')
      const one = store.sendingMs(rowsOf([PLAN[0]])), sixteen = store.sendingMs(rowsOf(PLAN))
      check('8k. a whole plan is given longer than one week, and lands when it takes it', one < 1000 && sixteen > 8000 && await slow === 'saved' && noteOf(16) === 'all', [one, sixteen])
      open(); hang = true; const began = Date.now(), np = store.saveMesocycle('p', structuredClone(PLAN).slice(0, 15), '2026-12-01T00:00:00.000Z').then(() => 'saved', () => 'not saved'), p = live.planInHand('p', [])
      const said = await Promise.race([np.then(async () => { const q = live.planInHand('p', []); return saveScreen(q, removeRow(q, d, 3)) }), wait(30_000).then(() => 'still waiting')]); hang = false
      check('8l. the old plan\'s last weeks are never cleared away (no answer): the next save still goes', said === 'saved' && !!p && Date.now() - began < 12_000, [said, Date.now() - began])
    })
  }

  if (section(9)) {
    say('\n9. The re-review of 1 Jan 2027')
    const d = DAYS[0], [clock9, logs, daily, borrowed] = await Promise.all(['dev-clock', 'set-log-store', 'daily-tracking', 'borrowed-day'].map(L))
    const mark = (p: any[], w: number, note: string) => p.map((x: any) => (x.week_number === w ? { ...x, coach_note: note } : x)), noteOf = (w: number) => storedPlan()[w - 1].coach_note
    await quiet(async () => {
      // Closed within a moment of an edit made with no signal: the phone's own copy of the plan is older than the edit.
      open(); mode = () => 'lost'; const p = live.planInHand('p', []); await saveScreen(p, removeRow(p, d, 3)); mode = () => 'ok'
      live.forgetPlan('p'); live.holdPlan('p', asStored(PLAN)); const seen = names(screen, W, d).length; await store.sendKeptPlanWeeks('p')
      check('9a. opened again on a copy of the plan older than the edit: the screen has it, and it is what is sent', seen === names(PLAN, W, d).length - 1 && names(storedPlan(), W, d).length === seen && !store.hasKeptPlanWeeks() && !differ(), [seen, names(storedPlan(), W, d).length, differ()])
      // Kept by another window, while this one holds the plan as it was.
      open(); box.set('fitplan_plan_pending_v1', JSON.stringify({ [`p|${W}`]: { profileId: 'p', week: removeRow(asStored(PLAN), d, 3)[W - 1], keptAt: AT } })); await store.sendKeptPlanWeeks('p')
      check('9b. kept by another window: the plan in hand takes it before it is sent', names(storedPlan(), W, d).length === names(PLAN, W, d).length - 1 && !differ(), differ())
      // Kept, and then saved with a later change of his while a third waits: the copy on the phone is done with.
      open(); mode = () => 'lost'; const k = live.planInHand('p', []); await saveScreen(k, mark(k, W, 'kept')); let n = 0; delay = () => 20; mode = () => (n++ < 2 ? 'ok' : 'refuse')
      const at = (w: number, text: string) => { const x = live.planInHand('p', []); return store.saveScopedEdit('p', text === 'day' ? removeRow(x, d, 3) : mark(x, w, text), w, 'today', { from: x }).then(() => 'saved', () => 'not saved') }
      const three9 = [at(1, 'ahead'), at(W, 'later'), at(W, 'day')]; await three9[1]; const then9 = store.keptPlanWeeks('p').size, said = await Promise.all(three9); await live.planSettled('p'); mode = () => 'ok'; await store.sendKeptPlanWeeks('p')
      check('9c. an older kept copy never comes back over a later change that was saved', said.join() === 'saved,saved,not saved' && noteOf(W) === 'later' && then9 === 0 && store.keptPlanWeeks('p').size === 0 && !differ(), [said, noteOf(W), then9, store.keptPlanWeeks('p').size])
    })
    await quiet(async () => {
      const today = clock9.getLocalDateString(clock9.getAppNow('p')), set = (name: string, n: number) => logs.saveSet({ userId: 'p', sessionId: 's9', date: today, exerciseId: name, exerciseName: name, setNumber: n, weightKg: 20, reps: 8, repsCompleted: 8 })
      await set('Goblet Squats', 1); const wrong: any[] = []
      for (const [what, happens, want] of [
        ['nothing', async () => {}, 1],
        ['another lift logged, with one there already', () => set('Dumbbell Rows', 1), 2],
        ['a day moved', () => daily.setSessionMove('p', '2026-09-09', today), 2],
        ['a day swapped for an activity', () => daily.setSwappedForActivity('p', today, 'Tennis'), 2],
        ['a rest day', () => daily.setDeliberateRest('p', today, true), 2],
        ['a missed day', () => daily.setMarkedMissed('p', today, true), 2],
        ['another day\'s session trained today', async () => borrowed.writeBorrowedDay('p', today, 'Friday'), 2],
      ] as [string, () => Promise<unknown>, number][]) {
        let tries = 0; const plan = asStored(PLAN); live.forgetPlan('p'); live.holdPlan('p', plan, true); delay = () => 1; mode = () => 'ok'
        const app = live.writeForApp('p', plan, { profile }, async (p: any[]) => { tries++; await wait(25); return { next: mark(p, 2, `n${Math.random()}`), value: 1 } }); await wait(5); await happens(); const r = await app
        if (tries !== want || !r.landed) wrong.push([what, tries, r.landed])
      }
      none('9d. what he logged today, or which session today is, changes while the app is working: worked out again (and not when nothing has)', wrong)
    })
    await quiet(async () => {
      // (Real seconds.) The app's save of the whole plan takes nine; his edit is made just after it left.
      open(); let n = 0; delay = () => (n++ === 0 ? 9000 : 1); const all = live.planInHand('p', []), app = live.writeForApp('p', all, { profile }, async (p: any[]) => ({ next: p.map((x: any) => ({ ...x, coach_note: 'app' })), value: 1 })); await wait(50)
      const p = live.planInHand('p', []), began = Date.now(), said = await saveScreen(p, removeRow(p, d, 3)), took = Date.now() - began, pill = store.hasKeptPlanWeeks(); const r = await app; await live.planSettled('p')
      check('9e. behind a slow save of the app\'s, his edit is answered in six seconds: kept, and then sent in its turn', said === 'kept' && took < 7000 && pill && r.landed && names(storedPlan(), W, d).length === names(PLAN, W, d).length - 1 && store.keptPlanWeeks('p').size === 0 && !differ(), [said, took, pill, r.landed, differ()])
    })
  }

  if (section(10)) {
    say('\n10. The plan in hand is not what storage holds (walks drawn over his lifting while he waits for a GP)')
    await quiet(async () => {
      open(); const read = asStored(PLAN), walks = read.map((w: any) => (w.week_number > 2 ? { ...w, coach_note: 'walks' } : w))
      live.forgetPlan('p'); live.holdPlan('p', walks, false, read)
      const p = live.planInHand('p', []), noted = () => storedPlan().filter((w: any) => w.coach_note === 'walks').length
      mode = () => 'refuse'; const said = await store.saveMesocycle('p', p, AT, p).then(() => 'saved', () => 'refused'), before = noted()
      mode = () => 'ok'; await store.saveMesocycle('p', live.planInHand('p', []), AT, live.planInHand('p', []))
      check('10a. the save that changes nothing in hand still sends what storage does not have, and a refusal leaves it owed', said === 'refused' && before === 0 && noted() === walks.length - 2 && !differ(), [said, before, noted()])
      saves = []; await store.saveMesocycle('p', live.planInHand('p', []), AT, live.planInHand('p', []))
      check('10b. ...once: after it has landed there is nothing to send', saves.length === 0, saves)
    })
  }

  if (section(6)) {
    say('\n6. No other road to the plan (source)')
    const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1')
    const files = (dir: string): string[] => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []))
    const all = files('src').map(f => [f, strip(readFileSync(join(ROOT, f), 'utf8'))] as const)
    none('6a. one file writes the plan\'s table, and only from the queue', all.filter(([f, s]) => /from\(\s*['"]mesocycle_weeks['"]\s*\)/.test(s) && f !== 'src/lib/mesocycle-persistence.ts').map(([f]) => f))
    const store6 = all.find(([f]) => f === 'src/lib/mesocycle-persistence.ts')![1], sender = store6.slice(store6.indexOf('async function sendToStore'), store6.indexOf('connectPlanStore({'))
    check('6b. ...its one upsert is the queue\'s send', (store6.match(/\.upsert\(/g) ?? []).length === 1 && /\.upsert\(/.test(sender) && (store6.match(/sendToStore/g) ?? []).length === 2)
    // Every save says what it was worked out from. Without: a plan that is new, or an Undo of whole weeks already checked against the plan as it is.
    const bare: string[] = [], CALL = /\b(saveMesocycle|saveMesocycleWeek|saveScopedEdit|saveWeeks)\(/g
    for (const [f, s] of all) if (!/mesocycle-persistence|plan-live/.test(f)) for (const m of s.matchAll(CALL)) {
      let i = m.index! + m[0].length, depth = 1; const args: string[] = ['']
      for (; depth > 0; i++) { const c = s[i]; if ('([{'.includes(c)) depth++; if (')]}'.includes(c)) depth--; if (depth === 1 && c === ',') args.push(''); else if (depth > 0) args[args.length - 1] += c }
      const says = m[1] === 'saveMesocycle' ? args.length >= 4 : m[1] === 'saveScopedEdit' ? /\bfrom\b/.test(args.at(-1)!) : args.length >= 3
      if (!says) bare.push(`${f}: ${m[1]}(${args.join(',').trim().slice(0, 80)})`)
    }
    // (A plan made new, and the two one-day Undos, which put a week he still sees as the card left it back whole.)
    const NEW = [/App\.tsx: saveMesocycle\(data\.id, mesocycleData/, /App\.tsx: saveMesocycle\(profile\.id, weeks, bornAt/, /pending-action-executor\.ts: saveMesocycleWeek\(profileId, now \? \{ \.\.\.now, days: week\.days \} : week\)/, /pending-action-executor\.ts: saveWeeks\(profileId, preImage\.filter/]
    none('6c. every edit says which plan it was worked out from', bare.filter(b => !NEW.some(r => r.test(b))))
    const app = all.find(([f]) => f === 'src/App.tsx')![1]
    check('6d. App draws the plan in hand, and says which it is when it reads one', /return onPlanInHand\(id, setMesocycle\)/.test(app) && /holdPlan\(savedProfile\.id, restoredMesocycle, false, weeksAsStored\)/.test(app) && !/setMesocycle\(prev/.test(app))
    // What a write of the app's works from is the person it is handed: never the profile, pool or bans its caller happened to hold.
    const own: string[] = []; let found = 0
    for (const [f, s] of all) if (f !== 'src/lib/plan-live.ts') for (const m of s.matchAll(/writeForApp\(/g)) {
      let i = m.index! + m[0].length, depth = 1; const args: string[] = ['']
      for (; depth > 0; i++) { const c = s[i]; if ('([{'.includes(c)) depth++; if (')]}'.includes(c)) depth--; if (depth === 1 && c === ',') args.push(''); else if (depth > 0) args[args.length - 1] += c }
      found++; const work = args[3] ?? ''
      if (/(?<![.\w])(?:profile|poolProfile|restoredProfile|exclusions|effectiveExclusions)\b(?!\s*:)/.test(work)) own.push(`${f}: ${work.trim().slice(0, 160)}`)
    }
    check(`6f. ...and every one of them for the person it is handed (${found})`, found >= 8 && own.length === 0, [found, own])
    const back = app.slice(app.indexOf('const wrote = await writeForApp('), app.indexOf('const wrote = await writeForApp(') + 1200)
    check('6g. the first session back asks which session is today\'s each time it is worked out', /await sessionTrainedOn\(id, sweepToday, createdAt, plan\.length\)/.test(back) && (app.match(/await sessionTrainedOn\(/g) ?? []).length === 1)
    none('6e. the app\'s own checks write as the app', ['block-review', 'block-consistency', 'ceiling-reconcile', 'calibration-anchor', 'reforecast', 'plan-adaptations-store'].filter(f => !/writeForApp\(/.test(all.find(([x]) => x === `src/lib/${f}.ts`)![1])))
  }

  say(`\n${ran} checks ran, ${failures} failed`)
  finished = true
  if (failures > 0) process.exit(1)
  process.exit(0)
})()
