// ---------------------------------------------------------------------------
// WHICH ONE THING IS WORTH A BUZZ IN SOMEONE'S POCKET
//
// Ashley chose notifications 17 Sep 2026 and ruled the scope in her own words:
// "Everything but the user should be able to toggle notifications on or off to
// reduce noise." All seven moments, each switchable, all on to begin with.
//
// WHAT THIS GATE IS FOR, and what it deliberately is not. It holds the
// DECISION — order, quiet hours, switches, and the fact that every sentence
// comes from the phrasebook. It cannot prove a notification ever arrives on a
// phone; nothing here can, and the plan doc says so. That proof is a real
// device with the app shut, in a later slice.
// ---------------------------------------------------------------------------

import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import {
  momentToRaise, liveMoments, MOMENT_KEYS, DEFAULT_MOMENT_SWITCHES,
  QUIET_BEFORE_HOUR, QUIET_AFTER_HOUR, NOT_LOGGED_AFTER_HOUR, COMEBACK_AFTER_DAYS,
  WORKOUT_REMINDER_BEFORE_HOUR, FOOD_NUDGE_AFTER_HOUR, MIN_HOURS_BETWEEN, momentsToRaise, dailyCap, REMINDER_FREQUENCIES, DEFAULT_FREQUENCY,
  type MomentFacts, type MomentKey,
} from '../src/lib/coach-moments'
import { coachMessage, coachMessageShortcut, coachShortcutLabel, coachMessageChips, SESSION_READY_CHIPS } from '../src/lib/coach-voice'
import * as serverMoments from '../supabase/functions/_shared/coach-moments'
// The second argument is this week's sessions done, out of one more planned (the weekly review's one number, his
// 13 Nov 2026 ruling: weekly consistency in place of the streak).
// A clash and a pattern have no words without their facts (25 Nov 2026), so the helper hands them one of each.
const notification = (k: string, week = 0, meals = 0) => coachMessage(k, { name: 'Ashley', weekDone: week, weekPlanned: week + 1, mealsLogged: meals, clash: { activity: 'Muay Thai', when: 'today', lift: null }, pattern: { kind: 'too_hard', times: 4 } })

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8')
/** Comments blanked before any ABSENCE check: a note about a removal would otherwise satisfy the check that it was removed. */
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

let failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}

/** A quiet afternoon with nothing live. Every case below moves ONE fact off this. */
const QUIET: MomentFacts = {
  localHour: 12, awaitingFeel: false, plannedToday: false, loggedToday: false,
  missedYesterday: false, daysSinceAnyLog: 0,
  blockJustEnded: false, beatTargetPending: false,
}

console.log('\n1. Silence is the default, and it is easy to reach')
{
  check('a day with nothing happening says nothing', momentToRaise(QUIET) === null, momentToRaise(QUIET))
  check('...and nothing is live on it', liveMoments(QUIET).length === 0, liveMoments(QUIET))
  // THE ONE RULE HERE THAT IS NOT ABOUT COACHING. A notification outside
  // waking hours is not accountability, it is a bad night's sleep.
  const loud: MomentFacts = { ...QUIET, awaitingFeel: true }
  check('a live moment does speak in the day', momentToRaise({ ...loud, localHour: 12 })?.key === 'session_feel')
  check('...but never before the morning',
    momentToRaise({ ...loud, localHour: QUIET_BEFORE_HOUR - 1 }) === null)
  check('...nor after the evening',
    momentToRaise({ ...loud, localHour: QUIET_AFTER_HOUR + 1 }) === null)
  // RE-ANCHORED 7 Nov 2026: the screen says "never after 9pm", so 9:30pm (hour 21) is quiet; the last hour that may
  // speak is 8pm. It allowed the whole 9pm hour before (the QA walk saw "Got twenty minutes?" at 9:30pm).
  check('...not even in the 9pm hour, which the screen promises is quiet',
    QUIET_AFTER_HOUR === 21 && momentToRaise({ ...loud, localHour: QUIET_AFTER_HOUR }) === null)
  check('...and the first morning hour and the last evening hour (8pm) are allowed',
    momentToRaise({ ...loud, localHour: QUIET_BEFORE_HOUR }) !== null
    && momentToRaise({ ...loud, localHour: QUIET_AFTER_HOUR - 1 }) !== null)
  // 3am is the case everyone pictures; pinned separately so a later change to
  // the window cannot quietly re-open it.
  check('...so 3am is silent whatever is going on', momentToRaise({
    ...QUIET, localHour: 3, awaitingFeel: true, missedYesterday: true,
    plannedToday: true, daysSinceAnyLog: 30, blockJustEnded: true, beatTargetPending: true,
  }) === null)
}

console.log('\n2. At most ONE thing, ever')
{
  // Three buzzes in a row is how a person learns to swipe without reading,
  // and the two that mattered go with the one that did not.
  const everything: MomentFacts = {
    localHour: 19, awaitingFeel: true, plannedToday: true, loggedToday: false,
    missedYesterday: true, daysSinceAnyLog: 0,
    blockJustEnded: true, beatTargetPending: true,
    logsMeals: true, mealsAccountedToday: 0, weekday: 6, weekSessionsDone: 2, weekSessionsPlanned: 4,
    pattern: { kind: 'too_hard', times: 4 },
  }
  // The morning reminder and the evening ones cannot share an hour, so "every
  // moment live at once" is every moment but the morning one, at 7pm — and
  // the morning one has its own case below.
  // A lapse (comeback, door open) and Sunday's plan the week cannot share this Saturday evening either; each has its own case.
  // The clash is a morning moment, like the plain reminder (25 Nov 2026); it has its own case below.
  // And on a review Saturday the review carries the pattern as its one change (25 Nov 2026), so the pattern waits.
  const eveningKeys = MOMENT_KEYS.filter(k => !['workout_today', 'load_clash', 'pattern_spotted', 'protein_short', 'comeback', 'door_open', 'plan_week'].includes(k))
  check('every evening moment really is live on this day', eveningKeys.every(k => liveMoments(everything).includes(k)),
    liveMoments(everything))
  const got = momentToRaise(everything)
  check('...and exactly one is raised', !!got && MOMENT_KEYS.includes(got.key), got)
  // ORDER IS THE BEHAVIOUR, so it is pinned by name rather than by index: the
  // finished session nobody has asked about outranks everything, because it is
  // the signal that goes stale fastest.
  check('...the one that goes stale fastest', got?.key === 'session_feel', got)
  check('...and the order is a declared list, not an accident of the switch',
    MOMENT_KEYS[0] === 'session_feel' && MOMENT_KEYS.indexOf('week_review') > MOMENT_KEYS.indexOf('missed_yesterday'),
    [...MOMENT_KEYS])
}

console.log('\n3. Each moment fires on its own fact, and only on it')
{
  const cases: [MomentKey, Partial<MomentFacts>][] = [
    ['session_feel', { awaitingFeel: true }],
    ['session_not_logged', { plannedToday: true, localHour: 19 }],
    ['missed_yesterday', { missedYesterday: true }],
    ['comeback', { daysSinceAnyLog: COMEBACK_AFTER_DAYS }],
    ['door_open', { daysSinceAnyLog: 14 }],
    ['week_review', { weekday: 6, localHour: 13, weekSessionsDone: 2, weekSessionsPlanned: 3 }],
    ['plan_week', { weekday: 0, localHour: 13 }],
    ['block_review', { blockJustEnded: true }],
    ['beat_target', { beatTargetPending: true }],
    ['workout_today', { plannedToday: true, localHour: 9 }],
    ['load_clash', { plannedToday: true, localHour: 9, todaySession: { name: 'Legs', lift: 'Barbell Squats', weight: '80kg' }, clash: { activity: 'Muay Thai', when: 'yesterday', lift: 'Barbell Squats' } }],
    ['pattern_spotted', { localHour: 14, pattern: { kind: 'too_hard', times: 4 } }],
    ['meal_not_logged', { logsMeals: true, mealsAccountedToday: 0, localHour: 19 }],
    ['protein_short', { proteinTargetG: 160, proteinEatenToday: 100, mealsAccountedToday: 3, localHour: 19 }],
  ]
  for (const [key, patch] of cases) {
    const live = liveMoments({ ...QUIET, ...patch })
    check(`${key} goes live on its own fact`, live.includes(key), live)
  }
  // EVERY KEY COVERED, derived rather than counted by hand — a new moment
  // added to MOMENT_KEYS and forgotten here fails this line.
  check('...and every declared moment was exercised',
    MOMENT_KEYS.every(k => cases.some(([c]) => c === k)), MOMENT_KEYS.filter(k => !cases.some(([c]) => c === k)))
}

console.log('\n4. The two that wait for the evening, because a morning nag is about nothing')
{
  const trainingDay: MomentFacts = { ...QUIET, plannedToday: true }
  // At 9am the only thing live is the MORNING reminder — never the evening
  // nudge or the streak, which would be a nag about a session not yet due.
  check('a session unlogged at 9am gets the morning reminder and nothing else',
    JSON.stringify(liveMoments({ ...trainingDay, localHour: 9 })) === '["workout_today"]',
    liveMoments({ ...trainingDay, localHour: 9 }))
  check('...and at 2pm nothing at all',
    liveMoments({ ...trainingDay, localHour: 14 }).length === 0, liveMoments({ ...trainingDay, localHour: 14 }))
  check('...and at the evening it does',
    liveMoments({ ...trainingDay, localHour: NOT_LOGGED_AFTER_HOUR }).includes('session_not_logged'))
  check('...and a logged session never does, however late',
    !liveMoments({ ...trainingDay, localHour: 22, loggedToday: true }).includes('session_not_logged'))
  // THE STREAK WENT (his ruling 13 Nov 2026, "Replace"): "don't break your streak" is the loss-framed nudge the
  // strategy rules out, so no evening message stakes a run at all.
  check('no moment puts a streak at stake', !(MOMENT_KEYS as readonly string[]).includes('streak_at_risk'), [...MOMENT_KEYS])
}

console.log('\n4b. The three of 4 Nov 2026: the morning reminder and the two food nudges')
{
  // THE MORNING REMINDER: a training day, nothing logged yet, before lunch.
  const day: MomentFacts = { ...QUIET, plannedToday: true }
  check(`the morning reminder speaks at ${QUIET_BEFORE_HOUR}am`, liveMoments({ ...day, localHour: QUIET_BEFORE_HOUR }).includes('workout_today'))
  check(`...up to ${WORKOUT_REMINDER_BEFORE_HOUR - 1}:00, and not at ${WORKOUT_REMINDER_BEFORE_HOUR}:00`,
    liveMoments({ ...day, localHour: WORKOUT_REMINDER_BEFORE_HOUR - 1 }).includes('workout_today')
    && !liveMoments({ ...day, localHour: WORKOUT_REMINDER_BEFORE_HOUR }).includes('workout_today'))
  check('...and the window is the morning, written down (before noon)', WORKOUT_REMINDER_BEFORE_HOUR === 12, WORKOUT_REMINDER_BEFORE_HOUR)
  check('...never on a rest day', !liveMoments({ ...QUIET, localHour: 9 }).includes('workout_today'))
  check('...never once she has logged (an early session is not reminded about)',
    !liveMoments({ ...day, localHour: 9, loggedToday: true }).includes('workout_today'))

  // THE MEAL NUDGE: only someone who logs meals, only in the evening, only
  // with fewer than two meals accounted for.
  const eater: MomentFacts = { ...QUIET, logsMeals: true, mealsAccountedToday: 0, localHour: FOOD_NUDGE_AFTER_HOUR }
  check('nothing logged by 7pm, from somebody who logs: the meal nudge', liveMoments(eater).includes('meal_not_logged'))
  check('...one meal logged still counts as unlogged', liveMoments({ ...eater, mealsAccountedToday: 1 }).includes('meal_not_logged'))
  check('...two do not', !liveMoments({ ...eater, mealsAccountedToday: 2 }).includes('meal_not_logged'))
  check('...somebody who never logs meals is never nagged to', !liveMoments({ ...eater, logsMeals: false }).includes('meal_not_logged'))
  check(`...and not before ${FOOD_NUDGE_AFTER_HOUR}:00, when the day is unfinished rather than unlogged`,
    !liveMoments({ ...eater, localHour: FOOD_NUDGE_AFTER_HOUR - 1 }).includes('meal_not_logged'))
  check('...and the evening is written down (7pm)', FOOD_NUDGE_AFTER_HOUR === 19, FOOD_NUDGE_AFTER_HOUR)

  // THE PROTEIN NUDGE: under 80% AND at least 20g short, with two meals logged.
  // Each threshold checked on a case where it BINDS (CLAUDE.md).
  const short: MomentFacts = { ...QUIET, localHour: 19, mealsAccountedToday: 3, proteinTargetG: 160 }
  check('127g of 160 (79%, 33g short) is behind', liveMoments({ ...short, proteinEatenToday: 127 }).includes('protein_short'))
  check('...129g of 160 (81%) is not', !liveMoments({ ...short, proteinEatenToday: 129 }).includes('protein_short'))
  check('...45g of 60 (75%, but only 15g short) is not — a small target, a small gap',
    !liveMoments({ ...short, proteinTargetG: 60, proteinEatenToday: 45 }).includes('protein_short'))
  check('...35g of 60 (58%, 25g short) is', liveMoments({ ...short, proteinTargetG: 60, proteinEatenToday: 35 }).includes('protein_short'))
  check('...one meal logged is the meal nudge\'s business, never "behind on protein"',
    !liveMoments({ ...short, mealsAccountedToday: 1, proteinEatenToday: 30 }).includes('protein_short'))
  check('...an unknown target (0) never says she is behind', !liveMoments({ ...short, proteinTargetG: 0, proteinEatenToday: 0 }).includes('protein_short'))
  check('...and not before the evening', !liveMoments({ ...short, localHour: 18, proteinEatenToday: 50 }).includes('protein_short'))
  check('a caller that knows nothing about food raises nothing about it',
    !liveMoments({ ...QUIET, localHour: 20 }).some(k => k === 'meal_not_logged' || k === 'protein_short'))

  // HER RULING, as numbers that cannot move by accident: three a day, three hours apart.
  // HER RULINGS, as numbers that cannot move by accident: three hours apart (4 Nov), and how many a day by her
  // own setting (6 Nov, "Three levels"): Light 1, Normal 3, Lots 5. Literal numbers, never read back off the table.
  check('at least 3 hours apart (her ruling of 4 Nov)', MIN_HOURS_BETWEEN === 3, MIN_HOURS_BETWEEN)
  check('Light is 1 a day, Normal 3, Lots 5 (her ruling of 6 Nov)',
    dailyCap('light') === 1 && dailyCap('normal') === 3 && dailyCap('lots') === 5, REMINDER_FREQUENCIES.map(f => dailyCap(f)))
  check('...three levels, Normal the default', JSON.stringify([...REMINDER_FREQUENCIES]) === '["light","normal","lots"]' && DEFAULT_FREQUENCY === 'normal')
  check('...and a setting never saved, or one the app does not know, reads as Normal: never asked is not "less"',
    dailyCap(undefined) === 3 && dailyCap(null) === 3 && dailyCap('loud') === 3 && dailyCap(5) === 3)
  check('...and Lots fits its five in the waking window at the three-hour gap (8, 11, 14, 17, 20)',
    QUIET_BEFORE_HOUR + (dailyCap('lots') - 1) * MIN_HOURS_BETWEEN <= QUIET_AFTER_HOUR)
  const screen = strip(read('src/components/RemindersSection.tsx'))
  check('...and the switches screen states the gap from the constant, the limit from her setting, never "once a day"',
    /\{MIN_HOURS_BETWEEN\}/.test(screen) && /frequencyLabel\(frequency\)\.detail/.test(screen) && !/once a day/i.test(screen))
  // ALL LIVE ONES, BEST FIRST — what the sender walks.
  const both = momentsToRaise({ ...eater, plannedToday: true }).map(m => m.key)
  check('the full list is in the declared order, the one-thing answer at its head',
    both[0] === momentToRaise({ ...eater, plannedToday: true })?.key && both.indexOf('session_not_logged') < both.indexOf('meal_not_logged'), both)
}

console.log('\n5. Quiet is counted in days, not guessed, and "never logged" is not a lapse')
{
  check(`${COMEBACK_AFTER_DAYS - 1} quiet days is not yet a lapse`,
    !liveMoments({ ...QUIET, daysSinceAnyLog: COMEBACK_AFTER_DAYS - 1 }).includes('comeback'))
  check(`${COMEBACK_AFTER_DAYS} days is`,
    liveMoments({ ...QUIET, daysSinceAnyLog: COMEBACK_AFTER_DAYS }).includes('comeback'))
  // NULL IS NOT A BIG NUMBER. Someone who has never logged anything has not
  // "gone quiet" — they have not started, which is a different conversation.
  check('somebody who has never logged is not treated as lapsed',
    !liveMoments({ ...QUIET, daysSinceAnyLog: null }).some(k => k === 'comeback' || k === 'door_open'))
}

console.log('\n6. The switches turn things OFF, and absent means on')
{
  const live: MomentFacts = { ...QUIET, awaitingFeel: true, missedYesterday: true }
  check('with nothing stored, it still speaks', momentToRaise(live, {})?.key === 'session_feel')
  check('...switching that one off falls through to the next',
    momentToRaise(live, { session_feel: false })?.key === 'missed_yesterday')
  check('...switching both off says nothing at all',
    momentToRaise(live, { session_feel: false, missed_yesterday: false }) === null)
  check('...and an explicit ON is the same as absent',
    momentToRaise(live, { session_feel: true })?.key === 'session_feel')
  // ASHLEY'S RULING, as a check: all of them, on to begin with.
  check('every moment is on by default',
    MOMENT_KEYS.every(k => DEFAULT_MOMENT_SWITCHES[k] === true), DEFAULT_MOMENT_SWITCHES)
  check('...and the defaults cover every moment, derived not listed',
    Object.keys(DEFAULT_MOMENT_SWITCHES).length === MOMENT_KEYS.length)
  // A MASTER OFF IS EVERY SWITCH OFF, not a separate rule to keep in step.
  const allOff = Object.fromEntries(MOMENT_KEYS.map(k => [k, false]))
  check('turning everything off is silent on the loudest possible day', momentToRaise({
    localHour: 19, awaitingFeel: true, plannedToday: true, loggedToday: false,
    missedYesterday: true, daysSinceAnyLog: 3, weekday: 6, weekSessionsPlanned: 4,
    blockJustEnded: true, beatTargetPending: true,
  }, allOff) === null)
}

console.log('\n7. Every word comes from the phrasebook')
{
  const src = strip(read('src/lib/coach-moments.ts'))
  // A NOTIFICATION IS THE COACH SPEAKING. A second place to write its words is
  // a second voice, and the half that drifts is the half nobody re-reads.
  check('the decider writes no sentences of its own',
    !/return\s*[`'"][a-z]/i.test(src.replace(/coachMessage\(/g, '')), src.match(/return\s*[`'"][a-z][^`'"]*/gi)?.slice(0, 3))
  check('...it asks the phrasebook', /coachMessage\(/.test(src))
  check('every moment has words', MOMENT_KEYS.every(k => notification(k).length > 0),
    MOMENT_KEYS.filter(k => !notification(k)))
  check('...and they all differ', new Set(MOMENT_KEYS.map(k => notification(k))).size === MOMENT_KEYS.length)
  // PROVING THAT DETECTOR: an unknown key must come back empty rather than
  // with something generic, so a new moment cannot ship in words nobody wrote.
  check('...while an unknown moment has none', notification('not_a_moment') === '')
  // A TEXT FROM YOUR COACH (6 Nov 2026): her name first, sentence case, and the same words on the phone and in the chat.
  check('every message opens with her name, "Hey Ashley, ..."', MOMENT_KEYS.every(k => notification(k).startsWith('Hey Ashley, ')),
    MOMENT_KEYS.map(k => notification(k)))
  check('...and with no name on the profile, just "Hey, ..." (never "Hey undefined" or "Hey null")',
    MOMENT_KEYS.every(k => coachMessage(k, { name: null, clash: { activity: 'Muay Thai', when: 'today', lift: null }, pattern: { kind: 'low_protein', days: 3 } }).startsWith('Hey, ') && coachMessage(k, { name: '  ', clash: { activity: 'Muay Thai', when: 'today', lift: null }, pattern: { kind: 'low_protein', days: 3 } }).startsWith('Hey, ')
      && !/undefined|null/.test(coachMessage(k, {}))))
  check('the check-in names when the session was: "how was the workout this morning?"',
    coachMessage('session_feel', { name: 'Ashley', finishedWhen: 'this morning' }) === 'Hey Ashley, how was the workout this morning?'
      && /earlier\?$/.test(coachMessage('session_feel', { name: 'Ashley' })), coachMessage('session_feel', { name: 'Ashley', finishedWhen: 'this morning' }))
  check('the morning reminder is her own example, "are you ready for your session today?"',
    notification('workout_today') === 'Hey Ashley, are you ready for your session today?', notification('workout_today'))
  check('the weekly review counts sessions, "5 of 6 sessions done", never days',
    /\b5 of 6 sessions done\b/.test(notification('week_review', 5)) && !/\bdays?\b/i.test(notification('week_review', 5)), notification('week_review', 5))
  check('the session and food messages carry their shortcut, the rest none',
    coachMessageShortcut('workout_today') === 'exercise' && coachMessageShortcut('session_not_logged') === 'exercise' && coachMessageShortcut('load_clash') === 'exercise'
      && coachMessageShortcut('meal_not_logged') === 'nutrition' && coachMessageShortcut('protein_short') === 'nutrition'
      && MOMENT_KEYS.filter(k => !['workout_today', 'session_not_logged', 'load_clash', 'meal_not_logged', 'protein_short'].includes(k)).every(k => coachMessageShortcut(k) === null))
  check('...worded as she chose: "Open today\'s session", "Open Nutrition"',
    coachShortcutLabel('exercise') === "Open today's session" && coachShortcutLabel('nutrition') === 'Open Nutrition')
  check('...and every moment raised carries its message and its shortcut',
    momentsToRaise({ ...QUIET, localHour: 9, plannedToday: true, name: 'Ashley' })[0]?.shortcut === 'exercise'
      && momentsToRaise({ ...QUIET, localHour: 9, plannedToday: true, name: 'Ashley' })[0]?.text === 'Hey Ashley, are you ready for your session today?')
  check('the weekly review is the only one carrying a number',
    /\b9\b/.test(notification('week_review', 9))
    // A pattern is said WITH its count (25 Nov 2026): "marked 4 lifts as too hard" is the fact, read off his own answers.
    && MOMENT_KEYS.filter(k => k !== 'week_review' && k !== 'pattern_spotted').every(k => !/\d/.test(notification(k, 9))),
    MOMENT_KEYS.map(k => notification(k, 9)))
  // The house voice, applied to a surface that arrives uninvited.
  check('...and none of them shouts', MOMENT_KEYS.every(k => !notification(k).includes('!')))
  // The meal nudge says what is true: nothing logged, or only one meal.
  check('the meal nudge has two wordings: nothing logged, and just one',
    notification('meal_not_logged', 0, 0) !== notification('meal_not_logged', 0, 1) && /one meal/.test(notification('meal_not_logged', 0, 1))
    && /nothing logged/i.test(notification('meal_not_logged', 0, 0)))
  // NO NAMED FOOD on the protein line: it cannot see her diet or allergies.
  check('the protein nudge names no food', !/chicken|egg|yog|shake|whey|milk|meat|fish|tofu|nut/i.test(notification('protein_short')), notification('protein_short'))
}

console.log('\n8. It is pure, so a server can ask it too')
{
  const src = strip(read('src/lib/coach-moments.ts'))
  // THE WHOLE POINT OF THE MODULE. A decision that reads a store, a clock or a
  // screen is one only the browser can make — and the browser is exactly where
  // the coach already can speak.
  check('it reads no clock of its own', !/Date\.now\(|new Date\(/.test(src), src.match(/new Date\([^)]*\)/g))
  check('...no database', !/supabase/i.test(src))
  check('...no browser', !/localStorage|window\.|document\./.test(src))
  // AT RUNTIME (a type-only import is erased: progression-options' OptionKey, Builder E15).
  check('...and imports only the phrasebook',
    [...src.matchAll(/^import (?!type ).*?from '([^']+)'/gm)].every(m => m[1] === './coach-voice'),
    [...src.matchAll(/^import (?!type ).*?from '([^']+)'/gm)].map(m => m[1]))
  // The same facts twice give the same answer — pinned by running it, because
  // a source check cannot see a hidden clock read inside a helper.
  const f: MomentFacts = { ...QUIET, localHour: 19, plannedToday: true }
  check('the same day answers the same way twice',
    JSON.stringify(momentToRaise(f)) === JSON.stringify(momentToRaise(f)))
}

console.log('\nThe session reminder carries the answers to its question (26 Nov 2026)')
{
  check('today\'s session reminder has the four answers to "ready for it?"', JSON.stringify(coachMessageChips('workout_today')) === JSON.stringify(SESSION_READY_CHIPS) && SESSION_READY_CHIPS.length === 4)
  check('...and the phone\'s server holds the same four, word for word', JSON.stringify(serverMoments.coachMessageChips('workout_today')) === JSON.stringify(coachMessageChips('workout_today')) && JSON.stringify(serverMoments.SESSION_READY_CHIPS) === JSON.stringify(SESSION_READY_CHIPS))
  check('...every other message\'s answers are the same on both sides too', ['load_clash', 'missed_yesterday', 'week_review', 'pattern_spotted', 'meal_not_logged'].every(k => JSON.stringify(serverMoments.coachMessageChips(k)) === JSON.stringify(coachMessageChips(k))))
  check('no message that carries answers carries exactly one', ['workout_today', 'load_clash', 'missed_yesterday', 'week_review'].every(k => coachMessageChips(k).length !== 1))
}

console.log(failures === 0 ? '\nOne decision, and a server could make it too.\n' : `\n${failures} check(s) FAILED.\n`)
process.exit(failures === 0 ? 0 : 1)
