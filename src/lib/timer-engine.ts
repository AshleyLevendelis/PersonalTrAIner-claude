import { countdownOffered } from './timer-length'
import { readRoundSuggestion, isSensibleRoundConfig } from './round-reader'
import { roundsOfLine } from './rounds-of'
// ---------------------------------------------------------------------------
// Pure timer math for the standalone stopwatch/lap/round timers — no I/O, no
// React. Deadline-anchored throughout, mirroring the rest timer's own
// contract (useActiveSession.tsx's restRemainingMs): every function
// recomputes its result fresh from a stored anchor timestamp and `now`,
// never from an incremented counter, so a missed/throttled tick or a
// backgrounded tab only delays the redraw, never corrupts the value.
// ---------------------------------------------------------------------------

/**
 * WHAT THIS SESSION ALREADY DID before the current block began — the one
 * field a mid-round protocol switch needs, and deliberately the only one.
 *
 * Tapping 40/20 during round 3 of 8 must pick up at round 4, still of 8. That
 * is two schedules in one block, and this file's single hard-won property is
 * that everything derives from ONE immutable anchor (see computeRoundState's
 * header, and the per-phase deadline that corrupted it before). So a switch
 * starts a genuinely new block whose `rounds` is only what remains, and hands
 * it what came before rather than trying to describe both schedules at once.
 *
 * DISPLAY ONLY. computeRoundState never reads it: the block's own arithmetic
 * is about the block. Only the words a person reads — the headline, the
 * subline, the pips, the log — are about the session.
 */
export interface CarriedRounds {
  /** Rounds of this session completed before this block. */
  rounds: number
  /** Work+rest seconds of this session completed before this block. */
  seconds: number
}

export interface RoundConfig {
  rounds: number
  workSeconds: number
  restSeconds: number
  /**
   * A GET-READY COUNTDOWN BEFORE ROUND 1 — Ashley, 11 Sep 2026, from the app:
   * "The round timer starts with no countdown. As soon as you start it
   * begins." It did: startRound anchored to now and elapsed 0 sat inside the
   * first work interval, so round 1 was running before the phone was back in
   * a pocket.
   *
   * OPTIONAL, AND READ AS `?? 0` EVERYWHERE — never `?? 10`. A round already
   * in flight from a persisted record has no such field, and defaulting it to
   * ten would make a live timer jump BACKWARDS ten seconds on its next tick.
   * New starts write 10; anything already running keeps what it started with.
   *
   * Once only, before round 1. Not between rounds — the rest interval is
   * already that.
   */
  leadInSeconds?: number
  /**
   * EMOM — every minute on the minute. Ashley, 12 Sep 2026: build it.
   *
   * A SINGLE-PHASE CLOCK, and that is the whole of it: N intervals of
   * `workSeconds`, `restSeconds` zero, nothing alternating. The athlete rests
   * whatever is left of the interval after their reps; the TIMER never tracks
   * that and never needs to.
   *
   * WHICH IS WHY THE ENGINE NEEDED NO NEW MATH. I told Ashley on 12 Sep that
   * EMOM "needs a different kind of clock — its rest is the remainder of the
   * minute, which this engine has no way to express", and that was wrong. I
   * reasoned about the protocol instead of running computeRoundState: with
   * restSeconds 0 the cycle IS the interval, the phase never leaves 'work',
   * and 10 x 60/0 completes at exactly 600s. What actually blocked EMOM was
   * the setup form clamping rest to a minimum of 1, and nothing calling an
   * interval a minute. Both were UI.
   *
   * SO WHY A FLAG AT ALL, rather than inferring it from `restSeconds === 0`?
   * Because it decides only the WORDS. "Minute 3 of 10" is right for a
   * 60-second EMOM and wrong for eight continuous 40-second intervals, and
   * the numbers cannot tell those apart.
   *
   * OPTIONAL AND READ AS `?? 'intervals'` EVERYWHERE, for the same reason
   * leadInSeconds is: a round already in flight from a persisted record has
   * no such field and must keep behaving exactly as it started.
   */
  style?: 'intervals' | 'emom' | 'amrap' | 'fortime'
  /**
   * A DESIGNED CIRCUIT'S STATIONS (circuit scoring, 19 Dec 2026; circuit-score.ts), in the order they are done, and each
   * one's target ("12 reps", "10 kcal"). WORDS ONLY, like `style`: an EMOM names the minute's station, an AMRAP or For
   * Time lists the round. Optional and absent on every other round.
   */
  stations?: string[]
  targets?: string[]
  /** Which station each interval is, when they are not simply taken in turn (a class: the first four, three times over,
   *  then the next four). Indexes into `stations`, one per interval. */
  stationOrder?: number[]
  /** Each station's fixed weight from the design (null for none), and a For Time's rounds: both pre-fill the score. */
  stationKg?: (number | null)[]
  roundsTarget?: number
  /**
   * WHAT THIS SESSION ALREADY DID before this block — see CarriedRounds. Set
   * only by a mid-round protocol switch, and read only by the words a person
   * sees. Optional and read as `?? 0` everywhere, like the two fields above
   * and for the same reason: a round already in flight from a persisted
   * record has none and must keep behaving exactly as it started.
   */
  carried?: CarriedRounds
  /**
   * THE PLANNED SESSION THIS ROUND IS (Ashley, 23 Nov 2026): set only when the round was started from a planned
   * cardio session's own Start button, so a finished round is logged as that session and the day reads done. Read
   * through roundIsPlannedSession (planned-rounds.ts). Optional, like the fields above: a round from anywhere else has
   * none and is logged the way it always was.
   */
  planned?: { activity: string; date: string }
  /** Started for him (a coach's intervals, a circuit of his plan's), not set up by him on Tools: held while he waits for a GP. */
  prescribed?: true
}

export type RoundPhase = 'lead_in' | 'work' | 'rest'

/** Rounds in the SESSION, not in this block — the number a person is counting to. */
export function sessionTotalRounds(config: RoundConfig): number {
  return (config.carried?.rounds ?? 0) + config.rounds
}

/** The round they are on, counted from the start of the session. */
export function sessionRoundNumber(config: RoundConfig, blockRound: number): number {
  return (config.carried?.rounds ?? 0) + blockRound
}

/** Ms of lead-in this config asks for. The one place the `?? 0` rule lives. */
export function leadInMsOf(config: RoundConfig): number {
  return Math.max(0, config.leadInSeconds ?? 0) * 1000
}

export interface RoundState {
  currentRound: number
  currentPhase: RoundPhase
  /** Ms remaining in the CURRENT phase — always >= 0 (0 only when complete). */
  phaseRemainingMs: number
  isComplete: boolean
}

/**
 * A stopwatch is deadline-anchored the same way a countdown is, just
 * counting up: anchored to when it last started/resumed, plus whatever was
 * already banked before that run.
 */
export function computeStopwatchElapsedMs(
  accumulatedMs: number,
  startedAtIso: string | null,
  running: boolean,
  now: number
): number {
  if (!running || !startedAtIso) return accumulatedMs
  return accumulatedMs + (now - new Date(startedAtIso).getTime())
}

/**
 * Derives round/phase/remaining purely from elapsed time against the round
 * schedule — no stored per-phase deadline, no stateful stepping. The previous
 * implementation walked forward from a persisted phase deadline that its
 * caller advanced WITHOUT re-anchoring, so stored round/phase and the stored
 * deadline disagreed after the first transition and every subsequent tick
 * compounded the error (racing through rounds / stalling). Deriving from the
 * single immutable start anchor makes any moment — including a return from
 * hours in the background or a reload — land on exactly the right round and
 * phase, because there is no intermediate state to drift.
 */
export function computeRoundState(config: RoundConfig, roundStartedAtIso: string, now: number): RoundState {
  const start = new Date(roundStartedAtIso).getTime()
  const workMs = config.workSeconds * 1000
  const cycleMs = workMs + config.restSeconds * 1000

  // THE LEAD-IN IS AN OFFSET ON THE SAME ANCHOR, not a phase of its own that
  // something has to step into. This file's one hard-won property, stated in
  // its header and earned by a bug, is that everything derives from a single
  // immutable anchor; a stored "counting down" flag would be exactly the
  // second source of truth that made the old per-phase deadline drift. So the
  // schedule simply begins leadInMs after the anchor, and a negative elapsed
  // means it has not begun.
  const leadInMs = leadInMsOf(config)
  const sinceAnchor = Math.max(0, now - start)
  if (sinceAnchor < leadInMs) {
    return { currentRound: 1, currentPhase: 'lead_in', phaseRemainingMs: leadInMs - sinceAnchor, isComplete: false }
  }
  const elapsed = sinceAnchor - leadInMs

  // THE FINAL REST DOES NOT EXIST (design handoff v2 §6, build note 3):
  // "Six rounds means six work intervals and five rests."
  //
  // This used to run for rounds x (work + rest), so a 6 x 40/20 session took
  // 6:00 and ended by sitting through a rest with nothing left to recover
  // for. The honest duration is 5:40, and the handoff makes the same point
  // about the total it is derived from: never rounds x (work + rest).
  const totalMs = config.rounds * workMs + Math.max(0, config.rounds - 1) * config.restSeconds * 1000
  if (elapsed >= totalMs) {
    return { currentRound: config.rounds, currentPhase: 'work', phaseRemainingMs: 0, isComplete: true }
  }

  const round = Math.floor(elapsed / cycleMs) + 1
  const inCycle = elapsed % cycleMs
  const phase: RoundPhase = inCycle < workMs ? 'work' : 'rest'
  const phaseRemainingMs = phase === 'work' ? workMs - inCycle : cycleMs - inCycle
  return { currentRound: round, currentPhase: phase, phaseRemainingMs, isComplete: false }
}

/**
 * The run's DERIVED length: ROUNDS x WORK + (ROUNDS - 1) x REST.
 *
 * The handoff asks for this explicitly — "Derive the total, never state it" —
 * because the obvious arithmetic overstates every session by one rest.
 */
export function totalRoundSeconds(config: RoundConfig): number {
  const rounds = Math.max(0, config.rounds)
  // The lead-in counts. This figure is what useTimers banks into accumulatedMs
  // to hold the finished state once a run completes; leave the countdown out
  // and a finished round lands ten seconds short of complete and un-finishes
  // itself.
  return leadInMsOf(config) / 1000 + rounds * config.workSeconds + Math.max(0, rounds - 1) * config.restSeconds
}

/**
 * One pip per round (design handoff v2 §6).
 *
 * "The ring is the current interval only ... Overall progress is the pips'
 * job — one graphic, one meaning." So the ring reads phaseRemainingMs and
 * these read the round, and neither tries to say both.
 */
export function roundPips(state: RoundState, config: RoundConfig): ('done' | 'current' | 'upcoming')[] {
  const out: ('done' | 'current' | 'upcoming')[] = []
  // ONE PIP PER ROUND OF THE SESSION. A switch mid-way starts a shorter block,
  // and pips that shrank with it would report the session getting smaller as
  // it went on. The carried rounds are done by definition.
  const carried = config.carried?.rounds ?? 0
  const here = sessionRoundNumber(config, state.currentRound)
  for (let r = 1; r <= Math.max(0, sessionTotalRounds(config)); r++) {
    if (r <= carried) out.push('done')
    // Nothing is current during the lead-in: round 1 has not started, and a
    // lit first pip would say it had.
    else if (state.currentPhase === 'lead_in') out.push('upcoming')
    else if (state.isComplete || r < here) out.push('done')
    else if (r === here) out.push('current')
    else out.push('upcoming')
  }
  return out
}

/** 0..1 through the CURRENT interval — what the ring draws, and nothing else. */
export function intervalProgress(state: RoundState, config: RoundConfig): number {
  if (state.isComplete) return 1
  const span = (state.currentPhase === 'lead_in'
    ? Math.max(0, config.leadInSeconds ?? 0)
    : state.currentPhase === 'work' ? config.workSeconds : config.restSeconds) * 1000
  if (span <= 0) return 0
  return Math.min(1, Math.max(0, 1 - state.phaseRemainingMs / span))
}

/**
 * Monotonic position of a round-timer state on the schedule: work/rest of
 * round N map to 2(N-1) / 2(N-1)+1, completion to rounds*2. The cue logic
 * diffs consecutive indices — a difference of exactly 1 is a live transition
 * (play its cue); a larger jump means phases were missed while backgrounded,
 * and firing a burst of stale cues on return would be noise, not information.
 */
export function roundPhaseIndex(state: RoundState, config: RoundConfig): number {
  if (state.isComplete) return config.rounds * 2
  // -1, so round 1's work stays 0 and the lead-in -> work step is a diff of
  // exactly 1. That makes the existing cue diffing fire its "go" tone at the
  // moment work begins — a beep at the start the timer has never had — with
  // no change to the cue effect at all, and a return from the background
  // still skips the stale ones because the jump is larger than 1.
  if (state.currentPhase === 'lead_in') return -1
  return (state.currentRound - 1) * 2 + (state.currentPhase === 'rest' ? 1 : 0)
}

/**
 * Matches the "N rounds of Xs .../ Ys ..." shape used by every conditioning
 * profile string in exercise-plan.ts (e.g. "6 rounds of 20s hard / 40s
 * easy"). Returns null — never a guess — when the text doesn't match.
 */
export function parseConditioningInterval(activityText: string | undefined | null): RoundConfig | null {
  if (!activityText) return null
  const match = /(\d+)\s*rounds?\s+of\s+(\d+)s\s+[a-z\s]+?\/\s*(\d+)s/i.exec(activityText)
  if (!match) return null
  const rounds = parseInt(match[1], 10)
  const workSeconds = parseInt(match[2], 10)
  const restSeconds = parseInt(match[3], 10)
  if (!Number.isFinite(rounds) || !Number.isFinite(workSeconds) || !Number.isFinite(restSeconds)) return null
  if (rounds <= 0 || workSeconds <= 0 || restSeconds <= 0) return null
  return { rounds, workSeconds, restSeconds }
}

// ---------------------------------------------------------------------------
// THE PRESETS THAT WERE ADVERTISED BEFORE THEY EXISTED.
//
// Ashley, 12 Sep 2026, from the live app: "under rest timers the app shows
// emom and tabata but these timers dont exist". They did not: the round tab
// had three number inputs and nothing else, so Tabata was reachable only by
// already knowing to type 8 / 20 / 10, and EMOM was not reachable at all.
//
// Asked whether to correct the label or build the timers, she chose BUILD:
// one-tap presets now, EMOM left out because it is a different clock — its
// rest is whatever remains of the minute after the work is done, which this
// engine, built on a fixed work/rest pair, has no way to express. Faking it
// as 60s work / 0s rest would be the same kind of claim this list exists to
// stop making.
//
// HERE RATHER THAN IN THE PANEL because a table inside a component is not
// something a gate can call — the same reason chat-plan-context.ts exists.
// Each entry is checked against the engine's own arithmetic by
// test:round-presets, so a preset whose label disagrees with its numbers
// cannot ship.
// ---------------------------------------------------------------------------
export interface RoundPreset {
  /** Stable id — what a gate and a test click name it by. */
  key: string
  /** What the button says. */
  label: string
  config: RoundConfig
}

export const ROUND_PRESETS: RoundPreset[] = [
  // The canonical protocol, and the one that was named on the tile: eight
  // rounds of twenty seconds hard against ten seconds off, four minutes total.
  { key: 'tabata', label: 'Tabata', config: { rounds: 8, workSeconds: 20, restSeconds: 10 } },
  { key: '40-20', label: '40/20', config: { rounds: 8, workSeconds: 40, restSeconds: 20 } },
  { key: '30-30', label: '30/30', config: { rounds: 10, workSeconds: 30, restSeconds: 30 } },
  // Three three-minute rounds with a minute between them. Here because the app
  // already knows some people train a combat sport alongside their lifting
  // (concurrent_activities), and "rounds" is what that word means to them.
  // "Boxing", not "Boxing rounds": the chip carries "3×3 min" beside the name
  // since 4a, and "Boxing rounds 3×3 min" says rounds twice.
  { key: 'boxing', label: 'Boxing', config: { rounds: 3, workSeconds: 180, restSeconds: 60 } },
  // EMOM, built 12 Sep 2026 after Ashley reported the tile advertising it.
  // Ten minutes is the common prescription; E2MOM is here because the whole
  // point of naming the style separately is that the interval is not always
  // sixty seconds, and a table with only the 60s case would not prove that.
  { key: 'emom', label: 'EMOM', config: { rounds: 10, workSeconds: 60, restSeconds: 0, style: 'emom' } },
  { key: 'e2mom', label: 'E2MOM', config: { rounds: 10, workSeconds: 120, restSeconds: 0, style: 'emom' } },
]

/**
 * "8 × 20s / 10s" — the numbers under a preset's name, so nothing is opaque.
 *
 * An EMOM has no rest to show, and "10 × 60s / 0s" would put a rest interval
 * on screen that the protocol does not have. It states its interval instead.
 */
/**
 * The preset a config came from, by its numbers.
 *
 * MATCHED, NEVER STORED. The config is the fact; a "this came from Tabata"
 * flag would be a second one to keep in step with it, and the two would
 * eventually disagree after an edit. Lived in RoundCard until 4a needed the
 * same answer for the chip row and the queued strip.
 */
export function presetForConfig(config: RoundConfig): RoundPreset | null {
  return ROUND_PRESETS.find(p =>
    p.config.rounds === config.rounds
    && p.config.workSeconds === config.workSeconds
    && p.config.restSeconds === config.restSeconds
    && roundStyleOf(p.config) === roundStyleOf(config)) ?? null
}

/**
 * What to CALL a config in a sentence — "Tabata", "40/20", or "Custom".
 *
 * A protocol switch and a chip both have to name one, and "your 8 × 40/20"
 * read out mid-sentence is the numbers twice. The preset's own label is the
 * name people use; anything not in the table is honestly Custom rather than
 * given an invented name.
 */
export function protocolNameOf(config: RoundConfig): string {
  // A NAMED SHAPE IS NOT "CUSTOM" (circuit scoring, 19 Dec 2026): an AMRAP, For Time or any-length EMOM says what it is.
  const style = roundStyleOf(config)
  return presetForConfig(config)?.label ?? (style === 'amrap' ? 'AMRAP' : style === 'fortime' ? 'For time' : style === 'emom' ? 'EMOM' : (config.stations?.length ?? 0) > 1 ? 'Circuit' : 'Custom')
}

/**
 * "20s work · 10s rest" / "every 60s" — the line beside the idle card's total.
 *
 * SHORTER THAN roundSubline AND FOR A DIFFERENT MOMENT: that one narrates a
 * round in progress ("Round 3 of 8 — 10s rest next"), and there is no round in
 * progress to narrate. This says what the protocol IS.
 */
export function secondsPhrase(config: RoundConfig): string {
  const unit = (s: number) => (s >= 60 && s % 60 === 0 ? `${s / 60} min` : `${s}s`)
  if (roundStyleOf(config) === 'amrap') return `${unit(config.workSeconds)}, as many rounds as you can`
  if (roundStyleOf(config) === 'fortime') return `as fast as you can, ${unit(config.workSeconds)} cap`
  return roundStyleOf(config) === 'emom'
    ? `every ${unit(config.workSeconds)}`
    : `${unit(config.workSeconds)} work · ${unit(config.restSeconds)} rest`
}

/**
 * Two configs describe the same protocol.
 *
 * BY THE FOUR THINGS THAT DECIDE WHAT RUNS, and nothing else: rounds, work,
 * rest and style. Not the lead-in (a running block's is 10 and a chip's is
 * absent) and not `carried` (a switch's second block would otherwise stop
 * matching the chip that started it, and the row would show nothing selected
 * in the middle of running that very protocol).
 */
export function sameRoundConfig(a: RoundConfig, b: RoundConfig): boolean {
  return a.rounds === b.rounds
    && a.workSeconds === b.workSeconds
    && a.restSeconds === b.restSeconds
    && roundStyleOf(a) === roundStyleOf(b)
}

/**
 * The small mono number beside a protocol chip's name — "8×20/10", "10 min".
 *
 * SHORTER THAN describeRoundPreset ON PURPOSE, and separate from it: the chip
 * carries this at 11px inside a 44px pill, and the setup rows carry the long
 * form under a name with room for it. One function for both would have to
 * pick, and the picked one would be wrong in the other place.
 */
export function chipNumbers(config: RoundConfig, label?: string): string {
  if (roundStyleOf(config) === 'emom') {
    const totalSeconds = config.rounds * config.workSeconds
    return totalSeconds % 60 === 0 ? `${totalSeconds / 60} min` : `${config.rounds}×${config.workSeconds}s`
  }
  // NEVER SAY IT TWICE. Some protocols are NAMED after their numbers — the
  // "40/20" chip beside "8×40/20" reads as a stutter — so when the label
  // already carries the work and rest, the suffix carries what the label
  // cannot: how many rounds of it. Read from the label rather than from a
  // list of which presets are numeric, so a new one behaves correctly by
  // itself. Found on a real screen, 13 Sep 2026.
  if (label && label.includes(`${config.workSeconds}/${config.restSeconds}`)) {
    return `${config.rounds} rds`
  }
  // MINUTES ONLY WHEN MINUTES ARE HOW IT IS SAID, and the threshold is two of
  // them, not one. A boxing round is three minutes, not 180 seconds — but the
  // minute form states the WORK alone, so a one-minute round with thirty
  // seconds off rendered as "6×1 min" and the rest vanished off the chip.
  // Read off a real screen, 13 Sep 2026; every check passed while it was
  // wrong, because none of them looked at a 60-second interval with a rest.
  const unit = (s: number) => (s >= 60 && s % 60 === 0 ? `${s / 60} min` : `${s}s`)
  return config.workSeconds >= 120
    ? `${config.rounds}×${unit(config.workSeconds)}`
    : `${config.rounds}×${config.workSeconds}/${config.restSeconds}`
}

export function describeRoundPreset(p: RoundPreset): string {
  // A REST THAT NEVER RUNS IS NOT NAMED (QA round 2, 8 Nov 2026): rest only ever falls between rounds, so one round, or
  // no rest, read "1 × 10s / 10s" on Tools' last-round line — the logged block already says "1 × 10s" (T14).
  const restRuns = p.config.rounds > 1 && p.config.restSeconds > 0
  return roundStyleOf(p.config) === 'emom'
    ? `${p.config.rounds} × every ${p.config.workSeconds}s`
    : restRuns ? `${p.config.rounds} × ${p.config.workSeconds}s / ${p.config.restSeconds}s` : `${p.config.rounds} × ${p.config.workSeconds}s`
}

// ---------------------------------------------------------------------------
// WHAT TO CALL AN INTERVAL — the only thing `style` decides.
//
// Kept here rather than in RoundField so the wording can be driven by a gate
// and so the dock's one-line summary and the full-screen field cannot drift
// into calling the same interval two different things.
// ---------------------------------------------------------------------------

/** The `?? 'intervals'` rule, in one place. */
export function roundStyleOf(config: RoundConfig): 'intervals' | 'emom' | 'amrap' | 'fortime' {
  return config.style === 'emom' || config.style === 'amrap' || config.style === 'fortime' ? config.style : 'intervals'
}

/**
 * AMRAP AND FOR TIME ARE ONE BLOCK ON THE CLOCK (circuit scoring, 19 Dec 2026): rounds 1, work = the AMRAP's minutes or
 * the For Time cap, rest 0. The engine's arithmetic needs nothing new (the EMOM lesson of 12 Sep 2026); only the words
 * and the clock's direction differ: an AMRAP counts down with a rounds tally, a For Time counts UP to its cap.
 */
export function isScoredBlock(config: RoundConfig): boolean {
  const s = roundStyleOf(config)
  return s === 'amrap' || s === 'fortime'
}

// ---------------------------------------------------------------------------
// WHAT TO DO NOW (the audit of 22 Dec 2026): five moves at 40 seconds each ran as "Round 1 of 15" with no move named, so
// he had to remember the order out of breath; an AMRAP and a For Time said "Round 1 of 1". ONE reading of the round for
// the card and the full screen: the move being done, the one coming, where he is in whole rounds, and the list.
// ---------------------------------------------------------------------------
export interface TimerMove { name: string; target: string | null }

/** Which station the n-th interval of the session is (0-based), or -1 when the round names none. */
function stationIndexAt(config: RoundConfig, interval: number): number {
  const n = config.stations?.length ?? 0
  if (n === 0 || interval < 1) return -1
  return config.stationOrder ? config.stationOrder[interval - 1] ?? -1 : (interval - 1) % n
}

function moveAt(config: RoundConfig, interval: number): TimerMove | null {
  const k = stationIndexAt(config, interval)
  const name = config.stations?.[k]
  return name ? { name, target: config.targets?.[k] ?? null } : null
}

/** The moves of a circuit in order, each with its target ("12 reps"); empty for every other round. */
export function roundMoves(config: RoundConfig): TimerMove[] {
  return (config.stations ?? []).map((name, k) => ({ name, target: config.targets?.[k] ?? null }))
}

export interface RoundNow {
  /** The move being done now (work only). Null for an AMRAP and a For Time: the whole list is the round. */
  move: TimerMove | null
  /** The move coming: in the get-ready count and in a rest, and through a minute or an interval with no rest after it. */
  next: TimerMove | null
  /** "Round 1 of 3 · move 2 of 5", or null where the round names no moves. */
  place: string | null
  /** An AMRAP's or a For Time's rounds, big: "4 rounds", "2 of 4 rounds". Null for every other round. */
  count: string | null
}

const roundsWord = (n: number) => `${n} ${n === 1 ? 'round' : 'rounds'}`

export function roundNow(config: RoundConfig, phase: 'ready' | 'work' | 'rest' | 'done', blockRound: number, tally: number): RoundNow {
  const style = roundStyleOf(config)
  if (style === 'amrap') return { move: null, next: null, place: null, count: roundsWord(tally) }
  if (style === 'fortime') return { move: null, next: null, place: null, count: config.roundsTarget ? `${tally} of ${roundsWord(config.roundsTarget)}` : null }
  const here = sessionRoundNumber(config, blockRound)
  const total = sessionTotalRounds(config)
  const stations = config.stations?.length ?? 0
  if (stations === 0 || phase === 'done') return { move: null, next: null, place: null, count: null }
  // The interval on screen: the one being done, or in the get-ready count and a rest the one coming.
  const shown = phase === 'ready' ? sessionRoundNumber(config, 1) : phase === 'rest' ? Math.min(here + 1, total) : here
  const k = stationIndexAt(config, shown)
  // Whole rounds of the circuit: how many times this move has come round.
  let round = 0
  for (let i = 1; i <= shown; i++) if (stationIndexAt(config, i) === k) round++
  const of = Math.max(round, Math.ceil(total / stations))
  const noun = intervalNoun(config)
  const place = style === 'emom' ? `${noun[0].toUpperCase()}${noun.slice(1)} ${shown} of ${total}`
    : stations === 1 ? `Round ${shown} of ${total}` : `Round ${round} of ${of} · move ${k + 1} of ${stations}`
  const noRest = config.restSeconds <= 0
  return {
    move: phase === 'work' ? moveAt(config, here) : null,
    next: phase === 'work' ? (noRest && here < total ? moveAt(config, here + 1) : null) : moveAt(config, shown),
    place, count: null,
  }
}

/** "m:ss" of a count of seconds (For Time's clock and score). */
function clockOf(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * "Minute" only when it really is one. A 90-second EMOM is a common
 * prescription and calling its intervals minutes would be a small, confident
 * lie of exactly the kind the tile that started this was telling.
 */
export function intervalNoun(config: RoundConfig): 'minute' | 'interval' | 'round' {
  if (roundStyleOf(config) !== 'emom') return 'round'
  return config.workSeconds === 60 ? 'minute' : 'interval'
}

/** "Round 3 of 10" / "Minute 3 of 10" — the headline over the clock. */
export function roundHeadline(config: RoundConfig, currentRound: number): string {
  if (roundStyleOf(config) === 'amrap') return 'AMRAP'
  if (roundStyleOf(config) === 'fortime') return 'For time'
  // A CIRCUIT COUNTS WHOLE ROUNDS: "Round 1 of 3" for three rounds of five moves, never "1 of 15".
  if (roundStyleOf(config) === 'intervals' && (config.stations?.length ?? 0) > 1) return (roundNow(config, 'work', currentRound, 0).place ?? '').split(' · ')[0]
  const noun = intervalNoun(config)
  return `${noun[0].toUpperCase()}${noun.slice(1)} ${sessionRoundNumber(config, currentRound)} of ${sessionTotalRounds(config)}`
}

/** "10 of 10 minutes done" — the same noun, at the end. */
export function roundDoneLabel(config: RoundConfig): string {
  if (roundStyleOf(config) === 'amrap') return "Time's up"
  if (roundStyleOf(config) === 'fortime') return 'Time cap reached'
  const total = sessionTotalRounds(config)
  // A circuit's whole rounds, never its intervals ("15 of 15 rounds" for three rounds of five moves).
  const stations = roundStyleOf(config) === 'emom' ? 1 : Math.max(1, config.stations?.length ?? 1)
  const whole = Math.max(1, Math.round(total / stations))
  return `${whole} of ${whole} ${intervalNoun(config)}${whole === 1 && stations > 1 ? '' : 's'} done`
}

/**
 * The line under the clock. EMOM has no rest to promise, so it says what
 * actually happens next instead — the same rule the interval version already
 * follows on its final round, where "20s rest next" was untrue.
 */
export function roundSubline(config: RoundConfig, phase: 'ready' | 'work' | 'rest' | 'done', round: number): string {
  const noun = intervalNoun(config)
  const Noun = `${noun[0].toUpperCase()}${noun.slice(1)}`
  // COUNTED IN THE SESSION, not in the block. After a protocol switch the
  // block restarts at 1 and the person has not — telling someone mid-session
  // that they are on round 1 of 5 is the exact defect the carry exists for.
  const total = sessionTotalRounds(config)
  const here = sessionRoundNumber(config, round)
  // AMRAP and For Time say what to do, not a round count (circuit scoring, 19 Dec 2026).
  if (roundStyleOf(config) === 'amrap') {
    if (phase === 'ready') return 'As many rounds as you can. Tap anywhere to start now.'
    if (phase === 'done') return 'Log your rounds.'
    return 'Tap +1 round as you finish each.'
  }
  if (roundStyleOf(config) === 'fortime') {
    if (phase === 'ready') return `Cap ${clockOf(config.workSeconds)}. Tap anywhere to start now.`
    if (phase === 'done') return 'Log your rounds.'
    return `Tap Done when you finish. Cap ${clockOf(config.workSeconds)}.`
  }
  // A CIRCUIT'S MOVES ARE NAMED BY roundNow, big; the line under the clock says only what the clock will do.
  if ((config.stations?.length ?? 0) > 0) {
    if (phase === 'ready') return 'Tap anywhere to start now.'
    if (phase === 'done') return 'Save your score.'
    if (phase === 'rest') return 'Starts when this hits zero.'
    if (round >= config.rounds) return `Last ${noun === 'round' ? 'one' : noun}. Finish this and you’re done.`
    return config.restSeconds > 0 ? `${config.restSeconds}s rest next.` : `The next ${noun === 'round' ? 'move' : noun} starts as this hits zero.`
  }
  if (phase === 'ready') return `${Noun} ${sessionRoundNumber(config, 1)} of ${total} starts in a moment. Tap anywhere to start now.`
  if (phase === 'done') return total === 1 ? `${Noun} done — nice.` : `All ${total} ${noun}s done — nice.`
  if (phase === 'work') {
    if (round >= config.rounds) return `Last ${noun} — finish this one and you’re done.`
    return roundStyleOf(config) === 'emom'
      // NO REST TO NAME. The next interval starts the moment this one ends —
      // that IS the protocol, and promising a rest here would invent one.
      ? `${Noun} ${here} of ${total} — the next one starts as this hits zero.`
      : `${Noun} ${here} of ${total} — ${config.restSeconds}s rest next.`
  }
  return `${Noun} ${Math.min(here + 1, total)} of ${total} starts when this hits zero.`
}

// ---------------------------------------------------------------------------
// WHAT A FINISHED ROUND IS, AS A THING TO LOG.
//
// Ashley, 12 Sep 2026, from the live app: "I started a round timer and did 3
// rounds 120s each with 30s rest. When I finished, the app asked me if i
// wanted to log the workout. I logged it but it doesn't show anywhere on the
// app and the coach has no knowledge of it."
//
// IT NEVER LOGGED ANYTHING. The finished field's button said "Log session"
// and its handler called timers.reset() and changed the tab — nothing was
// written, and the reset destroyed the round on the way out, so by the time
// she arrived on the Exercise tab the app no longer knew what she had done.
// Its own comment claimed "A REAL ACTION, not a decoration ... a button that
// only dismissed itself would be lying about what it does". Navigating away
// IS dismissing itself, with extra steps.
//
// A round is CONDITIONING, not sets and reps, so it belongs in the cardio log
// — which the week strip already counts as work done, the streak already
// reads, and the coach already receives as cardio_log_history. One honest
// write lands in all three.
//
// THE COUNTDOWN IS NOT TRAINING, so it is not in the duration: the figure is
// the schedule the person actually worked, rounds x work + (rounds-1) x rest,
// which is totalRoundSeconds minus the lead-in. Same no-trailing-rest rule as
// everywhere else in this file.
//
// WHAT THIS DELIBERATELY DOES NOT INVENT: how hard it was. saveCardioLog
// requires an RPE and this module has no way to know one, so the caller asks
// — the same question AddUnplannedWork already asks for any other unplanned
// conditioning. A default effort would be a number the app made up about her
// training, which is the class of thing this codebase keeps finding and
// removing.
// ---------------------------------------------------------------------------
/**
 * The shape of one timer block in the words a person would write it down in:
 * "5 × 3 min", "3 × 30s", "5 × 15s, 45s rest", "10 × every 1 min". It is the
 * note on the block's log, and the only place the exact seconds survive, since
 * a cardio log keeps whole minutes (Ashley's circuit, 8 Oct 2026: 3 × 30s of
 * push-ups is "2 min" in the minutes column and "3 × 30s" here).
 */
export function blockShape(config: RoundConfig): string {
  const unit = (s: number) => (s >= 60 && s % 60 === 0 ? `${s / 60} min` : `${s}s`)
  const moves = config.stations?.length ?? 0
  if (roundStyleOf(config) === 'emom') return moves > 0 && config.workSeconds === 60 ? `EMOM ${config.rounds} min` : `${config.rounds} × every ${unit(config.workSeconds)}`
  // A CIRCUIT IN WHOLE ROUNDS: "3 rounds of 5 moves, 40s on, 20s off", never "15 × 40s".
  if (roundStyleOf(config) === 'intervals' && moves > 1) {
    const whole = Math.max(1, Math.round(config.rounds / moves))
    return `${whole} ${whole === 1 ? 'round' : 'rounds'} of ${moves} moves, ${unit(config.workSeconds)} on${config.restSeconds > 0 ? `, ${unit(config.restSeconds)} off` : ''}`
  }
  if (roundStyleOf(config) === 'amrap') return `AMRAP ${unit(config.workSeconds)}`
  if (roundStyleOf(config) === 'fortime') return `For time, ${unit(config.workSeconds)} cap`
  // NO REST NAMED FOR ONE ROUND (whole-app QA walk, 7 Nov 2026): rest only ever runs BETWEEN rounds (the totals above),
  // so "1 × 10s, 10s rest" described a rest that never happens.
  return `${config.rounds} × ${unit(config.workSeconds)}${config.restSeconds > 0 && config.rounds > 1 ? `, ${unit(config.restSeconds)} rest` : ''}`
}

export interface RoundLogSummary {
  /** What to call it in the log — the noun a person would use. */
  activityName: string
  /** Whole minutes of work+rest, countdown excluded. At least 1. */
  durationMinutes: number
  /** "3 rounds · 120s work / 30s rest" — the detail line, for the note. */
  detail: string
  /** Set only when the round was ended before its last round: the rounds counted, of the session's total. */
  endedEarly?: { done: number; of: number }
  /** AN AMRAP OR A FOR TIME (circuit scoring): the seconds run and the rounds tally, read into the score at the end. */
  scored?: { elapsedSeconds: number; tally: number }
}

// ---------------------------------------------------------------------------
// ENDING A ROUND EARLY AND LOGGING WHAT WAS DONE (his report 11 Dec 2026, paused in the rest after round 4 of 5: "There's
// no way to end and log a workout on a round timer if all rounds haven't been completed." The lead's UX, CSCS mine).
//
// ROUNDS DONE are the work intervals finished. A work interval cut short counts only if at least HALF its work time
// was done: past half the stimulus of that interval was largely delivered, under half it was a start, not a round.
// MINUTES are the time actually run: the elapsed figure on the round's own anchor, which a pause already leaves out
// (pauseRound banks it, resumeRound re-anchors), with the countdown taken off. Zero rounds done means nothing to log.
// ---------------------------------------------------------------------------


/**
 * Rounds of the SESSION done, and seconds actually run, at `elapsedMs` from the round's anchor (countdown included in
 * the elapsed, as useTimers measures it; pauses already excluded). The half-interval rule is here and nowhere else.
 */
export function roundsDoneAt(config: RoundConfig, elapsedMs: number): { rounds: number; seconds: number } {
  const workMs = config.workSeconds * 1000
  const cycleMs = workMs + config.restSeconds * 1000
  const blockMs = config.rounds * workMs + Math.max(0, config.rounds - 1) * config.restSeconds * 1000
  const run = Math.min(blockMs, Math.max(0, elapsedMs - leadInMsOf(config)))
  let rounds = 0
  if (workMs > 0 && cycleMs > 0) {
    const full = Math.floor(run / cycleMs)
    const into = run - full * cycleMs
    rounds = Math.min(config.rounds, full + (into * 2 >= workMs ? 1 : 0))
  }
  return { rounds: (config.carried?.rounds ?? 0) + rounds, seconds: (config.carried?.seconds ?? 0) + run / 1000 }
}

/**
 * THE LOG OF A ROUND ENDED BEFORE ITS LAST ROUND, or null when no round counts yet (the button is not offered) or the
 * round is already complete (its own Log session covers that). "4 of 5 rounds · 5 × 3 min, 1 min rest".
 */
export function roundEndedEarlySummary(config: RoundConfig, elapsedMs: number): RoundLogSummary | null {
  const total = sessionTotalRounds(config)
  const { rounds, seconds } = roundsDoneAt(config, elapsedMs)
  if (rounds < 1) return null
  if (elapsedMs >= totalRoundSeconds(config) * 1000) return null
  const full = roundLogSummary(config)
  return {
    activityName: full.activityName,
    durationMinutes: Math.max(1, Math.round(seconds / 60)),
    detail: `${roundsOfLine(rounds, total)} · ${config.carried && config.carried.rounds > 0 ? `first ${config.carried.rounds}, then ` : ''}${blockShape(config)}`,
    endedEarly: { done: rounds, of: total },
  }
}

/** What Log session (or the watch's log) writes for the round at `elapsedMs`: the whole round when it finished, else what was done. */
export function roundLogAt(config: RoundConfig, elapsedMs: number, tally = 0): RoundLogSummary | null {
  // An AMRAP's or a For Time's own reading: the seconds run and the rounds he tapped.
  if (isScoredBlock(config)) return scoredLogSummary(config, { elapsedSeconds: Math.min(config.workSeconds, Math.max(0, Math.round((elapsedMs - leadInMsOf(config)) / 1000))), tally })
  if (elapsedMs >= totalRoundSeconds(config) * 1000) return roundLogSummary(config)
  return roundEndedEarlySummary(config, elapsedMs)
}

export function roundLogSummary(config: RoundConfig): RoundLogSummary {
  const emom = roundStyleOf(config) === 'emom'
  // THE WHOLE SESSION, INCLUDING WHAT CAME BEFORE A SWITCH. Eight rounds
  // happened; a log reading five because the protocol changed at round four
  // would be the app disbelieving her — the same defect this function's own
  // header was written about, in a new place.
  const carried = config.carried
  const blockSeconds = config.rounds * config.workSeconds
    + Math.max(0, config.rounds - 1) * config.restSeconds
  // The rest that joined the two blocks belongs to the session too: the
  // carried figure counts full work+rest cycles, so nothing is double-counted.
  const workedSeconds = (carried?.seconds ?? 0) + blockSeconds
  const detail = blockShape(config)
  return {
    activityName: emom ? 'EMOM' : roundStyleOf(config) === 'amrap' ? 'AMRAP' : roundStyleOf(config) === 'fortime' ? 'For time' : 'Intervals',
    // Rounded, never floored to zero: a 40-second round is still a thing that
    // happened, and a log reading "0 min" would be the app disbelieving her.
    durationMinutes: Math.max(1, Math.round(workedSeconds / 60)),
    detail: carried && carried.rounds > 0
      ? `${sessionTotalRounds(config)} rounds · first ${carried.rounds}, then ${detail}`
      : detail,
  }
}

// ---------------------------------------------------------------------------
// THE COACH SUGGESTED INTERVALS: ONE TAP STARTS THEM (his request, 16 Nov 2026, after "Skipping rope is a great pick
// for 10 minutes! Try 30 seconds of jumping followed by 30 seconds of rest for 10 rounds" left him to set the same
// numbers in Tools by hand). The APP reads the reply and draws the button, the way the video button is the app's: the
// coach never writes a control. Read only when all three numbers are there, work, rest and rounds, never guessed.
// ---------------------------------------------------------------------------
/** "30 seconds of jumping followed by 30 seconds of rest for 10 rounds", "10 rounds of 40s on / 20s off", "8 × 20s on, 10s rest". Null when any of the three is missing, or the numbers are not a sensible round timer. The reader lives in round-reader.ts, zero imports, so the coach's server reads replies with the same code (3 Dec 2026). */
export function parseIntervalSuggestion(text: string | null | undefined): RoundConfig | null {
  const c = readRoundSuggestion(text)
  return c ? { rounds: c.rounds, workSeconds: c.workSeconds, restSeconds: c.restSeconds } : null
}
export { isSensibleRoundConfig }

/**
 * WHICH TIMER THE COACH SUGGESTED (his request, 16 Nov 2026: "It could suggest a round timer, a normal lap timer, or
 * just a stopwatch ... the app should be able to give a button to start it from there"). Read off the coach's own
 * words, most specific first: a round needs its three numbers (parseIntervalSuggestion); the lap timer and the
 * stopwatch need to be NAMED, or asked for in the words a coach uses for them ("time each lap", "for time", "time
 * how long"). Anything vaguer gets no button: a stray "lap of the park" or "rest 90 seconds" is not a timer.
 */
export type TimerSuggestion =
  | { kind: 'round'; config: RoundConfig }
  | { kind: 'countdown'; seconds: number }
  | { kind: 'lap' }
  | { kind: 'stopwatch' }

export function parseTimerSuggestion(text: string | null | undefined): TimerSuggestion | null {
  if (!text) return null
  const config = parseIntervalSuggestion(text)
  if (config) return { kind: 'round', config }
  // A TIMER WITH A LENGTH IS A COUNTDOWN (his live report, 4 Dec 2026: "Starting a 40-second timer ..." drew "Start the
  // stopwatch"). Narrowed on the lead's second review: only a sentence that OFFERS a timer of a length, the length attached
  // to the word ("a 40-second timer", "a 90 second countdown", "a countdown of 2 minutes"), never a time of day ("at",
  // am/pm, tonight). A round prescription in the same message has already won above. The stopwatch counts UP, no length.
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    if (/\b(?:at|tonight|tomorrow)\b|\d\s*(?:am|pm)\b/i.test(sentence)) continue
    const seconds = countdownOffered(sentence)
    if (seconds != null) return { kind: 'countdown', seconds }
  }
  if (/\blap[- ]?timer\b|\btime (?:each|every|your) (?:lap|length|split)s?\b/i.test(text)) return { kind: 'lap' }
  if (/\bstop[- ]?watch\b|\btime (?:how long|yourself)\b|\bfor time\b/i.test(text)) return { kind: 'stopwatch' }
  return null
}

/**
 * THE CLOCK OF A SCORED BLOCK (circuit scoring, 19 Dec 2026): a For Time counts UP from 0:00 to its cap (the time IS the
 * score), every other round counts down. `remainingMs` is the phase's time left, as the engine derives it.
 */
export function scoredClockMs(config: RoundConfig, phase: 'idle' | 'ready' | 'work' | 'rest' | 'done', remainingMs: number): number {
  if (roundStyleOf(config) !== 'fortime' || phase === 'ready') return remainingMs
  const cap = config.workSeconds * 1000
  if (phase === 'idle') return 0
  if (phase === 'done') return cap
  return Math.max(0, Math.min(cap, cap - remainingMs))
}

/** What an AMRAP or a For Time hands to the log: the round's own summary with the time run and the tally. */
export function scoredLogSummary(config: RoundConfig, s: { elapsedSeconds: number; tally: number }): RoundLogSummary {
  return { ...roundLogSummary(config), durationMinutes: Math.max(1, Math.round(s.elapsedSeconds / 60)), scored: s }
}

/** What a round that ran to its end hands to the log, its tally with it where it has one. */
export function finishedLogSummary(config: RoundConfig, tally: number): RoundLogSummary {
  return isScoredBlock(config) ? scoredLogSummary(config, { elapsedSeconds: config.workSeconds, tally }) : roundLogSummary(config)
}
