import type { MesocycleWeek } from './types'

// WHAT THE MAIN LIFTS ACTUALLY DO THIS WEEK (P1, 20 Dec 2026). The week note used to say "Load goes up this week on the
// main lifts" from the week's NUMBER alone, so a block whose main lifts sat on the empty bar (a beginner's testing
// block) or at the kit's top said it anyway. The note now asks the weights: this compares each main lift (the day's
// tier-1 lift, by the load on the body) with the same lift the week before, by its heaviest printed figure.
//
// 'up'   any main lift is heavier than the week before
// 'reps' none heavier, and a main lift's top rep target climbed (or a timed one's)
// 'same' none heavier and no rep target climbed
// null   nothing to compare (no main lift in both weeks)

type Week = Pick<MesocycleWeek, 'days'>

const topRep = (reps: string | undefined): number | null => {
  const nums = String(reps ?? '').match(/\d+(\.\d+)?/g)
  return nums && nums.length ? Number(nums[nums.length - 1]) : null
}

function mainLifts(week: Week, tiers: (t: string | undefined) => boolean = t => t === 'tier_1_primary'): Map<string, { kg: number; top: number | null }> {
  const out = new Map<string, { kg: number; top: number | null }>()
  for (const d of week.days ?? []) for (const e of d.exercises ?? []) {
    if (!tiers(e.tier)) continue
    // The load on the body: the printed weight, else a belt's added weight, else less machine assistance is more load,
    // else bodyweight alone (0), so a chin-up main lift whose reps climb is "reps", and one that takes a belt is "up".
    const kg = e.suggested_load_kg ?? e.suggested_added_load_kg ?? (e.suggested_assistance_kg != null ? -e.suggested_assistance_kg : 0)
    const prev = out.get(e.name)
    const top = topRep(e.reps)
    out.set(e.name, { kg: Math.max(prev?.kg ?? -Infinity, kg), top: Math.max(prev?.top ?? -Infinity, top ?? -Infinity) })
  }
  for (const v of out.values()) if (!Number.isFinite(v.top as number)) v.top = null
  return out
}

export function mainLiftWeekChange(before: Week | undefined, week: Week): 'up' | 'reps' | 'same' | null {
  if (!before) return null
  const tier1 = changeAmong(mainLifts(before), mainLifts(week))
  if (tier1) return tier1
  // A week whose injuries left no tier-1 lift (a knee, a shoulder and a back together) still prints "the main lifts":
  // they are then the week's working lifts, every one but the warm-up.
  const working = (t: string | undefined) => t !== 'tier_0_primer'
  return changeAmong(mainLifts(before, working), mainLifts(week, working))
}

function changeAmong(a: Map<string, { kg: number; top: number | null }>, b: Map<string, { kg: number; top: number | null }>): 'up' | 'reps' | 'same' | null {
  let compared = 0, repsUp = false
  for (const [name, now] of b) {
    const was = a.get(name)
    if (!was) continue
    compared++
    if (now.kg > was.kg + 0.01) return 'up'
    if (now.top != null && was.top != null && now.top > was.top) repsUp = true
  }
  if (compared === 0) return null
  return repsUp ? 'reps' : 'same'
}

// THE SENTENCES. The week note's last sentence (week-note.ts reads it) says what THIS week does differently; each is one
// sentence with no internal full stop. The two "load" sentences are the generator's own; the others say what the main
// lifts really do when no weight moved. A loadless week's sentences ("the work goes up ... more reps") are about
// bodyweight work and are never replaced here: they hold no main lift with a weight, so there is nothing to compare.
export const LOAD_UP_FIRST = 'Load goes up this week on the main lifts — more weight than last week.'
export const LOAD_UP_AGAIN = 'Load goes up again this week — the heaviest working sets of the block before the deload.'
const HOLD_REPS_FIRST = 'Weight holds on the main lifts this week — reps climb instead, and that is the progression until the weight moves.'
const HOLD_REPS_AGAIN = 'Weight still holds on the main lifts — reps climb again, the hardest working sets of the block before the deload.'
const HOLD_SAME_FIRST = "The main lifts repeat last week's weight and reps — make every rep smoother than last time."
const HOLD_SAME_AGAIN = 'The main lifts hold their weight and reps again — own them before the deload.'

/** Every sentence the generator writes for a loading week after the first that this module may replace. */
const REPLACEABLE = [
  'Load goes up this week on the main lifts — same rep target, more weight than last week.',
  LOAD_UP_FIRST, LOAD_UP_AGAIN,
  'Weight holds flat by design — reps climb this week. That IS the progression for this goal, not a missing one.',
  'Weight still holds flat, reps climb again — building work capacity before the next block changes the stimulus.',
]
const REPS_BY_DESIGN = REPLACEABLE.slice(3)

/**
 * The week's coach note with its progression sentence made true to the weights. `first` is week 2 of a block (the first
 * week that can differ from the baseline), else a later loading week. A note holding none of the replaceable sentences,
 * or a week with nothing to compare (`change` null), comes back unchanged.
 */
export function truthfulCoachNote(note: string, first: boolean, change: 'up' | 'reps' | 'same' | null): string {
  if (!change) return note
  const current = REPLACEABLE.find(s => note.includes(s))
  if (!current) return note
  let next: string
  if (change === 'up') next = first ? LOAD_UP_FIRST : LOAD_UP_AGAIN
  // A goal that climbs by reps already says so in its own words ("by design"), and they are true when only reps moved.
  else if (change === 'reps') next = REPS_BY_DESIGN.includes(current) ? current : (first ? HOLD_REPS_FIRST : HOLD_REPS_AGAIN)
  else next = first ? HOLD_SAME_FIRST : HOLD_SAME_AGAIN
  return next === current ? note : note.replace(current, next)
}
