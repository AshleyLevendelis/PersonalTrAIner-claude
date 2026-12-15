// ---------------------------------------------------------------------------
// THE FAT-LOSS TREND, READ AND APPLIED (11 Dec 2026). The pure tree is fat-loss-trend.ts; this is the part that talks
// to the store, ONE copy for App (which hands it to Nutrition and the coach) and the browser harness, so a driver runs
// the app's own reads and writes rather than a copy of them.
// ---------------------------------------------------------------------------
import type { UserProfile } from './types'
import { readFatLossTrend, applyFatLossOption, fatLossDoneLine, FAT_LOSS_NOT_YET, type FatLossReading, type FatLossController, type FatLossOption } from './fat-loss-trend'
import { adjustmentKey } from './calorie-adjustment'
import { fatLossQuietNow } from './fat-loss-quiet'
import { getWeighInHistory, targetsToday } from './nutrition-targets'
import { getEatenByDate } from './meal-store'
import { getStepsBetween } from './steps-store'
import { stepsTargetFor } from './steps-target'
import { readRedFlag } from './red-flag'
import { saveCalorieAdjustment } from './profile-store'
import { addDays } from './session-move'
import { couldNot } from './coach-voice'

/**
 * The reading for today: the trusted weigh-ins of the last 21 days, food for the 14 finished days, steps for the same
 * 14, and whether a quiet is running (a red flag's, or the 48 hours after a health or eating-very-little chat turn). A
 * failed weigh-in read is no reading (never one built on a gap); a failed food read leaves the log unknown
 * (fat-loss-trend.ts gives no reading then); a failed steps read is NO steps option (never "you have no steps").
 */
export async function loadFatLossTrend(p: UserProfile, weightKg: number | null | undefined, nowMs: number): Promise<FatLossReading | null> {
  if (!p.id) return null
  const today = targetsToday(p.id)
  const finished = Array.from({ length: 14 }, (_, k) => addDays(today, -14 + k))
  try {
    const [weighIns, eaten, steps] = await Promise.all([
      getWeighInHistory(p.id, addDays(today, -20)),
      getEatenByDate(p.id, finished).catch(() => null),
      getStepsBetween(p.id, addDays(today, -14), addDays(today, -1)).catch(() => null),
    ])
    const flag = readRedFlag(p.id)
    const quiet = (!!flag && nowMs < flag.until) || fatLossQuietNow(p.id, nowMs)
    return readFatLossTrend({ profile: p, today, weighIns, eaten, steps, stepTarget: stepsTargetFor(p), weightKg: weightKg ?? p.weight_kg ?? 0, quiet })
  } catch {
    return null
  }
}

/** The option as offered still holds on the reading made at the tap: same step, same change, same figure he sees. */
export function sameOffer(option: FatLossOption, offeredStep: FatLossReading['step'] | undefined, fresh: FatLossReading | null): FatLossOption | null {
  if (!fresh || (offeredStep && fresh.step !== offeredStep)) return null
  const now = fresh.options.find(o => o.kind === option.kind)
  if (!now) return null
  if ((now.kcal ?? null) !== (option.kcal ?? null) || (now.stepTarget ?? null) !== (option.stepTarget ?? null)) return null
  if (option.targetAfter != null && now.targetAfter !== option.targetAfter) return null
  return now
}

/** The words when the offer no longer holds at the tap: nothing is written. */
export const FAT_LOSS_CHANGED_SINCE = 'Things have changed since I offered that, so I have left your targets as they are.'

/**
 * Apply and Undo, one controller for Nutrition's buttons and the coach's card. Apply READS THE TREND AGAIN AT THE TAP
 * (the lead's review, 11 Dec 2026) and writes only when the offer still holds: a change applied since on either
 * surface, a quiet, a pregnancy, a goal change or a pause all make it say so and write nothing. Then the stored
 * adjustment (and, for steps, the step target) in one write, then the profile on screen, which moves the targets.
 * Undo puts back exactly what a change replaced, only while the calories are still as it left them (his 30 Sep Undo
 * rule); a step target he has changed by hand since is left alone, and said.
 */
export function makeFatLossController(deps: {
  profile: () => UserProfile | null
  /** Says a saved change onto the profile of `forId`, the person the action STARTED for (B8b): awaits sit between the
   *  start and this call, and by then somebody else may be on screen, so the caller refuses a patch for anyone else. */
  patch: (patch: Partial<UserProfile>, forId: string) => void
  weightKg: () => number | null | undefined
  /** Read the trend again (the offer goes once applied, and comes back on an Undo). */
  changed: () => void
  /** The clock (epoch ms) the quiet is measured on. */
  now?: () => number
  /** The reading at the tap (default loadFatLossTrend); a gate hands its own. */
  read?: (p: UserProfile, weightKg: number | null | undefined, nowMs: number) => Promise<FatLossReading | null>
  /** The write (default saveCalorieAdjustment); a gate hands its own. */
  save?: typeof saveCalorieAdjustment
}): FatLossController {
  const read = deps.read ?? loadFatLossTrend
  const save = deps.save ?? saveCalorieAdjustment
  return {
    apply: async (option, offeredStep) => {
      const p = deps.profile()
      if (!p?.id) return { ok: false, reason: couldNot('make that change') }
      const fresh = await read(p, deps.weightKg() ?? p.weight_kg, deps.now ? deps.now() : Date.now())
      const holds = sameOffer(option, offeredStep, fresh)
      if (!fresh || !holds) { deps.changed(); return { ok: false, reason: FAT_LOSS_CHANGED_SINCE } }
      const today = fresh.today
      const previous = p.calorie_adjustment ?? null
      const previousStepTarget = p.daily_step_target ?? null
      const w = applyFatLossOption(holds, previous, previousStepTarget, today)
      const touchesSteps = w.stepTarget != null
      let result: 'saved' | 'not-yet'
      try { result = await save(p.id, w.adjustment, touchesSteps ? { value: w.stepTarget as number } : undefined) } catch { return { ok: false, reason: `${couldNot('make that change')} Nothing was changed.` } }
      if (result === 'not-yet') return { ok: false, reason: FAT_LOSS_NOT_YET }
      deps.patch({ calorie_adjustment: w.adjustment, ...(touchesSteps ? { daily_step_target: w.stepTarget } : {}) }, p.id)
      deps.changed()
      const line = fatLossDoneLine(holds, fresh.targetKcal, holds.targetAfter ?? fresh.targetKcal, p.show_numbers !== false)
      return { ok: true, line, record: { written: w.adjustment, previous, previousStepTarget, touchesSteps, writtenStepTarget: touchesSteps ? (w.stepTarget as number) : null, forId: p.id } }
    },
    undo: async record => {
      const now = deps.profile()
      if (!now?.id) return { ok: false, reason: `${couldNot('put that back')} It's still in place.` }
      // An Undo held from one person's change never writes to another's profile (B8b).
      if (record.forId != null && record.forId !== now.id) return { ok: false, reason: `${couldNot('put that back')} It's still in place.` }
      if (adjustmentKey(now.calorie_adjustment) !== adjustmentKey(record.written)) return { ok: false, reason: 'Your targets have changed since, so nothing was put back.' }
      // Steps he has set by hand since are his: put the calories back and leave the steps (said).
      const stepsStill = record.touchesSteps && (now.daily_step_target ?? null) === record.writtenStepTarget
      try {
        const back = await save(now.id, record.previous, stepsStill ? { value: record.previousStepTarget } : undefined)
        if (back !== 'saved') return { ok: false, reason: FAT_LOSS_NOT_YET }
      } catch { return { ok: false, reason: `${couldNot('put that back')} It's still in place.` } }
      deps.patch({ calorie_adjustment: record.previous, ...(stepsStill ? { daily_step_target: record.previousStepTarget } : {}) }, now.id)
      deps.changed()
      return record.touchesSteps && !stepsStill ? { ok: true, note: FAT_LOSS_STEPS_LEFT } : { ok: true }
    },
  }
}

/** Undo after he changed his step target by hand: the steps stay his. */
export const FAT_LOSS_STEPS_LEFT = "You've changed your step target since, so I've left it as you set it."
