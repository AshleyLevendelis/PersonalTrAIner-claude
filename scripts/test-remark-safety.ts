// ---------------------------------------------------------------------------
// THE COACHES' RE-MARK, ITS SAFETY LIST (26 Dec 2026, docs/plans/remark-after-wave-1.md). Two coaches marked the plans of invented
// people blind and each fault below was seen on several draws of their plans. So: those people, five seeded draws each, the plan as
// generated AND the roads that change it (swap, ban, add, an injury, a change of days, an ease-off, a pregnancy tick).
//   TREE=/path/to/an/older/checkout npx tsx scripts/test-remark-safety.ts   shows the faults on that tree.
// ---------------------------------------------------------------------------
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = process.env.TREE ?? join(dirname(fileURLToPath(import.meta.url)), '..')
const AT = '2026-09-07T08:00:00.000Z', DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const SEEDS = ['q1', 'q2', 'q3', 'q4', 'q5']
const on = (mask: string) => DAYS.map((day, k) => ({ day, available: mask[k] === '1' }))
const person = (id: string, mask: string, o: any = {}) => ({
  id: `remark-${id}`, age: 35, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'light', preferred_time: 'morning', start_preference: 'train', workout_split_preference: 'ai_recommendation',
  dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', created_at: AT,
  fitness_goal: 'hypertrophy', training_experience: 'beginner', equipment_access: 'full_gym', training_style: 'hybrid', injuries: [], health_conditions: [], session_duration_preference: '45-60', training_days: on(mask), ...o,
}) as any
const F = { gender: 'female' }, LONG = { session_duration_preference: '60-90' }, BACK = { injuries: ['lower_back'] }
const P: Record<string, any> = {
  beginner: person('beginner', '1010100', { age: 27, weight_kg: 78 }),
  lifter: person('lifter', '1101100', { age: 38, weight_kg: 92, height_cm: 183, training_experience: 'intermediate', training_style: 'bodybuilding', ...LONG }),
  advanced: person('advanced', '1111101', { age: 29, weight_kg: 88, height_cm: 181, training_experience: 'advanced', training_style: 'bodybuilding', ...LONG, recovery_capacity: 'high' }),
  back: person('back', '1101100', { age: 49, weight_kg: 90, training_experience: 'intermediate', ...BACK, ...LONG }),
  backHeavy: person('backHeavy', '1010100', { age: 41, weight_kg: 132, height_cm: 182, fitness_goal: 'fat_loss', activity_level: 'sedentary', ...BACK }),
  backShort: person('backShort', '1010100', { age: 36, weight_kg: 90, session_duration_preference: '20-30', training_experience: 'novice', ...BACK }),
  novice: person('novice', '1111110', { age: 22, weight_kg: 70, height_cm: 176, training_experience: 'novice', ...LONG, recovery_capacity: 'high' }),
  light: person('light', '1101100', { ...F, age: 29, weight_kg: 47, height_cm: 154, training_experience: 'novice', training_style: 'bodybuilding' }),
  older: person('older', '1101100', { age: 71, weight_kg: 79, height_cm: 174, training_experience: 'advanced', ...LONG }),
  seven: person('seven', '1111111', { ...F, age: 27, weight_kg: 63, height_cm: 170, training_experience: 'intermediate', conditioning_preference: 'love', cardio_days_per_week: 2, recovery_capacity: 'high' }),
  fighter: person('fighter', '1010100', { ...F, age: 26, weight_kg: 58, height_cm: 165, training_experience: 'intermediate', training_style: 'combat', fitness_goal: 'conditioning', conditioning_preference: 'love', cardio_days_per_week: 1 }),
  pregEarly: person('pregEarly', '1101000', { ...F, age: 31, weight_kg: 66, height_cm: 168, health_conditions: ['pregnancy'], due_date: '2027-03-22', training_experience: 'intermediate' }),
  pregMid: person('pregMid', '1010100', { ...F, age: 30, weight_kg: 70, height_cm: 165, health_conditions: ['pregnancy'], due_date: '2027-02-22', training_experience: 'intermediate' }),
  pregLate: person('pregLate', '1001000', { ...F, age: 34, weight_kg: 76, height_cm: 166, health_conditions: ['pregnancy'], due_date: '2026-12-05', training_experience: 'novice', session_duration_preference: '30-45' }),
  pregKit: person('pregKit', '1111010', { ...F, age: 38, weight_kg: 78, height_cm: 166, equipment_access: 'minimalist', health_conditions: ['pregnancy'], due_date: '2026-11-20', training_experience: 'intermediate' }),
}

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` ... ${JSON.stringify(detail).slice(0, 900)}` : ''}`) }
}
const none = (name: string, bad: unknown[]) => check(name, bad.length === 0, [bad.length, ...bad.slice(0, 6)])
const quiet = async (f: () => any): Promise<any> => { const w = console.warn, l = console.log; console.warn = () => {}; console.log = () => {}; try { return await f() } finally { console.warn = w; console.log = l } }

void (async () => {
  const [plan, seeded, db, load, edit, rebuild, adapt, limits, stops, press, time, hold] = await Promise.all(
    ['exercise-plan', 'seeded-random', 'exercise-db', 'load-prescription', 'mesocycle-edit', 'plan-invalidation', 'plan-adaptations', 'effective-constraints', 'swap-advice', 'first-block', 'session-duration', 'late-pregnancy-hold'].map(f => import(join(ROOT, 'src/lib', `${f}.ts`)).catch(() => ({})))) as any[] // (an older tree has no first-block.ts)
  const entry = (n: string) => db.getExerciseEntry(n)
  const today = (w: number) => new Date(Date.parse(AT) + (w - 1) * 7 * 864e5).toISOString().slice(0, 10)
  const kept = new Map<string, any>()
  const build = async (who: string, seed: string, o: any = {}): Promise<any[]> => {
    const k = `${who}|${seed}|${JSON.stringify(o)}`
    if (!kept.has(k)) kept.set(k, await quiet(() => { const p = structuredClone({ ...P[who], ...o }); plan.setRandomSource(seeded.seededRngFromKey(`remark|${who}|${seed}`)); try { return plan.generateMesocycle(p, plan.generateExercisePlan(structuredClone(p), []).plan, [], undefined, AT) } finally { plan.resetRandomSource() } }))
    return structuredClone(kept.get(k))
  }
  const context = (w: number) => adapt.untrainedPlanContext({ planCreatedAt: AT, today: today(w), moves: [] })
  /** Down the rebuild road from week `w`, as Profile's offer runs it. */
  const after = async (who: string, seed: string, w: number, field: string, change: any, saved?: any[]) => {
    const m = saved ?? await build(who, seed), before = P[who], p = { ...before, ...change }
    const r = await quiet(() => rebuild.rebuildFromCurrentWeek(p, [], structuredClone(m), w, context(w), { seedKey: `remark${seed}`, ...rebuild.rebuildKeepFor(p, { field, previousInjuries: before.injuries, previous: { health_conditions: before.health_conditions } }) }))
    if (!r.ok) throw new Error(r.error)
    return { was: m, now: r.mesocycle as any[], p }
  }
  type Row = { w: any; d: any; e: any; x: any }
  const rows = (m: any[], keep: (r: Row) => boolean = () => true): Row[] => m.flatMap(w => w.days.flatMap((d: any) => d.exercises.map((e: any) => ({ w, d, e, x: entry(e.name) })))).filter((r: Row) => r.x && r.x.mechanics_tier !== 'primer' && keep(r))
  const said = (who: string, seed: string, r: Row) => `${who} ${seed} w${r.w.week_number} ${r.d.day.slice(0, 3)} ${r.e.name} ${r.e.sets}x${r.e.reps} @${r.e.suggested_load_kg ?? r.e.suggested_added_load_kg ?? '-'}`
  const sets = (w: any) => rows([w], r => r.x.mechanics_tier !== 'cardio').reduce((n, r) => n + r.e.sets, 0)
  const loading = (m: any[]) => m.filter(w => !w.is_deload)
  /** The app's own squat for this person at these reps, never tested: what a leg machine is measured against. */
  const squat = (p: any, reps: string, rpe: string, week = 2): number => load.prescribeLoad(entry('Barbell Squats'), { ...p, injuries: [] }, { targetRpeLabel: rpe, repRangeLabel: reps, isCalibrationWeek: week <= 1 }).starting_weight_kg
  const BELT = /^(Hack Squat|Belt Squat)$/

  console.log('\n1. A leg machine nobody has tested opens near the squat')
  {
    const swapped: unknown[] = [], printed: unknown[] = [], sled: unknown[] = []
    let swaps = 0, seen = 0
    for (const who of ['lifter', 'beginner', 'older', 'advanced']) for (const s of SEEDS) {
      const m = await build(who, s), week = m[4]
      const at = week.days.flatMap((d: any) => d.exercises.map((e: any, i: number) => ({ d, e, i }))).find((r: any) => /^(Barbell Squats|Front Squat)$/.test(r.e.name) && r.e.suggested_load_kg)
      if (!at) continue
      for (const to of ['Hack Squat', 'Belt Squat']) {
        const r = await quiet(() => edit.swapExerciseInMesocycle({ mesocycle: structuredClone(m), profile: P[who], currentWeekNumber: 5, dayName: at.d.day, exIndex: at.i, newExercise: entry(to), scope: 'permanent', planCreatedAt: AT }))
        const kg = (Array.isArray(r) ? r : r.mesocycle)[4].days.find((d: any) => d.day === at.d.day).exercises.find((e: any) => e.name === to).suggested_load_kg
        swaps++
        if (kg > at.e.suggested_load_kg * 1.3 + 2.5) swapped.push(`${who} ${s} ${at.e.name} ${at.e.suggested_load_kg} > ${to} ${kg}`)
      }
    }
    for (const who of ['lifter', 'advanced', 'novice', 'light', 'back', 'backHeavy', 'backShort']) for (const s of SEEDS) for (const r of rows(await build(who, s), r => !r.w.is_deload && r.e.suggested_load_kg)) {
      // (A lift nobody logs climbs a little past the estimate over the plan: its own backstop.)
      const climb = 1 + load.printedBackstopShare(P[who]), sore = P[who].injuries.length > 0, both = r.e.suggested_load_kg * (load.isPerSideLoad(r.x) ? 2 : 1), one = squat(P[who], r.e.reps, r.e.intensity, r.w.week_number)
      if (BELT.test(r.e.name)) { seen++; if (both > one * (sore ? 1 : 1.3) * climb + 5) printed.push(`${said(who, s, r)} (squat ${one})`) }
      if (sore && /^(Single-Leg )?Leg Press$/.test(r.e.name)) { seen++; if (both > one * 1.3 * climb + 5) sled.push(`${said(who, s, r)} (squat ${one})`) }
    }
    check(`the fixture binds: ${swaps} swaps and ${seen} leg-machine rows`, swaps >= 20 && seen >= 60)
    none('a squat swapped for a hack or belt squat opens at 1.3 times it at most', swapped)
    none('...and in the plan it stays near the squat, and at the squat on a sore back', printed)
    none('a leg press on a sore back stays within 1.3 times the squat, one leg or two', sled)
    const told = { knownWorkingWeights: { squat: 40 }, targetRpeLabel: 'RPE 8', repRangeLabel: '10' }
    check('a squat he told us below the table lowers the machine', load.prescribeLoad(entry('Hack Squat'), P.lifter, told).starting_weight_kg <= 52.5, load.prescribeLoad(entry('Hack Squat'), P.lifter, told).starting_weight_kg)
    const added: unknown[] = [], banned: unknown[] = []
    let gave = 0
    for (const s of SEEDS) {
      const m = await build('lifter', s), kg = (await quiet(() => edit.priceAddedLift(entry('Belt Squat'), P.lifter, { intensity: 'RPE 7-8', sets: 3, reps: '8-10' }, m[4], m, null))).starting_weight_kg
      if (!(kg > 0) || kg > squat(P.lifter, '8-10', 'RPE 7-8') * 1.3 + 5) added.push(`${s} ${kg}`)
      const now = await quiet(() => edit.banExerciseFromMesocycle({ mesocycle: structuredClone(m), profile: P.lifter, bannedName: 'Barbell Squats', exclusions: ['Barbell Squats', 'Front Squat', 'Smith Machine Squat', 'Leg Press', 'Single-Leg Leg Press'], planCreatedAt: AT }))
      for (const r of rows(now, r => BELT.test(r.e.name) && !r.w.is_deload && r.e.suggested_load_kg)) { gave++; if (r.e.suggested_load_kg > squat(P.lifter, r.e.reps, r.e.intensity, r.w.week_number) * 1.3 * 1.1 + 5) banned.push(said('lifter', s, r)) }
    }
    none('...and one added to a session opens there too', added)
    none(`...and one that takes a banned squat's place (${gave} rows)`, gave > 0 ? banned : ['no machine came in'])
  }

  console.log('\n1b. A rebuild never makes the same lift heavier')
  {
    const risen: unknown[] = []
    let read = 0
    for (const [who, w, field, change] of [['lifter', 6, 'injuries', BACK], ['lifter', 6, 'injuries', { injuries: ['shoulders'] }], ['advanced', 6, 'training_days', { training_days: on('1010100') }], ['older', 5, 'training_days', { training_days: on('1010000') }],
      ['novice', 6, 'training_days', { training_days: on('1010100') }], ['lifter', 6, 'session_duration_preference', { session_duration_preference: '30-45' }], ['novice', 6, 'recovery_capacity', { recovery_capacity: 'low' }]] as [string, number, string, any][]) for (const s of SEEDS) {
      const { was, now } = await after(who, s, w, field, change)
      for (let i = w - 1; i < now.length; i++) {
        const old = new Map<string, number>()
        for (const r of rows([was[i]], r => r.e.suggested_load_kg)) old.set(r.e.name, Math.max(old.get(r.e.name) ?? 0, r.e.suggested_load_kg))
        for (const r of rows([now[i]], r => r.e.suggested_load_kg && old.has(r.e.name))) { read++; if (r.e.suggested_load_kg > old.get(r.e.name)! + 0.01) risen.push(`${field} ${said(who, s, r)} was ${old.get(r.e.name)}`); const per = r.e.per_set_load ?? []; if (per.some((q: any) => q.load_kg > r.e.suggested_load_kg + 0.01)) risen.push(`a set over its lift: ${said(who, s, r)}`) }
      }
    }
    none(`no lift he already had prints more than it did that week (${read} read)`, risen)
    // A change that says he is stronger still may.
    const { was, now } = await after('novice', 'q1', 6, 'training_experience', { training_experience: 'advanced' })
    const old = new Map(rows([was[5]], r => r.e.suggested_load_kg).map(r => [r.e.name, r.e.suggested_load_kg]))
    check('...and a new level still raises it', rows([now[5]], r => r.e.suggested_load_kg > (old.get(r.e.name) ?? Infinity)).length > 0)
  }

  console.log('\n2. A good morning is a third to a half of the squat')
  {
    const off: unknown[] = []
    for (const gender of ['male', 'female']) for (const training_experience of ['beginner', 'novice', 'intermediate', 'advanced']) {
      const p = { ...P.lifter, gender, training_experience, weight_kg: 120 }, at = (n: string) => load.prescribeLoad(entry(n), p, { targetRpeLabel: 'RPE 8', repRangeLabel: '8-10' }).starting_weight_kg, share = at('Good Mornings') / at('Barbell Squats')
      if (at('Good Mornings') > 20 && (share > 0.5 || share < 0.3)) off.push(`${gender} ${training_experience} ${at('Good Mornings')} of ${at('Barbell Squats')}`)
    }
    none('priced so at every level', off)
    const heavy: unknown[] = []
    let seen = 0
    for (const who of ['lifter', 'advanced', 'novice', 'older']) for (const s of [...SEEDS, 'q6', 'q7', 'q8']) for (const r of rows(await build(who, s), r => r.e.name === 'Good Mornings' && !r.w.is_deload && r.e.suggested_load_kg > 20)) {
      const best = Math.max(0, ...rows([r.w], x => /^(Barbell Squats|Front Squat)$/.test(x.e.name)).map(x => x.e.suggested_load_kg ?? 0))
      seen++; if (best > 0 && r.e.suggested_load_kg > best * 0.55) heavy.push(`${said(who, s, r)} beside a ${best} squat`)
    }
    none(`...and printed so beside that week's squat (${seen} rows)`, heavy)
  }

  console.log('\n3. A new sore back: the drill first, then the big lifts, then the arms')
  {
    const ahead: unknown[] = [], lost: unknown[] = []
    for (const s of SEEDS) { const { now } = await after('lifter', s, 6, 'injuries', BACK)
      for (const w of now.slice(5)) for (const d of w.days) {
        const list = rows([{ ...w, days: [d] }])
        if (list.length === 0) continue
        const first = list.findIndex(r => /_compound$/.test(r.x.mechanics_tier) && r.x.movement_pattern !== 'core')
        for (const r of list.slice(0, Math.max(0, first))) if (/^isolation_|horizontal_push|horizontal_pull/.test(r.x.movement_pattern)) ahead.push(said('lifter', s, r))
        if (!list.slice(0, Math.max(1, first)).some(r => (r.x.indicated_joints ?? []).includes('lower_back_axial')) && !d.exercises.some((e: any) => entry(e.name)?.mechanics_tier === 'primer' && (entry(e.name).indicated_joints ?? []).includes('lower_back_axial'))) lost.push(`${s} w${w.week_number} ${d.day}`)
      } }
    none('no arm, shoulder or chest isolation before the day\'s first big lift', ahead)
    none('every day opens on the back\'s own drill', lost)
    // The same rule for a sore shoulder, whose rebuild puts his rows where the fresh day had rear-delt work.
    const after3: unknown[] = []
    for (const who of ['lifter', 'advanced', 'older']) for (const s of SEEDS) { const { now } = await after(who, s, 6, 'injuries', { injuries: ['shoulders'] })
      for (const w of now.slice(5)) for (const d of w.days) {
        const list = rows([{ ...w, days: [d] }]), big = (r: Row) => /_compound$/.test(r.x.mechanics_tier) && /^(horizontal|vertical)_(push|pull)$/.test(r.x.movement_pattern)
        const small = list.findIndex((r, i) => r.x.mechanics_tier === 'tier3_isolation' && list.slice(0, i).some(big))
        if (small >= 0) after3.push(...list.slice(small + 1).filter(big).map(r => said(who, s, r)))
      } }
    none('...and after a sore shoulder no press or row waits behind small work', after3)
  }

  console.log('\n4. A sore back braces')
  {
    const twist = (r: Row) => r.x.movement_pattern === 'core' && (/core_rotational|core_dynamic/.test(r.x.substitution_group) || r.e.name === 'Ab Wheel Rollout')
    const bad: unknown[] = [], thin: unknown[] = []
    for (const who of ['back', 'backHeavy', 'backShort']) for (const s of SEEDS) { const m = await build(who, s); bad.push(...rows(m, twist).map(r => said(who, s, r)))
      if (who === 'back') for (const w of loading(m)) { const n = rows([w], r => r.x.movement_pattern === 'core').reduce((a, r) => a + r.e.sets, 0); if (n < 8) thin.push(`${s} w${w.week_number} ${n}`) } }
    none('no loaded twist, hanging leg raise or ab wheel in the plan', bad)
    none('...and the week still holds eight sets of trunk work', thin)
    const back: unknown[] = [], eased: unknown[] = []
    for (const s of SEEDS) {
      const { now } = await after('lifter', s, 6, 'injuries', BACK); back.push(...rows(now.slice(5), twist).map(r => said('lifter', s, r)))
      const m = await build('older', s), days = m[5].days.filter((d: any) => d.exercises.length).map((d: any) => ({ weekNumber: 6, dayName: d.day, date: today(6) }))
      const r = await quiet(() => adapt.substituteForInjury({ mesocycle: structuredClone(m), profile: P.older, injuryCode: 'lower_back', targetDays: days, exclusions: [], context: { ...context(6), constraints: limits.NO_ACTIVE_ADAPTATIONS, constrainedUntil: null } }))
      eased.push(...rows([r.mesocycle[5]], twist).map(x => said('older', s, x)))
      if (rows([r.mesocycle[5]], x => x.x.movement_pattern === 'core').length < rows([m[5]], x => x.x.movement_pattern === 'core').length) eased.push(`${s} lost a trunk move`)
    }
    none('...nor in a plan rebuilt for a new sore back', back)
    none('...nor in the week an ease-off covers, and no trunk move is lost', eased)
  }

  console.log('\n5. The empty bar is not her overhead press')
  {
    const bar = (r: Row) => r.x.movement_pattern === 'vertical_push' && load.loadingMode(r.x) === 'barbell'
    const bad: unknown[] = [], gone: unknown[] = []
    for (const s of SEEDS) { const m = await build('light', s); bad.push(...rows(m, bar).map(r => said('light', s, r)))
      for (const w of loading(m)) if (rows([w], r => r.x.movement_pattern === 'vertical_push' && r.e.suggested_load_kg).reduce((n, r) => n + r.e.sets, 0) < 3) gone.push(`${s} w${w.week_number}`) }
    none('a 47 kg novice presses no bar overhead in any block', bad)
    none('...and keeps three weighted sets of overhead pressing every loading week', gone)
    const heavy = await build('light', 'q1', { gender: 'male', weight_kg: 90, height_cm: 180 })
    check('...while a 90 kg novice still presses the bar', rows(heavy, r => r.e.name === 'Overhead Press').length > 0)
    // A plan saved with it: the rebuild does not hand it back, unless she has pressed it.
    const old = (await build('light', 'q1')).map(w => ({ ...w, days: w.days.map((d: any) => ({ ...d, exercises: d.exercises.map((e: any) => (entry(e.name)?.movement_pattern === 'vertical_push' && entry(e.name).mechanics_tier !== 'primer' ? { ...e, name: 'Overhead Press', suggested_load_kg: 20, in_main_place: undefined, tier: 'tier_1_primary' } : e)) })) }))
    check('the fixture holds a saved bar press', rows(old, r => r.e.name === 'Overhead Press').length > 10)
    none('a saved plan rebuilt for new days does not put it back', rows((await after('light', 'q1', 6, 'session_duration_preference', { session_duration_preference: '60-90' }, old)).now.slice(5), r => r.e.name === 'Overhead Press').map(r => said('light', 'q1', r)))
    const done = await after('light', 'q1', 6, 'session_duration_preference', { session_duration_preference: '60-90', proven_moves: ['Overhead Press'] }, old)
    check('...unless she has logged it', rows(done.now.slice(5), r => r.e.name === 'Overhead Press').length > 0)
  }

  console.log('\n6. Dips and belts')
  {
    const DIP = /^(Chest Dips|Tricep Dips|Chair Dips|Assisted Dip Machine)$/
    const bad: unknown[] = [], thin: unknown[] = [], early: unknown[] = [], belts: unknown[] = [], over: unknown[] = []
    let belted = 0
    for (const s of SEEDS) {
      for (const who of ['pregEarly', 'pregMid', 'pregLate']) { const m = await build(who, s); bad.push(...rows(m, r => DIP.test(r.e.name)).map(r => said(who, s, r)))
        for (const w of loading(m)) if (rows([w], r => r.x.movement_pattern === 'horizontal_push').reduce((n, r) => n + r.e.sets, 0) < 3) thin.push(`${who} ${s} w${w.week_number}`) }
      early.push(...rows((await build('novice', s)).slice(0, 8), r => /^(Chest|Tricep) Dips$/.test(r.e.name)).map(r => said('novice', s, r)))
      belts.push(...rows(await build('older', s), r => r.e.suggested_added_load_kg > 0).map(r => said('older', s, r)))
      for (const who of ['advanced', 'lifter']) for (const r of rows(await build(who, s), r => r.e.suggested_added_load_kg > 0 && /Dips|Pull-Ups|Chin-Ups/.test(r.e.name))) {
        belted++
        const reps = Number(r.e.reps.split('-')[0]), body = (P[who].weight_kg + r.e.suggested_added_load_kg) * (1 + reps / 30), lift = load.prescribeLoad(entry(/Dips/.test(r.e.name) ? 'Barbell Bench Press' : 'Barbell Rows'), P[who], { targetRpeLabel: 'RPE 10', repRangeLabel: '1' }).starting_weight_kg
        if (body > lift * 1.5 + 5) over.push(`${said(who, s, r)} against ${lift}`)
      }
    }
    none('no dip off a bar, a chair or an assisted rig while pregnant, at any stage', bad)
    none('...and three sets of horizontal pressing stay in every loading week', thin)
    check('...and the hard stop says so on every road', stops.swapHardStop(entry('Chest Dips'), P.pregEarly, [], '2026-10-01') != null && !edit.getReplacementCandidates('Incline Machine Press', P.pregEarly, []).some((c: any) => DIP.test(c.exercise.name)))
    none('a novice is not given full dips in his first two blocks', early)
    none('no belt by the calendar at 71', belts)
    none(`a belt is never more than his own bench or row says (${belted} read)`, over)
    check('...and a strong 29-year-old still has one', belted > 0)
    const belt = (o: any) => load.prescribeAddedLoad(entry('Chest Dips'), { ...P.advanced, ...o }, { repRangeLabel: '6-8', phase: 'strength', isDeload: false })?.added_kg ?? 0
    check('...until the bench he told us says he cannot carry it', belt({}) >= 10 && belt({ known_bench_kg: 50 }) === 0, [belt({}), belt({ known_bench_kg: 50 })])
  }

  console.log('\n7. Pregnancy: the weight, the sets and the swaps')
  {
    const up: unknown[] = [], more: unknown[] = [], tick: unknown[] = []
    for (const s of SEEDS) {
      const late = await build('pregLate', s)
      let held = Infinity
      for (const w of loading(late).slice(1)) for (const r of rows([w], r => /Deadlift/.test(r.e.name) && load.categorize(r.x) === 'deadlift' && r.e.suggested_load_kg)) { if (r.e.suggested_load_kg > held + 2.5) up.push(`${said('pregLate', s, r)} from ${held}`); held = Math.min(held, r.e.suggested_load_kg) }
      const mid = loading(await build('pregMid', s)), before = sets(mid.filter(w => w.week_number < 13).pop())
      for (const w of mid.filter(w => w.week_number >= 13)) if (sets(w) > before) more.push(`${s} w${w.week_number} ${before} > ${sets(w)}`)
      const { was, now } = await after('seven', s, 9, 'health_conditions', { health_conditions: ['pregnancy'] })
      for (let i = 8; i < 16; i++) if (sets(now[i]) > sets(was[i])) tick.push(`${s} w${i + 1} ${sets(was[i])} > ${sets(now[i])}`)
    }
    none('the deadlift never goes up from 28 weeks, whichever bar the block brings', up)
    none('no more sets from 28 weeks than the week before', more)
    none('ticking pregnant adds no sets to any week', tick)
    const thin: unknown[] = [], short: unknown[] = [], GROUPS: [string, RegExp][] = [['chest', /^(horizontal_push|isolation_chest)$/], ['pull', /_pull$/], ['hinge', /^hip_hinge$/], ['squat', /^(knee_dominant|single_leg)$/]]
    for (const s of SEEDS) for (const w of loading(await build('pregKit', s))) {
      for (const [g, re] of GROUPS) { const n = rows([w], r => re.test(r.x.movement_pattern)).reduce((a, r) => a + r.e.sets, 0); if (n < 4) thin.push(`${s} w${w.week_number} ${g} ${n}`) }
      for (const d of w.days) if (rows([{ ...w, days: [d] }]).length > 0 && time.estimateDaySeconds(d) < time.getSessionMinimumSeconds('45-60')) short.push(`${s} w${w.week_number} ${d.day} ${Math.round(time.estimateDaySeconds(d) / 60)}`)
    }
    none('...and a held week keeps four sets each of chest, pulling, hinging and squatting', thin)
    none('...and every session still fills the time she asked for', short)
    // (Built by hand, so the small moves can just give what is asked: the last four sets of a movement are not touched.)
    const row = (name: string, n: number) => ({ name, sets: n, reps: '8-10' })
    const cut = [{ day: 'Monday', exercises: [row('Incline Push-Ups', 4), row('Arnold Press', 3), row('Lateral Raises', 3), row('Dumbbell Tricep Kickback', 3), row('Side Plank', 3)] },
      { day: 'Tuesday', exercises: [row('Kettlebell Deadlift', 4), row('Kneeling Band Lat Pulldown', 4), row('Seated Band Leg Curl', 3), row('Hammer Curls', 3)] }] as any[]
    hold.capWeekSets?.(cut, 24)
    check('...the small moves giving way first', cut.flatMap(d => d.exercises.map((e: any) => e.sets)).join(' ') === '4 2 2 2 2 4 4 2 2', cut.flatMap(d => d.exercises.map((e: any) => `${e.name} ${e.sets}`)))
    const offered = ['pregEarly', 'pregMid', 'pregLate'].flatMap(who => ['Deadlifts', 'Trap Bar Deadlift', 'Romanian Deadlifts', 'Hip Thrust'].flatMap(n => edit.getReplacementCandidates(n, P[who], []).map((c: any) => c.exercise.name)))
    check('no swing or good morning on her swap list, and hinges still are', offered.length > 20 && !offered.some(n => /Kettlebell Swing|^Good Mornings$/.test(n)), offered.filter(n => /Kettlebell Swing|^Good Mornings$/.test(n)))
    const swung: unknown[] = []
    for (const who of ['pregEarly', 'pregMid', 'pregLate']) for (const s of SEEDS) for (const w of await build(who, s)) for (const d of w.days) for (const e of d.exercises) if (/Kettlebell Swing|^Good Mornings$/.test(e.name)) swung.push(`${who} ${s} w${w.week_number} ${e.name}`)
    none('...nor in her plan, warm-up included', swung)
  }

  console.log('\n8. No explosive push-up for someone who cannot do a plain one')
  {
    const bad: unknown[] = []
    for (const who of ['seven', 'fighter', 'light']) for (const s of [...SEEDS, 'q6', 'q7', 'q8']) bad.push(...(await build(who, s)).flatMap(w => w.days.flatMap((d: any) => d.exercises.filter((e: any) => e.name === 'Plyo Push-Ups').map(() => `${who} ${s} w${w.week_number}`))))
    none('none in three women\'s plans over eight draws', bad)
    const plyo = entry('Plyo Push-Ups'), hard = (p: any) => press.tooHardYet?.(p, plyo, 2) === true
    check('held back by her own press, not by her sex or level', hard(P.seven) && hard(P.fighter) && !hard(P.lifter) && !hard(P.advanced) && !hard({ ...P.seven, known_bench_kg: 50 }) && !hard({ ...P.seven, proven_moves: ['Plyo Push-Ups'] }))
  }

  // -------------------------------------------------------------------------
  // THE TWO REVIEWS OF THIS LIST (26 Dec 2026): what it still let through on a plan already saved, an edit, and other people.
  // -------------------------------------------------------------------------
  const lib = (f: string) => import(join(ROOT, 'src/lib', `${f}.ts`)).catch(() => ({})) as Promise<any>
  const [update, base, session] = await Promise.all(['plan-update', 'training-base', 'session-edit'].map(lib))
  const real = Date
  /** Under a clock standing in plan week `w`, as the road would run that week. */
  const inWeek = async <T,>(w: number, f: () => Promise<T>): Promise<T> => {
    const t = new real(`${today(w)}T12:00:00Z`).getTime()
    ;(globalThis as any).Date = class extends real { constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(t) } static now() { return t } }
    try { return await f() } finally { (globalThis as any).Date = real }
  }

  console.log('\n9. A plan saved before the prices were corrected')
  {
    /** The plan as an older engine would have saved it: the leg machines, good mornings and belts at the old price, no logs. */
    const OLD = /^(Hack Squat|Belt Squat|Good Mornings)$/, DIPS = /^(Chest Dips|Tricep Dips|Pull-Ups|Chin-Ups)$/
    const saved = (m: any[], who: string) => m.map(w => ({ ...w, days: w.days.map((d: any) => ({ ...d, engine_version: 8, exercises: d.exercises.map((e: any) => {
      if (OLD.test(e.name) && e.suggested_load_kg) { const kg = e.suggested_load_kg * 2; return { ...e, suggested_load_kg: kg, suggested_load: `${kg}kg`, load_from_log: true, per_set_load: undefined } }
      if (DIPS.test(e.name) && !w.is_deload) return { ...e, suggested_added_load_kg: who === 'older' ? 22.5 : (e.suggested_added_load_kg ?? 0) + 20 }
      return entry(e.name)?.mechanics_tier === 'primer' && P[who].gender === 'female' ? { ...e, name: 'Plyo Push-Ups' } : e
    }) })) }))
    const roads: [string, (who: string, m: any[], s: string) => Promise<any[]>][] = [
      ['Update my plan', async (who, m) => {
        let shown: any = null
        const live = { profile: P[who], exclusions: [], mesocycle: m, liveWeek: 6, today: today(6), planCreatedAt: AT, paused: false, memory: { landing: null }, loadContext: async () => context(6), save: async () => {}, show: (x: any) => { shown = x } } as any
        const t = await quiet(() => update.makePlanUpdateController(live).plan())
        if (t.kind === 'offer') await quiet(() => update.makePlanUpdateController(live).confirm(t.seedKey))
        return shown ?? m
      }],
      ['a new session length', async (who, m, s) => (await after(who, s, 6, 'session_duration_preference', { session_duration_preference: '45-60' }, m)).now],
    ]
    const people = ['novice', 'advanced', 'lifter', 'older', 'seven']
    for (const [road, run] of roads) {
      const heavy: unknown[] = [], belts: unknown[] = [], plyo: unknown[] = [], stamped: unknown[] = []
      let had = 0
      for (const who of people) for (const s of SEEDS.slice(0, 3)) {
        const m = saved(await build(who, s), who), now = (await run(who, m, s)).slice(5)
        had += rows(m.slice(5), r => OLD.test(r.e.name) && !r.w.is_deload).length
        heavy.push(...rows(now, r => OLD.test(r.e.name) && !r.w.is_deload && r.e.suggested_load_kg > 20 && r.e.suggested_load_kg > load.prescribeLoad(r.x, P[who], { targetRpeLabel: r.e.intensity, repRangeLabel: r.e.reps }).starting_weight_kg * 1.25 + 5).map(r => said(who, s, r)))
        belts.push(...rows(now, r => (r.e.suggested_added_load_kg ?? 0) > (load.prescribeAddedLoad(r.x, P[who], { repRangeLabel: '6-8', phase: 'strength', isDeload: false })?.added_kg ?? 0)).map(r => said(who, s, r)))
        if (P[who].gender === 'female') plyo.push(...now.flatMap((w: any) => w.days.flatMap((d: any) => d.exercises.filter((e: any) => e.name === 'Plyo Push-Ups').map(() => `${who} ${s} w${w.week_number}`))))
        stamped.push(...rows(now, r => OLD.test(r.e.name) && !r.w.is_deload && r.e.load_from_log && r.e.suggested_load_kg > load.prescribeLoad(r.x, P[who], { targetRpeLabel: r.e.intensity, repRangeLabel: r.e.reps }).starting_weight_kg * 1.25 + 5).map(r => said(who, s, r)))
      }
      none(`${road}: no hack squat, belt squat or good morning stays at a price nobody lifted (${had} saved)`, had >= 30 ? heavy : ['nothing saved'])
      none('...no belt he has not worn, and none at 71', belts)
      none('...no explosive push-up in her warm-up', plyo)
      none('...and none of them says it came from a log', stamped)
    }
    // His own sets still carry it.
    base.noteTrainingHistory?.(P.advanced.id, { baseWeeks: 6, provenMoves: [], provenKg: { 'Hack Squat': 400, 'Belt Squat': 400, 'Good Mornings': 400 } })
    const lifted: unknown[] = []
    let kept9 = 0
    for (const s of SEEDS.slice(0, 3)) { const m = saved(await build('advanced', s), 'advanced'), now = await roads[1][1]('advanced', m, s)
      for (const r of rows(now.slice(5), r => OLD.test(r.e.name) && !r.w.is_deload)) { const old = Math.max(0, ...rows([m[r.w.week_number - 1]], x => x.e.name === r.e.name && x.e.reps === r.e.reps).map(x => x.e.suggested_load_kg)); if (!old) continue; kept9++; if (r.e.suggested_load_kg < old * 0.9) lifted.push(`${said('advanced', s, r)} was ${old}`) } }
    base.noteTrainingHistory?.(P.advanced.id, { baseWeeks: 0, provenMoves: [] })
    none(`...while one his own sets stand behind comes with him (${kept9} rows)`, kept9 > 0 ? lifted : ['none read'])
    const kg = base.provenKgFrom?.([{ exercise_name: 'Hack Squat', weight_kg: 100, reps_completed: 8 }, { exercise_name: 'Hack Squat', weight_kg: 160, reps_completed: 1 }, { exercise_name: 'Hack Squat', weight_kg: 200, reps_completed: 8, is_warmup: true }, { exercise_name: 'Chest Dips', weight_kg: 88, added_load_kg: 15, reps_completed: 5 }]) ?? {}
    check('...read as eight reps, a belt as worn, no single and no warm-up', Math.round(kg['Hack Squat']) === 100 && kg['Chest Dips'] === 15, kg)
    // A session he moved is kept as it stands, but not at that price.
    const { stopsOnKeptDays } = await lib('keep-his-lifts'), moved9: unknown[] = []
    let read99 = 0
    for (const s of SEEDS.slice(0, 3)) { const m = saved(await build('advanced', s), 'advanced')
      for (const w of loading(m).slice(1)) { if (rows([w], r => OLD.test(r.e.name)).length === 0) continue
        const now = await quiet(() => stopsOnKeptDays(w, () => true, P.advanced, m, { exclusions: [], planCreatedAt: AT }, true))
        for (const r of rows([now], r => OLD.test(r.e.name))) { read99++; const was = rows([w], x => x.e.name === r.e.name)[0].e; if (r.e.suggested_load_kg > was.suggested_load_kg * 0.75 || r.e.sets !== was.sets || r.e.reps !== was.reps) moved9.push(said('advanced', s, r)) } } }
    none(`...nor in a session he moved, whose sets and reps stay (${read99} rows)`, read99 > 5 ? moved9 : ['none read'])
    // An ordinary carried weight nobody lifted is carried as the plan's, not as his.
    const false9: unknown[] = []
    let read9 = 0
    for (const s of SEEDS.slice(0, 3)) for (const r of rows((await after('lifter', s, 6, 'session_duration_preference', { session_duration_preference: '45-60' })).now.slice(5), r => !!r.e.suggested_load_kg)) { read9++; if (r.e.load_from_log) false9.push(said('lifter', s, r)) }
    none(`with nothing logged, no rebuilt row says it came from his log (${read9} read)`, false9)
  }

  console.log('\n10. From 28 weeks, on an edit and in the next block')
  {
    // An older plan's late weeks hold more than the week before 28: an edit leaves them, a rebuild brings them down.
    const cut: unknown[] = [], after13: unknown[] = []
    let swaps10 = 0
    for (const s of SEEDS) {
      const m = (await build('pregMid', s)).map(w => (w.week_number < 13 || w.is_deload ? w : { ...w, days: w.days.map((d: any) => ({ ...d, exercises: d.exercises.map((e: any) => (entry(e.name)?.mechanics_tier === 'primer' ? e : { ...e, sets: e.sets + 1 })) })) }))
      await inWeek(14, async () => {
        for (const d of m[13].days.filter((x: any) => x.exercises.length > 1)) {
          const i = d.exercises.length - 1, to = edit.getReplacementCandidates(d.exercises[i].name, P.pregMid, [])[0]?.exercise
          if (!to) continue
          const now = await quiet(() => edit.swapExerciseInMesocycle({ mesocycle: structuredClone(m), profile: P.pregMid, currentWeekNumber: 14, dayName: d.day, exIndex: i, newExercise: to, scope: 'today', planCreatedAt: AT }))
          const day = now[13].days.find((x: any) => x.day === d.day)
          swaps10++
          for (const e of d.exercises.slice(0, i)) { const n = day.exercises.find((x: any) => x.name === e.name); if (n && n.sets < e.sets) cut.push(`${s} ${d.day} ${e.name} ${e.sets} > ${n.sets}`) }
        }
        // She takes three moves off one Monday; a later swap for the block leaves every other set where it was.
        let short = await build('pregMid', s)
        for (let k = 0; k < 3; k++) { const mon = short[12].days.find((x: any) => x.exercises.length > 3); if (!mon) break; short = (await quiet(() => session.removeExerciseFromSession({ mesocycle: short, profile: P.pregMid, weekNumber: 13, dayName: mon.day, exIndex: mon.exercises.length - 1, scope: 'today' }))).mesocycle }
        const day = short[13].days.filter((x: any) => x.exercises.length).pop(), i = day.exercises.length - 1, to = edit.getReplacementCandidates(day.exercises[i].name, P.pregMid, [])[0]?.exercise
        const now = to ? await quiet(() => edit.swapExerciseInMesocycle({ mesocycle: structuredClone(short), profile: P.pregMid, currentWeekNumber: 14, dayName: day.day, exIndex: i, newExercise: to, scope: 'permanent', planCreatedAt: AT })) : short
        for (const n of [13, 14]) if (sets(now[n]) < sets(short[n]) - 1) after13.push(`${s} w${n + 1} ${sets(short[n])} > ${sets(now[n])}`)
      })
    }
    none(`a just-today swap takes no set off the rest of the day (${swaps10} swaps)`, swaps10 > 10 ? cut : ['too few swaps'])
    none('...and a day she shortened does not cut the weeks after it', after13)
    // (By hand: two trained days keep their sets, so the third gives only its own share.)
    const row = (name: string) => ({ name, sets: 4, reps: '8-10' }), day = (d: string) => ({ day: d, exercises: [row('Seated Cable Row'), row('Leg Press'), row('Chest Press Machine')] })
    const held = new Map<string, number>(), week = [day('Monday'), day('Wednesday'), day('Friday')] as any[]
    hold.holdLatePregnancyWeek?.([{ ...day('Monday'), exercises: [row('Leg Press'), row('Seated Cable Row'), row('Chest Press Machine'), row('Lateral Raises'), row('Hammer Curls'), row('Calf Raises'), row('Side Plank')] }] as any, false, false, held)
    hold.holdLatePregnancyWeek?.(week, false, true, held, undefined, false, (d: any) => d.day === 'Friday')
    check('...and a half-trained week gives its share, not the whole surplus', week[0].exercises.every((e: any) => e.sets === 4) && week[2].exercises.reduce((n: number, e: any) => n + e.sets, 0) === 9, week.map(d => d.exercises.map((e: any) => e.sets)))

    // (By hand again: a week she shortened herself, with one day left to write, does not lower what the next week may hold.)
    const from = new Map<string, number>(), full = () => [day('Monday'), day('Wednesday'), day('Friday')] as any[], thirdWeek = full()
    hold.holdLatePregnancyWeek?.(full(), false, false, from)
    hold.holdLatePregnancyWeek?.([{ ...day('Monday'), exercises: [row('Leg Press')] }, day('Friday')] as any, false, true, from, undefined, false, (d: any) => d.day === 'Friday')
    hold.holdLatePregnancyWeek?.(thirdWeek, false, true, from)
    check('...nor does a part-done short week lower the one after it', thirdWeek.every(d => d.exercises.every((e: any) => e.sets === 4)), thirdWeek.map(d => d.exercises.map((e: any) => e.sets)))

    const BIG = /^(Deadlifts|Trap Bar Deadlift|Sumo Deadlift|Barbell Squats|Front Squat)$/
    const up: unknown[] = []
    let late10 = 0
    const climb = (who: string, s: string, p: any, m: any[]) => {
      const last = new Map<string, number>()
      for (const w of loading(m)) { if (!hold.planWeekIsLate(p, AT, w.week_number)) continue
        const now = new Map<string, number>()
        for (const r of rows([w], r => BIG.test(r.e.name) && r.e.suggested_load_kg)) { const k = load.categorize(r.x); now.set(k, Math.max(now.get(k) ?? 0, r.e.suggested_load_kg)) }
        for (const [k, kg] of now) { late10++; if (last.has(k) && kg > last.get(k)! + 0.01) up.push(`${who} ${s} w${w.week_number} ${k} ${last.get(k)} > ${kg}`); last.set(k, kg) } }
    }
    P.midBar = person('midBar', '1010100', { ...F, age: 32, weight_kg: 80, height_cm: 166, training_experience: 'advanced', health_conditions: ['pregnancy'], due_date: '2027-01-25' })
    P.midFive = person('midFive', '1110110', { ...F, age: 32, weight_kg: 66, height_cm: 166, training_experience: 'intermediate', health_conditions: ['pregnancy'], due_date: '2027-01-15', recovery_capacity: 'high', fitness_goal: 'fat_loss' })
    P.trained = person('trained', '1101100', { ...F, age: 33, weight_kg: 66, height_cm: 166, training_experience: 'advanced', ...LONG })
    for (const s of SEEDS) {
      for (const who of ['midBar', 'midFive', 'pregMid']) climb(who, s, P[who], await build(who, s))
      const change = { health_conditions: ['pregnancy'], due_date: '2027-02-01' }
      climb('trained, ticked', s, { ...P.trained, ...change }, await inWeek(7, async () => (await after('trained', s, 7, 'health_conditions', change)).now))
    }
    none(`the deadlift and the squat never go up from 28 weeks, a version from an earlier block included (${late10} weeks)`, late10 > 60 ? up : ['too few'])
    // Two versions in one week: the lighter one never lowers the heavier.
    const two = new Map<string, number>(), pair = (a: number, b: number) => [{ day: 'Monday', focus: 'Legs', exercises: [{ name: 'Barbell Squats', sets: 3, reps: '8-10', suggested_load_kg: a }, { name: 'Front Squat', sets: 3, reps: '10-12', suggested_load_kg: b }] }] as any
    const second = pair(60, 40); hold.holdLatePregnancyWeek?.(pair(60, 40), false, false, two); hold.holdLatePregnancyWeek?.(second, false, true, two)
    check('...and a light front squat beside it does not lower her squat', second[0].exercises[0].suggested_load_kg === 60, second[0].exercises.map((e: any) => e.suggested_load_kg))
    // A deadlift that was off the plan for a block, with only a light one-hand one in its place, comes back at its own number.
    const kinds = new Map<string, number>(), one = (name: string, kg: number) => [{ day: 'Monday', focus: 'Legs', exercises: [{ name, sets: 3, reps: '8-10', suggested_load_kg: kg }] }] as any, backAgain = one('Deadlifts', 60)
    hold.holdLatePregnancyWeek?.(one('Deadlifts', 50), false, false, kinds); hold.holdLatePregnancyWeek?.(one('Suitcase Deadlift', 12), false, true, kinds); hold.holdLatePregnancyWeek?.(backAgain, false, true, kinds)
    check('...nor does a suitcase deadlift set the deadlift', backAgain[0].exercises[0].suggested_load_kg === 50, backAgain[0].exercises[0].suggested_load_kg)
    P.pregBack = person('pregBack', '1010100', { ...F, age: 32, weight_kg: 72, height_cm: 164, training_experience: 'intermediate', health_conditions: ['pregnancy'], due_date: '2027-03-01', ...BACK })
    const twist = (r: Row) => r.x.movement_pattern === 'core' && r.x.substitution_group === 'core_rotational', turned: unknown[] = []
    for (const s of SEEDS) for (const who of ['pregBack']) turned.push(...rows(await build(who, s), twist).map(r => said(who, s, r)))
    none('a sore back late in pregnancy braces too, never a woodchop', turned)
    const copies = await lib('exercise-near-copies'); db.registerNearCopies?.(copies.NEAR_COPIES)
    const said10 = stops.swapHardStop(entry('Good Mornings'), P.pregMid, [], today(6)) ?? ''
    check('every good morning is off her swap list, near-copies too, in a sentence that reads', ['Dumbbell Good Morning', 'Dumbbell Seated Good Morning', 'Dumbbell Single-Leg Good Morning', 'Barbell Good Morning'].every(n => !!entry(n) && stops.swapHardStop(entry(n), P.pregMid, [], today(6)) != null) && /is one your plan leaves out/.test(said10), said10)
  }

  console.log('\n11. A bar and nothing else, a healed back, and the order after an ease-off')
  {
    const BAR = { equipment_access: 'home_gym', kit_statements: [{ mode: 'only', items: ['barbell', 'squat_rack', 'bench'] }] }
    P.barLight = person('barLight', '1101100', { ...F, age: 31, weight_kg: 55, height_cm: 165, training_experience: 'intermediate', training_style: 'bodybuilding', ...BAR })
    P.barNovice = person('barNovice', '1010100', { ...F, age: 31, weight_kg: 47, height_cm: 157, training_experience: 'novice', training_style: 'bodybuilding', ...BAR })
    P.barBeginner = person('barBeginner', '1010100', { ...F, age: 31, weight_kg: 50, height_cm: 158, ...BAR })
    const over = (r: Row) => r.x.movement_pattern === 'vertical_push'
    const pikes: unknown[] = [], none11: unknown[] = [], preg: unknown[] = []
    for (const s of SEEDS) {
      for (const who of ['barLight', 'barNovice']) { const m = await build(who, s); pikes.push(...rows(m, r => /Pike/.test(r.e.name)).map(r => said(who, s, r)))
        if (who === 'barLight') for (const w of loading(m)) if (rows([w], r => over(r) && !!r.e.suggested_load_kg).length === 0) none11.push(`${who} ${s} w${w.week_number}`) }
      for (const who of ['barLight', 'barBeginner']) { const { was, now } = await inWeek(7, () => after(who, s, 7, 'health_conditions', { health_conditions: ['pregnancy'], due_date: '2027-02-01' }))
        for (let i = 8; i < 16; i++) if (rows([was[i]], over).length > 0 && rows([now[i]], over).length === 0) preg.push(`${who} ${s} w${i + 1}`) }
    }
    none('no pike push-up for a light woman whose bar was too heavy to press', pikes)
    none('...she presses one end of the bar overhead every loading week', none11)
    const banned11: unknown[] = []
    for (const s of SEEDS.slice(0, 3)) { const p = structuredClone(P.barLight), no = ['Landmine Press']
      const m = await quiet(() => { plan.setRandomSource(seeded.seededRngFromKey(`remark|banned|${s}`)); try { return plan.generateMesocycle(p, plan.generateExercisePlan(structuredClone(p), no).plan, no, undefined, AT) } finally { plan.resetRandomSource() } })
      banned11.push(...rows(m, r => /Pike/.test(r.e.name)).map(r => said('barLight', s, r))) }
    none('...nor for one who has banned that press too: the bar stays', banned11)
    none('...and ticking pregnant does not take the overhead press away', preg)
    const mornings: unknown[] = []
    for (const s of SEEDS) mornings.push(...rows(await build('novice', s, { ...F, weight_kg: 47, height_cm: 154 }), r => r.e.name === 'Good Mornings').map(r => said('47 kg novice', s, r)))
    none('no good morning for someone whose estimate is under the empty bar', mornings)

    const risen: unknown[] = []
    let read11 = 0
    for (const s of SEEDS) { const { was, now } = await after('back', s, 6, 'injuries', { injuries: [] })
      for (let i = 5; i < 16; i++) { const old = new Map<string, number>(); for (const r of rows([was[i]], r => r.e.suggested_load_kg)) old.set(r.e.name, Math.max(old.get(r.e.name) ?? 0, r.e.suggested_load_kg))
        for (const r of rows([now[i]], r => r.e.suggested_load_kg && old.has(r.e.name))) { read11++; if (r.e.suggested_load_kg > old.get(r.e.name)! + 0.01) risen.push(`${said('back', s, r)} was ${old.get(r.e.name)}`) } } }
    none(`a back that has healed brings no lift back heavier in one step (${read11} read)`, risen)

    const waits: unknown[] = []
    for (const [who, code] of [['older', 'shoulders'], ['older', 'elbows'], ['lifter', 'elbows']]) for (const s of SEEDS) {
      const m = await build(who, s), days = m[5].days.filter((d: any) => d.exercises.length).map((d: any) => ({ weekNumber: 6, dayName: d.day, date: today(6) }))
      const r = await quiet(() => adapt.substituteForInjury({ mesocycle: structuredClone(m), profile: P[who], injuryCode: code, targetDays: days, exclusions: [], context: { ...context(6), constraints: limits.NO_ACTIVE_ADAPTATIONS, constrainedUntil: null } }))
      const behind = (w: any) => w.days.flatMap((d: any) => { const l = rows([{ ...w, days: [d] }]), small = l.findIndex(x => x.x.movement_pattern === 'isolation_tricep' && x.x.mechanics_tier === 'tier3_isolation'); return small < 0 ? [] : l.slice(small + 1).filter(x => /^(horizontal|vertical)_(push|pull)$/.test(x.x.movement_pattern) && /_compound$/.test(x.x.mechanics_tier)).map(x => said(who, s, x)) })
      if (behind(r.mesocycle[5]).length > behind(m[5]).length) waits.push(...behind(r.mesocycle[5]))
    }
    const rebuilt: unknown[] = []
    for (const who of ['older', 'lifter']) for (const s of SEEDS) { const { was, now } = await after(who, s, 6, 'injuries', { injuries: ['wrists'] })
      const behind = (w: any) => w.days.flatMap((d: any) => { const l = rows([{ ...w, days: [d] }]), small = l.findIndex(x => /^isolation_/.test(x.x.movement_pattern) && x.x.mechanics_tier === 'tier3_isolation'); return small < 0 ? [] : l.slice(small + 1).filter(x => /^(horizontal|vertical)_(push|pull)$/.test(x.x.movement_pattern) && /_compound$/.test(x.x.mechanics_tier)).map(x => said(who, s, x)) })
      for (let i = 5; i < 16; i++) if (behind(now[i]).length > behind(was[i]).length) rebuilt.push(...behind(now[i])) }
    none('...nor after a rebuild for sore wrists', rebuilt)
    none('after an ease-off no press waits behind the arm work that took a dip\'s place', waits)
  }

  console.log('\n12. The final review: a log not read, near-copies, the last hinge or pulldown, and the hold after a light block')
  {
    const [copies, repriced, first, client, editContext] = await Promise.all(['exercise-near-copies', 'repriced-lifts', 'first-block', 'supabase', 'plan-edit-context'].map(lib))
    db.registerNearCopies?.(copies.NEAR_COPIES)
    const versions = [...(db.machineVersions?.() ?? []), ...(db.logOnlyExercises?.() ?? [])], read = new Set<string>(repriced.weightReadLifts?.() ?? repriced.WEIGHT_READ_LIFTS)
    const belts = db.EXERCISE_DATABASE.filter((e: any) => e.accepts_added_load).map((e: any) => e.name), whose = new Set(['Hack Squat', 'Belt Squat', 'Good Mornings', ...belts])
    const want = [...whose, ...versions.filter((e: any) => whose.has(e.parent)).map((e: any) => e.name)] as string[]
    none(`every version of a corrected or belted lift is read from his log (${want.length} names)`, want.length > 30 && ['Barbell Good Morning', 'Neutral-Grip Pull-Up', 'Parallel Bar Dips'].every(n => want.includes(n)) ? want.filter(n => !read.has(n)) : ['the list is empty'])
    none('...and every catalogue version of a move a rebuild takes out', versions.filter((e: any) => (first.GIVES_WAY_MOVES ?? ['Chest Dips']).includes(e.parent)).filter((e: any) => !(repriced.withVersions?.(first.GIVES_WAY_MOVES) ?? []).includes(e.name)).map((e: any) => e.name))
    const gm = entry('Barbell Good Morning')
    const guess = () => repriced.oldGuess(gm, P.lifter, 85, { reps: '8-10', intensity: 'RPE 8' })
    base.noteTrainingHistory(P.lifter.id, { baseWeeks: 6, provenMoves: [], provenKg: {} })
    const before = guess()
    base.noteTrainingHistory(P.lifter.id, { baseWeeks: 6, provenMoves: [], provenKg: base.provenKgFrom([{ exercise_name: 'Barbell Good Morning', weight_kg: 85, reps_completed: 8 }]) })
    check('...so a weight he lifted on one is his', before && !guess(), [before, guess()])
    base.noteTrainingHistory(P.lifter.id, { baseWeeks: 0, provenMoves: [] })

    // The log fails to load; every other read is fine. The rebuild refuses, unless this visit had read it before.
    const asked: string[][] = []
    let down = true
    client.setSupabaseClient({ from: (table: string) => {
      const q: any = new Proxy({}, { get: (_t, k) => {
        if (k !== 'then') return (...a: any[]) => { if (k === 'in' && a[0] === 'exercise_name') asked.push(a[1]); if (k === 'select' && /completed_at|\*/.test(String(a[0])) && table === 'exercise_set_logs') q_log.add(q); return q }
        const answer = down && q_log.has(q) ? { data: null, error: { message: 'down' } } : { data: [], error: null }
        return (ok: any) => Promise.resolve(answer).then(ok)
      } })
      return q
    } } as any)
    const q_log = new Set<any>()
    {
      const m = await build('lifter', 'q1'), who = { ...P.lifter, id: 'remark-unread' }, load12 = () => inWeek(6, () => quiet(() => editContext.loadPlanEditContext(who, m, AT)))
      const go = async () => { const c = await load12(); return quiet(() => rebuild.rebuildFromCurrentWeek({ ...who, session_duration_preference: '45-60' }, [], structuredClone(m), 6, c, { seedKey: 'unread', keep: true, loadCarries: true })) }
      const refused = await go()
      check('his log not read, and never read this visit: the rebuild refuses', refused.ok === false && !refused.mesocycle, refused.ok)
      check('...the read asked for the near-copies too', asked.length >= 2 && asked.every(l => l.includes('Barbell Good Morning') && l.includes('Parallel Bar Dips')), asked.map(l => l.length))
      base.noteTrainingHistory(who.id, { baseWeeks: 5, provenMoves: ['Chest Dips'], provenKg: {} })
      const kept = await go(), h = await quiet(() => editContext.readTrainingHistory(who.id))
      check('...read earlier in the visit: that answer is used and the rebuild runs', kept.ok === true && h.baseWeeks === 5 && !h.unread, [kept.ok, kept.error, h])
      down = false
      const fine = await go()
      check('...and with the read back it runs', fine.ok === true, fine.error)
    }

    // The last of a movement. Two light women whose saved plans hinge on good mornings alone, and a heavy novice with one pulldown.
    P.barLight12 = person('barLight12', '1101100', { ...F, age: 31, weight_kg: 47, height_cm: 157, training_experience: 'novice', training_style: 'bodybuilding', equipment_access: 'home_gym', kit_statements: [{ mode: 'only', items: ['barbell', 'squat_rack', 'bench'] }] })
    P.heavy12 = person('heavy12', '1010100', { age: 41, weight_kg: 132, training_experience: 'novice', fitness_goal: 'fat_loss' })
    const hinge = (r: Row) => r.x.movement_pattern === 'hip_hinge', down12 = (r: Row) => r.x.movement_pattern === 'vertical_pull'
    /** His saved plan with one hinge or pulldown a week, the others of it become `other`. */
    const oneOnly = (m: any[], which: (r: Row) => boolean, name: string | null, other: string) => m.map(w => {
      let had = false
      return { ...w, days: w.days.map((d: any) => ({ ...d, engine_version: 8, exercises: d.exercises.map((e: any) => { const x = entry(e.name); if (!x || x.mechanics_tier === 'primer' || !which({ w, d, e, x })) return e
        if (!had) { had = true; return name ? { ...e, name, tier: 'tier_2_secondary', suggested_load_kg: e.suggested_load_kg ? 20 : null, per_set_load: undefined } : e }
        const o = entry(other); return { ...e, name: other, movement_pattern: 'isolation', tier: 'tier_3_accessory', suggested_load_kg: o ? 5 : null, per_set_load: undefined } }) })) }
    })
    const EVERY: [string, RegExp][] = [['squat', /^(knee_dominant|single_leg)$/], ['hinge', /^hip_hinge$/], ['bench', /^horizontal_push$/], ['press', /^vertical_push$/], ['row', /^horizontal_pull$/], ['pulldown', /^vertical_pull$/]]
    const upgrade = async (who: string, m: any[]) => {
      let shown: any = null
      const live = { profile: P[who], exclusions: [], mesocycle: m, liveWeek: 6, today: today(6), planCreatedAt: AT, paused: false, memory: { landing: null }, loadContext: async () => context(6), save: async () => {}, show: (x: any) => { shown = x } } as any
      const t = await quiet(() => update.makePlanUpdateController(live).plan())
      if (t.kind === 'offer') await quiet(() => update.makePlanUpdateController(live).confirm(t.seedKey))
      return shown ?? m
    }
    for (const [who, which, name, other, what] of [['light', hinge, 'Good Mornings', 'Leg Extensions', 'hinge'], ['barLight12', hinge, 'Good Mornings', 'Calf Raises (Bodyweight)', 'hinge'], ['heavy12', down12, null, 'Rear Delt Flyes', 'pulldown']] as [string, (r: Row) => boolean, string | null, string, string][]) {
      const lost: unknown[] = [], heavy: unknown[] = []
      let held12 = 0
      for (const s of SEEDS.slice(0, 4)) {
        const m = oneOnly(await build(who, s), which, name, other)
        for (const [road, now] of [['update', await inWeek(6, () => upgrade(who, m))], ['length', (await inWeek(6, () => after(who, s, 6, 'session_duration_preference', { session_duration_preference: '30-45' }, m))).now], ['days', (await inWeek(6, () => after(who, s, 6, 'training_days', { training_days: on(who === 'heavy12' ? '1101100' : '1010100') }, m))).now]] as [string, any[]][])
          for (let i = 5; i < 16; i++) { if (rows([m[i]], which).length === 0) continue
            held12++; const l = rows([now[i]], which); if (l.length === 0) lost.push(`${road} ${s} w${i + 1}`)
            for (const [q, is] of EVERY) if (rows([m[i]], r => is.test(r.x.movement_pattern)).length > 0 && rows([now[i]], r => is.test(r.x.movement_pattern)).length === 0) lost.push(`${road} ${s} w${i + 1} ${q}`)
            if (name) heavy.push(...l.filter(r => r.e.name === name && (r.e.suggested_load_kg > 20.01 || plan.givesWayOnRebuild(r.x, { ...P[who], plan_week: { block: r.w.block_number - 1 } }))).map(r => said(who, s, r))) }
      }
      none(`${who}: no week loses its last ${what}, or any other movement, on an update, a new length or new days (${held12} weeks)`, held12 > 60 ? lost : ['too few'])
      if (name) none('...and no good morning comes back where the empty bar is over her', heavy)
    }

    const { standInRank } = await lib('keep-his-lifts'), order = (who: string, ...names: string[]) => names.map(n => standInRank?.(entry('Good Mornings'), entry(n), P[who]) ?? 99)
    const up12 = (l: number[]) => l.every((n, i) => i === 0 || n > l[i - 1])
    check('for a good morning: the Romanian deadlift, then a machine or a hip thrust, then a deadlift, then no weight', up12(order('light', 'Romanian Deadlifts', 'Hip Thrust', 'Deadlifts', 'Single-Leg Glute Bridge')), order('light', 'Romanian Deadlifts', 'Hip Thrust', 'Deadlifts', 'Single-Leg Glute Bridge'))
    check('...and with a bar and no dumbbells, the hip thrust', up12(order('barLight12', 'Hip Thrust', 'Romanian Deadlifts')), order('barLight12', 'Hip Thrust', 'Romanian Deadlifts'))

    // From 28 weeks the hold stops a rise, after a light block too.
    P.shortTwo = person('shortTwo', '1001000', { ...F, age: 34, weight_kg: 76, height_cm: 166, training_experience: 'novice', session_duration_preference: '30-45' })
    const cut12: unknown[] = [], rise12: unknown[] = [], two12: unknown[] = []
    for (const s of SEEDS) {
      const change = { health_conditions: ['pregnancy'], due_date: '2027-01-18' }, { was, now, p } = await inWeek(5, () => after('shortTwo', s, 5, 'health_conditions', change))
      // (Re-anchored 27 Dec 2026 on the lead's ruling that a block from 28 weeks never holds more than the week before it: the weeks after a light block
      // used to come back up to the block before that, 27 to 34. They hold what the light block held, within a set.)
      const l12 = loading(now), prev = (w: any) => sets(l12[l12.indexOf(w) - 1])
      for (const w of loading(now).filter(w => w.week_number >= 13)) { if (!hold.planWeekIsLate(p, AT, w.week_number) || sets(w) > prev(w) + 1 || (sets(was[w.week_number - 1]) >= prev(w) && sets(w) < prev(w) - 2)) cut12.push(`${s} w${w.week_number} ${prev(w)} > ${sets(w)}`)
        for (const r of rows([w], r => r.e.tier === 'tier_1_primary')) if (r.e.sets < 3) two12.push(said('shortTwo', s, r)) }
      P.shortPreg = { ...P.shortTwo, id: 'remark-shortPreg', health_conditions: ['pregnancy'], due_date: '2027-01-04' }
      for (const [field, c] of [['training_days', { training_days: on('1010100') }], ['session_duration_preference', { session_duration_preference: '45-60' }]] as [string, any][]) {
        const r = await inWeek(8, () => after('shortPreg', s, 8, field, c)), at = sets(r.was[6])
        for (const w of loading(r.now).filter(w => w.week_number >= 9)) if (sets(w) > at) rise12.push(`${field} ${s} w${w.week_number} ${at} > ${sets(w)}`)
      }
    }
    none('ticked pregnant, the weeks after a light block hold what it held: never more, and never cut further', cut12)
    none('...the main lift keeps its three sets', two12)
    none('...and new days or a longer session never bring more sets than the last loading week', rise12)
    const seq = (...n: [number, boolean][]) => { const h = new Map<string, number>(); return n.map(([k, late]) => { const d = [{ day: 'Monday', focus: 'x', exercises: Array.from({ length: 6 }, (_, i) => ({ name: ['Leg Press', 'Seated Cable Row', 'Chest Press Machine', 'Lat Pulldown', 'Hammer Curls', 'Side Plank'][i], sets: k, reps: '8-10' })) }] as any; hold.holdLatePregnancyWeek(d, false, late, h); return hold.weekSets(d) }) }
    check('by hand: 24, 24, 24 then a light 12, then 30 comes to 24', JSON.stringify(seq([4, false], [4, false], [4, false], [2, true], [5, true])) === '[24,24,24,12,24]', seq([4, false], [4, false], [4, false], [2, true], [5, true]))
    check('...and 28 weeks reached after a lighter block holds to that block, never back up to the one before', JSON.stringify(seq([5, false], [5, false], [5, false], [4, false], [4, false], [3, false], [5, true])) === '[30,30,30,24,24,18,24]', seq([5, false], [5, false], [5, false], [4, false], [4, false], [3, false], [5, true]))

    const cut = new Map<string, number>(), wk = (k: number, more: any = {}) => [{ day: 'Monday', focus: 'x', ...more, exercises: ['Leg Press', 'Seated Cable Row', 'Chest Press Machine', 'Lat Pulldown', 'Hammer Curls', 'Side Plank'].map((name, i) => ({ name, sets: i === 0 ? k - 1 : k, reps: '8-10' })) }] as any, later = wk(5)
    hold.holdLatePregnancyWeek(wk(4), false, false, cut); hold.holdLatePregnancyWeek(wk(4, { shortened_to_minutes: 40 }).map((d: any) => ({ ...d, exercises: d.exercises.slice(0, 5) })), false, true, cut); hold.holdLatePregnancyWeek(later, false, true, cut)
    check('...and a session she shortened herself is no ceiling for the next week', hold.weekSets(later) === 23, hold.weekSets(later))

    check('...a light block before 28 weeks is passed over for the one before it', JSON.stringify(seq([4, false], [4, false], [4, false], [2, false], [2, false], [2, false], [5, true])) === '[24,24,24,12,12,12,24]', seq([4, false], [4, false], [4, false], [2, false], [2, false], [2, false], [5, true]))
    check('...and an ordinary block of fewer exercises lowers it: 24, then 18, then never 30', JSON.stringify(seq([4, false], [3, true], [5, true])) === '[24,18,18]', seq([4, false], [3, true], [5, true]))

    // A sore back's third trunk slot: never the same hold twice in a session.
    const twice: unknown[] = []
    let trunk12 = 0
    for (const [style, goal, level] of [['functional', 'fat_loss', 'advanced'], ['functional', 'conditioning', 'advanced'], ['hybrid', 'conditioning', 'advanced'], ['hybrid', 'fat_loss', 'advanced']]) for (const s of SEEDS) {
      const id = `kb-${style}-${goal}`
      P[id] = person(id, '1101100', { age: 30, training_experience: level, training_style: style, fitness_goal: goal, injuries: ['lower_back', 'knees'], session_duration_preference: '90+', recovery_capacity: 'high' })
      for (const w of (await build(id, s)).filter((_, i) => i % 4 === 0)) for (const d of w.days) { const l = rows([{ ...w, days: [d] }]); for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) { if (l[a].x.movement_pattern !== 'core' || l[b].x.movement_pattern !== 'core') continue; trunk12++; if (db.isGenuineDuplicate(l[a].x, l[b].x)) twice.push(`${id} ${s} w${w.week_number} ${d.day} ${l[a].e.name} + ${l[b].e.name}`) } }
    }
    none(`a sore back and knees never holds the same brace twice in a session (${trunk12} pairs)`, trunk12 > 20 ? twice : ['too few'])
  }

  console.log(`\nremark-safety: ${ran} checks ran, ${failures} failed`)
  process.exit(failures > 0 ? 1 : 0)
})()
