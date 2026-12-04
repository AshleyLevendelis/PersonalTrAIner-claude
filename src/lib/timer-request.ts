// ---------------------------------------------------------------------------
// "START A 40S TIMER" IS THE APP'S (his live report, 4 Dec 2026, 07:27, mid-session). He typed "Start a 40s timer" and
// the coach replied "Starting a 40-second timer for you now. The stopwatch will run for 40 seconds ..." with a button
// "Start the stopwatch": it started nothing, claimed it had, and offered a stopwatch for a 40-second countdown.
//
// Three readers; the one import is the round reader, itself zero-import (the coach's server reads replies with the same words):
//   1. parseTimerRequest: a plain ask to start a timer ("start a 40s timer", "set a 2 minute timer", "countdown 90
//      seconds", "rest timer 60s", "start the stopwatch") is answered by the APP before the coach, like "open the plate
//      calculator" (open-request.ts): the countdown starts at that length on Tools, and the chat keeps a line with a
//      button to open it again. A bare "start a timer" opens the timers.
//   2. countdownOffered: a coach sentence offering a timer of a length ("a 40-second timer"), for the reply's button.
//   3. timerLineInReply: the app's own line read back after a reload, so its button comes back.
// ---------------------------------------------------------------------------

import { readRoundSuggestion } from './round-reader'

export type TimerRequest =
  | { kind: 'countdown'; seconds: number }
  | { kind: 'round'; rounds: number; workSeconds: number; restSeconds: number }
  | { kind: 'stopwatch' }
  | { kind: 'lap' }
  | { kind: 'open' }

const MIN_S = 5
const MAX_S = 3600

/**
 * A LENGTH, in seconds: "40s", "40 sec", "40-second", "90 seconds", "2 min", "2 minutes", "1.5 minute" (90), "1 minute 30"
 * (90), "1:30" (90). "m" alone is never minutes (a metre, a mark); a clock time is not a length (the reply reader skips a
 * sentence with "at", am/pm or "tonight"). Null when none, or outside 5 seconds to an hour.
 */
const LENGTH = String.raw`(?:(\d{1,2}):([0-5]\d)|(\d{1,2}(?:\.\d+)?)\s*-?\s*(?:minutes?|mins?)(?:\s+(?:and\s+)?(\d{1,2})(?:\s*-?\s*(?:seconds?|secs?|s))?)?|(\d{1,4})\s*-?\s*(?:seconds?|secs?|s))`
function secondsOf(m: RegExpExecArray, at: number): number | null {
  let s: number | null = null
  if (m[at] != null) s = Number(m[at]) * 60 + Number(m[at + 1])
  else if (m[at + 2] != null) s = Math.round(Number(m[at + 2]) * 60) + (m[at + 3] != null ? Number(m[at + 3]) : 0)
  else if (m[at + 4] != null) s = Number(m[at + 4])
  return s != null && s >= MIN_S && s <= MAX_S ? s : null
}

/** A countdown a coach sentence offers: the length ATTACHED to the timer ("a 40-second timer", "a countdown of 90 seconds"). */
const ATTACHED = new RegExp(String.raw`\b${LENGTH}\s*-?\s*(?:rest\s+)?(?:timer|countdown)\b|\b(?:timer|countdown)\s+(?:of|for)\s+${LENGTH}`, 'i')
export function countdownOffered(sentence: string): number | null {
  const m = ATTACHED.exec(sentence)
  if (!m) return null
  return secondsOf(m, m[1] != null || m[3] != null || m[5] != null ? 1 : 6)
}

/**
 * THE WHOLE MESSAGE IS A BARE COMMAND, OR IT IS THE COACH'S (the lead's second review, 4 Dec 2026: "do i stop the timer
 * if i get chest pain" and "rest timer was 60s too short" were taken for asks). Trimmed, case-folded, with an optional
 * please / thanks and emoji around it, the message must be exactly one of:
 *   (start|set|run) [me] [a|an] <length> (timer|countdown)      "Start a 40s timer", "set a 2 minute timer"
 *   countdown <length>                                          "countdown 90 seconds"
 *   start [the] (stopwatch|lap timer)
 *   start a timer | open the timer(s)                           opens the timers
 * WIDENED NARROWLY (AI testers, 4 Dec 2026: "start a 90 second rest timer" reached the coach for all five personas, and
 * the coach said "starting that now" with no timer running):
 *   (start|set|run) [me] [a|an] <length> rest (timer|countdown)  "start a 90 second rest timer"
 *   (start|set|run) [me] [a|an] [rest] timer for <length>        "set a rest timer for 2 minutes"
 *   time my <one to four words>(,| for) <length>                "time my side plank, 40 seconds"
 * No question, no "do/can I", no second clause, no "?": anything else goes to the coach untouched.
 */
const POLITE = /^(?:(?:please|pls|plz|thanks|thank you|cheers|ta)[,!.\s]+)+|(?:[,!.\s]+(?:please|pls|plz|thanks|thank you|cheers|ta))+$/g
const COUNTDOWN_CMD = new RegExp(String.raw`^(?:(?:start|set|run)(?: me)?(?: an?)? ${LENGTH}\s*-?\s*(?:rest )?(?:timer|countdown)|countdown ${LENGTH}|(?:start|set|run)(?: me)?(?: an?)?(?: rest)? timer for ${LENGTH}|time my [a-z'-]+(?: [a-z'-]+){0,3}(?:,| for) ${LENGTH})$`)
/** Which LENGTH in the pattern matched (each carries five groups). */
function secondsOfAny(m: RegExpExecArray): number | null {
  for (let at = 1; at < m.length; at += 5) {
    if ([0, 1, 2, 3, 4].some(k => m[at + k] != null)) return secondsOf(m, at)
  }
  return null
}
export function parseTimerRequest(text: string): TimerRequest | null {
  const t = (text ?? '').trim().toLowerCase().replace(/[’]/g, "'").replace(/\p{Extended_Pictographic}|\u{FE0F}/gu, '').trim()
    .replace(POLITE, '').replace(/[.!]+$/, '').trim()
  // No separate "?" rule: every pattern below is anchored to the whole message, so a "?" anywhere fails all of them.
  if (!t) return null
  const m = COUNTDOWN_CMD.exec(t)
  if (m) {
    const seconds = secondsOfAny(m)
    return seconds != null ? { kind: 'countdown', seconds } : null
  }
  // A ROUND TIMER ASKED FOR NOW (AI testers, 4 Dec 2026: "set up 5 rounds of 3 minutes with 1 minute rest for shadow
  // boxing" became a 19-minute cardio session on the plan). A verb, then rounds, work and rest the round reader takes
  // whole, then at most "for <one to three words>": nothing else, so a plan for a day or a clause still goes to the coach.
  const r = t.includes('?') ? null : /^(?:set up|set me up|start|run|give me)(?: me)? (\d[^;]*?)(?: for [a-z'-]+(?: [a-z'-]+){0,2})?$/.exec(t)
  if (r && !/\b(?:and|then|tomorrow|tonight|today|at|every|each|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(r[1])) {
    const c = readRoundSuggestion(r[1])
    if (c) return { kind: 'round', rounds: c.rounds, workSeconds: c.workSeconds, restSeconds: c.restSeconds }
  }
  if (/^start (?:the )?(?:stop ?watch)$/.test(t)) return { kind: 'stopwatch' }
  if (/^start (?:the )?lap timer$/.test(t)) return { kind: 'lap' }
  if (/^(?:start a timer|open (?:the )?timers?)$/.test(t)) return { kind: 'open' }
  return null
}

/** "40s", "1 min 30s", "2 min": how a length is said on the line and the buttons. */
export function lengthLabel(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (m === 0) return `${s}s`
  return s === 0 ? `${m} min` : `${m} min ${s}s`
}

/** The app's own line when it starts a timer from the chat. */
export function timerStartedLine(req: TimerRequest): string {
  if (req.kind === 'countdown') return `Started a ${lengthLabel(req.seconds)} countdown.`
  if (req.kind === 'round') return `Started ${req.rounds} rounds: ${lengthLabel(req.workSeconds)} work, ${lengthLabel(req.restSeconds)} rest.`
  if (req.kind === 'stopwatch') return 'Started the stopwatch.'
  if (req.kind === 'lap') return 'Started the lap timer.'
  return 'Opened the timers.'
}

/** SOMETHING IS ALREADY RUNNING: a countdown, stopwatch, lap timer or round is never replaced (the lead's second review:
 * a timer ask wiped a running, tagged jog countdown). The app starts nothing and says so; its button opens it. */
export type LiveTimer = 'countdown' | 'stopwatch' | 'lap timer' | 'round'
export function timerRunningLine(live: LiveTimer): string {
  return `A ${live} is running · Open it`
}

/** The line read back (after a reload), so its "Open the timer" button comes back with it. */
export function timerLineInReply(content: string): boolean {
  return /^(?:(?:Started a (?:\d+ min(?: \d+s)?|\d+s) countdown|Started \d+ rounds: (?:\d+ min(?: \d+s)?|\d+s) work, (?:\d+ min(?: \d+s)?|\d+s) rest|Started the stopwatch|Started the lap timer|Opened the timers)\.|A (?:countdown|stopwatch|lap timer|round) is running · Open it)$/.test((content ?? '').trim())
}
