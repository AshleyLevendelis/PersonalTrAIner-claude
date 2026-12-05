// ONE SET OFF TODAY'S LOG FROM THE CHAT: which set his words mean, or what to ask (Batch 2 item 4, 4 Dec 2026).
// The browser half is verify:chat-set-delete. Run with: npm run test:set-delete-chat
import { decideSetDelete, setLine } from '../src/lib/set-delete-chat'
import type { ExerciseSetLog } from '../src/lib/types'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) } }
const row = (name: string, n: number, kg: number, reps: number, extra: Partial<ExerciseSetLog> = {}): ExerciseSetLog => ({ user_id: 'u', date: '2026-12-04', exercise_name: name, exercise_id: name.toLowerCase().replace(/ /g, '-'), set_number: n, weight_kg: kg, reps_completed: reps, is_bodyweight: false, ...extra })
const LOGS = [row('Barbell Bench Press', 1, 80, 8), row('Barbell Bench Press', 2, 80, 8), row('Barbell Bench Press', 3, 80, 7), row('Barbell Bench Press', 1, 40, 8, { is_warmup: true }), row('Barbell Bench Press', 3, 60, 10, { drop_index: 1 }), row('Dumbbell Curls', 1, 12, 12)]
const pick = (ex: string, said: string) => decideSetDelete({ exercisePhrase: ex, userSaid: said, todayLogs: LOGS })
const at = (d: ReturnType<typeof pick>) => d.kind === 'delete' ? [d.row.exercise_name, d.row.set_number, !!d.row.is_warmup, d.row.drop_index ?? 0] : d.say

check('"delete my third set of bench": set 3, never its drop', JSON.stringify(at(pick('bench', 'delete my third set of bench'))) === JSON.stringify(['Barbell Bench Press', 3, false, 0]), at(pick('bench', 'delete my third set of bench')))
check('"set 2": set 2', JSON.stringify(at(pick('bench', 'take set 2 of bench off'))) === JSON.stringify(['Barbell Bench Press', 2, false, 0]))
check('"the last set": the last one on the log (a drop is part of its set, so the drop is the last row)', JSON.stringify(at(pick('bench', 'remove the last set of bench'))) === JSON.stringify(['Barbell Bench Press', 3, false, 1]), at(pick('bench', 'remove the last set of bench')))
check('"a set of bench": asked which, every set named with its numbers', /^Which set of Barbell Bench Press: Set 1 · 80 kg × 8, Set 2 · 80 kg × 8, Set 3 · 80 kg × 7 or Set 3 drop · 60 kg × 10\?$/.test(String(at(pick('bench', 'delete a set of bench')))), at(pick('bench', 'delete a set of bench')))
check('"my bench warm-up": the warm-up row', JSON.stringify(at(pick('bench', 'delete my bench warm-up'))) === JSON.stringify(['Barbell Bench Press', 1, true, 0]))
check('one set on the exercise: that set', JSON.stringify(at(pick('curls', 'take my curls set off'))) === JSON.stringify(['Dumbbell Curls', 1, false, 0]))
check('no exercise named with two logged: asked which exercise', /^Which exercise is the set on: Barbell Bench Press or Dumbbell Curls\?$/.test(String(at(pick('', 'delete the extra set')))))
check('an exercise not on today\'s log (the model\'s guess): asked, never a card', pick('squats', 'delete my squat set').kind === 'ask')
check('a name he gave that is not on today\'s log is asked about, never read as the one exercise there is', /^I can't see squats on today's log\./.test(String((decideSetDelete({ exercisePhrase: 'squats', userSaid: 'delete my squat set', todayLogs: [row('Dumbbell Curls', 1, 12, 12)] }) as { say?: string }).say)))
check('a set number that is not there: asked, naming what is', /^I can't see set 5 of Barbell Bench Press today\./.test(String(at(pick('bench', 'delete set 5 of bench')))))
check('nothing logged today: says so and where another day is handled', /^I can't see any sets logged today\./.test(String((decideSetDelete({ exercisePhrase: 'bench', userSaid: 'delete my bench set', todayLogs: [] }) as { say: string }).say)))
check('a bodyweight set and a hold read plainly', setLine(row('Pull-Ups', 1, 0, 8, { is_bodyweight: true })) === 'Set 1 · bodyweight × 8' && setLine(row('Plank', 2, 0, 40, { unit: 'seconds', is_bodyweight: true })) === 'Set 2 · 40 s')

// HIS WORDS NAME THE EXERCISE (the lead's review, 5 Dec 2026): the model's name only breaks a tie.
check('"delete my last set of bench" with the model naming curls: bench, from his words', (at(pick('curls', 'delete my last set of bench')) as unknown[])[0] === 'Barbell Bench Press', at(pick('curls', 'delete my last set of bench')))
check('"delete my squat set", only curls logged, the model saying curls: asked, never a curls set', decideSetDelete({ exercisePhrase: 'curls', userSaid: 'delete my squat set', todayLogs: [row('Dumbbell Curls', 1, 12, 12)] }).kind === 'ask')
check('"delete the last set", one exercise logged: that exercise\'s last set (no name needed)', (decideSetDelete({ exercisePhrase: '', userSaid: 'delete the last set', todayLogs: [row('Dumbbell Curls', 1, 12, 12), row('Dumbbell Curls', 2, 12, 10)] }) as { row?: ExerciseSetLog }).row?.set_number === 2)
check('two presses logged, "my last press set", the model says bench: the tie broken to bench', (() => { const L = [...LOGS, row('Overhead Press', 1, 40, 8)]; const d = decideSetDelete({ exercisePhrase: 'bench', userSaid: 'delete my last press set', todayLogs: L }); return d.kind === 'delete' && d.row.exercise_name === 'Barbell Bench Press' })())
check('...and with no model name, asked which of the two presses', /^Which exercise is the set on: Barbell Bench Press or Overhead Press\?$/.test(String((decideSetDelete({ exercisePhrase: '', userSaid: 'delete my last press set', todayLogs: [...LOGS, row('Overhead Press', 1, 40, 8)] }) as { say?: string }).say)))

check('"I typed the weight wrong, delete the last set", one exercise logged: that exercise\'s last set, never "I can\'t see"', (() => { const d = decideSetDelete({ exercisePhrase: '', userSaid: 'I typed the weight wrong, delete the last set', todayLogs: [row('Dumbbell Curls', 1, 12, 12), row('Dumbbell Curls', 2, 12, 10)] }); return d.kind === 'delete' && d.row.set_number === 2 })(), decideSetDelete({ exercisePhrase: '', userSaid: 'I typed the weight wrong, delete the last set', todayLogs: [row('Dumbbell Curls', 1, 12, 12), row('Dumbbell Curls', 2, 12, 10)] }))

const ONE = [row('Barbell Bench Press', 1, 80, 8), row('Barbell Bench Press', 2, 80, 8)]
check('"my back gave out, delete the last set", only bench logged: the default (bench\'s last set)', (() => { const d = decideSetDelete({ exercisePhrase: '', userSaid: 'my back gave out, delete the last set', todayLogs: ONE }); return d.kind === 'delete' && d.row.set_number === 2 })())
check('"delete my farmer\'s walk set", only bench logged: asked, never a bench set', decideSetDelete({ exercisePhrase: '', userSaid: "delete my farmer's walk set", todayLogs: ONE }).kind === 'ask')
check('"delete my squt set" (a typo), only bench logged: asked, never a bench set', decideSetDelete({ exercisePhrase: '', userSaid: 'delete my squt set', todayLogs: ONE }).kind === 'ask')

// Each check on its own (a MISSED mutation each: the cases above ask for a set number anyway).
check('"delete the last farmer\'s walk I logged" (a catalogue phrase, no "set" beside it), only bench logged: "I can\'t see", never bench', (() => { const d = decideSetDelete({ exercisePhrase: '', userSaid: "delete the last farmer's walk I logged", todayLogs: ONE }); return d.kind === 'ask' && /I can't see/.test(d.say) })(), decideSetDelete({ exercisePhrase: '', userSaid: "delete the last farmer's walk I logged", todayLogs: ONE }))
check('"delete my last squt set" (a word where an exercise goes), only bench logged: "I can\'t see", never bench', (() => { const d = decideSetDelete({ exercisePhrase: '', userSaid: 'delete my last squt set', todayLogs: ONE }); return d.kind === 'ask' && /I can't see/.test(d.say) })(), decideSetDelete({ exercisePhrase: '', userSaid: 'delete my last squt set', todayLogs: ONE }))

// Words about the set, never an exercise (the lead's follow-up), each where an exercise could go ("the X set").
for (const w of ['wrong', 'extra', 'first', 'second', 'duplicate', 'warm', 'working', 'last', 'this', 'that'])
  check(`"delete the ${w} set", one exercise logged: never "I can't see ${w}"`, !/I can't see/.test(String((decideSetDelete({ exercisePhrase: '', userSaid: `delete the ${w} set`, todayLogs: ONE }) as { say?: string }).say ?? '')), decideSetDelete({ exercisePhrase: '', userSaid: `delete the ${w} set`, todayLogs: ONE }))

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) process.exit(1)
