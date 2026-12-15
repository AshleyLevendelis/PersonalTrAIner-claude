// ---------------------------------------------------------------------------
// SMARTER BLOCKS (his rulings 15 Dec 2026: "Smarter blocks first", and for a block that went badly "Offer, one tap").
// Plan: docs/plans/smart-blocks.md. The rulebook's T11 (deloads), T12 (plateaus), T13 (missed sessions and returns).
//
// This module READS and DECIDES; it changes nothing. smart-blocks-apply.ts changes the plan, and
// smart-blocks-controller.ts is the one controller both surfaces (the Exercise card and the coach's
// propose_block_decision) go through. Every input is a fact the app already keeps, read by the caller: sessions done
// (workout_sessions), each main lift's sessions (exercise history), the 1-10 rating, and on the phone app resting heart
// rate and sleep. A fact not read is absent, never guessed: an absent signal never counts toward an offer.
//
// EVERY THRESHOLD IS A CSCS JUDGEMENT (CLAUDE.md, his 18 Sep delegation), with its basis written beside it and in
// BACKLOG. None is a measurement.
// ---------------------------------------------------------------------------

import type { MesocycleWeek } from './types'

/** One main lift's sessions in a window, oldest first: the top set's weight and reps, and the estimated max. */
export interface LiftSessionPoint {
  date: string
  topKg: number
  topReps: number
  e1rm: number
}

// ---------------------------------------------------------------------------
// 1. THE BLOCK-END REVIEW
// ---------------------------------------------------------------------------

export type BlockDecision = 'move_on' | 'repeat' | 'reset'

/**
 * RESET under a quarter done. Basis (T13): a four-week block with under a quarter of its sessions is a month mostly not
 * training, T13's "4 to 8 weeks away" row, where finding the working weights again (a testing week) is the safe answer.
 */
const RESET_BELOW = 0.25
/**
 * REPEAT from a quarter to under 60% done. Basis (T13): missing more than a third of a block means its stimulus was not
 * received; at about half or less, the next block's step up (heavier, or a new rep range) would be built on work that
 * did not happen. 60% is "about half" with room for one missed week of a three-day plan (8 of 12 = 67% moves on).
 */
export const REPEAT_BELOW = 0.6
/** From 60% to under two thirds, a repeat only when the main lifts also went down (T13's "missed more than a third"). */
const REPEAT_IF_DOWN_BELOW = 2 / 3
/** A main lift "fell" when its estimated max dropped this much over the block (a 5% fall is past day-to-day noise). */
const FELL_BY = 0.05
/** Fewer scheduled sessions than this and there is nothing to judge (a block with one session a week shown). */
const MIN_SCHEDULED_TO_JUDGE = 4

export interface BlockEndInput {
  /** Sessions the ended block's plan held on its dates (training days, not rest days). */
  scheduled: number
  /** Working sessions logged on those dates. */
  done: number
  /** Each main lift's sessions inside the ended block, oldest first. */
  mainLifts: Record<string, LiftSessionPoint[]>
}

export interface BlockEndReading {
  decision: BlockDecision
  scheduled: number
  done: number
  /** The main lifts whose estimated max fell by FELL_BY or more over the block. */
  fell: string[]
  /** The main lifts whose estimated max rose over the block. */
  rose: string[]
}

/**
 * The main lifts WENT DOWN: of those with 2+ sessions in the block, more fell than rose, and at least one fell by 5%
 * or more. FLAT IS NOT DOWN (docs/plans/smart-blocks.md): a flat lift with the block done is T12's plateau, and moving
 * on to a new rep range is T12's own step 6.
 */
export function mainLiftsTrend(mainLifts: Record<string, LiftSessionPoint[]>): { fell: string[]; rose: string[]; down: boolean } {
  const fell: string[] = []
  const rose: string[] = []
  let dropped = 0
  for (const [name, pts] of Object.entries(mainLifts)) {
    const real = pts.filter(p => p.e1rm > 0)
    if (real.length < 2) continue
    const first = real[0].e1rm
    const last = real[real.length - 1].e1rm
    if (last > first) rose.push(name)
    else if (last < first) {
      dropped++
      if (last <= first * (1 - FELL_BY)) fell.push(name)
    }
  }
  return { fell, rose, down: fell.length > 0 && dropped > rose.length }
}

export function readBlockEnd(input: BlockEndInput): BlockEndReading {
  const { scheduled, done } = input
  const trend = mainLiftsTrend(input.mainLifts)
  const base = { scheduled, done, fell: trend.fell, rose: trend.rose }
  if (!(scheduled >= MIN_SCHEDULED_TO_JUDGE)) return { decision: 'move_on', ...base }
  const share = Math.min(done, scheduled) / scheduled
  if (share < RESET_BELOW) return { decision: 'reset', ...base }
  if (share < REPEAT_BELOW) return { decision: 'repeat', ...base }
  if (share < REPEAT_IF_DOWN_BELOW && trend.down) return { decision: 'repeat', ...base }
  return { decision: 'move_on', ...base }
}

// ---------------------------------------------------------------------------
// 2. AN EASIER WEEK BY NEED (T11's reactive triggers: any two)
// ---------------------------------------------------------------------------

export type FatigueSign = 'reps_falling' | 'resting_hr' | 'short_sleep' | 'hard_sessions'

/** Two of T11's signs, never one: a single bad night or a single hard session is not fatigue. */
export const SIGNS_NEEDED = 2
/** "Hard sessions": the last two rated sessions both at this or above (1-10; 9-10 is his own "hard" band). */
const HARD_SESSION_AT = 9

/**
 * Reps falling two sessions running at the same weight (T11): the last three sessions of the lift at one top weight, each
 * with fewer reps than the one before. A heavier weight with fewer reps is progress, never a fall.
 */
export function repsFallingTwiceRunning(pts: LiftSessionPoint[]): boolean {
  const loaded = pts.filter(p => p.topKg > 0 && p.topReps > 0)
  if (loaded.length < 3) return false
  const [a, b, c] = loaded.slice(-3)
  return a.topKg === b.topKg && b.topKg === c.topKg && b.topReps < a.topReps && c.topReps < b.topReps
}

export interface FatigueInput {
  /** Each main lift's recent sessions, oldest first. */
  mainLifts: Record<string, LiftSessionPoint[]>
  /** The 1-10 ratings of his rated sessions, oldest first (unrated sessions left out). */
  ratings: number[]
  /** heart-trends.ts recoveryFlag fired today (phone app only; absent = not read). */
  restingHrRaised?: boolean
  /** The sleep reading found two or more short nights running (phone app only; absent = not read). */
  shortSleepRun?: boolean
}

export function fatigueSigns(input: FatigueInput): FatigueSign[] {
  const signs: FatigueSign[] = []
  if (Object.values(input.mainLifts).some(repsFallingTwiceRunning)) signs.push('reps_falling')
  if (input.restingHrRaised === true) signs.push('resting_hr')
  if (input.shortSleepRun === true) signs.push('short_sleep')
  const last2 = input.ratings.slice(-2)
  if (last2.length === 2 && last2.every(r => r >= HARD_SESSION_AT)) signs.push('hard_sessions')
  return signs
}

// ---------------------------------------------------------------------------
// 3. MISSED SESSIONS (T13)
// ---------------------------------------------------------------------------

export type MissedReading = 'none' | 'several_this_week' | 'missed_last_week'

/** Two or more of this week's sessions missed (T13: one miss changes nothing). */
export const SEVERAL_MISSED = 2

export interface MissedInput {
  /** This week's sessions dated before today, and how many of them were trained. */
  dueThisWeek: number
  doneThisWeek: number
  /** Last week's sessions, and how many were trained. */
  dueLastWeek: number
  doneLastWeek: number
  /** Last week was a deload or a testing week: a missed lighter week is not repeated (T11: rest counts as the deload). */
  lastWeekLight: boolean
}

export function readMissed(input: MissedInput): MissedReading {
  if (input.dueLastWeek >= 2 && input.doneLastWeek === 0 && !input.lastWeekLight) return 'missed_last_week'
  if (input.dueThisWeek - Math.min(input.doneThisWeek, input.dueThisWeek) >= SEVERAL_MISSED) return 'several_this_week'
  return 'none'
}

// ---------------------------------------------------------------------------
// 4. ONE OFFER AT A TIME
// ---------------------------------------------------------------------------

export type SmartOfferKind = 'reset' | 'repeat_block' | 'repeat_week' | 'easier_week' | 'drop_extras'

/** Highest first. The layoff restart (layoff.ts) outranks all of these and is offered by its own card. */
const OFFER_ORDER: readonly SmartOfferKind[] = ['reset', 'repeat_block', 'repeat_week', 'easier_week', 'drop_extras']

export interface Quiet {
  paused: boolean
  pregnant: boolean
  /** Within 48 hours of a red flag (red-flag.ts unpromptedAfterRedFlag is not 'normal'). */
  redFlag: boolean
  /** The layoff restart card is on offer: never two offers at once. */
  restartOffered: boolean
  /** The live week is the testing week. */
  testingWeek: boolean
}

export function quietReason(q: Quiet): keyof Quiet | null {
  for (const k of ['paused', 'pregnant', 'redFlag', 'restartOffered', 'testingWeek'] as const) if (q[k]) return k
  return null
}

export interface Candidates {
  blockEnd?: BlockEndReading | null
  missed?: MissedReading | null
  signs?: FatigueSign[] | null
  /** The live week may take an easier week (not a deload, not the first session back, not already eased this block). */
  easierAllowed?: boolean
}

/** The one offer to make, or null. Quiet wins over everything; then the order above. */
export function pickOffer(c: Candidates, q: Quiet, dismissed: ReadonlySet<SmartOfferKind> = new Set()): SmartOfferKind | null {
  if (quietReason(q)) return null
  const live: SmartOfferKind[] = []
  if (c.blockEnd?.decision === 'reset') live.push('reset')
  if (c.blockEnd?.decision === 'repeat') live.push('repeat_block')
  if (c.missed === 'missed_last_week') live.push('repeat_week')
  if (c.easierAllowed && (c.signs?.length ?? 0) >= SIGNS_NEEDED) live.push('easier_week')
  if (c.missed === 'several_this_week') live.push('drop_extras')
  for (const k of OFFER_ORDER) if (live.includes(k) && !dismissed.has(k)) return k
  return null
}

// ---------------------------------------------------------------------------
// WHERE THE PLAN IS
// ---------------------------------------------------------------------------

/** The live week is a new block's first week (block 2 or later): the moment the ended block is reviewed. */
export function atBlockStart(mesocycle: readonly MesocycleWeek[], liveWeek: number): { endedBlock: number } | null {
  const w = mesocycle.find(x => x.week_number === liveWeek)
  if (!w || w.week_in_block !== 1 || (w.block_number ?? 1) <= 1) return null
  return { endedBlock: (w.block_number ?? 1) - 1 }
}

/** A week the easier-week offer may change: not a deload, not the testing week. */
export function weekMayEase(mesocycle: readonly MesocycleWeek[], liveWeek: number): boolean {
  const w = mesocycle.find(x => x.week_number === liveWeek)
  return !!w && !w.is_deload && !w.isCalibrationWeek
}

// ---------------------------------------------------------------------------
// 6. SESSIONS DONE, COUNTED AS HOME COUNTS THEM (the lead's review of 15 Dec 2026, HIGH 2-3)
// ---------------------------------------------------------------------------

/**
 * One date as the week strip classifies it (useTrainingWeek.ts buildTrainingWeekDays, smart-blocks-facts.ts): whether it
 * counts toward the week's "N of M" (dayCountsTowardWeek), whether it is DONE there (dayCountsAsDone: a finished session,
 * or a day swapped for an activity that was logged), whether any work was logged (a session left unfinished included),
 * and whether it is an EXTRA: work on a day the plan held no session for (a rest day he trained on).
 */
export interface SmartBlockDay {
  date: string
  counts: boolean
  done: boolean
  worked: boolean
  extra: boolean
  /** The 1-10 rating he gave the session, where he gave one. */
  effort: number | null
}

/** The Monday (local YYYY-MM-DD) of a date's Monday-to-Sunday week: every "this week" count's week (his 15 Oct ruling). */
export function mondayOfDate(date: string): string {
  const d = new Date(`${date}T12:00:00`)
  const back = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - back)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * SESSIONS DUE AND DONE between two dates (from inclusive, to exclusive), MONDAY TO SUNDAY as Home counts them: a missed
 * day, a rest he chose, a swap with nothing logged never count as done, a moved session counts once where it ran. ONE
 * difference, and it is the point (HIGH 3): a session trained on a day the plan left free is not an EXTRA session owed, it
 * is that week's planned session done on another day, so it counts as done and not as planned; within one Monday-to-Sunday
 * week done never exceeds planned. A block trained on other days is never read as a block missed.
 */
export function tallySessions(days: readonly SmartBlockDay[], from: string, to: string): { due: number; done: number } {
  const weeks = new Map<string, { due: number; done: number }>()
  for (const d of days) {
    if (d.date < from || d.date >= to || !d.counts) continue
    const m = mondayOfDate(d.date)
    const w = weeks.get(m) ?? { due: 0, done: 0 }
    if (!d.extra) w.due++
    if (d.done) w.done++
    weeks.set(m, w)
  }
  let due = 0
  let done = 0
  for (const w of weeks.values()) { due += w.due; done += Math.min(w.due, w.done) }
  return { due, done }
}
