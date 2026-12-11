// ---------------------------------------------------------------------------
// A FAT-LOSS ADJUSTMENT HE SAID YES TO (11 Dec 2026, the coaching rulebook's rank 10, N18 and the 4.5 tree).
//
// Stored on the profile as one value (`calorie_adjustment`, migration 20261211150000), so every device and the coach
// read the same thing. It records what is IN FORCE and the last change, which is what the stall tree needs to keep
// its own rules: one change at a time, never twice inside two weeks, and a maintenance break only after a small change
// has already been tried.
//
//   trimKcal   the stall trims in force, kcal a day (positive is fewer calories; negative adds back after loss ran
//              faster than 1% of body weight a week). Read by macro-calculator.ts, held to its rate ceiling and floors.
//   breakFrom / breakUntil   a maintenance break, both dates inclusive: on those days the target is upkeep.
//   last       the last change, with what it replaced so an Undo puts back exactly that.
//
// Zero imports: macro-calculator.ts and fat-loss-trend.ts both read it.
// ---------------------------------------------------------------------------

export type CalorieChangeKind = 'trim' | 'steps' | 'break' | 'add_back'

export interface CalorieAdjustment {
  trimKcal: number
  breakFrom?: string | null
  breakUntil?: string | null
  last?: {
    kind: CalorieChangeKind
    /** The local date it was made. */
    on: string
    /** The daily step target it set, and the one it replaced (null: the one worked out from his activity level). */
    stepTarget?: number | null
    previousStepTarget?: number | null
  } | null
  /** How many changes this tree has made, ever (a maintenance break waits for at least one small change first). */
  changes?: number
  /** The local date the fat-loss goal began (written when the goal becomes fat loss): "dieting since". */
  since?: string | null
}

/** What a stored adjustment means on one date, for the calculator. */
export interface ActiveAdjustment { trimKcal: number; onBreak: boolean }

/** The stored value, or null when it is absent or not the shape this file writes (never a guess). */
export function readCalorieAdjustment(raw: unknown): CalorieAdjustment | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const trim = Number(o.trimKcal)
  if (!Number.isFinite(trim)) return null
  const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)
  const last = o.last && typeof o.last === 'object' ? o.last as Record<string, unknown> : null
  const kinds: CalorieChangeKind[] = ['trim', 'steps', 'break', 'add_back']
  return {
    trimKcal: Math.round(trim),
    breakFrom: date(o.breakFrom),
    breakUntil: date(o.breakUntil),
    last: last && kinds.includes(last.kind as CalorieChangeKind) && date(last.on)
      ? {
        kind: last.kind as CalorieChangeKind,
        on: date(last.on) as string,
        stepTarget: Number.isFinite(Number(last.stepTarget)) && last.stepTarget != null ? Number(last.stepTarget) : null,
        previousStepTarget: Number.isFinite(Number(last.previousStepTarget)) && last.previousStepTarget != null ? Number(last.previousStepTarget) : null,
      }
      : null,
    changes: Number.isFinite(Number(o.changes)) ? Math.max(0, Math.round(Number(o.changes))) : 0,
    since: date(o.since),
  }
}

/** One canonical text for a stored value, whatever its key order or missing fields: an Undo compares these. */
export function adjustmentKey(raw: unknown): string {
  const a = readCalorieAdjustment(raw)
  if (!a) return 'none'
  return JSON.stringify([a.trimKcal, a.breakFrom ?? null, a.breakUntil ?? null, a.last?.kind ?? null, a.last?.on ?? null, a.last?.stepTarget ?? null, a.last?.previousStepTarget ?? null, a.changes ?? 0, a.since ?? null])
}

/** True while `today` falls inside a maintenance break. */
export function onMaintenanceBreak(adj: CalorieAdjustment | null, today: string | null | undefined): boolean {
  return !!(adj && today && adj.breakFrom && adj.breakUntil && today >= adj.breakFrom && today <= adj.breakUntil)
}

/** What the calculator applies on `today` (no date: the trim only, never a break it cannot place). */
export function activeAdjustment(raw: unknown, today?: string | null): ActiveAdjustment {
  const adj = readCalorieAdjustment(raw)
  if (!adj) return { trimKcal: 0, onBreak: false }
  return { trimKcal: adj.trimKcal, onBreak: onMaintenanceBreak(adj, today) }
}

/**
 * WHAT THE STORED CHANGE BECOMES WHEN THE NUTRITION GOAL MOVES (the lead's review, 11 Dec 2026). Leaving fat loss
 * (another goal, or Pregnant ticked, which reads as maintenance) clears it: a trim never waits to come back on a later
 * fat-loss phase. Arriving at fat loss starts it afresh with the date it began (`since`), the "dieting since" the first
 * fortnight and the break read, never the account's start. `undefined`: nothing to write.
 */
export function adjustmentOnGoalChange(previousGoal: string | null | undefined, nextGoal: string | null | undefined, today: string): CalorieAdjustment | null | undefined {
  if (previousGoal === nextGoal) return undefined
  if (nextGoal === 'fat_loss') return { trimKcal: 0, changes: 0, since: today }
  if (previousGoal === 'fat_loss') return null
  return undefined
}

/** A plan started again from week 1: a fresh fat-loss start (dated today), or nothing off fat loss. */
export function adjustmentOnRestart(goal: string | null | undefined, today: string): CalorieAdjustment | null {
  return goal === 'fat_loss' ? { trimKcal: 0, changes: 0, since: today } : null
}
