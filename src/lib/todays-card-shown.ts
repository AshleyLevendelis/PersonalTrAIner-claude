// ---------------------------------------------------------------------------
// THE ROWS TODAY'S CARD SHOWED (the lead's review of ba1b745, MUST 2): the coach's "planned weight" is the weight his
// Exercise tab row showed, never the printed plan's figure standing in for it. TodayPanel writes its rows here once its
// card weights are read (todaysCardWeights, then liveRowExercise on each row); the coach reads them for that person and
// that date only. Nothing written: the coach is told the card's weights were not read and gives no planned weight.
// This phone, this visit: nothing is stored.
// ---------------------------------------------------------------------------
import type { Exercise } from './types'

let shown: { profileId: string; date: string; rows: Exercise[] } | null = null

export function setTodaysCardShown(profileId: string | null | undefined, date: string, rows: Exercise[] | null): void {
  shown = profileId && rows ? { profileId, date, rows } : null
}

/** The rows as his card showed them today, or null when the card has not read its weights for this person and date. */
export function todaysCardShown(profileId: string | null | undefined, date: string): Exercise[] | null {
  return shown && profileId && shown.profileId === profileId && shown.date === date ? shown.rows : null
}
