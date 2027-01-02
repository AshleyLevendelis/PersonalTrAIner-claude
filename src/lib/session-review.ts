// ---------------------------------------------------------------------------
// HIS SESSIONS, AS PLANNED AND AS DONE (his live report, 4 Dec 2026, 10:59: "Rate todays completed workout", widened the
// same day in his words: "any question relating to the user's session"). The coach praised one PR and asked "How did that
// 50kg low row feel to finish on?" though he had rated the session, two lifts were swapped and his separate cardio was
// still to do. It had no view of the session as DONE.
//
// THE COACH TREATS THIS BLOCK AS FACT, so every wrong fact becomes a confident wrong answer (the lead's review of
// ba1b745). The rule: narrow and reuse the screens' own readers, and when a fact cannot be read, say so or leave it out.
//   - Today's session is the Exercise tab's own resolution (resolveTodaysWorkout, which TodayPanel itself calls): the
//     strip cell's session, the borrowed day of "Train anyway", nothing on the origin of a move. A rested, swapped,
//     paused or missed day says so and lists nothing to do.
//   - A PLANNED WEIGHT is today's only, and only the weight the Exercise tab's row shows: the chat works it out each turn
//     with the card's own calls (todaysCardWeights, then liveRowExercise with the offers he took). Not read in time: no
//     weight, and the block says so. Never the printed plan's figure in its place; never on a past day.
//   - His OWN WORKOUT is its own block (own-day.ts says whose each set is). The session summary's count is the SCREEN'S,
//     the plan's sets only, and so is each lift's line. Where the
//     own-workout record is missing (it lives on one phone), sets off the plan are "unplanned sets", never extras.
//   - A day with working sets lists them whatever its session resolves to ("no planned session; he lifted: ...").
//   - A read that failed says "couldn't read", never "not rated" or "nothing logged".
//   - Drops stay out of every count and show as "+drop"; added weight, assistance and per-hand units are carried; a set
//     the phone could not save is marked "not saved".
//   - The counts are the summary's (summaryAsItStands / computeSessionSummary), the time is the summary's or
//     honestSessionMinutes (his start to his last set, never a chat message's time), bests come from his logs.
//   - A length cap drops whole lines from the END, sport first, then what comes next, then the last session, and says
//     "(more not shown)": never a line cut in half.
// ---------------------------------------------------------------------------

import { shownOnDate } from './gp-held-day'
import { computeSessionSummary, summaryAsItStands, honestSessionMinutes, filterLoggableSets, isDropRow, type SessionSummary } from './session-derive'
import { isMovementPrepRow, isSeparateSession } from './session-duration'
import { readingFor, type SessionPRHit } from './pr-engine'
import { bestFor } from './hold-best'
import { effortWord } from './session-feel'
import { exerciseLoadBadge, loadPhrase } from './exercise-week'
import { cardioLine } from './cardio-lines'
import type { ConcurrentActivity, Exercise, ExerciseSetLog, WorkoutDay } from './types'
import type { TrainingWeekDay } from '@/hooks/useTrainingWeek'

/** The rows a session summary counts: working exercises as planned sets, movement prep kept out of both counts. */
export function summaryRowsOf(workout: WorkoutDay): { planned: { id?: string; name: string; sets: number }[]; prep: { id?: string; name: string; sets: number }[] } {
  return {
    planned: workout.exercises.filter(ex => !isMovementPrepRow(ex)).map(ex => ({ id: ex.id, name: ex.name, sets: ex.sets })),
    prep: workout.exercises.filter(ex => isMovementPrepRow(ex)).map(ex => ({ id: ex.id, name: ex.name, sets: ex.sets })),
  }
}

/**
 * TODAY'S WORKOUT AS THE EXERCISE TAB RESOLVES IT, read by TodayPanel and the coach alike. `cell` is the strip's own
 * cell for today (undefined while a day is borrowed or practised); on the ORIGIN of a move there is no workout.
 */
export function resolveTodaysWorkout(
  cell: Pick<TrainingWeekDay, 'movedTo' | 'session'> | undefined,
  borrowedDayName: string | null,
  practice: WorkoutDay | null,
  liveWeekPlan: WorkoutDay[],
  effectiveDayName: string,
): WorkoutDay | undefined {
  return cell?.movedTo
    ? undefined
    // (Another day's session borrowed onto today is an easy walk while he waits for a GP: gp-held-day.ts.)
    : (cell?.session ?? undefined) ?? shownOnDate(!borrowedDayName && practice ? practice : liveWeekPlan.find(d => d.day === effectiveDayName))
}

/** A cardio row as the screens hold it. */
export type CardioRow = { activity_name: string; duration_minutes: number; intensity_rpe: number; distance_km?: number | null; notes?: string | null; clientId?: string }
/** His own workout that day, as own-workout.ts keeps it: its name, its lifts' saved set numbers, its cardio. */
export interface OwnDone { name: string; summary: string; lifts: { exerciseId: string; name: string; setNumbers: number[] }[]; cardio: { activity: string; minutes: string; clientId?: string }[] }

/** One day, as the screens hold it. */
export interface DayFacts {
  /** "Friday" or "Wednesday 2 Dec". */
  when: string
  /** The session as the Exercise tab resolves it (or the strip's cell on a past day). Null when none. */
  session: WorkoutDay | null
  /** What the strip says of the day, when it says more than its session. */
  cell?: Pick<TrainingWeekDay, 'state' | 'swappedLine' | 'swapLogged' | 'swapStarted' | 'movedTo' | 'movedFrom' | 'markedMissed'> | null
  /** "Train anyway": the weekday whose session today borrowed. */
  borrowedFrom?: string | null
  /** Every set row on that date. */
  logs: ExerciseSetLog[]
  /** His own workouts that date. */
  own: OwnDone[]
  /** Today: the Exercise tab's status. A past day: 'past'. */
  status: 'idle' | 'running' | 'finished' | 'past'
  startedAtIso: string | null
  /** The finish card saved on this phone: today only. */
  card: { summary: SessionSummary } | null
  /** Personal bests from that day's PLAN sets against the bests before it; null when they could not be read. */
  prs: SessionPRHit[] | null
  /** Personal bests from his own workout's sets that day, kept apart from the plan's. */
  ownPrs?: SessionPRHit[] | null
  /** TODAY ONLY: the Exercise tab's rows, worked out with the card's own calls. Null: not read in time. */
  shownRows?: Exercise[] | null
  /** His 1-10; null = not rated; 'unread' = the read failed. */
  effort: number | null | 'unread'
  /** That day's cardio; 'unread' = the read failed. */
  cardio: CardioRow[] | 'unread'
}

export interface SessionReviewInput {
  /** Null when "today" is not the Exercise tab's today (past midnight): LAST and NEXT are still sent. */
  today: DayFacts | null
  /** The week's phase, in the plan's own words. */
  phase: { label: string | null; focus: string | null; deload?: boolean; calibration?: boolean } | null
  /** The last day before today he trained his plan. */
  last: DayFacts | null
  next: { dayName: string; focus: string | null; isTomorrow: boolean; lifts?: string[] } | null
  /** The two weeks of sets the last session is found in: 'failed' when the read failed, 'loading' before it answered. */
  recentUnread?: 'failed' | 'loading' | null
  sports: ConcurrentActivity[] | null | undefined
  todayName: string
  tomorrowName: string
  /** Characters, whole lines only. */
  maxChars?: number
}

const SESSION_REVIEW_MAX_CHARS = 2800

/** The block when it could not be built at all: said, never a silent missing block. */
export const SESSION_FACTS_UNREAD = "HIS SESSIONS, AS PLANNED AND AS DONE: couldn't read his session facts this turn. Say so if he asks about a session; never guess it."

const amountOf = (l: ExerciseSetLog) => (l.unit === 'seconds' ? `${l.reps_completed}s` : l.unit === 'meters' ? `${l.reps_completed}m` : `${l.reps_completed}`)
/** One set in words: its weight with its unit and qualifier, its reps, and whether the phone could save it. */
function setWords(l: ExerciseSetLog, qualifier: string, drops: ExerciseSetLog[]): string {
  const added = l.added_load_kg != null && l.added_load_kg > 0 ? ` +${l.added_load_kg}kg` : ''
  const assist = l.assistance_kg != null && l.assistance_kg > 0 ? ` (${l.assistance_kg}kg assist)` : ''
  const load = l.is_bodyweight || !(l.weight_kg > 0) ? `bw${added}${assist}` : `${l.weight_kg}kg${qualifier ? ` ${qualifier}` : ''}`
  const drop = drops.some(d => d.set_number === l.set_number) ? ' +drop' : ''
  return `${load} x ${amountOf(l)}${drop}${l.syncStatus === 'failed' ? ' (not saved)' : ''}`
}
/** "2x 45kg x 10, 2x 50kg x 10": runs of identical sets said once, so a line stays one line. */
function runs(words: string[]): string {
  const out: [string, number][] = []
  for (const w of words) {
    const last = out[out.length - 1]
    if (last && last[0] === w) last[1]++
    else out.push([w, 1])
  }
  return out.map(([w, n]) => (n > 1 ? `${n}x ${w}` : w)).join(', ')
}

/** Per hand / single side: the plan's own wording for its load, carried onto the sets he logged. */
function qualifierOf(ex: Exercise): string {
  const q = exerciseLoadBadge(ex, null)?.qualifier ?? ''
  return /per hand|side/.test(q) ? q : ''
}

/** A sport on a given weekday, with its time of day only when he said one ("time of day not given" otherwise). */
function sportsOn(sports: ConcurrentActivity[] | null | undefined, day: string): string[] {
  return (sports ?? [])
    .filter(s => s && typeof s.name === 'string' && Array.isArray(s.days) && s.days.includes(day))
    .map(s => `${s.name}${s.timeOfDay ? ` (${s.timeOfDay})` : ' (time of day not given)'}`)
}

/** The day's sets split: his own workout's (its exercise and number are one of its saved sets) and the rest. */
export function splitDayLogs(d: Pick<DayFacts, 'logs' | 'own'>): { plan: ExerciseSetLog[]; own: ExerciseSetLog[] } {
  const own = new Set(d.own.flatMap(w => w.lifts.flatMap(l => l.setNumbers.map(n => `${l.exerciseId}#${n}`))))
  const isOwn = (l: ExerciseSetLog) => !!l.own || own.has(`${l.exercise_id ?? ''}#${l.set_number}`)
  return { plan: d.logs.filter(l => !isOwn(l)), own: d.logs.filter(isOwn) }
}
// A circuit's sets are its score's (filterLoggableSets's rule): the workout and its score are listed on their own line.
const planLogsOf = (d: Pick<DayFacts, 'logs' | 'own'>) => splitDayLogs(d).plan.filter(l => !l.circuit)
const isWorking = (l: ExerciseSetLog) => !l.is_warmup && !isDropRow(l)
/** Working sets by exercise, in the order first logged. */
function byExercise(logs: ExerciseSetLog[]): [string, ExerciseSetLog[]][] {
  const m = new Map<string, ExerciseSetLog[]>()
  for (const l of logs) m.set(l.exercise_name, [...(m.get(l.exercise_name) ?? []), l])
  return [...m.entries()]
}
const bestsLine = (label: string, prs: SessionPRHit[] | null | undefined) =>
  prs == null ? `- ${label}: couldn't read` : `- ${label}: ${prs.length > 0 ? prs.map(p => `${p.exerciseName} ${bestFor(p.exerciseName, readingFor(p.result))}`).join('; ') : 'none'}`

/** Why nothing is due that day, or null when there is a session to describe. */
function closedDay(d: DayFacts): string | null {
  const c = d.cell
  if (c?.state === 'paused') return '- his plan is PAUSED: nothing is due'
  if (c?.movedTo) return `- its session was MOVED to ${c.movedTo.dayName}: nothing is due here`
  if (c?.state === 'rest_chosen') return '- he chose to REST: nothing is due'
  if (c?.state === 'swapped') return `- SWAPPED for ${c.swappedLine ?? 'another activity'}${c.swapStarted ? ', started and not finished' : c.swapLogged !== false ? '' : ', still to do: nothing logged for it yet'}: nothing else is due`
  return null
}

function dayLines(d: DayFacts, today: boolean): string[] {
  const lines: string[] = []
  const session = d.session && d.session.exercises.length > 0 ? d.session : null
  const logs = planLogsOf(d)
  const working = logs.filter(isWorking)
  const closed = closedDay(d)
  const from = d.borrowedFrom ? ` (TRAIN ANYWAY: ${d.borrowedFrom}'s session)` : d.cell?.movedFrom ? ` (moved here from ${d.cell.movedFrom.dayName})` : ''
  const title = today ? `TODAY (${d.when})` : `LAST SESSION HE TRAINED (${d.when})`
  lines.push(`${title}${session && !closed ? `, ${session.focus ?? 'session'}` : ''}${from}:`)
  if (closed && working.length === 0) {
    lines.push(closed)
  } else if (d.cell?.markedMissed && working.length === 0) {
    lines.push('- he marked it MISSED')
  } else if (session && (d.status === 'finished' || working.length > 0)) {
    const { planned, prep } = summaryRowsOf(session)
    // THE SCREEN'S COUNT: his summary counts the plan's sets and leaves his own workout's out (23 Dec 2026).
    const summary = d.card ? summaryAsItStands(d.card.summary, logs, planned, prep) : computeSessionSummary(logs, planned, '', '', prep)
    const minutes = d.card ? d.card.summary.durationMinutes : honestSessionMinutes(null, d.startedAtIso, null, logs.map(l => l.completed_at))
    const status = d.status === 'finished' ? 'finished' : d.status === 'past' ? 'trained' : 'part-done, not finished yet'
    const time = minutes != null && minutes > 0 ? `${minutes} min from his start to his last set` : 'time not known'
    const rated = d.effort === 'unread' ? "couldn't read his 1-10" : d.effort != null ? `HE RATED IT ${d.effort}/10 (${effortWord(d.effort)})` : 'not rated 1-10'
    lines.push(`- ${status} · ${time} · ${rated} · planned sets ${summary.setsCompleted} of ${summary.setsPrescribed} done${summary.extraSets > 0 ? `, ${summary.extraSets} more than planned` : ''}`)
    // Sets of the plan's before he swapped the day: they are kept, and nothing more of it is due.
    if (closed) lines.push(closed)
    // PLANNED WEIGHTS: today's, from the rows the Exercise tab shows, and only once they were read.
    const shown = today ? d.shownRows ?? null : null
    if (today && !shown) lines.push("- (today's card weights not read: no planned weights given; never compare a set with the plan's printed figure)")
    const plannedNames = new Set<string>()
    for (const ex of session.exercises) {
      plannedNames.add(ex.name)
      if (isMovementPrepRow(ex)) continue
      const rows = filterLoggableSets(logs, ex.id ?? ex.name, ex.name)
      const drops = logs.filter(l => isDropRow(l) && (l.exercise_id ? l.exercise_id === ex.id : l.exercise_name === ex.name))
      const done = rows.length
      const row = shown?.find(r => r.name === ex.name) ?? null
      const weight = row ? loadPhrase(exerciseLoadBadge(row, null)) : null
      const swap = ex.swapped_for ? ` (SWAPPED IN for ${ex.swapped_for})` : ''
      const diff = done > ex.sets ? `${done - ex.sets} more than planned` : done === 0 ? 'NOT DONE' : done < ex.sets ? `${ex.sets - done} SHORT` : `all ${ex.sets} planned sets`
      const q = qualifierOf(row ?? ex)
      lines.push(`- ${ex.name}${swap}: planned ${ex.sets}x${ex.reps}${weight ? ` @ ${weight}` : ''} · done ${done}${done > 0 ? `: ${runs(rows.map(l => setWords(l, q, drops)))}` : ''} · ${diff}`)
      for (const r of rows) plannedNames.add(r.exercise_name)
    }
    for (const [name, rows] of byExercise(working.filter(l => !plannedNames.has(l.exercise_name) && !session.exercises.some(ex => ex.id && l.exercise_id === ex.id)))) {
      lines.push(`- ${name}: unplanned sets (not on the plan), ${rows.length}: ${runs(rows.map(l => setWords(l, '', [])))}`)
    }
    lines.push(bestsLine('Personal bests', d.prs))
  } else if (working.length > 0) {
    // A DAY WITH SETS AND NO SESSION TO HOLD THEM (a rest day trained, a session moved away, a borrow not kept): the
    // sets are listed, never "no lifting session".
    if (closed) lines.push(closed)
    lines.push('- no planned session; he lifted:')
    for (const [name, rows] of byExercise(working)) lines.push(`- ${name}: ${rows.length} set${rows.length === 1 ? '' : 's'}: ${runs(rows.map(l => setWords(l, '', [])))}`)
    lines.push(bestsLine('Personal bests', d.prs))
  } else if (session) {
    lines.push('- not started yet (its plan is in the exercise summary)')
  } else {
    lines.push('- no lifting session on the plan')
  }
  if (!closed) {
    const c = cardioFact(d, today)
    if (c) lines.push(c)
  }
  for (const w of d.own) lines.push(`- HIS OWN WORKOUT${w.name ? ` "${w.name}"` : ''} (not the plan's): ${w.summary}`)
  if (d.ownPrs && d.ownPrs.length > 0) lines.push(bestsLine('Personal bests in his own workout', d.ownPrs))
  return lines
}

/**
 * THE CARDIO ON THAT DAY'S PLAN, and whether a log MATCHES it (the planned row reads itself back by its own activity
 * name: PlannedCardioRow and unclaimedCardio). Any other cardio is listed as extra, never as the planned session's.
 */
function cardioFact(d: DayFacts, today: boolean): string | null {
  const cardio = d.session?.recommendedCardio ?? null
  if (d.cardio === 'unread') return cardio ? `- ${cardioKind(cardio, d)}: ${cardio.activity}, ${cardio.duration} min · couldn't read his cardio log` : "- Cardio: couldn't read his cardio log"
  // HIS OWN WORKOUT'S CARDIO, by the log's own id where the phone kept it, else the name AND the minutes: never the name
  // alone (a planned "Walk" is not his own workout's "Walk").
  const ownCardio = d.own.flatMap(w => w.cardio)
  const isOwn = (l: CardioRow) => ownCardio.some(c => (c.clientId && l.clientId
    ? c.clientId === l.clientId
    : c.activity.toLowerCase() === l.activity_name.toLowerCase() && Number(c.minutes) === l.duration_minutes))
  const logs = d.cardio.filter(l => !isOwn(l))
  const matched = cardio ? logs.find(l => l.activity_name === cardio.activity) ?? null : null
  const extra = logs.filter(l => l !== matched)
  const parts: string[] = []
  if (cardio) {
    parts.push(`- ${cardioKind(cardio, d)}: ${cardio.activity}, ${cardio.duration} min at RPE ${cardio.targetRpe}/10 · ${matched ? `logged: ${cardioLine(matched)}` : today ? 'NOTHING logged for it yet' : 'not logged'}`)
  }
  if (extra.length > 0) parts.push(`- Extra cardio logged, not the plan's: ${extra.map(cardioLine).join('; ')}`)
  return parts.length > 0 ? parts.join('\n') : null
}
function cardioKind(cardio: NonNullable<WorkoutDay['recommendedCardio']>, d: DayFacts): string {
  if (cardio.in_plan) return "The plan's EASY CARDIO for a day off the weights (skipping it is never a missed workout)"
  if (cardio.timing === 'rest_day' || !d.session || d.session.exercises.length === 0) return 'OPTIONAL cardio, rest day'
  if (isSeparateSession(cardio) && cardio.is_filler) return `An OPTIONAL extra on ${d.status === 'past' ? "that day's" : "today's"} plan (skipping it misses nothing)`
  if (isSeparateSession(cardio)) return `A SEPARATE session on ${d.status === 'past' ? "that day's" : "today's"} plan`
  return 'Conditioning after the lifting'
}

/** A day he trained his plan: a working set that is not his own workout's. */
export function trainedPlan(d: Pick<DayFacts, 'logs' | 'own'>): boolean {
  return planLogsOf(d).some(l => !l.is_warmup && !isDropRow(l))
}

/**
 * HIS SESSIONS, AS PLANNED AND AS DONE, sent on every turn: today's (started or not, or why nothing is due), the last
 * day he trained his plan, and the next. '' when the app holds none of them.
 */
export function buildSessionReview(i: SessionReviewInput): string {
  type Line = { text: string; rank: number }
  const out: Line[] = []
  const add = (rank: number) => (text: string) => { for (const t of text.split('\n')) out.push({ text: t, rank }) }
  if (i.today) {
    dayLines(i.today, true).forEach(add(0))
    if (i.phase && (i.phase.label || i.phase.focus)) {
      add(0)(`- Phase: ${i.phase.label ?? 'unnamed'}${i.phase.focus ? `. What it is for: ${i.phase.focus}` : ''}${i.phase.deload ? '. A DELOAD week' : ''}${i.phase.calibration ? '. A testing (calibration) week' : ''}`)
    }
  }
  const sportToday = sportsOn(i.sports, i.todayName)
  if (sportToday.length > 0) add(3)(`- His sport or class today: ${sportToday.join(', ')}`)
  if (i.last) dayLines(i.last, false).forEach(add(1))
  else if (i.recentUnread) add(1)(`LAST SESSION HE TRAINED: ${i.recentUnread === 'failed' ? "couldn't read his recent sessions" : 'his recent sessions are not read yet'}`)
  if (i.next) add(2)(`NEXT: ${i.next.isTomorrow ? 'tomorrow' : i.next.dayName} (${i.next.dayName}), ${i.next.focus ?? 'session'}${i.next.lifts && i.next.lifts.length > 0 ? `: ${i.next.lifts.slice(0, 4).join(', ')}` : ''}`)
  const sportTomorrow = sportsOn(i.sports, i.tomorrowName)
  if (sportTomorrow.length > 0) add(3)(`- His sport or class tomorrow: ${sportTomorrow.join(', ')}`)
  if (out.length === 0) return ''

  const head = `HIS SESSIONS, AS PLANNED AND AS DONE (the app's own record, as the Exercise tab and the session summary show it; the facts for ANY question about his training. No time of day is known for anything not stamped here):`
  const max = i.maxChars ?? SESSION_REVIEW_MAX_CHARS
  const MORE = '(more not shown)'
  const size = (ls: Line[]) => head.length + ls.reduce((n, l) => n + 1 + l.text.length, 0)
  // WHOLE LINES FROM THE END, sport first, then what comes next, then the last session, then today's own.
  let kept = out
  let cut = false
  for (const rank of [3, 2, 1, 0]) {
    while (size(kept) + 1 + MORE.length > max && kept.some(l => l.rank === rank)) {
      let at = -1
      for (let k = kept.length - 1; k >= 0; k--) if (kept[k].rank === rank) { at = k; break }
      kept = kept.filter((_, k) => k !== at)
      cut = true
    }
  }
  return `${head}\n${kept.map(l => l.text).join('\n')}${cut ? `\n${MORE}` : ''}`
}
