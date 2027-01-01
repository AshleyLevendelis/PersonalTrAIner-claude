// ---------------------------------------------------------------------------
// A MISSED DAY SAYS SO, WITH THE COACH'S THREE CHOICES (run 7, 15 Oct 2026, M52).
//
// Sam missed Monday and Tuesday. The strip drew a small warning dot (gone the moment the day was tapped), and
// the day itself showed its planned session exactly like one still to come. The coach, meanwhile, says "it
// didn't happen — run it today, mark it missed, or was it a rest day?". This is the screen's half of the same
// three, decided here so a gate can ask it.
//
// "Do it today" goes through the move resolver every other move uses, so it obeys the same rule: a session
// runs on a day that is free. When today already has its own session the choice becomes the next free day in
// that training week (decided as a CSCS coach: two full sessions stacked in one day is not "catching up", it
// is a worse version of both). With no free day left, it says so and offers nothing it cannot do.
// ---------------------------------------------------------------------------
import { clearedMarkLine, dayChangeCost, planDayChange, type DayMark, sessionForDate, resolveMoveTarget, type DayChange, type MoveWrite, type SessionMove } from './session-move'
import type { WorkoutDay } from './types'
import type { TrainingWeekDay } from '@/hooks/useTrainingWeek'

export type MissedRunIt =
  | { kind: 'move'; date: string; dayName: string; isToday: boolean; remapFrom?: string }
  | { kind: 'none'; message: string }

export interface MissedDayView {
  /** Today is busy: the swap that puts it on today anyway, or null when today is free (runIt) or already trained. */
  swapToday: { rows: { writes: MoveWrite[]; clears: DayMark | null }; note: string; done: string } | null
  /** The sentence at the top of the day. */
  lead: string
  runIt: MissedRunIt
  /** "Mark it missed" is offered only until she has said it. */
  canMark: boolean
}

/** Where the other session goes, and what that costs, in one line under the button. */
export function swapNote(change: Extract<DayChange, { ok: true }>, today: string, plan: WorkoutDay[], moves: SessionMove[]): string {
  const d = change.displaced
  const mark = clearedMarkLine(change.clears, change.toDate === today ? 'Today' : change.toDayName)
  if (!d) return mark ?? ''
  const goes = d.date ? `${d.focus} moves to ${d.date === today ? 'today' : d.dayName}.` : `There's no free day left for ${d.focus} this week, so it sits out.`
  const cost = dayChangeCost(change, x => sessionForDate({ date: x, plan, moves }).day?.focus ?? null)
  return cost ? `${goes} ${cost}` : goes
}

export function missedDayView(input: {
  cell: TrainingWeekDay
  today: string
  plan: WorkoutDay[]
  weekOf: (date: string) => number
  moves: SessionMove[]
  /** Dates with training already logged; today's sets keep today as it is. */
  trainedOn?: (date: string) => boolean
  markOn?: (date: string) => DayMark | null
}): MissedDayView | null {
  const { cell, today, plan, weekOf, moves, trainedOn, markOn } = input
  if (cell.state !== 'missed') return null
  const what = cell.session?.focus ? `${cell.dayName}'s ${cell.session.focus}` : `${cell.dayName}'s session`
  const lead = cell.markedMissed ? `You marked ${what} as missed.` : `${what} didn't happen.`
  const r = resolveMoveTarget({ fromDate: cell.date, requestedDate: today, todayDate: today, plan, weekOf, existing: moves })
  const runIt: MissedRunIt = r.ok
    ? { kind: 'move', date: r.date, dayName: r.dayName, isToday: r.date === today, remapFrom: r.remapFrom }
    // Waiting for a GP the card says only that it was missed: the message above it says why he is on walks.
    : { kind: 'none', message: r.reason === 'waiting_for_gp' ? '' : r.message }
  // DO IT TODAY, WHATEVER TODAY HOLDS (his report, 31 Dec 2026: the card only ever offered Saturday). Today's own session
  // changes day and the card says where, before the tap.
  const change = runIt.kind === 'move' && runIt.isToday ? null : planDayChange({ fromDate: cell.date, toDate: today, todayDate: today, planFor: () => plan, weekOf, existing: moves, trainedOn, markOn })
  const swapToday = change?.ok ? { rows: { writes: change.writes, clears: change.clears }, note: swapNote(change, today, plan, moves), done: `${change.focus} is on today now${change.displaced?.dayName ? `, and ${change.displaced.focus} is on ${change.displaced.dayName}` : ''}.` } : null
  return { lead, runIt, canMark: !cell.markedMissed, swapToday }
}

/** The first button's words: today when today is free, else the day it would actually go to. */
export function runItLabel(runIt: Extract<MissedRunIt, { kind: 'move' }>): string {
  return runIt.isToday ? 'Do it today' : `Do it ${runIt.dayName}`
}
