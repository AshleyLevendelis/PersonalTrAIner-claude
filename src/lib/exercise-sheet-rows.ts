// EXERCISES THE SESSION SHEETS MAY PICK, AND THE OLD GENERATOR NEVER (docs/plans/exercises-850.md). Batch 1: home kit, straps and sore joints.
// Full catalogue entries: found by search, added, swapped in, logged, priced and stopped exactly as the rest (exercise-db.ts marks each `sheet_only`).
// Which sheet slot names one, and for whom, is session-blueprints.ts; its pregnancy answer is pregnancy-rules.ts; test:exercises-home holds that every row has both read.
// Joints: the exclusions of its nearest older entry, or stricter. Words are our own.
import type { ExerciseEntry } from './exercise-db'
import type { TrainingStyle } from './types'

export type CatalogueRow = Omit<ExerciseEntry, 'id' | 'prescription_type' | 'joint_stress'> & Partial<Pick<ExerciseEntry, 'id' | 'prescription_type' | 'joint_stress'>>

const ALL: TrainingStyle[] = ['bodybuilding', 'functional', 'combat', 'hybrid'], PREP: TrainingStyle[] = ['functional', 'hybrid', 'bodybuilding']
const ONE_BELL = { equipment: ['dumbbell', 'kettlebell'], equipment_alternatives: true }
const STRAPS = ['suspension straps'], BAND = ['resistance band'], BODY = ['bodyweight']
const PRESS_AND_PULL = ['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'] as const, LEGS = ['hip_hinge', 'knee_dominant', 'single_leg'] as const
/** A small drill for a sore joint: never a working set. */
const drill = { movement_pattern: 'activation', mechanics_tier: 'primer', style_tags: PREP, substitution_group: 'conditioning', contraindicated_joints: [] as string[], coach_note_for_injury: true, avg_duration_seconds: 28 } as const

export const SHEET_ROWS: CatalogueRow[] = [
  // ------------------------------------------------------------------------------------------ dumbbells and kettlebells at home
  {
    name: 'Heels-Elevated Goblet Squat', movement_pattern: 'knee_dominant', mechanics_tier: 'tier2_compound', angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'], secondary_muscles: ['core', 'adductors'], ...ONE_BELL, price_fraction: 0.9,
    form_cues: ['Heels on a plate or a thick book, feet hip-width', 'Hold the weight at your chest, elbows under it', 'Sit straight down, knees travelling over the toes', 'Stand without letting the heels lift or the knees cave'],
    coach_note_swap: 'Raising the heels keeps you upright, so the thighs do more of it: a second squat in the week without a second bar.',
    loads_joints: ['knee'], style_tags: ALL, substitution_group: 'squat', avg_duration_seconds: 32,
  },
  {
    name: 'Goblet Split Squat', movement_pattern: 'single_leg', mechanics_tier: 'tier2_compound', angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'], secondary_muscles: ['hamstrings', 'core'], ...ONE_BELL, unilateral: true,
    form_cues: ['One weight held at your chest, feet staggered a long step apart', 'Drop the back knee straight down', 'Most of your weight on the front foot', 'Feet stay where they are for the whole set'],
    coach_note_swap: 'One-leg strength with a single weight and nothing to grip at your sides, and no stepping to balance.',
    loads_joints: ['knee'], contraindicated_joints: ['ankle', 'hip', 'knee'], style_tags: ALL, substitution_group: 'single_leg', avg_duration_seconds: 40,
  },
  {
    name: 'Goblet Reverse Lunge', movement_pattern: 'single_leg', mechanics_tier: 'tier2_compound', angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'], secondary_muscles: ['hamstrings', 'core'], ...ONE_BELL, unilateral: true,
    form_cues: ['One weight held at your chest', 'Step back and lower the back knee towards the floor', 'Keep the front heel down', 'Push through the front foot to stand'],
    coach_note_swap: 'The reverse lunge with one weight at the chest, so a single dumbbell or kettlebell is enough.',
    loads_joints: ['knee'], contraindicated_joints: ['ankle', 'hip', 'knee'], style_tags: ALL, substitution_group: 'single_leg', avg_duration_seconds: 40,
  },
  {
    name: 'Front-Foot-Elevated Split Squat', movement_pattern: 'single_leg', mechanics_tier: 'tier2_compound', angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'], secondary_muscles: ['hamstrings', 'adductors'], equipment: ['dumbbells'], unilateral: true, price_fraction: 0.85,
    form_cues: ['Front foot on a low step, back foot on the floor', 'A dumbbell in each hand', 'Sink until the front thigh is past level, heel down', 'Drive up through the whole front foot'],
    coach_note_swap: 'The low step gives the front leg more range, so a light pair of dumbbells goes further.',
    loads_joints: ['knee'], contraindicated_joints: ['ankle', 'hip', 'knee'], style_tags: ALL, substitution_group: 'single_leg', avg_duration_seconds: 40,
  },
  {
    name: 'Dumbbell Sumo Squat', movement_pattern: 'knee_dominant', mechanics_tier: 'tier2_compound', angle_vector: 'vertical',
    primary_muscles: ['glutes', 'quadriceps', 'adductors'], secondary_muscles: ['core', 'hamstrings'], ...ONE_BELL,
    form_cues: ['Feet wide, toes turned out', 'Hold one weight by the top, arms long between your legs', 'Sit down between the hips, chest up', 'Knees follow the toes the whole way'],
    coach_note_swap: 'A wide squat with one weight hanging: more inner thigh and glute than a goblet squat.',
    loads_joints: ['knee', 'hip', 'wrist'], contraindicated_joints: ['hip', 'knee', 'wrist'], price_fraction: 0.4, style_tags: ALL, substitution_group: 'squat', avg_duration_seconds: 32,
  },
  {
    name: 'Dumbbell Glute Bridge', movement_pattern: 'hip_hinge', mechanics_tier: 'tier2_compound', angle_vector: 'horizontal',
    primary_muscles: ['glutes', 'hamstrings'], secondary_muscles: ['quads', 'core'], equipment: ['dumbbell'],
    form_cues: ['Lie on the floor, a dumbbell resting across your hips on a folded towel', 'Feet flat, heels close', 'Lift until knees, hips and shoulders make one line', 'Squeeze for a count, lower slowly'],
    coach_note_swap: 'The loaded hip thrust for a home with no bench: the weight sits on the hips, not in the hands or on the spine.',
    loads_joints: ['hip'], contraindicated_joints: [], price_fraction: 0.8, style_tags: ['bodybuilding', 'functional', 'hybrid'], substitution_group: 'hip_thrust', avg_duration_seconds: 30,
  },
  {
    name: 'Dumbbell B-Stance Romanian Deadlift', movement_pattern: 'hip_hinge', mechanics_tier: 'tier2_compound', angle_vector: 'diagonal',
    primary_muscles: ['hamstrings', 'glutes', 'erectors'], secondary_muscles: ['forearms', 'adductors'], equipment: ['dumbbells'], unilateral: true, price_fraction: 0.65,
    form_cues: ['Back foot a half step behind, on its toes, for balance only', 'Push the hips back over the front heel', 'Dumbbells slide down the front thigh', 'Stand by squeezing the front glute'],
    coach_note_swap: 'Most of the work goes to one leg while the other steadies you: the next step when your dumbbells are light for a hinge on two.',
    loads_joints: ['lower_back_axial', 'hip', 'wrist'], contraindicated_joints: ['hip', 'lower_back_axial', 'wrist'], style_tags: ALL, substitution_group: 'hip_hinge', avg_duration_seconds: 42,
  },
  {
    name: 'Kettlebell Romanian Deadlift', movement_pattern: 'hip_hinge', mechanics_tier: 'tier2_compound', angle_vector: 'diagonal',
    primary_muscles: ['hamstrings', 'glutes', 'erectors'], secondary_muscles: ['forearms'], equipment: ['kettlebell'], price_fraction: 0.45,
    form_cues: ['Hold the bell in both hands, arms long', 'Soft knees, push the hips straight back', 'Lower until the hamstrings pull, back flat', 'Snap tall without leaning back'],
    coach_note_swap: 'A slow hinge with one bell that never touches the floor, so the hamstrings stay working all set.',
    loads_joints: ['lower_back_axial', 'wrist'], contraindicated_joints: ['hip', 'lower_back_axial', 'wrist'], style_tags: ALL, substitution_group: 'hip_hinge', avg_duration_seconds: 32,
  },
  {
    // (The id is the near-copy's it replaces: one movement, one history.)
    name: 'Chair-Supported Row', id: 'tripod-dumbbell-row', movement_pattern: 'horizontal_pull', mechanics_tier: 'tier2_compound', angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'biceps'], secondary_muscles: ['rear deltoid', 'mid traps'], ...ONE_BELL, unilateral: true,
    form_cues: ['One hand on a sturdy chair or sofa arm, back flat and long', 'The weight hangs from the other arm', 'Pull the elbow to your hip', 'Lower until the arm is straight, no twisting'],
    coach_note_swap: 'A one-arm row with your free hand holding you up, so your back muscles do the work and your lower back does not have to.',
    loads_joints: [], style_tags: ALL, substitution_group: 'row', avg_duration_seconds: 40,
  },
  {
    name: 'Kettlebell Floor Press', movement_pattern: 'horizontal_push', mechanics_tier: 'tier2_compound', angle_vector: 'horizontal',
    primary_muscles: ['chest', 'triceps'], secondary_muscles: ['front deltoid', 'core'], equipment: ['kettlebell'], unilateral: true,
    form_cues: ['Lie on the floor, roll to the bell and take it with both hands', 'Press with one arm, wrist straight, bell resting on the forearm', 'Lower until the upper arm touches the floor, then pause', 'Use both hands to put it down'],
    coach_note_swap: 'The floor stops the elbow before the shoulder is stretched, which is why it suits a sore one.',
    loads_joints: ['shoulder', 'wrist'], contraindicated_joints: ['wrist'], style_tags: ALL, substitution_group: 'bench_press', avg_duration_seconds: 42,
  },
  {
    name: 'Kettlebell Curl', movement_pattern: 'isolation_bicep', mechanics_tier: 'tier3_isolation', angle_vector: 'vertical',
    primary_muscles: ['biceps'], secondary_muscles: ['forearms'], equipment: ['kettlebell'], price_fraction: 0.6,
    form_cues: ['Hold the bell by the sides of the handle, both hands', 'Elbows by your ribs', 'Curl to the chest without rocking', 'Take two seconds to lower it'],
    coach_note_swap: 'Arm work with one bell and both hands on it.',
    loads_joints: ['elbow'], contraindicated_joints: ['elbow'], style_tags: ALL, substitution_group: 'bicep_curl', avg_duration_seconds: 28,
  },
  {
    name: 'Dumbbell Deadlift', movement_pattern: 'hip_hinge', mechanics_tier: 'tier2_compound', angle_vector: 'diagonal',
    primary_muscles: ['glutes', 'hamstrings', 'erectors'], secondary_muscles: ['quads', 'forearms'], equipment: ['dumbbells'], price_fraction: 0.5,
    form_cues: ['Dumbbells on the floor outside your feet', 'Hips back, knees bent, back flat', 'Push the floor away and stand tall', 'Set them down the same way, every rep'],
    coach_note_swap: 'Learn to pick things up off the floor with a weight in each hand, before or instead of a bar.',
    loads_joints: ['lower_back_axial', 'hip', 'knee', 'wrist'], contraindicated_joints: ['hip', 'knee', 'lower_back_axial', 'wrist'], style_tags: ALL, substitution_group: 'hip_hinge', avg_duration_seconds: 32,
  },
  // ------------------------------------------------------------------------------------------ bands
  {
    name: 'Band Row', movement_pattern: 'horizontal_pull', mechanics_tier: 'tier2_compound', angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'biceps'], secondary_muscles: ['rear deltoid', 'mid traps'], equipment: BAND,
    form_cues: ['Sit tall, legs long, the band round both feet', 'Start with the arms straight and the band already tight', 'Pull your hands to your lower ribs', 'Let it back slowly, no rocking'],
    coach_note_swap: 'A seated row with nothing but a band: your back is held still, so it suits a sore lower back or shoulder.',
    loads_joints: [], style_tags: ALL, substitution_group: 'row', avg_duration_seconds: 28,
  },
  {
    name: 'Band Romanian Deadlift', movement_pattern: 'hip_hinge', mechanics_tier: 'tier2_compound', angle_vector: 'diagonal',
    primary_muscles: ['hamstrings', 'glutes', 'erectors'], secondary_muscles: ['forearms'], equipment: BAND,
    form_cues: ['Stand on the band, an end in each hand', 'Push the hips back with soft knees', 'Back flat, hands close to the legs', 'Stand tall against the band and pause'],
    coach_note_swap: 'The hinge with a band: lightest at the bottom, hardest as you stand, where the glutes finish it.',
    loads_joints: ['lower_back_axial', 'wrist'], contraindicated_joints: ['hip', 'lower_back_axial', 'wrist'], style_tags: ALL, substitution_group: 'hip_hinge', avg_duration_seconds: 30,
  },
  {
    name: 'Band Pull-Through', movement_pattern: 'hip_hinge', mechanics_tier: 'tier3_isolation', angle_vector: 'diagonal',
    primary_muscles: ['glutes', 'hamstrings'], secondary_muscles: ['core'], equipment: BAND,
    form_cues: ['Band fixed low behind you, both hands between your legs', 'Walk forward until it is tight', 'Push the hips back, then drive them through', 'Arms stay long: the hips do it'],
    coach_note_swap: 'The cable pull-through at home, with a band round something heavy and low.',
    loads_joints: ['lower_back_axial'], contraindicated_joints: ['hip', 'lower_back_axial'], style_tags: ALL, substitution_group: 'hip_hinge', avg_duration_seconds: 30,
  },
  {
    name: 'Band Straight-Arm Pulldown', movement_pattern: 'vertical_pull', mechanics_tier: 'tier3_isolation', angle_vector: 'diagonal',
    primary_muscles: ['lats'], secondary_muscles: ['triceps (long head)', 'core'], equipment: BAND,
    form_cues: ['Band fixed above head height, over a door', 'Step back, arms long and nearly straight', 'Pull your hands down to your thighs', 'Let them rise slowly, ribs down'],
    coach_note_swap: 'Lat work with the elbows out of it, where there is no cable.',
    loads_joints: ['shoulder'], style_tags: ALL, substitution_group: 'lat_isolation', avg_duration_seconds: 28,
  },
  {
    name: 'Band Woodchop', movement_pattern: 'core', mechanics_tier: 'tier3_isolation', angle_vector: 'rotational',
    primary_muscles: ['obliques', 'core'], secondary_muscles: ['shoulders', 'glutes'], equipment: BAND, unilateral: true,
    form_cues: ['Band fixed at shoulder height to one side', 'Arms long, feet wide', 'Turn hips and chest together, across and down', 'Control it back: do not let it pull you round'],
    coach_note_swap: 'Turning with power against a band, hips leading, for a home with no cable.',
    loads_joints: [], contraindicated_joints: ['lower_back_axial'], style_tags: ['functional', 'combat', 'hybrid'], substitution_group: 'core_rotational', avg_duration_seconds: 36,
  },
  {
    name: 'Band-Assisted Pull-Up', movement_pattern: 'vertical_pull', mechanics_tier: 'tier2_compound', angle_vector: 'vertical',
    primary_muscles: ['lats', 'biceps'], secondary_muscles: ['rhomboids', 'forearms'], equipment: ['pull-up bar', 'resistance band'],
    form_cues: ['Loop a strong band over the bar and stand or kneel in it', 'Start from straight arms, shoulders pulled down', 'Chest towards the bar', 'Lower for three seconds, then go again'],
    coach_note_swap: 'The real pull-up with a band taking some of your weight: a thinner band is the way up.',
    loads_joints: ['shoulder', 'elbow'], contraindicated_joints: ['shoulder', 'elbow'], capability_requirement: { minExperience: 'novice', regression: 'Band Lat Pulldown' }, style_tags: ALL, substitution_group: 'vertical_pull', avg_duration_seconds: 32,
  },
  {
    name: 'Band Squat', movement_pattern: 'knee_dominant', mechanics_tier: 'tier2_compound', angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'], secondary_muscles: ['core'], equipment: BAND,
    form_cues: ['Stand on the band, the other end held at your shoulders', 'Sit down between your heels', 'Knees follow the toes', 'Stand up hard: the band gets heavier at the top'],
    coach_note_swap: 'A squat that is light where it is hard and heavy where it is easy, with nothing but a long band.',
    loads_joints: ['knee', 'shoulder'], contraindicated_joints: ['knee', 'shoulder'], style_tags: ALL, substitution_group: 'squat', avg_duration_seconds: 30,
  },
  // ------------------------------------------------------------------------------------------ nothing but a floor
  {
    name: 'Long-Lever Hamstring Bridge', movement_pattern: 'isolation_hamstring', mechanics_tier: 'tier3_isolation', angle_vector: 'horizontal',
    primary_muscles: ['hamstrings', 'glutes'], secondary_muscles: ['core'], equipment: BODY,
    form_cues: ['On your back, heels on the floor well past your knees', 'Dig the heels in and lift the hips', 'Hold for two seconds, ribs down', 'Lower slowly. Feet further away is harder'],
    coach_note_swap: 'Hamstrings with the knees nearly still and the back resting: it needs no slider, no machine and no smooth floor.',
    loads_joints: ['knee'], contraindicated_joints: [], indicated_joints: ['knee'], style_tags: ALL, substitution_group: 'leg_curl', avg_duration_seconds: 30,
  },
  {
    name: 'Single-Leg Hamstring Bridge', movement_pattern: 'isolation_hamstring', mechanics_tier: 'tier3_isolation', angle_vector: 'horizontal',
    primary_muscles: ['hamstrings', 'glutes'], secondary_muscles: ['core'], equipment: BODY, unilateral: true,
    form_cues: ['One heel on the floor well past the knee, the other leg in the air', 'Lift the hips and keep them level', 'Hold for two seconds', 'Lower slowly, then change legs at the end of the set'],
    coach_note_swap: 'The hamstring bridge on one leg: the step up once two feels easy.',
    loads_joints: ['knee', 'hip'], contraindicated_joints: ['hip'], capability_requirement: { minExperience: 'novice', regression: 'Long-Lever Hamstring Bridge' }, style_tags: ALL, substitution_group: 'leg_curl', avg_duration_seconds: 42,
  },
  {
    name: 'Marching Glute Bridge', movement_pattern: 'core', mechanics_tier: 'tier3_isolation', angle_vector: 'anti_rotation',
    primary_muscles: ['core', 'glutes'], secondary_muscles: ['hamstrings', 'obliques'], equipment: BODY, unilateral: true,
    form_cues: ['Lift into a bridge and stay there', 'Raise one knee over the hip, then set it down', 'Change legs, hips level throughout', 'Stop the set when the hips start to drop'],
    coach_note_swap: 'Teaches the trunk to keep the pelvis still while the legs move, lying down, with nothing on the spine.',
    loads_joints: ['hip', 'lower_back_axial'], contraindicated_joints: [], indicated_joints: ['lower_back_axial', 'hip'], style_tags: PREP, substitution_group: 'core_stability', avg_duration_seconds: 32,
  },
  {
    name: 'Bicycle Crunch', movement_pattern: 'core', mechanics_tier: 'tier3_isolation', angle_vector: 'rotational',
    primary_muscles: ['rectus abdominis', 'obliques'], secondary_muscles: ['hip flexors'], equipment: BODY,
    form_cues: ['On your back, fingertips at your temples', 'Bring one elbow towards the other knee', 'Reach the free leg long and low', 'Slow enough to feel each side'],
    coach_note_swap: 'The front and sides of the stomach at once, with nothing to hold.',
    loads_joints: ['lower_back_axial', 'neck'], contraindicated_joints: ['lower_back_axial', 'neck', 'hip'], style_tags: ALL, substitution_group: 'core_dynamic', avg_duration_seconds: 30,
  },
  {
    name: 'Split Squat Hold', movement_pattern: 'single_leg', mechanics_tier: 'tier3_isolation', prescription_type: 'time', angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'], secondary_muscles: ['hamstrings'], equipment: BODY, unilateral: true,
    form_cues: ['Long stance, back heel up', 'Lower until the back knee is just off the floor', 'Hold, front heel down, body tall', 'Breathe; stop with a few seconds left in you'],
    coach_note_swap: 'Strength on one leg without moving: hard on the thighs, quiet on the floorboards.',
    loads_joints: ['knee', 'hip', 'ankle'], style_tags: ALL, substitution_group: 'knee_isometric', avg_duration_seconds: 60,
  },
  {
    name: 'Towel Curl Hold', movement_pattern: 'isolation_bicep', mechanics_tier: 'tier3_isolation', prescription_type: 'time', angle_vector: 'vertical',
    primary_muscles: ['biceps'], secondary_muscles: ['forearms'], equipment: BODY, unilateral: true,
    form_cues: ['Stand tall, a towel looped under one foot', 'Pull up on it with the elbow bent square', 'Push the foot down against the pull', 'Build up over three seconds, keep breathing'],
    coach_note_swap: 'Your leg is the weight, so the arm can work as hard as it likes with no kit at all.',
    loads_joints: ['elbow', 'wrist'], style_tags: ALL, substitution_group: 'bicep_curl', avg_duration_seconds: 60,
  },
  {
    name: 'Frog Pump', movement_pattern: 'hip_hinge', mechanics_tier: 'tier3_isolation', angle_vector: 'horizontal',
    primary_muscles: ['glutes'], secondary_muscles: ['adductors'], equipment: BODY,
    form_cues: ['On your back, soles of the feet together, knees out', 'Tuck the heels in close', 'Lift the hips with the glutes, ribs down', 'Short, quick reps with a squeeze at the top'],
    coach_note_swap: 'Glutes with the hamstrings taken out of it: a good finisher with nothing to hold.',
    loads_joints: ['hip'], style_tags: PREP, substitution_group: 'hip_thrust', avg_duration_seconds: 26,
  },
  {
    name: 'Superman', movement_pattern: 'hip_hinge', mechanics_tier: 'tier3_isolation', angle_vector: 'horizontal',
    primary_muscles: ['erectors', 'glutes'], secondary_muscles: ['rear deltoid'], equipment: BODY,
    form_cues: ['Face down, arms reaching ahead', 'Lift chest and legs a few centimetres', 'Look at the floor, neck long', 'Lower slowly'],
    coach_note_swap: 'Simple lower-back endurance on the floor, for a back that is well.',
    loads_joints: ['lower_back_axial', 'neck', 'shoulder'], style_tags: PREP, substitution_group: 'hip_hinge', avg_duration_seconds: 28,
  },
  {
    name: 'Step-Out Jacks', movement_pattern: 'cardio', mechanics_tier: 'cardio', prescription_type: 'intervals', angle_vector: 'none',
    primary_muscles: ['cardiovascular system', 'glutes', 'shoulders'], secondary_muscles: ['calves'], equipment: BODY,
    form_cues: ['Step one foot out as the arms go up', 'Step in and change sides', 'One foot is always on the floor', 'Go quicker, not higher'],
    coach_note_swap: 'Jumping jacks with the jump taken out: the heart works, the knees and the neighbours rest.',
    loads_joints: ['shoulder'], style_tags: ALL, substitution_group: 'conditioning', avg_duration_seconds: 30,
  },
  // ------------------------------------------------------------------------------------------ small drills for a sore joint
  {
    ...drill, name: 'Side-Lying External Rotation', angle_vector: 'rotational', primary_muscles: ['rotator cuff'], secondary_muscles: ['rear deltoid'], equipment: ['bodyweight', 'dumbbell'], equipment_alternatives: true, unilateral: true,
    form_cues: ['On your side, a folded towel between elbow and ribs', 'Elbow bent square, a very light weight or a full bottle', 'Turn the hand up towards the ceiling', 'Lower for three seconds'],
    coach_note_swap: 'Small, slow work for the muscles that hold the shoulder in its socket.', loads_joints: ['shoulder'], indicated_joints: ['shoulder'], primer_pattern_affinity: [...PRESS_AND_PULL],
  },
  {
    ...drill, name: 'Band External Rotation', angle_vector: 'rotational', primary_muscles: ['rotator cuff'], secondary_muscles: ['rear deltoid'], equipment: BAND,
    form_cues: ['Band in both hands, palms up, elbows at your sides', 'Turn the forearms apart', 'Shoulders stay down', 'Come back slowly'],
    coach_note_swap: 'Wakes up the back of the shoulder before any pressing, with a light band.', loads_joints: ['shoulder'], indicated_joints: ['shoulder'], primer_pattern_affinity: [...PRESS_AND_PULL],
  },
  {
    ...drill, name: 'Cable External Rotation', angle_vector: 'rotational', primary_muscles: ['rotator cuff'], secondary_muscles: ['rear deltoid'], equipment: ['cable machine'], unilateral: true,
    form_cues: ['Pulley at elbow height, the lightest pin', 'Elbow tucked to your side, bent square', 'Turn the hand away from your stomach', 'Slow back, no twisting of the body'],
    coach_note_swap: 'The same small turn with an even pull all the way, where there is a cable.', loads_joints: ['shoulder'], indicated_joints: ['shoulder'], primer_pattern_affinity: [...PRESS_AND_PULL],
  },
  {
    ...drill, name: 'Wall Push-Up Plus', angle_vector: 'diagonal', primary_muscles: ['serratus anterior'], secondary_muscles: ['chest'], equipment: BODY, contraindicated_joints: ['wrist'],
    form_cues: ['Hands on a wall at shoulder height, arms straight', 'Push the wall away until your upper back rounds a little', 'Let the shoulder blades slide together again', 'Elbows stay straight'],
    coach_note_swap: 'Teaches the shoulder blade to move with the arm, standing up, with hardly any load.', loads_joints: ['shoulder', 'wrist'], indicated_joints: ['shoulder'], substitution_group: 'scapular_control', primer_pattern_affinity: ['horizontal_push', 'vertical_push'],
  },
  {
    ...drill, name: 'Seated Shoulder Blade Squeeze', angle_vector: 'horizontal', primary_muscles: ['rhomboids', 'mid traps'], secondary_muscles: ['lower trapezius'], equipment: BODY,
    form_cues: ['Sit tall, arms relaxed', 'Draw the shoulder blades back and a little down', 'Hold for three seconds', 'Let go fully between each one'],
    coach_note_swap: 'Takes work off a stiff neck by giving it back to the upper back.', loads_joints: ['neck', 'shoulder'], indicated_joints: ['neck', 'shoulder'], substitution_group: 'scapular_control', primer_pattern_affinity: [...PRESS_AND_PULL],
  },
  {
    ...drill, name: 'Prone W Raise', angle_vector: 'diagonal', primary_muscles: ['lower trapezius', 'rotator cuff'], secondary_muscles: ['rear deltoid', 'rhomboids'], equipment: BODY, contraindicated_joints: ['lower_back_axial', 'neck'],
    form_cues: ['Face down, forehead on a folded towel', 'Elbows bent, arms in a W', 'Lift the hands and elbows, shoulder blades down and back', 'Hold for two seconds, lower'],
    coach_note_swap: 'Upper-back work lying down, with the weight of your arms and no more.', loads_joints: ['shoulder', 'neck', 'lower_back_axial'], indicated_joints: ['shoulder'], substitution_group: 'scapular_control', primer_pattern_affinity: [...PRESS_AND_PULL],
  },
  {
    ...drill, name: 'Chin Tuck', angle_vector: 'horizontal', primary_muscles: ['neck'], equipment: BODY,
    form_cues: ['Sit or stand tall, eyes level', 'Slide the chin straight back, as if making a double chin', 'Hold for three seconds', 'Gentle: it should never pinch'],
    coach_note_swap: 'Gentle movement for a stiff neck before the session, with no weight on it.', loads_joints: ['neck'], indicated_joints: ['neck'], primer_pattern_affinity: [...PRESS_AND_PULL],
  },
  {
    ...drill, name: 'Fire Hydrant', angle_vector: 'lateral', primary_muscles: ['glute medius', 'glute minimus'], secondary_muscles: ['glute max', 'core'], equipment: BODY, contraindicated_joints: ['wrist'], unilateral: true,
    form_cues: ['On hands and knees, back level', 'Lift one bent knee out to the side', 'Only as high as the hips stay level', 'Lower slowly'],
    coach_note_swap: 'Side-of-hip work without standing on the sore leg.', loads_joints: ['hip', 'wrist'], indicated_joints: ['hip'], primer_pattern_affinity: [...LEGS],
  },
  {
    ...drill, name: 'Kneeling Hip Extension', angle_vector: 'horizontal', primary_muscles: ['glutes'], secondary_muscles: ['hamstrings', 'core'], equipment: BODY, contraindicated_joints: ['wrist'], unilateral: true,
    form_cues: ['On hands and knees, stomach lightly braced', 'Push one foot up towards the ceiling, knee bent', 'Stop before your back arches', 'Lower under control'],
    coach_note_swap: 'Glute work with the back held still and no weight through the hip.', loads_joints: ['hip', 'wrist'], indicated_joints: ['hip'], primer_pattern_affinity: [...LEGS],
  },
  {
    ...drill, name: 'Standing Hip Hike', angle_vector: 'lateral', primary_muscles: ['glute medius', 'quadratus lumborum'], equipment: BODY, contraindicated_joints: ['ankle'], unilateral: true,
    form_cues: ['Stand sideways on a low step, one foot hanging, a hand on the wall', 'Let the free hip drop below the other', 'Lift it back until the hips are level', 'The standing knee stays straight'],
    coach_note_swap: 'Strength for the hip you stand on, which is what keeps walking and running level.', loads_joints: ['hip', 'ankle'], indicated_joints: ['hip'], primer_pattern_affinity: [...LEGS],
  },
  {
    ...drill, name: 'Band Lateral Walk', angle_vector: 'lateral', primary_muscles: ['glute medius', 'glute minimus'], secondary_muscles: ['glute max', 'tensor fasciae latae'], equipment: BAND,
    form_cues: ['A loop band just above the knees, feet hip-width', 'Small bend in knees and hips', 'Step sideways, slowly bring the other foot in', 'Keep the band tight the whole time'],
    coach_note_swap: 'Stronger sides of the hips, which is what steadies a sore knee as well as a sore hip.', loads_joints: ['hip', 'knee'], indicated_joints: ['hip', 'knee'], primer_pattern_affinity: [...LEGS],
  },
  {
    name: 'Straight Leg Raise', movement_pattern: 'isolation_quad', mechanics_tier: 'tier3_isolation', angle_vector: 'horizontal',
    primary_muscles: ['quadriceps', 'hip flexors'], secondary_muscles: ['core'], equipment: BODY, unilateral: true,
    form_cues: ['On your back, one knee bent, the other leg straight', 'Tighten the thigh until the knee locks', 'Lift the straight leg to the height of the other knee', 'Lower for three seconds'],
    coach_note_swap: 'Thigh work without bending the knee at all.', coach_note_for_injury: true,
    loads_joints: ['knee', 'hip'], contraindicated_joints: ['hip', 'lower_back_axial'], indicated_joints: ['knee'], style_tags: PREP, substitution_group: 'quad_isolation', avg_duration_seconds: 26,
  },
  {
    ...drill, name: 'Wall Tibialis Raise', angle_vector: 'vertical', primary_muscles: ['tibialis anterior'], equipment: BODY,
    form_cues: ['Lean your back on a wall, feet a step in front', 'Lift the toes as high as they go', 'Knees stay straight, heels stay down', 'Lower slowly. Feet further out is harder'],
    coach_note_swap: 'Strength for the front of the shin, which slows the foot down every time it lands.', loads_joints: ['ankle'], indicated_joints: ['ankle'], primer_pattern_affinity: ['knee_dominant', 'single_leg'],
  },
  {
    ...drill, name: 'Band Ankle Eversion', angle_vector: 'lateral', primary_muscles: ['peroneals'], secondary_muscles: ['ankle stabilisers'], equipment: BAND, unilateral: true,
    form_cues: ['Sit with the leg out, band round the forefoot, fixed on the inside', 'Turn the sole outwards', 'The knee stays still', 'Come back slowly'],
    coach_note_swap: 'The outside of the ankle is what stops it going over again.', loads_joints: ['ankle'], indicated_joints: ['ankle'],
  },
  {
    ...drill, name: 'Band Ankle Inversion', angle_vector: 'lateral', primary_muscles: ['ankle stabilisers', 'calves'], equipment: BAND, unilateral: true,
    form_cues: ['Sit with the leg out, band round the forefoot, fixed on the outside', 'Turn the sole inwards', 'The knee stays still', 'Come back slowly'],
    coach_note_swap: 'Strength for the inside of the ankle and the arch of the foot.', loads_joints: ['ankle'], indicated_joints: ['ankle'],
  },
  // ------------------------------------------------------------------------------------------ suspension straps (a kit tick of their own)
  {
    name: 'Suspension Row', movement_pattern: 'horizontal_pull', mechanics_tier: 'tier2_compound', angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'biceps'], secondary_muscles: ['rear deltoid', 'core'], equipment: STRAPS,
    form_cues: ['Lean back, arms straight, body in one line', 'Pull your chest to your hands, elbows close', 'Pause, shoulder blades together', 'Lower slowly. Walk the feet forward to make it harder'],
    coach_note_swap: 'The best pull a home can have without a bar: one step of the feet changes the weight.',
    loads_joints: ['shoulder'], style_tags: ALL, substitution_group: 'row', avg_duration_seconds: 30,
  },
  {
    name: 'Suspension Single-Arm Row', movement_pattern: 'horizontal_pull', mechanics_tier: 'tier2_compound', angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'biceps'], secondary_muscles: ['obliques', 'rear deltoid'], equipment: STRAPS, unilateral: true,
    form_cues: ['One handle, feet wide, lean back', 'Pull the elbow past your ribs', 'Hips and shoulders stay square', 'Straighten the arm slowly'],
    coach_note_swap: 'The strap row on one arm, for when two is no longer hard.',
    loads_joints: ['shoulder'], contraindicated_joints: ['shoulder', 'lower_back_axial'], capability_requirement: { minExperience: 'intermediate', regression: 'Suspension Row' }, style_tags: ALL, substitution_group: 'row', avg_duration_seconds: 42,
  },
  {
    name: 'Suspension Chest Press', movement_pattern: 'horizontal_push', mechanics_tier: 'tier2_compound', angle_vector: 'horizontal',
    primary_muscles: ['chest', 'triceps', 'front deltoid'], secondary_muscles: ['core', 'serratus anterior'], equipment: STRAPS,
    form_cues: ['Face away from the anchor, arms straight, lean forward', 'Bend the elbows and lower your chest between your hands', 'Body stays in one line', 'Press back up. Walk the feet back to make it harder'],
    coach_note_swap: 'A push-up where the hands can wobble, so the whole trunk joins in; upright is easy, low is hard.',
    loads_joints: ['shoulder', 'wrist'], contraindicated_joints: ['shoulder', 'wrist', 'elbow'], capability_requirement: { minExperience: 'novice', regression: 'Incline Push-Ups' }, style_tags: ALL, substitution_group: 'bench_press', avg_duration_seconds: 30,
  },
  {
    name: 'Suspension Face Pull', movement_pattern: 'horizontal_pull', mechanics_tier: 'tier3_isolation', angle_vector: 'diagonal',
    primary_muscles: ['rear deltoid', 'rhomboids', 'rotator cuff'], secondary_muscles: ['biceps'], equipment: STRAPS,
    form_cues: ['Lean back a little, arms straight at eye height', 'Pull the hands either side of your face, elbows high', 'Finish with the knuckles pointing back', 'Slow return, no shrugging'],
    coach_note_swap: 'Rear shoulders and upper back, which every pressing week needs.',
    loads_joints: ['shoulder'], style_tags: ALL, substitution_group: 'rear_delt', avg_duration_seconds: 28,
  },
  {
    name: 'Suspension Hamstring Curl', movement_pattern: 'isolation_hamstring', mechanics_tier: 'tier3_isolation', angle_vector: 'horizontal',
    primary_muscles: ['hamstrings', 'glutes'], secondary_muscles: ['core', 'calves'], equipment: STRAPS,
    form_cues: ['On your back, heels in the straps, hips up', 'Pull the heels in under you', 'Hips stay high the whole way', 'Let the legs out slowly'],
    coach_note_swap: 'The leg curl machine for a home with straps.',
    loads_joints: ['knee'], contraindicated_joints: [], indicated_joints: ['knee'], style_tags: ALL, substitution_group: 'leg_curl', avg_duration_seconds: 30,
  },
  {
    name: 'Suspension Biceps Curl', movement_pattern: 'isolation_bicep', mechanics_tier: 'tier3_isolation', angle_vector: 'diagonal',
    primary_muscles: ['biceps'], secondary_muscles: ['forearms', 'core'], equipment: STRAPS,
    form_cues: ['Lean back, palms up, arms straight', 'Curl your hands to your forehead', 'Elbows stay high and still', 'Lower slowly, body straight'],
    coach_note_swap: 'Your own weight on the biceps, made harder by a step forward.',
    loads_joints: ['elbow'], contraindicated_joints: ['elbow'], style_tags: ALL, substitution_group: 'bicep_curl', avg_duration_seconds: 28,
  },
  {
    name: 'Suspension Triceps Extension', movement_pattern: 'isolation_tricep', mechanics_tier: 'tier3_isolation', angle_vector: 'diagonal',
    primary_muscles: ['triceps'], secondary_muscles: ['core'], equipment: STRAPS,
    form_cues: ['Face away, arms straight ahead, lean in', 'Bend only the elbows, hands towards your forehead', 'Press back to straight arms', 'No sagging at the hips'],
    coach_note_swap: 'Triceps at full stretch with your own weight, as light or hard as the lean.',
    loads_joints: ['elbow', 'shoulder'], contraindicated_joints: ['elbow', 'shoulder', 'wrist'], capability_requirement: { minExperience: 'novice', regression: 'Chair Dips' }, style_tags: ALL, substitution_group: 'tricep_extension', avg_duration_seconds: 28,
  },
  {
    name: 'Suspension Assisted Squat', movement_pattern: 'knee_dominant', mechanics_tier: 'tier2_compound', angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'], secondary_muscles: ['core'], equipment: STRAPS,
    form_cues: ['Hold the straps at chest height, arms long', 'Sit back and down, chest up', 'Use your arms only as much as you need', 'Stand tall through the whole foot'],
    coach_note_swap: 'The straps take some of your weight and stop you tipping back, so the squat can be learnt deep and safe.',
    loads_joints: ['knee'], style_tags: ALL, substitution_group: 'squat', avg_duration_seconds: 30,
  },
  {
    name: 'Suspension Assisted Single-Leg Squat', movement_pattern: 'single_leg', mechanics_tier: 'tier2_compound', angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'], secondary_muscles: ['hamstrings', 'core'], equipment: STRAPS, unilateral: true,
    form_cues: ['Hold both straps, one foot off the floor in front', 'Sit down on one leg as low as you control', 'Help with the arms on the way up, less each week', 'Heel stays down, knee over the foot'],
    coach_note_swap: 'A one-leg squat you can measure out: the less the arms help, the stronger the leg.',
    loads_joints: ['knee', 'hip', 'ankle'], capability_requirement: { minExperience: 'novice', regression: 'Suspension Assisted Squat' }, style_tags: ALL, substitution_group: 'single_leg', avg_duration_seconds: 42,
  },
  {
    name: 'Suspension Assisted Reverse Lunge', movement_pattern: 'single_leg', mechanics_tier: 'tier2_compound', angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'], secondary_muscles: ['hamstrings'], equipment: STRAPS, unilateral: true,
    form_cues: ['Hold the straps lightly, arms long', 'Step one foot back and lower the knee', 'Front heel stays down', 'Push back to standing'],
    coach_note_swap: 'The lunge with something to hold: balance first, then strength.',
    loads_joints: ['knee'], contraindicated_joints: ['ankle', 'hip', 'knee'], style_tags: ALL, substitution_group: 'single_leg', avg_duration_seconds: 40,
  },
  {
    name: 'Suspension Split Squat', movement_pattern: 'single_leg', mechanics_tier: 'tier2_compound', angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'], secondary_muscles: ['hamstrings', 'adductors'], equipment: STRAPS, unilateral: true,
    form_cues: ['Back foot in both loops, hop the front foot forward', 'Drop the back knee straight down', 'Push the strap back as you sink', 'Front heel down, tall at the top'],
    coach_note_swap: 'The rear-foot-raised split squat with a strap for a bench.',
    loads_joints: ['knee', 'hip', 'ankle'], capability_requirement: { minExperience: 'intermediate', regression: 'Suspension Assisted Reverse Lunge' }, style_tags: ALL, substitution_group: 'single_leg', avg_duration_seconds: 42,
  },
  {
    name: 'Suspension Assisted Lateral Lunge', movement_pattern: 'single_leg', mechanics_tier: 'tier2_compound', angle_vector: 'lateral',
    primary_muscles: ['quadriceps', 'glutes', 'adductors'], secondary_muscles: ['hamstrings'], equipment: STRAPS, unilateral: true,
    form_cues: ['Hold the straps, step wide to one side', 'Sit back over that foot, other leg straight', 'Both feet flat', 'Push back to the middle'],
    coach_note_swap: 'Side-to-side strength with something to steady you.',
    loads_joints: ['knee', 'hip', 'ankle'], style_tags: ALL, substitution_group: 'single_leg', avg_duration_seconds: 40,
  },
  {
    name: 'Suspension Hip Press', movement_pattern: 'hip_hinge', mechanics_tier: 'tier2_compound', angle_vector: 'horizontal',
    primary_muscles: ['glutes', 'hamstrings'], secondary_muscles: ['core'], equipment: STRAPS,
    form_cues: ['On your back, heels in the straps, knees over hips', 'Press the heels down and lift the hips', 'Make one line from knees to shoulders', 'Lower slowly, straps still'],
    coach_note_swap: 'A hip thrust with the feet hanging, so the hamstrings have to steady it.',
    loads_joints: ['hip', 'knee'], style_tags: ALL, substitution_group: 'hip_thrust', avg_duration_seconds: 30,
  },
  {
    name: 'Suspension Y Raise', movement_pattern: 'horizontal_pull', mechanics_tier: 'tier3_isolation', angle_vector: 'diagonal',
    primary_muscles: ['rear deltoid', 'lower trapezius'], secondary_muscles: ['mid traps', 'core'], equipment: STRAPS,
    form_cues: ['Lean back slightly, arms straight ahead', 'Lift them up and out into a Y', 'Thumbs back, ribs down', 'Lower slowly, arms still straight'],
    coach_note_swap: 'Small, strict work for the muscles under the shoulder blades.',
    loads_joints: ['shoulder'], style_tags: ALL, substitution_group: 'rear_delt', avg_duration_seconds: 28,
  },
  {
    name: 'Suspension Kneeling Rollout', movement_pattern: 'core', mechanics_tier: 'tier3_isolation', angle_vector: 'anti_extension',
    primary_muscles: ['core', 'rectus abdominis'], secondary_muscles: ['lats', 'serratus anterior'], equipment: STRAPS,
    form_cues: ['Kneel facing away from the anchor, hands in the straps', 'Let the arms travel forward, hips and shoulders together', 'Ribs down: stop before your back dips', 'Pull back with the stomach'],
    coach_note_swap: 'The ab wheel with a way to make it easier: kneel further back.',
    loads_joints: ['shoulder', 'wrist', 'lower_back_axial'], capability_requirement: { minExperience: 'intermediate', regression: 'Dead Bug' }, style_tags: ALL, substitution_group: 'core_stability', avg_duration_seconds: 30,
  },
  {
    name: 'Suspension Knee Tuck', movement_pattern: 'core', mechanics_tier: 'tier3_isolation', angle_vector: 'anti_extension',
    primary_muscles: ['rectus abdominis', 'core'], secondary_muscles: ['hip flexors', 'shoulders'], equipment: STRAPS,
    form_cues: ['Push-up position, feet in the loops', 'Draw both knees towards your chest', 'Hips level, shoulders over hands', 'Straighten the legs slowly'],
    coach_note_swap: 'A plank that moves: the stomach works while the shoulders hold you still.',
    loads_joints: ['shoulder', 'wrist', 'lower_back_axial'], capability_requirement: { minExperience: 'novice', regression: 'Reverse Crunch' }, style_tags: ALL, substitution_group: 'core_dynamic', avg_duration_seconds: 30,
  },
]
