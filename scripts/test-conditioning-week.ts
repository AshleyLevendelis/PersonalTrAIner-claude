// HIS CONDITIONING WEEK, WORKED OUT BY THE APP (the lead's CSCS ruling, 5 Dec 2026, his live report). Held by behaviour:
// the week's days and kinds, the easy base and its days, at most one hard session (none with two or more classes, a
// beginner or low recovery), one round count the Start button reads, never the day before a class or heavy legs, never
// a third hard day in a row, a health condition at effort 7; the turn (his real days, four lines at most, the three
// buttons, no zone, no "flush", no "grappling"); the full week; the question detector; the one-tap write of every
// session (all or nothing). And by source: the coach's server answers with the app's turn, the phone's buttons are the app's.
import { readFileSync } from 'node:fs'
import { setSupabaseClient } from '../src/lib/supabase'
import { conditioningWeekFor, conditioningTurn, conditioningFullWeek, conditioningContextLine, weekShapeFrom, type WeekDayShape } from '../src/lib/conditioning-week'
import { asksSportConditioning, fatLossLineFor, CONDITIONING_BUTTONS, conditioningAddLabel, isConditioningAdd } from '../src/lib/sport-conditioning-ask'
import { parseIntervalSuggestion } from '../src/lib/timer-engine'
import { executeCardioSession } from '../src/lib/pending-action-executor'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

setSupabaseClient({ from: () => ({ upsert: () => Promise.resolve({ error: null }) }) } as never)
let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail).slice(0, 500)})` : ''}`) }
}
const W = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const shapeOf = (kinds: string) => kinds.split(' ').map((k, i) => ({ day: W[i], kind: ({ U: 'upper', L: 'legs', R: 'rest', C: 'cardio' } as Record<string, WeekDayShape['kind']>)[k] }))
const thai = (days: string[]) => [{ name: 'Muay Thai', intensity: 0.85, days, movement_demands: ['striking'] }] as never
const profile = (extra: Partial<UserProfile> = {}) => ({ concurrent_activities: thai(['Tuesday', 'Thursday']), training_experience: 'intermediate', recovery_capacity: 'moderate', health_conditions: [], equipment_access: 'full_gym', ...extra }) as unknown as UserProfile
const idx = (d: string) => W.indexOf(d)
const next = (d: string) => W[(idx(d) + 1) % 7]
const prev = (d: string, n = 1) => W[(idx(d) - n + 7) % 7]

console.log('1. The plan week, as the conditioning week reads it')
const week = { days: [
  { day: 'Monday', focus: 'Upper Body', exercises: [{ name: 'Bench Press' }] },
  { day: 'Wednesday', focus: 'Lower Body', exercises: [{ name: 'Barbell Squats' }] },
  { day: 'Friday', focus: 'Full Body', exercises: [{ name: 'Pull-Ups' }] },
  { day: 'Saturday', focus: 'Steady cardio', exercises: [], plannedActivity: { activity: 'Steady cardio', duration: 30, targetRpe: 5 } },
] } as unknown as MesocycleWeek
// B5e F6: legs is the plan's heavy leg day (a lower-body compound main lift, hard-days.ts), so a full-body day led by
// pull-ups is an upper day; the word reader called it legs.
check('upper, legs (a lower-body main lift), cardio and free days', weekShapeFrom(week).map(s => s.kind).join(' ') === 'upper rest legs rest upper cardio rest', weekShapeFrom(week))

console.log('\n2. Two classes a week (his Tue/Thu): the easy base only')
const tueThu = shapeOf('U R L R U R R')
const w2 = conditioningWeekFor(profile(), tueThu)
check('his classes, from his days', w2.classDays.join() === 'Tuesday,Thursday' && w2.hardSessions === 2)
check('no extra hard session: his classes are the hard 20%', !w2.sessions.some(s => s.kind === 'hard') && /hard part of the week/.test(w2.noHardBecause ?? ''), w2)
check('two easy sessions are wanted', w2.easyWanted === 2)
const easy2 = w2.sessions.filter(s => s.kind === 'easy')
check('every easy day is a free day, never a class day, never the day before a class or heavy legs',
  easy2.length > 0 && easy2.every(s => tueThu.find(x => x.day === s.day)?.kind === 'rest' && !w2.classDays.includes(s.day) && !w2.classDays.includes(next(s.day)) && tueThu.find(x => x.day === next(s.day))?.kind !== 'legs'), easy2.map(s => s.day))
check('...here Saturday and Sunday', easy2.map(s => s.day).join() === 'Saturday,Sunday', easy2.map(s => s.day))
check('30-45 minutes at talk-test pace, on the gym\'s bike or rower, with its reason', easy2.every(s => /30-45 min easy on the bike or rower, at a pace you could talk through/.test(s.line) && /recovery between rounds/.test(s.reason) && s.rounds === null))
check('fewer free days than wanted: said', (w => w.capped && /one free day away from your classes and leg days/.test(conditioningTurn(profile(), shapeOf('U R L R U L R')))) (conditioningWeekFor(profile(), shapeOf('U R L R U L R'))))
check('a home trainee jogs or walks it', /as a jog or brisk walk/.test(conditioningWeekFor(profile({ equipment_access: 'bodyweight' as never }), tueThu).sessions[0]?.line ?? ''))

console.log('\n3. One class a week: one hard session, placed safely')
const thuOnly = shapeOf('U R R R U R R')
const w3 = conditioningWeekFor(profile({ concurrent_activities: thai(['Thursday']) }), thuOnly)
const hard = w3.sessions.find(s => s.kind === 'hard')
check('exactly one hard session', w3.sessions.filter(s => s.kind === 'hard').length === 1, w3.sessions)
check('one round count: 5 rounds of 3 minutes, 1 minute easy, effort 8', hard?.rounds?.rounds === 5 && hard.rounds.workSeconds === 180 && hard.rounds.restSeconds === 60 && hard.targetRpe === 8)
check('...and its line reads back as exactly those rounds (the app\'s Start button)', JSON.stringify(parseIntervalSuggestion(hard?.line ?? '')) === JSON.stringify(hard?.rounds), hard?.line)
check('never the day before a class or heavy legs, never a class day', !!hard && !w3.classDays.includes(hard.day) && !w3.classDays.includes(next(hard.day)) && thuOnly.find(x => x.day === next(hard.day))?.kind !== 'legs', hard?.day)
check('two easy sessions besides it', w3.sessions.filter(s => s.kind === 'easy').length === 2)
// After the easy base takes Tuesday and Thursday, only Monday is left, and Monday follows Saturday's legs and Sunday's
// class: a third hard day in a row, so no hard session at all.
const three = conditioningWeekFor(profile({ concurrent_activities: thai(['Sunday']) }), shapeOf('R R U R R L R'))
check('never a third hard day in a row (Monday, after legs and a class, is refused, so none is placed)', !three.sessions.some(s => s.kind === 'hard') && /not next to a hard one/.test(three.noHardBecause ?? '') && three.sessions.filter(s => s.kind === 'easy').map(s => s.day).join() === 'Tuesday,Thursday', three)
check('the easy base comes first: a week with one free day gives it to the easy base, not the hard rounds', (w => w.sessions.length === 1 && w.sessions[0].kind === 'easy')(conditioningWeekFor(profile({ concurrent_activities: thai(['Thursday']) }), shapeOf('U R L R U L R'))))
// A week with rest days right before a class (Monday) and right before legs (Wednesday): neither is ever used.
const before = conditioningWeekFor(profile({ concurrent_activities: thai(['Tuesday']) }), shapeOf('R R R L U R R'))
check('no session the day before a class or heavy legs, on a week that offers both', before.sessions.length > 0 && before.sessions.every(s => s.day !== 'Monday' && s.day !== 'Wednesday'), before.sessions.map(s => s.day))
// A roomy week: two easy sessions, never more, and never back to back when the week has room.
// (A Saturday class: Tuesday and Wednesday rank first for the easy days; the spread moves the second to Thursday.)
const roomy = conditioningWeekFor(profile({ concurrent_activities: thai(['Saturday']) }), shapeOf('R R R R R R R'))
const roomyEasy = roomy.sessions.filter(s => s.kind === 'easy').map(s => idx(s.day))
check('a roomy week: exactly two easy sessions besides the hard one', roomyEasy.length === 2 && roomy.sessions.length === 3, roomy.sessions.map(s => s.day))
check('...never on consecutive days', roomyEasy.length === 2 && Math.abs(roomyEasy[0] - roomyEasy[1]) !== 1 && Math.abs(roomyEasy[0] - roomyEasy[1]) !== 6, roomy.sessions.map(s => s.day))
check('a non-combat sport gets 6 rounds of 2 minutes', conditioningWeekFor(profile({ concurrent_activities: [{ name: 'Football', intensity: 0.8, days: ['Thursday'], movement_demands: [] }] as never }), thuOnly).sessions.find(s => s.kind === 'hard')?.rounds?.rounds === 6)
check('a health condition: effort 7, hard but controlled, never all-out', (h => h?.targetRpe === 7 && /hard but controlled, about 7 out of 10, never all-out/.test(h.line))(conditioningWeekFor(profile({ concurrent_activities: thai(['Thursday']), health_conditions: ['high_blood_pressure'] as never, training_base_weeks: 4 as never }), thuOnly).sessions.find(s => s.kind === 'hard')))
check('...and only once weeks are logged: before that, no hard session', !conditioningWeekFor(profile({ concurrent_activities: thai(['Thursday']), health_conditions: ['high_blood_pressure'] as never }), thuOnly).sessions.some(s => s.kind === 'hard'))
check('a beginner or low recovery: no hard session', !conditioningWeekFor(profile({ concurrent_activities: thai(['Thursday']), training_experience: 'beginner' as never }), thuOnly).sessions.some(s => s.kind === 'hard') && !conditioningWeekFor(profile({ concurrent_activities: thai(['Thursday']), recovery_capacity: 'low' as never }), thuOnly).sessions.some(s => s.kind === 'hard'))
check('four or more classes: one easy session wanted', conditioningWeekFor(profile({ concurrent_activities: thai(['Monday', 'Tuesday', 'Thursday', 'Saturday']) }), shapeOf('R R U R U R R')).easyWanted === 1)

console.log('\n4. The turn')
const turn = conditioningTurn(profile(), tueThu)
const body = turn.replace(/\n\[QUICK_REPLIES:[^\]]*\]/, '')
check('names his real days', /Muay Thai on Tuesday and Thursday/.test(turn) && /Saturday and Sunday/.test(turn), turn)
check('four lines at most before the offer (a fat-loss line in front still fits)', body.split('\n\n').length - 1 <= 3 && conditioningTurn(profile({ concurrent_activities: thai(['Thursday']) }), thuOnly).replace(/\n\[QUICK_REPLIES:[^\]]*\]/, '').split('\n\n').length - 1 <= 3)
check('the buttons: Add these to my plan, Show me the full week, Not now', turn.endsWith(`[QUICK_REPLIES: "${CONDITIONING_BUTTONS.add}" | "${CONDITIONING_BUTTONS.week}" | "${CONDITIONING_BUTTONS.no}"]`), turn.slice(-120))
// THE BUTTON MATCHES THE QUESTION (6 Dec 2026, Builder T1): one session is "Want me to add it" over "Add it to my plan".
const fourClasses = profile({ concurrent_activities: thai(['Monday', 'Tuesday', 'Wednesday', 'Thursday']) })
const oneShape = shapeOf('R R R R R R U')
const one = conditioningTurn(fourClasses, oneShape)
check('the fixture has ONE session (four classes, one easy day)', conditioningWeekFor(fourClasses, oneShape).sessions.length === 1, conditioningWeekFor(fourClasses, oneShape).sessions)
check('one session: "Want me to add it" and the button "Add it to my plan"', /Want me to add it to your plan\?/.test(one) && one.endsWith(`[QUICK_REPLIES: "Add it to my plan" | "${CONDITIONING_BUTTONS.week}" | "${CONDITIONING_BUTTONS.no}"]`), one.slice(-160))
check('...and its full week the same', conditioningFullWeek(fourClasses, oneShape).endsWith('[QUICK_REPLIES: "Add it to my plan" | "Not now"]'), conditioningFullWeek(fourClasses, oneShape).slice(-120))
check('two sessions: "Want me to add these" and "Add these to my plan"', /Want me to add these to your plan\?/.test(turn) && turn.includes('"Add these to my plan"') && !turn.includes('"Add it to my plan"'))
check('...and its full week the same', conditioningFullWeek(profile(), tueThu).endsWith('[QUICK_REPLIES: "Add these to my plan" | "Not now"]'))
check('the label follows the count; either label is the app\'s add button, nothing else is', conditioningAddLabel(1) === 'Add it to my plan' && conditioningAddLabel(2) === 'Add these to my plan' && conditioningAddLabel(3) === 'Add these to my plan' && isConditioningAdd('Add it to my plan') && isConditioningAdd('Add these to my plan') && !isConditioningAdd('Show me the full week') && !isConditioningAdd('add it'))
const banned = (t: string) => /\bzones?\b|\bbpm\b|% ?of ?max|\bflush|\bgrappl|\bscrambles?\b/i.test(t)
const t3 = conditioningTurn(profile({ concurrent_activities: thai(['Thursday']) }), thuOnly)
check('no zone, no heart rate, no "flush", no "grappling" anywhere it can write', [turn, t3, conditioningFullWeek(profile(), tueThu), conditioningFullWeek(profile({ concurrent_activities: thai(['Thursday']) }), thuOnly)].every(t => !banned(t)))
check('one class: the hard line is its own paragraph, with the reason', t3.split('\n\n').some(l => /^Hard, \w+day: 5 rounds of 3 min hard, 1 min easy/.test(l) && /builds the repeat/.test(l)), t3)
check('unknown days: asked which days, once, with nothing placed and no buttons', (t => /Which days do you train it\?/.test(t) && !/QUICK_REPLIES/.test(t))(conditioningTurn(profile({ concurrent_activities: [{ name: 'Muay Thai', intensity: 0.85, days: [], movement_demands: [] }] as never }), tueThu)))
check('no sport at all: "your classes"', /^Your classes are your hard conditioning/.test(conditioningTurn(profile({ concurrent_activities: [] }), tueThu)))
check('the full week: seven day lines, his class, the guardrail, the offer', (t => W.every(d => t.includes(`${d}:`)) && /Tuesday: Muay Thai \(your hard session\)/.test(t) && /if you could not chat, slow down/.test(t) && /No extra hard session/.test(t) && !/\|.*\|.*\|/.test(t.replace(/\[QUICK_REPLIES:[^\]]*\]/, '')))(conditioningFullWeek(profile(), tueThu)))
check('the coach\'s line carries the same days', /Saturday easy/.test(conditioningContextLine(profile(), tueThu)) && /Tuesday and Thursday/.test(conditioningContextLine(profile(), tueThu)))

console.log('\n5. The question')
const Q1 = 'What exercises are best to improve cardio for muay thai?'
const Q2 = 'What would you add to my training to improve my muay thai cardio and on which days?'
check('his two questions are recognised', asksSportConditioning(Q1) && asksSportConditioning(Q2))
check('...and his fat-loss one', asksSportConditioning('I want to lose fat and also improve my cardio for muay thai. How can I best do that?'))
check('never a "why is it in my plan", a symptom, or a question with no sport', !asksSportConditioning('Why is cardio in my plan for muay thai?') && !asksSportConditioning('my chest gets tight doing cardio for muay thai, what should I do?') && !asksSportConditioning('How many cardio days should I do?') && !asksSportConditioning('what should I eat before muay thai?'))
check('a log of what he did is not an ask (a statement of what he WANTS now is: test:sport-conditioning-intent)', !asksSportConditioning('I did muay thai cardio today'))
check('the fat-loss line only with fat-loss words', /calorie target/.test(fatLossLineFor('I want to lose fat for muay thai') ?? '') && fatLossLineFor(Q2) === null)

console.log('\n6. One tap writes every session, or none')
const meso = [1, 2].map(n => ({ week_number: n, label: `W${n}`, block_number: 1, days: [
  { day: 'Monday', focus: 'Upper Body', exercises: [{ name: 'Bench Press', sets: 3 }] },
  { day: 'Wednesday', focus: 'Lower Body', exercises: [{ name: 'Barbell Squats', sets: 3 }] },
] })) as unknown as MesocycleWeek[]
const p = { id: '00000000-0000-4000-8000-000000000001' } as UserProfile
const both = await executeCardioSession(p, meso, { weekNumber: 1, scope: 'permanent', dayName: 'Saturday', activity: 'Easy aerobic base', minutes: 40, targetRpe: 4, also: [{ dayName: 'Tuesday', activity: 'Conditioning rounds', minutes: 30, targetRpe: 8, rounds: { rounds: 5, workSeconds: 180, restSeconds: 60 } }] })
const on = (r: typeof both, wk: number, d: string) => r.mesocycle.find(w => w.week_number === wk)?.days.find(x => x.day === d)?.plannedActivity
check('both days carry their session, in every week of the block', !!on(both, 1, 'Saturday') && on(both, 1, 'Tuesday')?.rounds?.rounds === 5 && !!on(both, 2, 'Saturday') && !!on(both, 2, 'Tuesday'), both.receipt)
check('...and the receipt names both', both.receipt.landed.length === 2 && both.receipt.failed.length === 0, both.receipt)
const blocked = await executeCardioSession(p, meso, { weekNumber: 1, scope: 'permanent', dayName: 'Saturday', activity: 'Easy aerobic base', minutes: 40, targetRpe: 4, also: [{ dayName: 'Monday', activity: 'Easy aerobic base', minutes: 40, targetRpe: 4, rounds: null }] })
check('a day that trains stops the whole tap, nothing written, and says which day', !on(blocked, 1, 'Saturday') && blocked.receipt.landed.length === 0 && /Monday already has a session/.test(blocked.receipt.failed[0]?.error ?? ''), blocked.receipt)

console.log('\n7. Wiring (source)')
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const coach = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
const intercept = coach.indexOf("asksSportConditioning(typeof message === 'string' ? message : '', sportNames, sportDaysKnown)")
const firstModel = coach.indexOf('const geminiKey = Deno.env.get')
check('the coach\'s server answers a sport-conditioning question with the app\'s turn, before any model call', intercept > 0 && firstModel > intercept && /reply: fat \? `\$\{fat\}\\n\\n\$\{context\.conditioning_turn\}` : context\.conditioning_turn/.test(coach))
check('...never with a symptom in the message', /&& !SYMPTOM_WORDS\.test\(String\(message\)\)\) \{/.test(coach))
check('the coach is told the words: clinch, never grappling, never flush', /CLINCH, never "grappling"/.test(coach) && /never "flush fatigue"/.test(coach))
check('the coach is given the conditioning week line', /context\.conditioning_line \? `- \$\{context\.conditioning_line\}/.test(coach))
check('no exam question in the prompt', ![Q1, Q2].some(q => coach.toLowerCase().includes(q.toLowerCase())))
const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
check('the phone sends the turn and the line, from the live week', /conditioning_turn: conditioningTurn\(profile, weekShapeFrom\(mesocycle\.find\(w => w\.week_number === activeSession\.liveWeek\)\)\)/.test(chat) && /conditioning_line: conditioningContextLine\(profile, weekShapeFrom/.test(chat))
check('"Add these to my plan" builds the card from the same function, only under the app\'s own offer', /const lastChips = lastCoach \? \[\.\.\.\(lastCoach\.quickReplies \?\? \[\]\), \.\.\.extractQuickReplies\(lastCoach\.content\)\] : \[\]/.test(chat) && /const conditioningAdd = !!lastCoach && lastChips\.some\(isConditioningAdd\)\s*&& \(\(isConditioningAdd\(userText\) && lastChips\.includes\(userText\)\)/.test(chat) && /const sessions = conditioningWeekFor\(profile, weekShapeFrom\(week\)\)\.sessions/.test(chat) && /kindOverride = 'propose_cardio_session'/.test(chat))
check('"Show me the full week" is the app\'s, never the coach\'s', /if \(userText === CONDITIONING_BUTTONS\.week && lastShown && [\s\S]{0,140}\.includes\(userText\)\) \{[\s\S]{0,200}conditioningFullWeek\(profile, weekShapeFrom/.test(chat))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
