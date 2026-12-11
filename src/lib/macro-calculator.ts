import { sportKcalPerWeek, sportSessionKcal, SPORT_SESSION_MINUTES } from './setup-sports'
import { nutritionGoalOf } from './health-conditions'
import { activityDays } from './concurrent-activity'
import { activeAdjustment } from './calorie-adjustment'
import type {
  UserProfile,
  MacroTargets,
  ActivityLevel,
  FitnessGoal,
} from './types'

const STATIC_PAL: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
}

/**
 * The four body values every calorie/protein figure in this file depends on,
 * proven present. Nothing here computes from a UserProfile's optional fields
 * directly — you resolve once, at the edge, and either get all four or get
 * null and render an absence.
 *
 * This shape exists so "we don't have a weight" is impossible to forget.
 * Previously each function read profile.weight_kg on its own, and a missing
 * one arrived as 0 (Number('') is 0, not NaN) — which produced a confident
 * 1502 kcal target next to 0g of protein rather than declining to answer.
 */
export interface BodyMetrics {
  weightKg: number
  heightCm: number
  age: number
  gender: 'male' | 'female'
}

/** Which body values are still missing, in user-facing words. Empty means targets can be computed. */
export function missingBodyMetrics(profile: UserProfile): ('weight' | 'height' | 'age' | 'sex')[] {
  const missing: ('weight' | 'height' | 'age' | 'sex')[] = []
  if (!profile.weight_kg) missing.push('weight')
  if (!profile.height_cm) missing.push('height')
  if (!profile.age) missing.push('age')
  if (!profile.gender) missing.push('sex')
  return missing
}

/**
 * All four body values, or null if any is missing. Falsy checks are
 * deliberate and cover both absence and the legacy zeros already sitting in
 * rows written before body metrics could be null — a 0 weight is not a
 * measurement, and treating it as one is the bug.
 */
export function resolveBodyMetrics(profile: UserProfile): BodyMetrics | null {
  const { weight_kg, height_cm, age, gender } = profile
  if (!weight_kg || !height_cm || !age || !gender) return null
  return { weightKg: weight_kg, heightCm: height_cm, age, gender }
}

/**
 * THE WEIGHT PER-KILO NUTRITION IS WORKED OUT FROM (18 Nov 2026, CSCS, mine). Protein, the fat floor and the periodised
 * carbs were all "grams per kg of TOTAL bodyweight", which is right for most people and wrong for someone carrying a lot
 * of fat: a 120 kg woman of 160 cm was set 240 g of protein inside 1,808 kcal (53% of her energy), the 50 g carb floor
 * engaged, no breakfast in the library could fit it and every day of her plan read about 500 kcal under.
 *
 * Basis: protein needs follow lean mass, not total mass. Sports-nutrition practice sets protein for people with a high
 * body fat from a reference weight (ISSN position stand 2017; Helms et al. suggest target weight or about 1 g per cm of
 * height), and dietetic practice uses an ADJUSTED weight that counts a quarter of the excess, because about a quarter
 * of excess weight is lean tissue. So: up to a BMI of 30 the reference weight IS the bodyweight (nobody at or under it
 * moves by a gram), and above it only a quarter of the extra counts. It is continuous, so a weigh-in crossing the line
 * moves nothing suddenly. Measured on the meal library: 240 g -> 175 g for her (140 g as a beginner), pools 0/11/19/26
 * -> 36/79/89/77 dishes a meal, days on target 0 of 14 -> 14 of 14.
 *
 * ENERGY is never read off this: BMR, the day's burn and a sport's calories use the real bodyweight, because moving a
 * body costs what the body weighs.
 */
const REFERENCE_WEIGHT_BMI = 30
const EXCESS_WEIGHT_COUNTED = 0.25

export function nutritionReferenceWeightKg(weightKg: number, heightCm: number | null | undefined): number {
  if (!(Number(heightCm) > 0) || !(weightKg > 0)) return weightKg
  const atBmi = REFERENCE_WEIGHT_BMI * ((heightCm as number) / 100) ** 2
  if (weightKg <= atBmi) return weightKg
  return Math.round((atBmi + EXCESS_WEIGHT_COUNTED * (weightKg - atBmi)) * 10) / 10
}

export function computeBMR(m: BodyMetrics): number {
  if (m.gender === 'male') {
    return Math.round(10 * m.weightKg + 6.25 * m.heightCm - 5 * m.age + 5)
  }
  return Math.round(10 * m.weightKg + 6.25 * m.heightCm - 5 * m.age - 161)
}

export function computeStaticTDEE(bmr: number, activityLevel: ActivityLevel): number {
  return Math.round(bmr * STATIC_PAL[activityLevel])
}

/**
 * THE ONE-NUMBER DAY'S BURN, sport included (7 Nov 2026): the activity level
 * is the day OUTSIDE training, so another sport's weekly energy
 * (setup-sports.ts) is spread across the week and added. Every reader of the
 * static TDEE goes through here, so the target and the TDEE shown beside it
 * cannot disagree.
 */
export function staticTDEEFor(profile: Pick<UserProfile, 'activity_level' | 'concurrent_activities'>, m: BodyMetrics): number {
  return computeStaticTDEE(computeBMR(m), profile.activity_level) + Math.round(sportKcalPerWeek(profile.concurrent_activities, m.weightKg) / 7)
}

/**
 * The sentence that says what the sport added, for the "How your targets are
 * set" sheet, or null with no sport. Never a number without saying it assumed
 * a class length.
 */
export function sportFuelNote(profile: Pick<UserProfile, 'concurrent_activities'>, weightKg: number): string | null {
  const sports = (profile.concurrent_activities ?? []).filter(a => activityDays([a]).size > 0)
  if (sports.length === 0) return null
  const each = sports.map(a => {
    const per = Math.round(sportSessionKcal(a, weightKg) / 10) * 10
    const days = [...activityDays([a])]
    return { a, per, days }
  })
  const lead = each.map(({ a, per, days }) => `${a.name} adds about ${per} kcal a class (taken as ${SPORT_SESSION_MINUTES} minutes), ${days.length === 1 ? 'once' : days.length === 2 ? 'twice' : `${days.length} times`} a week`).join('; ')
  return `${lead}, spread across the week: +${Math.round(sportKcalPerWeek(sports, weightKg) / 7)} kcal a day.`
}

/**
 * THE FAT-LOSS TARGET (11 Dec 2026, the coaching rulebook's rank 18, N1 and N3; a CSCS call delegated to us, basis in
 * BACKLOG). It REPLACES "20% of maintenance, capped at 500 kcal, never under 1,200 (women) or 1,500 (men)".
 *
 * The RATE is the rule: the deficit aims at about 0.5% of body weight a week (N3's default; Garthe 2011 found slower
 * loss kept more lean mass than faster), worked out with the usual 7,700 kcal a kilo as a STARTING estimate only (N1:
 * the weight trend corrects it, fat-loss-trend.ts). It is held to at most a quarter of maintenance (N1's -10 to -25%),
 * and never past 1% of body weight a week (N3's ceiling), trims included.
 *
 * Then the FLOORS (N1, app defaults for adults): never below the person's estimated resting needs (BMR), and never
 * below 1,400 kcal for a woman or 1,800 for a man without a professional's supervision. A floor never lifts a fat-loss
 * target ABOVE maintenance: where upkeep is under the floor, the target is upkeep, with no deficit (measured before
 * this: a sedentary 75-year-old woman of 45 kg was set 1,201 kcal against an upkeep of 1,120, a surplus on a fat-loss
 * goal). No deficit at all below a healthy BMI of 18.5 (N3) or under 18 (N1, S1).
 *
 * MEASURED on 1,080 bodies (scripts/measure-fat-loss-targets.ts): before, 210 targets sat below BMR and 293 below
 * 1,400/1,800; after, none.
 */
const FAT_LOSS_RATE_PER_WEEK = 0.005
const FAT_LOSS_RATE_CEILING_PER_WEEK = 0.01
const FAT_LOSS_MAX_SHARE_OF_UPKEEP = 0.25
/** The usual energy in a kilo of body weight lost: a starting estimate only (Hall & Chow 2011: it overstates loss over time). */
const KCAL_PER_KG_LOST = 7700
/** The lowest intake the app sets without a professional's supervision (rulebook N1). */
export const MIN_INTAKE_KCAL: Record<'male' | 'female', number> = { female: 1400, male: 1800 }
const HEALTHY_BMI_FLOOR = 18.5
const ADULT_AGE = 18

/** What held a fat-loss target where it is, or null when the rate alone set it. */
export type TargetFloorKind = 'bmr' | 'minimum' | 'upkeep' | 'bmi' | 'age'

export interface FatLossTarget {
  /** The day's calorie target before the macro split re-derives it from grams. */
  target: number
  /** Maintenance minus the target (0 when no deficit is set). */
  deficit: number
  floor: TargetFloorKind | null
  /** The figure the floor held the target at (the target itself when a floor binds). */
  floorKcal: number | null
}

/** The fat-loss deficit's kcal a day for a rate (a share of body weight a week). */
function kcalForWeeklyRate(weightKg: number, rate: number): number {
  return Math.round((weightKg * rate * KCAL_PER_KG_LOST) / 7)
}

/**
 * The fat-loss target for one body. `trimKcal` is a stall trim in force (fat-loss-trend.ts; negative adds calories
 * back after loss ran over 1% a week); it is held to the rate ceiling and the floors like everything else.
 */
export function fatLossTarget(tdee: number, m: BodyMetrics, opts: { trimKcal?: number } = {}): FatLossTarget {
  // NO UPKEEP, NO FIGURE (the lead's review, 11 Dec 2026): an unknown activity level gives no upkeep, and a floor is
  // never the answer to a missing number. The target stays what the old path gave (not a number), never `lowest`.
  if (!Number.isFinite(tdee)) return { target: tdee, deficit: 0, floor: null, floorKcal: null }
  const bmi = m.heightCm > 0 ? m.weightKg / (m.heightCm / 100) ** 2 : Infinity
  if (m.age < ADULT_AGE) return { target: tdee, deficit: 0, floor: 'age', floorKcal: tdee }
  if (bmi < HEALTHY_BMI_FLOOR) return { target: tdee, deficit: 0, floor: 'bmi', floorKcal: tdee }
  const base = Math.min(kcalForWeeklyRate(m.weightKg, FAT_LOSS_RATE_PER_WEEK), Math.round(tdee * FAT_LOSS_MAX_SHARE_OF_UPKEEP))
  const bmr = computeBMR(m)
  const lowest = Math.max(bmr, MIN_INTAKE_KCAL[m.gender])
  const floorKind: TargetFloorKind = bmr >= MIN_INTAKE_KCAL[m.gender] ? 'bmr' : 'minimum'
  // The starting target, floored.
  let start: FatLossTarget
  if (tdee - base >= lowest) start = { target: tdee - base, deficit: base, floor: null, floorKcal: null }
  else if (lowest >= tdee) start = { target: tdee, deficit: 0, floor: 'upkeep', floorKcal: tdee }
  else start = { target: lowest, deficit: tdee - lowest, floor: floorKind, floorKcal: lowest }
  const trim = Math.round(opts.trimKcal ?? 0)
  if (trim === 0) return start
  // A TRIM APPLIES TO THE FLOORED TARGET (the lead's review, 11 Dec 2026): target = clamp(start - trim, floors, upkeep),
  // and never past 1% of body weight a week. So 150 added back to a target held at a floor really raises it by 150,
  // where it had been added to a deficit the floor was already swallowing and changed nothing on screen.
  const ceiling = tdee - kcalForWeeklyRate(m.weightKg, FAT_LOSS_RATE_CEILING_PER_WEEK)
  const bottom = Math.min(tdee, Math.max(lowest, ceiling))
  const target = Math.min(tdee, Math.max(bottom, start.target - trim))
  const held = target === bottom && start.target - trim < bottom
  return { target, deficit: tdee - target, floor: held && bottom === lowest && lowest < tdee ? floorKind : held && bottom === tdee ? 'upkeep' : null, floorKcal: held ? bottom : null }
}

/**
 * Exported so `test:fat-loss-deficit` can call the real thing (it used to be private and the gate re-implemented its
 * arithmetic, green through any mutation). The body is needed for fat loss: the rate is a share of body weight and the
 * floors read resting needs, sex, age and BMI.
 */
export function applyGoalAdjustment(tdee: number, goal: FitnessGoal, m: BodyMetrics, opts: { trimKcal?: number } = {}): number {
  switch (goal) {
    case 'fat_loss':
      return fatLossTarget(tdee, m, opts).target
    case 'hypertrophy':
      // NOT scaled, deliberately: Ashley's ruling covered the fat-loss cut
      // only. The same disproportion exists here (+300 is 17% of a 45kg
      // woman's maintenance and 10% of a 100kg man's), but a surplus that is
      // slightly large costs a little unwanted weight, where a deficit that is
      // too deep costs muscle and adherence. Worth revisiting; not silently.
      return tdee + 300
    default:
      return tdee
  }
}


// ---------------------------------------------------------------------------
// USER-ADJUSTABLE MACRO SPLIT (macro-accuracy round, Part 2)
// ---------------------------------------------------------------------------
// The static (non-conditioning) formula below was always protein-per-kg +
// fat-percentage + carbs-as-remainder — this section makes those two numbers
// user-tunable instead of hardcoded, with the same two rails the hardcoded
// version silently already had one of (the 50g carb floor) plus a new
// matching fat floor. calorieTarget itself is NEVER touched by the split —
// it's derived from TDEE + goal alone; the split only reallocates within it.
// ---------------------------------------------------------------------------

export type MacroSplitPreset = 'balanced' | 'higher_protein' | 'lower_carb' | 'higher_carb' | 'custom'

export interface MacroSplitInput {
  proteinPerKg: number
  fatPercent: number
}

export interface MacroSplit extends MacroSplitInput {
  preset: MacroSplitPreset
}

export const MACRO_SPLIT_PRESET_VALUES: Record<Exclude<MacroSplitPreset, 'custom'>, MacroSplitInput & { label: string; description: string }> = {
  balanced:       { proteinPerKg: 2.0, fatPercent: 0.25, label: 'Balanced',       description: 'The default — even protein and fat, carbs fill the rest.' },
  higher_protein: { proteinPerKg: 2.4, fatPercent: 0.25, label: 'Higher protein', description: 'More protein at the same fat share, less room for carbs.' },
  lower_carb:     { proteinPerKg: 2.0, fatPercent: 0.35, label: 'Lower carb',     description: 'More calories from fat, fewer left for carbs.' },
  higher_carb:    { proteinPerKg: 1.8, fatPercent: 0.20, label: 'Higher carb',    description: 'Less protein and fat, more calories left for carbs.' },
}

/**
 * A BEGINNER'S PROTEIN SITS 0.4 g/kg LOWER, never below 1.6 (15 Nov 2026, CSCS, mine; the coeliac nurse's 156 g as a
 * vegan beginner). Basis: muscle gain from resistance training levels off near 1.6 g/kg (Morton et al. 2018
 * meta-analysis, upper CI 2.2); the ISSN range for exercising people is 1.4-2.0 g/kg, with higher figures meant for
 * lean trained athletes in a deficit, not beginners, who gain readily even while losing fat. So a beginner's Balanced is
 * 1.6 and Higher protein 2.0. Everyone else is unchanged.
 */
const BEGINNER_PROTEIN_OFFSET = 0.4
const BEGINNER_PROTEIN_FLOOR = 1.6

/** How far this person's protein sits below the table: 0.4 g/kg for a beginner, else 0. */
function beginnerProteinOffset(profile: Pick<UserProfile, 'training_experience'> | null | undefined): number {
  return profile?.training_experience === 'beginner' ? BEGINNER_PROTEIN_OFFSET : 0
}

/** A preset's protein and fat for this person (a beginner's protein 0.4 g/kg lower, floored at 1.6). */
export function presetSplitFor(preset: Exclude<MacroSplitPreset, 'custom'>, profile: Pick<UserProfile, 'training_experience'> | null | undefined): MacroSplitInput {
  const { proteinPerKg, fatPercent } = MACRO_SPLIT_PRESET_VALUES[preset]
  const offset = beginnerProteinOffset(profile)
  return { proteinPerKg: offset > 0 ? Math.max(BEGINNER_PROTEIN_FLOOR, Math.round((proteinPerKg - offset) * 10) / 10) : proteinPerKg, fatPercent }
}

export const DEFAULT_MACRO_SPLIT: MacroSplit = {
  preset: 'balanced',
  proteinPerKg: MACRO_SPLIT_PRESET_VALUES.balanced.proteinPerKg,
  fatPercent: MACRO_SPLIT_PRESET_VALUES.balanced.fatPercent,
}

/** Slider bounds for Custom mode — the range a "standard" split can express. Below/above this needs an inverted derivation (see the keto note on computeMacroSplitTargets). */
export const PROTEIN_PER_KG_RANGE = { min: 1.6, max: 2.4, step: 0.1 }
export const FAT_PERCENT_RANGE = { min: 0.20, max: 0.35, step: 0.01 }

export const CARB_FLOOR_G = 50
export const FAT_FLOOR_PER_KG = 0.6

/** Reads the profile's stored split, resolving a named preset to its values or falling back to the stored custom numbers. Profiles that predate this feature (all three fields undefined) resolve to DEFAULT_MACRO_SPLIT — bit-identical to the old hardcoded 2.0g/kg-protein/25%-fat formula, so nothing changes for anyone who hasn't touched the control. */
export function getProfileMacroSplit(profile: UserProfile): MacroSplit {
  const preset = (profile.macro_split_preset as MacroSplitPreset | undefined) ?? 'balanced'
  if (preset !== 'custom' && preset in MACRO_SPLIT_PRESET_VALUES) {
    const { proteinPerKg, fatPercent } = presetSplitFor(preset as Exclude<MacroSplitPreset, 'custom'>, profile)
    return { preset, proteinPerKg, fatPercent }
  }
  return {
    preset: 'custom',
    proteinPerKg: profile.macro_protein_per_kg ?? DEFAULT_MACRO_SPLIT.proteinPerKg,
    fatPercent: profile.macro_fat_percent ?? DEFAULT_MACRO_SPLIT.fatPercent,
  }
}

export interface MacroSplitResult extends MacroTargets {
  /** True when the fat floor (0.6g/kg) had to override the requested fat%. */
  clampedFatFloor: boolean
  /** True when the carb floor (50g) had to override what the split would otherwise leave for carbs. */
  clampedCarbFloor: boolean
}

/**
 * Applies protein-per-kg + fat% to a FIXED calorie target, carbs taking the
 * remainder, with two hard rails: fat never drops below FAT_FLOOR_PER_KG
 * g/kg, carbs never drop below CARB_FLOOR_G. calorieTarget itself never
 * moves — a rail engaging reallocates grams within it, it doesn't change it
 * (rounding can still shift the final summed calories by a few kcal either
 * way, same as the pre-split formula always did).
 *
 * NOT a keto/low-carb implementation: a real low-carb split needs the
 * opposite derivation order (carbs as a hard CAP, fat as the remainder, plus
 * a protein ceiling) and food-db coverage this app doesn't have yet. Forcing
 * that shape through this protein-first/fat-second/carbs-remainder pipeline
 * by cranking fatPercent to its max would clamp into something that reads as
 * "low carb" but isn't a genuine ketogenic ratio — the UI deliberately caps
 * FAT_PERCENT_RANGE below where that would happen and says so explicitly
 * rather than offering a mislabelled keto preset.
 */
export function computeMacroSplitTargets(weightKg: number, calorieTarget: number, split: MacroSplitInput): MacroSplitResult {
  const protein = Math.max(0, Math.round(split.proteinPerKg * weightKg))
  let fat = Math.round((calorieTarget * split.fatPercent) / 9)
  const fatFloor = Math.round(FAT_FLOOR_PER_KG * weightKg)
  let clampedFatFloor = false
  if (fat < fatFloor) { fat = fatFloor; clampedFatFloor = true }

  let carbs = Math.round((calorieTarget - protein * 4 - fat * 9) / 4)
  let clampedCarbFloor = false
  if (carbs < CARB_FLOOR_G) { carbs = CARB_FLOOR_G; clampedCarbFloor = true }

  return { calories: protein * 4 + carbs * 4 + fat * 9, protein, carbs, fat, clampedFatFloor, clampedCarbFloor }
}

/** Options every target read takes: the local date a maintenance break is placed against (none: no break applies). */
export interface TargetReadOptions { today?: string | null }

/**
 * The day's calorie target from the goal, before the split: fat loss through `fatLossTarget` with any stall trim or
 * maintenance break in force (calorie-adjustment.ts), read on a fat-loss goal only.
 */
function goalCalories(profile: UserProfile, m: BodyMetrics, tdee: number, opts: TargetReadOptions): { kcal: number; fatLoss: FatLossTarget | null; onBreak: boolean } {
  const goal = nutritionGoalOf(profile)
  if (goal !== 'fat_loss') return { kcal: applyGoalAdjustment(tdee, goal, m), fatLoss: null, onBreak: false }
  const adj = activeAdjustment((profile as { calorie_adjustment?: unknown }).calorie_adjustment, opts.today)
  if (adj.onBreak) return { kcal: tdee, fatLoss: null, onBreak: true }
  const fatLoss = fatLossTarget(tdee, m, { trimKcal: adj.trimKcal })
  return { kcal: fatLoss.target, fatLoss, onBreak: false }
}

function computeStaticMacros(profile: UserProfile, m: BodyMetrics, opts: TargetReadOptions = {}): MacroTargets {
  const tdee = staticTDEEFor(profile, m)
  const calorieTarget = goalCalories(profile, m, tdee, opts).kcal

  // The calories field is always recomputed from the FINAL macros (M0) —
  // the old code returned the
  // pre-allocation target, which silently disagreed with the macro sum by
  // a couple of kcal from rounding, and by 100+ kcal whenever the 50g carb
  // floor or the calorie rail engaged.
  //
  // Conditioning goal keeps its own fixed 20%-protein/25%-fat/55%-carb split
  // (an endurance-oriented ratio, not bodyweight-anchored) — the macro-split
  // control below doesn't apply to it; the UI disables the control and says
  // why rather than silently having no effect.
  if (nutritionGoalOf(profile) === 'conditioning') {
    const protein = Math.round((calorieTarget * 0.20) / 4)
    const fat = Math.round((calorieTarget * 0.25) / 9)
    const carbs = Math.round((calorieTarget * 0.55) / 4)
    return { calories: protein * 4 + carbs * 4 + fat * 9, protein, carbs, fat }
  }

  const split = getProfileMacroSplit(profile)
  const result = computeMacroSplitTargets(nutritionReferenceWeightKg(m.weightKg, m.heightCm), calorieTarget, split)
  return { calories: result.calories, protein: result.protein, carbs: result.carbs, fat: result.fat }
}

/** Null when any body metric is missing: the caller renders an absence, never a number from a guessed weight. */
export function getStaticDailyMacros(profile: UserProfile, opts: TargetReadOptions = {}): MacroTargets | null {
  const m = resolveBodyMetrics(profile)
  return m ? computeStaticMacros(profile, m, opts) : null
}

export interface MacroDerivation {
  bmr: number
  tdee: number
  /** tdee → target delta from the goal adjustment — negative for a deficit, positive for a surplus, 0 at maintenance. */
  surplusKcal: number
  /** Label for the surplus/deficit row — matches applyGoalAdjustment's own goal handling. */
  surplusLabel: string
  target: MacroTargets
  /** The split actually driving `target` — DEFAULT_MACRO_SPLIT when the goal is conditioning (split doesn't apply there). */
  split: MacroSplit
  /** False for the conditioning goal, whose fixed percentage split ignores the macro-split control entirely. */
  splitApplies: boolean
  /** The weight the per-kilo grams were worked out from; equals the bodyweight up to a BMI of 30. */
  referenceWeightKg: number
  /** The goal's own calorie target, before the split re-derives calories from grams. */
  goalTargetKcal: number
  /** On a fat-loss goal: what held the target, or null when the rate alone set it. */
  floor: { kind: TargetFloorKind; kcal: number } | null
  /** On a fat-loss goal: the weekly loss the STARTING deficit aims at (no trim), as a share of body weight (0.005 = 0.5%). */
  aimedRatePerWeek: number | null
  /**
   * On a fat-loss goal: what the stall trim in force changes in the calories he SEES (kcal a day, positive is fewer),
   * after the macro split; 0 when none, or when the floors swallow it. The same figure his offer and read-back quoted.
   */
  trimKcal: number
  /** A maintenance break is running today. */
  onBreak: boolean
}

/**
 * The BMR → TDEE → surplus/deficit → target chain, as one caller-friendly
 * shape — for the Nutrition tab's derivation display (turn 10). Always
 * computed from the STATIC baseline (the same numbers `applyGoalAdjustment`
 * and `computeStaticMacros` already produce internally) regardless of the
 * active macro_calculation_mode, since the derivation explains "where the
 * numbers come from" independent of which method's weekly schedule is
 * currently selected below it.
 */
export function getMacroDerivation(profile: UserProfile, opts: TargetReadOptions = {}): MacroDerivation | null {
  const m = resolveBodyMetrics(profile)
  if (!m) return null
  const bmr = computeBMR(m)
  const tdee = staticTDEEFor(profile, m)
  const target = computeStaticMacros(profile, m, opts)
  const goalRead = goalCalories(profile, m, tdee, opts)
  const fl = goalRead.fatLoss
  const surplusKcal = target.calories - tdee
  // The goal the numbers were worked out from (pregnancy counts fat loss and muscle gain as maintenance, 15 Nov 2026).
  const goal = nutritionGoalOf(profile)
  const surplusLabel =
    goal !== profile.fitness_goal ? 'Maintenance while pregnant'
    : goalRead.onBreak ? 'Maintenance break'
    : goal === 'fat_loss' ? 'Fat-loss deficit'
    : goal === 'hypertrophy' ? 'Hypertrophy surplus'
    : goal === 'conditioning' ? 'Conditioning adjustment'
    : 'Maintenance adjustment'
  const splitApplies = goal !== 'conditioning'
  const split = splitApplies ? getProfileMacroSplit(profile) : DEFAULT_MACRO_SPLIT
  return {
    bmr, tdee, surplusKcal, surplusLabel, target, split, splitApplies, referenceWeightKg: nutritionReferenceWeightKg(m.weightKg, m.heightCm),
    goalTargetKcal: goalRead.kcal,
    floor: fl && fl.floor ? { kind: fl.floor, kcal: fl.floorKcal ?? fl.target } : null,
    // The STARTING pace, before any trim (a trim is said on its own line where the targets are explained).
    aimedRatePerWeek: fl ? Math.round((fatLossTarget(tdee, m).deficit * 7) / KCAL_PER_KG_LOST / m.weightKg * 10000) / 10000 : null,
    trimKcal: fl && !goalRead.onBreak && activeAdjustment((profile as { calorie_adjustment?: unknown }).calorie_adjustment, opts.today).trimKcal !== 0
      ? computeStaticMacros({ ...profile, calorie_adjustment: null } as UserProfile, m, opts).calories - target.calories
      : 0,
    onBreak: goalRead.onBreak,
  }
}
