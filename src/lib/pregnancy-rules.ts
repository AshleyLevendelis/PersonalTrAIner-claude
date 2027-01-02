// ---------------------------------------------------------------------------
// PREGNANCY: EXERCISE RULES (his ruling 14 Nov 2026, "Exercise rules only"; docs/plans/pregnancy-exercise-rules.md).
// While "Pregnant" is ticked, the plan holds no jumping or impact move and no move lying flat on the back or face down;
// each is replaced by a move of the same kind, never left empty. The RPE 8 cap (health-conditions.ts) is unchanged.
// Calories and food are untouched (clinical nutrition, outside the CSCS delegation).
//
// CSCS, mine under his delegation (basis in BACKLOG): ACOG and RCOG advise against high-impact and fall-risk exercise
// in pregnancy (relaxin, a shifting centre of mass), and against lying flat on the back from the second trimester
// (vena cava compression). THERE IS NO DUE DATE YET, so every pregnancy is treated as past week 16 from the start: the
// safe side of the line, with nothing to store. Face-down lying is added for the same weeks (the bump makes it
// impractical). Hip thrusts (shoulders up on a bench), incline presses, seated machines and standing cable flyes are
// not flat and stay. The list is by name so it reads as what it is; a gate checks the catalogue for a new entry the
// name patterns would flag that the list does not decide.
//
// EXTENDED 18 Nov 2026 (the full pass; found by a walk that ticked Pregnant and was handed a flat dumbbell press). The
// first list was checked against exercise NAMES, and a move whose name does not say how it is done slipped through:
// "Neutral-Grip Dumbbell Press" is a flat bench press. Every catalogue entry was read again for the POSITION it is
// done in (docs/plans/pregnancy-exercise-rules.md, "Extended"):
//   - flat on the back: two more flat presses, the sliding leg curls (hips bridged off the floor), and the two rows
//     done hanging face-up under a bar or table (the trunk is horizontal and supine for the whole set);
//   - face down with the weight of the body on the front: the bench-supported and pad-supported rows, the reverse
//     hyper and the back-extension bench, the face-down dumbbell leg curl, and the Nordic curl (a controlled fall
//     forward onto the hands);
//   - impact: running on the spot (High Knees, the same class as Jumping Jacks) and the medicine-ball slam (a maximal
//     throw whose ball comes back up at the body).
// All on the safe side of the same rule; none is a new rule. Plank and push-up positions (hands and feet, nothing
// lying on the front), incline and seated work, side-lying work and a 45-degree leg press stay, as before.
// ---------------------------------------------------------------------------

/** Jumping or impact moves: never while pregnant. */
export const PREGNANCY_IMPACT = new Set([
  'Jump Rope', 'Burpees', 'Box Jumps', 'Broad Jumps', 'Plyo Push-Ups', 'Jumping Jacks', 'Skater Bounds',
  'High Knees', 'Medicine Ball Slams',
])

/** Lying flat on the back (or face down): not while pregnant (no due date: from the start, the safe side). */
export const PREGNANCY_LYING = new Set([
  'Barbell Bench Press', 'Smith Machine Bench Press', 'Dumbbell Bench Press', 'Barbell Floor Press', 'Dumbbell Floor Press',
  'Single-Arm Dumbbell Bench Press', 'Close-Grip Bench Press', 'Dumbbell Flyes', 'Dumbbell Pullover',
  'Lying Dumbbell Tricep Extension', 'Skull Crushers', 'Dead Bug', 'Glute Bridge', 'Single-Leg Glute Bridge',
  'Barbell Glute Bridge', 'Reverse Crunch', 'Hollow Body Hold', 'Lying Leg Curl', 'Prone Y-T Raises', 'Prone Hamstring Curl (Bodyweight)',
  // 18 Nov 2026, read by position:
  'Neutral-Grip Dumbbell Press', 'Dumbbell Squeeze Press', 'Sliding Leg Curl', 'Single-Leg Sliding Leg Curl',
  'Inverted Row', 'Table Row',
  'Chest-Supported Row', 'T-Bar Row Machine', 'Reverse Hyper Machine', 'Back Extension Machine', 'Dumbbell Leg Curl',
  'Nordic Hamstring Curl',
  // 2 Jan 2027, exercise-sheet-rows.ts, every row read by the position it is done in:
  'Dumbbell Glute Bridge', 'Kettlebell Floor Press', 'Long-Lever Hamstring Bridge', 'Single-Leg Hamstring Bridge', 'Marching Glute Bridge', 'Frog Pump',
  'Straight Leg Raise', 'Suspension Hamstring Curl', 'Suspension Hip Press', 'Superman', 'Prone W Raise',
])

/**
 * Hard ab moves that strain the stomach wall (his "yes fix all three", 21 Nov 2026; CSCS, mine): repeated loaded
 * trunk flexion, hanging leg work and rollouts raise the pressure inside the abdomen and load the midline the bump is
 * already stretching (diastasis recti). Pregnancy guidance swaps them for anti-movement work: bird dog, side plank,
 * Pallof press, planks while they feel fine. Measured before: all five in pregnant plans, Hanging Leg Raises in 1,564
 * sessions. Standing rotation (woodchops, landmine rotation) stays: it is moderate and controlled.
 */
export const PREGNANCY_ABDOMINAL_STRAIN = new Set([
  'Hanging Leg Raises', 'Ab Wheel Rollout', 'Russian Twist', 'Cable Crunch', 'Ab Crunch Machine',
  'Bicycle Crunch', 'Suspension Kneeling Rollout', 'Suspension Knee Tuck',
])

/**
 * NOT WHILE PREGNANT, AT ANY STAGE (26 Dec 2026, the coaches' re-mark; CSCS). Dips off a bar, a chair or an assisted rig hang the
 * whole body from a stretched shoulder with loosening joints and a fall under it, and the bump swings the weight forward (the
 * seated dip machine stays); a kettlebell swing is thrown and caught, which the hinge list has kept out since 22 Nov without
 * any list saying so; a good morning puts the bar on the back at the far end of the hinge.
 */
export const PREGNANCY_UNSUPPORTED = new Set([
  'Chest Dips', 'Tricep Dips', 'Chair Dips', 'Assisted Dip Machine', 'Kettlebell Swing (Heavy)', 'Kettlebell Swings', 'Good Mornings',
  // (filed as Romanian deadlifts, so their parent never said so)
  'Dumbbell Good Morning', 'Dumbbell Seated Good Morning', 'Dumbbell Single-Leg Good Morning',
  // (2 Jan 2027: a foot in a stretched band over a bar, and the back foot hung in a strap: a fall either way.)
  'Band-Assisted Pull-Up', 'Suspension Split Squat',
])

export type PregnancyReason = 'impact' | 'lying' | 'abdominal' | 'unsupported'

// ---------------------------------------------------------------------------
// FROM 28 WEEKS (his "yes fix all four", 21 Nov 2026; CSCS, mine). Two things grow harder as the bump does: balance
// (the centre of gravity moves forward, the joints loosen) and holding the trunk face-down (the abdominal wall is at
// its most stretched). So a block that reaches 28 weeks swaps split-stance and single-leg work for supported or
// two-footed versions, and front-loaded core and push-ups for incline push-ups and side-on or kneeling trunk work.
// Earlier weeks keep them: they are fine while they feel fine, which is the guidance.
// ---------------------------------------------------------------------------
export const PREGNANCY_LATE_EXCLUDED: ReadonlySet<string> = new Set([
  // split stance, single leg, wide lunges
  'Bulgarian Split Squats', 'Walking Lunges', 'Dumbbell Lateral Lunge', 'Lateral Lunge (Bodyweight)', 'Dumbbell Reverse Lunge',
  'Barbell Reverse Lunge', 'Split Squat (Bodyweight)', 'Smith Machine Split Squat', 'Single-Leg Dumbbell RDL',
  'Single-Leg RDL (Bodyweight)', 'Step-Down (Eccentric)', 'Step-Ups', 'Pistol Squat Progression',
  // ...and the same two without a weight in the hands (25 Dec 2026): the low box step-up and the box squat stay
  'Reverse Lunge (Bodyweight)', 'Step-Ups (Bodyweight)',
  // face-down trunk and push-up positions
  'Plank', 'Plank Shoulder Taps', 'Copenhagen Plank', 'Mountain Climbers', 'Push-Ups', 'Decline Push-Ups',
  'Archer Push-Ups', 'Deficit Push-Ups', 'Wide Push-Ups', 'Close-Grip Push-Ups', 'Knee Push-Ups', 'Push-Ups (Fists)',
  // a row held in that position, one hand at a time: a plank with less support (22 Nov 2026, found reading the persona
  // audit's plans: a woman 31 weeks pregnant had Renegade Rows while Plank Shoulder Taps were already out)
  'Renegade Row',
  // ...and crawled on hands and feet (the same plank, moving)
  'Bear Crawl',
  // head below the hips, weight through the arms
  'Pike Push-Ups', 'Pike Push-Ups (Hands Raised)',
  // 22 NOV 2026, THE PREGNANCY AUDIT (his "build fixes 2 and 3"; CSCS, mine): near-copies of the above that got through.
  // A renegade row is a plank with a row; a reverse Nordic leans back on the knees, loading the stretched stomach wall;
  // a Cossack squat is a deep side lunge; a standing one-leg calf raise is single-leg balance work; landmine and machine
  // rotation twist the trunk under load. Measured on 96 plans: 856 one-leg calf raises, 240 renegade rows, 144 reverse
  // Nordics, 164 loaded rotations and 32 Cossack squats in weeks from 28.
  'Renegade Row', 'Reverse Nordic Curl', 'Cossack Squat (Bodyweight)',
  'Single-Leg Dumbbell Calf Raise', 'Single-Leg Calf Raise (Bodyweight)', 'Single-Leg Calf Raise Hold',
  'Landmine Rotation', 'Rotary Torso Machine',
  // 2 Jan 2027 (exercise-sheet-rows.ts): the same kinds again. Split stance and one leg; balance on a step; and every lean hung off the arms or held like a
  // plank in straps (the squat and nothing else in straps stays: both feet down, upright, something to hold).
  'Goblet Split Squat', 'Goblet Reverse Lunge', 'Front-Foot-Elevated Split Squat', 'Split Squat Hold', 'Dumbbell B-Stance Romanian Deadlift', 'Standing Hip Hike',
  'Suspension Assisted Single-Leg Squat', 'Suspension Assisted Reverse Lunge', 'Suspension Assisted Lateral Lunge',
  'Suspension Row', 'Suspension Single-Arm Row', 'Suspension Chest Press', 'Suspension Face Pull', 'Suspension Y Raise', 'Suspension Biceps Curl', 'Suspension Triceps Extension',
])

/** What takes a late-excluded exercise's place, first one the person's pool allows. */
export type LateReplacementKind = 'legs' | 'hinge' | 'push' | 'core' | 'pull' | 'calf' | 'quad' | 'cardio'
export const PREGNANCY_LATE_REPLACEMENTS: Readonly<Record<LateReplacementKind, readonly string[]>> = {
  legs: ['Single-Leg Leg Press', 'Leg Press', 'Low Box Step-Up', 'Goblet Squats', 'Box Squat (Bodyweight)', 'Leg Extensions'],
  // A HINGE STAYS A HINGE (22 Nov 2026, the persona audit's C1): a single-leg RDL went to the legs list, all squats, so from
  // 28 weeks a hinge day became a second squat day and 114 of the audit's pregnant plans had weeks with no hinge at all.
  // CSCS, mine: both feet down, upright, nothing swung (a swing is ballistic, kept out since 15 Nov).
  hinge: ['Romanian Deadlifts', 'Kettlebell Deadlift', 'Smith Machine Romanian Deadlift', 'Cable Pull-Through', 'Bodyweight Good Morning', 'Bodyweight Hip Hinge to Wall'],
  push: ['Incline Push-Ups', 'Chest Press Machine', 'Incline Dumbbell Press', 'Incline Machine Press', 'Incline Push-Ups (Fists)', 'Wall Push-Ups'],
  core: ['Side Plank', 'Bird Dog', 'Pallof Press', 'Cable Woodchops', 'Dumbbell Woodchop'],
  // 22 Nov 2026: a row stays a row (seated or one arm braced, never face-down or chest-on-a-bench); a calf raise stays a
  // calf raise on both feet; a quad isolation stays one.
  pull: ['Seated Cable Row', 'Single-Arm Cable Row', 'Seated Machine Row', 'Cable Rows', 'Iso-Lateral High Row', 'Single-Arm Kettlebell Row', 'Dumbbell Rows', 'Towel Row', 'Backpack Row'],
  calf: ['Standing Calf Raise Machine', 'Calf Raises', 'Seated Calf Raises', 'Leg Press Calf Raise', 'Calf Raises (Bodyweight)', 'Bent-Knee Calf Raise (Bodyweight)'],
  quad: ['Leg Extensions', 'Leg Press', 'Goblet Squats', 'Box Squat (Bodyweight)'],
  // CARDIO STAYS CARDIO (22 Nov 2026, the persona audit's C10): Mountain Climbers were swapped for a side plank, and a
  // fat-loss plan's only conditioning went with them. Upright and low-impact, as pregnancy guidance describes (ACOG).
  cardio: ['Elliptical', 'Cycling Intervals', 'Treadmill Intervals', 'Shadow Boxing', 'Battle Ropes'],
}

export function lateReplacementKind(name: string, pattern: string): LateReplacementKind {
  if (pattern === 'cardio') return 'cardio'
  if (pattern === 'core' || /plank|mountain/i.test(name)) return 'core'
  if (/push-up/i.test(name)) return 'push'
  if (pattern === 'horizontal_pull' || pattern === 'vertical_pull') return 'pull'
  if (pattern === 'hip_hinge') return 'hinge'
  if (pattern === 'isolation_calf') return 'calf'
  if (pattern === 'isolation_quad') return 'quad'
  return 'legs'
}

// ---------------------------------------------------------------------------
// THE DOMING LINE (22 Nov 2026, the pregnancy audit, his "build fixes 2 and 3"). Before 28 weeks planks, push-ups and
// other face-down work stay in while they feel fine, which is the guidance (ACOG 2020, RCOG). The standard sign that one
// no longer does is the stomach doming or coning down the middle as the abdominal wall stretches, and nothing told her.
// So these moves carry one line while "Pregnant" is ticked. From 28 weeks they are swapped out above anyway.
// ---------------------------------------------------------------------------
export const DOMING_CUE = 'Stop if your stomach domes down the middle'
const DOMING_WATCH: ReadonlySet<string> = new Set([
  'Plank', 'Plank Shoulder Taps', 'Copenhagen Plank', 'Mountain Climbers', 'Push-Ups', 'Decline Push-Ups', 'Archer Push-Ups',
  'Deficit Push-Ups', 'Wide Push-Ups', 'Close-Grip Push-Ups', 'Knee Push-Ups', 'Incline Push-Ups', 'Pike Push-Ups', 'Pike Push-Ups (Hands Raised)', 'Push-Ups (Fists)',
  'Renegade Row', 'Bear Crawl', 'Reverse Nordic Curl', 'Suspension Chest Press', 'Suspension Triceps Extension',
])
/** The doming line for this exercise, or null: only while she is pregnant, on face-down and push-up work. */
export function domingCue(profile: { health_conditions?: readonly string[] | null } | null | undefined, ex: { name: string }): string | null {
  return (profile?.health_conditions ?? []).includes('pregnancy') && DOMING_WATCH.has(ex.name) ? DOMING_CUE : null
}

/** Pelvic floor exercises in the warm-up of every training day while pregnant (his "yes", 21 Nov 2026). */
export const PELVIC_FLOOR_WARMUP_ITEM = {
  name: 'Pelvic Floor Exercises',
  prescription: '10 slow squeezes, each held for up to 10 seconds, then 10 quick ones',
  purpose: 'Recommended for everyone who is pregnant (NHS): they support your bladder and bowel, now and after the birth',
  duration_seconds: 150,
} as const

// THE WARM-UP TOO (18 Nov 2026): its opening item and mobility drills are not catalogue exercises, so these lists never
// reached them. A pregnant trainee with no kit opened every session with "Jumping Jacks & High Knees", and a hip day
// could open with a Glute Bridge. warmup.ts now asks: the opening item has a both-feet-on-the-floor twin
// (`generalWarmupFor`), and a drill named on the lists above is left out of the warm-up and of the tightness drills.

/**
 * Why this exercise is left out while pregnant, or null. A variant or machine version answers as the exercise it is a
 * version of (`parent`), so a log-only or machine copy of a flat bench press is left out with it.
 */
export function pregnancyExclusion(ex: { name: string; parent?: string | null }): PregnancyReason | null {
  for (const n of [ex.name, ex.parent ?? '']) {
    if (PREGNANCY_IMPACT.has(n)) return 'impact'
    if (PREGNANCY_LYING.has(n)) return 'lying'
    if (PREGNANCY_ABDOMINAL_STRAIN.has(n)) return 'abdominal'
    if (PREGNANCY_UNSUPPORTED.has(n)) return 'unsupported'
  }
  return null
}

/** The free-search warning, so a pick from the whole catalogue says it, as an injury clash does. */
export function pregnancyWarning(kind: PregnancyReason): string {
  return kind === 'impact'
    ? 'A jumping move: your plan leaves these out while you are pregnant.'
    : kind === 'lying'
      ? 'A move lying flat: your plan leaves these out while you are pregnant.'
      : kind === 'abdominal'
        ? 'A hard ab move that strains the stomach wall: your plan leaves these out while you are pregnant.'
        : 'Your plan leaves this move out while you are pregnant.'
}

// ---------------------------------------------------------------------------
// AND NO HEAVY, LOW-REP LIFTING (his "yes fix all three", 21 Nov 2026; CSCS, mine, basis below): every working set
// is 8 reps or more, and no strength or power block (the bodyweight phase list: foundations, hypertrophy,
// conditioning). The RPE 8 cap (health-conditions.ts) bounds effort, not load: a 3-5 rep set at RPE 8 is still ~85%
// of a max, with the breath-hold that load brings. ACOG (2020) and RCOG advise moderate resistance training; the
// usual prescription is 8-12 reps at a weight that allows normal breathing. Measured before: 832 pregnant plans held
// 3-5 rep barbell squats and deadlifts in their Maximal Strength blocks.
// ---------------------------------------------------------------------------
export const PREGNANCY_REP_FLOOR = 8

