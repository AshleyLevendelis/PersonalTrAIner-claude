// ---------------------------------------------------------------------------
// App-wide provider for the standalone stopwatch/lap/round timers, mounted
// alongside ActiveSessionProvider so both the Timers screen and BottomDock
// read the same running timer regardless of which tab is active — exactly
// like the rest timer. Deadline-anchored throughout (timer-engine.ts),
// ticked by the same useDeadlineTick hook the rest facade uses, persisted via
// timer-store.ts so a reload resumes correctly.
// ---------------------------------------------------------------------------

import { gpHoldSayById, prescribedStop } from '@/lib/gp-hold-now'
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useDeadlineTick } from './useDeadlineTick'
import { useWakeLock } from './useWakeLock'
// ---------------------------------------------------------------------------
// A TIMER MEASURES ELAPSED TIME, SO IT READS THE WALL CLOCK — NOT getAppNow.
//
// Every reading in this file used `getAppNow(profileId)`, the app's answer to
// "what day is it". That is a CALENDAR clock: it honours the dev-clock
// override, which returns a FIXED instant. So with an override set, every
// timer in the app froze — the round timer's countdown sat on its starting
// number and never moved.
//
// FOUND 14 Sep 2026 by three browser drivers going red at once
// (verify:tools-timer, verify:round-presets, verify:round-lead-in), after the
// harness started pinning the app clock. Before that the harness set no
// override, getAppNow returned real time, and the fault was invisible.
//
// INERT FOR A LIVE USER, and said plainly: with no override getAppNow IS
// new Date(), so a real trainee's timer has always counted correctly. It is
// fixed because the distinction is real — what day it is and how long you have
// been resting are different questions, and only one of them is allowed to be
// pinned. It is the same rule .tour-harness/anchor.mjs applies to the checks,
// pointing the other way.
//
// SELF-CONSISTENT EITHER WAY: startedAtIso is written and read with the same
// clock, so the only thing that changes is which clock both ends use.
//
// A WATCH COMMAND RUNS AS OF ITS TAP (10 Dec 2026, his sync report): while one is applied, "now" is the moment it was
// tapped on the watch, read onto this phone's clock (watch-sync.ts watchCommandAnchor), so a start that waited here
// with the app asleep is anchored where the watch put it, and both read the same time.
let commandAnchor: number | null = null
const nowMs = () => commandAnchor ?? Date.now()

/** Who set a round up: him, on a tool of his own, or the app and the coach for him. */
export type RoundFrom = 'his' | 'plan'
import { playTimerCue } from '@/lib/timer-cues'
import { timedRunOf, withStops, type TimedRun } from '@/lib/timed-run'
import {
  computeStopwatchElapsedMs,
  computeRoundState,
  roundPhaseIndex,
  leadInMsOf,
  type RoundConfig,
  type RoundPhase,
  totalRoundSeconds,
  sessionTotalRounds,
  roundEndedEarlySummary,
  type RoundLogSummary,
} from '@/lib/timer-engine'
import { requestOpen } from '@/lib/open-request'
import {
  getTimerRecord,
  saveTimerRecord,
  WATCH_TIMER_COMMAND,
  WATCH_TIMER_SAID,
  askWatchRoundLog,
  clearTimerRecord,
  defaultTimerRecord,
  getTimerPrefs,
  saveTimerPrefs,
  DEFAULT_TIMER_PREFS,
  type TimerPrefs,
  type TimerRecord,
  type TimerMode,
  type LapEntry,
} from '@/lib/timer-store'

/** computeRoundState only ever uses (now - start), so a zero anchor plus an elapsed figure is exactly equivalent to a real one — and works identically whether the clock is running, paused or finished. */
const EPOCH_ISO = new Date(0).toISOString()

/**
 * The get-ready countdown every NEW round run gets — Ashley, 11 Sep 2026:
 * "Add a 10 second countdown to the beginning of the round timer."
 *
 * Written into the stored config at startRound rather than defaulted inside
 * the engine, so a round already in flight from a persisted record keeps the
 * behaviour it started with instead of jumping backwards ten seconds.
 */
export const ROUND_LEAD_IN_SECONDS = 10

export interface TimersValue {
  mode: TimerMode
  running: boolean
  elapsedMs: number
  laps: LapEntry[]
  roundConfig: RoundConfig | null
  /**
   * The protocol the idle card is describing and Start would run — design
   * handoff 4a. Provider state for the same reason `roundFullScreen` is: the
   * Tools tab unmounts on a tab switch and the choice must not go with it.
   */
  selectedRoundConfig: RoundConfig | null
  selectRoundConfig: (config: RoundConfig) => void
  /** A protocol tapped mid-round, waiting for the next round boundary. */
  queuedRoundConfig: RoundConfig | null
  /** Queue a switch (running) — the caller decides; this never applies it now. */
  queueRoundConfig: (config: RoundConfig) => void
  /** Undo, before the boundary arrives. */
  clearQueuedRound: () => void
  /** Her saved Custom numbers — what the Custom chip shows, and selects. */
  customRoundConfig: RoundConfig | null
  setCustomRoundConfig: (config: RoundConfig) => void
  currentRound: number
  currentPhase: RoundPhase
  phaseRemainingMs: number | null
  isRoundComplete: boolean
  /** When the round or the countdown now finished reached its end (ms); null while one runs, or with none. */
  endedAtMs?: number | null
  /** Ms of the round run so far on its own anchor (countdown included, pauses not): what roundsDoneAt reads. 0 with no round. */
  roundElapsedMs: number
  /**
   * END AND LOG (his report 11 Dec 2026): pauses a round that is running and hands back what was done, the same summary
   * Log session hands over, or null when no round counts yet. Nothing is reset here: the round is released only after
   * the log lands, as Log session's is.
   */
  endRoundEarly: () => RoundLogSummary | null
  /** An AMRAP's rounds tally so far (0 with none). */
  roundTally: number
  /** +1 (or -1 to undo a mis-tap) on the AMRAP tally; never below 0. */
  addRoundTally: (delta: 1 | -1) => void
  /**
   * DONE ON A FOR TIME, OR AN AMRAP ENDED (circuit scoring, 19 Dec 2026): pauses the round and hands back the seconds
   * run since round 1 began (the countdown and pauses left out) and the tally, for the score. Nothing is reset: the
   * round is released only after the score lands, as Log session's is.
   */
  stopScoredRound: () => { elapsedSeconds: number; tally: number } | null
  /** When the stopped round or countdown ran, its pauses with it: what its heart rate and calories are read for. */
  timedRun?: TimedRun | null
  /** True once any timer (any mode) has running/accumulated state worth showing in the dock. */
  isActive: boolean
  /** Set by BottomDock's timer chip (a different subtree from wherever the Timers screen's Dialog lives) to ask it to open — mirrors useActiveSession's requestedSetFocus channel. */
  screenOpenRequested: boolean
  requestScreenOpen: () => void
  clearScreenOpenRequest: () => void
  setMode: (mode: TimerMode) => void
  start: () => void
  stop: () => void
  reset: () => void
  lap: () => void
  /**
   * `from`: 'his' for a round he set up himself (Tools, the watch's own list, his own words); 'plan' for a session, circuit or
   * intervals the app or the coach gave him, which never starts while he waits for a GP (gp-hold.ts). Said by every caller.
   */
  startRound: (config: RoundConfig, from: RoundFrom) => void
  /**
   * Stopwatch or lap timer, STARTED in one step (the coach's timer button, 16 Nov 2026). Already that mode and running:
   * nothing changes. Otherwise the timer starts from zero, keeping the round choice the record carries. Never call it
   * over a live round: the caller checks, because a mode switch wipes the round.
   */
  startClock: (mode: 'stopwatch' | 'lap') => void
  /** Round mode only — banks elapsed time and drops the anchor. `stop()` would erase the round, not pause it. */
  pauseRound: () => void
  /** Round mode only — re-anchors to `now - banked` so the schedule continues where it stopped. */
  resumeRound: () => void
  /** Why a stopped round may not go on (a round given to him, while he waits for a GP), else null. */
  resumeRefused: string | null
  /** Round mode only — ends the get-ready countdown early and starts round 1 now. No-op once work has begun. */
  skipLeadIn: () => void
  /**
   * TRUE ONLY WHEN SHE ASKED FOR IT — design handoff 2a, "full screen is now
   * opt-in". A running round used to seize the whole Tools tab; now the card
   * is the default and the flooded field renders after "Full screen".
   *
   * Provider state rather than the screen's own, so switching tabs and coming
   * back does not silently drop her out of the view she chose. Cleared
   * whenever a round starts or is reset, because a NEW round has not been
   * asked to flood anything.
   */
  roundFullScreen: boolean
  setRoundFullScreen: (on: boolean) => void
  /**
   * THE COUNTDOWN TIMER (his request 20 Nov 2026). Its length, the time left, and whether it has reached zero. The
   * time left is the length minus the stopwatch's own elapsed reading, so pause, resume and a reload all work the
   * way the stopwatch's do.
   */
  countdownMs: number | null
  countdownRemainingMs: number | null
  isCountdownDone: boolean
  /** Starts a countdown of this many milliseconds from now, replacing whatever stopwatch or lap timer was there. */
  startCountdown: (ms: number, planned?: { activity: string; date: string }) => void
  /** The planned session the countdown was started for, else null (see TimerRecord.countdownPlanned). */
  countdownPlanned: { activity: string; date: string } | null
  /** Countdown, beeps, buzz, full screen on Start — her settings, kept apart from any one run (4c). */
  timerPrefs: TimerPrefs
  setTimerPrefs: (patch: Partial<TimerPrefs>) => void
}

const TimersContext = createContext<TimersValue | null>(null)

/** Her Beeps and Buzz switches, as the cue module's options. Round timer only. */
function roundCueOpts(p: TimerPrefs): { sound: boolean; vibrate: boolean } {
  return { sound: p.beepsOn, vibrate: p.buzzOn }
}

/** Render seam — lets the screenshot harness mount timer views in a chosen state without a provider or a clock. Not used by the app. */
export const TimersContextForTests = TimersContext

export function useTimers(): TimersValue {
  const ctx = useContext(TimersContext)
  if (!ctx) throw new Error('useTimers must be used within a TimersProvider')
  return ctx
}

export function TimersProvider({ profileId, gpHeld = false, children }: {
  profileId: string | undefined
  /** He is waiting for a GP: a running session of the plan's stops (starting one asks gp-hold-now.ts itself). */
  gpHeld?: boolean
  children: React.ReactNode
}) {
  const [record, setRecord] = useState<TimerRecord>(() => defaultTimerRecord('stopwatch'))
  // THE RECORD AS LAST WRITTEN, not as last drawn (the lead's review W3): two watch commands in one batch run before
  // a render, so the second must see what the first wrote. Every action below reads it.
  const recordRef = useRef<TimerRecord>(record)
  const [timerPrefs, setPrefsState] = useState<TimerPrefs>(DEFAULT_TIMER_PREFS)
  // The cue effect below closes over one render; a ref lets it read the
  // switches as they are now, so turning beeps off mid-round silences the
  // very next transition.
  const prefsRef = useRef<TimerPrefs>(DEFAULT_TIMER_PREFS)
  prefsRef.current = timerPrefs
  useEffect(() => {
    if (profileId) setPrefsState(getTimerPrefs(profileId))
  }, [profileId])
  const setTimerPrefs = useCallback((patch: Partial<TimerPrefs>) => {
    setPrefsState(prev => {
      const next = { ...prev, ...patch }
      if (profileId) saveTimerPrefs(profileId, next)
      return next
    })
  }, [profileId])

  // Hydrate from the persisted record when identity resolves — mirrors the
  // rest facade's own hydration effect. A round-mode record persisted by the
  // pre-fix version has no startedAtIso anchor (it stored a per-phase
  // deadline the old stepping logic corrupted) — there is nothing honest to
  // resume it from, so it hydrates stopped rather than guessing a position.
  useEffect(() => {
    if (!profileId) return
    const existing = getTimerRecord(profileId)
    if (!existing) return
    if (existing.mode === 'round' && existing.running && !existing.startedAtIso) {
      recordRef.current = { ...existing, running: false }
      setRecord(recordRef.current)
      return
    }
    recordRef.current = existing
    setRecord(existing)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId])

  const persist = useCallback((stamped: TimerRecord) => {
    const next = { ...withStops(recordRef.current, stamped, nowMs()), changedAtIso: new Date(nowMs()).toISOString() }
    recordRef.current = next
    setRecord(next)
    if (profileId) saveTimerRecord(profileId, next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId])

  // 100ms redraw for stopwatch/lap so the tenths digit actually moves (the
  // 1s default left it frozen).
  // A round and a countdown redraw on their own second, from the run's anchor (10 Dec 2026): a 1 s interval at a random
  // phase showed each second up to a second late, so the phone and the watch read a second apart.
  const anchorMs = record.running && record.startedAtIso ? new Date(record.startedAtIso).getTime() : null
  const tick = useDeadlineTick(record.running, record.mode === 'round' || record.mode === 'countdown' ? 1000 : 100,
    record.mode === 'round' || record.mode === 'countdown' ? anchorMs : null)
  // THE SCREEN STAYS AWAKE WHILE A TIMER RUNS (Ashley, 17 Oct 2026: "when I use the round timer the phone
  // screen times out and turns off while I'm in the middle of training"). The lock was only taken for a running
  // workout session on Exercise; the round timer, stopwatch and lap timer live on Tools, outside it. Held while
  // any of them runs (a round's lead-in included) and let go the moment it stops, pauses or finishes.
  useWakeLock(record.running)

  const setMode = useCallback((mode: TimerMode) => {
    persist(defaultTimerRecord(mode))
  }, [persist])

  const start = useCallback(() => {
    const record = recordRef.current
    if (!profileId || (record.mode === 'countdown' && prescribedStop(profileId, null, record.countdownPlanned))) return
    persist({ ...record, running: true, startedAtIso: new Date(nowMs()).toISOString() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, persist, record])

  const startClock = useCallback((mode: 'stopwatch' | 'lap') => {
    const record = recordRef.current
    if (!profileId) return
    if (record.mode === mode && record.running) return
    persist({
      ...defaultTimerRecord(mode),
      selectedRoundConfig: record.selectedRoundConfig ?? null,
      customRoundConfig: record.customRoundConfig ?? null,
      running: true,
      startedAtIso: new Date(nowMs()).toISOString(),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, persist, record])

  const startCountdown = useCallback((ms: number, planned?: { activity: string; date: string }) => {
    const record = recordRef.current
    if (!profileId || !(ms > 0) || prescribedStop(profileId, null, planned)) return
    setRoundFullScreen(false)
    persist({
      ...defaultTimerRecord('countdown'),
      selectedRoundConfig: record.selectedRoundConfig ?? null,
      customRoundConfig: record.customRoundConfig ?? null,
      countdownMs: Math.round(ms),
      ...(planned ? { countdownPlanned: planned } : {}),
      running: true,
      startedAtIso: new Date(nowMs()).toISOString(),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, persist, record])

  const stop = useCallback(() => {
    const record = recordRef.current
    if (!profileId) return
    const elapsed = computeStopwatchElapsedMs(record.accumulatedMs, record.startedAtIso, record.running, nowMs())
    persist({ ...record, running: false, accumulatedMs: elapsed, startedAtIso: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, persist, record])

  const reset = useCallback(() => {
    const record = recordRef.current
    // BACK TO THE CARD. Full screen is a view she asked for on ONE round;
    // carrying it into the next one would flood the tab for a round nobody
    // asked to flood it with.
    setRoundFullScreen(false)
    // THE CHOICE SURVIVES THE RESET, the run does not. Reset means "I am done
    // with that round", not "forget which protocol I train". The idle card
    // has to say something the moment the round clears, and Tabata-by-default
    // after every reset would quietly undo a choice she made once.
    const next: TimerRecord = {
      ...defaultTimerRecord(record.mode),
      selectedRoundConfig: record.selectedRoundConfig ?? null,
      customRoundConfig: record.customRoundConfig ?? null,
      // A countdown reset keeps its length, so "Start" runs the same time again.
      ...(record.mode === 'countdown' && record.countdownMs ? { countdownMs: record.countdownMs } : {}),
    }
    if (profileId) saveTimerRecord(profileId, next)
    recordRef.current = next
    setRecord(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, record.mode, record.selectedRoundConfig, record.countdownMs])

  const lap = useCallback(() => {
    const record = recordRef.current
    if (!profileId) return
    const elapsed = computeStopwatchElapsedMs(record.accumulatedMs, record.startedAtIso, record.running, nowMs())
    const nextLap: LapEntry = { lapNumber: record.laps.length + 1, elapsedMs: elapsed }
    persist({ ...record, laps: [...record.laps, nextLap] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, persist, record])

  /**
   * Pause a running round, and resume it where it stopped.
   *
   * The round timer is deadline-anchored, so there was no pause: `stop()`
   * clears startedAtIso, which for round mode is the single source of truth
   * for round and phase — using it here would not pause the timer, it would
   * erase it. These two move the ANCHOR instead, which is the only thing the
   * derivation reads: pausing banks the elapsed time, resuming re-anchors to
   * `now - banked` so the schedule continues from exactly where it stopped.
   * computeRoundState is untouched.
   */
  const pauseRound = useCallback(() => {
    const record = recordRef.current
    if (!profileId || !record.startedAtIso || !record.running) return
    const elapsed = nowMs() - new Date(record.startedAtIso).getTime()
    persist({ ...record, running: false, accumulatedMs: Math.max(0, elapsed), startedAtIso: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, persist, record])

  const resumeRound = useCallback(() => {
    const record = recordRef.current
    if (!profileId || record.running || !record.roundConfig || prescribedStop(profileId, record.roundConfig, null)) return
    const anchor = nowMs() - record.accumulatedMs
    persist({ ...record, running: true, startedAtIso: new Date(anchor).toISOString() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, persist, record])

  const startRound = useCallback((given: RoundConfig, from: RoundFrom) => {
    const record = recordRef.current
    const config: RoundConfig = from === 'his' ? given : { ...given, prescribed: true }
    if (!profileId || prescribedStop(profileId, config, null)) return
    setRoundFullScreen(false)
    const now = new Date(nowMs())
    // startedAtIso is the round timer's single source of truth: round, phase
    // and remaining are all derived from (now - startedAt) against the
    // schedule. phaseEndsAtIso/currentRound/currentPhase stay in the record
    // shape for storage compat but are no longer read back for computation.
    persist({
      ...defaultTimerRecord('round'),
      // The chosen protocol is what is now running; keeping it means the card
      // has something to describe again the moment this round is reset.
      selectedRoundConfig: config,
      customRoundConfig: record.customRoundConfig ?? null,
      running: true,
      // The lead-in is stored ON the config, so the whole schedule — including
      // a reload part-way through the countdown — stays derivable from the one
      // anchor. A config arriving from elsewhere (a conditioning prefill) is
      // given the same ten seconds unless it has already asked for its own.
      roundConfig: { ...config, leadInSeconds: config.leadInSeconds ?? ROUND_LEAD_IN_SECONDS },
      startedAtIso: now.toISOString(),
      currentRound: 1,
      currentPhase: 'lead_in',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, persist, record])

  /**
   * "I'm ready now" — ends the countdown rather than waiting it out.
   *
   * Moves the ANCHOR, the same move pauseRound/resumeRound make and for the
   * same reason: the anchor is the only thing the derivation reads, so
   * re-anchoring to `now - leadInMs` lands the schedule on the first tick of
   * round 1 with its full work interval. Nothing about computeRoundState
   * changes, and there is no "skipped" flag to disagree with the clock.
   */
  /**
   * CHOOSING A PROTOCOL IS NOT STARTING ONE — design handoff 4a. The card is
   * always on screen, so a tap on a chip while nothing runs changes what the
   * card describes and what Start would run, and nothing else moves.
   */
  const selectRoundConfig = useCallback((config: RoundConfig) => {
    persist({ ...record, selectedRoundConfig: config })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persist, record])

  /**
   * A TAP MID-ROUND QUEUES. 4a: "A tap while a round is running QUEUES — it
   * never restarts mid-round." The round you are in is the one thing a person
   * cannot get back, so nothing about it changes; the switch waits for the
   * boundary, and until then it is undoable.
   */
  const queueRoundConfig = useCallback((config: RoundConfig) => {
    persist({ ...record, queuedRoundConfig: config })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persist, record])

  const clearQueuedRound = useCallback(() => {
    if (!record.queuedRoundConfig) return
    persist({ ...record, queuedRoundConfig: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persist, record])

  /**
   * Her own numbers, saved — what the Custom chip shows. Written as the
   * Custom panel is edited, so the chip's suffix is live while she is
   * choosing rather than only after some Save she might not tap.
   */
  const setCustomRoundConfig = useCallback((config: RoundConfig) => {
    persist({ ...record, customRoundConfig: config, selectedRoundConfig: config })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persist, record])

  const skipLeadIn = useCallback(() => {
    if (!profileId || !record.running || !record.startedAtIso || !record.roundConfig) return
    const leadInMs = leadInMsOf(record.roundConfig)
    if (leadInMs <= 0) return
    const now = nowMs()
    // Already working — nothing to skip, and re-anchoring here would rewind
    // the run to the top of round 1.
    if (now - new Date(record.startedAtIso).getTime() >= leadInMs) return
    persist({ ...record, startedAtIso: new Date(now - leadInMs).toISOString() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, persist, record])

  const elapsedMs = useMemo(() => {
    if (!profileId) return record.accumulatedMs
    void tick
    return computeStopwatchElapsedMs(record.accumulatedMs, record.startedAtIso, record.running, nowMs())
  }, [profileId, record.accumulatedMs, record.startedAtIso, record.running, tick])

  /**
   * Round/phase/remaining, derived from elapsed time — and DELIBERATELY not
   * gated on `running` any more.
   *
   * It used to be, and that quietly destroyed the completion state. The cue
   * effect below persists `running: false` the instant a round completes; on
   * the very next render the old guard returned null, so `isRoundComplete`
   * fell back to false and stayed there. The finished state existed for one
   * render and was then unreachable — which is why TimersPanel's own "All
   * rounds complete" line could never appear. Completion is a fact about
   * elapsed time, not about whether a clock is still ticking.
   *
   * Elapsed comes from the anchor while running and from accumulatedMs while
   * paused, so the same derivation serves both. computeRoundState only ever
   * uses (now - start), so handing it epoch-zero and the elapsed figure is
   * exactly equivalent to handing it a real anchor.
   */
  const roundState = useMemo(() => {
    if (!profileId || record.mode !== 'round' || !record.roundConfig) return null
    void tick
    const elapsedMs = record.running && record.startedAtIso
      ? nowMs() - new Date(record.startedAtIso).getTime()
      : record.accumulatedMs
    if (elapsedMs <= 0 && !record.running) return null
    return computeRoundState(record.roundConfig, EPOCH_ISO, Math.max(0, elapsedMs))
  }, [profileId, record.mode, record.roundConfig, record.startedAtIso, record.running, record.accumulatedMs, tick])

  const roundElapsedMs = useMemo(() => {
    if (!profileId || record.mode !== 'round' || !record.roundConfig) return 0
    void tick
    return Math.max(0, record.running && record.startedAtIso ? nowMs() - new Date(record.startedAtIso).getTime() : record.accumulatedMs)
  }, [profileId, record.mode, record.roundConfig, record.startedAtIso, record.running, record.accumulatedMs, tick])

  const endRoundEarly = useCallback((): RoundLogSummary | null => {
    const r = recordRef.current
    if (!profileId || r.mode !== 'round' || !r.roundConfig) return null
    const elapsed = r.running && r.startedAtIso ? nowMs() - new Date(r.startedAtIso).getTime() : r.accumulatedMs
    const summary = roundEndedEarlySummary(r.roundConfig, Math.max(0, elapsed))
    if (!summary) return null
    if (r.running && r.startedAtIso) persist({ ...r, running: false, accumulatedMs: Math.max(0, elapsed), startedAtIso: null })
    return summary
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, persist])

  const addRoundTally = useCallback((delta: 1 | -1) => {
    const r = recordRef.current
    if (!profileId || r.mode !== 'round' || !r.roundConfig) return
    persist({ ...r, roundTally: Math.max(0, (r.roundTally ?? 0) + delta) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, persist])

  const stopScoredRound = useCallback((): { elapsedSeconds: number; tally: number } | null => {
    const r = recordRef.current
    if (!profileId || r.mode !== 'round' || !r.roundConfig) return null
    const elapsed = Math.max(0, r.running && r.startedAtIso ? nowMs() - new Date(r.startedAtIso).getTime() : r.accumulatedMs)
    const blockMs = r.roundConfig.workSeconds * 1000 * r.roundConfig.rounds
    const run = Math.min(blockMs, Math.max(0, elapsed - leadInMsOf(r.roundConfig)))
    if (r.running && r.startedAtIso) persist({ ...r, running: false, accumulatedMs: elapsed, startedAtIso: null })
    return { elapsedSeconds: Math.round(run / 1000), tally: r.roundTally ?? 0 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, persist])

  // Cues only — round/phase are pure derivations of the start anchor, so
  // nothing needs persisting per transition (the old per-transition persist
  // advanced round/phase without re-anchoring the stored deadline, which is
  // exactly the corruption computeRoundState's rewrite removed). The ref
  // tracks the last observed schedule position; a step of exactly 1 is a
  // live transition and plays its single cue (only while the app is
  // foregrounded); a larger jump means phases elapsed in the background —
  // those cues are stale, so none fire, never a queued burst. The anchor key
  // resets the baseline on a new round start or reload without cueing.
  const lastCueRef = useRef<{ anchor: string; index: number } | null>(null)
  // The block round last observed, for the queued-switch boundary. Separate
  // from the cue ref because they watch different things — the cue watches
  // every phase edge, this watches only the ones that start a new round.
  const lastRoundRef = useRef<{ anchor: string; round: number } | null>(null)
  useEffect(() => {
    if (!roundState || !record.roundConfig || !record.startedAtIso) return
    const index = roundPhaseIndex(roundState, record.roundConfig)
    const prev = lastCueRef.current
    lastCueRef.current = { anchor: record.startedAtIso, index }

    // -----------------------------------------------------------------------
    // A QUEUED PROTOCOL LANDS HERE, at the first tick of a new round.
    //
    // IN THIS EFFECT RATHER THAN ITS OWN, deliberately: this is already the
    // one place that writes the record in response to the clock, and two
    // effects both keyed on roundState both calling persist is how the
    // per-phase deadline corruption this engine was rewritten to remove got
    // in. One writer, one ordering.
    //
    // A NEW BLOCK, NOT A NEW SESSION. `rounds` is only what remains and the
    // countdown is zero — a second get-ready in the middle of a session would
    // be the app stopping her to say it was about to continue. Everything
    // already done is handed over in `carried`, which is the only reason the
    // card can go on saying "Round 4 of 8" a tick after the switch.
    // -----------------------------------------------------------------------
    const prevRound = lastRoundRef.current
    lastRoundRef.current = { anchor: record.startedAtIso, round: roundState.currentRound }
    const queued = record.queuedRoundConfig
    if (
      queued && profileId
      && !roundState.isComplete
      && roundState.currentPhase !== 'lead_in'
      && prevRound && prevRound.anchor === record.startedAtIso
      && roundState.currentRound > prevRound.round
    ) {
      const cfg = record.roundConfig
      const doneInBlock = Math.max(0, roundState.currentRound - 1)
      const carried = {
        rounds: (cfg.carried?.rounds ?? 0) + doneInBlock,
        // Whole work+rest cycles: the switch happens after the previous
        // round's rest ended, so nothing is double-counted and nothing is lost.
        seconds: (cfg.carried?.seconds ?? 0) + doneInBlock * (cfg.workSeconds + cfg.restSeconds),
      }
      const remaining = Math.max(1, sessionTotalRounds(cfg) - carried.rounds)
      persist({
        ...defaultTimerRecord('round'),
        selectedRoundConfig: record.selectedRoundConfig,
        customRoundConfig: record.customRoundConfig ?? null,
        running: true,
        roundConfig: { ...queued, rounds: remaining, leadInSeconds: 0, carried },
        pauses: record.pauses ?? [],
        startedAtIso: new Date(nowMs()).toISOString(),
        currentRound: 1,
        currentPhase: 'work',
      })
      return
    }
    // Completion always stops the record — including when it's the very
    // first observation after a reload (prev === null), where no cue plays.
    const isFirstObservation = !prev || prev.anchor !== record.startedAtIso
    if (roundState.isComplete) {
      if (!isFirstObservation && index - prev!.index === 1 && !document.hidden) playTimerCue('round-complete', roundCueOpts(prefsRef.current))
      // accumulatedMs is what keeps the finished state alive: once running
      // goes false the anchor is no longer consulted, so without this the
      // completed round would vanish rather than hold the screen.
      const total = totalRoundSeconds(record.roundConfig!) * 1000
      const endedAtIso = record.startedAtIso ? new Date(new Date(record.startedAtIso).getTime() + total).toISOString() : null
      persist({ ...record, running: false, accumulatedMs: total, endedAtIso })
      return
    }
    if (isFirstObservation) return
    const delta = index - prev!.index
    if (delta === 1 && !document.hidden) {
      playTimerCue(roundState.currentPhase === 'rest' ? 'work-to-rest' : 'rest-to-work', roundCueOpts(prefsRef.current))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundState])

  // THE COUNTDOWN REACHING ZERO: one beep and buzz (her Beeps and Buzz switches) while the app is in front, and the
  // record stops at exactly its length so the finished state holds the screen. Reached in the background, it stops
  // silently: a beep on coming back would be for a moment already passed, the round timer's rule.
  const countdownMs = record.mode === 'countdown' ? (record.countdownMs ?? null) : null
  const countdownRemainingMs = countdownMs != null ? Math.max(0, countdownMs - elapsedMs) : null
  const isCountdownDone = countdownMs != null && countdownRemainingMs === 0 && (record.accumulatedMs > 0 || record.running)
  useEffect(() => {
    if (record.mode !== 'countdown' || !record.running || countdownMs == null || countdownRemainingMs == null) return
    if (countdownRemainingMs > 0) return
    if (!document.hidden) playTimerCue('round-complete', roundCueOpts(prefsRef.current))
    const endedAtIso = record.startedAtIso ? new Date(new Date(record.startedAtIso).getTime() + countdownMs - Math.max(0, record.accumulatedMs)).toISOString() : null
    persist({ ...record, running: false, accumulatedMs: countdownMs, startedAtIso: null, endedAtIso })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdownRemainingMs, record.running, record.mode])

  const timedRun = useMemo(() => timedRunOf(record), [record])
  const isActive = record.running || record.accumulatedMs > 0 || record.laps.length > 0

  const [screenOpenRequested, setScreenOpenRequested] = useState(false)
  const [roundFullScreen, setRoundFullScreen] = useState(false)
  const requestScreenOpen = useCallback(() => setScreenOpenRequested(true), [])
  const clearScreenOpenRequest = useCallback(() => setScreenOpenRequested(false), [])

  const value: TimersValue = {
    mode: record.mode,
    running: record.running,
    elapsedMs,
    laps: record.laps,
    roundConfig: record.roundConfig,
    selectedRoundConfig: record.selectedRoundConfig ?? null,
    selectRoundConfig,
    queuedRoundConfig: record.queuedRoundConfig ?? null,
    queueRoundConfig,
    clearQueuedRound,
    customRoundConfig: record.customRoundConfig ?? null,
    setCustomRoundConfig,
    currentRound: roundState?.currentRound ?? record.currentRound,
    currentPhase: roundState?.currentPhase ?? record.currentPhase,
    phaseRemainingMs: roundState?.phaseRemainingMs ?? null,
    isRoundComplete: roundState?.isComplete ?? false,
    endedAtMs: (roundState?.isComplete || isCountdownDone) && record.endedAtIso ? Date.parse(record.endedAtIso) : null,
    roundElapsedMs,
    endRoundEarly,
    roundTally: record.mode === 'round' ? (record.roundTally ?? 0) : 0,
    addRoundTally,
    stopScoredRound,
    timedRun,
    isActive,
    screenOpenRequested,
    requestScreenOpen,
    clearScreenOpenRequest,
    roundFullScreen,
    setRoundFullScreen,
    countdownMs,
    countdownPlanned: record.mode === 'countdown' ? (record.countdownPlanned ?? null) : null,
    countdownRemainingMs,
    isCountdownDone,
    startCountdown,
    timerPrefs,
    setTimerPrefs,
    setMode,
    start,
    stop,
    reset,
    pauseRound,
    resumeRound,
    resumeRefused: profileId && !record.running && record.mode === 'round' && prescribedStop(profileId, record.roundConfig, null) ? gpHoldSayById(profileId) : null,
    skipLeadIn,
    lap,
    startRound,
    startClock,
  }

  // A SIGN TICKED WHILE A PLANNED ROUND OR COUNTDOWN RAN: it stops where it is (End and log still works) and will not go on.
  useEffect(() => {
    if (!gpHeld || !record.running || !profileId) return
    if (record.mode === 'round' && prescribedStop(profileId, record.roundConfig, null)) pauseRound()
    else if (record.mode === 'countdown' && prescribedStop(profileId, null, record.countdownPlanned)) stop()
  }, [gpHeld, profileId, record.running, record.mode, record.roundConfig, record.countdownPlanned, pauseRound, stop])

  // A TIMER STARTED OR STOPPED ON THE WATCH (his words 3 Dec 2026): run with these same functions, so there is one
  // clock. The reader is loaded only when a command arrives (off the first paint).
  // Commands run in the order they came, each against the record the one before it wrote (recordRef, W3).
  const valueRef = useRef(value)
  valueRef.current = value
  const profileRef = useRef(profileId)
  profileRef.current = profileId
  useEffect(() => {
    // ONE AT A TIME, IN ORDER (W3): a circuit start reads his workout first (WA1), so each command waits for the last.
    let queue: Promise<void> = Promise.resolve()
    const on = (ev: Event) => {
      const cmd = (ev as CustomEvent).detail
      queue = queue.then(() => Promise.all([
        import('@/lib/watch-timer-control'),
        // His own circuit today (WA1): read from this phone's own record of it at the moment the command lands. (Waiting for a GP,
        // startRound refuses it.)
        typeof cmd?.key === 'string' && cmd.key.startsWith('circuit:') && profileRef.current
          ? import('@/lib/watch-own-read').then(r => r.circuitRoundOnPhone(profileRef.current!, cmd.key)).catch(() => null) : Promise.resolve(null),
      ])).then(([m, own]) => {
        const v = valueRef.current
        const openLog = () => { askWatchRoundLog(); requestOpen('tools') }
        const at = typeof cmd?.at === 'number' && Number.isFinite(cmd.at) ? Math.min(cmd.at, Date.now()) : null
        let out: { did: string; say?: string }
        commandAnchor = at
        try { out = m.applyWatchTimerCommand(cmd, { ...v, record: recordRef.current, leadInSeconds: v.timerPrefs.countdownSeconds, openLog, circuitFor: () => own }) }
        finally { commandAnchor = null }
        // Anything the watch must be told (a start too late, a changed timer, one already running) goes back to it.
        if (out.say) globalThis.dispatchEvent?.(new CustomEvent(WATCH_TIMER_SAID, { detail: out.say }))
      }).catch(() => {})
    }
    globalThis.addEventListener?.(WATCH_TIMER_COMMAND, on)
    return () => globalThis.removeEventListener?.(WATCH_TIMER_COMMAND, on)
  }, [])

  return <TimersContext.Provider value={value}>{children}</TimersContext.Provider>
}
