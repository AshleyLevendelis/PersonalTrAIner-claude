import { equipmentTierFor, ownsKitItem, type KitItem } from './kit-list'
import { knownTrainingLevel, knownLevelOf } from './training-level'
import type { TrainingExperience, UserProfile } from './types'
import { getExerciseEntry, INJURED_JOINTS, type ExerciseEntry } from './exercise-db'
import { KNOWN_WEIGHT_REFERENCE_REPS, KNOWN_WEIGHT_REFERENCE_RPE, percentOf1RM } from './working-weight'
import { isPregnant, healthConditionsKnown, strainHeld, hasHealthCondition, HELD_BACK_PRICE_RPE } from './health-conditions'
import { injuriesKnown } from './injuries-known'
import { RAMP_PRICE_BASIS } from './coach-voice'
import { BLUEPRINTS_IN_BUILD } from './plan-source'
import { ON_A_PIN, PRICES } from './session-blueprints'
import { dumbbellStepKg, onRackOf, onTheRackKg } from './dumbbell-rack'

// ---------------------------------------------------------------------------
// LOAD PRESCRIPTION
// ---------------------------------------------------------------------------
// An RPE target tells someone how hard a set should feel. It does not tell a
// beginner what to put on the bar, and "just pick something and adjust" is the
// single most common reason people bounce off a program in week one.
//
// This module produces a STARTING ESTIMATE, deliberately conservative. It is
// not a 1RM calculator and must never be presented as one — we have no lifting
// history for a new user, only bodyweight, sex, age and self-reported
// experience. The honest framing is "start here and let the RPE target correct
// you", and every output carries that framing with it.
//
// Once real set logs exist, history should override this entirely.
//
// REBUILD NOTE (capability-model round): the previous version anchored every
// estimate to a flat "% of bodyweight at ~RPE 8" multiplier, then passed it
// through THREE separate compensating clamps (a first-block 0.6x ceiling, a
// calibration-week 0.45x ceiling, and an absolute CATEGORY_CAPS_KG cap) to
// paper over how far off that flat multiplier could land. Stacked together,
// those clamps are what produced "2kg curls" and "4kg shrugs" for real
// working sets — not a rounding error, the compounding of three separate
// safety nets that were each reasonable alone. This version replaces the
// source (a real bodyweight-relative strength-standards table, by sex and
// experience, converted to a working weight via an actual RPE/reps -> %1RM
// relationship) so the clamps are no longer needed to keep numbers sane, and
// deletes them.

/**
 * Provenance of a load prescribed by this module. The UI adds 'logged' on
 * top once real session history exists — see LoadChip's LoadSource.
 */
export type PrescribedLoadSource = 'estimate' | 'known_weight' | 'assumed_body'

/**
 * "Is this number still a guess?" — the question every UI and derivation
 * call site was really asking when it compared against 'estimate'. Adding
 * 'assumed_body' silently broke each of those comparisons in the direction
 * that matters (the LEAST trustworthy state would have read as the most),
 * so the test lives here once rather than in five string equalities.
 *
 * `undefined` counts as unverified: legacy rows written before load_source
 * existed are estimates, and rows are JSONB inside mesocycle_weeks.days, so
 * old ones are still out there.
 */
export function isUnverifiedLoadSource(source: string | undefined): boolean {
  // A later block priced from a ramp's sets is an estimate too (M2): never read as verified.
  return source == null || source === 'estimate' || source === 'assumed_body' || source === 'ramp_estimate' || source === 'log_forecast' || source === 'first_time'
}

/** THE SOURCE A SCREEN DRAWS (M2): a later block priced from a ramp's sets is an estimate on every chip and warm-up,
 *  with the estimate's own words; only the coach is told where the estimate came from (coach-load-source.ts). */
export function shownLoadSource<S extends string>(source: S | 'ramp_estimate' | 'log_forecast' | undefined): Exclude<S, 'ramp_estimate' | 'log_forecast'> | 'estimate' | undefined {
  // A week ahead forecast from his log (reforecast.ts) is the plan's suggestion until he lifts it: an estimate on screen.
  return source === 'ramp_estimate' || source === 'log_forecast' ? 'estimate' : source as Exclude<S, 'ramp_estimate' | 'log_forecast'> | undefined
}

export interface PerSetLoad {
  set_number: number
  load_kg: number
  display: string
}

export interface LoadPrescription {
  /** null when the movement is not externally loaded (push-ups, planks). */
  starting_weight_kg: number | null
  display: string
  basis: string
  /**
   * Where starting_weight_kg came from:
   *
   *   'known_weight'  anchored to a working weight the trainee reported at
   *                   onboarding — real, verified data about THIS person.
   *   'estimate'      a population standards-table guess built from body
   *                   metrics they actually gave us (however it was
   *                   subsequently ramped/capped/dampened — calibration, the
   *                   unverified per-week step and a plain fresh estimate are
   *                   all still unverified, but they are about their body).
   *   'assumed_body'  the same standards guess, except one or more of the
   *                   body metrics behind it was never given and had to be
   *                   substituted (see resolveBodyBasis). Held under the
   *                   standards number for as long as that stays true.
   *
   * The third state exists because 'estimate' was being used for both of the
   * last two, which is how a woman who declined her weight was handed a man's
   * squat under the word "suggested".
   *
   * UI layers that also know about logged history (the live progression
   * engine) layer a fourth 'logged' state on top of this; prescribeLoad has
   * no visibility into that.
   */
  load_source: PrescribedLoadSource
  /**
   * Per-set breakdown for externally-loaded work — null under the same
   * conditions as starting_weight_kg (bodyweight movement, uncategorizable
   * exercise). The last entry always equals starting_weight_kg.
   */
  per_set: PerSetLoad[] | null
  /**
   * What, if anything, is holding this number where it is — so a week that
   * repeats can be told apart BY CAUSE. The scorer still counts a held bar as
   * a held bar (Ashley's ruling); this is so the measurement can say whether
   * the app already knows why.
   *   'implement'  clamped by the improvised-implement safety ceiling, or (forced path only, 12 Dec 2026) by the
   *                implement's realistic table ceiling
   *   'stated_limit'
   *                sitting AT the heaviest dumbbell or kettlebell the trainee
   *                has told us they own. Added 9 Oct 2026: before it, a
   *                dumbbell pinned at a stated 24kg read as held by nothing —
   *                or, once the ramp arrived, as 'ceiling', whose sentence
   *                promises "log a set and the number can start moving
   *                again", which is untrue of somebody with nothing heavier
   *                to pick up. "At", not "clamped to": a week re-anchored to
   *                the limit from a logged set never passes through the clamp
   *                and is held by it all the same.
   *   'floor'      the estimate sat below the equipment floor (bar only,
   *                lightest pair) and was rounded UP to it
   *   'ceiling'    the unverified ramp has caught up with the standards
   *                estimate and Math.min holds it there — the state the
   *                `basis` sentence describes as "this is as far as the
   *                estimate goes"
   *   null         nothing is holding it
   * The binding one wins when several apply (an implement cap or a floor is
   * the number on the screen whatever the ramp did).
   */
  hold: 'implement' | 'stated_limit' | 'floor' | 'ceiling' | null
}

/**
 * Working weights the trainee reported during onboarding for the three big
 * barbell lifts. Keyed by movement family, not exact exercise — a Goblet
 * Squat anchors off known_squat_kg the same as a Barbell Squat does, because
 * the point is "here is roughly what this trainee can move in this pattern,"
 * not an exact-exercise lookup.
 */
export interface KnownWorkingWeights {
  squat?: number
  bench?: number
  deadlift?: number
}

export interface LoadPrescriptionOptions {
  /** With `share`: the table read at his own level, not the one the testing week reads (an advanced lifter's own price). */
  ownLevel?: boolean
  /** A blueprint plan's week: how much of the estimate it is at (blueprint-load.ts). The table is read at the level the testing week reads. */
  share?: number
  /**
   * The RPE/effort label this exercise is actually prescribed at for this
   * specific week, e.g. 'RPE 5-6' or 'RPE 8-9'. Fed into percentOf1RM below
   * along with the actual rep range — a phase asking for RPE 5-6 at 13-17
   * reps and a phase asking for RPE 8-9 at 6-8 reps need very different
   * fractions of the lifter's estimated 1RM, not just "RPE went down so
   * knock a flat percentage off."
   */
  targetRpeLabel?: string
  /**
   * Whether this is the trainee's first block on this program — i.e. we have
   * never seen them lift. No longer clamps the estimate (see REBUILD NOTE
   * above) — kept for API compatibility and because a future safety feature
   * may want it — but the accuracy of the estimate now comes from the
   * standards model itself, not from capping unverified numbers.
   */
  isFirstBlock?: boolean
  /** Number of working sets prescribed, used to build the per-set breakdown. Defaults to 1. */
  sets?: number
  /**
   * The current periodization phase (e.g. 'strength', 'power', 'hypertrophy').
   * Only compounds in a 'strength' or 'power' phase ramp progressively across
   * sets; everything else — other phases, or any accessory/isolation work —
   * gets a flat, straight-set weight. Omit outside the mesocycle (the base,
   * un-periodized plan has no phase and always uses straight sets).
   */
  phase?: string
  /**
   * True for week 1 of a trainee's first block when they told onboarding
   * they don't know their numbers. Applies an experience-tiered conservatism
   * multiplier on top of the standards-derived estimate (see
   * CALIBRATION_WEEK_CONSERVATISM_BY_EXPERIENCE) — the point is to start
   * meaningfully under an unverified number, not to override the RPE/reps
   * math with an artificial ceiling the way the old hard clamp did. Skipped
   * for a known working weight, which isn't an unverified guess this exists
   * to protect against.
   */
  isCalibrationWeek?: boolean
  /**
   * A testing-week MAIN lift carrying the calibration ramp (calibration-ramp.ts, Builder B5g, 12 Dec 2026). SINCE 21 DEC
   * 2026 (Builder D1) it is priced like every other testing-week lift, AT the testing week's discount (passed WITH
   * isCalibrationWeek): an unverified target set is aimed where most people who give his answers can land it, and the
   * build-up and set 1's answer take it up from there. It changes the "Why this weight" line, never the number.
   */
  calibrationRamp?: boolean
  /**
   * Every loading week after calibration, for an exercise with no known
   * working weight — the load this same exercise resolved to on its last
   * loading week (deload weeks excluded). The result is that value plus one
   * unverifiedRampStepKg step, capped by this week's fresh standards
   * estimate (see UNVERIFIED_RAMP_STEP_KG's doc comment) — never a re-snap
   * to the full estimate. Mutually exclusive with forceStartingWeightKg in
   * practice (the caller picks one path per exercise per week) and, like
   * isCalibrationWeek, ignored when the load comes from a verified known
   * working weight.
   */
  unverifiedPreviousLoadingWeekKg?: number
  /**
   * IS THE ESTIMATE A CEILING ON THAT STEP? (17 Dec 2026, docs/plans/weekly-progression.md; the rulebook's Decision 1, his
   * 11 Dec "yes, go ahead with all six changes": the estimate is a hypothesis to test, not a ceiling.) Default true, the
   * old rule, for a lift with no history of its own (a swap, a rotation, a lift new to the slot: the estimate is all the
   * app knows about it). Generation passes false for a lift stepping from ITS OWN last loading week, for a lifter who may
   * progress freely (printedCeilingHolds in exercise-plan.ts): the step is then one real step of the implement
   * (getLoadIncrementKg), every loading week, past the estimate.
   */
  estimateCeiling?: boolean
  /**
   * THE PREVIOUS WEEK IS THIS LIFT'S OWN (25 Dec 2026, plans-to-nine wave 1; the lead's CSCS decision). A lifter held at the
   * estimate steps toward it one real step a week, the step everyone else takes: the old fixed step (5 kg on any bar) had
   * a man with high blood pressure climbing 5 kg a week beside 2.5 kg for the same man without it. A lift new to the slot
   * keeps the fixed step.
   */
  ownHistory?: boolean
  /**
   * Verified working weights from onboarding ("I know my numbers"). When the
   * exercise's movement family has an entry here, it replaces the
   * standards-table estimate as the anchor — real, self-reported data, not
   * a population guess for a stranger. Treated as an approximate 10-rep,
   * RPE-8 working weight and scaled to whatever this week's actual reps/RPE
   * are via the same percentOf1RM relationship used everywhere else.
   */
  knownWorkingWeights?: KnownWorkingWeights
  /**
   * Skips the estimate entirely and uses this number as the top-set weight
   * (still plate-rounded, still run through the per-set ramp builder). Used
   * by the within-block double-progression ramp in generateMesocycle() —
   * week 2/3 are "week 1's baseline + N increments," not a fresh estimate —
   * and by the live logged-history override once real set data exists.
   * `targetRpeLabel` should still be passed alongside this for phase/RPE
   * display purposes even though it no longer affects the number.
   */
  forceStartingWeightKg?: number
  /**
   * THE FORCED WEIGHT WAS CAPPED BY printedClimbCapKg (the lead's third review, 18 Dec 2026; CSCS, the lead's): a forced or
   * stated week the cap bound is a HOLD. The caller rounded it DOWN to the plate (capToPlateKg), the row is held
   * ('ceiling': "log a set and it can move again"), and generation repeats the week before, weight and reps. 'backstop'
   * for a lifter climbing past the estimate, 'estimate' for one the app may not progress freely (printedCeilingHolds).
   */
  forcedCapHeld?: 'backstop' | 'estimate'
  /**
   * A PROBE, NEVER PRINTED (estimateEffectiveTotalKg, the rotation guard's yardstick): the table-ceiling warning stays
   * quiet. Traced 18 Dec 2026 (the lead's lead): the "Dumbbell Hip Thrust computed 78-82 kg, above the 48 kg ceiling"
   * warning came only from this probe, for advanced lifters whose hip thrust outgrows one dumbbell. No printed row
   * carried it; the clamp still applies to the probe's number.
   */
  quietTableCeiling?: boolean
  /**
   * The prescribed rep range for this exercise this week, e.g. '8-12'. Now
   * does double duty: it's the actual input to percentOf1RM (not just cosmetic
   * text for the progression-basis message), so an inaccurate or missing
   * value directly affects the load, not just the wording.
   */
  repRangeLabel?: string
  /**
   * Whether THIS exercise's weight is actually the thing climbing week to
   * week within the block, independent of `forceStartingWeightKg` being
   * set. generateMesocycle always forces a number for weeks 2-3 (baseline,
   * possibly plus increments) — but for 'reps'/'maintain' goal policies (and
   * any bodyweight movement) that forced number is the SAME baseline every
   * week; reps are the real lever. Without this, `basis` told every trainee
   * "hit your reps, add load next time" even on exercises the engine will
   * never add load to. Defaults true (the pre-existing behavior) for any
   * caller that doesn't pass it.
   */
  loadIsProgressing?: boolean
}

// ---------------------------------------------------------------------------
// Strength standards — 1RM as a multiple of bodyweight
// ---------------------------------------------------------------------------
// Approximate population strength standards in the shape published strength-
// standards sites (strengthlevel.com, symmetricstrength.com) use — an
// Untrained/Novice/Intermediate/Advanced ladder of 1RM-to-bodyweight ratios,
// collapsed onto this app's four experience tiers, split by sex. These are
// population averages for a genuine 1-rep max, not a working weight — the
// working weight for an actual prescribed set is derived from these via
// percentOf1RM() below, using the exercise's real rep range and RPE target.
//
// Values are directional approximations of commonly-cited standards, not a
// scrape of any single source: squat/deadlift/bench are the three most
// consistently published lifts and anchor the shape of the table; overhead
// press and row are sized relative to bench using their typical published
// ratios (OHP ~60-65% of bench, row ~100-110% of bench at every tier).

export type LiftFamily = 'squat' | 'bench' | 'deadlift' | 'overhead' | 'row'

// EXPORTED so lift-plausibility.ts can judge a stated weight against the
// same numbers the app prescribes from. A second copy of the figures that
// decide whether a load is safe is exactly the drift this repo keeps finding.
export const STRENGTH_STANDARDS_1RM_PER_BW: Record<LiftFamily, Record<'male' | 'female', Record<TrainingExperience, number>>> = {
  squat: {
    male: { beginner: 0.75, novice: 1.25, intermediate: 1.5, advanced: 2.0 },
    female: { beginner: 0.5, novice: 0.75, intermediate: 1.0, advanced: 1.5 },
  },
  bench: {
    male: { beginner: 0.5, novice: 0.75, intermediate: 1.0, advanced: 1.5 },
    female: { beginner: 0.27, novice: 0.45, intermediate: 0.6, advanced: 0.85 },
  },
  deadlift: {
    male: { beginner: 1.0, novice: 1.5, intermediate: 2.0, advanced: 2.5 },
    female: { beginner: 0.65, novice: 1.0, intermediate: 1.35, advanced: 1.75 },
  },
  overhead: {
    male: { beginner: 0.35, novice: 0.5, intermediate: 0.65, advanced: 0.9 },
    female: { beginner: 0.2, novice: 0.3, intermediate: 0.4, advanced: 0.55 },
  },
  row: {
    male: { beginner: 0.5, novice: 0.75, intermediate: 1.0, advanced: 1.25 },
    female: { beginner: 0.3, novice: 0.45, intermediate: 0.6, advanced: 0.8 },
  },
}

/**
 * "Derived family" compounds — real working lifts, but not one of the five
 * standards lifts above. Each is a fixed scale of a parent lift's 1RM: a
 * goblet squat (single dumbbell/kettlebell at the chest) is nowhere near a
 * barbell back squat's load; a leg press moves far MORE than a back squat
 * (seated, partial ROM, no stabilizer demand); a lat pulldown tracks a row;
 * an RDL/good-morning/heavy kettlebell swing sits under a full deadlift.
 */
const DERIVED_COMPOUND_SCALE: Record<string, { parent: LiftFamily; scale: number }> = {
  pulldown: { parent: 'row', scale: 1.0 },
  leg_press: { parent: 'squat', scale: 2.2 },
  goblet_squat: { parent: 'squat', scale: 0.35 },
  hinge_accessory: { parent: 'deadlift', scale: 0.55 },
  // Ashley's ruling, given the resulting weights rather than the multiplier:
  // an 85kg man doing sets of 15 gets 32kg advanced, 26kg intermediate, 14kg
  // starting out; a 60kg woman 12kg. Nobody is pinned to the 48kg implement
  // ceiling any more (was 19 of 48 sampled profiles). Calibrated for general
  // fitness rather than for a dedicated kettlebell athlete, and the direction
  // of the change is downward, which is the safe direction for a lift nobody
  // has verified a working weight for.
  kettlebell_swing: { parent: 'deadlift', scale: 0.22 },
  // Two-dumbbell unilateral leg work (walking lunge, step-up, split squat,
  // Bulgarian split squat) was falling through to the generic 'squat'
  // category via movement_pattern 'single_leg' — anchoring a per-hand
  // dumbbell number to the SAME 1RM a barbell back squat uses, then only
  // halving it for "per hand". An advanced lifter with a 180kg squat got
  // ~55kg per hand for 15-rep walking lunges (a review-flagged "88kg of
  // dumbbells for a 30-rep unilateral set... grip and mid-back fail long
  // before the legs"). These lifts are stability- and grip-limited, not
  // leg-strength-limited the way a bilateral back squat is — a real working
  // pair tops out well under half of squat 1RM, total.
  single_leg_dumbbell: { parent: 'squat', scale: 0.4 },
}

/**
 * Isolation/accessory loads are NOT bodyweight-relative on their own — a
 * coach sizes a curl as "start around a quarter of your bench," not as a
 * fraction of bodyweight. Each entry is a fixed fraction of a related
 * compound's 1RM — but unlike the compound categories, that fraction is
 * calibrated to represent a REFERENCE WORKING WEIGHT (an achievable ~10-rep,
 * RPE-8 set), not a theoretical 1RM. Isolation movements are technique- and
 * joint-position-limited, not truly limited by a testable 1-rep max the way
 * a squat is — treating the fraction as a 1RM and then ALSO discounting it
 * through percentOf1RM (which itself already encodes an ~77% discount at
 * the 10-rep/RPE-8 reference point) double-discounts the number. That
 * double-discount is exactly what produced "2kg curls" and "2kg lateral
 * raises" even after raising these fractions once — the fraction was
 * correct for a 1RM interpretation, but was being treated as one and THEN
 * cut again. See resolveIsolationReferenceKg below for how this is applied.
 */
const ISOLATION_FRACTION_OF_COMPOUND: Record<string, { parent: LiftFamily; fraction: number }> = {
  isolation_bicep: { parent: 'bench', fraction: 0.28 }, // curls: a solid 10-rep working set is roughly a quarter of a bench working weight
  isolation_tricep: { parent: 'bench', fraction: 0.32 }, // pushdowns/extensions — triceps are the smaller presser muscle but the movement is more mechanically efficient than a curl
  isolation_chest: { parent: 'bench', fraction: 0.38 }, // flyes/pec deck — a real working weight, not a curl-sized number
  isolation_shoulder: { parent: 'bench', fraction: 0.19 }, // lateral raises, per hand — small lever arm, genuinely light relative to pressing strength, but not a 2kg toy
  // shrugs: the fraction is a BAR's total (a dumbbell pair is 0.8 of it, ISOLATION_PAIR_FROM_BAR; corrected 4 Dec 2026:
  // this said "per hand (DB) or total (barbell)", and the per-side halving made a pair carry the whole bar figure) —
  // traps are strong but this is a short-ROM isolation move, not a hinge
  shrug: { parent: 'deadlift', fraction: 0.42 },
  isolation_quad: { parent: 'squat', fraction: 0.4 }, // leg extension — single-joint but quads are a large muscle group
  isolation_hamstring: { parent: 'deadlift', fraction: 0.3 }, // leg curl
  isolation_calf: { parent: 'squat', fraction: 0.65 }, // calves are strong relative to most isolation work
  // REAR DELTS — same fraction as the side delt above, deliberately. The two
  // heads are comparable in size and lever, and the per-side halving already
  // separates the implements: a dumbbell rear-delt fly is per hand and lands
  // on the same number as a lateral raise, while a cable face pull or a pec
  // deck is a total and lands at roughly double. Before this they had no case
  // in categorize's isolation switch at all and fell to its isolation_chest
  // default — 0.38 of a BENCH PRESS. Measured: Face Pulls at 20/27.5/42.5kg
  // for novice/intermediate/advanced, a pressing number attached to a
  // rotator-cuff movement.
  isolation_rear_delt: { parent: 'bench', fraction: 0.19 },
  // LAT ISOLATION — straight-arm pulldowns and the like. Anchored to the ROW
  // family rather than bench, which is the whole point: this work is limited
  // by pulling strength, and pricing it off pressing strength is how a
  // straight-arm pulldown ended up at a cable-fly weight. The fraction sits
  // near the bicep's relationship to bench for the same reason — a long lever
  // with the elbow locked out is a weak position, not a rowing position.
  isolation_lat: { parent: 'row', fraction: 0.28 },
  carry: { parent: 'deadlift', fraction: 0.35 }, // farmer's/suitcase carry per hand — grip/bracing limited, not a true hinge 1RM
  // An overhead carry is a loaded static hold overhead — pressing-capacity
  // limited, not grip/hinge limited like a farmer's or suitcase carry. It
  // was falling into the generic 'carry' bucket above (name match on
  // "carry"), anchoring it to DEADLIFT — a review caught a "36kg overhead
  // carry" prescribed to a client whose Arnold Press was 10kg per hand:
  // "if you can't press 10kg overhead for reps, you cannot hold 36kg
  // overhead and walk." A held overhead load can exceed a strict-press
  // working weight somewhat (no concentric rep to complete), but it must
  // still track pressing strength, not hinge strength.
  overhead_carry: { parent: 'overhead', fraction: 0.85 },
}

/**
 * A DUMBBELL PAIR FROM A BAR'S FIGURE (4 Dec 2026; CSCS, the lead's: his advanced-profile shrugs printed ~38 kg per hand
 * for 2 x 15-18 at RPE 6-7, too heavy). These categories' fractions are a BAR's or a stack's working weight (a barbell
 * shrug, a barbell curl, a skull crusher or pushdown, a fly machine), and the per-side halving handed each hand half of
 * it: a pair carried 100% of the bar figure. A pair of dumbbells is 80-90% of the barbell version (no shared bar to
 * balance, each arm alone; at 15+ reps grip limits a shrug further), so the pair takes 0.8, the same number the app
 * already uses to price a never-logged pair from a logged bar (related-lift-price.ts BARBELL_TO_DUMBBELL_PAIR).
 * NOT here: lateral raises and rear-delt flyes (their fraction was set per dumbbell: 8-12 kg a hand for an 85 kg man),
 * carries (a held load, grip-limited, set per hand), and rows (below).
 */
export const DUMBBELL_PAIR_OF_BAR = 0.8
const ISOLATION_PAIR_FROM_BAR: ReadonlySet<string> = new Set(['shrug', 'isolation_bicep', 'isolation_tricep', 'isolation_chest'])
/**
 * A PAIR PRESS IS NOT A BAR PRESS EITHER (4 Dec 2026, the lead's CSCS ruling): a dumbbell bench or overhead press moves
 * about 80-90% of the bar (each arm stabilises alone, longer range), so a pair takes 0.85 of the bar figure. An advanced
 * 85 kg man had a 42 kg-a-hand dumbbell bench beside a 90 kg bar. Rows keep the bar's share: a one-arm row lets each hand
 * carry close to it. A ONE-ARM press (a dumbbell or kettlebell in one hand) takes the same share: one hand moves no more
 * than each hand of a pair (test:machine-pack and test:exercise-library: a one-arm press had priced over its pair model).
 */
export const DUMBBELL_PAIR_PRESS_OF_BAR = 0.85
const PRESS_PAIR_FROM_BAR: ReadonlySet<string> = new Set(['bench', 'overhead'])

/**
 * What share of its bar figure this lift is priced at: 0.8 for an isolation pair, 0.85 for a pressing pair, else 1. A
 * pass that carries or compares a weight across implements reads it through this, so a pair is set against the bar it
 * was priced from rather than read as a lighter lift (a block change from a dumbbell to a barbell floor press carried
 * 2 x 34 kg = 68 onto the bar where the bar figure is 80).
 */
export function pairPriceFactor(entry: ExerciseEntry): number {
  const mode = loadingMode(entry)
  const category = categorize(entry)
  // A one-arm press is priced at the pair-press share too (see DUMBBELL_PAIR_PRESS_OF_BAR), so it is read through it.
  if (mode === 'single_implement' && isPerSideLoad(entry) && category && PRESS_PAIR_FROM_BAR.has(category)) return DUMBBELL_PAIR_PRESS_OF_BAR
  if (mode !== 'dumbbell') return 1
  if (category && ISOLATION_PAIR_FROM_BAR.has(category)) return DUMBBELL_PAIR_OF_BAR
  if (category && PRESS_PAIR_FROM_BAR.has(category)) return DUMBBELL_PAIR_PRESS_OF_BAR
  return 1
}

/**
 * Isolation work whose load IS the trainee, sized against the trainee.
 *
 * A single-leg calf raise with a dumbbell in one hand is not a machine calf
 * raise with less iron on it. On one foot, that leg already carries the whole
 * body before the dumbbell exists; the dumbbell is what goes ON TOP of
 * bodyweight, so it has to be priced as a fraction of bodyweight — exactly
 * the reasoning prescribeAddedLoad uses for a weighted pull-up or dip.
 *
 * Until 6 Sep 2026 it shared isolation_calf's 0.65 × squat anchor, which is
 * calibrated for a MACHINE where the machine supplies all the load. Measured:
 * an 80kg intermediate man was told to balance on a step holding 36kg in one
 * hand; advanced wanted 60kg and was silently clamped to the 48kg implement
 * ceiling. Across three corpora it was the only exercise in the catalogue that
 * reached its implement ceiling for an ordinary body (56 of 240 grid cells;
 * 100% of the plan-quality sweep's 88,046 clamp warnings). Grip and balance
 * give out long before a calf does — it was a number, not a prescription.
 *
 * Values are the REFERENCE working weight (~10 reps at RPE 8), the same
 * convention as ISOLATION_FRACTION_OF_COMPOUND, and they are the number IN
 * THE HAND — see BODYWEIGHT_ANCHORED_PER_SIDE for why prescribeLoad must not
 * halve them again. Age-tapered like every other isolation reference, via the
 * same ageAdjustment the parent-lift path applies.
 *
 * Ashley's ruling, 6 Sep 2026, given the resulting weights rather than the
 * multiplier (docs/plans/the-48kg-calf-raise.md): see that doc for the table
 * she was shown and which column she chose.
 */
const ISOLATION_FRACTION_OF_BODYWEIGHT: Record<string, Record<TrainingExperience, number>> = {
  single_leg_calf: { beginner: 0.06, novice: 0.10, intermediate: 0.16, advanced: 0.22 },
}

/**
 * Categories whose reference weight is already the per-side figure.
 *
 * The standards model produces a TOTAL and prescribeLoad halves it for any
 * per-side movement (isPerSideLoad). A bodyweight-anchored single-leg lift has
 * no meaningful total — "22% of bodyweight" describes the one dumbbell in the
 * one hand — so it is written per side and skips that halving. Declared next
 * to the table rather than special-cased by name at the halving site, so a
 * second bodyweight-anchored category cannot be added to one and forgotten by
 * the other.
 */
const BODYWEIGHT_ANCHORED_PER_SIDE: ReadonlySet<string> = new Set(Object.keys(ISOLATION_FRACTION_OF_BODYWEIGHT))

/**
 * Extracts a numeric effort value from an RPE label like 'RPE 6-7' or a bare
 * 'RPE 7'. Falls back to a conservative mid-range guess if unparseable —
 * defaulting light is the safe failure mode here, not defaulting heavy.
 */
function parseRpeMidpoint(label: string | undefined): number {
  if (!label) return 6
  const range = label.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/)
  if (range) return (parseFloat(range[1]) + parseFloat(range[2])) / 2
  const single = label.match(/(\d+(?:\.\d+)?)/)
  if (single) return parseFloat(single[1])
  return 6
}

/**
 * THE MAX A PRINTED WEEK STANDS FOR, AND THE WEIGHT A MAX STANDS FOR AT ANOTHER RANGE (17 Dec 2026, weekly progression).
 * One relationship both ways, the one every price here uses (percentOf1RM: reps plus the reps left at the week's RPE), so
 * a block's best week converts to the next block's reps with no extra discount (the plan's step 5). Null where the label
 * is not a rep count (a carry's metres, a hold's seconds).
 */
export function impliedMaxKg(kg: number, repsLabel: string | undefined, rpeLabel: string | undefined): number | null {
  const reps = parseRepsMidpoint(repsLabel)
  if (reps == null || !(kg > 0)) return null
  // WORKING BACK TO A MAX, A MISSING EFFORT IS READ AS RPE 8, NOT 6 (the lead's review of weekly progression job 1, 18 Dec
  // 2026). parseRpeMidpoint's 6 is the light side when pricing a weight FROM a max; read the other way it claims four
  // reps in reserve he may not have had and inflates the max. RPE 8 (two left) is the plan's usual working effort.
  const rpe = rpeLabel && /\d/.test(rpeLabel) ? parseRpeMidpoint(rpeLabel) : MAX_READ_DEFAULT_RPE
  return kg / (percentOf1RM(reps, rpe) / 100)
}
/** The effort a weight with no effort label is read at when it is turned back into a max (impliedMaxKg). */
const MAX_READ_DEFAULT_RPE = 8
export function weightForMaxKg(maxKg: number, repsLabel: string | undefined, rpeLabel: string | undefined): number | null {
  const reps = parseRepsMidpoint(repsLabel)
  if (reps == null || !(maxKg > 0)) return null
  return maxKg * percentOf1RM(reps, parseRpeMidpoint(rpeLabel)) / 100
}

/** Midpoint of a rep range like '9-13' or a bare '9' — null when it isn't a rep count (time/distance prescriptions). */
function parseRepsMidpoint(label: string | undefined): number | null {
  if (!label) return null
  const range = label.match(/^(\d+)\s*-\s*(\d+)$/)
  if (range) return (parseInt(range[1], 10) + parseInt(range[2], 10)) / 2
  const single = label.match(/^(\d+)$/)
  if (single) return parseInt(single[1], 10)
  return null
}

/**
 * %1RM for a given rep count performed at a given RPE, using the standard
 * reps-in-reserve model: RPE R with N reps performed is equivalent in
 * intensity to a set of N + (10 - R) reps taken to true failure. Converted
 * to %1RM via an Epley-derived reps-to-%1RM relationship
 * (%1RM = 100 / (1 + (repsToFailure - 1) / 30)), which is the same family of
 * formula most RPE charts (Tuchscherer-style) are built from.
 *
 * This REPLACES the old rpeEffortFraction, which only looked at RPE and
 * applied a flat 12%-per-point discount off an assumed "reference RPE 8"
 * working weight — it had no way to tell a 5-rep RPE-8 set from a 20-rep
 * RPE-8 set, which is exactly how a high-rep anatomical-adaptation phase and
 * a low-rep strength phase ended up prescribed the same load for the same
 * RPE label.
 */

// The reference point a self-reported "known working weight" is assumed to
// represent — a working set the trainee can currently do for real, not a
// tested 1RM. Used only to scale a known weight to whatever THIS week's
// actual reps/RPE are, relative to that baseline.
// The two numbers themselves live in working-weight.ts, with the words setup shows and the conversion from a set.

/**
 * HOW MANY TIMES THEIR OWN WEIGHT THEY COULD PRESS OR ROW ONCE, by the app's own estimate: the weight they told us where they gave
 * one, else the level's standard for their sex and age (26 Dec 2026). A level not read is a beginner's. Read by the moves whose
 * load is the body: a push-up, a dip, a belt (first-block.ts, prescribeAddedLoad).
 */
export function estimatedMaxOfBodyweight(lift: 'bench' | 'row', profile: Partial<UserProfile>): number {
  const p = { ...profile, training_experience: knownLevelOf(profile) ?? 'beginner' } as UserProfile
  const told = lift === 'bench' ? p.known_bench_kg : null, weight = Number(p.weight_kg)
  if (told != null && told > 0 && weight > 0) return told / (percentOf1RM(KNOWN_WEIGHT_REFERENCE_REPS, KNOWN_WEIGHT_REFERENCE_RPE) / 100) / weight
  const body = resolveBodyBasis(p)
  return STRENGTH_STANDARDS_1RM_PER_BW[lift][body.gender][p.training_experience as TrainingExperience] * ageAdjustment(body.ageYears)
}

/** Maps an exercise onto a standards category. */
export function categorize(entry: ExerciseEntry): string | null {
  // A VERSION IS PRICED AS ITS PARENT (4 Nov 2026, her "Machines swappable only"): the rules below read the NAME
  // ("hack", "fly", "shrug"...), so "V-Squat Machine" would otherwise land in a different category from the Hack Squat
  // it is a version of. Measured before this line: 45 kg against the parent's 97.5 in the same slot. Its own one-sided
  // flag still halves it afterwards (isPerSideLoad reads the version, not the parent).
  if (entry.parent) {
    const parent = getExerciseEntry(entry.parent)
    if (parent && parent !== entry && !parent.parent) return categorize(parent)
  }
  const n = entry.name.toLowerCase()

  // Isolation work is checked FIRST, before any pattern matching. A Cable Fly
  // and a Pec Deck share the `horizontal_push` pattern with the bench press,
  // and falling through to the bench standard would prescribe them the same
  // load as an actual bench press — a load that would put a shoulder at
  // real risk. Mechanics tier is the reliable signal here, not pattern.
  if (entry.mechanics_tier === 'tier3_isolation' || n.includes('fly') || n.includes('pec deck')) {
    // Shrugs and lateral raises share movement_pattern 'isolation_shoulder'
    // in the exercise DB but need very different anchors (shrugs track
    // deadlift; lateral raises track bench) — name is the only signal that
    // distinguishes them.
    if (n.includes('shrug')) return 'shrug'
    switch (entry.movement_pattern) {
      // Reached only by a trap movement whose NAME lacks "shrug" — the
      // name-match above catches both of today's. Without this case such an
      // entry falls to this switch's `default`, which is isolation_chest:
      // trap work priced as a cable fly. Caught by test:pattern-tags' own
      // trapdoor check, which is the third time this session a pattern
      // fallback has quietly mis-priced something.
      case 'isolation_trap': return 'shrug'
      case 'isolation_bicep': return 'isolation_bicep'
      case 'isolation_tricep': return 'isolation_tricep'
      case 'isolation_shoulder': return 'isolation_shoulder'
      case 'isolation_quad': return 'isolation_quad'
      case 'isolation_hamstring': return 'isolation_hamstring'
      // Hip abduction and adduction machines (11 Dec 2026, tagged 'isolation_hip', they were 'hip_hinge'): priced exactly
      // as before, off the hamstring isolation anchor, so the retag moves no weight.
      case 'isolation_hip': return 'isolation_hamstring'
      // A calf raise done ON ONE LEG with the load IN THE HAND is anchored to
      // bodyweight, not to the squat (see ISOLATION_FRACTION_OF_BODYWEIGHT).
      // Matched on properties, not the name: unilateral, and a hand-held
      // implement (one dumbbell/kettlebell, or a pair). A unilateral calf
      // raise on a STACK stays isolation_calf — there the machine supplies the
      // load and the squat anchor is right; a bodyweight one falls to the
      // 'stack' bucket by loadingMode's fallthrough and stays too, which is
      // harmless because it is never externally loaded.
      case 'isolation_calf': return isHandHeldUnilateral(entry) ? 'single_leg_calf' : 'isolation_calf'
      // THE FIVE PATTERNS THAT USED TO FALL THROUGH. Each one landed on the
      // default below and was priced as chest isolation — 0.38 of a bench
      // press — because the switch had no case for it. Found by
      // test:categorize-precedence's own data-derived check ("in
      // isolation_chest with no chest muscle in it"), which named fifteen
      // exercises; six of them carried a real load.
      //
      // CORE GETS NO ANCHOR, on purpose. Trunk rotation and anti-rotation
      // strength is not predicted by any barbell lift, and inventing a
      // fraction would be the same guess in a new place. Returning null means
      // no weight is prescribed and the work progresses by reps and tempo —
      // which is already how Plank, Dead Bug and Side Plank behave, so all
      // seven core movements now behave alike. It also retires the number
      // that prompted this: a 27.5kg Russian Twist, a loaded spinal rotation
      // nobody chose.
      case 'core': return null
      case 'horizontal_pull': return 'isolation_rear_delt'
      case 'vertical_pull': return 'isolation_lat'
      case 'hip_hinge': return 'isolation_hamstring'
      case 'knee_dominant': return 'isolation_quad'
      default: return 'isolation_chest' // Cable Flyes / Pec Deck: horizontal_push pattern, chest isolation in practice
    }
  }

  // Checked before the generic 'squat' match below — a goblet squat is a
  // single dumbbell/kettlebell held at the chest, not a barbell back squat,
  // and must not inherit the much heavier 'squat' standard.
  if (n.includes('goblet')) return 'goblet_squat'
  // Belt squat belongs with the machine squats, not the barbell 'squat'
  // match below that its name would otherwise hit: the load hangs from the
  // hips off a stack or lever, so it takes leg-press-like loads with none of
  // the axial compression the barbell standard prices in.
  if (n.includes('leg press') || n.includes('hack squat') || n.includes('belt squat')) return 'leg_press'
  // SPECIFIC BEFORE GENERIC, and the order below IS the rule.
  //
  // These four used to sit AFTER the generic 'deadlift'/'squat' matches,
  // which made them unreachable for any name containing those words. Four
  // exercises were priced by a rule nobody wrote for them: Romanian
  // Deadlifts as a full conventional deadlift, Bulgarian Split Squats and
  // Split Squat (Bodyweight) as a bilateral barbell back squat, and Farmer
  // Squat Hold as a back squat rather than a carry. Measured at the fix:
  // Bulgarian split squats came down to 0.40x their old load (44kg per hand
  // -> 18kg for a male intermediate at 85kg) and Romanian deadlifts to
  // 0.56x.
  //
  // single_leg_dumbbell's own doc comment names "Bulgarian split squat" in
  // the list of lifts it says it fixed. That fix only ever landed for lunges
  // and step-ups, whose names happen not to contain "squat" — the same
  // built-in-two-halves shape that keeps recurring here, with a
  // truthful-looking comment sitting over the half that didn't land.
  //
  // Three cases where an earlier rule winning IS deliberate are unaffected
  // and must stay that way: goblet_squat and leg_press are matched above
  // this block, and overhead_carry stays ahead of carry for the reason its
  // own comment gives (pressing-limited, not grip-limited). A first attempt
  // moved carry up WITHOUT keeping overhead_carry ahead of it and silently
  // reclassified Overhead Carry — caught by the whole-DB sweep, which is why
  // these four live together here rather than sorted by topic.
  // A kettlebell swing is not 55% of a deadlift. It is ballistic and hip-snap
  // driven, its implement stops at 48kg, and it is prescribed at 12-15 reps.
  // Sharing hinge_accessory's anchor put an 85kg intermediate man on the
  // heaviest bell in the gym and an 85kg beginner on 32kg — 19 of 48 sampled
  // profiles landed on exactly 48kg, so the prescription had stopped telling
  // people apart. Its own category, because hinge_accessory also holds
  // barbell Good Mornings, Hip Thrust and RDLs where 0.55 is right (or, for
  // hip thrust, deliberately conservative — see its note in exercise-db.ts);
  // re-scaling the shared bucket would have dragged those down with it.
  //
  // Equipment-gated, not name-gated: "Leg Swings" is a warm-up mobility drill
  // that was sitting in hinge_accessory purely because its name contains
  // "swing".
  if (n.includes('swing') && (entry.equipment.includes('kettlebell') || entry.equipment.includes('dumbbell'))) return 'kettlebell_swing'
  if (n.includes('good morning') || n.includes('romanian')) return 'hinge_accessory'
  // Two-dumbbell unilateral leg work — see single_leg_dumbbell's doc comment
  // above for why this can't share the bilateral 'squat' standard.
  if (n.includes('lunge') || n.includes('step-up') || n.includes('step up') || n.includes('split squat') || n.includes('bulgarian')) {
    return 'single_leg_dumbbell'
  }
  // An overhead carry is pressing-limited, not grip/hinge-limited — see
  // overhead_carry's doc comment above.
  if (n.includes('overhead') && n.includes('carry')) return 'overhead_carry'
  if (n.includes('carry') || n.includes('farmer')) return 'carry'
  if (n.includes('deadlift')) return 'deadlift'
  if (n.includes('squat')) return 'squat'
  if (n.includes('overhead press') || n.includes('shoulder press') || n.includes('arnold')) return 'overhead'
  if (n.includes('bench') || n.includes('chest press') || n.includes('machine press')) return 'bench'
  if (n.includes('pulldown')) return 'pulldown'
  if (n.includes('row')) return 'row'

  switch (entry.movement_pattern) {
    case 'horizontal_push':
      return 'bench'
    // Split from horizontal_push, which it used to share a case with. A
    // vertical push is overhead pressing and has its own, materially lighter
    // standard (0.65 vs 1.0 x bodyweight at intermediate) — collapsing the
    // two meant any overhead movement reaching this fallback was scaled off
    // the BENCH press.
    //
    // Only one exercise was actually reaching it, because the three others
    // are caught by the name-substring rules above ('overhead press',
    // 'shoulder press', 'arnold'). That one was Landmine Press, prescribed
    // 132.5kg to a 120kg advanced male whose two-arm barbell overhead press
    // is 80kg — a ONE-ARMED press at 1.66x the two-arm press. Nothing caught
    // it either: SAFETY_CEILING_KG is keyed by category, so sitting in
    // 'bench' gave it a 220kg ceiling instead of overhead's 140kg.
    //
    // The exercise was never the bug. The fallback was, and it was a
    // trapdoor: any future overhead movement whose NAME missed that
    // substring list would have fallen through it too.
    case 'vertical_push':
      return 'overhead'
    case 'horizontal_pull':
    case 'vertical_pull':
      return 'row'
    case 'hip_hinge':
      return 'hinge_accessory'
    case 'knee_dominant':
      return 'squat'
    case 'single_leg':
      return 'single_leg_dumbbell'
    case 'carry':
      return 'carry'
    case 'isolation_bicep':
      return 'isolation_bicep'
    case 'isolation_tricep':
      return 'isolation_tricep'
    case 'isolation_shoulder':
      return 'isolation_shoulder'
    // Shrugs are name-matched far above this, so today this case never fires.
    // It exists so a future trap movement whose name lacks "shrug" doesn't
    // fall through to null and get no load at all — exactly what the
    // vertical_push fallback did to Landmine Press before it was split.
    case 'isolation_trap':
      return 'shrug'
    case 'isolation_quad':
      return 'isolation_quad'
    case 'isolation_hamstring':
    case 'isolation_hip':
      return 'isolation_hamstring'
    case 'isolation_calf':
      return isHandHeldUnilateral(entry) ? 'single_leg_calf' : 'isolation_calf'
    default:
      return null
  }
}

/** One leg (or arm) working, with the load held in the hand rather than supplied by a machine. */
function isHandHeldUnilateral(entry: ExerciseEntry): boolean {
  if (!entry.unilateral) return false
  const mode = loadingMode(entry)
  return mode === 'single_implement' || mode === 'dumbbell'
}

/**
 * Strength declines gradually past roughly 40. This is a gentle taper, not a
 * cliff — a well-trained 55-year-old will out-lift most 25-year-olds, and the
 * RPE target will correct the estimate either way.
 */
function ageAdjustment(age: number): number {
  if (age <= 40) return 1
  return Math.max(0.7, 1 - (age - 40) * 0.007)
}

/**
 * 'ball': a medicine ball (3 Dec 2026, the lead's review): whole kilos from 2 kg, one step rule everywhere, where it used
 * to fall through to 'stack' and take a machine's 5 kg floor and 2.5 kg pins.
 */
export type LoadingMode = 'barbell' | 'ez_bar' | 'dumbbell' | 'single_implement' | 'stack' | 'ball'

/**
 * The exercise database distinguishes plural 'dumbbells' (two implements, one
 * per hand — bench press, rows, curls) from singular 'dumbbell' or
 * 'kettlebell' (ONE implement, held centrally or in one hand — goblet squats,
 * carries, swings). Treating both as the same "halve it and label it per
 * hand" case is what produced a goblet squat prescribed "~60kg per hand": a
 * single-implement lift got the two-implement halving and label anyway.
 */
export function loadingMode(entry: ExerciseEntry): LoadingMode {
  if (entry.equipment.includes('dumbbells')) return 'dumbbell'
  if (entry.equipment.includes('dumbbell') || entry.equipment.includes('kettlebell')) return 'single_implement'
  // An EZ bar is roughly 10kg, not 20kg. Flooring it at bar weight like an
  // Olympic bar prescribed 20kg skull crushers to every user regardless of
  // size — too heavy for a lighter or newer lifter on an elbow-sensitive lift.
  if (entry.equipment.some(e => e === 'EZ bar')) return 'ez_bar'
  // A SMITH MACHINE IS A BARBELL ON RAILS, and the fall-through below would
  // call it a stack — a 5kg pin floor on something that starts at bar weight.
  // Added with the six machines above on 13 Sep 2026: turning the loaded flag
  // on without this would have swapped one wrong number for another.
  //
  // A Smith bar's true weight varies by gym (a counterbalanced one can be 7kg,
  // a plain one 20kg). The app already has the answer for "we do not know your
  // starting number" — the calibration week finds it and the ramp takes over —
  // so barbell is the consistent treatment rather than a new guess.
  //
  // A BELT SQUAT IS DELIBERATELY NOT HERE, and I had it wrong first. It is
  // plate-loaded, so "barbell" looked right — but there is no bar, and the
  // barbell mode's floor is an empty 20kg one. Its ceiling is already correct
  // without this: getLoadingCeilingKg special-cases category 'leg_press'
  // (which `belt squat` deliberately maps to, for the reason written at that
  // rule) to 400kg BEFORE it ever consults the loading mode. So 'stack' gives
  // it the honest 5kg floor and costs it nothing at the top.
  if (entry.equipment.some(e => e === 'barbell' || e === 'trap bar' || e === 't-bar'
    || e === 'smith machine')) return 'barbell'
  if (entry.equipment.includes('medicine ball')) return 'ball'
  return 'stack'
}

/**
 * The lowest weight a given loading mode can actually put in someone's
 * hands — an empty 20kg bar, a 10kg EZ bar, the lightest dumbbell pair a gym
 * stocks (2kg), a cable stack's bottom pin (5kg). `roundToPlate` enforces
 * this as a floor; anything (deload math, calibration-week clamps) that needs
 * to know "is this exercise already as light as it can go" reads the same
 * table rather than re-deriving it.
 */
/**
 * ONE CATEGORY, MORE THAN ONE IMPLEMENT — and the category's fraction was
 * written for the strongest of them.
 *
 * `isolation_tricep` is 0.32 of bench, annotated "pushdowns/extensions": a
 * cable pushdown or an EZ-bar extension, where the elbows work from a stable,
 * shortened position. A single dumbbell held in two hands behind the head is
 * the same muscle in its weakest arrangement — the long head at full stretch,
 * the load limited by the shoulder position and by holding the bell rather
 * than by the triceps. It was priced as a pushdown anyway.
 *
 * Found 9 Oct 2026 (test log M32): Overhead Tricep Extension at ~22kg for
 * 16-19 reps, for an 82kg intermediate whose heaviest dumbbell is 24kg — and
 * ~24-26kg at 8-12, which is that dumbbell or past it. Only the person's own
 * stated limit was keeping the number on the rack.
 *
 * DECIDED AS A CSCS COACH: the same reference, scaled for the implement. A
 * two-hand single-dumbbell overhead extension works at roughly 60-70% of what
 * the same person uses on a pushdown or an EZ-bar extension for the same
 * reps; 0.65 is the middle of that. For the 82kg intermediate above it gives
 * about 17kg for 8-12 and 14kg for 15-18, which is what that lift is actually
 * trained at, and it errs light on a movement that is joint-limited before it
 * is strength-limited — the right side to be wrong on for a first exposure.
 *
 * A FACTOR ON THE REFERENCE, NOT A NEW CATEGORY: categorize()'s answer also
 * keys the safety ceilings, the load step, and which lifts are compared for
 * coherence, and none of those should move. Scoped by what the implement IS
 * (one dumbbell/kettlebell) inside one category, so it reaches one catalogue
 * entry today and nothing else — measured with a before/after of every
 * prescription in the catalogue (see the BACKLOG entry).
 */
const SINGLE_IMPLEMENT_TRICEP_FACTOR = 0.65

/**
 * A LIGHTER VARIANT'S SHARE OF ITS CATEGORY'S PRICE (3 Nov 2026, docs/plans/variant-pricing.md). A front squat sits
 * in `squat` and would be priced as the back squat; its entry says 0.8. Applied once, to the ESTIMATE (the standard
 * or a typed known weight), before calibration, halving, ramps, floors, rounding and ceilings; never to a forced
 * figure, which is always this exercise's own. Anything outside (0, 1) reads as 1: it can only lower a number.
 */
export function variantPriceFraction(entry: ExerciseEntry): number {
  const f = entry.price_fraction
  return typeof f === 'number' && f > 0 && f < 1 ? f : 1
}

/**
 * THE KNOWN WEIGHT, SCALED TO THE LIFT IT PRICES (3 Nov 2026). A typed squat anchors `goblet_squat` too
 * (KNOWN_WEIGHT_FAMILY), and the known-weight branch used to take it whole: a 60 kg squat gave a 58 kg goblet squat,
 * held at 48 only by the implement ceiling, while the estimate path gave the same person 32. The estimate path
 * applies DERIVED_COMPOUND_SCALE against the parent's 1RM; this applies the same scale against the parent's typed
 * working weight. A category that IS its known family (squat, bench, deadlift) scales by 1.
 */
function knownWeightScale(category: string, family: keyof KnownWorkingWeights): number {
  const derived = DERIVED_COMPOUND_SCALE[category]
  return derived && derived.parent === family ? derived.scale : 1
}

function isolationImplementFactor(entry: ExerciseEntry, category: string): number {
  if (category === 'isolation_tricep' && loadingMode(entry) === 'single_implement') return SINGLE_IMPLEMENT_TRICEP_FACTOR
  return 1
}

/**
 * A deload week's weight as a fraction of the block's last loading week —
 * the number the trainee actually saw in week 3. generateMesocycle applies
 * it when it builds the deload; patchBlockFromLiftedKg (beat-target-offer.ts)
 * applies the same fraction when a lifted number re-anchors a block after
 * the fact, so a re-anchored deload stays a deload rather than becoming the
 * heaviest week of its block. At the equipment floor the fraction gives way
 * to the floor and volume does the reducing (the generator's deloadAtFloor).
 */
export const DELOAD_LOAD_FRACTION = 0.7

const LOADING_FLOOR_KG: Record<LoadingMode, number> = {
  dumbbell: 2,
  single_implement: 2,
  barbell: 20,
  ez_bar: 10,
  // (The lightest pin: 2.5 kg, 2 Jan 2027. It was 5, twice what some can raise on one arm of a cable, while a step down already went to 2.5.)
  stack: 2.5,
  ball: 2,
}

export function getEquipmentFloorKg(entry: ExerciseEntry): number {
  return LOADING_FLOOR_KG[loadingMode(entry)]
}

/** The lightest weight a step DOWN may reach: the implement's floor, or, on a stack, its lightest pin (a stack starts at
 *  5 kg and is not stuck there: the set nudge already came down to 2.5). An empty bar is as light as a bar gets. */
export function lightestStepDownKg(entry: ExerciseEntry): number {
  return loadingMode(entry) === 'stack' ? Math.min(LOADING_FLOOR_KG.stack, smallestStepKg(entry)) : getEquipmentFloorKg(entry)
}

/**
 * The highest weight a given loading mode can realistically put in
 * someone's hands or on a machine — the ceiling counterpart to
 * LOADING_FLOOR_KG. Same units as whatever prescribeLoad's `rounded`
 * already holds for that mode: for 'dumbbell' that is PER HAND (after the
 * per-side halving prescribeLoad applies, matching the "~Nkg per hand"
 * display) — NEVER the total weight of the pair. Everything else is total.
 *
 * This is a safety NET, not a fix — see the console.warn at its one call
 * site in prescribeLoad. A clamp that silently makes a wrong number look
 * plausible is worse than no clamp: the "88kg Kettlebell Swings" bug was
 * only found because 88kg was obviously absurd for that exercise; clipped
 * quietly to 48kg it would have looked like a real prescription and the
 * actual defect (a missing primer guard in the swap path) would have
 * shipped invisibly. If this ceiling is ever actually hit in a real plan,
 * that means something upstream is still wrong, not that the ceiling did
 * its job — scripts/run-constraint-audit.ts's 'loading_ceiling' check
 * fails the whole audit if it ever fires across the standard combo grid.
 *
 * Values are full-gym ceilings and do not scale down by equipment tier —
 * a home_gym/minimalist trainee's actual adjustable dumbbells realistically
 * top out well below 50kg. Tracked in BACKLOG.md as a follow-up, not
 * addressed here.
 *
 * - dumbbell 50kg per hand — commercial fixed-dumbbell racks commonly top out around there
 * - single_implement (kettlebell / single dumbbell) 48kg — top of commercial kettlebell ranges
 * - ez_bar 60kg — a curl/skullcrusher bar, not a pressing bar; far fewer plates fit than an Olympic bar
 * - barbell 300kg — bar + realistic plate loading, clears an advanced deadlift with room
 * - stack 100kg — most cable/machine stacks top out there (leg press and the calf machines are the exceptions — see LEG_PRESS_CEILING_KG / CALF_MACHINE_CEILING_KG)
 */
export const LOADING_CEILING_KG_PER_HAND_OR_TOTAL: Record<LoadingMode, number> = {
  dumbbell: 50, // PER HAND — never the total pair load
  single_implement: 48,
  barbell: 300,
  ez_bar: 60,
  stack: 100,
  ball: 12,
}

// Leg press sits on the 'stack' loading mode but is a fundamentally
// different machine — a real leg press sled routinely loads well past a
// cable stack's pin-selected weight (DERIVED_COMPOUND_SCALE already scales
// it 2.2x squat 1RM for exactly this reason — see that table's doc
// comment). Using the generic stack ceiling here would clip a genuinely
// achievable advanced leg press number.
const LEG_PRESS_CEILING_KG = 400

// Same shape as the leg press, and found the same way: test:quality logged
// 45,239 clamp warnings on Calf Raises / Seated Calf Raises, all of them
// 102.5kg against the generic 100kg stack ceiling.
//
// THE CEILING WAS WRONG, NOT THE LOAD — which is why this is a ceiling change
// and not a smaller multiplier. A dedicated calf machine is plate-loaded or
// has its own stack and routinely takes 150-200kg; it is not a cable tower.
// Calves are also genuinely strong: an advanced 85kg male doing 12-15 rep
// seated calf raises at 100kg is a normal working weight, arguably light.
// Cutting the formula to fit a ceiling that was never meant for this machine
// would have under-prescribed a whole muscle group to silence a warning.
//
// 250 rather than a token 110: the ceiling exists to reject arithmetic
// faults, and test:load-ceiling-units wants roughly 25% of headroom over the
// highest legitimate value. It changes no prescribed weight below 102.5kg,
// which is everything the formula currently produces.
//
// Deliberately gated on loading mode too. When this was written Single-Leg
// Dumbbell Calf Raise was isolation_calf as well, and its 48kg clamp had to
// stay: 48kg is the heaviest dumbbell most gyms own. That lift now has its own
// bodyweight-anchored category (single_leg_calf) and no longer reaches 48kg at
// all, but the mode gate stays — a named ceiling exception may only ever
// apply to a stack (test:ceiling-units pins this), so a future unilateral
// calf raise on a dumbbell cannot inherit a machine's ceiling by category.
const CALF_MACHINE_CEILING_KG = 250

/** The realistic implement ceiling for this exercise, in the same units prescribeLoad's `rounded` already uses for its loading mode (per hand for a dumbbell pair, total otherwise). */
export function getLoadingCeilingKg(entry: ExerciseEntry, category: string | null): number {
  // A one-leg press is prescribed PER LEG (isPerSideLoad), and this ceiling is in the prescription's own units, so
  // it is half the two-leg ceiling: the same person who is capped at 400kg on the two-leg press is capped at 200kg a
  // leg on one (3 Nov 2026, Single-Leg Leg Press: 227.5kg a leg uncapped for a 120kg advanced lifter at 3-5).
  if (category === 'leg_press') return isPerSideLoad(entry) ? LEG_PRESS_CEILING_KG / 2 : LEG_PRESS_CEILING_KG
  if (category === 'isolation_calf' && loadingMode(entry) === 'stack') return CALF_MACHINE_CEILING_KG
  return LOADING_CEILING_KG_PER_HAND_OR_TOTAL[loadingMode(entry)]
}

/**
 * The three things a trainee can be asked the weight of. Named for the
 * profile column each answer lives in (`max_dumbbell_kg`,
 * `max_single_implement_kg` — the KETTLEBELL answer — and
 * `max_improvised_kg`).
 */
export type LoadCeilingKind = 'dumbbell' | 'single_implement' | 'improvised'

/**
 * WHICH STATED ANSWERS CAN CAP THIS EXERCISE — the one place that decides it.
 *
 * Two functions used to answer this separately and disagreed. The CLAMP
 * (statedCeilingKg, below) was re-routed by implement on 10 Sep 2026; the
 * QUESTION (ceilingKindFor in load-ceiling-prompt.ts) still keyed on the
 * loading mode. So a tester who had said his heaviest dumbbells are 24kg was
 * asked "What is your heaviest kettlebell?" by Dumbbell Leg Curl — one
 * dumbbell — whose limit the app already held and whose clamp would have
 * ignored the kettlebell answer anyway (test log H1, 9 Oct 2026). Both read
 * this now, and `test:load-ceilings` §8 holds that they cannot disagree for
 * any exercise in the catalogue.
 *
 * ROUTE BY THE IMPLEMENT, NOT BY THE MODE. 'single_implement' covers both a
 * kettlebell and ONE dumbbell, but max_single_implement_kg is only ever
 * captured from kettlebell words (onboarding-slots.ts's kettlebell slot, and
 * ceilingIsInUserWords' matcher).
 *
 * In ASKING order: for a lift that can use either, dumbbells first — that
 * answer also covers every dumbbell pair in the plan, so it is the more
 * useful one to have.
 */
export function ceilingKindsFor(
  entry: ExerciseEntry,
  /**
   * Whose lift it is. Optional: without it this is a fact about the exercise
   * alone, as it was. WITH it, and with a kit list on it (kit-list.ts), an
   * implement the person has said they do not have is not an answer for them:
   * its number is never read as their cap, and they are never asked for it.
   * So a dumbbell-or-kettlebell lift uses the dumbbell ceiling when there is
   * no kettlebell, whatever kettlebell number is on file. Decided as a CSCS
   * coach, 11 Oct 2026: a cap is the heaviest thing the person HAS that can do
   * the lift. With no kit list nothing is filtered.
   */
  profile?: Pick<UserProfile, 'equipment_access' | 'kit_statements'> | null,
): LoadCeilingKind[] {
  const kinds = implementKindsOf(entry)
  if (!profile) return kinds
  return kinds.filter(kind => ownsKitItem(profile, KIT_ITEM_FOR_CEILING[kind]) !== false)
}

/** The thing a person would have to own for that ceiling to be theirs. */
const KIT_ITEM_FOR_CEILING: Record<LoadCeilingKind, KitItem> = {
  dumbbell: 'dumbbells',
  single_implement: 'kettlebell',
  improvised: 'weighted_bag',
}

function implementKindsOf(entry: ExerciseEntry): LoadCeilingKind[] {
  // Checked before loadingMode, because a weighted backpack falls through
  // that function's cases to 'stack' — it is not a cable machine, and pricing
  // it against one is how Backpack Row was once estimated at 45-65kg.
  if (isImprovisedLoadImplement(entry)) return ['improvised']
  switch (loadingMode(entry)) {
    case 'dumbbell': return ['dumbbell']
    case 'single_implement': {
      const dumbbell = entry.equipment.includes('dumbbell')
      const kettlebell = entry.equipment.includes('kettlebell')
      return dumbbell && kettlebell ? ['dumbbell', 'single_implement']
        : dumbbell ? ['dumbbell']
          : ['single_implement']
    }
    // A barbell trainee is already asked their squat/bench/deadlift, and a
    // cable stack means a gym. Neither is asked, so neither has an answer.
    default: return []
  }
}

function statedKgForKind(profile: UserProfile, kind: LoadCeilingKind): number | null {
  // NO LOCAL INTERSECTION TYPE. These three are declared on UserProfile now,
  // and widening the type here is precisely how they went missing: with the
  // columns known only inside this function, TypeScript never asked App.tsx's
  // restoreSession to map them, so they were written to Postgres and read
  // back as undefined on every reload. A cast that adds fields the profile
  // does not really have will always compile and can never be checked.
  const v = kind === 'dumbbell' ? profile.max_dumbbell_kg
    : kind === 'single_implement' ? profile.max_single_implement_kg
      : profile.max_improvised_kg
  return v ?? null
}

/**
 * What this trainee says they can ACTUALLY load, if they have said.
 *
 * Returns null when unstated — which is not the same as declined, and not the
 * same as zero. Callers treat null as "no opinion" and fall back to the table.
 *
 * Reading these off the profile with optional chaining is deliberate: the
 * columns arrive in migration 20260826140000 and the app must behave exactly
 * as it did before that migration is applied. Same degradation rule as
 * added_load_kg — profiles are read with select('*'), so a missing column is
 * simply absent rather than an error.
 *
 * A LIFT THAT CAN USE EITHER IMPLEMENT (goblet squats, the carries) IS CAPPED
 * BY THE HEAVIEST THING THE PERSON HAS TOLD US THEY OWN THAT CAN DO IT.
 * Decided as a CSCS coach, 9 Oct 2026:
 *   - both stated: the heavier of the two. They would pick up the heavier
 *     one; capping at the dumbbell would hold them under a kettlebell they
 *     own (the reason the 10 Sep routing left these lifts alone).
 *   - only one stated: THAT one. This is the change. It used to read the
 *     kettlebell answer only, so someone who had given a dumbbell limit and
 *     never mentioned a kettlebell fell back to the commercial-gym table —
 *     Goblet Squats at ~32kg for a man whose heaviest dumbbell is 24kg. A
 *     prescription should not exceed what we know the person can load; if
 *     they do own a heavier kettlebell, saying so (Profile) raises it, and
 *     being light until then is the safe side to be wrong on.
 *   - neither stated: null, as ever.
 * Still only ever downward against the table — see effectiveLoadingCeilingKg.
 */
export function statedCeilingKg(entry: ExerciseEntry, profile: UserProfile): number | null {
  const stated = ceilingKindsFor(entry, profile)
    .map(kind => statedKgForKind(profile, kind))
    .filter((v): v is number => v != null)
  return stated.length === 0 ? null : Math.max(...stated)
}

/**
 * The stated limit that caps this exercise, WITH THE WORD FOR THE THING — so
 * a sentence can say "your 24kg dumbbells" rather than "your limit".
 *
 * The same choice statedCeilingKg makes (the heaviest stated implement that
 * can do the lift), kept beside it so the two cannot drift; that function
 * stays the number-only door every clamp reads.
 */
function statedLimitFor(entry: ExerciseEntry, profile: UserProfile): { kg: number; noun: string } | null {
  let best: { kg: number; noun: string } | null = null
  for (const kind of ceilingKindsFor(entry, profile)) {
    const kg = statedKgForKind(profile, kind)
    if (kg == null || (best && best.kg >= kg)) continue
    const noun = kind === 'improvised' ? 'bag'
      : kind === 'single_implement' ? 'kettlebell'
        // One dumbbell or a pair, as the lift uses them.
        : loadingMode(entry) === 'dumbbell' ? 'dumbbells' : 'dumbbell'
    best = { kg, noun }
  }
  return best
}

/**
 * The ceiling actually in force: the lower of what the app allows and what
 * the trainee says they own.
 *
 * ONLY EVER DOWNWARD, and that asymmetry is the whole safety argument. A
 * stated 15kg replaces an invented 50kg, because the invented number was
 * describing a commercial gym rack rather than this person's spare room. A
 * stated 200kg changes nothing, because the table is ALSO a formula-regression
 * backstop and this is the loading path — the same one-way rule the
 * weight-basis offer used when a weigh-in could only ever correct a load, not
 * inflate one.
 */
/**
 * A LANDMINE ROTATION IS A FAST TURN, NOT A HEAVY ONE (2 Jan 2027, the lead's CSCS decision): priced as the bar with a little on its end, and never past a third of
 * his body weight, log or no log. It had climbed a plate a week to 65 kg, a load nobody swings quickly or safely through the back. More is turning it faster.
 */
const FAST_TURN_SHARE = 1 / 3
function fastTurnCeilingKg(entry: ExerciseEntry, profile: UserProfile): number {
  return entry.name === 'Landmine Rotation' ? Math.max(LOADING_FLOOR_KG.barbell, roundDownToPlate(Number(profile.weight_kg || ASSUMED_BODY.weightKg) * FAST_TURN_SHARE, 'barbell')) : Infinity
}
export function effectiveLoadingCeilingKg(
  entry: ExerciseEntry,
  category: string | null,
  profile: UserProfile,
): number {
  const table = Math.min(getLoadingCeilingKg(entry, category), fastTurnCeilingKg(entry, profile))
  const stated = statedCeilingKg(entry, profile)
  return stated == null ? table : Math.min(table, stated)
}

/**
 * The smallest real change of weight for an implement — one pair of the
 * lightest plates, or one rung of a dumbbell rack. roundToPlate snaps to
 * multiples of it; anything building a LADDER of weights (the calibration
 * week's next-set chips) needs it directly, to keep two rungs from landing
 * on the same number.
 */
const PLATE_STEP_KG: Record<LoadingMode, number> = {
  // Dumbbells and kettlebells commonly step in 2kg increments at the light end.
  dumbbell: 2,
  single_implement: 2,
  // Bar plus plate pairs; cable and machine stacks in the same-sized notches.
  barbell: 2.5,
  ez_bar: 2.5,
  stack: 2.5,
  ball: 1,
}

/** One real step of the implement from `fromKg` (up, or `down`): a gym's light dumbbells go up in ones (dumbbell-rack.ts). Without a weight, the heavy end's step. */
export function plateStepKg(mode: LoadingMode, fromKg?: number, down = false): number {
  return mode === 'dumbbell' ? dumbbellStepKg(fromKg, down) : PLATE_STEP_KG[mode]
}

/**
 * THE NEXT-SET LADDER — the weights offered above the one just lifted, in a
 * calibration week ("After 30kg: same · +2 · +4").
 *
 * Lifted out of SetGrid on 9 Oct 2026 so it could be given the one fact it
 * was missing and so a gate could run it. The rules it already had, unchanged:
 * the targets are 5% and 10% above the last logged set (the cue says "go up
 * 5-10%"), each snapped to the implement's real step, and each at least one
 * step above the rung before it — at 27.5kg on a bar both percentages snap to
 * 30kg, which collapsed the ladder to one rung wearing two labels.
 *
 * THE NEW RULE: IT STOPS AT WHAT THE PERSON HAS SAID THEY OWN. A tester with
 * 24kg dumbbells who had just logged 30 was offered "+2 · 32" and "+4 · 34"
 * (test log H18). The plan already refuses to prescribe past a stated limit;
 * the chips are the app suggesting a weight, so they keep the same promise.
 * Only a STATED limit does this — the table ceilings are a formula backstop,
 * not a fact about anybody's rack. And it only removes rungs: what somebody
 * actually lifted is never second-guessed here (the base stays whatever was
 * logged), so a borrowed heavier pair can still be repeated with one tap.
 *
 * Returns the rungs ABOVE the base — two, one, or none.
 */
export function nextSetRungsKg(
  baseKg: number,
  entry: ExerciseEntry | undefined,
  profile: UserProfile | null | undefined,
): number[] {
  if (!(baseKg > 0)) return []
  const mode = entry ? loadingMode(entry) : 'stack'
  const stated = entry && profile ? statedCeilingKg(entry, profile) : null
  const rungs: number[] = []
  for (const target of [baseKg * 1.05, baseKg * 1.10]) {
    const last = rungs[rungs.length - 1] ?? baseKg, floor = last + plateStepKg(mode, last)
    const rung = Math.max(roundToPlate(target, mode), floor)
    if (stated != null && rung > stated) break
    rungs.push(rung)
  }
  return rungs
}

/**
 * THE TESTING WEEK'S NEXT SET, FROM HOW THE LAST ONE FELT — his ruling 15 Nov 2026, "Ask, then fill"
 * (docs/plans/test-week-ask-then-fill.md). The week aims each set at 3-4 reps in reserve, from a start that is
 * deliberately light, so: easy (5+ left) goes up about 10%, at least one plate step; about right keeps the weight (that set is the
 * answer); hard (2 or fewer left) comes down about 5%, at least one plate step and never below one step. Every
 * figure is a real step of the implement, and a climb never passes a stated kit limit.
 */
export function probeNextKg(...a: Parameters<typeof probeOnTheRack>): number { return onRackOf(a[3], () => probeOnTheRack(...a)) }
function probeOnTheRack(
  baseKg: number,
  feel: 'easy' | 'right' | 'hard',
  entry: ExerciseEntry | undefined,
  profile: UserProfile | null | undefined,
  /** The reps the set above did, and today's rep range, when known: an Easy set past the range moves further. */
  done?: { reps: number; range: [number, number] | null },
  /** No heavier weight today (from 28 weeks pregnant, the first session back after a break): Easy holds the weight. */
  noUp = false,
  /** A weight he could not do earlier today (set-row.ts tooMuchTodayKg): Easy stops under it. */
  tooMuchKg?: number | null,
): number {
  if (!(baseKg > 0)) return baseKg
  if (feel === 'right') return baseKg
  if (feel === 'easy' && noUp) return baseKg
  const mode = entry ? loadingMode(entry) : 'stack'
  const step = plateStepKg(mode, baseKg)
  if (feel === 'easy') {
    // About 10%, at least one step. NOT the ladder's top rung: that is forced a step above the 5% rung, so on a light
    // bar it is two steps (25 -> 30 kg, +20%). A stated kit limit still caps it, at the same weight if it is reached.
    let up = Math.max(roundToPlate(baseKg * 1.10, mode), baseKg + step)
    // EASY AND PAST THE RANGE MOVES BY WHAT THE SET SHOWED (beta prep #1, 1 Dec 2026; CSCS, mine, the lead's approval):
    // "Easy" is 5 or more reps left, so the set's reps plus 5 is a floor on what he could do; the next set aims at the
    // top of the range with 3 left (about RPE 7). Rounded DOWN to a real step, never more than 20% over the set just
    // done in one go (the testing week's ceiling on a single jump), never less than the old step.
    if (done && done.range && done.reps >= done.range[0]) {
      const e1rm = baseKg * (1 + (done.reps + 5) / 30)
      const target = Math.min(e1rm / (1 + (done.range[1] + 3) / 30), baseKg * 1.2)
      const stepped = baseKg + Math.floor((target - baseKg) / step + 1e-9) * step
      if (stepped > up) up = Number(stepped.toFixed(2))
    }
    // ...AND EASY ON EVERY REP ASKED FOR IS ONLY "AT LEAST THIS MUCH": a fifth up, which is the top of the published testing step for the legs (10 to 20%, or 14 to 18 kg;
    // upper body 5 to 10%, or 4 to 9 kg, and a fifth of a light weight is inside that), and never under 5 kg on a leg lift from 15. Three sets of 15, 17.5 and 20 on a
    // leg press had left a beginner at under half her weight until week 6 (2 Jan 2027). Somebody the app holds back (a joint on the list, a health tick, pregnancy, not known) keeps the tenth.
    if (done?.range && done.reps >= done.range[1] && entry && profile && !startsHeldBack(entry, profile)) {
      const legs = isLoadedCompoundEntry(entry) && ['hip_hinge', 'knee_dominant', 'single_leg'].includes(entry.movement_pattern)
      up = Math.max(up, roundDownToPlate(baseKg * 1.2, mode), legs && mode !== 'dumbbell' && baseKg >= 15 ? baseKg + 5 : 0)
    }
    // EVERY CEILING (the lead's review of b1575ff, MUST 2): the table and his stated kit limit (effectiveLoadingCeilingKg)
    // and the improvised-implement cap, never below the set just done. A level not known takes the lowest cap (the lead's
    // third review: never a NaN from a mis-cased or unknown level), and a level NOT READ is not known (improvisedStrapLimitKg,
    // knownLevelOf: the review of W3, item 7), never the raw string a failed read left behind.
    const cap = entry && profile
      ? Math.min(effectiveLoadingCeilingKg(entry, categorize(entry), profile), isImprovisedLoadImplement(entry) ? improvisedStrapLimitKg(profile) : Infinity)
      : Infinity
    if (tooMuchKg != null && up >= tooMuchKg) up = baseKg + step < tooMuchKg ? baseKg + step : baseKg
    return Number((up > cap ? Math.max(baseKg, cap) : up).toFixed(2))
  }
  // HARD WITH REPS TO SPARE IN THE RANGE IS A WEIGHT THAT FITS: 12 on an 8-12 and Hard is ten done right, so the next set is the same weight for fewer. (2 Jan 2027.)
  if (done?.range && done.reps >= done.range[0] + 2) return baseKg
  const back = plateStepKg(mode, baseKg, true), down = Math.min(roundToPlate(baseKg * 0.95, mode), baseKg - back)
  return Number(Math.max(mode === 'dumbbell' ? LOADING_FLOOR_KG.dumbbell : back, down).toFixed(2))
}

/**
 * IS THERE ANYTHING FOR A PLATE CALCULATOR TO WORK OUT?
 *
 * On a cable machine the number IS the weight: you move a pin to the plate
 * that says 35 and you are done. A control offering to work out which plates
 * to load is describing a machine that is not in front of you — the
 * "never offer what is not there" rule, met on a row rather than on a tab.
 * Ashley's handoff, 19 Sep 2026, scope item for the superset screen.
 *
 * CABLE, NOT `loadingMode === 'stack'`, AND THAT IS MEASURED RATHER THAN
 * CAUTIOUS. 149 of the catalogue's 201 entries fall through to 'stack' —
 * every push-up, band, pull-up bar and machine among them — and some of those
 * machines (leg press, belt squat) really are plate-loaded. Hiding the
 * calculator from all 149 would take it away from the plate-loaded ones,
 * which is the same defect in the other direction. 16 entries name a cable
 * machine and every one of them is pin-loaded.
 *
 * DUMBBELLS ARE DELIBERATELY LEFT ALONE and the question is Ashley's, not
 * mine: you pick a fixed bell off a rack, so there is usually nothing to
 * calculate — but an adjustable pair is plate-loaded and the catalogue cannot
 * tell the two apart. The handoff said cable; this does cable.
 *
 * AND NOT WHERE THERE IS NOTHING TO LOAD PLATES ONTO, since 9 Oct 2026 (test
 * log L12): a tester with no barbell had the calculator — which opens on a
 * 20kg bar — on every set row, kettlebell swings, backpack rows, band work
 * and bodyweight squats included. Three more cases, each named for what the
 * implement IS rather than inferred from 'stack', as the paragraph above
 * requires:
 *   - nothing carries a weight at all (a press-up, a plank, a band, a pull-up
 *     bar). The exercise row's header link already had this guard and the set
 *     row's button did not. The four lifts that take a belt are kept: a dip
 *     belt is loaded with plates.
 *   - a kettlebell, a weighted bag, a band. A bag is filled, not plated; an
 *     adjustable kettlebell takes its own inserts, not bar plates. (This
 *     reverses the 23 Sep note that kept the kettlebell because an adjustable
 *     one exists.)
 * "Uses that implement" means it is the ONLY thing that could carry the load:
 * a lift a dumbbell can also do (goblet squats, the carries) is a dumbbell
 * row for this purpose and is left exactly as it was.
 */
/**
 * THE BAR THE PLATES GO ON (1 Nov 2026, whole-app test): the calculator started every lift on a 20 kg barbell, so a
 * 10 kg EZ-bar curl was "lighter than the bar". A lift whose implement IS an EZ bar starts on a 10 kg bar (the
 * common straight-handled weight; she can change it in the calculator). Everything else stays on 20.
 */
export function plateBarKg(entry: ExerciseEntry | undefined): number {
  const first = (entry?.equipment ?? []).find(e => e !== 'bodyweight')
  return first && /^ez bar$/i.test(first) ? 10 : 20
}

/**
 * THE BAR TO DRAW, or null (2 Jan 2027): a barbell or an EZ bar with plates at both ends, and nothing else. The plate
 * calculator is offered wider than that (a leg press, a dumbbell that may be adjustable), so its rule drew a barbell for a
 * chest press machine and stopped − at 20 kg. Not a landmine or T-bar (one end), a Smith machine or a trap bar (their own
 * bars, of weights the app does not know), nor a weight hung from a belt. One rule for the phone's panel and the watch.
 */
export function drawnBarKg(entry: ExerciseEntry | undefined): number | null {
  if (!entry || entry.accepts_added_load || /landmine/i.test(entry.name)) return null
  const held = entry.equipment ?? []
  return held.some(e => /^(barbell|ez bar)$/i.test(e)) && !held.some(e => /^t-bar/i.test(e)) ? plateBarKg(entry) : null
}

export function takesPlateCalculator(entry: ExerciseEntry | undefined): boolean {
  if (!entry) return true
  const equipment = entry.equipment ?? []
  if (equipment.some(e => /cable/i.test(e))) return false
  if (!isExternallyLoaded(entry) && !entry.accepts_added_load) return false
  // What could carry the load. 'bodyweight' is listed beside a backpack or a
  // dumbbell on lifts that use both the person and the implement.
  const implementsUsed = equipment.filter(e => e !== 'bodyweight')
  if (implementsUsed.length === 0) return true
  // "Any one of these" needs EVERY option to be plate-free before the control
  // goes; "all of these" needs only one, because that one is the load.
  return entry.equipment_alternatives
    ? !implementsUsed.every(e => NEVER_PLATE_LOADED.has(e))
    : !implementsUsed.some(e => NEVER_PLATE_LOADED.has(e))
}

/**
 * AND A MEDICINE BALL, since 23 Sep 2026. Unlike a dumbbell (the open question
 * above), there is no adjustable version to worry about: a medicine ball is a
 * sealed ball with its weight printed on it, so a button offering to work out
 * its plates describes something that does not exist. Found when a seeded
 * harness plan put Medicine Ball Slams first on the card and two browser
 * drivers checking "no plate calculator where there are no plates" went red.
 * Named rather than inferred from 'stack', for the reason recorded above.
 */
const NEVER_PLATE_LOADED = new Set(['medicine ball', 'kettlebell', 'weighted backpack', 'resistance band'])

/** Round to something actually loadable rather than a number like 43.7kg. */
/**
 * ROUND DOWN TO THE PLATE, for a weight a cap has bound (the lead's third review, 18 Dec 2026): a 40 kg stated squat
 * capped at 44 kg is 42.5, never the 45 the nearest plate would give. Never below the implement's floor (an empty bar
 * is the lightest a bar goes, whatever the cap).
 */
export function roundDownToPlate(kg: number, mode: LoadingMode): number {
  const step = PLATE_STEP_KG[mode]
  if (mode === 'dumbbell') return Math.max(LOADING_FLOOR_KG[mode], onTheRackKg(kg, n => Math.floor(n + 1e-9)))
  return Math.max(LOADING_FLOOR_KG[mode], Math.floor(kg / step + 1e-9) * step)
}

/**
 * A weight under a cap: the weight itself when its plate stays at or under the cap, else the cap rounded DOWN to the
 * plate (`bound`). Asked of the PLATE, not the raw number: a 16.4 kg carry under a 17.4 kg cap is 17.5 on a stack, past
 * the cap, so the cap binds and it is 15.
 */
export function capToPlateKg(kg: number, capKg: number, mode: LoadingMode): { kg: number; bound: boolean } {
  return roundToPlate(kg, mode) > capKg + 1e-9 && roundDownToPlate(capKg, mode) < roundToPlate(kg, mode)
    ? { kg: roundDownToPlate(capKg, mode), bound: true } : { kg, bound: false }
}

export function roundToPlate(kg: number, mode: LoadingMode): number {
  const floor = LOADING_FLOOR_KG[mode]
  const step = PLATE_STEP_KG[mode]
  switch (mode) {
    case 'dumbbell':
      return Math.max(floor, onTheRackKg(kg, Math.round))
    case 'single_implement':
      return Math.max(floor, Math.round(kg / step) * step)
    case 'barbell':
    case 'ez_bar':
      // Below bar weight, prescribe the bar itself.
      return kg <= floor ? floor : Math.round(kg / step) * step
    case 'ball':
      // Whole kilos from 2 kg (a medicine ball).
      return Math.max(floor, Math.round(kg / step) * step)
    case 'stack':
      // Cable and machine stacks have no bar to floor against — applying the
      // barbell's 20kg minimum here inflated light isolation work.
      return Math.max(floor, Math.round(kg / step) * step)
  }
}

// Target percentage step for one "notch" of overload. A flat per-mode kg
// increment (the previous design) is fine on a heavy main lift but is a
// disaster on a light accessory: +2kg on a 6kg dumbbell curl is a 33% jump,
// which an LLM coach review flagged outright as "not physiological... an
// algorithm applying a percentage, not a coach reading a logbook." Main
// compounds (the day's one tier1_compound flagship lift) step ~2.5-5%;
// everything else — secondary compounds and isolation alike — steps
// ~5-10%. Both bands use their midpoint rather than a range because the
// real granularity comes from snapping to the loading mode's actual plate/
// dumbbell/stack step below, not from this rate directly.
const MAIN_LIFT_STEP_RATE = 0.035
/**
 * THE SMALL-LOAD THRESHOLD, ONE NUMBER FOR THE CARD AND THE PRINTED PLAN (17 Dec 2026; it was 8% on the card and 12% in
 * generation). Where one real step of the implement is more than this share of the weight (a 2 kg dumbbell step on
 * 20 kg), reps go first and the weight follows; at or under it (2.5 kg on a 90 kg bench) the weight goes up and the reps
 * hold. CSCS: double progression is for small loads, a barbell lift progresses by load.
 */
export const SMALL_LOAD_STEP_SHARE = 0.08
/**
 * ...EXCEPT A MAIN LIFT IN THE PRINTED PLAN, which keeps generation's old 12% line (CSCS, mine, 17 Dec 2026): 2.5 kg on a
 * 30 kg deadlift is 8.3% and is exactly the jump a coach gives a beginner's main lift every week (linear progression);
 * putting it on reps first held 704 of 9,216 plans' main lifts flat for their first block (measured, test:quality's
 * load_not_progressing). Only a main lift at the bare bar (2.5 kg on 20 kg, 12.5%) climbs reps first.
 */
const MAIN_LIFT_SMALL_LOAD_STEP_SHARE = 0.12
/** The small-load line for this lift in the printed plan. */
export function smallLoadStepShare(entry: ExerciseEntry): number {
  return entry.mechanics_tier === 'tier1_compound' ? MAIN_LIFT_SMALL_LOAD_STEP_SHARE : SMALL_LOAD_STEP_SHARE
}
const ACCESSORY_STEP_RATE = 0.075

// The real step size a loading mode actually offers, in TOTAL kg moved per
// notch — not "per hand." A two-implement dumbbell pair changes both
// dumbbells together (2kg/hand = 4kg total), and physiological stress
// scales with total mass moved, not the per-hand number alone; sizing the
// percentage check off the per-hand figure would let a per-hand increment
// silently represent double the intended relative jump.
function realStepTotalKg(mode: LoadingMode, category: string | null, fromKg?: number): number {
  switch (mode) {
    case 'barbell':
    case 'ez_bar':
      return 2.5
    case 'dumbbell':
      return 2 * dumbbellStepKg(fromKg)
    case 'single_implement':
      return 2
    case 'ball':
      return 1
    case 'stack':
      return category === 'leg_press' ? 5 : 2.5
  }
}

/**
 * THE SMALLEST REAL STEP THIS IMPLEMENT OFFERS, in the units the weight is tracked in (per hand for a pair): 2.5 kg on a
 * bar, 2 kg a hand on dumbbells, one pin on a stack. "Is one step a big jump at this weight?" is asked of THIS, never of
 * the percentage-sized step (getLoadIncrementKg), which an accessory's 7.5% rounds up to a second plate: a 57.5 kg push
 * press read 5 kg (8.7%) as its "step" and was held as a small load (17 Dec 2026, weekly progression).
 */
export function smallestStepKg(entry: ExerciseEntry, fromKg?: number): number {
  const mode = loadingMode(entry)
  const total = realStepTotalKg(mode, categorize(entry), fromKg)
  return mode === 'dumbbell' ? total / 2 : total
}

/**
 * ONE PRINTED WEEK'S STEP FOR A LIFT CLIMBING PAST THE ESTIMATE (the lead's review of weekly progression job 1, 18 Dec
 * 2026; CSCS, the lead's). ONE function for generation and every edit road (swap, ban, ease-off, session rebuild), so a
 * lift re-priced in block 4 climbs as generation's own weeks do. A main lift (tier 1) takes its percentage step, capped
 * at 2.5 kg for an upper-body lift and 5 kg for a lower-body one: 3.5% of a 110 kg bench rounded to 5 kg a week, and a
 * deadlift's 7.5, are a coach's monthly jumps, not weekly ones (NSCA: 2.5-5 kg upper, 5-10 kg lower, applied when the
 * reps are earned; a printed forecast takes the low end). A per-hand dumbbell pair and every accessory take the
 * implement's smallest real step. Never below the smallest real step (a stack that moves in 5s moves in 5s).
 */
const PRINTED_MAIN_STEP_CAP_KG = { upper: 2.5, lower: 5 } as const
export function printedWeeklyStepKg(entry: ExerciseEntry, category: string | null, fromKg: number): number {
  const smallest = smallestStepKg(entry, fromKg)
  // (A per-hand dumbbell pair needs no branch: its percentage step snaps to its smallest real step at any weight a rack
  // holds, measured 18 Dec 2026, and no main lift in the catalogue is a pair.)
  if (entry.mechanics_tier !== 'tier1_compound') return smallest
  const lower = ['hip_hinge', 'knee_dominant', 'single_leg'].includes(entry.movement_pattern)
  const cap = lower ? PRINTED_MAIN_STEP_CAP_KG.lower : PRINTED_MAIN_STEP_CAP_KG.upper
  return Math.max(smallest, Math.min(getLoadIncrementKg(entry, category, fromKg), cap))
}

/**
 * HOW FAR AN UNLOGGED LIFT MAY CLIMB PAST ITS ESTIMATE IN THE PRINTED PLAN (the lead's review, 18 Dec 2026; CSCS, the
 * lead's). The weekly step is a coach's linear forecast and stays; this is the relative backstop on it: with no logged
 * session of the lift since the plan began, the printed weight never stands more than this share above the app's own
 * estimate for the same reps and effort. Once he logs the lift, his log moves it (the card, and the re-forecast).
 * Wider for a beginner (linear progression is the beginner method: weeks of real gains), narrower for a trained lifter
 * (an intermediate gains a few percent a month). A level not known: none, the estimate holds.
 */
const PRINTED_BACKSTOP_BY_LEVEL: Record<string, number> = { beginner: 0.20, novice: 0.15, intermediate: 0.10, advanced: 0.10 }
/** The share for this lifter, from the level as the app KNOWS it (knownLevelOf: a level not read is none). */
export function printedBackstopShare(profile: { training_experience?: string | null } | null | undefined): number {
  return PRINTED_BACKSTOP_BY_LEVEL[knownLevelOf(profile) ?? ''] ?? 0
}

/**
 * THE MOST A PRINTED WEEK MAY STAND, given a fresh estimate at its reps and effort (the lead's review, 18 Dec 2026):
 * the estimate itself for a lifter who may not progress freely (printedCeilingHolds), else the estimate plus the
 * backstop. ONE function for every road that forces a printed weight past the estimate: the block carry, a known
 * (stated) lift's weekly climb, and a ban's replacement crossing into a new block.
 */
/**
 * THE IMPROVISED-LOAD STRAP LIMIT FOR THIS LIFTER, from the level as the app KNOWS it (the lead's third review, 18 Dec
 * 2026): a level not read (knownLevelOf null) gets the beginner's limit, never the novice default a raw read gave it.
 */
export function improvisedStrapLimitKg(profile: { training_experience?: string | null } | null | undefined): number {
  const level = knownLevelOf(profile) ?? 'beginner'
  return IMPROVISED_IMPLEMENT_CEILING_KG[level as keyof typeof IMPROVISED_IMPLEMENT_CEILING_KG] ?? IMPROVISED_IMPLEMENT_CEILING_KG.beginner
}

export function printedClimbCapKg(freshKg: number, holds: boolean, profile: { training_experience?: string | null }): number {
  return holds ? freshKg : freshKg * (1 + printedBackstopShare(profile))
}

/**
 * THE STATED CLIMB, ONE DEFINITION (the lead's third review, 18 Dec 2026): a lift priced from a weight he stated at setup
 * steps `steps` printed weekly steps (printedWeeklyStepKg, from `fromKg`) a loading week, under printedClimbCapKg over a
 * fresh estimate at this week's reps and effort, never below `fromKg` (a cap never pulls a week below the one before).
 * Where the cap binds the weight rounds DOWN to the plate and the week is a hold (`bound`). Generation's weeks 2-3 and
 * every edit road (a swap's or a ban's week stepping from the lift's own last week) call this.
 */
export function statedClimbKg(entry: ExerciseEntry, category: string | null, fromKg: number, steps: number, freshKg: number, holds: boolean, profile: { training_experience?: string | null }, previousKg?: number | null): { kg: number; bound: boolean } {
  const stepped = fromKg + steps * printedWeeklyStepKg(entry, category, fromKg)
  const capped = capToPlateKg(stepped, Math.max(printedClimbCapKg(freshKg, holds, profile), fromKg, previousKg ?? 0), loadingMode(entry))
  return pinHeldWeek(capped.kg, capped.bound, previousKg)
}

/**
 * A HELD WEEK EQUALS THE WEEK BEFORE, EXACTLY (the lead's review of W3, item 6, 19 Dec 2026; CSCS, the lead's). Every cap
 * past the estimate is re-derived from THIS week's fresh estimate, which moves with the week's effort, so a "held" week
 * could print a plate more than the one before. ONE rule for every road that caps a printed climb, given the slot's last
 * loading week in the block (`previousKg`, as printed):
 *   - the cap brings the week BELOW the week before (an estimate that is a ceiling): it comes down, as before;
 *   - the cap binds and leaves nothing above the week before: held, at the week before's number exactly;
 *   - the cap binds but still lets the weight rise: that is a climb (the weight moved), never called a hold.
 * A hold is never carried forward on its own: a lift held only because it was new to the slot climbs from the next week.
 */
export function pinHeldWeek(kg: number, bound: boolean, previousKg: number | null | undefined): { kg: number; bound: boolean } {
  if (previousKg == null || !bound || kg < previousKg - 1e-9) return { kg, bound }
  return kg > previousKg + 1e-9 ? { kg, bound: false } : { kg: previousKg, bound: true }
}

/**
 * The double-progression increment for one "notch" of overload — how much
 * gets added once a trainee has earned it (hit the top of their rep range on
 * every set). `currentWeightKg` must be in the SAME units the caller tracks
 * as "the current weight" (the per-hand number for a two-implement dumbbell
 * pair, the total for everything else) — the return value is in those same
 * units, so callers can add it directly to their baseline.
 *
 * The raw percentage target is snapped to the loading mode's real step
 * granularity and floored at one real step (you can't add half a plate
 * pair). That snapped step can still be a large PERCENTAGE on a light
 * baseline — callers are expected to compare the returned increment against
 * the baseline themselves and, when it exceeds roughly 12%, hold load flat
 * and progress reps instead until the baseline has grown enough to afford a
 * real step (see the loadStepUnaffordable logic in generateMesocycle).
 *
 * Bodyweight movements have no numeric increment — see isExternallyLoaded()
 * callers, which progress those via reps instead and should never call this.
 */
export function getLoadIncrementKg(entry: ExerciseEntry, category: string | null, currentWeightKg: number): number {
  const mode = loadingMode(entry)
  const isDumbbellPair = mode === 'dumbbell'
  const totalCurrentKg = Math.max(0, isDumbbellPair ? currentWeightKg * 2 : currentWeightKg)
  const isMain = entry.mechanics_tier === 'tier1_compound'
  const rate = isMain ? MAIN_LIFT_STEP_RATE : ACCESSORY_STEP_RATE
  const rawStepTotalKg = totalCurrentKg * rate
  const stepGranularity = realStepTotalKg(mode, category, currentWeightKg)
  const snappedTotalKg = Math.max(stepGranularity, Math.round(rawStepTotalKg / stepGranularity) * stepGranularity)
  return isDumbbellPair ? snappedTotalKg / 2 : snappedTotalKg
}

// Equipment that carries a selectable external load in kilograms. Note the
// exclusions: an assisted pull-up machine REDUCES load rather than adding it,
// resistance bands have no meaningful kg value, and cardio machines are not
// loaded at all. Matching on a loose substring like 'machine' would wrongly
// sweep all of those in.
export const LOADED_EQUIPMENT = new Set([
  'barbell', 'dumbbell', 'dumbbells', 'EZ bar', 'kettlebell', 'trap bar',
  't-bar', 'cable machine', 'machine', 'leg press machine',
  'hack squat machine', 'farmer handles', 'medicine ball', 'weighted backpack',
  // ADDED 13 Sep 2026. The machine-floor catalogue expansion (12 Sep) brought
  // six new equipment strings and this Set never grew with them, so every
  // exercise using one was prescribed "Bodyweight" — measured at 26% of
  // generated plans (14 of 54 across the gym/style/goal/experience spread).
  // A Smith machine shoulder press with no weight on it.
  'smith machine', 'hip thrust machine', 'glute kickback machine',
  'hip abduction machine', 'hip adduction machine', 'belt squat machine',
  // ADDED 23 Sep 2026, same shape as the 13 Sep fix directly above, and
  // added in the SAME commit as the catalogue entries this time rather than
  // a day later — Ashley's "more machines to select from" ask brought six
  // new equipment strings; this Set grows with them immediately.
  'standing calf raise machine', 'rotary torso machine',
  'back extension machine', 'reverse hyper machine', 'multi-hip machine',
  't-bar row machine',
])

/**
 * EVERYTHING ELSE, NAMED — the half that makes this a partition instead of an
 * allowlist, and the actual fix.
 *
 * `isExternallyLoaded` used to answer "is this string in the loaded set?",
 * which means an equipment string nobody has classified reads as NO WEIGHT.
 * That failure is silent and it is open: adding an exercise to the catalogue
 * could put "Bodyweight" on a loaded machine without anything objecting. It
 * did exactly that.
 *
 * Listing the unloaded ones does not change what `isExternallyLoaded` returns.
 * It gives `test:load-ceilings` something to check the catalogue AGAINST, so
 * an unrecognised string fails a build rather than quietly costing someone
 * their working weight.
 *
 * THREE OF THESE LOOK LIKE MISSES AND ARE NOT. An ASSISTED pull-up or dip
 * machine subtracts weight rather than adding it and is prescribed through
 * `suggested_assistance_kg`. A resistance band's resistance is real but is not
 * expressible in kilos. The cardio machines have no load to set at all.
 */
export const UNLOADED_EQUIPMENT = new Set([
  'bodyweight', 'resistance band', 'pull-up bar', 'dip bars',
  'assisted pull-up machine',
  // Furniture the lift happens on or in, never the load itself — anything
  // loaded that uses one also carries its own implement string.
  'bench', 'incline bench', 'preacher bench', 'squat rack', 'box', 'plyo box',
  // Implements with no settable weight.
  'ab wheel', 'jump rope', 'battle ropes', 'suspension straps',
  // Cardio.
  'treadmill', 'stationary bike', 'rowing machine', 'elliptical machine',
])

export function isExternallyLoaded(entry: ExerciseEntry): boolean {
  return entry.equipment.some(e => LOADED_EQUIPMENT.has(e))
}

/**
 * DOES THIS PRIMER NEED A NUMBER, OR IS "LIGHT" THE WHOLE ANSWER?
 *
 * Ashley, 18 Sep 2026, mid-session: *"Swapped exercises doesnt show prescribed
 * weights."* Her Kettlebell Swings sat in the primer slot with no weight
 * anywhere on the card and a box offering 0. She put 24kg on the bell.
 *
 * MEASURED: `prescribeLoad` had already worked out 8kg for that slot, with the
 * primer's own RPE label, under every existing ceiling. Three call sites then
 * discarded it — `isPrimer ? null : load.starting_weight_kg` — and across a
 * whole generated mesocycle 64 of 64 primers carried no weight at all. The
 * swap was faithfully reproducing generation; there was no parity gap and
 * nothing missing from the prescription. The app knew and did not say.
 *
 * **The blanket rule is right for most primers and wrong for this one.** The
 * primers the generator picks are wall slides, band hip abductions, bodyweight
 * squat marches — nothing to load, and a number there would be noise. A
 * kettlebell swing cannot be done without choosing a weight.
 *
 * Her ruling, from three options: **a starting weight, kept light** — over
 * saying "Light" with no number, and over asking her once and remembering.
 *
 * WHAT THIS DOES NOT CHANGE, and the half that makes the ruling safe: every
 * primer keeps `Light — movement prep` and keeps *"Stay light and controlled.
 * This is preparation, not a working set."* The number appears beside that
 * sentence, never instead of it.
 */
export function primerCarriesWeight(entry: ExerciseEntry): boolean {
  return isExternallyLoaded(entry)
}

/**
 * WHAT TO PRINT WHERE THE WEIGHT WOULD GO, when there is no weight.
 *
 * Ashley, 17 Sep 2026, swapped a loaded leg curl for a slider curl mid-session
 * and the card showed nothing at all where every other card carried a number.
 * The answer was right; the screen rendered it as an absence, so it read as a
 * failure. "No external load" has to SAY so.
 *
 * AND IT IS NOT ONE KIND. The partition above already makes the distinction
 * this needs, in its own words: "a resistance band's resistance is real but is
 * not expressible in kilos". Printing "Bodyweight" on a band pull-apart would
 * be a second, smaller lie of exactly the kind this is fixing — MEASURED: 22
 * catalogue entries use a band. So the KIND travels with the value, which is
 * the standing rule (CLAUDE.md, the personalBest union of the same week).
 *
 * Returns null rather than guessing for anything whose prescription is not a
 * set of reps at all — a treadmill has no load to state and no reps column to
 * state it beside, and inventing a word for it is how the last one started.
 */
const CARDIO_EQUIPMENT = new Set(['treadmill', 'stationary bike', 'rowing machine', 'elliptical machine'])

export function unloadedLoadLabel(entry: ExerciseEntry): string | null {
  if (isExternallyLoaded(entry)) return null
  if (entry.equipment.some(e => CARDIO_EQUIPMENT.has(e))) return null
  // "BAND" ONLY WHEN A BAND IS THE ONLY WAY TO DO IT (Sal, 14 Nov 2026: "Clamshell — Band" on a plan for somebody with
  // no band). An entry that lists the band as one alternative beside bodyweight is done without one, so the word is
  // the one that is true for everybody it is prescribed to.
  if (entry.equipment.includes('resistance band') && !(entry.equipment_alternatives && entry.equipment.includes('bodyweight'))) return 'Band'
  return 'Bodyweight'
}

// SAFETY: a backpack (or other improvised implement) is not a farmer's
// handle or a dumbbell — there's no rigid frame, the load rides on straps
// and shifts with movement, and failure modes are strap tearing or the
// wearer losing control of a suddenly-shifting load, not just "too heavy to
// hold." A review caught a bodyweight-only NOVICE, in their very first
// calibration week, prescribed a 35-40kg Loaded Backpack Walk with "no
// assessment, no bodyweight-relative anchor, no note on how to build the
// load" — flagged as "the one line in the plan that could actually hurt
// someone." The carry-fraction-of-deadlift model that produces that number
// is otherwise correct for a real farmer's/suitcase carry (rigid handles,
// two hands or braced posture) — the fix here is a hard, absolute ceiling
// specific to IMPROVISED implements, applied after every other calculation,
// that nothing else in this file may exceed regardless of how the estimate
// was derived (standards table, known weight, or a forced within-block ramp
// value). These numbers are deliberately conservative absolutes, not
// bodyweight-relative — a heavier novice doesn't get a heavier backpack
// ceiling, because the strap/posture failure mode doesn't scale with the
// carrier's own strength the way a barbell lift does.
//
// Originally scoped to carries only (isImprovisedCarry) — a follow-up
// review round found Backpack Row prescribed at 45-65kg (a "row" category
// estimate anchored to the full row strength standard, completely
// unrelated to what a backpack can actually deliver) sitting right next to
// a correctly-capped ~25kg Loaded Backpack Walk in the SAME plan, which a
// reviewer called out as internally incoherent on top of being
// individually absurd. Any exercise using the 'weighted backpack' equipment
// tag needs this ceiling, not just carry-prescribed ones — the strap/
// posture failure mode doesn't care whether the movement is a walk or a
// row.
export const IMPROVISED_IMPLEMENT_CEILING_KG: Record<TrainingExperience, number> = {
  beginner: 8,
  novice: 12,
  intermediate: 20,
  advanced: 25,
}

/** Any exercise loaded via an improvised implement (a weighted backpack, not a real farmer's handle/dumbbell/barbell) — regardless of whether it's a carry, a row, or anything else. See IMPROVISED_IMPLEMENT_CEILING_KG's doc comment for why this needs its own hard ceiling. */
export function isImprovisedLoadImplement(entry: ExerciseEntry): boolean {
  return entry.equipment.includes('weighted backpack')
}

// A calibration week (no verified numbers yet) starts under the standards-
// derived estimate rather than trusting it outright — the point is to find
// the real number quickly, not to hand over a confident-looking one. This is
// a MULTIPLIER on the estimate, not a ceiling clamp: the RPE/reps math still
// drives the number, this just nudges the whole thing down for the one week
// where "unverified" matters most.
//
// Tiered by experience, not flat — a flat 0.85 (this file's prior value)
// treats every tier's standards-table claim as equally trustworthy, but they
// are not equally RISKY when wrong. The self-report this multiplier exists
// to protect against ("advanced", "I don't know my numbers") is completely
// unverified either way, and the standards table's spread across tiers is
// large (deadlift: 1.0x bodyweight at beginner, 2.5x at advanced) — an
// overconfident "advanced" claim carries the largest absolute-kg downside
// precisely because the table takes it at face value. Trust decreases as
// that downside grows: a beginner overclaiming novice-level numbers is off
// by a modest margin; an intermediate overclaiming advanced is off by a
// dangerous one on a 217kg-estimated deadlift. A real calibration-week
// reproduction (37yo/87kg male, advanced, unknown lifts) landed a first-ever
// deadlift working set at 130kg under the old flat 0.85 — these values bring
// that same profile to ~70-72.5kg instead.
//
// REVISED 1 Dec 2026 (beta prep #1; CSCS, mine, the lead's approval): those values made the testing week a warm-up.
// Measured on an 85 kg man, the undiscounted estimate at week 1's easy RPE 5-6 against what he was given: intermediate
// squat 85 / 42.5, bench 55 / 27.5, deadlift 112.5 / 55; advanced deadlift 140 / 62.5; and Ashley himself, an
// experienced man, found three lifts in one session far too light. A testing set should be one the person can clearly
// do for the reps at about RPE 6-7, which at these reps is within a plate step of the undiscounted RPE 5-6 figure, so the
// factor sits near 1 and keeps only room for the estimate being wrong; the warm-up ramp before the set and the "How was
// set 1?" answer after it catch an overclaimed level, which halving everybody did not need to. A beginner stays at 0.55
// (the table's guess is least certain, and technique comes first); a novice sits between.
/** From 60, the testing week's factor is at most this (MUST 4, 3 Dec 2026). */
const OLDER_TESTING_WEEK_FACTOR_MAX = 0.70
const CALIBRATION_WEEK_CONSERVATISM_BY_EXPERIENCE: Record<TrainingExperience, number> = {
  beginner: 0.55,
  novice: 0.70,
  intermediate: 0.85,
  advanced: 0.85,
}

/** The smallest testing-week factor (a beginner's): what a lift whose lifter is not known is discounted by (H3). */
export const SMALLEST_TESTING_WEEK_FACTOR = Math.min(...Object.values(CALIBRATION_WEEK_CONSERVATISM_BY_EXPERIENCE))
/** The largest testing-week factor (an intermediate's or advanced lifter's): the most generous a first ramp is ever printed at. */
export const LARGEST_TESTING_WEEK_FACTOR = Math.max(...Object.values(CALIBRATION_WEEK_CONSERVATISM_BY_EXPERIENCE))
/** The testing week's factor for this person: by experience, at most 0.70 from 60 or with the age not known. The constraint audit's
 *  calibration_load_ceiling writes the same rule as literal numbers, so a defect here cannot move both sides. */
export function testingWeekFactor(profile: Pick<UserProfile, 'training_experience' | 'age'>): number {
  // THE LEVEL READ AS KNOWN OR NOT (the lead's re-review of f88f3f0, item 5): '' used to become novice's 0.70 and a
  // mis-cased level indexed nothing (NaN, so a NaN weight). The case is normalised; a level not known takes the smallest
  // factor (a beginner's), the safe side, never NaN.
  const level = knownTrainingLevel(profile.training_experience)
  const factor = level ? CALIBRATION_WEEK_CONSERVATISM_BY_EXPERIENCE[level] : SMALLEST_TESTING_WEEK_FACTOR
  // AN AGE NOT KNOWN IS CAPPED AS FROM 60 (the lead's ruling, CSCS, 12 Dec 2026, B5h): it fails safe; setup has required a
  // birthday since 26 Nov 2026, so it rarely binds. The card's stand-down and the printed plan both read this.
  const age = profile.age
  const ageKnown = typeof age === 'number' && Number.isFinite(age) && age > 0
  return !ageKnown || age >= 60 ? Math.min(factor, OLDER_TESTING_WEEK_FACTOR_MAX) : factor
}

// Every loading week after a trainee's calibration week, for as long as an
// exercise stays unverified (no known working weight, no logged history) —
// not just the first block. A percentage-of-standards schedule (this file
// previously used 65%/75% of the fresh estimate for block 1 weeks 2-3 only)
// still converges toward the full estimate on a timetable; block 2 week 1
// then re-ran the normal estimate pipeline with no discount at all and
// snapped straight to 100% of standards — for a real calibration-week
// reproduction (37yo/87kg male, advanced, unknown lifts) that meant squats
// 55kg -> 135kg and trap-bar deadlift -> 167.5kg at the block boundary, the
// same near-max-unverified-load defect this file's calibration multiplier
// exists to prevent, just deferred four weeks.
//
// The actual invariant: an unverified lift can never move by more than one
// loading-mode increment between consecutive LOADING weeks (deload weeks are
// not a reference point — the next block's week 1 steps from the last real
// loading week). The standards estimate is consulted only as a ceiling in
// case the step would overshoot it (near the equipment floor, or a light
// standards estimate), never as a target to close in on. This runs
// indefinitely — it only stops once the exercise gets a known/logged weight
// and the live progression engine (getDoubleProgressionRecommendation in
// progression-engine.ts) takes over, as today.
const UNVERIFIED_RAMP_STEP_KG: Record<LoadingMode, number> = {
  barbell: 5,
  ez_bar: 5,
  dumbbell: 2,
  single_implement: 2,
  stack: 5,
  ball: 1,
}

export function unverifiedRampStepKg(entry: ExerciseEntry, fromKg?: number): number {
  const mode = loadingMode(entry)
  return mode === 'dumbbell' ? dumbbellStepKg(fromKg) : UNVERIFIED_RAMP_STEP_KG[mode]
}

// Maps a standards category onto the onboarding "known working weight" field
// that anchors it. Only the categories a trainee would actually self-report
// against the big three lifts are included — leg press or hinge-accessory
// work still falls back to the standards-table estimate, since a squat
// number is not a reliable stand-in for those.
const KNOWN_WEIGHT_FAMILY: Partial<Record<string, keyof KnownWorkingWeights>> = {
  squat: 'squat',
  goblet_squat: 'squat',
  bench: 'bench',
  deadlift: 'deadlift',
}

/**
 * Same "is this exercise anchored to a real, verified number" check
 * prescribeLoad runs internally (as `fromKnownWeight`) — exposed so callers
 * building forceStartingWeightKg / unverifiedPreviousLoadingWeekKg
 * (exercise-plan.ts) can decide whether an exercise is still eligible for
 * the unverified per-week step ramp (UNVERIFIED_RAMP_STEP_KG) without
 * duplicating the category -> known-weight-field mapping.
 */
export function hasKnownWorkingWeight(category: string | null, knownWorkingWeights: KnownWorkingWeights | undefined): boolean {
  if (!category) return false
  const family = KNOWN_WEIGHT_FAMILY[category]
  const anchor = family ? knownWorkingWeights?.[family] : undefined
  return anchor != null && anchor > 0
}

// ---------------------------------------------------------------------------
// Per-set load breakdown
// ---------------------------------------------------------------------------
// Same idea as the warm-up ramp-up in warmup.ts (RAMP_SCHEMES / buildRampSets)
// — a percentage-of-target ladder rather than one flat number — but applied to
// the WORKING sets themselves rather than the lead-in to them. A strength or
// power top set is only meaningful relative to lighter build-up sets; jumping
// straight to it cold is a different (worse) prescription than the same
// number arrived at progressively.

// Ascending percent-of-top-set ladder, keyed by set count. The last entry is
// always 100 — the top set is exactly the RPE/reps-adjusted estimate computed
// above, never higher.
const RAMP_PERCENT_TABLE: Record<number, number[]> = {
  1: [100],
  2: [90, 100],
  3: [85, 92, 100],
  4: [80, 88, 94, 100],
  5: [75, 85, 92, 96, 100],
}

function getSetPercents(sets: number, ramping: boolean): number[] {
  const count = Math.max(1, sets)
  if (!ramping || count === 1) return Array(count).fill(100)
  const table = RAMP_PERCENT_TABLE[count]
  if (table) return table
  // Beyond the table: linear ramp from 75% up to the top set.
  return Array.from({ length: count }, (_, i) => Math.round(75 + (25 * i) / (count - 1)))
}

/**
 * How a load number should be labeled. 'per_hand' is for genuine
 * two-implement pairs (Dumbbell Bench Press — both dumbbells move together,
 * each hand holds the SAME number). 'single_side' is for a single implement
 * carried/pressed unilaterally (Suitcase Carry, Overhead Carry — ONE
 * kettlebell, ONE side working at a time) — a review caught "Suitcase Carry
 * ~24kg per hand" and correctly called it "a contradiction in terms — a
 * suitcase carry is one-sided by definition." Driven off implement count
 * (loadingMode) and entry.unilateral, not a per-exercise name list, so any
 * future single-implement unilateral movement gets the right label for
 * free. 'total' is everything else (barbells, bilateral single-implement
 * work like goblet squats, stacks).
 */
/**
 * Equipment that IS a selectorised weight stack, as opposed to everything
 * loadingMode() sorts into 'stack' by falling through.
 *
 * The distinction matters because 'stack' is the fallback bucket: 18 of the
 * database's 28 unilateral entries land in it, and 17 of those are bodyweight
 * or resistance-band work. Keying the per-side rule on the bucket would get
 * the right answer for the wrong reason and would start halving band and
 * bodyweight movements the moment one of them became externally loaded.
 */
const STACK_MACHINE_EQUIPMENT = new Set([
  'cable machine', 'machine', 'leg press machine', 'hack squat machine',
])

/**
 * Does this exercise's prescribed number describe what ONE SIDE handles,
 * rather than the total the body moves?
 *
 * Three ways that happens, and they had been written out by hand at each call
 * site, which is how the third went missing for as long as it did:
 *
 *   1. A dumbbell PAIR — two implements, one per hand.
 *   2. A unilateral SINGLE IMPLEMENT — one kettlebell, one side working
 *      (Suitcase Carry, Overhead Carry). A review caught this one: a one-arm
 *      overhead carry was prescribed 36kg to a lifter who presses 42.5kg with
 *      a barbell, because a single implement was assumed to be held
 *      bilaterally like a goblet squat.
 *   3. A unilateral WEIGHT STACK — a one-arm cable movement. Missed entirely
 *      until now, because a cable machine falls into loadingMode()'s 'stack'
 *      bucket and nothing there was ever tested for unilateral. Measured
 *      before this fix: Cable Lateral Raises at 37.5kg for a 120kg advanced
 *      male, against a 25kg category ceiling — 51 of the 54 remaining
 *      failures in the whole constraint audit, all one exercise, all one arm
 *      being handed the number derived for two.
 *
 * The standards model always produces a TOTAL, so per-side means halve it.
 */
export function isPerSideLoad(entry: ExerciseEntry): boolean {
  const mode = loadingMode(entry)
  if (mode === 'dumbbell') return true
  if (!entry.unilateral) return false
  if (mode === 'single_implement') return true
  return entry.equipment.some(e => STACK_MACHINE_EQUIPMENT.has(e))
}

export type LoadLabelMode = 'per_hand' | 'per_leg' | 'single_side' | 'total'

/**
 * A per-side movement worked by the LEGS says "per leg". Ashley, 10 Sep 2026,
 * on a leg curl captioned per hand: *"it says per hand even though it's per
 * leg."* "(single side)" is not wrong, but it is the language of an arm — she
 * reads the caption to decide what to load, and a caption she has to translate
 * is a caption doing half its job.
 *
 * Read from the muscles the movement trains rather than a new flag on every
 * entry: an exercise already declares what it works, and a second field saying
 * the same thing is a second field to get out of step.
 */
const LOWER_BODY_MUSCLES = new Set(['hamstrings', 'quads', 'quadriceps', 'glutes', 'calves', 'adductors', 'abductors', 'hip flexors'])

export function isLowerBodyMovement(entry: ExerciseEntry): boolean {
  return (entry.primary_muscles ?? []).some(m => LOWER_BODY_MUSCLES.has(m.toLowerCase()))
}

export function loadLabelMode(isDumbbell: boolean, isSingleSide: boolean, isLowerBody = false): LoadLabelMode {
  if (isDumbbell) return 'per_hand'
  if (isSingleSide) return isLowerBody ? 'per_leg' : 'single_side'
  return 'total'
}

/**
 * The display label for an exercise — the one place every call site should
 * ask, instead of re-deriving it.
 *
 * Must agree with isPerSideLoad by construction, not by coincidence: a number
 * that gets halved while its caption still says "total" is worse than either
 * error alone, because the caption is what a trainee uses to decide whether
 * to load one dumbbell or two.
 */
const ONE_LEG_NAME = /single[- ]leg|one[- ]leg|iso-lateral|kickback/i

export function labelModeForEntry(entry: ExerciseEntry): LoadLabelMode {
  const mode = loadingMode(entry)
  // "PER LEG" NEEDS ONE LEG WORKING (21 Nov 2026). Load on one side plus leg muscles was read as one leg, so a
  // Suitcase Deadlift (one dumbbell at the side, both feet down) said "per leg". A stack machine worked one leg at a
  // time, or a name that says so, is per leg; anything else held on one side is "(single side)".
  const oneLeg = mode === 'stack' || ONE_LEG_NAME.test(entry.name)
  return loadLabelMode(mode === 'dumbbell', isPerSideLoad(entry) && mode !== 'dumbbell', isLowerBodyMovement(entry) && oneLeg)
}

export function formatLoad(kg: number, labelMode: LoadLabelMode): string {
  switch (labelMode) {
    case 'per_hand': return `~${kg}kg per hand`
    case 'per_leg': return `~${kg}kg per leg`
    case 'single_side': return `~${kg}kg (single side)`
    case 'total': return `~${kg}kg`
  }
}

/** " per hand", " per leg", " (single side)" or "": how this lift's number is counted, by its name. A name the catalogue
 *  does not know says nothing. */
export function loadUnitWords(exerciseName: string | null | undefined): string {
  const entry = exerciseName ? getExerciseEntry(exerciseName) : undefined
  return entry ? formatLoad(0, labelModeForEntry(entry)).replace('~0kg', '') : ''
}

/**
 * A LIFT'S WEIGHT IN WORDS, WITH ITS UNIT: "24kg per hand", "50kg (single side)", "80kg" (22 Dec 2026). The card said
 * "per hand" and the records, the history and the weeks-ahead line said a bare "24kg", which reads as a weaker lift. One
 * function for all of them, the card's own label (labelModeForEntry).
 */
export function kgWords(exerciseName: string | null | undefined, kg: number): string {
  return `${kg}kg${loadUnitWords(exerciseName)}`
}

/**
 * Split a formatLoad() string back into the parts a screen needs to lay out —
 * the number big, its unit small.
 *
 * WHY THIS EXISTS RATHER THAN EACH SCREEN RE-DERIVING THE LABEL. formatLoad's
 * output was already stored on every exercise as `suggested_load`, and only
 * LoadChip read it: ExerciseLine and ExerciseRow re-rendered the raw
 * `suggested_load_kg` with a hard-coded "kg" and lost the qualifier. Half of
 * every plan is priced per hand (1126 of 2356 prescriptions measured), so
 * half the weights the app showed were in a different unit from the one
 * beside them, unmarked.
 *
 * The alternative was giving each screen the ExerciseEntry and having it call
 * loadingMode/loadLabelMode itself. That is the shape that produced the
 * original single-implement bug — three copies of one rule, and one of them
 * wrong. Parsing our own output is only safe because this function sits
 * directly beneath the function that writes it; move either and they drift.
 * test:load-display round-trips all three shapes for that reason.
 *
 * Returns null for a display that is not a weight at all ('Bodyweight',
 * 'Choose by feel') — those are sentences, not numbers with units.
 */
export function splitLoadDisplay(display: string): { approx: boolean; value: string; unit: string } | null {
  const m = /^(~?)(\d+(?:\.\d+)?)kg(.*)$/.exec(display.trim())
  if (!m) return null
  return { approx: m[1] === '~', value: m[2], unit: `kg${m[3]}` }
}

/**
 * Builds the per-set display array. `topSetKg` is the same fully-adjusted
 * (standards-derived, RPE/reps-scaled) number used for starting_weight_kg —
 * ramping sets are lighter fractions of it, never a separately-derived
 * number, so the top set always matches what the rest of the UI shows.
 */
function buildPerSetLoads(
  topSetKg: number,
  sets: number,
  mode: LoadingMode,
  labelMode: LoadLabelMode,
  ramping: boolean,
): PerSetLoad[] {
  const percents = getSetPercents(sets, ramping)
  return percents.map((percent, i) => {
    const kg = percent >= 100 ? topSetKg : roundToPlate((topSetKg * percent) / 100, mode)
    return {
      set_number: i + 1,
      load_kg: kg,
      display: formatLoad(kg, labelMode),
    }
  })
}

/**
 * KEEP THE WEIGHT CHIPS IN STEP WHEN THE SET COUNT CHANGES.
 *
 * Measured 14 Sep 2026 across four profiles: 149 of 1,029 loaded exercises
 * (14.5%) shipped a `per_set_load` whose length did not match `sets` — a card
 * reading "3 working sets" above four weight chips. Ashley saw it on a real
 * screen.
 *
 * MANY WRITERS, BOTH DIRECTIONS. `sets` is changed by at least five passes
 * after the loads are built: the time-cap set trimmer (two sites), the
 * duration-budget pass, the duration filler, the conditioning progression,
 * and the weekly pattern-balance pass — which both bumps AND trims. Chips
 * longer than sets is the common shape; chips shorter happens too.
 *
 * I NAMED THE CAUSE WRONG TWICE, which is why this paragraph exists rather
 * than a single culprit. The first note said the balance pass bumped sets;
 * the direction alone disproved that, since the observed defect was too MANY
 * chips. The correction then named the time-cap trimmer as "the" cause —
 * true of the majority, and still wrong as a diagnosis, because patching
 * those two sites left 52 behind and the last 72 came from the balance pass
 * after all, trimming rather than bumping. Both errors came from reasoning
 * about which pass could produce the symptom instead of reconciling at the
 * point where days are handed over and measuring what was left.
 *
 * WHY RE-DERIVED, NOT SLICED. A ramp is 70/80/90/100% of the top set, so
 * dropping a set is not "delete an entry" — it is a different ramp. Taking it
 * through `getSetPercents` means a resized ramp is the same shape generation
 * would have produced for that many sets, rather than a truncation that only
 * looks right.
 *
 * Ramping is read off the array rather than passed in: if every entry is the
 * same weight it was never a ramp, and inventing one here would add work
 * nobody prescribed.
 */
export function resizePerSetLoads(
  perSet: PerSetLoad[] | null | undefined,
  sets: number,
  entry: ExerciseEntry,
): PerSetLoad[] | null {
  if (!perSet || perSet.length === 0) return perSet ?? null
  if (sets <= 0) return perSet
  if (perSet.length === sets) return perSet
  const mode = loadingMode(entry)
  const labelMode = labelModeForEntry(entry)
  // The top set is what every percent is a percent OF, and it survives a
  // resize unchanged — you lose or gain a lighter set, never the working one.
  const top = perSet.reduce((max, p) => Math.max(max, p.load_kg), 0)
  const ramping = new Set(perSet.map(p => p.load_kg)).size > 1
  return buildPerSetLoads(top, sets, mode, labelMode, ramping)
}

/**
 * Phrases the double-progression rule against the actual rep range and
 * increment size, so "the rep range must be meaningful" isn't just a number
 * — the trainee is told exactly what triggers the next bump.
 */
function buildProgressionBasis(repRangeLabel: string | undefined, incrementKg: number, labelMode: LoadLabelMode): string {
  const topOfRange = repRangeLabel?.match(/(\d+)\s*$/)?.[1]
  const incrementText = formatLoad(incrementKg, labelMode).replace(/^~/, '')
  const target = topOfRange ? `${topOfRange} reps` : 'the top of your rep range'
  return `Hit ${target} on every set this session? Add ${incrementText} next time. Otherwise hold this weight and chase more reps first.`
}

/** For 'reps'/'maintain'-emphasis goals (and any bodyweight movement): the weight is intentionally NOT the progression lever this block, so the basis says what actually IS — the climbing rep target — instead of a load-progression rule that will never fire. */
function buildRepsProgressionBasis(repRangeLabel: string | undefined): string {
  return repRangeLabel
    ? `Weight holds here by design — the rep target (${repRangeLabel} this week) is what's climbing through the block. Add reps, not load.`
    : `Weight holds here by design this block — reps are the lever climbing week to week, not load.`
}

/**
 * The body the standards model is about to use, and whether any of it is
 * ours rather than theirs.
 *
 * types.ts states the policy for these fields: "undefined means 'the user
 * has not told us', never 'assume something sensible' … NEVER substitute a
 * default when one of these is missing." The nutrition side honours it
 * (resolveBodyMetrics -> null -> MissingBodyMetricsNotice). This file did
 * not. Three `||`s turned a refusal into a 30-year-old 75kg man, silently,
 * and every prescribed kilo in the app came out of them — including for
 * the ~12 standards categories the onboarding "I know my numbers" answer
 * never anchors.
 *
 * Measured before this change (scripts/run-assumed-body-report.ts): a 55kg
 * 52-year-old woman who declined all three was prescribed a mean 2.01x her
 * own week-1 loads, rising to 2.09x by week 5, with 18 of 18 shared lifts
 * more than 15% too heavy and a worst case of 3.00x. Every one of those
 * numbers was labelled "suggested" — the same word used for an estimate
 * built from a real body. Sex is the larger half of the error: female
 * standards are 0.53-0.67x male, and the old check was
 * `=== 'female' ? … : 'male'`, so *unknown* fell to male rather than being
 * treated as unknown.
 *
 * Why this does NOT return null the way resolveBodyMetrics does: a refusal
 * must still produce a plan, and Ashley's ruling was to keep a real number
 * on screen and make it start low and self-correct. So it returns the
 * substituted body AND the fact that it is substituted — no consumer can
 * read the number without also being handed the caveat.
 */
export interface BodyBasis {
  weightKg: number
  gender: 'male' | 'female'
  ageYears: number
  /** True when ANY of the three below was invented rather than reported. */
  assumed: boolean
  /** Which ones, in the same user-facing words missingBodyMetrics() uses. */
  missing: ('weight' | 'sex' | 'age')[]
}

/**
 * The body used when we have nothing.
 *
 * Named, and in one place, so it can never again be three anonymous literals
 * inside an expression — the form the defect took for its whole life.
 *
 * DELIBERATELY NOT AN AVERAGE PERSON. The old values (75kg, male, 30) were
 * the middle of the population, which sounds neutral and is not: it makes the
 * error symmetric when the CONSEQUENCES of the error are not. Prescribing a
 * light trainee twice what they can lift is a squat that can hurt them on
 * their first ever session. Prescribing a heavy trainee half what they can
 * lift is one boring set, which they then correct by logging what they
 * actually did — the app's whole self-correction path, and the exact thing a
 * calibration week asks them to do.
 *
 * So: the light end of the adult range, and the lower of the two standards
 * tables. Not a guess at who they are — a floor to start from until they tell
 * us or lift something. It is released per-field: someone who gives a weight
 * but declines their age keeps their real weight.
 *
 * Age 60 rather than 30 for the same reason — ageAdjustment() is flat to 40
 * and only falls after, so an assumed 30 was the single most aggressive
 * choice available.
 */
const ASSUMED_BODY = { weightKg: 50, gender: 'female' as const, ageYears: 60 }

export function resolveBodyBasis(profile: UserProfile): BodyBasis {
  const missing: BodyBasis['missing'] = []
  if (!profile.weight_kg) missing.push('weight')
  if (!profile.gender) missing.push('sex')
  if (!profile.age) missing.push('age')
  return {
    weightKg: profile.weight_kg || ASSUMED_BODY.weightKg,
    // Explicit on both real values, so only genuine absence falls through to
    // the assumed default — the old ternary silently sorted "unknown" into
    // the heavier of the two standards tables.
    gender: profile.gender === 'female' ? 'female' : profile.gender === 'male' ? 'male' : ASSUMED_BODY.gender,
    ageYears: profile.age || ASSUMED_BODY.ageYears,
    assumed: missing.length > 0,
    missing,
  }
}

/**
 * What we say about a number we could not build from this person's body.
 *
 * House style is MissingBodyMetricsNotice's: name the gap, say what still
 * works, give one action, stop. No apology, no nagging, and above all no
 * placeholder dressed up as a measurement — the number on screen is real,
 * it is just deliberately low, and the copy says so rather than letting
 * "suggested" imply it was derived from them.
 */
function bodyGapPhrase(missing: BodyBasis['missing']): string {
  if (missing.length === 1) return `your ${missing[0]}`
  if (missing.length === 2) return `your ${missing[0]} or ${missing[1]}`
  return `your ${missing.slice(0, -1).join(', ')} or ${missing[missing.length - 1]}`
}

function buildAssumedBodyBasis(profile: UserProfile, isCalibrationWeek: boolean): string {
  const gap = bodyGapPhrase(resolveBodyBasis(profile).missing)
  const opener = `We don't know ${gap}, so this can't be worked out from your body — it starts low on purpose instead of guessing.`
  return isCalibrationWeek
    ? `${opener} Find the weight where the last rep feels like RPE 7 (3 reps left) and log it; next week builds from YOUR number.`
    : `${opener} Log what you actually lift and the plan rebuilds from it — or add ${gap === 'your weight' ? 'it' : 'them'} in Profile.`
}

/**
 * AN UNPROVEN "ADVANCED" IS TESTED AS INTERMEDIATE (Builder D1, 21 Dec 2026; CSCS, mine; BACKLOG has the basis). His live
 * report: a fresh plan for an 86 kg man who ticked Advanced printed Deadlifts at 152.5 kg x 8-10 with 2-3 in reserve, an
 * implied max of 2.5x body weight, the top row of the standards table, for someone the app had never seen lift. The level
 * is self-reported and is the least reliable answer setup gets; the advanced row is the one where an overclaim costs the
 * most. So the TESTING WEEK's price (every lift in it, the calibration ramp's target included, and a swap priced at it)
 * reads Advanced as Intermediate. Outside the testing week the advanced row stands (his own chosen numbers, e.g. the 32 kg
 * swing, are set there), and the printed weeks after it climb from the testing week's number one step at a time until his
 * log re-forecasts them. A stated weight is never capped. Every other use of his level (volume, variations, catch-up) is
 * untouched.
 */
const UNPROVEN_LEVEL_CEILING: TrainingExperience = 'intermediate'
/** The level a strength table is read at for an ESTIMATE: his own, with Advanced read as Intermediate (above). */
export function pricedLevel(raw: string | null | undefined): TrainingExperience {
  const experience = (raw || 'novice') as TrainingExperience
  return experience === 'advanced' ? UNPROVEN_LEVEL_CEILING : experience
}

function resolveParentOneRepMaxKg(lift: LiftFamily, profile: UserProfile): number {
  const experience = (profile.training_experience || 'novice') as TrainingExperience
  const body = resolveBodyBasis(profile)
  return body.weightKg * STRENGTH_STANDARDS_1RM_PER_BW[lift][body.gender][experience] * ageAdjustment(body.ageYears)
}

/**
 * A HELD SQUAT FOR A LIGHT LIFTER (25 Dec 2026, plans-to-nine wave 1; the lead's CSCS decision: a stand-in for a bar squat is a
 * working load, never a 2-4 kg toy). A goblet squat's 0.35 of the back squat, and a dumbbell front squat's 0.4, are a strong
 * lifter's: the arms give out holding the weight long before the legs do. Someone who squats 26 kg is not limited by holding
 * 12, so below what arms hold easily (HELD_SQUAT_ARM_LIMIT_KG, as a max) the share is the legs' own 0.55, and it falls back
 * to the table's as the squat grows. Above a squat max of about 63 kg nothing changes. Never while a stated squat prices it.
 */
const HELD_SQUAT_SHARE = 0.55
const HELD_SQUAT_ARM_LIMIT_KG = 22
/** The lightest a held squat is worth doing in a testing week, where the estimate is above it. */
const LIGHTEST_HELD_SQUAT_KG = 6
/**
 * AND THE SAME FOR A HAND-WEIGHT ROW OR HINGE THAT STANDS IN FOR THE BAR: the testing week's discount took a light beginner from
 * an estimate of 5 kg a hand to 2, a toy on the strongest pulling and hinging muscles she has. In total, both hands; never
 * above her estimate, and never from 60 or where the lift works a joint on her list (those keep the whole discount).
 */
const LIGHTEST_ROW_OR_HINGE_KG = 8
function testingWeekLeastKg(entry: ExerciseEntry, profile: UserProfile): number {
  if (heldSquatFactor(entry, profile) > 1) return LIGHTEST_HELD_SQUAT_KG
  const mode = loadingMode(entry)
  const strongPattern = entry.movement_pattern === 'horizontal_pull' || entry.movement_pattern === 'hip_hinge'
  return strongPattern && /_compound$/.test(entry.mechanics_tier) && (mode === 'dumbbell' || mode === 'single_implement')
    && !((profile.age ?? 60) >= 60) && flaggedJointLoadFactor(entry, profile) === 1 ? LIGHTEST_ROW_OR_HINGE_KG : 0
}
/**
 * A FIRST WEIGHT TOO SMALL TO DISCOUNT (28 Dec 2026, the paired mark; the lead's CSCS rule). Traced: the strength table is not what was
 * low. At 60-64 kg it gives a novice woman 12 kg a hand on a dumbbell bench and 29 kg on a pulldown as a max, against the 13
 * and 31 strengthlevel.com publishes (a beginner 7 and 19, against 5-7 and 19). What was low is everything after it: the testing
 * week took 30 to 45% off a weight that was already a few kilos, the nearest dumbbell took more, and later blocks were
 * carried from that. A discount is room for the estimate being wrong; under these weights the real step below the estimate
 * is that room, and an error is a kilo or two. So the first weight is the app's own estimate rounded DOWN, up to the figures here
 * (in total, both hands), and the usual discount above them. Never over the estimate, never lower than before. Not
 * for anyone whose estimate is a ceiling, nor split-stance work, where balance sets the weight.
 */
const SMALL_FIRST_WEIGHT_KG: Partial<Record<LoadingMode, number>> = { dumbbell: 12, single_implement: 12, stack: 15 }
function smallFirstWeightKg(entry: ExerciseEntry, profile: UserProfile): number {
  if (!/_compound$/.test(entry.mechanics_tier) || entry.movement_pattern === 'single_leg' || entry.movement_pattern === 'carry' || isImprovisedLoadImplement(entry) || startsHeldBack(entry, profile)) return 0
  // (Never a backpack: it opened at the most a bag may hold, with nowhere to climb. A one-sided lift is one hand of the pair, or half the stack.)
  return SMALL_FIRST_WEIGHT_KG[loadingMode(entry)] ?? 0
}
/** Someone whose first weight keeps the whole discount: a health tick, pregnancy, a joint of his this lift loads, an injury in his own words, or anything about him not read. */
export function startsHeldBack(entry: ExerciseEntry, profile: UserProfile): boolean {
  if (!healthConditionsKnown(profile) || hasHealthCondition(profile) || isPregnant(profile) || !injuriesKnown(profile) || knownLevelOf(profile) == null) return true
  if (!(Number(profile.age) > 0) || !(Number(profile.weight_kg) > 0) || !profile.gender) return true
  const codes = profile.injuries ?? [], joints = new Set<string>(codes.flatMap(c => INJURED_JOINTS[c] ?? []))
  return codes.some(c => !INJURED_JOINTS[c]) || (entry.loads_joints ?? []).some(j => joints.has(j))
}

/**
 * ONE BELL FROM THE FLOOR, FOR A LIGHT LIFTER (the same day; heldSquatFactor's rule for a hinge): 0.28 of the bar's deadlift is where one
 * bell runs out for a strong lifter. Someone who would pull 28 kg is not limited by holding 8 to 12, and was given 4. Half her
 * deadlift, up to a max of 16 kg; from a deadlift max of about 57 kg nothing changes. Never while a stated deadlift prices it.
 */
const HELD_HINGE_SHARE = 0.5
const HELD_HINGE_LIMIT_KG = 16
function heldHingeFactor(entry: ExerciseEntry, profile: UserProfile): number {
  if (entry.name !== 'Kettlebell Deadlift' || startsHeldBack(entry, profile)) return 1
  const pull = resolveParentOneRepMaxKg('deadlift', profile)
  return pull > 0 ? Math.max(1, Math.min(HELD_HINGE_SHARE * pull, HELD_HINGE_LIMIT_KG) / (variantPriceFraction(entry) * pull)) : 1
}
function heldSquatFactor(entry: ExerciseEntry, profile: UserProfile): number {
  const table = entry.name === 'Dumbbell Front Squat' ? 0.4 : categorize(entry) === 'goblet_squat' ? 0.35 : null
  if (table == null) return 1
  const squat = resolveParentOneRepMaxKg('squat', profile)
  return squat > 0 ? Math.max(1, Math.min(HELD_SQUAT_SHARE * squat, HELD_SQUAT_ARM_LIMIT_KG) / (table * squat)) : 1
}

/**
 * A PULLDOWN OR A SEATED ROW FOR AN OLDER OR A SMALL PERSON (the same day; the lead's rule: about a quarter of body weight to open with). The
 * table's age and weight steps put a healthy woman of 70 and 60 kg at a max of 16 kg, so she opened at 7.5: lighter than the bar in
 * her hands. Published figures for a woman of her weight run from 19 (never trained) to 31 (a novice). So the max on a two-arm stack pull is
 * read as at least two fifths of body weight, up to 24 kg; a stronger person's own figure stands. Seated, on a pin, nothing falls. Never
 * for anyone startsHeldBack names, nor for a backpack, which has nowhere to climb.
 */
const STACK_PULL_SHARE = 0.4
const STACK_PULL_LIMIT_KG = 24
function stackPullFactor(entry: ExerciseEntry, profile: UserProfile, tableMaxKg: number | null): number {
  if (!/_compound$/.test(entry.mechanics_tier) || !/^(vertical|horizontal)_pull$/.test(entry.movement_pattern) || loadingMode(entry) !== 'stack' || isImprovisedLoadImplement(entry) || isPerSideLoad(entry) || startsHeldBack(entry, profile)) return 1
  const max = (tableMaxKg ?? 0) * variantPriceFraction(entry)
  return max > 0 ? Math.max(1, Math.min(STACK_PULL_SHARE * Number(profile.weight_kg), STACK_PULL_LIMIT_KG) / max) : 1
}
/** The session sheet's own share of this lift (session-blueprints.ts PRICES), on a blueprint plan only. It never raises a lift for anyone startsHeldBack names, nor one already priced lighter for an injury. */
function sheetPriceFactor(entry: ExerciseEntry, profile: UserProfile): number {
  const row = BLUEPRINTS_IN_BUILD && profile.sheet_prices ? PRICES[entry.name] : undefined
  if (!row) return 1
  const level = knownLevelOf(profile), sex = profile.gender === 'female' ? 'f' : 'm'
  const pin = (level === 'beginner' || level === 'novice') && categorize(entry) && loadingMode(entry) === 'stack' && !isPerSideLoad(entry) ? ON_A_PIN[level][sex] - 1 : 0
  const times = row[sex] * (level === 'beginner' ? row.start ?? 1 : level === 'novice' ? row.novice ?? 1 : 1) * (1 + (Number(profile.age) >= 60 ? pin / 2 : pin))
  if (flaggedJointLoadFactor(entry, profile) < 1 || (times > 1 && startsHeldBack(entry, profile))) return 1
  return row.back != null && profile.injuries?.includes('lower_back') ? Math.min(times, row.back) : times
}
/** A lift over more than one joint that carries a weight: what a health tick prices with reps to spare. */
export function isLoadedCompoundEntry(entry: ExerciseEntry): boolean {
  return /_compound$/.test(entry.mechanics_tier) && isExternallyLoaded(entry)
}

/**
 * Resolves a COMPOUND standards category (a real lift, or a derived-family
 * scale of one) to the 1RM the standards model implies for this profile.
 * percentOf1RM() then converts that into an actual working weight for the
 * reps/RPE this set is prescribed at. Returns null for isolation categories
 * — see resolveIsolationReferenceKg, which is NOT a 1RM and must not be
 * run through this same path (see that function's doc comment for why).
 */
function resolveCompoundOneRepMaxKg(category: string, profile: UserProfile): number | null {
  if (category in STRENGTH_STANDARDS_1RM_PER_BW) {
    return resolveParentOneRepMaxKg(category as LiftFamily, profile)
  }
  const derived = DERIVED_COMPOUND_SCALE[category]
  if (derived) {
    return resolveParentOneRepMaxKg(derived.parent, profile) * derived.scale
  }
  return null
}

/**
 * Resolves an ISOLATION category to a REFERENCE WORKING WEIGHT (achievable
 * for ~10 reps at RPE 8) — not a 1RM. Isolation loads scale off this
 * reference by the RATIO of percentOf1RM at the actual reps/RPE to
 * percentOf1RM at the reference point, rather than being multiplied by a
 * fresh percentOf1RM(actual)/100 the way a true 1RM would be. Multiplying a
 * reference-working-weight by %1RM(actual)/100 would discount it as if it
 * WERE a 1RM (which already has its own ~77% discount baked into the
 * reference point) and cut the number twice.
 */
function resolveIsolationReferenceKg(category: string, profile: UserProfile): number | null {
  const isolation = ISOLATION_FRACTION_OF_COMPOUND[category]
  if (isolation) return resolveParentOneRepMaxKg(isolation.parent, profile) * isolation.fraction
  // Bodyweight-anchored: the same body basis and age taper the parent-lift
  // path uses, without a parent lift in between. resolveBodyBasis means an
  // assumed body flows through here exactly as it does everywhere else, and
  // prescribeLoad's bodyAssumed copy already covers this branch.
  const ofBodyweight = ISOLATION_FRACTION_OF_BODYWEIGHT[category]
  if (!ofBodyweight) return null
  const body = resolveBodyBasis(profile)
  const experience = profile.training_experience || 'novice'
  return body.weightKg * (ofBodyweight[experience] ?? ofBodyweight.novice) * ageAdjustment(body.ageYears)
}

/**
 * Whether this isolation exercise's reference working weight — the same
 * baseline resolveIsolationReferenceKg computes, before any per-week RPE/
 * rep scaling — would round below the exercise's OWN equipment floor (an
 * empty 20kg bar, a 10kg EZ bar). Only barbell/EZ-bar modes have a floor
 * high enough for this to matter — dumbbell (2kg), single_implement (2kg)
 * and stack (5kg) floors are low enough that a genuinely light target
 * still displays close to its real value. Used by exercise selection to
 * prefer a lower-floor same-substitution_group sibling instead of
 * silently clamping a lighter trainee's true target up to a bar weight
 * the number never actually represented — the exact "Barbell Curls=20kg,
 * Dumbbell Curls=5kg" incoherence a real trainee would see as two
 * unrelated numbers for the same muscle, when both are really just this
 * one gap wearing two different implements.
 */
export function isolationTargetBelowFloor(entry: ExerciseEntry, profile: UserProfile): boolean {
  const mode = loadingMode(entry)
  if (mode !== 'barbell' && mode !== 'ez_bar') return false
  const category = categorize(entry)
  if (!category) return false
  const reference = resolveIsolationReferenceKg(category, profile)
  if (reference == null) return false
  // Fed by resolveParentOneRepMaxKg, so an assumed body flows through here
  // for free — which is the point. Exercise SELECTION was contaminated by the
  // same substitution as load: with the old 75kg male stand-in, a 50kg woman
  // never got the lower-floor dumbbell sibling and was handed a 20kg barbell
  // curl. Nothing to add here; it just had to be true at the chokepoint.
  // THE SAME FIGURE THE PRICE STARTS FROM (18 Nov 2026): a lighter variant's share is applied here too, so this
  // pre-check and prescribeLoad cannot disagree about a fractioned barbell isolation lift. No entry in that position
  // exists today (the two fractioned isolation lifts are dumbbell ones, which this function does not reach).
  return reference * variantPriceFraction(entry) < LOADING_FLOOR_KG[mode]
}

/**
 * A LIFT THAT WORKS A FLAGGED JOINT STARTS LIGHTER (15 Nov 2026; his ruling "Allow it, lighter", after Marcus's knee
 * surgery). The injury filter removes what is unsafe for a joint; what it keeps but that still loads the joint (a leg
 * press for a knee) is priced at 80%. CSCS basis: one clear step down from the estimate, the same size as the app's
 * return-after-a-break ease (6-12 weeks out), so the first sets are comfortably submaximal and the logged sets set the
 * weight from there. A movement tagged as rehab for that joint is not discounted: it is already prescribed light.
 */
export const FLAGGED_JOINT_LOAD_FACTOR = 0.8

/**
 * THE KNEE ONLY, for now. Measured 15 Nov 2026: the same rule for every joint would reach 24 more lifts (6 for a
 * shoulder, the nurse's floor press among them; 5 wrist, 9 hip, 4 elbow). Defensible, but wider than his ruling and
 * the written plan (docs/plans/knee-loaded-work.md), so it is listed there as the next step rather than done here.
 */
const LOAD_EASED_JOINTS = new Set(['knee'])

/**
 * A LEG MACHINE FOR A SORE BACK STARTS AT WHAT HE COULD SQUAT (26 Dec 2026, the coaches' re-mark; CSCS). The leg press and belt
 * squat are what is left when the squat goes, and their price ignored the back: 160 kg on the belt, 190 on the press. The pelvis
 * rolls under at the bottom of a heavy press, which is how a sore back is hurt on one. As a share of his squat: the belt and
 * hack squat at most the squat itself, the leg press at most 1.3 of it.
 */
const BACK_LEG_MACHINE_OF_SQUAT = { squatting: 1.0, pressing: 1.3 }
function soreBackLegMachineFactor(entry: ExerciseEntry, injured: ReadonlySet<string>): number {
  if (!injured.has('lower_back_axial') || categorize(entry) !== 'leg_press') return 1
  const share = variantPriceFraction(entry)
  return Math.min(1, (share < 1 ? BACK_LEG_MACHINE_OF_SQUAT.squatting : BACK_LEG_MACHINE_OF_SQUAT.pressing) / (DERIVED_COMPOUND_SCALE.leg_press.scale * share))
}

/** Is this lift priced lighter for something on his injuries list (a weight he had before it does not come along)? */
export function easedForInjury(entry: ExerciseEntry, profile: Pick<UserProfile, 'injuries'>): boolean {
  return flaggedJointLoadFactor(entry, profile) < 1
}

function flaggedJointLoadFactor(entry: ExerciseEntry, profile: Pick<UserProfile, 'injuries'>): number {
  const injured = new Set((profile.injuries ?? []).flatMap(code => INJURED_JOINTS[code] ?? []))
  return Math.min(soreBackLegMachineFactor(entry, injured), easedJointFactor(entry, injured))
}
function easedJointFactor(entry: ExerciseEntry, injured: ReadonlySet<string>): number {
  const flagged = new Set([...injured].filter(j => LOAD_EASED_JOINTS.has(j)))
  if (flagged.size === 0) return 1
  if ((entry.indicated_joints ?? []).some(j => flagged.has(j))) return 1
  return (entry.loads_joints ?? []).some(j => flagged.has(j)) ? FLAGGED_JOINT_LOAD_FACTOR : 1
}

/**
 * A STARTING WEIGHT FOR LOADED TRUNK WORK (beta prep #4, 3 Dec 2026; CSCS, mine). Trunk rotation and flexion strength
 * is not predicted by any barbell lift, which is why categorize gives core no anchor (12 Sep 2026: a 27.5 kg Russian
 * twist off a squat fraction). But "Choose by feel" left 92 of 2,340 week-1 loaded trunk moves with no number, and a
 * beginner met "type the weight" with nothing to go on (the beta walk, #4). So these get a deliberately LIGHT start from
 * the person, not from a lift: a hand-held implement (medicine ball, dumbbell) at about 5-11% of body weight by
 * experience, which for an 85 kg intermediate man is an 8 kg ball or bell and for a 63 kg intermediate woman 4 kg; a
 * cable or machine stack three times that (the stack's pulley and cam make the pin number read high, and a cable crunch
 * at 20-25 kg is an ordinary start for that man); a landmine rotation that load on the bar's end over the bar itself.
 * Rounded DOWN to a real step, never past a stated kit limit. The progression lever stays reps and tempo first, the
 * basis says so, and his own log replaces the number from the next session. Medicine-ball slams and wrist drills are
 * warm-up moves, priced by warmup.ts, so only the core pattern is priced here.
 */
const TRUNK_BODYWEIGHT_FRACTION: Record<TrainingExperience, number> = { beginner: 0.05, novice: 0.07, intermediate: 0.09, advanced: 0.11 }
const TRUNK_STACK_MULTIPLIER = 3
export function trunkStartKg(entry: ExerciseEntry, profile: UserProfile, times = 1): number | null {
  if (entry.movement_pattern !== 'core' || !isExternallyLoaded(entry) || !(Number(profile.weight_kg) > 0)) return null
  const mode = loadingMode(entry)
  const female = profile.gender === 'female' ? 0.7 : 1
  const held = Number(profile.weight_kg) * TRUNK_BODYWEIGHT_FRACTION[profile.training_experience || 'novice'] * female * times
  const isBall = entry.equipment.includes('medicine ball')
  const raw = mode === 'barbell' ? LOADING_FLOOR_KG.barbell + held
    : mode === 'stack' && !isBall ? held * TRUNK_STACK_MULTIPLIER
    : held
  const step = isBall ? 1 : PLATE_STEP_KG[mode]
  const floor = isBall ? 2 : LOADING_FLOOR_KG[mode]
  // A one-sided version (one arm on the cable) takes half, as every one-sided lift does (isPerSideLoad).
  const sided = isPerSideLoad(entry) && mode !== 'barbell' ? raw / 2 : raw
  let kg = Math.max(floor, Math.floor(sided / step + 1e-9) * step)
  const stated = statedCeilingKg(entry, profile)
  if (stated != null && kg > stated) kg = stated
  return Number(kg.toFixed(2))
}

/** His 30 Aug 2026 ruling's sentence, said wherever a never-logged lift is held at its estimate (and his 3 Dec "Never past it, ask for a set"). */
// THE TWO SENTENCES FOR A LIFT CLIMBING PAST THE ESTIMATE (18 Dec 2026; FOR ASHLEY'S SIGN-OFF, his band): the old one
// said "capped by the standards estimate" of a weight that no longer is.
const CLIMBING_BASIS = 'Still no logged number for this lift, so this week goes up one step from last week, the way a coach plans a block. Log it and your sets set the weight from then on.'
const BACKSTOP_BASIS = 'This is as far ahead as the plan goes without a logged set: it holds here until you log this lift. Log a set and the number can start moving again.'
export const ESTIMATE_CEILING_BASIS = 'This is as far as the estimate goes — it has caught up with what the standards predict for you, so it holds here until there is something real to work from. Log a set and the number can start moving again.'

/**
 * THE LEVEL EVERY TABLE IN HERE INDEXES BY, READ SAFELY (the lead's re-review of f88f3f0, item 5): a mis-cased level
 * ("Intermediate") is the level it names; a string that is no level at all ("expert") indexed nothing and priced a NaN
 * weight, so it reads as a beginner, the lightest row of every table (the safe side). Empty or absent keeps each table's
 * own default, as before (the testing week's factor reads that as not known itself: testingWeekFactor).
 */
function withReadableLevel(profile: UserProfile): UserProfile {
  const raw = profile.training_experience
  if (!raw) return profile
  const level = knownTrainingLevel(raw)
  if (level === raw) return profile
  return { ...profile, training_experience: (level ?? 'beginner') as TrainingExperience }
}

/**
 * THE LINE BEHIND A LIFT'S WEIGHT: the level's general words, then the number's own basis. A HOLD WITH NO WEIGHT has no weight to pick,
 * no reps to count and no tempo to slow (the review of wave 1, 25 Dec 2026: a still cushion squeeze told a beginner "the weight is
 * too heavy"), so it gets its own words.
 */
export function loadGuidance(general: string, entry: ExerciseEntry | undefined, basis: string): string {
  if (entry?.prescription_type === 'time' && !isExternallyLoaded(entry)) return 'Hold still and keep breathing normally. Stop when your position slips; when the top of the range feels steady, add a few seconds.'
  return `${general} ${basis}`
}

export function prescribeLoad(entry: ExerciseEntry, profile: UserProfile, options: LoadPrescriptionOptions = {}): LoadPrescription {
  return onRackOf(profile, () => priceOnTheRack(entry, profile, options))
}
function priceOnTheRack(
  entry: ExerciseEntry,
  profile: UserProfile,
  options: LoadPrescriptionOptions,
): LoadPrescription {
  profile = withReadableLevel(profile)
  // Bodyweight movements: the load is the person. Prescribing kilos here would
  // be nonsense, so the progression lever is reps and leverage instead.
  if (!isExternallyLoaded(entry)) {
    return {
      starting_weight_kg: null,
      display: 'Bodyweight',
      basis: 'Progress by adding reps or slowing the tempo before adding load.',
      load_source: 'estimate',
      per_set: null,
    hold: null,
    }
  }

  const category = categorize(entry)
  // LOADED TRUNK WORK GETS A LIGHT STARTING WEIGHT (beta prep #4, 3 Dec 2026; CSCS, mine): see trunkStartKg.
  // A weight the caller has already worked out (the plan's own step, a logged weight) is kept, rounded, as for any lift.
  const trunkStart = !category ? trunkStartKg(entry, profile, sheetPriceFactor(entry, profile) * (options.share ?? testingWeekFactor(profile)) / testingWeekFactor(profile)) : null
  const trunk = trunkStart != null && options.forceStartingWeightKg != null
    ? roundToPlate(options.forceStartingWeightKg, loadingMode(entry))
    : trunkStart
  if (trunk != null) {
    // EVERY CEILING HOLDS ON A FORCED TRUNK WEIGHT TOO (the lead's review of b1575ff, MUST 1): the table, his stated
    // kit limit and the improvised-implement cap, as on every other lift.
    const cap = Math.min(effectiveLoadingCeilingKg(entry, null, profile), isImprovisedLoadImplement(entry) ? improvisedStrapLimitKg(profile) : Infinity)
    const kg = Math.min(trunk, cap)
    const stated = statedCeilingKg(entry, profile)
    // A forced trunk week a cap bound (forcedCapHeld) is a hold, as on every other lift.
    const capHeld = options.forceStartingWeightKg != null && !!options.forcedCapHeld
    return {
      starting_weight_kg: kg,
      display: `~${kg}kg`,
      basis: capHeld && kg >= trunk ? (options.forcedCapHeld === 'backstop' ? BACKSTOP_BASIS : ESTIMATE_CEILING_BASIS) : 'A light start from your body weight and level: add reps before weight.',
      load_source: 'estimate',
      per_set: null,
      hold: kg < trunk ? (stated != null && kg >= stated ? 'stated_limit' : 'implement') : capHeld ? 'ceiling' : null,
    }
  }
  if (!category) {
    return {
      starting_weight_kg: null,
      display: 'Choose by feel',
      basis: 'Pick a load that matches the target effort and note what you used.',
      load_source: 'estimate',
      per_set: null,
    hold: null,
    }
  }

  const mode = loadingMode(entry)
  const isDumbbell = mode === 'dumbbell'
  // "Is this number for one side or both?" — see isPerSideLoad, which owns
  // all three cases. It used to be spelled out here, and the spelling missed
  // one arm on a cable stack for as long as the file has existed.
  const perSideLoad = isPerSideLoad(entry)
  const labelMode = labelModeForEntry(entry)

  let rounded: number
  // Hoisted above the forceStartingWeightKg branch — that path short-circuits
  // to a caller-supplied number (a within-block baseline+increment carry-
  // forward) without re-deriving anything, but the underlying baseline can
  // still trace back to a known working weight from week 1. load_source
  // needs to reflect that regardless of which branch actually computed the
  // number, so this can't live inside the estimate-only else branch below.
  const knownFamily = KNOWN_WEIGHT_FAMILY[category]
  const knownAnchor = knownFamily ? options.knownWorkingWeights?.[knownFamily] : undefined
  const fromKnownWeight = knownAnchor != null && knownAnchor > 0

  // Set inside the unverified-ramp branch below, read by `basis` after it.
  // Hoisted because those two are in different scopes and this is the only
  // honest way to carry the fact between them.
  let rampArrived = false
  // A climbing lift held at its backstop (printedBackstopShare): the same "log a set and it moves" as an arrived ramp.
  let backstopHeld = false
  let backstopBinds = false
  let climbedIntoTableCeiling = false
  let floorHeld = false
  let implementHeld = false

  // Hoisted for the same reason fromKnownWeight is: the forceStartingWeightKg
  // branch below short-circuits without re-deriving anything, but the number
  // it carries forward still traces back to a baseline built on an assumed
  // body, so the provenance has to be decided outside that branch. A
  // known-weight anchor is exempt — no body metric enters that path at all,
  // so a trainee who reported their squat but declined their weight gets an
  // honest 'known_weight' on squats and 'assumed_body' on everything else.
  const bodyAssumed = !fromKnownWeight && resolveBodyBasis(profile).assumed

  if (options.forceStartingWeightKg != null) {
    // Within-block double-progression ramp (or a live logged-history
    // override) — the caller has already worked out the exact top-set
    // number (baseline + N increments, or last session's weight ± an
    // increment). Nothing here should re-derive or re-scale it; only round
    // it to something loadable.
    // (A week a cap bound arrives already rounded DOWN to the plate: capToPlateKg, the one place that rounds a cap.)
    rounded = roundToPlate(options.forceStartingWeightKg, mode)
  } else {
    // Carries are dosed by distance ("40m"), not reps — parsing that label
    // as a rep count would read "40m" as 40 reps and wildly overshoot the
    // %1RM curve. A fixed moderate reference (8) keeps the RPE label doing
    // real work without the (mis-parsed) distance leaking into the formula.
    const repsMidpoint = (category === 'carry' || category === 'overhead_carry')
      ? 8
      : parseRepsMidpoint(options.repRangeLabel) ?? 10
    // (High blood pressure, a heart condition, diabetes: a loaded compound is priced with four reps left, whatever the label says.)
    const rpeMidpoint = Math.min(parseRpeMidpoint(options.targetRpeLabel), isLoadedCompoundEntry(entry) && strainHeld(profile) ? HELD_BACK_PRICE_RPE : Infinity)

    let estimate: number, tablesMax: number | null = null
    if (fromKnownWeight) {
      // Treat the reported number as an approximate 10-rep/RPE-8 working
      // weight, then scale it to whatever THIS set's actual reps/RPE are —
      // the same relationship used for the population estimate below, just
      // anchored to a real number instead of a standards table.
      const baselinePercent = percentOf1RM(KNOWN_WEIGHT_REFERENCE_REPS, KNOWN_WEIGHT_REFERENCE_RPE)
      const targetPercent = percentOf1RM(repsMidpoint, rpeMidpoint)
      estimate = knownAnchor! * (targetPercent / baselinePercent) * knownWeightScale(category, knownFamily!)
    } else {
      // The testing week reads an unproven Advanced as Intermediate (pricedLevel, D1).
      const tableProfile = options.isCalibrationWeek || (options.share != null && !options.ownLevel) ? { ...profile, training_experience: pricedLevel(profile.training_experience) } : profile
      const tableMax = resolveCompoundOneRepMaxKg(category, tableProfile)
      tablesMax = tableMax
      // A LEG MACHINE NEVER OPENS OVER WHAT THE SQUAT HE TOLD US STANDS FOR (26 Dec 2026): the table prices it, and a stated squat
      // below the table's lowers it. Only ever lowers: a strong squat is not proof of a machine he has never touched.
      const statedSquat = category === 'leg_press' ? options.knownWorkingWeights?.squat : undefined
      const statedMax = statedSquat != null && statedSquat > 0
        ? statedSquat / (percentOf1RM(KNOWN_WEIGHT_REFERENCE_REPS, KNOWN_WEIGHT_REFERENCE_RPE) / 100) * DERIVED_COMPOUND_SCALE.leg_press.scale : null
      const oneRepMax = tableMax != null && statedMax != null ? Math.min(tableMax, statedMax) : tableMax
      if (oneRepMax != null) {
        estimate = (oneRepMax * percentOf1RM(repsMidpoint, rpeMidpoint)) / 100
      } else {
        const referenceKg = resolveIsolationReferenceKg(category, tableProfile)
        const referencePercent = percentOf1RM(KNOWN_WEIGHT_REFERENCE_REPS, KNOWN_WEIGHT_REFERENCE_RPE)
        const targetPercent = percentOf1RM(repsMidpoint, rpeMidpoint)
        estimate = referenceKg != null
          ? referenceKg * isolationImplementFactor(entry, category) * (targetPercent / referencePercent)
          : 0
      }
    }
    // A lighter variant takes its share of the price, here and nowhere else (see variantPriceFraction).
    estimate *= variantPriceFraction(entry)
    if (!fromKnownWeight) {
      const pull = stackPullFactor(entry, profile, tablesMax), price = sheetPriceFactor(entry, profile) * (BLUEPRINTS_IN_BUILD && options.ownLevel ? PRICES[entry.name]?.advanced ?? 1 : 1)
      // (A pulldown already read up to two fifths of body weight is not raised twice.)
      estimate *= heldSquatFactor(entry, profile) * heldHingeFactor(entry, profile) * (pull > 1 ? Math.max(pull, price) : price)
    }
    // A lift that works a joint on the injuries list starts lighter (15 Nov 2026, his ruling for a knee).
    estimate *= flaggedJointLoadFactor(entry, profile)

    estimate *= options.share ?? 1
    let undiscounted: number | null = null
    if (options.isCalibrationWeek && !fromKnownWeight) {
      undiscounted = estimate
      // Week 1 with no known numbers: start meaningfully under the estimate
      // while it gets verified. A multiplier on the real number, not a
      // ceiling that overrides the RPE/reps math (see
      // CALIBRATION_WEEK_CONSERVATISM_BY_EXPERIENCE's doc comment for why
      // this is tiered rather than flat).
      //
      // No SECOND multiplier for an assumed body. That was tried and measured:
      // because a real profile's week 1 is also a calibration week, damping
      // both sides left the declined/stated ratio at 2.01x, exactly where it
      // started — the discount cancelled out and only made everyone's numbers
      // smaller. The fix for an unknown body has to be the body (see
      // ASSUMED_BODY), which moves the estimate AND the ceiling the
      // unverified ramp climbs toward. Stacking a discount on top of a
      // conservative body compounds to absurdity (a 100kg man on 2kg
      // dumbbells) without adding safety.
      // FROM 60, AT MOST 0.70 (the lead's review of b1575ff, MUST 4; CSCS, mine): tendon and joint tolerance falls faster
      // with age than the strength tables do, and an overclaimed level costs more to an older trainee, so an
      // intermediate or advanced lifter from 60 tests at the novice's margin. A beginner keeps 0.55.
      estimate = Math.max(estimate * testingWeekFactor(profile), Math.min(estimate, testingWeekLeastKg(entry, profile)))
    }

    if (BLUEPRINTS_IN_BUILD && profile.sheet_prices && !fromKnownWeight) estimate = Math.min(estimate, PRICES[entry.name]?.most ?? Infinity)

    // A per-side prescription is half the standard's total — two-implement
    // dumbbell lifts (plural 'dumbbells') AND single-implement unilateral
    // carries (one kettlebell, one side working). A single dumbbell or
    // kettlebell used BILATERALLY (goblet squats, two-handed swings) is not
    // halved and is not labeled "per hand" — see loadingMode() and
    // isUnilateralSingleImplement above.
    //
    // EXCEPT a bodyweight-anchored per-side category, whose reference is
    // already the number in the hand (BODYWEIGHT_ANCHORED_PER_SIDE). Halving
    // it again would hand a single-leg calf raise half the weight its table
    // was ruled on. The label is unaffected: labelModeForEntry still says
    // "(single side)", which is true.
    /** A total as the number in the hand. */
    const inHand = (total: number): number => {
      let kg = perSideLoad && !BODYWEIGHT_ANCHORED_PER_SIDE.has(category) ? total / 2 : total
    // A PAIR IS NOT A BAR (4 Dec 2026, his shrugs: "~38 kg per hand, 2 x 15-18" in week 3 was too heavy). Halving a
    // bar's total gives each hand half of it, so a pair carried 100% of what the barbell version would. Where the
    // category's reference IS a bar or a stack (ISOLATION_PAIR_FROM_BAR), the pair takes the app's own pair rule.
      if (mode === 'dumbbell' && ISOLATION_PAIR_FROM_BAR.has(category)) kg = kg * DUMBBELL_PAIR_OF_BAR
      if ((mode === 'dumbbell' || (mode === 'single_implement' && perSideLoad)) && PRESS_PAIR_FROM_BAR.has(category)) kg = kg * DUMBBELL_PAIR_PRESS_OF_BAR
      return kg
    }
    estimate = inHand(estimate)
    // (In the hand or on the pin, so the same halving and pair share as the estimate; then the real step under it.)
    const small = undiscounted != null && undiscounted > 0 ? smallFirstWeightKg(entry, profile) : 0
    if (small > 0) {
      const sided = perSideLoad ? small / 2 : small
      // (And light enough for the four more reps the block's third week asks at the same weight, three left: a small weight climbs by reps.)
      const later = Math.min(1, percentOf1RM(repsMidpoint + 4, 7) / percentOf1RM(repsMidpoint, rpeMidpoint))
      const first = roundDownToPlate(Math.min(inHand(undiscounted!) * later, sided), mode)
      if (first > roundToPlate(estimate, mode) && first <= inHand(undiscounted!)) estimate = first
    }

    if (options.unverifiedPreviousLoadingWeekKg != null && fromKnownWeight) {
      // A STATED LIFT STEPPING FROM ITS OWN LAST WEEK on an edit road (a swap or a ban, the lead's third review): the
      // stated number is the estimate, and the climb is generation's own (statedClimbKg), never the flat estimate.
      const climbHolds = options.estimateCeiling !== false
      const climbed = statedClimbKg(entry, category, options.unverifiedPreviousLoadingWeekKg, 1, estimate, climbHolds, profile, options.unverifiedPreviousLoadingWeekKg)
      rampArrived = climbed.bound && climbHolds
      backstopHeld = climbed.bound && !climbHolds
      estimate = climbed.kg
    } else if (options.unverifiedPreviousLoadingWeekKg != null && !fromKnownWeight) {
      // Every loading week after calibration, still no verified number for
      // this exercise — see UNVERIFIED_RAMP_STEP_KG's doc comment. Applied
      // post per-side-halving so the previous value and the step are in the
      // same units (per-hand for dumbbells, total otherwise) as what's
      // actually stored and displayed.
      const ceilingHolds = options.estimateCeiling !== false
      // Past the estimate, one real step a week: the main lift's percentage step (2.5 kg on a 90 kg bench, 5 on a squat),
      // an accessory's smallest real step (its 7.5% would be a second plate every week).
      const stepped = options.unverifiedPreviousLoadingWeekKg + (ceilingHolds && !options.ownHistory
        ? unverifiedRampStepKg(entry, options.unverifiedPreviousLoadingWeekKg)
        : printedWeeklyStepKg(entry, category, options.unverifiedPreviousLoadingWeekKg))
      // WHEN THE STEP OVERSHOOTS, THE RAMP HAS ARRIVED and this weight stops
      // moving for good — there is nothing left to move it toward. Recorded
      // rather than inferred later, because only here is both side of the
      // comparison in scope. See rampArrived's use in `basis` below: the
      // number is right either way, but the SENTENCE that ships with it was
      // claiming a step that no longer happens.
      rampArrived = ceilingHolds && stepped >= estimate
      // PAST THE ESTIMATE, NEVER PAST THE BACKSTOP (printedBackstopShare): no unlogged runaway.
      // The estimate itself, before the step, inside the implement's table: only then is a climb that reaches the table's
      // top the climb's doing (held and said); an estimate already over it is a real upstream fault and is still warned.
      climbedIntoTableCeiling = !ceilingHolds && roundToPlate(estimate, mode) <= getLoadingCeilingKg(entry, category)
      const backstop = estimate * (1 + printedBackstopShare(profile))
      // The backstop STOPS a climb; it never pulls a week below the one before (a block's first week carried to just over
      // it by the implement's rounding holds there, never drops back a plate).
      const climbTop = Math.max(backstop, options.unverifiedPreviousLoadingWeekKg)
      backstopHeld = !ceilingHolds && stepped > climbTop
      // The backstop itself binds (not the week before it holds at): round it DOWN to the plate below.
      backstopBinds = backstopHeld && backstop > options.unverifiedPreviousLoadingWeekKg
      estimate = ceilingHolds ? Math.min(stepped, estimate) : Math.min(stepped, climbTop)
    }

    // Recorded, not inferred later: only here is the pre-rounding estimate in
    // scope. A number rounded UP to the bar or the lightest pair is held by
    // the equipment, not by anything about the trainee.
    floorHeld = estimate < LOADING_FLOOR_KG[mode]
    // HELD AT THE BACKSTOP, ROUNDED DOWN (the lead's third review): the nearest plate could stand past the backstop.
    // ...AND HELD AT THE ESTIMATE, ROUNDED DOWN too (the lead's review of W3, item 10): where the estimate is the cap and the
    // step reached it (rampArrived), the nearest plate could stand past it.
    // Never BELOW the week before for the rounding alone: where the nearest plate to the estimate is the week before's,
    // that week holds (a real drop of the estimate, a plate or more, still comes down).
    const prevPlate = options.unverifiedPreviousLoadingWeekKg != null ? roundToPlate(options.unverifiedPreviousLoadingWeekKg, mode) : null
    const arrivedDown = roundDownToPlate(estimate, mode)
    rounded = backstopBinds ? roundDownToPlate(estimate, mode)
      : rampArrived ? (prevPlate != null && arrivedDown < prevPlate && roundToPlate(estimate, mode) >= prevPlate ? prevPlate : arrivedDown)
      : roundToPlate(estimate, mode)
    // A HELD WEEK EQUALS THE WEEK BEFORE (pinHeldWeek, the lead's review of W3, item 6): a cap that still lets the weight
    // rise is a climb, never a hold; a cap at or under the week before holds there, at its number.
    if (options.unverifiedPreviousLoadingWeekKg != null) {
      const capHeld = rampArrived || backstopHeld
      // (Only the mark moves here: the weight is already the cap's, never above the week before's own plate.)
      const pinned = pinHeldWeek(rounded, capHeld, roundToPlate(options.unverifiedPreviousLoadingWeekKg, mode))
      if (!pinned.bound) { rampArrived = false; backstopHeld = false }
    }
  }

  // SAFETY ceiling — general per-implement cap, checked before the
  // improvised-implement override below so a genuine implement-ceiling hit
  // is never silently absorbed by that separate, much tighter clamp. Logs
  // rather than clamping quietly — see LOADING_CEILING_KG_PER_HAND_OR_TOTAL's
  // doc comment for why a clip that looks plausible afterward is worse than
  // no clip at all.
  //
  // The trainee's OWN stated ceiling participates here, and only downward.
  // Before this, a home trainee's dumbbells were priced against a commercial
  // gym rack (50kg per hand) — a fact the table's own comment admits and had
  // deferred. A stated 15kg replaces that; a stated 200kg changes nothing.
  //
  // The warning fires only for the TABLE ceiling. Hitting your own stated
  // limit is not a formula regression, it is the app finally knowing
  // something — shouting about it in the console would train us to ignore a
  // message that exists to catch real arithmetic faults.
  const tableCeiling = getLoadingCeilingKg(entry, category)
  const loadingCeiling = effectiveLoadingCeilingKg(entry, category, profile)
  // A PRINTED WEEK CLIMBING PAST THE ESTIMATE (estimateCeiling false, 17 Dec 2026) reaches the implement's top by design:
  // that is the weight arriving at the heaviest the kit goes, not an upstream fault, so it is held and said, not warned.
  const climbingPastEstimate = options.forceStartingWeightKg == null && climbedIntoTableCeiling
  if (rounded > tableCeiling && !climbingPastEstimate && !options.quietTableCeiling) {
    console.warn(
      `[Load Prescription] "${entry.name}" ${rounded}kg is over its ${tableCeiling}kg ceiling, clamping`
    )
  }
  // A TABLE-CEILING CLAMP ON THE FORCED PATH SAYS WHY (the lead's re-review of f88f3f0, item 4): a later block priced from
  // the calibration ramp's max (calibration-anchor.ts priceLaterBlocksFromMax), a block patch or a re-anchor can ask for
  // more than the implement's realistic ceiling, and the frozen week then said nothing. Recorded as 'implement' ("as heavy
  // as this gets"), never 'ceiling', whose words promise "log a set and it can move again", untrue at the implement's top.
  // His own stated limit keeps its own reason (statedHeld, below). The estimate path is unchanged.
  const tableCeilingHeld = (options.forceStartingWeightKg != null || climbingPastEstimate) && rounded > tableCeiling && tableCeiling <= loadingCeiling
  rounded = Math.min(rounded, loadingCeiling)

  // SAFETY ceiling — applied last, after both the estimate path and the
  // forced-ramp/deload path above, so nothing (a within-block double-
  // progression increment, a known-weight anchor, a deload back-off) can
  // push an improvised-implement prescription past it. See
  // IMPROVISED_IMPLEMENT_CEILING_KG's doc comment.
  if (isImprovisedLoadImplement(entry)) {
    // What the bag actually holds lowers this; it can never raise it. The
    // strap/posture limit is a safety judgement about the implement, not a
    // statement about the trainee, so someone insisting their rucksack takes
    // 40kg still gets the experience-scaled figure.
    const strapLimit = improvisedStrapLimitKg(profile)
    const statedBag = statedCeilingKg(entry, profile)
    const beforeImplementCap = rounded
    rounded = Math.min(rounded, statedBag == null ? strapLimit : Math.min(strapLimit, statedBag))
    implementHeld = rounded < beforeImplementCap
  }

  // HELD AT THEIR OWN LIMIT? Asked after every clamp, of the number that is
  // actually going on the plan. A bag held by the strap/posture cap keeps its
  // own reason ('implement') and the label Ashley ruled on (19 Sep 2026) —
  // that cap is a judgement about the implement. A bag held by what the
  // person SAID it holds is this case, and used to carry no reason at all
  // under a sentence reading "I have no way to know what your bag holds".
  const statedLimit = statedLimitFor(entry, profile)
  // (No "and not strap-held" term is needed: where the strap cap is what
  // bound, the number is BELOW anything the person stated, so this is false.)
  const statedHeld = statedLimit != null && rounded >= statedLimit.kg

  // Only compounds in a strength/power phase ramp; hypertrophy-phase work and
  // any accessory/isolation exercise (any phase) is a straight, flat weight
  // across all sets.
  const isCompoundTier = entry.mechanics_tier === 'tier1_compound' || entry.mechanics_tier === 'tier2_compound'
  const ramping = isCompoundTier && (options.phase === 'strength' || options.phase === 'power' || options.phase === 'consolidation')
  const per_set = buildPerSetLoads(rounded, options.sets ?? 1, mode, labelMode, ramping)

  const basis = statedHeld
    // AHEAD OF EVERYTHING ELSE, the forced path included. Every sentence
    // below either tells the trainee to add weight ("Add 2kg next time", "add
    // load next set") or promises the number will move once a set is logged —
    // and at the heaviest dumbbell somebody owns neither is true. This says
    // what is holding it and what moves instead: generation buys reps on a
    // weight that has stopped (the frozen-load rep bump), so "the reps go up"
    // describes what the plan actually does.
    ? (statedLimit!.noun === 'bag'
        ? `Held at ${statedLimit!.kg}kg — as much as you've told me your bag holds. The reps go up instead.`
        : `Held at your ${statedLimit!.kg}kg ${statedLimit!.noun} — the heaviest you've told me you have. The reps go up instead.`)
    : options.forceStartingWeightKg != null && options.forcedCapHeld
    ? (options.forcedCapHeld === 'backstop' ? BACKSTOP_BASIS : ESTIMATE_CEILING_BASIS)
    : options.forceStartingWeightKg != null
    ? (options.loadIsProgressing === false
        ? buildRepsProgressionBasis(options.repRangeLabel)
        : buildProgressionBasis(options.repRangeLabel, getLoadIncrementKg(entry, category, rounded), labelMode))
    // Ordered ABOVE the calibration and ramp branches: both of those say
    // "the standards estimate" as though it described this person, and for
    // an assumed body that is the specific sentence that isn't true. The
    // old final branch was worse still — "from strength standards for your
    // bodyweight, sex and experience" printed verbatim to someone who gave
    // us none of the three.
    : bodyAssumed
      ? buildAssumedBodyBasis(profile, options.isCalibrationWeek === true)
      : options.calibrationRamp && !fromKnownWeight
        ? RAMP_PRICE_BASIS
      : options.isCalibrationWeek && !fromKnownWeight
        ? 'Loads start deliberately light — find the weight where the last rep feels like RPE 7 (3 reps left), log it, and next week builds from YOUR numbers.'
        : options.unverifiedPreviousLoadingWeekKg != null && (!fromKnownWeight || rampArrived || backstopHeld)
          ? (rampArrived
              // THE RAMP HAS ARRIVED AND THE WEIGHT WILL NOT MOVE AGAIN on
              // its own. The sentence beneath this one — "this week goes up
              // by one small step" — was still being printed here, week
              // after week, while the number sat still: the app describing a
              // progression it had stopped making. That is the actual defect
              // behind audit §6.5's repeated weeks, and it is a copy defect,
              // not an arithmetic one. The weight is right; going higher
              // would mean inventing strength nobody has evidence for.
              //
              // Ashley's ruling, 30 Aug 2026, choosing this over climbing
              // reps instead and over saying nothing: ASK FOR ONE REAL SET.
              // So this says what is happening, why, and the one thing that
              // changes it.
              ? ESTIMATE_CEILING_BASIS
              : backstopHeld
                ? BACKSTOP_BASIS
                : options.estimateCeiling === false
                  ? CLIMBING_BASIS
                  : 'Still no logged number for this lift, so this week goes up by one small step from last time, capped by the standards estimate. Log it and let the effort target correct it.')
          : fromKnownWeight
            ? 'Seeded from the working weight you reported for this lift. Let the effort target correct it if it has changed.'
            : isImprovisedLoadImplement(entry)
              // AN IMPROVISED IMPLEMENT NEEDS ITS OWN SENTENCE, because the
              // standard one is untrue for it in two specific ways.
              //
              // "from strength standards for your bodyweight" describes how
              // the number STARTED, but an improvised load is then clamped to
              // IMPROVISED_IMPLEMENT_CEILING_KG — a fixed 8/12/20/25kg by
              // experience that has nothing to do with this trainee. For most
              // bodies the clamp IS the number, so the sentence credits the
              // estimate for a figure the ceiling decided.
              //
              // "too easy, add load next set" is worse: it assumes weight
              // exists to add. The app has never asked what is in the bag and
              // has no way to know. Someone whose rucksack holds 8kg of books
              // was being told 20kg as a fact, with an instruction they
              // cannot follow.
              //
              // The honest version says it is a guess about the BAG rather
              // than about them, and points at the mechanism that actually
              // fixes it — getDoubleProgressionRecommendation reads the last
              // logged sets and works from that number, so one logged session
              // replaces this guess entirely.
              ? 'A starting guess — I have no way to know what your bag actually holds. ' +
                'Load what you have, log it, and I will work from your number from next session.'
              // Same untruth, wider audience. "Add load next set" is only
              // true where there is a rack to take it from.
              // LOADING_CEILING_KG_PER_HAND_OR_TOTAL already records that its
              // values "are full-gym ceilings and do not scale down by
              // equipment tier — a home_gym/minimalist trainee's actual
              // adjustable dumbbells realistically top out well below 50kg",
              // so the app knowingly prices home kit against a commercial
              // rack. It should at least not INSTRUCT them to add weight it
              // has no reason to think they own.
              //
              // full_gym is deliberately untouched: there the original
              // sentence is simply true.
              : equipmentTierFor(profile) === 'home_gym' || equipmentTierFor(profile) === 'minimalist'
                ? 'A starting guess — I do not know which weights you actually have. ' +
                  'Use the closest thing you own, log it, and I will work from your number from next session.'
                : 'Starting estimate from strength standards for your bodyweight, sex and experience — not a tested max. ' +
                  'Let the effort target correct it: too easy, add load next set; too hard, drop it.'

  return {
    starting_weight_kg: rounded,
    display: formatLoad(rounded, labelMode),
    basis,
    load_source: fromKnownWeight ? 'known_weight' : bodyAssumed ? 'assumed_body' : 'estimate',
    per_set,
    hold: implementHeld ? 'implement' : statedHeld ? 'stated_limit' : tableCeilingHeld ? 'implement' : floorHeld ? 'floor' : (rampArrived || backstopHeld || (options.forceStartingWeightKg != null && options.forcedCapHeld)) ? 'ceiling' : null,
  }
}

// ---------------------------------------------------------------------------
// Relative-load rotation guard (Final Generator round, Fix 3)
// ---------------------------------------------------------------------------
// The loading-class guard (Calibration round) stops a loaded exercise from
// rotating to a bodyweight one, but a review caught the adjacent failure
// mode it can't see: "Dumbbell Rows @28kg/hand becomes Backpack Row
// @27.5kg total" is loaded -> loaded, so it passes the class check cleanly,
// but 56kg total (28 x2) collapsing to 27.5kg is still a stealth ~50%
// regression. This estimates each side's TOTAL effective load at a fixed,
// consistent reference point (10 reps @ RPE 7 — not any specific week's
// real prescription, just an apples-to-apples yardstick) so rotation
// candidates can be filtered by "does this preserve roughly the same
// loading demand" independent of whichever week happens to be rotating.

const RELATIVE_LOAD_REFERENCE_REPS = 10
const RELATIVE_LOAD_REFERENCE_RPE = 7

/**
 * A consistent, week-independent estimate of the TOTAL (not per-hand) load
 * a profile would be prescribed on this exercise — used only to compare two
 * exercises' relative demand for rotation purposes, never shown to a user.
 * Returns null for bodyweight/uncategorizable movements, which have no load
 * to compare.
 */
export function estimateEffectiveTotalKg(entry: ExerciseEntry, profile: UserProfile): number | null {
  const load = prescribeLoad(entry, profile, {
    targetRpeLabel: `RPE ${RELATIVE_LOAD_REFERENCE_RPE}`,
    repRangeLabel: String(RELATIVE_LOAD_REFERENCE_REPS),
    sets: 1,
    quietTableCeiling: true,
  })
  if (load.starting_weight_kg == null) return null
  // A per-side prescription is already one side's number — double it back to
  // total load moved, the quantity that actually matters for "did this
  // rotation preserve the demand."
  //
  // Tested 'dumbbell' only until the unilateral-stack case landed, which would
  // have traded one audit failure for another: the newly-halved cable lift
  // would read as half its real demand here and the rotation guard would
  // start firing on it. Unilateral single-implement carries were already
  // wrong for the same reason, just never surfaced.
  // ...AND THROUGH THE PAIR RULE (the lead's review of e6b989f, S9): a pair is priced at 0.8 or 0.85 of its bar figure,
  // so its demand is compared at that bar figure, as the carry and the coherence pass already compare it.
  return (isPerSideLoad(entry) ? load.starting_weight_kg * 2 : load.starting_weight_kg) / pairPriceFactor(entry)
}

/**
 * True when `candidate` preserves roughly the same loading demand as
 * `current` for this profile — within +-40% of current's effective total
 * load. Exercises with no comparable load (bodyweight either side) always
 * pass this check; the loading-class guard elsewhere is what governs
 * bodyweight <-> loaded transitions, this only judges loaded <-> loaded.
 */
export function preservesRelativeLoad(current: ExerciseEntry, candidate: ExerciseEntry, profile: UserProfile): boolean {
  const currentKg = estimateEffectiveTotalKg(current, profile)
  if (currentKg == null || currentKg <= 0) return true
  const candidateKg = estimateEffectiveTotalKg(candidate, profile)
  if (candidateKg == null) return true
  const ratio = candidateKg / currentKg
  return ratio >= 0.6 && ratio <= 1.4
}

// ---------------------------------------------------------------------------
// ASSISTANCE PRESCRIPTION — the inverse of load
// ---------------------------------------------------------------------------
// An assistance-loaded exercise (ExerciseEntry.assistance — today, only
// Pull-Ups (Assisted), machine counterweight) removes resistance rather than
// adding it, so "stronger" means the number goes DOWN, floored at 0kg (full
// bodyweight range — the trainee is doing the real movement on the assisted
// rig, no help left to give). This deliberately does NOT reuse prescribeLoad's
// machinery (starting-weight standards table, known-working-weight anchors,
// unverified-ramp carry-forward, calibration-week clamps): none of that has
// an assistance equivalent — there is no "known assisted-pull-up weight" a
// trainee reports at onboarding, no logged history to anchor to (see this
// function's own doc comment on why the live post-session double-progression
// engine is intentionally NOT wired to this — that's a set-logging schema
// question, not a load-prescription one). This is a plain, stateless,
// experience-scaled decrement table instead — always 'estimate' class,
// recomputed fresh from (experience, weekInBlock) every call, nothing to
// carry forward or contaminate on a rotation.

/** Starting assistance for someone who has never done an unassisted rep — deliberately generous (more help) for a beginner, less for someone who has plainly trained pulling strength before. */
const ASSISTANCE_START_KG: Record<TrainingExperience, number> = {
  beginner: 40,
  novice: 35,
  intermediate: 20,
  advanced: 10,
}

/** Assistance removed per loading week (weeks 2 and 3 of a block) — same "two real steps per block" cadence prescribeLoad's own forceStartingWeightKg logic uses for load. */
export const ASSISTANCE_STEP_KG = 5

export interface AssistancePrescription {
  assistance_kg: number
  display: string
  /** True once assistance_kg has hit 0 — full bodyweight range, the cue to try the real (unassisted) exercise next. */
  ready_to_graduate: boolean
}

/**
 * Returns null for any exercise without an `assistance` field — the normal
 * (non-assistance) case, so callers can unconditionally call this alongside
 * prescribeLoad and just check for null.
 *
 * weekInBlock is 1-3 (loading weeks only); pass 1 for any "first build /
 * swapped in" context that has no real week-in-block concept yet (mirrors
 * how those same call sites already pass isFirstBlock: true to prescribeLoad).
 * isDeload holds assistance flat at whatever week 3 resolved to — matching
 * this codebase's established deload philosophy elsewhere ("recovery comes
 * from doing less, not lifting lighter"): sets/reps carry the deload's
 * recovery reduction, not a change in either direction on the assistance/load
 * axis itself.
 */
export function prescribeAssistance(
  entry: ExerciseEntry,
  profile: UserProfile,
  weekInBlock: number,
  isDeload: boolean,
  /** Where the lift's last block ended: a new block starts THERE (22 Dec 2026). It went back to the level's first number
   *  every block, 40, 35, 30, 30, then 40 again, for sixteen weeks, and never reached a real pull-up. */
  blockStartKg?: number,
): AssistancePrescription | null {
  if (!entry.assistance) return null
  const experience = profile.training_experience || 'novice'
  const startKg = blockStartKg ?? ASSISTANCE_START_KG[experience] ?? ASSISTANCE_START_KG.novice
  const effectiveWeek = isDeload ? 3 : Math.min(Math.max(1, weekInBlock), 3)
  const assistanceKg = Math.max(0, startKg - (effectiveWeek - 1) * ASSISTANCE_STEP_KG)
  const readyToGraduate = assistanceKg === 0
  return {
    assistance_kg: assistanceKg,
    display: readyToGraduate ? 'Bodyweight (no assist)' : `${assistanceKg}kg assist`,
    ready_to_graduate: readyToGraduate,
  }
}

// ---------------------------------------------------------------------------
// ADDED LOAD — the other inverse, for a lift you can hang weight on
// ---------------------------------------------------------------------------
// Ashley, while scoping the tempo work: "Pull ups can add weight." Right, and
// the app had never given them any. MEASURED across 8,928 slots (four
// equipment tiers x four experience levels x four goals x three splits x four
// bodies): Pull-Ups 3,960, Chin-Ups 3,912, Tricep Dips 608, Chest Dips 448 —
// and ZERO carrying a weight.
//
// The defect that produces, traced on a full-gym advanced 80kg male:
//
//   Pull-Ups  w1:9-11 w2:10-12 w3:11-13 | w5:6-8 ... | w9:3-5 w10:4-6 w11:5-7
//
// Week 9 prescribes THREE reps to someone the plan believes can do eleven,
// with nothing added. That is not a strength block; it is less work. The
// phase note promises "Heavier and lower rep" and delivers only the second
// half.
//
// Mirrors prescribeAssistance rather than prescribeLoad, for that function's
// own stated reasons: there is no "known weighted-pull-up weight" reported at
// onboarding, no logged history that records added weight, and nothing to
// carry forward across a rotation. Stateless, experience-scaled, recomputed
// fresh every call.

/**
 * Fraction of BODYWEIGHT added for a weighted PULL-UP, held constant across a
 * heavy block. The per-movement baseline: a dip multiplies this by its own
 * added_load_scale, since a dip is genuinely the stronger movement.
 *
 * Bodyweight-relative on purpose, and it is the answer to "is this a set
 * number or does it depend on the person": a pull-up or a dip IS lifting your
 * bodyweight, so what you can add on top is proportional to what you are
 * already moving. A 62kg trainee and a 110kg one doing the same chest dip get
 * 15kg and 27.5kg. What it does NOT yet depend on is anything the app has
 * WATCHED them do — see this module's note on the missing logged-history
 * path.
 *
 * Set on the cautious side BECAUSE the weight holds all block: an 80kg
 * advanced male carries 15kg through a strength block whose reps climb
 * 3-5 -> 5-7 underneath it, which is demanding by the end. Too light costs a
 * boring set; too heavy costs a shoulder.
 *
 * Beginner and novice are 0 rather than absent. All three of Pull-Ups,
 * Chin-Ups and Chest Dips already carry capability_requirement
 * minExperience 'intermediate', so those tiers are unreachable today
 * (measured: 0 slots) — the zeros are here so that relaxing the capability
 * gate cannot silently start loading a novice's dips.
 */
const ADDED_LOAD_BODYWEIGHT_FRACTION: Record<TrainingExperience, number> = {
  beginner: 0,
  novice: 0,
  intermediate: 0.10,
  advanced: 0.18,
}

/**
 * Only the heavy blocks, and this is the load-bearing decision.
 *
 * The first cut of this keyed on the WEEK'S rep count instead, scaling the
 * weight down as reps rose. It produced exactly the defect this repo keeps
 * relearning — two levers fighting:
 *
 *   Pull-Ups  w9:3-5@+12.5  w10:4-6@+15  w11:5-7@+10  ...  w7:8-10 (none)
 *
 * The weight went UP then DOWN inside one block and vanished at the top of
 * another, because reps climb within a block (that is the within-block lever)
 * and the rep scale cut the weight as they climbed. More reps at less weight
 * is a deload wearing progress's clothes.
 *
 * Keying on the PHASE fixes it by construction: a phase cannot change inside
 * a block, so the weight is constant for the whole block and reps stay the
 * within-block lever. One lever at a time, the same rule loadStepUnaffordable
 * follows, and the same rule the tempo prescription follows one file over.
 */
// 'consolidation' is a beginner's third block — strength's config under a
// true name (periodization.ts). It keys here exactly as strength does so the
// rename changes nothing about how the bar is loaded.
const ADDED_LOAD_PHASES: ReadonlySet<string> = new Set(['strength', 'power', 'consolidation', 'hypertrophy'])

/**
 * A MUSCLE-BUILDING BLOCK LOADS THEM TOO, LIGHTER (his "yes fix all five", 21 Nov 2026; CSCS, mine). Measured: an
 * advanced 85kg man was handed 5x6-8 bodyweight pull-ups in both hypertrophy blocks, a set he could do twice over, and
 * +15kg only in the strength block. At 6-10 reps a coach belts pull-ups and dips for anyone past novice; at about 60%
 * of the strength block's figure, so the strength block still steps up. The rep guard (ADDED_LOAD_MAX_REPS) still
 * holds: a 12-rep week gets no belt.
 */
const ADDED_LOAD_PHASE_SCALE: Readonly<Record<string, number>> = { hypertrophy: 0.6 }

/**
 * A guard, not a scale. A heavy block should not be prescribing twelve reps,
 * but a goal whose phase sequence does something unexpected must not end up
 * with a belt on a set of fifteen. Never fires on today's phase configs.
 */
const ADDED_LOAD_MAX_REPS = 10

/**
 * DUMBBELLS ON A STEP-UP ARE NOT A BELT ON A PULL-UP (22 Nov 2026, the persona audit's C14; CSCS, mine). The 10-rep guard
 * was written for a belt on a hanging or dip movement; a step-up or step-down held with dumbbells at 12-15 reps is
 * ordinary muscle-building work. Measured: ten trained lifters with a bad knee on a conditioning plan, whose
 * muscle-building block runs 10-14 reps, did 48 sessions of unweighted step work over 16 weeks. Leg work takes weight
 * up to 15 reps; the belt lifts keep 10.
 */
const ADDED_LOAD_MAX_REPS_LEGS = 15
function addedLoadMaxReps(entry: ExerciseEntry): number {
  return entry.movement_pattern === 'single_leg' || entry.movement_pattern === 'knee_dominant' ? ADDED_LOAD_MAX_REPS_LEGS : ADDED_LOAD_MAX_REPS
}

/**
 * Absolute backstop, in the spirit of SAFETY_CEILING_KG: a fraction no
 * arithmetic error may exceed regardless of how the number was derived.
 *
 * It has to bind LAST, after the per-movement scale, and it is not decorative:
 * the rejected "true to the strength charts" option (chest dip at 2.0x the
 * pull-up) put a 50kg trainee's chest dip at exactly 17.5kg — the cap itself
 * — which is the formula asking for more than we are willing to give. The
 * shipped 1.4x leaves margin at every body measured.
 */
const ADDED_LOAD_MAX_BODYWEIGHT_FRACTION = 0.35

export interface AddedLoadPrescription {
  added_kg: number
  /** Always signed, always relative — "+15kg", never a bare weight. See the field's own comment on Exercise. */
  display: string
  basis: string
}

/**
 * Returns null for every exercise that cannot take a belt — i.e. all but
 * four — so callers can call this unconditionally alongside prescribeLoad and
 * just check for null, exactly as they already do for prescribeAssistance.
 */
/**
 * WHETHER ADDED WEIGHT BELONGS ON THIS LIFT THIS WEEK, AND THE MOST IT MAY BE: the gates generation prices a belt
 * through, in one place, so today's card (bodyweight-progression.ts) can never offer what the plan would not give
 * (the lead's review, 4 Dec 2026). Null when any gate says no: the lift takes no load, a deload, the testing week, a
 * phase that does not load it, beginner or novice, a rep target past the belt's limit (10, legs 15). The ceiling is
 * 0.35 of body weight, and a bodyweight-only kit's improvised ceiling.
 */
export function addedLoadAllowance(
  entry: ExerciseEntry,
  profile: UserProfile,
  options: { repRangeLabel?: string; phase: string; isDeload: boolean; isCalibrationWeek?: boolean },
): { maxKg: number } | null {
  if (!entry.accepts_added_load) return null
  // NO ADDED WEIGHT WHILE PREGNANT, in the plan and on the card alike (the lead's review of 4a53d10, SHOULD 1; CSCS,
  // the lead's): a belt or a weighted vest loads the trunk and the pelvic floor, and her rules already hold the effort
  // and the reps (pregnancy-rules.ts). One gate, here, read by generation (prescribeAddedLoad) and the card.
  // A health list not read is not known (pregnancy lives there): no added weight (fails safe, 18 Dec 2026).
  if (isPregnant(profile) || !healthConditionsKnown(profile)) return null

  // A deload exists to back off. Recovery comes from doing less, not from
  // carrying the same belt for fewer reps — the same reason tempo skips it.
  if (options.isDeload) return null

  // The app has never seen this person do a single rep. Week one finds the
  // baseline, the same discipline every other lift already gets.
  if (options.isCalibrationWeek) return null

  if (!ADDED_LOAD_PHASES.has(options.phase)) return null

  const experience = profile.training_experience || 'novice'
  if ((ADDED_LOAD_BODYWEIGHT_FRACTION[experience] ?? 0) <= 0) return null

  const midReps = parseRepsMidpoint(options.repRangeLabel)
  if (midReps == null || midReps > addedLoadMaxReps(entry)) return null

  let maxKg = resolveBodyBasis(profile).weightKg * ADDED_LOAD_MAX_BODYWEIGHT_FRACTION
  // SAFETY, and currently defensive rather than live: with no gym the added
  // weight IS a loaded backpack — straps, no rigid frame, the exact failure
  // mode IMPROVISED_IMPLEMENT_CEILING_KG exists for. Unreachable today
  // because BODYWEIGHT_ALLOWED_PHASES excludes strength and power, so a
  // bodyweight-tier plan never enters a phase this function loads. Kept so
  // that relaxing THAT restriction cannot hand someone a 25kg backpack.
  if (equipmentTierFor(profile) === 'bodyweight') {
    maxKg = Math.min(maxKg, IMPROVISED_IMPLEMENT_CEILING_KG[experience] ?? IMPROVISED_IMPLEMENT_CEILING_KG.novice)
  }
  return { maxKg }
}

/** The heaviest stated implement of one kind (the dumbbell, kettlebell or bag he says he owns), or null if unstated. */
export function statedImplementKg(profile: UserProfile, kind: 'dumbbell' | 'single_implement' | 'improvised'): number | null {
  return statedKgForKind(profile, kind)
}

const BELT_FROM_LOG_AGE = 70
const LEG_BELT: ReadonlySet<string> = new Set(['single_leg', 'knee_dominant', 'hip_hinge'])
/**
 * What a dip or a pull-up moves (the body and the belt) against the same person's bench or row, one rep each, at the generous end of the
 * published strength tables (CSCS): women carry a smaller press for the same dip.
 */
export const BODY_LIFT_OF_BAR = { male: 1.45, female: 1.6 }

export function prescribeAddedLoad(
  entry: ExerciseEntry,
  profile: UserProfile,
  options: {
    repRangeLabel?: string
    phase: string
    isDeload: boolean
    isCalibrationWeek?: boolean
    /** A blueprint plan's climb on the belt, over its first block's weight. */
    heavierKg?: number
  },
): AddedLoadPrescription | null {
  const allowance = addedLoadAllowance(entry, profile, options)
  if (!allowance) return null
  const experience = profile.training_experience || 'novice'
  const fraction = ADDED_LOAD_BODYWEIGHT_FRACTION[experience] ?? 0
  const body = resolveBodyBasis(profile)
  // Per-movement, because a dip is not a pull-up. See added_load_scale's own
  // comment in exercise-db.ts; absent means 1.0, so the three-line change
  // that added dips could not silently alter pull-ups.
  const movementScale = entry.added_load_scale ?? 1
  const phaseScale = ADDED_LOAD_PHASE_SCALE[options.phase] ?? 1
  // FROM 70 THE BELT COMES FROM HIS LOG, NEVER THE CALENDAR (26 Dec 2026, the coaches' re-mark; CSCS): a 71-year-old was given dips
  // with 17.5 kg on a belt beside a 50 kg bench. The card still offers it once he has done every set (addedLoadAllowance).
  if (body.ageYears >= BELT_FROM_LOG_AGE) return null
  // ...AND NEVER MORE THAN HIS OWN BENCH OR ROW SAYS HE CAN MOVE for eight, his body included: one person, one strength. Asked at eight
  // whatever the week's reps, so the belt holds all block while the reps climb under it.
  const lift = entry.movement_pattern === 'vertical_pull' ? 'row' as const : LEG_BELT.has(entry.movement_pattern) ? null : 'bench' as const
  const room = lift == null ? Infinity
    : body.weightKg * (estimatedMaxOfBodyweight(lift, profile) * BODY_LIFT_OF_BAR[body.gender] * percentOf1RM(8, 8) / 100 - 1)
  const kg = Math.min(body.weightKg * fraction * movementScale * phaseScale, allowance.maxKg, room)

  // Plate-rounded — a number nobody can actually load is worse than no
  // number. Below one plate pair, prescribe plain bodyweight instead.
  const first = Math.round(kg / 2.5) * 2.5
  if (first < 2.5) return null
  const rounded = options.heavierKg ? Math.max(first, Math.min(first + options.heavierKg, Math.floor(allowance.maxKg / 2.5) * 2.5)) : first

  return {
    added_kg: rounded,
    display: `+${rounded}kg`,
    basis: addedLoadGuidance(rounded, body.assumed),
  }
}

/** The load_guidance equivalent for added load — framed around what to hang the weight from, since that is the part a trainee has to solve. */
export function addedLoadGuidance(addedKg: number, bodyAssumed: boolean): string {
  const how = `Bodyweight plus about ${addedKg}kg — a dip belt, a dumbbell between the feet, or a loaded backpack. It holds all block while the reps climb underneath it.`
  if (bodyAssumed) {
    return `${how} We don't have the body details this would normally be worked out from, so it starts low on purpose rather than guessing. Drop the weight and keep the reps if it costs you form.`
  }
  return `${how} Scaled from your bodyweight, not a tested max — drop the weight and keep the reps if it costs you form.`
}

/** The load_guidance-equivalent copy for an assistance exercise — parallels ExperienceConfig.load_guidance's role for prescribeLoad, but framed around removing help rather than adding weight. */
export function assistanceGuidance(prescription: AssistancePrescription): string {
  if (prescription.ready_to_graduate) {
    return "You're at full bodyweight range on the assisted rig now — try the real, unassisted version next session."
  }
  return 'Less machine assistance each week as you get stronger — the number should go DOWN over time, not up.'
}
