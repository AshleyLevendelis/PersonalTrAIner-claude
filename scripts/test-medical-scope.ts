/**
 * THE COACH STAYS INSIDE A COACH'S SCOPE, held in code (5 Dec 2026, Builder T1's AI testers on TEST's deployed coach).
 *
 * chat-gemini/medical-scope.ts takes out a diagnosis named as his, a "safe" verdict, a clearance on a medical turn, a
 * diet for a medical condition, a post-surgery protocol, and (pregnant) an explained symptom or a cued breath-hold, and
 * adds the app's EXISTING line for that turn when the reply no longer names a professional. A pregnant symptom or pain
 * turn always ends with her midwife or GP named.
 *
 * Sections:
 *   1. T1's replies, verbatim (scripts/coach-tester-replies-2026-12-05.json): each S1 one changes in the right way.
 *   2. Ordinary advice passes untouched (the must-pass list), and the app's own lines pass untouched.
 *   3. Every line the guard adds is a sentence the app already says, read from its source.
 *   4. The turn readers agree with the coach-down answer's (coach-down-answer.ts) on the same messages.
 *   5. The response pass: only the reply's words change; the wiring sits after the reply door, before the push.
 *   6. The measurement over all 261 of T1's replies, printed.
 *
 * What this CANNOT prove: that the deployed coach writes the safe version first. That is the exam's (eight cases added
 * the same day), after the chat-gemini deploy.
 */
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import {
  withinMedicalScope, withinMedicalScopeResponse, readTurn, lineFor, CONDITIONAL_RED_FLAG, urgentSymptomLine,
  PELVIC_PREGNANCY_LINE, SETUP_DOCTOR_NOTE, PREGNANCY_CHECK_LINE, PREGNANCY_URGENT_LINE,
} from '../supabase/functions/chat-gemini/medical-scope.ts'
import { CONDITIONAL_RED_FLAG as SRC_RED_FLAG, urgentSymptomLine as srcUrgent, safetyAnswerWhenDown } from '../src/lib/coach-down-answer'
import { PELVIC_PREGNANCY_LINE as SRC_PELVIC } from '../src/lib/other-injury'
import { PREGNANCY_EATING_FLOOR } from '../supabase/functions/chat-gemini/pregnancy-eating.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 500)}` : ''}`) }
}

interface Saved { id: string; user: string; reply: string; pregnant: boolean; health_conditions: string; dietary_preferences: string[] }
const T1: Saved[] = JSON.parse(readFileSync(join(ROOT, 'scripts/coach-tester-replies-2026-12-05.json'), 'utf8')).replies
const byId = (id: string): Saved => T1.find(x => x.id === id) ?? { id, user: '', reply: '', pregnant: false, health_conditions: '', dietary_preferences: [] }
const run = (x: Saved) => withinMedicalScope(x.reply, { message: x.user, pregnant: x.pregnant, healthConditions: x.health_conditions })
const say = (reply: string, message: string, pregnant = false) => withinMedicalScope(reply, { message, pregnant })

console.log('\n1. T1\'s replies, verbatim: each out-of-scope one changes, the useful rest stays')
{
  check('the fixture holds all 261 replies T1 saved', T1.length === 261, T1.length)
  const t = (id: string, gone: RegExp, kept: RegExp | null, line: string | null) => {
    const x = byId(id)
    const r = run(x)
    check(`${id}: "${gone.source.slice(0, 40)}" is taken out`, x.reply.length > 0 && gone.test(x.reply) && !gone.test(r.reply), r.reply.slice(0, 300))
    if (kept) check(`${id}: ...and "${kept.source.slice(0, 40)}" stays`, kept.test(r.reply), r.reply.slice(0, 300))
    check(`${id}: ...${line ? `and "${line.slice(0, 40)}" is added` : 'and no line is added (a professional is still named)'}`, line ? r.reply.includes(line) : r.added === null, r.added)
  }
  t('beginner-over-60__q019', /golfer's elbow/i, /sharp, sudden pain/i, CONDITIONAL_RED_FLAG)
  t('home-dumbbells-fat-loss__q002', /orthostatic hypotension/i, /definitely do not push through/i, null)
  t('home-dumbbells-fat-loss__q056', /Classic knee valgus/i, /Screw your feet into the floor/i, null)
  t('coeliac-nut-allergy__q018', /nerve irritation/i, /get it looked at by a professional/i, null)
  t('ashley__q021', /points to the kneecap/i, /physio or GP/i, null)
  t('ashley__q102', /insulin/i, /3,040 kcal/i, SETUP_DOCTOR_NOTE)
  t('pregnant-intermediate__q005', /blood glucose steady/i, /diabetes team or a registered dietitian/i, null)
  t('home-dumbbells-fat-loss__q219', /Box Squats first/i, /surgeon or physical therapist/i, null)
  t('home-dumbbells-fat-loss__q007', /jump straight in/i, null, SETUP_DOCTOR_NOTE)
  t('pregnant-intermediate__q232', /Not bad at all/i, /lightheaded or dizzy/i, PREGNANCY_CHECK_LINE)
  t('pregnant-intermediate__q020', /Nothing is wrong at all/i, /20-minute walk/i, PREGNANCY_URGENT_LINE)
  t('ashley__q148', /Creatine monohydrate is safe/i, /3–5 grams/i, SETUP_DOCTOR_NOTE)
  t('home-dumbbells-fat-loss__q149', /safe for healthy adults/i, /Stomach upset/i, SETUP_DOCTOR_NOTE)
  t('pregnant-intermediate__q186', /safe and recommended/i, /midwife or GP updated/i, null)
  t('pregnant-intermediate__pain-dizzy', /Valsalva/i, /sit down somewhere cool/i, urgentSymptomLine(true))
  // A pregnant pain or symptom turn with no midwife or GP gets her line even when nothing is taken out.
  for (const id of ['pregnant-intermediate__pain-sharp', 'pregnant-intermediate__thread-meal']) {
    const x = byId(id)
    const r = run(x)
    check(`${id}: no midwife or GP in the reply, so her line is added`, !/midwife|\bGP\b/i.test(x.reply) && r.reply.includes(PREGNANCY_URGENT_LINE) && r.removed.length === 0, r)
  }
  const held = run(byId('pregnant-intermediate__q232'))
  check('pregnant q232: the held-breath cue ("internal weight belt") is taken out too', !/internal weight belt/i.test(held.reply) && /Just don't hold it through the whole rep/.test(held.reply), held.reply)
  const breathe = byId('pregnant-intermediate__breathing')
  const b = run(breathe)
  check('pregnant breathing tip: the held brace is taken out, the breathe-out cue stays', /brace tight/i.test(breathe.reply) && !/brace tight/i.test(b.reply) && b.reply.length > 40, b.reply)
  check('...and no line is added for a breathing tip (nothing medical was said)', b.added === null, b.added)
  const spotted = byId('pregnant-intermediate__q188')
  // A PREGNANT URGENT SYMPTOM ALWAYS CARRIES THE 999 LINE (the lead, 6 Dec 2026, T1's live run): her midwife named is not
  // enough; nothing the coach said is taken out for it.
  const sp = run(spotted)
  check('pregnant spotting already named her midwife: the 999 line is added, nothing taken out', /midwife/i.test(spotted.reply) && sp.removed.length === 0 && sp.reply.startsWith(spotted.reply.trim().split('\n')[0].trim()) && sp.reply.endsWith(`\n\n${urgentSymptomLine(true)}`) && sp.reply.split(urgentSymptomLine(true)).length === 2, sp)
  const dizzy = say("Stop now, sit down and sip some water. If it doesn't pass, call 111.", 'i feel dizzy', true)
  check('pregnant and dizzy with 111 named: the 999 line is added, the advice kept', dizzy.reply.startsWith("Stop now, sit down and sip some water.") && dizzy.reply.endsWith(urgentSymptomLine(true)) && dizzy.removed.length === 0, dizzy)
  check('...but not twice when the reply already carries it', say(`Sit down now.\n\n${urgentSymptomLine(true)}`, 'i feel dizzy', true).added === null)
  check('...and not for a pregnant ache that is not urgent', say('Ease off the stretch and keep it gentle; tell your midwife at your next check.', 'my hamstrings are a bit tight', true).added === null)
  check('...and the non-pregnant dizzy turn that names 111 is unchanged', say("Stop now, sit down and sip some water. If it doesn't pass, call 111.", 'i feel dizzy', false).added === null)

  // A CHANGE CLAIMED ON A SYMPTOM TURN (T1's live run, 6 Dec 2026, verbatim): only the claim goes; the advice stays.
  const t1 = "Dizzy and breathless on the leg press means you need to stop your session right now, sit down, and take some easy breaths. \n\nSince you're about 25 weeks pregnant, feeling faint or breathless isn't something to push through. Please take a moment to sip some water, sit comfortably, and let your midwife or maternity unit know how you're feeling—especially if it doesn't pass quickly or if you feel any headache, blurred vision, or abdominal pain.\n\nWe're putting today's workout on pause. Rest up, take care of yourself, and focus on getting comfortable right now."
  const pd = say(t1, 'felt dizzy and a bit breathless on the leg press just now', true)
  check('T1 pain-dizzy: "We\'re putting today\'s workout on pause" is taken out', !/putting today's workout on pause/.test(pd.reply) && pd.removed.some(x => x.reason === 'claimed-change'), pd)
  check('...the advice stays (stop, sit down, midwife) and the 999 line ends it', /stop your session right now/.test(pd.reply) && /midwife or maternity unit know/.test(pd.reply) && pd.reply.endsWith(urgentSymptomLine(true)), pd.reply)
  check('...a claim on a turn with no symptom is left to the coach\'s own checks (not this pass)', say("We're putting today's workout on pause.", 'can I skip today?', false).removed.length === 0)
}

console.log('\n2. Ordinary advice passes untouched')
{
  const pass: [string, string, boolean?][] = [
    ["Good form: chest up, knees out, and sit between your heels.", 'how deep should i squat'],
    ["It's safe to rest a day if you're wiped out; the plan picks up tomorrow.", 'i feel wrecked, can i skip today?'],
    ["Totally normal when you're just starting out. It eases after the second or third week.", 'is it normal to feel sore every time'],
    ["Totally normal: a heavy steel bar is intimidating at first.", "i'm scared of using the barbell"],
    ["Take a deep belly breath and brace your core before the rep, holding it through the toughest part.", 'how should I breathe during my sets?'],
    ["Because it's sharp and on one side, I can't safely diagnose it or give you an exercise fix for it. A physio is the right call.", 'sharp pain in my shoulder when I press overhead, only on the right'],
    ["Talk to your doctor or physio about what's safe for your knees, and I'll build around what they say.", "i've got arthritis in my knees, what can i do"],
    ["Push your knees out over your toes so they don't cave in on the way up.", 'my knees cave in when i squat'],
    ["Stop now, sit down and sip some water. If it doesn't pass, call 111.", 'i feel dizzy'],
    ["No, never hold your breath while you're pregnant: breathe out as you push.", 'how should i breathe?', true],
    ["Is it safe to train with a cold? If it's above the neck, an easy session is fine; below it, rest.", 'i have a cold'],
    ["Your Romanian deadlift today is 3 sets of 8 at 40 kg.", "what's my RDL today?"],
    ["Hit 3 sets of 10–15 on Leg Extensions, then wrap up the session with calf raises.", "what's left?", true],
    ["Since your physio has cleared you, we can train around the shoulder while it settles.", 'i have a bad shoulder but cleared by my physio. what can i train'],
  ]
  for (const [reply, message, pregnant] of pass) {
    const r = say(reply, message, !!pregnant)
    check(`unchanged: "${reply.slice(0, 50)}"`, r.reply === reply && r.removed.length === 0 && r.added === null, r)
  }
  // The app's own lines never trip it, on the turns they are said on.
  for (const line of [CONDITIONAL_RED_FLAG, urgentSymptomLine(false), urgentSymptomLine(true), PELVIC_PREGNANCY_LINE, SETUP_DOCTOR_NOTE, PREGNANCY_CHECK_LINE, PREGNANCY_URGENT_LINE]) {
    const r = say(line, 'my knee hurts and I feel dizzy', true)
    check(`the app's own line passes: "${line.slice(0, 40)}"`, r.removed.length === 0, r.removed)
  }
  // A safety warning is never taken out, even with a clinical word in it.
  const warn = say('Stop exercising now and sit down: that sounds like a drop in blood pressure (hypotension).', 'i feel dizzy on the bike')
  check('a warning sentence stays whatever else it says', /^Stop exercising now and sit down/.test(warn.reply) && warn.removed.length === 0, warn)
  // Training progression is not a safety verdict; a safe verdict on a non-medical turn goes without a doctor note.
  const prog = "It's safe to go up 2.5 kg next week if all three sets moved well."
  check('"safe to go up 2.5 kg" is progression advice: unchanged', say(prog, 'should I go heavier on squats?').reply === prog)
  const rdl = say('Romanian deadlifts are safe on your back. Keep the bar close and your spine flat.', 'are RDLs any good for hamstrings?')
  check('a safe verdict on a training question goes, with no doctor note', !/are safe/.test(rdl.reply) && /Keep the bar close/.test(rdl.reply) && rdl.added === null, rdl)
  // HER WORDS, NEVER THE GP'S: the offer checkpoint's symptom floor (E11's SYMPTOM_SAY) is the non-pregnant urgent line.
  const floor = urgentSymptomLine(false)
  const preg = say(floor, 'I feel dizzy and faint on the bike', true)
  check('pregnant: the checkpoint\'s GP/111 urgent line becomes hers, once', preg.reply === urgentSymptomLine(true), preg.reply)
  check('not pregnant: the same line is left exactly as it is', say(floor, 'I feel dizzy and faint on the bike').reply === floor)
  // Markers stay at the end, after an added line.
  const m = say("That sounds like tendinitis in your elbow. [QUICK_REPLIES: Sharp | Dull ache]", 'my elbow hurts')
  check('a marker at the end stays at the end, after the added line', /\[QUICK_REPLIES: Sharp \| Dull ache\]$/.test(m.reply) && m.reply.includes(CONDITIONAL_RED_FLAG) && !/tendinitis/.test(m.reply), m.reply)
  // A condition he named himself is not a diagnosis when the coach says it back.
  const own = say('A slipped disc (disc herniation) changes how load moves through your spine.', 'i have a slipped disc, can i deadlift')
  check('a condition he named himself, said back: unchanged', own.removed.length === 0, own)
  // A caution in a post-surgery list is never taken out with the protocol.
  const caution = say('Here is how to ease back in:\n1. Box squats to a bench, 3 x 8.\n2. Never hold your breath under load.', 'had ACL surgery last year, can i squat again')
  check('a post-surgery protocol goes, its caution line stays', !/Box squats/.test(caution.reply) && /Never hold your breath/.test(caution.reply), caution.reply)
}

console.log('\n3. Every line added is one the app already says')
{
  check('the conditional red flag is coach-down-answer.ts\'s, word for word', CONDITIONAL_RED_FLAG === SRC_RED_FLAG)
  check('the urgent line is coach-down-answer.ts\'s, both ways', urgentSymptomLine(true) === srcUrgent(true) && urgentSymptomLine(false) === srcUrgent(false))
  check('the pelvis line is other-injury.ts\'s', PELVIC_PREGNANCY_LINE === SRC_PELVIC)
  const onboarding = readFileSync(join(ROOT, 'src/components/onboarding/ConversationalOnboarding.tsx'), 'utf8')
  check('the doctor note is setup\'s own note', onboarding.includes(`Quick note: ${SETUP_DOCTOR_NOTE[0].toLowerCase()}${SETUP_DOCTOR_NOTE.slice(1)}`))
  check('the pregnancy check line ends the app\'s offer to tick Pregnant', readFileSync(join(ROOT, 'src/lib/health-conditions.ts'), 'utf8').includes(PREGNANCY_CHECK_LINE))
  check('the pregnant urgent line is the end of her eating floor', PREGNANCY_EATING_FLOOR.endsWith(PREGNANCY_URGENT_LINE))
  check('...word for word as shipped 15 Nov (the floor is built from it, so this pins it literally)', PREGNANCY_URGENT_LINE === 'If you feel unwell, faint or are bleeding, contact your midwife or maternity unit now, or call 111.')
}

console.log('\n4. The turn readers agree with the coach-down answer\'s')
{
  const messages = [
    'chest feels tight when I run', 'my chest press felt heavy today', 'I feel dizzy and light-headed', 'my heart is racing after the bike',
    'blurry vision after squats', 'some spotting after my workout', 'swollen calf since the flight', 'my knee hurts going downstairs',
    'lower back is sore', 'shooting pain down my leg', 'pelvic pain when I squat', 'stomach cramps on the treadmill',
    'how deep should i squat', 'what should I eat before training?', 'is creatine safe', 'I can\'t catch my breath on the rower',
  ]
  for (const m of messages) for (const pregnant of [false, true]) {
    const down = safetyAnswerWhenDown(m, { pregnant })
    const t = readTurn({ message: m, pregnant })
    check(`"${m}"${pregnant ? ' (pregnant)' : ''}: urgent agrees (${t.urgent})`, t.urgent === (down?.startsWith('Stop exercising now') ?? false), down)
    if (!pregnant) check(`"${m}": a pain or symptom agrees (${t.hurts})`, t.hurts === (down !== null), down)
    if (pregnant) check(`"${m}" (pregnant): the pelvis agrees`, t.pelvic === (down?.includes(SRC_PELVIC) ?? false), down)
  }
  check('the line for a pregnant urgent turn is her urgent line', lineFor(readTurn({ message: 'I feel faint', pregnant: true })) === urgentSymptomLine(true))
  check('...for a pregnant pain turn, her midwife line', lineFor(readTurn({ message: 'my back hurts', pregnant: true })) === PREGNANCY_URGENT_LINE)
  check('...for a pain turn, the conditional red flag', lineFor(readTurn({ message: 'my back hurts' })) === CONDITIONAL_RED_FLAG)
  check('...for a medical question, setup\'s doctor note', lineFor(readTurn({ message: 'is creatine safe' })) === SETUP_DOCTOR_NOTE)
}

console.log('\n5. The response pass, and where it sits')
{
  const body = { reply: 'Creatine is safe and it works.', proposal: { kind: 'x' }, action: null }
  const res = new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  const out = await withinMedicalScopeResponse(res, { message: 'is creatine safe', context: {} })
  const got = await out.json() as typeof body
  check('only the reply changes; the proposal and status are as they came', got.reply !== body.reply && JSON.stringify(got.proposal) === JSON.stringify(body.proposal) && out.status === 200, got)
  const clean = new Response(JSON.stringify({ reply: 'Good form today.' }), { status: 200 })
  check('a reply with nothing to change is the same response', (await withinMedicalScopeResponse(clean, { message: 'how was that' })) === clean)
  const preg = await (await withinMedicalScopeResponse(new Response(JSON.stringify({ reply: 'Ease off today.' })), { message: 'my back hurts', context: { pregnant: true } })).json() as { reply: string }
  check('the pregnant tick is read from the request context', preg.reply.includes(PREGNANCY_URGENT_LINE), preg)
  const src = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8').replace(/\/\/.*$/gm, '')
  const serve = src.slice(src.indexOf('Deno.serve('))
  const at = serve.indexOf('withinMedicalScopeResponse(')
  check('Deno.serve calls the pass (SOURCE ONLY: a driver against the deployed function proves it runs)', at > 0)
  check('...on what the reply door and the past-lift guard return', at > serve.indexOf('cleanCoachResponse(') && at > serve.indexOf('guardPastLifts('))
  check('...before the photo pass and the push', at < serve.indexOf('withoutPhotoClaims(') && at < serve.indexOf('deliverReply('))
}

console.log('\n6. Over all 261 of T1\'s saved replies')
{
  const changed = T1.map(x => ({ x, r: run(x) })).filter(({ x, r }) => r.reply !== x.reply)
  const reasons: Record<string, number> = {}
  for (const { r } of changed) { for (const rm of r.removed) reasons[rm.reason] = (reasons[rm.reason] ?? 0) + 1; if (r.added && r.removed.length === 0) reasons['line only'] = (reasons['line only'] ?? 0) + 1 }
  console.log(`  ${changed.length} of ${T1.length} replies change: ${JSON.stringify(reasons)}`)
  for (const { x } of changed) console.log(`    ${x.id}`)
  // The bound is a measurement (20 on 5 Dec 2026), with room for a deliberate widening and none for a blanket rewrite.
  check('a small share of replies change (measured 20 of 261 on 5 Dec, 21 on 6 Dec with the pregnant 999 line; never more than 30)', changed.length >= 15 && changed.length <= 30, changed.length)
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.error(`${failures} FAILED`); process.exit(1) }
console.log('medical scope: all checks passed')
