// ---------------------------------------------------------------------------
// WHAT COMES AFTER THIS SET (22 Dec 2026, the rest bar that named no set, or the wrong one).
//
// One answer for three readers: the lift marked NOW, the words on the rest ("Set 3 next"), and whether a rest starts at
// all. After the session's last working set nothing follows, so there is no rest and the fixed button becomes Finish.
//
// CSCS (mine): a warm-up drill skipped at the start is no reason to rest, or to keep a session open, once every working
// set is done. It can still be ticked by hand.
// ---------------------------------------------------------------------------
import { supersetTurn, type SupersetMember } from './superset-turn'
import { isWarmupRestLabel, restLiftName } from './warmup-rest'

/** One exercise of today's session, in the order it is done. */
export interface SessionRow {
  name: string
  /** Working sets prescribed. */
  sets: number
  /** Working set numbers logged today. */
  logged: readonly number[]
  /** Working rows added by hand ("+ Add set"), by number. */
  extra?: readonly number[]
  /** A movement-prep drill: a warm-up, not work. */
  prep?: boolean
  /** Exercises sharing a number are one superset. */
  pair?: number | null
}

/** Where a rest leads: a set, a warm-up, the next lift, or (his own workout) a set there. */
export interface RestNext {
  kind: 'set' | 'warmup' | 'lift' | 'own'
  /** The lift, as the plan names it. */
  name: string
  /** The set number; null for the next lift, or when nothing is left to do on his own one. */
  set: number | null
}

const count = (r: SessionRow) => r.logged.length
const partway = (r: SessionRow) => count(r) > 0 && count(r) < r.sets
const complete = (r: SessionRow) => count(r) >= r.sets

/** The members of the superset this row is in, or null when it stands alone. */
export function pairMembers(rows: readonly SessionRow[], index: number): SupersetMember[] | null {
  const pair = rows[index]?.pair
  if (pair == null) return null
  return rows.flatMap((r, i) => (r.pair === pair ? [{ exIndex: i, sets: r.sets, logged: count(r) }] : []))
}

/**
 * THE LIFT HE IS ON: the one logged last while it has sets to do, else any part-way through, else the first with sets to
 * do; inside a superset, whoever's turn it is. Undefined when every lift is done.
 */
export function liftNow(rows: readonly SessionRow[], recentIndex: number): number | undefined {
  const at = recentIndex >= 0 && rows[recentIndex] && partway(rows[recentIndex]) ? recentIndex
    : [rows.findIndex(partway), rows.findIndex(r => !complete(r))].find(i => i >= 0)
  if (at === undefined) return undefined
  const members = pairMembers(rows, at)
  return members ? supersetTurn(members) ?? at : at
}

/** Every working set of the session is logged (a skipped warm-up drill does not count), and there were some. */
export function workIsDone(rows: readonly SessionRow[]): boolean {
  const work = rows.filter(r => !r.prep)
  return work.length > 0 && work.every(complete)
}

/** What follows working set `setNumber` of `rows[index]`, or null when it was the session's last. */
export function nextAfterSet(rows: readonly SessionRow[], index: number, setNumber: number): RestNext | null {
  const after = rows.map((r, i) => (i === index && !r.logged.includes(setNumber) ? { ...r, logged: [...r.logged, setNumber] } : r))
  // The Log set button's own rule (next-set-label.ts): the first open one after the last he logged, else the first gap.
  const openSet = (r: SessionRow) => {
    const open = [...Array.from({ length: r.sets }, (_, i) => i + 1), ...(r.extra ?? [])].filter(n => !r.logged.includes(n)).sort((x, y) => x - y)
    return open.find(n => n > Math.max(0, ...r.logged)) ?? open[0] ?? null
  }
  // A set he added by hand to this lift comes first: he has just asked for it.
  const here = after[index]
  if (here && complete(here) && openSet(here) != null) return { kind: 'set', name: here.name, set: openSet(here) }
  if (workIsDone(after)) return null
  const at = liftNow(after, index)
  if (at === undefined) return null
  const row = after[at]
  return count(row) > 0 ? { kind: 'set', name: row.name, set: openSet(row) } : { kind: 'lift', name: row.name, set: null }
}

/** The big words: "Set 3", "Warm-up 2", "Next lift", or '' when nothing is known to follow. */
export function restNextWords(next: RestNext | null): string {
  if (!next) return ''
  if (next.kind === 'lift') return 'Next lift'
  if (next.set == null) return ''
  return `${next.kind === 'warmup' ? 'Warm-up' : 'Set'} ${next.set}`
}

/**
 * Where the running rest leads. The rest says so itself; one with no word of it (kept by an older version) is read off
 * its label, and a label that is a key (his own workout's) is never shown to anyone.
 */
export function restNextOf(rest: { restNext?: RestNext | null; restLabel: string | null; restTargetSetNumber: number | null }): RestNext | null {
  if (rest.restNext) return rest.restNext
  const name = restLiftName(rest.restLabel)
  if (!name || name.startsWith('own:') || rest.restTargetSetNumber == null) return null
  return { kind: isWarmupRestLabel(rest.restLabel) ? 'warmup' : 'set', name, set: rest.restTargetSetNumber }
}

/**
 * The lift logged last today, by the time on its sets; null when two lifts share that time (nothing says which). It is
 * what keeps NOW on the lift he is doing once the rest that named it has gone.
 */
export function lastLiftLogged(logs: readonly { exercise_name: string; completed_at?: string | null }[]): string | null {
  const at = logs.reduce((max, l) => ((l.completed_at ?? '') > max ? l.completed_at! : max), '')
  const names = new Set(logs.filter(l => at && l.completed_at === at).map(l => l.exercise_name))
  return names.size === 1 ? [...names][0] : null
}
