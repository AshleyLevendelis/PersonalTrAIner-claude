/**
 * test:usual-time — THE USUAL TRAINING TIME, learnt from when sets were really ticked (his brief of 22 Dec 2026;
 * docs/plans/coach-messages-that-coach.md step 2). Stamps that were typed in are never a time somebody trained.
 * Made-up sessions; the date walk is in date strings and the zones change their clocks.
 */
import { seededRngFromKey } from '../src/lib/seeded-random'
import { usualTimes, localParts, addDays, daysBetween, weekdayOf, type UsualInput, type UsualResult, type UsualTime, type Weekday } from '../src/lib/coach-decide'

let ran = 0, failures = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 500)}` : ''}`) }
}

const TODAY = '2026-12-15' // a Tuesday
/** The instant at which somebody's clock reads `hhmm` on `date` in `zone`. */
function stampAt(date: string, hhmm: string, zone: string): number {
  const want = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))
  let t = Date.parse(`${date}T${hhmm}:00Z`)
  for (let i = 0; i < 3; i++) {
    const l = localParts(t, zone)
    t += (daysBetween(l.date, date) * 1440 + want - l.minute) * 60_000
  }
  return t
}
const iso = (ms: number) => new Date(ms).toISOString()
/** Three sets, ten minutes apart, starting at `hhmm` on their clock. */
const session = (date: string, hhmm: string, zone = 'Europe/London', gaps = [0, 6, 12]) =>
  ({ date, setStamps: gaps.map(g => iso(stampAt(date, hhmm, zone) + g * 60_000)) })
/** The last `n` given weekdays before `today`, newest first. */
function last(day: Weekday, n: number, today = TODAY): string[] {
  const out: string[] = []
  for (let d = addDays(today, -1); out.length < n; d = addDays(d, -1)) if (weekdayOf(d) === day) out.push(d)
  return out
}
const usual = (sessions: UsualInput['sessions'], more: Partial<UsualInput> = {}): UsualResult => usualTimes({ today: TODAY, zone: 'Europe/London', sessions, ...more })
const mon = (r: UsualResult) => r.usual.Monday
const is = (u: UsualTime | null | undefined, min: number) => u?.min === min && u.basis === 'learnt'
const settled = (u: UsualTime | null | undefined, min: number) => is(u, min) && !u!.unsettled

console.log('\n1. The median of at least three')
{
  const three = last('Monday', 3).map((d, i) => session(d, ['18:00', '18:20', '19:00'][i]))
  check('three Mondays give Monday its median', is(mon(usual(three)), 18 * 60 + 20), mon(usual(three)))
  check('two are not enough', mon(usual(three.slice(0, 2))) === null, mon(usual(three.slice(0, 2))))
  const four = [...three, session(last('Monday', 4)[3], '18:30')]
  check('an even count takes the middle of the two', is(mon(usual(four)), 18 * 60 + 25), mon(usual(four)))
  const ten = last('Monday', 10).map((d, i) => session(d, i < 8 ? '18:00' : '06:00'))
  check('only the newest eight and the last 56 days count', is(mon(usual(ten)), 18 * 60) && is(mon(usual(last('Monday', 10).map((d, i) => session(d, i < 4 ? '18:00' : '06:00')))), 12 * 60) === false, mon(usual(ten)))
  check('nothing older than 56 days', mon(usual([addDays(TODAY, -57), addDays(TODAY, -64), addDays(TODAY, -71)].map(d => session(d, '18:00')))) === null
    && is(mon(usual(last('Monday', 3, addDays(TODAY, -30)).map(d => session(d, '18:00')))), 18 * 60))
  check('one sample a date: the first session of it', is(mon(usual(last('Monday', 3).flatMap(d => [session(d, '20:00'), session(d, '07:00')]))), 7 * 60)
    && is(mon(usual(last('Monday', 3).flatMap(d => [session(d, '07:00'), session(d, '20:00')]))), 7 * 60))
  // A group can hold more than eight: Friday has none of its own, so the newest eight weekdays answer for it.
  const fortnights = (['Monday', 'Tuesday', 'Wednesday', 'Thursday'] as const).flatMap(day => last(day, 6).map((d, i) => session(d, i < 2 ? '18:00' : '06:00')))
  check('...in a group too: its newest eight, not all of them', is(usual(fortnights).usual.Friday, 18 * 60), usual(fortnights).usual.Friday)
}

console.log('\n2. Weekdays and weekends never answer for each other')
{
  const week = [...last('Monday', 1), ...last('Tuesday', 1), ...last('Thursday', 1)].map(d => session(d, '07:00'))
  const r = usual(week)
  check('three weekdays answer for a weekday without its own three', is(r.usual.Friday, 420) && is(r.usual.Monday, 420), r.usual)
  check('...and never for the weekend', r.usual.Saturday === null && r.usual.Sunday === null, r.usual)
  const ends = [...last('Saturday', 2), ...last('Sunday', 1)].map(d => session(d, '10:00'))
  check('the weekend answers for itself', is(usual(ends).usual.Saturday, 600) && is(usual(ends).usual.Sunday, 600) && usual(ends).usual.Monday === null, usual(ends).usual)
  const own = [...week, ...last('Friday', 3).map(d => session(d, '18:00'))]
  check('a weekday with three of its own keeps its own', is(usual(own).usual.Friday, 18 * 60), usual(own).usual)
}

console.log('\n3. It varies')
{
  const wild = last('Monday', 3).map((d, i) => session(d, ['07:00', '12:30', '19:00'][i]))
  check('most sessions far from the middle: unknown', mon(usual(wild)) === null)
  check('...even with their own answer', mon(usual(wild, { answer: 'evening' })) === null)
  const mondays = (...times: string[]) => mon(usual(last('Monday', times.length).map((d, i) => session(d, times[i]))))
  check('an hour off is still the same time, a minute more is not', is(mondays('17:00', '18:00', '19:00'), 18 * 60) && mondays('16:59', '18:00', '19:01') === null)
  check('four scattered sessions are not a habit, and neither are three of which two agree', mondays('07:15', '13:05', '18:40', '20:40') === null && mondays('17:10', '18:00', '18:30', '20:40') === null && mondays('06:00', '18:00', '18:10') === null)
  check('one odd day in five does not make it vary; two do', is(mondays('06:00', '18:00', '18:10', '18:20', '18:05'), 18 * 60 + 5) && mondays('06:00', '18:00', '18:10', '18:20', '12:00') === null)
  // A Monday that varies is answered for by weekdays that agree, and only when they do.
  const others = (hhmm: string) => (['Tuesday', 'Wednesday', 'Thursday'] as const).flatMap(day => last(day, 2).map(d => session(d, hhmm)))
  const odd = last('Monday', 3).map((d, i) => session(d, ['06:00', '18:00', '18:10'][i]))
  check('a scattered weekday falls back on the other weekdays when those agree', is(mon(usual([...odd.slice(0, 1), ...last('Monday', 3).slice(1).map(d => session(d, '18:05')), ...others('18:00')])), 18 * 60) && mon(usual([...odd, ...others('12:00')])) === null)
  // People of a kind, on a fixed seed (the rule was chosen on 4,000 of each).
  const rng = seededRngFromKey('usual-time|people')
  const jitter = (sd: number) => { let u = 0; for (let i = 0; i < 12; i++) u += rng(); return (u - 6) * sd }
  const learntShare = (n: number, minute: () => number) => { let k = 0; for (let i = 0; i < 150; i++) { const t = Array.from({ length: n }, () => Math.round(minute())); if (mondays(...t.map(m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`))) k++ } return k / 150 }
  const anyHour = [3, 4, 6, 8].map(n => learntShare(n, () => 365 + rng() * 900)), regular = [3, 4, 6, 8].map(n => learntShare(n, () => 1085 + jitter(20)))
  check('somebody who trains at any hour is almost never given a usual time (under 5 in 100)', anyHour.every(s => s < 0.05), anyHour)
  check('...and somebody within twenty minutes or so of theirs nearly always is (over 95)', regular.every(s => s > 0.95), regular)
}

console.log('\n4. Typed in is not trained')
{
  const days = last('Monday', 3)
  const none = (sessions: UsualInput['sessions']) => mon(usual(sessions)) === null
  check('a past day typed in stamps noon UTC', none(days.map(d => ({ date: d, setStamps: [0, 6, 12].map(g => iso(Date.parse(`${d}T12:00:00.000Z`) + g * 60_000)) }))))
  check('...which reads as 7am in New York and is still typed', usualTimes({ today: TODAY, zone: 'America/New_York', sessions: days.map(d => ({ date: d, setStamps: [0, 6, 12].map(g => iso(Date.parse(`${d}T12:00:00.000Z`) + g * 60_000)) })) }).usual.Monday === null)
  check('...or noon on their clock', (() => { const r = usualTimes({ today: TODAY, zone: 'America/New_York', sessions: days.map(d => ({ date: d, setStamps: [0, 6, 12].map(g => iso(stampAt(d, '12:00', 'America/New_York') + g * 60_000)) })) }); return r.usual.Monday === null })())
  check('...but 12:05 is a real lunchtime', is(mon(usual(days.map(d => session(d, '12:05')))), 725))
  check('one stamp for every set (told to the chat afterwards)', none(days.map(d => session(d, '21:00', 'Europe/London', [0, 0, 0]))))
  check('all logged in one go', none(days.map(d => session(d, '22:00', 'Europe/London', [0, 1, 2]))))
  check('...nine minutes is not ten', none(days.map(d => session(d, '18:00', 'Europe/London', [0, 4, 9]))) && !none(days.map(d => session(d, '18:00', 'Europe/London', [0, 4, 10]))))
  check('two sets are not a session', none(days.map(d => session(d, '18:00', 'Europe/London', [0, 20]))))
  check('logged on a later day than the session', none(days.map(d => ({ date: d, setStamps: session(addDays(d, 1), '18:00').setStamps }))))
}

console.log('\n5. Cardio')
{
  const days = last('Monday', 3)
  const cardio = (planned: boolean, hhmm = '07:00') => days.map(d => ({ date: d, planned, startedAt: iso(stampAt(d, hhmm, 'Europe/London')) }))
  check('the day\'s planned cardio counts', is(mon(usual([], { cardio: cardio(true) })), 420))
  check('a walk to work does not move a gym time', is(mon(usual(days.map(d => session(d, '18:00')), { cardio: cardio(false) })), 18 * 60))
  check('with no start, the finish less its minutes', is(mon(usual([], { cardio: days.map(d => ({ date: d, planned: true, completedAt: iso(stampAt(d, '07:45', 'Europe/London')), minutes: 30 })) })), 7 * 60 + 15))
  check('a typed past day\'s noon is not backed into 11:30', mon(usual([], { cardio: days.map(d => ({ date: d, planned: true, completedAt: `${d}T12:00:00.000Z`, minutes: 30 })) })) === null)
}

console.log('\n6. Until the logs say, their answer')
{
  check('morning, lunchtime, evening', JSON.stringify(usual([], { answer: 'morning' }).usual.Monday) === '{"min":420,"basis":"answer"}'
    && usual([], { answer: 'lunchtime' }).usual.Sunday?.min === 750 && usual([], { answer: 'evening' }).usual.Friday?.min === 1080)
  check('"it varies" is unknown, and so is nothing', usual([], { answer: 'varies' }).usual.Monday === null && usual([]).usual.Monday === null)
  check('three real sessions replace the answer', is(mon(usual(last('Monday', 3).map(d => session(d, '18:00')), { answer: 'morning' })), 18 * 60))
}

console.log('\n6b. What they say last wins, and a new hour shows within two or three sessions (23 Dec 2026, the review)')
{
  // Six weeks of 6am on Monday, Wednesday and Friday, then the evening: the seventh week on.
  const START = '2026-10-05', WED = '2026-10-07', FRI = '2026-10-09'
  const early = Array.from({ length: 6 }, (_, w) => [START, WED, FRI].map(d => session(addDays(d, w * 7), '06:00'))).flat()
  const late = [0, 1, 2, 3].flatMap(w => [START, WED, FRI].map(d => session(addDays(d, (6 + w) * 7), '18:30')))
  const next = [0, 1, 2, 3].flatMap(w => [START, WED, FRI].map(d => addDays(d, (6 + w) * 7)))
  const at = (n: number, more: Partial<UsualInput> = {}) => usualTimes({ today: next[n], zone: 'Europe/London', sessions: [...early, ...late.slice(0, n)], ...more }).usual[weekdayOf(next[n])]
  const told = { answer: 'evening' as const, answerAt: `${addDays(START, 41)}T20:00:00Z` }
  check('told "evenings" the night before: evenings at once, and as an answer, so never "not logged" by it', [0, 1, 2].every(n => at(n, told)?.min === 1080 && at(n, told)?.basis === 'answer'), [0, 1, 2].map(n => at(n, told)))
  check('...then the evenings they really train, from the third', [3, 4, 6, 9, 11].every(n => settled(at(n, told), 18 * 60 + 30)), [3, 4, 6].map(n => at(n, told)))
  check('...and an answer from before all of them is overruled by them, as ever', settled(at(0, { answer: 'morning', answerAt: `${START}T05:00:00Z` }), 360))
  check('saying nothing: after one evening the old time stands but is not settled', is(at(1), 360) && at(1)?.unsettled === true, at(1))
  check('...after two the new one stands, not settled', is(at(2), 18 * 60 + 30) && at(2)?.unsettled === true, at(2))
  check('...and from the third it is theirs, every session after', [3, 4, 5, 6, 7, 8, 9, 10, 11].every(n => settled(at(n), 18 * 60 + 30)), [3, 4, 5, 6, 7, 8, 9, 10, 11].map(n => at(n)))
  check('"morning" from somebody whose logs say 6am keeps 6am: their own hour is the exact one', settled(at(0, { answer: 'morning', answerAt: `${addDays(START, 41)}T20:00:00Z` }), 360))
  check('...and "it varies" is unknown again until three sessions agree', at(0, { answer: 'varies', answerAt: `${addDays(START, 41)}T20:00:00Z` }) === null && settled(at(3, { answer: 'varies', answerAt: `${addDays(START, 41)}T20:00:00Z` }), 18 * 60 + 30))
  // Six on Mondays and noon on Tuesdays is a habit, not a change: every session is asked against its own weekday.
  const two = Array.from({ length: 6 }, (_, w) => [session(addDays(START, w * 7), '06:00'), session(addDays(START, w * 7 + 1), '12:15')]).flat()
  const r = usualTimes({ today: addDays(START, 42), zone: 'Europe/London', sessions: two }).usual
  check('two hours on two weekdays are two habits, both settled', settled(r.Monday, 360) && settled(r.Tuesday, 735), r)
  const oneOff = usualTimes({ today: addDays(START, 45), zone: 'Europe/London', sessions: [...early, session(addDays(START, 42), '18:30'), session(addDays(START, 44), '06:05')] }).usual.Friday
  const back = usualTimes({ today: addDays(START, 49), zone: 'Europe/London', sessions: [...early, session(addDays(START, 42), '18:30'), session(addDays(START, 44), '06:05'), session(addDays(START, 46), '06:00')] }).usual.Monday
  check('one odd evening moves nothing, and two ordinary sessions settle it again', is(oneOff, 360) && oneOff?.unsettled === true && settled(back, 360), { oneOff, back })
}

console.log('\n7. A clock change is not a new time')
for (const [zone, today] of [['Europe/London', '2026-04-21'], ['America/New_York', '2026-11-17'], ['Australia/Sydney', '2026-10-20']] as const) {
  const sessions = [...last('Monday', 6, today)].map(d => session(d, '18:30', zone))
  const offsets = new Set(sessions.map(s => new Date(s.setStamps[0]).getUTCHours()))
  const r = usualTimes({ today, zone, sessions })
  check(`${zone}: 6:30pm before and after the change is 6:30pm (the stamps differ in UTC)`, offsets.size === 2 && is(r.usual.Monday, 18 * 60 + 30), { offsets: [...offsets], mon: r.usual.Monday })
}
{
  // Every hour of the boundary day, in the same three zones: the stamp reads as that hour on their clock.
  let bad: string[] = []
  for (const [zone, day] of [['Europe/London', '2026-03-29'], ['America/New_York', '2026-11-01'], ['Australia/Sydney', '2026-10-04']] as const) {
    const today = addDays(day, 15)
    for (let h = 4; h < 23; h++) {
      // Every hour, noon included: five past is a real time.
      const hhmm = `${String(h).padStart(2, '0')}:05` // never exactly noon anywhere, which is a typed stamp
      const r = usualTimes({ today, zone, sessions: [day, addDays(day, 7), addDays(day, 14)].map(d => session(d, hhmm, zone)) })
      if (!is(r.usual[weekdayOf(day)], h * 60 + 5)) bad.push(`${zone} ${hhmm}`)
    }
  }
  check('every hour of each clock-change day reads as itself', bad.length === 0, bad)
}

console.log('\n8. A new time zone')
{
  const home = last('Monday', 4).map(d => session(d, '07:00'))
  const first = usual(home)
  const landed = usualTimes({ today: TODAY, zone: 'America/New_York', sessions: home, previous: first })
  check('the old usual time stands: 7am at home is 7am abroad, not 2am', is(landed.usual.Monday, 420) && landed.zoneSince === TODAY && landed.zone === 'America/New_York', landed)
  const later = addDays(TODAY, 28)
  const there = (n: number) => last('Monday', n, later).map(d => session(d, '09:00', 'America/New_York'))
  const two = usualTimes({ today: later, zone: 'America/New_York', sessions: [...home, ...there(2)], previous: landed })
  check('...until there are three since the change', is(two.usual.Monday, 420) && two.zoneSince === TODAY, two)
  const three = usualTimes({ today: later, zone: 'America/New_York', sessions: [...home, ...there(3)], previous: two })
  check('...then those, and only those', is(three.usual.Monday, 540), three.usual.Monday)
  const long = usualTimes({ today: addDays(TODAY, 57), zone: 'America/New_York', sessions: [], previous: two })
  check('after 56 days the old times lapse', long.usual.Monday === null && long.zoneSince === null, long)
  check('the same zone is no change', usual(home, { previous: first }).zoneSince === null)
}

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) process.exit(1)
console.log('PASSED — the usual time is the one they really train at, and unknown when it is not known.')
