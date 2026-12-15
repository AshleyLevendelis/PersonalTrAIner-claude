// ---------------------------------------------------------------------------
// THE READINESS CHECK-IN: THE ONE CONTROLLER (docs/plans/readiness-checkin.md; his 15 Dec 2026 "When signs look off").
//
// The Exercise card and the coach's propose_readiness_lighter go through this, phase 1's pattern (smart-blocks-
// controller.ts): one reading of whether to ask, one decision from the answers, one trial, one Apply, one Undo. Nothing
// changes until he taps. Today only. The answers are kept on this phone for today and told to the coach.
// ---------------------------------------------------------------------------

import type { MesocycleWeek, UserProfile, WorkoutDay } from './types'
import type { PlanEditContext } from './plan-adaptations'
import type { SmartBlockFacts } from './smart-blocks-controller'
import { planDayDate } from './plan-guard'
import { addDays, daysBetween } from './session-move'
import { layoffStatus } from './layoff'
import { restartStillOffered } from './plan-restart'
import { getLocalDateString } from './dev-clock'
import { SMART_NOTES } from './smart-blocks-apply'
import { quietReason, type Quiet } from './smart-blocks'
import { dayFingerprint, undoLighterToday } from './lighter-today'
import { READINESS_WORDS } from './coach-voice'
import {
  planReadinessLighter, readinessCoachLine, readinessFromWords, readinessSigns, readinessVerdict, SIGNS_TO_ASK,
  type ReadinessAnswers, type ReadinessOutcome, type ReadinessRecord, type ReadinessSign,
} from './readiness'

export const READINESS_UNDO_MS = 10 * 60 * 1000

export interface ReadinessMemory {
  /** Today's check-in on this phone (null: none yet). */
  record: ReadinessRecord | null
  landing: { previous: MesocycleWeek[]; weekNumber: number; dayName: string; left: string; at: number } | null
}

export interface ReadinessLive {
  profile: UserProfile
  mesocycle: MesocycleWeek[]
  planCreatedAt: string | undefined
  liveWeek: number
  today: string
  quiet: Omit<Quiet, 'testingWeek' | 'restartOffered'>
  /** Phase 1's facts (smart-blocks-facts.ts), with the phone's sleep and resting heart rate where read. */
  loadFacts: (req: { from: string; to: string; mainLifts: string[] }) => Promise<SmartBlockFacts>
  /** Phase 1's card has an offer up: never two offers at once. A failed read answers true (nothing is asked). */
  otherOffer: () => Promise<boolean>
  loadContext: () => Promise<PlanEditContext & { readFailed?: boolean }>
  save: (weeks: MesocycleWeek[]) => Promise<void>
  show: (weeks: MesocycleWeek[]) => void
  memory: ReadinessMemory
  /** Writes today's record where it outlives the session (this phone). */
  remember?: (r: ReadinessRecord) => void
  now?: () => number
}

export type ReadinessDue =
  | { ask: false; reason: string }
  | { ask: true; signs: ReadinessSign[]; intro: string }

export type ReadinessTrial =
  | { kind: 'offer'; key: string; saw: string; change: string; lines: string[]; yes: string; no: string; verb: string }
  | { kind: 'as_planned'; text: string }
  | { kind: 'hurts'; text: string }
  | { kind: 'quiet'; text: string }
  | { kind: 'none'; text: string }
  | { kind: 'error'; text: string }

export type ReadinessOutcomeResult = { ok: true; text: string } | { ok: false; text: string; stale?: boolean }

export interface ReadinessController {
  /** Should the screen ask today? */
  due(): Promise<ReadinessDue>
  /** His taps on the screen: the decision, and the offer when the answers call for one. */
  answer(answers: ReadinessAnswers): Promise<ReadinessTrial>
  /** His message in the chat, read by the app: the same decision. */
  fromChat(message: string): Promise<ReadinessTrial>
  confirm(key: string): Promise<ReadinessOutcomeResult>
  decline(): void
  skip(): void
  /** "Something hurts": recorded, nothing offered; the screen opens the one pain triage. */
  hurts(): void
  canUndo(): boolean
  undo(): Promise<ReadinessOutcomeResult>
  record(): ReadinessRecord | null
  coachLine(): string
}

const ACTIVE_OUTCOMES: readonly ReadinessOutcome[] = ['offered']

export function makeReadinessController(live: ReadinessLive): ReadinessController {
  const now = live.now ?? (() => Date.now())
  const week = live.mesocycle.find(w => w.week_number === live.liveWeek)
  const quiet: Quiet = { ...live.quiet, testingWeek: !!week?.isCalibrationWeek, restartOffered: false }
  const W = READINESS_WORDS

  /** TODAY'S SESSION, by its plan date: a day of this week whose date is today and that holds work. */
  const target = (weeks: MesocycleWeek[] = live.mesocycle): { weekNumber: number; dayName: string; day: WorkoutDay } | null => {
    const w = weeks.find(x => x.week_number === live.liveWeek)
    const day = w?.days.find(d => planDayDate(live.planCreatedAt, live.liveWeek, d.day) === live.today && d.exercises.length > 0)
    return w && day ? { weekNumber: w.week_number, dayName: day.day, day } : null
  }

  const keep = (r: ReadinessRecord) => { live.memory.record = r; live.remember?.(r) }
  const todays = () => (live.memory.record?.date === live.today ? live.memory.record : null)
  const setOutcome = (outcome: ReadinessOutcome, answers?: Partial<ReadinessAnswers>, from: 'screen' | 'chat' = todays()?.from ?? 'screen') =>
    keep({ date: live.today, answers: answers ?? todays()?.answers ?? {}, outcome, from })

  /** The day as it stands: nothing about it may be lighter already, started or eased by phase 1. */
  const dayBlocked = async (): Promise<string | null> => {
    const t = target()
    if (!t) return W.noSession
    if (week?.is_deload) return 'deload'
    if (t.day.lightened_today || t.day.lightened_from) return 'already lighter'
    if ((week?.coach_note ?? '').includes(SMART_NOTES.easierWeek)) return 'already lighter'
    const ctx = await live.loadContext()
    if (ctx.readFailed) return W.couldNotCheck
    if (ctx.isProtected(t.weekNumber, t.dayName)) return W.started
    return null
  }

  const trialFor = (answers: Partial<ReadinessAnswers>, from: 'screen' | 'chat'): ReadinessTrial => {
    const verdict = readinessVerdict(answers)
    if (verdict.kind === 'as_planned') {
      setOutcome('as_planned', answers, from)
      return { kind: 'as_planned', text: verdict.score === 0 ? W.plannedFresh : W.planned }
    }
    const t = target()
    if (!t) return { kind: 'none', text: W.noSession }
    const plan = planReadinessLighter({ mesocycle: live.mesocycle, profile: live.profile, weekNumber: t.weekNumber, dayName: t.dayName })
    if (!plan.ok) { setOutcome('as_planned', answers, from); return { kind: 'as_planned', text: plan.refusal } }
    setOutcome('offered', answers, from)
    return { kind: 'offer', key: `readiness:${live.today}:${t.weekNumber}:${t.dayName}:${plan.fingerprint}`, saw: from === 'chat' ? W.offerSawChat : W.offerSaw, change: W.offerChange, lines: plan.lines, yes: W.yes, no: W.no, verb: W.offerVerb }
  }

  const undoable = () => !!live.memory.landing && now() - live.memory.landing.at <= READINESS_UNDO_MS

  return {
    async due() {
      try {
        if (quietReason(quiet)) return { ask: false, reason: 'quiet' }
        if (todays()) return { ask: false, reason: 'answered today' }
        if (!week || week.isCalibrationWeek) return { ask: false, reason: 'testing week' }
        const blocked = await dayBlocked()
        if (blocked) return { ask: false, reason: blocked }
        if (await live.otherOffer()) return { ask: false, reason: 'another offer' }
        const t = target()!
        const prev = live.mesocycle.find(x => x.week_number === live.liveWeek - 1)
        const lifts = [...new Set([...t.day.exercises, ...(week.days.flatMap(d => d.exercises)), ...(prev?.days.flatMap(d => d.exercises) ?? [])].filter(e => e.tier === 'tier_1_primary').map(e => e.name))]
        const facts = await live.loadFacts({ from: addDays(live.today, -28), to: live.today, mainLifts: lifts })
        if (facts.readFailed) return { ask: false, reason: 'read failed' }
        // THE LONG-BREAK RESTART OUTRANKS EVERYTHING, and the first session back from a break is already eased (layoff.ts).
        if (facts.lastSessionBefore) {
          if (restartStillOffered(layoffStatus(facts.lastSessionBefore, live.today).band, facts.lastSessionBefore, live.planCreatedAt ? getLocalDateString(new Date(live.planCreatedAt)) : null)) return { ask: false, reason: 'restart offered' }
          if (daysBetween(facts.lastSessionBefore, live.today) >= 10) return { ask: false, reason: 'back from a break' }
        }
        const signs = readinessSigns({ today: live.today, days: facts.days, lifts: facts.lifts, restingHrRaised: facts.restingHrRaised, shortSleepRun: facts.shortSleepRun })
        if (signs.length < SIGNS_TO_ASK) return { ask: false, reason: 'no signs' }
        return { ask: true, signs, intro: W.intro(signs.map(s => W.why[s])) }
      } catch (err) {
        console.error('Readiness check failed:', err)
        return { ask: false, reason: 'error' }
      }
    },
    async answer(answers) {
      if (quietReason(quiet)) return { kind: 'quiet', text: W.quiet }
      return trialFor(answers, 'screen')
    },
    async fromChat(message) {
      if (quietReason(quiet)) return { kind: 'quiet', text: W.quiet }
      const read = readinessFromWords(message)
      if (read.pain) { setOutcome('hurts', { ...todays()?.answers, ...read.answers }, 'chat'); return { kind: 'hurts', text: W.hurtsQuestion } }
      const blocked = await dayBlocked().catch(() => W.couldNotCheck)
      if (blocked === W.noSession || blocked === W.started || blocked === W.couldNotCheck) return { kind: blocked === W.couldNotCheck ? 'error' : 'none', text: blocked }
      if (blocked) return { kind: 'none', text: W.nothingToLighten }
      // HIS WORDS WIN over this morning's taps where they say something; the taps fill the rest.
      return trialFor({ ...todays()?.answers, ...read.answers }, 'chat')
    },
    async confirm(key) {
      try {
        if (quietReason(quiet)) return { ok: false, stale: true, text: W.quiet }
        const t = target()
        if (!t) return { ok: false, stale: true, text: W.noSession }
        const ctx = await live.loadContext()
        if (ctx.readFailed) return { ok: false, text: W.couldNotCheck }
        if (ctx.isProtected(t.weekNumber, t.dayName)) return { ok: false, stale: true, text: W.started }
        const plan = planReadinessLighter({ mesocycle: live.mesocycle, profile: live.profile, weekNumber: t.weekNumber, dayName: t.dayName })
        if (!plan.ok || `readiness:${live.today}:${t.weekNumber}:${t.dayName}:${plan.fingerprint}` !== key) return { ok: false, stale: true, text: W.stale }
        try { await live.save(plan.mesocycle) } catch (err) {
          console.error('Saving the lighter session failed:', err)
          return { ok: false, text: W.failed }
        }
        const after = plan.mesocycle.find(w => w.week_number === t.weekNumber)?.days.find(d => d.day === t.dayName)
        live.memory.landing = { previous: live.mesocycle, weekNumber: t.weekNumber, dayName: t.dayName, left: after ? dayFingerprint(after) : '', at: now() }
        setOutcome('applied')
        live.show(plan.mesocycle)
        return { ok: true, text: W.applied }
      } catch (err) {
        console.error('Readiness change failed:', err)
        return { ok: false, text: W.failed }
      }
    },
    decline() { if (!todays() || ACTIVE_OUTCOMES.includes(todays()!.outcome)) setOutcome('declined') },
    skip() { if (!todays()) setOutcome('skipped', {}) },
    hurts() { setOutcome('hurts') },
    canUndo: undoable,
    async undo() {
      const l = live.memory.landing
      if (!l) return { ok: false, text: W.noUndo }
      if (now() - l.at > READINESS_UNDO_MS) return { ok: false, text: W.undoTooLate }
      try {
        const ctx = await live.loadContext()
        if (ctx.readFailed) return { ok: false, text: W.couldNotCheck }
        if (ctx.isProtected(l.weekNumber, l.dayName)) return { ok: false, text: W.trainedSince }
        // lighter-today's own put-back: only while the day is as the Apply left it (his 29 Oct Undo rule).
        const back = undoLighterToday(live.mesocycle, l.weekNumber, l.dayName, 0)
        if (!back.ok) return { ok: false, text: back.refusal }
        await live.save(back.mesocycle)
        live.memory.landing = null
        setOutcome('undone')
        live.show(back.mesocycle)
        return { ok: true, text: W.undone }
      } catch (err) {
        console.error('Putting today back failed:', err)
        return { ok: false, text: W.failed }
      }
    },
    record: todays,
    coachLine: () => readinessCoachLine(todays(), live.today),
  }
}
