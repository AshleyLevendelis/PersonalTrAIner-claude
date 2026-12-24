// ---------------------------------------------------------------------------
// WHAT MAKES THE CHAT BUTTON LIGHT UP: a coach message they have not seen, and nothing else (his brief of 22 Dec
// 2026). A finished session or a missed day lit it until then; each is now a message of its own when it has something
// to say, and that message lights it.
//
// WHAT COUNTS AS AN UNREAD COACH MESSAGE, and what deliberately does not:
//
//   - The LAST message must be the coach's. If the trainee spoke last there
//     is nothing waiting for them.
//   - It must be `complete`. A streaming placeholder is not yet a message,
//     and a `failed` one shows its own retry in the transcript — lighting
//     the tab for a failure would send them to look at an error.
//   - It must carry a DB id. That is what separates a real reply (which
//     always goes through insertPlaceholder, and comes back from
//     loadChatHistory with the same id) from the client-composed opener and
//     the first-run intro, which have no id and are recomposed on every
//     mount. Counting those would light the button every single day, which
//     is the failure the original "a dot that is always on is a dot nobody
//     sees" note in BottomTabBar warns about.
//
// PERSISTENCE: the seen message is written to localStorage, so a reply read yesterday does not light the button after
// a reload.
// ---------------------------------------------------------------------------

import type { ChatMessage } from './types'

const SEEN_PREFIX = 'chat_seen_attention_'
const UNREAD = 'unread:'

function seenKey(profileId: string): string {
  return `${SEEN_PREFIX}${profileId}`
}

/**
 * The id of the coach message currently sitting unanswered at the end of the
 * transcript, or null. See the header for the three conditions and why each
 * one is there.
 */
function newestCoachMessageId(messages: ChatMessage[]): string | null {
  const last = messages[messages.length - 1]
  if (!last || last.role !== 'assistant') return null
  if (last.status !== 'complete') return null
  return last.id ?? null
}

/**
 * Everything wanting the trainee's attention right now, as a stable
 * '|'-joined string — a primitive so it can be a React dependency without a
 * memo, and ordered so the same situation always produces the same string.
 *
 * Each reason carries the identity of the THING wanting attention, not just
 * its kind: a second missed day, or a second reply, is a different reason
 * and re-arms the button on its own.
 */
export function attentionReasons(input: {
  /** The transcript as rendered, newest last. */
  messages: ChatMessage[]
}): string {
  const coachId = newestCoachMessageId(input.messages)
  return coachId ? `${UNREAD}${coachId}` : ''
}

/**
 * True when the last thing in the transcript is a coach message the trainee has
 * not seen yet.
 *
 * Added 7 Sep 2026 for coach-nudge.ts, which needs exactly one guarantee before
 * it speaks unprompted: DON'T SPEAK TWICE UNANSWERED. Because a nudge is
 * written to chat_messages it carries a real id, so it becomes the newest coach
 * message by the same rule everything else here uses — and the next nudge is
 * blocked until she has seen it. One mechanism does both jobs.
 *
 * Distinct from hasUnseenAttention, which is true for a missed day or an
 * unreviewed session as well. Those are reasons to LIGHT THE BUTTON; only an
 * unread reply is a reason for the coach to keep quiet.
 */
export function hasUnreadCoachMessage(messages: ChatMessage[], seen: string | null): boolean {
  const id = newestCoachMessageId(messages)
  if (!id || seen === null) return false
  return !split(seen).includes(`${UNREAD}${id}`)
}

function split(reasons: string): string[] {
  return reasons ? reasons.split('|').filter(Boolean) : []
}

/**
 * The seen set after this render.
 *
 * `seen === null` means nothing has ever been stored for this profile — a
 * first run after this shipped, or a fresh browser. The unread reasons are
 * seeded as already-seen: the transcript on screen at that moment is the one
 * the trainee last read (chat-cache.ts writes it in the same tick they saw
 * it), so a conversation finished days ago must not light the button once
 * just because the feature is new. `feel:` and `missed:` are NOT seeded —
 * they re-arm on a fresh mount today and continue to.
 *
 * While the chat is on screen everything showing counts as seen, whether or
 * not they answer — the nudge-not-a-demand rule this inherits. While it is
 * not, reasons that have gone away are dropped so the same reason arriving
 * again later lights the button again.
 */
export function nextSeenAttention(seen: string | null, active: string, chatVisible: boolean): string {
  const activeList = split(active)
  if (seen === null) return activeList.filter(r => r.startsWith(UNREAD)).join('|')
  if (chatVisible) return activeList.join('|')
  return split(seen).filter(r => activeList.includes(r)).join('|')
}

/** True when at least one live reason has not been seen yet. */
export function hasUnseenAttention(active: string, seen: string): boolean {
  const seenList = split(seen)
  return split(active).some(r => !seenList.includes(r))
}

/**
 * Reads back the persisted half of the seen set. Returns null — distinct
 * from '' — when nothing has ever been written for this profile, which is
 * what triggers the seeding in nextSeenAttention.
 */
export function loadSeenAttention(profileId: string): string | null {
  try {
    return localStorage.getItem(seenKey(profileId))
  } catch {
    // Private browsing or a full store: fall back to "never stored", which
    // seeds rather than lights the button. A missed dot is better than a dot
    // that means nothing.
    return null
  }
}

/** Persists only the `unread:` reasons — see the header on why the other two stay out. */
export function saveSeenAttention(profileId: string, seen: string): void {
  try {
    localStorage.setItem(seenKey(profileId), split(seen).filter(r => r.startsWith(UNREAD)).join('|'))
  } catch {
    // ignore — the in-memory set still governs this session.
  }
}

/**
 * IS A QUESTION OF THE COACH'S STILL WAITING ON HIM? (13 Nov 2026, Ashley: "there's no hey ashley message in the
 * chat".) The coach never speaks over an offer still open for Apply / Not now, or over a choice it has just asked him
 * to make. But this read `status === 'pending'` alone, and an offer left untapped keeps that status on this phone for
 * good (the chat's cache carries the card; its window is drawn as passed, never written back), so one ignored offer in
 * the last 50 messages silenced the daily hello for ever. An offer counts only while its window is open (unknown
 * means open), and a choice only on the day it was asked (unknown means now).
 */
export function waitingOnAnswer(messages: ChatMessage[], today: string, nowMs: number, localDate: (d: Date) => string): boolean {
  const open = messages.some(m => {
    const p = m.pendingAction
    if (!p || p.status !== 'pending') return false
    const at = p.expiresAt ? Date.parse(p.expiresAt) : NaN
    return !(Number.isFinite(at) && nowMs >= at)
  })
  if (open) return true
  const last = messages[messages.length - 1]
  if (!last?.clarification) return false
  return !last.created_at || localDate(new Date(last.created_at)) === today
}
