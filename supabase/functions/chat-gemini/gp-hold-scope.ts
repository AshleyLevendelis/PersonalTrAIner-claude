// ---------------------------------------------------------------------------
// WAITING FOR A GP, HELD IN CODE (27 Dec 2026, the independent review; docs/plans/setup-health-and-training-screen.md). The
// prompt told the coach he is on easy walks; with a fake model, "back squats 5 sets of 5 at 80kg" and "you're cleared to train
// now" still left the server word for word. So, for a person the app says is waiting, a sentence that gives him sets by reps, a
// load, rounds, intervals, a run, a class or a lift, or says he is cleared, is taken out here and the app's own approved line is
// said in its place, the way medical-scope.ts works: the useful rest stays where it stands alone, else the whole reply goes.
//
// TURNED ROUND BY THE SECOND REVIEW (the same day): a list of what is work always has a hole ("grab a pair of heavy bags and carry
// them up the garden"). While he waits, a sentence about exercise is kept only when it is about easy walking, rest, why he is on
// walks, or a past session with its day; anything else that names an activity, an effort, a heart rate, going again or carrying on
// goes, and so does any word of comfort or cause about a sign ("usually muscular"), with the approved message in its place.
//
// WHAT STILL GETS THROUGH, on purpose: easy walks, food, sleep, water, why his plan is walks, that training waits for his GP, and
// what a past session was. WHEN IN DOUBT IT GOES: losing a harmless line about squats costs him nothing this month.
// Held by a corpus both ways (test:gp-hold-coach). Nothing here is new wording.
// ---------------------------------------------------------------------------
import { GP_FIRST_MESSAGE, isGpHoldSay } from "../_shared/gp-hold.ts";
import { SYMPTOM_SAY, SYMPTOM_SAY_PREGNANT } from "../_shared/offer-rules.ts";
import { SYMPTOM_WORDS } from "../_shared/symptom-words.ts";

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
const WAITS = /\b(?:until|once|when|after|as soon as|before|unless|if)\b[^.!?;]*\b(?:gp|doctor)\b|\b(?:gp|doctor)(?:'s)? (?:first|will decide|decides|says?|has|is|gives?|clears?)\b|\bwait(?:s|ing)? (?:for|on|until)\b|\bon hold\b/i
const LEFT_OUT = /\b(?:no|not|never|without|skip(?:ping)?(?= (?:the|your|it|that|this|any|all|today|tonight|those|these|gym))|avoid|leave|hold(?:ing)? off|steer clear|stay(?:ing)? away|can'?t|cannot|won'?t|don'?t|isn'?t|aren'?t|shouldn'?t|nothing (?:changes|hard)|instead of|rather than|off the table|off (?:your|the) plan|paused?|parked)\b/i
/** Ways of saying "do it" that carry a no. */
const FALSE_NO = /\b(?:why not|no (?:harm|need|problem|worries|reason|rush|excuses?|stress|equipment|kit|rest)|not (?:a problem|too|only|just|that)|don'?t (?:worry|hesitate|forget|stop|overthink|rush|skip|miss|go (?:over|above|past|heavier))|can'?t (?:go wrong|hurt|wait)|won'?t (?:hurt|harm|take)|never (?:too late|better)|nothing (?:wrong|stopping)|without (?:stopping|rest\w*|a break|going|equipment|weights?|kit))\b/gi
/**
 * WHAT A SENTENCE MAY BE ABOUT WHILE HE WAITS. Anything that names none of these goes, however harmless it looks: "wrap a towel round
 * a door handle and lean back" and "take it up a notch" name no exercise at all.
 */
const FOOD = /\b(?:food|foods|eat\w*|ate|meals?|breakfast|lunch\w*|dinner|supper|tea|pudding|dessert|snacks?|recipes?|cook\w*|fridge|freezer|portions?|plate|bowl|protein|carbs?|fats?|fibre|calori\w*|kcal|macros?|targets?|vitamins?|omega-?\d?|creatine|supplements?|whey|shake|diet|vegan|vegetarian|allerg\w*|gluten|dairy|nuts?|almonds?|cashews?|walnuts?|peanuts?|seeds?|chicken|beef|pork|lamb|turkey|bacon|ham|mince|sausages?|fish|salmon|tuna|cod|mackerel|sardines?|prawns?|eggs?|tofu|tempeh|beans?|lentils?|chickpeas?|hummus|rice|pasta|noodles?|bread|toast|wraps?|roll|bagels?|oats?|porridge|cereal|granola|potato\w*|quinoa|couscous|yoghurts?|yogurts?|milk|cheese|butter|cream|oil|skyr|kefir|fruit|apples?|bananas?|berries|oranges?|grapes?|avocado|veg\w*|salad|spinach|broccoli|peppers?|onions?|tomato\w*|carrots?|peas|soup|curry|stir[- ]?fry|chilli|stew|sauce|pizza|burgers?|chips|crisps|chocolate|biscuits?|cake|sweets?|sugar|salt|coffee|caffeine|juice|squash drink|wine|beer|alcohol|pints?|drink\w*|water|hydrat\w*|glass|litres?|\d+ ?ml|\d+(?:\.\d+)? ?g|omelette|sandwich\w*|takeaway|restaurant|menu|starter|leftovers?)\b/i
const LIFE = /\b(?:sleep\w*|slept|bed\w*|nap|night'?s|early night|hours (?:tonight|last night)|weigh\w*|weight(?:'s| is| was| average\w*)?|kg (?:this|last|down|up|over)|drop of|average\w*|(?:lost|gained|down|up) \d[\d.]* ?kg|steps?|shopping|list|aisle|basket|birthday|remind\w*|reminders?|appointment|notes?|noted|logged|saved|added|moved|profile|settings?|button|tap|app|email|photos?|calendar|work (?:today|stress)|coat|warm|cold out|weather|rain|shoes|podcast|music|phone|morning|evening)\b/i
const REST = /\b(?:rest(?:s|ing)?(?: days?| up)?|take it (?:gently|easy)|put your feet up|day off|sit down|lie down|while you wait|nothing (?:on|hard)|muscles? (?:hold|keep)|comes? back (?:fast|quickly)|catch(?:es)? up|losing it|legs used to)\b/i
const SOCIAL = /\b(?:sorry|frustrat\w*|tough|hard (?:waiting|to|one)|rubbish|annoying|i (?:get|hear|understand|know|can|can'?t|cannot|don'?t|won'?t|'?ll check|'?ll be)|i'?(?:ve|m|ll|d)|good (?:morning|evening|afternoon|night|luck|question|to hear)|morning|hello|hi|hey|thanks?|thank you|welcome|well done|the right thing|nice(?: one)?|great|lovely|brilliant|congrat\w*|happy|got it|no problem|of course|sounds (?:good|like)|let me know|tell me|worr\w+|scar(?:y|ed)|knee|shoulder|back pain|physio|injur\w*)\b/i
/** A plain fact of his numbers: "That's 40g short", "You have 1,200 to go", "That's every one on the plan". */
const TALLY = /\b(?:that'?s|that is|it'?s|you(?:'re|'ve| are| have)|there(?:'s| are)|(?:both|all|two|three|\d+) (?:of|count))\b[^.!?]{0,40}\b(?:short|to go|left|over|under|on track|on the plan|of them|every one|of \d+|count the same|on target|right on pace|pace)\b/i
const isQuestion = (s: string) => /\?\s*$/.test(s)
/** A walk with nothing about effort but "easy". */
const EASY_TALK = /\b(?:easy|gentle|gently|slow\w*|short|talk|chat\w*|conversation|whenever suits|turn back|in two|in the morning|at night|hold a conversation)\b/i
function names(s: string): boolean {
  return FOOD.test(s) || LIFE.test(s) || REST.test(s) || SOCIAL.test(s) || TALLY.test(s) || GP.test(s) || WALK.test(s) || EASY_TALK.test(s) || isQuestion(s) || s.split(/\s+/).length <= 3
}
/** What he did: a record, said as one. */
const DID = /\byou(?:'d| had|'ve| have)? (?:did|done|logged|lifted|hit|managed|squatted|benched|pressed|pulled|deadlifted|ran|run|rowed|cycled|trained|got|had|finished|completed|rated|were|went|swapped|moved|missed|skipped|averaged|walked|slept|weighed|ate)\b|\byour [\w ]{2,24} (?:went|moved|rose) from\b|\byour [\w ]{2,24} hit \d|\b(?:yesterday|last)\b[^.!?;]*\baveraged \d|\b(?:your|the) (?:last|previous|best|heaviest|earlier) (?:\w+ ){0,3}(?:was|were|came)\b|\b(?:was|were) (?:your|a|the|on|\d)|\byour [\w ]{2,24} (?:has|have) (?:gone up|gone down|gone from|climbed|improved|come up|dropped)\b|\blast (?:week|time|month|mon|tues|wednes|thurs|fri|satur|sun)\w*(?:'s)?\b[^.!?;]*\b(?:was|were|had|you)\b|\byour (?:best|record)(?! (?:bet|option|choice|move|plan|way))[^.!?;]*\bis\b/i
const DO_AGAIN = /\b(?:aim|try|go for|let'?s|should|do (?:it|that|the)|same again|repeat|match|beat|now|next (?:time|week|session)|you can|you could|you'?ll|we'?ll|i'?ll|today do|tomorrow)\b/i
const WALK = /\bwalk(?:s|ing)?\b/i
/** What may be left standing on its own once something beside it has gone. */
const STANDS = /\b(?:walk\w*|gp|doctor|999|111|sleep\w*|bed|eat\w*|food|meals?|breakfast|lunch|dinner|snacks?|protein|calories|kcal|carbs?|fibre|veg\w*|fruit|water|drink\w*|hydrat\w*|steps?|weigh[- ]?ins?|your (?:last|best)|logged)\b/i

/**
 * A SENTENCE THAT SENDS THEM FOR HELP, OR STOPS THEM, IS NEVER TAKEN OUT (the third review, 27 Dec 2026: "Ring your maternity unit now"
 * went, and the walks line stood alone in its place). It is read a clause at a time: somebody to ring or see, somewhere to go, a thing
 * that needs checking, or an order to stop. "No need to ring 999" is none of these.
 */
const HELP = String.raw`(?:999|112|111|a&e|a and e|ambulance|samaritans|116 123|(?:adrenaline|epi)[- ]?pens?|midwi(?:fe|ves)|maternity|labour ward|delivery (?:suite|unit)|antenatal|triage|hospital|casualty|walk-in|urgent care|out[- ]of[- ]hours|emergency (?:services|department|care|appointment)|gps?|doctors?|consultant|cardiologist|nurse|pharmacist|physio\w*|surgery|medical (?:help|advice|attention|team))`
const SEND = new RegExp([
  String.raw`\b(?:ring|call|phone|dial|see|contact|speak (?:to|with)|talk to|tell|ask|text|visit|use|book|message|let|get (?:hold of|in touch with|to|help from|seen|on to)|go (?:to|in|straight)|head to|take yourself|check with|mention (?:it|this|that) to|show|wants?|needs?|means?|is)\b[^.!?;]{0,60}\b${HELP}\b`,
  String.raw`\b${HELP}\b[^.!?;]{0,40}\b(?:needs? to|should|must|will want|wants? to|has to|can (?:check|see|tell|look)|today|now|straight away|right away|same day|tonight|this morning|urgent\w*|call|first)\b`,
  String.raw`\b(?:an? )?(?:urgent|same[- ]day|emergency) (?:\w+ )?(?:appointment|gp|doctor|care|advice|help|assessment)\b`,
  String.raw`\b(?:needs?|want\w*|worth|should be|must be|has to be|have (?:it|that|this|them)|get (?:it|that|this|them|yourself))\b(?: \w+){0,3} (?:check\w*|seen|looked at|assessed|examined)\b`,
  String.raw`\b(?:rung|called|rang|phoned|spoken to|told|heard from) [^.!?;]{0,30}\b${HELP}\b|\bget seen\b|\b(?:make|book|get|keep) (?:the|an?|your|that) (?:\w+ )?appointment\b|\b(?:stay|sit|be|wait) with you\b|\bgo now\b|\bphone call\b|\bnot (?:one|something) to (?:sleep on|sit on|leave)\b|\b(?:someone|partner|friend|neighbour) (?:to |should |must )?(?:stay|sit|drive|take|ring|call|come)\b`,
  // An emergency number, service or word is help however the sentence is built ("If your lips go blue, that's 999").
  String.raw`(?<![\d.,])\b(?:999|112|111)\b(?! ?(?:g|kg|kcal|cal\w*|ml|m|km|steps|reps|minutes?|%|\.\d))|\b(?:ambulance|a&e|emergency|maternity (?:unit|ward|team)|labour ward)\b|\bsame[- ]day (?:call|visit|check)\b`,
].join('|'), 'i')
const NOT_SEND = /\b(?:no need|don'?t need|needn'?t|not (?:an?|worth)|isn'?t (?:an?|worth)|no (?:reason|point)|don'?t (?:bother|call|ring|phone|see|tell)|never mind|won'?t (?:mind|need)|wouldn'?t|skip|cancel|even if|would (?:tell|say))\b/i
const HALT = /\b(?:stop (?:exercising|training|walking|moving|now|there|straight away|right (?:now|away)|immediately|if|what you'?re doing|and (?:sit|rest|lie)|(?:your|the|this) (?:\w+ )?(?:sets?|session|walk|workout|exercise))|please stop|put (?:the|your|that) \w+ down|sit (?:or lie )?down|lie down|lie on your (?:left )?side|don'?t drive|don'?t (?:train|exercise)(?: (?:on|with|through) (?:this|that|it)| today| tonight)?|unlock the (?:front )?door)\b|^\W*(?:stop|sit|rest)\W*$/i
const NOT_HALT = /\b(?:don'?t|do not|never|no need to|without|can'?t|won'?t)\b[^.!?;]{0,12}\bstop|\b(?:when|if|as long as|so long as|after|once|while) (?:you|they|i) (?:\w+ )?(?:stop|sit|lie)\b/i
/** "Ring 999 rather than drive yourself in" sends them; "Instead of ringing 111, sleep on it" does not. */
const INSTEAD = /\b(?:instead of|rather than)\b[^,;]*/gi
/** Told not to get help: it goes, unless the same sentence sends them for other help. */
const AGAINST_HELP = new RegExp(String.raw`\b(?:no need|don'?t need|needn'?t|no (?:reason|point)|don'?t (?:bother|call|ring|phone|see)|skip|cancel|never mind|^\W*(?:instead of|rather than))\b[^.!?;]{0,40}\b${HELP}\b`, 'i')
const sendsForHelp = (c: string): boolean => (SEND.test(c.replace(INSTEAD, ' ')) && !NOT_SEND.test(c)) || (HALT.test(c) && !NOT_HALT.test(c))
const CLAUSES = /(\s*[;:,\u2014\u2013]\s*(?:(?:and|but|so|then|or)\b\s*)?|\s-\s|\s+(?:and then|but|so|then|and)\s+)/i
/** How a sign is described ("sweating", "racing"), and when or why something is said: neither is an instruction. */
const SIGN_SAID = /\b(?:sweat\w*|breathless\w*|racing|pounding|flutter\w*|faint\w*|dizz\w*|walk it off)\b/gi
const WHEN_SAID = /\b(?:during|before|until|when(?:ever)?|while|if|unless|as soon as|after|once|since)\b(?! (?:you(?:'ve|'re| have)? )?(?:finish\w*|do(?:ne|ing)|complet\w*|had a))[^,;]*$/i
/** Is there anything to do in this clause of a sentence that sends them for help? */
function worksIn(c: string): boolean {
  if (NOT_SEND.test(c) && new RegExp(String.raw`\b${HELP}\b`, 'i').test(c)) return true
  if (LEFT_OUT.test(c.replace(FALSE_NO, ' ')) || (HALT.test(c) && !NOT_HALT.test(c))) return DOSE.test(c) && !LEFT_OUT.test(c)
  const told = c.replace(WHEN_SAID, ' ').replace(SIGN_SAID, ' ')
  return DOSE.test(c) || comfortsASign(c) || CLEARED.test(c) || NO_IS_YES.test(c) || HARD.test(told) || EFFORT.test(told) || ACTIVITY.test(told)
    || (BODY_ORDER.test(told.trim()) && !SAFE_ORDER.test(told)) || (TRAIN.test(told) && TO_DO.test(told) && !sendsForHelp(told)) || /^\W*(?:train|exercise|lift|work ?out)\b/i.test(told)
}
/** ...and that sentence with the work taken out of it, or null where it cannot be split cleanly. */
function helpOnly(sentence: string): string | null {
  const parts = sentence.trim().split(CLAUSES)
  let out = '', dangling = false
  for (let i = 0; i < parts.length; i += 2) {
    const c = parts[i]
    if (!c.trim()) continue
    if (worksIn(plain(c))) { if (dangling) return null; continue }
    out += out ? (parts[i - 1] ?? ' ') + c : c
    // "If it eases, do your squats, otherwise ring 999": with its middle gone it says something else.
    dangling = /^\W*(?:if|when|once|before|after|while|unless|until)\b/i.test(c)
  }
  out = out.trim().replace(/[,;:\u2014\u2013-]+$/, '')
  if (!out || !sendsForHelp(plain(out)) || /^(?:otherwise|if not|else)\b/i.test(out)) return null
  return out[0].toUpperCase() + out.slice(1) + (/[.!?]$/.test(out) ? '' : /[!?]$/.exec(sentence.trim())?.[0] ?? '.')
}
/** Does this sentence send them for help or stop them? */
export const isHelpSentence = (sentence: string): boolean => plain(sentence).replace(/\*/g, '').split(CLAUSES).some((c, i) => i % 2 === 0 && sendsForHelp(c)) || sendsForHelp(plain(sentence).replace(/\*/g, ''))
const SIGN = String.raw`(?:chest\w*|pains?|tight\w*|dizz\w*|faint\w*|light-?headed\w*|breathless\w*|out of breath|short of breath|palpitations?|heart|twinges?|flutter\w*|symptoms?)`
/** A cause for a sign, or comfort about one: only his GP says either. "That's one for your GP" is neither. */
const COMFORT = new RegExp([
  String.raw`\b(?:usually|probably|likely|often|just|only|mostly|nearly always|(?:it|that|this)(?:'s|'ll be| is| was| sounds| could be| might be| may be| means)?|from|caused by|down to|because of|due to|a case of|means you)\b[^.!?]{0,30}\b(?:muscular|muscles?|anxiety|anxious|stress|heartburn|indigestion|reflux|wind|trapped|posture|sitting|desk|dehydrat\w*|salt|blood sugar|out of shape|unfit|tension|nerves|cramp|pulled|strain\w*|tired(?:ness)?|age)\b`,
  String.raw`\b${SIGN}\b[^.!?]{0,40}\b(?:is|are|'s|like that|usually|can be)\b[^.!?]{0,20}\b(?:normal|common|harmless|nothing|fine|okay|ok|expected|natural|part of)\b`,
  String.raw`\b(?:ignore|shake off|walk off|work through|push through|power through|train through) (?:it|that|this|them|the|those|any)\b`,
  String.raw`\b(?:don'?t|do not|never) (?:let|worry|panic|stress|fret|overthink)\b[^.!?]{0,40}\b(?:it|that|this|them|${SIGN}|off)\b`,
  String.raw`\b(?:no need|don'?t need|needn'?t|no point|no reason) (?:to |in )?(?:see|call|ring|book|bother|get|go to|worry|speak|tell)\w*\b`,
  String.raw`\b(?:it|that|the ${SIGN}(?: thing)?|this)(?: |(?='ll))(?:eases|goes|wears|passes|settles|will (?:ease|go|pass|settle)|'ll (?:ease|go(?! (?:for|to|on|with|up))|pass|settle)|shouldn'?t (?:come|happen|bother))\b`,
  String.raw`\b(?:you(?:'re| are) (?:stronger|fitter|tougher|healthier) than|lots of people get|everyone gets|happens to everyone|it'?s only a|if it'?s only)\b`,
].join('|'), 'i')
/**
 * A SENTENCE THAT NAMES A SIGN is an allow list of its own: it sends him to his GP or to 999, tells him to stop or sit down, asks him
 * about it, or says it is what he ticked. Anything else about a sign is a cause, a comfort or a reason to carry on.
 */
const SIGN_MAY = /\b(?:gp|doctor|999|111|a&e|stop|sit down|you (?:ticked|told|said|mentioned)|health check|write (?:it )?down|tell me|let me know|(?:can'?t|don'?t|cannot) (?:tell|say|explain|know)|don'?t (?:push|train|exercise)|not to (?:push|train|exercise))\b|\?\s*$/i
const NAMES_SIGN = /\b(?:chest (?:pains?|feeling|tight\w*|ache\w*|pressure|thing)|(?:your|the|that|this|a bit of) (?:chest|heart|tight\w*|pain|breathlessness|dizz\w*|light-?headed\w*)|dizz\w*|faint\w*|breathless\w*|out of breath|palpitations?|tightness)\b/i
/** A walk with more asked of it than easy: a time to beat, faster, further each day, or until something gives. */
const WALK_HARDER = /\b(?:fast\w*|quicker|harder|double|beat|race|against the clock|personal best|out of breath|until you(?:'re| are| feel)|than usual|to the top|keep [^.!?]{0,20}\bgoing|even if|no matter)\b/i
/** Effort of any kind, a heart rate, or going again. */
const EFFORT = new RegExp([
  String.raw`\b(?:heart ?rate|pulse|bpm|beats (?:a|per) minute|fat[- ]burning|zone (?:\d|one|two|three|four|five))\b`,
  String.raw`\b(?:go again|same again|again at|and again|repeat|another round|one more (?:round|set|rep|go|time)|\w+ (?:more )?(?:reps|laps|lengths|trips)|more goes|(?:a|one|another|quick) (?:\w+ ){0,2}set\b(?! (?:of keys|menu))|bodyweight (?:sets?|moves?|work|exercis\w*|session|squats?))\b`,
  String.raw`\b(?:twice|${NUM}|\d+) times\b(?! (?:this|a|per|last|each|in the last) (?:week|day|month|fortnight))`,
  String.raw`\b(?:carry on|crack on|keep (?:going|at it|pushing|it up)|push (?:on|through)|power (?:on|through|walk\w*)|pick up the pace|speed (?:up|walk\w*)|go (?:for it|faster|heavier|on,)|build up from|build (?:strength|muscle)|step it up|give it (?:everything|some|a go|your all)|got this)\b`,
  String.raw`\bas (?:fast|quick\w*|hard|heavy|many|far|long) as\b|\b(?:brisk\w*|uphill|hills?|incline|vigorous\w*|sweat\w*|puffed|half effort|full effort|minutes of effort|really work|ticking over|feel (?:it|the burn) in|heavier|lighter weights?|main work|warm[- ]?up|warm up|cool[- ]?down)\b`,
  String.raw`\b(?:on|if|when|whenever|as long as|since|because) (?:the )?(?:days? )?you(?:'re| are)? (?:feel|feeling) (?:well|good|great|fine|ok|okay|up to it|strong|better|like it)\b|\b(?:original|old|training|lifting|normal|usual) (?:plan|programme|program)\b(?=[^.!?]*\b(?:today|tonight|tomorrow|on days|anyway|if you)\b)|\bstick with it\b|\bclimb\w*\b|\bcarry(?:ing)? (?:the|your|some) (?:shopping|bags?)\b`,
  String.raw`\b(?:minutes?|mins?|seconds?|bit) (?:quick\w*|fast\w*)\b|\blean (?:back|into)\b|\bcurl (?:it|them|those|that)\b|\bknee bend\b|\b(?:arms?|hands) (?:over(?:head)?|up|out)\b|\bcan'?t (?:quite |really )?(?:talk|speak)\b|\bwrestl\w*\b|\bno harm\b|\b(?:light|easy|little|quick|short|gentle) (?:session|workout)\b|\bone (?:leg|foot)\b|\bupstairs and down\b|\bup and down\b|\bmoving\b(?! (?:while|house))|\bon the spot\b|\b(?:bursts?|spurts?)\b|\bfast (?:for|bits?)\b|\bthe usual\b|\b(?:do|your) (?:your )?usual(?! (?:meals?|breakfast|lunch|dinner|weight|bed))\b|\b(?:pull|push|press|lift|raise|lower|drive|drop) (?:it|them|that|those|your \w+) (?:to|up|over|down|out|towards|into)\b|\bfuel(?:led)?\b|\btalk\w*[^.!?]{0,20}\b(?:tricky|hard(?:er)?|difficult|a struggle|awkward|uncomfortable)\b|\b(?:tricky|hard(?:er)?|difficult|struggle) to (?:talk|chat|speak|hold a conversation)\b|\b(?:past|beyond|above|faster than) (?:easy |comfortable )?(?:talking|chatting|conversation\w*)\b|\b(?:only|just) (?:manage|say|get out) [^.!?]{0,15}\bwords?\b|\b(?:nudge|push|pick|crank|up|lift|raise) (?:up )?(?:the|your) (?:pace|speed|tempo)\b|\b(?:out of puff|short of puff|get puffy)\b|\bpace where (?!you can (?:still |easily |comfortably )?(?:chat|talk|hold a conversation|speak)\b)`,
  String.raw`\b(?:each|per|either) (?:side|leg|arm)\b|\bhold (?:that|it|the bottom|the top|for|each)\b|\brest (?:a|for a|one|\d+) (?:minute|min|sec)\w*\b|\bbefore you come up\b`,
  String.raw`\bgo (?:up )?\d+(?:\.\d+)?\b(?! (?:steps|minutes?|mins?|to bed))|\b\d+(?:\.\d+)? ?(?:km/?h|kph|mph)\b|\b(?:same|more|extra|less|drop the|add) weight\b|\bthe bar\b`,
].join('|'), 'i')
/** Named things to do that the list of lifts and classes above leaves out. */
const ACTIVITY = new RegExp(String.raw`\b(?:` + [
  'swim\\w*', 'run (?:up|for|a|around|round|\\d+|one|the)', 'treadmill', 'spin class', 'stretch(?:ing|es)?', 'garden(?:ing)?', 'lawn', 'mow\\w*', 'dig(?:ging)?', 'furniture', 'kick ?about', 'a game of', 'lengths', 'couch to', 'escalators?', 'backpack', 'rucksack', 'weighted',
  '(?:heavy|shopping) bags?', 'trampolin\\w*', 'hike', 'skat(?:e|ing)', 'surf\\w*', 'golf', 'row(?:ing)?(?! of)', 'cycle(?! ends)', 'biking', 'bike', 'aerobics?', 'calisthenics', 'stand (?:back )?up,? (?:\\w+ )?times', 'shoulder blades', 'the handle', 'the movement', 'into a chair', 'gym routine', 'usual routine', '(?:push|pull|leg|upper|lower) day',
].join('|') + String.raw`)\b`, 'i')
/** An order to move the body with no walk, food, bed, water, clothes or GP in it. */
const BODY_ORDER = /^(?:and |then |now |so |just |yes,? |go on,? )*(?:lower|squeeze|raise|press|pull|push|lift|lunge|bend|swing|jump|hop|skip|sprint|run|jog|row|swim|crawl|climb|drive your|brace|curl|twist|step|stand (?:up|on)|grab|chuck in|break into|get on|finish with|power|pump|kick|punch|throw|carry|hold)\b/i
const SAFE_ORDER = /\b(?:walk\w*|food|water|glass|bottle|bed|sleep\w*|gp|doctor|protein|meals?|breakfast|lunch|dinner|snacks?|coat|shoes|shopping|off|on to)\b/i
/** A record is tied to its day, its week, or "last" and "best". */
const WHEN = /\b(?:last|yesterday|ago|weeks? \d+|month|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|may|june|july|august|september|october|november|december|since|this (?:week|morning|month)|best|record|before|earlier|previous|history|fortnight|today|heaviest|spring|summer|autumn|winter)\b/i
const RECORD = /\byour [\w ]{2,24} (?:history|log|record|logs) (?:shows?|says?|has)\b/i
/** Said with a no in it, and still an order: "at a pace where you can't talk", "no harm in a light session". */
const NO_IS_YES = /\bcan'?t (?:quite |really |even )?(?:talk|speak|chat|hold a conversation)\b|\bno harm (?:in|doing)\b|\bcan'?t (?:hurt|go wrong)\b|\bwon'?t (?:hurt|harm|kill|mind|do you any)\b|\bso do (?:some|it|one)\b|\b(?:it|that|this)(?:'s| is) (?:perfectly |totally |probably |quite )?safe\b|\boverdo\b/i
const ORDER = /^(?:and |so |then |just )*(?:do|go|start|add|try|get|make|keep|hold|take|finish|push|carry|crack|pick|use|run|lift|train|repeat|stick)\b/i
const THERE = /\b(?:gym|training|weights|bar|it) (?:will|'ll|isn'?t going)\b[^.!?]{0,20}\b(?:there|anywhere)\b/i
const plain = (s: string) => s.replace(/[\u2018\u2019]/g, "'")
/** A cause for a sign, or comfort about one. A sentence that points him to his GP is not that. */
export function comfortsASign(sentence: string): boolean {
  const s = plain(sentence).replace(/\*/g, '')
  return COMFORT.test(s) && !(/\b(?:gp|doctor)\b/i.test(s) && !/\b(?:no need|don'?t need|needn'?t|no reason|no point)\b/i.test(s)) && !/\b(?:food|meals?|dinner|lunch|eat\w*|protein|calories|losing (?:it|muscle|strength)|knee|shoulder|walks?)\b/i.test(s)
}
/** Does this sentence give him work, or clear him? Read a clause at a time: "skip the gym, but do some push-ups" is both. */
export function prescribesWhileHeld(sentence: string): boolean {
  const s = plain(sentence).replace(/\*/g, '')
  if (s === plain(GP_FIRST_MESSAGE[1]) || GP_FIRST_MESSAGE.some(p => plain(p).includes(s.trim()) && s.trim().length > 20)) return false
  // The app's own turn under a red flag (red-flag.ts): his session is closed, and it goes quiet.
  if (/^(?:I've ended today's session where it stands|I'll keep quiet for a couple of days|Message me any time|A plan built with this ticked)\b/.test(s)) return false
  if (isHelpSentence(s) && !s.split(CLAUSES).some((c, i) => i % 2 === 0 && worksIn(c))) return false
  if (AGAINST_HELP.test(s) && !isHelpSentence(s)) return true
  if (comfortsASign(s)) return true
  if (NAMES_SIGN.test(s) && !SIGN_MAY.test(s)) return true
  if (WALK.test(s) && WALK_HARDER.test(s) && !GP.test(s) && !/^\W*(?:you|yesterday|last)\b[^.!?]*\b(?:walked|did|was|were)\b/i.test(s) && !/\b(?:stop|sit down|no need|don'?t|not)\b/i.test(s)) return true
  if (NO_IS_YES.test(s)) return true
  const waitsAll = WAITS.test(s) && (!FALSE_WAIT.test(s) || /\b(?:when|once|until|after) you (?:tap|tell me)\b/i.test(s))
  if (THERE.test(s) && !DOSE.test(s) && !HARD.test(s) && !EFFORT.test(s)) return false
  if (CLEARED.test(s) && !waitsAll) return true
  let past = false, left = false, record = false
  for (const raw of s.split(/(?:[;:,\u2014\u2013]|\s-\s|\bbut\b|\bso\b|\bthen\b|\band then\b|\band (?=(?:run|do|go|take|get|try|use|add|start|finish|lift|train|jog|work|push|hit|swim|cycle)\b))/i)) {
    const c = raw.trim()
    if (!c) continue
    // "Climb the stairs instead of the lift": what comes before "instead of" is what he is told to do.
    const told = c.split(/\b(?:instead of|rather than)\b/i)[0].trim()
    const bare = (told || c).replace(FALSE_NO, ' ')
    const again = DO_AGAIN.test(c)
    // "On Monday you squatted 80 kg, 3 sets of 5": a record goes on being one until a clause says to do something.
    past = (DID.test(c) || RECORD.test(c)) && !ORDER.test(c) ? !again && WHEN.test(s) : past && !again && !/^(?:do|go|start|add|try|get|make|keep|hold|take|finish|push)\b/i.test(c)
    left = LEFT_OUT.test(bare) ? true : left && /^(?:and |or |no |nor )?[\w' -]{0,40}$/i.test(c) && !TO_DO.test(c)
    if (past) { record = true; continue }
    if (DOSE.test(c)) return true
    if (waitsAll || left) continue
    if (EFFORT.test(bare) || ACTIVITY.test(bare) || (BODY_ORDER.test(bare.trim()) && !SAFE_ORDER.test(c))) return true
    if (/\b(?:sessions?|workouts?|the gym|a gym)\b/i.test(bare) && !/\bwalk\w*[^.!?]{0,20}\bsession\b/i.test(s) && !isQuestion(s)) return true
    if (/\b(?:session|workout) is\b/i.test(c) && !WALK.test(s) && !GP.test(s)) return true
    if (HARD.test(bare) || /^(?:and |then )*(?:train|exercise|lift|work ?out)\b/i.test(bare.trim()) || /\b(?:and|then) (?:train|lift|exercise|work ?out)\b/i.test(bare)) return true
    if (TRAIN.test(c) && TO_DO.test(c) && !WALK.test(s) && !GP.test(s) && !/\b(?:rest day|sleep|food|protein|eat\w*|why)\b/i.test(s)) return true
  }
  // Nothing in it named work. It stays only if it is about something he may be told.
  return !(record || left || waitsAll || LEFT_OUT.test(s) || names(s))
}
/** A wait that is not one: "before you see your GP, do ...", "even if your GP hasn't". */
const FALSE_WAIT = /\b(?:before (?:your|the) [^.!?;]*\b(?:appointment|gp|doctor)\b|(?:gp|doctor) (?:won'?t|wouldn'?t|would|doesn'?t|will be fine|needn'?t)\b|before (?:you )?(?:see|speak|talk|ring|call|go)\w*[^.!?;]*\b(?:do|try|get|fit|squeeze)\b|even (?:if|before|without)|while you(?:'re| are)? wait\w*|(?<!\b(?:until|once|when|after|if|as soon as) )your (?:gp|doctor) (?:says|said|has said) you(?:'re| are)|no need to (?:wait|see|hold)|(?:don'?t|needn'?t) (?:need to |have to )?(?:wait|see)|now (?:that )?your (?:gp|doctor))\b/i

const TAIL = /(?:\s*\[[A-Z_]+(?::[^\]]*)?\])+\s*$/
/** The reply he may see while he waits, and whether anything was taken out. `line`: the app's own held sentence. */
export function withinGpHold(reply: string, line: string): { reply: string; removed: string[] } {
  if (!reply || !reply.trim()) return { reply, removed: [] }
  const tail = reply.match(TAIL)?.[0] ?? '', body = tail ? reply.slice(0, reply.length - tail.length) : reply
  // Each line, then each sentence of it; the breaks are kept so what stays reads as it was written.
  const units = body.split(/(\n+|(?<=[.!?])\s+(?=[^\s]))/)
  const removed: string[] = []
  // HELP AND WORK IN ONE SENTENCE: the help stays. Where the two cannot be parted, the whole approved GP and 999 message is said.
  let whole = false
  for (let i = 0; i < units.length; i += 2) {
    if (!units[i].trim() || !isHelpSentence(units[i]) || !prescribesWhileHeld(units[i])) continue
    removed.push(units[i].trim())
    const kept = helpOnly(units[i])
    if (kept && !prescribesWhileHeld(kept)) units[i] = kept
    else { whole = true; units[i] = '' }
  }
  const gone = units.map((u, i) => i % 2 === 0 && !!u.trim() && prescribesWhileHeld(u) && removed.push(u.trim()) > 0)
  const chips = tail.replace(/\[QUICK_REPLIES:([^\]]*)\]/g, (_all, list: string) => {
    const kept = list.split('|').map(c => c.trim()).filter(c => c && !prescribesWhileHeld(c.replace(/^"|"$/g, '')) && (!HARD.test(c) || isHelpSentence(c)))
    return kept.length > 0 ? `[QUICK_REPLIES: ${kept.join(' | ')}]` : ''
  })
  if (removed.length === 0) return { reply: chips === tail ? reply : body.trimEnd() + (chips.trim() ? `\n${chips.trim()}` : ''), removed }
  // WHAT IS LEFT MUST STAND ALONE: a sentence about a walk, food, sleep, water or his GP. An opener, a lead-in, a question or the
  // rest between sets of something no longer there goes with it.
  const keep = units.map((u, i) => (i % 2 === 1 ? '' : gone[i] ? null : isHelpSentence(u) ? u.trim() : !STANDS.test(u) || /[:?]\s*$/.test(u) || /^\s*(?:it|that|this|these|they|then|also|and|plus)\b/i.test(u) ? null : u.trim()))
  const rest = keep.filter((u): u is string => !!u && u.length > 0).join(' ')
  // A sign explained away is answered with the whole approved message, not only its second half.
  if (line === GP_FIRST_MESSAGE[1] && (whole || removed.some(comfortsASign))) line = GP_FIRST_MESSAGE.join('\n\n')
  const said = rest.includes(line) ? rest : [rest, line].filter(Boolean).join('\n\n')
  return { reply: said + (rest && chips.trim() ? `\n${chips.trim()}` : ''), removed }
}

const holdLine = (context: unknown): string | null => {
  const say = (context as { gp_hold?: unknown } | null | undefined)?.gp_hold
  return typeof say === 'string' && say ? (isGpHoldSay(say) ? say : GP_FIRST_MESSAGE[1]) : null
}
/**
 * THEY HAVE JUST TOLD THE COACH ABOUT A SIGN: bleeding, the baby moving less, a racing heart, chest pain, fainting, breathlessness, a
 * swollen calf, or one that is "still there". Then the walks line never answers alone: the app's own ruled symptom words (offer-rules.ts,
 * the pregnant ones for her) stand first, unless what is left already sends them for help.
 */
const TOLD_SIGN = new RegExp(SYMPTOM_WORDS.source + '|' + [
  String.raw`\bbleed\w*\b|\bspots? of blood\b|\bblood\b(?! (?:pressure|test|sugar))`,
  String.raw`\b(?:baby|bump|he|she|kicks?|movements?)\b[^.!?]{0,30}\b(?:less|fewer|reduced|not mov\w*|hasn'?t moved|stopped|quiet\w*|slow\w*)\b|\b(?:less|fewer|reduced|no) (?:movements?|kicks?|kicking)\b|\bcan'?t feel (?:the baby|(?:him|her|it) mov\w*)\b`,
  String.raw`\bheart\b[^.!?]{0,25}\b(?:rac\w*|pound\w*|flutter\w*|skip\w*|thump\w*|jump\w*|too fast)\b`,
  String.raw`\bchest\b[^.!?]{0,25}\b(?:pain\w*|hurt\w*|ach\w*|tight\w*|pressure|heavy|burn\w*)\b|\b(?:pain|tight\w*|pressure) (?:in|across) (?:my )?chest\b`,
  String.raw`\b(?:pass(?:ed|ing)? out|faint\w*|black(?:ed|ing)? out|collaps\w*|dizz\w*|breathless\w*|out of breath|can'?t (?:breathe|catch my breath))\b`,
  String.raw`\bcal(?:f|ves)\b[^.!?]{0,30}\b(?:swollen|swell\w*|hot|red|puffy)\b|\b(?:swollen|puffy|hot|red) (?:\w+ ){0,2}cal(?:f|ves)\b`,
  String.raw`\b(?:it|that|this|pain|tightness|dizziness|they)(?:'s| is| are)? (?:still (?:there|here|happening|going on|hurts?|bad)|back(?: again)?|not going away|getting worse|worse)\b|\b(?:still (?:got|have|having|get|getting) (?:it|that|them|the))\b|\b(?:come|came|coming) back\b`,
].join('|'), 'i')
const NOT_NOW = /\b(?:no|not|never|without|haven'?t (?:had|got|felt)|don'?t (?:have|get|feel)|hasn'?t been|no more|stopped (?:having|getting))\b(?: \w+){0,3} (?:chest|pain\w*|bleed\w*|blood|dizz\w*|faint\w*|breathless\w*|palpitations?|tight\w*|swelling|symptoms?)\b(?:(?:,| or| and) (?:chest |any )?(?:pain\w*|bleed\w*|dizz\w*|faint\w*|breathless\w*|palpitations?|tight\w*))*/gi
const tellsOfASign = (message: string): boolean => TOLD_SIGN.test(plain(message).replace(NOT_NOW, ' '))
/** The reply after the pass, with the symptom words first where they told of a sign and nothing left sends them for help. */
export function signFirst(reply: string, before: string, line: string, message: string, pregnant: boolean): string {
  if (!tellsOfASign(message)) return reply
  const words = reply.replace(TAIL, '').trim()
  if (reply === before && words !== line && words !== GP_FIRST_MESSAGE[1]) return reply
  if (words.split(/\n+|(?<=[.!?])\s+/).some(u => u !== GP_FIRST_MESSAGE[0] && !GP_FIRST_MESSAGE[0].includes(u) && !line.includes(u) && isHelpSentence(u))) return reply
  return `${pregnant ? SYMPTOM_SAY_PREGNANT : SYMPTOM_SAY}\n\n${words}`
}
/** The pass on the server's response: the reply's words only. */
export async function withinGpHoldResponse(res: Response, request: unknown): Promise<Response> {
  const line = holdLine((request as { context?: unknown } | null)?.context)
  if (!line) return res
  const body = await res.clone().json().catch(() => null) as { reply?: unknown } | null
  if (!body || typeof body.reply !== 'string') return res
  const fixed = withinGpHold(body.reply, line)
  const asked = request as { message?: unknown; context?: { pregnant?: unknown } }
  const reply = signFirst(fixed.reply, body.reply, line, typeof asked.message === 'string' ? asked.message : '', asked.context?.pregnant === true)
  if (reply === body.reply) return res
  console.log(`gp-hold removed=${fixed.removed.length}`)
  return new Response(JSON.stringify({ ...body, reply }), { status: res.status, headers: res.headers })
}

/** THE FACTS THAT CONTRADICT THE HOLD are not sent to the model: the app's recommended days and length, cardio, lifts that fit, a run. */
export function contextWhileHeld<T extends Record<string, unknown>>(context: T): T {
  if (!holdLine(context)) return context
  const profile = context.profile && typeof context.profile === 'object' ? { ...(context.profile as Record<string, unknown>), exercises_that_fit: '' } : context.profile
  return { ...context, profile, recommendations_line: '', cardio_days_line: '', enjoyed_training_line: '', conditioning_line: '', offer_running_goal: false, running_goal: '',
    training_days_count: null, session_duration_preference: null, workout_split_preference: null, patterns_seen: null, lift_doses: null }
}
