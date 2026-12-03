// ---------------------------------------------------------------------------
// Row A of the bottom region (LAYOUT-DESIGN.md §3.6/§3.8, D2). P1 ships row A
// only — the rest timer — mounted once at app root so it survives tab
// switches and reloads (the old RestTimer lived inside ExercisePlan and was
// destroyed by both). Row B (the primary action) has no home until P2's
// TodayPanel exists.
//
// Controls are `-30s / +30s / Skip`, no pause — a persisted deadline makes
// pause incoherent (RestTimer's tick-counting model, which pause required,
// is exactly what made backgrounding/reload/re-render corrupt the
// countdown). Overrun renders "Rest finished Ns ago", never a frozen 0:00.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Timer } from 'lucide-react'
import { useActiveSession } from '@/hooks/useActiveSession'
import { useDeadlineTick } from '@/hooks/useDeadlineTick'
import { useTimers } from '@/hooks/useTimers'
import { isWarmupRestLabel } from '@/lib/warmup-rest'
import { useViewportInset } from '@/hooks/useViewportInset'
import { TAB_BAR_HEIGHT_PX } from '@/components/BottomTabBar'
import { useBottomDockHeight } from '@/hooks/useBottomDockHeight'
import { tabHash, useAppRoute } from '@/lib/app-route'
import { getAppNow } from '@/lib/dev-clock'
import { playTimerCue } from '@/lib/timer-cues'
import { roundHeadline, roundStyleOf } from '@/lib/timer-engine'
import { inlineRestOnScreen, subscribeInlineRest } from '@/lib/inline-rest-presence'

function formatDuration(ms: number): string {
  const totalSeconds = Math.round(Math.abs(ms) / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}


export function BottomDock() {
  const { restEndsAt, restLabel, restRemainingMs, restTargetSetNumber, restTotalMs, adjustRest, dismissRest, requestSetFocus, profileId, status: sessionStatus, startedAtIso } = useActiveSession()
  const timers = useTimers()
  const { insetPx, isKeyboardOpen } = useViewportInset()
  const chimedForRef = useRef<string | null>(null)
  // Publish our real height so the chat composer can ride above us instead of
  // underneath — see useBottomDockHeight for why this is measured, not a
  // constant. Attached to whichever branch renders; only one ever does.
  const { reportDockHeight } = useBottomDockHeight()
  // Which tab is showing — the round field only holds the screen on Tools.
  const { route } = useAppRoute()
  const dockRef = useRef<HTMLDivElement | null>(null)

  const hasRestForTick = !!restEndsAt && restRemainingMs != null
  const hasSessionIndicator = !hasRestForTick && !timers.isActive && sessionStatus === 'running'
  // Deadline-anchored count-UP, same tick source as the rest facade — must
  // be called unconditionally (Rules of Hooks), gated by the flag rather
  // than skipped when the session branch isn't reached.
  useDeadlineTick(hasSessionIndicator)

  // "Start next set" — the dock is mounted outside the exercise list's
  // subtree, so this routes the request through the shared session context
  // rather than a prop; ExerciseRow picks it up, force-expands, and focuses
  // the target set's input once it has painted. Navigates to the Exercise
  // tab first if the user is elsewhere.
  const nextWord = isWarmupRestLabel(restLabel) ? 'warm-up' : 'set'
  const handleStartNextSet = () => {
    // A rest between warm-ups leads into the next warm-up, which is not a working set to focus (warmup-rest.ts).
    if (restTargetSetNumber != null && restLabel && !isWarmupRestLabel(restLabel)) {
      requestSetFocus({ exerciseName: restLabel, setNumber: restTargetSetNumber })
    }
    dismissRest()
    if (!window.location.hash.startsWith('#/tab/exercise')) {
      window.location.hash = tabHash('exercise')
    }
  }

  useEffect(() => {
    if (!restEndsAt) {
      chimedForRef.current = null
      return
    }
    if (restRemainingMs != null && restRemainingMs <= 0 && chimedForRef.current !== restEndsAt) {
      chimedForRef.current = restEndsAt
      playTimerCue('rest-complete')
    }
  }, [restEndsAt, restRemainingMs])

  const hasRest = hasRestForTick
  // NOT WHILE THE ROUND FIELD IS ON SCREEN. The chip exists so a timer you
  // navigated away from is still findable; on the timer's own screen it
  // repeats, in 12px, what the screen is already shouting in colour across
  // the whole display — and it sat over the Pause button. `roundHoldsScreen`
  // in ToolsTab is the same condition; this is its one other reader.
  const roundFieldOnScreen =
    timers.mode === 'round' && !!timers.roundConfig
    && (timers.running || timers.isRoundComplete || timers.isActive)
    && route.kind === 'tab' && route.tab === 'tools'
  const hasStandaloneTimer = !hasRest && timers.isActive && !roundFieldOnScreen
  // ONE COUNTDOWN ON SCREEN (Exercise 2a, 31 Oct 2026): while the set grid's
  // rest row is in view it is this same deadline, so the dock stands aside.
  const inlineRestShown = useSyncExternalStore(subscribeInlineRest, inlineRestOnScreen, () => false)
  const dockVisible = (hasRest && !inlineRestShown) || hasStandaloneTimer || hasSessionIndicator

  // Measure and publish, so the chat composer can offset above us. Observed
  // rather than measured once: the rest card grows a line when the exercise
  // name wraps, and the label changes mid-countdown. Reports 0 whenever the
  // dock isn't rendered so the composer drops straight back down.
  useEffect(() => {
    if (!dockVisible) {
      reportDockHeight(0)
      return
    }
    const el = dockRef.current
    if (!el) return
    const publish = () => reportDockHeight(el.getBoundingClientRect().height)
    publish()
    const ro = new ResizeObserver(publish)
    ro.observe(el)
    return () => ro.disconnect()
  }, [dockVisible, reportDockHeight])

  // Unmounting must not strand a stale offset — without this the composer
  // would stay pushed up after a session ends.
  useEffect(() => () => reportDockHeight(0), [reportDockHeight])

  if (!dockVisible) return null

  const restMs = restRemainingMs ?? 0
  const isOverrun = hasRest && restMs <= 0
  // Keyboard open: ride above it instead of sliding under it — iOS Safari
  // doesn't resize the layout viewport this `fixed` element is anchored to.
  // Keyboard closed: sit directly above the bottom tab bar (which hides
  // itself while the keyboard is open, so these two cases never overlap).
  // Gated on isKeyboardOpen, not a raw `insetPx > 0` check — a few stray
  // pixels of viewport delta (scroll-induced browser-chrome collapse, or
  // similar noise with nothing actually focused) must not float the dock
  // up off its tab-bar baseline; see useViewportInset's own doc comment.
  const bottomStyle = isKeyboardOpen
    ? { bottom: insetPx + 16 }
    : { bottom: `calc(${TAB_BAR_HEIGHT_PX}px + env(safe-area-inset-bottom) + 12px)` }

  // Standalone stopwatch/lap/round timer running with no rest active — a
  // compact chip, tap to reopen the Timers screen (wherever its Dialog is
  // mounted; requestScreenOpen is the cross-tree channel, same pattern as
  // useActiveSession's requestSetFocus). Rest always wins the dock (D2's
  // "one fixed element" rule) — this branch is unreachable while hasRest.
  if (hasStandaloneTimer) {
    const chipLabel = timers.mode === 'round'
      ? (timers.roundConfig
        // THE SAME NOUN THE FULL-SCREEN FIELD USES, from the same helper. An
        // EMOM has no rest phase, so the "Work / Rest" half is dropped for one
        // — a chip reading "Minute 3/10 · Work" would name a phase that has
        // no opposite.
        // THE COUNTDOWN BEFORE ROUND 1 IS NOT REST, AND A PAUSE SAYS SO (QA round 2, 8 Nov 2026): the chip read
        // "Round 1/8 · Rest · 0:08" while getting ready, and froze on "Rest · 0:06" when paused with nothing saying why.
        ? `${roundHeadline(timers.roundConfig, timers.currentRound).replace(' of ', '/')}${
            timers.currentPhase === 'lead_in' ? ' · Get ready'
              : roundStyleOf(timers.roundConfig) === 'emom' ? '' : ` · ${timers.currentPhase === 'work' ? 'Work' : 'Rest'}`
          } · ${formatDuration(timers.phaseRemainingMs ?? 0)}${!timers.running && !timers.isRoundComplete ? ' · Paused' : ''}`
        : 'Round timer')
      : timers.mode === 'countdown'
        // THE COUNTDOWN (20 Nov 2026): time left, and what state it is in.
        ? (timers.isCountdownDone ? "Timer · Time's up"
          : `Timer · ${formatDuration(timers.countdownRemainingMs ?? 0)}${timers.running ? '' : ' · Paused'}`)
      : `${timers.mode === 'lap' ? 'Lap' : 'Stopwatch'} · ${formatDuration(timers.elapsedMs)}`
    return (
      <div ref={dockRef} className="fixed left-4 right-4 z-50 md:left-auto md:right-4 md:w-96" style={bottomStyle}>
        <button
          type="button"
          // THE CHIP GOES WHERE THE TIMERS ARE, from any tab (1 Nov 2026, whole-app test): it asked the Exercise screen
          // to open them, so off Exercise the tap did nothing, and on Tools the chip was the only sign one was running.
          // Tools takes the request and opens the timer that is running.
          onClick={() => { window.location.hash = tabHash('tools'); timers.requestScreenOpen() }}
          className="w-full rounded-xl bg-card/95 glow-mint-box backdrop-blur-sm shadow-lg px-3 py-1.5 flex items-center gap-1.5 text-xs font-medium tabular-nums text-left"
        >
          <Timer className="h-3 w-3 text-primary-text shrink-0" />
          {chipLabel}
        </button>
      </div>
    )
  }

  // Row B, at last — a running session with neither rest nor a standalone
  // timer active. Lowest priority of the three (rest > standalone timer >
  // this), so it never disrupts either of the dock's proven states; it's
  // what's left showing once both fall away while a session is still open.
  // Tap navigates only (mirrors the standalone-timer chip) — Finish stays
  // singly-owned in TodayPanel's hero, no second entry point for it here.
  if (hasSessionIndicator) {
    const elapsedMs = startedAtIso ? getAppNow(profileId).getTime() - new Date(startedAtIso).getTime() : 0
    return (
      <div ref={dockRef} className="fixed left-4 right-4 z-50 md:left-auto md:right-4 md:w-96" style={bottomStyle}>
        <button
          type="button"
          onClick={() => { if (!window.location.hash.startsWith('#/tab/exercise')) window.location.hash = tabHash('exercise') }}
          className="w-full rounded-xl bg-card/95 glow-mint-box backdrop-blur-sm shadow-lg px-3 py-1.5 flex items-center gap-1.5 text-xs font-medium tabular-nums text-left"
          data-testid="session-running"
          data-started-at={startedAtIso ?? ''}
        >
          <Timer className="h-3 w-3 text-primary-text shrink-0" />
          Session running · {formatDuration(elapsedMs)}
        </button>
      </div>
    )
  }

  // Keyboard up (a set input is focused): collapse to one thin line — the
  // full two-row card would occlude the very row the user is editing (§3.6).
  if (isKeyboardOpen) {
    return (
      <div ref={dockRef} className="fixed left-4 right-4 z-50 md:left-auto md:right-4 md:w-96" style={bottomStyle}>
        <div className="rounded-xl bg-card/95 glow-mint-box backdrop-blur-sm shadow-lg px-3.5 py-2 inline-flex items-center gap-2 text-lg font-bold tabular-nums text-primary-text">
          <Timer className="size-5 text-primary-text shrink-0" />
          {isOverrun
            ? (restTargetSetNumber != null ? `Rest complete — ${nextWord} ${restTargetSetNumber}` : 'Rest complete')
            : formatDuration(restMs)}
        </div>
      </div>
    )
  }

  if (isOverrun) {
    return (
      <div ref={dockRef} className="fixed left-4 right-4 z-50 md:left-auto md:right-4 md:w-96" style={bottomStyle}>
        <Card className="bg-card/95 backdrop-blur-sm shadow-lg">
          {/* Readable from a distance (19 Nov 2026, his "make the Rest complete bar
              bigger too"): the words are large and sit on their own row, the buttons
              get a row of their own below at a full 48px so nothing is squeezed or
              cut ("Rest complete — re…", L16). */}
          <div className="flex flex-col gap-3 p-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Timer className="size-6 text-primary-text shrink-0" />
              <div className="min-w-0" data-testid="rest-complete">
                <p className="text-[1.5rem] font-bold leading-tight text-primary-text">Rest complete</p>
                {restTargetSetNumber != null && (
                  <p className="mt-0.5 text-base leading-tight text-foreground">Ready for {nextWord} {restTargetSetNumber}?</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {restTargetSetNumber != null ? (
                <>
                  <Button size="sm" className="h-12 flex-1 px-3 text-base font-semibold" onClick={handleStartNextSet}>
                    Start next set ▸
                  </Button>
                  <Button variant="ghost" size="sm" className="h-12 px-3 text-base" onClick={dismissRest}>
                    Dismiss
                  </Button>
                </>
              ) : (
                <Button variant="outline" size="sm" className="h-12 flex-1 px-3 text-base" onClick={dismissRest}>
                  Dismiss
                </Button>
              )}
            </div>
          </div>
        </Card>
      </div>
    )
  }

  // Turn 5: the rest timer takes over the dock while it runs — an inline
  // mint-gradient fill-bar (width = elapsed fraction) replaces the plain
  // text+button row, its own fill supplying the visual weight the
  // `border-primary/30` override used to (now redundant with the app-wide
  // borderless base).
  const fillFraction = restTotalMs ? Math.min(1, Math.max(0, 1 - restMs / restTotalMs)) : 0

  return (
    <div ref={dockRef} className="fixed left-4 right-4 z-50 md:left-auto md:right-4 md:w-96" style={bottomStyle}>
      {/* Row A, to design_handoff_app_polish's active-session spec: a 44px
          --surface-raised row rather than a card, the countdown as the one
          big mono number, and the lift it belongs to on its own muted line
          instead of trailing the clock. The elapsed fill stays — it is the
          only thing on this dock that shows how far through the rest is at a
          glance, and the spec replaces the card, not the mechanism. */}
      <div
        className="relative flex items-center gap-3 overflow-hidden rounded-xl px-3 shadow-lg"
        style={{
          minHeight: 64,
          // --surface-raised is a 28%-alpha tint, so on its own the exercise
          // row underneath reads straight through the dock. Composited over
          // the opaque --surface-deep the design names for this dock, which
          // is what makes it a surface rather than a filter.
          background: 'linear-gradient(var(--surface-raised), var(--surface-raised)), var(--surface-deep)',
        }}
      >
        <div
          aria-hidden
          className="absolute inset-y-0 left-0 transition-[width] duration-1000 ease-linear"
          style={{ width: `${fillFraction * 100}%`, background: 'linear-gradient(90deg, rgba(var(--glow-rgb),.22), rgba(var(--glow-rgb),.32))' }}
        />
        <Timer className="relative size-4 shrink-0 text-primary-text" />
        <div className="relative min-w-0 flex-1 py-1.5">
          <p className="tabular-mono text-[2.25rem] font-bold leading-none text-primary-text">{formatDuration(restMs)}</p>
          {restLabel && (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">Rest · {restLabel}</p>
          )}
        </div>
        <div className="relative flex shrink-0 items-center gap-0.5">
          {/* -30s was never on this dock even though adjustRest has always
              taken a negative delta — so "I'm ready sooner" meant Skip, which
              throws away the "ready for set N" prompt too. Disabled under 30s
              left: there is nothing to take off, and taking the clock past
              zero would flip the dock to its overrun state on a tap that
              reads as "a bit less", not "done". */}
          <Button
            variant="ghost" size="sm"
            className="h-11 min-w-11 px-1.5 text-[0.6875rem] text-text-tertiary disabled:opacity-40"
            disabled={restMs <= 30_000}
            onClick={() => adjustRest(-30)}
          >
            −30s
          </Button>
          <Button variant="ghost" size="sm" className="h-11 min-w-11 px-1.5 text-[0.6875rem] text-text-tertiary" onClick={() => adjustRest(30)}>
            +30s
          </Button>
          <Button variant="ghost" size="sm" className="h-11 min-w-11 px-1.5 text-[0.6875rem] text-primary-text" onClick={dismissRest}>
            Skip ▸
          </Button>
        </div>
      </div>
    </div>
  )
}
