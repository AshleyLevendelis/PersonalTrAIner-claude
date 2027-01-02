// ---------------------------------------------------------------------------
// test:coach-people: FIFTEEN INVENTED PEOPLE, MOST FOR FOUR TO NINE WEEKS, THROUGH THE SHIPPED CODE (the review of 23 Dec 2026).
// Every message each of them would get is held against what they logged and the cards they were shown (coach-people/
// truth.ts), and each was chosen for one thing the review found: a new training time ignored, a pause read as a lapse, the
// same point twice, a weight too heavy told to try again. Beside test:coach-month, whose three people are written by hand.
// Their weeks run in a few processes at once, so it stays inside a minute.
// ---------------------------------------------------------------------------
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PEOPLE } from './coach-people/people'
import { run, type M, type R } from './coach-people/world'
import { crowded, repeated, toldTwice, untrue } from './coach-people/truth'
import { daysBetween } from '../src/lib/coach-decide'
import { addDays } from '../src/lib/session-move'

type Key = keyof typeof PEOPLE
const SHARDS: Key[][] = [['heavy'], ['moved', 'late', 'quiet'], ['drifted', 'mover', 'walker'], ['paused', 'pregnant', 'runner'], ['stopped', 'onOff'], ['sunday', 'sydney', 'bad']]

async function shard(keys: Key[], dir: string): Promise<void> {
  for (const k of keys) writeFileSync(join(dir, `${k}.json`), JSON.stringify(await run(PEOPLE[k])))
}

let ran = 0, failures = 0
const check = (name: string, ok: boolean, saw?: unknown) => { ran++; if (!ok) failures++; console.log(`  ${ok ? 'ok' : 'FAIL'}: ${name}${ok || saw === undefined ? '' : `: ${JSON.stringify(saw)?.slice(0, 900)}`}`) }
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
const brief = (ms: M[]) => ms.map(m => `${m.date} ${m.time} ${m.surface} ${m.text}`)
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

async function main() {
  const dir = mkdtempSync(join(tmpdir(), 'coach-people-'))
  const codes = await Promise.all(SHARDS.map(keys => new Promise<number>(done => {
    const child = spawn(process.execPath, [...process.execArgv, process.argv[1], '--shard', keys.join(), '--dir', dir], { stdio: ['ignore', 'ignore', 'inherit'] })
    child.on('close', code => done(code ?? 1))
  })))
  const load = (k: Key): R | null => { try { return JSON.parse(readFileSync(join(dir, `${k}.json`), 'utf8')) as R } catch { return null } }
  const got = Object.fromEntries(Object.keys(PEOPLE).map(k => [k, load(k as Key)])) as Record<Key, R | null>
  rmSync(dir, { recursive: true, force: true })
  const none: R = { p: PEOPLE.moved, msgs: [], cards: [], events: [], silent: {}, planned: [], trained: [], deleted: [], failedReads: 1, finishes: [], log: [], removed: [], reads: [] }
  const r = Object.fromEntries(Object.entries(got).map(([k, v]) => [k, v ?? none])) as Record<Key, R>
  const all = Object.values(r), msgs = all.flatMap(x => x.msgs)
  const of = (x: R, ...ids: string[]) => x.msgs.filter(m => ids.includes(m.m.finding))

  console.log('\n1. All of them')
  check('every person ran to the end, and nothing they were read from failed', codes.every(c => c === 0) && all.every(x => x.failedReads === 0 && x.msgs.length >= 5 && x.trained.length >= 5), [codes, all.map(x => [x.p.key, x.failedReads, x.msgs.length, x.trained.length])])
  check('no message says what did not happen, or a number the next card does not', msgs.length >= 120 && all.flatMap(untrue).length === 0, all.flatMap(untrue).slice(0, 6))
  check('the same words never come twice in a fortnight', all.flatMap(repeated).length === 0, all.flatMap(repeated))
  check('a heads-up never leads with the number the last note gave', msgs.filter(m => m.m.finding === 'before_session').length >= 40 && all.flatMap(toldTwice).length === 0, all.flatMap(toldTwice))
  // Somebody away for days hears "Good to see you" when a message brings them back (coach-decide.ts GOES_ANYWAY), so onOff is left out.
  check('never two inside an hour, but for the note after a session', all.filter(x => x.p.key !== 'onOff').flatMap(crowded).length === 0, all.flatMap(crowded))
  check('no reps nobody could aim at: a range is never wider than six', !msgs.some(m => [...m.text.matchAll(/(\d+) to (\d+) (?:reps|a set|on every)/g)].some(x => Number(x[2]) - Number(x[1]) > 6)), brief(msgs.filter(m => /\d+ to \d+/.test(m.text))).slice(0, 3))
  const share = (x: R) => { const seen = new Map<string, number>(); for (const m of x.msgs) { const s = m.text.replace(/\+?[\d.]+(?:kg)?(?: per hand| each side)?/g, '#').replace(/\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b|\btoday\b|\btomorrow\b/gi, 'DAY'); seen.set(s, (seen.get(s) ?? 0) + 1) } return Math.max(0, ...seen.values()) }
  // (onOff misses ten sessions in four months, and "isn't logged" has three wordings in turn: the fourth is the tenth miss.)
  check('nobody reads one sentence with new numbers more than three times, four for the one who keeps missing', all.every(x => share(x) <= (x.p.key === 'onOff' ? 4 : 3)), all.map(x => [x.p.key, share(x)]))

  console.log('\n2. When they train')
  const early = (x: R, from: string) => of(x, 'not_logged').filter(m => m.date >= from && m.m.forDate === m.date && minutes(m.time) < 18 * 60 + 30)
  check('told Profile evenings: from that day no morning "isn\'t logged yet"', early(r.moved, '2027-01-25').length === 0, brief(early(r.moved, '2027-01-25')))
  const heads = (x: R, from: string) => x.msgs.filter(m => m.m.kind === 'before' && m.date >= from && m.surface === 'phone')
  check('...and the heads-up comes in the afternoon of the day, not the evening before', heads(r.moved, '2027-01-26').length >= 3 && heads(r.moved, '2027-01-26').every(m => m.m.forDate === m.date && minutes(m.time) >= 15 * 60), brief(heads(r.moved, '2027-01-26')))
  check('a real change of hour he said nothing about: still no "isn\'t logged yet" ahead of the session', early(r.drifted, '2027-01-27').length === 0, brief(early(r.drifted, '2027-01-27')))
  const third = r.drifted.trained.filter(d => d >= '2027-01-25')[2] ?? '9999'
  check('...and after three sessions at the new hour the heads-up has moved with it', heads(r.drifted, addDays(third, 1)).length >= 2 && heads(r.drifted, addDays(third, 1)).every(m => m.m.forDate === m.date && minutes(m.time) >= 15 * 60), brief(heads(r.drifted, addDays(third, 1))))
  check('a late trainer hears the same day, before nine', heads(r.late, START_WEEK2).length >= 3 && heads(r.late, START_WEEK2).every(m => m.m.forDate === m.date && minutes(m.time) < 21 * 60), brief(heads(r.late, START_WEEK2)))

  console.log('\n3. A pause he chose')
  const [off, on] = PEOPLE.paused.pause!
  check('nothing at all inside it', r.paused.msgs.filter(m => m.date >= off && m.date < on).length === 0, brief(r.paused.msgs.filter(m => m.date >= off && m.date < on)))
  const back = r.paused.msgs.filter(m => m.date >= on), firstBack = r.paused.trained.find(d => d >= on) ?? '9999'
  check('...no missed session, comeback or open door from it after', !back.some(m => ['comeback', 'door_open'].includes(m.m.finding) || (m.m.finding === 'not_logged' && m.m.forDate! < on)), brief(back))
  check('...and one message at most before he has trained again', back.filter(m => m.date < firstBack || (m.date === firstBack && m.at < (r.paused.finishes.find(f => f.date === firstBack)?.at ?? 0))).length <= 1, brief(back).slice(0, 3))

  console.log('\n4. Too heavy, too hard, too short')
  const tooHard = of(r.heavy, 'too_hard')
  check('"too hard" is raised, and never twice in a fortnight', tooHard.length >= 1 && tooHard.every((m, i) => i === 0 || daysBetween(tooHard[i - 1].date, m.date) >= 14), brief(tooHard))
  const none_ = all.flatMap(x => of(x, 'short_set')).filter(m => { const d = m.m.fact.data as { reps: number[]; low: number }; return d.reps.every(n => n < d.low) })
  check('a weight nobody could get the reps at is answered with a lighter one or an easier version, never "back to" reps never done', none_.length >= 4 && none_.some(m => /easier version/.test(m.text)) && none_.some(m => m.m.chips.some(c => /^Drop it to/.test(c))) && !none_.some(m => /back to \d/.test(m.text)), brief(none_))
  check('pregnant: many sets came in short, and not one is mentioned', r.pregnant.log.length > 60 && of(r.pregnant, 'short_set', 'stuck_lift').length === 0 && !r.pregnant.msgs.some(m => /short of|under the|one more rep|beat/i.test(m.text)), brief(r.pregnant.msgs))
  check('a workout of his own is never called the testing week, nor judged against a card', r.mover.events.some(e => /his own/.test(e.text)) && !of(r.mover, 'short_set', 'all_top').some(m => !r.mover.cards.some(c => c.date === m.m.forDate)), brief(of(r.mover, 'short_set', 'all_top')))

  console.log('\n5. The ones who heard too little')
  check('no notifications: the heads-up is there when the app is opened to train', of(r.quiet, 'before_session').filter(m => m.surface === 'chat' && m.m.forDate === m.date).length >= 4, brief(of(r.quiet, 'before_session')))
  const runs = of(r.runner, 'run_ahead')
  check('a runner hears about the runs, the first with no walking among them', runs.length >= 4 && runs.some(m => /no walk(?:ing| breaks)/i.test(m.text)), brief(runs))
  check('a walk not logged promises no weights', r.walker.cards.every(c => Object.values(c.rows).every(x => x.kg == null)) && !r.walker.msgs.some(m => /weights/.test(m.text)) && of(r.walker, 'not_logged').length >= 1, brief(of(r.walker, 'not_logged')))

  console.log('\n5b. What the review of 24 December found')
  const lastDone = r.stopped.trained[r.stopped.trained.length - 1] ?? '', after14 = r.stopped.msgs.filter(m => m.date > (of(r.stopped, 'door_open')[0]?.date ?? '9999'))
  check('stops in week 6 of 16: the plan is never called done, and after the open door only a welcome back', lastDone > '2027-02-01' && lastDone < '2027-02-15' && of(r.stopped, 'door_open').length === 1 && of(r.stopped, 'plan_done').length === 0 && after14.length >= 1 && after14.every(m => m.m.finding === 'welcome_back'), brief(after14))
  const backs = of(r.onOff, 'comeback')
  check('comes and goes: several comebacks, neighbours never in the same words', backs.length >= 3 && backs.every((m, i) => i === 0 || m.text !== backs[i - 1].text), brief(backs))
  check('the lighter week ends on Sunday: the block\'s number is the one the new block opens with', of(r.sunday, 'block_done').length >= 1 && untrue(r.sunday).length === 0, brief(of(r.sunday, 'block_done')))
  check('5am in Sydney: a new block is news in weeks 2 to 4 never, and in week 5', !of(r.sydney, 'before_session').some(m => m.date < '2027-02-01' && /block/.test(m.text)) && of(r.sydney, 'before_session').some(m => m.date >= '2027-02-01' && /block/.test(m.text)), brief(of(r.sydney, 'before_session')))
  const pressed = r.bad.msgs.filter(m => /barbell bench press|pull-ups|chin-ups|overhead|shoulder press/i.test(String((m.m.fact.data as { lift?: { name?: string } })?.lift?.name)))
  check('a shoulder on the list: no lift that loads it is asked for more', pressed.length >= 4 && !pressed.some(m => /one better|by a rep|add one rep|aim for|goes? up|go for \d+ to|earned/i.test(m.text)), brief(pressed))

  console.log('\n6. What it costs')
  const cold = all.flatMap(x => x.reads.map(n => n[0])), warm = all.flatMap(x => x.reads.map(n => n[1]))
  console.log(`  database reads: ${median(cold)} an open (highest ${Math.max(...cold)}), ${median(warm)} for the same visit ten minutes on (highest ${Math.max(...warm)})`)
  // The highest is the finish of a session in a block with a build-up: whether it counted is asked lift by lift (ramp-done.ts).
  check('an open reads the log once, not once a lift; the same visit later reads only what may have been said since', cold.length > 50 && median(cold) <= 14 && Math.max(...cold) <= 40 && Math.max(...warm) <= 6, [median(cold), Math.max(...cold), median(warm), Math.max(...warm)])

  console.log(`\n${ran} checks ran, ${failures} failed.`)
  process.exit(failures > 0 ? 1 : 0)
}
const START_WEEK2 = '2027-01-11'

const at = process.argv.indexOf('--shard')
void (at > 0 ? shard(process.argv[at + 1].split(',') as Key[], process.argv[process.argv.indexOf('--dir') + 1]) : main())
