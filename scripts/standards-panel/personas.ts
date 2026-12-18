// The standards panel's people (Builder P1, 18 Dec 2026): 31 fixed, realistic people across the space the app serves.
//
// A FIXTURE CHOOSES THE INPUT, NEVER THE OUTPUT. Each person is a set of setup ANSWERS, run through the app's own
// profile assembly (`assembleProfile`), exactly as a finished setup conversation would be. Nothing here writes a plan,
// a weight or a meal. The two things setup does not carry are set the way the app sets them afterwards: a due date
// (Profile) and an id.
//
// Answers are the app's own vocabulary (onboarding-slots.ts). The `covers` tags exist so a gate can prove the panel
// still spans the space (every tag the brief names is held by at least one person).
import { assembleProfile, initialSlotValues, type OnboardingSlotValues } from '../../src/lib/onboarding-slots'
import { getAppNow, getLocalDateString } from '../../src/lib/dev-clock'
import type { UserProfile } from '../../src/lib/types'

export interface Persona {
  id: string
  label: string
  covers: readonly string[]
  slots: Partial<OnboardingSlotValues>
  /** Weeks pregnant today; the due date is set from it, as Profile does. */
  pregnantWeeks?: number
}

const D = {
  2: ['Mon', 'Thu'], 3: ['Mon', 'Wed', 'Fri'], 4: ['Mon', 'Tue', 'Thu', 'Fri'],
  5: ['Mon', 'Tue', 'Wed', 'Fri', 'Sat'], 6: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
} as const

const MUAY = JSON.stringify([{ name: 'Muay Thai', intensity: 0.8, days: ['Tuesday', 'Thursday'], movement_demands: ['striking', 'knee_dominant', 'conditioning'], timeOfDay: 'evening' }])

type Base = Pick<OnboardingSlotValues, 'age' | 'gender' | 'heightCm' | 'weightKg'>
const body = (age: number, gender: 'male' | 'female', heightCm: number, weightKg: number): Base => ({ age: String(age), gender, heightCm: String(heightCm), weightKg: String(weightKg) })

export const PERSONAS: readonly Persona[] = [
  { id: 'P01', label: 'Beginner woman, 34, fat loss, full gym, 3 days', covers: ['beginner', 'female', 'full_gym', 'fat_loss', '3days', '45-60'],
    slots: { ...body(34, 'female', 165, 74), fitnessGoal: 'fat_loss', trainingDays: [...D[3]], trainingExperience: 'beginner', equipment: 'full_gym', trainingStyle: 'functional', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'light', startPreference: 'train' } },
  { id: 'P02', label: 'Beginner boy, 17, fat loss, full gym, 3 days', covers: ['beginner', 'male', 'age17', 'full_gym', 'fat_loss', '3days', '30-45'],
    slots: { ...body(17, 'male', 175, 84), fitnessGoal: 'fat_loss', trainingDays: [...D[3]], trainingExperience: 'beginner', equipment: 'full_gym', trainingStyle: 'hybrid', sessionDuration: '30-45', recoveryCapacity: 'high', conditioningPreference: 'love', activityLevel: 'moderate', startPreference: 'train' } },
  { id: 'P03', label: 'Beginner woman, 68, home dumbbells, functional, 2 days', covers: ['beginner', 'female', 'age60plus', 'home_dumbbells', 'functional', '2days', '30-45'],
    slots: { ...body(68, 'female', 160, 66), fitnessGoal: 'functional', trainingDays: [...D[2]], trainingExperience: 'beginner', equipment: 'home_gym', trainingStyle: 'functional', sessionDuration: '30-45', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'light', startPreference: 'train' } },
  { id: 'P04', label: 'Beginner man, 72, bodyweight only, 3 days, 20-30 min', covers: ['beginner', 'male', 'age60plus', 'age72', 'bodyweight', '3days', '20-30'],
    slots: { ...body(72, 'male', 172, 80), fitnessGoal: 'functional', trainingDays: [...D[3]], trainingExperience: 'beginner', equipment: 'bodyweight', trainingStyle: 'functional', sessionDuration: '20-30', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'light', startPreference: 'train' } },
  { id: 'P05', label: 'Novice man, 45, muscle gain, full gym, 4 days', covers: ['novice', 'male', 'full_gym', 'hypertrophy', '4days', '60-90'],
    slots: { ...body(45, 'male', 180, 86), fitnessGoal: 'hypertrophy', trainingDays: [...D[4]], trainingExperience: 'novice', equipment: 'full_gym', trainingStyle: 'bodybuilding', sessionDuration: '60-90', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'moderate', startPreference: 'train' } },
  { id: 'P06', label: 'Intermediate woman, 29, muscle gain, full gym, 5 days', covers: ['intermediate', 'female', 'full_gym', 'hypertrophy', '5days', '60-90'],
    slots: { ...body(29, 'female', 168, 62), fitnessGoal: 'hypertrophy', trainingDays: [...D[5]], trainingExperience: 'intermediate', equipment: 'full_gym', trainingStyle: 'bodybuilding', sessionDuration: '60-90', recoveryCapacity: 'high', conditioningPreference: 'avoid', activityLevel: 'active', startPreference: 'train' } },
  { id: 'P07', label: 'Advanced man, 31, muscle gain, full gym, 6 days', covers: ['advanced', 'male', 'full_gym', 'hypertrophy', '6days', '60-90'],
    slots: { ...body(31, 'male', 183, 92), fitnessGoal: 'hypertrophy', trainingDays: [...D[6]], trainingExperience: 'advanced', equipment: 'full_gym', trainingStyle: 'bodybuilding', sessionDuration: '60-90', recoveryCapacity: 'high', conditioningPreference: 'avoid', activityLevel: 'very_active', startPreference: 'train' } },
  { id: 'P08', label: 'Advanced woman, 38, functional, full gym, 4 days', covers: ['advanced', 'female', 'full_gym', 'functional', '4days', '45-60'],
    slots: { ...body(38, 'female', 170, 68), fitnessGoal: 'functional', trainingDays: [...D[4]], trainingExperience: 'advanced', equipment: 'full_gym', trainingStyle: 'functional', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'love', activityLevel: 'active', startPreference: 'train' } },
  { id: 'P09', label: 'Intermediate man, 52, conditioning, home dumbbells, 4 days', covers: ['intermediate', 'male', 'home_dumbbells', 'conditioning', '4days', '45-60'],
    slots: { ...body(52, 'male', 178, 88), fitnessGoal: 'conditioning', trainingDays: [...D[4]], trainingExperience: 'intermediate', equipment: 'home_gym', trainingStyle: 'hybrid', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'love', activityLevel: 'moderate', startPreference: 'train' } },
  { id: 'P10', label: 'Novice woman, 41, fat loss, bodyweight only, 3 days', covers: ['novice', 'female', 'bodyweight', 'fat_loss', '3days', '30-45'],
    slots: { ...body(41, 'female', 163, 82), fitnessGoal: 'fat_loss', trainingDays: [...D[3]], trainingExperience: 'novice', equipment: 'bodyweight', trainingStyle: 'functional', sessionDuration: '30-45', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'sedentary', startPreference: 'train' } },
  { id: 'P11', label: 'Beginner woman, 28, minimal kit, functional, 2 days, 20-30 min', covers: ['beginner', 'female', 'minimalist', 'functional', '2days', '20-30'],
    slots: { ...body(28, 'female', 166, 60), fitnessGoal: 'functional', trainingDays: [...D[2]], trainingExperience: 'beginner', equipment: 'minimalist', trainingStyle: 'functional', sessionDuration: '20-30', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'light', startPreference: 'train' } },
  { id: 'P12', label: 'Intermediate man, 36, bad knee, muscle gain, full gym, 4 days', covers: ['intermediate', 'male', 'full_gym', 'hypertrophy', 'injury_knee', '4days', '60-90'],
    slots: { ...body(36, 'male', 181, 90), fitnessGoal: 'hypertrophy', trainingDays: [...D[4]], trainingExperience: 'intermediate', equipment: 'full_gym', trainingStyle: 'bodybuilding', sessionDuration: '60-90', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'moderate', startPreference: 'train', injuries: ['knees'] } },
  { id: 'P13', label: 'Novice woman, 50, bad back, fat loss, full gym, 3 days', covers: ['novice', 'female', 'full_gym', 'fat_loss', 'injury_back', '3days', '45-60'],
    slots: { ...body(50, 'female', 164, 79), fitnessGoal: 'fat_loss', trainingDays: [...D[3]], trainingExperience: 'novice', equipment: 'full_gym', trainingStyle: 'functional', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'light', startPreference: 'train', injuries: ['lower_back'] } },
  { id: 'P14', label: 'Intermediate man, 44, shoulder injury, muscle gain, full gym, 4 days', covers: ['intermediate', 'male', 'full_gym', 'hypertrophy', 'injury_shoulder', '4days', '45-60'],
    slots: { ...body(44, 'male', 179, 85), fitnessGoal: 'hypertrophy', trainingDays: [...D[4]], trainingExperience: 'intermediate', equipment: 'full_gym', trainingStyle: 'bodybuilding', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'moderate', startPreference: 'train', injuries: ['shoulders'] } },
  { id: 'P15', label: 'Novice woman, 33, an "Other" injury, functional, full gym, 3 days', covers: ['novice', 'female', 'full_gym', 'functional', 'injury_other', '3days', '45-60'],
    slots: { ...body(33, 'female', 167, 64), fitnessGoal: 'functional', trainingDays: [...D[3]], trainingExperience: 'novice', equipment: 'full_gym', trainingStyle: 'functional', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'moderate', startPreference: 'train', injuries: ['Other: groin strain, there a while'] } },
  { id: 'P16', label: 'Intermediate man, 58, high blood pressure, muscle gain, full gym, 3 days', covers: ['intermediate', 'male', 'full_gym', 'hypertrophy', 'condition', 'condition_bp', '3days', '45-60'],
    slots: { ...body(58, 'male', 176, 92), fitnessGoal: 'hypertrophy', trainingDays: [...D[3]], trainingExperience: 'intermediate', equipment: 'full_gym', trainingStyle: 'bodybuilding', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'moderate', startPreference: 'train', injuries: ['high_blood_pressure'] } },
  { id: 'P17', label: 'Beginner woman, 61, diabetes, fat loss, full gym, 3 days', covers: ['beginner', 'female', 'age60plus', 'full_gym', 'fat_loss', 'condition', 'condition_diabetes', '3days', '30-45'],
    slots: { ...body(61, 'female', 162, 84), fitnessGoal: 'fat_loss', trainingDays: [...D[3]], trainingExperience: 'beginner', equipment: 'full_gym', trainingStyle: 'functional', sessionDuration: '30-45', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'light', startPreference: 'train', injuries: ['diabetes'] } },
  { id: 'P18', label: 'Intermediate man, 47, heart condition, conditioning, full gym, 3 days', covers: ['intermediate', 'male', 'full_gym', 'conditioning', 'condition', 'condition_heart', '3days', '30-45'],
    slots: { ...body(47, 'male', 177, 83), fitnessGoal: 'conditioning', trainingDays: [...D[3]], trainingExperience: 'intermediate', equipment: 'full_gym', trainingStyle: 'hybrid', sessionDuration: '30-45', recoveryCapacity: 'moderate', conditioningPreference: 'love', activityLevel: 'moderate', startPreference: 'train', injuries: ['heart_condition'] } },
  { id: 'P19', label: 'Novice woman, 29, pregnant (12 weeks), functional, full gym, 3 days', covers: ['novice', 'female', 'full_gym', 'functional', 'pregnant_early', 'condition', '3days', '45-60'],
    slots: { ...body(29, 'female', 168, 66), fitnessGoal: 'functional', trainingDays: [...D[3]], trainingExperience: 'novice', equipment: 'full_gym', trainingStyle: 'functional', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'moderate', startPreference: 'train', injuries: ['pregnancy'] }, pregnantWeeks: 12 },
  { id: 'P20', label: 'Intermediate woman, 32, pregnant (24 weeks), muscle gain, full gym, 4 days', covers: ['intermediate', 'female', 'full_gym', 'hypertrophy', 'pregnant_mid', 'condition', '4days', '45-60'],
    slots: { ...body(32, 'female', 170, 70), fitnessGoal: 'hypertrophy', trainingDays: [...D[4]], trainingExperience: 'intermediate', equipment: 'full_gym', trainingStyle: 'bodybuilding', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'moderate', startPreference: 'train', injuries: ['pregnancy'] }, pregnantWeeks: 24 },
  { id: 'P21', label: 'Beginner woman, 35, pregnant (33 weeks), functional, home dumbbells, 3 days', covers: ['beginner', 'female', 'home_dumbbells', 'functional', 'pregnant_late', 'condition', '3days', '30-45'],
    slots: { ...body(35, 'female', 165, 74), fitnessGoal: 'functional', trainingDays: [...D[3]], trainingExperience: 'beginner', equipment: 'home_gym', trainingStyle: 'functional', sessionDuration: '30-45', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'light', startPreference: 'train', injuries: ['pregnancy'] }, pregnantWeeks: 33 },
  { id: 'P22', label: 'Intermediate man, 27, Muay Thai twice a week, conditioning, full gym, 4 days', covers: ['intermediate', 'male', 'full_gym', 'conditioning', 'combat', 'other_sport', '4days', '45-60'],
    slots: { ...body(27, 'male', 177, 78), fitnessGoal: 'conditioning', trainingDays: [...D[4]], trainingExperience: 'intermediate', equipment: 'full_gym', trainingStyle: 'combat', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'love', activityLevel: 'very_active', startPreference: 'train', otherSports: MUAY } },
  { id: 'P23', label: 'Novice woman, 35, training for a half marathon, conditioning, minimal kit, 4 days', covers: ['novice', 'female', 'minimalist', 'conditioning', 'runner', '4days', '45-60'],
    slots: { ...body(35, 'female', 169, 61), fitnessGoal: 'conditioning', trainingDays: [...D[4]], trainingExperience: 'novice', equipment: 'minimalist', trainingStyle: 'hybrid', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'love', activityLevel: 'active', startPreference: 'train', runningGoal: 'half', cardioDays: '2' } },
  { id: 'P24', label: 'Intermediate woman, 42, low recovery, muscle gain, full gym, 4 days', covers: ['intermediate', 'female', 'full_gym', 'hypertrophy', 'low_recovery', '4days', '45-60'],
    slots: { ...body(42, 'female', 166, 67), fitnessGoal: 'hypertrophy', trainingDays: [...D[4]], trainingExperience: 'intermediate', equipment: 'full_gym', trainingStyle: 'bodybuilding', sessionDuration: '45-60', recoveryCapacity: 'low', conditioningPreference: 'avoid', activityLevel: 'light', startPreference: 'train' } },
  { id: 'P25', label: 'Intermediate man, 30, vegan, muscle gain, full gym, 4 days', covers: ['intermediate', 'male', 'full_gym', 'hypertrophy', 'vegan', '4days', '60-90'],
    slots: { ...body(30, 'male', 182, 79), fitnessGoal: 'hypertrophy', trainingDays: [...D[4]], trainingExperience: 'intermediate', equipment: 'full_gym', trainingStyle: 'bodybuilding', sessionDuration: '60-90', recoveryCapacity: 'high', conditioningPreference: 'tolerate', activityLevel: 'active', startPreference: 'train', dietaryPreferences: ['vegan'] } },
  { id: 'P26', label: 'Novice woman, 26, nut allergy, fat loss, full gym, 3 days', covers: ['novice', 'female', 'full_gym', 'fat_loss', 'nut_allergy', '3days', '45-60'],
    slots: { ...body(26, 'female', 164, 70), fitnessGoal: 'fat_loss', trainingDays: [...D[3]], trainingExperience: 'novice', equipment: 'full_gym', trainingStyle: 'hybrid', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'moderate', startPreference: 'train', dietaryPreferences: ['nut-free'] } },
  { id: 'P27', label: 'Beginner man, 46, very heavy (150 kg, BMI 46), fat loss, home dumbbells, 3 days', covers: ['beginner', 'male', 'home_dumbbells', 'fat_loss', 'very_heavy', '3days', '30-45'],
    slots: { ...body(46, 'male', 180, 150), fitnessGoal: 'fat_loss', trainingDays: [...D[3]], trainingExperience: 'beginner', equipment: 'home_gym', trainingStyle: 'functional', sessionDuration: '30-45', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'sedentary', startPreference: 'train' } },
  { id: 'P28', label: 'Novice woman, 39, dumbbells to 12 kg, muscle gain, 4 days', covers: ['novice', 'female', 'home_dumbbells', 'hypertrophy', 'stated_ceiling', '4days', '45-60'],
    slots: { ...body(39, 'female', 167, 63), fitnessGoal: 'hypertrophy', trainingDays: [...D[4]], trainingExperience: 'novice', equipment: 'home_gym', trainingStyle: 'bodybuilding', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'light', startPreference: 'train', maxDumbbellKg: '12' } },
  { id: 'P29', label: 'Advanced man, 70, functional, full gym, 3 days', covers: ['advanced', 'male', 'age60plus', 'age70plus', 'full_gym', 'functional', '3days', '45-60'],
    slots: { ...body(70, 'male', 175, 78), fitnessGoal: 'functional', trainingDays: [...D[3]], trainingExperience: 'advanced', equipment: 'full_gym', trainingStyle: 'functional', sessionDuration: '45-60', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'active', startPreference: 'train' } },
  { id: 'P30', label: 'Intermediate man, 35, 20-30 minutes, muscle gain, full gym, 5 days', covers: ['intermediate', 'male', 'full_gym', 'hypertrophy', '5days', '20-30'],
    slots: { ...body(35, 'male', 180, 84), fitnessGoal: 'hypertrophy', trainingDays: [...D[5]], trainingExperience: 'intermediate', equipment: 'full_gym', trainingStyle: 'bodybuilding', sessionDuration: '20-30', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'moderate', startPreference: 'train' } },
  { id: 'P31', label: 'Novice woman, 40, two long days, muscle gain, full gym', covers: ['novice', 'female', 'full_gym', 'hypertrophy', '2days', '60-90'],
    slots: { ...body(40, 'female', 165, 68), fitnessGoal: 'hypertrophy', trainingDays: [...D[2]], trainingExperience: 'novice', equipment: 'full_gym', trainingStyle: 'bodybuilding', sessionDuration: '60-90', recoveryCapacity: 'moderate', conditioningPreference: 'tolerate', activityLevel: 'light', startPreference: 'train' } },
]

/** The person as the app assembles them: setup answers through `assembleProfile`, then the due date Profile adds. */
export function buildProfile(persona: Persona): UserProfile {
  const p = assembleProfile({ ...initialSlotValues(), displayName: persona.id, mealsPerDay: 3, includeSnacks: true, cookingTime: 'moderate', ...persona.slots } as OnboardingSlotValues) as UserProfile & { due_date?: string }
  ;(p as { id?: string }).id = `panel-${persona.id}`
  if (persona.pregnantWeeks != null) {
    const due = new Date(getAppNow(undefined).getTime() + (40 - persona.pregnantWeeks) * 7 * 86_400_000)
    p.due_date = getLocalDateString(due)
  }
  return p
}
