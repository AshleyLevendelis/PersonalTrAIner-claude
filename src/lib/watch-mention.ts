// ---------------------------------------------------------------------------
// THE WATCH'S ONCE-A-DAY MENTION (his ruling 28 Nov 2026, "Mention it once, in its daily message"; item 2 of the
// advise-then-allow handover, Builder E). A workout the watch recorded that the app does not hold is said ONCE, in the
// day's first unprompted message (the hello, or the opener when he opens the chat first), with a "Log it" button that
// opens Home, where "From your watch" logs it in one tap. Never its own notification (nothing here sends one), never
// twice (the ids it named are kept on the phone, where the offers themselves live), and never a second question in a
// message that already asks one: the line is a statement and the button is the ask.
// ---------------------------------------------------------------------------
import { watchDailyMention } from './watch-workout-context'
import type { WatchWorkout } from './health-steps'

type Offer = Pick<WatchWorkout, 'id' | 'type' | 'start' | 'end'>

const KEY = (profileId: string) => `fitplan_watch_mentioned:${profileId}`

/** What the phone remembers: every id ever named, the line it last said (the button finds its message by it), and
 *  the day it said it (once a day: the lead's review MUST 1). */
export interface WatchMentionStore { ids: string[]; line: string | null; day: string | null }

export function readWatchMentioned(profileId: string): WatchMentionStore {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(profileId)) ?? 'null') as Partial<WatchMentionStore> | null
    return { ids: Array.isArray(raw?.ids) ? raw!.ids.filter(i => typeof i === 'string') : [], line: typeof raw?.line === 'string' ? raw.line : null, day: typeof raw?.day === 'string' ? raw.day : null }
  } catch { return { ids: [], line: null, day: null } }
}

export function rememberWatchMention(profileId: string, ids: string[], line: string, day: string): void {
  const now = readWatchMentioned(profileId)
  // Bounded: the newest 200 ids are plenty for "never twice" (offers only reach back a few days).
  const all = [...now.ids, ...ids.filter(i => !now.ids.includes(i))].slice(-200)
  try { localStorage.setItem(KEY(profileId), JSON.stringify({ ids: all, line, day })) } catch { /* private window: said again, at worst */ }
}

/** The mention as a statement: "Want to log it?" is the button's job, so the message keeps the one question it has. */
export function watchMentionLine(line: string): string {
  return line.replace(/ Want to log (it|them)\?$/, '')
}

/**
 * The day's first unprompted message, with the watch line after it when a workout is new to the coach; the ids to
 * remember once the message is actually shown. Pure: the caller remembers only after the message is on screen.
 */
export function withWatchMention(text: string, offers: readonly Offer[], alreadyMentioned: readonly string[], today: string): { text: string; mention: { ids: string[]; line: string } | null } {
  const m = watchDailyMention(offers, alreadyMentioned, today)
  if (!m) return { text, mention: null }
  const line = watchMentionLine(m.line)
  return { text: `${text}\n\n${line}`, mention: { ids: m.ids, line } }
}

/** Whether this message carries today's watch line, so its "Log it" button is drawn (found by the line itself). */
/**
 * WHETHER TODAY'S MESSAGE MAY STILL CARRY IT (the lead's review MUST 1): the first unprompted message the APP SAVES today,
 * whatever the reminders' server wrote before it (a server row is a notification's echo, and must not use up the day's
 * mention), and never an unsaved bubble (a mention lost on reload is a mention never made).
 */
export function mayMentionToday(store: WatchMentionStore, today: string): boolean {
  return store.day !== today
}

export function carriesWatchMention(content: string, store: WatchMentionStore): boolean {
  return !!store.line && content.includes(store.line)
}
