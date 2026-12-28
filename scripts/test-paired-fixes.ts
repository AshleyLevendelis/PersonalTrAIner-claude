// ---------------------------------------------------------------------------
// THE PAIRED MARK'S FAULTS (28 Dec 2026, docs/plans/paired-mark-2026-12-28.md). Two assessors marked the same invented people's plans on
// the version of 24 Dec and the live one, blind; each fault they confirmed is a section here, on their own people and seeds and
// on more. Every person is invented.
//   TREE=/path/to/an/older/checkout npx tsx scripts/test-paired-fixes.ts   shows the faults on that tree.
// ---------------------------------------------------------------------------
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

const ROOT = process.env.TREE ?? join(dirname(fileURLToPath(import.meta.url)), '..')
const AT = '2026-09-07T08:00:00.000Z', DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const on = (mask: string) => DAYS.map((day, k) => ({ day, available: mask[k] === '1' }))
const person = (mask: string, o: any = {}) => ({
  age: 35, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'light', preferred_time: 'morning', start_preference: 'train', workout_split_preference: 'ai_recommendation',
  dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', created_at: AT,
  fitness_goal: 'hypertrophy', training_experience: 'beginner', equipment_access: 'full_gym', training_style: 'hybrid', injuries: [], health_conditions: [], session_duration_preference: '45-60', training_days: on(mask), ...o,
}) as any
const F = { gender: 'female' }
// The clock stands where the change is made: the roads read the live week off today.
const RealDate = Date
let now = Date.parse(AT)
globalThis.Date = class extends RealDate { constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(now) } static now() { return now } } as any

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` ... ${JSON.stringify(detail).slice(0, 1200)}` : ''}`) }
}
const none = (name: string, bad: unknown[]) => check(name, bad.length === 0, [bad.length, ...bad.slice(0, 8)])
const quiet = async (f: () => any): Promise<any> => {
  const kinds = ['log', 'warn', 'info', 'debug'] as const, was = kinds.map(k => console[k])
  for (const k of kinds) console[k] = () => {}
  try { return await f() } finally { kinds.forEach((k, i) => { console[k] = was[i] }) }
}

void (async () => {
  const only = process.env.ONLY?.split(',').map(Number)
  const run = (n: number) => !only || only.includes(n)
  const [plan, seeded, db, load, rebuild, adapt, health, preg, hold] = await Promise.all(
    ['exercise-plan', 'seeded-random', 'exercise-db', 'load-prescription', 'plan-invalidation', 'plan-adaptations', 'health-conditions', 'pregnancy-rules', 'plan-guard'].map(m => import(join(ROOT, 'src/lib', `${m}.ts`))))
  const entry = (n: string) => db.getExerciseEntry(n)
  const today = (w: number, d = 0) => new Date(Date.parse(AT) + ((w - 1) * 7 + d) * 864e5).toISOString().slice(0, 10)
  const kept = new Map<string, any>()
  const build = async (p: any, seed: string): Promise<any[]> => {
    const k = `${seed}|${JSON.stringify(p)}`
    if (!kept.has(k)) kept.set(k, await quiet(() => { plan.setRandomSource(seeded.seededRngFromKey(`paired|${seed}`)); try { return plan.generateMesocycle(structuredClone(p), plan.generateExercisePlan(structuredClone(p), []).plan, [], undefined, AT) } finally { plan.resetRandomSource() } }))
    return structuredClone(kept.get(k))
  }
  const context = (w: number) => adapt.untrainedPlanContext({ planCreatedAt: AT, today: today(w), moves: [] })
  /** Down the rebuild road from week `w`, as Profile's offer runs it. */
  const after = async (p0: any, seed: string, w: number, change: any): Promise<{ was: any[]; now: any[]; p: any }> => {
    now = Date.parse(AT); const was = await build(p0, seed); now = Date.parse(`${today(w)}T12:00:00Z`)
    const p = { ...p0, ...change }, cause = rebuild.detectPlanInvalidation(p0, change)
    const r = await quiet(() => rebuild.rebuildFromCurrentWeek(p, [], structuredClone(was), w, context(w), { seedKey: `paired${seed}`, ...rebuild.rebuildKeepFor(p, cause) }))
    now = Date.parse(AT)
    if (!r.ok) throw new Error(r.error)
    return { was, now: r.mesocycle, p }
  }
  type Row = { w: any; d: any; e: any; x: any }
  const rows = (m: any[], keep: (r: Row) => boolean = () => true): Row[] => m.flatMap(w => w.days.flatMap((d: any) => d.exercises.map((e: any) => ({ w, d, e, x: entry(e.name) })))).filter((r: Row) => r.x && r.x.mechanics_tier !== 'primer' && r.x.mechanics_tier !== 'cardio' && keep(r))
  const said = (r: Row) => `w${r.w.week_number} ${r.d.day.slice(0, 3)} ${r.e.name} ${r.e.sets}x${r.e.reps} @${r.e.suggested_load_kg ?? '-'} ${r.e.intensity}`
  const reps = (e: any): [number, number] | null => { const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(String(e.reps)); return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null }
  const rpe = (e: any): number => { const m = /(\d+)(?:-(\d+))?/.exec(e.intensity ?? ''); return m ? (Number(m[1]) + Number(m[2] ?? m[1])) / 2 : 0 }
  /** Epley, reps to failure: written out here, so a change to the app's own curve cannot move both sides. */
  const share = (repsToFailure: number) => 1 / (1 + (repsToFailure - 1) / 30)
  /** The max a number given at setup stands for: ten reps with two left. */
  const maxOf = (kg: number) => kg / share(12)
  const step = (e: any) => load.smallestStepKg(entry(e.name))
  const isCompound = (r: Row) => /_compound$/.test(r.x.mechanics_tier) && r.e.suggested_load_kg > 0

  const CAL = person('1101100', { age: 34, weight_kg: 90, height_cm: 180, activity_level: 'moderate', fitness_goal: 'functional', training_experience: 'advanced', session_duration_preference: '90+', recovery_capacity: 'high', known_squat_kg: 140, known_bench_kg: 100, known_deadlift_kg: 170, skip_calibration_week: true })
  const MAX = person('1101000', { age: 28, weight_kg: 98, height_cm: 186, activity_level: 'moderate', fitness_goal: 'functional', training_experience: 'advanced', session_duration_preference: '60-90', known_squat_kg: 150, known_bench_kg: 110, known_deadlift_kg: 180, skip_calibration_week: true })
  const NOV = person('1010100', { age: 30, training_experience: 'novice', known_squat_kg: 60, known_bench_kg: 50, known_deadlift_kg: 80, skip_calibration_week: true })
  const LIFTS: [RegExp, string][] = [[/^(Barbell Squats)$/, 'known_squat_kg'], [/^Barbell Bench Press$/, 'known_bench_kg'], [/^(Deadlifts|Trap Bar Deadlift|Sumo Deadlift)$/, 'known_deadlift_kg']]
  const statedMax = (p: any, name: string) => { const l = LIFTS.find(([re]) => re.test(name)); return l && p[l[1]] ? maxOf(p[l[1]]) : null }

  if (run(1)) {
    console.log('\n1. High blood pressure, a heart condition or diabetes: three to four reps left on every loaded compound')
    const over: string[] = [], label: string[] = []
    let seen = 0
    for (const c of ['high_blood_pressure', 'heart_condition', 'diabetes']) for (const p0 of [CAL, NOV]) for (const s of ['s1', 's2']) {
      const p = { ...p0, health_conditions: [c] }
      const roads = [await build(p, s), (await after(p0, s, 5, { health_conditions: [c] })).now.filter((w: any) => w.week_number >= 5)]
      for (const m of roads) for (const r of rows(m, r => isCompound(r) && !r.w.is_deload)) {
        if (rpe(r.e) > 6.5) label.push(said(r))
        const max = statedMax(p, r.e.name), n = reps(r.e)
        if (max == null || !n) continue
        seen++
        if (r.e.suggested_load_kg > max * share((n[0] + n[1]) / 2 + 4) + step(r.e) / 2 + 1e-6) over.push(`${c} ${s} ${said(r)}`)
      }
    }
    none(`1a. of ${seen} rows of the lifts he gave a weight for, none is over his own max at its reps plus four, new plan and tick made in week 5`, over)
    check('1b. ...and the fixture reaches them', seen > 200, seen)
    none('1c. no loaded compound says harder than RPE 6-7', label)
    // Without a stated weight: the app's own estimate is the max, read here from an unticked twin.
    const plain = person('1101100', { age: 45, weight_kg: 95, training_experience: 'intermediate', session_duration_preference: '60-90' }), tick = { ...plain, health_conditions: ['high_blood_pressure'] }
    const tableOver: string[] = []
    let bound = 0
    for (const s of ['s1', 's2', 's3']) for (const r of rows(await build(tick, s), r => isCompound(r) && !r.w.is_deload && !r.w.isCalibrationWeek && r.e.prescription_type !== 'distance_load')) {
      const n = reps(r.e); if (!n) continue
      const free = load.prescribeLoad(r.x, plain, { targetRpeLabel: r.e.intensity, repRangeLabel: r.e.reps }).starting_weight_kg
      const mid = (n[0] + n[1]) / 2, most = free * share(mid + 4) / share(mid + 10 - rpe(r.e))
      if (rpe(r.e) > 6) bound++
      if (r.e.suggested_load_kg > most + step(r.e) + 1e-6) tableOver.push(said(r))
    }
    none(`1d. nor over the app's estimate at those reps plus four where he gave no weight (${bound} rows print over RPE 6)`, tableOver)
    check('1e. ...and some rows are priced where the cap binds', bound > 20, bound)
    const bench = entry('Barbell Bench Press'), at = (h: any) => load.prescribeLoad(bench, { ...plain, ...h }, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '10-12' }).starting_weight_kg
    check('1f. blood thinners alone keep the ordinary price; a health list not read takes the held one', at({ health_conditions: ['blood_thinners'] }) === at({}) && at({ [health.HEALTH_NOT_READ]: true }) === at({ health_conditions: ['diabetes'] }) && at({ health_conditions: ['diabetes'] }) < at({}), [at({}), at({ health_conditions: ['diabetes'] }), at({ [health.HEALTH_NOT_READ]: true })])
    const curl = entry('Barbell Curls') ?? entry('EZ Bar Curls') ?? entry('Cable Curls')
    check('1g. a single-joint lift keeps its price', load.prescribeLoad(curl, tick, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '10-12' }).starting_weight_kg === load.prescribeLoad(curl, plain, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '10-12' }).starting_weight_kg)
  }

  if (run(2)) {
    console.log('\n2. A printed top set fits the weight he gave')
    const over: string[] = [], falls: string[] = []
    let seen = 0
    for (const [who, p] of [['cal', CAL], ['max', MAX], ['nov', NOV]] as const) for (const s of ['s1', 's2', 's3']) {
      const m = await build(p, s)
      for (const r of rows(m, r => !r.w.is_deload && r.e.suggested_load_kg > 0)) {
        const max = statedMax(p, r.e.name), n = reps(r.e)
        if (max == null || !n) continue
        seen++
        if (r.e.suggested_load_kg > max * share((n[0] + n[1]) / 2 + 10 - rpe(r.e)) + step(r.e) / 2 + 1e-6) over.push(`${who} ${s} ${said(r)}`)
      }
      // The weight still climbs: inside a block at the same reps it never falls.
      for (const w of m.filter(w => !w.is_deload && w.week_in_block > 1)) for (const r of rows([w], r => statedMax(p, r.e.name) != null)) {
        const was = rows([m[w.week_number - 2]], x => x.e.name === r.e.name && x.d.day === r.d.day)[0]
        if (was && was.e.reps === r.e.reps && r.e.suggested_load_kg < was.e.suggested_load_kg) falls.push(`${who} ${s} ${said(r)} was ${was.e.suggested_load_kg}`)
      }
    }
    none(`2a. of ${seen} loading rows of the lifts he gave a weight for, none is over his own max at its reps and effort`, over)
    check('2b. ...and the fixture reaches them', seen > 200, seen)
    none('2c. ...and at the same reps a week never prints less than the week before', falls)
    const first = (m: any[], w: number, re: RegExp) => rows([m[w - 1]], r => re.test(r.e.name))[0]?.e
    const PULL = /^(Deadlifts|Trap Bar Deadlift|Sumo Deadlift)$/, m = await build(CAL, 's1'), b1 = first(m, 1, PULL), b3 = first(m, 11, PULL)
    check('2d. the reported case: 170 kg for ten is 157.5 to 165 for 9-11 in block 1, and block 3 still goes heavier for its 3-5', !!b1 && !!b3 && b1.suggested_load_kg <= 162.5 && b3.suggested_load_kg > b1.suggested_load_kg + 20 && b3.suggested_load_kg <= 205, [b1?.suggested_load_kg, b3?.suggested_load_kg])
    // A swap for the block keeps it too.
    const edit = await import(join(ROOT, 'src/lib/mesocycle-edit.ts')), swaps: string[] = []
    let made = 0
    for (const s of ['s1', 's2', 's3']) {
      const base = await build(CAL, s)
      for (const at of base[4].days.flatMap((d: any) => d.exercises.map((e: any, i: number) => ({ d, e, i })))) {
        const to = PULL.test(at.e.name) ? (at.e.name === 'Deadlifts' ? 'Trap Bar Deadlift' : 'Deadlifts') : at.e.name === 'Front Squat' ? 'Barbell Squats' : null
        if (!to) continue
        made++
        const r = await quiet(() => edit.swapExerciseInMesocycle({ mesocycle: structuredClone(base), profile: CAL, currentWeekNumber: 5, dayName: at.d.day, exIndex: at.i, newExercise: entry(to), scope: 'permanent', planCreatedAt: AT }))
        for (const x of rows(r, x => x.w.block_number === 2 && !x.w.is_deload && x.e.name === to && x.d.day === at.d.day)) {
          const n = reps(x.e)!, max = statedMax(CAL, to)!
          if (x.e.suggested_load_kg > max * share((n[0] + n[1]) / 2 + 10 - rpe(x.e)) + step(x.e) / 2 + 1e-6) swaps.push(`${s} ${said(x)}`)
        }
      }
    }
    none(`2e. nor after a swap for the block (${made} made)`, swaps)
    check('2f. ...and a swap was made', made > 0, made)
  }

  if (run(3)) {
    console.log('\n3. The first session back after three weeks or more: fewer sets, no low reps, no hard effort')
    const [back, write, lay, card, undo, count] = await Promise.all(['come-back', 'come-back-plan', 'layoff', 'todays-card-weights', 'lighter-today', 'session-count'].map(m => import(join(ROOT, 'src/lib', `${m}.ts`))))
    const away = (days: number) => lay.layoffStatus(today(1), new Date(Date.parse(AT) + days * 864e5).toISOString().slice(0, 10))
    const FRANK = person('1010100', { age: 77, weight_kg: 74, training_experience: 'intermediate', injuries: ['shoulders'] }), AL = person('1101100', { age: 27, weight_kg: 82, training_experience: 'intermediate', training_style: 'bodybuilding', session_duration_preference: '60-90' })
    const asCard = (e: any, p: any, days: number) => card.liveRowExercise(e, { progressedLoads: {}, progressedAddedLoads: {}, layoff: away(days), profile: p }).rowEx
    const low: string[] = [], hard: string[] = [], heavy: string[] = [], shares: number[] = [], thin: string[] = []
    let strength = 0
    for (const p of [FRANK, AL, CAL]) for (const s of ['s1', 's2']) for (const w of (await build(p, s)).filter(w => !w.is_deload && w.week_number >= 9)) for (const d of w.days) {
      const work = rows([{ ...w, days: [d] }]); if (work.length === 0) continue
      let had = 0, has = 0
      for (const r of work) {
        const now = asCard(r.e, p, 28), n = reps(now), was = reps(r.e)
        had += r.e.sets; has += now.sets
        if (was && was[0] < 6) strength++
        if (n && (now.prescription_type ?? 'reps') === 'reps' && n[0] < (p.age >= 60 ? 8 : 6)) low.push(`${p.age} ${said({ ...r, e: now })}`)
        if (rpe(now) > 6.5) hard.push(said({ ...r, e: now }))
        if (r.e.sets > 2 && now.sets < 2) thin.push(said({ ...r, e: now }))
        const mid = (x: any) => { const k = reps(x)!; return (k[0] + k[1]) / 2 + 10 - rpe(x) }
        if (n && was && r.e.suggested_load_kg && now.reps !== r.e.reps && now.suggested_load_kg > Math.min(r.e.suggested_load_kg, r.e.suggested_load_kg / share(mid(r.e)) * share(mid(now))) * 0.9 + step(r.e) + 1e-6) heavy.push(`${said(r)} > ${said({ ...r, e: now })}`)
      }
      shares.push(has / had)
    }
    const mean = shares.reduce((a, b) => a + b, 0) / shares.length
    check(`3a. about two thirds of the sets over ${shares.length} sessions (mean ${mean.toFixed(2)})`, shares.length > 60 && mean > 0.58 && mean < 0.75, mean)
    none(`3b. nobody opens in a strength block's reps, and from 60 nothing is under eight (${strength} rows were under six)`, low)
    none('3c. nothing harder than RPE 6-7', hard)
    none('3d. where the reps moved the weight is nine tenths of what the printed set stands for at the new ones', heavy)
    none('3e. an exercise with three sets or more keeps two', thin)
    check('3f. ...and the fixture reaches the low-rep blocks', strength > 30, strength)
    const m = await build(AL, 's1'), w11 = m[10], d = w11.days[0], bench = d.exercises.find((e: any) => reps(e) && entry(e.name)?.mechanics_tier === 'tier1_compound')
    const same = (st: any) => back.comeBackRow(bench, st, 27) === bench
    check("3g. twenty days away, no break, or one lift's own gap changes no set; twenty-one does", same(away(20)) && same(away(3)) && same({ ...away(30), perLift: true }) && !same(away(21)))
    const wrote = write.planComeBack(w11, d.day, away(30), AL), after11 = wrote?.days.find((x: any) => x.day === d.day)
    check('3h. written into the plan it is the day the card shows, once: opening the app again takes nothing more', !!after11 && after11.exercises.every((e: any) => asCard(e, AL, 30).sets === e.sets) && write.planComeBack(wrote, d.day, away(30), AL) === null)
    check('3i. ...so a session done as shown is not counted short', !!after11 && count.sessionSetCount(after11, [])?.planned < count.sessionSetCount(d, [])?.planned)
    const undone = wrote && undo.undoLighterToday([wrote], 11, d.day, 0), full = undone?.ok && undone.mesocycle[0].days.find((x: any) => x.day === d.day)
    check('3j. "Put the full session back" gives every set back, and it stays back', !!full && full.exercises.every((e: any, i: number) => e.sets === d.exercises[i].sets && e.reps === d.exercises[i].reps)
      && write.planComeBack({ ...w11, days: [full] }, d.day, away(30), AL) === null && full.exercises.every((e: any) => asCard(e, AL, 30).sets === e.sets))
    check('3k. twelve weeks or more still offers the restart', away(84).band === 'restart' && away(83).band !== 'restart')
  }

  if (run(4)) {
    console.log('\n4. A sore back: no jump, no landing, no hanging leg raise, no loaded twist')
    const IMPACT: string[] = [...preg.PREGNANCY_IMPACT], TRUNK = /^(Hanging Leg Raises|Cable Woodchops|Dumbbell Woodchop|Landmine Rotation|Russian Twist|Rotary Torso Machine)$/
    none('4a. every jump in the catalogue is ruled out by a sore back', IMPACT.filter(n => { const e = entry(n); return !e || !db.isContraindicatedFor(e, new Set(['lower_back_axial'])) }))
    /** Every name a day shows: its rows, its warm-up, its cardio and formats. */
    const shows = (d: any): string => JSON.stringify([d.exercises.map((e: any) => [e.name, e.jump_block?.name]), d.warmup, d.recommendedCardio, d.conditioning, d.format])
    const bad = (m: any[], tag: string) => m.flatMap(w => w.days.flatMap((d: any) => [
      ...IMPACT.filter(n => shows(d).includes(n)).map(n => `${tag} w${w.week_number} ${d.day.slice(0, 3)} ${n}`),
      ...rows([{ ...w, days: [d] }]).filter(r => TRUNK.test(r.e.name)).map(r => `${tag} ${said(r)}`)]))
    const made: string[] = [], rebuilt: string[] = [], eased: string[] = []
    let days = 0, had = 0, opened = 0
    const EQ = ['full_gym', 'home_gym', 'minimalist', 'bodyweight'], LV = ['intermediate', 'advanced', 'novice', 'beginner'], GO = ['hypertrophy', 'fat_loss', 'functional', 'conditioning'], ST = ['hybrid', 'functional', 'combat', 'bodybuilding']
    for (let i = 0; i < 48; i++) {
      const p0 = person(['1101100', '1010100', '1111100', '0101010'][i % 4], { age: 28 + i % 30, equipment_access: EQ[i % 4], training_experience: LV[Math.floor(i / 4) % 4], fitness_goal: GO[Math.floor(i / 3) % 4], training_style: ST[Math.floor(i / 5) % 4], session_duration_preference: ['45-60', '30-45', '60-90'][i % 3], enjoyed_training: i % 2 ? ['jumps', 'circuits'] : [], conditioning_preference: i % 3 ? 'tolerate' : 'love' })
      const tag = `#${i}`
      const m = await build({ ...p0, injuries: ['lower_back'] }, 's1')
      days += m.reduce((n, w) => n + w.days.length, 0); made.push(...bad(m, tag))
      if (i % 3) continue
      const r = await after(p0, 's1', 5, { injuries: ['lower_back'] })
      had += bad(r.was.slice(4), tag).length
      rebuilt.push(...bad(r.now.slice(4), tag))
      const target = hold.planDaysInWindow(r.was, { planCreatedAt: AT, today: today(3), moves: [] }, 10)
      opened += r.was.filter(w => target.some((t: any) => t.weekNumber === w.week_number)).flatMap(w => w.days).filter((d: any) => /Jumping Jacks|Jump Rope/.test(JSON.stringify(d.warmup ?? ''))).length
      const e = await quiet(() => adapt.substituteForInjury({ mesocycle: structuredClone(r.was), profile: p0, injuryCode: 'lower_back', targetDays: target, exclusions: [], context: context(3) }))
      eased.push(...bad(e.mesocycle.map((w: any) => ({ ...w, days: w.days.filter((d: any) => target.some((t: any) => t.weekNumber === w.week_number && t.dayName === d.day)) })), tag))
    }
    none(`4b. none in 48 new plans (${days} days)`, made)
    none(`4c. none after a sore back is added in week 5 (those weeks held ${had} before)`, rebuilt)
    none(`4d. none on the days an ease-off covers, their opening included (${opened} opened with a jump before)`, eased)
    check('4e. ...and those plans had them to lose', had > 20 && opened > 3, [had, opened])
  }

  if (run(5)) {
    console.log('\n5. From 28 weeks pregnant no weight rises, on any road; from the due date nothing is due')
    const late = await import(join(ROOT, 'src/lib/late-pregnancy-hold.ts'))
    const PEOPLE = [['1010100', { training_experience: 'novice', weight_kg: 74, age: 35 }], ['1101000', { training_experience: 'intermediate', weight_kg: 66, age: 31, fitness_goal: 'functional' }], ['1001000', { training_experience: 'beginner', weight_kg: 58, age: 27, fitness_goal: 'fat_loss' }], ['1101100', { training_experience: 'intermediate', weight_kg: 70, age: 30, session_duration_preference: '60-90' }], ['1010100', { training_experience: 'novice', weight_kg: 78, age: 38, equipment_access: 'home_gym' }], ['1010100', { training_experience: 'advanced', weight_kg: 64, age: 33, session_duration_preference: '30-45' }]] as const
    /** Each lift's heaviest loading number, week by week: one dated from 28 weeks above the last one before it. */
    const rises = (m: any[], p: any, from: number, tag: string) => {
      const last = new Map<string, number>(), out: string[] = []
      for (const w of m) {
        if (w.is_deload || w.isCalibrationWeek) continue
        const top = new Map<string, Row>()
        for (const r of rows([w], r => r.e.suggested_load_kg > 0)) if (!top.has(r.e.name) || top.get(r.e.name)!.e.suggested_load_kg < r.e.suggested_load_kg) top.set(r.e.name, r)
        for (const [n, r] of top) {
          if (w.week_number >= from && late.planWeekIsLate(p, AT, w.week_number) && last.has(n) && r.e.suggested_load_kg > last.get(n)! + 1e-9) out.push(`${tag} ${said(r)} was ${last.get(n)}`)
          last.set(n, r.e.suggested_load_kg)
        }
      }
      return out
    }
    const bad: Record<string, string[]> = {}
    let plans = 0, lateWeeks = 0
    const add = (road: string, m: any[], p: any, from: number, tag: string) => { plans++; lateWeeks += m.filter(w => late.planWeekIsLate(p, AT, w.week_number)).length; (bad[road] ??= []).push(...rises(m, p, from, tag)) }
    for (const [i, [mask, o]] of PEOPLE.entries()) for (const s of ['s1', 's2', 's3']) for (const due of ['2026-12-21', '2027-01-11', '2027-02-08']) {
      const base = person(mask, { ...F, height_cm: 165, health_conditions: ['pregnancy'], ...o }), p = { ...base, due_date: due }, tag = `#${i} ${s} due ${due}`
      add('new plan', await build(p, s), p, 1, tag)
      if (s === 's3') continue
      const dated = await after(base, s, 5, { due_date: due }); add('a due date added', dated.now, dated.p, 5, tag)
      const earlier = await after({ ...base, due_date: '2027-03-22' }, s, 5, { due_date: due }); add('a due date moved', earlier.now, earlier.p, 5, tag)
      const days = await after(p, s, 6, { training_days: on('0100010') }); add('new days', days.now, days.p, 6, tag)
      const sore = await after(p, s, 6, { injuries: ['lower_back'] }); add('an injury', sore.now, sore.p, 6, tag)
      const ticked = await after({ ...base, health_conditions: [] }, s, 5, { health_conditions: ['pregnancy'], due_date: due }); add('the tick', ticked.now, ticked.p, 5, tag)
    }
    for (const [road, list] of Object.entries(bad)) none(`5a. no lift rises from 28 weeks: ${road}`, list)
    check(`5b. ...over ${plans} plans and ${lateWeeks} weeks past 28`, plans > 200 && lateWeeks > 800, [plans, lateWeeks])
    // THE DUE DATE. The assessors' own case: due on the first day of week 13.
    const { restFromDueDate } = await import(join(ROOT, 'src/lib/due-date-rest.ts')).catch(() => ({ restFromDueDate: (w: any) => w }))
    const ZOE = person('1001000', { ...F, age: 35, weight_kg: 74, height_cm: 165, training_experience: 'novice', health_conditions: ['pregnancy'], due_date: '2026-11-30' }), zoe = await build(ZOE, 's1')
    const trains = (d: any) => d.exercises.length > 0 || !!d.plannedActivity || !!d.recommendedCardio || !!d.mobilityFiller || !!d.warmup
    const draw = (m: any[], p: any, logged?: any) => restFromDueDate(m, p, AT, logged), dayIn = (m: any[], w: number, day: string) => m[w - 1].days.find((d: any) => d.day === day)
    const shown = draw(zoe, ZOE), midweek = { ...ZOE, due_date: '2026-12-03' }, mid = draw(zoe, midweek)
    check('5c. nothing is planned from the due date and everything before it stands', zoe[12].days.some(trains) && shown.slice(12).every((w: any) => !w.days.some(trains) && !w.coach_note) && shown.slice(0, 12).every((w: any, i: number) => w === zoe[i]))
    check('5d. due on a Thursday, that week keeps its Monday, rests on the Thursday, and says nothing about adding weight', trains(dayIn(mid, 13, 'Monday')) && !trains(dayIn(mid, 13, 'Thursday')) && !mid[12].coach_note && !!zoe[12].coach_note)
    const did = (name: string) => new Map([['2026-12-07', { sets: new Map([[name, 3]]), activity: false }]]), lift14 = dayIn(zoe, 14, 'Monday').exercises[1].name
    check('5e. a day since the date is no session she missed, unless she logged one of its lifts: that day is a record', !trains(dayIn(shown, 14, 'Monday')) && dayIn(draw(zoe, ZOE, did(lift14)), 14, 'Monday') === dayIn(zoe, 14, 'Monday') && !trains(dayIn(draw(zoe, ZOE, did('Some Other Lift')), 14, 'Monday')) && !trains(dayIn(draw(zoe, ZOE, did(lift14)), 14, 'Thursday')))
    check('5f. no due date, or no pregnancy, is the same plan untouched', draw(zoe, { ...ZOE, due_date: null }) === zoe && draw(zoe, { ...ZOE, health_conditions: [] }) === zoe && draw(zoe, { ...ZOE, due_date: '2027-02-25' }) === zoe)
    // THE REST IS A WAY OF DRAWING THE PLAN, NEVER THE PLAN. No save takes a drawn week, whatever hands it over; the wiring below keeps it from being handed.
    const { toRow } = await import(join(ROOT, 'src/lib/mesocycle-shape.ts')), saves = (w: any) => { try { toRow('p', w); return true } catch { return false } }
    check('5j. a week drawn as rest is refused by the one writer of a saved week, also after a trip through storage; the same week as stored is not', !saves(shown[12]) && !saves(JSON.parse(JSON.stringify(mid[12]))) && saves(zoe[12]) && saves(mid[11]))
    // A ban made while she rests: worked on the stored weeks, it is in all of them, and a date moved on brings back none of it.
    now = Date.parse(`${today(14)}T12:00:00Z`)
    const edits = await import(join(ROOT, 'src/lib/mesocycle-edit.ts')), holds = (m: any[], n: string) => m.filter(w => w.week_number >= 14 && w.days.some((d: any) => d.exercises.some((e: any) => e.name === n))).length
    const banned = await quiet(() => edits.banExerciseFromMesocycle({ mesocycle: structuredClone(zoe), profile: ZOE, bannedName: lift14, exclusions: [lift14], isProtected: (w: number) => w < 14, planCreatedAt: AT }))
    now = Date.parse(AT)
    const weeksNow = zoe.map((w: any) => (banned as any[]).find(b => b.week_number === w.week_number) ?? w)
    check('5k. a ban while she rests is in every stored week, and the date moved on or cleared shows the sessions without it', holds(zoe, lift14) > 0 && holds(weeksNow, lift14) === 0 && holds(draw(weeksNow, { ...ZOE, due_date: '2027-01-25' }), lift14) === 0 && draw(weeksNow, { ...ZOE, due_date: '2027-01-25' }).slice(13).every((w: any) => w.days.some((d: any) => d.exercises.length > 0)) && draw(weeksNow, { ...ZOE, health_conditions: [], due_date: null }) === weeksNow, [lift14, holds(zoe, lift14), holds(weeksNow, lift14)])
    // THE WIRING. `mesocycle` is what App edits, saves and hands every edit; `shownPlan` is looked at.
    const code = (f: string) => readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '')
    const app = code('src/App.tsx')
    check('5h. App draws the rest in one place, off the plan every edit is given, and hands both to Exercise and the coach', /const mesocycle = useMemo\(\(\) => underGpHold\(storedMesocycle\)/.test(app) && /const shownPlan = useMemo\([^\n]*restFromDueDate\(mesocycle, profile,/.test(app) && (app.match(/mesocycle=\{mesocycle\}\s+shownPlan=\{shownPlan\}/g) ?? []).length === 2)
    const SAVES = /(?:saveMesocycle|saveChangedWeeks|saveMesocycleWeek|saveScopedEdit|saveScreenSessionEdit|onMesocycleUpdated|setMesocycle|execute[A-Z]\w+|loadPlanEditContext|rebuildFromCurrentWeek|banExerciseFromMesocycle|swapExerciseInMesocycle|preImage)\b[^\n]*\bshownPlan\b/
    const files = ['src/App.tsx', 'src/components/ChatAssistant.tsx', 'src/components/exercise/ExerciseTab.tsx', 'src/components/exercise/TodayPanel.tsx']
    none('5l. no save, edit, rebuild or Undo is handed the drawn plan', files.flatMap(f => code(f).split('\n').filter(l => SAVES.test(l)).map(l => `${f}: ${l.trim().slice(0, 120)}`)))
    const ref = await import(join(ROOT, 'src/lib/session-ref.ts')), cell = { date: '2026-12-07', dayName: 'Monday', state: 'paused', session: dayIn(shown, 14, 'Monday') }
    check('5m. a change asked for on a day past the date is refused in words, never written where she cannot see it', ref.editTarget(ref.sessionRefFromCell({ ...cell, dueDateRest: true }, 14)).ok === false && ref.editTarget(ref.sessionRefFromCell(cell, 14)).ok === true && /restsForDueDate\(profileId, dateStr\)/.test(code('src/hooks/useTrainingWeek.ts')) && /setDueDateRest\(profile\.id, restsFrom\(profile\)\)/.test(app))
    const reads = await import(join(ROOT, 'supabase/functions/_shared/reach-out-reads.ts')), paused = async (row: any, day: string) => (await reads.reachOutReads(async () => [row] as any, new Date(`${day}T12:00:00Z`)).loadSettings('u', 'Europe/London')).pausedSince
    const row = { due_date: '2026-11-30', health_conditions: ['pregnancy'], plan_paused_since: null }
    check('5i. and the phone sends no session reminder from that day', await paused(row, '2026-11-30') === '2026-11-30' && await paused(row, '2026-11-29') === null && await paused({ ...row, health_conditions: [] }, '2026-12-05') === null)
  }

  if (run(6)) {
    console.log('\n6. A session cut to 20, 25 or 30 minutes: the main lift whole, then a second and a third movement')
    const third = (e: any) => { const p = entry(e.name)?.movement_pattern; return /_push$/.test(p) ? 'push' : /_pull$/.test(p) ? 'pull' : /knee_dominant|hip_hinge|single_leg/.test(p) ? 'legs' : null }
    const dur = await import(join(ROOT, 'src/lib/session-duration.ts')), derive = await import(join(ROOT, 'src/lib/session-derive.ts'))
    const EL = [['1010100', { training_experience: 'beginner' }], ['1010100', { training_experience: 'novice', fitness_goal: 'fat_loss', activity_level: 'sedentary', ...F, weight_kg: 78 }], ['1010100', { training_experience: 'intermediate', fitness_goal: 'conditioning', training_style: 'combat' }], ['1001000', { training_experience: 'intermediate', fitness_goal: 'functional', ...F, weight_kg: 65 }], ['1010100', { age: 66, training_experience: 'beginner', fitness_goal: 'functional', recovery_capacity: 'low', health_conditions: ['heart_condition'] }], ['1010100', { training_experience: 'novice', equipment_access: 'home_gym' }], ['1001000', { training_experience: 'novice', session_duration_preference: '60-90' }]] as const
    const mainCut: string[] = [], silent: string[] = [], alone: Record<number, number> = {}, three: Record<number, number> = {}, over: string[] = [], claims: string[] = [], said6 = { more: 0, bare: 0 }, rest: string[] = [], lost: string[] = []
    let cuts = 0, walked = 0
    const walks: string[] = []
    for (const [mask, o] of EL) for (const s of ['s1', 's2', 's3']) { const p = person(mask, o); const m = await build(p, s); for (const wk of [3, 7, 11]) for (const d of m[wk - 1].days) {
      const before = rows([{ ...m[wk - 1], days: [d] }]).map(r => r.e)
      if (new Set(before.map(third).filter(Boolean)).size < 3) continue
      const tier1 = before.filter(e => entry(e.name).mechanics_tier === 'tier1_compound'), main = tier1[0] ?? derive.dayAnchorExercise(d.exercises)
      for (const minutes of [20, 25, 30]) {
        const r = await quiet(() => plan.shortenOrFloor(structuredClone(m[wk - 1]), d.day, p, minutes))
        if (!r.changed) continue
        cuts++
        const now = r.week.days.find((x: any) => x.day === d.day), kept = rows([{ ...r.week, days: [now] }]).map(r => r.e), took = Math.round(dur.estimateDaySeconds(now) / 60), tag = `${minutes}: ${d.focus} wk${wk} ${kept.map(e => `${e.name} ${e.sets}`).join(', ')} (${took})`
        const easyWalk = (d: any) => d.recommendedCardio?.timing === 'post_session' && !d.recommendedCardio.is_filler && (d.recommendedCardio.targetRpe ?? 3) <= 4
        if (easyWalk(d)) { walked++; if (easyWalk(now) && kept.length < before.length) walks.push(tag) }
        const m1 = kept.find(e => e.name === main?.name)
        if (!m1 || m1.sets !== main.sets) mainCut.push(tag)
        if (kept.length === 1) alone[minutes] = (alone[minutes] ?? 0) + 1
        if (new Set(kept.map(third).filter(Boolean)).size === 3) three[minutes] = (three[minutes] ?? 0) + 1
        if (took > minutes + 3 && kept.length > 1) over.push(tag)
        if (took > minutes && !new RegExp(`about ${took} minutes`).test(r.note ?? '')) silent.push(tag)
        if (took <= minutes && /takes about/.test(r.note ?? '')) silent.push(`${tag} said over`)
        const spare = kept.length > (kept.filter(e => entry(e.name).mechanics_tier === 'tier1_compound').length || 1) || !!now.recommendedCardio; if (took > minutes) said6[spare ? 'more' : 'bare']++
        if (/the shortest/.test(r.note ?? '') !== (took > minutes && !spare)) claims.push(tag)
        for (const e of kept) { const was = before.find(x => x.name === e.name); if (e.rest !== was.rest && e.rest !== 'alternate' && parseInt(e.rest) < parseInt(was.rest) && was.rest !== 'alternate') rest.push(`${tag} ${e.name} ${was.rest} > ${e.rest}`); if (e.sets < 2 && was.sets >= 2) lost.push(tag) }
        const half = kept.filter(e => e.superset_label); if (half.length === 1 || kept.some(e => e.rest === 'alternate' && !e.superset_label)) rest.push(`${tag} half a pair`)
        const ramps = (now.warmup?.ramp_ups ?? []).filter((x: any) => !now.exercises.some((e: any) => e.name === x.exercise)); if (ramps.length) rest.push(`${tag} a build-up for ${ramps[0].exercise}, which is gone`)
      }
    } }
    const per = cuts / 3
    none(`6a. the main lift keeps every set in ${cuts} cuts`, mainCut)
    check(`6b. at 25 and 30 minutes nine in ten hold legs, a push and a pull (25: ${three[25] ?? 0}, 30: ${three[30] ?? 0}, 20: ${three[20] ?? 0} of about ${Math.round(per)})`, (three[25] ?? 0) >= per * 0.88 && (three[30] ?? 0) >= per * 0.88, three)
    check(`6c. and at 25 almost none is one lift alone (${alone[25] ?? 0})`, (alone[25] ?? 0) <= per * 0.05, alone)
    none('6d. nothing is kept that runs more than three minutes over, but the main lift itself', over)
    none('6e. where it runs over, by a minute or by ten, the real minutes are said', silent)
    none(`6j. "the shortest that keeps every set of the main lift" is said only where nothing else is left (${said6.more} days over with more on them, ${said6.bare} without)`, claims)
    let bare = 0
    const barely: string[] = []
    for (const [mask, o] of EL) { const p = person(mask, o), w = (await build(p, 's1'))[6]; for (const d of w.days.filter((d: any) => d.exercises.length > 0)) {
      const r = await quiet(() => plan.shortenOrFloor(structuredClone(w), d.day, p, 10)); if (!r.changed) continue
      const now = r.week.days.find((x: any) => x.day === d.day), left = rows([{ ...w, days: [now] }]).length, alone1 = left === 1 && !now.recommendedCardio, took = Math.round(dur.estimateDaySeconds(now) / 60)
      if (alone1 && took > 10) bare++
      if (took > 10 && /the shortest/.test(r.note ?? '') !== alone1) barely.push(`${d.day} ${left} lifts ${r.note}`)
    } }
    none(`6k. ...and at ten minutes, where the main lift is all that is left, it is (${bare} days)`, barely)
    check('6l. ...and the fixtures reach both', said6.more > 10 && bare > 3, [said6, bare])
    none('6f. no rest is shortened, no pair is halved, no build-up is left for a lift that went', rest)
    none('6g. what is kept beside it is done for two sets', lost)
    none(`6h. the easy walk after lifting goes before any lift does (${walked} days had one)`, walks)
    check('6i. ...and the fixture reaches one', walked > 20, walked)
  }

  if (run(9)) {
    console.log('\n9. Losing fat on little movement: the walk is due; a conditioning goal keeps an interval day')
    const optional = (d: any) => !!d.recommendedCardio && (d.recommendedCardio.is_filler || d.recommendedCardio.timing === 'rest_day')
    const extra: string[] = [], none_: string[] = [], flat: string[] = []
    let weeks = 0
    for (const activity_level of ['sedentary', 'light']) for (const training_experience of ['beginner', 'novice', 'intermediate']) for (const s of ['s1', 's2']) {
      const p = person('1010100', { fitness_goal: 'fat_loss', session_duration_preference: '20-30', activity_level, training_experience, recovery_capacity: training_experience === 'beginner' ? 'low' : 'moderate' })
      for (const w of (await build(p, s)).filter(w => !w.is_deload)) {
        weeks++
        const walks = w.days.filter((d: any) => d.exercises.length > 0 && d.recommendedCardio && !/mobility/i.test(d.recommendedCardio.activity) && (d.recommendedCardio.targetRpe ?? 3) < 7)
        if (walks.some(optional)) extra.push(`${activity_level} ${training_experience} ${s} w${w.week_number}`)
        // (On ordinary recovery it stands on a rest day, optional by his 14 Nov 2026 ruling; low recovery has no rest-day cardio, so it is on a lifting day.)
        if (p.recovery_capacity === 'low' && walks.filter((d: any) => !optional(d)).length === 0) none_.push(`${activity_level} ${training_experience} ${s} w${w.week_number}`)
      }
    }
    none(`9a. nobody losing fat who moves little has the week's walk as an extra (${weeks} weeks of 20-30 minute plans)`, extra)
    none('9b. ...and on low recovery every loading week asks for one', none_)
    const busy = person('1010100', { fitness_goal: 'fat_loss', session_duration_preference: '20-30', activity_level: 'active', training_experience: 'beginner', recovery_capacity: 'low' })
    check('9c. someone who moves a lot keeps it as an extra', (await build(busy, 's1')).some(w => w.days.some((d: any) => d.exercises.length > 0 && d.recommendedCardio?.is_filler)))
    const hardDay = (d: any) => (d.plannedActivity?.targetRpe ?? 0) >= 7, legs = (d: any) => d.exercises.some((e: any) => entry(e.name)?.mechanics_tier === 'tier1_compound' && /knee_dominant|hip_hinge/.test(entry(e.name).movement_pattern))
    const finisher = (d: any) => (d.recommendedCardio?.targetRpe ?? 0) >= 7 && !d.recommendedCardio.is_filler
    let looked = 0, asked = 0
    const three: string[] = [], beside: string[] = [], WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    for (const [mask, o] of [['1101110', { cardio_days_per_week: 3, training_experience: 'advanced', conditioning_preference: 'love', session_duration_preference: '60-90', recovery_capacity: 'high', enjoyed_training: ['hiit', 'jumps'] }], ['1101100', { cardio_days_per_week: 2, training_experience: 'intermediate', conditioning_preference: 'love' }], ['1111010', { cardio_days_per_week: 2, training_experience: 'novice' }], ['1010110', { cardio_days_per_week: 1, training_experience: 'intermediate', conditioning_preference: 'love' }]] as const) for (const s of ['s1', 's2', 's3']) {
      const p = person(mask, { ...F, weight_kg: 63, fitness_goal: 'conditioning', activity_level: 'moderate', ...o })
      for (const w of (await build(p, s)).filter(w => !w.is_deload && w.week_number > 1)) {
        looked++
        // Rounds, never a circuit alone: a session of their own, or after the lifting on a leg day (hard already) where every cardio day has a hard day beside it.
        const rounds = w.days.filter((d: any) => (hardDay(d) && !d.plannedActivity.format?.stations.length) || (finisher(d) && !d.recommendedCardio.format?.stations.length))
        if (rounds.length) asked++
        // (Where the leg days are already as long as she asked for, the whole set is there as an extra that says so: the 25 Dec 2026 time rule.)
        const offered = w.days.some((d: any) => legs(d) && d.recommendedCardio?.is_filler && (d.recommendedCardio.targetRpe ?? 0) >= 7 && /^Optional/.test(d.recommendedCardio.reason) && /intervals/i.test(d.recommendedCardio.activity))
        if (rounds.length === 0 && !offered) flat.push(`${mask} ${s} w${w.week_number} ${w.days.map((d: any) => `${d.day.slice(0, 2)}:${d.plannedActivity?.activity ?? d.recommendedCardio?.activity ?? '-'}${d.recommendedCardio?.is_filler ? '(opt)' : ''}`).join('|')}`)
        const at = (d: any) => WEEK.indexOf(d.day), hard = new Set(w.days.filter((d: any) => hardDay(d) || finisher(d) || legs(d)).map(at))
        if (w.days.some((d: any) => (hardDay(d) || finisher(d)) && !legs(d) && (hard.has((at(d) + 1) % 7) || hard.has((at(d) + 6) % 7)))) beside.push(`${mask} ${s} w${w.week_number}`)
        if (w.days.filter((d: any) => hardDay(d) || legs(d)).length > 3) three.push(`${mask} ${s} w${w.week_number}`)
      }
    }
    none(`9d. intervals in every loading week of a conditioning goal with cardio days, a hard circuit never standing in for them (${looked} weeks, required in ${asked})`, flat)
    check('9h. ...required wherever the time allows, an extra in the rest', asked >= 105, asked)
    none('9e. ...and never a fourth hard day', three)
    none('9g. ...nor an interval day beside a hard one', beside)
    const thai = person('1010100', { fitness_goal: 'conditioning', cardio_days_per_week: 1, training_experience: 'intermediate', concurrent_activities: [{ name: 'Muay Thai', intensity: 0.85, days: ['Tuesday', 'Thursday', 'Saturday'], movement_demands: [] }] })
    const heart = person('1101110', { fitness_goal: 'conditioning', cardio_days_per_week: 3, training_experience: 'advanced', health_conditions: ['heart_condition'] })
    check('9f. hard sport days, or a heart condition with no base yet, rule it out', !(await build(thai, 's1')).some(w => w.days.some((d: any) => hardDay(d) || finisher(d))) && !(await build(heart, 's1')).some(w => w.days.some(hardDay)))
  }

  const vol = await import(join(ROOT, 'src/lib/weekly-volume.ts'))
  const SQUAT = ['knee_dominant', 'single_leg'], PUSHES = ['horizontal_push', 'vertical_push'], PULLS = ['horizontal_pull', 'vertical_pull']
  const holds = (d: any, ps: string[]) => rows([{ days: [d] }] as any).some(r => ps.includes(r.x.movement_pattern))
  const setsOf = (w: any, ps: string[]) => rows([w]).filter(r => ps.includes(r.x.movement_pattern)).reduce((n, r) => n + r.e.sets, 0)
  const AL = person('1101100', { age: 27, weight_kg: 82, height_cm: 180, activity_level: 'moderate', training_experience: 'intermediate', training_style: 'bodybuilding', session_duration_preference: '60-90' })
  if (run(7)) {
    console.log('\n7. Full-body weeks of two and three days: a squat or hinge, a press and a pull each day, and hamstrings')
    const thin: string[] = [], over: string[] = [], hams: string[] = [], pads: string[] = []
    let weeks = 0
    const look = (m: any[], tag: string, from = 1) => { for (const w of m.filter(w => !w.is_deload && !w.isCalibrationWeek && w.week_number >= from)) {
      const ds = w.days.filter((d: any) => d.exercises.length > 0)
      if (!ds.every((d: any) => /^Full Body/.test(d.focus))) continue
      weeks++
      for (const d of ds) if (![[...SQUAT, 'hip_hinge'], PUSHES, PULLS].every(ps => holds(d, ps))) thin.push(`${tag} w${w.week_number} ${d.day}`)
      if (!ds.some((d: any) => holds(d, SQUAT)) || !ds.some((d: any) => holds(d, ['hip_hinge']))) thin.push(`${tag} w${w.week_number} no squat or no hinge`)
      if (setsOf(w, PULLS) > setsOf(w, PUSHES) * 1.75) over.push(`${tag} w${w.week_number} ${setsOf(w, PULLS)}:${setsOf(w, PUSHES)}`)
      if (vol.weekLedger(w.days).hamstrings < 5.5) hams.push(`${tag} w${w.week_number} ${vol.weekLedger(w.days).hamstrings}`)
      if (ds.some((d: any) => rows([{ days: [d] }] as any).some(r => /Pullover|Straight-Arm/.test(r.e.name)))) pads.push(`${tag} w${w.week_number}`)
    } }
    for (const s of ['s1', 's2', 's3']) {
      const to = { training_days: on('0100010') }
      look((await after(AL, s, 5, to)).now, `Al four days to two ${s}`, 5)
      look(await build({ ...AL, ...to }, s), `Al two days ${s}`)
      look(await build(person('0100010', { training_experience: 'novice', training_style: 'functional', workout_split_preference: 'full_body' }), s), `novice two ${s}`)
      look(await build(person('1010100', { training_experience: 'novice' }), s), `novice three ${s}`)
    }
    none(`7a. every day of ${weeks} weeks has its squat or hinge, press and pull, and every week both a squat and a hinge`, thin)
    none('7b. pulling is never far over pressing', over)
    // (One block of one plan still turns its lighter hinge into a hip thrust at a new block: 28 weeks were short before. In the handover.)
    check('7c. at least five and a half hamstring sets, but for one block of the twelve plans', hams.length <= 3, hams)
    none('7d. no pullover makes up the pulling', pads)
    check('7e. ...and the fixture reaches them', weeks > 60, weeks)
    const three = await after(person('1010100', { ...F, training_experience: 'beginner' }), 's2', 5, { training_days: on('0101010') })
    const first = three.now.find((w: any) => w.week_number === 6).days.filter((d: any) => d.exercises.length).map((d: any) => rows([{ days: [d] }] as any)[0].e.name + rows([{ days: [d] }] as any).map(r => r.e.name).join())
    check('7f. three days moved are three sessions, not one three times', new Set(first).size === first.length && first.length === 3, first)
  }
  if (run(8)) {
    console.log('\n8. A first weight that trains a small or an older healthy person')
    const at = (n: string, p: any, testing = true, o: any = {}) => load.prescribeLoad(entry(n), p, { repRangeLabel: '11-13', targetRpeLabel: 'RPE 5-6', sets: 3, isCalibrationWeek: testing, ...o }).starting_weight_kg as number
    const HANA = person('1010100', { ...F, age: 31, weight_kg: 55, height_cm: 160, training_experience: 'novice', equipment_access: 'home_gym' }), W70 = person('1010100', { ...F, age: 70, weight_kg: 60, height_cm: 162 }), W22 = person('1010100', { ...F, age: 22, weight_kg: 60 })
    check('8a. a 55 kg novice woman presses 6 kg a hand in her first week', at('Dumbbell Bench Press', HANA) === 6, at('Dumbbell Bench Press', HANA))
    check('8b. a healthy untrained 70-year-old of 60 kg: 8 kg bell from the floor, 15 kg on the pulldown and the seated row, a quarter of her weight', at('Kettlebell Deadlift', W70) === 8 && at('Lat Pulldown', W70) === 15 && at('Seated Cable Row', W70) === 15, [at('Kettlebell Deadlift', W70), at('Lat Pulldown', W70)])
    const LIFTS8 = ['Dumbbell Bench Press', 'Dumbbell Rows', 'Lat Pulldown', 'Chest Press Machine', 'Kettlebell Deadlift', 'Goblet Squats', 'Dumbbell Shoulder Press', 'Seated Cable Row']
    const past: string[] = []
    for (const p of [HANA, W70, W22]) for (const n of LIFTS8) if (at(n, p) > Math.max(at(n, p, false), load.getEquipmentFloorKg(entry(n)))) past.push(`${p.age} ${n} ${at(n, p)} over ${at(n, p, false)}`)
    none('8c. ...never over the app\'s own estimate', past)
    const HELD: [string, any][] = [['health tick', { health_conditions: ['high_blood_pressure'] }], ['pregnant', { health_conditions: ['pregnancy'] }], ['health not read', { [health.HEALTH_NOT_READ]: true }], ['injuries not read', { injuries: null }], ['Other', { injuries: ['a sore rib'] }]]
    const raised = HELD.filter(([, o]) => at('Kettlebell Deadlift', { ...W22, ...o }) > 8 || at('Chest Press Machine', { ...W22, ...o }) > 5 || at('Lat Pulldown', { ...W22, ...o }) > 7.5 || at('Lat Pulldown', { ...W70, ...o }, false) > 10).map(([k]) => k)
    const BAG = person('1010100', { ...F, age: 58, weight_kg: 55, height_cm: 171, equipment_access: 'minimalist' })
    check('8i. a backpack row is no machine: it opens where it did, with room to climb', at('Backpack Row', BAG) === 5, at('Backpack Row', BAG))
    check('8d. nobody whose estimate is a ceiling is raised', raised.length === 0 && at('Chest Press Machine', W22) === 10, [raised, at('Chest Press Machine', W22)])
    const back = { ...W22, injuries: ['shoulders'] }
    // (A level not read is priced off the novice table at a beginner's discount, as before: 8, 10 and 10 kg.)
    const blank = { ...W22, training_experience: null }
    check('8h. a level not read reads as it did', at('Kettlebell Deadlift', blank) === 8 && at('Lat Pulldown', blank) === 10 && at('Dumbbell Bench Press', blank) === 4, [at('Kettlebell Deadlift', blank), at('Lat Pulldown', blank), at('Dumbbell Bench Press', blank)])
    check('8e. ...nor a lift that loads a joint of hers', at('Chest Press Machine', back) === 5 && at('Kettlebell Deadlift', back) === at('Kettlebell Deadlift', W22), [at('Chest Press Machine', back), at('Kettlebell Deadlift', back)])
    const rise: string[] = []
    let seen = 0
    for (const s of ['s1', 's2', 's3']) for (const p of [HANA, W22, W70]) { const m = await build(p, s), best = new Map<string, number[]>()
      for (const r of rows(m, r => isCompound(r) && !r.w.is_deload && r.x.movement_pattern !== 'single_leg')) { const l = best.get(r.e.name) ?? []; l[r.w.block_number] = Math.max(l[r.w.block_number] ?? 0, r.e.suggested_load_kg); best.set(r.e.name, l) }
      for (const [n, l] of best) for (const a of [1, 2]) if (l[a] && l[4]) { seen++; if (l[4] <= l[a] && at(n, p, false, { repRangeLabel: '8-10', targetRpeLabel: 'RPE 7-8' }) >= l[a] + step({ name: n })) rise.push(`${p.weight_kg} ${s} ${n} ${l.filter(Boolean)}`) } }
    none(`8f. of ${seen} lifts held from the first block to the last, each climbs where the estimate has a step left`, rise)
    check('8g. ...and the fixture reaches them', seen >= 5, seen)
  }

  if (run(10)) {
    console.log('\n10. After the first session back the lift goes on from its ordinary returning weight, and the two weeks after it are a little smaller')
    const [card, write, lay, engine, fore, cal, dbx, undo] = await Promise.all(['todays-card-weights', 'come-back-plan', 'layoff', 'progression-engine', 'reforecast', 'calibration-anchor', 'exercise-db', 'lighter-today'].map(m => import(join(ROOT, 'src/lib', `${m}.ts`))))
    const DAY = 864e5, dateOf = (w: number, day: string) => new Date(Date.parse(AT) + ((w - 1) * 7 + DAYS.indexOf(day)) * DAY).toISOString().slice(0, 10)
    /** He trains weeks 1 to 6 as his card shows them, is away three weeks, and trains on from week 10. `ordinary`: the first session back decided as the plan's own (what the return rule alone gives). */
    const live = async (p: any, seed: string, ordinary: boolean, how: (hi: number, lo: number, first: boolean) => number, rpe: (first: boolean) => number | null = () => null, way: 'written' | 'no mark' | 'moved' | 'borrowed' = 'written') => {
      let m = await build(p, seed)
      const logs = new Map<string, any[]>(), seen: { w: number; day: string; name: string; reps: string; kg: number; sets: number }[] = [], asks: string[] = [], shares: number[] = []
      const reader = (id: string) => async (b: string) => { const l = (logs.get(id) ?? []).filter(s => s.date < b), d = l.reduce((x, s) => (s.date > x ? s.date : x), ''); return l.filter(s => s.date === d) }
      const reads: any = { lastSessionSets: async (_u: string, id: string, b: string) => reader(id)(b), sessionReader: (_u: string, id: string) => reader(id),
        recommendation: (u: string, n: string, d: string, h: number, c: any = {}) => engine.getDoubleProgressionRecommendation(u, n, d, h, { ...c, readSets: c.readSets ?? reader(dbx.getExerciseId(n)) }) }
      let last: string | null = null, first: string | null = null
      for (const w of [1, 2, 3, 4, 5, 6, 10, 11]) for (const day of DAYS.filter(x => m[w - 1].days.some(d => d.day === x && d.exercises.length > 0))) {
        const opens = w === 10 && first == null
        // (Moved: the first session back on the day after its own. Borrowed: that day he trains the week's second session instead.)
        const planDay = way === 'borrowed' && opens ? DAYS.filter(x => m[w - 1].days.some(d => d.day === x && d.exercises.length > 0))[1] : day
        const date = way === 'moved' && opens ? dateOf(w, DAYS[DAYS.indexOf(day) + 1]) : dateOf(w, day); now = Date.parse(`${date}T12:00:00Z`)
        const status = lay.layoffStatus(last, date)
        const rowsOf = async (workout: any) => { const week = m[w - 1], c = await card.todaysCardWeights({ profileId: 'p', today: date, liveWeek: w, workout, liveWeekPlan: week.days, mesocycle: m, planCreatedAt: AT, currentWeek: week, profile: p, layoff: status }, reads)
          for (const [n, x] of Object.entries(c.notes) as any) if (first && date > first && x.easyAsk) asks.push(`${date} ${n}`)
          return workout.exercises.map((e: any) => card.liveRowExercise(e, { progressedLoads: c.loads, progressedAddedLoads: c.added, layoff: status, profile: p, notes: c.notes }).rowEx) }
        const plannedSets = m[w - 1].days.find(d => d.day === planDay).exercises
        if (w >= 10 && write.comeBackToday && (ordinary || way === 'written')) {
          if (ordinary) { if (status.band.startsWith('ease')) m = m.map(x => (x.week_number === w ? { ...x, days: x.days.map((d: any) => (d.day === planDay ? { ...d, exercises: d.exercises.map((e: any) => ({ ...e, eased_back: false })) } : d)) } : x)) }
          else { const wrote = await write.comeBackToday({ profileId: 'p', profile: p, mesocycle: m, planCreatedAt: AT, liveWeek: w, today: date, status, lastSessionDate: last }, rowsOf); if (wrote) m = m.map(x => (x.week_number === w ? wrote : x)) }
        }
        const workout = m[w - 1].days.find(d => d.day === planDay), isFirst = status.band.startsWith('ease')
        if (w >= 10 && !isFirst && !m[w - 1].is_deload) shares.push(rows([{ ...m[w - 1], days: [workout] }]).reduce((n, r) => n + r.e.sets, 0) / rows([{ ...m[w - 1], days: [{ ...workout, exercises: plannedSets }] }]).reduce((n, r) => n + r.e.sets, 0))
        for (const e of await rowsOf(workout)) {
          const n = reps(e), kg = e.suggested_load_kg
          if (!n || e.tier === 'tier_0_primer') continue
          if (w >= 10 && !isFirst && kg) seen.push({ w, day, name: e.name, reps: e.reps, kg, sets: e.sets })
          const id = dbx.getExerciseId(e.name)
          logs.set(id, [...(logs.get(id) ?? []), ...Array.from({ length: e.sets }, (_, k) => ({ user_id: 'p', date, exercise_id: id, exercise_name: e.name, set_number: k + 1, weight_kg: e.per_set_load?.[k]?.load_kg ?? kg ?? 0, added_load_kg: e.suggested_added_load_kg ?? null, reps_completed: how(n[1], n[0], isFirst), rpe: rpe(isFirst), is_bodyweight: kg == null, is_warmup: false, drop_index: 0, completed_at: `${date}T18:00:00Z` }))])
        }
        if (isFirst) first = date
        // (The ordinary return he compares with: the same session done that Monday, with the plan saying so.)
        if (isFirst && ordinary && way === 'borrowed') m = m.map(x => (x.week_number === w ? { ...x, days: x.days.map((d: any) => (d.day === day ? { ...workout, day } : d)) } : x))
        last = date
        // The weeks ahead re-forecast after a finished session, as the app does.
        if (w >= 10) { const r = await quiet(() => fore.planReforecast({ mesocycle: m, profile: p, planCreatedAt: AT, liveWeek: w, today: date, throughDate: date, historyFor: (n: string) => [...new Set((logs.get(dbx.getExerciseId(n)) ?? []).map(s => s.date))].map(d => ({ sessionId: d, date: d, sets: logs.get(dbx.getExerciseId(n))!.filter(s => s.date === d).map(s => ({ setNumber: s.set_number, weightKg: s.weight_kg, repsCompleted: s.reps_completed, rpe: s.rpe, isBodyweight: s.is_bodyweight })) })) })); m = r.next }
      }
      now = Date.parse(AT)
      const printed = m.filter(w => w.week_number >= 11).flatMap(w => rows([w]).filter(r => r.e.suggested_load_kg).map(r => ({ w: w.week_number, day: r.d.day, name: r.e.name, reps: r.e.reps, kg: r.e.suggested_load_kg })))
      return { seen, printed, m, first, asks, shares, rows: [...logs.values()].flat() }
    }
    const PEOPLE: [string, any][] = [['Al', person('1101100', { age: 27, weight_kg: 82, training_experience: 'intermediate', training_style: 'bodybuilding', session_duration_preference: '60-90' })], ['Cal', CAL], ['Ina', person('1010100', { ...F, age: 41, weight_kg: 64, height_cm: 166, training_experience: 'intermediate' })],
      ['Flo', person('1010100', { age: 63, weight_kg: 77, training_experience: 'intermediate', fitness_goal: 'functional' })]]
    const HOW: [string, (hi: number, lo: number, first: boolean) => number, ((first: boolean) => number | null)?][] = [['every set at the top', hi => hi], ['every set at the bottom', (_h, lo) => lo], ['"Too easy" that day', (hi, lo, first) => (first ? hi : lo), first => (first ? 6 : 8)]]
    const lower: string[] = [], higher: string[] = [], under: string[] = [], asked: string[] = [], table: string[] = []
    let same = 0, moved = 0, shares: number[] = []
    for (const [who, p] of PEOPLE) for (const [say, how, rpe] of HOW) {
      const [a, b] = [await live(p, 's1', false, how, rpe), await live(p, 's1', true, how, say.startsWith('"') ? first => (first ? null : 8) : rpe)]
      for (const x of a.seen) { const o = b.seen.find(y => y.w === x.w && y.day === x.day && y.name === x.name); if (!o) continue
        same++
        if (x.kg < o.kg - 1e-9) lower.push(`${who} ${say} wk${x.w} ${x.day.slice(0, 3)} ${x.name} ${x.kg} under ${o.kg}`)
        if (x.kg > o.kg + 1e-9) higher.push(`${who} ${say} wk${x.w} ${x.day.slice(0, 3)} ${x.name} ${x.kg} over ${o.kg}`)
        if (say.startsWith('every set at the top') && /Bench Press|Deadlifts|Squats$/.test(x.name) && reps({ reps: x.reps })![0] < 6) table.push(`${who} wk${x.w} ${x.name} ${x.kg}`) }
      for (const x of a.printed) { const o = b.printed.find(y => y.w === x.w && y.day === x.day && y.name === x.name); if (o && x.reps === o.reps && x.kg < o.kg - 1e-9) under.push(`${who} ${say} wk${x.w} ${x.name} ${x.kg} under ${o.kg}`) }
      asked.push(...a.asks.filter(q => !b.asks.includes(q)).map(q => `${who} ${say} ${q}`))
      if (say.startsWith('every set at the top')) { shares.push(...a.shares); moved += a.m[9].days.flatMap((d: any) => d.exercises).filter((e: any) => e.eased_back === true && e.back_from).length }
    }
    check(`10a. the fixture reaches the change: ${moved} rows made easier that day, ${same} later cards read`, moved > 15 && same > 200, [moved, same])
    none('10b. no later card is under what the ordinary return after a break gives', lower)
    none('10c. ...nor over it: one normal step, whatever he did or said that day', higher)
    none('10d. no printed week ahead is under it either', under)
    none('10e. and it is never one of the "two sessions at the top" that earn a question', asked)
    const part = shares.reduce((a, b) => a + b, 0) / shares.length
    check(`10f. the sessions of the two weeks after it hold about 85% of their sets (mean ${part.toFixed(2)})`, shares.length > 12 && part > 0.8 && part < 0.9 && Math.max(...shares) < 0.95, [part, shares.map(x => x.toFixed(2)).join(' ')])
    const m = await build(PEOPLE[0][1], 's1'), w10 = m[9], back = write.planComeBack?.(w10, 'Monday', lay.layoffStatus('2026-10-16', dateOf(10, 'Monday')), PEOPLE[0][1]), withBack = m.map((w: any) => (w === w10 && back ? back : w))
    const since = (date: string, last: string | null) => write.backSince?.(withBack, date, last, (w: number, d: string) => dateOf(w, d)) ?? null, monday = dateOf(10, 'Monday')
    check('10g. counted from the day of that session, for thirteen days, and only once it was done', since(dateOf(10, 'Tuesday'), monday) === monday && since(dateOf(11, 'Sunday'), dateOf(11, 'Friday')) === monday && since(dateOf(12, 'Monday'), dateOf(11, 'Friday')) === null && since(dateOf(10, 'Tuesday'), '2026-10-16') === null && since(monday, '2026-10-16') === null)
    const bad: string[] = [], r1 = (e: any) => rows([{ days: [{ day: 'Monday', exercises: [e] }] } as any]).length > 0
    let cut = 0
    for (const [who, p] of PEOPLE) for (const w of (await build(p, 's2')).filter((x: any) => x.week_number > 4)) for (const d of w.days) {
      const next = write.planEasingBack?.(w, d.day, monday), eased = next?.days.find((x: any) => x.day === d.day)
      if (w.is_deload && next) bad.push(`${who} ${w.week_number} a lighter week made smaller`)
      if (!eased) continue
      cut++
      const main = d.exercises.find((e: any) => e.tier === 'tier_1_primary')
      for (const [i, e] of eased.exercises.entries()) { const was = d.exercises[i]
        if (e.sets < 2 && was.sets >= 2) bad.push(`${who} ${e.name} under two`)
        if (e.sets < was.sets - 1 || e.sets > was.sets || e.reps !== was.reps || e.suggested_load_kg !== was.suggested_load_kg || e.intensity !== was.intensity || e.rest !== was.rest) bad.push(`${who} ${said({ w, d, e })} was ${was.sets}x${was.reps}`)
        if (e.superset_label && eased.exercises.some((x: any) => x !== e && x.superset_label?.[0] === e.superset_label[0] && d.exercises.find((y: any) => y.name === x.name).sets === was.sets && x.sets !== e.sets)) bad.push(`${who} ${e.name} its pair keeps more`) }
      if (main && eased.exercises.find((e: any) => e.name === main.name).sets < main.sets && eased.exercises.some((e: any, i: number) => e.name !== main.name && e.sets === d.exercises[i].sets && e.sets > 2 && !e.superset_label && r1(e))) bad.push(`${who} ${main.name} gave before the small work`)
      const undone = undo.undoLighterToday([next], w.week_number, d.day, 0), full = undone.ok && undone.mesocycle[0].days.find((x: any) => x.day === d.day)
      if (!full || full.exercises.some((e: any, i: number) => e.sets !== d.exercises[i].sets) || write.planEasingBack({ ...w, days: [full] }, d.day, monday)) bad.push(`${who} the full session did not come back, or did not stay`)
    }
    none(`10h. sets only, one from an exercise, the main lift last, pairs alike, never a lighter week; "Put the full session back" works (${cut} days)`, bad)
    check('10i. ...and the fixture reaches them', cut > 60, cut)
    {
      // Built by hand, so each rule is met where it binds: a lighter week with sets to spare, a testing week, and a day whose small work is one pair.
      const row = (name: string, sets: number, tier: string, o: any = {}) => ({ name, sets, reps: '8-10', rest: '90 seconds', intensity: 'RPE 7-8', tier, ...o })
      const day = { day: 'Monday', focus: 'Full Body', exercises: [row('Barbell Squats', 4, 'tier_1_primary'), row('Dumbbell Curls', 3, 'tier_3_accessory', { superset_label: 'A1' }), row('Tricep Pushdowns', 3, 'tier_3_accessory', { superset_label: 'A2' })] }
      const at = (o: any) => write.planEasingBack({ week_number: 11, block_number: 3, week_in_block: 3, days: [day], ...o }, 'Monday', monday), sets = (w: any) => w?.days[0].exercises.map((e: any) => e.sets).join()
      check('10j. a lighter week and a testing week are left alone, whatever sets they hold; on a loading one the pair gives and the main lift does not', at({ is_deload: true }) === null && at({ isCalibrationWeek: true }) === null && sets(at({})) === '4,2,2', [sets(at({})), sets(at({ is_deload: true }))])
      // Two sessions running: the same two in the log, the earlier one the first back or an ordinary one.
      const set = (date: string, kg: number, reps: number, k: number, rpe: number | null) => ({ user_id: 'p', date, exercise_id: 'x', exercise_name: 'Barbell Squats', set_number: k + 1, weight_kg: kg, reps_completed: reps, rpe, is_bodyweight: false, is_warmup: false, drop_index: 0, completed_at: `${date}T18:00:00Z` })
      const two = async (eased: boolean | 'last', reps: number, rpe: number | null) => {
        const log = ['2026-11-09', '2026-11-11'].map(d => ({ d, rows: [0, 1, 2].map(k => set(d, 100, reps, k, rpe)) }))
        const slot = (d: string) => ({ kind: 'loading', block: 3, range: [6, 8], opening: [6, 8], sets: 3, otherDay: false, ...(eased && d === (eased === 'last' ? '2026-11-11' : '2026-11-09') ? { eased: true } : {}) })
        return engine.getDoubleProgressionRecommendation('p', 'Barbell Squats', '2026-11-16', 8, { repRangeLow: 6, prescribedSets: 3, readSets: async (b: string) => log.filter(x => x.d < b).pop()?.rows ?? [], planOn: slot, planToday: slot('2026-11-16'),
          experience: 'advanced', flaggedJoints: [], otherInjury: false, pregnant: false, healthKnown: true } as any) }
      const hard = [await two(false, 6, 9.5), await two(true, 6, 9.5), await two('last', 6, 9.5)], top = [await two(false, 8, null), await two(true, 8, null)]
      check('10k. the first session back is never one of two running: not the second Hard that takes a weight down, nor the second at the top that asks', hard[0]?.weightKg < 100 && hard[1]?.weightKg === 100 && hard[2]?.weightKg === 100 && !!top[0]?.easyAsk && !top[1]?.easyAsk, [hard.map(x => x?.weightKg), top.map(x => [x?.weightKg, !!x?.easyAsk])])
    }
    // WITH NO MARK IN THE PLAN (the second review): opened offline, a save that failed, a set ticked before the write. The log alone says which session
    // it was. Moved: he does Monday's session on the Tuesday. Borrowed: on the Monday he trains Wednesday's. All against the ordinary return.
    {
      const off: Record<string, string[]> = { 'no mark': [], moved: [] }, n: Record<string, number> = { 'no mark': 0, moved: 0 }, dragged: string[] = [], heads: string[] = []
      let borrowed = 0
      for (const [who, p] of PEOPLE) for (const [say, how, rpe] of HOW.slice(0, 2)) {
        const b = await live(p, 's1', true, how, rpe)
        for (const way of ['no mark', 'moved'] as const) {
          if (way === 'moved' && p.training_days[1].available) continue
          const a = await live(p, 's1', false, how, rpe, way)
          for (const x of a.seen) { const o = b.seen.find(y => y.w === x.w && y.day === x.day && y.name === x.name); if (!o) continue; n[way]++
            if (x.kg !== o.kg) off[way].push(`${who} ${say} wk${x.w} ${x.day.slice(0, 3)} ${x.name} ${x.kg} for ${o.kg}`)
            if (way === 'no mark' && x.w === 11 && /Bench Press|Deadlifts|Squats$/.test(x.name) && reps({ reps: x.reps })![0] < 6) heads.push(`${who} ${x.name} ${x.kg}`) }
          for (const x of a.printed) { const o = b.printed.find(y => y.w === x.w && y.day === x.day && y.name === x.name); if (o && x.reps === o.reps && x.kg < o.kg - 1e-9) off[way].push(`${who} ${say} printed wk${x.w} ${x.name} ${x.kg} under ${o.kg}`) }
        }
        if (p.training_days[1].available) continue
        // Borrowed: the same day's session comes round again two days later, never under what the ordinary return, borrowed the same way, asks for it.
        const [a, o1] = [await live(p, 's1', false, how, rpe, 'borrowed'), await live(p, 's1', true, how, rpe, 'borrowed')]
        for (const x of a.seen) { const o = o1.seen.find(y => y.w === x.w && y.day === x.day && y.name === x.name && y.reps === x.reps); if (!o) continue; borrowed++; if (x.kg !== o.kg) dragged.push(`${who} ${say} wk${x.w} ${x.day.slice(0, 3)} ${x.name} ${x.kg}, ordinary ${o.kg}`) }
      }
      for (const way of ['no mark', 'moved']) none(`10m. ${way}: every later card and printed week as after the ordinary return (${n[way]} cards)`, off[way])
      console.log(`      week 11, no mark: ${[...new Set(heads)].join('; ')}`)
      none(`10n. a borrowed day: every later card as after the same session done that day in an ordinary return (${borrowed} rows)`, dragged)
      check('10o. ...and the fixtures reach all three', n['no mark'] > 150 && n.moved > 40 && borrowed > 6, [n, borrowed])
      const back = await import(join(ROOT, 'src/lib/back-sessions.ts')), al = await live(PEOPLE[2][1], 's1', false, hi => hi, () => null, 'no mark')
      const found = (rs: any[], m2 = al.m) => back.trainedBacks(m2, AT, PEOPLE[2][1], rs, async () => null).then((l: any[]) => l.map(b => b.date))
      const at = al.first!, own = al.rows.map((s: any) => (s.date === at ? { ...s, own: true } : s)), circuit = al.rows.map((s: any) => (s.date === at ? { ...s, circuit: true } : s))
      const light = al.rows.concat(['2026-10-24', '2026-10-31'].map(d => ({ ...al.rows[0], date: d, own: true, set_number: 51 })))
      const full = al.m.map((w: any) => (w.week_number === 10 ? { ...w, days: w.days.map((d: any) => ({ ...d, exercises: d.exercises.map((e: any) => ({ ...e, eased_back: false })) })) } : w))
      const got = [await found(al.rows), await found(own), await found(circuit), await found(light), await found(al.rows, full), await found(al.rows.filter((s: any) => s.date < '2026-10-16'))]
      check('10p. only the plan\'s own session after the gap is one: not a light workout of his own, a circuit, light work done in between, a day he asked back in full, or a deload he trained through', got[0].includes(at) && got.slice(1).every((l: any) => !l.includes(at)) && got[5].length === 0, got)
      // The two that are read as what they look like: he saw the printed session (no signal) and did it; and, in the two weeks after, the smaller number of sets.
      {
        const wk = al.m[9], one = wk.days.find((d: any) => d.day === 'Monday'), was = one.exercises.find((e: any) => (reps(e)?.[1] ?? 99) < 8 && e.suggested_load_kg)
        const rowsOn = async (_d: string, _w: any, workout: any) => workout.exercises.map((e: any) => ({ ...e, suggested_load_kg: e.name === was.name ? (e.reps === was.reps ? 100 : 80) : e.suggested_load_kg }))
        const did = (kg: number, n: number) => al.rows.map((s: any) => (s.date === at && s.exercise_name === was.name ? { ...s, weight_kg: kg, reps_completed: n } : s))
        const row = async (rs: any[]) => (await back.trainedBacks(al.m, AT, PEOPLE[2][1], rs, rowsOn)).find((b: any) => b.date === at)?.day.exercises.find((e: any) => e.name === was.name)
        const [printed, light1] = [await row(did(100, reps(was)![1])), await row(did(80, 10))]
        check('10t. the printed session done as printed that day is read as it stands, the lighter one as the set it stood for', printed?.eased_back === false && printed.reps === was.reps && light1?.eased_back === true && light1.back_from?.as_kg === 100, [printed, light1])
        const next = al.rows.map((s: any) => s.date).filter((d: string) => d > at).sort()[0], cut = write.planEasingBack(al.m[9], new Date(`${next}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }), at)!
        const small = cut.days.find((d: any) => al.m[9].days.some((x: any) => x.day === d.day && x.exercises.some((e: any, k: number) => e.sets !== d.exercises[k].sets)))!
        const less = (al.rows as any[]).filter(s => s.date !== next || s.set_number <= (small.exercises.find((e: any) => e.name === s.exercise_name)?.sets ?? 99))
        const seenAs = (await back.trainedBacks(al.m, AT, PEOPLE[2][1], less, rowsOn)).find((b: any) => b.date === next)?.day, all = (await back.trainedBacks(al.m, AT, PEOPLE[2][1], al.rows, rowsOn)).find((b: any) => b.date === next)
        check('10u. the smaller session of the two weeks after it, done in full, is the whole of it; one done as printed is left alone', !!seenAs && seenAs.exercises.map((e: any) => e.sets).join() === small.exercises.map((e: any) => e.sets).join() && !all, [next, seenAs?.exercises.map((e: any) => e.sets), small.exercises.map((e: any) => e.sets), !!all])
      }
      // The write itself, for a session moved here from another day: that day is written, with the date it was done on.
      const m5 = await build(PEOPLE[2][1], 's1'), wrote = await write.comeBackToday({ profileId: 'p', profile: PEOPLE[2][1], mesocycle: m5, planCreatedAt: AT, liveWeek: 10, today: dateOf(10, 'Tuesday'), status: lay.layoffStatus('2026-10-16', dateOf(10, 'Tuesday')), lastSessionDate: '2026-10-16', trains: { week: 10, day: 'Monday' } }, async () => null)
      const on = wrote?.days.find((d: any) => d.day === 'Monday')
      check('10q. what an open writes is the session he trains that day, moved or borrowed, and it remembers the date', on?.lightened_from?.on === dateOf(10, 'Tuesday') && write.backSince(m5.map((w: any) => (w.week_number === 10 ? wrote : w)), dateOf(10, 'Friday'), dateOf(10, 'Wednesday'), (w: number, d: string) => dateOf(w, d)) === dateOf(10, 'Tuesday'), on?.lightened_from?.on)
      const app = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8'), trained = readFileSync(join(ROOT, 'src/lib/session-trained.ts'), 'utf8')
      check('10r. App asks which session that is, and writes nothing where the moves were not read', /const trains = createdAt \? await sessionTrainedOn\(id, sweepToday, createdAt/.test(app) && /if \(!trains\) return/.test(app) && /if \(failed \|\|/.test(trained))
      const voice = await import(join(ROOT, 'src/lib/coach-voice.ts'))
      check('10s. the first day back never says the full session is back next week', /two weeks after it have a few sets fewer/i.test(voice.FIRST_BACK_LINE) && /e\.eased_back === true\) \? FIRST_BACK_LINE :/.test(readFileSync(join(ROOT, 'src/components/exercise/TodayPanel.tsx'), 'utf8')))
    }
    // (Source only: the card's own next weight already carries it on these people, so leaving it out moves no printed number here.)
    check('10l. the weeks-ahead forecast reads every logged session through the same reading', (readFileSync(join(ROOT, 'src/lib/reforecast.ts'), 'utf8').match(/(?<!function )setsOfSession\(/g) ?? []).length === (readFileSync(join(ROOT, 'src/lib/reforecast.ts'), 'utf8').match(/(?:asRead|read|named\(id\))\(setsOfSession\(/g) ?? []).length)
  }

  if (run(11)) {
    console.log("\n11. One edit never leaves a day over a beginner's, or a sore back's, most sets")
    const [sess, edit, redo] = await Promise.all(['session-edit', 'mesocycle-edit', 'session-rebuild'].map(m => import(join(ROOT, 'src/lib', `${m}.ts`))))
    const PEOPLE: any[] = []
    for (const [i, mask] of ['1010100', '1101100', '1101110', '1001000'].entries()) for (const len of ['45-60', '60-90']) {
      PEOPLE.push(person(mask, { ...(i % 2 ? F : {}), age: 26 + i * 9, weight_kg: 62 + i * 9, training_experience: 'beginner', fitness_goal: ['hypertrophy', 'fat_loss', 'functional', 'hypertrophy'][i], session_duration_preference: len }))
      PEOPLE.push(person(mask, { age: 40 + i * 5, weight_kg: 84, training_experience: ['novice', 'intermediate', 'advanced', 'intermediate'][i], injuries: ['lower_back'], fitness_goal: ['functional', 'hypertrophy', 'hypertrophy', 'fat_loss'][i], recovery_capacity: i === 3 ? 'low' : 'moderate', session_duration_preference: len }))
    }
    const over: Record<string, string[]> = {}, tries: Record<string, number> = {}
    const see = (road: string, was: any[], next: any[], p: any, tag: string) => {
      tries[road] = (tries[road] ?? 0) + 1; over[road] ??= []
      const cap = plan.sessionSetCap(p, p.training_experience)
      for (const w of next) { const o = was.find(x => x.week_number === w.week_number); if (o === w) continue
        for (const d of w.days) { const n = plan.beginnerWorkingSets(d), b = o.days.find((x: any) => x.day === d.day), had = b ? plan.beginnerWorkingSets(b) : 0
          if (n > cap && n > had) over[road].push(`${tag} w${w.week_number} ${d.day.slice(0, 3)} ${had} > ${n} (most ${cap})`) } }
    }
    for (const [k, p] of PEOPLE.entries()) {
      const m = await build(p, 's1'), week = k % 2 ? 6 : 3, days = m[week - 1].days.filter((d: any) => d.exercises.length > 0)
      now = Date.parse(`${today(week)}T12:00:00Z`)
      for (const d of days) {
        const lifts = d.exercises.filter((e: any) => e.tier !== 'tier_0_primer')
        for (const [i, e] of d.exercises.entries()) if (e.tier !== 'tier_0_primer') {
          const r = sess.removeExerciseFromSession({ mesocycle: structuredClone(m), profile: p, weekNumber: week, dayName: d.day, exIndex: i, scope: i % 2 ? 'today' : 'permanent' })
          see('a removal', m, r.mesocycle, p, `#${k} ${e.name}`)
        }
        for (const e of [lifts[0], lifts[lifts.length >> 1], lifts[lifts.length - 1]]) {
          const to = plan.getConstrainedPool(p, []).find((x: any) => x.substitution_group === entry(e.name).substitution_group && x.mechanics_tier === entry(e.name).mechanics_tier && !d.exercises.some((y: any) => y.name === x.name))
          if (to) see('a swap', m, await quiet(() => edit.swapExerciseInMesocycle({ mesocycle: structuredClone(m), profile: p, currentWeekNumber: week, dayName: d.day, exIndex: d.exercises.indexOf(e), newExercise: to, scope: 'permanent', planCreatedAt: AT })), p, `#${k} ${e.name} to ${to.name}`)
        }
        { const r = await quiet(() => redo.rebuildDayAroundMainLift({ mesocycle: structuredClone(m), profile: p, weekNumber: week, dayName: d.day, exclusions: [], planCreatedAt: AT })); if (r?.mesocycle) see('a session rebuilt', m, r.mesocycle, p, `#${k} ${d.day}`) }
      }
      for (const e of [days[0].exercises[1], days[days.length - 1].exercises[2]]) if (e) see('a ban', m, await quiet(() => edit.banExerciseFromMesocycle({ mesocycle: structuredClone(m), profile: p, bannedName: e.name, exclusions: [e.name], isProtected: (w: number) => w < week, planCreatedAt: AT })), p, `#${k} ${e.name}`)
      now = Date.parse(AT)
    }
    for (const [road, list] of Object.entries(over)) none(`11a. ${road}: no day goes over (${tries[road]} tried)`, list)
    check('11b. ...and every road was walked', ['a removal', 'a swap', 'a session rebuilt', 'a ban'].every(r => (tries[r] ?? 0) > 20), tries)
  }

  if (run(13)) {
    console.log('\n=== 13. Nobody of 140 kg is put on full dips; a floor press, a machine or a bench has the place ===')
    const base = await import(join(ROOT, 'src/lib/training-base.ts')), bad: string[] = [], thin: string[] = []
    let plans = 0
    const isDip = (n: string) => /^(Chest|Tricep) Dips$/.test(n)
    for (const lvl of ['intermediate', 'advanced']) for (const training_style of ['bodybuilding', 'hybrid']) for (const equipment_access of ['full_gym', 'home_gym']) for (const [mask, height_cm] of [['1010100', 178], ['1101100', 190]] as [string, number][]) {
      const m = await build(person(mask, { weight_kg: 140, height_cm, training_experience: lvl, training_style, equipment_access, session_duration_preference: '60-90' }), 'dip')
      plans++
      for (const w of m) for (const d of w.days) for (const e of d.exercises) if (isDip(e.name)) bad.push(`${lvl} ${training_style} ${equipment_access} w${w.week_number} ${e.name}`)
      if (!m.every((w: any) => w.days.some((d: any) => d.exercises.some((e: any) => entry(e.name)?.movement_pattern === 'horizontal_push')))) thin.push(`${lvl} ${training_style} ${equipment_access}`)
    }
    none(`13a. ${plans} plans, no chest or triceps dip on his whole weight`, bad)
    none('13b. ...and every week still presses', thin)
    const trained = person('1010100', { weight_kg: 88, height_cm: 185, training_experience: 'advanced', training_style: 'bodybuilding', session_duration_preference: '60-90' })
    check('13c. a strong man of 88 kg keeps his', (await build(trained, 'dip')).some((w: any) => w.days.some((d: any) => d.exercises.some((e: any) => isDip(e.name)))))
    const big = person('1010100', { id: 'dip1', weight_kg: 140, training_experience: 'advanced' })
    base.noteTrainingHistory('dip1', { baseWeeks: 6, provenMoves: ['Chest Dips'] })
    const now1 = plan.givesWayOnRebuild(entry('Chest Dips'), big), other = plan.givesWayOnRebuild(entry('Chest Dips'), { ...big, id: 'dip2' })
    check('13d. a rebuild takes one out of a saved plan, never one he has logged', !now1 && other, [now1, other])
  }

  if (run(12)) {
    console.log('\n=== 12. With a health tick a rebuild prices what he has logged from his own sets ===')
    const base = await import(join(ROOT, 'src/lib/training-base.ts'))
    const bp: any = { ...person('1010100', { age: 48, weight_kg: 88 }), id: 'hl1', health_conditions: ['high_blood_pressure'], training_experience: 'intermediate' }
    const m = await build(bp, 'hl')
    const isLift = (e: any) => /^tier_1/.test(e.tier) && e.suggested_load_kg >= 30
    const first = m[5].days.flatMap((d: any) => d.exercises).find((e: any) => isLift(e))
    const top = (r: string) => Number(/(\d+)\s*$/.exec(r)![1])
    const est = first.suggested_load_kg
    // He lifts a good deal more than the careful estimate, by his own log; one lift he never logged has only the plan's word.
    const saved = m.map((w: any) => w.is_deload || w.isCalibrationWeek ? w : { ...w, days: w.days.map((d: any) => ({ ...d, exercises: d.exercises.map((e: any) => e.name === first.name ? { ...e, suggested_load_kg: est * 1.6, load_from_log: true, per_set_load: undefined } : e) })) })
    const go = async (logs: Record<string, number>, q = { ...bp, session_duration_preference: '45-60' }, given = saved) => {
      base.noteTrainingHistory(bp.id, { baseWeeks: 6, provenMoves: [], loggedMaxKg: logs })
      now = Date.parse(`${today(5)}T12:00:00Z`)
      const r = await quiet(() => rebuild.rebuildFromCurrentWeek(q, [], structuredClone(given), 5, context(5), { seedKey: 'hl', ...rebuild.rebuildKeepFor(q, rebuild.detectPlanInvalidation(bp, q)) }))
      now = Date.parse(AT)
      if (!r.ok) throw new Error(r.error)
      return r.mesocycle.filter((w: any) => w.week_number >= 5 && !w.is_deload && !w.isCalibrationWeek).flatMap((w: any) => w.days.flatMap((d: any) => d.exercises.filter((e: any) => e.name === first.name).map((e: any) => ({ w: w.week_number, reps: e.reps, kg: e.suggested_load_kg, own: !!e.load_from_log }))))
    }
    const max = est * 2.1
    const got = await go({ [first.name]: max }), none1 = await go({}, undefined, m), low = await go({ [first.name]: est * 1.1 })
    const allows = (r: any, x: number) => x / (1 + (top(r.reps) + 4) / 30)
    console.log(`      ${first.name}: untested ${est} kg; his plan had moved to ${(est * 1.6).toFixed(1)}; logged max ${max.toFixed(0)}: now ${got.map((r: any) => `w${r.w} ${r.reps} ${r.kg}`).slice(0, 4).join(', ')}`)
    check('12a. the lift is on the rebuilt weeks', got.length > 3 && none1.length > 3, { got: got.length, none: none1.length })
    none('12b. never over what his logged max allows with four left', got.filter((r: any) => r.kg > allows(r, max) + 0.01).map((r: any) => JSON.stringify(r)))
    check('12c. ...and never the untested estimate: his sets are read', got.every((r: any) => r.own) && got.some((r: any) => r.kg > est * 1.15), got.slice(0, 4))
    none('12d. a log that supports less than the plan had moved to brings it down', low.filter((r: any) => r.kg > allows(r, est * 1.1) + 0.01).map((r: any) => JSON.stringify(r)))
    check('12e. with nothing logged the careful estimate stands', none1.every((r: any) => !r.own && r.kg <= est * 1.15), none1.slice(0, 4))
    const preg = await go({ [first.name]: max }, { ...bp, health_conditions: ['high_blood_pressure', 'pregnancy'], session_duration_preference: '45-60', gender: 'female' })
    check('12f. pregnant, no logged weight is written in', preg.every((r: any) => r.kg <= est * 1.15), preg.slice(0, 4))
    const read = base.loggedMaxFrom([{ exercise_name: 'A', weight_kg: 100, reps_completed: 10 }, { exercise_name: 'A', weight_kg: 200, reps_completed: 10, is_warmup: true }, { exercise_name: 'A', weight_kg: 200, reps_completed: 10, drop_index: 1 }, { exercise_name: 'A', weight_kg: 300, reps_completed: 1 }])
    check('12g. his max is read from working sets only', Math.abs(read.A - 133.33) < 0.1, read)
    check('12h. the rebuild reads it from the log, circuits left out', /loggedMaxKg: loggedMaxFrom\([^\n]*!isCircuitSet\(/.test(readFileSync(join(ROOT, 'src/lib/plan-edit-context.ts'), 'utf8')))
  }

  // ------------------------------------------------------------- 21: the hamstring step never costs a block its hamstrings.
  const load1 = async (m: string) => { try { return await import(join(ROOT, 'src/lib', `${m}.ts`)) } catch { return {} as any } }
  const Q = (mask: string, o: any) => person(mask, { training_style: 'hybrid', ...o })
  const tops1 = (m: any[]) => new Map(m.flatMap(w => rows([w]).filter(r => r.e.suggested_load_kg > 0).map(r => [`${r.e.name}|${w.week_number}|${r.d.day}`, r.e.suggested_load_kg] as [string, number])))
  const HIPS: [string, any][] = [
    ['q10', Q('0101010', { age: 19, weight_kg: 142, activity_level: 'active', fitness_goal: 'functional', training_experience: 'advanced', injuries: ['hips'], conditioning_preference: 'avoid' })],
    ...(['hips', 'knees', ''] as const).flatMap(j => (['functional', 'hypertrophy', 'conditioning'] as const).flatMap(g => (['novice', 'intermediate', 'advanced'] as const).map(x =>
      [`${j || 'none'} ${g} ${x}`, Q('0101010', { age: 33, weight_kg: 108, fitness_goal: g, training_experience: x, injuries: j ? [j] : [] })] as [string, any]))),
  ]
  if (run(21)) {
    console.log('\n=== 21. Three full-body days: the hamstring step never costs a block its hamstrings ===')
    const vol = await load1('weekly-volume'), hams = (w: any) => w.days.flatMap((d: any) => d.exercises).reduce((n: number, e: any) => { const x = entry(e.name); return n + (x && e.tier !== 'tier_0_primer' ? (vol.muscleShare(x).hamstrings ?? 0) * e.sets : 0) }, 0)
    const bad: string[] = [], left: string[] = []
    let both = 0, gains = 0, kept1 = 0
    for (const [who, p] of HIPS) {
      const seeds = (f: () => any) => quiet(() => { plan.setRandomSource(seeded.seededRngFromKey(who)); try { return f() } finally { plan.resetRandomSource() } })
      const base = await seeds(() => plan.generateExercisePlan(structuredClone(p), []).plan), without = base[0].drawn_without
      const drawn = (b: any[]) => seeds(() => plan.generateMesocycle(structuredClone(p), structuredClone(b), [], undefined, AT))
      const got = await drawn(base)
      if (got.some((w: any) => w.days.some((d: any) => 'drawn_without' in d))) left.push(who)
      if (!without) continue
      both++
      const old = await drawn(without), loading = got.map((w: any, k: number) => [w, old[k]]).filter(([w]: any) => !w.is_deload)
      for (const [w, o] of loading) if (hams(w) < hams(o) - 0.01) bad.push(`${who} wk${w.week_number} ${hams(o)} to ${hams(w)}`)
      if (loading.some(([w, o]: any) => hams(w) > hams(o) + 0.01)) gains++; else kept1++
    }
    none(`21a. no loading week holds fewer hamstring sets than the plan without the swap (${both} plans)`, bad)
    check(`21b. ...and the fixture reaches both answers: ${gains} gain, ${kept1} keep the lift that stood there`, gains > 3 && kept1 > 0, [both, gains, kept1])
    none('21c. the week it was weighed against never stays on a plan', left)
  }

  // ------------------------------------------------------------- 22: a start-up write never goes over his edit.
  if (run(22)) {
    console.log('\n=== 22. A start-up check never writes over an edit he makes meanwhile ===')
    const live = await load1('plan-live'), store = await load1('mesocycle-persistence'), { setSupabaseClient } = await load1('supabase')
    const m = await build(NOV, 'edit'), w5 = m[4], di = w5.days.findIndex((d: any) => d.exercises.length > 3), day = w5.days[di].day
    const dayOf = (w: any) => w.days.find((d: any) => d.day === day), names = (w: any) => dayOf(w).exercises.map((e: any) => e.name).join('|')
    const edit = (f: (x: any[]) => any[]) => ({ ...w5, days: w5.days.map((d: any) => (d.day === day ? { ...d, exercises: f(d.exercises) } : d)) })
    const row = dayOf(w5).exercises
    // What a check does: a kilo on every lift, a note on the week.
    const checked = { ...w5, weekNote: 'checked', days: w5.days.map((d: any) => ({ ...d, exercises: d.exercises.map((e: any) => (e.suggested_load_kg ? { ...e, suggested_load_kg: e.suggested_load_kg + 1 } : e)) })) }
    const EDITS: [string, any][] = [['removed', edit(x => x.filter((_, i) => i !== 2))], ['swapped', edit(x => x.map((e, i) => (i === 2 ? { ...e, name: 'Wall Sit', suggested_load_kg: undefined } : e)))], ['added', edit(x => [...x, { ...x[1], name: 'Dumbbell Curls', suggested_load_kg: 9, added_by_person: true }])], ['sets', edit(x => x.map((e, i) => (i === 1 ? { ...e, sets: 9 } : e)))]]
    if (!live.mergeWeek) check('22a. (this tree has no such thing)', false)
    else {
      const bad: string[] = []
      for (const [what, his] of EDITS) {
        const got = live.mergeWeek(w5, checked, his)
        if (names(got) !== names(his)) bad.push(`${what}: ${names(got)}`)
        if (what === 'sets' && dayOf(got).exercises[1].sets !== 9) bad.push('his sets went')
        if (what === 'added' && dayOf(got).exercises.at(-1).suggested_load_kg !== 9) bad.push('his added row changed')
        if (got.weekNote !== 'checked' || dayOf(got).exercises[0].suggested_load_kg !== dayOf(checked).exercises[0].suggested_load_kg || got.days.some((d: any, i: number) => d.day !== day && d.exercises.some((e: any, k: number) => e.suggested_load_kg !== checked.days[i].exercises[k].suggested_load_kg))) bad.push(`${what}: what the check changed elsewhere did not land`)
      }
      none('22a. removed, swapped, added or its sets changed: his stands, and the check still lands on every row he left alone', bad)
      // Down the real save, against a store that takes its time; his edit at each moment of it.
      const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
      const saved: any[] = []
      let takes = 60
      setSupabaseClient({ from: () => ({ upsert: async (r: any) => { await wait(takes); saved.push(structuredClone(r)); return { error: null } } }) })
      const lost: string[] = []
      for (const [what, his] of EDITS) for (const at of ['before', 'shown', 'during', 'overtakes', 'after']) {
        const id = `${what}${at}`; saved.length = 0; takes = 60
        live.notePlanShown(id, m)
        const mine = async () => { if (at === 'shown') live.notePlanShown(id, m.map(w => (w === w5 ? his : w))); await store.saveMesocycleWeek(id, his) }
        let first: Promise<unknown> | null = null
        if (at === 'before' || at === 'shown') first = mine()
        const check1 = store.saveChangedWeeks(id, m, m.map(w => (w === w5 ? checked : w)))
        if (at === 'during' || at === 'overtakes') { await wait(20); if (at === 'overtakes') takes = 5; first = mine() }
        await check1
        if (at === 'after') first = mine()
        await first; await wait(80)
        const last = saved.at(-1), stored = { ...w5, days: last.days }
        if (names(stored) !== names(his) || (what === 'sets' && dayOf(stored).exercises[1].sets !== 9)) lost.push(`${what} ${at}: ${names(stored)}`)
      }
      none('22b. saved before it, only drawn, while it is on its way (landing after it or before it) or once it is done: storage ends as he left it', lost)
      saved.length = 0; live.notePlanShown('few', structuredClone(m))
      await store.saveChangedWeeks('few', m, m.map(w => (w === w5 ? checked : w)))
      check('22c. only the week it changed is sent', saved.length === 1 && saved[0].week_number === 5, saved.map(r => r.week_number))
      saved.length = 0
      setSupabaseClient({ from: () => ({ upsert: async () => ({ error: new Error('no signal') }) }) })
      const his = EDITS[0][1]
      live.notePlanShown('failed', m); await store.saveMesocycleWeek('failed', his).catch(() => {})
      check('22d. a save of his that failed never happened: the plan is what the screen holds', live.latestWeek('failed', w5) === w5)
      live.notePlanShown('drawn', m); live.notePlanShown('drawn', m.map(w => (w === w5 ? his : w)))
      check('22h. an edit the screen shows is the plan, whatever a check read before it', live.latestWeek('drawn', w5) === his)
      const read = m.map(w => ({ ...w })), sentAt = live.noteSending('read', his)
      const during = live.latestPlan('read', read, Date.now()); sentAt(true)
      check('22e. a read that began before his save landed is laid under it', during[4] === his && during[0] === read[0], names(during[4]))
      const src = (f: string) => readFileSync(join(ROOT, 'src', f), 'utf8').replace(/\/\/[^\n]*/g, '')
      const bare = ['lib/block-review.ts', 'lib/block-consistency.ts', 'lib/ceiling-reconcile.ts'].filter(f => !/saveChangedWeeks\(/.test(src(f)) || /\bsaveMesocycle(?:Week)?\(/.test(src(f)))
      none('22f. the start-up checks save through it, and by no other way', bare)
      check('22g. App says what the screen holds on every draw', /notePlanShown\(\s*[^)]*mesocycle/.test(src('App.tsx')))
    }
  }

  // ------------------------------------------------------------- 23: what he added himself gives last.
  if (run(23)) {
    console.log('\n=== 23. What he added himself gives last ===')
    const se = await load1('session-edit'), vol = await load1('weekly-volume'), bad: string[] = [], gave: string[] = [], alone: string[] = []
    let n = 0
    const PEOPLE: [string, any][] = [
      ['q41', Q('1010100', { ...F, height_cm: 164, age: 33, weight_kg: 112, activity_level: 'active', fitness_goal: 'fat_loss', training_style: 'functional', recovery_capacity: 'low', injuries: ['elbows', 'knees'], health_conditions: ['pregnancy'] })],
      ['q92', Q('1010100', { age: 72, weight_kg: 108, equipment_access: 'bodyweight', session_duration_preference: '60-90', recovery_capacity: 'low', conditioning_preference: 'love' })],
      ['q107', Q('0101010', { ...F, height_cm: 164, age: 64, weight_kg: 112, activity_level: 'moderate', fitness_goal: 'functional', equipment_access: 'home_gym', injuries: ['elbows', 'knees'] })],
      ['q128', Q('1001000', { age: 24, weight_kg: 142, activity_level: 'active', training_style: 'functional', session_duration_preference: '20-30', injuries: ['hips'], conditioning_preference: 'avoid' })],
      ...(['bodyweight', 'home_gym', 'full_gym'] as const).flatMap(k => (['fat_loss', 'functional', 'hypertrophy'] as const).map(g => [`${k} ${g}`, Q('1010100', { age: 40, equipment_access: k, fitness_goal: g })] as [string, any])),
    ]
    for (const [who, p] of PEOPLE) for (const w of [(await build(p, who))[5]]) for (const d of w.days.filter((x: any) => x.exercises.length)) for (const name of ['Lateral Raises', 'Band Pull-Aparts', 'Dumbbell Curls', 'Push-Ups', 'Bent-Over Dumbbell Row', 'Face Pulls', 'Dumbbell Shoulder Press']) {
      if (!entry(name) || d.exercises.some((x: any) => x.name === name)) continue
      const at = { profile: p, weekNumber: w.week_number, dayName: d.day, scope: 'today' as const }
      const one = await quiet(() => se.addExerciseToSession({ ...at, mesocycle: [structuredClone(w)], entry: entry(name), load: null })).then((r: any) => r.mesocycle), dd = one[0].days.find((x: any) => x.day === d.day)
      for (const [i, e] of dd.exercises.entries()) {
        if (e.added_by_person || !/push|pull|isolation/.test(entry(e.name)?.movement_pattern ?? '')) continue
        const next = (await quiet(() => se.removeExerciseFromSession({ ...at, mesocycle: one, exIndex: i }))).mesocycle
        n++
        for (const nd of next[0].days) for (const x of nd.exercises) { const was = one[0].days.find((y: any) => y.day === nd.day).exercises.find((y: any) => y.name === x.name); if (!was || x.sets >= was.sets) continue
          // (Small work the same way, push or pull, or for the same muscle where it is neither, and still over its floor: that one could have given.)
          const way = (e: any) => /push/.test(entry(e.name)?.movement_pattern ?? '') ? 'push' : /pull/.test(entry(e.name)?.movement_pattern ?? '') ? 'pull' : '', first = (e: any) => Object.entries(vol.muscleShare(entry(e.name)!)).filter(([, v]) => v === 1).map(([k]) => k)
          // (A rear delt raise is a pull that trains no back: it cannot give where the back has too much against
          // the chest; and a press for the shoulders gives its set TO a chest press, which cannot stand in for it.)
          const trains = (e: any, m: string) => db.muscleGroupsOf(entry(e.name)!).includes(m)
          const rest = rows(next).filter(r => !r.e.added_by_person && r.e.sets > 2 && /tier[23]/.test(r.x.mechanics_tier) && !r.e.in_main_place && !db.isRehabOnly(r.x) && (way(x) ? way(r.e) === way(x) && (trains(r.e, 'back') || !trains(x, 'back')) && (trains(x, 'chest') || !trains(r.e, 'chest')) : first(r.e).some(m => first(x).includes(m))))
          ;(!x.added_by_person ? gave : rest.length > 0 ? bad : alone).push(`${who} ${d.day.slice(0, 3)} without ${e.name}: ${x.name} ${was.sets} to ${x.sets}${x.added_by_person ? `, ${rest.map(said).join('; ')}` : ''}`) }
      }
    }
    none(`23a. an edit's own trims never take a set off a row he added while another could give (${n} edits)`, bad)
    check(`23b. ...and they do take sets elsewhere (${gave.length}), and off his row only when nothing else that way is over two (${alone.length})`, gave.length > 5, gave.length)
  }

  // ------------------------------------------------------------- 24: a weight nobody has lifted climbs one step a block.
  if (run(24)) {
    console.log('\n=== 24. A weight nobody has lifted yet climbs one step a block ===')
    const climb = await load1('guessed-climb')
    const tops = (m: any[]) => { const out = new Map<string, number[]>(); for (const b of [...new Set(m.map(w => w.block_number))]) for (const w of [m.filter(x => x.block_number === b && !x.is_deload && !x.isCalibrationWeek)]) { const t = new Map<string, number>(); for (const r of rows(w).filter(r => r.e.suggested_load_kg > 0)) t.set(r.e.name, Math.max(t.get(r.e.name) ?? 0, r.e.suggested_load_kg)); for (const [k, v] of t) out.set(k, [...(out.get(k) ?? []), v]) } return out }
    const WHO: [string, any, boolean][] = [
      ['a man of 79', person('1010100', { age: 79, weight_kg: 74 }), true], ['a woman of 76', person('1001000', { ...F, age: 76, weight_kg: 61, height_cm: 160, fitness_goal: 'functional', equipment_access: 'home_gym' }), true],
      ['high blood pressure', person('1010100', { age: 47, health_conditions: ['high_blood_pressure'], training_experience: 'novice', fitness_goal: 'fat_loss', equipment_access: 'home_gym' }), true],
      ['neither, 30', person('1101100', { age: 30, training_experience: 'intermediate' }), false], ['neither, 45', person('1010100', { ...F, age: 45, weight_kg: 66, height_cm: 165, training_experience: 'novice' }), false],
    ]
    const bad: string[] = [], big: string[] = []
    let small = 0
    for (const [who, p, every] of WHO) for (const seed of ['c1', 'c2', 'c3']) for (const [name, t] of tops(await build(p, seed))) {
      const x = entry(name), iso = /isolation/.test(x.mechanics_tier)
      for (let k = 1; k < t.length; k++) {
        const over = t[k] > t[k - 1] + load.smallestStepKg(x) + 0.01
        if (every || (iso && t[k - 1] <= 12)) { small++; if (over) bad.push(`${who} ${name} ${t[k - 1]} to ${t[k]}`) } else if (over) big.push(`${who} ${name}`)
      }
    }
    none(`24a. from 75 or with a health tick every lift, and everybody's small single-joint moves, by one step a block (${small} blocks)`, bad)
    check(`24b. ...and nobody else's bigger lifts are held by it (${big.length} climb by more)`, big.length > 3, big.length)
    if (climb.holdGuessedClimb) {
      const ex = (name: string, kg: number, o: any = {}) => ({ name, sets: 3, reps: '8-10', rest: '90 seconds', intensity: 'RPE 7', tier: 'tier_2_compound', suggested_load_kg: kg, suggested_load: `${kg} kg`, ...o })
      const wk = (n: number, b: number, kg: number, o: any = {}, e: any = {}) => ({ week_number: n, block_number: b, week_in_block: 1, days: [{ day: 'Monday', focus: 'Full Body', exercises: [ex('Leg Press', kg, e)] }], ...o })
      const go = (weeks: any[], p: any, stated = false) => { climb.holdGuessedClimb(weeks, p, () => stated); return weeks.map(w => w.days[0].exercises[0].suggested_load_kg) }, st = load.smallestStepKg(entry('Leg Press')), old = person('1010100', { age: 79 })
      const plan3 = () => [wk(1, 1, 30, { isCalibrationWeek: true }), wk(2, 1, 40), wk(5, 2, 80), wk(8, 2, 50, { is_deload: true }), wk(9, 3, 100)]
      const held = go(plan3(), old)
      check('24c. each block from the one before it, the testing week no part of it, a lighter week never raised', held[1] === 40 && held[2] === 40 + st && held[3] <= held[2] && held[4] === 40 + 2 * st, held)
      check('24d. at 74 with nothing ticked, or a weight he gave us, nothing moves', go(plan3(), person('1010100', { age: 74 })).join() === '30,40,80,50,100' && go(plan3(), old, true).join() === '30,40,80,50,100')
      const small = (kg: number, next: number) => { const w = [wk(2, 1, kg), wk(5, 2, next)].map(x => ({ ...x, days: x.days.map((d: any) => ({ ...d, exercises: d.exercises.map((e: any) => ({ ...e, name: 'Lateral Raises' })) })) })); return go(w, person('1010100', { age: 30 }))[1] }
      check('24f. at 30 a small single-joint move climbs a step and one past 12 kg is left alone', small(6, 12) === 6 + load.smallestStepKg(entry('Lateral Raises')) && small(14, 20) === 20, [small(6, 12), small(14, 20)])
      const goblet = [wk(2, 1, 8), wk(5, 2, 12)].map(w => ({ ...w, days: w.days.map((d: any) => ({ ...d, exercises: d.exercises.map((e: any) => ({ ...e, name: 'Goblet Squats' })) })) }))
      check('24g. at 30 a leg press is left alone, and so is a light goblet squat', go(plan3(), person('1010100', { age: 30 })).join() === '30,40,80,50,100' && go(goblet, person('1010100', { age: 30 })).join() === '8,12')
      check('24e. a weight he set himself is his', go([wk(2, 1, 40), wk(5, 2, 80, {}, { weight_set_by_user: true })], old)[1] === 80)
    } else check('24c. (this tree has no such rule)', false)
  }

  // ------------------------------------------------------------- 25: the third review, on the return.
  if (run(25)) {
    console.log('\n=== 25. The return, at its edges: how it is read, missed reps, 20 to 22 days, late and wrong-day logs, a clock change ===')
    const [card, lay, engine, back, sbm, eased, hist] = await Promise.all(['todays-card-weights', 'layoff', 'progression-engine', 'back-sessions', 'supabase', 'eased-log', 'training-base'].map(load1))
    const p = person('1010100', { id: 'p', training_experience: 'intermediate' }), m = await build(p, 'edges'), idOf = (n: string) => db.getExerciseId(n)
    const dateOf = (w: number, d: string) => today(w, DAYS.indexOf(d)), plus = (d: string, n: number) => new RealDate(RealDate.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
    const lifts = (w: number, d: string) => m[w - 1].days.find((x: any) => x.day === d).exercises.filter((e: any) => e.tier !== 'tier_0_primer')
    const set = (date: string, e: any, k: number, kg: number, n: number, o: any = {}) => ({ user_id: 'p', date, exercise_id: idOf(e.name), exercise_name: e.name, set_number: k + 1, weight_kg: kg, reps_completed: n, rpe: null, is_bodyweight: !kg, is_warmup: false, drop_index: 0, completed_at: `${date}T18:00:00Z`, ...o })
    const session = (w: number, d: string, date = dateOf(w, d), f = (e: any) => ({ kg: e.suggested_load_kg ?? 0, n: reps(e)?.[1] ?? 10 })) => lifts(w, d).flatMap((e: any) => Array.from({ length: e.sets }, (_, k) => { const x = f(e); return set(date, e, k, x.kg, x.n) }))
    const readsOf = (log: any[]): any => { const reader = (id: string) => async (b: string) => { const l = log.filter(x => x.exercise_id === id && x.date < b), d = l.reduce((x, y) => (y.date > x ? y.date : x), ''); return l.filter(x => x.date === d) }
      return { trainingRows: async () => log, lastSessionSets: async (_u: string, id: string, b: string) => reader(id)(b), sessionReader: (_u: string, id: string) => reader(id), recommendation: (u: string, n: string, d: string, h: number, c: any = {}) => engine.getDoubleProgressionRecommendation(u, n, d, h, { ...c, readSets: c.readSets ?? reader(idOf(n)) }) } }
    const show = async (log: any[], w: number, d: string, date = dateOf(w, d), reads: any = readsOf(log)) => { now = Date.parse(`${date}T12:00:00Z`); const wk = m[w - 1], workout = wk.days.find((x: any) => x.day === d), last = log.map(x => x.date).filter(x => x < date).sort().at(-1) ?? null, status = lay.layoffStatus(last, date)
      const c = await quiet(() => card.todaysCardWeights({ profileId: 'p', today: date, liveWeek: w, workout, liveWeekPlan: wk.days, mesocycle: [...m], planCreatedAt: AT, currentWeek: wk, profile: p, layoff: status }, reads)); now = Date.parse(AT)
      return workout.exercises.map((e: any) => card.liveRowExercise(e, { progressedLoads: c.loads, progressedAddedLoads: c.added, layoff: status, profile: p, notes: c.notes }).rowEx).filter((e: any) => e.tier !== 'tier_0_primer') }
    const backs = async (log: any[]) => (await quiet(() => back.trainedBacks(m, AT, p, log, async () => null))).map((b: any) => b.date)
    const block1 = [1, 2, 3, 4].flatMap(w => ['Monday', 'Wednesday', 'Friday'].flatMap(d => session(w, d))), five = [...block1, ...session(5, 'Monday')]

    // How often the log is read, through the app's own reads, whatever his history.
    const counts: Record<string, number> = {}
    for (const weeks of [[9, 10], [6, 10], [2, 6, 10], [12, 13], [2, 6, 10, 13], [1, 4, 7, 10, 13]]) {
      const log = weeks.flatMap(w => session(w, 'Monday')).map((x, i) => ({ ...x, id: `s${i}`, session_id: `d${x.date}`, unit: 'kg' }))
      let calls = 0
      sbm.setSupabaseClient({ auth: { getSession: async () => ({ data: { session: null } }) }, from: (t: string) => { const keep: ((x: any) => boolean)[] = []; const q: any = new Proxy({}, { get: (_x, k: string) => (k === 'then' ? (ok: any) => { calls++; ok({ data: t === 'exercise_set_logs' ? log.filter(x => keep.every(f => f(x))).sort((a, b) => b.completed_at.localeCompare(a.completed_at)) : [], error: null }) } : (...a: any[]) => { if (k === 'eq' && a[0] !== 'user_id') keep.push(x => x[a[0]] === a[1]); if (k === 'lt') keep.push(x => x[a[0]] < a[1]); if (k === 'gte') keep.push(x => x[a[0]] >= a[1]); return q }) }); return q } })
      const w = weeks.at(-1)!, date = dateOf(w, 'Wednesday'), wk = m[w - 1]; now = Date.parse(`${date}T12:00:00Z`)
      await quiet(() => card.todaysCardWeights({ profileId: `reads${weeks.join('')}`, today: date, liveWeek: w, workout: wk.days.find((x: any) => x.day === 'Wednesday'), liveWeekPlan: wk.days, mesocycle: [...m], planCreatedAt: AT, currentWeek: wk, profile: { ...p, id: 'p' }, layoff: lay.layoffStatus(dateOf(w, 'Monday'), date) }))
      counts[weeks.join()] = calls; now = Date.parse(AT)
    }
    console.log(`      reads for one card, by the weeks he trained: ${JSON.stringify(counts)}`)
    check('25a. a card reads the log no more than five times more, however many times he has been away', counts['9,10'] > 5 && counts['12,13'] > 5 && ['6,10', '2,6,10'].every(k => counts[k] <= counts['9,10'] + 5) && ['2,6,10,13', '1,4,7,10,13'].every(k => counts[k] <= counts['12,13'] + 5), counts)

    // The return, missed; and done as asked beside it, so the check binds.
    const returned = async (short: number) => { const asked = await show(five, 9, 'Monday'); const log = [...five, ...asked.flatMap((e: any) => Array.from({ length: e.sets }, (_, k) => set(dateOf(9, 'Monday'), e, k, e.suggested_load_kg ?? 0, Math.max(1, short > 0 ? reps(e)![0] - short : reps(e)![1]), short > 0 ? { rpe: 10 } : {})))]; return { asked, next: await show(log, 10, 'Monday') } }
    const over: string[] = [], raised: string[] = []
    for (const short of [1, 3]) { const r = await returned(short); for (const e of r.next) { const a = r.asked.find((x: any) => x.name === e.name); if (a?.suggested_load_kg && e.suggested_load_kg > a.suggested_load_kg + 0.01) over.push(`${short} short ${e.name} ${a.suggested_load_kg} to ${e.suggested_load_kg}`) } }
    { const r = await returned(0); for (const e of r.next) { const a = r.asked.find((x: any) => x.name === e.name); if (a?.suggested_load_kg && e.suggested_load_kg > a.suggested_load_kg + 0.01) raised.push(e.name) } }
    none('25b. short of what was asked on the first day back, nothing is asked for at more than he lifted', over)
    check(`25c. ...and done as asked, it is read as the set it stood for (${raised.join(', ')})`, raised.length > 0)

    const last = dateOf(5, 'Monday'), gap = async (n: number) => (await backs([...five, ...session(9, 'Monday', plus(last, n))])).includes(plus(last, n))
    check('25d. twenty days away is not one, twenty-one and twenty-two are', !(await gap(20)) && await gap(21) && await gap(22), [await gap(20), await gap(21), await gap(22)])
    const tz = process.env.TZ, clocks: string[] = []
    for (const zone of ['Europe/London', 'America/New_York', 'Australia/Lord_Howe', 'Pacific/Auckland']) { process.env.TZ = zone; const got = [await gap(20), await gap(21), await gap(22)].join(); if (got !== 'false,true,true') clocks.push(`${zone} ${got}`) }
    if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz
    none('25e. ...the same across the clocks changing (25 October is inside it)', clocks)
    const fortnight = [1, 3, 5, 7, 9, 11].flatMap(w => session(w, 'Monday'))
    check('25f. somebody who trains every second Monday is never back from a break', (await backs(fortnight)).length === 0, await backs(fortnight))
    const ret = dateOf(9, 'Monday'), returnLog = session(9, 'Monday', ret)
    check('25g. a session of the weeks between, logged late, takes the return away; one logged late from before the break does not', !(await backs([...five, ...returnLog, ...session(7, 'Monday', dateOf(7, 'Monday'))])).includes(ret) && (await backs([...five.filter(x => x.date !== dateOf(4, 'Friday')), ...returnLog, ...session(4, 'Friday')])).includes(ret))
    const wrong = await quiet(() => back.trainedBacks(m, AT, p, [...five, ...session(9, 'Monday', plus(ret, 1))], async () => null))
    check('25h. logged on the wrong day, it is still the session it was, on the day it says', wrong.length === 1 && wrong[0].date === plus(ret, 1) && wrong[0].day.day === 'Monday', wrong.map((b: any) => [b.date, b.day.day]))
    // A new plan begun inside the gap: his first session of it is in its testing week, and a test is read as it stands.
    const fresh = [set('2026-08-05', { name: 'Barbell Bench Press' }, 0, 80, 8), ...session(1, 'Monday')], found = await quiet(() => back.trainedBacks(m, AT, p, fresh, async () => null)), plain = eased.readAsOrdinary(m, AT, dateOf(2, 'Monday'), p, found)
    const main = lifts(1, 'Monday').find((e: any) => e.suggested_load_kg), rowsIn = fresh.filter((x: any) => x.exercise_id === idOf(main.name) && x.date === dateOf(1, 'Monday'))
    check('25i. a new plan begun inside the gap: its testing week is read as he lifted it', m[0].isCalibrationWeek === true && rowsIn.length > 0 && JSON.stringify(plain.log(idOf(main.name), rowsIn)) === JSON.stringify(rowsIn))

    // The climb rule never takes a lift he has logged down, whatever rebuilds the plan.
    const old = person('1010100', { id: 'old', age: 78, weight_kg: 74, training_experience: 'intermediate' }), drawn = await build(old, 'climb')
    const names = [...new Set(rows(drawn).filter(r => r.e.suggested_load_kg > 0).map(r => r.e.name))], half = names.filter((_, i) => i % 2 === 0)
    const gen = (logged: Record<string, number>) => { hist.noteTrainingHistory('old', { baseWeeks: 6, provenMoves: [], loggedMaxKg: logged }); kept.clear(); return build(old, 'climb') }
    const without = tops1(await gen(Object.fromEntries(names.map(n => [n, 100])))), some = tops1(await gen(Object.fromEntries(half.map(n => [n, 100])))), none25 = tops1(await gen({}))
    hist.noteTrainingHistory('old', { baseWeeks: 0, provenMoves: [] }); kept.clear()
    const lower = half.filter(n => [...some.keys()].some(k => k.startsWith(`${n}|`) && some.get(k)! < without.get(k)! - 0.01)), heldBack = names.filter(n => !half.includes(n) && [...some.keys()].some(k => k.startsWith(`${n}|`) && some.get(k)! < without.get(k)! - 0.01))
    check(`25j. a lift he has logged is never held to one step a block; the others still are (${heldBack.join(', ')})`, lower.length === 0 && heldBack.length > 0 && none25.size > 0, lower)
    check('25k. a rebuild says which lifts his log has set', /generateMesocycle\(against, plan\.plan, exclusions, undefined, context\.calendar\.planCreatedAt, name => fromHisLog\.has\(name\)\)/.test(readFileSync(join(ROOT, 'src/lib/plan-adaptations.ts'), 'utf8')))
  }

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
})()
