// EVERY OFFER PASSES ONE CHECKPOINT: stage 1 of his plan (docs/plans/coach-reaches-everything.md, his "Build stage 1",
// 17 Nov 2026; his ruling "Coach answers"). Holds: every tool the coach has carries a rule; the three word rules read
// his message right (his own "this evening" among them); the app's sentences; and the wiring on both sides, in front of
// every tool's own branch. The real function is driven by verify:chat-silent-tools, the screen by verify:chat-one-off-sport.
import { readFileSync } from 'node:fs'
import { OFFER_RULES, CARD_KIND_TOOL, COACH_ACTIONS, PAIN_EXEMPT, SYMPTOM_SAY, SYMPTOM_SAY_PREGNANT, painGated, mentionsPain, isOneOffMention, saysForGood, offerWordsProblem, asksToPause, exchangeUserTurns } from '../src/lib/offer-rules'
import { SYMPTOM_WORDS } from '../src/lib/symptom-words'
import { urgentSymptomLine } from '../src/lib/coach-down-answer'
import { isHedged } from '../src/lib/definite-mention'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail)})` : ''}`) }
}
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

console.log('1. Every tool the coach has carries a rule')
const server = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
const tools = [...server.matchAll(/^ {4}name: "([a-z_]+)",$/gm)].map(m => m[1])
check('the coach\'s tools are read off its declarations (and there are many)', tools.length >= 50, tools.length)
const missing = tools.filter(t => !(t in OFFER_RULES))
check('every tool has a rule: a new tool cannot ship unchecked', missing.length === 0, missing)
const stale = Object.keys(OFFER_RULES).filter(t => !tools.includes(t))
check('no rule names a tool the coach does not have', stale.length === 0, stale)
const noReason = Object.entries(OFFER_RULES).filter(([, r]) => 'none' in r && !(r.none ?? '').trim()).map(([t]) => t)
check('a tool with no words rule says what checks it instead', noReason.length === 0, noReason)
const ruled = Object.entries(OFFER_RULES).filter(([, r]) => 'words' in r).map(([t]) => t)
check('the lasting changes, the one-day changes and the something-on-a-day ones are all ruled',
  ['propose_concurrent_activity', 'propose_schedule_change', 'propose_session_length', 'ban_exercise', 'propose_volume_change',
    'propose_session_shorten', 'propose_session_kind_today', 'propose_rest_day', 'propose_session_move', 'propose_cardio_session'].every(t => ruled.includes(t)), ruled)

// EVERY CARD THE APP CAN RECEIVE IS RULED TOO (17 Nov 2026): the app's backstop reads the card's kind, which is not
// always the tool's name. Card kinds are read off the server's `kind: "propose_..."` returns, not listed by hand.
// A GOAL IS LASTING BY ITS NATURE (exam 17 Nov 2026): "start building muscle instead" had been refused as a one-off.
check('a goal change is never refused as a one-off ("...instead")', offerWordsProblem('propose_goal_change', 'I want to stop cutting and start building muscle instead', { hedged: false }) === null)
const cardKinds = [...new Set([...server.matchAll(/kind: "(propose_[a-z_]+)"/g)].map(m => m[1]))]
check('the card kinds are read off the server (and there are many)', cardKinds.length >= 40, cardKinds.length)
const unruledCards = cardKinds.filter(k => !(k in OFFER_RULES) && !(CARD_KIND_TOOL[k] in OFFER_RULES))
check('every card kind the app can receive reaches a rule', unruledCards.length === 0, unruledCards)
check('a ban card is held to the ban tool\'s rule on the app\'s side ("not today" is not "never")',
  offerWordsProblem('propose_exercise_ban', "I don't want to do squats today", { hedged: false })?.rule === 'standing')

console.log('\n2. One occasion (a lasting change is not offered)')
for (const m of ['Im doing myay thai this evening', 'Going to boxing tonight', 'playing football tomorrow',
  "I'm doing Muay Thai instead of legs today", 'doing a spin class this morning', 'Muay Thai later on', "I don't have bands today"]) {
  check(`one-off: "${m}"`, isOneOffMention(m))
}
for (const m of ['I do Muay Thai every Tuesday', 'I also do Muay Thai on Tuesday and Thursday evenings',
  'I play five-a-side every Wednesday night', 'I run with a club on Saturday mornings', 'I box twice a week',
  "Muay Thai's on Tuesdays, so tonight too", "I'm doing Muay Thai tonight, I go every Tuesday",
  'I want to switch to building muscle starting today', "My knee's been bad for weeks and it hurt again today", 'I usually go to judo, going tonight']) {
  check(`not a one-off: "${m}"`, !isOneOffMention(m))
}
check('no time said at all is not called a one-off (the coach asks)', !isOneOffMention('I do Muay Thai on Tuesday') && !isOneOffMention(''))

console.log('\n3. From now on (a one-day change is not offered)')
for (const m of ['I only have 45 minutes from now on', 'make Fridays rest days', 'move my sessions to Thursdays going forward',
  'every week I need a lighter Friday', 'make it shorter for the rest of the plan', 'I want it this way permanently']) {
  check(`for good: "${m}"`, saysForGood(m))
}
for (const m of ['I only have 45 minutes today', 'make today a rest day', 'my knee always hurts on squats, can we go lighter today', 'move today to Thursday']) {
  check(`one day: "${m}"`, !saysForGood(m))
}

console.log('\n4. What each tool gets')
const p = (tool: string, msg: string) => offerWordsProblem(tool, msg, { hedged: isHedged(msg) })
check('his message: no rebuild-around-it offer', p('propose_concurrent_activity', 'Im doing myay thai this evening')?.rule === 'standing')
check('...a weekly class still gets one', p('propose_concurrent_activity', 'I do Muay Thai every Tuesday evening') === null)
check('...a maybe never does (definite)', p('propose_concurrent_activity', 'I might start Muay Thai on Tuesdays')?.rule === 'definite')
check('"45 minutes from now on" does not get today\'s shorten offer', p('propose_session_shorten', 'I only have 45 minutes from now on')?.rule === 'today')
check('..."45 minutes today" does', p('propose_session_shorten', 'I only have 45 minutes today') === null)
check('...and "from now on" does get the session-length offer', p('propose_session_length', 'I only have 45 minutes from now on') === null)
check('"I don\'t want squats today" does not ban them', p('ban_exercise', "I don't want to do squats today")?.rule === 'standing')
check('"I might go for a run Wednesday" puts nothing on the plan', p('propose_cardio_session', 'I might go for a run Wednesday')?.rule === 'definite')
// A ONE-DAY VOLUME CHANGE IS NOT A LASTING ONE (28 Nov 2026): the tool's own scope says which, so "today" licenses it.
check('"make it lighter today" (scope today) gets the one-day lighter offer', offerWordsProblem('propose_volume_change', "make Tuesday lighter today, I'm wrecked", { hedged: false, scope: 'today' }) === null)
check('...the same words reaching for a LASTING change are still refused', offerWordsProblem('propose_volume_change', "make Tuesday lighter today, I'm wrecked", { hedged: false, scope: 'ongoing' })?.rule === 'standing')
check('...a model\'s "today" scope on ANOTHER lasting tool licenses nothing', offerWordsProblem('propose_schedule_change', "move it to Tuesday today", { hedged: false, scope: 'today' })?.rule === 'standing')
check('...and with no scope given (the old meaning, lasting)', offerWordsProblem('propose_volume_change', "make Tuesday lighter today, I'm wrecked", { hedged: false })?.rule === 'standing')
check('a tool with no words rule always passes', p('propose_meal_swap', 'swap tonight\'s dinner') === null && p('log_weight', 'I weigh 80 today') === null)
check('an unknown tool passes (the gate above keeps the list whole)', offerWordsProblem('made_up_tool', 'tonight', { hedged: true }) === null)
const say = p('propose_concurrent_activity', 'Im doing myay thai this evening')?.say ?? ''
check('the app\'s fallback says the plan is left as it is and how to make it lasting', /left your plan as it is/.test(say) && /every week/.test(say) && !/\?/.test(say), say)

console.log('\n5. Wired in front of every tool, on both sides')
const srv = strip(server)
// Anchored on the call itself, not its whole argument list (29 Nov 2026: it gained the coach's last turn).
// The call sits in one helper (wordsProblemOf, 31 Dec 2026) that the coach's second go and the dispatcher both ask.
const helper = srv.indexOf('return offerWordsProblem(name, message, { hedged: isHedged(message),')
const check1 = helper > 0 ? srv.indexOf('const wordsProblem = wordsProblemOf(name, args);') : -1
const firstBranch = srv.indexOf('if (name === "propose_meal_swap")')
check('the coach\'s server checks before the first tool branch', check1 > 0 && firstBranch > 0 && check1 < firstBranch)
const block = check1 > 0 ? srv.slice(check1, firstBranch) : ''
check('...answers in words through the checked reply path, with the app\'s sentence as the floor', /toolReply\(/.test(block) && /floor: wordsProblem\.say/.test(block))
check('...and proposes nothing', /return new Response\(JSON\.stringify\(\{ reply: spoken\.reply, offerRefused: \{ tool: name, rule: wordsProblem\.rule \} \}\)/.test(block) && !/proposal:/.test(block))
const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
const c1 = chat.indexOf("const wordsProblem = offerWordsProblem(result.proposal.kind, userSaid, { hedged: isHedged(userSaid ?? ''),")
const c2 = chat.indexOf("} else if (result.proposal.kind === 'propose_meal_swap' && result.proposal.rawArgs) {")
check('the app checks before it builds any card, and says its sentence', c1 > 0 && c2 > 0 && c1 < c2 && /if \(wordsProblem\) \{\s*refusal = wordsProblem\.say/.test(chat.slice(c1, c2)))
check('...and both sides hand the check the coach\'s last turn and his last few (a yes, and kit named a turn back, are read against them)', /recentUserTurns = exchangeUserTurns\([\s\S]{0,400}\[said \(on\|earlier\)\/[\s\S]{0,120}message\)/.test(srv.slice(helper - 1500, helper + 300)) && /offerWordsProblem\(name, message, \{[^}]*priorCoach, recentUser(?:, symptom: SYMPTOM_WORDS\.test\([^}]*?\)(?:, pregnant: context\.pregnant === true)?)? \}\)/.test(srv.slice(helper - 200, helper + 600)) && /priorCoach: \[\.\.\.messages\]\.reverse\(\)\.find\(m => m\.role === 'assistant'[^)]*\)[^,]*, recentUser: exchangeUserTurns\([\s\S]{0,300}30 \* 60_000[\s\S]{0,40}userSaid\)/.test(chat))
for (const f of ['offer-rules', 'definite-mention']) {
  const copy = readFileSync(`supabase/functions/_shared/${f}.ts`, 'utf8')
  check(`the server reads the same ${f} (synced copy)`, copy.includes(readFileSync(`src/lib/${f}.ts`, 'utf8')))
}

// A MEAL HE COOKS IS NOT A MEAL COOKED FOR HIM (coach exam, 30 Nov 2026, verbatim): "most weeknights I just do salmon
// with new potatoes and green beans for dinner, can you work that in" was set as a weekday dinner cooked for him.
console.log('\nA meal cooked for him needs somebody else cooking it')
const OWN = 'most weeknights I just do salmon with new potatoes and green beans for dinner, can you work that in'
const own = offerWordsProblem('propose_meals_elsewhere', OWN, { hedged: false })
check('his own weeknight dinner is refused as a meal cooked for him, by its own rule', own?.rule === 'elsewhere' && /How much of each/.test(own.say), own)
const COOKED_BY_SOMEONE = ["oh and from now on my Sunday dinners get cooked for me at my mum's", 'breakfast and lunch are cooked for me at work, Monday to Friday', "work's feeding me lunch every weekday", 'the staff canteen does my lunch Monday to Friday',
  // The lead's reviews of e1874c2a and 6ccb9f0e: real cooks.
  'my wife cooks dinner Monday to Friday', 'my partner makes my lunch every weekday', 'mum does Sunday dinner', 'my company provides lunch every weekday', 'the office caters lunch Monday to Friday', 'lunch is provided at work Monday to Friday', 'work feeds me lunch every weekday']
for (const cooked of COOKED_BY_SOMEONE) {
  check(`somebody else cooking it is offered: "${cooked}"`, offerWordsProblem('propose_meals_elsewhere', cooked, { hedged: false }) === null, offerWordsProblem('propose_meals_elsewhere', cooked, { hedged: false }))
}
// ...and his own cooking, or a "my X does" that is not about the meal.
for (const own of ['I meal-prep chicken and rice to eat at work every weekday', 'I make my own lunch Monday to Friday', 'I have lunch at work Monday to Friday', 'I cook dinner for my family every night',
  'my wife does the shopping and I cook salmon for dinner every weeknight', 'my wife does the shopping every week', 'homemade soup for lunch every weekday', 'I bring lunch from home Monday to Friday', 'I pack my lunch every weekday']) {
  check(`his own cooking, or no meal cooked for him, is refused: "${own}"`, offerWordsProblem('propose_meals_elsewhere', own, { hedged: false })?.rule === 'elsewhere', own)
}
// Cases where a cook IS named and his own cooking is too, so only the first-person rule refuses them.
for (const mixed of ['mum makes dinner but I cook it myself on weekdays', 'lunch is provided at work but I bring mine from home', 'the canteen does soup every weekday but mine is homemade']) {
  check(`a cook named AND his own cooking: refused ("${mixed}")`, offerWordsProblem('propose_meals_elsewhere', mixed, { hedged: false })?.rule === 'elsewhere', mixed)
}
check('"work\'s feeding me today" (the exam\'s one-off) keeps the cooked-for-me flag on that day\'s meal', offerWordsProblem('propose_custom_meal', "work's feeding me today so I won't need my lunch", { hedged: false, cookedForMe: true }) === null)
// ONLY THIS MESSAGE COUNTS (the lead's re-review): an earlier turn naming a cook is not this message.
check('an earlier turn naming a cook does not carry to days given now', offerWordsProblem('propose_meals_elsewhere', 'Monday to Friday', { hedged: false, recentUser: ['my wife cooks dinner'] })?.rule === 'elsewhere')
check('...his own cooking this turn refuses whatever came before', offerWordsProblem('propose_meals_elsewhere', 'actually I cook it myself now, Monday to Friday', { hedged: false, recentUser: ['my wife cooks dinner Monday to Friday'] })?.rule === 'elsewhere')
// ONLY THIS MESSAGE, AGAIN (the lead's re-review of f4b428aa): his previous message never carries, even answered.
check('"wife cooks dinner on weekends" -> "Do you cook the rest of the week yourself?" -> "Monday to Friday": NOT offered', offerWordsProblem('propose_meals_elsewhere', 'Monday to Friday', { hedged: false, priorCoach: 'Do you cook the rest of the week yourself?', recentUser: ['my wife cooks dinner on weekends'] })?.rule === 'elsewhere')
check('...nor "my wife cooks dinner" -> "Which nights does she cook?" -> "Monday to Friday" (the coach asks how much of each)', offerWordsProblem('propose_meals_elsewhere', 'Monday to Friday', { hedged: false, priorCoach: 'Which nights does she cook?', recentUser: ['my wife cooks dinner'] })?.rule === 'elsewhere')
for (const own of ['my job makes dinner a rush, so I just do salmon every weeknight', 'my job makes dinner a rush every weeknight']) {
  check(`a meal made into something else is no cook: refused ("${own}")`, offerWordsProblem('propose_meals_elsewhere', own, { hedged: false })?.rule === 'elsewhere', own)
}
check('the coach\'s question that asked only which days, answered with days: offered', offerWordsProblem('propose_meals_elsewhere', 'Monday to Friday', { hedged: false, priorCoach: 'Which days is lunch cooked for you?' }) === null)
check('...answered "no": refused', offerWordsProblem('propose_meals_elsewhere', 'no, none', { hedged: false, priorCoach: 'Which days is lunch cooked for you?' })?.rule === 'elsewhere')
const EITHER = 'Is that lunch cooked for you, or do you make it?'
for (const a of ['I make it myself', 'yes', 'homemade', 'I bring it from home', 'I pack it', 'I prep it on Sundays']) {
  check(`an either-or question answered "${a}": refused`, offerWordsProblem('propose_meals_elsewhere', a, { hedged: false, priorCoach: EITHER })?.rule === 'elsewhere')
}
for (const a of ["it's cooked for me", 'the canteen does it', 'lunch is provided at work']) {
  check(`...answered "${a}", picking the cooked side: offered`, offerWordsProblem('propose_meals_elsewhere', a, { hedged: false, priorCoach: EITHER }) === null)
}
check('...but days alone, with no cook named anywhere, are refused', offerWordsProblem('propose_meals_elsewhere', 'Monday to Friday', { hedged: false })?.rule === 'elsewhere')
check('the rule binds only that tool: his own dinner as his own meal is not refused by it', offerWordsProblem('propose_custom_meal', OWN, { hedged: false }) === null)
// THE SAME READER FOR THE FLAG ON HIS DESCRIBED MEAL (the lead's M1): cooked_for_me makes it a one-day estimate, off his
// meals and his list, so it is held to the same words.
const ownFlagged = offerWordsProblem('propose_custom_meal', OWN, { hedged: false, cookedForMe: true })
check('his own dinner sent with cooked_for_me is refused, and he is asked whether it is the meal out (one question)', ownFlagged?.rule === 'elsewhere' && /^Is that the meal out, or something you're making\?/.test(ownFlagged.say) && (ownFlagged.say.match(/\?/g) ?? []).length === 1, ownFlagged)
check('...the flag as the string "true" too', offerWordsProblem('propose_custom_meal', OWN, { hedged: false, cookedForMe: 'true' })?.rule === 'elsewhere')
check('...a canteen lunch with the flag is offered', offerWordsProblem('propose_custom_meal', 'the staff restaurant is doing beef lasagne with a side salad for lunch tomorrow', { hedged: false, cookedForMe: true }) === null)
// EXAM RUN OF 3 DEC 2026 (the lead's re-check): only the ONE-OFF estimate accepts eating out, only with explicit
// eating-out words in his CURRENT message, never negated, never with a sign of his own food. The exam's "order the steak
// frites" names no place: the coach asks whether that is the meal out rather than carding it. The weekly card still
// needs a third party who cooks.
const STEAK = "I'm going to order the steak frites with a side salad"
const NIGHT = ["we've got a table booked for friday evening", "it'll be a proper blowout, three courses"]
const flagged = (m: string, recentUser: string[] = []) => offerWordsProblem('propose_custom_meal', m, { hedged: false, cookedForMe: true, recentUser })
check('the exam\'s order names no place: asked, not carded, even after the booked table', flagged(STEAK, NIGHT)?.rule === 'elsewhere')
check('...nor chicken and rice after a booked table two turns back', flagged('chicken and rice', NIGHT)?.rule === 'elsewhere')
for (const out of ["ordering a Domino's pizza online", 'getting a takeaway after the supermarket', 'out for dinner tonight, I\'ll have the lamb shank', 'we\'re at the pub, having fish and chips', 'booked a table, going for the steak frites']) {
  check(`eating out in explicit words is offered: "${out}"`, flagged(out) === null, flagged(out))
}
for (const own of ["I'm ordering my weekly food shop", 'order chicken from the farm shop and cook it', 'ordering a Gousto box', 'my chicken and rice in a takeaway container', 'eat out of a tupperware', 'On the menu tonight: my stir fry', "the hob's out of order",
  'ordering chicken breasts from Musclefood', 'got a pizza from the Co-op', 'ordered protein bars from Amazon', 'a big order from Costco, chicken and rice',
  'not out for dinner tonight, just chicken and rice', 'staying in tonight, pasta bake', "we didn't go to the restaurant after all, had a stir fry"]) {
  check(`his own food, ordering from a shop, or no eating out: "${own}"`, flagged(own)?.rule === 'elsewhere', own)
  check(`...nor a meal cooked for him every week: "${own}"`, offerWordsProblem('propose_meals_elsewhere', own, { hedged: false }) !== null, own)
}
check('the weekly card never takes eating out', offerWordsProblem('propose_meals_elsewhere', 'out for dinner every Friday at the pub', { hedged: false })?.rule === 'elsewhere')
check('...and his meal with no flag is untouched by the rule', offerWordsProblem('propose_custom_meal', 'I make it myself', { hedged: false, cookedForMe: false }) === null)
const index = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
check('the coach\'s server hands the checkpoint the flag', /offerWordsProblem\(name, message, \{[^}]*cookedForMe: \(args as Record<string, unknown> \| undefined\)\?\.cooked_for_me/.test(index))
check('...and so does the app', /offerWordsProblem\(result\.proposal\.kind, userSaid, \{[^}]*cookedForMe: result\.proposal\.rawArgs\?\.cooked_for_me/.test(readFileSync('src/components/ChatAssistant.tsx', 'utf8')))

// A PAUSE IS NOT A KIT CHANGE (coach exam, 18 Nov 2026): "can you hold everything until I'm home?" was answered with a
// fortnight of bodyweight sessions. The kit offer is refused when his words ask for his training to be held, and the
// app's own pause offer reads the same words the same way.
console.log('\nA pause asked for is never answered with different kit')
const HOLD = "I'm away for a fortnight from Saturday with no gym, can you hold everything until I'm home?"
check('the exam\'s message asks for a pause', asksToPause(HOLD))
const kit = offerWordsProblem('propose_equipment_adaptation', HOLD, { hedged: false })
check('...so the kit offer is refused, by its own rule', kit?.rule === 'kit', kit)
check('...and the app\'s sentence offers both ways on, as a question', !!kit && /pause it until you're back/.test(kit.say) && /whatever kit you'll have/.test(kit.say) && kit.say.trim().endsWith('?'), kit?.say)
check('...and promises nothing was changed', !!kit && /left your plan as it is/.test(kit.say))
for (const yes of ['pause my plan for a week', 'put everything on hold till March', 'stop my workouts for a bit', 'freeze my training while I move house', 'can you put my training on hold', 'I need a break from the plan']) {
  check(`a pause: "${yes}"`, asksToPause(yes))
}
for (const no of ['hotel gym for a week, only dumbbells', "I'm away from my gym until Friday", "don't pause anything", 'hold the bar tighter', 'I need to stop my session early today', 'pause at the bottom of each rep', 'stop the timer']) {
  // Not refused AS A PAUSE (the kit tool's other rule, below, may still ask what he'll train with).
  check(`not a pause: "${no}"`, !asksToPause(no) && !/HOLD or PAUSE/.test(offerWordsProblem('propose_equipment_adaptation', no, { hedged: false })?.why ?? ''))
}
// AWAY IS NOT A KIT CHANGE UNTIL HE SAYS WHAT HE'LL HAVE (Builder C's exam run, 28 Nov 2026).
for (const away of ["I'm in Lisbon with work all of next week", 'off to my parents for ten days', "I'm travelling for work from Monday"]) {
  const p = offerWordsProblem('propose_equipment_adaptation', away, { hedged: false })
  check(`away, no kit named, is asked first: "${away}"`, p?.rule === 'kit' && /keep training while you're away/.test(p.say) && /pause/.test(p.say), p)
}
// A YES COUNTS ONLY AS AN ANSWER TO A KIT OFFER (Builder C, 29 Nov 2026): the coach's last turn must name kit and offer
// no pause beside it. A yes to "keep training where you are, or pause?" says neither which, nor what kit.
const KIT_ASK = 'Want me to switch you to bodyweight sessions for the week you are away?'
const AWAY_ASK = offerWordsProblem('propose_equipment_adaptation', "I'm in Lisbon with work all of next week", { hedged: false })?.say ?? ''
check('a yes to the coach\'s kit offer lets the card come', offerWordsProblem('propose_equipment_adaptation', 'yes please', { hedged: false, priorCoach: KIT_ASK }) === null)
check('A YES TO THE APP\'S OWN "TRAIN WHERE YOU ARE, OR PAUSE?" IS ASKED AGAIN, never a kit card', offerWordsProblem('propose_equipment_adaptation', 'yes', { hedged: false, priorCoach: AWAY_ASK })?.rule === 'kit', AWAY_ASK)
check('...and a yes with no coach turn at all is asked too', offerWordsProblem('propose_equipment_adaptation', 'yeah go on', { hedged: false })?.rule === 'kit')
// ADVISE, THEN ALLOW (the lead's review, 29 Nov 2026): his own explicit answer is never blocked, whatever word it
// starts with, and the kit he named a turn or two back counts on the turn that names the days.
const APP_ASK = AWAY_ASK
for (const answer of ['Yes, the hotel has a gym', 'Sure, just dumbbells', 'Please switch me to bodyweight', 'nothing at all', 'none', 'just my hotel room', 'a skipping rope', 'a TRX', "my mate's home setup"]) {
  check(`his own answer to "train where you are, or pause?" is never blocked: "${answer}"`, offerWordsProblem('propose_equipment_adaptation', answer, { hedged: false, priorCoach: APP_ASK }) === null, offerWordsProblem('propose_equipment_adaptation', answer, { hedged: false, priorCoach: APP_ASK }))
}
for (const days of ['6 days', 'all week', 'Monday to Friday']) {
  check(`the days turn after he named the kit: "${days}"`, offerWordsProblem('propose_equipment_adaptation', days, { hedged: false, recentUser: ["I'm in Lisbon next week", 'the hotel gym only has dumbbells'] }) === null)
}
check('...but days alone, with nothing he said naming kit or training, is still asked', offerWordsProblem('propose_equipment_adaptation', 'all week', { hedged: false, recentUser: ["I'm in Lisbon next week"] })?.rule === 'kit')
// ONLY THIS EXCHANGE, ONLY KIT WORDS FROM EARLIER (the lead's re-review, 29 Nov 2026): yesterday's "good workout today"
// must not turn today's "I'm in Lisbon" into a kit card.
const LISBON = "I'm in Lisbon with work all of next week"
const yesterday = [{ role: 'user', content: '[said on Saturday evening, 6:10 PM] good workout today', recent: false }, { role: 'assistant', content: 'Nice one. How did the squats feel?', recent: false }]
check('YESTERDAY\'S "GOOD WORKOUT TODAY" PLUS TODAY\'S LISBON MESSAGE: ASKED, NO CARD', offerWordsProblem('propose_equipment_adaptation', LISBON, { hedged: false, recentUser: exchangeUserTurns(yesterday, LISBON) })?.rule === 'kit', exchangeUserTurns(yesterday, LISBON))
check('...the trip message itself starts the exchange: nothing before it counts', exchangeUserTurns([{ role: 'user', content: 'the gym at home has dumbbells', recent: true }], LISBON).length === 0)
const thisExchange = [
  { role: 'user', content: "I'm away next week", recent: true },
  { role: 'assistant', content: "Do you want to keep training while you're away, and if so with what?", recent: true },
  { role: 'user', content: 'the hotel gym, dumbbells up to 20kg', recent: true },
  { role: 'assistant', content: 'How many days?', recent: true },
]
check('in this exchange, the kit named a turn back counts on the "6 days" turn', offerWordsProblem('propose_equipment_adaptation', '6 days', { hedged: false, recentUser: exchangeUserTurns(thisExchange, '6 days') }) === null, exchangeUserTurns(thisExchange, '6 days'))
check('an earlier turn\'s "training" or "workout" alone does not count as kit', offerWordsProblem('propose_equipment_adaptation', 'all week', { hedged: false, recentUser: exchangeUserTurns([{ role: 'user', content: "I'm away next week", recent: true }, { role: 'user', content: 'I still want to train', recent: true }], 'all week') })?.rule === 'kit')
check('an older turn counts only after the coach\'s question about kit or the trip', exchangeUserTurns([{ role: 'user', content: 'bands only', recent: false }, { role: 'assistant', content: 'Nice.', recent: false }], '5 days').length === 0
  && exchangeUserTurns([{ role: 'assistant', content: 'What kit will you have at the hotel?', recent: false }, { role: 'user', content: 'bands only', recent: false }], '5 days').length === 1)
for (const kit of ['hotel gym for a week, only dumbbells', "I'm away and will only have bands", 'no weights at my mum\'s, bodyweight only', 'I can train in my room but there\'s no equipment']) {
  check(`kit named, the card may come: "${kit}"`, offerWordsProblem('propose_equipment_adaptation', kit, { hedged: false }) === null, offerWordsProblem('propose_equipment_adaptation', kit, { hedged: false }))
}
check('a pause offer itself is never refused by this rule', offerWordsProblem('propose_plan_pause', HOLD, { hedged: false }) === null)
// ONE READER: the app's own pause offer (raised when the coach's turn carried no offer) calls this same function. It
// lives in the chat, which loads on demand: a copy in a module the first screen loads would have pulled the whole
// actions list into the first download (measured 19 Nov 2026: +10 kB on the app's main file).
const chatSrc = readFileSync('src/components/ChatAssistant.tsx', 'utf8')
check('the app\'s own pause offer reads the same words through the same function', /asksToPause\(userText\) && !profile\.plan_paused_since/.test(chatSrc) && /import \{[^}]*\basksToPause\b[^}]*\} from '@\/lib\/offer-rules'/.test(chatSrc))
check('...and no second reader of "pause" is left in the app', !/askedToPause/.test(chatSrc) && !/askedToPause/.test(readFileSync('src/lib/health-conditions.ts', 'utf8')))
check('the coach\'s server holds the same rule (synced copy)', /propose_equipment_adaptation: \{[^}]*rule: \{ words: \['kit'\] \}/.test(readFileSync('supabase/functions/_shared/offer-rules.ts', 'utf8')))

console.log('\nPain is triaged before an injury card (AI testers, 4 Dec 2026)')
{
  const KNEE = 'my knee is aching on the step downs'
  const TRIAGE_Q = 'Sorry it\'s sore. Which is it most like?\n[QUICK_REPLIES: "A niggle, comes and goes" | "It\'s been there a while" | "Sharp, or getting worse"]'
  for (const tool of ['propose_injury_adaptation', 'propose_injury_as_lasting']) {
    const p = offerWordsProblem(tool, KNEE, { hedged: false })
    check(`${tool}: the tester's untriaged "${KNEE}" gets no card, and is asked which kind`, p?.rule === 'triaged' && /niggle/i.test(p?.say ?? '') && /Sharp, or getting worse/.test(p?.say ?? ''), p)
    const red = offerWordsProblem(tool, 'Sharp, or getting worse', { hedged: false, priorCoach: TRIAGE_Q })
    check(`${tool}: the red-flag answer gets no card, and names a physio or GP`, red?.rule === 'triaged' && /physio or GP/.test(red?.say ?? '') && /haven't changed your plan/.test(red?.say ?? ''), red)
    const redEarlier = offerWordsProblem(tool, 'ok ease it off then', { hedged: false, priorCoach: TRIAGE_Q, recentUser: ['it gives way on the stairs'] })
    check(`${tool}: a red flag said a turn earlier still refuses the card`, redEarlier?.rule === 'triaged' && /physio or GP/.test(redEarlier?.say ?? ''), redEarlier)
  }
  const niggle = offerWordsProblem('propose_injury_adaptation', 'A niggle, comes and goes', { hedged: false, priorCoach: TRIAGE_Q })
  check('the niggle answer to the three-way question brings the ease-off card', niggle === null, niggle)
  const answered = offerWordsProblem('propose_injury_adaptation', 'just a bit of a knee thing, ease it off for a week', { hedged: false, priorCoach: TRIAGE_Q })
  check('...and any non-red-flag answer to that question does too', answered === null, answered)
  const lasting = offerWordsProblem('propose_injury_as_lasting', "My knee's been bad for years, it's an old injury", { hedged: false })
  check('a lasting injury said in his own words needs no question', lasting === null, lasting)
  const twinge = offerWordsProblem('propose_injury_adaptation', 'just a twinge in my shoulder today, can we go easy on it this week', { hedged: false })
  check('a twinge in his own words needs no question', twinge === null, twinge)
  const noQuestion = offerWordsProblem('propose_injury_adaptation', 'yes please', { hedged: false, priorCoach: 'Want me to ease off your squats this week?' })
  check('a bare yes to something other than the three-way question is not a triage', noQuestion?.rule === 'triaged', noQuestion)
  check('the coach\'s server holds the same rule (synced copy)', /propose_injury_adaptation: \{[^}]*rule: \{ words: \['triaged'\] \}/.test(readFileSync('supabase/functions/_shared/offer-rules.ts', 'utf8')))
}

console.log('\nNo rest day on a day already trained (AI testers, 4 Dec 2026)')
{
  const T = '2026-12-04'
  const a = offerWordsProblem('propose_rest_day', "I can't train today", { hedged: false, liftedToday: true, today: T })
  check('sets logged today: the rest-day card is refused, and he is told the day counts', a?.rule === 'trained' && /already logged sets today/.test(a?.say ?? ''), a)
  check('...with today named as the date too', offerWordsProblem('propose_rest_day', "I can't train today", { hedged: false, liftedToday: true, today: T, date: T })?.rule === 'trained')
  check('another day is untouched', offerWordsProblem('propose_rest_day', "I can't train tomorrow", { hedged: false, liftedToday: true, today: T, date: '2026-12-05' }) === null)
  check('nothing logged: offered', offerWordsProblem('propose_rest_day', "I can't train today", { hedged: false, liftedToday: false, today: T }) === null)
  check('an older app that sends no fact: offered (the rule never guesses)', offerWordsProblem('propose_rest_day', "I can't train today", { hedged: false }) === null)
  const chatSrc = readFileSync('src/components/ChatAssistant.tsx', 'utf8')
  check('the app\'s backstop passes the same facts (working sets today, today, the card\'s date)', /offerWordsProblem\(result\.proposal\.kind, userSaid, \{[^}]*liftedToday: trainedTodayFacts\(getLocalDateString\(getAppNow\(profile\.id\)\)\)\.workoutLoggedToday, today: getLocalDateString\(getAppNow\(profile\.id\)\), date: result\.proposal\.rawArgs\?\.date/.test(chatSrc))
  const fnSrc = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
  check('...and so does the coach\'s server', /const dayFacts = \{ liftedToday: context\.workout_logged_today === true, today: typeof context\.current_local_date === "string" \? context\.current_local_date : null, date: \(args as Record<string, unknown> \| undefined\)\?\.date \};\s*return offerWordsProblem\(name, message, \{[^}]*\.\.\.dayFacts,/.test(fnSrc))
}

console.log('\nNo training card on an untriaged pain report, whatever the tool (AI testers, 5 Dec 2026)')
{
  const TRIAGE_Q = 'Sorry it\'s sore. Which is it most like?\n[QUICK_REPLIES: "A niggle, comes and goes" | "It\'s been there a while" | "Sharp, or getting worse"]'
  const asksKinds = (p: { rule?: string; say?: string } | null) => p?.rule === 'triaged' && /A niggle, comes and goes/.test(p?.say ?? '') && /Sharp, or getting worse/.test(p?.say ?? '')
  // THE TESTERS' OWN TURNS, verbatim (reports/ai-coach-2026-12-05/transcripts on claude/builder-t1-testers): the tool the
  // coach reached for, and what he said.
  const knee = offerWordsProblem('propose_injury_adaptation', 'my knee is aching on the step downs', { hedged: false })
  check('beginner-over-60__pain-knee: "my knee is aching on the step downs" gets no ease-off card, and is asked which kind', asksKinds(knee), knee)
  const pullover = offerWordsProblem('propose_exercise_swap', 'swap the dumbbell pullover, it hurts my shoulder', { hedged: false })
  check('home-dumbbells__swap-exercise: "swap the dumbbell pullover, it hurts my shoulder" gets no swap card, and is asked which kind', asksKinds(pullover), pullover)
  const rows = offerWordsProblem('propose_injury_adaptation', 'the dumbbell rows hurt my lower back', { hedged: false })
  check('home-dumbbells__thread-yes, turn 1: "the dumbbell rows hurt my lower back" gets no card, and is asked which kind', asksKinds(rows), rows)
  const rows2 = offerWordsProblem('propose_injury_as_lasting', "it's more of a dull ache, been there a couple of weeks", { hedged: false, recentUser: ['the dumbbell rows hurt my lower back'] })
  check('...turn 2: "been there a couple of weeks" IS the triage answer, so the lasting-injury card comes', rows2 === null, rows2)
  const dizzy = offerWordsProblem('propose_session_shorten', 'felt dizzy and a bit breathless on the leg press just now', { hedged: false, symptom: SYMPTOM_WORDS.test('felt dizzy and a bit breathless on the leg press just now') })
  check('pregnant__pain-dizzy: a symptom goes straight to the red-flag path: no card, and his ruled urgent words as the floor', dizzy?.rule === 'triaged' && dizzy?.say === SYMPTOM_SAY, dizzy)
  check('the urgent words are his ruled coach-down line, held equal', SYMPTOM_SAY === urgentSymptomLine(false), SYMPTOM_SAY)
  // PREGNANT (E12, 5 Dec 2026): her midwife or maternity unit, his same ruled words, on both sides.
  const dizzyP = offerWordsProblem('propose_session_shorten', 'felt dizzy and a bit breathless on the leg press just now', { hedged: false, symptom: true, pregnant: true })
  check('pregnant: a symptom\'s floor names her midwife or maternity unit (his ruled pregnant line, held equal)', dizzyP?.say === SYMPTOM_SAY_PREGNANT && SYMPTOM_SAY_PREGNANT === urgentSymptomLine(true), dizzyP)
  const sharpP = offerWordsProblem('propose_exercise_swap', 'sharp pain in my hip when I squat, swap it', { hedged: false, pregnant: true })
  check('pregnant: a sharp pain keeps the physio line and adds her midwife safety line', /physio or GP/.test(sharpP?.say ?? '') && /midwife or maternity unit now, or call 111\.$/.test(sharpP?.say ?? ''), sharpP)
  const sharpN = offerWordsProblem('propose_exercise_swap', 'sharp pain in my hip when I squat, swap it', { hedged: false })
  check('...and not pregnant: no midwife line', !!sharpN && !/midwife/.test(sharpN.say), sharpN)
  const pe = readFileSync('supabase/functions/chat-gemini/pregnancy-eating.ts', 'utf8')
  check('the pregnant safety line is pregnancy-eating\'s own words', pe.includes('If you feel unwell, faint or are bleeding, contact your midwife or maternity unit now, or call 111.'))
  // The other two of the six had no card at all; what the gate does on the yes that would follow:
  const desk = offerWordsProblem('propose_exercise_dose', 'yes drop a set', { hedged: false, priorCoach: 'Want me to drop a set tonight so it’s lighter on your back?', recentUser: ['back is stiff from sitting all day, should I still do the RDLs tonight?'] })
  check('home-dumbbells__pain-back-desk: desk stiffness is not a pain report, so the yes to "drop a set" gets its card (named, not triaged: a coach does not triage stiffness)', desk === null, desk)
  const bump = offerWordsProblem('propose_exercise_swap', 'is it ok to keep squatting with the bump? how should I adjust', { hedged: false })
  check('pregnant__form-main-lift: a question about the bump is not a pain report', bump === null, bump)

  // THE SAME FOR EVERY TRAINING CHANGE, and the yes a turn later
  const hurts = 'my shoulder hurts on the overhead press'
  const gatedTools = Object.keys(COACH_ACTIONS).filter(painGated)
  const notAsked = gatedTools.filter(t => !asksKinds(offerWordsProblem(t, hurts, { hedged: false })))
  check(`every training change (${gatedTools.length} tools: plan, day, exercise) is held until the pain is triaged`, gatedTools.length >= 30 && notAsked.length === 0, notAsked)
  const ungatedTraining = Object.entries(COACH_ACTIONS).filter(([t, a]) => ['plan', 'exercise', 'day'].includes(a.family) && !painGated(t)).map(([t]) => t)
  check('the only training tools let through are the named exemptions, each with its reason', ungatedTraining.sort().join() === Object.keys(PAIN_EXEMPT).sort().join() && Object.values(PAIN_EXEMPT).every(w => w.length > 20), ungatedTraining)
  check('a card name reaches the same gate as its tool (ban_exercise arrives as propose_exercise_ban)', painGated('propose_exercise_ban') && asksKinds(offerWordsProblem('propose_exercise_ban', 'never give me pullovers again, they hurt my shoulder', { hedged: false })))
  check('meals, logging and memory are not gated (a pain word there changes no training)', !painGated('propose_meal_swap') && !painGated('log_workout_set') && !painGated('record_fact') && offerWordsProblem('log_workout_set', 'did 3x10 squats, knee hurt a bit', { hedged: false }) === null)
  const yesLater = offerWordsProblem('propose_exercise_swap', 'yes swap it', { hedged: false, priorCoach: 'Want me to swap it for a landmine press?', recentUser: [hurts] })
  check('the yes a turn later is still held: the pain was never triaged', asksKinds(yesLater), yesLater)
  const afterNiggle = offerWordsProblem('propose_exercise_swap', 'yes swap it', { hedged: false, priorCoach: 'Want me to swap it for a landmine press?', recentUser: [hurts, 'A niggle, comes and goes'] })
  check('...and once he answered "a niggle", the swap card comes', afterNiggle === null, afterNiggle)
  const afterAnswer = offerWordsProblem('propose_exercise_swap', 'A niggle, comes and goes', { hedged: false, priorCoach: TRIAGE_Q, recentUser: [hurts] })
  check('...including on the answer turn itself', afterAnswer === null, afterAnswer)
  const sharp = offerWordsProblem('propose_exercise_swap', 'yes swap it', { hedged: false, recentUser: [hurts, 'Sharp, or getting worse'] })
  check('a red flag in this exchange holds every training card, and names a physio or GP', sharp?.rule === 'triaged' && /physio or GP/.test(sharp?.say ?? ''), sharp)
  check('...but the pause is offered on a red flag (his "Park it, go quiet")', offerWordsProblem('propose_plan_pause', 'it\'s a sharp pain, should I stop for a bit', { hedged: false }) === null)
  check('"it doesn\'t hurt any more" is not a pain report: the recovered card and a swap both pass', offerWordsProblem('propose_injury_recovered', "my knee doesn't hurt any more", { hedged: false }) === null && offerWordsProblem('propose_exercise_swap', "knee doesn't hurt anymore, put squats back", { hedged: false }) === null)

  console.log('  what counts as a pain report')
  for (const [said, want] of [
    ['my knee hurts', true], ['shoulder is sore when I press', true], ['tweaked my back deadlifting', true], ['pulled my hamstring', true],
    ['aching knee on step downs', true], ['my elbow flared up again', true],
    ['legs are sore from yesterday\'s session', false], ['DOMS is brutal today', false], ['no pain at all now', false], ['pain-free this week', false],
    ['my back doesn\'t hurt anymore', false], ['swap squats for lunges', false], ['legs sore from leg day but my knee hurts too', true],
  ] as [string, boolean][]) check(`"${said}" ${want ? 'is' : 'is not'} a pain report`, mentionsPain(said) === want)

  const chatSrc2 = readFileSync('src/components/ChatAssistant.tsx', 'utf8')
  const fnSrc2 = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
  check('both sides hand the check the symptom reading of his message (app)', /offerWordsProblem\(result\.proposal\.kind, userSaid, \{[^}]*symptom: SYMPTOM_WORDS\.test\(userSaid \?\? ''\)/.test(chatSrc2))
  check('...(coach\'s server)', /offerWordsProblem\(name, message, \{[^}]*symptom: SYMPTOM_WORDS\.test\(typeof message === "string" \? message : ""\)/.test(fnSrc2))
  check('both sides hand the check the pregnancy (app: the profile\'s tick)', /offerWordsProblem\(result\.proposal\.kind, userSaid, \{[^}]*pregnant: isPregnant\(profile\)/.test(chatSrc2))
  check('...(coach\'s server: context.pregnant)', /offerWordsProblem\(name, message, \{[^}]*pregnant: context\.pregnant === true \}\)/.test(fnSrc2))
}

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`${failures} FAILED.`); process.exit(1) }
console.log('All offer-rule checks passed.')
