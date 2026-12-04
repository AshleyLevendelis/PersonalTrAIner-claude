// ---------------------------------------------------------------------------
// ONE READ-BACK LINE FOR LOGGING FOOD YOURSELF (batch 1, 4 Dec 2026). A log from the +, a change from an extra's
// pencil and a removal all say what they did in the same one line above the meals, with its Undo. One line, the latest
// action only: found by verify:self-logging, a line left under one meal after its entry had since been changed under
// another still carried an Undo that would have brought the old entry back.
// ---------------------------------------------------------------------------

export interface FoodLogDone {
  line: string
  /** Puts the ledger back; false when it could not reach the server. */
  undo: () => Promise<boolean>
}

let current: FoodLogDone | null = null
let listeners: Array<() => void> = []

export function setFoodLogLine(done: FoodLogDone | null): void {
  current = done
  listeners.forEach(fn => fn())
}
export function getFoodLogLine(): FoodLogDone | null {
  return current
}
export function subscribeFoodLogLine(fn: () => void): () => void {
  listeners.push(fn)
  return () => { listeners = listeners.filter(l => l !== fn) }
}

/**
 * AN UNDO THAT RUNS ONCE (batch 1 review, 4 Dec 2026: a double tap on Undo logged the entry twice). The first call runs
 * `put`; once it has worked, every later call answers true without running it again. One that threw may be tried again.
 */
export function onceUndo(put: () => void): () => Promise<boolean> {
  let done = false
  return async () => {
    if (done) return true
    try { put(); done = true } catch (err) { console.error('Undo failed:', err) }
    return done
  }
}
