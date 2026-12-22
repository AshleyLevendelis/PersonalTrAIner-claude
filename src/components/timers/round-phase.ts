// ---------------------------------------------------------------------------
// THE ROUND TIMER'S PHASE COLOURS AND WORDS, on their own so the Tools card can use them without loading the
// full-screen field (RoundField), which is fetched only when a round fills the screen (3 Dec 2026: first paint).
// ---------------------------------------------------------------------------
export type Phase = 'ready' | 'work' | 'rest' | 'done'

/**
 * Field colour and its ink, per phase. Tokens only — never the hexes.
 *
 * EXPORTED, because RoundCard paints the same four states on the Tools tab
 * (design handoff 2a) and the card and the flooded screen disagreeing about
 * what "rest" looks like would be worse than either being wrong on its own.
 * One map, two surfaces.
 */
export const FIELD: Record<Phase, { bg: string; ink: string }> = {
  ready: { bg: 'var(--phase-ready)', ink: 'var(--phase-ready-ink)' },
  work: { bg: 'var(--primary)', ink: 'var(--phase-work-ink)' },
  rest: { bg: 'var(--phase-rest)', ink: 'var(--phase-rest-ink)' },
  done: { bg: 'var(--destructive)', ink: 'var(--phase-done-ink)' },
}

/**
 * WHICH PHASE THE ROUND IS IN, derived from the engine's own two facts and
 * nothing else. Exported for the same reason FIELD is: the card must reach
 * this answer by the identical route, not by a second reading of the clock.
 */
export function roundPhaseOf(t: { isRoundComplete: boolean; currentPhase: string }): Phase {
  if (t.isRoundComplete) return 'done'
  return t.currentPhase === 'lead_in' ? 'ready' : t.currentPhase === 'rest' ? 'rest' : 'work'
}

/** `m:ss`, ceiled — so it never reads 0:00 while there is still time on the clock. */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
