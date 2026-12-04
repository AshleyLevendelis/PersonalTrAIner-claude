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

export interface SessionReviewInput {
  /** Today's session as run (moves already resolved by the caller). */
  session: WorkoutDay | null | undefined
  /** Today's set rows. */
  logs: ExerciseSetLog[]
  status: 'idle' | 'running' | 'finished'
  startedAtIso: string | null
  /** The finish card saved on this phone (readSessionSummary), when there is one. */
  card: { summary: SessionSummary; prs: SessionPRHit[] } | null
  /** Today's card's own working weights, by exercise name (todaysCardWeights' loads). */
  cardLoads?: Record<string, number> | null
  /** His 1-10 on the summary (readSessionEffort), null when he did not rate it. */
  effort: number | null
  /** The week's phase, in the plan's own words. */
  phase: { label: string | null; focus: string | null; deload?: boolean; calibration?: boolean } | null
  /** Today's cardio rows, each as the screens word it (cardioLine). */
  cardioToday: string[]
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
  return l.is_bodyweight || !(l.weight_kg > 0) ? `bodyweight x ${amount}` : `${l.weight_kg}kg x ${amount}`
}

function prescribed(ex: WorkoutDay['exercises'][number], cardLoads: Record<string, number> | null | undefined): string {
  const kg = cardLoads?.[ex.name] ?? (ex.suggested_load_kg != null && ex.suggested_load_kg > 0 ? ex.suggested_load_kg : null)
  return `${ex.sets} x ${ex.reps}${kg != null ? ` @ ${kg}kg` : ''}`
}

/** A sport on a given weekday, with its time of day only when he said one ("time of day not given" otherwise). */
function sportsOn(sports: ConcurrentActivity[] | null | undefined, day: string): string[] {
  return (sports ?? [])
    .filter(s => s && typeof s.name === 'string' && Array.isArray(s.days) && s.days.includes(day))
    .map(s => `${s.name}${s.timeOfDay ? ` (${s.timeOfDay})` : ' (time of day not given)'}`)
}

export function buildSessionReview(i: SessionReviewInput): string {
  const session = i.session ?? null
  if (!session || session.exercises.length === 0) return ''
  const { planned, prep } = summaryRowsOf(session)
  const working = i.logs.filter(l => !l.is_warmup && !isDropRow(l))
  // FINISHED, OR PART-DONE: a session with nothing logged and no Finish is not one to review.
  if (i.status !== 'finished' && working.length === 0) return ''

  // THE SUMMARY CARD'S NUMBERS: the saved card read again from the sets as they stand, as the screen shows it.
  const summary = i.card
    ? summaryAsItStands(i.card.summary, i.logs, planned, prep)
    : computeSessionSummary(i.logs, planned, '', '', prep)
  const minutes = i.card
    ? i.card.summary.durationMinutes
    : honestSessionMinutes(null, i.startedAtIso, null, i.logs.map(l => l.completed_at))

  const lines: string[] = []
  lines.push(`- Status: ${i.status === 'finished' ? 'finished (he tapped Finish)' : 'part-done (not finished yet)'}`)
  lines.push(`- Training time: ${minutes != null && minutes > 0 ? `${minutes} min, from his start to his last set${i.card ? " (the session summary's figure)" : ''}` : 'not known'}`)
  lines.push(i.effort != null
    ? `- HE RATED IT ${i.effort}/10 (${effortWord(i.effort)}) on the session summary`
    : '- He has not rated it 1-10')
  if (i.phase && (i.phase.label || i.phase.focus)) {
    lines.push(`- Phase: ${i.phase.label ?? 'unnamed'}${i.phase.focus ? `. What it is for: ${i.phase.focus}` : ''}${i.phase.deload ? '. A DELOAD week' : ''}${i.phase.calibration ? '. A testing (calibration) week' : ''}`)
  }
  const extra = summary.extraSets
  lines.push(`- Planned sets: ${summary.setsCompleted} of ${summary.setsPrescribed} done${extra > 0 ? `, ${extra} extra beyond the plan` : ''}`)

  lines.push('Each exercise, planned against done:')
  for (const ex of session.exercises) {
    if (isMovementPrepRow(ex)) continue
    const rows = filterLoggableSets(i.logs, ex.id ?? ex.name, ex.name)
    const done = rows.length
    const swap = ex.swapped_for ? ` (SWAPPED IN for ${ex.swapped_for})` : ''
    const diff = done > ex.sets ? ` — ${done - ex.sets} EXTRA set${done - ex.sets === 1 ? '' : 's'}`
      : done === 0 ? ' — NOT DONE'
      : done < ex.sets ? ` — ${ex.sets - done} SHORT`
      : ' — as planned'
    lines.push(`- ${ex.name}${swap}: planned ${prescribed(ex, i.cardLoads)}; done ${done} set${done === 1 ? '' : 's'}${done > 0 ? ` (${rows.map(setWords).join(', ')})` : ''}${diff}`)
  }
  for (const e of summary.exercises.filter(e => e.setsPrescribed === 0 && e.setsCompleted > 0)) {
    const rows = working.filter(l => (l.exercise_id ?? l.exercise_name) === e.exerciseId || l.exercise_name === e.exerciseName)
    lines.push(`- ${e.exerciseName} (ADDED, not on today's plan): ${e.setsCompleted} set${e.setsCompleted === 1 ? '' : 's'} (${rows.map(setWords).join(', ')})`)
  }

  if (i.card) {
    lines.push(i.card.prs.length > 0
      ? `- Personal bests today: ${i.card.prs.map(p => `${p.exerciseName} ${personalBest(readingFor(p.result))}`).join('; ')}`
      : '- Personal bests today: none')
  }

  // ANY SEPARATE SESSION STILL ON TODAY'S PLAN, and whether anything is logged.
  const cardio = session.recommendedCardio
  const logged = i.cardioToday.length > 0 ? `cardio logged today: ${i.cardioToday.join('; ')}` : 'NOTHING logged yet'
  if (cardio && isSeparateSession(cardio)) {
    lines.push(`- A SEPARATE session is also on today's plan: ${cardio.activity}, ${cardio.duration} min at RPE ${cardio.targetRpe}/10 — ${logged}`)
  } else if (cardio) {
    lines.push(`- Conditioning on the plan after the lifting: ${cardio.activity}, ${cardio.duration} min at RPE ${cardio.targetRpe}/10 — ${logged}`)
  } else if (i.cardioToday.length > 0) {
    lines.push(`- Cardio logged today: ${i.cardioToday.join('; ')}`)
  }

  // WHAT COMES NEXT, from what the app holds: no time of day the app was not told.
  if (i.next) {
    lines.push(`- Next session on the plan: ${i.next.isTomorrow ? 'tomorrow' : i.next.dayName} (${i.next.dayName}), ${i.next.focus ?? 'session'}${i.next.lifts && i.next.lifts.length > 0 ? ` — ${i.next.lifts.slice(0, 4).join(', ')}` : ''}`)
  }
  const sportToday = sportsOn(i.sports, i.todayName)
  const sportTomorrow = sportsOn(i.sports, i.tomorrowName)
  if (sportToday.length > 0) lines.push(`- His sport or class today: ${sportToday.join(', ')}`)
  if (sportTomorrow.length > 0) lines.push(`- His sport or class tomorrow: ${sportTomorrow.join(', ')}`)

  return `TODAY'S SESSION AS DONE (the app's own record, as the Exercise tab and the session summary show it; the facts for "rate / review / how did I do today". The app holds no time of day for anything not stamped here):\n${lines.join('\n')}`
}
