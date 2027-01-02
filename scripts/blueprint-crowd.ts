// PEOPLE THE SHEET WAS NOT WRITTEN FOR (2 Jan 2027, docs/plans/session-blueprints/blueprints.md (r)): a seeded crowd of every goal, level, kit, age, joint, length and week,
// and the general rules a plan for any of them keeps. test:session-blueprints holds them, and breaks each once.
import { blueprintBlocks, type BlueprintRow, type BlueprintWeek } from '../src/lib/blueprint-week'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { carriesExternalLoad } from '../src/lib/exercise-plan'
import type { UserProfile } from '../src/lib/types'

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], MIN: Record<string, number> = { '20-30': 20, '30-45': 30, '45-60': 45, '60-90': 60, '90+': 90 }
const PATTERNS: Record<number, number[][]> = { 2: [[0, 3], [1, 4], [1, 3]], 3: [[0, 2, 4], [1, 3, 5]], 4: [[0, 1, 3, 4], [0, 2, 4, 5]], 5: [[0, 1, 2, 4, 5]], 6: [[0, 1, 2, 3, 4, 5]] }
export function crowd(n: number, seed = 12345): UserProfile[] {
  let r = seed
  const rnd = () => { r = (r + 0x6D2B79F5) | 0; let t = Math.imul(r ^ (r >>> 15), 1 | r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const of = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]
  return Array.from({ length: n }, (_, i) => {
    const gender = of(['male', 'female']), days = of(PATTERNS[of([2, 3, 3, 4, 4, 5, 6])]), injuries = of([[], [], [], ['lower_back'], ['knees'], ['shoulders'], ['hips'], ['ankles'], ['elbows'], ['wrists'], ['neck'], ['knees', 'lower_back']])
    const pregnant = gender === 'female' && rnd() < 0.15
    return {
      id: `c${i}`, display_name: `c${i}`, gender, injuries, age: pregnant ? of([24, 31, 38]) : of([19, 24, 29, 34, 39, 45, 52, 58, 63, 70]), height_cm: of([160, 170, 180]), weight_kg: gender === 'male' ? of([68, 80, 95, 110]) : of([54, 64, 76, 92]),
      activity_level: 'light', fitness_goal: of(['hypertrophy', 'hypertrophy', 'fat_loss', 'functional', 'conditioning']), start_preference: 'train', equipment_access: of(['full_gym', 'full_gym', 'home_gym', 'minimalist', 'bodyweight']),
      training_days: WEEK.map((day, k) => ({ day, available: days.includes(k) })), session_duration_preference: of(['20-30', '30-45', '45-60', '45-60', '60-90']), workout_split_preference: 'ai_recommendation', training_style: of(['hybrid', 'bodybuilding', 'functional']),
      training_experience: of(['beginner', 'novice', 'intermediate', 'advanced']), health_conditions: pregnant ? ['pregnancy'] : rnd() < 0.1 ? ['high_blood_pressure'] : [], ...(pregnant && rnd() < 0.7 ? { due_date: of(['2027-01-20', '2027-03-20']) } : {}),
      recovery_capacity: of(['low', 'moderate', 'moderate', 'high']), conditioning_preference: of(['tolerate', 'love', 'avoid']), dietary_preferences: [], preferred_time: 'morning', macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
      ...(rnd() < 0.08 ? { running_goal: of(['5k', '10k', 'half', 'run_20']) } : {}), ...(rnd() < 0.1 ? { concurrent_activities: [{ name: 'Boxing', intensity: 0.85, days: of([['Tuesday', 'Thursday'], ['Wednesday']]) }] } : {}),
    } as unknown as UserProfile
  })
}
const isBand = (n: string) => getExerciseEntry(n)!.equipment.every(x => x === 'resistance band')
/** Takes a weight (a low step-up and a pull-up do too). */
const loaded = (n: string) => (carriesExternalLoad(getExerciseEntry(n)!) && !isBand(n)) || /^(Low Box Step-Up|Pull-Ups|Chin-Ups)/.test(n)
const PRESS = ['H-PRESS', 'INCLINE', 'V-PRESS', 'ONE-ARM PRESS'], PULL = ['ROW', 'V-PULL'], sets = (w: BlueprintWeek, f: (r: BlueprintRow) => boolean) => w.days.flatMap(d => d.rows).filter(f).reduce((n, r) => n + r.sets, 0)
const low = (p: UserProfile) => p.recovery_capacity === 'low' || !!p.concurrent_activities?.length, minutes = (p: UserProfile) => MIN[p.session_duration_preference], daysOf = (p: UserProfile) => p.training_days.filter(d => d.available).length
const body = (p: UserProfile) => p.equipment_access === 'bodyweight', well = (p: UserProfile) => !p.injuries?.length, pregnant = (p: UserProfile) => !!p.health_conditions?.includes('pregnancy'), muscle = (p: UserProfile) => p.fitness_goal === 'hypertrophy' && !p.running_goal
/** The same place of the same day in every block. */
const across = (ws: BlueprintWeek[]) => ws[0].days.flatMap((d, i) => d.rows.map(r => ws.map(w => w.days[i].rows.find(x => x.at === r.at && x.slot === r.slot))))
type Rule = (p: UserProfile, ws: BlueprintWeek[]) => string[]
export const GENERAL: Record<string, Rule> = {
  // (3 Jan 2027, from people at home and with an injury.)
  'at a new block one small lift of a day moves on at most, and the rest stay': (p, ws) => (body(p) || (p.age ?? 0) >= 50 ? [] : ws.slice(1).flatMap((w, i) => w.days.flatMap((d, k) => {
    const was = ws[i].days[k].rows.filter(r => r.tier === 3 && loaded(r.name)), gone = was.filter(r => !d.rows.some(x => x.name === r.name) && d.rows.some(x => x.at === r.at && x.slot === r.slot))
    return gone.length > 1 ? [`block ${w.block} ${d.day}: ${gone.map(r => r.name).join(', ')}`] : []
  }))),
  'the same loaded leg lift is never on three days of a week, where the kit and the joints leave another': (p, ws) => (p.equipment_access !== 'full_gym' || p.training_experience === 'beginner' || ((p.age ?? 0) >= 60 && p.training_experience === 'novice') ? [] : ws.flatMap(w => {
    const on = new Map<string, number>(); for (const r of w.days.flatMap(d => d.rows)) if (/Leg Press$|Squat|Lunge|Step-Ups|Hip Thrust/.test(r.name) && loaded(r.name)) on.set(r.name, (on.get(r.name) ?? 0) + 1)
    return [...on].filter(([, n]) => n > 2).map(([name, n]) => `block ${w.block} ${name} ${n} days`)
  })),
  'rows and pulldowns are level with the presses, for a well person': (p, ws) => (!well(p) || low(p) || p.running_goal || minutes(p) < 30 || p.fitness_goal === 'conditioning' ? [] : ws.filter(w => sets(w, r => PRESS.includes(r.slot)) > sets(w, r => PULL.includes(r.slot) || r.slot === 'LAT-ISO') + 1).map(w => `block ${w.block} ${sets(w, r => PRESS.includes(r.slot))}:${sets(w, r => PULL.includes(r.slot) || r.slot === 'LAT-ISO')}`)),
  'from 45 minutes, past a beginner, a day that is led by the legs has trunk work or a carry on it': (p, ws) => (low(p) || p.running_goal || minutes(p) < 45 || p.training_experience === 'beginner' || (p.age ?? 0) >= 60 ? [] : ws.flatMap(w => w.days.filter(d => d.rows.some(r => r.tier === 1 && ['SQUAT', 'HINGE', 'THRUST', 'SINGLE-LEG', 'QUAD-2'].includes(r.slot)) && !d.rows.some(r => ['TRUNK', 'ANTI-ROTATION', 'CARRY'].includes(r.slot) || ['TRUNK', 'ANTI-ROTATION', 'CARRY'].includes(r.for ?? ''))).map(d => `block ${w.block} ${d.type}`))),
  'pregnant: no hip thrust or bridge, and no bigger lift changes as the weeks go on': (p, ws) => (!pregnant(p) ? [] : [...ws.flatMap(w => w.days.flatMap(d => d.rows.filter(r => /Hip Thrust|Bridge/.test(r.name)).map(r => r.name))),
    ...across(ws).filter(x => x[0]!.tier < 3 && carriesExternalLoad(getExerciseEntry(x[0]!.name)!) && x.some(r => r && r.name !== x[0]!.name)).map(x => x.map(r => r?.name).join(' > '))]),
  'a hinge with nothing in the hands is never a working lift': (_, ws) => ws.flatMap(w => w.days.flatMap(d => d.rows.filter(r => /Good Morning|Hinge to Wall/.test(r.name)).map(r => r.name))),
  'never two days led by a hip thrust, where the legs can lead one': (p, ws) => (!well(p) && p.equipment_access !== 'full_gym' ? [] : ws.filter(w => w.days.filter(d => d.rows.some(r => r.slot === 'THRUST' && r.tier === 1)).length > 1).map(w => `block ${w.block}`)),
  'rest follows the effort: nothing in the hands, or a band, is never over 75 s': (_, ws) => ws.flatMap(w => w.days.flatMap(d => d.rows.filter(r => !loaded(r.name) && !r.reps.endsWith(' s') && r.rest > 75).map(r => `${r.name} ${r.rest} s`))),
  'no weight to add: the bigger moves get harder, never the same three blocks running': (p, ws) => (!body(p) || pregnant(p) || (p.age ?? 0) >= 50 || !well(p) ? [] : across(ws).filter(x => x[0]!.tier < 3 && !x[0]!.reps.endsWith(' s') && new Set(x.slice(0, 3).map(r => `${r?.name} ${r?.cue} ${r?.reps}`)).size === 1).map(x => `${x[0]!.name} ${x[0]!.reps}`)),
  'body weight only: every day pushes and pulls': (p, ws) => (!body(p) || !well(p) || p.concurrent_activities || p.running_goal ? [] : ws.flatMap(w => w.days.filter(d => !(d.rows.some(r => PRESS.includes(r.slot)) && d.rows.some(r => PULL.includes(r.slot))) && d.type !== 'Arms').map(d => d.type))),
  'past a beginner the Romanian deadlift is the bar\'s, where there is a bar': (p, ws) => (p.equipment_access !== 'full_gym' || p.training_experience === 'beginner' || ((p.age ?? 0) >= 60 && p.training_experience === 'novice') ? [] : ws.filter(w => w.days.some(d => d.rows.some(r => r.name === 'Romanian Deadlifts')) && !w.days.some(d => d.rows.some(r => /^Barbell Romanian/.test(r.name)))).map(w => `block ${w.block}`)),
  'no day is five minutes under the time asked for': (p, ws) => (low(p) || p.training_experience === 'beginner' || ((p.age ?? 0) >= 60 && p.training_experience === 'novice') || !well(p) || (body(p) && minutes(p) >= 60) ? [] : ws.flatMap(w => w.days.filter(d => d.minutes.total < minutes(p) - 5).map(d => `block ${w.block} ${d.type} ${d.minutes.total}`))),
  'six days for muscle at high recovery: five of them lift': (p, ws) => (muscle(p) && p.recovery_capacity === 'high' && !low(p) && (p.age ?? 0) < 60 && !body(p) && daysOf(p) >= 6 && ws[0].days.length < 5 ? [`${ws[0].days.length}`] : []),
  'short sessions for muscle: six sets of chest and six of back a week, and an arm or a side delt': (p, ws) => {
    if (!muscle(p) || minutes(p) > 30 || low(p) || daysOf(p) < 3 || body(p) || !well(p) || p.training_experience === 'beginner' || (p.age ?? 0) >= 60) return []
    const chest = sets(ws[0], r => ['H-PRESS', 'INCLINE', 'CHEST-ISO'].includes(r.slot)), back = sets(ws[0], r => PULL.includes(r.slot)), small = sets(ws[0], r => ['BICEPS', 'TRICEPS', 'SIDE DELT'].includes(r.slot))
    return chest < 6 || back < 6 || !small ? [`chest ${chest} back ${back} small ${small}`] : []
  },
  'a lift with a weight never becomes one without': (p, ws) => (body(p) ? [] : across(ws)).filter(x => !/TRUNK|ANTI/.test(x[0]!.slot) && x.some((r, i) => i > 0 && r && x[i - 1] && loaded(x[i - 1]!.name) && !loaded(r.name))).map(x => x.map(r => r?.name).join(' > ')),
  'no band or body weight leads a day where there is a weight': (p, ws) => (body(p) || !well(p) ? [] : ws.flatMap(w => w.days.flatMap(d => d.rows.filter(r => r.tier === 1 && !loaded(r.name)).map(r => `${d.type} ${r.name}`)))),
  'a bigger lift stays for the plan': (p, ws) => (body(p) || (p.age ?? 0) >= 50 ? [] : across(ws).filter(x => x[0]!.tier === 2 && loaded(x[0]!.name) && x[0]!.name !== 'Low Box Step-Up' && x.some(r => r && r.name !== x[0]!.name)).map(x => x.map(r => r?.name).join(' > '))),
  'fat loss: trunk work every week': (p, ws) => (p.fitness_goal !== 'fat_loss' || p.running_goal || !well(p) ? [] : ws.filter(w => !sets(w, r => r.slot === 'TRUNK' || r.slot === 'ANTI-ROTATION')).map(w => `block ${w.block}`)),
  'three days of a gym: not the same pull every day': (p, ws) => { const n = ws[0].days.map(d => d.rows.find(r => PULL.includes(r.slot))?.name).filter(Boolean); return p.equipment_access !== 'full_gym' || !well(p) || n.length < 3 || new Set(n).size > 1 ? [] : [n[0]!] },
  'muscle gain from 45 minutes: biceps and triceps, both, every week': (p, ws) => (!muscle(p) || minutes(p) < 45 || body(p) || (low(p) && daysOf(p) < 3) || !well(p) ? [] : ['BICEPS', 'TRICEPS'].filter(s => !sets(ws[0], r => r.slot === s)).map(s => `${s} ${ws[0].days.length} days`)),
}
export const blocksFor = (p: UserProfile): BlueprintWeek[] => { const w = blueprintBlocks(p); return Array.isArray(w) ? w : [] }
