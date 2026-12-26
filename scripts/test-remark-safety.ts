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
    const bar = (r: Row) => r.x.movement_pattern === 'vertical_push' && load.loadingMode(r.x) === 'barbell' && !/Landmine/.test(r.e.name)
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

  console.log(`\nremark-safety: ${ran} checks ran, ${failures} failed`)
  process.exit(failures > 0 ? 1 : 0)
})()
