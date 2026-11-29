/**
 * A HOLD'S BEST IS IN SECONDS (device test, 29 Nov 2026, B10). Progress read
 * "Side Plank · Fri — 40 reps": a timed hold logs its seconds in the set's
 * reps box (SetGrid's hold timer writes them there), and the best is the most
 * "reps" in one set, so the phrasebook printed seconds as reps. The unit comes
 * from the catalogue's own prescription type, the field every screen already
 * reads to label the box "Hold".
 *
 * Kept beside the phrasebook rather than in it: coach-voice is shared with the
 * edge functions and must not import the catalogue.
 */
import { personalBest, type BestReading } from './coach-voice'
import { getExerciseEntry } from './exercise-db'

/** True for a lift whose set is a timed hold (a plank, a dead hang). */
function isTimedHold(exerciseName: string): boolean {
  return getExerciseEntry(exerciseName)?.prescription_type === 'time'
}

/** A personal best with its unit, for a named lift: seconds for a hold, the phrasebook's words otherwise. */
export function bestFor(exerciseName: string, reading: BestReading): string {
  if (reading.kind === 'reps' && isTimedHold(exerciseName)) return `${reading.reps} s`
  return personalBest(reading)
}
