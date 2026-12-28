import type React from 'react'
import { ChevronDown } from 'lucide-react'
import { useTimers } from '@/hooks/useTimers'
import { useBackCloses } from '@/lib/back-closes'
import { TAB_BAR_HEIGHT_PX } from '@/components/BottomTabBar'
import { isScoredBlock, scoredClockMs, scoredLogSummary, finishedLogSummary, roundNow, roundMoves, roundSubline, roundHeadline, roundDoneLabel, roundStyleOf, roundEndedEarlySummary, intervalNoun, sessionRoundNumber, sessionTotalRounds, type RoundConfig, type RoundLogSummary } from '@/lib/timer-engine'

// ---------------------------------------------------------------------------
// THE ROUND TIMER AS A FIELD — design handoff "Timer colour states", 2a.
//
// The running round timer used to say what it was doing with a text colour
// and nothing else: mint numerals for work, amber for rest, and no signal at
// all for completion. That is a phone-in-hand signal. Between sets you are
// three to five metres away, so it floods the whole tab instead — you read
// the state from the rack, not from arm's length.
//
//   work → --primary        rest → --phase-rest     finished → --destructive
//
// Text and controls on top take the phase's own ink (--phase-*-ink): dark on
// a dark theme's bright phase colours, light on a light theme's deep ones
// (22 Dec 2026: dark ink on Modern Neutral's own colour measured 1.4:1).
// Every word is the full ink, never a faded one: it is read from the floor.
//
// PHASE IS DERIVED, NEVER STORED. useTimers already computes round, phase and
// remaining from one anchor; adding a phase variable here would create a
// second source of truth for a fact the engine already owns.
//
// THE DOCK IS NEVER COVERED. The field is absolutely positioned with
// `bottom: TAB_BAR_HEIGHT_PX`, so navigation stays put and stays dark on all
// three states — you can walk away mid-round and the timer keeps running,
// because useTimers is deadline-anchored at the provider.
// ---------------------------------------------------------------------------

import { FIELD, roundPhaseOf, formatRemaining, type Phase } from './round-phase'
export { FIELD, roundPhaseOf, formatRemaining, type Phase }

/**
 * What this phase is, said as a person would.
 *
 * THE LAST ROUND HAS NO REST AFTER IT, and this is where that matters. The
 * engine is explicit that six rounds means six work intervals and five rests
 * (see computeRoundState). The design prototype's copy said "N seconds rest
 * next" on every work phase, which is untrue on the final one — so the last
 * round says what actually happens instead.
 */
// MOVED INTO THE ENGINE, 12 Sep 2026, when EMOM arrived. An EMOM has no rest
// to promise, so every sentence here needed a second version — and two copies
// of the wording is how the dock's one-line summary and this field would come
// to call the same interval by two different names. roundSubline keeps the
// rule this function was written for (the final round says what actually
// happens, because "20s rest next" was untrue there) and adds the EMOM case.
const subline = roundSubline

export function RoundField({ onLogSession }: {
  /**
   * Hands the finished round to whoever can write it down. Optional only
   * because the type says so; when it is absent the button below stops
   * offering to log, rather than offering and doing nothing — which is the
   * exact defect this prop exists to fix.
   */
  onLogSession?: (summary: RoundLogSummary) => void
} = {}) {
  const timers = useTimers()
  // THE PHONE'S BACK LEAVES FULL SCREEN, as its own button does; it went to Home and left the round flooding Tools.
  useBackCloses(true, () => timers.setRoundFullScreen(false))
  const config = timers.roundConfig
  if (!config) return null

  const phase: Phase = roundPhaseOf(timers)
  const { bg, ink } = FIELD[phase]
  const line = `color-mix(in srgb, ${ink} 16%, transparent)`
  const pipDim = `color-mix(in srgb, ${ink} 22%, transparent)`

  const remainingMs = timers.phaseRemainingMs ?? 0
  const phaseSeconds = phase === 'ready'
    ? Math.max(1, config.leadInSeconds ?? 0)
    : phase === 'rest' ? config.restSeconds : config.workSeconds
  // A BARE COUNT DURING THE COUNTDOWN, not 0:10. `m:ss` reads as a duration —
  // how long a thing lasts — and this is the other thing, a count down to a
  // start. Ten big numerals falling to one is what she asked for; the work and
  // rest phases keep the clock they have always had.
  const clock = phase === 'ready'
    ? String(Math.max(0, Math.ceil(remainingMs / 1000)))
    : formatRemaining(scoredClockMs(config, phase, remainingMs))
  const scored = isScoredBlock(config)
  const isForTime = roundStyleOf(config) === 'fortime'
  const tally = timers.roundTally
  // WHAT TO DO NOW, read once for the card and this screen (timer-engine.ts roundNow).
  const now = roundNow(config, phase, timers.currentRound, tally)
  const moves = scored ? roundMoves(config) : []
  const [countBig, countOf] = now.count ? [now.count.split(' ')[0], now.count.split(' ').slice(1).join(' ')] : ['', '']
  const spokenMove = now.move ? ` ${now.move.name}${now.move.target ? `, ${now.move.target}` : ''}.` : now.next && phase !== 'done' ? ` Next: ${now.next.name}.` : ''
  // Elapsed fraction OF THE CURRENT PHASE — the bar fills across each phase
  // and sits full when the session ends. The pips carry overall progress;
  // one graphic, one meaning.
  const progress = phase === 'done'
    ? 1
    : Math.min(1, Math.max(0, 1 - remainingMs / Math.max(1, phaseSeconds * 1000)))

  const roundLabel = phase === 'done'
    ? roundDoneLabel(config)
    : phase === 'ready' ? 'Get ready'
    : now.place ?? `${roundHeadline(config, timers.currentRound)}${now.count ? ` · ${now.count}` : ''}`

  // NO PHASE WORD FOR AN EMOM. "Work" beside the clock implies a Rest it
  // alternates with, and an EMOM has none — the interval is the whole of it.
  // Dropped on the screen AND in the dock's chip from the same rule, because
  // the two saying different things about one running timer is how this
  // codebase's timer bugs have always started.
  const phaseWord = phase === 'done'
    ? 'Session complete'
    : phase === 'ready' ? 'Starting'
    : roundStyleOf(config) === 'emom' || scored ? ''
    : phase === 'work' ? 'Work' : 'Rest'

  // "Done" when nothing can record it — a button must not offer what the
  // screen it is on cannot do.
  const forTimeDone = isForTime && !!onLogSession && phase === 'work'
  const primaryLabel = phase === 'done'
    ? (onLogSession ? 'Log session' : 'Done')
    : forTimeDone ? 'Done' : timers.running ? 'Pause' : 'Resume'
  const logScored = () => {
    const s = timers.stopScoredRound()
    if (s && onLogSession) onLogSession(scoredLogSummary(config, s))
  }
  const onPrimary = () => {
    if (phase === 'done') {
      // IT NOW LOGS. Ashley, 12 Sep 2026: "I logged it but it doesn't show
      // anywhere on the app and the coach has no knowledge of it." It never
      // did — this called timers.reset() and changed the tab, writing nothing,
      // and the reset destroyed the round on the way out so nothing downstream
      // could have recovered what she did.
      //
      // The comment that used to sit here said "A REAL ACTION, not a
      // decoration ... a button that only dismissed itself would be lying
      // about what it does". Navigating away IS dismissing itself, so the
      // sentence was true and the code did not obey it. Kept in the record
      // because being convinced by your own comment is the failure here.
      //
      // NO RESET UNTIL THE LOG LANDS. The caller resets once the write is
      // saved; cancel and the finished round is still on screen to log again.
      // Without a handler this is a plain dismiss, and the label below says
      // "Done" to match. A button that neither logs nor clears would be the
      // same lie in a quieter voice.
      if (!onLogSession) { timers.reset(); return }
      onLogSession(finishedLogSummary(config, tally))
      return
    }
    if (forTimeDone) { logScored(); return }
    if (timers.running) timers.pauseRound()
    else timers.resumeRound()
  }

  // END AND LOG (his report 11 Dec 2026, a full-screen round paused after round 4 of 5): the card's rule, the card's road.
  const canEndEarly = !!onLogSession && (phase === 'work' || phase === 'rest')
    && (scored ? !isForTime : !!roundEndedEarlySummary(config, timers.roundElapsedMs))
  const onEndEarly = () => {
    if (scored) { logScored(); return }
    const summary = timers.endRoundEarly()
    if (summary && onLogSession) onLogSession(summary)
  }

  return (
    <div
      // TAPPING ANYWHERE STARTS ROUND 1 during the countdown — her choice when
      // asked how the countdown should behave. The buttons below stop their
      // own clicks propagating, so Pause and Reset still do their own jobs.
      // Outside the countdown this is not a control at all, so it carries the
      // status role instead and nothing about the running field changes.
      {...(phase === 'ready'
        ? {
            role: 'button' as const,
            tabIndex: 0,
            'aria-label': `Get ready. Round 1 starts in ${Math.max(0, Math.ceil(remainingMs / 1000))} seconds.${spokenMove} Activate to start now.`,
            onClick: timers.skipLeadIn,
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); timers.skipLeadIn() }
            },
          }
        : {
            // The colour IS the status here, so it has to reach a screen reader too.
            role: 'status' as const,
            'aria-live': 'polite' as const,
            'aria-label': `${roundLabel}.${phaseWord ? ` ${phaseWord}.` : ''}${spokenMove} ${formatRemaining(remainingMs)} remaining.`,
          })}
      // FIXED, NOT ABSOLUTE, and that is the whole difference between the
      // design and what shipped. An absolutely-positioned element sizes to its
      // nearest POSITIONED ancestor, and ToolsTab wrapped this in a
      // `relative` box of minHeight 60vh — so the field filled 60% of the
      // screen inside the page's own padding, as a card, instead of flooding
      // the screen. The colour IS the signal in this design; a colour you have
      // to be holding the phone to notice does not carry across a gym.
      //
      // ABOVE THE PAGE'S FLOATING GEAR (z-40), 1 Nov 2026, whole-app test #23: at z-30 the gear sat on top of this
      // field's own top-right "leave full screen", so tapping it opened Profile. Navigation is unaffected: the field
      // stops at TAB_BAR_HEIGHT_PX, so the tab bar is never under it, whatever the order.
      //
      // A PHONE ON ITS SIDE (23 Dec 2026) had no room under the clock, and Pause and Reset ran out of the bottom: there the
      // controls stand beside the clock. The big numbers follow the height and the width, so at large text they still fit.
      className="fixed left-0 right-0 top-0 z-[41] flex flex-col overflow-hidden short-side:flex-row short-side:items-stretch short-side:gap-6"
      data-round-field
      style={{ bottom: TAB_BAR_HEIGHT_PX, background: bg, padding: `min(${moves.length ? '1.75rem' : '3.5rem'}, 7.5vh) 1.5rem min(1.625rem, 4vh)` }}
    >
      {/* Purely graphic, and hidden from assistive tech for that reason. Cut by a box of its own: on a phone on its side
          it hung below the field, and the whole field could be pushed up by it. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute rounded-full" style={{ right: -118, top: 150, width: 420, height: 420, border: `26px solid ${line}` }} />
      </div>

      {/* THE ROUND, READABLE FROM THE FLOOR (his report 20 Nov 2026: "the rounds need to be more easily visible from a
          distance when the phone is down"). It was a 12px label; while a round runs the number is now as big as the
          clock, with the total beside it, so "8 / 10" reads from a mat's length away. The label stays for the end,
          which has no number to show. */}
      {/* AND THE MOVE, BIG (22 Dec 2026): a circuit names what to do now in work, and what is next in a rest and the
          get-ready count; an AMRAP and a For Time count his rounds and list their moves. */}
      <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-0 overflow-y-auto pb-2" style={{ color: ink }}>
        {now.count || phase === 'work' || phase === 'rest' || now.next ? (
          <div className="m-0" data-round-big>
            <p className="m-0 font-semibold uppercase" data-round-place style={{ fontSize: '0.875rem', letterSpacing: '.12em', paddingRight: 52 }}>
              {scored ? (phase === 'ready' ? 'Get ready' : roundHeadline(config, 1)) : phase === 'ready' ? 'Get ready' : now.place ?? intervalNoun(config)}
            </p>
            {now.count ? (
              <p className="m-0 mt-1.5 flex flex-wrap items-baseline gap-x-3" data-round-count>
                <span className="tabular-mono" data-round-now style={{ fontSize: 'min(5.5rem, 24vh)', fontWeight: 800, letterSpacing: '-.04em', lineHeight: .9 }}>{countBig}</span>
                <span style={{ fontSize: '2rem', fontWeight: 700, lineHeight: 1 }}>{countOf}</span>
              </p>
            ) : now.move ? (
              <p className="m-0 mt-2" data-round-move style={{ fontSize: '2.75rem', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.02 }}>
                {now.move.name}
                {now.move.target && <span className="tabular-mono block" style={{ fontSize: '1.75rem', fontWeight: 700, letterSpacing: 0, marginTop: 6 }}>{now.move.target}</span>}
              </p>
            ) : now.next ? (
              <p className="m-0 mt-2" data-round-next style={{ fontSize: '2.5rem', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.05 }}>
                <span className="block" style={{ fontSize: '1.25rem', fontWeight: 700, letterSpacing: 0 }}>Next:</span>
                {now.next.name}
                {now.next.target && <span className="tabular-mono block" style={{ fontSize: '1.5rem', fontWeight: 700, letterSpacing: 0, marginTop: 6 }}>{now.next.target}</span>}
              </p>
            ) : (
              <p className="m-0 flex items-baseline gap-3">
                <span className="tabular-mono" data-round-now style={{ fontSize: 'min(5.5rem, 24vh)', fontWeight: 800, letterSpacing: '-.04em', lineHeight: .9 }}>
                  {sessionRoundNumber(config, timers.currentRound)}
                </span>
                <span className="tabular-mono" style={{ fontSize: '2.25rem', fontWeight: 700, lineHeight: 1 }}>
                  of {sessionTotalRounds(config)}
                </span>
              </p>
            )}
            {now.move && now.next && <p className="m-0 mt-2.5" data-round-next style={{ fontSize: '1.0625rem', fontWeight: 600 }}>Next: {now.next.name}</p>}
            {moves.length > 0 && (
              <ol className="m-0 mt-3 list-none p-0" data-round-moves>
                {moves.map((m, k) => (
                  <li key={`${m.name}-${k}`} className="flex items-baseline justify-between gap-3 py-[3px]" style={{ fontSize: '1.125rem', fontWeight: 600, lineHeight: 1.25 }}>
                    <span className="min-w-0">{m.name}</span>
                    {m.target && <span className="tabular-mono shrink-0" style={{ fontWeight: 700 }}>{m.target}</span>}
                  </li>
                ))}
              </ol>
            )}
          </div>
        ) : (
          <p className="m-0 font-semibold uppercase" style={{ fontSize: '0.75rem', letterSpacing: '.2em' }}>
            {roundLabel}
          </p>
        )}
      </div>

      <div className="relative mt-auto flex shrink-0 flex-col gap-1.5 pt-3">
        {/* The word goes under the clock when large text leaves it no room beside: "Work" was cut to "W". */}
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1" data-round-clock>
          <span
            className="tabular-mono"
            // Smaller beside a list of moves, so six moves fit a short phone without scrolling.
            style={{ fontSize: moves.length ? 'min(4.75rem, 22vh, 27vw)' : 'min(6.5rem, 27vh, 27vw)', fontWeight: 700, letterSpacing: '-.05em', lineHeight: .86, color: ink }}
          >
            {clock}
          </span>
          <span
            className="font-semibold"
            style={{ fontSize: '0.9375rem', lineHeight: 1.2, color: ink, maxWidth: '6ch' }}
          >
            {phaseWord}
          </span>
        </div>
        <p style={{ margin: '0.375rem 0 0', fontSize: '1.0625rem', lineHeight: 1.35, color: ink, maxWidth: '26ch' }}>
          {subline(config, phase, timers.currentRound)}
        </p>
      </div>
      </div>

      <div className="shrink-0 short-side:flex short-side:w-[44%] short-side:flex-col short-side:justify-end short-side:overflow-y-auto">
      <div
        className="relative shrink-0 overflow-hidden rounded-full"
        style={{ marginTop: '1.625rem', height: 8, background: line }}
      >
        <div className="h-full rounded-full" style={{ width: `${progress * 100}%`, background: ink }} />
      </div>

      {/* THE WAY BACK. Full screen is opt-in now (design handoff 2a), and a
          view you can enter but not leave is a dead end — the round would
          hold the whole tab until it was reset, which is the behaviour the
          handoff is removing. Deliberate addition to an otherwise unchanged
          RoundField; noted in the commit. Top-right, out of the way of the
          controls, and it only ends the VIEW: the round keeps running and the
          card on the tab keeps showing it. */}
      <button
        onClick={e => { e.stopPropagation(); timers.setRoundFullScreen(false) }}
        aria-label="Leave full screen — the round keeps running"
        className="absolute right-4 top-4 flex items-center justify-center rounded-full"
        style={{ width: 44, height: 44, border: 0, background: line, color: ink }}
      >
        <ChevronDown className="size-5" aria-hidden />
      </button>

      {scored && now.count && (phase === 'work' || phase === 'done') && (
        <div className="relative flex gap-2.5" style={{ marginTop: '1.375rem' }}>
          <button
            data-round-tally
            disabled={isForTime && !!config.roundsTarget && tally >= config.roundsTarget}
            onClick={e => { e.stopPropagation(); timers.addRoundTally(1) }}
            className="flex-1 font-bold"
            style={{ height: 64, borderRadius: 16, border: `2px solid ${ink}`, background: 'transparent', color: ink, fontSize: '1.25rem' }}
          >
            +1 round
          </button>
          <button
            data-round-tally-undo
            aria-label="Take one round off"
            disabled={tally === 0}
            onClick={e => { e.stopPropagation(); timers.addRoundTally(-1) }}
            className="shrink-0 font-bold"
            style={{ height: 64, minWidth: 64, borderRadius: 16, border: `2px solid ${line}`, background: 'transparent', color: ink, fontSize: '1.25rem' }}
          >
            −1
          </button>
        </div>
      )}

      <div className="relative flex flex-wrap gap-2.5" style={{ marginTop: '1.375rem' }} data-round-controls>
        {timers.resumeRefused && phase !== 'done' ? <p role="status" className="flex-auto" style={{ color: ink, fontSize: '0.9375rem' }}>{timers.resumeRefused}</p> : <button
          onClick={e => { e.stopPropagation(); onPrimary() }}
          className="flex-auto whitespace-nowrap px-3 font-bold"
          style={{ height: 56, borderRadius: 14, border: 0, background: ink, color: bg, fontSize: '1.0625rem' }}
        >
          {primaryLabel}
        </button>}
        {canEndEarly && (
          <button
            data-round-end-early
            onClick={e => { e.stopPropagation(); onEndEarly() }}
            className="flex-auto whitespace-nowrap font-bold"
            style={{ height: 56, padding: '0 16px', borderRadius: 14, border: `2px solid ${ink}`, background: 'transparent', color: ink, fontSize: '1.0625rem' }}
          >
            End and log
          </button>
        )}
        <button
          data-round-field-reset
          onClick={e => { e.stopPropagation(); timers.reset() }}
          className="grow whitespace-nowrap font-bold"
          style={{ height: 56, padding: canEndEarly ? '0 16px' : '0 22px', borderRadius: 14, border: `2px solid ${ink}`, background: 'transparent', color: ink, fontSize: '1.0625rem' }}
        >
          Reset
        </button>
      </div>

      {/* A SCORED BLOCK IS ONE LONG INTERVAL: a single pip says nothing, so it draws none. */}
      {!scored && <div aria-hidden className="relative flex gap-[5px]" style={{ marginTop: '1.125rem' }}>
        {Array.from({ length: config.rounds }, (_, i) => (
          <span
            key={i}
            className="flex-1 rounded-[2px]"
            style={{ height: 4, background: phase !== 'ready' && (phase === 'done' || i < timers.currentRound) ? ink : pipDim }}
          />
        ))}
      </div>}
      </div>
    </div>
  )
}
