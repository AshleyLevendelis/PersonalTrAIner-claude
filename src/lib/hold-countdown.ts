// ---------------------------------------------------------------------------
// A TIMED HOLD, RUN (his live session 4 Dec 2026: "Side Plank 2 × 40-55s" read as reps on the watch). "Start 40s"
// (the low end of the range), a get-ready, the hold counting down, a buzz at the end, then the set is logged with the
// seconds held; Stop logs the seconds reached. Each side for a one-sided hold, the set holding the shorter side. The
// watch runs the same rule (LiftFlow.holdAt), held equal by test:watch-flow.
// ---------------------------------------------------------------------------
export const HOLD_READY_S = 5

export interface HoldState { phase: 'ready' | 'hold' | 'done'; side: number; left: number; held: number }

/** Where a hold stands `ms` after Start. */
export function holdAt(ms: number, target: number, perSide: boolean): HoldState {
  const sides = perSide ? 2 : 1
  const seg = (HOLD_READY_S + target) * 1000
  const t0 = Math.max(0, ms)
  if (t0 >= seg * sides) return { phase: 'done', side: sides, left: 0, held: target }
  const side = Math.min(sides, Math.floor(t0 / seg) + 1)
  const t = t0 - (side - 1) * seg
  if (t < HOLD_READY_S * 1000) return { phase: 'ready', side, left: Math.ceil((HOLD_READY_S * 1000 - t) / 1000), held: side > 1 ? target : 0 }
  const held = Math.floor((t - HOLD_READY_S * 1000) / 1000)
  return { phase: 'hold', side, left: target - held, held: side > 1 ? Math.min(target, held) : held }
}

/**
 * WHAT STOP LOGS (the lead's review M1), as the watch's LiftFlow.holdStop: a two-sided hold logs the shorter side, so a
 * side never held is never logged as held. Stopped on side 1, at the switch, or in side 2's first second, only one side
 * was held: `oneSide` is offered ("Log 40 s (one side)" or Discard). Before any hold, nothing.
 */
export function holdStop(ms: number, target: number, perSide: boolean): { log: number; oneSide: number } {
  const h = holdAt(ms, target, perSide)
  if (h.phase === 'done') return { log: target, oneSide: 0 }
  if (!perSide) return { log: h.phase === 'hold' ? h.held : 0, oneSide: 0 }
  if (h.side === 1) return { log: 0, oneSide: h.phase === 'hold' ? h.held : 0 }
  const second = h.phase === 'hold' ? h.held : 0
  return second > 0 ? { log: Math.min(target, second), oneSide: 0 } : { log: 0, oneSide: target }
}

/** The seconds a hold aims at when the row has no next value: the low end of "40-55" (a bare number is itself). */
export function holdTarget(reps: string | undefined): number {
  const n = Number((String(reps ?? '').match(/\d+/) ?? [''])[0])
  return Number.isFinite(n) && n > 0 ? n : 30
}

/** "Get ready · 5", "Switch sides · 3", "Hold · 32 s left", "Side 2 · 12 s left". */
export function holdLine(h: HoldState, perSide: boolean): string {
  if (h.phase === 'ready') return `${perSide && h.side > 1 ? 'Switch sides' : 'Get ready'} · ${h.left}`
  return `${perSide ? `Side ${h.side}` : 'Hold'} · ${h.left} s left`
}
