// ---------------------------------------------------------------------------
// "WHY IS X IN MY PLAN?" IS ANSWERED FROM THE APP'S OWN REASON (his live report, 4 Dec 2026, 06:50): "Why is ankle
// alphabet a warm up on my upper pull & Core day?" got "Your ankles took a beating from yesterday's heavy squats,
// lunges, and suitcase carries. Getting blood moving through your feet aids overall recovery...". None of it was the
// app's reason; the coach made up a body story.
//
// The client sends `why_in_plan`: each of this week's exercises with the app's own reason (src/lib/why-in-plan.ts) and
// whether that reason is about HIM (`specific`: his swap, the main lift, a joint on his list, balance for his age) or
// only says what kind of thing it is (a warm-up drill, the catalogue's description).
//   - A question about why an exercise he names is in his plan, whose reason is NOT specific (or missing), is answered
//     by the APP, before the model: it cannot see why the app chose it, and offers to swap it. Nothing to invent.
//   - A specific reason goes to the coach as the app's reason (whyInPlanLines), with the rule to give only that.
// Untrusted input: every field is checked and capped.
// ---------------------------------------------------------------------------

export interface WhyEntry { name: string; day: string | null; focus: string | null; reason: string | null; specific: boolean }

const str = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() ? v.replace(/[\r\n]+/g, ' ').trim().slice(0, max) : null

export function readWhyInPlan(v: unknown): WhyEntry[] {
  if (!Array.isArray(v)) return []
  const out: WhyEntry[] = []
  for (const x of v.slice(0, 60)) {
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    const name = str(o.name, 80)
    if (!name) continue
    out.push({ name, day: str(o.day, 20), focus: str(o.focus, 60), reason: str(o.reason, 300), specific: o.specific === true })
  }
  return out
}

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `
/** Each word with a trailing plural "s" dropped, so "ankle alphabets" still finds Ankle Alphabet. */
const singular = (s: string) => s.replace(/(\w{3,})s\b/g, '$1')

/** The exercise of his plan this message names, the longest whole name winning; null when none. */
export function exerciseAskedAbout(message: string, entries: readonly WhyEntry[]): WhyEntry | null {
  const t = singular(norm(message))
  return [...entries].sort((a, b) => b.name.length - a.name.length).find(e => t.includes(singular(norm(e.name)))) ?? null
}

/**
 * He is asking why something is THERE (in his plan, warm-up, session, day): "why is X a warm up on my Y day?", "why am
 * I doing X?", "what's the point of X?". Never a question about its dose (weight, reps, rest) or about how it feels or
 * hurts: those are the coach's, and pain is triaged, never answered with a line about the plan.
 */
const ASKS_WHY = /\b(?:why|how come|what(?:'?s| is) the (?:point|reason|purpose))\b/i
const ABOUT_ITS_PLACE = /\b(?:in|on|into|part of)\b[^?.!]*\b(?:plan|warm ?-?ups?|session|day|workout|program|programme|routine|today)\b|\b(?:doing|do i do|have i got|point|purpose|reason)\b/i
const NOT_ITS_PLACE = /\b(?:kg|kgs|kilos?|lbs?|weight|heavy|heavier|light|lighter|reps?|sets?|rest|seconds|minutes|tempo|pace|hurts?|hurting|pain|painful|sore|ache|aching|hard|harder|easy|easier|tough|difficult|feels?|felt)\b/i
export function asksWhyInPlan(message: string): boolean {
  return ASKS_WHY.test(message) && ABOUT_ITS_PLACE.test(message) && !NOT_ITS_PLACE.test(message)
}

/** The app's own answer, or null when this turn is the coach's (no such question, or a specific reason it may give). */
export function whyInPlanReply(message: unknown, whyInPlan: unknown): string | null {
  if (typeof message !== 'string' || !asksWhyInPlan(message)) return null
  const entry = exerciseAskedAbout(message, readWhyInPlan(whyInPlan))
  if (!entry || entry.specific) return null
  const where = entry.focus ? `your ${entry.focus} day` : 'your plan'
  const kind = entry.reason && /^Part of the warm-up/.test(entry.reason) ? 'It\'s there as part of your warm-up, but ' : ''
  const lead = kind ? `${kind}the app doesn't say why it picked ${entry.name} for ${where}` : `I can't see why the app put ${entry.name} in ${where}`
  return `${lead}, so I won't guess at a reason. Want me to swap it for something else?\n[QUICK_REPLIES: "Swap ${entry.name}" | "Keep it"]`
}

/** The prompt's lines for this message: the app's specific reason for an exercise he named, or ''. */
export function whyInPlanLines(message: unknown, whyInPlan: unknown): string {
  if (typeof message !== 'string') return ''
  const entry = exerciseAskedAbout(message, readWhyInPlan(whyInPlan))
  if (!entry || !entry.specific || !entry.reason) return ''
  return `\nWHY ${entry.name.toUpperCase()} IS IN HIS PLAN, the app's own reason: "${entry.reason.replace(/"/g, "'")}". If he asks why it is there, give this reason in your words and nothing else: no cause of your own (a past session, recovery, blood flow, an injury he has not told the app about).`
}
