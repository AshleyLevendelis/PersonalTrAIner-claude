// ---------------------------------------------------------------------------
// SMARTER BLOCKS: THE ONE CONTROLLER (docs/plans/smart-blocks.md; his 15 Dec 2026 "Offer, one tap").
//
// The Exercise card and the coach's propose_block_decision go through this, the meal-refit pattern: one trial (what the
// app saw and the one change it suggests), one Apply, one Undo. Nothing changes until he taps. "Move on" / "Not now" is
// remembered for that block or week. Reset goes down the existing restart road (layoff.ts's long-break restart), which
// has no Undo; every other Apply can be put back for ten minutes, while the plan is as it left it and no changed day has
// been trained since (plan-update.ts's rules).
// ---------------------------------------------------------------------------

import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import type { PlanEditContext } from './plan-adaptations'
import { buildOwedGuard, planDayDate } from './plan-guard'
import { fingerprintWeeks, undoStillFits } from './offer-still-holds'
import { addDays, daysBetween } from './session-move'
import { layoffStatus } from './layoff'
import { getLocalDateString } from './dev-clock'
import { restartStillOffered } from './plan-restart'
import {
  atBlockStart, fatigueSigns, pickOffer, quietReason, readBlockEnd, readMissed, repsFallingTwiceRunning, weekMayEase,
  type BlockEndReading, type FatigueSign, type LiftSessionPoint, type Quiet, type SmartOfferKind,
} from './smart-blocks'
import { SMART_BLOCK_FALLBACK, SMART_BLOCK_UNDO_MS } from './smart-blocks-lazy'
import { SMART_NOTES, dropExtras, easierWeek, repeatBlock, repeatWeek, type DayGuard } from './smart-blocks-apply'


const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const listOf = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

// ---------------------------------------------------------------------------
// THE WORDS: one place, read by both surfaces. What the app SAW, then the one change, then the two buttons.
// ---------------------------------------------------------------------------

const SIGN_WORDS: Record<FatigueSign, (lifts: string[]) => string> = {
  reps_falling: lifts => `your reps on ${listOf(lifts)} have dropped two sessions running at the same weight`,
  resting_hr: () => 'your resting heart rate has been up for three mornings',
  short_sleep: () => "you've had a run of short nights",
  hard_sessions: () => 'your last two sessions felt like a 9 or 10 out of 10',
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const SMART_BLOCK_WORDS = {
  reset: {
    saw: (r: BlockEndReading) => `Last block you trained ${r.done} of ${plural(r.scheduled, 'planned session')}.`,
    change: "I'd start the plan again from week 1, with a testing week to find your weights again. Your history stays.",
    verb: 'start the plan again from week 1, with a testing week',
    yes: 'Start again',
    no: 'Move on',
    applied: 'Your plan starts again from week 1, with a testing week first.',
  },
  repeat_block: {
    saw: (r: BlockEndReading) => `Last block you trained ${r.done} of ${plural(r.scheduled, 'planned session')}${r.fell.length > 0 ? `, and ${listOf(r.fell)} went down` : ''}.`,
    change: (block: number, totalAfter: number) => `I'd repeat block ${block} before stepping up: the same sessions for four more weeks, so the work you missed gets done. Your plan becomes ${totalAfter} weeks.`,
    verb: (block: number) => `repeat block ${block} before stepping up`,
    yes: 'Repeat',
    no: 'Move on',
    applied: (block: number) => `Block ${block} repeats from this week. Your weights carry on from what you lifted.`,
  },
  repeat_week: {
    saw: (week: number, due: number) => `You missed all ${due} of week ${week}'s sessions.`,
    change: "I'd do last week's sessions this week instead, so nothing is skipped and nothing is doubled up. Your weights stay where you left them.",
    verb: "do last week's sessions this week instead",
    yes: 'Repeat the week',
    no: 'Move on',
    applied: "This week is last week's sessions again.",
  },
  easier_week: {
    saw: (signs: FatigueSign[], lifts: string[]) => `${capital(listOf(signs.map(s => SIGN_WORDS[s](lifts))))}.`,
    change: "Those are signs of tiredness building up, so I'd make the rest of this week lighter: about 40% fewer sets at the same weights, stopping with 3 reps in the tank. Back to the plan next week.",
    verb: 'make the rest of this week lighter',
    yes: 'Lighter week',
    no: 'Keep the plan',
    applied: 'The rest of this week is lighter: fewer sets, same weights.',
  },
  drop_extras: {
    saw: (missed: number) => `You've missed ${plural(missed, 'session')} this week.`,
    change: "No catching up. I'd keep your main lifts and drop the extras for the rest of this week, so the sessions left are shorter.",
    verb: 'keep your main lifts and drop the extras for the rest of this week',
    yes: 'Shorter sessions',
    no: 'Keep the plan',
    applied: 'The rest of this week keeps your main lifts and drops the extras.',
  },
  nothing: SMART_BLOCK_FALLBACK.nothing,
  quiet: "Not now: nothing about your plan's blocks is offered while it's paused, while you're pregnant, for two days after you've told me something worrying, or in your testing week.",
  couldNotCheck: "Couldn't check your plan right now. Try again in a moment.",
  stale: 'That was worked out on an earlier day, so nothing was changed. Ask again to see it for today.',
  failed: SMART_BLOCK_FALLBACK.failed,
  undone: 'Your plan is back as it was.',
  trainedSince: "You've trained on the changed plan since, so it stays as it is.",
  undoTooLate: 'Undo only lasts 10 minutes, so nothing was changed.',
  changedSince: "It's been changed again since, so nothing was changed.",
  noUndo: "There's nothing to undo.",
} as const

// ---------------------------------------------------------------------------
// THE LIVE INPUTS (App builds them; the harness and the gates fake them).
// ---------------------------------------------------------------------------

export interface SmartBlockFacts {
  /** Working sessions logged between the dates asked for (local YYYY-MM-DD), with the 1-10 rating where given. */
  sessions: { date: string; effort: number | null }[]
  /** Each main lift asked for: its sessions between the dates, oldest first. */
  lifts: Record<string, LiftSessionPoint[]>
  /** Phone app only (absent = not read): heart-trends.ts recoveryFlag fired today. */
  restingHrRaised?: boolean
  /** Phone app only (absent = not read): two or more short nights running. */
  shortSleepRun?: boolean
  /** The last working session before today, however long ago (the layoff restart's own reading). */
  lastSessionBefore?: string | null
  readFailed?: boolean
}

export interface SmartBlockMemory {
  landing: { previous: MesocycleWeek[]; after: Record<string, string>; weeks: number[]; changedDays: { weekNumber: number; dayName: string }[]; text: string; at: number } | null
  /** Scopes he has answered "Move on" / "Not now" to on this phone. */
  dismissed: Set<string>
  /** The day's trial for this plan, so opening the tab again does not read the store again. */
  trial?: { key: string; result: SmartBlockTrial }
}

export interface SmartBlockLive {
  profile: Pick<UserProfile, 'id'>
  mesocycle: MesocycleWeek[]
  planCreatedAt: string | undefined
  liveWeek: number
  today: string
  quiet: Omit<Quiet, 'testingWeek'>
  loadContext: () => Promise<PlanEditContext & { readFailed?: boolean }>
  loadFacts: (req: { from: string; to: string; mainLifts: string[] }) => Promise<SmartBlockFacts>
  /** A rehab drill the drop-extras offer must keep (the profile's flagged joints). */
  isRehab: (ex: Exercise) => boolean
  save: (weeks: MesocycleWeek[]) => Promise<void>
  show: (weeks: MesocycleWeek[]) => void
  /** The existing restart road (layoff.ts): resolves to a sentence on failure, null on success. */
  restart: () => Promise<string | null>
  memory: SmartBlockMemory
  /** Writes the dismissed scopes where they outlive the session (this phone). */
  remember?: (dismissed: Set<string>) => void
  now?: () => number
}

export type SmartBlockTrial =
  | { kind: 'none'; text: string }
  | { kind: 'quiet'; text: string }
  | { kind: 'error'; text: string }
  | { kind: 'offer'; offer: SmartOfferKind; key: string; scope: string; saw: string; change: string; yes: string; no: string; /** "repeat block 1 before stepping up": the coach card asks it. */ verb: string }

export type SmartBlockOutcome = { ok: true; text: string } | { ok: false; text: string; stale?: boolean }

export interface SmartBlockController {
  plan(): Promise<SmartBlockTrial>
  confirm(key: string): Promise<SmartBlockOutcome>
  /** "Move on" / "Not now": remembered for that block or week; nothing changes. */
  decline(key: string): void
  canUndo(): boolean
  lastApplied(): string | null
  undo(): Promise<SmartBlockOutcome>
}

// ---------------------------------------------------------------------------
// READING THE PLAN'S DAYS
// ---------------------------------------------------------------------------

const isSession = (d: WorkoutDay) => d.exercises.length > 0 || !!d.plannedActivity

/** Dates of a week's sessions (moved sessions read at the date they moved to, so a moved day is never "missed"). */
function sessionDates(live: SmartBlockLive, week: MesocycleWeek, moves: { fromDate: string; toDate: string }[]): string[] {
  const out: string[] = []
  for (const d of week.days) {
    if (!isSession(d)) continue
    const date = planDayDate(live.planCreatedAt, week.week_number, d.day)
    if (!date) continue
    const moved = moves.find(m => m.fromDate === date)
    out.push(moved ? moved.toDate : date)
  }
  return out.sort()
}

const mainLiftsOf = (weeks: MesocycleWeek[]): string[] =>
  [...new Set(weeks.flatMap(w => w.days.flatMap(d => d.exercises.filter(e => e.tier === 'tier_1_primary').map(e => e.name))))]

function weekStart(live: SmartBlockLive, weekNumber: number): string | null {
  const w = live.mesocycle.find(x => x.week_number === weekNumber)
  if (!w) return null
  const dates = w.days.map(d => planDayDate(live.planCreatedAt, weekNumber, d.day)).filter((x): x is string => !!x).sort()
  return dates[0] ?? null
}

// ---------------------------------------------------------------------------
// THE CONTROLLER
// ---------------------------------------------------------------------------

interface Worked {
  trial: SmartBlockTrial
  build?: (context: PlanEditContext) => { weeks: MesocycleWeek[]; changed: { weekNumber: number; dayName: string }[] } | null
}

export function makeSmartBlockController(live: SmartBlockLive): SmartBlockController {
  const now = live.now ?? (() => Date.now())
  const liveWeekObj = live.mesocycle.find(w => w.week_number === live.liveWeek)
  const quiet: Quiet = { ...live.quiet, testingWeek: !!liveWeekObj?.isCalibrationWeek }

  async function work(): Promise<Worked> {
    if (live.mesocycle.length === 0 || !liveWeekObj) return { trial: { kind: 'none', text: SMART_BLOCK_WORDS.nothing } }
    if (quietReason(quiet)) return { trial: { kind: 'quiet', text: SMART_BLOCK_WORDS.quiet } }
    // ONE ANSWER A WEEK: after "Move on" or an Apply this week, nothing else is offered until next week (never two offers
    // in a row: a repeated block's first week would otherwise be offered "drop the extras" for the days he missed).
    const changedThisWeek = [SMART_NOTES.repeatWeek(live.liveWeek - 1), SMART_NOTES.easierWeek, SMART_NOTES.dropExtras].some(n => liveWeekObj.coach_note?.includes(n))
      || (liveWeekObj.week_in_block === 1 && /This block repeats block \d+/.test(liveWeekObj.coach_note ?? ''))
    if (changedThisWeek || live.memory.dismissed.has(`any:week${live.liveWeek}`)) return { trial: { kind: 'none', text: SMART_BLOCK_WORDS.nothing } }
    const context = await live.loadContext()
    if (context.readFailed) return { trial: { kind: 'error', text: SMART_BLOCK_WORDS.couldNotCheck } }
    const owed = buildOwedGuard(live.mesocycle, context.calendar)
    // FROM TODAY, NOT TRAINED, NOT OWED: the only days any offer writes. A day already gone by is never rewritten.
    const changeable: DayGuard = (weekNumber, dayName) => {
      if (context.isProtected(weekNumber, dayName) || owed(weekNumber, dayName)) return false
      const date = planDayDate(live.planCreatedAt, weekNumber, dayName)
      return !date || date >= live.today
    }
    const moves = context.calendar.moves ?? []
    const liveWeek = live.liveWeek
    const prev = live.mesocycle.find(w => w.week_number === liveWeek - 1)
    const blockStart = atBlockStart(live.mesocycle, liveWeek)
    const endedWeeks = blockStart ? live.mesocycle.filter(w => w.block_number === blockStart.endedBlock) : []
    const from = blockStart ? (weekStart(live, endedWeeks[0]?.week_number ?? liveWeek) ?? live.today) : addDays(live.today, -28)
    const facts = await live.loadFacts({ from, to: live.today, mainLifts: mainLiftsOf(blockStart ? endedWeeks : [liveWeekObj, ...(prev ? [prev] : [])]) })
    if (facts.readFailed) return { trial: { kind: 'error', text: SMART_BLOCK_WORDS.couldNotCheck } }
    // NEVER TWO OFFERS AT ONCE: the long-break restart (layoff.ts) has its own card and outranks every offer here.
    if (facts.lastSessionBefore && restartStillOffered(layoffStatus(facts.lastSessionBefore, live.today).band, facts.lastSessionBefore, live.planCreatedAt ? getLocalDateString(new Date(live.planCreatedAt)) : null)) {
      return { trial: { kind: 'none', text: SMART_BLOCK_WORDS.nothing } }
    }
    const doneDates = new Set(facts.sessions.filter(s => s.date < live.today).map(s => s.date))
    const countDone = (dates: string[]) => dates.filter(d => doneDates.has(d)).length
    // TRAINED: a day gone by with a session logged on its date, or today's or a later day the store protects (a set
    // logged today). The store's own guard also protects every untrained day gone by, so it cannot tell "trained" alone.
    const trained: DayGuard = (weekNumber, dayName) => {
      const date = planDayDate(live.planCreatedAt, weekNumber, dayName)
      return date && date < live.today ? doneDates.has(date) : context.isProtected(weekNumber, dayName)
    }

    // 1. THE BLOCK-END REVIEW, at a new block's first week, before any of it is trained.
    let blockEnd: BlockEndReading | null = null
    if (blockStart && !liveWeekObj.days.some(d => trained(liveWeek, d.day))) {
      const due = endedWeeks.flatMap(w => sessionDates(live, w, moves)).filter(d => d < live.today)
      const lifts: Record<string, LiftSessionPoint[]> = {}
      const blockFrom = due[0] ?? from
      for (const [name, pts] of Object.entries(facts.lifts)) lifts[name] = pts.filter(p => p.date >= blockFrom && p.date < live.today)
      blockEnd = readBlockEnd({ scheduled: due.length, done: Math.min(due.length, countDone(due)), mainLifts: lifts })
    }

    // 3. MISSED SESSIONS, inside a block (the block-end review owns its first week).
    const dueThis = sessionDates(live, liveWeekObj, moves).filter(d => d < live.today)
    const dueLast = prev ? sessionDates(live, prev, moves) : []
    const missed = readMissed({
      dueThisWeek: dueThis.length, doneThisWeek: countDone(dueThis),
      dueLastWeek: blockStart ? 0 : dueLast.length, doneLastWeek: countDone(dueLast),
      lastWeekLight: !prev || !!prev.is_deload || !!prev.isCalibrationWeek,
    })

    // 2. AN EASIER WEEK BY NEED, never in a deload or testing week, the first session back, or twice in one block.
    const recent: Record<string, LiftSessionPoint[]> = {}
    for (const [name, pts] of Object.entries(facts.lifts)) recent[name] = pts.filter(p => p.date >= addDays(live.today, -28))
    const ratings = facts.sessions.filter(s => s.effort != null).sort((a, b) => a.date.localeCompare(b.date)).map(s => s.effort as number)
    const signs = fatigueSigns({ mainLifts: recent, ratings, restingHrRaised: facts.restingHrRaised, shortSleepRun: facts.shortSleepRun })
    const lastSession = [...doneDates].sort().pop()
    const backFromBreak = !!lastSession && daysBetween(lastSession, live.today) >= 10
    const easedThisBlock = live.mesocycle.some(w => w.block_number === liveWeekObj.block_number && (w.coach_note ?? '').includes(SMART_NOTES.easierWeek))
    const easierAllowed = weekMayEase(live.mesocycle, liveWeek) && !backFromBreak && !easedThisBlock

    const scopeOf = (k: SmartOfferKind) => (k === 'reset' || k === 'repeat_block' ? `block${blockStart?.endedBlock}` : `week${liveWeek}`)
    const dismissed = new Set<SmartOfferKind>()
    for (const k of ['reset', 'repeat_block', 'repeat_week', 'easier_week', 'drop_extras'] as const) if (live.memory.dismissed.has(`${k}:${scopeOf(k)}`)) dismissed.add(k)
    const offer = pickOffer({ blockEnd, missed, signs, easierAllowed }, quiet, dismissed)
    if (!offer) return { trial: { kind: 'none', text: SMART_BLOCK_WORDS.nothing } }
    const scope = `${offer}:${scopeOf(offer)}`
    const key = `${scope}:${live.today}`
    const W = SMART_BLOCK_WORDS
    // THE DAYS AN APPLY WROTE: from today on (a day gone by is never written, and the store protects every one of them, so
    // counting one would read as "trained since" and refuse every Undo).
    const changedDays = (weeks: MesocycleWeek[], from: number) => weeks.filter(w => w.week_number >= from).flatMap(w => w.days
      .filter(d => (planDayDate(live.planCreatedAt, w.week_number, d.day) ?? live.today) >= live.today)
      .map(d => ({ weekNumber: w.week_number, dayName: d.day })))

    if (offer === 'reset' && blockEnd) {
      return { trial: { kind: 'offer', offer, key, scope, saw: W.reset.saw(blockEnd), change: W.reset.change, verb: W.reset.verb, yes: W.reset.yes, no: W.reset.no } }
    }
    if (offer === 'repeat_block' && blockEnd && blockStart) {
      const ended = blockStart.endedBlock
      const build = (ctx: PlanEditContext) => {
        const weeks = repeatBlock(live.mesocycle, ended, (wn, dn) => changeable(wn, dn) && !ctx.isProtected(wn, dn), (wn, dn) => trained(wn, dn) || (planDayDate(live.planCreatedAt, wn, dn) ?? '') >= live.today && ctx.isProtected(wn, dn))
        return weeks ? { weeks, changed: changedDays(weeks, liveWeek) } : null
      }
      if (!build(context)) return { trial: { kind: 'none', text: W.nothing } }
      return { trial: { kind: 'offer', offer, key, scope, saw: W.repeat_block.saw(blockEnd), change: W.repeat_block.change(ended, live.mesocycle.length + endedWeeks.length), verb: W.repeat_block.verb(ended), yes: W.repeat_block.yes, no: W.repeat_block.no }, build }
    }
    if (offer === 'repeat_week' && prev) {
      const build = (ctx: PlanEditContext) => {
        const weeks = repeatWeek(live.mesocycle, liveWeek, (wn, dn) => changeable(wn, dn) && !ctx.isProtected(wn, dn), (wn, dn) => trained(wn, dn) || (planDayDate(live.planCreatedAt, wn, dn) ?? '') >= live.today && ctx.isProtected(wn, dn))
        return weeks ? { weeks, changed: changedDays(weeks.filter(w => w.week_number === liveWeek), liveWeek) } : null
      }
      if (!build(context)) return { trial: { kind: 'none', text: W.nothing } }
      return { trial: { kind: 'offer', offer, key, scope, saw: W.repeat_week.saw(prev.week_number, dueLast.length), change: W.repeat_week.change, verb: W.repeat_week.verb, yes: W.repeat_week.yes, no: W.repeat_week.no }, build }
    }
    if (offer === 'easier_week') {
      const falling = Object.entries(recent).filter(([, pts]) => repsFallingTwiceRunning(pts)).map(([n]) => n)
      const build = (ctx: PlanEditContext) => {
        const r = easierWeek(live.mesocycle, liveWeek, (wn, dn) => changeable(wn, dn) && !ctx.isProtected(wn, dn))
        return r ? { weeks: r.weeks, changed: r.days.map(dayName => ({ weekNumber: liveWeek, dayName })) } : null
      }
      if (!build(context)) return { trial: { kind: 'none', text: W.nothing } }
      return { trial: { kind: 'offer', offer, key, scope, saw: W.easier_week.saw(signs, falling), change: W.easier_week.change, verb: W.easier_week.verb, yes: W.easier_week.yes, no: W.easier_week.no }, build }
    }
    if (offer === 'drop_extras') {
      const build = (ctx: PlanEditContext) => {
        const r = dropExtras(live.mesocycle, liveWeek, (wn, dn) => changeable(wn, dn) && !ctx.isProtected(wn, dn), live.isRehab)
        return r ? { weeks: r.weeks, changed: r.days.map(dayName => ({ weekNumber: liveWeek, dayName })) } : null
      }
      if (!build(context)) return { trial: { kind: 'none', text: W.nothing } }
      return { trial: { kind: 'offer', offer, key, scope, saw: W.drop_extras.saw(dueThis.length - countDone(dueThis)), change: W.drop_extras.change, verb: W.drop_extras.verb, yes: W.drop_extras.yes, no: W.drop_extras.no }, build }
    }
    return { trial: { kind: 'none', text: W.nothing } }
  }

  const undoable = () => !!live.memory.landing && now() - live.memory.landing.at <= SMART_BLOCK_UNDO_MS

  return {
    async plan() {
      const cacheKey = `${live.today}|${live.liveWeek}|${[...live.memory.dismissed].join(',')}|${JSON.stringify(fingerprintWeeks(live.mesocycle))}`
      // QUIET IS ASKED EVERY TIME (a red flag or a pause since the morning ends every offer at once).
      if (quietReason(quiet)) return { kind: 'quiet', text: SMART_BLOCK_WORDS.quiet }
      if (live.memory.trial?.key === cacheKey) return live.memory.trial.result
      try {
        const result = (await work()).trial
        if (result.kind !== 'error') live.memory.trial = { key: cacheKey, result }
        return result
      } catch (err) {
        console.error('Smart block trial failed:', err)
        return { kind: 'error', text: SMART_BLOCK_WORDS.couldNotCheck }
      }
    },
    async confirm(key) {
      try {
        // RE-WORKED AT THE TAP: the offer must still be the one on the card (a session logged since, a pause, a new day).
        const w = await work()
        if (w.trial.kind !== 'offer' || w.trial.key !== key) return { ok: false, stale: true, text: w.trial.kind === 'error' ? w.trial.text : SMART_BLOCK_WORDS.stale }
        if (w.trial.offer === 'reset') {
          const failed = await live.restart()
          return failed ? { ok: false, text: failed } : { ok: true, text: SMART_BLOCK_WORDS.reset.applied }
        }
        const context = await live.loadContext()
        if (context.readFailed) return { ok: false, text: SMART_BLOCK_WORDS.couldNotCheck }
        const built = w.build?.(context)
        if (!built) return { ok: false, stale: true, text: SMART_BLOCK_WORDS.stale }
        try { await live.save(built.weeks) } catch (err) {
          console.error('Saving the smart block change failed:', err)
          return { ok: false, text: SMART_BLOCK_WORDS.failed }
        }
        const text = w.trial.offer === 'repeat_block' ? SMART_BLOCK_WORDS.repeat_block.applied(Number(/block(\d+)/.exec(w.trial.scope)?.[1] ?? 0))
          : w.trial.offer === 'repeat_week' ? SMART_BLOCK_WORDS.repeat_week.applied
            : w.trial.offer === 'easier_week' ? SMART_BLOCK_WORDS.easier_week.applied
              : SMART_BLOCK_WORDS.drop_extras.applied
        live.memory.trial = undefined
        live.memory.landing = {
          previous: live.mesocycle, after: fingerprintWeeks(built.weeks),
          weeks: built.weeks.filter(x => x.week_number >= live.liveWeek).map(x => x.week_number),
          changedDays: built.changed, text, at: now(),
        }
        live.show(built.weeks)
        return { ok: true, text }
      } catch (err) {
        console.error('Smart block change failed:', err)
        return { ok: false, text: SMART_BLOCK_WORDS.failed }
      }
    },
    decline(key) {
      const scope = key.replace(/:\d{4}-\d{2}-\d{2}$/, '')
      live.memory.dismissed.add(scope)
      live.memory.dismissed.add(`any:week${live.liveWeek}`)
      live.memory.trial = undefined
      live.remember?.(live.memory.dismissed)
    },
    canUndo: undoable,
    lastApplied: () => (undoable() ? live.memory.landing!.text : null),
    async undo() {
      const l = live.memory.landing
      if (!l) return { ok: false, text: SMART_BLOCK_WORDS.noUndo }
      if (now() - l.at > SMART_BLOCK_UNDO_MS) return { ok: false, text: SMART_BLOCK_WORDS.undoTooLate }
      if (!undoStillFits(l.after, live.mesocycle, l.weeks)) return { ok: false, text: SMART_BLOCK_WORDS.changedSince }
      try {
        const context = await live.loadContext()
        if (context.readFailed) return { ok: false, text: SMART_BLOCK_WORDS.couldNotCheck }
        if (l.changedDays.some(d => context.isProtected(d.weekNumber, d.dayName))) return { ok: false, text: SMART_BLOCK_WORDS.trainedSince }
        await live.save(l.previous)
      } catch (err) {
        console.error('Putting the plan back failed:', err)
        return { ok: false, text: SMART_BLOCK_WORDS.failed }
      }
      live.memory.landing = null
      live.memory.trial = undefined
      live.show(l.previous)
      return { ok: true, text: SMART_BLOCK_WORDS.undone }
    },
  }
}
