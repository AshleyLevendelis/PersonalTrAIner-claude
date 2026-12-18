/**
 * A replacement is prescribed as ITSELF — its own rep bracket, and a weight
 * worked out for those reps on its own implement.
 *
 * Test log M32, 9 Oct 2026. Banning a band kickback put Overhead Tricep
 * Extension in its place at "3x16-19, ~22kg" for someone whose heaviest
 * dumbbell is 24kg. Reproduced exactly, and it was two defects:
 *
 *   1. THE REP RANGE CAME FROM THE OUTGOING SLOT. A slot's `reps` is not "the
 *      block's range" — it is that range after the outgoing lift's own levers
 *      have worked on it (a weightless lift walks a rep a week; a frozen
 *      weight buys reps). So a bodyweight step-up took over a walking lunge's
 *      11-13 beside 10-12 neighbours, and the weight of every replacement was
 *      priced for a range that was not its own.
 *   2. THE WEIGHT WAS A PUSHDOWN'S. One fraction priced every triceps
 *      isolation; a single dumbbell held overhead in two hands was costed as a
 *      cable pushdown, and only the person's own stated limit kept it on the
 *      rack.
 *
 * WHAT THIS HOLDS
 *   [1] the rule is generation's own: for slots generation itself wrote, the
 *       helper returns what generation printed.
 *   [2] the tester's row, by name.
 *   [3] every replacement path — swap, ban, injury adaptation, session
 *       rebuild — leaves each replaced slot with its own range AND a weight
 *       priced for exactly that range.
 *   [4] the single-dumbbell triceps estimate sits below the cable one.
 *   [5] what is deliberately unchanged: sets and rest stay the slot's; a hold
 *       swapped for a hold keeps this week's figures; an ADD still copies its
 *       peer; an unreadable phase is said out loud, not guessed at.
 */
import { generateExercisePlan, generateMesocycle, repRangeForIncomingExercise, setRandomSource, resetRandomSource, resistanceCanRise } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { readFileSync } from 'fs'
import { join } from 'path'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { prescribeLoad, isExternallyLoaded, categorize, loadingMode, getEquipmentFloorKg, DELOAD_LOAD_FRACTION, smallestStepKg, smallLoadStepShare } from '../src/lib/load-prescription'
import { EXERCISE_DATABASE } from '../src/lib/exercise-db'
import { applyReplacement, banExerciseFromMesocycle, swapExerciseInMesocycle, replacementProgramming, buildReplacementSlot, getReplacementCandidates, calibrates, swapStepsLoad } from '../src/lib/mesocycle-edit'
import { substituteForInjury } from '../src/lib/plan-adaptations'
import { rebuildDayAroundMainLift } from '../src/lib/session-rebuild'
import type { Exercise, MesocycleWeek, UserProfile } from '../src/lib/types'
import { untrainedPlanContext } from '../src/lib/plan-adaptations'
// These gates address whole plan weeks on a plan nobody has trained on: every
// row of the named weeks, and no day protected. (A live plan addresses days by
// date and loads the real guard — see test:adaptations-respect-trained.)
const GATE_CONTEXT = untrainedPlanContext({ planCreatedAt: new Date(2026, 0, 5).toISOString(), today: '2026-01-05', moves: [] })
const rowsOfWeeks = (m: { week_number: number; days: { day: string }[] }[], weeks: number[]) =>
  m.filter(w => weeks.includes(w.week_number)).flatMap(w => w.days.map(d => ({ weekNumber: w.week_number, dayName: d.day })))

let failures = 0
let ran = 0
function check(label: string, ok: boolean, extra?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — got ${JSON.stringify(extra)}` : ''}`) }
}

const base = {
  age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate',
  preferred_time: 'evening', bmr: 1800, tdee: 2600, workout_split_preference: 'ai_recommendation',
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
  recovery_capacity: 'moderate', conditioning_preference: 'tolerate', created_at: '2026-10-05T00:00:00.000Z',
}
const days = (names: string[]) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  .map(day => ({ day, available: names.includes(day) }))
const SAM_DAYS = days(['Monday', 'Tuesday', 'Thursday', 'Saturday'])
/** The tester: minimalist, bodybuilding, 30-45 min, intermediate, shoulder flag, fat loss, 24kg dumbbells. */
const sam = (over: Record<string, unknown> = {}) => ({
  ...base, fitness_goal: 'fat_loss', equipment_access: 'minimalist', injuries: ['shoulders'], training_style: 'bodybuilding',
  training_experience: 'intermediate', session_duration_preference: '30-45', max_dumbbell_kg: 24, training_days: SAM_DAYS, ...over,
}) as unknown as UserProfile
function build(p: UserProfile, seed: string, exclusions: string[] = []): MesocycleWeek[] {
  setRandomSource(seededRngFromKey(seed))
  try { return generateMesocycle(p, generateExercisePlan(p, exclusions).plan) } finally { resetRandomSource() }
}
const silenced = <T>(fn: () => T): T => { const w = console.warn; console.warn = () => {}; try { return fn() } finally { console.warn = w } }
const lever = (name: string) => {
  const e = getExerciseEntry(name)!
  // THREE KINDS, NOT TWO (26 Nov 2026): a cable crunch has no price category, so this called it "bodyweight" and then
  // held it to its weightless neighbours' rep range. The engine caps the reps of anything whose resistance can be
  // raised (a stack, a band), priced or not, so a cable crunch at 10-15 beside planks at 18-23 is the rule working.
  // It surfaced when a session rebuild first picked one; nothing about the rebuild had changed.
  return e.mechanics_tier === 'primer' ? 'primer' : (isExternallyLoaded(e) && categorize(e) != null) ? 'loaded' : resistanceCanRise(e) ? 'raisable' : 'bodyweight'
}

async function main() {
  // -------------------------------------------------------------------------
  console.log('\n[1] The rule is generation\'s own arithmetic')
  // -------------------------------------------------------------------------
  // For every rep-counted slot generation wrote, ask the helper what THAT
  // exercise should get in THAT week and compare with what was printed. The
  // frozen-weight rep bump is the one lever deliberately left out (it is
  // earned by a named lift across a block, and a lift that arrived today has
  // earned nothing), so slots carrying one are set aside and counted.
  const tally: Record<string, { n: number; same: number; bad: string[] }> = {}
  const note = (k: string, same: boolean, why: string) => {
    const t = tally[k] ??= { n: 0, same: 0, bad: [] }
    t.n++; if (same) t.same++; else if (t.bad.length < 4) t.bad.push(why)
  }
  let bumped = 0
  const loadedMismatchNotARamp: string[] = []
  const deloadOff: string[] = []
  let deloadFour = 0
  const fourKinds: Record<string, number> = {}
  const fourOther: string[] = []
  let plans = 0
  for (const equipment_access of ['bodyweight', 'minimalist', 'home_gym', 'full_gym'])
    for (const fitness_goal of ['hypertrophy', 'fat_loss', 'conditioning'])
      for (const training_experience of ['beginner', 'intermediate'])
        for (const training_style of ['bodybuilding', 'hybrid']) {
          const p = { ...base, fitness_goal, equipment_access, injuries: [], training_style, training_experience,
            session_duration_preference: '45-60', training_days: SAM_DAYS } as unknown as UserProfile
          const meso = silenced(() => build(p, `replacement-prescription:${equipment_access}:${fitness_goal}:${training_experience}:${training_style}`))
          plans++
          for (const w of meso) for (const d of w.days) for (const e of d.exercises) {
            const entry = getExerciseEntry(e.name)
            if (!entry || (entry.prescription_type ?? 'reps') !== 'reps') continue
            if (e.rep_bump === 'bought' || e.rep_bump === 'capped' || e.rep_bump === 'matched') { bumped++; continue }
            const mine = silenced(() => repRangeForIncomingExercise(entry, p, w, e.intensity))
            const where = `${e.name} wk${w.week_number} printed ${e.reps}, helper ${mine} [${equipment_access}/${fitness_goal}/${training_experience}/${training_style}]`
            const key = `${w.is_deload ? 'deload' : 'loading'}/${lever(e.name)}`
            note(key, mine === e.reps, where)
            const low = (r: string | null) => Number(/^(\d+)/.exec(r ?? '')?.[1] ?? NaN)
            if (mine !== e.reps && key === 'loading/loaded') {
              // The one understood difference: generation asks "is a notch too
              // big a jump" of the block's BASELINE weight, and has none for a
              // lift it rotated in this week; the helper asks it of the lift's
              // own starting estimate. So the helper may walk the reps
              // (week-in-block minus one) where generation held them.
              if (low(mine) - low(e.reps) !== (w.week_in_block ?? 1) - 1) loadedMismatchNotARamp.push(where)
            }
            // Two reps is the cut the helper cannot see. FOUR happens for an
            // understood reason: generation's weight for a lift nobody has
            // logged is still climbing toward its estimate (the calibration
            // week, then one small step a week), so a light curl or an empty
            // bar there is "already at the lightest thing that exists" and its
            // deload cuts reps instead of weight. A lift that has just been
            // swapped in is priced at its estimate, is NOT at that floor, and
            // so takes 30% off the weight and eases the reps up — a different
            // deload, and a self-consistent one. Never more than four.
            const gap = Math.abs(low(mine) - low(e.reps))
            if (mine !== e.reps && w.is_deload && gap > 4) deloadOff.push(where)
            if (mine !== e.reps && w.is_deload && gap > 2) {
              deloadFour++
              // RE-MEASURED 18 DEC 2026 (the lead's review of weekly progression job 1): the four-rep kind is only a lift
              // whose weight cannot drop a real step (weightless, at the implement's floor, or a small load whose smallest
              // step is over its small-load line of the loading weight the deload backs off).
              const kg = e.suggested_load_kg
              const loading = kg != null ? kg / 0.7 : null
              const why = kg == null || !isExternallyLoaded(entry) ? 'weightless'
                : kg <= getEquipmentFloorKg(entry) ? 'floor'
                : loading != null && smallestStepKg(entry) / loading > smallLoadStepShare(entry) ? 'small'
                : 'other'
              fourKinds[why] = (fourKinds[why] ?? 0) + 1
              if (why === 'other') fourOther.push(`${where} ${kg} kg`)
            }
          }
        }
  const pct = (k: string) => tally[k] ? tally[k].same / tally[k].n : NaN
  console.log(`     ${plans} plans; ` + Object.entries(tally).map(([k, t]) => `${k} ${t.same}/${t.n}`).join(', ') + `; ${bumped} bumped slots set aside`)
  check('there was enough of each kind to mean something', plans === 48 && (tally['loading/bodyweight']?.n ?? 0) > 2000 && (tally['loading/loaded']?.n ?? 0) > 2000 && (tally['loading/primer']?.n ?? 0) > 1000, Object.fromEntries(Object.entries(tally).map(([k, t]) => [k, t.n])))
  check('a weightless lift in a loading week: EXACTLY what generation printed, every time', pct('loading/bodyweight') === 1, tally['loading/bodyweight']?.bad)
  check('a warm-up move in a loading week: exactly what generation printed', pct('loading/primer') === 1, tally['loading/primer']?.bad)
  check('a loaded lift in a loading week: what generation printed at least 95% of the time', pct('loading/loaded') >= 0.95, { pct: pct('loading/loaded'), eg: tally['loading/loaded']?.bad })
  check('...and every difference is the one understood kind (reps walked where a notch is too big a jump)', loadedMismatchNotARamp.length === 0, loadedMismatchNotARamp.slice(0, 4))
  // 93% UNTIL 18 NOV 2026, measured 92.8% after the rep ceiling lowered the high ranges (docs/plans/coach-read-of-plans.md).
  // The misses are the same understood kind as below, a little more often: at fewer reps the helper's fresh estimate
  // is heavier, so it is less often "already at the lightest thing that exists" where generation's still-climbing
  // weight is, and it eases the reps up two where generation held them. Both read 20 or under.
  // 85% FROM 17 DEC 2026, measured 85.1% (it was 92% / 92.8%): the weekly-progression change holds a small load's weight
  // inside a block while its reps climb (one step over 8% of the weight, SMALL_LOAD_STEP_SHARE), so more of generation's
  // light lifts sit at the lightest dumbbell in week 3 and their deload cuts reps, where the helper, pricing from the
  // lift's own estimate, eases them up. The same understood kind, bounded below at four reps; more often, not new.
  check('a loaded lift on a deload: at least 85% (measured 85.1%)', pct('deload/loaded') >= 0.85, { pct: pct('deload/loaded'), eg: tally['deload/loaded']?.bad })
  check('a weightless lift on a deload: at least 88% (the two-rep cut it cannot see)', pct('deload/bodyweight') >= 0.88, { pct: pct('deload/bodyweight'), eg: tally['deload/bodyweight']?.bad })
  check('...and never more than four reps away on any deload', deloadOff.length === 0, deloadOff.slice(0, 4))
  console.log(`     the four-rep deload rows by kind: ${JSON.stringify(fourKinds)}`)
  check('...and every four-rep row is a lift whose weight cannot drop a real step (weightless, at the floor, or a small load)', deloadFour > 0 && fourOther.length === 0, { fourKinds, other: fourOther.slice(0, 4) })
  check(`...with the four-rep kind staying rare (${deloadFour} of ${(tally['deload/loaded']?.n ?? 0) + (tally['deload/bodyweight']?.n ?? 0)} deload slots, under 4%: 3.3% measured 17 Dec 2026, was under 3%, the same small-load reason as above)`, deloadFour / ((tally['deload/loaded']?.n ?? 0) + (tally['deload/bodyweight']?.n ?? 0)) < 0.04, deloadFour)

  // -------------------------------------------------------------------------
  console.log('\n[2] The tester\'s row: banning the band kickback')
  // -------------------------------------------------------------------------
  // His plan was built WITH the shoulder flag and the ban was made after he
  // had cleared it, which is why Overhead Tricep Extension was on offer.
  // HIS PLAN WAS WRITTEN BEFORE THE DUMBBELL PACK (3 Nov 2026), which added a Dumbbell Tricep Kickback that now
  // wins his triceps slot over the band one (loaded beats band). Excluding it reproduces the plan he had, so this
  // section keeps measuring the ban he made.
  const PRE_PACK = ['Dumbbell Tricep Kickback']
  const samPlan = silenced(() => build(sam(), 'sam:2', PRE_PACK))
  const cleared = sam({ injuries: [] })
  const wk2Before = samPlan.find(w => w.week_number === 2)!.days.find(d => d.day === 'Monday')!.exercises.find(e => e.name === 'Band Tricep Kickback')
  // 16-19 UNTIL 18 NOV 2026: a band is resistance that can be raised, so its range is lowered like a weight's and ends
  // its block at 20 or under (exercise-plan.ts resistanceCanRise). Still walked up one from week 1.
  check('the plan has the band kickback on Monday, walked up to 13-16', wk2Before?.reps === '13-16', wk2Before?.reps)
  const banned = await silencedAsync(() => banExerciseFromMesocycle({ mesocycle: samPlan, profile: cleared, bannedName: 'Band Tricep Kickback', exclusions: ['Band Tricep Kickback', ...PRE_PACK] }))
  const ote = getExerciseEntry('Overhead Tricep Extension')!
  const rows = banned.flatMap(w => w.days.flatMap(d => d.exercises.filter(e => e.name === 'Overhead Tricep Extension').map(e => ({ w, e }))))
  check('Overhead Tricep Extension came in for it', rows.length >= 2, rows.length)
  const heavy = rows.filter(r => (r.e.suggested_load_kg ?? 0) > 16).map(r => `wk${r.w.week_number} ${r.e.reps} ${r.e.suggested_load}`)
  check('never above 16kg for this 82kg intermediate (it was ~22kg, two kilos under his heaviest dumbbell)', heavy.length === 0, heavy)
  const wk2 = rows.find(r => r.w.week_number === 2)
  // RE-ANCHORED 2 Nov 2026 (docs/plans/swap-load-anchor.md): this read "about 14kg", the full estimate at 16-19, which
  // is roughly twice what his plan carries on its own unverified lifts (they descend from the calibration price). The
  // number is now the plan's price for an unverified lift at this slot's reps, worked out here, and still under 16.
  const planPrice = wk2 ? prescribeLoad(ote, cleared, { targetRpeLabel: wk2.e.intensity, isFirstBlock: false, sets: wk2.e.sets, repRangeLabel: wk2.e.reps, isCalibrationWeek: true }).starting_weight_kg : null
  check('the plan calibrates, so the next check is the rule that binds', calibrates(samPlan))
  // THE CONTRAST: the same plan with no calibration week (as a plan built from known working weights is) keeps the
  // full estimate, because such a plan never discounted its own unverified lifts either.
  const noCal = samPlan.map(w => ({ ...w, isCalibrationWeek: false }))
  const bannedNoCal = await silencedAsync(() => banExerciseFromMesocycle({ mesocycle: noCal, profile: cleared, bannedName: 'Band Tricep Kickback', exclusions: ['Band Tricep Kickback', ...PRE_PACK] }))
  const wk2NoCal = bannedNoCal.find(w => w.week_number === 2)?.days.flatMap(d => d.exercises).find(e => e.name === 'Overhead Tricep Extension')
  const fullPrice = wk2NoCal ? prescribeLoad(ote, cleared, { targetRpeLabel: wk2NoCal.intensity, isFirstBlock: false, sets: wk2NoCal.sets, repRangeLabel: wk2NoCal.reps }).starting_weight_kg : null
  check('...and a plan with no calibration week prices the same lift at the full estimate, heavier',
    !!wk2NoCal && wk2NoCal.suggested_load_kg === fullPrice && (fullPrice ?? 0) > (wk2?.e.suggested_load_kg ?? Infinity),
    { noCal: wk2NoCal?.suggested_load_kg, fullPrice, withCal: wk2?.e.suggested_load_kg })
  check('week 2 reads 3 sets at the price his plan gives an unverified lift (not the full estimate)',
    wk2?.e.sets === 3 && planPrice != null && wk2?.e.suggested_load_kg === planPrice && planPrice < 14,
    wk2 && { sets: wk2.e.sets, kg: wk2.e.suggested_load_kg, reps: wk2.e.reps, planPrice })
  const notOwn = rows.filter(r => r.e.reps !== repRangeForIncomingExercise(ote, cleared, r.w, r.e.intensity)).map(r => `wk${r.w.week_number} ${r.e.reps}`)
  check('every week\'s rep range is the extension\'s own for that week', notOwn.length === 0, notOwn)

  // -------------------------------------------------------------------------
  console.log('\n[3] Every replacement path: own range, and a weight priced for THAT range')
  // -------------------------------------------------------------------------
  let deloadsSeen = 0
  const heavyDeloads: string[] = []
  let calibrationSeen = 0
  const heavyCalibration: string[] = []
  const inspect = (label: string, before: MesocycleWeek[], after: MesocycleWeek[], p: UserProfile, minSlots: number) => {
    const wrongReps: string[] = []
    const wrongPrice: string[] = []
    const offPeers: string[] = []
    let seen = 0
    // A WHOLE-BLOCK SWAP progresses week to week (10 Nov 2026, test:block-swap-reach): after its first loading week an
    // untested lift steps from the week before or holds it while its reps climb (swapStepsLoad), and its deload is 70%
    // of the last loading week. The other paths still price every week on its own. Keyed by day and lift.
    const ramps = label.startsWith('swap ')
    const prevLoading = new Map<string, number>()
    // A ban's replacement, by lift: the lowest weight it showed last loading week (as the ban road reads it).
    let banPrev = new Map<string, number>()
    let banPrevNext = new Map<string, number>()
    for (const w of [...after].sort((a, b) => a.week_number - b.week_number)) {
      if (banPrevNext.size > 0) { banPrev = new Map([...banPrev, ...banPrevNext]); banPrevNext = new Map() }
      const was = before.find(x => x.week_number === w.week_number)!
      // What generation gave an untouched lift of each lever class and tier
      // this week — the independent yardstick, read off the plan, not off the
      // helper under test.
      const peers = new Map<string, Set<string>>()
      for (const d of was.days) for (const e of d.exercises) {
        const en = getExerciseEntry(e.name)
        if (!en || (en.prescription_type ?? 'reps') !== 'reps' || e.rep_bump || e.load_hold === 'unaffordable_step') continue
        const k = `${e.tier}|${lever(e.name)}`
        peers.set(k, (peers.get(k) ?? new Set()).add(e.reps))
      }
      for (const d of w.days) {
        const wasDay = was.days.find(x => x.day === d.day)!
        const wasNames = new Set(wasDay.exercises.map(e => e.name))
        for (const e of d.exercises) {
          if (wasNames.has(e.name)) continue
          const entry = getExerciseEntry(e.name)!
          seen++
          if ((entry.prescription_type ?? 'reps') === 'reps') {
            const own = repRangeForIncomingExercise(entry, p, w, e.intensity)
            if (e.reps !== own) wrongReps.push(`${label} wk${w.week_number} ${d.day} ${e.name}: ${e.reps}, own ${own}`)
            const peer = peers.get(`${e.tier}|${lever(e.name)}`)
            // Loading weeks only: on a deload generation splits these lifts by a
            // different question (is there a weight to take OFF), so one tier's
            // weightless lifts do not all share a range there.
            if (!w.is_deload && lever(e.name) === 'bodyweight' && peer && peer.size === 1 && !peer.has(e.reps)) offPeers.push(`${label} wk${w.week_number} ${d.day} ${e.name}: ${e.reps}, its untouched neighbours ${[...peer]}`)
          }
          if (e.tier === 'tier_1_primary' || entry.mechanics_tier === 'primer') continue
          // RE-ANCHORED 2 Nov 2026 (docs/plans/swap-load-anchor.md): an unverified swapped-in lift in a plan that
          // calibrates is priced like that plan's own unverified lifts, at the calibration price in every loading week,
          // not only the first. A plan that skipped calibration keeps the estimate.
          const prev = ramps ? prevLoading.get(`${d.day}|${e.name}`) : undefined
          const opts = { targetRpeLabel: e.intensity, isFirstBlock: false, sets: e.sets, repRangeLabel: e.reps }
          const full = prev != null && !w.is_deload && !w.isCalibrationWeek
            ? (swapStepsLoad(entry, p, w, e.intensity)
              ? prescribeLoad(entry, p, { ...opts, unverifiedPreviousLoadingWeekKg: prev })
              : prescribeLoad(entry, p, { ...opts, forceStartingWeightKg: prev }))
            : prescribeLoad(entry, p, { ...opts, isCalibrationWeek: w.isCalibrationWeek === true || calibrates(after) })
          // A deload week is 70% of the last loading week where the swap wrote one, else of that price, floored at the
          // lightest thing that exists — generation's rule for a slot with no week-3 number.
          const priced = w.is_deload && full.starting_weight_kg != null
            ? prescribeLoad(entry, p, { ...opts, forceStartingWeightKg: (prev ?? full.starting_weight_kg) * DELOAD_LOAD_FRACTION })
            : full
          if (ramps && !w.is_deload && typeof e.suggested_load_kg === 'number' && e.suggested_load_kg > 0) prevLoading.set(`${d.day}|${e.name}`, e.suggested_load_kg)
          if (label.startsWith('ban ') && !w.is_deload && !w.isCalibrationWeek && typeof e.suggested_load_kg === 'number' && e.suggested_load_kg > 0) banPrevNext.set(e.name, Math.min(banPrevNext.get(e.name) ?? Infinity, e.suggested_load_kg))
          // A BAN'S REPLACEMENT CLIMBS LIKE GENERATION'S OWN LIFTS (18 Dec 2026, the lead's review of weekly progression job
          // 1): it steps from its own last loading week (one capped step, 2.5 / 5 kg on a main lift, else the smallest real
          // step), past the estimate up to the backstop (10-20% over a fresh estimate, literals), holds, or carries a block
          // through its max; a deload is 70% of the week before. Judged by that property, not by the flat price.
          const banRow = label.startsWith('ban ')
          const lastKg = banPrev.get(e.name)
          if (banRow && !w.isCalibrationWeek && typeof e.suggested_load_kg === 'number' && lastKg != null) {
            const kg = e.suggested_load_kg
            const est = prescribeLoad(entry, p, opts).starting_weight_kg ?? 0
            const backstop = est * (1 + (({ beginner: 0.20, novice: 0.15, intermediate: 0.10, advanced: 0.10 } as Record<string, number>)[String(p.training_experience)] ?? 0))
            const lower = ['hip_hinge', 'knee_dominant', 'single_leg'].includes(entry.movement_pattern)
            const step = entry.mechanics_tier === 'tier1_compound' && loadingMode(entry) !== 'dumbbell' ? Math.max(smallestStepKg(entry), lower ? 5 : 2.5) : smallestStepKg(entry)
            const ok = w.is_deload
              ? kg <= lastKg * DELOAD_LOAD_FRACTION + smallestStepKg(entry) || kg <= getEquipmentFloorKg(entry)
              : (kg <= Math.max(lastKg + step, priced.starting_weight_kg ?? 0) + 1e-9 && kg <= Math.max(backstop + smallestStepKg(entry), lastKg, priced.starting_weight_kg ?? 0))
            if (!ok) wrongPrice.push(`${label} wk${w.week_number} ${d.day} ${e.name} ${e.reps}: shows ${kg}, after ${lastKg} (step ${step}, backstop ${backstop.toFixed(1)})`)
          } else if (priced.starting_weight_kg !== (e.suggested_load_kg ?? null)) wrongPrice.push(`${label} wk${w.week_number} ${d.day} ${e.name} ${e.reps}: shows ${e.suggested_load_kg}, priced for its reps ${priced.starting_weight_kg}`)
          if (w.isCalibrationWeek && e.suggested_load_kg != null) {
            // Read off the plan again: the same lift, same place, the week after.
            const next = after.find(x => x.week_number === w.week_number + 1)?.days.find(x => x.day === d.day)?.exercises.find(x => x.name === e.name)
            if (next?.suggested_load_kg != null) {
              calibrationSeen++
              if (!(e.suggested_load_kg <= next.suggested_load_kg || e.suggested_load_kg <= getEquipmentFloorKg(entry))) heavyCalibration.push(`${label} ${e.name}: calibration week ${e.suggested_load_kg}kg, the week after ${next.suggested_load_kg}kg`)
            }
          }
          if (w.is_deload && e.suggested_load_kg != null) {
            deloadsSeen++
            // Read off the PLAN, not re-derived: the same lift in the week
            // before, in the same place.
            const prev = after.find(x => x.week_number === w.week_number - 1)?.days.find(x => x.day === d.day)?.exercises.find(x => x.name === e.name)
            const floor = getEquipmentFloorKg(entry)
            if (prev?.suggested_load_kg != null && !(e.suggested_load_kg < prev.suggested_load_kg || e.suggested_load_kg <= floor)) {
              heavyDeloads.push(`${label} ${e.name}: wk${w.week_number - 1} ${prev.suggested_load_kg}kg, deload ${e.suggested_load_kg}kg`)
            }
          }
        }
      }
    }
    check(`${label}: there were replaced slots to inspect (${seen})`, seen >= minSlots, seen)
    check(`${label}: every replaced rep-counted slot has its own range`, wrongReps.length === 0, wrongReps.slice(0, 4))
    check(`${label}: a weightless replacement matches its untouched weightless neighbours`, offPeers.length === 0, offPeers.slice(0, 4))
    check(`${label}: every weight was priced for the reps on the slot`, wrongPrice.length === 0, wrongPrice.slice(0, 4))
  }

  // (a) injury adaptation — the tester's knee card.
  const kneeProfile = sam()
  const knee = await silencedAsync(() => substituteForInjury({ mesocycle: samPlan, profile: kneeProfile, injuryCode: 'knees', targetDays: rowsOfWeeks(samPlan, [1, 2]), exclusions: [], context: GATE_CONTEXT }))
  // RE-ANCHORED 4 Dec 2026: the floor is a "there is something to inspect" guard, set off what the generated plan held.
  // "Shrugs" becoming the bar moved the seeded plan, and its Saturday now holds a kettlebell deadlift (a hinge the knee
  // ease-off rightly leaves) where it held a reverse lunge: 6 replaced slots, all of them knee work on the leg day.
  inspect('knee adaptation', samPlan, knee.mesocycle, kneeProfile, 6)
  const stepUp = knee.mesocycle.find(w => w.week_number === 2)!.days.find(d => d.day === 'Thursday')!.exercises.find(e => e.name === 'Low Box Step-Up')
  check('the step-up that replaced a walking lunge reads 10-12, not the lunge\'s bought 11-13', stepUp?.reps === '10-12', stepUp?.reps)

  // (b) a ban, on a full-gym plan so loaded lifts replace loaded lifts.
  const gymProfile = { ...base, fitness_goal: 'hypertrophy', equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding',
    training_experience: 'intermediate', session_duration_preference: '45-60', training_days: SAM_DAYS } as unknown as UserProfile
  const gymPlan = silenced(() => build(gymProfile, 'replacement-prescription:gym'))
  const counts = new Map<string, number>()
  for (const w of gymPlan) for (const d of w.days) for (const e of d.exercises) if (e.tier === 'tier_3_isolation' || e.tier === 'tier_2_secondary') counts.set(e.name, (counts.get(e.name) ?? 0) + 1)
  const mostUsed = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]
  const gymBanned = await silencedAsync(() => banExerciseFromMesocycle({ mesocycle: gymPlan, profile: gymProfile, bannedName: mostUsed, exclusions: [mostUsed] }))
  inspect(`ban of ${mostUsed}`, gymPlan, gymBanned, gymProfile, 4)

  // (c) a manual swap for the rest of the block: a LOADED accessory swapped
  // for a weightless one, and the reverse — the two directions the old code
  // got wrong.
  const wk1 = gymPlan.find(w => w.week_number === 1)!
  let swapped = 0
  for (const d of wk1.days) for (let i = 0; i < d.exercises.length && swapped < 2; i++) {
    const slot = d.exercises[i]
    if (slot.tier !== 'tier_2_secondary' && slot.tier !== 'tier_3_isolation') continue
    const wantLoaded = swapped === 1
    if ((lever(slot.name) === 'loaded') === wantLoaded) continue
    const pick = getReplacementCandidates(slot.name, { ...gymProfile, equipment_access: 'full_gym' } as UserProfile, [])
      .find(c => (c.exercise.prescription_type ?? 'reps') === 'reps' && (lever(c.exercise.name) === 'loaded') === wantLoaded && !d.exercises.some(e => e.name === c.exercise.name))
    if (!pick) continue
    const after = await silencedAsync(() => swapExerciseInMesocycle({ mesocycle: gymPlan, profile: gymProfile, currentWeekNumber: 1, dayName: d.day, exIndex: i, newExercise: pick.exercise, scope: 'permanent' }))
    inspect(`swap ${slot.name} -> ${pick.exercise.name} (${wantLoaded ? 'weightless to loaded' : 'loaded to weightless'})`, gymPlan, after, gymProfile, 2)
    swapped++
  }
  check('both swap directions were exercised', swapped === 2, swapped)

  // (d) session rebuild.
  const rebuildDay = wk1.days.find(d => d.exercises.length >= 4)!
  const rebuilt = await silencedAsync(() => rebuildDayAroundMainLift({ mesocycle: gymPlan, profile: gymProfile, weekNumber: 1, dayName: rebuildDay.day, exclusions: [] }))
  check('the rebuild changed something', rebuilt.changed === true, rebuilt.replaced?.length)
  inspect('session rebuild', gymPlan, rebuilt.mesocycle, gymProfile, 2)

  // A DELOAD STAYS A DELOAD, for a lift that was swapped in. Found while
  // building this gate: a swap "for the rest of the block" wrote the recovery
  // week at the full working weight.
  check(`replaced, weighted slots on a deload week were seen (${deloadsSeen})`, deloadsSeen >= 3, deloadsSeen)
  check('...and each is lighter than the same lift the week before (or already at the lightest thing that exists)', heavyDeloads.length === 0, heavyDeloads.slice(0, 4))

  // AND THE CALIBRATION WEEK STAYS LIGHT. Every unverified weight generation
  // prints in week 1 starts deliberately under its estimate; a lift swapped in
  // that week is just as unverified and used to be written at the full figure.
  // RE-ANCHORED 20 Oct 2026 (live test, 19 Oct; Ashley's "Work for that day instead"): one of the three was the
  // knee ease-off's Heavy Kettlebell Swing on Sam's Saturday. A leg move on a non-leg day is now replaced by the day's
  // own work, a plank here (his shoulder is flagged, so no press or raise fits), which carries no weight. Measured
  // before and after on this fixture: 3 -> 2, both remaining from the ban and the swap paths, one each. The property
  // (a calibration-week replacement starts under the week after) is unchanged; the floor still needs both paths.
  check(`replaced, weighted slots in the calibration week were seen (${calibrationSeen})`, calibrationSeen >= 2, calibrationSeen)
  // RE-ANCHORED 2 Nov 2026: the week after now carries the calibration price too (the unverified-ramp rule, which
  // generation also follows), so "lighter than" became "never heavier than". What it exists to stop is the swapped
  // lift being written at the full estimate in the calibration week, which this still fails on.
  check('...and none starts heavier than the same lift the week after', heavyCalibration.length === 0, heavyCalibration.slice(0, 4))

  // -------------------------------------------------------------------------
  console.log('\n[4] One dumbbell held overhead is not priced as a cable pushdown')
  // -------------------------------------------------------------------------
  const pushdown = getExerciseEntry('Tricep Pushdowns')!
  const single = EXERCISE_DATABASE.filter(e => !e.retired && categorize(e) === 'isolation_tricep' && loadingMode(e) === 'single_implement')
  check('the catalogue has such a lift, and it is the overhead extension', single.length >= 1 && single.some(e => e.name === 'Overhead Tricep Extension'), single.map(e => e.name))
  const ratios: string[] = []
  for (const training_experience of ['beginner', 'novice', 'intermediate', 'advanced'])
    for (const weight_kg of [60, 82, 105]) {
      const p = { ...base, weight_kg, training_experience, fitness_goal: 'hypertrophy', equipment_access: 'full_gym', injuries: [], training_style: 'hybrid', training_days: SAM_DAYS } as unknown as UserProfile
      const opts = { targetRpeLabel: 'RPE 7-8', sets: 3, repRangeLabel: '10-12' }
      const a = prescribeLoad(ote, p, opts).starting_weight_kg!
      const b = prescribeLoad(pushdown, p, opts).starting_weight_kg!
      // Loose on purpose: both numbers are rounded to a real notch (2kg and
      // 2.5kg), so the 0.65 shows as anything from about a half to four fifths.
      if (!(a < b && a / b >= 0.45 && a / b <= 0.82)) ratios.push(`${training_experience}/${weight_kg}kg: ${a} vs ${b}`)
    }
  check('at every size and experience it is lighter than the pushdown, by roughly a third', ratios.length === 0, ratios)
  const noCeiling = prescribeLoad(ote, sam({ injuries: [], max_dumbbell_kg: undefined }), { targetRpeLabel: 'RPE 7-8', sets: 3, repRangeLabel: '8-12' }).starting_weight_kg
  check('...and it is right without his stated limit to lean on (8-12 reads under 20kg, was ~26)', noCeiling != null && noCeiling < 20, noCeiling)
  // The factor is about ONE implement in ONE category. Its neighbours — the
  // same category on a cable or a bar, and a one-dumbbell lift in another
  // category — must not have moved; pinned by their own figures.
  const im = sam({ injuries: [], max_dumbbell_kg: undefined, equipment_access: 'full_gym' })
  const at = (n: string) => prescribeLoad(getExerciseEntry(n)!, im, { targetRpeLabel: 'RPE 7-8', sets: 3, repRangeLabel: '8-12' }).starting_weight_kg
  check('the cable pushdown and the EZ-bar skull crusher are where they were (25kg)', at('Tricep Pushdowns') === 25 && at('Skull Crushers') === 25, { pushdown: at('Tricep Pushdowns'), skull: at('Skull Crushers') })
  check('a one-implement lift in another category is where it was (Goblet Squats, 32kg)', at('Goblet Squats') === 32, at('Goblet Squats'))
  // ...and the one-dumbbell ISOLATION lift in another category, which is the
  // neighbour a careless widening would actually reach. Held by its relation
  // to its own category's machine rather than by a kilo figure. UNTIL 18 NOV 2026 that relation was "the same as the
  // machine" (a 48kg dumbbell between the feet), reported then as a defect and not changed. It now carries its own
  // price_fraction, a third of the machine's (docs/plans/coach-read-of-plans.md), so the property is: exactly its own
  // third, within a notch. The triceps factor on top of that would take it to about a fifth.
  const at15 = (n: string) => prescribeLoad(getExerciseEntry(n)!, im, { targetRpeLabel: 'RPE 7-8', sets: 3, repRangeLabel: '15-18' }).starting_weight_kg!
  const curlShare = getExerciseEntry('Dumbbell Leg Curl')!.price_fraction ?? 1
  check('the factor has not spread to Dumbbell Leg Curl (its own third of the leg-curl machine, within a notch)', curlShare === 0.33 && Math.abs(at15('Dumbbell Leg Curl') - at15('Lying Leg Curl') * curlShare) <= 2, { dumbbell: at15('Dumbbell Leg Curl'), machine: at15('Lying Leg Curl') })

  // -------------------------------------------------------------------------
  console.log('\n[5] What is deliberately unchanged')
  // -------------------------------------------------------------------------
  const wkAA = samPlan.find(w => w.week_number === 2)!
  const repSlot: Exercise = { name: 'Band Tricep Kickback', sets: 3, reps: '16-19', rest: '45s', substitution: '', prescription_type: 'reps', intensity: 'RPE 6-7', tier: 'tier_3_isolation' }
  const prog = replacementProgramming(repSlot, ote, cleared, wkAA)
  check('sets and rest stay the slot\'s', prog.sets === 3 && prog.rest === '45s', prog)
  const holdSlot: Exercise = { name: 'Plank', sets: 3, reps: '35-50s', rest: '45s', substitution: '', prescription_type: 'time', intensity: 'RPE 6-7', tier: 'tier_3_isolation' }
  check('a hold swapped for a hold keeps THIS week\'s seconds', replacementProgramming(holdSlot, getExerciseEntry('Side Plank')!, cleared, wkAA).reps === '35-50s', replacementProgramming(holdSlot, getExerciseEntry('Side Plank')!, cleared, wkAA))
  // Week 2 of the block, so the hold is one five-second step up — what
  // generation gives a hold that week (test:hold-seconds).
  check('a rep lift swapped for a hold takes THIS week\'s hold (35-50s in week 2)', replacementProgramming(repSlot, getExerciseEntry('Plank')!, cleared, wkAA).reps === '35-50s', replacementProgramming(repSlot, getExerciseEntry('Plank')!, cleared, wkAA))
  const wkDeload = samPlan.find(w => w.is_deload)!
  const twoSets = replacementProgramming({ ...repSlot, sets: 2 }, getExerciseEntry('Plank')!, cleared, wkDeload)
  check('...the base on a deload, and never more sets than the place it took', twoSets.reps === '30-45s' && twoSets.sets === 2, twoSets)
  const fourSets = replacementProgramming({ ...repSlot, sets: 4 }, getExerciseEntry('Plank')!, cleared, wkAA)
  check('...and never more than the canonical three', fourSets.sets === 3, fourSets)
  // The tempo is the WEEK's, not whatever the outgoing lift carried.
  check('the week\'s tempo is offered in a loading week (Adaptation: 2-0-1)', prog.tempo === '2-0-1', prog.tempo)
  check('...and none on a deload', twoSets.tempo === null, twoSets.tempo)
  // RE-ANCHORED 9 Oct 2026, deliberately. This compared the step-up on
  // Thursday AND Saturday, because the tester's Saturday ("Shoulders & Abs")
  // held three leg compounds and the knee adaptation put a step-up there too.
  // That Saturday was the defect the day-purpose work fixed: it now holds one
  // light leg accessory, and no step-up lands on it. The property is
  // unchanged — the tempo is the WEEK's, not the outgoing lift's — and is held
  // on every day the step-up appears: Thursday's replaced a LOADED lunge,
  // which carries no tempo, so a tempo copied from the outgoing lift would
  // read undefined here.
  const stepUps = knee.mesocycle.find(w => w.week_number === 2)!.days
    .flatMap(d => d.exercises.filter(e => e.name === 'Low Box Step-Up').map(e => ({ day: d.day, tempo: e.tempo })))
  check('the step-up carries the week\'s tempo wherever the adaptation put it — it replaced a loaded lunge, which carries none',
    stepUps.length >= 1 && stepUps.every(x => x.tempo === '2-0-1'), stepUps)
  const spanish = knee.mesocycle.find(w => w.week_number === 2)!.days.find(d => d.day === 'Thursday')!.exercises.find(e => e.name === 'Spanish Squat')
  check('...and the Spanish Squat that came in beside it is a 35-50s hold with no tempo', spanish?.reps === '35-50s' && spanish?.tempo === undefined, spanish && { reps: spanish.reps, tempo: spanish.tempo })
  check('a hold swapped for a rep lift takes that lift\'s own range, not a fallback', replacementProgramming(holdSlot, ote, cleared, wkAA).reps === repRangeForIncomingExercise(ote, cleared, wkAA, 'RPE 6-7'), replacementProgramming(holdSlot, ote, cleared, wkAA))
  // The ADD path passes no programming on purpose: an addition has no
  // outgoing exercise and copies a peer (session-edit.ts).
  const added = applyReplacement(repSlot, ote, prescribeLoad(ote, cleared, { targetRpeLabel: 'RPE 6-7', sets: 3, repRangeLabel: '16-19' }), cleared)
  check('applyReplacement with no programming still copies the template (the ADD path)', added.reps === '16-19', added.reps)
  // An unreadable phase is LOUD and keeps the slot's range — never a silent guess.
  const warned: string[] = []
  const realWarn = console.warn
  console.warn = (...a: unknown[]) => { warned.push(a.join(' ')) }
  let fallback: ReturnType<typeof replacementProgramming>
  try { fallback = replacementProgramming(repSlot, ote, cleared, { phase_label: 'A Phase Nobody Wrote', week_in_block: 2, is_deload: false }) } finally { console.warn = realWarn }
  check('an unreadable phase keeps the slot\'s range', fallback.reps === '16-19', fallback)
  check('...and says so', warned.some(m => /no phase/.test(m) && /Overhead Tricep Extension/.test(m)), warned)
  check('the helper itself answers null for it rather than inventing a range', repRangeForIncomingExercise(ote, cleared, { phase_label: 'A Phase Nobody Wrote', week_in_block: 2, is_deload: false }) === null)
  check('...and null for a hold, whose units are fixed elsewhere', repRangeForIncomingExercise(getExerciseEntry('Plank')!, cleared, wkAA) === null)
  // buildReplacementSlot is the three steps in order; held end to end here so
  // a caller that prices with the OUTGOING reps cannot pass.
  const builtSlot = await buildReplacementSlot(repSlot, ote, cleared, wkAA, false)
  const expectKg = prescribeLoad(ote, cleared, { targetRpeLabel: 'RPE 6-7', isFirstBlock: false, sets: 3, repRangeLabel: builtSlot.reps }).starting_weight_kg
  check('buildReplacementSlot prices the weight for the reps it writes', builtSlot.suggested_load_kg === expectKg && builtSlot.reps === prog.reps, { kg: builtSlot.suggested_load_kg, expectKg, reps: builtSlot.reps })

  // -------------------------------------------------------------------------
  console.log('\n[6] A new MAIN lift: the main lift\'s reps, the plan\'s untested price (device test, 29 Nov 2026, B1)')
  // -------------------------------------------------------------------------
  // "swap my squats" put a Smith squat in the barbell squat's main slot at about 117.5 kg x 9-11, beside the plan's own
  // 80 x 6-8: its accessory bracket and the full estimate, where every other untested lift in the plan starts light.
  const mainSlot: Exercise = { name: 'Barbell Squats', sets: 3, reps: '6-8', rest: '150s', substitution: '', prescription_type: 'reps', intensity: 'RPE 7-8', tier: 'tier_1_primary' }
  const smith = getExerciseEntry('Smith Machine Squat')!
  const price = (reps: string, calibration: boolean) => prescribeLoad(smith, cleared, { targetRpeLabel: 'RPE 7-8', isFirstBlock: false, sets: 3, repRangeLabel: reps, isCalibrationWeek: calibration }).starting_weight_kg!
  const newMain = await silencedAsync(() => buildReplacementSlot(mainSlot, smith, cleared, wkAA, true, true))
  check('a compound taking the main slot does the main lift\'s reps (6-8), not its own bracket', newMain.reps === '6-8', newMain.reps)
  check('(its own bracket differs, so the check above can fail)', replacementProgramming(mainSlot, smith, cleared, wkAA).reps !== '6-8', replacementProgramming(mainSlot, smith, cleared, wkAA).reps)
  check('in a plan with a testing week it starts at the plan\'s untested price, under the full estimate',
    newMain.suggested_load_kg === price('6-8', true) && price('6-8', true) < price('6-8', false), { kg: newMain.suggested_load_kg, light: price('6-8', true), full: price('6-8', false) })
  const noCalMain = await silencedAsync(() => buildReplacementSlot(mainSlot, smith, cleared, wkAA, true, false))
  check('...and at the estimate in a plan that skipped testing, as that plan\'s own lifts are', noCalMain.suggested_load_kg === price('6-8', false), { kg: noCalMain.suggested_load_kg, full: price('6-8', false) })
  const iso = getExerciseEntry('Leg Extensions')!
  const pushUps = getExerciseEntry('Push-Ups')!
  check('a bodyweight compound in the main slot keeps its own climbing reps (no weight to carry 6-8)', replacementProgramming(mainSlot, pushUps, cleared, wkAA, true).reps === replacementProgramming(mainSlot, pushUps, cleared, wkAA).reps && replacementProgramming(mainSlot, pushUps, cleared, wkAA).reps !== '6-8', replacementProgramming(mainSlot, pushUps, cleared, wkAA, true))
  // Held reps need a climbing weight, or a whole block of the main lift neither progresses: a goal that progresses by
  // reps (conditioning) is where the lift's own bracket would have held the weight.
  const cond = { ...cleared, fitness_goal: 'conditioning' } as typeof cleared
  check('a loaded lift in the main slot climbs by weight across the block, whatever the goal', swapStepsLoad(smith, cond, wkAA, 'RPE 7-8', true) === true, swapStepsLoad(smith, cond, wkAA, 'RPE 7-8', true))
  // 17 Dec 2026 (weekly progression): a loaded compound steps by weight whatever the goal, in or out of the main slot, as
  // generation's own do; the proof that the answer can be "no" is an isolation lift under that goal.
  check('(an isolation lift under that goal does not climb by weight: the check above can fail)', swapStepsLoad(iso, cond, wkAA, 'RPE 7-8') === false, swapStepsLoad(iso, cond, wkAA, 'RPE 7-8'))
  check('...and a loaded compound outside the main slot climbs too, for that goal (as generation\'s do)', swapStepsLoad(smith, cond, wkAA, 'RPE 7-8') === true, swapStepsLoad(smith, cond, wkAA, 'RPE 7-8'))
  // END TO END: a whole-block swap of a conditioning plan's main lift for a loaded compound climbs by weight.
  const condGym = { ...base, fitness_goal: 'conditioning', equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding',
    training_experience: 'intermediate', session_duration_preference: '45-60', training_days: SAM_DAYS } as unknown as UserProfile
  const condPlan = silenced(() => build(condGym, 'cond-main:1'))
  const mainAt = (() => { for (const w of condPlan) for (const dd of w.days) { const i = dd.exercises.findIndex(e => e.tier === 'tier_1_primary' && (e.suggested_load_kg ?? 0) > 0); if (i >= 0) return { week: w.week_number, day: dd.day, i } } return null })()
  const condSwapped = mainAt ? await silencedAsync(() => swapExerciseInMesocycle({ mesocycle: condPlan, profile: condGym, currentWeekNumber: mainAt.week, dayName: mainAt.day, exIndex: mainAt.i, newExercise: smith, scope: 'permanent' })) : null
  const climb = (condSwapped && 'mesocycle' in condSwapped ? (condSwapped as { mesocycle: MesocycleWeek[] }).mesocycle : (condSwapped as unknown as MesocycleWeek[] | null) ?? [])
    .filter(w => !w.is_deload && !w.isCalibrationWeek).map(w => w.days.find(dd => dd.day === mainAt?.day)?.exercises[mainAt?.i ?? 0]).filter(e => e?.name === smith.name).map(e => e!.suggested_load_kg ?? 0)
  check('a whole-block swap into a conditioning plan\'s main slot climbs by weight, never flat all block', climb.length >= 2 && climb.some((kg, k) => k > 0 && kg > climb[k - 1]), climb)
  // A PLAN THAT SKIPPED TESTING is priced from his setup lifts; so is a lift swapped into it (the lead's B1 check).
  const knownSam = { ...cleared, skip_calibration_week: true, known_squat_kg: 60, training_experience: 'intermediate' } as typeof cleared
  const fromKnown = prescribeLoad(smith, knownSam, { targetRpeLabel: 'RPE 7-8', isFirstBlock: false, sets: 3, repRangeLabel: '6-8', knownWorkingWeights: { squat: 60 } }).starting_weight_kg!
  const fromEstimate = prescribeLoad(smith, knownSam, { targetRpeLabel: 'RPE 7-8', isFirstBlock: false, sets: 3, repRangeLabel: '6-8' }).starting_weight_kg!
  const knownSwap = await silencedAsync(() => buildReplacementSlot(mainSlot, smith, knownSam, wkAA, true, false))
  check('in a plan that skipped testing, a Smith squat swapped in is priced from his known squat, not the estimate', knownSwap.suggested_load_kg === fromKnown && fromKnown < fromEstimate, { kg: knownSwap.suggested_load_kg, fromKnown, fromEstimate })
  check('an isolation in the main slot keeps its own prescription', replacementProgramming(mainSlot, iso, cleared, wkAA, true).reps === replacementProgramming(mainSlot, iso, cleared, wkAA).reps, replacementProgramming(mainSlot, iso, cleared, wkAA, true))
}

async function silencedAsync<T>(fn: () => Promise<T>): Promise<T> {
  const w = console.warn; const l = console.log
  console.warn = () => {}; console.log = () => {}
  try { return await fn() } finally { console.warn = w; console.log = l }
}

// EVERY DOOR SAYS WHAT PLAN IT IS EDITING (2 Nov 2026, docs/plans/swap-load-anchor.md). The pricing rule lives in one
// function; each caller passes whether its plan calibrates. A caller that forgets prices its lift at the full estimate
// with nothing on screen to show it, and the weight checks above reach only the swap and ban paths. So the property is
// read off the source, comments stripped: every call to buildReplacementSlot passes six arguments. Proven on a
// five-argument call first, so it cannot go vacuous.
function callsMissingTheSixth(src: string, fn = 'buildReplacementSlot'): string[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  const out: string[] = []
  const re = new RegExp(`${fn}\\(`, 'g')
  let m: RegExpExecArray | null
  while ((m = re.exec(code))) {
    if (/function\s+$/.test(code.slice(Math.max(0, m.index - 20), m.index))) continue
    let depth = 0, i = m.index + fn.length + 1, args = 1
    for (; i < code.length; i++) {
      const c = code[i]
      if ('([{'.includes(c)) depth++
      else if (')]}'.includes(c)) { if (depth === 0) break; depth-- }
      else if (c === ',' && depth === 0) args++
    }
    if (args < 6) out.push(code.slice(m.index, Math.min(i + 1, m.index + 120)))
  }
  return out
}
function checkEveryCallerPassesTheCalibrationFact() {
  console.log('\n[x] Every caller of buildReplacementSlot says whether its plan calibrates')
  check('the detector finds a five-argument call', callsMissingTheSixth('buildReplacementSlot(a, b, c, d, isMainLiftSlot(e))').length === 1)
  const files = ['src/lib/mesocycle-edit.ts', 'src/lib/plan-adaptations.ts', 'src/lib/session-kind.ts', 'src/lib/session-rebuild.ts']
  const calls = files.flatMap(f => (readFileSync(join(import.meta.dirname, '..', f), 'utf8').match(/buildReplacementSlot\(/g) ?? []).map(() => f))
  check(`the callers were found (${calls.length})`, calls.length >= 7, calls.length)
  const missing = files.flatMap(f => callsMissingTheSixth(readFileSync(join(import.meta.dirname, '..', f), 'utf8')).map(c => `${f}: ${c}`))
  check('...and every one passes the sixth', missing.length === 0, missing)
  // carryHerChoices replays her own swaps onto a rebuilt week through the same function, and takes the fact as its
  // sixth argument the same way.
  const pa = readFileSync(join(import.meta.dirname, '..', 'src/lib/plan-adaptations.ts'), 'utf8')
  check('...and the rebuild\'s replay of her swaps passes it too', (pa.match(/carryHerChoices\(/g) ?? []).length >= 2 && callsMissingTheSixth(pa, 'carryHerChoices').length === 0, callsMissingTheSixth(pa, 'carryHerChoices'))
}

main().then(() => {
  checkEveryCallerPassesTheCalibrationFact()
  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} check(s) FAILED.`); process.exit(1) }
  console.log('All replacement-prescription checks passed.')
}).catch(err => { console.error(err); process.exit(1) })
