/**
 * Gate: "swap this exercise" must find the exercise.
 *
 * Ashley, 8 Sep 2026: asking the coach to swap an exercise answered "I
 * couldn't find that on your current plan" for exercises that were plainly on
 * it. The handler wanted THREE exact strings — the day as the plan spells it,
 * the old exercise's full catalogue name, the new one's — and returned null
 * from five different places, all of which surfaced as that one sentence.
 *
 * MEASURED against a real generated Tuesday before the fix:
 *   day      "Tuesday" ok · "today" MISS · "Tue" MISS
 *   old_item "Barbell Squats" ok · "Squats" MISS · "Barbell" MISS
 *   new_item "Lateral Raises" ok · "Lateral Raise" MISS
 *
 * Two properties matter and they pull against each other. Resolution has to be
 * tolerant enough to find what someone means — and a swap REWRITES THE PLAN,
 * so it must never guess between two candidates. Every refusal has to say
 * which of the three parts failed, because "I couldn't find that" is
 * indistinguishable from a plan that really has changed.
 */

import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { resolveDayName, resolveExerciseOnDay, resolveExerciseOnSession, resolveSwapTarget, type SwapDay } from '../src/lib/swap-target'
import { sessionRefForDayArg } from '../src/lib/session-ref'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}
const code = (rel: string) => readFileSync(join(ROOT, rel), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')

const DAYS: SwapDay[] = [
  { day: 'Monday', exercises: [{ name: 'Barbell Bench Press' }, { name: 'Dumbbell Rows' }] },
  { day: 'Tuesday', exercises: [
    { name: 'Leg Swings' }, { name: 'Barbell Squats' }, { name: 'Overhead Carry' },
    { name: 'Plank' }, { name: 'Step-Ups' }, { name: 'Leg Extensions' }, { name: 'Seated Calf Raises' },
  ] },
  { day: 'Wednesday', exercises: [] },
]
const TODAY = 'Tuesday'
const target = (dayArg: string, exerciseArg: string) => resolveSwapTarget({ dayArg, exerciseArg, days: DAYS, todayName: TODAY })

console.log('\n1. The day, however it is written\n')

for (const [arg, want] of [
  ['Tuesday', 'Tuesday'], ['tuesday', 'Tuesday'], ['TUESDAY', 'Tuesday'],
  ['today', 'Tuesday'], ['Today', 'Tuesday'], ['Tue', 'Tuesday'], ['tomorrow', 'Wednesday'],
  ['Monday', 'Monday'], ['mon', 'Monday'],
] as const) {
  check(`"${arg}" -> ${want}`, resolveDayName(arg, DAYS, TODAY) === want, resolveDayName(arg, DAYS, TODAY))
}
check('a day that is not in the week is not invented', resolveDayName('Friday', DAYS, TODAY) === null)
check('nor is an empty one', resolveDayName('', DAYS, TODAY) === null)

console.log('\n2. The exercise, however it is written\n')

for (const [arg, want] of [
  ['Barbell Squats', 1], ['barbell squats', 1], ['Squats', 1], ['squat', 1],
  ['Barbell Squat', 1], ['Step Ups', 4], ['Step-Ups', 4], ['Leg Extension', 5],
  ['plank', 3], ['Seated Calf Raise', 6],
  // Only the substring rule reaches this one: the request CONTAINS the plan's
  // name with words either side, so a word-by-word match fails on "please".
  ['the barbell squats please', 1],
] as const) {
  const hit = resolveExerciseOnDay(arg, DAYS[1].exercises)
  check(`"${arg}" -> #${want}`, !!hit && 'index' in hit && hit.index === want, hit)
}

console.log('\n3. ...but a swap rewrites the plan, so it never guesses\n')

const legs = resolveExerciseOnDay('Leg', DAYS[1].exercises)
check('"Leg" matches two, so it is a question and not a coin toss',
  !!legs && 'ambiguous' in legs && legs.ambiguous.length === 2, legs)
check('...and both are named', !!legs && 'ambiguous' in legs
  && legs.ambiguous.includes('Leg Swings') && legs.ambiguous.includes('Leg Extensions'), legs)
check('something genuinely absent stays absent', resolveExerciseOnDay('deadlift', DAYS[1].exercises) === null)
check('...and so does a phrase with no exercise in it', resolveExerciseOnDay('this exercise', DAYS[1].exercises) === null)
check('an empty argument resolves to nothing rather than the first row',
  resolveExerciseOnDay('', DAYS[1].exercises) === null)

console.log('\n3b. How he says it: plurals, articles, shorthand (Builder C\'s find, 28 Nov 2026)\n')
{
  const LEG = [{ name: 'Barbell Squats' }, { name: 'Romanian Deadlifts' }, { name: 'Leg Press' }]
  const at = (arg: string) => { const h = resolveExerciseOnDay(arg, LEG); return h && 'index' in h ? LEG[h.index].name : h }
  for (const [said, means] of [['squats', 'Barbell Squats'], ['the squats', 'Barbell Squats'], ['back squats', 'Barbell Squats'], ['my leg presses', 'Leg Press'], ['RDLs', 'Romanian Deadlifts'], ['the rdl', 'Romanian Deadlifts'], ['squat', 'Barbell Squats']] as const) {
    check(`"${said}" is ${means}`, at(said) === means, at(said))
  }
  const TWO = [{ name: 'Barbell Back Squat' }, { name: 'Goblet Squats' }]
  const both = resolveExerciseOnDay('the squats', TWO)
  check('two squats on the day: "the squats" is a question, never a guess', !!both && 'ambiguous' in both && both.ambiguous.length === 2, both)
  check('"the bench" on a leg day still matches nothing', resolveExerciseOnDay('the bench', LEG) === null)
  // MUST 6 (the lead's review, 28 Nov 2026): a lift he names is never answered with a sibling of it. Each day below
  // holds a sibling and NOT the named lift; each must come back as a question naming the sibling, never an index.
  // A question naming the sibling, or (where no step even reaches it, e.g. "romanian deadlifts" on a single-leg day)
  // nothing, which lists the day. Never an index. `strict` demands the question.
  const asks = (arg: string, day: { name: string }[], sib: string, strict = true) => {
    const h = resolveExerciseOnDay(arg, day)
    if (h === null) return !strict
    return 'ambiguous' in h && h.sibling === true && h.ambiguous.length === 1 && h.ambiguous[0] === sib
  }
  const RDL_DAY = [{ name: 'Romanian Deadlifts' }, { name: 'Leg Press' }]
  for (const said of ['deadlifts', 'deadlift', 'conventional deadlifts', 'conventional deadlift', 'barbell deadlift', 'the deadlifts']) {
    check(`"${said}" on a day with only Romanian Deadlifts is asked, never the RDL`, asks(said, RDL_DAY, 'Romanian Deadlifts'), resolveExerciseOnDay(said, RDL_DAY))
  }
  const SL_DAY = [{ name: 'Single-Leg RDL (Bodyweight)' }, { name: 'Glute Bridge' }]
  for (const said of ['RDLs', 'the rdl']) {
    check(`"${said}" on a day with only the single-leg RDL is asked`, asks(said, SL_DAY, 'Single-Leg RDL (Bodyweight)'), resolveExerciseOnDay(said, SL_DAY))
  }
  for (const said of ['romanian deadlifts', 'barbell rdl']) {
    check(`"${said}" on a day with only the single-leg RDL is never the single-leg RDL`, asks(said, SL_DAY, 'Single-Leg RDL (Bodyweight)', false), resolveExerciseOnDay(said, SL_DAY))
  }
  const OHP_DAY = [{ name: 'Backpack Overhead Press' }, { name: 'Push-Ups' }]
  for (const said of ['military press', 'standing press', 'the military press', 'barbell overhead press']) {
    check(`"${said}" on a day with only Backpack Overhead Press is asked`, asks(said, OHP_DAY, 'Backpack Overhead Press'), resolveExerciseOnDay(said, OHP_DAY))
  }
  // A qualifier he said with no alias behind it: only rule 1 decides (the standing calf raise is not the seated one).
  check('"seated calf raises" on a day with only Calf Raises is asked', asks('seated calf raises', [{ name: 'Calf Raises' }, { name: 'Leg Press' }], 'Calf Raises'), resolveExerciseOnDay('seated calf raises', [{ name: 'Calf Raises' }, { name: 'Leg Press' }]))
  // The re-review's cases (29 Nov 2026): the catalogue's own names, plurals in -es, variant words no list held.
  for (const [said, day] of [
    ['leg presses', 'Single-Leg Leg Press'], ['leg press', 'Leg Press Calf Raise'], ['leg extensions', 'Single-Leg Leg Extension'],
    ['calf raises', 'Single-Leg Calf Raise (Bodyweight)'], ['lat pulldown', 'Single-Arm Lat Pulldown'],
    ['dumbbell bench press', 'Single-Arm Dumbbell Bench Press'], 
    ['deadlifts', 'Suitcase Deadlift'], ['pull ups', 'Scapular Pull-Ups'], ['pull ups', 'Pull-Ups (Assisted)'],
    ['bench presses', 'Incline Barbell Bench Press'], ['military press', 'Backpack Overhead Press'],
  ] as const) {
    const d = [{ name: day }, { name: 'Glute Bridge' }]
    check(`"${said}" on a day with only ${day} is asked`, asks(said, d, day), resolveExerciseOnDay(said, d))
  }
  // Word ORDER names the lift: high-to-low and low-to-high share every word and are opposite movements.
  check('"cable high to low fly" on a day with only the Low-to-High Fly is asked', asks('cable high to low fly', [{ name: 'Cable Low-to-High Fly' }, { name: 'Glute Bridge' }], 'Cable Low-to-High Fly'), resolveExerciseOnDay('cable high to low fly', [{ name: 'Cable Low-to-High Fly' }, { name: 'Glute Bridge' }]))
  // ...and the lift itself still answers where a word he added is only a description of it, or two hits share a name.
  for (const [said, day, means] of [
    ['dumbbell lateral raises', ['Lateral Raises'], 'Lateral Raises'], ['leg press machine', ['Leg Press'], 'Leg Press'],
    ['cable tricep pushdowns', ['Tricep Pushdowns'], 'Tricep Pushdowns'], ['standing overhead press', ['Overhead Press'], 'Overhead Press'],
    ['military presses', ['Overhead Press'], 'Overhead Press'], ['standing presses', ['Overhead Press'], 'Overhead Press'],
    ['pull ups', ['Scapular Pull-Ups', 'Pull-Ups'], 'Pull-Ups'], ['deadlift', ['Suitcase Deadlift', 'Deadlifts'], 'Deadlifts'],
    ['the presses', ['Leg Press', 'Glute Bridge'], 'Leg Press'],
  ] as const) {
    const d = day.map(name => ({ name }))
    const h = resolveExerciseOnDay(said, d)
    check(`"${said}" on a day with ${day.join(' and ')} is ${means}`, !!h && 'index' in h && d[h.index].name === means, h)
  }
  // THE SAME LIFT ON HIS KIT (the lead's re-review, SHOULD a): he named no implement and the day's one lift differs from
  // the named one only by its implement, so it is his lift on his kit, not a question.
  for (const [said, day, means] of [
    ['bench', ['Dumbbell Bench Press', 'Glute Bridge'], 'Dumbbell Bench Press'], ['bench press', ['Dumbbell Bench Press', 'Glute Bridge'], 'Dumbbell Bench Press'],
    ['bench presses', ['Dumbbell Bench Press', 'Glute Bridge'], 'Dumbbell Bench Press'], ['deadlifts', ['Kettlebell Deadlift', 'Glute Bridge'], 'Kettlebell Deadlift'],
    ['overhead press', ['Backpack Overhead Press', 'Push-Ups'], 'Backpack Overhead Press'], ['the overhead presses', ['Backpack Overhead Press', 'Push-Ups'], 'Backpack Overhead Press'],
    ['front squats', ['Dumbbell Front Squat', 'Glute Bridge'], 'Dumbbell Front Squat'], ['shrugs', ['Dumbbell Shrugs', 'Glute Bridge'], 'Dumbbell Shrugs'],
    ['deadlifts', ['Romanian Deadlifts', 'Kettlebell Deadlift'], 'Kettlebell Deadlift'], ['deadlifts', ['Suitcase Deadlift', 'Kettlebell Deadlift'], 'Kettlebell Deadlift'],
    ['barbell front squats', ['Front Squat'], 'Front Squat'], ['machine leg press', ['Leg Press'], 'Leg Press'],
    ['cable lat pulldown', ['Lat Pulldown'], 'Lat Pulldown'], ['dumbbell goblet squats', ['Goblet Squats'], 'Goblet Squats'],
  ] as const) {
    const d = day.map(name => ({ name }))
    const h = resolveExerciseOnDay(said, d)
    check(`"${said}" on a day with ${day.join(' and ')} is ${means}`, !!h && 'index' in h && d[h.index].name === means, h)
  }
  // A hyphen in his words splits like one in the name ("knee-tuck" is knee and tuck), on the loose path.
  const tuck = resolveExerciseOnDay('knee-tuck crunches', [{ name: 'Knee Tuck Crunch' }])
  check('"knee-tuck crunches" is the Knee Tuck Crunch', !!tuck && 'index' in tuck, tuck)
  // His kit never drops a word of the named lift that is not an implement: a name lacking "press" is not the Bench
  // Press on dumbbells (an invented day name, so only this rule can decide).
  const noPress = resolveExerciseOnDay('bench', [{ name: 'Dumbbell Bench' }, { name: 'Glute Bridge' }])
  check('"bench" on a day with a "Dumbbell Bench" (no press) is asked, not taken as his kit', !!noPress && 'ambiguous' in noPress && noPress.sibling === true, noPress)
  const twoKits = resolveExerciseOnDay('bench press', [{ name: 'Dumbbell Bench Press' }, { name: 'Smith Machine Bench Press' }])
  check('two kit versions of the named lift on one day: a question, never a pick', !!twoKits && 'ambiguous' in twoKits && twoKits.ambiguous.length === 2, twoKits)
  const saidKit = resolveExerciseOnDay('dumbbell bench press', [{ name: 'Barbell Bench Press' }, { name: 'Glute Bridge' }])
  check('an implement he SAID that the lift lacks is never his kit ("dumbbell bench press" is not the barbell one)', !(saidKit && 'index' in saidKit), saidKit)
  const twoSib = resolveExerciseOnSession({ exerciseArg: 'deadlifts', sayDay: 'Monday', planDayName: 'Monday', exercises: [{ name: 'Romanian Deadlifts' }, { name: 'Suitcase Deadlift' }, { name: 'Leg Press' }] })
  check('two siblings: both named, "or", and "Which one"', !twoSib.ok && /Romanian Deadlifts or Suitcase Deadlift rather than "deadlifts"/.test(twoSib.message) && /Which one do you mean\?/.test(twoSib.message), twoSib)
  // ...while the lift itself, named any of his ways, is still found (the rule must not turn every alias into a question).
  const OHP = [{ name: 'Overhead Press' }, { name: 'Push-Ups' }]
  for (const said of ['military press', 'standing press', 'overhead press', 'the overhead presses']) {
    const h = resolveExerciseOnDay(said, OHP)
    check(`"${said}" on a day with the Overhead Press is it`, !!h && 'index' in h && OHP[h.index].name === 'Overhead Press', h)
  }
  const DL = [{ name: 'Deadlifts' }, { name: 'Romanian Deadlifts' }]
  for (const [said, means] of [['conventional deadlifts', 'Deadlifts'], ['barbell deadlift', 'Deadlifts'], ['deadlifts', 'Deadlifts'], ['RDLs', 'Romanian Deadlifts']] as const) {
    const h = resolveExerciseOnDay(said, DL)
    check(`"${said}" on a day with both deadlifts is ${means}`, !!h && 'index' in h && DL[h.index].name === means, h)
  }
  const sibMsg = resolveExerciseOnSession({ exerciseArg: 'conventional deadlifts', sayDay: 'Monday', planDayName: 'Monday', exercises: RDL_DAY })
  check('the question names the sibling and asks if it is the one he means', !sibMsg.ok && sibMsg.reason === 'ambiguous_exercise' && /Romanian Deadlifts rather than/.test(sibMsg.message) && /Is that the one you mean\?/.test(sibMsg.message) && /conventional deadlifts/.test(sibMsg.message), sibMsg)
  const pr = resolveExerciseOnDay('the presses', LEG)
  check('"the presses" (an -es plural, which only the stem reaches) is the Leg Press', !!pr && 'index' in pr && LEG[pr.index].name === 'Leg Press', pr)
}

console.log('\n4. A refusal says WHICH part failed — the whole point\n')

const wrongDay = target('Friday', 'Barbell Squats')
check('an unknown day is named as the problem', !wrongDay.ok && wrongDay.reason === 'no_day', wrongDay)
check('...and the sentence quotes what was asked for', !wrongDay.ok && wrongDay.message.includes('Friday'), wrongDay)

const restDay = target('Wednesday', 'anything')
check('a rest day says it is a rest day', !restDay.ok && /rest day/.test(restDay.message), restDay)

// Was 'back squat': the gym's own word for the Barbell Squats on this day, so the alias table (rightly) finds it now.
const missing = target('today', 'bench press')
check('an exercise not on the day is named as the problem', !missing.ok && missing.reason === 'no_exercise', missing)
check('...AND THE MESSAGE LISTS WHAT IS ACTUALLY ON THE DAY — the thing "I couldn\'t find that" never did',
  !missing.ok && missing.message.includes('Barbell Squats') && missing.message.includes('Seated Calf Raises'), missing)

const ambiguous = target('today', 'Leg')
check('an ambiguous exercise asks which', !ambiguous.ok && ambiguous.reason === 'ambiguous_exercise', ambiguous)
check('...naming both', !ambiguous.ok && /Leg Swings and Leg Extensions/.test(ambiguous.message), ambiguous)

check('no refusal is the old catch-all sentence',
  [wrongDay, restDay, missing, ambiguous].every(r => !r.ok && !/couldn't find that on your current plan/.test(r.message)))

console.log('\n5. A resolved target keys off the PLAN\'s spelling, not the request\'s\n')

const ok = target('tue', 'squat')
check('resolved', ok.ok === true, ok)
check('the day comes back as the plan spells it', ok.ok && ok.dayName === 'Tuesday', ok)
check('the exercise too', ok.ok && ok.exerciseName === 'Barbell Squats', ok)
check('and the index is the plan\'s index, which is what the swap writes against',
  ok.ok && ok.exIndex === 1 && DAYS[1].exercises[ok.exIndex].name === 'Barbell Squats', ok)

console.log('\n6. The chat handler uses it, and says the reason out loud\n')

const chat = code('src/components/ChatAssistant.tsx')
// RE-ANCHORED 9 Oct 2026 (H15). These two pinned the MECHANISM —
// `resolveSwapTarget({` and the literal `dayArg || 'today'` — and that mechanism
// was the bug: it resolved the day against the plan's raw weekday rows, so a
// session moved to Friday read as "Friday is a rest day". The day is now
// resolved by session-ref.ts from the week strip's cells and the exercise by
// resolveExerciseOnSession. The PROPERTIES are unchanged and are what is held:
// the builder still resolves the exercise through this module, and an absent
// day still means today (asked of the resolver itself, not read off a line).
check('the swap builder resolves the exercise through swap-target', /resolveExerciseOnSession\(\{/.test(chat))
{
  const cells = [
    { date: '2026-10-08', dayName: 'Thursday', state: 'done', session: null },
    { date: '2026-10-09', dayName: 'Friday', state: 'due', session: { day: 'Friday', focus: 'Legs', exercises: [{ name: 'Barbell Squats' }] } },
  ] as unknown as Parameters<typeof sessionRefForDayArg>[1]['cells']
  const absent = sessionRefForDayArg('', { todayDate: '2026-10-09', cells, weekNumber: 1 })
  check('...defaulting an absent day to today, because "swap this exercise" names none',
    !('refusal' in absent) && absent.sayDay === 'Friday' && absent.date === '2026-10-09', absent)
}
check('...and no longer demands an exact name match on the plan',
  !/day\.exercises\.findIndex\(e => e\.name\.toLowerCase\(\) === oldItem\.toLowerCase\(\)\)/.test(chat))
check('the REPLACEMENT is resolved just as tolerantly',
  /resolveExerciseName\(newItem/.test(chat) && !/const newEntry = getExerciseEntry\(newItem\)/.test(chat))
check('every failure carries a reason instead of a bare null',
  /\{ ok: false; reason: string \}/.test(chat) && /else refusal = swap\.reason/.test(chat))
check('...and the generic sentence is only the last resort it always was',
  // Since 11 Oct 2026 (run 5, H27) the sentence is a named constant kept for a proposal the client does not know.
  /refusal \?\? UNKNOWN_PROPOSAL_REFUSAL/.test(chat) && /const UNKNOWN_PROPOSAL_REFUSAL = "I couldn't find that on your current plan/.test(chat))

console.log(failures === 0 ? '\nAll swap-target checks pass.\n' : `\n${failures} FAILED\n`)
process.exit(failures === 0 ? 0 : 1)
