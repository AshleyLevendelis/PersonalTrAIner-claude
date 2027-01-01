// ---------------------------------------------------------------------------
// Persisted state for the standalone stopwatch/lap/round timers — mirrors
// active-session-store.ts's shape exactly (one record per profile, upsert on
// every change) since nothing here syncs to a server: timer state is
// device-local and ephemeral, so the heavier pending-queue/dead-letter
// machinery water-store.ts uses for server-synced writes doesn't apply.
// ---------------------------------------------------------------------------

import type { RoundConfig, RoundPhase } from './timer-engine'

const KEY_PREFIX = 'fitplan_timers_v1:'

export type TimerMode = 'stopwatch' | 'lap' | 'round' | 'countdown'

export interface LapEntry {
  lapNumber: number
  /** Total elapsed ms at the moment this lap was captured. */
  elapsedMs: number
}

export interface TimerRecord {
  mode: TimerMode
  accumulatedMs: number
  startedAtIso: string | null
  running: boolean
  laps: LapEntry[]
  roundConfig: RoundConfig | null
  /**
   * WHAT "START" WOULD RUN — design handoff 4a, 13 Sep 2026. The Tools card is
   * always on screen now, so there is an idle state to describe and something
   * has to remember which protocol it is describing. Separate from
   * `roundConfig`, which is the one actually RUNNING: conflating them would
   * make choosing a protocol indistinguishable from starting it.
   *
   * Persisted, so picking 40/20 and going to look at your plan does not lose
   * the choice on the way back.
   */
  selectedRoundConfig: RoundConfig | null
  /**
   * A PROTOCOL TAPPED WHILE A ROUND IS RUNNING. It applies at the next round
   * boundary, never mid-round — 4a: "a tap QUEUES, it never restarts
   * mid-round". Null the rest of the time, and cleared by Undo.
   */
  queuedRoundConfig: RoundConfig | null
  /**
   * HER OWN NUMBERS, kept. The Custom chip has to show what she saved last
   * time rather than a placeholder, and it has to keep showing them after she
   * taps Tabata — so it cannot just be "whatever is selected and is not a
   * preset". One field, written when the Custom panel changes anything.
   */
  customRoundConfig: RoundConfig | null
  phaseEndsAtIso: string | null
  currentRound: number
  currentPhase: RoundPhase
  /**
   * THE COUNTDOWN TIMER'S LENGTH (his request 20 Nov 2026: "a normal timer that you can set for a set amount of
   * time"). Optional: a record saved before it existed has none. Time left is this minus the elapsed time, read off
   * the same anchor the stopwatch uses, so a locked phone or a reload never loses a second.
   */
  countdownMs?: number
  /**
   * THE PLANNED SESSION THIS COUNTDOWN IS (24 Nov 2026, his "add a 30min jog to my plan ... a workout with timer built
   * in"): set only when Start on a timed session's card began it, so its end asks one effort question and logs it as
   * that session. Dropped by every reset, like the round's own tag.
   */
  countdownPlanned?: { activity: string; date: string }
  /**
   * AN AMRAP'S ROUNDS TALLY (circuit scoring, 19 Dec 2026): +1 each time he finishes a round, read into the score at the
   * end. Optional and read as `?? 0`; every new round and every reset starts it again.
   */
  roundTally?: number
  /** When the record last changed, and when a finished run really ended (its anchor plus its length, even when noticed
   *  late): the watch judges "today's" and "just finished" from these, never from when the note was sent (3 Dec 2026). */
  changedAtIso?: string | null
  endedAtIso?: string | null
  /** When a round or countdown last stopped (a pause, or its end), and its pauses so far: what its heart rate and calories
   *  are read for (timed-run.ts, 1 Jan 2027). Written by useTimers' persist for every road, never by a caller. */
  stoppedAtIso?: string | null
  pauses?: { start: number; end: number }[]
}

export function defaultTimerRecord(mode: TimerMode): TimerRecord {
  return {
    mode,
    accumulatedMs: 0,
    startedAtIso: null,
    running: false,
    laps: [],
    roundConfig: null,
    selectedRoundConfig: null,
    queuedRoundConfig: null,
    customRoundConfig: null,
    phaseEndsAtIso: null,
    currentRound: 1,
    currentPhase: 'work',
  }
}

function storageKey(profileId: string): string {
  return `${KEY_PREFIX}${profileId}`
}

export function getTimerRecord(profileId: string): TimerRecord | null {
  try {
    const raw = localStorage.getItem(storageKey(profileId))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

/**
 * Said on every write (1 Dec 2026, his report "you can't see that timer on the watch"): the phone app's watch bridge
 * listens and sends the watch the timer as it now stands (watch-timer.ts). Nothing else listens.
 */
export const TIMER_CHANGED = 'fitplan-timer'
/** A timer command from the watch (watch-timer-control.ts), for TimersProvider to run with its own functions. */
export const WATCH_TIMER_COMMAND = 'fitplan-watch-timer'
/**
 * LOG SESSION TAPPED ON THE WATCH (W-B): the finished round is logged by the phone's own Log session (Tools opens its
 * sheet), never a second log from the watch. Kept until Tools takes it, so it survives Tools mounting afterwards.
 */
export const WATCH_TIMER_LOG = 'fitplan-watch-timer-log'
let watchLogAsked = false
export function askWatchRoundLog(): void { watchLogAsked = true; try { globalThis.dispatchEvent?.(new Event(WATCH_TIMER_LOG)) } catch { /* nothing listening */ } }
export function takeWatchRoundLog(): boolean { const was = watchLogAsked; watchLogAsked = false; return was }
/** What the phone says back to the watch about a command (too late, a changed timer, already running). */
export const WATCH_TIMER_SAID = 'fitplan-watch-timer-said'
const changed = () => { try { globalThis.dispatchEvent?.(new Event(TIMER_CHANGED)) } catch { /* nothing listening */ } }

export function saveTimerRecord(profileId: string, record: TimerRecord): void {
  localStorage.setItem(storageKey(profileId), JSON.stringify(record))
  changed()
}

export function clearTimerRecord(profileId: string): void {
  localStorage.removeItem(storageKey(profileId))
  changed()
}

// ---------------------------------------------------------------------------
// HOW SHE LIKES HER ROUND TIMER — design handoff 4c, 10 Oct 2026: countdown
// length, beeps, buzz, and whether Start opens full screen.
//
// ITS OWN RECORD, not four more fields on TimerRecord. The timer record is
// rebuilt from defaultTimerRecord at four sites (mode change, reset, start,
// the queued switch) that copy forward only what they know about, so a
// setting stored there would quietly reset itself the first time she pressed
// Reset. Settings are not part of a run, so they do not live in one.
// ---------------------------------------------------------------------------
const PREFS_PREFIX = 'fitplan_timer_prefs_v1:'

export interface TimerPrefs {
  /** Get-ready seconds before round 1: 0 (off), 5, 10 or 15. */
  countdownSeconds: number
  beepsOn: boolean
  buzzOn: boolean
  openFullScreenOnStart: boolean
}

/** Ten seconds, sound and buzz on, full screen off — exactly what the timer did before 4c. */
export const DEFAULT_TIMER_PREFS: TimerPrefs = { countdownSeconds: 10, beepsOn: true, buzzOn: true, openFullScreenOnStart: false }

export function getTimerPrefs(profileId: string): TimerPrefs {
  try {
    const raw = localStorage.getItem(`${PREFS_PREFIX}${profileId}`)
    if (!raw) return DEFAULT_TIMER_PREFS
    const p = JSON.parse(raw)
    // Field by field, so a record from an older build (or a hand-edited one)
    // falls back per setting rather than all at once.
    return {
      countdownSeconds: [0, 5, 10, 15].includes(p?.countdownSeconds) ? p.countdownSeconds : DEFAULT_TIMER_PREFS.countdownSeconds,
      beepsOn: typeof p?.beepsOn === 'boolean' ? p.beepsOn : DEFAULT_TIMER_PREFS.beepsOn,
      buzzOn: typeof p?.buzzOn === 'boolean' ? p.buzzOn : DEFAULT_TIMER_PREFS.buzzOn,
      openFullScreenOnStart: typeof p?.openFullScreenOnStart === 'boolean' ? p.openFullScreenOnStart : DEFAULT_TIMER_PREFS.openFullScreenOnStart,
    }
  } catch {
    return DEFAULT_TIMER_PREFS
  }
}

export function saveTimerPrefs(profileId: string, prefs: TimerPrefs): void {
  try { localStorage.setItem(`${PREFS_PREFIX}${profileId}`, JSON.stringify(prefs)) } catch { /* a full or blocked store keeps the in-memory value */ }
  // The watch's round setup shows the countdown and the sound (4 Dec 2026): a change is sent to it at once.
  changed()
}
