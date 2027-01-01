// "30 MIN HOME WORKOUT" GOT A GYM SESSION (his live report, 18 Dec 2026, rated 2/10). He typed "I can't make it to the
// gym today. Can you give me a 30min home workout" and got a bodybuilding card: barbell squats at 82.5 kg, "About 39
// minutes", and a last line in the coach's words, "Can't make the gym, requests a 30-minute home workout".
// Holds:
//   1. his words are read: no gym (whole words), and the minutes he said;
//   2. the route: a gym-kit card on those words becomes the app's no-kit workout with HIS minutes, on the coach's
//      server (before its checkpoint) and in the app (before its own); anything else is left alone;
//   3. the backstop: the offer checkpoint refuses the gym-kit card on those words (rule 'nogym');
//   4. the minutes are a ceiling: every level, every length 15-60, the design's own time is at or under it, recomputed
//      here from the items, never read off the design's own number; and the card says it, with "Just today";
//   5. the coach's own "reason" is never a card line, for every kind (one place, before the card is stored);
//   6. the coach is told: the kind tool's description, §3d4 and the own-workout line route no-gym words to no_kit.
// The card on a real screen is verify:home-workout. Whether the real model calls the right tool is the exam's
// (home-workout-30-min). Run with: npm run test:home-workout
import { readFileSync } from 'node:fs'
import { saysNoGym, minutesSaid, noGymWorkout, offerWordsProblem, NO_GYM_SAY } from '../src/lib/offer-rules'
import { routeNoGym } from '../supabase/functions/chat-gemini/home-route'
import { designNoKitSession } from '../src/lib/no-kit-session'
import { withoutCoachReason } from '../src/lib/card-rationale'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail).slice(0, 400)})` : ''}`) }
}
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const HIS = "I can't make it to the gym today. Can you give me a 30min home workout"
const TODAY = '2026-12-18'

function main() {
  console.log('1. His words')
  for (const [said, want] of [
    [HIS, true], ["I can\u2019t make it to the gym today", true], ['Can I get a home workout?', true], ["I'm at home today, give me something", true],
    ["I'm in a hotel this week", true], ["I'm travelling, what can I do?", true], ['no gym today', true], ["I can't get to the gym", true],
    ['give me something with no equipment', true], ['no kit at all here', true], ['a workout without any equipment', true],
    ['can I do a bodybuilding session today instead', false], ["let's do a cardio workout today", false], ['I train in my home gym today, make it functional', false],
    ['the hotel gym has dumbbells, make it bodybuilding', false], ["can't wait to get to the gym", false], ['homework took ages, cardio today', false],
    ['I got home late, can today be a cardio session', false],
  ] as [string, boolean][]) check(`"${said}" ${want ? 'says' : 'does not say'} no gym`, saysNoGym(said) === want)
  for (const [said, want] of [[HIS, 30], ['a 30-minute workout', 30], ['20 mins', 20], ['45 min', 45], ['half an hour', 30], ['an hour', 60], ['a home workout', null], ['3 sets of 10', null]] as [string, number | null][]) {
    check(`"${said}" is ${want ?? 'no'} minutes`, minutesSaid(said) === want, minutesSaid(said))
  }

  console.log('\n2. The route, on both sides')
  const kindCall = [{ text: 'Want me to make today a bodybuilding session?' }, { functionCall: { name: 'propose_session_kind_today', args: { kind: 'bodybuilding', reason: "Can't make the gym, requests a 30-minute home workout" } } }]
  const r = routeNoGym(kindCall, HIS, TODAY)
  const call = r.parts.find(p => p.functionCall)?.functionCall
  check('his message: the kind call becomes the no-kit workout', call?.name === 'propose_own_workout' && call.args?.design === 'no_kit', r)
  check('...with HIS 30 minutes', call?.args?.minutes === 30, call?.args)
  check('...saved on today (so the card asks instead of today\'s session), no exercises from the model', call?.args?.mode === 'plan' && call.args.date === TODAY && Array.isArray(call.args.items) && (call.args.items as unknown[]).length === 0, call?.args)
  check('...and the model\'s words for the other card go with it', r.parts.length === 1 && !r.parts.some(p => p.text), r.parts)
  check('...the log names the route', r.rerouted === 'propose_session_kind_today->propose_own_workout', r.rerouted)
  const kept = routeNoGym(kindCall, 'can I do a bodybuilding session today instead', TODAY)
  check('a kind request with no no-gym words is left alone', kept.rerouted === null && kept.parts[1].functionCall?.name === 'propose_session_kind_today')
  const other = routeNoGym([{ functionCall: { name: 'propose_rest_day', args: {} } }], HIS, TODAY)
  check('another tool on the same words is left alone', other.rerouted === null && other.parts[0].functionCall?.name === 'propose_rest_day')
  check('no minutes said: none passed (the app uses his usual length)', !('minutes' in (noGymWorkout('propose_session_kind_today', "I'm at home today, can I have a workout", TODAY)?.args ?? { minutes: 1 })))
  check('no date known: started now', noGymWorkout('propose_session_kind_today', HIS, null)?.args.mode === 'start')
  const fn = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
  const atRoute = fn.search(/\n\s*const noGym = routeNoGym\(parts, message,/)
  const atAssign = fn.indexOf('parts = noGym.parts')
  const atCheck = fn.indexOf('const wordsProblem = wordsProblemOf(name, args)')
  const atCall = fn.indexOf('const functionCallPart = parts.find')
  check('the coach\'s server routes before it picks the call and before its checkpoint, and uses the routed parts', atRoute > 0 && atAssign > atRoute && atAssign < atCall && atCall < atCheck, { atRoute, atAssign, atCall, atCheck })
  const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  const atApp = chat.search(/\n\s*const noGym = result\.proposal && profile\.id \? noGymWorkout\(result\.proposal\.kind, userSaid,/)
  const atAppUse = chat.search(/\n\s*if \(noGym && result\.proposal\) result = \{ \.\.\.result, reply: '', proposal: \{ \.\.\.result\.proposal, kind: noGym\.tool, rawArgs: noGym\.args \} \}/)
  const atAppCheck = chat.indexOf('offerWordsProblem(result.proposal.kind, userSaid')
  check('the app does the same before its own checkpoint, and builds from the routed proposal', atApp > 0 && atAppUse > atApp && atAppUse < atAppCheck, { atApp, atAppUse, atAppCheck })

  console.log('\n3. The backstop')
  const refused = offerWordsProblem('propose_session_kind_today', HIS, { hedged: false })
  check('the kind card on his words is refused, by its own rule', refused?.rule === 'nogym' && refused.say === NO_GYM_SAY, refused)
  check('...and offers the no-kit workout in the app\'s words', /no-kit workout/.test(NO_GYM_SAY) && /how long/i.test(NO_GYM_SAY))
  check('a kind request with no no-gym words still passes', offerWordsProblem('propose_session_kind_today', 'can I do a bodybuilding session today instead', { hedged: false }) === null)
  check('the coach\'s server holds the same rule (synced copy)', /propose_session_kind_today: \{[^}]*rule: \{ words: \['today', 'nogym'\] \}/.test(readFileSync('supabase/functions/_shared/offer-rules.ts', 'utf8')))

  console.log('\n4. The minutes are a ceiling')
  // The design's own pricing, recomputed here: the warm-up's minutes, 1.5 a set with its rest, a finisher a minute a round.
  const priced = (items: { exercise?: string; cardio?: string; sets?: number; minutes?: number; reps?: string }[]) =>
    (items[0]?.minutes ?? 4) + items.slice(1).reduce((a, i) => a + (/^\d+s$/.test(i.reps ?? '') && ['Burpees', 'Mountain Climbers', 'High Knees', 'Shadow Boxing'].includes(i.exercise ?? '') ? (i.sets ?? 0) : (i.sets ?? 3) * 1.5), 0)
  const days = [
    { focus: 'Upper Pull & Core', exercises: ['Pull-Ups', 'Barbell Row', 'Face Pull', 'Plank'] },
    { focus: 'Lower', exercises: ['Barbell Back Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl'] },
    { focus: 'Push & Press', exercises: ['Barbell Bench Press', 'Overhead Press', 'Dumbbell Incline Press', 'Triceps Pushdown'] },
    null,
  ]
  const over: unknown[] = []
  let cases = 0
  for (const level of ['beginner', 'novice', 'intermediate', 'advanced'] as const) for (const planned of days) for (let m = 15; m <= 60; m += 1) {
    const s = designNoKitSession({ planned, minutes: m, level, stop: () => null })
    cases++
    const real = priced(s.items)
    if (real > m || s.minutes > m || s.items.filter((i, k) => k > 0 && !i.cardio).length < 3) over.push({ level, focus: planned?.focus ?? 'none', m, real, said: s.minutes, n: s.items.length })
  }
  check(`every level, day and length 15-60 (${cases} sessions): at or under the minutes, with at least two strength moves and the trunk`, over.length === 0, over.slice(0, 5))
  const his = designNoKitSession({ planned: days[0], minutes: 30, level: 'advanced', stop: () => null })
  check('his 30 minutes: about 30 or less, the day\'s main pattern first, no barbell', priced(his.items) <= 30 && /Row/.test(his.items[1]?.exercise ?? '') && !his.items.some(i => /barbell|dumbbell/i.test(i.exercise ?? '')), his)
  const wide = designNoKitSession({ planned: null, minutes: 25, level: 'intermediate', stop: () => null })
  check('25 minutes (the old design said 26): the finisher goes first, the strength work stays', priced(wide.items) <= 25 && !wide.items.some(i => i.exercise === 'Burpees') && wide.items.filter((i, k) => k > 0 && !i.cardio).length >= 4, wide.items)
  check('the card says how long, from the design, and "Just today" when it stands in for a plan session',
    /text: `About \$\{designed\.minutes\} minutes\.`/.test(chat) && /designed && replaces \? \[\{ severity: 'info' as const, text: SCOPE\.today\(replaces\.dayName\) \}\]/.test(chat))
  check('his own minutes (with a unit) come first, then the coach\'s, then a bare number of his, then his usual length (60 at most)',
    /minutes: (?:\(shape\.blockMinutes \? shape\.blockMinutes \+ 5 : null\) \?\? )?minutesStated\(said\) \?\? argNum\('minutes'\) \?\? minutesSaid\(said\) \?\? Math\.min\(60, Math\.round\(getDurationBudgetSeconds\(/.test(chat))

  console.log('\n5. The coach\'s reason is never a card line')
  const reason = "Can't make the gym, requests a 30-minute home workout"
  const d1 = withoutCoachReason({ lead: 'x', rows: [], rationale: reason }, { reason })
  check('a rationale that is the coach\'s reason goes', d1.rationale === undefined && d1.lead === 'x', d1)
  check('...whitespace and case do not save it', withoutCoachReason({ rows: [], rationale: `  ${reason.toUpperCase()} ` }, { reason }).rationale === undefined)
  check('his own quoted words stay', withoutCoachReason({ rows: [], rationale: 'I hate burpees' }, { reason: 'dislikes burpees', origin_verbatim_quote: 'I hate burpees' }).rationale === 'I hate burpees')
  check('the app\'s own sentence stays', withoutCoachReason({ rows: [], rationale: 'First on your swap list for Squat: it fits your kit and injuries.' }, { reason: 'knee hurts' }).rationale === 'First on your swap list for Squat: it fits your kit and injuries.')
  const atStrip = chat.indexOf('diff: withoutCoachReason(built.diff, result.proposal.rawArgs)')
  const atStore = chat.indexOf('const row = await createPendingAction({', chat.indexOf('const proposalKind = kindOverride ?? result.proposal.kind'))
  check('one place, for every kind: right before the coach\'s card is stored', atStrip > 0 && atStore > atStrip && chat.slice(atStrip, atStore).split('\n').length < 6, { atStrip, atStore })
  // EVERY BUILDER THAT DRAWS A RATIONALE draws it into `built` (or a builder returning into it), so the one place sees it.
  const sites = (chat.match(/rationale: (?:typeof rawArgs\.reason|why\b|reason\b)/g) ?? []).length
  check('the builders that pass the coach\'s reason are many, so the rule is one place, not twenty edits', sites >= 15, sites)

  console.log('\n6. The coach is told')
  const kindAt = fn.indexOf('name: "propose_session_kind_today"')
  const kindDesc = fn.slice(kindAt, fn.indexOf('\n    name: "', kindAt + 10))
  // H6 (19 Dec 2026): one line, WHERE_TODAY, read by every gym tool and the own-workout tool: where he trains decides.
  const where = (fn.match(/const WHERE_TODAY = "([^"]+)"/) ?? [])[1] ?? ''
  check('the kind tool\'s description carries the where-he-trains line', /\+ WHERE_TODAY \+/.test(kindDesc) && /AWAY from where they train for today's session[^.]*propose_own_workout/.test(where) && /AT THEIR USUAL TRAINING PLACE TODAY[^.]*stays on the gym tools/.test(where) && /the app never changes the tool you choose/.test(where))
  check('H7: somebody who trains at home, at home today, is on a normal plan day (the gym tools)', /SOMEBODY WHO TRAINS AT HOME[^.]*training at home today is on a normal plan day, not away: the gym tools/.test(where))
  check('H7: the kind tool\'s HIIT, circuit and no-weights words point a workout of its own at propose_own_workout', /AS A WORKOUT OF ITS OWN[^"]*is not this tool: it is propose_own_workout/.test(kindDesc + fn.slice(fn.indexOf('name: "propose_session_kind_today"'), fn.indexOf('name: "propose_session_kind_today"') + 4000)))
  check('...and no longer says its reason is shown on the card', !/shown on the card as the rationale/.test(kindDesc) && /never shown on the card/.test(kindDesc))
  const s3d4 = fn.slice(fn.indexOf('=== 3d4.'), fn.indexOf('=== 3d. SESSION VOLUME'))
  check('§3d4 says the same', /AWAY FROM A GYM TODAY is never this tool[^.]*\): propose_own_workout/.test(s3d4))
  check('the own-workout line says the same, and keeps a gym day on the gym tools', /away from any gym today with nothing named is design 'no_kit' with the minutes they said/.test(fn) && /AT A GYM TODAY they stay on the gym tools/.test(fn))
  for (const tool of ['propose_session_shorten', 'propose_session_rebuild', 'propose_train_today', 'propose_own_workout']) {
    const at = fn.indexOf(`name: "${tool}"`)
    check(`${tool}'s description carries the where-he-trains line`, at > 0 && /WHERE_TODAY/.test(fn.slice(at, fn.indexOf('parameters:', at))))
  }

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.log(`${failures} FAILED.`); process.exit(1) }
  console.log('A home workout is a home workout.')
}
main()
