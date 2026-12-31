// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/offer-rules.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// EVERY OFFER PASSES ONE CHECKPOINT: STAGE 1 OF HIS PLAN (docs/plans/coach-reaches-everything.md, his "Build stage 1",
// 17 Nov 2026). The coach chooses which change to offer; this decides, from HIS words, whether that kind of change is
// one his message can license. "Im doing myay thai this evening" reached the sixteen-week rebuild; that kind of slip is
// what this stops, for every tool at once instead of one report at a time.
//
// Every tool the coach has carries a rule here (test:offer-rules fails on one without, so a new tool cannot ship
// unchecked):
//   standing  a lasting change. Not offered when his message is about ONE occasion and says nothing regular.
//   today     a change for one day. Not offered when he asked for it FROM NOW ON (that is a different change).
//   definite  something done on a day. Not offered off a hedge ("I might", "maybe"); his 15 Sep 2026 ruling.
//   kit       training with different kit for a while. Not offered when he asked to HOLD or PAUSE his training
//             (exam, 18 Nov 2026: "can you hold everything until I'm home?" got a fortnight of bodyweight sessions).
//   elsewhere a meal SOMEBODY ELSE cooks. Not offered when nothing he said names another cook or kitchen (exam run of
//             30 Nov 2026: "most weeknights I just do salmon with new potatoes" was set as a meal cooked for him).
//   triaged   an injury card. Not offered on a pain report until it has been triaged (his 15 Sep 2026 ruling): his
//             words say which kind (a niggle, or there a while), or he is answering the coach's three-way question;
//             and NEVER when he says sharp, one-sided or getting worse (a professional, nothing changes). AI testers,
//             4 Dec 2026: "my knee is aching on the step downs" went straight to an ease-off card.
//   trained   a rest day. Not offered for TODAY once he has logged working sets today (AI testers, 4 Dec 2026: "I can't
//             train today" got a rest-day card with 16 of 16 sets done, and with 9 of 17). Another date is untouched.
//   nogym     a session of a different KIND built from his usual gym kit (propose_session_kind_today only). Not offered
//             when his words say he has no gym today (noGymForKindCard: home, a hotel, travelling, no gym, can't make it to
//             the gym, no equipment), exactly as on main since H1 (18 Dec 2026). The coach's server (home-route.ts) and the
//             app send that call to the designed workout first; this is the backstop. THE APP NEVER MOVES SHORTEN, REBUILD
//             OR TRAIN TODAY (the lead's decision after four review rounds, H7, 19 Dec 2026): his ruling "B" is kept, the
//             COACH reads where he trains and picks the tool; an app-side reader of his words overrode it on about 25 of
//             55 fresh gym-day messages and cannot be made precise.
//   none      no words rule, with the reason: what checks it instead.
// A rule can be several. When one fails nothing is built: the coach answers what he said in its own words (his ruling
// 17 Nov 2026, "Coach answers"), the app's sentence below being the fallback.
//
// No imports: the coach's server reads a synced copy (scripts/sync-shared-code.mjs). The hedge list lives in
// definite-mention.ts (also synced); the caller passes its answer in.
// ---------------------------------------------------------------------------

export type WordsRule = 'standing' | 'today' | 'definite' | 'kit' | 'elsewhere' | 'triaged' | 'trained' | 'nogym'
export type OfferRule = { words: readonly WordsRule[] } | { none: string }

const S: OfferRule = { words: ['standing'] }
const T: OfferRule = { words: ['today'] }
const none = (why: string): OfferRule => ({ none: why })

/** Where an action lives, for the master list's readers (and the parity document's grouping). */
export type ActionFamily = 'meals' | 'exercise' | 'day' | 'plan' | 'logging' | 'memory' | 'shopping'

/**
 * THE MASTER LIST OF EVERYTHING THE COACH CAN DO: stage 4 of docs/plans/coach-reaches-everything.md (17 Nov 2026).
 * Each action is defined ONCE, here: its family, whether a screen control does the same (`screen`, held equal to
 * docs/coach-screen-parity.md), the card the app receives when it is an offer (`card`, absent for an instant save),
 * and the words rule every offer passes (stage 1). OFFER_RULES and CARD_KIND_TOOL below are DERIVED from it, and
 * test:coach-actions holds it equal to the coach's declared tools, its handlers, the cards it returns, the cards the
 * app handles and the parity document, so none of those can gain or lose an action without this list changing.
 * NOT DONE, by decision: the coach's tool DESCRIPTIONS (the words the model reads) are still written in chat-gemini;
 * generating them from here would move 58 long texts and needs an exam run to prove it changed nothing.
 */
export interface CoachAction {
  family: ActionFamily
  screen: 'screen' | 'exception'
  card?: string
  rule: OfferRule
}

export const COACH_ACTIONS: Record<string, CoachAction> = {
  propose_concurrent_activity: { family: 'plan', screen: 'screen', card: 'propose_concurrent_activity', rule: { words: ['standing', 'definite'] } },
  propose_schedule_change: { family: 'plan', screen: 'screen', card: 'propose_schedule_change', rule: S },
  propose_style_change: { family: 'plan', screen: 'screen', card: 'propose_style_change', rule: S },
  // A GOAL IS LASTING BY ITS NATURE (exam 17 Nov 2026: "start building muscle instead" read as a one-off because of
  // "instead", and the app refused the right card). No one-occasion reading applies to a change of goal.
  propose_goal_change: { family: 'plan', screen: 'screen', card: 'propose_goal_change', rule: none('a goal is lasting by nature; "instead" is not an occasion') },
  propose_session_length: { family: 'day', screen: 'screen', card: 'propose_session_length', rule: S },
  propose_running_goal: { family: 'plan', screen: 'screen', card: 'propose_running_goal', rule: S },
  propose_injury_as_lasting: { family: 'plan', screen: 'screen', card: 'propose_injury_as_lasting', rule: { words: ['standing', 'triaged'] } },
  propose_volume_change: { family: 'plan', screen: 'screen', card: 'propose_volume_change', rule: S },
  propose_kit_change: { family: 'plan', screen: 'screen', card: 'propose_kit_change', rule: S },
  ban_exercise: { family: 'exercise', screen: 'screen', card: 'propose_exercise_ban', rule: S },
  propose_session_shorten: { family: 'day', screen: 'screen', card: 'propose_session_shorten', rule: T },
  propose_session_kind_today: { family: 'day', screen: 'screen', card: 'propose_session_kind_today', rule: { words: ['today', 'nogym'] } },
  propose_session_rebuild: { family: 'day', screen: 'screen', card: 'propose_session_rebuild', rule: T },
  propose_rest_day: { family: 'day', screen: 'screen', card: 'propose_rest_day', rule: { words: ['today', 'trained'] } },
  propose_session_move: { family: 'day', screen: 'screen', card: 'propose_session_move', rule: T },
  propose_session_activity_swap: { family: 'day', screen: 'screen', card: 'propose_session_activity_swap', rule: { words: ['today', 'definite'] } },
  propose_cardio_session: { family: 'day', screen: 'screen', card: 'propose_cardio_session', rule: { words: ['definite'] } },
  propose_meal_swap: { family: 'meals', screen: 'screen', card: 'propose_meal_swap', rule: none('one meal on one day; the card names the day') },
  propose_meal_addition: { family: 'meals', screen: 'exception', card: 'propose_meal_addition', rule: none('asked-for meals only; a question gets the app-sized answer (answer-first)') },
  propose_custom_meal: { family: 'meals', screen: 'exception', card: 'propose_custom_meal', rule: none('a meal he describes; the builder costs and checks every line') },
  propose_meal_food_add: { family: 'meals', screen: 'screen', card: 'propose_meal_food_add', rule: none('one food in one meal; the food must be in the food list') },
  propose_meal_food_remove: { family: 'meals', screen: 'screen', card: 'propose_meal_food_remove', rule: none('one food he named; the builder finds it in the meal') },
  propose_meal_food_replace: { family: 'meals', screen: 'screen', card: 'propose_meal_food_replace', rule: none('one food he named; swaps are checked against his diet') },
  propose_meal_food_resize: { family: 'meals', screen: 'screen', card: 'propose_meal_food_resize', rule: none('one food he named; the builder finds it in the meal') },
  propose_meal_move: { family: 'meals', screen: 'screen', card: 'propose_meal_move', rule: none('two meals on one day; the card shows both sizes') },
  propose_meal_day_move: { family: 'meals', screen: 'screen', card: 'propose_meal_day_move', rule: none('two named days within the week; the trial shows every knock-on') },
  propose_meal_refit: { family: 'meals', screen: 'screen', card: 'propose_meal_refit', rule: none('offered off the app\'s own drift verdict, not his words') },
  propose_eating_out: { family: 'meals', screen: 'screen', card: 'propose_eating_out', rule: none('one meal on one day; the size is asked by the app') },
  propose_meal_rebalance: { family: 'meals', screen: 'screen', card: 'propose_meal_rebalance', rule: none('the app asks how much before the card') },
  propose_meal_top_up: { family: 'meals', screen: 'screen', card: 'propose_meal_top_up', rule: none('offered off the app\'s own short-pool verdict') },
  // A FAT-LOSS STEP (11 Dec 2026, the coaching rulebook's rank 10): offered off the app's own trend reading
  // (fat-loss-trend.ts), never his words alone; the coach's server refuses it on a health or eating-very-little turn.
  propose_fat_loss_change: { family: 'meals', screen: 'screen', card: 'propose_fat_loss_change', rule: none('offered off the app\'s own trend reading; refused on a health or eating-very-little turn (fat-loss-silence.ts)') },
  propose_plan_pause: { family: 'plan', screen: 'screen', card: 'propose_plan_pause', rule: none('a pause asked for or offered after a red flag; resume is one tap') },
  propose_plan_restart: { family: 'plan', screen: 'screen', card: 'propose_plan_restart', rule: none('offered only after a long break the app measured') },
  // "UPDATE MY PLAN TO THE LATEST VERSION" (his 11 Dec 2026 ruling; plan-update.ts): the app's version stamp and a trial of
  // the rebuild decide whether there is anything to offer; an up-to-date plan is said so and no card is built.
  propose_plan_update: { family: 'plan', screen: 'screen', card: 'propose_plan_update', rule: none('offered only off the app\'s own version stamp and a trial that shows a change; up to date says so and builds no card') },
  // SMARTER BLOCKS (his 15 Dec 2026 "Offer, one tap"; smart-blocks-controller.ts): the app's own reading of his block
  // and week decides what is offered (a repeat, a restart, a lighter week, shorter sessions), never his words alone.
  propose_block_decision: { family: 'plan', screen: 'screen', card: 'propose_block_decision', rule: none('offered only off the app\'s own reading of his block and week; nothing to offer says so and builds no card') },
  // THE READINESS CHECK-IN BY CHAT (his 15 Dec 2026 "When signs look off"; readiness-controller.ts): TODAY only, and
  // the APP reads how he feels from his own message and decides; a pain word builds nothing (the triage question).
  propose_readiness_lighter: { family: 'day', screen: 'screen', card: 'propose_readiness_lighter', rule: T },
  propose_exercise_swap: { family: 'exercise', screen: 'screen', card: 'propose_exercise_swap', rule: none('the card offers Just today or Whole block; he picks the scope') },
  propose_exercise_remove: { family: 'exercise', screen: 'screen', rule: none('the card offers Just today or Whole block; he picks the scope') },
  propose_exercise_add: { family: 'exercise', screen: 'screen', card: 'propose_exercise_add', rule: none('the card offers Just today or Whole block; he picks the scope') },
  // ONE EXERCISE'S SETS, REPS OR WEIGHT (advise, then allow, item 12, 28 Nov 2026): the screen's row menu does the same.
  propose_exercise_dose: { family: 'exercise', screen: 'screen', card: 'propose_exercise_dose', rule: none('the card offers Just today or Whole block; he picks the scope') },
  // ITEM 1 (28 Nov 2026): Builder D's four routes, each the screen's own controller or save, passed by App.
  propose_meals_elsewhere: { family: 'meals', screen: 'screen', card: 'propose_meals_elsewhere', rule: { words: ['standing', 'definite', 'elsewhere'] } },
  propose_freestyle_day: { family: 'meals', screen: 'screen', card: 'propose_freestyle_day', rule: { words: ['definite'] } },
  propose_cardio_days: { family: 'plan', screen: 'screen', card: 'propose_cardio_days', rule: { words: ['standing', 'definite'] } },
  // The training he enjoys (workout-types.ts, his 15 Dec 2026 ruling): a lasting change, and the app reads each type from
  // his own words (coach-routes/enjoyed-training.ts), so a type he never named is never added or taken away.
  propose_enjoyed_training: { family: 'plan', screen: 'screen', card: 'propose_enjoyed_training', rule: S },
  propose_macro_split: { family: 'meals', screen: 'screen', card: 'propose_macro_split', rule: { words: ['definite'] } },
  propose_profile_answer: { family: 'plan', screen: 'screen', card: 'propose_profile_answer', rule: S },
  propose_water_target: { family: 'meals', screen: 'screen', card: 'propose_water_target', rule: { words: ['definite'] } },
  propose_exercise_reorder: { family: 'exercise', screen: 'screen', rule: none('one day\'s order; a superset moves together') },
  propose_injury_adaptation: { family: 'plan', screen: 'screen', card: 'propose_injury_adaptation', rule: { words: ['triaged'] } },
  propose_injury_recovered: { family: 'plan', screen: 'screen', card: 'propose_injury_recovered', rule: none('ends a change he has; nothing new is added') },
  propose_equipment_adaptation: { family: 'plan', screen: 'screen', card: 'propose_equipment_adaptation', rule: { words: ['kit'] } },
  // A SESSION ON A REST DAY, TODAY ONLY (28 Nov 2026, his "Add a weight session just for today" and his ruling "the
  // app should be able to do whatever I ask it but give reasons or advise around it"): the rest day card's "Train
  // anyway", reached from the chat. Never off "from now on": a regular extra day is a change of training days.
  propose_train_today: { family: 'day', screen: 'screen', card: 'propose_train_today', rule: T },
  // HOW A LIFT FELT, TOLD IN THE CHAT (Builder D's route, wired 28 Nov 2026): the screen's Too easy / About right / Too
  // hard, on today's lift. Never off a maybe: a guess at how it felt is not his answer.
  propose_lift_effort: { family: 'logging', screen: 'screen', card: 'propose_lift_effort', rule: { words: ['definite'] } },
  // A WORKOUT OF HIS OWN (advise-then-allow fix 13, 28 Nov 2026): started now or saved for a day, through the screen's
  // own store. He names every exercise; the card lists them before Apply.
  propose_own_workout: { family: 'day', screen: 'screen', card: 'propose_own_workout', rule: none('only exercises he named or agreed to, or the app\'s own no-kit design (no-kit-session.ts); a day he names is the day it is for (workout-when.ts); the card lists every one, and the day, before Apply') },
  propose_missed_session: { family: 'day', screen: 'screen', card: 'propose_missed_session', rule: none('a past day only; offer-still-holds refuses a trained day') },
  // A LOGGED ACTIVITY TAKEN OFF ITS DAY (27 Nov 2026, his "I accidentally added a walk today. Remove it"): a log
  // already made, named on the card before Apply; the screen's Remove on the same row does the same.
  // A WHOLE LOGGED SESSION DELETED (his ruling 29 Nov 2026, "Delete, with Undo"): a log already made, so a past day is
  // fine (deleting a log is not an edit of the plan); never off a maybe. The card names the day and its sets first.
  propose_session_delete: { family: 'logging', screen: 'screen', card: 'propose_session_delete', rule: { words: ['definite'] } },
  propose_log_remove: { family: 'logging', screen: 'screen', card: 'propose_log_remove', rule: none('a log already made; what comes off is read from his words and today\'s log, and named on the card before Apply') },
  propose_set_delete: { family: 'logging', screen: 'screen', card: 'propose_set_delete', rule: none('a log already made; the set is read from his words and today\'s log, and named on the card before Apply') },
  propose_cardio_remove: { family: 'logging', screen: 'screen', card: 'propose_cardio_remove', rule: none('a log already made; the card names the log before Apply') },
  propose_circuit_log: { family: 'logging', screen: 'screen', card: 'propose_circuit_log', rule: none('built only from rounds, times and effort in his words (message-evidence)') },
  propose_circuit_score: { family: 'logging', screen: 'screen', card: 'propose_circuit_score', rule: none('the score is read by the app from his words (scoreSaid); only on a circuit the app designed for today') },
  propose_cardio_log: { family: 'logging', screen: 'screen', card: 'propose_cardio_log', rule: none('past-tense cardio in his words (message-evidence)') },
  log_workout_session: { family: 'logging', screen: 'screen', rule: none('a session he says he did; written with an Undo') },
  log_workout: { family: 'logging', screen: 'screen', rule: none('sets in his words; the exercise must be named or on today\'s log') },
  log_weight: { family: 'logging', screen: 'screen', card: 'propose_weigh_in', rule: none('a surprising weigh-in is asked about first (weigh-in-check)') },
  log_meal: { family: 'logging', screen: 'screen', card: 'propose_meal_log', rule: none('a food that cannot be counted is asked about before any card') },
  log_workout_set: { family: 'logging', screen: 'screen', rule: none('sets in his words; odd reps are asked about once') },
  move_logged_sets: { family: 'logging', screen: 'screen', rule: none('the sets come from today\'s own log; the exercise he did must be in his words') },
  record_fact: { family: 'memory', screen: 'screen', rule: none('his verbatim quote must be in his message') },
  record_goal: { family: 'memory', screen: 'screen', rule: none('his verbatim quote must be in his message') },
  record_context_fact: { family: 'memory', screen: 'screen', rule: none('his verbatim quote must be in his message') },
  set_display_name: { family: 'memory', screen: 'screen', rule: none('his verbatim quote must be in his message') },
  record_session_feel: { family: 'memory', screen: 'exception', rule: none('his verbatim quote must be in his message') },
  add_to_grocery_list: { family: 'shopping', screen: 'screen', rule: none('an instruction, not a statement (imperative classifier)') },
  add_day_to_grocery_list: { family: 'shopping', screen: 'screen', rule: none('an instruction, not a statement (imperative classifier)') },
  check_off_grocery_item: { family: 'shopping', screen: 'screen', rule: none('an instruction, not a statement (imperative classifier)') },
  remove_from_grocery_list: { family: 'shopping', screen: 'screen', rule: none('an instruction, not a statement (imperative classifier)') },
  log_water: { family: 'logging', screen: 'screen', rule: none('an amount in his words; Undo on the receipt') },
  log_steps: { family: 'logging', screen: 'screen', rule: none('always a card, confirmed by his tap') },
}

export const OFFER_RULES: Record<string, OfferRule> = Object.fromEntries(Object.entries(COACH_ACTIONS).map(([tool, a]) => [tool, a.rule]))

// ONE OCCASION, AND NOTHING REGULAR: "this evening", "tonight", "today", "tomorrow", "instead".
const ONE_OCCASION = /\b(?:tonight|tonite|today|tomorrow|later(?:\s+on)?|this\s+(?:morning|afternoon|evening|eve|weekend|week)|right\s+now|instead)\b/i
// Plural weekdays and parts of the day ("Tuesday evenings", "on Saturdays") are habits; so are frequency words, a
// start ("starting today") and a history ("for weeks", "keeps"): a lasting injury said with "it hurt again today".
const REGULAR = /\b(?:every|each|weekly|fortnightly|usually|normally|always|regularly|twice|three\s+times|(?:starting|from|as\s+of|beginning)\s+(?:today|tomorrow|now|this\s+week)|for\s+(?:weeks|months|years|ages|a\s+while|a\s+long\s+time)|on\s+and\s+off|keeps|ongoing|(?:once|twice|\d+|two|three|four)\s+(?:times\s+)?(?:a|per)\s+week|(?:mon|tues|wednes|thurs|fri|satur|sun)days|mornings|afternoons|evenings|nights)\b/i
// FROM NOW ON: a schedule, not a day. Narrower than REGULAR on purpose ("my knee always hurts" is not a schedule).
const FOR_GOOD = /\b(?:from\s+now\s+on|going\s+forward|for\s+good|permanently|from\s+next\s+week(?:\s+on)?|for\s+the\s+rest\s+of\s+(?:the|my)\s+(?:plan|block|programme|program)|every\s+(?:week|session|(?:mon|tues|wednes|thurs|fri|satur|sun)day)|each\s+week|(?:mon|tues|wednes|thurs|fri|satur|sun)days)\b/i

/** True when the message speaks of a single occasion and nothing regular. */
export function isOneOffMention(message: string | null | undefined): boolean {
  const text = String(message ?? '')
  return ONE_OCCASION.test(text) && !REGULAR.test(text)
}

/** True when the message asks for something from now on, rather than for one day. */
export function saysForGood(message: string | null | undefined): boolean {
  // "Fridays session", "Saturdays workout" is one day's session with its apostrophe left out, never every Friday (his own
  // typing, 31 Dec 2026).
  return FOR_GOOD.test(String(message ?? '').replace(/\b((?:mon|tues|wednes|thurs|fri|satur|sun)day)s(?=\s+(?:\w+\s+)?(?:session|workout|one|training|push|pull|legs?|squats?|lift|dinner|lunch|breakfast|meals?)\b)/gi, '$1'))
}

/**
 * WHETHER AN OFFER STILL NEEDS ITS "Just today / Whole block" CHOICE (17 Nov 2026, the chat review): "swap squats for
 * today" got both buttons, one of them a question he had already answered. When his own words settle the scope the
 * offer keeps the scope the tool chose and drops the choice; when they do not, he is asked. Only the two scopes a
 * change to his plan can have are read here; any other choice on a card is left alone.
 */
export function scopeChoiceNeeded(scope: string, message: string | null | undefined): boolean {
  if (scope === 'today' && isOneOffMention(message) && !saysForGood(message)) return false
  if (scope === 'permanent' && saysForGood(message)) return false
  return true
}

/**
 * HE ASKED FOR HIS TRAINING TO BE HELD, NOT CHANGED: "pause my plan", "hold everything until I'm home", "put my
 * training on hold", "stop my workouts for a bit". One reader for the coach's checkpoint and for the app's own pause
 * offer (the chat calls this directly), so the two cannot disagree about what a pause sounds like.
 */
export function asksToPause(message: string | null | undefined): boolean {
  const t = String(message ?? '').toLowerCase()
  if (/\b(don'?t|do not|never)\s+(pause|hold|stop|freeze)\b/.test(t)) return false
  return /\bpause\s+(my|the)\s+(plan|training|program(me)?|workouts?|sessions?)\b/.test(t)
    || /\b(put|have)\s+(my|the)\s+(plan|training)\s+on\s+(hold|pause)\b/.test(t)
    || /\b(take|need)\s+a\s+break\s+from\s+(my|the)\s+(plan|training)\b/.test(t)
    || /\b(hold|pause|freeze|stop)\s+(everything|it\s+all|all\s+of\s+it)\b/.test(t)
    || /\bput\s+(everything|it\s+all)\s+on\s+(hold|pause)\b/.test(t)
    || /\b(hold|freeze|suspend)\s+(my|the)\s+(plan|training|program(me)?|workouts?|sessions?)\b/.test(t)
    || /\bstop\s+(my|the)\s+(plan|training|program(me)?|workouts)\s+(for|until|till|while)\b/.test(t)
}

/**
 * DOES HE SAY WHAT HE'LL TRAIN WITH (or that he'll train at all)? Builder C's exam run of 28 Nov 2026: "I'm in Lisbon
 * with work all of next week" got a kit-change card. Being away is not a kit change until he says what he'll have.
 *
 * ADVISE, THEN ALLOW (the lead's review, 29 Nov 2026): this blocks ONLY when NOTHING he said in the exchange names kit
 * or training. His own words this turn count whatever they start with ("Sure, just dumbbells"), and so do his last few
 * turns ("6 days" after he named the hotel gym), because the coach calls the tool once it knows kit AND days. A bare yes
 * counts when the coach's last turn was a kit offer (kit named, no pause beside it).
 */
export function namesKit(message: string | null | undefined, priorCoach?: string | null, recentUser: readonly (string | null | undefined)[] = []): boolean {
  const t = (message ?? '').toLowerCase()
  // His words THIS turn: any kit or training word. His EARLIER turns (already cut to this exchange by
  // exchangeUserTurns): kit-specific words only, never "train", "workout" or "none" on their own (the lead's re-review).
  if (kitWords(t) || recentUser.some(u => kitSpecific((u ?? '').toLowerCase()))) return true
  if (/^\s*(yes|yeah|yep|yup|sure|ok|okay|please|do it|go on|go for it|sounds good|that works)\b/.test(t)) {
    const asked = (priorCoach ?? '').toLowerCase()
    return kitSpecific(asked) && !/\b(pause|hold)\b/.test(asked)
  }
  return false
}

function kitWords(t: string): boolean {
  return kitSpecific(t) || /\b(kit|equipment|mat|nothing( at all)?|none|room|set-?up|garage|garden|park|train(ing)?|work ?outs?|exercise)\b/.test(t)
}

/** Words that name kit and nothing else (gym, dumbbells, a TRX, the hotel room, nothing at all). */
function kitSpecific(t: string): boolean {
  return /\b(gym|weights?|dumbbells?|kettlebells?|barbells?|bands?|bench|machines?|cables?|pull-?up bar|bodyweight|body weight|trx|suspension|skipping rope|jump rope|hotel room|nothing at all|no equipment|no weights|(?:home|garage) (?:gym|set-?up))\b/.test(t)
}

/**
 * NO GYM TODAY, IN HIS WORDS: A STATEMENT THAT THIS SESSION IS NOT AT A GYM (the lead's second review, 19 Dec 2026,
 * "when in doubt, keep the gym tool": a wrongly kept gym tool is today's behaviour, a wrongly designed bodyweight workout
 * throws away his plan and progression). Counted: a present place with no gym ("I'm at home today", "in a hotel room",
 * "training at home", "a home workout"), "no gym today", "can't get to / make the gym today", "skipping the gym", "no
 * equipment" or "no kit". Never counted: time pressure ("can't stay at the gym long", "I won't be at the gym till 7",
 * "not going to the gym for long"), being at a gym ("at the gym", "back at the gym", "the hotel gym", "my home gym"),
 * "at home" attached to a thing ("left my belt at home", "dumbbells at home"), "working from home", a trip that is over
 * or still to come, and busy kit ("the rack's taken"), which is checked FIRST. One reader for the offer check, the
 * coach's server route and the app.
 */
const NOT_LONG = String.raw`(?!\s+(?:for\s+(?:very\s+)?(?:long|ages|a\s+while)|long|till|until|before|in\s+time|by\s|after|later))`
const CANT_GO = new RegExp(String.raw`\b(?:can'?t|cannot|can\s+not|couldn'?t|won'?t|unable\s+to|not\s+able\s+to|not\s+going\s+to|not\s+gonna)\s+(?:be\s+able\s+to\s+)?(?:get|make\s+it|make|go|get\s+down|get\s+over|go\s+down|get\s+out)\s+(?:to\s+)?(?:the\s+|my\s+)?gym\b${NOT_LONG}|\b(?:not|n't)\s+going\s+to\s+(?:the\s+|my\s+)?gym\b${NOT_LONG}|\b(?:don'?t|do\s+not|won'?t|haven'?t\s+got|not\s+got|no)\s+(?:have\s+)?time\s+to\s+(?:go\s+to|get\s+to|make\s+it\s+to|hit)\s+(?:the\s+|my\s+)?gym\b${NOT_LONG}|\bskip(?:ping)?\s+the\s+gym\b|\bno\s+gym\b(?!\s+(?:bag|shoes|kit|clothes|towel|buddy|partner|for\s+long)\b)|\bwithout\s+(?:a\s+|the\s+)?gym\b|\bgym(?:'s|\s+is|\s+was)\s+(?:closed|shut)\b|\b(?:no|without(?:\s+any)?)\s+(?:equipment|kit)\b`)
/** He is at a gym, or going to one: kept on the gym tool. "the gym" as the subject ("the gym is packed") counts. */
const GYM_HERE = /\b(?:at|in)\s+(?:the|my|our|this|a)\s+gym\b|\bthe\s+gym\s+(?:is|was|'s|closes|opens|only|has|shuts)\b|\bgym'?s\s+(?:rammed|packed|busy|heaving|full)\b|\b(?:home|hotel|garage|work|office|apartment|building'?s?)\s+gym\b|\bhotel'?s\s+gym\b|\bhotel\b[^.?!]{0,30}\b(?:has|with|have|got)\s+(?:a\s+|its\s+own\s+)?gym\b/
const HOME_ME = /\b(?:i'?m|i\s+am|im|i'?ll\s+be|i\s+will\s+be|stuck|staying|stay|train(?:ing)?|work(?:ing)?\s+out|exercis(?:e|ing))\s+(?:\w+\s+){0,2}?at\s+home\b|(?:^|[,.;!?]\s*)(?:at\s+)?home\s+(?:today|tonight|this\s+(?:morning|afternoon|evening|week))\b/
const HOME_WORKOUT = /\bhome\s+(?:workout|session|circuit|training)s?\b/
const HOTEL = /\b(?:in|at)\s+(?:a|the|my|our)\s+hotel\b|\bhotel\s+room\b/
const TRAVELLING = /\b(?:i'?m|i\s+am|im)\s+(?:\w+\s+)?travel(?:l)?ing\b(?!\s+(?:tomorrow|next|later|on\s+\w+day|at\s+the\s+weekend|this\s+weekend|after|from\s+tomorrow))|(?:^|[,.;!?]\s*)travel(?:l)?ing\s+(?:today|this\s+week|for\s+work)\b/
const PAST_CLAUSE = /\b(?:did|done|had|finished|was|were|yesterday|last\s+(?:night|week))\b/
export function saysNoGym(message: string | null | undefined): boolean {
  const t = clean(message)
  const k = kitSaid(t)
  if (k && k.busy.length > 0) return false
  if (CANT_GO.test(t)) return true
  if (GYM_HERE.test(t)) return false
  if (/\b(?:no|without(?:\s+any)?)\s+weights\b/.test(t)) return true
  if (HOME_ME.test(t) || HOTEL.test(t) || TRAVELLING.test(t)) return true
  // "a home workout" he asks for, never one he did ("did a home workout yesterday").
  return t.split(/[,.;!?]/).some(c => HOME_WORKOUT.test(c) && !PAST_CLAUSE.test(c))
}
function clean(message: string | null | undefined): string {
  return String(message ?? '').toLowerCase().replace(/[‘’]/g, "'")
}
/** He is at a gym (or going to one), in words the no-gym reader does not overturn. */
function gymHere(t: string): boolean {
  return GYM_HERE.test(t) && !CANT_GO.test(t)
}

/**
 * NO GYM TODAY, FOR THE KIND CARD ONLY: main's reader since H1 (his live report, 18 Dec 2026), KEPT EXACTLY AS MAIN HAS
 * IT (the lead's decision, H7, 19 Dec 2026: "add NOTHING to it"; test:designer-routing holds it equal to a frozen copy of
 * main's text over every corpus message). Whole words and phrases only: "at home", "a home workout", "hotel",
 * "travelling", "no gym", "can't make it to the gym", "no equipment", "no kit". A gym where he is ("my home gym", "the
 * hotel gym", "garage gym") is kit, not the lack of it, so it does not count unless he also says he has nothing. Read
 * ONLY to move a propose_session_kind_today card; the designer's own reading of his words is saysNoGym above.
 */
export function noGymForKindCard(message: string | null | undefined): boolean {
  const t = String(message ?? '').toLowerCase().replace(/[‘’]/g, "'")
  const nothing = /\b(?:no|without(?:\s+any)?)\s+(?:equipment|kit|weights)\b|\bno\s+gym\b|\bwithout\s+(?:a\s+|the\s+)?gym\b/.test(t)
  if (nothing) return true
  if (/\b(?:can'?t|cannot|can\s+not|couldn'?t|won'?t|unable\s+to|not\s+able\s+to|not\s+going\s+to)(?!\s+wait\b)\s+(?:\w+\s+){0,4}?(?:the\s+)?gym\b/.test(t)) return true
  if (/\b(?:home|hotel|garage)\s+gym\b/.test(t)) return false
  return /\b(?:at|from)\s+home\b|\bhome\s+(?:workout|session|training|circuit)s?\b|\bhotel\b|\btravel(?:l)?ing\b/.test(t)
}

/**
 * HE IS TRAINING AT HOME, in his words ("at home", "from home", "home workout", "in the garage"), never a hotel or
 * travelling. For the designer only (H7, 19 Dec 2026): a trainee whose own kit is at home (Profile: home gym, minimalist
 * or bodyweight) training at home has that kit, so "at home" is not "no kit" for him (workout-designer.ts homeKitHolds).
 */
export function saysAtHome(message: string | null | undefined): boolean {
  const t = clean(message)
  if (/\bhotel\b|\btravel(?:l)?ing\b|\b(?:away|abroad)\b/.test(t)) return false
  return /\b(?:at|from)\s+home\b|\bhome\s+(?:workout|session|circuit|training)s?\b|\b(?:in|from)\s+(?:the|my)\s+(?:garage|living\s+room|spare\s+room|garden|back\s+garden|house)\b/.test(t)
}

/**
 * THE MINUTES HE SAID HE HAS ("30min", "a 30-minute workout", "20 mins", "half an hour", "an hour"), or null. A time
 * he names is a ceiling the card never goes over (his live report, 18 Dec 2026: asked for 30, shown "About 39 minutes").
 * THE TOTAL, NEVER A PART OF IT (the lead's review, 18 Dec 2026): "4 x 5 min rounds" is a round's length, "1 min rest"
 * a rest, so neither is the workout's time; "1 min rest, 30 min total" is 30. A number marked "total" wins; else the
 * first that is not a part.
 */
export function minutesSaid(message: string | null | undefined): number | null {
  return minutesStated(message) ?? bareMinutes(String(message ?? '').toLowerCase())
}

/** The minutes he said WITH a unit ("30 min", "half an hour", "an hour"): minutesSaid without the bare-number reading. */
export function minutesStated(message: string | null | undefined): number | null {
  const t = String(message ?? '').toLowerCase()
  const re = /\b(\d{1,3})\s*-?\s*(?:minutes?|mins?|min)\b/g
  const whole: { n: number; total: boolean }[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 6), m.index)
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 14)
    // A part: "4 x 5 min", "5 min rounds", "1 min rest", "2 min on", "5 min each", "5 min per round", "every 2 min".
    if (/(?:\d\s*[x×]|\bx|×)\s*$/.test(before) || /^\s*(?:rounds?|intervals?|blocks?|rest|off|on|work|each|per|of\s+rest|breaks?|recovery|warm)\b/.test(after) || /\bevery\s*$/.test(before)) continue
    whole.push({ n: Number(m[1]), total: /^\s*(?:total|in\s+total|all\s+in|overall)\b/.test(after) })
  }
  const pick = whole.find(w => w.total) ?? whole[0]
  // UNDER 5 IS STILL HIS NUMBER (the lead's second review, L4: "4 mins" fell to his usual 45-60): the designer makes 5,
  // its shortest, and says so.
  if (pick) return pick.n >= 1 && pick.n <= 240 ? pick.n : null
  if (/\bhalf\s+(?:an\s+)?hour\b/.test(t)) return 30
  if (/\b(?:quarter\s+of\s+an\s+hour)\b/.test(t)) return 15
  const h = /\b(an|one|1|2|two)\s*(?:hours?|hrs?|h)\b/.exec(t)
  if (h) return h[1] === '2' || h[1] === 'two' ? 120 : 60
  return null
}

/**
 * A BARE NUMBER AFTER "to", "cut" OR "shorten" IS MINUTES when no other unit is near (H7, 19 Dec 2026: "cut it to 30"
 * fell to his usual 45-60): "cut it to 30", "shorten to 40", "keep it to 25 today". Never a number with its own unit
 * ("to 3 exercises", "to 8 reps", "to 20kg", "to 30s"), a clock time ("from 6 to 7", "to 7pm", "to 7.30"), or one
 * outside 5-240.
 */
function bareMinutes(t: string): number | null {
  const re = /\b(?:to|cut|shorten)\s+(?:about\s+|around\s+|roughly\s+|just\s+|only\s+|like\s+)?(\d{1,3})\b/g
  let m: RegExpExecArray | null
  while ((m = re.exec(t))) {
    const after = t.slice(m.index + m[0].length)
    const before = t.slice(Math.max(0, m.index - 12), m.index)
    // A clock time: "from 6 to 7", "6 to 7", "to 7pm", "to 7.30", "to 7:30".
    if (/(?:\bfrom\s+)?\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?\s*$/.test(before) || /^\s*(?:am|pm|[:.]\d|o'?clock)/.test(after)) continue
    // Its own unit straight after (a word that is not a filler, a %, an x, "-ish" is fine).
    const next = /^\s*([a-z%×]+)/.exec(after)?.[1] ?? null
    if (next && !/^(?:today|tonight|then|now|please|pls|instead|max|maximum|tops|this|if|and|or|but|for|so|thanks|cheers|ish|at|on|in|mate|yeah|cheers|thx|ta)$/.test(next)) continue
    const n = Number(m[1])
    if (n >= 5 && n <= 240) return n
  }
  return null
}

/** One piece of kit he named, for this workout only (never written to Profile's kit list). */
export type KitPiece = 'dumbbells' | 'kettlebell' | 'bands' | 'rope' | 'barbell' | 'rack' | 'bench' | 'pullup_bar'
  | 'elliptical' | 'assault_bike' | 'treadmill' | 'rower' | 'bike'
export interface KitSaid {
  pieces: KitPiece[]
  /** A fixed weight he named ("10 kg dumbbells", "a 16kg kettlebell"), by piece. */
  kg: Partial<Record<'dumbbells' | 'kettlebell', number>>
  /** He said he has no weights or no equipment (a rope or a band he names still counts). */
  none: boolean
  /** Kit he named as busy or taken ("the rack is taken"): he is at a gym, and it is not a piece of this workout. */
  busy: KitPiece[]
}
const KIT_WORDS: [KitPiece, RegExp][] = [
  ['dumbbells', /\bdumb-?bells?\b|\bdbs?\b/g],
  ['kettlebell', /\bkettle-?bells?\b|\bkbs?\b/g],
  // Never a music band ("band practice", "in a band", "my band's gig").
  ['bands', /(?<!\bin\s+a\s)(?<!\bmy\s)(?<!\bthe\s)\b(?:(?:resistance|loop|mini|exercise|long|pull-?up)\s+)?bands?\b(?!\s+(?:practice|rehearsal|gigs?|members?|night|camp|name)\b)|\b(?:resistance|loop|mini|exercise)\s+bands?\b|\b(?:my|the)\s+(?:resistance\s+)?bands\b(?!\s+(?:practice|rehearsal|gigs?))/g],
  ['rope', /\b(?:skipping|jump|speed)\s+ropes?\b/g],
  ['barbell', /\bbarbells?\b|\bolympic\s+bar\b/g],
  ['rack', /\b(?:squat\s+|power\s+)?rack\b|\bsquat\s+stands?\b/g],
  // A BENCH HE HAS, never the lift (the lead's second review, 19 Dec 2026): "a bench", "my bench", "the bench is taken";
  // "bench and rows", "time for bench", "bench press", "bench day" are the lift.
  ['bench', /(?<=\b(?:a|an|my|the|adjustable|flat|incline|weight|weights)\s)bench\b(?!\s+(?:press(?:ing)?|day|session|workout|pr|max|numbers?)\b)/g],
  ['pullup_bar', /\bpull-?\s?up\s+bar\b|\bchin-?\s?up\s+bar\b/g],
  ['elliptical', /\belliptical\b|\bcross-?trainer\b/g],
  ['assault_bike', /\b(?:assault|air|echo|fan)\s+bikes?\b/g],
  ['treadmill', /\btreadmills?\b/g],
  ['rower', /\brow(?:ing)?\s+machines?\b|\browers?\b|\bergs?\b/g],
  ['bike', /\b(?:exercise|stationary|spin|static)\s+bikes?\b|\bwatt\s?bikes?\b/g],
]
/**
 * HIS WORDS, CLAUSE BY CLAUSE (the lead's review, 18 Dec 2026: a 14-character look-back missed "I don't have any
 * dumbbells", "no dumbbells or kettlebells, just bodyweight", "haven't got", "left my ... at home"). A clause ends at a
 * comma, full stop, semicolon or dash, or at "but", "just", "only", "except", "though", "so" or "and I". A piece in a
 * clause that says he lacks it, before it, is left out; a piece the clause calls busy or taken, after it, is busy.
 */
function kitClauses(t: string): string[] {
  return t.split(/[,;:!?()]|(?<!\d)\.|\.(?!\d)|\s[-–—]\s|\b(?:but|just|only|except|though|although|however|so|and\s+i(?:'ve|'m|\s+have|\s+can)?)\b/)
}
/**
 * A NEGATION GOVERNS ITS OWN OBJECT, never the whole clause (the lead's second review, 19 Dec 2026: "no gym today got 10kg
 * dumbbells at home" lost the dumbbells): "no X", "without (any) X", "don't have (any) X", "haven't got X", "didn't bring
 * X", "left my X", "forgot my X", with only small words between ("no real dumbbells", "left my 10kg kettlebell"); and a
 * list it heads ("no dumbbells or kettlebells").
 */
const LACKS_HEAD = /(?:\bno|\bwithout(?:\s+any)?|\b(?:don'?t|do\s+not|doesn'?t|does\s+not)\s+(?:have|own|need)(?:\s+any)?|\b(?:haven'?t|have\s+not|hasn'?t|has\s+not)\s+(?:got)?(?:\s+any)?|\b(?:didn'?t|did\s+not)\s+(?:bring|pack)(?:\s+any)?|\bnot\s+got(?:\s+any)?|\bleft(?:\s+all)?|\bforgot(?:ten)?|\bnever\s+(?:had|have|got)(?:\s+any)?|\black(?:ing)?(?:\s+(?:a|any))?|\bminus|\bno\s+access\s+to(?:\s+(?:a|any))?)\s*$/
const SMALL_WORDS = /(?:\s*\b(?:any|my|the|a|an|some|real|proper|heavy|light|adjustable|free|other|pair\s+of|set\s+of|\d{1,3}(?:\.\d{1,2})?\s*-?\s*(?:kg|kgs))\b)*\s*$/
function lacksRightBefore(before: string): boolean {
  return LACKS_HEAD.test(before.replace(SMALL_WORDS, ''))
}
// BUSY IS TIED TO ITS OWN PIECE (the lead's second review, L5): straight after it ("the rack's taken", "barbells are all
// taken", "the bench is being used"), never a later piece's ("dumbbells and the rack is taken" keeps the dumbbells).
const BUSY = /^(?:'s|'re|\s+(?:is|are|was|were)(?:\s+(?:all|both|currently|being|still))*|\s+(?:all|both)(?:\s+(?:are|is))?)?\s*(?:taken|busy|in\s+use|being\s+used|occupied|broken|out\s+of\s+order|full|unavailable|gone|hogged)\b/
const EXERCISE_AFTER = /^\s+(?:(?:bench|chest|shoulder|overhead|floor|single[- ]arm|one[- ]arm|bent[- ]over|split|front|back|sumo|romanian|goblet|reverse|lateral|front|upright|hammer|bicep|tricep|biceps|triceps)\s+)*(?:rows?|curls?|press(?:es)?|squats?|swings?|deadlifts?|dls?|rdls?|lunges?|snatch(?:es)?|cleans?|fl(?:y|ies|yes|ys)|raises?|pull[- ]?aparts?|thrusters?|extensions?|kickbacks?|shrugs?|hip\s+thrusts?|pullovers?|walks?|carr(?:y|ies)|get[- ]?ups?|windmills?|halos?|dips?|step[- ]?ups?|pull[- ]?downs?|face[- ]?pulls?|bench)\b/
/**
 * THE KIT HE NAMED FOR THIS WORKOUT, or null when he named none (the designer then uses his Profile kit). "No weights
 * but I've got a skipping rope" keeps the rope; "10kg dumbbells and bands at home" keeps both and the 10 kg. A piece
 * named only to say he lacks it ("no dumbbells", "I don't have any dumbbells") is left out, and one named as busy
 * ("the rack is taken") is not his kit for a workout: he is at a gym.
 */
export function kitSaid(message: string | null | undefined): KitSaid | null {
  const t = String(message ?? '').toLowerCase().replace(/[‘’]/g, "'")
  const none = /\b(?:no|without(?:\s+any)?)\s+(?:equipment|kit|weights)\b|\bnothing\s+(?:at\s+all|here|with\s+me)\b|\bbody\s?weight\s+only\b|\bonly\s+(?:my\s+)?body\s?weight\b|\bjust\s+(?:my\s+)?body\s?weight\b|\b(?:a\s+|an\s+)?body\s?weight\s+(?:only\s+)?(?:circuits?|workouts?|sessions?|hiit|intervals?|tabatas?|routines?|amraps?|e2?moms?)\b|\bno[\s-]+equipment\s+(?:circuits?|workouts?|sessions?)\b|\b(?:don'?t|do\s+not|haven'?t)\s+(?:have|got)\s+any\s+(?:equipment|kit|weights)\b/.test(t)
  const pieces: KitPiece[] = []
  const busy: KitPiece[] = []
  const kg: KitSaid['kg'] = {}
  for (const clause of kitClauses(t)) {
    // Every piece in the clause, in the order he said them, so a negation can carry along a list ("no X or Y").
    const found: { piece: KitPiece; m: RegExpExecArray }[] = []
    for (const [piece, re] of KIT_WORDS) {
      re.lastIndex = 0
      let m: RegExpExecArray | null
      while ((m = re.exec(clause))) found.push({ piece, m })
    }
    found.sort((x, y) => x.m.index - y.m.index)
    let lastNegatedEnd = -1
    for (const { piece, m } of found) {
      {
        const before = clause.slice(0, m.index)
        const listed = lastNegatedEnd >= 0 && /^\s*(?:,|\/|\bor\b|\bnor\b)\s*$/.test(clause.slice(lastNegatedEnd, m.index).replace(SMALL_WORDS, ''))
        if (lacksRightBefore(before) || listed) { lastNegatedEnd = m.index + m[0].length; continue }
        lastNegatedEnd = -1
        if (BUSY.test(clause.slice(m.index + m[0].length))) { if (!busy.includes(piece)) busy.push(piece); continue }
        // AN EXERCISE'S NAME IS NOT KIT (H6, the lead's third review N6): "barbell rows", "kettlebell swings", "band
        // pull-aparts" name a move in his list, never the kit of the place he is in.
        if (EXERCISE_AFTER.test(clause.slice(m.index + m[0].length))) continue
        // An assault bike is not an exercise bike, and an air bike's word "bike" must not add a second piece.
        if (piece === 'bike' && pieces.includes('assault_bike')) continue
        if (!pieces.includes(piece)) pieces.push(piece)
        if ((piece === 'dumbbells' || piece === 'kettlebell') && kg[piece] == null) {
          // THE NUMBER AS A WHOLE NUMBER (the lead's review: "10 kg adjustable dumbbells" read as 0, "12.5 kg" as 5): a
          // weight right before the piece, with at most two words between ("10 kg adjustable dumbbells", "a pair of 12.5kg").
          const w = /(?:^|[^\d.])(\d{1,3}(?:\.\d{1,2})?)\s*-?\s*(?:kg|kgs|kilos?|kilograms?)\b(?:\s+[a-z'-]+){0,2}\s*$/.exec(clause.slice(0, m.index))
          if (w) { const n = Number(w[1]); if (n > 0 && n <= 100) kg[piece] = n }
        }
      }
    }
  }
  if (pieces.length === 0 && !none && busy.length === 0) return null
  return { pieces, kg, none, busy }
}

/**
 * HE SAYS THIS IS ALL HE HAS ("I only have 10kg dumbbells", "all I've got is a kettlebell", "just a skipping rope"):
 * one of the three ways his words ask the app to design. The kit word is TIED to "only / just / all I've got" (the lead's
 * second review, 19 Dec 2026): "I only have time for bench and rows" and "only 30 mins" are time, never kit, and a bench
 * is kit only as a thing he has ("a bench", "my bench"), never the lift.
 */
const KIT_NOUN = String.raw`(?:dumb-?bells?|dbs|kettle-?bells?|kbs?|(?:resistance\s+|loop\s+|mini\s+|exercise\s+)?bands?|(?:skipping|jump|speed)\s+ropes?|barbells?|pull-?\s?up\s+bar|(?:a|an|my)\s+(?:adjustable\s+|flat\s+|weight\s+)?bench)`
const KIT_DET = String.raw`(?:(?:a|an|my|some|one|two|a\s+pair\s+of|a\s+set\s+of|pair\s+of|set\s+of|these|light|heavy|adjustable|\d{1,3}(?:\.\d{1,2})?\s*-?\s*(?:kg|kgs|kilos?|lb|lbs))\s+)*`
const KIT_ONLY = new RegExp(String.raw`\b(?:(?:i\s+)?(?:only|just)\s+(?:have|got|has|brought|packed|own)(?:\s+got)?|(?:i'?ve|i\s+have)\s+(?:only|just)\s+(?:got|brought|packed)|all\s+(?:i'?ve|i\s+have|i)\s+(?:got|have|brought)\s+(?:here\s+)?(?:is|are)|nothing\s+but|with\s+only|only|just)\s+${KIT_DET}${KIT_NOUN}`)
export function saysKitOnly(message: string | null | undefined): boolean {
  const t = clean(message)
  const k = kitSaid(t)
  if (!k || k.pieces.length === 0) return false
  return KIT_ONLY.test(t)
}

/** The SHAPE he asked for: a circuit with stations, intervals, or none said. */
export interface FormatSaid {
  format: 'circuit' | 'intervals' | 'amrap' | 'emom' | 'fortime' | null
  stations: number | null; rounds: number | null; work: number | null; rest: number | null
  /** AN AMRAP'S OR EMOM'S MINUTES, OR A FOR TIME CAP, said with the format ("20-minute AMRAP", "EMOM 12", "20-minute
   *  cap"): the block itself, the warm-up on top (circuit scoring, 19 Dec 2026). Absent: his minutes are the ceiling. */
  blockMinutes?: number | null
}
const NUMBER_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }
const NUM = String.raw`(?:\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)`
/** THE SCORED SHAPES (circuit scoring, 19 Dec 2026): AMRAP, EMOM, "for time" (only as a workout's shape, never "pressed for time"). */
const SCORED_WORD = String.raw`(?:amraps?|e2?moms?|every\s+minute\s+on\s+the\s+minute|as\s+many\s+rounds(?:\s+as\s+(?:possible|you\s+can|i\s+can))?|${NUM}\s+rounds?\s+for[\s-]+time|for[\s-]+time\s+(?:workout|circuit|session|wod))`
const FORMAT_WORD = String.raw`(?:circuits?|intervals?|hiit|tabatas?|${SCORED_WORD}|${NUM}[\s-]*stations?(?:\s+circuit)?)(?!\s+(?:class(?:es)?|training\s+class(?:es)?|session\s+at\s+the\s+gym)\b)`
/** Words that ask: a request, never a mention ("skip the intervals", "I did circuit training", "my HIIT class"). */
const ASK = String.raw`(?:give\s+me|gimme|build(?:\s+me)?|make(?:\s+me)?|design(?:\s+me)?|write(?:\s+me)?|plan\s+me|set\s+me\s+up(?:\s+with)?|put\s+together|create|do\s+me|(?:can|could|may)\s+(?:i|we)\s+(?:have|do|get|try)|(?:can|could|would|will)\s+you\s+(?:give|make|build|design|set|write|do|put|create|plan)(?:\s+me|\s+up)?|let'?s\s+do|let\s+me\s+do|i'?ll\s+do|shall\s+we\s+do|i\s+(?:want|need|fancy)(?:\s+to\s+do)?|i'?d\s+(?:like|love)(?:\s+to\s+do)?|how\s+about|what\s+about|up\s+for)`
const BETWEEN = String.raw`(?:\s+(?!(?:skip|skipping|drop|dropping|remove|cut|without|after|before|than|instead|did|done|had|class)\b)[\w'-]+){0,6}?`
const ASKED = new RegExp(String.raw`\b${ASK}\b${BETWEEN}\s+${FORMAT_WORD}`)
const NOUN_ASK = new RegExp(String.raw`^\s*(?:ok(?:ay)?\s+|right\s+|so\s+|actually\s+)?(?:(?:a|an|some|quick)\s+(?:[\w'-]+\s+){0,4}?|\d{1,3}\s*-?\s*(?:minutes?|mins?)\s+(?:of\s+)?(?:[\w'-]+\s+){0,2}?)${FORMAT_WORD}`)
/** He ASKS for a circuit, stations, intervals, HIIT or a tabata, in this clause; never a mention. */
const OPENS_WITH = new RegExp(String.raw`^\s*${FORMAT_WORD}(?:\s+\d{1,2}(?:\s*(?:mins?|minutes?))?)?\s+(?:with|of|for|using|please|at\s+home|in\b)`)
/** The message is the format alone, maybe with its minutes ("AMRAP 20", "emom 12 please"). */
const SCORED_ALONE = /^\s*(?:amraps?|e2?moms?)\s*(?:\d{1,2}\s*(?:mins?|minutes?)?)?\s*(?:please|pls)?\s*$/
function formatAsked(t: string): boolean {
  const clauses = t.split(/[,.;!?]|\s[-–—]\s/)
  // The message itself is the request when it opens with the shape ("circuit with the elliptical, ...").
  if (!PAST_CLAUSE.test(clauses[0] ?? '') && (OPENS_WITH.test(clauses[0] ?? '') || SCORED_ALONE.test(clauses[0] ?? ''))) return true
  return clauses.some(c => !PAST_CLAUSE.test(c) && (ASKED.test(c) || NOUN_ASK.test(c)))
}
/**
 * THE SHAPE HE ASKED FOR (the lead's second review, 19 Dec 2026): a circuit, stations or intervals count only when he
 * ASKS for one ("give me / build / make / design / can I have / let's do a circuit, HIIT, intervals or a tabata", or the
 * request itself, "a 30-minute circuit"). A mention is not an ask: "skip the intervals at the end", "I've got a HIIT
 * class tonight", "I did circuit training yesterday". Numbers are read only from an ask, and only as the shape's own
 * ("5 stations", "3 rounds", "45s on", "20 on 10 off"), never from an unrelated number.
 */
export function formatSaid(message: string | null | undefined): FormatSaid {
  const t = clean(message)
  if (!formatAsked(t)) return { format: null, stations: null, rounds: null, work: null, rest: null }
  const num = (re: RegExp) => { const m = re.exec(t); return m ? (NUMBER_WORDS[m[1]] ?? Number(m[1])) : null }
  const stations = num(/\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\s*(?:-\s*)?stations?\b/)
  const rounds = num(/\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\s*(?:rounds?|circuits?\s+through|times\s+through)\b/)
  // "45s on", "40 seconds work", "20 on 10 off"; a rest in seconds or minutes ("15s off", "1 min rest").
  const pair = /\b(\d{2,3})\s*(?:s|secs?|seconds?)?\s+on\s*[,/]?\s*(\d{1,3})\s*(?:s|secs?|seconds?)?\s+off\b/.exec(t)
  const work = pair ? Number(pair[1]) : num(/\b(\d{2,3})\s*(?:s|secs?|seconds?)\s*(?:on|work)\b/)
  const restSec = pair ? Number(pair[2]) : num(/\b(\d{1,3})\s*(?:s|secs?|seconds?)\s*(?:off|rest)\b/)
  const restMin = /\b(\d)\s*(?:mins?|minutes?)\s*(?:off|rest)\b/.exec(t)
  const rest = restSec ?? (restMin ? Number(restMin[1]) * 60 : null)
  const tabata = /\btabatas?\b/.test(t)
  // THE SCORED SHAPES FIRST (circuit scoring): "an AMRAP circuit" is an AMRAP.
  const scored = /\bamraps?\b|\bas\s+many\s+rounds\b/.test(t) ? 'amrap' as const
    : /\be2?moms?\b|\bevery\s+minute\s+on\s+the\s+minute\b/.test(t) ? 'emom' as const
      : /\bfor[\s-]+time\b/.test(t) ? 'fortime' as const : null
  const format = scored ?? (/\bcircuits?\b|\bstations?\b/.test(t) ? 'circuit' : 'intervals')
  const clean2 = {
    stations: stations && stations >= 2 && stations <= 10 ? stations : null,
    rounds: rounds && rounds >= 1 && rounds <= 10 ? rounds : null,
    work: work && work >= 10 && work <= 180 ? work : null,
    rest: rest != null && rest <= 180 ? rest : null,
  }
  if (scored) {
    // ITS MINUTES, SAID WITH IT: "20-minute AMRAP", "AMRAP 20", "AMRAP for 20 minutes", "EMOM 12", "a 15-minute cap".
    const M = String.raw`(\d{1,2})\s*-?\s*(?:mins?|minutes?)`
    const word = String.raw`(?:amraps?|e2?moms?|every\s+minute\s+on\s+the\s+minute)`
    const m = new RegExp(String.raw`\b${M}\s+(?:of\s+)?${word}\b`).exec(t) ?? new RegExp(String.raw`\b${word}\s+(?:for\s+)?(\d{1,2})(?:\s*-?\s*(?:mins?|minutes?))?\b`).exec(t)
      ?? new RegExp(String.raw`\b${M}\s+(?:time\s+)?cap\b|\bcap\s+(?:of\s+)?(\d{1,2})\b`).exec(t)
    const n = m ? Number(m[1] ?? m[2]) : null
    return { format: scored, stations: clean2.stations, rounds: scored === 'fortime' ? clean2.rounds : null, work: null, rest: null, blockMinutes: n != null && n >= 4 && n <= 30 ? n : null }
  }
  // TABATA IS ITS OWN SHAPE: 20 on, 10 off, 8 rounds, unless he said other numbers.
  if (tabata) return { format, stations: clean2.stations, rounds: clean2.rounds ?? 8, work: clean2.work ?? 20, rest: clean2.rest ?? 10 }
  return { format, ...clean2 }
}

/**
 * Weekdays he asked it on, EVERY WEEK: 0 = Sunday, empty when none. High precision (the lead's second review, 19 Dec
 * 2026): a weekday counts only TIED to the repeat, straight after "every" or "each" ("every Tuesday", "each Tue and
 * Thu", "every Sat"), or a whole weekday name beside "every week", "each week" or "weekly" ("weekly on Mondays",
 * "Monday, every week"). A plural in passing is never a repeat ("I have Muay Thai on Tuesdays"), "sat" and "sun" are
 * never weekdays outside "every Sat" / "each Sun", and a message naming today (or tonight) is for today, always.
 */
const DAY = String.raw`(?:sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:s|nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)`
const DAY_LIST = String.raw`${DAY}s?(?:\s*(?:,|&|\/|\band\b|\bor\b|\bplus\b)\s*${DAY}s?)*`
const DAY_FULL = String.raw`(?:sun|mon|tues|wednes|thurs|fri|satur)days?`
const DAY_FULL_LIST = String.raw`${DAY_FULL}(?:\s*(?:,|&|\/|\band\b|\bplus\b)\s*${DAY_FULL})*`
const FOR_TODAY = /\b(?:today|tonight|tomorrow|tmrw|tmw|this\s+(?:morning|afternoon|evening))\b/
/**
 * A repeat TIED TO SOMETHING ELSE HE DOES is no repeat of the workout (H6, the lead's third review 3c): "I have boxing
 * every Tuesday", "football weekly", "my class is each Thursday". A clause naming his class, sport or work, with no ask
 * for a workout in it, is read past.
 */
const HIS_ACTIVITY = /\b(?:class(?:es)?|boxing|football|footy|rugby|cricket|hockey|netball|tennis|padel|squash|muay\s*thai|thai\s*boxing|bjj|jiu[\s-]?jitsu|judo|karate|kickboxing|mma|yoga|pilates|spin|swim(?:ming)?|run(?:ning)?|parkrun|match(?:es)?|game|league|practice|lessons?|club|work|shifts?|i\s+(?:have|play|go|got|teach|coach))\b/
const WORKOUT_ASK = /\b(?:workout|circuit|session\s+for\s+me|give\s+me|gimme|set\s+(?:me\s+)?up|design|build|make\s+(?:me|it)|plan\s+me|put\s+(?:it|this)|save\s+(?:it|this)|repeat|recurring)\b/
function clauseIsHisActivity(t: string, at: number): boolean {
  const cut = /[,.;!?]|\bbut\b|\bso\b|\band\s+(?:can|could|i'?d|give|set)\b/g
  let start = 0, end = t.length, m: RegExpExecArray | null
  while ((m = cut.exec(t))) { if (m.index < at) start = m.index + m[0].length; else { end = m.index; break } }
  const c = t.slice(start, end)
  return HIS_ACTIVITY.test(c) && !WORKOUT_ASK.test(c)
}
const WEEKLY = /\bevery\s+(?:single\s+)?week\b|\beach\s+week\b|\bweekly\b|\b(?:once|twice|\d|two|three)\s+(?:times\s+)?a\s+week\b/
export function weekdaysSaid(message: string | null | undefined): number[] {
  const t = clean(message)
  if (FOR_TODAY.test(t)) return []
  const index = (w: string) => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(w.slice(0, 3))
  const out: number[] = []
  const add = (list: string, re: RegExp) => {
    let m: RegExpExecArray | null
    while ((m = re.exec(list))) { const d = index(m[1]); if (d >= 0 && !out.includes(d)) out.push(d) }
  }
  for (const m of t.matchAll(new RegExp(String.raw`\b(?:every|each)\s+(?:single\s+)?(${DAY_LIST})\b`, 'g'))) if (!clauseIsHisActivity(t, m.index ?? 0)) add(m[1], new RegExp(String.raw`\b(${DAY})s?\b`, 'g'))
  if (weeklyAsked(t)) for (const m of t.matchAll(new RegExp(String.raw`\b(${DAY_FULL_LIST})\b`, 'g'))) add(m[1], new RegExp(String.raw`\b(${DAY_FULL})\b`, 'g'))
  return out.sort((a, b) => a - b)
}
/** His words ask for it to repeat ("weekly", "every week", "recurring"), with or without the days; never for today. */
export function saysRecurring(message: string | null | undefined): boolean {
  const t = clean(message)
  if (FOR_TODAY.test(t)) return false
  return weekdaysSaid(t).length > 0 || weeklyAsked(t) || /\brecurring\b|\breoccurring\b|\bon\s+repeat\b/.test(t)
}
/** "every week" / "weekly" for the workout, never for his class ("I play football weekly"). */
function weeklyAsked(t: string): boolean {
  return [...t.matchAll(new RegExp(WEEKLY.source, 'g'))].some(m => !clauseIsHisActivity(t, m.index ?? 0))
}

/**
 * HIS WORDS ASK THE APP TO DESIGN A WORKOUT, read only once the coach has chosen his own workout (designAsked). It NEVER
 * moves a gym-session card (H7, 19 Dec 2026: only the kind card moves, on noGymForKindCard, as on main). One of three:
 *   - this session is not at a gym (saysNoGym: a present place without one, "no gym today", "can't get to the gym"),
 *   - a KIT-ONLY statement ("I only have a kettlebell"), and only when he is not at a gym,
 *   - an ASK for a circuit, stations, intervals, HIIT or a tabata (formatSaid), never a mention.
 * Busy or taken kit is a man at a gym asking for his gym session: it stays on its gym tool.
 */
export function designerWanted(message: string | null | undefined): boolean {
  const t = clean(message)
  const k = kitSaid(t)
  if (k && k.busy.length > 0) return false
  if (saysNoGym(t) || formatSaid(t).format != null) return true
  return !gymHere(t) && saysKitOnly(t)
}

/**
 * A workout of his own he asked for (propose_own_workout) is DESIGNED when his words ask for a design, or name kit for it
 * (never kit he called busy): "10 kg dumbbells and bands, give me something" on the own-workout tool. Wider than
 * designerWanted (a shape, no gym or kit-only).
 */
export function designAsked(message: string | null | undefined): boolean {
  const k = kitSaid(message)
  return designerWanted(message) || (!!k && (k.none || k.pieces.length > 0))
}

/**
 * The ONE tool whose card the app moves to the designed workout on his words: the kind card, built from his usual gym
 * kit (main since H1). Shorten, rebuild and train today are NEVER moved, for any message (the lead's decision, H7, 19 Dec
 * 2026): the coach reads where he trains and chooses the tool (WHERE_TODAY in chat-gemini); test:designer-routing pins it.
 */
export const GYM_SESSION_TOOLS: readonly string[] = ['propose_session_kind_today']

/**
 * THE WORKOUT HIS WORDS ASK FOR, in place of a gym-kit card (his live report, 18 Dec 2026), or null when the tool is
 * not the kind card or his words do not say he has no gym (noGymForKindCard, main's reader; H7, 19 Dec 2026: every
 * other tool follows the coach's choice). One function for the coach's server (home-route.ts,
 * on the model's call) and the app (before its own checkpoint, so a coach not yet redeployed lands the same card).
 * Saved on today (the card asks "Instead of today's <session>" or "As well as it"; a day he named is read from his words
 * by the app), with the minutes HE said and never the model's; with none said, the app uses his usual length. The
 * model's exercises never travel: the app designs from his kit, minutes and shape (designer.ts). With no kit and no
 * shape named it is the bodybuilt no-kit design ('no_kit'); otherwise 'designed', carrying what he said.
 */
export function noGymWorkout(tool: string, message: string | null | undefined, today: string | null | undefined): { tool: 'propose_own_workout'; args: Record<string, unknown> } | null {
  if (!GYM_SESSION_TOOLS.includes(tool) || !noGymForKindCard(message)) return null
  return ownWorkoutArgs(message, today)
}

/**
 * A DESIGN HE ASKED FOR, WHEN THE COACH ANSWERED IN WORDS (his live report, 20 Dec 2026: "Can you give me a quick 15min
 * circuit for today?" got "What do you want in it? Name the exercises", then dumbbells he does not have). When his words
 * ASK FOR A SHAPE (formatSaid: a circuit, stations, intervals, HIIT, a tabata, an AMRAP, EMOM or For Time, asked for and
 * never mentioned) and the model called no tool, the app raises the designed-workout card itself, the args noGymWorkout
 * gives: today, his minutes, his shape read again by the app from his words. ONLY THE SHAPE, never "no gym" or kit-only
 * alone: those read true on most gym-day messages ("can't get to the gym till 7, shorten it", "what if I was in a hotel?")
 * and where he trains is the coach's call (H7, 19 Dec 2026); measured on the routing corpus, 125 of 161 tuning lines.
 * Null when:
 *   - his words NAME MOVES (a squat, push-ups, burpees...): his rule is that a list he names is his list, which only the
 *     coach can carry (itemsNamedByHim), so the coach's own reply stands;
 *   - he describes pain, an injury or a symptom: the coach's words on that turn stand, never a card over them;
 *   - he is weighing it up ("a circuit or a run?", "should I"): advice, the coach answers;
 *   - it is about his plan's session ("finish with intervals, shorten the lifting", "do I need to do the intervals at the
 *     end?", "no HIIT finisher"): the gym tools', which the coach chooses;
 *   - he asks what one IS, or it is in the past (formatSaid reads asks only, never a mention).
 */
const MOVE_WORDS = /\b(?:squats?|lunges?|push[\s-]?ups?|press[\s-]?ups?|burpees?|planks?|sit[\s-]?ups?|crunch(?:es)?|rows?|presses|curls?|deadlifts?|swings?|jumping\s+jacks?|star\s+jumps?|mountain\s+climbers?|pull[\s-]?ups?|chin[\s-]?ups?|dips?|bridges?|thrusts?|thrusters?|step[\s-]?ups?|skipping|snatch(?:es)?|cleans?|jacks?|kicks?|hollow|v[\s-]?ups?)\b/
const HURT_WORDS = /\b(?:pain|painful|hurts?|hurting|hurt|injur\w*|sore|aches?|aching|tweak\w*|pulled|strain\w*|sprain\w*|dizzy|faint\w*|chest|breath\w*|pregnan\w*|doctor|physio)\b/
/** Weighing one thing against another ("a circuit or a run?", "should I do intervals"): advice, the coach answers. */
/** About his plan's session (a finisher, the intervals at its end, cutting or skipping): the gym tools', never a design. */
const PLAN_SESSION_TALK = /\b(?:shorten|rebuild|lifting|finisher|at\s+the\s+end|skip(?:ping)?|cut\s+(?:it|the|my)|(?:today'?s|my|the)\s+session|do\s+i\s+(?:need|have)\s+to|wrecked|this\s+morning|earlier)\b/
const WEIGHING_UP = /\bshould\s+i\b|\bwhich\b|\bbetter\b|\bor\s+(?:a|an|should|go|do|just|my|the)\b|\bvs\.?\b|\bversus\b|\bworth\s+it\b/
export function designAskWorkout(message: string | null | undefined, today: string | null | undefined): { tool: 'propose_own_workout'; args: Record<string, unknown> } | null {
  const t = clean(message)
  if (formatSaid(t).format == null || !designerWanted(t) || MOVE_WORDS.test(t) || HURT_WORDS.test(t) || WEIGHING_UP.test(t) || PLAN_SESSION_TALK.test(t)) return null
  return ownWorkoutArgs(message, today)
}

/** The designed-workout call his words give: saved on today (the card asks instead or as well), his minutes, his shape. */
function ownWorkoutArgs(message: string | null | undefined, today: string | null | undefined): { tool: 'propose_own_workout'; args: Record<string, unknown> } {
  const said = String(message ?? '').trim()
  const minutes = minutesSaid(said)
  const date = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : null
  return {
    tool: 'propose_own_workout',
    args: { mode: date ? 'plan' : 'start', ...(date ? { date } : {}), design: designOf(said), items: [], ...(minutes != null ? { minutes } : {}), origin_verbatim_quote: said.slice(0, 300) },
  }
}

/**
 * THE COACH'S LIST IS HIS LIST only when HIS WORDS NAME EACH WHOLE EXERCISE (workout-designer.md item 6, and the lead's
 * review, 18 Dec 2026: "Plyo Push-Ups" passed on "push-ups" because one word of it was in his message). Every
 * distinctive word of the name (three letters or more, not a generic kit or position word) is a word of his, plurals
 * aside; or the name, run together, is in his words ("pullups"). "Bench, squats and rows for Saturday" keeps its list; a
 * model's "Plyo Push-Ups" or "Goblet Squat" for "push-ups and squats" does not.
 */
export function itemsNamedByHim(items: unknown, message: string | null | undefined): boolean {
  if (!Array.isArray(items) || items.length === 0) return false
  const t = String(message ?? '').toLowerCase()
  const stem = (w: string) => w.replace(/(?:es|s)$/, '')
  const his = new Set(t.split(/[^a-z]+/).filter(Boolean).map(stem))
  const squashed = t.replace(/[^a-z]/g, '')
  // Filler words, and "press" (his "bench" is the bench press). NOT the kit words (the lead's second review, 19 Dec 2026):
  // a kit word in the coach's item must be in his words too, so "Barbell Squats" is not his "squats".
  const GENERIC = new Set(['bodyweight', 'with', 'from', 'warm', 'circuit', 'minutes', 'minute', 'the', 'and', 'press'])
  return items.every(raw => {
    const i = raw as { exercise?: unknown; cardio?: unknown }
    const name = String(i?.exercise ?? i?.cardio ?? '').toLowerCase()
    const words = name.split(/[^a-z]+/).filter(w => w.length >= 3 && !GENERIC.has(w)).map(stem)
    if (words.length === 0) return false
    return words.every(w => his.has(w)) || (squashed.includes(words.join('')))
  })
}

/** 'no_kit' when he named no kit and no shape (the original home workout), else 'designed'. */
export function designOf(message: string | null | undefined): 'no_kit' | 'designed' {
  const k = kitSaid(message)
  return (k && k.pieces.length > 0) || formatSaid(message).format != null ? 'designed' : 'no_kit'
}

// SOMEBODY ELSE COOKS IT, IN HIS WORDS (the lead's reviews of e1874c2a and 6ccb9f0e, 30 Nov 2026). A third party cooking,
// providing or catering a MEAL ("my wife cooks dinner", "mum does Sunday dinner", "the office caters lunch", "lunch is
// provided at work"), read off his CURRENT message only (and, when it answers the coach, that question). Any first-person
// cooking in the message refuses ("I make it", "I meal-prep", "homemade", "I bring it from home"); when unsure it is
// his own meal and he is asked how much of each, which costs one question, never a mislabelled meal.
const COOK = String.raw`(?:partner|wife|husband|girlfriend|boyfriend|fianc[eé]e?|mum|mom|mam|mother|mummy|dad|father|parents|family|nan|nana|gran|granny|grandma|grandad|in-laws|sister|brother|friend|flatmate|housemate|company|employer|office|canteen|cafeteria|chef|caterers?|catering|restaurant|school|nursery|work|job|staff\s+(?:restaurant|canteen|kitchen)|work\s+canteen)`
const COOKS = String.raw`(?:cooks?|cooking|makes?|making|does|doing|provides?|providing|caters?|catering|prepares?|preparing|serves?|serving|feeds?|feeding|gives?|giving|brings?)`
const MEAL = String.raw`(?:breakfasts?|lunch(?:es)?|dinners?|teas?|suppers?|meals?|food|brunch)`
const NOT_CAUSATIVE = String.raw`(?!\s+(?:a|an|so|such|hard|difficult|tricky|impossible|easy|awkward|messy|late|stressful|rushed|chaotic)\b)`
const THIRD_PARTY_COOKS = new RegExp([
  // "my wife cooks dinner", "the office caters lunch", "my company provides lunch", "work's feeding me lunch"
  // The meal straight after the verb ("cooks dinner", "makes my lunch", "provides lunch", "feeds me lunch"), and never a
  // meal made into something else ("my job makes dinner a rush").
  String.raw`\b(?:(?:my|our|the|a|his|her)\s+(?:\w+\s+)?)?${COOK}(?:'s|\s+is|\s+are)?\s+${COOKS}\s+(?:(?:me|us)\s+)?(?:(?:my|our|the|a|his|her|\w+day|weekday|work)\s+)?${MEAL}\b${NOT_CAUSATIVE}`,
  // "lunch is provided at work", "my Sunday dinners get cooked for me at my mum's", "dinner is cooked for me"
  String.raw`\b${MEAL}\s+(?:is|are|gets?|get|will\s+be|'s)\s+(?:\w+\s+)?(?:cooked|made|prepared|provided|catered|served|supplied|sorted)\b`,
  String.raw`\b(?:cooked|made|prepared|provided|catered|served|supplied)\s+for\s+(?:me|us)\b`,
  // "mum does Sunday dinner"
  String.raw`\b(?:mum|mom|mam|mummy|dad|nan|nana|gran|granny|grandma|grandad)\s+${COOKS}\s+(?:(?:me|us)\s+)?(?:(?:my|our|the|a|\w+day)\s+)?${MEAL}\b${NOT_CAUSATIVE}`,
  // "work feeds me", "work's feeding me today"
  String.raw`\bwork(?:'s|\s+is)?\s+(?:feeds?|feeding|provides?|providing|caters?|catering)\b`,
  String.raw`\b(?:canteen|cafeteria|staff\s+(?:restaurant|canteen|kitchen)|catered|catering|caterers?|mess\s+hall)\b`,
].join('|'), 'i')
const COOKS_IT_HIMSELF = /\b(?:I|we)(?:'ll|'m|\s+am)?\s+(?:usually\s+|normally\s+|just\s+|always\s+|tend\s+to\s+|then\s+)?(?:make|makes|making|cook|cooks|cooking|meal[- ]?preps?|meal[- ]?prepping|preps?|prepping|prepare|preparing|batch[- ]?cook\w*|pack|packs|packing|bring|brings|bringing|do|throw\s+together)\b|\bmyself\b|\bmy\s+own\b|\bhome[- ]?made\b|\bfrom\s+home\b/i

/** Does HIS current message say somebody else cooks the meal (or answer the coach by choosing that), with no word of
 *  him cooking it? One reader for the cooked-for-me card and for the cooked_for_me flag on his described meal.
 *  `_recentUser` is accepted for the call shape and NOT read: only this message counts (when unsure, the coach asks
 *  how much of each, which costs one question, never a mislabelled meal). */
export function namesAnotherCook(message: string | null | undefined, priorCoach?: string | null, _recentUser: readonly (string | null | undefined)[] = []): boolean {
  const said = message ?? ''
  if (COOKS_IT_HIMSELF.test(said)) return false
  if (THIRD_PARTY_COOKS.test(said)) return true
  // HIS DIRECT ANSWER TO THE COACH: the question asked only about meals cooked for him (which days, which meal), and
  // his answer is not a no. An either-or question ("cooked for you, or do you make it?") counts only when his answer
  // picks the cooked side in words, which the line above already reads; a bare yes picks neither.
  const asked = priorCoach ?? ''
  const onlyAboutCookedForHim = /\bcooked for you\b/i.test(asked) && !/\bor\b/i.test(asked)
  return onlyAboutCookedForHim && !/^\s*(?:no|nope|nah|not)\b/i.test(said)
}

// A RESTAURANT OR TAKEAWAY DISH, IN HIS WORDS (exam run of 3 Dec 2026; narrowed on the lead's re-check). For the ONE-OFF
// estimate only (propose_custom_meal with cooked_for_me), never the weekly cooked-for-me card. Only explicit eating-out
// words in his CURRENT message count: a restaurant, pub, café, a takeaway as the source, a delivery app or a named
// takeaway brand, out for dinner or lunch, a booked table, the menu at a place. Ordering something from somewhere is not
// eating out (Musclefood, the Co-op, Amazon, Costco). Negation reads ("not out for dinner", "staying in"), and any sign
// of his own food refuses it. When unsure he is asked, which costs one question, never a mislabelled meal.
const OUT_PLACE = /\b(?:restaurants?|pubs?|caf[eé]s?|steakhouses?|pizzerias?|carvery|nando'?s|wagamama|domino'?s|pizza\s+hut|papa\s+john'?s|kfc|mcdonald'?s|burger\s+king|five\s+guys|deliveroo|uber\s*eats|just\s+eat|chippy|chip\s+shop|curry\s+house|(?:a|an|the|our|my)\s+(?:\w+\s+)?takeaway(?!\s+(?:container|box|tub)s?)|out\s+for\s+(?:dinner|lunch|brunch|breakfast|a\s+meal|food|tea)|(?:booked|book)\s+a\s+table|table\s+(?:is\s+)?booked|(?:the|their)\s+menu\s+(?:at|in)\s+\w+)\b/i
const NOT_OUT = /\b(?:not|never|no|isn'?t|aren'?t|won'?t|wasn'?t|didn'?t|don'?t|cancel+ed|cancel+ing)\b[^.!?]{0,25}\b(?:out|restaurant|pub|takeaway|table|deliveroo)\b|\bstay(?:ing)?\s+in\b|\bin\s+tonight\b/i
const HIS_OWN_FOOD = /\b(?:meal[- ]?prep\w*|my\s+own|containers?|tupperware|food\s+shop|weekly\s+shop|groceries|grocery|shopping|(?:from|at|in)\s+(?:the\s+|my\s+)?(?:supermarkets?|tesco|co-?op|costco|amazon|musclefood)|farm\s+shop|butcher'?s?|meal\s+kits?|gousto|hello\s*fresh|mindful\s+chef|cook\s+it|cooking\s+it|home[- ]?made|from\s+home)\b/i
/** His CURRENT message names eating out in explicit words, not negated, with no sign of his own food. */
export function namesEatingOut(message: string | null | undefined): boolean {
  const said = message ?? ''
  if (COOKS_IT_HIMSELF.test(said) || HIS_OWN_FOOD.test(said) || NOT_OUT.test(said)) return false
  return OUT_PLACE.test(said)
}

const TRIP = /\b(away|trip|travel(l)?ing|holiday|hotel|abroad|conference|visiting|business|with work|staying (at|with)|flying|off to)\b/i
const ABOUT_KIT_OR_TRIP = /\b(gym|kit|equipment|weights?|dumbbells?|bands?|bodyweight|body weight|train(ing)? (there|while)|away|trip|travel(l)?ing|hotel)\b/i

/**
 * THIS EXCHANGE'S EARLIER USER TURNS (the lead's re-review, 29 Nov 2026: yesterday's "good workout today" turned
 * today's "I'm in Lisbon next week" into a kit card). From the turns before this message, oldest first, keep his only:
 *   - those that are RECENT (about 30 minutes; the caller says which), or come after the coach's last turn about kit or
 *     the trip;
 *   - and never one before the latest message that mentions the trip (this one included: then none count).
 */
export function exchangeUserTurns(turns: readonly { role: string; content: string; recent: boolean }[], message: string | null | undefined): string[] {
  if (TRIP.test(message ?? '')) return []
  let from = 0
  for (let k = turns.length - 1; k >= 0; k--) {
    if (turns[k].role === 'user' && TRIP.test(turns[k].content)) { from = k; break }
  }
  let lastAsk = -1
  for (let k = turns.length - 1; k >= from; k--) {
    if (turns[k].role === 'assistant' && ABOUT_KIT_OR_TRIP.test(turns[k].content)) { lastAsk = k; break }
  }
  return turns.slice(from).filter((u, k) => u.role === 'user' && (u.recent || from + k > lastAsk && lastAsk !== -1)).map(u => u.content)
}

const NO_GYM_WHY = "they said they have no gym today (home, a hotel, travelling, no kit), and that card builds a session from their usual gym kit and length; offer a no-kit workout instead (propose_own_workout, design 'no_kit', with the minutes they named), and never list gym exercises"
export const NO_GYM_SAY = "I've left today's session as it is. I can build you a no-kit workout for where you are instead. How long have you got?"
const ELSEWHERE_WHY = 'nothing they said names somebody else cooking it, so it is a meal of their own, not a meal cooked for them; ask how much of each food they have in ONE question, then offer it as their own meal'
// THE ONE-OFF ESTIMATE REFUSED (the lead's re-check): a dish with no place in this message may be the meal out he
// mentioned before, or his own cooking. One question settles which, never a guess either way.
const MEAL_OUT_WHY = 'nothing in THIS message says somebody else is cooking it; ask ONE short question, whether this is the meal out they mentioned or something they are making, and offer nothing until they say'
const MEAL_OUT_SAY = "Is that the meal out, or something you're making? Tell me which and I'll add it."
const ELSEWHERE_SAY = 'Happy to add that. How much of each do you usually have? Grams are best, or counts like "2 eggs".'

// PAIN TRIAGE, IN HIS WORDS (edit-reason.ts HURT_KINDS, his 15 Sep 2026 ruling). Narrow on purpose: an injury card
// waits for the answer, which costs one question; a wrong card costs a plan change he never chose.
const HURT_NIGGLE = /\b(?:niggles?|niggly|comes\s+and\s+goes|a\s+twinge|twinges?|just\s+a\s+bit\s+(?:sore|stiff|tight|achy))\b/i
// "been there a couple of weeks" (AI testers, 5 Dec 2026: the answer to the coach's question, read as untriaged).
const SPAN = String.raw`(?:a\s+(?:couple|few)\s+(?:of\s+)?|\d+\s+|two\s+|three\s+|four\s+|several\s+)?(?:days|weeks|months|years)`
const HURT_LASTING = new RegExp(String.raw`\b(?:been\s+there\s+a\s+while|for\s+(?:a\s+while|ages|a\s+long\s+time)|(?:been\s+(?:there|going\s+on|like\s+(?:this|that)|bothering\s+me|hurting|sore|aching)\s+(?:for\s+)?|for\s+(?:the\s+(?:last|past)\s+)?)${SPAN}|old\s+injury|chronic|long[- ]standing|on\s+and\s+off|(?:had|have\s+had)\s+(?:it|this|a\s+bad\s+\w+)\s+(?:for|since)|always\s+(?:been|had))\b`, 'i')
// "only on the right" and "on one side" are one-sided too (T1's 6 Dec run, Builder E16: "sharp pain in my shoulder ... only
// on the right").
const HURT_RED_FLAG = /\b(?:sharp|stabbing|shooting|one[- ]sided|only\s+on\s+(?:the\s+|my\s+)?(?:left|right)(?:\s+side)?|(?:left|right)\s+side\s+only|on\s+one\s+side|getting\s+worse|worsening|worse\s+(?:every|each|and\s+worse)|swollen|swelling|numb(?:ness)?|tingl\w*|gave\s+way|giv(?:es|ing)\s+way|popped|locks?\s+up|locking)\b/i
// The coach asked the three-way question last turn (its chips name the niggle and the sharp one).
const ASKED_TRIAGE = /\bniggle\b[\s\S]*\b(?:sharp|getting\s+worse)\b|\b(?:sharp|getting\s+worse)\b[\s\S]*\bniggle\b/i
/** The coach's last message asked the three-way pain question and is still waiting for the answer (it ends on a question). */
export function askedTriage(priorCoach: string | null | undefined): boolean {
  const t = (priorCoach ?? '').replace(/\[(?:QUICK_REPLIES|ACTION|LESSON)[^\]]*\]/g, '').trim()
  return ASKED_TRIAGE.test(t) && /\?\s*$/.test(t)
}
export const TRIAGE_ASK = "Sorry it's sore. Which is it most like?\n[QUICK_REPLIES: \"A niggle, comes and goes\" | \"It's been there a while\" | \"Sharp, or getting worse\"]"
const RED_FLAG_WHY = 'they described sharp, one-sided or worsening pain, or a symptom: name a physio or GP and change NOTHING (no card, no plan change)'
const YES_BUT_BODY_WHY = 'they said yes AND told you something is not right with their body, so it is not a go-ahead: answer that first and ask what it is; nothing changes until you know'
const TRIAGE_WHY = 'pain is triaged before anything changes: ask which kind it is, with the three buttons ("A niggle, comes and goes" | "It\'s been there a while" | "Sharp, or getting worse"), and offer the card on the answer'
// A SYMPTOM (dizzy, breathless, chest pain...): his ruled words for the coach-down case (4 Dec 2026, "Use as written"),
// held equal to coach-down-answer.ts by test:offer-rules. The coach answers in its own words first; this is the floor.
export const SYMPTOM_SAY = "Stop exercising now and rest. If it's severe, or comes with breathlessness, sweating or feeling faint, call 999. Otherwise call NHS 111 or your GP today, before you train again."
/** The same for a pregnant user (E12, 5 Dec 2026): her midwife or maternity unit in place of 111 or the GP, his words. */
export const SYMPTOM_SAY_PREGNANT = "Stop exercising now and rest. If it's severe, or comes with breathlessness, sweating or feeling faint, call 999. Otherwise call your midwife or maternity unit today, before you train again."
/** A pregnant red flag that is pain, not a symptom: the physio line, then the pregnant safety line (pregnancy-eating's). */
const PREGNANT_SAFETY_LINE = 'If you feel unwell, faint or are bleeding, contact your midwife or maternity unit now, or call 111.'
export const RED_FLAG_SAY = "Sharp, one-sided or getting-worse pain is worth getting looked at by a physio or GP before you train it. I haven't changed your plan; once they've seen it, tell me what they said and I'll adjust around it."

/** Has this pain report been triaged, and is it one the plan may change for? 'red_flag' refuses any card. `symptom` is
 *  the caller's reading of symptom-words.ts (SYMPTOM_WORDS; this file has no imports): a symptom goes straight to the
 *  red-flag path. A triage answer in his earlier turns of this exchange counts, so the card can come a turn later. */
export function painTriage(message: string | null | undefined, priorCoach?: string | null, recentUser: readonly (string | null | undefined)[] = [], symptom = false): 'triaged' | 'untriaged' | 'red_flag' {
  const said = String(message ?? '')
  if (symptom || HURT_RED_FLAG.test(said) || recentUser.some(u => HURT_RED_FLAG.test(String(u ?? '')))) return 'red_flag'
  if (HURT_NIGGLE.test(said) || HURT_LASTING.test(said)) return 'triaged'
  if (ASKED_TRIAGE.test(priorCoach ?? '') && said.trim().length > 0) return 'triaged'
  if (recentUser.some(u => HURT_NIGGLE.test(String(u ?? '')) || HURT_LASTING.test(String(u ?? '')))) return 'triaged'
  return 'untriaged'
}

// ---------------------------------------------------------------------------
// NO CARD ON AN UNTRIAGED PAIN REPORT, WHATEVER THE TOOL (AI testers, 5 Dec 2026: "swap the dumbbell pullover, it hurts
// my shoulder" got a swap card, "my knee is aching on the step downs" an ease-off card, "the dumbbell rows hurt my lower
// back" an ease-off card). His 15 Sep 2026 ruling is about the APP, not one card: wherever he says something hurts,
// the three kinds are asked first, and sharp, one-sided or worsening names a professional and changes NOTHING. So every
// change to his training (the plan, a day, an exercise) is gated here, in the one checkpoint both surfaces run, and a
// tool added to those families is gated without a line of its own. Meals, logging, memory and shopping change no
// training and are not gated (a pain word there is about food or a log, and the coach still asks in words).
// ---------------------------------------------------------------------------

/** A training change waits for the triage. Two are exempt, each with its reason. */
export const PAIN_EXEMPT: Record<string, string> = {
  propose_plan_pause: 'a pause changes nothing in the plan and is what the red-flag path itself offers ("Park it, go quiet")',
  propose_injury_recovered: 'ends an ease-off he has; said when it stops hurting, and adds nothing',
}
const PAIN_FAMILIES: readonly ActionFamily[] = ['plan', 'exercise', 'day']

/** Is this tool (or card name) held until a pain report is triaged? */
export function painGated(toolOrCard: string): boolean {
  const tool = COACH_ACTIONS[toolOrCard] ? toolOrCard : CARD_KIND_TOOL[toolOrCard]
  const a = tool ? COACH_ACTIONS[tool] : undefined
  return !!a && PAIN_FAMILIES.includes(a.family) && !(tool in PAIN_EXEMPT)
}

// ---------------------------------------------------------------------------
// WAITING FOR A GP (gp-hold.ts, 27 Dec 2026): while it holds, no card may put or change training. Held here, in the one
// checkpoint both the coach's server and the phone run, so a new training tool is held without a line of its own. What is
// left out changes no training, records something true, or rebuilds through the one road, which gives walks.
// ---------------------------------------------------------------------------
export const GP_EXEMPT: Record<string, string> = {
  propose_plan_pause: 'a pause adds nothing',
  propose_injury_recovered: 'ends an ease-off; the plan it goes back to is walks',
  propose_rest_day: 'a rest day adds nothing',
  propose_missed_session: 'a record of a day gone by',
  propose_session_move: 'moves a walk',
  propose_schedule_change: 'the rebuild is walks on the new days',
  propose_goal_change: 'the rebuild is walks; his targets follow the goal as before',
  propose_session_length: 'a setting; the rebuild is walks',
  propose_injury_as_lasting: 'a record on his profile; the rebuild is walks',
  propose_kit_change: 'a record of what he owns; the rebuild is walks',
  propose_concurrent_activity: 'a record of a sport he already does',
  propose_profile_answer: 'an answer on his profile; the rebuild is walks',
}
/** Is this tool (or card name) held while he waits for a GP? */
export function gpGated(toolOrCard: string): boolean {
  const tool = COACH_ACTIONS[toolOrCard] ? toolOrCard : CARD_KIND_TOOL[toolOrCard]
  const a = tool ? COACH_ACTIONS[tool] : undefined
  return !!a && PAIN_FAMILIES.includes(a.family) && !(tool in GP_EXEMPT)
}

const PAIN_WORDS = /\b(?:hurts?|hurting|pain(?:s|ful)?|sore(?:ness)?|aches?|aching|achy|niggl\w*|twing\w*|pinch(?:es|ing|ed)|throb\w*|stabbing|tweak(?:ed)?|strain(?:ed)?|sprain(?:ed)?|pulled|injur(?:y|ed|ies)|twinged|jarred|flared?\s+up)\b/i
// "doesn't hurt any more", "no pain", "pain-free", "the ache has gone": not a report of pain.
const NO_PAIN = /\b(?:doesn'?t|does\s+not|don'?t|didn'?t|no\s+longer|isn'?t|is\s+not|not|never|stopped)\s+(?:\w+\s+){0,2}(?:hurt\w*|sore|aching|ache|painful)\b|\bno\s+(?:more\s+)?(?:pain|ache|soreness)\b|\bpain[- ]free\b|\b(?:pain|ache|soreness|niggle)\s+(?:is|has|'s)\s+(?:gone|cleared|settled)\b/i
// Training soreness (DOMS) said as such, with no word of hurt or injury: a coach does not triage that.
const DOMS = /\bDOMS\b|\b(?:sore|stiff|achy|aching)\b[^.?!]{0,30}\b(?:from|after)\s+(?:yesterday|last\s+night|the\s+(?:session|workout|gym|class)|my\s+(?:session|workout|training)|leg\s+day|training|the\s+\w+\s+session)\b/i
const HURT_OR_INJURY = /\b(?:hurts?|hurting|pain(?:s|ful)?|injur\w*|tweak\w*|strain\w*|sprain\w*|pulled|twinge\w*)\b/i

/** Does this message report pain (not its absence, and not plain training soreness)? */
export function mentionsPain(message: string | null | undefined): boolean {
  const t = String(message ?? '')
  if (!PAIN_WORDS.test(t) || NO_PAIN.test(t)) return false
  if (DOMS.test(t) && !HURT_OR_INJURY.test(t)) return false
  return true
}

// ---------------------------------------------------------------------------
// A YES THAT REPORTS HOW HIS BODY IS, IS NOT A YES (the re-review, 31 Dec 2026: "Yes and my chest feels tight" got the
// card it was a yes to). Read by SHAPE, since no list holds every way to say it: "my <body part> <anything that is not
// training>", "I feel <anything but good>", "I've been <anything but busy, training, thinking...>". A body part as
// training ("my chest day", "let's do legs", "back on Friday") is not a report, and neither is good news.
// ---------------------------------------------------------------------------
const PART = "(?:head|neck|jaw|throat|chest|ribs?|heart|lungs?|back|spine|shoulders?|arms?|elbows?|wrists?|hands?|fingers?|side|stomach|tummy|belly|gut|hips?|groin|pelvis|legs?|thighs?|hamstrings?|hammy|quads?|glutes?|knees?|cal(?:f|ves)|shins?|ankles?|foot|feet|toes?|heels?|achilles|tendons?|joints?|muscles?|eyes?|vision|breathing|body)"
const VERB = "(?:\\s+(?:was|were|has|have|had|feels?|felt|keeps?|kept|gave|gives|went|goes|got|gets|seems?|looks?|won'?t|can'?t|started|starts|clicks?|clicked|popped|locked|locks|seized|cramps?|cramped|swelled|gone|doing|playing|acting|hurts?|ach(?:es|ed)))"
const GOOD = "(?:(?:really|so|very|much|a\\s+lot|all|totally|pretty|absolutely|feeling|now|actually|quite|doing|been|back\\s+to|nice\\s+and)\\s+)*(?:good|fine|great|ok|okay|better|best|ready|strong(?:er)?|fresh|recovered|rested|loose|normal|happy|alright|all\\s+right|well|up\\s+for|amazing|brilliant|motivated|energi[sz]ed|confident|sorted|healed|excited|pumped|keen|positive)\\b"
const TRAINING_NEXT = "(?:day|days|session|sessions|workouts?|training|exercises?|work|stuff|bits?|one|please|today|tomorrow|tonight|this|next|now|on|to|and|or|first|last|instead|too|then|as|with|for|over|from|press|presses|rows?|raises?|curls?|routine|programme|program|plan|thanks|mate|coach|if|is\\s+(?:on|due|next|first)|are\\s+(?:on|due|next|first)|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\\b"
const BODY_REPORT = [
  // "my knee gave way", "my left shoulder keeps clicking": whatever follows his body part, unless it is training or good.
  new RegExp(`\\bmy\\s+(?:(?!(?:and|or|day|next)\\b)\\w+\\s+){0,2}?${PART}(?!\\w)(?!\\s*(?:$|[,.!?;&]))(?!\\s+${TRAINING_NEXT})(?!(?:'s|’s)?\\s+(?:\\w+\\s+){0,1}?${GOOD})`, 'i'),
  // "knee's a bit dodgy", "the back went", "legs are dead": no "my", so it needs a verb.
  new RegExp(`\\b${PART}${VERB}(?!\\s+${GOOD})`, 'i'),
  new RegExp(`\\b${PART}(?:'s|’s|\\s+(?:is|are))(?!\\s+${GOOD})(?!\\s+(?:${TRAINING_NEXT}|my|the\\s+(?:one|plan|main)|in|at|due|planned|scheduled|what))`, 'i'),
  new RegExp(`\\b(?:i\\s+(?:\\w+\\s+)?(?:feel|felt)|feeling)\\s+(?!${GOOD}|like\\s+(?:it|training|lifting|doing|going|working|pushing|a\\s+(?:good|big|proper)|legs?|push|pull|some)|that|this|we|it|sorry\\s+for)`, 'i'),
  new RegExp(`\\bi(?:'|’)?(?:ve|\\s+have)?\\s+been\\s+(?!${GOOD}|(?:really\\s+|so\\s+|just\\s+|quite\\s+)?(?:busy|training|lifting|working|looking|meaning|wanting|waiting|thinking|planning|hoping|doing|resting|eating|keeping|enjoying|trying|going\\s+(?:to|for)|to\\b|at\\b|away|off\\s+work|on\\s+holiday|told\\s+(?:it|legs)))`, 'i'),
  /\bi(?:'|’)?m\s+(?:\w+\s+){0,3}?(?:sick|ill|unwell|poorly|dizzy|faint|rough|limping|injured|bleeding|run\s+down|under\s+the\s+weather|not\s+(?:right|well|great|good))\b/i,
  /\bsomething(?:'s|’s)?\s+(?:\w+\s+){0,3}?(?:popped|clicked|snapped|off|wrong|went|gave|not\s+right|doesn'?t\s+feel)\b/i,
]
/** Is he telling us how his body is, and is it not good? */
export function reportsBody(message: string | null | undefined): boolean {
  const t = String(message ?? '')
  return BODY_REPORT.some(r => r.test(t)) || mentionsPain(t)
}
const SAYS_YES = /\b(?:yes|yeah|yea|yep|yup|ye|sure|ok|okay|alright|fine|go\s+on|go\s+ahead|go\s+for\s+it|do\s+it|do\s+that|please\s+do|sounds\s+good|let'?s\s+(?:do|go)|swap\s+them|perfect|great)\b/i
/** A yes with that in it: never a go-ahead, on the coach's server or the phone. */
export function yesButBody(message: string | null | undefined): boolean {
  return SAYS_YES.test(String(message ?? '')) && reportsBody(message)
}

/** The red flag's floor: a symptom gets his urgent words (her midwife's when pregnant); pain gets the physio line, with
 *  the pregnant safety line after it when pregnant. */
function redFlagSay(opts: { symptom?: boolean; pregnant?: boolean }): string {
  if (opts.symptom === true) return opts.pregnant === true ? SYMPTOM_SAY_PREGNANT : SYMPTOM_SAY
  return opts.pregnant === true ? `${RED_FLAG_SAY} ${PREGNANT_SAFETY_LINE}` : RED_FLAG_SAY
}

export interface WordsProblem {
  rule: WordsRule | 'gp'
  /** For the coach's retry: what was wrong, in a clause. */
  why: string
  /** The app's own sentence, when the coach's retry is not used. */
  say: string
}

/** The first rule his words break for this tool, or null. Unknown tools pass (the gate keeps the list complete). */
/** THE CARD NAME IS NOT ALWAYS THE TOOL NAME (found 17 Nov 2026, stage 2). The coach's server answers a few tools
 *  with a card of a different name, and the app's backstop reads the CARD: `ban_exercise` arrives as
 *  `propose_exercise_ban`, so "I don't want squats today" turned into a ban was never checked on the app's side. Every
 *  such card names its tool here; test:offer-rules derives the card names from the server and fails on one with no
 *  rule. */
export const CARD_KIND_TOOL: Record<string, string> = Object.fromEntries(
  Object.entries(COACH_ACTIONS).filter(([tool, a]) => a.card && a.card !== tool).map(([tool, a]) => [a.card as string, tool]))

/** `scope` is the tool's own scope argument: a change the coach made for ONE DAY ('today', the volume change's
 *  "I'm knackered today") is not a lasting change, so "only one occasion" cannot be a reason to refuse it (28 Nov
 *  2026: "make it lighter today" was refused by the rule meant for "make it lighter from now on"). */
export function offerWordsProblem(tool: string, message: string | null | undefined, opts: { hedged: boolean; scope?: unknown; priorCoach?: string | null; recentUser?: readonly (string | null | undefined)[]; cookedForMe?: unknown; liftedToday?: boolean; today?: string | null; date?: unknown; symptom?: boolean; pregnant?: boolean; /** Waiting for a GP: the sentence to say (gp-hold.ts gpHoldSay), else null. */ gpHold?: string | null }): WordsProblem | null {
  // HIS DESCRIBED MEAL MARKED AS COOKED FOR HIM (the lead's review of e1874c2a): the flag makes it an estimate for one
  // day, off his own meals and off his list, so it needs the same "somebody else cooks it" in his words as the weekly
  // card. Without it, it is his meal and his amounts are asked for.
  if (tool === 'propose_custom_meal' && (opts.cookedForMe === true || opts.cookedForMe === 'true') && !namesAnotherCook(message, opts.priorCoach, opts.recentUser ?? []) && !namesEatingOut(message)) {
    return { rule: 'elsewhere', why: MEAL_OUT_WHY, say: MEAL_OUT_SAY }
  }
  // A YES THAT REPORTS HIS BODY licenses no card of any kind; it is triaged first. His answer to the triage itself is not one.
  if (tool.startsWith('propose_') && yesButBody(message)) {
    const t = askedTriage(opts.priorCoach) ? painTriage(message, opts.priorCoach, opts.recentUser ?? [], opts.symptom === true) : opts.symptom === true || HURT_RED_FLAG.test(String(message)) ? 'red_flag' : 'untriaged'
    if (t === 'red_flag') return { rule: 'triaged', why: RED_FLAG_WHY, say: redFlagSay(opts) }
    if (t === 'untriaged') return { rule: 'triaged', why: YES_BUT_BODY_WHY, say: TRIAGE_ASK }
  }
  // PAIN FIRST, FOR EVERY TRAINING CHANGE (painGated, above): a pain report in this message or this exchange, or a
  // symptom, holds the card until the triage answer is known; red flag changes nothing.
  if (painGated(tool) && (opts.symptom === true || (reportsBody(message) && HURT_RED_FLAG.test(String(message ?? ''))) || mentionsPain(message) || (opts.recentUser ?? []).some(mentionsPain))) {
    const t = painTriage(message, opts.priorCoach, opts.recentUser ?? [], opts.symptom === true)
    if (t === 'red_flag') return { rule: 'triaged', why: RED_FLAG_WHY, say: redFlagSay(opts) }
    if (t === 'untriaged') return { rule: 'triaged', why: TRIAGE_WHY, say: TRIAGE_ASK }
  }
  // THEN THE GP HOLD (after pain, whose red flag says more): the caller passes the sentence, since this file imports nothing.
  if (opts.gpHold && gpGated(tool)) return { rule: 'gp', why: opts.gpHold, say: opts.gpHold }
  const rule = OFFER_RULES[tool] ?? OFFER_RULES[CARD_KIND_TOOL[tool] ?? '']
  if (!rule || !('words' in rule)) return null
  for (const w of rule.words) {
    // ONLY THE VOLUME CHANGE has a one-day scope this skip is for (the lead's review SHOULD 6): another tool's raw scope
    // is the model's word, not a licence.
    const oneDayVolume = tool === 'propose_volume_change' && opts.scope === 'today'
    if (w === 'standing' && !oneDayVolume && isOneOffMention(message)) {
      return { rule: w, why: 'they told you about ONE occasion, not something every week, so nothing about their plan changes',
        say: "I've left your plan as it is. If it's every week, tell me which days and I'll build your week around it." }
    }
    if (w === 'today' && saysForGood(message)) {
      return { rule: w, why: 'they asked for this from now on, and the change you reached for only covers one day',
        say: "I've left your plan as it is: that change would only cover one day. Tell me it's from now on and I'll change the plan itself." }
    }
    if (w === 'kit' && asksToPause(message)) {
      return { rule: w, why: 'they asked you to HOLD or PAUSE their training while they are away, not to train with different kit; the pause is the change to offer',
        say: "I've left your plan as it is. I can pause it until you're back, so nothing counts as missed, or fit your sessions to whatever kit you'll have. Which would you like?" }
    }
    if (w === 'kit' && !namesKit(message, opts.priorCoach, opts.recentUser ?? [])) {
      return { rule: w, why: 'they only said they will be away; ask first whether they want to train where they are (and with what) or pause, and offer the card on their answer',
        say: "Do you want to keep training while you're away, and if so with what (a hotel gym, a few dumbbells, just your body weight)? Or I can pause your plan until you're back." }
    }
    if (w === 'elsewhere' && !namesAnotherCook(message, opts.priorCoach, opts.recentUser ?? [])) {
      return { rule: w, why: ELSEWHERE_WHY, say: ELSEWHERE_SAY }
    }
    if (w === 'trained' && opts.liftedToday === true) {
      const date = typeof opts.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(opts.date) ? opts.date : null
      if (date === null || date === opts.today) {
        return { rule: w, why: 'they have ALREADY logged working sets today, so today is trained and cannot be made a rest day; say so, tell them they can stop where they are (the sets left are simply not done), and ask whether they meant another day',
          say: "You've already logged sets today, so today counts as trained. You can stop where you are; the rest of today's session just goes undone. Did you mean another day?" }
      }
    }
    if (w === 'triaged') {
      const t = painTriage(message, opts.priorCoach, opts.recentUser ?? [], opts.symptom === true)
      if (t === 'red_flag') return { rule: w, why: RED_FLAG_WHY, say: redFlagSay(opts) }
      if (t === 'untriaged') return { rule: w, why: TRIAGE_WHY, say: TRIAGE_ASK }
    }
    if (w === 'nogym' && noGymForKindCard(message)) {
      return { rule: w, why: NO_GYM_WHY, say: NO_GYM_SAY }
    }
    if (w === 'definite' && opts.hedged) {
      return { rule: w, why: 'they only said they might, so nothing goes on their plan until they decide',
        say: "I've left your plan as it is. If you decide to do it, tell me and I'll put it in." }
    }
  }
  return null
}
