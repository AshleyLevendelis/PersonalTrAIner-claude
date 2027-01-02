// ---------------------------------------------------------------------------
// WHAT TODAY WORKS, ON ONE BODY (his pick 1 Jan 2027, "Build the body look"): the figure on Home and Exercise.
//
// Read off the session's own exercises through the muscle map every exercise sheet uses (muscle-map.ts), so the big
// figure and the sheet can never disagree. A muscle some lift today is AIMED at (the first one the lift names) is lit in
// full; one that only helps is lit dimly: every squat and press also names the core, and the core is not what a leg day
// is about. Which side is shown, and whether it is cropped on the legs, goes by SETS, the aimed-at muscle counting one
// and a helper half, as the week's volume counts them (block-volume.ts). Warm-up drills and rows with no sets light
// nothing. Nothing is counted from this; the words on the card are the session's own.
// ---------------------------------------------------------------------------
import type { BodySlug, BodyView } from './body-paths'
import { getExerciseEntry } from './exercise-db'
import { readMuscleMap, SHAPES_ON, type LitSlugs } from './muscle-map'
import { isMovementPrepRow } from './session-duration'

export type SessionFigure = {
  /** The side that shows more of today's work. */
  view: BodyView
  /** Where the figure is cropped: on the legs, or on the chest, back and arms. */
  region: 'upper' | 'lower'
  lit: LitSlugs
  /** Nothing to light: a rest day, a walk, a plan not read yet. The figure is drawn unlit. */
  resting: boolean
}

const LOWER = new Set<BodySlug>(['quadriceps', 'hamstring', 'gluteal', 'adductors', 'calves', 'tibialis', 'knees', 'ankles', 'feet'])

const UNLIT: SessionFigure = { view: 'back', region: 'upper', lit: { front: {}, back: {} }, resting: true }

export function sessionFigure(exercises: readonly { name: string; sets: number; tier?: string | null }[] | null | undefined): SessionFigure {
  const sets: Record<BodyView, Partial<Record<BodySlug, number>>> = { front: {}, back: {} }
  const aimed: Record<BodyView, Set<BodySlug>> = { front: new Set(), back: new Set() }
  for (const ex of exercises ?? []) {
    if (!(ex.sets > 0) || isMovementPrepRow(ex)) continue
    const entry = getExerciseEntry(ex.name)
    if (!entry) continue
    const first = readMuscleMap({ primary_muscles: entry.primary_muscles.slice(0, 1) }).lit
    const all = readMuscleMap(entry).lit
    for (const v of ['front', 'back'] as const) {
      for (const slug of Object.keys(all[v]) as BodySlug[]) {
        sets[v][slug] = (sets[v][slug] ?? 0) + ex.sets * (first[v][slug] ? 1 : 0.5)
        if (first[v][slug]) aimed[v].add(slug)
      }
    }
  }
  if (aimed.front.size + aimed.back.size === 0) return UNLIT
  const lit: LitSlugs = { front: {}, back: {} }
  const shown: Record<BodyView, number> = { front: 0, back: 0 }
  let lower = 0
  let upper = 0
  for (const v of ['front', 'back'] as const) {
    for (const [slug, n] of Object.entries(sets[v]) as [BodySlug, number][]) {
      if (!SHAPES_ON[v].has(slug)) continue
      const about = aimed[v].has(slug)
      lit[v][slug] = about ? 'primary' : 'secondary'
      if (!about) continue
      shown[v] += n
      if (LOWER.has(slug)) lower += n
      else upper += n
    }
  }
  return { view: shown.back > shown.front ? 'back' : 'front', region: lower > upper ? 'lower' : 'upper', lit, resting: false }
}
