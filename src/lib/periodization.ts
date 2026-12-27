import type { FitnessGoal, TrainingExperience, WorkoutDay, Exercise, UserProfile } from './types'
import { getMovementFamily, meetsCapabilityRequirement, isBallisticMovement, type ExerciseEntry, getExerciseEntry } from './exercise-db'
import { getExperienceConfig, isSkillAppropriate } from './experience-config'
import { isExternallyLoaded, preservesRelativeLoad } from './load-prescription'

// ---------------------------------------------------------------------------
// PERIODIZATION
// ---------------------------------------------------------------------------
// Training organised into distinct phases, each with its own adaptation target,
// rather than one repeated 4-week block.
//
// The central design rule: MOVEMENT PATTERNS persist across the whole
// macrocycle, but the specific VARIATION rotates between blocks. Horizontal
// push appears in every block — as Barbell Bench, then Incline Dumbbell, then
// Machine Press. That keeps progress trackable at the pattern level (the point
// of progressive overload) while changing the stimulus enough to avoid both
// physical plateau and the boredom that makes people quit.
//
// Rotating the pattern itself would destroy progression tracking. Rotating
// nothing at all is what Ashley correctly identified as monotonous. The
// variation is the right layer to change.

export type TrainingPhase =
  | 'anatomical_adaptation'
  | 'hypertrophy'
  | 'strength'
  | 'power'
  | 'metabolic'
  // A beginner's third block only — see PHASE_CONFIGS.consolidation.
  | 'consolidation'

export interface PhaseConfig {
  phase: TrainingPhase
  label: string
  /**
   * The label with the qualifier dropped, for places a full phase name will
   * not fit — the Full Program screen's four-across block rail, where
   * "Anatomical Adaptation" and "Metabolic Conditioning" would both truncate
   * to nothing useful on a phone. Never used where there is room for `label`.
   */
  shortLabel: string
  /** What this block is actually trying to achieve, shown to the user. */
  focus: string
  sets_multiplier: number
  /** Shift applied to the base rep range: negative = heavier/lower reps. */
  rep_shift: number
  /**
   * A floor under the MAIN LIFT's rep range in this phase, applied after
   * rep_shift on top of the experience floor. Only hypertrophy sets one.
   *
   * Ashley, 2 Sep 2026, shown "Deadlifts 3x3-5" under a Hypertrophy heading
   * promising "moderate loads, higher volume" — asked whether a main lift in
   * a Hypertrophy block should ever run 3-5 (combat style bases its main
   * lifts there; the fat-loss goal pulls them two reps heavier), she chose
   * "lift it to at least 6 reps" over keeping 3-5 and rewording the heading.
   * A floor on the BOTTOM of the range, spread preserved: 3-5 and 4-6 both
   * become 6-8; 6-8 is untouched. Load follows — prescribeLoad estimates
   * lighter for more reps — which is the phase's promise, not a side effect.
   * Strength and power leave this unset and still go heavy.
   */
  main_lift_rep_floor?: number
  rest_adjust_seconds: number
  /** Upper bound before the experience cap is applied. */
  target_rpe: number
  coach_note: string
  /**
   * The same note for a trainee with nothing to add weight to.
   *
   * MEASURED defect: someone whose equipment answer was "bodyweight" — no
   * gym, no dumbbells — was told every week to add load, find the weight,
   * and drop the load if needed, on a session of Box Squats, Deficit
   * Push-Ups and Table Rows. Every one of those instructions is about a
   * weight she does not have, which puts the app in the position of
   * asserting something untrue about her own session.
   *
   * Present on EVERY phase, including the two a bodyweight trainee cannot
   * currently reach (BODYWEIGHT_ALLOWED_PHASES excludes strength and power),
   * so relaxing that restriction can never silently reintroduce the defect.
   */
  coach_note_loadless: string
}

/**
 * Exported since 18 Sep 2026 so `test:rest-floors` can DERIVE the lowest rest a
 * phase may legitimately ask for, instead of pinning a number measured once.
 * That gate shipped asserting a flat 45s floor for second-tier compounds; a
 * combat conditioning block's -20s phase takes them to 40s by design, and the
 * gate was red at the commit that introduced it. Data only — nothing about the
 * export changes how a plan is built.
 */
export const PHASE_CONFIGS: Record<TrainingPhase, PhaseConfig> = {
  anatomical_adaptation: {
    phase: 'anatomical_adaptation',
    label: 'Anatomical Adaptation',
    shortLabel: 'Adaptation',
    focus: 'Build a base — connective tissue, movement quality, work capacity',
    sets_multiplier: 0.8,
    rep_shift: 3,
    // THE MAIN LIFT STARTS AT 8+ TOO (21 Nov 2026, his "yes fix all four"; CSCS, mine): a tier-1 base of 3-5 plus the
    // block's +3 landed at 6-8 while every other lift was at 9-15, in the block that exists to build tolerance with
    // higher reps and lighter loads. 8-10 is the low end of that block's own range.
    main_lift_rep_floor: 8,
    rest_adjust_seconds: -15,
    target_rpe: 6.5,
    coach_note:
      'Higher reps, lighter loads, shorter rest. This phase prepares tendons and ligaments, which adapt more slowly than muscle. Do not rush it.',
    coach_note_loadless:
      'Higher reps, easier variations, shorter rest. This phase prepares tendons and ligaments, which adapt more slowly than muscle. Do not rush it.',
  },
  hypertrophy: {
    phase: 'hypertrophy',
    label: 'Hypertrophy',
    shortLabel: 'Hypertrophy',
    focus: 'Build muscle — moderate loads, higher volume, controlled tempo',
    sets_multiplier: 1.1,
    rep_shift: 0,
    main_lift_rep_floor: 6,
    rest_adjust_seconds: 0,
    target_rpe: 8,
    coach_note:
      'The volume phase. Take most sets close to failure but keep form clean — quality reps drive growth, not grinding.',
    // Already says nothing about weight, so the two are identical on purpose
    // rather than by omission — the field is required so a future edit to
    // one has to consider the other.
    coach_note_loadless:
      'The volume phase. Take most sets close to failure but keep form clean — quality reps drive growth, not grinding.',
  },
  strength: {
    phase: 'strength',
    label: 'Maximal Strength',
    shortLabel: 'Strength',
    focus: 'Move heavier loads — lower reps, longer rest, high intensity',
    sets_multiplier: 1.0,
    rep_shift: -3,
    rest_adjust_seconds: 45,
    target_rpe: 8.5,
    coach_note:
      'Heavier and lower rep. Rest fully between sets — cutting rest here undermines the whole point of the phase.',
    coach_note_loadless:
      'Fewer reps, taken harder. With no weight to add, the difficulty comes from how you move: about three seconds lowering, a pause at the bottom, no bounce. Rest fully between sets — cutting rest here undermines the whole point of the phase.',
  },
  // A BEGINNER'S THIRD BLOCK, UNDER A TRUE NAME. Beginners were handed the
  // 'strength' phase for block 3 and its label — "Maximal Strength" — on the
  // reasoning that "only the label and rep range differ". The rep range did
  // not differ either: a beginner's rep floor is 8, so strength's -3 was
  // inert and the block ran 8-10, the same as their Hypertrophy block, under
  // a heading promising maximal strength. Ashley's ruling, 2 Sep 2026:
  // rename it, and let reps climb above the floor when the weight cannot.
  //
  // Everything that DOSES the block is strength's, on purpose, EXCEPT REST
  // (22 Nov 2026, his "yes fix all four" on a 70-year-old's plan): strength's
  // +45s cost a beginner a third of the block's work through the rest budget
  // (measured on 2,048 beginner plans: 15.7 working sets a day in block 2,
  // 13.2 here, 777 of 1,944 days under 12, one at 7). CSCS, mine: a beginner
  // is capped at RPE 7 and lifts light, so 60-90s is the novice rest NSCA
  // and ACSM give, and the extra rest bought nothing but fewer sets. Now 0,
  // the hypertrophy block's: 15.7 a day, 78 days under 12. Target RPE 8.5 (the beginner ceiling of 7 still applies),
  // rep_shift -3 (still inert for a beginner; identical in intent if the
  // phase were ever handed to anyone else, which the sequence and the
  // dedupe pool are built so it cannot be), strength's tempo, strength's
  // set-ramping and added-load keys in load-prescription.ts. What changes
  // is the name, the words, and — from the two-step rep shift in
  // exercise-plan.ts — that the weekly ramp and the rep bump now climb
  // above the floor instead of vanishing into it.
  // docs/plans/consolidation-and-the-capped-bar.md.
  consolidation: {
    phase: 'consolidation',
    label: 'Consolidation',
    shortLabel: 'Consolidation',
    focus: 'Make it solid — the same lifts with more intent, every rep the same shape',
    sets_multiplier: 1.0,
    rep_shift: -3,
    rest_adjust_seconds: 0,
    target_rpe: 8.5,
    coach_note:
      'Same lifts, more intent. Make every rep look like the last one — this block is where the patterns you built become solid under load, and where reps climb when the weight holds.',
    coach_note_loadless:
      'Same movements, taken with more intent. With no weight to add, the difficulty comes from how you move: about three seconds lowering, a pause at the bottom, no bounce, and one more rep than last week. Rest fully between sets.',
  },
  power: {
    phase: 'power',
    label: 'Power & Expression',
    shortLabel: 'Power',
    focus: 'Express strength quickly — explosive intent, full recovery',
    sets_multiplier: 0.85,
    rep_shift: -4,
    rest_adjust_seconds: 60,
    target_rpe: 7.5,
    coach_note:
      'Move the weight fast. Stop the set the moment bar speed drops — this phase is about speed, not fatigue.',
    coach_note_loadless:
      'Move fast and with intent — jump, push or pull as explosively as you can. Stop the set the moment your speed drops; this phase is about speed, not fatigue.',
  },
  metabolic: {
    phase: 'metabolic',
    label: 'Metabolic Conditioning',
    shortLabel: 'Conditioning',
    focus: 'Work capacity and conditioning — short rest, sustained output',
    sets_multiplier: 1.0,
    rep_shift: 4,
    // Ashley's second ruling on this, 2 Sep 2026, shown that a Metabolic
    // Conditioning block — "short rest, sustained output" — ran its main lift
    // at 7-9 in 1,246 of 9,216 plans (combat style's 3-5 base and the
    // fat-loss goal's -2, +4 for the phase): "Lift to at least 10 reps."
    // Applied exactly as the hypertrophy floor is: a constant lift on the
    // main lift's range, measured before the ramp and the bump, so 7-9 runs
    // 10-12 -> 11-13 -> 12-14 and the weeks still differ.
    main_lift_rep_floor: 10,
    rest_adjust_seconds: -20,
    target_rpe: 7.5,
    coach_note:
      'Short rest is the stimulus here. Drop the load if you need to in order to keep the pace.',
    coach_note_loadless:
      'Short rest is the stimulus here. Cut a rep or two if you need to in order to keep the pace.',
  },
}

// ---------------------------------------------------------------------------
// Phase sequencing
// ---------------------------------------------------------------------------
// Order matters. Every sequence opens with anatomical adaptation, because
// loading heavy on unprepared connective tissue is how people get hurt. Power
// work only appears once there is strength worth expressing, so it never leads.

const PHASE_SEQUENCES: Record<FitnessGoal, TrainingPhase[]> = {
  hypertrophy: ['anatomical_adaptation', 'hypertrophy', 'strength', 'hypertrophy'],
  functional: ['anatomical_adaptation', 'hypertrophy', 'strength', 'power'],
  fat_loss: ['anatomical_adaptation', 'hypertrophy', 'metabolic', 'hypertrophy'],
  conditioning: ['anatomical_adaptation', 'metabolic', 'hypertrophy', 'metabolic'],
}

/**
 * Beginners do not need — and should not get — a strength or power block in
 * their first few months. They are still adding load every session from
 * technique alone, and near-maximal work is where form breaks down. So their
 * sequence stays in the base-building and hypertrophy range for longer.
 */
export function getPhaseSequence(
  goal: FitnessGoal,
  experience: TrainingExperience,
): TrainingPhase[] {
  const base = PHASE_SEQUENCES[goal] ?? PHASE_SEQUENCES.hypertrophy

  if (experience === 'beginner') {
    // The conditioning goal's OWN sequence (below) already has zero
    // strength/power phases and two dedicated metabolic blocks — using the
    // generic beginner sequence here replaced one of those two metabolic
    // blocks with a plain hypertrophy block, leaving a beginner conditioning
    // trainee with "conditioning exactly one block out of four" (a direct
    // review finding). Keep the goal's own sequence for conditioning; every
    // other goal still gets the generic, deliberately-varied beginner path.
    if (goal === 'conditioning') return base
    // Mapping strength and power onto hypertrophy produced three consecutive
    // blocks all labelled "Hypertrophy" — technically safe, but monotonous in
    // exactly the way that makes people stop using an app. Beginners get
    // their own sequence instead: still no power/explosive work, but four
    // distinct phases with different stimulus and different names.
    //
    // The third block used to be unconditionally 'metabolic' — fine for
    // fat_loss (which allows it), but hypertrophy/functional goals don't
    // allow 'metabolic' at all, so restrictPhaseSequence silently rejected
    // it and fell back through 'hypertrophy', creating an adjacent
    // hypertrophy/hypertrophy run that dedupeAdjacentPhases then "fixed" by
    // reintroducing anatomical_adaptation at block 3 — reproducing, one
    // step removed, the exact "Block 3 repeats Anatomical Adaptation"
    // defect a review round kept citing. The third block used to be
    // 'strength' on the reasoning that resolveTargetRpe caps a beginner at
    // RPE 7 anyway, so "only the label and rep range differ" — but the rep
    // range did not differ either (a beginner's floor of 8 made the -3
    // inert), which left a block reading 8-10 under "Maximal Strength".
    // Since 2 Sep 2026 (Ashley) it is 'consolidation': strength's dosing
    // under a true name — see PHASE_CONFIGS.consolidation.
    return ['anatomical_adaptation', 'hypertrophy', goal === 'fat_loss' ? 'metabolic' : 'consolidation', 'hypertrophy']
  }
  if (experience === 'novice') {
    // Novices can handle a strength block, but not true power work yet.
    return base.map(p => (p === 'power' ? 'strength' : p))
  }
  return base
}

/**
 * Collapses back-to-back identical phases into something differentiated.
 * A novice's power->strength remap (just above) can land two 'strength'
 * blocks in a row when block 3 was ALREADY strength — "Blocks 3 and 4 are
 * both 'Maximal Strength'... an identical, duplicated block with no
 * differentiation" was a direct LLM coach review finding.
 *
 * `allowedPhases`, when passed (Final Generator round, Fix 4), is the
 * EFFECTIVE allowed set for this profile (goal policy intersected with the
 * bodyweight equipment restriction, if any) — used to pick a genuinely safe
 * substitute rather than guessing. Without it, this falls back to the old
 * hypertrophy<->anatomical_adaptation alternation.
 *
 * Critically, this now refuses to reintroduce anatomical_adaptation once it
 * has already opened the sequence (position 0), except as an absolute last
 * resort. The old unconditional "swap for AA" behavior is exactly what
 * caused "Block 3 repeats Anatomical Adaptation after a completed
 * hypertrophy block" — a beginner's ['AA','hypertrophy','metabolic',
 * 'hypertrophy'] sequence, restricted for a goal that doesn't allow
 * 'metabolic' (hypertrophy, functional), fell back to 'hypertrophy' at
 * position 2, creating an adjacent hypertrophy/hypertrophy run that this
 * function then "fixed" by reintroducing AA — reproducing the exact defect
 * it exists to prevent, just one step removed from the original cause.
 */
export function dedupeAdjacentPhases(sequence: TrainingPhase[], allowedPhases?: TrainingPhase[]): TrainingPhase[] {
  const allowed = allowedPhases ? new Set(allowedPhases) : null
  const result: TrainingPhase[] = []
  for (let i = 0; i < sequence.length; i++) {
    const phase = sequence[i]
    // Compared against the ALREADY-FIXED previous entry, not the original
    // array — a naive sequence.map comparing against the original would
    // flag every phase in a run of 3+ identical phases as "a duplicate of
    // the first," collapsing all of them to the same replacement instead of
    // alternating.
    if (i === 0 || phase !== result[i - 1]) {
      result.push(phase)
      continue
    }

    const priorAA = result.includes('anatomical_adaptation')
    // Priority: (1) a phase already used elsewhere in the sequence at a
    // non-adjacent spot — it's already known-safe for this profile, since
    // it survived whatever restriction produced `sequence` — excluding the
    // one that's currently repeating and excluding AA once it's already
    // opened the cycle; (2) hypertrophy, universally allowed and safe,
    // unless IT is what's repeating; (3) any OTHER phase from the allowed
    // set not yet tried (covers cases where the intended differentiator —
    // e.g. 'metabolic' or 'strength' — was stripped out by an earlier
    // restriction step before ever reaching `sequence`, so it can't be
    // found in `result` at all); (4) anatomical_adaptation, but only if it
    // has never appeared yet.
    const usedElsewhere = [...new Set(result)].filter(p => p !== phase)
    const ALL_PHASES: TrainingPhase[] = ['anatomical_adaptation', 'hypertrophy', 'strength', 'power', 'metabolic']
    const candidates: TrainingPhase[] = [
      ...usedElsewhere.filter(p => p !== 'anatomical_adaptation' || !priorAA),
      ...(phase !== 'hypertrophy' ? (['hypertrophy'] as TrainingPhase[]) : []),
      ...ALL_PHASES.filter(p => p !== phase && p !== 'hypertrophy' && (p !== 'anatomical_adaptation' || !priorAA)),
      ...(priorAA ? [] : (['anatomical_adaptation'] as TrainingPhase[])),
    ]
    // Absolute last resort, when the allowed set is so narrow that nothing
    // in `candidates` clears it (e.g. a bodyweight hypertrophy trainee,
    // where the goal-policy allowed set intersected with the equipment
    // restriction leaves only {anatomical_adaptation, hypertrophy}): accept
    // the repeat rather than reintroduce AA once it's already opened the
    // sequence. A macrocycle with two hypertrophy-labeled blocks back to
    // back is a minor, forgivable monotony; being sent back to tendon-prep
    // after two months of real training is the specific, sharply-worded
    // defect this function exists to prevent.
    const pick = candidates.find(p => !allowed || allowed.has(p))
      ?? (priorAA ? phase : (phase === 'hypertrophy' ? 'anatomical_adaptation' : 'hypertrophy'))
    result.push(pick)
  }
  return result
}

// ---------------------------------------------------------------------------
// Intensity, capped by experience
// ---------------------------------------------------------------------------

const EXPERIENCE_RPE_CEILING: Record<TrainingExperience, number> = {
  beginner: 7,
  novice: 8,
  intermediate: 9,
  advanced: 9.5,
}

/**
 * The phase says how hard this block should be; the trainee's experience says
 * how hard they should ever go. The lower of the two wins.
 *
 * This exists because the previous mesocycle hard-coded "RPE 8-9 — Peak
 * overload week" for everyone, which silently overrode the beginner cap and
 * told a first-time lifter to grind near failure.
 */
export function resolveTargetRpe(
  phase: TrainingPhase,
  experience: TrainingExperience,
  weekInBlock: number,
  isDeload: boolean,
  /** A lower ceiling from the profile (a health condition: HEALTH_SET_RPE_CEILING). The lowest of the three wins. */
  profileCeiling?: number,
): string {
  if (isDeload) return 'RPE 5-6 — deload, move well and recover'

  const ceiling = Math.min(EXPERIENCE_RPE_CEILING[experience], profileCeiling ?? Infinity)
  // Ramp within the block: week 1 easier, building to the phase target.
  const ramp = [-1, -0.5, 0][Math.min(weekInBlock - 1, 2)]
  const target = Math.min(PHASE_CONFIGS[phase].target_rpe + ramp, ceiling)

  // Whole numbers only. "RPE 5-5.5" is not a cue anyone can act on.
  const high = Math.round(target)
  const low = Math.max(5, high - 1)
  return `RPE ${low}-${high}`
}

// ---------------------------------------------------------------------------
// Variation rotation
// ---------------------------------------------------------------------------

/**
 * Swaps an exercise for a different variation of the SAME movement pattern.
 *
 * Constraints that must survive the swap: the replacement has to be in the
 * available pool (so equipment and injury filtering still hold) and has to be
 * skill-appropriate. A rotation that hands a beginner a Nordic curl in block 3
 * would undo the skill gating entirely.
 *
 * "EQUIPMENT FILTERING STILL HOLDS" IS A CLAIM ABOUT THE HARD GATE ONLY, and
 * at full gym that gate is null — every implement in the catalogue is
 * allowed, so this function could rotate a dumbbell lateral raise to a
 * weighted-backpack one and nothing here would notice. It has no scoring: the
 * pick is `variations[(start + blockIndex + attempt) % length]` over an
 * alphabetical sort, so "Backpack ..." wins index 0 on merit of the letter B.
 * Ashley met that on 8 Sep 2026. The PREFERENCE is applied by the caller,
 * which passes a pool already narrowed by poolForRotation (exercise-plan.ts) —
 * stated here because a future caller passing a raw pool would silently
 * reopen it.
 */
/**
 * Variations that exist as easier on-ramps. They are the right answer for
 * someone building up to the full movement and the wrong answer for someone
 * who has already outgrown them.
 */
// Audited against every tier2_compound bodyweight/unloaded entry whose
// movement_pattern also has a tier1_compound or loaded-tier2 sibling (the
// exact shape all of these share). Deliberately excludes Spanish Squat and
// Low Box Step-Up despite matching that shape: both carry indicated_joints
// (knee-rehab additions), and adding them here would block a knee-injured
// advanced lifter from reaching their only safe swap, which defeats the
// reason they exist. Also excludes Deficit Push-Ups, Archer Push-Ups,
// Chest Dips, Pistol Squat Progression — each already carries its own
// capability_requirement and its own `regression` field pointing at
// something easier than itself, so they're progressions in an existing
// chain, not undocumented easy downgrades.
const REGRESSION_VARIATIONS = new Set([
  'Pull-Ups (Assisted)',
  'Goblet Squats',
  'Push-Ups',
  'Incline Push-Ups',
  'Loaded Backpack Walk',
  'Farmer Squat Hold (Isometric Carry)',
  'Air Squat',
  'Inverted Row',
  'Towel Row',
  'Glute Bridge',
  'Single-Leg RDL (Bodyweight)',
  'Bodyweight Good Morning',
  'Split Squat (Bodyweight)',
  'Step-Ups (Bodyweight)',
  // §6.2's additions: the two that are genuinely EASIER versions of something
  // already in the catalogue, rather than peers. Without these an intermediate
  // asking to swap their push-ups would be offered knee push-ups as a
  // sideways step, which is the regression this list exists to refuse.
  'Knee Push-Ups',
  'Wall Push-Ups',
  'Wall Push-Ups (Fists)',
  'Incline Push-Ups (Fists)',
  'Pike Push-Ups (Hands Raised)',
  'Pull-Up Negatives',
  // 21 Nov 2026 (his "yes fix all five"): the counterweight takes bodyweight OFF a dip, so past novice it is the
  // easier version of the dip, offered to an advanced lifter beside a seated dip machine and real dips.
  'Assisted Dip Machine',
])

export function isRegressionFor(name: string, experience: TrainingExperience): boolean {
  if (experience === 'beginner' || experience === 'novice') return false
  return REGRESSION_VARIATIONS.has(name)
}

export function rotateVariation(
  exerciseName: string,
  blockIndex: number,
  pool: ExerciseEntry[],
  experience: TrainingExperience,
  /**
   * Needed for the relative-load guard below (preservesRelativeLoad) — the
   * loading-class guard alone lets a 28kg dumbbell row rotate to a 27.5kg
   * backpack row (both "loaded"), which is still a stealth ~50% regression.
   */
  profile: UserProfile,
  /**
   * Names already spoken for elsewhere in the SAME session this week — e.g.
   * another exercise on the same day, or the day's own main lift. When the
   * naturally-computed rotation would collide with one of these, the
   * function tries the next candidate in the same list instead of handing
   * back a name that's already in use.
   */
  avoidNames?: Set<string>,
  /**
   * Movement FAMILIES already spoken for elsewhere in the same day (see
   * getMovementFamily) — broader than avoidNames: two different exercises
   * can collide by family (Deficit Push-Ups and Archer Push-Ups are
   * different names, same 'bench_press' family) and rotation landing on
   * one while another slot already holds the other is the same duplicate
   * bug avoidNames exists to prevent, just missed by an exact-name check.
   */
  avoidFamilies?: Set<string>,
): string {
  const current = getExerciseEntry(exerciseName)
  if (!current) return exerciseName

  // Loading class must never regress on rotation: an externally-loaded
  // exercise (Dumbbell Rows, Kettlebell Swings) may only rotate to another
  // externally-loaded variation — never to a bodyweight one — even when
  // that bodyweight variation shares substitution group/pattern/tier and
  // isn't on the hardcoded REGRESSION_VARIATIONS list below. A review round
  // caught this repeatedly: "Dumbbell Rows @28kg/hand becomes bodyweight
  // Inverted Row," "48kg Kettlebell Swing becomes bodyweight Single-Leg
  // RDL" — both destroy trackable overload and read as the plan "protecting
  // muscle in a deficit" while literally deleting the load. Bodyweight ->
  // loaded is fine (an upgrade); bodyweight -> bodyweight is fine (lateral).
  const currentIsLoaded = isExternallyLoaded(current)

  const variations = pool
    .filter(
      e =>
        e.substitution_group === current.substitution_group &&
        e.movement_pattern === current.movement_pattern &&
        isSkillAppropriate(e.name, experience) &&
        meetsCapabilityRequirement(e, experience) &&
        // Rotation must not become a downgrade. Without this, an advanced
        // lifter got rotated from Barbell Squats to Goblet Squats and from
        // Pull-Ups to Pull-Ups (Assisted) — variations that cannot be loaded
        // heavily enough to drive adaptation at that level.
        e.mechanics_tier === current.mechanics_tier &&
        !isRegressionFor(e.name, experience) &&
        (!currentIsLoaded || isExternallyLoaded(e)) &&
        // Fix 3: loaded -> loaded rotation must also preserve roughly the
        // same loading demand, not just clear the "is it loaded at all" bar.
        preservesRelativeLoad(current, e, profile)
    )
    // Stable ordering so rotation is deterministic rather than random —
    // the user should be able to see the same plan twice.
    .sort((a, b) => a.name.localeCompare(b.name))

  // Nothing to rotate between — same behavior with or without avoidNames,
  // since there is no second candidate to fall back to.
  if (variations.length <= 1) return current.name

  // `current` can be legitimately absent from its own candidate list — e.g.
  // it's flagged as a regression for this trainee's experience level
  // (isRegressionFor), so the filter above excludes it from being a
  // candidate to rotate BACK to. Falling back to index 0 in that case used
  // to silently swap to an unrelated exercise (alphabetically first in the
  // group) with no regard for what else was already selected that day —
  // that's how "Dumbbell Bench Press" ended up picked twice for one session.
  // Walking the list from a stable start and skipping anything in
  // `avoidNames` fixes both: a genuinely absent `current` still rotates
  // sensibly, and a collision with a sibling exercise gets skipped rather
  // than silently accepted.
  const currentIndex = variations.findIndex(v => v.name === current.name)
  const start = currentIndex >= 0 ? currentIndex : 0

  for (let attempt = 0; attempt < variations.length; attempt++) {
    const candidate = variations[(start + blockIndex + attempt) % variations.length]
    if (avoidNames?.has(candidate.name)) continue
    if (avoidFamilies?.has(getMovementFamily(candidate)) && candidate.name !== current.name) continue
    return candidate.name
  }
  // Every variation collides with something already on the day — hand back
  // the original name rather than force a duplicate.
  return current.name
}

// ---------------------------------------------------------------------------
// Tempo — the phase's voice for a lift that cannot take weight
// ---------------------------------------------------------------------------
//
// For a loaded lift the phase expresses itself through the weight: a strength
// block means heavier. For a WEIGHTLESS lift there is nothing for it to
// express itself through, and that is the root of the defect this exists to
// fix — the reps fall (rep_shift is negative in a strength block) and nothing
// else on screen changes, so a bodyweight trainee watches their numbers go
// down for sixteen weeks with no explanation. MEASURED: 84.7% of bodyweight
// lifts end a plan on fewer reps than they started.
//
// The loadless coach note shipped in 074ad9d already TELLS them the answer —
// "the difficulty comes from how you move: about three seconds lowering, a
// pause at the bottom" — but that was prose. Nothing prescribed it, nothing
// tracked it, nothing progressed it. A promise with no delivery, which is the
// same shape as update_workout_schedule and the Muay Thai swap.
//
// ONE LEVER AT A TIME, following loadStepUnaffordable's precedent: tempo is
// set by the BLOCK and constant within it, while reps stay the within-block
// lever exactly as before. That also makes the falling reps legible — they
// fall BECAUSE each rep got slower.
//
// Notation is the standard eccentric-pause-concentric triple. Two phases get
// none, deliberately: 'power' wants explosive intent and a slow eccentric
// fights it, and 'metabolic' wants short rest as the stimulus, which a long
// time-under-tension set undercuts. Absent means "no tempo instruction",
// never "we forgot".
export interface Tempo {
  /** Seconds lowering (the eccentric) — where the difficulty actually lives. */
  eccentric: number
  /** Seconds paused at the hard position. */
  pause: number
  /** Seconds lifting (the concentric). */
  concentric: number
}

const PHASE_TEMPO: Record<TrainingPhase, Tempo | null> = {
  anatomical_adaptation: { eccentric: 2, pause: 0, concentric: 1 },
  hypertrophy: { eccentric: 3, pause: 0, concentric: 1 },
  strength: { eccentric: 4, pause: 1, concentric: 1 },
  consolidation: { eccentric: 4, pause: 1, concentric: 1 },
  power: null,
  metabolic: null,
}

export function getPhaseTempo(phase: TrainingPhase): Tempo | null {
  return PHASE_TEMPO[phase]
}

/** Canonical notation, e.g. '4-1-1'. This is what is stored on the exercise. */
export function formatTempo(t: Tempo): string {
  return `${t.eccentric}-${t.pause}-${t.concentric}`
}

/** Parses the stored notation back. Returns null for anything unrecognised. */
export function parseTempo(tempo: string | undefined | null): Tempo | null {
  if (!tempo) return null
  const m = /^(\d+)-(\d+)-(\d+)$/.exec(tempo.trim())
  if (!m) return null
  return { eccentric: Number(m[1]), pause: Number(m[2]), concentric: Number(m[3]) }
}

/**
 * Plain English for the trainee. '4-1-1' is standard coaching notation and
 * completely opaque to someone who has never seen it, so the stored value is
 * canonical and this is what actually goes on screen.
 */
export function describeTempo(tempo: string | undefined | null): string | null {
  const t = parseTempo(tempo)
  if (!t) return null
  const parts = [`${t.eccentric}s down`]
  if (t.pause > 0) parts.push(`${t.pause}s pause`)
  parts.push(t.concentric <= 1 ? 'drive up' : `${t.concentric}s up`)
  return parts.join(' · ')
}

/**
 * THE TEMPO A SCREEN MAY SHOW FOR THIS EXERCISE — describeTempo, with a second
 * line of defence in front of it.
 *
 * Every surface that prints a tempo goes through here rather than calling
 * describeTempo on the stored value. The stored value should already be right:
 * generation only writes one where it is the lever, and since 9 Oct 2026 a
 * replacement only carries one onto a lift that can use it. But plans saved
 * before that fix still hold "2-0-1" on a Spanish Squat hold and on a
 * kettlebell swing, and they keep it until that slot is next edited. So the
 * three things a tempo can NEVER be true of are refused at the last step, by
 * what the exercise is and by what its prescription string actually holds:
 * a hold, carry or interval (no reps to slow), a warm-up move, and anything
 * thrown, jumped or swung.
 *
 * Deliberately narrower than generation's own rule (isTempoEligible): whether
 * a lift carrying a weight should have one depends on the person's backpack
 * ceiling, which a render site does not have. Hiding only the impossible
 * cases means this can never remove a cue the engine meant.
 */
export function describeExerciseTempo(
  ex: Pick<Exercise, 'name' | 'tempo' | 'reps' | 'prescription_type'>,
): string | null {
  const described = describeTempo(ex.tempo)
  if (!described) return null
  if (!/^\d+(\s*-\s*\d+)?$/.test(String(ex.reps).trim())) return null
  const entry = getExerciseEntry(ex.name)
  const type = entry?.prescription_type ?? ex.prescription_type ?? 'reps'
  if (type !== 'reps') return null
  if (entry && (entry.mechanics_tier === 'primer' || isBallisticMovement(entry))) return null
  return described
}

/** Seconds one rep takes at this tempo. No fudge factor: the tempo IS the rep time. */
export function tempoSecondsPerRep(t: Tempo): number {
  return t.eccentric + t.pause + t.concentric
}

// ---------------------------------------------------------------------------
// Block assembly
// ---------------------------------------------------------------------------

export interface PeriodizedWeek {
  week_number: number
  block_number: number
  week_in_block: number
  phase: TrainingPhase
  phase_label: string
  phase_focus: string
  label: string
  is_deload: boolean
  coach_note: string
  days: WorkoutDay[]
}

export function getPhaseConfig(phase: TrainingPhase): PhaseConfig {
  return PHASE_CONFIGS[phase]
}

/**
 * The short form of a phase name, looked up from the DISPLAY LABEL rather
 * than the enum.
 *
 * That direction is forced, not sloppy. `phase_label` is persisted as a
 * finished display string (`mesocycle-shape.ts` toRow/fromRow writes and reads
 * the words, not the enum), so by the time a screen has a week in hand the
 * enum is gone. Reversing through PHASE_CONFIGS keeps this map the single
 * source of truth and needs no migration; the alternative — a second stored
 * column — would be a schema change to hold a value already derivable.
 *
 * Returns the input UNCHANGED when nothing matches, so a phase renamed here
 * without a plan rebuild shows its full name rather than a blank pill. The
 * cost of the fallback is a slightly long label; the cost of the alternative
 * is an empty one.
 */
export function shortPhaseLabel(label: string): string {
  const trimmed = label.trim()
  for (const config of Object.values(PHASE_CONFIGS)) {
    if (config.label === trimmed) return config.shortLabel
  }
  return label
}

/**
 * ONLY THE DAY'S MAIN LIFT GOES UNDER SIX REPS (18 Nov 2026, CSCS; docs/plans/coach-read-of-plans.md).
 *
 * A strength or power block lowers every range by three or four reps, and the only floor under it was the experience
 * floor (3 for advanced, 4 for intermediate). Measured on 120 people's plans: about 470 of 43,524 slots were a lift
 * that is not the day's main lift with a range starting under six: "Walking Lunges 2x3-5 @38 kg a hand", "Renegade
 * Row 2x3-5", "Push-Ups 4x4-6 Bodyweight", "Band Lat Pulldown 3x4-6". Heavy low-rep loads belong to the core lift
 * (NSCA: assistance exercises no heavier than an 8RM, which is six reps with two in reserve); a one-sided or
 * balance-limited lift at a 3-5 rep load is limited by control, and a weightless lift at four reps is an easy set.
 *
 * A SEPARATE NUMBER from the experience floor, which keeps its meaning for the main lift.
 */
export const ASSISTANCE_REP_FLOOR = 6

/**
 * The lowest a range may START for one lift: the experience floor, raised to the phase's main-lift floor for the
 * day's main lift and to the assistance floor for everything else. ONE function, read by generation, by the swap
 * helper and by the base assignment, because three copies of this had to agree.
 */
export function repFloorFor(experienceMinReps: number, phase: Pick<PhaseConfig, 'main_lift_rep_floor'> | null, isMainLift: boolean, healthFloor = 0): number {
  // The health tick's own floor (health-training.ts healthRepFloor: 8 while pregnant, 6 with any other condition).
  return Math.max(experienceMinReps, isMainLift ? (phase?.main_lift_rep_floor ?? 0) : ASSISTANCE_REP_FLOOR, healthFloor)
}

/** Shifts a rep range up or down while keeping its spread. */
// Seconds floor for a time-based hold/interval shift — deliberately NOT
// `minReps` (calibrated for rep counts like 3-8; using it as a seconds
// floor would be a unit mismatch), just a sane lower bound so a shrinking
// deload/AA shift can't push a hold to something silly like 2 seconds.
const MIN_HOLD_SECONDS = 10

export function shiftReps(reps: string, delta: number, minReps: number): string {
  const range = reps.match(/^(\d+)\s*-\s*(\d+)$/)
  if (range) {
    const low = Math.max(minReps, Number(range[1]) + delta)
    const spread = Number(range[2]) - Number(range[1])
    return `${low}-${low + spread}`
  }
  const single = reps.match(/^(\d+)$/)
  if (single) return String(Math.max(minReps, Number(single[1]) + delta))

  // Time-based holds/intervals ('30-45s', '30s') shift the SECONDS the same
  // way a rep range shifts reps — without this, an isometric hold (plank,
  // dead bug, side plank) or an interval's work duration NEVER changes
  // week to week, since a plain rep-range shift can't touch them. That's a
  // real "nothing is progressing" gap: bodyweight holds otherwise have no
  // load to ramp AND no reps to ramp.
  //
  // SNAPPED TO FIVE SECONDS since 9 Oct 2026, as a backstop. Generation no
  // longer sends a hold through here at all (see stepHoldSeconds — a rep delta
  // is the wrong size for seconds, and "Plank 3x34-49s" is what it produced);
  // this is so that no caller left, or added later, can print a duration
  // nobody can count to.
  const sayable = (seconds: number) => Math.max(MIN_HOLD_SECONDS, Math.round(seconds / 5) * 5)
  const timeRange = reps.match(/^(\d+)\s*-\s*(\d+)\s*s$/)
  if (timeRange) {
    const low = sayable(Number(timeRange[1]) + delta)
    const spread = Number(timeRange[2]) - Number(timeRange[1])
    return `${low}-${low + spread}s`
  }
  const timeSingle = reps.match(/^(\d+)\s*s$/)
  if (timeSingle) return `${sayable(Number(timeSingle[1]) + delta)}s`

  // Distance prescriptions ('40m') pass through untouched — see the isCarry
  // handling in exercise-plan.ts, which routes carries to ramp LOAD instead
  // since distance is the wrong lever for a loaded carry.
  return reps
}

/**
 * A HOLD STORED BEFORE 9 OCT 2026, READ IN 5-SECOND STEPS (live test, 19 Oct 2026). Plans generated before holds
 * were stepped in seconds carry durations like "34-49s", which nobody can count to and today's engine cannot produce.
 * Read through the backstop shiftReps already applies (a zero shift, snapped), so a stored plan reads the way a new one
 * is written. Anything that is not a hold comes back as the same string.
 */
export function tidyStoredHold(reps: string): string {
  if (!/^\d+\s*(?:-\s*\d+\s*)?s$/.test(reps)) return reps
  return shiftReps(reps, 0, 0)
}

/**
 * Per-week step for an interval exercise's work bout and rest period —
 * deliberately its own small constant rather than reusing PHASE_CONFIGS'
 * rep_shift, which is calibrated for rep-count magnitudes (~3-4) and
 * produces un-coached numbers ("33s") when borrowed directly as a seconds
 * delta. Applied identically to work AND rest (see stepIntervalSeconds'
 * call sites in exercise-plan.ts) so the work:rest ratio holds across a
 * block instead of silently drifting as the bout lengthens.
 */
const INTERVAL_STEP_SECONDS = 5

/**
 * Steps an interval's work (or rest) duration for the given week-in-block:
 * week 1 is the category base, week 2 is +5s, week 3 is +10s. Deload holds
 * at the base — no step — matching how deload already treats every other
 * progression lever (load holds, sets cut). Kept separate from shiftReps:
 * that function's `w-1` term compounds through the goal's phase-level
 * rep_shift, which is exactly the reps/seconds unit mismatch this exists
 * to avoid.
 */
export function stepIntervalSeconds(baseSeconds: number, weekInBlock: number, isDeload: boolean): number {
  if (isDeload) return baseSeconds
  const week = Math.min(Math.max(1, weekInBlock), 3)
  return baseSeconds + (week - 1) * INTERVAL_STEP_SECONDS
}

/**
 * A HOLD STEPS IN FIVE-SECOND BLOCKS — the hold's twin of stepIntervalSeconds,
 * added 9 Oct 2026 for the same reason that one exists.
 *
 * A tester's plan read "Plank 3x34-49s". The hold had been moved by shiftReps,
 * which adds its REP delta to the seconds: the phase's rep_shift (+3 in
 * Anatomical Adaptation, -3 in Strength, -4 in Power) plus one a week. So a
 * plank read 33-48s / 34-49s / 35-50s in one block and 27-42s / 28-43s /
 * 29-44s in another — the reps/seconds unit mismatch INTERVAL_STEP_SECONDS'
 * comment above describes, left in place for holds.
 *
 * DECIDED AS A CSCS COACH. Week 1 of a block is the base, week 2 is +5s,
 * week 3 is +10s, and the deload returns to the base:
 *   30-45s -> 35-50s -> 40-55s -> 30-45s
 *   - One second a week is below what anyone can execute or perceive, so the
 *     old ramp was noise rather than overload. Isometric holds are progressed
 *     in round blocks of time a person can count (5-10s is the usual step),
 *     up to about a minute, after which the VARIATION is progressed, not the
 *     clock. Week 3 tops out at 55s, inside that.
 *   - The phase's rep_shift no longer moves a hold. It exists to trade reps
 *     against LOAD (fewer, heavier reps in a strength block); an unloaded hold
 *     has no load to trade, so a strength block was simply prescribing a
 *     shorter plank with nothing in exchange.
 *   - The deload is the base: ten seconds (about a fifth) shorter than the
 *     week before it, which is a real back-off, where the old arithmetic
 *     moved it by one or two seconds in either direction.
 *
 * Returns null for anything that is not a seconds prescription, so the caller
 * decides what happens to it rather than this function guessing.
 */
const HOLD_STEP_SECONDS = 5

export function stepHoldSeconds(base: string, weekInBlock: number, isDeload: boolean): string | null {
  const steps = isDeload ? 0 : Math.min(Math.max(1, weekInBlock), 3) - 1
  const add = steps * HOLD_STEP_SECONDS
  const range = base.match(/^(\d+)\s*-\s*(\d+)\s*s$/)
  if (range) return `${Number(range[1]) + add}-${Number(range[2]) + add}s`
  const single = base.match(/^(\d+)\s*s$/)
  if (single) return `${Number(single[1]) + add}s`
  return null
}

export function adjustRest(rest: string, deltaSeconds: number): string {
  const m = rest.match(/^(\d+)s$/)
  if (!m) return rest
  return `${Math.max(20, Number(m[1]) + deltaSeconds)}s`
}

export function describeMacrocycle(
  sequence: TrainingPhase[],
  experience: TrainingExperience,
): string {
  const names = sequence.map(p => PHASE_CONFIGS[p].label)
  const weeks = sequence.length * 4
  return (
    `${weeks}-week plan across ${sequence.length} blocks: ${names.join(' → ')}. ` +
    `Movement patterns stay consistent so progress is measurable; ` +
    `exercise variations rotate each block to keep the stimulus fresh. ` +
    `Intensity is capped at what suits a ${experience} trainee.`
  )
}

/** Exported so the mesocycle can rotate within the same constrained pool. */
export { EXPERIENCE_RPE_CEILING }

/**
 * THE PHASE A STORED WEEK IS IN, read back from its label (a week stores the label, "Strength", not the phase key,
 * "strength", that prescribeLoad's per-set ramp reads). Null with no label or one that names no phase.
 */
export function phaseOfLabel(label: string | null | undefined): TrainingPhase | null {
  const l = label?.trim()
  if (!l) return null
  return Object.values(PHASE_CONFIGS).find(c => c.label === l)?.phase ?? null
}

/**
 * A WEEK'S NOTE NEVER ASKS FOR MORE THAN ITS SETS DO (22 Dec 2026, his screen: "taken close to failure" over a week of
 * RPE 5-6). "Close to failure" is about two reps left, so a week whose hardest working set is under RPE 8 loses those
 * words, and the rest of the note stands. `efforts` are the week's own labels ("RPE 5-6"); with none to read, nothing is cut.
 */
export function noteForEffort(note: string, efforts: readonly (string | null | undefined)[]): string {
  const tops = efforts.flatMap(e => { const n = /RPE/i.test(e ?? '') ? (e!.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter(x => x > 0 && x <= 10) : []; return n.length ? [Math.max(...n)] : [] })
  if (tops.length === 0 || Math.max(...tops) >= 8) return note
  return note.replace(/ taken close to failure/g, '').replace(/Take most sets close to failure but keep form clean/g, 'Keep form clean')
}
