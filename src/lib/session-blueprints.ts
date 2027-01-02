// THE SESSION BLUEPRINTS: DATA ONLY (docs/plans/session-blueprints/blueprints.md, the sheet this file copies).
//
// A week is a SPLIT of day types; a day type is an ordered list of PLACES; a place is a SLOT with a tier; a slot is an
// ordered list of exercises per kit. blueprint-week.ts turns this into one person's week: the first name they can do, the
// dose below, and the lowest places dropped until the day fits. Nothing here is scored and there is no logic in this file.
// Order inside a day is the order it is kept in, and trained in, except that unpaired trunk work, then a carry
// always finish the day, and balance opens it, on fresh legs. All choices are the app's CSCS decisions; change the sheet in the same edit.
//
// BEHIND A SWITCH (plan-source.ts), off: the app still builds its plans with exercise-plan.ts alone.
import type { SessionDuration, TrainingStyle, WorkoutSplit } from './types'
import type { TrainingPhase } from './periodization'

// ---------------------------------------------------------------------------------------------------------------- slots

export type SlotId =
  | 'SQUAT' | 'HINGE' | 'THRUST' | 'SINGLE-LEG' | 'QUAD-2' | 'QUAD-ISO' | 'CURL' | 'H-PRESS' | 'INCLINE' | 'V-PRESS' | 'ONE-ARM PRESS'
  | 'ROW' | 'V-PULL' | 'LAT-ISO' | 'CHEST-ISO' | 'SIDE DELT' | 'REAR DELT' | 'BICEPS' | 'TRICEPS' | 'CALF' | 'GLUTE-ISO' | 'TRUNK'
  | 'ANTI-ROTATION' | 'ROTATION' | 'POWER' | 'JUMP' | 'CARRY' | 'BALANCE' | 'SIT-TO-STAND' | 'ADDUCTOR'

/** gym; home = dumbbells, bench and bands (a bar where ticked); dumbbell = no bench; body = no kit. */
export type Kit = 'gym' | 'home' | 'dumbbell' | 'body'

export interface Slot {
  /** What the day's title calls it. */
  word: string
  /** ...and what it calls these, so a day's name is always what is on it. */
  words?: Readonly<Record<string, string>>
  names: Record<Kit, readonly string[]>
  /** Tried first when the slot leads the day. */
  lead?: Partial<Record<Kit, readonly string[]>>
  /** Tried first in a rested pair (a cable beside a bench, never two benches). */
  paired?: readonly string[]
  /** Tried first for a beginner, a sore lower back, or a beginner or novice from 60. */
  supported?: readonly string[]
  /** Tried first for a novice from 50: the steady version before the one that needs more balance. */
  steady?: readonly string[]
  /** In a gym the names do the same job equally well: which comes first is this person's own, and never changes. */
  equals?: true
  /** Only when nothing above is left: real moves of the same job for an injury, a pregnancy or a thin kit. */
  orElse?: readonly string[]
  /** Only when that is empty too, or holds nothing with a weight where the slot behind it does: the slots that stand in, each once if the day does not already hold it. */
  standIn?: readonly SlotId[]
  /** WHERE NO WEIGHT CAN BE ADDED THE MOVE ITSELF GETS HARDER: one step a block, easiest first, "Name: what makes it harder". Used only where the person has nothing loaded for the slot. */
  ladder?: readonly string[]
  /** The step a man and a woman of each level begin on. */
  from?: Readonly<Record<Level, readonly [number, number]>>
  /** ...AND WITH A SMALL PIECE OF KIT THAT TAKES NO WEIGHT, its own ladder in place of that one: the first of these the person has the kit for. */
  ladderWith?: readonly { kit: 'suspension straps' | 'resistance band'; steps: readonly string[]; from: Readonly<Record<Level, readonly [number, number]>> }[]
  /** At the end of the list for somebody with this joint on theirs: kind to it, and no better than the list for anybody else. */
  sore?: Readonly<Record<string, readonly string[]>>
  /** Only when everything above, a stand-in aside, is empty: poorer than any of it, and better than leaving the place out. */
  last?: readonly string[]
  /** Working sets a week it gives: whole, then half. */
  trains: { whole?: string; half?: readonly string[] }
  /** A leg lift of more than one joint: never under 90 s rest. */
  legs?: true
  /** Leads a day at tier 2's reps: a hip thrust suits 8 and up. */
  leadReps?: 't2'
}

const all = (...names: string[]): Record<Kit, readonly string[]> => ({ gym: names, home: names, dumbbell: names, body: names })

export const SLOTS: Record<SlotId, Slot> = {
  SQUAT: { word: 'Squat', words: { 'Leg Press': 'Leg Press', 'Hack Squat': 'Hack Squat', 'Goblet Squats': 'Goblet Squat', 'Dumbbell Front Squat': 'Front Squat', 'Box Squat (Bodyweight)': 'Box Squat', 'Wall Sit': 'Wall Sit', 'Suspension Assisted Squat': 'Strap Squat' }, legs: true, trains: { whole: 'quads', half: ['glutes'] },
    names: { gym: ['Barbell Squats', 'Leg Press', 'Hack Squat'], home: ['Goblet Squats'], dumbbell: ['Goblet Squats'], body: ['Tempo Air Squat', 'Split Squat (Bodyweight)'] },
    lead: { home: ['Barbell Squats', 'Goblet Squats'] },
    supported: ['Leg Press', 'Goblet Squats', 'Box Squat (Bodyweight)'],
    ladder: ['Box Squat (Bodyweight)', 'Box Squat (Bodyweight): A lower seat', 'Tempo Air Squat', 'Split Squat (Bodyweight)', 'Split Squat (Bodyweight): Back foot raised', 'Split Squat (Bodyweight): Back foot raised, hold 2 s at the bottom', 'Pistol Squat Progression'],
    from: { beginner: [1, 1], novice: [3, 3], intermediate: [4, 4], advanced: [5, 5] },
    ladderWith: [{ kit: 'suspension straps', steps: ['Suspension Assisted Squat', 'Suspension Assisted Squat: Less help from the arms', 'Tempo Air Squat', 'Split Squat (Bodyweight)', 'Suspension Split Squat', 'Suspension Split Squat: Hold 2 s at the bottom', 'Pistol Squat Progression'],
      from: { beginner: [0, 0], novice: [2, 2], intermediate: [4, 4], advanced: [4, 4] } }],
    orElse: ['Goblet Squats', 'Spanish Squat', 'Box Squat (Bodyweight)', 'Wall Sit'] },
  'SIT-TO-STAND': { word: 'Box Squat', words: { 'Goblet Squats': 'Goblet Squat', 'Low Box Step-Up': 'Step-Up' }, legs: true, trains: { whole: 'quads', half: ['glutes'] },
    names: { gym: ['Goblet Squats', 'Leg Press'], home: ['Goblet Squats'], dumbbell: ['Goblet Squats'], body: ['Box Squat (Bodyweight)'] }, orElse: ['Box Squat (Bodyweight)', 'Low Box Step-Up'] },
  HINGE: { word: 'Hinge', words: { 'Trap Bar Deadlift': 'Deadlift', Deadlifts: 'Deadlift', 'Sumo Deadlift': 'Deadlift' }, legs: true, trains: { whole: 'hamstrings', half: ['glutes'] },
    names: { gym: ['Barbell Romanian Deadlift (RDL)', 'Romanian Deadlifts'], home: ['Barbell Romanian Deadlift (RDL)', 'Romanian Deadlifts', 'Single-Leg Dumbbell RDL', 'Dumbbell B-Stance Romanian Deadlift'], dumbbell: ['Romanian Deadlifts', 'Single-Leg Dumbbell RDL', 'Dumbbell B-Stance Romanian Deadlift', 'Kettlebell Romanian Deadlift', 'Band Romanian Deadlift'], body: ['Single-Leg RDL (Bodyweight)'] },
    lead: { gym: ['Trap Bar Deadlift', 'Deadlifts'], home: ['Trap Bar Deadlift', 'Deadlifts'] },
    // (A bar for anybody past their first months who has one: a pair of dumbbells runs out of hand before a hamstring. A beginner learns it with the dumbbells.)
    supported: ['Romanian Deadlifts', 'Kettlebell Deadlift'],
    ladder: ['Single-Leg RDL (Bodyweight): One hand on a wall', 'Single-Leg RDL (Bodyweight)', 'Single-Leg RDL (Bodyweight): Reach to the floor', 'Single-Leg RDL (Bodyweight): Reach to the floor, hold 2 s'],
    from: { beginner: [0, 0], novice: [0, 0], intermediate: [1, 1], advanced: [1, 1] },
    ladderWith: [{ kit: 'resistance band', steps: ['Band Romanian Deadlift'], from: { beginner: [0, 0], novice: [0, 0], intermediate: [0, 0], advanced: [0, 0] } }],
    // A sore back or hip has no loaded hinge in the catalogue (the cable pull-through is out too): a hip thrust leads one day, another day is led by
    // the legs, and every one keeps its curl (blueprint-week.ts noHinge). The hinge itself is practised in the warm-up, never as a working lift.
    standIn: ['THRUST'] },
  THRUST: { word: 'Glutes', legs: true, leadReps: 't2', trains: { whole: 'glutes', half: ['hamstrings'] },
    names: { gym: ['Hip Thrust', 'Machine Hip Thrust', 'Smith Machine Hip Thrust'], home: ['Dumbbell Hip Thrust', 'Single-Leg Glute Bridge'], dumbbell: ['Dumbbell Glute Bridge', 'Single-Leg Glute Bridge', 'Glute Bridge'], body: ['Single-Leg Glute Bridge', 'Glute Bridge'] },
    lead: { home: ['Hip Thrust', 'Dumbbell Hip Thrust'] },
    supported: ['Machine Hip Thrust', 'Smith Machine Hip Thrust', 'Dumbbell Hip Thrust', 'Dumbbell Glute Bridge', 'Glute Bridge'],
    ladder: ['Glute Bridge', 'Single-Leg Glute Bridge', 'Single-Leg Glute Bridge: Shoulders raised on a low step', 'Single-Leg Glute Bridge: Shoulders raised, hold 2 s at the top', 'Single-Leg Glute Bridge: Shoulders and foot raised'],
    from: { beginner: [0, 0], novice: [1, 1], intermediate: [1, 1], advanced: [2, 2] },
    orElse: ['Glute Bridge', 'Multi-Hip Machine'] },
  'GLUTE-ISO': { word: 'Glutes', trains: { whole: 'glutes' }, names: { gym: ['Cable Pull-Through', 'Hip Abduction Machine', 'Glute Kickback Machine'], home: ['Band Pull-Through', 'Frog Pump'], dumbbell: ['Band Pull-Through', 'Frog Pump'], body: ['Frog Pump'] } },
  'SINGLE-LEG': { word: 'Single-Leg', legs: true, trains: { whole: 'quads', half: ['glutes'] },
    names: { gym: ['Bulgarian Split Squats', 'Walking Lunges', 'Step-Ups'], home: ['Bulgarian Split Squats', 'Dumbbell Reverse Lunge'], dumbbell: ['Dumbbell Reverse Lunge', 'Walking Lunges'], body: ['Reverse Lunge (Bodyweight)', 'Split Squat (Bodyweight)'] },
    supported: ['Step-Ups', 'Low Box Step-Up', 'Split Squat (Bodyweight)'],
    steady: ['Step-Ups', 'Split Squat (Bodyweight)', 'Dumbbell Reverse Lunge'],
    ladder: ['Low Box Step-Up', 'Low Box Step-Up: Higher step', 'Reverse Lunge (Bodyweight)', 'Reverse Lunge (Bodyweight): Front foot on a low step', 'Step-Ups (Bodyweight): Knee-high step', 'Cossack Squat (Bodyweight)'],
    from: { beginner: [0, 0], novice: [1, 1], intermediate: [2, 2], advanced: [3, 3] },
    ladderWith: [{ kit: 'suspension straps', steps: ['Suspension Assisted Reverse Lunge', 'Low Box Step-Up: Higher step', 'Suspension Assisted Single-Leg Squat', 'Suspension Assisted Single-Leg Squat: Less help from the arms', 'Suspension Split Squat', 'Suspension Split Squat: Hold 2 s at the bottom'],
      from: { beginner: [0, 0], novice: [1, 1], intermediate: [2, 2], advanced: [3, 3] } }],
    orElse: ['Goblet Reverse Lunge', 'Goblet Split Squat', 'Low Box Step-Up', 'Split Squat (Bodyweight)'],
    // (Nothing for one leg with a weight in the hands, and two dumbbells that could be: a second squat.)
    standIn: ['QUAD-2'] },
  'QUAD-2': { word: 'Leg Press', words: { 'Hack Squat': 'Hack Squat', 'Goblet Squats': 'Goblet Squat', 'Heels-Elevated Goblet Squat': 'Goblet Squat', 'Dumbbell Front Squat': 'Front Squat' }, legs: true, trains: { whole: 'quads', half: ['glutes'] },
    // (At home the week's other squat was the same one: with the heels up it is the thighs', and a move of its own.)
    names: { gym: ['Leg Press', 'Hack Squat'], home: ['Heels-Elevated Goblet Squat', 'Goblet Squats'], dumbbell: ['Heels-Elevated Goblet Squat', 'Goblet Squats'], body: [] },
    standIn: ['SINGLE-LEG'] },
  'QUAD-ISO': { word: 'Leg Extension', trains: { whole: 'quads' },
    names: { gym: ['Leg Extensions'], home: ['Reverse Nordic Curl'], dumbbell: ['Reverse Nordic Curl'], body: ['Reverse Nordic Curl'] } },
  CURL: { word: 'Leg Curl', equals: true, trains: { whole: 'hamstrings' },
    names: { gym: ['Seated Leg Curl', 'Lying Leg Curl'], home: ['Dumbbell Leg Curl', 'Seated Band Leg Curl', 'Suspension Hamstring Curl', 'Sliding Leg Curl'], dumbbell: ['Dumbbell Leg Curl', 'Seated Band Leg Curl', 'Suspension Hamstring Curl', 'Sliding Leg Curl'], body: ['Suspension Hamstring Curl', 'Sliding Leg Curl', 'Prone Hamstring Curl (Bodyweight)'] },
    ladder: ['Prone Hamstring Curl (Bodyweight)', 'Sliding Leg Curl', 'Sliding Leg Curl: Hips higher, feet further out', 'Single-Leg Sliding Leg Curl', 'Nordic Hamstring Curl'],
    from: { beginner: [0, 0], novice: [1, 1], intermediate: [1, 1], advanced: [2, 2] },
    ladderWith: [{ kit: 'suspension straps', steps: ['Suspension Hamstring Curl', 'Suspension Hamstring Curl: Hips as high as they go', 'Suspension Hamstring Curl: Hold 2 s with the heels in', 'Single-Leg Sliding Leg Curl', 'Nordic Hamstring Curl'],
      from: { beginner: [0, 0], novice: [0, 0], intermediate: [1, 1], advanced: [2, 2] } }],
    orElse: ['Seated Band Leg Curl', 'Sliding Leg Curl', 'Single-Leg Hamstring Bridge', 'Long-Lever Hamstring Bridge'] },
  'H-PRESS': { word: 'Press', words: { 'Push-Ups': 'Push-Up', 'Knee Push-Ups': 'Push-Up', 'Incline Push-Ups': 'Push-Up', 'Decline Push-Ups': 'Push-Up' },
    ladder: ['Wall Push-Ups', 'Incline Push-Ups', 'Knee Push-Ups', 'Knee Push-Ups: Pause at the bottom', 'Push-Ups', 'Push-Ups: Pause at the bottom', 'Decline Push-Ups: Feet on a low step', 'Decline Push-Ups: Feet on a chair', 'Decline Push-Ups: Feet on a chair, pause at the bottom', 'Archer Push-Ups'],
    from: { beginner: [2, 1], novice: [4, 2], intermediate: [6, 4], advanced: [7, 6] }, trains: { whole: 'chest', half: ['front delts', 'triceps'] },
    names: { gym: ['Dumbbell Bench Press', 'Chest Press Machine'], home: ['Dumbbell Bench Press', 'Push-Ups'], dumbbell: ['Dumbbell Floor Press', 'Push-Ups'], body: ['Push-Ups', 'Deficit Push-Ups'] },
    lead: { gym: ['Barbell Bench Press'], home: ['Barbell Bench Press', 'Dumbbell Bench Press'] },
    supported: ['Chest Press Machine', 'Dumbbell Bench Press', 'Dumbbell Floor Press', 'Incline Push-Ups'],
    sore: { shoulders: ['Neutral-Grip Dumbbell Press', 'Dumbbell Floor Press', 'Kettlebell Floor Press'] },
    orElse: ['Neutral-Grip Dumbbell Press', 'Dumbbell Floor Press', 'Incline Push-Ups', 'Push-Ups (Fists)', 'Incline Push-Ups (Fists)', 'Incline Dumbbell Press', 'Knee Push-Ups', 'Wall Push-Ups', 'Cushion Chest Squeeze'] },
  INCLINE: { word: 'Incline Press', words: { 'Incline Push-Ups': 'Push-Up', 'Knee Push-Ups': 'Push-Up', 'Push-Ups': 'Push-Up', 'Wide Push-Ups': 'Push-Up', 'Deficit Push-Ups': 'Push-Up', 'Decline Push-Ups': 'Push-Up' },
    ladder: ['Wall Push-Ups', 'Incline Push-Ups', 'Knee Push-Ups', 'Knee Push-Ups: Pause at the bottom', 'Wide Push-Ups', 'Wide Push-Ups: Pause at the bottom', 'Deficit Push-Ups', 'Deficit Push-Ups: Hands higher, deeper', 'Deficit Push-Ups: Pause at the bottom', 'Archer Push-Ups'],
    from: { beginner: [2, 1], novice: [4, 2], intermediate: [6, 4], advanced: [7, 6] }, trains: { whole: 'chest', half: ['front delts', 'triceps'] },
    names: { gym: ['Incline Dumbbell Press', 'Incline Machine Press', 'Incline Barbell Bench Press'], home: ['Incline Dumbbell Press', 'Decline Push-Ups'], dumbbell: ['Decline Push-Ups', 'Push-Ups'], body: ['Decline Push-Ups', 'Wide Push-Ups'] },
    supported: ['Incline Dumbbell Press', 'Incline Machine Press', 'Incline Push-Ups'],
    ladderWith: [{ kit: 'suspension straps', steps: ['Wall Push-Ups', 'Incline Push-Ups', 'Suspension Chest Press: Stand nearly upright', 'Suspension Chest Press: Feet further back', 'Suspension Chest Press: Body close to level', 'Suspension Chest Press: Body close to level, pause at the bottom', 'Archer Push-Ups'],
      from: { beginner: [1, 1], novice: [2, 2], intermediate: [3, 2], advanced: [4, 3] } }],
    orElse: ['Push-Ups', 'Knee Push-Ups', 'Incline Push-Ups', 'Neutral-Grip Dumbbell Press', 'Dumbbell Floor Press', 'Incline Push-Ups (Fists)', 'Chest Press Machine', 'Wall Push-Ups', 'Cushion Chest Squeeze'] },
  'V-PRESS': { word: 'Overhead', trains: { whole: 'front delts', half: ['side delts', 'triceps'] },
    names: { gym: ['Dumbbell Shoulder Press', 'Shoulder Press Machine'], home: ['Dumbbell Shoulder Press'], dumbbell: ['Dumbbell Shoulder Press'], body: ['Pike Push-Ups'] },
    supported: ['Shoulder Press Machine', 'Dumbbell Shoulder Press'],
    orElse: ['Half-Kneeling Single-Arm Dumbbell Press', 'Single-Arm Kettlebell Press', 'Pike Push-Ups (Hands Raised)', 'Landmine Press', 'Band Shoulder Press'],
    ladder: ['Pike Push-Ups (Hands Raised)', 'Pike Push-Ups (Hands Raised): Hands one step lower', 'Pike Push-Ups', 'Pike Push-Ups: Feet on a low step', 'Pike Push-Ups: Feet on a chair'],
    from: { beginner: [0, 0], novice: [1, 0], intermediate: [2, 1], advanced: [2, 2] },
    // (Nothing to press overhead and not yet able to: another push-up, so no day goes without a press.)
    standIn: ['H-PRESS'] },
  'ONE-ARM PRESS': { word: 'One-Arm Press', trains: { whole: 'front delts', half: ['side delts', 'triceps', 'trunk'] },
    names: all('Half-Kneeling Single-Arm Dumbbell Press'), orElse: ['Landmine Press', 'Pike Push-Ups (Hands Raised)', 'Pike Push-Ups'], standIn: ['H-PRESS'] },
  ROW: { word: 'Row', trains: { whole: 'back', half: ['biceps', 'rear delts'] },
    names: { gym: ['Chest-Supported Row', 'Seated Cable Row', 'Seated Machine Row'], home: ['Dumbbell Rows', 'Chest-Supported Row'], dumbbell: ['Bent-Over Dumbbell Row', 'Single-Arm Kettlebell Row'], body: ['Suspension Row', 'Table Row', 'Towel Row'] },
    lead: { gym: ['T-Bar Rows'] },
    paired: ['Seated Cable Row', 'Chest-Supported Row', 'Dumbbell Rows'],
    supported: ['Chest-Supported Row', 'Dumbbell Rows', 'Seated Machine Row', 'Chair-Supported Row'],
    ladder: ['Table Row: Knees bent, feet flat', 'Table Row: One leg straight', 'Table Row: Both legs straight', 'Table Row: Feet raised on a chair', 'Table Row: Feet raised, pause at the top'],
    from: { beginner: [0, 0], novice: [1, 0], intermediate: [2, 1], advanced: [2, 2] },
    ladderWith: [{ kit: 'suspension straps', steps: ['Suspension Row: Stand nearly upright', 'Suspension Row: Body at halfway', 'Suspension Row: Body close to level', 'Suspension Row: Feet raised on a chair', 'Suspension Single-Arm Row: Body at halfway', 'Suspension Single-Arm Row: Body close to level'],
      from: { beginner: [0, 0], novice: [1, 0], intermediate: [2, 1], advanced: [3, 2] } }],
    orElse: ['Dumbbell Rows', 'Chair-Supported Row', 'Single-Arm Cable Row', 'Suspension Row', 'Band Row', 'Table Row', 'Towel Row'],
    // (Nothing left to row with: what is left for the back of the shoulders, so no week goes without a pull.)
    standIn: ['REAR DELT'] },
  'V-PULL': { word: 'Pulldown', words: { 'Pull-Ups': 'Pull-Up', 'Chin-Ups': 'Chin-Up', 'Pull-Up Negatives': 'Pull-Up', 'Pull-Ups (Assisted)': 'Pull-Up', 'Dumbbell Pullover': 'Pullover', 'Band-Assisted Pull-Up': 'Pull-Up' }, trains: { whole: 'back', half: ['biceps'] },
    names: { gym: ['Lat Pulldown', 'Close-Grip Lat Pulldown'], home: ['Band-Assisted Pull-Up', 'Band Lat Pulldown', 'Dumbbell Pullover', 'Kneeling Band Lat Pulldown'], dumbbell: ['Band-Assisted Pull-Up', 'Band Lat Pulldown', 'Kneeling Band Lat Pulldown'], body: ['Pull-Ups', 'Chin-Ups', 'Band-Assisted Pull-Up', 'Pull-Up Negatives'] },
    lead: { gym: ['Pull-Ups'], home: ['Pull-Ups'], dumbbell: ['Pull-Ups'] },
    orElse: ['Pull-Ups (Assisted)', 'Kneeling Band Lat Pulldown', 'Dumbbell Pullover'],
    standIn: ['ROW'] },
  'LAT-ISO': { word: 'Lats', trains: { whole: 'back' }, names: { gym: ['Straight-Arm Pulldown', 'Single-Arm Cable Row'], home: ['Dumbbell Pullover'], dumbbell: ['Band Straight-Arm Pulldown'], body: [] }, orElse: ['Band Straight-Arm Pulldown'] },
  'CHEST-ISO': { word: 'Chest Fly', equals: true, trains: { whole: 'chest' }, names: { gym: ['Cable Flyes', 'Pec Deck Machine'], home: ['Dumbbell Flyes'], dumbbell: [], body: [] },
    supported: ['Pec Deck Machine'],
    // No fly without a bench or a cable: a wide or raised push-up is the nearest thing.
    orElse: ['Wide Push-Ups', 'Knee Push-Ups', 'Incline Push-Ups'] },
  'SIDE DELT': { word: 'Side Delts', equals: true, trains: { whole: 'side delts' },
    names: { gym: ['Lateral Raises', 'Cable Lateral Raises', 'Machine Lateral Raise'], home: ['Lateral Raises', 'Band Lateral Raise'], dumbbell: ['Lateral Raises', 'Band Lateral Raise'], body: [] } },
  'REAR DELT': { word: 'Rear Delts', equals: true, trains: { whole: 'rear delts' },
    names: { gym: ['Reverse Pec Deck', 'Face Pulls', 'Cable Rear Delt Fly'], home: ['Rear Delt Flyes'], dumbbell: ['Rear Delt Flyes'], body: ['Suspension Face Pull', 'Suspension Y Raise', 'Prone Y-T Raises'] },
    orElse: ['Rear Delt Flyes', 'Suspension Face Pull', 'Band Pull-Aparts'] },
  BICEPS: { word: 'Biceps', equals: true, trains: { whole: 'biceps' },
    names: { gym: ['Incline Dumbbell Curls', 'Cable Curls', 'Preacher Curl (EZ bar)', 'Hammer Curls'], home: ['Dumbbell Curls', 'Hammer Curls', 'Band Curl'], dumbbell: ['Dumbbell Curls', 'Hammer Curls'], body: ['Backpack Curl'] },
    orElse: ['Cable Curls', 'Kettlebell Curl', 'Suspension Biceps Curl', 'Band Curl'], last: ['Towel Curl Hold'] },
  TRICEPS: { word: 'Triceps', equals: true, trains: { whole: 'triceps' },
    names: { gym: ['Rope Tricep Pushdown', 'Overhead Tricep Extension', 'Skull Crushers'], home: ['Lying Dumbbell Tricep Extension', 'Overhead Tricep Extension', 'Band Tricep Pushdown'], dumbbell: ['Overhead Tricep Extension', 'Band Tricep Pushdown'], body: ['Chair Dips', 'Close-Grip Push-Ups'] },
    ladder: ['Chair Dips: Knees bent', 'Chair Dips: Legs straight', 'Chair Dips: Heels on a chair', 'Close-Grip Push-Ups', 'Close-Grip Push-Ups: Feet on a low step'],
    from: { beginner: [0, 0], novice: [0, 0], intermediate: [1, 0], advanced: [2, 1] },
    ladderWith: [{ kit: 'suspension straps', steps: ['Chair Dips: Knees bent', 'Suspension Triceps Extension: Stand nearly upright', 'Suspension Triceps Extension: Feet further back', 'Suspension Triceps Extension: Body close to level', 'Close-Grip Push-Ups: Feet on a low step'],
      from: { beginner: [0, 0], novice: [1, 1], intermediate: [1, 1], advanced: [2, 1] } }],
    orElse: ['Rope Tricep Pushdown', 'Band Tricep Pushdown'], last: ['Dumbbell Tricep Kickback'] },
  CALF: { word: 'Calves', trains: { whole: 'calves' },
    names: { gym: ['Standing Calf Raise Machine', 'Seated Calf Raises'], home: ['Single-Leg Dumbbell Calf Raise'], dumbbell: ['Single-Leg Dumbbell Calf Raise'], body: ['Single-Leg Calf Raise (Bodyweight)', 'Calf Raises (Bodyweight)'] },
    ladder: ['Calf Raises (Bodyweight)', 'Single-Leg Calf Raise (Bodyweight)', 'Single-Leg Calf Raise (Bodyweight): Heel off a step', 'Single-Leg Calf Raise (Bodyweight): Heel off a step, hold 2 s at the top'],
    from: { beginner: [0, 0], novice: [0, 0], intermediate: [1, 1], advanced: [1, 1] },
    supported: ['Leg Press Calf Raise', 'Seated Calf Raises'], orElse: ['Calf Raises (Bodyweight)'] },
  TRUNK: { word: 'Trunk', trains: { whole: 'trunk' },
    names: { gym: ['Cable Crunch', 'Hanging Leg Raises', 'Reverse Crunch'], home: ['Dead Bug', 'Side Plank', 'Reverse Crunch', 'Suspension Knee Tuck', 'Suspension Kneeling Rollout'], dumbbell: ['Dead Bug', 'Side Plank', 'Reverse Crunch', 'Suspension Knee Tuck', 'Suspension Kneeling Rollout'], body: ['Dead Bug', 'Side Plank', 'Reverse Crunch', 'Bicycle Crunch', 'Suspension Knee Tuck', 'Suspension Kneeling Rollout'] },
    supported: ['Dead Bug', 'Side Plank'], sore: { lower_back: ['Marching Glute Bridge'] }, orElse: ['Dead Bug', 'Side Plank', 'Bird Dog'] },
  'ANTI-ROTATION': { word: 'Anti-Rotation', trains: { whole: 'trunk' },
    names: { gym: ['Pallof Press', 'Side Plank'], home: ['Pallof Press', 'Side Plank'], dumbbell: ['Pallof Press', 'Side Plank'], body: ['Side Plank', 'Plank Shoulder Taps'] },
    orElse: ['Side Plank', 'Bird Dog'] },
  // A fast twist, light: never the slot for resisting one.
  ROTATION: { word: 'Rotational Power', trains: { whole: 'trunk' }, names: { gym: ['Landmine Rotation'], home: ['Dumbbell Woodchop'], dumbbell: ['Dumbbell Woodchop'], body: [] }, orElse: ['Cable Woodchops', 'Band Woodchop'] },
  // The groin, with the back of the thigh, is where a running field sport is hurt most (CSCS: footballers are given adductor work).
  ADDUCTOR: { word: 'Groin', trains: {}, names: { gym: ['Hip Adduction Machine', 'Copenhagen Plank'], home: ['Copenhagen Plank'], dumbbell: ['Copenhagen Plank'], body: ['Copenhagen Plank'] } },
  POWER: { word: 'Power', trains: {}, names: { ...all('Medicine Ball Slams'), home: ['Medicine Ball Slams', 'Kettlebell Swings'], dumbbell: ['Medicine Ball Slams', 'Kettlebell Swings'] }, standIn: ['ROTATION'] },
  JUMP: { word: 'Jump', trains: {}, names: { gym: ['Box Jumps', 'Broad Jumps'], home: ['Broad Jumps'], dumbbell: ['Broad Jumps'], body: ['Broad Jumps'] } },
  CARRY: { word: 'Carry', trains: { half: ['trunk'] },
    names: { gym: ['Suitcase Carry'], home: ['Suitcase Carry'], dumbbell: ['Suitcase Carry'], body: ['Loaded Backpack Walk'] }, standIn: ['ANTI-ROTATION'] },
  BALANCE: { word: 'Balance', trains: {}, names: all('Single-Leg Balance Hold') },
}

/** ALLOWED, AND NOT THE KIND ONE: for a sore joint these are used only where the slot has nothing else. A deep upright machine for a knee; long-lever and gripping work, and a weight hung off the arms, for an elbow; the arms taken over and behind for a shoulder. */
export const UNKIND: Readonly<Record<string, readonly string[]>> = {
  knees: ['Hack Squat'], elbows: ['Dumbbell Flyes', 'Dumbbell Pullover', 'Shadow Boxing', 'Skull Crushers', 'Dumbbell Bench Press'], shoulders: ['Band Dislocates', 'Incline Dumbbell Curls', 'Front Squat'],
}
/** Not for somebody who does the real one. */
export const EASIER_PUSH_UPS: ReadonlySet<string> = new Set(['Wall Push-Ups', 'Incline Push-Ups', 'Knee Push-Ups'])
/** Done a side at a time: the reps are for each side and the clock counts both. */
export const EACH_SIDE: ReadonlySet<string> = new Set([
  'Bulgarian Split Squats', 'Walking Lunges', 'Step-Ups', 'Dumbbell Reverse Lunge', 'Reverse Lunge (Bodyweight)', 'Split Squat (Bodyweight)', 'Low Box Step-Up',
  'Single-Leg Dumbbell RDL', 'Single-Leg RDL (Bodyweight)', 'Single-Leg Glute Bridge', 'Multi-Hip Machine', 'Dumbbell Rows', 'Single-Arm Kettlebell Row', 'Single-Arm Cable Row',
  'Half-Kneeling Single-Arm Dumbbell Press', 'Landmine Press', 'Landmine Rotation', 'Pallof Press', 'Cable Woodchops', 'Dumbbell Woodchop', 'Cable Lateral Raises', 'Bird Dog', 'Side Plank',
  'Single-Leg Dumbbell Calf Raise', 'Single-Leg Calf Raise (Bodyweight)', 'Suitcase Carry', 'Single-Leg Balance Hold', 'Copenhagen Plank',
  'Goblet Split Squat', 'Goblet Reverse Lunge', 'Front-Foot-Elevated Split Squat', 'Dumbbell B-Stance Romanian Deadlift', 'Chair-Supported Row', 'Kettlebell Floor Press', 'Single-Arm Kettlebell Press', 'Band Woodchop',
  'Single-Leg Hamstring Bridge', 'Marching Glute Bridge', 'Split Squat Hold', 'Towel Curl Hold', 'Suspension Single-Arm Row', 'Suspension Assisted Single-Leg Squat', 'Suspension Assisted Reverse Lunge', 'Suspension Split Squat', 'Suspension Assisted Lateral Lunge',
])

/**
 * WHAT A PULL-UP ASKS. `needs`: the one-rep lift, over body weight, that makes it worth doing (six with two left); under it the next name is
 * used. `perRep`: what one more rep asks, so nobody is given more reps than their own strength says (CSCS: the whole body, a thirtieth of it a
 * rep). Push-ups are not asked: a press off a bench says little about them, a woman's least of all, so they climb a ladder (Slot.ladder).
 */
export const BODY_MOVES: Readonly<Record<string, { lift: 'pull'; needs: number; reps: number; perRep: number }>> = {
  'Pull-Ups': { lift: 'pull', needs: 1.27, reps: 6, perRep: 1 / 30 }, 'Chin-Ups': { lift: 'pull', needs: 1.24, reps: 6, perRep: 1 / 30 },
}

/** Kit an UNASKED home or dumbbell-only answer does not prove: used only once the person has said what they have. */
export const MUST_BE_TICKED: ReadonlySet<string> = new Set(['barbell', 'squat rack', 'trap bar', 'EZ bar', 'pull-up bar', 'dip bars', 'medicine ball', 'weighted backpack', 'kettlebell', 'plyo box', 'ab wheel'])

// ---------------------------------------------------------------------------------------------------------------- doses

export type Level = 'beginner' | 'novice' | 'intermediate' | 'advanced'
export type Goal = 'hypertrophy' | 'fat_loss' | 'functional' | 'conditioning'

/** Working sets by goal, level and window: one digit each for tier 1, tier 2, tier 3. The beginner's row is also a novice's from 60, and anyone's from 60 in 20-30 minutes. */
export const SETS: Record<Goal, Record<Level, Record<SessionDuration, string>>> = {
  hypertrophy: {
    beginner:     { '20-30': '322', '30-45': '333', '45-60': '333', '60-90': '333', '90+': '333' },
    novice:       { '20-30': '332', '30-45': '333', '45-60': '333', '60-90': '433', '90+': '443' },
    intermediate: { '20-30': '332', '30-45': '333', '45-60': '333', '60-90': '433', '90+': '443' },
    advanced:     { '20-30': '332', '30-45': '433', '45-60': '433', '60-90': '433', '90+': '544' },
  },
  fat_loss: {
    beginner:     { '20-30': '322', '30-45': '333', '45-60': '333', '60-90': '333', '90+': '333' },
    novice:       { '20-30': '332', '30-45': '333', '45-60': '333', '60-90': '433', '90+': '443' },
    intermediate: { '20-30': '332', '30-45': '333', '45-60': '333', '60-90': '433', '90+': '443' },
    advanced:     { '20-30': '332', '30-45': '333', '45-60': '433', '60-90': '433', '90+': '543' },
  },
  functional: {
    beginner:     { '20-30': '322', '30-45': '333', '45-60': '333', '60-90': '333', '90+': '333' },
    novice:       { '20-30': '332', '30-45': '333', '45-60': '333', '60-90': '333', '90+': '443' },
    intermediate: { '20-30': '332', '30-45': '333', '45-60': '333', '60-90': '433', '90+': '443' },
    advanced:     { '20-30': '332', '30-45': '333', '45-60': '433', '60-90': '433', '90+': '443' },
  },
  conditioning: {
    beginner:     { '20-30': '322', '30-45': '333', '45-60': '333', '60-90': '333', '90+': '333' },
    novice:       { '20-30': '332', '30-45': '333', '45-60': '333', '60-90': '433', '90+': '443' },
    intermediate: { '20-30': '332', '30-45': '333', '45-60': '433', '60-90': '433', '90+': '443' },
    advanced:     { '20-30': '332', '30-45': '333', '45-60': '433', '60-90': '433', '90+': '443' },
  },
}

/**
 * REPS, ONE RANGE A KIND OF LIFT, THE SAME IN EVERY BLOCK (2 Jan 2027, docs/plans/session-blueprints/blueprints.md): progress is read off the card as more reps and then more weight. Big lifts 8 to 12,
 * small ones 10 to 15, the light end of the shoulders and the calves 12 to 15, and a leg lift for a sore knee, back or hip 10 to 15. Three exceptions: a pull-up is 6 to 10 (past ten it is not heavy enough for a belt to be the answer), a beginner's first block is 10 to 12, and an
 * advanced athlete keeping strength for a sport or a conditioning goal leads with 4 to 6. (Five families of rows, each with its own numbers a block, down to sixes on a leg press and threes on a bench: gone.) */
export type RepRow = readonly [string, string, string, string]
const same = (x: string): RepRow => [x, x, x, x]
export const REPS = { learner: ['10-12', '8-12', '8-12', '8-12'] as RepRow, big: same('8-12'), sport: same('4-6'), /** The day's first lift in a functional style (a bar), and with dumbbells or in a hybrid one. */ strong: same('5-8'), firm: same('6-10'), pull: same('6-10'), small: same('10-15'), light: same('12-15'), soreLegs: same('10-15') }
export const DELTS: ReadonlySet<SlotId> = new Set<SlotId>(['SIDE DELT', 'REAR DELT'])
/** Their rows are REPS.light. */
export const LIGHT: ReadonlySet<SlotId> = new Set<SlotId>(['SIDE DELT', 'REAR DELT', 'CALF'])
/**
 * The body's own weight or a band: the load cannot go up, so the MOVE gets harder a block at a time (Slot.ladder; a band, a stronger one) and the reps
 * start again at the bottom of the same range. `past`: what is added to both ends for each block spent at the top of a ladder. (A pull-up keeps its
 * tier's reps: it is a heavy lift.)
 */
export const UNLOADED_REPS = { legs: '12-15', oneLeg: '8-12', press: '6-10', overhead: '6-10', row: '8-12', small: '8-12', band: '12-15', past: 2, most: 15 } as const
/** What makes a move with no ladder harder, in the words the card shows where a weight would be: from the third block. */
export const HARDER: Readonly<Record<string, string>> = {
  'Towel Row': 'Lean further back', 'Wall Sit': 'A deeper seat', 'Tempo Air Squat': 'Hold 2 s at the bottom', 'Low Box Step-Up': 'Higher step', 'Glute Bridge': 'Hold 2 s at the top', 'Box Squat (Bodyweight)': 'A lower seat',
  'Long-Lever Hamstring Bridge': 'Feet further away', 'Single-Leg Hamstring Bridge': 'Foot further away', 'Marching Glute Bridge': 'Hold each knee up for 2 s', 'Frog Pump': 'Hold 2 s at the top', 'Towel Curl Hold': 'Pull a little harder',
  'Suspension Face Pull': 'Feet further forward', 'Suspension Y Raise': 'Feet further forward', 'Suspension Biceps Curl': 'Feet further forward', 'Suspension Knee Tuck': 'Hold 2 s with the knees in', 'Suspension Kneeling Rollout': 'Reach further',
  'Side Plank': 'Top leg raised', 'Hanging Leg Raises': 'Legs straight, lower for 3 s', 'Reverse Nordic Curl': 'Lean further back',
}
export const BAND_HARDER = 'A stronger band than last block'
/** No set starts under this from 60, whatever the block says. */
export const REP_FLOOR_FROM_60 = 6

/** Reps left in the tank in blocks 1 to 4, for the lifts of more than one joint and then the small ones. It builds: the first block is learnt with more in hand. Two left is the most a lift of more than one joint is asked for, and one left is for the last set of a small one. */
type Left = readonly [string, string, string, string]
/** One left on the last set only: a hard set that costs the next one nothing. */
export const LAST_SET = '2, last set 1'
export const EFFORT: Record<'beginner' | 'older' | 'novice' | 'intermediate' | 'advanced' | 'peak' | 'performance', readonly [Left, Left]> = {
  beginner: [['2-3', '2', '2', '2'], ['2', '2', '2', '2']], older: [['3', '2-3', '2', '2-3'], ['2-3', '2', '2', '2']], novice: [['2-3', '2', '2', '2'], ['2', '2', LAST_SET, '2']],
  intermediate: [['2-3', '2', '2', '2'], ['2', LAST_SET, LAST_SET, LAST_SET]], advanced: [['2', '2', '2', '2'], [LAST_SET, LAST_SET, LAST_SET, LAST_SET]],
  /** Advanced, muscle gain, high recovery: the one person whose big lifts go past two left, and only in the third block. */
  peak: [['2', '2', '1-2', '2'], [LAST_SET, LAST_SET, LAST_SET, LAST_SET]],
  /** Functional and conditioning goals, from intermediate. */
  performance: [['2-3', '2-3', '2', '2'], ['2', '2', '2', '2']],
}
/** ...and the first block of a cut is one easier still. (A novice from 50 builds as an older one does.) */
export const EASIER_START: Readonly<Record<string, string>> = { '3': '3', '2-3': '3', '2': '2-3', '1-2': '2', [LAST_SET]: '2' }

/**
 * WHAT EACH LIFT IS WORTH AGAINST THE SAME PERSON'S BIG FIVE, as a multiple of the engine's own first price (load-prescription.ts
 * sheetPriceFactor). The engine prices a hip thrust as a Romanian deadlift (half a deadlift, so under the squat), every curl off one
 * figure, and a woman's small lifts off a bench press that is the weakest of her lifts; so lifts of one person disagreed. `m` and `f`
 * are for men and women, `start` a beginner's on top, `advanced` one on his own row (the table's bench outruns its row there, and nobody presses heavier dumbbells than they row), `back` the most for a sore lower back (a
 * hip thrust then stands at his squat, as the leg machines already do), `most` the kilos it is still
 * that lift at (past it the reps climb). Basis (CSCS): the published strength tables (kilos lifted once, same body
 * weight and level), read at a working set. Only the proportion is here: the testing week's discount, the kit's and his own limits, and every
 * hold still come after it, and nothing goes up for somebody with a health tick, a pregnancy, or a joint the lift works on his list.
 */
export const PRICES: Readonly<Record<string, { m: number; f: number; start?: number; novice?: number; advanced?: number; back?: number; most?: number }>> = {
  // About 1.3 of the squat. (A dumbbell on the hips is held there by the hands: a little under the bar.) A new lifter's squat is short of skill, not of hips.
  'Hip Thrust': { m: 1.8, f: 1.8, back: 1.4 }, 'Smith Machine Hip Thrust': { m: 1.8, f: 1.8, start: 1.2, back: 1.4 }, 'Machine Hip Thrust': { m: 1.8, f: 1.8, start: 1.3, back: 1.4, most: 100 }, 'Dumbbell Hip Thrust': { m: 1.5, f: 1.55, start: 1.2, back: 1.1, most: 40 },
  // A front squat is 80 to 85% of the back squat of the same block. A straight bar starts lower and further from the hips than a trap bar: 5 to 10% under it.
  'Kettlebell Deadlift': { m: 1.6, f: 1.5 }, 'Suitcase Carry': { m: 1.4, f: 1.3 },
  'Front Squat': { m: 1.02, f: 1.02 }, Deadlifts: { m: 0.93, f: 0.93 },
  // A bar for this is four fifths of the deadlift, a pair of dumbbells four fifths of that.
  'Romanian Deadlifts': { m: 1.12, f: 1.3, start: 1.15 }, 'Barbell Romanian Deadlift (RDL)': { m: 1.32, f: 1.4 },
  // Under twice the squat for a trained man; an untrained woman's first press is near one and a half times her body weight, once.
  'Leg Press': { m: 0.85, f: 1, start: 1.15, novice: 1.1 }, 'Hack Squat': { m: 0.95, f: 1 }, 'Goblet Squats': { m: 1.25, f: 1.3, back: 1, most: 40 }, 'Dumbbell Front Squat': { m: 1.3, f: 1.35 }, 'Step-Ups': { m: 1, f: 1, start: 0.7, novice: 0.7 },
  // 2 Jan 2027: the moves for a home with little. Heels up, a little under the goblet squat; one weight at the chest for one leg, about three quarters of the pair it stands in for;
  // with one leg doing most of it, two thirds of the pair a hinge on two takes; on the hips with no bench, just under the thrust off one.
  'Heels-Elevated Goblet Squat': { m: 1.25, f: 1.3, back: 1, most: 40 }, 'Goblet Split Squat': { m: 1.4, f: 1.5, most: 36 }, 'Goblet Reverse Lunge': { m: 1.4, f: 1.5, most: 36 }, 'Dumbbell Glute Bridge': { m: 1.3, f: 1.5, start: 1.2, back: 1.1, most: 40 },
  'Dumbbell B-Stance Romanian Deadlift': { m: 1.1, f: 1.25 }, 'Kettlebell Romanian Deadlift': { m: 1.3, f: 1.4 }, 'Dumbbell Deadlift': { m: 1.3, f: 1.4 },
  'Leg Extensions': { m: 1.3, f: 1.5 }, 'Seated Leg Curl': { m: 1.15, f: 1.5 }, 'Lying Leg Curl': { m: 1.05, f: 1.35 }, 'Hip Abduction Machine': { m: 1, f: 1.5 },
  // (3 Jan 2027: a calf lifts the body on one leg all day; every calf machine opened a fifth or more under what was done on it.)
  'Standing Calf Raise Machine': { m: 1.3, f: 1.55 }, 'Seated Calf Raises': { m: 1.3, f: 1.55 }, 'Leg Press Calf Raise': { m: 1.35, f: 1.85 }, 'Single-Leg Dumbbell Calf Raise': { m: 1.4, f: 1.4 },
  // The engine's table has the bench a tenth under the published one and the pulls on it, so a person rowed more than they pressed. Then incline a tenth under flat, and overhead a little under that.
  'Barbell Bench Press': { m: 1.1, f: 1.1 }, 'Dumbbell Bench Press': { m: 1.1, f: 1.1, advanced: 0.88 }, 'Dumbbell Floor Press': { m: 1.05, f: 1.05, advanced: 0.88 }, 'Chest Press Machine': { m: 1.15, f: 1.2 },
  'Incline Dumbbell Press': { m: 1, f: 1 }, 'Incline Machine Press': { m: 1, f: 1.05 }, 'Incline Barbell Bench Press': { m: 1.1, f: 1.1 }, 'Dumbbell Shoulder Press': { m: 1.2, f: 1.25 }, 'Shoulder Press Machine': { m: 1.15, f: 1.3 },
  'Half-Kneeling Single-Arm Dumbbell Press': { m: 1.1, f: 1.1 }, 'Overhead Press': { m: 1.05, f: 1.1 }, 'Arnold Press': { m: 1.05, f: 1.1 },
  // A pull on a pin is about the bench for a man and well over it for a woman; a pair of dumbbells rowed is near the bench bar.
  'Lat Pulldown': { m: 1.15, f: 1.2 }, 'Close-Grip Lat Pulldown': { m: 1.15, f: 1.2 }, 'Seated Cable Row': { m: 1.05, f: 1.2 }, 'Seated Machine Row': { m: 1.05, f: 1.2 }, 'Chest-Supported Row': { m: 1, f: 1.05 },
  'Pec Deck Machine': { m: 1.3, f: 1.6 }, 'Cable Flyes': { m: 1, f: 1.3 }, 'Dumbbell Flyes': { m: 1, f: 1.2 }, 'Straight-Arm Pulldown': { m: 1.35, f: 1.4 },
  'Lateral Raises': { m: 1.05, f: 1.05 }, 'Cable Lateral Raises': { m: 1.05, f: 1.2 }, 'Machine Lateral Raise': { m: 1.4, f: 1.6 },
  'Rear Delt Flyes': { m: 1.05, f: 1.05 }, 'Cable Rear Delt Fly': { m: 0.95, f: 1.2 }, 'Face Pulls': { m: 1.5, f: 2 }, 'Reverse Pec Deck': { m: 1.6, f: 2 },
  // A hammer curl is the strongest, seated on an incline the weakest; the pair together is about the EZ bar. (2 Jan 2027: a dumbbell is about a quarter of the bench for
  // one lift, for a woman as for a man; hers stood at a third and opened half as heavy again as she could do.)
  'Hammer Curls': { m: 1.4, f: 1.45 }, 'Dumbbell Curls': { m: 1.35, f: 1.4 }, 'Incline Dumbbell Curls': { m: 1.2, f: 1.25 }, 'Cable Curls': { m: 1.15, f: 1.3 }, 'Preacher Curl (EZ bar)': { m: 1.05, f: 1.25 },
  // Trunk work on a pin or in the hands is priced off body weight, and very light.
  'Cable Crunch': { m: 1.5, f: 1.7 },
  // ...and a twist for speed is light: about half of what could be turned slowly.
  'Dumbbell Woodchop': { m: 0.7, f: 0.9 }, 'Cable Woodchops': { m: 0.6, f: 0.7 }, 'Landmine Rotation': { m: 0.5, f: 0.5 },
  'Rope Tricep Pushdown': { m: 1, f: 1.35 }, 'Overhead Tricep Extension': { m: 1.25, f: 1.35 }, 'Lying Dumbbell Tricep Extension': { m: 1.1, f: 1.4 }, 'Skull Crushers': { m: 1, f: 1.25 },
}
/**
 * A PIN OR A MACHINE ASKS NO SKILL, so somebody new to lifting is far nearer a trained person on one than under a bar, and the table's beginner row
 * is a bar's. On top of PRICES, for a two-handed lift on a pin. Basis (CSCS): an untrained woman of 20 to 30 presses about 1.4 times her body weight on a
 * leg press, once (the fitness-test norms, on an upright machine; a man 1.9), a sloped sled moves about a fifth more, and she adds about a third in four months; the climb reaches this figure only in the last block. From 60 half of it.
 */
export const ON_A_PIN = { beginner: { m: 1.2, f: 1.5 }, novice: { m: 1.05, f: 1.12 } } as const
/**
 * HOW THE UNLOGGED WEIGHTS CLIMB (blueprint-load.ts): from the testing week's discount to a tenth over the estimate in the last loading week, quicker
 * at first, because the discount is caution and not weakness. `held` and `joint`: for somebody the app
 * may not push (a health tick, a pregnancy, an injury in their own words) a fifth over their first weight is the most the plan climbs unlogged, and a tenth on a
 * lift that works a joint on the list; never past the estimate either way.
 */
export const CLIMB = { top: 1.1, held: 1.2, joint: 1.1, curve: 0.6 } as const
/** The owner, 1 Jan 2027, "Close half the gap each block": an advanced lifter with nothing logged closes this much of what is left to his own price at each new block. */
export const ADVANCED_GAP = 0.5
/** No lift goes up by more than a tenth in a week, where its real step allows less. */
export const WEEKLY_MOST = 0.1
/** How far past its price a small lift's next real weight may stand: at once, and after a block at the same weight. */
export const NEXT_STEP = { soon: 1.2, later: 1.35 } as const
/**
 * ONE PERSON, ONE STRENGTH: what the second lift stands at against the first in any one week, both read as a one-rep lift and both hands counted
 * (test:session-blueprints holds every plan to it, a real weight step either way). PRICES is what makes it true; this is how it is checked. Basis: the
 * same published tables, widened by what people really differ by.
 */
export const RELATED: readonly { of: readonly string[]; lift: readonly string[]; low: number; high: number; why: string }[] = [
  { of: ['Barbell Squats'], lift: ['Hip Thrust', 'Smith Machine Hip Thrust', 'Machine Hip Thrust'], low: 1.1, high: 1.7, why: 'the hips move more in a thrust than a squat, never less' },
  { of: ['Barbell Squats'], lift: ['Romanian Deadlifts'], low: 0.65, high: 1.1, why: 'a pair of dumbbells, held by the grip' },
  { of: ['Barbell Squats'], lift: ['Leg Press'], low: 1.5, high: 2.5, why: 'seated, a short range, nothing to balance' },
  { of: ['Barbell Squats'], lift: ['Front Squat'], low: 0.75, high: 0.88, why: 'the upper back gives out first: never above the back squat' },
  { of: ['Trap Bar Deadlift'], lift: ['Deadlifts'], low: 0.9, high: 0.96, why: 'the trap bar sits closer and starts higher' },
  { of: ['Deadlifts', 'Trap Bar Deadlift'], lift: ['Barbell Romanian Deadlift (RDL)'], low: 0.66, high: 0.86, why: 'the same bar with straighter legs and no push off the floor' },
  { of: ['Barbell Bench Press'], lift: ['Dumbbell Bench Press', 'Incline Dumbbell Press', 'Chest Press Machine'], low: 0.7, high: 1.15, why: 'each arm steadies its own; a machine steadies itself' },
  { of: ['Barbell Bench Press', 'Chest Press Machine'], lift: ['Chest-Supported Row', 'Seated Cable Row', 'Seated Machine Row'], low: 0.75, high: 1.35, why: 'press and row are near equal, a woman rows a little more' },
  { of: ['Incline Dumbbell Press'], lift: ['Dumbbell Shoulder Press'], low: 0.65, high: 1, why: 'overhead sits just under incline' },
  { of: ['Barbell Bench Press'], lift: ['Incline Barbell Bench Press'], low: 0.72, high: 0.88, why: 'four fifths of the flat press' },
  { of: ['Dumbbell Shoulder Press'], lift: ['Lateral Raises', 'Rear Delt Flyes'], low: 0.25, high: 0.52, why: 'one joint on a long arm: a third to a half of the press' },
  { of: ['Goblet Squats'], lift: ['Dumbbell Front Squat'], low: 0.95, high: 1.4, why: 'two at the shoulders are never lighter than one at the chest' },
  { of: ['Preacher Curl (EZ bar)', 'Cable Curls'], lift: ['Hammer Curls', 'Incline Dumbbell Curls', 'Dumbbell Curls'], low: 0.7, high: 1.45, why: 'the pair together is near the bar' },
  { of: ['Rope Tricep Pushdown', 'Skull Crushers'], lift: ['Preacher Curl (EZ bar)', 'Cable Curls'], low: 0.65, high: 1.25, why: 'front and back of the arm are close' },
]
/** Rest after each set, in seconds. `legs2` is a tier 2 leg lift, `upper2` a tier 2 press or pull. */
export const REST = {
  learnerShort: { t1: 90, legs2: 90, upper2: 75, t3: 45 },   // beginner under 45 minutes
  learner:      { t1: 120, legs2: 90, upper2: 90, t3: 60 }, // beginner or older with more
  quick:        { t1: 120, legs2: 90, upper2: 75, t3: 45 }, // 20-30
  short:        { t1: 150, legs2: 90, upper2: 90, t3: 45 }, // 30-45
  standard:     { t1: 150, legs2: 120, upper2: 90, t3: 60 }, // 45-60
  long:         { t1: 150, legs2: 120, upper2: 120, t3: 75 },// 60 and over
  /** A hinge after the squat, from 60 minutes. */
  hinge: 150,
  /** REST FOLLOWS THE EFFORT OF THE EXERCISE IT IS AFTER: nothing in the hands, or a band, is never two minutes' work (a pull-up is a heavy lift and is not read here). */
  unloadedLegs: 75, unloaded: 60,
  curl: 75, carry: 30, balance: 30, power: 60, delts: 45,
  /** After each half of a pair: never under a minute, so the lift just done has had two or more by its next set. A press with a pull takes `bigPair` from 45 minutes, and gives it up before the pair gives up a set. */
  pair: 60, bigPair: 75, /** Under 30 minutes: the other half of the pair is most of the rest. */ quickPair: 45,
} as const

/** Seconds a set for timed moves, longer each block (a carry also takes more weight). */
export const HOLD = { carry: [30, 35, 40, 40], carryOlder: [20, 25, 30, 30], balance: [20, 25, 30, 30], trunk: [30, 35, 40, 45], wall: [30, 35, 40, 45], balanceSets: 2, carrySets: 2 } as const

// -------------------------------------------------------------------------------------------------------- the clock

/** `aim` is the most the plan may fill; `places` the most exercises, `pairs3` one more when the day holds three pairs. */
export const WINDOWS: Record<SessionDuration, { min: number; aim: number; places: number; pairs3: number; warmup: number }> = {
  '20-30': { min: 20, aim: 29, places: 5, pairs3: 5, warmup: 4 },
  '30-45': { min: 30, aim: 42, places: 6, pairs3: 6, warmup: 5 },
  '45-60': { min: 45, aim: 57, places: 7, pairs3: 8, warmup: 6 },
  '60-90': { min: 60, aim: 87, places: 8, pairs3: 9, warmup: 6 },
  '90+':   { min: 90, aim: 117, places: 9, pairs3: 9, warmup: 7 },
}
export const MOST_PLACES_LEARNER = 7
export const MOST_PLACES_FIGHTER = 6
/** 3.5 s a rep at the top of the range, both sides counted; setup; 50 s a build-up set with its rest. */
export const CLOCK = { perRep: 3.5, setupBig: 50, setupSmall: 30, buildUp: 50, olderWarmup: 7, /** A pregnant warm-up's pelvic floor work. */ pelvicFloor: 2.5 } as const

// ------------------------------------------------------------------------------------------------------------ day types

export interface Place {
  slot: SlotId
  tier: 1 | 2 | 3
  /** Of several tier 1 places on a day, the first that applies is the lead and the others are not used. Essential: survives every cut. */
  must?: true
  /** Same letter on one day = done as a pair. */
  pair?: 'A' | 'B' | 'C'
  /** An exact count in place of the tier's; 'lead' = as many as tier 1. */
  sets?: number | 'lead'
  /** One more set than its tier: for muscle gain from novice and 45 minutes up; or for the advanced and the high-recovery from 60. */
  more?: 'muscle' | 'recovery'
  /** Sets from the third block, where the day's other work is at its hardest. */
  late?: number
  /** Keep the week's name for this slot (a beginner's row, a practice squat), and the same one every block, instead of moving down the list. */
  same?: true
  /** Start the list at this name when it is allowed. */
  start?: string
  /** Reps left, when the place is meant to be easy. */
  easy?: string
  /** A learner takes the next name on the list here, where practice is not the point (a second trunk drill, a second leg curl). */
  vary?: true
  /** Which place on the day type this is, where the person's own week had to change it. */
  key?: string
  /** The slot it was written for, then. */
  was?: SlotId
  only?: { goals?: readonly Goal[]; levels?: readonly Level[]; windows?: readonly SessionDuration[]; notWindows?: readonly SessionDuration[]; styles?: readonly TrainingStyle[]; kits?: readonly Kit[]; /** The week also holds a Push day. */ push?: boolean; /** The day's lead lift is this slot. */ lead?: SlotId; /** A two-day week, or a longer one. */ days?: 'two' | 'more'; /** The hard sport is run on a field or a court. */ field?: boolean }
}

const E = { must: true } as const
const UP: readonly Level[] = ['intermediate', 'advanced']
const BUILD: readonly Goal[] = ['hypertrophy']
const SHORT: readonly SessionDuration[] = ['20-30'], BRIEF: readonly SessionDuration[] = ['20-30', '30-45']
const ROOM: readonly SessionDuration[] = ['45-60', '60-90', '90+']
const LONG: readonly SessionDuration[] = ['60-90', '90+']
const CUT: readonly Goal[] = ['fat_loss']
const TRAIN: readonly Goal[] = ['fat_loss', 'functional', 'conditioning']
const NOT_CUT: readonly Goal[] = ['hypertrophy', 'functional', 'conditioning']
const EVERYDAY: readonly Goal[] = ['functional', 'conditioning']
/** What a style asks for. Athletic: a jump, a carry, work on one leg and across the body. Bodybuilding: more small lifts and more angles. */
const ATHLETIC: readonly TrainingStyle[] = ['hybrid', 'functional', 'combat']
const PHYSIQUE: readonly TrainingStyle[] = ['bodybuilding'], NOT_PHYSIQUE: readonly TrainingStyle[] = ['hybrid', 'functional', 'combat'], FAST: readonly TrainingStyle[] = ['functional', 'combat']
/** A dumbbell-only kit has no bench, so no loaded hip thrust: a squat held at the shoulders leads that day, and the bridge is small work. */
const THRUSTS: readonly Kit[] = ['gym', 'home', 'body']
const NO_BENCH: readonly Kit[] = ['dumbbell']
/** Their pulldown is a band, so the day after the hinge pulls a dumbbell row, and the band goes beside the light press. */
const NO_PIN: readonly Kit[] = ['home', 'dumbbell']
const p = (slot: SlotId, tier: 1 | 2 | 3, over: Partial<Place> = {}): Place => ({ slot, tier, ...over })

export type DayTypeId =
  | 'A learner' | 'B learner' | 'C learner' | 'A older' | 'B older' | 'C older' | 'A build' | 'B build' | 'C build' | 'A perform' | 'B perform' | 'C perform'
  | 'A2 learner' | 'A2 older' | 'A2 build' | 'A2 perform' | 'Upper A' | 'Upper B' | 'Lower A' | 'Lower B' | 'Upper A perform' | 'Upper B perform' | 'Lower A perform' | 'Lower B perform'
  | 'A body' | 'B body' | 'C body' | 'A2 body' | 'A circuit' | 'B circuit' | 'C circuit' | 'A2 circuit' | 'Run A' | 'Run B' | 'Run One' | 'Arms'
  | 'Push' | 'Push 2' | 'Pull' | 'Pull 2' | 'Hard Gym' | 'Upper and Power' | 'Easy Day' | 'Easy Aerobic' | 'Goal Cardio'

export interface DayType {
  title: string
  /** Named by its first lifts after the title (full-body days). */
  named?: true
  warmup: 'squat' | 'hinge' | 'glute' | 'push' | 'pull'
  legsLead?: true
  places: readonly Place[]
}

// (A function marked pure, so the build drops the whole sheet while the switch is off.)
const FULL_AND_MORE: Record<Exclude<DayTypeId, `A2 ${string}`>, DayType> = /* @__PURE__ */ (() => ({
  // --- full body, a beginner: the same few patterns, 18 sets at most. For muscle gain the small lifts take two sets, so chest, arms and calves fit under the 18
  'A learner': { title: 'Full Body A', named: true, warmup: 'squat', legsLead: true, places: [
    p('SQUAT', 1, E), p('H-PRESS', 2, E), p('ROW', 2, { ...E, same: true }),
    p('CURL', 3, { ...E, pair: 'B', only: { goals: TRAIN } }), p('SIDE DELT', 3, { pair: 'B', only: { goals: TRAIN } }), p('TRUNK', 3, { only: { goals: TRAIN, notWindows: SHORT } }),
    p('CURL', 3, { ...E, sets: 2, pair: 'B', only: { goals: BUILD } }), p('TRUNK', 3, { sets: 2, pair: 'B', only: { goals: BUILD } }), p('TRICEPS', 3, { sets: 2, pair: 'C', only: { goals: BUILD } }), p('CALF', 3, { sets: 2, pair: 'C', only: { goals: BUILD } }), p('CHEST-ISO', 3, { sets: 2, only: { goals: BUILD, days: 'two', kits: ['gym', 'home'] } })] },
  'B learner': { title: 'Full Body B', named: true, warmup: 'hinge', legsLead: true, places: [
    p('HINGE', 1, E), p('QUAD-2', 2, { ...E, only: { goals: BUILD, notWindows: SHORT } }), p('SINGLE-LEG', 2, { ...E, only: { goals: TRAIN, notWindows: SHORT } }),
    p('V-PULL', 2, E), p('V-PRESS', 2, E), p('SIDE DELT', 3, { sets: 2, only: { goals: BUILD } }), p('TRUNK', 3, { ...E, sets: 2, pair: 'B', vary: true, only: { goals: TRAIN } }), p('REAR DELT', 3, { sets: 2, pair: 'B', only: { goals: TRAIN } }), p('BICEPS', 3, { sets: 2, pair: 'B', only: { goals: BUILD } }),
    p('TRUNK', 3, { sets: 2, pair: 'B', start: 'Cable Crunch', only: { goals: BUILD, kits: ['gym'] } }), p('TRUNK', 3, { sets: 2, pair: 'B', vary: true, only: { goals: BUILD, kits: ['home', 'dumbbell', 'body'] } })] },
  'C learner': { title: 'Full Body C', named: true, warmup: 'glute', legsLead: true, places: [
    p('THRUST', 1, { ...E, only: { kits: THRUSTS } }), p('SINGLE-LEG', 1, { ...E, start: 'Dumbbell Reverse Lunge', only: { kits: NO_BENCH } }), p('INCLINE', 2, E), p('ROW', 2, { ...E, vary: true, only: { kits: ['gym', 'home', 'dumbbell'] } }), p('ROW', 2, { ...E, start: 'Towel Row', only: { kits: ['body'] } }),
    p('SQUAT', 2, { sets: 2, same: true, easy: '4', only: { goals: TRAIN, kits: THRUSTS } }), p('THRUST', 3, { sets: 2, only: { kits: NO_BENCH } }), p('CURL', 3, { ...E, only: { goals: TRAIN } }), p('CARRY', 3, { sets: HOLD.carrySets, only: { goals: TRAIN, styles: NOT_PHYSIQUE } }), p('BICEPS', 3, { sets: 2, pair: 'C', only: { goals: TRAIN, styles: PHYSIQUE } }), p('TRICEPS', 3, { sets: 2, pair: 'C', only: { goals: TRAIN, styles: PHYSIQUE } }),
    p('TRUNK', 3, { ...E, sets: 2, pair: 'B', vary: true, only: { goals: BUILD } }), p('SIDE DELT', 3, { sets: 2, pair: 'B', only: { goals: BUILD } }), p('BICEPS', 3, { sets: 2, pair: 'C', only: { goals: BUILD, styles: PHYSIQUE } }), p('TRICEPS', 3, { sets: 2, pair: 'C', only: { goals: BUILD } }), p('CARRY', 3, { sets: HOLD.carrySets, only: { goals: BUILD, styles: NOT_PHYSIQUE } })] },
  // --- full body, a beginner or novice from 60: everything supported, a sit-to-stand, a carry and balance before any arm work
  'A older': { title: 'Full Body A', named: true, warmup: 'squat', legsLead: true, places: [
    p('SQUAT', 1, E), p('H-PRESS', 2, E), p('ROW', 2, { ...E, same: true }), p('SIT-TO-STAND', 3, { ...E, sets: 2, start: 'Box Squat (Bodyweight)', only: { goals: ['functional'], days: 'two', kits: ['gym', 'home', 'dumbbell'] } }), p('CURL', 3, { ...E, only: { notWindows: SHORT } }), p('TRUNK', 3, { ...E, sets: 2, only: { goals: CUT } }), p('TRICEPS', 3, { sets: 2, only: { goals: BUILD, notWindows: SHORT } }), p('TRUNK', 3, { sets: 2, only: { goals: NOT_CUT, windows: ROOM } }), p('REAR DELT', 3, { sets: 2 }), p('BALANCE', 3, E), p('CALF', 3, { sets: 2 })] },
  'B older': { title: 'Full Body B', named: true, warmup: 'hinge', legsLead: true, places: [
    p('HINGE', 1, E), p('SINGLE-LEG', 2, { ...E, only: { windows: ROOM } }), p('SINGLE-LEG', 2, { ...E, sets: 2, only: { windows: ['30-45'] } }), p('V-PULL', 2, E), p('V-PRESS', 2, E), p('BICEPS', 3, { ...E, sets: 2, only: { goals: BUILD, windows: ROOM } }), p('TRUNK', 3, { ...E, sets: 2, vary: true, only: { goals: EVERYDAY, windows: ROOM } }), p('CARRY', 3, { ...E, sets: HOLD.carrySets }), p('BALANCE', 3, E)] },
  'C older': { title: 'Full Body C', named: true, warmup: 'glute', legsLead: true, places: [
    p('SIT-TO-STAND', 1, E), p('THRUST', 2, E), p('INCLINE', 2, E), p('ROW', 2, { ...E, vary: true }), p('CURL', 3, { sets: 2, vary: true }), p('ANTI-ROTATION', 3, { sets: 2 }), p('BALANCE', 3, E)] },
  // --- full body, muscle gain and fat loss from novice
  'A build': { title: 'Full Body A', named: true, warmup: 'squat', legsLead: true, places: [
    p('SQUAT', 1, E), p('H-PRESS', 2, { ...E, pair: 'A' }), p('ROW', 2, { ...E, pair: 'A' }), p('CURL', 3, { ...E, only: { goals: CUT } }), p('CURL', 3, { ...E, only: { goals: BUILD, notWindows: SHORT } }), p('BICEPS', 3, { ...E, sets: 2, pair: 'C', only: { goals: BUILD, windows: SHORT } }), p('TRICEPS', 3, { ...E, sets: 2, pair: 'C', only: { goals: BUILD, windows: SHORT } }),
    p('TRICEPS', 3, { pair: 'B', only: { goals: BUILD, notWindows: SHORT } }), p('SIDE DELT', 3, { pair: 'B', only: { goals: BUILD, notWindows: SHORT } }), p('TRUNK', 3, { ...E, sets: 2, only: { goals: CUT, notWindows: SHORT } }), p('TRICEPS', 3, { pair: 'B', only: { goals: CUT } }), p('SIDE DELT', 3, { pair: 'B', only: { goals: CUT } }), p('TRUNK', 3, { ...E, sets: 2, pair: 'C', only: { goals: BUILD, windows: ROOM } }), p('CALF', 3, { sets: 2, pair: 'C', only: { goals: BUILD, windows: ROOM } }), p('TRUNK', 3, { sets: 2, only: { goals: BUILD, windows: ['30-45'] } }), p('CHEST-ISO', 3, { only: { windows: LONG } })] },
  'B build': { title: 'Full Body B', named: true, warmup: 'hinge', legsLead: true, places: [
    p('HINGE', 1, { ...E, start: 'Barbell Romanian Deadlift (RDL)' }), p('QUAD-2', 2, { ...E, only: { goals: BUILD, notWindows: SHORT } }), p('SINGLE-LEG', 2, { ...E, only: { goals: CUT, notWindows: SHORT } }), p('V-PULL', 2, { ...E, pair: 'A' }), p('INCLINE', 2, { ...E, pair: 'A', only: { goals: BUILD, windows: SHORT } }), p('V-PRESS', 2, { ...E, pair: 'A', only: { goals: BUILD, notWindows: SHORT } }), p('V-PRESS', 2, { ...E, pair: 'A', only: { goals: CUT } }),
    p('SIDE DELT', 3, { ...E, sets: 2, pair: 'C', only: { goals: BUILD, windows: SHORT } }), p('CURL', 3, { ...E, sets: 2, pair: 'C', only: { goals: BUILD, windows: SHORT } }), p('TRUNK', 3, { ...E, sets: 2, only: { goals: CUT } }), p('TRUNK', 3, { ...E, sets: 2, only: { goals: BUILD, windows: ROOM, days: 'two' } }), p('BICEPS', 3, { pair: 'B', only: { goals: BUILD, notWindows: SHORT } }), p('BICEPS', 3, { pair: 'B', only: { goals: CUT, styles: PHYSIQUE } }), p('TRICEPS', 3, { pair: 'B', only: { goals: BUILD, days: 'two' } }), p('SIDE DELT', 3, { only: { goals: BUILD, notWindows: SHORT, days: 'two' } }), p('REAR DELT', 3, { sets: 2, only: { goals: BUILD, days: 'two' } }), p('REAR DELT', 3, { pair: 'B', only: { goals: BUILD, days: 'more' } }), p('REAR DELT', 3, { pair: 'B', only: { goals: CUT } }), p('CARRY', 3, { sets: HOLD.carrySets, only: { styles: ATHLETIC } }), p('TRUNK', 3, { sets: 2, pair: 'C', only: { goals: BUILD, styles: PHYSIQUE, windows: ROOM, days: 'more' } }), p('CALF', 3, { sets: 2, pair: 'C', only: { styles: PHYSIQUE } }), p('CALF', 3, { sets: 2, only: { styles: NOT_PHYSIQUE } }), p('CHEST-ISO', 3, { sets: 2, only: { days: 'two' } })] },
  'C build': { title: 'Full Body C', named: true, warmup: 'glute', legsLead: true, places: [
    p('QUAD-2', 1, { ...E, only: { goals: BUILD, windows: SHORT } }), p('THRUST', 1, { ...E, only: { kits: THRUSTS } }), p('SINGLE-LEG', 1, { ...E, start: 'Dumbbell Reverse Lunge', only: { kits: NO_BENCH } }), p('INCLINE', 2, { ...E, pair: 'A' }), p('ROW', 2, { ...E, pair: 'A' }), p('CURL', 3, { ...E, only: { goals: CUT } }),
    p('BICEPS', 3, { ...E, sets: 2, pair: 'C', only: { goals: BUILD, windows: SHORT } }), p('TRICEPS', 3, { ...E, sets: 2, pair: 'C', only: { goals: BUILD, windows: SHORT } }), p('BICEPS', 3, { pair: 'C', only: { goals: BUILD, notWindows: SHORT } }), p('TRICEPS', 3, { pair: 'C', only: { goals: BUILD, notWindows: SHORT } }), p('TRUNK', 3, { ...E, sets: 2, only: { goals: CUT, notWindows: SHORT } }), p('TRUNK', 3, { sets: 2, only: { goals: BUILD, notWindows: SHORT, kits: THRUSTS } }), p('SIDE DELT', 3), p('CURL', 3, { pair: 'B', only: { goals: BUILD, notWindows: SHORT } }), p('QUAD-ISO', 3, { pair: 'B', only: { goals: BUILD, notWindows: SHORT, kits: THRUSTS, styles: PHYSIQUE } }), p('TRUNK', 3, { pair: 'B', only: { goals: BUILD, windows: ROOM, kits: NO_BENCH } }), p('CALF', 3, { sets: 2 })] },
  // --- full body, functional and conditioning goals from novice
  'A perform': { title: 'Full Body A', named: true, warmup: 'squat', legsLead: true, places: [
    p('JUMP', 3, { sets: 3, only: { styles: FAST, levels: UP, windows: ROOM } }),
    p('SQUAT', 1, E), p('H-PRESS', 2, { ...E, pair: 'A' }), p('ROW', 2, { ...E, pair: 'A' }), p('CURL', 3, { ...E, only: { notWindows: SHORT } }), p('CURL', 3, { only: { windows: SHORT } }),
    p('ANTI-ROTATION', 3, { ...E, sets: 2 }), p('BICEPS', 3, { pair: 'B', only: { styles: PHYSIQUE } }), p('TRICEPS', 3, { pair: 'B', only: { styles: PHYSIQUE } }), p('TRICEPS', 3, { ...E, pair: 'B', only: { styles: FAST, goals: BUILD } }), p('BICEPS', 3, { pair: 'B', only: { styles: FAST, goals: BUILD } }), p('REAR DELT', 3), p('CALF', 3)] },
  'B perform': { title: 'Full Body B', named: true, warmup: 'hinge', legsLead: true, places: [
    p('POWER', 3, { sets: 3, only: { styles: FAST, levels: UP, windows: ROOM } }),
    p('HINGE', 1, E), p('SINGLE-LEG', 2, { ...E, only: { notWindows: SHORT } }), p('V-PULL', 2, { ...E, pair: 'A', only: { kits: ['gym', 'body'] } }), p('V-PULL', 2, { ...E, pair: 'A', only: { kits: NO_PIN, days: 'two' } }), p('ROW', 2, { ...E, pair: 'A', only: { kits: NO_PIN, days: 'more' } }), p('V-PRESS', 2, { ...E, pair: 'A', only: { notWindows: SHORT } }),
    p('ONE-ARM PRESS', 2, { ...E, pair: 'A', only: { windows: SHORT } }), p('SIDE DELT', 3, { pair: 'B', only: { styles: PHYSIQUE } }), p('REAR DELT', 3, { pair: 'B', only: { styles: PHYSIQUE } }), p('TRUNK', 3, { sets: 2, only: { windows: ROOM, days: 'more' } }), p('REAR DELT', 3, { sets: 2, only: { kits: ['gym', 'body'], styles: NOT_PHYSIQUE } }), p('CALF', 3, { only: { windows: LONG, kits: ['gym', 'body'] } }), p('CALF', 3, { only: { windows: ROOM, kits: NO_PIN } }), p('CURL', 3, { only: { windows: ROOM, kits: NO_PIN } }), p('CARRY', 3, { ...E, sets: HOLD.carrySets })] },
  'C perform': { title: 'Full Body C', named: true, warmup: 'glute', legsLead: true, places: [
    p('SINGLE-LEG', 1, { ...E, only: { levels: UP } }), p('THRUST', 1, { ...E, only: { levels: ['novice'], kits: THRUSTS } }), p('SINGLE-LEG', 1, { ...E, start: 'Dumbbell Reverse Lunge', only: { levels: ['novice'], kits: NO_BENCH } }), p('CURL', 3, E), p('INCLINE', 2, { ...E, pair: 'A' }), p('ROW', 2, { ...E, pair: 'A', only: { kits: ['gym', 'body'] } }), p('V-PULL', 2, { ...E, pair: 'A', only: { kits: NO_PIN } }),
    p('ANTI-ROTATION', 3, { ...E, sets: 2 }), p('SIDE DELT', 3, { pair: 'B', only: { styles: PHYSIQUE } }), p('TRICEPS', 3, { pair: 'B', only: { styles: PHYSIQUE } }), p('BICEPS', 3, { ...E, pair: 'B', only: { styles: FAST, goals: BUILD } }), p('TRICEPS', 3, { pair: 'B', only: { styles: FAST, goals: BUILD } }), p('SIDE DELT', 3, { only: { styles: FAST, goals: BUILD } }), p('SIDE DELT', 3, { only: { styles: ['hybrid'] } }), p('CALF', 3, { only: { windows: LONG } }), p('CARRY', 3, { ...E, sets: HOLD.carrySets, only: { notWindows: SHORT } })] },
  // --- upper and lower, muscle gain and fat loss
  'Upper A': { title: 'Upper A (Chest and Back)', warmup: 'push', places: [
    p('H-PRESS', 1, E), p('ROW', 2, { ...E, sets: 'lead' }), p('V-PULL', 2, { ...E, only: { windows: LONG } }), p('CHEST-ISO', 3, { ...E, only: { goals: BUILD, styles: PHYSIQUE, windows: ['45-60'] } }), p('V-PRESS', 2, { ...E, only: { goals: BUILD, styles: NOT_PHYSIQUE, windows: ['45-60'] } }), p('V-PRESS', 2, { ...E, only: { goals: CUT, windows: ['45-60'] } }),
    p('SIDE DELT', 3, { ...E, pair: 'B', only: { goals: BUILD, windows: SHORT } }), p('TRICEPS', 3, { ...E, pair: 'B', only: { goals: BUILD, windows: SHORT } }), p('SIDE DELT', 3, { only: { goals: CUT, windows: SHORT } }), p('BICEPS', 3, { pair: 'B', only: { notWindows: SHORT } }), p('TRICEPS', 3, { pair: 'B', only: { notWindows: SHORT } }), p('SIDE DELT', 3, { only: { notWindows: SHORT } }), p('CHEST-ISO', 3, { only: { windows: LONG } }), p('REAR DELT', 3, { only: { windows: LONG } })] },
  'Upper B': { title: 'Upper B (Back and Upper Chest)', warmup: 'pull', places: [
    p('V-PULL', 1, E), p('INCLINE', 2, { ...E, sets: 'lead' }), p('ROW', 2, E), p('V-PRESS', 2, { only: { push: false, windows: LONG } }),
    p('BICEPS', 3, { pair: 'C', only: { push: false } }), p('TRICEPS', 3, { pair: 'C', only: { push: false } }), p('SIDE DELT', 3, { pair: 'B', only: { push: false } }), p('REAR DELT', 3, { pair: 'B', only: { push: false } }), p('REAR DELT', 3, { only: { push: true } }), p('SIDE DELT', 3, { only: { push: true } }), p('TRICEPS', 3, { pair: 'B', only: { push: true } }), p('BICEPS', 3, { pair: 'B', only: { push: true } }), p('CHEST-ISO', 3, { only: { push: false, windows: ['90+'] } })] },
  'Lower A': { title: 'Lower A (Squat-led)', warmup: 'squat', legsLead: true, places: [
    p('JUMP', 3, { sets: 2, only: { goals: TRAIN, styles: ATHLETIC, levels: UP, windows: ROOM } }), p('SQUAT', 1, E), p('HINGE', 2, E), p('SINGLE-LEG', 2, { start: 'Walking Lunges', only: { goals: CUT, styles: ATHLETIC } }), p('QUAD-2', 2, { only: { goals: CUT, styles: PHYSIQUE } }),
    p('QUAD-2', 2, { only: { goals: BUILD, styles: ATHLETIC } }), p('QUAD-2', 2, { start: 'Hack Squat', more: 'recovery', only: { goals: BUILD, styles: PHYSIQUE } }), p('CURL', 3, E), p('QUAD-ISO', 3, { only: { goals: BUILD, styles: PHYSIQUE, windows: LONG } }), p('TRUNK', 3, { ...E, sets: 2, only: { goals: CUT } }), p('TRUNK', 3, { sets: 2, only: { goals: BUILD } }), p('CALF', 3)] },
  'Lower B': { title: 'Lower B (Hip-led)', warmup: 'hinge', legsLead: true, places: [
    p('HINGE', 1, { ...E, only: { levels: UP } }), p('HINGE', 1, { ...E, only: { kits: NO_BENCH } }), p('THRUST', 1, E), p('THRUST', 2, { same: true, only: { goals: BUILD, styles: PHYSIQUE, windows: ROOM, lead: 'HINGE', kits: ['gym', 'home'] } }), p('SINGLE-LEG', 2, E), p('CURL', 3, E),
    p('TRUNK', 3, { sets: 2 }), p('CALF', 3), p('QUAD-ISO', 3), p('CARRY', 3, { sets: HOLD.carrySets, only: { styles: ATHLETIC } })] },
  // --- upper and lower, functional and conditioning goals
  'Upper A perform': { title: 'Upper A (Chest and Back)', warmup: 'push', places: [
    p('H-PRESS', 1, E), p('ROW', 2, E), p('BICEPS', 3, { ...E, pair: 'C', only: { goals: BUILD, windows: BRIEF } }), p('TRICEPS', 3, { ...E, pair: 'C', only: { goals: BUILD, windows: BRIEF } }), p('ANTI-ROTATION', 3, { ...E, sets: 2 }), p('V-PULL', 2, { ...E, pair: 'A', only: { goals: TRAIN, windows: ROOM } }), p('V-PRESS', 2, { pair: 'A', only: { goals: TRAIN, windows: ROOM } }), p('V-PRESS', 2, { ...E, only: { goals: TRAIN, windows: ['30-45'] } }), p('V-PRESS', 2, { only: { goals: TRAIN, windows: SHORT } }), p('V-PULL', 2, { ...E, pair: 'A', only: { goals: BUILD, windows: ROOM } }), p('V-PRESS', 2, { pair: 'A', only: { goals: BUILD, windows: ROOM } }), p('BICEPS', 3, { pair: 'C', only: { styles: PHYSIQUE } }), p('TRICEPS', 3, { pair: 'C', only: { styles: PHYSIQUE } }), p('BICEPS', 3, { ...E, pair: 'C', only: { styles: FAST, goals: BUILD, windows: ROOM } }), p('TRICEPS', 3, { ...E, pair: 'C', only: { styles: FAST, goals: BUILD, windows: ROOM } }), p('REAR DELT', 3, { pair: 'B' }), p('SIDE DELT', 3, { pair: 'B' })] },
  'Upper B perform': { title: 'Upper B (Back and Upper Chest)', warmup: 'pull', places: [
    p('POWER', 3, { sets: 3, only: { styles: ATHLETIC, levels: UP, windows: ROOM } }), p('V-PULL', 1, E), p('INCLINE', 2, E), p('ROW', 2, E), p('CARRY', 3, { ...E, sets: HOLD.carrySets, only: { notWindows: SHORT } }), p('CHEST-ISO', 3, { only: { styles: PHYSIQUE, windows: ROOM, kits: ['gym', 'home'] } }), p('ONE-ARM PRESS', 2, { only: { styles: PHYSIQUE, windows: ROOM, kits: NO_BENCH } }), p('ONE-ARM PRESS', 2, { only: { styles: NOT_PHYSIQUE, windows: ROOM } }), p('BICEPS', 3, { pair: 'B', only: { styles: PHYSIQUE } }), p('SIDE DELT', 3, { pair: 'B', only: { styles: PHYSIQUE } }), p('BICEPS', 3, { pair: 'B', only: { styles: FAST, goals: BUILD } }), p('SIDE DELT', 3, { pair: 'B', only: { styles: FAST, goals: BUILD } }), p('REAR DELT', 3)] },
  'Lower A perform': { title: 'Lower A (Squat-led)', warmup: 'squat', legsLead: true, places: [
    p('JUMP', 3, { sets: 3, only: { styles: ATHLETIC, levels: UP, windows: ROOM } }), p('SQUAT', 1, E), p('HINGE', 2, { ...E, start: 'Barbell Romanian Deadlift (RDL)' }), p('SINGLE-LEG', 2, { ...E, start: 'Step-Ups' }), p('ANTI-ROTATION', 3, { ...E, sets: 2 }), p('CURL', 3), p('CALF', 3)] },
  'Lower B perform': { title: 'Lower B (Hip-led)', warmup: 'hinge', legsLead: true, places: [
    p('HINGE', 1, { ...E, only: { levels: UP } }), p('HINGE', 1, { ...E, only: { kits: NO_BENCH } }), p('THRUST', 1, E), p('SINGLE-LEG', 2, E), p('THRUST', 2, { only: { levels: UP, windows: LONG } }), p('CARRY', 3, { ...E, sets: HOLD.carrySets, only: { notWindows: SHORT } }), p('ROTATION', 3, { sets: 2, only: { levels: UP, windows: ROOM } }), p('CURL', 3, E), p('CALF', 3)] },
  // --- body weight only, from novice: whole body every day, so every day pushes and pulls
  'A body': { title: 'Full Body A', named: true, warmup: 'squat', legsLead: true, places: [
    p('SQUAT', 1, E), p('H-PRESS', 2, { ...E, pair: 'A' }), p('ROW', 2, { ...E, pair: 'A' }), p('CURL', 3, E), p('ANTI-ROTATION', 3, { ...E, sets: 2, only: { notWindows: SHORT } }), p('ANTI-ROTATION', 3, { ...E, sets: 2, only: { goals: CUT, windows: SHORT } }), p('TRICEPS', 3, { pair: 'B' }), p('CALF', 3, { pair: 'B' }), p('SINGLE-LEG', 2, { only: { windows: LONG } })] },
  'B body': { title: 'Full Body B', named: true, warmup: 'hinge', legsLead: true, places: [
    p('HINGE', 1, E), p('SINGLE-LEG', 2, E), p('V-PRESS', 2, { ...E, pair: 'A' }), p('V-PULL', 2, { ...E, pair: 'A' }), p('TRUNK', 3, { sets: 2 }), p('CURL', 3, { pair: 'B' }), p('CALF', 3, { pair: 'B' }), p('REAR DELT', 3, { sets: 2 })] },
  'C body': { title: 'Full Body C', named: true, warmup: 'glute', legsLead: true, places: [
    p('THRUST', 1, E), p('SQUAT', 2, { ...E, only: { notWindows: SHORT } }), p('INCLINE', 2, { ...E, pair: 'A' }), p('ROW', 2, { ...E, pair: 'A', start: 'Towel Row' }), p('ANTI-ROTATION', 3, { ...E, sets: 2, only: { notWindows: SHORT } }), p('CURL', 3, { pair: 'B' }), p('TRICEPS', 3, { pair: 'B' }), p('CALF', 3, { only: { windows: LONG } })] },
  // --- no kit, half an hour, and the goal is conditioning: four moves as two pairs on short rests, then a hard few minutes
  'A circuit': { title: 'Circuit A', named: true, warmup: 'squat', legsLead: true, places: [
    p('SQUAT', 1, { ...E, pair: 'A' }), p('H-PRESS', 2, { ...E, sets: 'lead', pair: 'A' }), p('ROW', 2, { ...E, sets: 'lead', pair: 'B' }), p('CURL', 3, { ...E, pair: 'B', sets: 'lead' })] },
  'B circuit': { title: 'Circuit B', named: true, warmup: 'hinge', legsLead: true, places: [
    p('HINGE', 1, { ...E, pair: 'A' }), p('V-PRESS', 2, { ...E, sets: 'lead', pair: 'A' }), p('SINGLE-LEG', 2, { ...E, sets: 'lead', pair: 'B' }), p('V-PULL', 2, { ...E, sets: 'lead', pair: 'B' })] },
  'C circuit': { title: 'Circuit C', named: true, warmup: 'glute', legsLead: true, places: [
    p('THRUST', 1, { ...E, pair: 'A' }), p('ROW', 2, { ...E, sets: 'lead', pair: 'A', start: 'Towel Row' }), p('INCLINE', 2, { ...E, sets: 'lead', pair: 'B' }), p('TRUNK', 3, { ...E, pair: 'B', sets: 'lead' })] },
  // --- a runner's lifting: the two or three patterns the running does not train, heavy enough to matter and short enough to run on
  'Run A': { title: 'Strength for Running A', named: true, warmup: 'squat', legsLead: true, places: [
    p('SQUAT', 1, E), p('H-PRESS', 2, { ...E, pair: 'A' }), p('ROW', 2, { ...E, pair: 'A' }), p('CURL', 3, E), p('CALF', 3, E), p('ANTI-ROTATION', 3, { sets: 2 }), p('SIDE DELT', 3, { sets: 2, only: { goals: BUILD } }), p('REAR DELT', 3, { sets: 2 })] },
  'Run B': { title: 'Strength for Running B', named: true, warmup: 'hinge', legsLead: true, places: [
    p('HINGE', 1, E), p('SINGLE-LEG', 2, { ...E, only: { notWindows: SHORT } }), p('V-PULL', 2, { ...E, pair: 'A' }), p('V-PRESS', 2, { ...E, pair: 'A' }), p('CALF', 3, { start: 'Seated Calf Raises' }), p('TRUNK', 3, { sets: 2 }), p('BICEPS', 3, { sets: 2, only: { goals: BUILD } }), p('CARRY', 3, { sets: HOLD.carrySets, only: { goals: EVERYDAY } })] },
  /** The week's only lifting day, a half marathon's or a three-day week's. */
  'Run One': { title: 'Strength for Running', named: true, warmup: 'squat', legsLead: true, places: [
    p('SQUAT', 1, E), p('HINGE', 2, { ...E, start: 'Barbell Romanian Deadlift (RDL)' }), p('H-PRESS', 2, { ...E, pair: 'A' }), p('ROW', 2, { ...E, pair: 'A' }), p('V-PULL', 2, { ...E, sets: 2, only: { windows: ROOM } }), p('CALF', 3, { ...E, only: { notWindows: SHORT } }), p('TRUNK', 3, { ...E, sets: 2, only: { notWindows: SHORT } }), p('CURL', 3, { sets: 2 })] },
  // --- a learner's fifth lifting day: small work, the body's big lifts left to recover
  Arms: { title: 'Shoulders and Arms', warmup: 'push', places: [
    p('V-PRESS', 1, E), p('REAR DELT', 3, { ...E, pair: 'A' }), p('SIDE DELT', 3, { ...E, pair: 'A' }), p('BICEPS', 3, { ...E, pair: 'B' }), p('TRICEPS', 3, { ...E, pair: 'B' }), p('CALF', 3, { sets: 2 })] },
  // --- push, pull, legs
  Push: { title: 'Push (Chest, Shoulders, Triceps)', warmup: 'push', places: [
    p('H-PRESS', 1, E), p('INCLINE', 2, { start: 'Incline Machine Press' }), p('V-PRESS', 2, E), p('CHEST-ISO', 3, E), p('SIDE DELT', 3, E), p('TRICEPS', 3), p('TRICEPS', 3, { sets: 2 })] },
  'Push 2': { title: 'Push (Upper Chest-led)', warmup: 'push', places: [
    p('INCLINE', 1, E), p('H-PRESS', 2, E), p('V-PRESS', 2, { ...E, only: { kits: NO_BENCH } }), p('CHEST-ISO', 3, { ...E, only: { kits: ['gym', 'home', 'body'] } }), p('SIDE DELT', 3, E), p('TRICEPS', 3), p('TRICEPS', 3)] },
  Pull: { title: 'Pull (Back, Rear Delts, Biceps)', warmup: 'pull', places: [
    p('ROW', 1, E), p('V-PULL', 2, E), p('ROW', 2, { only: { notWindows: ['90+'] } }), p('REAR DELT', 3, E), p('BICEPS', 3, E), p('BICEPS', 3, { only: { kits: ['gym', 'home', 'body'] } }), p('TRUNK', 3)] },
  'Pull 2': { title: 'Pull (Pull-Up-led)', warmup: 'pull', places: [
    p('V-PULL', 1, E), p('ROW', 2, E), p('LAT-ISO', 3), p('REAR DELT', 3, E), p('BICEPS', 3, E), p('BICEPS', 3)] },
  // --- a week with hard sport nights
  'Hard Gym': { title: 'Heavy Legs, Row, Carry and Rounds (the hard gym day)', warmup: 'squat', legsLead: true, places: [
    p('JUMP', 3, { sets: 3, only: { levels: UP } }), p('SQUAT', 1, { ...E, late: 3 }), p('HINGE', 2, { ...E, start: 'Barbell Romanian Deadlift (RDL)' }), p('SINGLE-LEG', 2, { sets: 2 }), p('CURL', 3, E), p('ADDUCTOR', 3, { ...E, sets: 2, pair: 'B', only: { field: true } }), p('CALF', 3, { ...E, sets: 2, pair: 'B', only: { field: true } }), p('CARRY', 3, { sets: 3, only: { field: false } }), p('ROW', 2, { only: { field: false } })] },
  'Upper and Power': { title: 'Upper Strength and Rotational Power (no loaded legs)', warmup: 'push', places: [
    p('POWER', 3, { sets: 3, only: { levels: UP } }), p('ROTATION', 3, { sets: 3 }), p('H-PRESS', 1, E), p('V-PULL', 2, { ...E, sets: 'lead', start: 'Pull-Ups', same: true }), p('V-PRESS', 2), p('ROW', 2, { only: { field: true } }), p('ANTI-ROTATION', 3, { sets: 2 }), p('REAR DELT', 3)] },
  'Easy Day': { title: 'Easy Day (Row, Light Press, Easy Aerobic)', warmup: 'pull', places: [
    p('ROW', 2, { ...E, sets: 'lead', easy: '3' }), p('INCLINE', 2, { ...E, easy: '3' }), p('REAR DELT', 3, { pair: 'B' }), p('TRUNK', 3, { pair: 'B', easy: '3' })] },
  'Easy Aerobic': { title: 'Easy Aerobic', warmup: 'squat', places: [] },
  'Goal Cardio': { title: 'Conditioning', warmup: 'squat', places: [] },
} as Record<Exclude<DayTypeId, `A2 ${string}`>, DayType>))()

/** The fourth full-body day: day A with its row as a pulldown, so the week pulls both ways equally, and a side delt for its second fly. */
const secondA = (d: DayType): DayType => ({ ...d, places: d.places.map(x => (x.slot === 'ROW' ? { ...x, slot: 'V-PULL' as const, same: undefined } : x.slot === 'CHEST-ISO' && x.pair ? { ...x, slot: 'SIDE DELT' as const } : x)) })
export const DAY_TYPES: Record<DayTypeId, DayType> = /* @__PURE__ */ allDays()
function allDays(): Record<DayTypeId, DayType> {
  return { ...FULL_AND_MORE, 'A2 learner': secondA(FULL_AND_MORE['A learner']), 'A2 older': secondA(FULL_AND_MORE['A older']), 'A2 build': secondA(FULL_AND_MORE['A build']), 'A2 perform': secondA(FULL_AND_MORE['A perform']), 'A2 body': secondA(FULL_AND_MORE['A body']), 'A2 circuit': secondA(FULL_AND_MORE['A circuit']) }
}

// --------------------------------------------------------------------------------------------------------------- splits

/** Which version of a full-body or upper/lower day a person gets. (A functional style is trained as one whatever the goal: blueprint-week.ts typeOf.) */
export const VERSION_OF_GOAL: Record<Goal, 'build' | 'perform'> = { hypertrophy: 'build', fat_loss: 'build', functional: 'perform', conditioning: 'perform' }

export type SplitDay = 'A' | 'A2' | 'B' | 'C' | 'UA' | 'LA' | 'UB' | 'LB' | 'PUSH' | 'PUSH2' | 'PULL' | 'PULL2' | 'EASY' | 'GOAL' | 'ARMS' | 'RA' | 'RB' | 'R1'
/**
 * In week order. Four days are upper and lower for everybody, a beginner too (four whole-body days put legs first on two days running); `muscle`: muscle gain from intermediate, and a novice's from five days where recovery is not low: a young
 * novice who gives five or six days to muscle gets five of lifting, each part twice, not four and an elliptical. `body`: body weight only, and a beginner or novice from 60.
 */
export const SPLITS: Record<'muscle' | 'everyone' | 'body', Record<2 | 3 | 4 | 5 | 6, readonly SplitDay[]>> = {
  everyone: { 2: ['A', 'B'], 3: ['A', 'B', 'C'], 4: ['UA', 'LA', 'UB', 'LB'], 5: ['UA', 'LA', 'EASY', 'UB', 'LB'], 6: ['UA', 'LA', 'EASY', 'UB', 'LB', 'GOAL'] },
  body:     { 2: ['A', 'B'], 3: ['A', 'B', 'C'], 4: ['A', 'B', 'C', 'A2'], 5: ['A', 'B', 'EASY', 'C', 'A2'], 6: ['A', 'B', 'EASY', 'C', 'A2', 'GOAL'] },
  muscle:   { 2: ['A', 'B'], 3: ['A', 'B', 'C'], 4: ['UA', 'LA', 'UB', 'LB'], 5: ['PUSH', 'PULL', 'LA', 'UB', 'LB'], 6: ['PUSH', 'PULL', 'LA', 'PUSH2', 'PULL2', 'LB'] },
}
/** A novice's six days, and a beginner's at high recovery: five of lifting and one easy. */
export const NOVICE_SIX: readonly SplitDay[] = ['PUSH', 'PULL', 'LA', 'EASY', 'UB', 'LB'], LEARNER_SIX: readonly SplitDay[] = ['UA', 'LA', 'EASY', 'UB', 'LB', 'ARMS']
/** A runner's lifting days, by how many the running leaves (running.ts). The third is upper body: the legs have run. */
export const RUNNER_SPLITS: Readonly<Record<number, readonly SplitDay[]>> = { 1: ['R1'], 2: ['RA', 'RB'], 3: ['RA', 'UA', 'RB'] }
/** A split the person chose. No screen offers the choice today, so only an old row can hold one; a pair not listed here stays on the old engine. */
export const CHOSEN_SPLITS: Partial<Record<WorkoutSplit, Partial<Record<number, readonly SplitDay[]>>>> = {
  full_body: { 2: ['A', 'B'], 3: ['A', 'B', 'C'], 4: ['A', 'B', 'C', 'A2'] },
  upper_lower: { 4: ['UA', 'LA', 'UB', 'LB'], 5: ['UA', 'LA', 'EASY', 'UB', 'LB'], 6: ['UA', 'LA', 'EASY', 'UB', 'LB', 'GOAL'] },
  ppl: { 3: ['PUSH', 'PULL', 'LA'], 6: ['PUSH', 'PULL', 'LA', 'PUSH2', 'PULL2', 'LB'] },
}

// ------------------------------------------------------------------------------------------------------------ warm-ups

/** First allowed pulse, then the first three allowed drills. */
export const WARMUPS: Record<DayType['warmup'], { pulse: readonly string[]; drills: readonly string[] }> = {
  squat: { pulse: ['Assault Bike', 'Rowing Machine', 'Elliptical'], drills: ['Leg Swings', 'Air Squat', 'Bodyweight Good Morning', 'Glute Bridge'] },
  hinge: { pulse: ['Assault Bike', 'Elliptical', 'Rowing Machine'], drills: ['Bodyweight Good Morning', 'Glute Bridge', 'Leg Swings', 'Bird Dog'] },
  glute: { pulse: ['Rowing Machine', 'Assault Bike', 'Elliptical'], drills: ['Glute Bridge', 'Leg Swings', 'Band Pull-Aparts', 'Bird Dog'] },
  push:  { pulse: ['Rowing Machine', 'Elliptical', 'Assault Bike'], drills: ['Band Pull-Aparts', 'Wall Slides', 'Scapular Push-Ups', 'Band Dislocates'] },
  pull:  { pulse: ['Rowing Machine', 'Elliptical', 'Assault Bike'], drills: ['Wall Slides', 'Band Pull-Aparts', 'Scapular Push-Ups', 'Band Dislocates'] },
}
export const WARMUP_EXTRAS = {
  /** A beginner's gentler version of a drill. */
  beginner: { 'Air Squat': 'Box Squat (Bodyweight)', 'Bodyweight Good Morning': 'Bodyweight Hip Hinge to Wall' } as Readonly<Record<string, string>>,
  noMachine: 'Lateral Step Touches',
  olderPulse: ['Treadmill (Steady)', 'Elliptical'] as readonly string[], olderDrill: 'Bird Dog',
  /** Opens the shoulders on a full-body day, in place of the last drill. */
  fullBody: 'Band Pull-Aparts',
  secs: new Set(['Rowing Machine', 'Assault Bike', 'Elliptical', 'Treadmill (Steady)', 'Lateral Step Touches']) as ReadonlySet<string>,
}

// -------------------------------------------------------------------------------------------------------------- cardio

/** A hard sport that is run: its conditioning is running. */
export const FIELD_SPORT = /football|soccer|rugby|hockey|netball|basketball|handball|lacrosse|hurling|camogie|ultimate/i
/** Every week says its cardio. Effort is a talk test and a number out of 10, never a zone. */
export const CARDIO = {
  easyMachines: ['Elliptical', 'Assault Bike', 'Rowing Machine', 'Treadmill (Steady)'] as readonly string[],
  roundMachines: ['Assault Bike', 'Rowing Machine', 'Cycling Intervals', 'Elliptical', 'Shadow Boxing', 'High Knees'] as readonly string[],
  outdoors: 'a brisk walk outdoors',
  /** Easy sessions on named days off, by goal: how many, and how long in blocks 1 to 4. */
  easy: {
    hypertrophy: { days: 1, minutes: ['20-30', '20-30', '20-30', '20-30'] }, fat_loss: { days: 2, minutes: ['25-30', '30-35', '30-40', '35-40'] },
    functional: { days: 2, minutes: ['20-30', '25-30', '30-35', '30-35'] }, conditioning: { days: 2, minutes: ['30', '30-35', '35-40', '40'] },
  } as Record<Goal, { days: number; minutes: RepRow }>,
  olderWalk: ['25-30', '30-35', '35-40', '35-40'] as RepRow,
  /** Fat loss: easy sessions on rest days that are part of the plan, two a week (one at low recovery), with a day of the week left empty. */
  inPlan: [20, 30, 35, 40], /** ...from 60, or with a health tick. */ inPlanSlower: [20, 25, 30, 35],
  /** A beginner's two optional walks on rest days. */
  beginnerWalk: ['20', '20-25', '25-30', '30'] as RepRow,
  talk: 'at a pace you can talk at (effort 4 out of 10)',
  /** The sport week. */
  rounds: [{ rounds: 4, effort: 8 }, { rounds: 5, effort: 8 }, { rounds: 5, effort: 9 }, { rounds: 3, effort: 9 }] as const,
  round: { work: 180, rest: 60, easyEnds: 1 },
  afterPower: 10, easyDay: 30,
  /** A sport that is run (football, rugby, hockey, netball): its hard rounds are runs, on the heavy leg day and never the day before a match; its easy hour is a jog; the day before a match ends on a quarter of an hour. Not for a joint running is out for. */
  field: { rounds: [6, 7, 8, 6], work: 60, rest: 60, effort: 8, easyEnds: 2, easyDay: 15 } as const,
  /** Inside the gym week, after the lifting: a hybrid muscle plan from intermediate on Lower B; fat loss from novice on its last leg day. */
  piece: { rounds: 8, work: 30, rest: 30, effort: 7, easyEnds: 2, short: 6, text: 'strong, never all-out' },
  /** Fat loss or a conditioning goal for somebody who loves cardio: two real sessions a week in the plan, each at another time of a lifting day, so neither eats the lifting: these rounds after the last leg day's work, and the week's easy session. */
  loved: { rounds: 10, work: 30, rest: 30, effort: 7, easyEnds: 3 },
  /** What is left of a session under the time asked for goes to an easy walk, this long at least. */
  walkAfter: { least: 8, most: 20 },
  /** A conditioning goal with no sport: one session on a day of its own. */
  intervals: { rounds: 5, work: 60, rest: 60, effort: 7, easyEnds: 5 },
  /** A conditioning goal is trained inside every session, whatever the time: the lifts that fit beside it are the lifting. */
  finisher: { rounds: 5, work: 30, rest: 30, effort: 7, easyEnds: 1 },
  /** A fighter's fourth day, when they give one: long and steady, and not a fourth hard day. */
  tempo: { rounds: 4, work: 360, rest: 120, effort: 6, easyEnds: 5 },
} as const

// -------------------------------------------------------------------------------------------------------- across the plan

/**
 * What each block is called, and how the app's own belt and ramp rules read it. TRUE TO THE REPS: every lift keeps one range all plan (2 Jan 2027), so a block is
 * called strength only for somebody whose lead is done for sixes or fewer in it (blueprint-plan.ts asks the rows); for everybody else the same block is consolidation,
 * the same lifts with more intent. "Maximal Strength: heavier and lower rep" had stood over four blocks of 8-12.
 */
export const BLOCK_PHASES: Record<'learner' | 'novice' | 'muscle' | 'functional' | 'conditioning', readonly [TrainingPhase, TrainingPhase, TrainingPhase, TrainingPhase]> = {
  learner: ['anatomical_adaptation', 'hypertrophy', 'consolidation', 'hypertrophy'],
  novice: ['hypertrophy', 'hypertrophy', 'consolidation', 'hypertrophy'],
  muscle: ['hypertrophy', 'hypertrophy', 'strength', 'hypertrophy'],
  functional: ['hypertrophy', 'strength', 'strength', 'strength'],
  conditioning: ['hypertrophy', 'strength', 'strength', 'strength'],
}
/** Muscle gain from intermediate: the week's first main lift takes one more set in the third block, where the day has the time; every other stays at four. */
export const THIRD_BLOCK_SET = { sets: 1 } as const
/** The fourth week: two thirds of the sets, a small lift may go to one. The weight comes down by the app's own rule. */
export const LIGHT_WEEK = { share: 2 / 3, least: 2, leastSmall: 1 } as const
/** The build-up to a first lift the engine writes none for. */
export const LEAD_IN = [{ load_percent: 40, reps: 8 }, { load_percent: 65, reps: 4 }] as const
/** What each loading week has in hand over the written effort: the weights climb into it. */
export const WEEK_IN_HAND = [1, 0.5, 0] as const
