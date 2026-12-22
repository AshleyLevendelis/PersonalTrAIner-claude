// ---------------------------------------------------------------------------
// HE TAPPED A NOTIFICATION (22 Dec 2026, docs/plans/coach-messages-that-coach.md step 1).
//
// A tap is an answer. The service worker (an open window, or `?coach_tap=` on a cold start) and the phone app's push
// plugin both say which chat message it was; the chat, which is always mounted, marks it in the moment log. The tap is
// kept here until the chat can take it, because a tap that STARTS the app arrives before there is a profile.
// ---------------------------------------------------------------------------

export const TAP_EVENT = 'coach-tapped'
export const TAP_PARAM = 'coach_tap'
const KEY = 'coach-tap-pending'
const ID = /^[0-9a-f-]{36}$/i

let memory: string | null = null

export function noteTapped(messageId: unknown): void {
  if (typeof messageId !== 'string' || !ID.test(messageId)) return
  memory = messageId
  try { localStorage.setItem(KEY, messageId) } catch { /* private window: kept in memory */ }
  try { window.dispatchEvent(new CustomEvent(TAP_EVENT)) } catch { /* no window */ }
}

/** The tapped message waiting to be marked, once. */
export function takeTapped(): string | null {
  let id = memory
  try { id = localStorage.getItem(KEY) ?? id; localStorage.removeItem(KEY) } catch { /* memory only */ }
  memory = null
  return id && ID.test(id) ? id : null
}

/** A cold start from a notification carries the message on the address; read it and tidy the address. */
export function takeTapFromAddress(): void {
  try {
    const url = new URL(window.location.href)
    const id = url.searchParams.get(TAP_PARAM)
    if (id === null) return
    url.searchParams.delete(TAP_PARAM)
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    noteTapped(id)
  } catch { /* an address that cannot be read is not a tap */ }
}
