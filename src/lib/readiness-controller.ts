// ---------------------------------------------------------------------------
// THE READINESS CHECK-IN: THE ONE CONTROLLER (docs/plans/readiness-checkin.md; his 15 Dec 2026 "When signs look off").
//
// The Exercise card and the coach's propose_readiness_lighter go through this, phase 1's pattern (smart-blocks-
// controller.ts): one reading of whether to ask, one decision from the answers, one trial, one Apply, one Undo. Nothing
// changes until he taps. Today only. The answers are kept on this phone for today and told to the coach.
// ---------------------------------------------------------------------------

import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import type { PlanEditContext } from './plan-adaptations'
import type { SmartBlockFacts } from './smart-blocks-controller'
import { planRowsOnDate } from './plan-guard'
import { addDays, daysBetween } from './session-move'
import { layoffStatus } from './layoff'
import { restartStillOffered } from './plan-restart'
import { getLocalDateString } from './dev-clock'
import { dayAlreadyLightened, weekAlreadyEased } from './smart-blocks-apply'
import { quietReason, type Quiet } from './smart-blocks'
import { CHANGED_SINCE, undoLighterToday } from './lighter-today'
import { READINESS_WORDS } from './coach-voice'
import {
  planReadinessLighter, readinessCoachLine, readinessFromWords, readinessDecision, readinessReason, readinessSigns, readinessVerdict, SIGNS_TO_ASK,
  type ReadinessAnswers, type ReadinessFeeling, type ReadinessOutcome, type ReadinessRecord, type ReadinessSign,
} from './readiness'

const READINESS_UNDO_MS = 10 * 60 * 1000

export interface ReadinessMemory {
  /** Today's check-in on this phone (null: none yet). */
  record: ReadinessRecord | null
  /** `left` is fullDayPrint of the day as Apply left it: Undo refuses once it reads differently. */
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
  /** `closedDates`: days marked missed, rested or swapped (plan-edit-context.ts); today in it has nothing to lighten. */
  loadContext: () => Promise<PlanEditContext & { readFailed?: boolean; closedDates?: ReadonlySet<string> }>
  /** A rehab drill for a flagged joint (smart-blocks-live.ts rehabCheckFor): kept as it is on a lighter day. */
  isRehab?: (ex: Exercise) => boolean
  save: (weeks: MesocycleWeek[]) => Promise<void>
  show: (weeks: MesocycleWeek[]) => void
  memory: ReadinessMemory
  /** Writes today's record where it outlives the session (this phone). */
  remember?: (r: ReadinessRecord) => void
  now?: () => number
}

export type ReadinessDue =
  | { ask: false; reason: string }
  /** `reason`: a few words for the sign that raised it. */
  | { ask: true; signs: ReadinessSign[]; reason: string }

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
  /** His one tap on the screen: "flat" brings the offer. */
  answer(feeling: ReadinessFeeling): Promise<ReadinessTrial>
  /** His message in the chat, read by the app: the same decision. */
  fromChat(message: string): Promise<ReadinessTrial>
  confirm(key: string): Promise<ReadinessOutcomeResult>
  /** "Train as planned" on the screen, or "Not now" on the chat's card: kept for today, honoured on both surfaces. */
  decline(): void
  /** He started his session without answering. */
  skip(): void
  /** "Something hurts": recorded, nothing offered; the screen opens the one pain triage. */
  hurts(): void
  canUndo(): boolean
  undo(): Promise<ReadinessOutcomeResult>
  record(): ReadinessRecord | null
  coachLine(): string
}

const ACTIVE_OUTCOMES: readonly ReadinessOutcome[] = ['offered']

/**
 * THE WHOLE DAY AS IT STANDS, fuller than lighter-today's dayFingerprint (names and sets): a second "make it easier", a
 * weight, reps, rest or effort edit after Apply all change it, so Undo never reverts what he did since (item 6).
 */
export function fullDayPrint(day: WorkoutDay | null | undefined): string {
  if (!day) return ''
  return JSON.stringify(day.exercises.map(e => [e.name, e.sets ?? 0, e.reps ?? '', e.suggested_load_kg ?? null, e.intensity ?? '', e.rest ?? '', e.tier ?? '']))
}

interface Target { weekNumber: number; dayName: string; day: WorkoutDay }
type Gate =
  | { ok: true; t: Target; facts: SmartBlockFacts }
  | { ok: false; reason: string; kind: 'quiet' | 'none' | 'error'; text: string }

export function makeReadinessController(live: ReadinessLive): ReadinessController {
  const now = live.now ?? (() => Date.now())
  const week = live.mesocycle.find(w => w.week_number === live.liveWeek)
  const quiet: Quiet = { ...live.quiet, testingWeek: !!week?.isCalibrationWeek, restartOffered: false }
  const W = READINESS_WORDS

  /**
   * TODAY'S SESSION AS THE EXERCISE TAB RESOLVES IT (the lead's review, item 2): plan-guard's planRowsOnDate, which reads
   * the plan's week by date and the session moves through session-move's sessionForDate. A session moved ONTO today is
   * that session (its own plan row); a session moved AWAY from today leaves nothing. This plan week first.
   */
  const resolveToday = (ctx: PlanEditContext): Target | null => {
    const rows = planRowsOnDate(live.mesocycle, ctx.calendar, live.today)
    const row = rows.find(r => r.weekNumber === live.liveWeek) ?? rows[0]
    const day = row ? live.mesocycle.find(w => w.week_number === row.weekNumber)?.days.find(d => d.day === row.dayName) : undefined
    return row && day && day.exercises.length > 0 ? { weekNumber: row.weekNumber, dayName: row.dayName, day } : null
  }

  const keep = (r: ReadinessRecord) => { live.memory.record = r; live.remember?.(r) }
  const todays = () => (live.memory.record?.date === live.today ? live.memory.record : null)
  const declinedToday = () => todays()?.outcome === 'declined'
  type Said = Pick<ReadinessRecord, 'feeling' | 'answers'>
  const setOutcome = (outcome: ReadinessOutcome, said?: Said, from: 'screen' | 'chat' = todays()?.from ?? 'screen') => {
    const { feeling, answers } = said ?? todays() ?? { answers: {} as Partial<ReadinessAnswers> }
    keep({ date: live.today, ...(feeling ? { feeling } : {}), answers, outcome, from })
  }

  const no = (reason: string, kind: 'quiet' | 'none' | 'error', text: string): Gate => ({ ok: false, reason, kind, text })

  /**
   * THE QUIET CONDITIONS, IN ONE PLACE (the lead's review, item 1): due() on the screen, fromChat() for the coach's card
   * and confirm() at the tap all ask this, so the chat can never offer what the screen would not, and an Apply never
   * lands on a day that has changed underneath it. Nothing is offered when: quiet (paused, pregnant, red flag, testing
   * week); the plan can't be read; today has no session (a rest day, or its session was moved away); today is marked
   * missed, rested or swapped; it is a deload; the day or week is already lighter (either phase, dayAlreadyLightened /
   * weekAlreadyEased); today is started; phase 1 has an offer up; the long-break restart is offered; or it is the first
   * session back from a break (already eased, layoff.ts).
   */
  const gate = async (): Promise<Gate> => {
    if (quietReason(quiet)) return no('quiet', 'quiet', W.quiet)
    if (!week) return no('no week', 'none', W.noSession)
    const ctx = await live.loadContext()
    if (ctx.readFailed) return no('read failed', 'error', W.couldNotCheck)
    if (ctx.closedDates?.has(live.today)) return no('marked missed or rest', 'none', W.noSession)
    const t = resolveToday(ctx)
    if (!t) return no(W.noSession, 'none', W.noSession)
    const tWeek = live.mesocycle.find(w => w.week_number === t.weekNumber)
    if (tWeek?.isCalibrationWeek) return no('testing week', 'quiet', W.quiet)
    if (tWeek?.is_deload) return no('deload', 'none', W.nothingToLighten)
    if (dayAlreadyLightened(t.day) || weekAlreadyEased(tWeek)) return no('already lighter', 'none', W.nothingToLighten)
    if (ctx.isProtected(t.weekNumber, t.dayName)) return no(W.started, 'none', W.started)
    if (await live.otherOffer()) return no('another offer', 'none', W.otherOffer)
    const prev = live.mesocycle.find(x => x.week_number === t.weekNumber - 1)
    const lifts = [...new Set([...t.day.exercises, ...(tWeek?.days.flatMap(d => d.exercises) ?? []), ...(prev?.days.flatMap(d => d.exercises) ?? [])].filter(e => e.tier === 'tier_1_primary').map(e => e.name))]
    const facts = await live.loadFacts({ from: addDays(live.today, -28), to: live.today, mainLifts: lifts })
    if (facts.readFailed) return no('read failed', 'error', W.couldNotCheck)
    // THE LONG-BREAK RESTART OUTRANKS EVERYTHING, and the first session back from a break is already eased (layoff.ts).
    if (facts.lastSessionBefore) {
      if (restartStillOffered(layoffStatus(facts.lastSessionBefore, live.today).band, facts.lastSessionBefore, live.planCreatedAt ? getLocalDateString(new Date(live.planCreatedAt)) : null)) return no('restart offered', 'none', W.restartOffered)
      if (daysBetween(facts.lastSessionBefore, live.today) >= 10) return no('back from a break', 'none', W.backFromBreak)
    }
    return { ok: true, t, facts }
  }

  const planFor = (t: Target) => planReadinessLighter({ mesocycle: live.mesocycle, profile: live.profile, weekNumber: t.weekNumber, dayName: t.dayName, isRehab: live.isRehab })
  const keyFor = (t: Target, fingerprint: string) => `readiness:${live.today}:${t.weekNumber}:${t.dayName}:${fingerprint}`

  const trialFor = (t: Target, said: Said, from: 'screen' | 'chat'): ReadinessTrial => {
    // HIS DECLINE STANDS until a new card is built from what he says now: "train as planned" again never wipes it, or the
    // morning's card could still be applied (found by the gate's own decline case).
    const planned: ReadinessOutcome = declinedToday() ? 'declined' : 'as_planned'
    if (readinessDecision(said.feeling, said.answers) === 'as_planned') {
      setOutcome(planned, said, from)
      return { kind: 'as_planned', text: readinessVerdict(said.answers).score === 0 ? W.plannedFresh : W.planned }
    }
    const plan = planFor(t)
    if (!plan.ok) { setOutcome(planned, said, from); return { kind: 'as_planned', text: plan.refusal } }
    setOutcome('offered', said, from)
    return { kind: 'offer', key: keyFor(t, plan.fingerprint), saw: W.offerSawChat, change: W.offerChange, lines: plan.lines, yes: W.yes, no: W.no, verb: W.offerVerb }
  }

  const undoable = () => !!live.memory.landing && now() - live.memory.landing.at <= READINESS_UNDO_MS

  return {
    async due() {
      try {
        if (quietReason(quiet)) return { ask: false, reason: 'quiet' }
        if (todays()) return { ask: false, reason: 'answered today' }
        const g = await gate()
        if (!g.ok) return { ask: false, reason: g.reason }
        const signs = readinessSigns({ today: live.today, days: g.facts.days, lifts: g.facts.lifts, restingHrRaised: g.facts.restingHrRaised, shortSleepRun: g.facts.shortSleepRun })
        if (signs.length < SIGNS_TO_ASK) return { ask: false, reason: 'no signs' }
        return { ask: true, signs, reason: readinessReason(signs, g.facts.days, live.today) }
      } catch (err) {
        console.error('Readiness check failed:', err)
        return { ask: false, reason: 'error' }
      }
    },
    async answer(feeling) {
      try {
        const g = await gate()
        if (!g.ok) return { kind: g.kind, text: g.text }
        return trialFor(g.t, { feeling, answers: {} }, 'screen')
      } catch (err) {
        console.error('Readiness answer failed:', err)
        return { kind: 'error', text: W.couldNotCheck }
      }
    },
    async fromChat(message) {
      if (quietReason(quiet)) return { kind: 'quiet', text: W.quiet }
      const read = readinessFromWords(message)
      // AFTER "KEEP IT AS PLANNED" (screen) OR "NOT NOW" (chat) TODAY, this morning's tap is his answer and is never
      // read again (item 7): only what he says now can build a card.
      const morning = declinedToday() ? null : todays()
      const said: Said = { feeling: morning?.feeling, answers: { ...morning?.answers, ...read.answers } }
      // A PAIN WORD NEVER CLEARS A DECLINE (the lead's re-review, 15 Dec 2026): the triage question is asked, and a card from
      // before "Train as planned" stays unapplied.
      if (read.pain) { if (!declinedToday()) setOutcome('hurts', said, 'chat'); return { kind: 'hurts', text: W.hurtsQuestion } }
      let g: Gate
      try { g = await gate() } catch { g = no('error', 'error', W.couldNotCheck) }
      if (!g.ok) return { kind: g.kind, text: g.text }
      // HIS WORDS WIN over this morning's tap where they say something; "a bit flat" stands behind the rest.
      return trialFor(g.t, said, 'chat')
    },
    async confirm(key) {
      try {
        // A CARD FROM BEFORE HE CHOSE "TRAIN AS PLANNED" is not applied (item 7).
        if (declinedToday()) return { ok: false, stale: true, text: W.declined }
        const g = await gate()
        if (!g.ok) return { ok: false, stale: g.kind !== 'error', text: g.text }
        const t = g.t
        const plan = planFor(t)
        if (!plan.ok || keyFor(t, plan.fingerprint) !== key) return { ok: false, stale: true, text: W.stale }
        try { await live.save(plan.mesocycle) } catch (err) {
          console.error('Saving the lighter session failed:', err)
          return { ok: false, text: W.failed }
        }
        const after = plan.mesocycle.find(w => w.week_number === t.weekNumber)?.days.find(d => d.day === t.dayName)
        live.memory.landing = { previous: live.mesocycle, weekNumber: t.weekNumber, dayName: t.dayName, left: fullDayPrint(after), at: now() }
        setOutcome('applied')
        live.show(plan.mesocycle)
        return { ok: true, text: W.applied }
      } catch (err) {
        console.error('Readiness change failed:', err)
        return { ok: false, text: W.failed }
      }
    },
    decline() { if (!todays() || ACTIVE_OUTCOMES.includes(todays()!.outcome)) setOutcome('declined') },
    skip() { if (!todays()) setOutcome('skipped', { answers: {} }) },
    hurts() { if (!declinedToday()) setOutcome('hurts') },
    canUndo: undoable,
    async undo() {
      const l = live.memory.landing
      if (!l) return { ok: false, text: W.noUndo }
      if (now() - l.at > READINESS_UNDO_MS) return { ok: false, text: W.undoTooLate }
      // ONLY WHILE THE DAY IS AS APPLY LEFT IT (item 6): a second "make it easier", a weight or reps edit since, and the
      // day stays as he has it, in lighter-today's own words.
      const nowDay = live.mesocycle.find(w => w.week_number === l.weekNumber)?.days.find(d => d.day === l.dayName)
      if (fullDayPrint(nowDay) !== l.left) return { ok: false, text: CHANGED_SINCE }
      try {
        const ctx = await live.loadContext()
        if (ctx.readFailed) return { ok: false, text: W.couldNotCheck }
        if (ctx.isProtected(l.weekNumber, l.dayName)) return { ok: false, text: W.trainedSince }
        // lighter-today's own put-back: only while the day is as the Apply left it (his 29 Oct Undo rule).
        const back = undoLighterToday(live.mesocycle, l.weekNumber, l.dayName, 0, { profile: live.profile })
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
