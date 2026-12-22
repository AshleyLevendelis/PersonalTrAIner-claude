// ---------------------------------------------------------------------------
// HOW A LIFT FELT, AND WHAT TODAY'S WEIGHT DOES WITH IT.
//
// Ashley, 11 Nov 2026: "If it prescribed a weight and I complete it and find it
// too easy and have lots left on reserve, will it ramp up accordingly or will
// it take many weeks to get to a weight that the user actually finds
// challenging and beneficial." Measured: 12 sessions from 40 kg to a true
// 70 kg. His ruling, from three options: "One tap per lift".
//
// Two things are held here.
//   1. THE RULE (progression-engine's getDoubleProgressionRecommendation),
//      asked through the real store over a fake database that HONOURS the
//      filters it is given: the rule reads the session before the last one,
//      and a fake that hands back the same rows whatever was asked could not
//      see that.
//   2. TODAY'S WEIGHT AGAINST THE PLAN'S WEEK (cardLoadFor): a deload stays a
//      deload, the session after one does not start from the deload's weight,
//      and a session done as written follows the plan.
//
// A gate has exactly one exit, at the bottom.
// ---------------------------------------------------------------------------

import { readFileSync } from 'fs'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else {
    failures++
    console.error(`  FAIL: ${name}${detail === '' ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`)
  }
}

// --- a database that answers the question it was asked ----------------------
type Row = Record<string, unknown> & { exercise_id: string; completed_at: string; is_warmup: boolean }
let rows: Row[] = []
const asked: { eq: Record<string, unknown>; lt: Record<string, unknown> }[] = []
function fakeFrom() {
  const q = { eq: {} as Record<string, unknown>, lt: {} as Record<string, unknown> }
  const api: Record<string, unknown> = {
    select: () => api,
    eq: (col: string, v: unknown) => { q.eq[col] = v; return api },
    lt: (col: string, v: unknown) => { q.lt[col] = v; return api },
    gt: () => api,
    order: () => api,
    limit: () => {
      asked.push(q)
      const out = rows
        .filter(r => Object.entries(q.eq).every(([c, v]) => r[c] === v))
        .filter(r => Object.entries(q.lt).every(([c, v]) => String(r[c]) < String(v)))
        .sort((a, b) => (a.completed_at < b.completed_at ? 1 : -1))
      return Promise.resolve({ data: out, error: null })
    },
  }
  return api
}
const { setSupabaseClient } = await import('../src/lib/supabase')
setSupabaseClient({ from: fakeFrom } as never)
const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v) },
  removeItem: (k: string) => { store.delete(k) },
  clear: () => store.clear(), key: () => null, length: 0,
} as Storage

const { getDoubleProgressionRecommendation, cardLoadFor, sessionEffort, findWeightStartKg } = await import('../src/lib/progression-engine')
const { EFFORT_RPE, effortFromRpe } = await import('../src/lib/lift-effort')
const { EFFORT_ASK, effortLabel, effortLine } = await import('../src/lib/coach-voice')
const { DELOAD_LOAD_FRACTION } = await import('../src/lib/load-prescription')
const { getExerciseEntry, getExerciseId } = await import('../src/lib/exercise-db')
type Effort = 'easy' | 'right' | 'hard'

const BENCH = 'Barbell Bench Press'
/** One session of the bench on a date: sets as [kg, reps], and how it felt (kept on the LAST set, where the tap puts it). */
const session = (date: string, sets: [number, number][], felt?: Effort | null, lift = { id: 'barbell-bench-press', name: BENCH }): Row[] =>
  sets.map(([kg, reps], i) => ({
    id: `${date}-${lift.id}-${i}`, session_id: `s-${date}`, user_id: 'p1',
    exercise_id: lift.id, exercise_name: lift.name,
    set_number: i + 1, weight_kg: kg, reps_completed: reps, is_bodyweight: false,
    is_warmup: false, drop_index: 0, completed_at: `${date}T10:00:00.000Z`,
    rpe: felt && i === sets.length - 1 ? EFFORT_RPE[felt] : null,
  }))
const TODAY = '2026-09-30'
// Who is lifting (lifter-context.ts): a lifter whose level is not known never catches up (the lead's review S1), so the
// fixtures name an intermediate with nothing flagged.
const CTX = { repRangeLow: 8, prescribedSets: 3, experience: 'intermediate', flaggedJoints: [] as string[] }
const ask = async (...sessions: Row[][]) => {
  rows = sessions.flat()
  return getDoubleProgressionRecommendation('p1', BENCH, TODAY, 10, CTX)
}
const ticked = (kg: number): [number, number][] => [[kg, 8], [kg, 8], [kg, 8]]
const topped = (kg: number): [number, number][] => [[kg, 10], [kg, 10], [kg, 10]]

console.log('\n[1] The three answers and the number each is kept as')
check('1a. each answer reads back as itself', (['easy', 'right', 'hard'] as const).every(e => effortFromRpe(EFFORT_RPE[e]) === e), EFFORT_RPE)
check('1b. six or under is too easy, nine and a half or over is too hard, between is about right',
  effortFromRpe(6) === 'easy' && effortFromRpe(6.5) === 'right' && effortFromRpe(9) === 'right' && effortFromRpe(9.5) === 'hard')
check('1c. no effort is no answer, never "about right"', effortFromRpe(null) === null && effortFromRpe(undefined) === null && effortFromRpe(NaN) === null)
check('1d. the answer is read off the LAST working set', sessionEffort(session('2026-09-20', ticked(40), 'easy') as never) === 'easy')
{
  const early = session('2026-09-20', ticked(40))
  early[0].rpe = 5
  check('1e. ...so an effort on SET 1 only (the testing week\'s "How was set 1?") is not the lift\'s answer', sessionEffort(early as never) === null)
  // A SET ADDED AFTER FINISH (the simulator's F7): the answer sits on set 3 and set 4 carries none. The answer stands.
  const afterFinish = [...session('2026-09-20', ticked(40), 'easy'), { ...session('2026-09-20', ticked(40))[0], set_number: 4, rpe: null }]
  check('1e2. a set added after Finish does not erase "Too easy" on the set before it', sessionEffort(afterFinish as never) === 'easy', afterFinish.map(s => [s.set_number, s.rpe]))
}
check('1f. the three buttons are his words', effortLabel('easy') === 'Too easy' && effortLabel('right') === 'About right' && effortLabel('hard') === 'Too hard')

console.log('\n[2] With no answer, the rule is what it was')
{
  const held = await ask(session('2026-09-23', ticked(40)))
  check('2a. ticked through at the bottom of the range: held', held?.weightKg === 40 && held.didProgress === false && !held.findWeight, held)
  const up = await ask(session('2026-09-23', topped(40)))
  check('2b. the top of the range on every set: one step', up?.weightKg === 42.5 && up.didProgress === true, up)
  check('2c. the session it read is named', held?.lastDate === '2026-09-23', held?.lastDate)
}

console.log('\n[3] Too easy: the next session starts heavier and finds the weight')
{
  const easy = await ask(session('2026-09-23', ticked(40), 'easy'))
  check('3a. it is a find-your-weight session', easy?.findWeight === true && easy.effort === 'easy', easy)
  check('3b. it starts about 10% up, on a loadable weight (40 kg: 45 kg)', easy?.weightKg === 45, easy?.weightKg)
  check('3c. ...and more than the one step a typed top-of-range session earns', (easy?.weightKg ?? 0) > 42.5)
  check('3d. the heavier the lift, the bigger the first jump (100 kg: 110 kg)', findWeightStartKg(100, BENCH) === 110, findWeightStartKg(100, BENCH))
  check('3e. never less than one real step (a 6 kg dumbbell goes to 8: 10% of it is not a weight anyone can load)',
    !!getExerciseEntry('Dumbbell Curls') && findWeightStartKg(6, 'Dumbbell Curls') === 8, findWeightStartKg(6, 'Dumbbell Curls'))
  const easyButShort = await ask(session('2026-09-23', [[40, 8], [40, 8], [40, 6]], 'easy'))
  check('3f. "too easy" on a session that fell short of the range does not search: it holds', easyButShort?.weightKg === 40 && !easyButShort.findWeight, easyButShort)
}

console.log('\n[4] Too hard, or short of the range: hold, and down a step when it happens twice running')
{
  const hardAtTop = await ask(session('2026-09-23', topped(40), 'hard'))
  check('4a. too hard holds, even with the top of the range on every set', hardAtTop?.weightKg === 40 && hardAtTop.didProgress === false, hardAtTop)
  const twice = await ask(session('2026-09-16', ticked(40), 'hard'), session('2026-09-23', ticked(40), 'hard'))
  check('4b. too hard two sessions running at one weight: down one step', twice?.weightKg === 37.5, twice)
  const afterAStep = await ask(session('2026-09-16', ticked(37.5), 'hard'), session('2026-09-23', ticked(40), 'hard'))
  check('4c. ...but not when the weight had just gone up: that is one hard session at this weight', afterAStep?.weightKg === 40, afterAStep)
  const short = await ask(session('2026-09-23', [[40, 8], [40, 7], [40, 6]]))
  check('4d. a set under the bottom of the range holds, with no answer given', short?.weightKg === 40 && short.fellShort === true, short)
  const shortTwice = await ask(session('2026-09-16', [[40, 7], [40, 7], [40, 6]]), session('2026-09-23', [[40, 8], [40, 7], [40, 6]]))
  check('4e. short two sessions running: down one step', shortTwice?.weightKg === 37.5, shortTwice)
  const bar = await ask(session('2026-09-16', ticked(20), 'hard'), session('2026-09-23', ticked(20), 'hard'))
  check('4f. never under the empty bar', bar?.weightKg === 20, bar)
}

console.log('\n[5] About right: a step after two sessions running, so ticking alone still progresses')
{
  const once = await ask(session('2026-09-23', ticked(40), 'right'))
  check('5a. about right once: held', once?.weightKg === 40 && once.effort === 'right', once)
  const twice = await ask(session('2026-09-16', ticked(40), 'right'), session('2026-09-23', ticked(40), 'right'))
  check('5b. about right twice running at one weight, every set done: one step', twice?.weightKg === 42.5 && twice.didProgress === true, twice)
  const other = await ask(session('2026-09-16', ticked(37.5), 'right'), session('2026-09-23', ticked(40), 'right'))
  check('5c. ...not when the two sessions were at different weights', other?.weightKg === 40, other)
  const noAnswerBefore = await ask(session('2026-09-16', ticked(40)), session('2026-09-23', ticked(40), 'right'))
  check('5d. ...and not when the session before had no answer', noAnswerBefore?.weightKg === 40, noAnswerBefore)
  // RE-ANCHORED 22 Dec 2026: several sessions are read off ONE query (set-log-store lastSessionReader), so the property is
  // the answer, not a second query: with a session before it that was not "right", the same day earns nothing (5d), and
  // reading back costs no more than the one read.
  const reads = asked.length
  await ask(session('2026-09-16', ticked(40), 'right'), session('2026-09-23', ticked(40), 'right'))
  check('5e. looking back over sessions asks the database once', asked.length - reads === 1, asked.length - reads)
  check('5f. every read names the person and the lift', asked.every(a => a.eq.user_id === 'p1' && a.eq.exercise_id === 'barbell-bench-press' && a.eq.is_warmup === false), asked.slice(-2))
}

console.log('\n[6] A find-your-weight session\'s result sticks')
{
  const climb: [number, number][] = [[45, 8], [55, 8], [65, 8]]
  const found = await ask(session('2026-09-16', ticked(40), 'easy'), session('2026-09-23', climb))
  check('6a. after a search that climbed 45, 55, 65 the weight is 65, not the plan\'s old number', found?.weightKg === 65 && !found.findWeight, found)
  // RE-ANCHORED 4 Dec 2026 (the lead's rule: a logged working set is never reclassified by weight). The build-up guess
  // runs only on sessions from before 17 Sep 2026, when no warm-up row could be marked; there the guard still holds.
  const notASearch = await ask(session('2026-09-03', ticked(40)), session('2026-09-10', climb))
  check('6b. ...while the same climb from before warm-up rows, with no "too easy" before it, is still not judged (the old guard holds)', notASearch === null, notASearch)
  const sinceMarked = await ask(session('2026-09-16', ticked(40)), session('2026-09-23', climb))
  check('6b2. ...and since warm-up rows are marked, every logged working set counts, light or heavy (judged at 65)', sinceMarked?.lastWeightKg === 65, sinceMarked)
  const stillEasy = await ask(session('2026-09-16', ticked(40), 'easy'), session('2026-09-23', climb, 'easy'))
  check('6c. still too easy at the top: search again, from the top', stillEasy?.findWeight === true && (stillEasy?.weightKg ?? 0) > 65, stillEasy)
}

console.log('\n[7] MEASURED: 40 kg to a true 70 kg, ticking the sets and tapping one answer')
{
  // Each session: start at the card's weight, go up 10% a set while it is under 70 (the search), answer "too easy"
  // while the top set is under 70 and "about right" once it is there.
  const plate = (kg: number) => Math.round(kg / 2.5) * 2.5
  const sessions: Row[][] = [session('2026-08-01', ticked(40), 'easy')]
  let n = 0
  let card = 40
  for (; n < 20; n++) {
    rows = sessions.flat()
    const rec = await getDoubleProgressionRecommendation('p1', BENCH, `2026-08-${String(10 + n).padStart(2, '0')}`, 10, CTX)
    card = rec?.weightKg ?? card
    if (card >= 70) break
    const sets: [number, number][] = [[card, 8], [Math.min(70, plate(card * 1.1)), 8], [Math.min(70, plate(card * 1.1 * 1.1)), 8]]
    sessions.push(session(`2026-08-${String(10 + n).padStart(2, '0')}`, sets, sets[2][0] >= 70 ? 'right' : 'easy'))
  }
  check(`7a. it arrives in ${n} more sessions (a literal bound: 4 or fewer; it was 12)`, n <= 4 && card >= 70, { sessions: n, card })
  // The same person, never answering and never typing reps: the old rule, for the contrast.
  rows = session('2026-08-01', ticked(40))
  const never = await getDoubleProgressionRecommendation('p1', BENCH, '2026-08-10', 10, CTX)
  check('7b. ...and with no answer and no typed reps the rule alone still holds at 40 (the plan\'s week is what moves it: section 8)', never?.weightKg === 40, never)
}

console.log('\n[8] Today\'s weight against the plan\'s own week')
{
  const rec = (over: Record<string, unknown>) => ({ weightKg: 40, lastWeightKg: 40, didProgress: false, note: 'Held', effort: null, fellShort: false, findWeight: false, lastDate: '2026-09-23', ...over }) as never
  const plan = (over: Record<string, unknown>) => ({ printedKg: 45, printedThenKg: 40, todayIsDeload: false, lastWasDeload: false, ...over })

  const followed = cardLoadFor(rec({}), plan({}), BENCH)
  // RE-ANCHORED 19 Dec 2026 (W6, the lead's review of W4+W5, item 2): the plan's number is taken only up to one session's
  // move from what he lifted (sessionRaiseCeilingKg; no lifter shape given reads as barred: one step). 40 -> 45 is 12.5%.
  check('8a. a session done as written follows the plan, one session\'s move at a time: held at 40 by the log, the plan says 45, the card says 42.5', followed.weightKg === 42.5 && followed.didProgress === true && /on the way to this week's 45kg/.test(followed.note), followed)
  check('8b. ...and says why', /done as planned/.test(followed.note) && /45kg/.test(followed.note), followed.note)
  const under = cardLoadFor(rec({ weightKg: 35, lastWeightKg: 35 }), plan({}), BENCH)
  check('8c. a session lifted UNDER the plan stays on the log (her 14 Sep one-number ruling): 35, not 45', under.weightKg === 35, under)
  const hard = cardLoadFor(rec({ effort: 'hard' }), plan({}), BENCH)
  check('8d. too hard does not take the plan\'s step', hard.weightKg === 40, hard)
  const short = cardLoadFor(rec({ fellShort: true }), plan({}), BENCH)
  check('8e. nor does a session that fell short', short.weightKg === 40, short)
  const ahead = cardLoadFor(rec({ weightKg: 50, lastWeightKg: 47.5, didProgress: true }), plan({}), BENCH)
  check('8f. a log ahead of the plan keeps its own number', ahead.weightKg === 50, ahead)
  const unknown = cardLoadFor(rec({}), plan({ printedThenKg: undefined }), BENCH)
  check('8g. with no plan number for the last session\'s week the log stands', unknown.weightKg === 40, unknown)
  const search = cardLoadFor(rec({ weightKg: 45, findWeight: true, effort: 'easy', didProgress: true }), plan({ printedKg: 42.5 }), BENCH)
  check('8h. a find-your-weight session stays one on the card', search.weightKg === 45 && search.findWeight === true, search)
  // 21 Nov 2026: too easy at 40 (the search starts at 44) while the plan's own next number is already 47.5. The search
  // starts at the plan's number and the card still says why; it had said "done as planned" over a search it was running.
  const easyNote = 'Too easy last time, so today starts at 44kg. Go up again if it\'s still easy: your heaviest good set becomes your weight.'
  const easyBelowPlan = cardLoadFor(rec({ weightKg: 44, findWeight: true, effort: 'easy', didProgress: true, note: easyNote }), plan({ printedKg: 47.5 }), BENCH)
  // RE-ANCHORED 19 Dec 2026 (W6, item 2): the plan's 47.5 is more than one session's move from the 40 he lifted, so the
  // search starts at its own 44 (still a find-your-weight session, still saying why); a plan within reach still wins (8h3).
  check('8h2. too easy below the plan\'s next number, the plan out of one session\'s reach: the search starts at its own 44, and says it was too easy',
    easyBelowPlan.weightKg === 44 && easyBelowPlan.findWeight === true && /^Too easy last time, so today starts at 44kg\./.test(easyBelowPlan.note) && !/done as planned/.test(easyBelowPlan.note), easyBelowPlan)
  const easyNearPlan = cardLoadFor(rec({ weightKg: 41, findWeight: true, effort: 'easy', didProgress: true, note: easyNote.replace('44kg', '41kg') }), plan({ printedKg: 42.5 }), BENCH)
  check('8h3. ...the plan\'s number within one session\'s move (42.5) starts the search there, and still says it was too easy',
    easyNearPlan.weightKg === 42.5 && easyNearPlan.findWeight === true && /^Too easy last time, so today starts at 42\.5kg\./.test(easyNearPlan.note), easyNearPlan)

  // DELOAD WEEKS. The old card took the log's number whatever the week was.
  const deloadFollowed = cardLoadFor(rec({ weightKg: 102.5, lastWeightKg: 100, didProgress: true }), plan({ printedKg: 70, printedThenKg: 100, todayIsDeload: true }), BENCH)
  check('8i. DELOAD, plan followed to the kilo: the plan\'s own deload number, never last week\'s weight plus a step', deloadFollowed.weightKg === 70 && deloadFollowed.findWeight === false, deloadFollowed)
  const deloadOwn = cardLoadFor(rec({ weightKg: 60, lastWeightKg: 60 }), plan({ printedKg: 70, printedThenKg: 100, todayIsDeload: true }), BENCH)
  check(`8j. DELOAD, lifting under the plan: ${Math.round(DELOAD_LOAD_FRACTION * 100)}% of what was lifted (60 kg: 42.5 kg), not the plan's 70 and not 60`,
    deloadOwn.weightKg === 42.5, deloadOwn)
  const deloadHeavier = cardLoadFor(rec({ weightKg: 120, lastWeightKg: 120 }), plan({ printedKg: 70, printedThenKg: 100, todayIsDeload: true }), BENCH)
  check('8k. DELOAD, lifting over the plan: the same share of what was lifted (120 kg: 85 kg)', deloadHeavier.weightKg === 85, deloadHeavier)
  const deloadAgain = cardLoadFor(rec({ weightKg: 72.5, lastWeightKg: 70, didProgress: true }), plan({ printedKg: 70, printedThenKg: 70, todayIsDeload: true, lastWasDeload: true }), BENCH)
  check('8l. a second deload session repeats the first, and never adds a step', deloadAgain.weightKg === 70, deloadAgain)
  check('8m. a deload is never a find-your-weight session, whatever was tapped',
    cardLoadFor(rec({ weightKg: 110, lastWeightKg: 100, findWeight: true, effort: 'easy' }), plan({ printedKg: 70, printedThenKg: 100, todayIsDeload: true }), BENCH).findWeight === false)
  check('8n. a deload at the empty bar stays at the bar',
    cardLoadFor(rec({ weightKg: 20, lastWeightKg: 20 }), plan({ printedKg: 20, printedThenKg: 22.5, todayIsDeload: true }), BENCH).weightKg === 20)

  // THE SESSION AFTER A DELOAD. The old card held the deload's weight.
  const back = cardLoadFor(rec({ weightKg: 70, lastWeightKg: 70 }), plan({ printedKg: 102.5, printedThenKg: 70, lastWasDeload: true }), BENCH)
  check('8o. BACK FROM A DELOAD: this block\'s weight (102.5), not the deload\'s 70', back.weightKg === 102.5, back)
  const backCapped = cardLoadFor(rec({ weightKg: 70, lastWeightKg: 70 }), plan({ printedKg: 120, printedThenKg: 70, lastWasDeload: true }), BENCH)
  check('8p. ...never more than one step over where they were before it (100 before: 102.5, not the plan\'s 120)', backCapped.weightKg === 102.5, backCapped)
  const backUnder = cardLoadFor(rec({ weightKg: 42.5, lastWeightKg: 42.5 }), plan({ printedKg: 100, printedThenKg: 70, lastWasDeload: true }), BENCH)
  check('8q. ...so somebody lifting 60 before their deload is not handed the plan\'s 100', backUnder.weightKg <= 65 && backUnder.weightKg >= 60, backUnder)
  const backAbove = cardLoadFor(rec({ weightKg: 85, lastWeightKg: 85 }), plan({ printedKg: 100, printedThenKg: 70, lastWasDeload: true }), BENCH)
  check('8r. ...and never above the plan', backAbove.weightKg === 100, backAbove)
}

console.log('\n[9] The words say what the rule does')
{
  check('9a. the question', EFFORT_ASK === 'How did that feel?')
  const easy = await ask(session('2026-09-23', ticked(40), 'easy'))
  check('9b. "Too easy" says next time starts heavier and finds the weight, and the rule does both',
    /starts heavier/.test(effortLine('easy')) && /finds your weight/.test(effortLine('easy')) && easy?.findWeight === true && (easy?.weightKg ?? 0) > 40, effortLine('easy'))
  const hard = await ask(session('2026-09-23', topped(40), 'hard'))
  check('9c. "Too hard" says next time holds this weight, and it does', /holds this weight/.test(effortLine('hard')) && hard?.weightKg === 40, effortLine('hard'))
  const right = await ask(session('2026-09-16', ticked(40), 'right'), session('2026-09-23', ticked(40), 'right'))
  check('9d. "About right" says keeping it up raises the weight, and two running do', /Keep this up and the weight goes up/.test(effortLine('right')) && right?.weightKg === 42.5, effortLine('right'))
  check('9e. no line promises a number', (['easy', 'right', 'hard'] as const).every(e => !/\d/.test(effortLine(e))))
}

console.log('\n[10] The screen (source; the driver reads the pixels)')
{
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/^\s*\/\/.*$/gm, '')
  const panel = strip(readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8') + readFileSync('src/lib/todays-card-weights.ts', 'utf8'))
  const grid = strip(readFileSync('src/components/exercise/SetGrid.tsx', 'utf8'))
  const row = strip(readFileSync('src/components/exercise/ExerciseRow.tsx', 'utf8'))
  const effect = panel.slice(panel.indexOf('const card = cardLoadFor('), panel.indexOf('setProgressedLoads(nextLoads)'))
  check('10a. today\'s weight goes through cardLoadFor, called, with the plan\'s week', /cardLoadFor\(load, \{/.test(panel) && /todayIsDeload: !!(?:currentMesoWeekObj|currentWeek)\?\.is_deload/.test(effect) && /lastWasDeload: !!thenWeek\?\.is_deload/.test(effect))
  check('10b. ...and the card takes ITS answer, not the log\'s raw one', /nextLoads\[name\] = card\.weightKg/.test(effect) && /findWeight: card\.findWeight/.test(effect))
  check('10c. the plan\'s number for the last session\'s week is looked up by that session\'s date', /planDaysForDate\(log\.lastDate, today, liveWeekPlan, mesocycle(?: \?\? undefined)?, planCreatedAt(?: \?\? undefined)?\)/.test(panel))
  check('10d. a lift that finds its weight runs the calibration search on its own row',
    /isCalibrationWeek: !!currentMesoWeekObj\?\.isCalibrationWeek \|\| findsWeight\(ex\.name\)/.test(panel) && /showCalibrationCue: calibrationAnchorIndex === exIndex \|\| findsWeight\(ex\.name\)/.test(panel))
  check('10e. ...never while weights are eased after a break', /const findsWeight = \(name: string\) => !easesWeights\(layoff\) && !!progressionNotes\[name\]\?\.findWeight/.test(panel))
  check('10f. the question is asked only where an answer can mean something: a number (or a bodyweight lift in reps, 4 Dec 2026), no deload, no calibration week',
    /return \(?ex\.suggested_load_kg != null(?: \|\| isBodyweightRepLift\(ex\)\))? && !week\?\.is_deload && !week\?\.isCalibrationWeek/.test(panel) && /askEffort: asksEffort\(ex, currentMesoWeekObj\)/.test(panel))
  check('10g. the row hands it to the grid', /askEffort=\{askEffort\}/.test(row))
  check('10h. the grid asks only once every prescribed working set is in', /existingLogs\.length >= totalSets && existingLogs\.length > 0/.test(grid) && /\{\(?\(?askEffort && lastWorkingLog\)?(?: \|\| tourEffortPreview\))? && \(/.test(grid)
    // The tour's effort stop shows the question as a preview (22 Nov 2026), off unless the tour passes it.
    && /tourEffortPreview = false,/.test(grid))
  check('10i. ...and keeps the answer on the last working set, as the number the rule reads', /rpe: felt === effort \? null : EFFORT_RPE\[effort\]/.test(grid) && /setNumber: lastWorkingLog\.set_number/.test(grid))
  check('10j. three buttons, each a full-height tap target, each saying which is chosen', /min-h-\[44px\] flex-1/.test(grid) && /aria-pressed=\{felt === effort\}/.test(grid))
}

console.log('\n[outgrown] Far past the top of the range moves more than one step (18 Nov 2026, outgrown.ts)')
{
  const { outgrownWeightKg, outgrownMargin } = await import('../src/lib/outgrown')
  check('O1. the margin is half the range and never under 3 reps', outgrownMargin(8, 12) === 3 && outgrownMargin(6, 15) === 5 && outgrownMargin(10, 11) === 3)
  // ONE SESSION'S CEILING (outgrown.ts sessionRaiseCeilingKg, the lead's review S6): 10% a lower-body compound, 5% else,
  // one step barred. It was a flat 10% here.
  const LOWER = { lowerBodyCompound: true, noCatchUp: false }
  check('O2. 100 kg x 20 on 8-12, a lower-body compound: the 10% cap, laid on whole steps', outgrownWeightKg(100, [20, 20, 20], 8, 12, 2.5, LOWER) === 110)
  check('O2b. ...5% for anything else (105), one step barred (102.5)', outgrownWeightKg(100, [20, 20, 20], 8, 12, 2.5, { lowerBodyCompound: false, noCatchUp: false }) === 105
    && outgrownWeightKg(100, [20, 20, 20], 8, 12, 2.5, { lowerBodyCompound: true, noCatchUp: true }) === 102.5)
  check('O3. worked from the WEAKEST set: 100 x 20, 20, 15 on 8-12', outgrownWeightKg(100, [20, 20, 15], 8, 12, 2.5, LOWER) === 105, outgrownWeightKg(100, [20, 20, 15], 8, 12, 2.5, LOWER))
  check('O4. one set short of the margin: no jump (the ordinary rule applies)', outgrownWeightKg(100, [20, 20, 14], 8, 12, 2.5, LOWER) === null)
  check('O5. never less than one step', outgrownWeightKg(20, [30, 30], 8, 12, 2.5, LOWER) === 22.5)
  const r = await ask(session('2026-09-23', [[100, 20], [100, 20], [100, 20]]))
  // RE-ANCHORED 11 Dec 2026 (Builder B4, the rulebook's T7): a jump is held to the per-session cap, 5% for an upper-body
  // lift and 10% for a lower-body compound, never below the steps the rule earns.
  check('O6. on the card: 100 x 20 three times against 8-10 is the 5% cap for a bench (105), not 110 or 102.5', r?.weightKg === 105, r)
  const squat = { id: getExerciseId('Barbell Squats'), name: 'Barbell Squats' }
  rows = session('2026-09-23', [[100, 20], [100, 20], [100, 20]], null, squat)
  const sq = await getDoubleProgressionRecommendation('p1', squat.name, TODAY, 10, CTX)
  // RE-ANCHORED 19 Dec 2026 (W6, his playbook: clearly too easy ASKS): the squat's 10% would allow 110, but the question's
  // larger answer is two steps (105), shown here because his 11 Dec "2 past the top" already earns two.
  check('O6b. ...a lower-body compound far past the top is ASKED (one step or two), never more than two unasked (105)', sq?.weightKg === 105 && sq.easyAsk?.largeKg === 105 && /Well past 10 reps/.test(sq?.note ?? ''), sq)
  // RE-ANCHORED 19 Dec 2026 (W5, weekly progression step 3): four silent sessions at the top is now "two running", two
  // steps (test:ticker-steps). One step is the top reached ONCE: the session before fell a rep short.
  const plain = await ask(session('2026-09-02', topped(100)), session('2026-09-09', topped(100)), session('2026-09-16', [[100, 10], [100, 10], [100, 9]]), session('2026-09-23', topped(100)))
  check('O7. hitting just the top once, past a lift\'s first three sessions, is still one step', plain?.weightKg === 102.5, plain)
  const twice = await ask(session('2026-09-02', topped(100)), session('2026-09-09', topped(100)), session('2026-09-16', topped(100)), session('2026-09-23', topped(100)))
  // RE-ANCHORED 19 Dec 2026 (W6, his playbook): two silent tops ASK, one step shown until he answers.
  check('O7c. ...and at the top two sessions running with no answer, the card asks (102.5 or 105), one step shown', twice?.weightKg === 102.5 && twice.easyAsk?.largeKg === 105, twice)
  const early = await ask(session('2026-09-23', topped(100)))
  check('O7b. ...and two in its first three (catch-up)', early?.weightKg === 105 && /first sessions on this lift/.test(early?.note ?? ''), early)
  const wild = await ask(session('2026-09-23', [[100, 40], [100, 40], [100, 40]]))
  check('O8. reps the odd-reps guard distrusts never earn a jump (held)', wild?.weightKg === 100, wild)
}

console.log('\n[R] The held note names the range it judges (his summary, 19 Nov 2026: "didn\'t hit 18 reps … never on my plan")')
{
  // The boxes pre-fill the BOTTOM of the range and the rule judges the TOP, so a session ticked as pre-filled is held.
  rows = session('2026-09-23', ticked(40))
  const held = await getDoubleProgressionRecommendation('p1', BENCH, TODAY, 10, CTX)
  check('R1. held at the same weight', held?.weightKg === 40 && held?.didProgress === false, held)
  check('R2. ...and the note says what he did and names the top as the next target (22 Dec 2026: it had credited TODAY\'s bottom)', /Last time: 8, 8, 8 reps\./.test(held?.note ?? '') && /10 on every set moves the weight up/.test(held?.note ?? ''), held?.note)
  check('R2b. ...and never calls the work asked a shortfall (his report, 20 Nov 2026)', !/not every set|short of|didn't hit/i.test(held?.note ?? ''), held?.note)
  const noLow = await getDoubleProgressionRecommendation('p1', BENCH, TODAY, 10, { prescribedSets: 3 })
  check('R3. with no bottom known, the same two facts and no claim about a range', noLow?.weightKg === 40 && /Last time: 8, 8, 8 reps\. 10 on every set/.test(noLow?.note ?? ''), noLow?.note)
  const fsMod = await import('fs')
  const panel = fsMod.readFileSync(new URL('../src/components/exercise/TodayPanel.tsx', import.meta.url), 'utf8') + fsMod.readFileSync(new URL('../src/lib/todays-card-weights.ts', import.meta.url), 'utf8')
  const site = /\.filter\(ex => (!ex\.weight_set_by_user && )?\(ex\.suggested_load_kg != null \|\| ex\.suggested_added_load_kg != null(?: \|\| isBodyweightRepLift\(ex\))?\) && prescribedRepsHigh\(ex\.reps\) != null\b/g
  const only = [...panel.matchAll(site)]
  // NOT WIDENED, PINNED (the review, SHOULD 9): exactly two sites, and exactly one (today's card) skips a weight he set.
  // RE-ANCHORED 11 Dec 2026 (the QA walker): the finish card's "next session" now asks the card itself
  // (nextSessionLines -> todaysCardWeights), so there is ONE site, today's card's, and it skips a weight he set.
  check('R4. a carry ("40m") or a hold ("30-45s") never reaches the reps note: the one call site asks for a rep prescription, and the finish card reads the card',
    only.length === 1 && !!only[0][1] && /await nextSessionLines\(/.test(panel) && /const card = await todaysCardWeights\(/.test(panel), only.map(m => !!m[1]))
  const { prescribedRepsHigh } = await import('../src/lib/set-plausibility')
  check('R5. ...and that reader says "not reps" for a distance and a time, "18" for 15-18', prescribedRepsHigh('40m') === null && prescribedRepsHigh('30-45s') === null && prescribedRepsHigh('15-18') === 18)
}

console.log('\n[B5] "Too easy" for a lifter barred from catching up: one step, never the 10% search (the lead\'s item 8)')
{
  rows = session('2026-09-23', ticked(100), 'easy')
  const who = async (over: Record<string, unknown>) => getDoubleProgressionRecommendation('p1', BENCH, TODAY, 10, { ...CTX, ...over } as never)
  const free = await who({})
  const barred = { beginner: await who({ experience: 'beginner' }), shoulder: await who({ flaggedJoints: ['shoulder'] }), other: await who({ otherInjury: true }),
    pregnant: await who({ pregnant: true }), unknownLevel: await who({ experience: null }), injuriesNotRead: await who({ flaggedJoints: null }) }
  check('B5a. the case binds: an intermediate with nothing flagged gets the 10% search (100 -> 110)', free?.weightKg === 110 && free.findWeight === true, free)
  check('B5b. each barred lifter goes up exactly one step (102.5), never a search',
    Object.values(barred).every(r => r?.weightKg === 102.5 && r.didProgress === true && !r.findWeight), Object.fromEntries(Object.entries(barred).map(([k, r]) => [k, [r?.weightKg, r?.findWeight]])))
  check('B5c. ...and its line says a step, never "go up again if it\'s still easy"',
    Object.values(barred).every(r => /up a step to 102\.5kg/.test(r?.note ?? '') && !/Go up again/.test(r?.note ?? '')), barred.beginner?.note)
  // The answer still raises the weight, never a hold: "Too easy" is honoured, only its size follows who is lifting.
  const card = cardLoadFor(barred.beginner!, { printedKg: 95, printedThenKg: 95, todayIsDeload: false, lastWasDeload: false }, BENCH)
  check('B5d. through the card: the beginner\'s card shows the one step, not a find-your-weight day', card.weightKg === 102.5 && !card.findWeight, card)
}

console.log('\n[B5b] Too easy, barred, on a small weight: reps first, and every sentence says what will really happen (the lead\'s review 2c/3a)')
{
  const { tooEasyMove, tooEasyBarredStep } = await import('../src/lib/progression-engine')
  const LAT = 'Lateral Raises'
  const lat = { id: getExerciseId(LAT), name: LAT }
  const stepAt6 = (await import('../src/lib/load-prescription')).getLoadIncrementKg(getExerciseEntry(LAT)!, (await import('../src/lib/load-prescription')).categorize(getExerciseEntry(LAT)!), 6)
  check('B5e. the case binds: one step on a 6 kg raise is more than 8% of it', stepAt6 / 6 > 0.08, stepAt6)
  check('B5f. the one answer: search for a free lifter, a step for a barred one on a big lift, reps first on the small weight',
    tooEasyMove(6, LAT, { experience: 'intermediate', flaggedJoints: [] }) === 'search' && tooEasyMove(100, BENCH, { experience: 'beginner', flaggedJoints: [] }) === 'step'
    && tooEasyMove(6, LAT, { experience: 'beginner', flaggedJoints: [] }) === 'reps_first' && tooEasyMove(6, LAT, {}) === 'reps_first')
  rows = session('2026-09-23', [[6, 12], [6, 12], [6, 12]], 'easy', lat)
  const rec = await getDoubleProgressionRecommendation('p1', LAT, TODAY, 12, { repRangeLow: 10, prescribedSets: 3, experience: 'beginner', flaggedJoints: [] } as never)
  check('B5g. a beginner\'s Too easy on a 6 kg raise: the weight stays and the reps go to 20 before a +33% jump (was 14, 22 Dec 2026)',
    rec?.weightKg === 6 && rec.didProgress === false && rec.repsTarget === 20 && /reps first/.test(rec.note) && !/up a step/.test(rec.note), rec)
  const card = cardLoadFor(rec!, { printedKg: 6, printedThenKg: 6, todayIsDeload: false, lastWasDeload: false }, LAT)
  check('B5h. through the card: 6 kg, the row aims two past last time\'s 12 on the way to 20', card.weightKg === 6 && card.repsTarget === 20 && card.repsRow?.join() === '10,14', card)
  // R5b (the lead's second review): the plan's next number one step up is the kept-up branch's raise; reps first wins.
  const stepUp = 6 + stepAt6
  const cardUp = cardLoadFor(rec!, { printedKg: stepUp, printedThenKg: 6, todayIsDeload: false, lastWasDeload: false }, LAT)
  check('B5r. R5b: with the plan printing one step up and the last session kept up, reps first still wins: 6 kg, 20 reps (the kept-up branch binds)',
    cardUp.weightKg === 6 && cardUp.repsTarget === 20, { stepUp, cardUp })
  // R5a: from 28 weeks pregnant, Too easy holds, and every sentence says so.
  const late = { experience: 'intermediate', flaggedJoints: [], otherInjury: false, pregnant: true, latePregnant: true }
  const heldStep = tooEasyBarredStep(100, BENCH, late as never, 10)
  check('B5s. R5a: from 28 weeks the one answer is a hold, on a big lift and a small one, and the card keeps the weight with a line that says why',
    tooEasyMove(100, BENCH, late) === 'hold' && tooEasyMove(6, LAT, late) === 'hold' && heldStep?.weightKg === 100 && heldStep.didProgress === false && /28 weeks/.test(heldStep.note), heldStep)
  const { lifterContextOf } = await import('../src/lib/lifter-context')
  const { getAppNow, getLocalDateString } = await import('../src/lib/dev-clock')
  const dueIn = (w: number) => getLocalDateString(new Date(getAppNow('p1').getTime() + w * 7 * 86_400_000))
  const ctxAt = (w: number) => lifterContextOf({ id: 'p1', training_experience: 'intermediate', injuries: [], health_conditions: ['pregnancy'], due_date: dueIn(w) })
  check('B5t. R5a: the lifter context reads late pregnancy from her due date (34 weeks: late; 20 weeks: not)', ctxAt(6)?.latePregnant === true && ctxAt(20)?.latePregnant === false, [ctxAt(6), ctxAt(20)])
  {
    const { stallMessage: sm2, stallDrag: sd2, stallBrief: sb2 } = await import('../src/lib/stall-words')
    const { tooEasyHow } = await import('../src/lib/progression-options')
    const sx = { lift: BENCH, weight: '100kg', sessions: 3, easy: 'hold' as const }
    const lines = [effortLine('easy', 'hold'), sm2('Hey. ', sx) ?? '', sd2(sx) ?? '', sb2(sx) ?? '', tooEasyHow('hold')]
    check('B5u. R5a: the card line, the reach-out, the week review, the brief and the coach\'s options say the weight holds from 28 weeks, never a step, reps or 10%',
      lines.every(t => /28 weeks/.test(t) && /hold/.test(t) && !/one step|10%|reps first|goes up/.test(t)), lines)
  }
  check('B5i. a big lift barred still goes up its one step (the step rule unchanged)', tooEasyBarredStep(100, BENCH, { experience: 'beginner', flaggedJoints: [] } as never, 10)?.weightKg === 102.5)
  check('B5j. the effort line under Too easy says the barred lifter\'s move, never "finds your weight"',
    effortLine('easy', 'step') === 'Next time goes up one step.' && /reps first/.test(effortLine('easy', 'reps_first')) && /finds your weight/.test(effortLine('easy'))
    && /tooEasyMove\(/.test(readFileSync('src/components/exercise/SetGrid.tsx', 'utf8')) && /effortLine\(felt, easyMove\)/.test(readFileSync('src/components/exercise/SetGrid.tsx', 'utf8')))
  const { stallMessage, stallDrag, stallBrief } = await import('../src/lib/stall-words')
  const sm = { lift: BENCH, weight: '100kg', sessions: 3 }
  check('B5k. the reach-out, the week review and the brief say a step or reps first for a barred lifter, never "about 10% heavier"',
    [stallMessage('Hey. ', { ...sm, easy: 'step' }), stallDrag({ ...sm, easy: 'step' }), stallBrief({ ...sm, easy: 'step' })].every(t => !!t && /one step/.test(t) && !/10%/.test(t))
    && [stallMessage('Hey. ', { ...sm, easy: 'reps_first' }), stallDrag({ ...sm, easy: 'reps_first' })].every(t => !!t && /reps first/.test(t) && !/10%/.test(t))
    && /10% heavier/.test(stallMessage('Hey. ', sm) ?? ''))
  const { readProgression, progressionFactLine } = await import('../src/lib/progression-options')
  const sess = (date: string) => ({ date, sets: [{ w: 100, r: 8, rpe: null }, { w: 100, r: 8, rpe: null }] })
  const pr = (easyMove?: 'search' | 'step' | 'reps_first') => readProgression({ lift: BENCH, sessions: [sess('2026-09-16'), sess('2026-09-20'), sess('2026-09-23')], repsMin: 8, repsTop: 10, weekKind: 'loading', mainLift: true, stepKg: 2.5, easyMove })
  check('B5l. the coach\'s options line follows the lifter: one step for a barred one, 10% only for a free one',
    (progressionFactLine(pr('step')) ?? '').includes('Too easy moves the next session up one step') && !/10%/.test(progressionFactLine(pr('step')) ?? '')
    && /10% heavier/.test(progressionFactLine(pr()) ?? ''), progressionFactLine(pr('step')))
  const { stuckLiftReads } = await import('../src/lib/progression-reads')
  const logs = ['2026-09-16', '2026-09-20', '2026-09-23'].flatMap(d => [1, 2, 3].map(n => ({ date: d, exercise_name: BENCH, exercise_id: 'barbell-bench-press', weight_kg: 100, reps_completed: 8, is_warmup: false, drop_index: 0, set_number: n, rpe: null })))
  const reads = (lifter: unknown) => stuckLiftReads({ sets: logs as never, prescribed: () => ({ repsMin: 8, repsMax: 10 }) as never, weekKind: 'loading', mainLift: () => true, today: TODAY, lifter: lifter as never })
  check('B5m. the stuck-lift reads carry the card\'s own answer: a beginner one step, not known one step, a free lifter the search',
    reads({ experience: 'beginner', flaggedJoints: [], otherInjury: false, pregnant: false })[0]?.easyMove === 'step' && reads(null)[0]?.easyMove === 'step'
    && reads({ experience: 'intermediate', flaggedJoints: [], otherInjury: false, pregnant: false })[0]?.easyMove === 'search', reads(null).map(r => r.easyMove))
  const { patternAheadOf } = await import('../src/lib/days-ahead')
  const ahead = patternAheadOf({ stuck: [], reads: reads({ experience: 'beginner', flaggedJoints: [], otherInjury: false, pregnant: false }), tooHard: null, protein: null })
  check('B5n. the reach-out\'s pattern carries it to the server, which keeps it', (ahead as { easy?: string } | null)?.easy === 'step'
    && /p\.easy === 'step' \|\| p\.easy === 'reps_first'/.test(readFileSync('supabase/functions/_shared/coach-moments.ts', 'utf8')), ahead)
  const shared = readFileSync('supabase/functions/_shared/plan-promise.ts', 'utf8') + readFileSync('supabase/functions/_shared/app-decisions.ts', 'utf8')
  check('B5o. no fixed sentence promises "about 10% heavier" on Too easy without the barred lifter\'s step', !/starts? about 10% heavier[^(]{0,3}[.)'"]/.test(shared) && /one step, or more reps first/.test(shared))
  const lateAhead = patternAheadOf({ stuck: [], reads: reads({ experience: 'intermediate', flaggedJoints: [], otherInjury: false, pregnant: true, latePregnant: true }), tooHard: null, protein: null })
  const srcMoments = readFileSync('src/lib/coach-moments.ts', 'utf8'), fnMoments = readFileSync('supabase/functions/_shared/coach-moments.ts', 'utf8')
  check('B5v. R5a: from 28 weeks the reach-out\'s pattern carries "hold", and BOTH parsers (app and server) keep it',
    (lateAhead as { easy?: string } | null)?.easy === 'hold' && [srcMoments, fnMoments].every(t => /p\.easy === 'hold'/.test(t)), lateAhead)
  check('B5w. R5a: the why-sheet and the coach\'s scheme line name the hold from 28 weeks', /From 28 weeks pregnant "Too easy" keeps the weight/.test(shared) && /from 28 weeks pregnant it keeps the weight/.test(shared))
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
