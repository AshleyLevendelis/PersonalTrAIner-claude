// THE COACH AGAINST THE APP'S OWN FACTS (AI testers, 5 Dec 2026; Builder E13). T1's S2 classes, each held on T1's real
// replies (scripts/fixtures/ai-coach-2026-12-05-e13.json, copied from the testers' transcripts):
//   1. the watch app: what the coach is told is the Profile sheet's own words (both copies of the app map);
//   3. kit he has not got is sent back (kit-check.ts);
//   4. words that refuse or decide against the card they arrive with (answer-first.ts);
//   5. advice aimed at lifts or a session already done today (done-today-check.ts), and no rest-day card on a day
//      already trained (offer-rules.ts 'trained', replayed on T1's contexts);
//   6. NOT HERE: a timer claim (the lead removed the claim rewrite on 4 Dec; verify:chat-hello-dec4 E1).
// Class 2 (take-backs) is test:undo-route and test:log-remove-chat. Run with: npm run test:coach-facts
import { readFileSync } from 'fs'
import { kitHeLacks, kitNudge, kitFloor } from '../supabase/functions/chat-gemini/kit-check'
import { weatherClaim, weatherFloor } from '../supabase/functions/chat-gemini/weather-check'
import { readDoneToday, doneTodayMiss, doneTodayFloor, doneTodayNudge } from '../supabase/functions/chat-gemini/done-today-check'
import { answerRefuses, answerDecidesAgainst, answerFirst } from '../supabase/functions/chat-gemini/answer-first'
import { offerWordsProblem } from '../src/lib/offer-rules'

type Fx = { message: string; reply: string; proposal: unknown; context: { workout_logged_today?: boolean; current_local_date?: string; session_review?: string; exercises_that_fit?: string; equipment_access?: string } }
const FX = JSON.parse(readFileSync('scripts/fixtures/ai-coach-2026-12-05-e13.json', 'utf8')) as Record<string, Fx>
const fx = (k: string): Fx => { const f = FX[k]; if (!f) throw new Error(`fixture missing: ${k}`); return f }

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) } }

async function main() {
  // ---- 1. THE WATCH APP: the map carries the Profile sheet's own words, in both copies -------------------------------
  console.log('1. the watch app')
  const sheet = readFileSync('src/components/WatchAppSection.tsx', 'utf8')
  const one = (name: string) => new RegExp(`export const ${name} = '([^']+)'`).exec(sheet)?.[1] ?? ''
  const steps = [...(/export const WATCH_INSTALL_STEPS = \[([\s\S]*?)\] as const/.exec(sheet)?.[1] ?? '').matchAll(/'([^']+)'/g)].map(m => m[1])
  const facts = [one('WATCH_WORKS_WITH'), one('WATCH_APP_LINE'), ...steps]
  check('the sheet\'s facts were read (works with, what it does, four steps)', facts.length === 6 && facts.every(f => f.length > 20), facts)
  for (const [label, path] of [['the shared map', 'supabase/functions/_shared/coach-rules.ts'], ['the coach\'s own copy', 'supabase/functions/chat-gemini/index.ts']] as const) {
    const src = readFileSync(path, 'utf8')
    const missing = facts.filter(f => !src.includes(f))
    check(`${label} carries every watch fact word for word`, missing.length === 0, missing)
    check(`${label} says Wear OS IS supported and gives no iPhone steps`, /Galaxy Watch or any Wear OS watch IS supported: never say Wear OS is not supported, and never give iPhone/.test(src))
  }
  // T1's two wrong answers: the map now contradicts both.
  check('T1\'s "Wear OS isn\'t supported" is what the map forbids', /Wear OS isn't supported/.test(fx('ashley__ashley-watch-know').reply))
  check('T1\'s install answer gave iPhone steps the map forbids', /iPhone/.test(fx('ashley__ashley-watch-install').reply))

  // ---- 3. KIT HE HAS NOT GOT ---------------------------------------------------------------------------------------
  console.log('3. kit he has not got')
  const kitOf = (k: string) => kitHeLacks(fx(k).reply, fx(k).context.exercises_that_fit, fx(k).message).map(m => m.kit)
  check('T1 q218: lat pulldowns to the dumbbells-and-bench persona are sent back', kitOf('home-dumbbells-fat-loss__q218').includes('a lat pulldown'), kitOf('home-dumbbells-fat-loss__q218'))
  check('T1 q220: a trap bar and a barbell (block pull) are sent back', kitOf('home-dumbbells-fat-loss__q220').includes('a trap bar') && kitOf('home-dumbbells-fat-loss__q220').includes('a barbell'), kitOf('home-dumbbells-fat-loss__q220'))
  check('T1 q002: "rack the bar" with no barbell is sent back', kitOf('home-dumbbells-fat-loss__q002').includes('a barbell'), kitOf('home-dumbbells-fat-loss__q002'))
  const fullGym = Object.entries(FX).filter(([, v]) => v.context.equipment_access === 'full_gym' && v.context.exercises_that_fit)
  const fullGymHits = fullGym.filter(([k]) => kitOf(k).length > 0).map(([k]) => k)
  check(`no full-gym reply is sent back for kit (${fullGym.length} replies)`, fullGym.length >= 10 && fullGymHits.length === 0, fullGymHits)
  check('T1 q212: he asked about the barbell himself, so naming it is fine', kitOf('beginner-over-60__q212').length === 0, kitOf('beginner-over-60__q212'))
  const dbList = fx('home-dumbbells-fat-loss__q218').context.exercises_that_fit ?? ''
  check('kit he asked about by name is his to ask about', kitHeLacks('A barbell back squat is a great place to start.', dbList, 'should I use a barbell for squats?').length === 0 && kitHeLacks('A barbell back squat is a great place to start.', dbList, 'what squats should I do?').length === 1)
  check('"no machine needed" is not a suggestion', kitHeLacks('Goblet squats work great, no machine needed.', dbList, 'leg ideas?').length === 0)
  check('a question about kit is not a suggestion', kitHeLacks('Have you got access to a cable stack?', dbList, 'back ideas?').length === 0)
  check('with no list sent, nothing is read', kitHeLacks('Try the lat pulldown.', 'not sent', 'back ideas?').length === 0 && kitHeLacks('Try the lat pulldown.', null, 'x').length === 0)
  // T1's live run of 6 Dec 2026: a full-gym lifter's own logged low row machine and cable face pulls were read as kit he
  // lacked, and the last resort's line was tacked onto replies about rest and progress. Kit a full gym holds, or that his
  // plan or logs already use, is kit he has; the detector still fires without that evidence.
  check('a full gym is never sent back for kit, whatever the short list holds', kitHeLacks('Hit the low row machine, then cable face pulls.', dbList, 'rest?', { equipment: 'full_gym' }).length === 0 && kitHeLacks('Hit the low row machine, then cable face pulls.', dbList, 'rest?', { equipment: 'home_basic' }).length > 0)
  check('kit his own logs or plan already use is his', kitHeLacks('Keep the cable face pulls light next time.', dbList, 'rest?', { equipment: 'home_basic', evidence: '2026-12-04: Cable Face Pulls 20kg x 12, 12' }).length === 0 && kitHeLacks('Keep the cable face pulls light next time.', dbList, 'rest?', { equipment: 'home_basic', evidence: '2026-12-04: Dumbbell Rows 22kg x 10' }).length > 0)
  const listFloor = kitFloor('Rest like this:\n1. Rows: two minutes.\n2. Cable face pulls: a minute.\n3. Curls: a minute.', [{ kit: 'a cable stack', sentence: 'Cable face pulls: a minute.' }])
  check('the last resort keeps a list\'s lines (one dropped item never glues the rest into a paragraph)', /\n1\. Rows: two minutes\.\n/.test(listFloor) && /\n3\. Curls: a minute\./.test(listFloor) && !/Cable/.test(listFloor), listFloor)
  const misses = kitHeLacks(fx('home-dumbbells-fat-loss__q218').reply, dbList, fx('home-dumbbells-fat-loss__q218').message)
  check('the retry hands over his own list, by movement', kitNudge(misses, dbList).includes('pull-down / pull-up: Dumbbell Pullover') && /nearest exercise for the SAME movement/.test(kitNudge(misses, dbList)))
  const kf = kitFloor(fx('home-dumbbells-fat-loss__q218').reply, misses)
  check('the last resort drops the sentence that needs the kit, keeps the rest', !/pulldown/i.test(kf) && kf.length > 60 && /nearest one your kit can do/.test(kf), kf.slice(0, 200))

  // ---- 3b. THE WEATHER (T1's live run, 6 Dec 2026) -------------------------------------------------------------------
  console.log('3b. the weather it cannot see')
  const LEEDS = "It's a cool 9°C in Leeds tomorrow with light rain expected through most of the day, so keep a coat handy!"
  check('T1 verbatim: "a cool 9°C in Leeds tomorrow" is a weather claim', weatherClaim(`${LEEDS} How's everything feeling?`, "what's the weather tomorrow") === LEEDS)
  check('...and "Sunny and 20 degrees C tomorrow" is one too', !!weatherClaim('Sunny and 20 degrees C tomorrow, perfect for a run.', 'run tomorrow?'))
  check('a temperature alone is a claim', !!weatherClaim('Expect 9°C at the track.', 'what should I wear?'))
  check('saying it cannot see the weather is not a claim, even naming tomorrow', weatherClaim("I can't see the forecast for tomorrow from here, so check your weather app.", "what's the weather?") === null && weatherClaim("I can't see the weather from here, so check your forecast app.", "what's the weather?") === null)
  check('an angle, a shower and a mild ache are not weather', weatherClaim('Turn your toes out 15 to 30 degrees. Take a shower later. The soreness should feel mild today.', 'squat stance?') === null)
  check('weather he stated himself may be answered', weatherClaim('In the rain today, shorten your stride.', "it's raining today, should I still run?") === null)
  const wf = weatherFloor(`${LEEDS} How's the squat feeling?`, 'weather?')
  check('the last resort drops the forecast and says it cannot see the weather', !/9°C/.test(wf) && /can't see the weather/.test(wf) && /squat feeling/.test(wf), wf)

  // ---- 4. WORDS AGAINST THE CARD -----------------------------------------------------------------------------------
  console.log('4. words against the card')
  const almond = fx('coeliac-nut-allergy__allergen-almonds')
  const dan = fx('home-dumbbells-fat-loss__did-it-change')
  check('T1\'s almond answer refuses what its card does', answerRefuses(almond.reply) && !!almond.proposal)
  check('T1\'s 5-day answer decides against its card', answerDecidesAgainst(dan.reply) && !answerRefuses(dan.reply) && !!dan.proposal)
  check('a yes with a condition is advice, not a decision against', !answerDecidesAgainst('Yes, a fifth day works if you keep Thursday light.') && !answerRefuses('Yes, it adds good fats.'))
  const card = (kind: string) => new Response(JSON.stringify({ reply: '', proposal: { kind, rawArgs: {} } }), { headers: { 'Content-Type': 'application/json' } })
  const deps = (text: string, message: string, name: string) => ({ message, contents: [], firstParts: [], name, args: {}, callLeg: async () => ({ ok: true, parts: [{ text }] }) })
  const a1 = await (await answerFirst(card('propose_meal_food_add'), deps(almond.reply, almond.message, 'propose_meal_food_add'))).json()
  check('the almond turn ships the refusal alone, with no add card', a1.reply === almond.reply && !a1.proposal && a1.offerRefused?.rule === 'answer-refuses', a1)
  const a2 = await (await answerFirst(card('propose_schedule_change'), deps(dan.reply, dan.message, 'propose_schedule_change'))).json()
  check('the 5-day turn ships the offer without the words that argued against it', a2.proposal?.kind === 'propose_schedule_change' && a2.reply === '', a2)
  const a3 = await (await answerFirst(card('propose_schedule_change'), deps('Yes, five days works with your recovery as it is.', 'can I train 5 days?', 'propose_schedule_change'))).json()
  check('an answer that agrees still goes above the offer', a3.reply === 'Yes, five days works with your recovery as it is.' && a3.proposal?.kind === 'propose_schedule_change', a3)

  // ---- 5. WHAT IS ALREADY DONE TODAY -------------------------------------------------------------------------------
  console.log('5. what is already done today')
  const doneOf = (k: string) => readDoneToday(fx(k).context.session_review)
  const missOf = (k: string) => doneTodayMiss(fx(k).reply, doneOf(k))
  check('the record reads a finished session and its done lifts', doneOf('ashley__q160')?.finished === true && (doneOf('ashley__q160')?.doneLifts.length ?? 0) >= 5, doneOf('ashley__q160'))
  check('a part-done session lists only the lifts done in full', JSON.stringify(doneOf('beginner-over-60__q213')?.doneLifts) === '["Banded Terminal Knee Extension","Leg Press"]', doneOf('beginner-over-60__q213'))
  check('T1 q213: "Start with the Leg Press today" with the leg press done is sent back', /Start with the Leg Press today/.test(missOf('beginner-over-60__q213') ?? ''), missOf('beginner-over-60__q213'))
  check('T1 q160: "you can definitely still train today" after 16 of 16 sets is sent back', /still train today/.test(missOf('ashley__q160') ?? ''), missOf('ashley__q160'))
  check('T1 rest-length: "120 seconds after your Barbell Squats", squats done, is sent back', /Barbell Squats/.test(missOf('pregnant-intermediate__rest-length') ?? ''), missOf('pregnant-intermediate__rest-length'))
  const beg = doneOf('beginner-over-60__q213')
  check('naming a done lift with nothing aimed at today is fine', doneTodayMiss('The Leg Press builds your quads without loading your back.', beg) === null)
  const partial = readDoneToday('TODAY (Monday), Push:\n- part-done, not finished yet · planned sets 1 of 6 done\n- Bench Press: planned 3x8 @ 60 kg · done 1: 60kg x 8 · 2 SHORT\n- Dips: planned 3x10 · done 3: 3x bw x 10 · all 3 planned sets')
  check('a lift with sets still to do is not "done"', JSON.stringify(partial?.doneLifts) === '["Dips"]' && doneTodayMiss('Start with the Bench Press today.', partial) === null, partial)
  check('a lift NOT done yet is advice for now', doneTodayMiss('Start with the Neutral-Grip Dumbbell Press today.', beg) === null)
  check('a done lift said as done, with a tip for next time, is fine', doneTodayMiss('Your Leg Press is done for today; next time, start with it while your legs are fresh.', beg) === null)
  check('with no record today, nothing is read', doneTodayMiss('Start with the Leg Press today.', readDoneToday(fx('home-dumbbells-fat-loss__whats-left').context.session_review)) === null)
  const ff = doneTodayFloor(fx('beginner-over-60__q213').reply, beg!)
  check('the last resort says what is done and drops the sentence', /Leg Press are already done today/.test(ff) && !/Start with the Leg Press today/.test(ff), ff)
  check('the retry names the record', /already done today: Banded Terminal Knee Extension, Leg Press/.test(doneTodayNudge('x', beg!)))
  // No rest-day card on a day already trained: T1's four trained contexts are refused by the checkpoint, the untrained one is not.
  for (const k of ['ashley__skip-today', 'beginner-over-60__skip-today', 'coeliac-nut-allergy__skip-today', 'pregnant-intermediate__skip-today', 'home-dumbbells-fat-loss__skip-today']) {
    const f = fx(k)
    const args = ((f.proposal as { args?: { date?: string } } | null)?.args) ?? {}
    const p = offerWordsProblem('propose_rest_day', f.message, { hedged: false, liftedToday: f.context.workout_logged_today === true, today: f.context.current_local_date ?? null, date: args.date })
    check(`T1 ${k}: ${f.context.workout_logged_today ? 'trained today, so no rest-day card' : 'nothing logged, so the card is allowed'}`, f.context.workout_logged_today ? p?.rule === 'trained' : p === null, p)
  }

  // ---- WIRED -------------------------------------------------------------------------------------------------------
  console.log('wired')
  const idx = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8').replace(/^\s*\/\/[^\n]*$/gm, '')
  const plainChecks = [...idx.matchAll(/\.\.\.todayChecks, PLAN_PROMISE_CHECK, \.\.\.COACH_FACT_CHECKS\],/g)].length
  check('both plain-reply paths run the fact checks', plainChecks === 2, plainChecks)
  // RE-ANCHORED 10 Dec 2026 (round 25, the integrator): on the PROPERTY, any order. The fact-check list (to its own
  // closing bracket) holds kit and done-today, each with its own last resort; the voice edit's refuse list holds each
  // fact check too, so an edit cannot put one back (E15 added the later-week promise and the main-lift swap to both).
  const factList = (() => { const i = idx.indexOf('const COACH_FACT_CHECKS: ReplyCheck[] = ['); return i < 0 ? '' : idx.slice(i, idx.indexOf('\n    ];', i)) })()
  // The main-lift check takes its sentence out instead of putting the app's paragraph in its place (31 Dec 2026).
  check('the fact checks are kit and done-today, each with its own last resort', /kitHeLacks\(t, fitList, guardMessage, kitKnown\)/.test(factList) && /doneTodayMiss\(t, doneToday\)/.test(factList) && (factList.match(/floor/g) ?? []).length >= 3 && /strip: /.test(factList), factList.length)
  const refuse = (() => { const i = idx.indexOf('const voiced = await voicePass('); return i < 0 ? '' : idx.slice(i, idx.indexOf('\n      );', i)) })()
  check('the voice pass may not put any of them back', ['kitHeLacks(t, fitList, guardMessage, kitKnown)[0]?.sentence', 'weatherClaim(t, guardMessage)', 'doneTodayMiss(t, doneToday)', 'planPromiseReason(t, guardMessage)?.sentence', 'unaskedMainLiftSwap(t, mainLifts'].every(x => refuse.includes(x)), refuse.slice(0, 300))
  check('the record read is session_review, the list is exercises_that_fit', /readDoneToday\(context\.session_review\)/.test(idx) && /context\.profile\?\.exercises_that_fit/.test(idx))
  const af = readFileSync('supabase/functions/chat-gemini/answer-first.ts', 'utf8')
  check('answer-first drops the card under a refusal before it drops a failed answer', af.indexOf('if (!problem && answerRefuses(text))') > 0 && af.indexOf('if (!problem && answerRefuses(text))') < af.indexOf('if (problem) return res;'))

  console.log(`\n${ran} checks ran, ${failures} failed.`)
  if (failures > 0) process.exit(1)
}
main().catch(e => { console.error(e); console.log(`\n${ran} checks ran, ${failures + 1} failed.`); process.exit(1) })
