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
/** "not higher reps", "isn't about short rest": the coach correcting the story, not telling it. */
const NEGATED = /\b(?:not|isn't|aren't|wasn't|isnt|arent|no|never|rather than|instead of)\b[^.!?]{0,30}$/i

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

/** The retry: the facts, and what the weight is really from. */
export function doseClaimNudge(c: DoseClaim): string {
  const facts = c.lifts.slice(0, 3).map(d => `${doseWords(d)}${d.source_words ? `; its weight is ${d.source_words}` : ''}`).join('. ')
  return `Your reply said "${c.sentence}". That is not true of this plan: ${facts}. ${c.kind === 'high_reps' ? 'That is not higher reps.' : 'That is not short rest.'} Never explain a weight with a block reason its own reps and rest do not support. Rewrite the reply: give the weight's real source from WHERE THE WEIGHTS COME FROM, and if he says it is too light or too heavy, offer to set the weight he lifts (or ask what he lifted).`
}

/**
 * The last resort: the app's own words, built only from the facts. Known before any claim (a reply check's floor is
 * fixed for the turn), so it names the lift HE named, else the first lift of the week.
 */
export function doseClaimFloor(doses: DoseFact[] | null | undefined, userMessage: string | null): string {
  const d = (userMessage ? liftsNamedIn(userMessage, doses ?? []) : [])[0] ?? doses?.[0]
  if (!d) return "If a weight feels too light or too heavy, tell me what you lifted and I'll set that weight."
  const source = d.source_words ? ` Its weight is ${d.source_words}.` : ''
  return `${doseWords(d)}.${source} If it feels too light or too heavy, tell me what you lifted and I'll set that weight.`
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
