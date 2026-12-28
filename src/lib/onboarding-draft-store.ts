import { initialSlotValues, type OnboardingSlotValues } from '@/lib/onboarding-slots'

// ---------------------------------------------------------------------------
// In-progress conversational-onboarding state, persisted after EVERY slot
// write so a refresh/crash/connection drop at slot 7 of 20 never loses
// slots 1-6. Deliberately a DRAFT, not incremental writes to
// fitness_profiles: the profiles table has seven NOT NULL columns, the
// app's onboarding-vs-app gate can't distinguish a half-filled row from a
// done one, and a partial row would crash plan generation
// (profile.training_days.filter) or silently poison BMR math (null→0).
// The real row is inserted exactly once, at completion, through the same
// atomic pipeline the questionnaire uses.
//
// localStorage rather than a table: under the app's current identity model
// (no auth; the active profile itself is a localStorage id) a server-side
// draft would be keyed by a localStorage draft id anyway, so it survives
// exactly the same set of failures this does — and this needs no migration.
// When real auth lands, drafts should move server-side with it.
//
// Context facts and a stated goal can surface mid-conversation ("training
// for a wedding in June", "aiming for 12% body fat"), but user_context_facts
// and user_goals rows need a profile_id that doesn't exist until completion —
// so they queue here and App.tsx's handleOnboardingComplete flushes them
// right after the insert produces an id.
// ---------------------------------------------------------------------------

const DRAFT_KEY = 'fitplan_onboarding_draft'

export interface DraftMessage {
  role: 'user' | 'assistant'
  content: string
  /** What the setup coach is sent in place of this message: his health answers stay on his screen (gp-hold.ts). */
  forCoach?: string
  /** The app's own approved GP message (GpHold.tsx GpFirstMessage), drawn as that box. */
  gpMessage?: boolean
  /** Present when this assistant turn rendered a chip card; value = slot key. */
  slotCard?: string
  /**
   * This turn ASKED about a slot without offering a card for it — the
   * scripted opener's "what should I call you?" is the only one today.
   *
   * Separate from slotCard because the composer placeholder needs "what
   * question is on screen", and a text slot never produces a card to read
   * that from. Before this existed the app's very first question showed the
   * NEXT question's hint underneath it.
   */
  asksSlot?: string
  /** Chip card already answered/locked (so resume doesn't re-open it). */
  slotCardResolved?: boolean
  /**
   * A NEWER message now carries this question's card, so this copy no longer
   * renders. The coach asked the same thing again further down and the chips
   * moved with the question. `slotCard` is kept — it is how the conversation
   * counts how many times a question has been asked.
   */
  slotCardSuperseded?: boolean
  /**
   * This card was re-opened by the user to CHANGE an answer they already
   * gave, rather than asked for the first time.
   *
   * Persisted rather than kept local because SlotNumericCard hides fields
   * that are already confirmed — without this flag surviving a refresh, a
   * reload part-way through an edit would render the card with no inputs
   * in it at all.
   */
  slotCardEditing?: boolean
}

export interface PendingContextFact {
  rawPhrase: string
  displayText: string
}

export interface PendingGoal {
  metric: 'body_weight_kg' | 'directional'
  baselineValue?: number
  targetValue?: number
  targetDate?: string
  rawPhrase: string
  displayText: string
}

export interface OnboardingDraft {
  version: 1
  values: OnboardingSlotValues
  /** Slot keys explicitly answered or explicitly skipped — the tracker's "asked" set. */
  confirmedSlots: string[]
  messages: DraftMessage[]
  pendingContextFacts: PendingContextFact[]
  pendingGoals: PendingGoal[]
  /**
   * Questions the coach parked ("I'll answer that properly once you're set
   * up"), in the person's own words. Sent back to the coach each turn so the
   * APP counts them — the cap of two is the owner's condition for parking at
   * all — and handed to the first chat after setup, where the promise is kept
   * (parked-questions.ts). Optional: a draft saved before this has none.
   */
  parkedQuestions?: string[]
  /** What is in the box, not sent: a message that failed to go is put back there, and the line over it says so. */
  typed?: string
  /**
   * Stamped true by the conversational flow's Generate button just before it
   * hands off to App.tsx's completion pipeline. The flush of queued context
   * facts/goals onto the new profile runs ONLY for a completing draft — a
   * draft abandoned in favor of the questionnaire must never attach its
   * half-conversation's facts to a form-built profile.
   */
  completing?: boolean
  updatedAt: string
}

export function emptyDraft(): OnboardingDraft {
  return {
    version: 1,
    values: initialSlotValues(),
    confirmedSlots: [],
    messages: [],
    pendingContextFacts: [],
    pendingGoals: [],
    updatedAt: new Date().toISOString(),
  }
}

export function loadOnboardingDraft(): OnboardingDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as OnboardingDraft
    if (parsed?.version !== 1 || !parsed.values || !Array.isArray(parsed.confirmedSlots)) {
      localStorage.removeItem(DRAFT_KEY)
      return null
    }
    // Merge over fresh defaults so a draft written before a new slot was
    // added still loads with the new slot present (unanswered). The array
    // fields are individually hardened — a corrupted non-array member would
    // otherwise pass the spread and blow up the first .map()/.some() on it.
    return {
      ...emptyDraft(),
      ...parsed,
      values: { ...initialSlotValues(), ...parsed.values },
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      ...(typeof parsed.typed === 'string' ? { typed: parsed.typed } : {}),
      pendingContextFacts: Array.isArray(parsed.pendingContextFacts) ? parsed.pendingContextFacts : [],
      pendingGoals: Array.isArray(parsed.pendingGoals) ? parsed.pendingGoals : [],
      parkedQuestions: Array.isArray(parsed.parkedQuestions) ? parsed.parkedQuestions.filter(q => typeof q === 'string') : [],
    }
  } catch {
    localStorage.removeItem(DRAFT_KEY)
    return null
  }
}

export function saveOnboardingDraft(draft: OnboardingDraft): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, updatedAt: new Date().toISOString() }))
  } catch {
    // Quota/private-mode failure: the conversation continues from React
    // state; only refresh-resume durability is lost.
  }
}

export function clearOnboardingDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY)
    // ...and the number boxes typed but not yet saved (SlotNumericCard), so a new setup starts from nothing.
    localStorage.removeItem('fitplan_onboarding_numeric_draft')
  } catch {
    // ignore
  }
}

