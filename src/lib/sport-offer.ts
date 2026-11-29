// ---------------------------------------------------------------------------
// A REGULAR SPORT SAID WITH ITS DAYS IS OFFERED AS OTHER TRAINING, NEVER ONLY A MEMORY (his device test, 29 Nov 2026,
// W5). "I do Muay Thai on Tuesdays and Thursdays" was saved twice as a memory note that "never changes your plan",
// while Profile's Schedule went on saying "Other training: None yet" and the week was not built around the classes.
// The coach's prompt already names the other-training card for this; when the turn carried no card, the APP raises it
// (the same road as the pregnancy, allergy and pause offers), and nothing changes until it is tapped.
//
// Only what the setup reader is certain of: a sport it knows, on days it can read, not hedged ("I might start boxing"),
// not one occasion ("I've got a match on Saturday"), and not one already recorded under that name.
// ---------------------------------------------------------------------------
import type { ConcurrentActivity } from './types'
import { sportsIn } from './setup-sports'
import { isHedged } from './definite-mention'
import { offerWordsProblem } from './offer-rules'

// ONE EVENT, NOT A HABIT: "a match on Saturday", "next Thursday", "this Tuesday". The coach's card has its own
// one-occasion check; the app raising a card unasked holds a stricter line.
const ONE_EVENT = /\b(?:(?:a|my|the|one|our)\s+(?:\w+\s+)?(?:match|game|race|fight|bout|tournament|competition|grading|fixture|event|trial)|(?:next|this|last)\s+(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i
// A HABIT IN HIS WORDS: "I do", "I play", "I train", "classes", "every", a plural day ("Tuesdays"), "twice a week".
const HABIT = /\b(?:i|we)\s+(?:do|play|train|go\s+to|attend|teach|coach|box|swim|climb|row|cycle|ride)\b|\b(?:classes|sessions|training)\b|\b(?:every|each|weekly|usually|normally|regularly|twice|(?:mon|tues|wednes|thurs|fri|satur|sun)days)\b/i

export function sportToOffer(said: string, recorded: readonly ConcurrentActivity[] | null | undefined): ConcurrentActivity | null {
  if (!said || isHedged(said) || ONE_EVENT.test(said) || !HABIT.test(said)) return null
  if (offerWordsProblem('propose_concurrent_activity', said, { hedged: false })) return null
  const have = new Set((recorded ?? []).map(a => a.name.trim().toLowerCase()))
  return sportsIn(said).find(a => a.days.length > 0 && !have.has(a.name.trim().toLowerCase())) ?? null
}

/**
 * The memory note a sport would have been, kept out: the sport is offered as other training this turn, or is already
 * recorded as other training. A sport the app would NOT offer (hedged, one event) stays a note, so it is never lost.
 */
export function sportIsOtherTraining(said: string, recorded: readonly ConcurrentActivity[] | null | undefined): boolean {
  if (!said) return false
  if (sportToOffer(said, recorded)) return true
  const have = new Set((recorded ?? []).map(a => a.name.trim().toLowerCase()))
  return !isHedged(said) && sportsIn(said).some(a => have.has(a.name.trim().toLowerCase()))
}

const plain = (s: string) => s.toLowerCase().replace(/[“”"'’.,!?]/g, '').replace(/\s+/g, ' ').trim()

/** The same note again (W5: Muay Thai stored twice): its words or his quote already kept, read without case or quotes. */
export function alreadyNoted(note: { displayText: string; rawPhrase: string }, kept: readonly { display_text: string; raw_phrase?: string | null }[]): boolean {
  const d = plain(note.displayText), r = plain(note.rawPhrase)
  return kept.some(k => plain(k.display_text) === d || (!!r && plain(k.raw_phrase ?? '') === r))
}
