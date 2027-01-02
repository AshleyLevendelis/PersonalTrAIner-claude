// test:exercises-home. The exercises only the session sheets pick (src/lib/exercise-sheet-rows.ts; docs/plans/exercises-850.md, batch 1).
// 1 every row is whole and its words are its own; 2 the hard stops hold on each, on every road, against a table written here by hand;
// 3 found, added and logged; 4 priced, or no weight, never a silent one; 5 the sheets: who gets one and who never does; 6 the straps tick;
// 7 the old generator never sees one.
import { readFileSync } from 'fs'
import { EXERCISE_DATABASE, getExerciseEntry, getExerciseId, getMovementFamily, isContraindicatedFor, isIndicatedFor, muscleGroupsOf, searchExerciseCatalogByWords, searchExercisesToLog } from '../src/lib/exercise-db'
import { SHEET_ROWS } from '../src/lib/exercise-sheet-rows'
import { NEAR_COPIES } from '../src/lib/exercise-near-copies'
import { getConstrainedPool, getFlaggedJoints, isEquipmentAllowed } from '../src/lib/exercise-plan'
import { PREGNANCY_LATE_EXCLUDED, pregnancyExclusion } from '../src/lib/pregnancy-rules'
import { tooHardYet } from '../src/lib/first-block'
import { swapHardStop } from '../src/lib/swap-advice'
import { resolveAdditionAnywhere } from '../src/lib/exercise-add-candidates'
import { isExternallyLoaded, prescribeLoad } from '../src/lib/load-prescription'
import { kitItemsFor, kitStatementInUserWords } from '../src/lib/kit-list'
import { blueprintBlocks, type BlueprintRow, type BlueprintWeek } from '../src/lib/blueprint-week'
import { SLOTS, type SlotId } from '../src/lib/session-blueprints'
import type { UserProfile } from '../src/lib/types'

let ran = 0, failed = 0
const check = (name: string, bad: string[] | boolean, detail: unknown = '') => {
  ran++
  const faults = Array.isArray(bad) ? bad : bad ? [] : [String(JSON.stringify(detail) ?? 'no')]
  if (faults.length === 0) console.log(`  ok: ${name}`)
  else { failed++; console.log(`  FAIL: ${name}: ${faults.length} e.g. ${faults.slice(0, 5).join(' | ').slice(0, 700)}`) }
}
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const person = (over: Partial<UserProfile> = {}, days = [0, 2, 4]): UserProfile => ({
  id: 'home', age: 34, gender: 'male', height_cm: 178, weight_kg: 78, activity_level: 'moderate', fitness_goal: 'hypertrophy', start_preference: 'train', equipment_access: 'full_gym', training_days: WEEK.map((day, i) => ({ day, available: days.includes(i) })),
  preferred_time: 'morning', dietary_preferences: [], session_duration_preference: '45-60', workout_split_preference: 'ai_recommendation', macro_calculation_mode: 'STANDARD_STATIC',
  training_style: 'hybrid', training_experience: 'intermediate', coaching_persona: 'supportive', injuries: [], health_conditions: [], recovery_capacity: 'moderate', conditioning_preference: 'tolerate', ...over,
} as unknown as UserProfile)
const only = (...items: string[]) => ({ equipment_access: 'minimalist', kit_statements: [{ mode: 'only', items }] }) as unknown as Partial<UserProfile>
const blocks = (p: UserProfile): BlueprintWeek[] => { const w = blueprintBlocks(p); return Array.isArray(w) ? w : [] }
const rows = (p: UserProfile): BlueprintRow[] => blocks(p).flatMap(w => w.days.flatMap(d => d.rows))
const names = (p: UserProfile) => new Set(rows(p).map(r => r.name))

const mine = EXERCISE_DATABASE.filter(e => e.sheet_only)

/**
 * WHAT EACH ONE WORKS, AND FOR WHOM IT IS OUT. Written by reading the move, not the row: `no` joints that keep it out, `for` joints it is given for,
 * `p` while pregnant (ok; late = out from 28 weeks; out = never), `first` held back from a starter's first block (first-block.ts).
 */
type Answer = { no?: string; for?: string; p: 'ok' | 'late' | 'out'; first?: true; load?: true }
const A: Record<string, Answer> = {
  'Heels-Elevated Goblet Squat': { no: 'knee', p: 'ok', load: true },
  'Goblet Split Squat': { no: 'ankle hip knee', p: 'late', first: true, load: true },
  'Goblet Reverse Lunge': { no: 'ankle hip knee', p: 'late', first: true, load: true },
  'Front-Foot-Elevated Split Squat': { no: 'ankle hip knee', p: 'late', first: true, load: true },
  'Dumbbell Sumo Squat': { no: 'hip knee wrist', p: 'ok', load: true },
  'Dumbbell Glute Bridge': { p: 'out', load: true },
  'Dumbbell B-Stance Romanian Deadlift': { no: 'hip lower_back_axial wrist', p: 'late', first: true, load: true },
  'Kettlebell Romanian Deadlift': { no: 'hip lower_back_axial wrist', p: 'ok', load: true },
  'Chair-Supported Row': { p: 'ok', load: true },
  'Kettlebell Floor Press': { no: 'wrist', p: 'out', load: true },
  'Kettlebell Curl': { no: 'elbow', p: 'ok', load: true },
  'Dumbbell Deadlift': { no: 'hip knee lower_back_axial wrist', p: 'ok', load: true },
  'Band Row': { p: 'ok' },
  'Band Romanian Deadlift': { no: 'hip lower_back_axial wrist', p: 'ok' },
  'Band Pull-Through': { no: 'hip lower_back_axial', p: 'ok' },
  'Band Straight-Arm Pulldown': { no: 'shoulder', p: 'ok' },
  'Band Woodchop': { no: 'lower_back_axial', p: 'ok' },
  'Band-Assisted Pull-Up': { no: 'elbow shoulder', p: 'out', first: true },
  'Band Squat': { no: 'knee shoulder', p: 'ok' },
  'Long-Lever Hamstring Bridge': { for: 'knee', p: 'out' },
  'Single-Leg Hamstring Bridge': { no: 'hip', p: 'out', first: true },
  'Marching Glute Bridge': { for: 'hip lower_back_axial', p: 'out' },
  'Bicycle Crunch': { no: 'hip lower_back_axial neck', p: 'out' },
  'Split Squat Hold': { no: 'ankle hip knee', p: 'late', first: true },
  'Towel Curl Hold': { no: 'elbow wrist', p: 'ok' },
  'Frog Pump': { no: 'hip', p: 'out' },
  Superman: { no: 'lower_back_axial neck shoulder', p: 'out' },
  'Step-Out Jacks': { no: 'shoulder', p: 'ok' },
  'Side-Lying External Rotation': { for: 'shoulder', p: 'ok' },
  'Band External Rotation': { for: 'shoulder', p: 'ok' },
  'Cable External Rotation': { for: 'shoulder', p: 'ok' },
  'Wall Push-Up Plus': { no: 'wrist', for: 'shoulder', p: 'ok' },
  'Seated Shoulder Blade Squeeze': { for: 'shoulder', p: 'ok' },
  'Prone W Raise': { no: 'lower_back_axial neck', for: 'shoulder', p: 'out' },
  'Fire Hydrant': { no: 'wrist', for: 'hip', p: 'ok' },
  'Kneeling Hip Extension': { no: 'wrist', for: 'hip', p: 'ok' },
  'Standing Hip Hike': { no: 'ankle', for: 'hip', p: 'late' },
  'Band Lateral Walk': { for: 'hip knee', p: 'ok' },
  'Straight Leg Raise': { no: 'hip lower_back_axial', for: 'knee', p: 'out' },
  'Wall Tibialis Raise': { for: 'ankle', p: 'ok' },
  'Band Ankle Eversion': { for: 'ankle', p: 'ok' },
  'Band Ankle Inversion': { for: 'ankle', p: 'ok' },
  'Suspension Row': { no: 'shoulder', p: 'late' },
  'Suspension Single-Arm Row': { no: 'lower_back_axial shoulder', p: 'late' },
  'Suspension Chest Press': { no: 'elbow shoulder wrist', p: 'late' },
  'Suspension Face Pull': { no: 'shoulder', p: 'late' },
  'Suspension Hamstring Curl': { for: 'knee', p: 'out' },
  'Suspension Biceps Curl': { no: 'elbow', p: 'late' },
  'Suspension Triceps Extension': { no: 'elbow shoulder wrist', p: 'late' },
  'Suspension Assisted Squat': { no: 'knee', p: 'ok' },
  'Suspension Assisted Single-Leg Squat': { no: 'ankle hip knee', p: 'late', first: true },
  'Suspension Assisted Reverse Lunge': { no: 'ankle hip knee', p: 'late', first: true },
  'Suspension Split Squat': { no: 'ankle hip knee', p: 'out', first: true },
  'Suspension Assisted Lateral Lunge': { no: 'ankle hip knee', p: 'late', first: true },
  'Suspension Hip Press': { no: 'hip knee', p: 'out' },
  'Suspension Y Raise': { no: 'shoulder', p: 'late' },
  'Suspension Kneeling Rollout': { no: 'lower_back_axial shoulder wrist', p: 'out' },
  'Suspension Knee Tuck': { no: 'lower_back_axial shoulder wrist', p: 'out' },
}
const JOINTS: Record<string, string> = { lower_back: 'lower_back_axial', knees: 'knee', shoulders: 'shoulder', neck: 'neck', wrists: 'wrist', hips: 'hip', elbows: 'elbow', ankles: 'ankle' }
const has = (s: string | undefined, j: string) => (s ?? '').split(' ').includes(j)

function main() {
  console.log('\n1. Every row is whole')
  check(`one row an answer, one answer a row (${mine.length})`, [...mine.filter(e => !A[e.name]).map(e => `no answer: ${e.name}`), ...Object.keys(A).filter(n => !mine.some(e => e.name === n)).map(n => `no row: ${n}`)])
  check('fifty or more of them, and the detector can count', mine.length === SHEET_ROWS.length && mine.length >= 50, mine.length)
  check('a name and an id of its own', mine.filter(e => EXERCISE_DATABASE.filter(x => x.id === e.id || x.name.toLowerCase() === e.name.toLowerCase()).length !== 1 || NEAR_COPIES.some(([n]) => n.toLowerCase() === e.name.toLowerCase())).map(e => e.name))
  check('four cues in the app\'s own plain words, a line on why, muscles the map knows, a time', mine.filter(e => e.form_cues.length !== 4 || e.form_cues.some(c => c.length > 90 || /[—–]/.test(c)) || !e.coach_note_swap || /[—–]/.test(e.coach_note_swap) || !(e.avg_duration_seconds > 0) || (muscleGroupsOf(e).length === 0 && !/Jacks/.test(e.name))).map(e => e.name))
  check('a row that gives way to an easier one names one that exists', mine.filter(e => e.capability_requirement && !getExerciseEntry(e.capability_requirement.regression)).map(e => e.name))
  check('the chair-supported row keeps the id of the near-copy it replaced, so its history is one', getExerciseId('Chair-Supported Row') === 'tripod-dumbbell-row' && !NEAR_COPIES.some(([n]) => n === 'Tripod Dumbbell Row'))

  console.log('\n2. The hard stops, against the table above')
  check('a joint that keeps it out does, and no other joint does', mine.flatMap(e => Object.entries(JOINTS).flatMap(([code, j]) => isContraindicatedFor(e, getFlaggedJoints([code])) === has(A[e.name]?.no, j) ? [] : [`${e.name} ${code}`])))
  check('given for the joints it is a drill for, and no others', mine.flatMap(e => Object.entries(JOINTS).flatMap(([code, j]) => isIndicatedFor(e, getFlaggedJoints([code])) === has(A[e.name]?.for, j) ? [] : [`${e.name} ${code}`])))
  check('pregnancy: out, out from 28 weeks, or fine, as read by position', mine.flatMap(e => { const got = pregnancyExclusion(e) ? 'out' : PREGNANCY_LATE_EXCLUDED.has(e.name) ? 'late' : 'ok'; return got === A[e.name]?.p ? [] : [`${e.name}: ${got}, read as ${A[e.name]?.p}`] }))
  const starter = { weight_kg: 78, height_cm: 178, age: 30, gender: 'male', training_experience: 'beginner' } as unknown as UserProfile
  check('one leg and the whole body wait for a beginner\'s second block or later', mine.filter(e => !!A[e.name]?.first !== tooHardYet(starter as never, e, 0)).map(e => e.name))
  const day = '2027-01-04'
  // The one rule the screen and the coach ask before a move goes in.
  check('the add and swap roads stop the same ones: an injury', mine.flatMap(e => Object.keys(JOINTS).flatMap(code => !!swapHardStop(e, person({ injuries: [code] as never }), [], day) === has(A[e.name]?.no, JOINTS[code]) ? [] : [`${e.name} ${code}`])))
  const pregnant = (due: string) => person({ gender: 'female', health_conditions: ['pregnancy'] as never, due_date: due } as never)
  check('...a pregnancy, early and late', mine.flatMap(e => [!!swapHardStop(e, pregnant('2027-07-20'), [], day) === (A[e.name]?.p === 'out') ? '' : `${e.name} early`, !!swapHardStop(e, pregnant('2027-02-20'), [], day) === (A[e.name]?.p !== 'ok') ? '' : `${e.name} late`].filter(Boolean)))
  check('...and his never-again list', mine.filter(e => !swapHardStop(e, person(), [e.name], day)).map(e => e.name))

  console.log('\n3. Found, added, logged')
  check('each is found by its own name in the add and swap search', mine.filter(e => searchExerciseCatalogByWords(e.name, 20)[0]?.name !== e.name).map(e => `${e.name} > ${searchExerciseCatalogByWords(e.name, 20)[0]?.name}`))
  check('...and in the logging search', mine.filter(e => !searchExercisesToLog(e.name, 8).some(x => x.name === e.name)).map(e => e.name))
  check('"trx row" finds the strap row', searchExerciseCatalogByWords('trx row')[0]?.name === 'Suspension Row', searchExerciseCatalogByWords('trx row').map(e => e.name))
  check('the coach adds one by name, with no "not one your plan would pick"', ['Chair-Supported Row', 'Goblet Split Squat', 'Band Row'].filter(n => { const r = resolveAdditionAnywhere(n, person({ equipment_access: 'home_gym' }), [], day); return !r || !('entry' in r) || r.entry.name !== n || r.warnings.length > 0 }))
  check('...and says the kit it has not got', (() => { const r = resolveAdditionAnywhere('Suspension Row', person({ equipment_access: 'home_gym' }), [], day); return !!r && 'entry' in r && r.warnings.some(w => /suspension straps/.test(w)) })())

  console.log('\n4. What they weigh')
  const priced = (e: (typeof mine)[number], p: UserProfile) => prescribeLoad(e, { ...p, sheet_prices: true } as UserProfile, { targetRpeLabel: 'RPE 8', repRangeLabel: '8-12' })
  check('a dumbbell or a kettlebell in a working lift has a weight, and nothing else has', mine.filter(e => e.mechanics_tier !== 'primer' && e.movement_pattern !== 'core' && isExternallyLoaded(e) !== !!A[e.name]?.load).map(e => e.name))
  const people = [person(), person({ weight_kg: 62, gender: 'female', height_cm: 166 }), person({ weight_kg: 100, training_experience: 'advanced' }), person({ training_experience: 'beginner' })]
  const kg = (n: string, p: UserProfile) => priced(getExerciseEntry(n)!, p).starting_weight_kg ?? 0
  check('...a real one, for four people', mine.filter(e => A[e.name]?.load).flatMap(e => people.filter(p => !(kg(e.name, p) > 0)).map(p => `${e.name} ${p.weight_kg}`)))
  // Each against the lift it is a cousin of, on the same kit: [it, its cousin, least, most].
  const KIN: [string, string, number, number][] = [
    ['Heels-Elevated Goblet Squat', 'Goblet Squats', 0.7, 1.01], ['Dumbbell B-Stance Romanian Deadlift', 'Romanian Deadlifts', 0.45, 0.8], ['Goblet Split Squat', 'Goblet Squats', 0.4, 0.95], ['Goblet Reverse Lunge', 'Goblet Squats', 0.4, 0.95],
    ['Kettlebell Romanian Deadlift', 'Kettlebell Deadlift', 0.45, 1.01], ['Chair-Supported Row', 'Dumbbell Rows', 0.85, 1.15], ['Kettlebell Floor Press', 'Dumbbell Floor Press', 0.75, 1.1], ['Dumbbell Glute Bridge', 'Dumbbell Hip Thrust', 0.5, 1.01], ['Kettlebell Curl', 'Dumbbell Curls', 0.8, 1.6],
  ]
  check('...beside the lift each stands in for', KIN.flatMap(([a, b, lo, hi]) => people.flatMap(p => { const r = kg(a, p) / kg(b, p); return r >= lo && r <= hi ? [] : [`${a} ${kg(a, p)} beside ${b} ${kg(b, p)} (${p.weight_kg} kg ${p.training_experience})`] })))

  console.log('\n5. The sheets')
  const listed = new Set((Object.keys(SLOTS) as SlotId[]).flatMap(s => { const x = SLOTS[s]; return [...Object.values(x.names).flat(), ...(x.supported ?? []), ...(x.orElse ?? []), ...(x.last ?? []), ...Object.values(x.sore ?? {}).flat(), ...(x.ladderWith ?? []).flatMap(l => l.steps.map(n => n.split(': ')[0]))] }))
  check('every name a sheet lists is an exercise', [...listed].filter(n => !getExerciseEntry(n)))
  const gym = ['beginner', 'novice', 'intermediate', 'advanced'].flatMap(l => ['hypertrophy', 'fat_loss', 'functional', 'conditioning'].flatMap(g => [[0, 2, 4], [0, 1, 3, 4]].map(d => person({ training_experience: l as never, fitness_goal: g as never }, d))))
  check(`a well person in a gym is given none of them (${gym.length} plans)`, gym.flatMap(p => rows(p).filter(r => getExerciseEntry(r.name)!.sheet_only).map(r => `${p.training_experience} ${p.fitness_goal} ${r.name}`)))
  const backless = person({ ...only('dumbbells'), injuries: ['lower_back'] as never }), bell = person(only('kettlebell')), bands = person(only('bands')), pair = person(only('dumbbells', 'bench'))
  check('dumbbells, no bench and a sore back: every row is loaded and leans on a chair', rows(backless).filter(r => r.slot === 'ROW' && /Table|Towel|Bent-Over/.test(r.name)).length < rows(backless).filter(r => r.name === 'Chair-Supported Row').length && names(backless).has('Chair-Supported Row'), [...names(backless)])
  check('...and the hips get a weight', names(backless).has('Dumbbell Glute Bridge'), [...names(backless)])
  check('one kettlebell: a hinge, one leg, an arm and an overhead press with it', ['Kettlebell Romanian Deadlift', 'Goblet Reverse Lunge', 'Kettlebell Curl', 'Single-Arm Kettlebell Press'].filter(n => !names(bell).has(n)))
  check('...and not a press off the floor, which is for a sore shoulder', !names(bell).has('Kettlebell Floor Press') && names(person({ ...only('kettlebell'), injuries: ['shoulders'] as never })).has('Kettlebell Floor Press'))
  check('bands only: the hinge is a hinge, and gets a stronger band, never more reps', rows(bands).filter(r => r.slot === 'HINGE').length > 0 && rows(bands).filter(r => r.slot === 'HINGE').every(r => r.name === 'Band Romanian Deadlift' && r.reps === '12-15'), rows(bands).filter(r => r.slot === 'HINGE').map(r => `${r.name} ${r.reps}`))
  check('dumbbells and a bench with no bar: pressed on the bench, rowed off it', names(pair).has('Dumbbell Bench Press') && !names(pair).has('Dumbbell Floor Press') && !names(pair).has('Bent-Over Dumbbell Row'), [...names(pair)])
  check('at home the week\'s second squat is not the first one again', names(person({ equipment_access: 'home_gym', training_experience: 'beginner' })).has('Heels-Elevated Goblet Squat'))
  const hanger = (over: Partial<UserProfile> = {}) => person({ ...only('dumbbells', 'bench', 'bands', 'pull_up_bar'), ...over })
  check('a bar and a band: a novice who cannot yet do six has the assisted pull-up; a beginner and a very heavy man have the pulldown', names(hanger({ training_experience: 'novice' })).has('Band-Assisted Pull-Up') && !names(hanger({ training_experience: 'beginner' })).has('Band-Assisted Pull-Up') && !names(hanger({ training_experience: 'novice', weight_kg: 150 })).has('Band-Assisted Pull-Up'))
  const nothing = person({ equipment_access: 'bodyweight', fitness_goal: 'hypertrophy' }, [0, 1, 3, 4])
  check('no kit: the hard hold for the arms is never given with a health tick', !names({ ...nothing, health_conditions: ['high_blood_pressure'] } as never).has('Towel Curl Hold'))
  const kits: Partial<UserProfile>[] = [{}, { equipment_access: 'home_gym' }, only('dumbbells'), only('kettlebell'), only('bands'), only('dumbbells', 'bench', 'bands', 'suspension_straps'), { equipment_access: 'bodyweight' }, { equipment_access: 'bodyweight', kit_statements: [{ mode: 'has', items: ['suspension_straps'] }] } as never]
  const hurt = kits.flatMap(k => Object.keys(JOINTS).flatMap(j => ['beginner', 'intermediate'].map(l => person({ ...k, injuries: [j] as never, training_experience: l as never }))))
  check(`no sore joint is ever given one it is out for (${hurt.length} plans)`, hurt.flatMap(p => rows(p).filter(r => A[r.name] && has(A[r.name].no, JOINTS[p.injuries![0]])).map(r => `${p.injuries![0]} ${r.name}`)))
  const expecting = kits.flatMap(k => ['2027-07-20', '2027-02-20', undefined].map(d => ({ d, p: person({ ...k, gender: 'female', health_conditions: ['pregnancy'] as never, ...(d ? { due_date: d } : {}) } as never) })))
  check(`nor is anyone pregnant, and with no date it is read as late (${expecting.length} plans)`, expecting.flatMap(({ d, p }) => rows(p).filter(r => A[r.name]?.p === 'out' || (d !== '2027-07-20' && A[r.name]?.p === 'late')).map(r => `${d} ${r.name}`)))
  const drills = (p: UserProfile) => blocks(p).flatMap(w => w.days.flatMap(d => d.warmup.items)).join(' | ')
  check('a sore ankle has the new drills in its warm-ups, and a sore shoulder its own', /Band Ankle|Tibialis/.test(drills(person({ injuries: ['ankles'] as never }))) && /External Rotation|Push-Up Plus|Blade Squeeze/.test(drills(person({ injuries: ['shoulders'] as never }))))
  check('NOTHING IS GIVEN FOR A NECK (his ruling, 29 Aug 2026: a desk neck and a trapped nerve sound the same)', mine.filter(e => e.indicated_joints?.includes('neck') || /neck/i.test(`${e.name} ${e.coach_note_swap}`)).map(e => e.name))

  console.log('\n6. Suspension straps')
  const strapped = (over: Partial<UserProfile> = {}) => person({ equipment_access: 'bodyweight', kit_statements: [{ mode: 'has', items: ['suspension_straps'] }], ...over } as never, [0, 1, 3, 4])
  check('no home choice assumes them, and a tick gives them', ['home_gym', 'minimalist', 'bodyweight'].every(k => !kitItemsFor(person({ equipment_access: k as never })).includes('suspension_straps')) && kitItemsFor(strapped()).includes('suspension_straps'))
  check('nobody without the tick is ever given one', kits.filter(k => !JSON.stringify(k).includes('suspension_straps') && k.equipment_access).flatMap(k => rows(person(k)).filter(r => /^Suspension/.test(r.name)).map(r => r.name)))
  check('...and a gym is not either', rows(person()).filter(r => /^Suspension/.test(r.name)).map(r => r.name))
  const theirs = blocks(strapped()), steps = theirs.map(w => w.days.flatMap(d => d.rows).find(r => /^Suspension (Single-Arm )?Row/.test(r.name))).map(r => `${r?.name}${r?.cue ? `: ${r.cue}` : ''}`)
  const everybody = new Set(['beginner', 'novice', 'intermediate', 'advanced'].flatMap(l => ['hypertrophy', 'fat_loss', 'functional'].flatMap(g => [[0, 2, 4], [0, 1, 3, 4]].flatMap(d => [...names(person({ ...strapped(), training_days: WEEK.map((day, i) => ({ day, available: d.includes(i) })), training_experience: l as never, fitness_goal: g as never } as never, d))]))))
  const theirMoves = ['Suspension Row', 'Suspension Single-Arm Row', 'Suspension Hamstring Curl', 'Suspension Face Pull', 'Suspension Chest Press', 'Suspension Triceps Extension', 'Suspension Biceps Curl', 'Suspension Assisted Squat', 'Suspension Assisted Single-Leg Squat', 'Suspension Split Squat', 'Suspension Knee Tuck']
  check('with them and nothing else, somebody\'s week holds each of these', theirMoves.filter(n => !everybody.has(n)), [...everybody])
  check('the row gets harder every block', new Set(steps).size === 4, steps)
  check('a beginner starts nearly upright', blocks(strapped({ training_experience: 'beginner' }))[0]?.days.flatMap(d => d.rows).some(r => r.name === 'Suspension Row' && r.cue === 'Stand nearly upright'))
  check('dumbbells come before straps where they do the job', !names(person({ ...only('dumbbells', 'bench', 'suspension_straps') })).has('Suspension Biceps Curl'))
  check('said in his own words: straps are straps, lifting straps are not', kitStatementInUserWords({ mode: 'has', items: ['suspension_straps'] }, 'I\'ve got a TRX at home') && kitStatementInUserWords({ mode: 'has', items: ['suspension_straps'] }, 'I have suspension straps and a mat') && !kitStatementInUserWords({ mode: 'has', items: ['suspension_straps'] }, 'I use lifting straps') && kitStatementInUserWords({ mode: 'hasnt', items: ['suspension_straps'] }, 'I don\'t have suspension straps'))
  check('a move that needs them is out of a kit without them', !isEquipmentAllowed(getExerciseEntry('Suspension Row')!, person({ equipment_access: 'home_gym' })))

  console.log('\n7. The old generator')
  check('its pools hold none, whatever the kit or the joint', hurt.slice(0, 40).flatMap(p => getConstrainedPool(p, []).filter(e => e.sheet_only).map(e => e.name)))
  check('...and the sheet\'s pool does, or this would prove nothing', getConstrainedPool(person(), [], { sheet: true, skipStyle: true }).filter(e => e.sheet_only).length > 40)
  const src = readFileSync('src/lib/exercise-plan.ts', 'utf8')
  check('both of its filters over the catalogue ask', (src.match(/EXERCISE_DATABASE\.filter\(/g) ?? []).length === 2 && (src.match(/\be\.sheet_only\b/g) ?? []).length === 2)
  check('two of one movement share a family, so a day never holds both', getMovementFamily(getExerciseEntry('Dumbbell Deadlift')!) === getMovementFamily(getExerciseEntry('Deadlifts')!) && getMovementFamily(getExerciseEntry('Band-Assisted Pull-Up')!) === getMovementFamily(getExerciseEntry('Pull-Ups')!))

  console.log(`\n${ran} checks ran, ${ran - failed} passed, ${failed} failed`)
  if (failed) process.exit(1)
}
main()
