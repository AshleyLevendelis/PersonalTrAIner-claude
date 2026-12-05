// Its own file so the first screen never downloads it: only the chat (loaded on demand) reads it (test:bundle, first paint).
import { HEALTH_CONDITION_OPTIONS } from './health-conditions'

// ---------------------------------------------------------------------------
// A CONDITION SAID IN THE CHAT IS OFFERED, NEVER SAVED SILENTLY (his ruling 4 Dec 2026, "Offer it", after the AI testers'
// coach said "your profile has been updated to reflect that you're watching blood pressure" with nothing saved). The
// app raises the card the way it raises the pregnancy tick, only for the conditions on Profile's list (pregnancy has
// its own reader in health-conditions.ts), said about HIMSELF and not denied. Nothing is saved before the tap.
// ---------------------------------------------------------------------------

const SAID_CONDITION: [string, RegExp][] = [
  ['high_blood_pressure', /\b(?:high blood pressure|hypertension|hypertensive|blood pressure (?:tablets?|pills?|meds|medication)|(?:watch|watching|keep an eye on|lower|lowering) (?:my )?blood pressure|my blood pressure(?:'s| is) (?:high|up|raised))\b/],
  ['heart_condition', /\b(?:heart (?:condition|problem|disease|failure)|angina|arrhythmia|atrial fibrillation|a-?fib|had a heart attack|stent)\b/],
  ['diabetes', /\b(?:diabetes|diabetic|pre-?diabetes|pre-?diabetic)\b/],
  ['blood_thinners', /\b(?:blood thinners?|warfarin|apixaban|rivaroxaban|edoxaban|dabigatran|anticoagulants?)\b/],
]
// About himself: a first-person claim, his doctor or GP, a diagnosis, or a medicine he takes or started.
const ABOUT_HIM = /\b(?:i've|i have|i had|i'm|i am|i was|i got|i take|i started|i just started|i (?:also|do|currently|still) have|i live with|my (?:doctor|gp|nurse|consultant)|diagnosed|been told)\b|\bmy (?:blood pressure|heart|diabetes)\b/
// Denied, or someone else's: "I don't have diabetes", "I'm not diabetic", "my dad has diabetes".
const DENIED = /\b(?:don't|do not|no longer|never|isn't|not|without)\s+(?:have\s+|got\s+|on\s+|take\s+|a\s+)?(?:\w+\s+)?(?:high blood pressure|hypertension|diabet\w*|pre-?diabet\w*|heart|blood thinners?|warfarin)|\bmy (?:dad|mum|mom|mother|father|wife|husband|partner|son|daughter|brother|sister|nan|gran|grandma|grandad|friend)\b/

/** The Profile conditions (never pregnancy) his message says he has, in the options' order; [] when none or denied. */
// HAVING IT, NOT FEARING IT (the lead's review, 5 Dec 2026): "worried about getting diabetes", "trying to prevent
// diabetes", "not sure if I have diabetes" and "diabetes runs in my family" say nothing he has. A worry, a risk, a doubt
// or a family history in the same sentence before the condition (or "runs in" after it) is not a statement of having it.
const HEDGE_BEFORE = /(?:worr(?:ied|y|ying)|scared|afraid|concerned|nervous|anxious|prevent(?:ing)?|avoid(?:ing)?|risk|chance|not sure|unsure|don't know|do not know|wonder(?:ing)?|might|may|could|whether|in case|family history|getting|developing|heading (?:for|towards)|borderline|test(?:ed)? for|check(?:ed)? for)\b[^.?!]*$/
const HEDGE_AFTER = /^[^.?!]{0,30}\b(?:runs in|in (?:the|my) family|risk)\b/

// A DIAGNOSIS, NOT A TOPIC (the lead's re-review, 5 Dec 2026): "I have a question about diabetes", "I'm reading about
// hypertension", "I'm a diabetes nurse" and "a charity run for diabetes" named a condition without saying he has it.
// The condition must come DIRECTLY after a statement of having it ("I have", "I've got", "I'm", "I'm on", "I take",
// "I've just started", "diagnosed with", "my doctor / GP / nurse said I have"), only "a", "an", "type 1/2" or "mild"
// between (the lead's fourth review: "I've got a friend with diabetes", "I'm planning meals for diabetes" and "I'm doing
// a diabetes course" had offered), or straight after another condition he has just said he has.
const HAS_IT = /(?:\bi(?:'ve| have| had|'m| am| was)(?:\s+(?:got|been|also|now|just|had))?(?:\s+(?:on|taking|started|diagnosed with))?|\bi (?:also|do|currently|still) have|\bi live with|\bi (?:take|started|just started|got)|\bdiagnosed with|\bmy (?:doctor|gp|nurse|consultant)\s+(?:says?|said|told me|thinks?)(?:\s+that)?\s+i(?:'ve| have|'m| am| need to| should)?(?:\s+got)?)(?:\s+(?:a|an|type [12]|mild))?\s*$/
const AND_ANOTHER = /^\s*(?:,|and|&|plus|as well as)\s*(?:[a-z0-9'-]+\s+){0,2}$/
// A topic, a job or a cause in the words before or after it is not having it.
const TOPIC_BEFORE = /\b(?:question|questions|ask(?:ing)? about|read(?:ing)?|learn(?:ing)?|article|podcast|research|study(?:ing)?|course|doctor at|(?:a|my|his|her) (?:friend|dad|mum|mom|partner|wife|husband|client|patient|son|daughter|brother|sister) with|someone with|people with|work(?:ing)? (?:with|in|on)|charity|fundrais\w*|raising money|run for|walk for|ride for|sponsored)\b/
const TOPIC_AFTER = /^\s*-?\s*(?:nurse|nurses|specialist|clinic|ward|charity|research|awareness|team|educator|patients?|fundraiser|run|walk|ride|association|uk|friendly|course|diet plan|meals?)\b/

function saysHeHas(t: string, re: RegExp, earlierEnds: number[]): { yes: boolean; end: number } {
  const g = new RegExp(re.source, 'g')
  for (const m of t.matchAll(g)) {
    const sentenceStart = Math.max(t.lastIndexOf('.', m.index!), t.lastIndexOf('?', m.index!), t.lastIndexOf('!', m.index!), t.lastIndexOf('\n', m.index!)) + 1
    const before = t.slice(sentenceStart, m.index!)
    const after = t.slice(m.index! + m[0].length)
    if (HEDGE_BEFORE.test(before) || HEDGE_AFTER.test(after) || TOPIC_BEFORE.test(before) || TOPIC_AFTER.test(after)) continue
    // The medicine and blood-pressure phrases that carry their own "my" or verb ("my blood pressure is high", "had a
    // heart attack") read as said when they follow "I" or the start of the sentence.
    const selfSaid = /^(?:my |had |watch|keep|lower)/.test(m[0]) && /(?:^|\bi)\s*$/.test(before.trim() === '' ? '' : before)
    const chained = earlierEnds.some(e => e >= sentenceStart && e <= m.index! && AND_ANOTHER.test(t.slice(e, m.index!)))
    if (HAS_IT.test(before) || selfSaid || chained) return { yes: true, end: m.index! + m[0].length }
  }
  return { yes: false, end: -1 }
}

export function conditionsSaid(text: string): string[] {
  const t = (text ?? '').toLowerCase().replace(/[’]/g, "'")
  if (!ABOUT_HIM.test(t) || DENIED.test(t)) return []
  const found: string[] = []
  const ends: number[] = []
  // Twice over, so a condition said after another ("high blood pressure and diabetes") is read either way round.
  for (let pass = 0; pass < 2; pass++) {
    for (const [code, re] of SAID_CONDITION) {
      if (found.includes(code)) continue
      const r = saysHeHas(t, re, ends)
      if (r.yes) { found.push(code); ends.push(r.end) }
    }
  }
  return SAID_CONDITION.map(([code]) => code).filter(c => found.includes(c))
}

/** The chat's offer to add a condition (his ruling 4 Dec 2026, "Offer it", in the words he approved), and after. */
export const HEALTH_CONDITION_OFFER_WORDS = {
  offer: (names: string) => `Shall I add ${names} to 'What a doctor has said to watch' on your profile? Your sets stay at a comfortable effort (RPE 8 at most) and cardio at 7, and anything new about it goes to your GP.`,
  done: 'Added. You can change it on Profile.',
  failed: "I couldn't save that to your profile. Nothing has changed.",
}

/** A condition as said in the offer: "high blood pressure", "diabetes or pre-diabetes", "a heart condition". */
export function conditionOfferName(code: string): string {
  const label = HEALTH_CONDITION_OPTIONS.find(o => o.value === code)?.label ?? code
  return label.charAt(0).toLowerCase() + label.slice(1)
}
