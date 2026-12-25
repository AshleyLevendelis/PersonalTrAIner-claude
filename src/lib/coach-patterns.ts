// ---------------------------------------------------------------------------
// PATTERNS THE APP SEES IN HIS LOGS (17 Nov 2026, the chat review, his "Build it all": "notice a stuck weight, low
// protein three days running, tiredness building up"). The APP finds them, from the logs it already reads; the coach is
// told them as facts and coaches to at most one, once, when it fits. Nothing here is a diagnosis.
//
// The thresholds are mine (CSCS), recorded in BACKLOG with the basis:
//   - A STUCK LIFT: the last three sessions of a lift at the same top working weight with no rep gained. Three
//     exposures with no progress by either lever (load or reps) is the standard double-progression stall; one or two
//     is noise (sleep, a bad day).
//   - LOW PROTEIN: the last three days he logged food (today excluded, it is not over), each under 80% of his protein
//     target. Three days, not one, so a single off day is never a pattern; 80% so a near miss is not one either; only
//     logged days, so a day he did not log is never read as a day he did not eat.
//   - TIREDNESS BUILDING: "Too hard" on a lift's effort question three or more times in the last seven days. The app's
//     own question, so the signal is his answer, not a guess from his numbers.
// ---------------------------------------------------------------------------

import { EFFORT_RPE, effortFromRpe } from './lift-effort'
import { progressionSets } from './circuit-sets'

export interface PatternSet { exercise_name: string; date: string; weight_kg: number | null; reps_completed: number | null; is_warmup?: boolean; unit?: string; drop_index?: number | null; rpe?: number | null; set_number?: number; user_id?: string; exercise_id?: string; circuit?: boolean | null }
export interface EatenProteinDay { protein: number; meals: number }

/** What the plan prescribed a lift on a date: its working weight and its rep range. */
export type PrescribedFor = (name: string, date: string) => { weightKg: number; repsMin: number; repsMax: number } | null

/**
 * THE PLAN'S OWN PRESCRIPTION FOR A LIFT ON A DATE, looked up in that date's plan week by weekday and name (3 Dec 2026).
 * Null where the day or the lift is not found or carries no weight: a lookup that cannot answer never hides a stall.
 */
export function prescriptionLookup(daysFor: (date: string) => readonly { day: string; exercises: readonly { name: string; reps: string; suggested_load_kg?: number | null }[] }[]): PrescribedFor {
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  return (name, date) => {
    const weekday = WEEKDAYS[new Date(`${date}T12:00:00`).getDay()]
    const ex = daysFor(date).find(d => d.day === weekday)?.exercises.find(e => e.name === name)
    const w = Number(ex?.suggested_load_kg)
    const nums = ((ex?.reps ?? '').match(/\d+/g) ?? []).map(Number)
    return ex && w > 0 && nums.length > 0 ? { weightKg: w, repsMin: Math.min(...nums), repsMax: Math.max(...nums) } : null
  }
}

type Session = { date: string; w: number; r: number; sets: { w: number; r: number }[] }

/** The sets a pattern may be read from: a circuit's stations out (isCircuitSet, the one reader; 22 Dec 2026: three weeks of
 *  16 kg swings done only inside circuits read as a stuck lift). */
export function patternSets<S extends PatternSet>(sets: readonly S[]): S[] {
  return progressionSets(sets, sets.find(s => s.user_id)?.user_id)
}

/** Each lift's sessions, oldest first: the top working set, and every working set. */
function sessionsByLift(sets: readonly PatternSet[]): Map<string, Session[]> {
  const top = new Map<string, Map<string, Session>>()
  for (const s of patternSets(sets)) {
    // A DROP SET is not a working set (the lead's re-review, 3 Dec 2026): never part of a stall or of done-as-written.
    if (s.is_warmup || (Number(s.drop_index) || 0) > 0 || !(Number(s.weight_kg) > 0) || !(Number(s.reps_completed) > 0) || (s.unit && s.unit !== 'reps')) continue
    const byDate = top.get(s.exercise_name) ?? new Map<string, Session>()
    const w = Number(s.weight_kg), r = Number(s.reps_completed)
    const cur = byDate.get(s.date) ?? { date: s.date, w, r, sets: [] }
    if (w > cur.w || (w === cur.w && r > cur.r)) { cur.w = w; cur.r = r }
    cur.sets.push({ w, r })
    byDate.set(s.date, cur)
    top.set(s.exercise_name, byDate)
  }
  return new Map([...top].map(([name, byDate]) => [name, [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))]))
}

/**
 * DONE AS THE PLAN SAID (the lead's review, 3 Dec 2026, M8): every working set at the prescribed weight, and every one
 * reaching the top of its rep range. On a range, the plan asks him to climb it, so three sessions at the bottom are a
 * stall; at the top, the next step is the app's, so holding it there is the app holding it.
 */
function heldByPlan(name: string, s: Session, prescribed: PrescribedFor): boolean {
  const p = prescribed(name, s.date)
  return !!p && s.sets.length > 0 && s.sets.every(x => Math.abs(x.w - p.weightKg) < 0.01 && x.r >= p.repsMax)
}

/**
 * A lift whose last three sessions held the same top weight with no rep gained.
 *
 * NOT WHEN THE APP HELD IT (3 Dec 2026, his noon message: "Holding at 95kg for 3 sessions is totally normal ... break the
 * plateau", when he had done exactly what the app prescribed). With `prescribed`, three sessions each done as the plan
 * said are the plan holding the weight, never a stall. CSCS, mine: a stall is failing to progress against the
 * prescription, not the prescription standing still.
 */
export function stuckLifts(sets: readonly PatternSet[], minSessions = 3, prescribed?: PrescribedFor): { name: string; weightKg: number; reps: number; sessions: number }[] {
  const out: { name: string; weightKg: number; reps: number; sessions: number }[] = []
  for (const [name, all] of sessionsByLift(sets)) {
    const sessions = all.slice(-minSessions)
    if (sessions.length < minSessions) continue
    if (prescribed && sessions.every(x => heldByPlan(name, x, prescribed))) continue
    const sameWeight = sessions.every(x => x.w === sessions[0].w)
    const noRepGained = sessions[sessions.length - 1].r <= sessions[0].r
    if (sameWeight && noRepGained) out.push({ name, weightKg: sessions[0].w, reps: sessions[sessions.length - 1].r, sessions: sessions.length })
  }
  return out
}

/** Lifts the PLAN held at one weight for the last three sessions, each done as written: what the coach must not call a plateau. */
export function heldByPlanLifts(sets: readonly PatternSet[], prescribed: PrescribedFor, minSessions = 3): string[] {
  const out: string[] = []
  for (const [name, all] of sessionsByLift(sets)) {
    const sessions = all.slice(-minSessions)
    if (sessions.length >= minSessions && sessions.every(x => x.w === sessions[0].w) && sessions.every(x => heldByPlan(name, x, prescribed))) out.push(name)
  }
  return out
}

/** The last three days he logged food, before today, each under 80% of his protein target; null when not so. */
export function lowProtein(byDate: Record<string, EatenProteinDay> | null, today: string, targetG: number): { days: number; avgG: number } | null {
  if (!byDate || !(targetG > 0)) return null
  const logged = Object.entries(byDate).filter(([d, v]) => d < today && v && v.meals > 0).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 3)
  if (logged.length < 3) return null
  if (!logged.every(([, v]) => v.protein < targetG * 0.8)) return null
  return { days: 3, avgG: Math.round(logged.reduce((a, [, v]) => a + v.protein, 0) / 3) }
}

/**
 * "Too hard" on a lift's effort question three or more times in the seven days to today. The answer is kept as the
 * effort on the lift's last working set (lift-effort.ts), so it is read back the same way: one lift on one day counts
 * once, however many of its sets carry it. THE TAP ITSELF (EFFORT_RPE.hard): the testing week's "How was set 1?" asks for
 * sets near the limit, so its Hard (9.5) is the week working, not a lift marked too hard (22 Dec 2026).
 */
export function tirednessBuilding(sets: readonly (PatternSet & { rpe?: number | null })[], today: string): number | null {
  const hard = hardMarks(sets, today)
  return hard.length >= 3 ? hard.length : null
}

/** Each lift marked too hard on each day of the seven to today, once, newest first. */
export function hardMarks(sets: readonly (PatternSet & { rpe?: number | null })[], today: string): { lift: string; date: string }[] {
  const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() - 6)
  const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const hard = new Map(sets.filter(s => !s.is_warmup && s.date >= from && s.date <= today && Number(s.rpe) >= EFFORT_RPE.hard).map(s => [`${s.exercise_name}|${s.date}`, { lift: s.exercise_name, date: s.date }]))
  return [...hard.values()].sort((a, b) => b.date.localeCompare(a.date))
}

/** The lines the coach is given, plain facts, at most one of each kind. */
export function coachPatternLines(input: { stuck: ReturnType<typeof stuckLifts>; protein: ReturnType<typeof lowProtein>; proteinTargetG: number; tooHard: number | null; progression?: (string | null)[] }): string[] {
  const lines: string[] = []
  const s = input.stuck[0]
  // WHAT THE APP CAN DO ABOUT IT (Builder E15, 10 Dec 2026, progression-options.ts): when the caller read the stuck lift
  // against the plan, its line says what it is (a deload, a stall) and the real options by tool, in place of the bare fact.
  const read = input.progression?.find((l): l is string => !!l)
  if (input.progression) { if (read) lines.push(read) }
  else if (s) lines.push(`- ${s.name} has been ${s.weightKg} kg for ${s.reps} reps or fewer for ${s.sessions} sessions running (no rep gained).`)
  if (input.protein) lines.push(`- Protein has been under 80% of the ${Math.round(input.proteinTargetG)} g target on the last ${input.protein.days} days he logged food (about ${input.protein.avgG} g a day).`)
  if (input.tooHard != null) lines.push(`- He has answered "Too hard" on ${input.tooHard} lifts in the last 7 days.`)
  return lines
}
