// ---------------------------------------------------------------------------
// ONE TURN, ONE CLOCK: every model call in a turn has its own time limit, and the turn as a whole finishes inside
// the phone's 45 seconds (the lead's ask, 29 Nov 2026, after the setup coach twice took over 45 seconds on the test
// database and the phone fell back to its standard words).
//
// What the code did (traced, not run live): a setup turn makes up to four model calls one after another, none with a
// limit of its own, so one stalled call could eat the phone's whole 45 seconds and nothing said which one it was.
//
// Each call made through `call` gets the smaller of PER_CALL_MS and what is left of the turn's budget. A call that
// would start with less than MIN_CALL_MS left is not made at all; the caller takes its deterministic fallback, which
// is instant. Every call's label, time and outcome is kept, and `summary()` is one line for the function's log, so a
// slow turn says which leg was slow.
// ---------------------------------------------------------------------------

/** The phone gives up at 45 s (ConversationalOnboarding.tsx). The server's turn ends well before it. */
export const TURN_BUDGET_MS = 36_000
/** No single model call may take more than this. Two slow legs still leave room for the fallback. */
export const PER_CALL_MS = 18_000
/** Not worth starting a call with less than this left: it would only time out. */
export const MIN_CALL_MS = 3_000
/** A turn slower than this is logged as a warning, with every leg's time. */
export const SLOW_TURN_MS = 15_000

export interface LegTiming {
  label: string
  ms: number
  outcome: string
}

export interface TurnClock {
  /** fetch with this leg's own limit. Throws `TurnBudgetSpent` when too little of the turn is left to start it. */
  call: (label: string, url: string, init: RequestInit) => Promise<Response>
  /** Time something that is not a model call (the spend cap), under the same log line. */
  time: <T>(label: string, work: () => Promise<T>) => Promise<T>
  legs: () => LegTiming[]
  elapsed: () => number
  summary: () => string
  /** Logs the summary: a warning when the turn was slow, else a plain line. */
  report: () => void
}

export class TurnBudgetSpent extends Error {
  constructor(label: string, leftMs: number) {
    super(`${label} not started: ${Math.max(0, Math.round(leftMs))} ms of the turn left`)
    this.name = 'TurnBudgetSpent'
  }
}

export function startTurnClock(opts: {
  fn: string
  budgetMs?: number
  perCallMs?: number
  minCallMs?: number
  now?: () => number
  fetchImpl?: typeof fetch
  log?: (line: string) => void
  warn?: (line: string) => void
} ): TurnClock {
  const now = opts.now ?? (() => Date.now())
  const budget = opts.budgetMs ?? TURN_BUDGET_MS
  const perCall = opts.perCallMs ?? PER_CALL_MS
  const minCall = opts.minCallMs ?? MIN_CALL_MS
  const doFetch = opts.fetchImpl ?? fetch
  const started = now()
  const legs: LegTiming[] = []

  const time = async <T>(label: string, work: () => Promise<T>): Promise<T> => {
    const t0 = now()
    try {
      const out = await work()
      legs.push({ label, ms: now() - t0, outcome: 'ok' })
      return out
    } catch (e) {
      legs.push({ label, ms: now() - t0, outcome: e instanceof Error ? e.name : 'error' })
      throw e
    }
  }

  const call = async (label: string, url: string, init: RequestInit): Promise<Response> => {
    const left = budget - (now() - started)
    if (left < minCall) {
      legs.push({ label, ms: 0, outcome: 'skipped: turn budget spent' })
      throw new TurnBudgetSpent(label, left)
    }
    const limit = Math.min(perCall, left)
    const t0 = now()
    try {
      const res = await doFetch(url, { ...init, signal: AbortSignal.timeout(limit) })
      legs.push({ label, ms: now() - t0, outcome: `HTTP ${res.status}` })
      return res
    } catch (e) {
      const name = e instanceof Error ? e.name : 'error'
      legs.push({ label, ms: now() - t0, outcome: name === 'TimeoutError' || name === 'AbortError' ? `timed out at ${limit} ms` : name })
      throw e
    }
  }

  const summary = () =>
    `${opts.fn} turn ${now() - started} ms: ` + (legs.length ? legs.map(l => `${l.label} ${l.ms} ms (${l.outcome})`).join(', ') : 'no legs')

  return {
    call,
    time,
    legs: () => legs.slice(),
    elapsed: () => now() - started,
    summary,
    report: () => {
      const line = summary()
      if (now() - started >= SLOW_TURN_MS) (opts.warn ?? console.warn)(`SLOW ${line}`)
      else (opts.log ?? console.log)(line)
    },
  }
}
