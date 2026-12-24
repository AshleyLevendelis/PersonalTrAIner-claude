// EXAMPLE FACTS for test:coach-says and test:reminder-writer: one of each shape a finding comes in (test:coach-findings
// proves the shapes against the engine). The words are never written here: coach-says.ts makes them.
import type { FactData, LiftSaid, NextSaid, SaidFinding } from '../src/lib/coach-says'

export const TODAY = '2026-11-09' // a Monday
export const TOMORROW = '2026-11-10'
export const SATURDAY = '2026-11-14'
const lift = (name: string, set: string, on: string): LiftSaid => ({ name, set, on })
export const BENCH = lift('Barbell Bench Press', 'bench', 'bench')
export const SQUAT = lift('Barbell Squats', 'squat', 'squats')
export const CHIN = lift('Chin-Ups', 'chin-up', 'chin-ups')
const DB = lift('Dumbbell Shoulder Press', 'dumbbell shoulder press', 'dumbbell shoulder press')
const HELPED = lift('Pull-Ups (Assisted)', 'assisted pull-up', 'assisted pull-ups')
const kg = (words: string, way: NextSaid['way'], low: number, high: number, more: Partial<NextSaid> = {}): NextSaid => ({ w: { k: 'load', words }, way, low, high, ...more })
const body = (low: number, high: number, more: Partial<NextSaid> = {}): NextSaid => ({ w: { k: 'body', words: 'bodyweight' }, way: 'same', low, high, ...more })
const load = (words: string) => ({ k: 'load' as const, words })

export interface Sample { name: string; f: SaidFinding; today: string; /** Data paths the sentence can do without. */ optional?: string[] }
const s = <K extends keyof FactData>(name: string, id: K, data: FactData[K], o: { forDate?: string; today?: string; optional?: string[] } = {}): Sample =>
  ({ name, f: { id, subject: 'x', state: 'y', forDate: o.forDate ?? TODAY, data: data as unknown as Record<string, unknown> }, today: o.today ?? TODAY, optional: o.optional })

export const SAMPLES: Sample[] = [
  s('two short nights', 'short_nights', { nights: 2, lift: SQUAT }, { optional: ['lift'] }),
  s('raised resting heart rate', 'raised_rhr', { above: 7, usual: 54, mornings: 3, lift: SQUAT }, { optional: ['lift'] }),
  s('a class the day before', 'class_clash', { activity: 'Muay Thai', when: 'day_before', lift: SQUAT }),
  s('a class the same day', 'class_clash', { activity: 'Muay Thai', when: 'same_day', lift: SQUAT }),
  s('a class today, squats tomorrow', 'class_clash', { activity: 'Muay Thai', when: 'day_before', lift: SQUAT }, { forDate: TOMORROW }),
  s('a class with squats tomorrow', 'class_clash', { activity: 'Muay Thai', when: 'same_day', lift: SQUAT }, { forDate: TOMORROW }),
  s('too hard three times', 'too_hard', { from: 'lifts', times: 3, sessions: 2, lifts: ['bench', 'chin-ups'] }),
  s('too hard five times, on more lifts than it names', 'too_hard', { from: 'lifts', times: 5, sessions: 3, lifts: ['bench', 'chin-ups', 'squats'], more: true }, { optional: ['more'] }),
  s('two rough sessions', 'too_hard', { from: 'sessions', rough: 2 }),
  s('three hard sessions', 'too_hard', { from: 'sessions', rough: 0 }),
  s('short set, short rest', 'short_set', { lift: BENCH, last: 5, short: 3, low: 8, reps: [8, 8, 5], fell: true, rest: { gap: 90, want: 120 } }),
  s('short set, full rest', 'short_set', { lift: BENCH, last: 5, short: 3, low: 8, reps: [8, 8, 5], fell: true, rest: null, next: kg('80kg', 'same', 8, 10) }),
  s('short set, down a step', 'short_set', { lift: BENCH, last: 4, short: 4, low: 8, reps: [8, 7, 4], fell: false, rest: null, next: kg('77.5kg', 'down', 8, 10) }),
  s('no set reached it: the card steps down', 'short_set', { lift: BENCH, last: 5, short: 3, low: 8, reps: [7, 6, 5], fell: false, rest: null, next: kg('77.5kg', 'down', 8, 10) }),
  s('no set reached it: the card does not step down enough', 'short_set', { lift: BENCH, last: 2, short: 6, low: 8, reps: [3, 2, 2], fell: false, lighter: '65kg', rest: null, next: kg('77.5kg', 'down', 8, 10) }, { optional: ['lighter'] }),
  s('no set reached it: the card holds, a lighter one offered', 'short_set', { lift: BENCH, last: 4, short: 4, low: 8, reps: [6, 5, 4], fell: false, lighter: '75kg', rest: null, next: kg('80kg', 'same', 8, 10) }, { optional: ['lighter'] }),
  s('no set reached it: an easier version', 'short_set', { lift: CHIN, last: 1, short: 9, low: 10, reps: [2, 2, 1], fell: false, swap: true, rest: null, next: body(10, 12) }, { optional: ['swap'] }),
  s('no set reached it: a belt comes down a little', 'short_set', { lift: CHIN, last: 3, short: 3, low: 6, reps: [4, 4, 3], fell: false, rest: null, next: { w: { k: 'belt', words: '+7.5kg' }, way: 'down', low: 6, high: 8 } }),
  s('no set reached it: a belt far too heavy', 'short_set', { lift: CHIN, last: 1, short: 5, low: 6, reps: [2, 1, 1], fell: false, swap: true, rest: null, next: { w: { k: 'belt', words: '+2.5kg' }, way: 'down', low: 6, high: 8 } }, { optional: ['swap'] }),
  s('no set reached it: the belt comes off', 'short_set', { lift: CHIN, last: 1, short: 5, low: 6, reps: [1, 1, 1], fell: false, swap: true, rest: null, next: body(6, 8, { way: 'down' }) }, { optional: ['swap'] }),
  s('no set reached it, before a lighter week', 'short_set', { lift: BENCH, last: 4, short: 4, low: 8, reps: [6, 5, 4], fell: false, rest: null, next: kg('57.5kg', 'down', 8, 10, { lighterWeek: true }) }, { optional: ['next.lighterWeek'] }),
  s('short set, per hand', 'short_set', { lift: DB, last: 6, short: 2, low: 8, reps: [8, 8, 6], fell: true, rest: null, next: kg('24kg per hand', 'same', 8, 10) }),
  s('short set, bodyweight', 'short_set', { lift: CHIN, last: 3, short: 3, low: 6, reps: [6, 6, 3], fell: true, rest: null, next: body(6, 8) }),
  s('short set, a belt', 'short_set', { lift: CHIN, last: 3, short: 3, low: 6, reps: [6, 6, 3], fell: true, rest: null, next: { w: { k: 'belt', words: '+10kg' }, way: 'same', low: 6, high: 8 } }),
  s('short set, with help', 'short_set', { lift: HELPED, last: 5, short: 3, low: 8, reps: [8, 8, 5], fell: true, rest: null, next: { w: { k: 'help', words: '25kg of help' }, way: 'same', low: 8, high: 10 } }),
  s('short set, a band', 'short_set', { lift: lift('Band Lat Pulldown', 'band lat pulldown', 'band lat pulldown'), last: 7, short: 3, low: 10, reps: [10, 10, 7], fell: true, rest: null, next: { w: { k: 'band', words: 'band' }, way: 'same', low: 10, high: 12 } }),
  s('short set, a long way off', 'short_set', { lift: CHIN, last: 7, short: 3, low: 10, reps: [9, 8, 7], fell: false, rest: null, next: body(10, 12) }),
  s('short set before a lighter week, next week', 'short_set', { lift: BENCH, last: 5, short: 3, low: 8, reps: [8, 8, 5], fell: true, rest: null, next: kg('57.5kg', 'down', 8, 10, { lighterWeek: true, nextWeek: true }) }, { optional: ['next.lighterWeek', 'next.nextWeek'] }),
  s('short set before a lighter week', 'short_set', { lift: BENCH, last: 5, short: 3, low: 8, reps: [8, 8, 5], fell: true, rest: null, next: kg('60kg', 'down', 8, 10, { lighterWeek: true }) }, { optional: ['next.lighterWeek'] }),
  s('short set, held back', 'short_set', { lift: BENCH, last: 5, short: 3, low: 8, reps: [8, 8, 5], fell: true, rest: null, next: kg('40kg', 'same', 8, 10), careful: true }),
  s('stuck, how it felt', 'stuck_lift', { lift: BENCH, weight: '80kg', sessions: 3, option: 'tell_effort', repsTop: 8, easy: 'search' }, { optional: ['repsTop', 'easy'] }),
  s('stuck, how it felt, one step', 'stuck_lift', { lift: BENCH, weight: '80kg', sessions: 3, option: 'tell_effort', repsTop: 8, easy: 'step' }, { optional: ['repsTop', 'easy'] }),
  s('stuck, add a rep', 'stuck_lift', { lift: SQUAT, weight: '100kg', sessions: 4, option: 'add_a_rep', repsTop: 6 }, { optional: ['repsTop'] }),
  s('stuck, a step down', 'stuck_lift', { lift: SQUAT, weight: '100kg', sessions: 4, option: 'step_down', repsTop: 6, lighter: '97.5kg' }, { optional: ['repsTop', 'lighter'] }),
  s('easy session ran hard', 'easy_ran_hard', { line: "Today's Easy jog was planned easy, and your heart rate averaged 158, which is zone 4 for you." }),
  s('yesterday not logged', 'not_logged', { session: 'Push', weights: true }, { forDate: '2026-11-08', optional: ['session', 'weights'] }),
  s('a walk not logged', 'not_logged', { session: 'Walk' }, { forDate: '2026-11-08', optional: ['session'] }),
  s('today not logged', 'not_logged', { session: 'Push', weights: true }, { optional: ['session', 'weights'] }),
  s('a heaviest', 'new_best', { lift: BENCH, best: { k: 'heaviest', words: '82.5kg', count: 8, unit: 'reps' }, next: kg('82.5kg', 'same', 6, 8) }, { optional: ['best.count', 'best.unit', 'best.k'] }),
  s('a best set at a lighter weight', 'new_best', { lift: BENCH, best: { k: 'set', words: '95kg', count: 8, unit: 'reps' }, next: kg('97.5kg', 'up', 6, 8) }, { optional: ['best.count', 'best.unit', 'best.k', 'next.low', 'next.high'] }),
  s('a best past what the card asked', 'new_best', { lift: BENCH, best: { k: 'heaviest', words: '85kg', count: 7, unit: 'reps' }, next: kg('85kg', 'same', 6, 8), asked: '82.5kg' }, { optional: ['best.count', 'best.unit', 'best.k', 'asked'] }),
  s('a best, then a lighter week', 'new_best', { lift: BENCH, best: { k: 'heaviest', words: '82.5kg', count: 8, unit: 'reps' }, next: kg('60kg', 'down', 6, 8, { lighterWeek: true }) }, { optional: ['best.count', 'best.unit', 'best.k', 'next.lighterWeek'] }),
  s('a best, and the card asks', 'new_best', { lift: BENCH, best: { k: 'heaviest', words: '82.5kg', count: 11, unit: 'reps' }, next: kg('85kg', 'up', 6, 8, { choose: ['85kg', '87.5kg'] }) }, { optional: ['best.count', 'best.unit', 'best.k', 'next.choose'] }),
  s('a belt best', 'new_best', { lift: CHIN, best: { k: 'belt', words: '+10kg', count: 6 }, next: { w: { k: 'belt', words: '+10kg' }, way: 'same', low: 6, high: 8 } }, { optional: ['best.count', 'best.k'] }),
  s('a reps best', 'new_best', { lift: lift('Push-Ups', 'push-up', 'push-ups'), best: { k: 'reps', words: '14 reps' }, next: body(12, 15) }, { optional: ['best.k'] }),
  s('a hold best, his own workout', 'new_best', { lift: lift('Plank', 'plank', 'plank'), best: { k: 'hold', words: '70 seconds' }, own: true }, { optional: ['best.k'] }),
  s('all at the top, answered', 'all_top', { lift: BENCH, sets: 3, top: 8, next: kg('82.5kg', 'up', 6, 8), effortKnown: true }, { optional: ['effortKnown'] }),
  s('all at the top, and a best', 'all_top', { lift: BENCH, sets: 3, top: 8, next: kg('85kg', 'up', 6, 8), effortKnown: true, best: { k: 'heaviest', words: '82.5kg' } }, { optional: ['effortKnown', 'best'] }),
  s('all at the top, and the most reps', 'all_top', { lift: CHIN, sets: 3, top: 8, next: body(6, 9), effortKnown: true, best: { k: 'reps', words: '8 reps' } }, { optional: ['effortKnown', 'best'] }),
  s('all at the top, then a lighter week', 'all_top', { lift: SQUAT, sets: 3, top: 8, next: kg('62.5kg', 'down', 8, 10, { lighterWeek: true, nextWeek: true }), effortKnown: true }, { optional: ['effortKnown', 'next.nextWeek'] }),
  s('all at the top, not answered', 'all_top', { lift: BENCH, sets: 3, top: 8, next: kg('82.5kg', 'up', 6, 8), effortKnown: false }, { optional: ['effortKnown'] }),
  s('all past the top, and the card asks', 'all_top', { lift: DB, sets: 3, top: 10, past: true, next: kg('26kg per hand', 'up', 8, 10, { choose: ['26kg per hand', '28kg per hand'] }), effortKnown: true }, { optional: ['past', 'effortKnown', 'next.choose'] }),
  s('all at the top, bodyweight', 'all_top', { lift: CHIN, sets: 3, top: 8, next: body(6, 9), effortKnown: true }, { optional: ['effortKnown'] }),
  s('all at the top, a belt offered', 'all_top', { lift: CHIN, sets: 3, top: 8, next: body(6, 8, { offer: '+2.5kg' }), effortKnown: true }, { optional: ['effortKnown'] }),
  s('all at the top, less help', 'all_top', { lift: HELPED, sets: 3, top: 10, next: { w: { k: 'help', words: '20kg of help' }, way: 'up', low: 8, high: 10 }, effortKnown: true }, { optional: ['effortKnown'] }),
  s('before: the same weight', 'before_session', { session: 'Push', lift: BENCH, sets: 3, last: { when: 'last', w: load('80kg'), reps: [8, 8, 7] }, next: kg('80kg', 'same', 6, 8, { promise: true }) }, { forDate: TOMORROW, optional: ['next.promise'] }),
  s('before: a step up, today', 'before_session', { session: 'Push', lift: BENCH, sets: 3, last: { when: 'last', w: load('80kg'), reps: [8, 8, 8] }, next: kg('82.5kg', 'up', 6, 8) }),
  s('before: two reps off going up', 'before_session', { session: 'Push', lift: BENCH, sets: 3, last: { when: 'last', w: load('90kg'), reps: [8, 7, 7] }, next: kg('90kg', 'same', 6, 8, { promise: true }), toGo: 2 }, { forDate: TOMORROW, optional: ['next.promise', 'toGo'] }),
  s('before: a last set that fell a long way', 'before_session', { session: 'Push', lift: BENCH, sets: 3, last: { when: 'last', w: load('80kg'), reps: [7, 7, 3] }, next: kg('80kg', 'same', 6, 8), far: { got: 3, fell: true } }, { forDate: TOMORROW, optional: ['far'] }),
  s('before: ...on a short rest', 'before_session', { session: 'Push', lift: BENCH, sets: 3, last: { when: 'last', w: load('80kg'), reps: [7, 7, 3] }, next: kg('80kg', 'same', 6, 8), far: { got: 3, fell: true, restWant: 120 } }, { optional: ['far'] }),
  s('before: ...and the weight comes down', 'before_session', { session: 'Push', lift: BENCH, sets: 3, last: { when: 'last', w: load('80kg'), reps: [5, 4, 3] }, next: kg('75kg', 'down', 6, 8), far: { got: 3, fell: false } }, { optional: ['far'] }),
  s('before: ...at bodyweight', 'before_session', { session: 'Pull', lift: CHIN, sets: 3, last: { when: 'last', w: { k: 'body', words: 'bodyweight' }, reps: [7, 7, 3] }, next: body(6, 8), far: { got: 3, fell: true } }, { optional: ['far'] }),
  s('before: a step down', 'before_session', { session: 'Push', lift: BENCH, sets: 3, last: { when: 'last', w: load('80kg'), reps: [4, 4, 3] }, next: kg('77.5kg', 'down', 6, 8) }),
  s('before: bodyweight', 'before_session', { session: 'Pull', lift: CHIN, sets: 3, last: { when: 'last', w: { k: 'body', words: 'bodyweight' }, reps: [8, 7, 6] }, next: body(6, 8) }, { forDate: TOMORROW }),
  s('before: bodyweight, a long way off', 'before_session', { session: 'Pull', lift: CHIN, sets: 3, last: { when: 'last', w: { k: 'body', words: 'bodyweight' }, reps: [5, 4, 4] }, next: body(10, 12) }),
  s('before: held after a hard one', 'before_session', { session: 'Push', lift: BENCH, sets: 3, last: { when: 'last', w: load('80kg'), reps: [8, 7, 7] }, next: kg('80kg', 'same', 6, 7) }),
  s('before: a belt offered', 'before_session', { session: 'Pull', lift: CHIN, sets: 3, last: { when: 'last', w: { k: 'body', words: 'bodyweight' }, reps: [8, 8, 8] }, next: body(6, 8, { offer: '+2.5kg' }) }, { optional: ['next.offer'] }),
  s('before: with help', 'before_session', { session: 'Pull', lift: HELPED, sets: 3, last: { when: 'last', w: { k: 'body', words: 'bodyweight' }, reps: [10, 9, 8] }, next: { w: { k: 'help', words: '25kg of help' }, way: 'same', low: 8, high: 10 } }),
  s('before: sets that climb', 'before_session', { session: 'Lower Body Strength', lift: SQUAT, sets: 3, last: { when: 'last', w: load('100kg'), reps: [5, 5, 4], top: { words: '100kg', reps: 4 } }, next: kg('102.5kg', 'up', 3, 5, { climbs: true }) }, { optional: ['next.climbs', 'last.top'] }),
  s('before: a lighter week', 'before_session', { session: 'Push', lift: BENCH, sets: 2, last: { when: 'last', w: load('82.5kg'), reps: [8, 7, 7] }, next: kg('57.5kg', 'down', 6, 8, { lighterWeek: true }) }, { forDate: TOMORROW, optional: ['next.lighterWeek'] }),
  s('before: the lighter week\'s second day', 'before_session', { session: 'Push', lift: BENCH, sets: 2, last: { when: 'before_deload', w: load('82.5kg'), reps: [8, 7, 7] }, next: kg('57.5kg', 'down', 6, 8, { lighterWeek: true }) }, { optional: ['next.lighterWeek'] }),
  s('before: a new block', 'before_session', { session: 'Push', lift: BENCH, sets: 3, last: { when: 'before_deload', w: load('82.5kg'), reps: [8, 7, 7] }, next: kg('85kg', 'up', 5, 7, { newBlock: true }) }, { forDate: TOMORROW, optional: ['next.newBlock'] }),
  s('before: a new block already spoken of', 'before_session', { session: 'Lower Body Strength', lift: SQUAT, sets: 3, last: { when: 'before_deload', w: load('100kg'), reps: [8, 7, 7] }, next: kg('105kg', 'up', 4, 6, { newBlock: true, blockSaid: true }) }, { optional: ['next.newBlock', 'next.blockSaid'] }),
  s('before: the testing week behind him', 'before_session', { session: 'Push', lift: BENCH, sets: 3, last: { when: 'testing', w: load('70kg'), reps: [10, 9, 9] }, next: kg('72.5kg', 'up', 8, 10) }),
  s('before: the card asks', 'before_session', { session: 'Push', lift: BENCH, sets: 3, last: { when: 'last', w: load('80kg'), reps: [11, 11, 11] }, next: kg('82.5kg', 'up', 6, 8, { choose: ['82.5kg', '85kg'] }) }, { optional: ['next.choose'] }),
  s('before: a range too wide to aim at', 'before_session', { session: 'Push', lift: DB, sets: 3, last: { when: 'last', w: load('10kg per hand'), reps: [19, 19, 19] }, next: kg('12kg per hand', 'up', 6, 19) }),
  s('before: pregnant', 'before_session', { session: 'Full Body', lift: lift('Goblet Squats', 'goblet squat', 'goblet squats'), sets: 3, last: { when: 'last', w: load('16kg'), reps: [10, 10, 9] }, next: kg('16kg', 'same', 8, 10), gentle: true }, { optional: ['gentle'] }),
  s('before: pregnant, and last time came in short', 'before_session', { session: 'Full Body', lift: SQUAT, sets: 3, last: { when: 'last', w: load('40kg'), reps: [8, 7, 5] }, next: kg('40kg', 'same', 8, 10), gentle: true }, { optional: ['gentle'] }),
  s('before: up since the block began', 'before_session', { session: 'Push', lift: BENCH, sets: 3, last: { when: 'last', w: load('80kg'), reps: [8, 7, 6] }, next: kg('80kg', 'same', 6, 8, { promise: true }), since: { words: '72.5kg' } }, { optional: ['next.promise', 'since'] }),
  s('a walk-run with longer running stretches', 'run_ahead', { session: 'Walk-run', stretch: { rounds: 6, run: '2 minutes', walk: '90 seconds' }, was: '90 seconds' }, { forDate: TOMORROW }),
  s('the first run with no walking', 'run_ahead', { session: 'Run', minutes: 19, first: true, was: '7 minutes' }, { forDate: TOMORROW, optional: ['first'] }),
  s('the longest run yet', 'run_ahead', { session: 'Long run', minutes: 44, effort: 'easy', longest: 40 }),
  s('the harder run', 'run_ahead', { session: 'Tempo run', minutes: 30, effort: 'steady', longest: 40 }),
  s('a short run before a race', 'run_ahead', { session: 'Run', minutes: 25, effort: 'easy', longest: 60, taper: true }, { optional: ['taper'] }),
  s('the longest run done', 'run_done', { minutes: 44, longest: 40, next: { on: 'Wednesday', minutes: 25, easy: true } }, { optional: ['next.easy'] }),
  s('the plan finished', 'plan_done', { weeks: 16, lift: SQUAT, was: '75kg', now: '102.5kg' }, { optional: ['lift', 'was', 'now'] }),
  s('the week, a best and a lift nearly there', 'week', { monday: TODAY, done: 3, planned: 4, onPlan: true, bests: [{ on: 'squats', words: '100kg', count: 5, unit: 'reps' }], act: { k: 'near', lift: lift('Seated Cable Row', 'seated cable row', 'seated cable row'), reps: 1, goal: 10 } }, { today: SATURDAY, optional: ['onPlan', 'bests.0', 'bests.0.count', 'bests.0.unit'] }),
  s('the week, nothing but on plan', 'week', { monday: TODAY, done: 4, planned: 4, onPlan: true, bests: [], act: { k: 'near', lift: SQUAT, reps: 2, goal: 6 } }, { today: SATURDAY }),
  s('the week, a best and a stuck lift', 'week', { monday: TODAY, done: 2, planned: 4, onPlan: false, bests: [{ on: 'squats', words: '100kg', count: 5, unit: 'reps' }], act: { k: 'stuck', stuck: { lift: BENCH, weight: '80kg', sessions: 3, option: 'step_down', lighter: '77.5kg' } } }, { today: SATURDAY, optional: ['onPlan', 'bests.0.count', 'bests.0.unit', 'act.stuck.lighter'] }),
  s('a block done, heavier', 'block_done', { from: TODAY, until: '2026-11-11', lift: SQUAT, was: { words: '80kg', reps: 6 }, now: { words: '87.5kg', reps: 6 }, next: { words: '90kg', low: 4, high: 6 } }),
  s('a block done, more reps', 'block_done', { from: TODAY, until: '2026-11-11', lift: SQUAT, was: { words: '80kg', reps: 6 }, now: { words: '80kg', reps: 9 }, next: { words: '85kg', low: 4, high: 6, about: true } }, { optional: ['next.about'] }),
  s('a block done, and another lift takes over', 'block_done', { from: TODAY, until: '2026-11-11', lift: SQUAT, was: { words: '80kg', reps: 6 }, now: { words: '87.5kg', reps: 6 }, next: { lift: lift('Front Squat', 'front squat', 'front squat'), words: '70kg', low: 4, high: 6, about: true } }, { today: '2026-11-07', optional: ['next.about', 'next.lift'] }),
  s('protein low', 'protein_low', {}),
  s('protein low, no snack on their plan', 'protein_low', { noSnack: true }, { optional: ['noSnack'] }),
]
