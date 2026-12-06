// ---------------------------------------------------------------------------
// "DELETE THIS SESSION" FROM HOME — the lead's request, 5 Dec 2026, on his ruling of the same day ("You should be able
// to delete. Even if it has been logged."): wherever a session is shown, it can be deleted, with the SAME dialog and
// the SAME function. Home's card asks for it here and opens Exercise; the Exercise screen, which holds the plan, the
// day's sets and the one delete (TodayPanel's deleteDaySession), takes the request and runs it: the dialog naming the
// count when sets are logged, else the delete with its Undo line. One road, so the two places cannot differ.
// ---------------------------------------------------------------------------

/** The name a session he added carries ("Extra session: Face Pulls"); session-edit.ts writes it. Here so Home can ask
 *  without loading the plan engine. */
export const ADDED_SESSION_PREFIX = 'Extra session: '

let pending: string | null = null
const listeners = new Set<() => void>()

/** Ask for today's session (`date`) to be deleted; whoever holds the delete takes it. */
export function requestDayDelete(date: string): void {
  pending = date
  listeners.forEach(l => l())
}

/** The date waiting to be deleted, taken (so it runs once). */
export function takeDayDeleteRequest(): string | null {
  const d = pending
  pending = null
  return d
}

export function subscribeDayDeleteRequest(l: () => void): () => void {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
