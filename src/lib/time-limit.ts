// ---------------------------------------------------------------------------
// A READ OR WRITE IN FRONT OF AN END NEVER HOLDS THE END (his report 13 Dec 2026: "when you don't have an internet
// connection, you can't end your workout"). On a connection that is up but answers nothing, a request neither succeeds
// nor fails, and Finish, the cardio End card and the watch's End waited on it for ever. Each such call is given a time
// limit; past it the caller takes its own "could not ask" road (the phone's copy, a retry later), exactly as it does
// when the request fails. A late answer is ignored by the caller, never applied twice.
// ---------------------------------------------------------------------------

/** How long a request in front of an End may take before the phone carries on without it. */
export const END_PATH_LIMIT_MS = 8_000

/** The limit ran out: the request may still land later (a write) or answer late (a read, ignored). */
export class TimedOut extends Error {}

/** Settles with the promise, or rejects with a TimedOut error after `ms`. Never leaves a timer running. */
export function withinTime<T>(p: PromiseLike<T>, ms: number = END_PATH_LIMIT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new TimedOut(`timed out after ${ms} ms`)), Math.max(0, ms))
    Promise.resolve(p).then(v => { clearTimeout(t); resolve(v) }, e => { clearTimeout(t); reject(e) })
  })
}

/** A limit for several requests in a row: each one gets what is left of ONE budget. */
export type Within = <T>(p: PromiseLike<T>) => Promise<T>

/**
 * ONE BUDGET FOR AN END (the lead's review of W8, item 6): Finish read the day's sets (two requests) and then wrote the
 * close (two more), each with its own limit, so a dead connection held it for about half a minute. Every request in
 * front of one End now shares END_PATH_LIMIT_MS from the moment the End began.
 */
export function endBudget(totalMs: number = END_PATH_LIMIT_MS): Within {
  const deadline = Date.now() + totalMs
  return <T>(p: PromiseLike<T>) => withinTime(p, deadline - Date.now())
}
