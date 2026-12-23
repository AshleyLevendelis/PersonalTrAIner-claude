/**
 * test:coach-month — HIS ELEVEN ACCEPTANCE CHECKS, ASKED OF FOUR WEEKS OF MESSAGES (docs/plans/coach-messages-that-coach.md
 * section 7; his brief of 22 Dec 2026). The month is scripts/coach-month: three invented people, the real plan, readers,
 * packet, server run and decision. Each check names what the brief asked. Every check is about what was SENT.
 */
import { PEOPLE, simulateMonth, local, ZONE, type Msg, type Run } from './coach-month/month'
import { coachParts, coachSays } from '../src/lib/coach-says'
import { checkMoment } from '../supabase/functions/_shared/reminder-writer'
import { localParts, addDays, daysBetween } from '../src/lib/coach-decide'
import { dayNameOf } from '../src/lib/session-move'

let failures = 0, ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`    ✓ ${label}`)
  else { failures++; console.error(`    ✗ ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 500)}` : ''}`) }
}
const brief = (ms: Msg[]) => ms.map(m => `${m.date} ${m.time} ${m.surface} ${m.message.finding} ${m.message.forDate ?? ''}`)
const hour = (m: Msg) => Number(m.time.slice(0, 2))
const saysDoneOrMissed = /how (?:was|did)|did you (?:train|do)|you missed|you skipped/i
const data = (m: Msg) => (m.data ?? {}) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

/** Something they did between two moments: a tap, a message or a set logged. */
const acted = (r: Run, from: number, to: number) => r.userActs.some(t => t > from && t <= to) || r.trainedAt.some(t => t > from && t <= to)

async function main() {
  const [early, evening, irregular] = [await simulateMonth(PEOPLE[0], true), await simulateMonth(PEOPLE[1], true), await simulateMonth(PEOPLE[2], true)]
  const eveningB = await simulateMonth(PEOPLE[1], false)
  const eveningHard = await simulateMonth({ ...PEOPLE[1], tooHeavy: true }, true)
  const runs = [early, evening, irregular]
  const all = runs.flatMap(r => r.messages.map(m => ({ r, m })))

  console.log('\n0. The month is not empty')
  check('month-has-messages: each person was sent something on both surfaces', runs.every(r => r.messages.length >= 5 && r.messages.some(m => m.surface === 'phone') && r.messages.some(m => m.surface === 'chat')), runs.map(r => r.messages.length))
  check('month-server-read-each-person-only: every query the server made names the person asked for',
    runs.every(r => r.asked.length > 500 && r.asked.every(q => q.includes(`eq.month-${r.person.key}`))), runs.map(r => r.asked.find(q => !q.includes(`eq.month-${r.person.key}`))))

  console.log('\n1. Evening trainer, 9am')
  const nine = evening.messages.filter(m => hour(m) < 12)
  check('evening-9am-says-nothing-about-today: nothing before noon asks how it went or says it was missed',
    nine.length > 0 && !nine.some(m => m.message.kind === 'after' || (m.message.finding === 'not_logged' && m.message.forDate === m.date) || saysDoneOrMissed.test(m.message.text)), brief(nine))

  console.log('\n2. Finishes in the evening')
  const afters = evening.messages.filter(m => m.message.kind === 'after')
  const finishOf = (m: Msg) => evening.finishes.find(f => f.date === m.message.forDate)
  const soon = (m: Msg) => { const f = finishOf(m); return !!f && m.at - f.finishedAt >= 0 && m.at - f.finishedAt <= 3_600_000 }
  const usesThatSession = (m: Msg) => !!finishOf(m)?.after.some(a => a.id === m.message.finding) && m.message.text.toLowerCase().includes(String(data(m).lift?.on ?? data(m).lift?.set ?? ' none').toLowerCase().replace(/s$/, ''))
  check('after-within-the-hour-names-that-session: with the app open', afters.filter(m => m.surface === 'chat').length >= 3 && afters.every(m => soon(m) && usesThatSession(m)), brief(afters))
  const shut = evening.finishes.filter(f => f.appShut)
  check('after-within-the-hour-names-that-session: with the app shut at the last set, the phone says it',
    shut.length === 1 && afters.some(m => m.surface === 'phone' && m.message.forDate === shut[0].date && soon(m) && usesThatSession(m)), brief(afters))

  const late = irregular.finishes.find(f => f.date === '2027-03-09')
  check('...a late finish with the app shut is not sent by night, nor next morning', !!late?.appShut && late.after.length > 0 && localParts(late.finishedAt, ZONE).minute >= 21 * 60 && !irregular.messages.some(m => m.message.kind === 'after' && m.message.forDate === late.date), { late: late?.finishedAt, sent: brief(irregular.messages.filter(m => m.date >= '2027-03-09' && m.date <= '2027-03-10')) })

  console.log('\n3. 6am trainer')
  const heads = early.messages.filter(m => m.message.finding === 'before_session')
  check('early-heads-up-is-the-evening-before: every one, 7pm to 9pm the day before',
    heads.length >= 5 && heads.every(m => m.message.forDate === addDays(m.date, 1) && hour(m) >= 19 && hour(m) < 21 && / tomorrow[.,]/.test(m.message.text)), brief(heads))

  console.log('\n4. Training time unknown')
  const asks = runs.map(r => r.messages.filter(m => m.message.kind === 'ask_time').length)
  check('asks-once-in-28-days: the two whose time is unknown are asked once, nobody twice', asks[0] === 1 && asks[1] === 1 && asks[2] <= 1, asks)
  const whileUnknown = (r: Run) => r.messages.filter(m => !r.usualAtOpen.filter(u => u.at <= m.at).pop()?.known)
  const unk = [...whileUnknown(early), ...whileUnknown(evening)]
  check('unknown-never-says-done-or-missed: nothing about today being done or missed, and a heads-up only the evening before',
    unk.length >= 2 && !unk.some(m => (m.message.finding === 'not_logged' && m.message.forDate === m.date) || saysDoneOrMissed.test(m.message.text) || (m.message.finding === 'before_session' && m.message.forDate === m.date)), brief(unk))

  console.log('\n5. Ignored')
  const HOLDS = ['before', 'after', 'other', 'comeback', 'door_open', 'ask_time', 'birthday']
  const stacked: string[] = [], waits: number[] = []
  for (const r of runs) r.messages.forEach((m, i) => {
    if (['comeback', 'door_open', 'welcome_back', 'red_flag_checkin'].includes(m.message.kind)) return
    const prior = r.messages.slice(0, i).filter(p => HOLDS.includes(p.message.kind)).pop()
    if (prior && !acted(r, prior.at, m.at)) stacked.push(`${r.person.key} ${prior.date} ${prior.time} -> ${m.date} ${m.time}`)
  })
  for (const r of runs) r.messages.forEach((m, i) => { const next = r.messages[i + 1]; if (!m.did && next) waits.push(next.at - m.at) })
  check('silent-after-unanswered-until-answer-or-comeback: never a second message on top of an unanswered one', stacked.length === 0, stacked)
  check('...and at least one unanswered message really did hold things back for a day or more', waits.some(w => w > 86_400_000), waits)
  const lapse = irregular.messages.filter(m => m.date > '2027-03-13' && m.date < '2027-04-01').map(m => m.message.kind)
  check('lapse-is-one-comeback-one-open-door-then-silence', JSON.stringify(lapse) === JSON.stringify(['comeback', 'door_open']), lapse)
  check('...and coming back, they are welcomed, with no open door after it', irregular.messages.some(m => m.message.kind === 'welcome_back' && m.date === '2027-04-01') && !irregular.messages.some(m => m.message.kind === 'door_open' && m.date >= '2027-04-01'))
  const A = new Set(evening.messages.map(m => `${m.date} ${m.message.forDate} ${m.message.kind}`))
  check('question-1-both-ways: answered B, a heads-up goes that A holds back', eveningB.messages.some(m => m.message.kind === 'before' && !A.has(`${m.date} ${m.message.forDate} before`)))

  console.log('\n6. Last set three short')
  const shorts = all.filter(x => x.m.message.finding === 'short_set').map(x => x.m)
  const oneAction = (m: Msg) => {
    const action = coachParts({ id: 'short_set', forDate: m.message.forDate ?? undefined, data: data(m) }, { today: m.date })?.action
    return !!action && m.message.text.endsWith(action) && m.message.text.includes(`${data(m).lift.set} set`) && data(m).short === 3 && m.message.text.includes('three short')
  }
  check('short-set-names-lift-and-one-action', shorts.length === 2 && shorts.every(oneAction), shorts.map(m => m.message.text))
  check('...rest named only where the log showed a short one', shorts.filter(m => data(m).rest).length === 1 && shorts.every(m => /rest/i.test(m.message.text) === !!data(m).rest), shorts.map(m => [data(m).rest ?? null, m.message.text]))

  console.log('\n7. Nothing notable')
  const plain = runs.flatMap(r => r.finishes.filter(f => f.after.length === 0).map(f => ({ r, f })))
  check('plain-session-is-silent: sessions with nothing to say, and nothing said after them', plain.length >= 4 && plain.every(({ r, f }) => !r.messages.some(m => m.message.kind === 'after' && m.message.forDate === f.date)), plain.length)

  console.log('\n8. The same stalled lift')
  const stalls = (r: Run) => r.messages.filter(m => m.message.finding === 'stuck_lift' || (m.message.finding === 'week' && data(m).act?.k === 'stuck'))
  const first = stalls(evening)
  const laterSessions = first.length ? evening.finishes.filter(f => f.date > first[0].date && f.date <= addDays(first[0].date, 13) && f.day.exercises.some(e => e.name === evening.mainLifts.get('stuck'))).length : 0
  check('stall-once-in-14-days: said once, though the lift was trained again, unchanged, a week later', first.length === 1 && laterSessions >= 2 && evening.finishes.some(f => first.length && daysBetween(first[0].date, f.date) >= 7 && f.date <= addDays(first[0].date, 13)), { said: brief(first), laterSessions })
  const again = stalls(eveningHard)
  check('stall-again-when-the-option-changes: they say it is too heavy and log it as hard, and only a different offer is made again',
    again.length >= 2 && new Set(again.map(m => m.message.state)).size === again.length, again.map(m => [m.date, m.message.state, m.message.text]))

  console.log('\n9. No writer')
  const facts = all.filter(x => x.m.data)
  const bad = facts.filter(({ m }) => !checkMoment(m.message.text, { finding: { id: m.message.finding, forDate: m.message.forDate ?? undefined, data: data(m) }, today: m.date, partOfDay: null, trainedToday: null }).ok
    || coachSays({ id: m.message.finding, forDate: m.message.forDate ?? undefined, data: data(m) }, { today: m.date }) !== m.message.text)
  check('every-message-holds-its-fact: the app\'s own sentence about that fact, passing its own checks', facts.length >= 30 && bad.length === 0, bad.slice(0, 3).map(x => x.m.message.text))
  const refused = all.filter(x => x.m.why && !['timeout', 'as written', 'no writer'].includes(x.m.why))
  check('...a written line that fails a check is not sent', refused.length >= 1 && refused.every(x => x.m.by === 'fixed' && !/elbows/.test(x.m.message.text)), refused.map(x => x.m.why))
  check('...and a message with no fact is only one of the app\'s own few', all.filter(x => !x.m.data).every(x => ['ask_time', 'comeback', 'door_open', 'welcome_back', 'not_logged'].includes(x.m.message.finding)), all.filter(x => !x.m.data).map(x => x.m.message.finding))

  console.log('\n10. One bad night')
  const single = [{ r: early, night: '2027-03-10' }, { r: evening, night: '2027-03-09' }]
  const offers = (m: Msg) => m.message.finding === 'short_nights' || /shortest|lighter session|short night/i.test(m.message.text)
  check('one-short-night-offers-nothing', single.every(({ r, night }) => r.events.some(e => e.date === night && /short night/.test(e.text)) && !r.messages.some(m => m.date === night && offers(m))), single.map(x => brief(x.r.messages.filter(m => m.date === x.night))))
  check('...two or more do, in the open app', evening.messages.some(m => m.message.finding === 'short_nights' && m.surface === 'chat' && m.date === '2027-04-01'), brief(evening.messages.filter(offers)))

  console.log('\n11. Moved or swapped')
  const movedFor = early.messages.filter(m => m.message.kind === 'before' && m.message.forDate === '2027-03-25')
  check('moved-follows-the-day: the heads-up comes the evening before the new day, and none for the old one',
    movedFor.length === 1 && movedFor[0].date === '2027-03-24' && /^Back & Biceps tomorrow/.test(movedFor[0].message.text) && !early.messages.some(m => m.message.forDate === '2027-03-24' && (m.date >= '2027-03-23')), brief(early.messages.filter(m => m.date >= '2027-03-22' && m.date <= '2027-03-26')))
  check('swapped-says-nothing: no heads-up and no "not logged" for a day swapped for something else',
    evening.events.some(e => e.date === '2027-03-18' && /swaps/.test(e.text)) && !evening.messages.some(m => m.message.forDate === '2027-03-18' && ['before_session', 'not_logged'].includes(m.message.finding)), brief(evening.messages.filter(m => m.message.forDate === '2027-03-18')))
  const newLift = early.mainLifts.get('swapped_to')!, oldLift = early.mainLifts.get('swapped_from')!
  const mondays = early.messages.filter(m => m.message.finding === 'before_session' && m.message.forDate! > '2027-03-19' && dayNameOf(m.message.forDate!) === 'Monday')
  check('new-lift-is-named: the heads-up after a swap names the new lift', !!newLift && newLift !== oldLift && mondays.length >= 1 && mondays.every(m => data(m).lift.name === newLift && m.message.text.includes(data(m).lift.on)), mondays.map(m => m.message.text))

  console.log('\nOver all three')
  const weekly = runs.flatMap(r => r.messages.filter(m => m.message.kind === 'other').map(m => r.messages.filter(o => o.message.kind === 'other' && o.date <= m.date && daysBetween(o.date, m.date) < 7).length))
  check('never-over-three-others-in-seven-days', weekly.length >= 4 && Math.max(...weekly) <= 3, weekly)
  const texts = runs.flatMap(r => { const seen = new Set<string>(); return r.messages.filter(m => seen.size === seen.add(m.message.text).size).map(m => m.message.text) })
  check('no-sentence-twice-word-for-word', texts.length === 0, texts)
  const night = all.filter(x => x.m.surface === 'phone' && (hour(x.m) < 8 || hour(x.m) >= 21))
  check('nothing-on-the-phone-from-9pm-to-8am', night.length === 0, brief(night.map(x => x.m)))
  const twice = runs.flatMap(r => { const seen = new Set<string>(); return r.messages.filter(m => ['before', 'after'].includes(m.message.kind)).filter(m => seen.size === seen.add(`${m.message.kind}|${m.message.forDate}`).size) })
  check('one-before-and-one-after-a-session', twice.length === 0, brief(twice))
  // The clocks went forward in the month (28 March): the hours above are read on their own clock.
  check('the-month-holds-a-clock-change', localParts(local('2027-03-27', '12:00'), ZONE).minute === 720 && local('2027-03-29', '12:00') - local('2027-03-27', '12:00') === 47 * 3_600_000)

  console.log(`\ncoach-month: ${ran} checks ran`)
  console.log(failures === 0 ? 'Four weeks for three people meet his acceptance checks.\n' : `\n${failures} check(s) FAILED.\n`)
  process.exit(failures === 0 ? 0 : 1)
}
main().catch(e => { console.error(e); process.exit(1) })
