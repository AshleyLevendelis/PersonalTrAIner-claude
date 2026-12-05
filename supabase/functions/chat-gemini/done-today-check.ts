// ---------------------------------------------------------------------------
// ADVICE ABOUT TODAY READS WHAT IS ALREADY DONE TODAY (AI testers, 5 Dec 2026, Builder E13; "wrong day or time" went 1
// -> 7 on the original set, 8 more in the bank). The coach is given today's session as planned and as done every turn
// (session_review, the Exercise tab's own reader) and still wrote:
//   - "Start with the Leg Press today", with both leg press sets logged;
//   - "Take a full 120 seconds after your Barbell Squats", with the squats done;
//   - "you can definitely still train today" and "want me to shorten today's session?", with 16 of 16 sets done.
// So the reply is read against the same record: a sentence aiming a lift that is fully done today at today (start with
// it, rest on it, how to do it now) or treating a finished session as still to come is sent back once with the facts;
// the last resort drops those sentences and says what is done.
//
// Narrow on purpose: a sentence that says the lift is done, or aims at next time / tomorrow, is fine ("your squats are
// done; next time take two minutes"). A lift only part done is still to come and is never flagged. Zero imports.
// ---------------------------------------------------------------------------

export type DoneToday = { finished: boolean; doneLifts: string[]; summary: string }

/** What today's record says is done, read from session_review's TODAY block. Null with no record. */
export function readDoneToday(sessionReview: string | null | undefined): DoneToday | null {
  const text = typeof sessionReview === 'string' ? sessionReview : ''
  const at = text.search(/^TODAY \(/m)
  if (at < 0) return null
  const lines = text.slice(at).split('\n').slice(1)
  let finished = false
  let planned = ''
  const doneLifts: string[] = []
  for (const line of lines) {
    if (!line.startsWith('- ')) break
    const l = line.slice(2)
    if (/^finished\b/.test(l)) { finished = true; planned = /planned sets (\d+ of \d+) done/.exec(l)?.[1] ?? ''; continue }
    if (/^(?:part-done|not started|Personal bests|A SEPARATE session|Phase|His sport)/i.test(l)) continue
    const m = /^(.+?)(?: \((?:SWAPPED IN|ADDED)[^)]*\))?: planned .*· done (\d+)\b(.*)$/.exec(l)
    if (!m || Number(m[2]) < 1) continue
    if (/all \d+ planned sets|more than planned/.test(m[3])) doneLifts.push(m[1].trim())
  }
  if (!finished && doneLifts.length === 0) return null
  const summary = finished
    ? `today's session is finished${planned ? ` (${planned} planned sets done)` : ''}`
    : `already done today: ${doneLifts.join(', ')}`
  return { finished, doneLifts, summary }
}

const KIT_WORD = /^(?:barbell|dumbbell|cable|machine|smith|kettlebell|band|seated|standing|single-arm|single-leg)\s+/i
/** The words a reply would use for a lift: its name, and its name without the leading kit word. */
function namesFor(lift: string): string[] {
  const full = lift.toLowerCase().replace(/[’]/g, "'")
  const bare = full.replace(KIT_WORD, '')
  const out = new Set([full, bare, full.replace(/s$/, ''), bare.replace(/s$/, '')])
  return [...out].filter(n => n.length >= 5)
}

// Aimed at NOW: start with it, rest on it, do it this way today.
const NOW = /\b(?:start with|start your|begin with|kick off with|first up|up first|lead with|go for|aim for|focus on|on your [a-z' -]+ today|today|this session|right now|when you (?:get to|hit|do)|as you|you'?ll|let'?s|take (?:a |about |a full )?\d+|rest (?:for )?\d+|\d+\s*(?:seconds?|secs?|minutes?|mins?)\b)/i
// Says it is done, or aims at another time.
const DONE_OR_LATER = /\b(?:did|done|logged|finished|already|nailed|smashed|got through|completed|were|was|next time|next session|next week|tomorrow|last time|earlier|this morning|feel(?:s|ing)? (?:after|today)|how did)\b/i
// A finished session treated as still to come.
const SESSION_TO_COME = /\b(?:(?:can|could|should) (?:definitely |still |definitely still )?train today|still train today|get (?:your|the|today'?s) session in|shorten today'?s session|today'?s session (?:is )?(?:still )?(?:ahead|to come|waiting)|before (?:you )?(?:train|lift) today|when you train today)\b/i

function sentences(text: string): string[] {
  return (text ?? '').split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean)
}

/** The first sentence aiming a done lift, or a finished session, at today; null when none. */
export function doneTodayMiss(reply: string, done: DoneToday | null): string | null {
  if (!done) return null
  for (const s of sentences(reply)) {
    const t = s.toLowerCase().replace(/[’]/g, "'")
    if (done.finished && SESSION_TO_COME.test(t)) return s
    if (s.endsWith('?')) continue
    if (DONE_OR_LATER.test(t) || !NOW.test(t)) continue
    if (done.doneLifts.some(l => namesFor(l).some(n => t.includes(n)))) return s
  }
  return null
}

export function doneTodayNudge(sentence: string, done: DoneToday): string {
  return `(System: your reply said "${sentence.slice(0, 240)}", but ${done.summary}. Reply again from that record: anything already done is said as done (how it went, from the numbers), and any tip about it is for NEXT time; ${done.finished ? 'the session is over, so there is nothing left to train today: talk about recovery and the next session instead' : 'advise only on what is still to do today'}.)`
}

/** The last resort: the reply without the sentences that aim done work at today, and what is done, plainly. */
export function doneTodayFloor(reply: string, done: DoneToday): string {
  const kept = sentences(reply).filter(s => doneTodayMiss(s, done) === null).join(' ').trim()
  const line = done.finished
    ? `Today's session is already done${/\(/.test(done.summary) ? ` ${done.summary.slice(done.summary.indexOf('('))}` : ''}, so the next thing is recovery and your next session.`
    : `${done.doneLifts.join(', ')} ${done.doneLifts.length === 1 ? 'is' : 'are'} already done today, so anything about ${done.doneLifts.length === 1 ? 'it' : 'them'} is for next time.`
  return kept ? `${line}\n\n${kept}` : line
}
