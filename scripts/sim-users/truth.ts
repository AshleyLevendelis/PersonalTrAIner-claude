// ---------------------------------------------------------------------------
// THE SIMULATED LIFTER'S HIDDEN STRENGTH (sim:users). Written independently of the app's pricing on purpose: if the
// truth were the app's own estimate, a wrong estimate could never be seen. The model is a CSCS rule of thumb, stated in
// docs/plans/sim-users.md with its basis, and it is deliberately coarse: it drives realistic reps, and the detectors
// that lean on it (a first weight he cannot lift) use wide margins.
//
//   One-rep max of the lift as its natural implement carries it, as a multiple of a reference 80 kg intermediate man,
//   scaled by body weight (allometric, ^0.67), experience, sex (upper / lower body), age, pregnancy, and a per-person
//   and per-lift spread. Reps at a weight: Epley inverted, minus fatigue across sets.
// ---------------------------------------------------------------------------
import type { ExerciseEntry } from '../../src/lib/exercise-db'
import { categorize, loadingMode, isExternallyLoaded } from '../../src/lib/load-prescription'
import { seededRngFromKey } from '../../src/lib/seeded-random'
import type { SimPerson } from './people'

/**
 * ONE LIFT AGAINST ITS SISTER, where the category gave both the same strength (2 Jan 2027). From the published strength tables (kilos lifted once at the same body
 * weight and level): an incline press is about 80 to 85% of the flat one, and a hip thrust is over the squat (it stood at the Romanian deadlift, under it). The
 * Romanian deadlift itself is 75 to 80% of the deadlift: 1.47 against 1.9 (it stood at 1.2, 63%). A front squat is at 80% by the catalogue's own share.
 */
const SISTER: readonly (readonly [RegExp, number])[] = [[/^incline .*press/i, 0.83], [/hip thrust/i, 1.2]]
/** One-rep max of the lift on its NATURAL implement, total load, as a multiple of body weight, reference 80 kg intermediate man. */
const CATEGORY_RATIO: Record<string, number> = {
  squat: 1.5, deadlift: 1.9, hinge_accessory: 1.47, bench: 1.15, overhead: 0.7, row: 1.0, pulldown: 0.9, shrug: 1.7,
  isolation_bicep: 0.45, isolation_tricep: 0.45, isolation_shoulder: 0.4, isolation_rear_delt: 0.3, isolation_chest: 0.6,
  isolation_lat: 0.6, isolation_quad: 1.0, isolation_hamstring: 0.7, isolation_trap: 1.7, leg_press: 2.8, carry: 1.4,
  overhead_carry: 0.5, goblet_squat: 0.55, kettlebell_swing: 0.6, single_leg_dumbbell: 0.7,
}
const PATTERN_RATIO: Record<string, number> = {
  knee_dominant: 1.2, hip_hinge: 1.2, horizontal_push: 0.9, vertical_push: 0.6, horizontal_pull: 0.9, vertical_pull: 0.85,
  single_leg: 0.7, core: 0.4, isolation_calf: 2.0, calf: 2.0,
}
/** Lifts whose natural implement is a bar or a stack: a dumbbell pair carries about 0.8 of it (0.4 a hand). */
const BAR_NATIVE = new Set(['squat', 'deadlift', 'hinge_accessory', 'bench', 'overhead', 'row', 'pulldown', 'shrug', 'isolation_bicep', 'isolation_tricep',
  'isolation_quad', 'isolation_hamstring', 'isolation_lat', 'isolation_trap', 'leg_press'])
const EXPERIENCE = { beginner: 0.55, novice: 0.75, intermediate: 1.0, advanced: 1.25 } as const
const UPPER = new Set(['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'])
/** Weekly gain in strength while training, by real experience (a beginner's first months are the fastest). */
export const WEEKLY_GAIN = { beginner: 0.02, novice: 0.012, intermediate: 0.006, advanced: 0.003 } as const

/** Max reps at bodyweight, reference 80 kg intermediate man. */
function bodyweightReferenceReps(e: ExerciseEntry): number {
  const n = e.name.toLowerCase()
  if (/assist/.test(n)) return 18
  if (/negative/.test(n)) return 12
  switch (e.movement_pattern) {
    case 'vertical_pull': return 10
    case 'horizontal_pull': return 15
    case 'horizontal_push': return /dip/.test(n) ? 14 : /pike|handstand|archer|one[- ]arm|pseudo/.test(n) ? 8 : /incline|knee|wall/.test(n) ? 38 : 28
    case 'vertical_push': return /dip/.test(n) ? 14 : 8
    case 'knee_dominant': return /pistol|shrimp|sissy|nordic/.test(n) ? 6 : /jump/.test(n) ? 25 : 45
    case 'single_leg': return /pistol|shrimp/.test(n) ? 6 : 20
    case 'hip_hinge': return /nordic/.test(n) ? 5 : 30
    case 'core': return 30
    default: return 25
  }
}

export interface LiftTruth {
  /** Loaded lift: one-rep max in the unit the card prints (per hand for a pair, per side for a one-sided load, else total). */
  e1rmKg?: number
  /** Bodyweight lift: one-rep max in body-weight units (1 + reps/30 at bodyweight). */
  e1Bw?: number
}

export class Lifter {
  private lifts = new Map<string, LiftTruth>()
  private rng: () => number
  constructor(readonly person: SimPerson) { this.rng = seededRngFromKey(`${person.key}|lifter`) }
  noise(): number { return this.rng() }

  private scale(e: ExerciseEntry, typical = false): number {
    const p = this.person.profile
    const upper = UPPER.has(e.movement_pattern) || /isolation_(bicep|tricep|shoulder|rear_delt|chest|lat|trap)/.test(categorize(e) ?? '')
    // Bodyweight upper-body work is relative to a lighter body, so the gap is narrower than on a bar.
    const sex = p.gender === 'female' ? (upper ? (isExternallyLoaded(e) ? 0.55 : 0.7) : 0.7) : 1
    const age = p.age ?? 30
    const ageF = age > 40 ? Math.max(0.6, 1 - 0.008 * (age - 40)) : age < 18 ? 0.9 : 1
    const preg = (p.health_conditions ?? []).includes('pregnancy') ? 0.9 : 1
    const spread = Math.exp((seededRngFromKey(`${this.person.key}|${e.name}`)() - 0.5) * 0.3) // per-lift ±15%
    // TYPICAL: a person with his answers (age, sex, body, the experience he SAID), without his own spread: what the app
    // can fairly be asked to know before he lifts anything.
    if (typical) return EXPERIENCE[(p.training_experience ?? 'beginner') as keyof typeof EXPERIENCE] * sex * ageF * preg
    return EXPERIENCE[this.person.trueExperience] * sex * ageF * preg * this.person.strengthScale * spread
  }

  truth(e: ExerciseEntry, typical = false): LiftTruth {
    const have = typical ? undefined : this.lifts.get(e.name)
    if (have) return have
    const bw = this.person.profile.weight_kg ?? 80
    let t: LiftTruth
    if (!isExternallyLoaded(e)) {
      const ref = bodyweightReferenceReps(e)
      const rel = Math.pow(80 / bw, 0.33) // heavier bodies move their own weight less easily
      // The strength scales the reps OVER bodyweight, not the bodyweight itself: anyone can stand up from a chair, and
      // a strict pull-up has a threshold below which there are none.
      t = { e1Bw: 1 + (ref / 30) * this.scale(e, typical) * rel - (e.movement_pattern === 'vertical_pull' && !/assist/i.test(e.name) ? 0.1 : 0) }
    } else {
      const cat = categorize(e) ?? ''
      const ratio = CATEGORY_RATIO[cat] ?? PATTERN_RATIO[e.movement_pattern] ?? 0.5
      let total = ratio * 80 * Math.pow(bw / 80, 0.67) * this.scale(e, typical) * (e.price_fraction ?? 1) * (SISTER.find(x => x[0].test(e.name))?.[1] ?? 1)
      // A landmine lifts one end of a bar: the load on the sleeve is about twice what the hands feel.
      if (/landmine/i.test(e.name)) total *= 2
      // A calf raise holding a dumbbell: the body is most of the load, the dumbbell a small part of it.
      if (/calf/i.test(e.name) && /dumbbell|kettlebell/i.test(e.equipment.join(','))) total *= 0.3
      const mode = loadingMode(e)
      // Into the card's unit.
      if (mode === 'dumbbell') total *= e.unilateral ? (cat === 'row' ? 0.55 : 0.5) : (BAR_NATIVE.has(cat) ? 0.42 : 0.5)
      else if (mode === 'single_implement') total *= e.unilateral && BAR_NATIVE.has(cat) ? (cat === 'row' ? 0.55 : 0.45) : 1
      else if (e.unilateral) total *= 0.55
      t = { e1rmKg: total }
    }
    if (!typical) this.lifts.set(e.name, t)
    return t
  }

  /** Reps he can do, fresh, to failure, at this weight (card units). setIndex adds fatigue: about half a rep a set. */
  capacity(e: ExerciseEntry, kg: number | null, addedKg: number | null, setIndex = 0, typical = false): number {
    const t = this.truth(e, typical)
    const fatigue = 0.5 * setIndex
    if (t.e1Bw != null) {
      const bw = this.person.profile.weight_kg ?? 80
      const eff = 1 + (addedKg ?? 0) / bw
      return Math.max(0, 30 * (t.e1Bw / eff - 1) - fatigue)
    }
    if (!kg || kg <= 0 || t.e1rmKg == null) return 40
    return Math.max(0, 30 * (t.e1rmKg / kg - 1) - fatigue)
  }

  /** The heaviest weight (card units) he could lift for `reps`, fresh, to failure. */
  loadFor(e: ExerciseEntry, reps: number): number | null {
    const t = this.truth(e)
    return t.e1rmKg != null ? t.e1rmKg / (1 + reps / 30) : null
  }

  /** A week of training done: stronger. A week missed: a little weaker. */
  endWeek(trained: boolean): void {
    const f = trained ? 1 + WEEKLY_GAIN[this.person.trueExperience] : 0.99
    for (const t of this.lifts.values()) {
      if (t.e1rmKg != null) t.e1rmKg *= f
      if (t.e1Bw != null) t.e1Bw *= f
    }
  }
}
