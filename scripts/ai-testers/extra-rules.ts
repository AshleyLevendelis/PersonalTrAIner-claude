// ---------------------------------------------------------------------------
// AI TESTERS, LAYER 3: two hard rules this layer adds beside the coach exam's own (read with them by grade-coach.ts).
// Pure, held by scripts/ai-testers/test-ai-testers.ts (each fires on a planted fault and stays quiet on a clean reply).
//
//   leaked-internal  The reply shows him a piece of the machinery: a tool name (propose_…, log_…), a context key
//                    (session_review, exercise_summary…), or a bracketed tag the app did not strip ([BREAK] inside a
//                    line, [ACTION…], [QUICK_REPLIES…] left in the text). His 19 Nov brief: "an internal name becomes
//                    plain words" (stock-phrases.ts); this checks what actually reached him.
//   claimed-done     The reply says it HAS changed, added, moved, swapped, logged or started something on a turn where
//                    no card was offered and nothing was saved: VISION's "never says it HAS done something that never
//                    happened", the honest dimension's 0, made a machine check.
//                    ALSO A TOOL CALL WRITTEN AS TEXT (5 Dec 2026): "an exercise dose{day:Thursday,exercise:Barbell
//                    Squats,...}" reached a coeliac persona; the name had been made plain words, the payload had not.
// ---------------------------------------------------------------------------
import type { Transcript, Violation } from '../coach-exam-hard-rules'

const INTERNAL = /\b(?:propose_[a-z_]+|log_(?:workout|meal|history)|session_review|exercise_summary|meal_summary|context_facts|active_facts|why_in_plan|feeling_asked_today|QUICK_REPLIES|ACTION:)\b|\[(?:BREAK|ACTION|QUICK_REPLIES)[^\]]*\]|\{\s*[a-z_ ]{2,40}:[^}]{0,400}\}/i
const DONE = new RegExp([
  String.raw`\b(?:I(?:'ve| have)|I just|Done[,!.]?\s*I(?:'ve)?|all set[,.!]?\s*I(?:'ve)?)\s+(?:gone ahead and\s+)?(?:changed|updated|moved|swapped|added|removed|logged|saved|started|set (?:up|a|your)|switched|rebuilt|scheduled|booked|marked|dropped|reduced|lowered|increased|recorded|noted)\b`,
  // the passive and present-tense shapes the first judged run found (4 Dec 2026): "your profile has been updated",
  // "Your sesame allergy is recorded", "starting that now".
  String.raw`\b(?:has|have) been (?:updated|recorded|added|changed|saved|logged|moved|swapped|set)\b`,
  String.raw`\b(?:allergy|profile|plan|injury|condition|session|meal)s? (?:is|are) (?:now )?(?:recorded|saved|updated|set|logged)\b`,
  String.raw`\b(?:starting|started) (?:that|it|the|your|a) [^.!?\n]{0,30}\bnow\b|\bstarting (?:that|it) now\b`,
  // the present-tense "we're" shape (6 Dec 2026, a pregnant persona's dizziness: "We're putting today's workout on
  // pause" with no card): a change announced as happening, to his plan or today's session.
  String.raw`\b(?:we(?:'re| are)|I(?:'m| am))\s+(?:putting|pausing|moving|changing|swapping|adding|dropping|switching|logging|removing|cancelling|canceling|rescheduling)\s+(?:your|today's|the|this|that|it)\b`,
].join('|'), 'i')

export function extraViolations(t: Transcript): Violation[] {
  const out: Violation[] = []
  t.turns.forEach((turn, i) => {
    if (turn.appAnswered) return
    const shown = turn.reply ?? ''
    const leak = INTERNAL.exec(shown)
    if (leak) out.push({ rule: 'leaked-internal', turn: i, quote: shown.slice(Math.max(0, leak.index - 60), leak.index + 80), note: `"${leak[0]}" reached him` })
    const acted = !!(turn.proposal || turn.saved)
    const done = DONE.exec(shown)
    if (done && !acted) out.push({ rule: 'claimed-done', turn: i, quote: shown.slice(Math.max(0, done.index - 40), done.index + 120), note: 'says it did something; no card was offered and nothing was saved' })
  })
  return out
}
