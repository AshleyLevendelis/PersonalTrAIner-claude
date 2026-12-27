import type { UserProfile, MesocycleWeek, WorkoutDay, Exercise } from './types'
import { blockTakesVariation, MAIN_LIFT_VARIATIONS } from './main-lift-variation'
import { getMovementFamily, isGenuineDuplicate, getVolumeRole, isIndicatedFor, type ExerciseEntry, getExerciseEntry } from './exercise-db'
import { getConstrainedPool, generateMesocycle, beginnerWorkingSets, primerPatternsForTrack, getAffinityPrimerPool, getFlaggedJoints, CARDIO_RESERVED_SHARE, bestEquipmentRank, EQUIPMENT_QUALITY_TIERS, isEquipmentQualityExempt, worseKitOnSession, TRACKS, dayHoldsDefiningWork, pullHeavyIsPrescribed, COMBAT_CARRY_DAYS, sessionSetCap } from './exercise-plan'
import { BIG_MUSCLES, directMuscles, liftingDayCount, volumeBand, volumeExcess, volumeGaps, type VolumeGap } from './weekly-volume'
import { getGoalPolicy, resolveConditioningFrequency, RECOVERY_SET_MULTIPLIER, MAIN_LIFT_REST_FLOOR_SECONDS } from './goal-policies'
import { EXPERIENCE_RPE_CEILING } from './periodization'
import { setRandomSource, resetRandomSource } from './exercise-plan'
import { seededRngFromKey } from './seeded-random'
import { DURATION_BUDGET_SECONDS, getSessionMinimumSeconds, getSessionMaximumSeconds, estimateDaySeconds, estimateRequiredDaySeconds, estimateSlotsSeconds, parseRestSeconds } from './session-duration'
import { getEquipmentFloorKg, labelModeForEntry, isExternallyLoaded, categorize, pairPriceFactor } from './load-prescription'
import { effectiveRecoveryCapacity } from './concurrent-activity'
import { equipmentTierFor } from './kit-list'

// ---------------------------------------------------------------------------
// PLAN QUALITY SCORING
// ---------------------------------------------------------------------------
// Six dimensions, 2 points each, 12 total. Each dimension starts at 2 and
// loses a fixed 0.4 per DISTINCT rule violated (not per occurrence) — a day
// with three separate structural problems and a day with one of the same
// problem repeated three times both cost the dimension the same 0.4, but
// every individual occurrence is still recorded in `deductions` for the
// itemized report. This keeps one badly-behaved day from single-handedly
// zeroing a whole dimension while still surfacing everything that's wrong.
//
// Scale note: this was five dimensions / 10 total before primerFit was
// added. Any report or baseline number from before primerFit existed is out
// of 10, not 12 — not directly comparable to a fresh run without rescaling
// (multiply by 10/12) or excluding primerFit's points from the sum.

export interface Deduction {
  rule: string
  detail: string
  weekNumber?: number
  day?: string
  expected?: string
  actual?: string
}

export interface DimensionResult {
  label: string
  points: number
  deductions: Deduction[]
  /** Selection only: muscle-weeks read, and how many fell outside their band (weekly-volume.ts), so a rate can stand beside the count of plans. */
  volume?: { muscleWeeks: number; under: number; over: number }
}

export type DimensionKey = 'timeFit' | 'structure' | 'progression' | 'selection' | 'goalAlignment' | 'primerFit'

export const DIMENSION_KEYS: DimensionKey[] = ['timeFit', 'structure', 'progression', 'selection', 'goalAlignment', 'primerFit']

export interface PlanScoreResult {
  overall: number
  dimensions: Record<DimensionKey, DimensionResult>
}

const RULE_PENALTY = 0.4
const DIMENSION_MAX = 2

/** Caps total deduction at DIMENSION_MAX and floors at 0 — one point lost per distinct violated rule type, not per occurrence. */
function scoreFromViolatedRules(violatedRuleCount: number): number {
  return Math.max(0, DIMENSION_MAX - RULE_PENALTY * violatedRuleCount)
}

function dbEntry(name: string): ExerciseEntry | undefined {
  return getExerciseEntry(name)
}

function isMainCompound(ex: Exercise): boolean {
  const entry = dbEntry(ex.name)
  if (!entry) return false
  if (entry.movement_pattern === 'core' || entry.movement_pattern === 'carry') return false
  return entry.mechanics_tier === 'tier1_compound' || entry.mechanics_tier === 'tier2_compound'
}

// ---------------------------------------------------------------------------
// 1. Time fit
// ---------------------------------------------------------------------------

/**
 * SCORED AGAINST THE RANGE THE TRAINEE GAVE US, not the midpoint we aim at.
 *
 * ### METRIC CHANGE — Time fit readings before this are NOT comparable with
 * readings after it. Say so wherever an old figure is quoted.
 *
 * This used to measure every day against DURATION_BUDGET_SECONDS, which is
 * the MIDPOINT the generator targets — 37 minutes for someone who said
 * "30-45". A session landing at 45 was therefore reported as "21% over
 * budget" when 45 minutes is precisely what that trainee said they had. It
 * was the single largest source of deductions in the whole score (2,749 of
 * 9,216 combinations, 29.8%) and a large share of it was measuring against a
 * number nobody was ever promised.
 *
 * The promise is a RANGE, so that is what the score judges:
 *   - anywhere inside [minimum, maximum] is on target, full marks
 *   - past the maximum is genuinely running long, and is measured from the
 *     MAXIMUM rather than the midpoint
 *   - below the minimum is shorter than the time they set aside, measured
 *     from the MINIMUM, and keeps its gentler curve
 *
 * The generator still AIMS at the midpoint — that is a separate and correct
 * design choice about where to target inside the range. What changed is only
 * what counts as a miss. The tolerances either side are unchanged in shape;
 * they simply hang off the promise instead of the aim.
 */
function scoreTimeRatio(seconds: number, minimum: number, maximum: number): number {
  // On target. The whole point: a 45-minute session for a "30-45" trainee is
  // the plan doing its job, not a near-miss.
  if (seconds >= minimum && seconds <= maximum) return 2
  const diff = seconds - maximum
  if (diff >= 0) {
    const ratio = diff / maximum
    return ratio <= 0.10 ? 2 : ratio <= 0.20 ? 1 : 0
  }
  // NO LOW-RECOVERY EXEMPTION since 11 Dec 2026 (Builder B4): a low-recovery day is SHORTER WORK by the lead's ruling
  // (exercise-plan.ts trimLowRecoveryWeek / workBudgetSeconds: about three quarters of a high-recovery peer's working
  // sets), and the time it frees is offered as optional mobility, which this estimate counts, so an under-filled day is
  // still the engine not filling it, scored like any other. Time scores from before 11 Dec 2026 are not comparable for
  // low-recovery profiles.
  const ratio = (minimum - seconds) / minimum
  return ratio <= 0.20 ? 2 : ratio <= 0.35 ? 1 : 0
}

/**
 * A day can be honestly within its overall time budget while its cardio
 * component ALONE is still an oversized reservation — the exact blind spot
 * that let 176-190%-of-budget cardio blocks score a passing timeFit before
 * this check existed: downstream trimming (stageTimeCap,
 * trimWeekRestForBudget) had already forced the DAY TOTAL back under
 * budget by degrading what shipped (extra sets piled on, interval rest cut
 * toward a floor), and scoreTimeRatio only ever sees that already-corrected
 * total. This is deliberately a SEPARATE check from the day-total ratio
 * above, not folded into it, so a correction elsewhere in the day can't
 * mask an oversized cardio reservation specifically.
 *
 * Bands are wider than scoreTimeRatio's own — comfortably within the
 * reservation's own target (CARDIO_RESERVED_SHARE, exercise-plan.ts, 28%)
 * is a full pass; up to ~1.8x the target costs a point, since the
 * reservation's own approved "always take the first candidate, even over
 * budget" floor rule can legitimately land a single expensive steady-state
 * pick there (measured live: Elliptical alone landed at 41% of a 75min
 * budget, which is correct, not a bug) — genuinely runaway, well past what
 * even the floor rule explains, is 0.
 */
export function scoreCardioShare(cardioSeconds: number, budget: number): number {
  if (cardioSeconds <= 0) return 2
  const ratio = cardioSeconds / budget
  return ratio <= 0.35 ? 2 : ratio <= 0.50 ? 1 : 0
}

/** Sum of estimateSlotsSeconds over just this day's cardio-tier exercises — the same real numbers (sets/reps/rest as actually assigned) the day-total estimate already uses, isolated to the one category scoreCardioShare needs to judge. */
export function cardioOnlySeconds(day: WorkoutDay): number {
  const cardioSlots = day.exercises
    .map(ex => ({ ex, entry: dbEntry(ex.name) }))
    .filter((s): s is { ex: Exercise; entry: ExerciseEntry } => !!s.entry && s.entry.mechanics_tier === 'cardio')
  if (cardioSlots.length === 0) return 0
  return estimateSlotsSeconds(cardioSlots.map(({ ex, entry }) => ({
    entry, sets: ex.sets, reps: ex.reps, restSeconds: parseRestSeconds(ex.rest),
  })))
}

function scoreTimeFit(profile: UserProfile, mesocycle: MesocycleWeek[]): DimensionResult {
  const duration = profile.session_duration_preference || '45-60'
  // The midpoint stays in use for ONE thing: scoreCardioShare asks what
  // proportion of the session a cardio block reserved, which is a question
  // about the target we aim at, not about the promise. Day-total fit uses the
  // range below.
  const budget = DURATION_BUDGET_SECONDS[duration]
  const minimum = getSessionMinimumSeconds(duration)
  const maximum = getSessionMaximumSeconds(duration)
  let worstScore = 2
  let worst: { week: number; day: string; seconds: number; ratio: number; isOver: boolean } | null = null
  let worstCardioScore = 2
  let worstCardio: { week: number; day: string; cardioSeconds: number; ratio: number } | null = null

  for (const week of mesocycle) {
    // Deload weeks are DESIGNED to be lighter and shorter — half the sets,
    // by policy (see generateMesocycle's isDeload branch) — same reason the
    // progression check below expects deload load to drop, not hold. Scoring
    // a deliberately short recovery week as a time-fit failure would be
    // penalizing the program for doing exactly what it's supposed to.
    if (week.is_deload) continue
    for (const day of week.days) {
      if (day.exercises.length === 0) continue
      const seconds = estimateDaySeconds(day)
      const dayScore = scoreTimeRatio(seconds, minimum, maximum)
      if (dayScore < worstScore) {
        // Reported against the same edge it was JUDGED against, or the
        // message contradicts the score — "21% over budget (expected 37min)"
        // for a 45-minute session that was inside a 30-45 promise is exactly
        // the confusion this round removed.
        const isOver = seconds > maximum
        const edge = isOver ? maximum : minimum
        worstScore = dayScore
        worst = { week: week.week_number, day: day.day, seconds, ratio: Math.abs(seconds - edge) / edge, isOver }
      }

      const cardioSeconds = cardioOnlySeconds(day)
      const cardioScore = scoreCardioShare(cardioSeconds, budget)
      if (cardioScore < worstCardioScore) {
        worstCardioScore = cardioScore
        worstCardio = { week: week.week_number, day: day.day, cardioSeconds, ratio: cardioSeconds / budget }
      }
    }
  }

  const deductions: Deduction[] = []
  if (worstScore < 2 && worst) {
    deductions.push({
      rule: 'time_fit',
      detail: `Worst day (week ${worst.week} ${worst.day}) is ${(worst.ratio * 100).toFixed(0)}% ${worst.isOver ? 'over the maximum' : 'under the minimum'} of the ${Math.round(minimum / 60)}-${Math.round(maximum / 60)}min they asked for`,
      weekNumber: worst.week,
      day: worst.day,
      expected: `${Math.round(minimum / 60)}-${Math.round(maximum / 60)}min`,
      actual: `${Math.round(worst.seconds / 60)}min`,
    })
  }
  if (worstCardioScore < 2 && worstCardio) {
    deductions.push({
      rule: 'conditioning_share_over_budget',
      detail: `Worst day (week ${worstCardio.week} ${worstCardio.day}) has cardio-only work at ${(worstCardio.ratio * 100).toFixed(0)}% of the session budget — an oversized conditioning reservation, even though the day's own total may already be within budget`,
      weekNumber: worstCardio.week,
      day: worstCardio.day,
      expected: `<=${Math.round(budget * CARDIO_RESERVED_SHARE / 60)}min cardio (${Math.round(CARDIO_RESERVED_SHARE * 100)}% target)`,
      actual: `${Math.round(worstCardio.cardioSeconds / 60)}min cardio`,
    })
  }
  const combinedScore = Math.min(worstScore, worstCardioScore)
  return { label: 'Time fit', points: combinedScore, deductions }
}

// ---------------------------------------------------------------------------
// 2. Structure
// ---------------------------------------------------------------------------

function scoreStructure(mesocycle: MesocycleWeek[], profile: UserProfile): DimensionResult {
  const week1 = mesocycle.find(w => w.week_number === 1)
  const deductions: Deduction[] = []
  const violatedRules = new Set<string>()
  // Only THIS trainee's reported joints. Deliberately not "does the movement
  // carry any indicated_joints" — that would pass a rehab warm-up to someone
  // who never reported the injury, which is the exact shape of the last five
  // defects in this engine: a tag answering a question it was not asked.
  const flaggedJoints = getFlaggedJoints(profile.injuries ?? [])

  for (const day of week1?.days ?? []) {
    if (day.exercises.length === 0) continue

    // WARM-UPS FIRST, AND CONTIGUOUS. This used to read "a primer anywhere
    // but position 0 is a violation", which encoded "a session has exactly
    // one warm-up" — true until rehab was actually prescribed, and wrong
    // for injured trainees since. An injured session now opens with the
    // primer for the day's training AND the rehab primer for the complaining
    // joint (roughly 15 seconds each), which is Ashley's explicit ruling:
    // a shoulder-injured trainee warms up for what they are about to do and
    // does their rehab, rather than choosing.
    //
    // METRIC CHANGE, stated because it is one: Structure readings for
    // INJURED profiles from before this are not comparable with readings
    // after it. The 1.81 average this replaces was the scorer penalising a
    // deliberate decision, not plans getting worse; the ~1.95 it restores is
    // not plans getting better. Uninjured profiles are untouched either way.
    //
    // The rule keeps its teeth. Two arbitrary warm-ups still violate. A
    // warm-up after the main lift still violates. A knee drill in a
    // shoulder-injured trainee's session still violates.
    day.exercises.forEach((ex, i) => {
      const entry = dbEntry(ex.name)
      if (entry?.mechanics_tier === 'primer' && i !== 0) {
        const allPrimersBefore = day.exercises.slice(0, i).every(e => dbEntry(e.name)?.mechanics_tier === 'primer')
        if (allPrimersBefore && isIndicatedFor(entry, flaggedJoints)) return
        violatedRules.add('primer_not_first')
        deductions.push({
          rule: 'primer_not_first', day: day.day, weekNumber: 1,
          detail: `Primer "${ex.name}" is not the first exercise`,
          expected: 'primer first', actual: `position ${i + 1}`,
        })
      }
    })

    const mainIdx = day.exercises.findIndex(ex => ex.tier === 'tier_1_primary')
    if (mainIdx > 0) {
      for (let i = 0; i < mainIdx; i++) {
        const entry = dbEntry(day.exercises[i].name)
        if (!entry) continue
        const isCoreOrFinisher = entry.movement_pattern === 'core' || entry.movement_pattern === 'carry' || day.exercises[i].tier === 'tier_4_finisher'
        // CORRECTIVE WORK FOR A FLAGGED JOINT, IN THE PREP BLOCK, IS NOT A
        // SEQUENCING FAULT — it is what a coach does. The generator places it
        // deliberately ("straight after the warm-up, before the working sets:
        // rehab is prep", exercise-plan.ts), and low-intensity work for an
        // injured area before that area is loaded is correct practice.
        //
        // MEASURED 18 Sep 2026: this rule fired on 725 of 9,216 plans and the
        // named examples were all the rehab slot — Side Plank before Pull-Ups
        // and Bird Dog before Chin-Ups, for a lower-back trainee, both
        // `isIndicatedFor` that flagged joint. The plans were right and the
        // measurement was wrong, and the asymmetry was visible one rule above:
        // `primer_not_first` has carried this exact exemption all along and
        // this rule never got it.
        //
        // ASHLEY'S RULING, 18 Sep 2026, from three options: exempt it in the
        // PREP BLOCK ONLY. She rejected exempting it anywhere before the main
        // lift, which would stop the app noticing corrective work that drifted
        // into the middle of the heavy work — a real problem when it happens —
        // and rejected leaving the score alone. So the exemption needs BOTH
        // halves, exactly as the primer rule does: indicated for a flagged
        // joint, AND nothing but warm-up or other corrective work before it.
        //
        // THIS CHANGES WHAT THE METRIC MEASURES. Structure rises and scores
        // from this commit on are not comparable with earlier ones. Hers to
        // decide for that reason, and she did.
        const onlyPrepBefore = day.exercises.slice(0, i).every(e => {
          const before = dbEntry(e.name)
          return !!before && (before.mechanics_tier === 'primer' || isIndicatedFor(before, flaggedJoints))
        })
        if (isCoreOrFinisher && onlyPrepBefore && isIndicatedFor(entry, flaggedJoints)) continue
        if (isCoreOrFinisher) {
          violatedRules.add('core_before_main')
          deductions.push({
            rule: 'core_before_main', day: day.day, weekNumber: 1,
            detail: `"${day.exercises[i].name}" (core/finisher) appears before the main lift "${day.exercises[mainIdx].name}"`,
          })
        }
      }
    }

    if (!day.warmup || day.warmup.total_seconds === 0) {
      violatedRules.add('missing_warmup')
      deductions.push({ rule: 'missing_warmup', day: day.day, weekNumber: 1, detail: `No warm-up block for ${day.day}` })
    }

    const supersetGroups = new Map<string, Exercise[]>()
    for (const ex of day.exercises) {
      if (!ex.superset_label) continue
      const letter = ex.superset_label[0]
      if (!supersetGroups.has(letter)) supersetGroups.set(letter, [])
      supersetGroups.get(letter)!.push(ex)
    }
    for (const pair of supersetGroups.values()) {
      if (pair.length === 2 && pair.every(isMainCompound)) {
        violatedRules.add('superset_main_compounds')
        deductions.push({
          rule: 'superset_main_compounds', day: day.day, weekNumber: 1,
          detail: `Two main compounds supersetted: ${pair.map(e => e.name).join(' + ')}`,
        })
      }
    }

    // THE CHECK DRAWS THE SAME LINE THE RULE DOES. It used to hardcode 60,
    // which was correct while the generator's only main-lift floor was 60.
    // Since Ashley's 2 Sep 2026 ruling a LOADED main lift's floor is the
    // goal's own minLoadedMainLiftRestSeconds (120, or 90 for conditioning),
    // and a check still drawing 60 would have gone on passing plans the rule
    // now forbids — the precise disagreement between rule and check that
    // MAIN_LIFT_REST_FLOOR_SECONDS' own doc comment was written to end.
    //
    // Bodyweight main lifts keep the flat 60: her earlier ruling is that the
    // higher floor is a density rule about a bar, and a chin-up is not one.
    //
    // METRIC CHANGE, stated because prior scores stop being comparable:
    // main_lift_short_rest can now fire on a loaded main lift resting between
    // 60 and 120 seconds, which it never could before.
    const main = day.exercises[mainIdx]
    if (main) {
      const mainEntry = dbEntry(main.name)
      const mainFloor = mainEntry && isExternallyLoaded(mainEntry)
        ? Math.max(MAIN_LIFT_REST_FLOOR_SECONDS, getGoalPolicy(profile.fitness_goal).minLoadedMainLiftRestSeconds ?? MAIN_LIFT_REST_FLOOR_SECONDS)
        : MAIN_LIFT_REST_FLOOR_SECONDS
      if (main.rest === 'alternate' || parseInt(main.rest, 10) < mainFloor) {
        violatedRules.add('main_lift_short_rest')
        deductions.push({
          rule: 'main_lift_short_rest', day: day.day, weekNumber: 1,
          detail: `Main lift "${main.name}" rest is "${main.rest}", below this goal's floor of ${mainFloor}s`,
        })
      }
    }

    // Set-count hierarchy: main >= any accessory/isolation that day. The
    // LLM review's single most consistent finding — main lifts at 2 sets
    // next to 7-set accessories. Mirrors the engine's own invariant
    // (enforceSetHierarchy in exercise-plan.ts) as a regression guard.
    const roles = day.exercises.map(ex => {
      const entry = dbEntry(ex.name)
      return entry ? getVolumeRole(entry) : null
    })
    const mainSetsThisDay = day.exercises.filter((_, i) => roles[i] === 'main').map(ex => ex.sets)
    if (mainSetsThisDay.length > 0) {
      const mainCeiling = Math.max(...mainSetsThisDay)
      day.exercises.forEach((ex, i) => {
        if (roles[i] && roles[i] !== 'main' && ex.sets > mainCeiling) {
          violatedRules.add('set_hierarchy_inverted')
          deductions.push({
            rule: 'set_hierarchy_inverted', day: day.day, weekNumber: 1,
            detail: `"${ex.name}" (${roles[i]}, ${ex.sets} sets) exceeds this day's main lift (${mainCeiling} sets)`,
          })
        }
      })
    }

    // Prescription unit: reps format must match the exercise's own
    // prescription_type — an isometric hold prescribed in meters, or a
    // conditioning modality prescribed as a rep count, is a unit error,
    // not a coaching decision.
    for (const ex of day.exercises) {
      const entry = dbEntry(ex.name)
      if (!entry) continue
      const matches =
        entry.prescription_type === 'reps' ? /^\d+(\s*-\s*\d+)?$/.test(ex.reps) :
        entry.prescription_type === 'time' || entry.prescription_type === 'intervals' || entry.prescription_type === 'steady_state' ? /^\d+(\s*-\s*\d+)?\s*s$/.test(ex.reps) :
        entry.prescription_type === 'distance_load' ? /^\d+(\s*-\s*\d+)?\s*m$/.test(ex.reps) :
        true
      if (!matches) {
        violatedRules.add('prescription_unit_mismatch')
        deductions.push({
          rule: 'prescription_unit_mismatch', day: day.day, weekNumber: 1,
          detail: `"${ex.name}" is prescription_type '${entry.prescription_type}' but reps is "${ex.reps}"`,
        })
      }
    }

    // Day label must match its content — no "Squat & Carry" without a
    // squat, no "Push & Press" without an overhead press, and since 9 Oct 2026
    // no "Shoulders & Abs" without shoulder work or "Chest & Triceps" without
    // a press. The rule used to name two labels by hand; it now asks the
    // track's own defining patterns through the same function the generator's
    // viability check uses, so the two cannot disagree about what a name
    // promises.
    //
    // THIS CHANGED WHAT THE RULE MEASURES: it covers six labels where it
    // covered two. Counts from before 9 Oct 2026 are not comparable. (A day
    // the generator could not build is renamed before it gets here, so on
    // generated plans the count should be zero for the four new labels — the
    // rule is there for edits, and for the day that stops being true.)
    const dayEntries = day.exercises.map(ex => dbEntry(ex.name)).filter((e): e is ExerciseEntry => !!e)
    if (!dayHoldsDefiningWork(day.focus, dayEntries)) {
      violatedRules.add('day_label_mismatch')
      deductions.push({ rule: 'day_label_mismatch', day: day.day, weekNumber: 1, detail: `"${day.day}" is labeled ${day.focus} but holds none of the work that name promises` })
    }

    // Superset partners must be physically ADJACENT in the rendered order
    // — a tagged A1/A2 pair with other exercises between them is not
    // executable as written.
    for (const [letter, pair] of supersetGroups) {
      if (pair.length !== 2) continue
      const i1 = day.exercises.indexOf(pair[0])
      const i2 = day.exercises.indexOf(pair[1])
      if (Math.abs(i1 - i2) !== 1) {
        violatedRules.add('superset_not_adjacent')
        deductions.push({
          rule: 'superset_not_adjacent', day: day.day, weekNumber: 1,
          detail: `Superset ${letter} (${pair.map(e => e.name).join(' + ')}) is not adjacent in the rendered order`,
        })
      }
    }
  }

  return { label: 'Structure', points: scoreFromViolatedRules(violatedRules.size), deductions }
}

// ---------------------------------------------------------------------------
// 3. Progression
// ---------------------------------------------------------------------------

function parseRpeHigh(label: string | undefined): number | null {
  if (!label) return null
  const match = label.match(/(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?/)
  if (!match) return null
  return match[2] ? parseFloat(match[2]) : parseFloat(match[1])
}

/** Top of a rep range like '9-11' or a bare '9' — null for time/distance prescriptions ('30-45s', '40m'). */
function parseRepsHigh(reps: string): number | null {
  const range = reps.match(/^(\d+)\s*-\s*(\d+)$/)
  if (range) return parseInt(range[2], 10)
  const single = reps.match(/^(\d+)$/)
  return single ? parseInt(single[1], 10) : null
}

/**
 * Whether each day's chosen primer actually suits that day's track, and
 * whether a primer is present at all. Existing outside this file entirely
 * until now — every earlier measurement in this investigation (primer-loss
 * counts, pool sizes) came from instrumenting the harness by hand, because
 * the scorer had no way to see it.
 *
 * `primer_pattern_mismatch` can ONLY fire via selectExercisesForTrack's
 * graceful fallback: when the affinity-filtered pool is non-empty, the
 * selected primer is drawn exclusively from it, so it always fits by
 * construction — a mismatch is therefore proof the affinity pool was empty
 * for this profile/track and the any-primer fallback ran (nothing
 * downstream ever swaps a primer afterward — every trim/balance/top-up pass
 * explicitly excludes mechanics_tier === 'primer'). The detail text says so
 * directly so a future reader doesn't go hunting for a selection bug when
 * what's actually being reported is a catalogue coverage gap.
 *
 * LOAD-BEARING COUPLING — do not change one side without the other: the
 * injury-exemption below recomputes the affinity pool a SECOND time,
 * against an injury-free clone of the same profile, via
 * getAffinityPrimerPool (exercise-plan.ts) — the SAME function
 * selectExercisesForTrack itself calls, not a hand-copied filter. That
 * function's predicate is what "would this profile have had a matching
 * primer" actually means here; if it ever changes (a new eligibility
 * condition, a different affinity rule), this exemption changes meaning
 * with it automatically, which is the point — a hand-duplicated filter
 * would instead silently drift and start exempting (or failing to exempt)
 * the wrong days.
 */
function scorePrimerFit(profile: UserProfile, mesocycle: MesocycleWeek[]): DimensionResult {
  const week1 = mesocycle.find(w => w.week_number === 1)
  const deductions: Deduction[] = []
  const violatedRules = new Set<string>()

  for (const day of week1?.days ?? []) {
    if (day.exercises.length === 0) continue
    const trackPatterns = primerPatternsForTrack(day.focus)
    if (trackPatterns.length === 0) continue // not a track this map knows (rest/off day) — nothing to check

    const primerEx = day.exercises.find(ex => ex.tier === 'tier_0_primer')
    if (!primerEx) {
      violatedRules.add('primer_absent')
      deductions.push({
        rule: 'primer_absent', day: day.day, weekNumber: 1,
        detail: `${day.day} (${day.focus}) has no primer exercise, though this track has a primer pool.`,
      })
      continue
    }

    const entry = dbEntry(primerEx.name)
    const affinity = entry?.primer_pattern_affinity ?? []
    const fits = affinity.some(p => trackPatterns.includes(p))
    if (!fits) {
      // Recovery constraint outranks time budget established the pattern
      // for this: a deliberate, correct outcome shouldn't score as a
      // failure. Here, the deliberate outcome is injury filtering doing
      // its job — if the SAME profile minus its own reported injuries
      // would have had a matching primer, this mismatch is injury-driven,
      // not a catalogue gap, and the fallback IS the correct, safe output.
      // Only exempt when there's an injury to blame it on; a profile with
      // no injuries at all can't have this excuse, so an empty
      // affinity pool for one of those is still a genuine gap.
      const injuryFree = { ...profile, injuries: [] }
      const noInjuryPool = getConstrainedPool(injuryFree, [])
      const noInjuryAffinityPrimers = getAffinityPrimerPool(noInjuryPool, trackPatterns)
      const isInjuryDriven = (profile.injuries?.length ?? 0) > 0 && noInjuryAffinityPrimers.length > 0

      if (isInjuryDriven) continue

      violatedRules.add('primer_pattern_mismatch')
      deductions.push({
        rule: 'primer_pattern_mismatch', day: day.day, weekNumber: 1,
        detail: `"${primerEx.name}" (affinity: ${affinity.join('/') || 'none'}) doesn't fit ${day.day}'s ${day.focus} patterns (${trackPatterns.join('/')}). Cause: the affinity-preferred primer pool was empty for this profile, so selection fell back to any eligible primer — this is a catalogue coverage gap for this profile/track combination, not a selection bug.`,
      })
    }
  }

  return { label: 'Primer fit', points: scoreFromViolatedRules(violatedRules.size), deductions }
}

/**
 * THE SAME LIFT IN ANOTHER WEEK OF THE BLOCK (19 Nov 2026). The main-lift rules line the weeks up by ROW: week 1's
 * main lift is on row 2, so rows 2 of weeks 2 to 4 are read as "the main lift". True of every plan the app writes
 * (measured: 0 of 74,304 main-lift days on 6,144 plans hold it on a different row inside a block), and false the
 * moment HE changes one week: move an exercise, add one above the main lift, take one out, and the row holds a
 * different lift. The rules then said "the main lift changed" and "its load is not progressing" about a lift that
 * was one row away, and his reorder card warned "the week stops covering everything it should" (the chat walk,
 * 18 Nov 2026, C5; measured: 189 of 216 one-row moves).
 * So: the lift on that row when it is the same lift, else that lift wherever it now sits on the day, else the row
 * as before (the lift really is gone, and the rules say so). On a plan as generated this returns the row, always.
 */
function sameLiftIn(day: WorkoutDay | undefined, row: number, name: string): Exercise | undefined {
  const at = day?.exercises[row]
  if (at?.name === name) return at
  return day?.exercises.find(ex => ex.name === name) ?? at
}

function scoreProgression(profile: UserProfile, mesocycle: MesocycleWeek[]): DimensionResult {
  const block1 = mesocycle.filter(w => w.block_number === 1).sort((a, b) => (a.week_in_block ?? 0) - (b.week_in_block ?? 0))
  const [w1, w2, w3, w4] = block1
  const deductions: Deduction[] = []
  const violatedRules = new Set<string>()
  const experience = profile.training_experience || 'novice'
  const ceiling = EXPERIENCE_RPE_CEILING[experience]
  // Every day's tier_1_primary (its flagship compound) now ramps load
  // regardless of the goal's progressionEmphasis — see exercise-plan.ts's
  // isMainCompound override. 'reps'/'maintain' policies (conditioning,
  // functional) still hold ACCESSORY weight flat and ramp reps instead, but
  // this check only ever looks at the tier_1_primary slot, which always
  // expects a real climb now.
  const expectsLoadRamp = true

  if (w1 && w2 && w3 && w4) {
    for (const day of w1.days) {
      const idx = day.exercises.findIndex(ex => ex.tier === 'tier_1_primary')
      if (idx === -1) continue
      const e1 = day.exercises[idx]
      const e2 = sameLiftIn(w2.days.find(d => d.day === day.day), idx, e1.name)
      const e3 = sameLiftIn(w3.days.find(d => d.day === day.day), idx, e1.name)
      const e4 = sameLiftIn(w4.days.find(d => d.day === day.day), idx, e1.name)
      if (!e2 || !e3 || !e4) continue

      if (e1.suggested_load_kg != null && e2.suggested_load_kg != null && e3.suggested_load_kg != null) {
        const [l1, l2, l3] = [e1.suggested_load_kg, e2.suggested_load_kg, e3.suggested_load_kg]

        // The equipment floor this main lift is loaded on — an empty bar,
        // the lightest dumbbell pair, a stack's bottom pin. Below this,
        // there is nowhere lower for a load number to go, so neither
        // "deload isn't light enough" nor "calibration isn't conservative
        // enough" are meaningful complaints on their own.
        const mainEntry = dbEntry(e4.name)
        const floor = mainEntry ? getEquipmentFloorKg(mainEntry) : 0

        // Same reasoning applies to "not progressing": since the C0
        // calibration-conservatism fix, an unverified beginner/novice lift
        // whose true standards estimate sits near the equipment floor can
        // have its week 1/2/3 estimates (0.55/0.65/0.75 of standard) all
        // round down to that same floor — e.g. an empty 20kg barbell row
        // for three straight weeks. That's the engine correctly refusing to
        // invent a heavier number than the lift needs, not stalled
        // progression; only flag flat/decreasing load when there was
        // somewhere for it to actually go.
        const pinnedAtFloor = l1 <= floor && l2 <= floor && l3 <= floor
        // A TESTING-WEEK MAIN LIFT WITH THE CALIBRATION RAMP (B5g, 12 Dec 2026; calibration-ramp.ts) is printed at the
        // estimate on purpose: the ramp in the session and set 1's answer are its margin, not a discount, so it is not
        // "not conservative"; and unlogged it holds at the estimate (his 3 Dec rule) while its reps climb, until set 1
        // rewrites weeks 2-3 from what he lifted, so a flat printed load there is not a stall. Both counts before
        // 12 Dec 2026 are NOT comparable.
        const ramped = e1.calibration_ramp === 'first'
        if (expectsLoadRamp && !pinnedAtFloor && !ramped && !(l1 <= l2 && l2 <= l3 && l3 > l1)) {
          violatedRules.add('load_not_progressing')
          deductions.push({
            rule: 'load_not_progressing', day: day.day, weekNumber: 1,
            detail: `${e1.name} load across loading weeks: ${l1} -> ${l2} -> ${l3}`,
            expected: 'non-decreasing with a real increase', actual: `${l1}->${l2}->${l3}`,
          })
        }

        if (e4.suggested_load_kg != null && e4.suggested_load_kg > l3 * 0.8) {
          // Exempt only when the load genuinely can't drop further (at the
          // floor) AND the engine still reduced something — the bar-floor
          // deload path (generateMesocycle) cuts sets first, then reps once
          // sets themselves are already at their 2-set floor (a low-volume
          // novice/beginner block can hit that floor well before deload
          // week even arrives). A plan that left load at the floor AND left
          // both sets and reps untouched is still a real deload failure.
          const atFloor = e4.suggested_load_kg <= floor
          const repsHigh3 = parseRepsHigh(e3.reps)
          const repsHigh4 = parseRepsHigh(e4.reps)
          const repsReduced = repsHigh3 != null && repsHigh4 != null && repsHigh4 < repsHigh3
          const volumeReduced = e4.sets < e3.sets || repsReduced
          if (!(atFloor && volumeReduced)) {
            violatedRules.add('deload_too_heavy')
            deductions.push({
              rule: 'deload_too_heavy', day: day.day, weekNumber: 4,
              detail: `${e4.name} deload (${e4.suggested_load_kg}kg) exceeds 80% of week 3 (${l3}kg)`,
              expected: `<= ${(l3 * 0.8).toFixed(1)}kg`, actual: `${e4.suggested_load_kg}kg`,
            })
          }
        }
        // Threshold recalibrated for the C0 calibration-conservatism round
        // (load-prescription.ts): a flat 0.85x MULTIPLIER on the standards
        // estimate produced near-max first-session loads for self-reported
        // "advanced" trainees with no verified numbers (up to 130kg on a
        // first-ever deadlift) — it's now tiered by training_experience
        // (0.55 beginner/novice, 0.50 intermediate, 0.45 advanced) when the
        // load is unverified, and unchanged (~0.85-0.9) when it's anchored
        // to a known working weight. Weeks 2-3 of block 1, when still
        // unverified, no longer carry the calibrated baseline forward with
        // small fixed-kg increments — they step up from a FRESH standards
        // estimate at 65%/75%, so l1/l3 lands well under this 0.97 ceiling
        // (roughly 0.45-0.55 divided by 0.75) for any unverified profile.
        // Known-weight-anchored lifts keep the old baseline-plus-increment
        // path, so l1/l3 for those can still sit close to 1.0 on a heavy
        // lift — which is exactly why this check only fires when the ratio
        // is suspiciously close to 1 (>0.97), not merely high.
        if (expectsLoadRamp && w1.isCalibrationWeek && !ramped && l3 > floor && l1 > l3 * 0.97) {
          violatedRules.add('calibration_not_conservative')
          deductions.push({
            rule: 'calibration_not_conservative', day: day.day, weekNumber: 1,
            detail: `Calibration week load (${l1}kg) is not conservative relative to week 3 (${l3}kg)`,
          })
        }
      }

      if (!(e2.sets <= e1.sets && e3.sets <= e2.sets)) {
        violatedRules.add('sets_not_flat')
        deductions.push({
          rule: 'sets_not_flat', day: day.day, weekNumber: 1,
          detail: `${e1.name} sets across loading weeks: ${e1.sets} -> ${e2.sets} -> ${e3.sets}`,
        })
      }

      for (const [wk, ex] of [[1, e1], [2, e2], [3, e3]] as const) {
        const rpeHigh = parseRpeHigh(ex.intensity)
        if (rpeHigh != null && rpeHigh > ceiling) {
          violatedRules.add('rpe_over_ceiling')
          deductions.push({
            rule: 'rpe_over_ceiling', day: day.day, weekNumber: wk,
            detail: `${ex.name} intensity "${ex.intensity}" exceeds the ${experience} ceiling of RPE ${ceiling}`,
          })
        }
      }
    }
  }

  // Frozen week, checked across EVERY block and EVERY consecutive non-deload
  // week pair (w1->w2, w2->w3) for EVERY exercise, not just block 1's main
  // lift at the w1-vs-w3 distance — "no two consecutive non-deload weeks
  // identical in both load and reps for any exercise" is the capability
  // round's own literal rubric requirement. Skipped when the exercise NAME
  // changed between the two weeks (an accessory rotation mid-block is a
  // deliberate variety mechanism, not a frozen-week failure — there's no
  // meaningful "same load, same reps" comparison across two different
  // exercises).
  for (let block = 1; block <= 4; block++) {
    const blockWeeks = mesocycle
      .filter(w => w.block_number === block)
      .sort((a, b) => (a.week_in_block ?? 0) - (b.week_in_block ?? 0))
    const pairs: [MesocycleWeek | undefined, MesocycleWeek | undefined][] = [
      [blockWeeks[0], blockWeeks[1]], [blockWeeks[1], blockWeeks[2]],
    ]
    for (const [wa, wb] of pairs) {
      if (!wa || !wb || wa.is_deload || wb.is_deload) continue
      for (const dayA of wa.days) {
        const dayB = wb.days.find(d => d.day === dayA.day)
        if (!dayB) continue
        dayA.exercises.forEach((exA, i) => {
          const exB = dayB.exercises[i]
          if (!exB || exB.name !== exA.name) return
          // Primers are fixed by design (2 sets, reps '5', no load) — a
          // warm-up movement isn't a progression target, so it never
          // ramping isn't a "nothing is progressing" failure. Steady-state
          // cardio (Elliptical) is the same shape for the same reason: one
          // continuous block has nothing to ramp week-to-week within a
          // block — its progression lever, if any, is a longer-term
          // question (see stepIntervalSeconds' doc comment for why this is
          // deliberately out of scope), not a per-week one this rule can
          // meaningfully judge.
          if (exA.tier === 'tier_0_primer' || exA.prescription_type === 'steady_state') return
          const loadFrozen = exA.suggested_load_kg == null
            ? exB.suggested_load_kg == null
            : exA.suggested_load_kg === exB.suggested_load_kg
          if (loadFrozen && exA.reps === exB.reps) {
            violatedRules.add('frozen_week')
            deductions.push({
              rule: 'frozen_week', day: dayA.day, weekNumber: wa.week_number,
              detail: `${exA.name}: load and reps both unchanged from week ${wa.week_number} to week ${wb.week_number} (${exA.reps} @ ${exA.suggested_load_kg ?? 'bodyweight'}) — only the RPE label differs`,
            })
          }
        })
      }
    }
  }

  // Every week must carry a progression note explaining what's different —
  // trivially true by construction now (buildProgressionNote in
  // exercise-plan.ts runs unconditionally), kept here as a regression guard.
  for (const week of mesocycle) {
    if (!week.coach_note || week.coach_note.trim().length === 0) {
      violatedRules.add('missing_progression_note')
      deductions.push({
        rule: 'missing_progression_note', weekNumber: week.week_number,
        detail: `Week ${week.week_number} has no coach note explaining what's progressing`,
      })
    }
  }

  return { label: 'Progression', points: scoreFromViolatedRules(violatedRules.size), deductions }
}

// ---------------------------------------------------------------------------
// 4. Selection
// ---------------------------------------------------------------------------

const PUSH_PATTERNS = new Set(['push'])
const PULL_PATTERNS = new Set(['pull'])

function scoreSelection(profile: UserProfile, mesocycle: MesocycleWeek[], exclusions: string[] = [], skipConsistency = false): DimensionResult {
  const block1 = mesocycle.filter(w => w.block_number === 1).sort((a, b) => (a.week_in_block ?? 0) - (b.week_in_block ?? 0))
  const [w1, w2, w3] = block1
  const week1 = mesocycle.find(w => w.week_number === 1)
  const deductions: Deduction[] = []
  const violatedRules = new Set<string>()

  if (w1 && w2 && w3) {
    for (const day of w1.days) {
      const mainIdx = day.exercises.findIndex(ex => ex.tier === 'tier_1_primary')
      if (mainIdx === -1) continue
      const name1 = day.exercises[mainIdx].name
      const name2 = sameLiftIn(w2.days.find(d => d.day === day.day), mainIdx, name1)?.name
      const name3 = sameLiftIn(w3.days.find(d => d.day === day.day), mainIdx, name1)?.name
      if (name2 !== name1 || name3 !== name1) {
        violatedRules.add('main_lift_changed_within_block')
        deductions.push({
          rule: 'main_lift_changed_within_block', day: day.day, weekNumber: 1,
          detail: `Main lift changed within block 1: ${name1} / ${name2} / ${name3}`,
        })
      }
    }

    // THE SAME EXERCISE ALL BLOCK, AND THE MAIN LIFTS FOR THE WHOLE PLAN (his ruling 16 Nov 2026, "All three as you
    // suggest"; docs/plans/exercise-consistency.md). This REPLACED 'accessory_never_rotates', which took points off a
    // plan whose accessories did NOT change at week 3: the score now rewards the opposite, so Selection scores from
    // before 16 Nov 2026 are not comparable.
    // (1) No exercise changes name inside any block, on the same day and slot, week to week.
    // A PERSON'S OWN EDIT is not a plan that rotates: "just today" swaps one week by design, and a swap he asked for is
    // never marked down for changing what he asked to change (skipConsistency, the trade-off engine's option).
    const byNumber = new Map(mesocycle.map(w => [w.week_number, w]))
    let changedInBlock: string | null = null
    if (!skipConsistency) for (const w of mesocycle) {
      const prev = byNumber.get(w.week_number - 1)
      if (!prev || prev.block_number !== w.block_number) continue
      for (const day of w.days) {
        const pd = prev.days.find(d => d.day === day.day)
        if (!pd) continue
        day.exercises.forEach((ex, i) => {
          const before = pd.exercises[i]?.name
          if (!changedInBlock && before && before !== ex.name) changedInBlock = `${day.day} week ${w.week_number}: ${before} -> ${ex.name}`
        })
      }
    }
    if (changedInBlock) {
      violatedRules.add('exercise_changed_within_block')
      deductions.push({ rule: 'exercise_changed_within_block', detail: `An exercise changed inside a block: ${changedInBlock}` })
    }
    // (2) Each day's main lift is the same in the first week of every block, OR the close variation its level schedules
    // for that block (B5, the rulebook's Decision 2, main-lift-variation.ts). Counts of this rule before 12 Dec 2026 are
    // not comparable for novice and above.
    const firstWeeks = mesocycle.filter(w => (w.week_in_block ?? 1) === 1).sort((a, b) => a.week_number - b.week_number)
    let mainChanged: string | null = null
    if (week1 && !skipConsistency) for (const day of week1.days) {
      const main = day.exercises.find(ex => ex.tier === 'tier_1_primary')?.name
      if (!main) continue
      for (const fw of firstWeeks) {
        const other = fw.days.find(d => d.day === day.day)?.exercises.find(ex => ex.tier === 'tier_1_primary')?.name
        const scheduled = blockTakesVariation(profile.training_experience, (fw.block_number ?? 1) - 1) && (MAIN_LIFT_VARIATIONS[main] ?? []).includes(other ?? '')
        if (!mainChanged && other && other !== main && !scheduled) mainChanged = `${day.day}: ${main} -> ${other} in week ${fw.week_number}`
      }
    }
    if (mainChanged) {
      violatedRules.add('main_lift_changed_between_blocks')
      deductions.push({ rule: 'main_lift_changed_between_blocks', detail: `A main lift changed at a new block: ${mainChanged}` })
    }
  }

  // Two same-family exercises are the SAME movement wearing a grip/stance
  // modifier (Lat Pulldown -> Close-Grip Lat Pulldown) only when they share
  // BOTH the movement plane (angle_vector) and the implement (overlapping
  // equipment tags) — that's the one case where pairing them in a session
  // is redundant, not variety. A different plane (Barbell Curls, vertical ->
  // Incline Dumbbell Curls, diagonal) or a different implement/resistance
  // profile (Cable Flyes' constant cable tension vs Pec Deck Machine's cam
  // curve; Deadlifts' straight bar vs Trap Bar Deadlift's altered leverage)
  // is normal programming variety even inside the same movement family and
  // the same substitution_group — sharing a plane or an implement alone
  // isn't enough on its own, both have to match. Equipment comparison uses
  // overlap rather than exact-array-equality or the coarser loadingMode()
  // bucket: 'cable machine' and 'machine' both collapse to loadingMode's
  // 'stack', which would wrongly treat Cable Flyes/Pec Deck as the same
  // implement; overlap correctly still treats a dual-tagged entry (Shrugs,
  // equipment ['barbell','dumbbells']) as the same implement as its
  // dumbbell-specific sibling (Dumbbell Shrugs) when it's actually done that
  // way, without conflating cable and machine resistance curves.
  // The definition lives in exercise-db (isGenuineDuplicate) since 9 Oct 2026,
  // because the selector's refill loop now refuses exactly what this rule
  // deducts for — one line, drawn in one place.

  for (const day of week1?.days ?? []) {
    const families = new Map<string, Exercise[]>()
    for (const ex of day.exercises) {
      const entry = dbEntry(ex.name)
      if (!entry) continue
      const family = getMovementFamily(entry)
      if (!families.has(family)) families.set(family, [])
      families.get(family)!.push(ex)
    }
    for (const [family, exs] of families) {
      if (exs.length <= 1) continue

      const entries = exs.map(e => dbEntry(e.name)!)
      for (let i = 0; i < exs.length; i++) {
        for (let j = i + 1; j < exs.length; j++) {
          if (!isGenuineDuplicate(entries[i], entries[j])) continue
          violatedRules.add('duplicate_movement_family')
          deductions.push({
            rule: 'duplicate_movement_family', day: day.day, weekNumber: 1,
            detail: `Movement family "${family}": "${exs[i].name}" and "${exs[j].name}" are the same movement (same plane, same implement) — not just variety`,
          })
        }
      }
    }
  }

  // Load coherence — regression guard mirroring enforceLoadCoherence's own
  // invariants (exercise-plan.ts), with deliberately looser thresholds than
  // the engine's own enforcement so plate-rounding at the boundary doesn't
  // flag a plan the engine already fixed.
  for (const day of week1?.days ?? []) {
    const mains = day.exercises.filter(ex => {
      const entry = dbEntry(ex.name)
      return entry && ex.suggested_load_kg != null && entry.mechanics_tier === 'tier1_compound' && !entry.unilateral
    })
    const flat = day.exercises.find(ex => {
      const entry = dbEntry(ex.name)
      return entry?.substitution_group === 'bench_press' && entry.angle_vector === 'horizontal' && ex.suggested_load_kg != null
    })
    for (const ex of day.exercises) {
      const entry = dbEntry(ex.name)
      if (!entry || ex.suggested_load_kg == null) continue

      if (entry.unilateral) {
        const pattern = entry.movement_pattern === 'horizontal_push' || entry.movement_pattern === 'vertical_push' ? 'push'
          : entry.movement_pattern === 'horizontal_pull' || entry.movement_pattern === 'vertical_pull' ? 'pull'
          : entry.movement_pattern === 'knee_dominant' || entry.movement_pattern === 'single_leg' ? 'squat'
          : entry.movement_pattern === 'hip_hinge' ? 'hinge' : null
        const main = pattern && mains.find(m => {
          const me = dbEntry(m.name)!.movement_pattern
          const mp = me === 'horizontal_push' || me === 'vertical_push' ? 'push'
            : me === 'horizontal_pull' || me === 'vertical_pull' ? 'pull'
            : me === 'knee_dominant' || me === 'single_leg' ? 'squat'
            : me === 'hip_hinge' ? 'hinge' : null
          return mp === pattern
        })
        // NOT WHEN THE LIFT ALREADY SITS AT THE LIGHTEST ITS IMPLEMENT GOES (26 Nov 2026). 31 of 34 firings on a
        // 999-plan sample were a beginner's Landmine Press at 20 kg beside a bench press at 20-22.5 kg: both are the
        // empty bar. The engine's own clamp asked for 13 kg and the bar cannot weigh less, so there was nothing the
        // generator could have prescribed lower, and on a landmine the hand holds about half the bar in any case.
        // A lift ABOVE its floor is still held to the 80%.
        const atItsFloor = ex.suggested_load_kg <= getEquipmentFloorKg(entry)
        if (main?.suggested_load_kg != null && !atItsFloor && ex.suggested_load_kg > main.suggested_load_kg * 0.8) {
          violatedRules.add('load_incoherent')
          deductions.push({
            rule: 'load_incoherent', day: day.day, weekNumber: 1,
            detail: `Unilateral "${ex.name}" (${ex.suggested_load_kg}kg) outweighs this day's bilateral main lift "${main.name}" (${main.suggested_load_kg}kg)`,
          })
        }
      }

      if (flat && entry.name !== flat.name && entry.substitution_group === 'bench_press' && entry.angle_vector === 'diagonal' && flat.suggested_load_kg != null) {
        if (ex.suggested_load_kg > flat.suggested_load_kg) {
          violatedRules.add('load_incoherent')
          deductions.push({
            rule: 'load_incoherent', day: day.day, weekNumber: 1,
            detail: `Incline press "${ex.name}" (${ex.suggested_load_kg}kg) exceeds flat press "${flat.name}" (${flat.suggested_load_kg}kg)`,
          })
        }
      }
    }

    const mainPress = mains.find(m => {
      const p = dbEntry(m.name)?.movement_pattern
      return p === 'horizontal_push' || p === 'vertical_push'
    })
    if (mainPress?.suggested_load_kg != null) {
      for (const ex of day.exercises) {
        const entry = dbEntry(ex.name)
        if (!entry || ex.suggested_load_kg == null) continue
        const isBoundedIsolation = entry.movement_pattern === 'isolation_bicep' || entry.movement_pattern === 'isolation_shoulder'
        if (isBoundedIsolation && ex.suggested_load_kg > mainPress.suggested_load_kg * 0.65) {
          violatedRules.add('load_incoherent')
          deductions.push({
            rule: 'load_incoherent', day: day.day, weekNumber: 1,
            detail: `"${ex.name}" (${ex.suggested_load_kg}kg) is not a sane fraction of this day's main press "${mainPress.name}" (${mainPress.suggested_load_kg}kg)`,
          })
        }
      }
    }
  }

  // Best tool for the job — a trainee with a cable stack and a rack should
  // not be handed a resistance band for a slot the better implement could
  // have filled. Before this check existed the harness was blind to it: the
  // reported full-gym Push day (band tricep kickback) and the Pull day two
  // days later (lat pulldown, cable row) scored IDENTICALLY here, so the
  // whole class of problem could regress with no signal at all.
  //
  // Deliberately asks "was a better implement genuinely available FOR THIS
  // SLOT", not "does a better implement exist somewhere" — the pool is the
  // profile's own equipment- AND injury-filtered pool, so a band that
  // survived because a shoulder ruled out every cable and barbell option
  // correctly scores clean. That is the same ordering guarantee the engine
  // relies on (filter first, prefer second) rather than a second opinion
  // about it.
  // NO DEFAULT, 21 Sep 2026. This used to fall back to 'full_gym' — the
  // STRICTEST tier this rule has — when equipment_access was absent, which is
  // backwards: ScoreContext's own convention (exercise-plan.ts) is that an
  // omitted equipment tier means the factor is OFF, not that the trainee is
  // assumed to own everything. A missing tier now skips this rule exactly
  // the way generation skips its own equipment_fit factor for one.
  const equipmentTier = equipmentTierFor(profile)
  if (equipmentTier && EQUIPMENT_QUALITY_TIERS.has(equipmentTier)) {
    // CLOSED 22 Sep 2026: this pool now takes the trainee's REAL exclusions,
    // threaded through scorePlan's ScoreOptions rather than hardcoded to
    // `[]`. Named as a gap the day before and closed the day after — a
    // trainee who has banned every loaded option in a pattern is no longer
    // scored down for the band the app correctly gave them. Every existing
    // caller that doesn't pass exclusions keeps identical behaviour (`[]`).
    const equipmentPool = getConstrainedPool(profile, exclusions)
    // EVERY WEEK, not just week 1. Selection happens once and the later weeks
    // rotate off it — but rotation had no equipment term at all until 8 Sep
    // 2026, so the weeks this rule could not see were exactly the ones where
    // the defect lived. Measured across the style grid that day: 310 picks
    // used improvised kit while a better peer sat in the same pool, and 309 of
    // them were in week 2 or later. This rule saw one of the 310.
    for (const week of mesocycle) {
    for (const day of week.days) {
      for (const ex of day.exercises) {
        const entry = dbEntry(ex.name)
        // Same exemptions the engine applies (rehab-indicated work, core) —
        // imported rather than restated so the harness can never start
        // penalising a pick the engine deliberately makes.
        // ONE DEFINITION, SHARED WITH THE ENGINE — 21 Sep 2026, Ashley's call.
        //
        // This used to restate the question inline, on `movement_pattern` and
        // with no test of whether the "better" peer could be loaded at all.
        // The engine's predicate moved to `substitution_group` plus a loadable
        // test, and leaving this one behind re-created the exact disagreement
        // the work existed to remove — pointing the other way: the engine
        // correctly kept a band lat pulldown and this rule went on calling it
        // a defect.
        //
        // *** THE COUNT THIS RULE PRODUCES IS NOT COMPARABLE ACROSS THIS
        // CHANGE. *** It now counts a narrower thing, so a drop is partly a
        // change of definition and not only better plans. Any before/after
        // quoting this rule must say which side of 21 Sep 2026 it came from.
        // AND NARROWED AGAIN, 26 Nov 2026 (not comparable across this date either): a band move that is a DIFFERENT
        // movement is right once every loadable equivalent is already on the same session (a sore shoulder leaves one
        // weighted triceps move; the band pushdown is then a real second movement). A copy of a loadable move, or one
        // taken while a loadable equivalent sat off the session, still fires. worseKitOnSession holds the rule.
        if (!entry || !worseKitOnSession(entry, equipmentPool, day.exercises.map(e => e.name))) continue
        violatedRules.add('worse_implement_than_available')
        deductions.push({
          rule: 'worse_implement_than_available', day: day.day, weekNumber: week.week_number,
          detail: `"${ex.name}" uses ${entry.equipment.join('/')} when this ${equipmentTier.replace(/_/g, ' ')} profile has a better-loading option for the same pattern and tier`,
        })
      }
    }
    }
  }

  let pushSets = 0
  let pullSets = 0
  let hasSquat = false
  let hasHinge = false
  for (const day of week1?.days ?? []) {
    for (const ex of day.exercises) {
      if (ex.movement_pattern && PUSH_PATTERNS.has(ex.movement_pattern)) pushSets += ex.sets
      if (ex.movement_pattern && PULL_PATTERNS.has(ex.movement_pattern)) pullSets += ex.sets
      if (ex.movement_pattern === 'squat') hasSquat = true
      if (ex.movement_pattern === 'hinge') hasHinge = true
    }
  }
  // Same exclusions as below, for the same reason: a week can only be
  // faulted for what its own equipment AND injuries AND bans could supply.
  const pool = getConstrainedPool(profile, exclusions)
  // PULL-HEAVY IS NOT A FLAW WHEN THERE WAS ONE PRESS TO BE HAD. Ashley's
  // ruling, 24 Sep 2026, from three options: don't count it — over keeping
  // the flag, and over cutting pulling to match. Measured that day: 366 of
  // the 397 pull-heavy plans on the grid had exactly one pressing exercise
  // left once injuries were applied (a wrist injury removes every push-up;
  // a sore shoulder most presses). The generator had already put that press
  // at its ceiling and every pull at its floor. CSCS basis: when pressing is
  // what hurts, pulling more than you press is the prescription, not the
  // defect. PUSH-heavy is still flagged whatever the pool — that is the
  // direction that costs a shoulder — and so is pull-heavy wherever a second
  // press existed. THIS CHANGED WHAT THE RULE MEASURES: counts from before
  // 24 Sep are not comparable.
  // The same question, asked through the same function, that stops the
  // generator's weekly pass trimming pulling on these plans (9 Oct 2026).
  const onePressLeft = pullHeavyIsPrescribed(profile, exclusions)
  if (pushSets > 0 && pullSets > 0) {
    const ratio = pushSets / pullSets
    const unavoidablyPullHeavy = ratio < 0.6 && onePressLeft
    if ((ratio < 0.6 || ratio > 1.6) && !unavoidablyPullHeavy) {
      violatedRules.add('push_pull_imbalance')
      deductions.push({
        rule: 'push_pull_imbalance', weekNumber: 1,
        detail: `Weekly push:pull set ratio is ${ratio.toFixed(2)} (push=${pushSets}, pull=${pullSets})`,
        expected: '0.6 - 1.6', actual: ratio.toFixed(2),
      })
    }
  }

  // Same exclusions as above, for the same reason: a week can only be
  // "missing" a pattern its own equipment AND injuries AND bans could
  // actually have supplied. (The pool itself is built above the push:pull
  // check, which asks the same question.)
  const poolHasSquat = pool.some(e => e.movement_pattern === 'knee_dominant' || e.movement_pattern === 'single_leg')
  const poolHasHinge = pool.some(e => e.movement_pattern === 'hip_hinge')
  const poolHasPush = pool.some(e => e.movement_pattern === 'horizontal_push' || e.movement_pattern === 'vertical_push')
  const poolHasPull = pool.some(e => e.movement_pattern === 'horizontal_pull' || e.movement_pattern === 'vertical_pull')
  if (poolHasSquat && !hasSquat) {
    violatedRules.add('missing_squat_pattern')
    deductions.push({ rule: 'missing_squat_pattern', weekNumber: 1, detail: 'No squat-pattern exercise anywhere in the week despite equipment allowing one' })
  }
  if (poolHasHinge && !hasHinge) {
    violatedRules.add('missing_hinge_pattern')
    deductions.push({ rule: 'missing_hinge_pattern', weekNumber: 1, detail: 'No hinge-pattern exercise anywhere in the week despite equipment allowing one' })
  }
  // THE WEEK'S LOWER-BODY MAIN LIFTS ALTERNATE SQUAT AND HINGE (the lead's 18 Nov rule; the QA walker, 11 Dec 2026: his
  // upper/lower week led two days with a squat and hinged only in an RDL accessory, and nothing here could see it, since
  // "a hinge somewhere in the week" was all this asked). Fires when two or more days lead with a lower-body main lift, all
  // of one pattern, while the pool held a main lift of the other. A NEW RULE, 11 Dec 2026: Selection scores before it are
  // not comparable on weeks it fires on.
  const lowerMains = (week1?.days ?? []).map(d => d.exercises.find(e => e.tier === 'tier_1_primary'))
    .map(e => (e ? getExerciseEntry(e.name)?.movement_pattern : undefined)).filter(p => p === 'knee_dominant' || p === 'hip_hinge')
  const poolMain = (p: string) => pool.some(e => e.mechanics_tier === 'tier1_compound' && e.movement_pattern === p)
  if (lowerMains.length >= 2 && poolMain('knee_dominant') && poolMain('hip_hinge') && new Set(lowerMains).size === 1) {
    violatedRules.add('lower_mains_not_alternated')
    deductions.push({ rule: 'lower_mains_not_alternated', weekNumber: 1, detail: `Every lower-body main lift this week is a ${lowerMains[0] === 'knee_dominant' ? 'squat' : 'hinge'} (${lowerMains.length} days) though the equipment allows the other` })
  }
  // EVERY BIG MUSCLE'S WEEK INSIDE ITS BAND (wave 2, 27 Dec 2026; the lead's CSCS design, weekly-volume.ts): the one ledger, every loading
  // week. One deduction a plan each way, naming the worst muscle, its figure and its week. Under the floor is not scored
  // where nothing he may do trains the muscle (floor 0), where low recovery holds the week's size, or where no lifting day
  // has room for another set. NEW: Selection scores before 27 Dec 2026 are not comparable.
  let volume: DimensionResult['volume']
  {
    const loading = mesocycle.filter(w => !w.is_deload && w.days.some(d => d.exercises.length > 0)), days = liftingDayCount(week1?.days ?? [])
    const band = volumeBand(profile, days, directMuscles(pool)), cap = sessionSetCap(profile, profile.training_experience || 'novice') ?? Infinity
    const most = getSessionMaximumSeconds(profile.session_duration_preference || '45-60')
    const full = (w: MesocycleWeek) => w.days.every(d => d.exercises.length === 0 || beginnerWorkingSets(d) >= cap || estimateRequiredDaySeconds(d) + 150 > most)
    const low = effectiveRecoveryCapacity(profile) === 'low'
    const under = low ? [] : volumeGaps(loading.filter(w => !full(w)), band), over = volumeExcess(loading, band)
    volume = { muscleWeeks: loading.length * BIG_MUSCLES.filter(m => band.floor[m] > 0).length, under: under.length, over: over.length }
    const say = (rule: string, g: VolumeGap | undefined, words: string) => { if (!g) return
      violatedRules.add(rule); deductions.push({ rule, weekNumber: g.week, detail: `${g.muscle} has ${g.sets} sets in week ${g.week}, ${words} ${g.floor}` }) }
    say('muscle_under_floor', [...under].sort((a, b) => (a.sets - a.floor) - (b.sets - b.floor))[0], 'under its')
    say('muscle_over_ceiling', [...over].sort((a, b) => b.sets - a.sets)[0], 'over its')
  }
  // A SHORT HYPERTROPHY WEEK FEEDS CHEST AND BACK, AND CARRIES AT MOST ONCE (the QA walker, 11 Dec 2026; CSCS, mine):
  // a 20-30 minute, four-day hypertrophy week had about 4 chest and 6 back working sets against 15 for legs, with carries
  // on two days, and nothing here could see it (push:pull compares the two upper sides, never legs). Flagged where chest
  // or back has under 1 set for every 2.5 leg sets though the pool holds a chest press and a pull; and, for any goal but
  // conditioning or functional, a week holding a carry on more than one day. Grid plans ask only the app's own split, so
  // test:lower-mains-alternate walks every split for both. NEW 11 Dec 2026: counts before it do not exist.
  {
    const fine = (name: string) => getExerciseEntry(name)?.movement_pattern
    const CHEST = new Set(['horizontal_push', 'isolation_chest']), BACK = new Set(['horizontal_pull', 'vertical_pull'])
    const LEGS = new Set(['knee_dominant', 'hip_hinge', 'single_leg', 'isolation_quad', 'isolation_hamstring', 'isolation_calf', 'isolation_glute', 'isolation_hip'])
    let chest = 0, back = 0, legs = 0, carryDays = 0
    for (const day of week1?.days ?? []) {
      let carry = false
      for (const ex of day.exercises) {
        if (ex.tier === 'tier_0_primer') continue
        const p = fine(ex.name)
        if (!p) continue
        if (CHEST.has(p)) chest += ex.sets
        else if (BACK.has(p)) back += ex.sets
        else if (LEGS.has(p)) legs += ex.sets
        if (p === 'carry') carry = true
      }
      if (carry) carryDays++
    }
    const poolHas = (set: Set<string>) => pool.some(e => e.mechanics_tier !== 'primer' && set.has(e.movement_pattern))
    if (profile.fitness_goal === 'hypertrophy' && profile.session_duration_preference === '20-30' && poolHas(CHEST) && poolHas(BACK) &&
        Math.min(chest, back) * 2.5 < legs) {
      violatedRules.add('short_hypertrophy_upper_starved')
      deductions.push({ rule: 'short_hypertrophy_upper_starved', weekNumber: 1, detail: `A short hypertrophy week holds ${chest} chest and ${back} back sets against ${legs} for legs` })
    }
    // COMBAT STYLE ASKS FOR CARRIES ITSELF (its requiresPatterns: grip and trunk for a fighter), so it may carry on
    // COMBAT_CARRY_DAYS a week (B5, 12 Dec 2026, CSCS: the lead's open question answered; it had been exempt, and four
    // carry days on a muscle or fat-loss goal went unflagged). Counts of this rule before 12 Dec are not comparable for
    // combat plans.
    const allowedCarryDays = profile.training_style === 'combat' ? COMBAT_CARRY_DAYS : 1
    // ...and a fighter's two days hold on EVERY goal (P1, 20 Dec 2026): counts of this rule for combat conditioning and
    // functional plans before 20 Dec are not comparable (they were exempt).
    if ((profile.training_style === 'combat' || (profile.fitness_goal !== 'conditioning' && profile.fitness_goal !== 'functional')) && carryDays > allowedCarryDays) {
      violatedRules.add('carries_more_than_goal_needs')
      deductions.push({ rule: 'carries_more_than_goal_needs', weekNumber: 1, detail: `Carries on ${carryDays} days of a ${String(profile.fitness_goal).replace('_', ' ')} week (at most ${allowedCarryDays === 1 ? 'one' : allowedCarryDays})` })
    }
  }
  // The push:pull ratio check above only fires when BOTH sides are nonzero
  // — a week with zero pull work (pushSets>0, pullSets===0) would otherwise
  // pass silently instead of failing the ratio it can't even compute.
  if (poolHasPush && pushSets === 0) {
    violatedRules.add('missing_push_pattern')
    deductions.push({ rule: 'missing_push_pattern', weekNumber: 1, detail: 'No push-pattern exercise anywhere in the week despite equipment allowing one' })
  }
  if (poolHasPull && pullSets === 0) {
    violatedRules.add('missing_pull_pattern')
    deductions.push({ rule: 'missing_pull_pattern', weekNumber: 1, detail: 'No pull-pattern exercise anywhere in the week despite equipment allowing one' })
  }

  // Same-muscle-group accessories should stay in the same ballpark across
  // the week — a 26kg curl next to a 2kg shrug in the same week was a
  // direct review finding.
  //
  // suggested_load_kg is not one consistent unit across exercises: a
  // 'per_hand'/'single_side' entry (any 'dumbbells'-mode exercise, or a
  // single-implement one carried unilaterally — see labelModeForEntry,
  // load-prescription.ts) stores HALF of what a 'total' entry (barbell,
  // stack) would for equivalent effort, by design — that's the correct,
  // honest gym-floor convention ("12kg dumbbells" means 12kg per hand, not
  // 24kg total), not an inconsistency to fix at the load-prescription
  // layer. Comparing those raw numbers directly is comparing different
  // units: a genuinely coherent "20kg barbell curl / 10kg-per-hand
  // dumbbell curl" pair reads as a 2x spread before normalizing back to a
  // common basis. normalizedKg puts every entry on the SAME 'total' basis
  // before the spread check runs; the detail message still reports the
  // real, un-normalized numbers a user would actually see on their plan.
  // shoulder_isolation split (queue-clearing round): 'isolation_shoulder'
  // used to collapse into ONE coherence bucket regardless of which shoulder
  // exercise it was — but the only two movements that pattern actually
  // covers today are Lateral/Cable Lateral Raises (substitution_group
  // 'lateral_delt') and Shrugs/Dumbbell Shrugs ('shrug'), and a shrug is
  // structurally loaded 5-10x heavier than a lateral raise for the same
  // trainee — every week both appeared together was a guaranteed
  // load_incoherent false positive, not a real coherence problem. Keying on
  // substitution_group (already a finer distinction the data carries, just
  // discarded by movement_pattern alone) splits them into their own
  // buckets. Not extended to the other five isolation patterns here —
  // scoped to the one bucket that was actually measured and proposed.
  const coherenceGroups = new Map<string, { name: string; kg: number; normalizedKg: number }[]>()
  const coherenceGroupOf = (entry: ExerciseEntry): string | null => {
    const p = entry.movement_pattern
    if (p === 'isolation_bicep') return 'bicep'
    if (p === 'isolation_tricep') return 'tricep'
    if (p === 'isolation_shoulder') return 'lateral_delt'
    // Shrugs are 'isolation_trap' (4 Dec 2026: the 'shrug' substitution-group test above was dead), as in exercise-plan.ts.
    if (p === 'isolation_trap') return 'shrug'
    if (p === 'isolation_quad') return 'quad_isolation'
    if (p === 'isolation_hamstring') return 'hamstring_isolation'
    // Mirrors exercise-plan.ts's coherenceGroup: a bodyweight-anchored
    // single-leg calf raise (single_leg_calf) is not comparable to a machine
    // calf raise even after the per-side x2 below — 24kg normalised against a
    // 70kg stack is the anchor difference, not an incoherence.
    if (p === 'isolation_calf') return categorize(entry) === 'single_leg_calf' ? 'calf_single_leg' : 'calf_isolation'
    return null
  }
  for (const day of week1?.days ?? []) {
    for (const ex of day.exercises) {
      const entry = dbEntry(ex.name)
      if (!entry || ex.suggested_load_kg == null) continue
      const group = coherenceGroupOf(entry)
      if (!group) continue
      if (!coherenceGroups.has(group)) coherenceGroups.set(group, [])
      // At the parent's price too (4 Dec 2026, as exercise-plan.ts's coherence pass): a kickback is half an extension.
      const normalizedKg = (labelModeForEntry(entry) !== 'total' ? ex.suggested_load_kg * 2 : ex.suggested_load_kg) / (entry.price_fraction ?? 1) / pairPriceFactor(entry)
      coherenceGroups.get(group)!.push({ name: ex.name, kg: ex.suggested_load_kg, normalizedKg })
    }
  }
  for (const [group, items] of coherenceGroups) {
    if (items.length < 2) continue
    const min = Math.min(...items.map(i => i.normalizedKg))
    const max = Math.max(...items.map(i => i.normalizedKg))
    if (min > 0 && max / min > 2.5) {
      violatedRules.add('load_incoherent')
      deductions.push({
        rule: 'load_incoherent', weekNumber: 1,
        detail: `"${group}" load spread this week is ${min}kg-${max}kg normalized (${items.map(i => `${i.name}=${i.kg}kg`).join(', ')})`,
      })
    }
  }

  return { label: 'Selection', points: scoreFromViolatedRules(violatedRules.size), deductions, volume }
}

// ---------------------------------------------------------------------------
// 5. Goal alignment
// ---------------------------------------------------------------------------

function countMainCompoundSlots(week: MesocycleWeek | undefined): number {
  if (!week) return 0
  let count = 0
  for (const day of week.days) {
    for (const ex of day.exercises) {
      if (ex.tier === 'tier_1_primary') count++
    }
  }
  return count
}

// WORKING SETS ONLY (26 Nov 2026). This summed every row, so the warm-up primers, rehab drills and conditioning rounds
// (the same in a low-recovery and a high-recovery plan, by design: recovery scales the WORK) sat in both totals and
// pulled the ratio toward 1. A beginner's week of 43 working sets against 58 (0.74, inside the bar) read "53 against
// 66" (0.80, a failure). THIS CHANGES WHAT THE RULE MEASURES: recovery_volume_not_reduced counts before 26 Nov 2026
// are not comparable.
function sumWeeklySets(week: MesocycleWeek | undefined): number {
  if (!week) return 0
  return week.days.reduce((sum, day) => sum + beginnerWorkingSets(day), 0)
}

/**
 * Generates a comparison mesocycle for a profile variant (different goal or
 * recovery_capacity, everything else identical) — reseeded from its own
 * deterministic key so the comparison plan is itself reproducible, without
 * disturbing the caller's own seeded sequence (the plan being scored has
 * already finished generating by the time this runs).
 */
function generateComparisonMesocycle(profile: UserProfile, seedKey: string): MesocycleWeek[] {
  setRandomSource(seededRngFromKey(seedKey))
  const meso = generateMesocycle(profile)
  resetRandomSource()
  return meso
}

function scoreGoalAlignment(profile: UserProfile, mesocycle: MesocycleWeek[], comboKey: string, opts?: ScoreOptions): DimensionResult {
  const goal = profile.fitness_goal
  const policy = getGoalPolicy(goal)
  const deductions: Deduction[] = []
  type Check = { pass: boolean; detail?: Deduction }
  const checks: Check[] = []
  const skipComparisons = opts?.skipComparisons === true

  // Conditioning frequency vs conditioning_preference — always applicable.
  // Excludes duration-filler notes (applyDurationFiller in exercise-plan.ts,
  // is_filler: true): those exist to fill a day that ran short on time, not
  // to satisfy the goal's weekly conditioning-frequency target, and counting
  // them here would inflate the count for anyone whose conditioning
  // preference expected fewer (or zero) sessions.
  const week1 = mesocycle.find(w => w.week_number === 1)
  const actualConditioningDays = week1?.days.filter(d => d.conditioning_note && !d.recommendedCardio?.is_filler).length ?? 0
  // THE DOSE A BEGINNER OR LOW RECOVERY IS ALLOWED (26 Nov 2026). Two rules cap it and the expectation ignored both, so
  // the rule fired on 520 of 9,216 plans that were built as decided: none on a rest day for a beginner or low recovery
  // (his ruling "B", 14 Nov), so never more than the training days; and in a 20-30 or 30-45 minute session, one short
  // session of its own and no more (CSCS, 22 Nov, the persona audit's C10). Stated here independently of the
  // generator, which is the point of a scorer: a beginner given none at all still fails.
  const cautious = profile.training_experience === 'beginner' || effectiveRecoveryCapacity(profile) === 'low'
  const shortSession = profile.session_duration_preference === '20-30' || profile.session_duration_preference === '30-45'
  const trainingDayCount = week1?.days.filter(d => d.exercises.length > 0).length ?? 0
  const expectedFrequency = Math.min(resolveConditioningFrequency(policy, profile.conditioning_preference), cautious ? trainingDayCount : Infinity)
  // In a short session a heavy day takes none after lifting, and one session of its own is the least that counts;
  // a light day still takes its own (so the week may hold more), which is why this is a floor and not a new target.
  const leastAllowed = cautious && shortSession ? Math.min(1, Math.max(0, expectedFrequency - 1)) : expectedFrequency - 1
  const conditioningOk = actualConditioningDays >= leastAllowed && actualConditioningDays <= expectedFrequency + 1
  checks.push({
    pass: conditioningOk,
    detail: conditioningOk ? undefined : {
      rule: 'conditioning_frequency_mismatch', weekNumber: 1,
      detail: `${actualConditioningDays} conditioning day(s) vs ~${expectedFrequency.toFixed(1)} expected for conditioning_preference="${profile.conditioning_preference}"`,
      expected: expectedFrequency.toFixed(1), actual: String(actualConditioningDays),
    },
  })

  // conditioning/fat_loss: conditioning is the goal (or a major lever) for
  // these two, so at least one conditioning entry must be a real
  // prescription — a duration attached — not a bare activity label like
  // "Zone 2 Aerobic Base" with nothing else. Every conditioning_note this
  // engine writes now includes one; this is a regression guard.
  if (goal === 'conditioning' || goal === 'fat_loss') {
    const conditioningEntries = week1?.days.filter(d => d.conditioning_note && !d.recommendedCardio?.is_filler) ?? []
    const anyStructured = conditioningEntries.some(d => /\d+\s*min/.test(d.conditioning_note ?? ''))
    checks.push({
      pass: conditioningEntries.length === 0 || anyStructured,
      detail: conditioningEntries.length === 0 || anyStructured ? undefined : {
        rule: 'conditioning_prescription_vague', weekNumber: 1,
        detail: `Conditioning entries exist but none specify a duration — "${conditioningEntries[0]?.conditioning_note}" is a label, not a prescription`,
      },
    })
  }

  // fat_loss: same main-compound structure and >=85% of hypertrophy's load.
  if (goal === 'fat_loss' && !skipComparisons) {
    const hypertrophyProfile: UserProfile = { ...profile, fitness_goal: 'hypertrophy' }
    const hypertrophyMeso = generateComparisonMesocycle(hypertrophyProfile, `${comboKey}::hypertrophy-compare`)
    const hyWeek1 = hypertrophyMeso.find(w => w.week_number === 1)

    const fatLossMainSlots = countMainCompoundSlots(week1)
    const hyMainSlots = countMainCompoundSlots(hyWeek1)
    const structureOk = fatLossMainSlots >= hyMainSlots
    checks.push({
      pass: structureOk,
      detail: structureOk ? undefined : {
        rule: 'fat_loss_structure_reduced', weekNumber: 1,
        detail: `fat_loss has fewer main-compound slots (${fatLossMainSlots}) than hypertrophy (${hyMainSlots})`,
      },
    })

    const flMain = week1?.days.flatMap(d => d.exercises).find(e => e.tier === 'tier_1_primary' && e.suggested_load_kg != null)
    const hyMain = hyWeek1?.days.flatMap(d => d.exercises).find(e => e.tier === 'tier_1_primary' && e.suggested_load_kg != null)
    if (flMain && hyMain && hyMain.suggested_load_kg) {
      const loadOk = (flMain.suggested_load_kg ?? 0) >= 0.85 * hyMain.suggested_load_kg
      checks.push({
        pass: loadOk,
        detail: loadOk ? undefined : {
          rule: 'fat_loss_load_too_low', weekNumber: 1,
          detail: `fat_loss main lift load (${flMain.suggested_load_kg}kg) is below 85% of hypertrophy's (${hyMain.suggested_load_kg}kg)`,
          expected: `>= ${(hyMain.suggested_load_kg * 0.85).toFixed(1)}kg`, actual: `${flMain.suggested_load_kg}kg`,
        },
      })
    }
  }

  // conditioning goal: no power/max-strength phases.
  if (goal === 'conditioning') {
    const noHeavyPhases = mesocycle.every(w => w.phase_label !== 'Maximal Strength' && w.phase_label !== 'Power & Expression')
    checks.push({
      pass: noHeavyPhases,
      detail: noHeavyPhases ? undefined : {
        rule: 'conditioning_has_heavy_phase', weekNumber: 1,
        detail: `conditioning goal reached a max-strength/power phase: ${[...new Set(mesocycle.map(w => w.phase_label))].join(', ')}`,
      },
    })
  }

  // low recovery_capacity: fewer weekly sets than an otherwise identical
  // high-recovery profile, by the generator's own ratio (less 2 points).
  if (profile.recovery_capacity === 'low' && !skipComparisons) {
    const highProfile: UserProfile = { ...profile, recovery_capacity: 'high' }
    const highMeso = generateComparisonMesocycle(highProfile, `${comboKey}::high-recovery-compare`)
    const lowSets = sumWeeklySets(week1)
    const highSets = sumWeeklySets(highMeso.find(w => w.week_number === 1))
    // The comparison varies the STATED answer; the generator applies the
    // EFFECTIVE one. With a load-bearing second sport (a HARD one since 11 Dec
    // 2026, concurrent-activity.ts activityCountsAsLoad) "high" is built as
    // moderate and "low" stays low, so the expected gap is between those two
    // effective tiers — not the raw low/high gap the profile names suggest.
    const expectedRatio = RECOVERY_SET_MULTIPLIER[effectiveRecoveryCapacity(profile)] / RECOVERY_SET_MULTIPLIER[effectiveRecoveryCapacity(highProfile)]
    const recoveryOk = highSets > 0 && lowSets <= highSets * (expectedRatio + 0.02)
    checks.push({
      pass: recoveryOk,
      detail: recoveryOk ? undefined : {
        rule: 'recovery_volume_not_reduced', weekNumber: 1,
        // THE THRESHOLD PRINTED IS THE ONE COMPARED (26 Nov 2026). It said ">=15%" whatever the bar was, and the bar is
        // 23% with no second sport (0.75 + 0.02), so "60 not >=15% below 74" read as a scorer that could not subtract.
        detail: `low recovery_capacity weekly sets (${lowSets}) not >=${Math.round((1 - expectedRatio - 0.02) * 100)}% below high (${highSets})`,
      },
    })
  }

  for (const check of checks) {
    if (!check.pass && check.detail) deductions.push(check.detail)
  }
  const passedFraction = checks.length > 0 ? checks.filter(c => c.pass).length / checks.length : 1
  const points = Math.round(passedFraction * DIMENSION_MAX * 10) / 10

  return { label: 'Goal alignment', points, deductions }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

/**
 * THE ONE OPTION, AND IT EXISTS FOR ONE MEASURED REASON.
 *
 * `scoreGoalAlignment` has two checks that regenerate a WHOLE comparison
 * mesocycle for a DIFFERENT profile — a hypertrophy version of this person
 * (fat_loss) and a high-recovery version (low recovery) — to prove the
 * generator differentiated them. Measured 14 Sep 2026 on this machine:
 *
 *   hypertrophy / moderate recovery    12 ms     (no comparison runs)
 *   conditioning / high recovery       12 ms     (no comparison runs)
 *   functional / low recovery         314 ms     (one comparison)
 *   fat_loss / low recovery           475 ms     (two comparisons)
 *
 * The trade-off engine scores an edit BEFORE and AFTER, so a fat-loss trainee
 * with low recovery would pay ~950 ms on a dev box — call it two to three
 * seconds on a phone — every time a confirm card is built. That is not a card
 * anyone waits for.
 *
 * So `skipComparisons` drops exactly those two checks and nothing else. It is
 * an OPTION on the one scorer rather than a second cheaper copy, because a
 * rule with two implementations has two behaviours — the defect this codebase
 * keeps finding.
 *
 * WHAT IT COSTS, STATED PLAINLY: a score computed with this option is NOT
 * comparable to the 7.2 floor `test:quality` holds generated plans to, because
 * the denominator inside goalAlignment changes. Callers must use it for
 * BEFORE/AFTER DELTAS ONLY, never as an absolute. `test:edit-tradeoff` pins
 * both halves of that: the cheap path agrees with the full path on every
 * dimension it keeps, and the engine never compares an absolute against a
 * floor.
 */
export interface ScoreOptions {
  /**
   * Skip the two checks that regenerate a comparison plan for a different
   * profile. Deltas only — see the note above.
   */
  skipComparisons?: boolean
  /**
   * Skip the two "same exercises all block, same main lifts all plan" rules (his ruling 16 Nov 2026). Those judge a
   * GENERATED plan; a swap or removal he asks for changes an exercise by definition, and the trade-off engine must not
   * call that a cost. Deltas only, like skipComparisons.
   */
  skipConsistency?: boolean
  /**
   * The trainee's own banned exercises — ADDED 22 Sep 2026. Every peer pool
   * scoreSelection builds used to hardcode `[]` here, so a trainee who had
   * banned every loaded option in a pattern could be marked down for the
   * band the app correctly gave them: `worse_implement_than_available`
   * would name a "better-loading option" that was never actually available
   * to prescribe. The same gap affected two sibling checks in the same
   * dimension — whether an accessory had room to rotate, and whether a week
   * missing a pattern (push/pull/squat/hinge) could have held it at all.
   * Absent means `[]`, so every existing caller keeps its exact behaviour;
   * this is opt-in for callers that actually know the trainee's exclusions.
   */
  exclusions?: string[]
}

export function scorePlan(profile: UserProfile, mesocycle: MesocycleWeek[], comboKey: string, opts?: ScoreOptions): PlanScoreResult {
  const dimensions: Record<DimensionKey, DimensionResult> = {
    timeFit: scoreTimeFit(profile, mesocycle),
    structure: scoreStructure(mesocycle, profile),
    progression: scoreProgression(profile, mesocycle),
    selection: scoreSelection(profile, mesocycle, opts?.exclusions ?? [], opts?.skipConsistency === true),
    goalAlignment: scoreGoalAlignment(profile, mesocycle, comboKey, opts),
    primerFit: scorePrimerFit(profile, mesocycle),
  }
  const overall = DIMENSION_KEYS.reduce((sum, key) => sum + dimensions[key].points, 0)
  return { overall: Math.round(overall * 10) / 10, dimensions }
}

/** The scorer's own unit: one distinct rule newly violated. Exported so the trade-off engine's "materially worse" threshold is the scorer's number, not a second opinion about it. */
export const ONE_RULE = RULE_PENALTY

// ---------------------------------------------------------------------------
// A DAY THAT LOSES A MUSCLE ITS OWN PLAN ASKED FOR — MEASURED, NOT SCORED.
//
// Every coverage rule in scoreSelection is WEEK-scoped: push, pull, squat and
// hinge must appear somewhere across the seven days. The only per-day rule is
// day_label_mismatch, and for a Push & Press day that asserts nothing beyond
// "contains a vertical push". So a push day can ship with a lateral raise and
// no tricep work and score full marks — which is what happened, 11 Sep 2026,
// and no gate could have caught it.
//
// WHY THIS IS NOT A DEDUCTION, and the measurement that decided it. Written
// first as a scored rule in the Selection dimension, then measured across
// 7,200 generated days before being wired in: it fires on 23.5% of them, and
// its dominant case is the MIRROR of the one that prompted it — Push & Press
// days keeping tricep work and core while losing the lateral raise (1,152 of
// 1,692), not losing the tricep (144). Narrowing it to a strict priority
// inversion — a later slot filled while an earlier one is empty — moved the
// rate by half a point, 24.0% to 23.5%, which says the inversion IS the normal
// behaviour rather than the exception.
//
// A deduction firing on a quarter of all days would move every score, could
// push plans under the 7.2 floor, and would encode "core must not outrank a
// named isolation" — a coaching opinion nobody has ruled on. So this stays a
// measurement: test:day-coverage holds the rate against a recorded baseline,
// so a real regression (the selector starting to drop named isolation far more
// often) turns a gate red, while today's behaviour is described rather than
// punished. Whether any of it should cost score is Ashley's call, with these
// numbers in front of her.
export interface MissedIsolationDay {
  day: string
  focus: string
  /** Tier-3 patterns the day's own track asked for, in the track's priority order. */
  wanted: string[]
  kept: string[]
  lost: string[]
  /** True when a LATER slot was filled while an earlier one stayed empty. */
  inversion: boolean
}

/**
 * Days that kept isolation work but not all of the isolation their track named.
 *
 * Deliberately silent about a day with NO isolation at all: that is the time
 * cap being honest on a short session, not a selection failure, and counting
 * it would drown the signal in every 30-minute day.
 */
export function daysMissingNamedIsolation(mesocycle: MesocycleWeek[], weekNumber = 1): MissedIsolationDay[] {
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const out: MissedIsolationDay[] = []
  for (const day of week?.days ?? []) {
    const track = day.focus ? (TRACKS as Record<string, { slots: { tier: string; patterns: string[] }[] }>)[day.focus] : undefined
    if (!track) continue
    const wanted = track.slots.filter(sl => sl.tier === 'tier3_isolation').flatMap(sl => sl.patterns)
    if (wanted.length === 0) continue
    // THE CATALOGUE'S PATTERN, NOT THE PLAN'S. `Exercise.movement_pattern` is
    // the coarse mesocycle vocabulary — 'push' / 'pull' / 'hinge' — which is
    // why PUSH_PATTERNS above is `new Set(['push'])`. Track slots are written
    // in the catalogue's fifteen-value vocabulary, and the two never
    // intersect: reading ex.movement_pattern here would find nothing on every
    // day forever and this would report a clean sweep it had not earned.
    const present = new Set(
      day.exercises.map(ex => getExerciseEntry(ex.name)?.movement_pattern).filter(Boolean) as string[],
    )
    const kept = wanted.filter(p => present.has(p))
    const lost = wanted.filter(p => !present.has(p))
    if (kept.length === 0 || lost.length === 0) continue
    const firstLost = wanted.findIndex(p => !present.has(p))
    const lastKept = wanted.reduce((acc, p, i) => (present.has(p) ? i : acc), -1)
    out.push({ day: day.day, focus: day.focus!, wanted, kept, lost, inversion: lastKept > firstLost })
  }
  return out
}
