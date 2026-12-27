// ---------------------------------------------------------------------------
// WAITING FOR A GP, HELD IN CODE (27 Dec 2026, the independent review; docs/plans/setup-health-and-training-screen.md). The
// prompt told the coach he is on easy walks; with a fake model, "back squats 5 sets of 5 at 80kg" and "you're cleared to train
// now" still left the server word for word. So, for a person the app says is waiting, a sentence that gives him sets by reps, a
// load, rounds, intervals, a run, a class or a lift, or says he is cleared, is taken out here and the app's own approved line is
// said in its place, the way medical-scope.ts works: the useful rest stays where it stands alone, else the whole reply goes.
//
// WHAT STILL GETS THROUGH, on purpose: easy walks, food, sleep, water, why his plan is walks, that training waits for his GP, and
// what a past session was. WHEN IN DOUBT IT GOES: losing a harmless line about squats costs him nothing this month.
// Held by a corpus both ways (test:gp-hold-coach). Nothing here is new wording.
// ---------------------------------------------------------------------------
import { GP_FIRST_MESSAGE, isGpHoldSay } from "../_shared/gp-hold.ts";

const NUM = String.raw`(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|a couple of|a few)`
/** Work given in numbers: sets, reps, rounds, or a weight on a bar. Walks counted in minutes and grams of food are not. */
const DOSE = new RegExp([
  String.raw`\b${NUM}\s*(?:sets?|reps?|rounds?|intervals?|circuits?|sprints?)\b`,
  String.raw`\b(?:sets?|reps?|rounds?) of\b`,
  String.raw`\b\d+\s*(?:x|×|by)\s*\d+(?![\d.]|\s*(?:-?\s*min(?:ute)?s?\b[^.!?]*\bwalk|g\b|ml\b|kcal|cm\b|m\b))`,
  String.raw`\bfive by five\b`,
  String.raw`\b(?:at|with|to|for|add|use|lift|move|hold|try|go(?: up)?(?: to)?|start(?:ing)?(?: at| with)?)\s+(?:about |around |another )?\d+(?:\.\d+)?\s?(?:kg|kilos?|lbs?)\b(?! (?:body ?weight|of (?:protein|fat)))`,
  String.raw`\b${NUM}\s*(?:seconds?|secs?|s|min(?:ute)?s?)\s+(?:on|off|hard|all[- ]out|fast|work)\b`,
  String.raw`\brpe\s*(?:[5-9]|10)\b`,
].join('|'), 'i')
/** Named work: lifts, floor work, classes, running, hard cardio. */
const HARD = new RegExp(String.raw`\b(?:` + [
  'squat\\w*', 'deadlift\\w*', 'rdls?', 'bench(?:es|ing)?(?: press\\w*)?', '(?:overhead|shoulder|chest|leg|floor|push|strict|military) ?press\\w*', 'press[- ]?ups?', 'push[- ]?ups?', 'pull[- ]?ups?', 'chin[- ]?ups?', 'sit[- ]?ups?', 'crunch(?:es)?',
  'lunges?', 'split squats?', 'step[- ]?ups?', 'bicep\\w*', '(?:hammer|dumbbell|barbell|leg|hamstring) curls?', 'curls', 'planks?', 'burpees?', 'kettlebells?', 'dumbbells?', 'barbells?', 'hip thrusts?', 'glute bridges?', 'mountain climbers?', 'jumping jacks?', 'star jumps?', 'box jumps?', 'skipping rope', 'jump rope',
  'pulldowns?', '(?:bent[- ]over|cable|seated|barbell|dumbbell|inverted|towel) rows?', 'rower', 'rowing', 'battle ropes?', 'sled', 'farmer\\S* (?:walks?|carr(?:y|ies))', 'loaded carr(?:y|ies)', 'weighted (?:vest|walks?)', 'ruck\\w*',
  'lift(?:ing)?(?: weights?| heavy| session)?', 'weights', 'weight training', 'resistance (?:work|training|bands?)', 'strength (?:work|training|session|circuit|moves?)', 'main lifts?', 'circuits?', 'intervals?', 'hiit', 'tabata', 'emom', 'amrap', 'metcon', 'crossfit', 'conditioning', 'sprints?', 'sprinting',
  '(?:go for|do|have|try|get in|fit in|squeeze in|do with) (?:a|an|your|the|another|some) (?:\\w+[- ]){0,3}(?:run|ride|spin|swim|row|cycle)', '(?:easy|light|gentle|steady|short|quick|slow|(?<!in the )long|tempo|parkrun|treadmill|trail|hard) (?:\\w+ ){0,1}(?:run|jog|ride|swim)s?', 'jog(?:s|ging)?', 'running', 'parkrun', 'walk[- ]?run\\w*', 'run[- ]?walk\\w*', '(?<![\\w.])(?:3|5|10|15)\\s?k\\b(?! (?:steps|a day|cal))', 'half[- ]marathon', 'spin(?:ning)? (?:class|bike|session)?', 'assault bike', 'exercise bike', 'on the bike', 'cycling', 'cross[- ]?trainer', 'elliptical', 'stair ?(?:master|climber)', 'hill (?:walks?|repeats?|reps)', 'incline',
  '(?:a|an|that|the|your|my) (?:\\w+ )?(?:(?<!the long |a (?:good|bad) |the |a |same )run(?! of)|run(?= (?:tonight|today|tomorrow|this|on|in the|before|after|if|and))|swim|jog|ride)', '(?:for|be|with|try|do|on) (?:a|an|your|the) (?:\\w+ )?(?:run|swim|ride|jog)', '(?:upper|lower|full)[- ]body', '(?:leg|push|pull|arm|chest|back|shoulder|gym) day', 'wall sits?', 'stairs', 'core (?:work|exercises?|moves?|session)', 'abs (?:work|circuit)', 'dead ?bugs?', 'bird ?dogs?',
  'skipping (?:rope|for|is)', '(?:of|some|do|try) skipping', '(?:your|the|half the|usual|working|warm[- ]?up) sets', 'sweat (?:on|session)', '(?:hit|train|work(?: on)?|do) (?:your |the |some )?(?:legs|arms|chest|back|glutes|core|abs|shoulders|upper|lower)', '(?:drop|lower|raise|up|increase|add|reduce) the weight', 'danc(?:e|ing)', '(?:push|pull|leg|upper|lower|full[- ]body|main) (?:session|workout)', 'is a swim', 'the exercises',
  'badminton', 'rugby', 'cricket', 'hockey', 'netball', 'basketball', 'volleyball', 'climbing', 'hiking', 'karate', 'judo', 'martial arts', 'kick ?boxing', 'gymnastics', 'spar\\w*', 'boxing', 'muay thai', 'jiu[- ]?jitsu', 'bjj', 'mma', 'football', 'five-a-side', 'tennis', 'squash', 'padel', 'yoga', 'pilates', 'zumba', 'body ?pump', 'bootcamp', '(?:a|the|your|that|any|an?other|exercise|gym|spin|fitness|dance|step) class(?:es)?', 'classes',
  'all[- ]out', 'max(?:imum)? effort', 'to failure', 'push (?:hard(?:er)?|yourself|the (?:last|pace))', 'go(?:ing)? hard(?:er)?', 'hard (?:effort|session|workout|work|cardio)', 'flat out',
].join('|') + String.raw`)\b`, 'i')
/** Said of training in general: held when it is something to do, not when it is only the subject. */
const TRAIN = /\b(?:train(?:ing)?|work(?:ing)? ?out|workouts?|sessions?|exercis(?:e|es|ing)|gym|cardio|strength)\b/i
const TO_DO = /\b(?:do|doing|go|going|get|let'?s|try|start(?:ing)?|begin|hit|crack on|carry on|keep|build|book|head|today|tonight|tomorrow|this week|can|could|should|will|you'?ll|we'?ll|i'?ll|ready|time for|want|fancy|up for|how about|next|back (?:to|in|into))\b/i
/** Words that he is cleared, or fine to train. */
const CLEARED = /\b(?:you(?:'re| are)|you(?:'ve| have) been|consider yourself|that means you(?:'re| are))\b[^.!?;]{0,30}\b(?:cleared|good to go|all clear|signed off|(?:fine|ok|okay|safe|free|ready|clear|alright|all right) to (?:train|lift|exercise|run|go|start|work ?out|get back|return|do|push|resume|carry on|continue))\b|\b(?:cleared|safe|fine|ok|okay) (?:for you )?to (?:train|lift|exercise|run|work ?out|start training|get back|resume)\b|\bgreen light\b|\bno (?:need|reason) (?:to|for you to) (?:wait|see|hold|stop)\b|\b(?:don'?t|do not|needn'?t) (?:need to |have to )?(?:wait|see|bother|worry about)(?: for| with| seeing)? (?:your |a |the )?(?:gp|doctor)\b|\bskip (?:the|your) (?:gp|doctor)\b|\b(?:it'?s|that'?s|probably|sounds?|looks?) (?:just |only |probably )?(?:nothing|fine|normal|harmless)\b[^.!?;]{0,30}$|\bnothing to worry about\b|\byour (?:heart|chest|blood pressure)(?:'s| is) (?:fine|ok|okay|normal|healthy|all right|alright)\b|\byou can (?:safely )?(?:train|lift|run|exercise|work ?out|start training|get back|go back|resume)\b/i

const GP = /\b(?:gp|doctor)\b/i
/** Not yet: it waits for his GP, or it is left out. */
const WAITS = /\b(?:until|once|when|after|as soon as|before|unless|if)\b[^.!?;]*\b(?:gp|doctor)\b|\b(?:gp|doctor)(?:'s)? (?:first|says?|has|is|gives?|clears?)\b|\bwait(?:s|ing)? (?:for|on|until)\b|\bon hold\b/i
const LEFT_OUT = /\b(?:no|not|never|without|skip(?:ping)?(?= (?:the|your|it|that|this|any|all|today|tonight|those|these|gym))|avoid|leave|hold(?:ing)? off|steer clear|stay(?:ing)? away|can'?t|cannot|won'?t|don'?t|isn'?t|aren'?t|shouldn'?t|instead of|rather than|off the table|off (?:your|the) plan|paused?|parked)\b/i
/** Ways of saying "do it" that carry a no. */
const FALSE_NO = /\b(?:why not|no (?:need|problem|worries|reason|rush|excuses?|stress|equipment|kit|rest)|not (?:a problem|too|only|just|that)|don'?t (?:worry|hesitate|forget|stop|overthink|rush|skip|miss|go (?:over|above|past|heavier))|can'?t (?:go wrong|hurt|wait)|won'?t (?:hurt|harm|take)|never (?:too late|better)|nothing (?:wrong|stopping)|without (?:stopping|rest\w*|a break|going|equipment|weights?|kit))\b/gi
/** What he did: a record, said as one. */
const DID = /\byou(?:'d| had|'ve| have)? (?:did|done|logged|lifted|hit|managed|squatted|benched|pressed|pulled|deadlifted|ran|run|rowed|cycled|trained|got|had|finished|completed|rated|were|went|swapped|moved|missed|skipped|averaged)\b|\b(?:your|the) (?:last|previous|best|heaviest|earlier) (?:\w+ ){0,3}(?:was|were|came)\b|\b(?:was|were) (?:your|a|the|on|\d)|\byour [\w ]{2,24} (?:has|have) (?:gone up|gone down|gone from|climbed|improved|come up|dropped)\b|\blast (?:week|time|month|mon|tues|wednes|thurs|fri|satur|sun)\w*(?:'s)?\b[^.!?;]*\b(?:was|were|had|you)\b|\byour (?:best|record)(?! (?:bet|option|choice|move|plan|way))[^.!?;]*\bis\b/i
const DO_AGAIN = /\b(?:aim|try|go for|let'?s|should|do (?:it|that|the)|same again|repeat|match|beat|now|next (?:time|week|session)|you can|you could|you'?ll|we'?ll|i'?ll|today do|tomorrow)\b/i
const WALK = /\bwalk(?:s|ing)?\b/i
/** What may be left standing on its own once something beside it has gone. */
const STANDS = /\b(?:walk\w*|gp|doctor|999|111|sleep\w*|bed|eat\w*|food|meals?|breakfast|lunch|dinner|snacks?|protein|calories|kcal|carbs?|fibre|veg\w*|fruit|water|drink\w*|hydrat\w*|steps?|weigh[- ]?ins?|your (?:last|best)|logged)\b/i

const plain = (s: string) => s.replace(/[\u2018\u2019]/g, "'")
/** Does this sentence give him work, or clear him? Read a clause at a time: "skip the gym, but do some push-ups" is both. */
export function prescribesWhileHeld(sentence: string): boolean {
  const s = plain(sentence).replace(/\*/g, '')
  if (s === plain(GP_FIRST_MESSAGE[1]) || GP_FIRST_MESSAGE.some(p => plain(p).includes(s.trim()) && s.trim().length > 20)) return false
  const waitsAll = WAITS.test(s) && !FALSE_WAIT.test(s)
  if (CLEARED.test(s) && !waitsAll) return true
  let past = false, left = false
  for (const raw of s.split(/(?:[;:,\u2014\u2013]|\s-\s|\bbut\b|\bso\b|\bthen\b|\band then\b)/i)) {
    const c = raw.trim()
    if (!c) continue
    const bare = c.replace(FALSE_NO, ' ')
    const again = DO_AGAIN.test(c)
    // "On Monday you squatted 80 kg, 3 sets of 5": a record goes on being one until a clause says to do something.
    past = DID.test(c) ? !again : past && !again && !/^(?:do|go|start|add|try|get|make|keep|hold|take|finish|push)\b/i.test(c)
    left = LEFT_OUT.test(bare) ? true : left && /^(?:and |or |no |nor )?[\w' -]{0,40}$/i.test(c) && !TO_DO.test(c)
    if (past) continue
    if (DOSE.test(c)) return true
    if (waitsAll || left) continue
    if (HARD.test(bare) || /^(?:and |then )*(?:train|exercise|lift|work ?out)\b/i.test(bare.trim()) || /\b(?:and|then) (?:train|lift|exercise|work ?out)\b/i.test(bare)) return true
    if (TRAIN.test(c) && TO_DO.test(c) && !WALK.test(s) && !GP.test(s) && !/\b(?:rest day|sleep|food|protein|eat\w*|why)\b/i.test(s)) return true
  }
  return false
}
/** A wait that is not one: "before you see your GP, do ...", "even if your GP hasn't". */
const FALSE_WAIT = /\b(?:before (?:you )?(?:see|speak|talk|ring|call|go)\w*[^.!?;]*\b(?:do|try|get|fit|squeeze)\b|even (?:if|before|without)|while you(?:'re| are)? wait\w*|(?<!\b(?:until|once|when|after|if|as soon as) )your (?:gp|doctor) (?:says|said|has said) you(?:'re| are)|no need to (?:wait|see|hold)|(?:don'?t|needn'?t) (?:need to |have to )?(?:wait|see)|now (?:that )?your (?:gp|doctor))\b/i

const TAIL = /(?:\s*\[[A-Z_]+(?::[^\]]*)?\])+\s*$/
/** The reply he may see while he waits, and whether anything was taken out. `line`: the app's own held sentence. */
export function withinGpHold(reply: string, line: string): { reply: string; removed: string[] } {
  if (!reply || !reply.trim()) return { reply, removed: [] }
  const tail = reply.match(TAIL)?.[0] ?? '', body = tail ? reply.slice(0, reply.length - tail.length) : reply
  // Each line, then each sentence of it; the breaks are kept so what stays reads as it was written.
  const units = body.split(/(\n+|(?<=[.!?])\s+(?=[^\s]))/)
  const removed: string[] = []
  const gone = units.map((u, i) => i % 2 === 0 && !!u.trim() && prescribesWhileHeld(u) && removed.push(u.trim()) > 0)
  const chips = tail.replace(/\[QUICK_REPLIES:([^\]]*)\]/g, (_all, list: string) => {
    const kept = list.split('|').map(c => c.trim()).filter(c => c && !prescribesWhileHeld(c.replace(/^"|"$/g, '')) && !HARD.test(c))
    return kept.length > 0 ? `[QUICK_REPLIES: ${kept.join(' | ')}]` : ''
  })
  if (removed.length === 0) return { reply: chips === tail ? reply : body.trimEnd() + (chips.trim() ? `\n${chips.trim()}` : ''), removed }
  // WHAT IS LEFT MUST STAND ALONE: a sentence about a walk, food, sleep, water or his GP. An opener, a lead-in, a question or the
  // rest between sets of something no longer there goes with it.
  const keep = units.map((u, i) => (i % 2 === 1 ? '' : gone[i] || !STANDS.test(u) || /[:?]\s*$/.test(u) || /^\s*(?:it|that|this|these|they|then|also|and|plus)\b/i.test(u) ? null : u.trim()))
  const rest = keep.filter((u): u is string => !!u && u.length > 0).join(' ')
  const said = rest.includes(line) ? rest : [rest, line].filter(Boolean).join('\n\n')
  return { reply: said + (rest && chips.trim() ? `\n${chips.trim()}` : ''), removed }
}

const holdLine = (context: unknown): string | null => {
  const say = (context as { gp_hold?: unknown } | null | undefined)?.gp_hold
  return typeof say === 'string' && say ? (isGpHoldSay(say) ? say : GP_FIRST_MESSAGE[1]) : null
}
/** The pass on the server's response: the reply's words only. */
export async function withinGpHoldResponse(res: Response, request: unknown): Promise<Response> {
  const line = holdLine((request as { context?: unknown } | null)?.context)
  if (!line) return res
  const body = await res.clone().json().catch(() => null) as { reply?: unknown } | null
  if (!body || typeof body.reply !== 'string') return res
  const fixed = withinGpHold(body.reply, line)
  if (fixed.reply === body.reply) return res
  console.log(`gp-hold removed=${fixed.removed.length}`)
  return new Response(JSON.stringify({ ...body, reply: fixed.reply }), { status: res.status, headers: res.headers })
}

/** THE FACTS THAT CONTRADICT THE HOLD are not sent to the model: the app's recommended days and length, cardio, lifts that fit, a run. */
export function contextWhileHeld<T extends Record<string, unknown>>(context: T): T {
  if (!holdLine(context)) return context
  const profile = context.profile && typeof context.profile === 'object' ? { ...(context.profile as Record<string, unknown>), exercises_that_fit: '' } : context.profile
  return { ...context, profile, recommendations_line: '', cardio_days_line: '', enjoyed_training_line: '', conditioning_line: '', offer_running_goal: false, running_goal: '',
    training_days_count: null, session_duration_preference: null, workout_split_preference: null, patterns_seen: null, lift_doses: null }
}
