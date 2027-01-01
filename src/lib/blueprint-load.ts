// THE WEIGHTS AND REPS OF A BLUEPRINT PLAN, WEEK BY WEEK, UNTIL HE LOGS (docs/plans/session-blueprints/blueprints.md (i)).
//
// One rule for every lift: a week's weight is the lift's own estimate at that week's reps and effort, times a share that climbs through the
// plan from the testing week's discount to a tenth over the estimate. Every lift of a person is on the same share in the same week, so a
// lift that arrives in block 3 agrees with the ones already there, and there is nothing to carry, catch up or repair.
//
// WHERE ONE STEP IS TOO BIG FOR A WEEK (a 2 kg dumbbell, a pin on a light stack) it is double progression: the weight holds for the block while
// the reps climb, then the next block takes either more reps or the next real weight. Never less weight for the same reps, never the same of both.
import type { UserProfile } from './types'
import type { ExerciseEntry } from './exercise-db'
import type { BlueprintRow } from './blueprint-week'
import { effortLabel, raiseReps } from './blueprint-plan'
import { categorize, loadingMode, prescribeLoad, printedWeeklyStepKg, roundDownToPlate, smallestStepKg, smallLoadStepShare, testingWeekFactor, unverifiedRampStepKg } from './load-prescription'
import { CLIMB, LONG_CLIMB, LONG_STEP, REP_LADDER } from './session-blueprints'

interface Record_ { block: number; kg: number; /** The block's range. */ reps: string; small: boolean; /** By loading week. */ week: number }
export interface SheetLoad { kg: number; reps: string; small: boolean }

const top = (x: string) => Number(x.split('-').pop())

export function sheetLoads(profile: UserProfile, holds: (e: ExerciseEntry) => boolean) {
  const was = new Map<string, Record_>(), made = new Map<string, SheetLoad>()
  const first = testingWeekFactor(profile)
  const shareAt = (week: number, held: boolean) => first + ((held ? CLIMB.heldTop : CLIMB.top) - first) * (week / 11) ** (held ? 1 : CLIMB.curve)
  const key = (e: ExerciseEntry, row: BlueprintRow) => `${e.name}|${row.effort}`
  return {
    /** What the testing week printed (the engine's own price); the block's own weight is chosen in week 2, one step on at most. */
    note(entry: ExerciseEntry, row: BlueprintRow, kg: number | null | undefined, reps: string): void {
      if (kg != null) was.set(key(entry, row), { block: -1, kg, reps, small: smallestStepKg(entry) / kg > smallLoadStepShare(entry), week: 0 })
    },
    /** `block` from 0, `w` 1 to 3, `written` the sheet's range. Null where the lift carries no weight. */
    at(entry: ExerciseEntry, row: BlueprintRow, block: number, w: number, written: string, ceiling: number): SheetLoad | null {
      const week = block * 3 + w - 1, id = key(entry, row), again = made.get(`${id}|${week}`)
      if (again) return again
      const held = holds(entry), carry = entry.prescription_type === 'distance_load', step = smallestStepKg(entry)
      const priced = (at: number, reps: string, times = 1) => prescribeLoad(entry, profile, { targetRpeLabel: effortLabel(row, (at % 3) + 1, ceiling), repRangeLabel: reps, quietTableCeiling: true, share: shareAt(at, held) * times }).starting_weight_kg
      const end = block * 3 + 2, goal = priced(end, written)
      if (goal == null) return null
      const before = was.get(id), small = carry || (before?.block === block ? before.small : step / Math.max(goal, 1) > smallLoadStepShare(entry))
      let kg: number, reps = written
      if (before?.block === block && small) { kg = before.kg; reps = before.reps }
      else if (small) {
        kg = goal
        if (before && kg > before.kg) kg = Math.min(kg, Math.max(before.kg + step * Math.max(1, block - before.block), roundDownToPlate(before.kg * LONG_CLIMB, loadingMode(entry))))
        else if (before) {
          // (A carry has its distance; a lift held at the estimate keeps its range and waits for his log.)
          const more = carry || held || !written.includes('-') ? undefined : REP_LADDER.find(x => top(x) > top(before.reps) && top(x) > top(written) - 1), next = before.kg + step
          const fits = !held && next <= (priced(end, carry ? written : REP_LADDER[0], LONG_STEP) ?? 0)
          if (fits && (!more || carry)) { kg = next; reps = carry ? written : written === before.reps && top(written) > 12 ? '10-12' : written }
          else { kg = before.kg; reps = more ?? (top(before.reps) > top(written) ? before.reps : written) }
        }
      } else {
        kg = priced(week, written)!
        if (before) kg = Math.max(before.kg, Math.min(kg, before.kg + Math.max(unverifiedRampStepKg(entry), printedWeeklyStepKg(entry, categorize(entry), before.kg)) * Math.max(1, block - before.block)))
      }
      was.set(id, { block, kg, reps, small, week })
      const same = before?.block === block && before.kg === kg
      const out = { kg, small, reps: carry ? reps : small ? raiseReps(reps, w - 1) : same ? raiseReps(reps, 1) : reps }
      made.set(`${id}|${week}`, out)
      return out
    },
  }
}
