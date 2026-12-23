/**
 * test:reminder-writer — THE COACH WRITES THE REMINDER; THE APP CHECKS IT.
 *
 * Ashley's ruling, 6 Nov 2026, "Coach writes, app checks": reminders are written
 * fresh by the coach from her real day; the app checks them and sends a warm
 * fixed sentence when they fail (supabase/functions/_shared/reminder-writer.ts).
 *
 *   1. The checks: one good message passes; each way of being wrong is refused,
 *      and the near-misses that are fine are not.
 *   2. The fallback: a refused, failed or missing writer means the fixed sentence.
 *   3. The brief: only what the app knows, her name, the rules.
 *   4. The whole run: the chat and the phone get the SAME words, the coach's when
 *      they pass and the fixed sentence when they do not.
 *   5. The deployable function wires the real writer: key from the environment,
 *      a timeout, thinking off, null on any failure.
 */
import { momentBrief, checkMoment, writeMoment, type MomentAsk } from '../supabase/functions/_shared/reminder-writer'
import { coachSays } from '../src/lib/coach-says'
import { SAMPLES } from './coach-says-samples'
import { readFileSync } from 'node:fs'
import { checkReminder, writeReminder, reminderPrompt, partOfDayFor, writeOpener, openerPrompt } from '../supabase/functions/_shared/reminder-writer'
import { runReachOut, type ReachOutDeps, type PushSubscriptionRow, type MomentFactsRow, type LiveFacts } from '../supabase/functions/_shared/reach-out'
import { coachMessage, type CoachMoment, type MomentFacts } from '../supabase/functions/_shared/coach-moments'

let ran = 0, failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}

const F: MomentFacts = {
  localHour: 19, awaitingFeel: false, plannedToday: true, loggedToday: false, missedYesterday: false,
  daysSinceAnyLog: 1, weekday: 6, weekSessionsDone: 5, weekSessionsPlanned: 6, blockJustEnded: false, beatTargetPending: false, name: 'Ashley',
}
const moment = (key: string, f: MomentFacts = F): CoachMoment => ({
  key: key as CoachMoment['key'],
  text: coachMessage(key, { name: f.name, weekDone: f.weekSessionsDone, weekPlanned: f.weekSessionsPlanned, mealsLogged: f.mealsAccountedToday ?? 0, finishedWhen: f.finishedWhen }),
  shortcut: null,
})
const NOT_LOGGED = moment('session_not_logged')
// The weekly review carries the week's numbers (5 of 6), as the streak line carried its count until 13 Nov 2026.
const REVIEW = moment('week_review')
const PROTEIN = moment('protein_short')

async function main() {
  console.log('\n1. The checks')
  const good = "Hey Ashley, today's session is still waiting. Even twenty minutes keeps the habit ticking over, and that's what builds you."
  check('a warm, short, true message passes as written', JSON.stringify(checkReminder(good, NOT_LOGGED, F)) === JSON.stringify({ ok: true, text: good }), checkReminder(good, NOT_LOGGED, F))
  check('...wrapping quotes are taken off', (checkReminder(`"${good}"`, NOT_LOGGED, F) as { text?: string }).text === good)
  const refused = (t: string, m = NOT_LOGGED, f = F) => { const r = checkReminder(t, m, f); return r.ok ? null : r.why }
  check('empty is refused', refused('   ') === 'empty')
  check('over 240 characters is refused', refused(`Hey Ashley, ${'go on, '.repeat(40)}`) === 'too long')
  check('more than three sentences is refused', refused('Hey Ashley. One. Two. Three.') === 'too many sentences')
  check('formatting, a list or a marker is refused',
    refused('Hey Ashley, **today** is the day.') === 'formatting or a list'
      && refused('Hey Ashley, two things:\n1. train\n2. eat') === 'formatting or a list'
      && refused('Hey Ashley, go train. [LESSON: deload]') === 'formatting or a list')
  // Her WhatsApp shape, widened 25 Nov 2026 to a greeting that fits the time ("Morning Ashley, ..."); no greeting at all is still refused.
  check('a message not opening with a greeting is refused (her WhatsApp shape)', refused('Ashley, your session is waiting.') === 'does not open with a greeting')
  check('a number the fixed sentence does not carry is refused (the coach never invents one)',
    /a number it was not given \(40\)/.test(refused("Hey Ashley, you're 40g short today.", PROTEIN) ?? ''), refused("Hey Ashley, you're 40g short today.", PROTEIN))
  // A CASE WHERE THE ALLOWANCE BINDS: the review carries 5 and 6, so those are allowed and 7 is not.
  check('...while the number it WAS given passes, and a different one does not',
    checkReminder("Hey Ashley, 5 of 6 sessions this week, lovely work. Anything you'd change for next week?", REVIEW, F).ok
      && refused("Hey Ashley, 7 of 6 sessions this week, lovely work. Anything you'd change for next week?", REVIEW) === 'a number it was not given (7)')
  check('a food named is refused: it never knows her allergies',
    refused('Hey Ashley, a handful of almonds would close the protein gap tonight.', PROTEIN) === 'names a food (almonds)'
      && refused('Hey Ashley, a Greek yoghurt before bed would close the gap.', PROTEIN) === 'names a food (yoghurt)'
      && refused('Hey Ashley, a shake tonight would do it.', PROTEIN) === 'names a food (shake)')
  check('...but "protein" itself is not a food name', checkReminder("Hey Ashley, you're behind on protein today. It's what rebuilds the muscle you train.", PROTEIN, F).ok)
  check('talk about being an AI is refused', refused("Hey Ashley, as an AI I can't train for you, but your session's waiting.") === 'talks about being an AI')
  check('more than one emoji is refused, one is fine',
    refused('Hey Ashley, session time 💪🔥') === 'more than one emoji' && checkReminder("Hey Ashley, session's waiting 💪", NOT_LOGGED, F).ok)
  check('claiming she trained when nothing is logged is refused',
    /wrong claim about her day \(trained_today\)/.test(refused('Hey Ashley, great session today, now get some rest.') ?? ''), refused('Hey Ashley, great session today, now get some rest.'))
  check('...and the wrong part of the day is refused',
    /wrong claim about her day \(part_of_day\)/.test(refused("Hey Ashley, it's morning, the perfect time to train.") ?? ''), refused("Hey Ashley, it's morning, the perfect time to train."))
  const feel = moment('session_feel', { ...F, loggedToday: true, finishedWhen: 'this evening' })
  check('...while asking about a session she DID log is fine',
    checkReminder('Hey Ashley, great session today! How did it feel?', feel, { ...F, loggedToday: true }).ok, checkReminder('Hey Ashley, great session today! How did it feel?', feel, { ...F, loggedToday: true }))
  check('part of day follows her hour', partOfDayFor(9) === 'morning' && partOfDayFor(14) === 'afternoon' && partOfDayFor(19) === 'evening')

  console.log('\n2. The fallback')
  const ok = await writeReminder(NOT_LOGGED, F, async () => good)
  check('a message that passes is the coach\'s', ok.by === 'coach' && ok.text === good, ok)
  const bad = await writeReminder(PROTEIN, F, async () => 'Hey Ashley, some almonds would sort it.')
  check('one that fails sends the fixed sentence, and says why', bad.by === 'fixed' && bad.text === PROTEIN.text && bad.why === 'names a food (almonds)', bad)
  const threw = await writeReminder(NOT_LOGGED, F, async () => { throw new Error('network') })
  check('a writer that throws sends the fixed sentence', threw.by === 'fixed' && threw.text === NOT_LOGGED.text, threw)
  const nothing = await writeReminder(NOT_LOGGED, F, async () => null)
  check('a writer that returns nothing sends the fixed sentence', nothing.by === 'fixed' && nothing.text === NOT_LOGGED.text && nothing.why === 'empty', nothing)
  const none = await writeReminder(NOT_LOGGED, F, null)
  check('no writer at all sends the fixed sentence', none.by === 'fixed' && none.text === NOT_LOGGED.text && none.why === 'no writer', none)

  console.log('\n3. The brief')
  const brief = reminderPrompt(PROTEIN, F)
  check('it opens with a greeting that fits the time, then her name', /Start with a greeting that fits the time of day \("Hey", "Evening"\), then "Ashley"/.test(brief), brief)
  check('...says what the moment is for, and never to name a food', /behind on their protein target/.test(brief) && /never name a food/i.test(brief))
  check('...asks for a short why and is told who the coach is (25 Nov 2026)', /one short why/.test(brief) && /sharp, upbeat, grounded/.test(brief))
  check('...says nothing is logged when nothing is, and the part of the day', /Nothing has been trained or logged today/.test(brief) && /It is evening for them/.test(brief))
  check('...and carries no number other than the fixed sentence\'s', ((brief.match(/\d+/g) ?? []).filter(n => !(PROTEIN.text.match(/\d+/g) ?? []).includes(n) && !['200'].includes(n))).length === 0, brief.match(/\d+/g))
  check('with no name, it asks for the greeting and no name (never "undefined" or "null")', (() => { const b = reminderPrompt(PROTEIN, { ...F, name: null }); return /Start with a greeting that fits the time of day \("Hey", "Evening"\), and keep/.test(b) && !/undefined|null/.test(b) })())

  console.log('\n4. The whole run: the chat and the phone get the same words')
  const NONE: LiveFacts = { activityDates: [], marks: {}, movedInto: [], unratedRecentSession: false, beatTargetOffered: false }
  const MWF: MomentFactsRow = { training_weekdays: ['Monday', 'Wednesday', 'Friday'], plan_ends_on: '2026-12-01' }
  const sub: PushSubscriptionRow = { id: 's1', user_id: 'u1', endpoint: 'https://push.example/s1', p256dh: 'k', auth: 'a', timezone: 'Europe/London' }
  const run = async (writer: ReachOutDeps['writeWithCoach']) => {
    const chat: string[] = [], pushed: string[] = [], prompts: string[] = []
    const deps: ReachOutDeps = {
      now: new Date('2026-09-23T18:30:00Z'), // a Wednesday, 19:30 in London
      listSubscriptions: async () => [sub],
      loadFactsRow: async () => MWF,
      loadSettings: async () => ({ settings: {}, name: 'Ashley' }),
      loadLive: async () => NONE,
      loadRecentSends: async () => [],
      send: async (_s, p) => { pushed.push(p.body); return 'ok' },
      insertChatMessage: async (_u, m) => { chat.push(m.content); return 'm1' },
      deleteChatMessage: async () => {},
      recordSent: async () => true,
      unrecordSent: async () => {},
      dropSubscription: async () => {},
      writeWithCoach: writer === undefined ? undefined : async p => { prompts.push(p); return writer(p) },
    }
    const report = await runReachOut(deps)
    return { chat, pushed, prompts, report }
  }
  const coachWords = "Hey Ashley, today's session is still waiting. Even twenty minutes keeps the habit ticking over."
  const a = await run(async () => coachWords)
  check('the coach was asked, once, for this moment', a.prompts.length === 1 && /still waiting/.test(a.prompts[0]), a.prompts)
  check('its words went into the chat AND to the phone, the same words', a.chat[0] === coachWords && a.pushed[0] === coachWords && a.report.sent === 1, a)
  const b = await run(async () => 'Hey Ashley, smash it today, a banana first!')
  const fixed = coachMessage('session_not_logged', { name: 'Ashley', mealsLogged: 0 })
  check('a refused message sends the fixed sentence to both, never the refused words', b.chat[0] === fixed && b.pushed[0] === fixed && !b.pushed.some(x => /banana/.test(x)), b)
  const c = await run(undefined)
  check('with no writer wired, the fixed sentence goes, as before', c.chat[0] === fixed && c.pushed[0] === fixed, c)

  console.log('\n5. The deployable function wires the real writer')
  const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const fn = strip(readFileSync('supabase/functions/coach-reach-out/index.ts', 'utf8'))
  const gem = strip(readFileSync('supabase/functions/_shared/gemini.ts', 'utf8'))
  check('the deps hand runReachOut the writer that says why there is no line', /writeWithCoach: \(prompt\) => coachMessageLine\(prompt\),/.test(fn) && /import \{ coachMessageLine \} from "\.\.\/_shared\/gemini\.ts"/.test(fn))
  {
    // THE REAL CALL, run with a fake Deno and a fake network: what it gives back, and that it never throws.
    let key: string | undefined = 'k'
    let body: Record<string, any> = {}
    let answer: () => Promise<unknown> = async () => ({})
    ;(globalThis as any).Deno = { env: { get: (n: string) => (n === 'GEMINI_KEY' ? key : undefined) } }
    const realFetch = globalThis.fetch
    const realLog = console.log
    globalThis.fetch = (async (_u: string, init: { body: string; signal: AbortSignal }) => { body = JSON.parse(init.body); return await answer() }) as unknown as typeof fetch
    const gemini = await import('../supabase/functions/_shared/gemini')
    const quiet = async <T,>(f: () => Promise<T>): Promise<T> => { console.log = () => {}; try { return await f() } finally { console.log = realLog } }
    const ok = (text: string, finishReason = 'STOP') => async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] }, finishReason }] }) })
    answer = ok('Hey there.')
    check('...a good answer is its words, with thinking off so it cannot spend the small budget thinking',
      (await quiet(() => gemini.coachShortLine('p'))) === 'Hey there.' && body.generationConfig?.thinkingConfig?.thinkingBudget === 0, body.generationConfig)
    key = undefined
    check('...no key: null, and it says so', (await gemini.coachShortLine('p')) === null && (await gemini.coachLine('p')).why === 'no_key')
    key = 'k'
    answer = async () => ({ ok: false, status: 429 })
    check('...a refused call gives null and its status', (await gemini.coachShortLine('p')) === null && (await gemini.coachLine('p')).why === 'http_429')
    answer = () => new Promise(() => {})
    globalThis.fetch = ((_u: string, init: { signal: AbortSignal }) => new Promise((_r, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch
    const began = Date.now()
    const slow = await gemini.coachLine('p', 20)
    check('...it stops waiting after the time it was given, and says it was slow', slow.why === 'timeout' && Date.now() - began < 5000, { slow, ms: Date.now() - began })
    globalThis.fetch = (async () => { throw new Error('offline') }) as unknown as typeof fetch
    check('...a network failure is never thrown', (await gemini.coachLine('p')).why === 'error' && (await gemini.coachShortLine('p')) === null)
    globalThis.fetch = (async () => await answer()) as unknown as typeof fetch
    answer = ok('')
    check('...an answer with no words is empty', (await quiet(() => gemini.coachLine('p'))).why === 'empty')
    answer = ok('Today is Push and you', 'MAX_TOKENS')
    const cut = await quiet(() => gemini.coachMessageLine('p'))
    check('...a message cut off is never sent half-said', cut.text === null && cut.why === 'cut_off', cut)
    globalThis.fetch = realFetch
    delete (globalThis as any).Deno
  }

  console.log('\n6. The chat opener, in the coach\'s words, checked the same way')
  const fixedQ = "Evening Ashley — yesterday's Push didn't happen, no drama. Run it today, mark it missed, or was it a rest day?"
  const q = 'Run it today, mark it missed, or was it a rest day?'
  const askQ = { fixed: fixedQ, question: q, partOfDay: 'evening' as const, trainedToday: false }
  const o1 = await writeOpener(askQ, async () => "Evening Ashley! Yesterday's Push slipped by, and that's fine. Run it today, mark it missed, or was it a rest day?")
  check('a warm rewrite that ends on the buttons\' question is the coach\'s', o1.by === 'coach', o1)
  const o2 = await writeOpener(askQ, async () => "Evening Ashley! Yesterday's Push slipped by. Want to do it today?")
  check('...one that changes the question its buttons answer is refused: the fixed opener', o2.by === 'fixed' && o2.text === fixedQ && o2.why === 'does not end on the question its buttons answer', o2)
  const o3 = await writeOpener({ ...askQ, question: null, fixed: "Evening Ashley — how's the evening going?" }, async () => 'Evening Ashley! How was your day?')
  check('an opener with no buttons may end on its own question', o3.by === 'coach', o3)
  const o4 = await writeOpener(askQ, async () => "Evening Ashley! 3 sessions this week, nice. Run it today, mark it missed, or was it a rest day?")
  check('...and is held to the same rules: no number the app did not give', o4.by === 'fixed' && /a number it was not given/.test(o4.why ?? ''), o4)
  const o5 = await writeOpener({ ...askQ, question: null, fixed: "Evening Ashley — how's the evening going?" }, async () => "Evening Ashley, great session today! How's the evening going?")
  check('...and no wrong claim about her day', o5.by === 'fixed' && /trained_today/.test(o5.why ?? ''), o5)
  const p = openerPrompt(askQ)
  check('the brief carries the app\'s opener, the question word for word, and "add no facts"',
    p.includes(fixedQ) && p.includes(`End with exactly this question, word for word: "${q}"`) && /Keep every fact exactly as given and add none/.test(p))

  console.log('\n7. The coach\'s server and the chat, wired')
  const chatFn = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
  check('the coach\'s server answers an opener request with the checked words, or null',
    /if \(body\?\.mode === "opener"\)/.test(chatFn) && /await writeOpener\(\{[\s\S]{0,500}\}, \(prompt\) => coachMessageLine\(prompt, 4000\)\)/.test(chatFn)
      && /JSON\.stringify\(\{ opener: written\?\.by === "coach" \? written\.text : null, \.\.\.\(written \? writtenDetail\(written\)/.test(chatFn))
  check('...after the spending cap, like every other request', chatFn.indexOf('const cap = await checkSpendCap(') > 0 && chatFn.indexOf('const cap = await checkSpendCap(') < chatFn.indexOf('if (body?.mode === "opener")'))
  const chatUi = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  check('the chat asks with the fixed opener and the buttons\' question, and waits a few seconds at most',
    /askCoachOpener\(content, chips \? openerQuestion\(content\) : null, !!chips\)/.test(chatUi)
      && /setTimeout\(\(\) => \{ controller\.abort\(\); done\(fixedBecause\('timeout'\)\) \}, OPENER_COACH_WAIT_MS\)/.test(chatUi) && /await Promise\.race\(\[ask, late\]\)/.test(chatUi) && /const OPENER_COACH_WAIT_MS = 4500\b/.test(chatUi))
  check('...an opener with buttons and no question is never handed to the coach', /if \(needsQuestion && !question\) return fixedBecause\(/.test(chatUi))
  check('...and it shows the coach\'s words only while the chat is untouched, else keeps what is there',
    /prev\.length === 1 && prev\[0\]\.role === 'assistant' && prev\[0\]\.content === seededGreetingRef\.current\s*\?\s*\[\{ role: 'assistant', content: coach \?\? content/.test(chatUi))

  console.log('\n8. A message about a fact: the coach\'s words, held to it (his brief of 22 Dec 2026)')
  {
    const on = (name: string, more: Partial<MomentAsk> = {}): MomentAsk => { const x = SAMPLES.find(y => y.name === name); if (!x) throw new Error(`no example "${name}"`); return { finding: x.f, today: x.today, partOfDay: 'evening', trainedToday: x.f.id === 'before_session' ? false : null, name: 'Sam', ...more } }
    const why = (name: string, line: string) => { const r = checkMoment(line, on(name)); return r.ok ? null : r.why }
    const good: [string, string][] = [
      ['short set, short rest', 'That last bench set dropped to 5, three off the 8. You went again after about 90 seconds. Give it the full 2 minutes next time and it should be there.'],
      ['short set, short rest', 'Evening Sam. Bench fell to 5 on the last set, and it came about 90 seconds after the one before. Rest the full two minutes before it next time.'],
      ['short set, full rest', 'Last bench set came in at 5, three short of 8. We stay at 80kg next time and win those reps back.'],
      ['short set, full rest', "5 on that last bench set, 3 under where you wanted it. Same 80kg next time, and let's get all of them to 8."],
      ['short set, down a step', 'Bench dipped to 4 on the last set. We go to 77.5kg next time: 8 on every set and we build from there.'],
      ['short set, per hand', 'Your last shoulder press set was 6, two short. We keep 24kg per hand next time: 8 on every set.'],
      ['all at the top, answered', 'Every bench set hit 8. 82.5kg on the bar next time.'],
      ['short set, bodyweight', 'Chin-ups dropped to 3 on the last set, three short of 6. Same again next time, and go after 6 on each one.'],
      ['all at the top, answered', "Every bench set got to 8, Sam. That's solid work on bench. 82.5kg next time."],
      ['all at the top, not answered', '8 on every bench set. If that last one felt comfortable, we go to 82.5kg next time. How did it feel?'],
      ['a heaviest', '82.5kg for 8 on bench, your heaviest yet. Same weight next time, and aim for 8 on every set.'],
      ['before: the same weight', 'Push tomorrow. You got 8, 8 and 7 at 80kg on bench last time, so get 8 on all three and the weight goes up.'],
      ['before: a step up, today', 'Push today, and bench moves up to 82.5kg. Last time was three sets of 8 at 80kg, so go for 6 to 8 a set.'],
      ['before: a lighter week', 'Push tomorrow, your lighter week. Bench is 57.5kg after 82.5kg last time. Keep it easy, that is the whole idea.'],
      ['before: pregnant', 'Full Body today. Goblet squats at 16kg again, 8 to 10 a set, and keep it comfortable.'],
      ['stuck, a step down', "Squats have sat at 100kg for four sessions. A session or two at 97.5kg gets the reps back before we go again. Want it at 97.5kg?"],
      ['stuck, add a rep', 'Four sessions at 100kg on squats now. Every set to 6 reps moves it up. Can you find one more rep on each set next time?'],
      ['stuck, how it felt', "Bench has been 80kg for three sessions. If it's felt easy, tell me and we start about 10% heavier next time. How has it felt?"],
      ['a class the day before', 'Muay Thai yesterday and squats today, so the legs may be tired. Keep the squats, and want me to trim the extras?'],
      ['two short nights', "Two short nights running. Keep the squats, drop the extras if you're flat. Want the shortest version today?"],
      ['too hard three times', "Three lifts marked too hard this week. That's a lot to carry. Want the next session lighter?"],
      ['the week, a best and a lift nearly there', "Three of four sessions this week and a new best, 100kg for 5 on squats. One more rep on your cable row moves it up: get 10 on every set."],
      ['a block done, heavier', 'Squats went from 80kg to 87.5kg this block. The new one is sets of 4 to 6, and it starts at 90kg.'],
      ['yesterday not logged', "Sunday's Push isn't logged. If you did it, tell me and I'll set your next weights from it. If not, want to move it?"],
      ['protein low', 'Protein has been under target on the last three days you logged. An evening snack with some protein in it closes most of that. Want one added?'],
    ]
    const wrongly = good.flatMap(([n, line]) => { const w = why(n, line); return w ? [`${n}: ${w}: ${line}`] : [] })
    check(`${good.length} good lines of a coach's pass`, wrongly.length === 0, wrongly)

    const R = 'Your last bench set fell to 5, three short. We stay at 80kg next time.'
    check('the line the refusals are built on is itself fine', why('short set, full rest', R) === null, why('short set, full rest', R))
    const refused: [string, string, RegExp][] = [
      // Numbers.
      ['short set, full rest', 'Your last bench set fell to 6, three short. We stay at 80kg next time.', /not given \(6\)/],
      ['short set, full rest', 'Your last bench set fell to 5, four short. We stay at 80kg next time.', /not given \(4\)/],
      ['all at the top, answered', 'Every bench set hit 8. We go to 82kg next time.', /not given \(82\)/],
      ['all at the top, answered', 'Every bench set hit 8. We go to 8kg next time, 82.5 reps.', /wrong thing/],
      ['before: a step up, today', 'Push today. Bench goes up to 80kg from 82.5 reps. Go for 6 to 8 a set.', /wrong thing/],
      ['short set, full rest', 'Your last bench set fell away at the end. We stay at the same weight next time.', /leaves out the fact/],
      ['too hard three times', 'You have marked a lift too hard a few times in the last week. Want the next session lighter?', /leaves out the fact/],
      ['all at the top, answered', 'Bench hit 8kg on every set. We go to 82.5kg next time.', /wrong thing/],
      // What it is about, and the one thing to do.
      ['short set, full rest', 'That last set fell to 5, three short. We stay at 80kg next time.', /what it is about/],
      ['short set, short rest', 'Your last bench set fell to 5, three short of 8, about 90 of them.', /one thing to do/],
      ['short set, full rest', 'Your last bench set fell to 5, three short of 8 at 80kg.', /one thing to do/],
      ['all at the top, answered', 'Every bench set hit 8. Lovely stuff from you.', /one thing to do/],
      ['stuck, a step down', 'You have been at 100kg on squats for four sessions. Want a change?', /one thing to do/],
      // Form and technique.
      ['short set, full rest', `${R} Keep your elbows tucked.`, /form/],
      ['short set, full rest', `${R} Watch your technique on it.`, /form/],
      ['short set, full rest', `${R} Brace hard this time.`, /form/],
      ['before: the same weight', 'Push tomorrow. 8, 8 and 7 at 80kg on bench last time. Get 8 on all three with a full range of motion.', /form/],
      ['before: the same weight', 'Push tomorrow. 8, 8 and 7 at 80kg on bench last time. Get 8 on all three, slower reps this time.', /form/],
      // Illness.
      ['raised resting heart rate', 'Your heart rate has been 7 above your usual 54 for three mornings. You may be coming down with an illness. Want the shortest version?', /illness/],
      ['raised resting heart rate', 'Your heart rate has been 7 above 54 for three mornings, so you could be overtrained. Want the shortest version?', /illness/],
      ['two short nights', 'Two short nights, and stress does that. Want the shortest version?', /illness/],
      ['too hard three times', 'Three lifts too hard this week, which is how injuries start. Want the next session lighter?', /illness/],
      // Blame.
      ['short set, full rest', 'You only got 5 on your last bench set, three short. We stay at 80kg next time.', /blames/],
      ['yesterday not logged', "You missed Push on Sunday. If you did it, tell me. If not, shall we move it?", /blames/],
      ['yesterday not logged', "Sunday's Push got skipped. Shall we move it?", /blames/],
      ['the week, nothing but on plan', 'Four sessions this week, so no excuses: you are two reps off on squats. Get 6 on every set.', /blames/],
      ['short set, full rest', 'Bench failed at 5, three short. We stay at 80kg next time.', /blames/],
      ['short set, full rest', 'You should have had 8 on bench but got 5. We stay at 80kg next time.', /blames/],
      // A cause or a method of its own.
      ['short set, full rest', 'Your last bench set fell to 5, three short. We stay at 80kg next time, and rest longer before it.', /cause/],
      ['short set, full rest', 'Your last bench set fell to 5, three short, because you were tired. We stay at 80kg next time.', /cause/],
      ['short set, full rest', 'Your last bench set fell to 5, three short. Sleep well and we stay at 80kg next time.', /cause/],
      ['short set, full rest', 'Your last bench set fell to 5, three short. We stay at 80kg next time, so eat a bit more before it.', /cause/],
      ['stuck, add a rep', "Four sessions at 100kg on squats, a real plateau. Get every set to 6 reps. Can you find one more rep next time?", /physiology/],
      ['stuck, add a rep', 'Four sessions at 100kg on squats. Try a drop set to get to 6 reps. Can you find one more rep next time?', /method/],
      ['stuck, a step down', 'Four sessions at 100kg on squats. Want a 97.5kg back-off set after them?', /method/],
      ['short set, full rest', 'Your last bench set fell to 5, three short. We stay at 80kg, about 75% of your max.', /not given|method/],
      // Food, as before.
      ['protein low', 'Protein was under target on the last three days you logged. A Greek yoghurt in the evening closes it. Want one added?', /food/],
      // The weight the wrong way.
      ['short set, full rest', "Bench fell to 5, three short. We stay at 80kg, then we'll go up.", /wrong way|promises/],
      ['short set, full rest', 'Bench fell to 5, three short. Keep 80kg or go a little heavier next time.', /wrong way/],
      ['all at the top, answered', 'Every bench set hit 8. We go to 82.5kg next time, or back off if you like.', /wrong way/],
      ['before: pregnant', 'Full Body today. Goblet squats at 16kg, 8 to 10 a set, comfortable, and add some weight if you can.', /wrong way/],
      // Questions.
      ['short set, full rest', `${R} Sound good?`, /asks something/],
      ['before: the same weight', 'Push tomorrow, after 8, 8 and 7 at 80kg on bench. Get 8 on all three. Ready for it?', /asks something/],
      ['stuck, a step down', 'Squats at 100kg for four sessions. Tired of it? Want it at 97.5kg?', /more than one|cause/],
      ['stuck, a step down', 'Squats at 100kg for four sessions. 97.5kg would get the reps back.', /does not end on the question/],
      // Praise, the day, shape.
      ['short set, full rest', 'Great work on bench. The last set was 5, three short. We stay at 80kg next time.', /praise/],
      ['before: a step up, today', 'Push today, great session today by the way. Bench is 82.5kg, up from 80kg: go for 6 to 8 a set.', /wrong claim|praise/],
      ['short set, full rest', `Morning Sam! ${R}`, /wrong claim/],
      ['short set, full rest', `${R} And one more. And another.`, /too many sentences/],
      ['short set, full rest', 'Your last squat set fell to 5 on bench, three short. We stay at 80kg next time.', /does not hold \(squat\)/],
    ]
    const through = refused.flatMap(([n, line, re]) => { const w = why(n, line); return w && re.test(w) ? [] : [`${n}: ${w}: ${line}`] })
    check(`${refused.length} lines a coach here may not send are refused, each for its own reason`, through.length === 0, through)
    check('a finding with no fact is never written about', (await writeMoment({ ...on('short set, full rest'), finding: { id: 'short_set', data: {} } }, async () => R)) === null && momentBrief({ ...on('short set, full rest'), finding: { id: 'short_set', data: {} } }) === null && !checkMoment(R, { ...on('short set, full rest'), finding: { id: 'short_set', data: {} } }).ok)

    const a = on('short set, full rest'), own = coachSays(a.finding, { today: a.today })!
    const passed = await writeMoment(a, async () => R)
    check('words that pass are the coach\'s', passed?.by === 'coach' && passed.text === R, passed)
    const fell = await writeMoment(a, async () => `${R} Keep your elbows tucked.`)
    check('words that do not: the app\'s sentence, which carries the same fact, and why', fell?.by === 'fixed' && fell.text === own && /5.*80kg/.test(fell.text) && /form/.test(fell.why ?? ''), fell)
    const gone = await Promise.all([writeMoment(a, async () => { throw new Error('down') }), writeMoment(a, async () => ({ text: null, why: 'timeout' })), writeMoment(a, null)])
    check('a writer that throws, is slow or is not there: the same sentence, each with its reason', gone.every(g => g?.text === own && g.by === 'fixed') && gone.map(g => g?.why).join() === 'error,timeout,no writer', gone)
    let asked = 0
    const lapse = await writeMoment({ ...a, finding: { id: 'comeback' } }, async () => { asked++; return 'x' })
    check('the comeback goes as written, and nobody is asked to reword it', lapse?.by === 'fixed' && asked === 0 && !!lapse.text)
    const brief = momentBrief(on('stuck, a step down'))!
    check('the brief gives the three parts, the buttons and the rules', /WHAT YOU NOTICED: You've been at 100kg on squats for four sessions\./.test(brief) && /WHAT IT MEANS: Dropping to 97\.5kg/.test(brief) && /THE ONE THING TO DO: Want it at 97\.5kg\?/.test(brief) && /"Drop it to 97\.5kg" \/ "Keep it as it is"/.test(brief) && /never blame them/.test(brief) && /Never comment on form or technique/.test(brief))
    check('...a note that asks nothing is told to ask nothing, and a greeting is a choice', /no question at all/.test(momentBrief(a)!) && /A greeting is optional/.test(momentBrief(a)!))
    const strange = SAMPLES.filter(x => { const b = momentBrief({ finding: x.f, today: x.today, partOfDay: null, trainedToday: null }); const nums = new Set(coachSays(x.f, { today: x.today })!.match(/\d+(?:\.\d+)?/g) ?? []); return !b || /undefined|null/.test(b) || (b.match(/\d+(?:\.\d+)?/g) ?? []).some(n => n !== '220' && !nums.has(n)) }).map(x => x.name)
    check('no brief holds a number its fact does not', strange.length === 0, strange)
  }

  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.log(`reminder writer: ${failures} check(s) failed`); process.exit(1) }
  console.log('reminder writer: all checks passed')
}
main()
