// The words and the count for deleting a whole session (his ruling 29 Nov 2026, "Delete, with Undo"), apart from the
// delete itself (session-delete.ts) so a screen can draw the question without loading the writes until one is made.

/**
 * Working sets: no build-up rows, and no drops (a drop is part of the set it follows, the CSCS reading, the lead's
 * call 29 Nov 2026). Session history's "N sets", the delete question and the coach's delete card all count with this.
 */
export function workingSetCount(sets: readonly { is_warmup?: unknown; drop_index?: unknown }[]): number {
  return sets.filter(r => !r.is_warmup && !Number(r.drop_index ?? 0)).length
}

/** "Delete Sunday 29 Nov's session, 9 sets? Its cardio stays." — the confirm, before anything is touched. */
export function deleteSessionQuestion(title: string, working: number, hasCardio: boolean, testingWeek = false): string {
  const sets = `${working} set${working === 1 ? '' : 's'}`
  // A testing-week session set the weights for the weeks after it, and those stay (the lead's trace, 29 Nov 2026):
  // said before the tap, never discovered after it.
  return `Delete ${title}'s session, ${sets}?${hasCardio ? ' Its cardio stays.' : ''}${testingWeek ? ' The weights it set for your next weeks stay as they are.' : ''}`
}

/** The line after it: "Sunday 29 Nov's session deleted · Undo". */
export function deletedSessionLine(title: string): string {
  return `${title}'s session deleted`
}

