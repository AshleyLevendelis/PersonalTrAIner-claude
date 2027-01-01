import type {
  UserProfile, WorkoutDay, Exercise, FitnessGoal, SessionDuration,
  WorkoutSplit, RecommendedCardio, MesocycleWeek, ExerciseTier,
  FatigueCost, MesocycleMovementPattern, EquipmentAccess, TrainingStyle,
  ConstraintTrace, ConstraintTraceEntry, PlanResult, TrainingExperience,
} from './types'
import { BLUEPRINTS_IN_BUILD, planSource } from './plan-source'
import { blueprintPlanFor, effortLabel, lightSets, raiseReps, type BlueprintPlan } from './blueprint-plan'
import { truthfulCoachNote, mainLiftWeekChange, LOAD_UP_FIRST, LOAD_UP_AGAIN } from './week-progress-truth'
import { mainLiftForBlock, variationNote, MAIN_LIFT_VARIATIONS } from './main-lift-variation'
import { easyFirstBlockDay, withinHardDayBudget, withIntervalsKept, shortDaysInsideTime, placeLegDaysForHardSport } from './hard-days'
import { getAppNow, getLocalDateString } from './dev-clock'
import { mainLiftSlots, rampExclusion, calibrationRampScheme, type CalibrationRampKind } from './calibration-ramp'
import { lifterContextOf, printedCeilingHolds as printedCeilingHoldsFor } from './lifter-context'
import { EXERCISE_DATABASE, INJURED_JOINTS, getMovementFamily, isGenuineDuplicate, getVolumeRole, muscleGroupsOf, meetsCapabilityRequirement, getExerciseId, contraindicatedJoints, isContraindicatedFor, isIndicatedFor, isRehabOnly, warmupSuitsDay, dayLiftPatterns, isPulseRaiser, isBandEquipped, isBallisticMovement, jointListDisplay, NEAREST_PATTERN_FALLBACK, EXPLOSIVE_PREP_GROUPS, type ExerciseEntry, type MovementPattern, type AngleVector, type VolumeRole, type MuscleGroup, getExerciseEntry } from './exercise-db'
import {
  getExperienceConfig, getSkillDemand, isSkillAppropriate, applyRepFloor,
  type ExperienceConfig,
} from './experience-config'
import { PREGNANCY_LATE_EXCLUDED, PREGNANCY_LATE_REPLACEMENTS, lateReplacementKind, PELVIC_FLOOR_WARMUP_ITEM, pregnancyExclusion as pregnancyExclusionLate } from './pregnancy-rules'
import { isOlderBeginner, needsBeginnerSafeguards, beginnerSafeguardExclusion, olderAdultExclusion, olderAdultWarmupOut, OLDER_BEGINNER_REASON_TEXT, OLDER_BEGINNER_FOUNDATIONS } from './older-beginner'
import { buildWarmup, getWarmupReserveSeconds, rebuildWarmup, resolveLoadFields, shortenRampsToFit, withBalanceWork, PRIMER_INTENSITY } from './warmup'
import { guessedClimbMostKg, holdGuessedClimb } from './guessed-climb'
import { ESTIMATE_CEILING_BASIS, prescribeLoad, prescribeAddedLoad, isLoadedCompoundEntry, categorize, getLoadIncrementKg, isExternallyLoaded, getEquipmentFloorKg, loadingMode, roundToPlate, roundDownToPlate, formatLoad, labelModeForEntry, isPerSideLoad, hasKnownWorkingWeight, unverifiedRampStepKg, isolationTargetBelowFloor, resizePerSetLoads, resolveBodyBasis, prescribeAssistance, assistanceGuidance, isImprovisedLoadImplement, IMPROVISED_IMPLEMENT_CEILING_KG, type KnownWorkingWeights, DELOAD_LOAD_FRACTION, pairPriceFactor, shownLoadSource, testingWeekFactor, impliedMaxKg, weightForMaxKg, smallestStepKg, smallLoadStepShare, printedClimbCapKg, printedWeeklyStepKg, capToPlateKg, statedClimbKg } from './load-prescription'
import {
  getPhaseSequence, getPhaseConfig, rotateVariation, resolveTargetRpe,
  shiftReps, repFloorFor, adjustRest, dedupeAdjacentPhases, isRegressionFor, stepIntervalSeconds, stepHoldSeconds, getPhaseTempo, formatTempo, PHASE_CONFIGS, type PhaseConfig, type TrainingPhase, noteForEffort } from './periodization'
import { blockTakesLateSwaps, holdLateWeekSets, recountWeekSetsHeld, weekSets, rebuildLoadForExercise, holdLatePregnancyWeek, helpHolds, planWeekIsLate } from './late-pregnancy-hold'
import { snapPlanStart, planWeekStartDate } from './plan-week'
import { easyCardioOnly, hasHealthCondition, healthCautionApplies, healthConditionsKnown, isPregnant, noteForProfile, lateInPregnancy, LATE_PREGNANCY_SET_RPE_CEILING, effortWordsOnly, healthSetCeiling, HEALTH_CONDITIONING_RPE_CEILING } from './health-conditions'
import { pregnancyExclusion, pregnancyWarning, type PregnancyReason } from './pregnancy-rules'
import { WORKOUT_TYPE_WORDS } from './coach-voice'
import { clearOrphanedSupersetLabels } from './superset-labels'
import { knownLevelOf } from './training-level'
import { loadGuidance, printedBackstopShare } from './load-prescription'
import { barBackNote, DAY_ONE_VERSIONS, firstBlockStart, FIST_LADDER, isStepUpLadder, ladderNote, ladderReps, LAST_PUSH, onPushLadder, pastHisPress, PUSH_LADDER, pushRungOrder, pushUpForBlock, RAISED_PIKE, tooEasyNow, tooHardYet } from './first-block'
import { hasLogged, provenMovesOf } from './training-base'
import { healthLeavesOut, healthRepFloor, isImpactMove } from './health-training'
import { getGoalPolicy, restrictPhaseSequence, resolveConditioningFrequency, RECOVERY_SET_MULTIPLIER, MAIN_LIFT_REST_FLOOR_SECONDS, type GoalPolicy } from './goal-policies'
import { HEAVY_TRACKS, activityDays, activityCountsAsLoad, reorderTracksForClassDays, effectiveRecoveryCapacity } from './concurrent-activity'
import { dayAnchorExercise, anchorScore, canAnchor, warmupAsDrawn } from './session-derive'
import { seededRngFromKey } from './seeded-random'
import { isStartingOut, applyStartingOut, startingOutActivity } from './starting-out'
import { waitsForGp, startsLower } from './gp-hold'
import { walksOnly } from './gp-walks'
import { applyPathwayWeek, PATHWAY_STRENGTH_NOTE, PATHWAY_STRENGTH_RUN_NOTE, BALANCE_WARMUP_ITEM } from './pathway'
import { withCardioDays, cardioSplitFor } from './cardio-days'
import { withWorkoutTypes, enjoyedTrainingOf, classFormat, gatedPool, barredByBan } from './workout-types'
import { withStandingExclusions } from './standing-exclusions'
import { lighterTypesDay, formatRounds } from './training-format'
import { chooseRunningDays, runningWeek, liftingDaysFor, classDayOf, withRunDays, pathwayWithRuns, runningWeekNote, runningGoalOf, runOnDay, ladderWeekOf } from './running'
import { settleBlockVolume, type VolumeRules, type VolumeSettlement } from './block-volume'
import { BIG_MUSCLES, type BigMuscle, directMuscles, liftingDayCount, muscleShare, volumeBand, volumeExcess, volumeGaps, weekLedger, isLegWork, legSets, spareWorkFits, SPARE_LEG_SETS } from './weekly-volume'
import { getDurationBudgetSeconds, getSessionMinimumSeconds, getSessionMaximumSeconds, getSteadyStateSeconds, DEFAULT_CARRY_DISTANCE_M, estimateDaySeconds, estimateSlotsSeconds, parseRestSeconds, SESSION_OVERHEAD_SECONDS, yieldFillerTo, optionalFillerSeconds } from './session-duration'
import { implausibleLifts } from './lift-plausibility'
import { kitOf, equipmentTierFor, kitAllowsEquipment, kitInWords, type ResolvedKit } from './kit-list'

// ---------------------------------------------------------------------------
// Track definitions (unchanged — used for day-level focus selection)
// ---------------------------------------------------------------------------

type TrackFocus =
  | 'Push & Press'
  | 'Pull & Hinge'
  | 'Squat & Carry'
  | 'Hinge & Legs'
  | 'Squat & Legs'
  | 'Upper Pull & Core'
  | 'Full Body Power'
  | 'Full Body Strength'
  | 'Conditioning & Core'
  | 'Chest & Triceps'
  | 'Back & Biceps'
  | 'Legs & Calves'
  | 'Shoulders & Abs'

/**
 * Work a thin day may take from OUTSIDE its own patterns, before any of its
 * time is handed to optional mobility. Each source is used at most once a day,
 * in the order listed. `groups` names substitution groups (so "rows" can be
 * borrowed without rear-delt flyes, which share the pattern, counting as one).
 */
interface BorrowSource {
  patterns?: MovementPattern[]
  groups?: string[]
}

interface TrackDefinition {
  label: TrackFocus
  primary_patterns: MovementPattern[]
  secondary_patterns: MovementPattern[]
  forbidden_patterns: MovementPattern[]
  primer_patterns: MovementPattern[]
  required_patterns: MovementPattern[]
  slots: TrackSlot[]
  /**
   * THE THING WITHOUT WHICH THE DAY'S NAME IS UNTRUE (9 Oct 2026, decided as a
   * CSCS coach; docs/plans/a-shoulders-day-with-shoulder-work.md). A session's
   * label is a claim about its training effect and the person plans their week
   * by it, so a track whose pool holds none of these is not viable and the day
   * is built from `fallback_track` and takes THAT name.
   *
   * One mechanism for what were two hand-written lines in isTrackViable
   * ("Squat & Carry" needs a squat, "Push & Press" an overhead press) and a
   * rule nothing held at all for the four body-part days: "Shoulders & Abs"
   * was viable with twenty leg exercises to choose from, which is how it
   * became a third leg day. Empty means the track makes no such claim.
   *
   * Read by the generator (isTrackViable), the scorer (day_label_mismatch) and
   * the day-purpose gate, through dayHoldsDefiningWork — one question, asked
   * in one place.
   */
  defining_patterns: MovementPattern[]
  /** Substitution groups that also count as defining work. Rear-delt flyes and face pulls are filed as rows; on a shoulders day they are delt work. */
  defining_groups?: string[]
  /**
   * The NAMED day this one becomes when its pool holds no defining work. Tried
   * before the "richest track" search, because the richest track is a leg or
   * full-body one — which is the other route by which a chest or shoulders
   * day became a leg day (a bodyweight, shoulder-flagged bodybuilding week was
   * "Legs & Calves" on all four days).
   */
  fallback_track?: TrackFocus
  /** See BorrowSource. Read when a slot cannot be filled, and again when the day is still under its exercise count. */
  borrow?: BorrowSource[]
  /**
   * The most exercises of one pattern the GENERAL FILL may put on the day
   * (the named slots are not counted against it — they are the day's design).
   * Exists for one measured reason, see 'Chest & Triceps'.
   */
  fill_caps?: Partial<Record<MovementPattern, number>>
}

// ---------------------------------------------------------------------------
// Pattern-guaranteed slots (Final Generator Round, Fix 1)
// ---------------------------------------------------------------------------
// The pre-existing selection model filtered the pool down to a track's
// primary/secondary patterns, shuffled, and picked N — "filter then hope."
// primary_patterns for "Push & Press" is [horizontal_push, vertical_push]
// as an OR, so a session could legally land two horizontal presses and zero
// vertical ones; "Pull & Hinge" only REQUIRED hip_hinge, never horizontal
// AND vertical pull separately. Reviews converged on exactly this: "zero
// vertical pull in the entire week," "zero vertical pressing... no pike
// push-up, no handstand progression," repeated across nearly every profile
// despite "pull" or "push" broadly being present.
//
// Slots are filled IN ORDER, each one guaranteed a specific pattern (or
// nearest-pattern substitute, logged, if equipment/injury genuinely leaves
// nothing) rather than a shared pool everything competes for. Filled first,
// before the legacy pickFromTier/refill pass (kept below to top up to the
// duration-based exercise count) — see selectExercisesForTrack.
interface TrackSlot {
  /** Patterns that satisfy this slot, in preference order. */
  patterns: MovementPattern[]
  /**
   * Substitution groups that fill this slot INSTEAD of `patterns` — admitted
   * even where the group's movement_pattern is forbidden on the track. This is
   * how rear-delt work reaches a shoulders day: Rear Delt Flyes and Face Pulls
   * are filed as `horizontal_pull`, which that day forbids, and lifting the
   * ban would let rows in with them.
   */
  groups?: string[]
  /** Preferred DB tier — falls back to any tier if nothing at the preferred one is eligible. */
  tier: 'tier1_compound' | 'tier2_compound' | 'tier3_isolation' | 'cardio'
  /** Never silently dropped — falls through to NEAREST_PATTERN_FALLBACK and logs via trace if even that fails. */
  required: boolean
  /**
   * An ADDITION to a day that has room for it, never something a short day is
   * cut to make space for: filled only while the day is under its exercise
   * count. The one exception is in the selector — a slot that is the only
   * thing able to make the day's name true is filled regardless.
   */
  when_room?: boolean
  /**
   * 'legs': this slot is not the day's own work. It exists so the WEEK trains
   * legs twice on a split whose other days all forbid them. So it is skipped
   * where two other days already train legs, it is never the day's main lift,
   * and it is written last.
   */
  week_support?: 'legs'
}

// EXPORTED 11 Sep 2026 so the quality scorer can ask a day what its OWN track
// asked for. Until now the scorer checked coverage only at week level (push /
// pull / squat / hinge somewhere in the week), so a day could quietly lose the
// isolation slot its track named and still score full marks — which is how a
// Push & Press day shipped with a lateral raise and no tricep work at all,
// unnoticed. The definition is the honest source for "what should be on this
// day"; a second muscle table in quality-score.ts would be a copy to drift.
export const TRACKS: Record<TrackFocus, TrackDefinition> = {
  'Push & Press': {
    label: 'Push & Press',
    primary_patterns: ['horizontal_push', 'vertical_push'],
    secondary_patterns: ['isolation_tricep', 'isolation_shoulder', 'core'],
    forbidden_patterns: ['isolation_bicep', 'horizontal_pull', 'vertical_pull'],
    primer_patterns: ['horizontal_push', 'vertical_push'],
    required_patterns: [],
    defining_patterns: ['vertical_push'],
    slots: [
      { patterns: ['horizontal_push'], tier: 'tier1_compound', required: true },
      { patterns: ['vertical_push'], tier: 'tier2_compound', required: true },
      { patterns: ['isolation_tricep'], tier: 'tier3_isolation', required: false },
      { patterns: ['isolation_shoulder'], tier: 'tier3_isolation', required: false },
      { patterns: ['core'], tier: 'tier3_isolation', required: false },
    ],
  },
  'Pull & Hinge': {
    label: 'Pull & Hinge',
    primary_patterns: ['horizontal_pull', 'vertical_pull', 'hip_hinge'],
    secondary_patterns: ['isolation_bicep', 'isolation_hamstring', 'isolation_trap', 'core'],
    forbidden_patterns: ['isolation_tricep', 'horizontal_push', 'vertical_push'],
    primer_patterns: ['horizontal_pull', 'vertical_pull', 'hip_hinge'],
    required_patterns: ['hip_hinge'],
    defining_patterns: [],
    slots: [
      { patterns: ['hip_hinge'], tier: 'tier1_compound', required: true },
      { patterns: ['vertical_pull'], tier: 'tier2_compound', required: true },
      { patterns: ['horizontal_pull'], tier: 'tier2_compound', required: true },
      { patterns: ['isolation_bicep'], tier: 'tier3_isolation', required: false },
      { patterns: ['isolation_hamstring'], tier: 'tier3_isolation', required: false },
      // Where shrugs live now. Splitting isolation_trap out of
      // isolation_shoulder took away the (push-day) slot they used to fill;
      // a fix that left them unreachable would be worse than the bug.
      { patterns: ['isolation_trap'], tier: 'tier3_isolation', required: false },
      { patterns: ['core'], tier: 'tier3_isolation', required: false },
    ],
  },
  'Squat & Carry': {
    label: 'Squat & Carry',
    primary_patterns: ['knee_dominant', 'single_leg', 'carry'],
    secondary_patterns: ['isolation_quad', 'isolation_calf', 'core'],
    forbidden_patterns: ['horizontal_push', 'horizontal_pull', 'isolation_bicep', 'isolation_tricep'],
    primer_patterns: ['knee_dominant'],
    required_patterns: ['carry'],
    defining_patterns: ['knee_dominant', 'single_leg'],
    slots: [
      { patterns: ['knee_dominant'], tier: 'tier1_compound', required: true },
      { patterns: ['carry'], tier: 'tier2_compound', required: true },
      { patterns: ['single_leg'], tier: 'tier2_compound', required: false },
      { patterns: ['isolation_quad'], tier: 'tier3_isolation', required: false },
      { patterns: ['isolation_calf'], tier: 'tier3_isolation', required: false },
      { patterns: ['core'], tier: 'tier3_isolation', required: false },
    ],
  },
  // THE SQUAT DAY WITHOUT A CARRY (the QA walker, 11 Dec 2026; CSCS, mine): on a hypertrophy week the carry slot gives
  // way to upper-body volume, and on a fat-loss week a second carry day does. A 20-30 minute, four-day hypertrophy week
  // had about 4 chest and 6 back sets against 15 for legs, with a carry taking one of the lower day's three or four
  // places. A carry trains grip and trunk; it is not a hypertrophy driver for any muscle the goal is about, while chest
  // and back each had one short day a week. The place goes to ONE horizontal press or row (whichever plane the week
  // needs: a chest press where chest sits below back past the chest:back band, else a row), paired with the squat
  // as a non-competing pair. A conditioning or functional week keeps its carries. Chosen in generateExercisePlan's
  // day loop (goalTrackFor), never as a fallback; its upper slot is narrowed per week there.
  'Squat & Legs': {
    label: 'Squat & Legs',
    primary_patterns: ['knee_dominant', 'single_leg'],
    secondary_patterns: ['isolation_quad', 'isolation_calf', 'core'],
    forbidden_patterns: ['isolation_bicep', 'isolation_tricep'],
    primer_patterns: ['knee_dominant'],
    required_patterns: [],
    defining_patterns: ['knee_dominant', 'single_leg'],
    slots: [
      { patterns: ['knee_dominant'], tier: 'tier1_compound', required: true },
      { patterns: ['horizontal_pull', 'horizontal_push'], tier: 'tier2_compound', required: true },
      { patterns: ['single_leg'], tier: 'tier2_compound', required: false },
      { patterns: ['isolation_quad'], tier: 'tier3_isolation', required: false },
      { patterns: ['isolation_calf'], tier: 'tier3_isolation', required: false },
      { patterns: ['core'], tier: 'tier3_isolation', required: false },
    ],
  },
  // THE HINGE-LED LOWER DAY (the lead's QA walker, 11 Dec 2026; CSCS, the lead's 18 Nov rule "a week's lower-body main
  // lifts alternate squat and hinge"): an upper/lower week of four or six days had two "Squat & Carry" days and no
  // hinge-led day at all, so his week trained a back squat and a front squat as main lifts and hinged only with an RDL
  // accessory. The second lower day leads with the hinge, single-leg work and a squat accessory beside it.
  'Hinge & Legs': {
    label: 'Hinge & Legs',
    primary_patterns: ['hip_hinge', 'single_leg', 'knee_dominant'],
    secondary_patterns: ['isolation_hamstring', 'isolation_calf', 'core'],
    forbidden_patterns: ['horizontal_push', 'horizontal_pull', 'isolation_bicep', 'isolation_tricep'],
    primer_patterns: ['hip_hinge'],
    required_patterns: [],
    defining_patterns: ['hip_hinge'],
    slots: [
      { patterns: ['hip_hinge'], tier: 'tier1_compound', required: true },
      { patterns: ['single_leg'], tier: 'tier2_compound', required: true },
      { patterns: ['knee_dominant'], tier: 'tier2_compound', required: false },
      { patterns: ['isolation_hamstring'], tier: 'tier3_isolation', required: false },
      { patterns: ['isolation_calf'], tier: 'tier3_isolation', required: false },
      { patterns: ['core'], tier: 'tier3_isolation', required: false },
    ],
  },
  'Upper Pull & Core': {
    label: 'Upper Pull & Core',
    primary_patterns: ['vertical_pull', 'horizontal_pull'],
    // isolation_shoulder here is REAR-delt work on a pull day, which is
    // ordinary. It could already serve a shrug too — correctly, but by the
    // same accident that made 'Push & Press' serve one incorrectly. The two
    // are now separate slots that each mean what they say.
    secondary_patterns: ['core', 'isolation_bicep', 'isolation_shoulder', 'isolation_trap'],
    forbidden_patterns: ['isolation_tricep', 'horizontal_push'],
    primer_patterns: ['vertical_pull', 'horizontal_pull'],
    required_patterns: ['core'],
    defining_patterns: [],
    slots: [
      { patterns: ['vertical_pull'], tier: 'tier1_compound', required: true },
      { patterns: ['horizontal_pull'], tier: 'tier2_compound', required: true },
      { patterns: ['isolation_bicep'], tier: 'tier3_isolation', required: false },
      { patterns: ['isolation_shoulder'], tier: 'tier3_isolation', required: false },
      { patterns: ['isolation_trap'], tier: 'tier3_isolation', required: false },
      { patterns: ['core'], tier: 'tier3_isolation', required: true },
    ],
  },
  'Full Body Power': {
    label: 'Full Body Power',
    primary_patterns: ['hip_hinge', 'knee_dominant', 'horizontal_push', 'vertical_pull'],
    secondary_patterns: ['single_leg', 'core'],
    forbidden_patterns: [],
    primer_patterns: ['hip_hinge', 'knee_dominant', 'horizontal_push', 'vertical_pull'],
    required_patterns: [],
    defining_patterns: [],
    slots: [
      { patterns: ['knee_dominant', 'hip_hinge'], tier: 'tier1_compound', required: true },
      { patterns: ['horizontal_push'], tier: 'tier2_compound', required: true },
      { patterns: ['vertical_pull', 'horizontal_pull'], tier: 'tier2_compound', required: true },
      { patterns: ['single_leg'], tier: 'tier2_compound', required: false },
      { patterns: ['core'], tier: 'tier3_isolation', required: false },
    ],
  },
  // THE SAME SESSION, NAMED FOR WHAT IT IS (21 Nov 2026): used when the plan has no power block, so
  // "Power" named work the day does not hold. Only ever reached by fullBodyTrackName; getViableTrack's ranking skips it.
  'Full Body Strength': {
    label: 'Full Body Strength',
    primary_patterns: ['hip_hinge', 'knee_dominant', 'horizontal_push', 'vertical_pull'],
    secondary_patterns: ['single_leg', 'core'],
    forbidden_patterns: [],
    primer_patterns: ['hip_hinge', 'knee_dominant', 'horizontal_push', 'vertical_pull'],
    required_patterns: [],
    defining_patterns: [],
    slots: [
      { patterns: ['knee_dominant', 'hip_hinge'], tier: 'tier1_compound', required: true },
      { patterns: ['horizontal_push'], tier: 'tier2_compound', required: true },
      { patterns: ['vertical_pull', 'horizontal_pull'], tier: 'tier2_compound', required: true },
      { patterns: ['single_leg'], tier: 'tier2_compound', required: false },
      { patterns: ['core'], tier: 'tier3_isolation', required: false },
    ],
  },
  'Conditioning & Core': {
    label: 'Conditioning & Core',
    primary_patterns: ['cardio'],
    secondary_patterns: ['core'],
    forbidden_patterns: [],
    primer_patterns: ['cardio'],
    required_patterns: ['core'],
    defining_patterns: [],
    slots: [
      { patterns: ['cardio'], tier: 'cardio', required: true },
      { patterns: ['core'], tier: 'tier3_isolation', required: true },
    ],
  },
  'Chest & Triceps': {
    label: 'Chest & Triceps',
    primary_patterns: ['horizontal_push'],
    secondary_patterns: ['isolation_tricep'],
    forbidden_patterns: ['horizontal_pull', 'vertical_pull', 'hip_hinge', 'knee_dominant', 'single_leg', 'carry', 'isolation_bicep', 'isolation_hamstring', 'isolation_quad', 'isolation_calf'],
    primer_patterns: ['horizontal_push'],
    required_patterns: [],
    defining_patterns: ['horizontal_push'],
    fallback_track: 'Upper Pull & Core',
    // What a thin chest day takes before its time goes to optional mobility:
    // rear delts, then traps, then trunk. Decided as a CSCS coach, 9 Oct 2026.
    // When pressing is what the flag has removed, a coach biases the freed
    // volume to the posterior shoulder and the trunk — her 24 Sep ruling ("a
    // coach prescribes more pulling than pressing when pressing is what
    // hurts") — and an optional stretch is not a substitute for training
    // volume the person has the time and the capacity for.
    borrow: [{ groups: ['rear_delt'] }, { patterns: ['isolation_trap'] }, { patterns: ['core'] }, { patterns: ['core'] }],
    // TWO TRICEPS MOVEMENTS, NOT FOUR. Splitting the triceps family (9 Oct
    // 2026) is what lets the two triceps SLOTS above both fill; it also handed
    // the general fill three triceps families where it had one, and a long
    // uninjured chest day came out as four chest movements and four triceps.
    // Measured across the muscle-balance sweep (648 loading weeks, uninjured,
    // full gym): chest sets fell a tenth, 7,535 to 6,789, and back:chest went
    // from 1.62 to 1.82 — the wrong way for a ratio the app works to bring
    // DOWN. The split was for the day that had one triceps exercise, not a
    // licence to trade pressing for arm work, so the fill stops at the two the
    // slots are for and goes back to chest.
    fill_caps: { isolation_tricep: 2 },
    slots: [
      { patterns: ['horizontal_push'], tier: 'tier1_compound', required: true },
      { patterns: ['horizontal_push'], tier: 'tier2_compound', required: false },
      { patterns: ['isolation_tricep'], tier: 'tier3_isolation', required: false },
      { patterns: ['isolation_tricep'], tier: 'tier3_isolation', required: false },
    ],
  },
  'Back & Biceps': {
    label: 'Back & Biceps',
    primary_patterns: ['horizontal_pull', 'vertical_pull'],
    // NO isolation_trap slot here, despite a dedicated back day being the
    // textbook home for shrugs. Measured: swapping the second bicep slot for
    // one put this track's 30-45min sessions at 43min against a 37min budget
    // — 4 duration failures in an audit that was otherwise at zero. This
    // track is already at its time ceiling at the short tier, and shrugs have
    // two other homes ('Pull & Hinge', 'Upper Pull & Core') carrying 54 of
    // their 66 measured placements. Worth revisiting if this track's budget
    // ever loosens; not worth buying with a duration overrun.
    secondary_patterns: ['isolation_bicep'],
    forbidden_patterns: ['horizontal_push', 'vertical_push', 'hip_hinge', 'knee_dominant', 'single_leg', 'carry', 'isolation_tricep', 'isolation_shoulder', 'isolation_quad', 'isolation_calf'],
    primer_patterns: ['horizontal_pull', 'vertical_pull'],
    required_patterns: [],
    defining_patterns: ['horizontal_pull', 'vertical_pull'],
    // No named fallback, and that is measured rather than assumed: where this
    // day cannot be built (bodyweight kit with a shoulder flag — one row, one
    // curl) the existing search makes it a second leg day, and with the chest
    // and shoulders days becoming "Upper Pull & Core" the week is legs twice
    // and pulling twice, which is what a coach would write for that kit.
    //
    // Traps, then trunk, when it is thin. A back day is the textbook home for
    // shrugs (see the note above on why they have no SLOT here); a shoulder
    // flag removes every pull-up and pulldown and left a full-gym back day at
    // one row, one curl and one rear-delt movement — nine sets and forty
    // minutes of optional mobility.
    borrow: [{ patterns: ['isolation_trap'] }, { patterns: ['core'] }, { patterns: ['core'] }],
    slots: [
      { patterns: ['vertical_pull'], tier: 'tier1_compound', required: true },
      { patterns: ['horizontal_pull'], tier: 'tier2_compound', required: true },
      { patterns: ['isolation_bicep'], tier: 'tier3_isolation', required: false },
      { patterns: ['isolation_bicep'], tier: 'tier3_isolation', required: false },
    ],
  },
  'Legs & Calves': {
    label: 'Legs & Calves',
    primary_patterns: ['knee_dominant', 'hip_hinge', 'single_leg'],
    secondary_patterns: ['isolation_quad', 'isolation_hamstring', 'isolation_calf'],
    forbidden_patterns: ['horizontal_push', 'horizontal_pull', 'vertical_push', 'vertical_pull', 'isolation_bicep', 'isolation_tricep', 'isolation_shoulder'],
    primer_patterns: ['knee_dominant', 'hip_hinge'],
    required_patterns: [],
    defining_patterns: ['knee_dominant', 'hip_hinge', 'single_leg'],
    slots: [
      { patterns: ['knee_dominant'], tier: 'tier1_compound', required: true },
      { patterns: ['hip_hinge'], tier: 'tier2_compound', required: true },
      { patterns: ['single_leg'], tier: 'tier2_compound', required: false },
      { patterns: ['isolation_quad'], tier: 'tier3_isolation', required: false },
      { patterns: ['isolation_hamstring'], tier: 'tier3_isolation', required: false },
      // REQUIRED SINCE 15 Nov 2026 (CSCS, mine; Marcus's "Legs & Calves" day had no calf work). The day is named for
      // its calves, and measured on 1,152 seeded loading days a calf exercise was missing from 60% at 30-45 minutes
      // and from every one at 20-30: an optional slot is the first thing a short session sheds. Calf raises cost
      // about three minutes and load no other joint, so the day keeps one and sheds a quad or hamstring isolation.
      { patterns: ['isolation_calf'], tier: 'tier3_isolation', required: true },
    ],
  },
  'Shoulders & Abs': {
    label: 'Shoulders & Abs',
    // LEGS ARE NOT PRIMARY HERE, since 9 Oct 2026. They were — the three leg
    // patterns were added so a four-day body-part split trains legs twice,
    // with a comment saying "not a second leg day". But primary patterns are
    // what the general fill draws from once the named slots are done, and
    // every overhead press is one movement family, so after one press the only
    // compounds left to fill with were legs. Measured on 2,304 seeded
    // bodybuilding plans: 706 of 1,536 UNINJURED plans had three or more leg
    // compounds on this day (16 of 16 at 60 minutes and over), and with a
    // shoulder flag its main lift at full gym was Trap Bar Deadlift. The one
    // slot that asks for legs stays (below); the fill no longer can.
    primary_patterns: ['vertical_push', 'isolation_shoulder'],
    secondary_patterns: ['core'],
    // hip_hinge/knee_dominant/single_leg deliberately NOT forbidden — see
    // the leg-accessory slot below. A traditional 4-day body-part split
    // (Chest & Triceps / Back & Biceps / Legs & Calves / Shoulders & Abs)
    // otherwise trains legs on exactly one day out of four; every other
    // day's forbidden_patterns explicitly excludes squat/hinge by design
    // (a chest day isn't supposed to do legs), which left NOTHING for
    // balanceWeeklyStructure's leg-day-coverage pass to add to. Reviews
    // and this round's own audit both converged on "legs trained once a
    // week" for exactly this split.
    //
    // horizontal_pull stays forbidden. Rear-delt work gets in through its own
    // slot, by substitution group; a row gets in only through `borrow`, on a
    // day that could not otherwise be filled.
    forbidden_patterns: ['horizontal_push', 'horizontal_pull', 'vertical_pull', 'carry', 'isolation_bicep', 'isolation_tricep', 'isolation_quad', 'isolation_calf'],
    // The track's real primary emphasis — the rule every track uses. The leg
    // patterns left with the leg patterns above.
    primer_patterns: ['vertical_push'],
    required_patterns: ['core'],
    defining_patterns: ['vertical_push', 'isolation_shoulder'],
    defining_groups: ['rear_delt'],
    fallback_track: 'Upper Pull & Core',
    // A row, then a trap or biceps movement: what a coach moves freed shoulder
    // volume to (upper-body pulling and the shoulder girdle), not a third leg
    // session forty-eight hours after leg day. Rows are tier-2 here by
    // construction — borrowed work never becomes the day's main lift.
    borrow: [{ groups: ['row'] }, { patterns: ['isolation_trap'] }, { patterns: ['isolation_bicep'] }],
    slots: [
      { patterns: ['vertical_push'], tier: 'tier1_compound', required: true },
      { patterns: ['isolation_shoulder'], tier: 'tier3_isolation', required: false },
      { patterns: ['core'], tier: 'tier3_isolation', required: true },
      // Rear delts are a third of the shoulder and the part a pressing-heavy
      // week under-trains. Where the day has room; and ALWAYS where it is the
      // only delt work the pool holds (a shoulder flag removes every press and
      // every raise and leaves this).
      { patterns: [], groups: ['rear_delt'], tier: 'tier3_isolation', required: false, when_room: true },
      { patterns: ['core'], tier: 'tier3_isolation', required: false, when_room: true },
      // A light unilateral leg accessory — not a second leg day, just
      // enough real exposure to satisfy "legs >=2 days/week" without
      // turning a shoulders day into a squat day. See TrackSlot.week_support
      // for what makes that true rather than hoped.
      { patterns: ['single_leg', 'knee_dominant', 'hip_hinge'], tier: 'tier2_compound', required: true, week_support: 'legs' },
    ],
  },
}

/**
 * DOES THIS DAY HOLD WHAT ITS NAME SAYS? One question, one place: the
 * generator asks it of a pool (isTrackViable), the scorer of a finished day
 * (day_label_mismatch), and the day-purpose gate of both.
 *
 * A warm-up drill never counts. Band pull-aparts are preparation for the
 * session, not the shoulder work of a shoulders day.
 */
export function dayHoldsDefiningWork(focus: string, entries: readonly ExerciseEntry[]): boolean {
  const track = TRACKS[focus as TrackFocus]
  if (!track) return true
  const groups = track.defining_groups ?? []
  if (track.defining_patterns.length === 0 && groups.length === 0) return true
  return entries.some(e =>
    e.mechanics_tier !== 'primer' &&
    (track.defining_patterns.includes(e.movement_pattern) || groups.includes(e.substitution_group)))
}

/** A day named for legs holds at least a squat pattern and a hinge or a second leg movement (26 Dec 2026, the lead's CSCS ruling). */
const isCompoundLift = (e: ExerciseEntry): boolean => e.mechanics_tier === 'tier1_compound' || e.mechanics_tier === 'tier2_compound'
export function legDayHolds(focus: string, entries: readonly ExerciseEntry[]): boolean {
  if (!/Squat|Legs/.test(focus)) return true
  const legs = entries.filter(e => e.mechanics_tier !== 'primer' && ['knee_dominant', 'single_leg', 'hip_hinge', 'isolation_quad', 'isolation_hamstring'].includes(e.movement_pattern))
  return legs.length >= 2 && legs.some(e => e.movement_pattern === 'knee_dominant' || e.movement_pattern === 'single_leg')
}

/**
 * A leg movement on a day whose own work is not legs — the pick a
 * `week_support: 'legs'` slot made. Derived from the day's name and the
 * movement, so nothing has to be stored on the plan to know it.
 *
 * Read by the duration top-up, which must not grow it: the slot is "a light
 * leg accessory", and a top-up that takes it to four sets beside a two-set
 * press makes legs the biggest dose on a shoulders day by another route.
 */
export function isWeekSupportLeg(focus: string, entry: ExerciseEntry): boolean {
  const track = TRACKS[focus as TrackFocus]
  const slot = track?.slots.find(sl => sl.week_support === 'legs')
  if (!track || !slot || !slot.patterns.includes(entry.movement_pattern)) return false
  return ![...track.primary_patterns, ...track.secondary_patterns].includes(entry.movement_pattern)
}

/** True for a track whose own work is legs — used to decide whether the WEEK already trains them twice. */
const UPPER_NAMED: ReadonlySet<TrackFocus> = new Set(['Push & Press', 'Upper Pull & Core', 'Chest & Triceps', 'Back & Biceps', 'Shoulders & Abs'])
function isLegTrack(focus: TrackFocus): boolean {
  return trackTrainsLegs(TRACKS[focus])
}

/** The lower-body pattern a track's main-lift slot is FIXED to: a squat, a hinge, or null (no lower main lift, or it may be either). */
function fixedLowerMainPattern(track: TrackDefinition): 'knee_dominant' | 'hip_hinge' | null {
  const slot = track.slots.find(s => s.tier === 'tier1_compound')
  if (!slot) return null
  const squat = slot.patterns.includes('knee_dominant'), hinge = slot.patterns.includes('hip_hinge')
  return squat && !hinge ? 'knee_dominant' : hinge && !squat ? 'hip_hinge' : null
}

/** A track whose main lift is a lower-body compound (its tier-1 slot may be a squat, a hinge or single-leg work): a heavy leg
 *  day as hard-days.ts reads one, asked of the track before any day is filled (his 20 Dec 2026 "Heavy on class days"). */
export function isLegMainTrack(focus: string): boolean {
  const slot = TRACKS[focus as TrackFocus]?.slots.find(s => s.tier === 'tier1_compound')
  return !!slot && slot.patterns.some(p => p === 'knee_dominant' || p === 'hip_hinge' || p === 'single_leg')
}

/** The same question asked of the track itself, for code that holds the definition rather than its name. */
function trackTrainsLegs(track: TrackDefinition): boolean {
  return track.primary_patterns.some(p => p === 'knee_dominant' || p === 'hip_hinge' || p === 'single_leg')
}

/** The leg movement patterns: compound and isolation. */
const LEG_MOVEMENT_PATTERNS: ReadonlySet<string> = new Set(['knee_dominant', 'hip_hinge', 'single_leg', 'lunge', 'isolation_quad', 'isolation_hamstring', 'isolation_hip', 'isolation_calf', 'isolation_glute'])

export function isLegPattern(pattern: string): boolean {
  return LEG_MOVEMENT_PATTERNS.has(pattern)
}

/**
 * Is this day ABOUT legs? A day whose name the engine does not know counts as one, so nothing is taken off a day
 * nobody can describe (the cautious answer for an ease-off: the old same-pattern replacement).
 */
export function isLegDay(focus: string): boolean {
  const track = TRACKS[focus as TrackFocus]
  return !track || isLegTrack(focus as TrackFocus)
}

/**
 * The day's OWN kind of work, in the order its name puts it: primary patterns, then secondary, never a leg pattern.
 * Shoulders & Abs: an overhead press, a raise, core. Read by the ease-off (Ashley, 20 Oct 2026, "Work for that day
 * instead") when a leg movement leaves a day that is not about legs.
 */
export function daysOwnPatterns(focus: string): MovementPattern[] {
  const track = TRACKS[focus as TrackFocus]
  if (!track) return []
  return [...new Set([...track.primary_patterns, ...track.secondary_patterns])].filter(p => !isLegPattern(p))
}

/**
 * The same pattern set selectExercisesForTrack's primer filter matches
 * against, exported so quality-score.ts's primerFit dimension can check a
 * chosen primer's fit without re-deriving (and risking drift from) this
 * track's real primer_patterns. `focus` is a WorkoutDay.focus string, which
 * is always a TrackFocus value at runtime — returns [] for anything else
 * (a rest/off day, or a focus this map doesn't know) rather than throwing.
 */
export function primerPatternsForTrack(focus: string): MovementPattern[] {
  return TRACKS[focus as TrackFocus]?.primer_patterns ?? []
}

// ---------------------------------------------------------------------------
// Style config (data-driven, not if/else)
// ---------------------------------------------------------------------------

interface StyleConfig {
  setRange: { tier1: number; tier2: number; tier3: number }
  repRange: { tier1: string; tier2: string; tier3: string }
  restSeconds: { tier1: number; tier2: number; tier3: number }
  conditioningRatio: number
  requiresPatterns?: MovementPattern[]
}

/**
 * Exported since 18 Sep 2026 for the same reason PHASE_CONFIGS was: a gate that
 * must know the lowest rest a style may legitimately ask for has to read the
 * style's own row, not a number measured once and left to go stale. Data only.
 */
export const STYLE_CONFIGS: Record<TrainingStyle, StyleConfig> = {
  bodybuilding: {
    setRange: { tier1: 4, tier2: 3, tier3: 3 },
    repRange: { tier1: '6-8', tier2: '8-12', tier3: '12-15' },
    restSeconds: { tier1: 120, tier2: 120, tier3: 60 },
    conditioningRatio: 0,
  },
  functional: {
    setRange: { tier1: 4, tier2: 3, tier3: 3 },
    repRange: { tier1: '5-8', tier2: '8-12', tier3: '12-15' },
    restSeconds: { tier1: 90, tier2: 75, tier3: 60 },
    conditioningRatio: 0.15,
  },
  combat: {
    setRange: { tier1: 4, tier2: 3, tier3: 3 },
    repRange: { tier1: '3-5', tier2: '6-8', tier3: '12-15' },
    restSeconds: { tier1: 75, tier2: 60, tier3: 45 },
    conditioningRatio: 0.25,
    requiresPatterns: ['core', 'carry'],
  },
  hybrid: {
    setRange: { tier1: 4, tier2: 3, tier3: 3 },
    repRange: { tier1: '6-10', tier2: '8-12', tier3: '12-15' },
    restSeconds: { tier1: 90, tier2: 75, tier3: 60 },
    conditioningRatio: 0.1,
  },
}

// ---------------------------------------------------------------------------
// Equipment access sets
// ---------------------------------------------------------------------------

const EQUIPMENT_SETS: Record<EquipmentAccess, Set<string> | null> = {
  full_gym: null,
  home_gym: new Set([
    'barbell', 'dumbbells', 'dumbbell', 'bench', 'incline bench', 'pull-up bar',
    'dip bars', 'kettlebell', 'resistance band', 'plyo box', 'ab wheel',
    'bodyweight', 'EZ bar', 'squat rack', 'trap bar', 'medicine ball', 'jump rope',
    'weighted backpack',
  ]),
  minimalist: new Set([
    'kettlebell', 'resistance band', 'bodyweight', 'dumbbells', 'dumbbell',
    'pull-up bar', 'jump rope', 'medicine ball', 'plyo box', 'ab wheel',
    'weighted backpack',
  ]),
  // BODYWEIGHT ONLY MEANS NO KIT (his ruling 14 Nov 2026, "Nothing ticked", from Margaret's setup): no pull-up bar
  // and no weighted bag are assumed. Someone who has either ticks it on the kit screen (setup or Profile), and the
  // kit list adds it. It partly reverses his 9 Sep "fix the words", which kept a bar and a bag on this tier so no
  // plan changed. Measured on 768 bodyweight profiles: 0 below the 7.2 floor either way, mean 11.61 -> 11.84;
  // every week still pulls (table and towel rows), pull:push about 1.4:1; vertical pulling goes, with the bar.
  bodyweight: new Set(['bodyweight']),
}

// ---------------------------------------------------------------------------
// Equipment QUALITY — how well an implement loads a working set
// ---------------------------------------------------------------------------
// EQUIPMENT_SETS above answers "can they physically do this?". This answers
// the separate question "is this the best tool they own for the job?", which
// nothing asked until now: equipment was a filter and never a preference, so
// for a full-gym trainee a resistance band and a cable stack scored
// IDENTICALLY in a tricep slot and the pick came down to the +/-0.3 jitter.
// That is the whole mechanism behind "why is there a band in my full gym" —
// not a broken filter, just an absent preference.
//
// Deliberately keyed on the IMPLEMENT, not on exercise names. The existing
// REGRESSION_VARIATIONS list (periodization.ts) demotes easier variants by
// hardcoded name, which means every exercise added later starts unranked;
// keying on equipment means a new band exercise is ranked correctly the day
// it's added, with no list to maintain.
//
// NOT a blacklist. A band is the right answer often — see the injury note on
// scoreCandidate's equipment_fit factor: injury filtering runs BEFORE
// scoring, so when a shoulder rules out pushdowns the band is the only
// survivor and wins regardless of this rank.
//
// Absent from this map = unranked = contributes nothing:
//   - accessories that aren't the loading implement at all ('bench',
//     'incline bench', 'squat rack', 'box')
//   - cardio machines ('treadmill', 'rowing machine', 'stationary bike',
//     'elliptical machine', 'battle ropes', 'jump rope') — these are picked
//     by the cardio reservation, not ranked against strength implements, and
//     ranking a treadmill against a barbell is a category error.
// Both cases fall through to a 0 contribution rather than a low one, so an
// unranked entry is never quietly penalised for being unranked.
/**
 * TRUNK WORK KEEPS ITS OWN REPS (his "yes fix all five", 21 Nov 2026; CSCS, mine). A strength block takes a squat to
 * 3-5; it took hanging leg raises and ab-wheel rollouts (catalogued tier 2) to 6-8 with it. The trunk's job in lifting
 * is to hold position under fatigue, trained with 8 or more controlled reps (or a hold), never a heavy low-rep set.
 */
const CORE_REP_FLOOR = 8

/**
 * Rows whose weight is capped by the plank you hold, not the back you train (21 Nov 2026, CSCS): a renegade row is
 * anti-rotation work first, so on a muscle-gain plan it ranks below a row the back can actually load.
 */
const STABILITY_LIMITED_FOR_HYPERTROPHY: ReadonlySet<string> = new Set(['Renegade Row'])

/** Household furniture standing in for a machine or a bench (bestEquipmentRank). */
const IMPROVISED_FURNITURE: ReadonlySet<string> = new Set(['Chair Leg Extension', 'Chair Dips', 'Table Row', 'Towel Row'])

export const EQUIPMENT_QUALITY: Record<string, 'high' | 'medium' | 'low'> = {
  // Externally loaded in fine increments — the tools a working set is
  // actually built on.
  barbell: 'high',
  'EZ bar': 'high',
  'trap bar': 'high',
  't-bar': 'high',
  'cable machine': 'high',
  machine: 'high',
  'leg press machine': 'high',
  'hack squat machine': 'high',
  'assisted pull-up machine': 'high',
  // ADDED 21 Sep 2026. These six strings arrived with the 12 Sep machine-floor
  // catalogue expansion and were added to LOADED_EQUIPMENT (load-prescription.ts)
  // the next day, but never copied here — the exact "a map went stale against
  // a catalogue expansion" shape that fix was itself the model for. Left
  // unranked, `bestEquipmentRank` returned null for them (not 'low'), so they
  // silently could never be recognised as the better implement a band or
  // backpack should be demoted in favour of, and a Smith Machine Squat or a
  // Hip Thrust scored equipment_fit = 0 against a Leg Press's +1 for no reason
  // a trainee could see.
  'smith machine': 'high',
  'belt squat machine': 'high',
  'hip thrust machine': 'high',
  'glute kickback machine': 'high',
  'hip abduction machine': 'high',
  'hip adduction machine': 'high',
  // ADDED 23 Sep 2026, in the SAME commit as the catalogue entries — the
  // exact discipline the note above exists to demand. Ashley's "more
  // machines to select from" ask brought six new equipment strings, all
  // fine-increment loaded implements exactly like every other 'high' entry
  // in this table.
  'standing calf raise machine': 'high',
  'rotary torso machine': 'high',
  'back extension machine': 'high',
  'reverse hyper machine': 'high',
  'multi-hip machine': 'high',
  't-bar row machine': 'high',
  // 'dumbbells' (two implements, one per hand) and 'dumbbell' (ONE implement,
  // held centrally) are listed SEPARATELY and deliberately. They are not a
  // typo for each other: loadingMode() (load-prescription.ts:415) reads that
  // distinction to decide whether to halve the prescribed weight and label it
  // "per hand". Collapsing them doubles the prescribed load on goblet squats,
  // carries and swings, and TypeScript cannot catch it because both are
  // string[]. They rank the same here, which costs nothing — but they must
  // stay two keys.
  dumbbells: 'high',
  dumbbell: 'high',
  kettlebell: 'high',
  'dip bars': 'high',
  'pull-up bar': 'high',
  // CORRECTED 22 Sep 2026. The comment above used to list 'farmer handles'
  // among the furniture-like exclusions ('bench', 'squat rack') — wrong: the
  // catalogue's one use of it (Farmer's Walk) has `equipment_alternatives:
  // true` against 'dumbbells' with its own comment "Either implement carries
  // the same way" — a real loadable carry handle, not an accessory. Currently
  // a no-op (the same entry always lists 'dumbbells' too, which already
  // dominates the max in bestEquipmentRank/carriesExternalLoad), but left
  // unranked it would have been the same silently-invisible gap as the six
  // machine strings fixed 21 Sep the moment any future entry uses it alone.
  'farmer handles': 'high',
  // Real training tools whose load is fixed, coarse, or capped by the
  // trainee's own mass.
  bodyweight: 'medium',
  'ab wheel': 'medium',
  'medicine ball': 'medium',
  'plyo box': 'medium',
  // Loadable, but by an accommodating resistance curve (lightest exactly
  // where a muscle is strongest) or in crude, unrepeatable increments.
  'resistance band': 'low',
  'weighted backpack': 'low',
}

/**
 * The best-ranked implement this exercise actually uses, or null when none of
 * its equipment is ranked (pure cardio, or an accessory-only entry).
 *
 * Takes the MAXIMUM rather than the minimum because the equipment array means
 * two different things depending on `equipment_alternatives`: with the flag
 * it's a list of interchangeable options (['barbell','dumbbells'] — either
 * works), without it every item is required (['dumbbells','bench'] — the
 * bench is furniture, not the load). Max is right in both readings: the best
 * option they'd choose, or the primary implement rather than its furniture.
 */
export function bestEquipmentRank(entry: ExerciseEntry): 'high' | 'medium' | 'low' | null {
  // IMPROVISED KIT IS IMPROVISED WHATEVER ELSE IT LISTS (21 Nov 2026, the four leftovers): a backpack row lists
  // 'bodyweight' so a bodyweight trainee can have it, and that 'medium' won over the backpack's 'low', so the
  // improvised-over-real penalty never fired: a backpack row in 331 of 1,024 gym plans, a chair leg extension in 267.
  if (entry.equipment.includes('weighted backpack') || IMPROVISED_FURNITURE.has(entry.name)) return 'low'
  let best: 'high' | 'medium' | 'low' | null = null
  for (const eq of entry.equipment) {
    const rank = EQUIPMENT_QUALITY[eq]
    if (!rank) continue
    if (rank === 'high') return 'high'
    if (rank === 'medium' || best === null) best = rank
  }
  return best
}

/**
 * Two places where "the band is a compromise" is simply false, so the
 * preference must not apply — Ashley's ruling, after a full-grid measurement
 * showed the first draft demoting both:
 *
 * 1. REHAB WORK (`indicated_joints` non-empty). A banded terminal knee
 *    extension is prescribed for a knee BECAUSE of the band's accommodating
 *    resistance — light where the joint is vulnerable, building as it
 *    straightens. Ranking it below an unloaded quad set inverted the point of
 *    the exercise: measured at a 90% drop (1637 -> 162 appearances across the
 *    grid) before this exemption existed.
 * 2. CORE WORK (`movement_pattern === 'core'`). Anti-rotation and
 *    anti-extension work isn't judged by how much load an implement carries —
 *    the resistance of a band or cable IS the exercise. Pallof Press is the
 *    clearest case: its equipment reads ['resistance band'] only because the
 *    array is AND-ed during filtering, so tagging the cable too would have
 *    narrowed it to full-gym-only (see its own comment in exercise-db.ts) —
 *    its form cues literally say "band or cable". The tag is an availability
 *    floor, not a claim about the right tool, and reading it as the latter
 *    cost it 29% of its appearances.
 *
 * Applied to the CANDIDATE, which makes it symmetric where it matters: every
 * candidate in a core slot scores 0 here, so core selection is left exactly
 * as it was rather than being re-ranked by implement.
 */
export function isEquipmentQualityExempt(entry: ExerciseEntry): boolean {
  return entry.movement_pattern === 'core' || (entry.indicated_joints?.length ?? 0) > 0
}

/**
 * Tiers where preferring the better implement is a real choice.
 *
 * `bodyweight` is excluded outright: that trainee owns bodyweight, a pull-up
 * bar and a backpack, so a band-style "make do" option genuinely IS their
 * best available tool and demoting it would be demoting the only thing they
 * have. Every other tier owns dumbbells or better, so the preference has
 * something to prefer.
 */
export const EQUIPMENT_QUALITY_TIERS = new Set<EquipmentAccess>(['full_gym', 'home_gym', 'minimalist'])

/**
 * The pool a ROTATION may move within, with improvised kit removed wherever
 * the same movement has a properly-loading option.
 *
 * scoreCandidate's equipment_fit only ever runs at initial selection.
 * rotateVariation picks by modular arithmetic over an alphabetically sorted
 * list with no scoring at all, so on 8 Sep 2026 a full-gym plan could rotate
 * from a dumbbell lateral raise to a BACKPACK one — "Backpack Lateral Raise"
 * sorts to index 0 — and nothing in the rotation could see the difference.
 * Measured across the style grid before this existed: 310 prescribed
 * exercises used improvised kit while a better peer sat in the same pool, and
 * 309 of them were in weeks 2 and later, where no gate was looking.
 *
 * Scoped by substitution_group AND tier, so it can only remove an option that
 * has a genuine equivalent: a trainee whose only lateral raise really is a
 * backpack keeps it. Exempt entries (core work, rehab-indicated) are left
 * alone for the reasons isEquipmentQualityExempt records.
 */
/** The same pool, with every entry that has a better-loading equivalent in it moved to the end (order otherwise kept). */
export function realKitFirst(pool: ExerciseEntry[], equipmentAccess?: EquipmentAccess): ExerciseEntry[] {
  if (!equipmentAccess || !EQUIPMENT_QUALITY_TIERS.has(equipmentAccess)) return pool
  const worse = new Set(pool.filter(e => hasBetterLoadingPeer(e, pool)).map(e => e.name))
  if (worse.size === 0) return pool
  return [...pool.filter(e => !worse.has(e.name)), ...pool.filter(e => worse.has(e.name))]
}

export function poolForRotation(pool: ExerciseEntry[], equipmentAccess?: EquipmentAccess): ExerciseEntry[] {
  if (!equipmentAccess || !EQUIPMENT_QUALITY_TIERS.has(equipmentAccess)) return pool
  return pool.filter(e => !hasBetterLoadingPeer(e, pool))
}

/**
 * Does this person own a properly-loading equivalent of this exercise?
 *
 * ONE definition, because there were three and they disagreed — measured
 * 20 Sep 2026. Rotation asked it on `substitution_group`, initial selection
 * asked it on `movement_pattern` within one slot's shortlist, and the quality
 * scorer asked it pool-wide on `movement_pattern`. A full-gym member could be
 * handed a Backpack Curl while barbell, dumbbell, cable and machine curls sat
 * in their pool, because the only predicate that would have caught it ran
 * after the pick was already made.
 *
 * `substitution_group` rather than `movement_pattern`, following rotation:
 * it is the tighter notion of "a genuine equivalent", and the catalogue
 * already maintains it. Scapular Pull-Ups is `scapular_control`, not
 * `vertical_pull` — the catalogue already records that it is not a substitute
 * for a lat pulldown, and the two looser predicates could not see that.
 *
 * Exempt entries (core, rehab-indicated) are never "worse": the band is the
 * point of a banded terminal knee extension.
 */
export function hasBetterLoadingPeer(entry: ExerciseEntry, pool: ExerciseEntry[]): boolean {
  if (isEquipmentQualityExempt(entry) || bestEquipmentRank(entry) !== 'low') return false
  return pool.some(o =>
    o.substitution_group === entry.substitution_group &&
    o.mechanics_tier === entry.mechanics_tier &&
    bestEquipmentRank(o) === 'high' &&
    carriesExternalLoad(o))
}

/**
 * IS THIS BAND OR IMPROVISED MOVE THE WRONG PICK FOR THIS SESSION (26 Nov 2026, CSCS, mine)? Two cases, and one that is
 * not. A COPY of a loadable move in the kit is always wrong: a Backpack Front Raise beside Front Raises is the same
 * movement on kit that cannot be stepped up. A DIFFERENT movement is wrong while a loadable equivalent is still off
 * the session, because that one should go in first (Chair Dips taken while three dumbbell triceps moves sat unused).
 * And it is RIGHT once every loadable equivalent is already on the session: a sore shoulder leaves one weighted
 * triceps move, the kickback, and a band pushdown is then a real second movement, which the dumbbell pack's "two
 * triceps movements of different families" (3 Nov) relies on. One predicate, asked by the generator and the scorer.
 */
export function worseKitOnSession(entry: ExerciseEntry, pool: ExerciseEntry[], namesOnSession: ReadonlyArray<string>): boolean {
  if (isEquipmentQualityExempt(entry) || bestEquipmentRank(entry) !== 'low') return false
  const peers = pool.filter(o =>
    o.substitution_group === entry.substitution_group &&
    o.mechanics_tier === entry.mechanics_tier &&
    bestEquipmentRank(o) === 'high' &&
    carriesExternalLoad(o))
  if (peers.length === 0) return false
  const family = getMovementFamily(entry)
  if (peers.some(o => getMovementFamily(o) === family)) return true
  return peers.some(o => !namesOnSession.includes(o.name))
}

/**
 * Apparatus you move your body ON, as opposed to resistance you add TO it.
 *
 * `bestEquipmentRank` answers "is this a real tool", and a pull-up bar truly
 * is one. The implement preference reads that answer as "does this load the
 * movement better", and for a bar you hang from it does not follow.
 *
 * `'assisted pull-up machine'` ADDED 21 Sep 2026 for the same reason: it is a
 * genuinely 'high'-rank tool in EQUIPMENT_QUALITY above, and it REDUCES the
 * resistance rather than adding to it — `load-prescription.ts`'s
 * `UNLOADED_EQUIPMENT` already classifies it this way, with the comment
 * "subtracts weight rather than adding it and is prescribed through
 * suggested_assistance_kg". Left out, a full-gym trainee who banned Lat
 * Pulldown could have Band Lat Pulldown demoted in favour of Pull-Ups
 * (Assisted) — a machine that makes the movement EASIER, not one that loads
 * it — which is the identical error class Pull-Up Negatives was excluded for
 * below, one catalogue entry to the left of it.
 */
const APPARATUS_NOT_LOAD = new Set([
  'pull-up bar', 'dip bars', 'bodyweight', 'bench', 'incline bench',
  'plyo box', 'squat rack', 'ab wheel', 'jump rope', 'assisted pull-up machine',
])

/**
 * Can this exercise's resistance actually be increased?
 *
 * ADDED 20 Sep 2026, and it changes exactly four cases — measured, not
 * assumed: a band lat pulldown (kneeling or standing, home gym or minimalist)
 * whose only better-ranked peer is **Pull-Up Negatives**. 37 other flagged
 * combinations have a loadable peer and are untouched.
 *
 * WHY THOSE FOUR ARE WRONG, as a coaching judgement rather than a code one.
 * The app's own sentence is "has a better-LOADING option for the same pattern
 * and tier", and for this pair it is false. Pull-Up Negatives carries no
 * external load and cannot: the catalogue calls it "the lowering half of a
 * pull-up, which is the half you are strongest in -- this is how most people
 * earn their first one", with the form cue "stop the set when the lowering
 * gets fast". That is a progression drill toward a pull-up, not a standing
 * tier-2 compound: it is eccentric-only, so the concentric half of the
 * movement is simply absent, and it cannot be progressed by either lever this
 * app drives (load and reps) -- it progresses by tempo, and by eventually
 * becoming a pull-up. Demoting a full-range band pulldown in its favour makes
 * the session worse, not better.
 *
 * Eccentric overload IS a real modality and negatives ARE the right answer for
 * somebody who cannot yet do a pull-up. That is a programming decision about a
 * person, and this predicate is ranking implements — a different question.
 */
export function carriesExternalLoad(entry: ExerciseEntry): boolean {
  return entry.equipment.some(eq => !APPARATUS_NOT_LOAD.has(eq))
}

/**
 * Tiers where initial selection asks the implement question POOL-WIDE rather
 * than within one slot's shortlist.
 *
 * `full_gym` only, deliberately, and the scope is the whole safety argument.
 * orderCandidates' slot-local scope exists to protect a trainee whose kit
 * really is a backpack — asking pool-wide would demote the only thing they
 * own. A full-gym member is by definition not that person: every pattern has
 * a barbell, dumbbell, cable or machine option. So the reason for the narrow
 * scope does not apply there, and only there.
 *
 * home_gym JOINED IT 20 Sep 2026, once `carriesExternalLoad` had removed the
 * one thing that made it unsafe. A home gym owns a barbell, dumbbells, a
 * kettlebell, an EZ bar and a trap bar — measured from EQUIPMENT_SETS, not
 * assumed — so that trainee is no more "a person whose kit is a backpack"
 * than the full-gym one. What held it back was the band lat pulldown, whose
 * only better-ranked peer was Pull-Up Negatives; asking pool-wide without the
 * loadable test would have pushed a full-range pulldown aside for
 * eccentric-only work.
 *
 * minimalist JOINED 21 Sep 2026, measured rather than assumed. Before this,
 * generation asked the implement question slot-locally for minimalist while
 * the quality scorer (below) had always asked it pool-wide for all three
 * tiers — two different scopes that could in principle disagree, the exact
 * "one question, two definitions" shape this whole change exists to close.
 * Measured across every style/experience combination on a real generated
 * grid (5,312 prescribed slots): **0 disagreed.** A minimalist's pool is
 * small enough, and the substitution-group/tier match narrow enough, that the
 * slot-local and pool-wide scopes always happened to agree in practice — so
 * widening changes no plan generated before this date, and closes the
 * inconsistency rather than trading it for a new one. A minimalist owns a
 * kettlebell and dumbbells — real 'high'-rank, loadable tools, the same fact
 * that let home gym join below — so the reason for the narrow scope (protect
 * a trainee whose kit really is a backpack) does not apply to them either.
 */
export const POOL_WIDE_IMPLEMENT_TIERS = new Set<EquipmentAccess>(['full_gym', 'home_gym', 'minimalist'])

// ---------------------------------------------------------------------------
// Context-aware required patterns (adjusted for infeasible scenarios)
// ---------------------------------------------------------------------------

/** Days a week a fighter on a muscle or fat-loss goal carries (B5; CSCS, mine: see the day loop). Read by the scorer too. */
export const COMBAT_CARRY_DAYS = 2

function getFeaibleRequiredPatterns(
  styleConfig: StyleConfig,
  equipmentAccess: EquipmentAccess,
  injuries: string[]
): MovementPattern[] {
  if (!styleConfig.requiresPatterns) return []
  
  let patterns = [...styleConfig.requiresPatterns]
  
  // If using bodyweight-only, remove 'carry' since there's no external load
  // (new bodyweight carry exercises are fallbacks, not primary solutions)
  if (equipmentAccess === 'bodyweight' && patterns.includes('carry')) {
    patterns = patterns.filter(p => p !== 'carry')
  }
  
  // If wrists are injured AND using limited equipment, remove 'carry'
  // (most carry variations require wrist stability)
  if (injuries.includes('wrists') && 
      (equipmentAccess === 'minimalist' || equipmentAccess === 'bodyweight') &&
      patterns.includes('carry')) {
    patterns = patterns.filter(p => p !== 'carry')
  }
  
  return patterns
}

// ---------------------------------------------------------------------------
// Injured joint mapping
// ---------------------------------------------------------------------------

// The map itself lives in exercise-db.ts since 15 Nov 2026 (`INJURED_JOINTS`), so the load prescription can read the
// same joints without importing this module.

/**
 * Single source of truth for injury-code -> flagged-joint mapping, exported
 * so callers outside this module (the injury-adaptation feature,
 * dev-constraint-audit.ts) read the real map instead of hand-duplicating it.
 *
 * ALL EIGHT INJURY_OPTIONS codes are mapped. Keep it that way: a code missing
 * here is not a partial feature, it is an injury the app collects, stores,
 * shows back to the user and then silently ignores. test:injury-coverage
 * asserts the map covers every option and that each one visibly changes a
 * plan, because "mapped" and "has any effect" are different claims — hip and
 * elbow tags existed on 1 and 2 exercises respectively while doing nothing.
 */
export function getFlaggedJoints(injuries: string[]): Set<string> {
  const joints = new Set<string>()
  for (const injury of injuries) {
    for (const joint of INJURED_JOINTS[injury] ?? []) joints.add(joint)
  }
  return joints
}

/**
 * True when an exercise's declared equipment is satisfiable at the given
 * tier (full_gym = everything allowed). `equipment_alternatives` entries
 * (interchangeable implements — T-Bar Rows' "straddle bar or use landmine")
 * need only ONE listed item present; every other entry needs all of them,
 * the historical behaviour.
 */
export function isEquipmentAllowed(entry: ExerciseEntry, who: EquipmentAccess | EquipmentReader): boolean {
  const allowed = typeof who === 'string' ? EQUIPMENT_SETS[who] : allowedEquipmentFor(who)
  if (!allowed) return true
  return entry.equipment_alternatives
    ? entry.equipment.some(eq => allowed.has(eq))
    : entry.equipment.every(eq => allowed.has(eq))
}

/** The two fields that decide what kit somebody has: the tier they picked and what they have said since. */
export type EquipmentReader = Pick<UserProfile, 'equipment_access' | 'kit_statements'>

/** What `allowedEquipmentFor` answers: may this person be given something that needs `eq`? `null` = everything (a full gym). */
export interface EquipmentAllowance { has(eq: string): boolean }

// One allowance object per resolved kit, so the per-exercise test stays a lookup.
const kitAllowances = new WeakMap<ResolvedKit, EquipmentAllowance>()

/**
 * THE ONE ANSWER TO "WHAT KIT MAY THIS PERSON BE GIVEN WORK FOR".
 * docs/plans/kit-list.md; Ashley's ruling of 9 Oct 2026 ("remember what they
 * say").
 *
 * With no kit list it is the tier's own set, the very object it always was —
 * `null` for a full gym — so a person who has said nothing gets byte-identical
 * plans (`test:kit-list` §2, and the quality grid). With one, each equipment
 * string is answered by the list (kit-list.ts `kitAllowsEquipment`): one of
 * the nine things a person can say they have is owned or not; anything else is
 * as their tier has it, unless they gave a list as their whole kit.
 *
 * Read by `isEquipmentAllowed` and the equipment stage of the pool filter, and
 * therefore by everything that goes through the pool: generation, the swap
 * shortlist, add-an-exercise, injury substitution and rebuild, session
 * rebuild, block rotation, the quality scorer. The warm-up's separate
 * tier→kit map reads the same list (warmup.ts).
 */
export function allowedEquipmentFor(profile: EquipmentReader): EquipmentAllowance | null {
  const kit = kitOf(profile)
  if (!kit) return EQUIPMENT_SETS[profile.equipment_access || 'full_gym']
  let allowance = kitAllowances.get(kit)
  if (!allowance) {
    const tierSet = EQUIPMENT_SETS[kit.baseTier]
    allowance = { has: eq => kitAllowsEquipment(kit, eq, tierSet ? tierSet.has(eq) : true) }
    kitAllowances.set(kit, allowance)
  }
  return allowance
}

// ---------------------------------------------------------------------------
// Utility functions
// ---------------------------------------------------------------------------

// The only source of randomness in the whole generation pipeline — every
// other exercise-selection decision is deterministic given the same pool and
// profile. Defaults to Math.random (a real user's plan should vary run to
// run); test/audit harnesses call setRandomSource() with a seeded generator
// so the same profile always produces the same plan and the same score.
// Production code should never call setRandomSource() — this is a testing
// seam, not a feature.
let randomSource: () => number = Math.random

export function setRandomSource(fn: () => number): void {
  randomSource = fn
}

export function resetRandomSource(): void {
  randomSource = Math.random
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(randomSource() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

// ---------------------------------------------------------------------------
// STAGE 1: Equipment filter
// ---------------------------------------------------------------------------

function stageEquipmentFilter(
  pool: ExerciseEntry[],
  who: EquipmentReader,
  trace: ConstraintTrace
): ExerciseEntry[] {
  const allowed = allowedEquipmentFor(who)
  if (!allowed) {
    trace.pool_size_after_each_stage.equipment = pool.length
    return pool
  }
  const kit = kitOf(who)
  const has = kit ? `said they have ${kitInWords(kit.items) || 'no kit'}` : `has ${who.equipment_access || 'full_gym'} equipment`
  const result: ExerciseEntry[] = []
  for (const ex of pool) {
    const hasAll = isEquipmentAllowed(ex, who)
    if (hasAll) {
      result.push(ex)
    } else {
      trace.equipment_filtered.push({
        exercise: ex.name,
        stage: 'equipment',
        reason: `user ${has}; exercise requires [${ex.equipment.join(', ')}]`,
      })
    }
  }
  trace.pool_size_after_each_stage.equipment = result.length
  return result
}

// ---------------------------------------------------------------------------
// STAGE 2: Injury filter with substitution-group replacement
// ---------------------------------------------------------------------------

function stageInjuryFilter(
  pool: ExerciseEntry[],
  equipmentPool: ExerciseEntry[],
  injuries: string[],
  trace: ConstraintTrace
): ExerciseEntry[] {
  if (injuries.length === 0) {
    trace.pool_size_after_each_stage.injury = pool.length
    return pool
  }

  const flaggedJoints = new Set<string>()
  for (const injury of injuries) {
    const joints = INJURED_JOINTS[injury]
    if (joints) joints.forEach(j => flaggedJoints.add(j))
  }

  const poolNames = new Set(pool.map(e => e.name))
  const result: ExerciseEntry[] = []
  const addedReplacements = new Set<string>()

  for (const ex of pool) {
    // Reads contraindication, NOT participation — an exercise can load a
    // flagged joint and still belong in the plan (a rotator-cuff rehab
    // movement loads the shoulder; that's the point of it). See
    // isContraindicatedFor / the three-state tag doc in exercise-db.ts.
    const conflict = isContraindicatedFor(ex, flaggedJoints)
    if (!conflict) {
      result.push(ex)
    } else {
      trace.injury_filtered.push({
        exercise: ex.name,
        stage: 'injury',
        reason: `contraindicated for joints [${contraindicatedJoints(ex).join(', ')}]; user flagged [${injuries.join(', ')}]`,
      })
      const replacement = equipmentPool.find(r =>
        r.substitution_group === ex.substitution_group &&
        r.name !== ex.name &&
        !isContraindicatedFor(r, flaggedJoints) &&
        !poolNames.has(r.name) &&
        !addedReplacements.has(r.name)
      )
      if (replacement) {
        result.push(replacement)
        addedReplacements.add(replacement.name)
      }
    }
  }
  trace.pool_size_after_each_stage.injury = result.length
  return result
}

// ---------------------------------------------------------------------------
// STAGE 2a: Rehab-only drills stay with the injury they treat (exercise-db.ts REHAB_ONLY says why)
// ---------------------------------------------------------------------------
function stageRehabOnlyFilter(pool: ExerciseEntry[], flaggedJoints: Set<string>, trace: ConstraintTrace): ExerciseEntry[] {
  return pool.filter(e => {
    if (!isRehabOnly(e) || isIndicatedFor(e, flaggedJoints)) return true
    trace.injury_filtered.push({ exercise: e.name, stage: 'injury', reason: 'rehab drill for an injury not on the list' })
    return false
  })
}

// ---------------------------------------------------------------------------
// STAGE 2b: Pregnancy (his ruling 14 Nov 2026, "Exercise rules only"; pregnancy-rules.ts)
// ---------------------------------------------------------------------------

/**
 * No jumping or impact move and no move lying flat while pregnant. Each one left out is replaced the injury stage's
 * way (same substitution group, from the equipment pool), so the slot keeps its kind of movement; the plan's own
 * sizing fills any slot the group could not.
 */
function stagePregnancyFilter(
  pool: ExerciseEntry[],
  equipmentPool: ExerciseEntry[],
  pregnant: boolean,
  trace: ConstraintTrace,
  /**
   * THE INJURIES TOO (21 Nov 2026, his "yes fix all three"). The replacement comes from the equipment pool, from
   * BEFORE the injury stage, and was never asked about her injuries: a pregnant woman with a bad lower back had a
   * lying glute bridge "replaced" by Deadlifts, in every week of 64 of 64 measured plans with a back, knee, hip or
   * wrist on the list. A replacement now clears the injury rule as well as the pregnancy one.
   */
  flaggedJoints: Set<string> = new Set(),
  /** A health condition ticked or a list not read (healthCautionApplies): no jumping or landing move. */
  healthCaution = false,
): ExerciseEntry[] {
  if (!pregnant && !healthCaution) return pool
  // A HEALTH TICK THAT IS NOT PREGNANCY leaves out the jumping and landing moves alone (health-training.ts).
  const leftOut = (e: ExerciseEntry): PregnancyReason | null => pregnant ? pregnancyExclusion(e) : isImpactMove(e) ? 'impact' : null
  const poolNames = new Set(pool.map(e => e.name))
  const added = new Set<string>()
  const result: ExerciseEntry[] = []
  const usable = (r: ExerciseEntry, ex: ExerciseEntry) => r.name !== ex.name && !leftOut(r)
    && !isContraindicatedFor(r, flaggedJoints) && !poolNames.has(r.name) && !added.has(r.name)
  for (const ex of pool) {
    const why = leftOut(ex)
    if (!why) { result.push(ex); continue }
    trace.injury_filtered.push({ exercise: ex.name, stage: 'injury', reason: why === 'impact' ? (pregnant ? 'pregnancy: impact' : 'health condition: impact') : why === 'lying' ? 'pregnancy: lying flat' : why === 'abdominal' ? 'pregnancy: strains the stomach wall' : 'pregnancy: a dip, a swing or a bar on the back' })
    // SAME GROUP ONLY, as the injury stage. A wider "same movement pattern" fallback was measured (15 Nov 2026) and
    // removed: it brought kettlebell swings, a ballistic hinge, in for a floor glute bridge, which a coach would not add
    // for a pregnant trainee by accident. Plan quality was unchanged without it.
    const replacement = equipmentPool.find(r => r.substitution_group === ex.substitution_group && usable(r, ex))
    if (replacement) { result.push(replacement); added.add(replacement.name) }
  }
  return result
}

/**
 * STAGE 2c: EASY, STEADY CARDIO BEFORE A BASE (health-conditions.ts easyCardioOnly, 25 Dec 2026): the catalogue's interval
 * moves (treadmill and bike intervals, battle ropes, a sprint on the rower) are left out of what the plan picks, so a
 * conditioning day takes a steady one or the plan's own steady session (assignConditioningNotes).
 */
function stageEasyCardioFilter(pool: ExerciseEntry[], profile: UserProfile, trace: ConstraintTrace): ExerciseEntry[] {
  if (!easyCardioOnly(profile)) return pool
  return pool.filter(e => {
    if (e.prescription_type !== 'intervals') return true
    trace.injury_filtered.push({ exercise: e.name, stage: 'injury', reason: 'health condition: easy steady cardio first' })
    return false
  })
}

// ---------------------------------------------------------------------------
// STAGE 3: Style filter
// ---------------------------------------------------------------------------

// Below this many exercises there is not enough material to build distinct
// sessions across a training week, and style becomes a luxury we cannot afford.
const MIN_VIABLE_POOL = 12

/**
 * How many ways to train ONE MOVEMENT the style filter must leave behind.
 *
 * MIN_VIABLE_POOL above cannot see this, and 8 Sep 2026 is the day that cost
 * something. Ashley trains 'functional' with a full gym. Of the catalogue's
 * seven isolation_shoulder entries, exactly two carry the 'functional' tag —
 * a resistance band and a weighted backpack — so her plan prescribed a
 * BACKPACK lateral raise beside a barbell bench press, and tapping swap
 * offered the band and nothing else. The whole-pool escape never fired
 * because 151 of 199 entries carry 'functional': the pool was enormous while
 * one movement had been starved from seven options to two.
 *
 * Measured before the fix: 453 starved patterns across 60 of the 64 profiles
 * on the style grid. Not a corner case — 'combat' was worst at 163.
 *
 * Four is a judgement, not a measured threshold, and it is written here so it
 * is one line to change: enough that a slot has a real choice and a swap
 * dialog has something to say, small enough that style still shapes every
 * movement the catalogue covers properly.
 */
const MIN_VIABLE_PER_PATTERN = 4

/**
 * What it costs to reach for improvised kit when the real thing is on the
 * same shortlist. See factor 6 in scoreCandidate for why a +/-1 preference
 * was not enough.
 */
const IMPROVISED_OVER_REAL_PENALTY = 8

function stageStyleFilter(
  pool: ExerciseEntry[],
  style: TrainingStyle,
  trace: ConstraintTrace,
  /**
   * A style preference must not be able to delete an injury RESPONSE. This
   * function's own comment below already draws the line — "style is a
   * preference, not a safety constraint — unlike equipment (you physically
   * don't have the kit) or injury (it will hurt you)" — and rehab work sits
   * on the injury axis, not the taste one.
   *
   * MEASURED, which is how this was found: a knee-injured trainee who picked
   * 'bodybuilding' had EVERY knee-rehab movement stripped here. Full gym left
   * exactly one survivor (Lying Leg Curl, a machine); home gym, minimalist
   * and bodyweight left ZERO, because a seated short-arc quad set is tagged
   * functional/hybrid and nobody tags a rehab drill 'bodybuilding'. That was
   * 36 of 144 knee plans containing no knee rehab at all, and the
   * MIN_VIABLE_POOL escape hatch never fired because the pool was still
   * plenty big — just missing the one category that mattered.
   *
   * Same defect shape as the four rounds before it: a tag answering one
   * question ("what does this movement feel like to train?") used to answer
   * another ("may this person have the work their joint needs?").
   */
  flaggedJoints: Set<string> = new Set(),
  /**
   * Which tier the per-pattern floor below applies at.
   *
   * NOT bodyweight, and that is a correction to this change rather than an
   * afterthought. The first version applied the floor everywhere and turned a
   * bodyweight plan from one loaded backpack item a week into five to eight:
   * at that tier the thin patterns are thin because of KIT, and every entry
   * the floor reinstated was a weighted backpack. Three gates caught it
   * (test:week-note, test:loadless-notes, test:session-length) and they were
   * right to.
   *
   * The line is the one EQUIPMENT_QUALITY_TIERS already draws, for the reason
   * it already records: a bodyweight trainee's band and backpack ARE their
   * best available tools, not a compromise. A style tag cannot be said to have
   * starved a choice that the kit never offered.
   */
  equipmentAccess?: EquipmentAccess,
): ExerciseEntry[] {
  const result: ExerciseEntry[] = []
  const rejected: ExerciseEntry[] = []

  for (const ex of pool) {
    if (ex.style_tags.includes(style) || isIndicatedFor(ex, flaggedJoints)) {
      result.push(ex)
    } else {
      rejected.push(ex)
    }
  }

  // Style is a preference, not a safety constraint — unlike equipment (you
  // physically don't have the kit) or injury (it will hurt you). When the
  // remaining pool is too thin to fill a week, a bodyweight trainee who picked
  // 'bodybuilding' is better served by a full week of slightly off-style
  // sessions than by one session and three empty days.
  if (result.length < MIN_VIABLE_POOL) {
    trace.style_filtered.push({
      exercise: '(all)',
      stage: 'style',
      reason:
        `style '${style}' would leave only ${result.length} exercises ` +
        `(minimum ${MIN_VIABLE_POOL} needed for a full week) — style preference relaxed`,
    })
    trace.pool_size_after_each_stage.style = pool.length
    return pool
  }

  // A STYLE MAY NOT STARVE A MOVEMENT. The escape above asks whether the week
  // can be filled at all; this asks whether each MOVEMENT still has a real
  // choice, which is the question that was never being asked — see
  // MIN_VIABLE_PER_PATTERN for the morning it was learned on.
  //
  // Reinstates only what STYLE removed. This stage runs after the equipment
  // and injury stages, so everything in `rejected` has already cleared both:
  // nothing unavailable or contraindicated can come back through here.
  //
  // AND AT BODYWEIGHT, FOR WHAT NEEDS NO BACKPACK — 23 Sep 2026. The floor was
  // switched off at this tier because applying it there reinstated weighted-
  // backpack items (see the parameter note above): those patterns are thin
  // because of KIT. But style also thins patterns the kit covers perfectly
  // well. Measured on the 9,216-profile grid: a bodybuilding-style bodyweight
  // trainee with sore knees and back kept ONE pulling exercise (Inverted Row)
  // against six or seven pushes, because Towel Row, Table Row and Pull-Up
  // Negatives carry no bodybuilding tag — 32 plans pushing up to twice what
  // they pulled, the direction a coach does not accept for shoulder health.
  // So at bodyweight the floor counts, and brings back, only entries that
  // need no backpack: the kit-thin patterns stay exactly as thin as before,
  // and the style-thin ones get their choices back. CSCS basis: style is a
  // preference (Ashley, 18 Sep), a row is a row, and a pulling deficit is
  // the imbalance that costs a shoulder.
  //
  // PUSHING AND PULLING ONLY, measured rather than reasoned. The first version
  // reached every pattern and took duplicate movements on one day from 37
  // bodyweight plans to 139: legs came back as Air Squat, Tempo Air Squat and
  // Box Squat side by side — one movement three times, which is not a choice.
  // At this tier a towel row, a table row and a pull-up negative are
  // genuinely different pulls; three air squats are not. The push:pull
  // balance is what the floor is for here, so that is all it reaches.
  const bodyweightFloor = equipmentAccess === 'bodyweight'
  //
  // AND THE TRUNK, since 9 Oct 2026 — decided as a CSCS coach. Every core
  // movement a bodyweight trainee can do (Plank, Dead Bug, Bird Dog, Side
  // Plank) is tagged functional/combat/hybrid, so a bodybuilding-style
  // bodyweight pool held NO trunk work at all unless a pull-up bar let Hanging
  // Leg Raises in. Measured: that made "Shoulders & Abs" unbuildable on 128 of
  // 384 uninjured bodyweight bodybuilding plans and all 192 shoulder-flagged
  // ones, and made the named fallback for a chest or shoulders day ("Upper
  // Pull & Core") unbuildable too — which is why a bodyweight, shoulder-
  // flagged week was four leg days. A plank needs no kit; the pattern was
  // thin because of a taste tag, which is exactly what this floor is for.
  // The duplicate-movement cost that kept this to pushing and pulling was the
  // refill loop admitting the same movement several times over (closed the
  // same day, at its source — see isGenuineDuplicate); and it still reaches no
  // leg pattern, which is where that cost was measured.
  const BODYWEIGHT_FLOOR_PATTERNS = new Set(['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'core'])
  const reinstatable = (ex: ExerciseEntry) => !bodyweightFloor
    || (!ex.equipment.includes('weighted backpack') && BODYWEIGHT_FLOOR_PATTERNS.has(ex.movement_pattern))
  const availableByPattern = new Map<string, number>()
  for (const ex of pool) {
    if (result.includes(ex) || reinstatable(ex)) availableByPattern.set(ex.movement_pattern, (availableByPattern.get(ex.movement_pattern) ?? 0) + 1)
  }
  const keptByPattern = new Map<string, number>()
  for (const ex of result) keptByPattern.set(ex.movement_pattern, (keptByPattern.get(ex.movement_pattern) ?? 0) + 1)

  const starved = new Set<string>()
  const floorApplies = !!equipmentAccess && (EQUIPMENT_QUALITY_TIERS.has(equipmentAccess) || bodyweightFloor)
  for (const [pattern, available] of floorApplies ? availableByPattern : []) {
    // min(floor, available): a pattern the catalogue only has two of is thin
    // by nature, not by filtering, and reinstating there would be asking for
    // exercises that do not exist.
    if ((keptByPattern.get(pattern) ?? 0) < Math.min(MIN_VIABLE_PER_PATTERN, available)) starved.add(pattern)
  }

  for (const ex of rejected) {
    if (starved.has(ex.movement_pattern) && reinstatable(ex)) {
      // Reinstated, NOT unfiltered: scoreCandidate's style_fit factor ranks
      // every one of these below an on-style option, so the trainee still
      // gets their style wherever the catalogue can serve it. Recorded in the
      // trace so test:audit can see a reinstatement rather than infer one.
      result.push(ex)
      trace.style_filtered.push({
        exercise: ex.name,
        stage: 'style',
        reason:
          `style '${style}' would have left only ${keptByPattern.get(ex.movement_pattern) ?? 0} ` +
          `${ex.movement_pattern} option(s) of ${availableByPattern.get(ex.movement_pattern) ?? 0} available ` +
          `— reinstated, ranked below on-style options`,
      })
      continue
    }
    trace.style_filtered.push({
      exercise: ex.name,
      stage: 'style',
      reason: `exercise tags [${ex.style_tags.join(', ')}] do not include '${style}'`,
    })
  }

  trace.pool_size_after_each_stage.style = result.length
  return result
}

// ---------------------------------------------------------------------------
// STAGE 4: Skill / experience filter
// ---------------------------------------------------------------------------
// Removes movements the trainee is not yet ready to attempt. This runs late,
// after equipment and injury, so that a beginner in a fully-equipped gym still
// ends up with a workable pool — the exercises being removed here almost always
// have a lower-skill sibling in the same substitution group (Pull-Ups ->
// Assisted Pull-Ups -> Lat Pulldown).
//
// Guard rail: if filtering would empty the pool entirely, the filter yields.
// A thin plan with one movement above the trainee's level is far better than
// no plan at all, and the constraint trace records that it happened.

function stageSkillFilter(
  pool: ExerciseEntry[],
  experience: TrainingExperience,
  trace: ConstraintTrace
): ExerciseEntry[] {
  const result: ExerciseEntry[] = []
  const rejected: ExerciseEntry[] = []

  for (const ex of pool) {
    if (!meetsCapabilityRequirement(ex, experience)) {
      rejected.push(ex)
      trace.skill_filtered.push({
        exercise: ex.name,
        stage: 'skill',
        reason: `requires ${ex.capability_requirement!.minExperience}+ experience — '${experience}' gets "${ex.capability_requirement!.regression}" instead`,
      })
    } else if (isSkillAppropriate(ex.name, experience)) {
      result.push(ex)
    } else {
      rejected.push(ex)
      trace.skill_filtered.push({
        exercise: ex.name,
        stage: 'skill',
        reason: `${getSkillDemand(ex.name)} skill demand exceeds what is appropriate for '${experience}'`,
      })
    }
  }

  if (result.length === 0) {
    trace.skill_filtered.push({
      exercise: '(all)',
      stage: 'skill',
      reason: 'skill filter would empty the pool — relaxed to keep the plan viable',
    })
    trace.pool_size_after_each_stage.skill = pool.length
    return pool
  }

  trace.pool_size_after_each_stage.skill = result.length
  return result
}

// ---------------------------------------------------------------------------
// STAGE 4b: Age rules (older-beginner.ts holds them and their basis): from 65 at any
// level no landing-impact jumps; a beginner from 60 the four exclusions below.
// ---------------------------------------------------------------------------
// Leaves out technique lifts, barbells, hanging work and jumps. Per pattern, it
// yields for technique and barbell lifts only: a movement pattern this would
// empty keeps those, so no squat, hinge or press goes missing from her week
// (the pattern floor stands). Hanging and jumping work is never put back.

export function stageOlderBeginnerFilter(
  pool: ExerciseEntry[],
  profile: Pick<UserProfile, 'age' | 'training_experience' | 'health_conditions'>,
  trace: ConstraintTrace
): ExerciseEntry[] {
  // From 65 at any level: no landing-impact jumps, never put back (older-beginner.ts olderAdultExclusion).
  // (...nor a medicine ball slam as the warm-up the plan picks: a fast bend and a drop to the floor on cold joints. His own add stays.)
  const impactOut = pool.filter(ex => olderAdultExclusion(profile, ex) || olderAdultWarmupOut(profile, ex))
  for (const ex of impactOut) trace.skill_filtered.push({ exercise: ex.name, stage: 'skill', reason: 'from 65: a jump with a real landing; fast work without impact instead' })
  if (impactOut.length) pool = pool.filter(ex => !impactOut.includes(ex))
  // A beginner from 60, or a pregnant beginner (older-beginner.ts needsBeginnerSafeguards).
  if (!needsBeginnerSafeguards(profile)) return pool
  const who = isOlderBeginner(profile) ? 'beginner from 60' : 'pregnant beginner'
  const kept = pool.filter(ex => !beginnerSafeguardExclusion(profile, ex))
  const keptPatterns = new Set(kept.map(ex => ex.movement_pattern))
  const result: ExerciseEntry[] = []
  for (const ex of pool) {
    const why = beginnerSafeguardExclusion(profile, ex)
    if (!why) { result.push(ex); continue }
    // Hanging and jumping are never put back: with only a pull-up bar her pulling is rows, as a coach would set it.
    if ((why === 'technique' || why === 'barbell') && !keptPatterns.has(ex.movement_pattern)) {
      result.push(ex)
      trace.skill_filtered.push({ exercise: ex.name, stage: 'skill', reason: `${who}: kept, the only ${ex.movement_pattern} option left` })
      continue
    }
    trace.skill_filtered.push({ exercise: ex.name, stage: 'skill', reason: `${who}: ${OLDER_BEGINNER_REASON_TEXT[why]}` })
  }
  return result
}

// ---------------------------------------------------------------------------
// STAGE 4c: doable on day one (first-block.ts, 25 Dec 2026, plans-to-nine wave 1). A beginner, or someone heavy for their
// height, starts on the version of a bodyweight move they can do; `blockIndex` opens the harder ones block by block.
// ---------------------------------------------------------------------------

/**
 * IS THE EMPTY BAR ALREADY MORE THAN THE APP'S OWN ESTIMATE? (CSCS, the lead's.) A 50 kg beginner was pressing, rowing and
 * landmine-pressing the empty 20 kg bar for 13-15 reps in the week her dumbbell press was 2 kg a hand: the bar cannot go
 * lighter, so it is the first weight whatever she can lift. Asked of the undiscounted estimate at the first block's reps
 * and effort; a beginner only (a level not read is one), who gets the dumbbell or machine version of the same movement.
 * IN A LATER BLOCK it is asked at that block's own reps and effort, with the climb a beginner's plan prints by then
 * (printedBackstopShare), so the bar comes back the moment she has reached it: a 52 kg woman squats it from her second
 * block. A bar lift she has logged is never too heavy for her.
 */
export function barTooHeavyFor(entry: ExerciseEntry, profile: UserProfile, blockIndex = 0): boolean {
  // ...AND THE OVERHEAD PRESS AT ANY LEVEL (26 Dec 2026, the coaches' re-mark): a 47 kg novice pressed the empty bar for 9-11 beside
  // 4 kg dumbbells. Past beginner it is asked at eight ordinary reps, so only someone well under the bar is kept off it.
  // (And of a good morning, whose empty bar was four fifths of a 45 kg woman's squat.)
  const trained = (knownLevelOf(profile) ?? 'beginner') !== 'beginner'
  if (trained && (entry.movement_pattern !== 'vertical_push' || PIVOTED_BAR.has(entry.name)) && entry.name !== 'Good Mornings') return false
  const mode = loadingMode(entry)
  if ((mode !== 'barbell' && mode !== 'ez_bar') || !isExternallyLoaded(entry)) return false
  // A bar lift the app has no estimate for (a landmine rotation) can only be the bar itself: not a beginner's.
  if (categorize(entry) == null) return true
  if (provenMovesOf(profile).includes(entry.name)) return false
  if (trained) return prescribeLoad(entry, blockIndex < 1 ? profile : grownBy(profile), { targetRpeLabel: 'RPE 8', repRangeLabel: '8' }).hold === 'floor'
  if (blockIndex < 1) return prescribeLoad(entry, profile, { targetRpeLabel: 'RPE 6-7', repRangeLabel: '12-15' }).hold === 'floor'
  const phases = phaseSequenceFor(profile), phase = phases[Math.min(blockIndex, phases.length - 1)]
  const reps = repRangeForIncomingExercise(entry, profile, { phase_label: PHASE_CONFIGS[phase].label, week_in_block: 1, is_deload: false })
  return prescribeLoad(entry, grownBy(profile), { targetRpeLabel: resolveTargetRpe(phase, 'beginner', 1, false), repRangeLabel: reps ?? '8-12' }).hold === 'floor'
}

/** The same person with the climb their plan prints by a later block (printedBackstopShare), so the estimate grows with it. */
const grownBy = (profile: UserProfile): UserProfile => (typeof profile.weight_kg === 'number' ? { ...profile, weight_kg: profile.weight_kg * (1 + printedBackstopShare(profile)) } : profile)

/**
 * IS THE BAR STILL TOO HEAVY IN THIS BLOCK? Once a lift has moved up to the bar it never goes back to a lighter implement (the
 * lead's CSCS decision, 25 Dec 2026): each block's own reps were asked alone, so a 48 kg woman squatted 20 kg in one block
 * and 6 kg in the next, twice over. And a deadlift's empty bar is fine from the second block for anyone with nothing on
 * the injuries list: the strongest movement there is, and a 6 kg kettlebell for sixteen weeks trained nothing. Read per lift: an injury to a
 * joint the lift does not load (a hip thrust with a sore knee) is no reason to keep her off it.
 */
function barStillTooHeavy(entry: ExerciseEntry, profile: UserProfile, blockIndex: number): boolean {
  if (blockIndex > 0 && BAR_HINGES.has(entry.name) && !entry.loads_joints.some(j => getFlaggedJoints(profile.injuries ?? []).has(j))) return false
  for (let b = 0; b <= blockIndex; b++) if (!barTooHeavyFor(entry, profile, b)) return false
  return true
}
const PIVOTED_BAR = new Set(['Landmine Press', 'Landmine Row', 'T-Bar Rows'])
const BAR_HINGES = new Set(['Deadlifts', 'Trap Bar Deadlift', 'Sumo Deadlift', 'Hip Thrust', 'Barbell Glute Bridge'])

/** Is this move held back for this person in this block (first-block.ts, or the bar)? A drill for a joint on his list never is. */
function heldBack(entry: ExerciseEntry, profile: UserProfile, blockIndex: number, flagged: Set<string>): boolean {
  // (One exception, the lead's: the heaviest beginners' first block has its knee work from the low box step-up or the wall sit,
  // and the slow single-leg step-down joins from the second.)
  if (isIndicatedFor(entry, flagged)) return blockIndex < 1 && entry.name === 'Step-Down (Eccentric)' && firstBlockStart(profile) === 'supported'
  return tooHardYet(profile, entry, blockIndex) || soreBackTrunkOut(entry, flagged) || barStillTooHeavy(entry, profile, blockIndex)
}

/**
 * A SORE BACK BRACES, IT DOES NOT TWIST OR HANG (26 Dec 2026, the coaches' re-mark; CSCS): the back's drill takes the day's one place
 * for a plank or a Pallof press, so every other trunk slot had gone to what was left: loaded woodchops on all four training
 * days and hanging leg raises on two. Those moves, and the ab wheel, are held back, and a brace takes the same slot and sets.
 */
export function soreBackTrunkOut(entry: ExerciseEntry, flagged: ReadonlySet<string>): boolean {
  return flagged.has('lower_back_axial') && entry.movement_pattern === 'core'
    && (entry.substitution_group === 'core_rotational' || entry.substitution_group === 'core_dynamic' || entry.name === 'Ab Wheel Rollout')
}

const BACK_BRACES: ReadonlySet<string> = new Set(['Pallof Press', 'Side Plank', 'Bird Dog', 'Dead Bug', 'Plank'])

/**
 * A MOVE IN HIS SAVED PLAN THAT A REBUILD DOES NOT PUT BACK (26 Dec 2026, the coaches' re-mark), unless he has logged it: a dip, an
 * explosive push-up or an empty-bar overhead press past his own estimate, a twist or a hanging leg raise on a sore back. The keep
 * pass had handed each one back over the version the fresh plan chose for him.
 */
export function givesWayOnRebuild(entry: ExerciseEntry, profile: UserProfile): boolean {
  if (provenMovesOf(profile).includes(entry.name)) return false
  const flagged = getFlaggedJoints(profile.injuries || [])
  if (soreBackTrunkOut(entry, flagged)) return true
  const block = profile.plan_week?.block ?? 0
  return pastHisPress(profile, entry, block) || ((entry.movement_pattern === 'vertical_push' || entry.name === 'Good Mornings') && barStillTooHeavy(entry, profile, block))
}

/** heldBack for a road, in the week its profile carries (edit-week.ts forWeek). */
export function heldBackNow(entry: ExerciseEntry, profile: UserProfile): boolean {
  return heldBack(entry, profile, profile.plan_week?.block ?? 0, getFlaggedJoints(profile.injuries || []))
}

/**
 * THE PUSH FOR A WEEK THE INJURIES LEFT WITHOUT ONE: the push-up on the fists (wrist straight) for sore wrists, else the still
 * chest squeeze. Null wherever the plan's own pool holds a horizontal push. It is put into the finished week
 * (balanceWeeklyStructure), never offered to the passes that build it, so it takes nothing from the hinge, the rows or
 * the overhead press (25 Dec 2026: in the pool it had taken two thirds of a sore-kneed man's hinge work).
 */
function lastPushFor(pool: ExerciseEntry[], profile: UserProfile, exclusions: string[]): ExerciseEntry | null {
  if (pool.some(e => e.movement_pattern === 'horizontal_push' && e.mechanics_tier !== 'primer')) return null
  const mine = getConstrainedPool(profile, exclusions, { skipStyle: true })
  return mine.find(e => (FIST_LADDER as readonly string[]).includes(e.name)) ?? mine.find(e => e.name === LAST_PUSH) ?? null
}

/**
 * WHICH VERSION OF A MOVE HE GETS IN THIS BLOCK (25 Dec 2026, plans-to-nine wave 1, the second fix round; the lead's principle:
 * the day-one rule picks the version, it never removes work). It used to take the held-back moves OUT OF THE POOL, and
 * every pass after it met the hole: the chest day lost its second press, the week's balance then trimmed the rows to
 * match, a one-leg hinge left with nothing in its place. Now the week is built from the whole pool and each held-back slot
 * takes, in this order: his rung of the push-up ladder; the nearest move of the same pattern he can do (same group, same
 * first muscle, a weight where the lift had one, and one that can climb in real steps); the same with his style relaxed;
 * for the legs, the other of the two leg patterns; and with none of those, the move the plan had. A STAND-IN IS NEVER ITSELF
 * HELD BACK: with a bar and nothing else, a landmine press had become a strict overhead press with the same 20 kg bar.
 */
function dayOneVersionPicker(profile: UserProfile, exclusions: string[], blockIndex: number) {
  const flagged = getFlaggedJoints(profile.injuries || [])
  const pool = getConstrainedPool(profile, exclusions, { block: blockIndex })
  const anyStyle = getConstrainedPool(profile, exclusions, { block: blockIndex, skipStyle: true })
  // (The rungs his joints and bans allow, whatever his level: on a sore elbow the wall is out and the worktop is not.)
  const wholePool = getConstrainedPool(profile, exclusions, { template: true, skipStyle: true })
  const rungsAllowed = new Set([...anyStyle, ...wholePool].map(e => e.name))
  const kindOf = (e: ExerciseEntry) => (e.mechanics_tier === 'primer' || e.mechanics_tier === 'cardio' ? e.mechanics_tier : 'work')
  const canDo = (e: ExerciseEntry) => !heldBack(e, profile, blockIndex, flagged)
  const kitPeers = anyStyle.filter(canDo), qualityKit = EQUIPMENT_QUALITY_TIERS.has(equipmentTierFor(profile) ?? 'full_gym')
  /** `used`: what the day's earlier slots hold by now. `later`: what the plan has for the ones after this. `week`: what the week's other days hold. */
  const pick = (name: string, used: ReadonlySet<string>, later: readonly string[], week: ReadonlySet<string> = new Set()): string => {
    const entry = findEntry(name)
    if (!entry) return name
    if ((FIST_LADDER as readonly string[]).includes(name)) { const f = pushUpForBlock(profile, name, blockIndex)!; return used.has(f) ? name : f }
    // (A later push-up slot is read in its turn, so its name is no reason to pass a rung over.)
    const rungs = pushRungOrder(profile, name, blockIndex)?.find(n => rungsAllowed.has(n) && !used.has(n) && !(later.includes(n) && !onPushLadder(profile, n)))
    if (rungs) return rungs
    if (!heldBack(entry, profile, blockIndex, flagged)) return name
    const others = [...used, ...later]
    const day = others.map(findEntry).filter((e): e is ExerciseEntry => !!e)
    const patterns = dayLiftPatterns([...others])
    const loaded = isExternallyLoaded(entry)
    // (A press that left because the bar is too heavy goes to dumbbells or a machine, never one end of the same bar where she has either.)
    const offTheBar = entry.movement_pattern === 'vertical_push' && barStillTooHeavy(entry, profile, blockIndex)
    const before = [...used].map(findEntry).filter((e): e is ExerciseEntry => !!e && canAnchor(e) && e.movement_pattern !== 'core' && e.movement_pattern !== 'carry')
    const lead = Math.max(0, ...before.map(e => anchorScore(e.mechanics_tier, e.name))), leadIsLeg = before.some(e => LEG_PATTERNS.has(e.movement_pattern))
    const score = (c: ExerciseEntry): number => {
      let v = (c.substitution_group === entry.substitution_group ? 4 : 0) + (c.primary_muscles[0] === entry.primary_muscles[0] ? 2 : 0) + (c.mechanics_tier === entry.mechanics_tier ? 2 : 0)
      if (day.some(o => isGenuineDuplicate(o, c))) v -= 6
      else if (day.some(o => getMovementFamily(o) === getMovementFamily(c))) v -= 1
      // A rucksack or a band only where nothing better of the movement is left (a gym member's press had become a rucksack's).
      if (qualityKit && worseKitOnSession(c, kitPeers, others)) v -= 8
      if (!loaded) return v
      if (!isExternallyLoaded(c)) return v - 6
      const kg = prescribeLoad(c, profile, { targetRpeLabel: 'RPE 7', repRangeLabel: '8-12', quietTableCeiling: true }).starting_weight_kg
      return v - (kg ? Math.min(4, 6 * smallestStepKg(c) / kg) : 4)
    }
    const best = (from: readonly ExerciseEntry[], fits: (p: MovementPattern) => boolean): string | undefined => from
      .filter(c => c.name !== name && canDo(c) && fits(c.movement_pattern) && kindOf(c) === kindOf(entry) && !others.includes(c.name)
        && !(offTheBar && PIVOTED_BAR.has(c.name)) && (entry.mechanics_tier !== 'primer' || warmupSuitsDay(c, patterns)) && (entry.mechanics_tier !== 'cardio' || c.prescription_type === entry.prescription_type))
      .map((c, i) => ({ c, i, v: score(c) })).sort((a, b) => b.v - a.v || a.i - b.i)[0]?.c.name
    const same = (p: MovementPattern) => p === entry.movement_pattern
    // A drill for a sore joint gives way only to another drill for it.
    if (isIndicatedFor(entry, flagged)) return best(anyStyle.filter(c => isIndicatedFor(c, flagged) && c.name !== entry.name), p => LEG_PATTERNS.has(p)) ?? best(pool, same) ?? name
    // A SORE BACK'S TRUNK SLOT TAKES A BRACE that is not the day's own drill over again (a plank beside a bird dog), one the week has not
    // had first, and never the wheel or the hang.
    if (soreBackTrunkOut(entry, flagged)) {
      const braces = anyStyle.filter(c => BACK_BRACES.has(c.name)), other = braces.filter(c => !day.some(o => isGenuineDuplicate(o, c)))
      // (Every brace here done or a repeat of the day's: another quiet trunk move, then hip work, before the same hold twice in one session.)
      const quiet = anyStyle.filter(c => !soreBackTrunkOut(c, flagged) && !day.some(o => isGenuineDuplicate(o, c)))
      return best(other.filter(c => !week.has(c.name)), same) ?? best(other, same) ?? best(quiet, same) ?? best(quiet, p => p === 'isolation_hip') ?? best(braces, same) ?? name
    }
    const legs = (p: MovementPattern) => LEG_PATTERNS.has(entry.movement_pattern) && LEG_PATTERNS.has(p)
    // (On a day led by something else, first one that does not outrank the lead, whatever the style: a split squat for a lunge had
    // become a shoulder day's "Main lift", test:day-purpose P10.)
    const under = (c: ExerciseEntry) => !(lead > 0 && !leadIsLeg && anchorScore(c.mechanics_tier, c.name) > lead)
    // A LIFT WITH A WEIGHT GOES TO ANOTHER WITH A WEIGHT FIRST, whatever its style (his 18 Sep ruling, "weight always wins"): a style's
    // pool held only the bodyweight step-up, and a 130 kg beginner's dumbbell lunge lost its dumbbells for two blocks.
    const withWeight = (from: readonly ExerciseEntry[]) => from.filter(c => under(c) && isExternallyLoaded(c))
    // THE WEEK'S SECOND HELD-BACK LUNGE TAKES ANOTHER ONE-LEG MOVE, one with a weight first: two of one lift share the lighter
    // day's weight, and a one-leg press given twice had printed 12.5 kg for 22.5.
    const fresh = entry.movement_pattern === 'single_leg' ? (l: readonly ExerciseEntry[]) => l.filter(c => !week.has(c.name)) : (l: readonly ExerciseEntry[]) => l
    const weighted = loaded ? best(fresh(withWeight(pool)), same) ?? best(fresh(withWeight(anyStyle)), same) : undefined
    if (weighted) return weighted
    // ...and a held-back bar row goes to one of those rows before any row with no weight (26 Dec 2026): women with a bar and nothing
    // else had a towel row for sixteen weeks on one split and a landmine row on another. THE SAME FOR A PRESS: a pike push-up puts
    // about half the body on the arms, more than the bar she is too light for. With a bar and nothing else she keeps a press she loads.
    const pressed = entry.movement_pattern === 'vertical_push'
    if (loaded && (entry.movement_pattern === 'horizontal_pull' || pressed) && !PIVOTED_BAR.has(name)) {
      const pivoted = wholePool.find(c => PIVOTED_BAR.has(c.name) && c.movement_pattern === entry.movement_pattern && !others.includes(c.name) && !tooHardYet(profile, c, blockIndex))
      if (pivoted) return pivoted.name
      if (pressed && (knownLevelOf(profile) ?? 'beginner') !== 'beginner') return name
    }
    // One end of a landmine or T-bar bar is on the floor, so the hands hold about half of it: with no lighter weight to give,
    // it stays, rather than a towel row. A squat or a hinge on the bar stays too, as the pool keeps it (stageFirstBlockFilter): an
    // air squat is not a squat's work.
    if (loaded && (PIVOTED_BAR.has(name) || (barStillTooHeavy(entry, profile, blockIndex) && (entry.movement_pattern === 'knee_dominant' || entry.movement_pattern === 'hip_hinge')))) return name
    const nearest = best(fresh(pool.filter(under)), same) ?? best(fresh(anyStyle.filter(under)), same) ?? best(pool.filter(under), same) ?? best(anyStyle.filter(under), same) ?? best(pool, same) ?? best(anyStyle, same) ?? best(anyStyle, legs)
    if (nearest || entry.name !== 'Chair Dips') return nearest ?? name
    // CHAIR DIPS ARE NEARLY THE WHOLE BODY ON THE ARMS, shoulders pulled back (25 Dec 2026, the lead's): held back from the heaviest
    // beginners like the floor push-up, and with no kit nothing else is a triceps move. So a push-up the day does not hold,
    // which trains the same muscle: one he can do, else trunk work, and on a day with two trunk moves already the next
    // version up at low reps, as a day's second push-up always is (pushRungOrder, ladderReps).
    const rung = (pushRungOrder(profile, 'Push-Ups', blockIndex) ?? []).filter(n => rungsAllowed.has(n) && !others.includes(n))
    return rung.find(n => canDo(findEntry(n)!)) ?? (day.filter(e => e.movement_pattern === 'core').length < 2 ? best(anyStyle, p => p === 'core') : undefined) ?? rung[0] ?? name
  }
  /** The line for a slot that moved up since the last block, or undefined. */
  const stepNote = (now: string, was: string): string | undefined => {
    const e = findEntry(now), w = findEntry(was)
    if (!e || !w || blockIndex < 1 || e.movement_pattern !== w.movement_pattern) return undefined
    if (isStepUpLadder(now, was)) return ladderNote(now, was)
    const mode = isExternallyLoaded(e) ? loadingMode(e) : null
    return mode === 'barbell' && loadingMode(w) !== 'barbell' && barTooHeavyFor(e, profile, 0) ? barBackNote(now, was) : undefined
  }
  return { pool, pick, stepNote }
}
const LEG_PATTERNS: ReadonlySet<MovementPattern> = new Set<MovementPattern>(['single_leg', 'knee_dominant'])

function stageFirstBlockFilter(pool: ExerciseEntry[], profile: UserProfile, blockIndex: number, trace: ConstraintTrace,
  /** The pool before the style stage, already through the kit, injury and health stages. */
  beforeStyle: ExerciseEntry[]): ExerciseEntry[] {
  const flagged = getFlaggedJoints(profile.injuries || [])
  const out = (ex: ExerciseEntry, reason: string) => { trace.skill_filtered.push({ exercise: ex.name, stage: 'skill', reason }); return false }
  // (A drill chosen for a joint on the injuries list is that joint's work, whatever its place here.)
  let result = pool.filter(ex => isIndicatedFor(ex, flagged)
    || (tooHardYet(profile, ex, blockIndex) ? out(ex, 'an easier version comes first')
      : tooEasyNow(profile, ex.name, blockIndex) ? out(ex, 'past this version already') : true))
  // A MOVEMENT THIS WOULD EMPTY TAKES THE EASY VERSION HIS STYLE LEFT OUT (a combat-style no-kit pool's only hinge is a
  // single-leg one): a style is a taste, and a week with no hinge is a hole.
  const held = new Set(result.map(ex => ex.movement_pattern))
  const emptied = new Set(pool.filter(ex => ex.mechanics_tier !== 'primer' && ex.mechanics_tier !== 'cardio' && !held.has(ex.movement_pattern)).map(ex => ex.movement_pattern))
  if (emptied.size > 0) {
    const off = stageOlderBeginnerFilter(beforeStyle.filter(ex => emptied.has(ex.movement_pattern) && ex.mechanics_tier !== 'primer' && !pool.includes(ex)
      && meetsCapabilityRequirement(ex, profile.training_experience || 'novice') && isSkillAppropriate(ex.name, profile.training_experience || 'novice')), profile, { ...trace, skill_filtered: [] })
    result = [...result, ...off.filter(ex => !tooHardYet(profile, ex, blockIndex) && !tooEasyNow(profile, ex.name, blockIndex))]
  }
  // THE LADDER IGNORES STYLE WITH NO KIT (as the last pushes below do): a combat style tags no knee push-up, and its week was
  // left with one press as if an injury had taken the rest.
  if (firstBlockStart(profile) && equipmentTierFor(profile) === 'bodyweight') {
    const ladder: readonly string[] = [...PUSH_LADDER, RAISED_PIKE]
    result = [...result, ...beforeStyle.filter(ex => ladder.includes(ex.name) && !result.includes(ex) && !tooHardYet(profile, ex, blockIndex) && !tooEasyNow(profile, ex.name, blockIndex))]
  }
  // The raised pike is for a kit with no other overhead press he can do.
  if (result.some(ex => ex.movement_pattern === 'vertical_push' && ex.mechanics_tier !== 'primer' && ex.name !== RAISED_PIKE)) result = result.filter(ex => ex.name !== RAISED_PIKE)
  // The bar goes only where the movement keeps something to do it with: for a squat or a hinge, something with a real
  // weight in it (a push-up or a row under a table is real work for the arms; an air squat is not a squat's).
  const bar = new Set(result.filter(ex => barStillTooHeavy(ex, profile, blockIndex)))
  if (bar.size > 0) {
    const legs = (ex: ExerciseEntry) => ex.movement_pattern === 'knee_dominant' || ex.movement_pattern === 'hip_hinge'
    const left = new Set(result.filter(ex => !bar.has(ex) && ex.mechanics_tier !== 'primer' && (!legs(ex) || isExternallyLoaded(ex))).map(ex => ex.movement_pattern))
    result = result.filter(ex => !bar.has(ex) || !left.has(ex.movement_pattern) || out(ex, 'the empty bar is above this lifter\'s estimate'))
  }
  // THE LAST PUSHES (25 Dec 2026): the push-ups on the fists for sore wrists, then a still chest squeeze, each only where
  // nothing before it leaves the week a horizontal push. So every week holds one, whatever the injuries and kit.
  const fists = new Set<string>(FIST_LADDER)
  const pushes = (keep: (n: string) => boolean) => result.some(ex => ex.movement_pattern === 'horizontal_push' && ex.mechanics_tier !== 'primer' && keep(ex.name))
  if (pushes(n => !fists.has(n) && n !== LAST_PUSH)) result = result.filter(ex => !fists.has(ex.name) && ex.name !== LAST_PUSH)
  else if (pushes(n => fists.has(n))) result = result.filter(ex => ex.name !== LAST_PUSH)
  return result
}

// ---------------------------------------------------------------------------
// STAGE 5: Time-cap density optimization
// ---------------------------------------------------------------------------

const ANTAGONIST_PAIRS: [MovementPattern, MovementPattern][] = [
  ['horizontal_push', 'horizontal_pull'],
  ['vertical_push', 'vertical_pull'],
  ['isolation_bicep', 'isolation_tricep'],
  ['knee_dominant', 'hip_hinge'],
  ['isolation_quad', 'isolation_hamstring'],
  ['core', 'carry'],
]

function getOpposingPattern(pattern: MovementPattern): MovementPattern | null {
  for (const [a, b] of ANTAGONIST_PAIRS) {
    if (pattern === a) return b
    if (pattern === b) return a
  }
  return null
}

/**
 * Whether an exercise may take EITHER slot in a superset pair. The
 * ['knee_dominant', 'hip_hinge'] antagonist entry above exists for pairing a
 * light hinge accessory with a light knee-dominant accessory — it was also,
 * unfiltered, pairing Barbell Squats with Trap Bar Deadlift as A1/A2, two
 * heavy tier1/tier2 compounds that each need full, un-halved rest. Isolation
 * work (tier3) and core/carry work (tagged by pattern, not tier — several
 * core movements like Ab Wheel Rollout are tier2_compound) are the only
 * things meant to go in a superset; every genuine compound lift stays out,
 * regardless of which antagonist pattern pair it happens to match.
 */
function isSupersetEligible(entry: ExerciseEntry): boolean {
  if (entry.movement_pattern === 'core' || entry.movement_pattern === 'carry') return true
  return entry.mechanics_tier === 'tier3_isolation'
}

/**
 * Where the day's main lift sits, or -1 on a day that has none.
 *
 * Deliberately the FIRST tier1_compound and nothing cleverer. The promoted
 * anchor (dayAnchorExercise) cannot be used here: it excludes superset
 * members by design, so asking it which exercise is the anchor while
 * DECIDING the supersets is circular. A day with no tier-1 has no main lift
 * to protect at this stage — promotion happens later, and it already refuses
 * to land on a paired movement.
 *
 * Same notion quality-score.ts's core_before_main rule reads
 * (`ex.tier === 'tier_1_primary'`), so the guard below and the measurement
 * that caught the defect are asking one question, not two.
 */
export function mainLiftIndexOf(entries: readonly (ExerciseEntry | null | undefined)[]): number {
  return entries.findIndex(e => e?.mechanics_tier === 'tier1_compound')
}

/**
 * A SUPERSET MAY NOT STRADDLE THE DAY'S MAIN LIFT.
 *
 * Pairing is only half of a superset; the other half is making the pair
 * ADJACENT, which buildSupersetPairs does by pulling the A2 partner up to sit
 * immediately behind its A1. When A1 sits before the main lift and A2 after
 * it, that pull drags a working exercise in FRONT of the main lift.
 *
 * MEASURED 18 Sep 2026, and this is the whole of the residual
 * `core_before_main` finding: 148 of 9,216 plans. Every one had the same
 * shape — an injured trainee's corrective slot sits at position 2 by design
 * ("rehab is prep, so it belongs where the joint is still fresh"), it is
 * core-patterned, core's antagonist in the table is `carry`, and so a loaded
 * Farmer's Walk was pulled up to position 3 and the barbell bench press
 * pushed to position 4. Nothing was mis-tiered: the selector's own output was
 * correctly sorted tier1 -> tier2 -> tier3 and this pass reordered it.
 *
 * THE CSCS CALL (18 Sep 2026, under Ashley's standing delegation): the day's
 * main lift is the day's priority by definition — it is the movement with the
 * highest neural and technical demand and the one the block's progression is
 * written on, so it goes first, after prep. A loaded carry ahead of it spends
 * grip, trunk and postural endurance on the exercise that needs them least.
 * The carry still gets done; it gets done afterwards, which is where a
 * grip-limited postural task belongs. The corrective drill goes back to being
 * unhurried prep instead of half of a couplet.
 *
 * Refusing the pair is the only honest lever. Keeping the label without the
 * reorder recreates the defect the adjacency pass exists to fix ("Farmer's
 * Walk is tagged [A1] and Dead Bug [A2], but they're separated by four other
 * exercises. Nobody can execute that superset as written"), and pushing A1
 * down to meet A2 would move the corrective slot AFTER the main lift, which
 * is the placement the generator deliberately avoids.
 *
 * Read by BOTH passes that pair — stageTimeCap's rest-halving and
 * buildSupersetPairs' labelling — because they already share
 * isSupersetEligible and a pair that is compressed by one and refused by the
 * other prints a halved rest under no superset at all.
 */
export function pairCrossesMainLift(mainIdx: number, i: number, j: number): boolean {
  return mainIdx >= 0 && i < mainIdx && j >= mainIdx
}

function estimateSessionDuration(exercises: { entry: ExerciseEntry; sets: number; reps: string; restSeconds: number }[]): number {
  return estimateSlotsSeconds(exercises)
}

interface SupersetLabel {
  index: number
  label: string
}

/**
 * THE 20-30 MINUTE PAIRS, one rule for the time cap and the labels (11 Dec 2026, the lead's ruling: pairing happens
 * before the time cap, because pairs share rest, which is the point of them). First an upper push with an upper pull
 * (15 Nov 2026, CSCS: second-tier compounds, never across the main lift); then what is left, never the main lift, a
 * movement-prep drill or cardio, in non-competing pairs, a lower-body lift with an upper-body or trunk one (the
 * rulebook's Decision 5). `paired` is read and written: indices already in a pair stay out.
 */
function shortSessionPairs(entries: (ExerciseEntry | undefined)[], mainIdx: number, paired: Set<number>, isAnchor: (idx: number) => boolean): [number, number][] {
  const out: [number, number][] = []
  const isPush = (e: ExerciseEntry) => e.movement_pattern === 'horizontal_push' || e.movement_pattern === 'vertical_push'
  const isPull = (e: ExerciseEntry) => e.movement_pattern === 'horizontal_pull' || e.movement_pattern === 'vertical_pull'
  const compound = (idx: number) => { const e = entries[idx]; return !paired.has(idx) && e && e.mechanics_tier === 'tier2_compound' && (isPush(e) || isPull(e)) ? e : null }
  for (let i = 0; i < entries.length; i++) {
    const a = compound(i)
    if (!a) continue
    for (let j = i + 1; j < entries.length; j++) {
      const b = compound(j)
      if (!b || pairCrossesMainLift(mainIdx, i, j)) continue
      if (!((isPush(a) && isPull(b)) || (isPull(a) && isPush(b)))) continue
      paired.add(i); paired.add(j); out.push([i, j])
      break
    }
  }
  const LOWER: ReadonlySet<string> = new Set(['hip_hinge', 'knee_dominant', 'single_leg', 'isolation_quad', 'isolation_hamstring', 'isolation_hip', 'isolation_calf'])
  const free = (idx: number) => {
    if (paired.has(idx) || isAnchor(idx)) return null
    const e = entries[idx]
    return e && e.mechanics_tier !== 'primer' && e.mechanics_tier !== 'cardio' && e.mechanics_tier !== 'tier1_compound' ? e : null
  }
  for (let i = 0; i < entries.length; i++) {
    const a = free(i)
    if (!a) continue
    for (let j = i + 1; j < entries.length; j++) {
      const b = free(j)
      if (!b || pairCrossesMainLift(mainIdx, i, j)) continue
      if (LOWER.has(a.movement_pattern) === LOWER.has(b.movement_pattern)) continue
      paired.add(i); paired.add(j); out.push([i, j])
      break
    }
  }
  return out
}

export function buildSupersetPairs(
  exercises: Exercise[],
  pool: ExerciseEntry[],
  duration: SessionDuration,
  style: TrainingStyle,
  trace: ConstraintTrace,
): Exercise[] {
  const isShort = duration === '20-30' || duration === '30-45' || duration === '45-60'
  if (!isShort && style !== 'combat') return exercises

  const result = [...exercises]
  const paired = new Set<number>()
  let labelCounter = 0

  // Read once, off the order this pass was handed: the reorder below only
  // ever moves an A2 EARLIER, so no pairing can change where the main lift
  // sits relative to an exercise that started in front of it.
  const mainIdx = mainLiftIndexOf(result.map(ex => pool.find(e => e.name === ex.name)))

  for (let i = 0; i < result.length; i++) {
    if (paired.has(i)) continue
    const entryA = pool.find(e => e.name === result[i].name)
    if (!entryA || !isSupersetEligible(entryA)) continue

    const opposing = getOpposingPattern(entryA.movement_pattern)
    if (!opposing) continue

    for (let j = i + 1; j < result.length; j++) {
      if (paired.has(j)) continue
      if (pairCrossesMainLift(mainIdx, i, j)) continue
      const entryB = pool.find(e => e.name === result[j].name)
      if (!entryB || !isSupersetEligible(entryB)) continue

      if (entryB.movement_pattern === opposing) {
        const letter = String.fromCharCode(65 + labelCounter)
        result[i] = { ...result[i], superset_label: `${letter}1` }
        result[j] = { ...result[j], superset_label: `${letter}2`, rest: 'alternate' }
        paired.add(i)
        paired.add(j)
        labelCounter++
        break
      }
    }
  }

  // A 20-30 MINUTE SESSION PAIRS AN UPPER PUSH WITH AN UPPER PULL (15 Nov 2026, CSCS). Above, compounds stay out of
  // supersets because each needs its full rest. An antagonist pair is the exception the evidence supports: a press
  // and a pull load different muscles, so each still rests for the other's set plus the shared rest, and paired
  // sets hold their reps in about half the time (Robbins et al. 2010; Weakley et al. 2017). Only second-tier
  // compounds, never the main lift, never lower body (a squat paired with a hinge is the defect noted above), and
  // only at 20-30, where a full-body day's four patterns cannot otherwise fit.
  if (duration === '20-30') {
    // THE DAY'S MAIN LIFT, whatever tier it is (a day with no first-tier compound is anchored on its hardest lift).
    const anchor = dayAnchorExercise(result)
    const pairs = shortSessionPairs(result.map(ex => pool.find(e => e.name === ex.name)), mainIdx, paired,
      idx => idx === mainIdx || result[idx] === anchor || result[idx].tier === 'tier_1_primary')
    for (const [i, j] of pairs) {
      const letter = String.fromCharCode(65 + labelCounter)
      result[i] = { ...result[i], superset_label: `${letter}1` }
      result[j] = { ...result[j], superset_label: `${letter}2`, rest: 'alternate' }
      labelCounter++
    }
  }

  // Labeling alone doesn't make a pair ADJACENT in the rendered order — the
  // A2 partner can still be found sitting several exercises later in the
  // list. An LLM coach review caught exactly that: "Farmer's Walk is tagged
  // [A1] and Dead Bug [A2], but they're separated by four other exercises
  // in the list. Nobody can execute that superset as written." Walk the
  // original order and pull each A2 to sit immediately after its A1;
  // everything else keeps its relative position.
  const ordered: Exercise[] = []
  const emitted = new Set<number>()
  for (let i = 0; i < result.length; i++) {
    if (emitted.has(i)) continue
    ordered.push(result[i])
    emitted.add(i)
    if (result[i].superset_label?.endsWith('1')) {
      const letter = result[i].superset_label![0]
      const partnerIdx = result.findIndex((e, idx) => !emitted.has(idx) && e.superset_label === `${letter}2`)
      if (partnerIdx !== -1) {
        ordered.push(result[partnerIdx])
        emitted.add(partnerIdx)
      }
    }
  }

  return ordered
}

/**
 * The rest floor under one exercise, in seconds — 0 for anything that is not
 * the day's main lift, so callers can write Math.max(rest, floor)
 * unconditionally.
 *
 * ONE function rather than a Math.max sprinkled at each site, because the
 * defect this closes was exactly that shape: the goal's loaded floor WAS
 * asserted at three separate paths (prescription, the weekly rest_adjust,
 * trimWeekRestForBudget) and a fourth path — stageTimeCap's blanket -15s —
 * had no main-lift gate at all, so it silently undercut all three. Every
 * path that can lower a main lift's rest calls this; adding a fifth path
 * without calling it is the only way to reintroduce the bug.
 *
 * `policy` is optional so the duration ESTIMATORS (computeDurationTopUp,
 * sizeBlockToRestBudget) can apply the universal floor without pretending to
 * know the goal's loaded one. They under-estimate rest slightly for a
 * conditioning loaded main lift as a result — pre-existing, unchanged by
 * this, and it errs toward a shorter forecast, never a longer one.
 */
function mainLiftRestFloor(
  entry: ExerciseEntry | undefined,
  policy?: GoalPolicy,
  /**
   * This exercise is the day's PROMOTED anchor — it is not tier-1, but its
   * day contains no tier-1 at all and it is the hardest standalone thing in
   * the session (see dayAnchorExercise in session-derive).
   *
   * 96 of 256 generated days have no tier-1, all of them bodyweight or
   * minimalist, because 6 of the catalogue's 8 tier1_compound entries need a
   * barbell. Without this flag the floor those days get is zero, and the rule
   * "the day's hardest lift keeps its rest" silently covers a pull-up day
   * while leaving a leg day on accessory rest.
   *
   * Only the FLAT 60s applies to a promoted anchor, never the goal's higher
   * loaded floor: minLoadedMainLiftRestSeconds is a density rule about a
   * barbell main lift, and a promoted Air Squat is not one. Promotion should
   * make the app honest about the hardest movement, not quietly rewrite a
   * bodyweight session into a strength session.
   */
  promoted = false,
): number {
  if (!entry) return 0
  if (entry.mechanics_tier !== 'tier1_compound') return promoted ? MAIN_LIFT_REST_FLOOR_SECONDS : 0
  const loaded = policy?.minLoadedMainLiftRestSeconds
  // A PULL-UP OR DIP THAT LEADS THE DAY RESTS LIKE ONE (22 Nov 2026, the persona audit's C19; CSCS, mine): every tier-1
  // lift resting under 90s was a pull-up or chin-up, at 60s in 1,816 slots and in a Maximal Strength block too, 198 of
  // 259 plans with a belt on it. "Bodyweight" kept it on the bodyweight floor, but a tier-1 pull-up is the day's main
  // lift and takes a belt from the muscle-building block: it is a heavy compound and recovers like one. The time it
  // costs comes out of accessory sets (his 18 Sep ruling: protect the rest, do less).
  // ...except on a conditioning plan: his ruling there is that the session still conditions and only the part with a
  // bar on your back rests long, bodyweight included in "everything else" (test:main-lift-rest).
  return loaded && (isExternallyLoaded(entry) || (entry.accepts_added_load && policy?.goal !== 'conditioning'))
    ? Math.max(MAIN_LIFT_REST_FLOOR_SECONDS, loaded)
    : MAIN_LIFT_REST_FLOOR_SECONDS
}

/**
 * THE SHORTEST REST THAT LEAVES THE EXERCISE THE EXERCISE IT IS.
 *
 * Ashley, from the gym floor 17 Sep 2026: *"The rest breaks between the lat
 * pulldown seem very short 30s, check that is correct."* Measured the next
 * day across 1,728 profiles: 49.2% of every exercise in a week rested 30
 * seconds or less, and 29.1% of SECOND-TIER COMPOUNDS — the lat pulldown's
 * class, prescribed 75s by the hybrid style's own table — sat at or under 30.
 * Nothing was miscalculating. The session did not fit, and the generator paid
 * for the overrun by taking rest off everything but the main lift, down to a
 * flat 30 written in two independent places that therefore STACKED.
 *
 * Her ruling, 18 Sep 2026, from four options: PROTECT THE REST, DO LESS.
 * Every exercise keeps a rest that suits it and the session sheds an
 * accessory or a set instead. She rejected today's behaviour (keep the work,
 * shrink the gaps), a flat one-minute middle floor, and being told to train
 * longer. Her reason, in her own option: 30 seconds on a lat pulldown is not
 * a short rest, it is a different exercise, and the reps printed beside it
 * stop being reachable.
 *
 * THE `Math.min` IS THE HALF THAT MATTERS, and it is why this is a floor
 * rather than a table. A floor must never RAISE a rest: combat style
 * deliberately prescribes 60s/45s for its second-tier and isolation work, a
 * primer is 20s on purpose, and some slots are prescribed 0. Taking the tier
 * number as an absolute would quietly rewrite those styles' own density in
 * the name of protecting them. What this stops is the TRIMMER going below
 * what the style asked for.
 *
 * One function, two callers — stageTimeCap at generation time and
 * trimWeekRestForBudget per block. They held separate copies of the 30, which
 * is the shape this file has already recorded going wrong twice ("a
 * constraint asserted at three paths, missed at the fourth").
 */
export const REST_FLOOR_BY_TIER: Record<ExerciseTier, number> = {
  tier_0_primer: 20,
  tier_1_primary: MAIN_LIFT_REST_FLOOR_SECONDS,
  tier_2_secondary: 60,
  tier_3_isolation: 45,
  // Never reached: every caller exempts cardio before asking, because cutting
  // an interval's rest changes what the exercise IS. Present so the record is
  // total and a new caller cannot get `undefined` and fall through to zero.
  tier_4_finisher: 0,
}

export function restFloorFor(
  tier: ExerciseTier,
  /**
   * What the PLAN would prescribe for this exercise with no time pressure at
   * all — the style's own number for this tier, plus the phase's deliberate
   * shift. NOT the value currently on the exercise.
   *
   * MEASURED, and the reason this parameter is what it is: passing the
   * current value made the floor useless one step later. A hybrid isolation
   * slot is prescribed 60s; the trimmer took it to the 45s floor; the
   * anatomical-adaptation phase then applied its own deliberate -15s and
   * landed on 30 — the very number Ashley reported. Two floors, each correct
   * on its own, spending the same 15 seconds twice. Against the UNBUDGETED
   * baseline the same case floors at min(60-15, 45) = 45 and stays there,
   * while a metabolic block that genuinely prescribes 40s keeps its 40.
   */
  unbudgetedSeconds: number,
  /** The main lift's own floor, already resolved from the goal policy. Only consulted for a main lift or a promoted anchor. */
  mainFloorSeconds = 0,
): number {
  if (tier === 'tier_1_primary' || mainFloorSeconds > 0) return Math.max(mainFloorSeconds, REST_FLOOR_BY_TIER.tier_1_primary)
  return Math.min(unbudgetedSeconds, REST_FLOOR_BY_TIER[tier] ?? 0)
}

/**
 * The style's own rest for this exercise's tier, before any time pressure —
 * the one number `restFloorFor` needs and no caller should re-derive. Cardio
 * and anything with no catalogue entry return null: their rest is set by the
 * interval or the bout, not by the tier table, and every caller exempts them.
 */
export function unbudgetedRestSeconds(
  entry: ExerciseEntry | undefined,
  style: TrainingStyle,
  phaseShiftSeconds = 0,
): number | null {
  if (!entry || entry.mechanics_tier === 'cardio') return null
  const table = STYLE_CONFIGS[style].restSeconds
  const base = entry.mechanics_tier === 'tier1_compound' ? table.tier1
    : entry.mechanics_tier === 'tier2_compound' ? table.tier2
    : entry.mechanics_tier === 'tier3_isolation' ? table.tier3
    : REST_FLOOR_BY_TIER.tier_0_primer
  return Math.max(0, base + phaseShiftSeconds)
}

/**
 * THE DAY'S NAMED WORK, IN ITS TRACK'S PRIORITY ORDER (F10, 4 Dec 2026, the simulator's day-coverage finding). A track
 * lists its slots most important first: the compounds, then the isolation the day is named for. The time trimmers read
 * this, never the order the exercises are written in, which is a training order (big muscles first, core last).
 */
function namedSlotOrder(focus: string | undefined, style?: TrainingStyle): string[] {
  const track = focus ? (TRACKS as Record<string, { slots: { patterns: string[] }[] }>)[focus] : undefined
  // A PATTERN THE STYLE REQUIRES COMES FIRST (5 Dec 2026, the audit on F10): combat's loaded carry is named by no track,
  // so ranking by track alone cut it first and 19 combat weeks held none. Core stays with the week's trunk floor.
  const styled = style ? (STYLE_CONFIGS[style]?.requiresPatterns ?? []).filter(p => p !== 'core') : []
  return [...styled, ...(track ? track.slots.flatMap(sl => sl.patterns) : [])]
}

/**
 * WHICH REMOVABLE EXERCISE GOES FIRST WHEN TIME RUNS OUT (F10; CSCS, the lead's): work the day's track does not name
 * goes before named work, and named work goes from the last-named slot up, so a day named for a muscle keeps that
 * muscle's exercise longest. Among equals the later one goes (the old end-of-list rule). -1 when nothing may go.
 * Measured before (test:day-coverage, 30-45 minutes): 64 of 135 days lost a named slot, the trimmers having cut from
 * the end of a list sorted for training order, so a Pull & Hinge day lost its curl and kept its shrugs.
 */
function trimVictimIndex(entries: readonly (ExerciseEntry | undefined)[], removable: (i: number) => boolean, named: readonly string[]): number {
  let best = -1, bestRank = -Infinity
  for (let i = entries.length - 1; i >= 0; i--) {
    if (!removable(i)) continue
    const k = entries[i] ? named.indexOf(entries[i]!.movement_pattern) : -1
    const rank = k < 0 ? Number.MAX_SAFE_INTEGER : k
    if (rank > bestRank) { best = i; bestRank = rank }
  }
  return best
}

function stageTimeCap(
  dayExercises: { entry: ExerciseEntry; sets: number; reps: string; rest: string; restSeconds: number }[],
  budgetSeconds: number,
  style: TrainingStyle,
  policy: GoalPolicy,
  trace: ConstraintTrace,
  /**
   * Names that filled a REQUIRED track slot (selectExercisesForTrack) —
   * Phase 4 below must never remove one of these outright under duration
   * pressure, or Fix 1's "never silently drop the slot" guarantee gets
   * silently undone one stage later. They can still lose SETS (Phase 5),
   * just not disappear entirely.
   */
  protectedNames: Set<string> = new Set(),
  /** The day's named slot patterns, most important first (namedSlotOrder): what Phase 4 keeps longest. */
  namedPatterns: readonly string[] = [],
  /** At 20-30 the session's pairs (shortSessionPairs) are counted before anything is cut. */
  duration?: SessionDuration,
  /** The day's name: Phase 4 never removes the last of what it promises (dayHoldsDefiningWork). */
  focus?: string,
): { entry: ExerciseEntry; sets: number; reps: string; rest: string; restSeconds: number }[] {
  let estimated = estimateSessionDuration(dayExercises.map(e => ({ entry: e.entry, sets: e.sets, reps: e.reps, restSeconds: e.restSeconds })))

  if (estimated <= budgetSeconds) return dayExercises

  // Phase 1: Convert to antagonist supersets (halves rest between paired
  // exercises). Same eligibility gate as buildSupersetPairs — main lifts
  // keep full rest even under time pressure; only isolation/core/carry work
  // gets compressed here.
  const paired = new Set<number>()
  const mainIdxForPairing = mainLiftIndexOf(dayExercises.map(e => e.entry))
  for (let i = 0; i < dayExercises.length; i++) {
    if (paired.has(i)) continue
    if (!isSupersetEligible(dayExercises[i].entry)) continue
    const opposing = getOpposingPattern(dayExercises[i].entry.movement_pattern)
    if (!opposing) continue
    for (let j = i + 1; j < dayExercises.length; j++) {
      if (paired.has(j)) continue
      // The same refusal buildSupersetPairs makes, off the same helper —
      // this pass halves the rest and that one prints the label, and a pair
      // only one of them believes in shows a compressed rest under no
      // superset at all.
      if (pairCrossesMainLift(mainIdxForPairing, i, j)) continue
      if (!isSupersetEligible(dayExercises[j].entry)) continue
      if (dayExercises[j].entry.movement_pattern === opposing) {
        dayExercises[j] = { ...dayExercises[j], restSeconds: Math.round(dayExercises[j].restSeconds * 0.5), rest: `${Math.round(dayExercises[j].restSeconds * 0.5)}s` }
        paired.add(i)
        paired.add(j)
        break
      }
    }
  }

  // ...and at 20-30 the session's own pairs, the ones buildSupersetPairs will label (11 Dec 2026, the lead's ruling:
  // pairing before the time cap; a pair shares its rest, so the day keeps four or five exercises instead of three).
  if (duration === '20-30') {
    const entries = dayExercises.map(e => e.entry)
    // Priced as the session runs it: the second of a pair takes the shared 'alternate' rest (parseRestSeconds' 20 s),
    // the label buildSupersetPairs gives it. Its written rest is left as it is, so a pair the cap later breaks keeps it.
    for (const [, j] of shortSessionPairs(entries, mainIdxForPairing, paired, idx => idx === mainIdxForPairing || entries[idx].mechanics_tier === 'tier1_compound')) {
      dayExercises[j] = { ...dayExercises[j], restSeconds: parseRestSeconds('alternate') }
    }
  }

  estimated = estimateSessionDuration(dayExercises.map(e => ({ entry: e.entry, sets: e.sets, reps: e.reps, restSeconds: e.restSeconds })))
  if (estimated <= budgetSeconds) return dayExercises

  // Phase 2: Reduce rest by 15s across the board — except cardio-tier,
  // same reasoning as trimWeekRestForBudget's own exemption: cutting an
  // interval's rest changes what the exercise IS rather than shaving
  // time off it, and a steady-state block (rest: '0s' by design) has no
  // rest to cut at all. Without this, this earlier, selection-time pass
  // was the one actually responsible for a steady-state exercise showing
  // a stray non-zero rest in the first place — caught live verifying the
  // new cardio reservation, where Elliptical still showed "30s" instead
  // of its real "0s" (Math.max(30, 0 - 15) = 30) despite never going
  // through trimWeekRestForBudget at all.
  //
  // The day's main lift is floored here too. Phase 1 above already exempts
  // it (isSupersetEligible excludes tier1/tier2 compounds), and the comment
  // there says "main lifts keep full rest even under time pressure" — but
  // that was only ever true of Phase 1. This blanket -15s was the path that
  // took a conditioning pull-up from 72s to 57s, and then anatomical
  // adaptation's own -15s took it to 42s. Both later floors were gated on
  // isExternallyLoaded, so a bodyweight main lift fell through every one.
  // The PROMOTED anchor, computed once for this day rather than per exercise.
  // stageTimeCap holds ExerciseEntry objects, not the Exercise rows
  // dayAnchorExercise takes, so it ranks with the shared anchorRank instead —
  // same rule, one definition, no chance of the label and the floor landing
  // on different movements. Nothing is promoted on a day that HAS a tier-1.
  const promotedIdx = (() => {
    if (dayExercises.some(d => d.entry.mechanics_tier === 'tier1_compound')) return -1
    let best = -1, bestRank = 0
    for (let i = 0; i < dayExercises.length; i++) {
      const t = dayExercises[i].entry.mechanics_tier
      if (t === 'cardio' || t === 'primer') continue
      if (!canAnchor(dayExercises[i].entry)) continue
      const r = anchorScore(t, dayExercises[i].entry.name)
      if (r > bestRank) { bestRank = r; best = i }
    }
    return best
  })()
  for (let i = 0; i < dayExercises.length; i++) {
    if (dayExercises[i].entry.mechanics_tier === 'cardio') continue
    // ONE FLOOR FUNCTION, NOT A 30 WRITTEN HERE AND AGAIN IN
    // trimWeekRestForBudget. The old expression floored every non-main lift
    // at a flat 30s, which is what put a 75s-prescribed lat pulldown on a
    // 30-second gap. restFloorFor asks what the exercise needs and never
    // raises a rest the style deliberately set lower — see its header for
    // Ashley's ruling of 18 Sep 2026 and the measurement behind it.
    const floor = restFloorFor(
      mapTier(dayExercises[i].entry.mechanics_tier),
      unbudgetedRestSeconds(dayExercises[i].entry, style) ?? dayExercises[i].restSeconds,
      mainLiftRestFloor(dayExercises[i].entry, policy, i === promotedIdx),
    )
    const newRest = Math.max(floor, dayExercises[i].restSeconds - 15)
    dayExercises[i] = { ...dayExercises[i], restSeconds: newRest, rest: `${newRest}s` }
  }

  estimated = estimateSessionDuration(dayExercises.map(e => ({ entry: e.entry, sets: e.sets, reps: e.reps, restSeconds: e.restSeconds })))
  if (estimated <= budgetSeconds) return dayExercises

  // Phase 3: Drop sets from isolation exercises first
  for (let pass = 0; pass < 3 && estimated > budgetSeconds; pass++) {
    for (let i = dayExercises.length - 1; i >= 0; i--) {
      if (dayExercises[i].entry.mechanics_tier === 'tier3_isolation' && dayExercises[i].sets > 2) {
        dayExercises[i] = { ...dayExercises[i], sets: dayExercises[i].sets - 1 }
        trace.time_cap_adjusted.push({
          exercise: dayExercises[i].entry.name,
          stage: 'time_cap',
          reason: `reduced sets to ${dayExercises[i].sets} to fit ${Math.round(budgetSeconds / 60)}min budget`,
        })
      }
    }
    estimated = estimateSessionDuration(dayExercises.map(e => ({ entry: e.entry, sets: e.sets, reps: e.reps, restSeconds: e.restSeconds })))
  }

  // Phase 4: Only as last resort, remove lowest-tier exercises from the end.
  // Cardio/interval work is skipped here the same way it's protected in
  // Phase 5 below — on a dedicated conditioning day it usually sits at the
  // END of the array (selection sorts tier1->tier2->tier3->cardio), so a
  // blind pop() would remove the conditioning content FIRST on exactly the
  // day it matters most. Required-slot exercises (protectedNames) are
  // skipped the same way — dropping a Fix-1 guaranteed pattern here would
  // silently undo the "never silently drop the slot" promise one stage
  // later; those exercises can still lose sets in Phase 5, just not
  // disappear outright.
  while (estimated > budgetSeconds && trainingSlotCount(dayExercises.map(e => e.entry)) > 3) {
    // Re-derived each pass: the array shrinks below, so "last carrier of this
    // pattern" is a question about the CURRENT day, not the one we started on.
    const entriesNow = dayExercises.map(e => e.entry)
    const removeIdx = trimVictimIndex(entriesNow, i =>
      dayExercises[i].entry.mechanics_tier !== 'cardio' &&
      !protectedNames.has(dayExercises[i].entry.name) &&
      // ...nor what the day's name promises (11 Dec 2026: a low-recovery Shoulders & Abs day lost its shoulder work
      // here, the scorer's day_label_mismatch; dayHoldsDefiningWork is the scorer's and the generator's one question).
      (focus == null || dayHoldsDefiningWork(focus, entriesNow.filter((_, j) => j !== i))) &&
      !isStructuralSlot(entriesNow, i), namedPatterns)
    if (removeIdx < 0 || trainingSlotCount(entriesNow) <= 3) break
    const removed = dayExercises.splice(removeIdx, 1)[0]
    trace.time_cap_adjusted.push({
      exercise: removed.entry.name,
      stage: 'time_cap',
      reason: `dropped entirely — still over ${Math.round(budgetSeconds / 60)}min budget after superset conversion and set reduction`,
    })
    estimated = estimateSessionDuration(dayExercises.map(e => ({ entry: e.entry, sets: e.sets, reps: e.reps, restSeconds: e.restSeconds })))
  }

  // Phase 5: At the three-exercise floor and still over. Rather than stripping
  // the session down to one or two movements, trim sets across the board —
  // a short session should mean fewer sets, not a session missing whole
  // movement patterns. Two working sets is the floor; below that there is no
  // meaningful stimulus.
  // Main lifts are trimmed last, and only once every accessory/isolation
  // slot is already at the 2-set floor — cutting the main lift's volume to
  // hit a time budget is the wrong lever when an accessory still has sets
  // to give up first.
  for (let pass = 0; pass < 4 && estimated > budgetSeconds; pass++) {
    let trimmed = false
    const order = dayExercises
      .map((e, i) => ({
        i,
        cost: e.sets * (e.entry.avg_duration_seconds + e.restSeconds),
        // Cardio/interval work is protected the same as the main lift —
        // trimmed only once every accessory/isolation slot has already
        // given up sets. A conditioning "round" floors at 4, not 2 (see
        // getRoleSetFloor) — an interval circuit cut to 2 rounds isn't a
        // conditioning stimulus.
        isMain: e.entry.mechanics_tier === 'tier1_compound' || e.entry.mechanics_tier === 'cardio',
        floor: e.entry.mechanics_tier === 'cardio' ? 4 : 2,
      }))
      .sort((a, b) => b.cost - a.cost)

    for (const priority of [false, true]) {
      for (const { i, isMain, floor } of order) {
        if (isMain !== priority) continue
        if (estimated <= budgetSeconds) break
        if (dayExercises[i].sets <= floor) continue
        dayExercises[i] = { ...dayExercises[i], sets: dayExercises[i].sets - 1 }
        trimmed = true
        trace.time_cap_adjusted.push({
          exercise: dayExercises[i].entry.name,
          stage: 'time_cap',
          reason: `reduced to ${dayExercises[i].sets} sets — session budget is tight at ${Math.round(budgetSeconds / 60)}min`,
        })
        estimated = estimateSessionDuration(dayExercises.map(e => ({ entry: e.entry, sets: e.sets, reps: e.reps, restSeconds: e.restSeconds })))
      }
      if (estimated <= budgetSeconds) break
    }

    if (!trimmed) break
  }

  return dayExercises
}

// ---------------------------------------------------------------------------
// Split selection (preserved from previous version)
// ---------------------------------------------------------------------------

/** The two-day weeks that were not full body before 26 Dec 2026, and what they were: their cardio, and the most work a low-recovery one holds, still read it. */
function twoDaysOnceSplit(goal: FitnessGoal, splitPref: WorkoutSplit, style: TrainingStyle): TrackFocus[] | null {
  if (['ppl', 'upper_lower', 'full_body', 'bro_split'].includes(splitPref)) return null
  if (style === 'combat') return ['Full Body Power', 'Conditioning & Core']
  if (style === 'functional') return null
  if (style === 'bodybuilding') return ['Chest & Triceps', 'Back & Biceps']
  return goal === 'conditioning' ? ['Full Body Power', 'Conditioning & Core'] : null
}

// Exported 6 Sep 2026 so the second-sport card can say which class day will
// still carry a heavy session, using the SAME split the generator will use.
export function getSplitForDays(dayCount: number, goal: FitnessGoal, splitPref: WorkoutSplit, trainingStyle: TrainingStyle = 'hybrid'): TrackFocus[] {
  if (splitPref === 'ppl') {
    if (dayCount <= 2) return ['Push & Press', 'Pull & Hinge']
    if (dayCount === 3) return ['Push & Press', 'Pull & Hinge', 'Squat & Carry']
    if (dayCount === 4) return ['Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Push & Press']
    if (dayCount === 5) return ['Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Push & Press', 'Pull & Hinge']
    return ['Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Push & Press', 'Pull & Hinge', 'Squat & Carry']
  }
  if (splitPref === 'upper_lower') {
    if (dayCount <= 2) return ['Push & Press', 'Squat & Carry']
    if (dayCount === 3) return ['Push & Press', 'Squat & Carry', 'Upper Pull & Core']
    // The second lower day leads with the hinge (the QA walker, 11 Dec 2026): squat, hinge, squat, hinge across the week.
    if (dayCount === 4) return ['Push & Press', 'Squat & Carry', 'Upper Pull & Core', 'Hinge & Legs']
    if (dayCount === 5) return ['Push & Press', 'Squat & Carry', 'Upper Pull & Core', 'Squat & Carry', 'Pull & Hinge']
    // Six days alternate upper and lower (CSCS, mine, 11 Dec 2026): the fifth day was "Pull & Hinge", half a lower day,
    // so a 20-30 minute hypertrophy week held 25 leg sets against 9 chest; an upper pull day takes its place (21 legs,
    // 13 back, 9 chest measured). The week's hinge stays on the Hinge & Legs day.
    return ['Push & Press', 'Squat & Carry', 'Upper Pull & Core', 'Hinge & Legs', 'Upper Pull & Core', 'Squat & Carry']
  }
  if (splitPref === 'full_body') {
    return Array(dayCount).fill('Full Body Power') as TrackFocus[]
  }
  if (splitPref === 'bro_split') {
    if (dayCount <= 2) return ['Chest & Triceps', 'Back & Biceps']
    if (dayCount === 3) return ['Chest & Triceps', 'Back & Biceps', 'Legs & Calves']
    if (dayCount === 4) return ['Chest & Triceps', 'Back & Biceps', 'Legs & Calves', 'Shoulders & Abs']
    if (dayCount === 5) return ['Chest & Triceps', 'Back & Biceps', 'Legs & Calves', 'Shoulders & Abs', 'Chest & Triceps']
    return ['Chest & Triceps', 'Back & Biceps', 'Legs & Calves', 'Shoulders & Abs', 'Chest & Triceps', 'Back & Biceps']
  }

  // TWO DAYS ARE BOTH FULL BODY (26 Dec 2026, wave 2; the lead's CSCS design), whatever the style, unless he chose a split:
  // one lifting day and a conditioning day, or a chest day and a back day, left 28 of 30 and most of such weeks with a big
  // muscle under four sets. The goal's conditioning still goes after the lifting (assignConditioningNotes).
  if (dayCount <= 2 && twoDaysOnceSplit(goal, splitPref, trainingStyle)) return ['Full Body Power', 'Full Body Power']
  if (trainingStyle === 'combat') {
    if (dayCount === 3) return ['Full Body Power', 'Full Body Power', 'Conditioning & Core']
    if (dayCount === 4) return ['Full Body Power', 'Push & Press', 'Pull & Hinge', 'Conditioning & Core']
    if (dayCount === 5) return ['Full Body Power', 'Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Conditioning & Core']
    return ['Full Body Power', 'Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Conditioning & Core', 'Full Body Power']
  }
  if (trainingStyle === 'functional') {
    if (dayCount <= 2) return ['Full Body Power', 'Squat & Carry']
    if (dayCount === 3) return ['Full Body Power', 'Full Body Power', 'Squat & Carry']
    if (dayCount === 4) return ['Full Body Power', 'Push & Press', 'Pull & Hinge', 'Squat & Carry']
    if (dayCount === 5) return ['Full Body Power', 'Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Full Body Power']
    return ['Full Body Power', 'Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Full Body Power', 'Conditioning & Core']
  }
  if (trainingStyle === 'bodybuilding') {
    if (dayCount === 3) return ['Chest & Triceps', 'Back & Biceps', 'Legs & Calves']
    if (dayCount === 4) return ['Chest & Triceps', 'Back & Biceps', 'Legs & Calves', 'Shoulders & Abs']
    if (dayCount === 5) return ['Chest & Triceps', 'Back & Biceps', 'Legs & Calves', 'Shoulders & Abs', 'Chest & Triceps']
    return ['Chest & Triceps', 'Back & Biceps', 'Legs & Calves', 'Shoulders & Abs', 'Chest & Triceps', 'Back & Biceps']
  }

  if (goal === 'conditioning') {
    if (dayCount === 3) return ['Full Body Power', 'Full Body Power', 'Full Body Power']
    if (dayCount === 4) return ['Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Conditioning & Core']
    if (dayCount === 5) return ['Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Upper Pull & Core', 'Conditioning & Core']
    return ['Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Full Body Power', 'Conditioning & Core', 'Upper Pull & Core']
  }

  if (dayCount <= 2) return ['Full Body Power', 'Full Body Power']
  if (dayCount === 3) return ['Full Body Power', 'Full Body Power', 'Full Body Power']
  if (dayCount === 4) return ['Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Upper Pull & Core']
  if (dayCount === 5) return ['Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Upper Pull & Core', 'Full Body Power']
  return ['Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Upper Pull & Core', 'Conditioning & Core', 'Full Body Power']
}

/**
 * FOUR LIFTING DAYS LEFT OF SIX, THE OTHERS CARDIO (25 Dec 2026, the lead's CSCS decision). The ordinary four-day split hinges
 * and squats once, and somebody who gave the app six or seven days lost half his leg and hinge work the moment two of
 * them were cardio (hinge 14 sets a week to 4). Each main movement twice a week is the frequency a week of six sessions is for:
 * a full-body day takes the second pulling day's place, as the functional style's four days already have it, and its second leg
 * place is a hinge (withHinge): under an hour it held a squat and a lunge, and the week still hinged once. Not over a split he chose, a bodybuilding week (its own days), a
 * conditioning goal, or a runner, whose runs are leg work. Null: the ordinary split.
 */
function splitBesideCardio(profile: UserProfile, liftingDays: number, splitPref: WorkoutSplit): TrackFocus[] | null {
  const chosen = (profile.training_days || []).filter(d => d.available).length, style = profile.training_style || 'hybrid'
  if (liftingDays !== 4 || chosen < 6 || splitPref !== 'ai_recommendation' || runningGoalOf(profile) || (profile.cardio_days_per_week ?? 0) < 2) return null
  return style === 'combat' || style === 'functional' || (style === 'hybrid' && profile.fitness_goal !== 'conditioning') ? getSplitForDays(4, profile.fitness_goal, splitPref, 'functional') : null
}

/** The full-body day with a squat as its main lift and a hinge in its lunge's place, where his pool holds both (splitBesideCardio): the pulling day has the floor pull. */
function withHinge(track: TrackDefinition, pool: readonly ExerciseEntry[]): TrackDefinition {
  const holds = (p: MovementPattern) => pool.some(e => e.movement_pattern === p && /_compound$/.test(e.mechanics_tier))
  if (!holds('hip_hinge') || !holds('knee_dominant')) return track
  return { ...track, slots: track.slots.map((sl, i) => (i === 0 ? { ...sl, patterns: ['knee_dominant' as const] } : sl.patterns.length === 1 && sl.patterns[0] === 'single_leg' ? { ...sl, patterns: ['hip_hinge' as const], required: true } : sl)) }
}

// ---------------------------------------------------------------------------
// Exercise selection for a given track from the filtered pool
// ---------------------------------------------------------------------------

// With the set-count hierarchy in place (main >= accessory >= isolation,
// each individually capped — see enforceSetHierarchy), a longer session can
// no longer be filled by stacking extra sets onto 2-3 accessories; it needs
// more DISTINCT exercises instead. These counts were raised for 60-90/90+
// specifically to close the gap that opened once accessory/isolation top-up
// stopped being allowed to run unbounded.
function getExerciseCountForDuration(duration: SessionDuration): { tier1: number; tier2: number; tier3: number } {
  switch (duration) {
    // 20-30 (15 Nov 2026, CSCS): the main lift and two accessories, no isolation slot. Three exercises is the floor
    // every cut already keeps, so the short session is that floor by design rather than by trimming.
    // 4-5 IN PAIRS (11 Dec 2026, his "yes, go ahead with all six changes", the rulebook's Decision 5): the main lift and two
    // antagonist or non-competing pairs, not three exercises. One isolation slot here; an advanced lifter's +1 makes the
    // second pair. buildSupersetPairs pairs them (push with pull, then lower with upper or trunk).
    case '20-30': return { tier1: 1, tier2: 2, tier3: 1 }
    case '30-45': return { tier1: 1, tier2: 2, tier3: 1 }
    case '45-60': return { tier1: 1, tier2: 2, tier3: 2 }
    case '60-90': return { tier1: 1, tier2: 4, tier3: 3 }
    case '90+': return { tier1: 1, tier2: 5, tier3: 4 }
    default: return { tier1: 1, tier2: 2, tier3: 2 }
  }
}

/**
 * Beginners get one fewer accessory (less volume to recover from, and more
 * attention per movement); advanced trainees get one more. The tier-1 slot is
 * never touched — every session needs its main lift.
 */
function adjustCountsForExperience(
  counts: { tier1: number; tier2: number; tier3: number },
  experience: ExperienceConfig,
): { tier1: number; tier2: number; tier3: number } {
  const adjust = experience.exercise_count_adjust
  if (adjust === 0) return counts

  // A session with no isolation slot (20-30) is already the three-exercise floor: a beginner keeps all three rather
  // than the trim below conjuring an isolation slot (its Math.max(1, ...) would ADD one) or cutting to two.
  if (adjust < 0 && counts.tier3 === 0) return counts

  if (adjust < 0) {
    // Trim accessories first, then secondary compounds. Never below one each.
    const tier3 = Math.max(1, counts.tier3 + adjust)
    const remaining = adjust + (counts.tier3 - tier3)
    return {
      tier1: counts.tier1,
      tier2: Math.max(1, counts.tier2 + remaining),
      tier3,
    }
  }

  return { ...counts, tier3: counts.tier3 + adjust }
}

/**
 * HOW MANY RESISTANCE EXERCISES A SESSION HOLDS AT MOST (Builder B4, 11 Dec 2026; the coaching rulebook's T3, Ashley's
 * "fewer exercises with 3+ sets"): by length and level, the top of the rulebook's range. Novice, which the rulebook
 * does not name, takes the intermediate's figure. 90+ minutes is not in the table and is left as it was. Trims isolation first, then
 * secondary compounds; never the main lift, never a tier below one.
 */
const EXERCISE_CAP: Partial<Record<SessionDuration, Record<'beginner' | 'novice' | 'intermediate' | 'advanced', number>>> = {
  '20-30': { beginner: 4, novice: 4, intermediate: 4, advanced: 5 },
  '30-45': { beginner: 5, novice: 5, intermediate: 5, advanced: 6 },
  '45-60': { beginner: 6, novice: 6, intermediate: 6, advanced: 7 },
  '60-90': { beginner: 6, novice: 8, intermediate: 8, advanced: 8 },
}
function capCountsForLength(
  counts: { tier1: number; tier2: number; tier3: number },
  duration: SessionDuration,
  experience: string | null | undefined,
  lowRecovery = false,
): { tier1: number; tier2: number; tier3: number } {
  const table = EXERCISE_CAP[duration]?.[(experience ?? 'novice') as 'beginner' | 'novice' | 'intermediate' | 'advanced']
  // LOW RECOVERY TRAINS FEWER EXERCISES, NOT THINNER ONES (11 Dec 2026, the audit's CSCS reading: "fewer exercises at 3
  // sets beats 4-5 at 2"): one exercise under the table, never under three, since accessories now start at 3 sets.
  const total = counts.tier1 + counts.tier2 + counts.tier3
  const cap = lowRecovery ? Math.max(3, Math.min(table ?? total, total) - 1) : table
  if (cap == null) return counts
  const out = { ...counts }
  while (out.tier1 + out.tier2 + out.tier3 > cap && out.tier3 > (counts.tier3 > 0 ? 1 : 0)) out.tier3--
  while (out.tier1 + out.tier2 + out.tier3 > cap && out.tier2 > 1) out.tier2--
  return out
}

// A bodyweight/thin-pool session that reuses an exercise across multiple
// days in the week (the refill() fallback below explicitly allows this —
// an empty session is worse than a repeat) can otherwise reuse it on EVERY
// training day. Combined with each day's own per-exercise set ceiling
// (see getRoleSetCeiling), an uncapped exercise could still land at
// 4-5 days x 3-4 sets — the review's literal complaint was Hanging Leg
// Raises at 26 sets/week. Capped at 2 appearances/week; see below.
const WEEKLY_APPEARANCE_CAP = 2

/**
 * A THIN DAY, in the two numbers the day-purpose gate has used since Sam's report (9 Oct 2026): nine working sets or
 * fewer, with ten minutes or more of its time left over. Read by the last step of balanceWeeklyStructure.
 */
/** The sets a week an arm muscle or the calves are fed to with a short day's spare time (weekly-volume.ts counts them, helpers at half). */
const SMALL_MUSCLE_AIM = 8
const THIN_DAY_WORKING_SETS = 9
const THIN_DAY_SPARE_SECONDS = 10 * 60
/** So few sets that the day takes a hinge or a row as well (the thin-day step in balanceWeeklyStructure). */
const IDLE_DAY_WORKING_SETS = 7

/**
 * Redistributes accessory slots between isolation (tier3) and compound-
 * accessory (tier2) without changing the total accessory count — a goal's
 * isolationSlotShift moves slot BUDGET (what kind of accessory work fills
 * the session), not overall volume (policy.setVolumeMultiplier already owns
 * volume). Positive = more isolation/variety (hypertrophy); negative =
 * fewer isolation slots in favor of compound/multi-joint accessories
 * (fat_loss, functional, conditioning). Tier1 (main lift) is never touched
 * — that's the count the "fat_loss never has fewer main-compound slots
 * than hypertrophy" audit guards. Floored at 1 each so a goal can never
 * zero out an entire tier's presence.
 */
function applyIsolationSlotShift(
  counts: { tier1: number; tier2: number; tier3: number },
  shift: number,
): { tier1: number; tier2: number; tier3: number } {
  if (shift === 0) return counts
  const tier3 = Math.max(1, counts.tier3 + shift)
  const actualShift = tier3 - counts.tier3
  const tier2 = Math.max(1, counts.tier2 - actualShift)
  return { tier1: counts.tier1, tier2, tier3 }
}

/** True for exercises functional's preferUnilateralCarry policy should surface first: unilateral movements, carry-pattern work, and rotational/anti-rotation core/accessory work — the "unilateral, carry, rotational and multi-planar" emphasis from the differentiation round. */
function isUnilateralCarryOrRotational(e: ExerciseEntry): boolean {
  return e.unilateral || e.movement_pattern === 'carry' || e.angle_vector === 'rotational' || e.angle_vector === 'anti_rotation'
}

/**
 * Goal- and capability-aware candidate ordering. Every existing eligibility
 * filter (equipment/injury/style/skill/pattern/family/weekly-used) runs
 * unchanged before this is ever called, so pattern-coverage and required-
 * slot guarantees are untouched; this only changes which of several
 * ALREADY-eligible candidates gets tried first.
 *
 * Capability-tier bias (primary split): meetsCapabilityRequirement is a
 * pure floor — an on-ramp/regression variant (Pull-Ups (Assisted), Goblet
 * Squats, ...) clearing the floor for a trainee who has already outgrown it
 * was winning selection purely on shuffle luck, with nothing upstream ever
 * preferring the full version once both are eligible. Regression variants
 * (isRegressionFor, periodization.ts) are demoted below every non-regression
 * alternative in the SAME candidate list — never excluded outright, so a
 * slot where the regression variant is the only eligible option still fills.
 *
 * Goal-aware ordering (secondary, within each half): when a policy prefers
 * unilateral/carry/rotational work, those candidates are tried first within
 * whichever capability tier they landed in.
 */
/**
 * How much a band gives up to a real weight for a main or secondary slot.
 * Sized deliberately: above the 0.3 tie-break jitter and above anything the
 * five scoring factors can swing together (~5), and far below the 30-point
 * gap between mechanics tiers — so it reorders implements WITHIN a tier and
 * can never reorder the tiers themselves.
 */
const BAND_WITHOUT_WEIGHT_PENALTY = 12

/** Shared empty set, so the no-injury path doesn't allocate one per candidate scored. */
const EMPTY_JOINTS: Set<string> = new Set()

export interface ScoreContext {
  /** The day's own patterns (track.primary_patterns + secondary_patterns) — what "supports today's session" is measured against. */
  trackPatterns: MovementPattern[]
  selectedSoFar: ExerciseEntry[]
  weeklyAppearanceCount?: Map<string, number>
  /** The trainee's injured joints, so a band prescribed AS rehab is never demoted for being a band. */
  flaggedJoints?: Set<string>
  /**
   * True when some OTHER candidate in this same ranked list carries a real
   * external load. Filled in by orderCandidates, never by a caller: it is a
   * property of the slot being filled, not of the pool in general, and that
   * is exactly what makes the band rule a preference rather than a ban.
   */
  listHasLoadedAlternative?: boolean
  /**
   * What the trainee can train with — used ONLY to decide whether the
   * equipment_fit factor applies at all (see EQUIPMENT_QUALITY_TIERS). The
   * pool reaching this scorer is already equipment-filtered, so this is not
   * a second filter; omitted means the factor is off, which is why every
   * call site passes it explicitly rather than defaulting to full_gym.
   */
  equipmentAccess?: EquipmentAccess
  /**
   * The trainee's chosen style, so an entry reinstated by
   * stageStyleFilter's per-pattern floor can be ranked below an on-style one
   * instead of competing with it as an equal. Omitted means the factor is
   * off — the same convention equipmentAccess uses.
   */
  trainingStyle?: TrainingStyle
  /**
   * Names in THIS ranked list that have a better-loading peer for the same
   * pattern and tier in the same list. Filled in by orderCandidates, never by
   * a caller, for the same reason listHasLoadedAlternative is: "was a better
   * tool genuinely on offer for THIS slot" is the only form of the question
   * that cannot punish a trainee whose kit really is a backpack.
   */
  betterImplementInList?: Set<string>
  /**
   * The person's WHOLE constrained pool, when the implement question should be
   * asked against it rather than against this one slot's shortlist. Set only
   * for the tiers in POOL_WIDE_IMPLEMENT_TIERS; absent everywhere else, which
   * keeps the slot-local behaviour byte-for-byte for every other trainee.
   */
  implementPeerPool?: ExerciseEntry[]
}

/**
 * The five VISION.md-named factors (quality/goal/experience/session/
 * variety), each isolated to its own point value instead of folded straight
 * into one number. Deliberately excludes the tier-preference bonus and the
 * tie-break jitter below — those decide close ties or keep a compound ahead
 * of an accessory, which is structural, not "a coach's reasoning" a trainee
 * would find non-obvious (VISION.md Step 2: "where a choice is non-obvious,
 * say why"). Kept as a Record so explainWinner (below) can diff two
 * candidates factor-by-factor to find what actually decided a pick, instead
 * of guessing from the final score alone.
 */
export interface ScoreFactors {
  role_support: number
  goal_fit: number
  experience_fit: number
  session_balance: number
  weekly_variety: number
  equipment_fit: number
  /** Off-style entries reinstated by stageStyleFilter's per-pattern floor rank below on-style ones. */
  style_fit: number
}

export interface ScoredCandidate {
  e: ExerciseEntry
  score: number
  factors: ScoreFactors
}

/**
 * Weighs one eligible candidate the way a coach actually chooses, not just
 * filters (VISION.md: "score eligible candidates on quality, goal fit,
 * experience fit, what's already in the session, and variety across the
 * block — then pick the best, not any valid one"). Every weight below reuses
 * a signal that already existed in this file for some OTHER purpose
 * (PATTERN_TO_RELATED_ISOLATION, GoalPolicy, isRegressionFor,
 * WEEKLY_APPEARANCE_CAP) — this is the first place they combine into an
 * actual ranking instead of being applied individually.
 *
 * Cross-week/cross-block variety is deliberately NOT part of this score —
 * that's rotateVariation()'s job at block boundaries, with its own
 * used-name tracking. This function only orders ONE day's candidates at the
 * moment of the initial pick.
 */
/**
 * EXPORTED FOR test:chosen-not-shuffled, 16 Sep 2026, and for the same reason
 * getAffinityPrimerPool is: a check that hand-copies this logic can silently
 * drift out of sync with it, and then proves nothing about the plan people
 * actually get.
 *
 * VISION's claim is "score eligible candidates... then pick the best, not any
 * valid one". That was UNGUARDED — nothing here would have noticed the ranking
 * becoming a shuffle, which is not hypothetical: this file's own comments
 * record 906 main/secondary slots resolved by a coin flip before the band rule
 * existed, and a jitter term big enough to overturn a real difference would put
 * the app straight back there with every gate still green.
 */
export function scoreCandidate(candidate: ExerciseEntry, policy: GoalPolicy, rawExperience: TrainingExperience, ctx: ScoreContext): { score: number; factors: ScoreFactors } {
  const factors: ScoreFactors = { role_support: 0, goal_fit: 0, experience_fit: 0, session_balance: 0, weekly_variety: 0, equipment_fit: 0, style_fit: 0 }

  // 1. Quality for the role: an isolation exercise that directly supports
  // today's main compound pattern (hamstring work on a hinge day) beats one
  // that's only generically eligible for the slot.
  if (ctx.trackPatterns.some(p => (PATTERN_TO_RELATED_ISOLATION[p] ?? []).includes(candidate.movement_pattern))) {
    factors.role_support = 2
  }

  // 2. Goal fit — GoalPolicy's existing preferences, now weighted instead of
  // an absolute float-to-top/bottom split.
  let goalFit = 0
  if (policy.preferUnilateralCarry && isUnilateralCarryOrRotational(candidate)) goalFit += 2
  if (policy.goal === 'fat_loss' && candidate.mechanics_tier === 'tier2_compound') goalFit += 1
  if (policy.goal === 'conditioning' && candidate.joint_stress === 'low') goalFit += 1
  if (policy.goal === 'hypertrophy' && STABILITY_LIMITED_FOR_HYPERTROPHY.has(candidate.name)) goalFit -= 3
  factors.goal_fit = goalFit

  // 3. Experience fit — was an absolute "sort after every non-regression"
  // partition; now a real penalty that composes with everything else
  // instead of overriding it (a regression can still win if every other
  // eligible candidate is a worse fit on every other axis).
  factors.experience_fit = isRegressionFor(candidate.name, rawExperience) ? -3 : 0

  // 4. What's already in the session — penalize real muscle overlap with
  // anything already picked today, so the session comes out balanced rather
  // than four different exercises hammering the same muscle.
  let overlapPenalty = 0
  for (const already of ctx.selectedSoFar) {
    const overlap = already.primary_muscles.filter(m => candidate.primary_muscles.includes(m)).length
    if (overlap >= 2) overlapPenalty -= 1
  }
  factors.session_balance = Math.max(overlapPenalty, -3)

  // 5. Variety across the week — graduated, on top of (not instead of)
  // WEEKLY_APPEARANCE_CAP's hard ceiling elsewhere: each prior appearance
  // this week costs a point, so a fresh exercise wins over a repeat before
  // the cap ever has to step in.
  factors.weekly_variety = ctx.weeklyAppearanceCount ? -(ctx.weeklyAppearanceCount.get(candidate.name) ?? 0) : 0

  // 6. Best tool for the job — prefer the implement that loads a working set
  // well over one that merely qualifies, when the trainee owns both. Before
  // this existed equipment was a filter and never a preference, so a
  // full-gym tricep slot scored a resistance band and a cable stack
  // identically and resolved on jitter.
  //
  // Kept at +/-1 ON PURPOSE — the same order as role_support and goal_fit,
  // and an order of magnitude below the tier gap (30/60/90) so it can
  // reorder two same-tier candidates but can NEVER promote an isolation
  // exercise over a compound. role_support (+2) alone outweighs it, which is
  // the right precedence: an exercise that genuinely supports today's main
  // pattern beats a nicer implement doing something less relevant.
  //
  // Injuries need no carve-out here. Injury filtering runs BEFORE scoring
  // (findForSlot scores an already-filtered `pool`), so when a shoulder
  // rules out pushdowns and skull crushers those candidates are gone and the
  // band wins for being the only survivor, whatever it scores. A preference
  // can only ever choose between options that are already safe.
  if (ctx.equipmentAccess && EQUIPMENT_QUALITY_TIERS.has(ctx.equipmentAccess) && !isEquipmentQualityExempt(candidate)) {
    const rank = bestEquipmentRank(candidate)
    factors.equipment_fit = rank === 'high' ? 1 : rank === 'low' ? -1 : 0

    // ...AND DECISIVE when the better tool is right there. +/-1 is a
    // tie-break, and 8 Sep 2026 showed a tie-break is not enough: two prior
    // appearances this week (weekly_variety, factor 5) cancel it exactly, so
    // a weighted backpack could still beat a dumbbell for the same movement.
    // Ashley met that as a Backpack Lateral Raise beside a barbell bench
    // press.
    //
    // Scoped to THIS list and to the same pattern and tier, so it can only
    // fire when a genuinely equivalent better implement was on offer for this
    // slot — a trainee whose only option is improvised keeps it, unpenalised.
    // Magnitude sits above anything the five factors can swing together (~5)
    // and far below the 30-point tier gap, so it reorders implements within a
    // tier and never reorders the tiers themselves.
    if (rank === 'low' && ctx.betterImplementInList?.has(candidate.name)) {
      factors.equipment_fit -= IMPROVISED_OVER_REAL_PENALTY
    }
  }

  // 7. Style fit — the ranking half of stageStyleFilter's per-pattern floor.
  // An entry reinstated there is off-style by definition, and must lose to
  // any on-style option for the same slot; without this the floor would not
  // widen the choice, it would erase the preference. Kept at the same
  // magnitude as the equipment gap, and well under the tier gap.
  if (ctx.trainingStyle && !candidate.style_tags.includes(ctx.trainingStyle)) {
    factors.style_fit = -2
  }

  let score = factors.role_support + factors.goal_fit + factors.experience_fit + factors.session_balance + factors.weekly_variety + factors.equipment_fit + factors.style_fit

  // Tier preference — deliberately UNCONDITIONAL and with a much bigger gap
  // than every other factor combined can ever swing (roughly +/-10 at the
  // extreme): a tier1 main lift must never lose a comparison to a tier2/3
  // accessory, in ANY call site, not just the ones that obviously mix tiers
  // (refill()). findForSlot's required-pattern slots can ALSO have tier set
  // to null (any tier satisfies the slot) — that's exactly where this bit
  // me. The goal-fit bonus two lines up (+1 for a fat_loss tier2_compound)
  // was enough, on its own, to occasionally outrank an available tier1
  // candidate in one of those null-tier slots: caught live by test:audit's
  // goal_structure check, which measured a fat_loss day landing on fewer
  // main-compound slots than hypertrophy for exactly that reason — a rowing
  // slot resolved to Dumbbell Rows (tier2) instead of Barbell Rows (tier1)
  // purely because of the fat_loss bonus. pickFromTier/findForSlot calls
  // that already fixed their own tier before filtering are unaffected
  // (every candidate in the list gets the identical bonus, so relative
  // order — and therefore all the OTHER scoring below — is untouched); this
  // only changes outcomes where multiple tiers were being compared side by
  // side, which is exactly where it needs to. Kept OUT of `factors` on
  // purpose — explainWinner must never cite "it's a bigger movement" as a
  // trainee-facing reason, that's baseline session structure, not a
  // non-obvious coaching call.
  score += ({ tier1_compound: 90, tier2_compound: 60, tier3_isolation: 30 } as Record<string, number>)[candidate.mechanics_tier] ?? 0

  // A REAL WEIGHT BEATS A BAND, when a real weight is actually on offer.
  //
  // A resistance band is not in LOADED_EQUIPMENT, so the app shows NO WEIGHT
  // for it — the lift can only progress by reps and the weight column that
  // carries a lift's whole progression story is blank. MEASURED before this
  // existed: 906 of 18,909 main/secondary slots (4.79%) resolved to a band
  // on a day that already contained a real load, peaking at 8.03% for a
  // minimalist trainee. Nothing was broken; nothing was CHOOSING either.
  // Dumbbell Shoulder Press and Band Shoulder Press are both tier2_compound
  // vertical_push and scored IDENTICALLY on all five factors above, so the
  // winner was decided by the jitter two lines down. A coin flip, 906 times.
  //
  // Four conditions, each load-bearing:
  //   - listHasLoadedAlternative keeps this a PREFERENCE, not a ban. A
  //     minimalist trainee whose only vertical_pull is a band keeps the band;
  //     demoting the only thing left is not an improvement.
  //   - the isIndicatedFor exemption protects the rehab pass. Spanish Squat
  //     is a patellar-tendon rehab tool and Kneeling Band Lat Pulldown is
  //     shoulder-tolerable pulling; 352 current placements are deliberate
  //     rehab and must survive untouched.
  //   - tier1/tier2 only. A band in a tier3 isolation slot (Band Pull-Aparts,
  //     Band Face Pulls) is the right tool for that job.
  //   - the magnitude sits above the jitter (0.3) and above anything the five
  //     factors can swing together (~5), and far below the 30-point gap
  //     between tiers — so it reorders IMPLEMENTS within a tier and never
  //     reorders the tiers themselves.
  //
  // Kept OUT of `factors` for the same reason as the tier bonus directly
  // above: "we used the real weight because you have one" is baseline
  // structure, not a non-obvious coaching call, and explainWinner would
  // otherwise cite it on nearly every affected pick.
  if (
    ctx.listHasLoadedAlternative &&
    (candidate.mechanics_tier === 'tier1_compound' || candidate.mechanics_tier === 'tier2_compound') &&
    isBandEquipped(candidate) &&
    !isExternallyLoaded(candidate) &&
    !isIndicatedFor(candidate, ctx.flaggedJoints ?? EMPTY_JOINTS)
  ) {
    score -= BAND_WITHOUT_WEIGHT_PENALTY
  }

  // Tie-break only: small enough to never overturn a genuine difference
  // above, large enough to stop two truly equal candidates from always
  // resolving the same way. Goes through the same seeded randomSource() as
  // everything else, so audit/test runs stay reproducible.
  score += (randomSource() - 0.5) * 0.6

  return { score, factors }
}

export function orderCandidates(candidates: ExerciseEntry[], policy: GoalPolicy, rawExperience: TrainingExperience, ctx: ScoreContext): ScoredCandidate[] {
  // Answered here, once, from the list actually being ranked — not by any
  // caller and not from the pool at large. "Was a real weight on offer for
  // THIS slot?" is the only form of the question that makes the band rule
  // safe for a trainee whose whole kit is bands.
  // Same question, same scope, for the implement: which candidates here are
  // improvised while an equivalent better-loading one sits in the same list?
  //
  // WIDENED 20 Sep 2026, for full gyms only. The slot-local scope above is
  // right for a trainee whose kit really is a backpack, and wrong for someone
  // standing in a commercial gym: it asks "was a better tool shortlisted for
  // this slot" when the honest question is "do they OWN a better tool". A
  // Backpack Curl whose dumbbell equivalent was not in that slot's shortlist
  // sailed through unpenalised, and rotation — which does ask pool-wide —
  // cannot rescue a pick that has already been made.
  const betterImplementInList = new Set<string>()
  if (ctx.implementPeerPool) {
    for (const c of candidates) {
      if (hasBetterLoadingPeer(c, ctx.implementPeerPool)) betterImplementInList.add(c.name)
    }
  } else {
    for (const c of candidates) {
      if (bestEquipmentRank(c) !== 'low' || isEquipmentQualityExempt(c)) continue
      if (candidates.some(o =>
        o.movement_pattern === c.movement_pattern &&
        o.mechanics_tier === c.mechanics_tier &&
        bestEquipmentRank(o) === 'high')) {
        betterImplementInList.add(c.name)
      }
    }
  }
  const scoped: ScoreContext = {
    ...ctx,
    listHasLoadedAlternative: candidates.some(e => isExternallyLoaded(e) && !isBandEquipped(e)),
    betterImplementInList,
  }
  return candidates
    .map(e => ({ e, ...scoreCandidate(e, policy, rawExperience, scoped) }))
    .sort((a, b) => b.score - a.score)
}

/**
 * One human-readable clause per reason factor, VISION.md Step 2 style
 * ("trap bar rather than conventional because your recovery is stretched
 * thin"). Every branch here states something independently verifiable about
 * `winner` — never invented, never guessed — which is why this only runs
 * against the SPECIFIC factor explainWinner already proved was decisive,
 * not against the winner's full trait list.
 */
const REASON_CLAUSES: { [K in keyof ScoreFactors]: (winner: ExerciseEntry, runnerUp: ExerciseEntry, policy: GoalPolicy) => string } = {
  role_support: (w, r) => `${w.name} over ${r.name} because it lines up more directly with today's main movement pattern, not just generically eligible for the slot.`,
  goal_fit: (w, r, policy) => {
    if (policy.preferUnilateralCarry && isUnilateralCarryOrRotational(w)) return `${w.name} over ${r.name} because unilateral, single-side work fits your training goal better.`
    if (policy.goal === 'fat_loss' && w.mechanics_tier === 'tier2_compound') return `${w.name} over ${r.name} to keep a bigger, more efficient movement in the mix for fat loss.`
    if (policy.goal === 'conditioning' && w.joint_stress === 'low') return `${w.name} over ${r.name} because it's easier on your joints, matching your conditioning focus.`
    return `${w.name} over ${r.name} to better fit your ${policy.label.toLowerCase()} goal.`
  },
  experience_fit: (w, r) => `${w.name} over ${r.name} because you're ready for the standard version, not the easier on-ramp.`,
  session_balance: (w, r) => `${w.name} over ${r.name} to avoid repeating a muscle group you already worked earlier in this session.`,
  weekly_variety: (w, r) => `${w.name} over ${r.name} because it's fresher — ${r.name} already showed up earlier this week.`,
  // Names the runner-up's implement rather than praising the winner's, because
  // the runner-up is the one whose absence needs explaining — a trainee who
  // expected a band and got a cable wants to know why, and "you've got better
  // available" is the honest answer. Only ever fires when the trainee's own
  // equipment includes the better tool (the factor is gated on that), so it
  // can't tell a home trainee they should have used a machine.
  equipment_fit: (w, r) => `${w.name} over ${r.name} because it loads the movement better with the equipment you've got.`,
  // Fires only when the runner-up was reinstated by the per-pattern floor —
  // i.e. this movement had so few on-style options that off-style ones were
  // let back in, and an on-style one still won. Says what is true and why it
  // is not a complaint: the wider list is there so the movement has a real
  // choice, not so the style stops meaning anything.
  style_fit: (w, r) => `${w.name} over ${r.name} because it fits your training style — ${r.name} is only on the list because this movement has few options that do.`,
}

/**
 * The "quieter" design call (VISION.md Step 2 plan, confirmed with Ashley):
 * only speak up when a factor genuinely decided the pick, not whenever one
 * merely applied. Compares the winner against the very next candidate in
 * the same ranked list (its real runner-up, not some other alternative),
 * and only returns a note when one reason factor accounts for at least half
 * of the total score gap between them — i.e. it's the reason they'd have
 * tied, or the runner-up would have won, without it. A close call with no
 * single deciding factor (or one only separated by tier/jitter) stays
 * silent, same as an obvious pick always has.
 */
export function explainWinner(winner: ScoredCandidate, runnerUp: ScoredCandidate | undefined, policy: GoalPolicy): string | undefined {
  if (!runnerUp) return undefined
  const totalGap = winner.score - runnerUp.score
  if (totalGap <= 0) return undefined
  const keys = Object.keys(winner.factors) as (keyof ScoreFactors)[]
  const decisive = keys
    .map(key => ({ key, diff: winner.factors[key] - runnerUp.factors[key] }))
    .filter(d => d.diff > 0)
    .sort((a, b) => b.diff - a.diff)[0]
  if (!decisive || decisive.diff < totalGap * 0.5) return undefined
  return REASON_CLAUSES[decisive.key](winner.e, runnerUp.e, policy)
}

/**
 * The subset of an already-filtered pool that's primer-tier AND
 * affinity-matched to a track's primer_patterns — the exact predicate
 * selectExercisesForTrack uses to decide whether a day's primer comes
 * from the affinity-preferred pool or falls back to any eligible primer.
 * Exported (not just a local const inside selectExercisesForTrack) so
 * quality-score.ts's primerFit dimension can ask "would THIS profile have
 * had a matching primer" — e.g. against an injury-free clone of the same
 * profile, to tell an injury-driven fallback apart from a genuine
 * catalogue-thin one — by calling the SAME function real selection uses,
 * not a hand-copied filter that can silently drift out of sync with it if
 * this predicate ever changes.
 */
export function getAffinityPrimerPool(pool: ExerciseEntry[], trackPatterns: MovementPattern[]): ExerciseEntry[] {
  return pool.filter(e =>
    e.mechanics_tier === 'primer' &&
    (e.primer_pattern_affinity ?? []).some(p => trackPatterns.includes(p))
  )
}

/**
 * The gentlest movement the database marks as INDICATED for an injured
 * joint — the rehab work a physio would prescribe FOR it, as opposed to
 * merely tolerate.
 *
 * exercise-db.ts's own doc comment on `indicated_joints` has always said
 * "the plan should deliberately include them when the matching injury is
 * present, which is the whole reason this is a third state rather than a
 * boolean." Until this function existed, nothing did: `isIndicatedFor` was
 * read only by `isContraindicatedFor` (to keep rehab ELIGIBLE) and by the
 * line that labels a rehab movement "Chosen to help your shoulder" — a
 * sentence that was untrue, because nothing had chosen it. MEASURED before
 * this landed, across 576 training days per joint: rehab arrived on 51.0%
 * of a shoulder-injured trainee's days and 50.7% of a knee-injured
 * trainee's, purely by luck of the shuffle, and 40 of 144 knee plans
 * contained no knee rehab at all.
 *
 * GENTLEST IS TIER-THEN-DURATION, and it has to be, because the obvious
 * signal doesn't work: every knee-indicated entry in the database is
 * `joint_stress: 'low'`, so that field cannot discriminate between a
 * 24-second seated quad set and a 40-second wall sit, and using it would
 * only look principled.
 *
 * tier2_compound is excluded outright rather than merely ranked last. That
 * is Ashley's ruling made mechanical: rehab goes in EVERY session, and the
 * only version of "every session" that stays defensible is the small one —
 * a short-arc quad set on a bench-press day is prep, a Spanish Squat is leg
 * day arriving uninvited. Those movements stay fully available through
 * ordinary slots; they're just not what a guaranteed slot reaches for.
 */
export function pickRehabMovement(
  pool: ExerciseEntry[],
  flaggedJoints: Set<string>,
  weeklyUsed: Set<string>,
): ExerciseEntry | null {
  if (flaggedJoints.size === 0) return null
  // `pool` is already equipment/injury/experience filtered, so anything here
  // is genuinely available to this trainee.
  const indicated = pool.filter(e => isIndicatedFor(e, flaggedJoints) && e.mechanics_tier !== 'tier2_compound')
  if (indicated.length === 0) return null

  // Warm-up tier first where it exists (the whole shoulder set), isolation
  // otherwise (the whole knee set) — never both at once, so a 15-second band
  // pull-apart is never compared against a 28-second leg curl as though the
  // numbers meant the same thing.
  const primers = indicated.filter(e => e.mechanics_tier === 'primer')
  // A KNEE'S REHAB IS QUAD WORK FIRST (22 Nov 2026, his "yes fix all three" on a 45-year-old with a bad knee; CSCS, mine).
  // The knee set holds quad drills (terminal knee extensions, short-arc quad sets) and hamstring curls, and the shuffle
  // gave curls on most days: with his ordinary leg curls on top, a bad knee got about 9 hamstring sets a week against
  // one leg press. Quadriceps strength is what every knee-pain guideline puts first (NICE and OARSI for osteoarthritis,
  // the patellofemoral consensus), so the guaranteed slot takes a quad drill where one exists; curls stay in ordinary slots.
  const quad = flaggedJoints.has('knee') ? indicated.filter(e => e.mechanics_tier !== 'primer' && (e.movement_pattern === 'isolation_quad' || e.movement_pattern === 'knee_dominant')) : []
  const band = primers.length > 0 ? primers : quad.length > 0 ? quad : indicated

  // "Gentlest" is a BAND, not the single cheapest entry, and that distinction
  // is load-bearing. MEASURED with a strict minimum: Seated Short-Arc Quad
  // Set (24s) is uniquely the shortest knee drill, so it won every session of
  // every knee plan — 576 of 576, the same movement for sixteen weeks. Rehab
  // is repetitive by nature but that is monotony, not prescription. Within a
  // quarter of the cheapest option everything is equivalently gentle, so
  // rotate freely inside that; Ashley's ruling survives intact because the
  // band still excludes Wall Sit (40s) and tier2 was never in the running.
  const cheapest = Math.min(...band.map(e => e.avg_duration_seconds))
  const gentlest = band.filter(e => e.avg_duration_seconds <= cheapest * 1.25)
  // Prefer one not already used this week, then shuffle — the same idiom the
  // primer pick uses immediately below.
  return shuffle(gentlest.filter(e => !weeklyUsed.has(e.name)))[0] ?? shuffle(gentlest)[0] ?? null
}

/**
 * Which isolation patterns are "the target muscle" for a given day's own
 * compound pattern(s) — e.g. a hinge day's hamstring isolation work directly
 * supports the hinge; its bicep/tricep isolation work does not. Drives the
 * intra-tier3 sequencing below: pickFromTier's tier3_isolation pass
 * (movement-variety selection) still picks WHICH isolation exercises make
 * the day via a plain shuffle — this table only reorders the ones already
 * chosen, so it never biases selection itself, only presentation order.
 */
const PATTERN_TO_RELATED_ISOLATION: Partial<Record<MovementPattern, MovementPattern[]>> = {
  hip_hinge: ['isolation_hamstring'],
  knee_dominant: ['isolation_quad', 'isolation_calf'],
  single_leg: ['isolation_quad', 'isolation_hamstring'],
  horizontal_push: ['isolation_tricep', 'isolation_shoulder'],
  vertical_push: ['isolation_shoulder', 'isolation_tricep'],
  horizontal_pull: ['isolation_bicep', 'isolation_trap'],
  vertical_pull: ['isolation_bicep', 'isolation_trap'],
}

/**
 * Plain-English name for a movement pattern. Covers every MovementPattern.
 * (It was written for the day's gap note, which was stamped at generation
 * until 9 Oct 2026 and is now derived when the day is shown — see
 * day-gap-note.ts.)
 */
export function patternLabel(pattern: MovementPattern): string {
  switch (pattern) {
    case 'vertical_push': return 'an overhead press'
    case 'vertical_pull': return 'a pull-up or pulldown movement'
    case 'horizontal_push': return 'a horizontal press'
    case 'horizontal_pull': return 'a row'
    case 'knee_dominant': return 'a squat'
    case 'single_leg': return 'a lunge or split squat'
    case 'hip_hinge': return 'a hip-hinge movement (deadlift/RDL pattern)'
    case 'carry': return 'a loaded carry'
    case 'isolation_bicep': return 'bicep work'
    case 'isolation_tricep': return 'tricep work'
    case 'isolation_shoulder': return 'shoulder isolation work'
    case 'isolation_trap': return 'trap work'
    case 'isolation_quad': return 'quad work'
    case 'isolation_hamstring': return 'hamstring work'
    case 'isolation_calf': return 'calf work'
    case 'isolation_hip': return 'hip abductor or adductor work'
    case 'cardio': return 'conditioning work'
    case 'core': return 'core work'
    case 'activation': return 'warm-up/activation work'
  }
}

/**
 * Share of the total session budget a "Conditioning & Core" track's cardio
 * block is allowed to reserve — a real minute cap, not a slot count. Picked
 * from the middle of the 25-30% range this was scoped at; see
 * selectExercisesForTrack's cardio-reservation block for why a minute share
 * replaced the old ceil(slots/2) formula.
 */
export const CARDIO_RESERVED_SHARE = 0.28

/**
 * What one cardio candidate would actually cost in the final rendered plan
 * — same fixedUnitPrescription + experience-scaling + estimateSlotsSeconds
 * chain real generation uses, not a separate guess. Using a different
 * estimate here than what ships is exactly the mismatch class of bug that
 * let a steady-state block get counted at ~30s instead of its real ~20min
 * before it shipped; this reuses the real numbers so the reservation
 * decision and the final prescription can't drift apart.
 */
function estimateCardioCandidateSeconds(
  candidate: ExerciseEntry,
  experience: ExperienceConfig,
  sessionDurationPreference: SessionDuration | undefined,
): number {
  const fixedUnits = fixedUnitPrescription(candidate, sessionDurationPreference)
  if (!fixedUnits) return 0
  // Mirrors the real per-week sets computation exactly, including its
  // steady-state exemption (generateMesocycle's per-week loop) — a
  // different floor here than what actually ships is exactly the
  // mismatch that let this reservation's own budget check pass while the
  // rendered day still came out 2-3x over.
  const sets = candidate.prescription_type === 'steady_state'
    ? 1
    : Math.max(2, Math.round(fixedUnits.sets * experience.sets_multiplier))
  return estimateSlotsSeconds([{ entry: candidate, sets, reps: fixedUnits.reps, restSeconds: fixedUnits.restSeconds }])
}

function selectExercisesForTrack(
  track: TrackDefinition,
  pool: ExerciseEntry[],
  countsIn: { tier1: number; tier2: number; tier3: number },
  weeklyUsed: Set<string>,
  styleConfig: StyleConfig,
  trace: ConstraintTrace,
  policy: GoalPolicy,
  feasibleRequiredPatterns?: MovementPattern[],
  weeklyAppearanceCount?: Map<string, number>,
  rawExperience: TrainingExperience = 'novice',
  sessionDurationPreference?: SessionDuration,
  flaggedJoints: Set<string> = new Set(),
  equipmentAccess?: EquipmentAccess,
  /** For scoreCandidate's style_fit — see stageStyleFilter's per-pattern floor. */
  trainingStyle?: TrainingStyle,
  /**
   * True where two OTHER days of this week are leg days. A `week_support:
   * 'legs'` slot exists so the week trains legs twice; where it already does,
   * the slot is not filled. False on every ordinary body-part split, which
   * trains legs once elsewhere.
   */
  weekTrainsLegsElsewhere: boolean = false,
  /** Later days of this week whose main lift is fixed to a squat or to a hinge (lowerMainToPrefer, below). */
  lowerMainsLater: { squat: number; hinge: number } = { squat: 0, hinge: 0 },
  /** An older beginner's foundation lifts (older-beginner.ts), tried first for the main lower-body slot. */
  foundationLifts?: Readonly<Partial<Record<'knee_dominant' | 'hip_hinge', readonly string[]>>>,
): { primer: ExerciseEntry | null; rehab: ExerciseEntry | null; main: ExerciseEntry[]; requiredNames: Set<string>; uncoveredPatterns: MovementPattern[]; selectionNotes: Map<string, string> } {
  const counts = applyIsolationSlotShift(countsIn, policy.isolationSlotShift)
  const allPatterns = new Set([...track.primary_patterns, ...track.secondary_patterns])
  const forbidden = new Set(track.forbidden_patterns)

  const trackPool = pool.filter(e =>
    allPatterns.has(e.movement_pattern) &&
    !forbidden.has(e.movement_pattern)
  )

  // Computed once, from the WHOLE pool rather than trackPool: "do they own a
  // better tool for this movement" is a question about their gym, not about
  // what this track happens to cover.
  const implementPeerPool = equipmentAccess && POOL_WIDE_IMPLEMENT_TIERS.has(equipmentAccess) ? pool : undefined
  // A BAND OR IMPROVISED MOVE IS NOT A CANDIDATE WHILE ITS LOADABLE EQUIVALENT IS IN THE POOL (26 Nov 2026, CSCS, mine).
  // The ranker only ever DOCKED it eight points, and the filters in front of the ranker remove whatever was used
  // earlier in the week, so once the dumbbell versions were taken the band was the only candidate left and won with
  // nothing to beat. Measured on 201 home and minimalist plans: 71 held one in week 1, and the days read "Lateral
  // Raises, Front Raises, Backpack Front Raise" and "Dumbbell Tricep Kickback, Chair Dips": the same movement twice,
  // the second time on kit that cannot be loaded a notch at a time. A coach repeats the dumbbell move on another day
  // (twice a week is the frequency the muscle wants) or writes nothing. So it is filtered out, the slot's own
  // "reuse is fine" fallback does the rest, and only a REQUIRED slot with nothing else may still take it.
  // ...unless it is a different movement and every loadable equivalent is already on this session (worseKitOnSession).
  const worseKit = (e: ExerciseEntry): boolean => !!implementPeerPool && worseKitOnSession(e, implementPeerPool, selected.map(s => s.name))

  // Every primer's own movement_pattern is 'activation' (see exercise-db.ts's
  // MovementPattern comment), so matching against it was a no-op — every
  // primer was equally eligible for every track. primer_pattern_affinity is
  // the real, track-aware signal; movement_pattern stays untouched so
  // quality-score.ts's weekly pattern-coverage checks don't start counting a
  // 2x8 primer set as real pattern volume.
  //
  // The affinity filter is a PREFERENCE, not a gate — measured after landing
  // (commit 3c2b191), it left 37% of combos with at least one session missing
  // a primer outright (a mismatched primer beats no primer; the user still
  // warms up). `pool` has already applied equipment/injury/experience, so
  // falling back to it unfiltered keeps every hard constraint and only drops
  // the soft track-fit preference. Selection within either pool is identical
  // (uniform shuffle(), not ranked by "closeness" — there's no distance
  // metric between patterns in the data model to rank by, and this is the
  // same random-from-pool behavior every primer had before affinity existed,
  // which is exactly the right fallback for the one case where affinity
  // can't be honored).
  const affinityPrimerPool = getAffinityPrimerPool(pool, track.primer_patterns)
  // NEVER AN INJURY DRILL, NEVER THE OTHER HALF OF THE BODY (4 Dec 2026, his Upper Pull & Core day opened with Ankle
  // Alphabet): the fallback was every primer in the pool, wrist and ankle drills included. It is now general prep only,
  // a whole-body pulse raiser (warmupSuitsDay), and with none of those the day has no warm-up drill rather than a wrong
  // one; an injured joint's own drill still comes by the rehab slot below.
  const generalPrimerPool = pool.filter(e => e.mechanics_tier === 'primer' && warmupSuitsDay(e, track.primer_patterns))
  const primerPool = affinityPrimerPool.length > 0 ? affinityPrimerPool : generalPrimerPool
  const primer = primerPool.length > 0
    ? shuffle(primerPool.filter(p => !weeklyUsed.has(p.name)))[0] ?? shuffle(primerPool)[0]
    : null

  // Rehab is picked BEFORE the main selection below, for the same reason the
  // primer is: `usedGroups` has to know about it, or a knee-injured trainee
  // draws Sliding Leg Curl as their guaranteed rehab and again as an
  // accessory. Deliberately NOT filtered by primer_pattern_affinity — that
  // is track fit, and the shoulder primers are tagged for push/pull
  // patterns, so an affinity-respecting pick would find nothing on leg day.
  // A shoulder needs its band pull-aparts on leg day too; rehab is not track
  // work.
  //
  // Nothing to add when the day's own primer is ALREADY rehab for the injured
  // joint. Seven of the nine shoulder-indicated movements are primers, so an
  // ordinary primer pick lands on one often — and adding a second alongside
  // it produced exactly what you would expect: a session opening "Scapular
  // Push-Ups, Scapular Push-Ups", and, where the names differed, two warm-ups
  // doing the same job. The guarantee is that every session carries rehab,
  // not that every session carries a rehab SLOT.
  //
  // KNEE REHAB ON LEG DAYS ONLY — Ashley's ruling, 2 Nov 2026 ("B", from three options, over every day for a lasting
  // injury and over every day always). Her 20 Oct "work for that day instead" said no knee-rehab move on a non-leg day,
  // and this slot was putting Seated Short-Arc Quad Set on Upper Pull & Core. Only the knee: a shoulder keeps its band
  // work on leg day, as above. docs/plans/knee-rehab-leg-days.md.
  const rehabJoints = trackTrainsLegs(track) ? flaggedJoints : new Set([...flaggedJoints].filter(j => j !== 'knee'))
  const primerIsRehab = primer != null && isIndicatedFor(primer, rehabJoints)
  const rehab = primerIsRehab ? null : pickRehabMovement(pool, rehabJoints, weeklyUsed)

  // Keyed by movement family, not substitution_group, so the same movement
  // cannot appear twice under two different classifications. Seeded with the
  // primer's family (if any) up front — Kettlebell Swings (primer,
  // 'activation' pattern) and Kettlebell Swing (Heavy) (main, 'hip_hinge'
  // pattern) share a family via MOVEMENT_FAMILIES despite having different
  // movement_pattern values, but the primer is picked before this set even
  // existed, so nothing stopped both from landing in the same session.
  const usedGroups = new Set<string>()
  if (primer) usedGroups.add(getMovementFamily(primer))
  if (rehab) usedGroups.add(getMovementFamily(rehab))
  const selected: ExerciseEntry[] = []
  // Names that filled a REQUIRED slot — stageTimeCap must never silently
  // drop one of these under duration pressure (that's exactly the "never
  // silently drop the slot" guarantee Fix 1 exists to provide); it may
  // still trim their SETS, just not remove them outright.
  const requiredNames = new Set<string>()
  // Required slots that hit fillSlot's final "(none)" case — equipment/
  // injury genuinely leaves nothing eligible, even with a nearest-pattern
  // substitute. Previously only reached trace.structure_adjusted (an
  // internal diagnostic array, never shown to the trainee); collected here
  // so the caller can turn it into a plain-language note on the day itself.
  const uncoveredPatterns: MovementPattern[] = []
  // VISION.md Step 2 ("say why, where a choice is non-obvious") — keyed by
  // exercise name because every name is unique within a single day's
  // `selected` list (usedGroups/duplicate-name checks already guarantee
  // that), so this survives the rest of the day-build pipeline as a plain
  // name -> note lookup without needing to carry a reference through every
  // downstream transform.
  const selectionNotes = new Map<string, string>()

  // Pattern-guaranteed slots — filled FIRST, in order, before the legacy
  // pickFromTier/refill pass below tops up to the duration-based count. See
  // TrackSlot's doc comment for why this replaced pure filter-then-shuffle.
  const slotForbidden = new Set(track.forbidden_patterns)

  // THE DAY'S EXERCISE COUNT, and the one place it is worked out. A
  // week-support leg slot is filled LAST (so it can be written last and can
  // never be the day's main lift) but it is counted from the start, or the
  // day would be filled to its count and then given one more.
  const exerciseTarget = counts.tier1 + counts.tier2 + counts.tier3
  const legSupportSlot = weekTrainsLegsElsewhere ? undefined : track.slots.find(s => s.week_support === 'legs')
  const legSupportPending = !!legSupportSlot && pool.some(e =>
    legSupportSlot.patterns.includes(e.movement_pattern) && e.mechanics_tier !== 'primer' && e.mechanics_tier !== 'tier1_compound')
  const fillTarget = exerciseTarget - (legSupportPending ? 1 : 0)

  function findForSlot(patterns: MovementPattern[], tier: TrackSlot['tier'] | null, respectWeeklyUsed: boolean, groups?: string[], allowWorseKit = false): ExerciseEntry | null {
    const candidates = orderCandidates(
      pool.filter(e =>
        (allowWorseKit || !worseKit(e)) &&
        // A slot filled by GROUP is admitted whatever its pattern — that is
        // the point of it (see TrackSlot.groups). A slot filled by pattern
        // still answers to the track's forbidden list.
        (groups
          ? groups.includes(e.substitution_group) && e.mechanics_tier !== 'primer'
          : patterns.includes(e.movement_pattern) && !slotForbidden.has(e.movement_pattern)) &&
        (tier === null || e.mechanics_tier === tier) &&
        !isSecondFloorPull(e) &&
        !selected.some(s => s.name === e.name) &&
        !usedGroups.has(getMovementFamily(e)) &&
        (!respectWeeklyUsed || !weeklyUsed.has(e.name))
      ),
      policy,
      rawExperience,
      { trackPatterns: [...track.primary_patterns, ...track.secondary_patterns], selectedSoFar: selected, weeklyAppearanceCount, flaggedJoints, equipmentAccess, trainingStyle, implementPeerPool },
    )
    const winner = candidates[0]
    if (winner) {
      const note = explainWinner(winner, candidates[1], policy)
      if (note) selectionNotes.set(winner.e.name, note)
    }
    return winner?.e ?? null
  }
  // THIN-DAY BORROWING (9 Oct 2026, decided as a CSCS coach). A day whose own
  // patterns cannot fill a slot, or cannot reach its exercise count, takes
  // work from the track's `borrow` list — in that fixed order, each source
  // once — BEFORE its spare time is handed to optional mobility. Measured
  // before this: every shoulder-flagged plan with any kit had a one-press
  // chest day (576 of 576) and 532 of those carried a day of nine working
  // sets or fewer padded with ten minutes or more of mobility.
  //
  // Borrowed work is support, so: never a tier-1 (it must not become the
  // day's main lift), never past the weekly appearance cap (unlike the
  // day's own refill, which relaxes the cap rather than leave a slot empty —
  // a borrowed movement the week already holds twice is simply not borrowed),
  // and one movement per family like everything else on the day.
  const borrowedNames = new Set<string>()
  const borrowUsed = new Set<number>()
  function borrowOne(why: string): boolean {
    const sources = track.borrow ?? []
    for (let i = 0; i < sources.length; i++) {
      if (borrowUsed.has(i)) continue
      borrowUsed.add(i)
      const source = sources[i]
      const candidates = orderCandidates(
        pool.filter(e =>
          ((source.groups?.includes(e.substitution_group) ?? false) || (source.patterns?.includes(e.movement_pattern) ?? false)) &&
          e.mechanics_tier !== 'primer' && e.mechanics_tier !== 'cardio' && e.mechanics_tier !== 'tier1_compound' &&
          !selected.some(sel => sel.name === e.name) &&
          !usedGroups.has(getMovementFamily(e)) &&
          (weeklyAppearanceCount?.get(e.name) ?? 0) < WEEKLY_APPEARANCE_CAP &&
          // NEVER A WORSE-KIT COPY (5 Dec 2026, CSCS mine; the lead's "fix it in the selector"): a minimalist week that had
          // borrowed Dumbbell Shrugs twice borrowed a Backpack Shrug for the third day. Support work borrowed to fill a
          // thin day is not worth a worse implement of a lift the kit loads properly; the next source is tried instead.
          !worseKitOnSession(e, pool, selected.map(sel => sel.name))
        ),
        policy,
        rawExperience,
        { trackPatterns: [...track.primary_patterns, ...track.secondary_patterns], selectedSoFar: selected, weeklyAppearanceCount, flaggedJoints, equipmentAccess, trainingStyle, implementPeerPool },
      )
      const winner = candidates[0]
      if (!winner) continue
      selected.push(winner.e)
      usedGroups.add(getMovementFamily(winner.e))
      borrowedNames.add(winner.e.name)
      trace.structure_adjusted.push({
        exercise: winner.e.name, stage: 'structure',
        reason: `"${track.label}" ${why} — borrowed "${winner.e.name}" (${winner.e.movement_pattern}) before any time goes to optional mobility`,
      })
      return true
    }
    return false
  }

  /**
   * A WEEK'S LOWER-BODY MAIN LIFTS ALTERNATE (18 Nov 2026, CSCS; docs/plans/coach-read-of-plans.md).
   *
   * A full-body day's main lift may be a squat or a hinge, and each day picked on its own. Measured on 80 plans: 7
   * had two full-body days both built on a deadlift variant (Sumo Deadlift, then Deadlifts) and 4 of those had no
   * squat main lift anywhere in the week (a two-day beginner deadlifting both days). Where a day may be built on
   * either, it takes the pattern the rest of the week holds less of: the days already built (weeklyAppearanceCount)
   * and the later days whose main lift is fixed (a Squat & Carry day is a squat, a Pull & Hinge day a hinge).
   * Level, or nothing to compare: no preference, the ranking decides as before. A preference the pool cannot meet
   * (a flagged knee, no bar) falls back to the slot's own patterns.
   */
  function lowerMainToPrefer(slot: TrackSlot): MovementPattern | null {
    if (slot.tier !== 'tier1_compound' || !slot.patterns.includes('knee_dominant') || !slot.patterns.includes('hip_hinge')) return null
    let squat = lowerMainsLater.squat, hinge = lowerMainsLater.hinge
    // WHAT A MAIN LIFT IS IN THIS POOL (21 Nov 2026, the all-ages audit): with no tier-1 squat or hinge to be had (a
    // bodyweight or limited kit), a day's main lower lift is a tier-2 one, and counting tier 1 alone saw none, so every
    // day took the ranking's pick: 111 of 3,072 bodyweight and dumbbell weeks held no squat at all, a hinge (glute
    // bridge, single-leg RDL, good morning) built in on every full-body day.
    const mainTier = pool.some(e => e.mechanics_tier === 'tier1_compound' && (e.movement_pattern === 'knee_dominant' || e.movement_pattern === 'hip_hinge'))
      ? 'tier1_compound' : 'tier2_compound'
    for (const [name, n] of weeklyAppearanceCount ?? []) {
      const e = getExerciseEntry(name)
      if (e?.mechanics_tier !== mainTier) continue
      if (e.movement_pattern === 'knee_dominant') squat += n
      else if (e.movement_pattern === 'hip_hinge') hinge += n
    }
    return squat === hinge ? null : squat < hinge ? 'knee_dominant' : 'hip_hinge'
  }

  /** The first foundation lift (older-beginner.ts) the pool allows for a main lower-body slot; null for everyone else. */
  function foundationFor(slot: TrackSlot, preferred: MovementPattern | null): ExerciseEntry | null {
    if (!foundationLifts || slot.tier !== 'tier1_compound') return null
    const lower = slot.patterns.filter((p): p is 'knee_dominant' | 'hip_hinge' => p === 'knee_dominant' || p === 'hip_hinge')
    if (lower.length === 0) return null
    const order = preferred && (lower as MovementPattern[]).includes(preferred) ? [preferred as 'knee_dominant' | 'hip_hinge', ...lower.filter(p => p !== preferred)] : lower
    // The same foundation on two days is the point, not a repeat to avoid: a beginner learns a lift by practising it
    // (a goblet squat Wednesday and Friday beats a bodyweight box squat on Friday). So the week's earlier days are not
    // a reason to skip one.
    for (const pattern of order) for (const name of foundationLifts[pattern] ?? []) {
      const e = pool.find(x => x.name === name)
      if (e && !selected.some(x => x.name === name) && !usedGroups.has(getMovementFamily(e)) && !wouldBeSecondMainLift(e)) return e
    }
    return null
  }

  // ONE HEAVY FLOOR PULL A WEEK (his "yes fix all four", 21 Nov 2026; CSCS, mine). Conventional, sumo and trap-bar
  // deadlifts are one family, and nothing stopped two of them leading days 48 hours apart: a 40-year-old's week was
  // squat, sumo deadlift, deadlift. A heavy pull from the floor is the hardest thing in a week on the lower back; a
  // coach gives one, and makes the second hip day a Romanian deadlift or a hip thrust (or a squat, where the week's
  // balance asks for one). Read from the week's days already built (weeklyAppearanceCount).
  // ...AND THE PULL BELONGS ON THE HINGE DAY (22 Nov 2026, the persona audit's C3): a full-body day built before a fixed
  // hinge day took the deadlift, and the hinge day then added a sumo deadlift through the tier pick, which had no such
  // guard (47 of 6,000 plans). With a hinge-led day still to come, this day leaves the floor pull to it.
  const floorPullTaken = lowerMainsLater.hinge > 0 || [...(weeklyAppearanceCount?.keys() ?? [])].some(n => {
    const e = getExerciseEntry(n)
    return !!e && e.mechanics_tier === 'tier1_compound' && getMovementFamily(e) === 'deadlift'
  })
  /** A second heavy floor pull this week: refused by every route a tier-1 lift reaches the day (slot, tier pick, refill). */
  const isSecondFloorPull = (e: ExerciseEntry) => floorPullTaken && e.mechanics_tier === 'tier1_compound' && getMovementFamily(e) === 'deadlift'

  function fillSlot(slot: TrackSlot): void {
    // Preferred tier wins over "fresh this week" — reusing the same main
    // lift on a second day (normal in full-body/PPL splits) is a better
    // outcome than downgrading a squat slot to a lunge just to avoid
    // repetition, so tier preference is resolved FIRST, freshness second:
    // preferred tier + fresh -> preferred tier + reused ok -> any tier +
    // fresh -> any tier + reused ok -> nearest-pattern substitute (required
    // slots only, logged) -> give up (required slots only, logged).
    const preferredLowerMain = lowerMainToPrefer(slot)
    const pick =
      foundationFor(slot, preferredLowerMain) ??
      (preferredLowerMain ? findForSlot([preferredLowerMain], slot.tier, true) ?? findForSlot([preferredLowerMain], slot.tier, false) : null) ??
      // The week's floor pull is taken and this day wants a hinge: a Romanian deadlift or hip thrust, not a third squat.
      (preferredLowerMain === 'hip_hinge' && floorPullTaken ? findForSlot(['hip_hinge'], null, true) ?? findForSlot(['hip_hinge'], null, false) : null) ??
      findForSlot(slot.patterns, slot.tier, true, slot.groups) ??
      findForSlot(slot.patterns, slot.tier, false, slot.groups) ??
      // The preference holds when the slot drops a tier too (a bodyweight week's main lift is a tier-2 squat or hinge).
      (preferredLowerMain ? findForSlot([preferredLowerMain], null, true) ?? findForSlot([preferredLowerMain], null, false) : null) ??
      findForSlot(slot.patterns, null, true, slot.groups) ??
      findForSlot(slot.patterns, null, false, slot.groups) ??
      (slot.required ? findForSlot(slot.patterns, null, false, slot.groups, true) : null)
    if (pick && !wouldBeSecondMainLift(pick)) {
      selected.push(pick)
      usedGroups.add(getMovementFamily(pick))
      if (slot.required) requiredNames.add(pick.name)
      return
    }
    if (slot.required) {
      const nearest = slot.patterns.flatMap(p => NEAREST_PATTERN_FALLBACK[p] ?? [])
      const substitute = nearest.length > 0 ? (findForSlot(nearest, null, true) ?? findForSlot(nearest, null, false)) : null
      if (substitute && !wouldBeSecondMainLift(substitute)) {
        selected.push(substitute)
        usedGroups.add(getMovementFamily(substitute))
        requiredNames.add(substitute.name)
        trace.structure_adjusted.push({
          exercise: substitute.name, stage: 'structure',
          reason: `"${track.label}" required slot for [${slot.patterns.join('/')}] had no eligible exercise — substituted nearest pattern "${substitute.movement_pattern}"`,
        })
        return
      }
      trace.structure_adjusted.push({
        exercise: '(none)', stage: 'structure',
        reason: `"${track.label}" required slot for [${slot.patterns.join('/')}] could not be filled even with a nearest-pattern substitute — equipment/injury genuinely leaves nothing eligible`,
      })
      uncoveredPatterns.push(...slot.patterns)
    }
    // The slot is empty. Where that is because the POOL holds nothing for it —
    // a flag or the kit took every movement the slot asks for — the slot is
    // handed to the track's borrow list rather than left as a hole in the day.
    //
    // NOT where the pool has the movement and the day already holds its
    // family (a second curl on a back day: every curl is one family). That
    // slot was always empty and the general fill has always covered it; a
    // first version borrowed there too and put shrugs on every uninjured back
    // day, in place of a second lat movement — measured as back sets up 5%
    // across 648 uninjured weeks. Borrowing is for a day the pool has left
    // short, not a new slot on a day that was already full.
    const poolHasNothingForSlot = !pool.some(e =>
      e.mechanics_tier !== 'primer' &&
      (slot.groups
        ? slot.groups.includes(e.substitution_group)
        : slot.patterns.includes(e.movement_pattern) && !slotForbidden.has(e.movement_pattern)))
    if (poolHasNothingForSlot) borrowOne(`slot for [${(slot.groups ?? slot.patterns).join('/')}] has nothing in the pool`)
  }
  // Three passes over the track's slots, in the order a short day needs them:
  //  1. the day's own slots;
  //  2. the `when_room` additions, while the day is under its count — and one
  //     of them regardless, where it is the only thing that can make the
  //     day's name true (a shoulder flag removes every press and every raise
  //     and leaves rear-delt work: that slot is then the day's shoulder work,
  //     not an extra);
  //  3. the week-support leg slot, after everything else on the day has been
  //     chosen — further down, once the general fill has run.
  const holdsDefiningWork = () => dayHoldsDefiningWork(track.label, selected)
  const slotCouldDefine = (slot: TrackSlot) =>
    slot.patterns.some(p => track.defining_patterns.includes(p)) ||
    (slot.groups ?? []).some(g => (track.defining_groups ?? []).includes(g))
  for (const slot of track.slots) {
    if (slot.when_room || slot.week_support) continue
    fillSlot(slot)
  }
  for (const slot of track.slots) {
    if (!slot.when_room || slot.week_support) continue
    const hasRoom = selected.length < fillTarget
    if (!hasRoom && !(slotCouldDefine(slot) && !holdsDefiningWork())) continue
    const pick =
      findForSlot(slot.patterns, slot.tier, true, slot.groups) ??
      findForSlot(slot.patterns, slot.tier, false, slot.groups) ??
      findForSlot(slot.patterns, null, true, slot.groups) ??
      findForSlot(slot.patterns, null, false, slot.groups)
    if (pick && !wouldBeSecondMainLift(pick)) {
      selected.push(pick)
      usedGroups.add(getMovementFamily(pick))
    }
  }

  // A function DECLARATION, not a const arrow: fillSlot runs before the point
  // where a const would be initialised, and the temporal dead zone turns that
  // into a crash rather than a missed guard. Hoisting is the whole reason.
  function wouldBeSecondMainLift(e: ExerciseEntry): boolean {
    return isSecondMainLift(selected, e)
  }

  /** True when the general fill has already put as many of this pattern on the day as the track allows. See TrackDefinition.fill_caps. */
  function overFillCap(e: ExerciseEntry): boolean {
    const cap = track.fill_caps?.[e.movement_pattern]
    return cap !== undefined && selected.filter(sel => sel.movement_pattern === e.movement_pattern).length >= cap
  }

  function pickFromTier(tier: string, count: number, patterns: MovementPattern[]) {
    const candidates = orderCandidates(
      trackPool.filter(e =>
        e.mechanics_tier === tier &&
        !worseKit(e) &&
        !wouldBeSecondMainLift(e) &&
        !isSecondFloorPull(e) &&
        patterns.includes(e.movement_pattern) &&
        !weeklyUsed.has(e.name) &&
        !selected.some(s => s.name === e.name) &&
        !usedGroups.has(getMovementFamily(e))
      ),
      policy,
      rawExperience,
      { trackPatterns: [...track.primary_patterns, ...track.secondary_patterns], selectedSoFar: selected, weeklyAppearanceCount, flaggedJoints, equipmentAccess, trainingStyle, implementPeerPool },
    )
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i]
      if (selected.length >= fillTarget) break
      if (count <= 0) break
      // Re-check the family here, not only in the filter above. `candidates`
      // is evaluated once, so a family claimed earlier in THIS loop would
      // otherwise slip through — which is how Chest Dips and Tricep Dips
      // (both family 'dip') ended up in the same session.
      if (usedGroups.has(getMovementFamily(c.e))) continue
      if (overFillCap(c.e)) continue
      // And the main-lift re-check, for exactly the reason above: `candidates`
      // is evaluated once, so the day's FIRST tier-1 — claimed by this very
      // loop a moment ago — is invisible to the filter that built the list.
      if (wouldBeSecondMainLift(c.e)) continue
      selected.push(c.e)
      usedGroups.add(getMovementFamily(c.e))
      // Runner-up is the next entry in this same ranked list — the real
      // alternative this pick beat, not some other candidate elsewhere.
      const note = explainWinner(c, candidates[i + 1], policy)
      if (note) selectionNotes.set(c.e.name, note)
      count--
    }
    return count
  }

  // Cardio-tier exercises have mechanics_tier 'cardio', which never matches
  // tier1_compound/tier2_compound/tier3_isolation below — so on a track
  // whose whole point IS conditioning (primary_patterns includes 'cardio'),
  // cardio exercises could ONLY ever reach selection through the refill()
  // fallback further down, which only fires when the tier picks undershoot
  // the target. Core-pattern tier2/tier3 exercises (Plank, Hanging Leg
  // Raises, Ab Wheel...) are plentiful enough to satisfy that target on
  // their own, so refill() rarely triggered — a "Conditioning & Core" day
  // ended up almost entirely core with one or two token cardio entries, a
  // direct, repeated LLM coach review finding. Reserving real cardio work
  // FIRST, before core competes for the same budget, fixes that at the
  // source.
  //
  // Reserved as MINUTES, not a slot count. A slot-count formula
  // (previously ceil(total/2)) has no idea what a slot actually costs in
  // time — it can only ever be "enough cardio," never "not too much,"
  // because it doesn't know the session's time budget exists. Measured
  // live: at 90+ min preference, EVERY combat/conditioning combo tested
  // filled every eligible cardio-tier exercise (up to 8) and needed
  // computeDurationTopUp + trimWeekRestForBudget to force the day back
  // under budget afterward — one of them by piling extra sets onto
  // cardio specifically (now excluded, see computeDurationTopUp's
  // eligible filter), the other by shaving interval rest toward a 30s
  // floor regardless of category (now exempted, see
  // trimWeekRestForBudget's order filter) — silently breaking the work:
  // rest ratio stepIntervalSeconds is supposed to hold, on whichever
  // exercise happened to get reached first. Reserving a minute share up
  // front means cardio's own volume is decided once, honestly, instead
  // of being decided by slot count and then quietly corrected downstream
  // by two mechanisms that don't know why the day got big in the first
  // place.
  if (track.primary_patterns.includes('cardio')) {
    const totalBudgetSeconds = getDurationBudgetSeconds(sessionDurationPreference ?? '45-60')
    const reservedCardioSeconds = totalBudgetSeconds * CARDIO_RESERVED_SHARE
    const experienceConfig = getExperienceConfig(rawExperience)
    // track.slots' own required cardio slot (fillSlot, run earlier in this
    // function — see the pattern-guaranteed-slots pass above) may already
    // have picked one cardio exercise, unconditionally, with no idea this
    // budget exists. Seeding the running total with whatever it already
    // spent is what makes the two mechanisms cooperate instead of
    // stacking blind: caught live reconciling a reported number against
    // its own math — the reservation loop's own budget math was correct
    // in isolation, but starting it fresh at 0 every time meant a day
    // where the slot pass had already spent, say, a 9-minute Rowing
    // Machine pick got a FULL extra 21 minutes on top from this loop,
    // landing the real total at 56% of budget instead of the ~28% either
    // mechanism thought it was granting on its own.
    const preSelectedCardio = selected.filter(e => e.mechanics_tier === 'cardio')
    let cardioSecondsUsed = preSelectedCardio.reduce((sum, e) => sum + estimateCardioCandidateSeconds(e, experienceConfig, sessionDurationPreference), 0)
    let cardioAdded = preSelectedCardio.length
    const cardioCandidates = orderCandidates(
      trackPool.filter(e =>
        e.mechanics_tier === 'cardio' &&
        !weeklyUsed.has(e.name) &&
        !selected.some(s => s.name === e.name) &&
        !usedGroups.has(getMovementFamily(e))
      ),
      policy,
      rawExperience,
      { trackPatterns: [...track.primary_patterns, ...track.secondary_patterns], selectedSoFar: selected, weeklyAppearanceCount, flaggedJoints, equipmentAccess, trainingStyle, implementPeerPool },
    )
    for (let i = 0; i < cardioCandidates.length; i++) {
      const c = cardioCandidates[i]
      if (usedGroups.has(getMovementFamily(c.e))) continue
      const cost = estimateCardioCandidateSeconds(c.e, experienceConfig, sessionDurationPreference)
      // The floor: the FIRST candidate this loop itself adds is always
      // taken, even over budget — but only when nothing (including the
      // slot pass above) has provided a cardio exercise yet. A session
      // too short to "afford" one by the numbers still gets one; a
      // session that already has one from the slot pass doesn't get a
      // second free pass just for being first through THIS loop.
      if (cardioAdded > 0 && cardioSecondsUsed + cost > reservedCardioSeconds) continue
      selected.push(c.e)
      usedGroups.add(getMovementFamily(c.e))
      cardioSecondsUsed += cost
      cardioAdded++
      const note = explainWinner(c, cardioCandidates[i + 1], policy)
      if (note) selectionNotes.set(c.e.name, note)
      if (cardioSecondsUsed >= reservedCardioSeconds) break
    }
  }

  pickFromTier('tier1_compound', counts.tier1, track.primary_patterns)
  pickFromTier('tier2_compound', counts.tier2, [...track.primary_patterns, ...track.secondary_patterns])
  pickFromTier('tier3_isolation', counts.tier3, track.secondary_patterns)

  // FALLBACK: when the pool is small (bodyweight, heavy injury filtering), the
  // week's earlier sessions can consume everything available and leave nothing
  // for later days. Repeating a movement across the week is normal training
  // practice — an empty session is not. So if we came up short, refill while
  // allowing exercises already used earlier in the week.
  if (selected.length < fillTarget) {
    const target = fillTarget

    const refill = (respectFamilies: boolean, respectWeeklyCap: boolean) => {
      // Prefer bigger movements first (scoreCandidate's tier-preference
      // component is unconditional) so a refilled session still opens with
      // a compound rather than leading on isolation work — scored alongside
      // quality/goal-fit/session-balance/variety instead of a separate
      // tier-only sort, now that this fallback pools all three tiers
      // together.
      //
      // Cardio-tier is excluded here too, not just primer — on a
      // "Conditioning & Core" track trackPool is cardio-and-core only, so
      // once core-isolation candidates ran thin this was the back door
      // that let refill silently re-stuff MORE cardio back in after the
      // reservation above had already made its own, deliberate,
      // budget-respecting decision to stop. Caught live reconciling a
      // reported number against its own math: the reservation loop by
      // itself admitted 3 exercises (22min, correctly under its 28min
      // share); this fallback alone added 4 more, un-budgeted, to chase
      // the slot-count target — the exact "count, not minutes" anti-
      // pattern this whole change exists to remove. A day that comes up
      // short on core candidates now ends up with fewer total exercises,
      // bounded by the time budget, rather than refill forcing the slot
      // count back up with more cardio.
      const candidates = orderCandidates(
        trackPool.filter(e =>
          e.mechanics_tier !== 'primer' &&
          e.mechanics_tier !== 'cardio' &&
          !worseKit(e) &&
          !wouldBeSecondMainLift(e) &&
          !isSecondFloorPull(e) &&
          !selected.some(s => s.name === e.name) &&
          (!respectFamilies || !usedGroups.has(getMovementFamily(e))) &&
          (!respectWeeklyCap || !weeklyAppearanceCount || (weeklyAppearanceCount.get(e.name) ?? 0) < WEEKLY_APPEARANCE_CAP)
        ),
        policy,
        rawExperience,
        { trackPatterns: [...track.primary_patterns, ...track.secondary_patterns], selectedSoFar: selected, weeklyAppearanceCount, flaggedJoints, equipmentAccess, trainingStyle, implementPeerPool },
      )

      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i]
        if (selected.length >= target) break
        // `candidates` is filtered once, so a family claimed earlier in THIS
        // loop is invisible to the filter — pickFromTier re-checks for exactly
        // that reason, and this loop never did. Measured 9 Oct 2026 on 288
        // seeded bodybuilding plans: 94 held a day with two or three
        // exercises of one family.
        //
        // NOT made as strict as the filter, and that is measured too. Making
        // it one-per-family outright cost uninjured full-gym plans a tenth of
        // their chest sets (7,535 to 6,794 across the muscle-balance sweep,
        // back:chest 1.62 to 1.82): a long chest day had been getting Barbell
        // Bench Press beside Incline Dumbbell Press this way, which is two
        // angles and what a coach writes. So the line is the one the scorer
        // already draws (duplicate_movement_family): a second movement of a
        // family is refused only when it is the SAME movement — same plane,
        // an implement in common. Three air squats, or a Plank beside a Dead
        // Bug, no longer get through; a second angle still does.
        if (respectFamilies && usedGroups.has(getMovementFamily(c.e)) && selected.some(sel => isGenuineDuplicate(sel, c.e))) continue
        if (overFillCap(c.e)) continue
        if (wouldBeSecondMainLift(c.e)) continue
        selected.push(c.e)
        usedGroups.add(getMovementFamily(c.e))
        const note = explainWinner(c, candidates[i + 1], policy)
        if (note) selectionNotes.set(c.e.name, note)
      }
    }

    // Keeps one movement per family. refill() already permits exercises used
    // earlier in the WEEK, which is the point of this fallback — repeating a
    // movement across days is normal training. Repeating it twice in the SAME
    // session is not, so families stay enforced even here. A slightly shorter
    // session beats one padded with Chest Dips next to Tricep Dips.
    // Weekly-appearance cap is tried first (see WEEKLY_APPEARANCE_CAP); only
    // relaxed if that alone can't fill the session — an occasional exercise
    // over-capped by one appearance beats an empty slot.
    refill(true, true)
    if (selected.length < target) refill(true, false)

    // Still short: the track's own pool is exhausted. Borrow before the
    // remaining time is handed to optional mobility (see borrowOne).
    while (selected.length < target && borrowOne('is under its exercise count with its own pool exhausted')) { /* one per pass */ }
  }

  // Ensure required patterns are present
  for (const reqPattern of track.required_patterns) {
    if (!selected.some(e => e.movement_pattern === reqPattern)) {
      const fill = trackPool.find(e =>
        e.movement_pattern === reqPattern &&
        !wouldBeSecondMainLift(e) &&
        !selected.some(s => s.name === e.name) &&
        !usedGroups.has(getMovementFamily(e))
      )
      if (fill) {
        selected.push(fill)
        usedGroups.add(getMovementFamily(fill))
      }
    }
  }

  // Ensure style-required patterns are present (use feasible patterns if provided)
  const requiredPatterns = feasibleRequiredPatterns || styleConfig.requiresPatterns || []
  if (requiredPatterns.length > 0) {
    for (const reqPattern of requiredPatterns) {
      // The rehab slot counts (22 Nov 2026, the persona audit's C21): a bad back's Dead Bug or Bird Dog IS the day's trunk
      // work, and a Plank added beside it to "fill" core was the same movement twice.
      if (!selected.some(e => e.movement_pattern === reqPattern) && rehab?.movement_pattern !== reqPattern) {
        // PASS 1: Strict search (respect all constraints)
        const fill = pool.find(e =>
          e.movement_pattern === reqPattern &&
          !wouldBeSecondMainLift(e) &&
          !selected.some(s => s.name === e.name) &&
          !forbidden.has(e.movement_pattern) &&
          !usedGroups.has(getMovementFamily(e))
        )
        
        if (fill) {
          selected.push(fill)
          usedGroups.add(getMovementFamily(fill))
        } else {
          // PASS 2: Relaxed search (allow reusing substitution groups)
          const relaxedFill = pool.find(e =>
            e.movement_pattern === reqPattern &&
            !wouldBeSecondMainLift(e) &&
            !selected.some(s => s.name === e.name || isGenuineDuplicate(s, e)) &&
            !forbidden.has(e.movement_pattern)
          )
          
          if (relaxedFill) {
            selected.push(relaxedFill)
            usedGroups.add(getMovementFamily(relaxedFill))
          } else {
            // FALLBACK: Warn but continue (required pattern unavailable)
            console.warn(
              `[Exercise Engine] Could not find exercise for required pattern "${reqPattern}" ` +
              `in track "${track.label}" — pattern will not be present this session`
            )
          }
        }
      }
    }
  }

  // A day is named after what it's supposed to contain — "Squat & Carry"
  // with no squat, or "Push & Press" with no overhead press, is exactly
  // what an LLM coach review caught ("Squat & Carry" days containing zero
  // squat/lunge/split-squat reps). track.required_patterns only covers a
  // SINGLE exact pattern; squat spans two (knee_dominant, single_leg), and
  // "Push & Press" had no requirement at all. Same push-a-fill-in fallback
  // as the required-pattern loop above, scoped to just these two labels.
  const ensurePatternPresent = (patterns: MovementPattern[]) => {
    if (patterns.some(p => selected.some(e => e.movement_pattern === p))) return
    // Never fills with a SECOND tier1_compound — that slot is reserved to
    // exactly one exercise per day (pickFromTier('tier1_compound', ...)
    // above already claimed it). Filling with another main lift here
    // silently doubled a day's main-compound count, which broke the
    // fat_loss-vs-hypertrophy main-compound-slot comparison the goal-
    // alignment scorer relies on.
    const fill = trackPool.find(e =>
      patterns.includes(e.movement_pattern) &&
      e.mechanics_tier !== 'tier1_compound' &&
      !selected.some(s => s.name === e.name) &&
      !usedGroups.has(getMovementFamily(e))
    )
    if (fill) {
      selected.push(fill)
      usedGroups.add(getMovementFamily(fill))
    }
  }
  if (track.label === 'Squat & Carry') ensurePatternPresent(['knee_dominant', 'single_leg'])
  if (track.label === 'Push & Press') ensurePatternPresent(['vertical_push'])

  // Sort: tier1 compounds first, then tier2, then tier3 — and WITHIN tier3,
  // target muscle (directly related to the day's own compound pattern(s))
  // before supporting isolation work, core/anti-extension always last. A
  // hinge day's hamstring curl finishing before its bicep curl, and its
  // core work finishing the session, is how a real coach orders a page —
  // pickFromTier's shuffle decides WHICH isolation exercises make the day;
  // this only decides the order they're written down in.
  //
  // Relevance alone isn't enough on a day whose primary_patterns span TWO
  // compounds (e.g. "Pull & Hinge" — hip_hinge AND horizontal_pull/
  // vertical_pull), since it would then rate hamstring isolation (hinge)
  // and bicep isolation (pull) as equally "target" and fall back to
  // whatever order the tier3 shuffle happened to produce — exactly the
  // Incline Curls-before-Leg-Curl case this rule exists to fix. A muscle-
  // size sub-rank breaks that tie in relevance's favor: legs first, then
  // shoulders, then arms, matching the classic big-to-small accessory
  // convention regardless of which compound patterns the day covers.
  // THE WEEK-SUPPORT LEG SLOT, filled now that the rest of the day is known.
  // "A light unilateral leg accessory — not a second leg day" was this slot's
  // comment for months while the day's main lift at full gym, under a
  // shoulder flag, was Trap Bar Deadlift. Two things make the comment true:
  //   - never a tier-1, and where the day has no tier-1 of its own, never a
  //     movement that would outrank everything already on it (the "Main lift"
  //     label and its rest floor go to the day's highest-ranked movement, ties
  //     to the earlier one — so the ceiling is the day's own best, inclusive);
  //   - written last (below, after the sort).
  let legSupport: ExerciseEntry | null = null
  if (legSupportSlot && legSupportPending) {
    const hasRealMainLift = selected.some(e => e.mechanics_tier === 'tier1_compound')
    const rankCeiling = hasRealMainLift
      ? Number.POSITIVE_INFINITY
      : Math.max(0, ...selected.map(e => anchorScore(e.mechanics_tier, e.name)))
    const findLegSupport = (tier: TrackSlot['tier'] | null, fresh: boolean): ExerciseEntry | null =>
      orderCandidates(
        pool.filter(e =>
          legSupportSlot.patterns.includes(e.movement_pattern) &&
          !worseKit(e) &&
          !slotForbidden.has(e.movement_pattern) &&
          e.mechanics_tier !== 'tier1_compound' && e.mechanics_tier !== 'primer' &&
          (tier === null || e.mechanics_tier === tier) &&
          anchorScore(e.mechanics_tier, e.name) <= rankCeiling &&
          !selected.some(sel => sel.name === e.name) &&
          !usedGroups.has(getMovementFamily(e)) &&
          (!fresh || !weeklyUsed.has(e.name))
        ),
        policy,
        rawExperience,
        { trackPatterns: legSupportSlot.patterns, selectedSoFar: selected, weeklyAppearanceCount, flaggedJoints, equipmentAccess, trainingStyle, implementPeerPool },
      )[0]?.e ?? null
    legSupport =
      findLegSupport(legSupportSlot.tier, true) ?? findLegSupport(legSupportSlot.tier, false) ??
      findLegSupport(null, true) ?? findLegSupport(null, false)
    if (legSupport) {
      usedGroups.add(getMovementFamily(legSupport))
      requiredNames.add(legSupport.name)
    }
  }

  const tierOrder = { tier1_compound: 0, tier2_compound: 1, tier3_isolation: 2, cardio: 3, primer: 4 }
  const MUSCLE_SIZE_RANK: Partial<Record<MovementPattern, number>> = {
    isolation_hamstring: 0, isolation_quad: 0,
    isolation_calf: 1,
    isolation_shoulder: 2, isolation_trap: 2,
    isolation_bicep: 3, isolation_tricep: 3,
  }
  const relatedIsolation = new Set<MovementPattern>()
  for (const p of track.primary_patterns) {
    for (const r of PATTERN_TO_RELATED_ISOLATION[p] ?? []) relatedIsolation.add(r)
  }
  const isolationPriority = (e: ExerciseEntry): number => {
    if (e.movement_pattern === 'core') return 100
    if (e.mechanics_tier !== 'tier3_isolation') return -1
    const sizeRank = MUSCLE_SIZE_RANK[e.movement_pattern] ?? 2
    return (relatedIsolation.has(e.movement_pattern) ? 0 : 10) + sizeRank
  }
  // Borrowed trunk work closes the day whatever tier the catalogue files it
  // under — a borrowed Hanging Leg Raise is tier-2 and would otherwise be
  // written ahead of the day's own triceps work. Borrowed work never leads.
  const sortTier = (e: ExerciseEntry): number =>
    borrowedNames.has(e.name) && e.movement_pattern === 'core'
      ? tierOrder.tier3_isolation
      : (tierOrder[e.mechanics_tier] ?? 3)
  selected.sort((a, b) => {
    const tierDiff = sortTier(a) - sortTier(b)
    if (tierDiff !== 0) return tierDiff
    const priorityDiff = isolationPriority(a) - isolationPriority(b)
    if (priorityDiff !== 0) return priorityDiff
    // Same tier, same priority: the day's own work before what it borrowed.
    return Number(borrowedNames.has(a.name)) - Number(borrowedNames.has(b.name))
  })
  // …and the leg accessory is written last. See the block above the sort.
  if (legSupport) selected.push(legSupport)
  // "In every session" and "the first thing dropped when the session runs
  // long" cannot both be true. requiredNames is already exactly the set
  // stageTimeCap's protectedNames parameter refuses to remove outright (it
  // may still trim sets), so the guarantee is the existing mechanism reused
  // rather than a second one invented beside it.
  if (rehab) requiredNames.add(rehab.name)

  // THE DAY'S OWN LIFTS DECIDE (the lead's review, 4 Dec 2026: one definition of "suits the day" for every route). The
  // primer was picked from the track's planned patterns before the lifts existed; once they do, a drill that suits
  // none of them is replaced by one that does, else a whole-body pulse raiser, never other work. A drill that is the
  // day's rehab for a flagged joint stays (it is the rehab slot). Only shuffles when a replacement is needed, so a day
  // that already fits draws nothing extra.
  const liftPatterns = dayLiftPatterns(selected.map(e => e.name))
  let dayPrimer = primer
  if (liftPatterns.length > 0 && !primerIsRehab && (!dayPrimer || !warmupSuitsDay(dayPrimer, liftPatterns))) {
    // Never two drills doing one job (the lead's re-review, SHOULD 7): with a rehab drill already on the day, a
    // replacement warm-up is never another drill for that joint (nor the rehab drill itself).
    const fits = pool.filter(e => e.mechanics_tier === 'primer' && warmupSuitsDay(e, liftPatterns) && !usedGroups.has(getMovementFamily(e))
      && !(rehab && (e.name === rehab.name || isIndicatedFor(e, rehabJoints))))
    const specific = fits.filter(e => !isPulseRaiser(e))
    const from = specific.length > 0 ? specific : fits
    if (from.length > 0) dayPrimer = shuffle(from.filter(e => !weeklyUsed.has(e.name)))[0] ?? shuffle(from)[0]
  }
  return { primer: dayPrimer, rehab, main: selected, requiredNames, uncoveredPatterns, selectionNotes }
}

// ---------------------------------------------------------------------------
// Assign sets/reps/rest using the style config
// ---------------------------------------------------------------------------

/**
 * Shifts a rep-range string by a signed rep delta ("6-8" at -2 -> "4-6"),
 * flooring the low bound at 1 and keeping the high bound at least one above
 * it. Non-range strings (single numbers, "AMRAP", time/distance text) pass
 * through untouched — a goal's rep bias only makes sense for an actual
 * low-high rep range, and applyRepFloor (the experience floor) runs AFTER
 * this shift, so the two never fight over which one wins the bottom bound.
 */
function shiftRepRange(reps: string, delta: number): string {
  if (delta === 0) return reps
  const range = reps.match(/^(\d+)\s*-\s*(\d+)$/)
  if (!range) return reps
  const low = Math.max(1, Number(range[1]) + delta)
  const high = Math.max(low + 1, Number(range[2]) + delta)
  return `${low}-${high}`
}

/**
 * Conventional coaching brackets a rep range is snapped to at BASE
 * assignment only — see snapToRepBracket's own doc comment for why the
 * weekly shiftReps drift is deliberately left untouched. Ordered low to
 * high so a nearest-low-bound search is a simple linear scan.
 */
const REP_BRACKETS = ['1-3', '3-5', '5-6', '6-8', '8-10', '10-12', '12-15', '15-20', '20-25']

/**
 * Snaps a computed rep range (style base + goal shift + experience floor)
 * to the nearest real coaching bracket by low-bound distance, so the BASE
 * assignment reads like a range a coach would actually prescribe ("8-10")
 * instead of arbitrary algebra ("7-11"). Deliberately called ONLY here, at
 * base assignment — never inside shiftReps (periodization.ts)'s per-week
 * call. Reps already hold flat across a block for rampLoad-only exercises
 * (repShift carries no `w-1` term for them — see the rampLoad/rampReps
 * split in the per-week loop below), so snapping the base alone already
 * gives those exercises a genuinely bracket-fixed block, with load as the
 * sole week-to-week lever, unchanged. For rampReps exercises (bodyweight /
 * unaffordable-load / reps-emphasis accessories), the existing +1 rep/week
 * drift is what keeps every consecutive week distinct for frozen_week — an
 * earlier attempt to ALSO snap the weekly-shifted value collapsed distinct
 * weeks onto the same bracket and reintroduced frozen_week failures
 * (measured: Progression 1.70->1.60, Overall 11.10->11.01/12); leaving the
 * per-week shift alone and only cleaning up its starting point measured as
 * a no-op on every quality dimension (Overall 11.10/12 unchanged,
 * Progression 1.70->1.69 — noise) while still landing week 1 on a real
 * bracket, which is the one part of this that's safe to ship.
 */
function snapToRepBracket(reps: string): string {
  const m = reps.match(/^(\d+)\s*-\s*(\d+)$/)
  if (!m) return reps
  const low = Number(m[1])
  let best = REP_BRACKETS[0]
  let bestDist = Infinity
  for (const bracket of REP_BRACKETS) {
    const bracketLow = Number(bracket.split('-')[0])
    const dist = Math.abs(bracketLow - low)
    if (dist < bestDist) {
      bestDist = dist
      best = bracket
    }
  }
  return best
}

/** Multiplies a base rest-seconds value by a goal's per-tier bias, floored at 20s — even the densest circuit-adjacent goal needs SOME recovery between working sets. */
function shiftRestSeconds(seconds: number, multiplier: number): number {
  return Math.max(20, Math.round(seconds * multiplier))
}


/**
 * A WARM-UP DRILL'S REPS, BY WHAT THE DRILL IS (18 Nov 2026, CSCS; docs/plans/coach-read-of-plans.md).
 *
 * Every rep-counted primer started at 5 and was then moved by the block like a working lift: 3 arm circles in a
 * strength block for an advanced lifter, 9 in a conditioning block, 8 in every block for a beginner (the experience
 * floor), and one more each week on some goals. Movement prep is not periodised: explosive prep (jumps, slams, plyo
 * push-ups, swings) is a few fast reps with full quality; activation and mobility drills are done for about ten
 * controlled ones. The same in every block and week (generateMesocycle leaves a primer's reps at this base).
 */
export function movementPrepReps(entry: ExerciseEntry): string {
  return EXPLOSIVE_PREP_GROUPS.includes(entry.substitution_group) ? '5' : '10'
}

/**
 * The prescription for every non-'reps' unit — a hold duration, a measured
 * carry distance, a work:rest interval. These are the STARTING values: unlike
 * a rep range they don't bend to training style, experience or goal — a 40m
 * farmer's walk starts at 40m for everyone.
 *
 * "Only the load moves" is what this comment used to say, and it stopped
 * being true. A carry's load converges on its ceiling and then nothing moved
 * at all — measured, 100 of 265 frozen week-to-week transitions, the largest
 * single bucket. generateMesocycle now walks the distance up (+5m per frozen
 * week, capped) when the weight has stopped; see FROZEN_CARRY_DISTANCE_STEP_M.
 * This function still returns the DEFAULT, which is what a rotated-in carry
 * must start from. Returns null for 'reps', which genuinely does need the
 * style/experience/policy chain.
 *
 * Exported because any path that changes WHICH exercise occupies a slot has
 * to re-derive these when the incoming exercise's prescription_type differs
 * from the outgoing one — inheriting the old units is how a carry ended up
 * prescribed "8-12 reps" and a hold ended up "40m". applyReplacement
 * (mesocycle-edit.ts) is the shared choke point for the swap/ban/injury/
 * equipment paths and reads this rather than keeping a second copy of the
 * same three constants.
 */
export function fixedUnitPrescription(
  entry: ExerciseEntry | undefined,
  sessionDurationPreference?: SessionDuration,
): { sets: number; reps: string; rest: string; restSeconds: number } | null {
  switch (entry?.prescription_type) {
    case 'time':
      return { sets: 3, reps: '30-45s', rest: '45s', restSeconds: 45 }
    case 'distance_load':
      // The DEFAULT, and always the default — a carry rotated into a slot by
      // swap/ban/injury/equipment starts here, never at the outgoing carry's
      // progressed distance. That is the whole reason this function is the
      // shared choke point (see its doc comment: "a carry ended up prescribed
      // 8-12 reps and a hold ended up 40m"), and test:slot-replacement is the
      // gate that asserts no outgoing-exercise data survives a swap.
      return { sets: 3, reps: `${DEFAULT_CARRY_DISTANCE_M}m`, rest: '60s', restSeconds: 60 }
    case 'intervals': {
      // Rounds of work:rest, never a rep count — a jump-rope or battle-rope
      // set is not "15-18 reps." Differentiated by category rather than one
      // literal for every exercise sharing this type — the direct cause of
      // Burpees, Mountain Climbers and Cycling Intervals all showing an
      // identical "6x33s" in a live bug report. Bodyweight-HIIT (Burpees,
      // Mountain Climbers, Jump Rope, Battle Ropes) runs shorter, rest-
      // matched bursts; machine-interval (Treadmill/Cycling Intervals,
      // Rowing Machine) tolerates a longer work bout with a real recovery
      // period. Checked against the small closed set of actual cardio
      // MACHINES rather than `equipment.includes('bodyweight')` — Jump Rope
      // and Battle Ropes are light-prop, bodyweight-adjacent HIIT work, not
      // literally tagged 'bodyweight', and a naive bodyweight check silently
      // dropped both into machine-interval (caught live, before shipping,
      // by the verification script; every one of the four bodyweight-HIIT
      // exercises came back with the identical 45s/40s machine numbers). An
      // unlisted future cardio machine defaults to the gentler bodyweight-
      // HIIT numbers rather than the more demanding ones — the safer
      // direction for a gap in this list to fail toward.
      const CARDIO_MACHINE_EQUIPMENT = ['treadmill', 'stationary bike', 'rowing machine']
      const isMachine = entry.equipment.some(e => CARDIO_MACHINE_EQUIPMENT.includes(e))
      return isMachine
        ? { sets: 6, reps: '45s', rest: '40s', restSeconds: 40 }
        : { sets: 6, reps: '30s', rest: '30s', restSeconds: 30 }
    }
    case 'steady_state': {
      // One continuous block — no rounds, no rest. Sized to the trainee's
      // session length rather than a flat duration; see
      // getSteadyStateSeconds' own doc comment (session-duration.ts).
      const seconds = getSteadyStateSeconds(sessionDurationPreference ?? '45-60')
      return { sets: 1, reps: `${seconds}s`, rest: '0s', restSeconds: 0 }
    }
    default:
      return null
  }
}

function assignSetsRepsFromConfig(
  entry: ExerciseEntry,
  config: StyleConfig,
  experience: ExperienceConfig,
  policy: GoalPolicy,
  sessionDurationPreference?: SessionDuration,
): { sets: number; reps: string; rest: string; restSeconds: number } {
  // Primers are not scaled — a warm-up drill's dose is the same however long you have been training, and (since
  // 18 Nov 2026) in every block and week: see movementPrepReps.
  //
  // NOT SCALED IS NOT THE SAME AS NOT MEASURED, and this branch used to
  // conflate them: it returned before the prescription_type dispatch below,
  // so EVERY primer got "5" reps whatever its unit. That was invisible for as
  // long as all 25 primers in the catalogue were rep-based. The first two
  // time-based ones — Isometric Grip Squeeze and Single-Leg Balance Hold,
  // added for wrist/elbow and ankle rehab — came out prescribed "2 x 5" for a
  // movement you hold, which test:audit caught 1,459 times.
  //
  // So the unit comes from the same choke point every other tier uses, while
  // the no-scaling rule keeps its sets and rest. Provably inert for every
  // pre-existing exercise: fixedUnitPrescription returns null for
  // prescription_type 'reps', which all 25 older primers are, so this cannot
  // move a single existing prescription.
  if (entry.mechanics_tier === 'primer') {
    const fixed = fixedUnitPrescription(entry, sessionDurationPreference)
    return fixed
      ? { ...fixed, sets: 2, rest: '30s', restSeconds: 30 }
      : { sets: 2, reps: movementPrepReps(entry), rest: '30s', restSeconds: 30 }
  }

  // A beginner never drops below 2 working sets — one set is not a stimulus.
  const scaleSets = (base: number) =>
    Math.max(2, Math.round(base * experience.sets_multiplier))

  // Dispatched on prescription_type, not movement_pattern — two exercises
  // can share a pattern ('carry') while needing entirely different units
  // (Farmer Squat Hold is a hold, Farmer's Walk is a measured distance).
  // See PrescriptionType's doc comment in exercise-db.ts.
  const fixedUnits = fixedUnitPrescription(entry, sessionDurationPreference)
  if (fixedUnits) {
    return entry.prescription_type === 'intervals'
      ? { ...fixedUnits, sets: scaleSets(fixedUnits.sets), restSeconds: fixedUnits.restSeconds }
      : fixedUnits
  }
  switch (entry.prescription_type) {
    case 'reps':
    default: {
      // Goal differentiation round: the goal's repRangeShift/
      // restSecondsMultiplier apply on TOP of training_style's own base
      // numbers, per tier — the two axes stay independent (a goal never
      // overrides a style's numbers, it biases them) and this is the one
      // choke point every tier's reps/rest passes through, so the bias
      // reaches every call site (initial build, block rotation, weekly
      // accessory sub-rotation, swap/gap-fill repair) for free.
      const tierKey = entry.mechanics_tier === 'tier1_compound' ? 'tier1' : entry.mechanics_tier === 'tier2_compound' ? 'tier2' : 'tier3'
      let restSeconds = shiftRestSeconds(config.restSeconds[tierKey], policy.restSecondsMultiplier[tierKey])
      // A goal may compress rest as hard as it likes, except under a loaded
      // main lift. Conditioning's multiplier took Barbell Squats to 42s
      // between sets on a short session — the goal working exactly as
      // designed, on the one exercise where it should not. Gated on
      // isExternallyLoaded so a bodyweight main lift (chin-ups) keeps the
      // goal's density; the floor is about a bar, not about tier.
      // ...and under MAIN_LIFT_REST_FLOOR_SECONDS the scoping stops: 60s is
      // the floor for any main lift, bodyweight included. mainLiftRestFloor
      // returns the higher of the two, so this one expression carries both
      // rules and neither can be applied without the other.
      restSeconds = Math.max(restSeconds, mainLiftRestFloor(entry, policy))
      return {
        sets: scaleSets(config.setRange[tierKey]),
        reps: snapToRepBracket(applyRepFloor(shiftRepRange(config.repRange[tierKey], policy.repRangeShift[tierKey]), repFloorFor(experience.min_reps, null, tierKey === 'tier1'))),
        rest: `${restSeconds}s`,
        restSeconds,
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Substitution from the filtered pool
// ---------------------------------------------------------------------------

function getSubstitution(entry: ExerciseEntry, pool: ExerciseEntry[], selected: Set<string>): string {
  const candidate = pool.find(e =>
    e.substitution_group === entry.substitution_group &&
    e.name !== entry.name &&
    !selected.has(e.name)
  )
  return candidate?.name ?? ''
}

// ---------------------------------------------------------------------------
// Track viability check
// ---------------------------------------------------------------------------

function countAvailableForTrack(t: TrackDefinition, pool: ExerciseEntry[]): number {
  const allPatterns = [...t.primary_patterns, ...t.secondary_patterns]
  const forbidden = new Set(t.forbidden_patterns)
  return pool.filter(e =>
    allPatterns.includes(e.movement_pattern) &&
    !forbidden.has(e.movement_pattern) &&
    e.mechanics_tier !== 'primer'
  ).length
}

function isTrackViable(t: TrackDefinition, pool: ExerciseEntry[]): boolean {
  const forbidden = new Set(t.forbidden_patterns)
  const requiredOk = t.required_patterns.every(rp =>
    pool.some(e => e.movement_pattern === rp && !forbidden.has(e.movement_pattern))
  )
  // THE POOL MUST HOLD THE THING THE DAY IS NAMED FOR. This used to be two
  // hand-written lines for two labels — "Squat & Carry" needs a squat (a knee
  // injury filters every squat while leaving carries untouched) and "Push &
  // Press" an overhead press — and nothing at all for the body-part days, so
  // "Shoulders & Abs" was viable with twenty leg exercises to choose from.
  // Now data on the track (defining_patterns), one mechanism for all of them.
  // ensurePatternPresent (selectExercisesForTrack) can only guarantee the
  // pattern APPEARS when the pool actually has one; when it genuinely
  // doesn't, the fix has to happen here, by not choosing this track label
  // at all.
  const definingOk = dayHoldsDefiningWork(t.label, pool.filter(e =>
    !forbidden.has(e.movement_pattern) || (t.defining_groups ?? []).includes(e.substitution_group)))
  // "Enough to build a session from" counts the day's OWN work: its patterns,
  // and the groups its slots admit by name (rear delts on a shoulders day).
  // countAvailableForTrack is left as it was — it also RANKS tracks for the
  // fallback search below, and that order should not move.
  //
  // NOT what the day could borrow, and that is measured. A first version
  // counted it, and a bodyweight, shoulder-flagged back day (one row, one
  // curl) became "viable" on the strength of a borrowed plank: the week was
  // three near-identical pulling days and one leg day. Without it that day
  // falls through to the existing search, as it always did, and the week is
  // pulling twice and legs twice — which is what a coach writes for that kit.
  // Borrowing fills a day that exists; it does not make one.
  const slotGroups = new Set(t.slots.flatMap(sl => sl.groups ?? []))
  const reachable = countAvailableForTrack(t, pool) + pool.filter(e => {
    if (e.mechanics_tier === 'primer' || e.mechanics_tier === 'cardio') return false
    const own = [...t.primary_patterns, ...t.secondary_patterns].includes(e.movement_pattern) && !forbidden.has(e.movement_pattern)
    return !own && slotGroups.has(e.substitution_group)
  }).length
  return reachable >= 3 && requiredOk && definingOk
}

/**
 * Resolves a proposed day focus to one the filtered pool can actually support.
 *
 * The previous implementation fell back to 'Full Body Power' and, if that was
 * also unsupported, returned it regardless — producing days with zero
 * exercises. That fails hardest exactly where it matters most: a trainee with
 * multiple injuries, whose pool may contain nothing matching that track's
 * patterns at all. Now we search every track and take the richest viable one,
 * only settling for a best-effort choice when nothing clears the bar.
 *
 * THE TRACK'S OWN NAMED FALLBACK IS TRIED FIRST (9 Oct 2026). "Richest" is a
 * leg or full-body track every time — measured: a bodyweight, shoulder-flagged
 * bodybuilding week was "Legs & Calves" on all four days, 16 of 16. A chest or
 * shoulders day that cannot be built becomes upper-body pulling and trunk
 * work, which is what a coach moves that volume to, and takes that day's name.
 */
function getViableTrack(
  candidate: TrackFocus,
  pool: ExerciseEntry[],
): TrackFocus {
  if (isTrackViable(TRACKS[candidate], pool)) return candidate

  const named = TRACKS[candidate].fallback_track
  if (named && isTrackViable(TRACKS[named], pool)) return named

  const ranked = (Object.keys(TRACKS) as TrackFocus[])
    // 'Hinge & Legs' is the SECOND lower day of an upper/lower week, never a stand-in: as one it is the richest leg
    // track, and a week that already has a Pull & Hinge day then trained two hinge days and no squat (11 Dec 2026).
    .filter(focus => focus !== 'Full Body Strength' && focus !== 'Hinge & Legs' && focus !== 'Squat & Legs')
    .map(focus => ({ focus, available: countAvailableForTrack(TRACKS[focus], pool) }))
    .sort((a, b) => b.available - a.available)

  const viable = ranked.find(r => isTrackViable(TRACKS[r.focus], pool))
  if (viable) return viable.focus

  // Nothing is viable — the pool is severely constrained. Return whichever
  // track has the most material so the session is as full as it can be
  // rather than empty.
  return ranked[0]?.available > 0 ? ranked[0].focus : candidate
}

const PULL_SLOT_PATTERNS: ReadonlySet<MovementPattern> = new Set(['horizontal_pull', 'vertical_pull'])

/**
 * A WEEK CARRIES AT MOST ONCE UNLESS THE GOAL IS CONDITIONING OR FUNCTIONAL, AND A HYPERTROPHY WEEK NOT AT ALL (the QA
 * walker, 11 Dec 2026; CSCS, mine, basis on the 'Squat & Legs' track): a "Squat & Carry" day becomes "Squat & Legs"
 * (its carry place given to a chest press or a row) on every hypertrophy day and on every fat-loss day after the first. Only
 * where the pool holds the squat day's own work and an upper press or row, so a pool that cannot build it keeps the
 * day it had.
 */
function goalTracksFor(tracks: TrackFocus[], goal: string | undefined, pool: readonly ExerciseEntry[]): TrackFocus[] {
  if (goal !== 'hypertrophy' && goal !== 'fat_loss') return tracks
  const canBuild = isTrackViable(TRACKS['Squat & Legs'], pool as ExerciseEntry[]) &&
    pool.some(e => e.mechanics_tier !== 'primer' && (e.movement_pattern === 'horizontal_push' || e.movement_pattern === 'horizontal_pull'))
  if (!canBuild) return tracks
  let carryDays = 0
  return tracks.map(focus => {
    if (focus !== 'Squat & Carry') return focus
    carryDays++
    return goal === 'hypertrophy' || carryDays > 1 ? 'Squat & Legs' : focus
  })
}

/**
 * The squat day's upper place: a CHEST press where the week's chest places sit below its back places by more than the
 * 1:1.25 chest:back band the balance pass holds (measured first with "fewer places" alone: an upper/lower week took a
 * row, the band then trimmed the week's rows to 2 sets, and chest stayed at 4 sets a week); else a row.
 */
function squatAndLegsFor(week: readonly TrackFocus[]): TrackDefinition {
  let chest = 0, back = 0
  for (const focus of week) {
    if (focus === 'Squat & Legs') continue
    for (const slot of TRACKS[focus].slots) {
      if (slot.week_support) continue
      if (slot.patterns.includes('horizontal_push')) chest++
      if (slot.patterns.some(p => PULL_SLOT_PATTERNS.has(p))) back++
    }
  }
  const plane: MovementPattern = chest * 1.25 < back ? 'horizontal_push' : 'horizontal_pull'
  const base = TRACKS['Squat & Legs']
  return { ...base, slots: base.slots.map(sl => sl.patterns.includes('horizontal_push') && sl.patterns.includes('horizontal_pull') ? { ...sl, patterns: [plane] } : sl) }
}

/**
 * "Full Body Power" is "Full Body Strength" in a plan with no power block (21 Nov 2026; it was beginners and novices
 * only, who never get one, and an intermediate on fat loss, whose plan has none either, was still told "Power").
 */
export function fullBodyTrackName<T extends string>(focus: T, planHasPowerBlock: boolean): T | 'Full Body Strength' {
  return focus === 'Full Body Power' && !planHasPowerBlock ? 'Full Body Strength' : focus
}

// The three questions above, for a gate to ask directly. A rule only reachable
// through a whole plan is one nothing can pin (see isSecondMainLift).
/** Whether a day of this name can be built from this pool. */
export function isDayTrackViable(focus: string, pool: ExerciseEntry[]): boolean {
  const track = TRACKS[focus as TrackFocus]
  return !!track && isTrackViable(track, pool)
}
/** The name a day of this proposed focus will actually carry, given the pool. */
export function resolveDayTrack(focus: string, pool: ExerciseEntry[]): string {
  return TRACKS[focus as TrackFocus] ? getViableTrack(focus as TrackFocus, pool) : focus
}
/**
 * One day's selection for a named track, from a pool, with every other input
 * derived from the profile the way generateExercisePlan derives it. Draws
 * from the same random source generation does, so seed it.
 */
export function selectDayExercises(
  focus: string,
  pool: ExerciseEntry[],
  opts: { profile: UserProfile; weekTrainsLegsElsewhere?: boolean },
): { primer: ExerciseEntry | null; rehab: ExerciseEntry | null; main: ExerciseEntry[] } {
  const { profile } = opts
  const track = TRACKS[focus as TrackFocus]
  if (!track) return { primer: null, rehab: null, main: [] }
  const trainingStyle: TrainingStyle = profile.training_style || 'hybrid'
  const styleConfig = STYLE_CONFIGS[trainingStyle]
  const duration = profile.session_duration_preference || '45-60'
  const counts = capCountsForLength(adjustCountsForExperience(getExerciseCountForDuration(duration), getExperienceConfig(profile.training_experience)), duration, profile.training_experience, effectiveRecoveryCapacity(profile) === 'low')
  const trace: ConstraintTrace = {
    equipment_filtered: [], injury_filtered: [], style_filtered: [], skill_filtered: [],
    time_cap_adjusted: [], exclusion_filtered: [], structure_adjusted: [],
    pool_size_after_each_stage: { equipment: 0, injury: 0, style: 0, skill: 0, final: 0 },
  }
  const { primer, rehab, main } = selectExercisesForTrack(
    track, pool, counts, new Set<string>(), styleConfig, trace, getGoalPolicy(profile.fitness_goal || 'hypertrophy'),
    getFeaibleRequiredPatterns(styleConfig, (equipmentTierFor(profile) || 'full_gym'), profile.injuries || []),
    new Map<string, number>(), profile.training_experience || 'novice', duration,
    getFlaggedJoints(profile.injuries ?? []), (equipmentTierFor(profile) || 'full_gym'), trainingStyle,
    opts.weekTrainsLegsElsewhere ?? false,
  )
  return { primer, rehab, main }
}

// ---------------------------------------------------------------------------
// Weekly structural balancing (push:pull ratio, squat/hinge/push/pull coverage)
// ---------------------------------------------------------------------------
// Each day is selected independently (selectExercisesForTrack knows nothing
// about any other day's picks), so nothing upstream can see — let alone
// correct — a WEEKLY imbalance: five days that each individually look fine
// but collectively lean 3:1 push over pull, or never touch a hip hinge all
// week despite the equipment allowing one. This runs once, after every day's
// exercises are fully built, and corrects both by swapping the weakest
// eligible accessory slot it can find.

function findEntry(name: string): ExerciseEntry | undefined {
  return getExerciseEntry(name)
}

// ---------------------------------------------------------------------------
// Set-count hierarchy (main >= accessory >= isolation)
// ---------------------------------------------------------------------------
// The LLM coach review's #1 convergent finding: main lifts landing at 2 sets
// while accessories/isolation sat at 7. Root cause was two-fold — the
// duration top-up (below) filled ONLY accessories with no ceiling relative to
// the main lift, while phase/goal/recovery multipliers could independently
// crush the main lift's own set count with nothing stopping it. These
// functions are the hard floor/ceiling every non-deload set count must
// respect, plus a same-day cross-check that an accessory can never end up
// with more sets than that day's main lift.

/** 90+ min sessions are the one case a main lift is allowed past 5 sets — "dedicated long sessions" in the review's own language. */
export function getRoleSetCeiling(role: VolumeRole, isLongSession: boolean): number {
  switch (role) {
    case 'main': return isLongSession ? 6 : 5
    case 'accessory': return 4
    case 'isolation': return 3
    // A conditioning "set" is 20-60s of interval work, not a fatiguing
    // strength set — rounds, not sets. Sharing the isolation ceiling (3) is
    // exactly how a dedicated conditioning day's interval work got trimmed
    // to "3 rounds = 3 minutes of work."
    case 'conditioning': return isLongSession ? 10 : 8
  }
}

export function getRoleSetFloor(role: VolumeRole): number {
  if (role === 'main') return 3
  if (role === 'conditioning') return 4
  return 2
}

export function clampToVolumeRole(sets: number, role: VolumeRole | null, isLongSession: boolean): number {
  if (!role) return sets
  return Math.min(getRoleSetCeiling(role, isLongSession), Math.max(getRoleSetFloor(role), sets))
}

/**
 * Same-day cross-check: an accessory or isolation exercise's sets must never
 * exceed that day's main lift(s). The per-exercise role clamp above bounds
 * each exercise independently (main floor 3, accessory ceiling 4) — which on
 * its own still allows a 3-set main next to a 4-set accessory. Days with no
 * main lift at all (pure carry/core sessions) are left alone; there is
 * nothing to hold the hierarchy against.
 */
/** A slot's volume role: its exercise's own, except where an easier version stands in the main lift's place (in_main_place). */
function slotRole(ex: Pick<Exercise, 'in_main_place'>, entry: ExerciseEntry) {
  return ex.in_main_place ? ('main' as const) : getVolumeRole(entry)
}
const isMainRole = (name: string): boolean => { const e = findEntry(name); return !!e && getVolumeRole(e) === 'main' }

// EXPORTED 11 Sep 2026 so an edit made OUTSIDE generation can re-assert it.
// session-edit.ts removes and reorders exercises in a live plan; of the passes
// that keep a day sane this is the one a removal most obviously breaks (drop
// the only main lift and every accessory's ceiling vanishes with it). It was
// already the right shape — Exercise[] in, Exercise[] out, no pool, no
// profile, no trace — so exporting it costs nothing and stops the next caller
// hand-reimplementing it, the way quality-score.ts:360 already had to.
export function enforceSetHierarchy(exercises: Exercise[]): Exercise[] {
  const roles = exercises.map(ex => {
    const entry = findEntry(ex.name)
    return entry ? slotRole(ex, entry) : null
  })
  const mainSets = exercises.filter((_, i) => roles[i] === 'main').map(ex => ex.sets)
  if (mainSets.length === 0) return exercises
  const mainCeiling = Math.max(...mainSets)
  // Conditioning rounds are exempt — a conditioning "set" isn't the same
  // unit of fatigue as a strength set, so it isn't subordinate to the main
  // lift's set count the way an accessory is (see getVolumeRole's doc
  // comment and Part 4's "never trim the conditioning" requirement).
  return exercises.map((ex, i) =>
    roles[i] && roles[i] !== 'main' && roles[i] !== 'conditioning' && ex.sets > mainCeiling
      ? { ...ex, sets: mainCeiling }
      : ex
  )
}

// ---------------------------------------------------------------------------
// Load coherence — cross-exercise sanity pass
// ---------------------------------------------------------------------------
// prescribeLoad estimates every exercise independently — it has no idea what
// the day's main lift is loaded at, or what a sibling accessory in the same
// muscle group is showing THIS SAME WEEK. That's how an LLM coach review
// found a 26kg/hand curl next to a 2kg shrug in the same week, and a
// unilateral Bulgarian split squat outweighing the bilateral back squat it
// shared a session with. Runs once per week, after every exercise's load is
// resolved, and pulls outliers back toward what's actually coherent.

const RELATED_PRESS_FRACTION_CEILING = 0.55 // curls/laterals/shrugs vs. the day's main press
const UNILATERAL_VS_MAIN_FRACTION_CEILING = 0.65 // unilateral accessory vs. the day's bilateral main, same broad pattern
const SAME_MUSCLE_GROUP_MAX_RATIO = 2 // heaviest same-group accessory vs. lightest, within the week

// ---------------------------------------------------------------------------
// NO LOADED LIFT IS PRESCRIBED PAST 20 REPS (18 Nov 2026, the Fable pass on plans; CSCS decision, mine).
//
// FOUND by generating 120 different people's plans and reading the cards: 3,380 of 21,000 loaded exercise slots (16%)
// asked for more than 20 reps and 889 (4%) for more than 25, up to "Overhead Tricep Extension 3x24-29 @ 18kg". Nothing
// miscalculated. An adaptation or conditioning phase lifts every range by 3 or 4 reps, a lift whose next weight is too
// big a jump climbs a rep or two a week instead of adding weight, and nothing ever said where that stops: an isolation
// lift's 15-20 became 18-23, then 20-25, then 22-27.
// BASIS: the NSCA's muscular-endurance prescription is 12 reps or more at 67% of a best lift or less, and in practice
// coaches write 12-20; past about 20 a set is a test of how long the muscle can burn rather than a strength or size
// stimulus, takes over a minute, and at the moderate effort these phases ask for is too far from the limit to count.
// A weightless lift (a press-up, an air squat) has no weight to add, so reps are its lever and it is not capped.
// HOW: the phase's range for that lift is lowered just far enough that its LAST loading week tops out at 20, so the
// weeks still climb (11-16, 13-18, 15-20) and the weight is priced for the reps actually asked (a little heavier).
// ---------------------------------------------------------------------------
export const LOADED_REP_CEILING = 20
/** The most a rep range climbs inside one block by its weekly steps (weeks 2 and 3). */
const MAX_WEEKLY_REP_STEPS_IN_BLOCK = 2
/**
 * How many reps a loaded lift's phase range is lowered by so that its last loading week still tops out at the ceiling:
 * room for its two weekly steps and for the reps a held weight can buy (MAX_FROZEN_LOAD_REP_BUMP). Asked of the RANGE
 * alone, never of whether this lift's next weight is affordable: that question has two askers (generation, from the
 * block's baseline, and repRangeForIncomingExercise, from a fresh estimate) and they do not always agree, and a rule
 * that depended on it printed two different ranges for one lift.
 */
export function loadedRepCeilingCut(phaseReps: string): number {
  const top = repRangeTop(phaseReps)
  if (top == null) return 0
  return Math.max(0, top + MAX_WEEKLY_REP_STEPS_IN_BLOCK + MAX_FROZEN_LOAD_REP_BUMP - LOADED_REP_CEILING)
}
/** The top of a rep range ("15-20" is 20, "12" is 12); null for anything not counted in reps. */
/**
 * WHICH LIFTS THE CEILING COVERS: every lift whose resistance can be raised (a weight, a stack, a machine, a band),
 * whether or not the app can put a number on it. The first version covered only lifts with a priced weight, and a
 * Cable Woodchop ("Choose by feel"), an Ab Crunch Machine and a band Pallof Press still read 3 x 19-24 (phone walk,
 * 18 Nov 2026): at 20 clean reps the answer is more resistance, not more reps. Bodyweight alone is not covered: reps
 * are the only lever it has.
 */
export function resistanceCanRise(entry: ExerciseEntry): boolean {
  return isExternallyLoaded(entry) || isBandEquipped(entry)
}
function repRangeTop(reps: string): number | null {
  const m = reps.match(/^(\d+)\s*-\s*(\d+)$/) ?? reps.match(/^(\d+)$/)
  return m ? Number(m[2] ?? m[1]) : null
}

// Most extra reps a lift may accumulate while its weight sits at the
// unverified ramp's ceiling — see frozenLoadStreakByLift. shiftReps enforces a
// floor and no ceiling of its own, and a rep range carries its block's intent:
// let a strength block's 4-6 climb far enough and it quietly becomes an
// endurance block.
const MAX_FROZEN_LOAD_REP_BUMP = 3

/**
 * One step further, when a carry's weight has stopped moving.
 *
 * A carry's design is "only the load moves" (see fixedUnitPrescription) —
 * coherent until the load converges on its ceiling, after which NOTHING
 * moves: carries are excluded from rampReps and from the frozen-load rep
 * bump because shiftReps passes '40m' straight through. MEASURED, they were
 * 100 of 265 frozen week-to-week transitions, the largest single bucket.
 *
 * Ashley's ruling: when the weight can't move, walk further. 5m is one
 * honest increment on a 40m carry (12.5%) — small enough that the session
 * budget absorbs it, big enough to read as progress on the card.
 */
const FROZEN_CARRY_DISTANCE_STEP_M = 5

/**
 * Cap on the accumulated distance bump, in steps. Three takes a 40m carry to
 * 55m across a plan; without it a sixteen-week plan walks to 100m, which is
 * a different exercise. Mirrors MAX_FROZEN_LOAD_REP_BUMP's role exactly.
 */
const MAX_FROZEN_CARRY_DISTANCE_STEPS = 3

type BroadPattern = 'push' | 'pull' | 'squat' | 'hinge' | null

function broadPattern(pattern: MovementPattern): BroadPattern {
  switch (pattern) {
    case 'horizontal_push': case 'vertical_push': return 'push'
    case 'horizontal_pull': case 'vertical_pull': return 'pull'
    case 'knee_dominant': case 'single_leg': return 'squat'
    case 'hip_hinge': return 'hinge'
    default: return null
  }
}

/**
 * Same-muscle-group coherence bucket — exercises whose absolute load should
 * stay in the same ballpark within a week, clamped by enforceLoadCoherence
 * below. Laterals and shrugs USED TO share a bucket deliberately ("both are
 * the same 'small, high-rep shoulder-girdle isolation' complaint class in
 * the review") — that premise was wrong: a shrug is structurally loaded
 * 2-4x heavier than a lateral raise for the same trainee (trapezius vs.
 * lateral deltoid), so sharing a bucket didn't just fail to catch real
 * incoherence, it actively clamped a legitimately heavy shrug DOWN toward
 * whatever the lateral raise happened to show — manufacturing the exact
 * "2kg shrug" complaint this pass exists to prevent, on the exercise it was
 * supposed to protect. Split via substitution_group (already the finer
 * distinction the data carries) — same fix as quality-score.ts's matching
 * coherenceGroupOf, which scores the OUTPUT of this pass and was silently
 * scoring clean because this clamp already forced every plan under its
 * threshold before scoring ever saw it.
 */
function coherenceGroup(entry: ExerciseEntry): string | null {
  switch (entry.movement_pattern) {
    case 'isolation_bicep': return 'bicep'
    case 'isolation_tricep': return 'tricep'
    case 'isolation_shoulder': return 'lateral_delt'
    // SHRUGS ARE 'isolation_trap' NOW, and the branch that grouped them read 'isolation_shoulder' + substitution group
    // 'shrug', which no shrug has any more: a barbell, dumbbell and machine shrug in one week were never compared
    // (found 4 Dec 2026, his shrugs). Compared with their own family, by the load on the body like every bucket here.
    case 'isolation_trap': return 'shrug'
    case 'isolation_quad': return 'quad_isolation'
    case 'isolation_hamstring': return 'hamstring_isolation'
    // Split the same way shrugs were split from laterals, and for the same
    // reason. A single-leg calf raise with a dumbbell in one hand is priced
    // off BODYWEIGHT (single_leg_calf, load-prescription.ts) — the leg
    // already carries the body — while a machine calf raise is priced off the
    // squat with the machine supplying every kilo. Measured at the anchor
    // change: an 80kg intermediate's 12kg dumbbell next to his 70kg machine
    // calf raise is a 5.8x raw spread, and this pass would have pulled the
    // MACHINE down to 24kg to "fix" it. Keyed on categorize, the one place
    // that decides which anchor a calf raise gets, rather than on a name.
    case 'isolation_calf': return categorize(entry) === 'single_leg_calf' ? 'calf_single_leg' : 'calf_isolation'
    default: return null
  }
}

/**
 * Overwrites an exercise's load fields in place to a new (plate-rounded)
 * target. THE ONLY SANCTIONED WAY TO CHANGE A PRESCRIBED WEIGHT after it is
 * built: `suggested_load_kg`, `suggested_load` and `per_set_load` are three
 * views of one number and every screen reads a different one, so they move
 * together or they contradict each other. The rep-target floor below is the
 * cautionary tale — it raised the number by hand and the app spent a release
 * telling the coach 7.5kg for a lift it had prescribed at 8kg.
 *
 * Two callers, in opposite directions: the coherence clamp pulls an outlier
 * DOWN toward its group, and the rep-target floor holds a weight UP when the
 * rep target rose. It never invents a number of its own — both callers pass
 * a figure already justified elsewhere.
 *
 * Any set-by-set ramp collapses to a flat value at the new target. Measured
 * zero occurrences in the 19,724-exercise sweep for either caller: a load
 * being clamped down is not a candidate for a strength-phase ramp, and a
 * ramped load has never also been a floored one.
 */
// rebuildLoadForExercise moved to late-pregnancy-hold.ts (12 Dec 2026), unchanged: the hold pass there needs it too.

/**
 * Barbell/EZ-bar isolation work (Barbell Curls, Skull Crushers) has a much
 * higher equipment floor than its dumbbell/cable siblings in the same
 * substitution_group (20kg/10kg vs 2-5kg) — for a lighter trainee whose
 * true target is below that floor, roundToPlate clamps the DISPLAYED
 * number up to the bar weight, producing a load that doesn't represent
 * this trainee's actual strength at all. Both numbers were individually
 * "correct" given each implement's physical floor, but pairing them in
 * the same week reads as incoherent (quality-score.ts's load_incoherent
 * "weekly_group_spread" check exists specifically to catch this). The
 * honest fix is the same movement on a lower-floor implement — every
 * affected substitution_group already carries one — not inventing a
 * fractional barbell weight nobody can load.
 *
 * Runs on the BASE (un-periodized) plan, before any weekly/phase-specific
 * load computation, so the swap is decided once and every week of the
 * mesocycle inherits it consistently rather than drifting mid-block. Uses
 * isolationTargetBelowFloor's REFERENCE weight (the standards-model
 * baseline, same one prescribeLoad itself starts from) rather than
 * inspecting the just-computed suggested_load_kg — a rounded value of
 * exactly the floor is genuinely ambiguous (a trainee whose true target
 * is a few kg over the floor rounds to the same displayed number as one
 * who's meaningfully under it), while the reference weight says directly
 * whether THIS trainee's target sits below THIS implement's floor.
 */
function substituteFloorClampedIsolation(
  exercises: Exercise[],
  pool: ExerciseEntry[],
  profile: UserProfile,
  experienceLoadGuidance: string,
): void {
  for (let i = 0; i < exercises.length; i++) {
    const entry = findEntry(exercises[i].name)
    if (!entry || !isolationTargetBelowFloor(entry, profile)) continue

    // Every other exercise-adding pass in this file (fillSlot, pickFromTier,
    // refill, balanceWeeklyStructure's swap/addExercise) excludes a
    // candidate whose movement family already appears elsewhere in the same
    // day — this one didn't, because it only ever matched on
    // substitution_group. That's not the same key: Close-Grip Lat Pulldown
    // sits in substitution_group 'row' (it's a row-adjacent lat exercise)
    // but movement family 'pulldown' (MOVEMENT_FAMILIES override, since
    // it's genuinely the same movement as Lat Pulldown wearing a grip
    // variant). A barbell/EZ-bar row whose target rounded below the bar
    // floor would pick it as the lowest-floor 'row'-group sibling even when
    // Lat Pulldown was already sitting on the same day — two pulldowns,
    // identical prescription, on the same session.
    const otherFamilies = new Set(
      exercises
        .filter((_, j) => j !== i)
        .map(ex => findEntry(ex.name))
        .filter((e): e is ExerciseEntry => !!e)
        .map(e => getMovementFamily(e)),
    )

    // Lowest-floor same-substitution_group sibling available in the
    // constrained pool — equipment/injury/experience filtering has
    // already run by this point, so every candidate here is genuinely
    // eligible for this trainee, not just theoretically lower-floor.
    const sibling = pool
      .filter(e =>
        e.substitution_group === entry.substitution_group &&
        e.name !== entry.name &&
        !otherFamilies.has(getMovementFamily(e)),
      )
      .sort((a, b) => getEquipmentFloorKg(a) - getEquipmentFloorKg(b))[0]
    if (!sibling) continue

    const ex = exercises[i]
    // A DIFFERENT KIND OF PRESCRIPTION IS RE-DERIVED (the lead, 4 Dec 2026, the simulator's F5): a trap bar carry too
    // heavy at the empty bar became a Farmer Squat Hold that kept the carry's "40m", and every week after read it on
    // a timed hold. Where the sibling's prescription differs, its own sets, reps and rest are written (the shared
    // fixedUnitPrescription, as a swap does).
    const typeChanged = (sibling.prescription_type ?? 'reps') !== (entry.prescription_type ?? 'reps')
    const fixed = typeChanged ? fixedUnitPrescription(sibling, profile.session_duration_preference) : null
    const load = prescribeLoad(sibling, profile, { targetRpeLabel: ex.intensity, isFirstBlock: true, sets: fixed?.sets ?? ex.sets })
    exercises[i] = {
      ...ex,
      ...(fixed ? { sets: fixed.sets, reps: fixed.reps, rest: fixed.rest } : {}),
      id: sibling.id,
      name: sibling.name,
      prescription_type: sibling.prescription_type,
      load_guidance: loadGuidance(experienceLoadGuidance, sibling, load.basis),
      suggested_load: load.display,
      suggested_load_kg: load.starting_weight_kg,
      load_source: load.load_source,
      per_set_load: load.per_set,
      // The spread above carries `ex`'s selection_note forward, but that note
      // was written to explain the OLD exercise's win over its OWN runner-up
      // — it says nothing true about `sibling`. Left in place, a floor-clamp
      // swap would attach one exercise's "why" to a completely different
      // exercise's name (caught live: a Landmine Press row showing the note
      // "Single-Leg Dumbbell Calf Raise over Calf Raises... " — true of
      // neither exercise actually in that slot).
      selection_note: undefined,
    }
  }
}

// Exported for test:single-leg-calf, which runs the pass on a two-exercise
// day directly: the plan-level version of that check passed under mutation
// by one stack rounding step (12kg cap -> 12.5kg, "more than twice 6kg").
/**
 * THE WEIGHT CHIPS MATCH THE SET COUNT.
 *
 * Ashley saw a card reading "3 working sets" above FOUR weight chips.
 * Measured across four profiles: 149 of 1,029 loaded exercises (14.5%) shipped
 * a `per_set_load` whose length disagreed with `sets`.
 *
 * TWO CAUSES, OPPOSITE DIRECTIONS, and the split is worth keeping because my
 * first written note got it wrong. 145 of the 149 were chips LONGER than sets,
 * from the time-cap trimmers decrementing after the loads were built
 * (`enforceDayDurationBudget`, `sizeBlockToRestBudget`). The other 4 were chips
 * SHORTER, from the weekly balance pass bumping a set on. The note named only
 * the balance pass and had the common case's direction backwards — it accounts
 * for 3% of this, not for it. The direction alone disproves it: a bump leaves
 * too FEW chips.
 *
 * ONE PASS, NOT A PATCH AT EACH WRITER. Sets are changed in at least four
 * places and more will be added; fixing each is the three-copies-of-one-rule
 * failure this file keeps finding. Called wherever days are FINALISED, which
 * is the only ordering that holds: `enforceLoadCoherence` alone left 52 of the
 * 149 behind, because the day-duration trimmer runs on the very next line
 * after it. Measured, not assumed — that number is why this is a function.
 */
export function reconcilePerSetLoads(days: WorkoutDay[]): void {
  for (const day of days) {
    for (const ex of day.exercises) {
      const entry = findEntry(ex.name)
      if (!entry || !ex.per_set_load?.length || ex.per_set_load.length === ex.sets) continue
      ex.per_set_load = resizePerSetLoads(ex.per_set_load, ex.sets, entry)
    }
  }
}

/**
 * A COHERENCE CLAMP SAYS SO (3 Nov 2026, the machine pack). Each clamp below lowers a weight to keep it in proportion
 * with another lift (the day's main lift, the flat press, the same muscle group), and none of them used to record
 * that it had. So a weight held there two weeks running, with the reps unchanged, read as a freeze with no reason
 * (test:frozen-weeks §7: a one-leg press held at 50 kg a leg under 0.65 of a 77.5 kg squat). Recorded only where the
 * clamp actually lowered the number and nothing else already explains it; a weight that can move as soon as the lift
 * it is held against does is not one the app has run out of room on, so no label is drawn for it
 * (progression-ceiling.ts).
 */
/**
 * A WEIGHT ANOTHER ROAD DECIDED, WHICH NO SETTLE PASS LOWERS OR RELABELS (13 Dec 2026, the review of 068ba02..5036896).
 * ONE answer to "may this row be lowered", for the one-weight pass, the coherence clamps and the testing week's repricing
 * (calibration-anchor.ts): his own weight for the week (weight_set_by_user), a weight written from what he LIFTED
 * (load_from_log: an anchor, the block offer, a lowering), a block-review hold (block_hold_note). Three passes had three
 * narrower answers, so a logged or held weight the repricing kept was lowered and relabelled 'matched' by the next
 * in-place edit. A LOGGED or HELD row still COUNTS as a reference for the rows around it (the one-weight minimum, a
 * clamp's anchor); it is only never the one moved. HIS OWN WEIGHT is never a reference either, on purpose (his 28 Nov
 * 2026 ruling, item 12, and the review's SHOULD 5): a rough-day 30 kg bench he typed is his for that week, not a level
 * the day's other lifts or the week's copies are pulled down to. So it is out of the one-weight bucket and never a
 * clamp's anchor (corrected 13 Dec 2026, the review of 5036896..198158a, item 2: this said every protected row counts).
 */
export function loadSetByAnotherRoad(ex: Exercise): boolean {
  return !!ex.weight_set_by_user || !!ex.load_from_log || !!ex.block_hold_note
}

function clampForCoherence(ex: Exercise, entry: ExerciseEntry, targetKg: number): void {
  // A WEIGHT SHE LIFTED IS EVIDENCE, NOT A GUESS (3 Nov 2026, CSCS). These clamps keep estimates in proportion; they
  // must not pull an earned 10 kg kickback back to 6 because another triceps lift is still on its guess (found by
  // test:rebuild-honours once the clamps compared load on the body). A block-review hold is the same (13 Dec 2026).
  if (loadSetByAnotherRoad(ex)) return
  const before = ex.suggested_load_kg
  rebuildLoadForExercise(ex, entry, targetKg)
  // A STEP TOO BIG TO TAKE explains a weight that does not move, never one moved DOWN (Builder D1, 21 Dec 2026): a lowering
  // over 'unaffordable_step' is this pass's, so it says 'coherence' (calibration-anchor.ts reads a settle the same way).
  if (before != null && ex.suggested_load_kg != null && ex.suggested_load_kg < before && (!ex.load_hold || ex.load_hold === 'unaffordable_step')) ex.load_hold = 'coherence'
}

export function enforceLoadCoherence(days: WorkoutDay[]): void {
  reconcilePerSetLoads(days)

  for (const day of days) {
    const mainLifts = day.exercises.filter(ex => {
      const entry = findEntry(ex.name)
      // A weight he set himself is never an ANCHOR either (the review, SHOULD 5): a rough-day 30 kg bench must not drag
      // the day's laterals and incline down with it.
      return entry && ex.suggested_load_kg != null && !ex.weight_set_by_user && entry.mechanics_tier === 'tier1_compound' && !entry.unilateral
    })

    // Unilateral accessory vs. this day's bilateral main lift, same broad pattern.
    for (const ex of day.exercises) {
      const entry = findEntry(ex.name)
      if (!entry || !entry.unilateral || ex.suggested_load_kg == null) continue
      const pattern = broadPattern(entry.movement_pattern)
      if (!pattern) continue
      const main = mainLifts.find(m => broadPattern(findEntry(m.name)!.movement_pattern) === pattern)
      if (!main || main.suggested_load_kg == null) continue
      const ceiling = main.suggested_load_kg * UNILATERAL_VS_MAIN_FRACTION_CEILING
      if (ex.suggested_load_kg > ceiling) clampForCoherence(ex, entry, ceiling)
    }

    // Incline press vs. flat press, same day — incline should never exceed flat.
    const flat = day.exercises.find(ex => {
      const entry = findEntry(ex.name)
      return entry?.substitution_group === 'bench_press' && entry.angle_vector === 'horizontal' && ex.suggested_load_kg != null && !ex.weight_set_by_user
    })
    if (flat?.suggested_load_kg != null) {
      for (const ex of day.exercises) {
        const entry = findEntry(ex.name)
        if (!entry || entry.name === flat.name || ex.suggested_load_kg == null) continue
        const isInclinePress = entry.substitution_group === 'bench_press' && entry.angle_vector === 'diagonal' && entry.movement_pattern === 'horizontal_push'
        if (isInclinePress && ex.suggested_load_kg > flat.suggested_load_kg) {
          clampForCoherence(ex, entry, flat.suggested_load_kg * 0.9)
        }
      }
    }

    // Curls/laterals/shrugs vs. this day's main press.
    const mainPress = mainLifts.find(m => {
      const p = findEntry(m.name)?.movement_pattern
      return p === 'horizontal_push' || p === 'vertical_push'
    })
    if (mainPress?.suggested_load_kg != null) {
      const ceiling = mainPress.suggested_load_kg * RELATED_PRESS_FRACTION_CEILING
      for (const ex of day.exercises) {
        const entry = findEntry(ex.name)
        if (!entry || ex.suggested_load_kg == null) continue
        const isBoundedIsolation = entry.movement_pattern === 'isolation_bicep' || entry.movement_pattern === 'isolation_shoulder'
        if (isBoundedIsolation && ex.suggested_load_kg > ceiling) clampForCoherence(ex, entry, ceiling)
      }
    }
  }

  // Same-muscle-group accessories within ~2x of each other, across the whole week.
  const groups = new Map<string, { ex: Exercise; entry: ExerciseEntry }[]>()
  for (const day of days) {
    for (const ex of day.exercises) {
      const entry = findEntry(ex.name)
      if (!entry || ex.suggested_load_kg == null || ex.weight_set_by_user) continue
      const group = coherenceGroup(entry)
      if (!group) continue
      if (!groups.has(group)) groups.set(group, [])
      groups.get(group)!.push({ ex, entry })
    }
  }
  // ON THE BODY, NOT ON THE CARD (3 Nov 2026, the machine pack). A per-hand, per-leg or one-side number is half the
  // load, and this compared the printed numbers, so a one-leg extension at 10 kg a leg held the two-leg extension at
  // 20 kg week after week, with no reason recorded (test:frozen-weeks §7). Dumbbells had always done the same to the
  // cable and machine lifts beside them: measured on 1,024 grid plans, 1,377 of 217,078 loaded slots in 181 plans sat
  // under their own price, median x1.33, at most x2.25 (a pushdown held at 7.5 kg beside a 5 kg kickback). The scorer
  // has always compared on the body (quality-score.ts, "the per-side x2 below"). This pass only ever LOWERS a weight,
  // so comparing correctly can never take one above the lift's own price.
  // ...AND AT ITS PARENT'S PRICE (4 Dec 2026): a lighter variant is priced at a FRACTION of its parent on purpose
  // (price_fraction: a kickback is half an extension), so it is compared as the parent it stands for. Read raw, a 4 kg
  // kickback held an intermediate's pushdown at 15 kg once dumbbell pairs stopped carrying the bar's whole figure.
  // ...AND A PAIR AT THE BAR FIGURE IT WAS PRICED FROM (4 Dec 2026): a dumbbell pair takes 0.8 (isolation) or 0.85
  // (presses) of the bar, so read raw it would hold the bar version under its own price.
  const onBody = (kg: number, entry: ExerciseEntry) => (labelModeForEntry(entry) !== 'total' ? kg * 2 : kg) / (entry.price_fraction ?? 1) / pairPriceFactor(entry)
  for (const items of groups.values()) {
    if (items.length < 2) continue
    const min = Math.min(...items.map(i => onBody(i.ex.suggested_load_kg!, i.entry)))
    if (min <= 0) continue
    const ceiling = min * SAME_MUSCLE_GROUP_MAX_RATIO
    for (const { ex, entry } of items) {
      if (onBody(ex.suggested_load_kg!, entry) > ceiling) clampForCoherence(ex, entry, ceiling / onBody(1, entry))
    }
  }
}

/**
 * ONE LIFT, ONE WEIGHT, IN A GIVEN WEEK — the half the per-slot memo cannot
 * reach.
 *
 * `weightDecidedThisWeek` (in the weekly build loop) already claims this rule
 * and states the tie-break: "the LOWER one wins: never tell someone to lift
 * more than the lift has earned elsewhere in the same week." It only holds
 * when the lower weight is prescribed FIRST. The memo is consulted while each
 * slot is being built, so it can pull a later day DOWN to an earlier one, and
 * has nothing to pull an earlier day down WITH — that day's object is already
 * finished. When the higher weight comes first the rule silently does not
 * apply.
 *
 * MEASURED, on the audit's own grid: Shoulder Press Machine, week 3,
 * intermediate/100kg/full_gym — Monday 45kg, Wednesday 32.5kg, identical
 * 3x11-13 @ RPE 6-7. Five cases in 1,536 lift-weeks, every one of them the
 * same shape: the heavier day came first. test:week-load-consistency §2 has
 * been red on these.
 *
 * Runs over the FINISHED week, so day order stops mattering, and runs BEFORE
 * enforceLoadCoherence so the per-day safety ceilings still get the last word
 * — those legitimately differ by day (a unilateral accessory is bounded
 * against THAT day's main lift). Note that after this pass, no ceiling
 * actually fires on a same-prescription pair anywhere in the audit's grid:
 * the gate's old exemption for that shape was covering for the day-order bug
 * above, and has been deleted rather than loosened.
 *
 * EXPORTED FOR ITS DIRECTION TO BE PINNED. The sweep in
 * test:week-load-consistency §2 proves the two days AGREE; it cannot see
 * WHICH of them moved, and swapping Math.min for Math.max left every gate in
 * the repo green — test:audit's 17,423 combos included — while inverting the
 * one thing that matters here: a week that quietly asks for MORE than the
 * lift earned. That gate's §4 calls this directly with a two-day fixture.
 */
/**
 * ONE WEIGHT PER LIFT, AND EVERY CEILING, TOGETHER (3 Nov 2026). The one-weight pass runs first so the per-day ceilings
 * get the last word; but a ceiling that lowers ONE day's copy of a lift (a one-leg press held to 0.65 of that day's
 * main lift) leaves the same prescription at two weights in one week: measured, a deload week's Single-Leg Leg Press
 * at 17.5 and 12.5 on a full-gym grid profile (test:week-load-consistency). So the pair runs again until nothing
 * moves. Both passes only ever LOWER a number, so it settles; it is bounded anyway. Generation and every in-place edit
 * (settle-week.ts) call this one function, so they cannot settle a week differently.
 */
export function settleWeekLoads(days: WorkoutDay[]): void {
  const snapshot = () => days.map(d => d.exercises.map(e => e.suggested_load_kg ?? null).join(',')).join('|')
  for (let round = 0; round < 4; round++) {
    const before = snapshot()
    enforceOneWeightPerPrescription(days)
    enforceLoadCoherence(days)
    if (snapshot() === before && round > 0) break
  }
}

export function enforceOneWeightPerPrescription(days: WorkoutDay[]): void {
  const byPrescription = new Map<string, { ex: Exercise; entry: ExerciseEntry }[]>()
  for (const day of days) {
    for (const ex of day.exercises) {
      if (ex.suggested_load_kg == null) continue
      // A weight he set himself is his, not a copy to match (item 12, 28 Nov 2026).
      if (ex.weight_set_by_user) continue
      const entry = findEntry(ex.name)
      if (!entry) continue
      // The same key the memo keys on, and the same one the gate groups by:
      // two days with different set counts are different prescriptions and
      // are allowed to differ.
      const key = `${ex.name}|${ex.sets}|${ex.reps}|${ex.intensity}`
      const bucket = byPrescription.get(key)
      if (bucket) bucket.push({ ex, entry })
      else byPrescription.set(key, [{ ex, entry }])
    }
  }
  // A ROW ANOTHER ROAD DECIDED STANDS (13 Dec 2026, CSCS, the lead's review of 068ba02..5036896). What he LIFTED
  // (load_from_log) or a block-review hold is evidence or a decision, never an estimate to pull down: it is never lowered
  // or relabelled here. It still counts in the minimum (his own typed weight does NOT: it never entered the bucket, above), so an estimate ABOVE it comes down to it ('matched': never ask
  // for more than the lift has proved this week). An estimate BELOW it is left: raising an estimate is not this pass's
  // job (it only ever lowers, which is what lets settleWeekLoads converge), and the row that differs carries its own
  // reason (the log or the hold), so the week's two weights are explained, never silent.
  for (const items of byPrescription.values()) {
    if (items.length < 2) continue
    const min = Math.min(...items.map(i => i.ex.suggested_load_kg!))
    for (const { ex, entry } of items) {
      if (loadSetByAnotherRoad(ex)) continue
      if (ex.suggested_load_kg! > min) {
        rebuildLoadForExercise(ex, entry, min)
        // Recorded so a week that repeats because of THIS rule can be told
        // apart from one the ramp or the bump decided.
        ex.load_hold = 'matched'
      }
    }
  }
}

type BalancePattern = 'push' | 'pull' | 'squat' | 'hinge' | null

function classifyForBalance(pattern: MovementPattern): BalancePattern {
  switch (pattern) {
    case 'horizontal_push':
    case 'vertical_push':
      return 'push'
    case 'horizontal_pull':
    case 'vertical_pull':
      return 'pull'
    case 'knee_dominant':
    case 'single_leg':
      return 'squat'
    case 'hip_hinge':
      return 'hinge'
    default:
      return null
  }
}

/**
 * Rebuilds one Exercise object for a swapped-in replacement. Reuses the
 * ORIGINAL slot's sets/reps/rest — tier2 and tier3 accessories share the
 * same base set count across every training style (see STYLE_CONFIGS), so
 * this is not an approximation — and recomputes only what's specific to the
 * new exercise: load, the "swap for" suggestion, and load guidance. Drops
 * any superset_label, since it was built against the OLD exercise's
 * antagonist movement pattern and may no longer describe a real pairing.
 */
function rebuildExerciseForSwap(
  oldExercise: Exercise,
  newEntry: ExerciseEntry,
  experience: ExperienceConfig,
  profile: UserProfile,
  pool: ExerciseEntry[],
  allSelectedNames: Set<string>,
  styleConfig: StyleConfig,
): Exercise {
  const isPrimer = newEntry.mechanics_tier === 'primer'
  const intensity = isPrimer ? oldExercise.intensity : experience.target_rpe
  const load = prescribeLoad(newEntry, profile, { targetRpeLabel: intensity, isFirstBlock: true, sets: oldExercise.sets })
  // The weekly-structure swap can pull its replacement from a slot whose
  // OLD exercise had an entirely different prescription_type (the weakest-
  // accessory-slot search for missing pattern coverage picks any
  // tier3_isolation exercise, including a core/carry hold) — reusing
  // oldExercise.reps unchanged is how "Dumbbell Rows: 3x30-45s" happened.
  // Reps are always re-derived from the NEW exercise; only sets/rest are
  // carried over, since those genuinely share the same base value across
  // every STYLE_CONFIGS style (see the doc comment above).
  const reps = isPrimer ? oldExercise.reps : assignSetsRepsFromConfig(newEntry, styleConfig, experience, getGoalPolicy(profile.fitness_goal || 'hypertrophy'), profile.session_duration_preference).reps
  const assistance = isPrimer ? null : prescribeAssistance(newEntry, profile, 1, false)
  return {
    ...oldExercise,
    id: newEntry.id,
    name: newEntry.name,
    reps,
    substitution: getSubstitution(newEntry, pool, allSelectedNames),
    intensity,
    prescription_type: newEntry.prescription_type,
    load_guidance: isPrimer ? oldExercise.load_guidance : (assistance ? assistanceGuidance(assistance) : loadGuidance(experience.load_guidance, newEntry, load.basis)),
    // THE FOURTH SITE, and it was found by the gate rather than by reading.
    // The rotation path rebuilds a slot the same way the two generation sites
    // do, and a rule applied at three of four places is the shape that put a
    // silent primer in front of Ashley in the first place.
    ...resolveLoadFields(newEntry, isPrimer, load),
    // Old exercise's assistance fields (spread above) must not leak through
    // a swap into a non-assistance exercise — explicit undefined here always
    // wins over the spread, mirroring how suggested_load_kg already
    // self-corrects via prescribeLoad's own null-for-bodyweight return.
    suggested_assistance_kg: assistance?.assistance_kg,
    assistance_ready_to_graduate: assistance?.ready_to_graduate,
    superset_label: undefined,
    // Same stale-identity risk as substituteFloorClampedIsolation: the
    // spread above carries oldExercise.selection_note forward, but that note
    // explained why the OLD exercise beat ITS OWN runner-up — nothing here
    // recomputes a reason for newEntry, so it must not inherit one that
    // isn't true of it.
    selection_note: undefined,
  }
}

/** The fewest hamstring sets a full-body week of two or three days aims for (balanceWeeklyStructure; CSCS, 28 Dec 2026). */
const FULL_BODY_HAMSTRING_SETS = 6
/** Back work that is no row or pulldown: it never makes up a full-body day's pulling. */
const PADS_BACK = /Pullover|Straight-Arm Pulldown/

function balanceWeeklyStructure(
  days: WorkoutDay[],
  poolAsGiven: ExerciseEntry[],
  weeklyUsed: Set<string>,
  allSelectedNames: Set<string>,
  experience: ExperienceConfig,
  profile: UserProfile,
  trace: ConstraintTrace,
  styleConfig: StyleConfig,
  /**
   * Names that filled a REQUIRED slot somewhere in the week
   * (selectExercisesForTrack) — the push:pull/coverage passes below must
   * never swap-away or remove one of these. A review-round regression: the
   * push:pull ratio pass' "remove weakest exercise" fallback (Fix 2) once
   * removed the exact Dumbbell Shoulder Press that Fix 1's required
   * vertical_push slot had just placed, because nothing here knew it was
   * protected — the guarantee and the balancer were fighting each other.
   */
  protectedNames: Set<string> = new Set(),
  /** The push to put into a week whose injuries left none (lastPushFor). */
  lastPush: ExerciseEntry | null = null,
): void {
  // REAL KIT FIRST, IN EVERY PICK THIS PASS MAKES (26 Nov 2026, CSCS, mine). The ranker that fills a day prefers a
  // loadable implement over a band or a backpack, but every pick below is "the first entry in catalogue order that
  // fits", with no such preference. Measured on 999 plans: a band or improvised move was prescribed while a dumbbell,
  // cable or machine equivalent sat in the same pool on 188 of them, the Band Tricep Pushdown alone on 1,352 slots
  // (it is written before the dumbbell kickback in the catalogue). A band's resistance cannot be stepped up a notch
  // at a time, so it cannot carry progressive overload where a loadable equivalent exists. The pool is put in
  // "equivalents with real kit first" order once, so each find below keeps its own rule and gains this one; the
  // band is still found when it is the only thing that fits.
  const pool = realKitFirst(poolAsGiven, equipmentTierFor(profile))
  const dayFamilies = (dayIdx: number): Set<string> =>
    new Set(
      days[dayIdx].exercises
        .map(ex => findEntry(ex.name))
        .filter((e): e is ExerciseEntry => !!e)
        .map(e => getMovementFamily(e))
    )

  // The raw movement_pattern(s) each BalancePattern can be realized by —
  // used to check a candidate swap against the HOST DAY's own track
  // definition, not just against family-duplication. Without this, the
  // weekly-coverage/push-pull passes could (and did) push a horizontal_push
  // exercise onto a "Pull & Hinge" day, which forbids that pattern for a
  // reason: an LLM coach review found exactly that — "Dumbbell Bench Press"
  // landing on a day named after pulling.
  const BALANCE_PATTERN_RAW: Record<Exclude<BalancePattern, null>, MovementPattern[]> = {
    push: ['horizontal_push', 'vertical_push'],
    pull: ['horizontal_pull', 'vertical_pull'],
    squat: ['knee_dominant', 'single_leg'],
    hinge: ['hip_hinge'],
  }
  const dayForbidden = (dayIdx: number): Set<MovementPattern> =>
    new Set(TRACKS[days[dayIdx].focus as TrackFocus]?.forbidden_patterns ?? [])
  const dayAllowsPattern = (dayIdx: number, pattern: Exclude<BalancePattern, null>): boolean =>
    BALANCE_PATTERN_RAW[pattern].some(p => !dayForbidden(dayIdx).has(p))

  // Finer-grained coverage check than BalancePattern's push/pull — Fix 1's
  // day-templates now guarantee horizontal+vertical push/pull PER DAY, but
  // this weekly pass is the backstop for splits where no single day's
  // template carries both (a 2-3 day split, or a required slot that fell
  // through to a nearest-pattern substitute). "push" broadly present was
  // never the review complaint; "zero vertical pull in the entire week"
  // while horizontal pull was plentiful was.
  type CoveragePattern = 'squat' | 'hinge' | 'horizontal_push' | 'vertical_push' | 'horizontal_pull' | 'vertical_pull'
  const COVERAGE_PATTERNS: CoveragePattern[] = ['squat', 'hinge', 'horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull']
  function classifyForCoverage(pattern: MovementPattern): CoveragePattern | null {
    switch (pattern) {
      case 'horizontal_push': return 'horizontal_push'
      case 'vertical_push': return 'vertical_push'
      case 'horizontal_pull': return 'horizontal_pull'
      case 'vertical_pull': return 'vertical_pull'
      case 'knee_dominant': case 'single_leg': return 'squat'
      case 'hip_hinge': return 'hinge'
      default: return null
    }
  }
  const COVERAGE_PATTERN_RAW: Record<CoveragePattern, MovementPattern[]> = {
    squat: ['knee_dominant', 'single_leg'],
    hinge: ['hip_hinge'],
    horizontal_push: ['horizontal_push'],
    vertical_push: ['vertical_push'],
    horizontal_pull: ['horizontal_pull'],
    vertical_pull: ['vertical_pull'],
  }
  const dayAllowsCoveragePattern = (dayIdx: number, pattern: CoveragePattern): boolean =>
    COVERAGE_PATTERN_RAW[pattern].some(p => !dayForbidden(dayIdx).has(p))

  /** Improvised or band kit put on a day while a better version of the same move is his to use (27 Dec 2026): a backpack raise beside a pair of
   *  dumbbells, because the dumbbell one was already on another day. The rule the scorer and the day's own selection ask. */
  const betterKitFor = (dayIdx: number, e: ExerciseEntry): boolean =>
    EQUIPMENT_QUALITY_TIERS.has(equipmentTierFor(profile) ?? 'full_gym') && worseKitOnSession(e, pool, days[dayIdx].exercises.map(ex => ex.name))

  function findAccessorySlot(want: (p: BalancePattern) => boolean): { dayIdx: number; exIdx: number } | null {
    for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
      const exercises = days[dayIdx].exercises
      for (let exIdx = 0; exIdx < exercises.length; exIdx++) {
        const entry = findEntry(exercises[exIdx].name)
        if (!entry || entry.mechanics_tier === 'tier1_compound' || entry.mechanics_tier === 'primer') continue
        if (protectedNames.has(exercises[exIdx].name)) continue
        if (want(classifyForBalance(entry.movement_pattern))) return { dayIdx, exIdx }
      }
    }
    return null
  }

  function swap(dayIdx: number, exIdx: number, replacement: ExerciseEntry, reason: string): void {
    const oldName = days[dayIdx].exercises[exIdx].name
    trace.structure_adjusted.push({
      exercise: oldName, stage: 'structure',
      reason: `${reason} — swapped "${oldName}" for "${replacement.name}" on ${days[dayIdx].day}`,
    })
    weeklyUsed.delete(oldName)
    weeklyUsed.add(replacement.name)
    allSelectedNames.delete(oldName)
    allSelectedNames.add(replacement.name)
    days[dayIdx].exercises[exIdx] = rebuildExerciseForSwap(
      days[dayIdx].exercises[exIdx], replacement, experience, profile, pool, allSelectedNames, styleConfig,
    )
    // A COMPOUND THAT TAKES AN ISOLATION SLOT GOES IN WITH THE COMPOUNDS (30 Nov 2026): the slot keeps its place
    // otherwise, and an end-of-day face pull swapped for a press left the press after the laterals.
    days[dayIdx].exercises = withCompoundPlaced(days[dayIdx].exercises, exIdx, oldName)
  }

  // Final Generator round, Fix 2: when there's no accessory slot LEFT to
  // swap (every slot on every eligible day already carries the pattern
  // that's already in excess), swapping can't close the gap — the week
  // needs one more exercise, not a substitution. Builds a fresh Exercise
  // the same way the base-plan construction loop does (no movement_pattern/
  // tier/fatigue_cost — those are only added later, during periodization).
  function addExercise(dayIdx: number, entry: ExerciseEntry, reason: string): void {
    trace.structure_adjusted.push({
      exercise: entry.name, stage: 'structure',
      reason: `${reason} — added "${entry.name}" to ${days[dayIdx].day} (no swap candidate could close the gap)`,
    })
    weeklyUsed.add(entry.name)
    allSelectedNames.add(entry.name)
    const isPrimer = entry.mechanics_tier === 'primer'
    const intensity = isPrimer ? 'Light — movement prep' : experience.target_rpe
    const sr = assignSetsRepsFromConfig(entry, styleConfig, experience, getGoalPolicy(profile.fitness_goal || 'hypertrophy'), profile.session_duration_preference)
    const load = prescribeLoad(entry, profile, { targetRpeLabel: intensity, isFirstBlock: true, sets: sr.sets })
    const assistance = isPrimer ? null : prescribeAssistance(entry, profile, 1, false)
    days[dayIdx].exercises.push({
      id: entry.id,
      name: entry.name,
      sets: sr.sets,
      reps: sr.reps,
      rest: sr.rest,
      substitution: getSubstitution(entry, pool, allSelectedNames),
      intensity,
      prescription_type: entry.prescription_type,
      load_guidance: isPrimer ? 'Stay light and controlled. This is preparation, not a working set.' : (assistance ? assistanceGuidance(assistance) : loadGuidance(experience.load_guidance, entry, load.basis)),
      // A PRIMER THAT NEEDS A BELL GETS ITS NUMBER — Ashley's ruling,
      // 18 Sep 2026, and "kept light" is half the working weight since the
      // day after. `resolveLoadFields` carries the whole reason, and carries
      // it ONCE — the guidance and the intensity above stay the same on both
      // branches, which is the other half of that ruling.
      ...resolveLoadFields(entry, isPrimer, load),
      suggested_assistance_kg: assistance?.assistance_kg,
      assistance_ready_to_graduate: assistance?.ready_to_graduate,
    })
    // The week-support leg accessory is written LAST (see TrackSlot). An
    // exercise added here goes in front of it, not behind.
    const list = days[dayIdx].exercises
    const beforeIt = list.length >= 2 ? findEntry(list[list.length - 2].name) : undefined
    if (beforeIt && isWeekSupportLeg(days[dayIdx].focus, beforeIt) && !isWeekSupportLeg(days[dayIdx].focus, entry)) {
      const added = list.pop()!
      list.splice(list.length - 1, 0, added)
    }
    // A COMPOUND GOES IN WITH THE COMPOUNDS (23 Nov 2026, CSCS, mine; his Push & Press day). This pass runs after the
    // day's tier sort, so a press added to even out push and pull was written after the lateral raises and skull
    // crushers: a multi-joint lift done on shoulders and triceps that isolation had already tired, and labelled the
    // main lift. A compound added here sits after the day's last compound and before its first isolation, finisher,
    // trunk or carry move, never between a superset's two halves.
    const at = list.findIndex(e => e.name === entry.name)
    if (at !== -1) days[dayIdx].exercises = withCompoundPlaced(list, at)
  }

  // Mirror of addExercise — removes the weakest excess-pattern accessory
  // outright rather than trimming it toward a floor that can't fall any
  // further. Never removes a day's last exercise, and never a superset
  // partner (would orphan the label onto a pairing that no longer exists).
  function removeWeakestExercise(pattern: Exclude<BalancePattern, null>, reason: string): boolean {
    for (let dayIdx = days.length - 1; dayIdx >= 0; dayIdx--) {
      const exercises = days[dayIdx].exercises
      if (exercises.length <= 1) continue
      // NEVER BELOW THREE TRAINING EXERCISES (15 Nov 2026): the floor every cut keeps. Measured on the new 20-30
      // setting, where a day has no isolation slot to spare: this removal took bodyweight push days to two push-up
      // variations and nothing else. Another day carrying the pattern is tried instead.
      if (trainingSlotCount(exercises.map(ex => findEntry(ex.name))) <= 3) continue
      for (let exIdx = exercises.length - 1; exIdx >= 0; exIdx--) {
        const entry = findEntry(exercises[exIdx].name)
        if (!entry || entry.mechanics_tier === 'tier1_compound' || entry.mechanics_tier === 'primer') continue
        if (classifyForBalance(entry.movement_pattern) !== pattern) continue
        if (exercises[exIdx].superset_label) continue
        if (protectedNames.has(exercises[exIdx].name)) continue
        trace.structure_adjusted.push({
          exercise: exercises[exIdx].name, stage: 'structure',
          reason: `${reason} — removed "${exercises[exIdx].name}" from ${days[dayIdx].day}`,
        })
        weeklyUsed.delete(exercises[exIdx].name)
        allSelectedNames.delete(exercises[exIdx].name)
        exercises.splice(exIdx, 1)
        borrowAfterRemoval(dayIdx, pattern)
        return true
      }
    }
    return false
  }

  // A DAY THIS PASS MAKES THINNER BORROWS BEFORE ITS TIME GOES TO MOBILITY —
  // the selector's own rule (see borrowOne), applied to the one place a day
  // loses an exercise after selection. Measured 9 Oct 2026: a bodyweight chest
  // day had its second push-up removed here to balance the week and was left
  // at seven working sets with ten minutes of optional mobility, while a
  // plank and a shrug it could have taken sat in the pool. Never the pattern
  // just removed (that would undo the removal), never a tier-1, one per family.
  function borrowAfterRemoval(dayIdx: number, removed: Exclude<BalancePattern, null>): void {
    const track = TRACKS[days[dayIdx].focus as TrackFocus]
    if (!track?.borrow) return
    const families = dayFamilies(dayIdx)
    for (const source of track.borrow) {
      const candidate = pool.find(e =>
        ((source.groups?.includes(e.substitution_group) ?? false) || (source.patterns?.includes(e.movement_pattern) ?? false)) &&
        e.mechanics_tier !== 'primer' && e.mechanics_tier !== 'cardio' && e.mechanics_tier !== 'tier1_compound' &&
        classifyForBalance(e.movement_pattern) !== removed &&
        !families.has(getMovementFamily(e)) &&
        !days[dayIdx].exercises.some(ex => ex.name === e.name))
      if (!candidate) continue
      addExercise(dayIdx, candidate, 'borrowed in place of the exercise the weekly balance removed')
      return
    }
  }

  // --- Weekly pattern coverage: squat, hinge, horizontal/vertical push,
  // horizontal/vertical pull — each guaranteed >=1x/week where the
  // constrained pool has anything eligible at all. Six distinct checks, not
  // four collapsed ones (see CoveragePattern's doc comment above) — this is
  // the weekly-level backstop behind Fix 1's per-day slot guarantees.
  // A SMALL MOVE NEVER STANDS FOR A COMPOUND ONE (27 Dec 2026, the lead's CSCS ruling): a dumbbell pullover is filed with the pulldowns,
  // bends no elbow and had become three people's only vertical pull, in all four blocks. So a fly, a pullover or a
  // rear-delt raise covers its pattern only where nothing else he may do would.
  const compoundIn = new Set(pool.filter(isCompoundLift).map(e => classifyForCoverage(e.movement_pattern)))
  const covers = (e: ExerciseEntry): boolean => e.mechanics_tier !== 'tier3_isolation' || !compoundIn.has(classifyForCoverage(e.movement_pattern))
  const coveragePresent = new Set<CoveragePattern>()
  for (const day of days) {
    for (const ex of day.exercises) {
      const entry = findEntry(ex.name)
      const cov = entry && covers(entry) ? classifyForCoverage(entry.movement_pattern) : null
      if (cov) coveragePresent.add(cov)
    }
  }
  const lastOfItsPattern = (entry: ExerciseEntry): boolean => {
    const cov = classifyForCoverage(entry.movement_pattern)
    return cov != null && days.flatMap(d => d.exercises).filter(ex => { const e = findEntry(ex.name); return !!e && classifyForCoverage(e.movement_pattern) === cov }).length <= 1
  }
  const poolHasCoveragePattern = (pattern: CoveragePattern) =>
    pool.some(e => classifyForCoverage(e.movement_pattern) === pattern)

  for (const missing of COVERAGE_PATTERNS) {
    if (coveragePresent.has(missing)) continue
    // Equipment/injuries genuinely leave nothing of this pattern available —
    // nothing to add, and nothing worth flagging as a gap.
    if (!poolHasCoveragePattern(missing)) continue
    // A SECOND PLANE IS NOT FORCED INTO A 20-30 MINUTE WEEK (22 Nov 2026, the persona audit's C8b and C18; CSCS, mine).
    // Two sessions of 25 minutes cover squat, hinge, push, pull and trunk; an overhead press beside a bench press, or a
    // row beside a pulldown, is plane variety the week has no time for. Added, it put seven exercises into a 25-minute
    // Monday (46 minutes before the last time check); swapped in, an overhead press took a two-day week's carry and left
    // it pressing twice what it pulled. With the other plane already in the week, neither happens.
    const PLANE_TWIN: Partial<Record<CoveragePattern, CoveragePattern>> = { horizontal_push: 'vertical_push', vertical_push: 'horizontal_push', horizontal_pull: 'vertical_pull', vertical_pull: 'horizontal_pull' }
    const twin = PLANE_TWIN[missing]
    if (profile.session_duration_preference === '20-30' && twin && coveragePresent.has(twin)) continue

    // THE CONDITIONING DAY WHOSE INTERVALS CAME OUT HAS THE ROOM (25 Dec 2026, plans-to-nine wave 1; easyCardioOnly): its rounds
    // are a short steady block now, so the pattern the week lacks is added there, never swapped in for a lift the week
    // had (a two-day week had lost a carry, a lunge and eight sets to it).
    if (easyCardioOnly(profile)) {
      const di = days.findIndex((d, i) => d.focus === 'Conditioning & Core' && d.exercises.filter(ex => findEntry(ex.name)?.mechanics_tier !== 'primer').length < 5 && dayAllowsCoveragePattern(i, missing))
      const fits = (e: ExerciseEntry) => classifyForCoverage(e.movement_pattern) === missing && e.mechanics_tier !== 'tier1_compound' && e.mechanics_tier !== 'primer'
        && !dayFamilies(di).has(getMovementFamily(e)) && !dayForbidden(di).has(e.movement_pattern) && !weeklyUsed.has(e.name)
      // (One that takes a weight first: pike push-ups were added beside a kettlebell that could be pressed.)
      const add = di < 0 ? undefined : pool.find(e => fits(e) && covers(e) && isExternallyLoaded(e)) ?? pool.find(e => fits(e) && covers(e))
      if (add) {
        addExercise(di, add, `weekly pattern coverage missing '${missing}'`)
        coveragePresent.add(missing)
        protectedNames.add(add.name)
        continue
      }
    }

    // Sacrifice the weakest accessory slot: prefer a tier3 isolation slot,
    // scanning from the end of the week backward so the days built around
    // heavier/earlier tracks are disturbed last.
    let slot: { dayIdx: number; exIdx: number } | null = null
    // (Never a leg day's second leg movement: a Squat & Carry day had been left with one squat.)
    const legs = (di: number, without = -1) => legDayHolds(days[di].focus, days[di].exercises.filter((_, j) => j !== without).map(ex => findEntry(ex.name)).filter((e): e is ExerciseEntry => !!e))
    const takesLegs = (di: number, at: number) => legs(di) && !legs(di, at)
    for (let dayIdx = days.length - 1; dayIdx >= 0 && !slot; dayIdx--) {
      if (!dayAllowsCoveragePattern(dayIdx, missing)) continue
      const exercises = days[dayIdx].exercises
      for (let exIdx = exercises.length - 1; exIdx >= 0; exIdx--) {
        if (protectedNames.has(exercises[exIdx].name) || takesLegs(dayIdx, exIdx)) continue
        if (findEntry(exercises[exIdx].name)?.mechanics_tier === 'tier3_isolation') { slot = { dayIdx, exIdx }; break }
      }
    }
    if (!slot) {
      for (let dayIdx = days.length - 1; dayIdx >= 0 && !slot; dayIdx--) {
        if (!dayAllowsCoveragePattern(dayIdx, missing)) continue
        const exercises = days[dayIdx].exercises
        for (let exIdx = exercises.length - 1; exIdx >= 0; exIdx--) {
          if (protectedNames.has(exercises[exIdx].name) || takesLegs(dayIdx, exIdx)) continue
          const entry = findEntry(exercises[exIdx].name)
          // (Never the week's last exercise of another of the six: filling one hole had opened another, 25 Dec 2026: a
          // two-day no-kit week gave its only step-up away for an overhead push and trained no legs in front of the hips.)
          if (entry && entry.mechanics_tier !== 'tier1_compound' && entry.mechanics_tier !== 'primer' && !lastOfItsPattern(entry)) { slot = { dayIdx, exIdx }; break }
        }
      }
    }

    const usedFamilies = slot ? dayFamilies(slot.dayIdx) : null
    const forbidden = slot ? dayForbidden(slot.dayIdx) : null
    const eligible = (e: ExerciseEntry) =>
      classifyForCoverage(e.movement_pattern) === missing && covers(e) &&
      e.mechanics_tier !== 'tier1_compound' && e.mechanics_tier !== 'primer' &&
      !usedFamilies!.has(getMovementFamily(e)) &&
      !forbidden!.has(e.movement_pattern)
    // (One he can put weight on first: a kettlebell press, not pike push-ups; and never a pullover for a pulldown, see covers.)
    const usual = slot ? (pool.find(e => eligible(e) && !weeklyUsed.has(e.name)) ?? pool.find(eligible)) : null
    const replacement = usual && !isExternallyLoaded(usual) ? pool.find(e => eligible(e) && !weeklyUsed.has(e.name) && isExternallyLoaded(e) && !betterKitFor(slot!.dayIdx, e)) ?? usual : usual

    if (slot && replacement) {
      swap(slot.dayIdx, slot.exIdx, replacement, `weekly pattern coverage missing '${missing}'`)
      coveragePresent.add(missing)
      // This exercise IS the week's only source of `missing` right now —
      // protect it from the push:pull pass below, which runs after this
      // loop and would otherwise be free to remove the exact thing this
      // pass just added (observed: coverage adds a vertical press for
      // weekly coverage, then push:pull removes it two passes later
      // because it doesn't know that's the only vertical press in the
      // week).
      protectedNames.add(replacement.name)
      continue
    }

    // No swappable slot at all — every accessory slot on every eligible day
    // was either protected or absent. Previously this just gave up here,
    // silently: a profile with exactly ONE candidate for a pattern (a
    // constrained equipment/injury pool, e.g. Dumbbell Floor Press as the
    // only surviving horizontal_push for a shoulder injury on minimalist
    // equipment) got no attempt at all to place it, because the code only
    // ever tried to SWAP an existing slot, never to ADD one. Same Fix-2
    // authority the push:pull pass below already has: add a whole new
    // exercise instead of leaving the pattern absent. One candidate,
    // repeated every week, is worse variety than several — but it is far
    // better than the pattern being missing outright, which for an injured
    // profile can mean "no pressing in this plan at all" even though a
    // safe press exists.
    let addTarget = days.findIndex((_, i) => dayAllowsCoveragePattern(i, missing))
    let overriddenTrack = false
    if (addTarget === -1) {
      // Every day's TRACK forbids this pattern outright — observed for
      // injured/equipment-constrained pools where day-focus selection never
      // offered a track carrying this pattern at all (a shoulder injury
      // thinning the push-capable exercise pool means no day got assigned
      // "Push & Press", so EVERY day's template forbids horizontal_push,
      // not just some of them). The swap path above already respects track
      // identity for good reason (never plant a bench press on a day
      // labelled "Pull & Hinge") — but that guard assumes an alternative
      // day exists. When none does, honouring it means the pattern is
      // absent from the whole week even though a safe candidate exists in
      // the pool. A single candidate on an imperfectly-labelled day is
      // still a real, safe rep for the user; total absence is not better
      // structure, it is a worse plan wearing tidier labels. Last resort
      // only: falls through to the least-loaded day, family/duplicate
      // checks still apply.
      addTarget = days.reduce((best, _, i) => (days[i].exercises.length < days[best].exercises.length ? i : best), 0)
      overriddenTrack = true
    }
    const addCandidateBase = (e: ExerciseEntry) =>
      classifyForCoverage(e.movement_pattern) === missing && covers(e) &&
      !dayFamilies(addTarget).has(getMovementFamily(e)) &&
      (overriddenTrack || !dayForbidden(addTarget).has(e.movement_pattern)) &&
      !weeklyUsed.has(e.name)
    const addCandidate = pool.find(e => addCandidateBase(e) && e.mechanics_tier !== 'tier1_compound' && e.mechanics_tier !== 'primer')
    // Last resort within the last resort: some patterns (e.g. vertical_pull
    // on bodyweight-only equipment) have exactly one real candidate and it's
    // a tier1 compound lift (Pull-Ups) — the accessory-only exclusion above
    // exists to stop a second heavy compound crowding an already-built day,
    // but that reasoning doesn't apply when it's the ONLY way to place the
    // pattern at all. Same "repeated single candidate beats total absence"
    // call already made for the track-forbidden case above; primer is still
    // excluded (a warm-up movement was never meant to stand in as the week's
    // vertical_pull rep).
    const tier1Candidate = addCandidate ? null : pool.find(e => addCandidateBase(e) && e.mechanics_tier !== 'primer')
    const finalCandidate = addCandidate ?? tier1Candidate

    if (finalCandidate) {
      const usedTier1Fallback = !addCandidate && !!tier1Candidate
      addExercise(addTarget, finalCandidate, `weekly pattern coverage missing '${missing}'${overriddenTrack ? ' (no day track allows it — placed anyway rather than leaving it absent)' : ''}${usedTier1Fallback ? ' (only candidate is a tier1 compound lift — added anyway rather than leaving it absent)' : ''}`)
      coveragePresent.add(missing)
      protectedNames.add(finalCandidate.name)
    } else {
      trace.structure_adjusted.push({
        exercise: '(weekly pattern coverage)', stage: 'structure',
        reason: `'${missing}' pattern is available in the constrained pool but neither a swap nor an add could place it without a movement-family duplicate`,
      })
    }
  }

  // --- Legs trained >=2 days/week on 4+ day splits ---
  // A "leg day" here is any day carrying a real squat or hinge pattern in a
  // non-isolation role (tier1/tier2) — satisfied by the day's OWN main lift
  // or a tier2 accessory, not by calf raises. Reviews repeatedly cited
  // single-leg-day weeks even on 4-5 day splits with plenty of room
  // ("quads get one day... hamstrings get zero direct work").
  if (days.length >= 4) {
    const isLegDay = (dayIdx: number): boolean =>
      days[dayIdx].exercises.some(ex => {
        const entry = findEntry(ex.name)
        if (!entry) return false
        const cov = classifyForCoverage(entry.movement_pattern)
        return (cov === 'squat' || cov === 'hinge') && entry.mechanics_tier !== 'tier3_isolation'
      })
    const legDayCount = days.filter((_, i) => isLegDay(i)).length
    if (legDayCount < 2) {
      // Add a squat/hinge accessory to the strongest remaining non-leg day
      // rather than a random one — prefer a day whose track already allows
      // knee_dominant/hip_hinge (Full Body Power, Pull & Hinge's own hinge
      // slot already covers it, so this mainly matters for Push & Press /
      // Upper Pull & Core / Chest-Triceps-style days).
      let slot: { dayIdx: number; exIdx: number } | null = null
      for (let dayIdx = days.length - 1; dayIdx >= 0 && !slot; dayIdx--) {
        if (isLegDay(dayIdx)) continue
        if (!dayAllowsCoveragePattern(dayIdx, 'squat') && !dayAllowsCoveragePattern(dayIdx, 'hinge')) continue
        const exercises = days[dayIdx].exercises
        for (let exIdx = exercises.length - 1; exIdx >= 0; exIdx--) {
          if (protectedNames.has(exercises[exIdx].name)) continue
          if (findEntry(exercises[exIdx].name)?.mechanics_tier === 'tier3_isolation') { slot = { dayIdx, exIdx }; break }
        }
      }
      let placed = false
      if (slot) {
        const usedFamilies = dayFamilies(slot.dayIdx)
        const forbidden = dayForbidden(slot.dayIdx)
        const eligible = (e: ExerciseEntry) =>
          (classifyForCoverage(e.movement_pattern) === 'squat' || classifyForCoverage(e.movement_pattern) === 'hinge') &&
          e.mechanics_tier !== 'tier1_compound' && e.mechanics_tier !== 'primer' &&
          !usedFamilies.has(getMovementFamily(e)) &&
          !forbidden.has(e.movement_pattern)
        const replacement = pool.find(e => eligible(e) && !weeklyUsed.has(e.name)) ?? pool.find(eligible)
        if (replacement) {
          swap(slot.dayIdx, slot.exIdx, replacement, `legs trained on only ${legDayCount} day(s), need >=2 on a ${days.length}-day split`)
          protectedNames.add(replacement.name)
          placed = true
        }
      }
      if (!placed) {
        // Same Fix-2 fallback as the pattern-coverage loop above: no
        // swappable slot (or nothing eligible in it) previously meant just
        // giving up, even when a single squat/hinge candidate existed and
        // could have been ADDED as a new exercise instead.
        const addTarget = days.findIndex((_, i) =>
          !isLegDay(i) && (dayAllowsCoveragePattern(i, 'squat') || dayAllowsCoveragePattern(i, 'hinge')))
        const addCandidate = addTarget >= 0
          ? pool.find(e =>
              (classifyForCoverage(e.movement_pattern) === 'squat' || classifyForCoverage(e.movement_pattern) === 'hinge') &&
              e.mechanics_tier !== 'tier1_compound' && e.mechanics_tier !== 'primer' &&
              !dayFamilies(addTarget).has(getMovementFamily(e)) &&
              !dayForbidden(addTarget).has(e.movement_pattern) &&
              !weeklyUsed.has(e.name)
            )
          : undefined
        if (addTarget >= 0 && addCandidate) {
          addExercise(addTarget, addCandidate, `legs trained on only ${legDayCount} day(s), need >=2 on a ${days.length}-day split`)
          protectedNames.add(addCandidate.name)
        } else {
          trace.structure_adjusted.push({
            exercise: '(weekly leg-day coverage)', stage: 'structure',
            reason: `legs trained on only ${legDayCount} day(s) of ${days.length} — neither a swap nor an add could give a second leg exposure`,
          })
        }
      }
    }
  }

  // --- Weekly push:pull ratio ---
  // Set counts for tier2/tier3 accessories share the same base value across
  // every training style (see STYLE_CONFIGS), so exercise COUNT among
  // swap-eligible accessories is a reliable proxy for the SET-based ratio the
  // quality scorer actually checks — periodization's multipliers (applied
  // later, per mesocycle week) scale push and pull work by the same factor,
  // so whatever ratio is set here survives into every week.
  //
  // Band is asymmetric, not the naive 0.8-1.4/0.6-1.6 either direction: push
  // volume should never exceed pull (shoulder-health convention — external
  // rotation/rear delt work is chronically undertrained in generated
  // programs), but pull is allowed to run up to 1.5x push. Matches
  // enforceWeeklyPatternBalance's later per-week pass so both layers agree
  // on what "balanced" means. Raised from a 6-swap budget to 20 (Fix 2) —
  // with Fix 1's day-templates already guaranteeing pattern PRESENCE per
  // day, this pass now mainly closes residual volume gaps and should rarely
  // need many iterations; heavy firing here in dev logs is a template bug
  // signal, not expected steady-state behavior.
  const MAX_SWAPS = 20
  for (let attempt = 0; attempt < MAX_SWAPS; attempt++) {
    let pushCount = 0
    let pullCount = 0
    for (const day of days) {
      for (const ex of day.exercises) {
        const entry = findEntry(ex.name)
        if (!entry) continue
        const cls = classifyForBalance(entry.movement_pattern)
        if (cls === 'push') pushCount++
        if (cls === 'pull') pullCount++
      }
    }
    if (pushCount === 0 || pullCount === 0) break
    if (pushCount <= pullCount && pullCount <= pushCount * 1.5) break

    const excessIsPush = pushCount > pullCount
    const wantPattern = excessIsPush ? 'pull' : 'push'
    const excessPattern = excessIsPush ? 'push' : 'pull'
    // Only pull FROM (and swap INTO) a day whose track actually allows the
    // pattern we want to add — same reasoning as the weekly-coverage pass
    // above: the fix must not plant a push exercise on a Pull & Hinge day.
    const target = findAccessorySlot(p => p === excessPattern)
    const validTarget = target && dayAllowsPattern(target.dayIdx, wantPattern) ? target : null

    const usedFamilies = validTarget ? dayFamilies(validTarget.dayIdx) : null
    const forbidden = validTarget ? dayForbidden(validTarget.dayIdx) : null
    const eligible = (e: ExerciseEntry) =>
      classifyForBalance(e.movement_pattern) === wantPattern &&
      e.mechanics_tier !== 'tier1_compound' && e.mechanics_tier !== 'primer' &&
      !usedFamilies!.has(getMovementFamily(e)) &&
      !forbidden!.has(e.movement_pattern)
    const replacement = validTarget ? (pool.find(e => eligible(e) && !weeklyUsed.has(e.name)) ?? pool.find(eligible)) : null

    if (validTarget && replacement) {
      swap(validTarget.dayIdx, validTarget.exIdx, replacement, `push:pull exercise-count ratio ${(pushCount / pullCount).toFixed(2)}`)
      continue
    }

    // No swappable slot, or nothing in the pool to swap in — Fix 2's added
    // authority: add a whole new exercise instead of giving up. Falls back
    // to removing an excess-pattern exercise if there's genuinely nothing
    // in the pool to add either.
    const addTarget = days.findIndex((_, i) => dayAllowsPattern(i, wantPattern))
    const addCandidate = addTarget >= 0
      ? pool.find(e =>
          classifyForBalance(e.movement_pattern) === wantPattern &&
          e.mechanics_tier !== 'tier1_compound' && e.mechanics_tier !== 'primer' &&
          !dayFamilies(addTarget).has(getMovementFamily(e)) &&
          !dayForbidden(addTarget).has(e.movement_pattern) &&
          !weeklyUsed.has(e.name)
        )
      : undefined

    if (addTarget >= 0 && addCandidate) {
      addExercise(addTarget, addCandidate, `push:pull exercise-count ratio ${(pushCount / pullCount).toFixed(2)}`)
      continue
    }

    // WHERE ONE PRESS IS ALL THE POOL HOLDS, PULLING IS NOT REMOVED TO MATCH
    // IT — the same position enforceWeeklyPatternBalance takes on sets, for
    // the same reason (Ashley, 24 Sep 2026: "don't count it", over cutting
    // pulling to match; when pressing is what hurts, more pulling than
    // pressing is the prescription). Swapping a pull for a press and adding a
    // press, above, are still tried; only the removal is not.
    const onePressLeft = pool.filter(e => e.mechanics_tier !== 'primer' && classifyForBalance(e.movement_pattern) === 'push').length <= 1
    if (!(excessPattern === 'pull' && onePressLeft) &&
      removeWeakestExercise(excessPattern, `push:pull exercise-count ratio ${(pushCount / pullCount).toFixed(2)}`)) {
      continue
    }

    trace.structure_adjusted.push({
      exercise: '(weekly push:pull)', stage: 'structure',
      reason: `push:pull ratio ${(pushCount / pullCount).toFixed(2)} is outside the 1:1-1:1.5 band and no swap, add, or remove could correct it`,
    })
    break
  }

  // A DAY THAT REACHED ITS EXERCISE COUNT AND IS STILL THIN BORROWS TOO (18 Nov 2026, decided as a CSCS coach).
  //
  // The 9 Oct rule gives a day borrowed work "before its spare time is handed to optional mobility", and triggers on
  // a day that cannot reach its exercise COUNT. The count is sized for loaded work and its rests. With no kit the
  // same count is a much shorter session: MEASURED, a bodyweight beginner's Chest & Triceps day on a 30-45 plan was
  // two push-up variations and chair dips, seven working sets and 23 minutes, with a plank, a dead bug and a reverse
  // crunch sitting in the pool. It reached its count, so nothing was borrowed; the week's push:pull balance forbids
  // more pressing; and the day shipped seven minutes under the time asked for (the filler looked before the balance
  // pass then) or, once the filler looked after it, with fourteen minutes of optional mobility. The day-purpose gate
  // (P4) could not see the first state and went red on the second.
  //
  // So, last in this pass: a day of nine working sets or fewer that is ten minutes or more short of its budget takes
  // work until it is not, or until there is none to take. In order: the track's borrow list (each source once), then
  // one more of a pattern of its own; never a third movement of one pattern. Only work the push:pull and squat:hinge counts
  // do not see (core, arms, shoulders, traps, calves), so nothing this adds can be taken straight back by the
  // balance above or by the per-week set balance; never a tier-1; one movement per family; never a movement the week
  // already holds twice. BASIS: a session's main work is its training effect and optional mobility is not volume
  // (the house rule since 23 Sep); trunk and small-muscle work is what a coach adds to a short day, because it costs
  // little recovery and takes nothing from the next session's main lifts.
  const thinBudgetSeconds = getDurationBudgetSeconds(profile.session_duration_preference || '45-60')
  const weekAppearances = (name: string): number => days.reduce((n, d) => n + (d.exercises.some(ex => ex.name === name) ? 1 : 0), 0)

  // A SPARE PRESS BECOMES PULLING, AND A SPARE HINGE OR SQUAT BECOMES THE OTHER (23 Nov 2026, the persona audit's C18
  // and C13; CSCS, mine). The count balance above swaps, adds or removes; where a day holds two presses and only three
  // exercises (a two-day bodyweight week's Chest & Triceps day: wide push-ups, push-ups, a side plank) nothing could
  // move, and the week pushed twice what it pulled. And a two-day week's full-body day held a deadlift beside a
  // kettlebell deadlift with one-leg leg press as its only knee work: hamstrings four times the quads. A coach keeps the
  // session and changes the spare exercise. Read on SETS, as the audit and the weekly set balance read it: while pushing
  // is over 1.5x pulling, a day holding two presses swaps its later non-main one for pulling it may take (its own
  // pattern, or a group its track borrows, such as rear delts on a chest day), else for borrowed work neither count
  // sees (trunk, traps). While one side of the thigh is over 2.5x the other (eight sets or more, one-leg work half to
  // each), a day holding two of the heavy side swaps its later non-main one for the light side. Never the main lift,
  // never required work, never a family the day already holds; sets carried over, and every later pass sees it.
  {
    const workSets = (pred: (e: ExerciseEntry) => boolean) => days.reduce((n, d) => n + d.exercises.reduce((a, ex) => { const x = findEntry(ex.name); return a + (x && x.mechanics_tier !== 'primer' && pred(x) ? ex.sets : 0) }, 0), 0)
    const isPress = (e: ExerciseEntry) => classifyForBalance(e.movement_pattern) === 'push'
    const isPullE = (e: ExerciseEntry) => classifyForBalance(e.movement_pattern) === 'pull'
    const borrows = (dayIdx: number, e: ExerciseEntry) => (TRACKS[days[dayIdx].focus as TrackFocus]?.borrow ?? [])
      .some(b => (b.groups?.includes(e.substitution_group) ?? false) || (b.patterns?.includes(e.movement_pattern) ?? false))
    const fits = (dayIdx: number, e: ExerciseEntry) => e.mechanics_tier !== 'primer' && e.mechanics_tier !== 'cardio' && e.mechanics_tier !== 'tier1_compound'
      && !dayFamilies(dayIdx).has(getMovementFamily(e)) && weekAppearances(e.name) < WEEKLY_APPEARANCE_CAP
      && !days[dayIdx].exercises.some(ex => ex.name === e.name)
    const spareOf = (dayIdx: number, pred: (e: ExerciseEntry) => boolean): number | null => {
      const list = days[dayIdx].exercises
      const hits = list.map((ex, i) => ({ i, x: findEntry(ex.name), ex })).filter(t => !!t.x && t.x.mechanics_tier !== 'primer' && pred(t.x))
      if (hits.length < 2) return null
      const spare = [...hits].reverse().find(t => t.x!.mechanics_tier !== 'tier1_compound' && getVolumeRole(t.x!) !== 'main' && !protectedNames.has(t.ex.name) && !t.ex.superset_label)
      return spare?.i ?? null
    }
    for (let guard = 0; guard < 4 && workSets(isPullE) > 0 && workSets(isPress) > workSets(isPullE) * 1.5; guard++) {
      const pressSets = (i: number) => days[i].exercises.reduce((n, ex) => { const x = findEntry(ex.name); return n + (x && x.mechanics_tier !== 'primer' && isPress(x) ? ex.sets : 0) }, 0)
      let swapped = false
      for (const dayIdx of days.map((_, i) => i).sort((a, b) => pressSets(b) - pressSets(a))) {
        const exIdx = spareOf(dayIdx, isPress)
        if (exIdx == null) continue
        const forbidden = dayForbidden(dayIdx)
        const twoPerPattern = (e: ExerciseEntry) => days[dayIdx].exercises.filter(ex => findEntry(ex.name)?.movement_pattern === e.movement_pattern).length < 2
        const replacement = pool.find(e => fits(dayIdx, e) && isPullE(e) && (!forbidden.has(e.movement_pattern) || borrows(dayIdx, e)))
          ?? pool.find(e => fits(dayIdx, e) && classifyForBalance(e.movement_pattern) === null && borrows(dayIdx, e) && twoPerPattern(e))
        if (!replacement) continue
        swap(dayIdx, exIdx, replacement, 'the week pushed over 1.5x what it pulled, and this press was the day\'s second')
        swapped = true
        break
      }
      if (!swapped) break
    }
    const QUAD = new Set<string>(['knee_dominant', 'isolation_quad']), HAM = new Set<string>(['hip_hinge', 'isolation_hamstring'])
    const thigh = (side: Set<string>) => workSets(e => side.has(e.movement_pattern)) + workSets(e => e.movement_pattern === 'single_leg') / 2
    for (let guard = 0; guard < 4; guard++) {
      const q = thigh(QUAD), h = thigh(HAM)
      if (q + h < 8 || (q <= h * 2.5 && h <= q * 2.5)) break
      const [heavy, light] = q > h ? [QUAD, HAM] : [HAM, QUAD]
      let swapped = false
      for (let dayIdx = 0; dayIdx < days.length && !swapped; dayIdx++) {
        const exIdx = spareOf(dayIdx, e => heavy.has(e.movement_pattern))
        if (exIdx == null) continue
        const old = findEntry(days[dayIdx].exercises[exIdx].name)!
        const forbidden = dayForbidden(dayIdx)
        const ok = (e: ExerciseEntry) => fits(dayIdx, e) && light.has(e.movement_pattern) && !forbidden.has(e.movement_pattern)
        // Like for like: a compound for a compound, an isolation lift for an isolation lift.
        const replacement = pool.find(e => ok(e) && (e.mechanics_tier === 'tier3_isolation') === (old.mechanics_tier === 'tier3_isolation')) ?? pool.find(ok)
        if (!replacement) continue
        swap(dayIdx, exIdx, replacement, 'one side of the thigh was over 2.5x the other, and this was the day\'s second of that side')
        swapped = true
      }
      if (!swapped) break
    }
  }

  /** Knee rehab stays on days about legs (his 2 Nov ruling), whatever muscle it would feed. */
  const soreKnee = getFlaggedJoints(profile.injuries ?? []).has('knee') ? new Set(['knee']) : null
  const kneeRehabOff = (i: number, e: ExerciseEntry) => !!soreKnee && isIndicatedFor(e, soreKnee) && !isLegTrack(days[i].focus as TrackFocus)

  // EVERY BIG MUSCLE THE WEEK CAN REACH HAS WORK OF ITS OWN (26 Dec 2026, wave 2; the lead's CSCS design). Asked by movement
  // pattern alone, a week could hold a squat, a hinge, two presses and two pulls and still leave the hamstrings or the
  // shoulders at two sets: of 70 gaps traced, 41 had no direct exercise for the muscle at all. So a big muscle whose week
  // is short of its aim with no exercise of its own, or whose exercises at ordinary sets cannot reach its floor (weekly-volume.ts), gets one: in place
  // of a second exercise for a muscle that keeps eight sets without it, else beside the day's work where the clock, the set cap
  // and the length's exercise count allow, else (where the gap is more than the set or two the block's owner can add) in place of one whose muscle keeps its aim. Kept from here on (protectedNames); its weight, reps and rests come from the ordinary
  // road. Low recovery only ever changes an exercise, never adds one, and its high-recovery reference is left as it was.
  if (!buildingRecoveryReference && !isStartingOut(profile)) {
    const lowRecovery = effectiveRecoveryCapacity(profile) === 'low', length = profile.session_duration_preference || '45-60'
    const band = volumeBand(profile, liftingDayCount(days), directMuscles(pool)), setCap = sessionSetCap(profile, profile.training_experience || 'novice') ?? Infinity
    const lifting = days.map((_, i) => i).filter(i => days[i].exercises.length > 0 && TRACKS[days[i].focus as TrackFocus])
    /** The sets a slot will carry in a loading week, on the careful side: the main lift's own, else three (two on a short day). */
    const carries = (ex: Exercise, x: ExerciseEntry) => (slotRole(ex, x) === 'main' ? ex.sets : length === '20-30' ? 2 : 3)
    const rowsNow = () => lifting.flatMap(i => days[i].exercises.map((ex, at) => ({ i, at, ex, x: findEntry(ex.name)! }))).filter(t => !!t.x && Object.keys(muscleShare(t.x)).length > 0)
    const week = () => { const n = {} as Record<BigMuscle, number>; for (const m of BIG_MUSCLES) n[m] = 0
      for (const t of rowsNow()) for (const m of BIG_MUSCLES) n[m] += (muscleShare(t.x)[m] ?? 0) * carries(t.ex, t.x); return n }
    const cap = EXERCISE_CAP[length]?.[(profile.training_experience || 'novice') as 'beginner' | 'novice' | 'intermediate' | 'advanced'] ?? 10
    const working = (i: number) => days[i].exercises.filter(ex => { const x = findEntry(ex.name); return !!x && Object.keys(muscleShare(x)).length > 0 }).length
    const NAMED_SMALL: MovementPattern[] = ['isolation_bicep', 'isolation_tricep', 'isolation_calf']
    const planeOf = (x: ExerciseEntry) => (x.movement_pattern === 'single_leg' ? 'knee_dominant' : x.movement_pattern)
    const keepsPlane = (rows: { i: number; ex: Exercise; x: ExerciseEntry }[], t: { ex: Exercise; x: ExerciseEntry }) => {
      if (classifyForCoverage(t.x.movement_pattern) == null) return true
      const on = (all: typeof rows) => new Set(all.filter(o => planeOf(o.x) === planeOf(t.x)).map(o => o.i)).size
      return on(rows.filter(o => o.ex !== t.ex)) >= Math.min(2, on(rows))
        // (Nor its only version with a weight in it.)
        && (!isExternallyLoaded(t.x) || rows.some(o => o.ex !== t.ex && planeOf(o.x) === planeOf(t.x) && isExternallyLoaded(o.x)))
    }
    // TWO FULL-BODY DAYS THAT WERE A CHEST DAY AND A BACK DAY KEEP THEIR PULLING (26 Dec 2026): that pair rowed and pulled down on
    // both days, or on one where the session is short, and a first full-body draw could hold neither twice, or no pulldown
    // at all. The place comes from the day's overhead press where the other day has one, else its second leg exercise.
    const once = days.length <= 2 ? twoDaysOnceSplit(profile.fitness_goal, profile.workout_split_preference || 'ai_recommendation', profile.training_style || 'hybrid') : null
    if (once && lifting.length === 2) for (const plane of ['horizontal_pull', 'vertical_pull'] as MovementPattern[]) for (const i of [...lifting].reverse()) {
      const held = (k: number) => days[k].exercises.some(ex => { const x = findEntry(ex.name); return x?.movement_pattern === plane && x.mechanics_tier !== 'primer' && covers(x) })
      const short = length === '20-30' || length === '30-45' || once[0] !== 'Chest & Triceps'
      if (held(i) || (short && lifting.some(held))) continue
      const pick = [...pool].sort((a, b) => (isExternallyLoaded(b) ? 1 : 0) - (isExternallyLoaded(a) ? 1 : 0)).find(e => e.movement_pattern === plane && e.mechanics_tier !== 'primer' && covers(e) && !betterKitFor(i, e) && !dayFamilies(i).has(getMovementFamily(e)) && !weeklyUsed.has(e.name))
        // (Sore shoulders leave no pulldown: a second, different row holds its place, or a back trained eleven sets a week had six.)
        ?? (plane === 'vertical_pull' && !pool.some(e => e.movement_pattern === plane && e.mechanics_tier !== 'primer') ? pool.find(e => e.movement_pattern === 'horizontal_pull' && isExternallyLoaded(e) && e.mechanics_tier !== 'primer' && !weeklyUsed.has(e.name) && !days[i].exercises.some(ex => ex.name === e.name)) : undefined)
      if (!pick) continue
      const rows = rowsNow(), now = week(), here = rows.filter(t => t.i === i && slotRole(t.ex, t.x) !== 'main' && !t.ex.superset_label && t.x.mechanics_tier !== 'tier1_compound')
      const legsHere = rows.filter(t => t.i === i && (planeOf(t.x) === 'knee_dominant' || t.x.movement_pattern === 'hip_hinge'))
      // (The second squat of the day before its only hinge.)
      const twin = (t: { ex: Exercise; x: ExerciseEntry }) => (legsHere.some(o => o.ex !== t.ex && planeOf(o.x) === planeOf(t.x)) ? 1 : 0)
      const out = here.find(t => t.x.movement_pattern === 'vertical_push' && rows.some(o => o.i !== i && o.x.movement_pattern === 'vertical_push') && rows.some(o => o.i === i && o.x.movement_pattern === 'horizontal_push'))
        ?? [...here].reverse().sort((a, b) => twin(b) - twin(a)).find(t => legsHere.length > 1 && legsHere.includes(t) && legsHere.some(o => o !== t && (planeOf(o.x) === planeOf(t.x) || legsHere.length > 2 || short)) && (short ? rows.some(o => o.ex !== t.ex && planeOf(o.x) === planeOf(t.x)) : keepsPlane(rows, t)) || (legsHere.length > 2 && legsHere.includes(t) && rows.some(o => o.ex !== t.ex && planeOf(o.x) === planeOf(t.x))))
      if (!out || !short && BIG_MUSCLES.some(m => now[m] >= band.floor[m] && now[m] - (muscleShare(out.x)[m] ?? 0) * carries(out.ex, out.x) + (muscleShare(pick)[m] ?? 0) * 3 < band.floor[m])) continue
      ;(trace.volume_added ??= []).push(pick.name)
      swap(i, out.at, pick, `two full-body days ${short ? 'hold a row and a pulldown between them' : 'both row and pull down'}`)
      protectedNames.add(pick.name)
    }
    // A FULL-BODY WEEK OF TWO OR THREE DAYS TRAINS THE BACK OF THE THIGH AS WELL AS THE FRONT (28 Dec 2026, the paired mark; the
    // lead's CSCS rule: six or more hamstring sets where the pool allows). Each day's template is a squat or a hinge and then a
    // lunge, so a two-day week held three quad exercises and one hinge: under six hamstring sets on half of them. The day without
    // hamstring work gives its lunge (or a bridge, half as much, or a pullover beside a row) for a leg curl or a lighter hinge, while two quad exercises stay in the week;
    // else the work goes in beside it where the clock, the set cap and the count allow. Never a rehab move or a leg press (the week's heaviest leg work), nor a hinge a day from another, nor while pregnant.
    if (hamstringWork.on && lifting.length > 1 && lifting.length < 4 && !isPregnant(profile) && lifting.every(i => /^Full Body/.test(days[i].focus))) {
      const flaggedNow = getFlaggedJoints(profile.injuries ?? []), clear = flaggedNow.has('lower_back_axial') ? 2 : 1
      const direct = (i: number) => rowsNow().some(t => t.i === i && muscleShare(t.x).hamstrings === 1)
      const nextToHinge = (i: number) => lifting.some(j => { const gap = Math.abs(WEEK_ORDER.indexOf(days[j].day) - WEEK_ORDER.indexOf(days[i].day)); return j !== i && Math.min(gap, 7 - gap) <= clear && rowsNow().some(t => t.i === j && t.x.movement_pattern === 'hip_hinge') })
      for (const i of [...lifting].sort((a, b) => (direct(a) ? 1 : 0) - (direct(b) ? 1 : 0))) {
        const now = week()
        if (now.hamstrings >= FULL_BODY_HAMSTRING_SETS) break
        // (A curl first: the squat and the week's heavy hinge already load the back. A light hinge is never the day's first leg lift. The bell
        // from the floor is kept for the bar's place: taken here, a 60-year-old beginner's main hinge became a back extension machine.)
        const pick = pool.filter(e => muscleShare(e).hamstrings === 1 && e.name !== 'Kettlebell Deadlift' && e.mechanics_tier !== 'primer' && e.mechanics_tier !== 'tier1_compound' && !isRehabOnly(e) && !betterKitFor(i, e) && !weeklyUsed.has(e.name) && !dayFamilies(i).has(getMovementFamily(e)) && !(e.movement_pattern === 'hip_hinge' && (nextToHinge(i) || !rowsNow().some(t => t.i === i && ['knee_dominant', 'hip_hinge'].includes(t.x.movement_pattern)))))
          .sort((a, b) => (isExternallyLoaded(b) ? 1 : 0) - (isExternallyLoaded(a) ? 1 : 0) || (b.movement_pattern === 'isolation_hamstring' ? 1 : 0) - (a.movement_pattern === 'isolation_hamstring' ? 1 : 0))[0]
        if (!pick) continue
        const rows = rowsNow(), gives = (o: BigMuscle, t: { ex: Exercise; x: ExerciseEntry }) => now[o] - (muscleShare(t.x)[o] ?? 0) * carries(t.ex, t.x) + (muscleShare(pick)[o] ?? 0) * 3
        const out = [...rows].reverse().find(t => t.i === i && slotRole(t.ex, t.x) !== 'main' && t.x.mechanics_tier !== 'tier1_compound' && !protectedNames.has(t.ex.name) && !t.ex.superset_label && !isIndicatedFor(t.x, flaggedNow)
          && (['knee_dominant', 'single_leg'].includes(t.x.movement_pattern) ? categorize(t.x) !== 'leg_press' && rows.some(o => o.i === i && o.ex !== t.ex && ['knee_dominant', 'single_leg', 'hip_hinge'].includes(o.x.movement_pattern)) && rows.filter(o => o.ex !== t.ex && muscleShare(o.x).quads === 1).length >= 2
            : t.x.movement_pattern === 'hip_hinge' ? (muscleShare(t.x).hamstrings ?? 0) < 1 && rows.filter(o => o.ex !== t.ex && o.x.movement_pattern === 'hip_hinge').reduce((n, o) => n + o.ex.sets, 0) >= 3 // (never the week's hinging for a curl)
              : PADS_BACK.test(t.x.name) && rows.some(o => o.i === i && o.ex !== t.ex && muscleShare(o.x).back === 1) && gives('back', t) >= 6) && gives('glutes', t) >= Math.min(now.glutes, band.floor.glutes))
        const why = `${Math.round(now.hamstrings)} hamstring sets in a full-body week of ${lifting.length} days`
        if (out) swap(i, out.at, pick, why)
        else {
          const kept = [...days[i].exercises]
          if (lowRecovery || working(i) >= cap) continue
          addExercise(i, pick, why)
          if (estimateDaySeconds(days[i]) > thinBudgetSeconds || beginnerWorkingSets(days[i]) > setCap) { days[i].exercises = kept; trace.structure_adjusted.pop(); weeklyUsed.delete(pick.name); allSelectedNames.delete(pick.name); continue }
        }
        protectedNames.add(pick.name); (trace.volume_added ??= []).push(pick.name)
        hamstringWork.put = true
      }
    }
    // A MUSCLE PAST ITS CEILING GIVES UP WHOLE EXERCISES HERE, before the clock hands out sets (26 Dec 2026): five shoulder
    // moves at two sets each had kept the overhead press and the bench at two as well. A small move first, on the day that
    // trains it most, never the day's main lift, a movement's second day, or a neighbour's eighth set. Trunk work the same.
    for (const m of [...BIG_MUSCLES, 'core'] as MuscleGroup[]) for (let guard = 0; guard < 12; guard++) {
      // (At the sets he will really do: two an exercise on low recovery, and a beginner's day never more than its cap shared out.)
      const rows = rowsNow(), each = (t: { i: number; ex: Exercise; x: ExerciseEntry }) => Math.min(carries(t.ex, t.x), lowRecovery ? Math.max(2, t.ex.sets) : 9, Math.max(2, setCap / working(t.i)))
      const sets = (g: MuscleGroup, without?: Exercise) => rows.reduce((n, t) => n + (t.ex === without ? 0 : (muscleShare(t.x)[g] ?? 0) * each(t)), 0)
      // (Over by half an exercise is the block owner's to take off in sets.)
      if (sets(m) <= band.ceiling + 1.5) break
      const onDay = (i: number) => rows.filter(t => t.i === i).reduce((n, t) => n + (muscleShare(t.x)[m] ?? 0) * each(t), 0)
      // (Never a movement's heaviest work of the week while a lighter version of it stays: three loaded hinges had gone for a bodyweight one.)
      const worth = (t: { ex: Exercise; x: ExerciseEntry }) => (t.ex.suggested_load_kg ?? 0) * (isPerSideLoad(t.x) ? 2 : 1)
      const out = rows.filter(t => muscleShare(t.x)[m]! > 0 && (m === 'core' || classifyForCoverage(t.x.movement_pattern) == null || worth(t) === 0 || rows.some(o => o.ex !== t.ex && planeOf(o.x) === planeOf(t.x) && worth(o) >= worth(t))) && slotRole(t.ex, t.x) !== 'main' && slotRole(t.ex, t.x) !== 'conditioning' && t.x.mechanics_tier !== 'tier1_compound' && !protectedNames.has(t.ex.name) && (!t.ex.superset_label || m === 'core')
        && rows.filter(o => o.i === t.i).length > 4 && keepsPlane(rows, t)
        // (Trunk work, or a carry on a day not named for it, while two other days still brace or one other still carries: two for a fighter.)
        && (m !== 'core' || (t.x.movement_pattern === 'core' && new Set(rows.filter(o => o.ex !== t.ex && o.x.movement_pattern === 'core').map(o => o.i)).size >= 2)
          || (t.x.movement_pattern === 'carry' && !/Carry/.test(days[t.i].focus) && rows.filter(o => o.ex !== t.ex && o.x.movement_pattern === 'carry').length >= (profile.training_style === 'combat' ? COMBAT_CARRY_DAYS : 1)))
        && rows.some(o => o.ex !== t.ex && muscleShare(o.x)[m] === 1)
        && BIG_MUSCLES.every(o => o === m || !muscleShare(t.x)[o] || sets(o, t.ex) >= Math.min(sets(o), band.keep))
        && [dayHoldsDefiningWork, legDayHolds].every(holds => holds(days[t.i].focus, rows.filter(o => o.i === t.i && o.ex !== t.ex).map(o => o.x))))
        .sort((a, b) => muscleShare(b.x)[m]! - muscleShare(a.x)[m]! || (b.x.mechanics_tier === 'tier3_isolation' ? 1 : 0) - (a.x.mechanics_tier === 'tier3_isolation' ? 1 : 0) || (isExternallyLoaded(a.x) ? 1 : 0) - (isExternallyLoaded(b.x) ? 1 : 0) || onDay(b.i) - onDay(a.i) || b.at - a.at)[0]
      if (!out) break
      trace.structure_adjusted.push({ exercise: out.ex.name, stage: 'structure', reason: `${m} had ${Math.round(sets(m))} sets in the week, past its ${band.ceiling}: dropped "${out.ex.name}" from ${days[out.i].day}` })
      const label = out.ex.superset_label?.[0]
      days[out.i].exercises = days[out.i].exercises.filter(ex => ex !== out.ex)
      // A pair with one half gone is no pair.
      if (label && days[out.i].exercises.filter(ex => ex.superset_label?.[0] === label).length < 2) days[out.i].exercises = days[out.i].exercises.map(ex => (ex.superset_label?.[0] === label ? { ...ex, superset_label: undefined, rest: ex.rest === 'alternate' ? '60s' : ex.rest } : ex))
    }
    // NO MORE THAN TWO EXERCISES FOR ONE SMALL AREA ON A DAY (the lead's CSCS ruling, 26 Dec 2026): a third rear-delt move goes.
    for (const i of lifting) for (let guard = 0; guard < 4; guard++) {
      const seen = new Map<string, Exercise[]>()
      for (const ex of days[i].exercises) { const x = findEntry(ex.name); if (x?.mechanics_tier === 'tier3_isolation' && x.movement_pattern !== 'core') seen.set(x.substitution_group, [...(seen.get(x.substitution_group) ?? []), ex]) }
      const third = [...seen.values()].filter(l => l.length > 2).map(l => [...l].reverse().find(ex => !protectedNames.has(ex.name) && !ex.superset_label)).find(ex => !!ex)
      if (!third) break
      days[i].exercises = days[i].exercises.filter(ex => ex !== third)
    }
    const tried = new Set<BigMuscle>()
    for (let guard = 0; guard < 8; guard++) {
      const now = week()
      const ownWork = (m: BigMuscle) => rowsNow().some(t => muscleShare(t.x)[m] === 1)
      // (The glutes are the one muscle a coach is content to train through squats and hinges alone.)
      const m = BIG_MUSCLES.filter(x => !tried.has(x) && band.floor[x] > 0 && (now[x] < band.floor[x] || (x !== 'glutes' && now[x] < band.aim && !ownWork(x)))).sort((a, b) => now[a] - now[b])[0]
      if (!m) break
      tried.add(m)
      const trains = (i: number) => days[i].exercises.some(ex => { const x = findEntry(ex.name); return !!x && muscleShare(x)[m] === 1 })
      // (Never a leg compound on a day named for the shoulders, chest or arms alone: a leg curl or extension there.)
      const upperOnly = (i: number) => /^(Shoulders|Chest|Arms|Back)/.test(days[i].focus)
      const suits = (i: number, e: ExerciseEntry) => muscleShare(e)[m] === 1 && !kneeRehabOff(i, e) && !betterKitFor(i, e) && !(upperOnly(i) && ['quads', 'hamstrings', 'glutes'].includes(m) && e.mechanics_tier !== 'tier3_isolation') && e.mechanics_tier !== 'tier1_compound' && e.movement_pattern !== 'carry' && e.movement_pattern !== 'core'
        && !dayFamilies(i).has(getMovementFamily(e)) && !days[i].exercises.some(ex => ex.name === e.name)
        && days.reduce((n, d) => n + (d.exercises.some(ex => ex.name === e.name) ? 1 : 0), 0) < WEEKLY_APPEARANCE_CAP
      // A day its track allows; only a week of three days or fewer puts small work (an isolation lift) on any other.
      // The day whose own work it is comes first: a hinge goes on a leg or pulling day before a pressing one.
      const ownDay = (i: number, e: ExerciseEntry) => { const t = TRACKS[days[i].focus as TrackFocus]!; return [...t.primary_patterns, ...t.secondary_patterns].includes(e.movement_pattern) }
      // One he can put weight on before a floor version of it (a full-gym beginner's leg press had gone for a bodyweight good
      // morning), and one the week does not hold yet.
      const options = [...pool].filter(e => muscleShare(e)[m] === 1).sort((a, b) => (isExternallyLoaded(b) ? 1 : 0) - (isExternallyLoaded(a) ? 1 : 0) || (weeklyUsed.has(a.name) ? 1 : 0) - (weeklyUsed.has(b.name) ? 1 : 0))
      const pickFor = (i: number, how: 'own' | 'allowed' | 'any') => options.find(e => suits(i, e) && (how === 'any' ? e.mechanics_tier === 'tier3_isolation' : how === 'own' ? ownDay(i, e) : !dayForbidden(i).has(e.movement_pattern)))
      // Leg work on a day that already trains legs, before a pressing day with more time to spare.
      const LEGS: MovementPattern[] = ['knee_dominant', 'hip_hinge', 'single_leg'], legs = m === 'quads' || m === 'hamstrings' || m === 'glutes'
      const legDay = (i: number) => days[i].exercises.some(ex => { const x = findEntry(ex.name); return !!x && LEGS.includes(x.movement_pattern) && x.mechanics_tier !== 'primer' })
      const byNeed = [...lifting].sort((a, b) => (legs ? (legDay(b) ? 1 : 0) - (legDay(a) ? 1 : 0) : 0) || (trains(a) ? 1 : 0) - (trains(b) ? 1 : 0) || estimateDaySeconds(days[a]) - estimateDaySeconds(days[b]))
      const pushPull = (rows: { x: ExerciseEntry; sets: number }[]) => { const n = (c: BalancePattern) => rows.filter(r => classifyForBalance(r.x.movement_pattern) === c).reduce((a, r) => a + r.sets, 0); return n('push') > n('pull') * 1.5 }
      const swapHere = (least: number) => (i: number, pick: ExerciseEntry): boolean => {
        // (On low recovery an exercise ends at two or three sets, never three: counted at three, a novice's four leg exercises became two.)
        const low3 = (t: { ex: Exercise; x: ExerciseEntry }) => (lowRecovery ? Math.min(2.5, carries(t.ex, t.x)) : carries(t.ex, t.x)), real = (o: BigMuscle) => (lowRecovery ? rowsNow().reduce((n, t) => n + (muscleShare(t.x)[o] ?? 0) * low3(t), 0) : now[o])
        const rows = rowsNow(), base = rows.map(r => ({ x: r.x, sets: r.ex.sets }))
        const order = namedSlotOrder(days[i].focus, profile.training_style || 'hybrid'), named = (x: ExerciseEntry) => { const k = order.indexOf(x.movement_pattern); return k < 0 ? 99 : k }
        // (What the day does not name first, then its last-named work, as every time trim takes it.)
        const spare = [...rows].reverse().sort((a, b) => named(b.x) - named(a.x)).find(t => t.i === i && slotRole(t.ex, t.x) !== 'main' && slotRole(t.ex, t.x) !== 'conditioning' && t.x.mechanics_tier !== 'tier1_compound' && !protectedNames.has(t.ex.name) && !t.ex.superset_label
          // A second exercise for its muscle this week, and every muscle it helps stays at its aim (or where it was, if less) without it.
          && BIG_MUSCLES.every(o => !(muscleShare(t.x)[o]! > 0) || real(o) - muscleShare(t.x)[o]! * low3(t) + (muscleShare(pick)[o] ?? 0) * 3 >= Math.max(band.floor[o], least))
          && (classifyForCoverage(t.x.movement_pattern) == null || rows.some(o => o.ex !== t.ex && classifyForCoverage(o.x.movement_pattern) === classifyForCoverage(t.x.movement_pattern)))
          // ...and no movement the week held is lost, nor taken from its second day (an overhead press, a row, a squat).
          && keepsPlane(rows, t)
          // (A day named for the abs or the core keeps the two trunk moves it is named for.)
          && !(t.x.movement_pattern === 'core' && (rows.filter(o => o.x.movement_pattern === 'core').length <= 2 || (/Abs|Core/.test(days[i].focus) && rows.filter(o => o.i === i && o.x.movement_pattern === 'core').length <= 2))) && t.x.movement_pattern !== 'carry'
          && dayHoldsDefiningWork(days[i].focus, [...days[i].exercises.filter(o => o !== t.ex).map(o => findEntry(o.name)).filter((o): o is ExerciseEntry => !!o), pick])
          // (A pulling day keeps the curl its track names, a chest day its triceps move, a leg day its calf raise.)
          && !(NAMED_SMALL.includes(t.x.movement_pattern) && TRACKS[days[i].focus as TrackFocus]!.slots.some(sl => sl.tier === 'tier3_isolation' && sl.patterns.includes(t.x.movement_pattern)) && !rows.some(o => o.i === i && o.ex !== t.ex && o.x.movement_pattern === t.x.movement_pattern))
          && (pushPull(base) || !pushPull([...base.filter((_, k) => rows[k] !== t), { x: pick, sets: t.ex.sets }])))
        if (!spare) return false
        swap(i, spare.at, pick, `${m} had ${now[m]} sets in the week, and this was a second exercise for a muscle past its aim`)
        return true
      }
      const addHere = (i: number, pick: ExerciseEntry): boolean => {
        if (lowRecovery || working(i) >= cap) return false
        const rows = rowsNow().map(r => ({ x: r.x, sets: r.ex.sets }))
        if (!pushPull(rows) && pushPull([...rows, { x: pick, sets: 3 }])) return false
        const kept = [...days[i].exercises]
        addExercise(i, pick, `${m} had ${now[m]} sets in the week`)
        if (estimateDaySeconds(days[i]) <= thinBudgetSeconds && beginnerWorkingSets(days[i]) <= setCap) return true
        days[i].exercises = kept
        trace.structure_adjusted.pop()
        weeklyUsed.delete(pick.name); allSelectedNames.delete(pick.name)
        return false
      }
      let placed: ExerciseEntry | undefined
      for (const where of lifting.length < 4 ? ['own', 'allowed', 'any'] as const : ['own', 'allowed'] as const) for (const how of now[m] < band.floor[m] - 1.5 ? [swapHere(band.keep), addHere, swapHere(band.aim)] : now[m] < band.floor[m] ? [swapHere(band.keep), addHere] : [addHere]) for (const i of byNeed) { if (placed) break; const pick = pickFor(i, where); if (pick && how(i, pick)) placed = pick }
      if (placed) { protectedNames.add(placed.name); (trace.volume_added ??= []).push(placed.name); if (week()[m] < band.floor[m]) tried.delete(m) }
    }
  }

  // Before the thin-day step, so a short day's top-up sees the trunk work already there.
  // TRUNK WORK TWICE A WEEK (his "yes fix all four", 21 Nov 2026; CSCS, mine). On a three-day full-body week the core
  // slot is optional and the time budget took it on two days of three: a 40-year-old intermediate's only trunk work was
  // one woodchop a week. A coach gives trunk work at least twice a week (anti-extension, anti-rotation, carries count
  // as their own pattern and do not). It goes on the days with the fewest working sets, a stability move first (Pallof
  // press, bird dog, dead bug, side plank, plank), and it is REQUIRED from here, so no later time trim or the beginner
  // set cap takes it back: two sets of a trunk exercise cost about four minutes. Never past the week's ceiling of two
  // per day, never a movement the week already holds twice, and only from the person's own pool (injury, pregnancy and
  // age rules already applied).
  const CORE_FLOOR_PER_WEEK = 2
  const isCore = (name: string) => findEntry(name)?.movement_pattern === 'core'
  const coreCount = () => days.reduce((n, d) => n + d.exercises.filter(ex => isCore(ex.name)).length, 0)
  const STABILITY_FIRST = ['core_stability']
  const coreCandidates = [...pool.filter(e => e.movement_pattern === 'core' && STABILITY_FIRST.includes(e.substitution_group)),
    ...pool.filter(e => e.movement_pattern === 'core' && !STABILITY_FIRST.includes(e.substitution_group))]
    .filter(e => e.mechanics_tier !== 'primer')
  const trainingDays = days.map((d, i) => ({ d, i })).filter(x => x.d.exercises.length > 0 && TRACKS[x.d.focus as TrackFocus])
  const bySets = (x: { d: WorkoutDay }) => x.d.exercises.reduce((n, ex) => n + (findEntry(ex.name)?.mechanics_tier === 'primer' ? 0 : ex.sets), 0)
  for (const { i } of [...trainingDays].sort((a, b) => bySets(a) - bySets(b))) {
    if (coreCount() >= CORE_FLOOR_PER_WEEK) break
    if (days[i].exercises.some(ex => isCore(ex.name)) || dayForbidden(i).has('core')) continue
    const pick = coreCandidates.find(e => !dayFamilies(i).has(getMovementFamily(e)) && weekAppearances(e.name) < WEEKLY_APPEARANCE_CAP
      && !days.some(d => d.exercises.some(ex => ex.name === e.name)))
      ?? coreCandidates.find(e => !dayFamilies(i).has(getMovementFamily(e)) && weekAppearances(e.name) < WEEKLY_APPEARANCE_CAP)
    if (!pick) continue
    addExercise(i, pick, 'trunk work twice a week')
    protectedNames.add(pick.name)
  }
  // ...and the trunk work the week ALREADY had counts toward the two and is kept too: in a strength or power block the
  // longer rests cost time, and the trim took optional core it found (429 weeks of 24,576 under two, all heavy blocks).
  let protectedCore = days.reduce((n, d) => n + d.exercises.filter(ex => isCore(ex.name) && protectedNames.has(ex.name)).length, 0)
  for (const { d } of trainingDays) for (const ex of d.exercises) {
    if (protectedCore >= CORE_FLOOR_PER_WEEK) break
    if (isCore(ex.name) && !protectedNames.has(ex.name)) { protectedNames.add(ex.name); protectedCore++ }
  }

  // THE LAST PUSH (lastPushFor), on two days a week at most, on the pressing and full-body days first and not two days
  // running where the week allows. Beside the day's work where there is time; else in place of small arm, shoulder or calf
  // work, or a second trunk move; never in place of a leg, hinge, pulling or overhead lift. At least one day takes it.
  if (lastPush) {
    const suits = (i: number) => (/Push|Press|Chest|Shoulder/.test(days[i].focus) ? 0 : /Upper|Full Body/.test(days[i].focus) ? 1 : /Core|Abs/.test(days[i].focus) ? 2 : 3)
    const order = days.map((_, i) => i).filter(i => days[i].exercises.length > 0 && TRACKS[days[i].focus as TrackFocus]).sort((x, y) => suits(x) - suits(y) || bySets({ d: days[x] }) - bySets({ d: days[y] }))
    const has = new Set<number>(), setCap = sessionSetCap(profile, profile.training_experience)
    const nextTo = (i: number) => [...has].some(j => Math.abs(i - j) === 1)
    const SMALL = ['isolation_tricep', 'isolation_shoulder', 'isolation_bicep', 'isolation_calf', 'isolation_trap']
    const place = (i: number, force: boolean): boolean => {
      const kept = [...days[i].exercises]
      addExercise(i, lastPush, 'the week held no push his injuries allow')
      // (Nor past the session's set cap: a day already at it paid for the squeeze and its row out of the hinge and the step-ups,
      // with an hour to spare. That day passes it on.)
      const fits = () => (setCap == null || beginnerWorkingSets(days[i]) <= Math.max(setCap, beginnerWorkingSets({ ...days[i], exercises: kept })))
        && estimateDaySeconds(days[i]) <= Math.max(thinBudgetSeconds, estimateDaySeconds({ ...days[i], exercises: kept }))
      if (!fits()) {
        const list = days[i].exercises
        const spare = SMALL.map(p => list.findIndex(e => findEntry(e.name)?.movement_pattern === p && !e.superset_label && !protectedNames.has(e.name))).find(x => x >= 0)
          ?? list.findIndex((e, j) => findEntry(e.name)?.movement_pattern === 'core' && list.some((o, k) => k < j && findEntry(o.name)?.movement_pattern === 'core'))
        if (spare >= 0) days[i].exercises = list.filter((_, j) => j !== spare)
      }
      if (!fits() && !force) { days[i].exercises = kept; return false }
      has.add(i)
      return true
    }
    for (const spread of [true, false]) for (const i of order) if (has.size < 2 && !has.has(i) && !(spread && nextTo(i))) place(i, false)
    if (has.size === 0 && order.length > 0) place(order[0], true)
    protectedNames.add(lastPush.name)
  }

  // SPARE TIME IS NEVER LEG WORK ON A DAY NAMED FOR THE UPPER BODY, NOR A HINGE BESIDE ANOTHER HINGE DAY (27 Dec 2026, the lead's CSCS
  // ruling): a chest day had taken a hip machine and a back day a leg curl for muscles already past their aim, and a
  // third hinge had landed between two others. Only a muscle the week leaves short (`short`) may have such a day; the time
  // goes to a fourth set on the day's own work (the owner of the week's sets, step 5) or stays optional. The hinge days
  // are read round the end of the week, and a sore lower back wants a clear day more.
  const clearDays = getFlaggedJoints(profile.injuries ?? []).has('lower_back_axial') ? 2 : 1
  const spareLegsBarred = (i: number, e: ExerciseEntry, short: (m: MuscleGroup) => boolean): boolean => {
    const own = (['quads', 'hamstrings', 'glutes', 'calves'] as const).find(m => muscleShare(e)[m] === 1)
    if (UPPER_NAMED.has(days[i].focus as TrackFocus) && own && !short(own)) return true
    return e.movement_pattern === 'hip_hinge' && days.some((d, j) => { const gap = Math.abs(WEEK_ORDER.indexOf(d.day) - WEEK_ORDER.indexOf(days[i].day))
      return j !== i && Math.min(gap, 7 - gap) <= clearDays && d.exercises.some(ex => { const x = findEntry(ex.name); return x?.movement_pattern === 'hip_hinge' && x.mechanics_tier !== 'primer' }) })
  }

  for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
    const track = TRACKS[days[dayIdx].focus as TrackFocus]
    if (!track || days[dayIdx].exercises.length === 0) continue
    const isThin = (): boolean => {
      const workingSets = days[dayIdx].exercises.reduce((n, ex) => n + (findEntry(ex.name)?.mechanics_tier === 'primer' ? 0 : ex.sets), 0)
      return workingSets <= THIN_DAY_WORKING_SETS && thinBudgetSeconds - estimateDaySeconds(days[dayIdx]) >= THIN_DAY_SPARE_SECONDS
    }
    // (Never for a muscle the week already gives its fill: the raises just taken off came straight back.)
    const weekHolds = weekLedger(days), fillTo = volumeBand(profile, liftingDayCount(days), new Set()).ceiling
    const wanted = (e: ExerciseEntry) => buildingRecoveryReference || (Object.entries(muscleShare(e)) as [MuscleGroup, number][]).every(([g, n]) => n < 1 || weekHolds[g] + 3 <= fillTo)
    const takeable = (e: ExerciseEntry): boolean =>
      wanted(e) &&
      e.mechanics_tier !== 'primer' && e.mechanics_tier !== 'cardio' && e.mechanics_tier !== 'tier1_compound' &&
      classifyForBalance(e.movement_pattern) === null &&
      !dayForbidden(dayIdx).has(e.movement_pattern) &&
      !dayFamilies(dayIdx).has(getMovementFamily(e)) &&
      weekAppearances(e.name) < WEEKLY_APPEARANCE_CAP &&
      // Never a THIRD movement of one pattern on the day, whichever list it comes from (two triceps movements, not
      // four; two trunk movements, not three). Binds on 5 days of the 9,216-profile grid, all on the day's own list.
      days[dayIdx].exercises.filter(ex => { const x = findEntry(ex.name); return !!x && x.mechanics_tier !== 'primer' && x.movement_pattern === e.movement_pattern }).length < 2
    const ownPatterns = [...track.primary_patterns, ...track.secondary_patterns]
    const sources: ((e: ExerciseEntry) => boolean)[] = [
      ...(track.borrow ?? []).map(source => (e: ExerciseEntry) =>
        (source.groups?.includes(e.substitution_group) ?? false) || (source.patterns?.includes(e.movement_pattern) ?? false)),
      (e: ExerciseEntry) => ownPatterns.includes(e.movement_pattern),
    ]
    for (const matches of sources) {
      if (!isThin()) break
      const candidate = pool.find(e => matches(e) && takeable(e))
      if (candidate) addExercise(dayIdx, candidate, 'the day reached its exercise count and was still ten minutes short')
    }
    // SEVEN SETS OR FEWER ON A 45-MINUTE SETTING OR LONGER TAKES A HINGE, THEN A ROW, THEN TRUNK WORK (25 Dec 2026, the lead's
    // CSCS decision): the
    // lists above stop at trunk and small-muscle work, and a beginner with no kit and a sore elbow shipped a pull day of seven
    // sets beside most of an hour of optional mobility. A hip bridge or a good morning costs the next day nothing and is work.
    // The row only where the week's pulling is not already past its band.
    if (!isThin() || bySets({ d: days[dayIdx] }) > IDLE_DAY_WORKING_SETS || thinBudgetSeconds < 45 * 60) continue
    const pushSets = () => days.reduce((n, d) => n + d.exercises.reduce((m, ex) => m + (classifyForBalance(findEntry(ex.name)?.movement_pattern ?? 'core') === 'push' ? ex.sets : 0), 0), 0)
    const pullSets = () => days.reduce((n, d) => n + d.exercises.reduce((m, ex) => m + (classifyForBalance(findEntry(ex.name)?.movement_pattern ?? 'core') === 'pull' ? ex.sets : 0), 0), 0)
    for (const pattern of ['hip_hinge', 'horizontal_pull', 'core'] as const) {
      if (!isThin() || (pattern === 'horizontal_pull' && pullSets() + 3 > pushSets() * 1.5)) continue
      const twice = days[dayIdx].exercises.filter(ex => { const x = findEntry(ex.name); return x?.movement_pattern === pattern && x.mechanics_tier !== 'primer' }).length >= 2
      const extra = twice ? undefined : pool.find(e => e.movement_pattern === pattern && (pattern === 'core' ? e.mechanics_tier !== 'primer' : e.mechanics_tier === 'tier2_compound') && !dayFamilies(dayIdx).has(getMovementFamily(e)) && weekAppearances(e.name) < WEEKLY_APPEARANCE_CAP
        && !spareLegsBarred(dayIdx, e, m => weekLedger(days)[m] < volumeBand(profile, liftingDayCount(days), new Set()).aim))
      if (extra) addExercise(dayIdx, extra, 'the day held seven sets or fewer on a session of 45 minutes or more')
    }
  }

  // A DAY THAT LOADS THE KNEE GETS THE KNEE'S REHAB (22 Nov 2026, the persona audit's C16; CSCS, mine). His 2 Nov ruling puts
  // knee rehab on leg days only, and the day's name decided it; a two-day split's Chest & Triceps day then took the week's
  // squat pattern from the coverage pass above (a leg press) and no day of the week carried the knee drill, in six knee
  // plans. A day that loads the knee is a leg day for the knee: the drill goes straight after the warm-up primer, as the
  // generator places it on any leg day. Built here, in the base week, so every week of the plan carries the same drill.
  if (getFlaggedJoints(profile.injuries ?? []).has('knee')) {
    const KNEE_LOADING = ['knee_dominant', 'single_leg', 'isolation_quad', 'lunge']
    const knee = new Set(['knee'])
    for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
      const list = days[dayIdx].exercises
      const entries = list.map(ex => findEntry(ex.name))
      if (!entries.some(e => !!e && e.mechanics_tier !== 'primer' && KNEE_LOADING.includes(e.movement_pattern))) continue
      if (entries.some(e => !!e && isIndicatedFor(e, knee))) continue
      const families = dayFamilies(dayIdx)
      const drill = pickRehabMovement(pool.filter(e => !families.has(getMovementFamily(e))), knee, weeklyUsed)
      if (!drill) continue
      addExercise(dayIdx, drill, 'the day loads the knee and carried no knee rehab')
      protectedNames.add(drill.name)
      const added = list.findIndex(ex => ex.name === drill.name)
      const after = list.findIndex(ex => findEntry(ex.name)?.mechanics_tier !== 'primer' || ex.name === drill.name)
      if (added > after && after >= 0) list.splice(after, 0, ...list.splice(added, 1))
    }
  }

  // SPARE TIME IS WORK FIRST (26 Dec 2026, wave 2; the lead's CSCS ruling). Once no muscle was given more than its ceiling, days of an
  // hour or more shipped well short of the time he set aside and the gap went to optional mobility, beside arms on five sets
  // a week and calves on none. So a day short of its own minimum takes whole exercises at three sets, inside the length's
  // exercise count, the session's set cap and its clock: a big muscle still under its aim first, then direct arm and calf
  // work, the least trained first. Never on low recovery, nor in the week a low-recovery one is weighed against.
  const length = profile.session_duration_preference || '45-60'
  if (!buildingRecoveryReference && !isStartingOut(profile) && length !== '20-30' && effectiveRecoveryCapacity(profile) !== 'low') {
    const lifting = days.map((_, i) => i).filter(i => days[i].exercises.length > 0 && TRACKS[days[i].focus as TrackFocus] && days[i].focus !== 'Conditioning & Core')
    const band = volumeBand(profile, liftingDayCount(days), directMuscles(pool)), setCap = sessionSetCap(profile, profile.training_experience || 'novice') ?? Infinity
    const cap = EXERCISE_CAP[length]?.[(profile.training_experience || 'novice') as 'beginner' | 'novice' | 'intermediate' | 'advanced'] ?? 10
    /** The day at the sets a loading week gives it: three an exercise, the main lift its own, and a compound's fourth where its muscle has room for it (what the clock's own top-up buys, and it buys that first). */
    const atThree = (ex: Exercise): Exercise => { const x = findEntry(ex.name); return x && Object.keys(muscleShare(x)).length > 0 && ex.sets < 3 ? { ...ex, sets: 3 } : ex }
    const threes = weekLedger(days.map(d => ({ exercises: d.exercises.map(atThree) })))
    const loaded = (d: WorkoutDay): WorkoutDay => ({ ...d, exercises: d.exercises.map(ex => { const x = findEntry(ex.name), at = atThree(ex)
      return at.sets === 3 && x?.mechanics_tier === 'tier2_compound' && x.movement_pattern !== 'carry' && (Object.keys(muscleShare(x)) as MuscleGroup[]).every(m => threes[m] <= band.ceiling * 0.7) ? { ...at, sets: 4 } : at }) })
    const rows = (i: number) => days[i].exercises.map(ex => findEntry(ex.name)).filter((x): x is ExerciseEntry => !!x && Object.keys(muscleShare(x)).length > 0)
    const SMALL: MuscleGroup[] = ['biceps', 'triceps', 'calves'], full = new Set<number>()
    for (let guard = 0; guard < 24; guard++) {
      const i = lifting.filter(k => !full.has(k)).map(k => ({ k, s: estimateDaySeconds(loaded(days[k])) })).filter(t => t.s < getSessionMinimumSeconds(length)).sort((a, b) => a.s - b.s)[0]?.k
      if (i == null) break
      const now = weekLedger(days.map(loaded)), t = TRACKS[days[i].focus as TrackFocus]!, own = [...t.primary_patterns, ...t.secondary_patterns]
      const reach = BIG_MUSCLES.filter(m => band.floor[m] > 0), low = (list: readonly MuscleGroup[], to: number) => list.filter(m => now[m] < to).sort((a, b) => now[a] - now[b])
      // (...and with both fed, the least trained of them all but the calves, short of the ceiling.)
      const wants = [...low(reach, band.aim), ...low(SMALL, SMALL_MUSCLE_AIM), ...low([...reach, 'biceps', 'triceps'], band.ceiling * 0.8)]
      const pushPullOk = (e: ExerciseEntry) => { const n = (ps: string[]) => days.reduce((a, d) => a + d.exercises.reduce((b, ex) => { const x = findEntry(ex.name); return b + (x && x.mechanics_tier !== 'primer' && ps.includes(x.movement_pattern) ? Math.max(3, ex.sets) : 0) }, 0), 0)
        const c = classifyForBalance(e.movement_pattern), push = n(['horizontal_push', 'vertical_push']), pull = n(['horizontal_pull', 'vertical_pull'])
        return c === 'push' ? push + 3 <= pull : c === 'pull' ? pull + 3 <= push * 1.5 : true }
      const fits = (e: ExerciseEntry) => e.mechanics_tier !== 'primer' && e.mechanics_tier !== 'cardio' && e.mechanics_tier !== 'tier1_compound' && e.movement_pattern !== 'carry' && e.movement_pattern !== 'core'
        // (A Shoulders day has its one light leg move: a second is a leg day by another name.)
        && !isWeekSupportLeg(days[i].focus, e) && !kneeRehabOff(i, e) && !betterKitFor(i, e)
        && !spareLegsBarred(i, e, m => now[m] < band.floor[m as BigMuscle])
        && !dayForbidden(i).has(e.movement_pattern) && !dayFamilies(i).has(getMovementFamily(e)) && weekAppearances(e.name) < WEEKLY_APPEARANCE_CAP && pushPullOk(e)
        && (Object.entries(muscleShare(e)) as [MuscleGroup, number][]).every(([g, n]) => now[g] + n * 3 <= band.ceiling)
        && rows(i).filter(x => x.substitution_group === e.substitution_group).length < 2
        // (Nor a third move for the arms or the calves by another name: dips beside a kickback and an extension.)
        && SMALL.every(m => muscleShare(e)[m] !== 1 || rows(i).filter(x => muscleShare(x)[m] === 1).length < 2)
      // (A muscle the day does not train yet first: two calf raises on one day and none on the next is the worse week.)
      const onDay = (m: MuscleGroup) => (rows(i).some(x => muscleShare(x)[m] === 1) ? 1 : 0)
      const pick = working(i) ? [...wants.filter(m => !onDay(m)), ...wants].flatMap(m => { const all = pool.filter(e => muscleShare(e)[m] === 1 && fits(e)).sort((a, b) => (own.includes(b.movement_pattern) ? 1 : 0) - (own.includes(a.movement_pattern) ? 1 : 0) || (isExternallyLoaded(b) ? 1 : 0) - (isExternallyLoaded(a) ? 1 : 0) || weekAppearances(a.name) - weekAppearances(b.name)); return all.slice(0, 1) })[0] : undefined
      if (!pick) { full.add(i); continue }
      const kept = [...days[i].exercises]
      addExercise(i, pick, 'the day was short of the time he set aside, and this muscle had the least of the week')
      days[i].exercises = days[i].exercises.map(ex => (ex.name === pick.name ? { ...ex, spare_work: true } : ex))
      const day = loaded(days[i]), sizes = lifting.map(k => beginnerWorkingSets(loaded(days[k])))
      // (Nor where it would make one day of the week the big one: the time stays optional.)
      const piles = !spareWorkFits({ sets: beginnerWorkingSets(day), legs: legSets(day) }, sizes, isLegWork(pick))
      if (piles || estimateDaySeconds(day) > thinBudgetSeconds || beginnerWorkingSets(day) > setCap) { days[i].exercises = kept; trace.structure_adjusted.pop(); full.add(i) }
    }
    function working(i: number): boolean { return rows(i).length < cap }
  }
  // THE LEG MOVE A SHOULDERS DAY BORROWS IS WRITTEN LAST, after everything the day is named for, whatever joined the day since.
  for (const d of days) {
    const borrowed = d.exercises.filter(ex => { const x = findEntry(ex.name); return !!x && !ex.superset_label && x.mechanics_tier !== 'primer' && isWeekSupportLeg(d.focus, x) })
    if (borrowed.length > 0) d.exercises = [...d.exercises.filter(ex => !borrowed.includes(ex)), ...borrowed]
  }
}

// No @types/node global in this project (it's a Vite/browser app that also
// runs under plain tsx for scripts) — reach through globalThis rather than
// referencing `process` directly so this compiles in both contexts without
// pulling in Node's type definitions project-wide.
/**
 * DEV ONLY, IN BOTH RUNTIMES. The NODE_ENV half alone was silently true in the
 * shipped browser bundle: Vite defines no `process`, so `process?.env?.NODE_ENV`
 * is undefined and `undefined !== 'production'` passes. That only ever spilled
 * a few lines per plan generation, which is why nobody noticed; from 13 Sep
 * 2026 this pass also runs on every edit, so it would have become chatter on a
 * user's console. `import.meta.env.PROD` is Vite's own answer and is undefined
 * under tsx, where NODE_ENV still governs — the same dual-context resolution
 * supabase.ts already needed.
 */
const BALANCE_DEV_LOGGING =
  (import.meta as unknown as { env?: { PROD?: boolean } }).env?.PROD !== true
  && (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env?.NODE_ENV !== 'production'

function logWeeklyBalanceDecision(message: string): void {
  if (BALANCE_DEV_LOGGING) console.debug(`[weekly-pattern-balance] ${message}`)
}

/**
 * Final per-week structural check — runs on the ACTUALLY SHIPPED week, after
 * periodization, weekly accessory rotation, and duration-budget trimming.
 * balanceWeeklyStructure (above) only ever runs once, on the base
 * unperiodized template; a review round found set-count imbalances that
 * survived it anyway ("4 sets of pushing against 20 sets of pulling") —
 * duration-budget trimming and phase/goal set multipliers run AFTER that
 * pass and can each independently reshape how many SETS land on each
 * pattern, with nothing re-checking the aggregate once they're done.
 *
 * Deliberately does NOT swap exercise identities the way
 * balanceWeeklyStructure does — a swap this late would need a fresh,
 * periodization-aware load/rep rebuild (this week might be week 3 of a
 * ramping block) that rebuildExerciseForSwap doesn't do; it always
 * re-prescribes as if it were a first-block estimate. Nudging existing
 * SET COUNTS within each exercise's already-established role floor/ceiling
 * is cheap, safe, and never touches load or reps.
 *
 * Target band is asymmetric, not the naive 0.8-1.4 either direction: push
 * volume should never exceed pull (shoulder-health convention — external
 * rotation/rear delt work is chronically undertrained in generated
 * programs), but pull is allowed to run up to 1.5x push before it's
 * flagged as its own imbalance.
 */
/**
 * True where this person's equipment and injuries leave ONE pressing exercise
 * or none. The scorer has read exactly this since Ashley's 24 Sep 2026 ruling
 * (a pull-heavy week is not a flaw when the injuries left one press — "don't
 * count it", chosen over keeping the flag AND over cutting pulling to match).
 * One definition, here, so the generator and the scorer cannot disagree about
 * which weeks it covers.
 */
export function pullHeavyIsPrescribed(profile: UserProfile, exclusions: string[] = []): boolean {
  // (Asked of the plan's own pool: a press held back on day one is still a press he will do, in an easier version. The
  // push-up on the fists is not counted: it is there because the injuries left almost nothing to press.)
  const presses = getConstrainedPool(profile, exclusions, { template: true }).filter(e =>
    e.mechanics_tier !== 'primer' && !DAY_ONE_VERSIONS.has(e.name) && (e.movement_pattern === 'horizontal_push' || e.movement_pattern === 'vertical_push'))
  return presses.length <= 1
}

function enforceWeeklyPatternBalance(
  days: WorkoutDay[],
  /**
   * `keepPulling`: never trim a pulling (or back) set to chase the ratio.
   * Passed where pullHeavyIsPrescribed — decided as a CSCS coach, 9 Oct 2026.
   * This pass was written to stop a week pulling far more than it presses,
   * and where pressing is available that is right. Where an injury has left
   * one press it did the thing her 24 Sep ruling rejected: cut the pulling to
   * match. Measured on the tester's own plan (Minimalist, shoulder flag): the
   * back day's only row was trimmed to two sets to "balance" a four-set floor
   * press. When pressing is what hurts, more pulling than pressing is the
   * prescription. Bumping a press UP is still allowed; only the cut is not.
   */
  opts: { keepPulling?: boolean } = {},
): void {
  const trainingDays = days.filter(d => d.exercises.length > 0)
  // NEVER TOP UP WHAT WAS SWAPPED AWAY (15 Nov 2026, CSCS; the coeliac nurse, sore shoulder): she swapped out a floor
  // press and the card offered "I'll also add 2 sets of floor press on Wednesday", because both bumps below take the
  // first press they find. A swapped slot keeps the name it replaced (`swapped_for`), so any exercise this week was
  // swapped AWAY from is never given more sets anywhere in it. Trimming it is still allowed: less of it is no harm.
  const swappedAway = new Set(
    days.flatMap(d => d.exercises.map(ex => ex.swapped_for?.toLowerCase()).filter((n): n is string => !!n)),
  )

  // A WARM-UP DRILL IS NOT A WORKING SET (the testers' S2 #5 and the lead's review, 4 Dec 2026): both counts leave the
  // drills out, as the edit's balance sentence does (session-balance-cost.ts), so the two can never disagree.
  const isDrill = (ex: { name: string; tier?: string | null }) => ex.tier === 'tier_0_primer' || findEntry(ex.name)?.mechanics_tier === 'primer'
  function patternSetTotal(pattern: 'push' | 'pull'): number {
    let total = 0
    for (const day of trainingDays) {
      for (const ex of day.exercises) {
        if (isDrill(ex)) continue
        const entry = findEntry(ex.name)
        if (entry && classifyForBalance(entry.movement_pattern) === pattern) total += ex.sets
      }
    }
    return total
  }

  // Only accessory/isolation slots are nudged — main lifts are governed by
  // the phase's own set-count logic and enforceSetHierarchy elsewhere, and
  // nudging one to fix a pattern ratio would fight that. A same-day ceiling
  // (that day's own main lift's set count, if it has one) is respected on
  // the way up so a nudge can't invert the main >= accessory hierarchy
  // enforceSetHierarchy establishes.
  function findAdjustable(pattern: 'push' | 'pull', direction: 'up' | 'down'): Exercise | null {
    // (What he added himself gives only when nothing else can: 28 Dec 2026, the second review.)
    let his: Exercise | null = null
    // HEAVIEST DAY GIVES, LIGHTEST DAY TAKES (22 Nov 2026, the persona audit's C15): walked in calendar order, every trim
    // landed on the week's first push day and every bump on its first pull day, which made 1,272 of 3,393 uneven weeks
    // (a Push & Press day cut from 14 to 10 sets beside a 16-set Pull & Hinge). A coach evens the week as he balances it.
    const daySets = (d: WorkoutDay) => d.exercises.reduce((n, e) => n + (findEntry(e.name)?.mechanics_tier === 'primer' ? 0 : (e.sets ?? 0)), 0)
    const ordered = [...trainingDays].sort((a, b) => direction === 'down' ? daySets(b) - daySets(a) : daySets(a) - daySets(b))
    for (const day of ordered) {
      const dayMainSets = Math.max(
        0,
        ...day.exercises
          .map(ex => (findEntry(ex.name) ? slotRole(ex, findEntry(ex.name)!) : null) === 'main' ? ex.sets : -1)
      )
      for (const ex of day.exercises) {
        const entry = findEntry(ex.name)
        if (!entry || classifyForBalance(entry.movement_pattern) !== pattern) continue
        const role = slotRole(ex, entry)
        if (role !== 'accessory' && role !== 'isolation') continue
        const ceiling = getRoleSetCeiling(role, false)
        const floor = getRoleSetFloor(role)
        if (direction === 'up' && swappedAway.has(ex.name.toLowerCase())) continue
        if (direction === 'up' && ex.sets < ceiling && (dayMainSets === 0 || ex.sets + 1 <= dayMainSets)) return ex
        if (direction === 'down' && ex.sets > floor) { if (!ex.added_by_person) return ex; else his ??= ex }
      }
    }
    return his
  }

  // Raised from 4 (Calibration round) -- +-4 sets could never close the
  // 3:1-4:1 push:pull ratios reviews kept citing. +-20 sets is enough
  // headroom for any realistic weekly gap; Fix 1's day-templates should
  // mean this rarely needs more than a couple of nudges in practice now.
  const MAX_ADJUSTMENTS = 20
  for (let i = 0; i < MAX_ADJUSTMENTS; i++) {
    const pushSets = patternSetTotal('push')
    const pullSets = patternSetTotal('pull')
    if (pushSets === 0 || pullSets === 0) break
    if (pushSets <= pullSets && pullSets <= pushSets * 1.5) break

    const pushIsExcess = pushSets > pullSets
    const bumpTarget = findAdjustable(pushIsExcess ? 'pull' : 'push', 'up')
    if (bumpTarget) {
      bumpTarget.sets += 1
      logWeeklyBalanceDecision(`push:${pushSets} pull:${pullSets} sets — bumped "${bumpTarget.name}" to ${bumpTarget.sets} sets`)
      continue
    }
    const trimTarget = !pushIsExcess && opts.keepPulling ? null : findAdjustable(pushIsExcess ? 'push' : 'pull', 'down')
    if (trimTarget) {
      trimTarget.sets -= 1
      logWeeklyBalanceDecision(`push:${pushSets} pull:${pullSets} sets — trimmed "${trimTarget.name}" to ${trimTarget.sets} sets`)
      continue
    }
    logWeeklyBalanceDecision(`push:${pushSets} pull:${pullSets} sets is outside the 1:1-1:1.5 band but no adjustable accessory/isolation slot remains`)
    break
  }

  // -------------------------------------------------------------------
  // CHEST AGAINST BACK — Ashley's ruling, 2 Sep 2026.
  //
  // The pass above balances PATTERNS (push sets vs pull sets) and gets that
  // right. But a push set is split across chest, shoulders and triceps, while
  // a pull set concentrates on back and biceps — and back picks up more on
  // top, from rows and pulldowns on its own day plus warm-up pulls and
  // deadlift-adjacent work elsewhere. So push:pull can sit perfectly inside
  // its band while the MUSCLES underneath are lopsided.
  //
  // Measured across the 9,216-plan grid before this existed: chest averaged
  // 8.2 hard sets a week against back's 12.2, and chest was under ten sets in
  // 72.1% of weeks against back's 43.7%. Confirmed on a live week rather than
  // trusted from the aggregate — an intermediate full-gym bodybuilding week
  // ran 14 chest sets against 22 back sets, the same ~2:3 the sweep showed,
  // so it is a real distribution and not an artefact of the muscle mapping.
  //
  // BAND OF 1.25, TIGHTER THAN THE 1.5 ABOVE, and that is a choice worth
  // naming. The push:pull band is deliberately pull-biased for shoulder
  // health and posture. There is no equivalent reason for BACK to out-set
  // CHEST — they are antagonists, and the "2:1 pull:push" version of that
  // idea is exactly what the research document Ashley shared flags as
  // invented. So this pair is held closer to even.
  //
  // IT MUST NOT UNDO THE PASS ABOVE. Every nudge here moves push:pull toward
  // 1:1 (bumping chest adds a push set; trimming back removes a pull set), so
  // the only way it can break that band is by overshooting into push > pull.
  // Each candidate nudge is checked against that before it is taken, which is
  // why the two passes cooperate instead of fighting over the same slots.
  const MUSCLE_BAND = 1.25

  function muscleSetTotal(group: MuscleGroup): number {
    let total = 0
    for (const day of trainingDays) {
      for (const ex of day.exercises) {
        if (isDrill(ex)) continue
        const entry = findEntry(ex.name)
        // WORKING SETS ONLY (4 Dec 2026, the lead's CSCS ruling): a warm-up drill is not training volume. Counted, a
        // pull day's face pulls and pull-aparts read as back sets and the pass trimmed real chest-day work for them.
        if (entry && entry.mechanics_tier !== 'primer' && muscleGroupsOf(entry).includes(group)) total += ex.sets
      }
    }
    return total
  }

  /** Same slot rules as findAdjustable: accessories and isolation only, role
   *  ceilings and floors respected, never inverting the day's main lift. */
  function findAdjustableForMuscle(group: MuscleGroup, direction: 'up' | 'down'): Exercise | null {
    // Heaviest day gives, lightest takes, what he added himself last, as findAdjustable above.
    let his: Exercise | null = null
    const daySets = (d: WorkoutDay) => d.exercises.reduce((n, e) => n + (findEntry(e.name)?.mechanics_tier === 'primer' ? 0 : (e.sets ?? 0)), 0)
    const ordered = [...trainingDays].sort((a, b) => direction === 'down' ? daySets(b) - daySets(a) : daySets(a) - daySets(b))
    for (const day of ordered) {
      const dayMainSets = Math.max(
        0,
        ...day.exercises
          .map(ex => (findEntry(ex.name) ? slotRole(ex, findEntry(ex.name)!) : null) === 'main' ? ex.sets : -1)
      )
      for (const ex of day.exercises) {
        const entry = findEntry(ex.name)
        if (!entry || !muscleGroupsOf(entry).includes(group)) continue
        const role = slotRole(ex, entry)
        if (role !== 'accessory' && role !== 'isolation') continue
        const ceiling = getRoleSetCeiling(role, false)
        const floor = getRoleSetFloor(role)
        if (direction === 'up' && swappedAway.has(ex.name.toLowerCase())) continue
        if (direction === 'up' && ex.sets < ceiling && (dayMainSets === 0 || ex.sets + 1 <= dayMainSets)) return ex
        if (direction === 'down' && ex.sets > floor) { if (!ex.added_by_person) return ex; else his ??= ex }
      }
    }
    return his
  }

  /**
   * A shoulder slot that does NOT also train chest — the source for a
   * within-push transfer. Bench and dip variants train both, so trimming one
   * to feed chest would take a chest set away to give a chest set back.
   */
  function findShoulderOnlyTrim(): Exercise | null {
    let his: Exercise | null = null
    for (const day of trainingDays) {
      for (const ex of day.exercises) {
        const entry = findEntry(ex.name)
        if (!entry) continue
        const groups = muscleGroupsOf(entry)
        if (!groups.includes('shoulders') || groups.includes('chest')) continue
        const role = slotRole(ex, entry)
        if (role !== 'accessory' && role !== 'isolation') continue
        if (ex.sets > getRoleSetFloor(role)) { if (!ex.added_by_person) return ex; else his ??= ex }
      }
    }
    return his
  }

  /**
   * How far OUTSIDE the push:pull band a week sits — 0 when inside it.
   *
   * A plain in-band test is not usable as the guard here, because some weeks
   * arrive already out of band: enforceWeeklyPatternBalance gives up when no
   * adjustable slot remains, and says so in its own log line. Requiring
   * in-band would freeze this pass entirely on exactly those weeks. So the
   * rule is the weaker, correct one — a nudge may not make the ratio WORSE
   * than it found it.
   */
  function bandPenalty(push: number, pull: number): number {
    if (push <= 0 || pull <= 0) return 0
    if (push > pull) return push - pull
    if (pull > push * 1.5) return pull - push * 1.5
    return 0
  }

  /** The push/pull side one exercise's sets count toward, or null. */
  function balanceSideOf(ex: Exercise): 'push' | 'pull' | null {
    const entry = findEntry(ex.name)
    if (!entry) return null
    const c = classifyForBalance(entry.movement_pattern)
    return c === 'push' || c === 'pull' ? c : null
  }

  /** Push/pull totals after applying `deltas` (sets added per exercise). */
  function totalsAfter(deltas: { ex: Exercise; delta: number }[]): { push: number; pull: number } {
    let push = patternSetTotal('push')
    let pull = patternSetTotal('pull')
    for (const { ex, delta } of deltas) {
      const side = balanceSideOf(ex)
      if (side === 'push') push += delta
      if (side === 'pull') pull += delta
    }
    return { push, pull }
  }

  for (let i = 0; i < MAX_ADJUSTMENTS; i++) {
    const chestSets = muscleSetTotal('chest')
    const backSets = muscleSetTotal('back')
    if (chestSets === 0 || backSets === 0) break
    if (backSets <= chestSets * MUSCLE_BAND) break

    const before = bandPenalty(patternSetTotal('push'), patternSetTotal('pull'))
    const allowed = (deltas: { ex: Exercise; delta: number }[]) => {
      const { push, pull } = totalsAfter(deltas)
      return bandPenalty(push, pull) <= before
    }

    const bumpTarget = findAdjustableForMuscle('chest', 'up')
    let hisDonor: Exercise | null = null

    // FIRST PREFERENCE: move a set from a shoulder slot to a chest slot.
    // Shoulders carry the largest surplus of any group these same sessions
    // train — measured across the grid, 15.3 hard sets a week against chest's
    // 8.4 — so it is the right place to take one from.
    //
    // NOT ASSUMED TO BE PUSH-NEUTRAL, which is what the first version of this
    // got wrong. "Trains the shoulders" is a MUSCLE fact and the push:pull
    // band is a PATTERN fact, and they do not line up: Barbell Rows and Face
    // Pulls train rear delts on a horizontal_pull, and every lateral raise is
    // isolation_shoulder, which counts toward neither side. Donating from one
    // of those while adding a chest push swings the ratio by up to two sets
    // instead of zero. Measured, the unguarded version took weeks outside the
    // push:pull band from 42 to 114 — this pass making worse the very thing it
    // sits next to. Every candidate is now costed through bandPenalty, and the
    // measured cost is back to 42, i.e. nothing.
    if (bumpTarget) {
      // (Never for the last push: the overhead press is most of what a sore wrist has left.)
      const lastOne = bumpTarget.name === LAST_PUSH || (FIST_LADDER as readonly string[]).includes(bumpTarget.name)
      const donor = lastOne ? null : findShoulderOnlyTrim()
      const may = !!donor && donor !== bumpTarget && allowed([{ ex: bumpTarget, delta: 1 }, { ex: donor, delta: -1 }])
      // (A row he added himself waits until neither a set more nor a back set less would do.)
      if (may && donor!.added_by_person) hisDonor = donor
      else if (donor && may) {
        donor.sets -= 1
        bumpTarget.sets += 1
        logWeeklyBalanceDecision(`chest:${chestSets} back:${backSets} sets — moved a set from "${donor.name}" (${donor.sets}) to "${bumpTarget.name}" (${bumpTarget.sets})`)
        continue
      }
    }

    if (bumpTarget && allowed([{ ex: bumpTarget, delta: 1 }])) {
      bumpTarget.sets += 1
      logWeeklyBalanceDecision(`chest:${chestSets} back:${backSets} sets — bumped "${bumpTarget.name}" to ${bumpTarget.sets} sets`)
      continue
    }
    const trimTarget = opts.keepPulling ? null : findAdjustableForMuscle('back', 'down')
    if (trimTarget && allowed([{ ex: trimTarget, delta: -1 }])) {
      trimTarget.sets -= 1
      logWeeklyBalanceDecision(`chest:${chestSets} back:${backSets} sets — trimmed "${trimTarget.name}" to ${trimTarget.sets} sets`)
      continue
    }
    if (bumpTarget && hisDonor) { hisDonor.sets -= 1; bumpTarget.sets += 1; continue }
    logWeeklyBalanceDecision(`chest:${chestSets} back:${backSets} sets is outside the 1:${MUSCLE_BAND} band but no nudge is available that leaves push:pull no worse`)
    break
  }

  // Leg-pattern day coverage: diagnostic only (not auto-corrected) — adding
  // a whole missing exercise to a day this late would need the same
  // periodization-aware rebuild the swap-based balancer above can't safely
  // do post-periodization either. balanceWeeklyStructure's missing-pattern
  // pass already covers this at the template level; this just confirms the
  // shipped week didn't lose that coverage to later trimming.
  if (trainingDays.length >= 2) {
    const legDayCount = trainingDays.filter(day =>
      day.exercises.some(ex => {
        const entry = findEntry(ex.name)
        if (!entry) return false
        const pattern = classifyForBalance(entry.movement_pattern)
        const role = slotRole(ex, entry)
        return (pattern === 'squat' || pattern === 'hinge') && (role === 'main' || role === 'accessory')
      })
    ).length
    if (legDayCount < 2) {
      logWeeklyBalanceDecision(`only ${legDayCount} of ${trainingDays.length} training day(s) carry a real leg pattern (knee/hip-dominant, main or accessory role)`)
    }
  }
}

/**
 * THE WEEK-LEVEL BALANCE PASS, MADE REACHABLE FROM AN EDIT — 13 Sep 2026.
 *
 * Ashley's promise is that a plan can be adjusted "while still aiming to keep
 * the quality", and her ruling of the same day: a change to one day MAY touch
 * another day to even the week out, and the app says so before the tap.
 *
 * WHY THIS IS AN EXPORT AND enforceWeeklyPatternBalance IS NOT. Two things had
 * to travel together or not at all. The pass BUMPS SETS, and sets cost
 * minutes; generation therefore follows it immediately with a safety trim
 * against the session MAXIMUM (see the call site's comment, which records the
 * 45.8-minute overrun that made the trim necessary). trimWeekRestForBudget and
 * the goal policy it needs are private to this module. Exporting the pass
 * alone would have handed every caller a way to blow the time cap, and
 * exporting three pieces would have let the edit path and generation drift
 * apart on the order. One export, doing the pair, in generation's order.
 *
 * The note this replaces claimed the pass "needs the candidate pool and the
 * whole generation context". It does not — its signature is
 * (days: WorkoutDay[]) => void, the same shape as enforceLoadCoherence and
 * enforceOneWeightPerPrescription, which edits have re-run for two days.
 * balanceWeeklyStructure genuinely does need the pool and the trace, and it
 * swaps exercise IDENTITIES, which would overwrite the change somebody just
 * made — that one stays inside.
 *
 * DELOAD WEEKS ARE EXEMPT, exactly as at the generation call site: a deload's
 * volume is deliberately and uniformly cut, and nudging set counts to balance
 * it would fight the taper. The flag is read from the week rather than passed,
 * so no caller can forget it.
 *
 * Returns what it changed, so the confirm card can say it. Diffed from set
 * counts before and after rather than instrumented inside the pass: the diff
 * is true whatever the pass does next, and an instrumented pass would be one
 * more thing to keep in step.
 */
export interface BalanceSettlement {
  /** One entry per exercise whose set count moved. Empty when nothing moved. */
  changes: { day: string; exercise: string; from: number; to: number }[]
  /** Set when the pass was deliberately not run, and why. */
  skipped: 'deload' | null
}

export function settleWeekBalance(week: MesocycleWeek, profile: UserProfile): BalanceSettlement {
  if (week.is_deload) return { changes: [], skipped: 'deload' }

  const before = new Map<string, number>()
  for (const day of week.days) {
    for (const ex of day.exercises) before.set(`${day.day}\u0000${ex.name}`, ex.sets)
  }

  // No ban list reaches this function, so the pool is read without one. A ban
  // can only REMOVE a press, so this errs toward the old behaviour (trim), never
  // toward keeping pulling the full pool would have trimmed.
  enforceWeeklyPatternBalance(week.days, { keepPulling: pullHeavyIsPrescribed(profile) })
  // ...NEVER PAST THE MOST SETS A DAY MAY HOLD (28 Dec 2026): generation caps each day after this pass, an edit had nothing after it, so taking one
  // press off a sore back's week left two other days at 23 sets against 22. Only what the pass itself added comes back off: a day already
  // over, a trained one, and sets he chose are as they were. The week is then a little less even, and the card says that instead.
  const most = sessionSetCap(profile, profile.training_experience || 'novice')
  if (most != null) for (const day of week.days) {
    const was = (ex: Exercise) => before.get(`${day.day}\u0000${ex.name}`) ?? ex.sets
    const limit = Math.max(most, beginnerWorkingSets({ ...day, exercises: day.exercises.map(ex => ({ ...ex, sets: was(ex) })) }))
    for (const ex of [...day.exercises].reverse()) while (ex.sets > was(ex) && beginnerWorkingSets(day) > limit) ex.sets -= 1
  }

  // THE SAME BACKSTOP GENERATION RUNS, against the stated maximum rather than
  // the midpoint budget — rest is the only lever it is allowed to pull, since
  // trimming sets here would fight the pass that just set them.
  const policy = getGoalPolicy(profile.fitness_goal || 'hypertrophy')
  trimWeekRestForBudget(
    week.days,
    getSessionMaximumSeconds(profile.session_duration_preference || '45-60'),
    undefined,
    policy.minLoadedMainLiftRestSeconds,
    profile.training_style || 'hybrid',
  )

  const changes: BalanceSettlement['changes'] = []
  for (const day of week.days) {
    for (const ex of day.exercises) {
      const was = before.get(`${day.day}\u0000${ex.name}`)
      if (was !== undefined && was !== ex.sets) changes.push({ day: day.day, exercise: ex.name, from: was, to: ex.sets })
    }
  }
  return { changes, skipped: null }
}

/**
 * Zone 2 / dedicated-conditioning entries must not be byte-identical every
 * week — a direct, repeated LLM coach review finding ("three identical
 * 45-min Zone 2 sessions... no duration progression"). assignConditioningNotes
 * runs once on the base (pre-mesocycle) plan, so without this every week
 * inherited the exact same conditioning_note/recommendedCardio verbatim.
 * Nudges duration modestly across a block's three loading weeks and steps
 * it back down for the deload, matching the same shape load/reps
 * progression already takes. Regenerates the note text via a targeted
 * number replacement rather than rebuilding the string, so each branch's
 * own framing ("post-session", "Independent session:", etc. — see
 * assignConditioningNotes) survives untouched.
 */
function progressConditioningWeek(days: WorkoutDay[], weekInBlock: number, isDeload: boolean): void {
  const fraction = isDeload ? -0.15 : weekInBlock === 1 ? 0 : weekInBlock === 2 ? 0.1 : 0.18
  if (fraction === 0) return
  for (const day of days) {
    if (!day.recommendedCardio || day.recommendedCardio.is_filler) continue
    const base = day.recommendedCardio.duration
    const duration = Math.max(10, Math.round(base * (1 + fraction)))
    if (duration === base) continue
    day.recommendedCardio = { ...day.recommendedCardio, duration }
    if (day.conditioning_note) {
      day.conditioning_note = day.conditioning_note.replace(/\d+(?=\s*min)/, String(duration))
    }
  }
}

// ---------------------------------------------------------------------------
// Rest by fatigue cost, not just tier (Pre-ship safety patch)
// ---------------------------------------------------------------------------
// assignSetsRepsFromConfig assigns rest purely off mechanics_tier (tier1
// compounds all get the same base rest, regardless of WHICH tier1 compound
// it is) — so a heavy hip-hinge/knee-dominant lift and a horizontal press
// start the week equally rested. stageTimeCap's duration-budget trimming
// (Phase 2: "reduce rest by 15s across the board") then runs PER DAY,
// independently, only when THAT day is over budget — so whichever day
// happens to be tightest gets its rest cut, regardless of which lift is
// actually more systemically fatiguing. A review caught the resulting
// inversion directly: "Deadlifts 3x9-13 @ 92.5kg with 60s rest... while
// bench gets 75s... backwards." This is a hard, whole-week floor applied
// LAST, after every rest-modifying stage (style assignment, time-cap
// trimming, phase rest_adjust_seconds) has already run: a tier1_compound
// hip_hinge/knee_dominant exercise's rest must never fall below the
// highest tier1_compound horizontal_push/vertical_push rest anywhere else
// in the same week, full stop.
function enforceFatigueCostRestFloor(days: WorkoutDay[]): void {
  const restSecondsOf = (rest: string): number | null => {
    const m = rest.match(/^(\d+)s$/)
    return m ? Number(m[1]) : null
  }
  let maxUpperBodyRestSeconds = 0
  for (const day of days) {
    for (const ex of day.exercises) {
      const entry = findEntry(ex.name)
      if (!entry || entry.mechanics_tier !== 'tier1_compound') continue
      if (entry.movement_pattern !== 'horizontal_push' && entry.movement_pattern !== 'vertical_push') continue
      const seconds = restSecondsOf(ex.rest)
      if (seconds != null) maxUpperBodyRestSeconds = Math.max(maxUpperBodyRestSeconds, seconds)
    }
  }
  if (maxUpperBodyRestSeconds === 0) return
  for (const day of days) {
    for (const ex of day.exercises) {
      const entry = findEntry(ex.name)
      if (!entry || entry.mechanics_tier !== 'tier1_compound') continue
      if (entry.movement_pattern !== 'hip_hinge' && entry.movement_pattern !== 'knee_dominant') continue
      const seconds = restSecondsOf(ex.rest)
      if (seconds != null && seconds < maxUpperBodyRestSeconds) {
        ex.rest = `${maxUpperBodyRestSeconds}s`
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Final day-budget enforcement
// ---------------------------------------------------------------------------
// stageTimeCap (STAGE 5) fits each day to budget at SELECTION time — but two
// passes run after it and can both push a day back over: balanceWeeklyStructure
// swaps a slot's exercise for weekly pattern/push-pull coverage (same sets,
// but a different exercise's own work-time), and assignConditioningNotes can
// append a real post-session cardio block on top (a "Conditioning & Core" day
// gets both a full slate of accessories AND a 20-40min dedicated cardio
// note). This is the final honest-budget backstop, run last, that actually
// measures the day exactly as scored (estimateDaySeconds, unit-formula-
// identical) and trims accessory/isolation sets — main lifts last, same
// hierarchy as stageTimeCap and enforceSetHierarchy — until it fits.
// A SHORT SESSION'S WARM-UP GIVES BEFORE ITS WORK DOES (22 Nov 2026, the persona audit's C8b; CSCS, mine). 244 of 250
// sessions running past the time asked for were 20-30 minutes, with warm-ups of 7.5 to 10 minutes: a third of the session
// before the first working set. A coach warms up for about five minutes in a session that short. So, before any working
// set: the warm-up's stretches past the first two go, then its general part comes down to two minutes, then the
// movement-prep drill does one set (its rehab twin keeps its sets: that is the injury's work), then the second stretch.
// Never the ramp-up sets, the pelvic floor work or the balance hold (his rulings), and never below one stretch.
function shortenWarmupToFit(day: WorkoutDay, budgetSeconds: number, flaggedJoints: Set<string>): WorkoutDay {
  if (!day.warmup || estimateDaySeconds(day) <= budgetSeconds) return day
  const kept = new Set<string>([PELVIC_FLOOR_WARMUP_ITEM.name, BALANCE_WARMUP_ITEM.name])
  let warmup = day.warmup
  let exercises = day.exercises
  const over = () => estimateDaySeconds({ ...day, warmup, exercises }) > budgetSeconds
  const dropStretchesTo = (n: number) => {
    while (over()) {
      const ordinary = warmup.mobility.filter(m => !kept.has(m.name))
      if (ordinary.length <= n) return
      const drop = ordinary[ordinary.length - 1]
      warmup = { ...warmup, mobility: warmup.mobility.filter(m => m !== drop), total_seconds: warmup.total_seconds - drop.duration_seconds }
    }
  }
  dropStretchesTo(2)
  if (over()) {
    const general = warmup.general.map(g => g.duration_seconds > 120
      ? { ...g, duration_seconds: 120, prescription: g.prescription.replace(/^\d+(-\d+)?\s*min/, '2 min') } : g)
    const saved = warmup.general.reduce((n, g) => n + g.duration_seconds, 0) - general.reduce((n, g) => n + g.duration_seconds, 0)
    warmup = { ...warmup, general, total_seconds: warmup.total_seconds - saved }
  }
  for (let i = 0; i < exercises.length && over(); i++) {
    const x = findEntry(exercises[i].name)
    if (!x || x.mechanics_tier !== 'primer' || isIndicatedFor(x, flaggedJoints) || exercises[i].sets <= 1) continue
    exercises = exercises.map((ex, j) => (j === i ? { ...ex, sets: 1 } : ex))
  }
  dropStretchesTo(1)
  return { ...day, warmup, exercises }
}

/**
 * A REBUILT WARM-UP MUST NOT UNDO GENERATION'S TIME FIT (g2, 14 Dec 2026; CSCS, mine). Generation's last check shortens a
 * day's warm-up before it sheds any work (`shortenWarmupToFit`); the rebuild road (keep-his-lifts) then runs the edit tail
 * (`settleWeek`), which rebuilds that warm-up from scratch and puts the stretches and general minutes back. Measured on the
 * session-length rebuild: 8 of 80 draws of a 30-45 plan ran 3-67 s over the 2,700 s cap, all days that fitted as generated.
 * So, ONLY on that road and only for a day that fitted BEFORE the edit (`before`: the freshly generated day): the optional
 * filler gives first (his "optional filler is the first thing any budget takes back"), then the warm-up's stretches and
 * general minutes, then (as generation does) the ordinary movement-prep drill to one set. A REHAB DRILL IS NEVER CUT:
 * one for a joint in `injuries` (on this road the week's profile carries a running ease-off as an injury,
 * `profileForWeeks`) or any rehab-only drill whatever the profile says. Work is never shed. Never called on an addition:
 * his 13 Sep "add it and say the session is now longer" (the review of 14 Dec found the first version measured the grown
 * day and could cut a primer he had just added).
 */
export function keepRebuiltWarmupWithinMax(before: WorkoutDay, after: WorkoutDay, maxSeconds: number, injuries: string[]): WorkoutDay {
  if (!after.warmup || after.exercises.length === 0) return after
  if (estimateDaySeconds(before) > maxSeconds) return after
  const flagged = new Set<string>()
  for (const injury of injuries) INJURED_JOINTS[injury]?.forEach(j => flagged.add(j))
  for (const ex of after.exercises) {
    const e = findEntry(ex.name)
    if (e && isRehabOnly(e)) (e.indicated_joints ?? []).forEach(j => flagged.add(j))
  }
  return shortenWarmupToFit(yieldFillerTo(after, maxSeconds), maxSeconds, flagged)
}

function enforceDayDurationBudget(
  day: WorkoutDay,
  budgetSeconds: number,
  // Ashley's ruling, 29 Aug 2026, on the one trade-off ankle/wrist/elbow
  // rehab introduced: "shorten the rehab set when a session would overrun."
  // Empty for an uninjured trainee, which makes every branch below inert.
  flaggedJoints: Set<string> = new Set(),
  /**
   * Trunk exercises on the week's OTHER days: the trunk work here may go only while two remain (the weekly floor).
   * Null (the default) means this is not the final backstop against the MAXIMUM, and no whole exercise ever goes:
   * the base week sizes to the midpoint, and dropping exercises there starved the passes that fill a day afterwards.
   */
  trunkElsewhere: number | null = null,
  /** The week's push and pull sets on the OTHER days: a pull set the week's balance needs is never trimmed (C18). */
  balanceElsewhere: { push: number; pull: number; chest?: number } | null = null,
): WorkoutDay {
  if (day.exercises.length === 0) return day
  // NO FILLER YIELD HERE, deliberately. One was written and measured: across
  // all 9,216 grid plans it changed 0 days, because the per-week yield ahead
  // of the rest trim (generateMesocycle) has always taken any filler back
  // before this runs. A second mechanism for one property that never fires is
  // a gate that cannot fail — CLAUDE.md, "measure which one works".
  let exercises = day.exercises
  if (trunkElsewhere != null) { day = shortenWarmupToFit({ ...day, exercises }, budgetSeconds, flaggedJoints); exercises = day.exercises }
  // A set the week needs (pulling for its balance, chest for its four) is held back while a whole spare exercise can
  // still go in the final backstop below; only then is it trimmed (the persona audit's C17: the clock took a pregnant
  // trainee's only chest press from four sets to three while a front raise stayed).
  const trimSets = (holdNeeded: boolean) => {
  let guard = 0
  while (estimateDaySeconds({ ...day, exercises }) > budgetSeconds && guard < 30) {
    guard++
    const trimmable = exercises
      .map((ex, i) => {
        const entry = findEntry(ex.name)
        const role = entry ? slotRole(ex, entry) : null
        // THE GUARANTEE IS PRESENCE, NOT VOLUME. Rehab is a required slot and
        // a primer, so it was doubly untouchable here: primers are excluded
        // from trimming outright, and the slot cannot be dropped. Measured
        // consequence — a wrist-injured trainee on bodyweight/30-45/
        // bodybuilding ran 43min against a 37min budget, because the one
        // extra movement had no give in it. One set of a rehab drill still
        // carries the rehab, so its floor is 1 where everything else is 2.
        const isRehab = !!entry && entry.mechanics_tier === 'primer' && isIndicatedFor(entry, flaggedJoints)
        const floor = isRehab ? 1 : role ? getRoleSetFloor(role) : 2
        return { i, sets: ex.sets, entry, role, floor, isRehab }
      })
      // The ordinary warm-up primer stays untouchable; the rehab one does not.
      .filter(t => t.entry && (t.entry.mechanics_tier !== 'primer' || t.isRehab) && t.sets > t.floor)
    if (trimmable.length === 0) break
    // Accessories/isolation trim first; main lift AND conditioning rounds
    // are protected until nothing else is left to give — "accessories/core
    // trim to fit what remains, never the conditioning" (Part 4).
    const protectedRoles = new Set(['main', 'conditioning'])
    // Three tiers, not two: accessories give first, then the rehab set, and
    // only then the main lift and conditioning. Trimming someone's squat to
    // preserve two sets of wrist circles would be the wrong way round.
    //
    // Provably inert without an injury: with no flagged joints nothing is
    // isRehab, so `accessories` equals the old `nonProtected`, `rehabOnly` is
    // empty, and this collapses to exactly the previous expression.
    // A pull set whose loss would leave the week pushing over 1.5x its pulling goes last (22 Nov 2026, persona audit C18).
    const isPullT = (e: ExerciseEntry | null | undefined) => !!e && (e.movement_pattern === 'horizontal_pull' || e.movement_pattern === 'vertical_pull')
    const isPushT = (e: ExerciseEntry | null | undefined) => !!e && (e.movement_pattern === 'horizontal_push' || e.movement_pattern === 'vertical_push')
    const daySum = (f: (e: ExerciseEntry | undefined) => boolean) => exercises.filter(e => f(findEntry(e.name)) && findEntry(e.name)?.mechanics_tier !== 'primer').reduce((n, e) => n + (e.sets ?? 0), 0)
    const pullNeeded = balanceElsewhere != null && (balanceElsewhere.push + daySum(isPushT)) > (balanceElsewhere.pull + daySum(isPullT) - 1) * 1.5
    // ...and so does a chest set the week's four need (the persona audit's C17: the clock took a pregnant trainee's
    // incline push-ups from four sets to three, her only chest work beside three overhead presses).
    const isChestT = (e: ExerciseEntry | null | undefined) => !!e && (e.movement_pattern === 'horizontal_push' || (e.movement_pattern as string) === 'isolation_chest')
    const chestNeeded = balanceElsewhere?.chest != null && balanceElsewhere.chest + daySum(isChestT) - 1 < 4
    const accessories = trimmable.filter(t => !t.isRehab && (!t.role || !protectedRoles.has(t.role)))
    const rehabOnly = trimmable.filter(t => t.isRehab)
    const candidates = accessories.length > 0 ? accessories : rehabOnly.length > 0 ? rehabOnly : trimmable
    const lastRank = (e: ExerciseEntry | null | undefined) => (pullNeeded && isPullT(e)) || (chestNeeded && isChestT(e)) ? 1 : 0
    candidates.sort((a, b) => (lastRank(a.entry) - lastRank(b.entry)) || b.sets - a.sets)
    if (holdNeeded && lastRank(candidates[0].entry) === 1) break
    const target = candidates[0].i
    exercises = exercises.map((ex, i) => (i === target ? { ...ex, sets: ex.sets - 1 } : ex))
  }
  }
  trimSets(trunkElsewhere != null)
  // Pushing is pushing and pulling is pulling here: a bench-type and an overhead press cover one need on a day short of time.
  const trimGroup = (p: string | undefined) => p === 'vertical_push' ? 'horizontal_push' : p === 'vertical_pull' ? 'horizontal_pull' : p
  // ...and a pull the week's balance needs is never the exercise that goes (C18: a Monday's second row went as "spare"
  // and left a two-day week pushing twice what it pulled).
  const pullStillNeeded = (e: ExerciseEntry) => {
    if (balanceElsewhere == null || !(e.movement_pattern === 'horizontal_pull' || e.movement_pattern === 'vertical_pull')) return false
    const on = (ps: string[]) => exercises.filter(x => { const y = findEntry(x.name); return !!y && y.mechanics_tier !== 'primer' && ps.includes(y.movement_pattern) }).reduce((n, x) => n + (x.sets ?? 0), 0)
    const own = exercises.find(x => x.name === e.name)?.sets ?? 0
    return balanceElsewhere.push + on(['horizontal_push', 'vertical_push']) > (balanceElsewhere.pull + on(['horizontal_pull', 'vertical_pull']) - own) * 1.5
  }
  // EVERY SET AT ITS FLOOR AND STILL OVER (22 Nov 2026, the persona audit's C8b): a 20-30 minute session for a pregnant
  // trainee held seven exercises at two sets each beside a ten-minute warm-up (pelvic floor work included) and ran eight
  // minutes past the time she had, because this pass only ever took sets. His 18 Sep ruling decides the rest: protect
  // the rest, do less. So a whole exercise goes, the one the day can best spare: never the main lift, never warm-up or
  // rehab work, never the last exercise of its movement pattern on the day, never below three; an isolation lift first,
  // then an accessory, the later in the session first. Only a day already over the top of the range ever reaches here.
  // A conditioning day's own conditioning block is one of its three (the persona audit's C8b: a Conditioning & Core day
  // held three trunk exercises beside its ten-minute circuit and ran a minute past 30, the floor counting only the three).
  const blockSlot = day.recommendedCardio?.timing === 'post_session' && !day.recommendedCardio.is_filler ? 1 : 0
  while (trunkElsewhere != null && estimateDaySeconds({ ...day, exercises }) > budgetSeconds) {
    if (trainingSlotCount(exercises.map(ex => findEntry(ex.name))) + blockSlot <= 3) break
    const spare = exercises
      .map((ex, i) => ({ ex, i, entry: findEntry(ex.name) }))
      .filter(t => t.entry && t.entry.mechanics_tier !== 'primer' && !isIndicatedFor(t.entry, flaggedJoints) && slotRole(t.ex, t.entry) !== 'main' && slotRole(t.ex, t.entry) !== 'conditioning'
        && !(pullStillNeeded(t.entry) )
        // A second trunk exercise is spare only while the week keeps two without it (C2's weekly floor).
        && !(t.entry.movement_pattern === 'core' && (trunkElsewhere ?? 0) + exercises.filter(o => { const y = findEntry(o.name); return y?.movement_pattern === 'core' && y.mechanics_tier !== 'primer' }).length - 1 < 2)
        && exercises.some((o, j) => j !== t.i && findEntry(o.name)?.mechanics_tier !== 'primer' && trimGroup(findEntry(o.name)?.movement_pattern) === trimGroup(t.entry!.movement_pattern)))
      // Chest pressing goes after an overhead press: a week's chest work is usually one or two exercises, and this took the
      // second (a neutral-grip press beside the bench) where a half-kneeling overhead press could go (persona audit C17).
      .sort((a, b) => (a.entry!.mechanics_tier === 'tier3_isolation' ? 0 : 1) - (b.entry!.mechanics_tier === 'tier3_isolation' ? 0 : 1)
        || (a.entry!.movement_pattern === 'horizontal_push' ? 1 : 0) - (b.entry!.movement_pattern === 'horizontal_push' ? 1 : 0) || b.i - a.i)
    // Last of all, the trunk exercise, only while the rest of the week keeps two: the day keeps its main lift, a push and
    // a pull (his "never below three"). Measured: without the weekly condition 13% of plans fell under two a week.
    const trunk = spare.length || (trunkElsewhere ?? 0) < 2 ? [] : exercises.map((ex, i) => ({ i, entry: findEntry(ex.name) })).filter(t => t.entry?.movement_pattern === 'core' && t.entry.mechanics_tier !== 'primer' && !isIndicatedFor(t.entry, flaggedJoints))
    const drop = spare[0]?.i ?? trunk[trunk.length - 1]?.i
    if (drop == null) {
      // The week needs this trunk work (fewer than two elsewhere): it stays, down to one set, before the day runs over.
      const keep = exercises.findIndex(ex => { const x = findEntry(ex.name); return x?.movement_pattern === 'core' && x.mechanics_tier !== 'primer' && ex.sets > 1 })
      if (keep < 0) break
      exercises = exercises.map((ex, i) => (i === keep ? { ...ex, sets: 1 } : ex))
      continue
    }
    exercises = exercises.filter((_, i) => i !== drop)
  }
  // The sets the week needs, now that nothing spare is left to drop.
  if (trunkElsewhere != null) trimSets(false)
  // THE LAST MINUTE BEFORE THE CLOCK (23 Nov 2026, the persona audit's C8b; CSCS, mine): with every set at its floor and
  // nothing left to spare, 32 plans ran seconds to a minute past the top of the range, a pregnant trainee's 20-30 session
  // at 30.3 minutes beside her pelvic floor work and a deadlift build-up. The general warm-up and the build-up sets warm
  // the same body, so they give the last seconds: never a working set, a rest, the balance hold or pelvic floor work;
  // only in the final backstop, only on a day still over, and only as far as it is over.
  if (trunkElsewhere != null && estimateDaySeconds({ ...day, exercises }) > budgetSeconds) {
    // First the bike, rower or treadmill: down from two minutes towards one, only as far as the day is over (a
    // pregnant trainee's 20-30 session, every set at its floor, pelvic floor work and a three-set deadlift build-up,
    // ran 31 seconds past 30 minutes). The build-up sets go on raising her temperature; one minute is the least kept.
    const over = estimateDaySeconds({ ...day, exercises }) - budgetSeconds
    if (day.warmup && over > 0) {
      let left = over
      const general = day.warmup.general.map(g => {
        const cut = Math.min(left, Math.max(0, g.duration_seconds - 60))
        left -= cut
        return cut > 0 ? { ...g, duration_seconds: g.duration_seconds - cut, prescription: g.prescription.replace(/^\d+(-\d+)?\s*min/, `${Math.ceil((g.duration_seconds - cut) / 30) / 2} min`) } : g
      })
      const saved = over - left
      if (saved > 0) day = { ...day, warmup: { ...day.warmup, general, total_seconds: day.warmup.total_seconds - saved } }
    }
    // ...then the build-up takes the short session's shape, the first lift in two sets (half and 70% of its working
    // weight), and at the very last a later lift's feeder set goes (warmup.ts shortenRampsToFit says why).
    if (day.warmup && estimateDaySeconds({ ...day, exercises }) > budgetSeconds) {
      for (const laterFeeders of [true, false]) {
        if (estimateDaySeconds({ ...day, exercises }) <= budgetSeconds) break
        const warmup = shortenRampsToFit(day.warmup!, 2, laterFeeders)
        const byName = new Map(warmup.ramp_ups.map(r => [r.exercise, r]))
        exercises = exercises.map(ex => (!ex.ramp_up ? ex : byName.has(ex.name) ? { ...ex, ramp_up: byName.get(ex.name) } : { ...ex, ramp_up: undefined }))
        day = { ...day, warmup, exercises }
      }
    }
  }
  let trimmedDay: WorkoutDay = { ...day, exercises }

  // Every exercise is already at its 2-set floor and the day is still over
  // budget — the remaining overage is almost always a fixed-duration
  // post-session conditioning block (a dedicated "Conditioning & Core"
  // track day's cardio finisher can run 20-40min on its own). That's the
  // one remaining elastic cost: shorten it rather than leaving the session
  // over the trainee's stated time.
  const overBy = estimateDaySeconds(trimmedDay) - budgetSeconds
  if (overBy > 0 && trimmedDay.recommendedCardio?.timing === 'post_session') {
    const shrunkMinutes = Math.max(10, trimmedDay.recommendedCardio.duration - Math.ceil(overBy / 60))
    if (shrunkMinutes < trimmedDay.recommendedCardio.duration) {
      trimmedDay = {
        ...trimmedDay,
        recommendedCardio: { ...trimmedDay.recommendedCardio, duration: shrunkMinutes },
        conditioning_note: trimmedDay.conditioning_note?.replace(
          /\(?~?\d+\s*min/, `(~${shrunkMinutes} min`
        ) ?? trimmedDay.conditioning_note,
      }
    }
  }

  return trimmedDay
}

// ---------------------------------------------------------------------------
// Conditioning notes (preserved)
// ---------------------------------------------------------------------------

interface ConditioningProfile {
  dedicatedDay: Omit<RecommendedCardio, 'timing' | 'reason'>
  postSession: Omit<RecommendedCardio, 'timing' | 'reason'>
  heavyDayBrief: Omit<RecommendedCardio, 'timing' | 'reason'>
  independentBlock: Omit<RecommendedCardio, 'timing' | 'reason'>
  restDay: Omit<RecommendedCardio, 'timing' | 'reason'>
}

// NO HEART-RATE NUMBER IN ANY OF THEM (the lead's CSCS ruling, 5 Dec 2026): an age-estimated maximum is often 10-20
// beats out and misleads anyone on a heart medicine, so an easy session is anchored by the talk test ("you can talk in
// full sentences"), never "~60-70% max HR", "120-140 BPM" or "Zone 2". Plans saved before keep their old names.
// Every activity string below carries its own structure — modality,
// work:rest/rounds where relevant, and an effort anchor — because
// "Zone 2" or "HIIT" alone is a label, not a prescription. A review flagged
// this directly: rest-day "Long Aerobic Session" entries with "no duration,
// no HR target, no frequency minimum... that's not a prescription, that's a
// suggestion." assignConditioningNotes always appends duration on top of
// these strings; the strings themselves carry everything else.
function getConditioningProfile(goal: FitnessGoal, healthCondition = false, easyOnly = false): ConditioningProfile {
  let base = conditioningForGoal(goal)
  // BEFORE A BASE, EASY AND STEADY (health-conditions.ts easyCardioOnly, 25 Dec 2026): each block of rounds becomes the
  // goal's own steady session for the same minutes; the steady ones are as they were.
  if (easyOnly) {
    const steady = base.postSession
    const calm = (c: Omit<RecommendedCardio, 'timing' | 'reason'>) => (/\brounds\b|interval|HIIT/i.test(c.activity) ? { ...steady, duration: c.duration } : c)
    base = { dedicatedDay: calm(base.dedicatedDay), postSession: steady, heavyDayBrief: calm(base.heavyDayBrief), independentBlock: calm(base.independentBlock), restDay: calm(base.restDay) }
  }
  if (!healthCondition) return base
  // A HEALTH CONDITION (health-conditions.ts, his 14 Nov 2026 ruling): effort words, never a heart rate, never
  // all-out. The same session, by feel and capped at HEALTH_CONDITIONING_RPE_CEILING.
  const ease = (c: Omit<RecommendedCardio, 'timing' | 'reason'>) => ({
    ...c,
    activity: effortWordsOnly(c.activity),
    targetRpe: Math.min(c.targetRpe ?? HEALTH_CONDITIONING_RPE_CEILING, HEALTH_CONDITIONING_RPE_CEILING),
  })
  return {
    dedicatedDay: ease(base.dedicatedDay), postSession: ease(base.postSession), heavyDayBrief: ease(base.heavyDayBrief),
    independentBlock: ease(base.independentBlock), restDay: ease(base.restDay),
  }
}

function conditioningForGoal(goal: FitnessGoal): ConditioningProfile {
  if (goal === 'fat_loss') {
    return {
      dedicatedDay: { activity: 'HIIT Metabolic Circuit — 8 rounds of 30s max effort / 30s rest', duration: 25, targetRpe: 8 },
      postSession: { activity: 'Incline Walk or Cycling — easy, conversational pace: you can talk in full sentences', duration: 20, targetRpe: 4 },
      heavyDayBrief: { activity: 'Rowing Intervals — 6 rounds of 20s hard / 40s easy', duration: 10, targetRpe: 7 },
      independentBlock: { activity: 'Brisk Walk or Light Cycling — easy, conversational pace: you can talk in full sentences', duration: 30, targetRpe: 4 },
      restDay: { activity: 'Easy Aerobic Base (walking, cycling, swimming) — conversational pace: you can talk in full sentences', duration: 35, targetRpe: 4 },
    }
  }
  if (goal === 'conditioning') {
    return {
      dedicatedDay: { activity: 'Steady-State Aerobic Base — conversational pace: you can talk in full sentences', duration: 40, targetRpe: 5 },
      postSession: { activity: 'Aerobic Base Building — conversational pace: you can talk in full sentences', duration: 25, targetRpe: 5 },
      heavyDayBrief: { activity: 'Easy Cooldown Cardio — easy effort: you can talk in full sentences', duration: 12, targetRpe: 3 },
      independentBlock: { activity: 'Steady-State Run or Cycle — conversational pace: you can talk in full sentences', duration: 35, targetRpe: 5 },
      restDay: { activity: 'Long Aerobic Session (running, rowing, cycling) — conversational pace: you can talk in full sentences', duration: 45, targetRpe: 5 },
    }
  }
  return {
    dedicatedDay: { activity: 'Light Conditioning Circuit — 5 rounds of 30s work / 45s rest', duration: 20, targetRpe: 5 },
    postSession: { activity: 'Light LISS (incline walk) — conversational pace: you can talk in full sentences', duration: 15, targetRpe: 3 },
    heavyDayBrief: { activity: 'Easy Cooldown Walk — conversational pace: you can talk in full sentences', duration: 8, targetRpe: 2 },
    independentBlock: { activity: 'Light Walk or Mobility Flow — conversational pace: you can talk in full sentences', duration: 20, targetRpe: 3 },
    restDay: { activity: 'Active Recovery Walk or Light Swim — easy, conversational pace: you can talk in full sentences', duration: 25, targetRpe: 3 },
  }
}

/**
 * Fills in conditioning notes/cardio recommendations up to the goal policy's
 * weekly frequency budget — dedicated conditioning-track days always get
 * filled (they exist specifically for this) and count against the budget;
 * remaining slots go to rest days first (zero interference with lifting),
 * then light training days, then heavy days last and only ever briefly.
 * Previously this only ran for fat_loss/conditioning and otherwise assigned
 * cardio to nearly every day unconditionally — hypertrophy's "1 optional
 * finisher/week" and functional's "moderate" targets need an actual budget,
 * not an all-or-nothing switch.
 */
/**
 * The name of a rest day that carries a suggested cardio session (Sal/Margaret, 14 Nov 2026): "Active Recovery +
 * Cardio" read as a session she had to do. Every surface that names the day names it this way, so it says it is
 * optional wherever it appears.
 */
export const OPTIONAL_CARDIO_FOCUS = 'Rest day · optional cardio'

function assignConditioningNotes(days: WorkoutDay[], profile: UserProfile, policy: GoalPolicy): void {
  const duration = profile.session_duration_preference || '45-60'
  const isTimeLimited = duration === '20-30' || duration === '30-45'
  const goal = profile.fitness_goal

  // Hoisted to concurrent-activity.ts on 6 Sep 2026 — the same "which days
  // are the hard ones" fact now also decides which day gets which track.
  const heavyTrackDays = HEAVY_TRACKS
  const allDayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const trainingDayNames = new Set(days.map(d => d.day))
  // A NIGHT WITH A CLASS ON IT IS NOT A REST DAY. The rest-day cardio loop
  // below used to take the first N non-training days blindly, which for
  // someone doing Muay Thai on Tuesday and Thursday evenings meant a 45-minute
  // Zone 2 session prescribed on top of a kicking class. The classes ARE the
  // conditioning; nothing extra goes on those days. Ashley's ruling, 6 Sep.
  const classDays = activityDays(profile.concurrent_activities)
  const restDayNames = allDayNames.filter(d => !trainingDayNames.has(d) && !classDays.has(d))

  const cardioForGoal = getConditioningProfile(goal, healthCautionApplies(profile), easyCardioOnly(profile))
  // HIS RUNS ARE THE GOAL'S CONDITIONING TOO (25 Dec 2026, plans-to-nine wave 1; CSCS). A 10k runner on two 25-minute
  // walk-runs was also offered two 45-53 minute "Long Aerobic Sessions (running, ...)" from week 1, the volume the
  // ladder's 10% steps exist to hold back. So each run counts as the cardio day it is, and while the ladder starts at
  // walk-run (running.ts) no optional aerobic session goes on his rest days at all.
  const running = !isStartingOut(profile) && runningGoalOf(profile) ? chooseRunningDays((profile.training_days ?? []).filter(d => d.available).map(d => d.day), runningGoalOf(profile)!) : null
  const newRunner = !!running && runningWeek(runningGoalOf(profile)!, 1, { baseMinutes: profile.running_base_minutes, age: profile.age }).stage === 1
  // CARDIO DAYS ARE THE GOAL'S CONDITIONING (cardio-days.ts): each one he asked for is one fewer to add elsewhere.
  let remaining = Math.max(0, Math.round(resolveConditioningFrequency(policy, profile.conditioning_preference)) - (isStartingOut(profile) ? 0 : (cardioSplitFor(profile)?.cardioDays.length ?? 0) + (running?.runDays.length ?? 0)))

  for (const day of days) {
    if (day.focus !== 'Conditioning & Core') continue
    // The day's own selected exercises now reliably include real interval
    // work (selectExercisesForTrack reserves cardio-tier slots before core
    // competes for them) — a SEPARATE dedicatedDay cardio block on top of
    // that would double-count this day's duration (recommendedCardio with
    // timing 'post_session' is added ON TOP of the exercises in
    // estimateDaySeconds), which is exactly the kind of padding that made
    // a "Conditioning & Core" day look like it needed constant trimming.
    const hasInDayConditioning = day.exercises.some(ex => {
      const entry = findEntry(ex.name)
      return entry && getVolumeRole(entry) === 'conditioning'
    })
    if (hasInDayConditioning) {
      // No separate note/cardio block here — the exercises already ARE the
      // conditioning prescription. Deliberately leaves conditioning_note
      // unset (rather than a placeholder string) so applyDurationFiller
      // (exercise-plan.ts, runs later per mesocycle week) can still top the
      // day up with more mobility/conditioning if it's genuinely short
      // after real interval content — a placeholder note here would have
      // silently blocked that fallback (it skips any day that already has
      // one) for exactly the thin-equipment-pool profiles that need it most.
      remaining--
      continue
    }
    // THE STEADY BLOCK THAT STANDS IN FOR THE INTERVALS NEVER COSTS THE DAY'S LIFTS (25 Dec 2026): a few minutes of rounds had become
    // 25 of steady work inside the session, and a two-day week lost its overhead press and pulldown to it. Fifteen where
    // conditioning is not the goal itself.
    const dedicated = easyCardioOnly(profile) && goal !== 'conditioning' ? { ...cardioForGoal.dedicatedDay, duration: Math.min(15, cardioForGoal.dedicatedDay.duration) } : cardioForGoal.dedicatedDay
    day.conditioning_note = `${dedicated.activity} (~${dedicated.duration} min)`
    day.recommendedCardio = {
      ...dedicated,
      // 20-30 MINUTES HAS NO ROOM FOR A BLOCK AFTER LIFTING (the 15 Nov rule below): a session of its own, here too.
      timing: duration === '20-30' ? 'independent_session' : 'post_session',
      reason: 'Dedicated conditioning day -- full session devoted to metabolic work.',
    }
    remaining--
  }

  // At least one TRUE rest day survives per week for moderate/low recovery
  // — filling every "rest" day with a 45min Zone 2 session is how a review
  // found "seven training days a week... that's not a rest day, that's a
  // euphemism" on a client flagged moderate recovery. High recovery can
  // genuinely absorb cardio on every rest day; moderate/low cannot.
  const recovery = effectiveRecoveryCapacity(profile)
  // NONE AT ALL FOR A BEGINNER OR LOW RECOVERY (Sal/Margaret, 14 Nov 2026; his ruling "B": extra activity only as clearly
  // optional suggestions, and none for a beginner, low recovery or someone starting from nothing). CSCS basis: a
  // beginner's first adaptations come from the sessions they chose, and recovery between them is what lets them
  // repeat; activity added on the days they did not choose read to Margaret as days she had to do. The goal's
  // conditioning is still prescribed, inside the chosen sessions below (lighter days first). Starting from nothing is
  // a beginner too.
  const noRestDayActivity = profile.training_experience === 'beginner' || recovery === 'low'
  const maxCardioRestDays = noRestDayActivity || newRunner
    ? 0
    : recovery === 'high'
    ? restDayNames.length
    : Math.max(0, restDayNames.length - 1)

  // AN OLDER BEGINNER WALKS ON TWO REST DAYS, OPTIONALLY (22 Nov 2026, his "yes fix all four" on a 70-year-old's plan;
  // it narrows his ruling "B" above for beginners from 60). CSCS, mine: at that age aerobic activity is part of every
  // guideline (WHO 2020, ACSM: about 150 minutes a week, spread out), and a 70-year-old's three sessions with short
  // cool-down walks reach a fraction of it. An easy 20-minute walk is the lightest dose there is: it costs her lifting
  // days nothing and is named optional wherever it shows. Two, never on consecutive rest days, so at least one rest
  // day in between stays a full rest; never with low recovery; and outside the goal's conditioning count.
  // And a pregnant beginner (22 Nov 2026, his "yes fix all four"): ACOG asks about 150 minutes a week of moderate
  // aerobic activity in pregnancy, and an easy walk is its gentlest form; the same two, the same optional words.
  if (noRestDayActivity && needsBeginnerSafeguards(profile) && recovery !== 'low') {
    const walk = { activity: 'Easy walk — conversational pace: you can talk in full sentences', duration: 20, targetRpe: 3 }
    const picked: string[] = []
    for (const d of restDayNames) {
      if (picked.length >= 2) break
      const prev = allDayNames[(allDayNames.indexOf(d) + 6) % 7]
      if (picked.includes(prev)) continue
      picked.push(d)
    }
    for (const restDay of picked) {
      days.push({
        day: restDay,
        focus: OPTIONAL_CARDIO_FOCUS,
        exercises: [],
        conditioning_note: `${walk.activity} (~${walk.duration} min)`,
        recommendedCardio: { ...walk, timing: 'rest_day', reason: 'An easy walk on a rest day: optional, for everyday fitness at any age.' },
      })
    }
  }

  restDayNames.slice(0, maxCardioRestDays).forEach(restDay => {
    if (remaining <= 0) return
    days.push({
      day: restDay,
      focus: OPTIONAL_CARDIO_FOCUS,
      exercises: [],
      conditioning_note: `${cardioForGoal.restDay.activity} (~${cardioForGoal.restDay.duration} min)`,
      recommendedCardio: {
        ...cardioForGoal.restDay,
        timing: 'rest_day',
        reason: 'Programmed on a rest day for recovery-compatible conditioning.',
      },
    })
    remaining--
  })

  // And no prescribed cardio on a gym day that ALSO carries a class that
  // evening — the same rule as the rest-day exclusion above, applied to the
  // light-day and heavy-day loops below. A dedicated Conditioning & Core day
  // is left alone: that day IS conditioning by design and the reorder above
  // will already have tried to keep it off a class day.
  const remainingTrainingDays = days.filter(
    d => d.focus !== 'Conditioning & Core' && d.focus !== OPTIONAL_CARDIO_FOCUS && !classDays.has(d.day)
  )
  // TWO FULL-BODY DAYS KEEP THE CARDIO THE OLD PAIR HAD (26 Dec 2026, wave 2): a chest day and a back day, or a conditioning day,
  // were light days with the goal's full block after them, and calling both days full body had cut it to a short finisher.
  const once = days.filter(d => d.focus !== OPTIONAL_CARDIO_FOCUS).length <= 2 && !days.some(d => d.focus === 'Conditioning & Core') && !buildingRecoveryReference
    ? twoDaysOnceSplit(goal || 'hypertrophy', profile.workout_split_preference || 'ai_recommendation', profile.training_style || 'hybrid') : null
  const isLight = (d: WorkoutDay) => (once ? !heavyTrackDays.has(once[days.indexOf(d)] ?? '') : !heavyTrackDays.has(d.focus))
  const lightDays = remainingTrainingDays.filter(isLight)
  const heavyDays = remainingTrainingDays.filter(d => !isLight(d))

  for (const day of lightDays) {
    if (remaining <= 0) break
    if (isTimeLimited) {
      day.recommendedCardio = {
        ...cardioForGoal.independentBlock,
        timing: 'independent_session',
        reason: 'Scheduled as a separate session to preserve your strict lifting window.',
      }
      day.conditioning_note = `Independent session: ${cardioForGoal.independentBlock.activity} (${cardioForGoal.independentBlock.duration} min)`
    } else {
      day.conditioning_note = `${cardioForGoal.postSession.activity} (${cardioForGoal.postSession.duration} min post-session)`
      day.recommendedCardio = {
        ...cardioForGoal.postSession,
        timing: 'post_session',
        reason: 'Appended after main lifts on a lighter training day.',
      }
    }
    remaining--
  }

  // Not stacked on a heavy day in a SHORT session for a beginner or low recovery (Sal/Margaret, 14 Nov 2026). Their
  // rest-day share is gone (above), and moving it onto the heaviest day ran a 30-45 minute "Full Body Power" day over
  // its time (the constraint audit, 111 plans). With 45 minutes or more the brief post-lift block stays: without it a
  // three-day beginner on fat loss had no conditioning at all, which is the goal lost (CSCS: specificity), and a brief
  // easy block after lifting is standard practice when the time is there.
  // ...BUT THE GOAL'S CONDITIONING IS NEVER LOST (22 Nov 2026, the persona audit's C10): with every training day a heavy
  // one (a full-body split has no light day) the skip above left a beginner or low-recovery trainee on fat loss with no
  // conditioning at all, every week, though the comment above promises it "inside the chosen sessions". So when nothing
  // has been placed yet, ONE short session of its own on the day with the least lifting: it is not added to the lifting
  // time (an independent session never is), so the time asked for and the beginner cap are untouched. CSCS, mine: about
  // 20 easy minutes is the smallest aerobic dose that counts (ACSM), and its own session keeps it off the heavy work.
  const careful = noRestDayActivity && isTimeLimited
  const placedAlready = days.some(d => d.recommendedCardio && d.focus !== OPTIONAL_CARDIO_FOCUS)
  const leastLifting = [...heavyDays].sort((a, b) => a.exercises.reduce((n, e) => n + (e.sets ?? 0), 0) - b.exercises.reduce((n, e) => n + (e.sets ?? 0), 0))
  for (const day of careful ? (placedAlready ? [] : leastLifting.slice(0, 1)) : heavyDays) {
    if (remaining <= 0) break
    // 20-30 MINUTES HAS NO ROOM FOR A BLOCK AFTER LIFTING (15 Nov 2026, CSCS): ten minutes on top of a 25-minute
    // session is a 35-minute session. The goal's conditioning stays, as its own short session, as on a light day.
    if (duration === '20-30' || careful) {
      const block = careful ? { ...cardioForGoal.independentBlock, duration: Math.min(cardioForGoal.independentBlock.duration, 20) } : cardioForGoal.independentBlock
      day.recommendedCardio = {
        ...block,
        timing: 'independent_session',
        reason: 'Scheduled as a separate session to preserve your strict lifting window.',
      }
      day.conditioning_note = `Independent session: ${block.activity} (${block.duration} min)`
      remaining--
      continue
    }
    day.conditioning_note = `${cardioForGoal.heavyDayBrief.activity} (${cardioForGoal.heavyDayBrief.duration} min)`
    day.recommendedCardio = {
      ...cardioForGoal.heavyDayBrief,
      timing: 'post_session',
      reason: 'Brief conditioning post-lift to avoid interference with heavy compound work.',
    }
    remaining--
  }
}

// ---------------------------------------------------------------------------
// MAIN PLAN GENERATION — strict 5-stage pipeline
// ---------------------------------------------------------------------------

/**
 * Runs the filter pipeline only, returning the exercises this user may
 * actually be given. Periodization needs this so a rotated variation cannot
 * escape the equipment, injury and skill constraints.
 */
const notLate = (e: ExerciseEntry): boolean => !PREGNANCY_LATE_EXCLUDED.has(e.name) && !(e.parent && PREGNANCY_LATE_EXCLUDED.has(e.parent)) && !pregnancyExclusionLate(e)

/**
 * THE MOVES OF THIS PATTERN THE DAY-ONE RULE HOLDS BACK, for a road with nothing else of the pattern to offer (25 Dec 2026):
 * holding a move back is a choice of version, never a reason for a week to lose its last row. Every hard stop still
 * applies: this is the plan's own pool, which has been through the kit, injury, pregnancy and ban stages.
 */
export function heldBackForPattern(profile: UserProfile, exclusions: string[], pattern: MovementPattern): ExerciseEntry[] {
  return getConstrainedPool(profile, exclusions, { template: true, skipStyle: true }).filter(e => e.movement_pattern === pattern && e.mechanics_tier !== 'primer')
}

export function getConstrainedPool(
  profile: UserProfile,
  exclusions: string[] = [],
  /**
   * `skipStyle` runs every stage BUT the style one. Generation never passes
   * it; the swap shortlist does, on Ashley's ruling of 18 Sep 2026 (show
   * off-style options, below the ones that match, with a line saying so).
   *
   * Style is the only one of the four stages that can be relaxed, and the
   * reason is already written at `stageStyleFilter`: *"style is a preference,
   * not a safety constraint — unlike equipment (you physically don't have the
   * kit) or injury (it will hurt you)"*. Skill stays because a novice offered
   * an advanced movement is the same kind of harm as the injury one.
   *
   * It is an OPTION on this function rather than a second pipeline next to it
   * so the two can never drift — the mistake `getExerciseCompatibilityWarnings`
   * records, where a hand-rolled equipment test quietly disagreed with the
   * real filter for weeks.
   */
  opts: {
    skipStyle?: boolean
    /** Which block (0 = the first) the harder bodyweight versions are read for (first-block.ts). Absent: the first, the
     *  version anyone can do, which is what every edit road offers. */
    block?: number
    /**
     * THE PLAN'S OWN POOL (25 Dec 2026, plans-to-nine wave 1, the second fix round): every move his kit, injuries, health,
     * style and level allow, the ones held back on day one included. Generation builds the week from it, so no pass ever
     * meets a pool with a hole in it, and THEN each held-back move becomes the version he can do (withDayOneVersions).
     */
    template?: boolean
  } = {},
): ExerciseEntry[] {
  const throwaway: ConstraintTrace = {
    equipment_filtered: [], injury_filtered: [], style_filtered: [], skill_filtered: [],
    time_cap_adjusted: [], exclusion_filtered: [], structure_adjusted: [],
    pool_size_after_each_stage: { equipment: 0, injury: 0, style: 0, skill: 0, final: 0 },
  }
  let pool = EXERCISE_DATABASE.filter(
    e => !e.retired && !(opts.template && DAY_ONE_VERSIONS.has(e.name)) && !exclusions.some(ex => ex.toLowerCase() === e.name.toLowerCase())
  )
  pool = stageEquipmentFilter(pool, profile, throwaway)
  const equipmentOnly = [...pool]
  pool = stageInjuryFilter(pool, [...pool], profile.injuries || [], throwaway)
  pool = stageRehabOnlyFilter(pool, getFlaggedJoints(profile.injuries || []), throwaway)
  pool = stagePregnancyFilter(pool, equipmentOnly, isPregnant(profile), throwaway, getFlaggedJoints(profile.injuries || []), healthCautionApplies(profile))
  pool = stageEasyCardioFilter(pool, profile, throwaway)
  const beforeStyle = pool
  if (!opts.skipStyle) {
    pool = stageStyleFilter(pool, profile.training_style || 'hybrid', throwaway, getFlaggedJoints(profile.injuries || []), (equipmentTierFor(profile) || 'full_gym'))
  }
  pool = stageSkillFilter(pool, profile.training_experience || 'novice', throwaway)
  pool = stageOlderBeginnerFilter(pool, profile, throwaway)
  // FROM 28 WEEKS PREGNANT, OR WITH NO DUE DATE, on every road that knows its week (edit-week.ts forWeek): a hard stop, so
  // before the versions, which then fill whatever it empties.
  if (profile.plan_week?.late) pool = pool.filter(notLate)
  if (opts.template) return pool
  return stageFirstBlockFilter(pool, profile, opts.block ?? profile.plan_week?.block ?? 0, throwaway, profile.plan_week?.late ? beforeStyle.filter(notLate) : beforeStyle)
}

/**
 * Swap-dead-end fix: the free-entry search in ExercisePlan.tsx's swap dialog
 * deliberately searches the FULL catalog, not getConstrainedPool's filtered
 * output — a constraint-valid alternative can dead-end (every ranked option
 * also unavailable in the gym right now), and the fix is to let the user
 * pick anything and see why it might not fit, not to keep hiding options.
 * Reuses the exact equipment/injury logic stageEquipmentFilter/
 * stageInjuryFilter apply during generation, just reporting instead of
 * dropping. Style and skill are deliberately not checked here — those are
 * softer fit signals the ranked list already optimizes for, not hard
 * physical constraints worth blocking a user's own explicit pick over.
 */
export function getExerciseCompatibilityWarnings(
  exercise: ExerciseEntry,
  profile: UserProfile,
  exclusions: string[] = [],
): string[] {
  const warnings: string[] = []

  // ASK THE GENERATOR'S OWN PREDICATE, don't re-implement it. This block used
  // to filter every listed implement itself, which quietly disagreed with
  // isEquipmentAllowed on `equipment_alternatives` entries — interchangeable
  // implements, where ONE present is enough ("straddle bar or use landmine").
  // A home_gym user browsing T-Bar Rows was told "Needs t-bar" for an exercise
  // generation considers fully allowed, i.e. the warning contradicted the
  // filter this function's own doc comment claims to reuse. Found 9 Sep 2026
  // while auditing the equipment labels (roadmap item 11).
  const tier = profile.equipment_access || 'full_gym'
  const allowedEquipment = allowedEquipmentFor(profile)
  if (allowedEquipment && !isEquipmentAllowed(exercise, profile)) {
    const missing = exercise.equipment.filter(eq => !allowedEquipment.has(eq))
    // An alternatives entry only reaches here with NOTHING present, so listing
    // the misses with "or" is accurate: any one of them would do.
    const joiner = exercise.equipment_alternatives ? ' or ' : ', '
    // WITH A KIT LIST THE REASON IS WHAT THEY SAID, not a tier. "Outside your
    // minimalist equipment" was printed on a dumbbell bench press for a man who
    // owns dumbbells and a bench (test log H1); once somebody has told the app
    // what they have, the tier's name is no longer why. With no list, the
    // sentence is exactly what it was.
    warnings.push(kitOf(profile)
      ? `Needs ${missing.join(joiner)} — not in the kit you've told me you have.`
      : `Needs ${missing.join(joiner)} — outside your ${tier.replace(/_/g, ' ')} equipment.`)
  }

  // PREGNANT (his "Exercise rules only"): a move the plan leaves out says so when picked from the whole catalogue.
  const pregnancyWhy = isPregnant(profile) ? pregnancyExclusion(exercise) : null
  if (pregnancyWhy) warnings.push(pregnancyWarning(pregnancyWhy))
  // A HEALTH TICK (25 Dec 2026): said, with the jump training's own sentence, and still his to pick (his 28 Nov ruling).
  else if (healthLeavesOut(profile, exercise)) warnings.push(WORKOUT_TYPE_WORDS.jumpsHeld[healthConditionsKnown(profile) ? 'health' : 'not_known'])

  const flaggedJoints = new Set<string>()
  for (const injury of profile.injuries || []) {
    const joints = INJURED_JOINTS[injury]
    if (joints) joints.forEach(j => flaggedJoints.add(j))
  }
  // Warn on CONTRAINDICATION, not participation. A movement deliberately
  // included as rehab for the injured joint (Band Pull-Aparts for a
  // shoulder) does load that joint — warning "you've flagged an injury
  // there" about it would contradict the reason it's in the plan.
  //
  // "Good for" rather than the "Chosen to help" this said until rehab was
  // actually prescribed. That older wording was simply false — nothing
  // chose anything, the movement had arrived by luck of the shuffle. It is
  // true now for the guaranteed rehab slot, but this function sees only an
  // exercise and a profile, never which slot placed it, so it still fires
  // on an indicated movement that a perfectly ordinary accessory slot
  // happened to pick. "Good for" is true in both cases and needs no
  // provenance threaded down here to stay true.
  if (isIndicatedFor(exercise, flaggedJoints)) {
    warnings.push(`Good for your ${jointListDisplay(exercise.indicated_joints ?? [])} — keep it light and controlled.`)
  } else {
    const conflictingJoints = contraindicatedJoints(exercise).filter(j => flaggedJoints.has(j))
    if (conflictingJoints.length > 0) {
      warnings.push(`Loads your ${jointListDisplay(conflictingJoints)} — you've flagged an injury there.`)
    }
  }

  if (exclusions.some(ex => ex.toLowerCase() === exercise.name.toLowerCase())) {
    warnings.push(`You've previously banned this exercise.`)
  } else if (exercise.parent && exclusions.some(ex => ex.toLowerCase() === exercise.parent!.toLowerCase())) {
    // A near-copy of a lift she banned: the same lift with another grip, so the mark is the parent's.
    warnings.push(`You've banned ${exercise.parent}, and this is a version of it.`)
  }

  return warnings
}

/**
 * LOW RECOVERY TRAINS FOUR DAYS AT MOST, AND THE SCREEN SAYS WHICH WENT (his ruling 22 Nov 2026, "b", from three options
 * after the persona audit found it silent: keep the days, light; drop to four and say why; or train every day chosen).
 * Low recovery (poor sleep, high stress, a physical job, or a counted second sport taking a notch: effectiveRecoveryCapacity)
 * cannot absorb five or more sessions a week; it had trimmed the LAST chosen day, so six chosen days became five and nobody
 * was told. Now four, spread as evenly round the week as the chosen days allow (a coach separates them, never Monday to
 * Thursday in a row), the earliest of equally spread choices. The days are the ones he chose; this only rests some.
 * One function for the generator and the Exercise screen's line, so the two cannot disagree. Empty for everyone else.
 */
const LOW_RECOVERY_MAX_DAYS = 4
const WEEK_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
/**
 * CAN HIS OWN POOL MAKE A CLASS-STYLE SESSION? (P3b, the lead's review item 9.) The class day was decided before any
 * class format existed, so a pool too thin for one (pregnancy and injuries together, little kit) lost a lifting day to
 * nothing. Now the day is taken only when the session it is for can be built: the same pool, gates and builder the week
 * uses. Cheap when classes are not picked.
 */
export function classSessionPossible(profile: UserProfile, exclusions: string[] = []): boolean {
  if (!enjoyedTrainingOf(profile).includes('classes') || isStartingOut(profile)) return false
  const pool = gatedPool(typesPoolFor(profile, exclusions), profile)
  return classFormat(profile, pool, { weekInBlock: 1, blockIndex: 0, isDeload: false }) != null
}

/**
 * THE ONE POOL HIS FORMATS AND JUMPS DRAW FROM, on generation and on every edit road (P3d, items B and C): the
 * constrained pool (style skipped) under his never-again bans, the road's own list joined with the standing one, and no
 * near-copy or same-family move of a banned one (workout-types.ts barredByBan).
 */
export function typesPoolFor(profile: UserProfile, exclusions: readonly string[] = []): Set<string> {
  const bans = withStandingExclusions(exclusions)
  // Every version he reaches by the last block (first-block.ts); the station's own rung picks the one for the week.
  const pools = [0, 3].flatMap(block => getConstrainedPool(profile, bans, { skipStyle: true, block }))
  return new Set(pools.map(e => e.name).filter(n => !barredByBan(n, bans)))
}

/**
 * SEVEN CHOSEN DAYS ARE SIX AND A REST DAY (25 Dec 2026, plans-to-nine wave 1; CSCS, the lead's, as running.ts has always
 * held for a runner). Training is absorbed on the days off it, and every level's guidance keeps at least one full rest
 * day a week. The day that rests: one with no sport on it, Sunday first, then midweek. One function for the generator
 * and the Exercise screen's line. Null under seven days, and for a runner (chooseRunningDays rests his day).
 */
export function restDayForSeven(profile: Pick<UserProfile, 'training_days' | 'concurrent_activities' | 'running_goal'>): string | null {
  const chosen = (profile.training_days || []).filter(d => d.available).map(d => d.day)
  if (chosen.length < 7 || runningGoalOf(profile)) return null
  const sport = activityDays(profile.concurrent_activities)
  const order = ['Sunday', 'Wednesday', 'Thursday', 'Saturday', 'Tuesday', 'Friday', 'Monday']
  return order.find(d => chosen.includes(d) && !sport.has(d)) ?? 'Sunday'
}
/**
 * The profile the plan is built from: his own, with the seventh day resting. The same object under seven days, and where low
 * recovery rests days already; with three cardio days beside its four lifting days low recovery rests none, and the least
 * recovered person was the only one training all seven (the review of wave 1, 25 Dec 2026).
 */
export function withRestDay<P extends UserProfile>(profile: P, exclusions: string[] = []): P {
  const rest = daysDroppedForRecovery(profile, exclusions).length > 0 ? null : restDayForSeven(profile)
  return rest ? { ...profile, training_days: profile.training_days.map(d => (d.day === rest ? { ...d, available: false } : d)) } : profile
}

/** The days rested for low recovery. `exclusions`: his never-again bans, so the class day is decided on the same pool
 *  generation decides it on (P3d item H); the standing list is joined in either way. */
export function daysDroppedForRecovery(profile: UserProfile, exclusions: string[] = []): string[] {
  // (Read from all the days he chose: where low recovery rests days, its own week already holds the seventh.)
  if (effectiveRecoveryCapacity(profile) !== 'low') return []
  let chosen = (profile.training_days || []).filter(d => d.available).map(d => d.day)
  const lifting = liftingDaysFor(profile, isStartingOut(profile), classSessionPossible(profile, exclusions))
  if (lifting) chosen = chosen.filter(d => lifting.has(d))
  if (chosen.length <= LOW_RECOVERY_MAX_DAYS) return []
  const idx = chosen.map(d => WEEK_ORDER.indexOf(d)).filter(x => x >= 0).sort((a, b) => a - b)
  let best: number[] = []
  let bestScore = -1
  const choose = (start: number, picked: number[]) => {
    if (picked.length === LOW_RECOVERY_MAX_DAYS) {
      // The shortest gap between two sessions round the week, then the next shortest: the most even spread wins.
      const gaps = picked.map((x, k) => ((picked[(k + 1) % picked.length] - x) + 7) % 7 || 7).sort((a, b) => a - b)
      const score = gaps[0] * 10 + gaps[1]
      if (score > bestScore) { bestScore = score; best = [...picked] }
      return
    }
    for (let k = start; k < idx.length; k++) choose(k + 1, [...picked, idx[k]])
  }
  choose(0, [])
  return idx.filter(x => !best.includes(x)).map(x => WEEK_ORDER[x])
}


/**
 * LOW RECOVERY TRAINS A SHORTER SESSION (11 Dec 2026, the lead's CSCS ruling, narrowing item 7's top-up for low recovery
 * only): fewer exercises at 3 sets, the main lift and pattern coverage kept, about three quarters of a high-recovery
 * peer's working sets, and the spare time offered as optional mobility. Accessories start at 3 sets, so the 0.75 set
 * multiplier no longer bites; measured, with the top-up open to low recovery its days were refilled with work to the
 * clock (87% of high's sets, 2,477 of 9,216 plans tripping the scorer's 75%), and an exercise cap alone moved little
 * (the track's required slots fill the day whatever the cap). So: the week is weighed against the same person's
 * high-recovery week and gives up whole spare accessories (trimLowRecoveryWeek), and the mesocycle's set top-up is sized
 * to three quarters of the time (workBudgetSeconds). The optional filler still sizes to the whole session.
 */
const LOW_RECOVERY_WORK_SHARE = 0.75
function workBudgetSeconds(profile: Pick<UserProfile, 'session_duration_preference' | 'recovery_capacity' | 'concurrent_activities'>): number {
  const budget = getDurationBudgetSeconds(profile.session_duration_preference || '45-60')
  return effectiveRecoveryCapacity(profile) === 'low' ? Math.round(budget * LOW_RECOVERY_WORK_SHARE) : budget
}
/** A week's working sets as its loading weeks will carry them (an accessory at its loading floor), primers as written. */
function loadingWeekVolume(days: WorkoutDay[], profile: UserProfile): number {
  return days.reduce((n, d) => n + d.exercises.reduce((a, ex) => {
    const entry = findEntry(ex.name)
    if (!entry || entry.mechanics_tier === 'cardio' || typeof ex.sets !== 'number') return a
    return a + (entry.mechanics_tier === 'primer' ? ex.sets : Math.max(loadingSetFloor(entry, profile), ex.sets))
  }, 0), 0)
}
let buildingRecoveryReference = false
/**
 * The sets of the same person's week at high recovery, on its own fixed random stream so this plan's own draws are untouched:
 * high EFFECTIVELY, whatever made this one low (a stated low, or a hard sport's notch), with its sports kept on the schedule
 * but out of the notch, so a notch-made low and a stated low are weighed against the same week.
 */
function highRecoveryWeekSets(profile: UserProfile, exclusions: string[]): number {
  const saved = randomSource
  buildingRecoveryReference = true
  try { randomSource = seededRngFromKey('low-recovery-reference'); return loadingWeekVolume(generateExercisePlan(recoveryReferenceProfile(profile), exclusions).plan, profile) }
  finally { randomSource = saved; buildingRecoveryReference = false }
}
/** The same person at HIGH recovery effectively (a stated low, or a hard sport's notch): sports kept, out of the notch. */
export function recoveryReferenceProfile(profile: UserProfile): UserProfile {
  return { ...profile, recovery_capacity: 'high', concurrent_activities: (profile.concurrent_activities ?? []).map(a => ({ ...a, keep_full_volume: true })) }
}
export function trimLowRecoveryWeek(days: WorkoutDay[], profile: UserProfile, exclusions: string[], required: Set<string>, trace: ConstraintTrace): WorkoutDay[] {
  if (buildingRecoveryReference || effectiveRecoveryCapacity(profile) !== 'low' || isStartingOut(profile)) return days
  const ratio = RECOVERY_SET_MULTIPLIER.low / RECOVERY_SET_MULTIPLIER.high
  // Aimed at 0.93 of the ratio: the reference is weighed at its loading floor, and a high-recovery week fills its time
  // with extra items that week 1 then carries at 2 sets, so the proxy overstates it (measured: 0.75 of the proxy landed
  // at 0.79-0.86 of the real week on a quarter of the grid).
  const target = Math.round(highRecoveryWeekSets(profile, exclusions) * ratio * 0.93)
  const flagged = getFlaggedJoints(profile.injuries ?? [])
  // EACH PLANE ITS OWN PATTERN (the lead's review T1, 11 Dec 2026): a Lat Pulldown and a Cable Row are not one pattern,
  // nor an overhead press and a bench, so the trim never reads a week's only vertical pull as covered by its rows.
  const group = (p: string | undefined) => p
  const isCore = (e: ExerciseEntry | undefined) => e?.movement_pattern === 'core' && e.mechanics_tier !== 'primer'
  // WORK PUT IN FOR A SHORT MUSCLE IS KEPT, AND OTHER WORK GOES FOR IT (26 Dec 2026, wave 2): protected, it had left the week two to five
  // sets over what the trim gave before. So the week is trimmed once as if it were not protected, to see the size that gives,
  // then with it kept, down to that size, where a movement may be left on one other day instead of two. So are two
  // full-body days that were a lifting day and a lighter one.
  const added = new Set(trace.volume_added ?? []), pair = days.filter(d => d.exercises.length > 0).length <= 2 && !!twoDaysOnceSplit(profile.fitness_goal || 'hypertrophy', profile.workout_split_preference || 'ai_recommendation', profile.training_style || 'hybrid')
  const trimTo = (goal: number, keep: (name: string) => boolean, days2: number, note: boolean) => {
  let out = days.map(d => ({ ...d, exercises: d.exercises.slice() }))
  for (let guard = 0; guard < 40 && loadingWeekVolume(out, profile) > goal; guard++) {
    const trunkInWeek = out.reduce((n, d) => n + d.exercises.filter(ex => isCore(findEntry(ex.name))).length, 0)
    const planeSets = (pred: (o: ExerciseEntry) => boolean) => out.reduce((n, d) => n + d.exercises.reduce((a, x) => {
      const y = findEntry(x.name)
      return a + (y && y.mechanics_tier !== 'primer' && pred(y) && typeof x.sets === 'number' ? Math.max(loadingSetFloor(y, profile), x.sets) : 0)
    }, 0), 0)
    const weekPush = planeSets(o => o.movement_pattern === 'horizontal_push' || o.movement_pattern === 'vertical_push')
    const weekPull = planeSets(o => o.movement_pattern === 'horizontal_pull' || o.movement_pattern === 'vertical_pull')
    const candidates: { di: number; i: number; iso: number; setsOnDay: number }[] = []
    out.forEach((d, di) => {
      const entries = d.exercises.map(ex => findEntry(ex.name))
      if (trainingSlotCount(entries) <= 3) return
      const anchorEx = dayAnchorExercise(d.exercises)
      const setsOnDay = loadingWeekVolume([d], profile)
      d.exercises.forEach((ex, i) => {
        const e = entries[i]
        if (!e || e.mechanics_tier === 'primer' || e.mechanics_tier === 'cardio' || e.mechanics_tier === 'tier1_compound') return
        // REQUIRED WORK STAYS (the lead's review T1): a lift the week needs for its pattern coverage (weeklyRequiredNames:
        // a required slot, its substitute, a leg-support lift on an upper day, the rehab drill) is never the trim's.
        if (ex.tier === 'tier_1_primary' || ex === anchorEx || isIndicatedFor(e, flagged) || keep(ex.name)) return
        const role = getVolumeRole(e)
        if (role === 'main' || role === 'conditioning') return
        if (isCore(e) && trunkInWeek - 1 < 2) return
        // Never the last of its pattern on the day, unless the week keeps it at least twice elsewhere (CSCS: each pattern
        // trained twice a week is the frequency standard; low recovery gives up the third and later exposures).
        const onDay = entries.some((o, j) => j !== i && !!o && o.mechanics_tier !== 'primer' && group(o.movement_pattern) === group(e.movement_pattern))
        // DAYS, not exercises (T1): two rows on one other day are one exposure, not two.
        const elsewhere = out.reduce((n, od, k) => n + (k !== di && od.exercises.some(x => { const y = findEntry(x.name); return !!y && y.mechanics_tier !== 'primer' && group(y.movement_pattern) === group(e.movement_pattern) }) ? 1 : 0), 0)
        // (The big patterns only: an isolation lift is the first thing a coach gives up for recovery, whatever else trains
        // that muscle this week.)
        const MAJOR = ['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'knee_dominant', 'hip_hinge', 'single_leg', 'carry']
        if (MAJOR.includes(group(e.movement_pattern) ?? '') && !onDay && elsewhere < days2) return
        // ...never what the day's name promises (dayHoldsDefiningWork, the scorer's and the generator's one question: a
        // "Push & Press" day lost its only overhead press, 11 Dec 2026)...
        const rest = entries.filter((o, j): o is ExerciseEntry => j !== i && !!o)
        if (!dayHoldsDefiningWork(d.focus, rest)) return
        // ...and a day that presses keeps its last pull: the week's "a day that presses also pulls" pass adds one back
        // in loading weeks only, so the exercise changed inside the block at its deload (his 16 Nov ruling, 11 Dec 2026).
        const isPressE = (o: ExerciseEntry) => o.movement_pattern === 'horizontal_push' || o.movement_pattern === 'vertical_push'
        const isPullE = (o: ExerciseEntry) => o.movement_pattern === 'horizontal_pull' || o.movement_pattern === 'vertical_pull'
        if (isPullE(e) && rest.some(o => o.mechanics_tier !== 'primer' && isPressE(o)) && !rest.some(o => o.mechanics_tier !== 'primer' && isPullE(o))) return
        // ...and never takes the week out of the push:pull band the balance pass holds (pulling 1 to 1.5 times pushing),
        // or further out of it. Inert while a plane covered its pair; with each plane its own pattern (T1) it binds on
        // longer weeks (measured 11 Dec 2026: 12 of 72 sampled weeks had a press or pull taken, several left push-heavy).
        const exSets = Math.max(loadingSetFloor(e, profile), typeof ex.sets === 'number' ? ex.sets : 0)
        if (isPullE(e) && weekPull - exSets < weekPush) return
        if (isPressE(e) && weekPull > (weekPush - exSets) * 1.5) return
        candidates.push({ di, i, iso: e.mechanics_tier === 'tier3_isolation' ? 0 : 1, setsOnDay })
      })
    })
    if (candidates.length === 0) break
    candidates.sort((a, b) => b.setsOnDay - a.setsOnDay || a.iso - b.iso || b.i - a.i)
    const { di, i } = candidates[0]
    const gone = out[di].exercises[i]
    if (note) trace.structure_adjusted.push({ exercise: gone.name, stage: 'structure', reason: `low recovery trains about three quarters of the volume, in fewer exercises at full sets — dropped "${gone.name}" from ${out[di].day}` })
    out = out.map((d, k) => k === di ? { ...d, exercises: d.exercises.filter((_, j) => j !== i) } : d)
  }
  return out
  }
  const plain = added.size > 0 ? Math.max(target, loadingWeekVolume(trimTo(target, n => required.has(n) && !added.has(n), 2, false), profile)) : target
  const out = trimTo(plain, n => required.has(n), pair || added.size > 0 ? 1 : 2, true)
  const over = loadingWeekVolume(out, profile) - plain
  for (const d of out) d.exercises = d.exercises.map(ex => (added.has(ex.name) ? { ...ex, week_over: -1 } : ex))
  if (over > 0 && (pair || added.size > 0)) { const row = out.flatMap(d => d.exercises).find(ex => findEntry(ex.name)?.mechanics_tier !== 'primer'); if (row) row.week_over = over }
  // A pair that lost a partner is no longer a pair.
  return out.map(d => {
    const counts = new Map<string, number>()
    for (const ex of d.exercises) if (ex.superset_label) counts.set(ex.superset_label[0], (counts.get(ex.superset_label[0]) ?? 0) + 1)
    return { ...d, exercises: d.exercises.map(ex => ex.superset_label && (counts.get(ex.superset_label[0]) ?? 0) < 2 ? { ...ex, superset_label: undefined, rest: ex.rest === 'alternate' ? '60s' : ex.rest } : ex) }
  })
}

/** The hamstring step of a full-body week (balanceWeeklyStructure): allowed, and whether it put anything in this time. */
const hamstringWork = { on: true, put: false }
/** The base week. Where the hamstring step put work in, the week drawn without it goes along (`drawn_without`), for generateMesocycle to weigh. */
export function generateExercisePlan(chosenProfile: UserProfile, exclusions: string[] = []): PlanResult {
  // ENTRY POINT A (docs/plans/session-blueprints/build-plan.md): the week the session blueprints write, where the switch is on and they cover this person.
  if (BLUEPRINTS_IN_BUILD && planSource() === 'blueprint' && !buildingRecoveryReference) {
    const sheet = blueprintPlanFor(withRestDay(chosenProfile, exclusions), exclusions)
    const none = () => []
    if (sheet) return { plan: sheet.block(0), requiredNames: [], constraint_trace: { equipment_filtered: none(), injury_filtered: none(), style_filtered: none(), skill_filtered: none(), time_cap_adjusted: none(), exclusion_filtered: none(), structure_adjusted: none(), pool_size_after_each_stage: { equipment: 0, injury: 0, style: 0, skill: 0, final: 0 } } }
  }
  if (!hamstringWork.on || buildingRecoveryReference) return buildExercisePlan(chosenProfile, exclusions)
  const dice = randomSource, thrown: number[] = []
  let next = 0
  try {
    hamstringWork.put = false
    randomSource = () => { const x = dice(); thrown.push(x); return x }
    const made = buildExercisePlan(chosenProfile, exclusions)
    if (!hamstringWork.put || !made.plan[0]) return made
    hamstringWork.on = false
    randomSource = () => (next < thrown.length ? thrown[next++] : dice())
    made.plan[0].drawn_without = buildExercisePlan(chosenProfile, exclusions).plan
    return made
  } finally { randomSource = dice; hamstringWork.on = true }
}
function buildExercisePlan(chosenProfile: UserProfile, exclusions: string[] = []): PlanResult {
  const profile = withRestDay(chosenProfile, exclusions)
  const trace: ConstraintTrace = {
    equipment_filtered: [],
    injury_filtered: [],
    style_filtered: [],
    skill_filtered: [],
    time_cap_adjusted: [],
    exclusion_filtered: [],
    structure_adjusted: [],
    pool_size_after_each_stage: { equipment: 0, injury: 0, style: 0, skill: 0, final: 0 },
  }

  const trainingStyle: TrainingStyle = profile.training_style || 'hybrid'
  const styleConfig = STYLE_CONFIGS[trainingStyle]
  const duration = profile.session_duration_preference || '45-60'
  // The work is sized to workBudgetSeconds (low recovery: three quarters, the rest optional); the warm-up is reserved
  // from the whole session. (Without it his own low-recovery week went back to 2-set rows: measured 11 Dec 2026.)
  const totalBudgetSeconds = workBudgetSeconds(profile)
  // Hold time back for the warm-up BEFORE exercises are allocated. Adding a
  // warm-up after the fact would push every session past the length the user
  // told us they have.
  const warmupReserve = getWarmupReserveSeconds(getDurationBudgetSeconds(duration))
  const budgetSeconds = totalBudgetSeconds - warmupReserve
  const experience = getExperienceConfig(profile.training_experience)
  const counts = capCountsForLength(adjustCountsForExperience(
    getExerciseCountForDuration(duration),
    experience,
  ), duration, profile.training_experience, effectiveRecoveryCapacity(profile) === 'low')
  const policy = getGoalPolicy(profile.fitness_goal || 'hypertrophy')

  // Compute feasible required patterns based on equipment & injury constraints
  const feasiblePatterns = getFeaibleRequiredPatterns(
    styleConfig,
    (equipmentTierFor(profile) || 'full_gym'),
    profile.injuries || []
  )

  // Pre-filter: retired entries, then manual exclusions
  // (A version of a move the day-one rule brought is never picked for its own sake: withDayOneVersions puts it in.)
  let pool = EXERCISE_DATABASE.filter(e => {
    if (e.retired || DAY_ONE_VERSIONS.has(e.name)) return false
    const excluded = exclusions.some(ex => ex.toLowerCase() === e.name.toLowerCase())
    if (excluded) {
      trace.exclusion_filtered.push({
        exercise: e.name,
        stage: 'exclusion',
        reason: 'manually excluded by user',
      })
    }
    return !excluded
  })

  // STAGE 1: Equipment
  pool = stageEquipmentFilter(pool, profile, trace)

  // STAGE 2: Injury (replacements sourced from equipment-filtered pool only)
  const equipmentOnly = [...pool]
  pool = stageInjuryFilter(pool, [...pool], profile.injuries || [], trace)
  pool = stageRehabOnlyFilter(pool, getFlaggedJoints(profile.injuries || []), trace)
  pool = stagePregnancyFilter(pool, equipmentOnly, isPregnant(profile), trace, getFlaggedJoints(profile.injuries || []), healthCautionApplies(profile))
  pool = stageEasyCardioFilter(pool, profile, trace)

  // STAGE 3: Style
  pool = stageStyleFilter(pool, trainingStyle, trace, getFlaggedJoints(profile.injuries || []), (equipmentTierFor(profile) || 'full_gym'))

  // STAGE 4: Skill / experience
  pool = stageSkillFilter(pool, profile.training_experience || 'novice', trace)
  pool = stageOlderBeginnerFilter(pool, profile, trace)

  trace.pool_size_after_each_stage.final = pool.length

  // Build the weekly plan.
  // `|| []` is a backstop, not the contract: training_days is required and
  // array-typed on UserProfile for BOTH plan formats, and assembleProfile
  // always writes all seven entries. The guard exists because an undefined
  // here used to throw outright rather than degrade — an unhelpful failure
  // mode for a field a malformed stored row could plausibly be missing.
  let availableDays = (profile.training_days || []).filter(d => d.available)
  // A RUNNING GOAL (his 13 Nov 2026 strategy, slice 6; running.ts): the run days are taken out before anything is
  // split, so lifting is planned for the days left to it. generateMesocycle adds the runs back, week by week.
  {
    const lifting = liftingDaysFor(profile, isStartingOut(profile), classSessionPossible(profile, exclusions))
    if (lifting) availableDays = availableDays.filter(d => lifting.has(d.day))
  }
  {
    const dropped = new Set(daysDroppedForRecovery(profile, exclusions))
    if (dropped.size) availableDays = availableDays.filter(d => !dropped.has(d.day))
  }
  const splitPref = profile.workout_split_preference || 'ai_recommendation'
  const besideCardio = splitBesideCardio(profile, availableDays.length, splitPref)
  // (The high-recovery week a low-recovery one is held against keeps the two days it had: a second full-body day is where his
  // sets go, never a reason for more of them.)
  const onceTwo = buildingRecoveryReference && availableDays.length <= 2 ? twoDaysOnceSplit(profile.fitness_goal, splitPref, trainingStyle) : null
  const baseSplit = besideCardio ?? onceTwo ?? getSplitForDays(availableDays.length, profile.fitness_goal, splitPref, trainingStyle)
  // THE LIGHTER SESSIONS GO ON THE CLASS DAYS. Day-to-focus was purely
  // positional — day 1 got track 1 — so a trainee with Muay Thai on Tuesday
  // and Thursday evenings could be handed the heavy leg day the morning of a
  // kicking class, because nothing here knew the class existed. This is a
  // PERMUTATION of the same tracks: the week's total work is unchanged, only
  // which weekday carries which session. With no concurrent activity it
  // returns the split untouched, which is what keeps every other plan on the
  // grid byte-identical (proven by scripts/fingerprint-plans.ts, before and
  // after). Ashley's ruling, 6 Sep 2026, over also cutting volume.
  //
  // REVERSED FOR A HARD SPORT, 20 Dec 2026 (his ruling "Heavy on class days"; hard-days.ts placeLegDaysForHardSport): the
  // reorder above now sees only the EASY classes, and the week's heavy leg sessions are then placed ON the hard class days
  // (hard days hard, easy days easy), the days either side kept light. Both are permutations of the same tracks.
  const easyClassDays = activityDays((profile.concurrent_activities ?? []).filter(a => !activityCountsAsLoad(a)))
  const { tracks: easyPlaced } = reorderTracksForClassDays(availableDays, baseSplit, easyClassDays)
  const split = placeLegDaysForHardSport(availableDays.map(d => d.day), easyPlaced, profile.concurrent_activities, isLegMainTrack)


  const weeklyUsed = new Set<string>()
  const allSelectedNames = new Set<string>()
  const weeklyAppearanceCount = new Map<string, number>()
  // Accumulated across every day — fed to balanceWeeklyStructure so it
  // never swaps away or removes an exercise that's the one thing satisfying
  // a Fix 1 required-slot guarantee elsewhere in the week.
  const weeklyRequiredNames = new Set<string>()

  // Every day's name is settled BEFORE any day is filled, because one day's
  // contents depend on the others': a week-support leg slot is only filled
  // where the rest of the week trains legs once. getViableTrack draws nothing
  // from the random source, so resolving up front moves no other pick.
  const planHasPowerBlock = phaseSequenceFor(profile).includes('power')
  const resolvedTracks = goalTracksFor(availableDays.map((_, index) => fullBodyTrackName(getViableTrack(split[index], pool), planHasPowerBlock)), profile.fitness_goal, pool)

  // A FIGHTER'S CARRIES, TWO DAYS A WEEK ON A MUSCLE OR FAT-LOSS GOAL (B5, the lead's open question of 11 Dec 2026;
  // CSCS, mine): the combat style asks for a loaded carry on every day, so a four-day week carried four times. A carry is
  // worth it for a fighter (grip, a stiff trunk under load, the clinch), and the sport already taxes grip hard; a coach
  // programs it once or twice a week. Past two days it takes a place the goal needs (chest, back, legs for muscle;
  // more work for fat loss). A conditioning or functional goal keeps the style's carry every day. Counted in day order.
  // The goal as the policy reads it (getGoalPolicy above: none set is hypertrophy), never the raw field (the lead's review 3d).
  //
  // AND ON EVERY GOAL, OFF THE CLASS DAYS FIRST (P1, 20 Dec 2026; CSCS, mine, narrowing B5's "a conditioning or
  // functional goal keeps the style's carry every day"). The Muay Thai panel persona (conditioning, Tue/Thu classes,
  // lifting Mon/Tue/Thu/Fri) carried on all four days, both class days included. A fighter's classes already load grip
  // and trunk hard (the clinch, pad work), and a conditioning goal is served by the conditioning work and the classes
  // themselves, not by a fourth carry: past two days a carry adds grip fatigue, not fitness. And a carry the day of a
  // class tires the grip the clinch needs that evening, so the two carry days go to the days without a class while
  // enough of them exist. Basis in BACKLOG (P1).
  const carryCap = trainingStyle === 'combat' ? COMBAT_CARRY_DAYS : Infinity
  // A day whose own track requires a carry (a fat-loss week's one "Squat & Carry") spends one of the two first.
  const carriesByTrack = (focus: TrackFocus) => !!TRACKS[focus]?.slots.some(sl => sl.required && sl.patterns.includes('carry'))
  const styleCarryAllowance = carryCap - resolvedTracks.filter(carriesByTrack).length
  const carryClassDays = trainingStyle === 'combat' ? activityDays(profile.concurrent_activities) : new Set<string>()
  // The class days give way only when the days without a class can hold every carry the week allows.
  const carryOffClassDays = carryClassDays.size > 0
    && availableDays.filter((d, i) => !carryClassDays.has(d.day) && !carriesByTrack(resolvedTracks[i])).length >= styleCarryAllowance
  let styleCarryDays = 0
  const days: WorkoutDay[] = availableDays.map((day, index) => {
    const trackFocus = resolvedTracks[index]
    const track = trackFocus === 'Squat & Legs' ? squatAndLegsFor(resolvedTracks)
      : besideCardio && /^Full Body/.test(trackFocus) ? withHinge(TRACKS[trackFocus], pool) : TRACKS[trackFocus]
    const noStyleCarry = !carriesByTrack(trackFocus) && (styleCarryDays >= styleCarryAllowance || (carryOffClassDays && carryClassDays.has(day.day)))
    const dayRequiredPatterns = noStyleCarry ? feasiblePatterns.filter(p => p !== 'carry') : feasiblePatterns
    const legDaysElsewhere = resolvedTracks.filter((focus, i) => i !== index && isLegTrack(focus)).length
    const laterFixed = resolvedTracks.slice(index + 1).map(focus => fixedLowerMainPattern(TRACKS[focus]))
    const lowerMainsLater = { squat: laterFixed.filter(p => p === 'knee_dominant').length, hinge: laterFixed.filter(p => p === 'hip_hinge').length }

    const { primer, rehab, main, requiredNames, selectionNotes } = selectExercisesForTrack(track, pool, counts, weeklyUsed, styleConfig, trace, policy, dayRequiredPatterns, weeklyAppearanceCount, profile.training_experience || 'novice', profile.session_duration_preference, getFlaggedJoints(profile.injuries ?? []), (equipmentTierFor(profile) || 'full_gym'), trainingStyle, legDaysElsewhere >= 2, lowerMainsLater, needsBeginnerSafeguards(profile) ? OLDER_BEGINNER_FOUNDATIONS : undefined)
    for (const name of requiredNames) weeklyRequiredNames.add(name)
    if (!carriesByTrack(trackFocus) && main.some(e => e.movement_pattern === 'carry')) styleCarryDays++

    // Build exercise list with sets/reps from style config
    const daySlots: { entry: ExerciseEntry; sets: number; reps: string; rest: string; restSeconds: number }[] = []

    if (primer) {
      weeklyUsed.add(primer.name)
      const sr = assignSetsRepsFromConfig(primer, styleConfig, experience, policy, profile.session_duration_preference)
      daySlots.push({ entry: primer, ...sr })
    }

    // Straight after the warm-up, before the working sets: rehab is prep for
    // the joint that's complaining, so it belongs where the joint is still
    // fresh. Deliberately NOT folded into `main` — that list is sorted by
    // tier at the end of selectExercisesForTrack, which would bury a tier3
    // quad set behind every compound in the session.
    if (rehab) {
      weeklyUsed.add(rehab.name)
      allSelectedNames.add(rehab.name)
      weeklyAppearanceCount.set(rehab.name, (weeklyAppearanceCount.get(rehab.name) ?? 0) + 1)
      const sr = assignSetsRepsFromConfig(rehab, styleConfig, experience, policy, profile.session_duration_preference)
      daySlots.push({ entry: rehab, ...sr })
    }

    for (const entry of main) {
      weeklyUsed.add(entry.name)
      allSelectedNames.add(entry.name)
      weeklyAppearanceCount.set(entry.name, (weeklyAppearanceCount.get(entry.name) ?? 0) + 1)
      const sr = assignSetsRepsFromConfig(entry, styleConfig, experience, policy, profile.session_duration_preference)
      daySlots.push({ entry, ...sr })
    }

    // STAGE 5: Time-cap optimization per day
    const preTimeCapNames = new Set(daySlots.map(s => s.entry.name))
    const optimized = stageTimeCap(daySlots, budgetSeconds, trainingStyle, policy, trace, requiredNames, namedSlotOrder(trackFocus, trainingStyle), duration, trackFocus)
    // stageTimeCap's Phase 4 can drop an exercise outright under duration
    // pressure — that name was already added to weeklyUsed/allSelectedNames
    // above, on the assumption it was staying. Left uncleared, it becomes a
    // permanent ghost: later weekly-balance passes see the name as "already
    // used this week" and refuse to place it again, even though no day
    // actually carries it — the exact shape that made a genuinely-available
    // single candidate (e.g. Pull-Ups, dropped from one day for time, then
    // unavailable to the weekly vertical_pull coverage backstop) look used
    // up when it never really was.
    const optimizedNames = new Set(optimized.map(s => s.entry.name))
    for (const name of preTimeCapNames) {
      if (!optimizedNames.has(name)) {
        weeklyUsed.delete(name)
        allSelectedNames.delete(name)
      }
    }

    // Convert to Exercise objects
    const exercises: Exercise[] = optimized.map(slot => {
      const isPrimer = slot.entry.mechanics_tier === 'primer'
      // Primers are deliberately submaximal — prescribing an RPE target on a
      // warm-up movement invites people to load it, which defeats the point.
      const intensity = isPrimer ? PRIMER_INTENSITY : experience.target_rpe
      // This is a first, unverified plan for someone we've never seen lift —
      // isFirstBlock stays true here regardless of self-reported experience.
      // No phase yet either (that's a mesocycle concept), so this always
      // comes back as a straight, flat per-set weight.
      const load = prescribeLoad(slot.entry, profile, { targetRpeLabel: intensity, isFirstBlock: true, sets: slot.sets })
      const assistance = isPrimer ? null : prescribeAssistance(slot.entry, profile, 1, false)
      return {
        id: slot.entry.id,
        name: slot.entry.name,
        sets: slot.sets,
        reps: slot.reps,
        rest: slot.rest,
        substitution: getSubstitution(slot.entry, pool, allSelectedNames),
        intensity,
        prescription_type: slot.entry.prescription_type,
        load_guidance: isPrimer
          ? 'Stay light and controlled. This is preparation, not a working set.'
          : (assistance ? assistanceGuidance(assistance) : loadGuidance(experience.load_guidance, slot.entry, load.basis)),
        // A PRIMER THAT NEEDS A BELL GETS ITS NUMBER — Ashley's ruling,
        // 18 Sep 2026, and "kept light" is half the working weight since the
        // day after. `resolveLoadFields` carries the whole reason, and carries
        // it ONCE — the guidance and the intensity above stay the same on both
        // branches, which is the other half of that ruling.
        ...resolveLoadFields(slot.entry, isPrimer, load),
        suggested_assistance_kg: assistance?.assistance_kg,
        assistance_ready_to_graduate: assistance?.ready_to_graduate,
        selection_note: selectionNotes.get(slot.entry.name),
      }
    })

    substituteFloorClampedIsolation(exercises, pool, profile, experience.load_guidance)

    // Build superset pairings
    const paired = buildSupersetPairs(exercises, pool, duration, trainingStyle, trace)

    // Warm-up is derived from what this session actually contains, so a squat
    // day and a bench day get genuinely different preparation. Every
    // compound gets a ramp candidate (C0 calibration round, Fix 2) — buildWarmup
    // itself decides which ones actually qualify (see needsRampUp). `exercises`
    // is built in the same order as `optimized`, so a straight index zip pairs
    // each entry with the load it was actually prescribed.
    const sessionEntries = optimized.map(s => s.entry)
    const compounds = optimized.map((s, i) => ({
      entry: s.entry,
      suggestedLoadKg: exercises[i]?.suggested_load_kg ?? null,
      loadSource: shownLoadSource(exercises[i]?.load_source),
      reps: exercises[i]?.reps,
    }))

    const warmup = buildWarmup({
      patterns: sessionEntries.map(e => e.movement_pattern),
      compounds,
      equipment: (equipmentTierFor(profile) || 'full_gym'),
      kit: kitOf(profile),
      injuries: profile.injuries || [],
      experience: profile.training_experience || 'novice',
      budgetSeconds: warmupReserve,
      pregnant: isPregnant(profile),
      lowImpact: isOlderBeginner(profile) || healthCautionApplies(profile),
    })

    // Ramp-up-visibility fix: buildWarmup already decided which exercises
    // qualify for a ramp (needsRampUp in warmup.ts) — copy each RampBlock
    // onto its Exercise (matched by name, the same key warmup.ts itself
    // uses) so the exercise row can render its own build-up, not just the
    // day-level warmup block. Every later pass on `exercises` (buildSuperset
    // Pairs already ran above; enforceSetHierarchy/enforceLoadCoherence/
    // enforceDayDurationBudget below) uses object-spread or in-place field
    // mutation, never a from-scratch reconstruction, so this survives them.
    const rampByName = new Map(warmup.ramp_ups.map(r => [r.exercise, r]))
    const withRamps = rampByName.size > 0
      ? paired.map(ex => rampByName.has(ex.name) ? { ...ex, ramp_up: rampByName.get(ex.name) } : ex)
      : paired

    return {
      day: day.day,
      focus: trackFocus,
      exercises: enforceSetHierarchy(withRamps),
      warmup,
    }
  })

  balanceWeeklyStructure(days, pool, weeklyUsed, allSelectedNames, experience, profile, trace, styleConfig, weeklyRequiredNames, lastPushFor(pool, profile, exclusions))
  assignConditioningNotes(days, profile, policy)
  enforceLoadCoherence(days)

  const budgetedDays = days.map(d => enforceDayDurationBudget(d, totalBudgetSeconds, getFlaggedJoints(profile.injuries ?? [])))
  // FINALISATION POINT for the single-week plan this function returns. The
  // duration-budget pass above trims SETS, and it runs after
  // enforceLoadCoherence, so the chips would ship one longer than the count
  // beside them.
  reconcilePerSetLoads(budgetedDays)
  // Last step, after every rest-modifying stage (style assignment,
  // stageTimeCap's per-day trimming, this duration-budget pass) — the
  // periodized mesocycle inherits this base plan's warmup/rest fields
  // unchanged via object spread, so fixing it once here is sufficient.
  enforceFatigueCostRestFloor(budgetedDays)

  // Last: if this person's own answers say they aren't exercising yet, the
  // days they'd have trained become walks. Same plan, same days, same week —
  // only what's prescribed inside each day changes. Deliberately AFTER the
  // full build rather than instead of it, so the day structure (which
  // weekdays, how many) is decided by exactly the same code for everyone.
  const trimmedForRecovery = trimLowRecoveryWeek(budgetedDays, profile, exclusions, weeklyRequiredNames, trace)
  const finalDays = isStartingOut(profile) ? applyStartingOut(trimmedForRecovery, 1) : trimmedForRecovery

  return { plan: finalDays, constraint_trace: trace, requiredNames: Array.from(weeklyRequiredNames) }
}

// ---------------------------------------------------------------------------
// 4-WEEK PERIODIZED MESOCYCLE (preserved)
// ---------------------------------------------------------------------------

/**
 * A short, honest sentence describing what's actually different about THIS
 * week versus last, appended to the phase/goal coach note. An LLM coach
 * review's most repeated complaint across every profile was some version of
 * "nothing is progressing" or "the RPE label is the only thing that
 * changes" — even in cases (Part E, prior round) where reps genuinely WERE
 * climbing for 'reps'/'maintain'-emphasis goals, because nothing ever SAID
 * so at the week level. This is deliberately generic (goal/week-number
 * driven, not per-exercise) since the note has to describe an entire
 * week's worth of exercises in one sentence — the per-exercise basis text
 * (load-prescription.ts) still carries the exact numbers.
 */
function buildProgressionNote(
  weekInBlock: number,
  isDeload: boolean,
  isCalibrationWeek: boolean,
  policy: GoalPolicy,
  // True when almost nothing this week carries a weight — see
  // isLoadlessWeek. Every branch below used to instruct the trainee to add,
  // find, or drop load, which for a bodyweight-only trainee is an
  // instruction about equipment she does not own.
  loadless = false,
  /** The testing week's main lifts carry the calibration ramp (calibration-ramp.ts): only the other loads start light. */
  ramps = false,
): string {
  if (isDeload) {
    // Carries the "resist the urge to push" nudge as a trailing clause
    // rather than a second sentence: it used to be the opening of a separate
    // deload preamble that announced the same thing this sentence does, and
    // splitting it back out would restore the duplication.
    return loadless
      ? 'Deload week — volume steps back so you arrive at the next block recovered, not because progress stalled; resist the urge to push.'
      : 'Deload week — load and volume both step back so you arrive at the next block recovered, not because progress stalled; resist the urge to push.'
  }
  if (isCalibrationWeek) {
    return loadless
      ? 'Start easier than you think you need — find the version of each move where the last rep feels like RPE 7 (3 reps left), log what you actually did, and next week builds from YOUR numbers.'
      : ramps
        // THE CALIBRATION RAMP'S WEEK (B5g, 12 Dec 2026): "Loads start deliberately light" was untrue of the main lift,
        // printed at the estimate and built up to in the session. The rest of the sentence is the testing week's own.
        ? 'Main lifts build up in the session to set 1; other loads start light: find the weight where the last rep feels like RPE 7 (3 reps left), log it, and next week builds from YOUR numbers.'
        : 'Loads start deliberately light — find the weight where the last rep feels like RPE 7 (3 reps left), log it, and next week builds from YOUR numbers.'
  }
  // A loadless week has no weight lever, so it reads as reps-emphasis
  // regardless of what the goal would otherwise ramp.
  const rampsLoad = policy.progressionEmphasis === 'load' && !loadless
  if (weekInBlock === 1) {
    if (rampsLoad) return 'Baseline week — this sets the working weight that every later week in the block adds load on top of.'
    return loadless
      ? 'Baseline week — this sets the rep target every later week in the block builds on.'
      : 'Baseline week — weight holds flat this block by design; this sets the rep target every later week builds on.'
  }
  if (rampsLoad) {
    return weekInBlock === 2
      ? LOAD_UP_FIRST
      : LOAD_UP_AGAIN
  }
  if (loadless) {
    return weekInBlock === 2
      ? 'The work goes up this week — same movements, more reps than last week. That IS the progression when there is no weight to add, not a missing one.'
      : 'More again this week — the hardest working sets of the block before the deload.'
  }
  // 'reps' or 'maintain' emphasis: weight intentionally holds flat, reps are
  // the real lever. Named explicitly so this doesn't read as stagnation.
  return weekInBlock === 2
    ? 'Weight holds flat by design — reps climb this week. That IS the progression for this goal, not a missing one.'
    : 'Weight still holds flat, reps climb again — building work capacity before the next block changes the stimulus.'
}

/**
 * True when a week's working sets are overwhelmingly weightless, so every
 * sentence about adding, finding or dropping load is talking about equipment
 * this trainee does not have.
 *
 * Asked of the WEEK'S OWN EXERCISES rather than of equipment_access, and that
 * is the point. A bodyweight trainee who ticks a weighted bag (assumed by the
 * tier until 14 Nov 2026) gets the one progressive load available with no
 * gym — so a bodyweight-tier plan can contain a couple of real numbers (Backpack Row,
 * Loaded Backpack Walk). Keying on the equipment answer would have declared
 * those weightless; keying on the plan gets both right. MEASURED share of
 * working sets carrying a load, across four goals x three experience levels
 * x three splits: bodyweight 12.2%, minimalist 52.2%, full_gym 77.0%. The
 * threshold sits in the gap with room on both sides rather than on top of
 * either number, and test:loadless-notes prints all three every run so it
 * cannot drift without someone seeing it.
 */
const LOADLESS_WEEK_MAX_LOADED_SHARE = 0.25

function isLoadlessWeek(days: WorkoutDay[]): boolean {
  let working = 0, loaded = 0
  for (const day of days) {
    for (const ex of day.exercises) {
      if (ex.tier === 'tier_0_primer') continue
      working++
      if (ex.suggested_load_kg != null) loaded++
    }
  }
  // NO WORKING SETS AT ALL IS THE MOST LOADLESS A WEEK CAN BE. This returned
  // false — treating "nothing to measure" as "loaded" — which is exactly
  // backwards for the one plan shape that has no exercises whatsoever: a
  // starting-out walking week. That week was handed the LOADED progression
  // copy, so a plan containing four walks and no lifts told the trainee
  // "load goes up this week on the main lifts". Found on Ashley's screen,
  // 1 Sep 2026.
  if (working === 0) return true
  return loaded / working <= LOADLESS_WEEK_MAX_LOADED_SHARE
}

/**
 * Gives a weightless, rep-based working lift the block's tempo — the phase's
 * only available voice when there is no weight for it to speak through.
 *
 * Runs AFTER enforceLoadCoherence (loads are final, so "is this weightless"
 * is answerable) and BEFORE trimWeekRestForBudget/applyDurationFiller, which
 * is not a style preference: a 4-1-1 rep is 6s against SECONDS_PER_REP's
 * assumed 3.5, so a tempo assigned after the duration passes would be 71%
 * of working time those passes never saw. Same failure shape as a
 * prescription string the duration model cannot parse.
 *
 * Four exclusions, each for a different reason:
 *   - DELOAD: the week exists to back off. A slower, harder rep is the
 *     opposite of that.
 *   - non-'reps' prescriptions: a hold ('30-45s'), a carry ('40m') and an
 *     interval have no reps to slow down, so a tempo would be a unit
 *     mismatch — the same class of error as shiftReps' minReps being used as
 *     a seconds floor.
 *   - primers: movement prep, deliberately easy, never a working set.
 *   - anything carrying a weight: there the weight IS the lever, and adding
 *     a second one at the same time is what "one lever at a time" exists to
 *     prevent.
 */
/**
 * MAY THIS LIFT, AS IT IS PRESCRIBED RIGHT NOW, CARRY A TEMPO?
 *
 * One predicate, because two paths need the same answer. Generation asked it
 * inline (below) and a gate held it for generated plans — but a replacement
 * (swap, ban, injury or kit adaptation, session rebuild) never asked at all:
 * it inherited the outgoing slot's tempo with the rest of the slot, so a
 * tempo'd bodyweight squat swapped for a Spanish Squat left "2s down · drive
 * up" on a timed hold, and one swapped for Kettlebell Swing (Heavy) left it on
 * a loaded ballistic lift. Found on a tester's plan, 9 Oct 2026 (L30).
 * `applyReplacement` now asks this about the INCOMING exercise.
 *
 * The exclusions, each for its own reason (the first four are generation's
 * own, moved here unchanged):
 *   - primers: movement prep, deliberately easy, never a working set.
 *   - non-'reps' prescriptions: a hold, a carry and an interval have no reps
 *     to slow down.
 *   - anything that takes added load (a belted chin-up): Ashley's ruling —
 *     slowing it would paper over the missing weight instead of closing it.
 *   - anything carrying a weight it can still add to: there the weight IS the
 *     lever. A backpack sitting on its ceiling has no more to add, so it does
 *     qualify (Ashley: "slow the movement down").
 *   - BALLISTIC movements, added with this function: a swing, jump or throw
 *     has no controlled lowering phase to slow. Inert for generation today —
 *     every ballistic entry is a primer, a cardio interval, or a swing that
 *     always carries a weight — and stated anyway, because "inert today" is
 *     how the replacement path came to print it.
 */
export function isTempoEligible(
  entry: ExerciseEntry | undefined,
  slot: { suggested_load_kg?: number | null; reps: string },
  /**
   * Whose backpack ceiling to read. `undefined` means "not known here", and
   * then a lift carrying a weight is never eligible — the strict answer, not
   * a guessed tier (the novice ceiling is 8kg, so guessing would call nearly
   * every backpack lift "at its limit").
   */
  experience: TrainingExperience | undefined,
): boolean {
  if (!entry || entry.mechanics_tier === 'primer') return false
  if (entry.prescription_type !== 'reps') return false
  if (isBallisticMovement(entry)) return false
  // "NO MORE LOAD TO ADD", not "no load at all" — the condition this rule
  // was written with, widened to the case it always meant.
  //
  // A weighted backpack has a hard physical ceiling
  // (IMPROVISED_IMPLEMENT_CEILING_KG, 8/12/20/25kg by experience). A lift
  // sitting on it has a weight — 20kg — and was therefore skipped, even
  // though 20kg is every kilogram it will ever have. MEASURED: Backpack
  // Row was 91 of 217 repeated week-to-week transitions, the single
  // largest contributor in the app.
  //
  // The exclusion below for accepts_added_load is Ashley's earlier ruling
  // and is NOT disturbed by this: a belt can always take another plate,
  // so slowing a chin-up down would paper over a gap instead of closing
  // it. A backpack cannot. That is the whole distinction — one implement
  // has more to give and one does not.
  if (slot.suggested_load_kg != null) {
    if (experience === undefined) return false
    const improvisedCeiling = IMPROVISED_IMPLEMENT_CEILING_KG[experience]
      ?? IMPROVISED_IMPLEMENT_CEILING_KG.novice
    const atImprovisedCeiling = isImprovisedLoadImplement(entry)
      && slot.suggested_load_kg >= improvisedCeiling
    if (!atImprovisedCeiling) return false
  }
  // A chin-up or a dip CAN take a belt or a loaded backpack, so "there is
  // no weight to add" is false for them — showing no weight there is a
  // gap in this app, not a fact about the movement. Ashley's call, and
  // the right one: slowing the rep down would paper over that gap
  // instead of closing it. Excluded here and flagged in BACKLOG; the
  // real fix is prescribing the added load.
  // (A belt is the pull-up and dip's lever. The step-up and step-down that take dumbbells from the muscle-building block,
  // 22 Nov 2026, are not belt lifts: before that block, tempo is still their lever, as it was.)
  if (entry.accepts_added_load && !['single_leg', 'knee_dominant'].includes(entry.movement_pattern)) return false
  // Belt and braces: prescription_type says what the entry IS, this says
  // what the string actually holds. A mismatch between them has shipped
  // before (fixedUnitPrescription exists because of it).
  return /^\d+(\s*-\s*\d+)?$/.test(String(slot.reps).trim())
}

function applyTempoPrescription(
  days: WorkoutDay[],
  phase: TrainingPhase,
  isDeload: boolean,
  experience: TrainingExperience,
): void {
  if (isDeload) return
  const tempo = getPhaseTempo(phase)
  if (!tempo) return
  const notation = formatTempo(tempo)
  for (const day of days) {
    for (const ex of day.exercises) {
      const entry = getExerciseEntry(ex.name)
      if (isTempoEligible(entry, ex, experience)) ex.tempo = notation
    }
  }
}

// A bodyweight trainee has no external load to ramp — 'strength' and
// 'power' phases both assume one. Restricted to the same set beginners get
// (see periodization.ts's getPhaseSequence), regardless of experience.
const BODYWEIGHT_ALLOWED_PHASES: TrainingPhase[] = ['anatomical_adaptation', 'hypertrophy', 'metabolic']

const MESOCYCLE_WEEK_LABELS = [
  'Week 1 — Anatomical Adaptation',
  'Week 2 — Hypertrophy Accumulation',
  'Week 3 — Intensification',
  'Week 4 — Deload / Active Recovery',
]

// The four-week volume-modifier system that used to live here —
// MesocycleVolumeModifier / getMesocycleModifier / bumpReps / addRestSeconds
// / applyWeekModifiers, with per-week setsMultiplier, repsAdjust, restAdjust
// and RPE notes — was deleted on 3 Sep 2026. Nothing had called any of it for
// a long time; periodization.ts owns phases, and the real per-week volume and
// intensity work happens there and in the block sizing below.
//
// It is named here rather than silently removed because a reader who
// remembers it should know it went on purpose, not by accident, and because
// its RPE strings ("RPE 8-9 — Peak overload week") looked exactly like live
// coaching output while reaching no user at all. test:no-dead-code §4 now
// catches this shape — a module-private function nothing calls — which is why
// this sat in the middle of the generation engine unnoticed.

export function mapMovementPattern(pattern: MovementPattern): MesocycleMovementPattern {
  const mapping: Record<string, MesocycleMovementPattern> = {
    horizontal_push: 'push',
    vertical_push: 'push',
    horizontal_pull: 'pull',
    vertical_pull: 'pull',
    hip_hinge: 'hinge',
    knee_dominant: 'squat',
    single_leg: 'squat',
    isolation_bicep: 'isolation',
    isolation_tricep: 'isolation',
    isolation_shoulder: 'isolation',
    isolation_quad: 'isolation',
    isolation_hamstring: 'isolation',
    isolation_calf: 'isolation',
    core: 'isolation',
    carry: 'isolation',
    cardio: 'isolation',
  }
  return mapping[pattern] || 'isolation'
}

/**
 * The four fundamental movement patterns. A week that loses one of these
 * entirely is not a lighter week — it is a different programme, and a
 * needs-analysis that covered push, pull, hinge and squat no longer does.
 *
 * So a time-cap trimmer may shed an accessory, but never the DAY'S LAST
 * carrier of one of these. Per-day is enough to protect the WEEK without any
 * cross-day plumbing: a pattern the week holds is held on some day, and on
 * that day it is the last carrier once its siblings are gone.
 *
 * Isolation, core, carry and cardio are deliberately absent. Accessory volume
 * is the adjustable part — which is the position stageTimeCap's own Phase 5
 * already states in prose ("a short session should mean fewer sets, not a
 * session missing whole movement patterns"). Phase 4, one loop above it,
 * simply never honoured it, and `sizeBlockToRestBudget`'s Phase B inherited
 * the same gap by being written to match it.
 */
const FUNDAMENTAL_PATTERNS: ReadonlySet<MesocycleMovementPattern> = new Set([
  'push', 'pull', 'hinge', 'squat',
])

/**
 * True when removing `index` would take the last push / pull / hinge / squat
 * exercise out of this day. Takes the resolved entries rather than names so
 * both trimmers — one holding `ExerciseEntry` directly, one resolving from a
 * name — ask the same question of the same data.
 */
/**
 * WHAT A TIME-CAP TRIMMER MAY NOT SHED AT ALL.
 *
 * Two things, and the second was learned by measuring the first.
 *
 * MEASURED 18 Sep 2026, over the full 9,216-profile grid, with the pattern
 * guard switched off and on:
 *     guard off -> 22 weeks with no squat pattern, 16 with a prep-less day
 *     guard on  ->  0 weeks with no squat pattern, 102 with a prep-less day
 * Protecting the patterns did not create room; it aimed the trimmer at
 * whatever was left, and what was left was the movement-prep slot at the front
 * of the day. Eighty-six warm-ups spent to save twenty-two squats is a worse
 * trade than the one it replaced, and it is the kind a gate that only counts
 * what a change BOUGHT would never show.
 *
 * So movement prep is protected on the same footing, for the same reason: it
 * is not adjustable volume. A short session means fewer SETS — which is
 * exactly what Ashley's "protect the rest, do less" ruling says one level up,
 * and what Phase 5 already does once Phase 4 runs out of things it may remove.
 * A day that still will not fit at every set floor is a day that does not fit,
 * and the app says so rather than quietly deleting the warm-up.
 */
/**
 * HOW MANY TRAINING EXERCISES A DAY IS LEFT HOLDING — prep does not count.
 *
 * Found 18 Sep 2026 by the CSCS review's question 4 ("does this quietly
 * redefine an existing floor?"), against a change committed an hour earlier.
 * Both trimmers stop at `length > 3`, and once the movement-prep slot became
 * unremovable that three started COUNTING it: a constructed day at an 8-minute
 * budget bottomed out as [Wall Slides, Bench, Squat] — three slots, two
 * exercises. Before the prep protection the same floor left three real ones.
 *
 * Nothing failed. The number three had not changed; what it meant had. That is
 * the shape the question exists to catch, and it is invisible to every gate
 * that asserts the floor is three.
 *
 * A warm-up is preparation FOR the session, not content OF it, so the floor
 * counts what is left to train. The day keeps its prep either way.
 */
export function trainingSlotCount(entries: readonly (ExerciseEntry | null | undefined)[]): number {
  return entries.filter(e => e && e.mechanics_tier !== 'primer').length
}

export function isStructuralSlot(
  entries: readonly (ExerciseEntry | null | undefined)[],
  index: number,
  /** The day's focus: a day NAMED for its calves keeps its last calf exercise (15 Nov 2026, see 'Legs & Calves'). */
  dayFocus?: string,
): boolean {
  const self = entries[index]
  if (!self) return false
  if (self.mechanics_tier === 'primer') return true
  if (dayFocus && /\bCalves\b/.test(dayFocus) && self.movement_pattern === 'isolation_calf'
    && !entries.some((other, i) => i !== index && other?.movement_pattern === 'isolation_calf')) return true
  return isLastCarrierOfPattern(entries, index)
}

export function isLastCarrierOfPattern(
  entries: readonly (ExerciseEntry | null | undefined)[],
  index: number,
): boolean {
  const self = entries[index]
  if (!self) return false
  const pattern = mapMovementPattern(self.movement_pattern)
  if (!FUNDAMENTAL_PATTERNS.has(pattern)) return false
  return !entries.some(
    (other, i) => i !== index && other && mapMovementPattern(other.movement_pattern) === pattern,
  )
}

/**
 * ONE MAIN LIFT PER DAY — the question every path that fills a day must ask.
 *
 * `getExerciseCountForDuration` returns `tier1: 1` for all four session
 * lengths, so exactly one flagship lift per day is the design and not a
 * coincidence; the goal-alignment scorer counts main-compound SLOTS, so a day
 * holding two reads as a different kind of day than it is.
 *
 * MEASURED 18 Sep 2026 (docs/audits/weekly-volume-2026-09-18.md), 9,216
 * profiles x 16 weeks: 49,988 of 589,824 days carried a second tier-1, across
 * 2,477 profiles (26.9%). The commonest shape was `Pull-Ups + Chin-Ups` on one
 * day, both at five or six sets — the same movement twice, as two separate main
 * lifts. On a full-gym functional beginner it was `Deadlifts + Barbell Squats`,
 * every week of the block.
 *
 * THE CONSTRAINT WAS ASSERTED AT TWO PATHS AND MISSED AT FOUR, which reads
 * backwards from how the code looks. `ensurePatternPresent` excludes
 * tier1_compound outright with a comment giving the exact reason ("silently
 * doubled a day's main-compound count"), and both weekly-coverage fills exclude
 * it too — while `refill` and the two required-pattern fills, which are what
 * actually run on a normal day, did not. Same family as the rest-floor bug: a
 * rule stated at several sites and forgotten at one more.
 *
 * NOT "never add a main lift here". A day whose tier-1 slot came up empty — no
 * barbell, or an injury ruling every press out — SHOULD be given one by a
 * fallback; that is the fallback doing its job. What may never happen is a
 * SECOND.
 *
 * THE CSCS READ, recorded rather than asserted (mine under Ashley's 18 Sep
 * delegation): two maximal-demand compounds in one session means the second is
 * performed already fatigued, so it takes the same prescribed load at a worse
 * stimulus and degrades everything after it. One flagship lift at high intent
 * and then accessory work is the reason a session has a shape at all. Squat and
 * deadlift together for a beginner is the version a coach would refuse outright;
 * pull-ups beside chin-ups is not two exercises, it is one exercise twice.
 *
 * Pure and exported so the gate can hand it states directly — a predicate only
 * reachable through a 400-line selector is one nothing can pin.
 */
export function isSecondMainLift(
  selected: readonly ExerciseEntry[],
  candidate: ExerciseEntry,
): boolean {
  if (candidate.mechanics_tier !== 'tier1_compound') return false
  return selected.some(e => e.mechanics_tier === 'tier1_compound')
}

/** The day's main lifts for the calibration ramp (calibration-ramp.ts mainLiftSlots), tiers read off the catalogue. */
function rampMainSlots(exercises: readonly Exercise[]): number[] {
  return mainLiftSlots(exercises.map(e => {
    const entry = getExerciseEntry(e.name)
    return { name: e.name, tier: entry ? mapTier(entry.mechanics_tier) : e.tier, movement_pattern: entry?.movement_pattern }
  }))
}

/** A RAMP BUILD-UP SET IS PRICED AS EVERY BUILD-UP SET IS (warmup.ts SECONDS_PER_RAMP_SET). */
const RAMP_SET_SECONDS = 75

/**
 * The calibration ramp stamped onto a day's main lifts (calibration-ramp.ts): the slot is marked with its kind and, but
 * on a 20-30 minute session, its build-up becomes the ramp's rungs, the day's warm-up block following (its ramp rows and
 * its minutes). `open` says which ramp this lift may have (the exclusions): the full one, the light one (the testing week
 * only: a beginner or a novice's spinal lift), or none.
 */
function withCalibrationRamp(day: WorkoutDay, kind: CalibrationRampKind, short: boolean, open: (entry: ExerciseEntry | undefined) => 'full' | 'light' | null, maxSeconds = Infinity): WorkoutDay {
  const mains = new Set(rampMainSlots(day.exercises))
  let warmup = day.warmup
  let changed = false
  const exercises = day.exercises.map((ex, i) => {
    if (!mains.has(i) || ex.suggested_load_kg == null) return ex
    const entry = getExerciseEntry(ex.name)
    const level = open(entry)
    if (level == null || (level === 'light' && kind !== 'first')) return ex
    const slotKind: CalibrationRampKind = level === 'light' ? 'light' : kind
    const scheme = calibrationRampScheme(slotKind, short, !!entry && loadingMode(entry) === 'barbell')
    changed = true
    if (!scheme) return { ...ex, calibration_ramp: slotKind }
    const ramp: NonNullable<Exercise['ramp_up']> = {
      exercise: ex.name,
      sets: scheme.map((r, k) => ({ set_number: k + 1, load_percent: r.load_percent, reps: r.reps, note: `${r.load_percent}% of today's working weight` })),
      abbreviated: false,
      loadSource: ex.ramp_up?.loadSource,
    }
    if (warmup) {
      const before = warmup.ramp_ups.find(r => r.exercise === ex.name)
      const added = ramp.sets.length - (before?.sets.length ?? 0)
      warmup = {
        ...warmup,
        ramp_ups: before ? warmup.ramp_ups.map(r => (r === before ? ramp : r)) : [...warmup.ramp_ups, ramp],
        total_seconds: warmup.total_seconds + added * RAMP_SET_SECONDS,
      }
    }
    return { ...ex, calibration_ramp: slotKind, ramp_up: ramp }
  })
  if (!changed) return day
  const ramped = { ...day, exercises, ...(warmup ? { warmup } : {}) }
  // THE TIME HE SAID HE HAS STILL HOLDS (test:session-length): where the ramp's extra rungs would take a day past it, the
  // day keeps its usual build-up and set 1 is the calibration, the short session's own form (rule 6). A day ALREADY over
  // his time takes the short form too (the lead's review of 3d32785, L2): the rungs never add to an overrun.
  return !short && estimateDaySeconds(ramped) > maxSeconds
    ? withCalibrationRamp(day, kind, true, open)
    : ramped
}

/**
 * THE MARK AND THE PRICE TRAVEL TOGETHER (the lead's review of 3d32785, L1; the guard restored, both ways). On the
 * testing week a ramp is stamped only on a lift that was priced at the estimate as one (`priced`, by name); and a lift
 * priced at the estimate that ships WITHOUT its mark (a later pass moved, swapped or demoted it) goes back to the testing
 * week's discounted price, so no lift ever ships at the estimate without the ramp that tests it. A block start's ramp is
 * priced as the block is and needs neither half.
 */
export function shipCalibrationRamp(
  day: WorkoutDay,
  kind: CalibrationRampKind,
  short: boolean,
  levelFor: (entry: ExerciseEntry | undefined) => 'full' | 'light' | null,
  priced: ReadonlySet<string>,
  maxSeconds: number,
  profile: Pick<UserProfile, 'training_experience' | 'age'>,
): WorkoutDay {
  const open = kind === 'first'
    ? (entry: ExerciseEntry | undefined) => {
      const level = levelFor(entry)
      return entry && priced.has(entry.name) ? level : level === 'light' ? 'light' : null
    }
    : levelFor
  const stamped = withCalibrationRamp(day, kind, short, open, maxSeconds)
  if (kind !== 'first' || priced.size === 0) return stamped
  const orphan = (e: Exercise) => priced.has(e.name) && e.calibration_ramp !== 'first' && e.suggested_load_kg != null
  if (!stamped.exercises.some(orphan)) return stamped
  return {
    ...stamped,
    exercises: stamped.exercises.map(e => {
      const entry = orphan(e) ? getExerciseEntry(e.name) : undefined
      if (!entry) return e
      const copy: Exercise = { ...e, load_guidance: undefined }
      rebuildLoadForExercise(copy, entry, (e.suggested_load_kg ?? 0) * testingWeekFactor(profile))
      return copy
    }),
  }
}

export function mapTier(mechanicsTier: string): ExerciseTier {
  const mapping: Record<string, ExerciseTier> = {
    tier1_compound: 'tier_1_primary',
    tier2_compound: 'tier_2_secondary',
    tier3_isolation: 'tier_3_isolation',
    // A real pre-existing bug: MechanicsTier's actual value for a primer is
    // 'primer' (exercise-db.ts) — 'activation' is a movement_pattern value,
    // never a mechanics_tier one, so this key never matched and EVERY
    // primer silently fell through to the 'tier_3_isolation' default
    // below. Surfaced by the capability round's frozen_week check, which
    // was (correctly) trying to exempt primers by tier and finding none
    // tagged 'tier_0_primer' to exempt.
    primer: 'tier_0_primer',
    // The same shape of bug as the primer fix above, just never caught: no
    // key here ever matched 'cardio' (MechanicsTier's real value for every
    // conditioning entry — Burpees, Mountain Climbers, Elliptical, Cycling
    // Intervals, etc.), so every cardio-tagged exercise silently fell
    // through to the 'tier_3_isolation' default and rendered under
    // "Accessory" instead of the dedicated Finisher section
    // tier_4_finisher already exists for. Confirmed dead until this line:
    // progression-engine.ts's NON_PROGRESSABLE_TIERS already excludes
    // tier_4_finisher from load-progression tracking, and quality-score.ts
    // / TodayPanel.tsx already branch on it — nothing ever produced it.
    cardio: 'tier_4_finisher',
  }
  return mapping[mechanicsTier] || 'tier_3_isolation'
}

export function deriveFatigueCost(entry: ExerciseEntry): FatigueCost {
  if (entry.mechanics_tier === 'tier1_compound') return 'high'
  if (entry.mechanics_tier === 'tier2_compound') return 'moderate'
  return 'low'
}

// ---------------------------------------------------------------------------
// Two-tier rotation
// ---------------------------------------------------------------------------
// Main lifts need to stay put for the trainee to actually track progress on
// them — that's what the whole double-progression system above is for.
// Accessories don't carry that same tracking weight and get stale faster, so
// they're allowed to move on a tighter cycle. Core/carry work is exempt
// entirely; it already rotates at block boundaries like everything else and
// doesn't need a faster cycle on top of that.

type RotationTier = 'main' | 'accessory' | 'core'

/**
 * Tags each exercise in a (block-level, pre-week-modifiers) day by rotation
 * tier. Computed once per day per block — position and tier don't change
 * week to week within a block, only an accessory's specific variation does.
 *
 * "main" here MUST match isMainLiftSlot's definition (mesocycle-edit.ts —
 * ex.tier === 'tier_1_primary', i.e. mechanics_tier === 'tier1_compound',
 * no other condition). This function used to additionally require
 * isExternallyLoaded(dbEntry), which silently fell through to 'accessory'
 * for the two bodyweight tier1_compound exercises (Pull-Ups, Chin-Ups —
 * the only two tier1_compound options for the vertical_pull pattern, so
 * any vertical-pull main-lift day was unavoidably affected). That made
 * them eligible for the 2-week accessory sub-rotation below, so an
 * intermediate/advanced trainee's PULLING main lift could silently become
 * a DIFFERENT exercise mid-block — confirmed live (Pull-Ups -> Pull-Ups ->
 * Chin-Ups across one block's 3 weeks) and confirmed as the direct cause
 * of two downstream problems: quality-score.ts's main_lift_changed_within_block
 * check, and progressive overload silently inheriting a position-indexed
 * baseline (blockBaselineKg) computed for a completely different
 * exercise. Checked: isExternallyLoaded was not load-bearing for anything
 * else here — every OTHER tier1_compound exercise in the database (Bench
 * Press, Barbell Rows, Overhead Press, Deadlifts, Trap Bar Deadlift,
 * Barbell Squats) is externally loaded already, so dropping the check
 * changes classification for exactly these two exercises and nothing else.
 */
function classifyRotationTiers(exercises: Exercise[], byAnchor = false): RotationTier[] {
  let mainCount = 0
  // A DAY WITH NO TIER-1 LIFT STILL HAS A MAIN LIFT (21 Nov 2026, the four leftovers): its first compound. Read as
  // tier 1 only, a bodyweight or limited-kit day, and an older beginner's (her barbells are out), had no anchor, so
  // the lift her week was built on rotated away at every block: a goblet squat in weeks 1-3 became a dumbbell front
  // squat in week 5, against his 16 Nov "main lifts for the whole plan". The same blind spot lowerMainToPrefer had.
  const hasTier1 = exercises.some(ex => getExerciseEntry(ex.name)?.mechanics_tier === 'tier1_compound')
  const mainTier = hasTier1 ? 'tier1_compound' : 'tier2_compound'
  const mainCap = hasTier1 ? 2 : 1
  // ONE DEFINITION OF THE MAIN LIFT KEPT (25 Nov 2026, the 826 named under compound-order): with no tier-1 lift, the lift
  // kept for the whole plan is the one the day is LABELLED with and given the main-lift rest floor, dayAnchorExercise
  // (the hardest standalone compound), not merely the first tier-2 compound. They had disagreed on 861 of 4,499 days,
  // and the labelled lift was rotated away at the next block as an accessory. With no anchor (the hardest lift sits in
  // a superset), the first tier-2 compound stays main, as before.
  // ONLY FOR WHICH EXERCISE IS KEPT (byAnchor, the block rotation). Where a block's extra sets go and what the time trim
  // protects still read the first tier-2 compound, unchanged: those move prescriptions and are a separate, measured change.
  const anchor = hasTier1 || !byAnchor ? undefined : dayAnchorExercise(exercises)
  if (anchor) {
    return exercises.map(ex => {
      if (ex === anchor) return 'main'
      const dbEntry = getExerciseEntry(ex.name)
      if (!dbEntry || dbEntry.mechanics_tier === 'primer') return 'core'
      if (dbEntry.movement_pattern === 'core' || dbEntry.movement_pattern === 'carry') return 'core'
      return 'accessory'
    })
  }
  return exercises.map(ex => {
    const dbEntry = getExerciseEntry(ex.name)
    if (!dbEntry || dbEntry.mechanics_tier === 'primer') return 'core'
    if (dbEntry.movement_pattern === 'core' || dbEntry.movement_pattern === 'carry') return 'core'

    // "First 1-2 compounds" — in practice this is almost always exactly one
    // exercise (getExerciseCountForDuration always asks for a single tier1
    // slot), but the cap stays at 2 to match the spec for any future
    // session shape that requests more.
    if (dbEntry.mechanics_tier === mainTier && mainCount < mainCap) {
      mainCount++
      return 'main'
    }
    return 'accessory'
  })
}

/**
 * How many extra sets (per day, per exercise index) to add on top of
 * periodization's normal volume formula so a loading week doesn't run well
 * under the trainee's stated session length. Only tier2/tier3 accessories
 * are eligible — primers and the main lift keep exactly what the
 * warm-up/progression systems prescribed for them — and each exercise is
 * capped at +3 sets so this fills genuinely wasted time rather than
 * inflating accessory volume without bound.
 */
/**
 * Runs the top-up's "keep adding sets until the day fills the target
 * duration" loop against a given starting point, optionally bounded by a
 * per-exercise ceiling on top of the flat EXTRA_SETS_CAP. Shared by both the
 * unconstrained (high-recovery) path and the recovery-ratio-preserving path
 * below so the two can't silently diverge in how they estimate duration.
 */
/**
 * A LOADING WEEK'S SET FLOOR BEFORE ANY TIME CUT (Builder B4, 11 Dec 2026; the coaching rulebook's T2/T14): an
 * accessory, isolation or secondary compound starts at 3 working sets for anyone past beginner, because two sets is
 * under the effective dose for most goals; a beginner, a primer, a cardio slot and anything unknown keep the old 2.
 * The main lift's own floor (3) is the role clamp's. Time pressure may still take an accessory to 2 later (the
 * trimmers' floor), and the deload is untouched.
 */
export function loadingSetFloor(entry: ExerciseEntry | undefined, profile: Pick<UserProfile, 'training_experience'>): number {
  if (!entry || (profile.training_experience ?? 'novice') === 'beginner') return 2
  if (entry.mechanics_tier === 'primer' || entry.mechanics_tier === 'cardio') return 2
  const role = getVolumeRole(entry)
  return role === 'accessory' || role === 'isolation' ? 3 : 2
}

function simulateSetTopUp(
  baseSets: number[],
  eligible: number[],
  entries: (ExerciseEntry | undefined)[],
  restSeconds: number[],
  targetSeconds: number,
  extraCap: number,
  ceilingSets?: number[],
  reps?: string[],
  /** The week's own say on one more set of this exercise, and the count kept when it is given (a muscle at its ceiling buys none). */
  week?: { allows: (i: number) => boolean; took: (i: number) => void },
): number[] {
  // Reuses the same honest per-set formula the scorer/UI read (see
  // session-duration.ts) so top-up fills a day to the same target the final
  // rendered duration will actually be scored against, not a cheaper
  // estimate that quietly under-fills.
  const estimate = (sets: number[]) => estimateSlotsSeconds(
    sets.map((s, i) => ({ entry: entries[i], sets: s, reps: reps?.[i] ?? '10', restSeconds: restSeconds[i] }))
  )

  const extra = baseSets.map(() => 0)
  if (eligible.length === 0) return extra

  const currentSets = [...baseSets]
  let guard = 0
  while (estimate(currentSets) < targetSeconds && guard < 50) {
    let addedThisPass = false
    for (const i of eligible) {
      if (estimate(currentSets) >= targetSeconds) break
      if (extra[i] >= extraCap) continue
      if (ceilingSets && currentSets[i] >= ceilingSets[i]) continue
      if (week && !week.allows(i)) continue
      week?.took(i)
      currentSets[i]++
      extra[i]++
      addedThisPass = true
    }
    guard++
    if (!addedThisPass) break
  }
  return extra
}

/**
 * How many extra sets (per day, per exercise index) to add on top of
 * periodization's normal volume formula so a loading week doesn't run well
 * under the trainee's stated session length. Only tier2/tier3 accessories
 * are eligible — primers and the main lift keep exactly what the
 * warm-up/progression systems prescribed for them — and each exercise is
 * capped at +3 sets so this fills genuinely wasted time rather than
 * inflating accessory volume without bound.
 */
function computeDurationTopUp(
  blockDays: WorkoutDay[],
  rotationTiers: RotationTier[][],
  profile: UserProfile,
  policy: GoalPolicy,
  recoverySetMultiplier: number,
  phaseConfig: PhaseConfig,
): number[][] {
  const totalBudgetSeconds = workBudgetSeconds(profile)
  // A real ceiling, not just a knob to raise until the numbers work out: no
  // sane program puts 15-20+ sets on one accessory. Raising this past ~6
  // (tried up to 20 while tuning) stopped fixing anything and started
  // prescribing "22 sets of Dumbbell Curls" instead — a worse problem than
  // the one it was meant to solve. When a day has too few distinct eligible
  // exercises to reach the target within this cap, that's the real
  // limitation: the exercise SELECTION is too thin for the requested
  // session length, and no amount of set-stacking on 2-3 movements fixes
  // that honestly. See generateMesocycle's doc comment for the profiles
  // this still doesn't fully close.
  const EXTRA_SETS_CAP = 6

  // What fraction of a high-recovery peer's volume this profile is supposed
  // to sit at, BEFORE top-up. Below 1.0 for low/moderate recovery. Chasing
  // the same duration TARGET every recovery tier chases, with no memory of
  // that ratio, is what let the top-up quietly re-add back everything
  // recovery_capacity had just cut — a low-recovery and a high-recovery plan
  // could land at nearly identical weekly sets despite one being deliberately
  // built at 75% the volume of the other. See RECOVERY_SET_MULTIPLIER.
  const recoveryRatio = recoverySetMultiplier / RECOVERY_SET_MULTIPLIER.high

  // A main lift only ever gets extra top-up sets in a 90+ min "dedicated
  // long session" — everywhere else, spare time goes to accessories and
  // isolation work exclusively, never by inflating the main lift past its
  // own set-hierarchy ceiling (see enforceSetHierarchy).
  const isLongSession = (profile.session_duration_preference || '45-60') === '90+'

  // SPARE TIME BUYS NO SET FOR A MUSCLE ALREADY AT ITS CEILING (26 Dec 2026, wave 2): of 122 muscles traced past it, 44 were
  // pushed there by this and the passes after it. Counted across the week, the base sets of every day first.
  const setsAtBase = (ex: Exercise) => Math.max(loadingSetFloor(getExerciseEntry(ex.name), profile), Math.round(ex.sets * policy.setVolumeMultiplier * recoverySetMultiplier * phaseConfig.sets_multiplier))
  const weekSoFar = weekLedger(blockDays.map(d => ({ exercises: d.exercises.map(ex => ({ ...ex, sets: setsAtBase(ex) })) })))
  const weekBand = volumeBand(profile, liftingDayCount(blockDays), new Set())
  /** The same week with every accessory at the two sets the owner may bring it down to: what is left under the ceiling is the main lifts' to take. */
  const mainsAndFloors = weekLedger(blockDays.map(d => ({ exercises: d.exercises.map(ex => { const x = findEntry(ex.name); return { ...ex, sets: x && slotRole(ex, x) === 'main' ? setsAtBase(ex) : Math.min(2, setsAtBase(ex)) } }) })))

  // ON LOW RECOVERY THAT IS PROMISED ONCE PER MUSCLE A WEEK (27 Dec 2026, the lead's CSCS ruling): a squat leading two days had taken its
  // guaranteed sets twice, past a ceiling set at three quarters because he recovers slowly. The first day it leads keeps them.
  const lowRecovery = effectiveRecoveryCapacity(profile) === 'low', ledBy = new Map<MuscleGroup, number>()
  blockDays.forEach((d, i) => { const lead = d.exercises.map(ex => getExerciseEntry(ex.name)).find(e => !!e && getVolumeRole(e) === 'main')
    if (lead) for (const [m, n] of Object.entries(muscleShare(lead)) as [MuscleGroup, number][]) if (n === 1 && !ledBy.has(m)) ledBy.set(m, i) })

  return blockDays.map((day, dayIdx) => {
    // Real per-day fixed cost (actual warmup, not the generic reserve;
    // session overhead; any post-session cardio finisher) subtracted from
    // the FULL budget — matching estimateDaySeconds's own accounting
    // exactly, not a cheaper working-set-only approximation. A prior
    // version compared bare estimateSlotsSeconds against a generic
    // (totalBudgetSeconds - warmupReserve) figure, which was measurably
    // more generous than the real final check trimWeekRestForBudget (and
    // sizeBlockToRestBudget, just above this call) both use — caught live
    // when top-up was still re-adding sets a same-block structural trim had
    // just correctly removed, because top-up's own target didn't agree
    // with what the day would actually be checked against later.
    const fixedCostSeconds = (day.warmup?.total_seconds ?? 0) + SESSION_OVERHEAD_SECONDS +
      (day.recommendedCardio?.timing === 'post_session' ? day.recommendedCardio.duration * 60 : 0)
    const targetSeconds = (totalBudgetSeconds - fixedCostSeconds) * 0.95
    const entries = day.exercises.map(ex => getExerciseEntry(ex.name))
    const topUpAnchor = dayAnchorExercise(day.exercises)
    const restSeconds = day.exercises.map((ex, i) => {
      // A superset partner's 'alternate' rest costs what the shipped week charges it (parseRestSeconds: 20s, no phase
      // shift), so the top-up's target matches estimateDaySeconds (25 Nov 2026, superset rest kept at every length).
      if (ex.rest === 'alternate') return parseRestSeconds(ex.rest)
      const match = ex.rest.match(/(\d+)/)
      const base = match ? parseInt(match[1], 10) : 60
      // Same main-lift floor the real per-week derivation applies. Without
      // it this forecast under-costs exactly the sessions the floor makes
      // longer, and top-up would re-add sets the day can no longer afford.
      // The estimator must see the promoted floor too, or it under-costs
      // exactly the days the floor lengthens and top-up re-adds sets the
      // session can no longer afford — the failure the tier-1 round already
      // hit once and fixed here.
      return Math.max(20, base + phaseConfig.rest_adjust_seconds,
        mainLiftRestFloor(entries[i], policy, ex === topUpAnchor))
    })
    const roles = entries.map(e => e ? getVolumeRole(e) : null)
    const mainLift = roles.indexOf('main'), rank = (i: number) => (i === mainLift ? 0 : roles[i] === 'main' ? 1 : 2)
    const roleCeilings = day.exercises.map((_, i) => roles[i] ? getRoleSetCeiling(roles[i]!, isLongSession) : EXTRA_SETS_CAP + 99)
    const reps = day.exercises.map(ex => ex.reps)
    // Cardio-tier exercises are excluded — their volume is already decided
    // once, honestly, by selectExercisesForTrack's minute-based reservation
    // (CARDIO_RESERVED_SHARE). Letting this greedy fill also treat them as
    // eligible (it used to, and a 90+ "long session" already exempts every
    // OTHER main-classified exercise from the isLongSession guard too) is
    // exactly how a correctly-reserved cardio block got re-inflated to
    // 8-9 sets per exercise, blowing the reservation right back past
    // budget through a different lever. Their volume moves only if the
    // reservation itself changes, not via this separate top-up.
    const eligible = day.exercises
      .map((_, i) => i)
      .filter(i => entries[i] && entries[i]!.mechanics_tier !== 'primer' && entries[i]!.mechanics_tier !== 'cardio' && (roles[i] !== 'main' || isLongSession))
      // The week-support leg accessory is not what a spare ten minutes on a
      // shoulders day should buy more of. See isWeekSupportLeg.
      .filter(i => !isWeekSupportLeg(day.focus, entries[i]!))
      // THE MAIN LIFTS TAKE THEIR SETS FIRST (27 Dec 2026, the lead's CSCS ruling). Accessories used to go first, and once a muscle's
      // week had a ceiling (weekSays below) they used it up: on 90-minute plans the bench went from five sets to three beside
      // three other presses at three each. The day's own main lift is asked of the clock alone up to
      // four sets, and to five wherever the accessories can pay for it (mainsAndFloors): what it takes past the ceiling comes
      // off them, in the owner of the week's sets (block-volume.ts). A long session's sixth is asked as any set is.
      .sort((a, b) => rank(a) - rank(b))

    const baseSets = day.exercises.map(setsAtBase)
    let mainSets = baseSets[mainLift] ?? 0
    // (Spare sets stop at twenty for the legs and hips together, but for a muscle still short of its week: spareWorkFits.)
    const leg = (i: number) => !!entries[i] && entries[i]!.mechanics_tier !== 'primer' && entries[i]!.mechanics_tier !== 'cardio' && isLegWork(entries[i]!)
    let legs = baseSets.reduce((n, s, i) => n + (leg(i) ? s : 0), 0)
    const weekSays = {
      // (A helper at its ceiling never holds back a lift whose own muscle is still under eight, nor trunk work on its own day.)
      allows: (i: number) => { const share = entries[i] ? muscleShare(entries[i]!) : {}, ms = Object.keys(share) as MuscleGroup[], hungry = ms.some(m => share[m] === 1 && weekSoFar[m] < weekBand.keep)
        if (i === mainLift && !(lowRecovery && ms.some(m => share[m] === 1 && ledBy.get(m) !== dayIdx)) && (mainSets < 4 || (mainSets < getRoleSetCeiling('main', false) && BIG_MUSCLES.every(m => !share[m] || mainsAndFloors[m] + share[m]! <= weekBand.ceiling)))) return true
        if (!hungry && leg(i) && legs >= SPARE_LEG_SETS) return false
        return (day.focus === 'Conditioning & Core' && share.core === 1) || ms.every(m => weekSoFar[m] + share[m]! <= weekBand.ceiling || (hungry && share[m]! < 1)) },
      took: (i: number) => { const share = entries[i] ? muscleShare(entries[i]!) : {}; for (const m of Object.keys(share) as MuscleGroup[]) { weekSoFar[m] += share[m]!; if (roles[i] === 'main') mainsAndFloors[m] += share[m]! } if (i === mainLift) mainSets++; if (leg(i)) legs++ },
    }

    // LOW RECOVERY IS TOPPED UP TOO, to its own lower ceiling (Builder B4, 11 Dec 2026; the plan audit of 10 Dec,
    // Ashley's "fewer exercises with 3+ sets"). It used to be exempt from top-up entirely, so a low-recovery session
    // kept its full time and spent it on conditioning and optional filler while every accessory sat at 2 sets (79% of
    // his rows). Recovery still decides HOW MUCH: the ceiling path below scales a high-recovery peer's topped-up sets
    // by the recovery ratio (0.75 for low), so low stays a quarter under high. The scorer's matching exemption
    // (quality-score.ts scoreTimeRatio) went with this, so an under-filled low-recovery day is scored again.
    if (recoveryRatio >= 1) {
      // High recovery (or nothing eligible): no recovery-driven deficit to
      // guard against restoring, so top-up is bounded only by the role
      // ceiling and EXTRA_SETS_CAP.
      return simulateSetTopUp(baseSets, eligible, entries, restSeconds, targetSeconds, EXTRA_SETS_CAP, roleCeilings, reps, weekSays)
    }

    // The reference this profile's ceiling scales off of: what a
    // high-recovery peer of this SAME profile would end up with after its
    // own (uncapped, but still role-bounded) top-up.
    const baseSetsAtHigh = day.exercises.map(ex =>
      Math.max(2, Math.round(ex.sets * policy.setVolumeMultiplier * RECOVERY_SET_MULTIPLIER.high * phaseConfig.sets_multiplier))
    )
    const extraAtHigh = simulateSetTopUp(baseSetsAtHigh, eligible, entries, restSeconds, targetSeconds, EXTRA_SETS_CAP, roleCeilings, reps)
    const ceilingSets = baseSetsAtHigh.map((s, i) =>
      Math.min(roleCeilings[i], Math.max(2, Math.round((s + extraAtHigh[i]) * recoveryRatio)))
    )

    return simulateSetTopUp(baseSets, eligible, entries, restSeconds, targetSeconds, EXTRA_SETS_CAP, ceilingSets, reps, weekSays)
  })
}

/**
 * stageTimeCap's set-count/removal trimming (STAGE 5, selection time) runs
 * ONCE, against block 1's anatomical_adaptation rest (-15s, see
 * PHASE_CONFIGS in periodization.ts). Every later block's phase can add real
 * rest time on top — Maximal Strength +45s, Power +60s — that the one-time
 * trim has no visibility into, since sets/reps/rest are all recomputed per
 * WEEK, well after selection-time trimming already ran. Measured directly
 * against the 9216-combo harness: the large majority of over-budget
 * worst-days land at week 9+ (block 3 onward, where 3 of 4 goal sequences
 * hit a rest-heavy strength/power phase), not week 1.
 *
 * Rather than re-running the full destructive stageTimeCap cascade (which
 * trims SETS — exactly what progression's frozen_week/sets_not_flat checks
 * expect to stay flat across a block's three loading weeks), this only
 * pulls the lever stageTimeCap's own Phase 2 already treats as acceptable
 * under time pressure: rest, never sets, and never the main lift below the
 * 60s floor structure's own main_lift_short_rest check expects. Deload
 * weeks are never passed in here — they're deliberately light and unlikely
 * to run over, and touching their rest would fight the same "designed to be
 * shorter" reasoning applyDurationFiller and scoreTimeFit already carve out
 * for them.
 */
function trimWeekRestForBudget(
  days: WorkoutDay[],
  budgetSeconds: number,
  trimLog?: ConstraintTraceEntry[],
  /**
   * Floor under a LOADED main lift's rest, from the goal's own
   * minLoadedMainLiftRestSeconds. Without it this function's hardcoded 60s
   * quietly overrode the goal floor set at prescription time — the
   * prescription said 90s for a conditioning squat and the trimmer took it
   * straight back to 60. Undefined keeps the historical 60s.
   */
  loadedMainLiftFloorSeconds?: number,
  /**
   * The trainee's style, so the accessory floor can be read off the SAME
   * table that prescribed the rest in the first place. Required in practice —
   * defaulted only so a caller that genuinely has no profile (none today)
   * degrades to the most common style rather than to a hardcoded number.
   */
  style: TrainingStyle = 'hybrid',
  /** A tier-1 pull-up or dip rests like a loaded main lift (false on a conditioning plan: his short-rest ruling). */
  bodyweightMainRestsLoaded = true,
): void {
  for (const day of days) {
    if (day.exercises.length === 0) continue
    let seconds = estimateDaySeconds(day)
    if (seconds <= budgetSeconds) continue

    // Accessories/isolation first, main lift last — same priority order as
    // stageTimeCap's own Phase 5 set-trimming. Cardio-tier exercises
    // (tier_4_finisher — mapTier's only mapping to that tier, so this is
    // cardio-exclusive) are excluded entirely, not just deprioritized.
    // Cutting an interval's rest toward this 30s floor doesn't shave time
    // off the exercise the way it does for a lift — it changes the
    // exercise into a different, more intense modality, and which of
    // several cardio exercises loses its ratio is purely an accident of
    // iteration order (measured live: two of seven identically-categorized
    // exercises got cut, the rest didn't, for no principled reason). A day
    // over budget because of its cardio reservation should shed a whole
    // exercise via selectExercisesForTrack's reservation, not have one
    // arbitrary survivor's rest quietly degraded here; a day over budget
    // for other reasons still trims normally, cardio just isn't a
    // candidate.
    // THE FIFTH PATH. The promoted floor was applied at four sites and missed
    // here, and this one trims LAST — so 227 promoted anchors were floored to
    // 60s upstream and then walked back down to 30 by this loop. Exactly the
    // shape the tier-1 round already recorded ("a constraint asserted at
    // three paths, missed at the fourth"), repeated one round later on the
    // same constraint. Caught by measuring the outcome rather than trusting
    // that wiring the call sites was the whole job.
    //
    // A promoted anchor counts as main HERE TOO: it is trimmed last, and its
    // floor is 60 rather than 30.
    const trimAnchor = dayAnchorExercise(day.exercises)
    const order = day.exercises
      .map((ex, i) => ({ i, isMain: ex.tier === 'tier_1_primary' || ex === trimAnchor }))
      .filter(({ i }) => day.exercises[i].tier !== 'tier_4_finisher')
      .sort((a, b) => Number(a.isMain) - Number(b.isMain))

    for (let pass = 0; pass < 6 && seconds > budgetSeconds; pass++) {
      let trimmed = false
      for (const { i, isMain } of order) {
        if (seconds <= budgetSeconds) break
        const ex = day.exercises[i]
        const restSeconds = parseRestSeconds(ex.rest)
        // The goal's floor only applies to a LOADED main lift, matching where
        // it was set at prescription time — a bodyweight main lift keeps the
        // goal's density, because the risk this guards is a bar, not a tier.
        // A PROMOTED anchor gets the flat 60 only, never the goal's loaded
        // floor — same scoping as mainLiftRestFloor itself: that higher
        // number is a density rule about a barbell main lift, and a promoted
        // Air Squat is not one.
        const isRealMain = ex.tier === 'tier_1_primary'
        const mainEntry = findEntry(ex.name)
        // A tier-1 pull-up or dip counts as loaded here too (mainLiftRestFloor, 22 Nov 2026).
        const mainFloor = isRealMain && loadedMainLiftFloorSeconds && !!mainEntry && (isExternallyLoaded(mainEntry) || (bodyweightMainRestsLoaded && !!mainEntry.accepts_added_load))
          ? Math.max(MAIN_LIFT_REST_FLOOR_SECONDS, loadedMainLiftFloorSeconds)
          : MAIN_LIFT_REST_FLOOR_SECONDS
        // The same floor the generation-time pass uses. These two held
        // separate copies of a flat 30 and therefore STACKED their cuts —
        // 75 -> 60 -> 45 -> 30 down the passes. `ex.tier` is already the
        // normalized vocabulary restFloorFor takes.
        // Against the UNBUDGETED prescription, never against the value the
        // earlier pass already cut — see restFloorFor's second parameter for
        // the measurement that forced that distinction.
        const floor = isMain
          ? mainFloor
          : restFloorFor(
              ex.tier ?? 'tier_3_isolation',
              unbudgetedRestSeconds(findEntry(ex.name), style) ?? restSeconds,
            )
        if (restSeconds <= floor) continue
        const newRest = Math.max(floor, restSeconds - 15)
        day.exercises[i] = { ...ex, rest: `${newRest}s` }
        trimmed = true
        seconds = estimateDaySeconds(day)
        // A mechanism that silently modifies plans and leaves no trace is
        // precisely how the cardio-reservation overrun stayed hidden for
        // this whole investigation — worth fixing on its own merits,
        // independent of whether a scorer ever reads it (see
        // scoreCardioShare in quality-score.ts and
        // run-trim-magnitude-report.ts, which does).
        trimLog?.push({
          exercise: ex.name, stage: 'time_cap',
          reason: `rest trimmed ${restSeconds}s -> ${newRest}s (day was ${Math.round((seconds + (restSeconds - newRest)) / 60)}min, budget ${Math.round(budgetSeconds / 60)}min) on ${day.day}`,
          secondsCut: restSeconds - newRest,
        })
      }
      if (!trimmed) break
    }
  }
}

/**
 * A 20-30 MINUTE DAY STILL OVER 30 ONCE REST IS AT ITS FLOOR GIVES UP A SET (15 Nov 2026, CSCS). His 18 Sep ruling:
 * protect the rest, do less. On a full-body day holding all four patterns the rep ramp grows the day past 30 with
 * every rest already at its floor, and the trim above may only touch rest. So: one set at a time off the accessories,
 * from the bottom up, and the main lift last (his 13 Sep shorten ruling), never below two (a beginner's floor, and one set is not a stimulus), never
 * an exercise removed, never a primer touched. Novices progress well on two working sets (ACSM 2009; Rhea et al.
 * 2003); a pattern missing from the day is the worse loss (the pattern floor). Only at 20-30, where the margin is
 * five minutes rather than eight or more.
 */
export function trimShortSessionSets(days: WorkoutDay[], maxSeconds: number, trimLog?: ConstraintTraceEntry[], flaggedJoints: Set<string> = new Set()): void {
  for (let d = 0; d < days.length; d++) {
    // The warm-up gives first (shortenWarmupToFit), then sets.
    let day = days[d].exercises.length > 0 ? shortenWarmupToFit(days[d], maxSeconds, flaggedJoints) : days[d]
    for (let guard = 0; guard < 100 && day.exercises.length > 0 && estimateDaySeconds(day) > maxSeconds; guard++) {
      // Accessories first, from the bottom of the session up, and the main lift last: his 13 Sep ruling for a shortened
      // day (protect the main lift, drop accessory work from the bottom up), applied to sets.
      // ...never a pull set the week's balance needs (22 Nov 2026, the persona audit's C18): the balance pass bumps a row
      // to answer the pushing, and this took that very set back, shipping two-day 20-30 weeks at push 4 / pull 2. A pull
      // whose set would leave pushing over 1.5x pulling goes last.
      const weekSets = (ps: string[]) => days.reduce((n, dd, k) => n + (k === d ? day : dd).exercises.filter(e => ps.includes(findEntry(e.name)?.movement_pattern ?? '') && findEntry(e.name)?.mechanics_tier !== 'primer').reduce((a, e) => a + (e.sets ?? 0), 0), 0)
      const push = weekSets(['horizontal_push', 'vertical_push']), pull = weekSets(['horizontal_pull', 'vertical_pull'])
      const needed = (ex: Exercise) => ['horizontal_pull', 'vertical_pull'].includes(findEntry(ex.name)?.movement_pattern ?? '') && push > (pull - 1) * 1.5
      const order = day.exercises
        .map((ex, i) => ({ ex, i }))
        .filter(({ ex }) => ex.tier !== 'tier_0_primer' && typeof ex.sets === 'number' && ex.sets > 2)
        .sort((a, b) => ((needed(a.ex) ? 1 : 0) - (needed(b.ex) ? 1 : 0)) || ((a.ex.tier === 'tier_1_primary' ? 1 : 0) - (b.ex.tier === 'tier_1_primary' ? 1 : 0)) || b.i - a.i)
      if (order.length === 0) break
      const { ex, i } = order[0]
      const exercises = day.exercises.slice()
      exercises[i] = { ...ex, sets: ex.sets - 1 }
      day = { ...day, exercises }
      trimLog?.push({
        exercise: ex.name, stage: 'time_cap',
        reason: `one set taken off (${ex.sets} -> ${ex.sets - 1}) so ${day.day} fits the 30 minutes, rest kept`,
      })
    }
    days[d] = day
  }
}

/**
 * Runs once per block, inside generateMesocycle's block loop, right after
 * that block's exercise names are rotated and before computeDurationTopUp.
 * Sized against THAT block's own real rest_adjust_seconds — not week 1's,
 * and not a forecast across every future block. Each block already knows
 * its own real phase config by the time this runs, so there's nothing to
 * guess: a day whose structure fit at generation-time's neutral rest can
 * still not fit once a heavier-rest phase's real number is honored (traced
 * live: the worst combo in the 9216-grid needed the identical rest-shave
 * re-applied in 12 of 12 non-deload weeks, growing from ~105s cut in week 1
 * to 855s cut in week 15, because nothing above trimWeekRestForBudget ever
 * asked this question once, per block, up front).
 *
 * Reuses the exact set-drop / exercise-removal priority order stageTimeCap
 * already uses at generation time (Phases 3-5) — this is the same
 * decision, re-run here because the day's real cost has changed, not a new
 * policy.
 *
 * Deliberately never writes an adjusted rest value onto a returned
 * exercise — only structure (sets, whether an exercise survives) changes
 * here. The per-week loop already derives real rest fresh every week via
 * adjustRest(ex.rest, restShift) from this exercise's neutral baseline; if
 * this function also baked the block's adjustment into the stored value,
 * it would apply twice.
 *
 * Budget comparison MUST match trimWeekRestForBudget's own accounting
 * (estimateDaySeconds — real warmup + session overhead + working sets +
 * any post-session cardio — against the full totalBudgetSeconds), not a
 * partial approximation. A first version of this function compared bare
 * working-set time against totalBudgetSeconds-minus-warmup-reserve (mirroring
 * computeDurationTopUp's own shorthand) and under-trimmed for short
 * sessions as a result — session overhead (2min) is a much bigger fraction
 * of a 30-45min budget than a 90+ one, and computeDurationTopUp's shorthand
 * is safe for it (only ever ADDS, so a generous estimate just adds
 * slightly less) in a way this function's DOWNWARD decision is not (a
 * generous estimate here means real overage slips through untrimmed).
 * Caught live: the bodyweight/bodybuilding/beginner/moderate-recovery
 * combo barely improved under the shorthand version (458 of 520 original
 * trim events still firing) because its remapped phase sequence for
 * bodyweight equipment never carries a positive rest_adjust_seconds at
 * all — the entire overage was this session-overhead gap, not a
 * cross-block rest increase, and the shorthand estimate was too generous
 * to see it.
 */
export function sizeBlockToRestBudget(
  blockDays: WorkoutDay[],
  restAdjustSeconds: number,
  totalBudgetSeconds: number,
  protectedNames: Set<string>,
  policy: GoalPolicy,
  trimLog?: ConstraintTraceEntry[],
  /** A shortening he asked for: these keep every set, whatever is left to give (his 13 Sep and 28 Nov rulings). */
  wholeNames?: ReadonlySet<string>,
): WorkoutDay[] {
  return blockDays.map(day => {
    if (day.exercises.length === 0) return day

    // Real, block-adjusted rest — used ONLY for this fit decision, never
    // stored. Same floor as adjustRest so this estimate can't diverge from
    // what the per-week loop will actually derive later. Reuses
    // estimateDaySeconds directly (rather than re-deriving its formula)
    // via a throwaway day object so this can never drift from the same
    // accounting trimWeekRestForBudget checks against later.
    const estimate = (exercises: Exercise[]) => {
      // Re-derived per call rather than hoisted: `exercises` shrinks as this
      // function trims, and the anchor can move when the previous one is cut.
      const anchor = dayAnchorExercise(exercises)
      return estimateDaySeconds({
        ...day,
        exercises: exercises.map(ex => ({
          ...ex,
          rest: `${Math.max(20, parseRestSeconds(ex.rest) + restAdjustSeconds, mainLiftRestFloor(findEntry(ex.name), policy, ex === anchor))}s`,
        })),
      })
    }

    let exercises = day.exercises
    // What went in only because there was time to spare goes first where this block's longer rests leave none.
    while (estimate(exercises) > totalBudgetSeconds && exercises.some(ex => ex.spare_work)) { const last = exercises.map(ex => !!ex.spare_work).lastIndexOf(true); exercises = exercises.filter((_, i) => i !== last) }
    if (estimate(exercises) <= totalBudgetSeconds) return exercises === day.exercises ? day : { ...day, exercises }

    let removedAny = false

    // Phase A: drop sets toward each exercise's role floor, biggest first —
    // same priority order as enforceDayDurationBudget's own safety net.
    // Cardio-tier exempt, same reasoning as trimWeekRestForBudget/
    // stageTimeCap: cutting an interval's sets changes what the exercise
    // IS, not just its duration.
    for (let pass = 0; pass < 10 && estimate(exercises) > totalBudgetSeconds; pass++) {
      const trimmable = exercises
        .map((ex, i) => {
          const entry = findEntry(ex.name)
          const role = entry ? getVolumeRole(entry) : null
          const floor = role ? getRoleSetFloor(role) : 2
          return { i, sets: ex.sets, entry, role, floor }
        })
        .filter(t => t.entry && t.entry.mechanics_tier !== 'primer' && t.entry.mechanics_tier !== 'cardio' && t.sets > t.floor && !wholeNames?.has(exercises[t.i].name))
      if (trimmable.length === 0) break
      const protectedRoles = new Set(['main', 'conditioning'])
      const nonProtected = trimmable.filter(t => !t.role || !protectedRoles.has(t.role))
      const candidates = nonProtected.length > 0 ? nonProtected : trimmable
      candidates.sort((a, b) => b.sets - a.sets)
      const target = candidates[0].i
      const ex = exercises[target]
      exercises = exercises.map((e, i) => (i === target ? { ...e, sets: e.sets - 1 } : e))
      trimLog?.push({
        exercise: ex.name, stage: 'time_cap',
        reason: `sets trimmed ${ex.sets} -> ${ex.sets - 1} to fit this block's real rest cost on ${day.day}`,
      })
    }

    // Phase B: still over even at every set floor — remove whole
    // exercises, same order as stageTimeCap's own Phase 4 (lowest tier
    // first, since selection sorts tier1->tier2->tier3->cardio so the END
    // of the array is lowest-tier; required-slot and cardio exercises
    // never removed; floor of 3 exercises remaining, matching
    // stageTimeCap's own floor).
    for (
      let guard = 0;
      guard < 10 && estimate(exercises) > totalBudgetSeconds
        && trainingSlotCount(exercises.map(e => findEntry(e.name))) > 3;
      guard++
    ) {
      const entriesNow = exercises.map(ex => findEntry(ex.name))
      // NEVER THE DAY'S MAIN LIFT (21 Nov 2026): his 13 Sep "protect the main lift and drop accessories" held for sets
      // (Phase A) and not here. Once the week's trunk work was protected, a heavy block's trim walked past it and took
      // an advanced lifter's Pull-Ups, the day's anchor for eleven weeks. A day that cannot fit without it stays over
      // and says so, which is the honest outcome.
      const tiersNow = classifyRotationTiers(exercises)
      // By the track's priority, never by position (F10): the day keeps the work it is named for longest.
      const removeIdx = trimVictimIndex(entriesNow, i => {
        const entry = entriesNow[i]
        return !!entry && entry.mechanics_tier !== 'cardio' &&
          tiersNow[i] !== 'main' &&
          !protectedNames.has(exercises[i].name) &&
          !isStructuralSlot(entriesNow, i, day.focus)
      }, namedSlotOrder(day.focus))
      if (removeIdx < 0) break
      const removed = exercises[removeIdx]
      exercises = exercises.filter((_, i) => i !== removeIdx)
      removedAny = true
      trimLog?.push({
        exercise: removed.name, stage: 'structure',
        reason: `dropped entirely — ${day.day} still over budget at every set floor once this block's real rest is honored`,
      })
    }

    return removedAny
      ? { ...day, exercises, block_size_note: 'Fewer exercises this block — heavier lifts need longer rest between sets.' }
      : { ...day, exercises }
  })
}

/**
 * ONE BLOCK'S WEEKS HANDED TO THE OWNER OF EACH MUSCLE'S WEEK (block-volume.ts), with what this person's day may hold, and
 * the days it changed tidied: their optional close-out sized again and their per-set chips matched to the new counts.
 * Generation calls it once a block; an edit road that puts his own lifts back calls it with `setsOnly` (nothing leaves).
 */
export function settleWeeksVolume(
  weeks: MesocycleWeek[], profile: UserProfile, exclusions: string[],
  opts: Pick<VolumeRules, 'required'> & Partial<Pick<VolumeRules, 'neverAdd' | 'leaveAlone' | 'mayWrite' | 'setsOnly'>> & { /** The weeks before these ones, as they stand. */ before?: readonly MesocycleWeek[] },
): VolumeSettlement | null {
  const loading = weeks.filter(w => !w.is_deload), length = profile.session_duration_preference || '45-60'
  if (loading.length === 0) return null
  const pool = getConstrainedPool(profile, exclusions, { block: Math.max(0, (weeks[0].block_number ?? 1) - 1) })
  const flagged = getFlaggedJoints(profile.injuries ?? [])
  const settled = settleBlockVolume(weeks, {
    neverAdd: false, ...opts,
    band: volumeBand(profile, liftingDayCount(loading[0].days), directMuscles(pool)),
    maxSeconds: getSessionMaximumSeconds(length), setCap: sessionSetCap(profile, profile.training_experience || 'novice') ?? Infinity,
    neverGrow: effectiveRecoveryCapacity(profile) === 'low', threes: length !== '20-30', minSeconds: length !== '20-30' ? getSessionMinimumSeconds(length) : undefined, takeOff: Math.max(...[(ex: Exercise) => Math.max(0, ex.week_over ?? 0), (ex: Exercise) => (ex.week_over === -1 ? ex.sets : 0)].map(f => loading[0].days.reduce((n, d) => n + d.exercises.reduce((a, ex) => a + f(ex), 0), 0))),
    keeps: entry => entry.movement_pattern === 'core' && isIndicatedFor(entry, flagged),
    roleOf: (ex, entry) => slotRole(ex, entry) ?? 'conditioning', roleFloor: getRoleSetFloor, roleCeiling: r => getRoleSetCeiling(r, false),
    namedAt: (day, entry) => { const k = namedSlotOrder(day.focus, profile.training_style || 'hybrid').indexOf(entry.movement_pattern); return k < 0 ? 99 : k },
    // (A Shoulders day's borrowed leg move: three sets at most, and fewer than the day's own biggest where that has four.)
    mostSets: (day, ex) => { const x = findEntry(ex.name); if (!x || !isWeekSupportLeg(day.focus, x)) return Infinity
      const own = Math.max(0, ...day.exercises.filter(e => { const o = findEntry(e.name); return !!o && o.mechanics_tier !== 'primer' && !isWeekSupportLeg(day.focus, o) }).map(e => e.sets)); return Math.max(2, Math.min(3, own)) },
    workingSets: beginnerWorkingSets,
    dayKeepsItsWork: (day, without) => { const left = day.exercises.filter(e => e !== without).map(e => findEntry(e.name)).filter((e): e is ExerciseEntry => !!e)
      const lost = findEntry(without.name)
      // (A day named for pulling keeps two pulls: an Upper Pull day had been left with one pulldown so that a row could round a pair up elsewhere.)
      const pulls = (e?: ExerciseEntry) => !!e && isCompoundLift(e) && (e.movement_pattern === 'horizontal_pull' || e.movement_pattern === 'vertical_pull')
      if (/Pull|Back/.test(day.focus) && pulls(lost) && left.filter(pulls).length < 2) return false
      return dayHoldsDefiningWork(day.focus, left) && (legDayHolds(day.focus, left) || !legDayHolds(day.focus, day.exercises.map(e => findEntry(e.name)).filter((e): e is ExerciseEntry => !!e))) && !(lost && FUNDAMENTAL_PATTERNS.has(mapMovementPattern(lost.movement_pattern)) && !left.some(e => mapMovementPattern(e.movement_pattern) === mapMovementPattern(lost.movement_pattern))) },
  })
  for (const w of weeks) for (const d of w.days) for (const ex of d.exercises) { delete ex.week_over; delete ex.spare_work }
  // HOW OFTEN HE TRAINS NOW (easeIntoTraining), once the owner has chosen the block's exercises, so nothing after this fills it
  // back up. A muscle may sit under its floor in those weeks only.
  const lower = isLowerBlock(profile, weeks)
  if (easesIn(profile)) for (const d of easeIntoTraining(weeks, profile, opts.before ?? [], opts.mayWrite)) settled.changed.add(d)
  if (lower) for (const w of weeks) for (const d of w.days) if (d.exercises.length > 0) settled.changed.add(d.day)
  tidySettledDays(weeks, settled.changed, profile, opts.mayWrite)
  keepFinisher(weeks, profile, opts.mayWrite)
  if (lower) easeFirstBlock(weeks, opts.mayWrite)
  return settled
}

/** A blueprint block is only ever eased for how often he trains now: nothing is filled, balanced or taken off it. */
function settleSheetBlock(weeks: MesocycleWeek[], profile: UserProfile, before: readonly MesocycleWeek[]): null {
  if (easesIn(profile)) { easeIntoTraining(weeks, profile, before); for (const w of weeks) reconcilePerSetLoads(w.days) }
  if (isLowerBlock(profile, weeks)) easeFirstBlock(weeks)
  return null
}
const isLowerBlock = (profile: UserProfile, weeks: readonly MesocycleWeek[]): boolean => startsLower(profile) && (weeks[0]?.block_number ?? 1) === 1
/** ...and its hard cardio waits for the next block (hard-days.ts easyFirstBlockDay). In place. */
function easeFirstBlock(weeks: MesocycleWeek[], mayWrite?: (w: MesocycleWeek, d: WorkoutDay) => boolean): void {
  for (const w of weeks) w.days.forEach((d, i) => { if (!mayWrite || mayWrite(w, d)) w.days[i] = easyFirstBlockDay(d) })
}
/** The rows of a day that hold working sets he has not chosen himself, in the units they are cut by: an exercise, or a pair done together. */
function setUnits(d: WorkoutDay): { rows: Exercise[]; main: boolean }[] {
  const isMain = (ex: Exercise) => { const e = findEntry(ex.name); return !!e && slotRole(ex, e) === 'main' }
  const main = d.exercises.find(isMain) ?? dayAnchorExercise(d.exercises)
  const units = new Map<string, { rows: Exercise[]; main: boolean }>()
  d.exercises.forEach((ex, i) => {
    if (!isWorkRow(ex) || ex.sets_by_person || typeof ex.sets !== 'number' || findEntry(ex.name)?.mechanics_tier === 'cardio') return
    const key = ex.superset_label ? `pair ${ex.superset_label[0]}` : `row ${i}`, u = units.get(key) ?? { rows: [], main: false }
    u.rows.push(ex); u.main ||= ex === main
    units.set(key, u)
  })
  return [...units.values()]
}
const weekWorkSets = (w: Pick<MesocycleWeek, 'days'>): number => w.days.reduce((n, d) => n + d.exercises.reduce((a, ex) => a + (isWorkRow(ex) && typeof ex.sets === 'number' && findEntry(ex.name)?.mechanics_tier !== 'cardio' ? ex.sets : 0), 0), 0)
/**
 * A WEEK BROUGHT DOWN TO A NUMBER OF SETS: one at a time off whatever has most, accessories before the day's main lift, the fullest
 * day first, never under `floor` (the main lift's own is `mainFloor`). Only ever takes off, so every cap that binds still does.
 */
function cutWeekTo(w: MesocycleWeek, target: number, floor: number, mainFloor: number, mayWrite?: (w: MesocycleWeek, d: WorkoutDay) => boolean): void {
  const units = w.days.flatMap((d, i) => (mayWrite && !mayWrite(w, d) ? [] : setUnits(d).map((u, k) => ({ ...u, day: d, i, k }))))
  const top = (u: { rows: Exercise[] }) => Math.max(...u.rows.map(r => r.sets))
  const dayTotal = (d: WorkoutDay) => weekWorkSets({ days: [d] })
  for (let left = weekWorkSets(w) - Math.floor(target), guard = 0; left > 0 && guard < 400; guard++) {
    const next = units.filter(u => top(u) > (u.main ? mainFloor : floor))
      .sort((a, b) => Number(a.main) - Number(b.main) || top(b) - top(a) || dayTotal(b.day) - dayTotal(a.day) || b.k - a.k || a.i - b.i)[0]
    if (!next) return
    for (const r of next.rows) if (r.sets > (next.main ? mainFloor : floor)) { r.sets -= 1; left -= 1 }
  }
}
/** The most a week's sets rise by while he comes back to his full plan (CSCS: about a quarter more work a week). */
const COMING_BACK_STEP = 1.25
/**
 * HOW OFTEN HE TRAINS NOW SHAPES HOW HE STARTS (setup's health screen; gp-hold.ts; the lead's CSCS rulings, 27 Dec 2026). A cap each
 * time, so it reads the same however often a rebuild asks it, and only ever down: low recovery, a beginner's 18, pregnancy, a
 * health tick and the volume owner's ceilings all bind first. Never a warm-up drill, and never sets he chose himself. In place.
 *
 * NOT AT THE MOMENT: his level still picks the exercises, and the first block holds the sets a returning lifter starts on: three on the
 * day's main lift, two on the rest (ACSM's one to three sets for the untrained and detrained; the soreness and the tendon load
 * are what volume buys first), with a lighter week of about two thirds of that. The next block climbs back to the full plan by no
 * more than a quarter a week (it had gone up by half and more in one week).
 * ONCE OR TWICE A WEEK, with four or more lifting days: twice the days he is used to, so weeks 1 and 2 hold everything but the
 * main lift at two sets, full from week 3. With three days or fewer it is deliberately no change.
 */
function easeIntoTraining(weeks: MesocycleWeek[], profile: UserProfile, before: readonly MesocycleWeek[], mayWrite?: (w: MesocycleWeek, d: WorkoutDay) => boolean): Set<string> {
  const block = weeks[0]?.block_number ?? 1, changed = new Set<string>()
  const was = new Map(weeks.flatMap(w => w.days.map(d => [d, weekWorkSets({ days: [d] })] as const)))
  const capAt = (w: MesocycleWeek, mainCap: number, cap: number) => { for (const d of w.days) if (!mayWrite || mayWrite(w, d)) for (const u of setUnits(d)) for (const ex of u.rows) ex.sets = Math.min(ex.sets, u.main ? mainCap : cap) }
  const spanOf = (list: readonly MesocycleWeek[]) => Math.max(0, ...list.filter(w => !w.is_deload).map(weekWorkSets))
  if (startsLower(profile) && block === 1) {
    for (const w of weeks) capAt(w, 3, 2)
    const loading = spanOf(weeks) || spanOf(before)
    for (const w of weeks) if (w.is_deload && loading > 0) cutWeekTo(w, loading * 2 / 3, 1, 2, mayWrite)
  } else if (startsLower(profile) && block === 2) {
    const from = spanOf(before.filter(w => w.block_number === 1))
    if (from > 0) for (const w of weeks) if (!w.is_deload) cutWeekTo(w, from * COMING_BACK_STEP ** (w.week_in_block ?? 1), 2, 3, mayWrite)
  } else if (profile.current_training === 'one_two' && block === 1 && liftingDayCount((weeks.find(w => !w.is_deload) ?? weeks[0]).days) >= 4) {
    for (const w of weeks) if (!w.is_deload && w.week_number <= 2) capAt(w, Infinity, 2)
  }
  // THE LIGHTER WEEK NEVER HOLDS MORE OF AN EXERCISE THAN THE LOADING WEEKS AHEAD OF IT.
  for (const w of weeks) if (w.is_deload) for (const d of w.days) if (!mayWrite || mayWrite(w, d)) for (const u of setUnits(d)) for (const ex of u.rows) {
    const held = weeks.filter(l => !l.is_deload).flatMap(l => l.days.filter(x => x.day === d.day).flatMap(x => x.exercises.filter(o => o.name === ex.name).map(o => o.sets)))
    if (held.length > 0 && block <= 2) ex.sets = Math.min(ex.sets, Math.min(...held))
  }
  for (const [d, n] of was) if (weekWorkSets({ days: [d] }) !== n) changed.add(d.day)
  return changed
}
/** Does how often he trains now change how he starts? Never asked, and "Three times or more", are not touched at all. */
const easesIn = (profile: UserProfile): boolean => startsLower(profile) || profile.current_training === 'one_two'
/** Days whose sets just moved: their optional close-out is sized again and their per-set chips matched to the new counts, in place. */
function tidySettledDays(weeks: MesocycleWeek[], changed: ReadonlySet<string>, profile: UserProfile, mayWrite?: (w: MesocycleWeek, d: WorkoutDay) => boolean): void {
  if (changed.size === 0) return
  const length = profile.session_duration_preference || '45-60'
  for (const w of weeks) {
    const touched = new Set<number>()
    w.days.forEach((d, i) => { if (changed.has(d.day) && d.exercises.length > 0 && (!mayWrite || mayWrite(w, d))) { touched.add(i); if (!w.is_deload) w.days[i] = withoutFiller(d) } })
    if (!w.is_deload) applyDurationFiller(w.days.filter((_, i) => touched.has(i)), profile, getGoalPolicy(profile.fitness_goal || 'hypertrophy'), getDurationBudgetSeconds(length), getSessionMinimumSeconds(length))
    reconcilePerSetLoads(w.days.filter((_, i) => touched.has(i)))
  }
}
/** An exercise he put there himself (added it, or swapped it in), or whose sets he chose: the last to give a set, and never taken off. */
const isHisRow = (ex: Exercise): boolean => !!(ex.added_by_person || ex.swapped_for || ex.sets_by_person)
/**
 * A SESSION INSIDE ITS SET CAP ON EVERY ROAD THAT REBUILDS (27 Dec 2026, the lead's CSCS ruling): his own lifts go back on after
 * generation has capped each day, so a beginner's day shipped at 19 and 20 against his 18. A block at a time, the same
 * in every week it writes, so the block keeps one shape: a set off the smallest work first, then a set off an exercise
 * he put there himself, and only with everything at two sets does a small exercise go. Never the day's main lift, a
 * build-up test, a rehab drill, sets he chose, an exercise of his own, nor a pattern's last work of the week. In place.
 */
function capRebuiltBlock(weeks: MesocycleWeek[], profile: UserProfile, mayWrite: (w: MesocycleWeek, d: WorkoutDay) => boolean): Set<string> {
  const changed = new Set<string>(), cap = sessionSetCap(profile, profile.training_experience || 'novice')
  if (cap == null) return changed
  const flagged = getFlaggedJoints(profile.injuries ?? [])
  const work = (ex: Exercise) => { const e = findEntry(ex.name); return e && e.mechanics_tier !== 'primer' && ex.tier !== 'tier_0_primer' && slotRole(ex, e) !== 'conditioning' ? e : undefined }
  for (const dayName of new Set(weeks.flatMap(w => w.days.map(d => d.day)))) for (let guard = 0; guard < 40; guard++) {
    const here = weeks.flatMap(w => { const d = w.days.find(x => x.day === dayName && x.exercises.length > 0); return d && mayWrite(w, d) ? [{ w, d }] : [] })
    const over = here.filter(t => beginnerWorkingSets(t.d) > cap).sort((a, b) => beginnerWorkingSets(b.d) - beginnerWorkingSets(a.d))[0]
    if (!over) break
    const anchor = dayAnchorExercise(over.d.exercises)?.name, ledger = weekLedger(over.w.days)
    const rows = over.d.exercises.map((ex, i) => ({ ex, i, entry: work(ex)! })).filter(t => !!t.entry && slotRole(t.ex, t.entry) !== 'main' && t.ex.name !== anchor && !t.ex.calibration_ramp && !t.ex.sets_by_person)
    const fed = (e: ExerciseEntry) => Math.max(0, ...(Object.keys(muscleShare(e)) as MuscleGroup[]).filter(m => muscleShare(e)[m] === 1).map(m => ledger[m]))
    const small = (e: ExerciseEntry) => (e.mechanics_tier === 'tier3_isolation' || e.movement_pattern === 'core' ? 0 : 1)
    // (Work his injuries put there gives last of all, after a small exercise has gone, and never under two: the lead's ruling, 27 Dec 2026.)
    const rehab = (t: { entry: ExerciseEntry }) => isIndicatedFor(t.entry, flagged)
    const givers = rows.filter(t => t.ex.sets > 2).sort((a, b) => (isHisRow(a.ex) ? 1 : 0) - (isHisRow(b.ex) ? 1 : 0) || b.ex.sets - a.ex.sets || small(a.entry) - small(b.entry) || fed(b.entry) - fed(a.entry) || b.i - a.i)
    const less = (gives: { ex: Exercise } | undefined) => { if (!gives) return false
      for (const { d } of here) d.exercises = d.exercises.map(ex => (ex.name === gives.ex.name && work(ex) && ex.sets > 2 && !ex.sets_by_person ? { ...ex, sets: ex.sets - 1 } : ex))
      changed.add(dayName)
      return true }
    if (less(givers.find(t => !rehab(t)))) continue
    const plane = (e: ExerciseEntry) => (e.movement_pattern === 'single_leg' ? 'knee_dominant' : e.movement_pattern)
    const last = (e: ExerciseEntry) => here.some(({ w }) => !w.days.some(d => d.exercises.some(o => { const x = work(o); return !!x && plane(x) === plane(e) && !(d.day === dayName && o.name === e.name) })))
    const goes = rows.filter(t => !isHisRow(t.ex) && !t.ex.superset_label && t.entry.mechanics_tier !== 'tier1_compound' && !rehab(t) && !last(t.entry)
      && dayHoldsDefiningWork(over.d.focus, rowsLeft(over.d, t.ex)))
      .sort((a, b) => small(a.entry) - small(b.entry) || fed(b.entry) - fed(a.entry) || b.i - a.i)[0]
    if (!goes || trainingSlotCount(over.d.exercises.map(ex => findEntry(ex.name))) <= 3) { if (less(givers.find(rehab))) continue; break }
    for (const { d } of here) { d.exercises = d.exercises.filter(ex => ex.name !== goes.ex.name); d.warmup = warmupAsDrawn(d.warmup, new Map([[goes.ex.name, 0]])) ?? d.warmup }
    changed.add(dayName)
  }
  return changed
}
/**
 * DAYS AN EASE-OFF WROTE COME INSIDE THE SET CAP OF THE PERSON AS HE IS TODAY (27 Dec 2026, the lead's CSCS ruling): each move that loads a
 * sore back is swapped one for one, so a 90-minute day kept 36 sets against the 22 a sore back is held to. The one cap
 * every rebuild uses, on those days only. The same weeks where nothing was over; the given weeks are never changed.
 */
export function capWrittenDays(weeks: MesocycleWeek[], profile: UserProfile, wrote: (weekNumber: number, dayName: string) => boolean): MesocycleWeek[] {
  const out = [...weeks]
  for (const block of new Set(weeks.map(w => w.block_number))) {
    const mine = weeks.filter(w => w.block_number === block && w.days.some(d => wrote(w.week_number, d.day))).map(w => ({ ...w, days: w.days.map(d => (wrote(w.week_number, d.day) ? structuredClone(d) : d)) }))
    const writes = (w: MesocycleWeek, d: WorkoutDay) => wrote(w.week_number, d.day), changed = capRebuiltBlock(mine, profile, writes)
    if (changed.size === 0) continue
    // (Its optional close-out stays as it was: an eased day is not filled back up, and it comes back as it stood.)
    for (const w of mine) { reconcilePerSetLoads(w.days.filter(d => changed.has(d.day) && writes(w, d))); const i = out.findIndex(o => o.week_number === w.week_number); out[i] = { ...out[i], days: out[i].days.map((d, k) => (changed.has(d.day) && writes(w, d) ? w.days[k] : d)) } }
  }
  return out
}
const isWorkRow = (ex: Exercise): boolean => ex.tier !== 'tier_0_primer' && !ex.jump_block && findEntry(ex.name)?.mechanics_tier !== 'primer'
const rowsLeft = (d: WorkoutDay, without: Exercise): ExerciseEntry[] => d.exercises.filter(e => e !== without).map(e => findEntry(e.name)).filter((e): e is ExerciseEntry => !!e)

/**
 * FULL BODY TWICE NEVER COSTS THE CARDIO MINUTES THE OLD PAIR OF DAYS LEFT ROOM FOR (the lead's ruling, 27 Dec 2026): a back day of four
 * exercises had ended in a quarter of an hour of rowing intervals, and the fuller day in none. Someone whose spare time is a
 * finisher gets what is left under the top of the length he chose: optional like any finisher, and the first thing to give way.
 */
function keepFinisher(weeks: MesocycleWeek[], profile: UserProfile, mayWrite?: (w: MesocycleWeek, d: WorkoutDay) => boolean): void {
  const recovery = effectiveRecoveryCapacity(profile), length = profile.session_duration_preference || '45-60'
  if (recovery === 'low' || recovery === 'moderate' || profile.conditioning_preference === 'avoid' || length === '20-30' || length === '30-45') return
  if (!twoDaysOnceSplit(profile.fitness_goal || 'hypertrophy', profile.workout_split_preference || 'ai_recommendation', profile.training_style || 'hybrid')) return
  const { heavyDayBrief } = getConditioningProfile(profile.fitness_goal, healthCautionApplies(profile), easyCardioOnly(profile))
  for (const w of weeks) {
    const lifting = w.days.filter(d => d.exercises.length > 0)
    if (w.is_deload || lifting.length !== 2 || !lifting.every(d => /^Full Body/.test(d.focus))) continue
    for (const d of lifting) {
      if (d.recommendedCardio || d.conditioning_note || d.mobilityFiller || (mayWrite && !mayWrite(w, d))) continue
      const minutes = Math.min(15, Math.floor((getSessionMaximumSeconds(length) - estimateDaySeconds(d)) / 60))
      if (minutes < 5) continue
      d.conditioning_note = `Optional finisher: ${heavyDayBrief.activity} (~${minutes} min) — today's session ran under your time budget.`
      d.recommendedCardio = { ...heavyDayBrief, duration: minutes, timing: 'post_session', is_filler: true,
        reason: 'Session finished under the time budget; a light finisher fills the remaining time without adding lifting volume.' }
    }
  }
}
/**
 * A REBUILT PLAN ENDS INSIDE THE BAND TOO (27 Dec 2026, docs/plans/weekly-volume-owner.md 3.6): his own lifts, swaps and bans went back
 * on after generation had settled the week, so the owner runs again, block by block, on the days this rebuild wrote and
 * never on a trained, protected, lightened or paused one. SETS ONLY: nothing he had comes off, and none goes up in late pregnancy.
 * Then each day comes inside its set cap (capRebuiltBlock) and the lighter week inside the loading weeks'.
 */
export function settleRebuiltVolume(
  weeks: MesocycleWeek[], profile: UserProfile, exclusions: string[],
  opts: { fromWeek: number; /** The weeks as generation settled them, before his lifts went back on: a week that still trains every muscle the same is left alone. */ fresh?: readonly MesocycleWeek[]; planCreatedAt?: string; mayWrite: (weekNumber: number, dayName: string) => boolean; profileFor?: (weekNumber: number) => UserProfile },
): MesocycleWeek[] {
  if (isStartingOut(profile)) return weeks
  const writes = (w: MesocycleWeek, d: WorkoutDay) => !d.lightened_today && opts.mayWrite(w.week_number, d.day)
  const out = [...weeks]
  for (const block of new Set(weeks.filter(w => w.week_number >= opts.fromWeek).map(w => w.block_number))) {
    // (A day this road may not write is handed over as the object it is, and comes back as it: the plan update tells a kept day by that.)
    const ahead = weeks.filter(w => w.block_number === block && w.week_number >= opts.fromWeek).map(w => ({ ...w, days: w.days.map(d => (writes(w, d) ? structuredClone(d) : d)) }))
    const loading = ahead.filter(w => !w.is_deload), changed = new Set<string>(), who = opts.profileFor?.(ahead[ahead.length - 1].week_number) ?? profile
    const same = (w: MesocycleWeek) => { const f = opts.fresh?.find(o => o.week_number === w.week_number); if (!f) return false; const a = weekLedger(w.days), b = weekLedger(f.days); return (Object.keys(a) as MuscleGroup[]).every(m => a[m] === b[m]) }
    // Only a block his own lifts left outside the band: a week inside it is as generation settled it.
    const band = loading.length > 0 ? volumeBand(profile, liftingDayCount(loading[0].days), directMuscles(getConstrainedPool(profile, exclusions))) : null
    if (band && !loading.every(same) && (volumeGaps(loading, band).length > 0 || volumeExcess(loading, band).length > 0)) {
      const neverAdd = isPregnant(profile) && ahead.some(w => planWeekIsLate(profile, opts.planCreatedAt, w.week_number))
      const run = (o: { neverAdd: boolean; leaveAlone?: ReadonlySet<string> }) => { for (const d of settleWeeksVolume(ahead, who, exclusions, { required: new Set(), setsOnly: true, mayWrite: writes, ...o })?.changed ?? []) changed.add(d) }
      // WHAT HE PUT THERE HIMSELF GIVES LAST (27 Dec 2026, the lead's CSCS ruling): the week is settled round the exercises he added or swapped
      // in, and only where a muscle is still past its ceiling is the cut asked of them too.
      const his = new Set(loading.flatMap(w => w.days.flatMap(d => d.exercises.filter(isHisRow).map(e => e.name))))
      run({ neverAdd, leaveAlone: his })
      if (his.size > 0 && volumeExcess(loading, band).length > 0) run({ neverAdd: true })
    }
    // HOW HE STARTS STAYS AS IT IS: his own lifts went back on at the sets they had (easeIntoTraining).
    if (easesIn(who)) {
      const eased = easeIntoTraining(ahead, who, out.filter(w => w.week_number < ahead[0].week_number), writes)
      if (isLowerBlock(who, ahead)) { easeFirstBlock(ahead, writes); for (const w of ahead) for (const d of w.days) if (writes(w, d)) eased.add(d.day) }
      for (const w of ahead) reconcilePerSetLoads(w.days.filter(d => eased.has(d.day) && writes(w, d)))
      for (const d of eased) changed.add(d)
    }
    const capped = capRebuiltBlock(ahead, who, writes)
    // THE LIGHTER WEEK NEVER HOLDS MORE OF AN EXERCISE THAN THE LOADING WEEKS AHEAD OF IT, whatever put it there; sets he chose are his.
    for (const w of ahead) if (w.is_deload && loading.length > 0) for (const d of w.days) if (writes(w, d)) d.exercises = d.exercises.map(e => {
      const held = e.sets_by_person || !isWorkRow(e) ? [] : loading.flatMap(l => l.days.filter(x => x.day === d.day).flatMap(x => x.exercises.filter(o => o.name === e.name).map(o => o.sets)))
      if (held.length === 0 || e.sets <= Math.min(...held)) return e
      capped.add(d.day)
      return { ...e, sets: Math.min(...held) }
    })
    tidySettledDays(ahead, capped, who, writes)
    for (const d of capped) changed.add(d)
    if (changed.size > 0) for (const w of ahead) { const at = out.findIndex(o => o.week_number === w.week_number), was = out[at]
      if (was.days.some((d, i) => changed.has(d.day) && w.days[i] !== d)) out[at] = { ...was, days: was.days.map((d, i) => (changed.has(d.day) ? w.days[i] : d)) } }
  }
  // FROM 28 WEEKS NO BLOCK GROWS PAST THE WEEK SHE CAME INTO IT WITH, last, over every block above (holdLateWeekSets).
  if (isPregnant(profile)) {
    const held = out.map(w => (w.week_number < opts.fromWeek ? w : { ...w, days: w.days.map(d => (writes(w, d) ? structuredClone(d) : d)) }))
    const late = holdLateWeekSets(held, profile, opts.planCreatedAt, (w, d) => w.week_number >= opts.fromWeek && writes(w, d))
    for (const [n, days] of late) {
      const i = out.findIndex(w => w.week_number === n)
      tidySettledDays([held[i]], days, profile, writes)
      out[i] = { ...out[i], days: out[i].days.map((d, k) => (days.has(d.day) ? held[i].days[k] : d)) }
    }
  }
  return out
}
/** A day with its optional close-out taken off, so it can be sized again. */
function withoutFiller(day: WorkoutDay): WorkoutDay {
  // (A cardio session of its own is not part of the day's time, so a set more or less never costs it.)
  const own = day.recommendedCardio?.is_filler && day.recommendedCardio.timing !== 'independent_session'
  return { ...day, mobilityFiller: undefined, ...(own ? { recommendedCardio: undefined, conditioning_note: undefined } : {}) }
}

/**
 * ONE DAY, FITTED TO THE TIME SOMEBODY ACTUALLY HAS — 13 Sep 2026.
 *
 * Ashley picked "I've only got 25 minutes today" as the next gap, and ruled on
 * what gets cut: options were protect the main lift and drop accessories
 * (recommended), take a set off everything, or shorten the rests. She chose
 * PROTECT THE MAIN LIFT. You still squat, and you still squat properly; the
 * accessory work at the end goes, from the bottom up, until it fits.
 *
 * ALMOST NONE OF THAT IS NEW. sizeBlockToRestBudget already trims a day to an
 * explicit budget and already does it in exactly that order — its Phase A
 * refuses to touch a `main` role's sets while anything else can still give,
 * and its Phase B removes whole exercises lowest-tier-first, never a protected
 * name, never below three. It has simply never been called with a budget
 * SMALLER than the one the profile asks for, or pointed at a single day.
 *
 * ONE EXPORT, DOING THE PAIR, for the reason settleWeekBalance's comment gives
 * a few hundred lines up: trimming sets and then trimming rest have to travel
 * together, and trimWeekRestForBudget and getGoalPolicy stay private so no
 * caller can reach for half of it.
 *
 * IT REPORTS WHAT IT COULD NOT DO. A day with three exercises and a long main
 * lift may not reach 25 minutes at all; the honest answer is the day it CAN
 * build plus the time that day really takes, so the confirm card can say "the
 * closest I can get is 32 minutes" rather than quietly missing the target.
 */
export interface DayShortening {
  week: MesocycleWeek
  changed: boolean
  /** Exercises that came out entirely, in the order they were dropped. */
  droppedExercises: string[]
  /** Working sets removed from exercises that stayed. */
  setsRemoved: number
  /** What the day actually takes now, rounded to a minute — not what was asked for. */
  achievedMinutes: number
  /**
   * Minutes of OPTIONAL filler (the mobility flow or light finisher a short
   * day is topped up with) that came off before any exercise was touched.
   * Always 0 or more; a receipt that names what came out must name this too,
   * or a shortening that only trimmed padding reads as nothing happening.
   */
  fillerMinutesRemoved: number
  /** Why nothing happened, in words a person can read. Empty when `changed`. */
  refusal?: string
  /** Said before the tap when the cut went below the usual floor to fit the time (advise, then allow: 28 Nov 2026). */
  note?: string
}

/**
 * The lifts a shortening must not touch: every genuine tier-1 compound on the
 * day, or — on a day that has none — the one dayAnchorExercise promotes.
 *
 * dayAnchorExercise deliberately returns undefined when a real tier-1 is
 * present (its own comment: so a caller can never confuse "promoted" with "was
 * always the main lift"), which is why both halves are needed here.
 */
function mainLiftNamesOf(day: WorkoutDay): Set<string> {
  const tierOne = day.exercises.filter(ex => findEntry(ex.name)?.mechanics_tier === 'tier1_compound')
  if (tierOne.length > 0) return new Set(tierOne.map(ex => ex.name))
  const promoted = dayAnchorExercise(day.exercises)
  return new Set(promoted ? [promoted.name] : [])
}

const CLASS_SHORTEST_MINUTES = 10
/** How far over the time asked for a cut session may run to keep a second and third movement (said in its note). */
const SHORT_SESSION_OVER_SECONDS = 180

/** Legs, push or pull: what a short session tries to hold one of each of. */
function bodyThird(e: Exercise): 'legs' | 'push' | 'pull' | null {
  const p = findEntry(e.name)?.movement_pattern
  return p === 'horizontal_push' || p === 'vertical_push' ? 'push' : p === 'horizontal_pull' || p === 'vertical_pull' ? 'pull' : p === 'knee_dominant' || p === 'hip_hinge' || p === 'single_leg' ? 'legs' : null
}
/**
 * THE TWO THAT GO WITH THE MAIN LIFT IN A SHORT SESSION: the day's own first compound for each third of the body the main lift leaves out, in
 * the day's order; a day named for one part has no other third, so its next compounds, then its small work, each another movement.
 */
function shortSessionPartners(main: Exercise, work: readonly Exercise[]): Exercise[] {
  const rest = work.filter(e => e !== main && findEntry(e.name)?.mechanics_tier !== 'cardio'), third = bodyThird(main)
  const compound = (e: Exercise) => /_compound$/.test(findEntry(e.name)?.mechanics_tier ?? '')
  const out = (['legs', 'push', 'pull'] as const).filter(t => t !== third).flatMap(t => rest.filter(e => bodyThird(e) === t).sort((a, b) => Number(compound(b)) - Number(compound(a))).slice(0, 1))
  const pattern = (e: Exercise) => findEntry(e.name)?.movement_pattern
  for (const e of [...rest.filter(compound), ...rest]) if (out.length < 2 && !out.includes(e) && !out.some(o => pattern(o) === pattern(e)) && pattern(e) !== pattern(main)) out.push(e)
  return out.sort((a, b) => work.indexOf(a) - work.indexOf(b))
}
/** Two sets each, back to back where they work different thirds and neither is a top-rank lift (as shortSessionPairs has it: the second rests
 *  while the first works), else each on its own rest. */
function asPair(partners: Exercise[]): Exercise[] {
  const two = partners.map(e => ({ ...e, sets: Math.min(2, e.sets), ...(e.per_set_load ? { per_set_load: resizePerSetLoads(e.per_set_load, Math.min(2, e.sets), findEntry(e.name)!) } : {}), superset_label: undefined, rest: e.rest === 'alternate' ? '60s' : e.rest }))
  const pairs = two.length === 2 && two.every(e => findEntry(e.name)?.mechanics_tier !== 'tier1_compound') && bodyThird(two[0]) !== bodyThird(two[1])
  return pairs ? [{ ...two[0], superset_label: 'A1' }, { ...two[1], superset_label: 'A2', rest: 'alternate' }] : two
}

export function shortenDayTo(
  week: MesocycleWeek,
  dayName: string,
  profile: UserProfile,
  minutes: number,
  /** False for "Shortest version" (his 13 Nov strategy): that one is defined as the floor itself. */
  pastFloor = true,
): DayShortening {
  const day = week.days.find(d => d.day === dayName)
  const nothing = (refusal: string): DayShortening =>
    ({ week, changed: false, droppedExercises: [], setsRemoved: 0, achievedMinutes: 0, fillerMinutesRemoved: 0, refusal })

  if (!Number.isFinite(minutes) || minutes <= 0) return nothing("I need a number of minutes to aim for.")
  // A CLASS DAY (a format, no exercises) shortens too (P3d, the lead's re-review item F): the same stations, easier
  // (lighterTypesDay), and fitted to the minutes asked for, never under one round of each station.
  const pa = day?.plannedActivity
  if (day && day.exercises.length === 0 && pa?.format) {
    if (pa.duration <= minutes) return { week, changed: false, droppedExercises: [], setsRemoved: 0, achievedMinutes: pa.duration, fillerMinutesRemoved: 0, refusal: `${dayName}'s session already fits in ${minutes} minutes.` }
    const lighter = lighterTypesDay(day)
    const lp = lighter.plannedActivity!
    const f = lp.format!
    // Ten minutes at the least (the "Shortest version" asks for its floor): shorter is a warm-up, not a class.
    const aim = Math.max(minutes, CLASS_SHORTEST_MINUTES)
    const fitted = lp.duration <= aim ? lp : (() => {
      const floor = Math.max(f.stations.length, (f.blocks ?? 1) * 4)
      const rounds = Math.max(floor, Math.round(f.rounds * (aim / f.minutes)))
      const nf = { ...f, minutes: aim, rounds }
      return { ...lp, duration: aim, rounds: formatRounds(nf), format: nf }
    })()
    const marked: WorkoutDay = { ...lighter, plannedActivity: fitted, shortened_to_minutes: minutes }
    return { week: { ...week, days: week.days.map(d => (d.day === dayName ? marked : d)) }, changed: true, droppedExercises: [], setsRemoved: 0, achievedMinutes: fitted.duration, fillerMinutesRemoved: 0, ...(pastFloor && fitted.duration > minutes ? { note: `This takes about ${fitted.duration} minutes: one round of every station.` } : {}) }
  }
  if (!day || day.exercises.length === 0) return nothing(`There's no session on ${dayName} to shorten.`)

  const budgetSeconds = Math.round(minutes * 60)
  const before = estimateDaySeconds(day)
  if (before <= budgetSeconds) {
    return { week, changed: false, droppedExercises: [], setsRemoved: 0, achievedMinutes: Math.round(before / 60), fillerMinutesRemoved: 0, refusal: `${dayName}'s session already fits in ${minutes} minutes.` }
  }

  // THE OPTIONAL FILLER GOES FIRST. Measured 23 Sep 2026: asking for 58
  // minutes on a day of 56 minutes' lifting and a 19-minute optional mobility
  // flow dropped three exercises and kept the mobility. The filler exists only
  // to use time the work left over; a day being cut for time has none left.
  // A SHORTER DAY DROPS HIS JUMP BLOCK AND TAKES HIS FORMAT SHORTER AND EASIER (P3b, the lead's review item 4).
  const yielded = yieldFillerTo(lighterTypesDay(day), budgetSeconds)
  const fillerMinutesRemoved = Math.round((optionalFillerSeconds(day) - optionalFillerSeconds(yielded)) / 60)
  if (estimateDaySeconds(yielded) <= budgetSeconds) {
    const marked: WorkoutDay = { ...yielded, shortened_to_minutes: minutes }
    return {
      week: { ...week, days: week.days.map(d => (d.day === dayName ? marked : d)) },
      changed: true,
      droppedExercises: [],
      setsRemoved: 0,
      achievedMinutes: Math.round(estimateDaySeconds(yielded) / 60),
      fillerMinutesRemoved,
    }
  }

  // THEN THE WALK, THEN THE WARM-UP'S LENGTH, BEFORE ANY LIFT (28 Dec 2026, the lead's CSCS rule, from the paired mark: a session cut to 25
  // minutes was one lift and a walk). An easy walk can be had any day; a second and third movement cannot. The ramp-up sets, one
  // stretch and an injury's own drill stay (shortenWarmupToFit).
  const walk = yielded.recommendedCardio, walkGoes = !!walk && walk.timing === 'post_session' && (walk.targetRpe ?? 3) <= 4 && !walk.format
  const walked: WorkoutDay = walkGoes ? { ...yielded, recommendedCardio: undefined, conditioning_note: undefined } : yielded
  const lead = shortenWarmupToFit(walked, budgetSeconds, getFlaggedJoints(profile.injuries ?? []))

  const policy = getGoalPolicy(profile.fitness_goal || 'hypertrophy')
  // restAdjustSeconds 0: this day's rest is already prescribed and stored, so
  // there is no block-level adjustment still to come. The estimate reads what
  // the day actually says. Sized from the YIELDED day, which by now carries no
  // filler at all — the work alone is over the budget.
  // (With every accessory at its floor the trim had gone on to the main lift: a four-set bench came out at three, 27 Dec 2026.)
  const mains = mainLiftNamesOf(yielded)
  const [sized] = sizeBlockToRestBudget([lead], 0, budgetSeconds, mains, policy, undefined, mains)

  // COPIED BEFORE THE MUTATING TRIM. sizeBlockToRestBudget returns a new day,
  // but the exercises it did not touch are the caller's own objects — the
  // trap settle-week.ts's header records paying for on 13 Sep.
  const shortened: WorkoutDay = { ...sized, exercises: sized.exercises.map(e => ({ ...e })) }
  // (Rests are not cut to make the time, his 18 Sep 2026 ruling "protect the rest, do less": fewer lifts are kept instead, below.)
  if (!pastFloor) trimWeekRestForBudget([shortened], budgetSeconds, undefined, policy.minLoadedMainLiftRestSeconds, profile.training_style || 'hybrid')

  // PAST THE FLOOR WHEN THE TIME ASKS FOR IT (his ruling 28 Nov 2026, "advise, then allow"). Measured that day: asked
  // for 10, 15 or 20 minutes, the floor (the main lifts kept whole, three exercises) gave 27-31 minutes, so "I've
  // only got 15 minutes" got a 30-minute session.
  // SO, STILL OVER BY MORE THAN TWO MINUTES (28 Dec 2026, the lead's CSCS rule; it was the main lift alone): the main lift with every set
  // (his 13 Sep and 28 Nov rulings), then the day's two missing movements of legs, push and pull as a pair at two sets; one of
  // them where two do not fit; the main lift alone where neither does. What there was no time for is a movement, never a set of
  // the lift the block progresses. The minutes it really takes are said in `note` before the tap.
  let note: string | undefined
  if (pastFloor && estimateDaySeconds(shortened) > budgetSeconds + 120) {
    const work = lead.exercises.filter(e => findEntry(e.name)?.mechanics_tier !== 'primer' && !e.jump_block)
    const main = work.find(e => mains.has(e.name))
    const flagged = getFlaggedJoints(profile.injuries ?? [])
    const prep = (e: Exercise) => { const x = findEntry(e.name); return x?.mechanics_tier === 'primer' && (isIndicatedFor(x, flagged) || isRehabOnly(x)) }
    const [first, second] = main ? shortSessionPartners(main, work) : []
    const cardio = walkGoes ? undefined : lead.recommendedCardio
    const lean = (partners: Exercise[], keepsCardio: boolean): WorkoutDay => {
      const exercises = [...lead.exercises.filter(prep), ...(main ? [main] : []), ...asPair(partners)].map(e => ({ ...e }))
      const gone = new Map(lead.exercises.filter(e => !exercises.some(k => k.name === e.name)).map(e => [e.name, 0]))
      return shortenWarmupToFit({ ...lead, recommendedCardio: keepsCardio ? cardio : undefined, ...(keepsCardio ? {} : { conditioning_note: undefined }),
        warmup: warmupAsDrawn(lead.warmup, gone) ?? lead.warmup, exercises }, budgetSeconds, flagged)
    }
    const both = [first, second].filter((e): e is Exercise => !!e), one = both.slice(0, 1), other = both.slice(1)
    // (Cardio after the lifting gives way to a second movement too; where fitness is the goal, one movement gives way to it first.)
    const tries: [Exercise[], boolean][] = profile.fitness_goal === 'conditioning'
      ? [[both, true], [one, true], [both, false], [one, false], [other, false], [[], true], [[], false]]
      : [[both, true], [both, false], [one, true], [one, false], [other, false], [[], true], [[], false]]
    const options = tries.map(([partners, keepsCardio]) => lean(partners, keepsCardio))
    const pick = options.find(o => estimateDaySeconds(o) <= budgetSeconds + SHORT_SESSION_OVER_SECONDS) ?? options[options.length - 1]
    if (main && estimateDaySeconds(pick) < estimateDaySeconds(shortened)) {
      const lifts = pick.exercises.filter(e => !prep(e))
      const named = lifts.map(e => `${e.name} (${e.sets} sets)`)
      note = `To fit ${minutes} minutes this keeps your warm-up and ${named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}` : named[0]} only; the rest of ${dayName} waits for next time, and it still counts as a session.`
      Object.assign(shortened, pick)
    }
  }

  // (A pair that lost one of its two is no pair: the label goes and the rest becomes its own.)
  shortened.exercises = clearOrphanedSupersetLabels(shortened.exercises)
  // (...and a build-up for a lift that went goes with it.)
  shortened.warmup = warmupAsDrawn(shortened.warmup, new Map(day.exercises.filter(e => !shortened.exercises.some(k => k.name === e.name)).map(e => [e.name, 0]))) ?? shortened.warmup
  const keptBefore = new Map(day.exercises.map(ex => [ex.name, ex.sets]))
  const droppedExercises = [...day.exercises.filter(ex => !shortened.exercises.some(e => e.name === ex.name)).map(ex => ex.name), ...(day.recommendedCardio && !day.recommendedCardio.is_filler && !shortened.recommendedCardio ? [day.recommendedCardio.activity.split(' — ')[0]] : [])]
  let setsRemoved = 0
  for (const ex of shortened.exercises) {
    const was = keptBefore.get(ex.name)
    if (was !== undefined && was > ex.sets) setsRemoved += was - ex.sets
  }

  const after = estimateDaySeconds(shortened), took = Math.round(after / 60)
  // STILL OVER THE TIME HE ASKED FOR, IT SAYS SO, BY A MINUTE OR BY TEN (28 Dec 2026); "the shortest there is" only where nothing but the main
  // lift is left to take off (it had been said of a day with a press and a row still on it).
  if (pastFloor && took > minutes) {
    const bare = !shortened.recommendedCardio && shortened.exercises.every(e => mains.has(e.name) || findEntry(e.name)?.mechanics_tier === 'primer')
    note = `${note ? `${note} It` : `This`} takes about ${took} minutes${bare ? ', the shortest that keeps every set of the main lift' : ''}.`
  }
  const changed = droppedExercises.length > 0 || setsRemoved > 0 || after < before
  if (!changed) return nothing(`I can't get ${dayName} under ${minutes} minutes without cutting into the main lift.`)

  // THE MARKER, AND WHY IT IS NOT block_size_note. sizeBlockToRestBudget writes
  // that note when it drops something, in the block's own words ("heavier lifts
  // need longer rest"), which is not what happened here. A day shortened on
  // purpose says so in its own terms, and session-shortfall reads the same
  // field to stay quiet rather than warning that a deliberately short session
  // is short.
  const marked: WorkoutDay = { ...shortened, shortened_to_minutes: minutes, block_size_note: day.block_size_note }

  return {
    week: { ...week, days: week.days.map(d => (d.day === dayName ? marked : d)) },
    changed: true,
    droppedExercises,
    setsRemoved,
    achievedMinutes: Math.round(after / 60),
    fillerMinutesRemoved,
    ...(note ? { note } : {}),
  }
}

/**
 * THE SHORTEST VERSION OF A SESSION, "A FLOOR THAT COUNTS" — his strategy of 13 Nov 2026, slice 2
 * (docs/plans/coach-rhythm.md §2d): a bad day becomes a smaller yes instead of a no. Asked for as 0 minutes, it is the
 * shorten path taken as far as it goes: the main lift kept whole, at least three real exercises, sets down to each
 * role's floor. CSCS basis (BACKLOG): the main lift's working sets plus two more exercises is a real stimulus, the
 * minimum dose that keeps progression moving on a short day. Marked with the minutes it really takes, never the 0 asked.
 * Today only, like any shortening, and a finished floor session is a session done like any other.
 */
export const SHORTEST_VERSION_MINUTES = 0

export function shortenOrFloor(week: MesocycleWeek, dayName: string, profile: UserProfile, minutes: number): DayShortening {
  if (minutes !== SHORTEST_VERSION_MINUTES) return shortenDayTo(week, dayName, profile, minutes)
  const r = shortenDayTo(week, dayName, profile, 1, false)
  if (!r.changed) return { ...r, refusal: r.refusal?.startsWith('There\'s no session') ? r.refusal : `${dayName}'s session is already as short as it goes while keeping your main lift.` }
  return { ...r, week: { ...r.week, days: r.week.days.map(d => (d.day === dayName ? { ...d, shortened_to_minutes: r.achievedMinutes } : d)) } }
}

// Below this underrun, a day is "close enough" and gets no filler — matches
// the quality scorer's tighter (10%/20%) overrun bands staying strict while
// underrun gets real headroom before anything is appended.
const FILLER_TRIGGER_SECONDS = 15 * 60

/**
 * When a session still runs meaningfully short after duration top-up — most
 * often because the top-up hit its recovery-scaled ceiling before reaching
 * the time budget, sometimes because the exercise pool was simply too thin
 * to fill more sets — the honest move is to fill the gap with something that
 * doesn't ADD lifting volume, not to keep stacking sets past what recovery
 * or exercise selection can support. Low/moderate recovery (or an explicit
 * 'avoid' conditioning preference) gets mobility only; everything else gets
 * a light goal-appropriate conditioning finisher. Never overwrites a
 * conditioning note the day already has from assignConditioningNotes.
 *
 * A DAY THAT ALREADY HAS ITS CARDIO STILL GETS THE REST OF ITS TIME. Until
 * 23 Sep 2026 this skipped any day carrying assignConditioningNotes' cardio,
 * because a day holds one recommendedCardio and that one was taken. MEASURED
 * across the 9,216-profile grid: 348 plans ran a day under the minimum they
 * asked for, and on 346 of them EVERY such day was one already carrying
 * assigned cardio — 3,838 of 3,841 short days. The cardio lands on training
 * days only once the rest days are used up, and the thinnest days (an
 * injury-narrowed or bodyweight pool on a long session) are exactly where the
 * leftover lands, so the day that got the goal's conditioning was reliably the
 * shortest of the week. Those days now get the same optional mobility
 * close-out as every other short day, in their own field (mobilityFiller) —
 * ALWAYS mobility, whatever the recovery tier, because the day has already
 * had its conditioning and a finisher on top would be a second dose.
 * CSCS basis: the house rule already says spare time goes to mobility rather
 * than more lifting volume; this only stops a data-model limit deciding which
 * days the rule reached.
 */
/**
 * A BEGINNER'S SESSION HOLDS AT MOST 18 WORKING SETS — his ruling 21 Nov 2026, "yes cap beginners at 18 sets", from
 * my CSCS recommendation, over his earlier rulings that fill the time asked for. The all-ages audit found beginner days
 * of 24-27 working sets in 45-60 minutes (8 exercises x 3). A first-timer adapts to far less (NSCA: 1-3 sets of 6-10
 * exercises), technique fades before the muscle does, and the spare minutes go to the optional mobility filler that
 * runs after this, never to more lifting.
 *
 * What gives, in the order every cut in this file uses: a set off the biggest accessory or isolation lift (never below
 * its floor), and only then a whole accessory, isolation and core first, from the end of the day. Never the main lift,
 * a conditioning block, a warm-up primer, a superset partner, a lift the week's pattern floor relies on, or the third
 * training exercise. Conditioning rounds are not counted: they are not strength sets.
 */
export const BEGINNER_MAX_WORKING_SETS = 18

/**
 * A BAD BACK'S SESSION HOLDS AT MOST 22 WORKING SETS (his "yes fix all four", 21 Nov 2026; CSCS, mine). A
 * 50-year-old with his lower back on the injuries list had a 26-set Monday: every standing or braced set asks the trunk
 * to hold position, and with back pain that fatigue is what a coach manages, so the high tail is trimmed, isolation
 * first, by the same rules as the beginner cap. 22 sits above the intermediate median (17) and cuts only the tail.
 * A beginner keeps 18.
 */
export const LOWER_BACK_MAX_WORKING_SETS = 22

/** A multi-joint lift of the session's main work: not isolation, a finisher, trunk work, a carry or cardio. */
export function isPlacedWithCompounds(e: ExerciseEntry): boolean {
  return (e.mechanics_tier === 'tier1_compound' || e.mechanics_tier === 'tier2_compound')
    && e.movement_pattern !== 'core' && e.movement_pattern !== 'carry'
}

/**
 * WHERE A COMPOUND ADDED LATE GOES: the first isolation, finisher, trunk or carry move AFTER the day's own compounds,
 * or -1 when there is none. The prep at the front of a day is not that slot (26 Nov 2026, CSCS, mine): an injury's
 * rehab drill sits straight after the warm-up, so "the first move that is not a compound" was the drill, and a press
 * added to balance the week landed ahead of the Bird Dog AND the bench press it was meant to follow (measured: 101 of
 * 9,216 plans, every one with a back or hip on the injuries list). Counted from the day's first compound instead, so
 * the added lift follows the main lift; a day with no other compound keeps the old answer.
 */
export function slotAfterCompounds(list: ReadonlyArray<{ name: string }>, addedAt: number): number {
  const compound = (i: number) => { const en = i === addedAt ? undefined : findEntry(list[i].name); return !!en && isPlacedWithCompounds(en) }
  const firstCompound = list.findIndex((_, i) => compound(i))
  return list.findIndex((e, i) => {
    if (i === addedAt || i < firstCompound) return false
    const en = findEntry(e.name)
    return !!en && en.mechanics_tier !== 'primer' && !isPlacedWithCompounds(en)
  })
}

/**
 * A COMPOUND PUT INTO A DAY GOES IN WITH THE COMPOUNDS — one rule for every path that adds a lift or replaces one in
 * place (23 Nov 2026 for additions; widened 30 Nov 2026, his push day: Neutral-Grip Dumbbell Press sat after Lateral
 * Raises and Straight-Bar Tricep Pushdown, because a swap, a ban, a rebuild and generation's own balance swap all keep
 * the outgoing slot's position, and the outgoing slot was the day's last isolation move). CSCS, mine: a multi-joint
 * press done on shoulders and triceps that isolation has already tired is a weaker, riskier set, so it sits after the
 * day's last compound and before its first isolation, finisher, trunk or carry move.
 *
 * Returns a NEW list with the lift at `at` moved, or the same list when nothing moves. It moves nothing when:
 * the lift is not a compound; it replaced a compound (`outgoingName`), so it keeps the place he or the plan gave that
 * lift; it is half of a superset; or it already sits with the compounds. Never between a superset's two halves.
 */
export function withCompoundPlaced<T extends { name: string; superset_label?: string | null; tier?: string }>(list: T[], at: number, outgoingName?: string): T[] {
  const incoming = list[at] ? findEntry(list[at].name) : undefined
  if (!incoming || !isPlacedWithCompounds(incoming) || list[at].superset_label) return list
  const outgoing = outgoingName ? findEntry(outgoingName) : undefined
  if (outgoing && isPlacedWithCompounds(outgoing)) return list
  // NEVER AHEAD OF THE MAIN LIFT OR THE PREP AT THE FRONT (the lead's review N3, 30 Nov 2026): on a day with no other
  // compound, "the first later work" was a rehab drill straight after the warm-up. The earliest place is after the
  // day's main lift, and after the run of warm-up and rehab drills that opens the day.
  let earliest = 0
  while (earliest < list.length && earliest !== at && (() => { const en = findEntry(list[earliest].name); return !!en && (en.mechanics_tier === 'primer' || isRehabOnly(en)) })()) earliest++
  const main = list.findIndex((e, i) => i !== at && e.tier === 'tier_1_primary')
  if (main !== -1) earliest = Math.max(earliest, main + 1)
  let firstLater = slotAfterCompounds(list, at)
  if (firstLater !== -1 && firstLater < earliest) {
    firstLater = list.findIndex((e, i) => { if (i < earliest || i === at) return false; const en = findEntry(e.name); return !!en && en.mechanics_tier !== 'primer' && !isPlacedWithCompounds(en) })
  }
  if (firstLater === -1 || firstLater >= at) return list
  let to = firstLater
  while (to > 0 && list[to - 1].superset_label && list[to - 1].superset_label === list[to].superset_label) to--
  const next = [...list]
  const [moved] = next.splice(at, 1)
  next.splice(to, 0, moved)
  return next
}

/**
 * ...AND WHEN SMALL WORK TOOK A COMPOUND'S PLACE, the compounds left waiting behind it go in front (26 Dec 2026, the review): easing a
 * shoulder put a pushdown where a press had stood, and the press that was fine came after it. Only then: the plan's own order, a
 * shoulder day's one leg lift last, is not touched.
 */
export function withLaterCompoundsPlaced<T extends { name: string; superset_label?: string | null; tier?: string }>(list: T[], arrived: string, outgoingName: string): T[] {
  const inName = findEntry(arrived), outName = findEntry(outgoingName), at = list.findIndex(e => e.name === arrived)
  if (at === -1 || !inName || !outName || inName.mechanics_tier === 'primer' || isRehabOnly(inName) || isPlacedWithCompounds(inName) || !isPlacedWithCompounds(outName)) return list
  const upper = (e: ExerciseEntry) => !isLegPattern(e.movement_pattern)
  return list.slice(at + 1).filter(e => { const x = findEntry(e.name); return !!x && upper(x) === upper(outName) })
    .reduce((l, e) => withCompoundPlaced(l, l.indexOf(e)), list)
}

/**
 * THE SESSION SET CAP FOLLOWS RECOVERY (CSCS, mine, 26 Nov 2026). Low recovery is built at three quarters of the volume
 * (RECOVERY_SET_MULTIPLIER), but the two caps above were absolute, so on a long session they erased it: measured on 72
 * plans a level, a low-recovery beginner asking for 90+ minutes trained 16.2 working sets a day against a high-recovery
 * beginner's 17.4 (93%, where 30-45 minutes gave 78%). Poor sleep, high stress or a physical job is exactly when the
 * long session's tail costs most, so the cap takes the same three quarters: a beginner's 18 becomes 14 and a bad back's
 * 22 becomes 17. Moderate and high keep the cap as ruled. His "at most 18" (21 Nov) still holds: this only lowers.
 */
export function sessionSetCap(profile: Pick<UserProfile, 'injuries' | 'recovery_capacity' | 'concurrent_activities'>, experience: string | undefined): number | null {
  const base = experience === 'beginner' ? BEGINNER_MAX_WORKING_SETS
    : (profile.injuries ?? []).includes('lower_back') ? LOWER_BACK_MAX_WORKING_SETS : null
  if (base == null) return null
  return effectiveRecoveryCapacity(profile as UserProfile) === 'low'
    ? Math.round(base * RECOVERY_SET_MULTIPLIER.low / RECOVERY_SET_MULTIPLIER.high) : base
}

export function beginnerWorkingSets(day: WorkoutDay): number {
  return day.exercises.reduce((n, ex) => {
    const entry = findEntry(ex.name)
    if (!entry || entry.mechanics_tier === 'primer') return n
    return getVolumeRole(entry) === 'conditioning' ? n : n + (ex.sets ?? 0)
  }, 0)
}

export function capBeginnerSets(day: WorkoutDay, protectedNames: ReadonlySet<string> = new Set(), maxSets: number = BEGINNER_MAX_WORKING_SETS, setsOnly = false,
  /** The week's push and pull sets on the OTHER days: a pull the week's balance needs goes last, a press first (C18). */
  balanceElsewhere: { push: number; pull: number; chest?: number; legs?: { squat: number; hinge: number };
    /** ...and which planes of pushing and pulling those days hold, so the week's last overhead press or pulldown is not the one to go. */ planes?: ReadonlySet<string> } | null = null): WorkoutDay {
  let exercises = day.exercises
  const PUSH = ['horizontal_push', 'vertical_push'], PULL = ['horizontal_pull', 'vertical_pull']
  const onDay = (ps: string[]) => exercises.reduce((n, ex) => { const x = findEntry(ex.name); return n + (x && x.mechanics_tier !== 'primer' && ps.includes(x.movement_pattern) && !(ps === PUSH && x.name === LAST_PUSH) ? ex.sets : 0) }, 0)
  // (The chest squeeze is no reason to keep a row over a hinge set, so it is not weighed as pushing here.)
  // 0 = goes first, 2 = goes last (3 after even those): a press while the week pushes more than it pulls; a pull whose loss would leave the
  // week pushing more than it pulls (the band is pull at least equal to push, up to 1.5x).
  const balanceRank = (e: ExerciseEntry, sets: number) => {
    if (!balanceElsewhere) return 1
    // A PUSH PUT INTO A WEEK THAT HAD NONE (sore wrists, 26 Dec 2026) never costs the last four sets of squatting or of hinging:
    // a 138 kg beginner's whole lower body had gone from 4 and 4 sets to 2 and 2 while his pulling went up.
    const group = LEG_PATTERNS.has(e.movement_pattern) ? 'squat' as const : e.movement_pattern === 'hip_hinge' ? 'hinge' as const : null
    if (group && balanceElsewhere.legs && balanceElsewhere.legs[group] + onDay(group === 'squat' ? [...LEG_PATTERNS] : ['hip_hinge']) - sets < 4) return 3
    const push = balanceElsewhere.push + onDay(PUSH), pull = balanceElsewhere.pull + onDay(PULL)
    if (PUSH.includes(e.movement_pattern) && push > pull) return 0
    if (PULL.includes(e.movement_pattern) && push > pull - sets) return 2
    // ...AND THE OTHER WAY ROUND (26 Nov 2026, CSCS, mine): the rule above only knew a week that presses too much. A bad
    // back's week is the opposite (pressing is what its injury limits), and the cap took a press from a week already
    // pulling 16 sets to 7. Past the same 1.5x band, a pull goes first and a press the week needs goes last.
    if (PULL.includes(e.movement_pattern) && pull > push * 1.5) return 0
    if (PUSH.includes(e.movement_pattern) && pull > (push - sets) * 1.5) return 2
    // ...and the week's four chest sets (the persona audit's C17: a beginner's only press, a floor press for a sore
    // shoulder, raised to four and capped back to three).
    const CHEST = ['horizontal_push', 'isolation_chest']
    if (balanceElsewhere.chest != null && CHEST.includes(e.movement_pattern) && balanceElsewhere.chest + onDay(CHEST) - sets < 4) return 2
    return 1
  }
  let guard = 0
  while (beginnerWorkingSets({ ...day, exercises }) > maxSets && guard++ < 60) {
    const rows = exercises.map((ex, i) => {
      const entry = findEntry(ex.name)
      const role = entry ? slotRole(ex, entry) : null
      return { i, ex, entry, role }
    }).filter(r => r.entry && r.entry.mechanics_tier !== 'primer' && r.role !== 'main' && r.role !== 'conditioning')
    // Isolation before accessory, then the most sets first: the same order enforceDayDurationBudget trims in.
    const trimmable = rows.filter(r => (r.ex.sets ?? 0) > getRoleSetFloor(r.role!))
      .sort((a, b) => balanceRank(a.entry!, 1) - balanceRank(b.entry!, 1)
        || (a.role === 'isolation' ? 0 : 1) - (b.role === 'isolation' ? 0 : 1) || (b.ex.sets ?? 0) - (a.ex.sets ?? 0) || b.i - a.i)
    if (trimmable.length > 0) {
      const t = trimmable[0].i
      exercises = exercises.map((ex, i) => (i === t ? { ...ex, sets: ex.sets - 1 } : ex))
      continue
    }
    // A deload trims sets only: it never drops an exercise (the same exercises all block).
    if (setsOnly || trainingSlotCount(exercises.map(ex => findEntry(ex.name))) <= 3) break
    const isCore = (e: ExerciseEntry) => e.movement_pattern === 'core'
    // Never the day's last squat, hinge, press or pull (23 Nov 2026, the persona audit's C1): once pulls the week needed
    // went last, the cap took a two-day week's only kettlebell deadlift instead.
    const GROUP: Record<string, string> = { knee_dominant: 'squat', single_leg: 'squat', hip_hinge: 'hinge', horizontal_push: 'push', vertical_push: 'push', horizontal_pull: 'pull', vertical_pull: 'pull' }
    const lastOfGroup = (r: { i: number; entry?: ExerciseEntry }) => { const g = GROUP[r.entry!.movement_pattern]
      return !!g && !exercises.some((ex, j) => j !== r.i && findEntry(ex.name)?.mechanics_tier !== 'primer' && GROUP[findEntry(ex.name)?.movement_pattern ?? ''] === g) }
    const onlyOfPlane = (r: { i: number; entry?: ExerciseEntry }) => { const p = r.entry!.movement_pattern
      return [...PUSH, ...PULL].includes(p) && !exercises.some((ex, j) => { const x = findEntry(ex.name); return j !== r.i && x?.movement_pattern === p && x.mechanics_tier !== 'primer' }) }
    // THE WEEK'S LAST OF A PLANE GOES LAST OF ALL (27 Dec 2026, the lead's CSCS ruling), whatever push and pull weigh: a beginner with
    // bands lost her only overhead press from all sixteen weeks beside push-ups on three days.
    const lastOfWeek = (r: { i: number; entry?: ExerciseEntry }) => !!balanceElsewhere?.planes && isCompoundLift(r.entry!) && !balanceElsewhere.planes.has(r.entry!.movement_pattern) && onlyOfPlane(r)
    const guarded = (r: { i: number; entry?: ExerciseEntry }) => (lastOfWeek(r) ? 2 : lastOfGroup(r) ? 1 : 0)
    const droppable = rows
      .filter(r => !r.ex.superset_label && !protectedNames.has(r.ex.name) && r.entry!.mechanics_tier !== 'tier1_compound')
      .sort((a, b) => guarded(a) - guarded(b) || balanceRank(a.entry!, a.ex.sets ?? 0) - balanceRank(b.entry!, b.ex.sets ?? 0)
        // A second bench before the day's only overhead press, a second row before its only pulldown (26 Dec 2026).
        || (onlyOfPlane(a) ? 1 : 0) - (onlyOfPlane(b) ? 1 : 0)
        || (a.role === 'isolation' || isCore(a.entry!) ? 0 : 1) - (b.role === 'isolation' || isCore(b.entry!) ? 0 : 1) || b.i - a.i)
    if (droppable.length === 0) break
    const drop = droppable[0].i
    exercises = exercises.filter((_, i) => i !== drop)
  }
  return exercises === day.exercises ? day : { ...day, exercises }
}

/** The same optional close-out for days a pregnancy hold left under the time asked for, in place (late-pregnancy-hold.ts capWeekSets). */
export function fillShortDays(days: WorkoutDay[], profile: UserProfile): void {
  const length = profile.session_duration_preference || '45-60'
  applyDurationFiller(days, profile, getGoalPolicy(profile.fitness_goal || 'hypertrophy'), getDurationBudgetSeconds(length), getSessionMinimumSeconds(length))
}

function applyDurationFiller(
  days: WorkoutDay[],
  profile: UserProfile,
  policy: GoalPolicy,
  totalBudgetSeconds: number,
  /**
   * The LOW end of the trainee's stated range, not the midpoint budget. A
   * session under the midpoint can be perfectly fine; a session under the
   * MINIMUM is shorter than the time they actually set aside.
   */
  sessionMinimumSeconds: number,
): void {
  const recovery = effectiveRecoveryCapacity(profile)
  const mobilityOnly = recovery === 'low' || recovery === 'moderate' || profile.conditioning_preference === 'avoid'

  for (const day of days) {
    if (day.exercises.length === 0 || day.mobilityFiller) continue
    const assignedCardio = day.recommendedCardio && !day.recommendedCardio.is_filler ? day.recommendedCardio : null
    // A note with no assigned block behind it is either this function's own
    // earlier filler or a note that is the whole prescription — leave both.
    if (day.conditioning_note && !assignedCardio) continue
    const actualSeconds = estimateDaySeconds(day)
    const underBySeconds = totalBudgetSeconds - actualSeconds
    // Two triggers, because one flat number cannot serve every tier. The
    // 15-minute gap catches a session well short of the midpoint budget. The
    // minimum catches one that is merely a few minutes short of the midpoint
    // but still under the time the trainee told us they had — and that second
    // case is the one a flat threshold kept missing, because 15 minutes only
    // happens to line up with a tier minimum for "60-90" (75 - 15 = 60
    // exactly). Every other tier had a hole beneath its own minimum: "45-60"
    // filled nothing between 37 and 45 minutes. MEASURED on loading weeks
    // before this: 13% of "45-60" sessions came in under 45 minutes, against
    // 1% for "60-90".
    if (underBySeconds <= FILLER_TRIGGER_SECONDS && actualSeconds >= sessionMinimumSeconds) continue

    // Capped higher than the old 20min (then 30min, then 60min) ceiling now
    // that the honest duration model (session-duration.ts) charges real
    // per-exercise setup overhead and rep-scaled work time — a thin
    // equipment/experience pool (e.g. minimalist + beginner) genuinely
    // cannot fill a 90+ min session with quality distinct lifting, and the
    // honest move is a longer mobility/conditioning close-out, not
    // pretending the gap doesn't exist. A flat 30min was sized for a ~37min
    // (30-45min) budget but was chronically insufficient for a 100min (90+)
    // budget with a thin pool — measured directly against the 9216-combo
    // harness at each step. 90min is bounded by the longest budget tier
    // itself (90+ => 100min) — someone who told onboarding they have that
    // much time available isn't hearing an implausible number if the honest
    // answer is "the rest of it goes to mobility, not more lifting."
    const fillerMinutes = Math.min(90, Math.round(underBySeconds / 60))

    if (assignedCardio) {
      day.mobilityFiller = {
        activity: 'Mobility & Movement Prep Flow',
        duration: fillerMinutes,
        targetRpe: 2,
        timing: 'post_session',
        reason: "Optional — today's session ran under your time budget; the extra time goes to mobility, not more training volume.",
        is_filler: true,
      }
      continue
    }

    if (mobilityOnly) {
      day.conditioning_note = `Optional mobility flow (~${fillerMinutes} min) — today's session ran under your time budget; the extra time goes to mobility, not more lifting volume.`
      day.recommendedCardio = {
        activity: 'Mobility & Movement Prep Flow',
        duration: fillerMinutes,
        targetRpe: 2,
        timing: 'post_session',
        reason: 'Session finished under the time budget; recovery capacity means the extra time goes to mobility, not additional training volume.',
        is_filler: true,
      }
      continue
    }

    const cardioForGoal = getConditioningProfile(profile.fitness_goal, healthCautionApplies(profile), easyCardioOnly(profile))
    day.conditioning_note = `Optional finisher: ${cardioForGoal.heavyDayBrief.activity} (~${fillerMinutes} min) — today's session ran under your time budget.`
    day.recommendedCardio = {
      ...cardioForGoal.heavyDayBrief,
      duration: fillerMinutes,
      timing: 'post_session',
      reason: 'Session finished under the time budget; a light finisher fills the remaining time without adding lifting volume.',
      is_filler: true,
    }
  }
}

/**
 * Ramp-visibility fix: a variation rotation (block-boundary main-lift swap,
 * or a weekly accessory sub-rotation) changes Exercise.name but every one of
 * those call sites spreads `...ex` — carrying the OLD ramp_up forward
 * unchanged, still labeled with the exercise it no longer belongs to.
 * formatRampSets in ExercisePlan.tsx name-guards against rendering that
 * mismatch (so it fails safe, never wrong), but a silent hide reintroduces
 * this exact bug for any rotated week: working weight shown, ramp gone.
 * Re-derives instead — same experience-scaled percentage scheme (it isn't
 * exercise-specific), just re-labeled for the new movement, so a rotated
 * main lift still shows its build-up. Drops the ramp entirely (returns
 * undefined) if the new exercise no longer qualifies under the same rule
 * needsRampUp (warmup.ts) applies — e.g. rotating from a barbell press into
 * a bodyweight variant.
 */
function carryRampUp(
  previousRamp: Exercise['ramp_up'],
  previousName: string,
  newName: string,
  newEntry: ExerciseEntry | undefined,
): Exercise['ramp_up'] {
  if (!previousRamp || previousRamp.exercise !== previousName) return undefined
  if (newName === previousName) return previousRamp
  if (!newEntry || newEntry.mechanics_tier !== 'tier1_compound' || !isExternallyLoaded(newEntry)) return undefined
  return { ...previousRamp, exercise: newName }
}

/** The bottom of a "12-17" rep label, or null when it isn't one. */
function repLowOf(reps: string | undefined): number | null {
  const m = String(reps ?? '').match(/^(\d+)/)
  return m ? Number(m[1]) : null
}

/**
 * THE MOST REPS A LIFTER HELD AT THE ESTIMATE MAY BE ASKED FOR AT THIS WEIGHT (27 Dec 2026; CSCS): from this week's range down to
 * last week's own (`lastLow`), the first the estimate allows the weight at. Null where this week's own reps already fit; reps
 * null where not even last week's do, and the weight then comes down to `topKg`. Generation, a swap and a ban all ask here.
 */
export function insideEstimate(entry: ExerciseEntry, profile: UserProfile, reps: string, lastLow: number, kg: number, price: Parameters<typeof prescribeLoad>[2]): { reps: string | null; topKg: number } | null {
  const allows = (r: string) => prescribeLoad(entry, profile, { ...price, repRangeLabel: r }).starting_weight_kg ?? Infinity
  const topKg = allows(reps), low = repLowOf(reps)
  if (kg <= topKg || low == null) return null
  return { topKg, reps: Array.from({ length: Math.max(0, low - lastLow) }, (_, i) => shiftReps(reps, -(i + 1), lastLow)).find(r => allows(r) >= kg) ?? null }
}

/**
 * THE REP RANGE THIS EXERCISE WOULD BE GIVEN, IN THIS WEEK, IF GENERATION HAD
 * PUT IT THERE — for a lift coming INTO a slot by swap, ban, injury or kit
 * adaptation, or session rebuild.
 *
 * WHY IT EXISTS (test log M32, 9 Oct 2026). A replacement used to inherit the
 * outgoing slot's `reps` whenever both were rep-counted. That string is not
 * "the block's range for this slot" — it is the block's range AFTER the
 * outgoing lift's own levers have worked on it:
 *   - a weightless lift walks its reps up a rep a week (it has nothing else),
 *   - a lift whose weight is frozen buys reps on top (`rep_bump`),
 *   - and the base bracket itself belongs to the outgoing lift's TIER.
 * So a band kickback that had walked to 16-19 handed 16-19 to a loaded
 * dumbbell extension, and a walking lunge that had bought two reps handed
 * 11-13 to a bodyweight step-up beside 10-12 neighbours.
 *
 * THE RULE IS GENERATION'S OWN, not a new one. When the generator rotates a
 * different exercise into a slot mid-block (its weekly accessory rotation) it
 * re-derives the base from the NEW exercise and applies this week's shifts.
 * This is that arithmetic, lifted out so a replacement can ask for it:
 *     the incoming exercise's bracket for its tier, style, goal and experience
 *   + this block's phase shift (and the deload's)
 *   + the week-in-block rep ramp, ONLY where reps are this lift's lever —
 *     no weight to add, a goal whose accessories progress by reps, or a
 *     weight so light that one real notch is too big a jump.
 * `test:replacement-prescription` holds the two against each other: for every
 * slot generation itself wrote, this returns what generation printed.
 *
 * WHAT IT DELIBERATELY LEAVES OUT: the frozen-weight rep bump. That is earned
 * by one named lift across the weeks of a block (a streak keyed on its name),
 * and a lift that arrived today has no streak — generation gives a newly
 * rotated-in lift none either.
 *
 * ONE KNOWN APPROXIMATION, on a deload week only. Generation cuts a weightless
 * lift's reps by two when cutting its SETS bought nothing (they were already
 * at the two-set floor in the loading weeks). That needs the loading week's
 * set count, which a single week does not carry, so a weightless lift coming
 * in on a deload gets the phase's own range — at most two reps more than
 * generation would have written, on a week that is still lighter than the one
 * before it (no ramp, and the slot's sets are the deload's).
 *
 * Returns null — and the caller must say what it does then — for anything not
 * counted in reps (holds, carries and intervals have their own fixed units)
 * and for a week whose phase cannot be read.
 */
export function repRangeForIncomingExercise(
  entry: ExerciseEntry,
  profile: UserProfile,
  /** The block, where the caller knows it: a push-up on his ladder climbs its own reps by block (first-block.ts). */
  week: Pick<MesocycleWeek, 'phase_label' | 'week_in_block' | 'is_deload'> & { block_number?: number },
  /** The slot's effort target, used only to price the "is one notch too big a jump" question. */
  intensity?: string,
): string | null {
  if ((entry.prescription_type ?? 'reps') !== 'reps') return null
  const label = week.phase_label?.trim()
  const phaseConfig = Object.values(PHASE_CONFIGS).find(c => c.label === label)
  if (!phaseConfig) return null

  const expConfig = getExperienceConfig(profile.training_experience || 'novice')
  const styleConfig = STYLE_CONFIGS[profile.training_style || 'hybrid']
  const policy = getGoalPolicy((profile.fitness_goal || 'hypertrophy') as FitnessGoal)
  const base = assignSetsRepsFromConfig(entry, styleConfig, expConfig, policy, profile.session_duration_preference).reps

  const isPrimer = entry.mechanics_tier === 'primer'
  // Movement prep is not periodised (movementPrepReps): the same reps in every block and week.
  if (isPrimer) return base
  const isMainCompound = entry.mechanics_tier === 'tier1_compound'
  const isDeload = !!week.is_deload
  const w = Math.min(Math.max(1, week.week_in_block ?? 1), 4)
  const onLadder = week.block_number != null ? ladderReps(profile, entry.name, week.block_number - 1, w, isDeload) : null
  if (onLadder) return onLadder
  const category = categorize(entry)
  // Generation's own definition, both halves (see `isBodyweight` in
  // generateMesocycle): no external load, OR tagged loaded with no anchor to
  // price it from. A primer is neither a weightless working lift nor a loaded
  // one for this purpose.
  const isBodyweight = !isPrimer && (!isExternallyLoaded(entry) || category == null)
  const repFloor = Math.max(repFloorFor(expConfig.min_reps, phaseConfig, isMainCompound, healthRepFloor(profile)),
    entry.movement_pattern === 'core' ? CORE_REP_FLOOR : 0)

  // A lift that has just arrived has no block baseline, so the two questions
  // generation asks of one are asked of its own starting estimate instead.
  const startingKg = (reps: string): number | null => (isBodyweight || isPrimer || category == null)
    ? null
    : prescribeLoad(entry, profile, { targetRpeLabel: intensity, repRangeLabel: reps }).starting_weight_kg

  // Generation's rep ceiling for a loaded lift (loadedRepCeilingCut), from the phase's range alone.
  const ceilingCut = (): number => (resistanceCanRise(entry) ? loadedRepCeilingCut(shiftReps(base, phaseConfig.rep_shift, repFloor)) : 0)
  if (isDeload) {
    // A deload's default move is a lighter weight and reps eased UP by two.
    // Where there is no weight to take off — a weightless lift, a warm-up
    // move, or a loaded one already so light that 70% of it rounds back up to
    // the lightest thing that exists — easing reps up would make the recovery
    // week harder, so they stay at the phase's range (generation's
    // `deloadLoadLeverDead`). See the approximation note above for the further
    // two-rep cut this cannot see.
    const loadingReps = shiftReps(base, phaseConfig.rep_shift - ceilingCut(), repFloor)
    const kg = isExternallyLoaded(entry) ? startingKg(loadingReps) : null
    const atFloor = kg != null && kg * DELOAD_LOAD_FRACTION < getEquipmentFloorKg(entry)
    const leverDead = !isExternallyLoaded(entry) || atFloor
    return leverDead ? loadingReps : shiftReps(base, phaseConfig.rep_shift - ceilingCut() + 2, repFloor)
  }
  const uncutPhaseReps = shiftReps(base, phaseConfig.rep_shift, repFloor)

  // IS ONE NOTCH OF THIS IMPLEMENT TOO BIG A JUMP? (generation's
  // `loadStepUnaffordable`: the smallest real step over smallLoadStepShare of the weight.)
  let loadStepUnaffordable = false
  const start = startingKg(uncutPhaseReps)
  if (start != null && start > 0 && category != null) {
    loadStepUnaffordable = smallestStepKg(entry) / start > smallLoadStepShare(entry)
  }
  const isLoadedCompound = entry.mechanics_tier === 'tier1_compound' || entry.mechanics_tier === 'tier2_compound'
  const rampReps = isBodyweight || loadStepUnaffordable
    || ((policy.progressionEmphasis === 'reps' || policy.progressionEmphasis === 'maintain') && !isMainCompound && !isLoadedCompound)
  // Generation's rep ceiling for a loaded lift (loadedRepCeilingCut).
  const phaseReps = shiftReps(base, phaseConfig.rep_shift - ceilingCut(), repFloor)
  return shiftReps(phaseReps, rampReps ? w - 1 : 0, repFloor)
}

/** Carries progress by DISTANCE, not weight — see the load-floor comment. */
function isCarryByName(name: string): boolean {
  const entry = getExerciseEntry(name)
  return entry?.prescription_type === 'distance_load'
}

/**
 * The plan's blocks, in order: experience and goal restrictions, the bodyweight and pregnancy lists, then the dedupe.
 * ONE function (21 Nov 2026) because the day names read it too: a full-body day is called "Power" only when the plan
 * actually holds a power block (fullBodyTrackName).
 */
export function phaseSequenceFor(profile: UserProfile): TrainingPhase[] {
  const goal = (profile.fitness_goal || 'hypertrophy') as FitnessGoal
  const experience = profile.training_experience || 'novice'
  const policy = getGoalPolicy(goal)
  let sequence = restrictPhaseSequence(getPhaseSequence(goal, experience), policy.allowedPhases)
  // A bodyweight-only trainee has no mechanism to express "heavier" the way
  // a strength/power block assumes — an LLM coach review caught an advanced
  // bodyweight profile being handed "Maximal Strength — lower reps, high
  // intensity" with literally no way to add load. Remapped the same way
  // experience/goal restrictions above already work: fall back toward
  // hypertrophy/metabolic work, where reps and leverage are still real
  // progression levers.
  // BODYWEIGHT_ALLOWED_PHASES is already the authoritative "what's a
  // legitimate phase for equipment-free training" list, independent of
  // goal — using it directly (rather than intersecting with the goal
  // policy's own allowed set again) is what lets dedup reach for
  // 'metabolic' as a bodyweight hypertrophy/functional trainee's block 3/4
  // differentiator even though those goals don't normally feature
  // conditioning work. Without this, the intersection left only
  // {anatomical_adaptation, hypertrophy} for that combination — nowhere
  // for dedup to go except accept three straight "Hypertrophy" blocks
  // (better than reintroducing AA, but still the exact monotony problem
  // this function exists to solve). Bodyweight metabolic/conditioning
  // circuits are a legitimate, common variation regardless of the
  // trainee's primary goal.
  // ANY HEALTH TICK, OR A HEALTH LIST NOT READ (25 Dec 2026, health-training.ts; pregnancy and a list not read already did):
  // the same list, no maximal-strength or power block.
  const noHeavyBlocks = healthCautionApplies(profile)
  const effectiveAllowedPhases = equipmentTierFor(profile) === 'bodyweight' || noHeavyBlocks
    ? BODYWEIGHT_ALLOWED_PHASES
    : policy.allowedPhases
  if (equipmentTierFor(profile) === 'bodyweight' || noHeavyBlocks) {
    sequence = restrictPhaseSequence(sequence, BODYWEIGHT_ALLOWED_PHASES)
  }
  // Any of the restrictions above (experience, goal, equipment) can each
  // independently be safe on their own and still stack into two identical
  // adjacent blocks — a novice's power->strength remap landing right after
  // an already-'strength' block 3 produced exactly that ("Blocks 3 and 4 are
  // both 'Maximal Strength'... an identical, duplicated block"). Final pass,
  // after every restriction has applied. Passing the effective allowed set
  // (Fix 4) lets the dedup reach for a genuinely different, still-valid
  // phase instead of just alternating hypertrophy/anatomical_adaptation —
  // see dedupeAdjacentPhases's doc comment for why the old unconditional
  // alternation could reintroduce AA mid-macrocycle.
  sequence = dedupeAdjacentPhases(sequence, effectiveAllowedPhases)
  return sequence
}

/**
 * WHAT A BLOCK OF TRAINING EARNS, AS A SHARE OF A LIFT'S MAX (17 Dec 2026, CSCS, mine; docs/plans/weekly-progression.md).
 * Added on top of the block's own best week when the next block is priced, so the new block starts above the last one.
 * Conservative on purpose: the weekly step inside a block is the main lever, and his log re-forecasts the weeks ahead.
 * Basis: novice lifters add strength in weeks, intermediates over a month or two, advanced over months (NSCA, Essentials
 * of S&C, progression by training age); a four-week block is 5% / 3.5% / 2% / 1%. A level not known: none.
 */
const BLOCK_GAIN_BY_LEVEL: Partial<Record<TrainingExperience, number>> = {
  beginner: 0.05,
  novice: 0.035,
  intermediate: 0.02,
  advanced: 0.01,
}

/**
 * THE MAX A NEW BLOCK IS PRICED FROM (blockCarryKg's arithmetic, pure so the gates ask it): the lift's basis max plus the
 * level's block gain, once for a lift simply away from the plan, once per block since where a close main-lift variation
 * was trained in between (step 5), and none where the estimate stays a ceiling or the level is not known.
 */
export function carriedBlockMaxKg(c: { basisKg: number; lastBlock: number; block: number; partnerTrained: boolean; level: string | null; ceilingHolds: boolean }): number {
  const since = Math.max(1, c.block - c.lastBlock)
  const blocksOfGain = c.ceilingHolds ? 0 : c.partnerTrained ? since : 1
  const gain = BLOCK_GAIN_BY_LEVEL[(c.level ?? '') as TrainingExperience] ?? 0
  return c.basisKg * Math.pow(1 + gain, blocksOfGain)
}

/**
 * A LIFT PRICED FROM A WEIGHT HE GAVE US STAYS INSIDE IT (28 Dec 2026, the lead's CSCS rule, from the paired mark: 170 kg for ten,
 * given at setup, came back as 170 kg for 9-11 over five sets "at RPE 6-7", and 215 kg for 3-5 by week 11). A stated set is the best
 * evidence there is of his max, so the reps and the effort printed beside a weight must fit it: his number, said in the
 * week's own reps and effort, is the most a week prints until he logs more. It narrows the 17 Dec backstop (a tenth over a
 * fresh estimate), which stands for a lift nobody gave a number for. The weight still climbs as the effort does and as the
 * reps come down, and his log moves it past this (reforecast.ts, the card).
 */
function holdsAtStated(entry: ExerciseEntry | undefined, known: KnownWorkingWeights | undefined): boolean {
  return !!entry && hasKnownWorkingWeight(categorize(entry), known)
}
/** The estimate is the most this lift prints, on the edit roads: someone held at it (lifter-context.ts), or a stated weight. */
export function estimateHolds(profile: UserProfile, entry: ExerciseEntry): boolean {
  return printedCeilingHoldsFor(lifterContextOf(profile), entry, hasHealthCondition(profile)) || holdsAtStated(entry, knownWorkingWeightsFor(profile))
}

/** A main lift at this weight or under steps in the third block when two have printed the same (standInStepKg). */
const SMALL_LOAD_KG = 12

/** A week's hamstring sets (weekly-volume.ts: first muscle one, others a half), warm-ups out. */
const hamstringSets = (w: MesocycleWeek): number => w.days.reduce((n, d) => n + d.exercises.reduce((m, e) => { const x = getExerciseEntry(e.name); return m + (x && e.tier !== 'tier_0_primer' ? (muscleShare(x).hamstrings ?? 0) * e.sets : 0) }, 0), 0)

/**
 * THE PLAN, AND NEVER WITH LESS HAMSTRING WORK THAN WITHOUT THE HAMSTRING STEP (28 Dec 2026, the second review). Week 1's lunge gave its place to a
 * leg curl, and two blocks later the curl's slot turned into trunk work and the light hinge beside it had gone: 6 sets fell to 3.5 for somebody with
 * sore hips. What a swap does to blocks not yet drawn can only be known by drawing them, so where that step did something the plan is drawn
 * both ways, on the same draws of the dice, and the lift that stood there stays if any loading week would hold less.
 */
export function generateMesocycle(chosenProfile: UserProfile, baseWorkout?: WorkoutDay[], exclusions: string[] = [], trimLog?: ConstraintTraceEntry[], planStartAt?: string | null, logged?: (name: string) => boolean): MesocycleWeek[] {
  const made = baseWorkout ? undefined : generateExercisePlan(withRestDay(chosenProfile, exclusions), exclusions)
  const base = baseWorkout ?? made!.plan, without = base[0]?.drawn_without
  if (!without) return buildMesocycle(chosenProfile, base, made, exclusions, trimLog, planStartAt, logged)
  const dice = randomSource, thrown: number[] = [], logs: ConstraintTraceEntry[][] = [[], []]
  let next = 0
  try {
    randomSource = () => { const x = dice(); thrown.push(x); return x }
    const given = base.map(({ drawn_without: _w, ...d }) => d)
    const swapped = buildMesocycle(chosenProfile, structuredClone(given), made, exclusions, logs[0], planStartAt, logged)
    randomSource = () => (next < thrown.length ? thrown[next++] : dice())
    const kept = buildMesocycle(chosenProfile, structuredClone(without), made, exclusions, logs[1], planStartAt, logged)
    const loses = swapped.some((w, k) => !w.is_deload && kept[k] && hamstringSets(w) < hamstringSets(kept[k]) - 0.01)
    trimLog?.push(...logs[loses ? 1 : 0])
    return loses ? kept : swapped
  } finally { randomSource = dice }
}
function buildMesocycle(
  chosenProfile: UserProfile,
  baseWeek: WorkoutDay[],
  /** The generated plan the week came from, when this function's caller made it: only then are its required lifts known. */
  basePlanResult: ReturnType<typeof generateExercisePlan> | undefined,
  exclusions: string[] = [],
  /**
   * Optional out-parameter, mutated in place — same idiom as the
   * ConstraintTrace threading elsewhere in this file. Nothing inside this
   * function reads it back; it exists purely so a caller (today: the
   * trim-magnitude report) can inspect what trimWeekRestForBudget actually
   * cut, without generateMesocycle's own return type (MesocycleWeek[],
   * relied on by every existing caller) having to change to carry it.
   */
  trimLog?: ConstraintTraceEntry[],
  /**
   * THE PLAN'S START, for a rebuild that keeps the plan's place (plan-adaptations): week `n` is then dated from it, as
   * every edit dates it. Absent: a new plan, starting where App will stamp it (snapPlanStart of now, below).
   */
  planStartAt?: string | null,
  /** A lift he has logged, on a rebuild: his sets move its weight, not the one-step rule for guesses (guessed-climb.ts). */
  logged?: (name: string) => boolean,
): MesocycleWeek[] {
  const profile = withRestDay(chosenProfile, exclusions)
  const untouched = !planStartAt && isPregnant(profile) ? structuredClone(baseWeek) : baseWeek
  // Asked once: the pool it reads does not change week to week.
  const keepPullingThisPlan = pullHeavyIsPrescribed(profile, exclusions)
  // requiredNames is only available when this function does its own base
  // generation — a caller-supplied baseWorkout (mesocycle-edit.ts's
  // regeneration paths) has no equivalent tracking today, so
  // sizeBlockToRestBudget below just gets nothing to protect in that case,
  // same as stageTimeCap's own protectedNames defaults to empty.
  // ONE DATE FOR A PLAN WEEK (the lead's third review, F5): generation and every edit read week `n` as the plan's start
  // plus whole weeks (planWeekStartDate), from the start App stamps (snapPlanStart), never "now plus n - 1 weeks".
  const nowIso = getAppNow(profile.id).toISOString()
  const planStart = planStartAt ?? snapPlanStart(nowIso, baseWeek)
  const requiredNames = new Set(basePlanResult?.requiredNames ?? [])
  const goal = (profile.fitness_goal || 'hypertrophy') as FitnessGoal
  const experience = profile.training_experience || 'novice'
  const expConfig = getExperienceConfig(experience)
  const styleConfig = STYLE_CONFIGS[profile.training_style || 'hybrid']
  const pool = getConstrainedPool(profile, exclusions, { template: true })
  // THE TRAINING HE ENJOYS (workout-types.ts, his 15 Dec 2026 ruling): its stations come from this pool only (style is
  // the one stage skipped, as the swap list does), and its class-style day is the one liftingDaysFor took out.
  const typePool = enjoyedTrainingOf(profile).length > 0 && !isStartingOut(profile) ? typesPoolFor(profile, exclusions) : null
  const typeClassDay = typePool ? classDayOf(profile, false, classSessionPossible(profile, exclusions)) : null
  const policy = getGoalPolicy(goal)
  // Through effectiveRecoveryCapacity, never the raw answer: a qualifying
  // second sport is one notch of recovery spent before the gym (see
  // concurrent-activity.ts). test:concurrent-activity pins that no raw read
  // of recovery_capacity remains anywhere in generation or scoring.
  const recoverySetMultiplier = RECOVERY_SET_MULTIPLIER[effectiveRecoveryCapacity(profile)]
  const totalBudgetSeconds = getDurationBudgetSeconds(profile.session_duration_preference || '45-60')

  // Experience already trims power/strength for beginners/novices
  // (getPhaseSequence); the goal policy trims further on top — e.g.
  // conditioning never sees a strength or power block regardless of how
  // experienced the trainee is.
  // ENTRY POINT B: a base week whose days say which blueprint they are keeps to it for every block. The blueprint gives the exercises,
  // sets, reps, rest, effort, drills and cardio; the weights, ramps, holds and hard stops below are this function's own. The passes that
  // pick, trim, fill or rebalance are skipped for it (`!sheet`): the sheet is already in proportion.
  const sheet: BlueprintPlan | null = BLUEPRINTS_IN_BUILD && baseWeek.some(d => d.day_type)
    ? blueprintPlanFor(profile, exclusions, isPregnant(profile) ? [0, 1, 2, 3].map(b => blockTakesLateSwaps(profile, planStart, (profile.training_days ?? []).filter(d => d.available).map(d => ({ weekNumber: b * 4 + 4, dayName: d.day })))) : undefined,
      new Set((isStartingOut(profile) ? null : cardioSplitFor(profile))?.cardioDays.map(c => c.day)))
    : null
  const sequence = sheet ? sheet.phases : phaseSequenceFor(profile)
  const weeks: MesocycleWeek[] = []
  let weekCounter = 0
  let pathwayEligible: ((name: string) => boolean) | undefined

  // Onboarding "I know my numbers" path — present only when the trainee
  // opted out of calibration. Absent (undefined) rather than an
  // all-undefined object so prescribeLoad's family lookup has nothing to
  // match against for a trainee who skipped the question entirely.
  // A STATED LIFT THE APP'S OWN TABLE CALLS IMPOSSIBLE ANCHORS NOTHING.
  //
  // Ashley's live profile carried bench 150 kg and deadlift 150 kg at 86 kg
  // bodyweight: the bench is 116% of the advanced one-rep-max estimate, and
  // the pair's 1.00x ratio is below the 1.67x minimum anywhere in the
  // standards table. Her Exercise tab then read "Trap Bar Deadlift 152.5 kg
  // — YOU TOLD US", ramping to 140 x 1, off a number she never gave.
  //
  // Her ruling: ask once, and never skip calibration on it. This is the half
  // that does not depend on anyone answering the question. A flagged lift is
  // still RECORDED and still shown — it simply cannot be the thing a day-one
  // load is built from, because "start conservative and prove it over a week"
  // and "anchor to it immediately" are the same decision twice.
  const flaggedLifts = new Set(
    implausibleLifts(profile, resolveBodyBasis(profile).assumed).map(f => f.lift),
  )
  const knownWorkingWeights = knownWorkingWeightsFor(profile)
  // THE CALIBRATION RAMP'S LIFTER (calibration-ramp.ts): who is lifting, read once, for the ramp's exclusions.
  const rampLifter = lifterContextOf(profile)
  // EACH LIFT'S BEST WEEK, AS A MAX, AND THE BLOCK IT WAS IN (17 Dec 2026, docs/plans/weekly-progression.md steps 1, 5 and
  // 7). Written after every loading week's passes from the weight he was SHOWN, read at the next block's first loading
  // week: the new block starts from it, converted to its own reps and effort (no extra discount), plus the gain a block
  // earns at his level. Never re-priced from the table, so no block repeats an earlier one.
  /** An assisted lift's help across blocks: the number its current block started at, and the last one printed. */
  const assistanceByLift = new Map<string, { block: number; startKg: number | undefined; lastKg: number }>()
  const bestMaxByLift = new Map<string, { block: number; maxKg: number; sum: number; n: number; floor?: number; lastKg?: number; heldFrom?: number }>()
  /**
   * DOES THE ESTIMATE STAY A CEILING FOR THIS LIFT? (17 Dec 2026, CSCS, mine.) For a lifter the app may not progress
   * freely, the forecast does not run past what it estimates: pregnant at any stage, a level or injuries list not known
   * (not known is never "fine"), an injury in his own words ("Other"), or a lift that loads a joint on his injuries list.
   * The same people the card bars from catch-up (catchUpBarred), less the beginner and the novice's spinal lift: a
   * beginner's printed week already starts at the testing week's light price and one step a week is how a beginner
   * progresses. Their log, the deload, "Too hard holds" and every ceiling still apply.
   */
  // (lifter-context.ts printedCeilingHolds: one predicate with the edit roads; why it differs from catchUpBarred is there.)
  const healthConditionHolds = hasHealthCondition(profile) || !healthConditionsKnown(profile)
  // (And a lift priced from a weight he gave us: holdsAtStated.)
  const printedCeilingHolds = (entry: ExerciseEntry): boolean => printedCeilingHoldsFor(rampLifter, entry, healthConditionHolds) || holdsAtStated(entry, knownWorkingWeights)
  /**
   * THE NEW BLOCK'S FIRST LOADING WEEK FROM THE LAST BLOCK (17 Dec 2026; steps 1, 5 and 7 of the plan). The lift's best max
   * so far (bestMaxByLift), plus a block's expected gain at his level (BLOCK_GAIN_BY_LEVEL) for each block since it was
   * last trained, converted to this week's reps and effort with no extra discount. Where a close main-lift variation
   * (MAIN_LIFT_VARIATIONS) was trained in between (back squat after a front-squat block), the pattern was trained, so the
   * gain carries for every block; a lift simply away from the plan carries one block's gain. No gain for a lifter whose
   * estimate stays a ceiling. Null with no history of its own: the old road (the slot's last week, capped at the estimate).
   */
  /**
   * THE BAR LIFT A HAND WEIGHT STANDS IN FOR, for a beginner it was too heavy for at the start, with the most one hand weight may be stepped
   * to as a share of body weight (both hands counted) and the first block that takes a step. A press waits for the third
   * block: 2 kg to 4 kg a hand is a doubling for a shoulder, where a held squat or a hinge has the legs behind it. A press
   * machine stands in for the bar too (5 kg for sixteen weeks otherwise, one notch being half as much again); leg machines
   * start heavy enough to climb by themselves.
   */
  const STANDS_IN: Partial<Record<MovementPattern, { bar: string; most: number; from: number }>> = {
    knee_dominant: { bar: 'Barbell Squats', most: 0.3, from: 1 }, hip_hinge: { bar: 'Deadlifts', most: 0.35, from: 1 },
    horizontal_push: { bar: 'Barbell Bench Press', most: 0.26, from: 2 }, vertical_push: { bar: 'Overhead Press', most: 0.18, from: 2 },
  }
  /** The next real step for a stand-in at a new block (blockCarryKg says why and how far), or null. */
  const standInStepKg = (entry: ExerciseEntry, blockIndex: number): number | null => {
    const rec = bestMaxByLift.get(entry.name)
    if (rec?.lastKg == null || rec.block > blockIndex || printedCeilingHolds(entry) || typeof profile.weight_kg !== 'number') return null
    // THE SAME SMALL WEIGHT FOR TWO BLOCKS TAKES ITS STEP IN THE THIRD (25 Dec 2026, the lead's CSCS decision: no main lift prints
    // one small load for sixteen weeks). A 4 kg row or a 5 kg pulldown rounds back to itself every block, because one step is
    // half as much again. The step only up to the app's own estimate for sets of 8 to 12, and then it holds.
    const isMain = /_compound$/.test(entry.mechanics_tier)
    if (isMain && blockIndex >= 2 && rec.lastKg <= SMALL_LOAD_KG && (rec.heldFrom === 1 || rec.heldFrom === 3)) {
      const to = rec.heldFrom === 1 ? rec.lastKg + smallestStepKg(entry) : rec.lastKg
      const own = prescribeLoad(entry, profile, { targetRpeLabel: 'RPE 7', repRangeLabel: '8-12', quietTableCeiling: true }).starting_weight_kg
      if (own != null && to <= own) return to
    }
    if ((knownLevelOf(profile) ?? 'beginner') !== 'beginner') return null
    // (In a blueprint plan the row beside that press steps with it, so nobody presses more than they row.)
    const mode = loadingMode(entry), rule = STANDS_IN[entry.movement_pattern] ?? (sheet && entry.movement_pattern === 'horizontal_pull' ? { ...STANDS_IN.horizontal_push!, bar: 'Barbell Rows' } : undefined), bar = findEntry(rule?.bar ?? '')
    if (!rule || !bar || blockIndex < rule.from || !(mode === 'dumbbell' || mode === 'single_implement' || (mode === 'stack' && rule.from === 2)) || !isMain) return null
    // (Asked of the first block, so the hand weight keeps the step it took once the bar has opened beside it.)
    if (!barTooHeavyFor(bar, profile, 0)) return null
    // (At the limit it holds where it stood: a step taken is not handed back by the next block's estimate.)
    const next = rec.lastKg + smallestStepKg(entry), most = profile.weight_kg * rule.most / (isPerSideLoad(entry) ? 2 : 1)
    return next <= most ? next : rec.lastKg <= most ? rec.lastKg : null
  }
  /** The loaded moves the day-one rule has put in a held-back move's place so far (dayOneVersionPicker). */
  const dayOneStandIns = new Set<string>()
  /**
   * A STAND-IN'S NEW BLOCK STARTS NO LOWER THAN THE APP'S OWN ESTIMATE for its reps (25 Dec 2026, the lead's CSCS decision), nor
   * does the lift that takes its slot next. Taking a held-back move's place put it in the first block, at the testing
   * week's discount, and every later block was carried from that: a novice's one-arm kettlebell press opened block 2 at
   * 14 kg where it had opened there at 20. The estimate at an easy effort, so never past it; not where it is a ceiling
   * already (a flagged joint, a health tick, pregnancy, not read). Null: no floor.
   */
  const standInFloorKg = (standIn: string | null | undefined, entry: ExerciseEntry, repsLabel: string): number | null => (
    standIn && dayOneStandIns.has(standIn) && !printedCeilingHolds(entry)
      ? prescribeLoad(entry, profile, { targetRpeLabel: 'RPE 7', repRangeLabel: repsLabel, quietTableCeiling: true }).starting_weight_kg : null)
  const blockCarryKg = (entry: ExerciseEntry | undefined, blockIndex: number, repsLabel: string, rpeLabel: string | undefined): number | null => {
    const kg = carriedIntoBlockKg(entry, blockIndex, repsLabel, rpeLabel)
    if (kg == null) return null
    const opens = Math.max(kg, standInFloorKg(entry!.name, entry!, repsLabel) ?? 0), last = sheet ? bestMaxByLift.get(entry!.name)?.lastKg : undefined
    // (A blueprint plan chooses the block's reps by this weight, so it is the one the plan will print: guessed-climb.ts.)
    return last == null ? opens : Math.min(opens, guessedClimbMostKg(entry!, last, profile, holdsAtStated(entry!, knownWorkingWeights)) ?? opens)
  }
  /**
   * A LIFT THAT JOINS A BLUEPRINT PLAN IN A LATER BLOCK (build-plan.md 4, "related lifts disagree"). The lifts that stayed are carried from
   * their own light testing-week start; one arriving from the table came in at the full estimate, so a new row stood far over the press beside
   * it. It takes the same share of its own estimate as the lifts of its kind already trained have of theirs: never over the estimate.
   */
  const newcomerKg = (entry: ExerciseEntry, blockIndex: number, repsLabel: string, rpeLabel: string | undefined): number | null => {
    if (bestMaxByLift.has(entry.name) || !isExternallyLoaded(entry) || entry.mechanics_tier === 'primer' || hasKnownWorkingWeight(categorize(entry), knownWorkingWeights)) return null
    const priced = (e: ExerciseEntry) => prescribeLoad(e, profile, { targetRpeLabel: rpeLabel, repRangeLabel: repsLabel, quietTableCeiling: true }).starting_weight_kg
    const own = priced(entry)
    if (own == null) return null
    const kindOf = (e: ExerciseEntry) => coherenceGroup(e) ?? broadPattern(e.movement_pattern) ?? e.movement_pattern
    const shares = (sameKind: boolean) => [...bestMaxByLift].flatMap(([name, rec]) => {
      const e = findEntry(name), table = e && rec.block <= blockIndex && (!sameKind || kindOf(e) === kindOf(entry)) ? priced(e) : null
      const has = weightForMaxKg(rec.maxKg, repsLabel, rpeLabel)
      return table && has ? [has / table] : []
    }).sort((a, b) => a - b)
    const list = shares(true).length ? shares(true) : shares(false)
    return list.length ? own * Math.min(1, list[Math.floor((list.length - 1) / 2)]) : null
  }
  /**
   * THE REPS COME DOWN ONLY WHEN THE WEIGHT GOES UP (a blueprint plan). A later block's lower range is for a heavier weight; where the lift's
   * next real step is out of reach, the same dumbbells for fewer reps would be less work, so a main lift keeps the range it had and smaller
   * work goes up to the next one (to 15, or 20 for a single joint): with no log yet, more reps is the only progress left. Never for
   * somebody held at the estimate: theirs keeps its range.
   */
  const HIGHER_RANGES = ['8-10', '10-12', '12-15', '15-20']
  const rangeByLift = new Map<string, { block: number; reps: string; before?: string }>()
  const sheetRange = (entry: ExerciseEntry, blockIndex: number, written: string, label: string, tier: number): string => {
    const top = (x: string) => Number(x.split('-').pop()), was = rangeByLift.get(entry.name), prev = was?.block === blockIndex ? was.before : was?.reps
    if (was?.block === blockIndex) return was.reps
    const last = bestMaxByLift.get(entry.name)?.lastKg
    let reps = written
    // (A fixed number is a power set: its reps never climb.)
    if (prev && last != null && written.includes('-') && top(written) <= top(prev)) {
      const startsAt = (range: string): number => {
        const fresh = prescribeLoad(entry, profile, { targetRpeLabel: label, repRangeLabel: range, phase: 'hypertrophy', quietTableCeiling: true, knownWorkingWeights }).starting_weight_kg
        const next = blockCarryKg(entry, blockIndex, range, label) ?? fresh
        if (next == null) return Infinity
        const capped = fresh == null ? null : capToPlateKg(next, printedClimbCapKg(fresh, printedCeilingHolds(entry), profile), loadingMode(entry))
        return capped?.bound ? capped.kg : roundToPlate(next, loadingMode(entry))
      }
      if (startsAt(written) <= last) {
        const low = (x: string) => Number(x.split('-')[0])
        const higher = tier === 1 || printedCeilingHolds(entry) ? undefined
          : HIGHER_RANGES.find(x => low(x) > low(prev) && top(x) > top(prev) && top(x) <= (tier === 3 ? LOADED_REP_CEILING : 15) && startsAt(x) >= last)
        reps = higher ?? prev
      }
    }
    rangeByLift.set(entry.name, { block: blockIndex, reps, ...(prev ? { before: prev } : {}) })
    return reps
  }
  const carriedIntoBlockKg = (entry: ExerciseEntry | undefined, blockIndex: number, repsLabel: string, rpeLabel: string | undefined): number | null => {
    if (!entry || entry.mechanics_tier === 'primer' || !isExternallyLoaded(entry)) return null
    const rec = bestMaxByLift.get(entry.name)
    if (!rec) return null
    // (In a blueprint plan the lift's slot is trained every block, whichever of its names is on the card.)
    const partnerTrained = !!sheet || (MAIN_LIFT_VARIATIONS[entry.name] ?? []).some(v => (bestMaxByLift.get(v)?.block ?? 0) > rec.block)
    // THE BLOCK'S AVERAGE LOADING WEEK, NOT ITS BEST: inside a block the weight climbs a step a week while the effort
    // climbs with it, so the best week is the top of a ramp, not a new baseline. Carrying the best compounded every block's
    // ramp into the next (measured: an intermediate's printed bench +34% as a max in 16 weeks). Never below the basis the
    // block before was priced from, so a block that came in light does not pull the next one down.
    const maxKg = carriedBlockMaxKg({
      basisKg: Math.max(rec.sum / rec.n, rec.floor ?? 0), lastBlock: rec.block, block: blockIndex + 1, partnerTrained,
      level: rampLifter?.experience ?? null, ceilingHolds: printedCeilingHolds(entry),
    })
    const carried = weightForMaxKg(maxKg, repsLabel, rpeLabel)
    // A HAND WEIGHT THAT STANDS IN FOR THE BAR CLIMBS A REAL STEP AT A NEW BLOCK (25 Dec 2026, the lead's CSCS decision). Someone
    // of about 45 kg never reaches the empty bar on a squat by the app's estimate, and a goblet squat carried by a 5% gain a
    // block rounds back to the same 8 kg for three blocks. One real step a block (6, 8, 10, 12) is the smallest progression
    // a dumbbell offers, inside limits read off her body weight (STANDS_IN) that a new lifter handles; the log still has
    // the last word. Not where the estimate stays a ceiling (an injury, a health tick, pregnancy, not read).
    const stepped = carried == null ? null : standInStepKg(entry, blockIndex)
    if (stepped != null && carried! < stepped + smallestStepKg(entry)) return stepped
    // A WEIGHT TOO SMALL TO STEP NEVER LEFT THE TESTING WEEK (25 Dec 2026, plans-to-nine wave 1; the lead's CSCS decision, no 2 kg
    // stand-ins): the smallest step on a 2 kg dumbbell doubles it, so its first block climbs reps at the testing week's
    // price, and every later block was carried from that. A 52 kg woman pressed 2 kg a hand for sixteen weeks against an
    // estimate of 3 to 4. (Not a lifter whose estimate is a ceiling: theirs only ever rounds down to it.)
    // AND A REAL STEP A BLOCK (28 Dec 2026, the paired mark): 6 kg a hand and a 5 kg pin have the same trouble. A small lift's block's gain is
    // under half a step and rounds back, so a new block starts at the estimate, or one real step over the last one where that is more:
    // never past what any unlogged lift may print (printedClimbCapKg).
    // (In a blueprint plan at any weight: its block climbed by reps because one step was too big, and the new block is where the step is taken.)
    if (carried == null || printedCeilingHolds(entry) || (!sheet && (carried > SMALL_LOAD_KG || smallestStepKg(entry) / carried <= smallLoadStepShare(entry)))) return carried
    const mode = loadingMode(entry), last = bestMaxByLift.get(entry.name)?.lastKg ?? 0
    const fresh = prescribeLoad(entry, profile, { targetRpeLabel: rpeLabel, repRangeLabel: repsLabel, quietTableCeiling: true }).starting_weight_kg
    if (fresh == null) return carried
    // (More reps than last block is the step already: the same weight, where it is still inside the cap.)
    const top = (x?: string) => Number(x?.split('-').pop() ?? NaN), moreReps = !!sheet && top(repsLabel) > top(rangeByLift.get(entry.name)?.before ?? rangeByLift.get(entry.name)?.reps)
    // (Two names take turns in a slot: a step for each block since this one was on the card.)
    const stepUp = last + (moreReps ? 0 : smallestStepKg(entry) * (sheet ? Math.max(1, blockIndex + 1 - rec.block) : 1)), stepFits = stepUp <= roundDownToPlate(printedClimbCapKg(fresh, false, profile), mode)
    // (The estimate in two steps at most: from a 10 kg bell to a 16 is no block's gain.)
    // (In a blueprint plan, one step and no more.)
    return Math.max(carried, sheet ? 0 : Math.min(fresh, stepUp + smallestStepKg(entry)), stepFits ? stepUp : 0)
  }

  // Whether this trainee may skip the calibration week.
  //
  // `skip_calibration_week` is not sufficient on its own, for two independent
  // reasons, both of which produced a plan that started heavy on a number
  // nobody had ever verified:
  //
  //  1. THE FLAG CAN BE TRUE WITH NOTHING BEHIND IT. onboarding-slots.ts sets
  //     it from `knowsWorkingLifts === true` alone, and the three lift-number
  //     slots are in NEVER_BLOCKING_SLOTS — so tapping "I know my numbers"
  //     and then entering none of them skipped calibration with zero anchors.
  //     Measured: that path prescribed a 55kg woman a mean 2.22x her own
  //     week-1 loads, with no calibration damping anywhere in the program.
  //  2. THE BODY CAN BE ASSUMED. Only squat/goblet_squat/bench/deadlift are
  //     anchored by known weights (KNOWN_WEIGHT_FAMILY); the other ~12
  //     standards categories still come from bodyweight/sex/age. If any of
  //     those was never given, those categories are guesses about a stranger
  //     and calibration is exactly what they need.
  //
  // Ashley's ruling: for someone who still declines, force a calibration week
  // and say why. Note `knownWorkingWeights` above is deliberately NOT gated on
  // this — a trainee who gave real lift numbers but declined their weight
  // keeps those numbers on the lifts they anchor, and gets a calibration week
  // for everything else.
  const hasAnyKnownLift = [profile.known_squat_kg, profile.known_bench_kg, profile.known_deadlift_kg]
    .some(v => v != null && v > 0)
  //  3. A NUMBER NOBODY COULD LIFT IS NOT EVIDENCE OF ANYTHING. Skipping
  //     calibration is the app saying "we already know what you can do";
  //     it must not say that on the strength of a figure its own standards
  //     table rules out. Calibration week already says the right thing —
  //     "loads start deliberately light... next week builds from YOUR
  //     numbers" — which is precisely proving the weight rather than
  //     assuming it.
  //  4. A BEGINNER ALWAYS CALIBRATES. Ashley's ruling, 30 Aug 2026. Tapping
  //     "I know my numbers" set skip_calibration_week regardless of
  //     experience, so someone who had just described themselves as a
  //     beginner could start heavy on a figure nobody had verified — and a
  //     beginner is exactly who is least able to judge whether the number
  //     they typed is right, and least able to absorb it if it is wrong.
  //     Their numbers are still recorded and still anchor loads; what they no
  //     longer do is buy a skipped week.
  const canSkipCalibration = profile.skip_calibration_week === true
    && hasAnyKnownLift
    && flaggedLifts.size === 0
    && profile.training_experience !== 'beginner'
    && !resolveBodyBasis(profile).assumed

  // Persists ACROSS blocks (unlike blockBaselineKg/blockWeek3Kg below, which
  // reset every block) — the last loading week's actual resolved load for a
  // still-unverified exercise, keyed by [dayIndex][exerciseIndex]. Stable
  // indexing across blocks since day/slot structure doesn't change (only the
  // variation NAME in a slot rotates). Deload weeks never write to this —
  // the next block's week 1 steps from the last real loading week, not the
  // deload number. See UNVERIFIED_RAMP_STEP_KG's doc comment.
  const lastUnverifiedLoadingWeekKg: (number | null)[][] = baseWeek.map(day => day.exercises.map(() => null))
  // WHO held the slot (21 Nov 2026): a lift new to the plan inherits the slot's number, and a two-arm pulldown's 57.5kg
  // TOTAL was read as a single-arm pulldown's PER-ARM figure (42.5kg an arm beside a 62.5kg two-arm pulldown). The
  // number is converted between total and per side before a new lift takes it (lastUnverifiedInSlotPerSide).
  const lastUnverifiedLoadingWeekSlotName: (string | null)[][] = baseWeek.map(day => day.exercises.map(() => null))

  // The same history keyed by EXERCISE NAME rather than by slot position.
  //
  // The slot tracker above is indexed by [dayIndex][exerciseIndex], and the
  // variation occupying a slot ROTATES at block boundaries — so a lift
  // returning to a slot it left five weeks ago was stepping up from whatever
  // had been sitting there in the meantime, not from its own last number.
  // Caught end-to-end by test:assumed-body: Romanian Deadlifts ran 8kg in
  // week 3, vanished from the slot for a block, and came back at 16kg in week
  // 9 — a doubling on an unverified lift, inherited from a stranger. That is
  // the same contamination the forceStartingWeightKg path already guards
  // against ("a capped or broken anchor must never propagate through a
  // rotation"); this path had no equivalent, and it breaks the invariant
  // UNVERIFIED_RAMP_STEP_KG is written around: never more than one increment
  // between an unverified lift's own consecutive loading weeks.
  //
  // Not simply REPLACING the slot tracker: a variation appearing for the
  // first time has no history of its own, and discarding the slot's value
  // there would drop it back to a fresh, undamped estimate — precisely the
  // block-boundary snap the ramp exists to prevent. So the slot value stays
  // as the fallback for a genuinely new lift, and a lift with its own history
  // uses that instead.
  const lastUnverifiedLoadingWeekKgByLift = new Map<string, number>()

  // How many extra reps a lift has accumulated while its weight has refused to
  // move, and the weight it has refused to move FROM.
  //
  // UNVERIFIED_RAMP_STEP_KG's ramp is a CEILING APPROACH, not a target: each
  // loading week steps up from the last but is capped by that week's fresh
  // standards estimate (load-prescription.ts:1264). The cap is right — for
  // someone the app has never seen lift, prescribing past the standards
  // estimate would be inventing strength data. But once the ramp converges on
  // the ceiling, Math.min pins it there for good, and these are
  // load-progression lifts, so reps are held flat BECAUSE load was supposed to
  // be the lever. Nothing moves. Ashley's ruling: buy a rep with the week.
  //
  // Both are PRE-coherence figures, and both sides of every comparison below
  // are too. enforceLoadCoherence settles almost everything it touches (4 of
  // 2,406 loaded exercise-weeks still sit above a clamp afterwards), so the
  // two bases barely differ — but mixing them is what broke an earlier
  // attempt, which compared a pre-coherence probe against post-coherence
  // history and pinned loads coherence would otherwise have moved.
  const frozenLoadStreakByLift = new Map<string, number>()
  // The carry equivalent, and outside the week loop for the same reason: it
  // is a STREAK across weeks, not a per-week decision.
  const frozenCarryStepsByLift = new Map<string, number>()
  const previousWeekPreCoherenceKgByLift = new Map<string, number>()

  /**
   * What each unverified lift ACTUALLY DISPLAYED last loading week.
   *
   * Ashley's ruling, 31 Aug 2026: within a block the weight never drops. The
   * standards estimate is recomputed every week against that week's rep
   * target, and more reps means a lower percentage of 1RM, so the estimate
   * FALLS as a block's reps climb. Measured on a real plan: Lateral Raises
   * 12-17 reps @ 6kg in week 9, then 13-18 reps @ 4kg in week 10 — more work
   * for a third less weight, which reads as a demotion nobody explained.
   *
   * Distinct from previousWeekPreCoherenceKgByLift above, which holds the
   * NATURAL, pre-coherence probe the freeze detector needs ("would this
   * weight have moved on its own?"). That one must stay unpinned or freezes
   * self-perpetuate. This one is the opposite: the number on the page, which
   * is the only thing a floor can honestly be measured against.
   *
   * CLEARED EVERY WEEK, so it only ever holds lifts that were present the
   * week before — a variation returning to a slot after a block away has no
   * entry, and gets a fresh estimate rather than a floor from five weeks ago.
   * Deload weeks don't write to it, for the same reason the natural tracker
   * skips them: a deload is supposed to be lighter, and letting it become the
   * floor would pin the next block to a recovery weight.
   */
  const lastWeekDisplayedKgByLift = new Map<string, { kg: number; repLow: number | null }>()
  /** Each lift's last loading-week weight before 28 weeks pregnant: the number it holds at from then on. */
  const pregnancyHoldKgByLift = new Map<string, number>()

  /** What each slot held in the block before, for the line that says a version moved up. */
  let lastBlockNames: string[][] = []
  /** Is the empty bar all this lift could be done at (its own estimate is under it)? */
  const barIsTheFloor = (name: string): boolean => {
    const e = findEntry(name), mode = e && isExternallyLoaded(e) ? loadingMode(e) : null
    return !!e && (mode === 'barbell' || mode === 'ez_bar') && prescribeLoad(e, profile, { targetRpeLabel: 'RPE 8', repRangeLabel: '8-10', quietTableCeiling: true }).hold === 'floor'
  }
  sequence.forEach((named, blockIndex) => {
    const blockStartIndex = weeks.length
    // (Blueprint sets are straight sets in every block: only the block's name and the belt rule read its phase.)
    const phase = sheet ? 'hypertrophy' : named
    // Pulling the press-heavy rule below put on a day, by day name: kept in every loading week of the block (see the
    // block's "same exercises" pass at its end).
    const pullAddedOn = new Map<string, string>()
    // MID-BLOCK ONLY — Ashley's wording, and the audit insists on it. A block
    // changes the phase, and with it the rep targets and the intensity the
    // estimate is computed against, so a weight carried across the boundary is
    // a weight the new block never asked for. Measured: without this reset the
    // floor produced 6 block_transition_jump and 4 rotation_relative_load
    // failures against a clean 0 — a rotated-in lift held at the outgoing
    // variation's number is the exact contamination this file guards against
    // in three other places. Each block starts from a fresh estimate and
    // builds its own floor from there.
    lastWeekDisplayedKgByLift.clear()
    let phaseConfig = getPhaseConfig(named)
    // A metabolic/metcon block at full volume is the right call for someone
    // who genuinely loves conditioning work. For 'tolerate' (and more so
    // 'avoid'), a whole block at that intensity is exactly what a review
    // flagged: conditioning "dumps an entire metcon phase on a client who
    // only tolerates conditioning." Scaled down rather than removed — the
    // goal still needs SOME metabolic work, just not the full dose.
    if (phase === 'metabolic' && profile.conditioning_preference !== 'love') {
      const scale = profile.conditioning_preference === 'avoid' ? 0.7 : 0.85
      phaseConfig = { ...phaseConfig, sets_multiplier: phaseConfig.sets_multiplier * scale }
    }

    // Accessory variations rotate ONCE PER BLOCK, never inside one; main lifts do not rotate at all (below).
    const lateDrops = new Set<string>()
    // Does this block reach 28 weeks pregnant? Read at its LAST week's date (weekCounter is the weeks before it): the
    // whole block takes the late versions, a little early rather than a little late.
    // A STAGE NOT KNOWN TAKES THE SWAPS TOO (no due date: health-conditions.ts lateExerciseSwapsApply, the testers' S2 #14).
    // Judged by its last training day, as every edit road judges it (blockTakesLateSwaps); the days he said he can train count too, so
    // a cardio or run day written later in the week never falls past it.
    const blockLate = blockTakesLateSwaps(profile, planStart, [...new Set([...baseWeek.map(d => d.day), ...(profile.training_days ?? []).filter(d => d.available).map(d => d.day)])].map(dayName => ({ weekNumber: weekCounter + 4, dayName })))
    // THE POOL AS THIS BLOCK READS IT (first-block.ts): a beginner's lunges open in a later block, never in the first.
    const versions = dayOneVersionPicker(profile, exclusions, blockIndex)
    // The plan's own move behind each stand-in, by day and name: a goblet squat in the bar squat's place is the day's main
    // lift, and takes the main lift's sets.
    const standsFor = new Map<string, string>()
    const blockPool = versions.pool
    const weekSoFar = new Set<string>()
    const rotatedBlockDays = sheet ? sheet.block(blockIndex) : baseWeek.map((day, dayIdx) => {
      // Per-day dedup: a block rotation is computed independently per
      // exercise, with no visibility into what its day-mates just resolved
      // to. Without this set, a rotation that falls back past a
      // regression-excluded current exercise (see rotateVariation) can land
      // on a name another slot in the SAME day already has.
      const usedNamesThisDay = new Set<string>()
      // Pre-rotation families for every slot on this day — a stable proxy
      // for what each slot's family will still be AFTER its own rotation,
      // since rotateVariation only ever offers same-substitution_group/
      // same-pattern/same-tier candidates, which (bar an explicit
      // MOVEMENT_FAMILIES override) share one family throughout. Lets each
      // slot's own rotation avoid landing on a family another slot already
      // holds — the gap that let Deficit Push-Ups and Archer Push-Ups (two
      // different names, same 'bench_press' family) land in one session.
      const dayFamiliesByIndex = day.exercises.map(ex => {
        const e = findEntry(ex.name)
        return e ? getMovementFamily(e) : null
      })
      // THE MAIN LIFTS ARE THE ANCHORS (his question 16 Nov 2026; docs/plans/exercise-consistency.md). The first one or
      // two compound lifts of each day keep their exercise in every block, so the strength record is read off one lift
      // for the whole plan; only sets, reps and rest change with the phase. Accessories still rotate by block. The
      // tiers are read off the BASE day, before anything rotates.
      const baseTiers = classifyRotationTiers(day.exercises, true)
      const exercises = day.exercises.map((ex, exIdx) => {
        const avoidFamilies = new Set(
          dayFamiliesByIndex.filter((f, i) => f && i !== exIdx) as string[]
        )
        // ...EXCEPT THE VARIATION BY LEVEL (B5, his 11 Dec approval of the rulebook's Decision 2; main-lift-variation.ts):
        // a novice's blocks 3-4 and an intermediate's or advanced lifter's blocks 2 and 4 take the main lift's close
        // variation, where the plan's own pool allows it and the day does not already hold it.
        // (And one bell from the floor that opens the day is its floor pull for the whole plan, whichever lift the day is labelled with: priced
        // honestly it stood close enough to a back extension machine to be rotated for one. 28 Dec 2026.)
        const opensOnTheBell = ex.name === 'Kettlebell Deadlift' && !day.exercises.slice(0, exIdx).some(o => /_compound$/.test(findEntry(o.name)?.mechanics_tier ?? ''))
        const planned = (baseTiers[exIdx] === 'main' || opensOnTheBell
          ? mainLiftForBlock(ex.name, profile.training_experience, blockIndex,
            // ...and never the same movement twice on the day (isGenuineDuplicate, the selector's and the scorer's line;
            // B5c, 12 Dec 2026: Chin-Ups beside the day's Pull-Up Negatives is one bar pull twice, while the catalogue files
            // Pull-Ups in another family, so only the variation could make the pair; a cable pulldown beside it is fine).
            // Where it would, the day keeps its base lift.
            // ...nor one the empty bar is already too heavy for (25 Dec 2026): the base lift stays on the bar instead.
            name => pool.some(e => e.name === name) && !barIsTheFloor(name) && !usedNamesThisDay.has(name) && !day.exercises.some((o, i) => i !== exIdx && o.name === name)
              && !day.exercises.some((o, i) => { const a = findEntry(name), b = findEntry(o.name); return i !== exIdx && !!a && !!b && isGenuineDuplicate(a, b) }))
          // REHAB STAYS REHAB ACROSS BLOCKS (22 Nov 2026, the persona audit's C16): rotation keeps a slot's group, pattern
          // and tier and nothing else, so an ankle's dorsiflexion drill became a clamshell and a bad back's Dead Bug a
          // Copenhagen plank at the block change; 18.6% of sessions that held rehab in week 1 lost it later. A rehab slot
          // rotates among the drills indicated for the same injury only; it still varies, and stays rehab (his standing
          // rule: rehab in every session, a knee's on leg days).
          : rotateVariation(ex.name, blockIndex, (() => {
            const rotationPool = poolForRotation(pool, equipmentTierFor(profile))
            const joints = getFlaggedJoints(profile.injuries ?? [])
            const base = findEntry(ex.name)
            if (base && isIndicatedFor(base, joints)) return rotationPool.filter(e => isIndicatedFor(e, joints))
            // A WARM-UP ROTATES ONLY TO A WARM-UP THAT SUITS THIS DAY (4 Dec 2026): the 'conditioning' group holds Band
            // Pull-Aparts beside ankle, wrist and hip drills, so a pull day took Ankle Alphabet at the block change.
            // ...and never a second drill for a flagged joint the day's rehab slot already covers (the lead's re-review,
            // SHOULD 7: Band Pull-Aparts beside Band Face Pulls on a shoulder day from block 2, 236 days measured).
            if (base?.mechanics_tier === 'primer') {
              const dayPatterns = dayLiftPatterns(day.exercises.map(o => o.name))
              const rehabOnDay = day.exercises.some((o, i) => i !== exIdx && (() => { const e = findEntry(o.name); return !!e && isIndicatedFor(e, joints) })())
              return rotationPool.filter(e => e.mechanics_tier !== 'primer' || (warmupSuitsDay(e, dayPatterns) && !(rehabOnDay && isIndicatedFor(e, joints))))
            }
            return rotationPool
          })(), experience, profile, usedNamesThisDay, avoidFamilies))
        // THE VERSION HE CAN DO (first-block.ts, 25 Dec 2026): the slot, its sets and its place are the plan's own; only which
        // version of the move it holds is his level's and size's. It moves up at a new block: a push-up up its ladder, a bar
        // lift the moment the empty bar is not too heavy for her, a lunge or one-leg move once the two-footed one is done.
        const rotatedPlain = versions.pick(planned, usedNamesThisDay, day.exercises.slice(exIdx + 1).map(o => o.name),
          new Set([...weekSoFar, ...baseWeek.slice(dayIdx + 1).flatMap(d => d.exercises.map(o => o.name))]))
        if (rotatedPlain !== planned) { standsFor.set(`${dayIdx}|${rotatedPlain}`, planned); dayOneStandIns.add(rotatedPlain) }
        const before = lastBlockNames[dayIdx]?.[exIdx]
        const stepNote = before && before !== rotatedPlain ? versions.stepNote(rotatedPlain, before) : undefined
        // FROM 28 WEEKS PREGNANT (pregnancy-rules.ts PREGNANCY_LATE_EXCLUDED): the block's split-stance, single-leg and
        // face-down work becomes a supported, two-footed or side-on version, the first the person's pool allows.
        let rotated = rotatedPlain
        if (blockLate && PREGNANCY_LATE_EXCLUDED.has(rotatedPlain)) {
          const kind = lateReplacementKind(rotatedPlain, findEntry(rotatedPlain)?.movement_pattern ?? '')
          // (Her own block's versions first; the plan's whole pool only where they hold nothing.)
          const latePool = [...blockPool, ...pool.filter(e => !blockPool.some(v => v.name === e.name))]
          const ok = (n: string) => latePool.some(e => e.name === n) && !PREGNANCY_LATE_EXCLUDED.has(n) && !pregnancyExclusionLate({ name: n })
            && !usedNamesThisDay.has(n) && !day.exercises.some((other, j) => j !== exIdx && other.name === n)
          // ...and not a second of a family the day already holds (22 Nov 2026, the persona audit's C21: Incline Push-Ups
          // beside an incline press, a box squat beside an air squat, in 120 of 129 pregnant plans). Tried first; the
          // name-only test stays the fallback, so a slot is never emptied for it.
          const freshFamily = (n: string) => { const e = findEntry(n); const f = e ? getMovementFamily(e) : null; return !f || !dayFamiliesByIndex.some((g, j) => j !== exIdx && g === f) }
          // ...and NEVER the same movement twice (an air squat and a bodyweight box squat: same family, same angle, same
          // kit). The fallback may share a family (two angles of a press are two exercises), never be a copy; with only a
          // copy left the slot comes out for the block, as when nothing fits (do less, his 18 Sep ruling). 11 pregnant
          // plans, persona audit C21.
          const notACopy = (n: string) => { const e = findEntry(n); if (!e) return true
            const others = [...day.exercises.filter((_, j) => j !== exIdx).map(o => o.name), ...usedNamesThisDay].map(findEntry).filter((o): o is ExerciseEntry => !!o)
            return !others.some(o => isGenuineDuplicate(e, o)) }
          // (On a sore back the trunk slot takes a brace, not the list's woodchops.)
          const backJoints = getFlaggedJoints(profile.injuries ?? []), twists = (n: string) => { const e = findEntry(n); return !!e && soreBackTrunkOut(e, backJoints) }
          const okLate = (n: string) => ok(n) && notACopy(n) && !twists(n)
          const fromList = PREGNANCY_LATE_REPLACEMENTS[kind].find(n => okLate(n) && freshFamily(n)) ?? PREGNANCY_LATE_REPLACEMENTS[kind].find(okLate)
          // None of the list in her pool (a minimalist kit, a style filter): any exercise of the same movement both
          // rules allow, the nearest the pool has; only with nothing at all does the original stay.
          const pattern = findEntry(rotatedPlain)?.movement_pattern
          const fits = (e: ExerciseEntry) => e.mechanics_tier !== 'primer'
            && (kind === 'legs' ? ['single_leg', 'knee_dominant'].includes(e.movement_pattern)
              : kind === 'push' ? ['horizontal_push', 'vertical_push'].includes(e.movement_pattern)
              : kind === 'hinge' ? e.movement_pattern === 'hip_hinge' && !isBallisticMovement(e) : e.movement_pattern === pattern)
          // A push-up becomes a horizontal press before an overhead one (two overhead presses on a day otherwise).
          const byPlane = kind === 'push' ? [...latePool].sort((a, b) => (a.movement_pattern === 'horizontal_push' ? 0 : 1) - (b.movement_pattern === 'horizontal_push' ? 0 : 1)) : latePool
          const samePattern = byPlane.find(e => fits(e) && okLate(e.name) && freshFamily(e.name)) ?? byPlane.find(e => fits(e) && okLate(e.name))
          // A hinge with none in her style's pool (a combat-style bodyweight pool's only hinge is the single-leg RDL): the
          // style stage is the one that may relax (it is a preference, never a safety rule); every other stage still runs.
          const offStyle = !fromList && !samePattern && kind === 'hinge'
            ? getConstrainedPool(profile, [], { skipStyle: true }).find(e => fits(e) && !PREGNANCY_LATE_EXCLUDED.has(e.name) && !pregnancyExclusionLate({ name: e.name })
              && !usedNamesThisDay.has(e.name) && !day.exercises.some((other, j) => j !== exIdx && other.name === e.name))
            : undefined
          rotated = fromList ?? samePattern?.name ?? offStyle?.name ?? rotatedPlain
          // Nothing both rules allow (a bodyweight kit has no upright press): the slot comes out for the block, never a
          // head-down or face-down move kept because nothing else fits. Removed below, once the slot map is read.
          if (rotated === rotatedPlain) lateDrops.add(`${dayIdx}:${exIdx}`)
        }
        usedNamesThisDay.add(rotated)
        // THE PROXY ABOVE IS ONLY GOOD UNTIL A SLOT HAS ROTATED. One substitution_group can hold several families
        // ('tricep_extension' holds pushdowns, kickbacks and overhead work), so a slot can rotate into a family
        // another slot's OLD name did not have. Later slots see what earlier ones actually became (3 Nov 2026: a
        // rope and a straight-bar pushdown on one day, once the machine pack widened that group).
        const rotatedEntry = findEntry(rotated)
        if (rotatedEntry) dayFamiliesByIndex[exIdx] = getMovementFamily(rotatedEntry)
        if (rotated === ex.name) return stepNote ? { ...ex, selection_note: stepNote } : { ...ex, name: rotated }
        // A MAIN LIFT'S VARIATION keeps the main slot's own prescription (its reps, sets and rest: the block's main-lift
        // work), with its own identity and a line saying why; its weight is priced fresh for the new lift (its own
        // estimate, and on the card a find-your-weight session, as any lift he has not done).
        if (baseTiers[exIdx] === 'main' && rotated === planned) {
          const v = findEntry(rotated)
          return { ...ex, id: v?.id ?? getExerciseId(rotated), name: rotated, ramp_up: carryRampUp(ex.ramp_up, ex.name, rotated, v), selection_note: variationNote(rotated, ex.name) }
        }
        // A rotation can land on an exercise with a different prescription
        // TYPE, not just a different name — same substitution_group/tier is
        // no guarantee (Farmer Squat Hold, a time-based hold, shares the
        // 'carry' group/tier with Farmer's Walk, a distance-based walk).
        // Re-derive reps from the NEW exercise's own prescription_type
        // rather than carrying over the old exercise's format, which is
        // exactly how an isometric hold ended up prescribed in meters.
        const newEntry = findEntry(rotated)
        const reps = newEntry ? assignSetsRepsFromConfig(newEntry, styleConfig, expConfig, policy, profile.session_duration_preference).reps : ex.reps
        // The rotated slot is a different movement — its logging identity must
        // follow (a stale id would thread the old lift's history into the new
        // one's ghosts/progression).
        return {
          ...ex,
          id: newEntry?.id ?? getExerciseId(rotated),
          name: rotated,
          reps,
          ramp_up: carryRampUp(ex.ramp_up, ex.name, rotated, newEntry),
          // Block-boundary rotation changes WHICH exercise this slot holds —
          // ex.selection_note (if any) explained the ORIGINAL exercise's win
          // at week-1 generation and says nothing true about `rotated`. Same
          // stale-identity bug as substituteFloorClampedIsolation/
          // rebuildExerciseForSwap.
          selection_note: stepNote,
          ...(rotated !== planned && newEntry ? { tier: mapTier(newEntry.mechanics_tier) } : {}),
          // (An easier version in the main lift's place keeps the main lift's sets through every later trim: slotRole.)
          ...(rotated !== planned && newEntry && isMainRole(planned) && getVolumeRole(newEntry) !== 'main' ? { in_main_place: true as const } : {}),
        }
      })
      for (const e of exercises) weekSoFar.add(e.name)
      return { ...day, exercises }
    })
    lastBlockNames = rotatedBlockDays.map(d => d.exercises.map(e => e.name))

    // Cross-block cause of the trim-magnitude bug: this base structure was
    // only ever validated against neutral (unperiodized) rest at generation
    // time. Sized here, once per block, against THIS block's own real
    // rest_adjust_seconds — not a forecast, since this block's real number
    // is already known — so trimWeekRestForBudget below goes back to being
    // the rare last-resort nudge it was designed as, not the mechanism
    // carrying the whole mesocycle every week.
    // A REQUIRED SLOT STAYS REQUIRED WHEN ITS LIFT ROTATES (21 Nov 2026). Protection was by NAME, so the variation a new
    // block rotated in was unprotected and the time trim took it: the trunk work added for "twice a week" vanished in
    // 960 of 24,576 weeks, all at a block boundary. The rotation is one-for-one per slot, so the slot carries it over.
    const blockRequired = new Set(requiredNames)
    baseWeek.forEach((day, dayIdx) => day.exercises.forEach((ex, exIdx) => {
      const rotatedName = rotatedBlockDays[dayIdx]?.exercises[exIdx]?.name
      if (requiredNames.has(ex.name) && rotatedName) blockRequired.add(rotatedName)
    }))
    const lateKept = lateDrops.size === 0 ? rotatedBlockDays : rotatedBlockDays.map((d, dayIdx) => ({ ...d, exercises: d.exercises.filter((_, exIdx) => !lateDrops.has(`${dayIdx}:${exIdx}`)) }))
    // A THIN CHEST WEEK KEEPS ITS CHEST WORK (22 Nov 2026, the persona audit's C17; CSCS, mine): every week under four
    // chest sets held exactly one chest exercise, and in 75 of 128 such plans the template had a second press the time
    // trim took (it guards the last of a pattern on a DAY, not in the week). With two or fewer chest exercises in the
    // week, they are required work, so the trim takes triceps or shoulder isolation first.
    {
      const chest = lateKept.flatMap(d => d.exercises.filter(e => { const x = findEntry(e.name); return !!x && x.mechanics_tier !== 'primer' && (x.movement_pattern === 'horizontal_push' || (x.movement_pattern as string) === 'isolation_chest') }).map(e => e.name))
      if (new Set(chest).size <= 2) for (const n of chest) blockRequired.add(n)
    }
    const blockDays = sheet ? rotatedBlockDays : sizeBlockToRestBudget(lateKept, phaseConfig.rest_adjust_seconds, totalBudgetSeconds, blockRequired, policy, trimLog)

    // Double progression's within-block memory: each exercise's week-1
    // ("baseline") load, keyed by [dayIndex][exerciseIndex] — weeks 2-3 are
    // that SAME number plus fixed increments, not independently re-estimated,
    // and the deload is a fraction of week 3. Reset every block since a new
    // block means a new baseline (and possibly a rotated variation).
    const blockBaselineKg: (number | null)[][] = blockDays.map(day => day.exercises.map(() => null))
    // Week 3's ACTUAL resolved load — tracked separately from the baseline
    // because a 'reps' or 'maintain' progressionEmphasis exercise never gets
    // a forced baseline+increment number, so week 3's real weight can't be
    // derived from the baseline formula. The deload always backs off from
    // whatever week 3 actually ended up being, regardless of emphasis.
    const blockWeek3Kg: (number | null)[][] = blockDays.map(day => day.exercises.map(() => null))

    // WHICH EXERCISE each of those numbers belongs to.
    //
    // Both trackers above are indexed by [dayIndex][exerciseIndex] — slot
    // POSITION — but an accessory's variation rotates on a two-week
    // sub-cycle WITHIN the block. So from week 3 the slot can hold a
    // different exercise than the one whose baseline is sitting in it, and
    // weeks 3-4 were being built from a stranger's number.
    //
    // This file already states the rule ("a capped or broken anchor must
    // never propagate through a rotation") and implemented it as a 25%
    // divergence backstop, which turns out to be porous in both directions:
    // its comparison is exclusive, so a value at exactly 125% of a fresh
    // estimate passes, and plate rounding then rounds that value UP after
    // the check. Traced live: a 50kg advanced female carried a 5kg Cable
    // Lateral Raises baseline into Lateral Raises, passed the backstop at
    // exactly 5 vs a 5.0 limit, and rounded to 6kg — 150% of a fresh
    // estimate for the exercise actually in the slot.
    //
    // Name-keying removes the cause rather than bounding the symptom: a slot
    // whose exercise changed simply has no baseline, and weeks 2-3 fall
    // through to a fresh estimate for the exercise that is really there.
    // Exactly the treatment lastUnverifiedLoadingWeekKg needed for the same
    // reason, one tracker over.
    const blockBaselineName: (string | null)[][] = blockDays.map(day => day.exercises.map(() => null))
    const blockWeek3Name: (string | null)[][] = blockDays.map(day => day.exercises.map(() => null))
    const baselineForSlot = (dayIdx: number, exIdx: number, name: string): number | null =>
      blockBaselineName[dayIdx][exIdx] === name ? blockBaselineKg[dayIdx][exIdx] : null
    const week3ForSlot = (dayIdx: number, exIdx: number, name: string): number | null =>
      blockWeek3Name[dayIdx][exIdx] === name ? blockWeek3Kg[dayIdx][exIdx] : null
    // THE SLOT'S LAST LOADING WEEK IN THIS BLOCK, AS PRINTED (pinHeldWeek; the lead's review of W3, item 6, 19 Dec 2026):
    // a stated week the cap holds repeats the week before exactly.
    const blockPrevWeek: ({ name: string; kg: number } | null)[][] = blockDays.map(day => day.exercises.map(() => null))
    const prevWeekKgForSlot = (dayIdx: number, exIdx: number, name: string): number | null => {
      const p = blockPrevWeek[dayIdx]?.[exIdx]
      return p && p.name === name ? p.kg : null
    }

    // Rotation tier per (day, exercise) — fixed for the whole block; only an
    // accessory's specific variation moves within it (see fortnightOffset).
    const rotationTiers: RotationTier[][] = blockDays.map(day => classifyRotationTiers(day.exercises))

    // Periodization's phase/goal/recovery volume multipliers can shrink a
    // LOADING week well below the duration the base plan's exercise
    // SELECTION was originally time-fit for — stageTimeCap (STAGE 5) only
    // ever runs once, on the unperiodized base plan, and periodization
    // purely scales sets down from there with nothing to refill the freed
    // time. A user who asked for 45-60min sessions could otherwise get a
    // 20-30min week 1 despite it not even being a deload. Sized once per
    // block from week 1's structure and applied flatly across weeks 1-3 (not
    // deload — a shorter recovery week is intentional) so "sets stay flat
    // within a block" still holds.
    const blockExtraSets: number[][] = sheet ? [] : computeDurationTopUp(blockDays, rotationTiers, profile, policy, recoverySetMultiplier, phaseConfig)

    for (let w = 1; w <= 4; w++) {
      weekCounter++
      const isDeload = w === 4
      // Which (day, exercise) slots this week are eligible to feed
      // lastUnverifiedLoadingWeekKg — populated during the exercises.map
      // below, consumed AFTER enforceLoadCoherence runs (see the tracker
      // write-back after that call): the coherence pass can independently
      // clamp a slot down some weeks and not others (its ceiling depends on
      // sibling exercises in the same coherence group, which move on their
      // own schedule), so the step-cap must anchor to whatever was actually
      // DISPLAYED last week, not the pre-coherence estimate — otherwise a
      // week whose clamp happens to release produces a jump larger than one
      // step even though the pre-coherence number was correctly capped.
      const unverifiedLoadingFlags: boolean[][] = blockDays.map(day => day.exercises.map(() => false))

      // The very first week of the whole mesocycle, for a trainee who told
      // onboarding they don't know their numbers — not repeated per block,
      // since calibration is a one-time "find the weight" exercise, not a
      // recurring one.
      const isCalibrationWeek = weekCounter === 1 && !canSkipCalibration

      // THE CALIBRATION RAMP (calibration-ramp.ts, Builder B5g, 12 Dec 2026; the rulebook's T8): on the testing week each
      // day's main lift (one per pattern) builds up in the session to a target set at the testing week's price (D1, 21 Dec), and at
      // every later block start to a short ramp from the carried estimate (his 12 Dec "Go with the build-up in the
      // session"). The exclusions are calibration-ramp.ts's, decided once; an excluded lift keeps the testing week.
      const rampKind: CalibrationRampKind | null = isCalibrationWeek ? 'first' : w === 1 && blockIndex > 0 ? 'block' : null
      const rampLevelFor = (entry: ExerciseEntry | undefined): 'full' | 'light' | null => {
        const verdict = rampExclusion({
          entry, isMain: true, loaded: !!entry && isExternallyLoaded(entry), isDeload, layoffEases: false,
          knownLift: !!entry && hasKnownWorkingWeight(categorize(entry), knownWorkingWeights), lifter: rampLifter,
        })
        return verdict == null ? 'full' : verdict === 'light' ? 'light' : null
      }

      // Each lift's NATURAL load this week — what the ramp resolved to before
      // any rep bump or pin. Recorded even when the displayed weight is
      // pinned, because this is the value next week's "has it moved yet?"
      // probe compares against, and that question has to stay honest about the
      // underlying prescription rather than about a number we held ourselves.
      const thisWeekPreCoherenceKg = new Map<string, number>()
      // The rep bump already decided for a lift THIS week. A lift can hold two
      // slots in a week, and the streak is keyed by name, so without this the
      // second slot incremented the streak a second time and came out one rep
      // above the first — the same exercise, the same weight, "4-6" on Monday
      // and "5-7" on Thursday. Measured: lift-weeks showing more than one rep
      // range at the same weight went from 19 to 108 before this was fixed.
      // The WEIGHT already settled for a lift THIS week, keyed by the whole
      // prescription (name|sets|reps|intensity), not just the name.
      //
      // Third memo of exactly this shape, and the one that was missing. The
      // comment above describes the rep version of this bug — "the same
      // exercise, the same weight, '4-6' on Monday and '5-7' on Thursday" —
      // and carryStepDecidedThisWeek is the carry-distance version. Weight had
      // none, so a lift holding two slots in a week re-derived independently
      // in the second and could land an increment out: MEASURED at 202 of
      // 1,536 lift-weeks across the 4x4x4 sweep, e.g. Calf Raises 3x15-20 at
      // RPE 6-7 prescribed 12.5kg on one day and 20kg on another IN THE SAME
      // WEEK. The audit saw only the 2 of those that happened to coincide
      // with a slot changing hands, which is why it reads as a rotation bug.
      //
      // Keyed on the prescription because two slots of the same lift at
      // DIFFERENT sets/reps/RPE legitimately differ (heavier for lower reps);
      // only identical work must agree. Measured: of 203 same-lift
      // different-weight lift-weeks, 202 are identical work — so this key
      // costs one legitimate case and catches everything else.
      const weightDecidedThisWeek = new Map<string, number>()
      // L1 (the lead's review of 3d32785): which lifts each day priced at the ESTIMATE as a testing-week ramp, by day name.
      const rampPricedByDay = new Map<string, Set<string>>()
      const frozenBumpDecidedThisWeek = new Map<string, number>()
      // ...and what that decision WAS, so a second slot of the same lift
      // reports the same outcome rather than 'bought' for a bump it copied.
      const frozenBumpOutcomeThisWeek = new Map<string, NonNullable<Exercise['rep_bump']>>()
      // The reps a lift SHOWS are decided once per lift per week.
      //
      // Not the same thing as memoising the bump size, which was already done
      // and was not enough. Whether a lift reads as frozen is resolved per
      // SLOT, from that slot's own pre-coherence figure, and two slots of one
      // lift can disagree even when the shipped weight is identical — so the
      // dissenting slot never entered the frozen branch at all and never read
      // the bump memo. Observed directly: Backpack Row, week 11, Monday
      // 16-18 @20 / Tuesday 14-16 @20 / Thursday 16-18 @20 — same weight,
      // same sets, same RPE, one rep bracket apart.
      //
      // MEASURED, THE OBVIOUS FIX MAKES IT WORSE. Memoising the frozen
      // VERDICT (first slot decides, rest follow) took the count from 22 to
      // 37: forcing a later slot into the frozen branch buys reps for lifts
      // whose own figure genuinely moved. So this memoises the OUTCOME — the
      // rep string a trainee reads — and leaves every load decision exactly
      // where it was.
      const repsShownThisWeek = new Map<string, string>()
      // Carry twin of the line above, and per-WEEK for the same reason: one
      // carry can hold two slots in a week and both must show the same
      // distance.
      const carryStepDecidedThisWeek = new Map<string, number>()

      const days: WorkoutDay[] = blockDays.map((day, dayIdx) => {
        // The day's PROMOTED anchor, decided once per day. Undefined whenever
        // the day already has a real tier-1 — those keep the existing floor
        // and nothing here touches them.
        //
        // Read from the day's BASE names, before the weekly accessory
        // rotation below picks substitutes. That is sound because rotation is
        // within-tier (an accessory is only ever replaced by an accessory),
        // so the RANK the anchor is chosen on cannot change — only the name.
        const promotedAnchor = dayAnchorExercise(day.exercises)
        // The testing week's ramp lifts on this day (their price is the testing week's, D1; the set names their rows).
        const firstRampSlots = rampKind === 'first'
          ? new Set(rampMainSlots(day.exercises).filter(i => rampLevelFor(getExerciseEntry(day.exercises[i].name)) === 'full'))
          : null
        const exercises: Exercise[] = day.exercises.map((ex, exIdx) => {
          // THE SAME EXERCISE ALL BLOCK (his question 16 Nov 2026, with Gemini's answer; docs/plans/exercise-consistency.md;
          // CSCS: progress is read off the same movement four times, and a lift first met in week 3 of 4 gets two
          // sessions before the block ends). Every slot keeps the block's exercise for all four weeks, the deload
          // included; accessories move on at the next block instead. It replaced a weekly accessory rotation (week 3
          // for most goals, every week for functional) that nothing of his had asked for.
          const weeklyName = ex.name
          const row = sheet ? sheet.row(blockIndex, day.day, ex.name) ?? null : null
          const dbEntry = getExerciseEntry(weeklyName)
          const isPrimer = dbEntry?.mechanics_tier === 'primer'
          const category = dbEntry ? categorize(dbEntry) : null
          // Same re-derivation as the block-level rotation above — a weekly
          // accessory sub-rotation can also land on a different prescription
          // TYPE (same substitution_group/tier is no guarantee of matching
          // units), so the base reps text is recomputed from the new
          // exercise rather than inherited from the old one.
          const baseReps = weeklyName !== ex.name && dbEntry && !isPrimer
            ? assignSetsRepsFromConfig(dbEntry, styleConfig, expConfig, policy, profile.session_duration_preference).reps
            : ex.reps

          // A deload normally backs off by dropping the WEIGHT (70% of week
          // 3). When week 3 was already resolving near the equipment floor
          // (empty bar, lightest dumbbell pair), 70% of it rounds straight
          // back up to that same floor — there is nowhere lower for the
          // number to go. Detected here, before `sets` is computed, so the
          // recovery reduction that weight can no longer provide gets pushed
          // into volume instead.
          const isLoadedNonPrimer = !!dbEntry && !isPrimer && isExternallyLoaded(dbEntry)
          const equipmentFloor = isLoadedNonPrimer ? getEquipmentFloorKg(dbEntry!) : null
          const week3KgForFloorCheck = isDeload && dbEntry ? week3ForSlot(dayIdx, exIdx, dbEntry.name) : null
          const deloadAtFloor =
            isDeload && equipmentFloor != null && week3KgForFloorCheck != null &&
            week3KgForFloorCheck * DELOAD_LOAD_FRACTION < equipmentFloor

          // Sets stay near-constant across the three loading weeks of a
          // block — load is the progression lever below, not set count. The
          // deload is the one week that deliberately drops both. The goal's
          // set-volume multiplier scales the whole block up or down (e.g.
          // fat_loss/conditioning run lighter than hypertrophy), and
          // recovery_capacity scales it again on top (low recovery trains
          // at 75% the volume of high, all else equal) — before the phase
          // and deload multipliers apply.
          const goalAdjustedBaseSets = ex.sets * policy.setVolumeMultiplier * recoverySetMultiplier
          const standardDeloadSets = Math.max(2, Math.round(goalAdjustedBaseSets * 0.5))
          // Bar-floor deload: weight can't drop, so cut sets further than a
          // normal deload (0.5x -> 0.25x), respecting the 2-set floor. If
          // that floor was ALREADY hit at the standard 0.5x cut, there's no
          // more room in sets either — the rep target absorbs the rest of
          // the reduction instead (see repShift below).
          const floorDeloadSets = Math.max(2, Math.round(goalAdjustedBaseSets * 0.25))

          // Main >= accessory >= isolation, every loading week. Deload is
          // exempt — its whole point is going below these ranges — but every
          // non-deload set count is clamped to its role's floor/ceiling
          // (see getRoleSetFloor/Ceiling) regardless of what the goal/phase/
          // recovery multiplier chain above computed, so a beginner's
          // anatomical-adaptation week can no longer crush a main lift to 2
          // sets while duration top-up inflates an accessory to 7.
          const roleEntry = findEntry(standsFor.get(`${dayIdx}|${weeklyName}`) ?? '') ?? dbEntry
          const volumeRole = roleEntry ? getVolumeRole(roleEntry) : null
          // Steady-state cardio is exempt from every path below — one
          // continuous block has no "rounds" for a volume-role floor to
          // apply to. Without this, the 'conditioning' role's 4-round
          // floor (genuinely correct for real interval work) was instead
          // forcing Elliptical's single block up to 4 sets — caught live
          // when the new minute-based cardio reservation (below, in
          // selectExercisesForTrack) kept coming out 2-3x over its own
          // budget: the estimate used at selection time correctly assumed
          // 1 set, but the per-week sets computation was unconditionally
          // overriding it to 4 for every exercise, cardio included.
          // What a LOADING week of this block gives this slot. Hoisted out of
          // the expression below because the deload needs to compare against
          // it: "did cutting sets actually buy anything this week?" cannot be
          // answered by looking at the deload formula alone.
          // + the once-per-block duration top-up (see computeDurationTopUp) —
          // a fixed per-slot amount, so this holds sets flat across weeks 1-3
          // despite being duration-driven.
          const loadingWeekSets = clampToVolumeRole(
            Math.max(loadingSetFloor(roleEntry, profile), Math.round(goalAdjustedBaseSets * phaseConfig.sets_multiplier)) + (blockExtraSets[dayIdx]?.[exIdx] ?? 0),
            volumeRole,
            (profile.session_duration_preference || '45-60') === '90+',
          )
          const deloadSets = deloadAtFloor ? floorDeloadSets : standardDeloadSets

          /**
           * THE LOAD LEVER IS NOT AVAILABLE TO EVERY EXERCISE, and the deload
           * used to assume it was.
           *
           * A deload's default move is to drop the weight ~30% and let the reps
           * ease UP (+2) — "lighter bar, comfortable reps". That is right for a
           * loaded lift and meaningless for a press-up: there is no weight to
           * take off, so the +2 is the only thing that changes and the
           * "recovery week" comes back HARDER than the week before it.
           *
           * MEASURED 18 Sep 2026, 9,216 profiles x 16 weeks: 252 of 36,864
           * blocks ran a deload lighter in NOTHING — not sets, not load, not
           * reps. They cluster almost perfectly: bodyweight equipment, low
           * recovery. No load to shed; low recovery already scales base sets
           * down so `Math.max(2, ...)` binds on the loading weeks too and sets
           * have nowhere to go; and the rep cut that exists for exactly this
           * situation was gated on `deloadAtFloor`, which needs an equipment
           * floor and so can never be true for a bodyweight movement.
           *
           * The branch was written for a loaded lift at the bar's floor and
           * never generalised to the other case with the same problem. Same
           * recorded shape as the rest-floor and one-main-lift bugs: a rule
           * that holds at the site it was written for and nowhere else.
           */
          const deloadLoadLeverDead = isDeload && dbEntry
            ? deloadAtFloor || !isExternallyLoaded(dbEntry)
            : false
          // And reps only take the reduction OUTRIGHT when sets gave nothing.
          // Compared against the loading week rather than against the other
          // deload formula, which is what the old proxy did.
          const deloadNeedsRepCut = deloadLoadLeverDead && deloadSets >= loadingWeekSets

          const sets = BLUEPRINTS_IN_BUILD && row ? (isDeload ? lightSets(row) : row.sets)
            : dbEntry?.prescription_type === 'steady_state'
            ? 1
            : isDeload
              ? deloadSets
              : loadingWeekSets

          // No externally loaded weight to ramp (true bodyweight movement, or
          // one prescribeLoad can't categorize) — progress these via reps
          // regardless of the goal's progressionEmphasis, since there's no
          // weight for that setting to apply to. Loaded exercises follow the
          // goal: 'reps' AND 'maintain' both ramp the rep target — 'maintain'
          // previously ramped neither reps nor load, which is how a plan
          // ended up with three visually identical weeks distinguishable
          // only by an RPE label (a direct LLM coach review finding: "same
          // bar, same reps, 'now it's harder' is not a plan"). Only 'load'
          // emphasis holds reps flat, since load itself is that goal's lever.
          //
          // BOTH halves of the first sentence, not one. For months this tested
          // only the equipment tag, so an exercise tagged loaded whose pattern
          // categorize() deliberately gives no anchor (core: a medicine-ball
          // Russian Twist, Cable Woodchops) was treated as a weight exercise
          // with no weight — no kg to step, and excluded from the rep ramp
          // because its tag said the bar was the lever. Under a load-emphasis
          // goal that left it with NOTHING that could move: 404 of 404 such
          // loading transitions frozen in test-frozen-weeks §6, and 39% of
          // every frozen pair across the 9,216-plan quality grid.
          // docs/plans/tagged-loaded-but-nothing-to-lift.md.
          const isBodyweight = !!dbEntry && !isPrimer && (!isExternallyLoaded(dbEntry) || category == null)
          // What the frozen-load rep bump decided this week, written onto the
          // exercise so a frozen pair can be told apart by cause (see
          // Exercise.rep_bump). Declared here, at the slot's scope, because
          // the bump block that sets it and the assignment that reads it are
          // different branches of it.
          let repBump: Exercise['rep_bump']
          /** The carry twin, same scope and same reason — see Exercise.distance_bump. */
          let distanceBump: Exercise['distance_bump']
          // The hold on this slot's NATURAL prescription. Captured before the
          // bump block, because buying a rep re-prescribes through the forced
          // path and that prescription reports no hold of its own — which is
          // how a bar pinned at the standards ceiling was being labelled as
          // held by nothing on every week the bump succeeded.
          let naturalHold: Exercise['load_hold']
          // A loaded carry's "reps" field is a fixed distance ('40m') —
          // shiftReps deliberately never touches it (distance is the wrong
          // lever for a carry). For a 'reps'/'maintain'-emphasis goal that
          // would otherwise leave BOTH load and distance frozen every week
          // — a carry has no progression lever at all under those goals
          // unless load is the one that moves instead, same reasoning as
          // bodyweight always ramping reps regardless of goal.
          const isCarry = dbEntry?.prescription_type === 'distance_load'
          // The day's flagship lift — tier1_compound ONLY (mapTier() maps
          // this 1:1 to the tier_1_primary slot; tier2_compound is
          // secondary/accessory work like Dumbbell Rows, Arnold Press, or
          // the single_leg_dumbbell family, NOT the day's main lift) —
          // always progresses by weight, independent of the goal's
          // progressionEmphasis. 'reps'/'maintain' goals previously held it
          // dead flat for the entire block — a review round converged hard
          // on this ("Bench is 45kg in Week 1 and 45kg in Week 3... the app
          // promised a ramp and it never ramps", repeated near-verbatim
          // across every conditioning/functional profile) even with a coach
          // note explaining the design. No real coach leaves the actual
          // squat/bench/deadlift/OHP number untouched for three straight
          // weeks regardless of program philosophy. An earlier version of
          // this override also included tier2_compound, which caught
          // secondary/accessory slots (Arnold Press, DB Rows, split squats)
          // and produced a NEW review finding — "50-67% two-week jumps on
          // curls and tricep extensions" — by forcing full main-lift-style
          // ramping onto accessory work that should have stayed on the
          // goal's own (usually gentler, reps-led) accessory progression.
          // Accessories are exactly where a goal's "variety over load" or
          // "reps not weight" identity belongs, so only the true main lift
          // is exempted from policy below.
          const isMainCompound = !!dbEntry && dbEntry.mechanics_tier === 'tier1_compound'
          // The rep floor every shift below clamps to: the experience floor,
          // raised to the phase's main-lift floor when this IS the main lift
          // (hypertrophy: 6 — Ashley's ruling of 2 Sep 2026 on "Deadlifts
          // 3x3-5" under a heading promising moderate loads and higher volume;
          // see main_lift_rep_floor in periodization.ts). ONE value, used by
          // all three shiftReps calls in this iteration. The frozen-load rep
          // bump re-derives its range from the same base, and if it clamped to
          // a lower floor than the week's own reps did, it could hand back
          // 4-6 as the "bumped" version of 6-8 and replace it.
          const repFloor = Math.max(repFloorFor(expConfig.min_reps, phaseConfig, isMainCompound, healthRepFloor(profile)),
            dbEntry?.movement_pattern === 'core' ? CORE_REP_FLOOR : 0)
          // A LOADED COMPOUND PROGRESSES BY LOAD WHATEVER THE GOAL (17 Dec 2026, docs/plans/weekly-progression.md, CSCS,
          // mine): a goal that climbs reps or holds steady ('reps', 'maintain') does so on its isolation work; a row or a
          // press with a real step to take goes up a step a week, its reps held. Reps first only where the step is big.
          const isLoadedCompound = !!dbEntry && (dbEntry.mechanics_tier === 'tier1_compound' || dbEntry.mechanics_tier === 'tier2_compound')
          const rampLoadCandidate = !isBodyweight && (policy.progressionEmphasis === 'load' || isCarry || isMainCompound || isLoadedCompound)

          // A percentage-sized step snapped to the loading mode's real
          // granularity (see getLoadIncrementKg) can still be a large
          // percentage on a LIGHT baseline — the minimum real dumbbell notch
          // is 2kg/hand, which is 33% of a 6kg curl no matter how gently the
          // target rate is set. Carries are exempt: a carry's only lever is
          // load (distance is fixed, and shiftReps deliberately never
          // touches it), so there's nothing to fall back to. When the step
          // is unaffordable, hold load flat this block and ramp reps
          // instead — the load catches up once the baseline itself has
          // grown enough to afford a real step (this can legitimately take
          // a whole block or more on light isolation work; that's correct,
          // not a bug).
          let loadStepUnaffordable = false
          if (rampLoadCandidate && !isCarry && dbEntry) {
            const affordabilityBaseline = baselineForSlot(dayIdx, exIdx, dbEntry.name)
            if (affordabilityBaseline != null && affordabilityBaseline > 0) {
              // ONE REAL STEP AGAINST THE SMALL-LOAD LINE (17 Dec 2026): the implement's smallest step against the card's 8%
              // (12% for a main lift, smallLoadStepShare; it was the percentage step against 12%). Over it, reps first; at
              // or under it, the weight goes up and the reps hold.
              loadStepUnaffordable = smallestStepKg(dbEntry) / affordabilityBaseline > smallLoadStepShare(dbEntry)
            }
          }
          const rampLoad = rampLoadCandidate && !loadStepUnaffordable
          const rampReps = (isBodyweight || loadStepUnaffordable || ((policy.progressionEmphasis === 'reps' || policy.progressionEmphasis === 'maintain') && !isMainCompound && !isLoadedCompound)) && !isCarry
          // A LOADED LIFT'S RANGE ENDS ITS BLOCK AT 20 REPS OR FEWER (loadedRepCeilingCut, above): the phase's range is
          // lowered before the ramp and before the weight is priced, and the lift keeps whichever lever it had. Forcing
          // a lowered lift to climb reps at one weight was built and measured too (60 plans): it changed nothing for the
          // ceiling and repeated 6 to 18 more week-pairs, so it is not here.
          const repCeilingCut = !!dbEntry && resistanceCanRise(dbEntry) && !isPrimer && !isCarry && (dbEntry.prescription_type ?? 'reps') === 'reps'
            ? loadedRepCeilingCut(shiftReps(baseReps, phaseConfig.rep_shift, repFloor))
            : 0
          // THE PHASE'S RANGE FIRST, THEN THE RAMP CLIMBS FROM IT — and the
          // frozen-load bump, further down, climbs from the week's own range.
          // A floor (the experience floor, or a phase's main-lift floor) is
          // a MINIMUM, not a value: applying one combined shift and clamping
          // once looked the same and was the same whenever no floor bound,
          // but the moment one did, the clamp swallowed the ramp — a beginner's
          // 8-10 under a strength block's -3 read 8-10 in weeks 1, 2 and 3;
          // a novice's capped bar could never buy a rep. Ashley's ruling,
          // 2 Sep 2026, with the cost stated (a beginner's third block reads
          // 8-10 up to 11-13, a novice's capped-bar weeks up to 9-11): reps
          // climb when the weight cannot. This is her earlier "buy a rep with
          // the week" applied where the arithmetic had been blocking it; the
          // beginner's block is renamed alongside so the heading stays true.
          // docs/plans/consolidation-and-the-capped-bar.md.
          const phaseRepShift = isDeload
            ? (deloadLoadLeverDead
                // No weight to take off — at the bar's floor, or an exercise
                // that never carried one. Reps carry the recovery reduction
                // instead of the usual +2 "back off" bump, which would
                // INCREASE the work here, the opposite of the point. If sets
                // also gave nothing, reps drop outright rather than hold flat.
                ? (deloadNeedsRepCut ? phaseConfig.rep_shift - 2 : phaseConfig.rep_shift)
                : phaseConfig.rep_shift + 2)
            : phaseConfig.rep_shift
          // The rep ceiling's cut (above) comes off the phase's range before the ramp and before the weight is priced.
          const rampSteps = !isDeload && rampReps ? w - 1 : 0
          // (A deload eases reps up by two from the lowered range, which is three under the ceiling at most.)
          const phaseReps = shiftReps(baseReps, phaseRepShift - repCeilingCut, repFloor)
          const restShift = isDeload ? 0 : phaseConfig.rest_adjust_seconds

          // Interval and steady-state cardio don't go through the reps-
          // calibrated repShift/restShift machinery above — see
          // stepIntervalSeconds' own doc comment (periodization.ts) for why
          // phaseConfig.rep_shift is the wrong magnitude for a seconds
          // delta (this is where "33s" came from). Work and rest step
          // together by the same amount, so the ratio between them holds
          // across the block instead of silently drifting as the bout
          // lengthens. Steady-state (Elliptical) has nothing to step at
          // all — a single continuous block holds its duration and its
          // (zero) rest completely flat within a block.
          const parseIntervalSeconds = (s: string): number | null => {
            const m = s.match(/^(\d+)s$/)
            return m ? Number(m[1]) : null
          }
          let reps: string
          let restForWeek: string
          if (BLUEPRINTS_IN_BUILD && row && (!dbEntry || (dbEntry.prescription_type ?? 'reps') === 'reps' || isPrimer || isCarry)) {
            // The written range. Where the weight cannot move, its bottom comes up week by week and its top stays (raiseReps).
            reps = (dbEntry && !isPrimer && ladderReps(profile, dbEntry.name, blockIndex, w, isDeload)) || (isPrimer || isCarry || !dbEntry ? ex.reps : raiseReps(sheetRange(dbEntry, blockIndex, ex.reps, effortLabel(row, 1), row.tier), isDeload || !rampReps ? 0 : w - 1))
            restForWeek = ex.rest
          } else if (dbEntry?.prescription_type === 'intervals') {
            const workBase = parseIntervalSeconds(baseReps)
            const restBase = parseIntervalSeconds(ex.rest)
            reps = workBase != null ? `${stepIntervalSeconds(workBase, w, isDeload)}s` : shiftReps(phaseReps, rampSteps, repFloor)
            restForWeek = restBase != null ? `${stepIntervalSeconds(restBase, w, isDeload)}s` : adjustRest(ex.rest, restShift)
          } else if (dbEntry?.prescription_type === 'steady_state') {
            reps = baseReps
            restForWeek = ex.rest
          } else if (dbEntry?.prescription_type === 'time') {
            // A HOLD STEPS IN SECONDS, NOT IN REPS — see stepHoldSeconds
            // (periodization.ts) for the ruling and its basis. It used to fall
            // through to the branch below and take the phase's rep_shift as a
            // seconds delta, which is where "Plank 3x34-49s" came from.
            // A PRIMER HOLD STAYS AT ITS BASE: a balance hold in the warm-up
            // is preparation, and the app does not progress preparation.
            // (Week 1 of stepHoldSeconds IS the base, so a primer asks for it.)
            reps = stepHoldSeconds(baseReps, isPrimer ? 1 : w, isDeload)
              ?? shiftReps(phaseReps, rampSteps, repFloor)
            restForWeek = row ? ex.rest : adjustRest(ex.rest, restShift)
          } else {
            // MOVEMENT PREP IS NOT PERIODISED: a warm-up drill keeps its base reps in every block and week
            // (movementPrepReps), as a warm-up hold above keeps its base seconds.
            // A PUSH-UP ON HIS LADDER CLIMBS ITS OWN REPS (first-block.ts ladderReps): one thing gets harder at a time.
            reps = isPrimer ? baseReps : (dbEntry && ladderReps(profile, dbEntry.name, blockIndex, w, isDeload)) ?? shiftReps(phaseReps, rampSteps, repFloor)
            restForWeek = adjustRest(ex.rest, restShift)
          }

          // Third and last place the goal's loaded-main-lift rest floor has to
          // hold. The phase's own rest_adjust_seconds is applied AFTER the
          // prescription, so a metabolic block's negative shift took a
          // conditioning squat from 75s to 55s — under the floor, and under
          // the 60s even the trimmer respects. Each of the three paths
          // (prescription, this weekly adjust, trimWeekRestForBudget) sets
          // rest independently, so the floor has to be re-asserted at each;
          // fixing only the first left 288 of 432 loaded main lifts still
          // below it.
          //
          // Not gated on isDeload any more. The loaded floor skipped deloads
          // because a deload deliberately backs OFF, and forcing 90s rest on
          // a light week was reading the goal's density rule as a training
          // rule. The 60s floor is not that: it is "can the trainee finish
          // the next set", which a lighter week does not change. Deloads
          // carry roughly half the sets, so the added rest has slack to come
          // out of — measured, not assumed (see the session-length delta).
          {
            const floor = row ? 0 : mainLiftRestFloor(
              dbEntry,
              isDeload ? undefined : policy,
              // Compared by identity against the day's base row, which is
              // what dayAnchorExercise returned. `ex` is that same object
              // here — the rotation above produces `weeklyName`, a string,
              // and leaves this reference alone.
              ex === promotedAnchor,
            )
            const current = parseRestSeconds(restForWeek)
            // A FLOOR, NEVER A CEILING. `current < floor` is what makes that
            // true: 388 of the measured days already rest at or above 60s on
            // their hardest movement, and promotion must not pull any of them
            // DOWN to the floor. Same one-way rule the stated load ceilings
            // follow — new information may raise a prescription, never cut it.
            if (floor > 0 && current > 0 && current < floor) {
              restForWeek = `${floor}s`
            }
          }

          // AND THE SAME ONE-WAY RULE FOR EVERYTHING THAT IS NOT THE MAIN
          // LIFT — Ashley's ruling, 18 Sep 2026. This was the path that
          // actually produced the 30-second lat pulldown she reported, and it
          // produced it out of two correct decisions: the budget trimmer took
          // a 60s isolation slot down to its 45s floor, and THEN the
          // anatomical-adaptation phase applied its own deliberate -15s. Two
          // floors, each right on its own, spending the same fifteen seconds
          // twice.
          //
          // The floor here is read off the phase-shifted UNBUDGETED
          // prescription, so a phase that genuinely wants short rest keeps it
          // — a metabolic block's -20s still lands a hybrid isolation slot on
          // 40s — while budget pressure can no longer compound with it.
          // Cardio, intervals and steady-state are excluded by
          // unbudgetedRestSeconds returning null: their rest is the bout, not
          // the tier.
          // A SUPERSET PARTNER KEEPS ALTERNATING, AT EVERY LENGTH (20-30 on 15 Nov 2026; every length 25 Nov 2026). Its
          // rest is the literal 'alternate': it rests while its partner works, then shares the partner's rest. This floor
          // read 'alternate' as 20 seconds and raised it to the tier's full rest, so every A2 after the base plan carried
          // a full rest of its own and a superset saved no time (12,960 of 12,960 partners in weeks 2+, measure:superset-
          // rest). The top-up's forecast now costs 'alternate' as the shipped week does, so the time saved goes to work.
          {
            const unbudgeted = unbudgetedRestSeconds(dbEntry, profile.training_style || 'hybrid', restShift)
            const keepsAlternating = restForWeek === 'alternate'
            if (!row && !keepsAlternating && unbudgeted != null && dbEntry && dbEntry.mechanics_tier !== 'tier1_compound' && ex !== promotedAnchor) {
              const floor = restFloorFor(mapTier(dbEntry.mechanics_tier), unbudgeted)
              const current = parseRestSeconds(restForWeek)
              if (floor > 0 && current > 0 && current < floor) {
                restForWeek = `${floor}s`
              }
            }
          }

          // Primers stay submaximal and un-scaled for the same reason as the
          // base plan — a warm-up movement should never carry a working-set
          // RPE or a load that scales with the block.
          // FROM 28 WEEKS PREGNANT, ONE NOTCH LOWER (his ruling 15 Nov 2026, "Ask due date"; CSCS basis in
          // docs/plans/pregnancy-one-switch.md): the week's own date, read against the due date. No due date: as before.
          // THE PLAN'S WEEK, not the block's (21 Nov 2026): `w` is the week inside the block (1-4), so every block's week
          // 1 was dated today and a woman 20 weeks pregnant had RPE 7-8 in weeks 13-15 of the plan, 32-35 weeks along.
          // weekCounter is the week of the plan, counted from today, as the date it will actually be trained.
          const lateWeek = planWeekIsLate(profile, planStart, weekCounter)
          const intensity = isPrimer ? ex.intensity : BLUEPRINTS_IN_BUILD && row && !isDeload ? effortLabel(row, w, Math.min(lateWeek ? LATE_PREGNANCY_SET_RPE_CEILING : 10, healthSetCeiling(profile, !!dbEntry && isLoadedCompoundEntry(dbEntry)) ?? 10)) : resolveTargetRpe(phase, experience, w, isDeload, lateWeek ? LATE_PREGNANCY_SET_RPE_CEILING : healthSetCeiling(profile, !!dbEntry && isLoadedCompoundEntry(dbEntry)))

          let load = null as ReturnType<typeof prescribeLoad> | null
          // Independent of the load branch below — an assistance exercise
          // (today, only Pull-Ups (Assisted)) is bodyweight-classified
          // (isExternallyLoaded false), so it never enters the load branch
          // at all; this is its own, much simpler decrement schedule keyed
          // only on (experience, week-in-block, isDeload). See
          // prescribeAssistance's own doc comment for why it doesn't reuse
          // any of the load engine's baseline-carry/calibration machinery.
          // A NEW BLOCK STARTS WHERE THE LIFT'S LAST ONE ENDED (22 Dec 2026), never back at the level's first number.
          const helpWas = dbEntry?.assistance ? assistanceByLift.get(dbEntry.name) : undefined
          const helpStartKg = helpWas?.block === blockIndex ? helpWas.startKg : helpWas?.lastKg
          const assistance = dbEntry && !isPrimer ? prescribeAssistance(dbEntry, profile, w, isDeload, helpStartKg) : null
          if (assistance && dbEntry) assistanceByLift.set(dbEntry.name, { block: blockIndex, startKg: helpStartKg, lastKg: assistance.assistance_kg })
          if (dbEntry && !isPrimer) {
            const baselineKg = baselineForSlot(dayIdx, exIdx, dbEntry.name)
            const increment = getLoadIncrementKg(dbEntry, category, baselineKg ?? 0)

            // Week 1 sets the baseline through the normal estimate pipeline
            // (bodyweight/known-weight/RPE/first-block/calibration all still
            // apply there). Weeks 2-3 are ALWAYS a forced number derived from
            // that baseline, never a fresh independently RPE-scaled estimate
            // — that re-estimate is exactly what made load swing by 5-10kg
            // week to week for 'reps'/'maintain' goals before this, despite
            // being meant to hold flat. When this goal ramps load, weeks 2-3
            // are baseline plus one/two fixed increments; otherwise ('reps'
            // or 'maintain' emphasis) the weight holds flat at the baseline
            // and only reps/RPE move. Either way, the deload is 65-75% of
            // whatever week 3 actually resolved to.
            //
            // For an accessory that rotates variation mid-block, the
            // baseline number still carries over from week 1's (different)
            // variation — rotateVariation only offers same substitution-
            // group/tier candidates, so the magnitude stays reasonable —
            // but `increment` above is recomputed for whichever variation is
            // actually being lifted this week.
            let forceStartingWeightKg: number | undefined
            let unverifiedPreviousLoadingWeekKg: number | undefined
            let estimateCeiling = true
            let ownHistory = false
            // A NEW BLOCK STARTS FROM THE LAST ONE (blockCarryKg): its first loading week is the lift's best max so far
            // plus a block's gain, at this week's reps and effort. A lift with no history of its own keeps the old road.
            // (Nor a lift he gave us a weight for: that weight prices every block, holdsAtStated.)
            const carriedKg = w === 1 && blockIndex > 0 && !isCalibrationWeek && !isDeload && !isCarry && !holdsAtStated(dbEntry, knownWorkingWeights)
              ? blockCarryKg(dbEntry, blockIndex, reps, intensity)
              : null
            if (carriedKg != null) forceStartingWeightKg = carriedKg
            // A LIFT NEW TO A BLUEPRINT PLAN AGREES WITH THE ONES IT JOINS (newcomerKg).
            else if (sheet && w === 1 && blockIndex > 0 && !isDeload && !isCarry) forceStartingWeightKg = newcomerKg(dbEntry, blockIndex, reps, intensity) ?? undefined
            // Still no verified working weight for this exercise: every
            // loading week after calibration steps from the last loading
            // week's ACTUAL resolved load (not just within block 1 — see
            // UNVERIFIED_RAMP_STEP_KG's doc comment for why the old
            // block-1-only, percentage-of-standards ramp let block 2 week 1
            // snap straight back to the full undamped estimate). Scoped to
            // rampLoad only — a 'reps'/'maintain' accessory that
            // intentionally holds flat at baseline is unaffected; its
            // progression lever is reps, not this.
            const unverifiedForCategory = !hasKnownWorkingWeight(category, knownWorkingWeights)
            if (carriedKg == null && rampLoad && unverifiedForCategory && !isDeload && !isCalibrationWeek) {
              const previousInSlot = sheet ? null : lastUnverifiedLoadingWeekKg[dayIdx][exIdx]
              const previousForThisLift = dbEntry ? lastUnverifiedLoadingWeekKgByLift.get(dbEntry.name) : undefined
              // ITS OWN NUMBER FIRST, as the declaration of
              // lastUnverifiedLoadingWeekKgByLift says ("a lift with its own
              // history uses that instead"). It read min(own, slot) until
              // 21 Nov 2026, so the slot's half could still pull a lift DOWN
              // to a stranger's weight: an advanced man's Push Press was 37.5kg
              // in week 5 and 25kg in week 13, at the same reps, because a
              // 20kg lift had sat in its Friday slot the week before. The
              // per-lift value is already the lowest across that lift's
              // slots, so nothing it guards is lost.
              const slotName = lastUnverifiedLoadingWeekSlotName[dayIdx][exIdx]
              const slotEntry = slotName ? getExerciseEntry(slotName) : undefined
              // Total <-> per side: one arm or leg carries half of what both did.
              const slotPerSide = slotEntry ? isPerSideLoad(slotEntry) : null
              const thisPerSide = dbEntry ? isPerSideLoad(dbEntry) : null
              // ...and through the bar figure (4 Dec 2026): a pair is priced at 0.8 or 0.85 of the bar, so a dumbbell floor
              // press carried onto the barbell one is 2 x per hand / 0.85, never just 2 x per hand.
              // (Never a compound from small work of another movement: blocks hold their exercises in different orders, and a landmine row that landed where a leg
              // curl had stood opened at the curl's 20 kg against 32 the block before. That one is priced as itself. 28 Dec 2026.)
              const stranger = !!slotEntry && !!dbEntry && slotEntry.movement_pattern !== dbEntry.movement_pattern && slotEntry.mechanics_tier === 'tier3_isolation' && dbEntry.mechanics_tier !== 'tier3_isolation'
                && !printedCeilingHolds(dbEntry)
              const inheritedInSlot = stranger ? null : previousInSlot == null || slotPerSide == null || thisPerSide == null || !slotEntry || !dbEntry
                ? previousInSlot
                : previousInSlot * (slotPerSide ? 2 : 1) / pairPriceFactor(slotEntry) * pairPriceFactor(dbEntry) / (thisPerSide ? 2 : 1)
              // (From a day-one stand-in's testing-week price at a new block: no lower than the estimate, standInFloorKg.)
              const floorKg = w === 1 && blockIndex > 0 && dbEntry ? standInFloorKg(slotName, dbEntry, reps) : null
              const previous = previousForThisLift ?? (inheritedInSlot != null && floorKg != null ? Math.max(inheritedInSlot, floorKg) : inheritedInSlot)
              if (previous != null) unverifiedPreviousLoadingWeekKg = previous
              // THE ESTIMATE IS NO LONGER A CEILING on a lift stepping from its OWN last week (Decision 1): one real step
              // every loading week. A lift inherited from the slot (new to him) and a lifter who may not progress freely
              // keep it.
              // A carry keeps it: its lever past the estimate is distance (the frozen-carry walk), never a heavier bag.
              estimateCeiling = previousForThisLift == null || isCarry || printedCeilingHolds(dbEntry)
              ownHistory = previousForThisLift != null && !isCarry
            }
            // A LIFT PRICED FROM A WEIGHT HE STATED AT SETUP (the lead's review, 18 Dec 2026; CSCS, the lead's): a stated set is
            // a claim, not a logged set. The stated number is the estimate; weeks 2-3 step by the printed weekly step
            // (printedWeeklyStepKg, never the raw percentage increment), capped by printedClimbCapKg below like every other
            // road past the estimate.
            const statedClimb = carriedKg == null && unverifiedPreviousLoadingWeekKg == null && baselineKg != null && rampLoad
              && !unverifiedForCategory && (w === 2 || w === 3)
            if (carriedKg == null && unverifiedPreviousLoadingWeekKg == null && baselineKg != null) {
              // (A stated climb's weight is set below by statedClimbKg, once the fresh estimate is in scope.)
              if (statedClimb) {
                forceStartingWeightKg = baselineKg
              } else if (w === 2) {
                forceStartingWeightKg = rampLoad ? baselineKg + increment : baselineKg
              } else if (w === 3) {
                forceStartingWeightKg = rampLoad ? baselineKg + 2 * increment : baselineKg
              }
            }

            // Pre-ship safety patch: a carried-forward baseline assumes the
            // SAME exercise (or a same-magnitude rotation) — but
            // rotateVariation only guarantees same substitution-group/tier,
            // not same real-world load. A review caught a "~56kg per hand"
            // Dumbbell Rows prescription that was really a week-1 Backpack
            // Row's (broken, since-capped) baseline carried forward across
            // a rotation into an unrelated implement — a capped or broken
            // anchor must never propagate through a rotation. Whenever the
            // carried-forward number diverges by more than 25% from what a
            // FRESH, this-week estimate for the exercise ACTUALLY in this
            // slot would produce, discard the carried value and re-derive.
            // A legitimate (non-rotated) ramp only drifts a few percent
            // above a fresh estimate by week 3 (see load-prescription.ts's
            // percentage-based increments), so this is a pure backstop for
            // contamination, not a constraint on normal progression.
            let forcedCapHeld: 'backstop' | 'estimate' | undefined
            if (forceStartingWeightKg != null) {
              const freshReference = prescribeLoad(dbEntry, profile, {
                targetRpeLabel: intensity, isFirstBlock: blockIndex === 0, sets, phase,
                isCalibrationWeek, knownWorkingWeights, repRangeLabel: reps, loadIsProgressing: rampLoad,
              })
              // A BLOCK CARRY IS THE LIFT'S OWN HISTORY, not a stranger's number through a rotation, so the 25% band does not
              // apply to it (it pulled a novice's bench back to the table in block 4, 55 kg to 45 kg). For a lifter whose
              // estimate stays a ceiling, the fresh estimate is the ceiling on the carry too.
              const fresh = freshReference.starting_weight_kg
              if (statedClimb) {
                // ONE DEFINITION OF THE STATED CLIMB (statedClimbKg), the edit roads' too: steps from the stated baseline
                // under the cap over a fresh estimate; a week the cap binds is a hold, rounded down to the plate.
                const holds = printedCeilingHolds(dbEntry)
                if (fresh != null) {
                  const climbed = statedClimbKg(dbEntry, category, baselineKg!, w - 1, fresh, holds, profile, prevWeekKgForSlot(dayIdx, exIdx, dbEntry.name))
                  forceStartingWeightKg = climbed.kg
                  if (climbed.bound) forcedCapHeld = holds ? 'estimate' : 'backstop'
                }
              } else if (carriedKg != null) {
                // The carry is the lift's own (unlogged, at generation) history, so the printed backstop bounds it too:
                // never more than printedBackstopShare above a fresh estimate at this week's reps and effort.
                // A WEEK THE CAP BINDS IS A HOLD (the lead's third review, 18 Dec 2026; CSCS, the lead's): rounded DOWN to the
                // plate (never past the cap) and repeated, weight and reps (prescribeLoad marks it 'ceiling').
                const holds = printedCeilingHolds(dbEntry)
                // (A stand-in's one real step has its own limit, by body weight: a fifth over an estimate of 8 kg is no step.)
                const capped = fresh == null || forceStartingWeightKg === standInStepKg(dbEntry, blockIndex) ? null : capToPlateKg(forceStartingWeightKg, printedClimbCapKg(fresh, holds, profile), loadingMode(dbEntry))
                if (capped?.bound) {
                  forceStartingWeightKg = capped.kg
                  forcedCapHeld = holds ? 'estimate' : 'backstop'
                }
              } else if (fresh != null && forceStartingWeightKg > fresh * 1.25) {
                forceStartingWeightKg = fresh
              }
            }
            if (isDeload) {
              const week3Kg = week3ForSlot(dayIdx, exIdx, dbEntry.name)
              if (week3Kg != null) {
                // At the equipment floor, prescribeLoad's own rounding would
                // clamp 70% right back up to the floor anyway — set it
                // explicitly so the intent ("weight held at the floor,
                // volume did the reducing") is unambiguous rather than an
                // accident of rounding.
                forceStartingWeightKg = deloadAtFloor ? equipmentFloor! : week3Kg * DELOAD_LOAD_FRACTION
              } else if (forceStartingWeightKg == null) {
                // NO WEEK-3 ANCHOR FOR THIS SLOT, AND A DELOAD MUST STILL
                // BACK OFF. The anchor is name-keyed, so a slot whose
                // exercise changed since week 3 has none — and goals that
                // rotate accessories every week (functional's
                // accessoryRotationWeeks) change it in the deload week too.
                // This branch used to fall through to prescribeLoad's fresh
                // estimate at full value: a "recovery week" introducing a
                // lift at a heavier number than the same lift carried the
                // week before on another day. Measured on the quality grid,
                // 6 Sep 2026: 30 deloads heavier than their preceding week,
                // all functional, e.g. Landmine Press 50kg -> 52.5kg. So the
                // no-anchor case takes the same 70% — of the LIFT's own last
                // displayed loading-week number wherever it sat (by name,
                // lastWeekDisplayedKgByLift, which the trainee actually saw
                // and which the unverified ramp may still hold well under the
                // estimate: 30kg in week 3 against a 55kg estimate), and only
                // when the lift was not seen last week at all, of the fresh
                // estimate at this week's own reps and RPE — already the
                // lighter deload target, so if anything that errs light.
                const lastSeenKg = lastWeekDisplayedKgByLift.get(dbEntry.name)?.kg
                if (lastSeenKg != null) {
                  forceStartingWeightKg = lastSeenKg * DELOAD_LOAD_FRACTION
                } else {
                  const fresh = prescribeLoad(dbEntry, profile, {
                    targetRpeLabel: intensity, isFirstBlock: blockIndex === 0, sets, phase,
                    isCalibrationWeek, knownWorkingWeights, repRangeLabel: reps, loadIsProgressing: rampLoad,
                  })
                  if (fresh.starting_weight_kg != null) forceStartingWeightKg = fresh.starting_weight_kg * DELOAD_LOAD_FRACTION
                }
              }
            }


            // A RAMP LIFT IS PRICED AT THE TESTING WEEK'S DISCOUNT, like every other testing-week lift (Builder D1, 21 Dec
            // 2026; it was the undiscounted estimate): the build-up in the session and set 1's answer take it up from there.
            const rampPriced = !!firstRampSlots?.has(exIdx)
            if (rampPriced) rampPricedByDay.set(day.day, (rampPricedByDay.get(day.day) ?? new Set()).add(dbEntry.name))
            load = prescribeLoad(dbEntry, profile, {
              targetRpeLabel: intensity,
              isFirstBlock: blockIndex === 0,
              sets,
              phase,
              isCalibrationWeek,
              ...(rampPriced ? { calibrationRamp: true } : {}),
              knownWorkingWeights,
              forceStartingWeightKg,
              // (A deload's 70% of a held week is not itself held: it backs off from it.)
              ...(forcedCapHeld && !isDeload ? { forcedCapHeld } : {}),
              unverifiedPreviousLoadingWeekKg,
              estimateCeiling,
              ownHistory,
              repRangeLabel: reps,
              loadIsProgressing: rampLoad,
            })

            // ---- The weight didn't move: buy a rep with it. ----------------
            //
            // OBSERVE FIRST, THEN PIN. The load above was resolved with BASE
            // reps and no pin, which makes it an honest probe of the
            // underlying prescription: "would this lift's weight have moved
            // on its own this week?" Only if the answer is no does anything
            // change. That ordering is the whole fix. An earlier attempt
            // pinned first, and pinning made the freeze self-perpetuating —
            // this week was set equal to last week, so the lift still read as
            // stuck, so it pinned again, and the weight could never escape
            // even once the estimate had risen enough to afford a real step.
            // It ended up prescribing a stated 55kg profile a 6kg Romanian
            // Deadlift, below an empty bar, and LIGHTER than the same lift for
            // a profile that declined its body metrics entirely.
            //
            // The probe is also why the bump can't poison itself: extra reps
            // lower a standards estimate, so probing with the bumped reps
            // would make a lift look like it had dropped rather than frozen.
            // Base reps every time, whatever we have added on top.
            const naturalKg = load.starting_weight_kg
            // ...and when prescribeLoad reports no hold of its own, the
            // affordability decision made further up is the hold. It is the
            // commonest reason a weight stands still in this app and it used
            // to leave no trace at all, so `atPrescribedCeiling` could not see
            // it and the card had nothing to say on 236 of the 241
            // unexplained repeated weeks measured on 19 Sep 2026.
            // `??`, not an override: 'ceiling' and 'implement' are more
            // specific claims about the same weight and must win.
            naturalHold = load.hold ?? (loadStepUnaffordable ? 'unaffordable_step' : undefined)
            if (naturalKg != null) {
              const already = thisWeekPreCoherenceKg.get(dbEntry.name)
              // One lift can hold two slots in a week at two loads; take the
              // lighter, matching lastUnverifiedLoadingWeekKgByLift's own rule.
              thisWeekPreCoherenceKg.set(dbEntry.name, already == null ? naturalKg : Math.min(already, naturalKg))
            }

            // A WEEK HELD AT THE BACKSTOP OR THE ESTIMATE REPEATS THE WEEK BEFORE, WEIGHT AND REPS (the lead's review, 18 Dec
            // 2026; CSCS, the lead's): "it holds here until you log this lift" means the same week again, not a rep more,
            // which would also inflate the max the next block is carried from. The same for a lifter the app may not
            // progress freely (printedCeilingHolds) sitting at the estimate. A small load whose step is too big still
            // climbs by reps (reps first is its progression, not a hold).
            const heldAtEstimate = load.hold === 'ceiling' || (printedCeilingHolds(dbEntry) && !loadStepUnaffordable && naturalKg != null
              // (Within one real step under it: a cap that binds rounds DOWN to the plate (the lead's review of W3, item 10), so
              // a lift held at its estimate can sit a plate under the estimate's nearest-plate figure.)
              && naturalKg + smallestStepKg(dbEntry) >= (prescribeLoad(dbEntry, profile, { targetRpeLabel: intensity, isFirstBlock: blockIndex === 0, sets, phase, knownWorkingWeights, repRangeLabel: reps, loadIsProgressing: rampLoad }).starting_weight_kg ?? Infinity) - 1e-9)
            // A HELD TRUNK OR ISOLATION MOVE CLIMBS REPS, THEN HOLDS (the lead's CSCS decision on W3's note, 19 Dec 2026):
            // Cable Woodchops at 10 kg or a Russian Twist at 4 kg held at the cap froze with no lever at all. A small move's
            // progression is reps first, so it buys reps up to the frozen-load cap (MAX_FROZEN_LOAD_REP_BUMP: three above the
            // phase's range) and holds from there. A compound held at its cap still repeats the week (no inflated carry).
            const repsFirstWhenHeld = dbEntry.mechanics_tier === 'tier3_isolation'
            const canBuyReps = !(row && rampReps) && !isCarry && !isDeload && !isCalibrationWeek && (!heldAtEstimate || repsFirstWhenHeld)
              && dbEntry.prescription_type !== 'intervals'
              && dbEntry.prescription_type !== 'steady_state'

            const previousNaturalKg = previousWeekPreCoherenceKgByLift.get(dbEntry.name)
            // Said on the row, so the repeat reads as the hold it is (the labeller's "no lever left").
            if (heldAtEstimate && !repsFirstWhenHeld && !isCarry && !isDeload && !isCalibrationWeek && naturalKg != null && naturalKg === previousNaturalKg) repBump = 'held'
            if (canBuyReps && naturalKg != null && previousNaturalKg != null && naturalKg === previousNaturalKg) {
              // Decided once per lift per week, then reused by any other slot
              // holding the same lift, so both slots show the same target.
              const alreadyDecided = frozenBumpDecidedThisWeek.get(dbEntry.name)
              const streak = frozenLoadStreakByLift.get(dbEntry.name) ?? 0
              let bump = alreadyDecided ?? Math.min(streak + 1, MAX_FROZEN_LOAD_REP_BUMP)
              const more = (n: number) => (BLUEPRINTS_IN_BUILD && row ? raiseReps(reps, n) : shiftReps(reps, n, repFloor))
              let bumpedReps = more(bump)

              // ESCALATE WITHIN THE WEEK. shiftReps clamps to the rep floor, so
              // in a negative-shift phase a small bump can land on exactly the
              // range already shown (an intermediate's 6-8 under Power's -4 is
              // 4-6; +1 and +2 are still 4-6; +3 is 5-7). The first version
              // took the streak's next size, saw no change, declined — and
              // because the streak only advances on success, it asked for the
              // same size every week and never reached the one that would
              // have moved. Measured: 8.8% of every frozen barbell main lift
              // in the 9,216-plan grid, all intermediates in Power blocks.
              // Take the smallest permitted size that changes the range; the
              // cap keeps its meaning (at most three reps above the phase's
              // own range). If none does, the lever is mechanically absent
              // for this lift in this phase, which is recorded, not hidden.
              if (alreadyDecided == null) {
                while (bumpedReps === reps && bump < MAX_FROZEN_LOAD_REP_BUMP) {
                  bump++
                  bumpedReps = more(bump)
                }
              }
              const rangeCanMove = bumpedReps !== reps
              const atCap = alreadyDecided == null && streak >= MAX_FROZEN_LOAD_REP_BUMP
              // The pinned weight has to satisfy the same divergence backstop
              // every other forced weight does — a held number that sits too
              // far above a fresh estimate for the exercise actually in this
              // slot is indistinguishable from a contaminated anchor carried
              // through a rotation, and the audit reads it as exactly that.
              // Extra reps LOWER a standards estimate, so the ratio drifts
              // upward precisely because of the rep we are trying to buy:
              // measured, a rotated-in "Walking Lunges" held at 8kg against a
              // 6kg fresh estimate (133%) tripped rotation_relative_load.
              //
              // When it would breach, decline the rep rather than lower the
              // weight. Buying a rep must never cost weight, so the only
              // honest alternative to holding the bar is to leave the week
              // alone.
              //
              // ONCE THE REP IS BOUGHT FOR THIS LIFT THIS WEEK, IT IS BOUGHT.
              // The band check below is evaluated per SLOT, against that
              // slot's own sets/intensity — so a lift holding two slots in a
              // week could pass it on one and fail it on the other, ending up
              // with two different rep targets at the same weight. That is
              // precisely what the comment above claims cannot happen, and
              // memoising only the bump SIZE was not enough to prevent it:
              // the accept/decline outcome has to be memoised too.
              //
              // MEASURED, the 4x4x4 combination sweep: 19 such lift-weeks,
              // concentrated in Backpack Row, Lateral Raises and Walking
              // Lunges — every one a lift that legitimately appears twice in
              // a week. Not introduced by the catalogue additions that
              // surfaced three more of them; the mechanism predates both.
              const alreadyBought = alreadyDecided != null
              const pinnedReference = alreadyBought || !rangeCanMove ? null : prescribeLoad(dbEntry, profile, {
                targetRpeLabel: intensity, isFirstBlock: blockIndex === 0, sets, phase,
                isCalibrationWeek, knownWorkingWeights, repRangeLabel: bumpedReps, loadIsProgressing: rampLoad,
              })
              // A HELD MOVE'S REPS CLIMB ONLY WHILE THE HELD WEIGHT STILL FITS ITS CAP AT THE NEW REPS (printedClimbCapKg over
              // the estimate there): more reps at the same weight is more effort, and a lifter held at the estimate is held at it.
              const heldRepsFit = !heldAtEstimate || (pinnedReference?.starting_weight_kg != null
                && previousNaturalKg <= roundToPlate(printedClimbCapKg(pinnedReference.starting_weight_kg, printedCeilingHolds(dbEntry), profile), loadingMode(dbEntry)) + 1e-9)
              const pinWithinBand = alreadyBought || (pinnedReference != null && heldRepsFit
                && (pinnedReference.starting_weight_kg == null
                  || previousNaturalKg <= pinnedReference.starting_weight_kg * 1.25))
              // Three ways to leave this block without a new rep, and they are
              // not the same thing: the range could not move (no permitted
              // size changes it — a floor question, Ashley's), the bump is at
              // its cap (held by design), or the band refused the pin (a real
              // safety decline). Named so the measurement can count them apart.
              repBump = alreadyBought
                ? (frozenBumpOutcomeThisWeek.get(dbEntry.name) ?? 'bought')
                : !rangeCanMove ? 'range_fixed' : atCap ? 'capped' : pinWithinBand ? 'bought' : 'band'
              if (!alreadyBought) frozenBumpOutcomeThisWeek.set(dbEntry.name, repBump)
              if (pinWithinBand) {
                reps = bumpedReps
                // Advanced ONLY when the rep is actually bought. Recording the
                // streak on a week where the bump was declined — the band
                // breach above, or a rep range shiftReps could not move — would
                // let next week start from a level this week never reached, and
                // silently skip a rep.
                frozenBumpDecidedThisWeek.set(dbEntry.name, bump)
                frozenLoadStreakByLift.set(dbEntry.name, bump)
                // Pinned to the lift's OWN previous natural figure — never to
                // unverifiedPreviousLoadingWeekKg, which is
                // Math.min(name-keyed, SLOT-keyed) and whose slot half belongs
                // to whatever variation occupied that slot last week. Pinning
                // to it held a rotated-in lift at the outgoing variation's
                // weight and produced 9 rotation_relative_load failures.
                load = prescribeLoad(dbEntry, profile, {
                  targetRpeLabel: intensity,
                  isFirstBlock: blockIndex === 0,
                  sets,
                  phase,
                  isCalibrationWeek,
                  knownWorkingWeights,
                  forceStartingWeightKg: previousNaturalKg,
                  repRangeLabel: reps,
                  loadIsProgressing: rampLoad,
                })
              }
            } else if (canBuyReps && naturalKg != null && previousNaturalKg != null) {
              // It moved. Drop the accumulated reps with it — a weight
              // increase is exactly when double progression resets the range,
              // and carrying the bump forward would tax a lift for having once
              // been stuck.
              frozenLoadStreakByLift.set(dbEntry.name, 0)
            }

            // WALK FURTHER WHEN THE WEIGHT WON'T MOVE — the carry twin of the
            // rep bump above, on the identical trigger (this week's resolved
            // load equals the previous loading week's).
            //
            // Simpler than the rep version, and deliberately so: distance
            // does NOT feed prescribeLoad the way reps do (load-prescription
            // .ts parses a carry by load only — reading '40m' as a rep count
            // "would wildly overshoot"), so there is nothing to re-derive, no
            // weight to pin, and no divergence backstop to satisfy. Adding
            // distance cannot pull the weight down, which is the entire
            // hazard the rep version had to engineer around.
            const canBuyDistance = isCarry && !isDeload && !isCalibrationWeek
              && /^\d+\s*m$/.test(String(reps))
            if (canBuyDistance && naturalKg != null && previousNaturalKg != null && naturalKg === previousNaturalKg) {
              const alreadyStepped = carryStepDecidedThisWeek.get(dbEntry.name)
              const steps = alreadyStepped
                ?? Math.min((frozenCarryStepsByLift.get(dbEntry.name) ?? 0) + 1, MAX_FROZEN_CARRY_DISTANCE_STEPS)
              carryStepDecidedThisWeek.set(dbEntry.name, steps)
              frozenCarryStepsByLift.set(dbEntry.name, steps)
              const baseM = parseInt(String(reps), 10)
              reps = `${baseM + steps * FROZEN_CARRY_DISTANCE_STEP_M}m`
              // At the cap the distance stops moving too, and then the whole
              // card repeats: same weight, same sets, same metres. Recorded so
              // the screen and the coach can say so rather than presenting an
              // identical week as progress.
              distanceBump = steps >= MAX_FROZEN_CARRY_DISTANCE_STEPS ? 'capped' : 'walked'
            } else if (canBuyDistance && naturalKg != null && previousNaturalKg != null) {
              // The weight moved, so the distance resets — same reasoning as
              // the rep reset above. A carry that earned a heavier load should
              // not also still be walking the accumulated extra.
              frozenCarryStepsByLift.set(dbEntry.name, 0)
            }

            // ONE REP TARGET PER LIFT PER WEEK. Applied here, after every
            // rep lever has settled (phase shift, frozen-load bump, carry
            // distance), and deliberately AFTER the load is resolved so it
            // cannot change a single weight — it only stops the same lift on
            // two days of one week disagreeing about what to aim for.
            const shownAlready = repsShownThisWeek.get(dbEntry.name)
            if (shownAlready != null && shownAlready !== reps) { reps = shownAlready; repBump = 'matched' }
            else if (shownAlready == null) repsShownThisWeek.set(dbEntry.name, reps)

            if (w === 1) {
              blockBaselineKg[dayIdx][exIdx] = load.starting_weight_kg
              blockBaselineName[dayIdx][exIdx] = dbEntry.name
            }
            // Week 3's number for the deload is snapshotted AFTER the week's
            // passes have run, not here — see "THE DELOAD'S REFERENCE" below.
            // Deload weeks are read-only for this tracker (see its
            // declaration) — the next block's week 1 must step from the
            // last real loading week, not the deload back-off. Written
            // regardless of THIS week's own rampLoad value (unlike the read
            // above) — an accessory can flip between holding flat and
            // ramping week to week (loadStepUnaffordable depends on the
            // block's baseline, and a within-block variation rotation via
            // fortnightOffset can change loading mode/category mid-block).
            // Actually written AFTER enforceLoadCoherence runs (see below);
            // this just marks the slot as eligible.
            if (!isDeload && unverifiedForCategory) {
              unverifiedLoadingFlags[dayIdx][exIdx] = true
            }
          }

          // ONE LIFT, ONE WEIGHT, IN A GIVEN WEEK.
          //
          // Everything above has settled this slot's weight independently. If
          // the same lift already took a weight this week for the SAME
          // sets/reps/intensity, the two must agree, and the LOWER one wins:
          // never tell someone to lift more than the lift has earned
          // elsewhere in the same week. That direction matches the file's
          // other one-way rules — Math.min(name-keyed, SLOT-keyed) for the
          // unverified previous week, and the main-lift floor that is "a
          // FLOOR, never a ceiling".
          //
          // Re-prescribed rather than patched: load.display and load.per_set
          // are derived from the weight, so overwriting starting_weight_kg
          // alone would leave the printed text disagreeing with the number.
          // forceStartingWeightKg is the same door the frozen-lift path uses.
          if (dbEntry && load?.starting_weight_kg != null) {
            const weekWeightKey = `${dbEntry.name}|${sets}|${reps}|${intensity}`
            const settled = weightDecidedThisWeek.get(weekWeightKey)
            if (settled != null && settled < load.starting_weight_kg) {
              load = prescribeLoad(dbEntry, profile, {
                targetRpeLabel: intensity,
                isFirstBlock: blockIndex === 0,
                sets,
                phase,
                isCalibrationWeek,
                knownWorkingWeights,
                repRangeLabel: reps,
                loadIsProgressing: rampLoad,
                forceStartingWeightKg: settled,
              })
              // THE REASON FOLLOWS THE NUMBER (3 Nov 2026). naturalHold was decided from the price BEFORE this match, so a
              // second day priced up to a stated 12 kg limit and then matched down to the first day's 10 kg kept
              // "held at your limit" beside 10 kg (test:load-ceilings, found when the dumbbell front squat landed on two
              // days). Matched is the reason, as enforceOneWeightPerPrescription records it.
              naturalHold = 'matched'
            } else if (settled == null) {
              weightDecidedThisWeek.set(weekWeightKey, load.starting_weight_kg)
            }
          }

          // Computed HERE rather than beside prescribeAssistance above,
          // because the rep guard reads the week's FINAL rep target,
          // including the frozen-load rep bump, and reps only settle here.
          // The weight itself keys on the PHASE, so it is constant across a
          // block and cannot fight the within-block rep ramp.
          const addedLoad = dbEntry && !isPrimer
            ? prescribeAddedLoad(dbEntry, profile, {
                repRangeLabel: reps,
                phase: phaseConfig.phase,
                isDeload,
                isCalibrationWeek,
              })
            : null

          return {
            ...ex,
            name: weeklyName,
            sets,
            reps,
            rest: restForWeek,
            intensity,
            load_guidance: deloadAtFloor
              ? (deloadNeedsRepCut
                  ? 'Bar stays the same — reduced reps this week. Recovery comes from doing less, not lifting lighter.'
                  : 'Bar stays the same — reduced sets this week. Recovery comes from doing less, not lifting lighter.')
              : (assistance
                  ? assistanceGuidance(assistance)
                  : addedLoad
                    // Takes precedence over the generic bodyweight guidance:
                    // that copy says "progress by adding reps or slowing the
                    // tempo before adding load", which is the opposite of
                    // what this week is asking for.
                    ? addedLoad.basis
                    // HELD AT THE ESTIMATE, SAID SO (his 3 Dec 2026 "Never past it, ask for a set"): a week whose reps were
                    // bought at the held weight is priced through the pin, whose own basis says nothing of the hold.
                    : (load ? loadGuidance(expConfig.load_guidance, dbEntry, naturalHold === 'ceiling' && !isDeload ? ESTIMATE_CEILING_BASIS : load.basis) : ex.load_guidance)),
            suggested_load: load ? load.display : ex.suggested_load,
            suggested_load_kg: load ? load.starting_weight_kg : ex.suggested_load_kg,
            load_source: load ? load.load_source : ex.load_source,
            per_set_load: load ? load.per_set : (ex.per_set_load ?? null),
            // Diagnostics for the frozen-week measurement — set fresh every
            // week (never carried through the ...ex spread from last week).
            load_hold: load ? naturalHold : ex.load_hold,
            rep_bump: repBump,
            distance_bump: distanceBump,
            // THE FALLBACK USED TO BE A BARE `ex.suggested_assistance_kg`, and
            // it leaked across a rotation. This slot's identity can CHANGE
            // week to week; `ex` is what was here before. Swap Pull-Ups
            // (Assisted) out for a Lat Pulldown and prescribeAssistance
            // correctly returns null (the new entry declares no assistance),
            // but the fallback then carried the old exercise's counterweight
            // onto it. Measured across a 4x3x4x4 sweep: 84 prescriptions —
            // Kneeling Band Lat Pulldown (64), Lat Pulldown (20) — arrived
            // with machine assistance and no machine. Worse than a stray
            // number: AssistanceChip renders it "40kg assist / less over time
            // = stronger", an INVERTED progress cue on a lift where more
            // weight is the progress. Carry it only where the entry that is
            // here NOW can actually be assisted. Note suggested_added_load_kg
            // below already nulls rather than carrying — same rule, and this
            // line was the one that did not follow it.
            suggested_assistance_kg: assistance ? assistance.assistance_kg
              : (dbEntry?.assistance ? ex.suggested_assistance_kg : null),
            suggested_added_load_kg: addedLoad ? addedLoad.added_kg : null,
            assistance_ready_to_graduate: assistance ? assistance.ready_to_graduate
              : (dbEntry?.assistance ? ex.assistance_ready_to_graduate : undefined),
            movement_pattern: dbEntry ? mapMovementPattern(dbEntry.movement_pattern) : undefined,
            tier: dbEntry ? mapTier(dbEntry.mechanics_tier) : undefined,
            fatigue_cost: dbEntry ? deriveFatigueCost(dbEntry) : undefined,
            prescription_type: dbEntry?.prescription_type ?? ex.prescription_type,
            ramp_up: carryRampUp(ex.ramp_up, ex.name, weeklyName, dbEntry),
            // Weekly accessory sub-rotation (fortnightOffset) is a second
            // identity-change point on top of the block-level rotation above
            // — same rule: a note only stays valid if this slot is still the
            // SAME exercise it was, name for name. Not unconditional
            // `undefined` here (unlike the two spread-based reconstructions
            // above) because most weeks DON'T rotate the name, and the
            // original note is still a true statement about this slot when
            // that's the case — only clear it the week identity actually
            // changes.
            selection_note: weeklyName === ex.name ? ex.selection_note : undefined,
          }
        })

        // Per-exercise role clamping bounds each slot independently but
        // can't see its day-mates — a 3-set (floor) main next to a 4-set
        // (ceiling) accessory both pass their own clamp yet still invert the
        // hierarchy. This closes that gap. Skipped on deload weeks, where
        // the main lift itself is deliberately at its lowest point.
        return { ...day, exercises: isDeload || sheet ? exercises : enforceSetHierarchy(exercises) }
      })

      // One weight per lift BEFORE the ceilings, deliberately (see its doc comment), and again after them until the
      // week settles (settleWeekLoads).
      settleWeekLoads(days)

      // Decided ONCE, here, and used by both the tempo pass below and the
      // week's coach note. Splitting the decision would let a week be told
      // "no weight to add" while its lifts were prescribed as if there were.
      const loadlessWeek = isLoadlessWeek(days)
      if (!sheet) applyTempoPrescription(days, phaseConfig.phase, isDeload, experience)

      // Roll this week's natural loads forward as next week's comparison
      // basis. Deload weeks are deliberately NOT recorded: a deload is
      // supposed to differ from its neighbours, so letting it become the
      // baseline would make every first week of a block look like it had
      // moved, and no freeze could ever be detected across a block boundary.
      // Skipping it means week 9 compares against week 7 — the last week that
      // was actually trying to progress.
      if (!isDeload) {
        previousWeekPreCoherenceKgByLift.clear()
        for (const [name, kg] of thisWeekPreCoherenceKg) previousWeekPreCoherenceKgByLift.set(name, kg)
      }

      // Anchor to the FINAL, post-coherence displayed number — see
      // unverifiedLoadingFlags's declaration for why this can't be written
      // during the exercises.map above.
      // Collected for the week first, then merged, because one exercise can
      // occupy two slots in the same week (different days) at two different
      // loads — the per-lift history takes the LIGHTER of them rather than
      // whichever happened to be written last.
      // THE WEIGHT NEVER DROPS — applied here, on the FINAL post-coherence
      // number, because that is the number the trainee reads. Applying it
      // earlier let coherence walk it back down again, and applying it to the
      // pre-coherence probe would have broken the freeze detector, which
      // needs that probe unpinned.
      //
      // Deloads are exempt — dropping the weight is what a deload is for — and
      // unverifiedLoadingFlags already carries that: it is only ever set when
      // `!isDeload && unverifiedForCategory`, so on a deload week every flag
      // is false and this loop touches nothing. An extra `if (!isDeload)`
      // wrapper here READ correct and was dead: a live condition that can
      // never decide anything, which is the shape that hides real bugs. It
      // was written, measured (mutating it changed no output at all), and
      // removed. The write side below is NOT redundant in the same way — see
      // its own comment.
      //
      // CARRIES ARE EXCLUDED. Their progression lever is DISTANCE, not weight,
      // and §2-§5 of test:frozen-weeks govern that separately. Flooring them
      // produced 6 block_transition_jump failures ("Trap Bar Carry week 9 load
      // 27.5kg jumps more than one step from week 7's 14kg").
      //
      // The pre-floor number is kept, because the ramp anchors below must not
      // inherit a floored figure: a held weight rolled into the SLOT history
      // and was then handed to whatever variation rotated in next, which is
      // the contamination this file guards against in three other places.
      // Measured: without this split, four rotation_relative_load failures —
      // "rotated Lateral Raises -> Machine Lateral Raise at 7.5kg, 150% of a
      // fresh 5kg estimate".
      const preFloorKg: (number | null)[][] = days.map(d => d.exercises.map(e => e.suggested_load_kg ?? null))
      for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
        const dayExercises = days[dayIdx].exercises
        for (let exIdx = 0; exIdx < dayExercises.length; exIdx++) {
          if (!unverifiedLoadingFlags[dayIdx][exIdx]) continue
          const ex = dayExercises[exIdx]
          if (isCarryByName(ex.name)) continue
          const last = lastWeekDisplayedKgByLift.get(ex.name)
          if (last == null || ex.suggested_load_kg == null) continue
          // ONLY WHEN THE REPS WENT UP. The defect is "a rep bought with a
          // lighter weight" — the estimate falls as the rep target climbs, and
          // the trainee reads more-work-less-weight as a demotion. A drop with
          // the reps unchanged or lower is not that, and flooring it too
          // pushed one lift past the block-transition ceiling (measured: 1
          // block_transition_jump failure against a clean 0). Narrower than
          // "never drops", and it covers every case the rule was chosen for.
          const nowLow = repLowOf(ex.reps)
          if (last.repLow == null || nowLow == null || nowLow <= last.repLow) continue
          if (ex.suggested_load_kg >= last.kg) continue
          // RELABEL, DON'T JUST RAISE THE NUMBER — and this is a regression
          // this floor itself introduced. The first version assigned
          // `suggested_load_kg` alone and left `suggested_load` (the display
          // string every screen renders) and `per_set_load` sitting on the
          // old, lower figure. So the plan held 8kg while the Exercise tab
          // and the coach both said "~7.5kg": three fields, one weight, two
          // answers. Measured over the 19,724-exercise coach sweep — 61
          // loaded exercises disagreed with their own display string, and
          // test:coach-plan-context named two of them (Backpack Curl,
          // Lateral Raises) by lift.
          //
          // rebuildLoadForExercise is the one place that writes all three
          // together, and going through it is the point: a fourth hand-rolled
          // load update is how this happened. It plate-rounds, which is a
          // no-op here (last.kg is already a DISPLAYED number for this same
          // lift, so the same loading mode already rounded it), and it flats
          // any per-set ramp — measured zero occurrences, because a ramped
          // load has never also been a floored one in the sweep.
          const entry = findEntry(ex.name)
          // TYPE NARROWING, NOT A BEHAVIOURAL GUARD, and the honest
          // measurement is that it never fires: 42 floor applications across
          // the 19,724-exercise sweep, 0 of them without a catalogue entry —
          // every flagged exercise came from the catalogue in the first
          // place. rebuildLoadForExercise needs the entry for the loading
          // mode and the label, so the branch has to exist; `continue` rather
          // than a raise because raising a weight that cannot be relabelled
          // would recreate the exact inconsistency this is fixing.
          if (!entry) continue
          rebuildLoadForExercise(ex, entry, last.kg)
        }
      }

      // WHERE THE ESTIMATE IS A CEILING, THE REPS GIVE WAY AND NEVER THE CEILING (27 Dec 2026; CSCS). The floor above, and the
      // reps a held weight climbs by, put more reps on the same weight for everybody, so a novice with high blood pressure had
      // lateral raises at 6 kg for 15-18 where his estimate is 4 kg. For a lifter held at the estimate (printedCeilingHolds) the
      // week keeps the weight only with the reps the estimate allows it at, down to last week's own: a repeat, never a demotion.
      // Where not even those fit, the weight comes down to the estimate, as pinHeldWeek has it.
      for (let dayIdx = 0; dayIdx < days.length; dayIdx++) days[dayIdx].exercises.forEach((ex, exIdx) => {
        const entry = unverifiedLoadingFlags[dayIdx][exIdx] ? findEntry(ex.name) : undefined
        const last = lastWeekDisplayedKgByLift.get(ex.name), kg = ex.suggested_load_kg
        if (!entry || !last || last.repLow == null || kg == null || isCarryByName(ex.name) || !printedCeilingHolds(entry)) return
        const kept = insideEstimate(entry, profile, ex.reps, last.repLow, kg, { targetRpeLabel: ex.intensity, isFirstBlock: blockIndex === 0, sets: ex.sets, phase, knownWorkingWeights })
        if (!kept) return
        const { reps } = kept
        if (reps == null) { rebuildLoadForExercise(ex, entry, kept.topKg); return }
        ex.reps = reps
        ex.load_hold = ex.load_hold ?? 'ceiling'
        ex.rep_bump = repLowOf(reps)! > last.repLow ? 'bought' : 'held'
      })

      const thisWeekByLift = new Map<string, number>()
      for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
        const dayExercises = days[dayIdx].exercises
        for (let exIdx = 0; exIdx < dayExercises.length; exIdx++) {
          if (!unverifiedLoadingFlags[dayIdx][exIdx]) continue
          // Pre-floor on purpose — see preFloorKg above.
          const finalKg = preFloorKg[dayIdx][exIdx]
          if (finalKg == null) continue
          lastUnverifiedLoadingWeekKg[dayIdx][exIdx] = finalKg
          lastUnverifiedLoadingWeekSlotName[dayIdx][exIdx] = dayExercises[exIdx].name
          const name = dayExercises[exIdx].name
          const already = thisWeekByLift.get(name)
          thisWeekByLift.set(name, already == null ? finalKg : Math.min(already, finalKg))
        }
      }
      for (const [name, kg] of thisWeekByLift) lastUnverifiedLoadingWeekKgByLift.set(name, kg)

      // Next week's floor. Cleared first, so only lifts that appeared THIS
      // week can floor next week — see lastWeekDisplayedKgByLift's comment.
      //
      // This `!isDeload` is INTENT, and the honest measurement is that it does
      // not currently change any output. thisWeekByLift is empty on a deload
      // (no flags are set), so without the guard a deload would clear the map
      // and repopulate it with nothing — the floor would be lost across the
      // deload, and week 1 of the next block could drop again. In the 36-
      // profile corpus that costs nothing, because a block boundary rotates
      // the variation anyway and a new variation has no floor to lose. So it
      // is kept as a statement of the rule — a deload must not be able to
      // erase the floor — not as a guard the gate can prove. I first wrote
      // "measured: removing it reintroduces the offenders" here; the mutation
      // left the gate green, and the claim was mine, not the measurement's.
      if (!isDeload) {
        lastWeekDisplayedKgByLift.clear()
        // The DISPLAYED number, floor included — this is the one the next
        // week must not go below, and thisWeekByLift above is deliberately
        // pre-floor for the ramp anchors.
        for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
          const dayExercises = days[dayIdx].exercises
          for (let exIdx = 0; exIdx < dayExercises.length; exIdx++) {
            if (!unverifiedLoadingFlags[dayIdx][exIdx]) continue
            const ex = dayExercises[exIdx]
            if (ex.suggested_load_kg == null || isCarryByName(ex.name)) continue
            const already = lastWeekDisplayedKgByLift.get(ex.name)
            const entry = { kg: ex.suggested_load_kg, repLow: repLowOf(ex.reps) }
            lastWeekDisplayedKgByLift.set(ex.name, already == null || entry.kg < already.kg ? entry : already)
          }
        }
      }

      // THE DELOAD'S REFERENCE IS THE NUMBER THE TRAINEE SAW. blockWeek3Kg
      // used to be written inside the exercises.map above — BEFORE
      // enforceOneWeightPerPrescription, enforceLoadCoherence and the
      // never-drops floor had run on the week — so a slot those passes pulled
      // down in week 3 had its deload built as 70% of a figure nobody was
      // shown. Same lesson as the unverified tracker above, which was moved
      // here on 31 Aug for the same reason; this snapshot was not moved with
      // it. It is now. Name-keyed as before, so a slot whose exercise changed
      // has no week-3 anchor — see the deload branch in the map for what
      // happens then, which is where the measured defect actually lived.
      //
      // HONESTLY: this half is a statement of the rule, not a measured fix.
      // The 30 deloads-heavier-than-the-week-before found on the quality grid
      // on 6 Sep 2026 were all the NO-ANCHOR case; with that case handled,
      // putting this snapshot back inside the map changed no deload rise on
      // 144- and 432-plan functional grids. It is kept because 70% of a number
      // the trainee never saw is wrong even where it does not show, and the
      // plan-level diff records what it does change.
      if (!isDeload && !isCalibrationWeek) {
        for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
          const dayExercises = days[dayIdx].exercises
          for (let exIdx = 0; exIdx < dayExercises.length; exIdx++) {
            const ex = dayExercises[exIdx]
            if (blockPrevWeek[dayIdx]) blockPrevWeek[dayIdx][exIdx] = ex.suggested_load_kg == null ? null
              : { name: ex.name, kg: ex.suggested_load_kg }
          }
        }
      }
      if (w === 3) {
        for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
          const dayExercises = days[dayIdx].exercises
          for (let exIdx = 0; exIdx < dayExercises.length; exIdx++) {
            const ex = dayExercises[exIdx]
            blockWeek3Kg[dayIdx][exIdx] = ex.suggested_load_kg ?? null
            blockWeek3Name[dayIdx][exIdx] = ex.suggested_load_kg == null ? null : ex.name
          }
        }
      }

      // EACH LIFT'S BEST WEEK SO FAR, as a max (bestMaxByLift), from the weight he was shown this week. Never lowered: a
      // block that came in under the last one does not pull the next one down. Not the testing week: its price is a
      // deliberately light probe (testingWeekFactor), and averaging it in started block 2 under block 1.
      if (!isDeload && !isCalibrationWeek) {
        for (const d of days) for (const ex of d.exercises) {
          const kg = ex.suggested_load_kg
          if (kg == null || !(kg > 0) || ex.tier === 'tier_0_primer') continue
          const entry = getExerciseEntry(ex.name)
          if (!entry || entry.mechanics_tier === 'primer' || entry.prescription_type === 'distance_load' || !isExternallyLoaded(entry)) continue
          const max = impliedMaxKg(kg, ex.reps, ex.intensity)
          if (max == null) continue
          const was = bestMaxByLift.get(ex.name)
          const block = blockIndex + 1
          // A week of a NEW block starts the lift's running average afresh; the block's best is kept beside it.
          const fresh = !was || was.block !== block
          bestMaxByLift.set(ex.name, fresh
            ? { block, maxKg: max, sum: max, n: 1, lastKg: kg, heldFrom: was?.lastKg === kg ? was.heldFrom : block, floor: was ? Math.max(was.floor ?? 0, was.sum / was.n) : 0 }
            : { ...was, maxKg: Math.max(was.maxKg, max), sum: was.sum + max, n: was.n + 1, lastKg: Math.max(was.lastKg ?? 0, kg), heldFrom: kg > (was.lastKg ?? 0) ? block : was.heldFrom })
        }
      }

      if (!sheet) progressConditioningWeek(days, w, isDeload)

      // THE PROMOTED FLOOR, RE-ASSERTED ON THE FINAL DAY.
      //
      // The per-exercise floor above reads an anchor computed from the day's
      // BASE names, and its comment claimed that was safe because "rotation
      // is within-tier, so the RANK the anchor is chosen on cannot change —
      // only the name". That was true while the anchor ranked on tier alone.
      // It stopped being true the moment difficulty entered the ordering: a
      // weekly rotation swapping Air Squat for Goblet Squats is within-tier
      // AND changes which movement is hardest, so the anchor moves and the
      // floor lands on the wrong exercise. Measured: 97 days.
      //
      // So the floor is re-applied here, over the day as it finally stands,
      // once. trimWeekRestForBudget below re-derives the anchor correctly too
      // but only visits days that are OVER budget, so it cannot cover this.
      //
      // Still a floor, never a ceiling — Math.max, so an anchor already
      // resting longer keeps its rest.
      for (const day of sheet ? [] : days) {
        const anchor = dayAnchorExercise(day.exercises)
        if (!anchor) continue
        const i = day.exercises.indexOf(anchor)
        if (i === -1) continue
        const current = parseRestSeconds(day.exercises[i].rest)
        if (current > 0 && current < MAIN_LIFT_REST_FLOOR_SECONDS) {
          day.exercises[i] = { ...day.exercises[i], rest: `${MAIN_LIFT_REST_FLOOR_SECONDS}s` }
        }
      }

      // THE WARM-UP LAST, BECAUSE THE DAY IS ONLY NOW FINAL — added 13 Sep 2026.
      //
      // buildWarmup ran early, off the day as it stood then. Weekly accessory
      // rotation and periodization both reshape the day afterwards, and
      // nothing re-derived the warm-up from the result. MEASURED across 64
      // plans and 4,096 training days: 7.0% of days shipped ramping an
      // exercise the session no longer contained — a Tuesday whose Deadlifts
      // had rotated to a Trap Bar Deadlift still said "ramp up on Deadlifts".
      // No check compared the two, so it had never been seen.
      //
      // Runs BEFORE the trims below, so they price the warm-up the day will
      // actually ship with, and outside the !isDeload guard because a deload's
      // warm-up goes just as stale as a loading week's.
      for (let i = 0; i < days.length; i++) {
        if (days[i].exercises.length > 0) days[i] = rebuildWarmup(days[i], profile, { balance: false })
      }

      // A LIGHTER WEEK NEVER HOLDS MORE THAN THE CAP (22 Nov 2026, the persona audit's S9): the deload is built from the
      // block's own exercises, before the loading weeks' cap had trimmed one away, so a pregnant beginner's deload Monday
      // held 20 working sets where her loading Mondays held 18, and a bad back's 24. The same cap, in deload weeks too.
      if (isDeload && !sheet) {
        const cap = sessionSetCap(profile, experience)
        if (cap != null) for (let i = 0; i < days.length; i++) if (days[i].exercises.length > 0) days[i] = capBeginnerSets(days[i], blockRequired, cap, true)
      }
      // Deload weeks are SUPPOSED to run short (half volume, by design) — a
      // filler there would fight the whole point of the recovery week, so
      // this only applies to loading weeks.
      if (!isDeload && !sheet) {
        // Must run BEFORE the filler — a day trimmed back under budget here
        // has nothing left for the filler to react to; a day still over
        // after this (rest already at floor) has nothing under-budget for
        // the filler to fill either, so the two never fight over the same
        // day.
        trimWeekRestForBudget(days, totalBudgetSeconds, trimLog, policy.minLoadedMainLiftRestSeconds, profile.training_style || 'hybrid', policy.goal !== 'conditioning')
        // Runs after rotation, periodization and duration-budget trimming
        // have all had their say — see enforceWeeklyPatternBalance's doc
        // comment. Deload weeks are exempt (like the duration filler below):
        // their volume is deliberately, uniformly cut, and nudging set counts
        // would fight that.
        // AN EVEN WEEK (22 Nov 2026, his "yes fix all three" on a 45-year-old with a bad knee; CSCS, mine): his Monday held
        // 25-26 working sets against 22-23 on his other days, from an extra accessory the first day's build had room for.
        // A coach spreads the week; the heaviest day is the one that most taxes recovery, and a day well above the rest is
        // the first to be skipped. A day more than three sets over the week's middle day gives up accessory sets (never the
        // main lift, never what the block requires), before the balance pass so push and pull are evened afterwards.
        {
          const loads = days.filter(d => d.exercises.length > 0).map(d => beginnerWorkingSets(d)).sort((a, b) => a - b)
          if (loads.length >= 3) {
            const middle = loads[Math.floor((loads.length - 1) / 2)]
            for (let i = 0; i < days.length; i++) if (days[i].exercises.length > 0 && beginnerWorkingSets(days[i]) > middle + 2) days[i] = capBeginnerSets(days[i], blockRequired, middle + 2, true)
          }
        }
        enforceWeeklyPatternBalance(days, { keepPulling: keepPullingThisPlan })
        // NO LATE PASS LIFTS AN ACCESSORY OVER ITS DAY'S MAIN LIFT (26 Nov 2026, CSCS, mine). The set hierarchy is
        // enforced once, as each day is built; the four passes below (chest's four, back's four, the thigh balance, the
        // light day taking sets) each add a set after it and asked only the role's ceiling, which for an accessory is
        // four. Measured on the 9,216-plan grid: 7 plans shipped a row or front squat at 4 sets beside a main lift at
        // 3. The main lift is the day's heaviest, most technical work and holds the most sets; a set these passes want
        // goes to an exercise still under it, or is not added.
        const underItsMainLift = (ex: Exercise): boolean => {
          const x = findEntry(ex.name)
          const role = x ? slotRole(ex, x) : null
          if (role === 'main' || role === 'conditioning') return true
          const d = days.find(dd => dd.exercises.includes(ex))
          const mains = (d?.exercises ?? []).filter(e => { const y = findEntry(e.name); return !!y && slotRole(e, y) === 'main' }).map(e => e.sets)
          return mains.length === 0 || ex.sets < Math.max(...mains)
        }
        // (The four-chest and four-back floors that stood here counted two muscles by movement pattern; every big muscle's
        // week now has one owner, settleBlockVolume, once a block below: 26 Dec 2026.)
        // FRONT AND BACK OF THE THIGH IN PROPORTION (22 Nov 2026, the persona audit's C13; CSCS, mine): a short three-day week
        // had squat 3 + squat 3 against a deadlift trimmed to 2, a home week a trap-bar deadlift at 5 sets against a front
        // squat at 2. Neither side over 2.5x the other (single-leg work counts half to each, as both sides work): a set
        // moves from the heavy side's largest exercise to the light side's smallest, within role limits, or with no room
        // on the light side the heavy side just gives one (do less). Only with eight or more leg sets a week to weigh.
        const balanceThigh = (setCap: number, shortSession = false) => {
          const QUAD = ['knee_dominant', 'isolation_quad'], HAM = ['hip_hinge', 'isolation_hamstring']
          const rows = days.flatMap(d => d.exercises.filter(ex => { const x = findEntry(ex.name); return !!x && x.mechanics_tier !== 'primer' && [...QUAD, ...HAM, 'single_leg'].includes(x.movement_pattern) }))
          const side = (ps: string[]) => rows.filter(ex => ps.includes(findEntry(ex.name)!.movement_pattern))
          const total = (ps: string[]) => side(ps).reduce((n, ex) => n + ex.sets, 0) + side(['single_leg']).reduce((n, ex) => n + ex.sets, 0) / 2
          for (let guard = 0; guard < 8; guard++) {
            const q = total(QUAD), h = total(HAM)
            if (q + h < 8 || (q <= h * 2.5 && h <= q * 2.5)) break
            const [heavy, light] = q > h ? [QUAD, HAM] : [HAM, QUAD]
            const roleOf = (ex: Exercise) => slotRole(ex, findEntry(ex.name)!)
            // Never from a day already light (ten working sets or fewer): the thin-day rule fills those, this must not empty them.
            const dayOf = (ex: Exercise) => days.find(d => d.exercises.includes(ex))
            // After the 20-30 minute trim the floor is that trim's own (two sets, any lift, any day): every lift there is
            // already at its role's floor, so the ordinary rule had nothing left to give.
            // ...and a main lift gives only while it stays at or above every accessory on its day (11 Dec 2026, the quality
            // scorer's set_hierarchy_inverted: a deadlift went 5 -> 3 here while the leg press it fed went 3 -> 4).
            const keepsHierarchy = (ex: Exercise, d: WorkoutDay) => roleOf(ex) !== 'main' || d.exercises.every(o => o === ex || findEntry(o.name)?.mechanics_tier === 'primer' || roleOf(o) === 'main' || roleOf(o) === 'conditioning' || o.sets <= ex.sets - 1)
            const canGive = (ex: Exercise) => { const r = roleOf(ex); const d = dayOf(ex); return !!r && !!d && keepsHierarchy(ex, d) && (shortSession ? ex.sets > 2 : ex.sets > getRoleSetFloor(r) && beginnerWorkingSets(d) > 10) }
            const donor = side(heavy).filter(ex => canGive(ex) && !blockRequired.has(ex.name)).sort((a, b) => b.sets - a.sets)[0]
              ?? side(heavy).filter(canGive).sort((a, b) => b.sets - a.sets)[0]
            const receiver = side(light).filter(ex => { const r = roleOf(ex); const d = dayOf(ex); return !!r && ex.sets < getRoleSetCeiling(r, true) && underItsMainLift(ex) && !!d && beginnerWorkingSets(d) + 1 <= setCap }).sort((a, b) => a.sets - b.sets)[0]
            if (!donor && !receiver) {
              // Every set at its floor and nothing to move (23 Nov 2026, the persona audit's C13): a pregnant beginner's
              // week held two kettlebell deadlifts and a band leg curl against one box squat, every exercise at two sets.
              // The heavy side's isolation lift goes (do less), on a day that keeps more than three exercises.
              const iso = side(heavy).find(ex => { const x = findEntry(ex.name)!; const d = dayOf(ex)
                return x.mechanics_tier === 'tier3_isolation' && !!d && trainingSlotCount(d.exercises.map(e => findEntry(e.name))) > 3 })
              const d = iso ? dayOf(iso) : undefined
              if (!iso || !d) break
              const at = days.indexOf(d)
              days[at] = { ...d, exercises: d.exercises.filter(e => e !== iso) }
              rows.splice(rows.indexOf(iso), 1)
              continue
            }
            if (receiver) receiver.sets += 1
            // Asked again after the receiver's set, which may sit on the donor's own day.
            if (donor && (!receiver || q + h >= 8) && canGive(donor)) donor.sets -= 1
          }
        }
        balanceThigh(Infinity)
        // A BEGINNER'S CAP, after the balance pass (so nothing adds a set back) and before the filler (so the time it
        // frees goes to optional mobility). capBeginnerSets says why.
        {
          const cap = sessionSetCap(profile, experience)
          // ...and a pull the week's push:pull needs goes last (the persona audit's C18: a beginner's Monday lost the two
          // pulldowns the balance pass had added, the last exercises on the day, and the week pressed 13 sets to 6).
          // THE CHEST SQUEEZE TAKES NOTHING FROM THE HINGE OR THE LEGS (25 Dec 2026, the lead's): counted as pushing, it made the
          // day's row the last thing to give, and the deadlift gave its sets instead. So the cap weighs the week without it,
          // and the squeeze then keeps no more sets than the week pulls (two at least).
          const setsOn = (d: WorkoutDay, ps: string[], squeeze = false) => d.exercises.reduce((n, ex) => { const x = findEntry(ex.name); return n + (x && x.mechanics_tier !== 'primer' && ps.includes(x.movement_pattern) && (squeeze || x.name !== LAST_PUSH) ? ex.sets : 0) }, 0)
          const lonePush = days.some(d => d.exercises.some(ex => ex.name === LAST_PUSH || (FIST_LADDER as readonly string[]).includes(ex.name)))
          if (cap != null) for (let i = 0; i < days.length; i++) if (days[i].exercises.length > 0) {
            const others = days.filter((_, j) => j !== i)
            days[i] = capBeginnerSets(days[i], blockRequired, cap, false, {
              push: others.reduce((n, d) => n + setsOn(d, ['horizontal_push', 'vertical_push']), 0),
              pull: others.reduce((n, d) => n + setsOn(d, ['horizontal_pull', 'vertical_pull']), 0),
              chest: others.reduce((n, d) => n + setsOn(d, ['horizontal_push', 'isolation_chest'], true), 0),
              planes: new Set(others.flatMap(d => d.exercises.map(ex => findEntry(ex.name))).filter((x): x is ExerciseEntry => !!x && isCompoundLift(x)).map(x => x.movement_pattern)),
              ...(lonePush ? { legs: { squat: others.reduce((n, d) => n + setsOn(d, [...LEG_PATTERNS]), 0), hinge: others.reduce((n, d) => n + setsOn(d, ['hip_hinge']), 0) } } : {}) })
          }
          if (cap != null) for (const d of days) d.exercises = d.exercises.map(ex => {
            const pulls = days.reduce((n, o) => n + setsOn(o, ['horizontal_pull', 'vertical_pull']), 0)
            return ex.name === LAST_PUSH && ex.sets > Math.max(2, pulls) ? { ...ex, sets: Math.max(2, pulls) } : ex
          })
          // The cap can take one side of the thigh's work (a pregnant beginner's reverse lunge went, and her week held
          // two deadlifts and a leg curl against one box squat), so the thigh is weighed again, inside the cap.
          if (cap != null) balanceThigh(cap)
        }
        // THE LIGHT DAY TAKES SETS (23 Nov 2026, the persona audit's C15; CSCS, mine): a two-day bodyweight week held a
        // 14-set, 30-minute full-body day beside a 6-set, 21-minute squat-and-carry day; a five-day week a 10-set day
        // beside 18. The heaviest day already gives where the week has three days or more (above); a two-day week, or a
        // light day still well under, takes. A day under 60% of the heaviest day's working sets AND under 75% of its
        // minutes takes one set at a time on its smallest exercise with room (role ceilings), while the session stays
        // inside the top of the range and a beginner's 18: never a press while the week pushes as much as it pulls, never
        // a conditioning day (its circuit is its work).
        {
          const sessionMax = getSessionMaximumSeconds(profile.session_duration_preference || '45-60')
          const cap = sessionSetCap(profile, experience) ?? Infinity
          const lifting = (d: WorkoutDay) => d.exercises.length > 0 && d.focus !== 'Conditioning & Core'
            && !d.exercises.some(e => { const x = findEntry(e.name); return x?.mechanics_tier === 'cardio' || x?.movement_pattern === 'cardio' })
          const PUSH = ['horizontal_push', 'vertical_push'], PULL = ['horizontal_pull', 'vertical_pull']
          const weekSets = (ps: string[]) => days.reduce((n, d) => n + d.exercises.reduce((a, e) => { const x = findEntry(e.name); return a + (x && x.mechanics_tier !== 'primer' && ps.includes(x.movement_pattern) ? e.sets : 0) }, 0), 0)
          for (let guard = 0; guard < 24; guard++) {
            const ds = days.filter(lifting)
            if (ds.length < 2) break
            const maxSets = Math.max(...ds.map(d => beginnerWorkingSets(d))), maxMin = Math.max(...ds.map(d => estimateDaySeconds(d)))
            const light = ds.find(d => beginnerWorkingSets(d) < maxSets * 0.6 && estimateDaySeconds(d) < maxMin * 0.75)
            if (!light) break
            const pushHeavy = weekSets(PUSH) >= weekSets(PULL)
            const room = light.exercises
              .map(ex => ({ ex, x: findEntry(ex.name) }))
              .filter(t => { const role = t.x ? slotRole(t.ex, t.x) : null
                return !!t.x && !!role && role !== 'conditioning' && t.x.mechanics_tier !== 'primer' && t.ex.sets < getRoleSetCeiling(role, true)
                  && underItsMainLift(t.ex) && !(pushHeavy && PUSH.includes(t.x.movement_pattern)) })
              .sort((a, b) => a.ex.sets - b.ex.sets)
            // ...and never a set that tips the thigh past 2.5x one way (a knee trainee's light day took its knee drill and
            // Spanish squat to three sets each: quads 9, hamstrings 3).
            const thighOk = (t: { ex: Exercise; x?: ExerciseEntry }, delta = 1) => {
              const side = (ps: string[]) => days.reduce((n, d) => n + d.exercises.reduce((a, e) => { const x = findEntry(e.name); return a + (x && x.mechanics_tier !== 'primer' && ps.includes(x.movement_pattern) ? e.sets + (e === t.ex ? delta : 0) : 0) }, 0), 0)
              const sl = side(['single_leg']) / 2, q = side(['knee_dominant', 'isolation_quad']) + sl, h = side(['hip_hinge', 'isolation_hamstring']) + sl
              return q + h < 8 || (q <= h * 2.5 && h <= q * 2.5)
            }
            const pick = room.find(t => {
              const trial = { ...light, exercises: light.exercises.map(e => (e === t.ex ? { ...e, sets: e.sets + 1 } : e)) }
              return beginnerWorkingSets(trial) <= cap && estimateDaySeconds(trial) <= sessionMax && thighOk(t)
            })
            if (pick) { pick.ex.sets += 1; continue }
            // ...and where the light day has no room (a Push & Press day of three presses in a week already pressing as
            // much as it pulls; an Upper Pull day at every ceiling), the heaviest day gives a set: never its main lift,
            // never below a floor, never pulling the week needs or chest under its four.
            const heavy = [...ds].sort((a, b) => beginnerWorkingSets(b) - beginnerWorkingSets(a))[0]
            const chestWeek = weekSets(['horizontal_push', 'isolation_chest'])
            const give = heavy.exercises
              .map(ex => ({ ex, x: findEntry(ex.name) }))
              .filter(t => { const role = t.x ? slotRole(t.ex, t.x) : null
                return !!t.x && !!role && role !== 'main' && role !== 'conditioning' && t.x.mechanics_tier !== 'primer' && t.ex.sets > getRoleSetFloor(role)
                  && !(PULL.includes(t.x.movement_pattern) && weekSets(PUSH) > weekSets(PULL) - 1)
                  && !((t.x.movement_pattern === 'horizontal_push' || (t.x.movement_pattern as string) === 'isolation_chest') && chestWeek - 1 < 4)
                  && thighOk(t, -1) })
              .sort((a, b) => b.ex.sets - a.ex.sets)[0]
            if (!give) break
            give.ex.sets -= 1
          }
        }
        // THE FILLER SIZES ITSELF ON THE DAY AS IT WILL SHIP (18 Nov 2026).
        // It used to run just BEFORE the balance pass, which then took a set
        // off some days: a day that was long enough when the filler looked
        // landed a minute or two under the time asked for with nothing added.
        // MEASURED on test:session-length's grid (576 loading sessions a
        // tier): 12 / 38 / 27 sessions under the minimum, and 58 of the 65 in
        // the two longer tiers carried no filler at all. The balance pass
        // reads no time and the filler changes no exercise, so the order
        // between them only ever decided what the filler measured.
        applyDurationFiller(days, profile, policy, totalBudgetSeconds, getSessionMinimumSeconds(profile.session_duration_preference || '45-60'))

        // FINAL SAFETY TRIM, against the stated MAXIMUM rather than the
        // midpoint budget the pass above already aimed at.
        //
        // enforceWeeklyPatternBalance is documented as needing to run last —
        // after rotation, periodization and duration trimming have all had
        // their say — and it BUMPS SETS to balance push against pull. It has
        // no idea the duration passes already finished, which is a known and
        // accepted couple-of-minutes drift (BACKLOG). Tempo made those
        // minutes cost more: a 4-1-1 rep is 6s against SECONDS_PER_REP's
        // assumed 3.5, so a bumped 4-set push-up in a Maximal Strength week
        // put two "30-45" sessions at 45.8 minutes — 48 seconds past a
        // ceiling that read 0 before.
        //
        // Deliberately targets the MAXIMUM, not the budget, so it is a
        // backstop and not a second opinion: every day already inside what
        // the trainee asked for is skipped untouched (the trimmer's own
        // first line), and only a day that broke the ceiling gives up rest.
        // Rest is also the one lever this is allowed to pull — trimming sets
        // here would fight the very pass that just set them.
        //
        // AND NOT BEFORE THE OPTIONAL FILLER HAS GONE. Rest is what Ashley
        // ruled on 18 Sep must not pay for time, least of all for optional
        // mobility. (Since 18 Nov 2026 the filler is sized after the balance
        // pass, so a bump can no longer push a filled day over; this stays
        // as the guard on that order.)
        {
          const sessionMaxSeconds = getSessionMaximumSeconds(profile.session_duration_preference || '45-60')
          for (let i = 0; i < days.length; i++) days[i] = yieldFillerTo(days[i], sessionMaxSeconds)
        }
        trimWeekRestForBudget(
          days,
          getSessionMaximumSeconds(profile.session_duration_preference || '45-60'),
          trimLog,
          policy.minLoadedMainLiftRestSeconds,
          profile.training_style || 'hybrid',
        )
        if (profile.session_duration_preference === '20-30') {
          trimShortSessionSets(days, getSessionMaximumSeconds('20-30'), trimLog, getFlaggedJoints(profile.injuries ?? []))
          // ...AND THE THIGH IS WEIGHED AGAIN AFTER IT (26 Nov 2026, CSCS, mine). This trim runs last and may take the
          // main lift's set when nothing else on the day has one to give; on a two-day knee week that was the glute
          // bridge, and the week went from quads 9 to hamstrings 4 (inside the 2.5x band) to 9 to 3 with nothing
          // looking again. Nothing may be ADDED here (the day was just cut to fit), so the heavy side gives a set, down to
          // the trim's own floor of two: the week's knee work went 9 to 3 -> 7 to 3. Do less.
          balanceThigh(0, true)
        }
      }

      // Starting-out weeks progress on DURATION, not load. Everything above
      // has already run and found nothing to do (an activity day carries no
      // exercises, so every per-exercise loop no-ops) — this re-stamps each
      // day's walk with this week's minutes, which is the whole progression.
      if (isStartingOut(profile)) {
        // The whole activity, not just its duration. This used to patch
        // `duration` alone, so every block after the first carried block 1's
        // "Starting where you are — turning up is the whole job for now"
        // beside a number that had moved on twice. startingOutActivity keeps
        // the minutes and the sentence explaining them together.
        const activity = startingOutActivity(blockIndex + 1)
        for (let i = 0; i < days.length; i++) {
          if (!days[i].plannedActivity) continue
          days[i] = { ...days[i], plannedActivity: { ...activity } }
        }
        // THE PATHWAY (his 13 Nov 2026 strategy, slice 3): home strength on two
        // walk days from week 3, balance from 65, a swim or ride he enjoys in
        // place of one walk. Eligibility is this plan's own pool (equipment,
        // injuries, bans), style relaxed: a home circuit is a coaching choice.
        pathwayEligible ??= (() => {
          // (The home circuit uses no kit, so the no-kit pool counts too: it is where the push left for sore wrists lives.)
          const names = new Set([profile, { ...profile, equipment_access: 'bodyweight' as const }].flatMap(p => getConstrainedPool(p, exclusions, { skipStyle: true })).map(e => e.name))
          return (name: string) => names.has(name)
        })()
        const pathwayDays = pathwayWithRuns(applyPathwayWeek(days, weekCounter, profile, pathwayEligible), weekCounter, profile)
        for (let i = 0; i < days.length; i++) days[i] = pathwayDays[i]
      }

      // FINALISATION POINT for this week. Deliberately the LAST thing before
      // the week is handed over, because four separate passes between here
      // and enforceLoadCoherence change `sets` — the weekly pattern-balance
      // pass in both directions, the duration filler, the conditioning
      // progression and the rest trimmer. Reconciling at each of them is the
      // three-copies-of-one-rule failure this file keeps finding; reconciling
      // here holds for writers that do not exist yet.
      // THE LAST HONEST COST CHECK, and the one this week has never had.
      //
      // Every pass above sizes a day against BASE reps. The per-week rep ramp
      // then grows the work inside it — 13-15 becomes 14-16 becomes 16-18 by
      // week 11 — so a day sized to fit in week 1 costs two minutes more in
      // week 11 and nothing ever asked again. That overrun used to be
      // invisible because the rest trimmers were quietly absorbing it; with
      // rest floored to what the exercise needs (Ashley's ruling, 18 Sep
      // 2026) it surfaced as 17 sessions running past the 45 minutes their
      // trainee said they had. The slack was never a fix, only a cover.
      //
      // So: cost THIS week's day exactly as the screen will draw it, and if
      // it runs past the top of the range they chose, shed work — the same
      // priority order every other budget pass uses. Against the MAXIMUM, not
      // the midpoint, so it only bites a day that is genuinely over and never
      // undoes the duration filler's deliberate top-up.
      // A DAY THAT PRESSES ALSO PULLS, WHEN THE WEEK IS PRESS-HEAVY (22 Nov 2026, the persona audit's C18; CSCS, mine): a
      // two-day 20-30 week's second day held a squat, a carry, a press and a plank, no pull, so the week pushed twice what it
      // pulled. The week's own row (with its weight, as prescribed elsewhere this week) joins that day for two sets, before
      // the last time check, which may take it back only if the day cannot hold it.
      if (!isDeload && !sheet) {
        const isPush = (n: string) => ['horizontal_push', 'vertical_push'].includes(findEntry(n)?.movement_pattern ?? '')
        const isPull = (n: string) => ['horizontal_pull', 'vertical_pull'].includes(findEntry(n)?.movement_pattern ?? '')
        const working = (e: Exercise) => findEntry(e.name)?.mechanics_tier !== 'primer'
        const sum = (f: (n: string) => boolean) => days.reduce((n, d) => n + d.exercises.filter(e => f(e.name) && working(e)).reduce((a, e) => a + (e.sets ?? 0), 0), 0)
        const weekPull = days.flatMap(d => d.exercises.filter(e => isPull(e.name) && working(e)))[0]
        if (weekPull && sum(isPush) > sum(isPull) * 1.5) {
          for (let i = 0; i < days.length; i++) {
            const d = days[i]
            if (!d.exercises.some(e => isPush(e.name) && working(e)) || d.exercises.some(e => isPull(e.name) && working(e))) continue
            // A full-body day, or a chest or shoulders day of a split (23 Nov 2026, the persona audit's C18 and C17; CSCS,
            // mine): a 75-year-old's three-day week pressed on two days and rowed three sets on one, and her chest day had an
            // hour with nothing to pull. A row beside a press is the antagonist pairing a coach writes on a pressing day. A
            // Push & Press day stays a pressing day: its week has a pull day of its own.
            if (!/Full Body/.test(d.focus) && d.focus !== 'Chest & Triceps' && d.focus !== 'Shoulders & Abs') continue
            // Never past a session's set cap (the beginner's 18, a bad back's 22): the persona audit's S9 caught this adding
            // two sets to an 18-set beginner day.
            const setCap = sessionSetCap(profile, experience) ?? Infinity
            if (beginnerWorkingSets(d) + 2 > setCap) continue
            // ...in with the day's compounds, never after its isolation work (withCompoundPlaced, 30 Nov 2026).
            const withPull = [...d.exercises, { ...weekPull, sets: 2, superset_label: undefined, rest: weekPull.rest === 'alternate' ? '60s' : weekPull.rest }]
            days[i] = { ...d, exercises: withCompoundPlaced(withPull, withPull.length - 1) }
            pullAddedOn.set(d.day, weekPull.name)
            if (sum(isPush) <= sum(isPull) * 1.5) break
          }
        }
      }
      // THE BALANCE HOLD (from 65) AND PELVIC FLOOR WORK (pregnant) ARE STAMPED BEFORE THE LAST TIME CHECK (22 Nov 2026,
      // the persona audit's C8b). They used to go on after it "so they take nothing away", and so took the clock instead:
      // about half of pregnant and older trainees' plans ran past the time they had asked for, up to ten minutes. The
      // time they need now comes out of the day's accessory work like any other minute (his 18 Sep ruling: protect the
      // rest, do less), never out of the main lift.
      if (!sheet) for (let i = 0; i < days.length; i++) days[i] = withBalanceWork(days[i], profile)
      // Pelvic floor exercises on every training day while pregnant.
      if (isPregnant(profile)) for (let i = 0; i < days.length; i++) {
        const d = days[i]
        if (!d.warmup || d.exercises.length === 0 || d.warmup.mobility.some(m => m.name === PELVIC_FLOOR_WARMUP_ITEM.name)) continue
        days[i] = { ...d, warmup: { ...d.warmup, mobility: [...d.warmup.mobility, { ...PELVIC_FLOOR_WARMUP_ITEM }], total_seconds: d.warmup.total_seconds + PELVIC_FLOOR_WARMUP_ITEM.duration_seconds } }
      }
      if (!sheet) {
        const sessionMaxSeconds = getSessionMaximumSeconds(profile.session_duration_preference || '45-60')
        const flagged = getFlaggedJoints(profile.injuries ?? [])
        const trunkOn = (d: WorkoutDay) => d.exercises.filter(e => { const x = findEntry(e.name); return x?.movement_pattern === 'core' && x.mechanics_tier !== 'primer' }).length
        for (let i = 0; i < days.length; i++) {
          if (days[i].exercises.length === 0) continue
          const setsOn = (d: WorkoutDay, ps: string[]) => d.exercises.filter(e => { const x = findEntry(e.name); return !!x && x.mechanics_tier !== 'primer' && ps.includes(x.movement_pattern) }).reduce((n, e) => n + (e.sets ?? 0), 0)
          const others = days.filter((_, j) => j !== i)
          days[i] = enforceDayDurationBudget(days[i], sessionMaxSeconds, flagged, days.reduce((n, d, j) => n + (j === i ? 0 : trunkOn(d)), 0),
            { push: others.reduce((n, d) => n + setsOn(d, ['horizontal_push', 'vertical_push']), 0), pull: others.reduce((n, d) => n + setsOn(d, ['horizontal_pull', 'vertical_pull']), 0),
              chest: others.reduce((n, d) => n + setsOn(d, ['horizontal_push', 'isolation_chest']), 0) })
        }
      }
      // ...AND A 20-30 SESSION STILL OVER AFTER ALL OF THAT GIVES UP A SET, MAIN LIFT LAST (11 Dec 2026, CSCS, mine). The
      // build-up is now priced at 75 s a set, and the backstop above may not take a main lift under its floor of three, so
      // a 20-30 day at every other floor ran seconds past 30 (the persona audit's #323, week 11). The same rule the 20-30
      // trim already applies (trimShortSessionSets), run once more on the day as it now stands.
      if (profile.session_duration_preference === '20-30' && !sheet) trimShortSessionSets(days, getSessionMaximumSeconds('20-30'), trimLog, getFlaggedJoints(profile.injuries ?? []))

      // PUSHING NEVER RUNS AWAY FROM PULLING (22 Nov 2026, the persona audit's C18; CSCS, mine): on a two-day 20-30 week
      // both presses and the one row sit at their two-set floor (push 4, pull 2), so no set can move and the balance pass
      // gives up. A coach drops the spare press rather than let pushing run to twice the pulling: while the week pushes
      // more than 1.5x what it pulls, a day holding two or more presses gives up its later non-main press. Less work,
      // never more time; never the main lift, never required work, never below three training exercises.
      if (!isDeload && !sheet) {
        const isPush = (n: string) => ['horizontal_push', 'vertical_push'].includes(findEntry(n)?.movement_pattern ?? '')
        const isPull = (n: string) => ['horizontal_pull', 'vertical_pull'].includes(findEntry(n)?.movement_pattern ?? '')
        const sum = (f: (n: string) => boolean) => days.reduce((n, d) => n + d.exercises.filter(e => f(e.name) && findEntry(e.name)?.mechanics_tier !== 'primer').reduce((a, e) => a + (e.sets ?? 0), 0), 0)
        for (let guard = 0; guard < 6 && sum(isPull) > 0 && sum(isPush) > sum(isPull) * 1.5; guard++) {
          const spareOn = (d: WorkoutDay) => d.exercises.filter(e => isPush(e.name) && findEntry(e.name)?.mechanics_tier !== 'primer').length >= 2 && trainingSlotCount(d.exercises.map(e => findEntry(e.name))) > 3
            ? [...d.exercises.keys()].reverse().find(i => { const x = findEntry(d.exercises[i].name); return !!x && isPush(d.exercises[i].name) && x.mechanics_tier !== 'primer' && slotRole(d.exercises[i], x) !== 'main'
              // Required work may go where the day keeps another press of its own plane and the week keeps four chest
              // sets (a beginner's Push & Press day held a bench press, a landmine press and a neutral-grip press, all
              // required, and the week pressed 12 sets to 7).
              && (!blockRequired.has(d.exercises[i].name) || (d.exercises.some((o, j) => j !== i && findEntry(o.name)?.mechanics_tier !== 'primer' && findEntry(o.name)?.movement_pattern === x.movement_pattern)
                && (x.movement_pattern !== 'horizontal_push' || sum(n => ['horizontal_push', 'isolation_chest'].includes(findEntry(n)?.movement_pattern ?? '')) - d.exercises[i].sets >= 4))) })
            : undefined
          const di = days.findIndex(d => d.exercises.filter(e => isPush(e.name) && findEntry(e.name)?.mechanics_tier !== 'primer').length >= 2 && trainingSlotCount(d.exercises.map(e => findEntry(e.name))) > 3)
          if (di < 0) break
          const d = days[di]
          const idx = spareOn(d)
          if (idx == null) break
          days[di] = { ...d, exercises: d.exercises.filter((_, i) => i !== idx) }
        }
        // ...and the time the dropped press took goes to optional mobility, as on any short day (the persona audit's C8a:
        // a 30-45 minute Chest & Triceps day came out at 28 minutes once its second press went).
        applyDurationFiller(days, profile, policy, totalBudgetSeconds, getSessionMinimumSeconds(profile.session_duration_preference || '45-60'))
      }
      // ONE LIFT, ONE WEIGHT A WEEK (22 Nov 2026, the persona audit's C7): a lift on two days of a week at the same reps
      // was priced twice, once from its own history and once from what its slot carried, and a 19-year-old's single-leg
      // leg press read 30 kg a leg on Monday and 17.5 on Friday. A coach writes one number; the lower one, the side the
      // first session of the week can always prove.
      {
        const byKey = new Map<string, { ex: Exercise; entry: ExerciseEntry }[]>()
        for (const d of days) for (const ex of d.exercises) {
          const entry = findEntry(ex.name)
          if (!entry || ex.suggested_load_kg == null || entry.mechanics_tier === 'primer') continue
          const k = `${ex.name}|${ex.reps}`
          byKey.set(k, [...(byKey.get(k) ?? []), { ex, entry }])
        }
        for (const group of byKey.values()) {
          if (group.length < 2) continue
          const low = Math.min(...group.map(g => g.ex.suggested_load_kg as number))
          for (const g of group) if ((g.ex.suggested_load_kg as number) > low) rebuildLoadForExercise(g.ex, g.entry, low)
        }
      }
      reconcilePerSetLoads(days)
      // Balance from 65, stamped after every budget pass so it takes nothing away (warmup.ts withBalanceWork).
      // FROM 28 WEEKS PREGNANT THE WEIGHTS HOLD (his "yes fix all four", 21 Nov 2026), so the plan she reads is the plan
      // the session screen holds her to (PREGNANCY_HOLD_NOTE), on the week as it ships: a lift is clamped to its last loading-week
      // number, and one first seen after 28 weeks holds at its first. After every load pass (coherence, the frozen-load
      // rep bump, the floors), so nothing later can raise it again. Weeks before 28 record each lift's number.
      if (isPregnant(profile)) {
        const weekLate = planWeekIsLate(profile, planStart, weekCounter)
        // ONE CORE for generation and every edit road (late-pregnancy-hold.ts): an easier week is lighter than the held week
        // before it, and from 28 weeks the reference only ever comes down.
        const setsBuilt = weekSets(days, findEntry)
        holdLatePregnancyWeek(days, isDeload, weekLate, pregnancyHoldKgByLift, findEntry, isCalibrationWeek, undefined, helpHolds(profile, planWeekStartDate(planStart, weekCounter)))
        if (!isDeload && !sheet && weekSets(days, findEntry) < setsBuilt) fillShortDays(days, profile)
      }
      // THE RUNS, last of all, so no lifting pass sizes, trims or balances them (running.ts owns their minutes).
      if (runningGoalOf(profile) && !isStartingOut(profile)) {
        const withRuns = withRunDays(days, ladderWeekOf(weekCounter, profile.running_start_week), profile)
        days.splice(0, days.length, ...withRuns)
      }
      // THE CARDIO DAYS (cardio-days.ts, his 24 Nov 2026 "A"), last too, for the same reason: their rounds and minutes
      // are cardio-days.ts's, and no lifting pass may trim them.
      if (!isStartingOut(profile)) {
        const withCardio = withCardioDays(days, profile, w, blockIndex, isDeload)
        days.splice(0, days.length, ...withCardio)
        // THE TRAINING HE ENJOYS (workout-types.ts): his formats, his class-style day and his jump blocks, after every
        // session exists and before the hard-day budget, which counts them (and eases a format he picked as a format).
        if (typePool) days.splice(0, days.length, ...withWorkoutTypes(days, profile, { weekInBlock: w, blockIndex, isDeload, isCalibrationWeek, pool: typePool, classDay: typeClassDay }))
        // THE WEEK'S HARD DAYS (hard-days.ts, B5, the rulebook's C6): at most three, never two in a row; only the hard
        // cardio and conditioning the app added is eased, never his lifting or his sport. Last, after every session exists.
        const capSeconds = getSessionMaximumSeconds(profile.session_duration_preference || '45-60')
        const kept = withIntervalsKept([...days], withinHardDayBudget(days, profile.concurrent_activities, isDeload), profile.concurrent_activities, isDeload, capSeconds, profile.fitness_goal === 'conditioning')
        days.splice(0, days.length, ...(profile.session_duration_preference === '20-30' ? shortDaysInsideTime(kept, capSeconds, profile.fitness_goal === 'fat_loss' && (profile.activity_level === 'sedentary' || profile.activity_level === 'light')) : kept))
      }
      // THE RAMP ITSELF, stamped last on the week as it ships (after every pass that adds, trims or moves a lift), on the
      // main lifts that are still the day's main lifts. A 20-30 minute session keeps its usual build-up (rule 6).
      if (rampKind) {
        const short = profile.session_duration_preference === '20-30'
        // THE MARK AND THE PRICE TRAVEL TOGETHER (the lead's review of 3d32785, L1; restored, both ways). A testing-week
        // ramp is stamped only on a lift that was priced at the estimate as one; and a lift priced at the estimate that
        // ships WITHOUT its mark (a later pass moved, swapped or demoted it) goes back to the testing week's discounted
        // price, so no lift ever ships at the estimate without the ramp that tests it.
        days.splice(0, days.length, ...days.map(d => shipCalibrationRamp(d, rampKind, short, rampLevelFor, rampPricedByDay.get(d.day) ?? new Set<string>(), getSessionMaximumSeconds(profile.session_duration_preference), profile)))
      }
      // (A blueprint day's own drills, and its build-up sets never under the bar, on the week as it ships.)
      if (sheet) days.splice(0, days.length, ...days.map(d => sheet.warmup(blockIndex, d, profile)))
      const runNote = runningWeekNote(days)
      weeks.push({
        week_number: weekCounter,
        block_number: blockIndex + 1,
        week_in_block: w,
        phase_label: phaseConfig.label,
        phase_focus: phaseConfig.focus,
        is_deload: isDeload,
        isCalibrationWeek,
        coach_note: [(() => {
          // A WEEK OF ACTIVITIES HAS NO PHASE COACHING TO GIVE. Making the
          // week loadless swapped "load goes up on the main lifts" for the
          // weightless copy — an improvement, and still untrue: that copy
          // talks about sets close to failure, quality reps and the hardest
          // working sets of the block, none of which exist in a plan that is
          // four walks and three rest days. The walk's own reason IS this
          // week's coaching, and it is already written, already true, and
          // already block-aware. Found by test:says-what-it-contains reading
          // the STORED note rather than the one the browse screen renders —
          // the screen had stopped showing this text, which would have hidden
          // it from every check that only looks at a screen.
          const activityOnly = days.length > 0
            && days.every(d => d.exercises.length === 0)
            && days.some(d => d.plannedActivity)
          if (activityOnly) {
            return days.find(d => d.plannedActivity)?.plannedActivity?.reason ?? ''
          }
          // THE PATHWAY'S STRENGTH WEEKS (slice 3): the walk's reason, then what the home sessions are. Never the
          // phase's lifting copy: there is no load, no deload and no working set to talk about.
          if (isStartingOut(profile)) {
            // The WALK's reason only: once the walks are runs (a running goal), the running line below says the week.
            const withRuns = days.some(d => runOnDay(d))
            const walkReason = days.find(d => d.plannedActivity && !runOnDay(d))?.plannedActivity?.reason
              ?? days.find(d => d.recommendedCardio && !runOnDay(d))?.recommendedCardio?.reason ?? ''
            const strengthWeek = days.some(d => d.exercises.length > 0)
            return [withRuns ? '' : walkReason, strengthWeek ? (withRuns ? PATHWAY_STRENGTH_RUN_NOTE : PATHWAY_STRENGTH_NOTE) : ''].filter(Boolean).join(' ')
          }
          // Decided once per week, from the week that was actually built —
          // see loadlessWeek above, shared with the tempo pass.
          const loadless = loadlessWeek
          const phaseNote = loadless ? phaseConfig.coach_note_loadless : phaseConfig.coach_note
          // No dieting talk on a pregnant plan (15 Nov 2026): her calories are maintenance.
          const goalNote = noteForProfile(loadless ? policy.coachNoteLoadless : policy.coachNote, profile) ?? ''
          // ...and never a harder effort than the week's own sets (periodization.ts noteForEffort).
          return noteForEffort([
            // A DELOAD SAYS IT ONCE. This used to open with its own "Deload
            // week — volume is deliberately cut so you arrive at the next
            // block recovered" and then append buildProgressionNote's
            // "Deload week — load and volume both step back so you arrive at
            // the next block recovered" — the same announcement, the same
            // reason, twice in one paragraph. Found on screen (1 Sep 2026)
            // once the browse redesign stopped burying coach_note in a
            // small banner. The progression note is the one that survives:
            // it distinguishes a loadless deload from a loaded one, which
            // the preamble never did.
            isDeload
              ? ''
              // THE TESTING WEEK SAYS ONE EFFORT (the lead's QA walker, 11 Dec 2026; CSCS, mine): it carried the phase's
              // and the goal's "taken close to failure" beside its own "RPE 6", and the week is priced from sets with 3
              // in reserve (its "About right" is RPE 7). It says only its own instruction; the phase and goal framing
              // move to the first week after it.
              : isCalibrationWeek
                ? ''
                // The goal's own framing shows once per block, alongside the
                // phase's — repeating it every week would bury the phase-specific
                // note under the same paragraph four times over.
                : w === 1 || weeks.some(x => x.isCalibrationWeek && x.block_number === blockIndex + 1 && x.week_in_block === w - 1)
                  ? `${phaseNote} ${goalNote}`
                  : phaseNote,
            buildProgressionNote(w, isDeload, isCalibrationWeek, policy, loadless, days.some(d => d.exercises.some(e => e.calibration_ramp === 'first'))),
          ].filter(Boolean).join(' '), days.flatMap(d => d.exercises.filter(e => e.tier !== 'tier_0_primer').map(e => e.intensity)))
        })(), runNote].filter(Boolean).join(' '),
        label: isDeload
          ? `Week ${weekCounter} — ${phaseConfig.label}: Deload`
          : `Week ${weekCounter} — ${phaseConfig.label} (wk ${w} of block ${blockIndex + 1})`,
        days,
      })
    }
    // THE SAME EXERCISES ALL BLOCK, EVEN WHEN THE CLOCK DECIDES (22 Nov 2026; his 16 Nov ruling "the same exercises all
    // block"): the last time check drops a whole exercise from a day over its maximum, and the rep ramp makes week 3 the
    // longest, so it could drop in week 3 what weeks 1 and 2 kept. An exercise the check took from a day in ANY week of
    // this block comes out of that day in every week of it (the earlier weeks only get shorter).
    if (!sheet) {
      const blockWeeks = weeks.slice(blockStartIndex)
      const loadingWeeks = blockWeeks.filter(w => !w.is_deload)
      const dayNames = new Set(loadingWeeks.flatMap(w => w.days.filter(d => d.exercises.length > 0).map(d => d.day)))
      for (const dn of dayNames) {
        // Only weeks where the day lifts (a run or a moved day is not a dropped exercise).
        // A PULL ADDED IN ONE WEEK IS ADDED IN ALL (23 Nov 2026, the persona audit's C18): the press-heavy rule adds the
        // week's own row to a pressing day only in the weeks that need it (the rep ramp makes week 3 the one), and this
        // pass then took it out of that week too, because the other weeks lacked it. It goes into every loading week of
        // the block where the day lifts and the week rows somewhere, two sets, as that week's own row.
        const added = pullAddedOn.get(dn)
        if (added) for (const w of loadingWeeks) {
          const i = w.days.findIndex(d => d.day === dn)
          const d = w.days[i]
          if (!d || d.exercises.length === 0 || d.exercises.some(e => e.name === added)) continue
          const own = w.days.flatMap(x => x.exercises).find(e => e.name === added)
          if (!own) continue
          // Inside the time asked: the day's other accessory sets give first (never a press or a pull, never below a
          // floor), and a week that still cannot hold it goes without.
          const maxSeconds = getSessionMaximumSeconds(profile.session_duration_preference || '45-60')
          let list = [...d.exercises, { ...own, sets: 2, superset_label: undefined, rest: own.rest === 'alternate' ? '60s' : own.rest }]
          for (let g = 0; g < 8 && estimateDaySeconds({ ...d, exercises: list }) > maxSeconds; g++) {
            const t = list.map((e, k) => ({ e, k, x: findEntry(e.name) })).filter(q => { const role = q.x ? slotRole(q.e, q.x) : null
              return !!q.x && !!role && role !== 'main' && q.x.mechanics_tier !== 'primer' && q.e.sets > getRoleSetFloor(role) && classifyForBalance(q.x.movement_pattern) === null })
              .sort((a, b) => b.e.sets - a.e.sets)[0]
            if (!t) break
            list = list.map((e, k) => (k === t.k ? { ...e, sets: e.sets - 1 } : e))
          }
          if (estimateDaySeconds({ ...d, exercises: list }) <= maxSeconds) w.days[i] = { ...d, exercises: withCompoundPlaced(list, list.findIndex(e => e.name === added)) }
        }
        const lists = loadingWeeks.map(w => w.days.find(d => d.day === dn)?.exercises.map(e => e.name) ?? []).filter(l => l.length > 0)
        if (lists.length < 2) continue
        const everywhere = (n: string) => lists.every(l => l.includes(n))
        // ...and the block's lighter week holds the same exercises its loading weeks do: a deload built from the template
        // kept an exercise the loading weeks' set cap had removed (20 working sets beside 18; persona audit S9).
        for (const w of blockWeeks) for (let i = 0; i < w.days.length; i++) {
          const d = w.days[i]
          // A JUMP BLOCK (workout-types.ts) is not one of the block's exercises: it is held back in the testing week and
          // a week whose day has no room, by its own rules, and never takes the day's other exercises with it.
          if (d.day !== dn || d.exercises.every(e => e.jump_block || everywhere(e.name))) continue
          w.days[i] = { ...d, exercises: d.exercises.filter(e => e.jump_block || everywhere(e.name)) }
        }
      }
    }
    // A PAIR WITH ONE HALF GONE IS NO PAIR (11 Dec 2026): a 20-30 day's second pair can lose a half to a later time trim,
    // leaving "B1" with no B2 (test:short-session, 6 sessions). The label goes, as settle-week.ts clearOrphanedSupersetLabels
    // does after an edit; an alternating rest becomes a rest of its own. Before the muscles' week is settled: its rests are
    // the ones that must fit, and its trim may only cut.
    if (!sheet) for (const w of weeks.slice(blockStartIndex)) for (let i = 0; i < w.days.length; i++) {
      const counts = new Map<string, number>()
      for (const ex of w.days[i].exercises) if (ex.superset_label) counts.set(ex.superset_label[0], (counts.get(ex.superset_label[0]) ?? 0) + 1)
      if (![...counts.values()].some(n => n < 2) && !w.days[i].exercises.some(ex => !ex.superset_label && ex.rest === 'alternate')) continue
      w.days[i] = { ...w.days[i], exercises: clearOrphanedSupersetLabels(w.days[i].exercises) }
      // (Its own rest is longer than half of one: the warm-up's length gives, as everywhere a day runs over.)
      w.days[i] = shortenWarmupToFit(w.days[i], getSessionMaximumSeconds(profile.session_duration_preference || '45-60') + optionalFillerSeconds(w.days[i]), getFlaggedJoints(profile.injuries ?? []))
      if (profile.session_duration_preference === '20-30') trimShortSessionSets(w.days, getSessionMaximumSeconds('20-30'), undefined, getFlaggedJoints(profile.injuries ?? []))
    }
    // EACH MUSCLE'S WEEK IS SETTLED LAST, ONCE A BLOCK (26 Dec 2026, block-volume.ts): nothing after it may add a set.
    if (!isStartingOut(profile)) {
      const mine = weeks.slice(blockStartIndex), sets = () => mine.filter(w => !w.is_deload).map(w => weekSets(w.days, findEntry))
      const before = sets()
      const owned = sheet ? settleSheetBlock(mine, profile, weeks.slice(0, blockStartIndex)) : settleWeeksVolume(mine, profile, exclusions, { required: blockRequired, before: weeks.slice(0, blockStartIndex), neverAdd: isPregnant(profile) && mine.some(w => planWeekIsLate(profile, planStart, w.week_number)) })
      for (const m of owned?.moves ?? []) { const off = /^dropped (.+) \((\w+)\)$/.exec(m); if (off) trimLog?.push({ exercise: off[1], stage: 'structure', reason: `each muscle's week took it off ${off[2]}, block ${blockIndex + 1}` }) }
      if (isPregnant(profile)) {
        // (Against the block before it, whose weeks stand as they are.)
        const late = holdLateWeekSets(weeks, profile, planStart)
        if (sheet) for (const w of mine) reconcilePerSetLoads(w.days); else tidySettledDays(mine, new Set([...late.values()].flatMap(d => [...d])), profile)
        recountWeekSetsHeld(pregnancyHoldKgByLift, before, sets())
      }
    }
  })

  // ONE PLAN START, THE SAME EVERYWHERE (B5e, the lead's review F8). App stamps a new plan's start from its FINISHED week
  // 1 (snapPlanStart over mesocycleData[0].days, and mesocycle-persistence reads it back the same way), which holds the
  // cardio and run days the lifting-only base week above did not. Where the two disagree (a cardio day before the coming
  // Monday keeps "the day you started"), the weeks are dated again from the finished week's start, so every date this
  // plan was built on is the one App saves. Only a pregnancy reads a week's date while generating (planWeekIsLate and
  // the block's late swaps), so only then is the plan built again; nothing else here depends on the start.
  holdGuessedClimb(weeks, profile, entry => holdsAtStated(entry, knownWorkingWeightsFor(profile)) || hasLogged(profile, entry.name) || !!logged?.(entry.name))
  // THE WEEK NOTE SAYS WHAT THE WEIGHTS DO (P1, 20 Dec 2026). The progression sentence was chosen from the week's number
  // and the goal, so "Load goes up this week on the main lifts" sat over main lifts held on the empty bar, and "Weight
  // holds flat by design" over main lifts that climbed (a loaded compound climbs by load whatever the goal, 17 Dec).
  // Measured on every 37th grid plan: 388 of 748 "load goes up" weeks and 329 of 744 "holds flat" weeks were false. Asked
  // here, of the weeks as they ship, after every pass that moves a weight; a deload, a testing week and a block's first
  // week keep their own sentences.
  for (let i = 1; i < weeks.length; i++) {
    const wk = weeks[i]
    if (wk.is_deload || wk.isCalibrationWeek || (wk.week_in_block ?? 0) < 2 || !wk.coach_note) continue
    wk.coach_note = truthfulCoachNote(wk.coach_note, wk.week_in_block === 2 || !!weeks[i - 1].isCalibrationWeek, mainLiftWeekChange(weeks[i - 1], wk))
  }
  if (!planStartAt && isPregnant(profile)) {
    const finished = snapPlanStart(nowIso, weeks[0]?.days)
    if (finished !== planStart) {
      trimLog?.splice(0)
      return buildMesocycle(profile, untouched, basePlanResult, exclusions, trimLog, finished, logged)
    }
  }
  // WAITING FOR A GP: walks and nothing beside them, whatever the passes above added (gp-hold.ts).
  return waitsForGp(profile) ? walksOnly(weeks) : weeks
}


export { MESOCYCLE_WEEK_LABELS }

/**
 * THE KNOWN LIFTS A PLAN IS PRICED FROM: his setup lifts when he skipped the testing week, minus any flagged as
 * implausible (implausibleLifts). One function, so a lift swapped in later is priced from the same numbers as the plan
 * it joins (device test, 29 Nov 2026, the lead's B1 check: with a known squat of 60 kg the plan's barbell squat was
 * 65 kg and a Smith squat swapped in was 85-102.5 kg, from the estimate alone).
 */
export function knownWorkingWeightsFor(profile: UserProfile): KnownWorkingWeights | undefined {
  if (!profile.skip_calibration_week) return undefined
  const flaggedLifts = new Set(implausibleLifts(profile, resolveBodyBasis(profile).assumed).map(f => f.lift))
  return {
    squat: flaggedLifts.has('squat') ? undefined : profile.known_squat_kg,
    bench: flaggedLifts.has('bench') ? undefined : profile.known_bench_kg,
    deadlift: flaggedLifts.has('deadlift') ? undefined : profile.known_deadlift_kg,
  }
}
