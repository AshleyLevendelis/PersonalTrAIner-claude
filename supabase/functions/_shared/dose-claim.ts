// ---------------------------------------------------------------------------
// A REASON THE LIFT'S OWN NUMBERS CONTRADICT (30 Nov 2026, Ashley's real chat).
//
// "The bench press weights seem too light for me." The plan: about 52.5 kg, 3 x 6-8, 120 s rest. The coach: "because
// this block uses higher reps and shorter rest to build your base ...". 6-8 reps is not higher reps and 2 minutes is
// not short rest. The app's real reason (no barbell bench in his history, so an estimate) reaches the coach now
// (lift_doses, src/lib/coach-load-source.ts), and the prompt forbids a periodisation story the numbers do not support.
// This is the part code can check: a sentence that explains a lift by HIGH REPS or SHORT REST, where every lift it
// can be about has reps and rest that say otherwise, is refused, retried with the facts, and floored.
//
// What a claim is about: the lifts named in the sentence, else in the reply, else in his message. With none named it
// is a claim about the block, and is refused only when every loaded lift this week contradicts it. Where several lifts
// match ("bench" in a week with a flat and an incline bench), it is refused only when EVERY one contradicts it.
//
// Thresholds (CSCS, mine): "higher reps" needs a range reaching 12 or more (a hypertrophy-endurance range); 10 at the
// top is ordinary hypertrophy work, never "higher reps". "Short rest" needs 60 s or less; 90 s or more is a full rest.
// Between the two (61-89 s, 11 reps) nothing is refused: the claim is arguable there and the check stays out of it.
//
// Zero imports: the chat function (Deno) and the gates (Node) read the same file.
// ---------------------------------------------------------------------------

export interface DoseFact {
  name: string
  sets?: number
  reps: string
  rest_s: number | null
  source_words?: string
}

export interface DoseClaim {
  kind: 'high_reps' | 'short_rest'
  sentence: string
  lifts: DoseFact[]
}

const HIGH_REPS = /\b(?:higher|high|more|lots of|plenty of)[- ](?:reps?|repetitions?)\b|\bhigh[- ]rep\b|\brep[- ]heavy\b|\bmuscular endurance\b|\b(?:lighter|light) (?:weights?|loads?) (?:and|for|with) (?:more|higher) reps\b/i
const SHORT_REST = /\b(?:shorter|short|less|minimal|reduced|brief|quick)(?: rest| recovery)(?: periods?| times?)?\b|\brests? (?:is|are) (?:kept )?(?:short|shorter)\b/i
/** "not higher reps", "don't drop to higher reps": the coach correcting the story or advising against it. */
const NEGATED = /\b(?:not|isn't|aren't|wasn't|isnt|arent|no|never|rather than|instead of|don't|dont|doesn't|doesnt|won't|wont|didn't|didnt|avoid|without)\b[^.!?]{0,30}$/i
/**
 * THE SCHEME GIVEN AS THE REASON (the lead's review of round 7, M7): a sentence only counts when it explains something
 * BY the rep or rest scheme: a cause word ("because", "that's why", "since") or the block described as doing it ("this
 * block uses higher reps"). "Aim for more reps first", "add a high-rep back-off set" and "shorter rest would cost you
 * reps" are advice, not a reason, and are never touched.
 */
const AS_REASON = /\b(?:because|since|that's why|thats why|that is why|which is why|due to|the reason|reason is)\b|\b(?:this|the|your|current) (?:block|phase|cycle|programme|program)(?:'s)? (?:uses|is|has|focuses|calls|keeps|runs|works|sticks|emphasi[sz]es|prioriti[sz]es)\b/i

const EQUIPMENT = new Set(['barbell', 'dumbbell', 'dumbbells', 'machine', 'cable', 'smith', 'flat', 'seated', 'standing', 'kettlebell', 'ez', 'bar', 'lever'])
const GENERIC_TAIL = new Set(['press', 'raise', 'row', 'curl', 'extension', 'fly', 'flye'])

/** The phrases that name a lift in ordinary speech: "Barbell Bench Press" is "bench press" and "bench". */
function namesOf(lift: string): string[] {
  const core = lift.toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter(w => w && !EQUIPMENT.has(w))
  const out = new Set<string>()
  if (core.length) out.add(core.join(' '))
  if (core.length >= 2 && GENERIC_TAIL.has(core[core.length - 1])) out.add(core.slice(0, -1).join(' '))
  return [...out].filter(n => n.length >= 4)
}

function liftsNamedIn(text: string, doses: DoseFact[]): DoseFact[] {
  const lower = ` ${text.toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ')} `
  return doses.filter(d => namesOf(d.name).some(n => lower.includes(` ${n} `) || lower.includes(` ${n}s `) || lower.includes(` ${n}es `)))
}

export function repsTop(reps: string): number | null {
  const nums = (reps.match(/\d+/g) ?? []).map(Number)
  return nums.length ? Math.max(...nums) : null
}

function contradicts(kind: DoseClaim['kind'], d: DoseFact): boolean {
  if (kind === 'high_reps') { const top = repsTop(d.reps); return top != null && top <= 10 }
  return d.rest_s != null && d.rest_s >= 90
}

function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean)
}

export function detectDoseClaim(reply: string, doses: DoseFact[] | null | undefined, userMessage: string | null = null): DoseClaim | null {
  if (!reply || !doses || doses.length === 0) return null
  const inReply = liftsNamedIn(reply, doses)
  const inMessage = userMessage ? liftsNamedIn(userMessage, doses) : []
  for (const sentence of sentencesOf(reply)) {
    for (const [kind, re] of [['high_reps', HIGH_REPS], ['short_rest', SHORT_REST]] as const) {
      const m = re.exec(sentence)
      if (!m) continue
      if (NEGATED.test(sentence.slice(0, m.index))) continue
      if (!AS_REASON.test(sentence)) continue
      const named = liftsNamedIn(sentence, doses)
      const about = named.length ? named : inReply.length ? inReply : inMessage
      if (about.length > 0) {
        if (about.every(d => contradicts(kind, d))) return { kind, sentence, lifts: about }
      } else if (doses.every(d => contradicts(kind, d))) {
        // A claim about the block with no lift named: false only when every loaded lift this week says otherwise.
        return { kind, sentence, lifts: doses }
      }
    }
  }
  return null
}

const restWords = (s: number | null) => s == null ? 'no set rest' : s % 60 === 0 ? `${s / 60} minute${s === 60 ? '' : 's'}` : `${s} seconds`
const doseWords = (d: DoseFact) => `${d.name} is ${d.sets ? `${d.sets} x ` : ''}${d.reps} reps with ${restWords(d.rest_s)} rest`

/** One line from the facts, about a lift HE named; null when he named none (never a floor about another lift). */
export function doseFactLine(doses: DoseFact[] | null | undefined, userMessage: string | null): string | null {
  const d = (userMessage ? liftsNamedIn(userMessage, doses ?? []) : [])[0]
  if (!d) return null
  const source = d.source_words ? ` Its weight is ${d.source_words}.` : ''
  return `${doseWords(d)}.${source} If it feels too light or too heavy, tell me what you lifted and I'll set that weight.`
}

const NO_LIFT_LINE = "If a weight feels too light or too heavy, tell me what you lifted and I'll set that weight."

/**
 * THE REPLY DOOR (the lead's review of round 7): every sentence that gives a rep or rest scheme the lift's own numbers
 * contradict as the reason for a weight is taken out, and nothing else is touched. The caller runs it only on a reply
 * that is not safety or medical wording. A reply left with nothing in it gets the facts about the lift he named, or a
 * line that names no lift.
 */
export function withoutFalseDoseReason(reply: string, doses: DoseFact[] | null | undefined, userMessage: string | null = null): string {
  if (!reply || !doses || doses.length === 0) return reply
  let out = reply
  for (let i = 0; i < 6; i++) {
    const c = detectDoseClaim(out, doses, userMessage)
    if (!c) break
    const at = out.indexOf(c.sentence)
    if (at < 0) break
    out = (out.slice(0, at) + out.slice(at + c.sentence.length)).replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+/gm, '').replace(/\n{3,}/g, '\n\n').trim()
  }
  if (out === reply) return reply
  return out || doseFactLine(doses, userMessage) || NO_LIFT_LINE
}

/**
 * A DOSE CHANGE WITH NO NUMBER IN IT (exam run of 3 Dec 2026: "The bench press weights seem too light for me" reached
 * the dose card with no sets, reps or weight). There is nothing to tap yet, so it is not offered: the coach says where
 * the weight comes from and asks what he lifted, and the card comes on his number. True when the call carries none.
 */
export function doseCallHasNoNumber(args: Record<string, unknown> | null | undefined): boolean {
  const given = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0) || (typeof v === 'string' && /\d/.test(v))
  const a = args ?? {}
  return !given(a.sets) && !given(a.reps) && !given(a.weight_kg)
}

/** The app's own words when a dose change came with no number: the lift's source, then the ask. */
export function doseNoNumberLine(doses: DoseFact[] | null | undefined, userMessage: string | null): string {
  return doseFactLine(doses, userMessage) ?? NO_LIFT_LINE
}

/** Reads the client's lift_doses, keeping only well-formed rows: an older client sends none, and none checks nothing. */
export function readLiftDoses(raw: unknown): DoseFact[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((r): r is DoseFact => !!r && typeof r === 'object'
    && typeof (r as DoseFact).name === 'string' && typeof (r as DoseFact).reps === 'string'
    && ((r as DoseFact).rest_s === null || typeof (r as DoseFact).rest_s === 'number'))
    .slice(0, 40)
}

/** The prompt block: each loaded lift's dose and the app's source for its weight, and what to do with it. */
export function liftDosesBlock(doses: DoseFact[]): string {
  if (doses.length === 0) return ''
  const lines = doses.map(d => `- ${doseWords(d)}${d.source_words ? `. Weight: ${d.source_words}` : ''}`)
  return `=== WHERE THE WEIGHTS COME FROM ===
Each loaded lift this week, its real dose, and the app's OWN source for its weight (today's row as today's card shows it):
${lines.join('\n')}
When they ask why a weight is what it is, or say it feels too light or too heavy, the source above IS the reason: say it plainly ("there's no barbell bench in your history yet, so the app started it from an estimate"). NEVER explain a weight with a block or phase reason ("higher reps", "shorter rest", "building your base", "priming connective tissue", "before heavier loads") unless that lift's own reps and rest above show it; 6-8 reps at two minutes' rest is neither higher reps nor short rest. Then put it right: if they gave a number, offer propose_exercise_dose for that lift with that weight (the card offers Just today and Whole block); if they gave none, ask what they lifted, or would like, for it. One question, no lecture.`
}

// ---------------------------------------------------------------------------
// A PHYSIOLOGY STORY GIVEN AS THE CAUSE (3 Dec 2026, Ashley's noon message, reshaped on the lead's review): "Holding at
// 95kg for 3 sessions is totally normal, your nervous system just needs a fresh stimulus to break the plateau." He had
// done exactly what the app prescribed; the APP held the weight.
//   - UNPROMPTED (a reminder, an opener): any plateau, stall, CNS, nervous-system or stimulus talk refuses the line,
//     negated or not ("Don't worry, your nervous system just needs..." is the same story). The fixed sentence goes.
//   - CHAT: only a sentence ASSERTING his lift has plateaued or stalled is taken out, and only when the app's data
//     shows the plan held that lift and he has not raised being stuck with a lift in his last three turns. Teaching
//     ("a deload lets your nervous system recover") is never touched, and a strip that would empty the reply keeps it.
// ---------------------------------------------------------------------------
const UNPROMPTED_CAUSE = /\bplateau(?:s|ed|ing)?\b|\bstall(?:s|ed|ing)?\b|\bnervous system\b|\bCNS\b|\b(?:fresh|new) stimulus\b|\bmuscle confusion\b|\b(?:body|muscles) (?:has|have) adapted\b/i

/** Does an unprompted line give a plateau or physiology cause? No exemption: the app never gave one. */
export function namesInventedCause(text: string): boolean {
  return UNPROMPTED_CAUSE.test(text ?? '')
}

/** The invented CAUSE a chat sentence may give: never "stuck" or "stalled" alone (the lead's re-review, 3 Dec 2026). */
const CHAT_CAUSE = /\bplateau(?:s|ed|ing)?\b|\bnervous system\b|\bCNS\b|\b(?:fresh|new) stimulus\b/i
const STUCK_WORDS = /\bstuck\b|\bplateau|\bstall|\bno progress\b|\bnot progress|\bnot (?:going|moving) up\b|\bsame weight\b/i
const LIFT_WORDS = /\b(?:lift|lifts|lifting|weight|weights|kg|lbs?|reps?|sets?|bench|squat|deadlift|press|row|curl|pull-?ups?|progress|stronger|strength|pb|pr)\b/i

/** He raised being stuck WITH A LIFT in one of these turns ("stuck at home this week" is not). */
export function heRaisedStall(turns: (string | null | undefined)[], heldLifts: string[] = []): boolean {
  return turns.some(t => !!t && STUCK_WORDS.test(t) && (LIFT_WORDS.test(t) || heldLifts.some(l => namesOf(l).some(n => t.toLowerCase().includes(n)))))
}

/**
 * The chat door: a sentence giving an invented CAUSE (plateau, nervous system, CNS, fresh stimulus) for a lift the plan
 * HELD goes: the sentence names that lift, or names no lift while his message is about it. Nothing else is touched:
 * "stuck" or "stalled" alone, advice about a real stall on another lift, teaching, a negated "this isn't a plateau".
 * Never when he raised being stuck with a lift in his last three turns, and never to an empty reply.
 */
export function withoutInventedCause(reply: string, ctx: { userTurns: (string | null | undefined)[]; heldLifts: string[] }): string {
  if (!reply || ctx.heldLifts.length === 0 || heRaisedStall(ctx.userTurns, ctx.heldLifts)) return reply
  const held = ctx.heldLifts.map(l => ({ name: l, reps: '', rest_s: null }))
  const message = ctx.userTurns[ctx.userTurns.length - 1] ?? ''
  const messageAboutHeld = liftsNamedIn(message, held).length > 0
  const namesAnyLift = (t: string) => /\b(?:bench|squat|deadlift|press|row|curl|lunge|pull-?up|chin-?up|rdl|thrust)\w*\b/i.test(t)
  let out = reply
  for (const sentence of sentencesOf(reply)) {
    const m = CHAT_CAUSE.exec(sentence)
    if (!m) continue
    if (NEGATED.test(sentence.slice(0, m.index))) continue
    // ...or right after it, in the same clause ("a plateau? not at all", "plateau it is not").
    if (/^[^,.;!]{0,12}?\b(?:not|isn't|isnt|no)\b/i.test(sentence.slice(m.index + m[0].length))) continue
    const aboutHeld = liftsNamedIn(sentence, held).length > 0 || (!namesAnyLift(sentence) && messageAboutHeld)
    if (!aboutHeld) continue
    out = out.replace(sentence, '').replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+/gm, '').replace(/\n{3,}/g, '\n\n')
  }
  out = out.trim()
  return out ? out : reply
}
