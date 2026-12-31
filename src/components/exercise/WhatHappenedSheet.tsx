// ---------------------------------------------------------------------------
// WHAT HAPPENED TO THIS SESSION — the five verbs, on the screen.
//
// Ashley, 10 Sep 2026, from the must-have audit: four of these existed as
// coach tools only (move, rest day, something else instead, did it elsewhere)
// and "missed" existed nowhere — the week strip guessed it once the date had
// passed, and the coach's only offer for such a day rewrote it as a rest.
//
// Every verb here writes through the SAME function the coach's confirm card
// calls (daily-tracking's four day-flag writers, set-log-store's history
// writer, the cardio log), so the two surfaces cannot disagree about a day.
// Her ruling on the one new fact: a missed day stays missed — it is never
// folded into rest, and after recording it the sheet offers to move the work,
// which changes where it is owed, not whether the day was missed.
//
// Two things deliberately NOT here. "I did it, not in the app" for TODAY —
// the history writer refuses today by design (it protects the live session),
// and today's grid is right underneath; the sheet says so. And a shortcut
// that marks a day done with nothing in it — an empty finished session is not
// done (Ashley, 3 Sep), and no number is ever invented (log-correction).
// ---------------------------------------------------------------------------
import { useEffect, useMemo, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { markSessionCompleted, setDeliberateRest, setMarkedMissed, setSessionMove, setSwappedForActivity, writeDayChange } from '@/lib/daily-tracking'
import { ensureSessionSynced, prescriptionUnit, writeHistoricalSession, type SetUnit } from '@/lib/set-log-store'
import { isPlausibleCardioDuration, saveCardioLog } from '@/lib/cardio-log-store'
import { rpeToStore, type EffortKey } from '@/lib/cardio-effort'
import { EffortBox } from './CardioSetRow'
import { isHeldRecord } from '@/lib/gp-held-day'
import { planDayChange, resolveMoveTarget, sessionForDate, type DayChange, type MoveTarget, type MoveWrite, type SessionMove } from '@/lib/session-move'
import { swapNote } from '@/lib/missed-day'
import { getExerciseEntry, getExerciseId } from '@/lib/exercise-db'
import { isExternallyLoaded } from '@/lib/load-prescription'
import type { TrainingWeekDay } from '@/hooks/useTrainingWeek'
import type { WorkoutDay } from '@/lib/types'
import { dayLengthParts } from '@/lib/session-duration'
import { SHORTEST_VERSION_MINUTES } from '@/lib/exercise-plan'
import { dayVerbs, dayHasSession, type DayVerb } from '@/lib/day-verbs'
import { buildSessionKindTodayProposal, type SessionKind, type SessionKindOption, type SessionKindOffer, type SessionKindPlan } from '@/lib/session-kind'
import { shortDate } from '@/lib/day-labels'

export interface WhatHappenedTarget {
  date: string
  dayName: string
  /** Open straight at a step's preview: the "I'm wiped" chip's step when it has advice to say first (fix 7). */
  open?: 'lighter'
}

type Verb = DayVerb
type Phase = 'menu' | 'did_elsewhere' | 'move' | 'something_else' | 'missed_recorded' | 'shorten' | 'rebuild' | 'kind' | 'kind_offer' | 'lighter'

/** "box jumps, sled push and burpees" -> three moves. Empty when nothing was typed. */
function movesFrom(typed: string): string[] {
  return typed.split(/,|\band\b|\+|\n/i).map(m => m.trim()).filter(Boolean)
}

/**
 * THE TIMES SOMEBODY ACTUALLY SAYS. "I've only got half an hour" — not a
 * free-text minute box, which on a gym floor is a keyboard between you and
 * your session. Filtered at render to the ones genuinely shorter than the day
 * in front of them, so the sheet never offers to shorten a 30-minute session
 * to 45.
 */
// 15 joined 28 Nov 2026 (advise, then allow): the cut goes past the usual floor and says what it keeps.
const SHORTEN_CHOICES = [15, 20, 30, 40, 45] as const

/** What the middle column counts, in the word the person would use. A 40m carry is not 40 reps. */
const UNIT_WORD: Record<SetUnit, string> = { reps: 'reps', seconds: 'secs', meters: 'm' }

/** The low end of a rep range — "8-10" → 8, "12" → 12, anything else → 10. */
function lowReps(label: string | undefined): number {
  const m = /(\d+)/.exec(label ?? '')
  return m ? Number(m[1]) : 10
}

export function WhatHappenedSheet({
  target,
  onClose,
  profileId,
  today,
  plan,
  weekDays,
  laterCells,
  moves,
  weekOf,
  weekNumber, onDaysChanged,
  onChanged,
  onShorten,
  onRebuild,
  onLighter,
  onLighterPlan,
  kindOptions = [],
  onKindPlan,
  onKindConfirm,
  onRemoveAdded,
}: {
  target: WhatHappenedTarget | null
  onClose: () => void
  profileId?: string
  /** The app's today (dev clock respected), as YYYY-MM-DD. */
  today: string
  /** The LIVE week's plan — the same days the week strip is drawn from. */
  plan: WorkoutDay[]
  weekDays: TrainingWeekDay[]
  /** The strip's cells, for a date this week's cells do not hold (a day in the next plan week, fix 8). */
  laterCells?: TrainingWeekDay[]
  moves: SessionMove[]
  /** Which mesocycle week a date falls in — the move resolver keeps a move inside its own week. */
  weekOf: (date: string) => number
  weekNumber: number | null
  /** Fired after any write lands, so the strip, Home and the chat re-read. */
  onChanged: () => void
  /** Two days changed places: the screen's own line with its Undo. */
  onDaysChanged?: (done: { text: string; writes: MoveWrite[] }) => void
  /**
   * Cut today's session down to `minutes`. Returns a refusal to show, or null
   * on success.
   *
   * OWNED BY THE CALLER, deliberately. Every other verb here writes a DAY FLAG
   * and this sheet is asserted never to reach the database itself
   * (test:what-happened). These two edit the PLAN, which is TodayPanel's job
   * through applySessionEdit — the same route the exercise row menu already
   * takes. Absent means the verb is not offered at all.
   */
  onShorten?: (minutes: number) => Promise<string | null>
  /** Rebuild today's session around the main lift — Ashley's ruling, 16 Sep 2026. */
  onRebuild?: () => Promise<string | null>
  /** Same contract: one step lighter, today only. */
  onLighter?: () => Promise<string | null>
  /** The trial for it, in words, so the sheet shows what changes before the tap (2 Nov 2026). Nothing is written. */
  onLighterPlan?: () => { ok: true; lines: string[] } | { ok: false; refusal: string }
  /**
   * A DIFFERENT KIND OF SESSION TODAY — Ashley's ruling, 20 Oct 2026: "Drop it,
   * today only." The trial and the write are the caller's (session-kind.ts,
   * the same two functions the coach's card uses); this sheet only asks which
   * kind, shows the offer in the shared words, and confirms.
   */
  kindOptions?: SessionKindOption[]
  onKindPlan?: (kind: SessionKind, moves: string[]) => Promise<SessionKindPlan>
  onKindConfirm?: (offer: SessionKindOffer) => Promise<string | null>
  /**
   * THE DAY'S SESSION IS ONE HE ADDED to a day the plan rests (his live report, 5 Dec 2026). "Make it a rest day"
   * would record a rest he chose over a day the plan already rests; instead the sheet says it is a rest day on the plan
   * and offers to take his session off, which puts the day back as the plan had it. Absent on any other day.
   */
  onRemoveAdded?: () => Promise<string | null>
}) {
  const [phase, setPhase] = useState<Phase>('menu')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activity, setActivity] = useState('')
  const [minutes, setMinutes] = useState('')
  const [effort, setEffort] = useState<EffortKey | null>(null)
  const [rows, setRows] = useState<Record<number, { sets: string; reps: string; weight: string }>>({})
  const [kindMoves, setKindMoves] = useState('')
  const [kindOffer, setKindOffer] = useState<SessionKindOffer | null>(null)

  const date = target?.date ?? ''
  const dayName = target?.dayName ?? ''
  const cell = weekDays.find(d => d.date === date) ?? laterCells?.find(d => d.date === date)
  const resolved = useMemo(() => (target ? sessionForDate({ date, plan, moves }) : null), [target, date, plan, moves])
  const session = resolved?.day ?? null
  const hasSession = dayHasSession(session)
  const isPast = date < today
  const isToday = date === today
  const isDone = cell?.state === 'done'
  const movedAway = resolved?.movedTo ?? null

  const declared = {
    missed: !!cell?.markedMissed,
    rest: !!cell?.deliberateRest,
    swapped: cell?.swappedForActivity ?? null,
  }

  // WHICH VERBS APPLY. Computed from the day's state, never a fixed list: a
  // logged day has nothing to explain, a future day can be moved or rested
  // but not missed, a day already moved away is answered by its undo, and a
  // day before the plan began had nothing planned on it at all. The rule is
  // dayVerbs (src/lib/day-verbs.ts), so a gate can ask it.
  const beforePlan = cell?.state === 'before_plan'
  const partlyLogged = (cell?.workingLogs?.length ?? 0) > 0
  const activityOnly = hasSession && (session?.exercises.length ?? 0) === 0
  const verbs: Verb[] = useMemo(() => (target ? dayVerbs({
    isDone, hasSession, movedAway: !!movedAway, beforePlan, isPast, isToday,
    declared: { missed: declared.missed, rest: declared.rest, swapped: !!declared.swapped },
    canShorten: !!onShorten, canLighter: !!onLighter, canRebuild: !!onRebuild,
    // A later day only where this week's view holds its cell, so a rest or swap he declared on it is seen (fix 8).
    canKind: !!onKindPlan && !!onKindConfirm && kindOptions.length > 0 && (isToday || !!cell),
    partlyLogged, activityOnly, walkDay: activityOnly && session?.plannedActivity?.activity === 'Walk', canMove: !isHeldRecord(session),
  }) : []), [target, cell, isDone, hasSession, movedAway, beforePlan, isPast, isToday, declared.missed, declared.rest, declared.swapped, onShorten, onLighter, onRebuild, onKindPlan, onKindConfirm, kindOptions.length, partlyLogged, activityOnly])

  // Every day this week the resolver would accept as a destination — the
  // same function, the same rules (a free day, inside this mesocycle week,
  // not before tomorrow-or-today), so the screen never offers a day the coach
  // would refuse.
  const moveCandidates = useMemo(() => {
    if (!target) return [] as { date: string; dayName: string; remapFrom?: string }[]
    return weekDays
      .filter(d => d.date !== date)
      .map(d => resolveMoveTarget({ fromDate: date, requestedDate: d.date, todayDate: today, plan, weekOf, existing: moves }))
      .filter((r): r is Extract<MoveTarget, { ok: true }> => r.ok && r.asWanted)
      .map(r => ({ date: r.date, dayName: r.dayName, remapFrom: r.remapFrom }))
  }, [target, weekDays, date, today, plan, weekOf, moves])

  // A DAY THAT HAS A SESSION TRADES PLACES (his report, 31 Dec 2026): the same planner the coach's card uses.
  const swapCandidates = useMemo(() => !target ? [] : weekDays
    .filter(d => d.date !== date && d.date >= today)
    .map(d => planDayChange({ fromDate: date, toDate: d.date, todayDate: today, planFor: () => plan, weekOf, existing: moves,
      trainedOn: x => ['done', 'partial'].includes(weekDays.find(c => c.date === x)?.state ?? '') }))
    .filter((c): c is Extract<DayChange, { ok: true }> => c.ok && !!c.displaced),
  [target, weekDays, date, today, plan, weekOf, moves])

  const nextFree = useMemo(() => {
    if (!target) return null
    const r = resolveMoveTarget({ fromDate: date, todayDate: today, plan, weekOf, existing: moves })
    return r.ok ? { date: r.date, dayName: r.dayName, remapFrom: r.remapFrom } : null
  }, [target, date, today, plan, weekOf, moves])

  const reset = () => { setPhase('menu'); setBusy(false); setError(null); setActivity(''); setMinutes(''); setEffort(null); setRows({}); setKindMoves(''); setKindOffer(null) }
  const close = () => { reset(); onClose() }

  /** Runs one write; a false lands as a sentence on screen, never as a silent tick. */
  const run = async (fn: () => Promise<boolean>, then: 'close' | Phase) => {
    if (!profileId) return
    setBusy(true); setError(null)
    let ok = false
    try { ok = await fn() } catch (e) { console.error('[what-happened]', e); ok = false }
    setBusy(false)
    if (!ok) { setError("Couldn't save that — try again in a moment."); return }
    onChanged()
    if (then === 'close') close(); else setPhase(then)
  }

  const markMissed = () => run(() => setMarkedMissed(profileId!, date, true), 'missed_recorded')
  const markRest = () => run(() => setDeliberateRest(profileId!, date, true), 'close')
  const moveTo = (to: { date: string; remapFrom?: string }) => run(() => setSessionMove(profileId!, to.remapFrom ?? date, to.date), 'close')
  const undoMissed = () => run(() => setMarkedMissed(profileId!, date, false), 'close')
  const undoRest = () => run(() => setDeliberateRest(profileId!, date, false), 'close')
  const undoSwap = () => run(() => setSwappedForActivity(profileId!, date, null), 'close')
  const undoMove = () => run(() => setSessionMove(profileId!, date, null), 'close')

  /**
   * The two plan edits, run through the CALLER rather than through `run`.
   *
   * `run` is for day flags: it takes a `Promise<boolean>` and turns false into
   * one sentence. These return a refusal STRING instead, because a shortening
   * can fail in ways worth reading ("that session already fits in 30 minutes",
   * "every exercise is already at its minimum") and flattening them all to
   * "couldn't save that" would throw away the only useful part.
   */
  const runEdit = async (fn: () => Promise<string | null>) => {
    setBusy(true); setError(null)
    let refusal: string | null = null
    try { refusal = await fn() } catch (e) { console.error('[what-happened]', e); refusal = "Couldn't change that — try again in a moment." }
    setBusy(false)
    if (refusal) { setError(refusal); return }
    onChanged()
    close()
  }
  const runShorten = (minutes: number) => runEdit(() => onShorten!(minutes))
  const runRebuild = () => runEdit(() => onRebuild!())
  const runLighter = () => runEdit(() => onLighter!())
  /** SHOWN FIRST (2 Nov 2026): the trial's words, then the tap. A refusal is said in the sheet, nothing written. */
  const [lighterLines, setLighterLines] = useState<string[]>([])
  const planLighter = () => {
    setError(null)
    const plan = onLighterPlan ? onLighterPlan() : null
    if (!plan) { void runLighter(); return }
    if (!plan.ok) { setError(plan.refusal); return }
    setLighterLines(plan.lines)
    setPhase('lighter')
  }
  // OPENED AT THE STEP (fix 7): the reason chip's "I'm wiped" hands its step here when there is advice to say first,
  // so the reasons are read before the tap, never skipped by the quicker route.
  useEffect(() => {
    if (target?.open === 'lighter') planLighter()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])
  /** The TRIAL: nothing is written, the offer is shown in the sheet first. */
  const planKind = async (kind: SessionKind) => {
    setBusy(true); setError(null)
    let plan: SessionKindPlan
    try { plan = await onKindPlan!(kind, movesFrom(kindMoves)) } catch (e) { console.error('[what-happened]', e); plan = { ok: false, refusal: "Couldn't build that — try again in a moment." } }
    setBusy(false)
    if (!plan.ok) { setError(plan.refusal); return }
    setKindOffer(plan.offer)
    setPhase('kind_offer')
  }
  const runKind = () => runEdit(() => onKindConfirm!(kindOffer!))
  // THE DAY IN ITS OWN NAME (fix 8): "today" for today, the weekday for a later day; a started day ADDS a block.
  const kindWhen = isToday ? 'today' : dayName
  const kindVerbLabel = isToday && partlyLogged ? 'Add a different kind of block' : isToday ? 'A different kind of session today' : `A different kind of session on ${dayName}`
  const kindWords = kindOffer ? buildSessionKindTodayProposal(kindOffer, kindWhen) : null

  /**
   * Only times genuinely shorter than the session in front of them, with a
   * five-minute margin so "shorten my 32-minute session to 30" is not offered
   * as though it were worth a tap.
   */
  const hasSessionToShorten = !!session && session.exercises.length > 0
  const shortenChoices = useMemo(() => {
    // The session RUN on this date, not the weekday's own row — on a day a
    // session moved onto, that row is empty and no times were offered (H19).
    const day = session
    if (!day || day.exercises.length === 0) return [] as number[]
    // THE SESSION'S LENGTH IS ITS WORK (18 Nov 2026): the header says "~44 min · + 8 optional", and a day with an
    // optional mobility close-out was measured here WITH it (52), so "45 min" was offered against a 44-minute
    // session. One reader, the header's own (dayLengthParts).
    const nowMinutes = dayLengthParts(day).workMinutes
    return SHORTEN_CHOICES.filter(m => m <= nowMinutes - 5)
  }, [session])

  const saveSomethingElse = () => {
    const name = activity.trim()
    const mins = Number(minutes)
    if (!name) { setError('Name what you did — a walk, a class, a swim.'); return }
    if (minutes.trim() && !isPlausibleCardioDuration(mins)) { setError('Minutes look off — between 1 and 600.'); return }
    // EFFORT IS ASKED, NOT ASSUMED, since 24 Sep 2026. This wrote an RPE of 6
    // that no screen ever showed; it is the same Easy / Steady / Hard box every
    // other cardio log uses now (Ashley's "like a lifting set" ruling), and it
    // is only asked when there IS a log — minutes given. The coach's own path
    // records the effort the person stated in the same way.
    if (minutes.trim() && !effort) { setError('Pick how hard it felt.'); return }
    return run(async () => {
      const ok = await setSwappedForActivity(profileId!, date, name)
      if (!ok) return false
      // The activity's own log, exactly as the coach's tool writes it — so
      // "I did a swim instead" and "swap today for a swim" leave the same rows.
      if (minutes.trim()) {
        saveCardioLog({ userId: profileId!, date, activityName: name, durationMinutes: Math.round(mins), intensityRpe: rpeToStore(effort!), notes: 'Swapped in place of the prescribed lifting session' })
      }
      return true
    }, 'close')
  }

  const rowFor = (i: number, ex: WorkoutDay['exercises'][number]) => rows[i] ?? {
    sets: String(ex.sets ?? 3),
    reps: String(lowReps(ex.reps)),
    weight: ex.suggested_load_kg != null ? String(ex.suggested_load_kg) : '',
  }
  const setRow = (i: number, ex: WorkoutDay['exercises'][number], patch: Partial<{ sets: string; reps: string; weight: string }>) =>
    setRows(prev => ({ ...prev, [i]: { ...rowFor(i, ex), ...patch } }))

  const saveDidElsewhere = () => {
    if (!session) return
    // A LOADED LIFT WITH NO WEIGHT IS ASKED FOR, NOT SAVED AT 0 KG (runs 3-4,
    // found by verify:what-happened behind "Done, with the count"): its sets
    // were written at 0 kg, which every count in the app reads as a broken
    // row, so a full session logged here read "16 of 19". The live set grid
    // already refuses a blank weight on a "type it" box; this is that rule.
    const needWeight = session.exercises.filter((ex, i) => {
      const r = rowFor(i, ex)
      const entry = getExerciseEntry(ex.name)
      const bodyweight = entry ? !isExternallyLoaded(entry) : r.weight.trim() === ''
      return !bodyweight && Math.round(Number(r.sets) || 0) > 0 && !(Number(r.weight) > 0)
    }).map(ex => ex.name)
    if (needWeight.length > 0) {
      setError(`Add the weight for ${needWeight.join(', ')}, or put its sets to 0.`)
      return
    }
    return run(async () => {
      const sets: Parameters<typeof writeHistoricalSession>[0]['sets'] = []
      session.exercises.forEach((ex, i) => {
        const r = rowFor(i, ex)
        const entry = getExerciseEntry(ex.name)
        const bodyweight = entry ? !isExternallyLoaded(entry) : r.weight.trim() === ''
        const n = Math.max(0, Math.min(20, Math.round(Number(r.sets) || 0)))
        const reps = Math.max(0, Math.round(Number(r.reps) || 0))
        const weight = bodyweight ? 0 : Number(r.weight) || 0
        for (let s = 1; s <= n; s++) {
          sets.push({
            exerciseId: getExerciseId(ex.name),
            exerciseName: ex.name,
            setNumber: s,
            weightKg: weight,
            repsCompleted: reps,
            // The prescription's own unit, from the same helper the live
            // grid uses — a 40m carry logged here is 40 metres, not 40 reps.
            unit: prescriptionUnit(ex.prescription_type),
            isBodyweight: bodyweight,
            completedAt: `${date}T12:00:00.000Z`,
          })
        }
      })
      if (sets.length === 0) { setError('Add at least one set — or use "I missed it".'); return false }
      // The row first, so it can be completed: the history writer creates it
      // if needed but leaves it open, and an open session with sets reads
      // "partial" — which is not what "I did it" means.
      const sessionId = await ensureSessionSynced(profileId!, date, 'seeded')
      await writeHistoricalSession({ userId: profileId!, date, weekNumber, day: dayName, sets })
      await markSessionCompleted(sessionId, new Date(`${date}T12:00:00`))
      return true
    }, 'close')
  }

  const focus = session?.focus ?? plan.find(d => d.day === dayName)?.focus ?? 'session'
  const when = isToday ? 'today' : `${dayName}`
  /**
   * The same word, capitalised, for the two places it STARTS a sentence.
   *
   * FOUND ON A REAL SCREEN, 16 Sep 2026, by the rebuild driver's screenshot —
   * "…and I'll tell you which. today is back to the planned session next week."
   * The shorten copy beside it has read that way since 13 Sep and every source
   * check passed it, because a lowercase sentence start is not a string any of
   * them look for. This is what CLAUDE.md means by a browser driver finding
   * what no `test:` gate can.
   */
  const When = isToday ? 'Today' : `${dayName}`

  return (
    <Dialog open={!!target} onOpenChange={open => { if (!open) close() }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto" data-testid="what-happened-sheet" data-tour="whathappened">
        <DialogHeader>
          <DialogTitle>What happened {when}?</DialogTitle>
          <DialogDescription>{focus}{isToday ? '' : ` · ${shortDate(date)}`}</DialogDescription>
        </DialogHeader>

        {/* WHAT IS ALREADY SAID, with the way to unsay it. */}
        {(declared.missed || declared.rest || declared.swapped || movedAway) && phase === 'menu' && (
          <div className="space-y-2 rounded-lg border border-border/60 p-3 text-sm" data-testid="what-happened-declared">
            {declared.missed && (
              <div className="flex items-center justify-between gap-3">
                <span>You marked this day <span className="font-semibold">missed</span>.</span>
                <Button size="sm" variant="ghost" disabled={busy} onClick={undoMissed} aria-label="Undo marking this day missed">Undo</Button>
              </div>
            )}
            {declared.rest && (
              <div className="flex items-center justify-between gap-3">
                <span>You called this a <span className="font-semibold">rest day</span>.</span>
                <Button size="sm" variant="ghost" disabled={busy} onClick={undoRest} aria-label="Undo the rest day">Undo</Button>
              </div>
            )}
            {declared.swapped && (
              <div className="flex items-center justify-between gap-3">
                <span>You did <span className="font-semibold">{declared.swapped}</span> instead. Its log stays.</span>
                <Button size="sm" variant="ghost" disabled={busy} onClick={undoSwap} aria-label="Undo the swap">Undo</Button>
              </div>
            )}
            {movedAway && (
              <div className="flex items-center justify-between gap-3">
                <span>Moved to <span className="font-semibold">{movedAway.dayName}</span>.</span>
                <Button size="sm" variant="ghost" disabled={busy} onClick={undoMove} aria-label="Undo the move">Do it {isToday ? 'today' : `on ${dayName}`}</Button>
              </div>
            )}
          </div>
        )}

        {phase === 'menu' && (
          <div className="space-y-2" data-testid="what-happened-verbs">
            {isDone && <p className="text-sm text-muted-foreground">Nothing to explain — this session is logged.</p>}
            {!isDone && (!hasSession || beforePlan) && !movedAway && <p className="text-sm text-muted-foreground" data-testid="what-happened-nothing-planned">No session was planned for {when}.</p>}
            {isToday && hasSession && !isDone && !activityOnly && (
              <p className="text-xs text-muted-foreground">Did it? Tick the sets below — every one you log counts.</p>
            )}
            {verbs.includes('did_elsewhere') && (
              <Button variant="outline" className="w-full justify-start" disabled={busy} onClick={() => setPhase('did_elsewhere')} data-verb="did_elsewhere">I did it, not in the app</Button>
            )}
            {verbs.includes('missed') && (
              <Button variant="outline" className="w-full justify-start" disabled={busy} onClick={markMissed} data-verb="missed">I missed it</Button>
            )}
            {verbs.includes('move') && (
              <Button variant="outline" className="w-full justify-start" disabled={busy || moveCandidates.length + swapCandidates.length === 0} onClick={() => setPhase('move')} data-verb="move">
                {moveCandidates.length + swapCandidates.length > 0 ? 'Move it to another day' : 'Move it — no free day left this training week'}
              </Button>
            )}
            {verbs.includes('rest') && (onRemoveAdded ? (
              <>
                <p className="text-sm text-muted-foreground" data-testid="already-rest-day">This is already a rest day on your plan. The session on it is one you added.</p>
                <Button variant="outline" className="w-full justify-start" disabled={busy} onClick={() => { void runEdit(onRemoveAdded) }} data-verb="remove-added">Delete the session I added</Button>
              </>
            ) : (
              <Button variant="outline" className="w-full justify-start" disabled={busy} onClick={markRest} data-verb="rest">Make it a rest day</Button>
            ))}
            {verbs.includes('something_else') && (
              <Button variant="outline" className="w-full justify-start" disabled={busy} onClick={() => setPhase('something_else')} data-verb="something_else">I did something else instead</Button>
            )}
            {verbs.includes('shorten') && (
              <Button variant="outline" className="w-full justify-start" disabled={busy} onClick={() => setPhase('shorten')} data-verb="shorten">I&rsquo;m short of time today</Button>
            )}
            {verbs.includes('rebuild') && (
              <Button variant="outline" className="w-full justify-start" disabled={busy} onClick={() => setPhase('rebuild')} data-verb="rebuild">Give me a different session</Button>
            )}
            {verbs.includes('kind') && (
              <Button variant="outline" className="w-full justify-start" disabled={busy} onClick={() => setPhase('kind')} data-verb="kind">{kindVerbLabel}</Button>
            )}
            {verbs.includes('lighter') && (
              <Button variant="outline" className="w-full justify-start" disabled={busy} onClick={planLighter} data-verb="lighter">Make it easier today</Button>
            )}
          </div>
        )}

        {phase === 'shorten' && (
          <div className="space-y-2" data-testid="what-happened-shorten">
            <p className="text-sm">How long have you got?</p>
            <p className="text-xs text-muted-foreground">
              Your main lift stays exactly as it is, and so do at least two others. The accessory work at the end
              comes out until it fits — or until only those are left, whichever comes first. {When} is back to the
              full session next week.
            </p>
            <div className="flex flex-wrap gap-2">
              {/* THE SHORT VERSION, "a floor that counts" (his strategy, 13 Nov 2026): the main lift and two more,
                  as short as it goes. Finished, it is a session done like any other. */}
              {hasSessionToShorten && (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => runShorten(SHORTEST_VERSION_MINUTES)} data-shorten-floor>Shortest version</Button>
              )}
              {shortenChoices.map(m => (
                <Button key={m} size="sm" variant="outline" disabled={busy} onClick={() => runShorten(m)} data-shorten-minutes={m}>{m} min</Button>
              ))}
            </div>
            {hasSessionToShorten && (
              <p className="text-xs text-muted-foreground" data-testid="shorten-floor-note">The shortest version still counts as today&rsquo;s session once you finish it.</p>
            )}
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => setPhase('menu')}>Back</Button>
          </div>
        )}

        {phase === 'rebuild' && (
          <div className="space-y-2" data-testid="what-happened-rebuild">
            <p className="text-sm">A different session, same main lift?</p>
            {/* SAYS WHAT SURVIVES BEFORE THE TAP, not after. Her ruling is
                about the progression thread, and someone about to change their
                whole session needs to know the one thing that is not changing. */}
            <p className="text-xs text-muted-foreground">
              Your main lift stays exactly as it is — same weight, same sets — so this week&rsquo;s progression on it
              is untouched. Everything else gets swapped for something that fits your equipment and injuries.
              Anything with no real alternative stays put, and I&rsquo;ll tell you which. {When} is back to the
              planned session next week.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={runRebuild} data-testid="rebuild-confirm">Rebuild it</Button>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => setPhase('menu')}>Back</Button>
            </div>
          </div>
        )}

        {phase === 'lighter' && (
          <div className="space-y-2" data-testid="what-happened-lighter">
            <p className="text-sm">One step lighter, today only?</p>
            <ul className="space-y-1 text-xs text-muted-foreground" data-testid="lighter-lines">
              {lighterLines.map(l => <li key={l}>{l}</li>)}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={runLighter} data-testid="lighter-confirm">Make it lighter</Button>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => setPhase('menu')}>Back</Button>
            </div>
          </div>
        )}

        {phase === 'kind' && (
          <div className="space-y-2" data-testid="what-happened-kind">
            <p className="text-sm">{isToday && partlyLogged ? 'What kind of block?' : 'What kind of session?'}</p>
            {/* WHAT CHANGES, BEFORE THE TAP — her 20 Oct ruling in her terms; a started session keeps its sets (fix 8). */}
            <p className="text-xs text-muted-foreground" data-testid="kind-what-changes">
              {isToday && partlyLogged
                ? <>You&rsquo;ve started today&rsquo;s session, so it stays as it is and a block of the new kind goes on the end. Nothing changes until you&rsquo;ve seen it.</>
                : <>The whole session changes for {isToday ? 'today' : `${dayName}, this week only`}, main lift included: a main lift is back the
                  next time it&rsquo;s due, and missing it doesn&rsquo;t change its weight. Nothing changes until you&rsquo;ve seen the session.</>}
            </p>
            <Input value={kindMoves} onChange={e => setKindMoves(e.target.value)} placeholder="Any moves you want in it? e.g. box jumps" aria-label="Moves you want in it" data-testid="kind-moves" />
            <div className="grid gap-2">
              {kindOptions.map(k => (
                <Button key={k.kind} variant="outline" className="h-auto min-h-11 w-full flex-col items-start gap-0 py-2 text-left" disabled={busy} onClick={() => planKind(k.kind)} data-kind={k.kind}>
                  <span>{k.label}</span>
                  <span className="text-xs font-normal text-muted-foreground whitespace-normal">{k.blurb}</span>
                </Button>
              ))}
            </div>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => setPhase('menu')}>Back</Button>
          </div>
        )}

        {phase === 'kind_offer' && kindOffer && kindWords && (
          <div className="space-y-2" data-testid="what-happened-kind-offer">
            <p className="text-sm font-medium">{kindWords.lead}</p>
            <ul className="space-y-1 text-sm" data-testid="kind-offer-session">
              {kindWords.lines.map((line, i) => <li key={i}>{line}</li>)}
            </ul>
            <div className="space-y-1" data-testid="kind-offer-notes">
              {kindWords.notes.map((note, i) => <p key={i} className="text-xs text-muted-foreground">{note}</p>)}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" className="min-h-11" disabled={busy} onClick={runKind} data-testid="kind-confirm">{kindOffer.added ? 'Add this block' : 'Use this session'}</Button>
              <Button variant="ghost" size="sm" className="min-h-11" disabled={busy} onClick={() => { setKindOffer(null); setPhase('kind') }}>Back</Button>
            </div>
          </div>
        )}

        {phase === 'missed_recorded' && (
          <div className="space-y-3" data-testid="what-happened-missed-recorded">
            <p className="text-sm">Recorded as missed. The session stays on the plan.</p>
            {nextFree ? (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busy} onClick={() => moveTo(nextFree)} data-verb="move-after-missed">Move it to {nextFree.dayName}</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={close}>Leave it</Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <p className="text-xs text-muted-foreground">No free day left this week to move it to.</p>
                <Button size="sm" variant="ghost" onClick={close}>Done</Button>
              </div>
            )}
          </div>
        )}

        {phase === 'move' && (
          <div className="space-y-2" data-testid="what-happened-move">
            <p className="text-sm">Which day?</p>
            {moveCandidates.map(c => (
              <Button key={c.date} variant="outline" className="w-full justify-start" disabled={busy} onClick={() => moveTo(c)} data-move-to={c.dayName}>{c.dayName}</Button>
            ))}
            {swapCandidates.map(c => (
              <Button key={c.toDate} variant="outline" className="w-full h-auto min-h-11 justify-start text-left whitespace-normal" disabled={busy} data-swap-with={c.toDayName}
                onClick={() => run(async () => { const ok = await writeDayChange(profileId!, c.writes); if (ok) onDaysChanged?.({ text: `${c.focus} is on ${c.toDate === today ? 'today' : c.toDayName} now.`, writes: c.writes }); return ok }, 'close')}>
                <span className="flex flex-col py-1"><span>{c.toDate === today ? 'Today' : c.toDayName}: swap with {c.displaced!.focus}</span>
                  <span className="text-xs text-muted-foreground font-normal">{swapNote(c, today, plan, moves)}</span></span>
              </Button>
            ))}
            <Button variant="ghost" size="sm" onClick={() => setPhase('menu')}>Back</Button>
          </div>
        )}

        {phase === 'something_else' && (
          <div className="space-y-2" data-testid="what-happened-something-else">
            <Input value={activity} onChange={e => setActivity(e.target.value)} placeholder="What did you do? e.g. swim, class, run" aria-label="Activity" />
            <Input value={minutes} onChange={e => setMinutes(e.target.value)} placeholder="Minutes (optional)" inputMode="numeric" aria-label="Minutes" />
            {/* Shown once there is something to log. With no minutes the day is
                marked and nothing is logged, so there is nothing to rate. */}
            {minutes.trim() !== '' && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground font-medium">How hard</p>
                <EffortBox effort={effort} onEffort={e => { setEffort(e); setError(null) }} />
              </div>
            )}
            <div className="flex gap-2">
              <Button disabled={busy} onClick={saveSomethingElse} data-verb="save-something-else">Save</Button>
              <Button variant="ghost" onClick={() => setPhase('menu')}>Back</Button>
            </div>
          </div>
        )}

        {phase === 'did_elsewhere' && session && (
          <div className="space-y-3" data-testid="what-happened-did-elsewhere">
            <p className="text-xs text-muted-foreground">The plan's numbers are filled in — change any you did differently. Nothing is logged until you tap Log it.</p>
            {session.exercises.map((ex, i) => {
              const r = rowFor(i, ex)
              const entry = getExerciseEntry(ex.name)
              const bodyweight = entry ? !isExternallyLoaded(entry) : false
              const unitWord = UNIT_WORD[prescriptionUnit(ex.prescription_type)]
              return (
                <div key={`${ex.name}-${i}`} className="space-y-1">
                  <p className="text-sm font-medium">{ex.name} <span className="text-xs text-muted-foreground">· sets × {unitWord}{bodyweight ? '' : ' × kg'}</span></p>
                  <div className="grid grid-cols-3 gap-2">
                    <Input value={r.sets} onChange={e => setRow(i, ex, { sets: e.target.value })} inputMode="numeric" aria-label={`${ex.name} sets`} placeholder="sets" />
                    <Input value={r.reps} onChange={e => setRow(i, ex, { reps: e.target.value })} inputMode="numeric" aria-label={`${ex.name} ${unitWord}`} placeholder={unitWord} />
                    {bodyweight
                      ? <div className="flex items-center justify-center rounded-md border border-border/60 text-xs text-muted-foreground">BW</div>
                      : <Input value={r.weight} onChange={e => setRow(i, ex, { weight: e.target.value })} inputMode="decimal" aria-label={`${ex.name} weight kg`} placeholder="kg" />}
                  </div>
                </div>
              )
            })}
            <div className="flex gap-2">
              <Button disabled={busy} onClick={saveDidElsewhere} data-verb="save-did-elsewhere">Log it</Button>
              <Button variant="ghost" onClick={() => setPhase('menu')}>Back</Button>
            </div>
          </div>
        )}

        {error && <p className="text-xs text-destructive" data-testid="what-happened-error">{error}</p>}
      </DialogContent>
    </Dialog>
  )
}
