import { needsBalanceWork, BALANCE_WARMUP_ITEM } from './pathway'
import { isOlderBeginner } from './older-beginner'
import type { EquipmentAccess, TrainingExperience } from './types'
import type { ExerciseEntry, MovementPattern } from './exercise-db'
import {
  isExternallyLoaded, primerCarriesWeight, roundToPlate, loadingMode,
  formatLoad, labelModeForEntry, categorize, prescribeLoad,
  type PrescribedLoadSource, type LoadPrescription,
  shownLoadSource,
} from './load-prescription'
import { getExerciseEntry, isContraindicatedFor, INJURED_JOINTS } from './exercise-db'
import { pregnancyExclusion, PELVIC_FLOOR_WARMUP_ITEM } from './pregnancy-rules'
import { healthCautionApplies, isPregnant } from './health-conditions'
import { getDurationBudgetSeconds } from './session-duration'
import type { UserProfile, WorkoutDay } from './types'
import { kitOf, equipmentTierFor, kitItemForEquipment, type ResolvedKit } from './kit-list'
import { calibrationRampScheme, rampIsShort } from './calibration-ramp'

// ---------------------------------------------------------------------------
// WARM-UPS
// ---------------------------------------------------------------------------
// A certified trainer never sends someone straight into a heavy compound from
// cold. A proper warm-up has three distinct jobs, and collapsing them into one
// generic "5 minutes of cardio" block loses most of the benefit:
//
//   1. GENERAL   — raise core temperature and heart rate. Non-specific.
//   2. MOBILITY  — prepare the specific joints this session is about to load.
//                  A squat day and a bench day need different preparation.
//   3. RAMP-UP   — progressively loaded sets of the main lift itself, so the
//                  nervous system and the tissue see the movement pattern
//                  before they see the working weight.
//
// Point 3 is the one most commonly missing from generated programs, and it is
// the one that most directly prevents injury on the first working set.

export interface WarmupItem {
  name: string
  prescription: string
  purpose: string
  duration_seconds: number
}

export interface RampSet {
  set_number: number
  load_percent: number
  reps: number
  note: string
}

export interface RampBlock {
  exercise: string
  sets: RampSet[]
  /** True for every ramp after the session's first heavy lift — a shorter build-up since the lifter is already warm, never a full cold-start scheme. */
  abbreviated: boolean
  /**
   * Provenance of the WORKING weight these ramp percentages are relative to
   * (see WarmupContext.compounds) — 'estimate' or 'assumed_body' when the
   * day's working set is itself still an unverified guess, so the UI can
   * apply the same muted styling to the ramp percentages as it does to the
   * working-set chip they're building toward. undefined when unknown (e.g. a
   * bodyweight compound has no load provenance to inherit).
   */
  loadSource?: PrescribedLoadSource | 'related_lift'
}

export interface WarmupBlock {
  general: WarmupItem[]
  mobility: WarmupItem[]
  /**
   * One entry per qualifying heavy compound in the session (C0 calibration
   * round, Fix 2) — every tier1_compound, plus any tier2_compound loaded past
   * RAMP_TIER2_THRESHOLD_KG. A day with two main lifts (e.g. Squats then
   * Deadlifts) used to ramp only whichever came first in exercise order,
   * sending the second heavy compound in cold. In session order; the first
   * entry is always the full, experience-scaled scheme, everything after is
   * abbreviated. Empty array, never null, when nothing in the session qualifies.
   */
  ramp_ups: RampBlock[]
  total_seconds: number
  coach_note: string
}

// ---------------------------------------------------------------------------
// General temperature-raising work
// ---------------------------------------------------------------------------
// Chosen by what the trainee actually has access to. Someone training in a
// bedroom cannot "spend 5 minutes on the rower", and prescribing it anyway is
// how a plan loses credibility on day one.

/**
 * THE SAME OPENING, WITH BOTH FEET ON THE FLOOR (18 Nov 2026). The opening item was chosen by kit alone, so somebody
 * with a knee or an ankle on their injuries list, or pregnant, was handed "Jumping Jacks & High Knees" before a
 * session the plan had carefully taken every jump out of. Used when a jumping move the item names is one the plan
 * would leave out for this person (the catalogue's own judgement, asked of `isContraindicatedFor`), or while pregnant.
 * The gym's bike, rower or treadmill at an easy pace has no jump in it and stays as it is.
 */
const LOW_IMPACT_GENERAL: Partial<Record<EquipmentAccess, WarmupItem>> = {
  home_gym: {
    name: 'Brisk Walk or March on the Spot',
    prescription: '4-5 min, conversational effort',
    purpose: 'Raise core temperature and blood flow before loading anything',
    duration_seconds: 270,
  },
  minimalist: {
    name: 'March on the Spot & Side Steps',
    prescription: '3 rounds: 30s each, 30s easy',
    purpose: 'Raise core temperature with no equipment and no jumping',
    duration_seconds: 240,
  },
  bodyweight: {
    name: 'March on the Spot & Side Steps',
    prescription: '3 rounds: 30s each, 30s easy',
    purpose: 'Raise core temperature with no equipment and no jumping',
    duration_seconds: 240,
  },
}
/** The catalogue's jumping moves each opening item names. An item naming none has no low-impact twin to need. */
const GENERAL_JUMPING_PARTS: Record<string, string[]> = {
  'Jump Rope or Brisk Walk': ['Jump Rope'],
  'Jumping Jacks & High Knees': ['Jumping Jacks', 'High Knees'],
}

/** The opening item for this person: the kit's own, or its low-impact twin when a jump in it is ruled out for them. */
export function generalWarmupFor(equipment: EquipmentAccess, injuries: string[], pregnant: boolean): WarmupItem {
  const base = GENERAL_WARMUPS[equipment] ?? GENERAL_WARMUPS.bodyweight
  const jumps = GENERAL_JUMPING_PARTS[base.name] ?? []
  if (jumps.length === 0) return base
  const flagged = new Set(injuries.flatMap(i => INJURED_JOINTS[i] ?? []))
  const ruledOut = pregnant || jumps.some(n => { const e = getExerciseEntry(n); return !!e && isContraindicatedFor(e, flagged) })
  return ruledOut ? LOW_IMPACT_GENERAL[equipment] ?? LOW_IMPACT_GENERAL.bodyweight! : base
}

/** Does this day open with a jump the plan leaves out for this person (28 Dec 2026: a sore back kept its jumping jacks where nothing else on the day changed)? */
export function openingRuledOut(day: Pick<WorkoutDay, 'warmup'>, profile: UserProfile): boolean {
  return (day.warmup?.general ?? []).some(g => GENERAL_JUMPING_PARTS[g.name])
    && !GENERAL_JUMPING_PARTS[generalWarmupFor(equipmentTierFor(profile) || 'full_gym', profile.injuries ?? [], isPregnant(profile) || lowImpactOpening(profile)).name]
}
/** A beginner from 60, or a health tick: the opening's low-impact twin, whatever the joints say. */
const lowImpactOpening = (profile: UserProfile): boolean => isOlderBeginner(profile) || healthCautionApplies(profile)

const GENERAL_WARMUPS: Record<EquipmentAccess, WarmupItem> = {
  full_gym: {
    name: 'Bike, Rower, or Treadmill',
    prescription: '5 min, easy pace',
    purpose: 'Raise core temperature and blood flow before loading anything',
    duration_seconds: 300,
  },
  home_gym: {
    name: 'Jump Rope or Brisk Walk',
    prescription: '4-5 min, conversational effort',
    purpose: 'Raise core temperature and blood flow before loading anything',
    duration_seconds: 270,
  },
  minimalist: {
    name: 'Jumping Jacks & High Knees',
    prescription: '3 rounds: 30s each, 30s easy',
    purpose: 'Raise core temperature with no equipment needed',
    duration_seconds: 240,
  },
  bodyweight: {
    name: 'Jumping Jacks & High Knees',
    prescription: '3 rounds: 30s each, 30s easy',
    purpose: 'Raise core temperature with no equipment needed',
    duration_seconds: 240,
  },
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// DRILLS THAT EXIST ONLY FOR A TIGHTNESS ANSWER.
//
// SEPARATE FROM MOBILITY_DRILLS ON PURPOSE, and the separation was bought the
// hard way. These two were added to the shared catalogue first, because the
// tightness question offers eight areas and nothing in the app prepared the
// neck or the elbow — tapping either would have looked exactly like tapping
// hips and produced nothing.
//
// Putting them in the shared list also let the PLAN pick them, which it did:
// test:audit came back with six sessions estimated at 43 minutes against a
// 37-minute budget, because a generated warm-up now had another drill to
// choose and the session had to pay for it. That is a change to everybody's
// plan, made as a side effect of answering a different question.
//
// So they live here. `drillsPreparing` sees both lists; buildWarmup sees only
// the catalogue. A tightness answer can reach these; a generated session
// cannot, and its duration budget is untouched.
// ---------------------------------------------------------------------------
const TIGHTNESS_ONLY_DRILLS: MobilityDrill[] = [
  {
    name: 'Chin Tucks and Neck Rotations',
    prescription: '8 tucks, then 5 slow rotations each way',
    purpose: 'Eases a stiff neck before anything overhead or braced',
    duration_seconds: 45,
    prepares_joints: ['neck'],
    contraindicated_for: ['neck'],
    needs_equipment: [],
  },
  {
    name: 'Elbow Circles and Wrist Rolls',
    prescription: '10 circles each way, then 10 wrist rolls',
    purpose: 'Warms the elbow and wrist before pressing or gripping heavy',
    duration_seconds: 40,
    prepares_joints: ['elbow', 'wrist'],
    contraindicated_for: ['elbows'],
    needs_equipment: [],
  },
]

// Targeted mobility
// ---------------------------------------------------------------------------
// Each drill declares which joints it prepares and which injuries it is
// inappropriate for. Selection is driven by the movement patterns actually
// scheduled that day — this is what makes the warm-up specific rather than
// decorative.

interface MobilityDrill extends WarmupItem {
  prepares_joints: string[]
  contraindicated_for: string[]
  needs_equipment: string[]
}

const MOBILITY_DRILLS: MobilityDrill[] = [
  {
    name: 'Cat-Cow',
    prescription: '10 slow reps',
    purpose: 'Segmental spine mobility before any loaded hinge or squat',
    duration_seconds: 45,
    prepares_joints: ['spine', 'lower_back_axial'],
    contraindicated_for: [],
    needs_equipment: [],
  },
  {
    name: 'World\'s Greatest Stretch',
    prescription: '5 each side',
    purpose: 'Opens hips, thoracic spine and hamstrings in one movement',
    duration_seconds: 90,
    prepares_joints: ['hip', 'spine', 'knee'],
    contraindicated_for: ['knees'],
    needs_equipment: [],
  },
  {
    name: 'Hip Airplanes',
    prescription: '6 each side, slow',
    purpose: 'Hip rotation control and single-leg stability',
    duration_seconds: 75,
    prepares_joints: ['hip'],
    contraindicated_for: ['hips'],
    needs_equipment: [],
  },
  {
    name: 'Bodyweight Squat to Stand',
    prescription: '10 reps',
    purpose: 'Grooves the squat pattern through full range before loading',
    duration_seconds: 60,
    prepares_joints: ['hip', 'knee', 'ankle'],
    contraindicated_for: ['knees'],
    needs_equipment: [],
  },
  {
    name: 'Glute Bridge',
    prescription: '12 reps, 2s squeeze',
    purpose: 'Wakes up the glutes so the lower back does not take over',
    duration_seconds: 60,
    prepares_joints: ['hip', 'lower_back_axial'],
    contraindicated_for: [],
    needs_equipment: [],
  },
  {
    name: 'Ankle Rocks Against Wall',
    prescription: '10 each side',
    purpose: 'Ankle dorsiflexion — the usual limiter in squat depth',
    duration_seconds: 60,
    prepares_joints: ['ankle'],
    contraindicated_for: ['ankles'],
    needs_equipment: [],
  },
  {
    name: 'Band Pull-Aparts',
    prescription: '15 reps',
    purpose: 'Upper back and rear delts before pressing or pulling',
    duration_seconds: 45,
    prepares_joints: ['shoulder'],
    contraindicated_for: [],
    needs_equipment: ['resistance band'],
  },
  {
    name: 'Shoulder Dislocates (broomstick or band)',
    prescription: '10 slow reps',
    purpose: 'Shoulder flexion and external rotation through full range',
    duration_seconds: 60,
    prepares_joints: ['shoulder'],
    contraindicated_for: ['shoulders'],
    needs_equipment: [],
  },
  {
    name: 'Scapular Push-Ups',
    prescription: '12 reps',
    purpose: 'Scapular control before horizontal pressing',
    duration_seconds: 45,
    prepares_joints: ['shoulder', 'scapula'],
    contraindicated_for: ['wrists'],
    needs_equipment: [],
  },
  {
    name: 'Dead Hang',
    prescription: '2 x 20s',
    purpose: 'Decompresses the shoulders before overhead or vertical pulling',
    duration_seconds: 70,
    prepares_joints: ['shoulder'],
    contraindicated_for: ['shoulders', 'wrists', 'elbows'],
    needs_equipment: ['pull-up bar'],
  },
  {
    name: 'Wrist Circles & Prayer Stretch',
    prescription: '30s circles, then 30s rocking in and out of the prayer position', // moved, never held (RAMP, 11 Dec)
    purpose: 'Wrist prep for any front-rack, plank or pressing position',
    duration_seconds: 60,
    prepares_joints: ['wrist'],
    contraindicated_for: [],
    needs_equipment: [],
  },
  {
    name: 'Thoracic Rotations (quadruped)',
    prescription: '8 each side',
    purpose: 'Upper back rotation before pressing or rotational work',
    duration_seconds: 70,
    prepares_joints: ['spine', 'shoulder'],
    contraindicated_for: ['wrists'],
    needs_equipment: [],
  },
  {
    name: 'Leg Swings (front-back & lateral)',
    prescription: '10 each direction, each leg',
    purpose: 'Dynamic hip range before hinging or single-leg work',
    duration_seconds: 75,
    prepares_joints: ['hip'],
    contraindicated_for: [],
    needs_equipment: [],
  },
]

// Which joints each movement pattern actually loads. Drives drill selection.
const PATTERN_JOINTS: Record<string, string[]> = {
  horizontal_push: ['shoulder', 'scapula', 'wrist'],
  vertical_push: ['shoulder', 'scapula', 'spine'],
  horizontal_pull: ['shoulder', 'scapula'],
  vertical_pull: ['shoulder', 'scapula'],
  hip_hinge: ['hip', 'lower_back_axial', 'spine'],
  knee_dominant: ['hip', 'knee', 'ankle'],
  single_leg: ['hip', 'knee', 'ankle'],
  carry: ['spine', 'shoulder'],
  core: ['spine'],
  rotation: ['spine', 'hip'],
  isolation_bicep: ['elbow'],
  isolation_tricep: ['elbow'],
  isolation_shoulder: ['shoulder'],
  isolation_quad: ['knee'],
  isolation_hamstring: ['hip', 'knee'],
  isolation_calf: ['ankle'],
  activation: [],
  cardio: [],
}

const EQUIPMENT_AVAILABLE: Record<EquipmentAccess, string[]> = {
  full_gym: ['resistance band', 'pull-up bar'],
  home_gym: ['resistance band', 'pull-up bar'],
  minimalist: ['resistance band'],
  bodyweight: [],
}
/** Every piece of kit any warm-up drill asks for; `test:kit-list` holds it to MOBILITY_DRILLS. */
const EVERY_DRILL_KIT = ['resistance band', 'pull-up bar']

/**
 * THE KIT A WARM-UP DRILL MAY ASK FOR. This map is narrower than the sets
 * exercises are filtered by (a Minimalist is not assumed to have a bar to hang
 * from), so it stays the base. With a kit list (kit-list.ts) a drill also
 * needs the item to be OWNED — a man who has said he has no bands is not
 * warmed up with Band Pull-Aparts — and a positive statement ("I've got a
 * pull-up bar") widens it. With no list, the map decides exactly as it always
 * has.
 */
function drillKitAvailable(equipment: EquipmentAccess, kit: ResolvedKit | null): Set<string> {
  if (!kit) return new Set(EQUIPMENT_AVAILABLE[equipment] ?? [])
  return new Set(EVERY_DRILL_KIT.filter(eq => {
    const item = kitItemForEquipment(eq)
    if (!item || !kit.items.has(item)) return false
    return (EQUIPMENT_AVAILABLE[kit.baseTier] ?? []).includes(eq) || kit.affirmed.has(item)
  }))
}

/**
 * The drills in this day's warm-up that ask for kit this person does not
 * have — so a kit change can rebuild the warm-up of a day whose exercises it
 * did not otherwise touch. Empty when nothing is wrong.
 */
export function warmupDrillsNeedingMissingKit(day: WorkoutDay, profile: UserProfile): string[] {
  const have = drillKitAvailable(equipmentTierFor(profile) || 'full_gym', kitOf(profile))
  const needs = new Map(MOBILITY_DRILLS.map(d => [d.name, d.needs_equipment]))
  return (day.warmup?.mobility ?? [])
    .filter(item => (needs.get(item.name) ?? []).some(eq => !have.has(eq)))
    .map(item => item.name)
}

// ---------------------------------------------------------------------------
// Ramp-up sets
// ---------------------------------------------------------------------------
// Percentages are of the trainee's working weight for that exercise, not of a
// tested 1RM — most people using this app do not have a tested max, and asking
// for one is a barrier. "60% of what you'll work with today" is something
// anyone can act on immediately.


/** A build-up set priced as it is done: the set, a plate change and a short breath (11 Dec 2026, was 50 s). */
const SECONDS_PER_RAMP_SET = 75

// ---------------------------------------------------------------------------
// THE BUILD-UP BY HOW HEAVY THE WORK IS (Builder B4, 11 Dec 2026; the coaching rulebook's T6, RAMP; Ashley's "8-10 min
// warm-ups" after "really long warm-ups, then my main lifts"). The ladder is about 40% x 6-8, 60% x 3-5, 80% x 1-3 of
// the working weight: three rungs before heavy work (sets of 5 reps or fewer, the range's bottom), two before moderate work (7-12) and one
// before light work (13+). A beginner takes two at most. No empty-bar set (the general warm-up and the movement-prep
// drill have rehearsed the pattern) and no near-maximal single (that belongs to a testing day). Only the FIRST lift of
// each movement pattern builds up in full; a later lift of the same pattern takes one feeler set when its work is heavy
// and none otherwise. Light accessories never ramp (needsRampUp).
// ---------------------------------------------------------------------------
export type WorkIntensity = 'heavy' | 'moderate' | 'light'
export function workIntensity(reps: string | null | undefined): WorkIntensity {
  const nums = (reps ?? '').match(/\d+/g)?.map(Number).filter(n => n > 0) ?? []
  const top = nums.length ? Math.max(...nums) : 10
  // HEAVY MEANS SETS OF 5 REPS OR FEWER (the lead's ruling, 11 Dec 2026, "keep two rungs [for 6-8]; heavy means 5 reps or
  // fewer"), read off the range's BOTTOM: a 4-6 or 5-7 asks for sets of 5 or fewer at its heaviest and climbs in three
  // rungs; a 6-8 does not.
  const bottom = nums.length ? Math.min(...nums) : 10
  return bottom <= 5 ? 'heavy' : top <= 12 ? 'moderate' : 'light'
}
const RAMP_BY_INTENSITY: Record<WorkIntensity, { load_percent: number; reps: number }[]> = {
  heavy: [{ load_percent: 40, reps: 6 }, { load_percent: 60, reps: 4 }, { load_percent: 80, reps: 2 }],
  moderate: [{ load_percent: 40, reps: 8 }, { load_percent: 65, reps: 4 }],
  light: [{ load_percent: 50, reps: 6 }],
}
const FEELER_SET: { load_percent: number; reps: number }[] = [{ load_percent: 70, reps: 2 }]
/** The build-up for one lift: its intensity's ladder (a beginner two rungs at most), or a feeler when it is a later lift of a pattern already warmed. */
export function rampSchemeFor(reps: string | null | undefined, experience: TrainingExperience, laterOfPattern: boolean): { load_percent: number; reps: number }[] {
  const intensity = workIntensity(reps)
  if (laterOfPattern) return intensity === 'heavy' ? FEELER_SET : []
  const ladder = RAMP_BY_INTENSITY[intensity]
  return experience === 'beginner' ? ladder.slice(-2) : ladder
}

// A later heavy compound in the same session isn't starting cold — the
// lifter's already raised core temperature and moved load on the first one.
// A shorter build-up (no empty-bar rehearsal set) is standard practice for a
// second main lift; a full 5-step cold-start scheme for every heavy compound
// in a session would eat an unreasonable amount of session time for no real
// safety benefit past the first one.
/** Below this warm-up budget (a 20-30 minute session's 390 seconds) a later lift's build-up is one feeder set. */
const SHORT_SESSION_WARMUP_SECONDS = 400

/**
 * THE SHORT SESSION'S BUILD-UP, FOR A DAY STILL OVER ITS TIME (23 Nov 2026, the persona audit's C8b; CSCS, mine): the
 * first lift loses its empty-bar set and anything above 85%, every later lift keeps one feeder set (the one nearest
 * 70%), exactly the shape a 20-30 minute session is built with. A 30-45 metabolic-conditioning Monday held eleven
 * build-up sets in front of three high-rep lifts and ran past 45 minutes with every set at its floor. Returns the
 * warm-up as it then stands; the caller copies each block back onto its exercise.
 */
export function shortenRampsToFit(warmup: WarmupBlock, firstRampSteps = Infinity, laterFeeders = true): WarmupBlock {
  let removed = 0
  // ...and at the very last a later lift, the lifter already warm from the first and its build-up, starts on its first
  // working set: its feeder set goes.
  if (!laterFeeders) removed += warmup.ramp_ups.slice(1).reduce((n, r) => n + r.sets.length, 0)
  const ramp_ups = (laterFeeders ? warmup.ramp_ups : warmup.ramp_ups.slice(0, 1)).map((r, i) => {
    let sets = r.sets
    if (i === 0) {
      const kept = sets.filter(st => st.load_percent > 0 && st.load_percent <= 85)
      if (kept.length > 0) sets = kept
      // ...and at the very last, the first lift's lowest rungs only (two: half and 70% of the working weight).
      if (sets.length > firstRampSteps) sets = [...sets].sort((a, b) => a.load_percent - b.load_percent).slice(0, firstRampSteps)
    } else if (sets.length > 1) {
      sets = [[...sets].sort((a, b) => Math.abs(a.load_percent - 70) - Math.abs(b.load_percent - 70))[0]]
    }
    removed += r.sets.length - sets.length
    return sets === r.sets ? r : { ...r, sets: sets.map((st, k) => ({ ...st, set_number: k + 1 })) }
  })
  return removed === 0 ? warmup : { ...warmup, ramp_ups, total_seconds: warmup.total_seconds - removed * SECONDS_PER_RAMP_SET }
}


/**
 * HOW HEAVY A PREP MOVE IS, when it needs an implement at all.
 *
 * Ashley ruled on 17 Sep that a prep move needing a bell shows a starting
 * weight, kept light. This is the "kept light" half, and it was left open that
 * day with the residue named: the app was printing the movement's own WORKING
 * weight under the word "Light", which is fine for a swing and wrong for
 * anything heavy.
 *
 * Decided 18 Sep 2026 under Ashley's standing delegation of training questions
 * rather than asked: a specific warm-up set is submaximal by definition, and
 * the conventional first rung of a build-up is about half the working load.
 *
 * WRITTEN ONCE, HIS NUMBER (re-anchored 11 Dec 2026): it was read off the
 * build-up ladder's first rung while that rung was 50%. The ladder now starts
 * at about 40% and follows the work's intensity (rampSchemeFor), so the prep
 * move keeps his ruling's half on its own line.
 */
export const PREP_LOAD_PERCENT = 50

/**
 * The prep weight itself: the ladder's first rung of the working load, put
 * through the same plate rounding every other prescription goes through.
 *
 * NO FLOOR IS APPLIED HERE, deliberately, and this is worth a sentence because
 * the obvious reading is that one is missing. Half of a light bell can land
 * below the lightest implement that exists — but `roundToPlate` already floors
 * on every one of its five modes (`Math.max(floor, ...)` for dumbbell,
 * single_implement and stack; "below bar weight, prescribe the bar" for
 * barbell and ez_bar), against the very same LOADING_FLOOR_KG table
 * `getEquipmentFloorKg` reads. A second Math.max here was written first and
 * was UNKILLABLE BY MUTATION — removing it changed no value, which is how it
 * was found. The property is still asserted by the gate, one layer down on
 * roundToPlate, where it actually lives.
 */
export function prepLoadKg(entry: ExerciseEntry, workingKg: number | null | undefined): number | null {
  if (workingKg == null || !(workingKg > 0)) return null
  // A BALLISTIC PRIMER IS NOT HALVED (24 Nov 2026, CSCS, mine; Ashley: "Kettlebell Swings at 8kg was way too light",
  // beside a 95 kg trap bar deadlift). Its price is already its own easy-effort estimate (RPE 6 at ten reps, run for
  // five), and a swing's job before a hinge is a hard hip snap, which a bell half that weight cannot ask for: a trained
  // man swings 16-24 kg to warm up. Halving is the first rung of a barbell build-up, and stays for the drills that
  // are one (wrist and forearm work).
  // Through roundToPlate as every prep weight is, so the implement's floor holds (a 1 kg answer is no bell).
  if (isBallisticPrimer(entry)) return roundToPlate(ballisticPrimerKg(workingKg), loadingMode(entry))
  return roundToPlate(workingKg * (PREP_LOAD_PERCENT / 100), loadingMode(entry))
}

/**
 * A SWING AS A WARM-UP IS AN EASY BELL, NOT HIS WORKING SWING (1 Dec 2026, beta prep #1; CSCS, mine, the lead's
 * approval). Ashley's swing came in at 32 kg under "Light — movement prep", his first swing ever, before a 95 kg trap bar
 * deadlift: a plausible WORKING swing for him, not prep for a technique-heavy ballistic he had never done. A primer is
 * never priced from its log (primerPrescription), so this is always the person's first-swing dose: about two thirds of
 * the easy estimate, ROUNDED DOWN to a bell a gym actually has, never under the smallest common bell (6 kg) and never over
 * the estimate. His case reads 20 kg (the 24 Nov case, 8 kg, stays well below it); an intermediate man 16, an
 * intermediate woman 8, a beginner woman 6.
 */
const BALLISTIC_PRIMER_FRACTION = 0.65
export const KETTLEBELL_SIZES_KG = [6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 48] as const
export function ballisticPrimerKg(easyEstimateKg: number): number {
  const target = easyEstimateKg * BALLISTIC_PRIMER_FRACTION
  let kg: number = KETTLEBELL_SIZES_KG[0]
  for (const size of KETTLEBELL_SIZES_KG) if (size <= target + 1e-9) kg = Math.max(kg, size)
  // ...and never heavier than the easy estimate itself (a light person's smallest bell can be over two thirds of it).
  return Math.min(kg, easyEstimateKg)
}

/** A primer whose point is speed and power under a real load: the kettlebell swing family. */
export function isBallisticPrimer(entry: ExerciseEntry): boolean {
  return categorize(entry) === 'kettlebell_swing'
}

/** The label a primer is priced under, everywhere: easy, movement prep. */
export const PRIMER_INTENSITY = 'Light — movement prep'

/**
 * WHAT A WARM-UP MOVE WEIGHS, ONE ANSWER FOR EVERY ROUTE (24 Nov 2026). Generation priced it from the person alone;
 * a swap, rebuild or adaptation priced it through the working-lift path, which added the testing week's discount (a
 * half again) and could feed the halved weight back in as last week's, so the same swing read 14 kg on a new plan and
 * 8 kg after an edit (measured: male, intermediate, 85 kg). A primer is a dose for the person, never a test result and
 * never progressed from its log, so it is priced from the profile, the same way on every route.
 */
export function primerPrescription(entry: ExerciseEntry, profile: UserProfile, sets: number): LoadPrescription {
  return prescribeLoad(entry, profile, { targetRpeLabel: PRIMER_INTENSITY, isFirstBlock: true, sets })
}

/**
 * THE ONE PLACE THAT DECIDES WHAT LOAD FIELDS AN EXERCISE CARRIES.
 *
 * Four call sites — three in generation, one in the swap path — each held
 * their own copy of a four-way ternary over the same two questions. That is
 * precisely the shape that produced the personal-best defect the day before
 * ("three call sites each re-derived the value with their own ternary and two
 * got the same case wrong"), and it is also how the original 64-of-64 primer
 * bug survived: the rule was written three times and each copy discarded the
 * weight independently.
 *
 * Returning the whole set from one function makes the weight and the words
 * printed beside it impossible to disagree about.
 */
export interface ResolvedLoadFields {
  suggested_load: string
  suggested_load_kg: number | null
  load_source: PrescribedLoadSource | undefined
  per_set_load: LoadPrescription['per_set'] | null
}

export function resolveLoadFields(
  entry: ExerciseEntry,
  isPrimer: boolean,
  load: LoadPrescription,
): ResolvedLoadFields {
  if (!isPrimer) {
    return {
      suggested_load: load.display,
      suggested_load_kg: load.starting_weight_kg,
      load_source: load.load_source,
      per_set_load: load.per_set,
    }
  }
  if (!primerCarriesWeight(entry)) {
    return { suggested_load: 'Light', suggested_load_kg: null, load_source: undefined, per_set_load: null }
  }
  const kg = prepLoadKg(entry, load.starting_weight_kg)
  if (kg == null) {
    return { suggested_load: 'Light', suggested_load_kg: null, load_source: undefined, per_set_load: null }
  }
  return {
    suggested_load: formatLoad(kg, labelModeForEntry(entry)),
    suggested_load_kg: kg,
    load_source: load.load_source,
    // A prep move does not ramp within itself — it IS the ramp. One light
    // weight for every set, so the per-set strip has nothing to say.
    per_set_load: null,
  }
}


// A tier2_compound (secondary/accessory compound work — Dumbbell Rows,
// Arnold Press, single-leg dumbbell work) doesn't automatically need a ramp
// the way a tier1 main lift does, but a HEAVY one does — a 90kg Hack Squat
// or 80kg Dumbbell Row is not meaningfully different from a main lift's
// working weight and deserves the same lead-in. Kept separate from
// mechanics_tier so a genuinely light tier2 accessory isn't force-ramped.
const RAMP_TIER2_THRESHOLD_KG = 60

/**
 * Ramp-up sets only make sense on externally loaded movements. You cannot do a
 * 50% push-up, and ramping an isolation exercise is not standard practice.
 * `suggestedLoadKg` gates tier2_compound specifically — see
 * RAMP_TIER2_THRESHOLD_KG's doc comment; tier1_compound always qualifies
 * regardless of load, since ANY main lift benefits from a progressive lead-in.
 */
function needsRampUp(entry: ExerciseEntry, suggestedLoadKg: number | null): boolean {
  if (!isExternallyLoaded(entry)) return false
  if (entry.mechanics_tier === 'tier1_compound') return true
  if (entry.mechanics_tier === 'tier2_compound') return (suggestedLoadKg ?? 0) > RAMP_TIER2_THRESHOLD_KG
  return false
}

function buildRampSetsFor(
  entry: ExerciseEntry,
  scheme: { load_percent: number; reps: number }[],
  abbreviated: boolean,
  loadSource: PrescribedLoadSource | 'related_lift' | undefined,
): RampBlock {
  const sets: RampSet[] = scheme.map((s, i) => ({
    set_number: i + 1,
    load_percent: s.load_percent,
    reps: s.reps,
    note:
      s.load_percent === 0
        ? 'Empty bar or lightest option — focus on the movement, not the weight'
        : `${s.load_percent}% of today's working weight`,
  }))

  return { exercise: entry.name, sets, abbreviated, loadSource }
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

export interface WarmupContext {
  patterns: MovementPattern[]
  /**
   * Every compound exercise in today's session, in session order, alongside
   * its prescribed working weight — needsRampUp decides which actually
   * qualify (every tier1_compound; a tier2_compound only past
   * RAMP_TIER2_THRESHOLD_KG). Replaces a single `mainLift` (C0 calibration
   * round, Fix 2): a day with two main lifts used to ramp only whichever
   * came first, sending the second in cold.
   */
  compounds: { entry: ExerciseEntry; suggestedLoadKg: number | null; loadSource?: PrescribedLoadSource | 'related_lift'; reps?: string }[]
  equipment: EquipmentAccess
  /**
   * What the person has said about their kit, resolved (kit-list.ts), or
   * null/absent when they have said nothing. When present it answers "do they
   * have bands / a bar to hang from" together with the tier map below.
   */
  kit?: ResolvedKit | null
  injuries: string[]
  experience: TrainingExperience
  /** Hard ceiling. Warm-up must fit inside the session, not extend it. */
  budgetSeconds: number
  /** "Pregnant" is ticked (pregnancy-rules.ts): no jumping in the opening item, no drill lying flat. */
  pregnant?: boolean
  /** A beginner from 60 (older-beginner.ts) or a health tick (health-training.ts): no jumping in the opening item, the low-impact twin instead. */
  lowImpact?: boolean
}

export function buildWarmup(ctx: WarmupContext): WarmupBlock {
  // PELVIC FLOOR WORK IS PART OF A PREGNANT TRAINEE'S WARM-UP (exercise-plan.ts stamps it), so its minutes come out of
  // this budget like any other line (22 Nov 2026, persona audit C8b: added on top, it ran short sessions over time).
  const budgetSeconds = ctx.budgetSeconds - (ctx.pregnant ? PELVIC_FLOOR_WARMUP_ITEM.duration_seconds : 0)
  const baseGeneral = generalWarmupFor(ctx.equipment, ctx.injuries, !!ctx.pregnant || !!ctx.lowImpact)

  // Every qualifying compound gets a ramp — the first, full scheme; every
  // later one, abbreviated. Built before general/mobility sizing because
  // ramps are the one part of a warm-up that must NEVER be dropped for
  // budget: if a multi-main-lift day's ramps don't fit, general/mobility are
  // what shrink (see below), not the ramp coverage itself.
  const rampTargets = ctx.compounds.filter(c => needsRampUp(c.entry, c.suggestedLoadKg))
  // A 20-30 MINUTE SESSION'S LATER LIFTS GET ONE FEEDER SET (22 Nov 2026, the persona audit's C8b; CSCS, mine): three
  // build-up sets for every heavy lift put 8 to 11 ramp sets, seven to nine minutes, into a 25-minute session. The first
  // lift keeps its full build-up; a later one, with the lifter already warm, needs one set to feel the weight.
  const shortSession = budgetSeconds < SHORT_SESSION_WARMUP_SECONDS
  // BY PATTERN AND INTENSITY (11 Dec 2026, rampSchemeFor): the first lift of each pattern builds up for its own work; a
  // later lift of a pattern already warmed takes a feeler or nothing. A short session keeps at most two rungs.
  const warmed = new Set<string>()
  const rampUps: RampBlock[] = rampTargets.flatMap(c => {
    const later = warmed.has(c.entry.movement_pattern)
    warmed.add(c.entry.movement_pattern)
    let scheme = rampSchemeFor(c.reps, ctx.experience, later)
    if (shortSession && scheme.length > 2) scheme = scheme.slice(-2)
    return scheme.length > 0 ? [buildRampSetsFor(c.entry, scheme, later, c.loadSource)] : []
  })
  const rampSeconds = rampUps.reduce((n, r) => n + r.sets.length * SECONDS_PER_RAMP_SET, 0)

  // On a short session, or whenever the ramps alone leave little/no room for
  // general temperature-raising work, general is what gets compressed first
  // — not the joint-specific mobility prep, and never a ramp. Five minutes on
  // a bike is disproportionate when the whole session is 35 minutes; it's
  // even more clearly the thing to cut when two heavy compounds already need
  // 8 ramp sets between them.
  const generalWouldOverrun = baseGeneral.duration_seconds + rampSeconds > budgetSeconds
  const general: WarmupItem[] = (budgetSeconds < 480 || generalWouldOverrun)
    ? [{
        ...baseGeneral,
        prescription: baseGeneral.prescription.replace(/^\d+(-\d+)?\s*min/, '3 min'),
        duration_seconds: Math.min(baseGeneral.duration_seconds, 180),
      }]
    : [baseGeneral]

  // Which joints is this session actually going to load?
  const targetJoints = new Set<string>()
  // A leg curl or a calf raise at the end of a chest or back day is not what that session warms up for: its hip and knee
  // drills had taken the place of the shoulder ones before pull-ups (27 Dec 2026). A sore knee, hip or ankle still gets its own.
  const has = (ps: string[]) => ctx.patterns.some(p => ps.includes(p))
  const tail = has(['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull']) && !has(['knee_dominant', 'hip_hinge', 'single_leg']) && !ctx.injuries.includes('knees')
  for (const p of ctx.patterns) {
    const small = tail && ['isolation_quad', 'isolation_hamstring', 'isolation_calf'].includes(p)
    for (const j of PATTERN_JOINTS[p] ?? []) if (!small || ctx.injuries.includes(`${j}s`)) targetJoints.add(j)
  }

  const haveEquipment = drillKitAvailable(ctx.equipment, ctx.kit ?? null)

  const candidates = MOBILITY_DRILLS.filter(d =>
    d.prepares_joints.some(j => targetJoints.has(j)) &&
    !d.contraindicated_for.some(c => ctx.injuries.includes(c)) &&
    // A drill the plan leaves out while pregnant (a Glute Bridge lies flat on the back) is left out of the warm-up too.
    !(ctx.pregnant && pregnancyExclusion({ name: d.name })) &&
    d.needs_equipment.every(e => haveEquipment.has(e))
  )

  // Prefer drills covering the most target joints, so a short warm-up still
  // touches everything the session will load.
  const ranked = [...candidates].sort((a, b) => {
    const score = (d: MobilityDrill) => d.prepares_joints.filter(j => targetJoints.has(j)).length
    return score(b) - score(a)
  })

  let spent = general.reduce((n, g) => n + g.duration_seconds, 0) + rampSeconds
  const mobility: WarmupItem[] = []

  const coveredJoints = new Set<string>()

  // Mobility is not normally the discretionary part of a warm-up — two
  // highest-value drills are usually guaranteed regardless of budget, same
  // as before multi-lift ramps existed. But when the ramps alone have
  // already consumed the whole reserve (a real possibility now that a
  // squat+deadlift day can need 8 ramp sets), mobility is what yields —
  // ramps are never cut to make room for it.
  // ...and a SHORT session's reserve (under 400 s since 11 Dec 2026, the 8-10 minute warm-up) guarantees none: its drills
  // go in where they fit. The movement-prep row already prepares the pattern, and guaranteed drills ran 30-45 sessions a
  // minute past their limit (test:audit: 41 of 17,427 with two guaranteed, 4 with one).
  const GUARANTEED_DRILLS = spent >= budgetSeconds || shortSession ? 0 : 2

  for (const drill of ranked) {
    const guaranteed = mobility.length < GUARANTEED_DRILLS
    if (!guaranteed && spent + drill.duration_seconds > budgetSeconds) continue

    // Skip a drill whose target joints are already covered, unless we have
    // barely any mobility work yet.
    const adds = drill.prepares_joints.some(j => targetJoints.has(j) && !coveredJoints.has(j))
    if (!adds && mobility.length >= GUARANTEED_DRILLS) continue

    mobility.push({
      name: drill.name,
      prescription: drill.prescription,
      purpose: drill.purpose,
      duration_seconds: drill.duration_seconds,
    })
    for (const j of drill.prepares_joints) coveredJoints.add(j)
    spent += drill.duration_seconds
    if (mobility.length >= 4) break
  }

  const uncovered = [...targetJoints].filter(j => !coveredJoints.has(j))
  const coachNote = rampUps.length > 0
    ? `Ramp up on ${rampUps.map(r => r.exercise).join(', then ')} before your working sets — these do not count toward your working volume.`
    : 'No loaded ramp-up needed today. Move through the mobility work deliberately rather than rushing it.'

  return {
    general,
    mobility,
    ramp_ups: rampUps,
    total_seconds: spent,
    coach_note:
      uncovered.length > 0 && ctx.injuries.length > 0
        ? `${coachNote} Some prep was skipped to work around your injury flags — ease into the first working set.`
        : coachNote,
  }
}

/**
 * How much of the session budget to hold back for warming up, before any
 * exercises are allocated. Reserving up front is what keeps the total session
 * inside the time the user said they have — bolting a warm-up on afterwards
 * would silently overrun it.
 */
export function getWarmupReserveSeconds(budgetSeconds: number): number {
  // 8-10 MINUTES WITH THE MOVEMENT-PREP DRILL (Builder B4, 11 Dec 2026; the rulebook's RAMP, 5-10 min for a gym
  // session and 3-5 for 20-30; Ashley's "8-10 min warm-ups"): 15% of the session, at least 3 minutes and at most 8,
  // the prep drill (about 2 minutes, a row of its own) on top. It was 20%, 6.5-14 minutes, before the drill.
  return Math.max(180, Math.min(480, Math.round(budgetSeconds * 0.15)))
}

// ---------------------------------------------------------------------------
// RE-DERIVING A DAY'S WARM-UP FROM THE DAY IT ACTUALLY IS
//
// Lives here, next to buildWarmup, rather than in the edit tail, because both
// generation and every edit path need it and neither can import the other.
//
// MEASURED 13 Sep 2026, and this is why generation calls it too: across 64
// generated plans and 4,096 training days, **7.0% of days shipped a warm-up
// that ramps an exercise the session no longer contains**. The warm-up is
// built once, and the weekly accessory rotation swaps exercises afterwards
// with nothing re-deriving it — so a Tuesday whose Deadlifts had rotated to a
// Trap Bar Deadlift still told the trainee to ramp up on Deadlifts. Nothing
// caught it because no check ever compared the warm-up against the exercise
// list it was supposed to describe.
// ---------------------------------------------------------------------------

/** The day's warm-up, re-derived from the exercises it now actually contains. */
export function rebuildWarmup(day: WorkoutDay, profile: UserProfile, opts: { balance?: boolean } = {}): WorkoutDay {
  const rebuilt = rebuildWarmupCore(day, profile)
  return opts.balance === false ? rebuilt : withBalanceWork(rebuilt, profile)
}

/**
 * AN EDIT NEVER LEAVES THE MARK WITH THE WRONG SETS (the lead's review of 3d32785, M4): the rebuild derives the usual
 * build-up from the day's lifts, which replaced a calibration ramp's ladder while the slot kept its mark and its price.
 * Every slot that carried the FULL ladder before the edit carries it after (its own kind, its own implement), and the
 * warm-up's list and minutes follow; a slot already on its short form (a 20-30 minute day, or the time fallback) keeps
 * the rebuilt build-up, which is that form.
 */
function withRampLaddersKept(before: WorkoutDay, after: WorkoutDay): WorkoutDay {
  let warmup = after.warmup
  let changed = false
  const exercises = after.exercises.map((ex, i) => {
    const was = before.exercises[i]
    if (!ex.calibration_ramp || !was || was.name !== ex.name || was.calibration_ramp !== ex.calibration_ramp || rampIsShort(was)) return ex
    const entry = getExerciseEntry(ex.name)
    const scheme = calibrationRampScheme(ex.calibration_ramp, false, !!entry && loadingMode(entry) === 'barbell')
    if (!scheme) return ex
    const want = scheme.map(r => `${r.load_percent}x${r.reps}`).join(',')
    if ((ex.ramp_up?.sets ?? []).map(r => `${r.load_percent}x${r.reps}`).join(',') === want) return ex
    const ramp: RampBlock = {
      exercise: ex.name,
      sets: scheme.map((r, k) => ({ set_number: k + 1, load_percent: r.load_percent, reps: r.reps, note: `${r.load_percent}% of today's working weight` })),
      abbreviated: false,
      loadSource: ex.ramp_up?.loadSource,
    }
    if (warmup) {
      const prior = warmup.ramp_ups.find(r => r.exercise === ex.name)
      warmup = {
        ...warmup,
        ramp_ups: prior ? warmup.ramp_ups.map(r => (r === prior ? ramp : r)) : [...warmup.ramp_ups, ramp],
        total_seconds: warmup.total_seconds + (ramp.sets.length - (prior?.sets.length ?? 0)) * SECONDS_PER_RAMP_SET,
      }
    }
    changed = true
    return { ...ex, ramp_up: ramp }
  })
  return changed ? { ...after, exercises, ...(warmup ? { warmup } : {}) } : after
}

function rebuildWarmupCore(day: WorkoutDay, profile: UserProfile): WorkoutDay {
  const entries = day.exercises
    .map(ex => ({ ex, entry: getExerciseEntry(ex.name) }))
    .filter((p): p is { ex: typeof day.exercises[number]; entry: NonNullable<ReturnType<typeof getExerciseEntry>> } => !!p.entry)
  // An unresolvable exercise list means the warm-up would be derived from
  // less than the session really holds. Leaving the old one is the honest
  // failure: it is stale, but it was built from a real session.
  if (entries.length === 0 || entries.length !== day.exercises.length) return day

  const budgetSeconds = getDurationBudgetSeconds(profile.session_duration_preference)
  try {
    const warmup = buildWarmup({
      patterns: entries.map(p => p.entry.movement_pattern),
      compounds: entries.map(p => ({
        entry: p.entry,
        suggestedLoadKg: p.ex.suggested_load_kg ?? null,
        loadSource: shownLoadSource(p.ex.load_source),
        reps: p.ex.reps,
      })),
      equipment: equipmentTierFor(profile) || 'full_gym',
      kit: kitOf(profile),
      injuries: profile.injuries || [],
      experience: profile.training_experience || 'novice',
      budgetSeconds: getWarmupReserveSeconds(budgetSeconds),
      pregnant: isPregnant(profile),
      lowImpact: lowImpactOpening(profile),
    })
    const rampByName = new Map(warmup.ramp_ups.map(r => [r.exercise, r]))
    return withRampLaddersKept(day, {
      ...day,
      warmup,
      exercises: day.exercises.map(ex =>
        rampByName.has(ex.name) ? { ...ex, ramp_up: rampByName.get(ex.name) } : { ...ex, ramp_up: undefined },
      ),
    })
  } catch (err) {
    console.error('[settle-week] warm-up rebuild failed; keeping the previous one', err)
    return day
  }
}



// ---------------------------------------------------------------------------
// DRILLS FOR A JOINT SOMEBODY SAID IS TIGHT.
//
// Separate from buildWarmup on purpose. What the plan holds is the warm-up the
// SESSION needs, scored and budgeted with the rest of the week; "my hips feel
// tight this morning" is a fact about today and nothing else. Making it an
// addition computed at render time means it cannot leak into tomorrow, cannot
// touch the stored plan, and disappears the moment she clears it.
//
// KIT-FREE ONLY. A drill offered for tightness must never be the one she
// hasn't got the band for — an answer that produces nothing is worse than not
// asking.
// ---------------------------------------------------------------------------
export function drillsPreparing(joints: string[], injuries: string[] = [], pregnant = false): WarmupItem[] {
  const want = new Set(joints)
  if (want.size === 0) return []
  // BOTH LISTS — the catalogue the plan uses, plus the two that exist only for
  // this question. See TIGHTNESS_ONLY_DRILLS for why the second list exists.
  return [...MOBILITY_DRILLS, ...TIGHTNESS_ONLY_DRILLS]
    .filter(d => d.needs_equipment.length === 0)
    // AN INJURY STILL VETOES A DRILL. Tight and hurt are different answers to
    // different questions, and the hurt one is triaged elsewhere — but if the
    // profile already carries an injury there, the drill is off regardless of
    // which question put it on screen.
    .filter(d => !d.contraindicated_for.some(c => injuries.includes(c)))
    // ...and so does the pregnancy rule: no drill lying flat is offered for a tight hip either.
    .filter(d => !(pregnant && pregnancyExclusion({ name: d.name })))
    .filter(d => d.prepares_joints.some(j => want.has(j)))
    .sort((a, b) =>
      b.prepares_joints.filter(j => want.has(j)).length -
      a.prepares_joints.filter(j => want.has(j)).length)
    .map(d => ({ name: d.name, prescription: d.prescription, purpose: d.purpose, duration_seconds: d.duration_seconds }))
}

// ---------------------------------------------------------------------------
// BALANCE FROM 65 (his 13 Nov 2026 strategy, slice 3: "age only adds safeguards and never downgrades").
//
// ADDED AFTER THE DAY IS SIZED, never inside it. Measured 13 Nov 2026: built into the warm-up, its two minutes
// went into the session's time budget and the plan paid for them in sets, in 31 places of a 68-year-old's
// sixteen weeks. Added last, the day's work is exactly what it would be without it and the session simply runs
// about two minutes longer, which is his 13 Sep 2026 ruling for additions ("add it and say the session is now
// longer"). The generator builds every warm-up without it and stamps it at the end of each week; an edit's
// rebuild (rebuildWarmup) stamps it straight away, since an edit trims nothing for time.
// ---------------------------------------------------------------------------

export function withBalanceWork(day: WorkoutDay, profile: Pick<UserProfile, 'age'> & Partial<Pick<UserProfile, 'training_experience'>>): WorkoutDay {
  if (!day.warmup || day.exercises.length === 0 || !needsBalanceWork(profile)) return day
  if (day.warmup.mobility.some(m => m.name === BALANCE_WARMUP_ITEM.name)) return day
  // Already the day's movement-prep exercise (21 Nov 2026): the same hold twice in one warm-up says nothing new.
  if (day.exercises.some(e => e.name === BALANCE_WARMUP_ITEM.name)) return day
  return {
    ...day,
    warmup: {
      ...day.warmup,
      mobility: [...day.warmup.mobility, { ...BALANCE_WARMUP_ITEM }],
      total_seconds: day.warmup.total_seconds + BALANCE_WARMUP_ITEM.duration_seconds,
    },
  }
}
