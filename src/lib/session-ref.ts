// ---------------------------------------------------------------------------
// WHICH PLAN ROW IS THIS SESSION — the one answer every EDIT takes.
//
// 9 Oct 2026 (H15, H19). `sessionForDate` has answered "what runs on this
// date" for every screen that SHOWS a day since 8 Sep, and every screen that
// CHANGES a day went on passing today's weekday name instead of the row that
// resolver returned. After Monday's Chest & Triceps was moved to Friday the
// app drew the session on Friday and then told its owner:
//
//   "Friday is a rest day — there's nothing on it to swap."
//   "There's no session on Friday to shorten."
//   "I couldn't find that exercise on that day."
//
// and the on-screen swap changed nothing and closed as if it had. About twenty
// call sites, one substitution: the weekday being LOOKED AT where the plan row
// being RUN was needed.
//
// So an edit no longer takes a weekday name. It takes a SessionRef:
//
//   date        the date the person is looking at
//   sayDay      the weekday that date falls on — the ONLY name a sentence may use
//   planDayName the plan row that session lives in — the ONLY key an edit may write
//
// On an ordinary day the two names are the same word. On the receiving end of
// a move they are not ("Friday" / "Monday"), and that difference is the bug.
//
// Days swapped for another activity, rested on purpose or marked missed go
// through the same lookup and come back as a refusal in words, because the
// plan's row for that weekday still holds a full lifting session and an edit
// would happily rewrite work the person has said they are not doing.
//
// PURE. No clock, no database: the caller hands in the seven cells the week
// strip is drawn from (useTrainingWeek), so an edit and the strip cannot
// disagree about which day holds a session.
// ---------------------------------------------------------------------------
import type { WorkoutDay } from './types'
import { PAUSE_WORDS } from './plan-pause'

/** Just enough of useTrainingWeek's cell — structural, so the gate can use literals. */
export interface SessionRefCell {
  date: string
  dayName: string
  state: string
  session?: WorkoutDay | null
  movedTo?: { date: string; dayName: string } | null
  movedFrom?: { date: string; dayName: string } | null
  swappedForActivity?: string | null
  markedMissed?: boolean
  deliberateRest?: boolean
  /** On or after her due date with nothing trained on it (plan-pause.ts restsForDueDate): drawn as rest, and nothing is put on it. */
  dueDateRest?: boolean
  /** The plan week this DATE is in (useTrainingWeek reads it per date). A ref is keyed by it, never by today's week. */
  planWeek?: number
}

export type SessionRefKind =
  /** A session runs here — the plan's own, or one moved in. */
  | 'session'
  /** Nothing to lift here: no row, or a rest / cardio-only row. */
  | 'rest'
  /** This weekday's session is being run on another date this week. */
  | 'moved_away'
  /** "I did something else instead." */
  | 'swapped'
  /** Rested on purpose, and said so. */
  | 'rest_chosen'
  /** Said missed. */
  | 'missed'

export interface SessionRef {
  /** The date being looked at. */
  date: string
  /** The weekday the person SEES this on. Sentences use this and nothing else. */
  sayDay: string
  /** The plan row this session lives in. Edits write here and nowhere else. */
  planDayName: string
  weekNumber: number
  /** What is run on this date, moves taken into account. Null when nothing is. */
  session: WorkoutDay | null
  kind: SessionRefKind
  movedFrom: { date: string; dayName: string } | null
  movedTo: { date: string; dayName: string } | null
  swappedFor: string | null
  dueDateRest?: boolean
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')

/** One week-strip cell in, the reference every edit takes out. */
export function sessionRefFromCell(cell: SessionRefCell, weekNumber: number): SessionRef {
  const movedTo = cell.movedTo ?? null
  const movedFrom = cell.movedFrom ?? null
  const session = movedTo ? null : cell.session ?? null
  // LOGGED WORK OUTRANKS A FLAG, exactly as classifyDay ranks them: someone
  // who said "football instead" and then lifted has a 'done' or 'partial'
  // cell, and that session is real and editable. So the flags are read off
  // the cell's STATE, which has already applied that ranking, and never off
  // the raw booleans alone.
  const kind: SessionRefKind = movedTo ? 'moved_away'
    : cell.state === 'swapped' ? 'swapped'
    : cell.state === 'rest_chosen' ? 'rest_chosen'
    : cell.state === 'missed' && cell.markedMissed ? 'missed'
    : session && session.exercises.length > 0 ? 'session'
    : 'rest'
  return {
    date: cell.date,
    sayDay: cell.dayName,
    // The row the session CAME from on a moved-in day; the weekday's own row
    // everywhere else (which is what a rest day's cardio is written to).
    planDayName: !movedTo && movedFrom ? (session?.day ?? movedFrom.dayName) : (session?.day ?? cell.dayName),
    // The week THIS date is in when the cell knows it (device test, 29 Nov 2026, B1): on a Sunday the coming Monday
    // is in the next plan week, and an edit keyed by today's week wrote into a day already gone.
    weekNumber: cell.planWeek ?? weekNumber,
    session,
    kind,
    movedFrom,
    movedTo,
    swappedFor: cell.swappedForActivity ?? null,
    ...(cell.dueDateRest ? { dueDateRest: true } : {}),
  }
}

/**
 * A day looked at DIRECTLY in the plan, with no date behind it — "train
 * anyway" borrowing Wednesday's prescription on a rest day, and the programme
 * view browsing a week that is not the live one. A move is a fact about a
 * date, so there is nothing to resolve; this exists so those callers still
 * hand an edit a SessionRef rather than a bare string.
 */
export function sessionRefForPlanDay(input: { date: string; planDayName: string; session: WorkoutDay | null | undefined; weekNumber: number }): SessionRef {
  const session = input.session ?? null
  return {
    date: input.date,
    sayDay: input.planDayName,
    planDayName: input.planDayName,
    weekNumber: input.weekNumber,
    session,
    kind: session && session.exercises.length > 0 ? 'session' : 'rest',
    movedFrom: null,
    movedTo: null,
    swappedFor: null,
  }
}

export interface DayArgContext {
  /** Today's date, from the app's one clock. */
  todayDate: string
  /**
   * The resolved cells the caller holds: the live Monday-to-Sunday week AND the seven days from today (the strip's
   * window), so a weekday named on a Sunday can be found on the date it means. Looked up by DATE only.
   */
  cells: SessionRefCell[]
  weekNumber: number
  /**
   * What "Monday" means once Monday's session has moved to Friday.
   *   true  (default) — the SESSION: the same reference "Friday" gives. Every
   *         exercise-grain edit wants this; "swap the kickbacks on my Monday
   *         session" is about the work, wherever it is now run.
   *   false — the DAY: a reference of kind 'moved_away'. For the tools that
   *         are about the calendar slot (a cardio session for that weekday).
   */
  followMove?: boolean
}

/**
 * What the coach's tools call a day — 'today', 'tomorrow', a weekday, a
 * prefix ("Thurs"), or nothing at all (today) — as the same reference the
 * screen holds. A refusal comes back in words; nothing is guessed.
 */
export function sessionRefForDayArg(dayArg: string, ctx: DayArgContext): SessionRef | { refusal: string } {
  const a = norm(dayArg)
  const { cells, todayDate, weekNumber } = ctx
  const unknown = { refusal: a ? `I don't have a "${dayArg.trim()}" on your plan this week — which day did you mean?` : 'Which day did you want to change?' }
  const todayCell = cells.find(c => c.date === todayDate)

  // EVERY DAY NAMED IS A DATE (device test, 29 Nov 2026, B1). A weekday used to be matched by NAME over the
  // Monday-to-Sunday week, which on a Sunday holds no day ahead: "swap my squats" for Thursday rewrote the Thursday
  // three days BEFORE, a missed day, and said "Swapped". A weekday now means the coming one (today included), "last
  // Thursday" the one just gone, "tomorrow" tomorrow's date; the cell is found by that date or not at all, never
  // by its name, so a caller holding too few days gets a question, never last week's row.
  const dateIn = (days: number) => {
    const d = new Date(`${todayDate}T12:00:00`)
    d.setDate(d.getDate() + days)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const todayIdx = new Date(`${todayDate}T12:00:00`).getDay()
  const byDate = (iso: string) => cells.find(c => c.date === iso)
  const last = /^last\s+/.test(a)
  // "next Monday" said ON a Monday is a week ahead, never today (the review of 29 Nov 2026).
  const next = /^next\s+/.test(a)
  const word = a.replace(/^(?:last|this|next|on)\s+/, '').replace(/'s$/, '')
  let cell: SessionRefCell | undefined
  if (!word || word === 'today') {
    cell = byDate(todayDate)
  } else if (word === 'tomorrow') {
    cell = byDate(dateIn(1))
  } else {
    const exact = WEEKDAYS.indexOf(word)
    const prefixed = WEEKDAYS.filter(w => word.length >= 3 && (w.startsWith(word) || word.startsWith(w)))
    const idx = exact !== -1 ? exact : prefixed.length === 1 ? WEEKDAYS.indexOf(prefixed[0]) : -1
    if (idx === -1) return unknown
    const ahead = (idx - todayIdx + 7) % 7 || (next ? 7 : 0)
    // ONE EXCEPTION, the moved session: this week's Monday moved to today or later is still "my Monday session".
    const pastOne = ahead === 0 ? undefined : byDate(dateIn(ahead - 7))
    const wanted = dateIn(last ? (ahead === 0 ? -7 : ahead - 7) : ahead)
    cell = !last && pastOne?.movedTo && pastOne.movedTo.date >= todayDate ? pastOne : byDate(wanted)
    // A REAL DAY OUT OF REACH IS SAID AS ONE, never "I don't have a Thursday on your plan" (it does): the days this
    // lookup was handed stop short of it.
    if (!cell) {
      const [, m, d] = wanted.split('-').map(Number)
      const said = `${WEEKDAYS[idx][0].toUpperCase()}${WEEKDAYS[idx].slice(1)} ${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]}`
      return { refusal: `${said} is further ahead than I can change from here yet.` }
    }
  }
  if (!cell) return unknown

  if (cell.movedTo && ctx.followMove !== false) {
    const landed = cells.find(c => c.date === cell!.movedTo!.date)
    if (landed) return sessionRefFromCell(landed, weekNumber)
  }
  return sessionRefFromCell(cell, weekNumber)
}

export type EditTarget =
  | { ok: true; planDayName: string; sayDay: string; weekNumber: number; note?: string }
  | { ok: false; refusal: string }

/**
 * May this session be edited, and under which key? ALWAYS, since his ruling of 28 Nov 2026 ("users can add or remove
 * or change workouts ... whatever they want, and we just guide them and tell them the whys"). A day he marked as a
 * rest, as missed or as swapped for something else still holds its full session in the plan row, and a set logged on
 * it makes it a session again (logged work outranks the mark), so an edit there changes the session he would train
 * if he trains it after all. `note` says so, in the day's own words, for the card or the line to carry. A session
 * moved away is edited where it now sits: its plan row IS the moved session.
 *
 * The ONLY door to `planDayName`. A rest day with no session passes too: the edits themselves say what an empty
 * day can take, and a rest day is exactly what a cardio session is put ON.
 */
export function editTarget(ref: SessionRef): EditTarget {
  // THE ONE EXCEPTION: a day drawn as rest from her due date. The stored plan still holds its session, so a change here would be one nobody could see.
  if (ref.dueDateRest) return { ok: false, refusal: PAUSE_WORDS.dueDateRestDay }
  const ok = (sayDay: string, note?: string): EditTarget => ({ ok: true, planDayName: ref.planDayName, sayDay, weekNumber: ref.weekNumber, ...(note ? { note } : {}) })
  switch (ref.kind) {
    case 'moved_away':
      return ref.movedTo
        ? ok(ref.movedTo.dayName, `${ref.sayDay}'s session is on ${ref.movedTo.dayName} this week, so this changes it there.`)
        : ok(ref.sayDay)
    case 'swapped':
      return ok(ref.sayDay, `${ref.sayDay} is down as ${ref.swappedFor || 'something else'} instead of this session. This changes the session in case you train it after all; log a set and it counts.`)
    case 'rest_chosen':
      return ok(ref.sayDay, `${ref.sayDay} is down as a rest day you chose. This changes its session in case you train it after all; log a set and it counts as a session again.`)
    case 'missed':
      return ok(ref.sayDay, `${ref.sayDay}'s session is down as missed. This changes it in case you still do it; log a set and it counts.`)
    default:
      return ok(ref.sayDay)
  }
}

/**
 * Say the day the person SEES.
 *
 * Every edit in session-edit, session-rebuild, exercise-plan and the
 * executors writes its sentences with the key it was called with — rightly,
 * that is the only day it knows. Called with the plan row of a moved session
 * that key is "Monday", said to someone standing in Friday. This is the one
 * place the two are reconciled, so no edit has to learn about moves and no
 * sentence can be forgotten: whatever names the plan row comes out naming the
 * day on screen. A no-op on every ordinary day.
 */
export function sayDayIn(text: string, ref: Pick<SessionRef, 'planDayName' | 'sayDay'>): string
export function sayDayIn(text: null, ref: Pick<SessionRef, 'planDayName' | 'sayDay'>): null
export function sayDayIn(text: string | null, ref: Pick<SessionRef, 'planDayName' | 'sayDay'>): string | null
export function sayDayIn(text: string | null, ref: Pick<SessionRef, 'planDayName' | 'sayDay'>): string | null {
  if (text == null || !ref.planDayName || ref.planDayName === ref.sayDay) return text
  return text.replace(new RegExp(`\\b${ref.planDayName}\\b`, 'g'), ref.sayDay)
}
