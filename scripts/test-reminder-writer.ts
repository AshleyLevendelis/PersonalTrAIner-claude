/**
 * test:reminder-writer — THE COACH WRITES THE MESSAGE; THE APP CHECKS IT.
 *
 * Ashley's ruling, 6 Nov 2026, "Coach writes, app checks": reminders are written
 * fresh by the coach from her real day; the app checks them and sends a warm
 * the app's own sentence when they fail (supabase/functions/_shared/reminder-writer.ts).
 *
 *   1. The checks: one good message passes; each way of being wrong is refused,
 *      and the near-misses that are fine are not.
 *      (What goes when they fail, the brief and the whole run: writeMoment and momentBrief in 8, and test:reach-out.)
 *   5. The deployable function wires the real writer: key from the environment,
 *      a timeout, thinking off, null on any failure.
 */
import { momentBrief, checkMoment, writeMoment, type MomentAsk } from '../supabase/functions/_shared/reminder-writer'
import { coachSays } from '../src/lib/coach-says'
import { SAMPLES } from './coach-says-samples'
import { readFileSync } from 'node:fs'
import { checkCoachLine, writeOpener, openerPrompt, type LineRules } from '../supabase/functions/_shared/reminder-writer'

let ran = 0, failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}

// The line checks every written message and opener passes (checkCoachLine), on a plain sentence the app might send.
const NOT_LOGGED: LineRules = { fixed: "Today's session is still waiting. Even a short one keeps you moving forward. Got twenty minutes?", partOfDay: 'evening', trainedToday: false }
const REVIEW: LineRules = { fixed: '5 of 6 sessions done this week. Want to change anything for next week?', partOfDay: 'evening', trainedToday: false, win: ['week', 'session'] }
const PROTEIN: LineRules = { fixed: "You're behind on protein today. Want to close the gap this evening?", partOfDay: 'evening', trainedToday: false }

async function main() {
  console.log('\n1. The checks')
  const good = "Today's session is still waiting. Even twenty minutes keeps the habit ticking over, and that's what builds you."
  check('a warm, short, true message passes as written', JSON.stringify(checkCoachLine(good, NOT_LOGGED)) === JSON.stringify({ ok: true, text: good }), checkCoachLine(good, NOT_LOGGED))
  check('...wrapping quotes are taken off', (checkCoachLine(`"${good}"`, NOT_LOGGED) as { text?: string }).text === good)
  const refused = (t: string, rules = NOT_LOGGED) => { const r = checkCoachLine(t, rules); return r.ok ? null : r.why }
  check('empty is refused', refused('   ') === 'empty')
  check('over 240 characters is refused', refused(`Right, ${'go on, '.repeat(40)}`) === 'too long')
  check('more than three sentences is refused', refused('One. Two. Three. Four.') === 'too many sentences')
  check('formatting, a list or a marker is refused',
    refused('**Today** is the day.') === 'formatting or a list'
      && refused('Two things:\n1. train\n2. eat') === 'formatting or a list'
      && refused('Go train. [LESSON: deload]') === 'formatting or a list')
  check('a number the fixed sentence does not carry is refused (the coach never invents one)',
    /a number it was not given \(40\)/.test(refused("You're 40g short today.", PROTEIN) ?? ''), refused("You're 40g short today.", PROTEIN))
  check('...while the number it WAS given passes, and a different one does not',
    checkCoachLine("5 of 6 sessions this week, lovely work. Anything you'd change for next week?", REVIEW).ok
      && refused("7 of 6 sessions this week, lovely work. Anything you'd change for next week?", REVIEW) === 'a number it was not given (7)')
  check('a food named is refused: it never knows her allergies',
    refused('A handful of almonds would close the protein gap tonight.', PROTEIN) === 'names a food (almonds)'
      && refused('A Greek yoghurt before bed would close the gap.', PROTEIN) === 'names a food (yoghurt)'
      && refused('A shake tonight would do it.', PROTEIN) === 'names a food (shake)')
  check('...but "protein" itself is not a food name', checkCoachLine("You're behind on protein today. It's what rebuilds the muscle you train.", PROTEIN).ok)
  check('talk about being an AI is refused', refused("As an AI I can't train for you, but your session's waiting.") === 'talks about being an AI')
  check('more than one emoji is refused, one is fine', refused('Session time 💪🔥') === 'more than one emoji' && checkCoachLine("Session's waiting 💪", NOT_LOGGED).ok)
  check('claiming she trained when nothing is logged is refused',
    /wrong claim about her day \(trained_today\)/.test(refused('Great session today, now get some rest.') ?? ''), refused('Great session today, now get some rest.'))
  check('...and the wrong part of the day is refused',
    /wrong claim about her day \(part_of_day\)/.test(refused("It's morning, the perfect time to train.") ?? ''), refused("It's morning, the perfect time to train."))
  check('...while asking about a session she DID log is fine', checkCoachLine('Great session today! How did it feel?', { fixed: 'How did the session feel?', partOfDay: 'evening', trainedToday: true, win: ['session'] }).ok)
  check('a line with buttons must end on a question', refused('Session is waiting.', { ...NOT_LOGGED, mustEndQuestion: true }) !== null && checkCoachLine('Session is waiting. Got twenty minutes?', { ...NOT_LOGGED, mustEndQuestion: true }).ok)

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
  check('the chat asks with the fact, and waits a few seconds at most',
    /body: JSON\.stringify\(\{ mode: 'moment', moment: \{ finding, \.\.\.on, name:/.test(chatUi)
      && /setTimeout\(\(\) => \{ controller\.abort\(\); done\(fixed\('timeout'\)\) \}, OPENER_COACH_WAIT_MS\)/.test(chatUi) && /await Promise\.race\(\[ask, late\]\)/.test(chatUi) && /const OPENER_COACH_WAIT_MS = 4500\b/.test(chatUi))
  check('...and the coach\'s server answers it with the checked words, or none',
    /if \(body\?\.mode === "moment"\)/.test(chatFn) && /await writeMoment\(\{[\s\S]{0,600}\}, \(prompt\) => coachMessageLine\(prompt, 4000\)\)/.test(chatFn) && chatFn.indexOf('const cap = await checkSpendCap(') < chatFn.indexOf('if (body?.mode === "moment")'))
  check('...and only the coach\'s own words are used: anything else is the fact\'s sentence', /if \(data\?\.by === 'coach' && typeof data\.text === 'string' && data\.text\.trim\(\)\) return/.test(chatUi))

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
      ['too hard three times', "Two sessions marked too hard this week, bench and chin-ups in them. That's a lot to carry. Want the next session lighter?"],
      ['the week, a best and a lift nearly there', "Three of four sessions this week and a new best, 100kg for 5 on squats. One more rep on your cable row moves it up: get 10 on every set."],
      ['a block done, heavier', 'Squats went from 80kg to 87.5kg this block. The new one is sets of 4 to 6, and it starts at 90kg.'],
      ['yesterday not logged', "Sunday's Push isn't logged. If you did it, tell me and I'll set your next weights from it. If not, want to move it?"],
      ['protein low', 'Protein has been under target on the last three days you logged. An evening snack with some protein in it closes most of that. Want one added?'],
      ['every set at the top, held back', "Every bench set hit 10. It's 42.5kg next time, and keep the effort comfortable."],
      ['a best, held back', "42.5kg for 9 on bench, your heaviest yet. 42.5kg again next time, and keep it comfortable."],
      ['short set, held back', "Your last bench set came in at 5, three short of 8. We stay at 40kg next time, and don't push it."],
      ['the plan over, most of it not done', 'Your 16-week plan has come to its end. The next one opens with a week that finds your weights again. Shall I set it up?'],
      ["...where last week's is not in the log", 'Walk-run tomorrow: 6 rounds of 2 minutes running and 90 seconds walking, a step up from 90 seconds on your plan. Keep it slow enough to talk.'],
      ['a walk-run with longer running stretches', 'Walk-run tomorrow: 6 rounds of 2 minutes running and 90 seconds walking, up from 90 seconds last week. Keep it slow enough to talk.'],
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
      ['too hard three times', 'Two sessions with bench and chin-ups too hard this week, which is how injuries start. Want the next session lighter?', /illness/],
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
      // What the app's own sentence no longer says, since the fact does not hold it (24 Dec 2026).
      ['every set at the top, held back', "Every bench set hit 10. It's 42.5kg next time, so beat that while it feels comfortable.", /held back/],
      ['a best, held back', "42.5kg for 9 on bench, your heaviest yet. 42.5kg again next time, and find one more rep.", /held back/],
      ['short set, held back', 'Your last bench set came in at 5, three short of 8. We stay at 40kg next time, so push that last set.', /held back/],
      ['before: pregnant', 'Full Body today. Goblet squats at 16kg, 8 to 10 a set, comfortable, and an extra rep if you have it.', /held back/],
      ['the plan over, most of it not done', "You've finished your 16-week plan. The next one starts with a week that finds your weights again. Shall I set it up?", /plan was done/],
      ['the plan over, most of it not done', "That's all 16 weeks. The next plan starts with a week that finds your weights again. Shall I set it up?", /plan was done/],
      ["...where last week's is not in the log", 'Walk-run tomorrow: 6 rounds of 2 minutes running and 90 seconds walking, up from 90 seconds last week. Keep it slow enough to talk.', /log does not hold/],
      ["...where last week's walk-run is not in the log", 'Your first run with no walking is tomorrow: 19 minutes, and you ran 7 minutes at a time before it. Start slow enough to talk.', /log does not hold/],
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
