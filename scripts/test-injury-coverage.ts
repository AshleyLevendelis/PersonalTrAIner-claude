/**
 * Gate: every injury a user can report actually changes their plan.
 *
 * Found by generating two plans and diffing them. Three of the eight
 * INJURY_OPTIONS codes — hips, elbows, ankles — produced a plan BYTE-FOR-BYTE
 * IDENTICAL to a healthy person's. Someone with a bad hip was still handed
 * Deadlifts. The app collected the injury, stored it, showed it back on the
 * profile screen, and threw it away.
 *
 * It was known. `getFlaggedJoints`' own doc comment said "Only 5 of the 8
 * INJURY_OPTIONS codes are mapped — hips/ankles/elbows are collected at
 * onboarding but currently have no joint tag to filter on." Written down,
 * never acted on, and nothing failed while it was true.
 *
 * TWO CLAIMS, and they are different, which is why both are checked:
 *   §1 every code is MAPPED to a joint;
 *   §2 every code visibly CHANGES a plan.
 * `hip` and `elbow` were already valid joint names sitting on 1 and 2
 * exercises, so a mapping alone would have satisfied §1 while still doing
 * nothing. Coverage is not effect.
 */
import { setRandomSource, resetRandomSource, generateExercisePlan, getFlaggedJoints, isEquipmentAllowed } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { EXERCISE_DATABASE, contraindicatedJoints, getExerciseEntry, isContraindicatedFor, isIndicatedFor } from '../src/lib/exercise-db'
import { INJURY_OPTIONS } from '../src/lib/onboarding-slots'
import type { UserProfile, EquipmentAccess } from '../src/lib/types'
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

let failures = 0
const check = (l: string, ok: boolean, extra?: unknown) => {
  if (ok) console.log(`  ok: ${l}`)
  else { failures++; console.error(`  FAIL: ${l}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ''}`) }
}

const base = (injuries: string[], equipment_access: EquipmentAccess = 'full_gym'): UserProfile => ({
  age: 34, gender: 'male', height_cm: 178, weight_kg: 82, activity_level: 'moderate',
  fitness_goal: 'hypertrophy', preferred_time: 'morning', bmr: 1800, tdee: 2600,
  equipment_access, injuries, training_style: 'hybrid',
  training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation',
  training_days: [
    { day: 'Monday', available: true }, { day: 'Tuesday', available: true },
    { day: 'Wednesday', available: false }, { day: 'Thursday', available: true },
    { day: 'Friday', available: true }, { day: 'Saturday', available: false }, { day: 'Sunday', available: false },
  ],
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
  recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
  created_at: new Date().toISOString(),
} as unknown as UserProfile)

/** Seeded, because generation is deliberately random for variety and an unseeded diff would be a coin flip. */
const namesFor = (injuries: string[], tier: EquipmentAccess = 'full_gym'): string[] => {
  setRandomSource(seededRngFromKey(`injury-coverage:${tier}`))
  try { return generateExercisePlan(base(injuries, tier)).plan.flatMap(d => d.exercises.map(e => e.name)) }
  finally { resetRandomSource() }
}

const CODES = INJURY_OPTIONS.map(o => o.value)

console.log('\n1. Every injury the user can select is mapped to a joint')
{
  check('there are options to check, so this has teeth', CODES.length >= 8, CODES.length)
  const unmapped = CODES.filter(c => getFlaggedJoints([c]).size === 0)
  check('no selectable injury maps to nothing', unmapped.length === 0, unmapped)
}

console.log('\n2. ...and every one of them visibly CHANGES the plan')
{
  // The check that actually matters. A mapping to a joint nothing carries is
  // still a no-op, which is exactly what hip (1 tagged exercise) and elbow (2)
  // were before this.
  const healthy = namesFor([])
  // (A plan that already holds nothing the joint rules out has nothing to change: the session sheet writes no shrug and no push press, so a sore neck is
  // kept before it is ticked. What must never happen is a plan that holds one and keeps it.)
  const ruledOut = (code: string) => healthy.filter(n => { const e = getExerciseEntry(n); return !!e && isContraindicatedFor(e, getFlaggedJoints([code])) })
  const inert: string[] = []
  for (const code of CODES) {
    const injured = namesFor([code])
    const removed = healthy.filter(n => !injured.includes(n))
    if (JSON.stringify(healthy) === JSON.stringify(injured) && ruledOut(code).length > 0) inert.push(code)
    else if (JSON.stringify(healthy) === JSON.stringify(injured)) console.log(`     ${code.padEnd(12)} the plan already holds nothing it rules out`)
    else console.log(`     ${code.padEnd(12)} removes ${removed.length}`)
  }
  check('no injury leaves the plan untouched', inert.length === 0, inert)
}

console.log('\n3. THE SHOULDER LESSON: an injury never removes its own rehab')
{
  // The shoulder tag audit found the filter stripping Band Pull-Aparts, Wall
  // Slides and Prone Y-T Raises from a shoulder-injured plan — the exercises
  // a physio prescribes FOR that injury. Tagging by "does this joint
  // participate" instead of "is this dangerous" is what caused it, and this
  // is the check that makes the mistake impossible to repeat silently.
  const contradictions: string[] = []
  for (const code of CODES) {
    const flagged = getFlaggedJoints([code])
    if (flagged.size === 0) continue
    for (const e of EXERCISE_DATABASE) {
      if (!isIndicatedFor(e, flagged)) continue
      if (contraindicatedJoints(e).some(j => flagged.has(j))) contradictions.push(`${code}: ${e.name}`)
    }
  }
  check('no exercise is both rehab FOR a joint and banned for it', contradictions.length === 0, contradictions.slice(0, 5))
}

console.log('\n4. The plan does not collapse — wiped patterns are named, not discovered')
{
  // A wiped movement pattern means every slot in it drops with no replacement
  // by construction (see assessAdaptation's wipedPatterns). Some wipes are
  // CORRECT — every calf exercise loads the ankle, so you do not train calves
  // on a bad ankle. Others are content gaps: below full_gym the only cardio
  // is jumping, and at bodyweight the only vertical pull is a pull-up.
  //
  // Frozen so a future over-broad tag shows up BY NAME rather than as a
  // quietly thinner plan.
  const EXPECTED_WIPES: Record<string, string[]> = {
    // REFRESHED 31 Aug 2026, computed from the database rather than edited by
    // hand, after §6.2 added ~40 bodyweight/backpack variants. Three kinds of
    // change are folded in here and they are worth telling apart:
    //
    // BETTER — a wipe that is simply gone, because a safe variant now exists:
    //   wrists/{home_gym,minimalist,bodyweight} no longer lose ALL cardio,
    //   ankles/{home_gym,minimalist,bodyweight} the same, and elbows/bodyweight
    //   no longer loses vertical_pull (Pull-Up Negatives, Scapular Pull-Ups).
    //
    // NEWLY VISIBLE, not newly broken — a pattern that had ZERO exercises at
    // that tier before, so the loop skipped it (`all.length === 0`) and it
    // could not be reported. shoulders/bodyweight gains vertical_push,
    // isolation_shoulder, isolation_trap and isolation_tricep; neck/bodyweight
    // gains isolation_trap; elbows/bodyweight gains vertical_push,
    // isolation_bicep and isolation_tricep. Every one of those exercises is a
    // Backpack/Pike/Chair variant that genuinely loads the injured joint, so
    // the filter is right and the trainee is no worse off than when the
    // pattern was empty — the gap just stopped being invisible.
    //
    // STILL A CONTENT GAP, unchanged in kind: closing these needs exercises a
    // bad shoulder or elbow can actually do at that tier, not a looser filter.
    // "Even a perfect filter can't substitute what doesn't exist."
    //
    // RE-VERIFIED 1 Sep 2026 after the machine-floor batch (+15 entries):
    // recomputed from the database and identical to the table below — the
    // new machines all load the joints their siblings load, so none of them
    // un-wipes a pattern, and none lands as the first (and contraindicated)
    // entry of an empty pattern x tier, which is the only way an ADDITION
    // can create a new wipe.
    'shoulders|full_gym': ['vertical_pull', 'isolation_shoulder'],
    'shoulders|home_gym': ['vertical_pull', 'isolation_shoulder'],
    'shoulders|minimalist': ['vertical_push', 'vertical_pull', 'isolation_shoulder'],
    // 14 Nov 2026 (his "Nothing ticked"): bodyweight only has no bar and no bag, so vertical_pull, isolation_shoulder,
    // isolation_trap and isolation_bicep are EMPTY at that tier (skipped, not wiped), and sore wrists now lose
    // vertical_push: the backpack press was its only wrist-safe entry. A named content gap, the CSCS cost of no kit.
    // (25 Dec 2026: horizontal_push is held in both now, by the still chest squeeze and the push-ups on the fists.)
    'shoulders|bodyweight': ['vertical_push', 'isolation_tricep'],
    'neck|full_gym': ['isolation_trap'],
    'neck|home_gym': ['isolation_trap'],
    'neck|minimalist': ['isolation_trap'],
    'wrists|bodyweight': ['vertical_push'],
    // ankle + calves is CORRECT and always was: every calf exercise loads the
    // ankle, so you do not train calves on a bad one.
    'ankles|full_gym': ['isolation_calf'],
    'ankles|home_gym': ['isolation_calf'],
    'ankles|minimalist': ['isolation_calf'],
    'ankles|bodyweight': ['isolation_calf'],
    'elbows|bodyweight': ['vertical_push', 'isolation_tricep'],
    // 11 Dec 2026 (the QA walker): the hip abduction and adduction machines are 'isolation_hip' (they were tagged hip_hinge),
    // and both load the hip, so sore hips leave the pattern empty. Correct: abduction and adduction under load are exactly
    // what a sore hip or groin is spared.
    'hips|full_gym': ['isolation_hip'],
  }

  const patterns = [...new Set(EXERCISE_DATABASE.map(e => e.movement_pattern))]
  const surprises: string[] = []
  for (const code of CODES) {
    const flagged = getFlaggedJoints([code])
    for (const tier of ['full_gym', 'home_gym', 'minimalist', 'bodyweight'] as EquipmentAccess[]) {
      const wiped: string[] = []
      for (const p of patterns) {
        const all = EXERCISE_DATABASE.filter(e => e.movement_pattern === p && isEquipmentAllowed(e, tier))
        if (all.length === 0) continue
        if (all.every(e => contraindicatedJoints(e).some(j => flagged.has(j)))) wiped.push(p)
      }
      const expected = EXPECTED_WIPES[`${code}|${tier}`] ?? []
      const unexpected = wiped.filter(w => !expected.includes(w))
      const gone = expected.filter(w => !wiped.includes(w))
      if (unexpected.length) surprises.push(`${code}/${tier} NEW wipe: ${unexpected.join(',')}`)
      if (gone.length) surprises.push(`${code}/${tier} no longer wipes: ${gone.join(',')} — update EXPECTED_WIPES`)
    }
  }
  check('the only wiped patterns are the ones already understood', surprises.length === 0, surprises.slice(0, 6))
  console.log('     (ankle wiping calf work is CORRECT; the cardio and vertical-pull wipes are content gaps — no safe variant exists at those tiers)')
  // HIP IS THE ONE THAT MUST STAY CLEAN. Ashley's ruling was calibrated so a
  // hip-injured trainee still gets a full leg day — drop the heavy loaded
  // work, keep the controlled movements. If hip ever starts wiping a pattern,
  // the tagging has drifted past what she agreed to.
  // 11 Dec 2026: the ONE exception is 'isolation_hip', a pattern holding exactly the hip abduction and adduction
  // machines. Both load the hip and were excluded for a sore hip before they were retagged (as hip_hinge, where the
  // hinge's other entries hid it), so nothing NEW is taken out; what a full leg day needs (squat, hinge, single leg,
  // hamstring) must still survive, and that is what is held here.
  const HIP_MAY_WIPE = new Set(['isolation_hip'])
  check('a hip injury wipes no leg-day pattern at any tier (only the hip machines, excluded before as well)',
    !Object.entries(EXPECTED_WIPES).some(([k, v]) => k.startsWith('hips|') && v.some(p => !HIP_MAY_WIPE.has(p))),
    Object.entries(EXPECTED_WIPES).filter(([k]) => k.startsWith('hips|')))
}

console.log('\n5. How MUCH each injury removes, frozen')
{
  // Found by mutation. Tagging five more squat variants as hip-contraindicated
  // took a hip-injured trainee's knee_dominant options from 8 to 2 — a large
  // change to what a real person gets — and every check above stayed green,
  // because no pattern was fully wiped and the plan still "differed from
  // healthy". Coverage and wipe-detection both pass straight over an
  // over-broad tag that stops just short of emptying a pattern.
  //
  // Ashley's hip ruling was calibrated on exactly this: drop the heavy loaded
  // work, KEEP the controlled movements, the session stays whole. A count is
  // the only thing that holds that line. Generated from the code, not typed
  // from memory — the hand-written version of a frozen table in this repo has
  // been wrong before.
  const AT_THE_FIX: Record<string, number> = {
    // The five pre-existing codes are at their ORIGINAL pre-change values.
    // The first attempt at this work silently cut them — knees 25 -> 15,
    // wrists 21 -> 13, lower_back 12 -> 5, shoulders 47 -> 40 — because
    // `contraindicatedJoints()` is `contraindicated_joints ?? loads_joints`,
    // so writing that field AT ALL replaces the loads_joints fallback rather
    // than adding to it. Tagging an exercise for the hip therefore un-banned
    // it for the knee. Caught by test:band-slots moving, then measured. The
    // tagging now merges loads_joints in; these numbers are what proves it.
    //
    // RE-MEASURED 31 Aug 2026 after §6.2's exercise additions — every count
    // rose because the database grew, not because any tag widened. Recorded
    // from the database rather than adjusted by hand, so the next drift is
    // still caught by name.
    //
    // RE-MEASURED 1 Sep 2026 after the machine-floor batch (+15 entries).
    // Every delta is accounted for BY NAME by new entries whose tags mirror
    // their siblings — no pre-existing exercise moved:
    //   lower_back 12->15  Landmine Row, Cable Pull-Through, Smith Machine Squat
    //   knees      35->37  Smith Machine Squat, Belt Squat
    //   shoulders  62->66  Smith Bench, Smith Shoulder Press, Dumbbell Pullover, Assisted Dip Machine
    //   neck        6->7   Machine Shrug
    //   wrists     25->28  the three smith lifts
    //   hips       14->18  Cable Pull-Through, Hip Abduction/Adduction Machines, Smith Machine Squat
    //   ankles     19      unchanged
    //   elbows     18->21  both preacher curls, Assisted Dip Machine
    //
    // RE-MEASURED 23 Sep 2026 after the six machines and four cable variants
    // (+10 entries) — late, found by the next full sweep, because this gate
    // was not in the set run for that batch. Every delta by name, each tag
    // mirroring the sibling it was modelled on; no pre-existing exercise
    // moved:
    //   lower_back 15->17  Rotary Torso Machine, Back Extension Machine
    //   shoulders  66->68  T-Bar Row Machine, Single-Arm Lat Pulldown
    //   hips       18->19  Back Extension Machine (Multi-Hip and Reverse Hyper
    //                      stay available: hip-extension work on Glute
    //                      Kickback's and Hip Thrust's verdict, inside the
    //                      hip ruling's "keep the controlled movements")
    //   ankles     19->20  Standing Calf Raise Machine
    //   the four cable variants load nothing their parents did not, and
    //   add to no count
    // 3 Nov 2026, the dumbbell pack (docs/plans/dumbbell-pack.md), each exclusion copied from its nearest entry:
    //   lower_back 17->18  Bent-Over Dumbbell Row (as Barbell Rows)
    //   knees 37->38, hips 19->20, ankles 20->21  Dumbbell Reverse Lunge (as Walking Lunges)
    //   shoulders  68->69  Lying Dumbbell Tricep Extension (as Skull Crushers)
    //   elbows     21->23  Lying Dumbbell Tricep Extension, Dumbbell Tricep Kickback (every loaded extension)
    //   Dumbbell Hip Thrust adds to no count (as Hip Thrust)
    //   wrists     28->29  Lying Dumbbell Tricep Extension (as Skull Crushers)
    // 3 Nov 2026, the machine pack (docs/plans/machine-pack.md), each as the entry it copies:
    //   lower_back 18->19  Cable Crunch (loaded spinal flexion, as Rotary Torso Machine and Russian Twist)
    //   knees      38->41  Smith Machine Split Squat, Single-Leg Leg Press, Single-Leg Leg Extension
    //   shoulders  69->75  Seated Dip Machine, Cable Rear Delt Fly, Iso-Lateral High Row, Iso-Lateral Pulldown,
    //                      Cable Y-Raise, Half-Kneeling Single-Arm Dumbbell Press
    //   hips       20->22  Smith Machine Split Squat, Single-Leg Leg Press
    //   ankles     21->23  Smith Machine Split Squat, Leg Press Calf Raise
    //   elbows     23->26  Seated Dip Machine, Machine Tricep Extension, Bayesian Cable Curl
    // 3 Nov 2026, the exercise library batch 1 (docs/plans/exercise-library.md), each as the entry it copies:
    //   lower_back 19->24  Sumo Deadlift, Push Press, Barbell Reverse Lunge (bar on the back), Landmine Rotation
    //                      (loaded rotation, as Russian Twist), Single-Leg Dumbbell RDL
    //   knees      41->44  Sumo Deadlift, Barbell Reverse Lunge, Dumbbell Lateral Lunge
    //   shoulders  75->77  Push Press, Single-Arm Dumbbell Bench Press
    //   neck        7->8   Push Press (as Overhead Press)
    //   wrists     29->32  Sumo Deadlift, Push Press, Single-Leg Dumbbell RDL
    //   hips       22->26  Sumo Deadlift, Barbell Reverse Lunge, Dumbbell Lateral Lunge, Single-Leg Dumbbell RDL
    //   ankles     23->26  Barbell Reverse Lunge, Dumbbell Lateral Lunge, Single-Leg Dumbbell RDL (one-ankle balance)
    // 3 Nov 2026, the lighter variants (docs/plans/variant-pricing.md), each as the entry it copies:
    //   lower_back 24->27  Front Squat, Renegade Row (a plank on the dumbbells), Suitcase Deadlift
    //   knees      44->47  Front Squat, Dumbbell Front Squat, Suitcase Deadlift
    //   shoulders  77->81  Incline Barbell Bench Press, Close-Grip Bench Press, Dumbbell Squeeze Press, Renegade Row
    //   wrists     32->37  Front Squat, Incline Barbell Bench Press, Close-Grip Bench Press, Renegade Row, Suitcase Deadlift
    //   hips       26->29  Front Squat, Dumbbell Front Squat, Suitcase Deadlift
    //   elbows     26->27  Close-Grip Bench Press (the narrow grip)
    // 4 Nov 2026, the gym machines with no parent (docs/plans/machine-versions.md), each as the entry it copies:
    //   lower_back 27->30  Smith Machine Romanian Deadlift, Smith Machine Bent-Over Row, Ab Crunch Machine (as Cable Crunch)
    //   shoulders  81->83  Machine Pullover (as Dumbbell Pullover), Cable Front Raise (as Front Raises)
    //   neck        8->9   Smith Machine Shrug (a bar across the traps, as Shrugs)
    //   wrists     37->38  Smith Machine Romanian Deadlift
    //   hips       29->30  Smith Machine Romanian Deadlift
    //   ankles     26->27  Smith Machine Calf Raise (as Standing Calf Raise Machine)
    // 10 Nov 2026, the exercise library's batch 3 (kettlebell and bodyweight), each tagged as its nearest entry:
    //   lower_back 30->34  Kettlebell Deadlift, Single-Arm Kettlebell Row, Hollow Body Hold, Reverse Crunch (loaded flexion)
    //   knees      47->50  Reverse Lunge (Bodyweight), Lateral Lunge (Bodyweight), Copenhagen Plank
    //   shoulders  83->87  Single-Arm Kettlebell Press, Close-Grip Push-Ups, Decline Push-Ups, Plank Shoulder Taps
    //   wrists     38->42  Kettlebell Deadlift, Close-Grip Push-Ups, Decline Push-Ups, Plank Shoulder Taps
    //   hips       30->34  Kettlebell Deadlift, Reverse Lunge (Bodyweight), Lateral Lunge (Bodyweight), Copenhagen Plank
    //   ankles     27->29  Reverse Lunge (Bodyweight), Lateral Lunge (Bodyweight)
    //   elbows     27->28  Close-Grip Push-Ups (the narrow hand position)
    // 15 Nov 2026, his ruling "Allow it, lighter" (docs/plans/knee-loaded-work.md): machine leg work stays for a knee
    //   knees      50->47  Leg Press, Hack Squat, Seated Leg Curl (priced one step lighter instead)
    // 21 Nov 2026, his "yes fix all four" (a bad back's plan read as a coach; test:bad-back): five lifts with the load on
    // the shoulders or swinging the lower back carried no axial tag
    //   lower_back 34->39  Hack Squat, Smith Machine Split Squat, Reverse Hyper Machine, Smith Machine Calf Raise,
    //                      Standing Calf Raise Machine
    // 22 Nov 2026, his "yes fix it": Medicine Ball Slams (fast loaded spinal flexion, in his Wednesday warm-up)
    //   lower_back 39->40
    // 25 Dec 2026, Pike Push-Ups (Hands Raised), an overhead push on the hands: shoulders 91->92, wrists 43->44, elbows 32->33.
    // 28 Dec 2026, the paired mark: every jump and landing loads the lower back (test:paired-fixes 4a).
    //   lower_back 40->48
    lower_back: 48, knees: 47, shoulders: 92, neck: 9, wrists: 44,
    hips: 34, ankles: 29, elbows: 33,
  }
  const drift: string[] = []
  for (const code of CODES) {
    const flagged = getFlaggedJoints([code])
    const n = EXERCISE_DATABASE.filter(e => contraindicatedJoints(e).some(j => flagged.has(j))).length
    const expected = AT_THE_FIX[code]
    if (expected === undefined) drift.push(`${code}: NEW injury code, ${n} contraindicated — add it here deliberately`)
    else if (n !== expected) drift.push(`${code}: ${n} (was ${expected})`)
  }
  check('no injury quietly started removing more or less', drift.length === 0, drift)
  check('...and every code is accounted for', Object.keys(AT_THE_FIX).length === CODES.length,
    { frozen: Object.keys(AT_THE_FIX).length, codes: CODES.length })
}

console.log('\n6. The COACH offers every area the plan engine can handle\n')
{
  // The same failure as a missing map entry, one layer out: an injury the
  // app collects, stores and can act on, that the coach refuses to act on.
  //
  // This is what it looked like. Hips, ankles and elbows were wired into
  // INJURED_JOINTS (they remove 11, 10 and 11 exercises — section 2 above
  // measures it), and chat-gemini's two injury tools still enumerated five
  // areas and still told the model "only these 5 have joint-conflict data".
  // So a user said "my hip's been bothering me" and the coach answered that
  // it couldn't adjust for that — a sentence that had been true once and had
  // quietly stopped being true. It sat in a DEPLOYED edge function, where
  // nothing in this repo's test suite was looking.
  const chat = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
  const enums = [...chat.matchAll(/affected_area:[\s\S]{0,120}?enum: \[([^\]]+)\]/g)]
    .map(m => m[1].split(',').map(v => v.trim().replace(/^"|"$/g, '')))
  check('all three injury tools declare an affected_area enum', enums.length === 3, enums.length)
  for (const [i, list] of enums.entries()) {
    const missing = CODES.filter(c => !list.includes(c))
    const extra = list.filter(c => !CODES.includes(c))
    check(`injury tool ${i + 1} offers exactly the codes the engine maps`,
      missing.length === 0 && extra.length === 0, { missing, extra })
  }
  // The prose has to move with the enum, or the model is told one thing and
  // handed another — which is how it went wrong the first time.
  check('no surviving claim that only five areas are supported',
    !/only these 5 have joint-conflict data/.test(chat))
  // Parse the slash-separated list ITSELF, not "does this code appear
  // somewhere on that line". The first version of this check did the latter
  // and passed while the list said five, because the sentence explaining the
  // old bug names hips, ankles and elbows a few words later — a check
  // satisfied by its own explanation, which is the exact shape this codebase
  // keeps producing.
  const listed = /affected_area accepts ([a-z_/]+) on EITHER tool/.exec(chat)?.[1]?.split('/') ?? []
  check('...and the system prompt lists exactly the same eight',
    CODES.every(c => listed.includes(c)) && listed.length === CODES.length,
    { listed, expected: CODES })
}

if (failures > 0) { console.error(`\n${failures} check(s) failed`); process.exit(1) }
console.log('\nAll injury-coverage checks passed.\n')
