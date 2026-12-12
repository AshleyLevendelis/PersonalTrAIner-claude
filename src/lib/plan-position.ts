// ---------------------------------------------------------------------------
// WHERE A DATE SITS IN THE PLAN, KNOWING HIS PAUSES (the lead's ruling P, 11 Dec 2026). The plan's start never moves:
// block date ranges, history, moves and missed marks are stored by DATE and stay true. Instead every reader that turns
// a date into a plan position (getActiveMesocycleWeek) or a plan position into a date (planDayDate, planWeeksOnDate)
// subtracts the CREDIT of each pause that has ended by then:
//   - credit = the paused span in WHOLE WEEKS, rounded DOWN (never more than he was away), so a date keeps its weekday's
//     session (plan days are weekday-named) and the position never rewinds behind the day he paused: nothing he did
//     is repeated, no deload or testing week runs twice. Under 7 days the credit is 0, which covers "under 3 days
//     changes nothing".
//   - he resumes in the plan week he paused in when the weekday he returns on comes after the one he left on; else on
//     the next week's weekday. A testing week left part-done is not skipped: its undone sessions are OWED (planOwedOnResume).
// One registry, keyed by the plan's start DATE, because the readers hold a start and nothing else. App writes it on
// load and on every change. No import from the plan modules, so every one of them can import this.
// ---------------------------------------------------------------------------

export interface PausePeriod { from: string; to: string }

const DAY_MS = 86_400_000
const localDate = (iso: string): string => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const daysFrom = (a: string, b: string) => Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / DAY_MS)
const plusDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const byStart = new Map<string, PausePeriod[]>()

/** The ended pauses of the plan that began `planStart` (App, on load and on every change). Invalid rows are dropped. */
export function setPlanPausePeriods(planStart: string | null | undefined, periods: readonly PausePeriod[] | null | undefined): void {
  if (!planStart || Number.isNaN(new Date(planStart).getTime())) return
  const valid = (periods ?? []).filter(p => /^\d{4}-\d{2}-\d{2}$/.test(p?.from ?? '') && /^\d{4}-\d{2}-\d{2}$/.test(p?.to ?? '') && p.from < p.to)
  byStart.set(localDate(planStart), [...valid].sort((a, b) => a.from.localeCompare(b.from)))
}

/** What the registry holds for this plan, as a key: a memo of a plan position reads it in its deps, so it re-runs on resume. */
export function planPauseKey(planStart: string | null | undefined): string {
  if (!planStart || Number.isNaN(new Date(planStart).getTime())) return ''
  return (byStart.get(localDate(planStart)) ?? []).map(p => `${p.from}>${p.to}`).join(',')
}

/** The whole weeks one pause gives back: its span rounded DOWN to weeks. */
export function pauseCreditDays(p: PausePeriod): number {
  return 7 * Math.floor(Math.max(0, daysFrom(p.from, p.to)) / 7)
}

/**
 * The days of the plan's calendar that do not count by `date` (YYYY-MM-DD): the credit of every pause that ended on or
 * before it. A date inside a pause gets none for that pause (the date reads paused).
 */
export function pauseCreditBy(planStart: string | null | undefined, date: string, periods?: readonly PausePeriod[]): number {
  if (!planStart) return 0
  const list = periods ?? byStart.get(localDate(planStart)) ?? []
  let credit = 0
  for (const p of list) if (p.from >= localDate(planStart) && p.to <= date) credit += pauseCreditDays(p)
  return credit
}

/**
 * THE ONE DATE -> PLAN POSITION RULE: whole local days from the plan's start to `date`, less the pauses' credit. Negative
 * before the plan begins. Everything that asks "which plan week is this date in" goes through here.
 */
export function planElapsedDays(planStart: string, date: string, periods?: readonly PausePeriod[]): number {
  return daysFrom(localDate(planStart), date) - pauseCreditBy(planStart, date, periods)
}

/**
 * ...AND ITS INVERSE: the calendar date of plan day `offset` (0 = the start), the pauses' credit added. Plan days are met
 * again after a pause (the days inside it read paused), so the date is the first one, in order of the credit added so
 * far, whose position is `offset` and which is NOT inside an ended pause: the day he actually meets that plan day.
 */
export function planDateOfOffset(planStart: string, offset: number, periods?: readonly PausePeriod[]): string {
  const start = localDate(planStart)
  const list = (periods ?? byStart.get(start) ?? []).filter(p => p.from >= start)
  const inPause = (d: string) => list.some(p => d >= p.from && d < p.to)
  let credit = 0
  let fallback: string | null = null
  for (let k = 0; k <= list.length; k++) {
    const date = plusDays(start, offset + credit)
    if (planElapsedDays(planStart, date, list) === offset) {
      if (!inPause(date)) return date
      fallback ??= date
    }
    if (k < list.length) credit += pauseCreditDays(list[k])
  }
  return fallback ?? plusDays(start, offset)
}

export interface OwedSession { fromDate: string; toDate: string; dayName: string }

/**
 * A TESTING WEEK IS NEVER SKIPPED (the lead's ruling P, 11 Dec 2026, from rulebook T13: never catch-up sessions, except
 * the testing week, whose numbers every later weight is built on). On resuming, when the plan has moved past the week he
 * paused in and that week was a testing week, each of its sessions dated from the pause on and not done is OWED: moved
 * to one free day each from today, in the week he resumes in, never two on a day, and never on the day before a hard
 * session of his sport when another free day exists. A deload session is never owed; a loading week gets no catch-up
 * (the return-after-a-break easing handles it).
 *   `sessionsOn(date)`: the plan's day name with a session on that date, or null; `done(date)`: trained or closed;
 *   `hardSportOn(date)`: a hard session of his sport that day.
 */
export function planOwedOnResume(input: {
  pausedFrom: string
  today: string
  pausedWeek: { isTesting: boolean; isDeload: boolean; days: { date: string; dayName: string; hasSession: boolean }[] }
  landingWeekDates: string[]
  sessionOn: (date: string) => boolean
  done: (date: string) => boolean
  hardSportOn: (date: string) => boolean
  movedInto: ReadonlySet<string>
}): OwedSession[] {
  if (!input.pausedWeek.isTesting || input.pausedWeek.isDeload) return []
  const owed = input.pausedWeek.days.filter(d => d.hasSession && d.date >= input.pausedFrom && d.date < input.today && !input.done(d.date))
  if (owed.length === 0) return []
  const free = input.landingWeekDates.filter(d => d >= input.today && !input.sessionOn(d) && !input.movedInto.has(d))
  const easy = free.filter(d => !input.hardSportOn(plusDays(d, 1)))
  const order = [...easy, ...free.filter(d => !easy.includes(d))]
  const used = new Set<string>()
  const out: OwedSession[] = []
  for (const s of owed) {
    const to = order.find(d => !used.has(d))
    if (!to) break
    used.add(to)
    out.push({ fromDate: s.date, toDate: to, dayName: s.dayName })
  }
  return out.sort((a, b) => a.toDate.localeCompare(b.toDate))
}
