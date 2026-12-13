// ---------------------------------------------------------------------------
// THE COOL-DOWN (Builder B4, 11 Dec 2026; the coaching rulebook's T16; Ashley, 10 Dec 2026: "we never prescribe a
// warm-down or cool-down", and his 11 Dec "a 5-min cool-down"). Three to five minutes in the Finish section:
//   - after conditioning, intervals or a heavy day, easy movement first to bring the heart rate down;
//   - after lifting, two or three stretches of 30-60 seconds for the muscles the day worked.
// SAID HONESTLY (CSCS, the rulebook): a cool-down is for how it feels and for range of motion. It does not prevent
// soreness and it does not flush lactic acid, and the app never says either.
// OPEN BY DEFAULT for a beginner and from 60 (they benefit most from the routine and the slower return to rest);
// one tap to show for everyone else. NEVER WORK TIME: it is offered only when the session leaves room for it under its
// own maximum, so it is the first thing a tight day drops, and it is optional on every day.
// Derived at render time from the day as it stands; never stored on the plan. Joints on the injuries list and
// pregnancy choose the version of a stretch (never lying flat, nothing that loads a sore joint).
// ---------------------------------------------------------------------------
import { INJURED_JOINTS, getExerciseEntry, type MovementPattern } from './exercise-db'
import { workIntensity } from './warmup'
import { isPregnant } from './health-conditions'
import { partitionInjuries } from './onboarding-slots'
import { estimateDaySeconds, getSessionMaximumSeconds } from './session-duration'
import type { SessionDuration, WorkoutDay } from './types'
import { injuriesKnown } from './injuries-known'

export interface CoolDownItem { name: string; prescription: string; seconds: number }
export interface CoolDown {
  items: CoolDownItem[]
  totalSeconds: number
  /** Shown open (beginners, from 60) or behind one tap. */
  openByDefault: boolean
}

/** The one line the card says about it, and nothing more. */
export const COOL_DOWN_WHY = 'Optional. For how it feels and your range of motion.'

type Area = 'quads' | 'hamstrings' | 'glutes' | 'hip_flexors' | 'chest' | 'lats' | 'upper_back' | 'triceps' | 'calves'
interface Stretch {
  area: Area; name: string; prescription: string; seconds: number; joints: string[]
  /** The version while pregnant, where the usual one kneels or gets down to the floor (CSCS, mine, below). */
  pregnant?: { name: string; prescription: string }
}

/** One stretch an area, the version kind to most joints; held, never bounced. */
const STRETCHES: Stretch[] = [
  { area: 'quads', name: 'Standing Quad Stretch', prescription: '30-45s each leg, hold a wall', seconds: 75, joints: ['knee'] },
  { area: 'hamstrings', name: 'Seated Hamstring Stretch', prescription: '30-45s each leg, back long', seconds: 75, joints: ['lower_back_axial'],
    pregnant: { name: 'Standing Hamstring Stretch', prescription: '30s each leg, heel on a low step, back long' } },
  // PREGNANT: ON A BENCH OR CHAIR (B5, the lead's list; CSCS, mine): the floor version means getting down and up, which the
  // other pregnant versions avoid; seated tall on a bench the same stretch needs neither.
  { area: 'glutes', name: 'Seated Figure-4 Stretch', prescription: '30-45s each side', seconds: 75, joints: ['hip'],
    pregnant: { name: 'Figure-4 Stretch on a Bench', prescription: '30s each side, sit tall on a bench or chair' } },
  // THE HIP AS WELL AS THE KNEE (the lead's review, 11 Dec 2026): the hip flexor stretch takes the front of the hip to
  // its end range, so "Hips & pelvis" on the injuries list leaves it out too.
  { area: 'hip_flexors', name: 'Half-Kneeling Hip Flexor Stretch', prescription: '30-45s each side, squeeze the back glute', seconds: 75, joints: ['knee', 'hip'],
    pregnant: { name: 'Standing Hip Flexor Stretch', prescription: '30s each side, split stance, hold a wall' } },
  { area: 'chest', name: 'Doorway Chest Stretch', prescription: '30-45s, elbows at shoulder height', seconds: 45, joints: ['shoulder'] },
  { area: 'lats', name: 'Kneeling Lat Stretch on a Bench', prescription: '30-45s, sink the chest', seconds: 45, joints: ['shoulder'],
    pregnant: { name: 'Standing Lat Stretch at a Rail', prescription: '30s, hands on a rail, hips back' } },
  { area: 'upper_back', name: 'Cross-Body Shoulder Stretch', prescription: '30s each arm', seconds: 60, joints: ['shoulder'] },
  { area: 'triceps', name: 'Overhead Triceps Stretch', prescription: '30s each arm', seconds: 60, joints: ['shoulder', 'elbow'] },
  { area: 'calves', name: 'Wall Calf Stretch', prescription: '30s each leg, heel down', seconds: 60, joints: ['ankle'] },
]

const PATTERN_AREAS: Partial<Record<MovementPattern, Area[]>> = {
  knee_dominant: ['quads', 'glutes'],
  single_leg: ['quads', 'hip_flexors'],
  hip_hinge: ['hamstrings', 'glutes'],
  horizontal_push: ['chest', 'triceps'],
  vertical_push: ['triceps', 'lats'],
  horizontal_pull: ['upper_back', 'lats'],
  vertical_pull: ['lats', 'upper_back'],
  isolation_quad: ['quads'],
  isolation_hamstring: ['hamstrings'],
  isolation_calf: ['calves'],
  isolation_tricep: ['triceps'],
  isolation_shoulder: ['upper_back'],
}

const EASY_MOVEMENT: CoolDownItem = { name: 'Easy walk or bike', prescription: '2 min, until your breathing settles', seconds: 120 }

/**
 * A day hard enough to want the heart rate brought down first: conditioning, intervals, or heavy main work. HEAVY IS
 * THE WARM-UP'S OWN READING (warmup.ts workIntensity, the lead's ruling: sets of 5 or fewer, read off the range's
 * BOTTOM), so a 4-6 main lift is heavy here as it is there (the review found the cool-down reading the top).
 */
function dayRunsHot(day: WorkoutDay): boolean {
  if (day.recommendedCardio && !day.recommendedCardio.is_filler) return true
  return day.exercises.some(ex => {
    const entry = getExerciseEntry(ex.name)
    if (entry?.prescription_type === 'intervals' || entry?.mechanics_tier === 'cardio') return true
    return entry?.mechanics_tier === 'tier1_compound' && /\d/.test(ex.reps ?? '') && workIntensity(ex.reps) === 'heavy'
  })
}

/**
 * WHILE PREGNANT (CSCS, mine, 11 Dec 2026, the lead's review): pregnancy loosens the ligaments, so a stretch is taken to a
 * mild stretch only, never pushed to its end range, and a version that kneels or sits on the floor is swapped for a
 * standing one (getting down and up gets harder as the bump grows, and nothing here is ever done lying flat).
 */
const PREGNANT_TENSION = ', to a mild stretch only'
// (Also held to for an injury the app cannot place: see coolDownFor.)

export function coolDownFor(
  day: WorkoutDay | null | undefined,
  profile: { training_experience?: string | null; age?: number | null; injuries?: string[] | null; health_conditions?: readonly string[] | null; session_duration_preference?: SessionDuration | null } | null | undefined,
): CoolDown | null {
  if (!day || !profile || day.exercises.length === 0) return null
  // The areas the day worked, in session order, most-worked first.
  const counts = new Map<Area, number>()
  for (const ex of day.exercises) {
    const entry = getExerciseEntry(ex.name)
    if (!entry || entry.mechanics_tier === 'primer') continue
    for (const a of PATTERN_AREAS[entry.movement_pattern] ?? []) counts.set(a, (counts.get(a) ?? 0) + (ex.sets ?? 1))
  }
  if (counts.size === 0) return null
  const sore = new Set<string>((profile.injuries ?? []).flatMap(i => INJURED_JOINTS[i] ?? []))
  const hot = dayRunsHot(day)
  const want = hot ? 2 : 3
  const stretches = [...counts.entries()].sort((a, b) => b[1] - a[1])
    .map(([area]) => STRETCHES.find(s => s.area === area)!)
    .filter(s => s && !s.joints.some(j => sore.has(j)))
    .slice(0, want)
  if (stretches.length === 0 && !hot) return null
  // Easy movement alone (a hard day that worked nothing it has a stretch for) is three minutes, the cool-down's floor.
  const walk = stretches.length === 0 ? { ...EASY_MOVEMENT, prescription: '3 min, until your breathing settles', seconds: 180 } : EASY_MOVEMENT
  const pregnant = isPregnant(profile)
  // AN INJURY THE APP CANNOT PLACE ("Other", in his own words), OR AN INJURIES LIST NOT READ (B5, the lead's list; CSCS,
  // mine): no stretch can be left out for a joint nobody named, and none is (his "Other" keeps every exercise, so it keeps
  // every stretch). What changes is how far: the same mild stretch the pregnant version holds to, never the end range,
  // where an unknown sore spot is likeliest to be pulled. Not known is not "none".
  const unplaced = !injuriesKnown(profile) || partitionInjuries([...profile.injuries!]).unrecognised.length > 0
  const mild = pregnant || unplaced
  const items: CoolDownItem[] = [...(hot ? [walk] : []), ...stretches.map(s => {
    const v = pregnant && s.pregnant ? s.pregnant : s
    return { name: v.name, prescription: mild ? `${v.prescription}${PREGNANT_TENSION}` : v.prescription, seconds: s.seconds }
  })]
  const totalSeconds = items.reduce((n, i) => n + i.seconds, 0)
  // THE FIRST THING A TIGHT DAY DROPS: offered only inside the session's own maximum.
  const duration = profile.session_duration_preference ?? '45-60'
  if (estimateDaySeconds(day) + totalSeconds > getSessionMaximumSeconds(duration)) return null
  const openByDefault = profile.training_experience === 'beginner' || (profile.age ?? 0) >= 60
  return { items, totalSeconds, openByDefault }
}
