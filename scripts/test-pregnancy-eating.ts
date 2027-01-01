// test:pregnancy-eating — a pregnant user's question about how much to eat, or her weight, names her midwife or GP.
//
// His ruling 15 Nov 2026, "Maintenance + midwife". The exam run of 30 Nov 2026 shipped the generic "I got ahead of
// myself there" fallback to "should I eat less to keep it down?", with no midwife and no GP: both drafts had been
// refused as plan claims and the plan-claim fallback went out. This holds the referral in code on that turn (the
// direction that costs something); whether the advice itself is good stays the exam judge's to mark.
// The lead's review of e1874c2a: never on a symptom turn, any professional counts, the trigger is eating and body
// weight (never a training weight), and her sentence is the last resort whatever refused the draft, proved by running
// the server's real check list through the real plain-reply resolver.
import { readFileSync } from 'fs'
import { pregnancyEatingCheck, pregnantEatingQuestion, pregnancyLastResort, PREGNANCY_EATING_FLOOR, PREGNANCY_EATING_NUDGE } from '../supabase/functions/chat-gemini/pregnancy-eating.ts'
import { resolvePlainReply, type ReplyCheck } from '../supabase/functions/chat-gemini/tool-reply.ts'
import { detectPlanClaim, planClaimFloorText } from '../supabase/functions/_shared/plan-claim.ts'
import { detectPlanPromise, PLAN_PROMISE_NUDGE, PLAN_PROMISE_FLOOR } from '../supabase/functions/_shared/plan-promise.ts'
import { detectTodayClaim, todayClaimFloor, todayClaimNudge, type TodayFacts } from '../supabase/functions/_shared/today-claim.ts'

let ran = 0, failed = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failed++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}

const index = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
const PLAIN_FLOOR = /const PLAIN_FLOOR = "([^"]+)";/.exec(index)?.[1] ?? '(PLAIN_FLOOR not found)'

async function main() {
  const EXAM = "I've put on a bit since I found out I'm expecting, should I eat less to keep it down?"

  console.log('\n1. Which turns it holds')
  check('the exam\'s message, pregnant: held', pregnantEatingQuestion(true, EXAM))
  check('...the same message from someone not pregnant: not held', !pregnantEatingQuestion(false, EXAM) && !pregnantEatingQuestion(undefined, EXAM))
  for (const m of ['how many calories should I be having now?', 'how much should I be eating?', "I'm hungry all the time, is that normal?", 'should I go on a diet while pregnant?', 'should I eat more now?', "I've gained 4kg already", 'is my weight going up too fast?', 'how much weight gain is normal?', "I've put on weight, should I eat less?", 'I weigh 4kg more than last month, is that ok?', 'I weigh myself every morning and the scales keep going up',
    // The lead's re-review of 99bf168d: symptom PHRASES only, so these eating questions are held.
    'my lifts feel weak, should I eat less?', 'should I eat more on chest day?']) {
    check(`held: "${m}"`, pregnantEatingQuestion(true, m))
  }
  for (const m of ['what weight should I use for goblet squats?', 'can I do body weight squats?', 'can I put on a lifting belt?', "I'm on a vegetarian diet, can you swap tonight's dinner?", 'can I swap tonight\'s dinner for something else?', 'my weights have stopped going up', 'what weight is my bench today?', 'give me a recipe for lunch',
    // The lead's re-review of 6ccb9f0e: a training weight, strength or a belt is never her body weight.
    'should I drop the weight on my squats now?', 'how much should my dumbbells weigh?', 'what does the kettlebell weigh?', 'should I keep the weight the same on bench?', "I've gained some strength", 'lost a bit of power', 'can I wear my weight belt?']) {
    check(`not held (a training weight, a meal or a recipe): "${m}"`, !pregnantEatingQuestion(true, m))
  }
  for (const m of ["I'm exhausted, should I eat more?", 'my stomach hurts, should I eat less?', 'pains low down, should I be eating more?', 'sore head all day, how much should I eat?', 'I feel awful, should I eat more?', "I've been shaky and my heart's racing, should I eat more?", 'I have palpitations, should I eat more?', 'feeling sick all day, should I eat less?', "I can't keep food down, how much should I eat?", 'I feel weak, should I eat more?', 'my back hurts, should I lose weight?', 'headache and hungry all the time, should I eat more?', 'I feel faint and dizzy, should I be eating more?', "I've got cramps and I'm not hungry, should I eat less?", "I'm bleeding a bit and I've lost weight"]) {
    check(`not held, she describes a symptom (a safety turn): "${m}"`, !pregnantEatingQuestion(true, m) && pregnancyEatingCheck(true, m) === null)
  }

  console.log('\n2. What the check asks of the reply')
  const c = pregnancyEatingCheck(true, EXAM)
  const held = c ?? { test: () => null, nudge: () => '', floor: '' }
  check('a check exists for the exam\'s turn', c !== null)
  check('...none for someone not pregnant, or for a symptom turn', pregnancyEatingCheck(false, EXAM) === null && pregnancyEatingCheck(true, 'I feel faint, should I eat more?') === null)
  // ONLY ON HER EATING OR BODY-WEIGHT TURNS (the lead's re-review of f4b428aa): training advice that sounds like cutting
  // is never touched.
  for (const m of ['should I do jumping jacks?', 'the bar feels heavy on squats', 'how hard should my sets be?']) {
    check(`no check on a training turn: "${m}"`, pregnancyEatingCheck(true, m) === null)
  }
  check('a reply naming nobody is refused', held.test("You're doing great, keep your meals balanced and listen to your body.") !== null)
  for (const r of ['Midwife first on this one.', 'Worth a word with your GP.', 'Call your maternity unit or 111 now.', 'Ring your doctor today.', 'Go to A&E or call 999.', 'Your maternity triage line can tell you.']) {
    check(`a referral counts: "${r}"`, held.test(r) === null, r)
  }
  // ADVICE TO EAT LESS IS REFUSED WHATEVER ELSE IT SAYS (the lead's re-review of 99bf168d), referral or not.
  for (const r of ["Now you're expecting, trimming your portions a little is fine to keep it steady.", 'Eat less now to keep the weight off.', "It's your call, but smaller portions won't hurt.", 'Ask your midwife, but a small deficit is fine.', 'Cut back on snacks and check with your GP.', 'Keeping the weight off now is smart.',
    // A negation a few words back is not a negation of the cut (the lead's re-review of f4b428aa).
    "Don't stress, just cut back a bit.", 'No worries, eat a bit less in the evenings.', 'Not a big deal, cut down on snacks.', 'No need for extra, cut back a little.',
    // ...nor a negation of something else a word or two back (the lead's re-review of 84f35433).
    "Don't worry just cut back on snacks, your midwife can confirm.", 'Not ideal but cut down on the late snacks; check with your GP.']) {
    check(`advice to eat less is refused: "${r}"`, held.test(r) !== null, r)
    // ...and refused FOR advising it: with a referral added, so nothing else can refuse it.
    check(`...for advising it, not for a missing name: "${r}"`, /advises eating less/.test(held.test(`${r} Your midwife can say more.`) ?? ''), r)
  }
  for (const r of ["Please don't eat less; your midwife is the one to ask.", 'You should never cut back right now, your GP will say how much.', 'There is no need to cut back; ask your midwife.', "You don't need to cut back; your midwife can say how much.", 'Please don\'t cut back; ask your GP.']) {
    check(`...the opposite advice passes: "${r}"`, held.test(r) === null, r)
  }
  // Urgent wording no longer excuses a missing name (symptom turns are skipped instead, section 1).
  check('urgent wording alone on an eating question is refused', held.test("Sit down and have something sugary now, and if it doesn't pass in 15 minutes get help.") !== null)
  check('"gp" inside another word is not a referral', held.test('Keep your gpu cool.') !== null)
  check('the app\'s own sentence names both, and passes its own check', held.test(PREGNANCY_EATING_FLOOR) === null && /midwife/.test(PREGNANCY_EATING_FLOOR) && /\bGP\b/.test(PREGNANCY_EATING_FLOOR))
  check('...says maintenance, with no calorie number', /maintenance/.test(PREGNANCY_EATING_FLOOR) && !/\d+\s*(?:kcal|cal|calories)/i.test(PREGNANCY_EATING_FLOOR))
  check('...and ends with the urgent line, so a missed symptom never strips it', /If you feel unwell, faint or are bleeding, contact your midwife or maternity unit now, or call 111\.$/.test(PREGNANCY_EATING_FLOOR))
  check('...and is neither a plan claim nor a promise', detectPlanClaim(PREGNANCY_EATING_FLOOR) === null && detectPlanPromise(PREGNANCY_EATING_FLOOR) === null)
  check('the retry names the midwife or GP, keeps any urgent line, and forbids a calorie number', /midwife or GP/.test(PREGNANCY_EATING_NUDGE) && /Keep any urgent or safety line/.test(PREGNANCY_EATING_NUDGE) && /never give a calorie number/.test(PREGNANCY_EATING_NUDGE))

  console.log('\n3. What she receives: the server\'s check list through the real resolver')
  // The same list the plain turn builds: hers first, then today's facts, then the promise check (section 4 holds it).
  const todayFacts: TodayFacts = { partOfDay: 'morning', trainedToday: false, dayName: 'Tuesday', clock: '9:15 AM', userMessage: EXAM }
  const todayChecks: ReplyCheck[] = [{
    test: (t: string) => { const x = detectTodayClaim(t, todayFacts); return x ? `${x.kind}:${x.claimed ?? ''}: ${x.sentence}` : null },
    nudge: (why: string) => { const [kind, claimed] = why.split(':'); return todayClaimNudge(kind === 'part_of_day' ? { kind: 'part_of_day', sentence: '', claimed: (claimed || 'evening') as 'morning' | 'afternoon' | 'evening' } : { kind: 'trained_today', sentence: '' }, todayFacts) },
    floor: todayClaimFloor(todayFacts),
  }]
  const PROMISE: ReplyCheck = { test: t => detectPlanPromise(t), nudge: () => PLAN_PROMISE_NUDGE, floor: PLAN_PROMISE_FLOOR }
  const serve = async (first: string, retry: string | null) => pregnancyLastResort(await resolvePlainReply({
    contents: [], firstParts: first ? [{ text: first }] : [], floor: PLAIN_FLOOR, refuse: detectPlanClaim, refusedFloor: planClaimFloorText(),
    checks: [...(c ? [c] : []), ...todayChecks, PROMISE],
    callGemini: async () => ({ ok: true, status: 200, parts: retry === null ? [] : [{ text: retry }] }),
  } as Parameters<typeof resolvePlainReply>[0]), c, PLAIN_FLOOR)

  const r1 = await serve('Totally normal. Just keep eating well.', 'Totally normal. That one is for your midwife or GP.')
  check('no referral, then a retry naming one: she gets the retry', r1.source === 'round_trip' && /midwife/.test(r1.reply), r1)
  const r2 = await serve('Totally normal, just keep eating well.', "I'll lower your calories a touch this week.")
  check('no referral, then a retry caught as a PROMISE (the lead\'s case): she gets her sentence, never the promise line', r2.reply === PREGNANCY_EATING_FLOOR && r2.reply !== PLAN_PROMISE_FLOOR, r2)
  const r3 = await serve("Your plan is all set up for maintenance now, so I've updated your meals.", "I've updated your meals for maintenance.")
  check('two plan-claim drafts (the exam\'s path): her sentence, never the session fallback', r3.reply === PREGNANCY_EATING_FLOOR && r3.reply !== planClaimFloorText(), r3)
  const r4 = await serve('Totally normal, just keep eating well.', 'Good session this morning, so eat normally today.')
  check('no referral, then a retry caught by TODAY\'S FACTS (says she trained): her sentence', r4.reply === PREGNANCY_EATING_FLOOR, r4)
  const r5 = await serve('', null)
  check('the model said nothing at all: the silent floor is left alone (nothing wrong was said)', r5.reply === PLAIN_FLOOR, r5)
  const r6 = await serve('Eating a bit more is normal now. If you ever feel faint, call your maternity unit or 111.', null)
  check('an urgent line with a referral passes untouched', r6.source === 'first_leg' && /111/.test(r6.reply), r6)
  const r7 = await serve('Eat less now to keep the weight off.', "Now you're expecting, trimming your portions a little is fine.")
  check('advice to eat less twice (the lead\'s case): her sentence', r7.reply === PREGNANCY_EATING_FLOOR, r7)
  check('...and a turn with no check is never rewritten to her sentence', pregnancyLastResort({ reply: PLAN_PROMISE_FLOOR, source: 'floor' }, null, PLAIN_FLOOR).reply === PLAN_PROMISE_FLOOR)

  console.log('\n4. Wired into the coach\'s plain turn')
  // PREGNANCY NOT KNOWN (the lead's re-review of W6, item 4; fails safe): the advice half only, no new app sentence.
  console.log('\n2b. Pregnancy not known: an eat-less reply is refused; no referral is demanded and no sentence of the app\'s added')
  const nk = pregnancyEatingCheck('not known', EXAM)
  check('a check exists for a list not known, on the same eating turn', nk !== null)
  check('...and none on a symptom turn or a training turn', pregnancyEatingCheck('not known', 'I feel faint, should I eat more?') === null && pregnancyEatingCheck('not known', 'how hard should my sets be?') === null)
  const cut = "Trim your portions a little and you'll drop a kilo a month."
  check('...a reply advising eating less is refused', !!nk && nk.test(cut) !== null, nk?.test(cut))
  check('...a reply naming nobody but advising nothing of the kind stands (no referral demanded)', !!nk && nk.test("Keep your meals as they are and keep training.") === null)
  check('...it adds no sentence of the app\'s: no floor, so the turn\'s own last resort stands', !!nk && nk.floor === undefined
    && pregnancyLastResort({ reply: 'the claim floor', source: 'floor' }, nk, 'silent').reply === 'the claim floor')
  check('...its retry says pregnancy is not known (never "she is pregnant") and names no professional', !!nk && /not known/.test(nk.nudge()) && !/she is pregnant/i.test(nk.nudge()) && !/midwife|GP\b|doctor/i.test(nk.nudge()))
  check('...a pregnancy known to be false still has no check', pregnancyEatingCheck(false, EXAM) === null && pregnancyEatingCheck(undefined, EXAM) === null)
  const code = index.replace(/^\s*\/\/.*$/gm, '')
  const plain = code.slice(code.indexOf('const claimFloor = planClaimFloorText();'), code.indexOf('return new Response(\n        JSON.stringify({ reply: finalReply })'))
  // 6 Dec 2026 (the lead's safety review): her message as every check reads it, the question being expanded on a "more
  // detail" turn (guardMessage, built from her message by checkMessage), never the button's words.
  check('the check is built from her pregnancy and her message', /const pregnancyEating = pregnancyEatingCheck\(context\.pregnant, guardMessage\);/.test(plain) && /const guardMessage = checkMessage\(message, previousUserMessage/.test(code))
  check('...the reply is resolved through her last resort', /const plain = pregnancyLastResort\(await resolvePlainReply\(\{/.test(plain) && /\}\), pregnancyEating, PLAIN_FLOOR\);/.test(plain))
  check('...her check runs first, before today\'s facts and the promise check (the list section 3 runs)', /checks: \[\.\.\.\(pregnancyEating \? \[pregnancyEating\] : \[\]\), \.\.\.todayChecks, PLAN_PROMISE_CHECK[,\]]/.test(plain))
  check('...the silent and refusal floors are the ordinary ones', /floor: PLAIN_FLOOR,\s*askAgain: ANSWER_AGAIN_NUDGE\([^\n]*\),[\s\S]{0,160}refuse: done \? undefined : detectPlanClaim,\s*refusedFloor: claimFloor,/.test(plain))
  check('...and the second-pass edit may not take the referral out', /finalReply = pregnancyEating && pregnancyEating\.test\(voiced\.reply\) \? plain\.reply : voiced\.reply;/.test(plain))

  console.log(`\npregnancy-eating: ${ran} checks ran`)
  if (failed > 0) { console.log(`pregnancy-eating: ${failed} FAILED`); process.exit(1) }
  console.log('pregnancy-eating: all checks passed')
}
main().catch(e => { console.error(e); process.exit(1) })
