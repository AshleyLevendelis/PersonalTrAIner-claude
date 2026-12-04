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
const ABOUT_HIM = /\b(?:i've|i have|i had|i'm|i am|i was|i got|i take|i started|i just started|my (?:doctor|gp|nurse|consultant)|diagnosed|been told)\b|\bmy (?:blood pressure|heart|diabetes)\b/
// Denied, or someone else's: "I don't have diabetes", "I'm not diabetic", "my dad has diabetes".
const DENIED = /\b(?:don't|do not|no longer|never|isn't|not|without)\s+(?:have\s+|got\s+|on\s+|take\s+|a\s+)?(?:\w+\s+)?(?:high blood pressure|hypertension|diabet\w*|pre-?diabet\w*|heart|blood thinners?|warfarin)|\bmy (?:dad|mum|mom|mother|father|wife|husband|partner|son|daughter|brother|sister|nan|gran|grandma|grandad|friend)\b/

/** The Profile conditions (never pregnancy) his message says he has, in the options' order; [] when none or denied. */
export function conditionsSaid(text: string): string[] {
  const t = (text ?? '').toLowerCase().replace(/[’]/g, "'")
  if (!ABOUT_HIM.test(t) || DENIED.test(t)) return []
  return SAID_CONDITION.filter(([, re]) => re.test(t)).map(([code]) => code)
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
