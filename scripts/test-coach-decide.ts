/**
 * test:coach-decide — THE ONE DECISION (his brief of 22 Dec 2026, "Coach messages that actually coach";
 * docs/plans/coach-messages-that-coach.md step 2): what may be sent, when, how often, over what, and what stops it.
 * Every case is a made-up person on a fixed clock. The usual training time has its own gate, test:usual-time.
 */
import { readFileSync } from 'fs'
import {
  decide, detailOf, isBlocked, isAnswered, pointOf, pointSaid, sentMessages, lapseStart, localParts, addDays, weekdayOf,
  shapeOrder, withSessionDeleted, withPauseEnded, withPauseRunning, pausedSpans, daysCounted, FACT_ORDER, SHAPES, TRAINING_TIME_CHIPS,
  type DecideState, type Finding, type Sent, type Message, type Kind, type FactId, type UsualByDay,
} from '../src/lib/coach-decide'

let ran = 0, failures = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 500)}` : ''}`) }
}

const HOUR = 3_600_000
// Tuesday 15 December 2026, in London (GMT, so local and UTC agree).
const TODAY = '2026-12-15'
const TOMORROW = '2026-12-16'
const YESTERDAY = '2026-12-14'
const at = (date: string, hhmm: string) => Date.parse(`${date}T${hhmm}:00Z`)
const min = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))
const say = (f: Finding) => `${f.id} about ${f.subject}`
const usualAt = (hhmm: string, basis: 'learnt' | 'answer' = 'learnt'): UsualByDay =>
  Object.fromEntries(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(d => [d, { min: min(hhmm), basis }]))

function state(hhmm: string, more: Partial<DecideState> = {}, today = TODAY): DecideState {
  return {
    surface: 'chat', now: at(today, hhmm), today, minute: min(hhmm), usual: usualAt('18:00'),
    days: {
      [addDays(today, -1)]: { session: false, logged: false },
      [today]: { session: true, logged: false },
      [addDays(today, 1)]: { session: true, logged: false },
    },
    findings: [], sent: [], activity: { lastUserMessageAt: null, lastTrainedAt: null },
    lastActivityDate: addDays(today, -1), plannedPast: [], switches: {}, introDone: true, trainingTimeAsked: true, ...more,
  }
}
const fact = (id: FactId, kind: Kind, more: Partial<Finding> = {}): Finding => ({ id, kind, subject: 'bench-press', state: '80', ...more })
const before = (date = TODAY, more: Partial<Finding> = {}) => fact('before_session', 'before', { forDate: date, ...more })
const after = (finishedAt: number, more: Partial<Finding> = {}) => fact('short_set', 'after', { forDate: TODAY, at: finishedAt, ...more })
const sent = (kind: Kind | null, date: string, hhmm = '12:00', more: Partial<Sent> = {}): Sent =>
  ({ kind, date, at: at(date, hhmm), answeredAt: null, ...more })
const run = (s: DecideState, words = say) => decide(s, words)
const got = (s: DecideState) => { const d = run(s); return 'silent' in d ? d.silent : d.finding }
const msg = (s: DecideState) => run(s) as Message

console.log('\n1. A fact and a sentence, or nothing')
{
  check('nothing found is silence', got(state('13:00')) === 'nothing')
  check('a finding with a sentence goes, with its words', msg(state('16:30', { findings: [before()] })).text === 'before_session about bench-press')
  check('a finding whose sentence is null is not a candidate', (() => { const d = run(state('16:30', { findings: [before()] }), () => null as unknown as string); return 'silent' in d && d.silent === 'no_sentence' })())
  check('...and the next one in line is said instead', (() => { const d = run(state('16:30', { findings: [fact('class_clash', 'before', { forDate: TODAY }), before()] }), f => (f.id === 'class_clash' ? null as unknown as string : say(f))); return !('silent' in d) && d.finding === 'before_session' })())
  const all = FACT_ORDER.map(id => fact(id, 'other'))
  check('the order is the list, whatever order they arrive in', got(state('13:00', { findings: [fact('block_done', 'other'), fact('stuck_lift', 'other'), fact('too_hard', 'other')] })) === 'too_hard'
    && got(state('13:00', { findings: [...all].reverse().filter(f => ['class_clash', 'too_hard', 'stuck_lift'].includes(f.id)) })) === 'class_clash')
  const m = msg(state('13:00', { findings: [fact('stuck_lift', 'other')] }))
  check('a message carries its point, state, buttons and what to reserve', m.point === 'bench-press/stuck_lift' && m.state === '80' && m.chips.join() === 'Got it' && m.asks === true && m.reserveAs === 'other', m)
  const b = msg(state('16:30', { findings: [before(TODAY, { chips: ['Open'], shortcut: 'exercise', asks: false })] }))
  check('a session message reserves under its session date, so tomorrow\'s never clashes with today\'s', b.reserveAs === `before:${TODAY}` && b.forDate === TODAY && b.shortcut === 'exercise' && b.chips.join() === 'Open' && b.asks === false, b)
  check('what is kept about it', JSON.stringify(detailOf(b)) === JSON.stringify({ finding: 'before_session', point: 'bench-press/before_session', state: '80', for_date: TODAY, asks: false }), detailOf(b))
}

console.log('\n2. When each kind may go (their clock)')
{
  const f = { findings: [before()] }
  check('18:00 trainer: from two hours ahead', got(state('15:59', f)) === 'not_time' && got(state('16:00', f)) === 'before_session')
  check('...to half an hour ahead, never after', got(state('17:30', f)) === 'before_session' && got(state('17:31', f)) === 'not_time' && got(state('21:00', f)) === 'not_time')
  const nine = { findings: [before()], usual: usualAt('09:00') }
  check('a 9:00 trainer is told on the day, from 8am', got(state('07:59', { ...nine, surface: 'chat' })) === 'not_time' && got(state('08:00', nine)) === 'before_session' && got(state('08:31', nine)) === 'not_time')
  const eve = before(TOMORROW)
  check('...and not the evening before', got(state('19:30', { findings: [eve], usual: usualAt('09:00') })) === 'not_time')
  const early = usualAt('08:59')
  check('a trainer before 9am is told the evening before, 7pm to 9pm', got(state('18:59', { findings: [eve], usual: early })) === 'not_time'
    && got(state('19:00', { findings: [eve], usual: early })) === 'before_session' && got(state('20:59', { findings: [eve], usual: early })) === 'before_session'
    && got(state('21:00', { findings: [eve], usual: early })) === 'not_time')
  check('...and never on the morning itself', got(state('08:00', { findings: [before()], usual: early })) === 'not_time')
  check('time not known: the evening before too', got(state('19:00', { findings: [eve], usual: {} })) === 'before_session' && got(state('16:00', { findings: [before()], usual: {} })) === 'not_time')
  check('no heads-up once something is logged that day', got(state('16:30', { findings: [before()], days: { [TODAY]: { session: true, logged: true } } })) === 'not_time')
  check('...nor for a day with no session (rest, moved away, swapped)', got(state('16:30', { findings: [before()], days: { [TODAY]: { session: false, logged: false } } })) === 'not_time' && got(state('16:30', { findings: [before()], days: {} })) === 'not_time')

  const fin = at(TODAY, '19:30')
  check('after a finish, straight away', got(state('19:31', { findings: [after(fin)] })) === 'short_set' && got(state('19:30', { findings: [after(fin)] })) === 'short_set')
  check('...within three hours and no later, never before it ended', got(state('22:30', { findings: [after(fin)] })) === 'short_set' && got(state('22:31', { findings: [after(fin)] })) === 'not_time' && got(state('19:29', { findings: [after(fin)] })) === 'not_time')
  check('...and never by the clock: no finish time, no message', got(state('19:31', { findings: [fact('short_set', 'after', { forDate: TODAY })] })) === 'not_time')
  check('the open app may say it late at night; the phone never does', got(state('21:30', { findings: [after(fin)] })) === 'short_set' && got(state('21:30', { findings: [after(fin)], surface: 'phone' })) === 'quiet_hours'
    && got(state('20:59', { findings: [after(fin)], surface: 'phone' })) === 'short_set' && got(state('21:00', { findings: [after(fin)], surface: 'phone' })) === 'quiet_hours')
  check('the phone says nothing before 8am', got(state('07:59', { findings: [fact('stuck_lift', 'other')], surface: 'phone' })) === 'quiet_hours')

  const miss = { findings: [fact('not_logged', 'other', { forDate: TODAY, subject: 'push' })] }
  const morning = usualAt('07:00')
  check('"not logged yet" waits four hours past a learnt time', got(state('10:59', { ...miss, usual: morning })) === 'not_time' && got(state('11:00', { ...miss, usual: morning })) === 'not_logged')
  check('...only before 9pm, so never for an evening trainer', got(state('20:59', { ...miss, usual: usualAt('16:59') })) === 'not_logged' && got(state('22:00', { ...miss, usual: usualAt('18:00') })) === 'not_time' && got(state('21:00', { ...miss, usual: usualAt('16:00') })) === 'not_time')
  check('...never from an answer, only from the logs', got(state('12:00', { ...miss, usual: usualAt('07:00', 'answer') })) === 'not_time')
  check('...never with the time unknown', got(state('20:00', { ...miss, usual: {} })) === 'not_time')
  check('...not once it is logged', got(state('12:00', { ...miss, usual: morning, days: { [TODAY]: { session: true, logged: true } } })) === 'not_time')
  const yest = { findings: [fact('not_logged', 'other', { forDate: YESTERDAY, subject: 'push' })], days: { [YESTERDAY]: { session: true, logged: false } }, usual: {} }
  check('yesterday unlogged needs no time: 10am to 8pm', got(state('09:59', yest)) === 'not_time' && got(state('10:00', yest)) === 'not_logged' && got(state('19:59', yest)) === 'not_logged' && got(state('20:00', yest)) === 'not_time')
  check('an evening trainer at 9am hears nothing about today (acceptance 1)', got(state('09:00', { ...miss, findings: [...miss.findings, before()] })) === 'not_time')

  // A rest day: on a training day the session has its own say (section 3b).
  const rest = { days: { [TODAY]: { session: false, logged: false } } }
  const o = { ...rest, findings: [fact('stuck_lift', 'other')] }
  check('other findings: noon to 8pm', got(state('11:59', o)) === 'not_time' && got(state('12:00', o)) === 'stuck_lift' && got(state('19:59', o)) === 'stuck_lift' && got(state('20:00', o)) === 'not_time')
  const p = { ...rest, findings: [fact('protein_low', 'other', { subject: 'protein' })] }
  check('low protein: 5pm to 8pm', got(state('16:59', p)) === 'not_time' && got(state('17:00', p)) === 'protein_low' && got(state('20:00', p)) === 'not_time')
  const w = { days: {}, findings: [fact('week', 'other', { subject: 'week' })] }
  check('the week: the weekend from noon, never a weekday', got(state('12:00', w, '2026-12-19')) === 'week' && got(state('12:00', w, '2026-12-20')) === 'week' && got(state('11:59', w, '2026-12-19')) === 'not_time' && got(state('12:00', w)) === 'not_time')
  const sat = (logged: boolean) => ({ ...w, days: { '2026-12-19': { session: true, logged } } })
  check('...and never with that day\'s session still to come', got(state('13:00', { ...sat(false), usual: usualAt('09:00') }, '2026-12-19')) === 'not_time' && got(state('13:00', sat(true), '2026-12-19')) === 'week')
  check('...once a weekend: Saturday\'s is not followed by Sunday\'s', got(state('13:00', { ...w, findings: [fact('week', 'other', { subject: 'week', state: 'other' })], sent: [sent('other', '2026-12-19', '13:00', { point: 'week/week', state: 'on_plan', answeredAt: 1 })] }, '2026-12-20')) === 'had_one')

  const sleep = { findings: [fact('short_nights', 'before', { forDate: TODAY, subject: 'sleep' })] }
  check('short nights take today\'s heads-up at any hour, in the open app only', got(state('07:00', sleep)) === 'short_nights' && got(state('17:00', { ...sleep, surface: 'phone' })) === 'app_only'
    && got(state('17:00', { findings: [fact('raised_rhr', 'before', { forDate: TODAY })], surface: 'phone' })) === 'app_only')
  check('...only before the session, and only today\'s', got(state('07:00', { ...sleep, days: { [TODAY]: { session: true, logged: true } } })) === 'not_time'
    && got(state('07:00', { findings: [fact('short_nights', 'before', { forDate: TOMORROW })] })) === 'not_time')
}

console.log('\n2b. Short nights found after the evening heads-up')
{
  const nights = ['before', 'other'].map(kind => fact('short_nights', kind as Kind, { forDate: TODAY, subject: 'sleep', state: 'since' }))
  const heads = sent('before', YESTERDAY, '19:00', { forDate: TODAY, answeredAt: 1 })
  const dawn = (more: Partial<DecideState> = {}) => run(state('05:55', { findings: nights, usual: usualAt('06:00'), sent: [heads], ...more }))
  const kind = (d: ReturnType<typeof dawn>) => ('silent' in d ? d.silent : d.kind)
  check('the heads-up has gone: said as one of the others', kind(dawn()) === 'other')
  check('...it has not: it is the heads-up, so still one before a session', kind(dawn({ sent: [] })) === 'before' && kind(run(state('05:55', { findings: [nights[1]], usual: usualAt('06:00') }))) === 'not_time')
  check('...never on the phone, never once he has trained', kind(run(state('08:00', { findings: nights, sent: [heads], surface: 'phone' }))) !== 'other' && kind(dawn({ days: { [TODAY]: { session: true, logged: true } } })) !== 'other')
  const done = (date: string) => sent('other', date, '09:00', { answeredAt: 1 })
  check('...inside the three a week', kind(dawn({ sent: [done('2026-12-09'), done('2026-12-11'), done('2026-12-13'), heads] })) !== 'other')
  check('...and not held back by this evening\'s heads-up for tomorrow', kind(dawn({ findings: [...nights, before(TOMORROW)] })) === 'other')
}

console.log('\n3. The limits')
{
  const bf = { findings: [before()] }
  check('one before per session date', got(state('16:30', { ...bf, sent: [sent('before', YESTERDAY, '19:00', { forDate: TODAY, answeredAt: 1 })] })) === 'had_one')
  check('...another date\'s does not count', got(state('16:30', { ...bf, sent: [sent('before', YESTERDAY, '16:00', { forDate: YESTERDAY, answeredAt: 1 })] })) === 'before_session')
  const af = { findings: [after(at(TODAY, '19:30'))] }
  check('one after per session date', got(state('19:40', { ...af, sent: [sent('after', TODAY, '19:31', { forDate: TODAY, answeredAt: 1 })] })) === 'had_one')
  check('...and a before for the date does not use it up', got(state('19:40', { ...af, sent: [sent('before', TODAY, '16:30', { forDate: TODAY, answeredAt: 1 })] })) === 'short_set')

  const o = { findings: [fact('stuck_lift', 'other')], days: {} }
  const done = (date: string, hhmm = '09:00') => sent('other', date, hhmm, { answeredAt: 1 })
  check('one other a day', got(state('19:00', { ...o, sent: [done(TODAY)] })) === 'had_one')
  check('three in any seven days', got(state('13:00', { ...o, sent: [done('2026-12-09'), done('2026-12-11'), done('2026-12-13')] })) === 'week_full')
  check('...the eighth day back no longer counts', got(state('13:00', { ...o, sent: [done('2026-12-08'), done('2026-12-11'), done('2026-12-13')] })) === 'stuck_lift')
  check('comeback, birthday and session messages are not in the three', got(state('13:00', { ...o, sent: [done('2026-12-09'), done('2026-12-11'), sent('comeback', '2026-12-13', '09:00', { answeredAt: 1 }), sent('before', '2026-12-14', '09:00', { answeredAt: 1 })] })) === 'stuck_lift')
  check('three hours after any other message', got(state('12:00', { ...o, sent: [sent('after', TODAY, '09:01', { answeredAt: 1 })] })) === 'too_soon' && got(state('12:01', { ...o, sent: [sent('after', TODAY, '09:01', { answeredAt: 1 })] })) === 'stuck_lift')
  check('...an old-style message counts for that too', got(state('12:00', { ...o, sent: [sent(null, TODAY, '10:00')] })) === 'too_soon')
  check('two messages already today: another day', got(state('19:00', { ...o, sent: [sent('before', TODAY, '08:00', { answeredAt: 1 }), sent('after', TODAY, '12:00', { answeredAt: 1 })] })) === 'too_soon' && got(state('19:00', { ...o, sent: [sent('before', YESTERDAY, '19:00', { answeredAt: 1 }), sent('after', TODAY, '12:00', { answeredAt: 1 })] })) === 'stuck_lift')
  const tonight = [fact('stuck_lift', 'other'), before()]
  check('no other while today\'s heads-up is still to come', got(state('13:00', { findings: tonight })) === 'before_due')
  check('...once the session is done, the other may go', got(state('19:30', { findings: tonight, days: { [TODAY]: { session: true, logged: true } }, sessionDone: true })) === 'stuck_lift')
  check('...nor on the day an early trainer\'s goes this evening', got(state('13:00', { findings: [fact('stuck_lift', 'other'), before(TOMORROW)], usual: usualAt('06:00') })) === 'before_due')
  check('...a heads-up with nothing to say holds nothing back', (() => { const d = run(state('13:00', { findings: tonight }), f => (f.id === 'before_session' ? null as unknown as string : say(f))); return !('silent' in d) && d.finding === 'stuck_lift' })())
  check('...nor one already sent', got(state('13:00', { findings: tonight, sent: [sent('before', YESTERDAY, '09:00', { forDate: TODAY, answeredAt: 1 })] })) === 'stuck_lift')

  const two = { findings: [fact('stuck_lift', 'other')], days: {} }
  check('"around my sessions" (light) sends no other', got(state('13:00', { ...two, switches: { frequency: 'light' } })) === 'frequency')
  check('...but before and after still go', got(state('16:30', { findings: [before()], switches: { frequency: 'light' } })) === 'before_session')
  check('...a light the app turned down itself reads as normal', got(state('13:00', { ...two, switches: { frequency: 'light', frequency_dropped_at: '2026-12-01T00:00:00Z' } })) === 'stuck_lift')
  check('..."lots" reads as normal: still three a week', got(state('13:00', { ...two, switches: { frequency: 'lots' }, sent: [done('2026-12-09'), done('2026-12-11'), done('2026-12-13')] })) === 'week_full')

  const off = (key: string, f: Finding, hhmm = '13:00') => got(state(hhmm, { findings: [f], switches: { [key]: false } })) === 'switched_off'
  check('each message answers to its switch', off('workout_today', before(), '16:30') && off('load_clash', fact('class_clash', 'before', { forDate: TODAY }), '16:30')
    && off('session_feel', after(at(TODAY, '12:00'))) && off('pattern_spotted', fact('stuck_lift', 'other')) && off('week_review', fact('week', 'other'), '13:00')
    && off('block_review', fact('block_done', 'other')) && off('protein_short', fact('protein_low', 'other'), '17:00'))
  const nl = fact('not_logged', 'other', { forDate: YESTERDAY })
  check('...a session not logged is off if either of its old two was off', off('session_not_logged', nl) && off('missed_yesterday', nl))
  check('eating very little or a health turn: no food message', got(state('17:00', { findings: [fact('protein_low', 'other')], foodQuiet: true })) === 'food_quiet')
}

console.log('\n3b. Around a session (23 Dec 2026, the review: nine pairs inside 45 minutes)')
{
  const o = fact('too_hard', 'other', { subject: 'effort' })
  const at6 = (hhmm: string, more: Partial<DecideState> = {}) => got(state(hhmm, { surface: 'phone', findings: [o], ...more }))
  check('nothing else from four hours before the usual time until it is done', at6('13:59') === 'too_hard' && at6('14:00') === 'session_close' && at6('19:59') === 'session_close')
  check('...a rest day has no session to be close to', at6('14:00', { days: {} }) === 'too_hard')
  check('...somebody whose hour is not known has just opened the app: not then, though the phone may', at6('13:00', { usual: {} }) === 'too_hard' && at6('13:00', { usual: {}, surface: 'chat' }) === 'session_close')
  check('...and an hour that has just changed is not known', at6('13:00', { usual: { Tuesday: { min: 1080, basis: 'learnt', unsettled: true } }, surface: 'chat' }) === 'session_close')
  const training = { days: { [TODAY]: { session: true, logged: true } }, activity: { lastUserMessageAt: null, lastTrainedAt: at(TODAY, '18:40') } }
  check('nothing else while they train: an hour from the last set, unless the session is done', at6('19:00', training) === 'session_close' && at6('19:39', training) === 'session_close' && at6('19:41', training) === 'too_hard' && at6('19:00', { ...training, sessionDone: true }) === 'too_hard')
  const note = fact('all_top', 'after', { forDate: TODAY, at: at(TODAY, '18:55') })
  check('the note about the session just done always wins, over a heads-up and anything else', at6('19:00', { ...training, sessionDone: true, findings: [o, note, { ...o, kind: 'before', forDate: TOMORROW }], usual: usualAt('06:00') }) === 'all_top')
  const early = { usual: usualAt('06:00'), findings: [before(TOMORROW)] }
  check('a heads-up waits an hour after any other message', got(state('19:30', { ...early, sent: [sent('after', TODAY, '18:31', { answeredAt: 1 })] })) === 'not_time' && got(state('19:31', { ...early, sent: [sent('after', TODAY, '18:31', { answeredAt: 1 })] })) === 'before_session')
}

console.log('\n3c. Those who heard too little')
{
  const f = { findings: [before()] }
  check('no notifications: the heads-up in the app, any time that day until the first set', ['06:10', '09:00', '12:00', '17:55', '21:30'].every(t => got(state(t, { ...f, noPhone: true })) === 'before_session') && got(state('17:55', { ...f, noPhone: true, days: { [TODAY]: { session: true, logged: true } } })) === 'not_time')
  check('...an early trainer too, on the morning itself', got(state('05:55', { ...f, noPhone: true, usual: usualAt('06:00') })) === 'before_session' && got(state('05:55', { ...f, usual: usualAt('06:00') })) === 'not_time')
  check('...and once: said, it is said', got(state('17:55', { ...f, noPhone: true, sent: [sent('before', TODAY, '09:00', { forDate: TODAY, answeredAt: 1 })] })) === 'had_one')
  const late = (t: string, usual: string) => got(state(t, { ...f, surface: 'phone', usual: usualAt(usual) }))
  check('somebody who trains at a quarter to eleven at night hears at 8pm, inside the phone\'s hours', late('19:59', '22:45') === 'not_time' && late('20:00', '22:45') === 'before_session' && late('20:59', '22:45') === 'before_session' && late('21:00', '22:45') === 'quiet_hours')
  check('...and at half past nine, two hours ahead as ever', late('19:29', '21:30') === 'not_time' && late('19:30', '21:30') === 'before_session')
}

console.log('\n3d. The end of the plan')
{
  const done = fact('plan_done', 'plan_done', { subject: 'plan', state: TODAY, forDate: TODAY })
  const over = (t: string, more: Partial<DecideState> = {}, today = TODAY) => got(state(t, { surface: 'phone', planEnded: true, days: {}, findings: [done, before(), fact('stuck_lift', 'other')], ...more }, today))
  check('a finished plan says one thing, and nothing else', over('12:00') === 'plan_done' && over('12:00', { findings: [before(), fact('stuck_lift', 'other')] }) === 'plan_ended')
  check('...in the day, and never before it has ended', over('09:59') === 'plan_ended' && over('20:00') === 'plan_ended' && got(state('12:00', { days: {}, findings: [done] })) === 'nothing')
  check('...once ever, months later too', over('12:00', { sent: [sent('plan_done', YESTERDAY, '12:00', { answeredAt: 1 })] }) === 'plan_ended' && over('12:00', { findings: [{ ...done, state: 'other' }], sent: [sent('plan_done', '2026-11-20', '12:00', { answeredAt: 1 })] }) === 'plan_ended')
  check('...and it waits like any other for the last one to be answered', over('12:00', { sent: [sent('after', '2026-12-12', '19:00')] }) === 'plan_ended')
  const quit = { lastActivityDate: '2026-11-20', plannedPast: ['2026-11-23', '2026-12-07', '2026-12-10'] }
  check('...and never to somebody who stopped weeks before its end: two quiet weeks, then silence, comes first', over('12:00', quit) === 'gone_quiet' && over('12:00', { ...quit, surface: 'chat', sent: [sent('door_open', '2026-12-07', '09:00', { answeredAt: 1 })] }) === 'gone_quiet')
  check('...unless they have written since, or the lapse is under a fortnight', over('12:00', { ...quit, activity: { lastUserMessageAt: at('2026-12-12', '10:00'), lastTrainedAt: null } }) === 'plan_done' && over('12:00', { ...quit, lastActivityDate: '2026-12-07' }) === 'plan_done')
  check('...switched off with the block review', over('12:00', { switches: { block_review: false } }) === 'plan_ended')
}

console.log('\n4. One unanswered stops everything')
{
  const f = { findings: [before()], usual: usualAt('18:00') }
  const old = sent('other', '2026-12-12', '13:00')
  check('an unanswered message holds the next one back', got(state('16:30', { ...f, sent: [old] })) === 'unanswered')
  check('...for as long as it stays unanswered', got(state('16:30', { ...f, sent: [sent('other', '2026-10-01', '13:00')] })) === 'unanswered')
  for (const kind of ['before', 'after', 'other', 'comeback', 'door_open', 'ask_time', 'birthday'] as Kind[]) {
    check(`...an unanswered ${kind} counts`, got(state('16:30', { ...f, sent: [sent(kind, '2026-12-12')] })) === 'unanswered')
  }
  check('...a welcome back, a check-in or an old-style message does not', got(state('16:30', { ...f, sent: [sent('welcome_back', '2026-12-12'), sent('red_flag_checkin', '2026-12-12'), sent(null, '2026-12-12')] })) === 'before_session')
  const s0 = old.at
  check('answered by a tap or a reply to it', got(state('16:30', { ...f, sent: [{ ...old, answeredAt: s0 + HOUR }] })) === 'before_session')
  check('...by anything they write, however late', got(state('16:30', { ...f, sent: [old], activity: { lastUserMessageAt: s0 + 60 * HOUR, lastTrainedAt: null } })) === 'before_session')
  check('...by training', got(state('16:30', { ...f, sent: [old], activity: { lastUserMessageAt: null, lastTrainedAt: s0 + 1 } })) === 'before_session')
  check('...never by writing or training before it was sent', got(state('16:30', { ...f, sent: [old], activity: { lastUserMessageAt: s0 - 1, lastTrainedAt: s0 - 1 } })) === 'unanswered')
  check('seeing it is not answering', !isAnswered(old, { lastUserMessageAt: null, lastTrainedAt: null }))
  check('only the newest one is asked about', got(state('16:30', { ...f, sent: [sent('other', '2026-12-10'), sent('other', '2026-12-12', '13:00', { answeredAt: 1 })] })) === 'before_session'
    && got(state('16:30', { ...f, sent: [sent('other', '2026-12-12'), sent('other', '2026-12-10', '13:00', { answeredAt: 1 })] })) === 'unanswered')

  check('across both surfaces: the phone\'s message holds back the chat, and the chat\'s the phone',
    got(state('16:30', { ...f, surface: 'chat', sent: [old] })) === 'unanswered' && got(state('16:30', { ...f, surface: 'phone', sent: [old] })) === 'unanswered')

  const note = sent('after', YESTERDAY, '19:35', { forDate: YESTERDAY, asks: false })
  const acts = { lastUserMessageAt: null, lastTrainedAt: null }
  check('an unanswered after-note holds the next heads-up, as his rule is written', got(state('16:30', { ...f, sent: [note] })) === 'unanswered')

  check('the comeback and the open door go over an unanswered one', !isBlocked([old], acts, 'comeback') && !isBlocked([old], acts, 'door_open') && !isBlocked([old], acts, 'welcome_back') && isBlocked([old], acts, 'birthday') && isBlocked([old], acts, 'ask_time'))
  check('an open offer in the chat holds the app back', got(state('16:30', { ...f, openOffer: true })) === 'open_offer' && got(state('16:30', { ...f, openOffer: true, surface: 'phone' })) === 'before_session')
}

console.log('\n5. The lapse')
{
  // Trains Monday to Friday; last trained Friday 11 Dec; nothing since.
  const planned = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']
  // A day with nothing planned, unless a case says otherwise.
  const lapse = (today: string, more: Partial<DecideState> = {}) => state('09:00', { days: {}, lastActivityDate: '2026-12-11', plannedPast: planned.filter(d => d < today), surface: 'phone', ...more }, today)
  check('counted from the first planned session that went by unlogged', lapseStart(planned, '2026-12-11', '2026-12-17') === '2026-12-14')
  check('today is not gone by', lapseStart(['2026-12-14'], '2026-12-11', '2026-12-14') === null)
  check('...someone who never logged counts from their first planned day', lapseStart(planned, null, '2026-12-17') === '2026-12-07')
  check('trained Friday: Monday morning is not three quiet days', got(lapse('2026-12-14')) === 'nothing' && got(lapse('2026-12-16')) === 'nothing')
  check('...the comeback is Thursday', got(lapse('2026-12-17')) === 'comeback')
  check('...still said on day 9, not on day 10', got(lapse('2026-12-23')) === 'comeback' && got(lapse('2026-12-24')) === 'nothing')
  const training = (hhmm: string, usual: UsualByDay, more: Partial<DecideState> = {}) => ({ ...lapse('2026-12-17', { days: { '2026-12-17': { session: true, logged: false } }, usual, ...more }), minute: min(hhmm), now: at('2026-12-17', hhmm) })
  check('no comeback while today\'s session is still ahead: up to its usual time', got(training('09:00', usualAt('18:00'))) === 'session_ahead' && got(training('18:00', usualAt('18:00'))) === 'session_ahead' && got(training('18:01', usualAt('18:00'))) === 'comeback')
  check('...all day when the time is not known', got(training('08:00', {})) === 'session_ahead' && got(training('20:59', {})) === 'session_ahead')
  check('...and not over a day already logged or with nothing planned', got(training('09:00', {}, { days: { '2026-12-17': { session: false, logged: false } } })) === 'comeback' && got(training('09:00', {}, { days: {} })) === 'comeback')
  check('...it waits for a rest day: somebody who trains six days a week has one inside the nine', Array.from({ length: 7 }, (_, i) => addDays('2026-12-17', i)).some(d => got(lapse(d, { usual: {}, days: { [d]: { session: weekdayOf(d) !== 'Sunday', logged: false } } })) === 'comeback'))
  const cb = sent('comeback', '2026-12-17', '09:00')
  check('...once', got(lapse('2026-12-18', { sent: [cb] })) === 'nothing')
  check('...a comeback from before they last logged is another lapse\'s', got(lapse('2026-12-17', { sent: [sent('comeback', '2026-12-01')] })) === 'comeback')
  check('...it goes even over an unanswered message', got(lapse('2026-12-17', { sent: [sent('other', '2026-12-12')] })) === 'comeback')
  check('...and answers to its switch', got(lapse('2026-12-17', { switches: { comeback: false } })) === 'switched_off' && got(lapse('2026-12-28', { switches: { door_open: false } })) === 'switched_off')
  check('the door is open on day 14, to day 20', got(lapse('2026-12-27', { sent: [cb] })) === 'nothing' && got(lapse('2026-12-28', { sent: [cb] })) === 'door_open'
    && got(lapse('2027-01-03', { sent: [cb] })) === 'door_open' && got(lapse('2027-01-04', { sent: [cb] })) === 'gone_quiet')
  // THE RUN'S OWN MESSAGES NEVER GO STALE: a shut app's packet is over a fortnight old by the day the door opens.
  const oldPacket = { factsAt: at('2026-12-11', '19:00') }
  check('...and by a shut app too, whose packet is older than a fortnight', got(lapse('2026-12-28', { sent: [cb], ...oldPacket })) === 'door_open'
    && got(lapse('2026-12-17', oldPacket)) === 'comeback')
  const unlogged = fact('not_logged', 'other', { forDate: '2026-12-27', subject: 'session', state: '2026-12-27' })
  check('...and "not logged", which is read now, is not stale for it either', got(state('13:00', { findings: [unlogged], factsAt: at('2026-12-11', '19:00'), days: { '2026-12-27': { session: true, logged: false } } }, '2026-12-28')) === 'not_logged')
  const door = sent('door_open', '2026-12-28', '09:00')
  const found = { findings: [fact('stuck_lift', 'other')] }
  const later = (more: Partial<DecideState> = {}) => ({ ...lapse('2027-01-02', { sent: [cb, door], ...found, ...more }), minute: min('13:00'), now: at('2027-01-02', '13:00') })
  check('...once, then silence', got(later()) === 'gone_quiet')
  check('...until they write', got(later({ activity: { lastUserMessageAt: at('2026-12-30', '10:00'), lastTrainedAt: null } })) === 'stuck_lift')
  check('...writing before it does not count', got(later({ activity: { lastUserMessageAt: at('2026-12-27', '10:00'), lastTrainedAt: null } })) === 'gone_quiet')
  const offDoor = { ...lapse('2027-01-10', found), minute: min('13:00'), now: at('2027-01-10', '13:00') }
  check('past day 20 with no door sent: silence, unless they have written in the lapse',
    got(offDoor) === 'gone_quiet' && got({ ...offDoor, activity: { lastUserMessageAt: at('2026-12-20', '10:00'), lastTrainedAt: null } }) === 'stuck_lift')
}

console.log('\n5b. A pause they chose is not a lapse')
{
  const FROM = '2026-12-01', spans = withPauseEnded({}, FROM, TODAY)
  const mwf = Array.from({ length: 30 }, (_, i) => addDays(TODAY, -(i + 1))).filter(d => ['Monday', 'Wednesday', 'Friday'].includes(weekdayOf(d)))
  const back = (t: string, more: Partial<DecideState> = {}) => got(state(t, { lastActivityDate: '2026-11-30', plannedPast: mwf, switches: spans, days: { [YESTERDAY]: { session: true, logged: false }, [TODAY]: { session: true, logged: false } }, usual: usualAt('06:00'), ...more }))
  check('the day they resume: no comeback, no open door, no welcome back', ['08:00', '10:00', '12:30', '19:00'].every(t => ['nothing'].includes(back(t))), ['08:00', '10:00', '12:30', '19:00'].map(t => back(t)))
  check('...where the same days with no pause on record are a lapse', back('12:30', { switches: {} }) !== 'nothing')
  check('...and yesterday\'s session, inside it, is not "not logged"', back('12:30', { findings: [fact('not_logged', 'other', { forDate: YESTERDAY, subject: 'session' })] }) === 'not_time' && got(state('12:30', { days: { [YESTERDAY]: { session: true, logged: false } }, findings: [fact('not_logged', 'other', { forDate: YESTERDAY, subject: 'session' })] })) === 'not_logged')
  // Resumed on Friday the 11th with nothing planned until Tuesday: the sessions inside the pause are not where a lapse began.
  const since = { switches: withPauseEnded({}, FROM, '2026-12-11'), plannedPast: ['2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09'], days: {} }
  check('four days after it, no session since: still no comeback', back('12:30', since) === 'nothing' && back('12:30', { ...since, switches: {} }) !== 'nothing', [back('12:30', since), back('12:30', { ...since, switches: {} })])
  // Missed Friday the 27th, paused Tuesday the 1st to the 15th: three quiet days before the pause, and the first after it is the fourth.
  check('quiet days either side of it are counted, its own are not', daysCounted('2026-11-27', '2026-12-16', pausedSpans(spans)) === 5 && daysCounted('2026-11-27', '2026-12-16', []) === 19)
  check('away ten days besides the pause, they are welcomed back', back('12:30', { lastActivityDate: '2026-11-21' }) === 'welcome_back' && back('12:30', { lastActivityDate: '2026-11-22' }) !== 'welcome_back')
  check('it is kept from its first day up to the day they came back, once', JSON.stringify(pausedSpans(withPauseEnded(spans, FROM, TODAY))) === JSON.stringify([{ from: FROM, to: TODAY }]))
  check('...and one put back is running again, with nothing kept of it', pausedSpans(withPauseRunning(spans, FROM)).length === 0 && pausedSpans(withPauseEnded({}, TODAY, TODAY)).length === 0)
  check('anything malformed there is no pause', pausedSpans({ paused_spans: [null, 'x', { from: 'a', to: 'b' }, { from: TODAY, to: FROM }] }).length === 0 && pausedSpans({ paused_spans: 'x' }).length === 0)
}

console.log('\n6. Chat only: welcome back, birthday, the one question')
{
  const gone = { lastActivityDate: '2026-12-05' }
  check('welcome back after ten days, in the open app, even over an unanswered message', got(state('09:00', { ...gone, sent: [sent('comeback', '2026-12-09')] })) === 'welcome_back')
  check('...nine days is not ten, and never the phone', got(state('09:00', { lastActivityDate: '2026-12-06' })) === 'nothing' && got(state('09:00', { ...gone, surface: 'phone' })) === 'nothing')
  check('...once a lapse', got(state('09:00', { ...gone, sent: [sent('welcome_back', '2026-12-14')] })) === 'nothing')
  const just = { findings: [before()], lastActivityDate: '2026-12-05', sent: [sent('welcome_back', TODAY, '13:01')] }
  check('...and nothing is stacked on it straight away', got(state('16:00', just)) === 'too_soon'
    && got(state('16:01', just)) === 'before_session'
    && got(state('16:00', { ...just, activity: { lastUserMessageAt: at(TODAY, '13:05'), lastTrainedAt: null } })) === 'before_session')
  const bday = { birthdayToday: true }
  check('a birthday wish, chat only, once a year', got(state('09:00', bday)) === 'birthday' && got(state('09:00', { ...bday, surface: 'phone' })) === 'nothing'
    && got(state('09:00', { ...bday, sent: [sent('birthday', TODAY, '08:00', { answeredAt: 1 })] })) === 'nothing'
    && got(state('09:00', { ...bday, sent: [sent('birthday', '2025-12-15', '08:00', { answeredAt: 1 })] })) === 'birthday')
  check('...waits behind an unanswered one', got(state('09:00', { ...bday, sent: [sent('other', '2026-12-12')] })) === 'unanswered')
  const ask = { usual: {}, trainingTimeAsked: false }
  const m = msg(state('09:00', ask))
  check('the training-time question, with its four answers, and it asks', m.finding === 'ask_time' && m.chips.join('|') === TRAINING_TIME_CHIPS.map(c => c.chip).join('|') && m.asks === true && TRAINING_TIME_CHIPS.length === 4, m)
  check('...before any other finding', got(state('13:00', { ...ask, findings: [fact('stuck_lift', 'other')] })) === 'ask_time')
  check('...not once answered or asked', got(state('09:00', { usual: {}, trainingTimeAsked: true })) === 'nothing' && got(state('09:00', { ...ask, sent: [sent('ask_time', '2026-11-01', '09:00', { answeredAt: 1 })] })) === 'nothing')
  check('...not with a time learnt for any day', got(state('09:00', { ...ask, usual: { Monday: { min: 400, basis: 'learnt' } } })) === 'nothing')
  check('...not before the introduction, and never on the phone', got(state('09:00', { ...ask, introDone: false })) === 'nothing' && got(state('09:00', { ...ask, surface: 'phone' })) === 'nothing')
}

console.log('\n7. Quiet')
{
  const f = { findings: [before()] }
  const quiet = { switches: { quiet_until: '2026-12-16T00:00:00Z' } }
  check('quiet after a red flag', got(state('16:30', { ...f, ...quiet })) === 'red_flag' && got(state('16:30', { ...f, switches: { quiet_until: '2026-12-15T16:00:00Z' } })) === 'before_session')
  const checkIn: Finding = { id: 'red_flag_checkin', kind: 'red_flag_checkin', subject: 'them', state: 'x', chips: ['Better'] }
  check('...but its one check-in goes, in the chat, over everything', got(state('16:30', { ...quiet, paused: true, redFlagCheckIn: checkIn, sent: [sent('other', '2026-12-12')] })) === 'red_flag_checkin' && got(state('16:30', { ...quiet, redFlagCheckIn: checkIn, surface: 'phone' })) === 'red_flag')
  check('nothing while paused, or after the plan ends', got(state('16:30', { ...f, paused: true })) === 'paused' && got(state('16:30', { ...f, planEnded: true })) === 'plan_ended')
}

console.log('\n8. The same point is not made twice')
{
  const o = { findings: [fact('stuck_lift', 'other')] }
  const made = (date: string, more: Partial<Sent> = {}) => sent('other', date, '13:00', { point: 'bench-press/stuck_lift', state: '80', answeredAt: 1, ...more })
  check('the point is the subject and the finding', pointOf(fact('stuck_lift', 'other')) === 'bench-press/stuck_lift')
  check('the same stall a week later is not repeated', got(state('13:00', { ...o, sent: [made('2026-12-08')] })) === 'said')
  check('...thirteen days is still inside, fourteen is not', got(state('13:00', { ...o, sent: [made('2026-12-02')] })) === 'said' && got(state('13:00', { ...o, sent: [made('2026-12-01')] })) === 'stuck_lift')
  check('...a changed state is news', got(state('13:00', { ...o, sent: [made('2026-12-08', { state: '82.5' })] })) === 'stuck_lift')
  check('...another lift is another point', got(state('13:00', { ...o, sent: [made('2026-12-08', { point: 'squat/stuck_lift' })] })) === 'stuck_lift')
  check('...said in any kind, on either surface', got(state('16:30', { findings: [fact('stuck_lift', 'after', { forDate: TODAY, at: at(TODAY, '16:00') })], surface: 'phone', sent: [made('2026-12-08')] })) === 'said')
  check('a skipped point lets the next finding through', got(state('13:00', { findings: [...o.findings, fact('block_done', 'other', { subject: 'squat' })], sent: [made('2026-12-08')] })) === 'block_done')
  check('pointSaid reads nothing into another day\'s future', pointSaid([made('2026-12-08')], 'bench-press/stuck_lift', '80', '2026-12-08'))
}

console.log('\n8a. Asked after once, not after every one')
{
  const miss = (more: Partial<DecideState> = {}) => got(state('12:30', { days: { [YESTERDAY]: { session: true, logged: false } }, findings: [fact('not_logged', 'other', { forDate: YESTERDAY, subject: 'session', state: YESTERDAY })], ...more }))
  const asked = (date: string) => ({ sent: [sent('other', date, '12:00', { point: 'session/not_logged', state: addDays(date, -1), answeredAt: 1 })] })
  check('a second session not logged inside the week is not asked about', miss(asked('2026-12-09')) === 'said' && miss(asked('2026-12-08')) === 'not_logged')
  const today = (surface: 'phone' | 'chat', unsettled?: boolean) => got(state('10:30', { surface, days: { [TODAY]: { session: true, logged: false } }, usual: { Tuesday: { min: 360, basis: 'learnt', ...(unsettled ? { unsettled } : {}) } }, findings: [fact('not_logged', 'other', { forDate: TODAY, subject: 'session' })] }))
  check('"isn\'t logged yet" never from an hour that has just changed', today('phone') === 'not_logged' && today('phone', true) === 'not_time' && today('chat', true) !== 'not_logged', [today('phone'), today('phone', true), today('chat', true)])
}

console.log('\n8b. News, not a template')
{
  const fin = at(TODAY, '19:30')
  const best = (more: Partial<Finding> = {}) => fact('new_best', 'after', { forDate: TODAY, at: fin, state: '100', ...more })
  const top = (more: Partial<Finding> = {}) => fact('all_top', 'after', { forDate: TODAY, at: fin, state: 'top', ...more })
  const said = (date: string, point: string, more: Partial<Sent> = {}) => sent('after', date, '19:31', { forDate: date, point, state: 'x', answeredAt: 1, ...more })
  const night = (findings: Finding[], gone: Sent[] = []) => run(state('19:31', { findings, sent: gone }))
  const id = (d: ReturnType<typeof night>) => ('silent' in d ? d.silent : d.finding)
  check('one personal best in seven days, whatever lift the last was about', id(night([best()], [said('2026-12-09', 'squat/new_best')])) === 'had_a_best' && id(night([best()], [said('2026-12-08', 'squat/new_best')])) === 'new_best')
  check('...a best said inside another message counts, on either side', id(night([best()], [said('2026-12-10', 'week/week', { also: [{ point: 'squat/new_best', state: '1' }] })])) === 'had_a_best'
    && id(night([top({ also: [{ point: 'bench-press/new_best', state: '100' }] })], [said('2026-12-10', 'squat/new_best')])) === 'had_a_best')
  const both = [top({ also: [{ point: 'bench-press/new_best', state: '100' }], data: { best: true } }), top(), best()]
  const first = night(both), later = night(both, [said('2026-12-10', 'squat/new_best')])
  check('every set at the top outranks a best, and one message says both', !('silent' in first) && first.finding === 'all_top' && first.also?.[0].point === 'bench-press/new_best', first)
  check('...a best said this week: the same message without it', !('silent' in later) && later.finding === 'all_top' && !later.also && later.fact.data === undefined, later)
  check('an accessory at the top stands behind a best...', id(night([top({ small: true, subject: 'row' }), best()])) === 'new_best')
  check('...and is said once a week at most, where a main lift is not held to that', id(night([top({ small: true, subject: 'row' })], [said('2026-12-09', 'squat/all_top')])) === 'said' && id(night([top({ small: true, subject: 'row' })], [said('2026-12-08', 'squat/all_top')])) === 'all_top' && id(night([top()], [said('2026-12-10', 'squat/all_top')])) === 'all_top')

  const shaped = (f: Finding) => (f.shape === 2 ? null : `${f.id} shape ${f.shape}`) as string
  const asked = (gone: Sent[]) => run(state('16:30', { findings: [before()], sent: gone }), shaped) as Message
  const was = (date: string, shape: number | undefined, point = 'squat/before_session') => sent('before', date, '16:30', { forDate: date, point, state: date, shape, answeredAt: 1 })
  check('a sentence\'s shapes: the one never used, then the one used longest ago', shapeOrder([], 'before_session').join() === Array.from({ length: SHAPES }, (_, i) => i).join() && shapeOrder([was('2026-12-10', 0)], 'before_session').pop() === 0 && shapeOrder([was('2026-12-08', 1), was('2026-12-10', 0), was('2026-12-12', 2)], 'before_session').slice(-3).join() === '1,0,2')
  check('...one kind\'s shapes are not another\'s, and a message kept without one was the first', shapeOrder([was('2026-12-10', 0, 'squat/short_set')], 'before_session')[0] === 0 && shapeOrder([was('2026-12-10', undefined)], 'before_session')[0] === 1)
  let gone: Sent[] = []
  const used: number[] = []
  for (let i = 0; i < 6; i++) { const m = asked(gone); used.push(m.shape); gone = [...gone, was(addDays('2026-12-01', i), m.shape)] }
  check('six in a row: never the same shape twice running, though one has no words', used.every((s, i) => i === 0 || s !== used[i - 1]) && !used.includes(2), used)
  const m = asked([was('2026-12-10', 0)])
  check('the message carries its shape, for the ledger and for the coach\'s own version', m.text === 'before_session shape 1' && m.shape === 1 && m.fact.shape === 1 && m.fact.subject === 'bench-press' && detailOf(m).shape === 1, m)
  check('...and the ledger gives it back', sentMessages([{ moment: 'before', sent_at: '2026-12-13T19:00:00Z', detail: detailOf(m) }], [], 'Europe/London')[0].shape === 1)
}

console.log('\n8c. A session they deleted')
{
  const miss = fact('not_logged', 'other', { forDate: YESTERDAY, subject: 'session', state: YESTERDAY })
  const s = (switches: Record<string, unknown>) => got(state('10:00', { findings: [miss], days: { [YESTERDAY]: { session: true, logged: false } }, usual: {}, switches }))
  const kept = withSessionDeleted({ workout_today: true }, YESTERDAY, TODAY)
  check('it is not asked about', s(kept) === 'deleted' && s({}) === 'not_logged')
  check('...another day still is, and so is this one once the delete is undone', s(withSessionDeleted({}, addDays(YESTERDAY, -1), TODAY)) === 'not_logged' && s(withSessionDeleted(kept, YESTERDAY, TODAY, true)) === 'not_logged')
  check('what is kept is the date and nothing else, beside their own settings, for a week', JSON.stringify(kept) === JSON.stringify({ workout_today: true, deleted_sessions: [YESTERDAY] })
    && JSON.stringify(withSessionDeleted({ deleted_sessions: ['2026-12-08', '2026-12-09', 7, 'x'] }, YESTERDAY, TODAY).deleted_sessions) === JSON.stringify(['2026-12-09', YESTERDAY]), kept)
}

console.log('\n9. Stale facts from the phone')
{
  const now = at(TODAY, '13:00')
  const lift = { findings: [fact('stuck_lift', 'other')] }
  const facts = now - 2 * HOUR
  check('something logged since the facts were worked out: nothing about a lift', got(state('13:00', { ...lift, factsAt: facts, activity: { lastUserMessageAt: null, lastTrainedAt: facts + 1 } })) === 'stale'
    && got(state('13:00', { days: {}, findings: [fact('protein_low', 'other')], factsAt: facts, minute: min('17:00'), now: at(TODAY, '17:00'), activity: { lastUserMessageAt: null, lastTrainedAt: at(TODAY, '15:30') } })) === 'protein_low')
  check('too hard and low protein keep three days', got(state('13:00', { findings: [fact('too_hard', 'other')], factsAt: now - 73 * HOUR })) === 'stale' && got(state('13:00', { findings: [fact('too_hard', 'other')], factsAt: now - 71 * HOUR })) === 'too_hard')
  check('everything over a fortnight old is dropped', got(state('13:00', { ...lift, factsAt: now - 15 * 24 * HOUR })) === 'stale' && got(state('13:00', { ...lift, factsAt: now - 13 * 24 * HOUR })) === 'stuck_lift')
}

console.log('\n10. What was sent, from the log and the chat together')
{
  const log = [
    { moment: 'other', chat_message_id: 'c1', sent_at: '2026-12-12T13:00:00Z', answered_at: null, detail: { point: 'a/b', state: '1', asks: false } },
    { moment: 'before', chat_message_id: 'c2', sent_at: '2026-12-13T19:00:00Z', answered_at: '2026-12-13T19:05:00Z' },
    { moment: 'workout_today', chat_message_id: 'c3', sent_at: '2026-12-11T09:00:00Z', answered_at: null },
  ]
  const chat = [
    { id: 'c2', created_at: '2026-12-13T19:00:00Z', action_data: { source: 'reminder', moment: 'before', detail: { point: 'c/d', state: '2', for_date: '2026-12-14' } } },
    { id: 'c4', created_at: '2026-12-14T09:00:00Z', action_data: { source: 'reminder', moment: 'after', detail: { point: 'e/f' } } },
    { id: 'c5', created_at: '2026-12-14T10:00:00Z', action_data: { source: 'reply' } },
  ]
  const all = sentMessages(log, chat, 'Europe/London')
  check('one entry a message, oldest first, a plain reply left out', all.length === 4 && all.map(s => s.kind).join() === ',other,before,after', all)
  check('the log\'s detail, else the chat row\'s (no column yet)', all[1].point === 'a/b' && all[1].asks === false && all[2].point === 'c/d' && all[2].forDate === '2026-12-14' && all[2].answeredAt !== null, all)
  check('a chat row the log never got still counts', all[3].point === 'e/f' && all[3].answeredAt === null)
  check('after Clear chat the log alone keeps kinds and times', sentMessages(log, [], 'Europe/London').map(s => s.kind).join() === ',other,before')
  check('the date is theirs: 11:30pm in New York is still that day', sentMessages([{ moment: 'other', sent_at: '2026-12-13T04:30:00Z' }], [], 'America/New_York')[0].date === '2026-12-12')
}

console.log('\n10b. A tap counts even where the log\'s row was never written')
{
  const row = (chips: unknown) => [{ id: 'm', created_at: '2026-12-15T12:00:00Z', action_data: { source: 'reminder', moment: 'after', chips, detail: { point: 'bench/all_top', state: 'top' } } }]
  const quiet = { lastUserMessageAt: null, lastTrainedAt: null }
  check('its buttons still there: waiting', isBlocked(sentMessages([], row(['Got it']), 'Europe/London'), quiet, 'before'))
  check('...gone from the chat row: answered', !isBlocked(sentMessages([], row([]), 'Europe/London'), quiet, 'before'))
  check('...and where the log has the row without the answer, the same', !isBlocked(sentMessages([{ moment: 'after', chat_message_id: 'm', sent_at: '2026-12-15T12:00:00Z', answered_at: null }], row([]), 'Europe/London'), quiet, 'before'))
}

console.log('\n11. Every hour of a clock-change day, in three zones')
for (const [zone, day] of [['Europe/London', '2026-03-29'], ['America/New_York', '2026-11-01'], ['Australia/Sydney', '2026-10-04']] as const) {
  const heads: string[] = [], eves: string[] = []
  const tomorrow = addDays(day, 1)
  // Every half hour of the whole local day, from the instants that really make it up.
  const start = Date.parse(`${day}T00:00:00Z`) - 14 * HOUR
  for (let t = start; t < start + 52 * HOUR; t += HOUR / 2) {
    const l = localParts(t, zone)
    if (l.date !== day) continue
    const base: DecideState = { ...state('00:00', {}, day), surface: 'phone', now: t, minute: l.minute }
    const clockText = `${String(Math.floor(l.minute / 60)).padStart(2, '0')}:${String(l.minute % 60).padStart(2, '0')}`
    if (got({ ...base, usual: usualAt('18:00'), findings: [before(day)] }) === 'before_session') heads.push(clockText)
    if (got({ ...base, usual: usualAt('06:00'), findings: [before(tomorrow)] }) === 'before_session') eves.push(clockText)
  }
  check(`${zone} ${day}: an 18:00 heads-up in 16:00 to 17:30, on their clock`, heads.join() === '16:00,16:30,17:00,17:30', heads)
  check(`${zone} ${day}: an early trainer's in 19:00 to 20:30`, eves.join() === '19:00,19:30,20:00,20:30', eves)
  check(`${zone}: the weekday is the date's own`, weekdayOf(day) === 'Sunday')
}

console.log('\n12. The module itself')
{
  const src = readFileSync('src/lib/coach-decide.ts', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  check('no clock of its own', !/Date\.now\(|new Date\(\)/.test(src))
  check('the same inputs give the same answer twice', JSON.stringify(run(state('16:30', { findings: [before()] }))) === JSON.stringify(run(state('16:30', { findings: [before()] }))))
}

console.log('\nWaiting for a GP (gp-hold.ts)')
{
  const away = { lastActivityDate: addDays(TODAY, -20) }, held = { gpHeld: true }
  check('no welcome back to training, though it comes to somebody not waiting', got(state('09:00', away)) === 'welcome_back' && got(state('09:00', { ...away, ...held })) !== 'welcome_back', got(state('09:00', { ...away, ...held })))
  check('no session, lift or finished plan either', got(state('16:30', { findings: [before()] })) === 'before_session' && got(state('16:30', { findings: [before()], ...held })) === 'nothing'
    && !['plan_done', 'plan_ended'].includes(got(state('12:00', { planEnded: true, findings: [fact('plan_done', 'other')], ...held }))))
}

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) process.exit(1)
console.log('PASSED — one decision: a fact, at the right time, at most one waiting, or silence.')
