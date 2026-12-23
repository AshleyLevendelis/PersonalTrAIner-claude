// ---------------------------------------------------------------------------
// The week strip's shared vocabulary.
//
// The strip now exists on TWO tabs as two different things: Home's is a
// RECORD (26px cells, read-only) and Exercise's is a NAVIGATOR (38px, tap a
// day to peek). Only affordance and scale differ — the marks must be
// identical, because a glyph that meant one thing on Home and another on
// Exercise would be worse than having no strip on Home at all.
//
// Extracted here rather than exported from WeekStrip.tsx so neither tab owns
// the other's meaning, and so a new mark cannot be added to one strip alone.
// ---------------------------------------------------------------------------
import type { TrainingWeekDay } from '@/hooks/useTrainingWeek'
import { dayShortOfPlan } from './session-count'

export const GLYPH: Record<TrainingWeekDay['state'], string> = {
  done: '✓',
  partial: '◐',
  due: '●',
  missed: '○',
  rest: '–',
  recovery: '~',
  // A training day that fell before this plan existed. Deliberately the
  // faintest mark in the set: it is not a rest day (the plan didn't choose
  // it) and emphatically not a missed one (nothing was ever owed).
  before_plan: '·',
  // Lifting deliberately swapped for something else, announced at the time.
  // Distinct from every mark above because it is the only one that says work
  // HAPPENED but not this work — an arrow, not an absence.
  swapped: '⇄',
  // A prescribed day rested on purpose. Shares the dash with 'rest' because
  // to a glance both mean "no work here, and that's fine" — the difference
  // between them is history, not status, and it is carried in the label the
  // screen reader gets rather than in a mark nobody could tell apart.
  rest_chosen: '–',
  // Moved to another day this week. An arrow like the swap's, pointing
  // FORWARD rather than both ways: the swap says the work was traded for
  // something else, this says the same work is still coming, later.
  moved: '→',
  // The plan is paused (his "Add a pause", 14 Nov 2026): nothing owed, nothing missed. The pause sign says exactly that.
  paused: '‖',
}

/**
 * Spoken form of each state. The aria-label used to interpolate the raw
 * state name, so a screen reader announced "partial" and would now announce
 * "before_plan" — identifiers, not English.
 */
export const STATE_LABEL: Record<TrainingWeekDay['state'], string> = {
  done: 'done',
  partial: 'partly done',
  due: 'due',
  missed: 'missed',
  rest: 'rest day',
  recovery: 'active recovery',
  before_plan: 'before your plan started',
  swapped: 'swapped for another activity',
  rest_chosen: 'rest day you chose',
  moved: 'moved to another day',
  paused: 'plan paused',
}

/** A swapped day in words, on its own card and in Program: "You did something else instead" only once it is logged. */
export function swappedWords(d: Pick<TrainingWeekDay, 'swapLogged' | 'swapStarted'>): { lead: string; tail: string } {
  if (d.swapStarted) return { lead: 'Swapped for ', tail: ', not finished yet' }
  return d.swapLogged === false ? { lead: 'Swapped for ', tail: ', nothing logged yet' } : { lead: 'You did something else instead: ', tail: '' }
}

/**
 * WHAT A STRIP CELL SAYS OUT LOUD. One function for both strips, so Home and
 * Exercise cannot describe the same day differently.
 *
 * A swapped day names what it was swapped FOR (M14, 9 Oct 2026). The mark is
 * still ⇄ — there is no room in a 26px cell for "Football · 60 min · Hard" —
 * but "swapped for another activity" was all a screen reader ever got, about a
 * day the app knew the whole story of.
 */
export function dayLabel(d: Pick<TrainingWeekDay, 'dayName' | 'state' | 'swappedLine'> & Partial<Pick<TrainingWeekDay, 'session' | 'workingLogs' | 'cardioLogs' | 'swapLogged' | 'swapStarted'>>): string {
  // A SWAP WITH NOTHING LOGGED SAYS SO (22 Dec 2026): it is still to do, and the tally leaves it out.
  if (d.state === 'swapped' && d.swappedLine && d.swapLogged === false) return `${d.dayName}: swapped for ${d.swappedLine}, ${d.swapStarted ? 'not finished yet' : 'nothing logged yet'}`
  if (d.state === 'swapped' && d.swappedLine) return `${d.dayName}: swapped for ${d.swappedLine}`
  // DONE, WITH THE COUNT when it closed short (Ashley, 10 Oct 2026): sets, or rounds ended early (11 Dec 2026).
  const short = d.state === 'done' ? dayShortOfPlan(d.session, d.workingLogs, d.cardioLogs) : null
  return short ? `${d.dayName}: done, ${short}` : `${d.dayName}: ${STATE_LABEL[d.state]}`
}

export const SHORT_DAY: Record<string, string> = {
  Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu',
  Friday: 'Fri', Saturday: 'Sat', Sunday: 'Sun',
}

/**
 * Where the TRAINING week changes inside a Monday-to-Sunday strip: the index of the first day of the new
 * plan week, or -1 when the window holds one plan week (a plan begun on a Monday, or a legacy plan with
 * no mesocycle to ask). A plan begun on any other day changes week on that weekday, so most windows hold
 * a boundary, and seven consecutive days can hold at most one.
 */
export function weekBoundaryIndex(days: TrainingWeekDay[]): number {
  for (let i = 1; i < days.length; i++) {
    const before = days[i - 1].planWeek
    const here = days[i].planWeek
    if (before !== undefined && here !== undefined && before !== here) return i
  }
  return -1
}

/**
 * One plain line saying where the training week changes, for under a strip. Ashley, 6 Oct 2026: "make sure
 * the app knows where one week ends and the other begins" — the strip runs Monday to Sunday and the
 * training week does not, so without this the two read as one thing that quietly changes mid-row.
 * Null when the window holds a single plan week.
 */
export function weekBoundaryNote(days: TrainingWeekDay[], todayDate: string): string | null {
  const i = weekBoundaryIndex(days)
  if (i < 0) return null
  const first = days[i]
  const label = `Week ${first.planWeek}`
  if (first.date > todayDate) return `${label} starts ${first.dayName}`
  if (first.date === todayDate) return `${label} starts today`
  return `${label} began ${first.dayName}`
}
