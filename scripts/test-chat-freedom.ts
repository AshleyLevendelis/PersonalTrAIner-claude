// THE COACH ANSWERS WHAT IS ASKED (his report, 31 Dec 2026; docs/plans/chat-freedom.md). The logic half: any session on
// any day, which session his words mean, and the server's hand-back rules. Browser half: verify:chat-freedom.
import { readFileSync } from 'node:fs'
import { planDayChange, sessionForDate, dayChangeAsk, dayChangeCost, type SessionMove } from '../src/lib/session-move'
import { sessionHeSays, type NameableDay } from '../src/lib/session-named'
import { saysForGood } from '../src/lib/offer-rules'
import { missedDayView } from '../src/lib/missed-day'
import { asksForAChange, offerHeAccepts, offersInWords, readToolRefused, realToolName, withoutSentences, wrongFamily } from '../supabase/functions/chat-gemini/hand-back'
import { detectInventedScheme, planPromiseReason } from '../supabase/functions/_shared/plan-promise'
import { unaskedMainLiftSwap } from '../supabase/functions/chat-gemini/bro-science'
import { resolvePlainReply } from '../supabase/functions/chat-gemini/tool-reply'
import type { WorkoutDay } from '../src/lib/types'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail: unknown = '') => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name} ${JSON.stringify(detail)}`) } }
const day = (d: string, focus: string) => ({ day: d, focus, exercises: [{ id: d, name: focus, sets: 3, reps: '8' }] }) as unknown as WorkoutDay
const plan = [day('Monday', 'Push & Press'), day('Wednesday', 'Squat & Carry'), day('Thursday', 'Upper Pull & Core'), day('Friday', 'Hinge & Legs')]
const [MON, WED, THU, FRI, SAT] = ['2026-09-14', '2026-09-16', '2026-09-17', '2026-09-18', '2026-09-19']
const weekOf = (d: string) => Math.floor((Date.parse(d) - Date.parse('2026-09-07')) / 6048e5) + 1
const change = (fromDate: string, toDate: string, existing: SessionMove[] = [], trained: string[] = []) =>
  planDayChange({ fromDate, toDate, todayDate: WED, planFor: () => plan, weekOf, existing, trainedOn: d => trained.includes(d) })
const after = (writes: { fromDate: string; toDate: string | null }[], existing: SessionMove[] = []): SessionMove[] =>
  [...existing.filter(m => !writes.some(w => w.fromDate === m.fromDate)), ...writes.filter(w => w.toDate).map(w => ({ fromDate: w.fromDate, toDate: w.toDate! }))]
const holds = (date: string, moves: SessionMove[]) => sessionForDate({ date, plan, moves }).day?.focus ?? null

console.log('\n1. Any session on any day')
const his = change(MON, WED)
check('a missed session goes on a busy today', his.ok && his.toDate === WED && his.focus === 'Push & Press', his)
check('...and today\'s goes to the next free day, since Monday has gone', his.ok && his.displaced?.date === SAT && his.displaced.focus === 'Squat & Carry', his)
if (his.ok) {
  const m = after(his.writes)
  check('...and every reader sees it: today, Saturday and Monday', holds(WED, m) === 'Push & Press' && holds(SAT, m) === 'Squat & Carry' && holds(MON, m) === null, [holds(WED, m), holds(SAT, m), holds(MON, m)])
  check('...a day that gave one away and got one is not read as moved', sessionForDate({ date: WED, plan, moves: m }).movedTo === null)
  check('...said in one plain ask', dayChangeAsk(his, WED) === "do Monday's Push & Press today, and move Squat & Carry to Saturday", dayChangeAsk(his, WED))
  check('...with the recovery cost as one line', /next to Hinge & Legs \(Friday\)/.test(dayChangeCost(his, d => holds(d, [])) ?? ''))
  const back = after(his.writes.map(w => ({ fromDate: w.fromDate, toDate: w.was })))
  check('...and undone, every day is as it was', holds(MON, back) === 'Push & Press' && holds(WED, back) === 'Squat & Carry' && holds(SAT, back) === null)
}
const swap = change(FRI, WED)
check('two days still to come change places', swap.ok && swap.displaced?.date === FRI && swap.displaced.changedPlaces, swap)
if (swap.ok) { const m = after(swap.writes); check('...and both are drawn', holds(WED, m) === 'Hinge & Legs' && holds(FRI, m) === 'Squat & Carry')
  const undo = planDayChange({ fromDate: FRI, toDate: WED, todayDate: WED, planFor: () => plan, weekOf, existing: m })
  check('...swapping them again puts both home, with nothing left over', undo.ok && undo.writes.every(w => w.toDate === null), undo) }
const free = change(WED, SAT)
check('a free day is a plain move', free.ok && free.displaced === null && free.writes.length === 1)
check('a day already trained keeps its sets', !change(MON, WED, [], [WED]).ok && (change(MON, WED, [], [WED]) as { reason: string }).reason === 'started')
check('a session already trained is not moved', (change(MON, WED, [], [MON]) as { reason?: string }).reason === 'already_trained')
check('a session stays inside its plan week', (change(FRI, '2026-09-21') as { reason?: string }).reason === 'other_week')
check('a day that has gone takes nothing', (change(FRI, MON) as { reason?: string }).reason === 'gone')
const full = planDayChange({ fromDate: MON, toDate: WED, todayDate: WED, planFor: () => [...plan, day('Saturday', 'A'), day('Sunday', 'B')], weekOf })
check('no free day left: the other session sits out, and that is said', full.ok && !!full.displaced && full.displaced.date === null)

console.log('\n2. Which session his words mean')
const cells: NameableDay[] = [[MON, 'Monday', 'Push & Press'], [WED, 'Wednesday', 'Squat & Carry'], [THU, 'Thursday', 'Upper Pull & Core'], [FRI, 'Friday', 'Hinge & Legs'], [SAT, 'Saturday', null]].map(([date, dayName, focus]) => ({ date: date!, dayName: dayName!, focus, trained: false }))
const means = (said: string, c = cells) => sessionHeSays(said, c, { except: WED })?.dayName ?? null
for (const [said, want] of [['Could I have a upper body worjout for today instead?', 'Monday'], ["Move Monday's push session to tofay", 'Monday'], ['No. Do push and press today', 'Monday'],
  ['push day today', 'Monday'], ['bring fridays session forward to today', 'Friday'], ['leg day today', 'Friday'], ['pull day today', 'Thursday'], ['give me a cardio workout today', null],
  ['swap leg press for lunges today', null], ['Move Saturdays workout to today', null]] as [string, string | null][]) check(`"${said}" is ${want ?? 'no session'}`, means(said) === want, means(said))
check('one already trained gives way to one still to do', means('upper body today', cells.map(c => c.dayName === 'Monday' ? { ...c, trained: true } : c)) === 'Thursday')
check('"Fridays session" is one Friday, "Fridays" on its own is every Friday', !saysForGood('bring fridays session to today') && saysForGood('I want to train fridays'))

console.log('\n3. The missed-session card')
const view = missedDayView({ cell: { date: MON, dayName: 'Monday', state: 'missed', session: plan[0] } as never, today: WED, plan, weekOf, moves: [] })
check('offers today as well as the free day', !!view?.swapToday && view.runIt.kind === 'move' && view.runIt.date === SAT, view)
check('...saying where today\'s session goes', /Squat & Carry moves to Saturday/.test(view?.swapToday?.note ?? ''), view?.swapToday)
const started = missedDayView({ cell: { date: MON, dayName: 'Monday', state: 'missed', session: plan[0] } as never, today: WED, plan, weekOf, moves: [], trainedOn: d => d === WED })
check('...never once today has sets on it', started?.swapToday === null)

console.log('\n4. The server hands a wrong tool back to the coach')
check('a meal tool on words about a session is the wrong family', !!wrongFamily('propose_meal_day_move', "Move Monday's push session to tofay", '') && !!wrongFamily('propose_meal_day_move', 'swap today and friday around', ''))
check('...never on words about food, or a yes to a meal', wrongFamily('propose_meal_day_move', "swap tonight's dinner with fridays", '') === null && wrongFamily('propose_meal_day_move', 'yes', "Want me to swap Monday's dinner?") === null)
const names = new Set(['propose_session_move', 'propose_meal_day_move'])
check('an invented session tool is the real one', realToolName('propose_session_day_move', names) === 'propose_session_move' && realToolName('propose_meal_day_move', names) === 'propose_meal_day_move')
check('his yes is tied to the offer it answers', /swap those two/.test(offerHeAccepts('Yes, swap them', 'I can swap those around. Want me to swap those two?') ?? ''))
check('...not when he says yes, but', offerHeAccepts('yes but not today', 'Want me to move it?') === null && offerHeAccepts('Yes please', 'Nice work today.') === null)
check('a request is told from a question', asksForAChange('Do push and press today') && !asksForAChange('why am I doing squats today'))
check('an offer in words is seen', offersInWords("I can move Monday's session. Want me to?") && !offersInWords('Rest two minutes between squats.'))
check('the phone\'s refusal is read defensively', readToolRefused({ tool: 'nope', why: 'x' }, names) === null && readToolRefused({ tool: 'propose_session_move', args: null, why: 'Busy.' }, names)?.why === 'Busy.')

console.log('\n5. A check that is not about safety never replaces the answer')
check('an answer about days is not a rep scheme', detectInventedScheme("Move it to Saturday. This week you've got Front Squats 4 x 8 on Wednesday and next week it goes back to normal, 3 sets of 10 for the rest.", 'move it') === null)
check('...nor is one that names two weeks and one day\'s sets', detectInventedScheme("You've got three sessions left this week. Wednesday is Front Squats, 4 x 8, then carries for 3 sets of 10. The block carries on as normal from there, next week included.", 'my squat feels stuck') === null)
check('...a real one still is', detectInventedScheme('Drop to 5s this week, build to 6s next week, then add weight.', 'my squat is stuck') !== null)
check('...and his printed plan read out is not', detectInventedScheme('This week is 3 x 8, next week is 3 x 9.', 'what does next week look like?') === null)
check('a session changed for another is not a main lift changed', unaskedMainLiftSwap("Would you rather swap today's workout for a Push session instead?", ['Front Squats'], 'do push today', 'Front Squats first today.') === null)
check('...a main lift still is', unaskedMainLiftSwap("Let's swap your front squats for leg press.", ['Front Squats'], 'bit tired', '') !== null)
check('only the bad sentence goes', withoutSentences("Your squats are moving well. I'll drop your volume next week.", t => planPromiseReason(t)?.sentence ?? null) === 'Your squats are moving well.')
const legs = async (texts: string[], strip: boolean) => {
  const seen: string[] = []; let i = 0
  const test = (t: string) => planPromiseReason(t)?.sentence ?? null
  const r = await resolvePlainReply({ contents: [], firstParts: [{ text: texts[0] }], floor: 'FLOOR', askAgain: 'AGAIN: do push today',
    checks: [{ test, nudge: () => 'nudge', floor: 'CANNED PARAGRAPH', ...(strip ? { strip: (t: string) => withoutSentences(t, test) } : {}) }],
    callGemini: async (c: unknown[]) => { seen.push(JSON.stringify(c)); return { ok: true, parts: [{ text: texts[++i] ?? '' }] } } } as never)
  return { ...r, seen }
}
const bad = "I'll drop your volume for this week."
const kept = await legs([bad, `Monday's push session fits today. ${bad}`], true)
check('refused twice, the coach\'s own words stand without the sentence', kept.reply === "Monday's push session fits today.", kept)
const again = await legs([bad, bad, "Push & Press today it is, and it suits you."], true)
check('...nothing left: his question is asked again', again.reply === 'Push & Press today it is, and it suits you.' && /AGAIN: do push today/.test(again.seen.at(-1) ?? ''), again)
check('...the canned paragraph is never the answer', (await legs([bad, bad, bad], true)).reply === 'FLOOR')
check('a safety check keeps its exact words', (await legs([bad, bad], false)).reply === 'CANNED PARAGRAPH')

console.log('\n6. Wired, and safety left alone')
const strip = (s: string) => s.replace(/^\s*\/\/.*$/gm, '')
const app = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8')), srv = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
check('the phone sends the refusal back, once', /callGemini\(userText, placeholderId, turnFacts, reply, back\)/.test(app) && /tool_refused: toolRefused/.test(app))
check('...never on pain, a symptom, a GP hold or pregnancy', /const exact = wordsProblem\?\.rule === 'triaged' \|\| wordsProblem\?\.rule === 'gp' \|\| !!gpPlanSay\(profile\) \|\| isPregnant\(profile\) \|\| SYMPTOM_WORDS\.test\(userSaid\) \|\| mentionsPain\(userSaid\)/.test(app) && /if \(!exact\) handBackRef\.current =/.test(app))
check('...and the server keeps a triage or GP refusal for the app\'s words', /words && words\.rule !== "triaged" && words\.rule !== "gp"/.test(srv))
check('the screen writes through the same planner', /planDayChange\(/.test(readFileSync('src/components/exercise/WhatHappenedSheet.tsx', 'utf8')) && /undoDayChange\(profileId/.test(readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8')))

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`${failures} FAILED.`); process.exit(1) }
