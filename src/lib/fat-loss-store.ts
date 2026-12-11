// ---------------------------------------------------------------------------
// THE FAT-LOSS TREND, READ AND APPLIED (11 Dec 2026). The pure tree is fat-loss-trend.ts; this is the part that talks
// to the store, ONE copy for App (which hands it to Nutrition and the coach) and the browser harness, so a driver runs
// the app's own reads and writes rather than a copy of them.
// ---------------------------------------------------------------------------
import type { UserProfile } from './types'
import { readFatLossTrend, applyFatLossOption, fatLossDoneLine, FAT_LOSS_NOT_YET, type FatLossReading, type FatLossController } from './fat-loss-trend'
import { getWeighInHistory, targetsToday, computeTargets } from './nutrition-targets'
import { getEatenByDate } from './meal-store'
import { getStepsBetween } from './steps-store'
import { stepsTargetFor } from './steps-target'
import { readRedFlag } from './red-flag'
import { saveCalorieAdjustment } from './profile-store'
import { addDays } from './session-move'
import { couldNot } from './coach-voice'

/**
 * The reading for today: the trusted weigh-ins of the last 21 days, food for the 14 finished days, steps for the same
 * 14, and whether a red flag's quiet is running. A failed weigh-in read is no reading (never one built on a gap); a
 * failed food read leaves the log unknown (fat-loss-trend.ts gives no reading then); failed steps are "no average".
 */
export async function loadFatLossTrend(p: UserProfile, weightKg: number | null | undefined, nowMs: number): Promise<FatLossReading | null> {
  if (!p.id) return null
  const today = targetsToday(p.id)
  const finished = Array.from({ length: 14 }, (_, k) => addDays(today, -14 + k))
  try {
    const [weighIns, eaten, steps] = await Promise.all([
      getWeighInHistory(p.id, addDays(today, -20)),
      getEatenByDate(p.id, finished).catch(() => null),
      getStepsBetween(p.id, addDays(today, -14), addDays(today, -1)).catch(() => []),
    ])
    const flag = readRedFlag(p.id)
    return readFatLossTrend({ profile: p, today, weighIns, eaten, steps, stepTarget: stepsTargetFor(p), weightKg: weightKg ?? p.weight_kg ?? 0, quiet: !!flag && nowMs < flag.until })
  } catch {
    return null
  }
}

/**
 * Apply and Undo, one controller for Nutrition's buttons and the coach's card. Apply writes the stored adjustment
 * (and, for steps, the step target) in one write, then the profile on screen, which moves the targets and says so.
 * Undo puts back exactly what a change replaced, only while nothing else has changed it since (his 30 Sep Undo rule).
 */
export function makeFatLossController(deps: {
  profile: () => UserProfile | null
  patch: (patch: Partial<UserProfile>) => void
  weightKg: () => number | null | undefined
  /** Read the trend again (the offer goes once applied, and comes back on an Undo). */
  changed: () => void
}): FatLossController {
  return {
    apply: async option => {
      const p = deps.profile()
      if (!p?.id) return { ok: false, reason: couldNot('make that change') }
      const today = targetsToday(p.id)
      const previous = p.calorie_adjustment ?? null
      const previousStepTarget = p.daily_step_target ?? null
      const w = applyFatLossOption(option, previous, previousStepTarget, today)
      const touchesSteps = w.stepTarget != null
      let result: 'saved' | 'not-yet'
      try { result = await saveCalorieAdjustment(p.id, w.adjustment, touchesSteps ? { value: w.stepTarget as number } : undefined) } catch { return { ok: false, reason: `${couldNot('make that change')} Nothing was changed.` } }
      if (result === 'not-yet') return { ok: false, reason: FAT_LOSS_NOT_YET }
      deps.patch({ calorie_adjustment: w.adjustment, ...(touchesSteps ? { daily_step_target: w.stepTarget } : {}) })
      deps.changed()
      const after = computeTargets({ ...p, calorie_adjustment: w.adjustment }, { latestWeightKg: deps.weightKg() ?? p.weight_kg, today })
      return { ok: true, line: fatLossDoneLine(option, after?.calories ?? 0), record: { written: w.adjustment, previous, previousStepTarget, touchesSteps } }
    },
    undo: async record => {
      const now = deps.profile()
      if (!now?.id) return { ok: false, reason: `${couldNot('put that back')} It's still in place.` }
      if (JSON.stringify(now.calorie_adjustment ?? null) !== JSON.stringify(record.written)) return { ok: false, reason: 'Your targets have changed since, so nothing was put back.' }
      try {
        const back = await saveCalorieAdjustment(now.id, record.previous, record.touchesSteps ? { value: record.previousStepTarget } : undefined)
        if (back !== 'saved') return { ok: false, reason: FAT_LOSS_NOT_YET }
      } catch { return { ok: false, reason: `${couldNot('put that back')} It's still in place.` } }
      deps.patch({ calorie_adjustment: record.previous, ...(record.touchesSteps ? { daily_step_target: record.previousStepTarget } : {}) })
      deps.changed()
      return { ok: true }
    },
  }
}
