// THE WEIGHTS AND REPS OF A BLUEPRINT PLAN, WEEK BY WEEK, UNTIL HE LOGS (docs/plans/session-blueprints/blueprints.md (i)).
//
// One rule for every lift: a week's weight is the lift's own estimate at that week's reps and effort, times a share that climbs through the
// plan from the testing week's discount to a tenth over the estimate. Every lift of a person is on the same share in the same week, so a
// lift that arrives in block 3 agrees with the ones already there, and there is nothing to carry, catch up or repair.
//
// WHERE ONE STEP IS TOO BIG FOR A WEEK (a 2 kg dumbbell, a pin on a light stack) the weight holds for the block and the next block takes the next real
// weight when its price is near. THE RANGE IS THE SHEET'S IN EVERY WEEK (2 Jan 2027): the reps climb inside it on his card, and nothing here moves its ends.
import type { UserProfile } from './types'
import { getFlaggedJoints } from './exercise-plan'
import { getExerciseEntry, type ExerciseEntry } from './exercise-db'
import type { BlueprintRow } from './blueprint-week'
import { effortLabel } from './blueprint-plan'
import { knownLevelOf } from './training-level'
import { categorize, effectiveLoadingCeilingKg, loadingMode, prescribeLoad, printedWeeklyStepKg, roundDownToPlate, smallestStepKg, smallLoadStepShare, startsHeldBack, testingWeekFactor, unverifiedRampStepKg } from './load-prescription'
import { climbsSlowly } from './guessed-climb'
import { CLIMB, ADVANCED_GAP, NEXT_STEP, PRICES, WEEKLY_MOST } from './session-blueprints'

interface Standing { block: number; kg: number; small: boolean; /** Blocks it has stood at this weight. */ still: number }
export interface SheetLoad { kg: number; reps: string; small: boolean; /** The weight and reps without the advanced climb, where that is what raised them. */ from?: { kg: number; reps: string } }

/** Who the advanced climb is for: the level known, under 60, and nothing that holds the plan back for this lift (a health tick, a pregnancy, a sore joint, anything not read). */
export const climbsToOwnPrice = (e: ExerciseEntry, profile: UserProfile, holds: boolean): boolean =>
  knownLevelOf(profile) === 'advanced' && Number(profile.age) < 60 && !holds && !startsHeldBack(e, profile)
/** How much of the gap is closed in a block (0 = the first): a half, three quarters, seven eighths. */
const gapClosed = (block: number): number => 1 - ADVANCED_GAP ** block

export function sheetLoads(profile: UserProfile, holds: (e: ExerciseEntry) => boolean, logged: (name: string) => boolean = () => false) {
  const was = new Map<string, Standing>(), made = new Map<string, SheetLoad>()
  // (From 75, or with a health tick, every lift goes up one real step a block: guessed-climb.ts's rule, kept here so its pass finds nothing to take off.)
  const first = testingWeekFactor(profile), slow = climbsSlowly(profile)
  const flagged = new Set(getFlaggedJoints(profile.injuries ?? []))
  const topFor = (e: ExerciseEntry) => (!holds(e) ? CLIMB.top : Math.min(1, first * ((e.loads_joints ?? []).some(j => flagged.has(j)) ? CLIMB.joint : CLIMB.held)))
  const shareAt = (week: number, last: number) => first + (last - first) * (week / 11) ** (last === CLIMB.top ? CLIMB.curve : 1)
  const key = (e: ExerciseEntry, row: BlueprintRow) => `${e.name}|${row.tier}`
  /**
   * HALF THE GAP AT EACH NEW BLOCK. The gap is from what block 1 came to (its last week's share) to his own row's price, both read at this block's reps and effort, so a
   * lift that arrives late stands where it would have. Rounded down, never under the ordinary forecast (null then), never over his own price.
   */
  const towardOwn = (entry: ExerciseEntry, row: BlueprintRow, block: number, w: number, reps: string, ceiling: number): number | null => {
    const at = (share: number, ownLevel: boolean) => prescribeLoad(entry, profile, { targetRpeLabel: effortLabel(row, w, ceiling), repRangeLabel: reps, quietTableCeiling: true, share, ownLevel }).starting_weight_kg
    const own = at(1, true), was = at(shareAt(2, CLIMB.top), false)
    if (own == null || was == null || own <= was) return null
    return Math.min(own, roundDownToPlate(was + (own - was) * gapClosed(block), loadingMode(entry)), effectiveLoadingCeilingKg(entry, categorize(entry), profile), PRICES[entry.name]?.most ?? Infinity)
  }
  const stood = new Map<string, { block: number; kg: number }>()
  const climbed = (entry: ExerciseEntry, row: BlueprintRow, block: number, w: number, written: string, ceiling: number, plain: SheetLoad | null): SheetLoad | null => {
    if (!plain || block === 0 || logged(entry.name) || !climbsToOwnPrice(entry, profile, holds(entry))) return plain
    const end = towardOwn(entry, row, block, 3, written, ceiling)
    if (end == null) return plain
    const small = entry.prescription_type === 'distance_load' || smallestStepKg(entry, end) / end > smallLoadStepShare(entry)
    const given = small ? end : towardOwn(entry, row, block, w, written, ceiling)!
    const id = key(entry, row), before = stood.get(id)
    if (given <= plain.kg && !(before && before.kg >= plain.kg)) return plain
    // (Never under its own last block.)
    const kg = before?.block === block && small ? before.kg : Math.max(given, small ? before?.kg ?? 0 : 0)
    if (kg < plain.kg) return plain
    stood.set(id, { block, kg })
    return { kg, small, reps: plain.reps, from: { kg: plain.kg, reps: plain.reps } }
  }
  const sheet = {
    /** What the testing week printed (the engine's own price); the block's own weight is chosen in week 2, one step on at most. */
    note(entry: ExerciseEntry, row: BlueprintRow, kg: number | null | undefined): void {
      if (kg != null) was.set(key(entry, row), { block: -1, kg, small: smallestStepKg(entry, kg) / kg > smallLoadStepShare(entry), still: 0 })
    },
    /** `block` from 0, `w` 1 to 3, `written` the sheet's range. Null where the lift carries no weight. */
    at(entry: ExerciseEntry, row: BlueprintRow, block: number, w: number, written: string, ceiling: number): SheetLoad | null {
      const week = block * 3 + w - 1, id = key(entry, row), again = made.get(`${id}|${week}`)
      if (again) return again
      const held = holds(entry), last = topFor(entry), carry = entry.prescription_type === 'distance_load'
      const priced = (at: number, reps: string, times = 1) => prescribeLoad(entry, profile, { targetRpeLabel: effortLabel(row, (at % 3) + 1, ceiling), repRangeLabel: reps, quietTableCeiling: true, share: shareAt(at, last) * times }).starting_weight_kg
      const end = block * 3 + 2, goal = priced(end, written)
      if (goal == null) return null
      const before = was.get(id), step = smallestStepKg(entry, before?.kg ?? goal), small = carry || slow || (before?.block === block ? before.small : step / Math.max(goal, 1) > smallLoadStepShare(entry))
      let kg: number
      if (before?.block === block && small) kg = before.kg
      else if (small) {
        kg = goal
        // ONE REAL STEP A BLOCK (two for a lift last done two blocks ago), never a jump to the price.
        if (before && kg > before.kg) kg = Math.min(kg, before.kg + step * (slow ? 1 : Math.max(1, block - before.block)))
        else if (before) {
          // The next real weight is taken where it is near its price, and a little further off for a lift that stood there all last block. (A lift held at the estimate waits for his log.)
          const next = before.kg + step, over = before.still ? NEXT_STEP.later : NEXT_STEP.soon
          kg = !held && next <= (priced(end, written, carry ? over : over * (1 - step / 2 / next)) ?? 0) + 1e-9 ? next : before.kg
        }
      } else {
        kg = priced(week, written)!
        if (before) kg = Math.max(before.kg, Math.min(kg, roundDownToPlate(before.kg + Math.min(Math.max(unverifiedRampStepKg(entry, before.kg), printedWeeklyStepKg(entry, categorize(entry), before.kg)), Math.max(step, before.kg * WEEKLY_MOST)) * Math.max(1, block - before.block), loadingMode(entry))))
      }
      kg = Math.min(kg, effectiveLoadingCeilingKg(entry, categorize(entry), profile), PRICES[entry.name]?.most ?? Infinity)
      was.set(id, { block, kg, small, still: before?.block === block ? before.still : before?.kg === kg ? before.still + 1 : 0 })
      const out = { kg, small, reps: written }
      made.set(`${id}|${week}`, out)
      return out
    },
  }
  return { note: sheet.note, at: (...[entry, row, block, w, written, ceiling]: Parameters<typeof sheet.at>) => climbed(entry, row, block, w, written, ceiling, sheet.at(entry, row, block, w, written, ceiling)) }
}
