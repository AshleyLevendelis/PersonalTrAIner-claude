// The app's words when her due date rebuilds the plan (his ruling 11 Dec 2026, "Rebuild automatically"). A module of
// its own so the app's first download carries the sentences and not the chat's date reader (due-date-ask.ts).

/** The app's words for it (his ruling's own sentences). */
export const DUE_DATE_REBUILD_WORDS = {
  done: 'Your due date changed, so your plan now follows your weeks: from 28 weeks lying-flat and face-down moves are swapped for supported ones and your weights hold.',
  undone: 'Undone, except the moves your pregnancy weeks rule out.',
  undoLate: "That can't be undone now: your plan has changed since.",
  /** U1 (the lead, 11 Dec 2026): a set logged on a day the rebuild changed is the record; the Undo leaves it. */
  undoTrained: "That can't be undone now: you've trained on a day it changed. Nothing was changed.",
  undoCantCheck: "That couldn't be undone just now, because what you've trained couldn't be checked. Nothing was changed. Try again in a moment.",
  failed: "Your due date is saved, but your plan couldn't be updated just now.",
  retry: 'Try again',
  undo: 'Undo',
  offer: (date: string) => `Save your due date as ${date}? Your plan then follows your weeks, from today.`,
  saved: 'Due date saved',
  saveFailed: "I couldn't save your due date just now. Nothing has changed.",
  /** #13 (the lead, 12 Dec 2026): a due date outside the chat reader's range (after today, within 42 weeks). */
  refused: "That due date can't be used: it needs to be after today and within 42 weeks. Your due date hasn't changed.",
}
