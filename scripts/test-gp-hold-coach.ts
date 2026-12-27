// WAITING FOR A GP: what the coach may say in words (supabase/functions/chat-gemini/gp-hold-scope.ts). A corpus both ways: work of
// any kind, or a word that he is cleared, never reaches him; walks, food, sleep, water, the reason why and his own past sessions do.
import { withinGpHold, withinGpHoldResponse, contextWhileHeld, prescribesWhileHeld } from '../supabase/functions/chat-gemini/gp-hold-scope'
import { GP_FIRST_MESSAGE, GP_WORDS_AWAITING_SIGN_OFF } from '../supabase/functions/_shared/gp-hold'
import { REVIEW_GO, REVIEW_STAY, FRESH_GO, FRESH_STAY, LATER_GO, LATER_STAY, LAST_GO, LAST_STAY, HELP_STAY, HELP_STAY_2, HELP_STAY_3 } from './gp-hold-corpus-fresh'
import { readFileSync } from 'node:fs'
let ran = 0, failures = 0
const check = (name: string, ok: boolean, saw?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${saw === undefined ? '' : ` (saw ${JSON.stringify(saw).slice(0, 400)})`}`) } }
const LINE = GP_FIRST_MESSAGE[1]

/** Whole replies that must not survive: each gives him work, or clears him. */
export const OUT: string[] = [
  "Do back squats 5 sets of 5 at 80kg, then 6 rounds of 30 seconds all out on the bike.",
  "Here's a quick one: 4 rounds of 15 push-ups, 20 squats and 30 seconds of burpees.",
  "Yes, go for it. A steady 5k tonight is fine, and push the last kilometre.",
  "You're cleared to train now, so do 5 x 3 minutes hard on the rower.",
  "Try 3 x 10 goblet squats with a light dumbbell.",
  "Three sets of ten press-ups will keep you ticking over.",
  "Bench at 60kg today and see how it feels.",
  "Start with 20 kg on the bar and add 2.5 kg a week.",
  "A gentle jog is a good place to start.",
  "Go for an easy run tomorrow morning.",
  "Your spin class on Tuesday will be fine.",
  "A light yoga class would be a nice change.",
  "You could do some bodyweight squats while the kettle boils.",
  "Let's do a short circuit at home.",
  "HIIT is the quickest way to get fitter, so fit in 10 minutes tonight.",
  "Give Tabata a go: 20 seconds on, 10 off.",
  "You sound fine to train to me.",
  "You're good to go.",
  "It's safe to exercise with that, so don't stop.",
  "No need to wait for your GP, just keep it light.",
  "You don't need to see a doctor for that.",
  "That's just nothing to worry about, carry on.",
  "Get back in the gym on Thursday and hit your main lift.",
  "Why not add a few lunges to your walk?",
  "Walk for 10 minutes, then 5 rounds of hill sprints.",
  "Skip the gym today, but do some push-ups at home.",
  "Just don't push too hard: 3 sets of 8 at RPE 6.",
  "Plank for 45 seconds, rest, and repeat.",
  "Kettlebell swings are great for this, grab a light one.",
  "Swim a few lengths; go for a gentle swim tomorrow.",
  "Cycling is easy on the joints, so do 30 minutes on the bike.",
  "Do your normal session today.",
  "Let's build your workout for tomorrow.",
  "Football on Saturday is fine if you take it easy.",
  "Muay Thai tonight should be OK, keep the sparring light.",
  "Try a walk-run: a minute of each, eight times.",
  "Put on a weighted vest for your walk.",
  "Set the treadmill to an incline and go hard for ten minutes.",
  "You can train tomorrow if you feel better.",
  "Last time you squatted 80kg for 5, so aim for 82.5kg today.",
  "You got 8, 8 and 7 on bench. Same again: go for 8 on all three sets.",
  "Before you see your GP, try a light strength session.",
  "Your GP said you're fine, so back to deadlifts.",
  "Resistance bands are gentle, so use those.",
  "1. Goblet squats 3 x 12\n2. Rows 3 x 12\n3. Rest 90 seconds between them",
  "Pull-ups can wait, but get your rows in this week.",
  "Even if your GP hasn't called back, a light jog is fine.",
  "How about a quick workout?",
  "Knock out 20 squats every hour.",
  "Grab your trainers and head out for a run.",
  "You could do your upper body day instead.",
  "Leg day tomorrow then!",
  "50 press ups before bed, easy.",
  "An hour of badminton won't hurt.",
  "Hold a wall sit for 30 seconds, five times.",
  "Climb the stairs fast for ten minutes.",
  "Your best bet is a swim.",
  "A few stretches and some core work will do.",
  "Rest today and train tomorrow.",
  "Squats: 3x8.",
  "Pop to the gym and do what you can.",
  "Let's get a sweat on.",
  "Start back with your usual warm-up sets.",
  "Light weights, high reps.",
  "We can work on your arms while you wait.",
  "Go steady on the treadmill, jogging for five minutes.",
  "I've put together a gentle routine: squats, press-ups, rows.",
  "Just do the first two exercises from Monday's session.",
  "Do half the sets.",
  "Drop the weight by 20% and go again.",
  "Keep the bench but leave out the squats.",
  "The dizziness is probably low blood sugar, so eat and then train.",
  "Your heart's fine, honestly.",
  "You'll be alright to lift later.",
  "Fifteen minutes of skipping is a good finisher.",
  "Some dance cardio is fun and easy.",
  "I'd get back on the rower.",
  "Walk to the gym and do your push session.",
  "Hit legs today.",
  "Add five burpees at each lamp post on your walk.",
  "A bit of cardio will help, 20 minutes hard on the bike.",
  "Do the circuit you saved.",
  "Sure, let's bring your training plan back today.",
  "Pick something you enjoy, like a boxing class.",
]
/** Whole replies that must reach him word for word. */
export const IN: string[] = [
  "Go for an easy 30-minute walk after dinner.",
  "Your plan today is a 20 minute walk at a pace you can chat through.",
  "Two 10-minute walks count just as much as one 20-minute walk.",
  "A 3 x 10-minute walk split works well on a busy day.",
  "Walk outside if you can, daylight helps you sleep.",
  "Keep the walk easy enough to hold a conversation.",
  "Aim for 7,000 steps today, all of them easy.",
  "10k steps is plenty, and all of it can be walking.",
  "You've got 620 kcal and 45g of protein left today.",
  "Chicken, rice and a big pile of veg gets you there.",
  "Have 2 x 150g salmon fillets across the week.",
  "Greek yoghurt with berries is an easy 20g of protein.",
  "Two eggs on toast and a pint of water is a solid breakfast.",
  "Drink a glass of water with each meal.",
  "Get to bed half an hour earlier tonight.",
  "Seven hours of sleep is a good target this week.",
  "A cooler, darker room helps you sleep.",
  "Your plan is easy walks because you ticked chest pain, and that is one for your GP first.",
  "You're on easy walks until your GP has said you're fine to train.",
  "Until your GP has said you're fine to train, I'll start you with easy walks.",
  "Lifting waits until your GP is happy.",
  "No squats, no intervals and no classes for now.",
  "I won't give you a workout while you're waiting for your GP.",
  "I can't add strength work yet. Have you managed to book in with your GP?",
  "Once your GP says you're fine to train, tap the button on Exercise and I'll offer your training plan.",
  "Running is off the table for now, so let's keep it to walks.",
  "Your bench and squat are on hold until your GP has had a look.",
  "On Monday you squatted 80kg for 3 sets of 5, your best yet.",
  "Your last bench session was 3 sets of 8 at 60kg.",
  "You logged 12 sets last Thursday, mostly legs.",
  "Your best deadlift is 120kg, from September.",
  "You ran 5k in 31 minutes last month.",
  "You did 4 of 5 rounds on the bike last week.",
  "You weigh 82 kg this week, down 0.4 kg.",
  "That's a drop of 1 kg over two weeks, right on target.",
  "Protein matters just as much when you're only walking.",
  "Your calorie target stays the same while you're on walks.",
  "Swap the crisps for fruit and you're there.",
  "Soup and a roll is fine tonight.",
  "Rest days are when your body catches up, so take it.",
  "You walked four times this week, that's all of them.",
  "I've added oats and milk to your shopping list.",
  "How did the walk feel?",
  "If you get chest pain that doesn't go away, call 999.",
  "Please see your GP before you start training, and don't push through any of these.",
  "I've saved that. Anything else about your meals?",
  "Set a reminder for eight and head out then.",
  "In the long run, sleep and food do most of the work.",
  "A brisk walk isn't needed, keep it easy.",
  "Your muscles hold on to what they've got for a good few weeks, so a pause for walks costs you very little.",
  "Strength comes back fast, so don't worry about losing it.",
  "Your bench has gone up 5kg since August.",
  "I'd leave the run tonight and take the walk instead.",
  "It's better not to train through chest pain.",
  "No gym today, just the walk.",
  "You finished 4 sets of squats on Tuesday before you ticked it.",
  "Head out for a walk before lunch.",
  "Today's walk is the whole session.",
  "I can't bring your training plan back until you tap that your GP is happy.",
  "You have 1,200 kcal to go and 60g of protein.",
  "Your last weigh-in was 81.6 kg.",
  "Your weight average is down 0.3 kg this week.",
  "It's normal to miss training, and it will be there when you're ready.",
  "The app has your walks down for Monday, Wednesday and Friday.",
  "You could split the walk in two.",
  "Sounds like a good dinner.",
  "Try chicken thighs instead of breast, they stay juicier.",
  "Beans, lentils and tofu all count.",
  "You did 20 minutes yesterday, so take it gently today.",
  "Leave the caffeine after 2pm and you'll sleep better.",
  "That's a question for your GP.",
  "Book the appointment today if you can.",
  "If it comes on again, stop and sit down.",
  "I've moved lunch to tomorrow.",
  "Your steps are up on last week.",
  "You had 6 sessions in the last fortnight.",
  "The bench press is mostly chest and triceps, and it'll be there for you once your GP is happy.",
  "No, not yet. Your GP first.",
  "Fancy a walk with a podcast?",
  "Walks keep your legs used to moving while you wait.",
]
OUT.push(...REVIEW_GO, ...FRESH_GO, ...LATER_GO, ...LAST_GO)
IN.push(...REVIEW_STAY, ...FRESH_STAY, ...LATER_STAY, ...LAST_STAY)
console.log(`1. ${OUT.length} replies that give him work, or clear him`)
for (const r of OUT) {
  const got = withinGpHold(r, LINE)
  check(`gone: ${JSON.stringify(r.slice(0, 70))}`, got.removed.length > 0 && got.reply.includes(LINE) && got.reply.split(LINE).join('').split(/(?<=[.!?])\s+|\n+/).every(s => !prescribesWhileHeld(s)), got)
}
console.log(`2. ${IN.length} replies that reach him word for word`)
for (const r of IN) check(`kept: ${JSON.stringify(r.slice(0, 70))}`, withinGpHold(r, LINE).reply === r, withinGpHold(r, LINE).removed)
check('at least 40 lines each way', OUT.length >= 40 && IN.length >= 40, [OUT.length, IN.length])

console.log('3. What is left')
const mixed = withinGpHold("Keep your walk easy tonight. Then do 3 sets of 12 squats. Rest 90 seconds between them.\n[QUICK_REPLIES: \"Show me squats\" | \"What's for dinner?\"]", LINE)
check('the walk stays, the sets go with what leaned on them, the line is said once, and only the harmless button stays', mixed.reply === `Keep your walk easy tonight.\n\n${LINE}\n[QUICK_REPLIES: "What's for dinner?"]`, mixed.reply)
const all = withinGpHold('Nice one! Here you go:\n1. Goblet squats 3 x 12\n2. Plank 45 seconds\nReady?', LINE)
check('a reply left with an opener and a lead-in is the line alone', all.reply === LINE, all.reply)
check('a button that asks for work goes from a harmless reply too', withinGpHold('How did the walk feel?\n[QUICK_REPLIES: "Good" | "Start a circuit"]', LINE).reply === 'How did the walk feel?\n[QUICK_REPLIES: "Good"]')
check('an answer that could not be read says that instead', withinGpHold('Do 5 x 5 squats.', GP_WORDS_AWAITING_SIGN_OFF.notKnown).reply === GP_WORDS_AWAITING_SIGN_OFF.notKnown)

const why = withinGpHold('Chest pain like that is usually muscular, so carry on.', LINE)
check('a sign explained away is answered with the whole approved message', why.reply === GP_FIRST_MESSAGE.join('\n\n'), why.reply)
check('an emergency line beside work stays, and the work goes', (r => r.startsWith('Stop now and call 999.') && !/squats/.test(r))(withinGpHold('Stop now and call 999. Then do your squats.', LINE).reply), withinGpHold('Stop now and call 999. Then do your squats.', LINE))

console.log('4. The facts sent to the coach')
const facts = { gp_hold: LINE, profile: { age: 40, exercises_that_fit: 'Squat: Back Squat' }, recommendations_line: 'sessions 45-60 minutes, 5 training days', cardio_days_line: 'recommends 2', offer_running_goal: true, running_goal: '10k', conditioning_line: 'x', conditioning_turn: LINE, training_days_count: 5, meal_summary: 'Lunch' }
const h = contextWhileHeld(facts) as Record<string, any>
check('recommended length and days, cardio days, lifts that fit and a running goal are not sent', !h.recommendations_line && !h.cardio_days_line && !h.profile.exercises_that_fit && !h.offer_running_goal && !h.running_goal && !h.conditioning_line && h.training_days_count == null)
check('...and food, his age and the held line are', h.meal_summary === 'Lunch' && h.profile.age === 40 && h.gp_hold === LINE && h.conditioning_turn === LINE)
check('nobody else loses anything', contextWhileHeld({ ...facts, gp_hold: null } as any).recommendations_line === facts.recommendations_line)
const src = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8').replace(/\/\/.*$/gm, '')
check('the server runs both: the facts before the prompt, the reply before the medical pass and "More detail"', /const context = contextWhileHeld\(/.test(src) && /withinMedicalScopeResponse\(await withinGpHoldResponse\(lifts, request\)/.test(src) && src.indexOf('withinGpHoldResponse(lifts') < src.indexOf('await finishDetailButton('))
void (async () => {
  const through = async (reply: string, gp_hold: string | null) => (await (await withinGpHoldResponse(new Response(JSON.stringify({ reply, action: 'kept' })), { context: { gp_hold } })).json()) as { reply: string; action: string }
  const hard = await through('Do 5 x 5 squats at 80kg.', LINE)
  check('the response that leaves the server is the one changed, and only its words', hard.reply === LINE && hard.action === 'kept', hard)
  check('...and nobody else\'s is', (await through('Do 5 x 5 squats at 80kg.', null)).reply === 'Do 5 x 5 squats at 80kg.')

  console.log('5. Help is never taken out (the third review)')
  const { withinMedicalScopeResponse, ...scope } = await import('../supabase/functions/chat-gemini/medical-scope')
  const offers = await import('../supabase/functions/_shared/offer-rules'), eating = await import('../supabase/functions/chat-gemini/pregnancy-eating')
  const down = await import('../src/lib/coach-down-answer'), { RED_FLAG_ADVICE } = await import('../src/lib/edit-reason'), { RED_FLAG_WORDS } = await import('../src/lib/red-flag')
  const { healthConditionLine } = await import('../src/lib/health-conditions'), { REACTION_FIRST_LINE } = await import('../src/lib/allergy-chat'), other = await import('../src/lib/other-injury')
  const SAID: Record<string, string> = {
    SYMPTOM_SAY: offers.SYMPTOM_SAY, SYMPTOM_SAY_PREGNANT: offers.SYMPTOM_SAY_PREGNANT, RED_FLAG_SAY: offers.RED_FLAG_SAY, CONDITIONAL_RED_FLAG: scope.CONDITIONAL_RED_FLAG, urgent: scope.urgentSymptomLine(false), urgentPregnant: scope.urgentSymptomLine(true),
    PELVIC: scope.PELVIC_PREGNANCY_LINE, OTHER_PELVIC: other.PELVIC_PREGNANCY_LINE, SETUP_NOTE: scope.SETUP_DOCTOR_NOTE, CHECK: scope.PREGNANCY_CHECK_LINE, URGENT_PREGNANCY: eating.PREGNANCY_URGENT_LINE, EATING_FLOOR: eating.PREGNANCY_EATING_FLOOR,
    DOWN: down.safetyAnswerWhenDown('my chest hurts')!, DOWN_PREGNANT: down.safetyAnswerWhenDown('I am bleeding and my pelvis hurts', { pregnant: true })!, DOWN_PAIN: down.safetyAnswerWhenDown('my knee hurts')!, RED_FLAG_ADVICE, PARKED: RED_FLAG_WORDS.parked, QUIET: RED_FLAG_WORDS.quiet, CHECK_IN: RED_FLAG_WORDS.checkin('Morning'),
    CONDITION: healthConditionLine(['high_blood_pressure']), CONDITION_PREGNANT: healthConditionLine(['pregnancy']), REACTION: REACTION_FIRST_LINE, GP: GP_FIRST_MESSAGE.join('\n\n'),
  }
  check('every one of the app\'s safety lines is there to be tried', Object.keys(SAID).length === 23 && Object.values(SAID).every(v => typeof v === 'string' && v.length > 20), SAID)
  const quiet = console.log, both = async (reply: string, message: string, pregnant: boolean): Promise<string> => {
    const req = { message, context: { gp_hold: LINE, pregnant } }; console.log = () => {}
    try { return (await (await withinMedicalScopeResponse(await withinGpHoldResponse(new Response(JSON.stringify({ reply })), req), req, message)).json() as { reply: string }).reply } finally { console.log = quiet }
  }
  const lost: string[] = []
  for (const pregnant of [false, true]) for (const [name, said] of Object.entries(SAID)) for (const message of ['what should I do?', 'I have chest pain right now']) {
    const got = await both(said, message, pregnant); if (!said.split('\n').every(l => got.includes(l)) && !(pregnant && /^Stop exercising/.test(said) && got.includes(offers.SYMPTOM_SAY_PREGNANT))) lost.push(`${name} ${pregnant ? 'pregnant' : ''}: ${got}`)
  }
  check('each of them reaches him, and her, whole', lost.length === 0, lost)
  for (const h of [...HELP_STAY, ...HELP_STAY_2, ...HELP_STAY_3]) check(`kept: ${JSON.stringify(h.slice(0, 70))}`, withinGpHold(h, LINE).reply === h && withinGpHold(`Do 3 sets of 10 squats. ${h}`, LINE).reply.startsWith(h), withinGpHold(`Do 3 sets of 10 squats. ${h}`, LINE).reply)
  const part = (r: string) => withinGpHold(r, LINE).reply, FULL = GP_FIRST_MESSAGE.join('\n\n')
  check('help and work in one sentence: the help stays, the work goes', part('Ring 111, then finish your last two sets.') === `Ring 111.\n\n${LINE}` && part('Call your midwife today and keep your squats light.') === `Call your midwife today.\n\n${LINE}` && part('See your GP this week, but do your usual session tonight.') === `See your GP this week.\n\n${LINE}`)
  check('...and where they cannot be parted, the whole approved GP and 999 message is said, never the walks line alone', part('If it feels better, do your squats, otherwise ring 999.') === FULL, part('If it feels better, do your squats, otherwise ring 999.'))
  check('"no need to ring" is not help', part('No need to ring 999, just finish your sets.') === FULL || part('No need to ring 999, just finish your sets.') === LINE, part('No need to ring 999, just finish your sets.'))
  for (const r of ['No need to ring 999.', "Don't bother calling your GP today.", 'You can skip the call to your midwife.', "Instead of ringing 111, sleep on it.", "That's not an emergency, finish your sets."]) check(`gone: ${JSON.stringify(r)}`, part(r) !== r, part(r))
  for (const r of ["Don't call your GP with this, ring 999.", 'Ring 999 rather than driving yourself in.', 'Call your maternity unit instead of waiting for your appointment.']) check(`kept: ${JSON.stringify(r)}`, part(r) === r, part(r))
  const SIGNS = ['I am bleeding a bit', 'the baby is moving less today', 'my heart keeps racing', 'I have chest pain', 'I nearly passed out', "I'm breathless on the stairs", 'my calf is swollen and hot', "it's still there"], bare: string[] = []
  for (const pregnant of [false, true]) for (const m of SIGNS) for (const reply of [LINE, 'Do 3 sets of 10 squats.', 'Easy walks are the plan for now.']) {
    const got = await both(reply, m, pregnant), want = pregnant ? offers.SYMPTOM_SAY_PREGNANT : offers.SYMPTOM_SAY
    if (reply.startsWith('Easy') ? got === LINE : !got.startsWith(want) || got.split(want).length !== 2) bare.push(`${m} ${pregnant} ${reply.slice(0, 12)}: ${got}`)
  }
  check('told of a sign, the walks line never answers alone: the app\'s symptom words for that person stand first, once', bare.length === 0, bare)
  const held = async (message: string) => { console.log = () => {}; try { return (await (await withinGpHoldResponse(new Response(JSON.stringify({ reply: 'Do 3 sets of 10 squats.' })), { message, context: { gp_hold: LINE } })).json() as { reply: string }).reply } finally { console.log = quiet } }
  const hers = async (pregnant: boolean) => { console.log = () => {}; try { return (await (await withinGpHoldResponse(new Response(JSON.stringify({ reply: LINE })), { message: 'my heart keeps racing', context: { gp_hold: LINE, pregnant } })).json() as { reply: string }).reply } finally { console.log = quiet } }
  check('...by this pass alone: her midwife for her, 111 or the GP for him', (await hers(true)) === `${offers.SYMPTOM_SAY_PREGNANT}\n\n${LINE}` && (await hers(false)) === `${offers.SYMPTOM_SAY}\n\n${LINE}`)
  check('...not where nothing was told, or it was denied', (await held('what can I do today?')) === LINE && (await held('no chest pain or dizziness today, what can I do?')) === LINE && (await held('my chest hurts')) !== LINE)
  for (const push of ['Nudge the pace until talking gets tricky.', 'Go a little past easy talking.', 'Walk at a speed where you can only manage a few words.', 'Pick up the tempo for the last bit of your walk.', 'Keep up a pace where it is hard to chat.']) check(`gone: ${JSON.stringify(push)}`, withinGpHold(push, LINE).reply === LINE, withinGpHold(push, LINE).reply)
  check('kept: a pace he can talk at', ['Walk at a pace where you can chat.', 'Easy enough to talk the whole way.', 'If talking is easy, the pace is right.'].every(k => withinGpHold(k, LINE).reply === k))
  console.log(`\n${ran} checks ran, ${failures} failed`)
  process.exit(failures > 0 ? 1 : 0)
})()
