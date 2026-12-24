// ---------------------------------------------------------------------------
// test:coach-says — THE WORDS OF A FACT (his brief of 22 Dec 2026; docs/plans/coach-messages-that-coach.md step 4): no
// sentence without its fact, three short sentences at most, one action, buttons that answer it, and nothing about form, an
// illness, a cause the log does not show, a food, or blame. `npm run read:coach-says` prints every one, to be read aloud.
// ---------------------------------------------------------------------------
import { coachSays, coachParts, coachButtons, notLoggedFinding, type NextSaid, type SaidFinding, type StuckSaid } from '../src/lib/coach-says'
import { SAMPLES, TODAY, TOMORROW, SATURDAY, BENCH } from './coach-says-samples'
import { stallMessage, stallChips, type OptionKey, type EasyMove } from '../src/lib/stall-words'
// The buttons the older messages had, as they were (their modules went with the messages, 22 Dec 2026).
const RECOVERY_CHIPS = ['Give me the shortest version today', 'I feel fine, keep it as it is']
const EFFORT_GAP_CHIPS = ['Yes, help me keep the next one easy', 'It was on purpose']
const effortGapText = (line: string) => `${line} Want the next one slower, or was that on purpose?`
import { decide, FACT_ORDER, SHAPES, type DecideState, type Finding } from '../src/lib/coach-decide'
import { checkMoment, FOOD } from '../supabase/functions/_shared/reminder-writer'

if (process.argv.includes('--read')) {
  for (const { name, f, today } of SAMPLES) console.log(`${name}\n${[0, 1, 2].map(shape => coachSays({ ...f, shape }, { today })).filter(Boolean).map(t => `  ${t}`).join('\n')}\n  [${coachButtons(f, { today }).chips.join('] [')}]\n`)
  for (const id of ['comeback', 'door_open', 'ask_time', 'birthday']) console.log(`${id}\n  ${coachSays({ id }, { today: TODAY })}\n`)
  for (const days of [11, 21, 75]) console.log(`welcome_back, ${days} days\n  ${coachSays({ id: 'welcome_back', data: { days } }, { today: TODAY })}\n`)
  process.exit(0)
}

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (!ok) failures++; console.log(`  ${ok ? 'ok' : 'FAIL'}: ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail)?.slice(0, 700)}`}`) }
const say = (s: { f: SaidFinding; today: string }) => coachSays(s.f, { today: s.today })
/** Every example in every shape it comes in: what is asked of the words is asked of all of them. */
const ALL = SAMPLES.flatMap(s => Array.from({ length: SHAPES }, (_, shape) => ({ ...s, name: `${s.name}${shape ? ` (shape ${shape})` : ''}`, of: s.name, f: { ...s.f, shape } })).filter(x => x.f.shape === 0 || say(x) !== null))
const failing = (test: (text: string, s: typeof ALL[number]) => boolean) => ALL.filter(s => { const t = say(s); return t == null || !test(t, s) }).map(s => `${s.name}: ${say(s)}`)
const none = (name: string, bad: string[]) => check(name, bad.length === 0, bad)
const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean).length

console.log('\n[1] Every fact has its words')
{
  none(`all ${SAMPLES.length} examples have a sentence`, SAMPLES.filter(s => !say(s)).map(s => s.name))
  check('every fact on the order has an example', FACT_ORDER.every(id => SAMPLES.some(s => s.f.id === id)), FACT_ORDER.filter(id => !SAMPLES.some(s => s.f.id === id)))
  none('three sentences at most, 240 characters at most', failing(t => sentences(t) <= 3 && t.length <= 240))
  none('nothing a machine leaves behind', failing(t => !/undefined|null|NaN|\[object|\s\s|\s[.,?]|\.\.|\(|\)|—|_/.test(t) && /^[A-Z+\d]/.test(t) && /[.?]$/.test(t)))
  none('no two examples say the same', (() => { const seen = new Map<string, string>(); return ALL.flatMap(s => { const t = say(s)!; const was = seen.get(t); seen.set(t, s.name); return was ? [`${was} = ${s.name}`] : [] }) })())
}

console.log('\n[1b] What is asked for next is within reach')
{
  const text = (name: string) => say(SAMPLES.find(s => s.name === name)!)!
  // The next step after a set that fell a long way is one rep on that set, in the message after it and the heads-up before
  // the next one alike; the reps the card's row asks for are where it is heading.
  const far = ALL.filter(s => (s.f.id === 'short_set' && !(s.f.data as { rest?: unknown; careful?: boolean }).rest && (s.f.data as { reps?: number[]; low: number }).reps?.some(r => r >= (s.f.data as { low: number }).low) && !(s.f.data as { careful?: boolean }).careful && !(s.f.data as { next?: NextSaid }).next?.lighterWeek) || (s.f.data as { far?: unknown }).far)
  const lowOf = (s: typeof ALL[number]) => (s.f.data as { next: NextSaid }).next.low
  none(`after a set a long way short: one more rep on it, never the range on every set (${far.length} ways)`, far.filter(s => !/one better|one more rep|by a rep|add one rep|\d+ beats it/i.test(say(s)!) || /on every set|all \w+ sets|a set\.|aim for/.test(say(s)!) || (say(s)!.includes('back to') && !say(s)!.includes(`back to ${lowOf(s)}.`))).map(s => `${s.name}: ${say(s)}`))
  check('...in the message after and the one before, with rest named and without', ['short_set', 'before_session'].every(id => far.some(s => s.f.id === id)) && far.length >= 14, far.length)
  check('a bodyweight lift nowhere near its range, before the session: beat one of them', text('before: bodyweight, a long way off').endsWith('on chin-ups. See if you can beat one of those.'))
  check('a card that asks for no more than he got says to match it', text('before: held after a hard one').endsWith('Same 80kg this time: match those and leave it there.'))
  const wide = ALL.filter(s => s.of === 'before: a range too wide to aim at').map(s => say(s)!)
  check('6 to 19 reps is nothing to aim at: it is the bottom of it, in every shape', wide.length >= 3 && wide.every(t => !/\d+ to 19|19s/.test(t)) && wide.some(t => /at least 6/.test(t)), wide)
  check('a set of none is not brought up', coachSays({ id: 'short_set', data: { ...SAMPLES.find(s => s.name === 'short set, a long way off')!.f.data, last: 0, short: 10, reps: [9, 8, 0] } }, { today: TODAY }) === null)
  const elsewhere = (name: string) => { const s = SAMPLES.find(x => x.name === name)!, d = s.f.data as { next: object }; return coachSays({ ...s.f, data: { ...d, next: { ...d.next, otherReps: true } } } as typeof s.f, { today: TODAY }) }
  check('next up for other reps: nothing about its weight, short or at the top', elsewhere('short set, full rest') === null && elsewhere('all at the top, answered') === null)
  check('...the same two without it do speak', !!text('short set, full rest') && !!text('all at the top, answered'))
  check('the lighter week: its weight, what it is down from, and keep it easy; nothing to beat', ['before: a lighter week', 'before: the lighter week\'s second day'].every(n => text(n) === `Push ${n.includes('second') ? 'today' : 'tomorrow'}, and it's your lighter week. It's 57.5kg on bench, down from 82.5kg: keep it easy, that's the point of it.`), text('before: a lighter week'))
  check('...said as next week where it is next week, else as the next time', /Next week is lighter, so it's 62\.5kg: keep that one easy\.$/.test(text('all at the top, then a lighter week')) && /Next week is lighter, so it's 57\.5kg/.test(text('short set before a lighter week, next week')) && /Next time is in your lighter week, so it's 60kg/.test(text('a best, then a lighter week')))
}

console.log('\n[1c] The same facts in more than one shape')
{
  const OFTEN = ['before_session', 'short_set', 'all_top', 'new_best', 'not_logged']
  // The lighter week and a set that is not pushed are said once in a while, so one shape does.
  const once = (s: typeof SAMPLES[number]) => !!(s.f.data as { next?: NextSaid }).next?.lighterWeek && s.f.id !== 'all_top' && s.f.id !== 'new_best' || !!(s.f.data as { careful?: boolean }).careful
  const shapes = (name: string) => ALL.filter(x => x.of === name)
  const often = SAMPLES.filter(s => OFTEN.includes(s.f.id) && !once(s))
  none(`the messages sent often have two shapes at least (${often.length})`, often.filter(s => shapes(s.name).length < 2).map(s => s.name))
  const nums = (t: string) => new Set(t.match(/\d+(?:\.\d+)?/g) ?? [])
  // A shape may lead with all the sets, name the one rep more, or the reps to start the new weight at: a different fact each.
  none('every number in every shape is one of its facts (or one rep more than a set), and the next weight is in all of them', often.flatMap(s => {
    const d = { reps: [], ...s.f.data } as { reps: number[]; lighter?: string; next?: NextSaid; rest?: { gap: number; want: number } | null; far?: { restWant?: number } | null }, resting = d.far?.restWant
    const own = new Set([...nums(JSON.stringify(d)), ...[...d.reps, ...(d.last && typeof d.last === 'object' ? (d.last as { reps?: number[] }).reps ?? [] : [])].map(r => `${r + 1}`), ...(d.rest ? [d.rest.gap / 60, d.rest.want / 60].map(String) : []), ...(resting ? [`${resting / 60}`] : [])])
    const weight = d.rest || resting || d.lighter && d.next?.way === 'same' ? [] : [...nums(d.next?.w.words ?? '')]
    return shapes(s.name).filter(x => [...nums(say(x)!)].some(n => !own.has(n)) || weight.some(n => !nums(say(x)!).has(n))).map(x => `${x.name}: ${say(x)}`)
  }))
  // NO SET REACHED THE RANGE: never "back to" reps he has not done, and never the range again at the same weight.
  const none_ = ALL.filter(s => s.f.id === 'short_set' && (s.f.data as { reps: number[]; low: number }).reps.every(r => r < (s.f.data as { low: number }).low))
  none(`no set in the range: a lighter weight, an easier version or one rep on the first set, never "back to" what was never done (${none_.length} ways)`, none_.filter(s => /back to \d/.test(say(s)!) || (s.f.data as { next: NextSaid }).next.way === 'same' && !/easier version|first set|Want it at|take it to/.test(say(s)!)).map(s => `${s.name}: ${say(s)}`))
  check('...with a button for each offer, and none where there is nothing to answer', none_.filter(s => s.f.shape === 0).every(s => { const b = coachButtons(s.f, { today: s.today }), d = s.f.data as { lighter?: string; swap?: boolean }; return d.lighter ? b.chips[0] === `Drop it to ${d.lighter}` : d.swap ? /^Swap .* for something easier$/.test(b.chips[0]) : b.chips.join() === 'Got it' }) && none_.length >= 14, none_.map(s => [s.name, coachButtons(s.f, { today: s.today }).chips]))
  none('...and what it is about, by the lift\'s name or the session\'s', often.flatMap(s => shapes(s.name).filter(x => { const p = coachParts(s.f, { today: s.today })!, t = say(x)!.toLowerCase(); return !p.names.some(n => t.includes(n.toLowerCase())) || !p.keys.some(k => t.includes(k.toLowerCase())) }).map(x => `${x.name}: ${say(x)}`)))
  const opening = (t: string) => t.split(' ').slice(0, 3).join(' ')
  none('no two shapes open the same way', often.filter(s => new Set(shapes(s.name).map(x => opening(say(x)!))).size !== shapes(s.name).length).map(s => shapes(s.name).map(x => say(x))).map(x => x.join(' / ')))
  const every = (name: string, re: RegExp, not = false) => shapes(name).every(x => re.test(say(x)!) !== not)
  check('where the log showed a short rest, every shape gives the rest as the thing to do', every('before: ...on a short rest', /take the full 2 minutes' rest before it/i) && every('short set, short rest', /the full 2 minutes' rest/))
  check('a new block already spoken of is not announced again in any shape, and one that is not is in all of them', every('before: a new block already spoken of', /new block/i, true) && every('before: a new block', /new block/i))
  check('reps still to find are counted aloud in one of them', shapes('before: two reps off going up').some(x => /two reps off going up/.test(say(x)!)))
  check('a shape that is not there is no sentence, and a fact with a part missing has none in any', say({ ...SAMPLES[0], f: { ...SAMPLES[0].f, shape: 2 } }) === null && [0, 1, 2].every(shape => coachSays({ ...SAMPLES.find(s => s.name === 'before: a step up, today')!.f, shape, data: { ...SAMPLES.find(s => s.name === 'before: a step up, today')!.f.data, last: null } }, { today: TODAY }) === null))
}

console.log('\n[2] No fact, no message: a part missing')
{
  const paths = (o: unknown, at = ''): string[] => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => [`${at}${k}`, ...paths(v, `${at}${k}.`)]) : [])
  const change = (o: object, path: string, to: unknown): Record<string, unknown> => {
    const copy = JSON.parse(JSON.stringify(o)), keys = path.split('.')
    const last = keys.pop()!, holder = keys.reduce((x, k) => x[k], copy)
    if (to === undefined) { if (Array.isArray(holder)) holder.splice(Number(last), 1); else delete holder[last] } else holder[last] = to
    return copy
  }
  const kept: string[] = [], bad: string[] = [], silent: string[] = []
  let cut = 0
  for (const s of SAMPLES) for (const path of paths(s.f.data)) {
    cut++
    let without: string | null = null
    try { without = coachSays({ ...s.f, data: change(s.f.data!, path, undefined) }, { today: s.today }) } catch (e) { bad.push(`${s.name} without ${path}: threw ${e}`) }
    if (without && /undefined|null|NaN|\[object/.test(without)) bad.push(`${s.name} without ${path}: ${without}`)
    const free = s.optional?.some(o => path === o || path.startsWith(`${o}.`)) || Array.isArray(path.split('.').slice(0, -1).reduce((x: never, k) => x?.[k as never], s.f.data as never)) && /\.\d+$/.test(path)
      // Said already by something else in the data, or not a word the sentence uses.
      || /(?:^|\.)(?:name|k)$/.test(path) || /\bw\.words$/.test(path) && ['body', 'band'].includes((path.split('.').slice(0, -1).reduce((x: never, k) => x?.[k as never], s.f.data as never) as { k?: string })?.k ?? '') || /^last\.w\b/.test(path) && !!(s.f.data as { last?: { top?: unknown } }).last?.top || /^(?:onPlan|fell|rest|careful|act\.k|act\.stuck\.option|option|w\.k)$/.test(path)
    if (without && !free) kept.push(`${s.name} without ${path}: ${without}`)
    if (!without) silent.push(path)
    for (const junk of [{}, [], '', 'x'.repeat(300), -1, 1.5, 'a\nb', true]) {
      let t: string | null = null
      try { t = coachSays({ ...s.f, data: change(s.f.data!, path, junk) }, { today: s.today }) } catch (e) { bad.push(`${s.name} ${path}: threw ${e}`) }
      if (t && (/undefined|null|NaN|\[object|\n/.test(t) || t.length > 300)) bad.push(`${s.name} ${path}=${JSON.stringify(junk).slice(0, 20)}: ${t.slice(0, 90)}`)
    }
  }
  none(`every needed part taken away leaves no sentence (${cut} tried)`, kept)
  check('...and most parts are needed', silent.length > cut / 3, { silent: silent.length, cut })
  none('nothing malformed is ever said, and nothing throws', bad)
  const with_ = (name: string, more: Record<string, unknown>) => { const s = SAMPLES.find(x => x.name === name)!; return coachSays({ ...s.f, data: { ...s.f.data, ...more } }, { today: s.today }) }
  check('numbers that do not add up are not a fact', with_('short set, full rest', { short: 2 }) === null)
  check('one short night, two of four sessions with nothing new, or two lifts too hard: no words even if handed in', with_('two short nights', { nights: 1 }) === null && with_('the week, nothing but on plan', { onPlan: false, done: 2 }) === null && with_('too hard three times', { times: 2 }) === null)
  check('an unknown fact has no words, and neither does a name off the object\'s own prototype', ['readiness', 'constructor', 'toString', '__proto__'].every(id => coachSays({ id }, { today: TODAY }) === null))
}

console.log('\n[3] What the words may never do')
{
  none('nothing about form or technique', failing((t, s) => !/\b(?:form|technique|posture|brace|elbows?|knees|depth|tempo|range of motion|squeeze|control)\b/i.test(t.split(String((s.f.data as { session?: string }).session ?? '~')).join(''))))
  none('no illness or diagnosis', failing(t => !/\b(?:ill|sick|infection|overtrain\w*|hormon\w*|stress\w*|anxi\w*|insomnia|burn\w* out|run down|injur\w*|doctor)\b/i.test(t)))
  none('no blame', failing(t => !/\b(?:miss\w*|skip\w*|should|only|behind|fell off|let \w+ down|excuse\w*|lazy|fail\w*)\b/i.test(t)))
  none('no food named', failing(t => !FOOD.test(t)))
  none('rest is named only where the log shows a short one', failing((t, s) => !/\brest\b|\bminutes\b/.test(t) || s.f.id === 'run_ahead' || s.f.id === 'run_done' || !!(s.f.data as { rest?: unknown }).rest || !!(s.f.data as { far?: { restWant?: number } }).far?.restWant))
  none('no other cause for a set that fell short', failing((t, s) => s.f.id !== 'short_set' || !/\b(?:tired|fatigue|sleep|because|recover)\b/i.test(t)))
  none('one question at most, and only where the buttons answer one', failing((t, s) => { const asks = coachButtons(s.f, { today: s.today }).asks; return (t.match(/\?/g) ?? []).length === (asks ? 1 : 0) && t.endsWith('?') === asks }))
  none('never "are you ready for it?"', failing(t => !/ready for it|feeling good for|how was/i.test(t)))
  none('each passes its own checks', ALL.flatMap(s => { const r = checkMoment(say(s), { finding: s.f, today: s.today, partOfDay: 'evening', trainedToday: null }); return r.ok ? [] : [`${s.name}: ${r.why}`] }))
}

console.log('\n[4] A day it belongs to')
{
  const by = (name: string) => SAMPLES.find(s => s.name === name)!
  const on = (name: string, today: string) => coachSays(by(name).f, { today })
  check('a session today says today, tomorrow says tomorrow, and any other day says nothing', /^Push today\./.test(on('before: the same weight', TOMORROW)!) && /^Push tomorrow\./.test(on('before: the same weight', TODAY)!) && on('before: the same weight', '2026-11-08') === null && on('before: the same weight', '2026-11-11') === null)
  check('the class was yesterday on the day, and is today the evening before', /^Muay Thai yesterday/.test(on('a class the day before', TODAY)!) && /^Muay Thai today/.test(on('a class the day before', '2026-11-08')!) && on('a class the day before', '2026-11-07') === null)
  check('sleep and heart rate are about today\'s session or nothing', on('two short nights', TOMORROW) === null && on('raised resting heart rate', '2026-11-08') === null)
  check('a session not logged is yesterday\'s or today\'s', /^Monday's Push isn't logged\./.test(on('today not logged', TOMORROW)!) && on('today not logged', '2026-11-11') === null && on('today not logged', '2026-11-08') === null)
  check('the week is its own week\'s', on('the week, nothing but on plan', '2026-11-15') !== null && on('the week, nothing but on plan', '2026-11-16') === null && on('the week, nothing but on plan', '2026-11-08') === null)
  check('the server\'s own "not logged", with no session name', coachSays(notLoggedFinding(TODAY, null), { today: TOMORROW }) === "Monday's session isn't logged. If you did it, tell me and I'll log it. If not, shall we move it?")
}

console.log('\n[5] The app\'s own answers under them')
{
  const tail = (t: string | null) => (t ? t.slice(t.indexOf('. ') + 2) : '?')
  const bad: string[] = []
  let n = 0
  for (const option of ['tell_effort', 'add_a_rep', 'step_down', 'swap'] as OptionKey[]) for (const easy of ['search', 'step', 'reps_first', 'hold', null] as (EasyMove | null)[]) for (const repsTop of [10, null]) for (const lighter of ['77.5kg', null]) {
    n++
    const d: StuckSaid = { lift: BENCH, weight: '80kg', sessions: 3, option, easy, repsTop, lighter }
    const f = { id: 'stuck_lift', data: d as unknown as Record<string, unknown> }
    const old = stallMessage('', { lift: 'Bench', weight: '80kg', sessions: 3, option, easy, repsTop, lighter })
    // The older words forget the reps where a step down has no lighter weight; these name them, off the same card.
    if (tail(coachSays(f, { today: TODAY })) !== tail(old) && !(option === 'step_down' && !lighter && repsTop)) bad.push(`${option}/${easy}/${repsTop}/${lighter}: ${coachSays(f, { today: TODAY })}`)
    if (coachButtons(f, { today: TODAY }).chips.join() !== stallChips(option, lighter).join() && !(option === 'step_down' && !lighter)) bad.push(`${option}: buttons`)
  }
  none(`a stuck lift's option and buttons are the ones the app carries out (${n} cases)`, bad)
  const chips = (name: string, today?: string) => { const s = SAMPLES.find(x => x.name === name)!; return coachButtons(s.f, { today: today ?? s.today }) }
  check('the older messages\' buttons, unchanged', chips('two short nights').chips.join() === RECOVERY_CHIPS.join() && chips('easy session ran hard').chips.join() === EFFORT_GAP_CHIPS.join() && chips('a class the day before').chips.join() === ["Trim today's session", 'Keep it as is'].join()
    && chips('too hard three times').chips.join() === ['Lighten my next session', "I'm fine"].join() && chips('protein low').chips.join() === ['Add a protein snack', 'Leave it'].join())
  check('...and the easy session\'s question', say(SAMPLES.find(s => s.f.id === 'easy_ran_hard')!) === effortGapText(String(SAMPLES.find(s => s.f.id === 'easy_ran_hard')!.f.data!.line)))
  check('on the day: today\'s session and three honest outs; the evening before: Got it, or can\'t', JSON.stringify(chips('before: a step up, today')) === JSON.stringify({ chips: ['Short on time', 'Something hurts', "Can't today"], shortcut: 'exercise', asks: false }) && JSON.stringify(chips('before: the same weight')) === JSON.stringify({ chips: ['Got it', "Can't tomorrow"], shortcut: null, asks: false }))
  check('trimming works on the day itself, so the evening before never offers it', chips('a class today, squats tomorrow').asks === false && !/Want me to/.test(say(SAMPLES.find(s => s.name === 'a class today, squats tomorrow')!)!))
  check('a note that asks nothing has "Got it"', chips('short set, full rest').chips.join() === 'Got it' && !chips('short set, full rest').asks)
  check('four buttons at most, everywhere', SAMPLES.every(s => coachButtons(s.f, { today: s.today }).chips.length <= 4 && coachButtons(s.f, { today: s.today }).chips.length >= 1))
}

console.log('\n[6] The messages that are not about the log')
{
  const own = (id: string, data?: Record<string, unknown>) => coachSays({ id, data }, { today: TODAY })
  const lift = { name: 'Pull-Ups', on: 'pull-ups', set: 'pull-up' }, shapesOf = (d: Record<string, unknown>) => Array.from({ length: SHAPES }, (_, shape) => coachSays({ id: 'short_set', kind: 'after', forDate: TODAY, data: d, shape } as never, { today: TODAY })).filter((t): t is string => !!t)
  const rest = { lift, last: 3, short: 3, low: 6, reps: [6, 6, 3], fell: true, rest: { gap: 60, want: 120 } }, belt = { lift, last: 1, short: 5, low: 6, reps: [2, 2, 1], fell: false, rest: null, next: { w: { k: 'belt', words: '+2.5kg' }, way: 'down', low: 6, high: 8 } }
  check('a short set on a lift held back: the rest, and no "see what\'s there"; a lighter belt, and no rep to go for', shapesOf(rest).some(t => /see what/.test(t)) && shapesOf({ ...rest, careful: true }).length === shapesOf(rest).length && !shapesOf({ ...rest, careful: true }).some(t => /see what/.test(t))
    && shapesOf(belt).some(t => /Go for 3/.test(t)) && shapesOf({ ...belt, careful: true }).length === 0, [shapesOf(rest), shapesOf(belt)])
  const backs = Array.from({ length: SHAPES }, (_, shape) => coachSays({ id: 'comeback', shape }, { today: TODAY })).filter((t): t is string => !!t)
  const wb = Array.from({ length: SHAPES }, (_, shape) => coachSays({ id: 'welcome_back', data: { days: 10 }, shape }, { today: TODAY })).filter((t): t is string => !!t)
  check('...and the welcome back three, each with how long it has been and an easier start', wb.length === 3 && new Set(wb).size === 3 && wb.every(t => /10 days/.test(t) && /a bit easier/.test(t)), wb)
  check('the comeback is said five ways, each its own, none with what was missed', backs.length === 5 && new Set(backs).size === 5 && !backs.some(t => /miss|quiet|haven't|days|sessions?|\u2014/i.test(t)), backs)
  check('comeback, the open door, the time question, a birthday', !!own('comeback') && !!own('door_open') && own('ask_time') === "When do you usually train? I'll time my messages around it." && !!own('birthday'))
  check('the comeback never says what was missed', !/miss|quiet|haven't|days|sessions?/i.test(own('comeback')!), own('comeback'))
  check('welcome back, in days, weeks or months, and nothing without them', /11 days/.test(own('welcome_back', { days: 11 })!) && /three weeks/.test(own('welcome_back', { days: 21 })!) && /three months/.test(own('welcome_back', { days: 90 })!) && own('welcome_back') === null)
  check('a red flag\'s check-in is only ever the words handed in', own('red_flag_checkin') === null && own('red_flag_checkin', { text: 'How are you feeling today?' }) === 'How are you feeling today?')
  check('none of these is handed to the coach to reword', ['comeback', 'door_open', 'ask_time', 'birthday', 'welcome_back', 'red_flag_checkin'].every(id => coachParts({ id, data: { days: 11, text: 'x' } }, { today: TODAY }) === null))
}

console.log('\n[7] Through the decision')
{
  const at = (hhmm: string, today = TODAY) => Date.parse(`${today}T${hhmm}:00Z`)
  const state = (findings: Finding[], hhmm: string, more: Partial<DecideState> = {}): DecideState => ({ surface: 'phone', now: at(hhmm, more.today), today: TODAY, minute: Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)), usual: {}, days: { [TODAY]: { session: true, logged: true }, [TOMORROW]: { session: true, logged: false } },
    findings, sent: [], activity: { lastUserMessageAt: null, lastTrainedAt: null }, lastActivityDate: TODAY, plannedPast: [], switches: {}, introDone: true, trainingTimeAsked: true, ...more })
  const finding = (name: string, more: Partial<Finding>): Finding => ({ ...SAMPLES.find(s => s.name === name)!.f, kind: 'after', subject: 'bench', state: '80kg', ...more }) as Finding
  const run = (s: DecideState) => decide(s, f => coachSays(f, { today: s.today }))
  const short = finding('short set, full rest', { at: at('19:30'), forDate: TODAY })
  const sent = run(state([short], '20:00'))
  check('a finding goes with its words', 'text' in sent && sent.text === coachSays(short, { today: TODAY }), sent)
  const empty = run(state([{ ...short, data: { ...short.data, next: null } }], '20:00'))
  check('...and without its next step it cannot go', 'silent' in empty && empty.silent === 'no_sentence', empty)
  const week = finding('the week, a best and a lift nearly there', { kind: 'other', subject: 'week', state: TODAY, also: [{ point: 'squats/new_best', state: '100' }, { point: 'row/nearly_there', state: '10' }] })
  const plain = { ...finding('the week, nothing but on plan', { kind: 'other', subject: 'week', state: TODAY }), also: [{ point: 'row/nearly_there', state: '10' }] }
  const sat = (sentAlready: DecideState['sent']) => run(state([week, plain], '13:00', { today: SATURDAY, now: at('13:00', SATURDAY), sent: sentAlready }))
  const was = (point: string, st: string, also?: { point: string; state: string }[]): DecideState['sent'][number] => ({ kind: 'after', point, state: st, also, at: at('20:00', '2026-11-11'), date: '2026-11-11', answeredAt: at('20:01', '2026-11-11') })
  const first = sat([]), second = sat([was('squats/new_best', '100')])
  check('the week: its best is named', 'text' in first && /new best/.test(first.text) && first.also?.length === 2, first)
  check('...unless that best was already said this fortnight, and then the week goes without it', 'text' in second && !/new best/.test(second.text), second)
  const third = sat([was('squats/new_best', '100'), was('row/nearly_there', '10')])
  check('...and with nothing left unsaid, silence', 'silent' in third && third.silent === 'said', third)
  const later = run(state([{ ...finding('stuck, add a rep', { kind: 'other', subject: 'row', state: '10' }), id: 'stuck_lift' }], '13:00', { sent: [was('week/week', TODAY, [{ point: 'row/stuck_lift', state: '10' }])] }))
  check('a lift the week named is not raised again on its own', 'silent' in later && later.silent === 'said', later)
}

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) process.exit(1)
console.log('PASSED — a fact, what it means, and one thing to do.')
