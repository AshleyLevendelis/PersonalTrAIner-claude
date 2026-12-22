// ---------------------------------------------------------------------------
// THE EXERCISE TAB'S RUNNING BUTTON — design handoff 2c, 10 Oct 2026.
//
// "The label tells you the next action: 'Start session', or during the
// session 'Log set 3 · Bench 80 kg × 6'."
//
// READ OFF THE TICK, NEVER WORKED OUT AGAIN. Which set is next, and what a
// blank box would save, is SetGrid's decision (ramp rows, drops, last time's
// numbers, the prescription's bottom rep). A second derivation here is how the
// button would come to promise one weight and the tick save another. So the
// tick says what it would save on itself (data-next-*), this file turns that
// into words, and the button presses that tick.
// ---------------------------------------------------------------------------
import { LIFT_SHORT_NAME } from './dashboard-data'

export interface NextSet {
  /** "Set 3", "Warm-up 2" — setLabelLong, the tick's own spoken name. */
  set: string
  /** The exercise as the plan names it. */
  name: string
  /** What the tick would save: a number, "BW", or '' when there is no weight to take. */
  weight: string
  /** The weight column's unit: "kg", "kg per hand", "kg (single side)". */
  unit: string
  /** The weight is ADDED to the body (a belt on a pull-up): said "+15 kg". */
  added?: boolean
  /** What the tick would save as reps; '' when it would take none. */
  reps: string
  /** What that number counts: a hold's seconds and a carry's metres say so (22 Dec 2026: "Suitcase Carry 26 kg × 40"). */
  counts?: 'seconds' | 'meters'
  /** The id of the weight box, for when the weight has to be typed. */
  weightBox: string
  /** The id of the reps box, for when the reps have to be typed. */
  repsBox: string
  /** A working set of the session's work: not a build-up row, not a warm-up drill. */
  working: boolean
}

/**
 * THE TICK THE BUTTON PRESSES: the next set of the exercise marked NOW where its card is open, else the first set still
 * to log in the list. QA walk, 10 Nov 2026: with Seated Machine Row marked "NOW" and its set 1 ticked, the button read
 * "Log set 1 · Chin-Ups × 10" (the first open card in the list) and one tap saved a Chin-Up set never done. One
 * function for the label and the press, so the button can only ever press the tick it names.
 */
export function nextSetTick(root: ParentNode): HTMLElement | null {
  const now = root.querySelector<HTMLElement>('[data-exercise-now]')
  return (now && openTickAfterLastLogged(now)) ?? openTickAfterLastLogged(root)
}

/**
 * FOLLOW WHAT HE IS DOING, NOT THE FIRST GAP (Marcus, 15 Nov 2026): the button still said "Log warm-up 1 · Bench 20 kg ×
 * 8" after he had logged his working sets, because a warm-up he skipped was the first open row. The next set is the
 * first open one AFTER the last he logged; with none logged yet (or nothing open after it), the first open one. A set
 * he skipped is still there to tap by hand.
 */
function openTickAfterLastLogged(scope: ParentNode): HTMLElement | null {
  const ticks = [...scope.querySelectorAll<HTMLElement>('[data-set-tick]')]
  let last = -1
  ticks.forEach((t, i) => { if (t.dataset.setTick === 'saved') last = i })
  return ticks.slice(last + 1).find(t => t.dataset.nextSet !== undefined)
    ?? scope.querySelector<HTMLElement>('[data-next-set]')
}

/** The set the running button would log (nextSetTick), or null when no open row has one. */
export function readNextSet(root: ParentNode): NextSet | null {
  const tick = nextSetTick(root)
  if (!tick) return null
  const name = tick.closest<HTMLElement>('[data-exercise-name]')?.dataset.exerciseName ?? ''
  return {
    set: tick.dataset.nextSet ?? '',
    name,
    weight: tick.dataset.nextWeight ?? '',
    unit: tick.dataset.nextUnit ?? 'kg',
    added: tick.dataset.nextAdded === '1',
    reps: tick.dataset.nextReps ?? '',
    ...(tick.dataset.nextCounts === 'seconds' || tick.dataset.nextCounts === 'meters' ? { counts: tick.dataset.nextCounts } : {}),
    weightBox: tick.dataset.nextWeightBox ?? '',
    repsBox: tick.dataset.nextRepsBox ?? '',
    working: /^set/i.test(tick.dataset.nextSet ?? '') && !tick.closest('[data-movement-prep]'),
  }
}

/** Whether one tap can log it, or the weight has to be typed first. */
export function needsWeight(next: NextSet): boolean {
  return next.weight === ''
}

/**
 * Whether the reps have to be typed first (whole-app QA walk, 7 Nov 2026): an added warm-up has no prescribed reps,
 * so "Log warm-up 1 · Seated Machine Row 20 kg" pressed a tick that refused with "Enter reps to log this set". The
 * reps the tick would take come from the same expression the save uses, so empty here is exactly a refusal there.
 */
export function needsReps(next: NextSet): boolean {
  return next.reps === ''
}

/**
 * "Log set 3 · Bench 80 kg × 6", "Log warm-up 1 · Squat 40 kg × 5",
 * "Log set 1 · Side Plank · 30 seconds", "Log set 2 · Pull-ups × 8", "Log set 2 · Pull-ups +15 kg × 8", or "Set 1 · Goblet squat: type the weight".
 *
 * THE UNIT IS THE COLUMN'S, never a bare "kg" pasted on: 14 per hand printed
 * as "14 kg" reads as a total, the single-implement defect this app has
 * already shipped once.
 */
export function nextSetLabel(next: NextSet): string {
  const { head, tail } = nextSetParts(next)
  return head + tail
}

/**
 * The label in two halves: the lift (which may be cut short on a narrow phone) and the numbers (which never are).
 * Whole-app QA walk, 7 Nov 2026: "Log set 1 · Single-Leg Romanian Deadlift 12 kg per hand × 8" was cut to
 * "...Deadlift 12 kg per h…" at 390px, so the button hid the very reps it was about to save.
 */
export function nextSetParts(next: NextSet): { head: string; tail: string } {
  const what = next.set ? next.set[0].toLowerCase() + next.set.slice(1) : 'set'
  const lift = LIFT_SHORT_NAME[next.name] ?? next.name
  if (needsWeight(next)) return { head: `${next.set || 'Set'} · ${lift}`, tail: ': type the weight' }
  if (needsReps(next)) return { head: `${next.set || 'Set'} · ${lift}`, tail: `: type the ${next.counts === 'meters' ? 'metres' : next.counts ?? 'reps'}` }
  // NO LOAD SAID FOR A BODYWEIGHT SET: "BW", or a 0 the box saves for a move
  // that carries nothing ("Prone Y-T Raises 0 kg" read like a missing number).
  const load = next.weight === 'BW' || Number(next.weight) === 0 ? '' : ` ${next.added ? '+' : ''}${next.weight} ${next.unit}`
  const one = Number(next.reps) === 1
  const reps = !next.reps ? '' : next.counts === 'seconds' ? ` · ${next.reps} ${one ? 'second' : 'seconds'}` : next.counts === 'meters' ? ` · ${next.reps} ${one ? 'metre' : 'metres'}` : ` × ${next.reps}`
  return { head: `Log ${what} · ${lift}`, tail: `${load}${reps}` }
}
