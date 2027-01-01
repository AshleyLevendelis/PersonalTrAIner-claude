import { activityFiguresLine } from '@/lib/activity-figures'
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { lazyWithReload } from '@/lib/chunk-reload'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Check } from 'lucide-react'
import { useActiveSession } from '@/hooks/useActiveSession'
import {
  saveCardioLog, deleteCardioLog, isCardioLogUndoable, isPlausibleCardioDuration, removeCardioLog, restoreCardioLog,
  MAX_PLAUSIBLE_CARDIO_MINUTES, isPlausibleDistanceKm, MAX_PLAUSIBLE_DISTANCE_KM, getCardioLogsForDateMerged, subscribeCardioLogStore,
  type CardioLogView,
} from '@/lib/cardio-log-store'
import { EFFORTS, effortForRpe, rpeToStore, heartLine, type EffortKey } from '@/lib/cardio-effort'
import { cardioLine, cardioLineAs, splitActivity, unclaimedCardio } from '@/lib/cardio-lines'
import { prescriptionLine } from '@/lib/activity-day'
import { easeOffQuestion, type EaseOffQuestion } from '@/lib/cardio-ease-off'
import { getActiveAdaptations } from '@/lib/plan-adaptations-store'
import { getAppNow } from '@/lib/dev-clock'
import { setChatPrefill } from '@/lib/chat-prefill-store'
import { tabHash } from '@/lib/app-route'
import { plannedHow, plannedRoundsOf } from '@/lib/planned-rounds'
import { blockShape, roundLogSummary, type RoundConfig, type RoundLogSummary } from '@/lib/timer-engine'
import { readCircuitNote } from '@/lib/circuit-note'
import { ownWorkoutsOn } from '@/lib/own-workout'
import { runColumns, runLogged, useLoggedRun, type TimedRun } from '@/lib/timed-run'
import { isPhoneApp } from '@/lib/steps-store'
import type { TrainingFormat } from '@/lib/types'
// Loaded only beside a scored circuit's log.
const CircuitScoreChange = lazyWithReload(() => import('@/components/timers/CircuitScoreOpener').then(m => ({ default: m.CircuitScoreChange })), { ambient: true })
// A timed round's summary under its log, only when one has just been logged (timed-run.ts, 1 Jan 2027).
const LoggedRunFigures = lazyWithReload(() => import('@/components/RunFigures').then(m => ({ default: m.LoggedRunFigures })), { ambient: true })
const RunFigures = lazyWithReload(() => import('@/components/RunFigures'), { ambient: true })
// Loaded only when a walk with a start is on screen: most days have none, and the main download stays small.
const RouteMap = lazyWithReload(() => import('@/components/RouteMap').then(m => ({ default: m.RouteMap })), { ambient: true })

// ---------------------------------------------------------------------------
// CARDIO, LOGGED LIKE A LIFTING SET.
//
// Ashley, 24 Sep 2026: "The loggin cardio system needs a revamp to fit with
// the aesthetic of the rest of the app." Asked which look to use everywhere,
// from three options, she chose "Like a lifting set": the same boxes and mint
// ✓ as a set row, planned cardio pre-filled so one tap logs it, a saved row
// that reads back what was done — "✓ Walk · 20 min · Easy" — with Undo, and
// effort as Easy / Steady / Hard everywhere.
//
// Before this, FIVE screens wrote a cardio log and each looked like a
// different app: an amber strip with an outline "Log", three tiles that wrote
// on tap, a two-box form, a 5-10 number strip, and a sheet with two text
// fields. Two of them recorded an effort nobody chose (4 and 6) and no screen
// ever showed it. Every one of them now draws its row from this file.
//
// THE PIECES MIRROR SetGrid ON PURPOSE, so they read as one grammar rather
// than a lookalike: 44px surface-raised boxes with no border, a muted column
// header above them, the lit mint ✓ as the one thing asking to be tapped, a
// mint rail down the left, and a saved row that tints mint and reads back.
// ---------------------------------------------------------------------------

/** 9.5px uppercase micro-label — the same voice the set grid's captions use. */
const MICRO = 'text-[0.625rem] uppercase tracking-[.12em] whitespace-nowrap'
const RAIL = { borderLeft: '2px solid color-mix(in srgb, var(--primary) 55%, transparent)' }

/**
 * TODAY'S CARDIO LOGS, READ BACK — so a saved row is still saved when you come
 * back to it.
 *
 * Every "Logged" on these rows used to be component state, so leaving Today
 * and returning showed the finisher un-logged and offered to log it a second
 * time. A set row reads its logs; this is the cardio twin of that.
 *
 * Only the newest request's answer is applied. A save and an undo each fire
 * several store notifications, and an older fetch landing after a newer one
 * would put an undone walk straight back on screen.
 */
export function useCardioLogsToday(onDate?: string): CardioLogView[] {
  const { profileId, date: today } = useActiveSession()
  const date = onDate ?? today
  const [logs, setLogs] = useState<CardioLogView[]>([])
  useEffect(() => {
    if (!profileId) return
    let live = true
    let seq = 0
    const load = () => {
      const mine = ++seq
      // The read never rejects, and a read that cannot reach the server
      // answers with what this phone already knew (H20) — so a finisher
      // logged before the connection dropped stays ticked instead of being
      // offered a second time.
      void getCardioLogsForDateMerged(profileId, date).then(rows => {
        if (live && mine === seq) setLogs(rows)
      })
    }
    load()
    const unsub = subscribeCardioLogStore(load)
    return () => { live = false; unsub() }
  }, [profileId, date])
  return logs
}

/** Same identity test the whole file uses: the client id when there is one, else the server id. */
const sameLog = (a: CardioLogView, b: CardioLogView) =>
  (!!a.clientId && a.clientId === b.clientId) || (!!a.id && a.id === b.id)

/**
 * TODAY'S CARDIO THAT NO PLANNED ROW HAS CLAIMED — the receipts, with their
 * Undo. H7, 9 Oct 2026.
 *
 * This was written once, inline, on the rest-day card, and nowhere else: so
 * "Add unplanned work → Cardio → skipping rope, 12 min" on a TRAINING day
 * saved, closed its panel and drew nothing. Lifted here so the rest day and
 * the training day ask the same question the same way (see unclaimedCardio
 * for the rule), instead of a second copy drifting from the first.
 *
 * An undone log is hidden at once and stays hidden even if a slower read still
 * carries it — the same guard the planned row keeps.
 */
export function useCardioReceiptsToday(claimed: readonly (string | null | undefined)[]): {
  receipts: CardioLogView[]
  hide: (log: CardioLogView) => void
  /** Logs taken off with Remove, each kept for its "removed · Undo" line. Here, not in CardioReceipts, so a screen
   *  that hides itself when nothing is logged still draws the line (the Exercise tab's Additional work does). */
  removed: RemovedCardio[]
  setRemoved: (f: (r: RemovedCardio[]) => RemovedCardio[]) => void
} {
  const logs = useCardioLogsToday()
  const [undone, setUndone] = useState<CardioLogView[]>([])
  const [removed, setRemoved] = useState<RemovedCardio[]>([])
  // HIS OWN CIRCUIT, SCORED, HAS ITS ROW ON THE DAY ALREADY ("Done · 3 of 3 rounds"): never listed a second time here.
  const { profileId, date } = useActiveSession()
  const own = profileId ? ownWorkoutsOn(profileId, date).filter(w => w.scoreLine).map(w => w.name) : []
  return {
    receipts: unclaimedCardio(logs.filter(l => !undone.some(u => sameLog(u, l))), [...claimed, ...own]),
    hide: log => setUndone(u => [...u, log]),
    removed,
    setRemoved,
  }
}

type RemovedCardio = { log: CardioLogView; line: string }

/**
 * The receipts as rows — "✓ skipping rope · 12 min · Steady" with Undo. Draws nothing when there are none.
 *
 * AND REMOVE, ONCE UNDO HAS GONE (27 Nov 2026, his report: "I accidentally added a walk today. Remove it", ten minutes
 * too late for Undo, and nothing on screen or in the chat could take it off). The row then offers Remove; a removed
 * log leaves one line, "Walk · 5 min removed", with Undo, which puts it back as it was (his 8 Nov "Undo line" for a
 * logged meal taken off, applied to a logged activity).
 */
export function CardioReceipts({ receipts, hide, removed, setRemoved, testid }: ReturnType<typeof useCardioReceiptsToday> & { testid: string }) {
  const [error, setError] = useState<string | null>(null)
  if (receipts.length === 0 && removed.length === 0) return null
  const putBack = (entry: RemovedCardio) => {
    setError(null)
    if (!restoreCardioLog(entry.log)) { setError("That didn't go back. Try again in a moment."); return }
    setRemoved(r => r.filter(x => x !== entry))
  }
  return (
    <div className="space-y-1" data-testid={testid}>
      {receipts.map(r => (
        <CardioReadback
          key={r.clientId ?? r.id}
          log={r}
          onUndone={() => hide(r)}
          onRemoved={line => { hide(r); setRemoved(x => [...x, { log: r, line }]) }}
        />
      ))}
      {removed.map(entry => (
        <div key={entry.log.id ?? entry.log.clientId} className="flex min-h-11 items-center justify-between gap-2 pl-2.5 pr-1 text-[0.8125rem] text-muted-foreground" data-testid="cardio-removed" role="status">
          <span className="min-w-0">{entry.line} removed</span>
          <button type="button" className="shrink-0 min-h-11 px-2 text-xs font-semibold text-primary-text" onClick={() => putBack(entry)} data-testid="cardio-removed-undo">Undo</button>
        </div>
      ))}
      {error && <p className="text-[0.625rem] text-destructive px-1" role="alert">{error}</p>}
    </div>
  )
}

/**
 * THE SAVED ROW. Tinted mint with the rail, a ✓ and the read-back — the cardio
 * version of a set's receipt. Undo only while the store can still honour it
 * (see isCardioLogUndoable): an Undo that quietly did nothing would leave the
 * log counted while the screen said it was gone.
 */
export function CardioReadback({
  log,
  displayName,
  onUndone,
  onRemoved,
}: {
  log: CardioLogView
  /** The short name to read back — "Rowing Intervals", not the whole protocol. */
  displayName?: string
  onUndone?: () => void
  /** Given, the row offers Remove once Undo has gone, and is told the line it read back when the log is removed. */
  onRemoved?: (line: string) => void
}) {
  const [undoing, setUndoing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const undoable = isCardioLogUndoable(log.clientId)
  const line = displayName ? cardioLineAs(log, displayName) : cardioLine(log)
  const heart = heartLine(log.avg_heart_rate, log.max_heart_rate)
  // A RECORDED WALK OR RUN's steps and calories (activity-figures.ts), an estimate marked as one.
  const figures = activityFiguresLine(log)
  const justRun = useLoggedRun()

  const handleUndo = async () => {
    if (!log.clientId) return
    // Asked again at the tap, not only at render: the window can close while
    // the row sits on screen.
    if (!isCardioLogUndoable(log.clientId)) {
      setError('Too late to undo that one — it has already been saved.')
      return
    }
    setUndoing(true)
    setError(null)
    try {
      await deleteCardioLog(log.clientId)
      onUndone?.()
    } catch (e) {
      console.error('[cardio] undo failed', e)
      setError("That didn't undo — try again in a moment.")
    } finally {
      setUndoing(false)
    }
  }

  const [removing, setRemoving] = useState(false)
  const handleRemove = async () => {
    setRemoving(true)
    setError(null)
    const ok = await removeCardioLog(log).catch(() => false)
    setRemoving(false)
    if (ok) onRemoved?.(line)
    else setError("That didn't come off — try again in a moment.")
  }

  return (
    <div>
      <div
        data-testid="cardio-readback"
        style={RAIL}
        className="flex items-center justify-between gap-2 rounded-r-[8px] bg-primary/10 min-h-11 pl-2.5 pr-1"
      >
        <p className="flex items-center gap-1.5 min-w-0 text-[0.8125rem] text-primary-text">
          <Check className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0">{line}</span>
        </p>
        {/* A CIRCUIT'S SCORE opens again from its log, to change or delete (22 Dec 2026). */}
        {log.user_id && readCircuitNote(log.notes) && <Suspense fallback={null}><CircuitScoreChange profileId={log.user_id} log={log} /></Suspense>}
        {undoable && (
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoing}
            className="shrink-0 min-h-11 px-2 text-xs font-semibold text-primary-text disabled:opacity-50"
            aria-label={`Undo ${line}`}
          >
            {undoing ? 'Undoing…' : 'Undo'}
          </button>
        )}
        {!undoable && onRemoved && (log.id || log.clientId) && (
          <button
            type="button"
            onClick={() => void handleRemove()}
            disabled={removing}
            className="shrink-0 min-h-11 px-2 text-xs font-semibold text-muted-foreground disabled:opacity-50"
            aria-label={`Remove ${line}`}
            data-testid="cardio-remove"
          >
            {removing ? 'Removing…' : 'Remove'}
          </button>
        )}
      </div>
      {figures && <p className="pl-2.5 pt-1 text-[0.75rem] text-muted-foreground tabular-mono" data-testid="cardio-figures">{figures}</p>}
      {heart && <p className="pl-2.5 pt-1 text-[0.75rem] text-muted-foreground tabular-mono" data-testid="cardio-heart">{heart}</p>}
      {justRun && sameLog(justRun.log, log) && <Suspense fallback={null}><LoggedRunFigures of={log} /></Suspense>}
      {/* THE ROUTE the watch recorded on foot (his ruling 28 Nov 2026, "Save the route"); nothing when there is none. */}
      {log.started_at && log.user_id && <Suspense fallback={null}><RouteMap profileId={log.user_id} activity={log.activity_name} startedAt={log.started_at} /></Suspense>}
      {error && <p className="text-[0.625rem] text-destructive px-1 mt-0.5">{error}</p>}
    </div>
  )
}

/**
 * EASY / STEADY / HARD, as one 44px box of three segments — so each is a
 * full-height target rather than a chip. Exported for the one form that logs
 * cardio without being a row (What happened → something else), so effort is
 * the same three words there too.
 */
export function EffortBox({ effort, onEffort, subject }: { effort: EffortKey | null; onEffort: (e: EffortKey) => void; subject?: string }) {
  return (
    <div role="radiogroup" aria-label={subject ? `How hard was ${subject}` : 'How hard'} className="grid grid-cols-3 h-11 rounded-md overflow-hidden bg-[color:var(--surface-raised)]">
      {EFFORTS.map(e => {
        const on = effort === e.key
        return (
          <button
            key={e.key}
            type="button"
            role="radio"
            aria-checked={on}
            title={e.note}
            data-effort={e.key}
            onClick={() => onEffort(e.key)}
            className={`h-11 text-xs transition-colors ${on ? 'bg-primary/20 text-primary-text font-semibold' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {e.label}
          </button>
        )
      })}
    </div>
  )
}

/**
 * THE BOXES AND THE ✓. Controlled: whoever owns the row owns what it logs.
 *
 * The minutes box shows the suggestion faint, exactly as a set row shows its
 * reps, and a ✓ on an empty box takes it — which is what makes a planned row
 * one tap. The effort box is three segments in one 44px box, so each segment
 * is a full-height target rather than a chip.
 */
function EntryBoxes({
  minutes,
  onMinutes,
  minutesHint,
  effort,
  onEffort,
  ready,
  saving,
  onSave,
  saveLabel,
  invalid,
  subject,
}: {
  minutes: string
  onMinutes: (v: string) => void
  minutesHint: number | null
  effort: EffortKey | null
  onEffort: (e: EffortKey) => void
  /** Lights the ✓. Off, it still answers a tap — with the reason — as a set row's does. */
  ready: boolean
  saving: boolean
  onSave: () => void
  saveLabel: string
  invalid: boolean
  /**
   * What this row is ABOUT, for its spoken names. Two rows must not share one
   * spoken name: a finisher's box and the What-happened sheet's box both read
   * "Minutes" at first, and a screen reader — and a driver — could not tell
   * which was which.
   */
  subject?: string
}) {
  return (
    // WITH LARGE TEXT the three words take a line of their own (23 Dec 2026): "Steady" was cut to "Stead" in a 39 px box.
    <div className="@container/cardio space-y-1">
      {/* pr-2, not the set grid's pr-1: the ✓'s invisible 44px tap area
          reaches 8px past its 28px face, and at pr-1 it hung off the card's
          edge — measured by verify:finisher's overflow check. */}
      <div className="grid grid-cols-[4.5rem_1fr_auto] gap-1.5 text-xs text-muted-foreground font-medium pl-2.5 pr-2">
        <span>Minutes</span>
        <span className="@max-[15.5rem]/cardio:invisible">How hard</span>
        <span className="w-7" />
      </div>
      <div style={RAIL} className="grid grid-cols-[4.5rem_1fr_auto] @max-[15.5rem]/cardio:grid-cols-[1fr_auto] gap-1.5 items-center rounded-r-[8px] pl-2.5 pr-2 py-0.5">
        <Input
          type="number"
          inputMode="numeric"
          min="1"
          max={MAX_PLAUSIBLE_CARDIO_MINUTES}
          step="1"
          aria-label={subject ? `${subject} minutes` : 'Minutes'}
          data-field="minutes"
          placeholder={minutesHint != null ? String(minutesHint) : 'min'}
          value={minutes}
          onChange={e => onMinutes(e.target.value)}
          className={`h-11 border-0 bg-[color:var(--surface-raised)] text-sm shadow-none ${invalid ? 'ring-1 ring-destructive' : ''}`}
        />
        <div className="min-w-0 @max-[15.5rem]/cardio:order-last @max-[15.5rem]/cardio:col-span-2"><EffortBox effort={effort} onEffort={onEffort} subject={subject} /></div>
        {/* THE LIT MINT SQUARE, the same control and the same glow as a set's —
            but only lit when a tap would log. Unready, it stays tappable and
            says what is missing, the way a set row refuses a blank weight. */}
        <Button
          variant="ghost"
          size="icon"
          data-testid="cardio-save"
          disabled={saving}
          className={`size-7 shrink-0 p-0 ${ready ? 'glow-pulse' : 'text-muted-foreground bg-[color:var(--surface-raised)]'}`}
          style={ready ? {
            background: 'linear-gradient(180deg, color-mix(in oklab, var(--primary) 84%, white), var(--primary-2))',
            color: 'var(--primary-foreground)',
          } : undefined}
          onClick={onSave}
          aria-label={saveLabel}
        >
          <Check className="size-3.5" />
        </Button>
      </div>
    </div>
  )
}

/** What the minutes box would log: the typed number, else the suggestion. */
function minutesToLog(typed: string, hint: number | null): number | null {
  if (typed.trim() !== '') return parseInt(typed, 10)
  return hint
}

// ===========================================================================
// PLANNED — the finisher, the optional close-out, the walk that IS the day.
// ===========================================================================

/**
 * ONE ROW FOR ANYTHING THE PLAN PRESCRIBES BY TIME AND EFFORT. The plan's
 * minutes sit in the box and its effort is already chosen, so the ✓ alone logs
 * exactly what was prescribed; change either first and it logs what you did.
 *
 * Reads itself back from today's logs by the plan's own activity string —
 * which is also what it writes — so it stays saved across a tab change.
 */
export function PlannedCardioRow({
  prescription,
  label,
  onLogged,
  testid,
  timer,
  hideEntry,
  onDate,
  previewNote,
  hideTitle = false,
  entryLabel,
}: {
  prescription: { activity: string; duration: number; targetRpe?: number; rounds?: { rounds: number; workSeconds: number; restSeconds: number }; reason?: string; format?: TrainingFormat }
  /** A planned interval session's Start (PlannedRoundsStart), drawn under the prescription and over the boxes. */
  timer?: ReactNode
  /** The boxes step aside while the session's round runs or asks how hard it was: one way to log at a time. */
  hideEntry?: boolean
  /** The micro-label over the row — "Finisher", "Optional", "Suggested". */
  label?: string
  onLogged?: () => void
  testid?: string
  /**
   * ANOTHER DAY'S OPTIONAL CARDIO (his report 25 Nov 2026: "The optional rest day exercises should be loggable like
   * other exercises"). A past date: the row reads and logs THAT day, as a set logged after the fact is that day's.
   */
  onDate?: string
  /** A day still to come: the row is the prescription and this line, never boxes (nothing is logged ahead of its day). */
  previewNote?: string
  /** The session hero already says what the plan asks (PlannedSessionHero): the row is only the way to log it. */
  hideTitle?: boolean
  /** A quiet label over the boxes, the hero's "Or log it yourself". */
  entryLabel?: string
}) {
  const { profileId, date: today } = useActiveSession()
  const date = onDate ?? today
  const logs = useCardioLogsToday(onDate)
  const split = splitActivity(prescription.activity)
  const { name } = split
  // A session's rounds stored beside its name (or read off the coach's reason) read as its protocol line, the way one
  // written into the name does.
  const storedRounds = !split.protocol ? plannedRoundsOf(prescription) : null
  const protocol = split.protocol ?? (storedRounds ? blockShape(storedRounds) : null)
  const how = plannedHow(prescription)
  const [minutes, setMinutes] = useState('')
  const [effort, setEffort] = useState<EffortKey | null>(effortForRpe(prescription.targetRpe))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [justSaved, setJustSaved] = useState<CardioLogView | null>(null)
  // Undone logs stay hidden even if a slower read still carries them.
  const undone = useRef<CardioLogView[]>([])

  const fromLogs = logs.find(l => l.activity_name === prescription.activity && !undone.current.some(u => sameLog(u, l))) ?? null
  const saved = justSaved ?? fromLogs

  const handleSave = () => {
    if (!profileId || saving) return
    const mins = minutesToLog(minutes, prescription.duration)
    if (mins == null || !isPlausibleCardioDuration(mins ?? NaN)) {
      setError(`Enter between 1 and ${MAX_PLAUSIBLE_CARDIO_MINUTES} minutes.`)
      return
    }
    if (!effort) { setError('Pick how hard it felt.'); return }
    setError(null)
    setSaving(true)
    const view = saveCardioLog({
      userId: profileId,
      date,
      activityName: prescription.activity,
      durationMinutes: mins,
      intensityRpe: rpeToStore(effort, prescription.targetRpe),
    })
    setSaving(false)
    // "Logged" over a row that never wrote is the lie this whole file exists
    // to stop telling, so the row only turns mint when the store said yes.
    if (!view) { setError("That didn't save — try again in a moment."); return }
    setJustSaved(view)
    onLogged?.()
  }

  return (
    <div className="space-y-1.5" data-testid={testid ?? 'cardio-planned'}>
      {!hideTitle && <div className="pl-2.5 pr-1">
        {label && <p className={`${MICRO} text-primary-text`}>{label}</p>}
        {/* WHAT THE PLAN ASKS, in the exact words the saved row will use for
            what was DONE — "Walk · 20 min · Easy" over "✓ Walk · 20 min ·
            Easy" — so the two can be compared by eye. The short name, because
            the protocol has its own line under it. */}
        <p className="text-sm font-medium text-foreground leading-snug" data-testid="cardio-prescription">
          {prescriptionLine({ activity: name, duration: prescription.duration, targetRpe: prescription.targetRpe })}
        </p>
        {protocol && <p className="text-[0.6875rem] leading-4 text-muted-foreground">{protocol}</p>}
        {/* HOW TO DO A FORMAT OF THE PLAN'S (22 Dec 2026): its reps, its seconds; nobody was told what an EMOM asked. */}
        {how && <p className="mt-0.5 text-[0.75rem] leading-[1.45] text-foreground" data-testid="cardio-how">{how}</p>}
      </div>}
      {!saved && timer}
      {!saved && !hideEntry && entryLabel && <p className={`${MICRO} pt-1.5 pl-2.5 text-muted-foreground`} data-testid="cardio-entry-label">{entryLabel}</p>}
      {saved ? (
        <CardioReadback
          log={saved}
          displayName={name}
          onUndone={() => { undone.current = [...undone.current, saved]; setJustSaved(null); setMinutes('') }}
        />
      ) : previewNote ? (
        <p className="text-xs text-muted-foreground pl-2.5 pr-1" data-testid="cardio-preview-note">{previewNote}</p>
      ) : hideEntry ? null : (
        <EntryBoxes
          minutes={minutes}
          onMinutes={v => { setMinutes(v); setError(null) }}
          minutesHint={prescription.duration}
          effort={effort}
          onEffort={e => { setEffort(e); setError(null) }}
          ready={!!effort}
          saving={saving}
          onSave={handleSave}
          saveLabel={`Log ${name}`}
          invalid={!!error && /minutes/i.test(error)}
          subject={name}
        />
      )}
      {error && <p className="text-[0.625rem] text-destructive px-1">{error}</p>}
    </div>
  )
}

// ===========================================================================
// UNPLANNED — "did you move today?", and the Cardio half of unplanned work.
// ===========================================================================

export interface CardioPick {
  /** The chip's face. */
  label: string
  /** What is written to the log — the same literal the duration memory reads. */
  activity: string
  /** The suggested minutes. */
  minutes: number
  /** What the chip says under the name instead of "N min": a timer block's own shape ("1 × 10s"), because a block
   * shorter than a minute is stored as 1 whole minute and "1 min" was a length nobody did (QA round 2, 8 Nov 2026). */
  detail?: string
  /** The suggested effort, as an RPE so an exact preset number survives (see rpeToStore). */
  rpe?: number
  Icon?: typeof Check
}

/**
 * THE ACTIVITY CHIPS AND ONE ROW. A chip chooses what the row will log, and
 * the row logs it — the same two steps as a set, with the first one already
 * taken when the caller pre-selects (the rest day pre-selects Walk, which
 * keeps its commonest answer at one tap). "Other" opens a name box in the
 * same style as the others.
 *
 * After a save it resets to NOTHING chosen, never back to the pre-selection:
 * a second tap on a still-lit ✓ would otherwise log the same walk twice. With
 * nothing chosen the row is not drawn at all (27 Sep 2026): only the chips.
 */
export function UnplannedCardioEntry({
  picks,
  initialPick = null,
  notes,
  onLogged,
  saveVerb = 'Log',
  defaultMinutes,
  onEaseOffQuestion,
  date: forDate,
  run,
}: {
  /** The timer's run this is the log of: its heart rate and calories go with it (timed-run.ts). */
  run?: TimedRun | null
  /**
   * THE DAY IT IS LOGGED ON, when it is not today: his own workout logged after the fact (25 Nov 2026). Omitted, today.
   */
  date?: string
  picks: readonly CardioPick[]
  /** Index into picks to start on, or null for nothing chosen. */
  initialPick?: number | null
  notes?: string | null
  onLogged?: (view: CardioLogView) => void
  saveVerb?: string
  /**
   * Minutes already known for whatever is chosen, Other included: the timer's
   * block (circuit log, 8 Oct 2026). Without it a typed name under Other lost
   * the minutes the timer had just counted.
   */
  defaultMinutes?: number
  /**
   * Where the ease-off question goes when this row will not be on screen to ask it (Add unplanned work closes its
   * panel on a save). Omitted, the row asks it itself.
   */
  onEaseOffQuestion?: (question: EaseOffQuestion) => void
}) {
  const { profileId, date: today } = useActiveSession()
  const date = forDate ?? today
  const [pick, setPick] = useState<number | 'other' | null>(initialPick)
  const [otherName, setOtherName] = useState('')
  const [minutes, setMinutes] = useState('')
  const chosen = typeof pick === 'number' ? picks[pick] : null
  // AN EFFORT IS ONLY EVER PRE-CHOSEN FROM A PICK THAT CARRIES ONE. "Other"
  // and the timer's prefill start blank: the app cannot know how a round or a
  // class felt, and a lit "Steady" would be it inventing the answer.
  const [effort, setEffort] = useState<EffortKey | null>(chosen ? effortForRpe(chosen.rpe) : null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // HOW FAR, only when she gives it (Sam, 20 Oct 2026, "a proper field"). Never pre-filled: the app cannot know it.
  const [distance, setDistance] = useState('')
  // THE ONE QUESTION AFTER A RUN while a knee, ankle or hip is being eased off (cardio-ease-off.ts). Asked, never blocking.
  const [easeOff, setEaseOff] = useState<EaseOffQuestion | null>(null)

  const choose = (next: number | 'other') => {
    setPick(next)
    setError(null)
    setMinutes('')
    setDistance('')
    setEffort(typeof next === 'number' ? effortForRpe(picks[next].rpe) : null)
  }

  const activityName = pick === 'other' ? otherName.trim() : chosen?.activity ?? ''
  const hint = chosen?.minutes ?? (pick === 'other' ? defaultMinutes ?? null : null)
  const ready = !!activityName && !!effort && (minutes.trim() !== '' || hint != null)

  const handleSave = () => {
    if (!profileId || saving) return
    if (pick == null) { setError('Pick what you did first.'); return }
    if (!activityName) { setError('Name what you did — a walk, a class, a swim.'); return }
    const mins = minutesToLog(minutes, hint)
    if (mins == null) { setError('Enter how many minutes.'); return }
    // `min="1"` is a hint the browser does not enforce: -5 typed here once
    // parsed, passed, and was stored as minus five minutes of cardio.
    if (!isPlausibleCardioDuration(mins)) {
      setError(`Enter between 1 and ${MAX_PLAUSIBLE_CARDIO_MINUTES} minutes.`)
      return
    }
    if (!effort) { setError('Pick how hard it felt.'); return }
    const km = distance.trim() === '' ? null : Number(distance.trim().replace(',', '.'))
    if (km != null && !isPlausibleDistanceKm(km)) { setError(`Enter a distance between 0 and ${MAX_PLAUSIBLE_DISTANCE_KM} km, or leave it empty.`); return }
    setError(null)
    setSaving(true)
    const view = saveCardioLog({
      userId: profileId,
      date,
      activityName,
      durationMinutes: mins,
      intensityRpe: rpeToStore(effort, chosen?.rpe),
      notes: notes ?? null,
      ...runColumns(run),
      ...(km != null || !run ? { distanceKm: km } : {}),
    })
    setSaving(false)
    if (!view) { setError("That didn't save — try again in a moment."); return }
    if (run) runLogged(view, run, { activity: activityName, minutes: mins, rounds: true })
    setPick(null)
    setOtherName('')
    setMinutes('')
    setDistance('')
    setEffort(null)
    onLogged?.(view)
    // Asked after the save, from the ease-offs running now: the log never waits on it.
    const loggedName = activityName
    setEaseOff(null)
    void getActiveAdaptations(profileId)
      .then(rows => {
        const question = easeOffQuestion(loggedName, rows, getAppNow(profileId))
        if (!question) return
        if (onEaseOffQuestion) onEaseOffQuestion(question)
        else setEaseOff(question)
      })
      .catch(() => {})
  }

  // THREE ACROSS WHEN THERE ARE MORE THAN THREE. Unplanned work carries four
  // presets and "Other", and five in a row at 390px left "Incline walk" to
  // truncate to a word and a half.
  const wide = picks.length > 3
  const chip = (on: boolean, size = wide ? '' : 'flex-1') =>
    `${size} min-w-0 h-14 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors ${
      on
        ? 'border-primary/60 bg-primary/10 text-primary-text'
        : 'border-[color:var(--hairline)] bg-[color:var(--surface-raised)] text-foreground hover:bg-accent/40'
    }`

  return (
    <div className="space-y-2" data-testid="cardio-unplanned">
      <div className={wide ? 'grid grid-cols-3 gap-1.5' : 'flex items-stretch gap-1.5'} role="radiogroup" aria-label="What did you do">
        {picks.map((p, i) => {
          const on = pick === i
          const Icon = p.Icon
          return (
            <button
              key={p.label}
              type="button"
              role="radio"
              aria-checked={on}
              data-testid={`quick-log-${p.label.toLowerCase().replace(/\s+/g, '-')}`}
              onClick={() => choose(i)}
              className={chip(on)}
            >
              {Icon && <Icon className="size-4" />}
              <span className="text-xs leading-none truncate max-w-full px-1">{p.label}</span>
              <span className={`text-[0.625rem] leading-none ${on ? 'text-primary-text/80' : 'text-muted-foreground'}`}>{p.detail ?? `${p.minutes} min`}</span>
            </button>
          )
        })}
        <button
          type="button"
          role="radio"
          aria-checked={pick === 'other'}
          data-testid="quick-log-other"
          onClick={() => choose('other')}
          className={chip(pick === 'other', wide ? '' : 'w-[3.25rem] shrink-0')}
        >
          <span className="text-xs leading-none">Other</span>
        </button>
      </div>
      {pick === 'other' && (
        <Input
          aria-label="Other activity"
          // A NAME, NOT A PARAGRAPH (QA round 2, 8 Nov 2026): a 115-character name became an eight-line headline on
          // Home and was printed again beneath it. Forty letters holds "Kettlebell complex and battle ropes".
          maxLength={40}
          data-field="activity"
          placeholder="What did you do? e.g. run, class, row"
          value={otherName}
          onChange={e => { setOtherName(e.target.value); setError(null) }}
          className="h-11 border-0 bg-[color:var(--surface-raised)] text-sm shadow-none"
          autoFocus
        />
      )}
      {/* NO ROW UNTIL A CHIP IS CHOSEN. Ashley, 27 Sep 2026, on an active
          recovery day: "minutes and how hard are duplicated". A suggested
          session's row sat directly above this one, and with nothing chosen
          this one was a second "Minutes / How hard" that could log nothing —
          its ✓ only ever answered "Pick what you did first". The chips ask the
          question; the row appears once there is something for it to log. */}
      {pick !== null && (
        <EntryBoxes
          minutes={minutes}
          onMinutes={v => { setMinutes(v); setError(null) }}
          minutesHint={hint}
          effort={effort}
          onEffort={e => { setEffort(e); setError(null) }}
          ready={ready}
          saving={saving}
          onSave={handleSave}
          saveLabel={activityName ? `${saveVerb} ${activityName}` : `${saveVerb} activity`}
          invalid={!!error && /minutes/i.test(error)}
          subject={activityName || 'this activity'}
        />
      )}
      {pick !== null && (
        <div className="flex items-center gap-2 pl-2.5 pr-2">
          <span className="text-xs font-medium text-muted-foreground">Distance</span>
          <Input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.1"
            aria-label={`${activityName || 'this activity'} distance in km`}
            data-field="distance"
            placeholder="km, optional"
            value={distance}
            onChange={e => { setDistance(e.target.value); setError(null) }}
            className={`h-11 w-28 border-0 bg-[color:var(--surface-raised)] text-sm shadow-none ${error && /distance/i.test(error) ? 'ring-1 ring-destructive' : ''}`}
          />
        </div>
      )}
      {error && <p className="text-[0.625rem] text-destructive px-1">{error}</p>}
      {easeOff && <EaseOffAsk question={easeOff} onDone={() => setEaseOff(null)} />}
    </div>
  )
}

/**
 * THE ONE QUESTION AFTER A RUN while a knee, ankle or hip is being eased off (cardio-ease-off.ts). "Felt fine" puts
 * it away; "It hurt" opens the chat with her message ready to send, never sent for her, so the coach's pain rules
 * triage it. Nothing here changes the plan.
 */
export function EaseOffAsk({ question, onDone }: { question: EaseOffQuestion; onDone: () => void }) {
  const chip = 'min-h-[44px] rounded-full border border-[color:var(--hairline)] px-3 text-[0.8125rem]'
  return (
    <div data-testid="ease-off-question" className="space-y-1.5 rounded-xl bg-[color:var(--surface-raised)] px-3 py-2.5">
      <p className="text-[0.8125rem] text-foreground">{question.text}</p>
      <div className="flex gap-2">
        <button type="button" className={chip} onClick={onDone}>{question.fine}</button>
        <button
          type="button"
          className={chip}
          onClick={() => { setChatPrefill(question.hurtMessage); onDone(); window.location.hash = tabHash('chat') }}
        >
          {question.hurt}
        </button>
      </div>
    </div>
  )
}

// Lives here, beside the row, so every cardio log a screen writes goes through this one file (test:cardio-effort §5).
/** LOGS A FINISHED ROUND AS THE PLANNED SESSION: its own name (so the day reads done), the timer's minutes, the
 *  rounds as the note, and the effort he tapped. Returns false when the store did not take it. */
/**
 * A TIMED PLANNED SESSION, LOGGED AT ITS END (24 Nov 2026): the minutes the timer actually ran (at least one), under the
 * session's own name so the day reads done, at the effort he tapped.
 */
export function logPlannedTimed(args: { profileId: string; date: string; planned: { activity: string; targetRpe?: number }; minutes: number; effort: EffortKey; run?: TimedRun | null }): boolean {
  const view = saveCardioLog({
    userId: args.profileId,
    date: args.date,
    activityName: args.planned.activity,
    durationMinutes: Math.max(1, Math.round(args.minutes)),
    intensityRpe: rpeToStore(args.effort, args.planned.targetRpe),
    ...runColumns(args.run),
  })
  runLogged(view, args.run, { activity: args.planned.activity, minutes: Math.max(1, Math.round(args.minutes)), rounds: false })
  return !!view
}

/** A stopped timer's summary, under the question that logs it: nothing on the website, and nothing when it never ran. */
export function RunSummary({ run, ...about }: { run: TimedRun | null | undefined; activity: string; minutes: number; rounds: boolean }) {
  return run && isPhoneApp() ? <Suspense fallback={null}><RunFigures run={run} {...about} /></Suspense> : null
}

/**
 * A DESIGNED CIRCUIT, LOGGED AT ITS END WITH ITS SCORE (circuit scoring, 19 Dec 2026): under the workout's own name so
 * the day reads done, the time it ran, the score and shape as the note, at the effort he tapped, else as the design
 * prescribed it (RPE 7: "go hard but even", and the caution's cap), the rule a plan logged as prescribed keeps.
 */
export function logCircuitWorkout(args: { profileId: string; date: string; name: string; minutes: number; note: string; effort: EffortKey | null; prescribedRpe?: number; run?: TimedRun | null }): CardioLogView | null {
  return saveCardioLog({
    userId: args.profileId,
    date: args.date,
    activityName: args.name,
    durationMinutes: Math.max(1, Math.round(args.minutes)),
    intensityRpe: circuitRpe(args.effort, args.prescribedRpe),
    notes: args.note,
    ...runColumns(args.run),
  })
}
/** The effort stored for a circuit: his word, else as prescribed (and the note says he gave none: circuit-note.ts). */
export function circuitRpe(effort: EffortKey | null, prescribedRpe: number = CIRCUIT_PRESCRIBED_RPE): number {
  return effort ? rpeToStore(effort, prescribedRpe) : prescribedRpe
}
/** A designed circuit's prescribed effort: hard but even (RPE 7), which is also the health caution's cap. */
export const CIRCUIT_PRESCRIBED_RPE = 7

export function logPlannedRound(args: { profileId: string; date: string; planned: { activity: string; targetRpe?: number }; config: RoundConfig; effort: EffortKey; summary?: RoundLogSummary; run?: TimedRun | null }): boolean {
  // Ended early: what was done ("4 of 5 rounds · ..." in the note, the minutes actually run), else the whole round.
  const summary = args.summary ?? roundLogSummary(args.config)
  const view = saveCardioLog({
    userId: args.profileId,
    date: args.date,
    activityName: args.planned.activity,
    durationMinutes: summary.durationMinutes,
    intensityRpe: rpeToStore(args.effort, args.planned.targetRpe),
    notes: summary.detail,
    ...runColumns(args.run),
  })
  runLogged(view, args.run, { activity: args.planned.activity, minutes: summary.durationMinutes, rounds: true })
  return !!view
}
