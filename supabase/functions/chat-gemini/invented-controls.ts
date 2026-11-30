// ---------------------------------------------------------------------------
// DIRECTIONS TO A CONTROL THE APP DOES NOT HAVE, taken out at the reply door.
//
// His live chat, 29 Nov 2026: "Delete todays logged weight session" got "...head over to the Tools tab, tap Session
// history, find today's session, and swipe or tap to delete it there." Session history was read-only then, and
// nothing in the app is swiped away. His standing rule: the coach never describes a control that does not exist and
// never sends anyone to one. The same day he ruled "Delete, with Undo": a whole session is now deleted from its ⋮
// there, or by the coach's propose_session_delete; an edit there, a swipe and a long press that delete are not real.
//
// The prompt says what session history holds and that the coach never gives step-by-step directions. This is
// the code half, CLOSED and literal like the rest of the door: a sentence that DIRECTS him (a "go/head/tap/swipe/
// find" verb) to one of the controls below, which the app does not have, is replaced by one plain line. A sentence
// that only says a thing can't be done ("you can't edit session history") directs nowhere and is left alone.
// ---------------------------------------------------------------------------

export const NO_SUCH_CONTROL = "There isn't a button in the app for that."

/**
 * A sentence that sends him somewhere or has him do something on a screen: a direction verb opening the sentence or one
 * of its clauses ("Tap ...", "..., then swipe ...", "To remove it, head over to ..."), or "by swiping / tapping".
 * "Press" only as "press the ... button" (the lead's review of round 6, SHOULD 4: every bench press sentence counted).
 */
const VERB = '(?:head(?:ing)? (?:over )?to|go(?:ing)? (?:over )?to|navigate to|open(?: up)?|tap(?:ping)?|swip(?:e|ing)|scroll(?:ing)?|hit|select|find|long[- ]press|press and hold)'
const DIRECTS = new RegExp(`(?:^|[,;:]\\s*|\\b(?:and|then|or|just|you can|you'll need to|you need to)\\s+)${VERB}\\b|\\bby (?:swiping|tapping|long[- ]pressing|pressing and holding)\\b|\\bpress (?:the|a|that) [^.!?\\n]{0,30}\\bbutton\\b`, 'i')

/**
 * The controls the app does not have, each as what the sentence must name. CLOSED: add one only when it is measured
 * absent from the screens (session history is SessionHistoryDialog, whose only change is the ⋮'s Delete session; the app's swipes are paging the
 * Exercise strip and replying to a chat message, neither of which deletes anything).
 */
const INVENTED: Array<{ name: string; test: (s: string) => boolean }> = [
  {
    name: 'an edit in session history',
    // Deleting a whole session there IS real since 29 Nov 2026 (its ⋮, "Delete, with Undo", and its Undo); editing one
    // is not. Session history only, never an exercise's own History tab; and an edit as something to DO there, never
    // "how your weights have changed" (the lead's review of round 6, SHOULD 4).
    test: s => /\bsession history\b|\b(?:your|the) (?:workout|training|session) history\b/i.test(s) && /\b(?:edit|change|rename|swipe)\b/i.test(s),
  },
  {
    name: 'a swipe that deletes',
    test: s => /\bswip(?:e|ing)\b[^.!?\n]{0,60}\b(?:delet|remov|away|eras|clear|discard|trash)\w*|\b(?:delet|remov|eras|clear|discard|trash)\w*[^.!?\n]{0,60}\bswip(?:e|ing)\b/i.test(s),
  },
  {
    name: 'a long press that deletes',
    test: s => /\b(?:long[- ]press|press and hold)\b/i.test(s) && /\b(?:delet|remov|eras|clear|discard|trash)\w*/i.test(s),
  },
]

const TRAILING_TAGS = /(?:\s*\[(?:QUICK_REPLIES|ACTION|LESSON):?[^\]]*\])+\s*$/

/** Which invented control a sentence sends him to, or null. */
export function inventedControlIn(sentence: string): string | null {
  if (!DIRECTS.test(sentence)) return null
  return INVENTED.find(c => c.test(sentence))?.name ?? null
}

export function noInventedControls(text: string): string {
  if (!text) return text
  const tagAt = TRAILING_TAGS.exec(text)
  const body = tagAt ? text.slice(0, tagAt.index) : text
  const tail = tagAt ? text.slice(tagAt.index) : ''
  let placed = body.includes(NO_SUCH_CONTROL)
  let changed = false
  const lines = body.split('\n').map(line => {
    const kept: string[] = []
    for (const s of line.split(/(?<=[.!?])\s+/)) {
      if (s !== NO_SUCH_CONTROL && inventedControlIn(s)) {
        changed = true
        if (!placed) { kept.push(NO_SUCH_CONTROL); placed = true }
        continue
      }
      kept.push(s)
    }
    return kept.join(' ')
  })
  if (!changed) return text
  const out = lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]+$/gm, '').trim()
  return (out || NO_SUCH_CONTROL) + tail
}
