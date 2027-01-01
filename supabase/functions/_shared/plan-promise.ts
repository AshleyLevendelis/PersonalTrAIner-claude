// ---------------------------------------------------------------------------
// "I'M GOING TO DROP YOUR VOLUME" WITH NOTHING BEHIND IT.
//
// plan-claim.ts beside this file refuses "I've moved your session" on a turn
// that called no tool. This is its twin in the future tense, found on the
// exam run of 18 Nov 2026: "I'm going to drop the set volume across your
// workouts for now" — no tool, no offer on screen, nothing to tap. He reads a
// promise, waits, and nothing changes. The coach's instructions forbid it;
// the model wrote it anyway.
//
// So on a turn that called no tool, a sentence in which the coach says it WILL
// change his plan, his day or his food, with no condition on it, is sent back
// once to be said as an offer he can say yes to. An offer ("want me to...",
// "I can...", "if you like...") and a question are never refused.
//
// Server only: unlike a false "done", a promise is not yet an untruth on his
// screen, so the client keeps no copy.
// ---------------------------------------------------------------------------

/** What a coach does TO a plan. */
const CHANGE_VERB =
  'drop|cut|reduce|lower|trim|lighten|ease|swap|switch|replace|move|shift|reschedule|remove|take out|add|' +
  'update|change|adjust|rebuild|shorten|pause|reset|restart|put|set up|mark|log|bump|raise|increase|' +
  // A PLAN THAT FOLLOWS HIM ON ITS OWN (exam run of 30 Nov 2026, the shift worker: "we'll just anchor your workouts to
  // your off days each week"). Nothing follows a rota by itself: one session moves, or the standing days change.
  'anchor|fit|flex|arrange|organi[sz]e|line up|work around'

/**
 * WHAT A COACH DOES WHEN IT DESCRIBES rather than changes (the lead's re-review of 99bf168d: split on the VERB, never on
 * what follows). "Let me map out your protein for the day: 40g at breakfast..." is advice when the content follows in
 * the same sentence; a change verb above is a promise whatever follows ("I'll drop your volume: 3 sets instead of 4").
 */
const DESCRIBE_VERB = 'map out|plan out'

/** The thing changed has to be his, and has to be something the app holds. */
const THEIR_THING = new RegExp(
  "\\b(?:your|the|that|those|these|today's|tomorrow's|this week's|next week's|every|each)\\s+(?:[\\w'-]+\\s+){0,4}?" +
  '(?:sessions?|workouts?|training|lifts?|exercises?|weights?|volume|sets?|reps?|days?|week|schedule|plan|programme|program|' +
  'block|meals?|breakfast|lunch|dinner|snacks?|targets?|calories|macros|protein|shopping list|grocery list)\\b',
  'i',
)

/**
 * THE SENTENCE GOES ON TO GIVE WHAT THE VERB PROMISES (the lead's re-review of 6ccb9f0e): after a colon or dash come
 * amounts, a list, day-by-day lines or instructions to do now, so it is advice, not a promise. A REASON after the dash
 * ("— your recovery matters more", ": that gives your legs two days") is not content, and the promise stands.
 */
function deliversContent(after: string): boolean {
  const m = /[:—–]\s*(\S[\s\S]*)$/.exec(after)
  if (!m) return false
  const rest = m[1]
  const amounts = /\d+(?:\.\d+)?\s*(?:g|kg|kcal|cal|calories|ml|l|min(?:ute)?s?|secs?|seconds?|sets?|reps?|x\b|%|rounds?)/i.test(rest)
  const days = (rest.match(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/gi) ?? []).length >= 2
  const instructions = /^(?:keep|skip|do|go|add|use|take|hold|try|aim|start|finish|stick|pair|swap|rest|eat|have|drink|walk|stretch|brace|breathe|warm|leave|stop|drop)\b/i.test(rest)
  return amounts || days || instructions
}

/** THEIR_THING within three words of the verb. */
const OBJECT_NEXT = new RegExp('^\\s*(?:[\\w\'-]+\\s+){0,3}?' + THEIR_THING.source.replace(/^\\b/, ''), 'i')

/** A named lift or meal changed for another: "swap your squat for a leg press". The name is his, so no list can hold it. */
const ONE_FOR_ANOTHER = /\b(?:swap|switch|replace)\s+(?:your|the|today's|tomorrow's)\s+[\w' -]{2,40}?\s+(?:for|with|to)\b/i

/** "I'm going to drop", "I'll move", "let me swap", "we're going to cut". */
const WILL_DO = new RegExp(
  "\\b(?:(?:i'm|i am|we're|we are)\\s+(?:just\\s+)?going to\\s+(?:go ahead and\\s+)?|(?:i'll|i will|we'll|we will|let me)\\s+(?:just\\s+|now\\s+|go ahead and\\s+)*)" +
  '(?:(?<describe>' + DESCRIBE_VERB + ')|(?:' + CHANGE_VERB + '))\\b',
  'i',
)

/** An offer, a condition or a hand-over to the offer on screen: what the coach SHOULD be saying. */
const OFFERED = new RegExp(
  '\\b(?:want me to|shall i|would you like|do you want|if you|once you|when you|as soon as|i can|i could|we can|we could|' +
  'say the word|tap|confirm|before i|should i|happy to|can i|let me know|unless)\\b',
  'i',
)

function sentences(text: string): string[] {
  return text
    .replace(/\[(?:QUICK_REPLIES|ACTION|LESSON):?[^\]]*\]/g, ' ')
    .split(/(?<=[.!?])\s+|\n+|\[BREAK\]/)
    .map(t => t.trim())
    .filter(Boolean)
}

/** The sentence in which the coach promises a change it has not offered, or null. */
export function detectPlanPromise(text: string): string | null {
  for (const s of sentences(text ?? '')) {
    if (s.endsWith('?')) continue
    if (OFFERED.test(s)) continue
    // "I'll mark today as an easy active recovery walk instead of the heavy leg session" (1 Jan 2027): the day is the thing.
    if (/\b(?:i'll|i will|we'll|let me|i'm going to)\s+(?:just\s+|go ahead and\s+)*(?:mark|set|make|log|put|count|turn)\s+(?:today|tomorrow|tonight|it)\s+(?:down\s+)?(?:as|into)\b/i.test(s)) return s
    const will = WILL_DO.exec(s)
    if (!will) continue
    // THE OBJECT IS NEXT TO THE VERB ("your sessions" in a later clause is not what the verb acts on), and only a
    // DESCRIBE verb whose content follows in the sentence is advice. A change verb is a promise whatever follows.
    const after = s.slice((will.index ?? 0) + will[0].length)
    if (will.groups?.describe && deliversContent(after)) continue
    if (OBJECT_NEXT.test(after) || ONE_FOR_ANOTHER.test(s)) return s
  }
  return null
}

/** The retry: say it as an offer. */
export const PLAN_PROMISE_NUDGE =
  "(System: your last turn told them you are GOING TO change their plan, their day or their food. You called no tool, " +
  "so nothing is on their screen to tap and nothing will change. Answer them again now, in your own voice as their " +
  "coach texting. Keep what you said about THEM and the reason. Turn the change into an OFFER they can say yes to, as " +
  "one short question at the end (\"Want me to take a set off each lift this week?\"), with a [QUICK_REPLIES] line of " +
  "two short answers under it. Never say you will, are going to, or have changed anything. Plain text, no headers, no bold.)"

/**
 * The last resort when the retry promised again: the app's own sentence. It
 * owns nothing it did not do and leaves him one tap from saying what he wants.
 * The first two buttons each hold a verb classifyImperative accepts, so the
 * tap routes to a real offer (test:coach-tics runs them through it).
 */
export const PLAN_PROMISE_FLOOR =
  "Nothing has changed yet. Tell me what you'd like changed and I'll show it to you before anything is saved.\n" +
  '[QUICK_REPLIES: "Reduce this week\'s sets" | "Cut today\'s session short" | "Leave it as it is"]'

// ---------------------------------------------------------------------------
// A PLAN "FOR NEXT WEEK" THE APP HAS NO WAY TO CARRY OUT (Builder E15, 10 Dec 2026, his live report). After "Stick with
// Trap Bar" the coach wrote "we'll keep the Trap Bar Deadlift right where it is and run that rep cycle instead ... Next
// week, when the new block starts, we'll lock in 95kg for 5s". No tool was called and none exists: nothing in the app
// runs a rep cycle, and nothing "locks in" a number for a later week. The change-verb list above could not see it: "lock
// in" and "run" are not changes TO his things, and "95kg for 5s" is not one of his things.
//
// So a second shape counts as a promise: the coach saying it WILL do something with his training at a LATER time (next
// week, the new block, from Monday, week three), or that it will put him ON something (a cycle, a scheme, a weight for
// reps). An offer, a condition or a question is never a promise, as above.
// ---------------------------------------------------------------------------

/** "Next week", "when the new block starts", "from Monday", "on week three", "for the next 3 weeks". */
const LATER = /\b(?:next (?:week|block|session|time|cycle|phase)|(?:the |your )?(?:new|next) block|from (?:next |this )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|now on)|starting (?:next|from|on|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow)|(?:on |in |by )?week (?:one|two|three|four|five|six|\d+)|for the next (?:few|couple of|\d+|two|three|four) (?:weeks|sessions)|after (?:the |this |your )?deload)\b/i

/** What the coach says it will do with a later week: lock a number in, run a scheme, put him on something. */
const LATER_VERB = "lock(?:ing)? in|lock|run|start(?: you)?(?: off)?|set (?:you|it|that) up|put you (?:on|onto)|program|programme|build(?: you)?(?: up)?|bump|push(?: you)?|progress|take you|have you|move you|switch you|swap you|cycle|wave|ramp|load|reset|keep you"

const WILL_LATER = new RegExp(
  "\\b(?:(?:i'm|i am|we're|we are)\\s+(?:just\\s+)?going to\\s+|(?:i'll|i will|we'll|we will)\\s+(?:just\\s+|then\\s+|now\\s+|go ahead and\\s+)*)(?:" + LATER_VERB + ")\\b",
  'i',
)

/** A number for his lifts, or a scheme name: "95kg for 5s", "sets of 5", "a rep cycle". */
const FOR_HIM = /\b\d+(?:\.\d+)?\s*(?:kg|lbs?)\b|\b\d+s\b|\bsets? of \d+\b|\b\d+\s*reps?\b|\b(?:rep|loading|intensity|volume)\s+(?:cycle|wave|scheme|block)\b|\bcycle\b|\bwave\b|\bscheme\b|\bprotocol\b/i

/** The sentence in which the coach promises something for a LATER week with nothing behind it, or null. */
export function detectFuturePlanPromise(text: string): string | null {
  for (const s of sentences(text ?? '')) {
    if (s.endsWith('?')) continue
    if (OFFERED.test(s)) continue
    const will = WILL_LATER.exec(s)
    if (!will) continue
    if (LATER.test(s) || FOR_HIM.test(s.slice(will.index ?? 0))) return s
  }
  return null
}

// ---------------------------------------------------------------------------
// A PROGRAMMING SCHEME THE APP DOES NOT RUN (Builder E15, the same report): "a quick 3-week rep cycle ... drop to 5s this
// week, build to 6s next week, and push for 7s or 8s on week three before we add weight". Advice he cannot follow in the
// app: his plan prints its own reps every week, so a cycle told in the chat either fights the plan or is forgotten. The
// app's real options for a stall are progression-options.ts's, and the coach is given them as facts.
//
// A scheme is (a) named ("rep cycle", "wave loading", "5/3/1", "a 3-week cycle"), or (b) reps or weights laid out over
// two or more weeks ("5s this week, 6s next week"). Never when he named the scheme himself (he asked what it is).
// ---------------------------------------------------------------------------

const SCHEME_NAME = /\b(?:\d+|one|two|three|four|five|six)[- ]week (?:rep |loading |strength |intensity )?(?:cycle|wave|protocol|scheme)\b|\brep (?:cycle|wave|scheme|ladder)\b|\bwave[- ]load(?:ing)?\b|\bloading (?:cycle|wave)\b|\b5\/3\/1\b|\b(?:daily )?undulating\b|\bpercentage[- ](?:based )?(?:scheme|block|cycle|programme|program)\b/i
const WEEK_ANCHOR = /\b(?:this week|next week|the week after|week (?:one|two|three|four|1|2|3|4))\b/gi
const REPS_TOKEN = /\b\d+s\b|\b\d+\s*reps?\b|\bsets? of \d+\b|\b\d+\s*x\s*\d+\b/gi

/** A week and its reps within one clause, either way round: "5s this week", "week two: sets of 6". */
const WEEK_THEN_REPS = /(?:\b(?:this week|next week|the week after|week (?:one|two|three|four|1|2|3|4))\b[^.;!?\n]{0,40}?(?:\b\d+s\b|\b\d+\s*reps?\b|\bsets? of \d+\b|\b\d+\s*x\s*\d+\b)|(?:\b\d+s\b|\b\d+\s*reps?\b|\bsets? of \d+\b|\b\d+\s*x\s*\d+\b)[^.;!?\n]{0,25}?\b(?:this week|next week|the week after|week (?:one|two|three|four|1|2|3|4))\b)/gi

export function detectInventedScheme(text: string, userMessage = ''): string | null {
  const said = (userMessage ?? '').toLowerCase()
  for (const s of sentences(text ?? '')) {
    const name = SCHEME_NAME.exec(s)
    if (name && !said.includes(name[0].toLowerCase().replace(/^\d+|^(?:one|two|three|four|five|six)/, '').trim())) return s
  }
  // HE ASKED WHAT IS COMING: his printed plan has its own reps every week, and reading it out is not a scheme.
  if (/\b(?:move|shift|reschedule|next week|coming weeks?|this week|week \d|rest of (?:the|this|my) (?:week|block|plan)|schedule)\b/i.test(said)) return null
  // Laid out over weeks: across the whole reply, since a cycle is often told one week a sentence.
  const visible = (text ?? '').replace(/\[(?:QUICK_REPLIES|ACTION|LESSON):?[^\]]*\]/g, ' ')
  const weeks = new Set((visible.match(WEEK_ANCHOR) ?? []).map(w => w.toLowerCase()))
  const reps = (visible.match(REPS_TOKEN) ?? []).length
  // Each week needs its OWN reps: an answer about days that mentions one lift's "3 x 8" and two weeks is not a cycle.
  const weeksWithReps = (visible.match(WEEK_THEN_REPS) ?? []).length
  if (weeks.size >= 2 && reps >= 2 && weeksWithReps >= 2) {
    const anchor = new RegExp(WEEK_ANCHOR.source, 'i')
    return sentences(visible).find(s => anchor.test(s)) ?? visible.slice(0, 120)
  }
  return null
}

/** The retry for either: offer only what the app can actually do. */
export const PLAN_SCHEME_NUDGE =
  "(System: your last turn described a programme the app does not run, or promised something for a later week " +
  "(\"we'll run a rep cycle\", \"next week we'll lock in 95kg for 5s\"). You called no tool, and the app has no " +
  "mechanism for it: his plan prints its own sets, reps and weights every week. Answer him again now, in your own voice " +
  "as his coach texting. Offer ONLY what the app can do, from PATTERNS THE APP SEES when it lists options for a lift " +
  "(each names its tool), otherwise: the weight goes up a step once every set reaches the top of its rep range; telling " +
  "you a lift felt easy moves its next session on (about 10% heavier to find the weight; one step, or more reps first " +
  "where a step is a big jump, for a beginner, a lift on a sore joint or in pregnancy; from 28 weeks pregnant it keeps the weight, as her weights hold); a small drop in weight to rebuild the reps " +
  "(propose_exercise_dose). Say it as one short offer he can say yes to. Never a rep cycle, wave, percentage scheme or " +
  "week-by-week rep plan, and never say what you will do next week. Plain text, no headers, no bold.)"

/** The last resort: what the app really does, and one easy answer. */
export const PLAN_SCHEME_FLOOR =
  "Your plan sets the reps and weights each week, so I won't put a separate scheme on top of it. What moves a weight: " +
  "once every set reaches the top of its rep range it goes up a step, and if a lift has felt easy, tell me and its next " +
  "session moves on: heavier, or more reps first where one step is a big jump. How has it been feeling?\n" +
  '[QUICK_REPLIES: "It\'s felt easy" | "About right" | "It\'s been hard"]'

/**
 * THE ONE CHECK THE REPLY DOOR RUNS (PLAN_PROMISE_CHECK in chat-gemini): a change promised now, a plan promised for a
 * later week, or a scheme the app does not run. Each kind has its own retry and last resort.
 */
export type PlanPromiseKind = 'change' | 'later' | 'scheme'

export function planPromiseReason(text: string, userMessage = ''): { kind: PlanPromiseKind; sentence: string } | null {
  const scheme = detectInventedScheme(text, userMessage)
  if (scheme) return { kind: 'scheme', sentence: scheme }
  const later = detectFuturePlanPromise(text)
  if (later) return { kind: 'later', sentence: later }
  const now = detectPlanPromise(text)
  return now ? { kind: 'change', sentence: now } : null
}

export function planPromiseNudge(kind: PlanPromiseKind): string {
  return kind === 'change' ? PLAN_PROMISE_NUDGE : PLAN_SCHEME_NUDGE
}

export function planPromiseFloor(kind: PlanPromiseKind): string {
  return kind === 'change' ? PLAN_PROMISE_FLOOR : PLAN_SCHEME_FLOOR
}
