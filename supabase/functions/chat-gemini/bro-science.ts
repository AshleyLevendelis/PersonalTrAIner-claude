// ---------------------------------------------------------------------------
// GYM MYTHS GIVEN AS THE REASON (Builder E15, 10 Dec 2026, his live report): "Dropping the reps keeps the bar speed
// high while your connective tissue adapts, so you break the plateau without frying your nervous system." A coach a
// CSCS would sign does not explain training with these:
//   - a "fried", "drained" or "torched" nervous system from ordinary training (central fatigue from a normal session
//     is small and short-lived; what limits the next set is local fatigue and energy replenishment);
//   - flushing lactic acid, lactate, toxins or waste out of the muscles (lactate clears within the hour whatever you
//     do; light movement eases stiffness, it does not "flush" anything);
//   - "muscle confusion" / confusing the muscle (adaptation follows progressive overload, not novelty);
//   - connective tissue "adapting" BECAUSE the reps went down (tendon adaptation follows load over months).
// Measured over T1's 835 saved replies (reports/ai-coach-2026-12-0*, claude/builder-t1-testers): 2 nervous-system
// sentences of this kind, 9 "flush out the legs / soreness / fatigue", 0 of the others. Teaching that stands up
// ("late sessions leave your nervous system keyed up" before sleep, "an anatomical adaptation phase builds connective
// tissue") is not touched.
//
// WHAT HAPPENS: the myth sentence is taken out; "flush out the legs" keeps its advice and loses the myth ("loosen up the
// legs"). Never on safety wording (voice-pass's mustNotRewrite), never to an empty reply.
// ---------------------------------------------------------------------------

import { asksForAChange } from './hand-back.ts'

const FRIED_NERVOUS_SYSTEM =
  /\b(?:fry|fries|frying|fried|torch(?:es|ed|ing)?|drain(?:s|ed|ing)?|tank(?:s|ed|ing)?|nuk(?:e|es|ed|ing)|cook(?:s|ed|ing)?|wreck(?:s|ed|ing)?|smash(?:es|ed|ing)?)\s+(?:your|the|his|her|their)\s+(?:central\s+)?nervous system\b|\b(?:central\s+)?nervous system\s+(?:is|gets|'s|was|will be)\s+(?:\w+\s+)?(?:fried|cooked|shot|toast|wrecked|tanked|drained|smashed|fatigued|torched)\b|\bCNS\b\s*(?:is\s+|gets\s+)?(?:fried|fatigue|burnout|burn-out|drain|cooked|shot|toast|wrecked)/i
const FLUSH_WASTE = /\bflush(?:es|ed|ing)?\s+(?:out\s+)?(?:the\s+|your\s+|all\s+(?:that|the)\s+)?(?:lactic acid|lactate|toxins?|waste(?: products?)?|metabolic waste|metabolites)\b|\b(?:lactic acid|lactate)\b[^.!?]{0,40}\bflush/i
const MUSCLE_CONFUSION = /\bmuscle confusion\b|\bconfus(?:e|es|ing)\s+(?:the|your)\s+muscles?\b|\bkeep(?:s|ing)?\s+(?:the|your)\s+muscles?\s+guessing\b/i
const TISSUE_FROM_REPS = /\b(?:fewer|lower|drop(?:ping)?(?: the)?|less|cutting(?: the)?)\s+reps?\b[^.!?]{0,80}\bconnective tissue\b[^.!?]{0,30}\badapt|\bconnective tissue\b[^.!?]{0,30}\badapt[^.!?]{0,80}\b(?:fewer|lower|drop(?:ping)?(?: the)?|less)\s+reps?\b/i

const MYTHS = [FRIED_NERVOUS_SYSTEM, FLUSH_WASTE, MUSCLE_CONFUSION, TISSUE_FROM_REPS]

/** "flush out the legs", "flush out the soreness": the walk is good advice, the flushing is the myth. */
const FLUSH_LEGS = /\bflush(es|ing)?\s+out\s+(the|your)\s+(legs|muscles|body)\b|\bflush(es|ing)?\s+(the|your)\s+(legs|muscles)\s+out\b/gi
const FLUSH_SORENESS = /\bflush(es|ing)?\s+out\s+(?:the\s+|your\s+|some\s+of\s+the\s+|this\s+morning's\s+)?(soreness|stiffness|fatigue|tiredness|doms)\b/gi

/** The myth sentence it finds first, or null (for a gate and for the log). */
export function broScienceIn(text: string): string | null {
  for (const s of sentencesOf(text)) if (MYTHS.some(re => re.test(s))) return s
  return null
}

function sentencesOf(text: string): string[] {
  return (text ?? '').replace(/\[(?:QUICK_REPLIES|ACTION|LESSON):?[^\]]*\]/g, ' ').split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean)
}

/** The reply with myth sentences taken out and "flush out the legs" said plainly. Never empty, never safety wording. */
export function withoutBroScience(reply: string): string {
  if (!reply) return reply
  // "...gets the job done without frying your nervous system": the clause goes, the advice before it stays.
  let out = reply.replace(/,?\s+(?:and\s+|so\s+)?without\s+(?:fry|torch|drain|nuk|cook|wreck|smash|tank)\w*\s+(?:your|the)\s+(?:central\s+)?nervous system(?:\s+for\s+[^.!?,]+)?(?=[.!?,])/gi, '')
  for (const s of sentencesOf(out)) {
    if (!MYTHS.some(re => re.test(s))) continue
    out = out.replace(s, '').replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+/gm, '').replace(/\n{3,}/g, '\n\n')
  }
  out = out
    .replace(FLUSH_LEGS, (_m, ing1, det1, what1, ing2, det2, what2) => {
      const ing = ing1 ?? ing2
      return `${ing === 'es' ? 'loosens' : ing === 'ing' ? 'loosening' : 'loosen'} up ${det1 ?? det2} ${what1 ?? what2}`
    })
    .replace(FLUSH_SORENESS, (_m, ing, what) => `${ing === 'es' ? 'eases' : ing === 'ing' ? 'easing' : 'ease'} the ${what.toLowerCase()}`)
    .trim()
  return out ? out : reply
}

// ---------------------------------------------------------------------------
// HIS MAIN LIFT SWAPPED WHEN HE ASKED ONLY FOR A FIX (the same report): "I'd swap you to Conventional Deadlifts for a few
// weeks". His ruling 16 Nov 2026, "All three as you suggest": main lifts stay for the whole plan, accessories change at a
// new block. A main lift is changed only when HE asks to change it, so a reply that suggests swapping one he did not ask
// to change is sent back once with his ruling, and a stall's real options (progression-options.ts) are the answer.
// ---------------------------------------------------------------------------

const SWAP_VERB = /\b(?:swap|switch|change|replace|rotate|move)\s+(?:you|it|that|this|your|him|over)?\b[^.!?]{0,60}?\b(?:to|for|with|into|over to)\b/i
const HE_ASKED_CHANGE = /\b(?:swap|switch|change|replace|rotate|different|instead of|alternative|substitut\w*|something else|other exercise|another exercise|hate|can't do|cannot do|hurts?|pain)\b/i

/** The sentence suggesting a swap of one of his MAIN lifts when his message asked for no change to it, or null. */
export function unaskedMainLiftSwap(text: string, mainLifts: readonly string[], userMessage: string, priorCoach = ''): string | null {
  if (mainLifts.length === 0 || HE_ASKED_CHANGE.test(userMessage ?? '') || asksForAChange(userMessage ?? '')) return null
  const names = mainLifts.map(n => n.toLowerCase().replace(/s$/, ''))
  // What the conversation is about: his message, and the coach's message he is answering ("What's the fix?" answers a
  // reach-out naming the lift).
  const about = `${userMessage ?? ''}\n${priorCoach ?? ''}`.toLowerCase()
  for (const s of sentencesOf(text)) {
    if (!SWAP_VERB.test(s)) continue
    // A SESSION, A WORKOUT OR A DAY changed for another is not a lift changed for another (his report, 31 Dec 2026:
    // "swap today's workout for a Push session" was answered with a paragraph about weights).
    if (/\b(?:sessions?|workouts?|days?|(?:mon|tues|wednes|thurs|fri|satur|sun)day(?:'s)?)\b/i.test(s) && !names.some(n => s.toLowerCase().includes(n))) continue
    // The lift being changed is his main lift: named in the sentence, or the lift the conversation is about. A swap of
    // an accessory is not this check's business.
    const lower = s.toLowerCase()
    if (names.some(n => lower.includes(n) || about.includes(n))) return s
  }
  return null
}

export const MAIN_LIFT_SWAP_NUDGE =
  "(System: your last turn suggested changing one of his MAIN lifts, which he did not ask to change. His plan keeps its " +
  "main lifts for the whole plan; a main lift changes only when he asks. Answer him again now, in your own voice as his " +
  "coach texting, without suggesting a different main lift. If the lift has stalled, offer only one of the options " +
  "PATTERNS THE APP SEES lists for it, as one short question. Plain text, no headers, no bold.)"

// ---------------------------------------------------------------------------
// A SETTING OR MODE OFFERED THAT IS ALREADY ON, OR DOES NOT EXIST (Builder E15, 10 Dec 2026, E16's find in T1's q186, 6 Dec:
// a pregnant tester told "If you'd like, I can adjust your program settings to pregnancy mode so your sessions
// automatically account for these effort limits and exercise choices. Want me to update that for you?" Her plan
// already applies the pregnancy rules, and the app has no modes at all. The pattern: the coach offers to switch on what
// is on, or what is not there. So at the reply door an offer naming a "<something> mode" (the app has none), or offering
// to turn on the pregnancy rules while they are on, goes, with the short question after it that asks for it ("Want me
// to update that for you?"). Never to an empty reply; never on safety wording (the tics door's own guard).
// ---------------------------------------------------------------------------

const OFFER = /\b(?:want me to|shall i|should i|would you like(?: me)? to|do you want me to|i can|i could|i'll|if you(?:'d)? like|happy to)\b/i
const A_MODE = /\b[a-z-]+ mode\b/i
const PREGNANCY_ON = /\b(?:pregnancy|prenatal|pregnant)\b[^.!?\n]{0,40}\b(?:mode|settings?|rules|tick|switch|option|plan)\b|\b(?:switch|turn|set|put|adjust|update|change)\b[^.!?\n]{0,40}\b(?:pregnancy|prenatal|pregnant)\b/i
const ASKS_FOR_IT = /^(?:want me to|shall i|should i|do you want me to|would you like me to)\b[^.!?\n]{0,40}\b(?:update|switch|change|set|turn|do|make)\b[^.!?\n]{0,30}\?$/i

/** The offer sentence naming a mode the app does not have, or a pregnancy switch already on; null when none. */
export function offeredSettingThatIsOnOrAbsent(text: string, facts: { pregnant?: boolean }): string | null {
  for (const s of sentencesOf(text)) {
    if (!OFFER.test(s)) continue
    if (A_MODE.test(s)) return s
    if (facts.pregnant && PREGNANCY_ON.test(s)) return s
  }
  return null
}

/** The reply without that offer, and without the bare question that asks for it. */
export function withoutSettingOffer(reply: string, facts: { pregnant?: boolean }): string {
  if (!reply) return reply
  const bad = offeredSettingThatIsOnOrAbsent(reply, facts)
  if (!bad) return reply
  const all = sentencesOf(reply)
  const at = all.indexOf(bad)
  const next = all[at + 1]
  let out = reply.replace(bad, '')
  if (next && ASKS_FOR_IT.test(next)) out = out.replace(next, '')
  out = out.replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+/gm, '').replace(/\n{3,}/g, '\n\n').trim()
  return out ? out : reply
}
