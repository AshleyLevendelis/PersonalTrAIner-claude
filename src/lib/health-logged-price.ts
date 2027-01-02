// ---------------------------------------------------------------------------
// WITH A HEALTH TICK, A LIFT HE HAS LOGGED IS PRICED FROM WHAT HE LIFTED (28 Dec 2026, the lead's CSCS ruling). A tick stops his earned
// weights being carried as they stand (keep-his-lifts.ts loadRuleApplies), so a rebuild fell back to the app's untested estimate: a man
// who logs 130 kg came back at 105. His own sets are the better evidence. Such a lift takes the LOWER of the weight his plan had moved
// up to, read at the new reps, and what his logged max allows with four reps left. BASIS: blood pressure climbs with nearness to
// failure, so the reserve is what a condition changes; a weight well under his ability is caution that buys nothing.
// Never while pregnant (her own rules hold the weights), never where the list or his injuries were not read, never on a flagged joint, a
// deload or a testing week, a weight he set himself, or past a ceiling. A lift with nothing logged keeps the careful estimate.
// ---------------------------------------------------------------------------
import type { Exercise, MesocycleWeek, UserProfile } from './types'
import { getExerciseEntry } from './exercise-db'
import { easedForInjury, formatLoad, labelModeForEntry, loadingMode, plateStepKg, prescribeLoad, roundToPlate } from './load-prescription'
import { hasHealthCondition, healthConditionsKnown, isPregnant } from './health-conditions'
import { getFlaggedJoints } from './exercise-plan'
import { earnedMainKg } from './keep-his-lifts'
import { loggedMaxOf } from './training-base'

/** Reps left in the tank that a logged lift is priced at with a health tick. */
export const HEALTH_LOGGED_RESERVE = 4

const lower = (s: string) => s.trim().toLowerCase()
const topReps = (r: string | undefined): number | null => { const m = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(r ?? ''); return m ? Number(m[2] ?? m[1]) : null }

/** What his logged max allows for this many reps with four left, or null with nothing logged on the lift. */
function allowedWithReserve(profile: UserProfile, his: Exercise, reps: string | undefined): number | null {
  const top = topReps(reps)
  if (top == null) return null
  // (Lifted longer ago than the log was read for: the row that says its weight is his own sets', at the effort it was written for.)
  const was = topReps(his.reps), left = Math.max(0, 10 - Number(/(\d+)\s*$/.exec(his.intensity ?? '')?.[1] ?? 10))
  const max = loggedMaxOf(profile, his.name) || (his.load_from_log && was != null ? his.suggested_load_kg! * (1 + (was + left) / 30) : 0)
  return max > 0 ? max / (1 + (top + HEALTH_LOGGED_RESERVE) / 30) : null
}

export function priceLoggedWithHealthTick(
  saved: readonly MesocycleWeek[], rebuilt: MesocycleWeek[], profileOn: (weekNumber: number) => UserProfile,
  mayWrite: (weekNumber: number, day: string) => boolean,
): MesocycleWeek[] {
  return rebuilt.map(week => {
    const profile = profileOn(week.week_number), old = saved.find(w => w.week_number === week.week_number)
    if (!old || week.is_deload || week.isCalibrationWeek || old.is_deload) return week
    if (!healthConditionsKnown(profile) || !hasHealthCondition(profile) || isPregnant(profile)) return week
    const flagged = getFlaggedJoints(profile.injuries ?? [])
    const his = new Map<string, Exercise>()
    for (const e of old.days.flatMap(d => d.exercises)) if ((e.suggested_load_kg ?? 0) > (his.get(lower(e.name))?.suggested_load_kg ?? 0)) his.set(lower(e.name), e)
    let changed = false
    const days = week.days.map(d => {
      if (!mayWrite(week.week_number, d.day)) return d
      const exercises = d.exercises.map(e => {
        const was = his.get(lower(e.name)), entry = was && getExerciseEntry(e.name)
        if (!was || !entry || e.suggested_load_kg == null || e.weight_set_by_user) return e
        if ((entry.loads_joints ?? []).some(j => flagged.has(j)) || easedForInjury(entry, profile)) return e
        const allowed = allowedWithReserve(profile, was, e.reps), carried = earnedMainKg(was, e.reps)
        if (allowed == null || carried == null) return e
        const mode = loadingMode(entry), want = Math.min(allowed, carried)
        let kg = roundToPlate(want, mode)
        if (kg > want + 0.01) kg = roundToPlate(kg - plateStepKg(mode, kg, true), mode)
        // (The ceilings answer last: his kit, what he told us, the table's own.)
        const most = prescribeLoad(entry, profile, { forceStartingWeightKg: kg, targetRpeLabel: e.intensity, repRangeLabel: e.reps }).starting_weight_kg
        if (most == null || !(Math.min(kg, most) > 0)) return e
        kg = Math.min(kg, most)
        if (kg === e.suggested_load_kg) return e
        changed = true
        const label = labelModeForEntry(entry), share = kg / e.suggested_load_kg
        return {
          ...e, suggested_load_kg: kg, suggested_load: formatLoad(kg, label), load_from_log: true, load_hold: undefined,
          ...(e.per_set_load?.length ? { per_set_load: e.per_set_load.map(s => { const at = Math.min(kg, roundToPlate(s.load_kg * share, mode)); return { ...s, load_kg: at, display: formatLoad(at, label) } }) } : {}),
        } as Exercise
      })
      return exercises.some((e, i) => e !== d.exercises[i]) ? { ...d, exercises } : d
    })
    return changed ? { ...week, days } : week
  })
}
