// ---------------------------------------------------------------------------
// TODAY'S SESSION AS DONE (his live report, 4 Dec 2026, 10:59: "Rate todays completed workout"). The coach answered
// "Solid session today, Ashley! You hit a clean PR on the Iso-Lateral Low Row Machine at 50kg ... How did that 50kg low
// row feel to finish on?" with Easy / About right / Hard, though he had already rated the session on its summary. It
// had no view of the session as it was DONE: which lifts were swapped in, which ran over the plan, which were short,
// how long it took, what he rated it, and that his separate cardio session was still to do. Another assistant, given a
// screenshot of his Exercise tab, named all of it.
//
// One block, built from the screens' own readers (the coach-screen-numbers rule): the session summary's counts
// (summaryAsItStands / computeSessionSummary, the card he sees after Finish, read again from the sets as they stand),
// its duration (the card's, else honestSessionMinutes: from his start to his last set, never a chat message's time), its
// personal bests (the card's, in the phrasebook's units), today's card weights (todaysCardWeights' loads, else the
// plan's), his 1-10 (readSessionEffort), today's cardio lines (cardioLine), the phase's own words, the next session
// (nextSessionAfter) and his sports as stored, with a time of day only where he gave one.
//
// FACTS, NOT INSTRUCTIONS: the prompt's own rule says what to do with them. '' when today has no session started.
// ---------------------------------------------------------------------------

import { computeSessionSummary, summaryAsItStands, honestSessionMinutes, filterLoggableSets, isDropRow, type SessionSummary } from './session-derive'
import { isMovementPrepRow, isSeparateSession } from './session-duration'
import { readingFor, type SessionPRHit } from './pr-engine'
import { personalBest } from './coach-voice'
import { effortWord } from './session-feel'
import type { ConcurrentActivity, ExerciseSetLog, WorkoutDay } from './types'

/** The rows a session summary counts: working exercises as planned sets, movement prep kept out of both counts. */
export function summaryRowsOf(workout: WorkoutDay): { planned: { id?: string; name: string; sets: number }[]; prep: { id?: string; name: string; sets: number }[] } {
  return {
    planned: workout.exercises.filter(ex => !isMovementPrepRow(ex)).map(ex => ({ id: ex.id, name: ex.name, sets: ex.sets })),
    prep: workout.exercises.filter(ex => isMovementPrepRow(ex)).map(ex => ({ id: ex.id, name: ex.name, sets: ex.sets })),
  }
}

/** One trained day, as done: its plan, its sets, and what the screens hold about it. */
export interface SessionDone {
  /** Today's session as run, or the last day he trained (moves already resolved by the caller). */
  session: WorkoutDay | null | undefined
  /** That day's set rows. */
  logs: ExerciseSetLog[]
  /** Today: the Exercise tab's status. A past day: 'past'. */
  status: 'idle' | 'running' | 'finished' | 'past'
  startedAtIso: string | null
  /** The finish card saved on this phone (readSessionSummary): today only. */
  card: { summary: SessionSummary; prs: SessionPRHit[] } | null
  /** Today's card's own working weights, by exercise name (todaysCardWeights' loads): today only. */
  cardLoads?: Record<string, number> | null
  /** His 1-10 on the summary (readSessionEffort), null when he did not rate it. */
  effort: number | null
  /** That day's cardio rows, each as the screens word it (cardioLine). */
  cardioToday: string[]
}

export interface SessionReviewInput extends SessionDone {
  /** The week's phase, in the plan's own words. */
  phase: { label: string | null; focus: string | null; deload?: boolean; calibration?: boolean } | null
  /** The last day before today he trained, within the two weeks the chat holds, with its weekday and date. */
  last?: (SessionDone & { when: string }) | null
  /** The next session on the plan after today (nextSessionAfter). */
  next: { dayName: string; focus: string | null; isTomorrow: boolean; lifts?: string[] } | null
  /** His sports and classes, as stored. */
  sports: ConcurrentActivity[] | null | undefined
  /** Today's and tomorrow's weekday names, the app's spelling. */
  todayName: string
  tomorrowName: string
}

function setWords(l: ExerciseSetLog): string {
  const amount = l.unit === 'seconds' ? `${l.reps_completed}s` : l.unit === 'meters' ? `${l.reps_completed}m` : `${l.reps_completed}`
  return l.is_bodyweight || !(l.weight_kg > 0) ? `bw x ${amount}` : `${l.weight_kg}kg x ${amount}`
}

/** "2x 45kg x 10, 2x 50kg x 10": runs of identical sets said once, so a line stays one line. */
function setsWords(rows: ExerciseSetLog[]): string {
  const out: [string, number][] = []
  for (const w of rows.map(setWords)) {
    const last = out[out.length - 1]
    if (last && last[0] === w) last[1]++
    else out.push([w, 1])
  }
  return out.map(([w, n]) => (n > 1 ? `${n}x ${w}` : w)).join(', ')
}

function prescribed(ex: WorkoutDay['exercises'][number], cardLoads: Record<string, number> | null | undefined): string {
  const kg = cardLoads?.[ex.name] ?? (ex.suggested_load_kg != null && ex.suggested_load_kg > 0 ? ex.suggested_load_kg : null)
  return `${ex.sets}x${ex.reps}${kg != null ? ` @ ${kg}kg` : ''}`
}

/** A sport on a given weekday, with its time of day only when he said one ("time of day not given" otherwise). */
function sportsOn(sports: ConcurrentActivity[] | null | undefined, day: string): string[] {
  return (sports ?? [])
    .filter(s => s && typeof s.name === 'string' && Array.isArray(s.days) && s.days.includes(day))
    .map(s => `${s.name}${s.timeOfDay ? ` (${s.timeOfDay})` : ' (time of day not given)'}`)
}

/** True when this day holds a session that was started: a set logged, or (today) Finish tapped. */
function started(d: SessionDone): boolean {
  if (!d.session || d.session.exercises.length === 0) return false
  return d.status === 'finished' || d.logs.some(l => !l.is_warmup && !isDropRow(l))
}

/** One trained day, planned against done, one line an exercise. */
function doneLines(d: SessionDone, today: boolean): string[] {
  const session = d.session as WorkoutDay
  const { planned, prep } = summaryRowsOf(session)
  const working = d.logs.filter(l => !l.is_warmup && !isDropRow(l))
  // THE SUMMARY CARD'S NUMBERS: the saved card read again from the sets as they stand, as the screen shows it.
  const summary = d.card
    ? summaryAsItStands(d.card.summary, d.logs, planned, prep)
    : computeSessionSummary(d.logs, planned, '', '', prep)
  const minutes = d.card
    ? d.card.summary.durationMinutes
    : honestSessionMinutes(null, d.startedAtIso, null, d.logs.map(l => l.completed_at))
  const lines: string[] = []
  const status = d.status === 'finished' ? 'finished' : d.status === 'past' ? 'trained' : 'part-done, not finished yet'
  const time = minutes != null && minutes > 0 ? `${minutes} min from his start to his last set` : 'time not known'
  const rated = d.effort != null ? `HE RATED IT ${d.effort}/10 (${effortWord(d.effort)})` : 'not rated 1-10'
  const extra = summary.extraSets
  lines.push(`- ${status} · ${time} · ${rated} · planned sets ${summary.setsCompleted} of ${summary.setsPrescribed} done${extra > 0 ? `, ${extra} extra` : ''}`)
  for (const ex of session.exercises) {
    if (isMovementPrepRow(ex)) continue
    const rows = filterLoggableSets(d.logs, ex.id ?? ex.name, ex.name)
    const done = rows.length
    const swap = ex.swapped_for ? ` (SWAPPED IN for ${ex.swapped_for})` : ''
    const diff = done > ex.sets ? `${done - ex.sets} EXTRA`
      : done === 0 ? 'NOT DONE'
      : done < ex.sets ? `${ex.sets - done} SHORT`
      : 'as planned'
    lines.push(`- ${ex.name}${swap}: planned ${prescribed(ex, today ? d.cardLoads : null)} · done ${done}${done > 0 ? `: ${setsWords(rows)}` : ''} · ${diff}`)
  }
  for (const e of summary.exercises.filter(e => e.setsPrescribed === 0 && e.setsCompleted > 0)) {
    const rows = working.filter(l => (l.exercise_id ?? l.exercise_name) === e.exerciseId || l.exercise_name === e.exerciseName)
    lines.push(`- ${e.exerciseName} (ADDED, not on the plan): done ${e.setsCompleted}: ${setsWords(rows)}`)
  }
  if (d.card) {
    lines.push(`- Personal bests: ${d.card.prs.length > 0 ? d.card.prs.map(p => `${p.exerciseName} ${personalBest(readingFor(p.result))}`).join('; ') : 'none'}`)
  }
  return lines
}

/** A separate session or conditioning on this day's plan, and whether anything is logged for it. */
function cardioFact(d: SessionDone, today: boolean): string | null {
  const cardio = d.session?.recommendedCardio
  const logged = d.cardioToday.length > 0 ? `logged: ${d.cardioToday.join('; ')}` : today ? 'NOTHING logged yet' : 'nothing logged'
  if (cardio && isSeparateSession(cardio)) return `- A SEPARATE session on ${today ? "today's" : 'that day\'s'} plan: ${cardio.activity}, ${cardio.duration} min at RPE ${cardio.targetRpe}/10 · ${logged}`
  if (cardio) return `- Conditioning after the lifting: ${cardio.activity}, ${cardio.duration} min at RPE ${cardio.targetRpe}/10 · ${logged}`
  if (d.cardioToday.length > 0) return `- Cardio logged: ${d.cardioToday.join('; ')}`
  return null
}

/**
 * HIS SESSIONS AS PLANNED AND AS DONE, sent on every turn (the lead's widening, his words 4 Dec 2026: "any question
 * relating to the user's session"): today's (started or not), the last day he trained, and the next. '' when the app
 * holds none of them.
 */
export function buildSessionReview(i: SessionReviewInput): string {
  const lines: string[] = []
  const session = i.session ?? null
  if (session && session.exercises.length > 0) {
    lines.push(`TODAY (${i.todayName}), ${session.focus ?? 'session'}:`)
    if (started(i)) lines.push(...doneLines(i, true))
    else lines.push('- not started yet (its plan is in the exercise summary)')
    if (i.phase && (i.phase.label || i.phase.focus)) {
      lines.push(`- Phase: ${i.phase.label ?? 'unnamed'}${i.phase.focus ? `. What it is for: ${i.phase.focus}` : ''}${i.phase.deload ? '. A DELOAD week' : ''}${i.phase.calibration ? '. A testing (calibration) week' : ''}`)
    }
  } else if (i.cardioToday.length > 0 || session) {
    lines.push(`TODAY (${i.todayName}): no lifting session on the plan`)
  }
  const todayCardio = session || i.cardioToday.length > 0 ? cardioFact(i, true) : null
  if (todayCardio) lines.push(todayCardio)
  const sportToday = sportsOn(i.sports, i.todayName)
  if (sportToday.length > 0) lines.push(`- His sport or class today: ${sportToday.join(', ')}`)

  if (i.last && started(i.last)) {
    lines.push(`LAST SESSION HE TRAINED (${i.last.when}), ${i.last.session?.focus ?? 'session'}:`)
    lines.push(...doneLines(i.last, false))
    const c = cardioFact(i.last, false)
    if (c) lines.push(c)
  }

  // WHAT COMES NEXT, from what the app holds: no time of day the app was not told.
  if (i.next) {
    lines.push(`NEXT: ${i.next.isTomorrow ? 'tomorrow' : i.next.dayName} (${i.next.dayName}), ${i.next.focus ?? 'session'}${i.next.lifts && i.next.lifts.length > 0 ? `: ${i.next.lifts.slice(0, 4).join(', ')}` : ''}`)
  }
  const sportTomorrow = sportsOn(i.sports, i.tomorrowName)
  if (sportTomorrow.length > 0) lines.push(`- His sport or class tomorrow: ${sportTomorrow.join(', ')}`)

  if (lines.length === 0) return ''
  return `HIS SESSIONS, AS PLANNED AND AS DONE (the app's own record, as the Exercise tab and the session summary show it; the facts for ANY question about his training. No time of day is known for anything not stamped here):\n${lines.join('\n')}`
}
