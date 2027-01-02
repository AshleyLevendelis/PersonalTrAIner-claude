import { plainTyped } from '@/lib/typed-text'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { MessageCircle, Send, Check, AlertTriangle, Mic } from 'lucide-react'
import { splitQuestion } from '@/lib/onboarding-question'
import { useViewportInset } from '@/hooks/useViewportInset'
import { keepsComposerFocus, refocusComposer } from '@/lib/composer-focus'
import { describeActivity } from '@/lib/concurrent-activity'
import { SlotChipsCard } from './SlotChipsCard'
import { HealthScreenCard, type HealthScreenAnswer } from './HealthScreenCard'
import { namesASign } from '@/lib/gp-hold'
import { CRISIS_LINE, saysCrisis } from '@/lib/crisis'
import { SlotNumericCard } from './SlotNumericCard'
import {
  ONBOARDING_SLOTS,
  getSlotDef,
  buildSlotCatalog,
  missingRequiredSlots,
  unconfirmedOptionalSlots,
  openSlotsInOrder,
  isSlotRequired,
  isSlotApplicable,
  canDeclineSlot,
  CARD_ONLY_SLOTS,
  isHealthScreenSlot,
  NEVER_BLOCKING_SLOTS,
  APP_ONLY_SLOTS, namesActivityLevel,
  assembleProfile,
  toggleValue,
  multiSelection,
  numericGroupFor,
  setupScreenCount,
  liftBoxesDue,
  isKnownLiftSlot,
  initialSlotValues,
  isStartingFromNothing,
  detectAllergenTags,
  isStuckMessage,
  DIETARY_OPTIONS,
  displaySlotValue,
  typedSkipKeys,
  setupStepLine,
  editPromptFor,
  cardQuestion,
  whyFor,
  FOOD_HALF_LINE,
  saysPregnant,
  pregnancyAnswered,
  type OnboardingSlotValues,
  type SlotKey,
  type SlotDef,
} from '@/lib/onboarding-slots'
import { measureParserFor, liftSetInUserWords, ageOn, todayLocal } from '@/lib/body-units'
import { detectFoodExclusions, mergeFoodsToAvoid, isFoodToAvoid } from '@/lib/food-exclusions'
import { splitFoodList, isPlainNone, isPlainSkip, readFoodList, unreadFoodLine } from '@/lib/food-list'
import { allergenFilterReceipt, beginnerLiftsSetAside, setupHealthQuestionLine, liftSetsAsk, liftNeedsASet, liftWhichOne } from '@/lib/coach-voice'
import { bareLiftWeight, coachAskedSetupQuestion, dropCoachQuestions, namedLiftSets, oneSetupQuestion, withoutQuestions } from '@/lib/onboarding-one-question'
import { implausibleLifts } from '@/lib/lift-plausibility'
import { ceilingIsInUserWords, isCeilingSlot } from '@/lib/onboarding-ceiling-capture'
import { parseKitSlot, kitStatementInUserWords } from '@/lib/kit-list'
import { closeOutOpenQuestions, closeOutTrailingQuestions, COMPLETE_MESSAGE } from '@/lib/onboarding-completion'
import { chooseCard, questionAsksSlot, questionPartOf } from '@/lib/onboarding-chip-match'
import { activityFromSteps, mealCountIn, sameContextNote, mergePendingGoal, sessionLengthNote, snackAnswerIn, trainingDaysIn } from '@/lib/onboarding-capture'
import { cleanSetupReply } from '@/lib/setup-reply-clean'
import { sportsIn, mergeSports, parseSportsSlot, formatSportsSlot } from '@/lib/setup-sports'
import { contextNoteText } from '@/lib/save-reply'
import { healthSafetyQuestion } from '@/lib/setup-health-question'
import type { SessionDuration } from '@/lib/types'
import { addParkedQuestion, saveParkedQuestions } from '@/lib/parked-questions'
import {
  loadOnboardingDraft,
  saveOnboardingDraft,
  emptyDraft,
  type OnboardingDraft,
  type DraftMessage,
  type PendingContextFact,
  type PendingGoal,
} from '@/lib/onboarding-draft-store'
import type { UserProfile } from '@/lib/types'
import { buildOnboardingIntro } from '@/lib/first-run-intro'
import { isUnderMinimumAge } from '@/lib/minimum-age'
import { UnderAgeScreen } from './UnderAgeScreen'

// ---------------------------------------------------------------------------
// THE onboarding. Ashley's call: one way in, the conversation — the
// step-by-step questionnaire and the chooser that offered it are gone.
//
// The cost of being the only door, stated plainly because it is now load-
// bearing: if onboarding-chat or Gemini is unreachable, a NEW user cannot
// create a profile at all. There is no second path to fall back to. The
// composer stays live and says so on failure, but a sustained outage means
// no new signups. Existing users are unaffected — they already have a
// profile and never see this screen.
//
// The contract with onboarding-chat mirrors the app's established "the edge
// function describes, the client executes" shape:
//
//   - EVERY value the model maps from free text is re-validated here against
//     the slot definition before it's recorded. A value outside the closed
//     set is never stored — the user gets the real chips instead (fail loud;
//     the precedent is the almond-crusted-cod qualifier drop documented in
//     chat-gemini's allergen block, where silent resolution lost meaning).
//   - Every value the model MAPS from free text renders a visible receipt
//     line — never a silent write. A tapped chip gets no receipt: nothing was
//     mapped, and the user's own message bubble already states the value. See
//     applySlot.
//   - Every slot write persists the draft, so a refresh at slot 7 of 20
//     resumes with slots 1-6 intact. Context facts / goals volunteered
//     mid-conversation queue in the draft; App.tsx flushes them after the
//     profile insert produces an id.
//   - Completion is client-gated: complete_onboarding is refused (with a
//     visible list of what's missing) until every required slot validates
//     and every ask-anyway slot — injuries above all — was explicitly
//     answered or skipped. Only then does the review card render, and only
//     its button calls onComplete → the SAME atomic generate-then-insert
//     generate-then-insert pipeline.
//
// State-threading note: slot writes and the follow-up request to the model
// happen in the same tick (a chip tap records the value AND sends the turn),
// so everything works on an explicit working copy (WorkingState) that is
// committed to React state once — the state the model receives always
// includes the value that was just recorded, never one render behind.
// ---------------------------------------------------------------------------

interface ChatMsg extends DraftMessage {
  /** Local-only marker for the small "✓ Recorded" receipt rows. */
  isReceipt?: boolean
}

interface WorkingState {
  values: OnboardingSlotValues
  confirmed: Set<string>
  pendingContextFacts: PendingContextFact[]
  pendingGoals: PendingGoal[]
  /** Questions the coach has parked this conversation — see parked-questions.ts. */
  parkedQuestions: string[]
  newMessages: ChatMsg[]
  openReview: boolean
  resolveCards: Set<string>
  /**
   * Slots this turn changed to a DIFFERENT value than they already held —
   * i.e. the user corrected something. present_slot is refused for an
   * answered slot (it stops the model re-asking what it already knows), and
   * that refusal was also swallowing the one re-ask that is legitimate:
   * "you picked Advanced, let's fix that — which one is you?". Ashley's
   * ruling, 30 Aug 2026: show the buttons again, because tapping is how the
   * wrong answer got in and it should be how it gets out.
   */
  corrected: Set<string>
  /**
   * Slots whose OLDER unanswered card has just been replaced by a newer one
   * further down. The coach asked again, so the chips moved with the question
   * (test log M2: after a detour the re-asked question had no chips, because
   * the only card for it was on the first asking, by then off screen). The old
   * message keeps its `slotCard` — the stall-breaker counts how many times a
   * slot has been asked by reading it — and simply stops rendering one.
   */
  supersedeCards: Set<string>
}

/** A "let's change that" prompt opened from the summary and not yet answered or put away. */
const isOpenEdit = (m: DraftMessage) => !!m.slotCardEditing && !m.slotCardResolved

/** An unanswered card that is still the one on screen for its question. */
const isLiveCard = (m: DraftMessage) => !!m.slotCard && !m.slotCardResolved && !m.slotCardSuperseded

const RECEIPT_PREFIX = '✓ '
/** The phone stops waiting for the setup coach after this long (the server ends its own turn well before it). */
const ONBOARDING_TURN_TIMEOUT_MS = 45000
/** When the coach took too long, not when it failed: said differently so the two can be told apart. */
/** The setup coach's server answered "I ran out of time" (504 with error_type "timeout"), not "I failed". */
export function serverSaysTooSlow(status: number, body: { error_type?: string } | null): boolean {
  return status === 504 && body?.error_type === 'timeout'
}
const COACH_TOO_SLOW_SAVED = 'Your coach took too long to answer just then, but your answer is saved.'
const BACK_IN_BOX = 'Your message is back in the box: tap send to try again.'
const COACH_TOO_SLOW_RESEND = `Your coach took too long to answer just then, so that didn’t go through. ${BACK_IN_BOX}`

// Shown on resume, and NEVER persisted — see toDraftMessages.
const RESUME_BANNER = "Welcome back — picking up right where we left off. Say anything and we'll carry on."

/**
 * The transcript as it should be SAVED.
 *
 * The resume banner is generated fresh on every mount, so persisting it meant
 * each refresh saved the previous one and appended a new one — five refreshes
 * left five "Welcome back" bubbles stacked in the conversation, permanently,
 * because the draft carried them forward. Filtering on the way out also heals
 * drafts that already accumulated them, since a loaded transcript is written
 * straight back on the next save.
 */
function toDraftMessages(messages: ChatMsg[]): DraftMessage[] {
  return messages
    .filter(m => m.content.trim().length > 0 && m.content !== RESUME_BANNER)
    // An edit prompt that is still open is not saved. "Which row is being
    // changed" lives in memory only, so after a reload nothing would hide the
    // summary and the prompt would sit above it with no way to tell it was
    // live. The answer being edited is untouched either way (see handleEditSlot).
    .filter(m => !isOpenEdit(m))
    // asksSlot RIDES ALONG. It was missing from this list, so a turn that
    // asked about a slot WITHOUT a card — the scripted opener's "what should
    // I call you?" is the built-in one — lost that fact on every reload, and
    // the composer's "what is on screen" lookup went blind. The DraftMessage
    // type has always declared the field; only this mapper dropped it.
    // slotCardSuperseded rides along for the same reason: without it a reload
    // would bring back the old copy of a card that had moved.
    .map(({ role, content, slotCard, slotCardResolved, slotCardSuperseded, slotCardEditing, asksSlot }) =>
      ({ role, content, slotCard, slotCardResolved, slotCardSuperseded, slotCardEditing, asksSlot }))
}


function coerceSlotValue(def: SlotDef, raw: string): unknown {
  if (def.control === 'multi') {
    const trimmed = raw.trim()
    if (trimmed === '' || /^(none|no|nothing)$/i.test(trimmed)) return []
    return trimmed.split(',').map(s => s.trim()).filter(Boolean)
  }
  if (def.key === 'knowsWorkingLifts' || def.key === 'includeSnacks') return raw.trim() === 'true'
  if (def.key === 'mealsPerDay') return Number(raw)
  // FEET AND STONE, INTO THE cm AND kg THE APP STORES. Ashley's ruling:
  // accept both and convert, rather than making someone go and look up their
  // height in centimetres. This is the one funnel every path goes through —
  // the labelled card, the model's set_slot, and the typed-text backstop — so
  // the conversion cannot be applied on one route and missed on another.
  //
  // A conversion happens ONLY when the input names its unit. A bare 70 stays
  // 70 and fails the 100-250 bound, exactly as it always did: guessing whether
  // it meant centimetres or inches would be the same offence as the lift-weight
  // mix-up this session started with. See body-units.ts.
  const measure = measureParserFor(def.key)
  if (measure) {
    const parsed = measure(raw)
    if (parsed) return String(parsed.value)
    // A LIFT IS ONLY EVER TAKEN FROM A SET (his ruling, 11 Nov 2026). A bare "100" is a number, so it would pass the
    // bounds and be kept as a ten-rep weight whatever it was. Empty fails every lift's bounds: it is asked about.
    if (isKnownLiftSlot(def.key)) return ''
  }
  return raw.trim()
}

/** The "(from 5'10\")" a receipt owes when a value was converted. Empty when they typed the app's own unit and there is nothing to read back. */
function conversionNoteFor(def: SlotDef, raw: string): string | undefined {
  const measure = measureParserFor(def.key)
  return measure ? measure(raw)?.from : undefined
}

/**
 * The app's own key vocabulary is camelCase; the model sometimes emits
 * snake_case (present_slot('recovery_capacity') was observed live, and got
 * silently dropped — getSlotDef found nothing, so the chips just never
 * rendered). Cheap, safe recovery: try the camelCase conversion before giving
 * up. Never invents a match that isn't in the catalog.
 */
function normalizeSlotKey(rawKey: string): string {
  if (getSlotDef(rawKey)) return rawKey
  const camel = rawKey.replace(/_([a-zA-Z])/g, (_, c: string) => c.toUpperCase())
  return getSlotDef(camel) ? camel : rawKey
}

/**
 * Live transcripts repeatedly showed the model failing to call set_slot for
 * text that matched a just-shown chip's label character-for-character —
 * "Functional / Athletic", "Getting By", "Not For Me" — even after reacting
 * to it in prose. The conversation then re-asked the same question, several
 * times in some transcripts, because nothing was ever recorded.
 *
 * This is the one case the app can resolve with total certainty without the
 * model's help: if what they typed is EXACTLY one of the options already on
 * screen, record it — same guarantee a tap gives, just typed instead. Bails
 * (returns undefined) on anything short of an exact match; ambiguous free
 * text still goes to the model, same as always.
 */
/**
 * WHICH LIFT DID THEY ACTUALLY NAME?
 *
 * Reported live: the coach asked for "squat, bench, and deadlift" in one
 * sentence, Ashley typed "100, 150", and the app recorded Squat 100 and Bench
 * 150 — the mapping inferred from the order the QUESTION happened to list
 * them in. Nobody said 100 was a squat.
 *
 * That is not a cosmetic slip. These three slots set `load_source:
 * 'known_weight'`, the most-trusted basis in the app: it outranks the
 * population estimate and skips the "starting light" hedge entirely. So a
 * mis-assigned number becomes a CONFIDENT wrong load for a whole mesocycle.
 *
 * The existing never-invent rules govern VALUES ("a number you supplied is
 * indistinguishable from a number they reported the moment it is written").
 * This is one level up — the ASSIGNMENT of a stated value to a field was
 * invented, and nothing covered it. The prompt now forbids it; this is the
 * backstop, because a prompt is advisory and this writes the load basis.
 */
const LIFT_SLOT_WORDS: Partial<Record<SlotKey, RegExp>> = {
  knownSquatKg: /\bsquat/i,
  knownBenchKg: /\bbench|\bpress\b/i,
  knownDeadliftKg: /\bdead\s?lift|\bdeads?\b/i,
}

/**
 * The app's own line above the three lift boxes when she has just said she
 * knows her numbers (19 Oct 2026, her live test: the coach said "Got those
 * numbers down." and asked nothing). Leaving a box empty is an answer.
 */
// ASKS FOR A SET, NOT A BARE NUMBER (his ruling, 11 Nov 2026, "Weight and reps"): the app works out the plan's number.
const LIFT_BOXES_ASK = liftSetsAsk()

/** Every slot a card has been put on screen for, answered or not. */
const cardedSlots = (msgs: readonly { slotCard?: string }[]) => msgs.flatMap(m => (m.slotCard ? [m.slotCard] : []))

/** True when this turn would write a lift weight the user never tied to that lift. */
function isUnnamedLiftWrite(key: SlotKey, userText: string, liftWritesThisTurn: number): boolean {
  const namer = LIFT_SLOT_WORDS[key]
  if (!namer) return false
  if (namer.test(userText)) return false // they said the word — that is stated, not inferred
  // One lift asked, one number given, nothing else pending: unambiguous.
  return liftWritesThisTurn > 1
}

function tryExactLabelMatch(def: SlotDef, raw: string, labelOnly = false): unknown {
  const trimmed = raw.trim()
  if (!trimmed || !def.options) return undefined
  const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  // labelOnly drops the raw-value branch — used for volunteered capture
  // below, where there's no on-screen question to make a bare internal
  // value like "2" or "true" an obviously confident answer the way it is
  // when a matching chip card is actually pending.
  const findOption = (text: string) => def.options!.find(o => sameText(o.label, text) || (!labelOnly && sameText(String(o.value), text)))

  if (def.control === 'single') {
    const hit = findOption(trimmed)
    return hit ? coerceSlotValue(def, String(hit.value)) : undefined
  }

  if (def.control === 'multi') {
    // An unambiguous skip is a real answer, same as the model-facing coercion.
    if (/^(none|no|nothing|none of these|n\/a)$/i.test(trimmed)) return []
    const parts = trimmed.split(',').map(p => p.trim()).filter(Boolean)
    if (parts.length === 0) return undefined
    const values: string[] = []
    for (const part of parts) {
      const hit = findOption(part)
      if (!hit) return undefined // any unmatched part — don't guess, let the model interpret the whole thing
      values.push(String(hit.value))
    }
    return values
  }

  return undefined
}

/**
 * Ashley's ruling: if someone volunteers a value before the app has asked
 * for it, capture it rather than dropping it and asking again later — the
 * questionnaire behavior the conversation exists to escape.
 *
 * Scoped deliberately narrow: only closed-set slots (numeric/text slots
 * have no confident deterministic mapping — that's still the model's job),
 * only slots that are currently APPLICABLE (isSlotApplicable respects
 * requiredIf — this never fills a slot that doesn't apply to this person's
 * plan yet, e.g. a known-lift number before the app even knows they'll be
 * lifting barbells) and not yet confirmed, and label-only (see
 * tryExactLabelMatch's labelOnly param above).
 *
 * If more than one eligible slot's label matches the same text, that's
 * genuinely ambiguous, not confident — bail and let the model use real
 * conversational context instead. Two real collisions exist in this
 * catalog today: "Mediterranean" is both a diet type and a cuisine, and
 * "none"/"nothing" is a valid empty-answer for four different multi-selects
 * (trainingDays, injuries, dietaryPreferences, favoriteCuisines) — both are
 * exactly the shape of thing this must refuse to guess at.
 *
 * That cross-slot check alone isn't enough, though: it only catches a
 * SHARED label, not a single slot's label coincidentally being a plausible
 * answer to some OTHER, un-carded question. The prompt groups two asks per
 * turn with only one getting a chip card ("at most ONE of them gets chips;
 * ask the other in plain text" — onboarding-chat's SLOT MECHANICS) — a bare
 * "Quick" typed in reply to an un-carded "how long are your sessions?"
 * matches cookingTime's label uniquely in the catalog and would otherwise
 * get silently captured there instead, with sessionDuration left unanswered.
 * cookingTime's labels ("Quick", "Moderate") are common generic English
 * adjectives with exactly that risk profile; excluded here for that reason
 * — still fully capturable the safe way, once its own card is actually on
 * screen (tier 1, above).
 */
const VOLUNTEERED_CAPTURE_EXCLUDED: SlotKey[] = ['cookingTime']

/** What the coach's history holds where he typed a sign on the health screen. */
const HEALTH_SAID = "(answered on the app's health card)"

function tryVolunteeredCapture(
  values: OnboardingSlotValues,
  confirmed: ReadonlySet<string>,
  trimmed: string,
): { def: SlotDef; value: unknown } | undefined {
  const matches: { def: SlotDef; value: unknown }[] = []
  for (const def of ONBOARDING_SLOTS) {
    if (
      !def.options ||
      VOLUNTEERED_CAPTURE_EXCLUDED.includes(def.key) ||
      // The health screen is answered by taps on its own card, never by words: "Not at the moment" to the injuries question is
      // not "not training" (27 Dec 2026).
      CARD_ONLY_SLOTS.includes(def.key) ||
      !isSlotApplicable(def, values) ||
      confirmed.has(def.key)
    ) continue
    const matched = tryExactLabelMatch(def, trimmed, true)
    if (matched !== undefined) matches.push({ def, value: matched })
  }
  // "NONE" ANSWERS ONLY THE QUESTION IT WAS SAID TO (8 Nov 2026, QA round 3): typed to "anything you'd rather I left
  // out?", it was filed under favourite cuisines (the one open question it matched), ticked, and cuisines was never
  // asked. An empty answer volunteered is no answer to anything else.
  if (matches.length === 1 && Array.isArray(matches[0].value) && matches[0].value.length === 0) return undefined
  return matches.length === 1 ? matches[0] : undefined
}

// How many turns the stuck-slot breaker below tolerates with no confirmed
// answer anywhere before forcing a question regardless of how many times
// (if any) that specific slot has been asked.
// Ashley's ruling 7 Nov 2026, "Up to 3, then back": the coach may follow up
// three times on something she volunteered; on the FOURTH reply with no answer
// recorded the app puts the next question under it, the half of her ruling
// code can hold. Counted per reply to her (turnsSinceLastConfirmation).
const STALL_TURN_LIMIT = 4

/** Ticks in the header's progress row. Four, per the v2 design — enough to
 *  show movement, too few to count against. */
const PROGRESS_TICKS = 6

/** The browser's speech recogniser, where there is one (Chrome and Safari prefix it). */
interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start: () => void
}
function speechRecognizer(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/**
 * Which part of setup a question belongs to, for "{Section} · n of N" (2e).
 * Read off the slot order: the training questions, then the body, then food.
 */
const BODY_SLOTS: string[] = ['age', 'heightCm', 'weightKg', 'gender']
const FOOD_SLOTS: string[] = ['mealsPerDay', 'dietaryPreferences', 'dislikedFoods', 'usualFoods', 'cookingTime', 'includeSnacks', 'favoriteCuisines', 'breakfastStyle']
function setupSectionOf(key: string | null): string {
  if (!key) return 'Review'
  if (key === 'displayName') return 'About you'
  if (BODY_SLOTS.includes(key)) return 'Body'
  if (FOOD_SLOTS.includes(key)) return 'Food'
  return 'Training'
}



// How many times the app will force the SAME question before treating it as
// one this person isn't going to answer right now and moving to a different
// one. Nothing is skipped — an unanswered required slot still blocks
// completion — it just stops being the only thing on offer. Measured need:
// ten unusable answers in a row produced the goal question three times over,
// which reads as a form that won't let you past.
const MAX_FORCED_ASKS_PER_SLOT = 2

/**
 * Which question the app should put in front of someone when it has to step
 * in. Not simply the first unanswered slot: a slot already forced
 * MAX_FORCED_ASKS_PER_SLOT times is passed over in favour of one they
 * haven't been stuck on, and a tappable question beats a typed one when
 * somebody is plainly struggling. Canonical order breaks remaining ties, so
 * required things still surface first among equals.
 */
function pickSlotToForce(
  openSlots: SlotKey[],
  values: OnboardingSlotValues,
  askCount: (key: SlotKey) => number,
  hasLiveCard: (key: SlotKey) => boolean,
): SlotKey | undefined {
  const candidates = openSlots.filter(k => {
    const def = getSlotDef(k)
    // A question already on screen unanswered doesn't need a second copy —
    // that stacking IS the defect this guard exists to stop.
    return def && isSlotApplicable(def, values) && !hasLiveCard(k)
  })
  if (candidates.length === 0) return undefined
  const notExhausted = candidates.filter(k => askCount(k) < MAX_FORCED_ASKS_PER_SLOT)
  const pool = notExhausted.length > 0 ? notExhausted : candidates
  const tappable = pool.filter(k => {
    const c = getSlotDef(k)?.control
    return c === 'single' || c === 'multi'
  })
  return (tappable.length > 0 ? tappable : pool)[0]
}

/**
 * What the app says when it steps in. Varied deliberately: the same sentence
 * every time is what made a stuck conversation read like a machine repeating
 * itself. `movedOn` covers the rotation case, where saying so out loud is
 * the difference between "it's ignoring me" and "fine, we'll do this later".
 */
const STAY_LEADS = [
  "Let's lock this one in —",
  "Easiest if you just tap one here —",
  "Pick whichever is closest and we'll move on —",
] as const
// A QUESTION ANSWERED BY TYPING HAS NOTHING TO TAP (8 Nov 2026, QA round 3): "Easiest if you just tap one here —"
// over a question with no options sent a person looking for buttons that were never there.
const TYPED_STAY_LEADS = [
  "Let's lock this one in —",
  'One quick one before we move on —',
  'A word or two is plenty —',
] as const
const MOVE_ON_LEADS = [
  "Let's leave that one for now and come back to it.",
  "We'll park that one — no rush on it.",
  "Skipping ahead a bit; we can circle back.",
  "That one can wait.",
] as const

/**
 * Every phrasing the app itself can open a forced ask with. Counting these in
 * the transcript is how the next one knows to say something different, so the
 * list and the counter can never drift apart.
 */
const FORCED_ASK_MARKERS: readonly string[] = [...STAY_LEADS, ...TYPED_STAY_LEADS, ...MOVE_ON_LEADS]

function forcedAskLead(timesSteppedIn: number, movedOn: boolean, typed = false): string {
  const leads = movedOn ? MOVE_ON_LEADS : typed ? TYPED_STAY_LEADS : STAY_LEADS
  // Cycle, don't clamp: clamping to the last variant meant every step-in
  // after the first said the same sentence, which is the exact repetition
  // these variants exist to avoid.
  return leads[timesSteppedIn % leads.length]
}

/**
 * Turns since ANY slot last got confirmed — not since the conversation
 * started, and not specific to one slot. The stuck-slot breaker's own
 * priorAsks count only starts once a slot has actually been asked; a slot
 * the model never brings up at all keeps priorAsks at 0 forever, so nothing
 * previously forced it in. This is the floor for that case: real standstill
 * (nothing confirmed in a while) forces progress; steady work through a
 * long slot list — new confirmations arriving turn after turn, even on
 * different slots — never trips it, because the count keeps resetting.
 */
function turnsSinceLastConfirmation(msgs: ChatMsg[]): number {
  // COACH REPLIES SINCE HER LAST RECORDED ANSWER, counting THIS one (7 Nov 2026,
  // her "Up to 3, then back"). Counted by HER messages, not the coach's: a tick
  // lands after the coach's question when the coach records the answer and
  // before it when she taps, so counting coach messages gave two different
  // numbers for the same conversation, and the app's "Welcome back" line on a
  // resumed conversation counted as a coach turn.
  let count = 1
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i]
    if (m.role === 'user') { count++; continue }
    if (m.isReceipt || (m.slotCard && m.slotCardResolved)) return count
  }
  return count
}

/**
 * Validate + record one slot into the working copy. Returns false when the
 * value is rejected.
 *
 * `showReceipt` is what keeps "never a silent write" true without making the
 * conversation read like a form. The rule it encodes: a receipt is owed when a
 * MAPPING happened — the user said "just some dumbbells at home" and the app
 * stored `minimalist`, which they must be able to see and correct. When they
 * tapped a chip, no mapping happened: they picked the value, and their own
 * message bubble already says exactly what was recorded. A tick-row echoing
 * the question back at them there added nothing but checklist.
 */
/**
 * The typed question (no buttons) he is looking at, if any: the latest one the app or the coach asked BY NAME that is
 * still unanswered, unless the coach has asked something else since. A reply from the coach that asks nothing (an
 * answer to a question of his own) leaves it where it was, which is the case that matters: he asked what counts,
 * was told, and his next message is the answer.
 */
function textQuestionOnScreen(messages: ChatMsg[], confirmed: Set<string>): string | undefined {
  let askedIdx = -1
  let coachQuestionIdx = -1
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (askedIdx < 0 && m.asksSlot && !confirmed.has(m.asksSlot)) askedIdx = i
    if (coachQuestionIdx < 0 && m.role === 'assistant' && !m.isReceipt && m.content !== RESUME_BANNER && m.content.includes('?')) coachQuestionIdx = i
    if (askedIdx >= 0 && coachQuestionIdx >= 0) break
  }
  return askedIdx >= 0 && coachQuestionIdx <= askedIdx ? messages[askedIdx].asksSlot : undefined
}

const LIFT_ANSWER_KEYS: SlotKey[] = ['knowsWorkingLifts', 'knownSquatKg', 'knownBenchKg', 'knownDeadliftKg']

function applySlot(
  ws: WorkingState,
  key: SlotKey,
  coerced: unknown,
  prior: OnboardingSlotValues,
  showReceipt = true,
  /** Set when the value was converted from another unit — the receipt must show BOTH, so a wrong conversion is wrong on screen next to what they typed. */
  conversionNote?: string,
  /** Anything else the tick owes the person about what was stored — see sessionLengthNote. */
  storedNote?: string,
): boolean {
  const def = getSlotDef(key)
  if (!def || !def.validate(coerced)) return false
  // Read BEFORE the write below, or every slot looks unchanged.
  const wasAnswered = ws.confirmed.has(key)
  const valueChanged = JSON.stringify(prior[key]) !== JSON.stringify(coerced)
  const alreadySame = !valueChanged && wasAnswered
  // Answered once, now answered differently: a correction, not a first
  // answer. This is what re-opens present_slot for that one slot — see the
  // note on WorkingState.corrected.
  if (wasAnswered && valueChanged) ws.corrected.add(key)
  ws.values = { ...ws.values, [key]: coerced } as OnboardingSlotValues
  ws.confirmed = new Set(ws.confirmed).add(key)
  // THE KIT TICKS START FROM THE EQUIPMENT CHOICE AND WHAT THEY SAID (18 Oct 2026). A new choice, or something
  // said about the kit after the ticks were answered, starts them again and shows the card again: ticks answered
  // against a different starting point would quietly undo what was just said.
  if ((key === 'equipment' || key === 'kitList') && valueChanged && ws.values.kitTicks !== null) {
    ws.values = { ...ws.values, kitTicks: null }
    const c = new Set(ws.confirmed); c.delete('kitTicks'); ws.confirmed = c
  }
  // A CHANGE TO BEGINNER DROPS THE LIFT NUMBERS, AND SAYS SO (Sal/Margaret, 14 Nov 2026; his ruling "a beginner won't
  // know their numbers"). They were hidden and kept, then saved: the summary she approved was not what was stored.
  if (key === 'trainingExperience' && coerced === 'beginner' && valueChanged) {
    const hadNumbers = LIFT_ANSWER_KEYS.some(k => k !== 'knowsWorkingLifts' && String(ws.values[k] ?? '').trim() !== '')
    if (hadNumbers || ws.values.knowsWorkingLifts != null) {
      ws.values = { ...ws.values, knowsWorkingLifts: null, knownSquatKg: '', knownBenchKg: '', knownDeadliftKg: '' } as OnboardingSlotValues
      const c = new Set(ws.confirmed); for (const k of LIFT_ANSWER_KEYS) c.delete(k); ws.confirmed = c
      for (const k of LIFT_ANSWER_KEYS) ws.resolveCards.add(k)
      if (hadNumbers) ws.newMessages.push({ role: 'assistant', content: beginnerLiftsSetAside() })
    }
  }
  ws.resolveCards.add(key)
  if (showReceipt && !alreadySame) {
    ws.newMessages.push({
      // Short noun, not the question — "Equipment — Home Gym" reads as the
      // coach noting something down; the full question read as a form field.
      role: 'assistant',
      content: `${RECEIPT_PREFIX}${def.shortLabel} — ${displaySlotValue(def, ws.values)}`
        + (conversionNote ? ` (from ${conversionNote})` : '')
        + (storedNote ? ` (${storedNote})` : ''),
      isReceipt: true,
    })
  }
  fillSexFromPregnancy(ws)
  return true
}

/**
 * PREGNANCY ANSWERS THE SEX QUESTION (his live test, 14 Nov 2026). Tapped on the injuries card or said in her own words,
 * it records Female so the question is never asked; anything already answered is left alone.
 */
function fillSexFromPregnancy(ws: WorkingState, userText?: string): void {
  // SAID IN WORDS, IT IS NOTED AS THE TAP WOULD (QA, 14 Nov 2026): "I'm 20 weeks pregnant" filled in the sex and left
  // "Pregnant" unticked, so the plan never knew. It is ticked on the injuries card (still asked, for the joints), and
  // a skipped card keeps it (declineSlots).
  if (userText && saysPregnant(userText) && !pregnancyAnswered(ws.values) && !ws.confirmed.has('injuries')) {
    ws.values = { ...ws.values, injuries: [...((ws.values.injuries as string[] | null) ?? []), 'pregnancy'] } as OnboardingSlotValues
  }
  if (ws.values.gender != null) return
  if (!pregnancyAnswered(ws.values) && !(userText && saysPregnant(userText))) return
  ws.values = { ...ws.values, gender: 'female' } as OnboardingSlotValues
  ws.confirmed = new Set(ws.confirmed).add('gender')
  ws.resolveCards.add('gender')
}

/**
 * Record slots as ANSWERED with no value — the user declined them.
 *
 * This is the counterpart to applySlot, and the distinction it draws is the
 * whole point: `confirmed` means "we asked and got an answer", `values` means
 * "here is the answer". A decline is the first case without the second, and
 * until it existed the two were welded together, so a question the plan
 * didn't need could still hold onboarding open forever.
 *
 * The value is left untouched (null) rather than written as a sentinel, so
 * everything downstream — assembleProfile's numericOrUndefined, computeTargets
 * returning null, MissingBodyMetricsNotice — keeps working exactly as the
 * absence work built it. No receipt: the user's own message bubble says they
 * skipped it, the same reasoning that suppresses a receipt on a chip tap.
 */
function declineSlots(ws: WorkingState, keys: SlotKey[]): SlotKey[] {
  const declined: SlotKey[] = []
  for (const key of keys) {
    const def = getSlotDef(key)
    if (!def || !canDeclineSlot(def, ws.values)) continue
    // Write null EXPLICITLY rather than leaving the initial value in place.
    // Numeric slots start as '' and gender as null, so "confirmed but empty"
    // was not a reliable signal for a decline — age/height/weight read as
    // plain blanks. null is the fact, not an inference, and it lands in the
    // same absence handling ('' and null both become undefined in
    // assembleProfile's numericOrUndefined).
    // Pregnancy she told us about is never lost to a skipped injuries card (fillSexFromPregnancy).
    const kept = key === 'injuries' && pregnancyAnswered(ws.values) ? ['pregnancy'] : null
    ws.values = { ...ws.values, [key]: kept } as OnboardingSlotValues
    ws.confirmed = new Set(ws.confirmed).add(key)
    ws.resolveCards.add(key)
    declined.push(key)
  }
  return declined
}

/** Confirmed, but holding no value — the user was asked and said no. */
function isDeclined(key: SlotKey, values: OnboardingSlotValues, confirmed: ReadonlySet<string>): boolean {
  return confirmed.has(key) && (values[key] === null || values[key] === undefined)
}

export function ConversationalOnboarding({ onComplete, onSignIn }: {
  onComplete: (profile: UserProfile) => void
  /**
   * Opens the sign-in screen. Rendered INSIDE the composer's own fixed
   * container (below), never as a second fixed layer over it.
   *
   * It was a second fixed layer, and it covered the name box completely on a
   * real phone — the very first control of the very first screen, so a new
   * user could not type anything at all. Both were `fixed` at the bottom at
   * z-40; the later one in the DOM won and took the taps. The comment beside
   * it claimed it was offered "BESIDE onboarding rather than in front of it",
   * which is exactly what it was not. Laying the two out in one flex column
   * makes the overlap impossible rather than merely unlikely: the browser
   * cannot place two children of a column on top of each other.
   */
  onSignIn?: () => void
}) {
  const [draftLoaded] = useState<OnboardingDraft | null>(() => loadOnboardingDraft())
  const [values, setValues] = useState<OnboardingSlotValues>(() => draftLoaded?.values ?? initialSlotValues())
  const [confirmed, setConfirmed] = useState<Set<string>>(() => new Set(draftLoaded?.confirmedSlots ?? []))
  const [pendingContextFacts, setPendingContextFacts] = useState<PendingContextFact[]>(() => draftLoaded?.pendingContextFacts ?? [])
  const [pendingGoals, setPendingGoals] = useState<PendingGoal[]>(() => draftLoaded?.pendingGoals ?? [])
  const [parkedQuestions, setParkedQuestions] = useState<string[]>(() => draftLoaded?.parkedQuestions ?? [])
  const [messages, setMessages] = useState<ChatMsg[]>(() => {
    if (draftLoaded && draftLoaded.messages.length > 0) {
      const kept = draftLoaded.messages
        .filter(m => m.content !== RESUME_BANNER)
        // AN OLD CLAIM ABOUT THE BOX IS NOT REPEATED OVER AN EMPTY ONE (23 Dec 2026: opened again after a failed send, the
        // line said his message was back in the box and the box was empty).
        .map(m => (!draftLoaded.typed?.trim() && m.content.endsWith(BACK_IN_BOX) ? { ...m, content: m.content.replace(BACK_IN_BOX, 'Say it again when you’re ready.') } : m))
        .map(m => ({ ...m, isReceipt: m.role === 'assistant' && m.content.startsWith(RECEIPT_PREFIX) }))
      // THE OPEN QUESTION STAYS THE HEADLINE (8 Nov 2026, QA round 3): the banner went last, so "Welcome back… Say
      // anything and we'll carry on" became the big line and the question still waiting dropped to small grey text
      // above it. It goes just before that question; with no question waiting (her message was last) it goes last.
      const last = kept[kept.length - 1]
      const banner: ChatMsg = { role: 'assistant', content: RESUME_BANNER }
      return last && last.role === 'assistant' && !last.isReceipt
        ? [...kept.slice(0, -1), banner, last]
        : [...kept, banner]
    }
    // The intro explaining what the app DOES, before it asks for anything —
    // Ashley's second finding on a real phone. This used to be one paragraph
    // about the interview itself ("I want to get to know you a bit"), so a
    // brand-new user was asked their name by something that had never said
    // what it was for. The four messages come from buildOnboardingIntro so
    // `render:screens` sees the real strings; the equivalent copy for the
    // main chat sits beside it in the same file.
    //
    // A previous version of this same line promised "you can type or tap"
    // after the buttons had been removed — no gate looks at whether the app's
    // own copy still describes the app, which is why this one is asserted in
    // test:onboarding-intro.
    return buildOnboardingIntro().map(m => ({ role: 'assistant' as const, content: m.content, asksSlot: m.asksSlot }))
  })
  // Kept with the draft: his words are still in the box when the app is closed on them.
  const [input, setInput] = useState(() => draftLoaded?.typed ?? '')
  // THE MIC (design handoff 2e): speech goes into the same box, so it goes
  // through the same parser as typing. Offered only where the browser can
  // actually listen — nothing is drawn that would do nothing.
  const [listening, setListening] = useState(false)
  const [busy, setBusy] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  // The summary row being changed right now, if any. While it is set the
  // summary is put away, so the prompt and its control are the LAST thing on
  // screen — see handleEditSlot.
  const [editingKey, setEditingKey] = useState<SlotKey | null>(null)
  // The row the last edit changed, so the summary can come back showing it.
  const [justEdited, setJustEdited] = useState<SlotKey | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // A SLOW TURN MUST LOOK SLOW, NOT DEAD.
  //
  // Reported live: "the app got completely stuck and I had to refresh." It
  // was not stuck — the request has a 45s abort and a finally that always
  // clears busy — but three animated dots that never change for
  // three-quarters of a minute is indistinguishable from frozen, and
  // refreshing is the rational response. The bug is the absence of a signal,
  // not the wait.
  //
  // Deliberately NOT a shorter abort: cutting off a reply that was going to
  // arrive at 20s trades a cosmetic problem for a real one. This says the
  // wait is known about, and leaves the reply time to land.
  const [slowTurn, setSlowTurn] = useState(false)
  useEffect(() => {
    if (!busy) { setSlowTurn(false); return }
    const t = window.setTimeout(() => setSlowTurn(true), 9000)
    return () => window.clearTimeout(t)
  }, [busy])
  const contentRef = useRef<HTMLDivElement>(null)
  const isNearBottomRef = useRef(true)
  // THE COUNT NEVER GOES BACKWARDS (his fresh setup, 21 Dec 2026: "11 of 15" then "10 of 15"): the highest step shown.
  const highestStepRef = useRef(1)
  // Read here rather than down in the render block: BOTH the composer offset
  // and the auto-scroll below depend on it. See the composer's comment.
  const { insetPx, isKeyboardOpen } = useViewportInset()

  const missing = useMemo(() => missingRequiredSlots(values), [values])
  const unconfirmedOptional = useMemo(() => unconfirmedOptionalSlots(confirmed, values), [confirmed, values])
  // requiredIf-aware: the denominator shrinks the moment an activity format is
  // chosen, so the tracker never counts gym-only questions this profile will
  // never be asked.
  //
  // It counts every slot that can actually HOLD THE PLAN UP, not just the
  // required ones. The old denominator was required-only while
  // readyToGenerate (below) also waits on unconfirmedOptional — so the bar
  // filled completely with the whole ask-anyway set still to come, promising
  // an end and then carrying on. A required slot is never in
  // NEVER_BLOCKING_SLOTS, so "applicable and not never-blocking" is exactly
  // required + ask-anyway: the same set readyToGenerate gates on.
  // (setupScreenCount reads the same set: applicable and not never-blocking, a numeric card counted once.)
  // THE SCREENS, not the slots (his 14 Nov 2026 "Light trim"): age, height and weight are one card and count once.
  const screens = useMemo(() => setupScreenCount(values, confirmed), [values, confirmed])
  const requiredCount = screens.total
  // CONFIRMED, not values. `confirmed` is only ever set by applySlot (which
  // validates first) or declineSlots, so it means "we asked and got an
  // answer" — whereas values is written the instant a multi chip is tapped,
  // before Done (handleToggleMulti), which made merely touching one
  // training-day chip nudge the bar and drop the slot out of the missing
  // list. Counting confirmations fixes the honesty and that leak together.
  const answeredCount = screens.answered
  // What both the manual escape hatch and Generate gate on. Required-missing
  // alone was the wrong bar: it let "Review and build my plan" appear (and
  // Generate succeed) before injuries or dietary restrictions had ever been
  // asked, since neither is required — an unconfirmed injuries slot then
  // silently assembles into an empty array, indistinguishable from "no
  // injuries" the user actually gave. This is the same bar the auto-open
  // effect below already uses; the escape hatch existing on a looser one was
  // the gap.
  const readyToGenerate = missing.length === 0 && unconfirmedOptional.length === 0

  // Judged from the SAME module the plan generator uses, so the warning and
  // the behaviour can never disagree about which number is suspect.
  const liftWarnings = useMemo(() => implausibleLifts({
    known_squat_kg: values.knownSquatKg ? Number(values.knownSquatKg) : undefined,
    known_bench_kg: values.knownBenchKg ? Number(values.knownBenchKg) : undefined,
    known_deadlift_kg: values.knownDeadliftKg ? Number(values.knownDeadliftKg) : undefined,
    weight_kg: values.weightKg ? Number(values.weightKg) : undefined,
    gender: values.gender === 'female' ? 'female' : 'male',
  } as Parameters<typeof implausibleLifts>[0]), [values])

  // Persist the draft after every state change — this is the whole
  // "a dropped connection never loses answered slots" guarantee.
  useEffect(() => {
    const draft: OnboardingDraft = {
      ...emptyDraft(),
      values,
      confirmedSlots: Array.from(confirmed),
      messages: toDraftMessages(messages),
      pendingContextFacts,
      pendingGoals,
      parkedQuestions,
      ...(input.trim() ? { typed: input } : {}),
    }
    saveOnboardingDraft(draft)
  }, [values, confirmed, messages, pendingContextFacts, pendingGoals, parkedQuestions, input])

  // KEEPING THE LATEST MESSAGE IN VIEW.
  //
  // This used to be `useEffect(..., [messages, busy, reviewOpen])` — scroll
  // once, when the message list changes. Reported from a real phone: "I have
  // to keep scrolling to the bottom of the chat."
  //
  // The message list is the wrong thing to watch, because in this screen the
  // height keeps growing AFTER it settles:
  //   - a question renders, THEN its SlotChipsCard renders the option grid
  //     below it, so the buttons that answer the question land off-screen
  //   - a multi-select grows as options are toggled, with no new message
  //   - the review card opens
  //   - the keyboard opens, which both shrinks the container (100dvh) and
  //     grows its padding (insetPx, just above) — neither is a message
  //
  // ChatAssistant already hit this and already fixed it; its own comment
  // reads "ResizeObserver-based scroll instead of setTimeout/useEffect
  // [messages]". Onboarding was still on the approach that was abandoned.
  // Same pattern here: watch the CONTENT BOX, not the data.
  // NEVER PAST THE QUESTION (beta prep, 1 Dec 2026): a card taller than the screen (the diet ticks) scrolled to its
  // foot and opened with its own question cut off under the header. The view stops with the question at the top; the
  // rest is a scroll down, in reading order. With the keyboard up the box being typed in wins, as before.
  // ...and on the summary the summary is the screen: it opens at ITS top (22 Dec 2026), where the goal, injuries and
  // kit he is about to confirm are; it opened at its foot, with only Generate in view.
  const keyboardOpenRef = useRef(false)
  keyboardOpenRef.current = isKeyboardOpen
  const reviewOpenRef = useRef(false)
  reviewOpenRef.current = reviewOpen
  const composerRef = useRef<HTMLDivElement>(null)
  const scrollToBottom = useCallback((force = false) => {
    if (!force && !isNearBottomRef.current) return
    // rAF so the scroll runs after layout, not against a height React has
    // mutated but the browser has not measured yet.
    requestAnimationFrame(() => {
      const el = scrollRef.current
      if (!el) return
      const bottom = el.scrollHeight - el.clientHeight
      const q = keyboardOpenRef.current ? null : el.querySelector(reviewOpenRef.current ? '[data-testid="onboarding-review"]' : '[data-onboarding-question]')
      const qTop = q ? q.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 12 : Infinity
      let top = Math.max(0, Math.min(bottom, qTop))
      // A CARD'S BUTTON IS IN VIEW OR CLEARLY BELOW, never half under the typing box (22 Dec 2026: "None, next" on the
      // diet screen, where a tap on its middle opened the keyboard). The view eases back until the button has gone.
      const next = [...el.querySelectorAll('[data-slot-next], [data-slot-save]')].pop()?.getBoundingClientRect()
      const box = composerRef.current?.querySelector('input')?.getBoundingClientRect()
      if (next && box && !keyboardOpenRef.current) {
        const edge = box.top + 6
        const nextTop = next.top + el.scrollTop - top
        const under = edge - nextTop
        if (under > 0 && nextTop + next.height > box.top - 10) top = Math.max(0, top - under)
      }
      el.scrollTo({ top, behavior: 'instant' as ScrollBehavior })
    })
  }, [])

  useEffect(() => {
    const content = contentRef.current
    if (!content) return
    const observer = new ResizeObserver(() => scrollToBottom())
    observer.observe(content)
    return () => observer.disconnect()
  }, [scrollToBottom])

  // The container itself changes height when the keyboard opens (100dvh on
  // Android) — that resizes the viewport, not the content, so the observer
  // above never sees it.
  useEffect(() => { scrollToBottom() }, [isKeyboardOpen, insetPx, scrollToBottom])

  // Deliberate scroll-up is respected: nothing yanks the view back while
  // re-reading an earlier answer. 120px of slack so "near enough the bottom"
  // survives a rubber-band overscroll.
  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (el) isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
  }, [])

  // Completion is the CLIENT's call, never the model's. The moment every
  // required slot validates and every ask-anyway slot has been answered, the
  // review appears — whether or not the model ever calls complete_onboarding.
  //
  // This exists because it once didn't: the conversation went silent on the
  // final answer and stayed silent, and because onboarding owns the whole
  // screen (no tab bar until a profile exists) that was a dead end with no
  // way out. A stall here is uniquely costly, so it gets a guard that no
  // request path can route around.
  useEffect(() => {
    // An edit in progress has put the summary away on purpose; it comes back
    // here by itself the moment the edit is answered or abandoned.
    if (busy || reviewOpen || editingKey) return
    if (!readyToGenerate) return
    setMessages(prev => {
      // Sweep FIRST, then append. This net opens the review without the model
      // having called anything, so a question it asked on the way past is
      // still sitting there — the second of the two paths, and the one
      // Ashley photographed after the first was fixed. Trailing turn only:
      // sweeping the whole history would rewrite questions she answered ten
      // turns ago.
      const swept = closeOutTrailingQuestions(prev)
      return swept.some(m => m.content === COMPLETE_MESSAGE)
        ? swept
        : [...swept, { role: 'assistant', content: COMPLETE_MESSAGE }]
    })
    setReviewOpen(true)
  }, [values, confirmed, busy, reviewOpen, editingKey])

  // An edit prompt must be SEEN. Forced past the near-bottom guard: the row
  // that opened it is often near the top of a summary taller than the screen,
  // so the person is by definition scrolled away from the bottom.
  useEffect(() => { if (editingKey) scrollToBottom(true) }, [editingKey, scrollToBottom])

  // ...and when the summary comes back, it comes back showing the row that
  // changed rather than the Generate button a screen below it. Two frames:
  // the first is the stick-to-bottom observer reacting to the card appearing.
  useEffect(() => {
    if (!reviewOpen || !justEdited) return
    // Stand the stick-to-bottom observer down first, or it answers the card
    // appearing by scrolling to the foot of it a frame after this runs.
    isNearBottomRef.current = false
    let second = 0
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        document.querySelector(`[data-review-row="${justEdited}"]`)?.scrollIntoView({ block: 'center' })
      })
    })
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second) }
  }, [reviewOpen, justEdited])

  const makeWorkingState = (): WorkingState => ({
    values,
    confirmed,
    pendingContextFacts,
    pendingGoals,
    parkedQuestions,
    newMessages: [],
    openReview: false,
    resolveCards: new Set(),
    corrected: new Set(),
    supersedeCards: new Set(),
  })

  const commitWorkingState = (ws: WorkingState) => {
    setValues(ws.values)
    setConfirmed(ws.confirmed)
    setPendingContextFacts(ws.pendingContextFacts)
    setPendingGoals(ws.pendingGoals)
    setParkedQuestions(ws.parkedQuestions)
    if (ws.newMessages.length > 0 || ws.resolveCards.size > 0) {
      setMessages(prev => [
        ...prev
          .map(m => (m.slotCard && ws.resolveCards.has(m.slotCard) && !m.slotCardResolved ? { ...m, slotCardResolved: true } : m))
          // Only what was already on screen: the card that replaces it is in
          // newMessages, appended below, and must stay live.
          .map(m => (isLiveCard(m) && ws.supersedeCards.has(m.slotCard!) ? { ...m, slotCardSuperseded: true } : m)),
        ...ws.newMessages,
      ])
    }
    if (ws.openReview) setReviewOpen(true)
  }

  const buildState = (ws: WorkingState) => {
    const filled: Record<string, string> = {}
    for (const def of ONBOARDING_SLOTS) {
      // A declined slot must read as ANSWERED here. It is already out of
      // `remaining`, but a bare "—" invites the model to have another go at
      // it; saying so plainly is what stops the coach re-asking for a weight
      // the user just refused.
      if (ws.confirmed.has(def.key)) {
        filled[def.key] = def.key === 'healthSymptoms' ? "answered on the app's card" : isDeclined(def.key, ws.values, ws.confirmed)
          ? "not given — they'd rather not say, don't ask again"
          : displaySlotValue(def, ws.values)
      }
    }
    return {
      slotCatalog: buildSlotCatalog(ws.values),
      filled,
      remaining: openSlotsInOrder(ws.confirmed, ws.values),
      // So the coach is TOLD how many questions it has parked rather than
      // left to count its own history — the cap is the condition for parking.
      parkedQuestions: ws.parkedQuestions,
    }
  }

  const executeActions = (
    ws: WorkingState,
    actions: Array<{ name: string; args: Record<string, unknown> }>,
    /** What the user actually typed this turn — the unnamed-lift guard needs to know which lifts they named, not which the question listed. */
    userText: string,
  ) => {
    const presentRequests: string[] = []
    fillSexFromPregnancy(ws, userText)
    for (const action of actions) {
      if (action.name === 'set_slot') {
        const key = normalizeSlotKey(String(action.args.slot_key ?? '')) as SlotKey
        const def = getSlotDef(key)
        if (!def) {
          console.warn('onboarding: set_slot with unknown slot_key', action.args.slot_key)
          continue
        }
        // Only the app fills these, from her own words (APP_ONLY_SLOTS): a
        // sport's days are never taken from the model.
        if (APP_ONLY_SLOTS.includes(key)) continue
        // THE HEALTH SCREEN IS ANSWERED ON ITS CARD, by his own taps (gp-hold.ts): the coach naming an answer shows the card.
        if (CARD_ONLY_SLOTS.includes(key)) {
          if (!ws.confirmed.has('healthSymptoms') || !ws.confirmed.has('currentTraining')) presentRequests.push('healthSymptoms')
          continue
        }
        // Daily activity only from his own words naming a level; otherwise the four choices are shown (namesActivityLevel).
        if (key === 'activityLevel' && !namesActivityLevel(userText)) {
          if (!presentRequests.includes('activityLevel')) presentRequests.push('activityLevel')
          continue
        }
        // A slot's requiredIf gate can close mid-conversation (equipment
        // changed away from barbell-capable after knowsWorkingLifts was
        // already asked, say) — never write into one that's no longer
        // applicable, model-driven or not. Confirmed live-reachable: this
        // exact gap let a stale exact-label match set skip_calibration_week
        // via knowsWorkingLifts after the plan no longer called for it.
        if (!isSlotApplicable(def, ws.values)) {
          console.warn('onboarding: set_slot for no-longer-applicable slot', key)
          continue
        }
        // THE UNNAMED-LIFT GUARD. Refuse to spread bare numbers across lifts
        // the user never named; show the labelled group card instead, where
        // the field says which lift it is and the mapping cannot be guessed.
        // Ashley's ruling: "show all three labelled boxes."
        const liftWritesThisTurn = actions.filter(
          a => a.name === 'set_slot' &&
            !!LIFT_SLOT_WORDS[normalizeSlotKey(String(a.args.slot_key ?? '')) as SlotKey],
        ).length
        if (isUnnamedLiftWrite(key, userText, liftWritesThisTurn)) {
          if (!ws.newMessages.some(m => m.slotCard === 'knownSquatKg')) {
            ws.newMessages.push({
              role: 'assistant',
              content: "Before I write those down — which is which? Fill in whichever you know:",
              slotCard: 'knownSquatKg',
            })
          }
          continue
        }
        const coerced = coerceSlotValue(def, String(action.args.value ?? ''))
        // A LIFT IS ONLY EVER KEPT FROM A SET THEY SAID (his ruling, 11 Nov 2026, "Weight and reps"): a weight with
        // no reps, or a set whose numbers are not in their own message, records nothing and shows the boxes, where
        // each lift has its own weight and reps. A lift already answered is left alone: the coach repeating the
        // kept number back is not a new answer.
        if (isKnownLiftSlot(key) && (coerced === '' || !liftSetInUserWords(String(action.args.value ?? ''), userText))) {
          if (!ws.confirmed.has(key) && !ws.newMessages.some(m => m.slotCard === 'knownSquatKg')) {
            ws.newMessages.push({ role: 'assistant', content: liftNeedsASet(), slotCard: 'knownSquatKg' })
          }
          continue
        }
        // A load ceiling is only ever recorded from what they actually said —
        // see ceilingIsInUserWords. Silent on refusal by design: there was no
        // question on screen, so there is nothing to re-ask, and the Exercise
        // tab still asks at first use exactly as it does today.
        if (isCeilingSlot(key) && !ceilingIsInUserWords(key, coerced, userText)) {
          console.warn('onboarding: refused a load ceiling that was not in the user\'s own words', key, coerced)
          continue
        }
        // THE KIT LIST, the same rule: only the kit they named, the right way
        // round ("dumbbells at home" is not a kettlebell and bands too; "no
        // bench" is not a bench). Refusing costs nothing — the equipment
        // choice decides, exactly as before.
        if (key === 'kitList') {
          const said = parseKitSlot(coerced)
          if (!said || !kitStatementInUserWords(said, userText)) {
            console.warn('onboarding: refused a kit statement that was not in the user\'s own words', coerced)
            continue
          }
        }
        // Compare against ws.values, not the outer (pre-turn) values: a slot
        // can already be recorded THIS turn — by the exact-label backstop's
        // immediate commit, or by an earlier action in this same list — and
        // the outer closure won't reflect that until the next render. Diffing
        // against the stale value made the model's own redundant set_slot
        // for something the backstop just caught print a second, duplicate
        // receipt (caught live: typing "Hybrid" against a pending style card
        // committed instantly, then the model's response echoed the same
        // set_slot and printed "✓ Style — Hybrid" a second time).
        // "40 minutes tops" is stored as the 30-45 setting, and a session on
        // that setting may run to 45. The tick says so, in the app's own
        // words, rather than leaving it to the coach to mention (test log M5).
        const storedNote = key === 'sessionDuration' && def.validate(coerced)
          ? sessionLengthNote(coerced as SessionDuration, userText)
          : undefined
        if (!applySlot(ws, key, coerced, ws.values, true, conversionNoteFor(def, String(action.args.value ?? '')), storedNote)) {
          // Fail LOUD: the mapped value didn't validate — never store it,
          // re-ask with the real chips instead. A TYPED answer has no chips (QA, 10 Nov 2026: a 53-letter name met
          // "tap the option that fits" with nothing to tap), so it is asked again in words, saying what fits.
          ws.newMessages.push(def.control === 'text'
            ? { role: 'assistant', content: key === 'displayName'
                ? 'That’s a long one for me to keep — what should I call you? Up to 30 letters.'
                : 'I couldn’t save that one — could you put it another way?' }
            : { role: 'assistant', content: 'I didn’t quite catch that one — tap the option that fits:', slotCard: key })
        } else if (key === 'dateOfBirth') {
          // THE AGE FOLLOWS THE BIRTHDAY (QA, 10 Nov 2026: a date the coach recorded left the age it replaced, and the
          // summary showed both, disagreeing). The age card already sends both; a date recorded from words does too.
          const age = ageOn(String(coerced), todayLocal())
          if (age != null) applySlot(ws, 'age', coerceSlotValue(getSlotDef('age')!, String(age)), ws.values, false)
        }
      } else if (action.name === 'present_slot') {
        // DEFERRED to after the loop rather than handled here. Actions arrive
        // in whatever order the model emitted them, and both of this one's
        // decisions depend on the rest of the turn: whether the slot was
        // corrected (a set_slot that may come later) and which message should
        // host the chips (text that may not be pushed yet). Deciding mid-loop
        // meant a present_slot listed before its own set_slot was judged
        // against a turn that had not happened yet. Same reasoning as the
        // post-loop review check in sendMessage: judge the turn once it is
        // fully assembled.
        presentRequests.push(String(action.args.slot_key ?? ''))
      } else if (action.name === 'decline_slot') {
        const key = normalizeSlotKey(String(action.args.slot_key ?? '')) as SlotKey
        const def = getSlotDef(key)
        if (!def) {
          console.warn('onboarding: decline_slot with unknown slot_key', action.args.slot_key)
          continue
        }
        // canDeclineSlot inside declineSlots is the real guard: the model is
        // told not to decline anything required or safety-path, and this is
        // what makes that non-negotiable rather than a request. A refused
        // decline just leaves the slot open, so the coach asks again.
        if (declineSlots(ws, [key]).length === 0) {
          console.warn('onboarding: refused decline_slot for a slot the plan needs', key)
        }
      } else if (action.name === 'record_context_fact') {
        const rawPhrase = String(action.args.raw_phrase ?? '').trim()
        // A clinical or judging label is replaced by her own words, as the chat's
        // notes are (save-reply.ts): these are now shown on the summary (7 Nov 2026).
        const displayText = rawPhrase ? contextNoteText(String(action.args.display_text ?? '').trim(), rawPhrase) : ''
        if (displayText && rawPhrase && !ws.pendingContextFacts.some(f => sameContextNote(f, { displayText }))) {
          ws.pendingContextFacts = [...ws.pendingContextFacts, { rawPhrase, displayText }]
        }
      } else if (action.name === 'record_goal') {
        const displayText = String(action.args.display_text ?? '').trim()
        const rawPhrase = String(action.args.raw_phrase ?? '').trim()
        if (displayText && rawPhrase && !ws.pendingGoals.some(g => g.displayText === displayText)) {
          // One sentence must not become two goals (test log L6). The exact-
          // text check above only ever caught a word-for-word repeat.
          ws.pendingGoals = mergePendingGoal(ws.pendingGoals, {
            metric: action.args.metric === 'body_weight_kg' ? 'body_weight_kg' : 'directional',
            baselineValue: typeof action.args.baseline_value === 'number' ? action.args.baseline_value : undefined,
            targetValue: typeof action.args.target_value === 'number' ? action.args.target_value : undefined,
            rawPhrase,
            displayText,
          })
        }
      } else if (action.name === 'park_question') {
        // The coach has said it will answer this once setup is done. Keeping
        // the question is what makes that true — it is put back in front of
        // the person in the first chat after their plan is built.
        ws.parkedQuestions = addParkedQuestion(ws.parkedQuestions, String(action.args.question ?? ''), userText)
      } else if (action.name === 'complete_onboarding') {
        const stillMissing = missingRequiredSlots(ws.values)
        const stillUnasked = unconfirmedOptionalSlots(ws.confirmed, ws.values)
        if (stillMissing.length > 0 || stillUnasked.length > 0) {
          // The model jumped early — refuse, visibly. Injuries especially
          // must never be skipped past into generation.
          const names = [...stillMissing, ...stillUnasked].map(k => getSlotDef(k)?.question ?? k).slice(0, 4)
          ws.newMessages.push({
            role: 'assistant',
            content: `Almost — a couple of things I still need before I can build this properly: ${names.join(' · ')}`,
          })
        } else {
          ws.openReview = true
        }
      }
    }

    // --- which card, if any, goes under this turn's words -----------------
    //
    // Decided ONCE, after the loop, and by reading the coach's sentence rather
    // than by trusting the request. See onboarding-chip-match.ts for the whole
    // argument; the short version is that the words and the chips arrive
    // separately (often from two different model calls) and used to be stapled
    // together unchecked, which put "2 meals / 3 meals / 4 meals" under "how
    // old are you?". chooseCard also holds the older rules that lived here: an
    // answered slot is refused unless this turn corrected it, a slot that no
    // longer applies is refused, and a slot never gets two cards in one turn.
    //
    // The host is found BACKWARDS past confirmation lines rather than taken
    // from the last message. A turn that both records an answer and asks the
    // next question emits [coach text, ✓ confirmation], so a last-only check
    // found the confirmation, gave up, and printed the slot's raw form
    // question underneath the coach's own words.
    for (const rawKey of presentRequests) {
      if (!getSlotDef(normalizeSlotKey(rawKey))) console.warn('onboarding: present_slot with unknown slot_key', rawKey)
    }
    const host = [...ws.newMessages]
      .reverse()
      .find(m => m.role === 'assistant' && !m.isReceipt && !m.slotCard && m.content.trim())
    const cardKey = chooseCard({
      hostText: host?.content,
      requested: presentRequests.map(normalizeSlotKey),
      liveCards: messages.filter(isLiveCard).map(m => m.slotCard!),
      values: ws.values,
      confirmed: ws.confirmed,
      corrected: ws.corrected,
      cardedThisTurn: ws.newMessages.flatMap(m => (m.slotCard ? [m.slotCard] : [])),
    })
    if (cardKey) {
      // ONE LIVE CARD PER QUESTION, ON THE NEWEST MESSAGE THAT ASKS IT. An
      // older unanswered card for the same question is retired rather than the
      // new one being dropped: dropping it is what left a re-asked question
      // with its chips a screen and a half above it.
      const sameQuestion = numericGroupFor(cardKey) as string[]
      for (const m of messages) {
        if (isLiveCard(m) && sameQuestion.includes(m.slotCard!)) ws.supersedeCards.add(m.slotCard!)
      }
      if (host) {
        host.slotCard = cardKey
        // A YES/NO CARD UNDER A QUESTION ASKING FOR NUMBERS (his setup, 13 Nov 2026): "could you tell me your current
        // working weights for the squat, bench press, and deadlift?" sat over "Not sure / I know my numbers", so he
        // typed a number, and a bare number is no answer to either. Where the words ask for the numbers rather than
        // whether he knows them, the question sentence is the card's own.
        if (cardKey === 'knowsWorkingLifts' && !/\bknow\b/i.test(questionPartOf(host.content))) {
          host.content = [withoutQuestions(host.content), getSlotDef('knowsWorkingLifts')!.question].filter(Boolean).join(' ')
        }
      }
      // No words at all this turn: render the slot's own question with it.
      else ws.newMessages.push({ role: 'assistant', content: cardQuestion(cardKey as SlotKey, ws.values, ws.confirmed), slotCard: cardKey })
    } else if (host && presentRequests.length > 0) {
      // Loud on purpose. Every line here is a turn where chips were asked for
      // and withheld; if it shows up often, the patterns are too tight.
      console.warn('onboarding: chips withheld — the message does not ask that question',
        presentRequests, JSON.stringify(questionPartOf(host.content)))
    }
  }

  /**
   * One round-trip. `preRecorded` carries a working state that already holds a
   * chip tap's slot write, so the request reflects it and the model never
   * sees an already-answered slot as remaining.
   */
  /** `forCoach`: what the coach is sent, and shown in its history, in place of his words (the health screen's answers). */
  const sendMessage = async (text: string, preRecorded?: WorkingState, forCoach?: string) => {
    // A phone's curly apostrophe is made plain before any of the app's readers see it (plainTyped).
    const trimmed = plainTyped(text.trim())
    if (!trimmed || busy) return
    // SOMEBODY IN CRISIS (crisis.ts): the app answers at once, nothing is recorded, sent or asked. The open question stays where it is.
    if (!preRecorded && saysCrisis(trimmed)) {
      const ws = makeWorkingState()
      ws.newMessages.push({ role: 'user', content: trimmed, forCoach: '(They said something hard about how they are feeling, and the app answered it.)' }, { role: 'assistant', content: CRISIS_LINE })
      commitWorkingState(ws)
      scrollToBottom(true)
      return
    }
    // A SIGN TYPED ON THE HEALTH SCREEN (27 Dec 2026; gp-hold.ts): the approved message at once, nothing recorded, nothing sent to
    // the coach; the card stays for his taps, which are the answer.
    const healthCard = messages.find(m => isLiveCard(m) && isHealthScreenSlot(m.slotCard))
    if (!preRecorded && healthCard && namesASign(trimmed)) {
      const ws = makeWorkingState()
      ws.newMessages.push({ role: 'user', content: trimmed, forCoach: HEALTH_SAID },
        { role: 'assistant', content: HEALTH_SAID, gpMessage: true, slotCard: 'healthSymptoms', ...(healthCard.slotCardEditing ? { slotCardEditing: true } : {}) })
      ws.supersedeCards.add('healthSymptoms')
      commitWorkingState(ws)
      scrollToBottom(true)
      return
    }
    // CHANGING "FOODS TO AVOID" FROM THE SUMMARY IS SETTLED HERE, NOT BY THE
    // MODEL (test log H12, 11 Oct 2026). A typed answer to a text slot's edit
    // prompt used to go to the coach as an ordinary message, and was saved only
    // if the model called set_slot with the whole list. "mushrooms and pork"
    // was answered in prose ("no mushrooms, no pork") and the list stayed
    // "mushrooms". Taps and chips were already captured in code; this text
    // slot now is too: the words, split into foods, are the new list.
    // Only a reply that IS a list of foods (or a plain "none") is settled
    // here; "actually leave it as it is" still goes to the coach.
    const typedFoods = splitFoodList(trimmed)
    if (!preRecorded && editingKey === 'dislikedFoods' && (isPlainNone(trimmed) || (typedFoods.length > 0 && typedFoods.every(isFoodToAvoid)))) {
      const edit = makeWorkingState()
      if (applySlot(edit, 'dislikedFoods', typedFoods.join(', '), values) && settleEdit(edit, trimmed)) return
    }
    setBusy(true)
    // FORCED, overriding the near-bottom guard. The guard exists so someone
    // re-reading an earlier answer isn't yanked away — but they have just
    // answered, so the reply is the thing they are waiting for. Without this
    // a chip tapped while scrolled up leaves them stranded above the answer.
    scrollToBottom(true)

    // Typed-exact-label backstop (see tryExactLabelMatch): if this is raw
    // typed text — not already a chip tap — and it exactly matches an option
    // on the card currently showing, record it before the model even sees
    // the turn. Mirrors the tap path exactly (immediate commit, same
    // applySlot call) so the fix doesn't depend on Gemini for the one case
    // the app can already be certain about.
    let ws = preRecorded
    let immediateCommit = !!preRecorded
    // Did THIS message actually answer a question? Narrower than
    // immediateCommit, which the allergen backstop below also sets for a
    // reason that has nothing to do with the pending question. Only the three
    // answer-recording paths set this: a control (tap/card/decline), the
    // typed-exact-label backstop, and volunteered capture. Read by the stuck
    // rescue near the bottom.
    let answeredThisTurn = !!preRecorded
    if (!ws) {
      // Tier 1 — every still-unresolved card, most recent first. The model
      // can leave an older question's card pending while it asks a second
      // one (executeActions allows at most one live card per turn, so a
      // second present_slot either attaches to the same reply or waits for a
      // later turn) — an exact-label answer to that OLDER question was being
      // checked only against the NEWEST card's options, failing every time
      // even though it matched a card still on screen. Live re-runs caught
      // this identical mechanism dropping three different verbatim
      // chip-label answers ("Getting By", "Not For Me", "Full Gym") across
      // three separate personas.
      //
      // Trust the most-recently-shown matching card rather than requiring
      // catalog-wide uniqueness — a rendered, still-visible card IS strong
      // context (the user is almost certainly answering what's on screen),
      // and this exact "most-recent wins" shape was what caught all three
      // personas above; a stricter "only if no OTHER pending card also
      // matches" version was tried and adversarially found to regress it —
      // three different multi-select slots (injuries, dietaryPreferences,
      // favoriteCuisines) all accept the same "none"/"nothing" answer, so
      // whenever two of their cards were simultaneously pending the stricter
      // version silently captured nothing at all, reproducing the exact
      // failure this backstop exists to close.
      const pendingCards = [...messages].reverse().filter(m => m.role === 'assistant' && isLiveCard(m))
      for (const pendingCard of pendingCards) {
        const pendingDef = getSlotDef(pendingCard.slotCard!)
        // A slot's requiredIf gate can close after its card was shown (an
        // earlier answer changed — equipment moved away from barbell-capable
        // after knowsWorkingLifts was already asked, say); never let a stale
        // card still resolve a write once that's happened.
        if (!pendingDef || CARD_ONLY_SLOTS.includes(pendingDef.key) || !isSlotApplicable(pendingDef, values)) continue
        const matched = tryExactLabelMatch(pendingDef, trimmed)
        if (matched === undefined) continue
        const candidate = makeWorkingState()
        if (applySlot(candidate, pendingDef.key, matched, values)) {
          ws = candidate
          immediateCommit = true
          answeredThisTurn = true
        }
        break
      }

      // Tier 2 — volunteered capture (Ashley's ruling): only reached when no
      // pending card matched. See tryVolunteeredCapture's own comment for the
      // full rationale and its deliberate scope limits.
      if (!ws) {
        const volunteered = tryVolunteeredCapture(values, confirmed, trimmed)
        if (volunteered) {
          const candidate = makeWorkingState()
          if (applySlot(candidate, volunteered.def.key, volunteered.value, values)) {
            ws = candidate
            immediateCommit = true
            answeredThisTurn = true
          }
        }
      }
    }
    if (!ws) ws = makeWorkingState()

    // Deterministic allergen safety backstop — runs on every typed message,
    // independent of whatever slot is currently pending, because a serious
    // allergy can come up at any point in the conversation (confirmed live:
    // a "severe peanut allergy" disclosed in the very first message got a
    // reassuring reply and nothing else — no set_slot, so meal generation
    // never saw it). The model is told to do this too (coach-rules.ts), but
    // a missed allergy tag isn't something to shrug off as "the model had an
    // off turn" the way a missed trainingStyle answer is, so it doesn't rely
    // on the model at all.
    const allergenTags = detectAllergenTags(trimmed).filter(t => !ws.values.dietaryPreferences.includes(t))
    if (allergenTags.length > 0) {
      const merged = [...ws.values.dietaryPreferences, ...allergenTags]
      if (applySlot(ws, 'dietaryPreferences', merged, ws.values, false)) {
        const labels = allergenTags.map(t => DIETARY_OPTIONS.find(o => o.value === t)?.label ?? t)
        // THE APP'S OWN WORDS MAY NOT PROMISE WHAT IT CANNOT CHECK (H13, her
        // 9 Oct ruling): this said "Nut-free will be kept out of every meal".
        // It now says what the app did, in the meal screens' own sentence.
        ws.newMessages.push({ role: 'assistant', content: `${RECEIPT_PREFIX}${allergenFilterReceipt(labels)}`, isReceipt: true })
        immediateCommit = true
      }
    }

    // "I DON'T EAT PORK", SAID IN PASSING (test log H12; her 9 Oct ruling:
    // save it straight away, with a visible tick). The allergen backstop above
    // only knows the twelve allergens; every other food someone says they do
    // not eat had no route but the model, which filed "I don't eat pork" as a
    // memory note that never reaches the plan. Same shape, same guarantee:
    // read in code on every typed message, added to Foods to avoid, ticked.
    // A food the allergen line above has just turned into a filter is left to
    // that filter, so nothing is ticked twice.
    const filtered = (food: string) => detectAllergenTags(`allergic to ${food}`).some(t => ws.values.dietaryPreferences.includes(t))
    const saidNotToEat = preRecorded ? [] : detectFoodExclusions(trimmed).filter(f => !filtered(f))
    const capturedFoods = mergeFoodsToAvoid(splitFoodList(ws.values.dislikedFoods), saidNotToEat)
    if (capturedFoods.added.length > 0 && applySlot(ws, 'dislikedFoods', capturedFoods.list.join(', '), ws.values)) {
      immediateCommit = true
    }

    // SNACKS, SAID IN PASSING (test log L5). "3 meals and one snack" was
    // ticked "Meals a day — 3 meals": the coach recorded the meals and not the
    // snack, and the plan only had one because snacks default to ON. Said the
    // other way round — "3 meals, no snacks" — the same miss builds a plan
    // WITH a snack and nothing on screen says so. Both readings are certain,
    // so the app takes them itself, on typed text only (a tapped chip has
    // already recorded its own answer).
    const snacks = preRecorded ? undefined : snackAnswerIn(trimmed)
    if (snacks !== undefined) {
      const meals = mealCountIn(trimmed)
      const mealsDef = getSlotDef('mealsPerDay')!
      const snacksWere = ws.confirmed.has('includeSnacks') ? ws.values.includeSnacks : undefined
      const mealsWere = ws.confirmed.has('mealsPerDay') ? ws.values.mealsPerDay : undefined
      const mealsTaken = meals !== undefined && applySlot(ws, 'mealsPerDay', meals, ws.values, false)
      // One tick for the pair when they came together; the snack's own tick
      // when it came alone. Nothing new, nothing ticked.
      if (applySlot(ws, 'includeSnacks', snacks, ws.values, !mealsTaken)) {
        if (mealsTaken && (snacksWere !== snacks || mealsWere !== meals)) {
          ws.newMessages.push({
            role: 'assistant',
            content: `${RECEIPT_PREFIX}${mealsDef.shortLabel} — ${displaySlotValue(mealsDef, ws.values)}${snacks ? ' + a snack' : ', no snacks'}`,
            isReceipt: true,
          })
        }
        if (mealsTaken) answeredThisTurn = true
        immediateCommit = true
      }
    }

    // TRAINING DAYS, TYPED (7 Nov 2026, Ashley's setup: "I train mon, tue,
    // thu, fri mornings and do muay thai tue and thu evenings"). The days had
    // tap buttons, but a typed list was left wholly to the model. Read here
    // when certain (onboarding-capture.ts trainingDaysIn: one run of days, or
    // the one run introduced by her own training and not by another sport),
    // ticked like any answer; anything less certain is left for the coach.
    const typedDays = preRecorded ? undefined : trainingDaysIn(trimmed, { answered: ws.confirmed.has('trainingDays') })
    if (typedDays && applySlot(ws, 'trainingDays', typedDays, ws.values)) {
      answeredThisTurn = true
      immediateCommit = true
    }

    // DAILY STEPS ARE AN ACTIVITY ANSWER (his fresh setup, 21 Dec 2026): "I do roughly 13k steps a day" was kept as a
    // note and "how active are your days?" was asked again, options and all. Read here, only while the activity
    // question is open, and ticked like any answer (onboarding-capture.ts activityFromSteps has the bands).
    const stepsLevel = preRecorded || ws.confirmed.has('activityLevel') ? undefined : activityFromSteps(trimmed)
    if (stepsLevel && applySlot(ws, 'activityLevel', stepsLevel, ws.values)) {
      answeredThisTurn = true
      immediateCommit = true
    }

    // ANOTHER SPORT, SAID IN PASSING (her 7 Nov ruling, "Remember it when they
    // say it"). "...and do muay thai tue and thu evenings" was acknowledged by
    // the coach and kept nowhere, so the first plan never knew. Read here, with
    // its days and time of day, only when certain (setup-sports.ts sportsIn),
    // and ticked; the plan is then built around it. Said again with other
    // days, it is corrected, not doubled.
    const saidSports = preRecorded ? [] : sportsIn(trimmed)
    if (saidSports.length > 0) {
      const sports = mergeSports(parseSportsSlot(ws.values.otherSports) ?? [], saidSports)
      if (applySlot(ws, 'otherSports', formatSportsSlot(sports), ws.values)) immediateCommit = true
    }

    // Captured before the round trip: the rescue below needs to know the
    // user said "I don't know" even after the model's reply has come back.
    //
    // ...unless this same message ALREADY answered a question. A chip label
    // and the stuck vocabulary can be the same words: handleResolveSingle
    // sends the tapped option's LABEL as the message text, so when Ashley
    // renamed the working-lifts option to "Not sure" (30 Aug 2026) every tap
    // on it started matching STUCK_SIGNAL's /^not sure$/ and got answered
    // with "No problem — here are the options." — a rescue offered to someone
    // who had just answered plainly. Typing it hit the same thing, via the
    // exact-label backstop above.
    //
    // The answer was never lost (it commits before the send), so this was
    // tone rather than data, but it is the exact failure STUCK_SIGNAL's own
    // comment warns against: don't bury an answer they just gave under a chip
    // grid. Keyed on "did we record an answer", not on "was it a tap", so a
    // future label colliding with this vocabulary is covered too.
    const userWasStuck = isStuckMessage(trimmed) && !answeredThisTurn

    const priorMessages = messages
    // User bubble first, THEN the tap's receipt — the transcript reads in
    // the order things actually happened.
    setMessages(prev => [...prev, { role: 'user', content: trimmed, ...(forCoach ? { forCoach } : {}) }])
    if (immediateCommit) commitWorkingState(ws)
    // A TIMEOUT IS SAID AS ONE (29 Nov 2026): the phone's own 45 s abort and a server error used to share one catch and
    // one sentence, so a slow turn could not be told from a failed one.
    let timedOut = false
    try {
      const history = priorMessages
        .filter(m => !m.isReceipt && m.content.trim())
        .slice(-24)
        .map(m => ({ role: m.role, content: m.forCoach ?? m.content }))
      const controller = new AbortController()
      const timeout = setTimeout(() => { timedOut = true; controller.abort() }, ONBOARDING_TURN_TIMEOUT_MS)
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/onboarding-chat`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: forCoach ?? trimmed, history, state: buildState(ws) }),
        signal: controller.signal,
      })
      if (!response.ok) {
        clearTimeout(timeout)
        // The server ran out of time on its own clock: said as a timeout, like the phone's own 45 s abort.
        const failure = await response.json().catch(() => null) as { error_type?: string } | null
        if (serverSaysTooSlow(response.status, failure)) timedOut = true
        throw new Error(`Request failed (${response.status})`)
      }
      const result: { reply?: string; actions?: Array<{ name: string; args: Record<string, unknown> }> } =
        await response.json()
      clearTimeout(timeout)
      const responseWs: WorkingState = {
        ...ws,
        newMessages: [],
        openReview: false,
        resolveCards: new Set(),
        corrected: new Set(),
        supersedeCards: new Set(),
      }
      // WHAT THE COACH SAID, CLEANED (his fresh setup, 21 Dec 2026): a note the model wrote to itself ("STILL UNKNOWN:
      // mealsPerDay, ...", "(Wait, let me present gender)"), a bullet, or a second question never reaches the screen;
      // a sentence asking two setup questions keeps one (oneSetupQuestion). The server does the same once deployed;
      // this half holds before that. A reply that was mostly debris is replaced by the app's own question.
      const coachActions = Array.isArray(result.actions) ? result.actions : []
      if (result.reply && result.reply.trim()) {
        const cleaned = cleanSetupReply(result.reply, ONBOARDING_SLOTS.map(d => d.key))
        const presented = coachActions.find(a => a.name === 'present_slot')?.args?.slot_key as SlotKey | undefined
        const openNow = new Set(openSlotsInOrder(responseWs.confirmed, responseWs.values))
        if (cleaned.mostlyDebris) {
          // Never the question this same turn answers: its answer is recorded just below, by executeActions.
          const settled = new Set(coachActions.filter(a => a.name === 'set_slot' || a.name === 'decline_slot').map(a => normalizeSlotKey(String(a.args.slot_key ?? ''))))
          const stillOpen = openSlotsInOrder(responseWs.confirmed, responseWs.values).filter(k => !settled.has(k))
          const ask = (presented && stillOpen.includes(presented) ? presented : undefined) ?? stillOpen[0]
          if (ask) responseWs.newMessages.push({ role: 'assistant', content: cardQuestion(ask as SlotKey, responseWs.values, responseWs.confirmed) })
        } else {
          const one = oneSetupQuestion(cleaned.text, openNow, presented, k => getSlotDef(k)?.question ?? '')
          if (one.text.trim()) responseWs.newMessages.push({ role: 'assistant', content: one.text.trim() })
        }
      }
      // Always, even with no actions: which card sits under the coach's
      // words is decided in there, and a re-asked question brings its card
      // along whether or not the model asked for one.
      executeActions(responseWs, coachActions, trimmed)
      // A SAFETY QUESTION ABOUT A CONDITION IS NEVER PARKED (his ruling 14 Nov 2026, "A"; setup-health-question.ts).
      // When the coach parked one anyway, the app takes the park back, says the GP line instead of "later", notes it
      // in his own words, and keeps whatever question the coach went back to.
      const healthAbout = healthSafetyQuestion(trimmed)
      if (healthAbout && responseWs.parkedQuestions.length > ws.parkedQuestions.length) {
        responseWs.parkedQuestions = ws.parkedQuestions
        const idx = responseWs.newMessages.findIndex(m => m.role === 'assistant' && !m.isReceipt && m.content.trim() !== '')
        const backTo = idx >= 0 ? (responseWs.newMessages[idx].content.match(/[^.!?]+\?/g) ?? []).map(q => q.trim()).slice(-1).join(' ') : ''
        const line = [setupHealthQuestionLine(healthAbout), backTo].filter(Boolean).join(' ')
        if (idx >= 0) responseWs.newMessages[idx] = { ...responseWs.newMessages[idx], content: line }
        else responseWs.newMessages.unshift({ role: 'assistant', content: line })
        const note = trimmed.slice(0, 120)
        if (!responseWs.pendingContextFacts.some(f => f.displayText === note)) responseWs.pendingContextFacts = [...responseWs.pendingContextFacts, { rawPhrase: trimmed, displayText: note }]
      }
      // THE ANSWER TO "WHAT DO YOU USUALLY EAT?" IS WHAT HE TYPED (11 Nov 2026, his "My usual meals first"). The
      // question has no chips, so the only route for the answer was the coach's own set_slot; when it replies warmly
      // and records nothing, the question stays open and is asked again. So where the question on screen was this
      // one and it is still open after the coach's turn, his reply IS the answer. "Nothing really" is an empty
      // list; a question of his own is not an answer and is left to the coach.
      if (textQuestionOnScreen(messages, ws.confirmed) === 'usualFoods' && !responseWs.confirmed.has('usualFoods') && !trimmed.includes('?')) {
        // "skip" typed is a skip, never a meal called Skip.
        applySlot(responseWs, 'usualFoods', isPlainNone(trimmed) || isPlainSkip(trimmed) ? '' : trimmed, responseWs.values)
      }
      // THE COACH CAN ADD TO FOODS TO AVOID, NEVER TAKE ONE OFF. Its set_slot
      // sometimes resends the list from memory and leaves a food out (this
      // turn's catch above, or an earlier one), which would quietly serve her
      // something she said she does not eat. So whatever was on the list when
      // the turn began is put back. Taking a food off is still one tap away:
      // the summary edit above (settled in code), or Profile later.
      const keptFoods = mergeFoodsToAvoid(splitFoodList(responseWs.values.dislikedFoods), splitFoodList(ws.values.dislikedFoods))
      if (keptFoods.added.length > 0) applySlot(responseWs, 'dislikedFoods', keptFoods.list.join(', '), responseWs.values, false)
      // "I KNOW MY NUMBERS" TYPED RATHER THAN TAPPED: the boxes come next, by
      // the app, whatever the coach wrote (a tap never gets here — it shows
      // them itself, see handleResolveSingle). One card on screen: a card the
      // coach put under another question this turn is taken off, and that
      // question comes round again once the boxes are answered.
      // A WEIGHT WITH NO SET, GIVEN ON THE LIFTS (his setup, 13 Nov 2026): he typed "110kg", the coach said "Got
      // it." over a number nothing kept and asked for all three lifts, and his "which exercise did I mean?" was then
      // talked over. A number typed there means he knows at least one lift: the app records that, takes the coach's
      // words for the turn (they claimed a record), and asks which lift and how many reps, with the boxes.
      // LIFTS TYPED AS NAMED SETS ARE READ BY THE APP (the setup walk, 14 Nov 2026): "squat 110 for 5, bench 80 for 8"
      // typed at the boxes saved nothing when the coach did not record it, and the boxes came back every turn. Only
      // while the boxes apply and none is answered, only sets naming their lift, and never over what the coach
      // recorded this turn. The coach's own question about the lifts goes with it: they are answered.
      const liftGroup = numericGroupFor('knownSquatKg')
      if (liftGroup.every(k => isSlotApplicable(getSlotDef(k)!, responseWs.values) && !responseWs.confirmed.has(k))) {
        const typedSets = namedLiftSets(trimmed)
        let took = false
        for (const [key, set] of Object.entries(typedSets) as Array<[SlotKey, string]>) {
          const def = getSlotDef(key)!
          if (applySlot(responseWs, key, coerceSlotValue(def, set), responseWs.values, true, conversionNoteFor(def, set))) took = true
        }
        if (took) {
          // A lift he did not name is left empty, as a blank box is: his first week finds it.
          declineSlots(responseWs, liftGroup.filter(k => !responseWs.confirmed.has(k)) as SlotKey[])
          responseWs.newMessages = responseWs.newMessages.filter(m => !(m.role === 'assistant' && !m.isReceipt && (isKnownLiftSlot(m.slotCard as SlotKey) || questionAsksSlot('knownSquatKg', questionPartOf(m.content)))))
        }
      }
      const liftsOnScreen = (msgs: readonly ChatMsg[]) => msgs.some(m => m.role === 'assistant' && !m.isReceipt && (
        m.slotCard === 'knowsWorkingLifts' || isKnownLiftSlot(m.slotCard as SlotKey)
        || questionAsksSlot('knowsWorkingLifts', questionPartOf(m.content)) || questionAsksSlot('knownSquatKg', questionPartOf(m.content))))
      const lastCoach = [...priorMessages].reverse().find(m => m.role === 'assistant' && !m.isReceipt && m.content !== RESUME_BANNER)
      const knowsDef = getSlotDef('knowsWorkingLifts')!
      const liftsOpen = isSlotApplicable(knowsDef, responseWs.values) && !numericGroupFor('knownSquatKg').some(k => responseWs.confirmed.has(k))
        && (!responseWs.confirmed.has('knowsWorkingLifts') || responseWs.values.knowsWorkingLifts === true)
      const bare = liftsOpen ? bareLiftWeight(trimmed) : undefined
      // A lift he names ("I squat 110") is on the lifts whatever was asked; a number alone only where the lifts are.
      if (bare && (bare.lift || liftsOnScreen(lastCoach ? [lastCoach] : []) || liftsOnScreen(responseWs.newMessages))) {
        if (!responseWs.confirmed.has('knowsWorkingLifts')) applySlot(responseWs, 'knowsWorkingLifts', true, responseWs.values)
        for (const m of responseWs.newMessages) if (m.slotCard) for (const k of numericGroupFor(m.slotCard as SlotKey)) responseWs.supersedeCards.delete(k)
        responseWs.newMessages = responseWs.newMessages.filter(m => m.isReceipt)
        for (const m of priorMessages) if (isLiveCard(m) && isKnownLiftSlot(m.slotCard as SlotKey)) responseWs.supersedeCards.add(m.slotCard!)
        responseWs.newMessages.push({ role: 'assistant', content: liftWhichOne(bare.weight, bare.lift), slotCard: 'knownSquatKg' })
        responseWs.openReview = false
      }
      if (liftBoxesDue(responseWs.values, responseWs.confirmed, cardedSlots([...priorMessages, ...responseWs.newMessages]))) {
        for (const m of responseWs.newMessages) {
          if (m.slotCard) {
            for (const k of numericGroupFor(m.slotCard as SlotKey)) responseWs.supersedeCards.delete(k)
            m.slotCard = undefined
          }
        }
        // ...and the coach's own question goes with its card: the boxes are this turn's one question.
        responseWs.newMessages = dropCoachQuestions(responseWs.newMessages)
        responseWs.newMessages.push({ role: 'assistant', content: LIFT_BOXES_ASK, slotCard: 'knownSquatKg' })
        responseWs.openReview = false
      }
      // NEVER A LIVE QUESTION BESIDE THE GENERATE BUTTON.
      //
      // Ashley photographed the coach asking "how much time do you want to
      // spend cooking?" directly above a Generate My Plan button, with no way
      // to tell whether she was finished. Both halves were behaving as
      // written: she had just answered dislikedFoods (the last slot that can
      // block), so complete_onboarding was legitimately accepted and the
      // review opened — while the model, reading the catalog as "the answers
      // you need", spent its reply text on an unanswered bonus slot.
      //
      // The prompt now forbids finishing and asking in one turn, and the
      // catalog marks bonus slots so there is nothing left to reach for. This
      // is the half that does not depend on the model complying. Once the
      // review is open the app HAS everything, so a question is not merely
      // untidy — it is untrue, and the app's own line replaces it.
      //
      // Runs after executeActions, not inside the complete_onboarding branch:
      // actions arrive in whatever order the model emitted them, so a
      // present_slot AFTER complete_onboarding would have slipped past a
      // check made mid-loop. Here the turn is fully assembled.
      if (responseWs.openReview) {
        responseWs.newMessages = closeOutOpenQuestions(responseWs.newMessages)
      }
      // Dead-air guard: a turn of bare tool calls (receipts only, no text,
      // no chip card, review not opening) would stall the conversation —
      // deterministically ask the next unanswered slot's canonical question
      // with its chips instead of leaving silence. Since the reply guarantee
      // landed server-side (onboarding-chat/reply-resolver.ts), a 200 with
      // empty reply text should no longer occur — this stays as defense in
      // depth, not as the mechanism that keeps the conversation moving.
      const producedVisible = responseWs.newMessages.some(m => !m.isReceipt) || responseWs.openReview
      if (!producedVisible) {
        const next = openSlotsInOrder(responseWs.confirmed, responseWs.values)[0]
        const nextDef = next ? getSlotDef(next) : undefined
        if (nextDef) {
          responseWs.newMessages.push({
            role: 'assistant',
            content: cardQuestion(next as SlotKey, responseWs.values, responseWs.confirmed),
            // Numeric slots get a card as well now — they used to fall through
            // to free text with no bounds check at the point of answering.
            slotCard: nextDef.control === 'text' ? undefined : nextDef.key,
            // A typed question the APP asks names its question too (11 Nov 2026): without this the re-ask of one
            // read as a question about nothing, and the typed reply to it had no question to be the answer to.
            asksSlot: nextDef.control === 'text' ? nextDef.key : undefined,
          })
        } else {
          // Nothing left to ask AND the model said nothing — it simply didn't
          // call complete_onboarding. Finish anyway: the client decides when
          // the tracker is complete, never the model. (Without this the
          // conversation went permanently silent on the last answer, with the
          // tab bar hidden because onboarding owns the whole screen — a dead
          // end with no way forward. Found by Ashley in real use.)
          responseWs.newMessages.push({ role: 'assistant', content: COMPLETE_MESSAGE })
          responseWs.openReview = true
        }
      }
      // THE STUCK-USER RESCUE — the deterministic half of "chips only when
      // you're stuck".
      //
      // The model is told to call present_slot when someone says they don't
      // know or asks what the options are. If it did, there is already a card
      // on screen and this does nothing. This is here for when it didn't,
      // because a user who has just said "I don't know" and been handed
      // another sentence of prose is worse off than they were before chips
      // were ever removed — that is the one case where a list genuinely helps
      // and withholding it is stubbornness, not conversation.
      //
      // Which slot: the canonical next open one. That is a guess about what
      // the coach just asked, and the prompt is right that chips under the
      // wrong question are worse than none — so the lead sentence names the
      // question out loud rather than silently attaching a grid, and the
      // guess is only made for a message that was NOTHING but "I don't know"
      // (see STUCK_SIGNAL), where there is no answer to lose.
      if (userWasStuck && !responseWs.openReview) {
        const openNow = openSlotsInOrder(responseWs.confirmed, responseWs.values)
        const target = openNow[0]
        const def = target ? getSlotDef(target) : undefined
        const alreadyHasCard = [...priorMessages, ...responseWs.newMessages].some(
          m => m.slotCard === target && isLiveCard(m) && !responseWs.resolveCards.has(target as SlotKey),
        )
        // Only slots that genuinely HAVE a list. "I don't know" against age
        // or weight is a refusal, not someone needing options — that already
        // has a path (decline_slot, and the "Prefer not to say" button), and
        // a numeric card carries nothing to choose from anyway. Same pair the
        // server's own present_slot guard used.
        // ...and never a second card: a coach card this turn is already the options on screen (13 Nov 2026).
        const turnHasCard = responseWs.newMessages.some(m => !!m.slotCard)
        if (def && target && !alreadyHasCard && !turnHasCard && (def.control === 'single' || def.control === 'multi')) {
          responseWs.newMessages.push({
            role: 'assistant',
            content: `No problem — here are the options. ${def.question}`,
            slotCard: target,
          })
        }
      }

      // Stuck-slot breaker: several live transcripts showed the coach
      // re-asking the SAME still-unanswered question 6-8 times, reworded
      // each time, because a captured answer kept failing to register (the
      // capture backstops above cut this off much earlier now, but nothing
      // guarantees it to zero — this is the backstop for the backstops).
      // Once the canonical next slot has been shown 3 times without landing,
      // stop trusting the model's phrasing for it: ask it plainly, with the
      // guaranteed-correct chip key attached directly, on top of whatever
      // else this turn already said.
      //
      // priorAsks alone only catches a slot the model keeps TRYING and
      // failing at — it never starts counting for one the model just never
      // brings up at all, which has no guaranteed floor otherwise. Paired
      // with stalledTurns: how many turns have passed since anything last
      // actually got confirmed, anywhere — not specific to canonicalNext, so
      // legitimate steady progress through a long slot list never trips it,
      // only genuine standstill does.
      if (!responseWs.openReview) {
        const openSlots = openSlotsInOrder(responseWs.confirmed, responseWs.values)
        const canonicalNext = openSlots[0]
        const allMsgs = [...priorMessages, ...responseWs.newMessages]
        if (canonicalNext) {
          const priorAsks = priorMessages.filter(m => m.slotCard === canonicalNext).length
          const askedThisTurn = responseWs.newMessages.some(m => m.slotCard === canonicalNext)
          const stalledTurns = turnsSinceLastConfirmation(allMsgs)
          // A DEAD END (7 Nov 2026): the coach's reply asks nothing ("A calibration
          // week it is, then.") while something the plan needs is still open, so
          // nobody asks it and she is left with nothing to answer. The app asks the
          // next one itself, plainly. A follow-up always asks something, so this
          // never cuts across one (her "Up to 3, then back").
          const coachAsked = responseWs.newMessages.some(m => m.role === 'assistant' && !m.isReceipt && (!!m.slotCard || m.content.includes('?')))
          const stuck = priorAsks >= 3 || stalledTurns >= STALL_TURN_LIMIT
          // ONE QUESTION AT A TIME (his setup, 13 Nov 2026: "it started asking multiple questions at once which broke
          // the process"). A coach reply that already asks a setup question (a card, or words asking something setup
          // still needs) is never given a second one: that is what put male/female under recovery and cardio under
          // training style, every turn, once the counter had tripped.
          const coachAskedSetup = coachAskedSetupQuestion(responseWs.newMessages, responseWs.confirmed)
          // A CARD STILL WAITING IS THE QUESTION (21 Dec 2026): a detour answered with nothing asked is not a dead end
          // while the card he was just asked is open; adding a question there put two on screen at once. Only the card
          // of the coach turn he was replying to: an older one left open is no reason to leave him without the next.
          let lastUserAt = -1
          for (let j = priorMessages.length - 1; j >= 0; j--) if (priorMessages[j].role === 'user') { lastUserAt = j; break }
          const cardWaiting = priorMessages.slice(lastUserAt + 1).some(m => isLiveCard(m) && !!m.slotCard && !responseWs.resolveCards.has(m.slotCard as SlotKey) && !responseWs.confirmed.has(m.slotCard) && !responseWs.supersedeCards.has(m.slotCard as SlotKey))
          if ((stuck || (!coachAsked && !cardWaiting)) && !askedThisTurn && !coachAskedSetup) {
            // Which question to force is a choice, not just "the first one
            // still missing". Hammering one slot the user plainly can't or
            // won't answer produced the same question three times over with
            // a duplicate chip grid each time; rotating to something else
            // they haven't been stuck on keeps the conversation moving, and
            // nothing is skipped — an unanswered required slot still blocks
            // completion, so we come back to it.
            const askCount = (k: SlotKey) => allMsgs.filter(m => m.slotCard === k).length
            const hasLiveCard = (k: SlotKey) =>
              allMsgs.some(m => m.slotCard === k && isLiveCard(m) && !responseWs.resolveCards.has(k)) ||
              responseWs.newMessages.some(m => m.slotCard === k)
            const target = pickSlotToForce(openSlots, responseWs.values, askCount, hasLiveCard)
            const def = target ? getSlotDef(target) : undefined
            if (def && target) {
              // The coach asked something off setup (the fourth follow-up, his "Up to 3, then back"): the app's
              // question REPLACES that question rather than sitting under it. The coach's reaction stays.
              if (coachAsked) responseWs.newMessages = dropCoachQuestions(responseWs.newMessages)
              const timesSteppedIn = allMsgs.filter(m => FORCED_ASK_MARKERS.some(marker => m.content.startsWith(marker))).length
              // A dead end gets the question alone; only a stuck conversation gets a lead.
              const lead = stuck ? forcedAskLead(timesSteppedIn, target !== canonicalNext, def.control === 'text') : ''
              responseWs.newMessages.push({
                role: 'assistant',
                content: lead ? `${lead} ${cardQuestion(target as SlotKey, responseWs.values, responseWs.confirmed)}` : cardQuestion(target as SlotKey, responseWs.values, responseWs.confirmed),
                slotCard: def.control === 'text' ? undefined : target,
                asksSlot: def.control === 'text' ? target : undefined,
              })
            }
          }
        }
      }
      commitWorkingState(responseWs)
    } catch {
      // WHAT HAPPENED, AND THE WAY ON (2 Nov 2026, the UX pass, item 4; whole-app test #30). This said "say that again"
      // to someone who had tapped an answer, offered no retry, and the next question never came. A tapped or matched
      // answer is committed BEFORE this call, so it is kept: say so, and ask the next open question from the app's own
      // list (the stuck-slot rescue's shape). A typed message that answered nothing goes back in the box to resend.
      const next = answeredThisTurn ? openSlotsInOrder(ws.confirmed, ws.values)[0] : undefined
      const def = next ? getSlotDef(next) : undefined
      const saved = timedOut ? COACH_TOO_SLOW_SAVED : 'I couldn’t reach your coach just then, but your answer is saved.'
      setMessages(prev => [
        ...prev,
        def && next
          ? { role: 'assistant', content: `${saved} Next: ${cardQuestion(next as SlotKey, ws.values, ws.confirmed)}`, slotCard: def.control === 'text' ? undefined : next, asksSlot: def.control === 'text' ? next : undefined }
          : answeredThisTurn
            ? { role: 'assistant', content: saved }
            : { role: 'assistant', content: timedOut ? COACH_TOO_SLOW_RESEND : `I couldn’t reach your coach just then, so that didn’t go through. ${BACK_IN_BOX}` },
      ])
      if (!answeredThisTurn && !preRecorded) setInput(trimmed)
    } finally {
      // A typed reply to an edit prompt has now been through the coach. Put
      // the prompt away whatever came back, so the summary can return: with
      // the summary hidden and no tab bar, a prompt left open here would be a
      // dead end. If the change did not take, the row still says so.
      if (editingKey) {
        setMessages(prev => prev.map(m => (isOpenEdit(m) ? { ...m, slotCardResolved: true } : m)))
        setEditingKey(null)
        setJustEdited(editingKey)
      }
      setBusy(false)
    }
  }

  /**
   * An answer given to an edit prompt opened from the summary. Returns true
   * when it was settled here, with no trip to the coach.
   *
   * Nothing needs asking when the change leaves the plan buildable: the value
   * is validated and recorded like any other tap, the person's own bubble says
   * what they chose, and the summary comes straight back with the new value in
   * its row. The coach used to be sent this turn too, and whatever it said —
   * sometimes a fresh question — landed above a summary that was still open.
   *
   * When the change OPENS a question (a barbell tier makes the working-lifts
   * question apply), the summary stays away and the coach is asked, so the new
   * question arrives at the bottom of the conversation like any other.
   */
  const settleEdit = (ws: WorkingState, said: string, forCoach?: string): boolean => {
    if (!editingKey) return false
    const stillBuildable =
      missingRequiredSlots(ws.values).length === 0 && unconfirmedOptionalSlots(ws.confirmed, ws.values).length === 0
    if (!stillBuildable) return false // sendMessage closes the edit when its turn ends
    setMessages(prev => [
      // Whatever was answered, the edit is over: a prompt left open here (the
      // answer came from a different card further up) would sit in the
      // conversation looking live under a summary that has moved on.
      ...prev.map(m => (isOpenEdit(m) ? { ...m, slotCardResolved: true } : m)),
      { role: 'user', content: said, ...(forCoach ? { forCoach } : {}) },
    ])
    commitWorkingState(ws)
    setJustEdited(editingKey)
    setEditingKey(null)
    return true
  }

  // --- chip interactions -------------------------------------------------

  const handleToggleMulti = (key: SlotKey, value: string) => {
    setValues(v => ({ ...v, [key]: toggleValue(multiSelection(key, v), value) } as OnboardingSlotValues))
  }

  const handleResolveSingle = (key: SlotKey, value: string) => {
    const def = getSlotDef(key)
    if (!def) return
    // A tap on a stale card (its gate closed after an earlier answer
    // changed — the user scrolled back to it) must not write either; the
    // model-driven paths above got the same guard for the same reason.
    if (!isSlotApplicable(def, values)) return
    const ws = makeWorkingState()
    // false: a tap is not a mapping — see applySlot's note.
    if (!applySlot(ws, key, coerceSlotValue(def, value), values, false)) return
    const label = def.options?.find(o => String(o.value) === value)?.label ?? value
    // "I KNOW MY NUMBERS" IS ANSWERED WITH THE BOXES, here, with no trip to
    // the coach (19 Oct 2026, her live test: the coach replied "Got those
    // numbers down." and moved on, so nothing was ever asked). The coach hears
    // about it on the next turn, with the numbers. From the summary too: an
    // edit that says she knows them is not settled until the boxes are — the
    // edit stays open, so their Save or Skip settles it here (settleEdit) and
    // the summary comes back with the numbers in it.
    if (key === 'knowsWorkingLifts' && liftBoxesDue(ws.values, ws.confirmed, cardedSlots(messages))) {
      ws.newMessages.push({ role: 'user', content: label }, { role: 'assistant', content: LIFT_BOXES_ASK, slotCard: 'knownSquatKg' })
      commitWorkingState(ws)
      scrollToBottom(true)
      return
    }
    if (settleEdit(ws, label)) return
    void sendMessage(label, ws)
  }

  /** The health screen's Next: its answers together, one turn. */
  const handleResolveHealth = (a: HealthScreenAnswer) => {
    const ws = makeWorkingState()
    if (!applySlot(ws, 'healthSymptoms', a.symptoms, values, false) || !applySlot(ws, 'currentTraining', a.training, values, false)) return
    const known = parseSportsSlot(values.otherSports) ?? []
    const rest = known.slice(1)
    if (a.sport || a.sportCleared) {
      const sports = a.sport ? mergeSports(rest, [a.sport]) : rest
      applySlot(ws, 'otherSports', sports.length > 0 ? formatSportsSlot(sports) : '', values, false)
    }
    ws.resolveCards.add('healthSymptoms')
    const said = [displaySlotValue(getSlotDef('healthSymptoms')!, ws.values), displaySlotValue(getSlotDef('currentTraining')!, ws.values), ...(a.sport ? [describeActivity(a.sport)] : [])].join(' · ')
    // THE COACH IS TOLD IT WAS ANSWERED, NEVER WHAT HE TICKED.
    const told = ["I've answered the health questions on the app's card.", `Training right now: ${displaySlotValue(getSlotDef('currentTraining')!, ws.values)}.`, ...(a.sport ? [`I also do ${describeActivity(a.sport)}.`] : [])].join(' ')
    if (settleEdit(ws, said, told)) return
    void sendMessage(said, ws, told)
  }

  const handleResolveMulti = (key: SlotKey, companion?: { key: SlotKey; value: string }) => {
    const def = getSlotDef(key)
    if (!def) return
    if (!isSlotApplicable(def, values)) return
    const selected = multiSelection(key, values)
    const ws = makeWorkingState()
    // THE SECOND QUESTION ON THE SAME SCREEN (his "Light trim", 14 Nov 2026): answered by this Next, said back with it.
    let companionSaid = ''
    const companionDef = companion ? getSlotDef(companion.key) : undefined
    if (companion && companionDef) {
      if (companionDef.control === 'text') {
        // Foods to leave out: the typed words as a list, or an empty answer (asked, nothing to add).
        // WORDS THAT ARE NOT A FOOD HOLD THE SCREEN (18 Nov 2026): "I'm vegetarian" or "I love pizza" typed here was
        // saved as a food of that name, a row that left nothing out. The app says so and waits; nothing is recorded.
        const typed = readFoodList(companion.value, 'avoid')
        const unreadSaid = unreadFoodLine(typed.unread, 'avoid')
        if (unreadSaid) {
          setMessages(prev => [...prev, { role: 'assistant', content: unreadSaid }])
          return
        }
        const foods = typed.foods
        if (applySlot(ws, companion.key, foods.join(', '), values, false) && foods.length > 0) companionSaid = `leave out ${foods.join(', ')}`
      } else if (companion.value !== '' && applySlot(ws, companion.key, coerceSlotValue(companionDef, companion.value), values, false)) {
        companionSaid = companionDef.options?.find(o => String(o.value) === companion.value)?.label ?? companion.value
      }
    }
    if (!applySlot(ws, key, selected, values, false)) {
      // Belt-and-braces: SlotChipsCard disables Done for a required-empty
      // multi, but a validation miss must still be LOUD, never a no-op.
      setMessages(prev => [...prev, { role: 'assistant', content: 'I need at least one there — tap the ones that work for you.' }])
      return
    }
    // SAID BACK THROUGH THE SAME FUNCTION AS THE SUMMARY AND THE TICK, so all three list the choices in the order they
    // are shown (the bubble read "Thu, Mon" in tap order while the tick beside it read "Mon, Thu").
    const picked = displaySlotValue(def, ws.values)
    const labels = companionSaid ? `${picked} · ${companionSaid}` : picked
    if (settleEdit(ws, labels)) return
    void sendMessage(labels, ws)
  }

  /**
   * Save one card's worth of numeric answers. Mirrors the chip path: record
   * every value first, then send ONE turn carrying all of them, so the coach
   * never sees a half-filled state and never re-asks for a number just given.
   */
  const handleResolveNumeric = (entries: { key: SlotKey; raw: string }[]) => {
    if (entries.length === 0) return
    const ws = makeWorkingState()
    const saved: string[] = []
    for (const { key, raw } of entries) {
      const def = getSlotDef(key)
      if (!def) continue
      // false: they typed the value into a labelled field — nothing was
      // mapped, so no confirmation line is owed (see applySlot).
      // A converted value DOES owe a receipt even though they typed into a
      // labelled field: they typed 5'10" and the app stored 178, and that
      // substitution must be visible at the moment it can still be corrected.
      const note = conversionNoteFor(def, raw)
      if (applySlot(ws, key, coerceSlotValue(def, raw), values, !!note, note)) {
        // The date of birth rides with the age it made; the age is what is said back (his 9 Nov option 1).
        if (key !== 'dateOfBirth') saved.push(`${def.shortLabel.toLowerCase()} ${raw}`)
      }
    }
    if (saved.length === 0) {
      setMessages(prev => [...prev, { role: 'assistant', content: 'That didn’t look right — check the numbers and try again.' }])
      return
    }
    // A LIFT BOX LEFT EMPTY IS AN ANSWER: "fill in the ones you know". Without
    // this the empty ones stayed open, and setup would keep asking for a
    // bench she had just told it, by leaving it out, that she doesn't know.
    if (entries.some(e => isKnownLiftSlot(e.key))) {
      const blanks = ONBOARDING_SLOTS
        .filter(d => isKnownLiftSlot(d.key) && isSlotApplicable(d, ws.values) && !ws.confirmed.has(d.key))
        .map(d => d.key)
      declineSlots(ws, blanks)
    }
    if (settleEdit(ws, saved.join(', '))) return
    void sendMessage(saved.join(', '), ws)
  }

  /**
   * The user tapped "Prefer not to say". Records the decline(s), then sends
   * ONE turn saying so in their own voice — the coach needs to hear it, or
   * its next turn asks the same question again.
   */
  const handleDecline = (keys: SlotKey[]) => {
    const ws = makeWorkingState()
    const declined = declineSlots(ws, keys)
    if (declined.length === 0) return
    const labels = declined.map(k => getSlotDef(k)?.shortLabel.toLowerCase() ?? k)
    if (settleEdit(ws, `I'd rather not say — skip ${labels.join(', ')}`)) return
    void sendMessage(`I'd rather not say — skip ${labels.join(', ')}`, ws)
  }

  /**
   * Re-open one already-answered question so the user can change it.
   *
   * Deliberately does NOT clear the slot from `confirmed`. Clearing it would
   * flip readyToGenerate false, so anyone who opened a row and then changed
   * their mind would be left staring at a disabled Generate with nothing
   * telling them why — a brand-new dead end in the pass meant to remove
   * them. Leaving it confirmed costs nothing: applySlot has no
   * confirmed-guard on write, so answering the re-opened card simply
   * overwrites, and commitWorkingState marks every card carrying this slot
   * key resolved, this new one included.
   *
   * This is a USER action, so it bypasses the `confirmed.has(key)` guard in
   * executeActions — that guard stops the MODEL re-asking answered
   * questions, which is still exactly what we want.
   */
  const handleEditSlot = (key: SlotKey) => {
    if (busy) return
    const def = getSlotDef(key)
    if (!def || !isSlotApplicable(def, values)) return
    // THE PROMPT GOES WHERE THE PERSON IS LOOKING (test log M4, 9 Oct 2026).
    // It used to be appended to the conversation while the summary stayed
    // open underneath it — so it rendered ABOVE a card taller than the screen,
    // the tap looked dead, and every further tap stacked another copy. Now the
    // summary is put away while one row is being changed: the prompt and its
    // control are the last thing on screen, there is only ever one of them,
    // and the summary returns by itself when the edit is answered or dropped.
    if (editingKey === key) { scrollToBottom(true); return }
    setMessages(prev => [
      // One edit at a time: a prompt still open for another row is replaced.
      ...prev.filter(m => !isOpenEdit(m)),
      {
        role: 'assistant',
        content: editPromptFor(def),
        slotCard: def.control === 'text' ? undefined : key,
        asksSlot: def.control === 'text' ? key : undefined,
        slotCardEditing: true,
      },
    ])
    setJustEdited(null)
    setEditingKey(key)
    setReviewOpen(false)
  }

  /** Back to the summary with nothing changed. */
  const handleLeaveEdit = () => {
    setMessages(prev => prev.filter(m => !isOpenEdit(m)))
    setEditingKey(null)
    setReviewOpen(true)
  }

  const handleGenerate = () => {
    if (!readyToGenerate) return
    // 16 and over (minimum-age.ts): the stop screen is drawn instead of the summary, and this holds it anyway.
    if (isUnderMinimumAge(values.age)) return
    // Stamp the draft as a chat-path completion BEFORE handing off: App.tsx
    // flushes queued context facts/goals only for a completing draft, so a
    // draft abandoned mid-conversation can never attach its facts to a
    // profile built by a later, separate run.
    saveOnboardingDraft({
      ...emptyDraft(),
      values,
      confirmedSlots: Array.from(confirmed),
      messages: toDraftMessages(messages),
      pendingContextFacts,
      pendingGoals,
      parkedQuestions,
      completing: true,
    })
    // Handed to the first chat, which is where "I'll come back to it" is kept.
    // Written even when empty, so an earlier setup's questions never resurface.
    saveParkedQuestions(parkedQuestions)
    onComplete(assembleProfile(values))
  }

  // --- render ------------------------------------------------------------

  // THE COMPOSER MUST RIDE ABOVE THE SOFT KEYBOARD, and until now it was the
  // one screen in the app that didn't.
  //
  // Reported from a real phone: with the keyboard up, the text field sat
  // BELOW the fold and had to be scrolled to. On the very first screen a new
  // user ever sees, on the only control that moves the conversation forward.
  //
  // Cause: this wrapper was `min-h-screen` (100vh) with the composer as an
  // ordinary last flex child. 100vh is the viewport WITHOUT the keyboard, so
  // once the keyboard opened the layout stayed full height while the visible
  // area halved, pushing the composer off-screen. Android also counts the
  // collapsing URL bar in 100vh, which is why it could need a scroll even
  // before anything was focused.
  //
  // Fixed the way ChatAssistant already does it — fixed position plus
  // useViewportInset — rather than with 100dvh, because dvh alone does not
  // cover iOS Safari: it resizes the VISUAL viewport but not the LAYOUT
  // viewport, so a bottom-anchored element still ends up under the keyboard.
  // The hook's own doc comment records that; it is why the hook exists.
  //
  // Simpler than ChatAssistant's version: onboarding has no tab bar and no
  // BottomDock to clear, so the only offset is the keyboard itself.
  // (useViewportInset is called up with the refs — the scroll effects need it
  // too, and a hook cannot be read before it runs.)
  const canSend = !busy && input.trim().length > 0
  /* The v2 contextual placeholder. With no buttons on screen, this is the
     only standing hint at what kind of answer fits.

     IT USED TO FOLLOW THE CANONICAL NEXT OPEN SLOT, and Ashley caught it on
     a real phone showing the wrong hint twice in one run:

       coach asked "what should I call you?"     composer: "Tell me your goal…"
       coach asked about style and equipment     composer: "How active is your day?"

     Two different causes behind one symptom. The name one is structural:
     displayName is in NEVER_BLOCKING_SLOTS, so it appears in NEITHER open
     list and could never win the hint — on the very first question of the
     app, the placeholder was guaranteed to describe a different question.
     The second is that the canonical next slot is a GUESS at what the coach
     just asked, and the coach does not always ask in canonical order.

     So ask the conversation instead of the slot list. The most recent
     message that actually put a question on screen — a live chip card, or
     the scripted opener's own name ask — is the coach stating what it is
     waiting for, rather than us inferring it. The canonical next open slot
     stays as the fallback for turns that presented nothing (a tangent, a
     free-text question), which is what it is genuinely good for.

     Note this deliberately DIVERGES from the stuck-rescue and the dead-air
     guard, which still use the canonical next: their job is "the coach
     produced nothing useful, so pick the next question ourselves", where the
     slot list is the right authority. This one's job is "describe the
     question already on screen", where it is not.

     Falls back to "Say anything…", which stays honest when nothing specific
     is pending (the review, or a tangent). */
  /**
   * A card can stop applying while it is still on screen: correct an earlier
   * answer and a later question can close behind it (say you're a beginner
   * and the working-lifts question no longer applies to you). handleResolveSingle
   * refuses the write in that state — correctly, it is a stale card — but the
   * chips carried on LOOKING tappable and silently did nothing, which is the
   * worst version of both. A control that cannot act must not be offered;
   * SlotChipsCard renders nothing when resolved, so the dead grid goes away.
   */
  const cardStillApplies = (key: string) => {
    const def = getSlotDef(key)
    return !def || isSlotApplicable(def, values)
  }

  /** The box's one round button: the mic while it is empty (where the phone can listen), send once there is text. */
  const showMic = !!speechRecognizer() && !input.trim()
  const pendingHint = (() => {
    // A text answer being changed from the summary is typed here, so say which.
    const editingDef = editingKey ? getSlotDef(editingKey) : undefined
    if (editingDef?.control === 'text' && editingDef.inputHint) return editingDef.inputHint
    // One number being changed is that number's own hint, never its group's ("age, height and weight…" over weight).
    if (editingDef?.control === 'numeric') return editingDef.inputHint ?? 'Say anything…'
    // Indices, not just the message, because WHICH IS NEWER decides it.
    // Fourth failure in this block, reported by Ashley: correct an answer and
    // the coach's next question arrives with no card of its own, so this
    // found an OLDER card still pending further up and named that question
    // instead of the one she was looking at.
    let askedIdx = -1
    let coachQuestionIdx = -1
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i]
      if (askedIdx < 0 && (isLiveCard(m) || (m.asksSlot && !confirmed.has(m.asksSlot)))) askedIdx = i
      if (
        coachQuestionIdx < 0 && m.role === 'assistant' && !m.isReceipt
        && m.content !== RESUME_BANNER && m.content.includes('?')
      ) coachQuestionIdx = i
      if (askedIdx >= 0 && coachQuestionIdx >= 0) break
    }
    const asked = askedIdx >= 0 ? messages[askedIdx] : undefined
    // The coach has asked something SINCE that card. Whatever the card says,
    // it is not the question on screen, and naming it would contradict what
    // she can read directly above the box — the same rule the fallback below
    // already follows. "Say anything…" is true here; a stale question is not.
    const staleCard = askedIdx >= 0 && coachQuestionIdx > askedIdx
    const key = staleCard
      ? undefined
      : asked && isLiveCard(asked) ? asked.slotCard : asked?.asksSlot
    if (key) {
      // A GROUPED CARD ASKS THREE THINGS, so naming one of them is wrong —
      // and the first member is the likeliest to be the one already filled in.
      // Reported live: age/height/weight on screen with 37 already entered,
      // and the box read "Your age…".
      //
      // Name what is still OUTSTANDING, in the card's own order. Once two of
      // the three are in, the hint narrows with them; when the last one is
      // filled the card resolves and this branch stops running.
      const group = numericGroupFor(key as SlotKey)
      if (group.length > 1) {
        const outstanding = group.filter(k => {
          const v = values[k]
          return v === null || v === undefined || v === ''
        })
        const names = (outstanding.length > 0 ? outstanding : group)
          .map(k => { const d = getSlotDef(k); return d?.askLabel ?? d?.shortLabel?.toLowerCase() })
          .filter(Boolean) as string[]
        if (names.length > 1) {
          return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}…`
        }
        if (names.length === 1) return getSlotDef(outstanding[0] ?? group[0])?.inputHint ?? 'Say anything…'
      }
      return getSlotDef(key as SlotKey)?.inputHint ?? 'Say anything…'
    }

    // THE FALLBACK IS A GUESS, SO IT MUST NOT OVERRIDE A QUESTION ON SCREEN.
    //
    // Reported live, third time this placeholder has said the wrong thing:
    // the coach asked "what are your current working weights for your squat,
    // bench, and deadlift?" and the composer read "Which days?". The coach
    // had asked freehand — no chip card, no asksSlot — so `asked` found
    // nothing and the canonical-next-slot fallback ran. That fallback cannot
    // see the lift slots at all (they are requiredIf-conditional, and
    // openSlotsInOrder surfaces neither branch until the condition resolves),
    // so it skipped past them and landed on trainingDays.
    //
    // The fallback is still right when nothing is pending — after an answered
    // card, the next canonical question genuinely IS what comes next. It is
    // only wrong when the coach has just asked something we could not map: a
    // guess then contradicts a question the user can read directly above the
    // box. "Say anything…" is true in that state; naming a different question
    // is not.
    // NOT simply "the last assistant message": on resume the app appends a
    // RESUME_BANNER ("Welcome back — picking up right where we left off"),
    // and receipts ("✓ Name — Ashley") are assistant lines too. Neither is a
    // question, and letting either stand in for one hid the real question
    // behind it — which is exactly how the first version of this fix passed
    // live and failed in the harness.
    const lastCoachLine = [...messages].reverse().find(
      m => m.role === 'assistant' && !m.isReceipt && m.content !== RESUME_BANNER,
    )
    const askedSomethingUnmapped = !!lastCoachLine
      && !lastCoachLine.slotCard && !lastCoachLine.asksSlot
      && lastCoachLine.content.includes('?')
    if (askedSomethingUnmapped) return 'Say anything…'

    const next = openSlotsInOrder(confirmed, values)[0]
    return (next ? getSlotDef(next as SlotKey)?.inputHint : undefined) ?? 'Say anything…'
  })()

  // Has the person said anything yet? Drives whether the sign-in offer is
  // shown above the box. Reads the transcript rather than a flag, so a
  // resumed draft counts as "already started" without anything extra stored.
  const hasSpoken = messages.some(m => m.role === 'user')

  // THE TURN ON SCREEN (design handoff 2e). Everything after the last thing
  // she said is the coach's current turn; its last spoken line is the
  // question. The card is the newest one still open in that turn.
  //
  // A CARD STILL WAITING FOR AN ANSWER HOLDS THE SCREEN OPEN. Somebody who
  // asks a question of their own mid-setup ("what's a deload?") has not
  // answered the card above it, and that card must not vanish with the turn:
  // the screen then starts at the oldest card still open, and what was said
  // since is drawn under it, her lines as bubbles.
  const liveCard = (m: (typeof messages)[number]) =>
    !!m.slotCard && !m.slotCardSuperseded && !m.slotCardResolved && cardStillApplies(m.slotCard)
  let lastUserIdx = -1
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i].role === 'user') { lastUserIdx = i; break }
  const oldestLiveCard = messages.findIndex(liveCard)
  const turnStart = oldestLiveCard >= 0 && oldestLiveCard <= lastUserIdx ? oldestLiveCard : lastUserIdx + 1
  let prevUserIdx = -1
  for (let i = turnStart - 1; i >= 0; i--) if (messages[i].role === 'user') { prevUserIdx = i; break }
  let questionIdx = -1
  for (let i = messages.length - 1; i >= turnStart; i--) {
    const m = messages[i]
    if (m.role === 'assistant' && !m.isReceipt) { questionIdx = i; break }
  }
  let cardOnScreen: SlotKey | null = null
  let cardHostIdx = -1
  for (let i = messages.length - 1; i >= turnStart; i--) {
    if (liveCard(messages[i])) { cardOnScreen = messages[i].slotCard as SlotKey; cardHostIdx = i; break }
  }
  // THE HEADLINE IS THE QUESTION THE OPTIONS ANSWER (his fresh setup, 21 Dec 2026): the activity options sat under
  // "How are your sleep and stress at the moment?", because the newest line was set large while the options came from
  // an older card still open. When the newest line does not ask the card's question, the card's own line is the
  // headline, and the lines after it are drawn with their questions taken out (one question on screen).
  const newestAsksCard = questionIdx >= 0 && !!cardOnScreen
    && (messages[questionIdx].slotCard === cardOnScreen || questionAsksSlot(cardOnScreen, questionPartOf(messages[questionIdx].content)))
  if (cardOnScreen && cardHostIdx >= 0 && cardHostIdx !== questionIdx && !newestAsksCard) questionIdx = cardHostIdx
  // ONE SET OF OPTIONS ON SCREEN: an older card still open is not drawn under a newer one. Its question is not lost:
  // nothing is recorded for it, so it comes round again.
  // (An answer being CHANGED from the summary is his own tap, not a question: the card still open stays beside it.)
  const cardDrawn = (i: number) => !liveCard(messages[i]) || i === cardHostIdx || (cardHostIdx >= 0 && !!messages[cardHostIdx].slotCardEditing)
  // ...and a question asked in the coach's own words is read for the question it asks (his fresh setup, 21 Dec 2026:
  // "male or female formula?" read "Training", the section of the recovery question before it).
  const headlineAsks = (() => {
    if (questionIdx < 0) return undefined
    const q = questionPartOf(messages[questionIdx].content)
    return ONBOARDING_SLOTS.find(d => !confirmed.has(d.key) && isSlotApplicable(d, values) && questionAsksSlot(d.key as SlotKey, q))?.key
  })()
  // SKIP, EXACTLY WHERE "PREFER NOT TO SAY" WAS: a single-choice or number
  // question the plan does not need. Never a multi-select — injuries and diet
  // record "none" through their own Next, and a skip there would assemble
  // into the same empty list while meaning "not given".
  const skipKeys: SlotKey[] = (() => {
    const def = cardOnScreen ? getSlotDef(cardOnScreen) : undefined
    // AN OPTIONAL TYPED QUESTION HAS ITS SKIP TOO (the setup walk, 18 Nov 2026: "What do you usually eat?" had no way
    // past it but typing something). Never the name itself. WHOEVER WORDED IT (22 Dec 2026): asked in the coach's own
    // words it carries no tag, so it is read for what it asks, else taken as the next open question.
    if (!def) {
      const tagged = typedSkipKeys(textQuestionOnScreen(messages, confirmed), values)
      const asks = questionIdx >= 0 && messages[questionIdx].content.includes('?')
      return tagged.length > 0 || !asks || reviewOpen ? tagged : typedSkipKeys(headlineAsks ?? openSlotsInOrder(confirmed, values)[0], values)
    }
    if (def.control === 'text') return typedSkipKeys(def.key, values)
    if (def.control !== 'single' && def.control !== 'numeric') return []
    // A number being CHANGED from the summary can be taken back to "Not given" (QA round 3: once a weight was
    // given, nothing could undo it). A first ask offers the group's unanswered ones, as before.
    const keys = def.control === 'numeric'
      ? (editingKey === def.key ? [def.key] : (numericGroupFor(def.key) as SlotKey[]).filter(k => !confirmed.has(k)))
      : [def.key]
    return keys.length > 0 && keys.every(k => { const d = getSlotDef(k); return !!d && canDeclineSlot(d, values) }) ? keys : []
  })()
  // WHERE THE CONVERSATION IS, NOT WHAT IS FIRST ON THE LIST (QA round 3, 8 Nov 2026): a question asked in the
  // coach's own words names no slot, and the header fell back to the first unanswered one, so the foods question read
  // "Body · 14 of 18" and the name question "Training · 1 of 17". It now keeps the section of the latest question
  // that did name one, and before any has, it is the name the coach asks first.
  const lastNamedSlot = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i]
      if (m.role !== 'assistant' || m.isReceipt) continue
      const k = m.slotCard ?? m.asksSlot
      if (k) return k
    }
    return null
  })()
  const sectionKey = cardOnScreen
    ?? (questionIdx >= 0 ? messages[questionIdx].asksSlot : undefined)
    ?? headlineAsks
    ?? lastNamedSlot
    ?? (!confirmed.has('displayName') ? 'displayName' : openSlotsInOrder(confirmed, values)[0] ?? null)
  const sectionLabel = setupSectionOf(sectionKey)
  const stepNow = Math.min(requiredCount, Math.max(highestStepRef.current, 1, Math.min(requiredCount, answeredCount + 1)))
  highestStepRef.current = Math.max(highestStepRef.current, stepNow)

  // THE APP IS FOR 16 AND OVER (his ruling 26 Nov 2026): an age under 16, however it was given (the card, typed, or set
  // by the coach), replaces the conversation with the stop screen, and no profile is ever made from it. The one way
  // back is a wrong birthday: the age is cleared and asked again.
  if (isUnderMinimumAge(values.age)) {
    return (
      <UnderAgeScreen onFix={() => {
        setValues(v => ({ ...v, age: '', dateOfBirth: '' } as OnboardingSlotValues))
        handleEditSlot('age')
      }} />
    )
  }

  const composerBottomStyle = isKeyboardOpen
    ? { bottom: insetPx }
    : { bottom: 'env(safe-area-inset-bottom)' }

  return (
    /* h-, NOT min-h-. With min-height the column is free to grow past the
       viewport, and it did: measured at 390x844 the canvas was 875px tall and
       the "scroll container" below reported scrollHeight === clientHeight ===
       799 — nothing to scroll. Every scrollTo in the auto-scroll block was a
       no-op, and what actually moved was the PAGE, which nothing here
       controls and which parks the newest message under the fixed composer.
       overflow-hidden keeps that page-level scroll from coming back. */
    <div className="h-[100dvh] overflow-hidden flex flex-col ob-canvas">
      {/* THE COACH HEADER (design handoff 2e, 10 Oct 2026): who is asking,
          which part of setup this is and how far through, and Skip wherever
          the question on screen can already be declined (canDeclineSlot) —
          never on a required question. Her ruling names it "Your Personal
          TrAIner", not the brief's "Your coach". */}
      <div className="max-w-md w-full mx-auto px-[22px] pt-5">
        <div className="flex items-center gap-3">
          <div className="ob-coach-avatar size-[34px] shrink-0 rounded-full flex items-center justify-center text-primary-foreground">
            <MessageCircle className="size-[17px]" strokeWidth={2.2} />
          </div>
          <div className="flex-1 min-w-0 flex flex-col">
            <span className="text-[0.875rem] font-semibold text-foreground">Your Personal TrAIner</span>
            <span className="text-[0.6875rem] text-muted-foreground" data-onboarding-step>
              {setupStepLine(sectionLabel, sectionKey ?? null, stepNow, requiredCount)}
            </span>
          </div>
          {skipKeys.length > 0 && !busy && (
            <button
              type="button"
              className="hit-slop-44 shrink-0 text-[0.75rem] text-muted-foreground"
              onClick={() => handleDecline(skipKeys)}
              data-onboarding-skip
            >
              Skip
            </button>
          )}
        </div>
        {/* SIX TICKS, done / now / to come. The real counts stay on the
            progressbar role for a screen reader. */}
        <div
          className="mt-3.5 grid grid-cols-6 gap-1"
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={0}
          aria-valuemax={requiredCount}
          aria-valuenow={answeredCount}
        >
          {Array.from({ length: PROGRESS_TICKS }, (_, i) => {
            const doneTicks = requiredCount > 0 ? Math.floor((answeredCount / requiredCount) * PROGRESS_TICKS) : 0
            const look = i < doneTicks ? 'done' : i === doneTicks ? 'now' : 'next'
            return (
              <span
                key={i}
                data-tick={look}
                className={`h-[3px] rounded-full ${look === 'done' ? 'bg-primary glow-mint-box' : ''}`}
                style={look === 'now' ? { background: 'rgba(var(--glow-rgb), .45)' } : look === 'next' ? { background: 'color-mix(in srgb, var(--role-ai-accent) 30%, transparent)' } : undefined}
              />
            )
          })}
        </div>
      </div>

      {/* The base pb-28 clears the now-fixed composer — without it the last
          chip card or the Generate button sits underneath it and cannot be
          tapped. The extra insetPx is for iOS: 100dvh above shrinks with the
          keyboard on Chrome Android, but iOS Safari leaves the LAYOUT
          viewport at full height, so there the container never gets shorter
          and the composer would ride up over the last message instead. */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        /* min-h-0 is load-bearing, not tidying. A flex item defaults to
           min-height:auto, which refuses to shrink below its content — so
           `flex-1 overflow-y-auto` alone grows the box instead of scrolling
           inside it, which is exactly what was measured. */
        className="flex-1 min-h-0 overflow-y-auto px-[22px] pb-28"
        style={isKeyboardOpen ? { paddingBottom: insetPx + 112 } : reviewOpen ? { paddingBottom: 184 } : undefined}
      >
        <div ref={contentRef} className="max-w-md w-full mx-auto flex flex-col gap-4 pt-6">
          {/* ONE QUESTION PER SCREEN (2e). What she said last, as a bubble on
              the right; then the coach's turn since — its lead-in small, its
              question large — and the card that answers it. Earlier turns are
              not drawn; nothing in them is lost (the review shows every
              answer, and every one can be changed there). */}
          {prevUserIdx >= 0 && (
            <div className="ob-message-in ob-user-bubble ml-auto w-fit max-w-[78%]" data-onboarding-previous data-tester-private={messages[prevUserIdx].forCoach ? '' : undefined}>
              {messages[prevUserIdx].content}
            </div>
          )}
          {/* WHAT WAS JUST SAVED, beside what she said — never under the
              options of the next question, where a tick reads as an answer
              to it. */}
          {messages.map((msg, i) => i >= turnStart && msg.isReceipt ? (
            <div key={`r${i}`} data-testid="onboarding-tick" className="-mt-2 flex items-center justify-end gap-1.5 pr-1">
              <Check className="size-3 shrink-0 text-primary-text" />
              <p className="text-xs text-muted-foreground">{msg.content.slice(RECEIPT_PREFIX.length)}</p>
            </div>
          ) : null)}
          {messages.map((msg, i) => i < turnStart || msg.isReceipt ? null : (
              <div key={i}>
                {msg.role === 'user' ? (
                  <div className="ob-message-in ob-user-bubble ml-auto w-fit max-w-[78%]" data-tester-private={msg.forCoach ? '' : undefined}>{msg.content}</div>
                ) : i === questionIdx ? (() => {
                  // THE QUESTION IS THE LAST SENTENCE THAT ASKS. A turn often
                  // opens with a sentence or two ("Nice — four days works.")
                  // before it; those read as the lead-in, small, and only the
                  // question itself is set large.
                  // (The health screen's headline is the app's own title, whoever asked and however.)
                  const [lead, ask, after] = isHealthScreenSlot(cardOnScreen) ? ['', getSlotDef('healthSymptoms')!.question, ''] : splitQuestion(msg.content)
                  // WHY I'M ASKING, and the line between the halves (his "build it", 22 Nov 2026): only on the question
                  // on screen, so the transcript above stays a conversation.
                  const askedKey = (isHealthScreenSlot(cardOnScreen) ? 'healthSymptoms' : msg.slotCard ?? msg.asksSlot) as SlotKey | undefined
                  const why = askedKey ? whyFor(askedKey, values, confirmed) : null
                  const firstFood = !!askedKey && FOOD_SLOTS.includes(askedKey) && !FOOD_SLOTS.some(k => confirmed.has(k))
                  // ONE CONTAINER for both halves: the card under it belongs to
                  // the whole message, and reads as answering it.
                  return (
                    <div>
                      {firstFood && <div className="ob-message-in mb-3 text-[0.9375rem]/[1.45] font-semibold text-primary-text" data-setup-half-line>{FOOD_HALF_LINE}</div>}
                      {lead && <div className="ob-message-in mb-2 text-[0.875rem]/[1.5] text-muted-foreground [text-wrap:pretty]">{lead} </div>}
                      <div
                        className={`ob-message-in font-bold tracking-[-.03em] text-foreground glow-text [text-wrap:pretty] ${ask.length > 120 ? 'text-[1.25rem]/[1.3]' : 'text-[1.75rem]/[1.12]'}`}
                        data-onboarding-question
                      >
                        {ask}
                      </div>
                      {after && <p className="ob-message-in mt-2 text-[0.875rem]/[1.5] text-muted-foreground [text-wrap:pretty]" data-question-after>{after}</p>}
                      {why && <p className="ob-message-in mt-2 text-[0.8125rem]/[1.45] text-muted-foreground" data-setup-why>{why}</p>}
                    </div>
                  )
                })() : (() => {
                  // Every other coach line keeps what it said and loses its question: one question on screen.
                  const said = questionIdx >= 0 && msg.role === 'assistant' && msg.content.includes('?') ? withoutQuestions(msg.content) : msg.content
                  return said ? <div className="ob-message-in text-[0.875rem]/[1.5] text-muted-foreground [text-wrap:pretty]">{said}</div> : null
                })()}
                {msg.slotCard && !msg.slotCardSuperseded && cardDrawn(i) && getSlotDef(msg.slotCard)?.control === 'numeric' && (
                  <SlotNumericCard
                    slotKey={msg.slotCard}
                    values={values}
                    confirmed={confirmed}
                    resolved={!!msg.slotCardResolved || !cardStillApplies(msg.slotCard)}
                    busy={busy}
                    editing={!!msg.slotCardEditing}
                    onResolve={handleResolveNumeric}
                  />
                )}
                {isHealthScreenSlot(msg.slotCard) && !msg.slotCardSuperseded && !msg.slotCardResolved && cardDrawn(i) && (
                  <HealthScreenCard symptoms={values.healthSymptoms ?? []} training={values.currentTraining ?? null} sport={(parseSportsSlot(values.otherSports) ?? [])[0] ?? null} busy={busy} typedSign={!!msg.gpMessage} onDone={handleResolveHealth} />
                )}
                {msg.slotCard && !isHealthScreenSlot(msg.slotCard) && !msg.slotCardSuperseded && cardDrawn(i) && (
                  <SlotChipsCard
                    slotKey={msg.slotCard}
                    values={values}
                    resolved={!!msg.slotCardResolved || !cardStillApplies(msg.slotCard)}
                    busy={busy}
                    onToggleMulti={handleToggleMulti}
                    onResolveSingle={handleResolveSingle}
                    onResolveMulti={handleResolveMulti}
                  />
                )}
              </div>
            ),
          )}
          {/* The coach thinking. Was a single "…" character, which read as a
              rendering glitch more than as someone typing. No label in v2 —
              the header already says who is composing. */}
          {busy && (
            <div className="ob-message-in flex flex-col gap-1.5 py-1.5" aria-live="polite" aria-label="Your Personal TrAIner is typing">
              <div className="flex items-center gap-1.5">
                <span className="ds-typing-dot" />
                <span className="ds-typing-dot [animation-delay:150ms]" />
                <span className="ds-typing-dot [animation-delay:300ms]" />
              </div>
              {slowTurn && (
                <p className="text-[0.78125rem] text-muted-foreground">
                  Still thinking — this one's taking a moment. Nothing's lost; it'll land or I'll say so.
                </p>
              )}
            </div>
          )}

          {/* Escape hatch: if the tracker says everything is answered, the
              Generate button is reachable from the composer area too, not only
              from the review card. Onboarding hides the tab bar (there's no
              profile yet), so any state where the user can see no way forward
              is a dead end — this makes "finish" always reachable.
              Gated on readyToGenerate, not just required-missing: required
              alone let this appear (and Generate succeed) before injuries or
              dietary restrictions had ever been asked — neither is required,
              so an unconfirmed injuries slot silently assembles into an empty
              array, indistinguishable from a real "no injuries" answer. */}
          {/* While one answer is being changed this same button is the way
              back with nothing changed — the edit prompt is put away and the
              summary returns. */}
          {!reviewOpen && readyToGenerate && (
            <Button onClick={editingKey ? handleLeaveEdit : () => setReviewOpen(true)} className="body-go glow-mint-box h-14 w-full rounded-full text-[1.0625rem] font-bold">
              Review and build my plan
            </Button>
          )}

          {reviewOpen && (
            <Card data-testid="onboarding-review" className="body-panel gap-0 border-0 py-4">
              <CardContent className="space-y-0 px-[18px] text-[0.9375rem]">
                <h2 className="pb-2 text-[1.75rem] font-bold leading-[1.12] tracking-[-.03em] text-foreground">Check this is right</h2>
                {ONBOARDING_SLOTS
                  // Only what actually applies to this person: a "don't know
                  // my lifts" answer shouldn't leave three blank weight rows
                  // in the summary they're being asked to confirm.
                  .filter(s => isSlotApplicable(s, values))
                  // Snacks are listed whether or not anyone mentioned them:
                  // the plan includes one by default, and a default the
                  // summary does not show is one nobody can turn off.
                  .filter(s => isSlotRequired(s, values) || confirmed.has(s.key) || s.key === 'includeSnacks')
                  // The date of birth is never a row (its own slot says so): the AGE row is it, and opens the picker.
                  .filter(s => s.key !== 'dateOfBirth')
                  // ONE "Your kit" row (15 Nov 2026, the coeliac nurse saw two): where the ticks apply they already
                  // start from what was said, so the said statement is not a second row.
                  .filter(s => !(s.key === 'kitList' && isSlotApplicable(getSlotDef('kitTicks')!, values)))
                  // 44px TALL, a thumb's height (QA round 3, 8 Nov 2026): the rows were 32px and touch each other, so an
                  // invisible tap area would land on the neighbour; the row itself grows instead.
                  .map(def => (
                  <button
                    key={def.key}
                    type="button"
                    onClick={() => handleEditSlot(def.key)}
                    disabled={busy}
                    data-review-row={def.key}
                    data-tester-private={CARD_ONLY_SLOTS.includes(def.key) ? '' : undefined}
                    data-no-log={CARD_ONLY_SLOTS.includes(def.key) ? '' : undefined}
                    className={`flex w-full items-center justify-between gap-4 border-t border-[color:var(--hairline)] py-2 text-left min-h-[48px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-60 ${justEdited === def.key ? 'bg-[color:rgba(var(--glow-rgb),.10)]' : ''}`}
                    aria-label={`Change ${def.shortLabel}`}
                  >
                    <span className="shrink-0 text-muted-foreground">{def.shortLabel}</span>{' '}
                    <span className="min-w-0 text-right font-medium text-foreground">
                      {isDeclined(def.key, values, confirmed) ? 'Not given' : displaySlotValue(def, values)}
                      {/* A DEFAULT IS SAID TO BE ONE (15 Nov 2026, the coeliac nurse: "Snacks too" read as her answer). */}
                      {def.key === 'includeSnacks' && !confirmed.has('includeSnacks') ? ' (not asked, tap to change)' : ''}
                    </span>
                  </button>
                ))}
                <p className="text-[0.6875rem] text-muted-foreground/70 pt-1">Tap anything above to change it.</p>
                {/* WHAT THE COACH NOTED (7 Nov 2026, Ashley: "anything that you say off piece
                    is logged and taken into account"). The notes from the conversation,
                    shown before they are kept, each removable; said plainly that a note is
                    for the coach and does not change the plan by itself. */}
                {pendingContextFacts.length > 0 && (
                  <div data-testid="onboarding-notes" className="border-t border-border/40 pt-2 mt-1">
                    <p className="font-medium text-foreground">What I'll remember</p>
                    <ul className="mt-1 space-y-0.5">
                      {pendingContextFacts.map(f => (
                        <li key={f.displayText} data-onboarding-note className="flex items-center justify-between gap-2 text-muted-foreground">
                          <span>{f.displayText}</span>
                          <button
                            type="button"
                            onClick={() => setPendingContextFacts(prev => prev.filter(x => x.displayText !== f.displayText))}
                            disabled={busy}
                            aria-label={`Forget: ${f.displayText}`}
                            className="shrink-0 min-h-[44px] min-w-[44px] text-xs underline underline-offset-2 disabled:opacity-60"
                          >
                            Forget
                          </button>
                        </li>
                      ))}
                    </ul>
                    <p className="text-[0.6875rem] text-muted-foreground/70 pt-1">Your coach keeps these in mind when you talk. They don&apos;t change your plan by themselves; the answers above do.</p>
                  </div>
                )}
                {/* ASK ONCE, HERE, because here is the only place both rules
                    can run. The lift questions come BEFORE bodyweight in the
                    slot order, so at the moment someone types a squat number
                    the app cannot yet judge it against their body — only the
                    deadlift/bench pair rule works that early. By the review
                    everything is known and nothing has been generated yet, so
                    this is the last cheap moment to catch a wrong number.

                    A QUESTION, NOT A BLOCK. Ashley's ruling was "ask once,
                    and never skip calibration on it" — the app says what
                    looks wrong and leaves the answer to the person, because
                    some people genuinely are strong. The half that does not
                    depend on their answer is in exercise-plan.ts, where a
                    flagged lift stops anchoring a day-one load. */}
                {liftWarnings.map(w => (
                  <p
                    key={w.lift}
                    className="mt-1 flex items-start gap-1.5 rounded-md p-2 text-[0.71875rem] leading-[1.45]"
                    style={{ background: 'rgba(var(--role-warn-rgb, 245 158 11) / .10)', color: 'var(--role-warn-text)' }}
                  >
                    <AlertTriangle className="mt-[1px] size-3.5 shrink-0" aria-hidden />
                    <span>{w.message} Tap it above if that&apos;s not right — if it is, I&apos;ll start you lighter for a week and build from what you actually log.</span>
                  </p>
                ))}
                {/* Ashley's ruling: ask once more, at the point it matters.
                    Weight is optional and stays optional — this is not a
                    second attempt at the same question in the conversation,
                    where it would just read as nagging. It is here because
                    THIS is where the number is about to be used: weight is
                    what sets every starting weight in the plan, and until now
                    nothing told them that. Says what happens either way and
                    then gets out of the way. */}
                {!values.weightKg && (
                  <p className="text-xs text-muted-foreground border-t border-border/40 pt-2 mt-1">
                    Worth knowing before you build: your weight is what sets the
                    starting weight on every lift. Without it we start
                    everything deliberately light and let your logged sets
                    correct it — that works, it just takes a few sessions to
                    settle.{' '}
                    <button
                      type="button"
                      onClick={() => handleEditSlot('weightKg')}
                      disabled={busy}
                      className="hit-slop-44 underline underline-offset-2 font-medium text-foreground disabled:opacity-60"
                    >
                      Add it now
                    </button>
                    , or carry on without it.
                  </p>
                )}
                {/* VISION.md: "someone beginning exercise for the first time
                    is told, once, plainly and without alarm, to check with a
                    doctor before starting something new — at the point their
                    plan is set up, not buried in a disclaimer." Deterministic
                    and client-rendered rather than left to the model saying it
                    reliably — this is exactly that point. */}
                {isStartingFromNothing(values) && (
                  <p className="text-xs text-muted-foreground border-t border-border/40 pt-2 mt-1">
                    Quick note: if you have any health concerns, it's worth checking with a doctor before starting something new.
                  </p>
                )}
                {/* The button greys out whenever readyToGenerate flips false,
                    which an EDIT can now cause: changing equipment to a
                    barbell tier makes the working-lifts question newly
                    required. Silently disabling it leaves the user with no
                    idea what they did — so name what's outstanding, the same
                    way the early-complete refusal does. */}
                {!readyToGenerate && (
                  <p className="text-xs text-muted-foreground border-t border-border/40 pt-2 mt-1">
                    Still to answer: {[...missing, ...unconfirmedOptional]
                      .map(k => getSlotDef(k)?.shortLabel ?? k)
                      .slice(0, 4)
                      .join(' · ')}
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <div
        ref={composerRef}
        className="ob-composer-fade fixed left-0 right-0 z-40 px-4 pt-6 pb-3"
        style={composerBottomStyle}
      >
        <div className="max-w-md w-full mx-auto flex flex-col gap-2">
        {/* Before the first thing they say, and not after — "are you new or
            coming back?" is a question about the first ten seconds. Leaving it
            above the box for all twelve questions is clutter in the one place
            the screen has to stay quiet. hasSpoken is the honest test: a
            resumed draft already has user turns, so somebody mid-onboarding
            does not get asked again. */}
        {onSignIn && !hasSpoken && (
          <button
            type="button"
            onClick={onSignIn}
            className="self-center rounded-full px-3 py-1.5 text-xs text-muted-foreground underline underline-offset-4 min-h-[44px]"
          >
            Already have an account? Sign in
          </button>
        )}
        {/* PINNED while the summary is read (22 Dec 2026): it opens at its top, so its button stays in reach. */}
        {reviewOpen && !isKeyboardOpen && (
          <Button onClick={handleGenerate} disabled={!readyToGenerate} className="body-go glow-mint-box h-14 w-full rounded-full text-[1.1875rem] font-bold" data-setup-generate>
            Generate My Plan
          </Button>
        )}
        <div className="flex items-center gap-2.5">
          <Input
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && input.trim() && !busy) {
                // preventDefault stops the browser's own Enter handling. On a
                // phone that key is the IME's "Go" action, whose default is to
                // dismiss the keyboard — the exact thing this composer must not
                // do between two questions.
                e.preventDefault()
                const text = input
                setInput('')
                void sendMessage(text)
                refocusComposer(inputRef.current)
              }
            }}
            placeholder={pendingHint}
            // NOT `disabled` while busy: on a phone, disabling the focused
            // input dismisses the keyboard, so the user had to re-tap the
            // field on every single turn. Read-only keeps focus and the
            // keyboard up, and the Enter handler above already refuses to
            // send while busy — the same soft treatment the chips use
            // (pointer-events-none rather than a hard disable).
            readOnly={busy}
            aria-busy={busy}
            // The pill, per the text-only conversation design: no fill, a
            // 1.5px accent hairline, fully rounded. A filled box reads as a
            // form field; an outlined pill reads as somewhere to talk. Every
            // colour is a token — the app has four themes and an accent
            // override on top, so a hex here would be wrong on three of them.
            // v2: a filled pill with a neutral hairline that turns mint on
            // focus, rather than a permanently-accented outline. The accent
            // now marks the field you are IN, so it means something.
            className={`ob-input h-auto rounded-full px-5 py-[15px] text-[1rem] text-foreground placeholder:text-muted-foreground focus-visible:ring-0 ${busy ? 'opacity-60' : ''}`}
          />
          {/* ONE ROUND BUTTON, THE WHATSAPP WAY (9 Nov 2026), his 6 Nov ruling for the chat's message box applied to
              setup's: the mic while the box is empty, send once there is text. Both side by side left the box 192px
              wide, and seven of its typing hints ("How long do you want to cook?", 238px) were cut off mid-word. */}
          {showMic && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className={`size-[52px] shrink-0 rounded-full ${listening ? 'text-primary-text glow-mint' : 'text-muted-foreground'}`}
              aria-label={listening ? 'Listening…' : 'Say it instead'}
              aria-pressed={listening}
              data-onboarding-mic
              onClick={() => {
                const Rec = speechRecognizer()
                if (!Rec || listening) return
                const rec = new Rec()
                rec.lang = navigator.language || 'en-GB'
                rec.interimResults = false
                rec.onresult = e => {
                  const said = e.results[0]?.[0]?.transcript?.trim()
                  if (said) setInput(prev => (prev ? `${prev} ${said}` : said))
                }
                rec.onend = () => setListening(false)
                rec.onerror = () => setListening(false)
                setListening(true)
                try { rec.start() } catch { setListening(false) }
              }}
            >
              <Mic className="size-[22px]" />
            </Button>
          )}
          {!showMic && <Button
            size="icon"
            // v2: a 52px CIRCLE that stays dim until there is something to
            // send, then lights up. The disabled state is the point — it is
            // the only feedback that Enter will do nothing on an empty box.
            // active:scale-[.92] gives the tap somewhere to land on a phone,
            // where there is no hover to confirm the press.
            className={`size-[52px] shrink-0 rounded-full transition-[background-color,transform] duration-200 active:scale-[.92] ${
              canSend
                ? 'body-go glow-mint-box'
                : 'bg-[color:color-mix(in_oklab,var(--border)_50%,transparent)] text-muted-foreground hover:bg-[color:color-mix(in_oklab,var(--border)_50%,transparent)]'
            }`}
            disabled={!canSend}
            // Tapping this used to leave document.activeElement on <body> —
            // measured, not guessed (npm run verify:keyboard) — because a tap
            // focuses the button and emptying the box disables it in the same
            // tick, so not even the button keeps it. On a phone that is the
            // keyboard closing between every question.
            {...keepsComposerFocus}
            onClick={() => {
              const text = input
              setInput('')
              void sendMessage(text)
              refocusComposer(inputRef.current)
            }}
          >
            <Send className="size-[22px]" />
          </Button>}
        </div>
        </div>
      </div>
    </div>
  )
}
