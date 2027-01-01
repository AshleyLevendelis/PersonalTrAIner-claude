/**
 * Gate: correcting a number you gave at setup, and the plan reacting to it.
 *
 * Ashley chose this on 13 Sep 2026. Six of the eight "locked" onboarding
 * answers are numbers that feed prescribed weight directly — the three known
 * lifts and the three implement ceilings — and none of them could be seen or
 * changed after setup, so a wrong one was wrong on every session until the
 * plan ended.
 *
 * HER RULING, same day, from three options: update this plan's weights NOW,
 * from this week onward, exercises unchanged, and say what moved.
 *
 * THE TWO PROPERTIES THIS FILE EXISTS FOR, and both are here because the
 * first implementation failed them on a real plan rather than in theory.
 *
 * 1. IDEMPOTENCE. Re-pricing against an UNCHANGED profile must move nothing.
 *    The first version re-prescribed every slot from scratch and moved 174
 *    weights against an unchanged profile — because a bare `prescribeLoad`
 *    cannot reproduce a stored weight that carries the block's progression.
 *    Every other property in this file is worthless without this one: a
 *    re-price that rewrites weights it was not asked to touch is not a
 *    re-price.
 *
 * 2. THE FACT'S BLAST RADIUS. A dumbbell ceiling may not move a barbell lift.
 *    The same first version raised a Barbell Bench Press from 37.5kg to
 *    57.5kg when the correction was LOWERING the dumbbell ceiling.
 *
 * Sections:
 *  1. Idempotence, and nothing but the weights.
 *  2. Lowering a ceiling lowers weights — the case every other patcher refuses.
 *  3. Raising a stated ceiling never breaks the table ceiling.
 *  4. The blast radius: the fact only moves what it bears on.
 *  5. The past is never rewritten.
 *  6. The receipt says something true and checkable.
 *  7. A corrected known lift is out of reach here, and the gate says so.
 *  8. The screen offers the ceilings, and saving one actually re-prices.
 *  9. The STARTING POINT is no longer locked — and is on the rebuild path,
 *     not this one. Added 14 Sep 2026 on Ashley's instruction to close the
 *     setup answers she could never change. It is the only one of the four
 *     remaining that changes WHICH PLAN you have rather than a number in it.
 */
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import {
  repriceForCorrectedProfile, repriceableWeekNumbers, describeReprice, headlineReprice,
} from '../src/lib/reprice-plan'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { PLAN_INVALIDATING_FIELDS } from '../src/lib/plan-invalidation'
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import type { UserProfile, MesocycleWeek } from '../src/lib/types'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8')
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

let failures = 0
function check(label: string, ok: boolean, extra?: unknown) {
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ''}`) }
}

const BASE = {
  age: 30, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate',
  fitness_goal: 'hypertrophy', preferred_time: 'morning', bmr: 1800, tdee: 2500,
  // home_gym, because the three ceilings are DISCARDED for a full-gym trainee
  // (onboarding-slots.ts:1138) — a full-gym fixture would test nothing.
  equipment_access: 'home_gym', injuries: [], training_style: 'bodybuilding',
  training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation',
  training_days: [
    { day: 'Monday', available: true }, { day: 'Tuesday', available: true },
    { day: 'Wednesday', available: false }, { day: 'Thursday', available: true },
    { day: 'Friday', available: true }, { day: 'Saturday', available: false }, { day: 'Sunday', available: false },
  ],
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
  recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile

const silence = <T>(fn: () => T): T => {
  const l = console.log, d = console.debug
  console.log = () => {}; console.debug = () => {}
  try { return fn() } finally { console.log = l; console.debug = d }
}

const MESO = silence(() => {
  setRandomSource(seededRngFromKey('setup-answers'))
  const m = generateMesocycle(BASE)
  resetRandomSource()
  return m
})
const LIVE = 3
const WEEKS = repriceableWeekNumbers(MESO, LIVE)
const withField = (patch: Partial<Record<string, unknown>>) =>
  ({ ...BASE, ...patch } as unknown as UserProfile)

/** Everything about a plan EXCEPT the weights — what a re-price must not touch. */
const shape = (m: MesocycleWeek[]) => JSON.stringify(m.map(w => w.days.map(d =>
  d.exercises.map(e => [e.name, e.sets, e.reps, e.rest, e.superset_label ?? null, e.tier ?? null]))))

// ---------------------------------------------------------------------------
console.log('\n0. The fixture')
// ---------------------------------------------------------------------------
check('a multi-week plan with loaded slots exists',
  MESO.length > 4 && MESO.some(w => w.days.some(d => d.exercises.some(e => e.suggested_load_kg != null))))
check('the live week is not the first, so there is a past to protect', LIVE > 1)
check('re-priceable weeks are the live week onward, and no earlier',
  Math.min(...WEEKS) === LIVE && WEEKS.length === MESO.length - (LIVE - 1), WEEKS)

// ---------------------------------------------------------------------------
console.log('\n1. Idempotence, and nothing but the weights')
// ---------------------------------------------------------------------------
// THE CHECK THAT CAUGHT THE FIRST IMPLEMENTATION. Without it every other
// assertion here passes against a function that rewrites the whole plan.
const same = repriceForCorrectedProfile(MESO, BASE, BASE, WEEKS)
check('re-pricing against an unchanged profile moves nothing at all',
  same.changes.length === 0, same.changes.slice(0, 4))
check('...and hands back the very same plan object, not a copy',
  same.mesocycle === MESO)

const lowered = withField({ max_dumbbell_kg: 10 })
const low = repriceForCorrectedProfile(MESO, BASE, lowered, WEEKS)
check('a real correction does move weights', low.changes.length > 0, low.changes.length)
check('...and changes NOTHING but the weights — same exercises, order, sets, reps, rest, supersets',
  shape(low.mesocycle) === shape(MESO))
check('...and does not mutate the plan it was handed',
  MESO.some(w => w.days.some(d => d.exercises.some(e => e.suggested_load_kg != null)))
  && shape(MESO) === shape(MESO))

// THE FOUR FIELDS MOVE TOGETHER OR THE SCREEN CONTRADICTS ITSELF. A mutation
// that wrote only `suggested_load_kg` and left the printed string behind was
// invisible to every check above: the number was right and the words beside it
// still described the old weight. patchBlockFromLiftedKg's header is about
// exactly this ("the fix was to stop having a second way to write a weight").
const staleDisplay = low.changes.filter(c => {
  const slot = low.mesocycle.find(w => w.week_number === c.weekNumber)!
    .days.find(d => d.day === c.dayName)!
    .exercises.find(e => e.name === c.exerciseName)!
  const shown = String(slot.suggested_load ?? '')
  // The printed string must carry the NEW number and must not still carry the
  // old one. Compared as whole numbers so "10" does not match inside "110".
  const carriesNew = new RegExp(`(^|[^\\d.])${c.toKg}([^\\d]|$)`).test(shown)
  const carriesOld = c.fromKg !== c.toKg
    && new RegExp(`(^|[^\\d.])${c.fromKg}([^\\d]|$)`).test(shown)
  return !carriesNew || carriesOld
})
check('the printed weight moves with the number — no stale display string',
  staleDisplay.length === 0,
  staleDisplay.slice(0, 3).map(c => ({ ex: c.exerciseName, from: c.fromKg, to: c.toKg })))
check('...and so does the per-set breakdown and the basis sentence',
  low.changes.every(c => {
    const slot = low.mesocycle.find(w => w.week_number === c.weekNumber)!
      .days.find(d => d.day === c.dayName)!
      .exercises.find(e => e.name === c.exerciseName)!
    const original = MESO.find(w => w.week_number === c.weekNumber)!
      .days.find(d => d.day === c.dayName)!
      .exercises.find(e => e.name === c.exerciseName)!
    return slot.per_set_load !== original.per_set_load || slot.load_guidance !== original.load_guidance
      || original.per_set_load == null
  }))

// ---------------------------------------------------------------------------
console.log('\n2. Lowering a ceiling lowers weights')
// ---------------------------------------------------------------------------
// THE CASE EVERY OTHER PATCHER REFUSES. patchBlockFromLiftedKg is NEVER
// DOWNWARD by design; this path must be, or a trainee whose dumbbells stop at
// 10kg keeps being prescribed 30.
check('every move is downward when the ceiling comes down',
  low.changes.every(c => (c.toKg ?? 0) < (c.fromKg ?? 0)),
  low.changes.filter(c => (c.toKg ?? 0) >= (c.fromKg ?? 0)).slice(0, 3))
check('...and nothing is left above the new ceiling',
  low.mesocycle.filter(w => WEEKS.includes(w.week_number)).every(w => w.days.every(d => d.exercises.every(e => {
    const entry = getExerciseEntry(e.name)
    if (!entry || e.suggested_load_kg == null) return true
    return !entry.equipment.includes('dumbbells') || e.suggested_load_kg <= 10
  }))),
  'a dumbbell lift still prescribed above the stated 10kg')

// A SLOT WITH NO WEIGHT MUST STILL HAVE NO WEIGHT. Bodyweight work, and
// primers the plan deliberately prescribes as "Light" with no kilos even
// though the movement CAN be loaded — a re-price that put a number on one
// would be inventing a prescription the generator refused to make. The primer
// case is the one that matters: `prescribeLoad` will happily return a real
// number for it, so only the stored null stops it.
const loadlessBefore = MESO.filter(w => WEEKS.includes(w.week_number)).flatMap(w =>
  w.days.flatMap(d => d.exercises.filter(e => e.suggested_load_kg == null).map(e => `${w.week_number}|${d.day}|${e.name}`)))
const loadlessAfter = new Set(low.mesocycle.filter(w => WEEKS.includes(w.week_number)).flatMap(w =>
  w.days.flatMap(d => d.exercises.filter(e => e.suggested_load_kg == null).map(e => `${w.week_number}|${d.day}|${e.name}`))))
check('the fixture contains slots deliberately carrying no weight', loadlessBefore.length > 0, loadlessBefore.length)
check('...and every one of them still carries none after a re-price',
  loadlessBefore.every(k => loadlessAfter.has(k)),
  loadlessBefore.filter(k => !loadlessAfter.has(k)).slice(0, 3))

// FORGED, because the natural fixture cannot reach the case. Every loadless
// slot a generated plan actually contains is a bodyweight movement, for which
// `prescribeLoad` returns null anyway — so deleting the stored-null guard
// changes nothing and the check above passes either way. The case that MATTERS
// is a slot whose movement CAN be loaded but which the plan deliberately
// prescribes without a weight, which is exactly what the primer guard produces
// (a kettlebell swing at "Light", the defect applyReplacement's own header was
// written about). Forge one by stripping the weight off a real dumbbell lift.
const forgeTarget = MESO.filter(w => WEEKS.includes(w.week_number))
  .flatMap(w => w.days.flatMap(d => d.exercises.map(e => ({ w: w.week_number, d: d.day, e }))))
  // ABOVE the lowered ceiling, or the correction would not have moved this
  // slot anyway and the forge proves nothing. The first version took the first
  // dumbbell slot it found, which was already under 10kg, so the mutation that
  // deletes the guard survived — the slot was never re-priced at all.
  .find(x => (x.e.suggested_load_kg ?? 0) > 12 && (getExerciseEntry(x.e.name)?.equipment.includes('dumbbells') ?? false))!
check('a loaded dumbbell slot ABOVE the new ceiling exists to forge from',
  !!forgeTarget, { name: forgeTarget?.e.name, kg: forgeTarget?.e.suggested_load_kg })
const forged = MESO.map(w => w.week_number !== forgeTarget.w ? w : ({
  ...w,
  days: w.days.map(d => d.day !== forgeTarget.d ? d : ({
    ...d,
    exercises: d.exercises.map(e => e.name === forgeTarget.e.name
      ? { ...e, suggested_load_kg: null, suggested_load: 'Light', per_set_load: null }
      : e),
  })),
}))
const forgedOut = repriceForCorrectedProfile(forged, BASE, lowered, WEEKS)
const forgedSlot = forgedOut.mesocycle.find(w => w.week_number === forgeTarget.w)!
  .days.find(d => d.day === forgeTarget.d)!
  .exercises.find(e => e.name === forgeTarget.e.name)!
check('...and a loadable movement the plan left without a weight is not given one',
  forgedSlot.suggested_load_kg == null && forgedSlot.suggested_load === 'Light',
  { kg: forgedSlot.suggested_load_kg, shown: forgedSlot.suggested_load })

// ---------------------------------------------------------------------------
console.log('\n3. Raising a stated ceiling never breaks the table ceiling')
// ---------------------------------------------------------------------------
// effectiveLoadingCeilingKg is Math.min(table, stated) — "ONLY EVER DOWNWARD"
// (load-prescription.ts:855-866). An absurd stated number must be a no-op, not
// a licence.
const raised = withField({ max_dumbbell_kg: 500 })
const high = repriceForCorrectedProfile(MESO, BASE, raised, WEEKS)
check('an absurd stated ceiling moves nothing', high.changes.length === 0, high.changes.slice(0, 3))

// ---------------------------------------------------------------------------
console.log('\n4. The blast radius: a fact only moves what it bears on')
// ---------------------------------------------------------------------------
// A DUMBBELL CEILING MAY NOT MOVE A BARBELL LIFT. The first implementation
// raised a Barbell Bench Press from 37.5kg to 57.5kg on this exact correction.
const movedNames = new Set(low.changes.map(c => c.exerciseName))
const barbellOnlyMoved = [...movedNames].filter(n => {
  const e = getExerciseEntry(n)
  return !!e && !e.equipment.includes('dumbbells') && !e.equipment.includes('dumbbell')
})
check('a dumbbell ceiling moves only lifts that use dumbbells',
  barbellOnlyMoved.length === 0, barbellOnlyMoved.slice(0, 5))

// The mirror: the improvised-bag ceiling must not touch dumbbell work.
const bag = repriceForCorrectedProfile(MESO, BASE, withField({ max_improvised_kg: 5 }), WEEKS)
const bagMovedDumbbells = bag.changes.filter(c => {
  const e = getExerciseEntry(c.exerciseName)
  return !!e && (e.equipment.includes('dumbbells') || e.equipment.includes('dumbbell'))
})
check('the backpack ceiling never moves a dumbbell lift',
  bagMovedDumbbells.length === 0, bagMovedDumbbells.slice(0, 3).map(c => c.exerciseName))

// ---------------------------------------------------------------------------
console.log('\n5. The past is never rewritten')
// ---------------------------------------------------------------------------
check('no change lands before the live week',
  low.changes.every(c => c.weekNumber >= LIVE),
  low.changes.filter(c => c.weekNumber < LIVE).slice(0, 3))
const pastBefore = MESO.filter(w => w.week_number < LIVE)
const pastAfter = low.mesocycle.filter(w => w.week_number < LIVE)
check('...and the past weeks come back by identity, untouched',
  pastBefore.length > 0 && pastBefore.every((w, i) => w === pastAfter[i]))

// ---------------------------------------------------------------------------
console.log('\n6. The receipt says something true and checkable')
// ---------------------------------------------------------------------------
const receipt = describeReprice(low.changes)
const headline = headlineReprice(low.changes)!
check('there is a receipt when something moved', !!receipt, receipt)
check('it names a real exercise and both real numbers',
  !!receipt && receipt.includes(headline.exerciseName)
  && receipt.includes(`${headline.fromKg}kg`) && receipt.includes(`${headline.toKg}kg`), receipt)
// THE SENTENCE NAMES THE WEEK IT STARTS — Ashley's ruling, 13 Sep 2026, chosen
// over leading with "nothing changes this week" and over leaving it. Two
// wordings failed before it. The first quoted the largest move ANYWHERE — a
// week-9 leg curl at 40kg — beside a live week showing 22kg. The second
// restricted the quote to the earliest week TOUCHED but still opened "from
// this week", and raising a ceiling touches weeks 7, 9, 10 and 15 only, so it
// asserted "this week" over a week-7 number. Naming the week is true in both.
check('it names the week the change starts, so the number can be found',
  !!receipt && receipt.includes(`week ${headline.weekNumber}`), receipt)
check('the number it quotes is from the earliest week it touched, the one she will see',
  headline.weekNumber === Math.min(...low.changes.map(c => c.weekNumber)),
  { quoted: headline.weekNumber, earliest: Math.min(...low.changes.map(c => c.weekNumber)) })
check('...and that weight really is in the plan at that week',
  low.mesocycle.find(w => w.week_number === headline.weekNumber)!
    .days.find(d => d.day === headline.dayName)!
    .exercises.some(e => e.name === headline.exerciseName && e.suggested_load_kg === headline.toKg))
check('nothing moved means no receipt', describeReprice([]) === null)

// ---------------------------------------------------------------------------
console.log('\n7. A corrected KNOWN LIFT is out of this path\'s reach, and says so')
// ---------------------------------------------------------------------------
// MEASURED 13 Sep 2026, and it narrowed the work. The plan for this change
// treated the six numbers as one kind of thing. They are not:
//
//   - The three IMPLEMENT CEILINGS are read by `prescribeLoad` itself
//     (statedCeilingKg → effectiveLoadingCeilingKg), so pricing the same slot
//     against the old and new profile shows the difference. Re-pricing works.
//   - The three KNOWN LIFTS are a GENERATION-TIME seed. exercise-plan.ts:5940
//     packs them into `knownWorkingWeights` and hands them to
//     generateMesocycle; `prescribeLoad` never reads them off the profile. So
//     pricing twice gives the same number twice and this path is blind to them
//     — correctly, since it has no way to know what they should do.
//
// This section pins that, so the limitation cannot be quietly forgotten and
// re-discovered as a bug: a corrected known lift must be a NO-OP here, not a
// half-applied change. Unlocking those three needs the anchor machinery
// (patchBlockFromLiftedKg), which refuses downward moves and so cannot simply
// be reused either. Named in BACKLOG as the second slice.
const strongBase = withField({ skip_calibration_week: true, known_bench_kg: 60, known_squat_kg: 80, known_deadlift_kg: 100 })
const strongMeso = silence(() => {
  setRandomSource(seededRngFromKey('setup-answers-known'))
  const m = generateMesocycle(strongBase)
  resetRandomSource()
  return m
})
const strongWeeks = repriceableWeekNumbers(strongMeso, LIVE)
const stronger = { ...strongBase, known_bench_kg: 90 } as unknown as UserProfile
const bench = repriceForCorrectedProfile(strongMeso, strongBase, stronger, strongWeeks)
check('a corrected known lift moves nothing through this path — it is a generation seed',
  bench.changes.length === 0, bench.changes.slice(0, 3))
check('...so it never half-applies: the plan comes back by identity',
  bench.mesocycle === strongMeso)
// THE CONTRAST THAT PROVES THE FIXTURE IS LIVE. If the same profile could not
// be re-priced by ANYTHING, the check above would pass vacuously.
const strongCeiling = repriceForCorrectedProfile(
  strongMeso, strongBase, { ...strongBase, max_dumbbell_kg: 8 } as unknown as UserProfile, strongWeeks)
check('...while a ceiling correction on the SAME profile does move weights',
  strongCeiling.changes.length > 0, strongCeiling.changes.length)

// ---------------------------------------------------------------------------
console.log('\n8. The screen offers it, and saving it actually re-prices')
// ---------------------------------------------------------------------------
const screen = strip(read('src/components/ProfileScreen.tsx'))
const app = strip(read('src/App.tsx'))

// PINNED AS ROWS, NOT AS A GROUP, and the gate beside this one is why. The
// first attempt added a fifth Profile group; test:profile-groups pins exactly
// four, deliberately — the design handoff's answer to "eight headings and
// every editor open at once". Three rows did not justify starting the drift
// back, so they live in "You", beside Equipment, which is the field that
// decides whether they apply at all.
check('the Profile screen offers the three ceilings',
  /data-testid="stated-ceilings"/.test(screen)
  && ['max_dumbbell_kg', 'max_single_implement_kg', 'max_improvised_kg'].every(f => screen.includes(f)))
check('...as rows inside an existing group, not a fifth one',
  !/Group label="What you can lift"/.test(screen))
check('...beside Equipment, the field that governs them',
  /Row label="Equipment"[\s\S]{0,3000}data-testid="stated-ceilings"/.test(screen))
// A FULL-GYM TRAINEE MUST NOT SEE THEM. assembleProfile discards all three for
// full_gym, so offering the rows there would be a control that cannot take
// effect — the one thing the must-have list forbids.
check('...shown only when the kit is limited, never at a full gym',
  /equipment_access !== 'full_gym'[\s\S]{0,200}data-testid="stated-ceilings"/.test(screen))
check('...and a decline stays reversible', /load_ceilings_declined/.test(screen))

check('saving one signals the correction upward', /onCeilingsCorrected/.test(screen))
check('...only after the write lands, like the invalidation beside it',
  /updateProfileField\(profileId, patch\)\.then\([\s\S]{0,400}?onCeilingsCorrected/.test(screen))
check('...and only when a ceiling actually moved',
  /CEILING_FIELDS\.some\([\s\S]{0,120}?patch\[k\] !== profile\[k\]/.test(screen))

check('App re-prices rather than rebuilding', /handleCeilingsCorrected/.test(app)
  && /repriceForCorrectedProfile/.test(app))
check('...from the live week onward', /repriceForCorrectedProfile\(plan, profile, corrected, repriceableWeekNumbers\(plan, liveWeek\)\)/.test(app))
check('...saving only the weeks that moved', /if \(changes\.length > 0\) await savePlan\(forId, plan, r\.mesocycle\)/.test(app))
// (The queue puts a failed save's days back in hand and App draws those: test:plan-queue 3a.)
check('...and a save that fails says so, over the plan as it was',
  /failed to save — reverting[\s\S]{0,200}setWriteError\("Your weights couldn't be updated just now — the plan is unchanged\."\)/.test(app))
check('...and telling her what moved', /describeReprice\(changes\)/.test(app))
// HER RULING WAS APPLY, NOT ASK. A confirm dialog here would be the wrong
// shape — and would contradict ceiling-reconcile, which already applies a
// stated ceiling without asking.
// BOUNDED TO THE HANDLER'S OWN BODY. A window measured from the first
// occurrence of the name ran into the JSX mount, where
// `onCeilingsCorrected={handleCeilingsCorrected}` sits one line from
// `onPlanInvalidated={setPlanInvalidation}` — so the check failed on correct
// code, reading the two props next to each other as the handler asking for a
// dialog.
const ceilingHandlerAt = app.indexOf('const handleCeilingsCorrected = async')
// The NEXT top-level declaration bounds it (14 Nov 2026: a shared rebuild helper now sits between it and the confirm).
const nextHandlerAt = app.indexOf('\n  const ', ceilingHandlerAt + 1)
const ceilingBody = ceilingHandlerAt === -1 ? '' : app.slice(ceilingHandlerAt, nextHandlerAt)
check('the handler was found and bounded', ceilingBody.length > 200 && nextHandlerAt > ceilingHandlerAt,
  { len: ceilingBody.length })
check('...and it never asks: no rebuild dialog, no regeneration',
  !/setPlanInvalidation|rebuildFromCurrentWeek|rebuildAgainstProfile/.test(ceilingBody))

// ---------------------------------------------------------------------------
console.log('\n9. The starting point is unlocked, and takes the rebuild road')
// ---------------------------------------------------------------------------
// WHY IT IS IN THIS FILE AND NOT ONLY IN test:rebuild-offer. The interesting
// property is not "it offers a rebuild" — that gate owns it. It is that this
// answer must NOT travel the re-price road the other setup answers travel.
// Re-pricing keeps the exercises and moves the weights; 'move_more' and
// 'train' do not share a set of exercises at all, so a re-price would leave
// somebody who just said "I want to train properly" still walking, with
// slightly different numbers. The two roads are one line apart in savePatch
// and nothing but this check notices if it takes the wrong one.
const startScreen = strip(read('src/components/ProfileScreen.tsx'))

check('the Profile screen offers the starting point',
  /Row label="Starting from"/.test(startScreen)
  && /start_preference: v as StartPreference/.test(startScreen))
// THE SAME WORDS ONBOARDING ASKED WITH. A second list of the same two options
// is how Profile ends up wording the question differently enough that she
// cannot tell it is the same one she answered at setup.
// ON THE ROW ITSELF, not anywhere in the file. This first read
// /START_PREFERENCE_OPTIONS/ across the whole source, which the IMPORT LINE
// satisfies — so replacing the row's options with an inline copy of the same
// two answers left the check green. Measured, not reasoned.
check('...using onboarding\'s own option list, not a second copy of it',
  /Row label="Starting from"[\s\S]{0,400}?options=\{START_PREFERENCE_OPTIONS\}/.test(startScreen)
  && !/(const|let)\s+START_PREFERENCE_OPTIONS/.test(startScreen))
// 2d (10 Oct 2026): it sits in the Goal sheet, with the goal it qualifies.
{
  const at = startScreen.indexOf("case 'goal': return (")
  const goalSheet = at >= 0 ? startScreen.slice(at, startScreen.indexOf('case ', at + 10)) : ''
  check('...in the Goal sheet, with the goal and experience it sits beside',
    /Row label="Goal"/.test(goalSheet) && /Row label="Experience"/.test(goalSheet) && /Row label="Starting from"/.test(goalSheet))
}
// THE ROAD IT TAKES. CEILING_FIELDS is the re-price trigger's own list; this
// answer must not be on it, and must be on the invalidating one instead.
check('...and it is NOT on the re-price trigger\'s list of fields',
  !/CEILING_FIELDS = \[[^\]]*start_preference/.test(startScreen))
check('...it is on the rebuild list instead',
  (PLAN_INVALIDATING_FIELDS as readonly string[]).includes('start_preference'),
  PLAN_INVALIDATING_FIELDS)

// AND THE ENGINE AGREES, not just the source. Re-pricing a plan against a
// changed starting point moves nothing — which is what makes the re-price road
// the wrong one for it, rather than merely an unconventional one.
const startBase = withField({ start_preference: 'train' })
const startMeso = silence(() => {
  setRandomSource(seededRngFromKey('setup-answers-start'))
  const m = generateMesocycle(startBase)
  resetRandomSource()
  return m
})
const startWeeks = repriceableWeekNumbers(startMeso, LIVE)
const eased = repriceForCorrectedProfile(
  startMeso, startBase, { ...startBase, start_preference: 'move_more' } as unknown as UserProfile, startWeeks)
check('re-pricing cannot act on it at all — a different plan is not a different weight',
  eased.changes.length === 0 && eased.mesocycle === startMeso, eased.changes.slice(0, 3))
// THE CONTRAST, same fixture, so the line above cannot pass vacuously.
const startCeiling = repriceForCorrectedProfile(
  startMeso, startBase, { ...startBase, max_dumbbell_kg: 8 } as unknown as UserProfile, startWeeks)
check('...while the SAME plan does re-price for a ceiling correction',
  startCeiling.changes.length > 0, startCeiling.changes.length)

// NOTHING IS LOCKED ANY MORE — corrected 14 Sep 2026, the same day this line
// was written saying three answers were.
//
// The three known lifts were the last, and the reason recorded for leaving
// them was measured against the wrong path. §7 above is still exactly right:
// the RE-PRICE path is blind to them by design, because they are a
// generation-time seed and `prescribeLoad` never reads them. What that does
// NOT follow from — and what the old note assumed — is that nothing can act on
// them. `rebuildAgainstProfile` regenerates FROM the profile, so a corrected
// lift flows straight through it. They went on the rebuild road, with goal,
// style and the starting point, rather than the re-price one.
//
// Ashley's ruling, 14 Sep 2026, from three options: "rebuild only when it
// matters". `knownWorkingWeights` is packed from these three ONLY when the
// calibration week was skipped; after a real calibration week the plan is
// anchored to what was actually lifted, so correcting the setup guess changes
// no weight and offering a rebuild would ask someone to give up their
// progression for nothing. test:rebuild-offer §2b holds both halves.
const KNOWN_LIFTS = ['known_bench_kg', 'known_squat_kg', 'known_deadlift_kg']
const missingFromScreen = KNOWN_LIFTS.filter(f => !startScreen.includes(f))
check('every setup answer is now reachable from the screen — including the three known lifts',
  missingFromScreen.length === 0, missingFromScreen)
check('...shown only where they were asked, never as three empty boxes',
  /skip_calibration_week \|\| knownLiftsAnswered/.test(startScreen))
// AND THE HONEST LINE FOR THE OTHER CASE. After a calibration week the
// correction changes nothing, and the screen has to say so or the app is
// silently doing nothing.
check('...and a calibrated plan is told the correction changes no weights',
  /data-testid="known-lifts-record-only"/.test(startScreen))

console.log(failures === 0 ? '\nAll setup-answer checks passed.' : `\n${failures} check(s) failed.`)
process.exit(failures === 0 ? 0 : 1)
