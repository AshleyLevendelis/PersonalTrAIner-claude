// ---------------------------------------------------------------------------
// A NO-KIT SESSION, DESIGNED BY THE APP (Builder E15, 10 Dec 2026, his live report).
//
// "Give me a workout that I can do at home or in the hotel room" got, from the coach, Burpees for 10 minutes FIRST, then
// Push-Ups, Bulgarian Split Squats and a Plank: conditioning before strength, and minutes of continuous burpees. The
// model wrote the session. Now the app does, the coach explains it in a line or two, and the card carries it.
//
// CSCS basis (mine, recorded in BACKLOG 10 Dec 2026):
//   - ORDER: a short general warm-up, then the strength work with the DAY'S MAIN PATTERN FIRST (the most demanding,
//     highest-skill work goes when fresh: NSCA exercise order), then trunk, then an OPTIONAL conditioning finisher.
//     Conditioning before strength degrades the strength work's quality; it never goes first.
//   - SPECIFICITY TO THE DAY IT STANDS IN FOR: a no-kit session that replaces Push & Press keeps pressing (push-up, pike
//     push-up for the overhead pattern), one that replaces a pull or hinge day keeps those patterns, so the week's
//     balance survives the swap. With no plan day to follow: squat, push, pull, hinge.
//   - DOSE: bodyweight moves are progressed by reps and by the harder variation, not by load, so 3 sets of 10-15
//     (8-12 and the easier variation for a beginner; time holds 30-45 s). The app's rep ceiling caps only lifts whose
//     resistance can be raised; bodyweight alone is not capped (coach-read-of-plans, 18 Nov 2026).
//   - FINISHER AS INTERVALS: 4 x 30 s on / 30 s off (3 x 20 s / 40 s off for a beginner, 5 x 40 s / 20 s for advanced).
//     Ten continuous minutes of burpees is a technique-degrading grind, not conditioning anyone would prescribe.
//     Never under 25 minutes: the strength work comes first and a short session has no room for it.
//   - THE HARD STOPS STILL HOLD: each move is checked with the swap route's own swapHardStop (injuries, a running
//     ease-off, pregnancy, his never-again list); a blocked move takes the next on its list, never a wider family.
// Pure: the caller hands in the day it stands in for and the check.
// ---------------------------------------------------------------------------
import { getExerciseEntry, type ExerciseEntry, type MovementPattern } from './exercise-db'
import type { OwnWorkoutItemArg } from './own-workout-offer'

type Slot = 'push' | 'vpush' | 'pull' | 'squat' | 'hinge'
export type Level = 'beginner' | 'novice' | 'intermediate' | 'advanced'

/** What a planned exercise's pattern asks for in a room with no kit. */
const SLOT_OF: Partial<Record<MovementPattern | string, Slot>> = {
  horizontal_push: 'push', vertical_push: 'vpush', isolation_tricep: 'push', isolation_chest: 'push',
  horizontal_pull: 'pull', vertical_pull: 'pull', isolation_bicep: 'pull', isolation_rear_delt: 'pull',
  knee_dominant: 'squat', single_leg: 'squat', isolation_quad: 'squat',
  hip_hinge: 'hinge', isolation_hamstring: 'hinge', isolation_glute: 'hinge',
}

/** Each slot's moves, the best first; a beginner starts at the easier end. */
const MOVES: Record<Slot, { beginner: string[]; rest: string[]; advanced?: string[] }> = {
  push: { beginner: ['Incline Push-Ups', 'Knee Push-Ups', 'Wall Push-Ups'], rest: ['Push-Ups', 'Decline Push-Ups', 'Close-Grip Push-Ups', 'Incline Push-Ups'], advanced: ['Decline Push-Ups', 'Archer Push-Ups', 'Push-Ups'] },
  vpush: { beginner: ['Pike Push-Ups (Hands Raised)', 'Incline Push-Ups', 'Wall Push-Ups'], rest: ['Pike Push-Ups', 'Decline Push-Ups', 'Push-Ups'] },
  pull: { beginner: ['Towel Row', 'Prone Y-T Raises'], rest: ['Towel Row', 'Table Row', 'Prone Y-T Raises'] },
  squat: { beginner: ['Box Squat (Bodyweight)', 'Air Squat'], rest: ['Split Squat (Bodyweight)', 'Reverse Lunge (Bodyweight)', 'Tempo Air Squat', 'Air Squat'], advanced: ['Pistol Squat Progression', 'Split Squat (Bodyweight)', 'Reverse Lunge (Bodyweight)'] },
  hinge: { beginner: ['Glute Bridge', 'Bodyweight Good Morning'], rest: ['Single-Leg RDL (Bodyweight)', 'Single-Leg Glute Bridge', 'Glute Bridge'], advanced: ['Single-Leg RDL (Bodyweight)', 'Sliding Leg Curl', 'Single-Leg Glute Bridge'] },
}
const CORE = { beginner: ['Dead Bug', 'Plank', 'Bird Dog'], rest: ['Plank', 'Dead Bug', 'Side Plank'], advanced: ['Hollow Body Hold', 'Plank', 'Side Plank'] }
const FINISHERS = ['Burpees', 'Mountain Climbers', 'High Knees', 'Shadow Boxing']
/** Away from a gym with no jumping asked for (workout-designer.ts QUIET_CARDIO): the finisher never lands. */
const QUIET_FINISHERS = ['Shadow Boxing', 'Mountain Climbers']
const EACH_SIDE = new Set(['Split Squat (Bodyweight)', 'Reverse Lunge (Bodyweight)', 'Single-Leg RDL (Bodyweight)', 'Single-Leg Glute Bridge', 'Pistol Squat Progression', 'Archer Push-Ups'])

export interface NoKitSession {
  name: string
  items: OwnWorkoutItemArg[]
  /** Said on the card under the session: the finisher's work and rest, and why the order. */
  notes: string[]
  /** About how long, worked out from the session itself. */
  minutes: number
}

export function designNoKitSession(input: {
  /** The plan session it stands in for, in order (its exercises' names), or null on a day with none. */
  planned: { focus: string; exercises: readonly string[] } | null
  /** Minutes he has; none said, 30. */
  minutes?: number | null
  level: Level
  /** The swap route's hard stop for a move (swapHardStop), or null when it may go in. */
  stop: (entry: ExerciseEntry) => string | null
  /** Away from a gym, no jumping asked for: a finisher that never leaves the floor. */
  quiet?: boolean
}): NoKitSession {
  const minutes = Math.max(15, Math.min(60, Math.round(input.minutes ?? 30)))
  const lvl = input.level === 'beginner' ? 'beginner' : input.level === 'advanced' ? 'advanced' : 'rest'
  const allowed = (name: string) => { const e = getExerciseEntry(name); return !!e && !input.stop(e) }
  const pick = (list: { beginner: string[]; rest: string[]; advanced?: string[] }, taken: Set<string>) => {
    const order = lvl === 'beginner' ? list.beginner : lvl === 'advanced' ? (list.advanced ?? list.rest) : list.rest
    return [...order, ...list.rest, ...list.beginner].find(n => !taken.has(n) && allowed(n)) ?? null
  }

  // THE DAY'S PATTERNS, IN ITS OWN ORDER (its main lift first): what this session stands in for.
  const fromPlan: Slot[] = []
  for (const n of input.planned?.exercises ?? []) {
    const e = getExerciseEntry(n)
    if (!e || e.mechanics_tier === 'primer' || e.mechanics_tier === 'cardio') continue
    const slot = SLOT_OF[e.movement_pattern]
    if (slot && !fromPlan.includes(slot)) fromPlan.push(slot)
  }
  const slots: Slot[] = fromPlan.length > 0 ? fromPlan : ['squat', 'push', 'pull', 'hinge']
  const strengthCount = minutes <= 20 ? 2 : minutes < 40 ? 3 : 4
  // Fewer patterns than slots: the main pattern again, as its next variation (a push day stays a push day).
  const want: Slot[] = slots.slice(0, strengthCount)
  while (want.length < strengthCount) want.push(slots[want.length % Math.min(2, slots.length)])

  const taken = new Set<string>()
  const sets = lvl === 'beginner' && minutes <= 20 ? 2 : 3
  const reps = lvl === 'beginner' ? '8-12' : '10-15'
  const items: OwnWorkoutItemArg[] = [{ cardio: 'Warm-up: march, arm circles, leg swings', minutes: minutes <= 20 ? 3 : 4 }]
  for (const slot of want) {
    const name = pick(MOVES[slot], taken)
    if (!name) continue
    taken.add(name)
    const e = getExerciseEntry(name)!
    const dose = e.prescription_type === 'time' ? (lvl === 'beginner' ? '30s' : '45s') : EACH_SIDE.has(name) ? `${reps} each side` : reps
    items.push({ exercise: name, sets, reps: dose })
  }
  const core = pick(CORE, taken)
  if (core) { taken.add(core); items.push({ exercise: core, sets: lvl === 'beginner' ? 2 : 3, reps: getExerciseEntry(core)?.prescription_type === 'time' ? (lvl === 'beginner' ? '20s' : lvl === 'advanced' ? '45s' : '30s') : reps }) }

  const notes: string[] = []
  // THE FINISHER LAST, AS INTERVALS, and only with room for it.
  const finisher = minutes >= 25 ? (input.quiet ? QUIET_FINISHERS : FINISHERS).find(allowed) : undefined
  if (finisher) {
    const f = lvl === 'beginner' ? { rounds: 3, on: 20, off: 40 } : lvl === 'advanced' ? { rounds: 5, on: 40, off: 20 } : { rounds: 4, on: 30, off: 30 }
    items.push({ exercise: finisher, sets: f.rounds, reps: `${f.on}s` })
    notes.push(`${finisher}: ${f.on} seconds on, ${f.off} off, ${f.rounds} rounds, to finish. Skip it if you're short on time.`)
  }
  // About 1.5 minutes a set with its rest; the finisher its own rounds.
  const estimate = () => (items[0].minutes ?? 4) + items.slice(1).reduce((a, i) => a + (i.exercise === finisher ? (i.sets ?? 0) : (i.sets ?? 3) * 1.5), 0)
  // THE MINUTES HE HAS ARE A CEILING (his live report, 18 Dec 2026: asked for 30, the card said 39). Over it, what goes
  // first is what a coach cuts first: the finisher (optional by design), then a set off the trunk work. The strength
  // work is never touched: those two always bring it under from 15 minutes up (test:home-workout prices every level,
  // day and length 15-60), so no further step exists to cut a set or a move.
  if (estimate() > minutes && finisher) {
    items.splice(items.findIndex(i => i.exercise === finisher), 1)
    notes.length = 0
  }
  const coreItem = core ? items.find(i => i.exercise === core) : undefined
  if (estimate() > minutes && coreItem && (coreItem.sets ?? 3) > 2) coreItem.sets = 2
  const est = Math.round(estimate())
  const focus = input.planned?.focus?.trim()
  return { name: focus ? `${focus}, no kit` : 'No-kit workout', items, notes, minutes: est }
}
