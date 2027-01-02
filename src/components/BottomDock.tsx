// ---------------------------------------------------------------------------
// THE BAR ON THE TAB BAR, mounted once at the app root so it survives tab switches and reloads. In order: the rest, a
// running timer, a running session. One at a time.
//
// THE REST SITS ON THE TAB BAR, FULL WIDTH, 70 px, AND NEVER CHANGES PLACE OR SIZE (22 Dec 2026, his "the message sits
// awkwardly in the middle of the screen until I dismiss it"). It used to float 12 px up, with the page showing through
// the gap, and grew into a 118 px card with a Dismiss button when it ended, for five minutes, on every tab. Now it is one
// slim bar that counts, then says "Rest done · Set 3" in the same box, then goes by itself (useActiveSession's one expiry
// rule). A tap on it goes to that set. No pause: a rest is a stored end time, so there is nothing to pause.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Timer, X } from 'lucide-react'
import { isRestOverrunExpired, useActiveSession } from '@/hooks/useActiveSession'
import { useDeadlineTick } from '@/hooks/useDeadlineTick'
import { useTimers } from '@/hooks/useTimers'
import { useViewportInset } from '@/hooks/useViewportInset'
import { TAB_BAR_HEIGHT_PX } from '@/components/BottomTabBar'
import { RestBar, restDoneSpoken } from '@/components/RestBar'
import { FIELD, roundPhaseOf } from '@/components/timers/round-phase'
import { useBottomDockHeight } from '@/hooks/useBottomDockHeight'
import { tabHash, useAppRoute } from '@/lib/app-route'
import { getAppNow } from '@/lib/dev-clock'
import { playTimerCue } from '@/lib/timer-cues'
import { roundHeadline, roundStyleOf } from '@/lib/timer-engine'
import { inlineRestOnScreen, subscribeInlineRest } from '@/lib/inline-rest-presence'
import { restNextOf } from '@/lib/session-next'
import { requestOwnWorkoutOpen } from '@/lib/own-workout-open'

function formatDuration(ms: number): string {
  const totalSeconds = Math.round(Math.abs(ms) / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

/**
 * A FINISHED TIMER SAYS SO FOR HALF AN HOUR, THEN LEAVES (23 Dec 2026: "Round 8/8 · Work · 0:00" floated over every tab for
 * the rest of the day). Long enough to finish what he is doing and come back to log it; after that Tools still holds the
 * round, with Log session, until he logs or resets it.
 */
const DONE_CHIP_MS = 30 * 60_000
const DONE_HIDDEN_KEY = 'fitplan_timer_done_hidden'

/** A chip's gap above the tab bar, and above the keyboard. The rest bar has none: it is part of the bar. */
const CHIP_GAP_PX = 12
const CHIP_KEYBOARD_GAP_PX = 16

export function BottomDock() {
  return <><RestSpoken /><DockBar /></>
}

/**
 * THE END OF A REST, SAID ONCE AND POLITELY, whichever place it is drawn in. Always mounted: a screen reader only hears a
 * region it was already listening to.
 */
function RestSpoken() {
  const { restRemainingMs, restLabel, restTargetSetNumber, restNext } = useActiveSession()
  const over = restRemainingMs != null && restRemainingMs <= 0
  return <p role="status" aria-live="polite" className="sr-only" data-testid="rest-spoken">{over ? restDoneSpoken(restNextOf({ restNext, restLabel, restTargetSetNumber })) : ''}</p>
}

function DockBar() {
  const { restEndsAt, restLabel, restRemainingMs, restTargetSetNumber, restTotalMs, restNext, adjustRest, dismissRest, requestSetFocus, profileId, status: sessionStatus, startedAtIso } = useActiveSession()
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

  const hasRest = !!restEndsAt && restRemainingMs != null
  const next = restNextOf({ restNext, restLabel, restTargetSetNumber })

  // "REST DONE · SET 3" IS THE WAY BACK TO SET 3, from any tab: his own workout opens again, the plan's list opens the
  // lift and brings the set to the middle (ExerciseRow takes the request, from another subtree, once it has painted).
  const goToNextSet = () => {
    if (next?.kind === 'own') requestOwnWorkoutOpen()
    else if (next) requestSetFocus({ exerciseName: next.name, setNumber: next.set, warmup: next.kind === 'warmup' })
    dismissRest()
    if (!window.location.hash.startsWith('#/tab/exercise')) window.location.hash = tabHash('exercise')
  }

  useEffect(() => {
    if (!restEndsAt) {
      chimedForRef.current = null
      return
    }
    if (restRemainingMs != null && restRemainingMs <= 0 && chimedForRef.current !== restEndsAt) {
      chimedForRef.current = restEndsAt
      // Old news is not shown (the phone was away for the whole of it), so it does not chime either.
      if (!isRestOverrunExpired(restEndsAt, getAppNow(profileId).getTime())) playTimerCue('rest-complete')
    }
  }, [restEndsAt, restRemainingMs, profileId])

  // NOT WHILE THE ROUND FIELD IS ON SCREEN. The chip exists so a timer you
  // navigated away from is still findable; on the timer's own screen it
  // repeats, in 12px, what the screen is already shouting in colour across
  // the whole display — and it sat over the Pause button. `roundHoldsScreen`
  // in ToolsTab is the same condition; this is its one other reader.
  const roundFieldOnScreen =
    timers.mode === 'round' && !!timers.roundConfig
    && (timers.running || timers.isRoundComplete || timers.isActive)
    && route.kind === 'tab' && route.tab === 'tools'
  // ONE COUNTDOWN ON SCREEN (Exercise 2a, 31 Oct 2026): while the set grid's
  // rest row is in view it is this same deadline, so the bar stands aside, and what was here before the rest (a timer,
  // the running session) stays, so the Log set button above it does not drop and come back.
  const inlineRestShown = useSyncExternalStore(subscribeInlineRest, inlineRestOnScreen, () => false)
  const restShown = hasRest && !inlineRestShown
  const doneAt = (timers.isRoundComplete || timers.isCountdownDone) ? timers.endedAtMs ?? null : null
  const [doneHidden, setDoneHidden] = useState(() => { try { return Number(localStorage.getItem(DONE_HIDDEN_KEY)) || 0 } catch { return 0 } })
  const doneGone = doneAt != null && (doneHidden === doneAt || Date.now() - doneAt > DONE_CHIP_MS)
  const timerShows = timers.isActive && !doneGone
  useDeadlineTick(doneAt != null && !doneGone)
  const hasStandaloneTimer = !restShown && timerShows && !roundFieldOnScreen
  // NOT WHILE HE IS TYPING (22 Dec 2026): over the keyboard it sat on the set he was filling in, saying nothing he needs.
  const hasSessionIndicator = !restShown && !timerShows && sessionStatus === 'running' && !isKeyboardOpen
  // Deadline-anchored count-UP, same tick source as the rest facade.
  useDeadlineTick(hasSessionIndicator)
  const dockVisible = restShown || hasStandaloneTimer || hasSessionIndicator
  const gapPx = restShown ? 0 : isKeyboardOpen ? CHIP_KEYBOARD_GAP_PX : CHIP_GAP_PX

  // Measure and publish, so the chat composer can offset above us. Observed
  // rather than measured once: larger phone text makes it taller. The gap under
  // a chip is part of the height, so nobody who rides above adds one. Reports 0
  // whenever the dock isn't rendered so the composer drops straight back down.
  useEffect(() => {
    if (!dockVisible) {
      reportDockHeight(0)
      return
    }
    const el = dockRef.current
    if (!el) return
    const publish = () => reportDockHeight(el.getBoundingClientRect().height + gapPx)
    publish()
    const ro = new ResizeObserver(publish)
    ro.observe(el)
    return () => ro.disconnect()
  }, [dockVisible, restShown, gapPx, reportDockHeight])

  // Unmounting must not strand a stale offset — without this the composer
  // would stay pushed up after a session ends.
  useEffect(() => () => reportDockHeight(0), [reportDockHeight])

  if (!dockVisible) return null

  // Keyboard open: ride above it instead of sliding under it — iOS Safari
  // doesn't resize the layout viewport this `fixed` element is anchored to.
  // Keyboard closed: on the bottom tab bar (which hides
  // itself while the keyboard is open, so these two cases never overlap).
  // Gated on isKeyboardOpen, not a raw `insetPx > 0` check — a few stray
  // pixels of viewport delta (scroll-induced browser-chrome collapse, or
  // similar noise with nothing actually focused) must not float the dock
  // up off its tab-bar baseline; see useViewportInset's own doc comment.
  const bottomStyle = isKeyboardOpen
    ? { bottom: insetPx + gapPx }
    : { bottom: `calc(${TAB_BAR_HEIGHT_PX}px + env(safe-area-inset-bottom) + ${gapPx}px)` }

  // Standalone stopwatch/lap/round timer running with no rest active — a
  // compact chip, tap to reopen the Timers screen (wherever its Dialog is
  // mounted; requestScreenOpen is the cross-tree channel, same pattern as
  // useActiveSession's requestSetFocus). Rest always wins the dock (D2's
  // "one fixed element" rule) — this branch is unreachable while hasRest.
  if (hasStandaloneTimer && timers.mode === 'round' && timers.isRoundComplete) {
    const open = () => { window.location.hash = tabHash('tools'); timers.requestScreenOpen() }
    const hide = () => { if (doneAt == null) return; setDoneHidden(doneAt); try { localStorage.setItem(DONE_HIDDEN_KEY, String(doneAt)) } catch { /* it leaves by itself */ } }
    return (
      <div ref={dockRef} className="fixed left-4 right-4 z-50 md:left-auto md:right-4 md:w-96" style={bottomStyle}>
        <div className="flex w-full items-center gap-2 rounded-xl bg-card/95 py-0.5 pl-3 text-xs font-medium shadow-lg glow-mint-box backdrop-blur-sm" data-testid="timer-done-chip">
          <Timer className="h-3 w-3 text-primary-text shrink-0" />
          <span className="min-w-0 flex-1">Round timer finished, not logged</span>
          <button type="button" onClick={open} className="min-h-11 shrink-0 px-2 font-semibold text-primary-text" data-testid="timer-done-log">Log it</button>
          <button type="button" onClick={hide} aria-label="Hide this. The round stays on Tools." className="flex size-11 shrink-0 items-center justify-center text-muted-foreground" data-testid="timer-done-hide"><X className="size-4" aria-hidden /></button>
        </div>
      </div>
    )
  }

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
    // THE ROUND'S OWN COLOUR (1 Jan 2027, his "the round timer at the bottom of the screen should reflect the colour of the
    // round"): filled as the full-screen round is, from its map, so a glance says work, rest or get ready on any tab.
    const field = timers.mode === 'round' && timers.roundConfig ? FIELD[roundPhaseOf(timers)] : null
    return (
      <div ref={dockRef} className="fixed left-4 right-4 z-50 md:left-auto md:right-4 md:w-96" style={bottomStyle}>
        <button
          type="button"
          data-testid="timer-chip"
          style={field ? { background: field.bg, color: field.ink, boxShadow: `0 0 calc(14px * var(--glow-strength, 1)) color-mix(in srgb, ${field.bg} 60%, transparent)` } : undefined}
          // THE CHIP GOES WHERE THE TIMERS ARE, from any tab (1 Nov 2026, whole-app test): it asked the Exercise screen
          // to open them, so off Exercise the tap did nothing, and on Tools the chip was the only sign one was running.
          // Tools takes the request and opens the timer that is running.
          onClick={() => { window.location.hash = tabHash('tools'); timers.requestScreenOpen() }}
          className={`w-full rounded-xl ${field ? '' : 'bg-card/95 glow-mint-box'} backdrop-blur-sm shadow-lg px-3 py-1.5 flex items-center gap-1.5 text-xs font-medium tabular-nums text-left`}
        >
          <Timer className={`h-3 w-3 shrink-0 ${field ? '' : 'text-primary-text'}`} />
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

  // THE REST. Under the tab bar's own layer (z-39 to its z-40), so the chat disc that stands 8 px proud of the tab bar
  // sits over the bar's bottom edge instead of being cut by it. With the keyboard up it is one thin line on the keys.
  return (
    <div ref={dockRef} className="fixed inset-x-0 z-[39] border-t border-[color:var(--hairline)] bg-[color:var(--surface-deep)] shadow-[0_-6px_16px_rgba(0,0,0,.18)]" style={bottomStyle}>
      {/* THE TAB BAR FLOATS (the body look, 1 Jan 2027), so the box's ground carries on behind it to the foot of the screen:
          nothing of the page shows in the gap between the two. */}
      {!isKeyboardOpen && <div aria-hidden data-rest-ground className="absolute inset-x-0 top-full bg-[color:var(--surface-deep)]" style={{ height: `calc(${TAB_BAR_HEIGHT_PX}px + env(safe-area-inset-bottom))` }} />}
      <RestBar shape={isKeyboardOpen ? 'thin' : 'dock'} testId="rest-bar" leftMs={restRemainingMs ?? 0} totalMs={restTotalMs} next={next}
        onAdjust={adjustRest} onEnd={dismissRest} onGo={goToNextSet} />
    </div>
  )
}
