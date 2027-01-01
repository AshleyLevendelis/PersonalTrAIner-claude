import type { Exercise } from './types'

/** A superset pair with one side removed/changed is no longer a pair — clears the label on whichever side is now alone rather than leaving it pointing at a partner that no longer matches. */
export function clearOrphanedSupersetLabels(exercises: Exercise[]): Exercise[] {
  const letterCounts = new Map<string, number>()
  for (const ex of exercises) {
    if (!ex.superset_label) continue
    const letter = ex.superset_label[0]
    letterCounts.set(letter, (letterCounts.get(letter) ?? 0) + 1)
  }
  return exercises.map(ex => {
    // (A rest that alternates with nobody is no rest: a pulldown said "swap straight over" with no partner on its day, 28 Dec 2026.)
    if (!ex.superset_label) return ex.rest === 'alternate' ? { ...ex, rest: '60s' } : ex
    const letter = ex.superset_label[0]
    if ((letterCounts.get(letter) ?? 0) < 2) return { ...ex, superset_label: undefined, rest: ex.rest === 'alternate' ? '60s' : ex.rest }
    return ex
  })
}
