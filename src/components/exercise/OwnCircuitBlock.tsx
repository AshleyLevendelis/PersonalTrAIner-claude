import { Suspense, useEffect, useMemo, useState } from 'react'
import { Check, Play, Timer, Trash2 } from 'lucide-react'
import { useTimers } from '@/hooks/useTimers'
import { lazyWithReload } from '@/lib/chunk-reload'
import { tabHash } from '@/lib/app-route'
import { timerRunningLine, type LiveTimer } from '@/lib/timer-request'
import { circuitScores, scoreLine, subscribeCircuitScores, type CircuitScoreRecord } from '@/lib/circuit-score'
import { startCircuitLabel, ownCircuitConfig, ownCircuitCounter, ownCircuitScore, roundIsThisCircuit, type OwnCircuitView } from '@/lib/own-circuit'
import { PRIMARY_CTA_CLASS, PRIMARY_CTA_STYLE } from '@/components/OnePage'

// The score sheet is the timer's own (CircuitScoreSheet): one road for the timer's end and for logging without it.
const CircuitScoreSheet = lazyWithReload(() => import('@/components/timers/CircuitScoreSheet').then(m => ({ default: m.CircuitScoreSheet })))

/**
 * A DESIGNED CIRCUIT ON THE WORKOUT SCREEN (his live report, 21 Dec 2026; own-circuit.ts): one block, never a card of
 * sets per station. The shape in one line, the warm-up first, the stations in order with their time or target, one Start
 * that runs the round timer at the design's numbers (the chat's and the watch's Start), the round counter while it runs,
 * and the score once saved. "Log it without the timer" opens the same score sheet the timer's end opens.
 */
export function OwnCircuitBlock({ profileId, view, live, weekNumber, onLeave, onLogged, onRemove }: {
  profileId: string
  view: OwnCircuitView
  /** Today, live: Start and the counter. A past day logs it without the timer only. */
  live: boolean
  weekNumber: number | null
  /** Closes the workout screen without removing anything, before the Tools tab opens. */
  onLeave: () => void
  /** A score saved or changed (the record), or deleted (null), and the line that says so. */
  onLogged: (record: CircuitScoreRecord | null, line: string) => void
  /** Takes the circuit off while nothing of it is logged. */
  onRemove?: () => void
}) {
  const timers = useTimers()
  const leadIn = timers.timerPrefs.countdownSeconds
  const [logging, setLogging] = useState(false)
  const [scoresAt, setScoresAt] = useState(0)
  useEffect(() => subscribeCircuitScores(() => setScoresAt(n => n + 1)), [])
  const score = useMemo(() => ownCircuitScore(circuitScores(profileId), view), [profileId, view, scoresAt])

  const roundLive = timers.mode === 'round' && !!timers.roundConfig && (timers.running || timers.isRoundComplete || timers.isActive)
  const mine = roundLive && roundIsThisCircuit(timers.roundConfig, view)
  // WHATEVER ELSE IS RUNNING IS NEVER REPLACED (the chat's rule): the button opens it instead.
  const other: LiveTimer | null = mine ? null : roundLive ? 'round'
    : timers.mode !== 'round' && (timers.running || (timers.isActive && !timers.isCountdownDone))
      ? (timers.mode === 'countdown' ? 'countdown' : timers.mode === 'lap' ? 'lap timer' : 'stopwatch')
      : null

  const goToTimer = () => { onLeave(); window.location.hash = tabHash('tools') }
  const start = () => {
    if (mine) { timers.setRoundFullScreen(true); goToTimer(); return }
    if (other) { if (roundLive) timers.setRoundFullScreen(true); else timers.requestScreenOpen(); goToTimer(); return }
    timers.startRound(ownCircuitConfig(view, leadIn), 'plan')
    timers.setRoundFullScreen(true)
    goToTimer()
  }

  const counter = mine && timers.roundConfig
    ? ownCircuitCounter(view, { config: timers.roundConfig, currentRound: timers.currentRound, tally: timers.roundTally, complete: timers.isRoundComplete })
    : null

  return (
    <section className="rounded-2xl bg-card p-4" data-testid="own-circuit" aria-label="Circuit">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[0.6875rem] font-semibold uppercase tracking-[.2em] text-primary-text">Circuit</p>
          <p className="mt-1 text-[1.0625rem] font-semibold leading-snug" data-testid="own-circuit-shape">{view.shape}</p>
        </div>
        {onRemove && !score && !mine && (
          <button type="button" aria-label="Remove this circuit" data-testid="own-circuit-remove" onClick={onRemove}
            className="flex size-11 shrink-0 items-center justify-center text-muted-foreground"><Trash2 className="size-4" aria-hidden /></button>
        )}
      </div>

      {view.warmUp && (
        <p className="mt-3 text-[0.875rem] text-muted-foreground" data-testid="own-circuit-warmup">
          <span className="font-medium text-foreground">Warm up first</span> · {view.warmUp}
        </p>
      )}

      <ol className="mt-3 flex flex-col" data-testid="own-circuit-stations">
        {view.stations.map((s, k) => (
          <li key={`${s.name}-${k}`} className="flex items-center gap-3 border-t border-[color:var(--hairline)] py-2.5 first:border-t-0" data-testid="own-circuit-station" data-name={s.name}>
            <span className="tabular-mono w-5 shrink-0 text-[0.8125rem] text-muted-foreground">{k + 1}</span>
            <span className="min-w-0 flex-1 text-[0.9375rem] font-medium">{s.name}</span>
            <span className="tabular-mono shrink-0 text-[0.875rem] text-muted-foreground" data-testid="own-circuit-detail">{s.detail}</span>
          </li>
        ))}
      </ol>

      {counter && (
        <p className="mt-2 rounded-xl px-3 py-2 text-[0.9375rem] font-semibold tabular-nums" style={{ background: 'rgba(var(--glow-rgb), .12)' }} data-testid="own-circuit-counter" role="status">
          {counter}
        </p>
      )}

      {score ? (
        // OPENS THE SCORE TO CHANGE OR DELETE IT (22 Dec 2026): one line of words with no way back was all he had.
        <button type="button" onClick={() => setLogging(true)} className="mt-2 flex min-h-11 w-full items-center gap-2 text-left text-[0.9375rem] font-medium">
          <Check className="size-4 shrink-0 text-primary-text" aria-hidden />
          <span className="min-w-0 flex-1" data-testid="own-circuit-logged" role="status">Logged · {scoreLine(score.score)}</span>
          <span className="shrink-0 text-[0.8125rem] font-semibold text-primary-text" data-testid="own-circuit-change">Change</span>
        </button>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          {live && (
            <button type="button" data-testid="own-circuit-start" onClick={start} className={`${PRIMARY_CTA_CLASS} inline-flex items-center justify-center gap-2`} style={PRIMARY_CTA_STYLE}>
              {mine ? <><Timer className="size-4" aria-hidden /> Open the timer</>
                : other ? <><Timer className="size-4" aria-hidden /> {timerRunningLine(other)}</>
                  : <><Play className="size-4" aria-hidden /> {startCircuitLabel(leadIn)}</>}
            </button>
          )}
          {!mine && (
            <button type="button" data-testid="own-circuit-log" onClick={() => setLogging(true)}
              className="flex min-h-11 items-center justify-center rounded-2xl border text-[0.875rem] font-semibold">
              {live ? 'Log it without the timer' : 'Log it'}
            </button>
          )}
        </div>
      )}

      {logging && (
        <Suspense fallback={null}>
          <CircuitScoreSheet open={logging} onOpenChange={setLogging} profileId={profileId} config={ownCircuitConfig(view, 0)} summary={null}
            liveWeek={weekNumber} releaseTimer={false}
            onSaved={line => {
              setLogging(false)
              onLogged(ownCircuitScore(circuitScores(profileId), view), line)
            }}
            onRemoved={line => { setLogging(false); onLogged(null, line) }} />
        </Suspense>
      )}
    </section>
  )
}
