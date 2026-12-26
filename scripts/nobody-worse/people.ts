// INVENTED PEOPLE for test:nobody-worse and test:edit-road-stops. Nobody real is in here: each one is drawn from a number, or
// written out below because the review of 25 Dec 2026 found that kind of person worse off. Changing a person here means
// measuring the baseline again (measure.ts, TREE= the tree before the wave).
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const WEEK: Record<number, number[]> = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] }
const mulberry = (a: number) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
export const daysOf = (n: number) => DAYS.map((day, k) => ({ day, available: WEEK[n].includes(k) }))

export interface Invented { id: string; profile: any }
const base = (id: string, o: any = {}): Invented => {
  const { days, kit, ...rest } = o
  return { id, profile: {
    id: `nw-${id}`, age: 34, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'light', preferred_time: 'morning', start_preference: 'train',
    workout_split_preference: 'ai_recommendation', dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
    coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', created_at: '2026-09-07T08:00:00.000Z',
    fitness_goal: 'hypertrophy', training_experience: 'beginner', equipment_access: 'full_gym', training_style: 'hybrid', injuries: [], health_conditions: [],
    session_duration_preference: '45-60', training_days: daysOf(days ?? 3),
    ...(kit ? { equipment_access: 'minimalist', kit_statements: [{ mode: 'only', items: [kit] }] } : {}), ...rest,
  } }
}

/** One person drawn from a number: kit, level, size, age, injuries, days and time all vary. */
export function drawn(i: number): Invented {
  const r = mulberry(i * 7919 + 13); for (let k = 0; k < 5; k++) r()
  const pick = <X,>(a: X[]) => a[Math.floor(r() * a.length)]
  const kit = ['bodyweight', 'bands', 'dumbbells', 'minimalist', 'home_gym', 'full_gym'][i % 6]
  const level = ['beginner', 'novice', 'intermediate', 'advanced', 'beginner', 'novice'][Math.floor(i / 6) % 6]
  const gender = pick(['male', 'female']), n = pick([2, 3, 3, 4, 4, 5, 6, 7])
  const age = pick([20, 24, 31, 38, 45, 52, 58, 63, 68, 72])
  const weight_kg = gender === 'female' ? pick([48, 55, 62, 70, 84, 100, 120]) : pick([58, 68, 78, 88, 100, 118, 135])
  const injuries = pick([[], [], [], [], ['knees'], ['shoulders'], ['lower_back'], ['wrists'], ['hips'], ['elbows'], ['ankles'], ['neck'], ['knees', 'shoulders']])
  const o: any = {
    age, gender, height_cm: gender === 'female' ? pick([155, 163, 171]) : pick([168, 177, 188]), weight_kg, activity_level: pick(['sedentary', 'light', 'moderate', 'active']),
    recovery_capacity: pick(['low', 'moderate', 'moderate', 'high']), conditioning_preference: pick(['love', 'tolerate', 'tolerate', 'avoid']),
    fitness_goal: pick(['fat_loss', 'hypertrophy', 'hypertrophy', 'functional', 'conditioning']), training_experience: level,
    training_style: pick(['functional', 'bodybuilding', 'hybrid', 'hybrid']), injuries,
    session_duration_preference: pick(['20-30', '30-45', '45-60', '45-60', '60-90', '90+']),
    concurrent_activities: r() < 0.2 ? [{ name: pick(['Muay Thai', 'Football', 'Running club']), intensity: pick([0.5, 0.8]), days: pick([['Tuesday', 'Thursday'], ['Wednesday'], ['Tuesday', 'Thursday', 'Saturday']]), movement_demands: [] }] : [],
    days: n,
  }
  if (kit === 'bands' || kit === 'dumbbells') o.kit = kit; else o.equipment_access = kit
  if (o.conditioning_preference === 'love') o.cardio_days_per_week = pick([0, 1, 2])
  return base(`d${i}`, o)
}

/** The drawn people: everyone an independent reviewer's filter tripped on, then an even spread of the rest. */
const REVIEWED = [1, 2, 4, 5, 11, 13, 20, 23, 28, 30, 31, 34, 37, 38, 39, 41, 44, 45, 48, 62, 68, 72, 73, 76, 77, 78, 79, 91, 99, 100, 101, 102, 103, 105, 109, 110, 113, 115, 118, 120, 126, 127, 129,
  130, 133, 135, 136, 138, 139, 142, 144, 146, 149, 150, 153, 157, 167, 168, 172, 180, 181, 182, 183, 185, 186, 187, 206, 209, 216, 217, 219, 221, 223, 233, 235, 240, 241, 242, 244, 250, 252, 255, 256, 259,
  276, 278, 279, 281, 288, 289, 290, 291, 292, 293, 295, 297, 306, 311, 312, 314, 317, 319, 320, 324, 325, 326, 328, 329, 330, 331, 332, 333, 334, 336, 339, 346, 347, 348, 350, 351, 354, 356]
const SPREAD = [0, 3, 8, 14, 17, 21, 27, 33, 47, 53, 58, 66, 81, 87, 95, 107, 121, 143, 161, 175, 193, 202, 213, 227, 238, 263, 273, 304, 343, 358]
// 1121: a 90-minute conditioning trainee whose stand-in for the bar was trimmed to two sets, found on people never looked at.
const SEVEN = [55, 218, 301, 315, 1121]

const HEART = { health_conditions: ['heart_condition'] }, BP = { health_conditions: ['high_blood_pressure'] }
const f = (weight_kg: number, height_cm: number, o: any = {}) => ({ gender: 'female', age: 26, weight_kg, height_cm, ...o })
/** Written out: light women near the empty bar, heavy people with no kit, one kit at a time, ticks and pregnancy. */
export const NAMED: Invented[] = [
  ...[40, 45, 47, 50, 52, 56].flatMap(w => [base(`light${w}-home`, f(w, w < 46 ? 152 : 155, { equipment_access: 'home_gym' })), base(`light${w}-gym`, f(w, w < 46 ? 152 : 160))]),
  base('light48-loss', f(48, 165, { fitness_goal: 'fat_loss', equipment_access: 'home_gym', days: 4 })), base('light52-cond', f(52, 160, { fitness_goal: 'conditioning', days: 4 })),
  base('light55-man', { weight_kg: 55, height_cm: 172, days: 4 }), base('light47-knee', f(47, 155, { equipment_access: 'home_gym', injuries: ['knees'] })), base('light45-old', f(45, 152, { age: 66, days: 2 })),
  ...[105, 130].flatMap(w => ['bodyweight', 'minimalist', 'full_gym'].map(k => base(`heavy${w}-${k}`, { weight_kg: w, height_cm: w === 105 ? 165 : 180, gender: w === 105 ? 'female' : 'male', equipment_access: k }))),
  base('heavy130-knee', { weight_kg: 130, height_cm: 180, equipment_access: 'bodyweight', injuries: ['knees'] }), base('heavy130-knee-gym', { weight_kg: 130, height_cm: 180, injuries: ['knees'] }),
  base('heavy125-bb5', { age: 35, weight_kg: 125, equipment_access: 'bodyweight', training_style: 'bodybuilding', session_duration_preference: '60-90', days: 5 }),
  base('heavy140-bb5', { age: 35, weight_kg: 140, equipment_access: 'bodyweight', training_style: 'bodybuilding', fitness_goal: 'fat_loss', session_duration_preference: '60-90', days: 5 }),
  base('heavy118-elbow', { weight_kg: 118, equipment_access: 'bodyweight', injuries: ['elbows'], days: 4 }), base('novice120-band', { weight_kg: 120, training_experience: 'novice', kit: 'bands', days: 4 }),
  base('mini3', { equipment_access: 'minimalist' }), base('mini4', { equipment_access: 'minimalist', days: 4, fitness_goal: 'functional' }), base('mini4-loss', { equipment_access: 'minimalist', days: 4, fitness_goal: 'fat_loss' }),
  base('nokit3', { equipment_access: 'bodyweight' }), base('nokit4-f', f(66, 166, { equipment_access: 'bodyweight', days: 4 })), base('nokit-fight', { equipment_access: 'bodyweight', training_style: 'combat', days: 4 }),
  base('nokit-wrist', { equipment_access: 'bodyweight', injuries: ['wrists'], days: 4 }), base('nokit-shoulder', { equipment_access: 'bodyweight', injuries: ['shoulders'] }), base('nokit-back', { equipment_access: 'bodyweight', injuries: ['lower_back'], days: 4 }),
  base('band-beg', { kit: 'bands', days: 4 }), base('db-beg', { kit: 'dumbbells', days: 4 }), base('db-old', { kit: 'dumbbells', age: 70, days: 3 }),
  ...(['beginner', 'intermediate'] as const).flatMap(l => (['bodyweight', 'minimalist', 'full_gym'] as const).map(k => base(`heart-${l}-${k}`, { ...HEART, training_experience: l, equipment_access: k, days: l === 'beginner' ? 3 : 4 }))),
  base('bp-66', { ...BP, age: 66, days: 2 }), base('bp-advanced', { ...BP, training_experience: 'advanced', days: 5, fitness_goal: 'functional', training_style: 'functional' }), base('diabetes-cond', { health_conditions: ['diabetes'], training_experience: 'novice', fitness_goal: 'conditioning', days: 4 }),
  base('preg-16wk', f(66, 168, { health_conditions: ['pregnancy'], due_date: '2027-02-22', training_experience: 'intermediate', days: 4 })), base('preg-30wk', f(66, 168, { health_conditions: ['pregnancy'], due_date: '2026-11-20', training_experience: 'intermediate', days: 3 })),
  base('preg-nodate', f(66, 168, { health_conditions: ['pregnancy'], training_experience: 'novice', equipment_access: 'home_gym', days: 3 })), base('preg-nokit', f(70, 165, { health_conditions: ['pregnancy'], due_date: '2027-02-22', equipment_access: 'bodyweight', days: 3 })),
]
const only = (...items: string[]) => ({ kit_statements: [{ mode: 'only', items }] })
const on = (mask: string) => ({ training_days: DAYS.map((day, k) => ({ day, available: mask[k] === '1' })) })
const BAR = { equipment_access: 'home_gym', ...only('barbell', 'squat_rack', 'bench') }
/** The third review's people (25 Dec 2026): numbered as that review numbered them, and beginners who own a bar and nothing else. */
export const THIRD: Invented[] = [
  base('r16', f(117, 170, { age: 34, fitness_goal: 'conditioning', ...on('0010011') })),
  base('r82', f(98, 150, { age: 50, recovery_capacity: 'high', conditioning_preference: 'love', cardio_days_per_week: 0, fitness_goal: 'fat_loss', equipment_access: 'minimalist', ...only('dumbbells', 'bench'), training_style: 'bodybuilding', session_duration_preference: '20-30', ...on('1001000') })),
  base('r135', { age: 29, height_cm: 186, weight_kg: 76, activity_level: 'sedentary', conditioning_preference: 'avoid', fitness_goal: 'functional', training_style: 'bodybuilding', session_duration_preference: '30-45', ...on('1111010') }),
  base('r145', { age: 23, height_cm: 192, weight_kg: 129, activity_level: 'sedentary', fitness_goal: 'functional', training_experience: 'novice', kit: 'kettlebell', training_style: 'functional', ...on('0000011') }),
  base('r178', f(105, 159, { age: 49, activity_level: 'moderate', recovery_capacity: 'low', fitness_goal: 'functional', equipment_access: 'home_gym', ...only('barbell', 'squat_rack', 'bench', 'pull_up_bar'), training_style: 'combat', session_duration_preference: '90+', ...on('1101001') })),
  base('r240', { age: 22, height_cm: 187, weight_kg: 81, activity_level: 'moderate', recovery_capacity: 'high', conditioning_preference: 'love', cardio_days_per_week: 0, fitness_goal: 'functional', training_style: 'functional', session_duration_preference: '30-45', ...on('0100100') }),
  base('r258', f(76, 169, { age: 52, conditioning_preference: 'love', cardio_days_per_week: 2, fitness_goal: 'fat_loss', training_experience: 'advanced', equipment_access: 'minimalist', health_conditions: ['diabetes'], session_duration_preference: '60-90', days: 7 })),
  base('r279', { age: 32, height_cm: 184, weight_kg: 127, activity_level: 'active', conditioning_preference: 'avoid', fitness_goal: 'conditioning', equipment_access: 'minimalist', ...only('kettlebell', 'bands'), training_style: 'combat', injuries: ['shoulders', 'elbows'], session_duration_preference: '90+', ...on('0101000') }),
  base('seven-cardio2-man', { training_experience: 'intermediate', conditioning_preference: 'love', cardio_days_per_week: 2, session_duration_preference: '60-90', days: 7 }), base('six-cardio2', f(68, 168, { training_experience: 'novice', conditioning_preference: 'love', cardio_days_per_week: 2, fitness_goal: 'fat_loss', equipment_access: 'home_gym', days: 6 })),
  base('bar-f55', f(55, 162, BAR)), base('bar-f62', f(62, 165, BAR)), base('bar-f75', f(75, 165, { ...BAR, days: 4 })), base('bar-f100', f(100, 165, BAR)), base('bar-m66', { ...BAR, age: 45, weight_kg: 66, height_cm: 174, fitness_goal: 'fat_loss', days: 4 }), base('bar-m80', { ...BAR }),
  // 26 Dec 2026, the last review: a bodybuilding week whose only row is the bar's, and sore wrists with bands, whose new push-ups took the leg work.
  base('bar-f67-bb', f(67, 164, { ...BAR, age: 54, training_style: 'bodybuilding' })),
  base('r53', { age: 63, height_cm: 169, weight_kg: 138, equipment_access: 'minimalist', ...only('bands'), fitness_goal: 'conditioning', training_style: 'bodybuilding', recovery_capacity: 'high', conditioning_preference: 'love', cardio_days_per_week: 1, injuries: ['wrists'], session_duration_preference: '60-90', ...on('1001010') }),
]
export const PEOPLE: Invented[] = [...REVIEWED.map(drawn), ...SPREAD.map(drawn), ...SEVEN.map(drawn), ...NAMED, ...THIRD]
export const SEEDS = ['a', 'b', 'c']
/** People whose three draws happened to hold a different set of moves on the two trees: ten draws, or luck decides. */
export const MORE_DRAWS = new Set(['heart-intermediate-minimalist', 'heavy105-full_gym', 'd185', 'd100', 'd95', 'd21', 'r258'])
export const seedsFor = (id: string): string[] => (MORE_DRAWS.has(id) ? [...'abcdefghij'] : SEEDS)
