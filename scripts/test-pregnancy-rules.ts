// ---------------------------------------------------------------------------
// PREGNANCY: EXERCISE RULES (his ruling 14 Nov 2026, "Exercise rules only"; pregnancy-rules.ts). While "Pregnant" is
// ticked no plan holds a jumping or impact move or a move lying flat (back or front), each is replaced by one of the
// same kind, and a pick from the whole catalogue says so. Calories and food are untouched. One exit, at the bottom.
// ---------------------------------------------------------------------------
import fs from 'fs'
import { EXERCISE_DATABASE, getExerciseEntry } from '../src/lib/exercise-db'
import { generateMesocycle, getConstrainedPool, getExerciseCompatibilityWarnings, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { PREGNANCY_LATE_REPLACEMENTS, lateReplacementKind, domingCue, DOMING_CUE } from '../src/lib/pregnancy-rules'
import { dueDatePauseSince } from '../src/lib/health-conditions'
import { setPlanPausedSince, pausedForDueDateOf, PAUSE_WORDS } from '../src/lib/plan-pause'
import { readFileSync } from 'fs'
import { PREGNANCY_LATE_EXCLUDED, PELVIC_FLOOR_WARMUP_ITEM, pregnancyExclusion, pregnancyWarning, PREGNANCY_IMPACT, PREGNANCY_LYING, PREGNANCY_ABDOMINAL_STRAIN, PREGNANCY_REP_FLOOR } from '../src/lib/pregnancy-rules'
import { isContraindicatedFor, INJURED_JOINTS } from '../src/lib/exercise-db'
import { detectPlanInvalidation } from '../src/lib/plan-invalidation'
import { pregnancyWeeksOn } from '../src/lib/health-conditions'
import { getAppNow, getLocalDateString } from '../src/lib/dev-clock'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { buildProfile, comboKey, generateAllCombinations } from './quality-grid'
import type { UserProfile } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

console.log('\n1. The lists, and nothing in the catalogue left undecided')
{
  const names = new Set(EXERCISE_DATABASE.map(e => e.name))
  const listed = [...PREGNANCY_IMPACT, ...PREGNANCY_LYING]
  check('every abdominal-strain name is a real catalogue entry', [...PREGNANCY_ABDOMINAL_STRAIN].every(n => names.has(n)))
  check('every name on the lists is a real catalogue entry (a typo would exclude nothing)', listed.every(n => names.has(n)), listed.filter(n => !names.has(n)))
  // READ BY POSITION, NOT ONLY BY NAME (18 Nov 2026). The first version of this check asked only about names, and a
  // flat bench press called "Neutral-Grip Dumbbell Press" went into a pregnant trainee's plan. An entry is now asked
  // about when its NAME, its own FORM CUES, or the GROUP it substitutes in suggests lying down or leaving the floor,
  // and every one asked about is decided: left out (the lists), or kept here on purpose with the reason it is kept.
  const KEPT: Record<string, string[]> = {
    'inclined, seated or standing, not flat': ['Incline Barbell Bench Press', 'Incline Dumbbell Press', 'Incline Machine Press', 'Chest Press Machine',
      'Cable Flyes', 'Pec Deck Machine', 'Machine Pullover', 'Straight-Arm Pulldown', 'Single-Arm Band Pulldown', 'Incline Dumbbell Curls',
      'Seated Machine Row', 'Seated Band Leg Curl', 'Seated Leg Curl', 'Iso-Lateral Kneeling Leg Curl', 'Seated Dip Machine', 'Machine Tricep Extension',
      'Smith Machine Shoulder Press', 'Rear Delt Flyes', 'Glute Kickback Machine', 'Cable Glute Kickback', 'Multi-Hip Machine', 'Hip Abduction Machine',
      'Pallof Press', 'Barbell Reverse Lunge', 'Front Squat'],
    // Cable Crunch, Ab Crunch Machine, Hanging Leg Raises and Ab Wheel Rollout were kept here (not flat) until 21 Nov 2026,
    // when his "yes fix all three" left them out for a different reason: they strain the stomach wall (PREGNANCY_ABDOMINAL_STRAIN).
    'shoulders up on a bench, hips moving (a hip thrust is not flat)': ['Hip Thrust', 'Dumbbell Hip Thrust', 'Machine Hip Thrust', 'Smith Machine Hip Thrust'],
    'hands and feet on the floor, nothing lying on the front (push-up and plank positions)': ['Push-Ups', 'Incline Push-Ups', 'Deficit Push-Ups', 'Archer Push-Ups',
      'Knee Push-Ups', 'Wide Push-Ups', 'Close-Grip Push-Ups', 'Decline Push-Ups', 'Push-Ups (Fists)', 'Incline Push-Ups (Fists)', 'Mountain Climbers', 'Plank', 'Plank Shoulder Taps', 'Bird Dog'],
    'standing at a wall': ['Wall Push-Ups', 'Wall Push-Ups (Fists)'],
    'side-lying or side-on': ['Side-Lying Hip Abduction', 'Clamshell', 'Side Plank', 'Copenhagen Plank'],
    'a step onto a box, not a jump': ['Low Box Step-Up', 'Box Squat (Bodyweight)'],
  }
  const kept = new Set(Object.values(KEPT).flat())
  const IMPACT_WORDS = /\b(jump|jumps|jumping|plyo|burpees?|bounds?|hops?|skipping|sprints?|jacks?|box|slams?|high knees)\b/i
  const LYING_WORDS = /(floor press|bench press|skull|dead bug|crunch|pullover|lying|glute bridge|hip thrust|hollow|flyes?|sit-?up|leg raise|supine|prone)/i
  const CUE_WORDS = /\b(lie|lying|lay|supine|prone|face[- ]down|on the pad|against the pad|flat bench|torso flat|under (a|the) (bar|table|sturdy)|straight line under|run on the spot|slam)\b/i
  const POSITION_GROUPS = new Set(['bench_press', 'fly_isolation', 'leg_curl', 'hip_thrust', 'core_dynamic', 'core_stability', 'lat_isolation', 'explosive_upper', 'explosive_lower'])
  const asksAbout = (e: (typeof EXERCISE_DATABASE)[number]) => IMPACT_WORDS.test(e.name) || LYING_WORDS.test(e.name)
    || CUE_WORDS.test([...(e.form_cues ?? []), e.coach_note_swap ?? ''].join(' ')) || POSITION_GROUPS.has(e.substitution_group)
  const undecided = EXERCISE_DATABASE.filter(e => asksAbout(e) && !pregnancyExclusion(e) && !kept.has(e.name)).map(e => e.name)
  check('every entry whose name, cues or group suggests lying down or jumping is decided here (left out, or kept on purpose)', undecided.length === 0, undecided)
  // PROVE THE DETECTOR ON KNOWN POSITIVES: it must ask about every move already on the lists, or it could not have
  // found them. (The name-only detector fails this on eleven of the moves added on 18 Nov.)
  const missedByDetector = listed.filter(n => !asksAbout(getExerciseEntry(n)!))
  check('...and the detector would have asked about every move on the lists', missedByDetector.length === 0, missedByDetector)
  check('nothing is both kept and left out, and every kept name is a real entry', [...kept].every(n => names.has(n) && !pregnancyExclusion({ name: n })), [...kept].filter(n => !names.has(n) || pregnancyExclusion({ name: n })))
  check('the flat presses a name alone does not give away are left out', ['Neutral-Grip Dumbbell Press', 'Dumbbell Squeeze Press'].every(n => pregnancyExclusion({ name: n }) === 'lying'))
  check('...and so are the moves lying face down on a pad or bench', ['Chest-Supported Row', 'T-Bar Row Machine', 'Reverse Hyper Machine', 'Back Extension Machine', 'Dumbbell Leg Curl'].every(n => pregnancyExclusion({ name: n }) === 'lying'))
  check('...the rows hung face-up under a bar or table, and the floor leg curls', ['Inverted Row', 'Table Row', 'Sliding Leg Curl', 'Single-Leg Sliding Leg Curl'].every(n => pregnancyExclusion({ name: n }) === 'lying'))
  check('...running on the spot and the ball slam are impact', ['High Knees', 'Medicine Ball Slams'].every(n => pregnancyExclusion({ name: n }) === 'impact'))
  const flat = getExerciseEntry('Barbell Bench Press')!
  check('a variant or machine copy answers as the exercise it is a version of', pregnancyExclusion({ name: 'Paused Bench Press', parent: 'Barbell Bench Press' }) === 'lying' && pregnancyExclusion(flat) === 'lying' && pregnancyExclusion({ name: 'Incline Barbell Bench Press' }) === null)
}

console.log('\n2. Real plans: none while pregnant; the same plans hold them otherwise (so it binds)')
{
  const all = generateAllCombinations().filter((_, i) => i % 389 === 0)
  const t = [0, 1].map(() => ({ hits: 0, exercises: 0, emptyTraining: 0 }))
  for (const c of all) for (const preg of [false, true]) {
    const p = buildProfile(c) as UserProfile
    if (preg) p.health_conditions = ['pregnancy']
    setRandomSource(seededRngFromKey(comboKey(c)))
    let meso; try { meso = generateMesocycle(p) } finally { resetRandomSource() }
    const x = t[preg ? 1 : 0]
    for (const w of meso) for (const d of w.days) {
      if (d.exercises.length === 0 && !d.plannedActivity && !/rest|recovery/i.test(d.focus ?? '')) x.emptyTraining++
      for (const e of d.exercises) { x.exercises++; if (pregnancyExclusion(e as never)) x.hits++ }
    }
  }
  console.log(`     ${all.length} profiles — not pregnant ${JSON.stringify(t[0])}, pregnant ${JSON.stringify(t[1])}`)
  check('not pregnant: the plans hold these moves (binds)', t[0].hits > 0, t[0])
  check('pregnant: not one, in any week', t[1].hits === 0, t[1])
  // 96%, MEASURED 4 Dec 2026 (was 97%): a pregnancy with no due date now takes the 28-week swaps (S2 #14), and that path
  // drops a slot when no supported version is left on the day (one-leg calf raises, planks, mountain climbers): 10,900 of
  // 11,340 exercises (96.1%), against 11,012 at a known early stage. No training day is left empty. The late path's
  // fill is a named follow-up (BACKLOG), not something this floor hides.
  // 95%, MEASURED 11 Dec 2026 (Builder B4, was 96%): the exercise-count caps by level and length (and one fewer on low
  // recovery) took BOTH groups down, 11,340 -> 11,188 not pregnant and 10,900 -> 10,656 pregnant (95.2%). Split by
  // length and recovery the pregnant share moved both ways (30-45 low 1.076 -> 1.042, 60-90 high 0.974 -> 0.947, the
  // rest unchanged or within a slot), so nothing pregnancy-specific was lost; the floor follows the new denominators.
  // 94%, MEASURED 26 Dec 2026 (was 95%): dips, heavy swings and good mornings left her pool (the coaches' re-mark), 9,964 -> 9,856
  // exercises, and 99% of the working sets stay (24,375 -> 24,141): a day that had a swing gives its sets to the other lifts.
  check('...every slot filled: no more empty training days, and at least 94% of the exercises', t[1].emptyTraining <= t[0].emptyTraining && t[1].exercises >= t[0].exercises * 0.94, t)
}

console.log('\n3. Every road that chooses an exercise')
{
  const base = buildProfile(generateAllCombinations().find(c => c.equipment === 'full_gym')!) as UserProfile
  const pool = getConstrainedPool({ ...base, health_conditions: ['pregnancy'] } as UserProfile)
  check('the shared pool (swap list, add, session rebuild, coach swap) holds none', pool.length > 0 && pool.every(e => !pregnancyExclusion(e)), pool.filter(e => pregnancyExclusion(e)).map(e => e.name))
  check('...and does hold them for the same profile not pregnant (binds)', getConstrainedPool(base).some(e => pregnancyExclusion(e)))
  // A SLOT IS FILLED, NOT EMPTIED: measured 15 Nov 2026, without the replacement 146 of 1,317 sampled profiles lost every
  // bench-press-type move while pregnant. This one (minimal kit, sore shoulders) keeps one only through the replacement.
  // RE-ANCHORED 21 Nov 2026: this was "minimal kit, SORE SHOULDERS", and it passed only through the leak fixed that day,
  // a replacement press that loads the sore shoulder. Now a replacement must clear the injury rule too, so that profile
  // has no press both rules allow (named in BACKLOG as the cost). The property, a lying press replaced by an upright
  // one, is held where an allowed press exists: the same minimal kit, no injury.
  const thinKey = 'minimalist|none|30-45|functional|beginner|hypertrophy|low|love'
  const thinCombo = generateAllCombinations().find(c => comboKey(c) === thinKey)
  check('the re-anchored fixture exists', !!thinCombo, thinKey)
  const thin = buildProfile(thinCombo ?? generateAllCombinations()[0]) as UserProfile
  const thinPool = getConstrainedPool({ ...thin, health_conditions: ['pregnancy'] } as UserProfile)
  const thinBase = getConstrainedPool(thin)
  check('...and binds: not pregnant, its bench-press group holds a lying press', thinBase.some(e => e.substitution_group === 'bench_press' && pregnancyExclusion(e)))
  check('a press left out is replaced by another press, so the pressing survives (minimal kit)', thinPool.some(e => e.substitution_group === 'bench_press') && thinPool.every(e => !pregnancyExclusion(e)), thinPool.filter(e => e.movement_pattern === 'horizontal_push').map(e => e.name))
  const sore = buildProfile(generateAllCombinations().find(c => comboKey(c) === 'minimalist|shoulders|30-45|functional|beginner|hypertrophy|low|tolerate')!) as UserProfile
  const sorePool = getConstrainedPool({ ...sore, health_conditions: ['pregnancy'] } as UserProfile)
  check('...and with sore shoulders, no replacement loads the shoulder', sorePool.every(e => !isContraindicatedFor(e, new Set(['shoulder']))), sorePool.filter(e => isContraindicatedFor(e, new Set(['shoulder']))).map(e => e.name))
  const src = strip(fs.readFileSync('src/lib/exercise-plan.ts', 'utf8'))
  check('generation and the shared pool both run the pregnancy stage', (src.match(/pool = stagePregnancyFilter\(pool, equipmentOnly, isPregnant\(profile\), (throwaway|trace), getFlaggedJoints\(profile\.injuries \|\| \[\]\), healthCautionApplies\(profile\)\)/g) ?? []).length === 2)
  const w = getExerciseCompatibilityWarnings(getExerciseEntry('Box Jumps')!, { ...base, health_conditions: ['pregnancy'] } as UserProfile)
  check('a pick from the whole catalogue says the plan leaves it out', w.some(x => /jumping move: your plan leaves these out while you are pregnant/.test(x)) && !getExerciseCompatibilityWarnings(getExerciseEntry('Box Jumps')!, base).some(x => /pregnant/.test(x)), w)
}

console.log('\n4. The rebuild offer says it')
{
  const on = detectPlanInvalidation({ health_conditions: [] } as unknown as UserProfile, { health_conditions: ['pregnancy'] } as never)
  const off = detectPlanInvalidation({ health_conditions: ['pregnancy'] } as unknown as UserProfile, { health_conditions: [] } as never)
  const other = detectPlanInvalidation({ health_conditions: [] } as unknown as UserProfile, { health_conditions: ['heart_condition'] } as never)
  check('ticking Pregnant offers a rebuild that names the moves left out', /leaves out jumping moves and moves lying flat/.test(on?.detail ?? ''), on)
  check('...unticking names them coming back; another condition says neither', /brings back the jumping and lying-flat moves/.test(off?.detail ?? '') && !/jumping/.test(other?.detail ?? ''), { off, other })
}

console.log('\n5. The coach')
{
  const coach = fs.readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
  check('the coach is told the plan leaves these out, never to suggest one, and that the pregnancy itself is the midwife\'s', /\$\{context\.pregnant === true \? `- THEY ARE PREGNANT\. Their plan leaves out every jumping or impact move and every move lying flat/.test(coach) && /midwife or GP/.test(coach))
  check('...and the chat tells it (strictly true; "not known" when the list was not read, W4 item 8)', /pregnant: healthConditionsKnown\(profile\) \? healthConditionsOf\(profile\)\.includes\('pregnancy'\) : HEALTH_LIST_NOT_KNOWN,/.test(fs.readFileSync('src/components/ChatAssistant.tsx', 'utf8')))
}

// ---------------------------------------------------------------------------
console.log('\n9. His "yes fix all three", 21 Nov 2026: an injury, heavy low reps, hard ab moves')
{
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const mum = (over: Partial<UserProfile>): UserProfile => ({
    age: 31, gender: 'female', height_cm: 166, weight_kg: 68, activity_level: 'light', fitness_goal: 'fat_loss',
    start_preference: 'train', equipment_access: 'full_gym', training_style: 'hybrid', training_experience: 'beginner',
    training_days: DAYS.map((d, i) => ({ day: d, available: [0, 2, 4].includes(i) })), session_duration_preference: '45-60',
    injuries: [], recovery_capacity: 'moderate', workout_split_preference: 'ai_recommendation', conditioning_preference: 'tolerate',
    health_conditions: ['pregnancy'], ...over,
  } as UserProfile)
  const planOf = (p: UserProfile, key: string) => { setRandomSource(seededRngFromKey(key)); const m = generateMesocycle(p); resetRandomSource(); return m }
  const all = (m: ReturnType<typeof generateMesocycle>) => m.flatMap(w => w.days.flatMap(d => d.exercises))

  // (1) Measured before: 64 of 64 pregnant plans with a back, knee, hip or wrist held a lift the injury rule forbids.
  for (const inj of [['lower_back'], ['knees'], ['hips'], ['wrists']]) {
    const flagged = new Set(inj.flatMap(i => INJURED_JOINTS[i]))
    for (const exp of ['beginner', 'advanced'] as const) {
      const bad = all(planOf(mum({ injuries: inj, training_experience: exp }), `pi${inj}${exp}`)).filter(e => { const en = getExerciseEntry(e.name); return en && isContraindicatedFor(en, flagged) })
      check(`pregnant, ${inj}, ${exp}: nothing the injury rule forbids`, bad.length === 0, [...new Set(bad.map(e => e.name))])
    }
    const pool = getConstrainedPool(mum({ injuries: inj })).filter(e => isContraindicatedFor(e, flagged))
    check(`pregnant, ${inj}: the swap shortlist agrees`, pool.length === 0, pool.map(e => e.name))
  }
  // The fixture binds: the same woman not pregnant is not given these either (the injury stage alone works), so the
  // leak was the pregnancy replacement; and a pregnancy replacement still happens (a lying move is replaced, not lost).
  const notPreg = all(planOf(mum({ injuries: ['lower_back'], health_conditions: [] }), 'pilower_backbeginner'))
  check('not pregnant, same back: nothing forbidden (the injury stage alone was always right)', notPreg.every(e => !isContraindicatedFor(getExerciseEntry(e.name)!, new Set(['lower_back_axial']))))

  // (2) No strength or power block, and 8 reps or more on every working set.
  for (const exp of ['intermediate', 'advanced'] as const) {
    const m = planOf(mum({ training_experience: exp, fitness_goal: 'hypertrophy' }), `strong${exp}`)
    check(`pregnant ${exp}: no strength or power block`, m.every(w => !/strength|power/i.test(w.phase_label ?? '')), [...new Set(m.map(w => w.phase_label))])
    const low = all(m).filter(e => getExerciseEntry(e.name)?.mechanics_tier !== 'primer' && /^\d+(-\d+)?$/.test(String(e.reps)) && Math.min(...String(e.reps).match(/\d+/g)!.map(Number)) < PREGNANCY_REP_FLOOR)
    check(`pregnant ${exp}: every working set is ${PREGNANCY_REP_FLOOR}+ reps`, low.length === 0, low.slice(0, 3).map(e => `${e.name} ${e.reps}`))
    const notM = planOf(mum({ training_experience: exp, fitness_goal: 'hypertrophy', health_conditions: [] }), `strong${exp}`)
    check(`not pregnant ${exp}: a strength block and sets under 8 (the fixture binds)`, notM.some(w => /strength/i.test(w.phase_label ?? ''))
      && all(notM).some(e => /^\d+(-\d+)?$/.test(String(e.reps)) && Math.min(...String(e.reps).match(/\d+/g)!.map(Number)) < 8))
  }
  check('the floor is 8', PREGNANCY_REP_FLOOR === 8)

  // (3) Hard ab moves are out, everywhere a pregnancy exclusion reaches, and anti-movement core stays.
  for (const n of ['Hanging Leg Raises', 'Ab Wheel Rollout', 'Russian Twist', 'Cable Crunch', 'Ab Crunch Machine']) {
    check(`${n}: left out while pregnant`, PREGNANCY_ABDOMINAL_STRAIN.has(n) && pregnancyExclusion({ name: n }) === 'abdominal' && !!getExerciseEntry(n))
  }
  for (const n of ['Bird Dog', 'Side Plank', 'Pallof Press', 'Plank']) check(`${n}: kept`, pregnancyExclusion({ name: n }) === null)
  const core = new Set<string>()
  for (const exp of ['intermediate', 'advanced'] as const) for (const style of ['hybrid', 'bodybuilding', 'functional'] as const)
    for (const e of all(planOf(mum({ training_experience: exp, training_style: style }), `core${exp}${style}`))) core.add(e.name)
  const strain = [...core].filter(n => PREGNANCY_ABDOMINAL_STRAIN.has(n))
  check('no hard ab move in six pregnant plans', strain.length === 0, strain)
  const coreNotPreg = new Set<string>()
  for (const exp of ['intermediate', 'advanced'] as const) for (const style of ['hybrid', 'bodybuilding', 'functional'] as const)
    for (const e of all(planOf(mum({ training_experience: exp, training_style: style, health_conditions: [] }), `core${exp}${style}`))) coreNotPreg.add(e.name)
  check('...where the same six not pregnant hold at least one (the fixture binds)', [...coreNotPreg].some(n => PREGNANCY_ABDOMINAL_STRAIN.has(n)))
  check('the search warning names it', /stomach wall/.test(pregnancyWarning('abdominal')))
  const w = getExerciseCompatibilityWarnings(getExerciseEntry('Hanging Leg Raises')!, mum({}))
  check('picking one from the whole catalogue says so', w.some(x => /stomach wall/.test(x)), w)
}

console.log('\n10. From 28 weeks, one notch lower: read at the date each PLAN week will be trained (21 Nov 2026)')
{
  // The week's date was worked out from the week inside its BLOCK (1-4), so every block's first week was dated today
  // and a woman 20 weeks pregnant had RPE 7-8 in plan weeks 13-15, at 32-35 weeks. Due 20 weeks after today's run.
  const today = getLocalDateString(getAppNow(undefined))
  const due = getLocalDateString(new Date(Date.parse(`${today}T12:00:00Z`) + 20 * 7 * 86_400_000))
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const p = { age: 30, gender: 'female', height_cm: 166, weight_kg: 66, activity_level: 'light', fitness_goal: 'functional',
    health_conditions: ['pregnancy'], due_date: due, start_preference: 'train', equipment_access: 'full_gym',
    training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Friday'].includes(d) })), session_duration_preference: '45-60',
    training_style: 'hybrid', training_experience: 'intermediate', injuries: [], recovery_capacity: 'moderate', workout_split_preference: 'ai_recommendation' } as unknown as UserProfile
  setRandomSource(seededRngFromKey('late28')); const m = generateMesocycle(p); resetRandomSource()
  const topRpe = (w: (typeof m)[number]) => Math.max(0, ...w.days.flatMap(d => d.exercises).map(e => { const r = String(e.intensity ?? '').match(/RPE\s*\d+(?:-(\d+))?/); const n = String(e.intensity ?? '').match(/RPE\s*(\d+)(?:-(\d+))?/); return n ? Number(n[2] ?? n[1]) : 0 }))
  const weekDate = (n: number) => getLocalDateString(new Date(Date.parse(`${today}T12:00:00Z`) + (n - 1) * 7 * 86_400_000))
  const late = m.filter(w => (pregnancyWeeksOn(due, weekDate(w.week_number)) ?? 0) >= 28)
  const early = m.filter(w => (pregnancyWeeksOn(due, weekDate(w.week_number)) ?? 0) < 28 && !w.is_deload)
  check('plan weeks past 28 weeks pregnant exist in this fixture', late.length >= 4, late.map(w => w.week_number))
  check('every one of them tops out at RPE 7', late.every(w => topRpe(w) <= 7), late.map(w => `${w.week_number}:${topRpe(w)}`))
  check('...while a week before 28 can still reach RPE 8 (the fixture binds)', early.some(w => topRpe(w) === 8), early.map(w => `${w.week_number}:${topRpe(w)}`))
}

console.log('\n11. His "yes fix all four", 21 Nov 2026: from 28 weeks, supported legs, no face-down work, weights held; pelvic floor always')
{
  const today = getLocalDateString(getAppNow(undefined))
  const dueIn = (weeks: number) => getLocalDateString(new Date(Date.parse(`${today}T12:00:00Z`) + weeks * 7 * 86_400_000))
  const weekDate = (n: number) => getLocalDateString(new Date(Date.parse(`${today}T12:00:00Z`) + (n - 1) * 7 * 86_400_000))
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const mum = (o: Record<string, unknown>) => ({ age: 30, gender: 'female', height_cm: 166, weight_kg: 66, activity_level: 'light', fitness_goal: 'functional',
    health_conditions: ['pregnancy'], due_date: dueIn(20), start_preference: 'train', equipment_access: 'full_gym',
    training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Friday'].includes(d) })), session_duration_preference: '45-60',
    training_style: 'hybrid', training_experience: 'intermediate', injuries: [], recovery_capacity: 'moderate', workout_split_preference: 'ai_recommendation', ...o } as unknown as UserProfile)
  const lateLeaks: string[] = [], earlyHeld: number[] = [], rising: string[] = [], noPelvic: string[] = [], missing: string[] = [], heavyDeload: string[] = []
  let earlyHolds = 0
  for (const eq of ['full_gym', 'home_gym', 'minimalist', 'bodyweight']) for (const style of ['hybrid', 'functional', 'bodybuilding']) for (const exp of ['novice', 'intermediate', 'advanced']) {
    setRandomSource(seededRngFromKey(`late${eq}${style}${exp}`))
    const m = generateMesocycle(mum({ equipment_access: eq, training_style: style, training_experience: exp })); resetRandomSource()
    const lastKg = new Map<string, number>()
    for (const w of m) {
      const late = (pregnancyWeeksOn(dueIn(20), weekDate(w.week_number)) ?? 0) >= 28
      // A block that only REACHES 28 weeks takes the late versions from its start, so "before" means a block wholly before.
      for (const d of w.days) {
        if (d.exercises.length > 0 && !d.warmup?.mobility.some(x => x.name === PELVIC_FLOOR_WARMUP_ITEM.name)) noPelvic.push(`${eq}/${style}/${exp} w${w.week_number} ${d.day}`)
        for (const e of d.exercises) {
          if (late && PREGNANCY_LATE_EXCLUDED.has(e.name)) lateLeaks.push(`${eq}/${style}/${exp} w${w.week_number} ${e.name}`)
          if (!late && w.week_number <= 4 && PREGNANCY_LATE_EXCLUDED.has(e.name)) earlyHolds++
          const kg = (e as { suggested_load_kg?: number }).suggested_load_kg
          if (late && !w.is_deload && kg != null) { const prev = lastKg.get(e.name); if (prev != null && kg > prev) rising.push(`${eq}/${style}/${exp} w${w.week_number} ${e.name} ${prev}->${kg}`) }
          // An easier week is never heavier than the lift's last loading week (the hold lowered week 15; the deload had
          // been worked out from the unheld number: a 12.5kg lat pulldown, then a 20kg deload).
          if (w.is_deload && kg != null) { const prev = lastKg.get(e.name); if (prev != null && kg > prev) heavyDeload.push(`${eq}/${style}/${exp} w${w.week_number} ${e.name} ${prev}->${kg}`) }
          if (!w.is_deload && kg != null) lastKg.set(e.name, kg)
        }
      }
      if (!w.is_deload) {
        const pats = new Set(w.days.flatMap(d => d.exercises.map(e => getExerciseEntry(e.name)?.movement_pattern)))
        if (!pats.has('knee_dominant') && !pats.has('single_leg')) missing.push(`${eq}/${style}/${exp} w${w.week_number} squat`)
      }
    }
  }
  check('no split-stance, single-leg or face-down exercise in any week from 28 weeks (36 plans)', lateLeaks.length === 0, lateLeaks.slice(0, 4))
  check('...while the first block (20-23 weeks) still holds some (the check binds, and early pregnancy is not narrowed)', earlyHolds > 0, earlyHolds)
  check('from 28 weeks no lift\'s weight rises between loading weeks', rising.length === 0, rising.slice(0, 4))
  check('no easier week is heavier than the lift\'s last loading week', heavyDeload.length === 0, heavyDeload.slice(0, 4))
  check('pelvic floor exercises in the warm-up of every training day', noPelvic.length === 0, noPelvic.slice(0, 3))
  check('every loading week still trains the legs', missing.length === 0, missing.slice(0, 3))
  setRandomSource(seededRngFromKey('pf-none'))
  const notPreg = generateMesocycle(mum({ health_conditions: [] })); resetRandomSource()
  check('...and nobody who is not pregnant gets them', notPreg.every(w => w.days.every(d => !d.warmup?.mobility.some(x => x.name === PELVIC_FLOOR_WARMUP_ITEM.name))))
  // Named here, not read from the list: a check that reads the list it guards cannot see a name taken off it.
  for (const n of ['Bulgarian Split Squats', 'Walking Lunges', 'Dumbbell Lateral Lunge', 'Dumbbell Reverse Lunge', 'Step-Ups',
    'Plank', 'Plank Shoulder Taps', 'Copenhagen Plank', 'Push-Ups', 'Decline Push-Ups', 'Pike Push-Ups', 'Mountain Climbers']) {
    check(`${n}: left out from 28 weeks`, PREGNANCY_LATE_EXCLUDED.has(n))
  }
  // A slot is REPLACED where something both rules allow exists, never just dropped: a minimalist kit keeps its pressing.
  {
    const pushes = (w: { days: { exercises: { name: string }[] }[] }) => w.days.reduce((n, d) => n + d.exercises.filter(e => ['horizontal_push', 'vertical_push'].includes(getExerciseEntry(e.name)?.movement_pattern ?? '') && getExerciseEntry(e.name)?.mechanics_tier !== 'primer').length, 0)
    setRandomSource(seededRngFromKey('lateminimalistbodybuildingnovice'))
    const mm = generateMesocycle(mum({ equipment_access: 'minimalist', training_style: 'bodybuilding', training_experience: 'novice' })); resetRandomSource()
    const earlyW = mm.find(w => w.week_number === 1)!, lateWs = mm.filter(w => !w.is_deload && (pregnancyWeeksOn(dueIn(20), weekDate(w.week_number)) ?? 0) >= 28)
    check('a minimalist kit keeps its pressing from 28 weeks (replaced, not dropped)', lateWs.length > 0 && lateWs.every(w => pushes(w) >= pushes(earlyW)), { early: pushes(earlyW), late: lateWs.map(pushes) })
  }
  check('every late-excluded name is a real catalogue entry', [...PREGNANCY_LATE_EXCLUDED].every(n => !!getExerciseEntry(n)), [...PREGNANCY_LATE_EXCLUDED].filter(n => !getExerciseEntry(n)))
}

console.log('\n12. The pregnancy audit, 22 Nov 2026 (his "A, and build fixes 2 and 3")')
{
  const today = getLocalDateString(getAppNow(undefined))
  const dueIn = (weeks: number) => getLocalDateString(new Date(Date.parse(`${today}T12:00:00Z`) + weeks * 7 * 86_400_000))
  const weekDate = (n: number) => getLocalDateString(new Date(Date.parse(`${today}T12:00:00Z`) + (n - 1) * 7 * 86_400_000))
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const mum = (o: Record<string, unknown>) => ({ age: 31, gender: 'female', height_cm: 166, weight_kg: 68, activity_level: 'light', fitness_goal: 'functional',
    health_conditions: ['pregnancy'], due_date: dueIn(10), start_preference: 'train', equipment_access: 'full_gym', conditioning_preference: 'tolerate',
    training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Friday', 'Saturday'].includes(d) })), session_duration_preference: '45-60',
    training_style: 'hybrid', training_experience: 'intermediate', injuries: [], recovery_capacity: 'moderate', workout_split_preference: 'ai_recommendation', ...o } as unknown as UserProfile)
  // (a) The near-copies that got through, by NAME, not by the list (the list is what the fix changed). Measured before
  // on the audit's 96 plans: 856 one-leg calf raises, 240 renegade rows, 144 reverse Nordics, 164 loaded rotations.
  const NEAR = /renegade row|reverse nordic|cossack|single-leg .*calf raise|calf raise hold|landmine rotation|rotary torso/i
  const leaks: string[] = []
  let earlyNear = 0, rowsShort = 0, calfShort = 0
  const pattern = (n: string) => getExerciseEntry(n)?.movement_pattern ?? ''
  for (const eq of ['full_gym', 'home_gym', 'minimalist', 'bodyweight']) for (const style of ['hybrid', 'functional', 'bodybuilding']) for (const exp of ['novice', 'intermediate', 'advanced']) {
    setRandomSource(seededRngFromKey(`g${eq}${style}${exp}10`))
    const m = generateMesocycle(mum({ equipment_access: eq, training_style: style, training_experience: exp })); resetRandomSource()
    for (const w of m) {
      const late = (pregnancyWeeksOn(dueIn(10), weekDate(w.week_number)) ?? 0) >= 28
      for (const d of w.days) for (const e of d.exercises) if (NEAR.test(e.name)) { if (late) leaks.push(`${eq}/${style}/${exp} w${w.week_number} ${e.name}`); else earlyNear++ }
    }
  }
  // Early weeks of a plan due in 24 weeks, to show the pattern still runs where it may (so the check binds).
  for (const eq of ['full_gym', 'minimalist', 'bodyweight']) for (const exp of ['intermediate', 'advanced']) {
    setRandomSource(seededRngFromKey(`e${eq}${exp}`)); const m = generateMesocycle(mum({ equipment_access: eq, training_style: 'functional', training_experience: exp, due_date: dueIn(24) })); resetRandomSource()
    const w1 = m[0], count = (w: typeof w1, pat: string) => w.days.reduce((n, d) => n + d.exercises.filter(e => pattern(e.name) === pat).length, 0)
    for (const w of m.filter(x => !x.is_deload && (pregnancyWeeksOn(dueIn(24), weekDate(x.week_number)) ?? 0) >= 28)) {
      if (count(w, 'horizontal_pull') < count(w1, 'horizontal_pull')) rowsShort++
      // (A calf raise that went in only for spare time may go where a later block's rests leave none: 26 Dec 2026. The week keeps one.)
      if (count(w, 'isolation_calf') < Math.min(1, count(w1, 'isolation_calf'))) calfShort++
    }
    for (const w of m) for (const d of w.days) for (const e of d.exercises) if (NEAR.test(e.name) && (pregnancyWeeksOn(dueIn(24), weekDate(w.week_number)) ?? 0) < 28) earlyNear++
  }
  check('no renegade row, reverse Nordic, Cossack squat, one-leg calf raise or loaded rotation from 28 weeks (36 plans)', leaks.length === 0, leaks.slice(0, 4))
  check('...while they still appear before 28 weeks (the check binds)', earlyNear > 0, earlyNear)
  check('a row is replaced by a row from 28 weeks, never dropped', rowsShort === 0, rowsShort)
  check('...and calf work by two-footed calf work', calfShort === 0, calfShort)
  check('a renegade row is replaced from the rows list', lateReplacementKind('Renegade Row', 'horizontal_pull') === 'pull')
  check('a one-leg calf raise from the calf list', lateReplacementKind('Single-Leg Dumbbell Calf Raise', 'isolation_calf') === 'calf')
  check('a reverse Nordic from the quad list', lateReplacementKind('Reverse Nordic Curl', 'isolation_quad') === 'quad')
  check('every replacement named is a real catalogue entry', Object.values(PREGNANCY_LATE_REPLACEMENTS).flat().every(n => !!getExerciseEntry(n)))
  check('...and none is itself left out while pregnant', Object.values(PREGNANCY_LATE_REPLACEMENTS).flat().every(n => !PREGNANCY_LATE_EXCLUDED.has(n) && !pregnancyExclusion({ name: n })))

  // (b) The doming line: on face-down and push-up work, only while pregnant.
  const preg = { health_conditions: ['pregnancy'] }
  check('a plank carries the doming line while pregnant', domingCue(preg, { name: 'Plank' }) === DOMING_CUE)
  for (const n of ['Push-Ups', 'Copenhagen Plank', 'Pike Push-Ups', 'Renegade Row', 'Archer Push-Ups']) check(`...and ${n}`, domingCue(preg, { name: n }) === DOMING_CUE)
  check('...never when she is not pregnant', domingCue({ health_conditions: [] }, { name: 'Plank' }) === null)
  check('...nor on a squat', domingCue(preg, { name: 'Goblet Squats' }) === null)
  check('the line is drawn on the exercise row', /domingCue\(profile, ex\) &&/.test(readFileSync('src/components/exercise/ExerciseRow.tsx', 'utf8')))

  // (c) The due date pauses the plan (his ruling "A").
  const p = (o: Record<string, unknown>) => ({ health_conditions: ['pregnancy'], due_date: '2026-12-10', ...o })
  check('no pause before the due date', dueDatePauseSince(p({}), '2026-12-09') === null)
  check('paused from the due date', dueDatePauseSince(p({}), '2026-12-10') === '2026-12-10')
  check('...and after it', dueDatePauseSince(p({}), '2027-01-20') === '2026-12-10')
  check('never without the pregnancy tick', dueDatePauseSince(p({ health_conditions: [] }), '2027-01-20') === null)
  check('never without a due date', dueDatePauseSince(p({ due_date: null }), '2027-01-20') === null)
  const app = readFileSync('src/App.tsx', 'utf8').replace(/^\s*\/\/.*$/gm, '')
  check('the app mirrors the due-date pause where every screen reads the pause', /setPlanPausedSince\(profile\.id, profile\.plan_paused_since \?\? dueDatePause, !!dueDatePause\)/.test(app))
  check('...saves it as a real pause so the phone reminders stop', /savePlanPause\(id, dueDatePause\)/.test(app))
  // 12 Dec 2026 (#14): the order lives in plan-pause.ts runPlanPause (the pause first), driven by test:pause-resume.
  check('...and resuming after it takes the pregnancy tick and due date off', /const endsPregnancy = !pause && !!dueDatePause/.test(app) && /pause, endsPregnancy, planLoaded/.test(app) && /takePregnancyOff: \(\) => updateProfileField\(id, pregnancyOff\)/.test(app) && /await opts\.takePregnancyOff\(\)/.test(readFileSync('src/lib/plan-pause.ts', 'utf8')))
  setPlanPausedSince('due-test', '2026-12-10', true)
  check('a due-date pause is known as one, for the cards', pausedForDueDateOf('due-test') === true)
  setPlanPausedSince('due-test', '2026-12-10', false)
  check('...and a pause she chose is not', pausedForDueDateOf('due-test') === false)
  check('the cards say her due date is here and to start after her postnatal check', /postnatal check/.test(PAUSE_WORDS.dueDateLine) && /due date/i.test(PAUSE_WORDS.dueDateCard))
}

console.log('\n13. No due date: the 28-week exercise swaps apply, the weight hold does not (the testers\' report, 4 Dec 2026, S2 #14)')
{
  const { lateExerciseSwapsApply, lateInPregnancy } = await import('../src/lib/health-conditions')
  const { swapHardStop } = await import('../src/lib/swap-advice')
  const today = getLocalDateString(getAppNow(undefined))
  const dueIn = (weeks: number) => getLocalDateString(new Date(Date.parse(`${today}T12:00:00Z`) + weeks * 7 * 86_400_000))
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const mum = (o: Record<string, unknown>) => ({ age: 31, gender: 'female', height_cm: 165, weight_kg: 64, activity_level: 'light', fitness_goal: 'functional',
    health_conditions: ['pregnancy'], due_date: null, start_preference: 'train', equipment_access: 'full_gym',
    training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Friday'].includes(d) })), session_duration_preference: '45-60',
    training_style: 'hybrid', training_experience: 'intermediate', injuries: [], recovery_capacity: 'moderate', workout_split_preference: 'ai_recommendation', ...o } as unknown as UserProfile)
  check('no due date: the swaps apply, the weight hold does not', lateExerciseSwapsApply(mum({}), today) && !lateInPregnancy(mum({}), today))
  check('a known early date (20 weeks to go): neither', !lateExerciseSwapsApply(mum({ due_date: dueIn(20) }), today) && !lateInPregnancy(mum({ due_date: dueIn(20) }), today))
  check('not pregnant: never', !lateExerciseSwapsApply(mum({ health_conditions: [] }), today))
  const unknownLeaks: string[] = []
  let earlyHolds = 0
  for (const eq of ['full_gym', 'home_gym', 'minimalist', 'bodyweight']) for (const style of ['hybrid', 'functional', 'bodybuilding']) for (const exp of ['novice', 'intermediate', 'advanced']) {
    setRandomSource(seededRngFromKey(`unknown${eq}${style}${exp}`)); const m = generateMesocycle(mum({ equipment_access: eq, training_style: style, training_experience: exp })); resetRandomSource()
    for (const w of m) for (const d of w.days) for (const e of d.exercises) if (PREGNANCY_LATE_EXCLUDED.has(e.name)) unknownLeaks.push(`${eq}/${style}/${exp} w${w.week_number} ${e.name}`)
    // The same people with a due date 20 weeks off: their first block keeps these moves (so the check binds).
    setRandomSource(seededRngFromKey(`unknown${eq}${style}${exp}`)); const e2 = generateMesocycle(mum({ equipment_access: eq, training_style: style, training_experience: exp, due_date: dueIn(20) })); resetRandomSource()
    for (const w of e2.filter(w => w.week_number <= 4)) for (const d of w.days) for (const e of d.exercises) if (PREGNANCY_LATE_EXCLUDED.has(e.name)) earlyHolds++
  }
  check('harness: the same plans with an early due date hold some of these moves (the check binds)', earlyHolds > 0, earlyHolds)
  check('no due date: no plan holds a move left out from 28 weeks (Rotary Torso, one-leg, face-down), in any week', unknownLeaks.length === 0, unknownLeaks.slice(0, 6))
  const rotary = getExerciseEntry('Rotary Torso Machine')!
  const stop = swapHardStop(rotary, mum({}), [], today)
  check('no due date: swapping in Rotary Torso Machine is refused, saying why and where to add the date', !!stop && /due date/.test(stop) && /won't swap it in/.test(stop), stop)
  check('...and with an early due date it is not refused for this', swapHardStop(rotary, mum({ due_date: dueIn(20) }), [], today) === null)
}

console.log('\n14. A block that reaches 28 weeks part-way through its last week takes the late versions, as every edit road judges it (27 Dec 2026)')
{
  const { pregnancyBans } = await import('../src/lib/keep-his-lifts')
  const start = '2026-09-07T08:00:00.000Z', named = (l: string[]) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => ({ day, available: l.includes(day) }))
  // 28 weeks falls on Wednesday 28 October, inside week 8 (Monday 26th): the Monday reads as not late, the block's last training day as late.
  const who = (o: Record<string, unknown>) => ({ id: undefined, age: 31, gender: 'female', height_cm: 166, weight_kg: 66, activity_level: 'moderate', preferred_time: 'evening', bmr: 1450, tdee: 2100, workout_split_preference: 'ai_recommendation', weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
    fitness_goal: 'hypertrophy', injuries: [], training_style: 'hybrid', session_duration_preference: '45-60', training_days: named(['Monday', 'Tuesday', 'Thursday', 'Friday']), health_conditions: ['pregnancy'], due_date: '2027-01-20', start_preference: 'train', ...o }) as unknown as UserProfile
  const held: string[] = [], listed: string[] = []
  let binds = 0
  for (const eq of ['full_gym', 'home_gym', 'minimalist', 'bodyweight']) for (const exp of ['novice', 'intermediate']) {
    const make = (due: string) => { const p = who({ equipment_access: eq, training_experience: exp, due_date: due }); setRandomSource(seededRngFromKey(`mid28${eq}${exp}`)); try { return { p, m: generateMesocycle(p, undefined, [], undefined, start) } } finally { resetRandomSource() } }
    const { p, m } = make('2027-01-20'), banned = pregnancyBans(p, m, start)
    for (const w of m) for (const d of w.days) for (const e of d.exercises) if (banned(w.week_number, e.name)) held.push(`${eq}/${exp} w${w.week_number} ${e.name}`)
    // Read off the list itself as well: generation and the bans share one judge, so asking only the bans would agree with a wrong one.
    for (const w of m.filter(w => w.week_number >= 5 && w.week_number <= 8)) for (const d of w.days) for (const e of d.exercises) if (PREGNANCY_LATE_EXCLUDED.has(e.name)) listed.push(`${eq}/${exp} w${w.week_number} ${e.name}`)
    // The same plan with the 28 weeks a fortnight later: block 2 keeps those moves, so there was something to swap.
    for (const w of make('2027-02-03').m.filter(w => w.week_number >= 5 && w.week_number <= 8)) for (const d of w.days) for (const e of d.exercises) if (PREGNANCY_LATE_EXCLUDED.has(e.name)) binds++
  }
  check('no week of the plan holds a move the edit roads would refuse her (3 to 8 rows a week before)', held.length === 0, held.slice(0, 6))
  check('...and the block that reaches 28 weeks holds none of the late-pregnancy list, whoever is asked', listed.length === 0, listed.slice(0, 6))
  check('...while two weeks earlier that block still holds some (the check binds)', binds > 0, binds)
}

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) { console.error('test:pregnancy-rules FAILED'); process.exit(1) }
console.log('While pregnant: no jumping, nothing lying flat, every slot filled, and the app says so.')
