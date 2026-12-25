// WHAT THE COACH IS TOLD ABOUT ITS OWN MESSAGES (step 9 of docs/plans/coach-messages-that-coach.md): when they usually
// train, only where it was learnt from their logs or answered, and the last message with why nothing has gone since. The
// app works both out (src/lib/coach-app.ts). Untrusted input: checked, flattened to one line and capped.
//
// `preferred_time` IS NEVER READ: setup wrote "morning" for everybody and asked nobody, and an app from before 22 Dec 2026
// still sends it. The learnt time has its own name, so an old phone tells a new server nothing rather than a guess.

const clean = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, max) : null

/** One line, or '' when the app sent none (it has not worked it out yet, or is an older one). */
export const usualTimeLine = (v: unknown): string => { const t = clean(v, 80); return t ? `WHEN THEY USUALLY TRAIN: ${t}.\n` : '' }
export const ownMessagesLine = (v: unknown): string => { const t = clean(v, 400); return t ? `YOUR OWN MESSAGES: ${t}\n` : '' }
