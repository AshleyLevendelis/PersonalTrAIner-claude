import { SYMPTOM_CARD_OPTIONS, CURRENT_TRAINING_OPTIONS, NONE_OF_THESE, symptomPatch, type CurrentTraining } from './gp-hold'
import { ENJOYED_ACTIVITY_OPTIONS, type EnjoyedActivity } from './pathway'
import { RUNNING_GOAL_OPTIONS, isRunningGoal } from './running'
import { ALLERGEN_FOOD_PATTERNS } from './allergen-words'
import { splitFoodList, splitUsualFoods } from './food-list'
import { SELECTABLE_DIETARY_PREFERENCES, type DietaryPreference } from '@/lib/diet-rules'
import { GOALS_THAT_MEAN_TRAIN } from '@/lib/starting-out'
import { liftSetQuestion, liftAsStored, WORKOUT_TYPE_WORDS } from './coach-voice'
import { WORKOUT_TYPES, isWorkoutType } from './enjoyed-training'
import type {
  UserProfile,
  FitnessGoal,
  SessionDuration,
  WorkoutSplit,
  EquipmentAccess,
  TrainingStyle,
  TrainingExperience,
  CoachingPersona,
  MacroCalculationMode,
  RecoveryCapacity,
  StartPreference,
  ConditioningPreference,
  ActivityLevel,
  CookingTimePreference,
  BreakfastStyle,
} from '@/lib/types'

// ---------------------------------------------------------------------------
// THE definition of what an onboarding needs, read by the conversational
// flow (ConversationalOnboarding.tsx) and by ProfileScreen for later edits.
// It was built as a shared source for two intake surfaces; the step-by-step
// questionnaire has since been removed, and the structure was kept because
// the value is the same either way — one place where a field's meaning,
// allowed values and bounds are declared. Three layers live here:
//
//   1. The option arrays (moved out of OnboardingFlow.tsx, where they were
//      exported ad hoc for ProfileScreen) — the closed sets themselves.
//   2. ONBOARDING_SLOTS — per-answer semantics: control type, required-ness,
//      allowed values, numeric bounds, and where the value ultimately lands.
//      This is what lets a chat surface validate a mapped answer instead of
//      trusting free text ("fail loud, never store silently").
//   3. assembleProfile() — the ONE place slot values become a UserProfile,
//      including the never-asked constants and defaults, so both paths
//      produce identical rows by construction rather than by parallel
//      maintenance.
//
// Two destination subtleties encoded here rather than left as tribal
// knowledge: dislikedFoods does NOT go to a profile column (its real
// destination is user_facts — see the deprecation note on
// UserProfile.disliked_foods in types.ts), and 'derived' currently has no
// members — the time-of-day question that used it was removed once measured
// to change nothing about the plan.
// ---------------------------------------------------------------------------

export interface SlotOption {
  value: string | number
  icon: string
  label: string
  description?: string
}

export const EXPERIENCE_OPTIONS: { value: TrainingExperience; icon: string; label: string; description: string }[] = [
  { value: 'beginner', icon: '🌱', label: 'Beginner', description: 'New to this, or coming back after a long break' },
  { value: 'novice', icon: '📈', label: 'Some experience', description: 'Training fairly regularly for 6+ months' },
  { value: 'intermediate', icon: '🎯', label: 'Experienced', description: '2+ years, comfortable with the big lifts' },
  { value: 'advanced', icon: '🏅', label: 'Advanced', description: 'Years in, and progress comes slowly now' },
]

export const GOAL_OPTIONS: { value: FitnessGoal; icon: string; label: string; description: string }[] = [
  { value: 'fat_loss', icon: '🔥', label: 'Fat loss', description: 'Lose fat, keep your muscle' },
  { value: 'hypertrophy', icon: '💪', label: 'Muscle growth', description: 'Build size & strength' },
  { value: 'functional', icon: '⚡', label: 'Functional strength', description: 'Get stronger and move better' },
  { value: 'conditioning', icon: '❤️', label: 'Conditioning', description: 'Fitter, with more stamina' },
]

/**
 * Asked ONLY of someone new AND currently inactive whose GOAL doesn't
 * already settle it — see needsStartPreference (starting-out.ts). Ashley's
 * ruling, 2 Sep 2026: "we need to capture what the user wants… is this
 * someone who just wants to be a bit more active or someone who wants to
 * start exercising in a gym with weights", asked only when it can't tell.
 */
// EXPORTED 14 Sep 2026 so the Profile screen shows the SAME WORDS this asked
// with. The screen had its own copy for about an hour; two lists of the same
// two options is the drift that ends with Profile offering an answer
// onboarding never asked, or wording it differently enough that she cannot
// tell it is the same question.
export const START_PREFERENCE_OPTIONS: { value: StartPreference; icon: string; label: string; description: string }[] = [
  // THE COACH PROPOSES THE PATHWAY (his 13 Nov 2026 strategy, slice 3): walks first, short home strength from week 3,
  // and the gym is always the other answer.
  { value: 'move_more', icon: '🚶', label: 'Walks, then home strength', description: 'Walks to start; two short home strength sessions join from week 3' },
  { value: 'train', icon: '🏋️', label: 'Straight into training', description: 'Proper sessions from week one' },
]

export const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const DAYS_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export const RECOVERY_OPTIONS: { value: RecoveryCapacity; icon: string; label: string; description: string }[] = [
  { value: 'low', icon: '🪫', label: 'Stretched thin', description: 'Short on sleep, lots of stress, or a physical job' },
  { value: 'moderate', icon: '🔋', label: 'Getting by', description: 'Decent sleep most nights, stress is manageable' },
  { value: 'high', icon: '🔌', label: 'Well rested', description: 'Sleeping well and feeling good' },
]

export const CONDITIONING_PREF_OPTIONS: { value: ConditioningPreference; icon: string; label: string; description: string }[] = [
  { value: 'love', icon: '🏃‍♂️', label: 'Love it', description: 'Bring it on' },
  { value: 'tolerate', icon: '🙂', label: "It's fine", description: "I'll do what the plan needs" },
  { value: 'avoid', icon: '🙅', label: 'Not for me', description: 'Just the minimum, please' },
]

// PILLS, NOT CARDS, SINCE 15 Nov 2026: with "20-30 min" added there are five, and a described option draws as a card two
// to a row (three rows; test:onboarding-chips holds cards to four). The lengths say what they are, so no line under each.
export const DURATION_OPTIONS: { value: SessionDuration; icon: string; label: string; description?: string }[] = [
  { value: '20-30', icon: '⏲️', label: '20-30 min' },
  { value: '30-45', icon: '⚡', label: '30-45 min' },
  { value: '45-60', icon: '⏱️', label: '45-60 min' },
  { value: '60-90', icon: '🏋️', label: '60-90 min' },
  { value: '90+', icon: '🔥', label: '90+ min' },
]


/**
 * THE DESCRIPTION IS A PROMISE ABOUT WHAT THE PLAN WILL ASSUME YOU OWN, so it
 * has to name the whole of EQUIPMENT_SETS[tier] (exercise-plan.ts), not a
 * flattering summary of it. Roadmap item 11: until 9 Sep 2026 "Minimalist"
 * read "Bands & kettlebells" while the tier in fact permitted dumbbells, a
 * pull-up bar, a plyo box, an ab wheel, a medicine ball and a jump rope, and
 * "Bodyweight only" read "No equipment needed" while the tier prescribed
 * pull-ups and loaded a rucksack. Someone who owned only bands picked
 * Minimalist and got dumbbell work they could not do.
 *
 * Ashley ruled on 9 Sep 2026, from four options (fix the words / fix the kit /
 * ask what you actually own / words now and a checklist later): FIX THE WORDS.
 * Narrowing the equipment sets would have changed every existing plan on those
 * tiers, and the sets are what the catalogue was deliberately widened to fill.
 *
 * `test:equipment-labels` holds the two halves of that promise: nothing named
 * here may be absent from the tier's set, and nothing that MATTERS in the set
 * may go unnamed. Add a squat rack to `minimalist` and the gate fails until
 * this line says so. An "— no x or y" clause is read as an exclusion, not a
 * claim, and must name things the tier genuinely lacks.
 */
import { EQUIPMENT_OPTIONS, INJURY_OPTIONS } from './picker-options'
import { HEALTH_CONDITION_OPTIONS, isHealthCondition } from './health-conditions'
import { parseSportsSlot } from './setup-sports'
import { describeActivity } from './concurrent-activity'
import { ageOn, todayLocal } from './body-units'
import { parseKitSlot, describeKitStatement, KIT_ITEMS, KIT_ITEM_LABELS, kitItemsFor, statementsForTicks, isKitItem, type KitItem, type KitStatement } from './kit-list'
export { EQUIPMENT_OPTIONS, INJURY_OPTIONS }

/** The injuries card's options: the joints, then the health conditions (his 14 Nov 2026 "Fold into injuries"). */
const INJURY_CARD_OPTIONS: { value: string; icon: string; label: string }[] = [...INJURY_OPTIONS, ...HEALTH_CONDITION_OPTIONS]

export const STYLE_OPTIONS: { value: TrainingStyle; icon: string; label: string; description: string }[] = [
  { value: 'functional', icon: '🏃', label: 'Functional / athletic', description: 'Athletic movement & strength' },
  { value: 'bodybuilding', icon: '🏆', label: 'Bodybuilding', description: 'Aesthetics & symmetry' },
  { value: 'combat', icon: '🥊', label: 'Combat / conditioning', description: 'Fight-ready fitness' },
  { value: 'hybrid', icon: '⚙️', label: 'Hybrid', description: 'A bit of everything' },
]

/**
 * STYLES THE APP STILL RUNS BUT NO LONGER OFFERS.
 *
 * Ashley's ruling, August 2026 (recorded in her notes, written into the repo
 * for the first time here, 9 Oct 2026): "remove combat from the picker for now
 * and backlog it properly. It's a real audience she wants to come back to, but
 * not at this stage. Removal must handle existing profiles that already have
 * combat set."
 *
 * So `combat` leaves every place a style can be CHOSEN — onboarding, the
 * Profile screen, and the coach's change-your-style proposal — and stays
 * everywhere a style is READ. A profile that already holds it keeps it, keeps
 * its plan, and regenerates exactly as before: the type, the engine's
 * STYLE_CONFIGS entry, the catalogue's 85 style tags and every gate that
 * builds a combat plan are untouched on purpose. Nothing is migrated.
 *
 * STYLE_OPTIONS stays the full list because it is also how a stored value
 * gets its label ("Combat / conditioning" on the Profile row and the summary).
 * Anything that OFFERS a choice reads OFFERED_STYLE_OPTIONS or
 * styleOptionsFor instead; test:style-picker holds that for every surface.
 */
const STYLES_NOT_OFFERED: readonly TrainingStyle[] = ['combat']

/** The styles someone can pick today. */
export const OFFERED_STYLE_OPTIONS = STYLE_OPTIONS.filter(o => !STYLES_NOT_OFFERED.includes(o.value))

/**
 * The options for a picker shown to someone who ALREADY HAS a style: what is
 * offered, plus the one they hold if it is no longer offered — so their own
 * style is named and can be kept, and nobody else can choose it. Moving off
 * it is one-way while it stays unoffered.
 */
export function styleOptionsFor(current: TrainingStyle | null | undefined): typeof STYLE_OPTIONS {
  return STYLE_OPTIONS.filter(o => !STYLES_NOT_OFFERED.includes(o.value) || o.value === current)
}

/**
 * All 8 codes are live somewhere: 5 (lower_back/knees/shoulders/neck/wrists)
 * drive exercise-selection joint filtering (INJURED_JOINTS, exercise-plan.ts),
 * and warmup.ts's mobility-drill contraindications additionally consume
 * hips/ankles/elbows. A conversational capture must resolve into THESE exact
 * codes or re-ask — an unrecognized string is silently inert in every filter.
 */
/*
 * ICONS ARE PRESENTATION; `value` IS THE CONTRACT. Nothing below changes a
 * value, so no filter, tag or rebuild is affected by this list's appearance.
 *
 * Two icons changed after `npm run render:screens` put the real question on
 * screen and a duplicate check confirmed what it showed:
 *   - Shoulders and Elbows BOTH rendered 💪. Two different joints, one icon,
 *     on the question that drives injury filtering — precisely where a
 *     mis-tap costs the most. 💪 is a flexed bicep, which reads as the upper
 *     arm, so Elbows was the one out of place.
 *   - Lower Back was 🔙, the "BACK" arrow — a pun on the English word, not a
 *     body part, and it means "go back" everywhere else a user has seen it.
 *
 * Kept associative rather than anatomical, because this list already is
 * (a scarf for the neck). 🦾 was rejected for Elbows: a prosthetic arm beside
 * an injury checkbox reads as something it does not mean.
 */

/**
 * Turns whatever is stored in `profile.injuries` into a code the plan engine
 * actually acts on — or null, if there isn't one.
 *
 * WHY THIS EXISTS (audit §2.2). The Profile screen's injury field was free
 * text, and getFlaggedJoints only understands the eight values above, exactly.
 * Measured against fourteen realistic entries, twelve were stored, shown back
 * to the user, and changed nothing — including "Lower back", which was the
 * field's own placeholder text. Capitalisation alone was enough to lose one:
 * "Knees" flagged nothing while "knees" flagged the knee.
 *
 * The field is a picker now, so nothing NEW can land unrecognised. This
 * exists for what is already stored on real profiles: a value that maps is
 * migrated silently (it always meant the right thing), and one that doesn't
 * is kept and shown as not affecting the plan rather than deleted. Dropping
 * it quietly would be the same defect pointed the other way.
 *
 * Matching is deliberately narrow — case, spacing and underscores only, plus
 * the singular of each label. It is not a place to start guessing that
 * "sciatica" means the lower back; that is a clinical judgement the app has
 * no business making silently, and the coach is where someone describes an
 * injury in their own words.
 */
export function normaliseInjuryCode(raw: string): string | null {
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, '_')
  if (!key) return null
  for (const o of INJURY_OPTIONS) {
    const code = o.value                                  // 'lower_back'
    const label = o.label.toLowerCase().replace(/[\s-]+/g, '_')  // 'lower_back'
    const singular = code.endsWith('s') ? code.slice(0, -1) : code
    if (key === code || key === label || key === singular) return code
  }
  // The pelvis is the hip option's own label since 15 Nov 2026 (his "Hips & pelvis"), not a guess.
  if (key === 'pelvis' || key === 'pelvic') return 'hips'
  return null
}

/** Splits stored injuries into the ones the plan acts on and the ones it doesn't. */
export function partitionInjuries(stored: string[]): { codes: string[]; unrecognised: string[] } {
  const codes: string[] = []
  const unrecognised: string[] = []
  for (const raw of stored) {
    const code = normaliseInjuryCode(raw)
    if (code) { if (!codes.includes(code)) codes.push(code) }
    else if (raw.trim()) unrecognised.push(raw.trim())
  }
  return { codes, unrecognised }
}

// Dietary-safety audit fix — values come from diet-rules.ts's
// DIETARY_PREFERENCES (itself derived from FORBIDDEN_TAGS's keys), not
// hand-typed here. This is what makes it structurally impossible for the
// onboarding picker to offer a tag the enforcement code doesn't recognize,
// or vice versa: TypeScript's excess/missing-property checks on the
// Record<DietaryPreference, ...> below fail to compile if the two ever
// disagree. Only icon/label (presentation, not enforcement) stay hand-authored.
const DIETARY_META: Record<DietaryPreference, { icon: string; label: string }> = {
  vegetarian: { icon: '🥬', label: 'Vegetarian' },
  vegan: { icon: '🌱', label: 'Vegan' },
  // 🍣, not 🐟 — Fish-Free below owns the plain fish. Sharing it meant one
  // icon stood for BOTH "I eat fish" and "I cannot eat fish", opposite
  // meanings on the allergen path. Every other exclusion here wears the food
  // it excludes (🥛 dairy-free, 🥜 nut-free, 🥚 egg-free, 🦐 shellfish-free),
  // so the convention was consistent and Pescatarian was the row breaking it.
  pescatarian: { icon: '🍣', label: 'Pescatarian' },
  keto: { icon: '🥑', label: 'Keto' },
  'low-carb': { icon: '🥩', label: 'Low-carb' },
  halal: { icon: '☪️', label: 'Halal' },
  kosher: { icon: '✡️', label: 'Kosher' },
  paleo: { icon: '🦴', label: 'Paleo' },
  // Wearing the food they exclude, the convention the comment above defends.
  // No celery emoji exists, so the herb stands in; sesame wears the bagel it
  // is most recognisably on, and sulphites wear the wine they are declared on.
  'celery-free': { icon: '🌿', label: 'Celery-free' },
  'sesame-free': { icon: '🥯', label: 'Sesame-free' },
  'mustard-free': { icon: '🌭', label: 'Mustard-free' },
  'lupin-free': { icon: '🫛', label: 'Lupin-free' },
  'sulphite-free': { icon: '🍷', label: 'Sulphite-free' },
  mediterranean: { icon: '🫒', label: 'Mediterranean' },
  'dairy-free': { icon: '🥛', label: 'Dairy-free' },
  'gluten-free': { icon: '🌾', label: 'Gluten-free' },
  'nut-free': { icon: '🥜', label: 'Nut-free' },
  'egg-free': { icon: '🥚', label: 'Egg-free' },
  'soy-free': { icon: '🫘', label: 'Soy-free' },
  'shellfish-free': { icon: '🦐', label: 'Shellfish-free' },
  'fish-free': { icon: '🐟', label: 'Fish-free' },
  'low-fodmap': { icon: '🧬', label: 'Low-FODMAP' },
  // Never offered (SELECTABLE_DIETARY_PREFERENCES leaves it out); the label is what a violation names.
  pregnancy: { icon: '🤰', label: 'Pregnancy-safe' },
  // Never offered either: the allergy card switches these on (docs/plans/allergy-card.md).
  'peanut-free': { icon: '🥜', label: 'Peanut-free' },
  'tree-nut-free': { icon: '🌰', label: 'Tree-nut-free' },
  'oat-free': { icon: '🌾', label: 'Oat-free' },
}

export const DIETARY_OPTIONS: { value: DietaryPreference; icon: string; label: string }[] =
  SELECTABLE_DIETARY_PREFERENCES.map(value => ({ value, ...DIETARY_META[value] }))

// Only these seven "-free" tags are structurally enforced — FORBIDDEN_TAGS
// in diet-rules.ts is what generate-meals actually filters against. A
// disclosed allergy needs to land in dietaryPreferences to be kept out of
// meals; being remembered as a fact (record_context_fact) is NOT enough —
// meal generation never reads that table. Confirmed missing live: a "severe
// peanut allergy" disclosed in an onboarding transcript got a reassuring
// reply and a memory note, but the generated plan's filter never saw it.
// "gives me a reaction" and "I react to X" are ordinary ways people disclose
// an allergy and neither fired: "reaction to" only matches the noun form, so
// "sulphites give me a reaction" scanned clean. Broadened deliberately — this
// governs ALL twelve allergens, not just the five added with it, and the
// failure it prevents (a missed disclosure) is worse than the one it risks
// (a tagged food someone could have eaten). Both new forms are unambiguous
// food-allergy phrasings rather than a loosening of the word "reaction".
const ALLERGEN_SIGNAL = /allerg|intoleran|anaphyla|can'?t (eat|have)|cannot (eat|have)|reaction to|gives? me a reaction|\breacts? to\b|brings? me out in|sensitive to|makes? me (sick|ill)|gets? me sick/i

// The food words themselves live in allergen-words.ts since 11 Oct 2026: the
// check on a recipe's cooking steps reads the same list.

/**
 * Deterministic safety backstop, independent of the model: free text that
 * BOTH names one of the seven tagged allergen categories AND signals an
 * actual allergy (not just a food mention) returns the matching "-free"
 * tag(s). The signal requirement is what keeps this conservative — "I love
 * shellfish" never matches, only "I'm allergic to shellfish" does — so the
 * failure mode this leaves is a missed unusually-phrased disclosure (the
 * model prompt is the second layer for that), never an over-eager false tag.
 */
export function detectAllergenTags(text: string): DietaryPreference[] {
  if (!ALLERGEN_SIGNAL.test(text)) return []
  const hits: DietaryPreference[] = []
  for (const [tag, pattern] of Object.entries(ALLERGEN_FOOD_PATTERNS) as [DietaryPreference, RegExp][]) {
    // The allergy card's rules are never set from setup's words: a peanut allergy said here is still the nut-free tick.
    if (SELECTABLE_DIETARY_PREFERENCES.includes(tag) && pattern.test(text)) hits.push(tag)
  }
  return hits
}

/**
 * "I don't know" — the one moment a coach WOULD reach for a list.
 *
 * Ashley's ruling on the questionnaire feel was chips only when you're
 * stuck, and this is the deterministic half of that. The model is told the
 * same thing (present_slot's description, and the three cases in SLOT
 * MECHANICS), but a prompt-only rule is exactly what failed in fa683fc — a
 * loosened instruction changed behaviour nobody predicted and had to be
 * reverted. So the app detects this itself and does not depend on the model
 * noticing.
 *
 * Deliberately narrow: it must be the WHOLE message. "I don't know" alone is
 * someone asking for help; "I don't know, maybe three days a week?" is an
 * answer with a hedge in front of it, and burying that under a chip grid
 * would throw away the answer they just gave.
 */
const STUCK_SIGNAL =
  /^(i )?(really )?(don'?t|do not) know$|^no idea$|^not sure$|^unsure$|^dunno$|^\?+$|^(what|which) (are|were) (my |the )?options\??$|^what are the choices\??$|^(what|which) can i (pick|choose)( from)?\??$|^(give me|show me|what are) (my |the )?options\??$|^help\??$/i

export function isStuckMessage(text: string): boolean {
  return STUCK_SIGNAL.test(text.trim())
}

// Maps to the STATIC_PAL multipliers in macro-calculator.ts (1.2 / 1.375 /
// 1.55 / 1.725). Four options rather than five: 'very_active' (1.9,
// athlete-tier) stays reachable via the type but isn't offered — day-to-day
// self-reports at that level are nearly always overestimates.
export const ACTIVITY_OPTIONS: { value: ActivityLevel; icon: string; label: string; description: string }[] = [
  { value: 'sedentary', icon: '🪑', label: 'Sedentary', description: 'Desk job, little movement outside training' },
  { value: 'light', icon: '🚶', label: 'Lightly active', description: 'On my feet some of the day, short walks' },
  { value: 'moderate', icon: '🏃', label: 'Moderately active', description: 'Regular movement most days' },
  { value: 'active', icon: '⚡', label: 'Very active', description: 'Physical job or on the move all day' },
]

export const MEALS_PER_DAY_OPTIONS: { value: 2 | 3 | 4; icon: string; label: string; description: string }[] = [
  { value: 2, icon: '🍽️', label: '2 meals', description: 'Bigger plates, longer gaps' },
  { value: 3, icon: '🍽️', label: '3 meals', description: 'Classic breakfast / lunch / dinner' },
  { value: 4, icon: '🍽️', label: '4 meals', description: 'Smaller, more frequent plates' },
]

export const COOKING_TIME_OPTIONS: { value: CookingTimePreference; icon: string; label: string; description: string }[] = [
  { value: 'quick', icon: '⏱️', label: 'Quick', description: 'Simple meals, about 15 minutes' },
  { value: 'moderate', icon: '🍳', label: 'Moderate', description: 'Mostly simple meals, the odd proper recipe' },
  { value: 'loves_cooking', icon: '👨‍🍳', label: 'Happy to cook', description: 'Real recipes, real prep — I enjoy it' },
]

// Short labels chosen to substring-match generate-meals's FAMILIAR_CUISINES/
// EXOTIC_CUISINES entries (e.g. "Indian" matches "Indian (North Indian,
// South Indian)") — see selectCuisines in supabase/functions/generate-meals.
// The value strings are load-bearing; do not rename them.
export const FAVORITE_CUISINE_OPTIONS: { value: string; icon: string; label: string }[] = [
  { value: 'Italian', icon: '🍝', label: 'Italian' },
  { value: 'Mexican', icon: '🌮', label: 'Mexican' },
  { value: 'Indian', icon: '🍛', label: 'Indian' },
  { value: 'Thai', icon: '🍜', label: 'Thai' },
  { value: 'Mediterranean', icon: '🫒', label: 'Mediterranean' },
  { value: 'Japanese', icon: '🍱', label: 'Japanese' },
  { value: 'Korean', icon: '🥢', label: 'Korean' },
  { value: 'British / Classic', icon: '🇬🇧', label: 'British / classic' },
  { value: 'American / Diner Classic', icon: '🍔', label: 'American' },
  { value: 'Caribbean', icon: '🌴', label: 'Caribbean' },
]

export const BREAKFAST_STYLE_OPTIONS: { value: BreakfastStyle; icon: string; label: string; description: string }[] = [
  { value: 'quick_cold', icon: '🥣', label: 'Quick & cold', description: 'Cereal, yoghurt, smoothies — no cooking' },
  { value: 'cooked', icon: '🍳', label: 'Cooked', description: 'Eggs, pancakes, hot oats — happy to cook' },
  { value: 'skip', icon: '⏭️', label: 'Usually skip', description: 'Keep it minimal if I eat anything at all' },
]

/**
 * The one multi-select toggle, previously hand-duplicated four times inline
 * in OnboardingFlow's switch cases (trainingDays/injuries/dietary/cuisines).
 */
export function toggleValue<T>(arr: T[], value: T): T[] {
  return arr.includes(value) ? arr.filter(x => x !== value) : [...arr, value]
}

// ---------------------------------------------------------------------------
// Slot values — the working state intake accumulates. Identical
// to OnboardingFlow's historical local OnboardingData shape (numerics stay
// strings until assembleProfile converts, matching the form's input fields).
// ---------------------------------------------------------------------------

export interface OnboardingSlotValues {
  displayName: string
  fitnessGoal: FitnessGoal | null
  trainingDays: string[]
  recoveryCapacity: RecoveryCapacity | null
  conditioningPreference: ConditioningPreference | null
  startPreference: StartPreference | null
  sessionDuration: SessionDuration | null
  equipment: EquipmentAccess | null
  trainingStyle: TrainingStyle | null
  trainingExperience: TrainingExperience | null
  injuries: string[]
  /** The health screen (gp-hold.ts): the symptoms ticked, or ['none']. Empty is not answered. */
  healthSymptoms: string[]
  currentTraining: CurrentTraining | null
  dietaryPreferences: string[]
  age: string
  gender: 'male' | 'female' | null
  heightCm: string
  weightKg: string
  /** null = unanswered OR never asked (beginners aren't); false = "Not sure" (calibration week); true = "I know my numbers" (known lifts below). */
  knowsWorkingLifts: boolean | null
  knownSquatKg: string
  knownBenchKg: string
  knownDeadliftKg: string
  activityLevel: ActivityLevel | null
  mealsPerDay: 2 | 3 | 4 | null
  includeSnacks: boolean
  cookingTime: CookingTimePreference | null
  favoriteCuisines: string[]
  dislikedFoods: string
  /** "What do you usually eat?": meals and foods he has most weeks, as typed. Kept as likes (user_facts), never a column. */
  usualFoods: string
  dislikedExercises: string
  breakfastStyle: BreakfastStyle | null
  /**
   * What they can actually load, IF they volunteered it. Never asked — see
   * the slot definitions. Strings like the other numerics, converted by
   * assembleProfile.
   */
  maxDumbbellKg: string
  maxSingleImplementKg: string
  maxImprovisedKg: string
  /**
   * What kit they said they have, IF they said — one statement as text,
   * "only: dumbbells, bench" (kit-list.ts parseKitSlot). Never asked.
   */
  kitList: string
  /**
   * The date of birth picked on the age card, YYYY-MM-DD, '' when the age was typed instead (Ashley, 9 Nov 2026,
   * option 1: keep the birthday so the age goes up on its own). Never asked on its own: the age card sets it.
   */
  dateOfBirth: string
  /**
   * ANOTHER SPORT they said they do, with its days (Ashley, 7 Nov 2026, "Remember
   * it when they say it"): the activities as JSON, read from their own words
   * by the app (setup-sports.ts sportsIn), '' for none. Never asked, and never
   * set by the setup coach: only the app's reading of her words fills it.
   */
  otherSports: string
  /**
   * THE KIT TICKS, shown ONCE in setup for any home equipment choice (Ashley, 18 Oct 2026, "Show ticks once"):
   * the nine kit items, pre-ticked with what the choice assumes (and anything they already said), untick what
   * they don't have. null until the card is answered; the card shows defaultKitTicks meanwhile.
   */
  kitTicks: string[] | null
  /**
   * WHAT HE ENJOYS BESIDES WALKING (his 13 Nov 2026 strategy, slice 3; collision (d) answered "Setup asks,
   * optional"). Asked only on the pathway; one walk a week becomes one of them (pathway.ts). [] means neither.
   */
  enjoyedActivities: string[]
  /** The training he enjoys (workout-types.ts): any of circuits, hiit, classes, jumps. */
  enjoyedTraining: string[]
  /** A running goal (his 13 Nov 2026 strategy, slice 6): 'none' or a RunningGoal. Optional, asked of everyone. */
  runningGoal: string | null
  /** Cardio days a week, '0'-'3' (cardio-days.ts, his 24 Nov 2026 "A"); asked only of someone who loves cardio. */
  cardioDays: string | null
}

/**
 * gender starts null here — an explicit answer is required by the slot
 * definition. The retired questionnaire kept a historical 'male' pre-selection in
 * its own local state (unchanged behavior for the form path); the
 * conversational path never defaults it.
 */
export function initialSlotValues(): OnboardingSlotValues {
  return {
    displayName: '',
    fitnessGoal: null,
    trainingDays: [],
    recoveryCapacity: null,
    conditioningPreference: null,
    startPreference: null,
    sessionDuration: null,
    equipment: null,
    trainingStyle: null,
    trainingExperience: null,
    injuries: [],
    healthSymptoms: [],
    currentTraining: null,
    dietaryPreferences: [],
    age: '',
    gender: null,
    heightCm: '',
    weightKg: '',
    knowsWorkingLifts: null,
    knownSquatKg: '',
    knownBenchKg: '',
    knownDeadliftKg: '',
    activityLevel: null,
    mealsPerDay: null,
    includeSnacks: true,
    cookingTime: null,
    favoriteCuisines: [],
    dislikedFoods: '',
    usualFoods: '',
    dislikedExercises: '',
    breakfastStyle: null,
    maxDumbbellKg: '',
    maxSingleImplementKg: '',
    maxImprovisedKg: '',
    kitList: '',
    dateOfBirth: '',
    otherSports: '',
    kitTicks: null,
    enjoyedActivities: [],
    enjoyedTraining: [],
    runningGoal: null,
    cardioDays: null,
  }
}

// ---------------------------------------------------------------------------
// Slot definitions
// ---------------------------------------------------------------------------

export type SlotKey = keyof OnboardingSlotValues

export interface SlotDef {
  key: SlotKey
  /**
   * Composer placeholder while this slot is the one being waited on, per the
   * v2 design's "contextual placeholder per slot question".
   *
   * With no buttons on screen, the placeholder is the only standing hint at
   * what KIND of answer fits — so it names the shape of the reply ("Gym, home,
   * or a mix?"), never the slot. Optional: a slot without one falls back to
   * "Say anything…", which is the honest default for a question the coach
   * asked in its own words.
   */
  inputHint?: string
  /** Coach-voice question — used as the chip card title in chat and mirrors the form's step title. */
  question: string
  /**
   * WHY I'M ASKING (his "build it", 22 Nov 2026, docs/plans/setup-and-tour-refresh.md): one short line under the
   * choices saying what the answer changes, so people answer with care. Each names something the app really does
   * with the answer; none promises a result.
   */
  why?: string
  /**
   * Two-or-three-word noun for this answer, e.g. "Goal", "Training days".
   * Used wherever a recorded value is echoed back — the confirmation line in
   * chat, the review card — because repeating the full question there is what
   * made the conversation read like a form being filled in.
   */
  shortLabel: string
  /**
   * The words used when this answer is ASKED for, where they differ from what it is recorded as. Age is asked as a
   * date of birth (Ashley, 9 Nov 2026: setup asks for the date of birth with a date picker) and recorded as an age.
   */
  askLabel?: string
  control: 'single' | 'multi' | 'text' | 'numeric' | 'boolean'
  /**
   * required=true means the value must be non-empty/valid before completion.
   * required=false slots still must be explicitly ASKED (confirmed, possibly
   * as an explicit skip) unless listed in NEVER_BLOCKING below — mirroring
   * the form, where skippable steps still render and need a deliberate tap.
   *
   * When requiredIf is also present, THAT decides — see below. Keep
   * required=true on conditionally-required slots so the intent reads
   * correctly at a glance ("this is a required question, for the formats it
   * applies to").
   */
  required: boolean
  /**
   * Conditional applicability. When present, a slot applies only if this
   * returns true for the current answers.
   *
   * A slot whose requiredIf returns false is fully NOT APPLICABLE: it neither
   * blocks completion nor needs an explicit skip, so the coach never asks a
   * question that has no meaning for this person — nobody who just said they
   * don't know their working lifts is then asked for their squat number.
   *
   * Kept as a general mechanism rather than special-cased per slot so a new
   * conditional question is one predicate, not a new branch in every caller.
   */
  requiredIf?: (values: OnboardingSlotValues) => boolean
  options?: readonly SlotOption[]
  /** Numeric bounds (inclusive) — ProfileScreen's established edit bounds, now applied at intake too. */
  min?: number
  max?: number
  /**
   * The unit a stored number is IN, shown wherever the value is echoed back.
   * The value travels as a bare string ("82"), so without this the tick read
   * "Weight — 82" and "Heaviest dumbbells — 24" (test log L2). Age carries
   * none on purpose: "Age — 31" is not missing anything.
   */
  unit?: string
  /**
   * 'column'     → a fitness_profiles column via assembleProfile.
   * 'user_facts' → NOT a profile column (dislikedFoods → user_facts rows).
   * 'derived'    → feeds a transform, stored only in collapsed form.
   *                No slot uses this today (the time-of-day question did,
   *                until it was removed for changing nothing).
   */
  destination: 'column' | 'user_facts' | 'derived'
  validate: (value: unknown) => boolean
}

const isOneOf = (options: readonly SlotOption[]) => (value: unknown) =>
  options.some(o => String(o.value) === String(value))

const isSubsetOf = (options: readonly SlotOption[]) => (value: unknown) =>
  Array.isArray(value) && value.every(v => options.some(o => String(o.value) === String(v)))

const isNumberIn = (min: number, max: number) => (value: unknown) => {
  const n = Number(value)
  return value !== '' && value !== null && !Number.isNaN(n) && n >= min && n <= max
}

/**
 * The three known-lift numbers only apply once someone says they know them —
 * AND while the question that asked is still one that applies to them. Since
 * 19 Oct 2026 the boxes are asked and can hold the review, so a "yes" left
 * behind by an equipment change to bodyweight must not keep asking for a
 * barbell squat (nothing clears that answer when the tier changes).
 */
function knowsTheirLifts(values: OnboardingSlotValues): boolean {
  return values.knowsWorkingLifts === true && willBeLiftingBarbells(values)
}

/**
 * A stated load ceiling only means something for someone training on their own
 * kit. At full_gym the rack genuinely does go to the numbers the app suggests,
 * which is why load-ceiling-prompt.ts skips full_gym too — one rule, applied at
 * intake as well as at first use.
 *
 * Written to accept the unanswered case: before the equipment question is
 * answered these slots are simply not applicable yet, and a volunteered
 * ceiling arriving first is recorded once the tier is known.
 */
function ownsLimitedKit(values: OnboardingSlotValues): boolean {
  return values.equipment !== 'full_gym'
}

/**
 * A CEILING FOR KIT THEY HAVE (8 Nov 2026, QA round 3): "Heaviest dumbbells: 24 kg" stayed on the summary, and was
 * written to the profile, after the dumbbells were unticked or the equipment became "Bodyweight only". A ceiling is
 * asked, kept and shown only while its implement is in the kit (the ticks, or the equipment choice's guess). An
 * unanswered equipment question still keeps it, as ownsLimitedKit does, so one volunteered early is not dropped.
 */
function ownsKitItem(item: KitItem) {
  return (values: OnboardingSlotValues): boolean => ownsLimitedKit(values) && (!values.equipment || kitTicksNow(values).includes(item))
}

/**
 * Does this person's OWN ANSWERS say they aren't exercising yet?
 *
 * The values-based twin of isStartingOut() in starting-out.ts (which takes a
 * full UserProfile, not slot values — the two shapes don't share a type, so
 * this can't just call that function directly). Both read the exact same two
 * questions the same way; kept in step by a check in
 * scripts/test-onboarding-slots.ts that compares this against isStartingOut's
 * real output for representative profiles — if one definition moves without
 * the other, the gate fails rather than the two silently drifting apart.
 *
 * null in either field means "we don't know yet", never "assume yes" — both
 * callers below (the lifts-question gate, the doctor-note gate) depend on
 * that: neither should fire on a guess.
 */
export function isStartingFromNothing(values: OnboardingSlotValues): boolean {
  return values.trainingExperience === 'beginner' && values.activityLevel === 'sedentary'
}

/**
 * Should this person be asked what they actually want — walks, or training?
 *
 * Only where the app genuinely cannot tell. "Muscle growth — build size &
 * strength" and "Functional strength — move better, lift heavier" both say
 * it outright, so those go straight to training and are never asked; fat
 * loss and conditioning are true of a walker and a lifter alike.
 *
 * The GOAL LIST is imported from starting-out.ts rather than restated —
 * unlike isStartingFromNothing, which mirrors its profile-side twin because
 * onboarding holds partial answers. A list of goals is the same list in both
 * places, and two copies of it would be a drift waiting to happen: the
 * question would stop being asked of someone the plan still routes to walks,
 * or vice versa.
 */
/** He chose the pathway: the walks first (his 13 Nov 2026 strategy, slice 3). Only then is "what do you enjoy?" asked. */
export function choseThePathway(values: OnboardingSlotValues): boolean {
  return needsStartPreferenceAnswer(values) && values.startPreference === 'move_more'
}

/** The running goal's choices (running.ts), and "Not for now". A race date is never asked here: the coach asks (his ruling of 13 Nov 2026). */
// "Not for now" is the question's Skip (it is optional), so the card keeps to four choices. One icon each.
const RUNNING_GOAL_ICONS: Record<string, string> = { run_20: '⏱️', '5k': '👟', '10k': '🏃', half: '🏅' }
const RUNNING_GOAL_SLOT_OPTIONS: { value: string; icon: string; label: string; description: string }[] =
  RUNNING_GOAL_OPTIONS.map(o => ({ value: o.value, icon: RUNNING_GOAL_ICONS[o.value], label: o.label, description: o.value === 'run_20' ? 'Walk-run sessions that build to 20 minutes without stopping' : `Runs join your week and build up to ${o.short}, minutes and effort only` }))

/** Asked only of someone who said they love cardio (his ruling of 13 Nov 2026, "Only if they like cardio"): setup stays
 * the same length for everyone else, and anyone can still set a goal on Profile or by telling the coach. */
function lovesCardio(values: OnboardingSlotValues): boolean {
  return values.conditioningPreference === 'love'
}

// CARDIO DAYS A WEEK (his ruling 24 Nov 2026, "A, build it"): sessions of their own, taken from the training days (lifting
// keeps two). One icon each, the number said in words.
const CARDIO_DAYS_SLOT_OPTIONS: { value: string; icon: string; label: string; description: string }[] = [
  { value: '0', icon: '🏋️', label: 'None, just lifting', description: 'Any cardio sits inside your lifting days' },
  { value: '1', icon: '🚴', label: '1 day', description: 'One interval session a week' },
  { value: '2', icon: '🚣', label: '2 days', description: 'Intervals and a steady session' },
  { value: '3', icon: '🔥', label: '3 days', description: 'Two interval sessions and one steady' },
]

// THE TRAINING HE ENJOYS (his ruling 15 Dec 2026, "One optional setup question"): four taps, any of them, or Skip.
const ENJOYED_TRAINING_ICONS: Record<string, string> = { circuits: '🔁', hiit: '⏱️', classes: '👥', jumps: '🦘' }
const ENJOYED_TRAINING_OPTIONS: { value: string; icon: string; label: string; description: string }[] = WORKOUT_TYPES.map(t => ({
  value: t, icon: ENJOYED_TRAINING_ICONS[t], label: WORKOUT_TYPE_WORDS.labels[t], description: WORKOUT_TYPE_WORDS.optionDescription[t],
}))

const ENJOYED_OPTIONS: { value: EnjoyedActivity; icon: string; label: string; description: string }[] =
  ENJOYED_ACTIVITY_OPTIONS.map(o => ({ value: o.value, icon: o.value === 'swimming' ? '🏊' : '🚴', label: o.label, description: `A ${o.label.toLowerCase()} session in place of one walk a week` }))

function isEnjoyedActivity(v: string): v is EnjoyedActivity {
  return ENJOYED_ACTIVITY_OPTIONS.some(o => o.value === v)
}

export function needsStartPreferenceAnswer(values: OnboardingSlotValues): boolean {
  return isStartingFromNothing(values)
    && values.fitnessGoal != null
    && !GOALS_THAT_MEAN_TRAIN.includes(values.fitnessGoal)
}

/**
 * Will this person's plan actually contain barbell lifts?
 *
 * Asking "do you know your working weights for squat, bench and deadlift?"
 * before knowing that is a question about equipment they may not have, for
 * lifts they may never be prescribed — someone training bodyweight-only, or
 * someone starting from nothing whose first block is walks, was being asked
 * it regardless. Ashley's call: only ask people who will be lifting barbells.
 *
 * Two conditions, and BOTH answers must be in before the question can apply:
 *   1. They have barbell access at all.
 *   2. They aren't a beginner.
 *
 * (2) IS ASHLEY'S RULING, 30 Aug 2026: "a beginner shouldn't be asked their
 * numbers." It replaces the narrower isStartingFromNothing test that used to
 * sit here — beginner AND sedentary — which this strictly subsumes, so that
 * call is gone rather than left as a condition that can no longer decide
 * anything. isStartingFromNothing itself stays: it has another caller (the
 * doctor-note gate) and a drift check against isStartingOut().
 *
 * She was offered the narrower option of asking beginners anyway and telling
 * them their week 1 would still be a calibration week, and chose not to ask
 * at all. The reasoning that got there: a beginner's number is the one the
 * app has already decided it will not prescribe off (generateMesocycle forces
 * their calibration week regardless), so asking for it and then verifying it
 * anyway is a question whose answer we half-distrust. Better to discover it
 * in week 1 from what they actually log.
 *
 * activityLevel is still required before this can resolve. It no longer
 * changes the answer, but the ordering the catalog note below describes
 * depends on it being read here — keep activityLevel above knowsWorkingLifts.
 */
function willBeLiftingBarbells(values: OnboardingSlotValues): boolean {
  if (values.equipment !== 'full_gym' && values.equipment !== 'home_gym') return false
  if (values.trainingExperience === null || values.activityLevel === null) return false
  return values.trainingExperience !== 'beginner'
}

const DAY_OPTIONS: SlotOption[] = DAYS_OF_WEEK.map(d => ({ value: d, icon: '📅', label: d }))
const GENDER_OPTIONS: SlotOption[] = [
  { value: 'male', icon: '♂️', label: 'Male' },
  { value: 'female', icon: '♀️', label: 'Female' },
]
const KNOWS_LIFTS_OPTIONS: SlotOption[] = [
  // 🌱 was the icon here and is still the Beginner chip's icon — a seedling
  // says "new" in pictures, which is the word Ashley asked this option to stop
  // saying. Beginners no longer see this question at all, so the people
  // reading it are experienced lifters who simply haven't tested lately.
  { value: 'false', icon: '❓', label: 'Not sure', description: 'Start with a calibration week to find my numbers' },
  { value: 'true', icon: '🎯', label: 'I know my numbers', description: 'Enter a recent hard set for each' },
]
const SNACKS_OPTIONS: SlotOption[] = [
  { value: 'true', icon: '🍎', label: 'Snacks too', description: 'Include a snack slot' },
  { value: 'false', icon: '🚫', label: 'No snacks', description: 'Meals only' },
]

/**
 * Order matters here, not just as reading convenience: missingRequiredSlots
 * and unconfirmedOptionalSlots both filter over this array preserving
 * declaration order, and that order becomes the model's "STILL UNKNOWN" list
 * and the client's dead-air/stuck-slot fallbacks — so this is the de facto
 * conversation order, whatever the prompt says about it being "just data".
 *
 * Reordered from the original questionnaire-derived sequence after a live
 * audit found the old order structurally broken: activityLevel sat LAST
 * (position 27) despite gating BOTH willBeLiftingBarbells above and the
 * engine's own isStartingFromNothing check, so knowsWorkingLifts — declared
 * 4th — could not actually be asked until the very last question was
 * answered. An experienced lifter who volunteered their numbers early had
 * them silently discarded (nothing in the catalog would accept them yet),
 * then got the barbell questions sprung on them as a surprise appendix after
 * everything else was done.
 *
 * The fix is structural, not cosmetic: routing facts (experience, daily
 * activity, equipment) move to the front so both gates resolve by question 5,
 * and knowsWorkingLifts becomes reachable exactly where it was always meant
 * to sit. From there: the life logistics block (days, session length), then
 * the rest as described in the second reorder below.
 *
 * SECOND REORDER — body metrics move up, and the order is now GATED
 * (scripts/test-onboarding-order.ts).
 *
 * age, heightCm, weightKg and gender used to sit LAST, at #22-25, behind nine
 * consecutive nutrition questions. Those four values drive every prescribed
 * weight in the app — they are why it was once caught fabricating a 50kg
 * woman's loads for everybody — so the single most load-bearing block in
 * onboarding was being collected when attention was lowest and abandonment
 * most likely, and someone who downloaded a TRAINING app was seven questions
 * deep into breakfast before seeing a workout. They now sit at #12-15, and
 * the rule the gate enforces is: everything the training half needs comes
 * before anything the food half needs.
 *
 * Sex moved up with the other three on Ashley's call, overriding the earlier
 * "keep the sensitive question last" placement — the four read as one block
 * ("the bits for the maths") and splitting them made the tail feel like an
 * unannounced appendix, which is the same complaint the first reorder fixed.
 *
 * NEARLY BROKEN AGAIN WHILE FIXING IT: the first draft of this new sequence
 * dropped activityLevel from before the barbell chain, recreating the exact
 * defect the paragraph above describes. The gate caught it — keep
 * activityLevel above knowsWorkingLifts.
 *
 * THIRD REORDER — the training half stops being interrupted, and the last
 * REQUIRED question stops sitting behind two optional ones.
 *
 * Two problems, both only visible by reading the list end to end:
 *
 *   1. THE TRAINING BLOCK WAS SPLIT IN HALF. Style, cardio and recovery are
 *      training questions and sat at #17-19, AFTER the four body metrics. So
 *      the flow went training → body → training → food: a context switch out
 *      and back, for no reason other than the order the second reorder left
 *      behind. They move up to sit with days and session length; the body
 *      block stays intact and stays ahead of the food half, so the rule the
 *      gate enforces is untouched.
 *
 *   2. THE LAST REQUIRED QUESTION WAS #22, behind dietaryPreferences (#20)
 *      and dislikedFoods (#21). Dietary was the single tallest screen in the
 *      onboarding, so the biggest friction point in the flow sat immediately
 *      before the finish line — someone who gave up there had answered 19
 *      questions and still could not have a plan. mealsPerDay moves above
 *      both, which makes everything after it genuinely optional: abandon any
 *      time from there and a full plan still generates.
 *
 * WORDING, same pass: dietaryPreferences and dislikedFoods now sit next to
 * each other, and read as the same question asked twice — dietary's composer
 * hint was literally "Anything you avoid?" and the next question was "Any
 * foods you just won't eat?". Dietary's hint now names what the tag list is
 * FOR (an allergy, vegan, gluten-free) and the follow-up opens with "Anything
 * else", which is the word that makes it additive rather than a repeat.
 * Deliberately not narrowed to "don't like the taste of": detectAllergenTags
 * reads this field too, so it must stay somewhere an allergy can be typed.
 *
 * And conditioningPreference's composer hint was the question verbatim —
 * "How do you feel about cardio?" under "How do you feel about cardio?".
 *
 * dislikedExercises came with the training block from #27. It is a training
 * question and it was stranded at the very end, seven questions past the last
 * thing it had anything to do with.
 */
/**
 * THE KIT TICKS ARE SHOWN for any home equipment choice, once it is made (Ashley, 18 Oct 2026, "Show ticks
 * once", over keeping her 9 Oct "no new setup question" and over assuming dumbbells only). Sam picked "no barbell
 * or bench" and was handed the choice's guess — kettlebell, bands, pull-up bar, bag — which put band and
 * kettlebell work in his plan. A full gym has everything, so it is never asked there.
 */
function picksHomeKit(values: OnboardingSlotValues): boolean {
  return values.equipment != null && values.equipment !== 'full_gym'
}

const KIT_TICK_ICONS: Record<KitItem, string> = {
  dumbbells: '🏋️', bench: '🪑', incline_bench: '📐', barbell: '🔩', squat_rack: '🗄️',
  kettlebell: '🔔', bands: '🎗️', pull_up_bar: '🪜', weighted_bag: '🎒',
}
/** The nine kit items as tick options, in the words Profile's ticks use. */
const KIT_TICK_OPTIONS: readonly SlotOption[] = KIT_ITEMS.map(item => ({ value: item, icon: KIT_TICK_ICONS[item], label: KIT_ITEM_LABELS[item] }))

/**
 * THE TICKS ARE NOT ASKED AGAIN WHEN THEY ALREADY LISTED THEIR WHOLE KIT (15 Nov 2026, the coeliac nurse: she said
 * "only dumbbells" and was then shown the nine ticks, "equipment asked twice"). An "only:" statement in their own words
 * is the whole kit, which is what the ticks ask; the plan is built from it (kitStatementsFromSetup) and Profile's ticks
 * change it later. A "has:" or "hasnt:" statement says one thing, so the ticks are still shown, starting from it.
 */
function kitTicksAsked(values: OnboardingSlotValues): boolean {
  return picksHomeKit(values) && saidKit(values)[0]?.mode !== 'only'
}

/** What the kit statement they VOLUNTEERED says, if any (the kitList slot). */
function saidKit(values: OnboardingSlotValues): KitStatement[] {
  const s = parseKitSlot(values.kitList)
  return s ? [s] : []
}

/**
 * What the ticks start as: the equipment choice's assumption, with anything they already said applied — the same
 * function Profile's ticks read (kitItemsFor), so setup and Profile cannot show a different kit.
 */
export function defaultKitTicks(values: OnboardingSlotValues): KitItem[] {
  if (!values.equipment) return []
  return kitItemsFor({ equipment_access: values.equipment, kit_statements: saidKit(values) })
}

/** The ticks as they stand: the answer once given, the defaults until then. */
function kitTicksNow(values: OnboardingSlotValues): KitItem[] {
  return Array.isArray(values.kitTicks) ? values.kitTicks.filter(isKitItem) : defaultKitTicks(values)
}

/** A multi card's current selection (the kit ticks start pre-ticked; every other multi starts from its value). */
export function multiSelection(key: SlotKey, values: OnboardingSlotValues): string[] {
  if (key === 'kitTicks') return kitTicksNow(values)
  const v = values[key]
  return Array.isArray(v) ? (v as string[]) : []
}

/**
 * The kit statements the first plan is built from: what they said (kitList), then what the ticks changed relative
 * to it, in the same has/hasnt shape Profile's ticks save. Nothing for a full gym; nothing when the ticks were left
 * as the guess.
 */
export function kitStatementsFromSetup(values: OnboardingSlotValues): KitStatement[] {
  if (!picksHomeKit(values)) return saidKit(values)
  const said = saidKit(values)
  if (!Array.isArray(values.kitTicks)) return said
  return [...said, ...statementsForTicks(defaultKitTicks(values), values.kitTicks.filter(isKitItem))]
}

export const ONBOARDING_SLOTS: SlotDef[] = [
  { key: 'displayName', question: 'First things first, what should I call you?', inputHint: 'Your name…', shortLabel: 'Name', control: 'text', required: false, destination: 'column', validate: v => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= 30 },
  { key: 'fitnessGoal', question: 'What are we working towards?', why: 'This shapes your whole plan, training and food.', inputHint: 'Tell me your goal…', shortLabel: 'Goal', control: 'single', required: true, options: GOAL_OPTIONS, destination: 'column', validate: isOneOf(GOAL_OPTIONS) },
  { key: 'trainingExperience', question: 'How much training have you done before?', why: 'So I pitch the exercises and weights just right.', inputHint: 'Where are you at?', shortLabel: 'Experience', control: 'single', required: true, options: EXPERIENCE_OPTIONS, destination: 'column', validate: isOneOf(EXPERIENCE_OPTIONS) },
  { key: 'activityLevel', question: 'Outside of training, how active are your days?', why: 'This is the biggest thing behind your calorie target.', inputHint: 'How active is your day?', shortLabel: 'Daily activity', control: 'single', required: true, options: ACTIVITY_OPTIONS, destination: 'column', validate: isOneOf(ACTIVITY_OPTIONS) },
  { key: 'equipment', question: 'Where will you be training?', why: "I'll only give you exercises you can actually do there.", inputHint: 'Gym, home, or a mix?', shortLabel: 'Equipment', control: 'single', required: true, options: EQUIPMENT_OPTIONS, destination: 'column', validate: isOneOf(EQUIPMENT_OPTIONS) },
  // AFTER equipment on purpose: it reads goal, experience and activity, all
  // of which are asked above it, and it is the last thing needed before the
  // plan's shape is decided. Conditional in the same way knowsWorkingLifts
  // is — most people never see it.
  { key: 'startPreference', question: 'How do you want to kick things off?', inputHint: 'Ease in, or straight in?', shortLabel: 'Starting point', control: 'single', required: true, requiredIf: needsStartPreferenceAnswer, options: START_PREFERENCE_OPTIONS, destination: 'column', validate: isOneOf(START_PREFERENCE_OPTIONS) },
  // MOVED FROM 16th TO 5th (Ashley's ruling). It is the only question whose
  // absence can hurt someone: every other unanswered slot costs accuracy,
  // this one costs safety. At 16th it sat behind the age/height/weight/sex
  // block — the four people most often abandon — so someone who answered the
  // first eleven and stopped received a complete plan with no injury
  // filtering at all.
  //
  // Above the barbell chain deliberately, not incidentally: asking a trainee
  // to type a deadlift number BEFORE they have had a chance to mention their
  // back is the wrong order to ask those two questions in.
  // HEALTH CONDITIONS RIDE ON THIS CARD (his ruling 14 Nov 2026, "Fold into injuries": no new question). The card offers
  // the joints and then five taps for what a doctor has said to watch; the answer holds both and assembleProfile
  // splits them, joints to `injuries` (the injury filter) and conditions to `health_conditions` (health-conditions.ts).
  { key: 'injuries', question: "Anything I should work around? Niggles, old injuries, or something a doctor's asked you to watch.", why: "I'll keep out anything likely to aggravate it.", inputHint: 'Anything that bothers you?', shortLabel: 'Injuries and health', control: 'multi', required: false, options: INJURY_CARD_OPTIONS, destination: 'column', validate: isSubsetOf(INJURY_CARD_OPTIONS) },
  // THE HEALTH SCREEN (his ruling 25 Dec 2026, "Yes, add the screen to setup"; docs/plans/setup-health-and-training-screen.md):
  // right after injuries, one screen for both and the sport (HealthScreenCard). Required, so no Skip and never a default.
  // Only his own taps fill them (CARD_ONLY_SLOTS): a coach's set_slot shows the card instead.
  { key: 'healthSymptoms', question: 'Quick check before I plan anything', why: 'So your plan starts at the right level for you.', inputHint: 'Tap your answers above', shortLabel: 'Health check', control: 'multi', required: true, options: SYMPTOM_CARD_OPTIONS, destination: 'column', validate: v => Array.isArray(v) && v.length > 0 && isSubsetOf(SYMPTOM_CARD_OPTIONS)(v) && !(v.length > 1 && v.includes(NONE_OF_THESE)) },
  { key: 'currentTraining', question: 'How often are you training right now?', inputHint: 'How often you train now', shortLabel: 'Training now', control: 'single', required: true, options: CURRENT_TRAINING_OPTIONS, destination: 'column', validate: v => CURRENT_TRAINING_OPTIONS.some(o => o.value === v) },
  // AFTER injuries, which must stay in the opening block (her ruling: the only question whose absence can hurt),
  // and still right behind equipment: the ticks start from that answer (picksHomeKit, defaultKitTicks).
  { key: 'kitTicks', question: "Tick everything you've got.", why: 'Every exercise will use kit you own.', inputHint: 'Tick everything you have', shortLabel: 'Your kit', control: 'multi', required: false, requiredIf: kitTicksAsked, options: KIT_TICK_OPTIONS, destination: 'user_facts', validate: isSubsetOf(KIT_TICK_OPTIONS) },
  { key: 'knowsWorkingLifts', question: 'Do you know what you lift on the barbell back squat, bench press and deadlift?', inputHint: 'Do you know your numbers?', shortLabel: 'Working lifts', control: 'single', required: false, requiredIf: willBeLiftingBarbells, options: KNOWS_LIFTS_OPTIONS, destination: 'column', validate: v => v === true || v === false || v === 'true' || v === 'false' },
  // Only meaningful once someone has said they DO know their numbers.
  { key: 'knownSquatKg', question: liftSetQuestion('back squat'),
    inputHint: 'Your squat, in kg…', shortLabel: 'Squat', control: 'numeric', required: false, requiredIf: knowsTheirLifts, min: 1, max: 500, unit: 'kg', destination: 'column', validate: isNumberIn(1, 500) },
  { key: 'knownBenchKg', question: liftSetQuestion('bench press'),
    inputHint: 'Your bench, in kg…', shortLabel: 'Bench', control: 'numeric', required: false, requiredIf: knowsTheirLifts, min: 1, max: 400, unit: 'kg', destination: 'column', validate: isNumberIn(1, 400) },
  { key: 'knownDeadliftKg', question: liftSetQuestion('deadlift'),
    inputHint: 'Your deadlift, in kg…', shortLabel: 'Deadlift', control: 'numeric', required: false, requiredIf: knowsTheirLifts, min: 1, max: 500, unit: 'kg', destination: 'column', validate: isNumberIn(1, 500) },
  { key: 'trainingDays', question: 'Which days can you train? Be realistic: a plan you stick to beats a perfect one.', inputHint: 'Which days?', shortLabel: 'Training days', control: 'multi', required: true, options: DAY_OPTIONS, destination: 'column', validate: v => isSubsetOf(DAY_OPTIONS)(v) && Array.isArray(v) && v.length > 0 },
  { key: 'sessionDuration', question: 'How long have you got for a session?', why: "I'll fit every session into it.", inputHint: 'How long have you got?', shortLabel: 'Session length', control: 'single', required: true, options: DURATION_OPTIONS, destination: 'column', validate: isOneOf(DURATION_OPTIONS) },
  { key: 'trainingStyle', question: 'What kind of training gets you going?', inputHint: 'How do you like to train?', shortLabel: 'Style', control: 'single', required: true, options: STYLE_OPTIONS, destination: 'column',
    // A NEW answer must be one that is offered. `options` stays the full list
    // so a value already stored still shows its label, but an unoffered one
    // can no longer be written here — not by a tap (the chips do not show it),
    // not by typing its label, and not by the coach mapping "I box" onto it.
    // A draft saved before this that holds it is simply asked again.
    validate: isOneOf(OFFERED_STYLE_OPTIONS) },
  { key: 'conditioningPreference', question: 'Be honest, how do you feel about cardio?', inputHint: 'Love it or loathe it?', shortLabel: 'Cardio', control: 'single', required: true, options: CONDITIONING_PREF_OPTIONS, destination: 'column', validate: isOneOf(CONDITIONING_PREF_OPTIONS) },
  // BESIDE THE CARDIO QUESTION, and after injuries (which must stay in the opening block). OPTIONAL, AND ONLY ON THE PATHWAY (his 13 Nov 2026 strategy, slice 3; collision (d), "Setup asks, optional").
  // A RUNNING GOAL, OPTIONAL, AND ONLY FOR SOMEONE WHO LOVES CARDIO (his 13 Nov 2026 strategy, slice 6; his ruling that
  // day, "Only if they like cardio"). Only the distance: a race date is the coach's to ask (his ruling, "Coach only").
  { key: 'runningGoal', question: 'Would you like to work towards a running goal?', inputHint: 'A distance, or skip', shortLabel: 'Running goal', control: 'single', required: false, requiredIf: lovesCardio, options: RUNNING_GOAL_SLOT_OPTIONS, destination: 'column', validate: isOneOf(RUNNING_GOAL_SLOT_OPTIONS) },
  // CARDIO DAYS, OPTIONAL, AND ONLY FOR SOMEONE WHO LOVES CARDIO (his ruling 24 Nov 2026, "A, build it"). One more
  // question for them; setup is the same length for everyone else.
  { key: 'cardioDays', question: 'How many days a week would you like a cardio session of its own?', why: "They take some of your training days; lifting always keeps two.", inputHint: 'None, 1, 2 or 3', shortLabel: 'Cardio days', control: 'single', required: false, requiredIf: lovesCardio, options: CARDIO_DAYS_SLOT_OPTIONS, destination: 'column', validate: isOneOf(CARDIO_DAYS_SLOT_OPTIONS) },
  // THE TRAINING HE ENJOYS, OPTIONAL, ONCE (his ruling 15 Dec 2026, "One optional setup question (Recommended)"): asked
  // of everyone off the pathway (which asks its own question just below); nothing ticked is a skip.
  { key: 'enjoyedTraining', question: WORKOUT_TYPE_WORDS.question, why: WORKOUT_TYPE_WORDS.why, inputHint: 'Pick any, or skip', shortLabel: WORKOUT_TYPE_WORDS.profileRow, control: 'multi', required: false, requiredIf: v => !choseThePathway(v), options: ENJOYED_TRAINING_OPTIONS, destination: 'column', validate: isSubsetOf(ENJOYED_TRAINING_OPTIONS) },
  { key: 'enjoyedActivities', question: 'Apart from walking, do you enjoy swimming or cycling?', why: "I'll swap one walk a week for it.", inputHint: 'Swimming, cycling, or neither', shortLabel: 'Also enjoy', control: 'multi', required: false, requiredIf: choseThePathway, options: ENJOYED_OPTIONS, destination: 'column', validate: isSubsetOf(ENJOYED_OPTIONS) },
  // REQUIRED, and the comment that used to sit here argued the opposite.
  //
  // It read: "measured to have zero effect anywhere in the generated plan
  // (every option produces a byte-identical plan and mesocycle) — its only
  // real consumer is a chat-greeting default." That was true when written and
  // stopped being true when RECOVERY_SET_MULTIPLIER (goal-policies.ts) landed.
  // Re-measured, full_gym / intermediate / hypertrophy / 4 days / 45-60:
  //
  //   base week (generateExercisePlan)       81 sets for all three — still true
  //   16 weeks (generateMesocycle)           low 912 / moderate 1125 / high 1125
  //
  // So "low" removes 213 sets — 19% of the block. The old comment read as an
  // argument for demoting this to optional, which would have handed the most
  // tired trainees the most work. Left required.
  //
  // FLAGGED, NOT FIXED: moderate and high produce a BYTE-IDENTICAL mesocycle
  // despite distinct multipliers (0.9 vs 1.0) — the difference is absorbed by
  // set-count rounding at this profile, so the question has three answers and
  // two outcomes. Whether "high recovery" should earn more volume than
  // "moderate" is a training call, not a bug; it is in BACKLOG for Ashley.
  // Run `npm run report:slot-impact` to see this alongside every other slot.
  { key: 'recoveryCapacity', question: 'How are your sleep and stress at the moment?', why: 'Progress happens in recovery, so this sets how hard I push.', inputHint: 'How’s your sleep and stress?', shortLabel: 'Recovery', control: 'single', required: true, options: RECOVERY_OPTIONS, destination: 'column', validate: isOneOf(RECOVERY_OPTIONS) },
  // THE MIRROR OF dislikedFoods, and it was missing. "I won't eat mushrooms"
  // in onboarding lands in user_facts and is kept out of every meal; "never
  // give me burpees", said in the same breath, had nowhere to go at all —
  // exercise exclusions compile from user_facts rows tagged
  // 'exercise_preference', and the only writers were the coach chat and the
  // swap button. Onboarding never wrote one. So a person could rule out a
  // food and an exercise together and have only the food honoured.
  //
  // NEVER PROACTIVELY ASKED (it is in NEVER_BLOCKING_SLOTS) — deliberately
  // unlike dislikedFoods, which is asked. Onboarding was just made
  // conversational precisely so it would stop marching through questions,
  // and adding a new one to fix a capture gap would take back what that
  // bought. In the catalogue, though, the model can record it the moment
  // someone volunteers it, which is exactly the case this exists for.
  { key: 'dislikedExercises', question: "Any exercises you can't stand? I'll leave them out.", inputHint: 'Exercises to skip…', shortLabel: 'Exercises to avoid', control: 'text', required: false, destination: 'user_facts', validate: v => typeof v === 'string' },
  { key: 'age', question: "When's your birthday?", why: "For your calorie targets, and I won't forget the day 🎂", inputHint: 'Your date of birth, or your age…', shortLabel: 'Age', askLabel: 'date of birth', control: 'numeric', required: true, min: 13, max: 100, destination: 'column', validate: isNumberIn(13, 100) },
  { key: 'heightCm', question: 'How tall are you?', why: 'For your calorie targets.', inputHint: 'cm, or 5\'10…', shortLabel: 'Height', control: 'numeric', required: false, min: 100, max: 250, unit: 'cm', destination: 'column', validate: isNumberIn(100, 250) },
  { key: 'weightKg', question: 'What do you weigh right now?', why: 'Just a starting point for your targets. No judgement.', inputHint: 'kg, or 13st…', shortLabel: 'Weight', control: 'numeric', required: false, min: 25, max: 350, unit: 'kg', destination: 'column', validate: isNumberIn(25, 350) },
  { key: 'gender', question: 'For your calorie targets, should I use the male or female formula?', inputHint: 'Whichever fits…', shortLabel: 'Sex', control: 'single', required: false, options: GENDER_OPTIONS, destination: 'column', validate: isOneOf(GENDER_OPTIONS) },
  { key: 'mealsPerDay', question: 'How many meals a day works for you?', inputHint: 'How many meals?', shortLabel: 'Meals a day', control: 'single', required: true, options: MEALS_PER_DAY_OPTIONS, destination: 'column', validate: isOneOf(MEALS_PER_DAY_OPTIONS) },
  { key: 'dietaryPreferences', question: 'Any diets or allergies I need to know about?', why: "I'll filter your meals for these.", inputHint: 'Vegan, gluten-free, an allergy…', shortLabel: 'Diet', control: 'multi', required: false, options: DIETARY_OPTIONS, destination: 'column', validate: isSubsetOf(DIETARY_OPTIONS) },
  { key: 'dislikedFoods', question: "Any other foods you just don't like? I'll leave them out.", inputHint: 'Foods to leave out…', shortLabel: 'Foods to avoid', control: 'text', required: false, destination: 'user_facts', validate: v => typeof v === 'string' },
  // WHAT HE ALREADY EATS (his ruling, 11 Nov 2026: "My usual meals first"; "setup asks what he usually eats"). Asked,
  // optional, straight after the foods to leave out, so the two sit together. What he says is kept as LIKES, the
  // same rows Profile's "Foods and meals I like" writes, so it shows there and can be changed there; a like naming
  // several foods ("chicken and rice") is one meal and matches a dish holding all of them. It never blocks setup.
  { key: 'usualFoods', question: "What do you usually eat? Tell me a few favourites and I'll work them into your meals.", inputHint: 'Porridge, chicken and rice…', shortLabel: 'Usual meals', control: 'text', required: false, destination: 'user_facts', validate: v => typeof v === 'string' },
  { key: 'cookingTime', question: 'How much time do you want to spend in the kitchen?', inputHint: 'How long do you want to cook?', shortLabel: 'Cooking time', control: 'single', required: false, options: COOKING_TIME_OPTIONS, destination: 'column', validate: isOneOf(COOKING_TIME_OPTIONS) },
  { key: 'includeSnacks', question: 'Want snacks in your plan too?',
    inputHint: 'Snacks or not?', shortLabel: 'Snacks', control: 'single', required: false, options: SNACKS_OPTIONS, destination: 'column', validate: v => v === true || v === false || v === 'true' || v === 'false' },
  // Last, and NEVER PROACTIVELY ASKED — both are in NEVER_BLOCKING_SLOTS, so
  // trackedSlots filters them out of the questioning list entirely. They stay
  // in this array so the model still has them in its catalogue and can record
  // a cuisine or a breakfast habit the moment someone volunteers one.
  //
  // A ROUND OF THIS PLAN PROPOSED DELETING THEM and was wrong: the plan
  // argued they should "move out of onboarding and be asked at first use",
  // not having checked that they were already demoted and already not being
  // asked. Deleting them removed the recording path this file's own comment
  // (below, on NEVER_BLOCKING_SLOTS) warns about, and the slot gate caught it.
  { key: 'favoriteCuisines', question: 'Any favourite cuisines?',
    inputHint: 'Any cuisines you love…', shortLabel: 'Cuisines', control: 'multi', required: false, options: FAVORITE_CUISINE_OPTIONS, destination: 'column', validate: isSubsetOf(FAVORITE_CUISINE_OPTIONS) },
  { key: 'breakfastStyle', question: "What's breakfast usually like for you?",
    inputHint: 'How you do breakfast…', shortLabel: 'Breakfast', control: 'single', required: false, options: BREAKFAST_STYLE_OPTIONS, destination: 'column', validate: isOneOf(BREAKFAST_STYLE_OPTIONS) },
  // ---------------------------------------------------------------------
  // WHAT THEY CAN ACTUALLY LOAD — recorded if volunteered, NEVER asked.
  //
  // Roadmap item 11, second half: "specific equipment responses during
  // onboarding populate exercise filter constraints directly so the Exercise
  // tab does not re-ask". The tier itself already routes fine. The thing that
  // re-asks is WEIGHT: LoadCeilingPrompt asks "what are your heaviest
  // dumbbells?" the first session an exercise needs one, and it asks because
  // onboarding had nowhere to put the answer. Say "I've only got 12kg
  // dumbbells" while setting up and that sentence was thrown away.
  //
  // ASHLEY'S EARLIER RULING STANDS AND IS WHY THESE ARE NEVER ASKED (see the
  // header of load-ceiling-prompt.ts): someone who has never trained cannot
  // answer "how much can you load", and onboarding is where people drop out.
  // So these are in NEVER_BLOCKING_SLOTS, exactly like dislikedExercises —
  // absent from the questioning list, present in the catalogue, so the model
  // can record one the moment it is volunteered and never before. The client
  // adds a second lock: the number has to appear in the user's own words that
  // turn (see executeActions), so a model cannot invent a ceiling that would
  // silently cap every weight prescribed for sixteen weeks.
  //
  // Reachable for correction by tapping the row on the review card, which is
  // the same route every other recorded answer uses.
  //
  // full_gym is excluded because the ceiling never applies there — a gym's
  // rack really does go that high, and load-ceiling-prompt.ts skips full_gym
  // for the same reason. Bounds match LOAD_CEILING_MIN_KG/MAX_KG.
  { key: 'maxDumbbellKg', question: 'What are your heaviest dumbbells?',
    inputHint: 'kg per hand…', shortLabel: 'Heaviest dumbbells', control: 'numeric', required: false,
    min: 1, max: 100, unit: 'kg', requiredIf: ownsKitItem('dumbbells'), destination: 'column', validate: isNumberIn(1, 100) },
  { key: 'maxSingleImplementKg', question: 'What is your heaviest kettlebell?',
    inputHint: 'kg…', shortLabel: 'Heaviest kettlebell', control: 'numeric', required: false,
    min: 1, max: 100, unit: 'kg', requiredIf: ownsKitItem('kettlebell'), destination: 'column', validate: isNumberIn(1, 100) },
  { key: 'maxImprovisedKg', question: 'How much can your bag actually hold?',
    inputHint: 'kg, roughly…', shortLabel: 'Loaded bag', control: 'numeric', required: false,
    min: 1, max: 100, unit: 'kg', requiredIf: ownsKitItem('weighted_bag'), destination: 'column', validate: isNumberIn(1, 100) },
  // THE KIT LIST — Ashley, 9 Oct 2026: "Remember what they say". Keep the four
  // equipment choices AND remember the specifics people say ("I've got
  // dumbbells and a bench", "I don't own bands"). NO NEW SETUP QUESTION: in
  // NEVER_BLOCKING_SLOTS and never presented, only recorded when volunteered.
  // The value is ONE statement as text, the mode first and then the items
  // from the closed list of nine: "only: dumbbells, bench" when they list
  // their whole kit, "hasnt: bands" for something they lack, "has: bench" for
  // something extra. The client records it only when every item is in their
  // own words, the right way round (kit-list.ts kitStatementInUserWords).
  // THE DATE OF BIRTH, set by the age card's picker beside the age it makes (his 9 Nov option 1). Never asked as a
  // question of its own and never shown on the summary (the age is); see APP_ONLY_SLOTS.
  { key: 'dateOfBirth', question: "What's your date of birth?", inputHint: 'Your date of birth…', shortLabel: 'Date of birth',
    control: 'text', required: false, destination: 'column',
    validate: v => v === '' || (typeof v === 'string' && (() => { const a = ageOn(v, todayLocal()); return a != null && a >= 13 && a <= 100 })()) },
  { key: 'kitList', question: 'What kit do you actually have?',
    inputHint: 'only: dumbbells, bench', shortLabel: 'Your kit', control: 'text', required: false,
    destination: 'user_facts', validate: v => v === '' || parseKitSlot(v) !== null },
  // ANOTHER SPORT, said in passing (7 Nov 2026, her "Remember it when they say
  // it"). Never asked and never set by the coach; see APP_ONLY_SLOTS.
  { key: 'otherSports', question: 'Do you do any other sport?',
    inputHint: 'Muay Thai, Tue & Thu evenings', shortLabel: 'Other training', control: 'text', required: false,
    destination: 'column', validate: v => v === '' || parseSportsSlot(v) !== null },
]

/**
 * Slots only the app fills, from the person's own words: left out of what the
 * setup coach is told it can set, and a set_slot for one is ignored. A sport's
 * days are read in code (setup-sports.ts) and never taken from the model.
 */
export const APP_ONLY_SLOTS: readonly SlotKey[] = ['otherSports']

/** Answered on their own card by his own taps, never by the coach's set_slot (which shows the card instead) or a typed guess. */
export const CARD_ONLY_SLOTS: readonly SlotKey[] = ['healthSymptoms', 'currentTraining']
/** The slots the health screen's one card answers: any of them opens it. */
export const isHealthScreenSlot = (key: string | null | undefined): boolean => key === 'healthSymptoms' || key === 'currentTraining'

/**
 * DAILY ACTIVITY IS ASKED, NEVER GUESSED FROM A JOB (15 Nov 2026, the coeliac nurse: "nurse, 3 night shifts a week" was
 * recorded as Very active with nobody asking, which multiplied her calories by 1.725 and kept her off the beginner
 * walking start, which needs Sedentary). The coach's set_slot for it stands only when his own words name a level; a job,
 * a shift pattern or a commute is a reason to show the four choices, not an answer.
 */
export function namesActivityLevel(text: string): boolean {
  return /\b(sedentary|inactive|not (?:very )?active|lightly active|moderately active|very active|highly active)\b/i.test(text ?? '')
    || ACTIVITY_OPTIONS.some(o => (text ?? '').trim().toLowerCase() === o.label.toLowerCase())
}

export function getSlotDef(key: string): SlotDef | undefined {
  return ONBOARDING_SLOTS.find(s => s.key === key)
}

/**
 * A recorded answer as it is shown back to the person: the option's label for
 * a closed set, and a number WITH ITS UNIT. One function for the tick in the
 * conversation, the row on the summary, and the "already answered" list the
 * coach is sent — so none of them can show "82" where another shows "82 kg".
 */
export function displaySlotValue(def: SlotDef, values: OnboardingSlotValues): string {
  const v = values[def.key]
  if (v === null || v === undefined || v === '') return '—'
  if (Array.isArray(v)) {
    if (v.length === 0) return 'none'
    if (!def.options) return v.join(', ')
    // IN THE ORDER THE CHOICES ARE SHOWN, not the order tapped (the setup walk, 18 Nov 2026: days changed from the
    // summary read "Mon, Tue, Thu, Fri, Wed"). Something typed that is not one of the choices keeps its place at the end.
    const place = (x: unknown) => { const i = def.options!.findIndex(o => String(o.value) === String(x)); return i === -1 ? def.options!.length : i }
    return [...v].sort((a, b) => place(a) - place(b)).map(x => def.options!.find(o => String(o.value) === String(x))?.label ?? String(x)).join(', ')
  }
  if (def.options) {
    const opt = def.options.find(o => String(o.value) === String(v))
    if (opt) return opt.label
  }
  if (def.key === 'kitList') { const s = parseKitSlot(v); if (s) return describeKitStatement(s).replace(/^Kit: /, '') }
  if (def.key === 'otherSports') { const a = parseSportsSlot(v); if (a) return a.map(describeActivity).join('; ') }
  // A LIFT IS KEPT AS THE PLAN'S NUMBER, SO IT IS SAID WITH WHAT THAT NUMBER MEANS (his ruling, 11 Nov 2026).
  if (isKnownLiftSlot(def.key)) return liftAsStored(v as number | string)
  return def.unit ? `${v} ${def.unit}` : String(v)
}

/**
 * The Skip for a TYPED question (no buttons): only an optional one the app asked by name, and never the name. A
 * required question, or one with buttons, is not this function's (the card's own rule decides those).
 */
export function typedSkipKeys(asked: string | undefined, values: OnboardingSlotValues): SlotKey[] {
  if (!asked || asked === 'displayName') return []
  const def = getSlotDef(asked as SlotKey)
  return def && def.control === 'text' && canDeclineSlot(def, values) ? [def.key] : []
}

/**
 * The header's "Food · 3 of 14". The name question is not one of the counted screens, so it carries no number: it
 * read "1 of 14" and so did the question after it (the setup walk, 18 Nov 2026).
 */
export function setupStepLine(section: string, key: string | null, step: number, total: number): string {
  return key === 'displayName' ? section : `${section} · ${step} of ${total}`
}

/**
 * THE BUTTON UNDER A PICK-SEVERAL QUESTION. With nothing ticked on an optional question it reads "None — next", which
 * is an answer in itself. Not when he has typed something into the second box on the same screen (the setup walk,
 * 18 Nov 2026: a food typed under the diet ticks, and the button still said "None"): then it is plain "Next".
 */
export function multiNextLabel(picked: number, required: boolean, secondBoxAnswered: boolean): string {
  if (picked > 0) return 'Next →'
  if (required) return 'Pick at least one'
  return secondBoxAnswered ? 'Next →' : 'None — next →'
}

/**
 * What the app says when someone taps a summary row to change that answer.
 *
 * Built on the slot's own QUESTION, which is written per question, and not on
 * its short label. The label is a noun for a tick ("Equipment", "Foods to
 * avoid", "Meals a day") and the old prompts dropped it into a sentence:
 * "Sure — pick a different equipment.", "Sure — type what you'd like foods to
 * avoid to be instead." (test log L3). A text answer has no card, so it says
 * where to type.
 */
export function editPromptFor(def: SlotDef): string {
  // (The health screen's title is not a question; its first one is.)
  return `Sure — let's change that. ${def.key === 'healthSymptoms' ? 'Do you ever get any of these?' : def.question}` + (def.control === 'text' ? ' Type it in below.' : '')
}

/**
 * Whether a slot is required GIVEN the current answers. The single place
 * requiredIf is interpreted — every caller should ask this rather than
 * reading `def.required` directly, or conditional slots silently become
 * unconditional again.
 */
export function isSlotRequired(def: SlotDef, values: OnboardingSlotValues): boolean {
  if (!def.required) return false
  return def.requiredIf ? def.requiredIf(values) : true
}

/**
 * Whether a slot applies at all right now. A conditionally-required slot
 * whose condition is false is NOT APPLICABLE — it shouldn't be asked, shown,
 * or counted as an unanswered optional. (An unconditionally-optional slot
 * like favouriteCuisines still applies; it just doesn't block.)
 */
export function isSlotApplicable(def: SlotDef, values: OnboardingSlotValues): boolean {
  return def.requiredIf ? def.requiredIf(values) : true
}

/** A kit ceiling as the profile stores it: only where the question applies (never a full gym, never kit they lack). */
function ceilingFor(key: 'maxDumbbellKg' | 'maxSingleImplementKg' | 'maxImprovisedKg', data: OnboardingSlotValues): number | undefined {
  const def = getSlotDef(key)
  return def && isSlotApplicable(def, data) ? numericOrUndefined(data[key]) : undefined
}

/**
 * The options a slot should OFFER right now — the single choke point for
 * hiding a value (VISION.md's "Only offer what's built"), so it happens in
 * one place rather than at each render site. The chips and the catalogue the
 * coach is sent both read this.
 *
 * One value is hidden today: the combat training style. See
 * STYLES_NOT_OFFERED for the ruling and for what is deliberately left alone.
 */
export function offeredOptionsFor(def: SlotDef, values?: { gender?: unknown; injuries?: unknown }): readonly SlotOption[] | undefined {
  if (def.key === 'trainingStyle') return OFFERED_STYLE_OPTIONS
  // "PREGNANT" IS NOT OFFERED TO A MAN (his fresh setup, 21 Dec 2026: the tick sat on the injuries card of a man). Only
  // once he has SAID male: with sex not known the tick stays, because pregnancy is a safety rule and a missed tick
  // costs more than a stray one. A tick already made is never hidden (it can still be taken off).
  if (def.key === 'injuries' && values && pregnancyTickHidden(values)) return def.options?.filter(o => o.value !== 'pregnancy')
  return def.options
}

/** True when the injuries card leaves out "Pregnant": he said male, and has not ticked it. */
export function pregnancyTickHidden(values: { gender?: unknown; injuries?: unknown }): boolean {
  return values.gender === 'male' && !(Array.isArray(values.injuries) && values.injuries.includes('pregnancy'))
}

/**
 * Slots that never gate completion, even on the "explicitly asked" bar:
 * includeSnacks carries a real default. (The three known-lift numbers were
 * here until 19 Oct 2026 — see the note inside the list.)
 */
/**
 * Can the user refuse this question outright and still finish onboarding?
 *
 * THE TRAP THIS FIXES: age, height, weight and sex are all `required: false`,
 * but "optional" only ever meant "the plan can be built without it" — the
 * conversation still held them, because `unconfirmedOptionalSlots` keeps a
 * slot until it is CONFIRMED, and `confirmed` was only ever set by a value
 * that passed `validate`. `isNumberIn` rejects '', and GENDER_OPTIONS offers
 * no third answer, so someone who would not give a weight could answer every
 * other question and never reach Generate. That is the same refusal trap the
 * absence work removed from the calculation layer (a declined metric yields
 * `undefined`, targets go null, and the app says so) — it simply never
 * reached the gate that decides when onboarding is done.
 *
 * The rule is exactly "not currently required": anything the plan genuinely
 * needs (goal, days, equipment, and injuries/diet on the safety path) stays
 * unskippable, and everything else can be declined. Declining records the
 * slot as answered WITHOUT storing a value, so the null flows into
 * `assembleProfile`'s existing `numericOrUndefined` / `?? undefined` handling
 * — no new "unknown" sentinel, nothing downstream to teach.
 */
export function canDeclineSlot(def: SlotDef, values: OnboardingSlotValues): boolean {
  return !isSlotRequired(def, values)
}

export const NEVER_BLOCKING_SLOTS: SlotKey[] = [
  // THE THREE KNOWN LIFTS LEFT THIS LIST ON 19 OCT 2026 (Ashley's live test).
  // She tapped "I know my numbers" and setup asked her nothing: the coach said
  // "Got those numbers down." and moved on to cardio. Listed here, the boxes
  // were never in STILL UNKNOWN, the coach saw them marked BONUS, and the
  // review could open with them never offered. They need no entry here to
  // stay out of everybody else's way: they only APPLY once she says she knows
  // her numbers (requiredIf knowsTheirLifts), so "Not sure" never meets them.
  // Once they apply they are asked ONCE, and Skip or a blank box answers them
  // (see the lift card's Save) — so they can hold the review only until that
  // one card is answered.
  'includeSnacks',
  // Added when the ask set was trimmed to what shapes the first plan. Each
  // of these was measured to steer ONE sentence of a meal prompt or a chat
  // greeting — real, but not worth holding someone at the door for. They are
  // still asked whenever the conversation goes there, and all four are
  // editable afterwards in the Profile screen; they simply stop being able
  // to block a plan.
  'displayName', 'cookingTime', 'favoriteCuisines', 'breakfastStyle',
  // Never asked at all, only ever volunteered — see its slot def above.
  'dislikedExercises',
  // Same treatment, and for a stronger reason: Ashley ruled that onboarding
  // must not gain a "how much can you load" question at all. These exist so
  // an answer she gives unprompted is not thrown away, never so one is asked
  // for. See their slot defs above.
  'maxDumbbellKg', 'maxSingleImplementKg', 'maxImprovisedKg',
  // The kit list: never asked (Ashley, 9 Oct 2026: no new setup question),
  // only recorded when volunteered. See its slot def.
  'kitList',
  // Another sport: never asked (her 7 Nov "Remember it when they say it").
  'otherSports',
  // The date of birth: set by the age card, never asked on its own (his 9 Nov option 1).
  'dateOfBirth',
  // SHORTER SETUP, his "Light trim" (14 Nov 2026). The lift numbers moved to the FIRST SESSION ("Ask at the first
  // session": a card there asks a recent hard set of each, "I don't know" beside it; unanswered, the calibration week
  // finds them). Still recorded when volunteered here, and the boxes still follow "I know my numbers" said unasked.
  'knowsWorkingLifts', 'knownSquatKg', 'knownBenchKg', 'knownDeadliftKg',
  // The running goal moved to the coach and Profile ("Move it to the coach", 14 Nov 2026; it reverses his 13 Nov "Only
  // if they like cardio" for setup). Still recorded when volunteered.
  'runningGoal',
]

/**
 * THE SCREENS SETUP SHOWS, which is what its "N of M" counts (his 14 Nov 2026 "Light trim": setup should get SHORTER,
 * and the bar should say so honestly). Slots asked on one screen count once: age, height and weight have always been
 * one card (NUMERIC_GROUPS), and a group is answered when every member that applies is.
 */
export function setupScreenCount(values: OnboardingSlotValues, confirmed: ReadonlySet<string>): { total: number; answered: number } {
  const tracked = ONBOARDING_SLOTS.filter(s => isSlotApplicable(s, values) && !NEVER_BLOCKING_SLOTS.includes(s.key)).map(s => s.key)
  const seen = new Set<SlotKey>()
  let total = 0, answered = 0
  for (const key of tracked) {
    if (seen.has(key)) continue
    const screen = screenGroupFor(key).filter(k => tracked.includes(k))
    for (const k of screen) seen.add(k)
    total++
    if (screen.every(k => confirmed.has(k))) answered++
  }
  return { total, answered }
}

/** Required slots whose VALUE must validate before completion, per the current answers (requiredIf-aware). */
export function missingRequiredSlots(values: OnboardingSlotValues): SlotKey[] {
  return ONBOARDING_SLOTS
    .filter(s => isSlotRequired(s, values))
    .filter(s => {
      const v = values[s.key]
      if (v === null || v === undefined) return true
      return !s.validate(v as unknown)
    })
    .map(s => s.key)
}

/**
 * Optional slots that must still have been explicitly asked/skipped before
 * completion — the conversational tracker passes its confirmed-set here.
 * Injuries is the load-bearing member: the safety filter must never be left
 * simply un-asked because the model skipped ahead.
 */
export function unconfirmedOptionalSlots(
  confirmed: ReadonlySet<string>,
  values: OnboardingSlotValues = initialSlotValues(),
): SlotKey[] {
  return ONBOARDING_SLOTS
    .filter(s => !isSlotRequired(s, values) && !NEVER_BLOCKING_SLOTS.includes(s.key))
    // A slot whose requiredIf condition is false is NOT APPLICABLE, not "an
    // optional we still owe the user" — nobody is asked for a squat number
    // after saying they don't know their lifts, even as a skip.
    .filter(s => isSlotApplicable(s, values))
    .filter(s => !confirmed.has(s.key))
    .map(s => s.key)
}

/**
 * Every still-open question, IN THE ORDER THIS FILE PUTS THEM IN.
 *
 * THE BUG THIS FIXES, measured rather than reasoned about. Every caller used
 * to build this list as `[...missingRequiredSlots, ...unconfirmedOptionalSlots]`
 * — required first, optional after — and that concatenation quietly re-sorted
 * the array above. `remaining` is what the model is TOLD the outstanding
 * questions are, so the order in this file was not the order the coach asked
 * in:
 *
 *   injuries      5th here (Ashley moved it from 16th so it could not be
 *                 stranded behind the four questions people abandon on)
 *                 -> 11th as sent, because it is `required: false`
 *   mealsPerDay   15th here -> 10th as sent
 *
 * Injuries is the load-bearing one: it is optional to ANSWER, but it is the
 * only question whose absence can hurt someone, and the reorder that put it
 * fifth was a safety ruling. Required-ness is about whether a plan can be
 * built without a slot; it was never meant to be the asking order, and using
 * it as one silently undid the decision.
 *
 * Membership is identical to the two lists concatenated — this only fixes
 * the order — so anything asking "is this slot still open" is unaffected.
 */
export function openSlotsInOrder(
  confirmed: ReadonlySet<string>,
  values: OnboardingSlotValues,
): SlotKey[] {
  const open = new Set<SlotKey>([
    ...missingRequiredSlots(values),
    ...unconfirmedOptionalSlots(confirmed, values),
  ])
  return ONBOARDING_SLOTS.filter(s => open.has(s.key)).map(s => s.key)
}

// ---------------------------------------------------------------------------
// Profile assembly — the single transform from slot values to UserProfile.
// ---------------------------------------------------------------------------

/**
 * Fields never asked but written on every profile, kept identical across both
 * intake paths. coaching_persona: the coach-persona onboarding step is
 * retired (a single unnamed voice now, defined in the chat system prompt) —
 * the column and its values are kept as the seed for a later multi-coach
 * system, so every profile still gets a value, just never asked for.
 */
export const PROFILE_CONSTANTS = {
  workout_split_preference: 'ai_recommendation' as WorkoutSplit,
  macro_calculation_mode: 'STANDARD_STATIC' as MacroCalculationMode,
  coaching_persona: 'supportive' as CoachingPersona,
} as const

/**
 * A body metric the user actually gave, or undefined. Deliberately strict:
 * empty string, whitespace, null, and anything non-finite all mean "not
 * given". Zero is rejected too — no real age, height or bodyweight is 0, so
 * a 0 arriving here is a bug or a coerced blank, and passing it through is
 * exactly the failure this whole change exists to remove.
 */
function numericOrUndefined(raw: unknown): number | undefined {
  if (raw === null || raw === undefined) return undefined
  if (typeof raw === 'string' && raw.trim() === '') return undefined
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : undefined
}

export function assembleProfile(data: OnboardingSlotValues): UserProfile {
  // ALWAYS a 7-entry array, both formats. Several readers call .filter/.some
  // on training_days without a null guard (exercise-plan.ts's availableDays,
  // macro-calculator's training-day lookup) — the guards added alongside this
  // are a backstop, this is the contract.
  const trainingDaysFull = DAYS_FULL.map(day => ({
    day,
    available: data.trainingDays.includes(day.slice(0, 3)),
  }))

  return {
    // Body metrics: absent stays ABSENT. `Number('')` is 0, not NaN, so the
    // old `Number(data.age)` turned "declined to say" into a confident zero
    // that every downstream reader treated as a real measurement — a zero
    // bodyweight is what produced the 1502 kcal / 0g protein target. And
    // `gender ?? 'male'` was worse than a computed default: it wrote a
    // fabricated ANSWER into the profile, indistinguishable downstream from
    // one the user actually gave, which also defeated "the slot stays open".
    age: numericOrUndefined(data.age),
    // Kept so the age goes up on a birthday (his 9 Nov option 1); absent when the age was typed instead.
    date_of_birth: data.dateOfBirth || undefined,
    gender: data.gender ?? undefined,
    height_cm: numericOrUndefined(data.heightCm),
    weight_kg: numericOrUndefined(data.weightKg),
    activity_level: data.activityLevel ?? 'moderate',
    meals_per_day: data.mealsPerDay ?? 3,
    include_snacks: data.includeSnacks,
    cooking_time_preference: data.cookingTime ?? 'moderate',
    favorite_cuisines: data.favoriteCuisines,
    // "mushrooms and pork" is two foods (test log H12, 11 Oct 2026): split on
    // commas only, it was ONE avoid that matched no food at all.
    disliked_foods: splitFoodList(data.dislikedFoods),
    disliked_exercises: data.dislikedExercises.split(',').map(f => f.trim()).filter(Boolean),
    // One like per meal or food he named: commas separate them, "and" does not (splitUsualFoods).
    usual_foods: splitUsualFoods(data.usualFoods),
    breakfast_style: data.breakfastStyle ?? undefined,
    fitness_goal: data.fitnessGoal!,
    training_days: trainingDaysFull,
    // No longer asked. It was measured to produce byte-identical plans and
    // mesocycles for every answer, and its only consumer is a chat greeting
    // — which already falls back to 'morning' on its own
    // (ChatAssistant's `profile.preferred_time || 'morning'`). The column is
    // non-optional, so it is written to that same default rather than left
    // to drift. Nothing reads it to decide when a session happens.
    preferred_time: 'morning',
    dietary_preferences: data.dietaryPreferences,
    session_duration_preference: data.sessionDuration!,
    equipment_access: data.equipment!,
    training_style: data.trainingStyle!,
    training_experience: data.trainingExperience!,
    conditioning_preference: data.conditioningPreference!,
    // Left UNDEFINED when the question never applied — the field means "what
    // they told us when asked", and a value nobody was asked for would be an
    // answer the app invented. isStartingOut reads it that way.
    start_preference: data.startPreference ?? undefined,
    // TRUE ONLY WITH A NUMBER BEHIND IT (19 Oct 2026). "I know my numbers"
    // and then no number used to store true, while the plan generator
    // (canSkipCalibration, which needs a known lift) built the calibration
    // week anyway: the stored flag said one thing and the plan did another.
    // AND ONLY WHERE THE LIFT QUESTIONS STILL APPLY (Sal/Margaret, 14 Nov 2026). An answer given and then made moot
    // (experience changed to Beginner, or equipment away from a barbell) was hidden from the summary and still saved,
    // so a beginner's plan was anchored to numbers the summary she approved did not show. His ruling: "a beginner
    // won't know their numbers", so they are dropped.
    skip_calibration_week: knowsTheirLifts(data) && hasAnyKnownLift(data),
    known_squat_kg: knowsTheirLifts(data) && data.knownSquatKg ? Number(data.knownSquatKg) : undefined,
    known_bench_kg: knowsTheirLifts(data) && data.knownBenchKg ? Number(data.knownBenchKg) : undefined,
    known_deadlift_kg: knowsTheirLifts(data) && data.knownDeadliftKg ? Number(data.knownDeadliftKg) : undefined,
    // Volunteered during setup, never asked for. Absent stays absent: an
    // unstated ceiling must read as "we do not know", not as a limit of zero,
    // because statedCeilingKg treats any number it finds as a hard clamp.
    // A FULL-GYM ANSWER DISCARDS THEM, wherever in the conversation it came.
    // ownsLimitedKit deliberately treats an unanswered equipment question as
    // "still applicable", so a ceiling volunteered BEFORE the tier is known is
    // kept rather than dropped on ordering. That leaves one case to close
    // here: someone volunteers a ceiling and then turns out to train at a full
    // gym, where the rack really does reach these numbers. Writing it anyway
    // would clamp a gym trainee to a home number for sixteen weeks.
    // ...AND ONE FOR KIT THEY DO NOT HAVE is not written either (8 Nov 2026): the same test that asks it.
    max_dumbbell_kg: ceilingFor('maxDumbbellKg', data),
    max_single_implement_kg: ceilingFor('maxSingleImplementKg', data),
    max_improvised_kg: ceilingFor('maxImprovisedKg', data),
    recovery_capacity: data.recoveryCapacity!,
    // Joints only: a health condition is not a joint, and the injury filter would read it as an unknown injury.
    injuries: data.injuries.filter(c => !isHealthCondition(c)),
    health_conditions: data.injuries.filter(isHealthCondition),
    // The health screen (gp-hold.ts). Not answered stays absent, never "none".
    ...(data.healthSymptoms?.length ? symptomPatch(data.healthSymptoms, todayLocal(), new Date().toISOString()) : {}),
    current_training: data.currentTraining ?? undefined,
    ...(data.currentTraining ? { current_training_at: new Date().toISOString() } : {}),
    display_name: data.displayName.trim(),
    // WHAT THEY SAID ABOUT THEIR KIT, if they volunteered it (the kitList
    // slot). Attached the one way a kit reaches a profile, so the FIRST plan
    // is built from it; App then records it as a kit row after the insert.
    // and the kit ticks (18 Oct 2026), composed by kitStatementsFromSetup.
    ...(kitStatementsFromSetup(data).length > 0 ? { kit_statements: kitStatementsFromSetup(data) } : {}),
    // ANOTHER SPORT SAID IN SETUP (her 7 Nov "Remember it when they say it"),
    // so the FIRST plan is built around it (concurrent-activity.ts) and
    // Profile shows it. App's insert names the column.
    concurrent_activities: parseSportsSlot(data.otherSports) ?? [],
    // What he enjoys besides walking, only on the pathway (pathway.ts reads it).
    enjoyed_activities: choseThePathway(data) ? data.enjoyedActivities.filter(isEnjoyedActivity) : [],
    enjoyed_training: choseThePathway(data) ? [] : (data.enjoyedTraining ?? []).filter(isWorkoutType),
    // A running goal when he chose one (running.ts); "Not for now" and no answer are both none.
    running_goal: lovesCardio(data) && isRunningGoal(data.runningGoal) ? data.runningGoal : null,
    cardio_days_per_week: lovesCardio(data) && /^[0-3]$/.test(data.cardioDays ?? '') ? Number(data.cardioDays) : null,
    ...PROFILE_CONSTANTS,
  }
}

// ---------------------------------------------------------------------------
// Serialization for the onboarding-chat edge function — the slot vocabulary
// travels IN THE REQUEST, so the Deno side never grows its own copy of the
// closed sets (edge functions can't import across the src/lib boundary; every
// hand-duplicated list over there needs a sync gate — this needs none).
// ---------------------------------------------------------------------------

export interface SlotCatalogEntry {
  key: string
  question: string
  control: SlotDef['control']
  required: boolean
  /**
   * True when this slot can never hold a plan up — it is absent from
   * `openSlotsInOrder`, so the app considers onboarding finished whether or
   * not it was ever answered.
   *
   * THE BUG THIS EXISTS FOR. The catalog is introduced to the model as "the
   * answers you need", and `required` was the only qualifier on it. Four
   * slots (cookingTime, includeSnacks, favoriteCuisines, breakfastStyle) are
   * deliberately demoted so they cannot delay anyone, and nothing said so.
   * So the model, having recorded the last answer that DID block, reached for
   * the next unanswered catalog entry and asked about cooking time in the
   * same turn it called complete_onboarding — and Ashley got a question and a
   * Generate button side by side. `required: false` did not cover it: age and
   * injuries are also not required, and both must still be asked.
   */
  neverBlocks: boolean
}

/**
 * Serialized for the model. Takes the current answers so the catalog reflects
 * THIS profile's reality: gym-only slots disappear entirely once an activity
 * format is chosen (rather than being sent with a required flag the model
 * would dutifully chase).
 */
/**
 * Numeric answers that are naturally given in one breath, and so are asked and
 * captured in one card rather than one at a time. "How old are you, and what
 * are your height and weight?" is a single question to a human; splitting it
 * into three turns is the form-feel we removed everywhere else.
 *
 * A key with no group answers for itself alone.
 */
const NUMERIC_GROUPS: SlotKey[][] = [
  ['age', 'heightCm', 'weightKg'],
  ['knownSquatKg', 'knownBenchKg', 'knownDeadliftKg'],
]

export function numericGroupFor(key: SlotKey): SlotKey[] {
  return NUMERIC_GROUPS.find(g => g.includes(key)) ?? [key]
}

/**
 * TWO QUESTIONS ON ONE SCREEN (his "Light trim", 14 Nov 2026): session length rides on the training-days card and
 * "anything else to leave out" on the diet card. The companion is answered by the same Next as its card; asked on its
 * own (the coach can still present it), it is its own card as before.
 */
const SCREEN_COMPANIONS: Partial<Record<SlotKey, SlotKey>> = {
  trainingDays: 'sessionDuration',
  dietaryPreferences: 'dislikedFoods',
  healthSymptoms: 'currentTraining',
}

/** The question answered on the same screen as this card, if any. */
export function companionSlotFor(key: SlotKey): SlotKey | null {
  return SCREEN_COMPANIONS[key] ?? null
}

/** The slots asked on the same SCREEN as this one (a numeric card's boxes, a card and its companion), for the counter. */
function screenGroupFor(key: SlotKey): SlotKey[] {
  const owner = (Object.keys(SCREEN_COMPANIONS) as SlotKey[]).find(k => k === key || SCREEN_COMPANIONS[k] === key)
  return owner ? [owner, SCREEN_COMPANIONS[owner]!] : numericGroupFor(key)
}

const KNOWN_LIFT_SLOTS: SlotKey[] = NUMERIC_GROUPS[1]

/** At least one of the three lifts was given as a usable number. */
function hasAnyKnownLift(data: OnboardingSlotValues): boolean {
  return KNOWN_LIFT_SLOTS.some(k => numericOrUndefined(data[k]) !== undefined)
}

/** The three lift boxes, as one list — the card's own group. */
export function isKnownLiftSlot(key: string): boolean {
  return (KNOWN_LIFT_SLOTS as string[]).includes(key)
}

/**
 * "I KNOW MY NUMBERS" IS FOLLOWED BY THE BOXES, by the app and not by the
 * coach (Ashley's live test, 19 Oct 2026: she tapped it and was asked
 * nothing). True when she has said she knows them, none of the three is
 * answered or skipped yet, and the lift card has never been put in front of
 * her — so the boxes are offered exactly once, whatever the coach does.
 *
 * @param cardedSoFar every slot a card has been shown for in this
 *                    conversation, answered or not
 */
export function liftBoxesDue(
  values: OnboardingSlotValues,
  confirmed: ReadonlySet<string>,
  cardedSoFar: readonly string[],
): boolean {
  // "She said she knows them" is the boxes APPLYING (knowsTheirLifts), so it
  // is not asked twice here: a second copy measured as doing nothing.
  return KNOWN_LIFT_SLOTS.every(k => isSlotApplicable(getSlotDef(k)!, values) && !confirmed.has(k))
    && !cardedSoFar.some(isKnownLiftSlot)
}

export function buildSlotCatalog(values: OnboardingSlotValues = initialSlotValues()): SlotCatalogEntry[] {
  return ONBOARDING_SLOTS
    .filter(s => isSlotApplicable(s, values) && !APP_ONLY_SLOTS.includes(s.key))
    .map(s => ({
      key: s.key,
      question: s.question,
      control: s.control,
      required: isSlotRequired(s, values),
      neverBlocks: NEVER_BLOCKING_SLOTS.includes(s.key),
      values: offeredOptionsFor(s)?.map(o => ({ value: String(o.value), label: o.label })),
      min: s.min,
      max: s.max,
    }))
}

/**
 * THE QUESTION A CARD ASKS, IN WORDS THAT MATCH THE CARD (QA round 3, setup finding 11): a number card asks every
 * unanswered number of its group at once (age, height and weight), and the line above it read only the first ("How old
 * are you?"). Several still to give: "What's your age, height and weight?". One, or any other card: its own question.
 */
/**
 * The "why I'm asking" line for the question on screen (22 Nov 2026). The body numbers asked together share one line,
 * because the birthday's own line names only the birthday.
 */
export function whyFor(key: SlotKey, values: OnboardingSlotValues, confirmed: ReadonlySet<string>): string | null {
  const def = getSlotDef(key)
  if (!def?.why) return null
  if (def.control === 'numeric' && cardQuestion(key, values, confirmed) !== def.question) return 'For your calorie targets.'
  return def.why
}

/** The line between the two halves of setup, on the first food question (22 Nov 2026). */
export const FOOD_HALF_LINE = "That's the training side sorted 💪 Now the food side."

export function cardQuestion(key: SlotKey, values: OnboardingSlotValues, confirmed: ReadonlySet<string>): string {
  const def = getSlotDef(key)
  if (!def) return ''
  if (def.control !== 'numeric') return def.question
  const open = (numericGroupFor(key) as SlotKey[])
    .map(k => getSlotDef(k))
    .filter((d): d is NonNullable<typeof d> => !!d && d.control === 'numeric' && isSlotApplicable(d, values) && !confirmed.has(d.key))
  if (open.length <= 1) return def.question
  const names = open.map(d => d.askLabel ?? d.shortLabel.toLowerCase())
  return `What's your ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}?`
}

/**
 * PREGNANCY ANSWERS THE SEX QUESTION (his live test, 14 Nov 2026: "I told the app I'm pregnant and later it wanted to
 * know if I'm male or female"). True when she tapped "Pregnant" on the injuries card, or said she is pregnant in her
 * own words ("I'm pregnant", "I am 12 weeks pregnant", "currently pregnant"); never on "not pregnant" or a question
 * about pregnancy in general.
 */
export function saysPregnant(text: string): boolean {
  const t = text.replace(/[\u2018\u2019\u02BC]/g, "'")
  if (/\b(not|no longer|was|were|been|after|before)\b[^.?!]{0,12}\bpregnan/i.test(t)) return false
  // Her own present pregnancy, never someone else's ("we're pregnant" can be said by a partner, so it is not read).
  return /\b(i'?m|i am|am|currently)\b[^.?!]{0,24}\bpregnan/i.test(t)
    || /^\s*pregnant\b/i.test(t)
    || /\b\d{1,2} ?(weeks?|months?) (pregnant|into my pregnancy)\b/i.test(t)
}
export function pregnancyAnswered(values: { injuries?: unknown }): boolean {
  return Array.isArray(values.injuries) && values.injuries.includes('pregnancy')
}

