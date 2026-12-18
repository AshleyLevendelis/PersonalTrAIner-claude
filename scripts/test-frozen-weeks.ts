// ---------------------------------------------------------------------------
// Gate for a week not being a carbon copy of the week before.
//
// The unverified ramp (load-prescription.ts:1264) is a CEILING APPROACH: each
// loading week steps up from the last, capped by that week's fresh standards
// estimate. That cap is right — for someone the app has never seen lift,
// prescribing past the estimate would be inventing strength data. But once the
// ramp converges on the ceiling, Math.min pins it there, and these are
// load-progression lifts, so reps are held flat BECAUSE load was supposed to
// be the lever. Nothing moves. Ashley's ruling: buy a rep with the week.
//
// This shipped on the SIXTH attempt. Five earlier ones each improved the
// headline number and broke something else; docs/PLAN-the-weeks-that-repeat-
// themselves.md records them. Every rule below is one of those failures,
// turned into an assertion so it cannot come back.
//
//   OBSERVE FIRST, THEN PIN. The probe runs with BASE reps and no pin, so it
//   asks honestly whether the weight would have moved on its own. Pinning
//   first made the freeze self-perpetuating — this week set equal to last, so
//   still "stuck", so pinned again, and the weight could never escape.
//   A REP BOUGHT MUST NOT COST WEIGHT. Reps feed prescribeLoad as
//   repRangeLabel, so more reps means a lower estimate. More reps at less
//   weight is a deload wearing progress's clothes, and the frozen-week counter
//   falls either way — so it has to be asserted, not measured.
//   ONE DECISION PER LIFT PER WEEK. A lift holding two slots incremented the
//   streak twice and showed "4-6" on Monday and "5-7" on Thursday at the same
//   weight.
//   IT ACCUMULATES, THEN STOPS. 7-9, then 8-10 — and no further, because
//   shiftReps has a floor and no ceiling and a rep range carries its block's
//   intent.
// ---------------------------------------------------------------------------

import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { getExerciseEntry, EXERCISE_DATABASE } from '../src/lib/exercise-db'
import { categorize, isExternallyLoaded, getLoadIncrementKg, smallestStepKg, smallLoadStepShare, prescribeLoad } from '../src/lib/load-prescription'
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { DEFAULT_CARRY_DISTANCE_M } from '../src/lib/session-duration'
import { seededRngFromKey } from '../src/lib/seeded-random'
import type { UserProfile, MesocycleWeek, Exercise } from '../src/lib/types'
import { atPrescribedCeiling, ceilingLabel, ceilingNoteForCoach, shownCeilingLabel } from '../src/lib/progression-ceiling'

// Read from source rather than restated, so raising either constant in
// exercise-plan.ts fails this gate instead of silently widening the cap.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PLAN_SRC = readFileSync(join(ROOT, 'src/lib/exercise-plan.ts'), 'utf8')
const STEP_M = Number(/const FROZEN_CARRY_DISTANCE_STEP_M = (\d+)/.exec(PLAN_SRC)?.[1] ?? NaN)
const MAX_STEPS = Number(/const MAX_FROZEN_CARRY_DISTANCE_STEPS = (\d+)/.exec(PLAN_SRC)?.[1] ?? NaN)

let failures = 0
const check = (name: string, ok: boolean, detail = '') => {
  if (ok) console.log(`  ✓ ${name}`)
  else {
    failures++
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

function buildProfile(o: Partial<UserProfile>): UserProfile {
  return {
    age: 30, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate',
    fitness_goal: 'hypertrophy', preferred_time: 'morning', bmr: 1800, tdee: 2500,
    equipment_access: 'full_gym', injuries: [], training_style: 'hybrid',
    training_experience: 'intermediate', session_duration_preference: '45-60',
    workout_split_preference: 'upper_lower',
    training_days: [
      { day: 'Monday', available: true }, { day: 'Tuesday', available: true },
      { day: 'Wednesday', available: true }, { day: 'Thursday', available: true },
      { day: 'Friday', available: false }, { day: 'Saturday', available: false },
      { day: 'Sunday', available: false },
    ],
    weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [],
    exercise_exclusions: [] as unknown as never, macro_calculation_mode: 'STANDARD_STATIC',
    coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
    ...o,
  } as UserProfile
}

function meso(profile: UserProfile, seed: string): MesocycleWeek[] {
  setRandomSource(seededRngFromKey(seed))
  const d = console.debug, w = console.warn
  console.debug = () => {}; console.warn = () => {}
  try { return generateMesocycle(profile, generateExercisePlan(profile).plan) } finally { console.debug = d; console.warn = w; resetRandomSource() }
}

const EQUIP = ['full_gym', 'home_gym', 'minimalist', 'bodyweight'] as const
const SPLITS = ['upper_lower', 'push_pull_legs', 'full_body'] as const
const EXP = ['novice', 'intermediate', 'advanced'] as const

const repLow = (reps: string): number | null => {
  const m = reps.match(/^(\d+)/)
  return m ? Number(m[1]) : null
}

function* transitions(plan: MesocycleWeek[]) {
  for (let i = 0; i < plan.length - 1; i++) {
    const a = plan[i], b = plan[i + 1]
    if (a.is_deload || b.is_deload) continue
    for (const dayA of a.days) {
      const dayB = b.days.find(d => d.day === dayA.day)
      if (!dayB) continue
      for (let j = 0; j < dayA.exercises.length; j++) {
        const exA = dayA.exercises[j], exB = dayB.exercises[j]
        if (!exB || exB.name !== exA.name) continue
        yield { exA, exB, weekA: a.week_number, weekB: b.week_number, day: dayA.day }
      }
    }
  }
}

function* everyCombo() {
  for (const equipment_access of EQUIP) {
    for (const workout_split_preference of SPLITS) {
      for (const training_experience of EXP) {
        yield {
          profile: buildProfile({ equipment_access, workout_split_preference, training_experience }),
          seed: `frozen:${equipment_access}:${workout_split_preference}:${training_experience}`,
          label: `${equipment_access}/${workout_split_preference}/${training_experience}`,
        }
      }
    }
  }
}

// THE CARRY SWEEP ADDS SIX-DAY UPPER/LOWER WEEKS (11 Dec 2026). An upper/lower week of four days now has ONE carry day
// (its second lower day leads with the hinge, "Hinge & Legs", the QA walker's fix), so the four-day sweep measured
// 144 carry transitions where it had 216 and no carry ever reached the distance cap: every carry check below had lost
// the case that binds it. A six-day week keeps two carry days. The frozen-rate figures stay on everyCombo alone.
// AND ON A FUNCTIONAL GOAL (11 Dec 2026, the same day): a hypertrophy week no longer carries at all (its squat day trades
// the carry for a chest press or a row) and everyCombo's profiles are hypertrophy, so the carry checks read 0 carries. The
// carry sweep asks the goal that keeps them, every split at four days and upper/lower at six.
function* carryCombos() {
  for (const c of everyCombo()) yield { ...c, extra: false }
  const six = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day, i) => ({ day, available: i < 6 }))
  for (const equipment_access of EQUIP) {
    for (const training_experience of EXP) {
      for (const workout_split_preference of SPLITS) {
        yield {
          profile: buildProfile({ equipment_access, workout_split_preference, training_experience, fitness_goal: 'functional' }),
          seed: `frozen:${equipment_access}:${workout_split_preference}:functional:${training_experience}`,
          label: `${equipment_access}/${workout_split_preference}/functional/${training_experience}`,
          extra: true,
        }
      }
      yield {
        profile: buildProfile({ equipment_access, workout_split_preference: 'upper_lower', training_experience, fitness_goal: 'functional', training_days: six }),
        seed: `frozen:${equipment_access}:upper_lower6:functional:${training_experience}`,
        label: `${equipment_access}/upper_lower6/functional/${training_experience}`,
        extra: true,
      }
    }
  }
}

// ---------------------------------------------------------------------------
console.log('\n1. A rep bought must never cost weight')
// ---------------------------------------------------------------------------
{
  const offenders: string[] = []
  let increases = 0
  for (const { profile, seed, label } of everyCombo()) {
    for (const { exA, exB, weekA, weekB, day } of transitions(meso(profile, seed))) {
      const lowA = repLow(exA.reps), lowB = repLow(exB.reps)
      if (lowA == null || lowB == null || lowB <= lowA) continue
      if (exA.suggested_load_kg == null || exB.suggested_load_kg == null) continue
      increases++
      if (exB.suggested_load_kg < exA.suggested_load_kg) {
        offenders.push(`${label} ${exA.name} ${day} wk${weekA}->${weekB}: ${exA.reps}@${exA.suggested_load_kg} -> ${exB.reps}@${exB.suggested_load_kg}`)
      }
    }
  }
  // ZERO, since 31 Aug 2026. This used to hold a HEAD baseline of 10 —
  // "Lateral Raises wk9->10: 12-17@6 -> 13-18@4" and others of that shape,
  // a reps-led lift whose weight followed its own falling standards estimate
  // down as the block's reps climbed. A gate parked at a non-zero baseline
  // only stops the defect GROWING, and this one grew to 11 before anyone
  // looked. Ashley's ruling: within a block the weight never drops. So the
  // threshold is 0 and the offenders list is the evidence, not a budget.
  check(`no rep increase is paid for with a lighter weight (${increases} increases, ${offenders.length} bad, must be 0)`,
    offenders.length === 0, offenders.slice(0, 3).join(' | '))
  check('...and rep increases actually happen, so the check has teeth', increases > 0, String(increases))

  // THE FLOOR MUST NOT REACH THE DELOAD. Dropping the weight is what a deload
  // is FOR, so the "never drops" rule is scoped to loading weeks — and the
  // check above cannot see that, because transitions() skips every deload
  // pair. Measured: mutating the floor to apply on deloads too left the whole
  // gate green, which is a rule with no test behind it.
  //
  // THE COMPARISON IS THE IMMEDIATELY PRECEDING WEEK, not the last time the
  // lift was seen. The first version of this check used last-seen and went red
  // on "Seated Cable Row wk12: 40 -> 45" — a deload in block 3 against a
  // sighting back in block 2, where the whole block was lighter. That is not a
  // deload going up; it is two different blocks. A check that fires on a
  // legitimate difference is worse than no check, because the next person
  // reads past it.
  let deloadDrops = 0
  const deloadRises: string[] = []
  for (const { profile, seed, label } of everyCombo()) {
    const plan = meso(profile, seed)
    for (let i = 1; i < plan.length; i++) {
      const wk = plan[i]
      if (!wk.is_deload) continue
      const prevWeek = new Map<string, number>()
      for (const day of plan[i - 1].days) {
        for (const e of day.exercises) {
          if (e.suggested_load_kg == null) continue
          const already = prevWeek.get(e.name)
          prevWeek.set(e.name, already == null ? e.suggested_load_kg : Math.min(already, e.suggested_load_kg))
        }
      }
      for (const day of wk.days) {
        for (const e of day.exercises) {
          if (e.suggested_load_kg == null) continue
          const prev = prevWeek.get(e.name)
          if (prev == null) continue
          if (e.suggested_load_kg < prev) deloadDrops++
          if (e.suggested_load_kg > prev) deloadRises.push(`${label} ${e.name} wk${wk.week_number}: ${prev} -> ${e.suggested_load_kg}`)
        }
      }
    }
  }
  check(`a deload still takes the weight down (${deloadDrops} drops)`, deloadDrops > 0, String(deloadDrops))

  // TWO KNOWN OFFENDERS, PINNED BY NAME rather than by a count. This check is
  // new (31 Aug 2026) and found these two on its first run — measured against
  // the engine BOTH with and without the load floor, identically, so they are
  // pre-existing and not caused by it. A deload that comes in HEAVIER than the
  // week before it is a real defect: the week is supposed to be the easy one.
  //
  // Listed rather than counted deliberately. A budget of "at most 2" would let
  // one of these be fixed while a different lift quietly broke, which is the
  // exact failure §1 above spent eleven offenders learning. A new name here
  // fails even though the total is unchanged. Logged in BACKLOG for a fix.
  // NOW EMPTY, AND THAT IS A MEASUREMENT, NOT AN EDIT TO GET GREEN.
  //
  //   two    (31 Aug 2026, first run)
  //   one    (1 Sep 2026) — 'full_gym/full_body/intermediate Seated Cable Row
  //          wk12: 40 -> 45' stopped reproducing when the machine-floor batch
  //          added 15 full_gym candidates and changed which exercises that
  //          seeded plan picks. DISPLACED, not fixed.
  //   zero   (1 Sep 2026) — 'minimalist/full_body/intermediate Dumbbell Floor
  //          Press wk16: 18 -> 20' stopped reproducing when
  //          enforceOneWeightPerPrescription landed. That one IS a fix and the
  //          mechanism explains it: the lift held two weights in week 15, the
  //          deload was built against one of them and this check compares
  //          against the other (Math.min above). One weight per week per
  //          prescription removes the disagreement the comparison was reading.
  //
  // The list stays here, empty, rather than being deleted with its checks: an
  // empty pin is the strongest form of this gate — ANY deload rise now fails
  // by name on the line above.
  const KNOWN_DELOAD_RISES: string[] = []
  const newRises = deloadRises.filter(r => !KNOWN_DELOAD_RISES.includes(r))
  const fixedRises = KNOWN_DELOAD_RISES.filter(r => !deloadRises.includes(r))
  check('...and no NEW deload comes in heavier than the week before it',
    newRises.length === 0, newRises.slice(0, 3).join(' | '))
  check('...with the known ones still exactly as recorded — remove them here when fixed',
    fixedRises.length === 0, fixedRises.join(' | '))

  // THE GRID ABOVE NEVER HELD THE DEFECT. Its ledger reached zero on 1 Sep
  // 2026 and the entry said so honestly: "displaced, not fixed — the mechanism
  // is untouched". Measured on the full 9,216-plan quality grid on 6 Sep: 30
  // deloads heavier than the week before them, ALL functional-goal, all lifts
  // the coherence pass clamps (Landmine Press, Walking Lunges, Hack Squat,
  // Bulgarian Split Squats). The mechanism: functional rotates accessories
  // EVERY week (accessoryRotationWeeks 1), so the deload week can hold a lift
  // in a slot with no week-3 anchor, and that slot fell through to a FRESH
  // estimate at full value — heavier than the same lift's ramped number the
  // week before on another day. Now an unanchored deload slot takes 70% of
  // the lift's own last displayed number (by name), or of the fresh estimate
  // when it was not seen at all. This sweep is the slice of that grid where
  // they lived: 144 plans, 46 rises before the fix, 0 after — 46 with the
  // no-anchor branch removed, 20 with the by-name reference removed. Zero,
  // listed by name — no ledger, no budget.
  const functionalRises: string[] = []
  let functionalDrops = 0, functionalPlans = 0
  const gridDays = [
    { day: 'Monday', available: true }, { day: 'Tuesday', available: true }, { day: 'Wednesday', available: false },
    { day: 'Thursday', available: true }, { day: 'Friday', available: true }, { day: 'Saturday', available: false }, { day: 'Sunday', available: false },
  ]
  for (const equipment_access of ['full_gym', 'home_gym'] as const)
    for (const session_duration_preference of ['60-90', '90+'] as const)
      for (const training_style of ['hybrid', 'functional'] as const)
        for (const training_experience of ['intermediate', 'advanced'] as const)
          for (const recovery_capacity of ['low', 'moderate', 'high'] as const)
            for (const conditioning_preference of ['love', 'tolerate', 'avoid'] as const) {
              const label = ['functional', equipment_access, session_duration_preference, training_style, training_experience, recovery_capacity, conditioning_preference].join('/')
              const profile = buildProfile({
                fitness_goal: 'functional', workout_split_preference: 'ai_recommendation', training_days: gridDays,
                equipment_access, session_duration_preference, training_style, training_experience, recovery_capacity, conditioning_preference,
              })
              const plan = meso(profile, `deload-gate|${label}`)
              functionalPlans++
              for (let i = 1; i < plan.length; i++) {
                const wk = plan[i]
                if (!wk.is_deload) continue
                const prevWeek = new Map<string, number>()
                for (const day of plan[i - 1].days) for (const e of day.exercises) {
                  if (e.suggested_load_kg == null) continue
                  const already = prevWeek.get(e.name)
                  prevWeek.set(e.name, already == null ? e.suggested_load_kg : Math.min(already, e.suggested_load_kg))
                }
                for (const day of wk.days) for (const e of day.exercises) {
                  if (e.suggested_load_kg == null) continue
                  const prev = prevWeek.get(e.name)
                  if (prev == null) continue
                  if (e.suggested_load_kg < prev) functionalDrops++
                  if (e.suggested_load_kg > prev) functionalRises.push(`${label} ${e.name} wk${wk.week_number}: ${prev} -> ${e.suggested_load_kg}`)
                }
              }
            }
  check(`on the functional-goal grid where the rises lived (${functionalPlans} plans), a deload still takes weight down (${functionalDrops} drops)`, functionalDrops > 0)
  check(`...and NO deload there comes in heavier than the week before it (${functionalRises.length}, must be 0)`,
    functionalRises.length === 0, functionalRises.slice(0, 4).join(' | '))
}

// ---------------------------------------------------------------------------
console.log('\n2. One decision per lift per week')
// ---------------------------------------------------------------------------
{
  // A lift on two days must not show two different targets at one weight. The
  // streak is keyed by lift name but was applied per slot, so the second slot
  // incremented it again: 19 such lift-weeks at HEAD became 108. The threshold
  // is the HEAD baseline, not zero — a handful pre-date this work.
  let sameWeightDifferentReps = 0
  for (const { profile, seed } of everyCombo()) {
    for (const week of meso(profile, seed)) {
      const byLift = new Map<string, { reps: Set<string>; loads: Set<number> }>()
      for (const day of week.days) {
        for (const ex of day.exercises) {
          if (ex.suggested_load_kg == null) continue
          const e = byLift.get(ex.name) ?? { reps: new Set<string>(), loads: new Set<number>() }
          e.reps.add(ex.reps); e.loads.add(ex.suggested_load_kg)
          byLift.set(ex.name, e)
        }
      }
      for (const v of byLift.values()) if (v.reps.size > 1 && v.loads.size === 1) sameWeightDifferentReps++
    }
  }
  check(`one lift at one weight shows one rep target (${sameWeightDifferentReps}, HEAD baseline 19)`,
    sameWeightDifferentReps <= 19, String(sameWeightDifferentReps))
}

// ---------------------------------------------------------------------------
console.log('\n3. The bump accumulates, and then it stops')
// ---------------------------------------------------------------------------
{
  const overshoot: string[] = []
  let runsSeen = 0
  for (const { profile, seed, label } of everyCombo()) {
    const plan = meso(profile, seed)
    const byLift = new Map<string, { reps: string; load: number; phase: string }[]>()
    for (const week of plan) {
      if (week.is_deload) continue
      for (const day of week.days) {
        for (const ex of day.exercises) {
          if (ex.suggested_load_kg == null) continue
          const arr = byLift.get(ex.name) ?? []
          arr.push({ reps: ex.reps, load: ex.suggested_load_kg, phase: week.phase_label ?? '' })
          byLift.set(ex.name, arr)
        }
      }
    }
    for (const [name, history] of byLift) {
      // A REP ceiling, so carries are not its business — repLow('45m') reads
      // 45 and cheerfully compares it against a 40m baseline as "+5 reps".
      // Correct arithmetic, wrong unit. Carry distance has its own cap,
      // asserted against the source constants in section 4.
      if (history.some(h => /^\d+\s*m$/.test(String(h.reps)))) continue
      let baseLow: number | null = null
      for (let i = 1; i < history.length; i++) {
        // A phase change rewrites the base rep range wholesale — Maximal
        // Strength's 5-7 becoming Hypertrophy's 10-12 is periodisation, not a
        // bump. Learned the honest way: an earlier version of this check
        // flagged "Walking Lunges 6-8 -> 10-12 (+5)" as a cap failure, and the
        // trace showed a block boundary whose load matched at 20kg either side.
        if (history[i].phase !== history[i - 1].phase || history[i].load !== history[i - 1].load) {
          baseLow = null
          continue
        }
        if (baseLow == null) { baseLow = repLow(history[i - 1].reps); runsSeen++ }
        const low = repLow(history[i].reps)
        // Two ceilings, because two mechanisms add reps. This one — the
        // frozen-load bump — is capped at 3. A reps-led lift ALSO climbs
        // w-1 within its block by design, up to 2 more, and that predates
        // this work. So a load-led lift (the bump alone) may gain at most 3;
        // any lift may gain at most 5. Conflating the two is what made an
        // earlier version of this check fail on Landmine Press at +4.
        const entry = getExerciseEntry(name)
        const loadLedOnly = entry?.mechanics_tier === 'tier1_compound'
        const ceiling = loadLedOnly ? 3 : 5
        if (baseLow != null && low != null && low - baseLow > ceiling) {
          overshoot.push(`${label} ${name}: ${history[i - 1].reps} -> ${history[i].reps} (+${low - baseLow}, ceiling ${ceiling})`)
        }
      }
    }
  }
  check('a stuck lift never gains more reps than its ceiling allows', overshoot.length === 0, overshoot.slice(0, 3).join(' | '))
  check('...and stuck runs actually occur, so the check has teeth', runsSeen > 0, String(runsSeen))
}

// ---------------------------------------------------------------------------
console.log('\n4. Where it deliberately does not fire')
// ---------------------------------------------------------------------------
{
  const plan = meso(buildProfile({}), 'frozen:full_gym:upper_lower:intermediate')
  // THIS ASSERTION USED TO SAY THE OPPOSITE, and the change of meaning is
  // deliberate rather than a drift. It read "carries keep their fixed
  // distance", written so the exclusion could not quietly rot into an
  // accident — at the time their lever was load only, and whether distance
  // should progress was an unasked product question. Ashley has now answered
  // it: when the weight can't move, walk further. MEASURED, carries were 100
  // of 265 frozen transitions before that and are 52 after, with 52 of the
  // residual sitting at exactly the 55m cap.
  //
  // The teeth move to the other side. Distance must move ONLY when load
  // didn't, never on a deload or calibration week, and never past the cap.
  // SWEPT, not sampled. The first version of this block ran one profile and
  // its over-fire check asserted "distance never moves in the same week the
  // load did" — it passed, and it was WRONG on both counts: swept across
  // every combo the real figure is 8 of 272, and all 8 are the deliberate
  // reset (a carry that earned a heavier weight goes back to the base
  // distance, exactly as double progression resets a rep range). A gate that
  // passes because its one profile happens not to show the behaviour is a
  // gate with a blind spot.
  const carryDistances = new Set<string>()
  const wentBackwardsUnearned: string[] = []
  const grewWhileLoadGrew: string[] = []
  const overCap: string[] = []
  let carrySeen = 0
  for (const { profile, seed } of carryCombos()) {
    const plan = meso(profile, seed)
    for (const { exA, exB, weekA, weekB } of transitions(plan)) {
      if (getExerciseEntry(exA.name)?.movement_pattern !== 'carry') continue
      // The isometric carry HOLD is time-prescribed; distance is not its unit.
      if (!/^\d+\s*m$/.test(String(exA.reps)) || !/^\d+\s*m$/.test(String(exB.reps))) continue
      const wkA = plan.find(w => w.week_number === weekA)
      const wkB = plan.find(w => w.week_number === weekB)
      // A deload resets to the base distance by design — see
      // fixedUnitPrescription. Comparing across one measures the reset, not
      // the progression.
      if (wkA?.is_deload || wkB?.is_deload) continue
      carrySeen++
      carryDistances.add(String(exA.reps))
      const dA = parseInt(String(exA.reps), 10), dB = parseInt(String(exB.reps), 10)
      const lA = exA.suggested_load_kg ?? 0, lB = exB.suggested_load_kg ?? 0
      const where = `${exA.name} wk${weekA}->${weekB}: ${dA}m@${lA} -> ${dB}m@${lB}`

      // THE PROPERTY THAT ACTUALLY MATTERS. Walking LESS far is only ever
      // acceptable as the price of a heavier carry. Shorter for the same or
      // less weight is a straight regression the trainee would see on the
      // card, and is what the naive one-profile check failed to look for.
      if (dB < dA && lB <= lA) wentBackwardsUnearned.push(where)
      // And distance must never climb in the same week the weight did — that
      // is two levers at once, which is what buying distance exists to avoid.
      if (dB > dA && lB !== lA) grewWhileLoadGrew.push(where)

      for (const m of [dA, dB]) {
        if (m > DEFAULT_CARRY_DISTANCE_M + MAX_STEPS * STEP_M) overCap.push(`${exA.name}: ${m}m`)
      }
    }
  }
  check(`carry distance actually progresses (${carryDistances.size} distinct distances across ${carrySeen} loading transitions)`,
    carryDistances.size > 1 && carrySeen > 200, `${[...carryDistances].join(', ')} over ${carrySeen}`)
  check(`distance never shortens unless the weight went up (${wentBackwardsUnearned.length} of ${carrySeen})`,
    wentBackwardsUnearned.length === 0, wentBackwardsUnearned.slice(0, 3).join(' | '))
  check(`distance never grows in the same week the weight did (${grewWhileLoadGrew.length})`,
    grewWhileLoadGrew.length === 0, grewWhileLoadGrew.slice(0, 3).join(' | '))
  check(`never past the ${DEFAULT_CARRY_DISTANCE_M + MAX_STEPS * STEP_M}m cap (${overCap.length})`,
    overCap.length === 0, [...new Set(overCap)].slice(0, 3).join(', '))

  // Deloads and calibration weeks are excluded at the source; asserted here
  // because a carry walking further on a recovery week is the exact shape of
  // "the fix fired where it shouldn't".
  const deloadCarries: string[] = []
  for (const wk of plan) {
    if (!wk.is_deload && !wk.isCalibrationWeek) continue
    for (const day of wk.days) for (const ex of day.exercises) {
      if (getExerciseEntry(ex.name)?.movement_pattern !== 'carry') continue
      if (/^\d+\s*m$/.test(String(ex.reps)) && parseInt(String(ex.reps), 10) > DEFAULT_CARRY_DISTANCE_M + MAX_STEPS * STEP_M) {
        deloadCarries.push(`w${wk.week_number} ${ex.name} ${ex.reps}`)
      }
    }
  }
  check(`a deload or calibration week never walks past the cap either (${deloadCarries.length})`,
    deloadCarries.length === 0, deloadCarries.slice(0, 2).join(', '))

  check('deload weeks still generate normally', plan.filter(w => w.is_deload).every(w => w.days.every(d => d.exercises.every(e => !!e.reps))))
}

// ---------------------------------------------------------------------------
console.log('\n5. The measured improvement holds')
// ---------------------------------------------------------------------------
{
  // BEFORE: 518 frozen transitions of 5,728 (9.0%), 380 loaded non-carry.
  // AFTER:  264 of 5,767 (4.6%), 126 loaded non-carry. Thresholds sit clear of
  // the measured figures so ordinary drift doesn't fail a build, but a
  // regression toward the old behaviour would.
  //
  // 2 Sep 2026, the tagged-loaded-but-anchorless fix (§6): 329 of 5,555
  // (5.9%) before it — a hair under the 6.0% bar, which is how it hid — and
  // 159 of 5,555 (2.9%) after, same 36 plans, same denominator. Loaded
  // non-carry (95) and carries (38) did not move, as they should not have:
  // the fix touches only exercises that never had a kg. The rate bar is
  // ratcheted to 4.0% so reverting §6's fix fails here too, not only there.
  //
  // Later the same day: 144 (2.6%) after the rep bump learned to escalate
  // (§7), and 110 of 5,555 (2.0%) once the ramp and the bump climb from the
  // clamped range rather than vanishing into the floor (Ashley: "reps climb
  // when the weight cannot" — docs/plans/consolidation-and-the-capped-bar.md).
  // Loaded non-carry 95 → 80 → 72; carries 38 throughout. Bar left at 4.0%:
  // the two named mutations already fail well inside it.
  let total = 0, frozen = 0, loadedFrozen = 0, carryFrozen = 0, carryFrozenCapped = 0
  for (const { profile, seed, extra } of carryCombos()) {
    for (const { exA, exB } of transitions(meso(profile, seed))) {
      const pt = (exA as { prescription_type?: string }).prescription_type
      if (exA.tier === 'tier_0_primer' || pt === 'steady_state') continue
      // The six-day weeks are in this loop for their CARRIES only; the frozen rate stays on the original sweep.
      if (extra && getExerciseEntry(exA.name)?.movement_pattern !== 'carry') continue
      if (!extra) total++
      const loadFrozen = exA.suggested_load_kg == null
        ? exB.suggested_load_kg == null
        : exA.suggested_load_kg === exB.suggested_load_kg
      if (!(loadFrozen && exA.reps === exB.reps)) continue
      if (!extra) frozen++
      if (getExerciseEntry(exA.name)?.movement_pattern === 'carry') {
        carryFrozen++
        if ((exB as { distance_bump?: string }).distance_bump === 'capped') carryFrozenCapped++
      } else if (exA.suggested_load_kg != null) loadedFrozen++
    }
  }
  const rate = frozen / total * 100
  console.log(`      ${frozen}/${total} frozen (${rate.toFixed(1)}%) — ${loadedFrozen} loaded non-carry, ${carryFrozen} carries`)
  check('the frozen rate stays well below the 9.0% it started at (bar 4.0% since 2 Sep 2026)', rate < 4.0, `${rate.toFixed(1)}%`)
  check('loaded non-carry freezes stay far below the 380 they started at', loadedFrozen < 180, String(loadedFrozen))
  // This assertion also changed meaning with the carry work. It used to read
  // "carries are still frozen — the exclusion is real, not accidental",
  // guarding an exclusion that no longer exists. MEASURED across this sweep:
  // 100 carries frozen before distance progressed, 52 after — and 52 of the
  // residual sit at exactly the 55m cap, which is a ceiling reached rather
  // than a lever missing. Asserted as a real reduction with a floor under it,
  // so neither a regression NOR a silent walk past the cap passes.
  // RE-ANCHORED 14 Nov 2026: the floor was "> 20", a measurement of the old grid. "Bodyweight only" now starts with no
  // pull-up bar and no weighted bag (his ruling that day), so the backpack carries left the bodyweight plans and the
  // count fell to 5. The property the floor held is that carries DO stop at the cap (a cap removed reads 0), so it is
  // asserted as that: some carries freeze, and every one that does is a carry whose distance ramp has run out.
  check(`carries stay well under the 100 frozen before distance progressed, and do stop at the cap (${carryFrozen}, ${carryFrozenCapped} at the cap)`,
    carryFrozen < 70 && carryFrozen > 0 && carryFrozenCapped === carryFrozen, `${carryFrozen} frozen, ${carryFrozenCapped} at the cap`)
}

// ---------------------------------------------------------------------------
console.log('\n6. Tagged loaded with nothing to lift still progresses by reps')
// ---------------------------------------------------------------------------
{
  // Russian Twist was 120 of the 216 frozen-week lines test:quality printed
  // on 2 Sep 2026. Its equipment tag (medicine ball) says "loaded", so the
  // generator excluded it from the rep ramp; its movement pattern (core) has
  // no load anchor BY DESIGN, so no weight was ever prescribed either. Nothing
  // to add, and nothing else allowed to move. docs/plans/tagged-loaded-but-
  // nothing-to-lift.md.
  //
  // THE SET IS DERIVED FROM THE CATALOGUE, NOT NAMED. A future exercise with
  // the same shape is covered the day it is added, and the day categorize()
  // learns to anchor core work this section empties itself rather than
  // asserting something about a list that no longer describes anything.
  const loadedButAnchorless = new Set(
    EXERCISE_DATABASE.filter(e => isExternallyLoaded(e) && categorize(e) == null && e.mechanics_tier !== 'primer').map(e => e.name),
  )
  console.log(`      from the catalogue: ${[...loadedButAnchorless].join(', ') || '(none)'}`)
  // The two load-emphasis goals are where this froze — a reps-emphasis goal
  // ramped these all along. Every style, because core work is selected by
  // style (combat requires it). Splits do not change the answer.
  let seen = 0
  const frozen: string[] = []
  for (const fitness_goal of ['hypertrophy', 'fat_loss'] as const) {
    for (const training_style of ['combat', 'functional', 'hybrid', 'bodybuilding'] as const) {
      for (const equipment_access of EQUIP) {
        for (const training_experience of EXP) {
          const plan = meso(
            buildProfile({ fitness_goal, training_style, equipment_access, training_experience }),
            `frozen6:${fitness_goal}:${training_style}:${equipment_access}:${training_experience}`,
          )
          for (const { exA, exB, weekA, weekB } of transitions(plan)) {
            if (!loadedButAnchorless.has(exA.name)) continue
            seen++
            if (exA.reps === exB.reps && exA.suggested_load_kg == null && exB.suggested_load_kg == null) {
              frozen.push(`${exA.name} w${weekA}->w${weekB} ${exA.reps} (${fitness_goal}/${training_style}/${equipment_access}/${training_experience})`)
            }
          }
        }
      }
    }
  }
  check('the catalogue still has exercises of this shape (sanity check on this section)', loadedButAnchorless.size > 0, String(loadedButAnchorless.size))
  check(`they appear in the sweep, so the check has teeth (${seen} loading transitions)`, seen > 0, String(seen))
  check(`none is ever frozen — with no weight to add, the reps move every loading week (${frozen.length} frozen)`,
    frozen.length === 0, frozen.slice(0, 3).join(' | '))
}

// ---------------------------------------------------------------------------
console.log('\n7. A held bar is held for a reason the plan can name — and never for want of trying')
// ---------------------------------------------------------------------------
{
  // The barbell-main trace (docs/plans/when-the-bar-cannot-go-up.md): every
  // frozen barbell main lift in the 9,216-plan grid had the ramp at the
  // standards ceiling (correct) and the rep bump failing to take over. Two of
  // its four buckets are decisions (the experience floor under a negative
  // phase shift), one is the cap working (designed), and one — intermediates
  // in a Power block, 8.8% — was the bump asking for the same size every
  // week because the streak only grows on success, never reaching the size
  // that would have moved the range. The fix escalates within the week.
  //
  // (a) NO SILENT FREEZE. Every loaded, non-carry pair with the same kg and
  //     the same reps two loading weeks running must carry the generator's
  //     own reason on week B: the bar is at the ceiling AND the bump was
  //     capped, could not move the range, or was refused by the band. A pair
  //     with no reason is a mechanism this section does not know about, and
  //     is named rather than budgeted.
  const unexplained: string[] = []
  let explained = 0
  const reasons = new Map<string, number>()
  for (const { profile, seed, label } of everyCombo()) {
    for (const { exA, exB, weekA, weekB } of transitions(meso(profile, seed))) {
      const pt = (exA as { prescription_type?: string }).prescription_type
      if (exA.tier === 'tier_0_primer' || pt === 'steady_state') continue
      if (exA.suggested_load_kg == null || exA.suggested_load_kg !== exB.suggested_load_kg || exA.reps !== exB.reps) continue
      if (getExerciseEntry(exA.name)?.movement_pattern === 'carry') continue
      // A reason is: the generator recorded WHAT holds the weight (ceiling,
      // implement cap, equipment floor, matched to a sibling slot) or WHY the
      // rep bump did not move the reps (capped, range fixed, band, matched).
      // 'bought' with unchanged reps and no hold is the one combination that
      // means nothing recorded explains the pair.
      const bumpReason = exB.rep_bump && exB.rep_bump !== 'bought' ? exB.rep_bump : null
      const reason = exB.load_hold || bumpReason ? `${exB.load_hold ?? '-'}/${exB.rep_bump ?? '-'}` : null
      if (reason) { explained++; reasons.set(reason, (reasons.get(reason) ?? 0) + 1) }
      else unexplained.push(`${label} ${exA.name} w${weekA}->w${weekB} ${exA.reps} @ ${exA.suggested_load_kg}kg hold=${exB.load_hold ?? '-'} bump=${exB.rep_bump ?? '-'}`)
    }
  }
  console.log(`      ${explained} held pairs explained (${[...reasons.entries()].map(([k, v]) => `${k} ${v}`).join(', ')}); ${unexplained.length} unexplained`)
  check('held pairs exist to be explained, so the check has teeth', explained > 0, String(explained))
  check('every held loaded pair carries the generator\'s own reason — no silent freeze', unexplained.length === 0, unexplained.slice(0, 4).join(' | '))

  // (b) THE ESCALATION BUCKET IS EMPTY. Power blocks exist only under the
  //     functional goal for intermediates and up. Before: an intermediate's
  //     6-8 under Power's -4 is 4-6; +1 and +2 are still 4-6; the bump asked
  //     for +1 every week and never tried +3. After: the smallest size that
  //     moves the range is taken, so 'range_fixed' can only mean that even
  //     +3 cannot move it — and for an intermediate in Power it always can.
  let powerMainSlots = 0
  const stuckInPower: string[] = []
  for (const equipment_access of EQUIP) {
    for (const workout_split_preference of SPLITS) {
      for (const training_experience of ['intermediate', 'advanced'] as const) {
        const plan = meso(
          buildProfile({ fitness_goal: 'functional', equipment_access, workout_split_preference, training_experience }),
          `frozen7:${equipment_access}:${workout_split_preference}:${training_experience}`,
        )
        for (const { exA, exB, weekA, weekB } of transitions(plan)) {
          if (exA.tier !== 'tier_1_primary' || exA.suggested_load_kg == null) continue
          const weekB_ = plan.find(w => w.week_number === weekB)
          if (weekB_?.phase_label !== 'Power & Expression') continue
          powerMainSlots++
          if (exB.rep_bump === 'range_fixed' && training_experience === 'intermediate') {
            stuckInPower.push(`${equipment_access}/${workout_split_preference} ${exA.name} w${weekA}->w${weekB} ${exA.reps}`)
          }
        }
      }
    }
  }
  check(`Power blocks with loaded main lifts exist in the sweep (${powerMainSlots} transitions)`, powerMainSlots > 0, String(powerMainSlots))
  check(`an intermediate's Power main lift is never left frozen for want of a larger bump (${stuckInPower.length})`,
    stuckInPower.length === 0, stuckInPower.slice(0, 3).join(' | '))
}

console.log('\n8. A week that repeats itself SAYS so — Ashley\'s ruling, 5 Sep 2026')
{
  // She was asked what the app should do when a lift genuinely cannot get
  // heavier — add a set, rotate the exercise, let the reps climb, or say so
  // and ask for one logged set — and chose the last. §1-§7 above are all about
  // making the number move; this section is about the weeks where it honestly
  // cannot, and it is the ONLY thing standing between a trainee and a card
  // that repeats itself for the last third of their plan with nothing said.
  //
  // The measured case that produced the ruling: a BEGINNER's Barbell Bench
  // Press reading `3 x 11-13 @ 30kg` character-for-character from week 11 to
  // week 15.

  // --- the rule, as a unit. Both halves required, and each half proved to
  // matter by a case that must come back false.
  const ex = (o: Partial<Exercise>): Exercise => ({
    name: 'Barbell Bench Press', sets: 3, reps: '11-13', rest: '90s', ...o,
  } as Exercise)

  check('a bar at the estimate ceiling with no rep left to buy IS at a ceiling',
    atPrescribedCeiling(ex({ load_hold: 'ceiling', rep_bump: 'capped' })))
  check('...and so is one whose rep range cannot move at all',
    atPrescribedCeiling(ex({ load_hold: 'ceiling', rep_bump: 'range_fixed' })))
  check('an implement at its safety cap is too',
    atPrescribedCeiling(ex({ load_hold: 'implement', rep_bump: 'capped' })))
  check('a carry whose distance ramp has run out is too',
    atPrescribedCeiling(ex({ load_hold: 'ceiling', distance_bump: 'capped' })))

  // THE FALSE CASES ARE THE POINT. A weight held while the REPS climb is a
  // lift that is still progressing; calling that "at your ceiling" would be
  // alarming and untrue, and is the single most likely way this feature turns
  // into a lie of its own.
  check('a held bar that still bought a rep is NOT at a ceiling',
    !atPrescribedCeiling(ex({ load_hold: 'ceiling', rep_bump: 'bought' })))
  check('a carry still walking further is NOT at a ceiling',
    !atPrescribedCeiling(ex({ load_hold: 'ceiling', distance_bump: 'walked' })))
  check('no hold at all is NOT a ceiling, whatever the bump did',
    !atPrescribedCeiling(ex({ rep_bump: 'capped' })))
  // 'floor' is a load rounded UP to the bar and 'matched' is a coherence
  // decision about presentation — neither means "this is as far as we can
  // take you", and both would fire on healthy weeks if they were included.
  check('a load rounded up to the bar is NOT a ceiling',
    !atPrescribedCeiling(ex({ load_hold: 'floor', rep_bump: 'capped' })))
  check('a load matched to the same lift\'s other slot is NOT a ceiling',
    !atPrescribedCeiling(ex({ load_hold: 'matched', rep_bump: 'capped' })))
  check('a plain healthy week is NOT a ceiling', !atPrescribedCeiling(ex({})))

  // --- the two wordings, because the two claims genuinely differ: a logged
  // set can move a bar off an ESTIMATE; nothing moves a full backpack.
  check('the estimate wording points at the thing that changes it',
    ceilingLabel(ex({ load_hold: 'ceiling', rep_bump: 'capped' })) === "at your estimate's ceiling")
  check('the implement wording does not promise a logged set will help',
    ceilingLabel(ex({ load_hold: 'implement', rep_bump: 'capped' })) === 'as heavy as this gets')
  check('a healthy week gets no label at all', ceilingLabel(ex({})) === null)
  check('the coach is told not to call it progression',
    /do not present it as progression/.test(ceilingNoteForCoach(ex({ load_hold: 'ceiling', rep_bump: 'capped' })) ?? ''))
  check('...and asked for the one thing that unsticks it',
    /ask for one logged set/.test(ceilingNoteForCoach(ex({ load_hold: 'ceiling', rep_bump: 'capped' })) ?? ''))
  check('...but never promises that for a full implement',
    !/logged set/.test(ceilingNoteForCoach(ex({ load_hold: 'implement', rep_bump: 'capped' })) ?? ''))

  // --- IT IS RENDERED, AND NOT BEHIND THE ⓘ. The sentence explaining this has
  // existed in load_guidance since 30 Aug 2026 and renders only when the info
  // button is tapped — correct words, one tap away from nobody, which is the
  // exact defect this section closes. A label nothing draws is the same bug
  // one layer up, so assert the render and not just the import.
  const chip = readFileSync(join(ROOT, 'src/components/exercise/LoadChip.tsx'), 'utf8')
  check('the card computes the label', /shownCeilingLabel\(source, ex\)/.test(chip))
  check('...and RENDERS it outside the explainer', /\{ceiling && \(/.test(chip))
  // RE-ANCHORED 9 Oct 2026: the condition gained a term. A logged set still
  // silences the three ESTIMATE labels (the estimate is no longer what holds
  // the weight) but not "held at your 24kg dumbbells" — the heaviest dumbbell
  // somebody owns is still the heaviest they own after they log a set.
  // ASKED OF THE FUNCTION THE CARD CALLS (18 Nov 2026), not of the card's text. 'eased_lift' (one lift away for
  // weeks) is a number from his own last session too, so it silences the estimate labels as well.
  const est = ex({ load_hold: 'ceiling', rep_bump: 'capped' })
  check('a real logged number silences the estimate labels — and only those',
    ['logged', 'eased', 'eased_lift'].every(src => shownCeilingLabel(src, est) === null)
    && shownCeilingLabel('estimate', est) === ceilingLabel(est) && ceilingLabel(est) != null && shownCeilingLabel(undefined, est) === ceilingLabel(est)
    && shownCeilingLabel('logged', ex({ load_hold: 'stated_limit', rep_bump: 'capped' })) != null)

  // --- AND THE COACH GETS THE SAME FACT. Two surfaces describing one week
  // differently is the disagreement this repo keeps producing.
  const ctx = readFileSync(join(ROOT, 'src/lib/chat-plan-context.ts'), 'utf8')
  check('the coach summary carries the ceiling note', /ceilingNoteForCoach\(e\)/.test(ctx))

  // --- and the generator records the carry half, or the rule above is blind
  // to every carry. 490 of 4,892 carry slots in the sweep sit at the cap.
  check('the generator records when a carry hits its distance cap',
    /distanceBump = steps >= MAX_FROZEN_CARRY_DISTANCE_STEPS \? 'capped' : 'walked'/.test(PLAN_SRC))
  check('...and puts it on the exercise', /distance_bump: distanceBump/.test(PLAN_SRC))

  // --- END TO END, on real plans: every frozen pair whose week-B slot is held
  // by a real ceiling must be labelled. This is the check that would catch the
  // label silently ceasing to fire while every unit test above still passed.
  let heldAndFrozen = 0, labelled = 0
  const unlabelled: string[] = []
  // A BEGINNER ON A SHORT SESSION, which is the profile the measured case came
  // from — a beginner's estimate is the lowest and therefore the soonest
  // reached, and a 30-45 minute session has the fewest slots to spread work
  // across. The first version of this swept full_body/novice and found ZERO
  // ceiling-held repeats, which the sanity check below caught rather than
  // letting twelve green ticks sit on an empty loop.
  let backstopRepeats = 0, heldByDecision = 0
  const unlabelledHeld: string[] = []
  const heldRows: string[] = []
  for (const equipment_access of EQUIP) {
    const sweepProfile = buildProfile({
      equipment_access, training_experience: 'beginner',
      training_style: 'functional', session_duration_preference: '30-45',
    })
    const plan = meso(sweepProfile, `frozen8:${equipment_access}`)
    for (const { exA, exB, weekA, weekB, day } of transitions(plan)) {
      const loadFrozen = exA.suggested_load_kg == null
        ? exB.suggested_load_kg == null
        : exA.suggested_load_kg === exB.suggested_load_kg
      if (!loadFrozen || exA.reps !== exB.reps) continue
      if (exB.load_hold !== 'ceiling' && exB.load_hold !== 'implement') continue
      // AT THE BACKSTOP (18 Dec 2026, the lead's review): with no logged set a printed climb stops 10-20% over the
      // estimate and holds there, saying so ("as far ahead as the plan goes without a logged set"). That repeat is by
      // design and named; a repeat held by the estimate itself is still the defect.
      // Read as a number, never the words (a row's guidance can be the effort cue): within one smallest step of the
      // estimate plus the beginner's 20% (literal; this sweep is beginners).
      const bEntry = getExerciseEntry(exB.name)
      const bEst = bEntry ? prescribeLoad(bEntry, sweepProfile, { targetRpeLabel: exB.intensity, repRangeLabel: exB.reps, sets: exB.sets, isFirstBlock: false }).starting_weight_kg : null
      if (exB.load_hold === 'ceiling' && bEntry && bEst != null && exB.suggested_load_kg != null && exB.suggested_load_kg >= bEst * 1.20 - smallestStepKg(bEntry)) { backstopRepeats++; continue }
      // HELD AT THE ESTIMATE for a lifter the app may not progress freely (not known, a flagged joint, pregnant...): the
      // same ruling, the week repeats exactly, and the row says it is a hold ('held', so the labeller fires).
      if (exB.rep_bump === 'held') { heldByDecision++; if (!atPrescribedCeiling(exB)) unlabelledHeld.push(`${exB.name} ${day} w${weekA}->w${weekB}`); continue }
      heldAndFrozen++
      heldRows.push(`${exB.name} w${weekA}->w${weekB} ${exB.suggested_load_kg}x${exB.reps} hold=${exB.load_hold} src=${exB.load_source} :: ${(exB.load_guidance ?? '').slice(0, 70)}`)
      if (atPrescribedCeiling(exB)) labelled++
      else unlabelled.push(`${exB.name} ${day} w${weekA}->w${weekB} hold=${exB.load_hold} bump=${exB.rep_bump ?? '-'}/${exB.distance_bump ?? '-'}`)
    }
  }
  // REVERSED 17 Dec 2026 (docs/plans/weekly-progression.md; the rulebook's Decision 1): the estimate is no longer a
  // ceiling for a lifter who may progress freely, so the printed plan no longer repeats a week because a lift reached
  // it. This sweep found 0 such repeats on the new engine and the old one's always-present ones (the sanity check that
  // stood here required them); a repeat held by a ceiling now is the defect coming back. The labeller is still held by
  // the unit checks above.
  console.log(`     repeats held at the backstop (a beginner's estimate + 20%, by design until a set is logged): ${backstopRepeats}`)
  check(`the sweep contains NO repeated weeks held by a ceiling (${heldAndFrozen}) — the estimate is not a ceiling`, heldAndFrozen === 0, heldRows.slice(0, 4).join(' | ') || String(heldAndFrozen))
  check(`every one of them is labelled (${labelled}/${heldAndFrozen})`, unlabelled.length === 0, unlabelled.slice(0, 3).join(' | '))
  console.log(`     repeats held at the estimate by decision (a lifter the plan may not progress freely): ${heldByDecision}`)
  check(`a week held at the estimate by decision says so on the row (${heldByDecision - unlabelledHeld.length}/${heldByDecision})`, unlabelledHeld.length === 0, unlabelledHeld.slice(0, 3).join(' | '))
}

// ---------------------------------------------------------------------------
console.log('\n9. ...including when the next dumbbell is simply too big — Ashley\'s ruling, 19 Sep 2026')
// ---------------------------------------------------------------------------
{
  // §8 covers a weight held by a ceiling or a full implement. Measured on
  // 19 Sep 2026 over 1,024 plans, those are NOT the commonest reason a weight
  // stands still: 236 of the 241 repeated weeks that carried no explanation at
  // all were a weight the app holds on purpose because one real notch is over
  // 12% of it (2kg is 27% of a 7.5kg lateral raise). That decision is correct
  // coaching and it had nowhere to be recorded, so nothing downstream could
  // say it.
  //
  // Ashley chose its own wording over reusing either of the other two,
  // because this is the only one of the three that ENDS ON ITS OWN — the
  // trainee gets stronger and the notch becomes affordable. Calling it "as
  // heavy as this gets" would be the small lie this module exists to remove.
  const ex = (o: Partial<Exercise>): Exercise => ({
    name: 'Lateral Raises', sets: 2, reps: '14-17', rest: '60s', ...o,
  } as Exercise)

  // --- the two new ways to be at a ceiling, and the false cases that keep
  // each honest.
  check('a weight held because the notch is too big, with the rep refused, IS at a ceiling',
    atPrescribedCeiling(ex({ load_hold: 'unaffordable_step', rep_bump: 'band' })))
  check('a BAR at its estimate ceiling with the rep refused is too — a refused rep is a spent lever',
    atPrescribedCeiling(ex({ load_hold: 'ceiling', rep_bump: 'band' })))
  check('...and the too-big notch also counts once the bump is capped',
    atPrescribedCeiling(ex({ load_hold: 'unaffordable_step', rep_bump: 'capped' })))
  // THE FALSE CASE IS THE POINT, same as §8: holding the weight and CLIMBING
  // the reps is exactly what the affordability rule is for, and it is the
  // normal, healthy state of every light accessory. Labelling that would put
  // "too big a jump" on most of the isolation work in the app.
  check('a too-big notch whose reps still climbed is NOT at a ceiling',
    !atPrescribedCeiling(ex({ load_hold: 'unaffordable_step', rep_bump: 'bought' })))
  check('...nor is one with no bump recorded at all',
    !atPrescribedCeiling(ex({ load_hold: 'unaffordable_step' })))
  check('...nor is a rep target merely matched to the same lift\'s other slot',
    !atPrescribedCeiling(ex({ load_hold: 'unaffordable_step', rep_bump: 'matched' })))

  // --- three wordings, all different, and each true of its own case.
  const tooBig = ceilingLabel(ex({ load_hold: 'unaffordable_step', rep_bump: 'band' }))
  const estimate = ceilingLabel(ex({ load_hold: 'ceiling', rep_bump: 'capped' }))
  const implement = ceilingLabel(ex({ load_hold: 'implement', rep_bump: 'capped' }))
  check('the too-big-a-jump case has its own words', !!tooBig && tooBig !== estimate && tooBig !== implement, String(tooBig))
  check('...and they name the jump rather than a ceiling', /too big a jump/.test(tooBig ?? ''))
  check('...and never claim this is as heavy as it gets', !/as heavy as this gets/.test(tooBig ?? ''))
  check('...and never point at a logged set, which does not move this one',
    !/log/i.test(tooBig ?? ''))

  // --- the coach is told the same thing, in its own register, and told the
  // part that makes this one different: it is temporary.
  const note = ceilingNoteForCoach(ex({ load_hold: 'unaffordable_step', rep_bump: 'band' })) ?? ''
  check('the coach gets a note for the too-big case', note.length > 0)
  check('...telling it not to call the week progression', /do not present it as progression/.test(note))
  check('...and that it is temporary', /temporary/.test(note))
  check('...and NOT to ask for a logged set, which would not help here', !/logged set/.test(note))
  check('the three coach notes are three different sentences', new Set([
    note,
    ceilingNoteForCoach(ex({ load_hold: 'ceiling', rep_bump: 'capped' })),
    ceilingNoteForCoach(ex({ load_hold: 'implement', rep_bump: 'capped' })),
  ]).size === 3)

  // --- the generator records it, and a MORE SPECIFIC hold still wins. `??`
  // rather than an override: a bar at the standards ceiling is a sharper claim
  // about the same weight than "the notch is big", and swapping the two would
  // silently retire §8's wording.
  check('the generator stamps the affordability decision onto the exercise',
    /naturalHold = load\.hold \?\? \(loadStepUnaffordable \? 'unaffordable_step' : undefined\)/.test(PLAN_SRC))

  // --- END TO END on real plans, because a source check cannot tell whether
  // the branch is ever REACHED, and because the property has to hold on the
  // app's own numbers rather than on a hand-built Exercise.
  let stamped = 0, loadedNoHold = 0, notchTooSmall = 0
  const offenders: string[] = []
  for (const equipment_access of EQUIP) {
    for (const fitness_goal of ['hypertrophy', 'functional'] as const) {
      const plan = meso(
        buildProfile({ equipment_access, fitness_goal, training_experience: 'beginner', session_duration_preference: '45-60' }),
        `frozen9:${equipment_access}:${fitness_goal}`,
      )
      for (const w of plan) for (const d of w.days) for (const e of d.exercises) {
        const kg = e.suggested_load_kg
        if (kg == null || kg <= 0) continue
        if (e.load_hold == null) { loadedNoHold++; continue }
        if (e.load_hold !== 'unaffordable_step') continue
        stamped++
        const entry = getExerciseEntry(e.name)
        if (!entry) continue
        // DERIVED, not restated: ask load-prescription what one real notch of
        // this implement costs at this weight, and require it to be a big
        // share of it. An assertion against a copy of the 12% constant would
        // only ever agree with itself.
        // ONE REAL STEP AGAINST THE SHARED THRESHOLD (17 Dec 2026): the implement's smallest step over its small-load line (smallLoadStepShare).
        const share = smallestStepKg(entry) / kg
        if (share <= smallLoadStepShare(entry)) { notchTooSmall++; offenders.push(`${e.name} ${kg}kg notch=${(100 * share).toFixed(1)}%`) }
      }
    }
  }
  check(`the stamp is reached on real plans (${stamped} slots) — sanity check on this check`, stamped > 0, String(stamped))
  check(`...and is NOT unconditional: loaded slots with no hold at all (${loadedNoHold})`, loadedNoHold > 0, String(loadedNoHold))
  check(`every stamped slot really could not afford a notch (${stamped - notchTooSmall}/${stamped})`,
    notchTooSmall === 0, offenders.slice(0, 3).join(' | '))
}

console.log(failures === 0 ? '\nAll frozen-week checks passed.\n' : `\n${failures} FAILED\n`)
process.exit(failures === 0 ? 0 : 1)
