// ---------------------------------------------------------------------------
// LIVING TARGETS (M0)
// ---------------------------------------------------------------------------
// Before this module, macro targets were computed exactly once at onboarding
// and frozen into fitness_profiles columns (calorie_target/protein_g/...),
// which nothing could ever update — and the chat was fed those frozen static
// numbers even when the user had switched to DYNAMIC_CSCS mode. Targets are
// now computed ON READ, every time, from:
//
//   - the profile's inputs (age/sex/height/goal/activity/mode), where
//     profile.weight_kg is formally "onboarding weight, immutable", and
//   - the latest daily_metrics weigh-in when one exists, which overrides
//     the onboarding weight — so logging a new weight changes targets
//     everywhere at once (Nutrition tab, chat context, meal budgets).
//
// The frozen columns are still WRITTEN at onboarding for back-compat, but
// nothing reads them anymore. Whenever today's computed targets differ from
// the last snapshot, they're versioned into the daily_nutrition_targets
// table (dormant since its migration; it has the BMR/TDEE audit columns) —
// that history is what the M3 weight-trend loop reads.
// ---------------------------------------------------------------------------

import { isPregnant } from './health-conditions'
import type { UserProfile, MacroTargets, WorkoutDay } from './types'
import { readCalorieAdjustment, onMaintenanceBreak } from './calorie-adjustment'
import { getStaticDailyMacros, computeBMR, staticTDEEFor, resolveBodyMetrics } from './macro-calculator'
import { getDailyMetrics, upsertNutritionTarget, getNutritionTargets, upsertDailyMetric } from './daily-tracking'
import { computeWeightTrend } from './weight-trend'
import { supabase } from './supabase'
import { getAppNow, getLocalDateString } from './dev-clock'
import { weighInStanding, isBackfilled, heldWeighInOn, startingWeightCorrection, type WeighInStanding, type WeighInReading, type HeldWeighIn } from './weigh-in-check'

export interface ComputeTargetsOptions {
  /** Latest daily_metrics weigh-in, if any — overrides profile.weight_kg. */
  latestWeightKg?: number | null
  /** The date a maintenance break is placed against; the app's today when absent. */
  today?: string
}

function effectiveProfile(profile: UserProfile, latestWeightKg?: number | null): UserProfile {
  if (latestWeightKg != null && latestWeightKg > 0 && latestWeightKg !== profile.weight_kg) {
    return { ...profile, weight_kg: latestWeightKg }
  }
  return profile
}


/**
 * The one way to get macro targets. Respects the profile's selected
 * macro_calculation_mode (the chat used to receive frozen static numbers
 * regardless of mode) and prefers the latest weigh-in over onboarding
 * weight.
 */
/**
 * Null when the profile has no weight/height/age/sex — targets are ABSENT,
 * not estimated. Callers render the absence line and a way to add the
 * missing value; none of them substitute a figure.
 */
export function computeTargets(profile: UserProfile, opts: ComputeTargetsOptions = {}): MacroTargets | null {
  // A MAINTENANCE BREAK IS A RUN OF DATES (calorie-adjustment.ts), so the targets are read on the app's own today.
  // ONE SET OF NUMBERS FOR EVERY DAY (his ruling 25 Nov 2026, "Take it out"): the day-by-day "Dynamic CSCS" mode is
  // gone. It cycled today's targets only while the meals, the week and the shopping list planned every day to them,
  // and for lifting and fat loss the week's total and the protein are what count. A stored mode is read as Standard.
  return getStaticDailyMacros(effectiveProfile(profile, opts.latestWeightKg), { today: opts.today ?? targetsToday(profile.id) })
}

/**
 * EACH DATE'S OWN TARGET (the lead's review, 11 Dec 2026). A maintenance break covers a run of dates, so a week that
 * spans its start or end holds two targets; the week view, the shopping list and the meal days size each date to ITS
 * target through this reader. Undefined when every date shares today's (no break stored); null for a date that does.
 */
export function targetsByDate(profile: UserProfile | null | undefined, latestWeightKg: number | null | undefined, today: string): ((date: string) => MacroTargets | null) | undefined {
  const adj = readCalorieAdjustment(profile?.calorie_adjustment)
  if (!profile || !adj?.breakFrom || !adj.breakUntil) return undefined
  const todayOn = onMaintenanceBreak(adj, today)
  const seen = new Map<string, MacroTargets | null>()
  return date => {
    if (onMaintenanceBreak(adj, date) === todayOn) return null
    if (!seen.has(date)) seen.set(date, computeTargets(profile, { latestWeightKg: latestWeightKg ?? undefined, today: date }))
    return seen.get(date) ?? null
  }
}

/**
 * Most recent body-weight entry, or null when the user has never weighed in. With `strict`, a FAILED read throws
 * rather than reading as "never weighed in" (8 Nov 2026): every caller that sets the calorie target passes it.
 */
export async function getLatestWeightKg(profileId: string, strict = false): Promise<number | null> {
  const { data, error } = await supabase
    .from('daily_metrics')
    .select('weight_kg, date')
    .eq('profile_id', profileId)
    .order('date', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error && strict) throw error
  if (error || !data) return null
  const kg = Number(data.weight_kg)
  return Number.isFinite(kg) && kg > 0 ? kg : null
}

/**
 * The first weigh-in ever recorded — the starting weight for someone who gave
 * none at sign-up. `select('*')` so no column list can break on a migration.
 */
export async function getEarliestWeightKg(profileId: string): Promise<number | null> {
  const { data, error } = await supabase
    .from('daily_metrics')
    .select('*')
    .eq('profile_id', profileId)
    .order('date', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error || !data) return null
  const kg = Number(data.weight_kg)
  return Number.isFinite(kg) && kg > 0 ? kg : null
}

/** Recent weigh-ins for the Nutrition tab's history list (newest first). */
async function getRecentWeighIns(profileId: string, limit = 7, strict = false): Promise<{ date: string; weight_kg: number; backfilled?: boolean; updated_at?: string | null }[]> {
  const { data, error } = await supabase
    .from('daily_metrics')
    .select('date, weight_kg, updated_at')
    .eq('profile_id', profileId)
    .order('date', { ascending: false })
    .limit(limit)

  // A FAILED READ IS NOT "NO WEIGH-INS" for a caller that asks (QA round 2, 8 Nov 2026: the card's history vanished
  // when the connection dropped). The other callers keep the old answer until they are traced one by one.
  if (error && strict) throw error
  if (error || !data) return []
  return data.map(row => ({ date: row.date, weight_kg: Number(row.weight_kg), backfilled: writtenLater(row), updated_at: row.updated_at ?? null }))
}

/**
 * A row typed on a later day than its own (weigh-in-check.ts, `isBackfilled`), from its own write stamp and this
 * phone's offset from UTC at that instant. Exported so the gate can hold the conversion.
 */
export function writtenLater(row: { date: string; updated_at?: string | null }): boolean {
  const offset = row.updated_at ? -new Date(row.updated_at).getTimezoneOffset() : null
  return isBackfilled(row.date, row.updated_at, offset, false)
}

/**
 * A rolling-average move smaller than this is treated as day-to-day water/
 * food/sodium noise (commonly 1-2% of bodyweight), not a real enough trend
 * shift to retune calorie/macro targets over. Flat kg rather than a percent
 * of bodyweight — simpler to reason about and close enough across the
 * app's realistic bodyweight range that a percent-based band wasn't worth
 * the extra complexity.
 */
export const TARGET_WEIGHT_ANCHOR_THRESHOLD_KG = 1

/**
 * "TODAY", ONCE, for everything about weigh-ins and the targets they drive:
 * the person's own calendar date, on the app's clock.
 *
 * The weigh-in card has always saved a weigh-in on this date. The two
 * functions below read "today" as `new Date().toISOString()` — the UTC date —
 * until 9 Oct 2026, so between midnight and 1 am in British summer time
 * today's weigh-in was dated tomorrow as far as the 7-day window was
 * concerned, and under the developer clock the window sat on the machine's
 * date while the rows sat on the app's. One definition, used by all three.
 */
export function targetsToday(profileId: string | undefined): string {
  return getLocalDateString(getAppNow(profileId))
}

export interface EffectiveTargetWeight {
  /** The weight to feed into computeTargets — either a fresh 7-day average (the anchor moved) or last time's anchor held flat (the move was inside the noise band). Undefined when the user never gave a weight and has no weigh-ins: there is no anchor, and callers must not invent one. */
  weightKg: number | undefined
  /**
   * THE WEIGH-INS COULD NOT BE READ (8 Nov 2026, traced from QA round 2's B4 lead). A failed read had been taken
   * for "never weighed in", so the target fell back to the weight given at sign-up, was SAVED as a move and
   * announced ("Your daily targets moved since you were last here"), and moved back with a second notice on the
   * next good start. When set, `weightKg` is the weight the standing target was last set from (or undefined if
   * that was unreadable too): a figure to DRAW with, never one to record, announce or write a weigh-in from.
   */
  unread?: true
}

/*
 * `anchorMoved` WAS HERE AND IS GONE, 16 Sep 2026. It claimed in its own doc
 * comment to be "the signal a caller uses to decide whether a 'your target
 * changed' notice is warranted" — and it was read by nothing, ever, because
 * that job belongs to snapshotTargetsIfChanged's changedFromPrior and always
 * did. A moved ANCHOR does not always move a TARGET (rounding, a macro mode
 * that ignores the change), so acting on it would have announced changes that
 * did not happen.
 *
 * Recorded rather than silently deleted because it cost a wrong conclusion:
 * grepping for this name and finding no readers, I reported the whole notice
 * as missing. It exists. One identifier is not a feature.
 */

/**
 * The weight figure that should drive calorie/macro TARGETS — distinct from
 * getLatestWeightKg, which stays a single day's reading for DISPLAY purposes
 * ("your current weight is X") and is untouched by this. Reuses weight-
 * trend.ts's computeWeightTrend (the same 7-day rolling average already
 * driving the Dashboard chart) rather than a second averaging
 * implementation, and only moves the "anchor" once that average has shifted
 * at least TARGET_WEIGHT_ANCHOR_THRESHOLD_KG from whatever average last set
 * the standing target — see that constant's doc comment for why. The
 * anchor is read from/written to daily_nutrition_targets.calculated_weight_kg
 * (the same versioned snapshot table that already tracks BMR/TDEE per
 * change) so it stays consistent across devices rather than drifting per
 * client, the way a localStorage-only tracker would.
 */
/**
 * WHICH WEIGH-INS THE TARGET MAY FOLLOW, read once for everything that asks.
 *
 * Ashley's ruling, 9 Oct 2026 ("Ask, and hold the target"): a weigh-in far
 * from the last one is saved only on her yes, and even then the calorie
 * target does not move until a second day agrees. The sorting itself is
 * weigh-in-check.ts's `weighInStanding`; this reads what it needs — the last
 * fourteen weigh-ins and every weight a target has been set from.
 */
export interface WeighInPicture {
  today: string
  /** Newest first, as stored — what the weigh-in card lists. */
  recent: { date: string; weight_kg: number; backfilled?: boolean; updated_at?: string | null }[]
  /** The weights targets have been set from, oldest first. */
  anchors: WeighInReading[]
  /** The weight the STANDING target was set from (the newest target row's), or null when that row carries none. */
  lastAnchorKg: number | null
  standing: WeighInStanding
  /** The NEWEST weigh-in, when it is one the target is not following yet. */
  heldLatest: HeldWeighIn | null
}

export async function getWeighInPicture(profileId: string, opts: { strict?: boolean } = {}): Promise<WeighInPicture> {
  const today = targetsToday(profileId)
  // Both at once (31 Oct 2026, app start): neither read needs the other. `strict` makes a failed weigh-in read throw.
  const targetRowsP = getNutritionTargets(profileId, '1970-01-01', today).catch(() => [])
  const recent = await getRecentWeighIns(profileId, 14, opts.strict === true)
  const targetRows = await targetRowsP
  const anchors = targetRows
    .filter(r => r.calculated_weight_kg != null && Number(r.calculated_weight_kg) > 0)
    .map(r => ({ date: r.date, kg: Number(r.calculated_weight_kg) }))
  const lastAnchorKg = targetRows.length > 0 ? targetRows[targetRows.length - 1].calculated_weight_kg ?? null : null
  const standing = weighInStanding(recent.map(w => ({ date: w.date, kg: w.weight_kg, backfilled: w.backfilled })), anchors)
  return { today, recent, anchors, lastAnchorKg, standing, heldLatest: recent.length > 0 ? heldWeighInOn(standing, recent[0].date) : null }
}

/**
 * WEIGHT HISTORY FOR THE GRAPH (18 Nov 2026, his "Add all three"): every weigh-in from `from` to today, oldest first,
 * with the readings the targets set aside left OUT, so the weekly figures on the graph are the ones the targets
 * follow. A failed read throws: the graph says it could not load, never draws an empty history.
 */
export async function getWeighInHistory(profileId: string, from: string): Promise<{ date: string; kg: number }[]> {
  const today = targetsToday(profileId)
  const targetRowsP = getNutritionTargets(profileId, '1970-01-01', today).catch(() => [])
  const { data, error } = await supabase
    .from('daily_metrics')
    .select('date, weight_kg, updated_at')
    .eq('profile_id', profileId)
    .gte('date', from)
    .lte('date', today)
    .order('date', { ascending: true })
  if (error) throw error
  const anchors = (await targetRowsP)
    .filter(r => r.calculated_weight_kg != null && Number(r.calculated_weight_kg) > 0)
    .map(r => ({ date: r.date, kg: Number(r.calculated_weight_kg) }))
  const readings = (data ?? []).map(r => ({ date: r.date as string, kg: Number(r.weight_kg), backfilled: writtenLater(r as { date: string; updated_at?: string | null }) }))
  return weighInStanding(readings, anchors).trusted
}

/**
 * fallbackWeightKg may be undefined when the user never gave a weight; callers then get whatever the weigh-in series holds, or nothing.
 * It may also be a PROMISE of that figure (31 Oct 2026, app start): the start reads the latest weigh-in at the same time
 * as this, rather than before it, and the fallback is only awaited on the one branch that uses it.
 */
/** Weigh-ins on this many different days in the last seven before a target can move (his "Need a week of readings"). */
const WEIGH_IN_DAYS_TO_MOVE = 3

/** How many different days in the seven ending today hold a reading. */
export function daysWeighedInLastWeek(dates: readonly string[], today: string): number {
  const from = new Date(`${today}T12:00:00`)
  from.setDate(from.getDate() - 6)
  const start = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`
  return new Set(dates.filter(d => d >= start && d <= today)).size
}

export async function getEffectiveTargetWeightKg(
  profileId: string,
  fallbackWeightKg?: number | Promise<number | undefined>,
  /**
   * PREGNANCY HOLDS THE TARGET (his ruling 14 Nov 2026): weight gained in pregnancy is never a reason to move the
   * calorie target, so with a target already set it stays where it is.
   */
  opts: { frozen?: boolean | Promise<boolean> } = {},
): Promise<EffectiveTargetWeight> {
  const todayStr = targetsToday(profileId)
  let picture: WeighInPicture
  try {
    picture = await getWeighInPicture(profileId, { strict: true })
  } catch {
    const rows = await getNutritionTargets(profileId, '1970-01-01', todayStr).catch(() => [])
    const last = rows.length > 0 ? Number(rows[rows.length - 1].calculated_weight_kg) : NaN
    return { weightKg: Number.isFinite(last) && last > 0 ? last : undefined, unread: true }
  }
  // THE AVERAGE IS TAKEN OVER THE WEIGH-INS THE TARGET TRUSTS. A held one —
  // surprising, confirmed, and not yet agreed with by another day — is saved
  // and shown, and is not in this sum.
  const trend = computeWeightTrend(
    picture.standing.trusted.map(w => ({ date: w.date, weightKg: w.kg })),
    todayStr,
    null,
  )
  const lastAnchorKg = picture.lastAnchorKg

  if (!trend) {
    // No trusted weigh-in in the last week. With nothing held this is what it
    // always was: the standing figure the caller passed. With something held
    // that figure may BE the held weigh-in (callers pass the newest one), so
    // the target stays on what last set it — or, with no record of that, on
    // the newest weigh-in it does trust. (Something can only be held AGAINST
    // one of those, so one of them exists.)
    if (picture.standing.held.length === 0) {
      // The fallback is the newest weigh-in read by the caller; a caller whose read FAILED rejects it, and that is
      // the same unread case as above, never the sign-up weight standing in for a weigh-in nobody could see.
      try { return { weightKg: await fallbackWeightKg } } catch { return { weightKg: lastAnchorKg ?? undefined, unread: true } }
    }
    const lastTrusted = picture.standing.trusted[picture.standing.trusted.length - 1]
    const lastRecorded = picture.anchors[picture.anchors.length - 1]
    return { weightKg: lastAnchorKg ?? lastTrusted?.kg ?? lastRecorded?.kg }
  }

  if (lastAnchorKg == null) return { weightKg: trend.rollingAvgKg }
  let frozen = false
  try { frozen = !!(await opts.frozen) } catch { frozen = false }
  if (frozen) return { weightKg: lastAnchorKg }
  // A WEEK OF READINGS (his ruling 14 Nov 2026, "Need a week of readings"): the target moves only once there are
  // trusted weigh-ins on at least WEIGH_IN_DAYS_TO_MOVE different days in the last seven, and their average has moved
  // the threshold. One reading on a first day (78 to 79.4 kg moved 1,794 to 1,810 kcal) is not a trend. The sign-up-day
  // correction of the setup weight is a different road (startingWeightCorrection) and is untouched.
  if (daysWeighedInLastWeek(picture.standing.trusted.map(w => w.date), todayStr) < WEIGH_IN_DAYS_TO_MOVE) return { weightKg: lastAnchorKg }
  if (Math.abs(trend.rollingAvgKg - lastAnchorKg) >= TARGET_WEIGHT_ANCHOR_THRESHOLD_KG) {
    return { weightKg: trend.rollingAvgKg }
  }
  return { weightKg: lastAnchorKg }
}

export interface SnapshotResult {
  /** True whenever a new row was written — includes a profile's very first-ever snapshot, which is not "the target changed" (there was nothing to change FROM). */
  snapshotted: boolean
  /** True only when a new row was written AND a prior snapshot existed with genuinely different numbers — the one signal a caller should use to show a "your target changed" notice. */
  changedFromPrior: boolean
  /**
   * The targets this replaced — present exactly when changedFromPrior is true.
   *
   * ADDED 16 Sep 2026 because the notice could not say what it changed FROM.
   * "Your calorie target updated to 2,400 kcal" is a number with nothing to
   * measure it against, and CLAUDE.md's standing rule from the implement
   * ceilings is that when the app quotes a number it says where that number
   * sits, or the person cannot go and check it.
   */
  previous: MacroTargets | null
}

/**
 * Version today's effective targets into daily_nutrition_targets when they
 * differ from the most recent snapshot (or none exists). Fire-and-forget
 * from the caller's perspective — a failed snapshot must never block
 * rendering targets. `anchorWeightKg` should be the SAME weight that
 * produced `targets` (getEffectiveTargetWeightKg's result for the living-
 * targets path, or plain profile.weight_kg at onboarding) — persisted into
 * calculated_weight_kg so the next call can read it back as "the anchor
 * targets last moved from."
 */
/**
 * targets may be null — no body metrics means there is no target to record.
 * Accepting null here rather than at each of the four call sites keeps the
 * rule in ONE place: a fabricated figure must never reach the database,
 * where nothing downstream could tell it from a measured one.
 */
export async function snapshotTargetsIfChanged(
  profileId: string,
  profile: UserProfile,
  targets: MacroTargets | null,
  anchorWeightKg?: number | null,
): Promise<SnapshotResult> {
  if (!targets) return { snapshotted: false, changedFromPrior: false, previous: null }
  try {
    const today = targetsToday(profileId)
    const recent = await getNutritionTargets(profileId, '1970-01-01', today)
    const last = recent.length > 0 ? recent[recent.length - 1] : null

    const unchanged =
      last != null &&
      last.target_calories === targets.calories &&
      last.target_protein_g === targets.protein &&
      last.target_carbs_g === targets.carbs &&
      last.target_fats_g === targets.fat

    if (unchanged) return { snapshotted: false, changedFromPrior: false, previous: null }

    const eff = effectiveProfile(profile, anchorWeightKg)
    // No body metrics means no target to snapshot — persisting a computed
    // row here would recreate the fabricated number this change removes.
    const metrics = resolveBodyMetrics(eff)
    if (!metrics) return { snapshotted: false, changedFromPrior: false, previous: null }
    const bmr = computeBMR(metrics)
    await upsertNutritionTarget({
      profile_id: profileId,
      date: today,
      workout_split: 'REST',
      target_calories: targets.calories,
      target_protein_g: targets.protein,
      target_carbs_g: targets.carbs,
      target_fats_g: targets.fat,
      calculated_bmr: bmr,
      calculated_tdee: staticTDEEFor(eff, metrics),
      calculated_weight_kg: anchorWeightKg ?? eff.weight_kg,
    })
    return {
      snapshotted: true,
      changedFromPrior: last != null,
      previous: last == null ? null : {
        calories: last.target_calories,
        protein: last.target_protein_g,
        carbs: last.target_carbs_g,
        fat: last.target_fats_g,
      },
    }
  } catch (err) {
    console.error('Target snapshot failed (non-blocking):', err)
    return { snapshotted: false, changedFromPrior: false, previous: null }
  }
}

/**
 * THE FIRST ANCHOR, written the moment the plan is made.
 *
 * Ashley's ruling: targets follow a 7-day average and only move once it has
 * shifted 1 kg from the average that last set them. Until 9 Oct 2026 nothing
 * recorded what "last set them" was at sign-up — onboarding set the targets
 * and never wrote a snapshot — so for the whole first session there was no
 * anchor, and the first weigh-in BECAME it. Sign up at 82 kg, weigh in at
 * 81.2 the same day, and the calorie target moved from 1,697 to 1,689 with no
 * notice (test log H10): a 0.8 kg move the rule exists to ignore.
 *
 * Returns the anchor it wrote, or null when there is no weight or no target
 * to anchor to — nothing is invented.
 */
export async function anchorTargetsAtSignUp(
  profileId: string,
  profile: UserProfile,
  targets: MacroTargets | null,
): Promise<number | null> {
  const startKg = profile.weight_kg
  if (!targets || startKg == null || !(startKg > 0)) return null
  await snapshotTargetsIfChanged(profileId, profile, targets, startKg)
  return startKg
}

export interface WeighInRetarget {
  /** The newest weigh-in — for display ("your current weight is X"). */
  latestWeightKg: number | null
  /** The weight the targets are computed from now: the anchor, held or moved. */
  anchorKg: number | null
  targets: MacroTargets | null
  /** Settles when the change, if there was one, has been recorded — and says what it replaced, for the notice. */
  recorded: Promise<SnapshotResult>
  /**
   * The weigh-ins could not be read just now (8 Nov 2026). Nothing was worked out, recorded or announced, and the
   * caller keeps the targets it has: the weigh-in itself is saved, and the next start that can read it moves them.
   */
  unread?: true
  /** The setup weight this weigh-in corrected (a same-day correction of a typo, his "Correct it now"): the caller saves it on the profile. */
  correctedStartKg?: number
}

/**
 * Everything a new weigh-in does to the targets, in the one order it has to
 * happen: read the newest weight, ask whether the 7-day average has moved the
 * anchor, compute the targets from the anchor, record them if they changed.
 *
 * It lived inline in App's weigh-in handler. It is here so the ruling it
 * carries can be RUN by a gate (test:weigh-in-targets) instead of read.
 */
export async function retargetAfterWeighIn(
  profileId: string,
  profile: UserProfile,
  exercisePlan?: WorkoutDay[],
): Promise<WeighInRetarget> {
  const unread = (): WeighInRetarget => ({
    latestWeightKg: null, anchorKg: null, targets: null, unread: true,
    recorded: Promise.resolve({ snapshotted: false, changedFromPrior: false, previous: null }),
  })
  let latestWeightKg: number | null
  try { latestWeightKg = await getLatestWeightKg(profileId, true) } catch { return unread() }
  // A fresh weigh-in is exactly the case the anchor threshold exists for —
  // recompute it (it may or may not actually move) rather than assuming this
  // new reading itself is the new anchor.
  // A confirmed weigh-in on the sign-up day that disagrees with the setup figure CORRECTS it (his "Correct it now").
  let picture: WeighInPicture | null = null
  try { picture = await getWeighInPicture(profileId, { strict: true }) } catch { return unread() }
  const correction = startingWeightCorrection(picture)
  if (correction) {
    const corrected = await correctStartingWeight(profileId, { ...profile, weight_kg: correction.toKg }, correction.fromKg, exercisePlan)
    return corrected.unread ? corrected : { ...corrected, latestWeightKg, correctedStartKg: correction.toKg }
  }
  const effective = await getEffectiveTargetWeightKg(profileId, latestWeightKg ?? profile.weight_kg, { frozen: isPregnant(profile) })
  if (effective.unread) return unread()
  const anchorKg = effective.weightKg ?? null
  const targets = computeTargets(profile, { latestWeightKg: anchorKg })
  return { latestWeightKg, anchorKg, targets, recorded: snapshotTargetsIfChanged(profileId, profile, targets, anchorKg) }
}

/**
 * THE SETUP WEIGHT, CORRECTED (his ruling 14 Nov 2026, "Correct it now"). `profile` carries the RIGHT weight; `wrongKg`
 * is the figure setup kept. Every record that took the wrong figure as the starting point is rewritten to the right
 * one — the weight each target row was worked out from (its numbers stay as history, so the change is announced as a
 * move FROM them), and the sign-up day's weigh-in — and the targets are then worked out exactly as after any weigh-in.
 * A weigh-in typed on another day is never touched: that is a reading, not the setup figure.
 *
 * Called by a confirmed same-day weigh-in that disagrees with setup (retargetAfterWeighIn) and by Profile's
 * "Onboarding weight" (App). The caller saves `profile.weight_kg`.
 */
export async function correctStartingWeight(
  profileId: string,
  profile: UserProfile,
  wrongKg: number | null | undefined,
  exercisePlan?: WorkoutDay[],
): Promise<WeighInRetarget> {
  const kg = profile.weight_kg
  const unread = (): WeighInRetarget => ({
    latestWeightKg: null, anchorKg: null, targets: null, unread: true,
    recorded: Promise.resolve({ snapshotted: false, changedFromPrior: false, previous: null }),
  })
  if (kg == null || !(kg > 0)) return unread()
  const isWrong = (v: unknown) => wrongKg != null && Number.isFinite(Number(v)) && Math.abs(Number(v) - wrongKg) < 0.05
  try {
    const today = targetsToday(profileId)
    const rows = await getNutritionTargets(profileId, '1970-01-01', today)
    const signUpDate = rows[0]?.date ?? today
    for (const r of rows) {
      if (!isWrong(r.calculated_weight_kg)) continue
      const { id: _id, created_at: _c, updated_at: _u, ...rest } = r
      await upsertNutritionTarget({ ...rest, calculated_weight_kg: kg })
    }
    const seed = (await getRecentWeighIns(profileId, 14, true)).find(w => w.date === signUpDate)
    if (seed && isWrong(seed.weight_kg)) await upsertDailyMetric({ profile_id: profileId, date: signUpDate, weight_kg: kg })
  } catch {
    return unread()
  }
  let latestWeightKg: number | null
  try { latestWeightKg = await getLatestWeightKg(profileId, true) } catch { return unread() }
  const effective = await getEffectiveTargetWeightKg(profileId, latestWeightKg ?? kg)
  if (effective.unread) return unread()
  const anchorKg = effective.weightKg ?? kg
  const targets = computeTargets(profile, { latestWeightKg: anchorKg })
  return { latestWeightKg, anchorKg, targets, recorded: snapshotTargetsIfChanged(profileId, profile, targets, anchorKg) }
}
