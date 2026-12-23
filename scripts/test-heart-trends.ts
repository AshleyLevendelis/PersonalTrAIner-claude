// test:heart-trends — WHAT THE HEART RATE SAYS ABOUT HIS TRAINING (his "Build 1, 2 and 3 now", 25 Nov 2026).
// 1. fitness: the same steady session at a lower heart rate, like for like only, a fall only;
// 2. recovery: a raised resting heart rate on three mornings against his usual, never on two, never on thin data;
// 3. the coach's opener offers a lighter day, only before a training day's session, once per run, naming no cause;
// 4. the coach is told, through one picture read with this person's name on every read, and its prompt holds the
//    lines (never a target, never a cause, offer never change);
// 5. Home and the corner of every screen draw them.
import { readFileSync } from 'fs'

const store = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
}

import { fitnessTrends, recoveryFlag, easyRanHard, type CardioHeartRow } from '../src/lib/heart-trends'
import { decide, type DecideState, type Finding } from '../src/lib/coach-decide'
import { coachSays, coachButtons } from '../src/lib/coach-says'
import { readHeartPicture, heartContextForCoach } from '../src/lib/health-heart'
import { setSupabaseClient } from '../src/lib/supabase'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== '' ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
const day = (base: string, n: number) => new Date(Date.parse(`${base}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const T = '2026-11-25'

async function main() {
  console.log('\n1. Fitness: the same steady session at a lower heart rate')
  const jog = (ago: number, hr: number, extra: Partial<CardioHeartRow> = {}): CardioHeartRow =>
    ({ date: day(T, -ago), activity_name: 'Easy jog', duration_minutes: 30, intensity_rpe: 4, avg_heart_rate: hr, ...extra })
  const falling = [jog(42, 153), jog(35, 151), jog(21, 147), jog(14, 144), jog(7, 142), jog(0, 140)]
  const f = fitnessTrends(falling)
  check('six easy jogs over six weeks, 152 down to 141: one line, first two against last two', f.length === 1 && f[0].from === 152 && f[0].to === 141 && f[0].weeks === 6, f)
  check('...said as "Easy jog: average heart rate 152 → 141 over 6 weeks"', f[0]?.line === 'Easy jog: average heart rate 152 → 141 over 6 weeks', f[0]?.line)
  check('a RISE is never shown (heat, sleep or a cold could be the cause)', fitnessTrends([jog(42, 140), jog(35, 141), jog(14, 148), jog(0, 150)]).length === 0)
  check('a fall under 3 beats is not shown', fitnessTrends([jog(42, 150), jog(35, 150), jog(14, 148), jog(0, 148)]).length === 0)
  check('...and a fall of exactly 3 is', fitnessTrends([jog(42, 150), jog(35, 150), jog(14, 147), jog(0, 147)]).length === 1)
  check('three sessions are too few', fitnessTrends(falling.slice(-3)).length === 0)
  check('four sessions inside three weeks are too close together', fitnessTrends([jog(18, 153), jog(12, 151), jog(6, 142), jog(0, 140)]).length === 0)
  check('...and four over exactly three weeks count', fitnessTrends([jog(21, 153), jog(14, 151), jog(7, 142), jog(0, 140)]).length === 1)
  check('hard efforts are left out (an interval session\'s average says nothing about fitness)', fitnessTrends(falling.map(r => ({ ...r, intensity_rpe: 8 }))).length === 0)
  check('...Steady (RPE 6) still counts', fitnessTrends(falling.map(r => ({ ...r, intensity_rpe: 6 }))).length === 1)
  const mixedLength = [jog(42, 153, { duration_minutes: 60 }), jog(35, 151, { duration_minutes: 60 }), jog(21, 147), jog(14, 144), jog(7, 142), jog(0, 140)]
  check('sessions of a different length are left out: the two 60-minute runs are not the start, the first 30-minute ones are (147 and 144 -> 146)', fitnessTrends(mixedLength)[0]?.from === 146 && fitnessTrends(mixedLength)[0]?.sessions === 4, fitnessTrends(mixedLength))
  check('different activities are never compared with each other', fitnessTrends([jog(42, 153), jog(35, 151), { ...jog(7, 140), activity_name: 'Bike' }, { ...jog(0, 139), activity_name: 'Bike' }]).length === 0)
  check('...while the same name in other case or spacing is the same activity', fitnessTrends([jog(42, 153), jog(35, 151), { ...jog(7, 142), activity_name: ' easy  JOG' }, jog(0, 140)]).length === 1)
  check('a session with no heart rate is skipped, not counted as zero', fitnessTrends([...falling, jog(3, 0), { ...jog(1, 0), avg_heart_rate: null }])[0]?.to === 141)

  console.log('\n2. Recovery: a raised resting heart rate, three mornings running')
  const rest = (ago: number, bpm: number) => ({ date: day(T, -ago), bpm })
  const usualWeeks = Array.from({ length: 14 }, (_, i) => rest(i + 4, 58))
  const raised = [...usualWeeks, rest(2, 64), rest(1, 65), rest(0, 63)]
  const flag = recoveryFlag(raised, T)
  check('58 usual, then 64, 65, 63: raised, about 6 above', flag?.usual === 58 && flag?.above === 6 && flag?.since === day(T, -2), flag)
  check('...said with the number and his usual, and no cause', flag?.line === 'Your resting heart rate has been about 6 above your usual (58) for 3 mornings.', flag?.line)
  check('two raised mornings are not enough', recoveryFlag([...usualWeeks, rest(2, 58), rest(1, 65), rest(0, 64)], T) === null)
  check('a morning with no reading breaks the run', recoveryFlag([...usualWeeks, rest(2, 64), rest(0, 64)], T) === null)
  check('4 above is not raised; 5 above is', recoveryFlag([...usualWeeks, rest(2, 62), rest(1, 62), rest(0, 62)], T) === null && recoveryFlag([...usualWeeks, rest(2, 63), rest(1, 63), rest(0, 63)], T) !== null)
  check('under five usual mornings: nothing said (no baseline to stand on)', recoveryFlag([rest(4, 58), rest(5, 58), rest(6, 58), rest(7, 58), rest(2, 70), rest(1, 70), rest(0, 70)], T) === null)
  check('the raised mornings are not part of their own usual (days 1-3 high, a baseline from 4 on)', recoveryFlag([...usualWeeks, rest(3, 70), rest(2, 64), rest(1, 65), rest(0, 63)], T)?.usual === 58)
  check('his usual is the middle reading, so one odd morning does not move it', recoveryFlag([...usualWeeks.slice(1), rest(4, 90), rest(2, 64), rest(1, 65), rest(0, 63)], T)?.usual === 58)

  console.log('\n3. The coach offers a lighter day, before the session and once a run (coach-decide.ts, 22 Dec 2026)')
  const offered: Finding = { id: 'raised_rhr', kind: 'before', subject: 'resting-heart-rate', state: flag!.since, forDate: T, data: { above: flag!.above, usual: flag!.usual, mornings: 3, lift: null } }
  const say = (f: Finding) => coachSays(f, { today: T })
  const at = (o: Partial<DecideState> = {}, f: Finding = offered) => decide({
    surface: 'chat', now: Date.parse(`${T}T08:00:00Z`), today: T, minute: 480, usual: {}, days: { [T]: { session: true, logged: false } },
    findings: [{ ...f, ...coachButtons(f, { today: T }) }], sent: [], activity: { lastUserMessageAt: null, lastTrainedAt: null }, lastActivityDate: day(T, -2), plannedPast: [], switches: {}, introDone: true, trainingTimeAsked: true, ...o,
  }, say)
  const o = at()
  check('a training day with nothing logged: the offer', 'finding' in o && o.finding === 'raised_rhr', o)
  const text = 'text' in o ? o.text : ''
  check('...says the reading and offers today lighter, naming no cause and no target', /6/.test(text) && !/\b(ill|sick|infection|virus|overtrain|zone|bpm target|train at)\b/i.test(text), text)
  check('...with the shortest version and a "keep it" beside it', 'chips' in o && JSON.stringify(o.chips) === JSON.stringify(['Give me the shortest version today', 'I feel fine, keep it as it is']), o)
  check('not on a rest day (nothing to lighten)', !('finding' in at({ days: { [T]: { session: false, logged: false } } })))
  check('not once a set is logged', !('finding' in at({ days: { [T]: { session: true, logged: true } } })))
  check('never on the phone: the reading is not stored or sent', !('finding' in at({ surface: 'phone', minute: 600, now: Date.parse(`${T}T10:00:00Z`) })))
  const said = { kind: 'before' as const, point: 'resting-heart-rate/raised_rhr', state: flag!.since, forDate: day(T, -1), at: Date.parse(`${day(T, -1)}T08:00:00Z`), date: day(T, -1), answeredAt: 1 }
  check('raised ONCE per run of raised mornings', !('finding' in at({ sent: [said] })))
  check('...a new run (a later first morning) is raised afresh', 'finding' in at({ sent: [said] }, { ...offered, state: day(T, 5) }))

  console.log('\n4. The coach is told, from one picture')
  const asked: string[] = []
  const tables: Record<string, unknown[]> = {
    daily_resting_heart_rate: raised.map(r => ({ ...r, profile_id: 'p1' })),
    cardio_logs: falling.map(r => ({ ...r, user_id: 'p1', max_heart_rate: r.avg_heart_rate! + 20 })),
    workout_sessions: [{ profile_id: 'p1', date: day(T, -1), split_type: 'Legs', avg_heart_rate: 118, max_heart_rate: 161 }],
  }
  const query = (table: string) => {
    const filters: string[] = []
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => { filters.push(`${c}=${v}`); return q },
      gte: (c: string, v: unknown) => { filters.push(`${c}>=${v}`); return q },
      lte: (c: string, v: unknown) => { filters.push(`${c}<=${v}`); return q },
      then: (res: (x: unknown) => void) => { asked.push(`${table}: ${filters.join(' & ')}`); res({ data: tables[table] ?? [], error: null }) },
    }
    return q
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setSupabaseClient({ from: query } as any)
  const pic = await readHeartPicture('p1', T)
  check('the picture holds the resting trend, the flag, the fitness line and the week\'s sessions', !!pic.resting && pic.recovery?.above === 6 && pic.fitness.length === 1 && pic.sessions.length === 3, { ...pic, fitness: pic.fitness.length })
  check('every read names this person, and resting reads far enough back for his usual (20 days)', asked.length === 3 && asked.every(a => /(user_id|profile_id)=p1/.test(a)) && asked.some(a => a.startsWith('daily_resting_heart_rate') && a.includes(`date>=${day(T, -20)}`)), asked)
  const ctx = heartContextForCoach(pic)
  check('the coach is told the flag, the fitness line and each session\'s average and highest', ctx.includes(flag!.line) && ctx.includes('Easy jog: average heart rate 152 → 141 over 6 weeks') && ctx.includes(`${day(T, -1)}: Legs session, average 118, highest 161.`), ctx)
  check('nothing to tell: nothing said (a person with no watch costs the coach no words)', heartContextForCoach({ resting: null, recovery: null, fitness: [], sessions: [] }) === '')
  const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  check('the chat sends the picture as heart_rate_context, hands the flag to the decision, and waits for it before speaking', /heart_rate_context:\s*heartContext/.test(chat) && /resting: restingFlag,/.test(chat) && /setHeartContext\(m\.heartContextForCoach\(picture\)\)/.test(chat) && /const coachReady =[\s\S]{0,300}heartLoaded && !zonesReading/.test(chat))
  const fn = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
  // RE-ANCHORED 6 Dec 2026 (Builder E14): the facts ride with his message and the rule is in the cached rulebook.
  const sec = fn.slice(fn.indexOf('- HEART RATE: use it'), fn.indexOf('- HEART RATE: use it') + 1600)
  check('the coach\'s instructions show the facts and say: never a target or zone, never a cause, GP if worried, offer never change',
    /HEART RATE \(from their watch[^\n]*\n\$\{context\.heart_rate_context\}/.test(fn) && /NEVER give a heart rate target, zone/.test(sec) && /never name a cause/.test(sec) && /GP/.test(sec) && /OFFER a lighter day/.test(sec), sec.slice(0, 200))

  console.log('\n5. Home and the corner draw them')
  const dash = strip(readFileSync('src/components/Dashboard.tsx', 'utf8'))
  check('Home shows the fitness line from the picture, a strap alone being enough', /setFitnessLine\(picture\.fitness\[0\]\?\.line \?\? null\)/.test(dash) && /data-home-fitness-hr/.test(dash) && /pairedStrap\(\)/.test(dash))
  const app = strip(readFileSync('src/App.tsx', 'utf8'))
  check('the corner heart sits beside the gear and opens the strap\'s row on Profile', /<LiveHeart[\s\S]{0,200}onOpen=\{\(\) => \{ setProfileInfoSection\('health'\); setProfileInfoOpen\(true\) \}\}/.test(app))

  console.log('\n6. An easy session that ran hard (his pick 26 Nov 2026, "A": mention it and offer)')
  {
    // At 30 his estimated maximum is 187: zone 4 starts at 80% of it, 150.
    const MAX = 187
    const planned = (activity: string, targetRpe: number | null) => (date: string) => (date === T || date === day(T, -1) ? { activity, targetRpe } : null)
    const log = (over: Partial<{ date: string; activity_name: string; duration_minutes: number; avg_heart_rate: number | null; max_heart_rate: number | null }> = {}) =>
      ({ date: T, activity_name: 'Easy jog', duration_minutes: 30, avg_heart_rate: 158, max_heart_rate: 171, ...over })
    const gap = easyRanHard({ logs: [log()], plannedOn: planned('Easy jog', 4), zoneScale: { maxBpm: MAX }, today: T })
    check('planned easy, heart rate averaged 158 of a 187 maximum (84%): it is raised', gap !== null, gap)
    check('...in the app\'s words, saying what was seen: "Today\'s Easy jog was planned easy, and your heart rate averaged 158, which is zone 4 for you."', gap?.line === "Today's Easy jog was planned easy, and your heart rate averaged 158, which is zone 4 for you.", gap?.line)
    check('...keyed by the session, so it is said once', gap?.key === `effort-gap:${T}:easy jog`, gap?.key)
    check('the line is 80% of the maximum: 149 is not raised, 150 is', easyRanHard({ logs: [log({ avg_heart_rate: 149, max_heart_rate: 160 })], plannedOn: planned('Easy jog', 4), zoneScale: { maxBpm: MAX }, today: T }) === null && easyRanHard({ logs: [log({ avg_heart_rate: 150, max_heart_rate: 160 })], plannedOn: planned('Easy jog', 4), zoneScale: { maxBpm: MAX }, today: T }) !== null)
    check('90% and over reads zone 5', /zone 5/.test(easyRanHard({ logs: [log({ avg_heart_rate: 170, max_heart_rate: 180 })], plannedOn: planned('Easy jog', 4), zoneScale: { maxBpm: MAX }, today: T })?.line ?? ''))
    // ONE ZONE DEFINITION (B5): the session's own peak never stretches the scale; 158 of 187 is zone 4 whatever it peaked at.
    check('a session that went over the estimate is still read on the one scale (158 of 187 is zone 4, raised, whatever its peak)', /zone 4/.test(easyRanHard({ logs: [log({ max_heart_rate: 200 })], plannedOn: planned('Easy jog', 4), zoneScale: { maxBpm: MAX }, today: T })?.line ?? ''))
    check('...and on the reserve when the scale has a resting rate (158 with a resting 60 of 187 is 77%: zone 3, not raised)', easyRanHard({ logs: [log()], plannedOn: planned('Easy jog', 4), zoneScale: { maxBpm: MAX, restingBpm: 60 }, today: T }) === null)
    check('a session planned Steady or Hard is never raised, however high it ran', easyRanHard({ logs: [log({ avg_heart_rate: 175 })], plannedOn: planned('Easy jog', 5), zoneScale: { maxBpm: MAX }, today: T }) === null && easyRanHard({ logs: [log({ avg_heart_rate: 175 })], plannedOn: planned('Easy jog', 8), zoneScale: { maxBpm: MAX }, today: T }) === null)
    check('...nor one with no effort on the plan at all (a first walking prescription)', easyRanHard({ logs: [log()], plannedOn: planned('Easy jog', null), zoneScale: { maxBpm: MAX }, today: T }) === null)
    check('a different activity from the plan\'s (extra work that day) is not the plan\'s session', easyRanHard({ logs: [log({ activity_name: 'Cycling' })], plannedOn: planned('Easy jog', 4), zoneScale: { maxBpm: MAX }, today: T }) === null)
    check('a day with no planned cardio is never raised', easyRanHard({ logs: [log()], plannedOn: () => null, zoneScale: { maxBpm: MAX }, today: T }) === null)
    check('yesterday\'s is raised as "Yesterday\'s"; two days ago is no longer news', /^Yesterday's Easy jog/.test(easyRanHard({ logs: [log({ date: day(T, -1) })], plannedOn: planned('Easy jog', 4), zoneScale: { maxBpm: MAX }, today: T })?.line ?? '') && easyRanHard({ logs: [log({ date: day(T, -2) })], plannedOn: () => ({ activity: 'Easy jog', targetRpe: 4 }), zoneScale: { maxBpm: MAX }, today: T }) === null)
    check('under ten minutes, or with no heart figure, says nothing', easyRanHard({ logs: [log({ duration_minutes: 9 })], plannedOn: planned('Easy jog', 4), zoneScale: { maxBpm: MAX }, today: T }) === null && easyRanHard({ logs: [log({ avg_heart_rate: null })], plannedOn: planned('Easy jog', 4), zoneScale: { maxBpm: MAX }, today: T }) === null)
    check('NO MAXIMUM, NO JUDGEMENT: a health condition or pregnancy ticked, or no age, is never raised', easyRanHard({ logs: [log({ avg_heart_rate: 180 })], plannedOn: planned('Easy jog', 4), zoneScale: null, today: T }) === null)
    check('a session with a protocol in its name is called by its name ("Walk-run", not the protocol)', /^Today's Walk-run was planned easy/.test(easyRanHard({ logs: [log({ activity_name: 'Walk-run — 6 × 3 min' })], plannedOn: planned('Walk-run — 6 × 3 min', 4), zoneScale: { maxBpm: MAX }, today: T })?.line ?? ''))

    const run: Finding = { id: 'easy_ran_hard', kind: 'after', subject: 'cardio', state: gap?.key ?? '', forDate: T, at: Date.parse(`${T}T18:00:00Z`), data: { line: gap?.line ?? '' } }
    const text = coachSays(run, { today: T }) ?? ''
    const buttons = coachButtons(run, { today: T })
    check('the coach raises it as an OFFER: the line, then "Want the next one slower, or was that on purpose?"', text === `${gap?.line} Want the next one slower, or was that on purpose?`, text)
    check('...with two answers, one asking for help and one saying it was meant', JSON.stringify(buttons.chips) === JSON.stringify(['Yes, help me keep the next one easy', 'It was on purpose']), buttons.chips)
    check('it never tells him he got it wrong, and gives no heart rate to hold', !/too hard|too fast|wrong|should|must|keep (it|your heart rate) (under|below)/i.test(text))
    const chatSrc = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
    check('the chat asks the rule with the plan\'s own session for the date, and passes no maximum when a condition is ticked', /const effortGap = easyRanHard\(\{[\s\S]{0,400}session\?\.plannedActivity[\s\S]{0,300}zoneScale,/.test(chatSrc) && /const zoneRead = useZoneBasisRead\(profile\.id, activeSession\.date, !zonesBarred\(profile\.health_conditions\), profile\)\s*const zoneScale = zoneRead\.basis/.test(chatSrc))
    const coach = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
    check('the coach is told how to answer a yes: the talk test, why easy days are easy, and still no number to hold', /AN EASY SESSION THAT RAN HARD/.test(coach) && /talk test/.test(coach) && /Still never a heart rate number to hold/.test(coach) && /take their word and move on/.test(coach))
  }

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} check(s) failed`); process.exit(1) }
  console.log('test:heart-trends passed: fitness shown like for like, recovery offered once and never imposed, the coach told the facts.')
}

main().catch(e => { console.error(e); process.exit(1) })
