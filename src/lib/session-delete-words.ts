// The words and the count for deleting a whole session (his ruling 29 Nov 2026, "Delete, with Undo"), apart from the
// delete itself (session-delete.ts) so a screen can draw the question without loading the writes until one is made.

type Row = Record<string, unknown>

/** Working sets, as every screen counts them: no build-up rows, no drops. */
export function workingSetCount(sets: Row[]): number {
  return sets.filter(r => !r.is_warmup && !Number(r.drop_index ?? 0)).length
}

/** "Delete Sunday 29 Nov's session, 9 sets? Its cardio stays." — the confirm, before anything is touched. */
export function deleteSessionQuestion(title: string, working: number, hasCardio: boolean): string {
  const sets = `${working} set${working === 1 ? '' : 's'}`
  return `Delete ${title}'s session, ${sets}?${hasCardio ? ' Its cardio stays.' : ''}`
}

/** The line after it: "Sunday 29 Nov's session deleted · Undo". */
export function deletedSessionLine(title: string): string {
  return `${title}'s session deleted`
}

