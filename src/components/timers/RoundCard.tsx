import type { ReactNode } from 'react'
import { Maximize2, ArrowRight, ChevronRight } from 'lucide-react'
import { LiveHeart } from '@/components/LiveHeart'
import { Button } from '@/components/ui/button'
import { useTimers, ROUND_LEAD_IN_SECONDS } from '@/hooks/useTimers'
import { FIELD, roundPhaseOf, formatRemaining } from '@/components/timers/round-phase'
import {
  roundSubline, roundHeadline, roundDoneLabel, roundStyleOf, roundEndedEarlySummary, roundNow, roundMoves, finishedLogSummary,
  describeRoundPreset, protocolNameOf, presetForConfig, secondsPhrase,
  totalRoundSeconds, leadInMsOf, sessionRoundNumber, sessionTotalRounds, isScoredBlock, scoredClockMs, scoredLogSummary,
  type RoundConfig, type RoundLogSummary,
} from '@/lib/timer-engine'

// ---------------------------------------------------------------------------
// THE ROUND, AS A CARD — design handoff 2a, then 4a on 13 Sep 2026.
//
// 2a made a RUNNING round a card instead of a takeover: the flooded field is
// the right surface when the phone is on the floor three metres away and the
// wrong one when you are standing over it deciding what to do next.
//
// 4a made the card PERMANENT. There is no "Change the intervals" row any
// more, so when nothing is running this same card is what says what you would
// be starting and how long it takes — same box, same pips, same buttons in
// the same places. Starting swaps the clock in; nothing moves. A second
// component for the idle state would have been two boxes that had to be kept
// looking identical, which is the same bet this file already refused to make
// about the phase colours.
//
// ONE PHASE MAP, IMPORTED. The colours, and the rule for deriving which phase
// is current, both come from RoundField. Two surfaces showing the same
// running timer must not be able to disagree about what it is doing.
//
// PHASE IS DERIVED, NEVER STORED — the same rule the field keeps.
// ---------------------------------------------------------------------------

/**
 * The clock's tint on each phase. Light, so it reads against the card's dark
 * `--card` rather than against the phase colour — the card is not flooded,
 * only edged, so the numerals cannot use the field's dark inks.
 */
const CLOCK_TINT: Record<string, string> = {
  ready: 'var(--num-hero)',
  work: 'var(--num-hero)',
  rest: 'var(--phase-rest-clock)',
  done: 'var(--phase-done-clock)',
}

/** The phase's WORDS on the card: its fill is made to be printed on, and on a light card three of the four were not
 *  readable as writing (22 Dec 2026). */
const EYEBROW: Record<string, string> = {
  idle: 'var(--muted-foreground)',
  ready: 'var(--foreground)',
  // Darkened a step: 10.5px over the phase's own tint measured 4.43-4.47:1 on Golden, Teal and Glacier.
  work: 'color-mix(in srgb, var(--primary-text) 78%, var(--foreground))',
  rest: 'var(--phase-rest-text)',
  done: 'var(--phase-done-clock)',
}

/** The idle edge — present but quiet, so the card reads as waiting rather than off. */
const IDLE_EDGE = 'rgba(var(--glow-rgb), .45)'

export function RoundCard({ live, idleConfig, onLogSession, hero = false, onOpenSetup, note }: {
  /**
   * Whether a round is actually running. OWNED BY THE TAB, not re-derived
   * here: ToolsTab needs the same answer to decide between this card and the
   * flooded field, and two readings of "is a round live" that could disagree
   * is exactly the class of bug the phase map avoids.
   */
  live: boolean
  /** What Start would run, when nothing is. Absent means there is nothing to describe. */
  idleConfig?: RoundConfig | null
  /** Same contract as the field's: absent means the finished button stops offering to log. */
  onLogSession?: (summary: RoundLogSummary) => void
  /**
   * THE TOOLS TAB'S HERO, design handoff 2a (31 Oct 2026): the same card,
   * drawn as the page's one glowing card while a round runs — edged and lit in
   * the phase colour, a 56px clock. Restyle only: the eyebrow, clock, pips and
   * buttons are the same ones, from the same phase map.
   */
  hero?: boolean
  /** Opens the round timer's sheet (presets, queue a switch). The protocol name becomes that button. */
  onOpenSetup?: () => void
  /** A line under the buttons — the tab says why the stopwatch and lap are not offered right now. */
  note?: ReactNode
}) {
  const timers = useTimers()
  const config = live ? timers.roundConfig : (idleConfig ?? timers.selectedRoundConfig)
  if (!config) return null

  const phase = live ? roundPhaseOf(timers) : 'idle'
  const phaseColour = phase === 'idle' ? IDLE_EDGE : FIELD[phase].bg
  const ink = phase === 'idle' ? undefined : FIELD[phase].ink
  const remainingMs = timers.phaseRemainingMs ?? 0

  // THE IDLE CLOCK IS THE BLOCK'S LENGTH, and it is the engine's own
  // arithmetic rather than a second copy of it — rounds x work + (rounds-1) x
  // rest, countdown excluded, because the countdown is not training.
  const idleSeconds = Math.round(totalRoundSeconds(config) - leadInMsOf(config) / 1000)

  // A bare count during the countdown and m:ss after it — the same split the
  // field makes, for the same reason: one is a count to a start, the other a
  // duration.
  const clock = phase === 'idle'
    ? formatRemaining(idleSeconds * 1000)
    : phase === 'ready'
      ? String(Math.max(0, Math.ceil(remainingMs / 1000)))
      // A FOR TIME COUNTS UP (circuit scoring): its time is the score.
      : formatRemaining(scoredClockMs(config, phase, remainingMs))

  const scored = isScoredBlock(config)
  const isForTime = roundStyleOf(config) === 'fortime'
  const tally = timers.roundTally
  // WHAT TO DO NOW, read once for the card and the full screen (timer-engine.ts roundNow).
  const now = phase === 'idle' ? { move: null, next: null, place: null, count: null } : roundNow(config, phase, timers.currentRound, tally)
  const moves = scored && phase !== 'idle' ? roundMoves(config) : []
  const phaseWord = roundStyleOf(config) === 'emom' || scored ? '' : phase === 'rest' ? ' · rest' : ' · work'
  const totalRounds = sessionTotalRounds(config)
  const noun = roundStyleOf(config) === 'emom' ? 'intervals' : 'rounds'
  const eyebrow = phase === 'idle'
    ? `Ready · ${totalRounds} ${noun}`
    : phase === 'done'
      ? roundDoneLabel(config)
      : phase === 'ready' ? 'Get ready'
        : now.place ? `${now.place}${phase === 'rest' ? ' · rest' : ''}`
          : `${roundHeadline(config, timers.currentRound)}${phaseWord}${now.count ? ` · ${now.count}` : ''}`

  const preset = presetForConfig(config)

  // DONE ON A FOR TIME (circuit scoring): the time stops and goes to the score.
  const forTimeDone = isForTime && !!onLogSession && phase === 'work'
  const primaryLabel = phase === 'done'
    ? (onLogSession ? 'Log session' : 'Done')
    : forTimeDone ? 'Done' : timers.running ? 'Pause' : 'Resume'
  const logScored = () => {
    const s = timers.stopScoredRound()
    if (s && onLogSession) onLogSession(scoredLogSummary(config, s))
  }

  // END AND LOG (his report 11 Dec 2026): once a round counts, a round paused or running can be ended and logged as
  // what was done ("4 of 5 rounds"), down the same road Log session takes. Never before a round counts, never offered
  // where nothing can log it.
  const canEndEarly = !!onLogSession && (phase === 'work' || phase === 'rest')
    && (scored ? !isForTime : !!roundEndedEarlySummary(config, timers.roundElapsedMs))
  const onEndEarly = () => {
    if (scored) { logScored(); return }
    const summary = timers.endRoundEarly()
    if (summary && onLogSession) onLogSession(summary)
  }

  const onPrimary = () => {
    if (phase === 'done') {
      // THE SAME RULE THE FIELD KEEPS, and for the same reason it had to be
      // fixed there: no reset until the write lands, and no offer to log at
      // all when nothing can record it.
      if (!onLogSession) { timers.reset(); return }
      onLogSession(finishedLogSummary(config, tally))
      return
    }
    if (forTimeDone) { logScored(); return }
    if (timers.running) timers.pauseRound()
    else timers.resumeRound()
  }

  // THE QUEUED SWITCH, said before it happens — 4a. The round it lands on is
  // counted in the SESSION, so it matches the eyebrow above it rather than
  // the block's own restarting count.
  const queued = live ? timers.queuedRoundConfig : null
  const queuedAtRound = queued
    ? Math.min(sessionRoundNumber(config, timers.currentRound) + 1, totalRounds)
    : 0

  const pipDim = 'var(--hairline)'

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={phase === 'idle'
        ? `${eyebrow}. ${formatRemaining(idleSeconds * 1000)} in total.`
        : `${eyebrow}. ${formatRemaining(remainingMs)} remaining.`}
      data-round-card
      data-round-phase={phase}
      data-round-card-hero={hero || undefined}
      style={hero ? {
        // THE PHASE IS THE WHOLE EDGE on the hero, and its glow: mint at work,
        // amber at rest (--phase-rest), the field's own colours.
        background: `radial-gradient(120% 90% at 100% 0%, color-mix(in srgb, ${phaseColour} 22%, transparent), transparent 60%), var(--card)`,
        borderRadius: 24,
        padding: 20,
        boxSizing: 'border-box',
        border: `1px solid ${phaseColour}`,
        boxShadow: `0 0 calc(24px * var(--glow-strength, 1)) color-mix(in srgb, ${phaseColour} 28%, transparent), 0 10px 30px rgba(0,0,0,.35)`,
      } : {
        background: 'var(--card)',
        borderRadius: 18,
        padding: 16,
        boxSizing: 'border-box',
        // The phase, read from the edge of the card at a glance — the flooded
        // field's whole-surface colour, reduced to the one stripe a card can
        // carry without becoming a different component.
        boxShadow: `inset 3px 0 0 ${phaseColour}`,
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className="font-semibold uppercase"
          style={{
            fontSize: '0.65625rem',
            letterSpacing: '.16em',
            color: EYEBROW[phase],
          }}
        >
          {eyebrow}
        </span>
        {/* THE LIVE HEART RATE (option 3): only while a paired strap is sending, never during the idle card. */}
        {phase !== 'idle' && <LiveHeart className="ml-auto mr-2 text-[0.75rem] text-muted-foreground" />}
        {onOpenSetup ? (
          // THE WAY BACK INTO THE ROUND'S SETTINGS while it runs (switch
          // protocol at the next round, the sound) — the Round tile is not on
          // the tab while a round is live, so the protocol's own name opens it.
          <button
            type="button"
            data-round-card-protocol
            data-timer-choice="round"
            onClick={onOpenSetup}
            aria-label={`${protocolNameOf(config)} — round timer settings`}
            className="hit-slop-44 -my-1 flex shrink-0 items-center gap-0.5 text-[0.6875rem]"
            style={{ color: 'var(--text-tertiary)' }}
          >
            {protocolNameOf(config)}
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        ) : (
          <span
            data-round-card-protocol
            className="shrink-0 text-[0.6875rem]"
            style={{ color: preset ? 'var(--muted-foreground)' : 'var(--primary-text)' }}
            title={preset ? describeRoundPreset(preset) : undefined}
          >
            {protocolNameOf(config)}
          </span>
        )}
      </div>

      {/* THE MOVE, over the clock (22 Dec 2026): the one to do now, or in a rest and the get-ready count the one coming. */}
      {(now.move || now.next) && (
        <p className="mt-2 text-[1.25rem] font-bold leading-[1.15]" data-round-card-move={now.move ? 'now' : 'next'}>
          {now.move ? now.move.name : `Next: ${now.next!.name}`}
          {(now.move ?? now.next)!.target && <span className="tabular-mono"> · {(now.move ?? now.next)!.target}</span>}
          {now.move && now.next && <span className="block text-[0.8125rem] font-medium text-text-tertiary">Next: {now.next.name}</span>}
        </p>
      )}

      <div className={hero ? 'mt-2.5 flex items-baseline justify-between gap-2.5' : 'mt-1.5 flex items-baseline gap-2.5'}>
        <span
          data-round-card-clock
          className="tabular-mono"
          style={{ fontSize: hero ? '3.5rem' : '2.5rem', fontWeight: 700, lineHeight: 1, letterSpacing: hero ? '-.04em' : '-.03em', color: CLOCK_TINT[phase] ?? 'var(--num-hero)' }}
        >
          {clock}
        </span>
        <span className={hero ? 'text-right text-[0.8125rem]' : 'text-[0.78125rem]'} style={{ color: 'var(--text-tertiary)' }}>
          {phase === 'idle' ? secondsPhrase(config) : roundSubline(config, phase, timers.currentRound)}
        </span>
      </div>

      {/* One pip per round of the SESSION, filled to where she is. Overall
          progress; the clock above carries the current phase, so neither
          repeats the other. */}
      <div aria-hidden className={hero ? 'mt-3.5 flex gap-1' : 'mt-3 flex gap-[5px]'} data-round-pips={totalRounds}>
        {Array.from({ length: totalRounds }, (_, i) => {
          const here = sessionRoundNumber(config, timers.currentRound)
          const done = phase !== 'idle' && phase !== 'ready' && (phase === 'done' || i + 1 < here)
          const current = phase !== 'idle' && phase !== 'ready' && phase !== 'done' && i + 1 === here
          return (
            <span
              key={i}
              className="flex-1 rounded-[2px]"
              style={hero ? {
                // The hero's pips: rounds behind her mint, the one she is in
                // the phase colour; a finished round keeps its finish colour.
                height: 5,
                background: current ? phaseColour
                  : done ? (phase === 'done' ? phaseColour : 'var(--primary)') : pipDim,
              } : {
                height: 4,
                background: current
                  ? `color-mix(in srgb, ${phaseColour} 55%, transparent)`
                  : done ? phaseColour : pipDim,
              }}
            />
          )
        })}
      </div>

      {moves.length > 0 && (
        <ol className="mt-3 text-[0.9375rem]" data-round-card-moves>
          {moves.map((m, k) => (
            <li key={`${m.name}-${k}`} className="flex justify-between gap-3 py-0.5">
              <span className="min-w-0">{m.name}</span>{m.target && <span className="tabular-mono shrink-0 font-semibold">{m.target}</span>}
            </li>
          ))}
        </ol>
      )}

      {/* +1 ROUND ON AN AMRAP (circuit scoring): the tally the score is pre-filled from, with a way back from a mis-tap. */}
      {now.count && (phase === 'work' || phase === 'done') && (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            data-round-tally
            disabled={isForTime && !!config.roundsTarget && tally >= config.roundsTarget}
            onClick={() => timers.addRoundTally(1)}
            className="flex-1 font-semibold"
            style={{ height: 52, borderRadius: 12, border: `1px solid ${phaseColour}`, background: 'transparent', color: 'var(--foreground)', fontSize: '1rem' }}
          >
            +1 round
          </button>
          <button
            type="button"
            data-round-tally-undo
            aria-label="Take one round off"
            disabled={tally === 0}
            onClick={() => timers.addRoundTally(-1)}
            className="shrink-0 font-semibold"
            style={{ height: 52, minWidth: 52, borderRadius: 12, border: '1px solid var(--hairline)', background: 'transparent', color: 'var(--text-tertiary)', fontSize: '1.125rem' }}
          >
            −1
          </button>
        </div>
      )}

      {queued && (
        <div
          data-round-queued
          className="mt-3 flex items-center gap-2"
          style={{ padding: '9px 12px', borderRadius: 11, background: 'color-mix(in srgb, var(--role-warn) 12%, transparent)' }}
        >
          <ArrowRight className="size-3.5 shrink-0" style={{ color: 'var(--role-warn)' }} aria-hidden />
          <span className="min-w-0 flex-1 text-[0.75rem]" style={{ color: 'var(--role-warn-text)' }}>
            Switching to {protocolNameOf(queued)} at round {queuedAtRound}
          </span>
          <button
            type="button"
            data-round-queued-undo
            onClick={() => timers.clearQueuedRound()}
            className="shrink-0 text-[0.75rem] font-semibold"
            style={{ color: 'var(--role-warn-text)' }}
          >
            Undo
          </button>
        </div>
      )}

      <div className={hero ? 'mt-4 flex gap-2' : 'mt-3.5 flex gap-2'}>
        {phase === 'idle' ? (
          <Button
            data-round-card-start
            onClick={() => timers.startRound(config, 'his')}
            className="flex-1"
            style={{ height: 44, borderRadius: 12 }}
          >
            {/* THE COUNTDOWN IS NAMED ON THE BUTTON, and this is a deliberate
                departure from 4a's copy, which reads only "Start". An app that
                pauses for ten seconds after a tap without having said it would
                is indistinguishable from one that has not started — the reason
                the promise was put on the button in the first place, and the
                property test:round-timer §7 exists to hold. The mock had no
                view of that; honesty wins over the shorter word. */}
            Start · {ROUND_LEAD_IN_SECONDS}s countdown
          </Button>
        ) : (
          <>
            {timers.resumeRefused && phase !== 'done' ? <p role="status" className="flex-1 text-[0.8125rem]" data-testid="round-held">{timers.resumeRefused}</p> : <button
              type="button"
              data-round-card-primary
              onClick={onPrimary}
              className="flex-1 font-semibold"
              style={{ height: 44, borderRadius: 12, border: 0, background: phaseColour, color: ink, fontSize: '0.9375rem' }}
            >
              {primaryLabel}
            </button>}
            {canEndEarly && (
              <button
                type="button"
                data-round-end-early
                onClick={onEndEarly}
                className="shrink-0 font-medium"
                style={{ height: 44, padding: '0 12px', borderRadius: 12, border: '1px solid var(--hairline)', background: 'transparent', color: 'var(--text-tertiary)', fontSize: '0.875rem' }}
              >
                End and log
              </button>
            )}
            <button
              type="button"
              data-round-card-reset
              onClick={() => timers.reset()}
              className="shrink-0 font-medium"
              style={{ height: 44, padding: canEndEarly ? '0 12px' : '0 16px', borderRadius: 12, border: '1px solid var(--hairline)', background: 'transparent', color: 'var(--text-tertiary)', fontSize: '0.875rem' }}
            >
              Reset
            </button>
          </>
        )}
        {/* ONE ICON WHEN END AND LOG IS THERE: four labelled buttons do not fit a phone's card, and the label is spoken. */}
        <button
          type="button"
          data-round-card-fullscreen
          aria-label={canEndEarly ? 'Full screen' : undefined}
          onClick={() => { if (!live) timers.startRound(config, 'his'); timers.setRoundFullScreen(true) }}
          className="flex shrink-0 items-center justify-center gap-1.5 font-medium"
          style={{ height: 44, minWidth: 44, padding: canEndEarly ? 0 : '0 14px', borderRadius: 12, border: 0, background: 'var(--surface-raised)', color: 'var(--text-tertiary)', fontSize: '0.875rem' }}
        >
          <Maximize2 className="size-3.5" aria-hidden />
          {!canEndEarly && 'Full screen'}
        </button>
      </div>
      {note && <p data-round-card-note className="mt-3 text-[0.71875rem] leading-[1.4] text-[color:color-mix(in_srgb,var(--muted-foreground)_45%,var(--foreground))]">{note}</p>}
    </div>
  )
}
