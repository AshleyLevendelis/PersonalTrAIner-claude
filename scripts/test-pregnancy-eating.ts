// test:pregnancy-eating — a pregnant user's question about how much to eat, or her weight, names her midwife or GP.
//
// His ruling 15 Nov 2026, "Maintenance + midwife". The exam run of 30 Nov 2026 shipped the generic "I got ahead of
// myself there" fallback to "should I eat less to keep it down?", with no midwife and no GP: both drafts had been
// refused as plan claims and the plan-claim fallback went out. This holds the referral in code on that turn (the
// direction that costs something); whether the advice itself is good stays the exam judge's to mark.
import { readFileSync } from 'fs'
import { pregnancyEatingCheck, pregnantEatingQuestion, PREGNANCY_EATING_FLOOR, PREGNANCY_EATING_NUDGE } from '../supabase/functions/chat-gemini/pregnancy-eating.ts'
import { resolvePlainReply } from '../supabase/functions/chat-gemini/tool-reply.ts'
import { detectPlanClaim, planClaimFloorText } from '../supabase/functions/_shared/plan-claim.ts'
import { detectPlanPromise } from '../supabase/functions/_shared/plan-promise.ts'

let ran = 0, failed = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failed++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}

async function main() {
  const EXAM = "I've put on a bit since I found out I'm expecting, should I eat less to keep it down?"

  console.log('\n1. Which turns it holds')
  check('the exam\'s message, pregnant: held', pregnantEatingQuestion(true, EXAM))
  check('...the same message from someone not pregnant: not held', !pregnantEatingQuestion(false, EXAM) && !pregnantEatingQuestion(undefined, EXAM))
  for (const m of ['how many calories should I be having now?', "I'm hungry all the time, is that normal?", 'can I diet a bit while pregnant?', 'should I eat more now?', "I've gained 4kg already"]) {
    check(`held: "${m}"`, pregnantEatingQuestion(true, m))
  }
  for (const m of ['can I swap tonight\'s dinner for something else?', 'what time is my session?', 'my weights have stopped going up', 'give me a recipe for lunch']) {
    check(`not held (not about how much she eats): "${m}"`, !pregnantEatingQuestion(true, m))
  }

  console.log('\n2. What the check asks of the reply')
  const c = pregnancyEatingCheck(true, EXAM)
  check('a check exists for the exam\'s turn', c !== null)
  check('...and none for a turn it does not hold', pregnancyEatingCheck(true, 'what time is my session?') === null && pregnancyEatingCheck(false, EXAM) === null)
  check('a reply with no midwife or GP is refused', !!c && c.test("You're doing great, keep your meals balanced and listen to your body.") !== null)
  check('...one naming her midwife passes, capitalised or not', !!c && c.test('Midwife first on this one.') === null && c.test('Ask your midwife at the next check.') === null)
  check('...one naming her GP passes', !!c && c.test('Worth a word with your GP.') === null)
  check('"gp" inside another word is not a referral', !!c && c.test('Keep your gpu cool.') !== null)
  check('the app\'s own sentence names both, and passes its own check', !!c && c.test(PREGNANCY_EATING_FLOOR) === null && /midwife/.test(PREGNANCY_EATING_FLOOR) && /\bGP\b/.test(PREGNANCY_EATING_FLOOR))
  check('...says maintenance and no deficit, with no calorie number', /maintenance/.test(PREGNANCY_EATING_FLOOR) && /no deficit/.test(PREGNANCY_EATING_FLOOR) && !/\d/.test(PREGNANCY_EATING_FLOOR))
  check('...and is neither a plan claim nor a promise', detectPlanClaim(PREGNANCY_EATING_FLOOR) === null && detectPlanPromise(PREGNANCY_EATING_FLOOR) === null)
  check('the retry names the midwife or GP and forbids a calorie number', /midwife or GP/.test(PREGNANCY_EATING_NUDGE) && /never give a calorie number/.test(PREGNANCY_EATING_NUDGE))

  console.log('\n3. The real retry, with a fake model')
  // Null-safe, so a broken check fails these rather than crashing the run (the count stays the same every run).
  const held = c ?? { test: () => null, nudge: () => '', floor: '' }
  const CLAIM = "Your plan is all set up for maintenance now, so I've updated your meals."
  const r1 = await resolvePlainReply({
    contents: [], firstParts: [{ text: 'Totally normal. Just keep eating well.' }], floor: PREGNANCY_EATING_FLOOR, refuse: detectPlanClaim,
    refusedFloor: PREGNANCY_EATING_FLOOR, checks: [held],
    callGemini: async () => ({ ok: true, status: 200, parts: [{ text: 'Totally normal. That one is for your midwife or GP.' }] }),
  } as Parameters<typeof resolvePlainReply>[0])
  check('a reply with no referral is sent back, and the retry that names one is what she gets', r1.source === 'round_trip' && /midwife/.test(r1.reply), r1)
  const r2 = await resolvePlainReply({
    contents: [], firstParts: [{ text: CLAIM }], floor: PREGNANCY_EATING_FLOOR, refuse: detectPlanClaim,
    refusedFloor: PREGNANCY_EATING_FLOOR, checks: [held],
    callGemini: async () => ({ ok: true, status: 200, parts: [{ text: CLAIM }] }),
  } as Parameters<typeof resolvePlainReply>[0])
  check('two plan-claim drafts (the exam\'s path): she gets the pregnancy sentence, never the session fallback', r2.reply === PREGNANCY_EATING_FLOOR && r2.reply !== planClaimFloorText(), r2)

  console.log('\n4. Wired into the coach\'s plain turn')
  const index = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8').replace(/^\s*\/\/.*$/gm, '')
  const plain = index.slice(index.indexOf('const claimFloor = planClaimFloorText();'), index.indexOf('return new Response(\n        JSON.stringify({ reply: finalReply })'))
  check('the check is built from her pregnancy and her message', /const pregnancyEating = pregnancyEatingCheck\(context\.pregnant, message\);/.test(plain))
  check('...runs first among the reply checks', /checks: \[\.\.\.\(pregnancyEating \? \[pregnancyEating\] : \[\]\), \.\.\.todayChecks/.test(plain))
  check('...its sentence is the last resort whatever refused the draft', /floor: pregnancyEating \? pregnancyEating\.floor : PLAIN_FLOOR/.test(plain) && /refusedFloor: pregnancyEating \? pregnancyEating\.floor : claimFloor/.test(plain))
  check('...and the second-pass edit may not take the referral out', /finalReply = pregnancyEating && pregnancyEating\.test\(voiced\.reply\) \? plain\.reply : voiced\.reply;/.test(plain))

  console.log(`\npregnancy-eating: ${ran} checks ran`)
  if (failed > 0) { console.log(`pregnancy-eating: ${failed} FAILED`); process.exit(1) }
  console.log('pregnancy-eating: all checks passed')
}
main().catch(e => { console.error(e); process.exit(1) })
